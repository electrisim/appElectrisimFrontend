/**
 * Names, nameplates and study results are measured once for every text and font. To measure a label the browser has to lay
 * out the page; done for every label at every zoom it took most of the time of drawing a large network.
 */
import { isNameplate } from './nameplates.js?v=36ea8937c1';

const sizes = new Map(); // font and text -> [width, height] at 100 %
const boxes = new Map(); // of texts that are drawn as SVG: their box from the point of the label at 100 %, and the zoom it was seen at
const LIMIT = 20000;
const IN_BOX = /^(?:fill|width|block)$/; // overflow: the text takes its size from the element

const isHtml = ({ firstChild }) => !!firstChild && !!firstChild.firstChild && firstChild.firstChild.nodeName === 'foreignObject';

/**
 * The box of a text that is drawn as SVG hangs on the point of the label and grows with the zoom, so one look is enough. A
 * look at a small text is less exact: it is repeated when the text is more than twice as large.
 */
function svgBox(text, measure) {
    const { bounds, scale } = text;
    const key = [text.family, text.size, text.fontStyle, text.align, text.valign, text.textDirection, text.background, text.border, text.value].join('|');
    const known = boxes.get(key);
    if (known && scale <= 2 * known[4]) {
        const [x, y, w, h] = known;
        text.boundingBox = new mxRectangle(bounds.x + x * scale, bounds.y + y * scale, w * scale, h * scale);
        return;
    }
    measure();
    const box = text.boundingBox;
    if (!box || !(box.width > 0)) return;
    if (boxes.size > LIMIT) boxes.clear();
    boxes.set(key, [(box.x - bounds.x) / scale, (box.y - bounds.y) / scale, box.width / scale, box.height / scale, scale]);
}

export function installLabelSizes(mxText) {
    const proto = mxText && mxText.prototype;
    if (!proto || proto.electrisimLabelSizes) return;
    proto.electrisimLabelSizes = true;
    // Behind lazyLabelBounds.js: a label is measured when its box is asked for, after all labels are written. In front of it
    // the look at a new text would lay out the page for every label.
    const step = proto.__measureLabel ? '__measureLabel' : 'updateBoundingBox';
    const updateBoundingBox = proto[step];
    proto[step] = function () {
        const { state, style, node } = this;
        const cell = state && state.cell;
        // As the original decides that it measures the text itself.
        const asSvg = cell && node && node.ownerSVGElement && style && !style.fontSource && typeof this.value === 'string' && this.scale > 0 &&
            !this.ignoreStringSize && !this.clipped && !IN_BOX.test(this.overflow) && !this.getTextRotation() && !isHtml(node);
        if (asSvg) return svgBox(this, () => updateBoundingBox.apply(this, arguments));
        const own = cell && (isNameplate(cell) || /shapeELXXX=Result/.test(cell.style || ''));
        // A web font may still be loading, and a wrapped text depends on its box.
        const plain = own && node && node.ownerSVGElement && style && !style.fontSource && !this.wrap && !this.clipped &&
            !IN_BOX.test(this.overflow) && !this.getTextRotation();
        if (!plain) return updateBoundingBox.apply(this, arguments);
        const key = `${this.family}|${this.size}|${this.fontStyle}|${this.value}`;
        const size = sizes.get(key);
        if (size) {
            const [w, h] = [size[0] * this.scale, size[1] * this.scale];
            this.boundingBox = new mxRectangle(this.bounds.x + this.margin.x * w, this.bounds.y + this.margin.y * h, w, h);
            this.unrotatedBoundingBox = null;
            return undefined;
        }
        updateBoundingBox.apply(this, arguments);
        const box = this.boundingBox;
        if (box && box.width > 0) {
            if (sizes.size > LIMIT) sizes.clear();
            sizes.set(key, [box.width / this.scale, box.height / this.scale]);
        }
        return undefined;
    };
}
