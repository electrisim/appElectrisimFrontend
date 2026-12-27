/* Smoke test for engineeringReport.js
 * Loads the dashboard module first (so computeNetworkHealthMetrics is on
 * window) and then loads the report module. Exercises the pure helpers
 * exposed under window._engineeringReportInternals on healthy and stressed
 * synthetic payloads. No DOM rendering, no PDF generation.
 *
 * Usage: node scripts/smoke-test-report.js
 */
'use strict';
const fs   = require('fs');
const path = require('path');

const dashCode   = fs.readFileSync(
    path.join(__dirname, '..', 'src', 'main', 'webapp', 'js', 'electrisim', 'results', 'networkHealthDashboard.js'),
    'utf8'
);
const reportCode = fs.readFileSync(
    path.join(__dirname, '..', 'src', 'main', 'webapp', 'js', 'electrisim', 'results', 'engineeringReport.js'),
    'utf8'
);

// Minimal browser shim that survives both modules.
const win = {
    localStorage: { _data: {}, getItem(k) { return this._data[k] || null; },
                                  setItem(k, v) { this._data[k] = String(v); },
                                  removeItem(k) { delete this._data[k]; } },
    addEventListener: () => {},
    open: () => null,
    URL: { createObjectURL: () => 'blob://test', revokeObjectURL: () => {} },
    Image: function () {},
    Blob:  function () {},
    XMLSerializer: function () { this.serializeToString = () => '<svg/>'; },
};

const stubElement = () => {
    const el = {
        style: {}, classList: { add: () => {}, remove: () => {}, toggle: () => {} },
        innerHTML: '', textContent: '', id: '', src: '',
        children: [],
        setAttribute: () => {}, getAttribute: () => null, removeAttribute: () => {},
        appendChild: function (c) { this.children.push(c); return c; },
        querySelector:    () => stubElement(),
        querySelectorAll: () => [],
        addEventListener: () => {},
        focus: () => {},
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }),
        offsetWidth: 380,
        getContext: () => ({
            fillRect: () => {}, strokeRect: () => {},
            fillText: () => {}, beginPath: () => {}, moveTo: () => {}, lineTo: () => {},
            stroke: () => {}, fill: () => {}, arc: () => {}, drawImage: () => {},
            setLineDash: () => {}, save: () => {}, restore: () => {}, translate: () => {},
            scale: () => {}, rotate: () => {},
        }),
        toDataURL: () => 'data:image/png;base64,AAAA',
    };
    return el;
};

const doc = {
    head:  { appendChild: () => {} },
    body:  { appendChild: () => {} },
    scripts: [],
    getElementById: () => null,
    createElement: () => stubElement(),
    createElementNS: () => stubElement(),
    addEventListener: () => {},
};

function evalIn(code) {
    new Function('window', 'document', `
        var navigator = { clipboard: null };
        var requestAnimationFrame = function (fn) { fn && fn(); };
        var localStorage = window.localStorage;
        var URL = window.URL;
        var Image = window.Image;
        var Blob = window.Blob;
        var XMLSerializer = window.XMLSerializer;
        ${code}
    `)(win, doc);
}

evalIn(dashCode);
evalIn(reportCode);

if (typeof win.computeNetworkHealthMetrics !== 'function') {
    console.error('FAIL: computeNetworkHealthMetrics not exposed (dashboard module did not load)');
    process.exit(1);
}
if (!win._engineeringReportInternals) {
    console.error('FAIL: _engineeringReportInternals not exposed (report module did not load)');
    process.exit(1);
}
if (typeof win.exportEngineeringReport !== 'function') {
    console.error('FAIL: exportEngineeringReport not exposed on window');
    process.exit(1);
}

const I = win._engineeringReportInternals;

function assert(cond, msg) {
    if (!cond) { console.error('FAIL:', msg); process.exit(1); }
    console.log('  PASS:', msg);
}

// ---------- Test payloads ------------------------------------------------
const healthy = {
    busbars: [
        { id: 'b1', name: 'b1', vm_pu: 1.00, va_degree: 0   },
        { id: 'b2', name: 'b2', vm_pu: 0.99, va_degree: -1.2 },
        { id: 'b3', name: 'b3', vm_pu: 1.02, va_degree:  0.4 },
    ],
    lines: [
        { id: 'l1', name: 'l1', loading_percent: 30, pl_mw: 0.05, p_from_mw: 5, q_from_mvar: 1, i_from_ka: 0.05, p_to_mw: -4.95, q_to_mvar: -0.9, i_to_ka: 0.05 },
        { id: 'l2', name: 'l2', loading_percent: 55, pl_mw: 0.08, p_from_mw: 7, q_from_mvar: 1, i_from_ka: 0.07, p_to_mw: -6.92, q_to_mvar: -0.9, i_to_ka: 0.07 },
    ],
    transformers: [
        { id: 't1', name: 't1', loading_percent: 60, pl_mw: 0.02, p_hv_mw: 12, q_hv_mvar: 2, p_lv_mw: -11.98, q_lv_mvar: -2 },
    ],
    externalgrids: [{ id: 'e1', name: 'e1', p_mw: 12.0, q_mvar: 1.0, pf: 0.99, q_p: 0.08 }],
    loads:         [{ id: 'ld1', name: 'ld1', p_mw: 11.85, q_mvar: 1.0 }],
};

const stressed = {
    busbars: [
        { id: 'b1', name: 'b1', vm_pu: 1.00 },
        { id: 'b2', name: 'b2', vm_pu: 0.86 }, // critical low
        { id: 'b3', name: 'b3', vm_pu: 1.07 }, // warn high
        { id: 'b4', name: 'b4', vm_pu: 0.93 }, // warn low
    ],
    lines: [
        { id: 'l1', name: 'l1', loading_percent: 110 },
        { id: 'l2', name: 'l2', loading_percent: 92  },
    ],
    transformers: [{ id: 't1', name: 't1', loading_percent: 78, pl_mw: 0.05 }],
    externalgrids:           [{ id: 'e1', name: 'e1',  p_mw: 100, q_mvar: 30 }],
    staticgenerators:        Array.from({ length: 30 }, (_, i) => ({ id: 'sg' + i, name: 'sg' + i, p_mw: 15 })),
    asymmetricstaticgenerators: [{ id: 'asg1', name: 'asg1', p_a_mw: 5, p_b_mw: 5, p_c_mw: 5 }],
    storages:                [{ id: 's1', name: 's1', p_mw: -10 }],
    loads:                   [{ id: 'ld1', name: 'ld1', p_mw: 580 }],
    pvsystems:               [{ id: 'pv1', name: 'pv1', p_mw: 5 }],
};

// ---------- Test 1: KPI cells, healthy ----------------------------------
console.log('\nTest 1: buildKpiCells(healthy)');
const m1 = win.computeNetworkHealthMetrics(healthy);
const k1 = I.buildKpiCells(m1);
assert(Array.isArray(k1) && k1.length === 6, '6 KPI cards produced');
assert(k1[0].label === 'Total Generation' && parseFloat(k1[0].value) === 12, 'gen card carries 12 MW');

// ---------- Test SC: short-circuit KPI cells ------------------------------
console.log('\nTest SC: buildScKpiCells');
if (typeof win.computeShortCircuitMetrics !== 'function') {
    console.error('FAIL: computeShortCircuitMetrics not exposed');
    process.exit(1);
}
const scPayload = {
    study: 'shortcircuit',
    busbars: [{ id: 'b1', name: 'b1', ikss_ka: 5.5, ip_ka: 14, ith_ka: 5.5, rk_ohm: 0.01, xk_ohm: 0.04 }],
};
const mSc = win.computeShortCircuitMetrics(scPayload);
const kSc = I.buildKpiCells(mSc);
assert(kSc[0].label === "Highest Ik''" && parseFloat(kSc[0].value) === 5.5 && kSc[0].sub === 'b1', 'highest Ik\'\' and where it is');
assert(mSc.status.text === 'Calculated' && !mSc.issues.length, 'no verdict and no alarm without a rating');
const scBus = I.buildScBusRows(scPayload, () => '');
assert(Array.isArray(scBus) && scBus.length === 1, 'SC bus rows');
assert(I.buildScBreakingRows(scPayload, () => '').length === 0, 'no breaking rows without Ib in the result');
const scBreaking = {
    study: 'shortcircuit',
    study_params: { standard: 'iec60909', t_min_ms: 50 },
    busbars: [{ id: 'b1', name: 'b1', ikss_ka: 18.2, ip_ka: 47.5, ith_ka: 18.6, rk_ohm: 0.04, xk_ohm: 0.7,
                ib_ka: 18.2, idc_ka: 10.7, ib_asym_ka: 21.1, dc_percent: 41.6, xr_dc: 17.9, tau_dc_ms: 57 }],
    breaker_duties: [{ id: 'q1', name: 'Q1', status: 'check', making_pass: true, breaking_pass: true,
                       dc_status: 'check', ip_ka: 47.5, making_rating_ka: 50, making_rating_source: 'derived',
                       ib_ka: 18.2, breaking_rating_ka: 20, dc_percent: 41.6, rated_dc_percent: 32.9,
                       ib_asym_ka: 21.1, breaking_asym_rating_ka: 22.07, t_cp_ms: 50 }],
};
const brkRows = I.buildScBreakingRows(scBreaking, () => '');
assert(brkRows.length === 1 && brkRows[0][3] === '18.200' && brkRows[0][7] === '41.6', 'breaking rows: Ib and DC %');
const cbRows = I.buildScBreakerRows(scBreaking, () => '');
assert(cbRows.length === 1 && cbRows[0][2] === '47.50 / 50.00*' && cbRows[0][9] === 'CHECK', 'breaker rows: derived Ima and CHECK');
const secTitles = I.buildScDetailedSections(scBreaking, null).map(s => s.title);
assert(secTitles.some(t => t.startsWith('Breaking currents at contact parting (t_min = 50 ms)')), 'breaking section in detailed results');
assert(secTitles.includes('Circuit breakers (IEC 62271-100)'), 'breaker section in detailed results');
const kBrk = I.buildScKpiCells(win.computeShortCircuitMetrics(scBreaking));
assert(kBrk[5].cls === 'warn' && kBrk[5].sub.includes('to confirm'), 'duty KPI warns for a breaker to confirm');
assert(win.computeShortCircuitMetrics(scBreaking).status.text === '1 breaker to confirm', 'so does the status');
assert(k1[1].label === 'Total Load',                                     'load card present');
assert(k1[2].label === 'System Losses',                                  'losses card present');
assert(k1[3].label === 'Voltage Range' && k1[3].cls === 'good',         'voltage card good');
assert(k1[5].label === 'Over a limit'  && parseInt(k1[5].value) === 0,  'nothing over a limit on healthy net');

// ---------- Test 2: KPI cells, stressed ---------------------------------
console.log('\nTest 2: buildKpiCells(stressed)');
const m2 = win.computeNetworkHealthMetrics(stressed);
const k2 = I.buildKpiCells(m2);
assert(k2[3].cls === 'danger',                                           'voltage card flagged danger');
assert(k2[4].cls === 'danger' || k2[4].cls === 'warn',                  'loading card flagged');
const over = m2.busBuckets.danger + m2.equipmentBuckets.danger, near = m2.busBuckets.warn + m2.equipmentBuckets.warn;
assert(over >= 2 && near >= 1 && k2[5].value === String(over) && k2[5].sub === `${near} near a limit`, 'over a limit and near one are counted apart');

// ---------- Test 3: breakdown rows --------------------------------------
console.log('\nTest 3: breakdown rows include trailing TOTAL');
const genRows = I.buildBreakdownRows(m2.breakdownGen, m2.totalGen);
assert(genRows[genRows.length - 1][0] === 'TOTAL', 'gen breakdown ends with TOTAL row');
const loadRows = I.buildBreakdownRows(m2.breakdownLoad, m2.totalLoad);
assert(loadRows[loadRows.length - 1][0] === 'TOTAL', 'load breakdown ends with TOTAL row');

// ---------- Test 4: bus rows sorted asc, classified ---------------------
console.log('\nTest 4: buildBusRows sorted by vm_pu and classified');
const busRows = I.buildBusRows(stressed, () => '');
assert(busRows.length === 4, '4 bus rows');
assert(busRows[0][4] === 'CRITICAL', 'lowest voltage bucket = CRITICAL');
assert(busRows.find(r => r[4] === 'WARN'), 'at least one WARN bucket');
const vmAsc = busRows.map(r => parseFloat(r[2]));
for (let i = 1; i < vmAsc.length; i++) {
    assert(vmAsc[i - 1] <= vmAsc[i], `bus row ${i} sorted ascending`);
}

// ---------- Test 5: loading rows include all branch types ---------------
console.log('\nTest 5: buildLoadingRows orders desc and supports lines + trafos');
const loadingRows = I.buildLoadingRows(stressed, () => '');
assert(loadingRows.length === 3, 'lines + trafo present (3 rows)');
assert(loadingRows[0][0] === 'Line' && parseFloat(loadingRows[0][3]) === 110, 'most-loaded first');
assert(loadingRows[0][4] === 'CRITICAL', 'overload classified');

// ---------- Test 6: detailed sections cover relevant categories ---------
console.log('\nTest 6: buildDetailedSections (stressed)');
const sections = I.buildDetailedSections(stressed);
const titles = sections.map(s => s.title);
assert(titles.includes('Buses')                       , 'has Buses section');
assert(titles.includes('Lines')                       , 'has Lines section');
assert(titles.includes('Transformers (2W)')          , 'has 2W Trafo section');
assert(titles.includes('External grids')              , 'has External grids section');
assert(titles.includes('Static generators')           , 'has SGen section');
assert(titles.includes('Asymmetric static generators'), 'has Asym SGen section');
assert(titles.includes('Storages')                    , 'has Storage section');
assert(titles.includes('Loads')                       , 'has Loads section');
assert(titles.includes('PV systems')                  , 'has PV section');

const sgenSec = sections.find(s => s.title === 'Static generators');
assert(sgenSec.rows.length === 30, 'SGen table has 30 rows');

// ---------- Test 7: tolerant of OpenDSS lowercase transformers3w --------
console.log('\nTest 7: detailed sections accept transformers3w (OpenDSS)');
const dssLike = {
    busbars: [{ id: 'b1', name: 'b1', vm_pu: 1.0 }],
    transformers3w: [{ id: 't1', name: 't1', loading_percent: 75, pl_mw: 0.1 }],
};
const dssSections = I.buildDetailedSections(dssLike);
assert(dssSections.find(s => s.title === 'Transformers (3W)'),
    'transformers3w (lowercase) becomes a 3W section');

// ---------- Test 8: scoreStatus mapping ---------------------------------
console.log('\nTest 8: scoreStatus thresholds');
assert(win._networkHealthInternals.scoreStatus(0,   false).text === 'Did not converge', 'non-converged labelled');
assert(win.computeShortCircuitMetrics({ busbars: [] }).status.text === 'No short-circuit currents', 'SC zeros labelled');
assert(win._networkHealthInternals.scoreStatus(95,  true).text  === 'Excellent',         '95 = Excellent');
assert(win._networkHealthInternals.scoreStatus(80,  true).text  === 'Healthy',           '80 = Healthy');
assert(win._networkHealthInternals.scoreStatus(65,  true).text  === 'Acceptable',        '65 = Acceptable');
assert(win._networkHealthInternals.scoreStatus(45,  true).text  === 'Stressed',          '45 = Stressed');
assert(win._networkHealthInternals.scoreStatus(20,  true).text  === 'Critical',          '20 = Critical');

// ---------- Test 9: slug helper sanitises filenames ---------------------
console.log('\nTest 9: slug() sanitises project names');
assert(I.slug('Offshore Wind / Phase 1') === 'Offshore_Wind_Phase_1' ||
       I.slug('Offshore Wind / Phase 1') === 'Offshore_Wind___Phase_1' ||
       /^Offshore_Wind/.test(I.slug('Offshore Wind / Phase 1')),
       'spaces and special chars replaced');
assert(I.slug('') === 'report', 'empty falls back to "report"');

// ---------- Test 10: stressed net under-counting fix regression ---------
console.log('\nTest 10: 30 sgens + 1 asym sgen + storage discharge + ext_grid + pv');
const k3 = I.buildKpiCells(m2);
const totalGenCard = k3.find(c => c.label === 'Total Generation');
//   30*15 + 15 (asym) + 10 (storage discharge) + 100 (ext_grid) + 5 (pv) = 580 MW
assert(Math.abs(parseFloat(totalGenCard.value) - 580) < 1e-3,
    'Total generation card sums every category (gross 580 MW)');

// ---------- Test 11: wards, FACTS and DC elements -----------------------
console.log('\nTest 11: wards and DC loads are consumption, not losses; FACTS and DC elements have tables');
const dcNet = {
    busbars: [{ id: 'b1', name: 'b1', vm_pu: 1.0 }],
    externalgrids: [{ id: 'g', name: 'g', p_mw: 32.1, q_mvar: 0 }],
    wards: [{ id: 'w', name: 'w', p_mw: 5, q_mvar: 1, vm_pu: 1 }], extendedwards: [{ id: 'x', name: 'x', p_mw: 2, q_mvar: 0, vm_pu: 1 }],
    loadsdc: [{ id: 'l', name: 'l', p_mw: 40 }], sourcesdc: [{ id: 's', name: 's', p_mw: 15, vm_pu: 1 }],
    vscs: [{ id: 'v', name: 'v', p_mw: 25.1, q_mvar: -2, vm_pu: 1, p_dc_mw: -25, vm_dc_pu: 1 }],
    svcs: [{ id: 'c', name: 'c', q_mvar: -17.1, x_ohm: -700, thyristor_firing_angle_degree: 180, vm_pu: 0.994 }],
    dclines: [{ id: 'd', name: 'd', p_from_mw: 25, q_from_mvar: 0, p_to_mw: -24, q_to_mvar: 0, pl_mw: 1 }],
};
const dcMetrics = win.computeNetworkHealthMetrics(dcNet);
assert(Math.abs(dcMetrics.totalGen - 47.1) < 1e-6 && Math.abs(dcMetrics.totalLoad - 47) < 1e-6 && Math.abs(dcMetrics.totalLosses - 0.1) < 1e-6,
    `balance: ${dcMetrics.totalGen} MW in, ${dcMetrics.totalLoad} MW out, ${dcMetrics.totalLosses} MW lost`);
const dcTables = I.buildDetailedSections(dcNet).map((t) => t.title);
for (const title of ['Wards', 'Extended wards', 'DC loads', 'DC sources', 'Converters (VSC)', 'Static var compensators (SVC)', 'DC lines']) {
    assert(dcTables.includes(title), `table "${title}"`);
}
const svcTable = I.buildDetailedSections(dcNet).find((t) => /SVC/.test(t.title));
assert(svcTable.rows[0].length === svcTable.head.length && svcTable.rows[0].includes('-17.100') && svcTable.rows[0].includes('180.0'), 'SVC row matches its headings');

console.log('\nAll engineering report smoke tests passed.');
