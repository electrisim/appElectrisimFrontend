/**
 * Colours of the voltage levels on the diagram (js/electrisim/utils/voltageLevels.js, diagramColours.js and the painter in
 * transformerTerminalLabels.js): the palette, which wire and element is at which voltage, what has none (supply.js), when
 * the colours are shown, and the windings of transformers.
 * Run: node scripts/diagram-colours.test.js
 */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');

const SRC = path.join(__dirname, '../src/main/webapp/js/electrisim');

/** Loads modules of the app from a copy (the package has no "type": "module"). */
async function load(...entries) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'el-colours-'));
    const seen = new Set();
    const copy = (file) => {
        if (seen.has(file)) return;
        seen.add(file);
        const text = fs.readFileSync(file, 'utf8');
        const out = path.join(dir, path.relative(SRC, file));
        fs.mkdirSync(path.dirname(out), { recursive: true });
        fs.writeFileSync(out, text);
        for (const m of text.matchAll(/\b(?:from|import)\s*['"](\.{1,2}\/[^'"?]+\.js)/g)) copy(path.resolve(path.dirname(file), m[1]));
    };
    fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}');
    entries.forEach((f) => copy(path.join(SRC, f)));
    // Same address for all, as the stamps make it in the browser.
    const stamp = (f) => (/\?v=\w+/.exec([...seen].map((s) => fs.readFileSync(s, 'utf8')).join('\n').match(new RegExp(`${path.basename(f).replace('.', '\\.')}\\?v=\\w+`))?.[0] || '') || [''])[0];
    try {
        return Object.assign({}, ...await Promise.all(entries.map((f) => import(pathToFileURL(path.join(dir, f)).href + stamp(f)))));
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
}

// ----- a diagram without a browser
global.window = global;
global.mxEvent = { EXECUTE: 'execute', CHANGE: 'change' };
const store = {};
global.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } };

function diagram() {
    const cells = {};
    const listeners = [];
    let n = 0;
    const add = (c) => {
        c.id = String(++n);
        cells[c.id] = c;
        return c;
    };
    const model = { cells, addListener: (name, f) => listeners.push([name, f]) };
    const fire = (name) => listeners.forEach(([on, f]) => on === name && f());
    const canvas = { edge: '#000000' };
    const graph = {
        model,
        container: { classList: { contains: (c) => c === 'geDiagramContainer' } },
        getStylesheet: () => ({ getDefaultEdgeStyle: () => ({ strokeColor: canvas.edge }) })
    };
    return {
        model, graph, fire, canvas,
        element: (type, attributes = {}, more = '') => add({ vertex: true, style: `shapeELXXX=${type};${more}`, value: { getAttribute: (k) => (k in attributes ? String(attributes[k]) : null) } }),
        bus: (kv, more = '') => add({ vertex: true, style: `shape=line;shapeELXXX=Bus;${more}`, value: { getAttribute: (k) => (k === 'vn_kv' ? kv : null) } }),
        wire: (source, target, style = 'shapeELXXX=NotEditableLine') => add({ edge: true, style, source, target }),
        state: (cell) => ({ cell, view: { graph } })
    };
}

// ----- colour science: contrast, and distances in OKLab with normal vision and simulated deficiencies (Machado 2009)
const channel = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
const mul = (m, v) => m.map((r) => r.reduce((s, x, i) => s + x * v[i], 0));
const luminance = (hex) => mul([[0.2126, 0.7152, 0.0722]], channel(hex))[0];
const contrast = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const EYES = {
    normal: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
    protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
    deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]]
};
const oklab = (rgb) => mul([[0.2104542553, 0.793617785, -0.0040720468], [1.9779984951, -2.428592205, 0.4505937099], [0.0259040371, 0.7827717662, -0.808675766]],
    mul([[0.4122214708, 0.5363325363, 0.0514459929], [0.2119034982, 0.6806995451, 0.1073969566], [0.0883024619, 0.2817188376, 0.6299787005]], rgb).map(Math.cbrt));
const apart = (a, b, eyes) => {
    const [p, q] = [a, b].map((hex) => oklab(mul(EYES[eyes], channel(hex)).map((c) => Math.min(1, Math.max(0, c)))));
    return 100 * Math.hypot(...p.map((v, i) => v - q[i]));
};

(async () => {
    const M = await load('utils/voltageLevels.js', 'utils/diagramColours.js', 'utils/transformerTerminalLabels.js', 'utils/supply.js', 'utils/studyColours.js');
    const { VOLTAGE_LEVELS, levelColour, legendOf, voltagesOf } = M;
    const GOOD = M.STATES.good.color;

    // ----- palette
    for (const [name, ground, key] of [['white paper', '#ffffff', 'color'], ['the dark canvas', '#2a2a2a', 'dark']]) {
        for (const level of VOLTAGE_LEVELS) {
            const c = contrast(level[key], ground);
            assert(c >= 3.2, `${level[key]} on ${name}: contrast ${c.toFixed(2)}, too pale for a thin line`);
        }
        VOLTAGE_LEVELS.forEach((a, i) => VOLTAGE_LEVELS.slice(i + 1).forEach((b) => {
            const normal = apart(a[key], b[key], 'normal');
            const weak = Math.min(apart(a[key], b[key], 'protan'), apart(a[key], b[key], 'deutan'));
            assert(normal >= 14.9 && weak >= 9, `${a.key} and ${b.key} on ${name} look alike (${normal.toFixed(1)}, ${weak.toFixed(1)} for the colour-blind)`);
        }));
    }
    const levelOf = (kv) => VOLTAGE_LEVELS.find((l) => l.color === levelColour(kv))?.key;
    assert.deepStrictEqual([400, 220, 110, 66, 33, 20, 13.8, 11, 6, 0.69, 0.4].map(levelOf), ['ehv', 'hv', 'hv1', 'sub', 'sub', 'mv', 'mv', 'mv1', 'mv1', 'lv', 'lv']);
    assert.deepStrictEqual([0, NaN, undefined, -1].map((kv) => levelColour(kv)), ['', '', '', '']);
    assert.deepStrictEqual(legendOf([20, 110, 20, 0.4, 15]).map((e) => e.label), ['110 kV', '20/15 kV', '0.4 kV']);

    // ----- which wire is at which voltage
    {
        const d = diagram();
        const grid = d.element('External Grid');
        const [hv, mv, far, lv] = [d.bus('110'), d.bus('20'), d.bus('20'), d.bus('0,4')];
        const trafo = d.element('Transformer');
        const small = d.element('Transformer');
        const [cb1, cb2] = [d.element('Switch'), d.element('Switch')];
        const load = d.element('Load');
        const note = d.element('');
        const w = [d.wire(grid, hv), d.wire(hv, trafo), d.wire(trafo, mv), d.wire(mv, cb1), d.wire(cb1, cb2, 'shapeELXXX=Line'), d.wire(cb2, far), d.wire(far, small), d.wire(small, lv), d.wire(lv, load), d.wire(note, note)];
        const { kv, windings } = voltagesOf(d.model);
        assert.deepStrictEqual(w.map((x) => kv.get(x)), [110, 110, 20, 20, 20, 20, 20, 0.4, 0.4, undefined], 'wires, through switches up to the transformers');
        assert.deepStrictEqual([grid, cb1, cb2, load, note].map((e) => kv.get(e)), [110, 20, 20, 0.4, undefined], 'elements');
        assert(!kv.has(trafo), 'a transformer has no voltage of its own');
        assert.deepStrictEqual(windings.get(trafo), [[w[1], 110], [w[2], 20]], 'but one at each wire');
    }
    {
        // Converters separate voltages; parts of a group count for the group; a busbar without voltage gives none.
        const d = diagram();
        const [ac, dc, unknown] = [d.bus('0.69'), d.element('DC Bus', { vn_kv: 1.5 }), d.bus('')];
        const pcs = d.element('Storage');
        const port = Object.assign(d.element(''), { parent: pcs, style: 'port' });
        const w = [d.wire(ac, pcs), d.wire(port, dc), d.wire(unknown, d.element('Load'))];
        const { kv } = voltagesOf(d.model);
        assert.deepStrictEqual(w.map((x) => kv.get(x)), [0.69, 1.5, undefined]);
        assert.strictEqual(kv.get(pcs), 1.5, 'the converter has the colour of its higher side');
    }
    {
        // Two levels on one wire, wires in a ring, a busbar on itself: it ends, and the higher level wins.
        const d = diagram();
        const [a, b] = [d.bus('20'), d.bus('110')];
        const z = d.element('Impedance');
        const w = [d.wire(a, b), d.wire(a, z), d.wire(z, a), d.wire(a, a)];
        const { kv } = voltagesOf(d.model);
        assert.deepStrictEqual(w.map((x) => kv.get(x)), [110, 20, 20, 20]);
    }

    // ----- what has no voltage, and why
    {
        const d = diagram();
        const name = new Map();
        const put = (label, cell) => { name.set(cell, label); return cell; };
        const grid = put('grid', d.element('External Grid'));
        const [a, b, c] = ['a', 'b', 'c'].map((n) => put(n, d.bus('20')));
        const trafo = put('trafo', d.element('Transformer', { in_service: 'true' }));
        const state = { closed: 'false' };
        const cb = put('cb', d.element('Switch'));
        cb.value.getAttribute = (k) => (k === 'closed' ? state.closed : null);
        const load = put('load', d.element('Load'));
        const line = put('line', d.wire(b, cb, 'shapeELXXX=Line'));
        const lineState = {};
        line.value = { getAttribute: (k) => lineState[k] || null };
        put('w1', d.wire(grid, a));
        put('w2', d.wire(a, trafo));
        put('w3', d.wire(trafo, b));
        put('w4', d.wire(cb, c));
        put('w5', d.wire(c, load));
        d.element('Result');
        d.element('RegControl');
        const none = () => [...M.unsuppliedOf(d.model)].map((cell) => name.get(cell)).sort().join(' ');
        const why = (cell) => M.cutOffBy(d.model, cell).map((x) => name.get(x)).sort().join(' ');
        assert.strictEqual(none(), 'c load w4 w5', 'behind the open switch; the switch and the line to it have a voltage');
        assert.strictEqual(why(load), 'cb');
        state.closed = 'true';
        assert.strictEqual(none(), '');
        lineState.in_service = 'False';
        assert.strictEqual(none(), 'c cb line load w4 w5', 'a line out of service');
        assert.strictEqual(why(load), 'line');
        lineState.in_service = 'true';
        trafo.value.getAttribute = (k) => (k === 'in_service' ? 'false' : null);
        assert.strictEqual(none(), 'b c cb line load trafo w2 w3 w4 w5', 'a transformer out of service with both its wires');
        assert.strictEqual(why(load), 'trafo');
        assert.strictEqual(why(line), 'trafo');
        // A second way: only what is out of service is without voltage.
        const tie = put('tie', d.element('Switch', { closed: 'true' }));
        put('w6', d.wire(a, tie));
        put('w7', d.wire(tie, c));
        assert.strictEqual(none(), 'trafo w2 w3');
        grid.value.getAttribute = (k) => (k === 'in_service' ? 'false' : null);
        assert.strictEqual(none(), '', 'without any source nothing is marked: the network is still being drawn');
        // A generator holds the voltage only as the slack.
        const gen = put('gen', d.element('Generator', { slack: 'false' }));
        put('w8', d.wire(gen, c));
        assert.strictEqual(none(), '');
        gen.value.getAttribute = (k) => (k === 'slack' ? 'true' : null);
        assert.strictEqual(none(), 'grid trafo w1 w2 w3');

        // Between two open switches there is no voltage, though both have one from the other side.
        const e = diagram();
        const [bar, s1, s2] = [e.bus('20'), e.element('Switch', { closed: 'false' }), e.element('Switch', { closed: 'false' })];
        const island = e.wire(s1, s2, 'shapeELXXX=Line');
        [[e.element('External Grid'), bar], [bar, s1], [s2, bar]].forEach(([p, q]) => e.wire(p, q));
        assert.deepStrictEqual([...M.unsuppliedOf(e.model)], [island]);
        assert.deepStrictEqual(M.cutOffBy(e.model, island), [s1, s2]);

        // Shown in grey, also beside the results of a study, but not in black.
        const f = diagram();
        const [live, dead] = [f.bus('110', 'strokeColor=green'), f.bus('20', 'strokeColor=green')];
        f.wire(f.element('External Grid'), live);
        const inks = () => [live, dead].map((cell) => M.strokeInk(f.state(cell)));
        assert.deepStrictEqual(inks(), [GOOD, '#a3acb8'], 'the results stay on what has a voltage');
        assert(M.diagramLegend(f.graph).rows.some((row) => row.label === 'without voltage'));
        dead.style += ';electrisimOutOfService=1';
        f.fire('execute');
        assert.deepStrictEqual(inks(), [GOOD, '#192f4d'], 'darker behind the opacity of what is out of service');
        M.setColourMode('off');
        assert.deepStrictEqual(inks(), [GOOD, GOOD]);
        M.setColourMode('auto');
    }

    // ----- when the colours are shown
    {
        const d = diagram();
        const [hv, mv] = [d.bus('110', 'strokeColor=#000000'), d.bus('20')];
        const line = d.wire(hv, d.element('Load'), 'shapeELXXX=Line');
        const own = d.wire(mv, d.element('Load'), 'shapeELXXX=Line;strokeColor=#123456');
        const red = d.wire(mv, d.element('Load'), 'shapeELXXX=Line;strokeColor=#FF0000');
        const plain = d.wire(mv, mv, 'endArrow=none');
        const ink = (cell) => M.strokeInk(d.state(cell));
        const [blue, teal] = [levelColour(110), levelColour(20)];
        assert.strictEqual(M.colourMode(), 'auto');
        assert.deepStrictEqual([hv, mv, line].map(ink), [blue, teal, blue], 'black busbars and wires take the colour of their level');
        assert.deepStrictEqual([own, red, plain].map(ink), ['', '', ''], 'colours that somebody chose stay, and so do lines that are not of the network');
        d.canvas.edge = '#f0f0f0';
        assert.strictEqual(ink(hv), levelColour(110, true), 'on the dark canvas its light version');
        d.canvas.edge = '#000000';

        // Another voltage, then a load flow: changes of the model are seen.
        hv.value.getAttribute = () => '400';
        assert.strictEqual(ink(line), blue, 'until then the known voltages are used');
        d.fire('execute');
        assert.strictEqual(ink(line), levelColour(400));
        hv.style += ';strokeColor=green';
        hv.style = hv.style.replace('strokeColor=#000000;', '');
        line.style += ';strokeColor=#5b8a2f';
        d.fire('execute');
        assert.deepStrictEqual([hv, mv, line].map(ink), [GOOD, '', GOOD], 'after a study its colours are shown and nothing else, also those of earlier versions');
        assert.strictEqual(M.levelInk(d.graph, mv), '');
        M.setColourMode('levels');
        assert.deepStrictEqual([hv, mv, line, own].map(ink), [levelColour(400), teal, levelColour(400), ''], 'the levels can be kept');
        M.setColourMode('off');
        assert.deepStrictEqual([hv, mv, line].map(ink), [GOOD, '', GOOD], 'and turned off');
        d.canvas.edge = '#f0f0f0';
        assert.strictEqual(ink(hv), M.strokeShade('green', true), 'the results have a light version too');
        d.canvas.edge = '#000000';
        assert.strictEqual(store.electrisimDiagramColours, 'off', 'the choice is remembered');
        M.setColourMode('nonsense');
        assert.strictEqual(M.colourMode(), 'auto');
    }

    // ----- painted, and painted again only when the colour has changed
    {
        const d = diagram();
        const bus = d.bus('110');
        class Shape {
            constructor(state) { this.state = state; this.stroke = '#000000'; this.painted = []; }
            paint() { this.painted.push(this.stroke); }
            redraw() { this.paint(); M.refreshInk(this.state); }
        }
        M.installStrokeInk(Shape);
        M.installStrokeInk(Shape);
        const state = d.state(bus);
        const shape = state.shape = new Shape(state);
        shape.redraw();
        assert.deepStrictEqual(shape.painted, [levelColour(110)]);
        assert.strictEqual(shape.stroke, '#000000', 'the shape keeps the colour of its style');
        M.refreshInk(state);
        assert.strictEqual(shape.painted.length, 1);
        bus.value.getAttribute = () => '20';
        d.fire('change');
        M.refreshInk(state);
        assert.deepStrictEqual(shape.painted, [levelColour(110), levelColour(20)]);
        const hidden = Object.assign(new Shape(state), { redraw() { M.refreshInk(this.state); }, levelInk: 'old' });
        state.shape = hidden;
        M.refreshInk(state); // a shape that does not paint must not ask for ever
    }

    // ----- connection points: a dot on the line of the busbar where a wire meets it
    {
        const d = diagram();
        const box = (cell, x, y, width, height, rotation) => ({ cell, width, height, style: { rotation }, getCenterX: () => x + width / 2, getCenterY: () => y + height / 2 });
        const [a, b, load] = [d.bus('20'), d.bus('20'), d.element('Load')];
        const line = d.wire(a, b, 'shapeELXXX=Line');
        const at = (from, to, points, cell = line, scale = 1) => M.connectionPoints({ cell, visibleSourceState: from, visibleTargetState: to }, points, scale).map((p) => [p.x, p.y, !!p.from]);
        const bar = box(a, 0, 100, 200, 12);
        const lower = box(b, 0, 300, 200, 12);
        assert.deepStrictEqual(at(bar, lower, [{ x: 50, y: 106 }, { x: 50, y: 306 }]), [[50, 106, false], [50, 306, false]], 'at both ends');
        assert.deepStrictEqual(at(bar, lower, [{ x: 50, y: 112 }, { x: 50, y: 300 }]), [[50, 106, true], [50, 306, true]], 'a wire that ends at the edge of the cell goes on to the bar');
        assert.deepStrictEqual(at(bar, box(load, 30, 200, 40, 40), [{ x: 50, y: 106 }, { x: 50, y: 200 }]), [[50, 106, false]], 'not at other elements');
        assert.deepStrictEqual(at(bar, null, [{ x: 260, y: 106 }, { x: 260, y: 200 }]), [], 'not beside the bar');
        assert.deepStrictEqual(at(bar, null, [{ x: 202, y: 106 }, { x: 260, y: 106 }]), [[200, 106, false]], 'at its end');
        assert.deepStrictEqual(at(box(a, 100, 0, 12, 200), null, [{ x: 106, y: 40 }, { x: 160, y: 40 }]), [[106, 40, false]], 'on an upright busbar');
        assert.deepStrictEqual(at(box(a, 0, 94, 200, 12, 90), null, [{ x: 100, y: 40 }, { x: 160, y: 40 }]), [[100, 40, false]], 'on a turned one');
        assert.deepStrictEqual(at(box(a, 0, 200, 400, 24), null, [{ x: 50, y: 106 }, { x: 50, y: 306 }], line, 2), [[50, 106, false]], 'at any zoom');
        assert.deepStrictEqual(at(bar, null, [{ x: 50, y: 106 }, { x: 50, y: 306 }], d.wire(a, b, 'endArrow=none')), [], 'not for lines that are not of the network');
        assert(M.connectionPoints({ cell: line, visibleSourceState: box(a, 0, 0, 12, 4) }, [{ x: 6, y: 2 }, { x: 6, y: 40 }])[0].r <= 1, 'small on tiny busbars');
    }

    // ----- windings: the colour of the wire at each terminal
    {
        const d = diagram();
        const [hv, mv, lv] = [d.bus('220'), d.bus('110'), d.bus('20')];
        const trafo = d.element('Three Winding Transformer');
        const at = (out, x, y) => `shapeELXXX=NotEditableLine;${out ? 'exit' : 'entry'}X=${x};${out ? 'exit' : 'entry'}Y=${y};`;
        d.wire(lv, trafo, at(false, 0.625, 1));
        d.wire(trafo, hv, at(true, 0.5, 0));
        const floating = d.wire(trafo, mv);
        const view = { graph: d.graph, getState: (c) => (c === floating ? { absolutePoints: [{ x: 188, y: 252 }, { x: 188, y: 400 }] } : null) };
        const state = { cell: trafo, view, width: 96, height: 100, getCenterX: () => 200, getCenterY: () => 200 };
        const upright = { angle: 0, undo: '' };
        assert.deepStrictEqual(M.inksOfWindings(state, '3v', upright, ''), [220, 110, 20].map((kv) => levelColour(kv)), 'by the style of a wire or where it ends');
        floating.source = null;
        d.fire('execute');
        assert.deepStrictEqual(M.inksOfWindings(state, '3v', upright, '#eeeeee')[1], '#eeeeee', 'without a wire the ink of the canvas');

        // Turned by 90 degrees, the HV terminal points to the right.
        const e = diagram();
        const [a, b] = [e.bus('110'), e.bus('20')];
        const t = e.element('Transformer');
        const [right, left] = [e.wire(t, a), e.wire(t, b)];
        const ends = new Map([[right, { x: 245, y: 200 }], [left, { x: 155, y: 200 }]]);
        const turned = { cell: t, view: { graph: e.graph, getState: (c) => ({ absolutePoints: [ends.get(c), { x: 0, y: 0 }] }) }, width: 60, height: 90, getCenterX: () => 200, getCenterY: () => 200 };
        assert.deepStrictEqual(M.inksOfWindings(turned, '2v', { angle: 90, undo: '' }, ''), [levelColour(110), levelColour(20)]);
        assert.deepStrictEqual(M.inksOfWindings(turned, '2v', { angle: 270, undo: '' }, ''), [levelColour(20), levelColour(110)]);

        const svg = M.renderTransformerSymbolSvg('2v', ['HV', 'LV'], 'YNd', [0, 5], 0, upright, ['#aa0000', '#00bb00']);
        assert(!svg.includes('#000"'), 'every part has the colour of a winding');
        const circles = [...svg.matchAll(/<g fill="none" stroke="(#\w+)"[^>]*><circle cx="[-\d.]+" cy="([-\d.]+)"/g)].map((m) => [m[1], Number(m[2]) < 0 ? 'top' : 'bottom']);
        assert.deepStrictEqual(circles, [['#aa0000', 'top'], ['#00bb00', 'bottom']]);
        assert(/electrisim-tap-arrow" fill="none" stroke="#aa0000"/.test(svg), 'the tap changer has that of its winding');
        assert(/fill="#00bb00">LV</.test(svg));
        const one = M.renderTransformerSymbolSvg('2v', ['HV', 'LV'], 'YNd', [0, 5], 0, upright, ['#123123', '#123123']);
        assert.strictEqual(one.replace(/#123123/g, '#000'), M.renderTransformerSymbolSvg('2v', ['HV', 'LV'], 'YNd', [0, 5], 0, upright), 'one colour: the plain symbol in it');
    }
    console.log('diagram colours: ok');
    process.exit(0); // the painter would wait for the editor
})().catch((e) => {
    console.error(e);
    process.exit(1);
});
