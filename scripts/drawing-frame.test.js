/**
 * Drawing frame with title block and legend (js/electrisim/utils/drawingFrame.js, diagramLegend in diagramColours.js).
 * Run: node scripts/drawing-frame.test.js
 */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');

const SRC = path.join(__dirname, '../src/main/webapp/js/electrisim/utils');
global.mxEvent = { EXECUTE: 'execute', CHANGE: 'change' };
global.localStorage = { getItem: () => null, setItem() {} };
global.mxUtils = { createXmlDocument: () => ({ createElement: () => { const a = {}; return { attributes: a, setAttribute: (k, v) => { a[k] = v; }, getAttribute: (k) => a[k] }; } }) };

/** A page: cells with places, seen at zoom 2 and shifted by 100. */
function page() {
    const cells = {};
    let n = 0;
    const layer = { id: 'layer', children: [], style: '' };
    const model = {
        cells,
        addListener: () => {},
        beginUpdate() {},
        endUpdate() {},
        add(parent, cell, index) {
            if (cell.parent) cell.parent.children.splice(cell.parent.children.indexOf(cell), 1);
            cell.parent = parent;
            parent.children.splice(index === undefined ? parent.children.length : index, 0, cell);
        }
    };
    class Graph {
        constructor() { this.model = model; this.container = null; this.view = { scale: 2, translate: { x: 100, y: 100 }, getState: (c) => c.state || null }; }
        getDefaultParent() { return layer; }
        insertVertex(parent, id, value, x, y, w, h, style) {
            const cell = { id: String(++n), vertex: true, value, style, geometry: { x, y, width: w, height: h }, children: [] };
            const at = parent.geometry ? { x: x + parent.geometry.x, y: y + parent.geometry.y } : { x, y };
            cell.state = { x: (at.x + 100) * 2, y: (at.y + 100) * 2, width: w * 2, height: h * 2 };
            cells[cell.id] = cell;
            model.add(parent, cell);
            return cell;
        }
        getLabel(cell) { return 'label of ' + cell.id; }
        getStylesheet() { return { getDefaultEdgeStyle: () => ({}) }; }
    }
    return { graph: new Graph(), Graph, model, layer };
}

(async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'el-frame-'));
    let M;
    try {
        fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}');
        ['drawingFrame.js', 'diagramColours.js', 'voltageLevels.js', 'studyColours.js', 'supply.js', 'connectionRules.js'].forEach((f) => fs.copyFileSync(path.join(SRC, f), path.join(dir, f)));
        M = await import(pathToFileURL(path.join(dir, 'drawingFrame.js')).href);
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
    const right = (g) => g.x + g.width;
    const bottom = (g) => g.y + g.height;
    const bus = (graph, kv, x, y, more = '') => graph.insertVertex(graph.getDefaultParent(), null, { getAttribute: (k) => (k === 'vn_kv' ? kv : null) }, x, y, 1000, 12, 'shapeELXXX=Bus;' + more);

    // ----- around what is on the page, with the names, at any zoom
    const { graph, Graph, layer } = page();
    assert.strictEqual(M.contentBounds(graph), null, 'nothing on the page');
    const hv = bus(graph, '110', 0, 0);
    bus(graph, '20', 0, 500);
    hv.state.text = { boundingBox: { x: 200, y: 160, width: 100, height: 30 } };
    assert.deepStrictEqual(M.contentBounds(graph), { x: 0, y: -20, w: 1000, h: 532 });

    const parts = M.addFrame(graph, { title: 'Plant <A>', date: '2026-12-26' });
    const [frame, block, legend] = parts.map((c) => c.geometry);
    assert.deepStrictEqual(M.framesOf(graph), parts, 'frame, title block and legend are its parts on the layer');
    assert(frame.x < 0 && frame.y < -20 && right(frame) > 1000 && bottom(frame) > 512, 'the frame is around the network');
    assert.strictEqual(layer.children[0], parts[0], 'and behind it');
    assert(/fillColor=none/.test(parts[0].style) && /pointerEvents=0/.test(parts[0].style), 'its inside lets the mouse through');
    assert(right(block) === right(frame) && bottom(block) === bottom(frame), 'the title block stands in the corner');
    assert(block.y >= 512 && legend.y >= 512, 'below the network');
    assert(legend.x > frame.x && right(legend) < block.x && bottom(legend) <= bottom(frame), 'the legend stands in the other corner');
    assert.deepStrictEqual(M.contentBounds(graph), { x: 0, y: -20, w: 1000, h: 532 }, 'a frame does not count as content');

    // ----- title block: the fields fill it without gaps; captions cannot be edited away
    const fields = parts[1].children;
    const area = fields.reduce((sum, c) => sum + c.geometry.width * c.geometry.height, 0);
    assert.strictEqual(area, block.width * block.height);
    assert(fields.every((c) => right(c.geometry) <= block.width && bottom(c.geometry) <= block.height));
    const captions = fields.flatMap((c) => c.children);
    assert.deepStrictEqual(captions.map((c) => c.value), ['Title', 'Drawing no.', 'Drawn by', 'Approved by', 'Project', 'Date', 'Sheet']);
    assert(captions.every((c) => /editable=0/.test(c.style) && /pointerEvents=0/.test(c.style)));
    const text = fields.map((c) => (typeof c.value === 'string' ? c.value : c.value.getAttribute('label')));
    assert(text[1].includes('Plant &lt;A&gt;'), 'the title is text, not markup');
    assert(text.includes('2026-12-26'));
    const sheet = fields.find((c) => typeof c.value !== 'string');
    assert(sheet.value.getAttribute('label') === '%pagenumber% / %pagecount%' && sheet.value.getAttribute('placeholders') === '1', 'the sheet number follows the pages');

    // ----- a small network: the frame is as wide as title block and legend need
    {
        const small = page();
        small.graph.insertVertex(small.layer, null, '', 0, 0, 50, 50, 'shapeELXXX=Load;');
        const [f, b, l] = M.addFrame(small.graph, { title: 'x', date: '' }).map((c) => c.geometry);
        assert(right(l) <= b.x && l.x >= f.x && b.x >= f.x, 'title block and legend stand side by side');
        assert(Math.abs(f.x + f.width / 2 - 25) < 1e-9, 'the network is in the middle');
    }

    // ----- the legend says what the colours mean now
    M.installLegend(Graph);
    M.installLegend(Graph);
    const rows = (html) => html.replace(/<br>/g, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&#\d+;/g, '').split('\n').map((r) => r.trim());
    assert.deepStrictEqual(rows(graph.getLabel(parts[2])), ['Voltage levels', '110 kV', '20 kV']);
    assert.strictEqual(graph.getLabel(hv), 'label of ' + hv.id, 'other labels are left alone');
    const legendOf = (...styles) => {
        const p = page();
        M.installLegend(p.Graph);
        styles.forEach((style, i) => bus(p.graph, '110', 0, i * 100, style));
        return rows(p.graph.getLabel({ style: 'electrisimFrame=legend' }));
    };
    assert.deepStrictEqual(legendOf('strokeColor=green', 'strokeColor=red').slice(0, 4), ['Load flow', '0.95 to 1.05 p.u., loading up to 80 %', '0.90 to 1.10 p.u., loading up to 100 %', 'beyond: over the limit']);
    assert.deepStrictEqual(legendOf('strokeColor=#5295f2;elStudyColour=1').slice(0, 3), ['Short-circuit current Ik\u2033', 'up to 2.5 kA', '2.5 to 6.3 kA']);
    assert.deepStrictEqual(legendOf(), [''], 'no network, no legend');
    console.log('drawing frame: ok');
})().catch((e) => {
    console.error(e);
    process.exit(1);
});
