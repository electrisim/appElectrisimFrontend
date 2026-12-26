/**
 * Elements are connected where they are put (js/electrisim/autoConnect): the places, straight wires, divided lines,
 * switches in wires, voltages that follow, numbered names, copies. The rules run without a diagram; the rest runs on a model
 * with the few functions of mxGraph that it needs.
 * Run: node scripts/auto-connect.test.js
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');

const root = path.join(__dirname, '..', 'src', 'main', 'webapp');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'elx-auto-'));
fs.writeFileSync(path.join(tmp, 'package.json'), '{"type":"module"}');
/** Copies a module and everything it imports. */
(function copy(file) {
    const to = path.join(tmp, file);
    if (fs.existsSync(to)) return;
    const text = fs.readFileSync(path.join(root, 'js', 'electrisim', file), 'utf8').replace(/\.js\?v=[0-9a-f]+/g, '.js');
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.writeFileSync(to, text);
    for (const [, from] of text.matchAll(/^\s*(?:import|\}) .*?from '(\.[^']+)'/gm)) copy(path.join(path.dirname(file), from));
    return copy;
}('autoConnect/copies.js'));
const load = (file) => import(pathToFileURL(path.join(tmp, file)).href);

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
const near = (a, b, text) => assert.ok(Math.abs(a - b) < 0.01, `${text || ''} ${a} is not ${b}`);

const TRAFO = 'images/electrical/sym-transformer-v.svg';
const bar = (id, x, y, w = 160, more = {}) => ({ id, x, y, w, h: 10, taps: [], ...more });

(async () => {
    const rules = await load('autoConnect/rules.js');
    const element = (type, x, y, w, h, more = {}) => ({ box: { x, y, w, h }, turn: 0, terminals: rules.terminalsOf(type, more.image), windings: /Transformer/.test(type), ...more });
    const load1 = (x, y, more) => element('Load', x, y, 44, 56, more);

    test('the terminals are those at which wires are drawn by hand', () => {
        const app = fs.readFileSync(path.join(root, 'js', 'app.min.js'), 'utf8');
        // The function up to the first assignment to the prototype after it.
        const start = app.indexOf(' Graph.prototype.getAllConnectionConstraints = ');
        const source = app.slice(app.indexOf('function', start), app.indexOf(' Graph.prototype.', start + 60));
        const scope = {
            mxUtils: { getValue: (style, key, otherwise) => (key in style ? style[key] : otherwise) },
            mxPoint: function (x, y) { this.x = x; this.y = y; }, mxConnectionConstraint: function (point) { this.point = point; }, mxConstants: {}
        };
        const constraints = new Function(...Object.keys(scope), `return ${source.trim().replace(/;$/, '')}`)(...Object.values(scope));
        const symbols = [['Load'], ['External Grid'], ['Generator'], ['Static Generator'], ['Wind Turbine'], ['Motor'], ['Capacitor'], ['Shunt Reactor'], ['Ward'], ['SVC'], ['SSC'],
            ['PVSystem'], ['Switch'], ['Impedance'], ['TCSC'], ['VSC'], ['DC Line'], ['Load DC'], ['Source DC'], ['Storage', 'sym-storage.svg'], ['Storage', 'sym-storage-v.svg'],
            ['Transformer', 'sym-transformer-v.svg'], ['Transformer', 'sym-transformer.svg'], ['Three Winding Transformer', 'sym-3w-transformer.svg'], ['Three Winding Transformer', 'sym-3w-transformer-v.svg']];
        for (const [type, image = ''] of symbols) {
            const byHand = constraints.call({}, { style: { shapeELXXX: type, image } }).map(({ point }) => `${point.x.toFixed(4)} ${point.y.toFixed(4)}`);
            for (const [x, y] of rules.terminalsOf(type, image)) assert.ok(byHand.includes(`${x.toFixed(4)} ${y.toFixed(4)}`), `${type} ${image}: ${x} ${y} is not one of ${byHand}`);
        }
    });

    test('a load dropped at a busbar hangs from it with a straight wire', () => {
        const plan = rules.planElement(load1(250, 210), [bar('b', 200, 200)]);
        assert.strictEqual(plan.turn, 0);
        assert.deepStrictEqual(plan.wires, [{ terminal: 0, bar: 'b', x: 272 }]);
        near(rules.terminalAt({ ...plan, w: 44, h: 56 }, [0.5, 2 / 64]).y, 205 + rules.WIRE);
    });
    test('above the busbar it stands on it, an external grid hangs below it upside down', () => {
        const above = rules.planElement(load1(250, 120), [bar('b', 200, 200)]);
        assert.strictEqual(above.turn, 180);
        assert.ok(above.y + 56 < 205);
        assert.strictEqual(rules.planElement(element('External Grid', 250, 230, 56, 56), [bar('b', 200, 200)]).turn, 180);
        assert.strictEqual(rules.planElement(element('External Grid', 250, 90, 56, 56), [bar('b', 200, 200)]).turn, 0);
    });
    test('far away nothing is connected, and a terminal at the side is not', () => {
        assert.strictEqual(rules.planElement(load1(250, 340), [bar('b', 200, 200)]), null);
        assert.strictEqual(rules.planElement(load1(500, 210), [bar('b', 200, 200)]), null);
        assert.strictEqual(rules.planElement(element('Storage', 250, 210, 56, 56, { image: 'sym-storage.svg' }), [bar('b', 200, 200)]), null);
    });
    test('neighbours stand in one row', () => {
        const at = (d) => rules.planElement(load1(250, 205 + d), [bar('b', 200, 200, 160, { taps: [{ side: 1, d: 70 }, { side: -1, d: 30 }] })]);
        near(rules.terminalAt({ ...at(40), w: 44, h: 56 }, [0.5, 2 / 64]).y, 275, 'a similar wire');
        near(rules.terminalAt({ ...at(0), w: 44, h: 56 }, [0.5, 2 / 64]).y, 275, 'on the bar');
    });
    test('where something stands the nearest free place is taken, or the busbar grows', () => {
        const taken = [{ x: 240, y: 250, w: 44, h: 80 }];
        const beside = rules.planElement(load1(245, 250), [bar('b', 200, 200)], taken);
        assert.ok(beside.x >= 294 || beside.x + 44 <= 230, `${beside.x}`);
        assert.strictEqual(beside.widen, null);
        const full = [{ x: 190, y: 250, w: 180, h: 80 }];
        const grown = rules.planElement(load1(330, 250), [bar('b', 200, 200)], full, []);
        assert.ok(grown.x >= 380 && grown.widen && grown.widen.x === 200 && grown.widen.w >= grown.wires[0].x - 200, JSON.stringify(grown));
        const blocked = rules.planElement(load1(330, 250), [bar('b', 200, 200)], full, [{ x: 370, y: 190, w: 40, h: 30 }]);
        assert.ok(!blocked.widen || blocked.widen.x < 200, 'it does not grow into its neighbour');
    });
    test('beside the end of a busbar this grows, a locked one does not', () => {
        assert.deepStrictEqual(rules.planElement(load1(370, 230), [bar('b', 200, 200)]).widen, { id: 'b', x: 200, w: 216 });
        assert.strictEqual(rules.planElement(load1(370, 230), [bar('b', 200, 200, 160, { fixed: true })]).widen, null);
    });
    test('the name of a new element has room too', () => {
        const name = { at: [0.5, 1], side: [0, 1], w: 100, h: 16 };
        const plan = rules.planElement(load1(250, 250, { name }), [bar('b', 200, 200, 400)], [{ x: 300, y: 300, w: 40, h: 20 }]);
        const [l, r] = [plan.x + 22 - 50, plan.x + 22 + 50];
        assert.ok(r <= 290 + 0.01 || l >= 350 - 0.01, `${l} ${r}`);
    });
    test('a transformer joins two busbars, the high voltage side at the higher one', () => {
        const trafo = (y) => element('Transformer', 250, y, 48, 72, { image: TRAFO });
        const plan = rules.planElement(trafo(260), [bar('a', 200, 200, 160, { kv: 110 }), bar('b', 180, 400, 160, { kv: 20 })]);
        assert.deepStrictEqual(plan.wires.map((w) => [w.terminal, w.bar, w.x]), [[0, 'a', 274], [1, 'b', 274]]);
        assert.strictEqual(plan.turn, 0);
        const turned = rules.planElement(trafo(260), [bar('a', 200, 200, 160, { kv: 20 }), bar('b', 180, 400, 160, { kv: 110 })]);
        assert.strictEqual(turned.turn, 180);
        assert.deepStrictEqual(turned.wires.map((w) => [w.terminal, w.bar]), [[0, 'b'], [1, 'a']]);
        assert.deepStrictEqual(rules.planElement(trafo(230), [bar('a', 200, 200)]).wires.map((w) => w.terminal), [0]);
        assert.deepStrictEqual(rules.planElement(trafo(330), [bar('b', 200, 430)]).wires.map((w) => w.terminal), [1]);
    });
    test('a switch at a busbar stands upright, between the ends of two it is a coupler', () => {
        const sw = (x, y) => element('Switch', x, y, 56, 29);
        assert.strictEqual(rules.planElement(sw(250, 230), [bar('a', 200, 200)]).turn, 90);
        const coupler = rules.planElement(sw(380, 195), [bar('a', 200, 200), bar('b', 460, 200)]);
        assert.strictEqual(coupler.turn, 0);
        assert.deepStrictEqual(coupler.wires.map((w) => [w.bar, w.x]), [['a', 360], ['b', 460]]);
    });
    test('under the open terminal of a switch the wire is straight', () => {
        const port = { id: 's/1', x: 300, y: 300, w: 0, h: 0, fixed: true, faces: 1 };
        const plan = rules.planElement(load1(260, 320), [port]);
        near(plan.x + 22, 300);
        assert.strictEqual(rules.planElement(load1(260, 200), [port]), null, 'nothing goes to its back');
    });
    test('a busbar goes to open terminals, with bends only at the lower windings of a transformer', () => {
        const plan = rules.planBar({ x: 300, y: 330, w: 160, h: 10 }, [{ id: 't', terminal: 1, x: 280, y: 300, faces: 1 }]);
        assert.deepStrictEqual(plan.wires, [{ id: 't', terminal: 1, x: 280 }]);
        assert.ok(plan.x < 280);
        const loose = rules.planBar({ x: 300, y: 330, w: 160, h: 10 }, [{ id: 't', terminal: 1, x: 280, y: 300, faces: 1, loose: true }]);
        assert.strictEqual(loose.x, 300);
        assert.strictEqual(loose.wires[0].x, 314);
        assert.strictEqual(rules.planBar({ x: 300, y: 330, w: 160, h: 10 }, [{ id: 'l', terminal: 0, x: 380, y: 400, faces: 1 }]), null, 'it looks away');
    });
    test('a line joins the next busbars of one voltage, or ends in the open', () => {
        const [a, b, c] = [bar('a', 200, 100, 160, { kv: 20 }), bar('b', 180, 300, 160, { kv: 20 }), bar('c', 180, 200, 160, { kv: 110 })];
        const line = rules.planLine({ x: 250, y: 160 }, [a, b]);
        assert.deepStrictEqual([line.from.bar, line.to.bar, line.from.x, line.to.x], ['a', 'b', 250, 250]);
        const other = rules.planLine({ x: 250, y: 160 }, [a, b, c]);
        assert.deepStrictEqual([other.from.bar, other.to.bar], ['a', null], 'not over a busbar of another voltage');
        const open = rules.planLine({ x: 250, y: 160 }, [a]);
        assert.deepStrictEqual([open.from.bar, open.to.bar], ['a', null]);
        near(open.to.y - open.from.y, rules.LINE);
        assert.strictEqual(rules.planLine({ x: 900, y: 160 }, [a, b]), null);
        const apart = rules.planLine({ x: 290, y: 200 }, [a, bar('d', 350, 300)]);
        assert.ok(apart.from.x < apart.to.x, 'busbars that are not above each other');
    });
    test('a busbar divides the line on which it is put by its drawn length', () => {
        const lines = [{ id: 'l', points: [{ x: 100, y: 0 }, { x: 100, y: 100 }, { x: 200, y: 100 }, { x: 200, y: 400 }] }];
        const cut = rules.cutLine({ x: 150, y: 195, w: 160, h: 10 }, lines);
        assert.deepStrictEqual([cut.id, cut.x, cut.segment], ['l', 200, 3]);
        near(cut.share, 300 / 500);
        assert.strictEqual(rules.cutLine({ x: 150, y: 95, w: 160, h: 10 }, lines), null, 'not along it');
        assert.strictEqual(rules.cutLine({ x: 300, y: 195, w: 160, h: 10 }, lines), null, 'not beside it');
    });
    test('a switch goes into a wire behind the busbar; what hangs on a short one moves away', () => {
        const sw = (x, y) => ({ box: { x, y, w: 56, h: 29 }, terminals: rules.terminalsOf('Switch') });
        const wire = (length, loose) => ({ id: 'w', x: 300, y: 205, side: 1, length, loose });
        const long = rules.planSwitch(sw(275, 260), [wire(200, false)]);
        assert.deepStrictEqual([long.turn, long.near, long.push], [90, 0, 0]);
        near(rules.terminalAt({ ...long, w: 56, h: 29 }, [0, 22 / 40], 90).y, 205 + rules.LEAST);
        near(rules.terminalAt({ ...long, w: 56, h: 29 }, [0, 22 / 40], 90).x, 300);
        near(rules.planSwitch(sw(275, 215), [wire(50, true)]).push, 56 + 2 * rules.LEAST - 50);
        assert.strictEqual(rules.planSwitch(sw(275, 215), [wire(50, false)]), null);
        assert.strictEqual(rules.planSwitch(sw(400, 260), [wire(200, false)]), null);
        const line = [{ id: 'w/1', x: 300, y: 505, side: -1, length: 300, loose: false }, { ...wire(300, false), id: 'w/0' }];
        assert.deepStrictEqual([rules.planSwitch(sw(275, 250), line).id, rules.planSwitch(sw(275, 420), line).id], ['w/0', 'w/1'], 'the nearer end of a line');
    });
    test('taps slide so that a wire stays straight', () => {
        const b = bar('b', 200, 200);
        assert.deepStrictEqual(rules.straightTaps({ x: 250 }, { x: 230, bar: b }), [250, 250]);
        assert.strictEqual(rules.straightTaps({ x: 450 }, { x: 230, bar: b }), null);
        const other = bar('c', 220, 400);
        assert.deepStrictEqual(rules.straightTaps({ x: 260, bar: b, moved: true }, { x: 300, bar: other }), [300, 300], 'the moved bar follows');
        assert.deepStrictEqual(rules.reachOut(b, 385, []), { x: 200, w: 200 });
        assert.strictEqual(rules.reachOut(b, 385, [{ x: 365, y: 195, w: 50, h: 20 }]), null);
        assert.strictEqual(rules.reachOut(b, 300, []), null);
    });
    test('added without dragging, elements stand side by side from the left', () => {
        const b = bar('b', 200, 200);
        const first = rules.firstPlace(load1(0, 0), b, [b]);
        near(first.x, 218);
        const next = rules.firstPlace(load1(0, 0), b, [b, { ...first, w: 44, h: 56 }]);
        assert.ok(next.x >= first.x + 54 - 0.01, `${next.x}`);
        assert.ok(rules.firstPlace(element('External Grid', 0, 0, 56, 56), b, [b]).y < 200, 'a grid goes above');
    });

    test('a new busbar gets in line with one beside it', () => {
        assert.strictEqual(rules.inLine(bar('n', 400, 210), [bar('b', 200, 200)]), -10);
        assert.strictEqual(rules.inLine(bar('n', 400, 240), [bar('b', 200, 200)]), 0, 'only when it is nearly level');
        assert.strictEqual(rules.inLine(bar('n', 250, 210), [bar('b', 200, 200)]), 0, 'not over each other');
    });

    /* -------------------------------------------------------------- on a model */
    const { spreadVoltages, enteredVoltage } = await load('utils/voltageFill.js');
    const { numbered, nextName } = await load('autoConnect/plans.js');
    const { openTerminals } = await load('utils/networkCells.js');
    function modelOf(vertices, wires) {
        const cells = {};
        const value = (data) => ({
            data: { ...data }, getAttribute(name) { return name in this.data ? this.data[name] : null; }, setAttribute(name, text) { this.data[name] = text; }, cloneNode() { return value(this.data); }
        });
        for (const [id, [type, data, image]] of Object.entries(vertices)) {
            cells[id] = { id, vertex: true, edge: false, style: `shape=image;image=${image || 'x.svg'};shapeELXXX=${type}`, value: value(data), geometry: { x: 0, y: 0, width: 100, height: 50 }, edges: [] };
        }
        wires.forEach(([a, b, style], i) => {
            const edge = { id: `w${i}`, edge: true, vertex: false, style: style || 'shapeELXXX=NotEditableLine', source: cells[a], target: cells[b], value: '' };
            cells[edge.id] = edge;
            cells[a].edges.push(edge);
            cells[b].edges.push(edge);
        });
        return { cells, getParent: () => null, getEdges: (cell) => cell.edges, setValue(cell, v) { cell.value = v; }, kv: (id, name = 'vn_kv') => Number(cells[id].value.getAttribute(name)) };
    }
    const at = ([x, y]) => `exitX=${x};exitY=${y};shapeELXXX=NotEditableLine`;
    const [HV, LV] = [at([0.5, 4 / 90]), at([0.5, 86 / 90])];

    test('voltages go on over transformers and lines to where none is entered', () => {
        const m = modelOf({
            a: ['Bus', { vn_kv: '110' }], t: ['Transformer', { vn_hv_kv: '0', vn_lv_kv: '20' }, TRAFO], b: ['Bus', { vn_kv: '0' }], c: ['Bus', { vn_kv: '0' }],
            s: ['Switch', {}], d: ['Bus', { vn_kv: '0' }], q: ['Capacitor', { vn_kv: '0' }], e: ['Bus', { vn_kv: '6' }]
        }, [['t', 'a', HV], ['t', 'b', LV], ['b', 'c', 'shapeELXXX=Line'], ['s', 'c'], ['s', 'd'], ['q', 'd'], ['d', 'e', 'shapeELXXX=Line']]);
        spreadVoltages(m, [m.cells.t]);
        assert.deepStrictEqual(['b', 'c', 'd', 'q', 'e'].map((id) => m.kv(id)), [20, 20, 20, 20, 6], 'what was entered stays');
        assert.strictEqual(m.kv('t', 'vn_hv_kv'), 110);
    });
    test('the high voltage side of a transformer is the higher one, however it stands', () => {
        const m = modelOf({ a: ['Bus', { vn_kv: '20' }], b: ['Bus', { vn_kv: '110' }], t: ['Transformer', { vn_hv_kv: '0', vn_lv_kv: '0' }, TRAFO] }, [['t', 'a', HV], ['t', 'b', LV]]);
        spreadVoltages(m, [m.cells.t]);
        assert.deepStrictEqual([m.kv('t', 'vn_hv_kv'), m.kv('t', 'vn_lv_kv')], [110, 20]);
    });
    test('only a voltage that was not known goes on', () => {
        const m = modelOf({ a: ['Bus', { vn_kv: '20' }], l: ['Load', { vn_kv: '1' }] }, []);
        const before = (kv) => ({ getAttribute: () => kv });
        assert.strictEqual(enteredVoltage(m.cells.a, before('0')), true);
        assert.strictEqual(enteredVoltage(m.cells.a, before('10')), false);
        assert.strictEqual(enteredVoltage(m.cells.l, before('0')), false);
    });
    test('new elements are numbered', () => {
        const m = modelOf({ a: ['Bus', { name: 'Bus 1' }], b: ['Bus', { name: 'Bus' }], t: ['Transformer', { name: '-' }], c: ['Bus', { name: 'North 2' }] }, []);
        ['b', 't', 'c'].forEach((id) => numbered(m, m.cells[id]));
        assert.deepStrictEqual(['b', 't', 'c'].map((id) => m.cells[id].value.getAttribute('name')), ['Bus 2', 'Transformer 1', 'North 2']);
        assert.strictEqual(nextName(m, 'North 2'), 'North 1');
        assert.strictEqual(nextName(m, 'Cable A', 2), 'Cable A 2');
        assert.strictEqual(nextName(m, 'L1-2'), 'L1-1');
    });
    const { renameCopies, withWires } = await load('autoConnect/copies.js');
    test('copies take the wires between them along and get names of their own', () => {
        const m = modelOf({ a: ['Bus', { name: 'Bus 1' }], l: ['Load', { name: 'Load 1' }], k: ['Load', { name: 'Load 2' }] }, [['l', 'a'], ['k', 'a']]);
        const ids = (cells) => withWires(m, cells.map((id) => m.cells[id])).map((cell) => cell.id);
        assert.deepStrictEqual(ids(['a', 'l']), ['a', 'l', 'w0']);
        assert.deepStrictEqual(ids(['a', 'l', 'w0']), ['a', 'l', 'w0'], 'none twice');
        assert.deepStrictEqual(ids(['l', 'k']), ['l', 'k']);

        const n = modelOf({ l: ['Load', { name: 'Load 1' }], c: ['Load', { name: 'Load 1' }], x: ['Load', { name: 'Town' }], y: ['Load', { name: 'Town' }], z: ['Load', { name: 'Mill' }], t: ['Text', { name: 'Load 1' }] }, []);
        renameCopies({ model: n }, [n.cells.c, n.cells.y, n.cells.z, n.cells.t]);
        assert.deepStrictEqual(['l', 'c', 'x', 'y', 'z', 't'].map((id) => n.cells[id].value.getAttribute('name')), ['Load 1', 'Load 2', 'Town', 'Town 2', 'Mill', 'Load 1']);
        const whole = modelOf({ a: ['Load', { name: 'Load' }], b: ['Load', { name: 'Load' }] }, []);
        renameCopies({ model: whole }, [whole.cells.a, whole.cells.b]);
        assert.deepStrictEqual(['a', 'b'].map((id) => whole.cells[id].value.getAttribute('name')), ['Load', 'Load'], 'a network that comes as a whole keeps its names');
    });
    test('the open terminals are those without a wire', () => {
        const m = modelOf({ a: ['Bus', {}], t: ['Transformer', {}, TRAFO], l: ['Load', {}] }, [['t', 'a', LV]]);
        assert.deepStrictEqual(openTerminals(m, m.cells.t), [0]);
        assert.deepStrictEqual(openTerminals(m, m.cells.l), [0]);
    });

    fs.rmSync(tmp, { recursive: true, force: true });
    console.log(`auto-connect: ${done} tests passed`);
})().catch((e) => {
    fs.rmSync(tmp, { recursive: true, force: true });
    console.error(e);
    process.exit(1);
});
