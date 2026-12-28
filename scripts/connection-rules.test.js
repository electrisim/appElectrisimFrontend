/**
 * Unit checks for utils/connectionRules.js: shape kinds, auto-connect targets and
 * Simulate > Check Connections.
 * Run: node scripts/connection-rules.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const file = path.join(__dirname, '..', 'src', 'main', 'webapp', 'js', 'electrisim', 'utils', 'connectionRules.js');
const strip = (src) => src.replace(/^import [\s\S]*?;\s*$/gm, '').replace(/^export /gm, '');
const sandbox = {};
vm.runInNewContext(
    strip(fs.readFileSync(file, 'utf8')) +
    '\n;Object.assign(this, { shapeFromStyle, vertexKind, edgeKind, snapKinds, pickSnapTarget, busConnectionPoint,' +
    ' pointRectDistance, findOpenEnds, findUnconnectedElements, checkConnections, summariseModel, resolveBus, indexModel });',
    sandbox
);
const S = sandbox;

let failed = 0;
let passed = 0;
function check(actual, expected, label) {
    const ok = typeof expected === 'number'
        ? Number.isFinite(actual) && Math.abs(actual - expected) <= 1e-9 * Math.max(1, Math.abs(expected))
        : JSON.stringify(actual) === JSON.stringify(expected);
    if (!ok) {
        failed++;
        console.error(`FAIL ${label}: got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`);
    } else {
        passed++;
    }
}

// --- kinds -------------------------------------------------------------------------------
check(S.shapeFromStyle('edgeStyle=orthogonalEdgeStyle;shapeELXXX=Line;exitX=0.1'), 'Line', 'shape from style');
check(S.shapeFromStyle('shape=image;shapeELXXX=Static Generator'), 'Static Generator', 'shape with a space');
check(S.shapeFromStyle('rounded=0'), '', 'no shape');
check(S.vertexKind('Bus'), 'bus', 'Bus is a busbar');
check(S.vertexKind('DC Bus'), 'dcbus', 'DC Bus');
check(S.vertexKind('Switch'), 'switch', 'Switch');
check(S.vertexKind('Load'), 'element', 'Load is an element');
check(S.vertexKind('Three Winding Transformer'), 'element', '3W transformer is an element');
check(S.vertexKind('ParkController'), 'control', 'controllers are control blocks');
check(S.vertexKind('Result'), 'other', 'result boxes are not network');
check(S.vertexKind('', 'shape=mxgraph.electrical.transmission.busbar;'), 'bus', 'legacy busbar shape');
check(S.vertexKind(''), 'other', 'plain shape');

check(S.edgeKind('Line', 'bus', 'bus'), 'line', 'Line edge');
check(S.edgeKind('DC Line', 'dcbus', null), 'dcline', 'DC Line edge');
check(S.edgeKind('NotEditableLine', 'element', 'bus'), 'connector', 'template connector');
check(S.edgeKind('', 'element', null), 'connector', 'plain edge from an element is a connection');
check(S.edgeKind('', 'other', 'other'), 'annotation', 'arrow between text shapes is ignored');
check(S.edgeKind('', null, null), 'annotation', 'free plain arrow is ignored');
check(S.edgeKind('', 'control', 'element'), 'control', 'controller link is ignored');

// --- auto-connect targets ------------------------------------------------------------------
check(S.snapKinds('line', 'bus'), ['bus', 'switch', 'linevertex'], 'line snaps to busbars and switches');
check(S.snapKinds('dcline', null), ['dcbus'], 'DC line snaps to DC busbars');
check(S.snapKinds('connector', 'element'), ['bus', 'dcbus', 'switch'], 'from an element: busbars');
check(S.snapKinds('connector', 'bus'), ['element', 'switch'], 'from a busbar: elements');
check(S.snapKinds('annotation', null), [], 'arrows never snap');

const bus = { id: 'B1', kind: 'bus', x: 100, y: 100, width: 400, height: 6 };
const bus2 = { id: 'B2', kind: 'bus', x: 100, y: 300, width: 400, height: 6 };
const load = { id: 'L1', kind: 'element', x: 200, y: 112, width: 40, height: 50 };
check(S.pointRectDistance({ x: 150, y: 90 }, bus), 10, 'distance above the bar');
check(S.pointRectDistance({ x: 150, y: 103 }, bus), 0, 'distance on the bar');
check(S.pickSnapTarget({ x: 150, y: 118 }, [bus, bus2], 22, ['bus'])?.id, 'B1', 'nearest busbar within 22 px');
check(S.pickSnapTarget({ x: 150, y: 200 }, [bus, bus2], 22, ['bus']), null, 'nothing within 22 px');
check(S.pickSnapTarget({ x: 150, y: 118 }, [bus, bus2], 22, ['bus'], ['B1']), null, 'the other end is excluded');
check(S.pickSnapTarget({ x: 210, y: 109 }, [bus, load], 22, ['bus', 'element'])?.id, 'B1', 'busbar wins over an element at about the same distance');
check(S.pickSnapTarget({ x: 210, y: 109 }, [bus, load], 22, ['element'])?.id, 'L1', 'element when only elements are allowed');
check(S.busConnectionPoint({ x: 200, y: 90 }, bus), { x: 0.25, y: 0.5 }, 'attach point along a horizontal bar');
check(S.busConnectionPoint({ x: 50, y: 90 }, bus), { x: 0, y: 0.5 }, 'attach point clamped to the bar');
check(S.busConnectionPoint({ x: 10, y: 150 }, { x: 0, y: 100, width: 6, height: 200 }), { x: 0.5, y: 0.25 }, 'vertical bar');

// --- Check Connections -----------------------------------------------------------------------
const V = (id, shape, name, attrs = {}) => ({ id, isEdge: false, shape, name, attrs, source: null, target: null });
const E = (id, shape, source, target, name = '') => ({ id, isEdge: true, shape, name, attrs: {}, source, target });

const good = [
    V('b110', 'Bus', 'HV', { vn_kv: '110' }),
    V('b20', 'Bus', 'MV A', { vn_kv: '20' }),
    V('b20b', 'Bus', 'MV B', { vn_kv: '20' }),
    V('t1', 'Transformer', 'T1', { vn_hv_kv: '110', vn_lv_kv: '20' }),
    V('eg', 'External Grid', 'Grid'),
    V('ld', 'Load', 'Load 1'),
    E('c1', 'NotEditableLine', 'eg', 'b110'),
    E('c2', 'NotEditableLine', 't1', 'b110'),
    E('c3', 'NotEditableLine', 't1', 'b20'),
    E('l1', 'Line', 'b20', 'b20b', 'Cable 1'),
    E('c4', '', 'ld', 'b20b'),
    E('note', '', null, null)
];
check(S.checkConnections(good), [], 'a correct network has no issues');
check(S.summariseModel(good), { buses: 3, lines: 1, elements: 3, connections: 4 }, 'summary counts');
check(S.findOpenEnds(good), [], 'no free ends');

const codes = cells => S.checkConnections(cells).map(i => `${i.severity}:${i.code}:${i.cellId}`);

// A line whose far end only touches the busbar, and a load nobody connected.
const open = good.map(c => (c.id === 'l1' ? { ...c, target: null } : c)).concat([V('ld2', 'Load', 'Load 2')]);
check(codes(open), ['error:open-end:l1', 'error:unconnected:ld2'], 'free line end and unconnected load');
check(S.findOpenEnds(open), [{ edgeId: 'l1', ends: ['target'] }], 'free end is the target');
check(S.findUnconnectedElements(open), [{ id: 'ld2', have: 0, need: 1 }], 'load needs one connection');
const openIssue = S.checkConnections(open)[0];
check(openIssue.title, 'Line "Cable 1": one end is free', 'free end message names the line');

// A line between 20 kV and 0.4 kV busbars.
const mixed = good.concat([V('b04', 'Bus', 'LV', { vn_kv: '0.4' }), E('l2', 'Line', 'b20b', 'b04', 'Cable 2')]);
check(codes(mixed), ['error:line-voltage:l2'], 'line between different voltages');
check(/20 kV and "LV" 0\.4 kV/.test(S.checkConnections(mixed)[0].title), true, 'voltages in the message');

// A line through a switch still finds its busbar.
const viaSwitch = good.concat([
    V('sw', 'Switch', 'Q1'), V('b20c', 'Bus', 'MV C', { vn_kv: '20' }),
    E('c5', 'NotEditableLine', 'sw', 'b20b'), E('l3', 'Line', 'sw', 'b20c', 'Cable 3')
]);
check(codes(viaSwitch), [], 'line on a switch resolves to the busbar behind it');
const idx = S.indexModel(viaSwitch);
check(S.resolveBus(idx, 'sw', 'l3')?.id, 'b20b', 'resolveBus walks through the switch');

// A line ending on a load, and a load wired straight to a generator.
const wrong = good.concat([
    V('g', 'Generator', 'G1'), E('l4', 'Line', 'b20', 'ld', 'Cable 4'), E('c6', '', 'g', 'ld')
]);
check(codes(wrong).sort(), ['error:element-to-element:c6', 'error:line-on-element:l4', 'warning:multi-bus:ld'].sort(), 'line on an element, element to element');

// Transformer with both sides on 20 kV, and a 110/20 kV transformer on a 10 kV busbar.
const trafoSame = good.map(c => (c.id === 'c2' ? { ...c, target: 'b20b' } : c));
check(codes(trafoSame).includes('error:trafo-same-side:t1'), true, 'transformer with both sides on 20 kV');
const trafo10 = good.concat([V('b10', 'Bus', 'B10', { vn_kv: '10' })]).map(c => (c.id === 'c3' ? { ...c, target: 'b10' } : c));
check(codes(trafo10), ['warning:trafo-voltage:t1'], 'transformer on a busbar of no winding voltage');
check(codes(good.map(c => (c.id === 't1' ? { ...c, attrs: { vn_hv_kv: '115', vn_lv_kv: '21' } } : c))), [], 'off-nominal windings within 10 % are fine');

// Transformer with one side free.
const trafoHalf = good.filter(c => c.id !== 'c3');
check(codes(trafoHalf), ['error:unconnected:t1'], 'transformer with one side connected (MV A still has the line)');
check(S.checkConnections(trafoHalf)[0].title, 'Transformer "T1": 1 of 2 sides connected', 'sides message');

// AC / DC mix-ups.
const dc = good.concat([
    V('dcb', 'DC Bus', 'DC1', { vn_kv: '0.8' }), V('ldc', 'Load DC', 'DC load'), V('vsc', 'VSC', 'VSC1'),
    E('c7', '', 'ldc', 'b20'), E('c8', '', 'vsc', 'b20'), E('c9', '', 'vsc', 'dcb'), E('l5', 'Line', 'b20', 'dcb', 'Cable 5')
]);
check(codes(dc).sort(), ['error:ac-dc:c7', 'error:ac-dc:l5'].sort(), 'DC load on an AC busbar, AC line on a DC busbar; VSC on AC+DC is fine');
const dcCable = good.concat([V('d1', 'DC Bus', 'DC1', { vn_kv: '640' }), V('d2', 'DC Bus', 'DC2', { vn_kv: '640' }), V('d3', 'DC Bus', 'DC3', { vn_kv: '525' }), E('l6', 'Line', 'd1', 'd2', 'Cable 6')]);
check(codes(dcCable).filter((c) => /l6/.test(c)), [], 'a line between two DC busbars is a DC cable');
check(codes(dcCable.concat([E('l7', 'Line', 'd2', 'd3', 'Cable 7')])).filter((c) => /l7/.test(c)), ['error:line-voltage:l7'], 'DC cable between different voltages');
check(S.snapKinds('line', 'dcbus'), ['dcbus'], 'the other end of a DC cable snaps to DC busbars');

// Edge on a text shape; arrows between notes ignored; controller links ignored.
const notes = good.concat([
    V('txt', '', 'Note'), E('c10', '', 'ld', 'txt'), E('a1', '', 'txt', null),
    V('pc', 'ParkController', 'PPC'), E('c11', '', 'pc', 'ld')
]);
check(codes(notes).sort(), ['warning:multi-bus:ld', 'warning:not-network:c10'], 'connection to a text shape is a warning, notes and controllers ignored');

// Free edge of a template connector with no element is still an electrical edge.
check(codes([V('b', 'Bus', 'B', { vn_kv: '20' }), E('x', 'NotEditableLine', 'b', null)]), ['error:open-end:x'], 'free template connector');

// Isolated busbar.
check(codes([V('b', 'Bus', 'B', { vn_kv: '20' })]), ['warning:isolated-bus:b'], 'isolated busbar');

if (failed) {
    console.error(`connection-rules: ${failed} failed, ${passed} passed`);
    process.exit(1);
}
console.log(`connection-rules: all ${passed} checks passed`);
