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

const { labelParts } = vm.runInNewContext(`${fs.readFileSync(path.join(js, 'utils', 'compactForms.js'), 'utf8').replace(/^export /gm, '')}\n;({ labelParts })`, {});
const parts = (text, id) => Object.values(labelParts(text, id));
assert.deepStrictEqual(parts('Active Power (p_mw) [MW]', 'p_mw'), ['Active Power', 'p_mw', 'MW']);
assert.deepStrictEqual(parts('Name (name)', 'name'), ['Name', 'name', '']);
assert.deepStrictEqual(parts('Active Power (MW) (p_mw)', 'p_mw'), ['Active Power (MW)', 'p_mw', '']);
assert.deepStrictEqual(parts('OPF marginal cost (linear)', 'opf_marginal_cost'), ['OPF marginal cost (linear)', '', ''], 'what is not its name in the data stays');
assert.deepStrictEqual(parts('Impedance [Ω]'), ['Impedance', '', 'Ω']);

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
