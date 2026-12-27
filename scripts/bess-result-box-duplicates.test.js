/**
 * BESS Preliminary Design keeps one result box per bus.
 *
 * Updating the plant rewrites the attributes of every bus, which drops its placeholderId.
 * The next createBusResultPlaceholder then added a second ResultBus box over the first one,
 * and the duplicate clean-up skipped BESS plant cells. The painter writes the first box, so
 * the one drawn on top kept the values of the previous case.
 * Run: node scripts/bess-result-box-duplicates.test.js
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const { pathToFileURL } = require('url');

const SRC = path.join(__dirname, '../src/main/webapp/js/electrisim');
let failed = 0;
function assert(cond, msg) {
    if (!cond) {
        failed++;
        console.error('FAIL:', msg);
    }
}

// Browser and mxGraph stand-ins.
const log = console.log;
console.log = () => {};
const classList = { add() {}, remove() {}, toggle() {}, contains() { return false; } };
const element = () => ({
    style: {}, classList, dataset: {}, children: [],
    setAttribute() {}, appendChild() {}, addEventListener() {}, append() {},
    querySelector: () => null, querySelectorAll: () => [],
});
global.window = global;
global.addEventListener = () => {};
global.document = {
    readyState: 'complete', head: element(), body: element(), createElement: element,
    addEventListener() {}, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
};
const frames = [];
global.requestAnimationFrame = (fn) => frames.push(fn);
const runFrames = () => { while (frames.length) frames.shift()(); };
const realSetTimeout = global.setTimeout;
global.setTimeout = () => 0; // resultBoxes.js polls for mxGraph
global.mxPoint = function (x, y) { this.x = x; this.y = y; };
global.mxConstants = { STYLE_STROKECOLOR: 'strokeColor' };

function xmlElement() {
    const a = new Map();
    return {
        getAttribute: (k) => (a.has(k) ? a.get(k) : null),
        setAttribute: (k, v) => { a.set(k, String(v)); },
        removeAttribute: (k) => { a.delete(k); },
        attributes: { getNamedItem: (k) => (a.has(k) ? { nodeName: k, nodeValue: a.get(k) } : null) },
    };
}
global.mxUtils = {
    createXmlDocument: () => ({ createElement: xmlElement }),
    setStyle(style, key, value) {
        const parts = String(style || '').split(';').filter((p) => p && p.split('=')[0] !== key);
        if (value != null) parts.push(key + '=' + value);
        return parts.join(';');
    },
};

function geometry(x, y, width, height, relative) {
    return {
        x, y, width, height, relative: !!relative, offset: null, points: null,
        clone() { return Object.assign(geometry(), this); },
    };
}

function makeGraph() {
    const cells = {};
    let seq = 0;
    const detach = (c) => {
        const kids = c.parent && c.parent.children;
        if (kids && kids.includes(c)) kids.splice(kids.indexOf(c), 1);
        c.parent = null;
    };
    const forget = (c) => {
        delete cells[c.id];
        c.children.slice().forEach(forget);
        [c.source, c.target].forEach((t) => { if (t) t.edges = t.edges.filter((e) => e !== c); });
    };
    const model = {
        cells,
        beginUpdate() {}, endUpdate() {},
        getRoot: () => root,
        getCell: (id) => cells[id] || null,
        getParent: (c) => c.parent,
        getChildCount: (c) => (c ? c.children.length : 0),
        getChildAt: (c, i) => c.children[i],
        getStyle: (c) => (c ? c.style : null),
        setStyle(c, s) { c.style = s; },
        getValue: (c) => c.value,
        setValue(c, v) { c.value = v; },
        getGeometry: (c) => c.geometry,
        setGeometry(c, g) { c.geometry = g; },
        getEdges: (c) => c.edges,
        getDescendants(c) { return [c, ...c.children.flatMap((k) => model.getDescendants(k))]; },
        add(parent, c) { detach(c); c.parent = parent; parent.children.push(c); cells[c.id] = c; return c; },
        remove(c) { detach(c); forget(c); return c; },
        setTerminal(e, t, isSource) {
            const key = isSource ? 'source' : 'target';
            if (e[key]) e[key].edges = e[key].edges.filter((x) => x !== e);
            e[key] = t;
            t.edges.push(e);
        },
    };
    const make = (value, geo, style) => {
        const id = String(seq++);
        return {
            id, value, geometry: geo, style: style || '', children: [], edges: [],
            parent: null, source: null, target: null, edge: false, getId: () => id,
        };
    };
    const root = make('', null);
    cells[root.id] = root;
    const layer = model.add(root, make('', null));
    const graph = {
        model,
        getModel: () => model,
        getDefaultParent: () => layer,
        getCellGeometry: (c) => c.geometry,
        getEdges: (c) => c.edges,
        getEdgesBetween: (a, b) => a.edges.filter((e) =>
            (e.source === a && e.target === b) || (e.source === b && e.target === a)),
        insertVertex: (parent, id, value, x, y, w, h, style, relative) =>
            model.add(parent, make(value, geometry(x, y, w, h, relative), style)),
        insertEdge(parent, id, value, a, b, style) {
            const e = make(value, geometry(0, 0, 0, 0, true), style);
            e.edge = true;
            model.add(parent, e);
            model.setTerminal(e, a, true);
            model.setTerminal(e, b, false);
            return e;
        },
        removeCells(list) {
            list.forEach((c) => {
                if (!cells[c.id]) return;
                c.edges.slice().forEach((e) => model.remove(e));
                model.remove(c);
            });
        },
        setCellStyle(style, list) { list.forEach((c) => { c.style = style; }); },
    };
    return graph;
}

const isBox = (c) => /shapeELXXX=Result/.test(c.style);
const boxesOf = (bus) => bus.children.filter(isBox);
const plantBuses = (graph) => Object.values(graph.model.cells)
    .filter((c) => /shapeELXXX=(DC )?Bus(;|$)/.test(c.style));
/** What the study wrote; the label shows a few figures of it. */
const text = (c) => resultFigures.studyText(c.style, c.value);

/** The second box an older version left on the bus: same style, link and place, drawn on top. */
function addOldDuplicate(graph, bus, value) {
    const first = boxesOf(bus)[0];
    const g = first.geometry;
    const copy = graph.insertVertex(bus, null, value, g.x, g.y, g.width, g.height,
        first.style.replace(/;placeholderId=[^;]*/, ''), true);
    copy.geometry.offset = g.offset;
    bus.value.setAttribute('placeholderId', copy.id);
    return copy;
}

for (const file of ['resultFigures.js', 'resultLayout.js', 'resultBoxes.js']) {
    vm.runInThisContext(fs.readFileSync(path.join(SRC, 'results', file), 'utf8').replace(/^import .*/gm, ''), { filename: file });
}

/** Load the app modules as ESM from a copy (the package has no "type": "module"). */
async function loadModules(tmp) {
    const seen = new Set();
    const copy = (file) => {
        if (seen.has(file)) return;
        seen.add(file);
        const src = fs.readFileSync(file, 'utf8');
        const out = path.join(tmp, path.relative(SRC, file));
        fs.mkdirSync(path.dirname(out), { recursive: true });
        fs.writeFileSync(out, src);
        for (const m of src.matchAll(/\b(?:from|import)\s*['"](\.{1,2}\/[^'"?]+\.js)/g)) {
            copy(path.resolve(path.dirname(file), m[1]));
        }
    };
    fs.writeFileSync(path.join(tmp, 'package.json'), '{"type":"module"}');
    const entries = ['bessPlantBuilder.js', 'utils/bessPreliminarySldResults.js', 'utils/applyLoadFlowResults.js'];
    entries.forEach((f) => copy(path.join(SRC, f)));
    const mods = [];
    for (const f of entries) mods.push(await import(pathToFileURL(path.join(tmp, f)).href));
    return Object.assign({}, ...mods);
}

const params = (extra) => Object.assign({
    pocP_MW: 40, pocQ_Mvar: 13, powerFactor: 0.95, numUnits: 4, pcsPerTrafo: 2,
    hvVoltage_kV: 132, mvVoltage_kV: 33, lvVoltage_kV: 0.69,
}, extra);

(async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'el-bess-boxes-'));
    let app;
    try {
        app = await loadModules(tmp);
    } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
    }
    const build = (graph, extra) => { app.buildOrUpdateBessPlant(graph, params(extra)); runFrames(); };
    const poc = (graph) => app.findBessPlantElements(graph).pocBus;
    const envelope = (bus, p) => ({ busbars: [{ id: bus.id, name: 'POC_HV', vm_pu: 1, va_degree: 0, p_mw: p, q_mvar: 0 }] });
    const study = (name, p) => ({
        named_cases: [{
            name, converged: true, pass: true, p_poc_mw: p, q_poc_mvar: 0,
            voltage_profile: [{ name: 'POC_HV', vm_pu: 1, vn_kv: 132 }], elements: [],
        }],
    });

    // Rebuilds in each layout add no box to any bus, and keep the link to the one there.
    for (const [label, extra] of [
        ['two-winding skids', {}],
        ['HV cable', { hvCableEnabled: true }],
        ['three-winding skids', { stringTopology: 'three_winding', pcsPerWinding: 2 }],
        ['no HV/MV transformer', { hvTrafoEnabled: false }],
    ]) {
        const graph = makeGraph();
        build(graph, extra);
        const buses = plantBuses(graph);
        const before = buses.map((b) => boxesOf(b)[0]);
        assert(buses.length > 5, `${label}: the plant is built`);
        for (let i = 0; i < 3; i++) build(graph, extra);
        buses.forEach((b, i) => {
            const name = b.value.getAttribute('name');
            assert(boxesOf(b).length === 1, `${label}: ${name} has one result box after rebuilds (got ${boxesOf(b).length})`);
            assert(boxesOf(b)[0] === before[i], `${label}: ${name} keeps its own result box`);
            assert(b.value.getAttribute('placeholderId') === boxesOf(b)[0].id, `${label}: ${name} links to its result box`);
        });
    }

    // Generate, Run Study (rebuild + paint), then a click on the P/Q chart.
    {
        const graph = makeGraph();
        build(graph);
        build(graph);
        app.applyBessPreliminaryResultsToSld(graph, study('Unom_Export_Capacitive', 43.02));
        const bus = poc(graph);
        assert(/43\.02/.test(text(boxesOf(bus)[0])), 'the study writes the POC box');
        app.parkPlantResultBoxes(graph);
        app.applyLoadFlowResultsToGraph(graph, envelope(bus, 21.5));
        assert(boxesOf(bus).length === 1, 'one POC box after a chart click');
        assert(boxesOf(bus).every((b) => /21\.500/.test(text(b)) && !/43\.02/.test(text(b))), 'the chart click updates the visible POC box');
    }

    // Diagrams saved with a duplicate: every way in leaves one box, with the new values.
    const withDuplicate = () => {
        const graph = makeGraph();
        build(graph);
        const bus = poc(graph);
        boxesOf(bus)[0].value = 'POC_HV\nP[MW]: 43.02';
        addOldDuplicate(graph, bus, 'POC_HV\nCase: Unom_Export_Capacitive\nP[MW]: 43.02');
        return { graph, bus };
    };
    {
        const { graph, bus } = withDuplicate();
        app.parkPlantResultBoxes(graph);
        assert(boxesOf(bus).length === 1, 'opening the results removes an old duplicate');
        assert(bus.value.getAttribute('placeholderId') === boxesOf(bus)[0].id, 'the bus links to the box that stays');
    }
    {
        const { graph, bus } = withDuplicate();
        build(graph);
        assert(boxesOf(bus).length === 1, 'a rebuild removes an old duplicate');
    }
    {
        // Ordinary Load Flow: paints the first box, then repositionAllResultBoxes cleans up.
        const { graph, bus } = withDuplicate();
        app.applyLoadFlowResultsToGraph(graph, envelope(bus, 21.5));
        assert(boxesOf(bus).length === 1, 'a load flow removes an old duplicate');
        assert(/21\.500/.test(text(boxesOf(bus)[0])), 'the box just written is the one that stays');
    }
    {
        // Ids changed on import: a link to a cell that is gone still means this bus's box.
        const graph = makeGraph();
        build(graph);
        const bus = poc(graph);
        const box = boxesOf(bus)[0];
        box.style = box.style.replace(/connectedTo=[^;]+/, 'connectedTo=gone');
        build(graph);
        assert(boxesOf(bus).length === 1 && boxesOf(bus)[0] === box, 'a box with a dead link is reused');
        assert(box.style.includes('connectedTo=' + bus.id), 'and linked to its bus again');
    }

    global.setTimeout = realSetTimeout;
    console.log = log;
    if (failed) {
        console.error(failed + ' check(s) failed');
        process.exit(1);
    }
    console.log('✓ BESS plant buses keep one result box');
})().catch((err) => {
    console.error(err);
    process.exit(1);
});
