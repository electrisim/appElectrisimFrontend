/**
 * Further P-Q and U-Q studies on a wind farm design (owfDesign/furtherStudies.js): what they found, settings, tables.
 * Run: node scripts/owf-further-studies.test.js
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, '../src/main/webapp/js/electrisim/owfDesign/furtherStudies.js');

(async () => {
    const m = await import(`data:text/javascript;base64,${Buffer.from(fs.readFileSync(file, 'utf8')).toString('base64')}`);
    const flow = (name, pct) => ({ lines: [{ name, loading_percent: pct }], transformers: [{ name: 'T', loading_percent: 40 }] });
    const pq = { grid_code_pq_results: {
        curves: {
            '1.0000': { p_min_mw: [0, 50, 100], p_max_mw: [0, 50, 98], q_min_mvar: [-40, -40, -30], q_max_mvar: [45, 45, 35] },
            '0.9000': { p_min_mw: [0, 100], p_max_mw: [0, 100], q_min_mvar: [-20, -20], q_max_mvar: [40, 20] }
        },
        requirements: { '1.0000': { p_mw: [0, 98], q_req_min_mvar: [-25, -25], q_req_max_mvar: [30, 30] }, '0.9000': { p_mw: [0, 100], q_req_min_mvar: [-25, -25], q_req_max_mvar: [30, 30] } },
        compliance: { '1.0000': true, '0.9000': false }, warnings: ['a'],
        point_loadflows: { '1.0000': { q_max: { 0: flow('Sea cable 1', 60), 50: flow('Sea cable 1', 93.4) }, q_min: { 0: flow('Sea cable 2', 71) } } }
    } };
    const s = m.summarise('pq', pq);
    assert.deepStrictEqual(s.levels.map((l) => l.name), ['0.9 pu', '1 pu'], 'the voltages in order');
    assert.strictEqual(s.met, false);
    const [low, one] = s.levels;
    assert.ok(Math.abs(one.reserve_max - 5) < 1e-9, `reserve on the supplying side: ${one.reserve_max}`);
    assert.ok(Math.abs(one.reserve_min - 5.4) < 1e-9, `the reserve is taken at the points of the requirement: ${one.reserve_min}`);
    assert.ok(low.reserve_max === -10 && low.reserve_min === -5, 'missing reactive power is negative');
    assert.deepStrictEqual(s.hardest, { name: 'Sea cable 1', loading_pct: 93.4, u_pu: 1, side: 'q_max' });
    assert.ok(/not met at 0\.9 pu/.test(s.text) && /-10 Mvar/.test(s.text) && /93 %, where the range of reactive power ends: Sea cable 1/.test(s.text), s.text);
    assert.strictEqual(one.rows[1][1], -40, 'Q min at the power of the other edge');

    const uq = { grid_code_vq_results: { uq_curve: { u_pu: [0.9, 1, 1.1], q_max_mvar: [40, 30, 10], q_min_mvar: [-5, -30, -40], p_mw: 100 }, p_pcc_mw: 96.4, uq_requirements: { u_pu: [0.9, 1.1], q_req_min_mvar: [0, -30], q_req_max_mvar: [30, 0] }, uq_compliance: true } };
    const u = m.summarise('uq', uq);
    assert.ok(u.met && u.levels.length === 1 && u.levels[0].name === '96 MW' && u.hardest === null);
    assert.ok(Math.abs(u.levels[0].reserve_max - 10) < 1e-9 && Math.abs(u.levels[0].reserve_min - 5) < 1e-9, JSON.stringify(u.levels[0]));
    assert.strictEqual(m.summarise('pq', {}).met, null, 'an empty answer is no result');
    assert.ok(/No grid code requirement/.test(m.summarise('pq', { grid_code_pq_results: { curves: { '1.0000': pq.grid_code_pq_results.curves['1.0000'] } } }).text));

    const result = { network: { elements: { 1: { name: 'owf_poc', vn_kv: '400' } } } };
    const params = { grid_code_template_name: 'Test code', voltage_levels: [0.9, 1], p_start_pct: 0, p_end_pct: 100, p_step_pct: 10, q_dispatch_mode: 'local', i_trf_ctrl: true, limit_overloads: false, max_loading_percent: 100 };
    const entry = m.furtherEntry('pq', pq, params, { pnMw: '100' }, result, 25, new Date('2026-12-29T10:00:00Z'));
    assert.ok(entry.name === 'P-Q capability, analysis 1' && entry.inReport && m.stillValid(entry, result));
    assert.strictEqual(m.furtherEntry('pq', pq, params, {}, { ...result, further: [entry] }).name, 'P-Q capability, analysis 2');
    assert.deepStrictEqual(m.reported({ ...result, further: [entry, { ...entry, inReport: false }] }), [entry]);
    const changed = { network: { elements: { 1: { name: 'owf_poc', vn_kv: '220' } } }, further: [entry] };
    assert.ok(!m.stillValid(entry, changed) && !m.reported(changed).length, 'a study of an earlier network does not go into the report');
    assert.deepStrictEqual(entry.settings[1], ['Voltages at the connection point', '0.9, 1 pu']);
    assert.ok(m.settingRows('uq', { ...params, p_max_pct: 80, limit_overloads: true, max_loading_percent: 95 }).some((r) => r[1] === 'yes, above 95 %'));

    assert.ok(entry.settings.some((r) => r[1] === 'up to 25 % of it, as in the design') && m.settingRows('pq', params).some((r) => r[1] === 'the whole of it') && m.settingRows('pq', params, 0).some((r) => /not used/.test(r[1])));

    // the turbines as the design uses them: no more at part load than at full power, and of that a share
    const wt = { typ: 'Wind Turbine', sn_mva: '20', q_cap_u_json: '[0.9, 1.0, 1.1]', q_capability_curve_json: JSON.stringify([{ p_mw: 0, q_min_mvar: -16, q_max_mvar: 16 }, { p_mw: 15, q_min_mvar: -6.5, q_max_mvar: 6.5 }]) };
    const limited = m.limitTurbines({ 1: wt, 2: { typ: 'Bus0' } }, 0.5);
    assert.deepStrictEqual(JSON.parse(limited[1].q_capability_curve_json).map((r) => r.q_max_mvar), [3.25, 3.25]);
    assert.deepStrictEqual(JSON.parse(limited[1].q_cap_qmin_json), Array(3).fill([-0.1625, -0.1625]));
    assert.ok(limited[2].typ === 'Bus0' && wt.q_cap_qmin_json === undefined, 'the network of the result stays as it is');

    const points = m.pointTable(entry);
    assert.ok(points.head.length === points.digits.length && points.rows.length === 5 && points.rows.every((r) => r.length === points.head.length) && points.rows[0][0] === '0.9 pu');
    assert.deepStrictEqual(m.pointTable({ ...entry, kind: 'uq', summary: u }).head[0], 'U pu');
    assert.deepStrictEqual(m.levelTable(entry).rows.map((r) => r[1]), ['not met', 'met']);
    console.log('Further studies on a wind farm design: all checks passed');
})().catch((err) => { console.error(err); process.exit(1); });
