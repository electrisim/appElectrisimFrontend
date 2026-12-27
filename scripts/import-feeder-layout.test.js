/**
 * Import of a small network without coordinates: drawn as a single-line diagram.
 *
 * Before, the busbars of one row overlapped into one long bar, parallel transformers and the
 * generators of one bus lay on the same spot, a generator's wire ran through the busbar above its
 * own, and a switch at a transformer could be bypassed by a second wire (radial import).
 *
 * Checked here on many random networks:
 * - two bars never touch, every bus stands below the bus that feeds it;
 * - feeders, parallel transformers and devices each have their own tap, straight below the bar;
 * - links that close a loop are level or upright, end on their own bars and never cross another bar.
 * And on a stand-in graph: wires end on the right terminals, hv side on the hv bus, switches in the
 * wire and not beside it.
 * Run: node scripts/import-feeder-layout.test.js
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');

const js = (p) => fs.readFileSync(path.join(__dirname, '../src/main/webapp/js/electrisim', p), 'utf8');
let failed = 0;
function assert(cond, msg) {
    if (cond) return console.log('ok', msg);
    failed++;
    return console.error('FAIL:', msg);
}

/** Repeatable random numbers. */
function random(seed) {
    let s = seed;
    return () => {
        s = (s * 1664525 + 1013904223) % 4294967296;
        return s / 4294967296;
    };
}

function randomNet(seed) {
    const rnd = random(seed);
    const count = 2 + Math.floor(rnd() * 38);
    const links = [];
    for (let b = 1; b < count; b++) {
        const from = Math.floor(rnd() * b * (rnd() < 0.5 ? 1 : 0.4));
        const parallel = rnd() < 0.15 ? 2 + Math.floor(rnd() * 2) : 1;
        for (let i = 0; i < parallel; i++) links.push([from, b, rnd() < 0.4 ? 170 : 0]);
    }
    for (let i = 0; i < count * 0.25; i++) {
        const [a, b] = [Math.floor(rnd() * count), Math.floor(rnd() * count)];
        if (a !== b) links.push([a, b, [0, 0, 80, 166][Math.floor(rnd() * 4)]]);
    }
    const devices = Array.from({ length: count }, () => Array.from({ length: Math.floor(rnd() * 4) }, (_, i) => `Load ${i}`));
    const supplies = Array.from({ length: count }, (_, b) => (b === 0 ? 1 : rnd() < 0.05 ? 1 : 0));
    const names = Array.from({ length: count }, (_, b) => `Bus ${b}${rnd() < 0.1 ? ' with a long name' : ''}`);
    return { count, roots: [0], links, devices, supplies, names };
}

/** What is wrong with the layout of a network, or ''. */
function problem(net, layoutFeederTree) {
    const plan = layoutFeederTree(net, 1000, 100);
    if (!plan) return 'no layout';
    const bars = plan.buses;
    const near = (p, q) => Math.abs(p - q) < 1e-6;
    for (let a = 0; a < net.count; a++) {
        for (let b = a + 1; b < net.count; b++) {
            if (near(bars[a].y, bars[b].y) && bars[a].x < bars[b].x + bars[b].w + 4 && bars[b].x < bars[a].x + bars[a].w + 4) return `bars ${a} and ${b} touch`;
        }
    }
    const taps = new Map();
    const tap = (bus, x, what) => {
        const list = taps.get(bus) || taps.set(bus, []).get(bus);
        if (x < bars[bus].x + 5 || x > bars[bus].x + bars[bus].w - 5) return `${what} beside bar ${bus}`;
        if (list.some((v) => Math.abs(v - x) < 40)) return `${what} on another tap of bar ${bus}`;
        list.push(x);
        return '';
    };
    const loops = [];
    for (const [a, b, length] of net.links) {
        const x = plan.connect(a, b);
        if (x == null) {
            loops.push([a, b, length]);
            continue;
        }
        const [up, low] = bars[a].y < bars[b].y ? [a, b] : [b, a];
        if (!near(bars[low].y - bars[up].y, 200)) return `bus ${low} is not in the row below ${up}`;
        const wrong = tap(up, x, `feeder ${a}-${b}`);
        if (wrong) return wrong;
        if (x < bars[low].x + 5 || x > bars[low].x + bars[low].w - 5) return `feeder ${a}-${b} misses bar ${low}`;
    }
    for (let b = 0; b < net.count; b++) {
        for (let i = 0; i < net.devices[b].length; i++) {
            const wrong = tap(b, plan.device(b), `device of ${b}`);
            if (wrong) return wrong;
        }
    }
    for (const [a, b, length] of loops) {
        const way = plan.loop(a, b, length);
        for (const [bus, end] of [[a, way[0]], [b, way[way.length - 1]]]) {
            if (!near(end[1], bars[bus].y) || end[0] < bars[bus].x - 1e-6 || end[0] > bars[bus].x + bars[bus].w + 1e-6) return `loop ${a}-${b} does not end on bar ${bus}`;
        }
        for (let i = 1; i < way.length; i++) {
            const [[x0, y0], [x1, y1]] = [way[i - 1], way[i]];
            if (!near(x0, x1) && !near(y0, y1)) return `loop ${a}-${b} is slanted`;
            const hit = bars.findIndex((bar, n) => {
                const own = n === a || n === b;
                if (Math.max(y0, y1) < bar.y - 0.5 || Math.min(y0, y1) > bar.y + 0.5) return false;
                const [lo, hi] = [Math.min(x0, x1), Math.max(x0, x1)];
                if (own) return hi - lo > 1 && lo < bar.x + bar.w - 1 && hi > bar.x + 1; // along its own bar
                return lo < bar.x + bar.w + 1 && hi > bar.x - 1;
            });
            if (hit >= 0) return `loop ${a}-${b} runs through bar ${hit}`;
        }
    }
    return '';
}

/** Just enough of mxGraph for the drawing. */
function standInGraph() {
    class Geometry {
        constructor(x, y, width, height) { Object.assign(this, { x, y, width, height }); }
        clone() { return Object.assign(new Geometry(), this); }
    }
    const cells = new Map();
    const parent = { id: '1', children: [] };
    const add = (cell) => {
        cells.set(cell.id, cell);
        parent.children.push(cell);
        return cell;
    };
    const vertex = (id, type, image, w, h, style = '') => add({
        id, vertex: true, style: `shape=image;image=images/electrical/${image}.svg;shapeELXXX=${type};${style}`, geometry: new Geometry(0, 0, w, h),
    });
    const wire = (id, source, target, style = 'shapeELXXX=NotEditableLine;', from = '', to = '') => add({
        id, edge: true, source, target, geometry: new Geometry(0, 0, 0, 0), style: `${from ? `exitX=${from[0]};exitY=${from[1]};` : ''}${to ? `entryX=${to[0]};entryY=${to[1]};` : ''}${style}`,
    });
    const graph = {
        getModel: () => ({
            getCell: (id) => cells.get(id),
            setGeometry: (cell, g) => { cell.geometry = g; },
            setStyle: (cell, s) => { cell.style = s; },
            remove: (cell) => {
                cells.delete(cell.id);
                parent.children.splice(parent.children.indexOf(cell), 1);
            },
        }),
        getEdges: (cell) => parent.children.filter((e) => e.edge && (e.source === cell || e.target === cell)),
        getChildCells: (_, vertices, edges) => parent.children.filter((c) => (vertices && c.vertex) || (edges && c.edge)),
    };
    const bar = (id, y) => add({ id, vertex: true, style: 'shape=line;shapeELXXX=Bus;', geometry: new Geometry(0, y, 260, 12) });
    return { graph, parent, cells, vertex, wire, bar };
}

const value = (cell, key) => (new RegExp(`(?:^|;)${key}=([^;]*)`).exec(cell.style) || [])[1];

/** Where the end of a wire is in the drawing: its pin on the cell, turned with it. */
function endPoint(edge, end) {
    const cell = edge[end];
    const key = end === 'source' ? 'exit' : 'entry';
    const g = cell.geometry;
    const angle = ((Number(value(cell, 'rotation')) || 0) * Math.PI) / 180;
    const [dx, dy] = [(Number(value(edge, `${key}X`)) - 0.5) * g.width, (Number(value(edge, `${key}Y`)) - 0.5) * g.height];
    return [g.x + g.width / 2 + dx * Math.cos(angle) - dy * Math.sin(angle), g.y + g.height / 2 + dx * Math.sin(angle) + dy * Math.cos(angle)];
}

const isStraight = (edge) => {
    const way = [endPoint(edge, 'source'), ...edge.geometry.points.map((p) => [p.x, p.y]), endPoint(edge, 'target')];
    return way.every((p, i) => !i || Math.abs(p[0] - way[i - 1][0]) < 0.1 || Math.abs(p[1] - way[i - 1][1]) < 0.1);
};

(async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'el-feeder-'));
    let mod;
    try {
        fs.mkdirSync(path.join(tmp, 'utils'));
        fs.writeFileSync(path.join(tmp, 'package.json'), '{"type":"module"}');
        ['importFeederLayout.js', 'utils/nameplates.js'].forEach((file) => fs.writeFileSync(path.join(tmp, file), js(file)));
        mod = await import(pathToFileURL(path.join(tmp, 'importFeederLayout.js')).href);
    } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
    }
    const { layoutFeederTree, planFeeders, drawFeederTree, drawPlacedNetwork } = mod;
    globalThis.mxPoint = class { constructor(x, y) { this.x = x; this.y = y; } };

    // 1. Places.
    const wrong = [];
    for (let seed = 1; seed <= 1500; seed++) {
        const found = problem(randomNet(seed), layoutFeederTree);
        if (found) wrong.push(`network ${seed}: ${found}`);
    }
    assert(!wrong.length, `1500 random networks: no bars touch, own taps, loops clear of the bars${wrong.length ? ` (${wrong.length} wrong, ${wrong.slice(0, 4).join('; ')})` : ''}`);

    const islands = layoutFeederTree({ count: 4, roots: [2, 0, 1, 3], links: [[0, 1], [2, 3]] }, 0, 0);
    assert(islands && islands.buses[2].x + islands.buses[2].w < islands.buses[0].x && islands.buses[0].y === islands.buses[2].y, 'two islands stand side by side');
    assert(layoutFeederTree({ count: 2, roots: [0], links: [] }, 0, 0) === null, 'no layout when a bus is not reached');

    // 2. Tables of an import: hv, mv 1 and mv 2 with a coupler, two parallel transformers, a line with switches.
    const table = (...data) => ({ data });
    const tables = {
        bus: table(['HV', 110], ['MV 1', 20], ['MV 2', 20], ['Feeder', 20]),
        supplies: table(['Grid', 0]),
        trafo: table(['T1', 'x', 0, 1], ['T2', 'x', 0, 1], ['T3', 'x', 0, 2]),
        line: table(['L1', 'x', 1, 3]),
        switches: table(['Tie', 1, 2, 'b', true, 'CB', 0, 0], ['Q1', 0, 0, 't', true, 'CB', 0, 0], ['S1', 1, 0, 'l', true, 'LBS', 0, 0]),
        hanging: [[table(['Load', 3]), 1, 0], [table(['PV', 3]), 1, 'Static Generator']],
    };
    const first = planFeeders(tables, 1000, 100);
    const gap = first.buses[2].x - first.buses[1].x - first.buses[1].w;
    assert(gap >= 80 && first.loop(1, 2, 80).length === 2, `the coupler fits between the two busbars (${Math.round(gap)} px)`);

    // An impedance is a branch as well: the busbar behind it stands below the one that feeds it.
    const behind = planFeeders({ bus: table(['A', 20], ['B', 20]), supplies: table(['Grid', 0]), impedance: table(['X', 0, 1, 0.1, 0.2]), hanging: [] }, 0, 0);
    assert(behind.buses[1].y > behind.buses[0].y && behind.connect(0, 1) != null, 'an impedance feeds the busbar behind it');

    // 3. Drawing.
    const plan = planFeeders(tables, 1000, 100);
    const { graph, parent, cells, vertex, wire, bar } = standInGraph();
    const b = plan.buses.map((p, i) => {
        const cell = bar(`b${i}`, p.y);
        Object.assign(cell.geometry, { x: p.x, width: p.w });
        plan.cells.set(cell.id, i);
        return cell;
    });
    const V = 'sym-transformer-v';
    const [hv, lv] = [[0.5, 4 / 90], [0.5, 86 / 90]];
    const t1 = vertex('t1', 'Transformer', V, 72, 108);
    const t2 = vertex('t2', 'Transformer', V, 72, 108);
    const t3 = vertex('t3', 'Transformer', V, 72, 108);
    const q1 = vertex('q1', 'Switch', 'sym-switch-closed', 38, 74);
    wire('w-bypass', t1, b[0], undefined, hv, [0.5, 0.5]);
    wire('w1', b[0], q1);
    wire('w2', q1, t1);
    wire('w3', t1, b[1], undefined, lv, [0.5, 0.5]);
    wire('w4', t2, b[0], undefined, hv, [0.5, 0.5]);
    wire('w5', t2, b[1], undefined, lv, [0.5, 0.5]);
    wire('w6', t3, b[0], undefined, hv, [0.5, 0.5]);
    wire('w7', t3, b[2], undefined, lv, [0.5, 0.5]);
    const tie = vertex('tie', 'Switch', 'sym-switch', 38, 74, 'rotation=90;');
    wire('w8', b[1], tie);
    wire('w9', tie, b[2]);
    const body = add('l1', 'Line');
    const s1 = vertex('s1', 'Switch', 'sym-switch-lbs-closed', 38, 74);
    wire('w10', b[1], s1);
    wire('w11', s1, body);
    wire('w12', body, b[3]);
    const load = vertex('load', 'Load', 'sym-load', 44, 56);
    wire('w13', load, b[3]);
    const pv = vertex('pv', 'Static Generator', 'sym-static-gen', 56, 56);
    wire('w14', pv, b[3]);
    const grid = vertex('grid', 'External Grid', 'sym-ext-grid', 56, 56);
    wire('w15', grid, b[0]);
    function add(id, type) {
        const cell = vertex(id, type, 'none', 8, 24);
        cell.style = `shape=line;shapeELXXX=${type};`;
        return cell;
    }
    drawFeederTree(graph, parent, plan);

    const edges = graph.getChildCells(parent, false, true);
    assert(edges.every(isStraight), `every wire is level or upright (${edges.filter((e) => !isStraight(e)).map((e) => e.id).join(', ') || edges.length})`);
    assert(!cells.has('w-bypass') && edges.length === 15, 'the wire past the breaker of T1 is gone, all others are there');
    const middle = (c) => c.geometry.x + c.geometry.width / 2;
    assert(Math.abs(middle(t1) - middle(t2)) > 90 && t1.geometry.y === t2.geometry.y, 'parallel transformers stand side by side');
    const atHv = (id, trafo) => {
        const e = cells.get(id);
        return Math.abs(endPoint(e, e.source === trafo ? 'source' : 'target')[1] - (trafo.geometry.y + (trafo.geometry.height * 4) / 90)) < 0.1;
    };
    assert(atHv('w4', t2) && !atHv('w5', t2) && atHv('w2', t1), 'the hv terminal faces the hv busbar, also behind a breaker');
    assert(value(q1, 'rotation') === '90' && !value(tie, 'rotation'), 'the breaker of T1 stands upright, the coupler lies between the busbars');
    assert(tie.geometry.x > b[1].geometry.x + b[1].geometry.width && tie.geometry.x + tie.geometry.width < b[2].geometry.x, 'the coupler is in the gap');
    const order = [b[1].geometry.y, s1.geometry.y, body.geometry.y, b[3].geometry.y];
    assert(order.every((y, i) => !i || y > order[i - 1]), 'busbar, switch, line and next busbar follow each other');
    assert(load.geometry.y > b[3].geometry.y && pv.geometry.y > b[3].geometry.y && Math.abs(middle(load) - middle(pv)) > 90, 'load and generator hang side by side below their busbar');
    assert(grid.geometry.y + grid.geometry.height < b[0].geometry.y, 'the external grid stands above its busbar');

    // 4. Busbars with coordinates stay, a slanted link with a switch becomes level and upright.
    const placed = standInGraph();
    const p0 = placed.bar('p0', 0);
    const p1 = placed.bar('p1', 480);
    p1.geometry.x = 700;
    const t = placed.vertex('t', 'Transformer', 'sym-transformer', 72, 46);
    Object.assign(t.geometry, { x: 440, y: 220 });
    const q = placed.vertex('q', 'Switch', 'sym-switch-closed', 74, 38, 'rotation=33;');
    placed.wire('x1', p0, q, undefined, [0.82, 0.5], [0, 0.55]);
    placed.wire('x2', q, t, undefined, [1, 0.55], [4 / 90, 30 / 58]);
    placed.wire('x3', t, p1, undefined, [86 / 90, 30 / 58], [0.18, 0.5]);
    // A drawing that was on the page before the import.
    const own = placed.bar('own', 900);
    const ownLoad = placed.vertex('own-load', 'Load', 'sym-load', 44, 56);
    Object.assign(ownLoad.geometry, { x: 300, y: 990 });
    const ownWire = placed.wire('own-wire', ownLoad, own, undefined, [0.5, 0], [0.1, 0.5]);
    const before = JSON.stringify([ownWire.style, ownWire.geometry, ownLoad.geometry]);
    drawPlacedNetwork(placed.graph, placed.parent, new Set([p0, p1]));
    assert(JSON.stringify([ownWire.style, ownWire.geometry, ownLoad.geometry]) === before, 'a drawing that was there before the import is left alone');
    const wires = placed.graph.getChildCells(placed.parent, false, true).filter((e) => e !== ownWire);
    assert(wires.length === 3 && wires.every(isStraight) && value(q, 'rotation') === '90', 'network with coordinates: level and upright wires, breaker upright at its busbar');
    assert(p0.geometry.x === 0 && p1.geometry.x === 700 && p1.geometry.y === 480, 'busbars with coordinates keep their places');

    // 5. The importer uses it.
    const sf = js('supportingFunctions.js');
    assert(/import\{planFeeders as elPlanFeeders,drawFeederTree as elDrawFeeder,drawPlacedNetwork as elDrawPlaced\}from"\.\/importFeederLayout\.js/.test(sf), 'the importer loads the layout');
    assert(sf.includes('window._elxxxFeederPlan.cells.set(String(d.id),t)') && sf.includes('window._elxxxFeederPlan?(elDrawFeeder(s,ne,window._elxxxFeederPlan),B&&B._object&&(B._object._feeders_drawn=!0)):window._elxxxPlacedImport&&elDrawPlaced(s,ne,window._elxxxPlacedImport)') && sf.includes('r._object._feeders_drawn||'), 'the importer hands over its busbars and draws the plan');
    assert(js('importRadialLayout.js').includes('stacked: true') && sf.includes('me.some(e=>e&&e.stacked)'), 'a plant outside the radial pattern is drawn as a feeder tree');

    console.log(failed ? `\n${failed} failed` : '\nAll import layout checks passed');
    process.exit(failed ? 1 : 0);
})();
