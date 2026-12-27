/**
 * Colours of lines and transformers in a large network: drawn once per load flow, none keeps an old colour.
 * Run: node scripts/branch-colours.test.js
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'main', 'webapp', 'js');
globalThis.window = {};
globalThis.mxConstants = { STYLE_STROKECOLOR: 'strokeColor' };
globalThis.mxUtils = { setStyle: (style, key, value) => [...style.split(';').filter((s) => !s.startsWith(`${key}=`)), `${key}=${value}`].join(';') };
globalThis.MutationObserver = class { observe() {} };
globalThis.document = { body: { appendChild() {} }, querySelector: () => null, getElementById: () => null,
    createElement: () => ({ style: {}, setAttribute() {} }) };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'colours-'));
try {
    fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}');
    fs.cpSync(path.join(root, 'electrisim', 'utils'), path.join(dir, 'utils'), { recursive: true });
    const { applyLoadFlowResultsToGraph, startBranchColours, postponeBlack, finishBranchColours } =
        await import(pathToFileURL(path.join(dir, 'utils', 'applyLoadFlowResults.js')).href);

    const cell = (id, kind, stroke) => ({ id, mxObjectId: id, vertex: kind !== 'Line', edge: kind === 'Line',
        style: `shapeELXXX=${kind}${stroke ? `;strokeColor=${stroke}` : ''}`, value: { attributes: [], getAttribute: () => null } });
    const cells = Object.fromEntries([cell('a', 'Line', 'red'), cell('b', 'Line', 'green'), cell('c', 'Transformer', 'green'),
        ...Array.from({ length: 200 }, (_, i) => cell(`bus${i}`, 'Bus'))].map((c) => [c.id, c]));
    let changes = 0;
    let drawn = 0;
    let depth = 0;
    const model = {
        cells, beginUpdate() { depth++; }, endUpdate() { if (--depth === 0) drawn++; }, getCell: (id) => cells[id] || null,
        getStyle: (c) => c.style, getRoot: () => null, getChildCount: () => 0, isVertex: (c) => c.vertex, isEdge: (c) => c.edge
    };
    const graph = {
        getModel: () => model, getEdges: () => [], getView: () => ({ refresh() { drawn++; } }), getSelectionModel: () => ({ addListener() {} }),
        setCellStyle(style, [c]) { if (c.style !== style) { c.style = style; changes++; } }
    };
    const colour = (id) => /strokeColor=([^;]+)/.exec(cells[id].style)?.[1];
    const results = (loading) => ({
        busbars: Array.from({ length: 200 }, (_, i) => ({ id: `bus${i}`, name: `bus${i}`, vm_pu: 1.0 })),
        lines: [{ id: 'b', name: 'b', loading_percent: loading }], transformers: [{ id: 'c', name: 'c', loading_percent: 50 }]
    });
    const collect = (large) => {
        startBranchColours(large);
        return ['a', 'b', 'c'].map((id) => postponeBlack(cells[id]));
    };

    assert.deepEqual(collect(false), [false, false, false], 'a small network is coloured as before');
    assert.deepEqual(collect(true), [true, true, true]);
    assert.equal(changes, 0, 'nothing is drawn before the results are there');
    applyLoadFlowResultsToGraph(graph, results(120));
    assert.deepEqual(['a', 'b', 'c'].map(colour), ['black', 'red', 'green'], 'a line without a result does not keep its old colour');
    assert.equal(drawn, 1, 'the diagram is drawn once');

    collect(true);
    changes = 0;
    applyLoadFlowResultsToGraph(graph, results(120));
    assert.equal(changes, 0, 'the same results change nothing');

    collect(true);
    finishBranchColours(graph);     // the calculation failed
    assert.deepEqual(['a', 'b', 'c'].map(colour), ['black', 'black', 'black']);
    finishBranchColours(graph);
} finally {
    fs.rmSync(dir, { recursive: true });
}
console.log('Branch colours of large networks: all checks passed');
