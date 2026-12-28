/**
 * Result cells on the diagram: which element they belong to, what they show and where they stand.
 * Run: node scripts/result-box-placement.test.js
 */
const fs = require('fs');
const vm = require('vm');
const path = require('path');

global.window = global;
global.document = { readyState: 'complete', addEventListener() {} };
global.mxPoint = function (x, y) { this.x = x; this.y = y; };
global.mxUtils = {
    setStyle(style, key, value) {
        const parts = String(style || '').split(';').filter((p) => p && p.split('=')[0] !== key);
        if (value != null) parts.push(key + '=' + value);
        return parts.join(';');
    }
};
global.setTimeout = function () { return 0; };
console.log = ((log) => function (...a) { if (!/^ELXXX/.test(a[0])) log(...a); })(console.log);

for (const file of ['resultFigures.js', 'resultLayout.js', 'resultBoxes.js']) {
    const code = fs.readFileSync(path.join(__dirname, '../src/main/webapp/js/electrisim/results', file), 'utf8');
    vm.runInThisContext(code.replace(/^import .*/gm, ''), { filename: file });
}

let failed = 0;
function assert(cond, msg) {
    if (!cond) {
        failed++;
        console.error('FAIL:', msg);
    }
}
function assertNear(a, b, msg, by = 1e-6) {
    assert(Math.abs(a - b) <= by, msg + ' (got ' + a + ', expected ' + b + ')');
}

function makeGeo(x, y, width, height, offset) {
    return {
        x, y, width, height, relative: false, offset: offset || null,
        clone() { return Object.assign(makeGeo(this.x, this.y, this.width, this.height, this.offset && new mxPoint(this.offset.x, this.offset.y)), { relative: this.relative }); }
    };
}

/** A diagram without a browser: cells, wires with their routes, and names as rectangles of their text. */
function makeGraph() {
    const cells = {};
    let seq = 1;
    const model = {
        cells,
        edits: 0,
        getCell(id) { return cells[String(id)] || null; },
        getStyle(c) { return (c && c.style) || ''; },
        setStyle(c, s) { this.edits++; c.style = s; },
        getParent(c) { return c ? c.parent : null; },
        getChildCount(c) { return c && c.children ? c.children.length : 0; },
        getChildAt(c, i) { return c.children[i]; },
        getRoot() { return cells.root; },
        getGeometry(c) { return c.geometry; },
        setGeometry(c, g) { this.edits++; c.geometry = g; },
        getValue(c) { return c.value; },
        setValue(c, v) { this.edits++; c.value = v; },
        beginUpdate() {},
        endUpdate() {},
        add(parent, child) { this.edits++; child.removeFromParent(); parent.insert(child); },
        remove(child) { this.edits++; child.removeFromParent(); }
    };
    function cell(opts) {
        const c = {
            id: String(seq++),
            style: opts.style || '',
            edge: !!opts.edge,
            vertex: !opts.edge,
            geometry: opts.geometry || null,
            children: [],
            parent: null,
            source: opts.source || null,
            target: opts.target || null,
            edges: [],
            value: opts.value != null ? opts.value : '',
            name: opts.name,
            setGeometry(g) { this.geometry = g; },
            setStyle(s) { this.style = s; },
            setValue(v) { this.value = v; },
            insert(child) { child.parent = this; this.children.push(child); },
            removeFromParent() {
                if (this.parent) this.parent.children.splice(this.parent.children.indexOf(this), 1);
                this.parent = null;
            }
        };
        cells[c.id] = c;
        return c;
    }
    const root = cells.root = cell({});
    const graph = {
        model,
        getModel() { return model; },
        getEdges(c) { return (c && c.edges) || []; },
        getLabel(c) { return c.name || ''; },
        insertVertex(parent, id, value, x, y, w, h, style, relative) {
            const c = cell({ style, value, geometry: Object.assign(makeGeo(x, y, w, h), { relative }) });
            model.add(parent, c);
            return c;
        },
        view: {
            scale: 1,
            translate: { x: 0, y: 0 },
            validate() {},
            clear() {},
            getState(c) {
                if (c && c.absolutePoints) return { absolutePoints: c.absolutePoints };
                return c && c.nameRect ? { text: { boundingBox: { x: c.nameRect.x, y: c.nameRect.y, width: c.nameRect.w, height: c.nameRect.h } } } : null;
            }
        }
    };
    function link(edge, a, b) {
        edge.source = a;
        edge.target = b;
        a.edges.push(edge);
        b.edges.push(edge);
        model.add(root, edge);
        return edge;
    }
    /** A result cell as a study or an older version left it: anywhere, with the raw text of the study. */
    function result(host, owner, value, style, geometry) {
        const c = cell({
            style: (style || 'shapeELXXX=Result') + (owner ? ';connectedTo=' + owner.id : ''),
            geometry: Object.assign(geometry || makeGeo(0, 0, 70, 64, new mxPoint(400, 500)), { relative: true }),
            value
        });
        model.add(host, c);
        return c;
    }
    return {
        model, cell, root, graph, link, result,
        vertex(style, x, y, w, h, more) { const c = cell(Object.assign({ style, geometry: makeGeo(x, y, w, h) }, more)); model.add(root, c); return c; },
        wire(a, b, points, style) { return link(Object.assign(cell({ edge: true, style: style || 'shapeELXXX=NotEditableLine', geometry: makeGeo(0, 0, 0, 0) }), { absolutePoints: points }), a, b); }
    };
}

const plain = (html) => String(html).replace(/<\/(?:tr|div)>/g, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').trim();
const overlaps = (a, b) => a.x < b.x + b.w - 0.01 && a.x + a.w > b.x + 0.01 && a.y < b.y + b.h - 0.01 && a.y + a.h > b.y + 0.01;

/** A result cell as the view draws it: relative children turn with their parent, around its centre. */
function drawn(G, box) {
    const p = box.parent;
    const g = box.geometry;
    if (p.edge) {
        const mid = pointAlongPolyline(p.absolutePoints, 0.5 + g.x / 2);
        return { x: mid.x + g.offset.x, y: mid.y + g.offset.y, w: g.width, h: g.height };
    }
    const rad = (parseFloat((/rotation=([-\d.]+)/.exec(p.style) || [])[1]) || 0) * Math.PI / 180;
    const cx = p.geometry.x + p.geometry.width / 2;
    const cy = p.geometry.y + p.geometry.height / 2;
    const dx = p.geometry.x + g.x * p.geometry.width + g.offset.x + g.width / 2 - cx;
    const dy = p.geometry.y + g.y * p.geometry.height + g.offset.y + g.height / 2 - cy;
    return {
        x: cx + dx * Math.cos(rad) - dy * Math.sin(rad) - g.width / 2,
        y: cy + dx * Math.sin(rad) + dy * Math.cos(rad) - g.height / 2,
        w: g.width, h: g.height
    };
}

/** Everything a result covers: other results, symbols, busbars, names, wires. */
function covered(G) {
    const boxes = [];
    const things = [];
    Object.entries(G.model.cells).forEach(([key, c]) => {
        if (key === 'root' || !c.parent) return;
        if (/shapeELXXX=Result/.test(c.style)) return boxes.push(c);
        if (c.nameRect) things.push(['name of ' + c.id, c.nameRect]);
        if (c.edge) c.absolutePoints.slice(1).forEach((b, i) => things.push(['wire ' + c.id, c.absolutePoints[i], b]));
        else if (/shapeELXXX/.test(c.style)) {
            const r = drawnRect(G.model, c);
            things.push([c.style.slice(0, 30), /Bus/.test(c.style) ? { x: r.x, y: r.y + r.h / 2 - 2, w: r.w, h: 4 } : r]);
        }
    });
    const out = [];
    boxes.forEach((b, i) => {
        const r = drawn(G, b);
        things.forEach(([what, t, end]) => {
            if (end ? resultLayout.lengthInside({ x1: t.x, y1: t.y, x2: end.x, y2: end.y }, r) > 0.01 : overlaps(r, t)) out.push(plain(b.value).split('\n')[0] + ' on ' + what);
        });
        boxes.slice(i + 1).forEach((o) => { if (overlaps(r, drawn(G, o))) out.push(plain(b.value).split('\n')[0] + ' on ' + plain(o.value).split('\n')[0]); });
    });
    return out;
}
const free = (G, what) => { const c = covered(G); assert(!c.length, what + ': results cover nothing (' + c.join(', ') + ')'); };

const BUS_TEXT = 'Bus\nU[pu]: 1.017\nU[kV]: 33.561\nU[deg]: -3.2\nP[MW]: 0.000\nQ[MVar]: 0.000';
const TRAFO_TEXT = 'Trafo\nP_HV[MW]: -14.9\nP_LV[MW]: 15.0\ni_HV[kA]: 0.2\ni_LV[kA]: 9.9\nloading[%]: 88.0';

// A wind turbine: generator, LV busbar, transformer, MV busbar. The results of old diagrams lie on the leads, far away.
{
    const G = makeGraph();
    const sgen = G.vertex('shapeELXXX=Static Generator', 100, 0, 58, 58);
    const lv = G.vertex('shape=line;shapeELXXX=Bus', 0, 140, 260, 12);
    const trafo = G.vertex('shapeELXXX=Transformer', 90, 180, 72, 108);
    const hv = G.vertex('shape=line;shapeELXXX=Bus', 0, 320, 260, 12);
    const lead = G.wire(sgen, lv, [{ x: 129, y: 58 }, { x: 129, y: 146 }]);
    const up = G.wire(trafo, lv, [{ x: 126, y: 180 }, { x: 126, y: 146 }]);
    const down = G.wire(trafo, hv, [{ x: 126, y: 288 }, { x: 126, y: 326 }]);
    const sgenBox = G.result(lead, sgen, 'Static Generator\nP[MW]: 7.5\nQ[MVar]: 1.0');
    const trafoBox = G.result(up, trafo, TRAFO_TEXT);
    const lvBox = G.result(lv, lv, BUS_TEXT, 'shapeELXXX=ResultBus');
    const hvBox = G.result(hv, hv, BUS_TEXT, 'shapeELXXX=ResultBus');
    const second = G.result(down, trafo, 'Click Simulate to generate results');

    repositionAllResultBoxes(G.graph);

    assert(sgenBox.parent === sgen, 'the result of a generator belongs to the symbol, not to its lead');
    assert(trafoBox.parent === trafo, 'the result of a transformer belongs to the symbol');
    assert(second.parent === null, 'a second cell for the same transformer is removed');
    assert(lvBox.parent === lv && hvBox.parent === hv, 'busbars keep their results');
    free(G, 'wind turbine');
    const s = drawn(G, sgenBox);
    assert(s.x >= 158 && s.x < 170, 'generator: its figures are right beside the symbol (x ' + s.x + ')');
    assertNear(s.y + s.h / 2, 29, 'generator: level with the symbol');
    assert(/align=left/.test(sgenBox.style), 'figures on the right of a symbol start at it');
    const t = drawn(G, trafoBox);
    assert(t.x >= 162 && t.x < 175, 'transformer: its figures are right beside the symbol');
    [[lvBox, lv], [hvBox, hv]].forEach(([box, bar]) => {
        const r = drawn(G, box);
        assert(Math.min(Math.abs(r.y - bar.geometry.y - 6), Math.abs(r.y + r.h - bar.geometry.y - 6)) < 8, 'busbar: its figures are right at the bar');
    });
    assert(plain(lvBox.value) === '33.56 kV\n1.017 p.u.\n\u22123.2\u00b0', 'busbar: voltage, per unit and angle (got ' + JSON.stringify(plain(lvBox.value)) + ')');

    const places = () => [sgenBox, trafoBox, lvBox, hvBox].map((b) => JSON.stringify(drawn(G, b))).join();
    const first = places();
    repositionAllResultBoxes(G.graph);
    assert(places() === first, 'the same results again: the same places');
}

// Transformer results that older versions left on a lead, on the LV busbar or with a wrong link go to the transformer.
{
    const cases = [
        ['on the lead', (G, c) => G.result(c.lead, c.trafo, TRAFO_TEXT)],
        ['on the LV busbar', (G, c) => G.result(c.lv, c.lv, TRAFO_TEXT, 'shapeELXXX=Result;elxxxUserPos=1')],
        ['as a summary of an older version', (G, c) => G.result(c.lv, c.lv, 'Trafo\nHV -14.9 / LV 15.0\nQ -5.2\n88%  [+]')],
        ['under the symbol', (G, c) => G.result(c.trafo, c.trafo, TRAFO_TEXT, 'shapeELXXX=Result;elxxxUserPos=1', makeGeo(0.5, 1, 72, 72, new mxPoint(-36, 4)))]
    ];
    ['', ';rotation=90', ';rotation=180', ';rotation=270'].forEach((turned) => cases.forEach(([where, make]) => {
        const G = makeGraph();
        const c = {
            hv: G.vertex('shapeELXXX=Bus', 0, 0, 260, 12),
            trafo: G.vertex('shapeELXXX=Transformer' + turned, 94, 40, 72, 108),
            lv: G.vertex('shapeELXXX=Bus', 0, 176, 260, 12)
        };
        G.wire(c.trafo, c.hv, [{ x: 130, y: 40 }, { x: 130, y: 6 }]);
        c.lead = G.wire(c.trafo, c.lv, [{ x: 130, y: 148 }, { x: 130, y: 182 }]);
        const box = make(G, c);
        const busBox = G.result(c.lv, c.lv, BUS_TEXT, 'shapeELXXX=ResultBus');
        repositionAllResultBoxes(G.graph);
        const what = 'transformer result ' + where + (turned && ', symbol turned' + turned.replace(/\D+/, ' ') + '\u00b0');
        assert(box.parent === c.trafo && connectedOwnerId(box.style) === c.trafo.id, what + ': belongs to the transformer');
        assert(busBox.parent === c.lv, what + ': the busbar keeps its own');
        const sym = drawnRect(G.model, c.trafo);
        const r = drawn(G, box);
        assert(!overlaps(r, sym) && (r.x >= sym.x + sym.w || r.x + r.w <= sym.x), what + ': stands beside the windings as drawn');
        free(G, what);
    }));
}

// Without any link between them, the nearest transformer is the one.
{
    const G = makeGraph();
    const far = G.vertex('shapeELXXX=Transformer', 600, 30, 72, 108);
    const trafo = G.vertex('shapeELXXX=Transformer', 100, 30, 72, 108);
    const lv = G.vertex('shapeELXXX=Bus', 0, 150, 260, 12);
    const box = G.result(lv, lv, 'HV -14.9 / LV\n15.0\nQ -5.2\n88%  [+]', '', makeGeo(0.45, 0, 70, 64, new mxPoint(-20, -60)));
    repositionAllResultBoxes(G.graph);
    assert(box.parent === trafo && far.children.length === 0, 'a transformer result on a busbar goes to the nearest transformer');
}

// Transformers of the map editor had `shapeELXXX=Transformerrotation=180` (missing `;`).
{
    const G = makeGraph();
    const trafo = G.vertex('shape=image;shapeELXXX=Transformerrotation=180;', 100, 30, 72, 108);
    const lv = G.vertex('shapeELXXX=Bus', 0, 170, 260, 12);
    G.wire(trafo, lv, [{ x: 136, y: 138 }, { x: 136, y: 176 }]);
    const box = G.result(lv, lv, TRAFO_TEXT);
    repositionAllResultBoxes(G.graph);
    assert(/shapeELXXX=Transformer;rotation=180/.test(trafo.style), 'a malformed transformer style is repaired');
    assert(box.parent === trafo, 'and the transformer gets its result');
}

// The margins inside the cells of symbols do not count: a load is an arrow in the middle of its cell.
{
    const G = makeGraph();
    const bus = G.vertex('shapeELXXX=Bus', 0, 0, 260, 12);
    const load = G.vertex('shape=image;image=images/electrical/sym-load.svg;shapeELXXX=Load', 100, 60, 90, 64);
    const lead = G.wire(load, bus, [{ x: 145, y: 60 }, { x: 145, y: 6 }]);
    const box = G.result(lead, load, 'Load\nP[MW]: 2.0\nQ[MVar]: 0.5');
    repositionAllResultBoxes(G.graph);
    const r = drawn(G, box);
    assert(r.x > 145 && r.x < 165, 'figures stand at the drawn arrow, not at the edge of its cell (x ' + r.x + ')');
    free(G, 'load');
}

// Dragged by the user: stays. A position saved by an older version does not count as dragged.
{
    const G = makeGraph();
    const gen = G.vertex('shapeELXXX=Static Generator', 40, 40, 58, 58);
    const other = G.vertex('shapeELXXX=Static Generator', 240, 40, 58, 58);
    const box = G.result(gen, gen, 'G1\nP[MW]: 15.0', '', makeGeo(0, 0.2, 60, 50, new mxPoint(-80, -10)));
    const saved = G.result(other, other, 'G2\nP[MW]: 15.0', 'shapeELXXX=Result;elxxxUserPos=1', makeGeo(0, 0.2, 60, 50, new mxPoint(-80, -10)));
    box.style += ';elxxxHandPos=1';
    repositionAllResultBoxes(G.graph);
    assert(box.geometry.x === 0 && box.geometry.offset.x === -80 && box.geometry.offset.y === -10, 'a result dragged by hand stays');
    assert(drawn(G, saved).x >= 298, 'a result of an older version gets its place anew');
}

// Results dragged by hand are marked in the diagram, so they also stay after the file has been opened again; a drag takes
// them and not the busbar under them.
{
    const G = makeGraph();
    const bus = G.vertex('shapeELXXX=Bus', 0, 0, 200, 12);
    const box = G.result(bus, bus, 'B1\nU[pu]: 1.0');
    let moves = 0;
    const had = [global.mxGraph, global.mxGraphHandler];
    global.mxGraph = function () {};
    mxGraph.prototype.cellsMoved = function () { moves++; };
    installResultBoxMoveMemory();
    installResultBoxMoveMemory();
    const { cellsMoved } = mxGraph.prototype;
    G.graph._elxxxPlacingResults = true;
    cellsMoved.call(G.graph, [box, bus]);
    assert(!resultBoxUserMoved(G.graph, box), 'a move by a study is not a move by hand');
    G.graph._elxxxPlacingResults = false;
    cellsMoved.call(G.graph, [box, bus]);
    assert(moves === 2 && resultBoxUserMoved(G.graph, box), 'a drag marks the results');
    assert(!/HandPos/.test(bus.style), 'and nothing else');
    global.mxGraphHandler = function () {};
    mxGraphHandler.prototype.isPropagateSelectionCell = function () { return true; };
    installResultBoxGrab();
    const handler = Object.assign(new mxGraphHandler(), { graph: G.graph });
    assert(handler.isPropagateSelectionCell(box, true) === false, 'a drag takes the results themselves');
    assert(handler.isPropagateSelectionCell(bus, true) === true, 'other parts of a group as before');
    [global.mxGraph, global.mxGraphHandler] = had;
}

// A line: at the middle of its longest run. Its lookup must not return the result of a busbar.
{
    const G = makeGraph();
    const a = G.vertex('shapeELXXX=Bus', 0, 0, 260, 12);
    const b = G.vertex('shapeELXXX=Bus', 400, 200, 260, 12);
    const line = G.wire(a, b, [{ x: 130, y: 6 }, { x: 130, y: -80 }, { x: 530, y: -80 }, { x: 530, y: 206 }], 'shapeELXXX=Line');
    line.value = { getAttribute: (k) => (k === 'name' ? 'L1' : null) };
    a.name = 'A';
    b.name = 'B';
    const busBox = G.result(a, a, BUS_TEXT, 'shapeELXXX=ResultBus');
    const lineBox = G.result(line, line, 'L1\nP_from[MW]: -8.9\nQ_from[MVar]: -3.1\nLoading[%]: 12.0');
    assert(findResultPlaceholder(G.graph, line) === lineBox, 'looking for the result of the line returns that of the line');
    repositionAllResultBoxes(G.graph);
    assert(lineBox.parent === line && busBox.parent === a, 'line and busbar keep their results');
    const r = drawn(G, lineBox);
    assertNear(r.x + r.w / 2, 330, 'the figures of a line stand at the middle of its longest run', 1);
    assert(r.y + r.h <= -80 && r.y + r.h > -90, 'and right above it');
    assert(plain(lineBox.value) === 'L1\n\u2190 8.9 MW\n3.1 Mvar\n12.0 %', 'with its name and the direction of the power (got ' + JSON.stringify(plain(lineBox.value)) + ')');
    line.name = 'L1';
    repositionAllResultBoxes(G.graph);
    assert(!/L1/.test(plain(lineBox.value)), 'a line that shows its name does not need it twice');
}

// The arrow: from the sign of the power, or from the sending end that the study names; down a vertical line.
{
    const arrow = (text, turn) => {
        const G = makeGraph();
        const named = (n) => ({ getAttribute: (k) => (k === 'name' ? n : null) });
        const a = G.vertex('shapeELXXX=Bus', 0, 0, 260, 12, { value: named('Bus A'), name: 'Bus A' });
        const b = G.vertex('shapeELXXX=Bus', 0, 300, 260, 12, { value: named('Bus B'), name: 'Bus B' });
        const line = turn ? G.wire(b, a, [{ x: 130, y: 306 }, { x: 130, y: 6 }], 'shapeELXXX=Line') : G.wire(a, b, [{ x: 130, y: 6 }, { x: 130, y: 306 }], 'shapeELXXX=Line');
        const box = G.result(line, line, text);
        repositionAllResultBoxes(G.graph);
        return (/[\u2190-\u2193]/.exec(plain(box.value)) || [''])[0];
    };
    assert(arrow('L\nP_from[MW]: 8.9') === '\u2193' && arrow('L\nP_from[MW]: -8.9') === '\u2191', 'the sign gives the direction');
    assert(arrow('L\nP_from[MW]: 8.9', true) === '\u2191', 'a line drawn upwards');
    assert(arrow('L\nP flow: Bus A \u2192 Bus B  (8.9 MW)') === '\u2193' && arrow('L\nP flow: Bus B \u2192 Bus A  (8.9 MW)') === '\u2191', 'the sending end gives the direction');
    assert(arrow('L\nP flow: Bus A \u2192 Bus B  (8.9 MW)', true) === '\u2193', 'whichever way the line was drawn');
    assert(arrow('L\nP_from[MW]: 0.000') === '', 'no power, no arrow');
}

// A branch between DC busbars is not tagged as a line but has its result on the branch, too.
{
    const G = makeGraph();
    const a = G.vertex('shapeELXXX=DC Bus', 0, 0, 80, 12);
    const b = G.vertex('shapeELXXX=DC Bus', 0, 220, 80, 12);
    const dc = G.wire(a, b, [{ x: 40, y: 6 }, { x: 40, y: 226 }], 'shapeELXXX=DC Line');
    const box = G.result(dc, dc, 'DC Line\nP_from[MW]: 1.0');
    repositionAllResultBoxes(G.graph);
    assert(box.parent === dc, 'the result of a DC line stays on the branch');
    const r = drawn(G, box);
    assertNear(r.y + r.h / 2, 116, 'at its middle', 1);
    assert(r.x >= 40 && r.x < 50, 'right beside it');
}

// Turbines whose leads take a detour across the diagram: each has its result beside its symbol.
{
    const G = makeGraph();
    const busA = G.vertex('shapeELXXX=Bus', 0, 0, 400, 12);
    const busB = G.vertex('shapeELXXX=Bus', 700, 0, 200, 12);
    const cable = G.wire(busA, busB, [{ x: 200, y: 6 }, { x: 200, y: -200 }, { x: 900, y: -200 }, { x: 900, y: 6 }], 'shapeELXXX=Line');
    const lineBox = G.result(cable, cable, 'Line\nP_from[MW]: 24.0');
    const turbines = [0, 1, 2].map((i) => {
        const x = 40 + i * 140;
        const sgen = G.vertex('shapeELXXX=Static Generator', x, 160, 58, 58);
        const lead = G.wire(sgen, busA, [{ x: x + 29, y: 160 }, { x: x + 29, y: -180 }, { x: 880, y: -180 }, { x: 880, y: 12 }]);
        return { sgen, box: G.result(lead, sgen, 'Static Generator\nP[MW]: ' + (7 + i) + '.0') };
    });
    repositionAllResultBoxes(G.graph);
    turbines.forEach(({ sgen, box }, i) => {
        assert(box.parent === sgen, 'turbine ' + i + ' keeps its own result');
        const r = drawn(G, box);
        assert(r.x >= sgen.geometry.x + 58 && r.x < sgen.geometry.x + 70, 'turbine ' + i + ': beside the symbol');
    });
    const onCable = findAllResultPlaceholdersForComponent(G.graph, cable);
    assert(onCable.length === 1 && onCable[0].placeholder === lineBox, 'the cable does not claim the results of the turbines');
}

// One study after the other, and diagrams with leftovers.
{
    const G = makeGraph();
    const bus = G.vertex('shapeELXXX=Bus', 0, 100, 200, 12);
    const box = G.result(bus, bus, BUS_TEXT, 'shapeELXXX=ResultBus');
    repositionAllResultBoxes(G.graph);
    assert(/1\.017 p\.u\./.test(plain(box.value)), 'a load flow shows voltages');
    box.value = 'Bus 1\n                ikss[kA]: 7.777\n                ip[kA]: 2.000\n                ith[kA]: 1.100';
    repositionAllResultBoxes(G.graph);
    assert(/7\.78 kA/.test(plain(box.value)) && !/p\.u\./.test(plain(box.value)), 'a short circuit after it shows currents');
    assert(/ikss/.test(resultTextOf(G.model, box)), 'its complete text is kept');
    box.value = 'Bus 1\nFault not applied';
    repositionAllResultBoxes(G.graph);
    assert(plain(box.value) === 'Fault not applied', 'a busbar without a fault says so');

    // A cell of an old template next to the one the study has just written.
    const old = G.result(bus, null, 'Bus 1\nU[pu]: 0.500', 'shapeELXXX=Result;fontSize=6;align=ALIGN_LEFT');
    const fresh = insertResultBox(G.graph, bus, 'Bus 1\nU[pu]: 1.000');
    repositionAllResultBoxes(G.graph);
    assert(old.parent === null && box.parent === null && fresh.parent === bus, 'the results of the latest study stay, others go');

    // Two results from two studies, both drawn: the later one stays.
    const later = G.result(bus, bus, 'Bus 1\nikss[kA]: 7.777', RESULT_BOX_STYLE);
    repositionAllResultBoxes(G.graph);
    assert(fresh.parent === null && later.parent === bus, 'of two results the later one stays');
}
{
    const G = makeGraph();
    const layer = G.cell({});
    G.model.add(G.root, layer);
    const bus = G.cell({ style: 'shapeELXXX=Bus', geometry: makeGeo(0, 100, 200, 12) });
    G.model.add(layer, bus);
    const stray = G.result(layer, null, 'Line 1\nP_from[MW]: 1.0', 'shapeELXXX=Result;fontSize=6;strokeColor=white');
    const box = G.result(bus, bus, BUS_TEXT, 'shapeELXXX=ResultBus');
    repositionAllResultBoxes(G.graph);
    assert(stray.parent === null && box.parent === bus, 'a result that belongs to nothing is removed');
}

// A generator with its busbar on the right has its figures on the other side.
{
    const G = makeGraph();
    const gen = G.vertex('shapeELXXX=Generator', 100, 0, 48, 48);
    const bus = G.vertex('shapeELXXX=Bus', 260, 10, 200, 12);
    const lead = G.wire(gen, bus, [{ x: 148, y: 24 }, { x: 200, y: 24 }, { x: 200, y: 16 }, { x: 260, y: 16 }]);
    const box = G.result(lead, gen, 'Generator\nP[MW]: 10.0\nQ[MVar]: 2.0');
    repositionAllResultBoxes(G.graph);
    const r = drawn(G, box);
    assert(r.x + r.w <= 100 && r.x + r.w > 90, 'the figures stand on the side without a wire');
    assert(/align=right/.test(box.style), 'and end at the symbol');
}

// The end of a feeder, narrow: busbars with names, loads, a cable. Nothing covers anything, also around a dragged result.
{
    const build = () => {
        const G = makeGraph();
        const bus = (y, name) => Object.assign(G.vertex('shape=line;shapeELXXX=Bus', 100, y, 200, 12, { name }), { nameRect: { x: 100, y: y - 12, w: 74, h: 14 } });
        const up = bus(-160, 'SS A1-2');
        const ss3 = bus(40, 'SS A1-3');
        const ss4 = bus(240, 'SS A1-4');
        const load = (x, y) => G.vertex('image=images/electrical/sym-load.svg;shapeELXXX=Load', x, y, 44, 56, { name: 'Load' });
        const load3 = load(228, 92);
        const load4 = load(118, 292);
        const line = (a, b, x) => G.wire(a, b, [{ x, y: a.geometry.y + 6 }, { x, y: b.geometry.y + 6 }], 'shapeELXXX=Line');
        const feed = line(up, ss3, 200);
        const cable = line(ss3, ss4, 230);
        const lead3 = G.wire(load3, ss3, [{ x: 250, y: 92 }, { x: 250, y: 46 }]);
        const lead4 = G.wire(load4, ss4, [{ x: 140, y: 292 }, { x: 140, y: 246 }]);
        const lineText = (n) => n + '\nP_from[MW]: 2.0\nQ_from[MVar]: 1.2\nLoading[%]: 13.0';
        return {
            G,
            boxes: {
                up: G.result(up, up, BUS_TEXT), feed: G.result(feed, feed, lineText('Line A1-3')), ss3: G.result(ss3, ss3, BUS_TEXT),
                load3: G.result(lead3, load3, 'L3\nP[MW]: 1.0\nQ[MVar]: 0.6'), ss4: G.result(ss4, ss4, BUS_TEXT),
                cable: G.result(cable, cable, lineText('Line A1-4')), load4: G.result(lead4, load4, 'L4\nP[MW]: 1.0\nQ[MVar]: 0.6')
            }
        };
    };
    const F = build();
    repositionAllResultBoxes(F.G.graph);
    free(F.G, 'feeder');
    // One of them is dragged onto the busbar name's side, into the way of the others.
    const D = build();
    const moved = D.boxes.cable;
    moved.geometry = Object.assign(makeGeo(0, 0, 60, 44, new mxPoint(-60, 70)), { relative: true });
    moved.style += ';elxxxHandPos=1';
    repositionAllResultBoxes(D.G.graph);
    assert(moved.geometry.offset.x === -60 && moved.geometry.offset.y === 70, 'the dragged result stays');
    const at = drawn(D.G, moved);
    ['up', 'feed', 'ss3', 'load3', 'ss4', 'load4'].forEach((n) => assert(!overlaps(drawn(D.G, D.boxes[n]), at), n + ' makes way for the dragged result'));

    // loadFlow.js puts transformer results beside their symbols once more: they return to the place found for them.
    const box = F.boxes.load3;
    const place = JSON.stringify(drawn(F.G, box));
    box.geometry = Object.assign(makeGeo(1, 0.5, 74, 72, new mxPoint(10, -36)), { relative: true });
    window.placeResultBoxBesideVertex(F.G.graph, box, box.parent, 'right');
    assert(JSON.stringify(drawn(F.G, box)) === place, 'the pass of loadFlow.js keeps the places');

    // Opened in place: the complete text, clear of its element; closed again: the figures at their old place.
    const cable = F.boxes.cable;
    const closed = JSON.stringify(drawn(F.G, cable));
    toggleResultBox(F.G.graph, cable);
    assert(/elxxxOpen=1/.test(cable.style) && /Loading/.test(plain(cable.value)) && /strokeColor=#94a3b8/.test(cable.style), 'a double-click opens the complete text on a card');
    toggleResultBox(F.G.graph, cable);
    assert(/elxxxOpen=1/.test(cable.style), 'the second report of the same double-click does not close it');
    lastToggled.at = 0;
    toggleResultBox(F.G.graph, cable);
    assert(!/elxxxOpen/.test(cable.style) && JSON.stringify(drawn(F.G, cable)) === closed, 'the next one closes it');
}

// New cells are empty, copies too; the element knows its cell.
{
    const G = makeGraph();
    const attrs = () => { const a = {}; return { getAttribute: (k) => (k in a ? a[k] : null), setAttribute: (k, v) => { a[k] = String(v); }, removeAttribute: (k) => { delete a[k]; } }; };
    const bus = G.vertex('shapeELXXX=Bus', 0, 0, 200, 12, { value: attrs() });
    createBusResultPlaceholder(G.graph, bus);
    createBusResultPlaceholder(G.graph, bus);
    assert(bus.children.length === 1, 'a busbar has one result cell');
    const box = bus.children[0];
    assert(bus.value.getAttribute('placeholderId') === box.id && connectedOwnerId(box.style) === bus.id && /placeholderId=/.test(box.style), 'busbar and cell know each other');
    assert(resultTextOf(G.model, box) === '', 'a new cell is empty');
    box.value = BUS_TEXT;
    repositionAllResultBoxes(G.graph);
    const copy = G.vertex('shapeELXXX=Bus', 300, 0, 200, 12, { value: attrs() });
    copy.value.setAttribute('placeholderId', box.id);
    const copied = G.cell({ style: box.style, value: box.value, geometry: box.geometry.clone() });
    G.model.add(copy, copied);
    processClonedCellsForPlaceholders(G.graph, [copy]);
    assert(resultTextOf(G.model, copied) === '' && resultTextOf(G.model, box) !== '', 'a copied busbar has no results of its own yet');
    assert(copy.value.getAttribute('placeholderId') === copied.id && connectedOwnerId(copied.style) === copy.id, 'and its cell belongs to it');
}

// A diagram saved by an older version: its results get their places when it is shown, without an edit.
{
    const G = makeGraph();
    const gen = G.vertex('shapeELXXX=Static Generator', 40, 40, 58, 58);
    const full = 'G1\nP[MW]: 15.0\nQ[MVar]: 2.0';
    const box = G.result(gen, gen, 'G1\nP 15.0\nQ 2.0\n<span class="elxxx-result-toggle">[+]</span>', 'shapeELXXX=Result;shape=rounded;dashed=1;fillColor=#F8F9FA;elxxxFull=' + resultFigures.encode(full), makeGeo(0.5, 1, 74, 74, new mxPoint(-10, 60)));
    const empty = G.result(gen, gen, 'Click Simulate to generate results', 'shapeELXXX=Result;shape=rounded;dashed=1');
    empty.removeFromParent();
    G.root.insert(empty);
    G.model.edits = 0;
    assert(placeSavedResults(G.graph) === true, 'an old result is found');
    assert(G.model.edits === 0, 'placing it is not an edit of the diagram');
    assert(plain(box.value) === '15.0 MW\n2.0 Mvar' && !/dashed/.test(box.style), 'it looks as of today');
    const r = drawn(G, box);
    assert(r.x >= 98 && r.x < 110, 'and stands beside its symbol');
    assert(placeSavedResults(G.graph) === false, 'nothing is left to do the next time');
}

if (failed) {
    console.error(failed + ' assertion(s) failed');
    process.exit(1);
}
console.log('result box placement: ok');
