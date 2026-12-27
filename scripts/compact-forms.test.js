/**
 * Data dialogs: the parts of a label (utils/compactForms.js), and what Apply must not change (dialogs/EditDataDialog.js):
 * "True" stays true, a choice that the dialog does not list stays chosen.
 * Run: node scripts/compact-forms.test.js
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const js = path.join(__dirname, '..', 'src', 'main', 'webapp', 'js', 'electrisim');

const bare = (file) => fs.readFileSync(path.join(js, 'utils', file), 'utf8').replace(/^export /gm, '').replace(/^import .*$/gm, '');
const { labelParts, unitOfField } = vm.runInNewContext(`${bare('unitNames.js')}\n${bare('compactForms.js')}\n;({ labelParts, unitOfField })`, {});
const parts = (text, id) => Object.values(labelParts(text, id));
assert.deepStrictEqual(parts('Active Power (p_mw) [MW]', 'p_mw'), ['Active Power', 'p_mw', 'MW']);
assert.deepStrictEqual(parts('Name (name)', 'name'), ['Name', 'name', '']);
assert.deepStrictEqual(parts('Active Power (MW) (p_mw)', 'p_mw'), ['Active Power', 'p_mw', 'MW']);
assert.deepStrictEqual(parts('Reactive Power (MVar)', 'q_mvar'), ['Reactive Power', '', 'Mvar'], 'a unit in brackets, in one spelling');
assert.deepStrictEqual(parts('Active Power (MW) \u2014 from curve', 'p_mw'), ['Active Power \u2014 from curve', '', 'MW']);
assert.deepStrictEqual(parts('Length (length_km)', 'esim-line-length_km'), ['Length', 'length_km', '']);
assert.deepStrictEqual(parts('Peak Power (Pmpp) [kW]', 'pmpp'), ['Peak Power', 'Pmpp', 'kW']);
assert.deepStrictEqual(parts('Voltage Angle [degrees]', 'va_degree'), ['Voltage Angle', '', '\u00b0']);
assert.deepStrictEqual(parts('Voltage setpoint [pu] (vm_set_pu)', 'vm_set_pu'), ['Voltage setpoint', 'vm_set_pu', 'p.u.']);
assert.deepStrictEqual(parts('X/R (XRdp) (XRdp)', 'XRdp'), ['X/R', 'XRdp', '']);
assert.deepStrictEqual(parts('% Charge Rate', 'pct_charge'), ['Charge Rate', '', '%']);
assert.deepStrictEqual(parts('Maximum loading (OPF) [%]', 'max_loading_percent'), ['Maximum loading (OPF)', '', '%'], 'other brackets stay in the name');
assert.deepStrictEqual(parts('OPF marginal cost (linear)', 'opf_marginal_cost'), ['OPF marginal cost (linear)', '', ''], 'what is not its name in the data stays');
assert.deepStrictEqual(parts('Impedance [Ω]'), ['Impedance', '', 'Ω']);

// The unit when a label has none: from the name of the field.
assert.deepStrictEqual(['sn_hv_mva', 'vk_hv_percent', 'r0_ohm_per_km', 'c_nf_per_km', 'max_i_ka', 'shift_mv_degree', 'endtemp_degree', 'wind_speed_ms', 'pfe_kw'].map(unitOfField),
    ['MVA', '%', '\u03a9/km', 'nF/km', 'kA', '\u00b0', '\u00b0C', 'm/s', 'kW']);
assert.deepStrictEqual(['tap_pos', 'scaling', 'phases', 'cos_phi', 'price_per_mwh', 'parallel', 'name', ''].map(unitOfField), ['', '', '', '', '', '', '', '']);

// The data as the dialogs get them.
const source = fs.readFileSync(path.join(js, 'dialogs', 'EditDataDialog.js'), 'utf8');
const code = source.slice(source.indexOf('const keepChoices='), source.indexOf('};', source.indexOf('const dialogData=') + 20) + 2);
const element = (data) => ({
    get attributes() { return Object.entries(data).map(([name, value]) => ({ name, value })); },
    getAttribute: (name) => (name in data ? data[name] : null), setAttribute: (name, value) => { data[name] = value; }, cloneNode: () => element({ ...data }), data
});
const select = (id, options) => ({ id, options: options.map((value) => ({ value })), value: options[0], add(option) { this.options.push(option); } });
const selects = [select('vector_group', ['YNynd', 'YNdyn']), select('type', ['delta', 'wye']), select('tap_side', ['hv', 'lv'])];
const later = [];
const context = { document: { querySelectorAll: () => selects }, window: { setTimeout: (run) => later.push(run) }, Option: function Option(text, value) { this.value = value; } };
const dialogData = vm.runInNewContext(`${code}\n;dialogData`, context);
const cell = element({ controllable: 'True', in_service: 'False', closed: 'true', name: 'True North', vector_group: 'YNyn0yn0', type: 'Wye' });
assert.deepStrictEqual({ ...dialogData(cell).data }, { controllable: 'true', in_service: 'false', closed: 'true', name: 'True North', vector_group: 'YNyn0yn0', type: 'Wye' });
assert.strictEqual(cell.data.controllable, 'True', 'the element itself is not touched');
later.forEach((run) => run());
assert.deepStrictEqual(selects.map((s) => s.value), ['YNyn0yn0', 'wye', 'hv']);
assert.ok(!/[^.]populateDialog\(this\.cell\.value\)/.test(source) && (source.match(/populateDialog\(dialogData\(/g) || []).length > 30, 'every dialog gets its data this way');
console.log('compact-forms: labels, truth and choices are right');
