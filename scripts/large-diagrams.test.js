/**
 * Large diagrams (js/electrisim/utils/largeDiagrams.js, overviewPicture.js): the places at every zoom come from those at
 * 100 %, only what is near the screen is drawn, and the picture of the overview shows what the shapes paint.
 * Run: node scripts/large-diagrams.test.js
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const webapp = path.join(__dirname, '../src/main/webapp');
const read = (file) => fs.readFileSync(path.join(webapp, file), 'utf8').replace(/\r\n/g, '\n');
const plainScript = (source) => source.replace(/^import .*$/gm, '').replace(/^export /gm, '');

class Point { constructor(x, y) { this.x = x; this.y = y; } }
class Rectangle { constructor(x, y, width, height) { Object.assign(this, { x, y, width, height }); } }
const sandbox = { mxPoint: Point, mxRectangle: Rectangle, console, Path2D: class {}, performance, window: {} };
const load = (file, names) => vm.runInNewContext(`${plainScript(read(file))}\n;({ ${names} })`, sandbox);
const { between, takeUnit, putUnit, loadUnit, meets, isOnRoute, largestSize, roomFor, isFormatted, isTooSmall } =
    load('js/electrisim/utils/largeDiagrams.js', 'between, takeUnit, putUnit, loadUnit, meets, isOnRoute, largestSize, roomFor, isFormatted, isTooSmall');
const { recorderOf, partsOf, Picture } = load('js/electrisim/utils/overviewPicture.js', 'recorderOf, partsOf, Picture');
const close = (a, b, what) => assert(Math.abs(a - b) < 1e-9, `${what}: ${a} instead of ${b}`);
const same = (a, b, what) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), what);

// ----- places at every zoom
const edge = () => ({
    cell: { edge: true, geometry: {} }, x: 10, y: 20, width: 90, height: 40, absoluteOffset: new Point(55, 40), terminalDistance: 98, length: 130, segments: [90, 40],
    absolutePoints: [new Point(10, 20), new Point(100, 20), new Point(100, 60)], routedPoints: [Object.assign(new Point(10, 20), { type: 0 }), Object.assign(new Point(50, 20), { type: 1 })],
    shape: { boundingBox: new Rectangle(9, 19, 92, 42) }, style: {}
});
{
    const state = edge();
    const { absolutePoints } = state;
    takeUnit(state);
    putUnit(state, 0.5, 300, 100);
    same([state.x, state.y, state.width, state.height], [155, 60, 45, 20], 'scale times (place + translation)');
    same(state.absolutePoints.map((p) => [p.x, p.y]), [[155, 60], [200, 60], [200, 80]], 'the route');
    same(state.routedPoints.map((p) => [p.x, p.y, p.type]), [[155, 60, 0], [175, 60, 1]], 'line jumps keep their type');
    same([state.absoluteOffset.x, state.absoluteOffset.y], [177.5, 70], 'the label of an edge is a place');
    same([state.segments, state.length, state.terminalDistance], [[45, 20], 65, 49], 'lengths');
    same(state.shape.boundingBox, { x: 154.5, y: 59.5, width: 46, height: 21 }, 'the box of the shape');
    assert(state.absolutePoints[0] !== absolutePoints[0], 'the points of the shape that is drawn are left alone');
    // Zoomed many times, then back: the very same numbers, so that nothing looks changed
    [0.13, 7, 0.05, 1.7].forEach((s) => putUnit(state, s, 17.3, -4));
    loadUnit(state);
    same([state.x, state.y, state.width, state.height, state.shape.boundingBox], [10, 20, 90, 40, { x: 9, y: 19, width: 92, height: 42 }], 'back at 100 %');
    assert.strictEqual(state.absolutePoints, absolutePoints, 'with the points that were worked out');
}
{
    const state = { cell: { vertex: true, geometry: {} }, x: 10, y: 20, width: 60, height: 6, absoluteOffset: new Point(4, -2), style: {} };
    takeUnit(state);
    putUnit(state, 2, 5, 5);
    same([state.absoluteOffset.x, state.absoluteOffset.y], [8, -4], 'the label of a vertex is a distance');
    const layer = { cell: {}, x: 0, y: 0, width: 0, height: 0, absoluteOffset: new Point(0, 0), style: {} };
    takeUnit(layer);
    putUnit(layer, 2, 5, 5);
    same([layer.x, layer.y], [0, 0], 'a layer has no place');
}
{
    const [a, b, c] = [{ s: 0.5, x: 30, y: 10 }, { s: 1.2, x: 100, y: -20 }, { s: 0.07, x: 3, y: 900 }];
    const at = (t, v) => t.s * (v + t.x);
    const [k, dx] = between(a, b);
    close(k * at(a, 42) + dx, at(b, 42), 'from one zoom to another');
    const [k2, dx2] = between(b, c);
    close(k2 * (k * at(a, 42) + dx) + dx2, at(c, 42), 'and on to a third');
}

// ----- what is near the screen
const screen = { x0: 0, y0: 0, x1: 100, y1: 100 };
const box = (x, y, width, height, more) => ({ x, y, width, height, style: {}, ...more });
assert(meets(box(90, 90, 50, 50), screen) && meets(box(-10, 40, 200, 1), screen), 'what overlaps');
assert(!meets(box(110, 0, 50, 50), screen), 'not what is beside it');
assert(meets(box(110, -10, 6, 200), { ...screen, x1: 108 }) === false && meets(box(110, -10, 6, 200, { style: { rotation: 90 } }), { ...screen, x1: 108 }), 'a turned busbar reaches further');
assert(meets(box(110, 0, 50, 50, { drawnText: { boundingBox: { x: 60, y: 0, width: 45, height: 10 } } }), screen), 'its label counts');

// ----- the wire under the mouse
const wire = [new Point(0, 0), new Point(100, 0), new Point(100, 50)];
assert(isOnRoute(wire, 50, 4, 4.5) && isOnRoute(wire, 104, 20, 4.5), 'beside the wire');
assert(!isOnRoute(wire, 50, 6, 4.5), 'too far');
assert(!isOnRoute(wire, 100, 53, 4.5), 'beyond its end is the symbol that it leads to');

// ----- labels
assert.strictEqual(largestSize('<div style="font-size: 9px">a<b style="font-size:20.5px">b</b></div>'), 20.5);
assert.strictEqual(largestSize('Bus <1'), 0);
assert(largestSize('<h1>Title</h1>') > 20, 'headings are large');
same(roomFor('<div>12345</div><div>1</div>', 10), [5 * 10 + 40, 3 * 16 + 40], 'tags take no room');
// The title and the table beside the IEEE 118-bus network are to be seen at 12 %, where the names of the busbars are not
const table = '<table style="font-size:54px;background:#ffffff;"><tr><td>Bus 30</td></tr></table>';
assert(isTooSmall('Bus 30', 11, 0.12, 14, 1) && !isTooSmall('Bus 30', 11, 0.4, 44, 3), 'a name');
assert(!isTooSmall('<div style="font-size:58px;">Title</div>', 11, 0.12, 486, 65) && isTooSmall('<div style="font-size:58px;">Title</div>', 11, 0.03, 122, 16), 'a title');
assert(!isTooSmall(table, 11, 0.03, 120, 75) && isTooSmall(table, 11, 0.03, 0.6, 0.3), 'a table is seen when its text cannot be read any more');
assert(isFormatted(table, 11) && isFormatted('<div style="font-size:58px;">Title</div>', 11) && isFormatted('<img src="a.png">', 11), 'what the picture cannot draw stays in the page');
const figures = '<table class="elxxx-figures" border="0" cellspacing="0" cellpadding="0"><tr><td align="right">136.6</td><td align="left">&nbsp;kV</td></tr></table>';
assert(isTooSmall(figures, 11, 0.12, 6, 4) && !isTooSmall(figures, 9, 0.3, 15, 10) && !isFormatted(figures, 11), 'the figures of a study are plain text');
assert(isFormatted('<table><tr><td>a</td><td>b</td></tr></table>', 11) && isTooSmall('<table><tr><td>a</td></tr></table>', 11, 0.12, 90, 20), 'a table without colour and frame');
assert(!isFormatted('<div>12.0 MW</div><div>3.00 Mvar</div>', 11) && !isFormatted('<b style="font-size:9px">Bus 1</b>', 11) && !isFormatted('Bus < 2', 11), 'plain text');

// ----- the recorder of the overview, on the abstract canvas of the editor
const app = read('js/app.min.js');
const abstract = app.slice(app.indexOf('function mxAbstractCanvas2D() {'), app.indexOf('function mxXmlCanvas2D(a) {'));
const AbstractCanvas = vm.runInNewContext(`${abstract}\n;mxAbstractCanvas2D`, {
    mxUrlConverter: class { convert(v) { return v; } }, mxConstants: { NONE: 'none', DEFAULT_FONTSIZE: 11 }, mxUtils: { clone: (o) => ({ ...o }) }
});
const Recorder = recorderOf(AbstractCanvas);
const recorded = (paint) => {
    const r = new Recorder();
    r.translate(-1000, -500); // as sketchOf() enters it at 25 %: the shape paints places + translation
    r.scale(1 / 0.25);
    r.save();
    r.scale(0.25);
    paint(r);
    r.restore();
    return r.items;
};
{
    const [line] = recorded((c) => {
        c.setStrokeColor('#1b6d14');
        c.setStrokeWidth(2);
        c.begin();
        c.moveTo(1010, 520);
        c.lineTo(1030, 520);
        c.stroke();
    });
    same([line.kind, line.color, line.width, line.ops], ['stroke', '#1b6d14', 2, ['M', 10, 20, 'L', 30, 20]], 'at 100 %, whatever the zoom');
    const [turned] = recorded((c) => {
        c.rotate(90, false, false, 1050, 550);
        c.setFillColor('#ff0000');
        c.rect(1020, 547, 60, 6);
        c.fill();
    });
    turned.box.forEach((v, i) => close(v, [47, 20, 53, 80][i], 'a turned busbar'));
    const [flipped] = recorded((c) => {
        c.rotate(0, true, false, 1050, 550);
        c.setStrokeColor('#000');
        c.begin();
        c.moveTo(1020, 550);
        c.lineTo(1025, 550);
        c.stroke();
    });
    same(flipped.box, [75, 50, 80, 50], 'a flipped symbol');
    const [dot] = recorded((c) => {
        c.setFillColor('#000');
        c.ellipse(1010, 510, 6, 6);
        c.fill();
    });
    dot.box.forEach((v, i) => close(v, [10, 10, 16, 16][i], 'a connection point'));
    assert.strictEqual(recorded((c) => { c.setStrokeColor('none'); c.rect(1000, 500, 9, 9); c.stroke(); }).length, 0, 'what has no colour is not drawn');
    const [image] = recorded((c) => c.image(1010, 510, 37, 56, 'sym-load.svg', false));
    same([image.src, image.x, image.y, image.w, image.h], ['sym-load.svg', 10, 10, 37, 56], 'a symbol');
}

// ----- lines of one look are drawn together, but not across an area that hides what is under it
{
    const stroke = (color, x) => recorded((c) => { c.setStrokeColor(color); c.begin(); c.moveTo(1000 + x, 500); c.lineTo(1010 + x, 500); c.stroke(); });
    const area = (size) => recorded((c) => { c.setFillColor('#fff'); c.rect(1000, 500, size, size); c.fill(); });
    class Path { constructor() { this.n = 0; } moveTo() { this.n += 1; } lineTo() {} }
    const parts = (sketches) => partsOf(sketches, () => new Path()).map((p) => `${p.item.color}:${p.path.n}`);
    same(parts([stroke('red', 0), stroke('green', 20), stroke('red', 40)]), ['red:2', 'green:1']);
    same(parts([stroke('red', 0), area(80), stroke('red', 40)]), ['red:1', '#fff:1', 'red:1'], 'a filled box hides the line before it');
    same(parts([stroke('red', 0), area(5), stroke('red', 40)]), ['red:2', '#fff:1'], 'a small one does not matter');
    same(parts([stroke('red', 0), stroke('red', 90000)]), ['red:1', 'red:1'], 'far apart: the part off the screen is left out');
}
assert.strictEqual(Picture.margin(1000, 700, 1, 0.5), 0.5);
{
    // Without page view the SVG above the picture has the grid and the colour: the picture was there, and nobody saw it
    const picture = (shown) => ({ shown, page: { style: { backgroundColor: '#fff', backgroundImage: 'url(grid)', backgroundPosition: '3px 4px' } }, frame: { style: {} } });
    const [without, withPage, hidden] = [picture(true), picture(true), picture(false)];
    Picture.prototype.takeGround.call(without, false);
    same([without.page.style.backgroundColor, without.page.style.backgroundImage, without.frame.style], ['transparent', 'none', { backgroundColor: '#fff', backgroundImage: 'url(grid)', backgroundPosition: '3px 4px' }], 'under the picture');
    Picture.prototype.takeGround.call(withPage, true);
    Picture.prototype.takeGround.call(hidden, false);
    [withPage, hidden].forEach((p) => same([p.page.style.backgroundImage, p.frame.style.backgroundImage], ['url(grid)', ''], 'else it stays where it is'));
}
{
    const m = Picture.margin(3800, 2000, 1.5, 0.5);
    assert(m >= 0 && m < 0.5 && 3800 * 2000 * 2.25 * (1 + 2 * m) ** 2 <= Math.max(12e6, 3800 * 2000 * 2.25) + 1, 'a large display: less around the screen');
}

// ----- loaded before the first diagram, behind the measuring of labels that it relies on
const loader = read('js/electrisim/boot/appLoader.js');
const place = (file) => loader.indexOf(`'js/electrisim/${file}.js`);
assert(place('utils/lazyLabelBounds') > 0 && place('utils/lazyLabelBounds') < place('utils/largeDiagrams') && place('utils/largeDiagrams') < place('dialogs/dialogInitializer'), 'the order of the scripts');
// What it replaces in the editor is still there under these names
['mxGraphView.prototype.validateCellState', 'mxGraphView.prototype.viewStateChanged', 'mxGraphView.prototype.getBoundingBox', 'mxGraphView.prototype.stateValidated', 'mxGraphView.prototype.validateBackgroundStyles', 'mxCellRenderer.prototype.redraw',
    'mxCellRenderer.prototype.redrawLabel', 'mxCellRenderer.prototype.getShapesForState', 'mxShape.prototype.createSvgCanvas', 'Graph.prototype.getScaledCellAt', 'mxImageExport.prototype.drawState',
    'mxPrintPreview.prototype.addGraphFragment', 'mxSelectionCellsHandler.prototype.updateHandler', 'a.lazyZoom'].forEach((name) => assert(app.includes(`${name} = function`), `${name} in app.min.js`));

// ----- arrows of a load flow: only on the screen, and of very many the ones that carry most
{
    const page = { console, Math, Number, String, Object, Array, isFinite, parseFloat, WeakMap, localStorage: { getItem: () => null, setItem() {} }, document: { getElementById: () => null } };
    page.window = page;
    vm.runInNewContext(read('js/electrisim/results/loadFlowAnimation.js'), page);
    const { branchesOnScreen } = page.__electrisimLoadFlowAnimationInternals;
    const states = new Map();
    const branch = (x, pScale, points = []) => { const cell = {}; states.set(cell, { x, y: 10, width: 50, height: 1, absolutePoints: points }); return { branchCell: cell, pScale }; };
    const graph = { container: { scrollLeft: 1000, scrollTop: 0, clientWidth: 500, clientHeight: 400 }, view: { getState: (cell) => states.get(cell) } };
    const [near, far, vertex] = [branch(1200, 0.2), branch(100, 1), branch(100, 1, null)];
    same(branchesOnScreen(graph, [near, far, vertex]).length, 2, 'the wire off the screen has none; a line that is a vertex may reach in');
    const many = Array.from({ length: 900 }, (_, i) => branch(1100, (i * 7 % 900) / 900));
    const chosen = branchesOnScreen(graph, many);
    assert(chosen.length === 250 && Math.min(...chosen.map((s) => s.pScale)) >= 649 / 900, 'the 250 with the most power');
}
console.log('large-diagrams: all checks passed');
