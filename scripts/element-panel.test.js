/**
 * The panel with the data of the selected element (js/electrisim/elementPanel): its fields exist in the data of the
 * elements, numbers as they are typed, lines of results, the summary of the network.
 * Run: node scripts/element-panel.test.js
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');

const js = path.join(__dirname, '..', 'src', 'main', 'webapp', 'js', 'electrisim');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'elx-panel-'));
fs.writeFileSync(path.join(tmp, 'package.json'), '{"type":"module"}');
for (const file of ['fields.js', 'find.js', 'missing.js', 'resultRows.js', 'summary.js']) {
    fs.writeFileSync(path.join(tmp, file), fs.readFileSync(path.join(js, 'elementPanel', file), 'utf8').replace(/\.js\?v=[0-9a-f]+/g, '.js'));
}
const load = (file) => import(pathToFileURL(path.join(tmp, file)).href);

(async () => {
    const { FIELDS, SIDES, isTrue, numberText, shown, yesText } = await load('fields.js');
    const { resultRows } = await load('resultRows.js');
    const { summaryOf } = await load('summary.js');

    // Every field is one that new elements have: a wrong name would show nothing and add data that no study reads.
    const configure = fs.readFileSync(path.join(js, 'configureAttributes.js'), 'utf8');
    const functionOf = { 'DC Bus': 'DcBus', 'Load DC': 'LoadDc', 'Source DC': 'SourceDc', VSC: 'Vsc', 'B2B VSC': 'B2bVsc' };
    for (const [type, fields] of Object.entries(FIELDS)) {
        const name = `configure${functionOf[type] || type.replace(/ /g, '')}Attributes`;
        const body = configure.slice(configure.indexOf(`export function ${name}(`)).split(/^}/m)[0];
        assert.ok(body.startsWith('export function'), `${name} exists`);
        for (const field of fields) {
            assert.ok(body.includes(`setAttribute("${field.name}"`) || body.includes(`setAttribute('${field.name}'`), `${type}: ${field.name} is in its data`);
            assert.ok(field.label && field.label.length <= 18, `${type}: "${field.label}" fits beside its value`);
        }
        assert.strictEqual(new Set(fields.map((f) => f.name)).size, fields.length, `${type}: no field twice`);
    }
    assert.deepStrictEqual(SIDES.Transformer, ['HV', 'LV']);

    // What is typed.
    assert.deepStrictEqual(['12,5', ' 1 000 ', '-3', '.5', '1e-3', '+4', '', 'abc', '1.2.3', '5 MW'].map(numberText), ['12.5', '1000', '-3', '.5', '1e-3', '4', null, null, null, null]);
    assert.deepStrictEqual(['110.0', '0.30000000000000004', '', null, 'Dyn', '0'].map(shown), ['110', '0.3', '', '', 'Dyn', '0']);
    assert.deepStrictEqual(['True', 'true', '1', 'False', '', null].map(isTrue), [true, true, true, false, false, false]);
    assert.deepStrictEqual([yesText(false, 'True'), yesText(true, 'false'), yesText(true, null)], ['False', 'true', 'true']);

    // Results as studies write them, with and without the name of the element: plain names, each side for itself.
    const said = (text, name) => resultRows(text, name).map((r) => `${r.at ? `${r.at} / ` : ''}${r.label} ${r.value}${r.unit ? ` ${r.unit}` : ''}${r.note ? ` (${r.note})` : ''}`);
    assert.deepStrictEqual(said('Town\nP[MW]: 5.000\nQ[MVar]: 1.000 (inductive, consumed)', 'Town'), ['Active power 5.000 MW', 'Reactive power 1.000 Mvar (inductive, consumed)']);
    assert.deepStrictEqual(said('Bus 1\n   U[pu]: 1.032\n   U[deg]: -3.696\n   Q≈0 (unity PF)\n   PF: 0.000\n   Q/P: 0.000', 'Bus_1'),
        ['Voltage 1.032 p.u.', 'Voltage angle -3.696 °', 'Reactive power ≈ 0 Mvar (unity PF)', 'Power factor 0.000', 'Q/P 0.000']);
    assert.deepStrictEqual(said('T 1\nP flow: A → B  (6.9 MW)\nP_HV[MW]: 6.9\n@HV: Q=2.5 MVar out of bus (inductive draw)\nP_LV[MW]: -6.8\n@LV: Q=-2.2 MVar into bus (capacitive supply)\ni_HV[kA]: 0.04\ni_LV[kA]: 0.67\nloading[%]: 46.05', 'T 1'),
        ['Power flow A → B', 'Loading 46.05 %', 'HV side / Active power 6.9 MW', 'HV side / Reactive power 2.5 Mvar (out of bus (inductive draw))', 'HV side / Current 0.04 kA',
            'LV side / Active power -6.8 MW', 'LV side / Reactive power -2.2 Mvar (into bus (capacitive supply))', 'LV side / Current 0.67 kA']);
    assert.deepStrictEqual(said('Line 1\nP flow: ≈ 0 MW\n@Bus 2: Q≈0\n  i=0.141 kA\nLoading: 21.5 %\n@Bus: 1: P=1.5, Q=0.3 MVar out of bus (inductive draw)\n  i=0.2 kA', 'Line 1'),
        ['Power flow ≈ 0 MW', 'Loading 21.5 %', 'At Bus 2 / Reactive power ≈ 0 Mvar', 'At Bus 2 / Current 0.141 kA', 'At Bus: 1 / Active power 1.5 MW',
            'At Bus: 1 / Reactive power 0.3 Mvar (out of bus (inductive draw))', 'At Bus: 1 / Current 0.2 kA']);
    assert.deepStrictEqual(said('Line 1\nP flow: Bus 2 → Bus 1  (32.063 MW)\n@Bus 2: Q=1.000 MVar out of bus (inductive draw)', 'Line 1').slice(0, 2), ['Power flow Bus 2 → Bus 1', 'Active power 32.063 MW']);
    assert.deepStrictEqual(said('Switch\nclosed: false\nP_A[MW]: 1\np_l[MW]: 0.1\nq_l[MVar]: 0.2\nikss_hv[kA]: 3.6\nip[kA]: 10\nrk[ohm]: 0.5'),
        ['Position open', 'Active losses 0.1 MW', 'Reactive losses 0.2 Mvar', 'Peak current ip 10 kA', 'Fault resistance Rk 0.5 Ω', 'Phase A / Active power 1 MW', 'HV side / Fault current Ikss 3.6 kA']);
    // What is not known is not touched.
    assert.deepStrictEqual(resultRows('Uab/bc/ca[kV]: 20.1/20.0/20.1\nI½ sym[kA]: 12.3\nTap: 3 of 5 steps\nNot in service').map(({ label, value, unit, figure }) => [label, value, unit, figure]),
        [['Uab/bc/ca', '20.1/20.0/20.1', 'kV', false], ['I½ sym', '12.3', 'kA', true], ['Tap', '3 of 5 steps', '', false], ['', 'Not in service', '', false]]);
    assert.deepStrictEqual(resultRows(''), []);

    // The network in figures; what is out of service gives no power.
    const element = (type, data = {}) => ({ type, get: (name) => (name in data ? data[name] : null) });
    const rows = summaryOf([
        element('Bus'), element('DC Bus'), element('Load', { p_mw: '4', q_mvar: '1', scaling: '0.5' }), element('Load', { p_mw: '3', in_service: 'False' }),
        element('Asymmetric Load', { p_a_mw: '1', p_b_mw: '1', p_c_mw: '1' }), element('Load 1ph', { p_kw: '500' }), element('Line', { length_km: '3.5' }), element('Line', { length_km: '1' }),
        element('Transformer', { sn_mva: '25', parallel: '2' }), element('Three Winding Transformer', { sn_hv_mva: '40' }), element('Static Generator', { p_mw: '2' }), element('Text')
    ]);
    assert.deepStrictEqual(rows, [
        { name: 'Busbars', count: 2, note: '' }, { name: 'Lines', count: 2, note: '4.5 km' }, { name: 'Transformers', count: 2, note: '90 MVA' },
        { name: 'Generators', count: 1, note: '2 MW' }, { name: 'Loads', count: 4, note: '5.5 MW, 0.5 Mvar' }
    ]);

    // Finding an element: the best match first, names in their natural order, else the type.
    const { find, matchOf } = await load('find.js');
    const named = ['12 MV Bus', 'Bus 10', 'Bus 2', 'Main_Bus', 'Town', 'Pump M2 1.2 MW'].map((name) => ({ name, type: /Bus/.test(name) ? 'Bus' : name === 'Town' ? 'Load' : 'Motor' }));
    const hits = (typed) => find(named, typed).map(({ name }) => name);
    assert.deepStrictEqual(hits('bus'), ['Bus 2', 'Bus 10', '12 MV Bus', 'Main_Bus']);
    assert.deepStrictEqual(hits('main bus'), ['Main_Bus']);
    assert.deepStrictEqual(hits('bus 12'), ['12 MV Bus'], 'words in any order');
    assert.deepStrictEqual(hits('motor'), ['Pump M2 1.2 MW'], 'by the type when no name says it');
    assert.deepStrictEqual([hits('  '), hits('xyz')], [[], []]);
    assert.deepStrictEqual(['Town', 'Townhall', 'Old Town', 'Downtown', 'City'].map((name) => matchOf(name, 'town')), [0, 1, 2, 3, -1]);

    // What is still to be entered.
    const { isSupplied, labelsOf, missingIn } = await load('missing.js');
    const missing = (type, data) => missingIn(type, element(type, data).get);
    assert.deepStrictEqual(missing('Bus', { vn_kv: '0' }), ['vn_kv']);
    assert.deepStrictEqual(missing('Line', { length_km: '0', r_ohm_per_km: '0', x_ohm_per_km: '0' }), ['length_km', 'x_ohm_per_km']);
    assert.deepStrictEqual(missing('Line', { length_km: '2', r_ohm_per_km: '0.1', x_ohm_per_km: '0' }), [], 'one part of the impedance is enough');
    assert.deepStrictEqual(missing('Load', { p_mw: '0', q_mvar: '-1' }), []);
    assert.deepStrictEqual(missing('Load', { p_mw: '0', q_mvar: '0', in_service: 'false' }), [], 'nothing for what is out of service');
    assert.deepStrictEqual(missing('Transformer', { sn_mva: '25', vn_hv_kv: '110', vn_lv_kv: '0', vk_percent: '10' }), ['vn_lv_kv']);
    assert.deepStrictEqual(missing('Generator', { p_mw: '0' }), []);
    assert.strictEqual(labelsOf('Line', ['length_km', 'x_ohm_per_km']), 'length, reactance');
    assert.strictEqual(labelsOf('Three Winding Transformer', ['vk_hv_percent']), 'uk HV-MV');
    assert.deepStrictEqual([isSupplied([element('Generator', { slack: 'false' })]), isSupplied([element('Generator', { slack: 'true' })]), isSupplied([element('External Grid')])], [false, true, true]);

    fs.rmSync(tmp, { recursive: true, force: true });
    console.log(`element-panel: fields of ${Object.keys(FIELDS).length} elements, numbers, results and summary are right`);
})().catch((e) => {
    fs.rmSync(tmp, { recursive: true, force: true });
    console.error(e);
    process.exit(1);
});
