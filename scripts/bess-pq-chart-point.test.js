/**
 * BESS preliminary design, P/Q chart: a clicked chart point also updates the battery and Q shifted between PCS is listed.
 * DC bus boxes, and a fleet that cannot deliver Pn is not reported as compliant.
 * Run: node scripts/bess-pq-chart-point.test.js
 */
const path = require('path');
const { pathToFileURL } = require('url');

const mod = (p) => import(pathToFileURL(path.join(__dirname, '../src/main/webapp/js/electrisim', p)).href);
// The dialog module touches window and document when it loads.
globalThis.window = globalThis;
globalThis.addEventListener = () => {};
globalThis.document = { readyState: 'loading', addEventListener() {}, getElementById: () => null, querySelector: () => null };

let failed = 0;
function assert(cond, msg) {
    if (!cond) {
        failed++;
        console.error('FAIL:', msg);
    }
}

(async () => {
    const { batteryRowsForLoadflow } = await mod('utils/bessPreliminarySldResults.js');
    const { assessUqAtRatedP, assessPqEnvelopeCoverage, fleetReachesPn, qRedispatchText } =
        await mod('dialogs/BessPreliminaryDesignResultsDialog.js');

    // 1. Battery rows follow the PCS they are paired with, not their position.
    const batt = (n, unit) => ({
        type: 'battery_dc', id: `b${n}`, name: `Battery_${n}`, dc_bus_id: `d${n}`,
        paired_storage: unit, pmax_mw: 3.125, p_mw: -1, p_dc_mw: 1, loading_percent: 32,
    });
    const results = {
        named_cases: [{
            name: 'Unom_Export_Capacitive',
            elements: [
                { type: 'storage', id: '11', technical_name: 'mxCell#11', name: 'PCS_1' },
                { type: 'storage', id: '23', technical_name: 'mxCell#23', name: 'PCS_13' },
                batt(13, 'PCS_13'), batt(1, 'PCS_1'),
            ],
        }],
    };
    const lf = { storages: [{ name: 'mxCell_11', id: '11', p_mw: 1.25 }, { name: 'mxCell_23', id: '23', p_mw: -2.5 }] };
    const rows = Object.fromEntries(batteryRowsForLoadflow(results, lf).map((r) => [r.name, r]));
    assert(rows.Battery_13?.p_dc_mw === 2.5 && rows.Battery_13.p_mw === -2.5, 'Battery_13 takes P of PCS_13');
    assert(Math.abs(rows.Battery_13?.loading_percent - 80) < 1e-9, 'Battery_13 loading is recalculated');
    assert(rows.Battery_13?.dc_bus_id === 'd13', 'the DC bus link is kept');
    assert(rows.Battery_1?.p_dc_mw === 1.25, 'Battery_1 takes P of PCS_1');
    assert(results.named_cases[0].elements[2].p_dc_mw === 1, 'the named case itself is not changed');
    assert(batteryRowsForLoadflow(results, { storages: [lf.storages[0]] }).length === 1,
        'no row for a battery whose PCS is not in the load-flow');
    assert(batteryRowsForLoadflow({ named_cases: [] }, lf).length === 0, 'no racks, no rows');

    // 2. Compliance: plenty of Q, but the fleet ends at 16 MW against Pn = 24 MW.
    const envelope = (cap, tip) => ({
        plant_p_discharge_mw: cap,
        plant_p_charge_mw: cap,
        requirements: { '1.0000': { p_mw: [-24, 24], q_req_max_mvar: [8, 8], q_over_pn: 8 / 24 } },
        curves: Object.fromEntries(['0.9500', '1.0000', '1.0500'].map((u) => [u, {
            p_mw: [-tip, 0, tip], q_max_mvar: [20, 20, 20], q_min_mvar: [-20, -20, -20],
        }])),
    });
    const wizard = { umin_pu: 0.95, umax_pu: 1.05 };
    const short = envelope(16, 15.8);
    assert(assessPqEnvelopeCoverage(short, wizard, {}).compliant === false, 'P/Q envelope fails below Pn');
    const uq = assessUqAtRatedP(short, wizard, {});
    assert(uq.compliant === false && uq.compliant_discharge === false && uq.compliant_charge === false,
        'U-Q at full P fails below Pn');
    assert(fleetReachesPn(short, 24).text.includes('16.00 MW discharge and 16.00 MW charge'), 'the reason is named');

    // Losses up to the POC are not a shortfall, and results without the fleet limit are judged as before.
    for (const env of [envelope(24, 23.5), { ...envelope(24, 23.5), plant_p_discharge_mw: undefined, plant_p_charge_mw: undefined }]) {
        assert(assessPqEnvelopeCoverage(env, wizard, {}).compliant === true, 'P/Q envelope passes at Pn');
        assert(assessUqAtRatedP(env, wizard, {}).compliant === true, 'U-Q passes at Pn');
    }

    // 3. Q shifted between PCS is reported, and so is a shift the voltage limits do not allow.
    assert(qRedispatchText({ name: 'A' }) === '', 'no note without a shift');
    assert(qRedispatchText({ name: 'A', q_redispatch: {
        applied: true, moved_mvar: 1.249, to_units: ['PCS_13'], overload_cleared: true, blocked_by: null,
    } }) === 'A: 1.25 Mvar moved to PCS_13 to relieve overloaded string transformers or cables.', 'the shift is described');
    assert(/outside the plant voltage limits/.test(qRedispatchText({
        name: 'A', q_redispatch: { applied: false, blocked_by: 'voltage' } })), 'a refused shift gives the reason');

    const partial = qRedispatchText({ name: 'A', q_redispatch: {
        applied: true, moved_mvar: 0.757, to_units: ['PCS_13'], overload_cleared: false, blocked_by: 'voltage',
        voltage_bus: 'LV_Bus_7', voltage_needed_pu: 0.8473, voltage_limit_pu: 0.85,
    } });
    assert(/^A: 0\.76 Mvar moved to PCS_13 .* An overload remains\. /.test(partial), 'a partial shift is described: ' + partial);
    assert(partial.endsWith('would take LV_Bus_7 to 0.847 pu; the plant voltage limit is 0.850 pu.'),
        'the bus and the voltage it would need are named: ' + partial);

    if (failed) {
        console.error(`${failed} BESS P/Q chart check(s) failed`);
        process.exit(1);
    }
    console.log('BESS P/Q chart checks passed');
})().catch((err) => {
    console.error(err);
    process.exit(1);
});
