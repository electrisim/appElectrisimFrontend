/**
 * Nameplates and study results are measured once for every text and font. To measure a label the browser has to lay out
 * the page; done for every label it took most of the time of drawing a large network.
 */
import { isNameplate } from './nameplates.js?v=3003cc5fc9';

const sizes = new Map(); // font and text -> [width, height] at 100 %

export function installLabelSizes(mxText) {
    const proto = mxText && mxText.prototype;
    if (!proto || proto.electrisimLabelSizes) return;
    proto.electrisimLabelSizes = true;
    const { updateBoundingBox } = proto;
    proto.updateBoundingBox = function () {
        const { state, style, node } = this;
        const cell = state && state.cell;
        const own = cell && (isNameplate(cell) || /shapeELXXX=Result/.test(cell.style || ''));
        // A web font may still be loading, and a wrapped text depends on its box.
        const plain = own && node && node.ownerSVGElement && style && !style.fontSource && !this.wrap && !this.clipped &&
            !/^(?:fill|width|block)$/.test(this.overflow) && !this.getTextRotation();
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
            if (sizes.size > 20000) sizes.clear();
            sizes.set(key, [box.width / this.scale, box.height / this.scale]);
        }
        return undefined;
    };
}
