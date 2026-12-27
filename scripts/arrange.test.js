/**
 * The command that arranges a drawn network as a single-line diagram (js/electrisim/arrange): it reads the network, puts
 * every busbar below the one that feeds it, wires everything straight, takes names and remarks along and changes no data.
 * It runs on a model with the few functions of mxGraph that it needs.
 * Run: node scripts/arrange.test.js
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');

const root = path.join(__dirname, '..', 'src', 'main', 'webapp');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'elx-arrange-'));
fs.writeFileSync(path.join(tmp, 'package.json'), '{"type":"module"}');
/** Copies a module and everything it imports. */
(function copy(file) {
    const to = path.join(tmp, file);
    if (fs.existsSync(to)) return copy;
    const text = fs.readFileSync(path.join(root, 'js', 'electrisim', file), 'utf8').replace(/\.js\?v=[0-9a-f]+/g, '.js');
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.writeFileSync(to, text);
    for (const [, from] of text.matchAll(/^\s*(?:import|\}) .*?from '(\.[^']+)'/gm)) copy(path.join(path.dirname(file), from));
    return copy;
}('arrange/arrange.js'));
const load = (file) => import(pathToFileURL(path.join(tmp, file)).href);

global.mxPoint = class { constructor(x, y) { Object.assign(this, { x, y }); } };
global.window = {};

class Geometry {
    constructor(x, y, width, height, relative = false) { Object.assign(this, { x, y, width, height, relative, points: null, offset: null, ends: [null, null] }); }
    clone() { return Object.assign(new Geometry(), this, { ends: this.ends.slice() }); }
    translate(dx, dy) {
        if (!this.relative) Object.assign(this, { x: this.x + dx, y: this.y + dy });
        this.points = this.points && this.points.map(({ x, y }) => new mxPoint(x + dx, y + dy));
        this.ends = this.ends.map((p) => p && new mxPoint(p.x + dx, p.y + dy));
    }
    setTerminalPoint(point, isSource) { this.ends[isSource ? 0 : 1] = point; }
    getTerminalPoint(isSource) { return this.ends[isSource ? 0 : 1]; }
}

const SYMBOLS = { Transformer: ['sym-transformer-v', 60, 90], 'Three Winding Transformer': ['sym-3w-transformer-v', 96, 100], 'External Grid': ['sym-ext-grid', 45, 48], Load: ['sym-load', 40, 51], Motor: ['sym-motor', 48, 51], Generator: ['sym-generator', 48, 51], Switch: ['sym-switch', 78, 40] };

/** A diagram for the test; places are given at random where they do not matter: the drawing before is not tidy. */
function diagram() {
    const cells = {};
    const layer = { id: '1', children: [] };
    let n = 10;
    const value = (data) => ({ getAttribute: (name) => (name in data ? data[name] : null), cloneNode() { return this; }, data });
    const add = (cell) => Object.assign(cell, { id: String(n++), parent: cell.parent || layer, edges: [], children: [] }) && (cells[cell.id] = cell);
    const model = {
        cells, getParent: (c) => c.parent, getEdges: (c) => c.edges, isVertex: (c) => !!(c && c.vertex), getCell: (id) => cells[id],
        setGeometry(c, g) { c.geometry = g; }, setStyle(c, s) { c.style = s; }, setValue(c, v) { c.value = v; },
        beginUpdate() { model.updates = (model.updates || 0) + 1; }, endUpdate() {}
    };
    const { seenBox } = diagram.rules;
    const { boxOf, turnOf, pinOf } = diagram.cells;
    const { terminalAt } = diagram.rules;
    const at = (edge, isSource) => {
        const cell = isSource ? edge.source : edge.target;
        return cell ? terminalAt(boxOf(model, cell), pinOf(edge, isSource) || [0.5, 0.5], turnOf(cell)) : edge.geometry.getTerminalPoint(isSource);
    };
    const courseOf = (edge) => [at(edge, true), ...(edge.geometry.points || []), at(edge, false)];
    const view = {
        scale: 1, translate: { x: 0, y: 0 }, states: { visit() {} }, validate() {},
        getState(cell) {
            if (cell.edge) return { absolutePoints: courseOf(cell) };
            if (cell.geometry.relative) return { width: 0 };
            const b = seenBox(boxOf(model, cell), turnOf(cell));
            return { x: b.x, y: b.y, width: b.w, height: b.h };
        }
    };
    const graph = {
        model, view, isCellLocked: (c) => !!c.locked, convertValueToString: (c) => c.text || '',
        setCellStyles(key, v, list) { list.forEach((c) => { c.style = c.style.split(';').filter((p) => p && !p.startsWith(`${key}=`)).concat(v == null ? [] : `${key}=${v}`).join(';'); }); }
    };
    const bus = (name, kv, x, y, w = 160) => add({ vertex: true, value: value({ name, vn_kv: String(kv) }), style: 'shape=line;shapeELXXX=Bus', geometry: new Geometry(x, y, w, 10) });
    const element = (type, name, x, y, data = {}, style = '') => {
        const [image, w, h] = SYMBOLS[type];
        return add({ vertex: true, value: value({ name, ...data }), style: `shape=image;image=images/electrical/${image}.svg;shapeELXXX=${type};${style}`, geometry: new Geometry(x, y, w, h) });
    };
    const text = (words, x, y, w, h) => add({ vertex: true, text: words, value: words, style: 'text;html=1', geometry: new Geometry(x, y, w, h) });
    const wire = (a, b, pinA, pinB, type = 'NotEditableLine') => {
        const pins = [[pinA, 'exit'], [pinB, 'entry']].filter(([pin]) => pin).map(([pin, end]) => `${end}X=${pin[0]};${end}Y=${pin[1]};`).join('');
        const edge = add({ edge: true, value: value(type === 'Line' ? { name: `L ${n}` } : {}), source: a, target: b, style: `edgeStyle=orthogonalEdgeStyle;shapeELXXX=${type};${pins}`, geometry: new Geometry(0, 0, 0, 0, true) });
        [a, b].forEach((end) => end && end.edges.push(edge));
        return edge;
    };
    return { graph, model, bus, element, text, wire, courseOf, line: (a, b) => wire(a, b, [0.9, 0.5], [0.1, 0.5], 'Line') };
}

let done = 0;
const test = (name, run) => {
    try {
        run();
        done++;
    } catch (e) {
        console.error(`FAIL ${name}`);
        throw e;
    }
};

(async () => {
    diagram.rules = await load('autoConnect/rules.js');
    diagram.cells = await load('utils/networkCells.js');
    const { arrangeNetwork } = await load('arrange/arrange.js');
    const { portOf, portsOf, readNetwork } = await load('arrange/readNetwork.js');
    const { freePlace } = await load('arrange/notes.js');
    const { boxOf, turnOf } = diagram.cells;

    const boxes = (d) => Object.values(d.model.cells).filter((c) => c.vertex && !c.geometry.relative).map((c) => ({ c, ...diagram.rules.seenBox(boxOf(d.model, c), turnOf(c)) }));
    /** Every wire is level or upright from corner to corner, nothing lies on anything else. */
    const isTidy = (d) => {
        for (const edge of Object.values(d.model.cells).filter((c) => c.edge)) {
            const course = d.courseOf(edge);
            course.slice(1).forEach((q, i) => assert.ok(Math.abs(q.x - course[i].x) < 1 || Math.abs(q.y - course[i].y) < 1, `a wire is slanted: ${JSON.stringify(course)}`));
        }
        const all = boxes(d);
        all.forEach((a, i) => all.slice(i + 1).forEach((b) => assert.ok(a.x + 1 >= b.x + b.w || b.x + 1 >= a.x + a.w || a.y + 1 >= b.y + b.h || b.y + 1 >= a.y + a.h, `${a.c.value.data ? a.c.value.data.name : a.c.text} lies on ${b.c.value.data ? b.c.value.data.name : b.c.text}`)));
    };
    const middle = (d, c) => { const b = boxOf(d.model, c); return { x: b.x + b.w / 2, y: b.y + b.h / 2 }; };
    const [UP, DOWN, BAR] = [[0.5, 4 / 90], [0.5, 86 / 90], [0.5, 0.5]];

    /** 110 kV, two transformers, two boards with an open coupler, a feeder with a load; drawn upside down and in a heap. */
    const substation = (mirror = 1) => {
        const d = diagram();
        const x = (v) => 1000 + mirror * v;
        const hv = d.bus('HV', 110, x(0), 900);
        const [a, b, far] = [d.bus('A', 20, x(-300), 300), d.bus('B', 20, x(300), 310), d.bus('Far', 20, x(-500), 40)];
        const grid = d.element('External Grid', 'Grid', x(0), 1000);
        const [t1, t2] = [d.element('Transformer', 'T1', x(-300), 600), d.element('Transformer', 'T2', x(300), 620)];
        const coupler = d.element('Switch', 'Coupler', x(0), 305, { closed: 'false' });
        const [one, two, motor] = [d.element('Load', 'One', x(-320), 200), d.element('Load', 'Two', x(320), 180), d.element('Motor', 'Pump', x(-520), 0)];
        d.wire(grid, hv, [0.5, 1], BAR);
        d.wire(t1, hv, UP, [0.2, 0.5]);
        d.wire(t1, a, DOWN, BAR);
        d.wire(t2, b, DOWN, BAR); // the low voltage first: the terminals count, not the order
        d.wire(t2, hv, UP, [0.8, 0.5]);
        d.wire(coupler, a, [0, 0.55], [1, 0.5]);
        d.wire(coupler, b, [1, 0.55], [0, 0.5]);
        d.wire(one, a, [0.5, 2 / 64], [0.4, 0.5]);
        d.wire(two, b, [0.5, 2 / 64], [0.6, 0.5]);
        d.wire(motor, far, [0.5, 12 / 64], BAR);
        d.line(a, far);
        return { ...d, hv, a, b, far, grid, t1, t2, coupler, one, two, motor };
    };

    test('the network is read as chains', () => {
        const d = substation();
        const net = readNetwork(d.model);
        const names = (cells) => cells.map((c) => c.value.data.name).join();
        assert.deepStrictEqual(net.links.map((l) => names(l.cells)).sort(), ['', 'Coupler', 'T1', 'T2']);
        assert.deepStrictEqual(net.hanging.map((l) => names(l.cells)).sort(), ['Grid', 'One', 'Pump', 'Two']);
        assert.strictEqual(net.loose.length, 0);
    });

    test('the supply is on top, every busbar below the one that feeds it, wires are straight', () => {
        const d = substation();
        const before = Object.values(d.model.cells).map((c) => [c.source, c.target, c.value]);
        const { done: ok, text } = arrangeNetwork(d.graph);
        assert.ok(ok, text);
        isTidy(d);
        const y = (c) => middle(d, c).y;
        assert.ok(y(d.grid) < y(d.hv) && y(d.hv) < y(d.t1) && y(d.t1) < y(d.a) && y(d.a) < y(d.far), 'from top to bottom');
        assert.strictEqual(y(d.a), y(d.b), 'both boards in one row');
        assert.ok(y(d.one) > y(d.a) && y(d.two) > y(d.b) && y(d.motor) > y(d.far), 'loads hang below');
        assert.ok([d.t1, d.t2, d.one, d.motor, d.grid].every((c) => turnOf(c) === 0), 'symbols are upright, high voltage above');
        assert.strictEqual(turnOf(d.coupler) % 180, 0, 'the coupler lies between the two boards');
        assert.ok(Math.abs(y(d.coupler) - y(d.a)) < 5);
        Object.values(d.model.cells).forEach((c, i) => assert.ok(c.source === before[i][0] && c.target === before[i][1] && c.value === before[i][2], 'no data and no connection is changed'));
    });

    test('the order from left to right stays', () => {
        for (const mirror of [1, -1]) {
            const d = substation(mirror);
            arrangeNetwork(d.graph);
            isTidy(d);
            assert.strictEqual(Math.sign(middle(d, d.b).x - middle(d, d.a).x), mirror);
            assert.strictEqual(Math.sign(middle(d, d.t2).x - middle(d, d.t1).x), mirror);
            assert.strictEqual(Math.sign(middle(d, d.one).x - middle(d, d.far).x), mirror, 'a load stays on its side of a feeder');
        }
    });

    test('what is only behind an open switch stays at its feeder', () => {
        const d = diagram();
        const [top, feeder, end] = [d.bus('Top', 20, 0, 0), d.bus('Feeder', 20, 900, 100), d.bus('End', 20, 400, 700)];
        const grid = d.element('External Grid', 'Grid', 0, 300);
        const breaker = d.element('Switch', 'CB', 500, 50, { closed: 'false' });
        d.wire(grid, top, [0.5, 1], BAR);
        d.wire(breaker, top, [0, 0.55], BAR);
        d.wire(breaker, feeder, [1, 0.55], BAR);
        d.line(feeder, end);
        assert.ok(arrangeNetwork(d.graph).done);
        isTidy(d);
        const y = [top, breaker, feeder, end].map((c) => middle(d, c).y);
        assert.deepStrictEqual(y, y.slice().sort((p, q) => p - q));
        assert.strictEqual(turnOf(breaker) % 180, 90, 'the breaker stands in the upright feeder');
    });

    test('a transformer with three windings stands over the busbars that it feeds', () => {
        for (const kv of [[110, 20, 10], [20, 110, 10]]) {
            const d = diagram();
            const [hv, mv, lv] = kv.map((v, i) => d.bus(`B${i}`, v, 500 * i, 900 - 300 * i));
            const [hvBus, mvBus, lvBus] = [[hv, mv, lv].find((b) => b.value.data.vn_kv === '110'), [hv, mv, lv].find((b) => b.value.data.vn_kv === '20'), lv];
            const t = d.element('Three Winding Transformer', 'T3', 200, 200);
            const grid = d.element('External Grid', 'Grid', 0, 0);
            d.wire(grid, hv, [0.5, 1], BAR); // once at the high voltage, once at the middle one
            d.wire(t, hvBus, [0.5, 0], BAR);
            d.wire(t, mvBus, [0.375, 1], BAR);
            d.wire(t, lvBus, [0.625, 1], BAR);
            const { done: ok, text } = arrangeNetwork(d.graph);
            assert.ok(ok, text);
            isTidy(d);
            assert.ok(middle(d, hv).y < middle(d, t).y && middle(d, t).y < middle(d, mv).y && middle(d, t).y < middle(d, lv).y);
            assert.strictEqual(turnOf(t), hvBus === hv ? 0 : 180, 'the side that feeds is up');
        }
    });

    test('a lying symbol becomes upright only where the studies read the same windings from it', () => {
        for (const [kv, becomes] of [[[110, 20, 10], 'sym-3w-transformer-v.svg'], [[110, 20, 20], 'sym-3w-transformer.svg']]) {
            const d = diagram();
            const bars = kv.map((v, i) => d.bus(`B${i}`, v, 500 * i, 300 * i));
            const t = d.element('Three Winding Transformer', 'T3', 200, 200);
            t.style = t.style.replace('sym-3w-transformer-v', 'sym-3w-transformer');
            d.wire(d.element('External Grid', 'Grid', 0, 900), bars[0], [0.5, 1], BAR);
            [[3 / 90, 37 / 95], [87 / 90, 37 / 95], [0.5, 87 / 95]].forEach((pin, i) => d.wire(t, bars[i], pin, BAR));
            assert.ok(arrangeNetwork(d.graph).done);
            assert.ok(t.style.includes(`/${becomes}`), t.style);
            t.edges.forEach((edge, i) => assert.strictEqual(portOf(edge, t), i, 'every winding keeps its busbar'));
        }
    });

    test('a ring is closed beside the columns, never through a symbol', () => {
        const d = diagram();
        const bars = Array.from({ length: 6 }, (_, i) => d.bus(`R${i}`, 20, 300 * (i % 3), 300 * Math.floor(i / 3)));
        d.wire(d.element('External Grid', 'Grid', 0, 900), bars[0], [0.5, 1], BAR);
        bars.forEach((bar, i) => {
            d.line(bar, bars[(i + 1) % 6]);
            d.wire(d.element('Load', `Load ${i}`, 50 * i, 1200), bar, [0.5, 2 / 64], BAR);
        });
        assert.ok(arrangeNetwork(d.graph).done);
        isTidy(d);
        const all = boxes(d);
        for (const edge of Object.values(d.model.cells).filter((c) => c.edge)) {
            const course = d.courseOf(edge);
            course.slice(1).forEach((q, i) => {
                const p = course[i];
                const hit = all.find((b) => b.c !== edge.source && b.c !== edge.target && Math.min(p.x, q.x) < b.x + b.w - 2 && Math.max(p.x, q.x) > b.x + 2 && Math.min(p.y, q.y) < b.y + b.h - 2 && Math.max(p.y, q.y) > b.y + 2);
                assert.ok(!hit, `${edge.value.data.name} runs through ${hit && hit.c.value.data.name}`);
            });
        }
    });

    test('names go with their elements, remarks are not covered', () => {
        const d = substation();
        const name = d.text('T1<br>40 MVA', 560, 630, 120, 40); // left of T1
        const note = d.text('Two transformers feed two boards. The coupler is open.', 640, 420, 700, 120);
        const title = d.text('Substation', 700, -200, 300, 30);
        const offset = middle(d, name).x - middle(d, d.t1).x;
        arrangeNetwork(d.graph);
        isTidy(d);
        assert.ok(Math.abs(middle(d, name).x - middle(d, d.t1).x - offset) < 1 && Math.abs(middle(d, name).y - middle(d, d.t1).y) < 45, 'the name is beside its transformer');
        const top = Math.min(...boxes(d).filter((b) => b.c !== title && b.c !== note).map((b) => b.y));
        assert.ok(title.geometry.y + 30 < top, 'the title stays above');
    });

    test('the frame of a group goes with its elements, and what else is in it', () => {
        const d = substation();
        const inside = [d.b, d.two];
        const frame = Object.assign(d.text('', 200, 100, 0, 0), {});
        const outer = d.text('', 0, 0, 0, 0);
        const boxes0 = inside.map((c) => boxOf(d.model, c));
        const x = Math.min(...boxes0.map((b) => b.x)) - 20;
        const y = Math.min(...boxes0.map((b) => b.y)) - 30;
        Object.assign(outer.geometry, { x: 10, y: 5, width: 3000, height: 2000 });
        Object.assign(frame.geometry, { x: x - 10, y: y - 5, width: Math.max(...boxes0.map((b) => b.x + b.w)) + 20 - x, height: Math.max(...boxes0.map((b) => b.y + b.h)) + 30 - y });
        frame.parent = outer;
        const label = d.text('Board B', 6, 6, 60, 16);
        [...inside, label].forEach((c) => {
            if (c !== label) Object.assign(c.geometry, { x: c.geometry.x - x, y: c.geometry.y - y });
            c.parent = frame;
        });
        const wire = d.two.edges[0];
        wire.parent = frame;
        assert.ok(arrangeNetwork(d.graph).done);
        const [f, b, load] = [frame, d.b, d.two].map((c) => boxOf(d.model, c));
        assert.ok(middle(d, d.two).y > middle(d, d.b).y && middle(d, d.b).y === middle(d, d.a).y, 'grouped elements stand where they belong');
        assert.deepStrictEqual([Math.min(b.x, load.x) - f.x, Math.min(b.y, load.y) - f.y, f.x + f.w - Math.max(b.x + b.w, load.x + load.w), f.y + f.h - Math.max(b.y + b.h, load.y + load.h)].map(Math.round), [20, 30, 20, 30], 'as far around them as before');
        assert.deepStrictEqual([label.geometry.x, label.geometry.y], [6, 6]);
    });

    test('a free place is the nearest one', () => {
        const [box, wide] = [{ x: 0, y: 0, w: 100, h: 50 }, { x: 0, y: 0, w: 1000, h: 1000 }];
        assert.deepStrictEqual(freePlace(box, [], wide), { x: 0, y: 0 });
        const at = freePlace(box, [{ x: 0, y: 0, w: 400, h: 50 }], wide);
        assert.ok(at.x === 0 && at.y > 60 && at.y < 90, JSON.stringify(at));
        assert.ok(freePlace(box, [{ x: -5000, y: -5000, w: 9000, h: 9000 }], wide).x > 1000, 'beside everything when nothing is free');
    });

    test('terminals of older symbols are where their wires end, floating wires go in their order', () => {
        const d = diagram();
        const [a, b] = [d.bus('A', 110, 0, 0), d.bus('B', 20, 0, 400)];
        const old = d.element('Transformer', 'Old', 50, 200);
        old.style = 'shape=mxgraph.electrical.inductors.transformer;shapeELXXX=Transformer';
        const [first, second] = [d.wire(a, old, BAR, [0.5, 0]), d.wire(old, b, [0.5, 1], BAR)];
        assert.deepStrictEqual(portsOf(old), [[0.5, 0], [0.5, 1]]);
        assert.deepStrictEqual([portOf(first, old), portOf(second, old)], [0, 1]);
        const t = d.element('Transformer', 'T', 50, 200);
        const [hv, lv] = [d.wire(t, a, null, BAR), d.wire(t, b, null, BAR)];
        assert.deepStrictEqual([portOf(hv, t), portOf(lv, t)], [0, 1]);
    });

    test('what cannot be arranged is left alone, with the reason', () => {
        const refused = (d, reason) => {
            const before = JSON.stringify(Object.values(d.model.cells).map((c) => [c.geometry, c.style]));
            const { done: ok, text } = arrangeNetwork(d.graph);
            assert.ok(!ok && reason.test(text), text);
            assert.strictEqual(JSON.stringify(Object.values(d.model.cells).map((c) => [c.geometry, c.style])), before);
        };
        const one = diagram();
        one.bus('A', 20, 0, 0);
        refused(one, /not enough busbars/);
        const same = diagram();
        const [a, b] = [same.bus('A', 20, 0, 0), same.bus('B', 20, 0, 300)];
        const t = same.element('Transformer', 'T9', 0, 100);
        same.wire(t, a, UP, BAR);
        same.wire(t, a, DOWN, BAR);
        same.line(a, b);
        refused(same, /T9 begins and ends at the same busbar/);
        const locked = substation();
        locked.t1.locked = true;
        refused(locked, /locked/);
        const mesh = diagram();
        const bars = Array.from({ length: 12 }, (_, i) => mesh.bus(`M${i}`, 110, 200 * i, 0));
        bars.forEach((p, i) => bars.slice(i + 1).forEach((q) => mesh.line(p, q)));
        refused(mesh, /55 loops/);
    });

    fs.rmSync(tmp, { recursive: true, force: true });
    console.log(`arrange: ${done} checks of the single-line arrangement passed`);
})().catch((error) => {
    fs.rmSync(tmp, { recursive: true, force: true });
    console.error(error);
    process.exit(1);
});
