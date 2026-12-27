/**
 * Drawing of an imported single-phase OpenDSS network (js/electrisim/singlePhaseImport.js): every element once, the HV side
 * of a transformer at the left port of its symbol, sources above and loads below their busbar.
 * Run: node scripts/single-phase-import.test.js
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'main', 'webapp', 'js', 'electrisim', 'singlePhaseImport.js'), 'utf8');
const configured = [];
const configure = (kind) => (graph, cell, data) => { cell.data = data; configured.push(kind); };
let arranged = null;
const { drawSinglePhaseNetwork } = new Function('configureBusAttributes', 'configureGenerator1phAttributes', 'configureLine1phAttributes', 'configureLoad1phAttributes',
    'configureSource1phAttributes', 'configureTransformer1phAttributes', 'vertexStyleFromElectrisimSymbol', 'vertexStyleImportedBusbar', 'arrangeNetwork',
    `${source.replace(/^import [\s\S]*?;$/gm, '').replace(/^export /gm, '')}\nreturn { drawSinglePhaseNetwork };`)(
    ...['bus', 'generator', 'line', 'load', 'source', 'transformer'].map(configure), (symbol, kind) => `image=${symbol}.svg;shapeELXXX=${kind}`, () => 'shapeELXXX=Bus',
    (graph, cells) => { arranged = cells; return cells.filter((c) => /=Bus$/.test(c.style)).length; });

const graph = {
    insertVertex: (parent, id, value, x, y, w, h, style) => ({ style, vertex: true, w, h }),
    insertEdge: (parent, id, value, a, b, style) => ({ style, edge: true, source: a, target: b })
};
const network = {
    buses: [{ name: 'pole', vn_kv: 7.2 }, { name: 'end', vn_kv: 7.2 }, { name: 'house', vn_kv: 0.24 }],
    lines: [{ name: 'main', from: 'pole', to: 'end', r: 0.4, x: 0.5, c: 0, rm: 0, xm: 0, length_km: 2, phase: 2 }, { name: 'lost', from: 'pole', to: 'nowhere' }],
    transformers: [{ name: 't1', hv: 'end', lv: 'house', center_tap: true, sn_kva: 25 }, { name: 't2', hv: 'pole', lv: 'house', center_tap: false }],
    loads: [{ name: 'light', bus: 'house', p_kw: 2, conn: 'wye' }, { name: 'ac', bus: 'house', p_kw: 4, conn: 'delta' }],
    generators: [{ name: 'roof', bus: 'house', p_kw: 3 }], sources: [{ name: 'grid', bus: 'pole', vm_pu: 1.02 }]
};
assert.strictEqual(drawSinglePhaseNetwork(graph, {}, network), 3);
assert.deepStrictEqual(configured.sort(), ['bus', 'bus', 'bus', 'generator', 'line', 'load', 'load', 'source', 'transformer', 'transformer']);
const of = (kind) => arranged.filter((c) => c.style.endsWith(`shapeELXXX=${kind}`) || c.style.includes(`shapeELXXX=${kind};`));
const line = of('Line 1ph')[0];
assert(line.edge && line.data.r_ohm_per_km === 0.4 && line.data.phase === 2 && line.source.data.name === 'pole');
const [t1, t2] = of('Transformer 1ph');
assert(/sym-transformer-ct\.svg.*centerTap=1/.test(t1.style) && !/centerTap/.test(t2.style));
const wires = arranged.filter((c) => c.edge && (c.source === t1 || c.target === t1));
assert(wires[0].source.data.name === 'end' && /entryX=0;/.test(wires[0].style) && wires[1].target.data.name === 'house' && /exitX=1;/.test(wires[1].style), 'HV left, LV right');
assert(arranged.some((c) => c.edge && c.source.data?.name === 'grid' && c.target.data.name === 'pole'));
console.log('single-phase-import.test.js OK');
