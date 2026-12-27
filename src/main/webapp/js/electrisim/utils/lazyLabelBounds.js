/**
 * Measures the size of diagram labels when it is asked for, not while they are drawn.
 *
 * mxText.updateBoundingBox() reads the size of each label (getBBox / offsetWidth) right after writing it to
 * the page. Every such read makes the browser lay out the whole diagram again, so opening a network took a
 * time that grew with the square of its size: 27 of the 40 seconds of the 14,500-cell GB network. Here the
 * label is only marked as changed, and the first reader of its boundingBox measures it. In
 * mxGraphView.validate() that is getBoundingBox(), which runs after all labels are written, so the browser
 * lays out the page once.
 *
 * The bounds and scale of the moment the label was drawn are kept for the measurement, which therefore gives
 * the same box as before.
 */
export function installLazyLabelBounds(MxText) {
    if (!MxText || !MxText.prototype.updateBoundingBox || MxText.prototype.__lazyLabelBounds) return false;
    const proto = MxText.prototype;
    proto.__measureLabel = proto.updateBoundingBox; // labelSizes.js puts its memory of known sizes here
    const measureNow = function () { return this.__measureLabel(...arguments); };
    proto.__lazyLabelBounds = true;

    function measure(text) {
        const drawn = text.__drawn;
        if (!drawn) return;
        text.__drawn = null; // first: measureNow() reads and writes boundingBox itself
        const { bounds, scale } = text;
        text.bounds = drawn.bounds;
        text.scale = drawn.scale;
        try {
            measureNow.call(text);
        } finally {
            text.bounds = bounds;
            text.scale = scale;
        }
    }

    ['boundingBox', 'unrotatedBoundingBox'].forEach((name) => {
        const own = `__${name}`;
        const inherited = proto[name] === undefined ? null : proto[name];
        Object.defineProperty(proto, name, {
            configurable: true,
            get() {
                measure(this);
                return this[own] === undefined ? inherited : this[own];
            },
            set(value) {
                // Written from outside, the value counts; measure() clears __drawn before it writes
                if (name === 'boundingBox') this.__drawn = null;
                this[own] = value;
            }
        });
    });

    proto.updateBoundingBox = function () {
        // Without a page element or bounds there is nothing to put off
        if (this.node == null || this.bounds == null) {
            this.__drawn = null;
            return measureNow.apply(this, arguments);
        }
        this.__drawn = { bounds: this.bounds.clone(), scale: this.scale };
    };
    return true;
}

/* global mxText */
if (typeof mxText !== 'undefined') installLazyLabelBounds(mxText);
