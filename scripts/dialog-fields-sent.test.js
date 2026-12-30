/**
 * Every field of an element dialog has to reach a calculation. "In Service" of a busbar, "Controllable" of a generator
 * and the zero-sequence R/X of a transformer could be entered for years, and no study ever saw them; seven symbols came
 * out of the palette without any parameters. Compares the dialogs with the two places that collect the network.
 * Run: node scripts/dialog-fields-sent.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const JS = path.join(__dirname, '../src/main/webapp/js');
const read = (file) => fs.readFileSync(path.join(JS, file), 'utf8');

const shared = read('electrisim/utils/networkDataPreparation.js');
const openDss = read('electrisim/loadflowOpenDss.js') + read('electrisim/utils/openDssElements.js');

/** The part of networkDataPreparation.js that collects one kind of element. */
function collector(type) {
    const start = shared.indexOf(`case COMPONENT_TYPES.${type}:`);
    assert.ok(start > 0, `networkDataPreparation.js collects ${type}`);
    let end = shared.indexOf('componentArrays.', start);
    end = shared.indexOf('case COMPONENT_TYPES.', end);
    const text = shared.slice(start, end > 0 ? end : undefined);
    // values that a function of its own reads, such as those of the two converters
    const helpers = [...text.matchAll(/\.\.\.(\w+)\(/g)].map((m) => shared.indexOf(`const ${m[1]} =`)).filter((at) => at > 0);
    return text + helpers.map((at) => shared.slice(at, at + 1500)).join('\n');
}

const fieldsOf = (file) => [...read(`electrisim/${file}`).matchAll(/\{\s*id:\s*['"](\w+)['"],\s*(?:label|symbol):/g)].map((m) => m[1]);
const has = (text, word) => new RegExp(`\\b${word}\\b`).test(text);

// Sent under another name, or needed by the diagram alone
const ELSEWHERE = {
    name: 'as userFriendlyName',
    spectrum_csv: 'only when it is filled in',
    term_label_0: 'text at the symbol', term_label_1: 'text at the symbol', term_label_2: 'text at the symbol',
};
const DIALOGS = {
    'busDialog.js': 'BUS', 'externalGridDialog.js': 'EXTERNAL_GRID', 'generatorDialog.js': 'GENERATOR',
    'staticGeneratorDialog.js': 'STATIC_GENERATOR', 'asymmetricStaticGeneratorDialog.js': 'ASYMMETRIC_STATIC_GENERATOR',
    'transformerBaseDialog.js': 'TRANSFORMER', 'threeWindingTransformerBaseDialog.js': 'THREE_WINDING_TRANSFORMER',
    'shuntReactorDialog.js': 'SHUNT_REACTOR', 'capacitorDialog.js': 'CAPACITOR', 'loadDialog.js': 'LOAD',
    'asymmetricLoadDialog.js': 'ASYMMETRIC_LOAD', 'impedanceDialog.js': 'IMPEDANCE', 'wardDialog.js': 'WARD',
    'extendedWardDialog.js': 'EXTENDED_WARD', 'motorDialog.js': 'MOTOR', 'storageDialog.js': 'STORAGE',
    'SVCDialog.js': 'SVC', 'TCSCDialog.js': 'TCSC', 'SSCDialog.js': 'SSC', 'dcLineDialog.js': 'DC_LINE',
    'dcBusDialog.js': 'DC_BUS', 'loadDcDialog.js': 'LOAD_DC', 'sourceDcDialog.js': 'SOURCE_DC',
    'vscDialog.js': 'VSC', 'b2bVscDialog.js': 'B2B_VSC',
};

let checked = 0;
const lost = [];
for (const [file, type] of Object.entries(DIALOGS)) {
    const text = collector(type);
    const fields = fieldsOf(file);
    assert.ok(fields.length >= 3, `${file}: fields found`);
    for (const field of fields) {
        checked++;
        if (!has(text, field) && !has(openDss, field) && !ELSEWHERE[field]) lost.push(`${file}: ${field}`);
    }
}
assert.deepStrictEqual(lost, [], 'dialog fields that no calculation gets');

// "in_service" occurs everywhere in the OpenDSS file, so it is looked for in the element's own part
for (const [file, type] of Object.entries(DIALOGS)) {
    if (fieldsOf(file).includes('in_service')) assert.ok(has(collector(type), 'in_service'), `${type}: in_service is sent`);
}

// Symbols of the palette get their parameters when they are placed
const app = read('app.min.js');
const place = app.slice(app.indexOf('mxDragSource.prototype.placeElement'), app.indexOf('mxDragSource.prototype.removeListeners'));
const NO_PARAMETERS = new Set(['Busbar', 'Pandapower Network']);
const kinds = new Set([...app.matchAll(/shapeELXXX=([A-Z0-9][A-Za-z0-9 ]*)/g), ...app.matchAll(/\bentry\("sym-[\w-]+", "([^"]+)"/g)].map((m) => m[1]));
assert.ok(kinds.size > 35, 'palette symbols found');
assert.deepStrictEqual([...kinds].filter((k) => !NO_PARAMETERS.has(k) && !place.includes(`shapeELXXX == "${k}"`)), [], 'symbols without parameters');

// Branch elements have two busbars; a TCSC was sent with one, and the server refused the whole network
assert.ok(collector('IMPEDANCE').includes('getImpedanceConnections('), 'IMPEDANCE: two busbars');
for (const type of ['TCSC', 'DC_LINE', 'B2B_VSC']) assert.ok(collector(type).includes('busesByTerminal('), `${type}: two busbars`);

// ... from the left terminal to the right one, whichever was drawn first: the sign of the set power depends on it
const code = read('electrisim/utils/twoTerminals.js').replace(/export function/, 'module.exports = function');
const holder = { exports: null };
new Function('module', code)(holder);
const busesByTerminal = holder.exports;
const bus = (id, dc) => ({ mxObjectId: id, style: `shape=line;shapeELXXX=${dc ? 'DC Bus' : 'Bus'}` });
const link = { mxObjectId: 'mxCell#1' };
const [a, b] = [bus('mxCell#10'), bus('mxCell#20', true)];
const left = { source: link, target: a, style: 'edgeStyle=x;exitX=0.03;exitY=0.25;entryX=0.5' };
const right = { source: b, target: link, style: 'exitX=0.5;entryX=0.97;entryY=0.25' };
for (const edges of [[left, right], [right, left]]) {
    assert.deepStrictEqual(busesByTerminal({ ...link, edges: edges.map((e) => e) }, null), {}, 'not its own edges');
    const cell = Object.assign(link, { edges });
    assert.deepStrictEqual(busesByTerminal(cell, null), { busFrom: 'mxCell_10', busTo: 'mxCell_20' });
}
assert.deepStrictEqual(busesByTerminal(Object.assign(link, { edges: [left] }), null), {}, 'one side open');

// Load Flow collects the network itself: the no-load losses of a converter were missing there
const loadFlow = read('electrisim/loadFlow.js');
const converter = loadFlow.slice(loadFlow.indexOf('r_ohm:"r_ohm",x_ohm:"x_ohm",r_dc_ohm'), loadFlow.indexOf('V.vsc.push('));
for (const field of fieldsOf('vscDialog.js').filter((f) => !['name', 'cost_per_unit_by_currency'].includes(f))) assert.ok(has(converter, field), `VSC: ${field} reaches Load Flow`);

console.log(`dialog fields: ${checked} fields of ${Object.keys(DIALOGS).length} dialogs and ${kinds.size} symbols OK`);
