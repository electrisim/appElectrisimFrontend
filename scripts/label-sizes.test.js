/**
 * Labels are measured once (js/electrisim/utils/labelSizes.js): the box that is remembered is the one that the browser would
 * give at every place and zoom, and what depends on more than text and font is still measured each time.
 * Run: node scripts/label-sizes.test.js
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const file = path.join(__dirname, '../src/main/webapp/js/electrisim/utils/labelSizes.js');
const source = fs.readFileSync(file, 'utf8').replace(/^import .*$/gm, '').replace(/^export /gm, '');

let looks = 0;
class Rectangle {
    constructor(x, y, width, height) { Object.assign(this, { x, y, width, height }); }
}
/** Measures as a browser: 6 px for a letter at 100 %, the text around or beside its point. */
function Text() {}
Text.prototype.getTextRotation = function () { return this.turned || 0; };
Text.prototype.updateBoundingBox = function () {
    looks += 1;
    const [w, h] = [6 * this.value.length * this.scale, 14 * this.scale];
    this.boundingBox = new Rectangle(this.bounds.x - (this.align === 'center' ? w / 2 : 0), this.bounds.y - h / 2, w, h);
};
const { installLabelSizes } = vm.runInNewContext(`${source}\n;({ installLabelSizes })`, { mxRectangle: Rectangle, isNameplate: (cell) => !!cell.plate });
installLabelSizes({ prototype: Text.prototype });
installLabelSizes({ prototype: Text.prototype }); // a second time does nothing

const svgNode = { ownerSVGElement: {}, firstChild: { firstChild: { nodeName: 'text' } } };
const htmlNode = { ownerSVGElement: {}, firstChild: { firstChild: { nodeName: 'foreignObject' } } };
function label(value, more = {}) {
    return Object.assign(new Text(), {
        value, family: 'Arial', size: 12, fontStyle: 0, align: 'center', valign: 'middle', scale: 1, bounds: new Rectangle(100, 50, 0, 0), margin: { x: -0.5, y: -0.5 },
        style: {}, node: svgNode, state: { cell: { style: 'shapeELXXX=Load' } }
    }, more);
}
const boxOf = (text) => {
    const before = looks;
    text.updateBoundingBox();
    const { x, y, width, height } = text.boundingBox;
    return { box: [x, y, width, height].map((v) => Math.round(v * 1000) / 1000), looked: looks - before };
};

assert.deepStrictEqual(boxOf(label('Load 1')), { box: [82, 43, 36, 14], looked: 1 });
assert.deepStrictEqual(boxOf(label('Load 1')), { box: [82, 43, 36, 14], looked: 0 }, 'the same text is not measured again');
assert.deepStrictEqual(boxOf(label('Load 1', { bounds: new Rectangle(300, 80, 0, 0), scale: 0.5 })), { box: [291, 76.5, 18, 7], looked: 0 }, 'at another place and zoom');
assert.deepStrictEqual(boxOf(label('Load 1', { scale: 2 })), { box: [64, 36, 72, 28], looked: 0 });
assert.deepStrictEqual(boxOf(label('Load 1', { scale: 3 })), { box: [46, 29, 108, 42], looked: 1 }, 'a look at a much smaller text is not exact enough');
assert.strictEqual(boxOf(label('Load 1', { scale: 5 })).looked, 0);

// Whatever changes the size or the side of the text.
[{ value: 'Load 2' }, { size: 14 }, { fontStyle: 1 }, { family: 'Verdana' }, { align: 'left' }, { valign: 'top' }, { background: '#fff' }].forEach((change) => {
    assert.strictEqual(boxOf(label('Load 1', change)).looked, 1, JSON.stringify(change));
    assert.strictEqual(boxOf(label('Load 1', change)).looked, 0, JSON.stringify(change));
});
// What needs more than text and font to be known.
[{ turned: 90 }, { clipped: true }, { overflow: 'fill' }, { overflow: 'width' }, { style: { fontSource: 'https://example.com/font' } }, { node: htmlNode }, { ignoreStringSize: true }].forEach((special) => {
    boxOf(label('Load 1', special));
    assert.strictEqual(boxOf(label('Load 1', special)).looked, 1, `measured each time: ${Object.keys(special)}`);
});
// Rating plates and results are HTML and measured once as well.
const plate = () => label('T1<br>40 MVA', { node: htmlNode, state: { cell: { plate: true } } });
assert.strictEqual(boxOf(plate()).looked, 1);
assert.strictEqual(boxOf(plate()).looked, 0);

// With lazyLabelBounds.js, which is loaded first: no look while the labels are drawn, one for each new text afterwards.
{
    const lazy = fs.readFileSync(path.join(path.dirname(file), 'lazyLabelBounds.js'), 'utf8').replace(/^export /gm, '');
    function Drawn() {}
    Drawn.prototype.getTextRotation = () => 0;
    Drawn.prototype.updateBoundingBox = function () {
        looks += 1;
        const [w, h] = [6 * this.value.length * this.scale, 14 * this.scale];
        this.boundingBox = new Rectangle(this.bounds.x - w / 2, this.bounds.y - h / 2, w, h);
    };
    vm.runInNewContext(`${lazy}\n;({ installLazyLabelBounds })`, {}).installLazyLabelBounds(Drawn);
    vm.runInNewContext(`${source}\n;({ installLabelSizes })`, { mxRectangle: Rectangle, isNameplate: () => false }).installLabelSizes(Drawn);
    class Bounds extends Rectangle { clone() { return new Bounds(this.x, this.y, this.width, this.height); } }
    const texts = ['Bus 1', 'Bus 1', 'Bus 22'].map((value, i) => Object.assign(new Drawn(), label(value), { bounds: new Bounds(100 * i, 50, 0, 0) }));
    looks = 0;
    texts.forEach((text) => text.updateBoundingBox());
    assert.strictEqual(looks, 0, 'drawing measures nothing');
    assert.deepStrictEqual(texts.map((text) => [text.boundingBox.x, text.boundingBox.width]), [[-15, 30], [85, 30], [182, 36]]);
    assert.strictEqual(looks, 2, 'every text once');
}
console.log('label sizes: measured once, right at every zoom');
