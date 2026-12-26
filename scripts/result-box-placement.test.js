/**
 * Placement rules for on-diagram load-flow result boxes.
 * Run: node scripts/result-box-placement.test.js
 */
const fs = require('fs');
const vm = require('vm');
const path = require('path');

global.window = global;
global.document = { readyState: 'complete', addEventListener() {} };
global.mxPoint = function (x, y) { this.x = x; this.y = y; };
global.setTimeout = function () { return 0; };

vm.runInThisContext(
    fs.readFileSync(path.join(__dirname, '../src/main/webapp/js/electrisim/results/resultBoxes.js'), 'utf8'),
    { filename: 'resultBoxes.js' }
);

let failed = 0;
function assert(cond, msg) {
    if (!cond) {
        failed++;
        console.error('FAIL:', msg);
    }
}
function assertNear(a, b, msg) {
    assert(Math.abs(a - b) < 1e-6, msg + ' (got ' + a + ', expected ' + b + ')');
}

function makeGeo(x, y, w, h) {
    const g = { x: x, y: y, width: w, height: h, relative: false, offset: null };
    g.clone = function () {
        const n = {
            x: this.x, y: this.y, width: this.width, height: this.height,
            relative: this.relative,
            offset: this.offset ? new mxPoint(this.offset.x, this.offset.y) : null
        };
        n.clone = g.clone;
        return n;
    };
    return g;
}

function makeGraph() {
    const cells = {};
    let seq = 1;
    const model = {
        getCell(id) { return cells[String(id)] || null; },
        getStyle(c) { return (c && c.style) || ''; },
        getParent(c) { return c ? c.parent : null; },
        getChildCount(c) { return c && c.children ? c.children.length : 0; },
        getChildAt(c, i) { return c.children[i]; },
        getRoot() { return cells.root; },
        getGeometry(c) { return c.geometry; },
        setGeometry(c, g) { c.geometry = g; },
        getValue(c) { return c.value; },
        beginUpdate() {},
        endUpdate() {},
        add(parent, child) {
            if (child.parent && child.parent.children) {
                const i = child.parent.children.indexOf(child);
                if (i >= 0) child.parent.children.splice(i, 1);
            }
            child.parent = parent;
            parent.children = parent.children || [];
            parent.children.push(child);
        },
        remove(child) {
            if (child.parent && child.parent.children) {
                const i = child.parent.children.indexOf(child);
                if (i >= 0) child.parent.children.splice(i, 1);
            }
            child.parent = null;
        }
    };
    function cell(opts) {
        const c = {
            id: String(seq++),
            style: opts.style || '',
            edge: !!opts.edge,
            geometry: opts.geometry || null,
            children: [],
            parent: null,
            source: opts.source || null,
            target: opts.target || null,
            edges: [],
            value: opts.value != null ? opts.value : ''
        };
        cells[c.id] = c;
        return c;
    }
    const root = cell({});
    cells.root = root;
    const graph = {
        getModel() { return model; },
        getEdges(c) { return (c && c.edges) || []; },
        view: {
            scale: 1,
            translate: { x: 0, y: 0 },
            validate() {},
            getState(edge) {
                if (!edge || !edge.absolutePoints) return null;
                return { absolutePoints: edge.absolutePoints };
            }
        }
    };
    function link(edge, a, b) {
        edge.source = a;
        edge.target = b;
        a.edges.push(edge);
        b.edges.push(edge);
        model.add(root, edge);
    }
    function addVertex(c) { model.add(root, c); return c; }
    return { model, cell, root, graph, link, addVertex };
}

function boxAbs(parent, box) {
    const g = box.geometry;
    const p = parent.geometry;
    return {
        x: p.x + g.x * p.width + g.offset.x,
        y: p.y + g.y * p.height + g.offset.y,
        w: g.width,
        h: g.height
    };
}
function overlaps(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

// Pure rules
assert(busQuietSideFromCounts(2, 0) === 'below', 'equipment above the bus → box below the bar');
assert(busQuietSideFromCounts(0, 3) === 'above', 'equipment below the bus → box above the bar');
assert(busQuietSideFromCounts(1, 1) === 'left', 'equipment both sides → box left of the bar');
assert(busQuietSideFromCounts(0, 0) === 'below', 'isolated bus → box below the bar');
assert(componentBoxSideFromBusy('right') === 'left', 'lead to the right → box on the left');
assert(componentBoxSideFromBusy('left') === 'right', 'lead to the left → box on the right');
assert(componentBoxSideFromBusy('below') === 'right', 'vertical lead → box on the right of the symbol');
assert(componentBoxSideFromBusy('above') === 'right', 'vertical lead upward → box on the right of the symbol');

const horiz = lineAnchorFromPoints([{ x: 0, y: 0 }, { x: 0, y: 40 }, { x: 240, y: 40 }, { x: 240, y: 80 }]);
assertNear(horiz.geoX, 0, 'longest horizontal segment midpoint is the edge centre');
assert(horiz.vertical === false, 'overhead cable is treated as horizontal');
const vert = lineAnchorFromPoints([{ x: 0, y: 0 }, { x: 0, y: 300 }, { x: 20, y: 300 }]);
assert(vert.vertical === true, 'riser is treated as vertical');
assertNear(vert.geoX, 0, 'default line anchor is the middle of the route');
const nearStart = lineAnchorFromPoints([{ x: 0, y: 0 }, { x: 0, y: 300 }, { x: 400, y: 300 }], 48);
assert(nearStart.vertical === true, 'a box 48px from the bus stays on the first riser');
assert(nearStart.geoX < -0.7, 'that box stays next to the bus, not on the long corridor');
const vOff = lineBoxAnchor(true, 70, 80);
assert(vOff.ox > 0, 'vertical line box starts to the right of the conductor');
assertNear(vOff.oy, -40, 'vertical line box is centered on the conductor');
const hOff = lineBoxAnchor(false, 70, 80);
assertNear(hOff.ox, -35, 'horizontal line box is centered on the conductor');
assert(hOff.oy <= -80, 'horizontal line box sits fully above the conductor');

// Offshore turbine compound: static gen and trafo beside the symbols, buses on the quiet side.
{
    const G = makeGraph();
    const sgen = G.addVertex(G.cell({
        style: 'shapeELXXX=Static Generator',
        geometry: makeGeo(100, 0, 58, 58)
    }));
    const lv = G.addVertex(G.cell({
        style: 'shape=line;shapeELXXX=Bus',
        geometry: makeGeo(0, 140, 260, 12)
    }));
    const trafo = G.addVertex(G.cell({
        style: 'shapeELXXX=Transformer',
        geometry: makeGeo(90, 180, 72, 108)
    }));
    const hv = G.addVertex(G.cell({
        style: 'shape=line;shapeELXXX=Bus',
        geometry: makeGeo(0, 320, 260, 12)
    }));
    const e1 = G.cell({ edge: true, style: 'shapeELXXX=NotEditableLine', geometry: makeGeo(0, 0, 0, 0) });
    const e2 = G.cell({ edge: true, style: 'shapeELXXX=NotEditableLine', geometry: makeGeo(0, 0, 0, 0) });
    const e3 = G.cell({ edge: true, style: 'shapeELXXX=NotEditableLine', geometry: makeGeo(0, 0, 0, 0) });
    G.link(e1, sgen, lv);
    G.link(e2, trafo, lv);
    G.link(e3, trafo, hv);

    function strayBox(owner, text) {
        const b = G.cell({
            style: 'shapeELXXX=Result;connectedTo=' + owner.id,
            geometry: makeGeo(-0.3, 0, owner === sgen || owner === trafo ? 68 : 80, owner === trafo ? 64 : 40),
            value: text
        });
        b.geometry.offset = new mxPoint(400, 500);
        const host = owner === lv || owner === hv ? owner : (owner === sgen ? e1 : e2);
        G.model.add(host, b);
        return b;
    }
    const sgenBox = strayBox(sgen, 'Static Generator\nP[MW]: 7.5');
    const trafoBox = strayBox(trafo, 'Trafo\nP_HV[MW]: -7.4');
    const lvBox = strayBox(lv, 'Bus\nU[pu]: 1.17');
    const hvBox = strayBox(hv, 'Bus\nU[pu]: 1.10');
    // duplicate empty trafo box that the old edge rule would have left in the void
    const extra = G.cell({
        style: 'shapeELXXX=Result;connectedTo=' + trafo.id,
        geometry: makeGeo(0, 0, 68, 64),
        value: 'Click Simulate to generate results'
    });
    extra.geometry.offset = new mxPoint(0, 800);
    G.model.add(e3, extra);

    repositionAllResultBoxes(G.graph);

    assert(G.model.getParent(sgenBox) === sgen, 'static generator box is parented to the symbol');
    assert(G.model.getParent(trafoBox) === trafo, 'transformer box is parented to the symbol');
    assert(extra.parent == null, 'a second box for the same transformer is removed');
    assert(G.model.getParent(trafoBox) === trafo, 'the transformer result that was just written is kept');

    const sAbs = boxAbs(sgen, sgenBox);
    const sSym = { x: 100, y: 0, w: 58, h: 58 };
    assert(!overlaps(sAbs, sSym), 'static generator box does not cover the symbol');
    assert(sAbs.x >= sSym.x + sSym.w, 'static generator box is to the right of the symbol');
    assertNear(sAbs.y + sAbs.h / 2, sSym.y + sSym.h / 2, 'static generator box is vertically centered on the symbol');

    const tAbs = boxAbs(trafo, trafoBox);
    const tSym = { x: 90, y: 180, w: 72, h: 108 };
    assert(!overlaps(tAbs, tSym), 'transformer box does not cover the symbol');
    assert(tAbs.x >= tSym.x + tSym.w, 'transformer box is to the right of the symbol');

    const lvAbs = boxAbs(lv, lvBox);
    assert(lvAbs.y + lvAbs.h <= lv.geometry.y, 'LV bus box sits fully above the bar');
    const hvAbs = boxAbs(hv, hvBox);
    const trafoMid = trafo.geometry.x + trafo.geometry.width / 2;
    assert(hvAbs.y >= hv.geometry.y + hv.geometry.height, 'HV bus box (equipment above) is below the bar');
    assert(Math.abs(hvAbs.x - trafoMid) < 40, 'HV bus box starts beside the transformer');
    assert(hvAbs.w < 120 && hvAbs.h > hvAbs.w * 0.7, 'HV bus box is square rather than a flat strip');
}

// A transformer result left on the lead is moved beside the windings, not onto the bus.
{
    const G = makeGraph();
    const hv = G.addVertex(G.cell({ style: 'shapeELXXX=Bus', geometry: makeGeo(0, 0, 260, 12) }));
    const trafo = G.addVertex(G.cell({ style: 'shapeELXXX=Transformer', geometry: makeGeo(90, 40, 72, 108) }));
    const lv = G.addVertex(G.cell({ style: 'shapeELXXX=Bus', geometry: makeGeo(0, 160, 260, 12) }));
    const lead = G.cell({ edge: true, style: 'shapeELXXX=Line', geometry: makeGeo(0, 0, 0, 0) });
    lead.absolutePoints = [
        { x: 126, y: 148 },
        { x: 126, y: 166 }
    ];
    G.link(lead, trafo, lv);
    const box = G.cell({
        style: 'shapeELXXX=Result;connectedTo=' + trafo.id,
        geometry: makeGeo(0, 0, 70, 64),
        value: 'Trafo\nP_HV[MW]: -14.9\nP_LV[MW]: 15.0\nQ[MVar]: -5.2\nloading[%]: 88'
    });
    box.geometry.offset = new mxPoint(-35, -32);
    G.model.add(lead, box);
    repositionAllResultBoxes(G.graph);
    assert(G.model.getParent(box) === trafo, 'transformer box leaves the lead');
    const abs = boxAbs(trafo, box);
    const sym = { x: 90, y: 40, w: 72, h: 108 };
    assert(abs.x >= sym.x + sym.w, 'transformer box sits to the right of the windings');
    assert(!overlaps(abs, sym), 'transformer box does not cover the windings');
    const bus = { x: 0, y: 160, w: 260, h: 12 };
    assert(!overlaps(abs, bus), 'transformer box does not sit on the LV bus');
}

// Transformer numbers written onto the LV bus card are moved beside the windings.
{
    const G = makeGraph();
    const hv = G.addVertex(G.cell({ style: 'shapeELXXX=Bus', geometry: makeGeo(0, 0, 260, 12) }));
    const trafo = G.addVertex(G.cell({ style: 'shapeELXXX=Transformer', geometry: makeGeo(94, 28, 72, 108) }));
    const lv = G.addVertex(G.cell({ style: 'shapeELXXX=Bus', geometry: makeGeo(0, 150, 260, 12) }));
    const up = G.cell({ edge: true, style: 'shapeELXXX=NotEditableLine', geometry: makeGeo(0, 0, 0, 0) });
    const down = G.cell({ edge: true, style: 'shapeELXXX=NotEditableLine', geometry: makeGeo(0, 0, 0, 0) });
    G.link(up, trafo, hv);
    G.link(down, trafo, lv);
    const trafoBox = G.cell({
        style: 'shapeELXXX=Result;connectedTo=' + lv.id + ';elxxxUserPos=1',
        geometry: makeGeo(0.5, 0, 72, 72),
        value: 'Trafo\nHV -14.9 / LV 15.0\nQ -5.2\n88%  [+]'
    });
    trafoBox.geometry.offset = new mxPoint(-30, -70);
    G.model.add(lv, trafoBox);
    const busBox = G.cell({
        style: 'shapeELXXX=ResultBus;connectedTo=' + lv.id,
        geometry: makeGeo(0.5, 0, 72, 72),
        value: 'Bus\n1.090 pu\n0.8 kV\nP -15.0\nQ -6.5  [+]'
    });
    busBox.geometry.offset = new mxPoint(-20, -68);
    G.model.add(lv, busBox);
    repositionAllResultBoxes(G.graph);
    assert(G.model.getParent(trafoBox) === trafo, 'transformer card leaves the LV bus');
    assert(G.model.getParent(busBox) === lv, 'LV bus card stays on the bus');
    const abs = boxAbs(trafo, trafoBox);
    const sym = { x: 94, y: 28, w: 72, h: 108 };
    assert(abs.x >= sym.x + sym.w, 'transformer card is beside the windings');
    assert(!overlaps(abs, sym), 'transformer card does not cover the windings');
}

// A saved drag flag must not keep the transformer card underneath the windings.
{
    const G = makeGraph();
    const trafo = G.addVertex(G.cell({ style: 'shapeELXXX=Transformer', geometry: makeGeo(90, 40, 72, 108) }));
    const lv = G.addVertex(G.cell({ style: 'shapeELXXX=Bus', geometry: makeGeo(0, 160, 260, 12) }));
    const lead = G.cell({ edge: true, style: 'shapeELXXX=NotEditableLine', geometry: makeGeo(0, 0, 0, 0) });
    G.link(lead, trafo, lv);
    const box = G.cell({
        style: 'shapeELXXX=Result;connectedTo=' + trafo.id + ';elxxxUserPos=1',
        geometry: makeGeo(0.5, 1, 72, 72),
        value: 'Trafo\nP_HV[MW]: -14.9\nP_LV[MW]: 15.0\nloading[%]: 88'
    });
    box.geometry.offset = new mxPoint(-36, 4);
    box.geometry.relative = true;
    G.model.add(trafo, box);
    repositionAllResultBoxes(G.graph);
    assert(G.model.getParent(box) === trafo, 'transformer card stays on the transformer');
    const abs = boxAbs(trafo, box);
    assert(abs.x >= trafo.geometry.x + trafo.geometry.width, 'a card left under the transformer moves beside it');
    assert(!overlaps(abs, { x: 90, y: 40, w: 72, h: 108 }), 'that card does not cover the windings');
}

// Transformer text on a bus is moved beside the nearest transformer even without a linked lead.
{
    const G = makeGraph();
    const trafo = G.addVertex(G.cell({ style: 'shapeELXXX=Transformer', geometry: makeGeo(100, 30, 72, 108) }));
    const lv = G.addVertex(G.cell({ style: 'shapeELXXX=Bus', geometry: makeGeo(0, 150, 260, 12) }));
    const box = G.cell({
        style: 'shapeELXXX=Result;connectedTo=' + lv.id + ';elxxxUserPos=1',
        geometry: makeGeo(0.45, 0, 70, 64),
        value: 'HV -14.9 / LV\n15.0\nQ -5.2\n88%  [+]'
    });
    box.geometry.relative = true;
    box.geometry.offset = new mxPoint(-20, -60);
    G.model.add(lv, box);
    repositionAllResultBoxes(G.graph);
    assert(G.model.getParent(box) === trafo, 'unlinked transformer card leaves the bus');
    const abs = boxAbs(trafo, box);
    assert(abs.x >= 172, 'unlinked transformer card is to the right of the windings');
}

// Map-generated turbine transformers had `shapeELXXX=Transformerrotation=180` (missing `;`).
{
    const G = makeGraph();
    const trafo = G.addVertex(G.cell({ style: 'shape=image;shapeELXXX=Transformerrotation=180;', geometry: makeGeo(100, 30, 72, 108) }));
    const lv = G.addVertex(G.cell({ style: 'shapeELXXX=Bus', geometry: makeGeo(0, 150, 260, 12) }));
    const lead = G.cell({ edge: true, style: 'shapeELXXX=NotEditableLine', geometry: makeGeo(0, 0, 0, 0) });
    G.link(lead, trafo, lv);
    const box = G.cell({
        style: 'shapeELXXX=Result;connectedTo=' + lv.id,
        geometry: makeGeo(0.45, 0, 70, 64),
        value: 'HV -14.9 / LV\n15.0\nQ -5.2\n88%  [+]'
    });
    box.geometry.relative = true;
    box.geometry.offset = new mxPoint(-20, -60);
    G.model.add(lv, box);
    repositionAllResultBoxes(G.graph);
    assert(/shapeELXXX=Transformer;rotation=180/.test(trafo.style), 'malformed rotated transformer style is repaired');
    assert(G.model.getParent(box) === trafo, 'card leaves the bus for the rotated transformer');
    assert(drawnAbs(trafo, box).x >= 172, 'card sits right of the rotated transformer');
}

// draw.io turns relative children around the parent centre with the parent's rotation.
function drawnAbs(parent, box) {
    const r = boxAbs(parent, box);
    const m = String(parent.style || '').match(/(?:^|;)rotation=([-\d.]+)/);
    const rad = (m ? parseFloat(m[1]) : 0) * Math.PI / 180;
    const p = parent.geometry;
    const cx = p.x + p.width / 2;
    const cy = p.y + p.height / 2;
    const dx = r.x + r.w / 2 - cx;
    const dy = r.y + r.h / 2 - cy;
    return {
        x: cx + dx * Math.cos(rad) - dy * Math.sin(rad) - r.w / 2,
        y: cy + dx * Math.sin(rad) + dy * Math.cos(rad) - r.h / 2,
        w: r.w,
        h: r.h
    };
}

// A transformer drawn at 90/180/270 degrees still gets its card on the right as seen on screen.
[90, 180, 270].forEach(function (deg) {
    const G = makeGraph();
    const trafo = G.addVertex(G.cell({ style: 'shapeELXXX=Transformer;rotation=' + deg, geometry: makeGeo(100, 30, 72, 108) }));
    const hv = G.addVertex(G.cell({ style: 'shapeELXXX=Bus', geometry: makeGeo(0, 0, 260, 12) }));
    const lv = G.addVertex(G.cell({ style: 'shapeELXXX=Bus', geometry: makeGeo(0, 160, 260, 12) }));
    G.link(G.cell({ edge: true, style: 'shapeELXXX=NotEditableLine', geometry: makeGeo(0, 0, 0, 0) }), trafo, hv);
    G.link(G.cell({ edge: true, style: 'shapeELXXX=NotEditableLine', geometry: makeGeo(0, 0, 0, 0) }), trafo, lv);
    const box = G.cell({
        style: 'shapeELXXX=Result;connectedTo=' + trafo.id,
        geometry: makeGeo(1, 0.5, 70, 64),
        value: 'HV -14.9 / LV\n15.0\nQ -5.2\n88%  [+]'
    });
    box.geometry.relative = true;
    box.geometry.offset = new mxPoint(10, -32);
    G.model.add(trafo, box);
    repositionAllResultBoxes(G.graph);
    const abs = drawnAbs(trafo, box);
    const sym = absoluteResultRect(trafo, trafo);
    assert(abs.x >= sym.x + sym.w, deg + '° transformer card is drawn right of the symbol');
    assert(Math.abs((abs.y + abs.h / 2) - (sym.y + sym.h / 2)) < 2, deg + '° transformer card is level with the symbol');
    const rect = absoluteResultRect(trafo, box);
    assert(Math.abs(rect.x - abs.x) < 0.5 && Math.abs(rect.y - abs.y) < 0.5, deg + '° drawn position matches the placement maths');
});

// Positions saved in an older diagram are not treated as a manual drag.
{
    const G = makeGraph();
    const trafo = G.addVertex(G.cell({ style: 'shapeELXXX=Transformer', geometry: makeGeo(80, 20, 72, 108) }));
    const box = G.cell({
        style: 'shapeELXXX=Result;connectedTo=' + trafo.id + ';elxxxUserPos=1',
        geometry: makeGeo(0.5, 1, 68, 68),
        value: 'Trafo\nP_HV[MW]: -14.9\nP_LV[MW]: 15'
    });
    box.geometry.relative = true;
    box.geometry.offset = new mxPoint(-30, 6);
    G.model.add(trafo, box);
    repositionAllResultBoxes(G.graph);
    const abs = boxAbs(trafo, box);
    assert(abs.x >= trafo.geometry.x + trafo.geometry.width, 'a saved old position is replaced on the next load flow');
}

// A drag made in this session is kept on the next load flow.
{
    const G = makeGraph();
    const gen = G.addVertex(G.cell({ style: 'shapeELXXX=Static Generator', geometry: makeGeo(40, 40, 58, 58) }));
    const box = G.cell({
        style: 'shapeELXXX=Result;connectedTo=' + gen.id,
        geometry: makeGeo(0, 0.2, 60, 50),
        value: 'Static Generator\nP[MW]: 15'
    });
    box.geometry.relative = true;
    box.geometry.offset = new mxPoint(-80, -10);
    G.model.add(gen, box);
    box.style += ';elxxxHandPos=1';
    repositionAllResultBoxes(G.graph);
    assertNear(box.geometry.x, 0, 'a box moved by hand keeps its anchor');
    assertNear(box.geometry.offset.x, -80, 'a box moved by hand keeps its offset');
}

// Line box sits at the middle of the route and clears the conductor. A bus lookup must not steal it.
{
    const G = makeGraph();
    const a = G.addVertex(G.cell({ style: 'shapeELXXX=Bus', geometry: makeGeo(0, 0, 260, 12) }));
    const b = G.addVertex(G.cell({ style: 'shapeELXXX=Bus', geometry: makeGeo(400, 200, 260, 12) }));
    const line = G.cell({
        edge: true,
        style: 'shapeELXXX=Line',
        geometry: makeGeo(0, 0, 0, 0)
    });
    line.absolutePoints = [
        { x: 130, y: 6 }, { x: 130, y: -80 }, { x: 530, y: -80 }, { x: 530, y: 206 }
    ];
    G.link(line, a, b);
    const busBox = G.cell({
        style: 'shapeELXXX=ResultBus;connectedTo=' + a.id,
        geometry: makeGeo(0, 1, 80, 76),
        value: 'Bus\nU[pu]: 1'
    });
    busBox.geometry.offset = new mxPoint(0, 0);
    G.model.add(a, busBox);
    const lineBox = G.cell({
        style: 'shapeELXXX=Result;connectedTo=' + line.id,
        geometry: makeGeo(0.5, 0, 70, 80),
        value: 'Line\nP_from[MW]: 1'
    });
    lineBox.geometry.offset = new mxPoint(300, 400);
    G.model.add(line, lineBox);

    const found = findResultPlaceholder(G.graph, line);
    assert(found === lineBox, 'line lookup returns the line box, not the bus box');

    repositionAllResultBoxes(G.graph);
    const expectedLine = lineAnchorFromPoints(line.absolutePoints);
    assert(G.model.getParent(lineBox) === line, 'line box stays on the line');
    assert(expectedLine.vertical === false, 'the middle of this route is the horizontal run');
    assertNear(lineBox.geometry.x, 0, 'line box sits at the middle of the line');
    assertNear(lineBox.geometry.offset.x, -lineBox.geometry.width / 2, 'horizontal line box is centered on the conductor');
    assert(lineBox.geometry.offset.y < -lineBox.geometry.height, 'horizontal line box sits fully above the conductor');
    assert(busBox.value.indexOf('Bus') === 0, 'bus result text is not overwritten by the line');
}

// BESS hand-tuned boxes are left where the plant builder put them.
{
    const G = makeGraph();
    const poc = G.addVertex(G.cell({
        style: 'shapeELXXX=Bus',
        geometry: makeGeo(0, 0, 200, 12),
        value: { getAttribute(name) { return name === 'bessPlantRole' ? 'poc' : null; } }
    }));
    const box = G.cell({
        style: 'shapeELXXX=ResultBus;connectedTo=' + poc.id,
        geometry: makeGeo(1, 0.5, 80, 70),
        value: 'Bus'
    });
    box.geometry.offset = new mxPoint(18, -40);
    G.model.add(poc, box);
    repositionAllResultBoxes(G.graph);
    assertNear(box.geometry.x, 1, 'BESS bus box x is unchanged');
    assertNear(box.geometry.offset.x, 18, 'BESS bus box offset is unchanged');
}

// A bus-to-bus edge that is not tagged as a pandapower Line (DC line) still sits on the branch.
{
    const G = makeGraph();
    const a = G.addVertex(G.cell({ style: 'shapeELXXX=DC Bus', geometry: makeGeo(0, 0, 80, 12) }));
    const b = G.addVertex(G.cell({ style: 'shapeELXXX=DC Bus', geometry: makeGeo(0, 220, 80, 12) }));
    const dc = G.cell({ edge: true, style: 'shapeELXXX=DC Line', geometry: makeGeo(0, 0, 0, 0) });
    dc.absolutePoints = [{ x: 40, y: 6 }, { x: 40, y: 226 }];
    G.link(dc, a, b);
    const box = G.cell({
        style: 'shapeELXXX=Result;connectedTo=' + dc.id,
        geometry: makeGeo(-0.3, 0, 70, 50),
        value: 'DC Line\nP_from[MW]: 1'
    });
    box.geometry.offset = new mxPoint(250, 400);
    G.model.add(dc, box);
    repositionAllResultBoxes(G.graph);
    assert(G.model.getParent(box) === dc, 'DC line box stays on the branch');
    assertNear(box.geometry.x, 0, 'vertical line box sits at the middle of the line');
    assertNear(box.geometry.offset.y, -box.geometry.height / 2, 'vertical line box is centered on the conductor');
    assert(box.geometry.offset.x < -8, 'vertical line box is beside the conductor');
    assert(box.geometry.offset.x > -120, 'vertical line box is not pushed into empty space');
}

// Every turbine keeps its own box beside the symbol, even when the lead detours across the diagram.
{
    const G = makeGraph();
    const cable = G.cell({ edge: true, style: 'shapeELXXX=Line', geometry: makeGeo(0, 0, 0, 0) });
    const busA = G.addVertex(G.cell({ style: 'shapeELXXX=Bus', geometry: makeGeo(0, 0, 400, 12) }));
    const busB = G.addVertex(G.cell({ style: 'shapeELXXX=Bus', geometry: makeGeo(700, 0, 200, 12) }));
    cable.absolutePoints = [{ x: 200, y: 6 }, { x: 200, y: -200 }, { x: 900, y: -200 }, { x: 900, y: 6 }];
    G.link(cable, busA, busB);
    const lineBox = G.cell({
        style: 'shapeELXXX=Result;connectedTo=' + cable.id,
        geometry: makeGeo(0, 0, 70, 40),
        value: 'Line'
    });
    G.model.add(cable, lineBox);
    const sgens = [];
    for (let i = 0; i < 3; i++) {
        const sgen = G.addVertex(G.cell({
            style: 'shapeELXXX=Static Generator',
            geometry: makeGeo(40 + i * 140, 160, 58, 58)
        }));
        const edge = G.cell({ edge: true, style: 'shapeELXXX=NotEditableLine', geometry: makeGeo(0, 0, 0, 0) });
        edge.absolutePoints = [
            { x: sgen.geometry.x + 29, y: 160 },
            { x: sgen.geometry.x + 29, y: -180 },
            { x: 880, y: -180 },
            { x: 880, y: 12 }
        ];
        G.link(edge, sgen, busA);
        const box = G.cell({
            style: 'shapeELXXX=Result;connectedTo=' + sgen.id,
            geometry: makeGeo(-0.3, 0, 60, 40),
            value: 'Static Generator\nP[MW]: ' + (7 + i)
        });
        box.geometry.offset = new mxPoint(400, -300);
        G.model.add(edge, box);
        sgens.push({ sgen: sgen, box: box });
    }
    repositionAllResultBoxes(G.graph);
    sgens.forEach(function (item, i) {
        assert(G.model.getParent(item.box) === item.sgen, 'turbine ' + i + ' keeps its own result box');
        const abs = boxAbs(item.sgen, item.box);
        assert(abs.x >= item.sgen.geometry.x + item.sgen.geometry.width, 'turbine ' + i + ' box is beside the symbol');
    });
    const onCable = findAllResultPlaceholdersForComponent(G.graph, cable);
    assert(onCable.length === 1 && onCable[0].placeholder === lineBox, 'the cable does not claim the turbine boxes');
}

// Study switches, old templates and duplicate boxes (short circuit after load flow).
function makeWritableGraph() {
    const G = makeGraph();
    G.model.setValue = function (c, v) { c.value = v; };
    G.model.setStyle = function (c, s) { c.style = s; };
    return G;
}
function plainText(v) { return String(v || '').replace(/<[^>]+>/g, ' '); }
// Minimal mxUtils.setStyle so stored keys (elxxxFull) can be overwritten like in the app.
const hadMxUtils = typeof global.mxUtils !== 'undefined';
if (!hadMxUtils) {
    global.mxUtils = {
        setStyle(style, key, value) {
            const parts = String(style || '').split(';').filter((p) => p && p.split('=')[0] !== key);
            if (value != null) parts.push(key + '=' + value);
            return parts.join(';');
        }
    };
}
{
    const G = makeWritableGraph();
    const bus = G.addVertex(G.cell({ style: 'shapeELXXX=Bus', geometry: makeGeo(0, 100, 200, 12) }));
    const box = G.cell({ style: 'shapeELXXX=ResultBus;fillColor=#F8F9FA;connectedTo=' + bus.id, geometry: makeGeo(0, 1, 80, 70) });
    G.model.add(bus, box);
    box.value = 'Bus 1\nU[pu]: 1.010\nU[degree]: -3.0\nP[MW]: 0.000\nQ[MVar]: 0.000';
    repositionAllResultBoxes(G.graph);
    assert(/1\.010 pu/.test(plainText(box.value)), 'load flow summary is drawn on the bus');
    box.value = 'Bus 1\n                ikss[kA]: 7.777\n                ip[kA]: 2.000\n                ith[kA]: 1.100';
    repositionAllResultBoxes(G.graph);
    assert(/7\.777/.test(plainText(box.value)) && !/ pu/.test(plainText(box.value)), 'short circuit after load flow shows the short-circuit values');
    assert(/ikss/.test(readStoredFullResult(G.model, box)), 'short-circuit text replaces the stored load flow text');
    box.value = 'Bus 1\nFault not applied';
    repositionAllResultBoxes(G.graph);
    assert(/Fault not applied/.test(plainText(box.value)), 'a bus left out of a User Selection fault says so');
}
{
    // Old templates carry borderless fontSize=6 labels: give them the dashed result box look.
    const G = makeWritableGraph();
    const bus = G.addVertex(G.cell({ style: 'shapeELXXX=Bus', geometry: makeGeo(0, 100, 200, 12) }));
    const box = G.cell({ style: 'shapeELXXX=Result;fontSize=6;align=ALIGN_LEFT;', geometry: makeGeo(0, 2.7, 0, 0), value: 'Bus 1\nU[pu]: 1.0' });
    G.model.add(bus, box);
    repositionAllResultBoxes(G.graph);
    assert(/fillColor=#F8F9FA/.test(box.style) && /dashed=1/.test(box.style), 'an old borderless result label gets the dashed box style');
    assert(/shapeELXXX=Result;/.test(box.style) && !/fontSize=6/.test(box.style), 'the old label keeps its result tag and drops the tiny font');
}
{
    // An old-template label straight on a layer belongs to no element and is dropped.
    const G = makeWritableGraph();
    const layer = G.cell({});
    G.model.add(G.root, layer);
    const bus = G.cell({ style: 'shapeELXXX=Bus', geometry: makeGeo(0, 100, 200, 12) });
    G.model.add(layer, bus);
    const stray = G.cell({ style: 'shapeELXXX=Result;fontSize=6;strokeColor=white;', geometry: makeGeo(0, 0, 0, 0), value: 'Line 1\nP_from[MW]: 1.0' });
    G.model.add(layer, stray);
    const busBox = G.cell({ style: 'shapeELXXX=ResultBus;fillColor=#F8F9FA;connectedTo=' + bus.id, geometry: makeGeo(0, 1, 80, 70), value: 'Bus 1\nU[pu]: 1.0' });
    G.model.add(bus, busBox);
    repositionAllResultBoxes(G.graph);
    assert(stray.parent === null, 'a result label on a layer is removed');
    assert(busBox.parent === bus, 'the bus keeps its own result box');
}
{
    // Two boxes on one bus: the one the latest study wrote stays.
    const G = makeWritableGraph();
    const bus = G.addVertex(G.cell({ style: 'shapeELXXX=Bus', geometry: makeGeo(0, 100, 200, 12) }));
    const oldBox = G.cell({ style: 'shapeELXXX=ResultBus;fillColor=#F8F9FA;connectedTo=' + bus.id, geometry: makeGeo(0, 1, 80, 70) });
    G.model.add(bus, oldBox);
    oldBox.value = 'Bus 1\nU[pu]: 1.010\nP[MW]: 0.000\nQ[MVar]: 0.000';
    repositionAllResultBoxes(G.graph);
    const newBox = G.cell({ style: 'shapeELXXX=Result;fillColor=#F8F9FA;connectedTo=' + bus.id, geometry: makeGeo(0, 1, 80, 70) });
    G.model.add(bus, newBox);
    newBox.value = 'Bus 1\nikss[kA]: 7.777\nip[kA]: 2.000\nith[kA]: 1.100';
    repositionAllResultBoxes(G.graph);
    assert(oldBox.parent === null && newBox.parent === bus, 'the older duplicate box is removed, the new result stays');
}
if (!hadMxUtils) delete global.mxUtils;

// A generator whose lead goes to a bus on the right keeps the box on the outer side.
{
    const G = makeGraph();
    const gen = G.addVertex(G.cell({ style: 'shapeELXXX=Generator', geometry: makeGeo(0, 0, 48, 48) }));
    const bus = G.addVertex(G.cell({ style: 'shapeELXXX=Bus', geometry: makeGeo(160, 10, 200, 12) }));
    const edge = G.cell({ edge: true, style: 'shapeELXXX=NotEditableLine', geometry: makeGeo(0, 0, 0, 0) });
    G.link(edge, gen, bus);
    const box = G.cell({
        style: 'shapeELXXX=Result;connectedTo=' + gen.id,
        geometry: makeGeo(-0.3, 0, 60, 40),
        value: 'Generator\nP[MW]: 10'
    });
    box.geometry.offset = new mxPoint(-30, -25);
    G.model.add(edge, box);
    repositionAllResultBoxes(G.graph);
    const abs = boxAbs(gen, box);
    assert(abs.x + abs.w <= gen.geometry.x, 'generator box is on the side away from the bus');
    assert(!overlaps(abs, { x: 0, y: 0, w: 48, h: 48 }), 'generator box does not cover the symbol');
}

assert(
    compactDiagramResult('Bus\nU[pu]: 1.055\nU[kV]: 69.632\nP[MW]: 44.632\nQ=-27.238 MVar\nPF: 0.854')
        === 'Bus\n1.055 pu\n69.6 kV\nP 44.6\nQ -27.2',
    'bus results stack into a square label'
);
// On-load tap changer: the final tap position stays visible in the collapsed box.
{
    const moved = compactDiagramResult('TR01\nP_HV[MW]: -120.0\nP_LV[MW]: 120.0\nLoading[%]: 65.1\ntap_pos: 6 → 13 [1…21]\nU_lv[pu]: 1.000 [0.990…1.010]');
    assert(/\ntap 6→13(\n|$)/.test(moved), 'collapsed transformer box shows the tap move (got ' + JSON.stringify(moved) + ')');
    const kept = compactDiagramResult('TR01\nP_HV[MW]: -120.0\nP_LV[MW]: 120.0\nLoading[%]: 65.1\ntap_pos (after control): 11 [1…21] (DiscreteTapControl)');
    assert(/\ntap 11(\n|$)/.test(kept), 'collapsed transformer box shows an unchanged tap (got ' + JSON.stringify(kept) + ')');
    const atLimit = compactDiagramResult('TR01\nP_HV[MW]: -120.0\nP_LV[MW]: 120.0\ntap_pos: 11 → 21 [1…21]\nU_lv[pu]: 1.032 [0.990…1.010] NOT held (tap at limit)');
    assert(/tap 11→21/.test(atLimit) && /U band not\s+held/.test(atLimit), 'collapsed box flags a voltage band the tap cannot hold (got ' + JSON.stringify(atLimit) + ')');
    const noTap = compactDiagramResult('TR02\nP_HV[MW]: 10.0\nP_LV[MW]: -9.9\nLoading[%]: 40.0');
    assert(!/tap/.test(noTap), 'no tap line for a transformer without tap control');
}
assert(!looksLikeFullResult('Offshore 66kV -\n3x800 RM Cu\nP 74.3\nQ 27.2  [+]'), 'a collapsed label is not saved as the full result');
assert(!looksLikeFullResult('HV -14.9 / LV\n88%\n[+]'), 'the expand marker is not stored as the full result');
assert(/cursor:pointer/.test(resultToggleMarker(false)) && /pointer-events:auto/.test(resultToggleMarker(false)) && /\[\+\]/.test(resultToggleMarker(false)), 'the expand marker takes a single click');
assert(resultToggleMarker(true).indexOf('[–]') >= 0, 'the collapse marker stays a short mark');
assert(looksLikeFullResult('Line\nP_from[MW]: 74.3\nQ_from[MVar]: 27.2\ni_from[kA]: 0.26\nLoading[%]: 80'), 'a raw line result is kept as the full text');
var busSize = summaryBoxSize('Bus\n1.055 pu\n69.6 kV\nP 44.6\nQ -27.2  [+]');
assert(busSize.h > busSize.w * 0.75 && busSize.w > 70, 'collapsed result box is close to square');

// A box that covers another box moves to the nearest clear spot; a clear box stays put.
{
    const symbol = { x: 80, y: 80, w: 58, h: 58 };
    const free = nudgeResultRect({ x: 150, y: 80, w: 60, h: 60 }, [symbol], [], 'y');
    assert(free && free.dx === 0 && free.dy === 0, 'a box that covers nothing stays where the rules put it');

    const taken = { x: 0, y: 0, w: 70, h: 80 };
    const box = { x: 20, y: 40, w: 70, h: 80 };
    const along = nudgeResultRect(box, [taken], [], 'x');
    const moved = { x: box.x + along.dx, y: box.y + along.dy, w: box.w, h: box.h };
    assert(!resultRectsOverlap(moved, taken, RESULT_NUDGE_GAP - 0.01), 'a nudged box clears the box it covered');
    assert(along.dy === 0, 'a busbar box slides along the bar (got dy ' + along.dy + ')');
    const riser = nudgeResultRect(box, [taken], [], 'y');
    assert(riser.dx === 0, 'a box beside a riser slides along the riser (got dx ' + riser.dx + ')');

    // A conductor in the cheapest spot: the box takes the next clear spot instead of covering it.
    const wire = { x1: 100, y1: -200, x2: 100, y2: 400 };
    const pick = nudgeResultRect(box, [taken], [wire], 'x');
    const at = { x: box.x + pick.dx, y: box.y + pick.dy, w: box.w, h: box.h };
    assert(!segmentHitsRect(wire, at), 'a nudged box avoids covering a conductor when it can');

    const walls = [];
    for (let gx = -400; gx <= 400; gx += 40) {
        for (let gy = -400; gy <= 400; gy += 40) walls.push({ x: gx, y: gy, w: 38, h: 38 });
    }
    assert(nudgeResultRect({ x: 2, y: 2, w: 70, h: 80 }, walls, [], 'x') === null, 'no clear spot within reach: the box keeps its rule spot');
    // A conductor through an otherwise clear box: a short slide clears it, a long one is not worth it.
    const through = { x1: 10, y1: -300, x2: 10, y2: 300 };
    const slid = nudgeResultRect({ x: 0, y: 0, w: 70, h: 80 }, [], [through], 'x');
    assert(slid.dx > 0 && slid.dx <= 12 && slid.dy === 0, 'a busbar box slides off a conductor near its edge (got ' + JSON.stringify(slid) + ')');
    const middle = { x1: 35, y1: -300, x2: 35, y2: 300 };
    const boxedIn = [{ x: -40, y: -300, w: 36, h: 700 }, { x: 74, y: -300, w: 36, h: 700 }];
    const kept = nudgeResultRect({ x: 0, y: 0, w: 70, h: 80 }, boxedIn, [middle], 'x');
    assert(kept.dx === 0 && kept.dy === 0, 'a clear box stays when no short slide clears the conductor');
}

// Repro: a new 20 kV busbar 200 px below the last substation of a feeder, fed by a vertical line,
// with a load on it. The new boxes must not cover each other, the template boxes or the symbols,
// and the template boxes stay exactly where the rules put them.
function buildFeederEnd(newFlags) {
    const G = makeGraph();
    G.model.setValue = function (c, v) { c.value = v; };
    G.model.setStyle = function (c, s) { c.style = s; };
    const flag = newFlags ? ';elxxxAutoPos=1' : '';
    function wire(edge, pts) { edge.absolutePoints = pts; return edge; }
    const up = G.addVertex(G.cell({ style: 'shape=line;shapeELXXX=Bus', geometry: makeGeo(100, -160, 200, 12) }));
    const ss3 = G.addVertex(G.cell({ style: 'shape=line;shapeELXXX=Bus', geometry: makeGeo(100, 40, 200, 12) }));
    const load3 = G.addVertex(G.cell({ style: 'shapeELXXX=Load', geometry: makeGeo(228, 92, 44, 56) }));
    const feed = wire(G.cell({ edge: true, style: 'shapeELXXX=Line', geometry: makeGeo(0, 0, 0, 0) }), [{ x: 160, y: -154 }, { x: 160, y: 46 }]);
    G.link(feed, up, ss3);
    const lead3 = wire(G.cell({ edge: true, style: 'shapeELXXX=NotEditableLine', geometry: makeGeo(0, 0, 0, 0) }), [{ x: 250, y: 92 }, { x: 250, y: 46 }]);
    G.link(lead3, load3, ss3);
    // What a user (or the AI Agent) adds:
    const ss4 = G.addVertex(G.cell({ style: 'shape=line;shapeELXXX=Bus', geometry: makeGeo(100, 240, 200, 12) }));
    const load4 = G.addVertex(G.cell({ style: 'shapeELXXX=Load', geometry: makeGeo(118, 292, 44, 56) }));
    const cable = wire(G.cell({ edge: true, style: 'shapeELXXX=Line', geometry: makeGeo(0, 0, 0, 0) }), [{ x: 230, y: 46 }, { x: 230, y: 246 }]);
    G.link(cable, ss3, ss4);
    const lead4 = wire(G.cell({ edge: true, style: 'shapeELXXX=NotEditableLine', geometry: makeGeo(0, 0, 0, 0) }), [{ x: 140, y: 292 }, { x: 140, y: 246 }]);
    G.link(lead4, load4, ss4);

    const boxes = {};
    function box(name, host, owner, style, text, auto) {
        const b = G.cell({
            style: style + ';fillColor=#F8F9FA;connectedTo=' + owner.id + (auto ? flag : ''),
            geometry: makeGeo(0, 0, 70, 50),
            value: text
        });
        b.geometry.relative = true;
        b.geometry.offset = new mxPoint(0, 0);
        G.model.add(host, b);
        boxes[name] = b;
    }
    box('up', up, up, 'shapeELXXX=ResultBus', 'SS_A1_2_20kV\nU[pu]: 0.995\nU[kV]: 19.9\nP[MW]: 2.0\nQ[MVar]: 1.2', false);
    box('feed', feed, feed, 'shapeELXXX=Result', 'Line A1-3\nP_from[MW]: 2.0\nQ_from[MVar]: 1.2\ni_from[kA]: 0.07\nLoading[%]: 13', false);
    box('ss3', ss3, ss3, 'shapeELXXX=ResultBus', 'SS_A1_3_20kV\nU[pu]: 0.993\nU[kV]: 19.9\nP[MW]: 1.0\nQ[MVar]: 0.6', false);
    box('load3', lead3, load3, 'shapeELXXX=Result', 'SS A1-3\nP[MW]: 1.0\nQ[MVar]: 0.6', false);
    box('ss4', ss4, ss4, 'shapeELXXX=ResultBus', 'SS_A1_4_20kV\nU[pu]: 0.992\nU[kV]: 19.8\nP[MW]: 1.0\nQ[MVar]: 0.6', true);
    box('cable', cable, cable, 'shapeELXXX=Result', 'Line A1-4\nP_from[MW]: 1.0\nQ_from[MVar]: 0.6\ni_from[kA]: 0.03\nLoading[%]: 13', true);
    box('load4', lead4, load4, 'shapeELXXX=Result', 'SS A1-4\nP[MW]: 1.0\nQ[MVar]: 0.6', true);
    const symbols = [up, ss3, load3, ss4, load4].map(function (c) {
        const g = c.geometry;
        return /Bus/.test(c.style) ? { x: g.x, y: g.y + g.height / 2 - 2, w: g.width, h: 4 } : { x: g.x, y: g.y, w: g.width, h: g.height };
    });
    return { G, boxes, symbols, cable };
}
function boxOverlaps(F) {
    const names = Object.keys(F.boxes);
    const rects = {};
    names.forEach(function (n) { rects[n] = resultBoxDrawnRect(F.G.graph, F.boxes[n]); });
    const out = [];
    for (let i = 0; i < names.length; i++) {
        for (let j = i + 1; j < names.length; j++) {
            if (resultRectsOverlap(rects[names[i]], rects[names[j]], 0)) out.push(names[i] + '/' + names[j]);
        }
        F.symbols.forEach(function (s, k) {
            if (resultRectsOverlap(rects[names[i]], s, 0)) out.push(names[i] + '/symbol' + k);
        });
    }
    return { out, rects };
}
{
    const before = buildFeederEnd(false);
    repositionAllResultBoxes(before.G.graph);
    const old = boxOverlaps(before);
    assert(old.out.length > 0, 'fixture: without the new rule the new boxes overlap (' + old.out.join(', ') + ')');

    const after = buildFeederEnd(true);
    repositionAllResultBoxes(after.G.graph);
    const now = boxOverlaps(after);
    assert(now.out.length === 0, 'boxes of the new busbar, line and load cover nothing (got ' + now.out.join(', ') + ')');
    ['up', 'feed', 'ss3', 'load3'].forEach(function (n) {
        const a = before.boxes[n].geometry;
        const b = after.boxes[n].geometry;
        assert(a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height &&
            a.offset.x === b.offset.x && a.offset.y === b.offset.y, 'template box ' + n + ' is not moved');
    });
    ['ss4', 'cable', 'load4'].forEach(function (n) {
        const a = old.rects[n];
        const b = now.rects[n];
        assert(Math.abs(a.x - b.x) + Math.abs(a.y - b.y) < 260, 'new box ' + n + ' stays near its element');
    });
    assert(after.G.model.getParent(after.boxes.cable) === after.cable, 'line box stays on the line');

    // The next study gives the same layout.
    const first = Object.keys(after.boxes).map(function (n) { const g = after.boxes[n].geometry; return [g.x, g.y, g.offset.x, g.offset.y].join(','); }).join(' ');
    repositionAllResultBoxes(after.G.graph);
    const second = Object.keys(after.boxes).map(function (n) { const g = after.boxes[n].geometry; return [g.x, g.y, g.offset.x, g.offset.y].join(','); }).join(' ');
    assert(first === second, 'a second load flow keeps the same layout');

    // A box the user dragged is not nudged, even if it is a new one.
    const dragged = buildFeederEnd(true);
    dragged.boxes.cable.geometry.offset = new mxPoint(-60, -40);
    dragged.boxes.cable.geometry.x = 0;
    dragged.boxes.cable.style += ';elxxxHandPos=1';
    repositionAllResultBoxes(dragged.G.graph);
    assertNear(dragged.boxes.cable.geometry.offset.x, -60, 'a dragged new box keeps its offset');
    assertNear(dragged.boxes.cable.geometry.offset.y, -40, 'a dragged new box keeps its vertical offset');
    const dragRect = resultBoxDrawnRect(dragged.G.graph, dragged.boxes.cable);
    ['ss4', 'load4'].forEach(function (n) {
        assert(!resultRectsOverlap(resultBoxDrawnRect(dragged.G.graph, dragged.boxes[n]), dragRect, 0), 'new box ' + n + ' makes way for the dragged box');
    });
}

// Two template boxes that overlap each other are left as they are (only new boxes move).
{
    const G = makeGraph();
    const a = G.addVertex(G.cell({ style: 'shapeELXXX=Static Generator', geometry: makeGeo(0, 0, 58, 58) }));
    const b = G.addVertex(G.cell({ style: 'shapeELXXX=Static Generator', geometry: makeGeo(70, 0, 58, 58) }));
    const ba = G.cell({ style: 'shapeELXXX=Result;connectedTo=' + a.id, geometry: makeGeo(1, 0.5, 60, 50), value: 'Static Generator\nP[MW]: 1' });
    ba.geometry.relative = true;
    ba.geometry.offset = new mxPoint(8, -25);
    G.model.add(a, ba);
    const bb = G.cell({ style: 'shapeELXXX=Result;connectedTo=' + b.id, geometry: makeGeo(1, 0.5, 60, 50), value: 'Static Generator\nP[MW]: 2' });
    bb.geometry.relative = true;
    bb.geometry.offset = new mxPoint(8, -25);
    G.model.add(b, bb);
    repositionAllResultBoxes(G.graph);
    const ra = resultBoxDrawnRect(G.graph, ba);
    assert(resultRectsOverlap(ra, { x: 70, y: 0, w: 58, h: 58 }, 0), 'a template box covering a symbol is left where the rules put it');
    // The same layout with boxes the editor created: the first box moves off the second symbol.
    ba.style += ';elxxxAutoPos=1';
    repositionAllResultBoxes(G.graph);
    const na = resultBoxDrawnRect(G.graph, ba);
    assert(!resultRectsOverlap(na, { x: 70, y: 0, w: 58, h: 58 }, 0), 'a new box moves off the neighbouring symbol');
    assert(!resultRectsOverlap(na, resultBoxDrawnRect(G.graph, bb), 0), 'and off the neighbouring box');
}

// A busbar whose underside is full of leads: its box goes to the free side above the bar. A box inserted by a study may move.
{
    const G = makeGraph();
    G.model.setValue = function (c, v) { c.value = v; };
    G.model.setStyle = function (c, s) { c.style = s; };
    G.graph.insertVertex = function (parent, id, value, x, y, w, h, style) {
        const c = G.cell({ style, geometry: makeGeo(x, y, w, h), value });
        c.geometry.relative = true;
        G.model.add(parent, c);
        return c;
    };
    const bus = G.addVertex(G.cell({ style: 'shape=line;shapeELXXX=Bus', geometry: makeGeo(100, 240, 400, 12) }));
    for (let x = 90; x <= 510; x += 20) {
        const load = G.addVertex(G.cell({ style: 'shapeELXXX=Load', geometry: makeGeo(x - 8, 600, 16, 16) }));
        const lead = G.cell({ edge: true, style: 'shapeELXXX=NotEditableLine', geometry: makeGeo(0, 0, 0, 0) });
        lead.absolutePoints = [{ x, y: 246 }, { x, y: 600 }];
        G.link(lead, load, bus);
    }
    // straight above is taken, too: further than an ordinary move reaches
    G.addVertex(G.cell({ style: 'shapeELXXX=Load', geometry: makeGeo(250, 130, 150, 100) }));
    const box = insertResultBox(G.graph, bus, 'Bus\n U[pu]: 1.0', {});
    assert(/elxxxAutoPos=1/.test(box.style), 'a box made by a study is marked');
    setResultBoxGeometry(G.model, box, 0.5, 1, 70, 82, 4, 4);
    clearAutoPlacedResultBoxes(G.graph, [box]);
    const r = resultBoxDrawnRect(G.graph, box);
    assert(r.y + r.h <= 246, 'the box is above the bar, clear of the leads (got y ' + r.y + ')');
}

// A box dragged by hand is marked in the diagram, so it also stays after the file has been opened again; a drag takes
// the box and not the busbar under it; and a click on the + arrives although the graph consumes pointerdown.
{
    const G = makeGraph();
    G.model.setStyle = function (c, s) { c.style = s; };
    const bus = G.addVertex(G.cell({ style: 'shapeELXXX=Bus', geometry: makeGeo(0, 0, 200, 12) }));
    const box = G.cell({ style: 'shapeELXXX=Result;elxxxAutoPos=1', geometry: makeGeo(0, 1, 60, 50), value: 'x' });
    G.model.add(bus, box);
    let moves = 0;
    global.mxGraph = function () {};
    mxGraph.prototype.cellsMoved = function () { moves++; };
    installResultBoxMoveMemory();
    installResultBoxMoveMemory();
    G.graph.cellsMoved = mxGraph.prototype.cellsMoved;
    G.graph._elxxxPlacingResults = true;
    G.graph.cellsMoved([box, bus]);
    assert(!resultBoxUserMoved(G.graph, box), 'a move by a study is not a move by hand');
    G.graph._elxxxPlacingResults = false;
    G.graph.cellsMoved([box, bus]);
    assert(moves === 2 && resultBoxUserMoved(G.graph, box), 'a drag marks the box');
    assert(!/HandPos/.test(bus.style), 'and nothing else');
    assert(!resultBoxMayNudge(G.graph, box), 'a marked box does not make way');

    global.mxGraphHandler = function () {};
    mxGraphHandler.prototype.isPropagateSelectionCell = function () { return true; };
    installResultBoxGrab();
    const handler = Object.assign(new mxGraphHandler(), { graph: G.graph });
    assert(handler.isPropagateSelectionCell(box, true) === false, 'a drag takes the box itself');
    assert(handler.isPropagateSelectionCell(bus, true) === true, 'other parts of a group as before');

    const heard = [];
    document.addEventListener = function (name) { heard.push(name); };
    installResultBoxToggle();
    assert(heard.includes('pointerdown'), 'the + listens to pointerdown');
    delete global.mxGraph;
    delete global.mxGraphHandler;
}

// A box of a turned symbol moves where it is drawn: the move is turned back into the offset.
{
    const G = makeGraph();
    const trafo = G.addVertex(G.cell({ style: 'shapeELXXX=Transformer;rotation=90', geometry: makeGeo(100, 30, 72, 108) }));
    const box = G.cell({ style: 'shapeELXXX=Result;elxxxAutoPos=1;connectedTo=' + trafo.id, geometry: makeGeo(0.5, 0.5, 60, 50), value: 'x' });
    box.geometry.relative = true;
    box.geometry.offset = new mxPoint(-30, -25);
    G.model.add(trafo, box);
    const r0 = resultBoxDrawnRect(G.graph, box);
    shiftResultBox(G.model, box, 30, -12);
    const r1 = resultBoxDrawnRect(G.graph, box);
    assertNear(r1.x - r0.x, 30, 'rotated parent: drawn x moves by the requested amount');
    assertNear(r1.y - r0.y, -12, 'rotated parent: drawn y moves by the requested amount');
}

// loadFlow.js puts transformer boxes back beside the windings after the batch pass:
// a new transformer's box gets its move back, a template box stays on its rule spot.
{
    const G = makeGraph();
    const trafo = G.addVertex(G.cell({ style: 'shapeELXXX=Transformer', geometry: makeGeo(100, 40, 72, 108) }));
    const sgRect = { x: 180, y: 60, w: 58, h: 58 };
    G.addVertex(G.cell({ style: 'shapeELXXX=Static Generator', geometry: makeGeo(sgRect.x, sgRect.y, sgRect.w, sgRect.h) }));
    const box = G.cell({
        style: 'shapeELXXX=Result;elxxxAutoPos=1;connectedTo=' + trafo.id,
        geometry: makeGeo(0, 0, 70, 64),
        value: 'Trafo\nP_HV[MW]: -14.9\nP_LV[MW]: 15.0\nloading[%]: 88'
    });
    box.geometry.relative = true;
    box.geometry.offset = new mxPoint(0, 0);
    G.model.add(trafo, box);
    repositionAllResultBoxes(G.graph);
    const moved = resultBoxDrawnRect(G.graph, box);
    assert(!resultRectsOverlap(moved, sgRect, 0), 'a new transformer box moves off the symbol beside it');
    window.placeResultBoxBesideVertex(G.graph, box, trafo, 'right');
    const again = resultBoxDrawnRect(G.graph, box);
    assertNear(again.x, moved.x, 'transformer pass: the new box keeps its move (x)');
    assertNear(again.y, moved.y, 'transformer pass: the new box keeps its move (y)');
    box.style = box.style.replace(';elxxxAutoPos=1', '');
    repositionAllResultBoxes(G.graph);
    const rule = resultBoxDrawnRect(G.graph, box);
    window.placeResultBoxBesideVertex(G.graph, box, trafo, 'right');
    const ruleAgain = resultBoxDrawnRect(G.graph, box);
    assert(resultRectsOverlap(rule, sgRect, 0), 'a template transformer box stays on its rule spot');
    assertNear(ruleAgain.x, rule.x, 'transformer pass: the template box is not moved (x)');
    assertNear(ruleAgain.y, rule.y, 'transformer pass: the template box is not moved (y)');
}

// A drop clears its boxes at once; a model built in one edit waits for the first study.
{
    const G = makeGraph();
    const cleared = [];
    const original = global.clearAutoPlacedResultBox;
    global.clearAutoPlacedResultBox = function (g, b) { cleared.push(b.id); };
    try {
        G.model.currentEdit = {};
        for (let i = 0; i < 3 * RESULT_NUDGE_ON_CREATE; i++) clearNewResultBox(G.graph, { id: 'bulk' + i });
        assert(cleared.length === RESULT_NUDGE_ON_CREATE, 'one large edit clears only its first boxes at creation (got ' + cleared.length + ')');
        G.model.currentEdit = {};
        clearNewResultBox(G.graph, { id: 'drop' });
        assert(cleared[cleared.length - 1] === 'drop', 'the next edit (a drop) is cleared at once');
    } finally {
        global.clearAutoPlacedResultBox = original;
    }
}

if (failed) {
    console.error(failed + ' assertion(s) failed');
    process.exit(1);
}
console.log('result box placement: ok');
