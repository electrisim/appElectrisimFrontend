/**
 * Automatic single line diagram after an import without coordinates (js/electrisim/networkLayout.js).
 * The rules that make it readable are checked on fixed and on random networks: busbars and symbols never overlap, every
 * connection has a pin of its own on its busbar, and no two horizontal runs lie on top of each other.
 * Run: node scripts/network-layout.test.js
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');

const dir = path.join(__dirname, '..', 'src', 'main', 'webapp', 'js', 'electrisim');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'elx-layout-'));
fs.writeFileSync(path.join(tmp, 'networkLayout.mjs'), fs.readFileSync(path.join(dir, 'networkLayout.js'), 'utf8')
    .replace(/import \{[^}]*\} from '\.\/electricalSymbols[^']+';/, "const vertexSizeFromElectrisimSymbol = () => [72, 72], vertexStyleFromElectrisimSymbol = (key, kind) => `image=${key};shapeELXXX=${kind}`;")
    .replace(/import \{[^}]*\} from '\.\/utils\/gridUtils[^']+';/, 'const resolveThreeWindingEdgeSides = () => null;'));

const SIZE = { Transformer: [72, 108], 'Three Winding Transformer': [90, 90], 'External Grid': [56, 56], Generator: [45, 45], Load: [37, 56], Line: [40, 40], Switch: [40, 40] };
const symbol = (id, kind) => ({ id, kind, w: SIZE[kind][0], h: SIZE[kind][1] });
/** 'line a b', 'Transformer a b', 'Load a', 'Three Winding Transformer' as [kind, ...busbars]. */
const network = (names, list, roots) => ({
    buses: names.map((id) => ({ id, name: id })), roots,
    units: list.map(([kind, ...ends], i) => ({
        id: `u${i}`, ends, symbols: kind === 'line' ? [] : [symbol(`s${i}`, kind)], up: kind === 'Generator' || kind === 'External Grid',
        ...(ends.length === 3 ? { ports: ['hv', 'mv', 'lv'] } : {})
    }))
});

function verify(net, plan, label) {
    const boxes = net.buses.map((b) => ({ ...plan.buses[b.id], id: b.id }));
    for (const a of boxes) {
        for (const b of boxes) {
            if (a !== b && a.y === b.y) assert(a.x + a.w < b.x || b.x + b.w < a.x, `${label}: busbars ${a.id} and ${b.id} overlap`);
        }
    }
    const symbols = net.units.flatMap((u) => u.symbols.map((s) => ({ ...plan.symbols[s.id], w: s.w, h: s.h, id: `${u.id} ${s.kind}` })));
    symbols.sort((a, b) => a.y - b.y);
    symbols.forEach((a, i) => {
        for (let j = i + 1; j < symbols.length && symbols[j].y - a.y < 120; j++) {
            const b = symbols[j];
            assert(Math.abs(a.x - b.x) >= (a.w + b.w) / 2 || Math.abs(a.y - b.y) >= (a.h + b.h) / 2, `${label}: ${a.id} and ${b.id} overlap`);
        }
        boxes.forEach((b) => assert(a.x + a.w / 2 < b.x || a.x - a.w / 2 > b.x + b.w || Math.abs(a.y - b.y) > a.h / 2, `${label}: ${a.id} on busbar ${b.id}`));
    });
    const taken = new Set();
    const runs = [];
    net.units.forEach((u) => {
        plan.pins[u.id].forEach((p, end) => {
            const b = plan.buses[u.ends[end]];
            assert(p.x >= b.x && p.x <= b.x + b.w && p.y === b.y, `${label}: pin of ${u.id} is not on busbar ${u.ends[end]}`);
            if (u.ports) return;                                // its lines leave beside the symbol
            // a line from above may meet a load below in one straight line
            const above = u.ends.length === 1 ? u.up : p.y > Math.min(...plan.pins[u.id].map((q) => q.y));
            const key = `${u.ends[end]} ${above ? 'from above' : 'from below'} at ${p.x}`;
            assert(!taken.has(key), `${label}: two connections at ${key}`);
            taken.add(key);
        });
        (plan.routes[u.id] || []).forEach((points) => {
            const flat = points.slice(-2);
            if (flat.length === 2 && flat[0].y === flat[1].y) {
                runs.push({ unit: u.id, y: flat[0].y, from: Math.min(flat[0].x, flat[1].x), to: Math.max(flat[0].x, flat[1].x) });
                assert(!boxes.some((b) => b.y === flat[0].y), `${label}: a run lies on a busbar`);
            }
        });
    });
    runs.forEach((a, i) => runs.slice(i + 1).forEach((b) => assert(a.y !== b.y || a.to < b.from || b.to < a.from, `${label}: the runs of ${a.unit} and ${b.unit} lie on each other`)));
}

(async () => {
    const { planLayout, readNetwork } = await import(pathToFileURL(path.join(tmp, 'networkLayout.mjs')).href);

    // a radial network, HV at the top
    let net = network(['HV', 'MV', 'F1', 'F2', 'LV'], [['External Grid', 'HV'], ['Transformer', 'HV', 'MV'], ['line', 'MV', 'F1'], ['line', 'MV', 'F2'], ['Transformer', 'LV', 'F1'],
        ['Load', 'LV'], ['Load', 'F2'], ['Generator', 'F2']], ['HV']);
    let plan = planLayout(net);
    verify(net, plan, 'radial');
    const y = (id) => plan.buses[id].y;
    assert(y('HV') < y('MV') && y('MV') < y('F1') && y('F1') === y('F2') && y('F1') < y('LV'), 'rows follow the distance from the grid');
    assert(plan.symbols.s0.y < y('HV') && plan.symbols.s5.y > y('LV') && plan.symbols.s7.y < y('F2'), 'grids and generators stand above, loads below');
    assert(plan.symbols.s1.y > y('HV') && plan.symbols.s1.y < y('MV'), 'a transformer stands between its busbars');
    assert(plan.turned.has('u4') && !plan.turned.has('u1'), 'a transformer entered from below is known');
    assert(plan.buses.F1.x + plan.buses.F1.w < plan.buses.F2.x || plan.buses.F2.x + plan.buses.F2.w < plan.buses.F1.x, 'RMU F1 and F2 looked like one busbar');

    // parallel lines, a ring in one row, a three-winding transformer, no grid, two parts, a lone busbar
    net = network(['A', 'B', 'C', 'D', 'E', 'X', 'Y', 'Alone'], [['line', 'A', 'B'], ['line', 'A', 'B'], ['line', 'A', 'C'], ['line', 'B', 'C'], ['line', 'C', 'B'],
        ['Three Winding Transformer', 'B', 'D', 'E'], ['Load', 'D'], ['Generator', 'E'], ['line', 'X', 'Y'], ['Generator', 'X']], []);
    plan = planLayout(net);
    verify(net, plan, 'mixed');
    assert.strictEqual(Object.keys(plan.buses).length, 8);

    // random networks
    let seed = 7;
    const random = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
    const start = Date.now();
    for (let round = 0; round < 60; round++) {
        const n = 3 + random(45);
        const names = Array.from({ length: n }, (_, i) => `Bus ${i}`);
        const list = [['External Grid', 'Bus 0']];
        for (let i = 1; i < n; i++) if (random(12)) list.push([random(4) ? 'line' : 'Transformer', names[random(i)], names[i]]);
        for (let i = 0; i < n / 3; i++) { const a = random(n), b = random(n); if (a !== b) list.push([random(5) ? 'line' : 'Transformer', names[a], names[b]]); }
        for (let i = 0; i < n; i++) list.push([random(3) ? 'Load' : 'Generator', names[random(n)]]);
        if (n > 6) list.push(['Three Winding Transformer', names[1], names[3], names[5]]);
        net = network(names, list, ['Bus 0']);
        verify(net, planLayout(net), `random ${round} (${n} busbars)`);
    }
    assert(Date.now() - start < 20000);

    // reading the diagram: a switch in series with a line is one connection with two symbols
    globalThis.window = {};
    const cells = [];
    const cell = (id, kind, x, y, extra = {}) => { const c = { id, vertex: true, style: `a;shapeELXXX=${kind}`, geometry: { x, y, width: 40, height: 10 }, edges: [], value: { getAttribute: (k) => extra[k] ?? null } }; cells.push(c); return c; };
    const edge = (a, b, style = '') => { const e = { id: `e${cells.length}`, edge: true, source: a, target: b, style }; a.edges.push(e); b.edges.push(e); cells.push(e); return e; };
    const a = cell('a', 'Bus', 0, 0, { name: 'North' }), b = cell('b', 'Bus', 0, 200), sw = cell('sw', 'Switch', 0, 50), line = cell('l', 'Line', 0, 100), gen = cell('g', 'Generator', 0, -80, { slack: 'true' });
    edge(a, sw); edge(sw, line); edge(line, b); edge(gen, a);
    const read = readNetwork({ getModel: () => ({ getGeometry: (c) => c.geometry }) }, cells);
    assert.deepStrictEqual(read.buses, [{ id: 'a', name: 'North' }, { id: 'b', name: '' }]);
    assert.deepStrictEqual(read.units.map((u) => [u.symbols.map((s) => s.kind).join('+'), u.ends.join('-'), u.up]), [['Switch+Line', 'a-b', false], ['Generator', 'a', true]]);
    assert.deepStrictEqual(read.roots, ['a'], 'without a grid the drawing starts at the generator that balances');
    fs.rmSync(tmp, { recursive: true, force: true });
    console.log('network-layout.test.js OK');
})().catch((e) => { console.error(e); process.exit(1); });
