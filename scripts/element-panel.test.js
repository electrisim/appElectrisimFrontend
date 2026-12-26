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
for (const file of ['fields.js', 'missing.js', 'summary.js']) {
    fs.writeFileSync(path.join(tmp, file), fs.readFileSync(path.join(js, 'elementPanel', file), 'utf8').replace(/\.js\?v=[0-9a-f]+/g, '.js'));
}
const load = (file) => import(pathToFileURL(path.join(tmp, file)).href);

(async () => {
    const { FIELDS, SIDES, isTrue, numberText, resultLines, shown, yesText } = await load('fields.js');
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

    // Results as studies write them, with and without the name of the element.
    assert.deepStrictEqual(resultLines('Town\nP[MW]: 5.000\nQ[MVar]: 1.000 (inductive, consumed)', 'Town'),
        [{ label: 'P', value: '5.000', unit: 'MW' }, { label: 'Q', value: '1.000 (inductive, consumed)', unit: 'MVar' }]);
    assert.deepStrictEqual(resultLines('U[pu]: 1.02\n@HV Q=0.1 MVar into bus', 'Bus 1'), [{ label: 'U', value: '1.02', unit: 'pu' }, { label: '', value: '@HV Q=0.1 MVar into bus', unit: '' }]);
    assert.deepStrictEqual(resultLines(''), []);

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
