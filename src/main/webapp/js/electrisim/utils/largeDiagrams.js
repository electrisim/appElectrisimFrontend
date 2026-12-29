/**
 * Moving, zooming and scrolling large diagrams.
 *
 * draw.io draws every cell of the page and draws all of them again at every zoom step: seconds for a network with
 * thousands of busbars, and the browser then moves tens of thousands of drawn parts about. Here, from CELLS cells on:
 *
 *  - Only what is on the screen or near it is drawn (the region). The rest is taken out of the page, where each part would
 *    cost time at every change of the cursor or the zoom, and is drawn when it comes near.
 *  - The places of the cells and the routes of the wires are worked out once, at 100 % (the unit geometry), and only when
 *    the model changes. A zoom multiplies them. The drawing at every zoom is therefore the one of 100 %, scaled.
 *  - After a zoom the picture that is there is scaled first (one attribute of the pane), then drawn sharp, in short pieces
 *    between which the browser stays free for the mouse.
 *  - With more than MANY cells in the region they are not in the page at all but in one picture (overviewPicture.js).
 *    Titles, tables and other formatted texts stay in the page, above the picture, which only knows plain text.
 *  - Labels below TINY px on the screen are left out, tables and images only when nothing of them could be seen.
 *  - The cell under the mouse is looked up in a flat list instead of the whole model.
 *
 * Everything else sees the same view as before: each mxCellState has its place and size at the zoom of the moment, state.text
 * draws the label when it is asked for, and exports and print complete the drawing first. Smaller diagrams, previews and
 * the viewer are not touched.
 */

import { Picture, labelSketchOf, partsOf, recorderOf, sketchOf } from './overviewPicture.js?v=3c39884434';

const CELLS = 500; // cells of a diagram from which on this is worth it
const TINY = 2; // px: smaller text cannot be read, on a sharp display either
const MARGINS = [0.5, 0.2]; // of the screen, on each side, that is drawn ahead: less of it where the cells are close together
const MANY = 1500; // cells in the region above which it is shown as one picture
const FEW = 500; // cells on the screen that are drawn sharp at once after a zoom
const ZOOM_DELAY = 120; // ms after the last turn of the wheel

// mxCellState.late
const FAR = 1; // not in the page: elsewhere, or in the picture
const LABEL = 2; // the label is not drawn

const views = new WeakMap(); // mxGraphView -> its record

/** The record of a view while its large diagram is on the screen; null for all others, also while the graph prints. */
export function largeView(view) {
    const w = view && views.get(view);
    return w && w.on && view.graph.container === w.container && view.states === w.states && view.drawPane === w.pane ? w : null;
}

/** x of the screen at transform a as x at transform b: [factor, dx, dy]. */
export function between(a, b) {
    return [b.s / a.s, b.s * (b.x - a.x), b.s * (b.y - a.y)];
}

const matrix = ([k, dx, dy]) => `matrix(${k},0,0,${k},${dx},${dy})`;

/** What has to be known of a state to have it at every zoom: its geometry at 100 % without translation. */
export function takeUnit(state) {
    const { shape } = state;
    state.unit = {
        x: state.x, y: state.y, w: state.width, h: state.height,
        ox: state.absoluteOffset.x, oy: state.absoluteOffset.y,
        points: state.absolutePoints, routed: state.routedPoints,
        distance: state.terminalDistance, length: state.length, segments: state.segments,
        box: shape ? shape.boundingBox : null,
        placed: !!state.cell.geometry
    };
}

/** The state at scale s and translation tx, ty. New points: those of a drawn shape stay what they were when it was drawn. */
export function putUnit(state, s, tx, ty) {
    const u = state.unit;
    if (!u.placed) return; // the root and the layers have no place
    const edge = state.cell.edge;
    state.x = s * (u.x + tx);
    state.y = s * (u.y + ty);
    state.width = s * u.w;
    state.height = s * u.h;
    state.absoluteOffset = new mxPoint(edge ? s * (u.ox + tx) : s * u.ox, edge ? s * (u.oy + ty) : s * u.oy);
    if (edge) {
        state.terminalDistance = s * u.distance;
        state.length = s * u.length;
        state.segments = u.segments && u.segments.map((v) => v * s);
        state.absolutePoints = u.points && u.points.map((p) => p && new mxPoint(s * (p.x + tx), s * (p.y + ty)));
        state.routedPoints = u.routed && u.routed.map((p) => {
            const q = new mxPoint(s * (p.x + tx), s * (p.y + ty));
            q.type = p.type;
            return q;
        });
    }
    const { shape } = state;
    if (shape) shape.boundingBox = u.box && new mxRectangle(s * (u.box.x + tx), s * (u.box.y + ty), s * u.box.width, s * u.box.height);
}

/** Lets a partial validation go on at 100 %, with the very numbers it left there. */
export function loadUnit(state) {
    const u = state.unit;
    if (!u || !u.placed) return;
    state.x = u.x;
    state.y = u.y;
    state.width = u.w;
    state.height = u.h;
    state.absoluteOffset = new mxPoint(u.ox, u.oy);
    state.absolutePoints = u.points;
    state.routedPoints = u.routed;
    state.terminalDistance = u.distance;
    state.length = u.length;
    state.segments = u.segments;
    if (state.shape) state.shape.boundingBox = u.box; // a shape that turns out to be unchanged keeps it
}

/** Whether a cell with everything that belongs to it may touch the rectangle. */
export function meets(state, r) {
    let { x, y, width, height } = state;
    const turn = state.style && Number(state.style.rotation);
    if (turn) { // it fits into the square around its centre
        const d = Math.hypot(width, height);
        x += (width - d) / 2;
        y += (height - d) / 2;
        width = height = d;
    }
    if (x <= r.x1 && x + width >= r.x0 && y <= r.y1 && y + height >= r.y0) return true;
    const box = state.drawnText && state.drawnText.boundingBox;
    return !!box && box.x <= r.x1 && box.x + box.width >= r.x0 && box.y <= r.y1 && box.y + box.height >= r.y0;
}

/** Whether a point is on a wire as the browser sees it: beside it, not beyond its ends, where the element it leads to begins. */
export function isOnRoute(points, x, y, slack) {
    for (let i = 1; i < points.length; i++) {
        const [a, b] = [points[i - 1], points[i]];
        if (!a || !b) continue;
        const [dx, dy] = [b.x - a.x, b.y - a.y];
        const long = dx * dx + dy * dy;
        if (!long) continue;
        const t = ((x - a.x) * dx + (y - a.y) * dy) / long;
        if (t >= 0 && t <= 1 && Math.hypot(a.x + t * dx - x, a.y + t * dy - y) <= slack) return true;
    }
    return false;
}

/** The largest type in an HTML label that brings sizes of its own. */
export function largestSize(html) {
    const sizes = [...html.matchAll(/font-size:\s*([\d.]+)/gi)].map((m) => Number(m[1]));
    if (/<h[1-6][\s>]|<font[^>]*\ssize=/i.test(html)) sizes.push(48);
    return Math.max(0, ...sizes);
}

const rooms = new Map();

/** Room that a label cannot exceed, [width, height] at 100 %: more than it takes. */
export function roomFor(label, fontSize) {
    const key = `${fontSize}|${label}`;
    let room = rooms.get(key);
    if (!room) {
        const lines = label.replace(/<br[^>]*>|<\/(?:div|p|h\d|li|tr)>/gi, '\n').replace(/<[^>]*>/g, '').split('\n');
        const size = Math.max(fontSize, largestSize(label));
        room = [Math.max(...lines.map((line) => line.length)) * size + 40, 1.6 * lines.length * size + 40];
        if (rooms.size > 20000) rooms.clear();
        rooms.set(key, room);
    }
    return room;
}

// Seen from afar, when its text cannot be read any more: an image, a line, a coloured or framed table
const BLOCK = /<(?:img|svg|hr)\b|background|border(?:-\w+)?\s*[:=]\s*["']?\s*[1-9]/i;
const LAYOUT = /<(?:ul|ol)\b|<table(?![^>]*elxxx-figures)/i; // the figures of a study are plain text (results/resultFigures.js)

const sizeOf = ({ style }) => Number(style.fontSize) || 11;

function textOf({ cell: { value } }) {
    return (typeof value === 'string' ? value : value && value.getAttribute && value.getAttribute('label')) || '';
}

/** Whether the label is a formatted text: with a table or an image, or with larger type than its style says. */
export function isFormatted(text, fontSize) {
    return text.includes('<') && (BLOCK.test(text) || LAYOUT.test(text) || largestSize(text) > fontSize);
}

/** Whether nothing of a label could be read or seen; width and height are those of its cell on the screen. */
export function isTooSmall(text, fontSize, scale, width, height) {
    if (fontSize * scale >= TINY) return false;
    if (!text) return true;
    if (BLOCK.test(text)) return Math.max(width, height, roomFor(text, fontSize)[1] * scale) < 8;
    return largestSize(text) * scale < TINY;
}

const isTiny = (state, scale) => sizeOf(state) * scale < TINY && isTooSmall(textOf(state), sizeOf(state), scale, state.width, state.height);

/** What a state has in the pane, in the order in which it is drawn. */
const nodesOf = ({ shape, drawnText, control }) => [shape, drawnText, control].map((part) => part && part.node).filter(Boolean);

/** Marks and folding signs have a pane of their own. */
function showOverlays({ overlays }, on) {
    if (overlays) overlays.visit((_, shape) => { shape.node.style.display = on ? '' : 'none'; });
}

export function install({ View, State, Renderer, Shape, Graph, ImageExport, PrintPreview, SelectionHandler, AbstractCanvas }) {
    if (View.prototype.largeDiagrams) return false;
    View.prototype.largeDiagrams = true;

    // ----- the label of a state, drawn when somebody asks for it

    Object.assign(State.prototype, { drawnText: null, late: 0, blank: false, forced: false, at: null, unit: null, sketch: null, labelSketch: null });
    Object.defineProperty(State.prototype, 'text', {
        configurable: true,
        get() {
            if (this.late & LABEL) {
                const w = largeView(this.view);
                if (w && !w.quiet && !w.pass && this.shape) w.askedFor(this);
            }
            return this.drawnText;
        },
        set(text) { this.drawnText = text; }
    });

    const redraw = Renderer.prototype.redraw;
    const redrawLabel = Renderer.prototype.redrawLabel;

    const Recorder = recorderOf(AbstractCanvas);

    /** Runs f without the reader of state.text drawing labels. */
    const quietly = (w, f) => {
        w.quiet += 1;
        try { return f(); } finally { w.quiet -= 1; }
    };

    // ----- the record of a view

    class LargeView {
        constructor(view) {
            const { graph } = view;
            Object.assign(this, {
                view, graph, container: graph.container, states: view.states, pane: view.drawPane, on: false,
                flat: [], now: null, base: null, region: null, whole: false, quiet: 0, pass: null, asked: 0, askedAt: 0, frame: 0,
                todo: [], later: [], lastInput: 0, lastWheel: -1000, moved: false, measured: [], overview: false, parts: null, drawAgain: false, ahead: 0, allSketched: false
            });
            this.picture = new Picture(graph.container, view.canvas.ownerSVGElement, () => { this.drawAgain = true; this.schedule(); });
            this.picture.turned = () => view.validateBackgroundStyles();
            this.run = this.run.bind(this);
            const look = () => { this.lastInput = performance.now(); this.schedule(); };
            graph.container.addEventListener('scroll', look, { passive: true });
            // Before the wheel listener of the editor, which zooms
            graph.container.addEventListener('wheel', () => { this.lastInput = this.lastWheel = performance.now(); }, { passive: true, capture: true });
            // A cell in the picture gets no double click of its own
            graph.container.addEventListener('dblclick', (evt) => {
                if (!this.overview || largeView(view) !== this || evt.target.closest('.mxCellEditor')) return;
                const cell = graph.updateMouseEvent(new mxMouseEvent(evt), mxEvent.MOUSE_UP).getCell();
                if (!cell) return;
                evt.stopPropagation();
                graph.dblClick(evt, cell);
            }, true);
            if (typeof ResizeObserver === 'function') new ResizeObserver(() => { // also when the zoom of the browser changes
                this.moved = true;
                this.schedule();
            }).observe(graph.container);
            graph.addListener(mxEvent.PAN, look);
            // The page may get its new size later than the picture (safe-performance-optimizer.js), which it cuts off
            graph.addListener(mxEvent.SIZE, () => this.putPicture());
            this.wrapZoom();
        }

        /** The part of the diagram that is on the screen. */
        screen() {
            const { container, graph } = this;
            const x0 = container.scrollLeft - graph.panDx, y0 = container.scrollTop - graph.panDy;
            return { x0, y0, x1: x0 + container.clientWidth, y1: y0 + container.clientHeight };
        }

        look(wanted = MARGINS[0]) {
            const s = this.screen();
            const [width, height] = [Math.max(1, s.x1 - s.x0), Math.max(1, s.y1 - s.y0)];
            const margin = this.margin = this.overview ? Picture.margin(width, height, window.devicePixelRatio || 1, wanted) : wanted;
            const mx = margin * width, my = margin * height;
            this.seen = s;
            this.region = { x0: s.x0 - mx, y0: s.y0 - my, x1: s.x1 + mx, y1: s.y1 + my };
        }

        /** Whether the screen has come within a quarter of the margin of the end of the region. */
        isNearEnd() {
            const { region: r } = this;
            if (!r) return true;
            const s = this.screen();
            this.seen = s;
            const mx = 0.25 * this.margin * (s.x1 - s.x0), my = 0.25 * this.margin * (s.y1 - s.y0);
            return s.x0 - mx < r.x0 || s.y0 - my < r.y0 || s.x1 + mx > r.x1 || s.y1 + my > r.y1;
        }

        transform() {
            const { scale, translate } = this.view;
            return { s: scale, x: translate.x, y: translate.y };
        }

        isNow() {
            const { now, view } = this;
            return !!now && now.s === view.scale && now.x === view.translate.x && now.y === view.translate.y;
        }

        /** All states at the zoom of the view, from their unit geometry. */
        putAll() {
            const old = this.now;
            const now = this.isNow() ? old : this.transform();
            this.now = now;
            if (!this.base) this.base = now;
            const { s, x, y } = now;
            const moved = old && old !== now ? between(old, now) : null;
            for (const state of this.flat) {
                const text = state.drawnText;
                if (moved && text && !(state.late & LABEL)) {
                    const box = text.boundingBox; // measures a new label, at the place where it is
                    if (box) {
                        const [k, dx, dy] = moved;
                        const turned = text.unrotatedBoundingBox;
                        text.boundingBox = new mxRectangle(k * box.x + dx, k * box.y + dy, k * box.width, k * box.height);
                        if (turned) text.unrotatedBoundingBox = new mxRectangle(k * turned.x + dx, k * turned.y + dy, k * turned.width, k * turned.height);
                    }
                }
                putUnit(state, s, x, y);
            }
            if (moved) this.scalePane();
        }

        /** The picture that is there, at the zoom of the moment. */
        scalePane() {
            const { pane, base, now } = this;
            if (base === now) pane.removeAttribute('transform');
            else pane.setAttribute('transform', matrix(between(base, now)));
            this.putPicture();
        }

        /**
         * The size of the page at the zoom of the moment, as mxGraph.sizeDidChange() sets it. That may come later
         * (safe-performance-optimizer.js); a place that the zoom scrolls to would be cut off at the end of the old page.
         */
        sizePage() {
            const { graph, view, container } = this;
            const least = graph.minimumGraphSize;
            const page = view.canvas.ownerSVGElement;
            if (!least || !page || !mxUtils.hasScrollbars(container)) return;
            page.style.minWidth = `${Math.ceil(least.width * view.scale)}px`;
            page.style.minHeight = `${Math.ceil(least.height * view.scale)}px`;
        }

        /** The picture where it belongs, with the preview of a zoom by f around ox, oy. */
        putPicture(f = 1, ox = 0, oy = 0) {
            const { picture } = this;
            if (!picture.shown || !picture.at) return;
            const [k, dx, dy] = between(picture.at, this.now);
            const x = k * picture.region.x0 + dx, y = k * picture.region.y0 + dy;
            picture.place(matrix([f * k, f * x + ox * (1 - f), f * y + oy * (1 - f)]));
        }

        /** Puts the nodes of a state where they belong: they were drawn at state.at, the pane shows this.base. */
        place(state) {
            const { base } = this;
            const own = state.at === base || !state.at ? '' : matrix(between(state.at, base));
            for (const node of nodesOf(state)) {
                if (node.ownTransform === undefined) node.ownTransform = node.getAttribute('transform') || '';
                const offset = node.ownTransform;
                if (own || offset) node.setAttribute('transform', own + offset);
                else node.removeAttribute('transform');
            }
        }

        hide(state) {
            state.late |= FAR;
            // Not measured yet (lazyLabelBounds.js), and outside the page it cannot be: drawn again when it is wanted
            if (state.drawnText && state.drawnText.__drawn) state.late |= LABEL;
            nodesOf(state).forEach((node) => node.remove());
            showOverlays(state, false);
        }

        /** Puts the nodes of a state into the page, behind the given node. Returns the last of them. */
        attach(state, after) {
            let last = after;
            for (const node of nodesOf(state)) {
                if (state.late & LABEL && state.drawnText && node === state.drawnText.node) continue;
                const next = last ? last.nextSibling : this.pane.firstChild;
                if (next !== node) this.pane.insertBefore(node, next);
                last = node;
            }
            return last;
        }

        show(state) {
            let i = state.order - 1;
            for (; i >= 0; i--) {
                const { late, shape } = this.flat[i];
                if (shape && !(late & FAR) && shape.node.parentNode === this.pane) break;
            }
            const before = i < 0 ? [] : nodesOf(this.flat[i]).filter((node) => node.parentNode === this.pane);
            this.attach(state, before[before.length - 1] || null);
            showOverlays(state, true);
        }

        /** After a change of the model: the nodes in the order of the cells. */
        arrange() {
            let last = null;
            for (const state of this.flat) if (state.shape && !(state.late & FAR)) last = this.attach(state, last);
        }

        /** Draws a state at the zoom of the moment and shows it. */
        paint(state, force) {
            if (state.invalid || !state.shape) return;
            const { late } = state;
            const all = force || state.blank;
            state.late = late & LABEL;
            state.blank = false;
            state.at = this.now;
            if (late & FAR) this.show(state);
            state.late = 0;
            quietly(this, () => {
                const renderer = this.graph.cellRenderer;
                redraw.call(renderer, state, all, true);
                if (late & LABEL && !all && !(state.late & LABEL)) renderer.redrawLabel(state, true);
            });
            this.place(state);
        }

        /** The label of a state that is hidden or too small to be shown, for its size. */
        completeLabel(state) {
            state.late &= ~LABEL;
            this.measureLabel(state, true);
        }

        measureLabel(state, force) {
            const old = state.drawnText && state.drawnText.node;
            if (old && !old.parentNode) this.pane.appendChild(old); // what is not in the page has no size
            quietly(this, () => redrawLabel.call(this.graph.cellRenderer, state, force));
            if (!state.drawnText) return;
            // A small text inside a scaled pane is measured far too large by the browser: undo the scale of the pane
            const { node } = state.drawnText;
            const own = this.base === this.now ? '' : matrix(between(this.now, this.base));
            if (own) node.setAttribute('transform', own + (node.ownTransform || ''));
            else if (!node.ownTransform) node.removeAttribute('transform');
            this.measured.push(state); // run() takes it out again
            this.schedule();
        }

        /** Somebody reads state.text of a state whose label is not drawn. One who reads many will read them all. */
        askedFor(state) {
            const now = performance.now();
            if (now - this.askedAt > 30) this.asked = 0; // the mouse passes over one after the other
            this.askedAt = now;
            this.asked += 1;
            if (this.asked < 20) this.completeLabel(state);
            else this.flat.forEach((other) => { if (other.late & LABEL && other.shape) this.completeLabel(other); });
        }

        /** Everything as it would be without this file: for exports and print. */
        settle() {
            for (const state of this.flat) {
                if (!state.shape || state.invalid) continue;
                if (state.late & FAR) {
                    state.shape.points = state.absolutePoints ? state.absolutePoints.slice() : null;
                    state.shape.bounds = state.absolutePoints ? null : new mxRectangle(state.x, state.y, state.width, state.height);
                    state.shape.scale = this.view.scale;
                    state.shape.updateBoundsFromPoints();
                    state.blank = true;
                    if (state.drawnText && !(state.late & LABEL)) this.measureLabel(state, false);
                } else if (state.at !== this.now || state.blank) this.paint(state);
                if (state.late & LABEL) this.completeLabel(state);
            }
            // Measured in one go: the print preview asks for one box after the other while it draws
            this.flat.forEach(({ drawnText }) => drawnText && drawnText.boundingBox);
        }

        schedule() {
            if (!this.frame) this.frame = requestAnimationFrame(this.run);
        }

        /** What is to be hidden, and what is to be drawn: first what is on the screen, then around it. */
        sort() {
            const { region, now, seen } = this;
            const [first, stale, around] = [[], [], []];
            const away = [];
            for (const state of this.flat) {
                if (!state.shape) continue;
                const far = state.late & FAR;
                if (!meets(state, region)) {
                    if (!far) away.push(state);
                    continue;
                }
                if (!far && !state.blank && state.at === now) continue;
                if (!meets(state, seen)) around.push(state);
                else (far || state.blank ? first : stale).push(state);
            }
            away.forEach((state) => this.hide(state)); // now: meets() may have to measure a label, in one go
            const few = stale.length <= FEW;
            this.todo = few ? first.concat(stale) : first;
            this.later = few ? around : stale.concat(around);
        }

        /** From here on the pane is at the zoom of the moment again. */
        rebase() {
            this.base = this.now;
            for (const state of this.flat) if (state.shape && !(state.late & FAR)) this.place(state);
            this.scalePane();
        }

        /** Sets the region, and whether it is shown as one picture. Not switched to and fro at the border. */
        choose() {
            const most = this.overview ? 0.8 * MANY : MANY;
            this.overview = false;
            if (this.view.backgroundImage) { // it would lie above the picture
                this.look(MARGINS[1]);
                return;
            }
            const fits = MARGINS.some((margin) => {
                this.look(margin);
                if (this.flat.length <= most) return true;
                let n = 0;
                for (const state of this.flat) if (state.shape && meets(state, this.region) && ++n > most) return false;
                return true;
            });
            if (fits) return;
            this.overview = true;
            this.look();
        }

        /** Sketches of the given states within ms. Returns whether all are there. */
        sketch(states, ms, labels) {
            const start = performance.now();
            for (let i = 0; i < states.length; i++) {
                if (i % 8 === 0 && performance.now() - start > ms) return false;
                const state = states[i];
                if (!state.sketch) {
                    state.sketch = quietly(this, () => sketchOf(state, Recorder));
                    this.parts = null;
                }
                if (labels && !state.labelSketch) {
                    state.labelSketch = quietly(this, () => labelSketchOf(state, Recorder));
                    if (state.labelSketch.length) this.parts = null;
                }
            }
            return true;
        }

        /** The region as one picture. Until all cells have their sketch, what was there before stays, or a part is shown. */
        runOverview() {
            const { scale } = this.view;
            const wanted = [];
            const real = new Set(); // formatted texts
            for (const state of this.flat) {
                if (!state.shape || state.invalid || !meets(state, this.region)) continue;
                const seen = !isTiny(state, scale);
                if (seen && isFormatted(textOf(state), sizeOf(state))) real.add(state);
                const labels = seen && !state.labelSketch && !real.has(state);
                if (!state.sketch || labels) wanted.push([state, labels]);
            }
            const withLabels = wanted.filter(([, labels]) => labels).map(([state]) => state);
            const all = this.sketch(wanted.filter(([, labels]) => !labels).map(([state]) => state), 60, false) && this.sketch(withLabels, 60, true);
            const { picture } = this;
            const inPage = this.flat.some((state) => state.shape && !(state.late & FAR) && !real.has(state));
            if (all || !picture.shown && !inPage) {
                if (!this.parts) {
                    const drawn = [];
                    for (const state of this.flat) {
                        if (state.sketch) drawn.push(state.sketch);
                        if (state.labelSketch) drawn.push(state.labelSketch);
                    }
                    this.parts = partsOf(drawn, () => new Path2D());
                }
                picture.draw(this.parts, this.now, this.region, TINY);
                this.putPicture();
            }
            if (!all) {
                this.schedule();
                return;
            }
            this.drawAgain = false;
            for (const state of this.flat) if (state.shape && !(state.late & FAR) && !real.has(state)) this.hide(state);
            if (this.base !== this.now) this.rebase();
            real.forEach((state) => { if (state.late & FAR || state.blank || state.at !== this.now) this.paint(state); });
        }

        /** Sketches ahead of time, while nothing else happens: the first look from afar is there at once. */
        prepare() {
            if (this.ahead || this.allSketched || this.flat.length <= MANY || typeof requestIdleCallback !== 'function') return;
            const missing = this.flat.filter((state) => state.shape && !state.sketch);
            this.allSketched = !missing.length;
            if (this.allSketched) return;
            const go = (idle) => {
                this.ahead = 0;
                if (largeView(this.view) !== this || this.pass) return;
                const quiet = performance.now() - this.lastInput > 500;
                if (quiet) {
                    let i = 0;
                    for (; i < missing.length && idle.timeRemaining() > 4; i++) if (missing[i].shape && !missing[i].invalid) this.sketch([missing[i]], 10, false);
                    missing.splice(0, i);
                }
                if (missing.length) this.ahead = requestIdleCallback(go);
            };
            this.ahead = requestIdleCallback(go);
        }

        run() {
            this.frame = 0;
            if (largeView(this.view) !== this) return;
            if (this.graph.model.updateLevel > 0) { // in the middle of a change: when it is done
                this.schedule();
                return;
            }
            // Labels that were drawn for their size only
            const only = this.measured.filter((state) => state.drawnText && (state.late & FAR || isTiny(state, this.view.scale)));
            only.forEach((state) => state.drawnText.boundingBox);
            only.forEach((state) => state.drawnText.node.remove());
            this.measured = [];
            if (this.moved || this.isNearEnd()) {
                this.moved = false;
                this.choose();
                this.drawAgain = true;
                if (!this.overview) {
                    this.sort();
                    if (this.base !== this.now) this.rebase();
                }
            }
            if (this.overview) {
                this.todo = this.later = [];
                if (this.drawAgain) this.runOverview();
                if (!this.frame) this.prepare();
                return;
            }
            const start = performance.now();
            const work = (list, ms) => {
                let i = 0;
                for (; i < list.length && (i % 8 || performance.now() - start < ms); i++) {
                    const state = list[i];
                    if (state.late & FAR || state.blank || state.at !== this.now) this.paint(state);
                }
                return i < list.length ? list.slice(i) : [];
            };
            const busy = start - this.lastInput < 250;
            this.todo = work(this.todo, 60);
            if (!this.todo.length) this.later = work(this.later, busy ? 10 : 40);
            if (!this.todo.length) this.picture.show(false);
            if (this.todo.length || this.later.length) this.schedule();
            else this.prepare();
        }

        /** The preview of a zoom scales the pane as well: both in one, around the point under the mouse. */
        wrapZoom() {
            const { graph } = this;
            const { lazyZoom } = graph;
            if (!lazyZoom || lazyZoom.large) return;
            const w = this;
            graph.lazyZoom = function (zoomIn, centred, delay) {
                if (!largeView(this.view)) return lazyZoom.apply(this, arguments);
                w.lastInput = performance.now();
                // Two fingers on a touch screen may rest: that zoom keeps its time
                const fingers = delay == null && w.lastInput - w.lastWheel > 50;
                const result = lazyZoom.call(this, zoomIn, centred, fingers ? delay : Math.min(delay == null ? ZOOM_DELAY : delay, ZOOM_DELAY));
                const { style } = w.pane;
                if (!style.transform) return result;
                const f = this.cumulativeZoomFactor;
                const [ox, oy] = style.transformOrigin.split(' ').map(parseFloat);
                w.putPicture(f, ox, oy);
                if (w.base !== w.now) {
                    const [k, dx, dy] = between(w.base, w.now);
                    style.transformOrigin = '0px 0px';
                    style.transform = matrix([f * k, f * dx + ox * (1 - f), f * dy + oy * (1 - f)]);
                }
                return result;
            };
            graph.lazyZoom.large = true;
        }
    }

    // ----- validation: the geometry at 100 %, then the states at the zoom of the view

    /** The record of the view, on or off as its diagram is large or not. */
    function recordOf(view) {
        const { graph } = view;
        const editor = graph.container && graph.lazyZoom && !graph.useCssTransforms && !graph.lightbox && graph.dialect === mxConstants.DIALECT_SVG;
        let w = views.get(view);
        if (w && (graph.container !== w.container || view.states !== w.states || view.drawPane !== w.pane)) return null; // printing
        const large = editor && view.isRendering() !== false && Object.keys(graph.model.cells || {}).length >= CELLS;
        if (!w) {
            if (!large) return null;
            views.set(view, w = new LargeView(view));
        }
        if (large && !w.on) {
            // What is drawn so far was not drawn by this file: work everything out again
            Object.assign(w, { on: true, flat: [], now: null, base: null, region: null, whole: false });
            view.states.visit((_, state) => { state.invalid = true; });
        } else if (!large && w.on) {
            w.settle();
            w.flat.forEach((state) => {
                if (state.shape && !state.invalid) w.paint(state, true);
            });
            w.arrange();
            w.picture.show(false);
            w.overview = false;
            w.base = w.now;
            w.flat.forEach((state) => w.place(state));
            w.scalePane();
            w.on = false;
        }
        w.wrapZoom();
        return w.on ? w : null;
    }

    const validate = View.prototype.validate;
    View.prototype.validate = function (cell) {
        const w = this.onlyScaled || cell ? largeView(this) : recordOf(this);
        if (!w || w.pass) return validate.apply(this, arguments);
        if (cell) return this.validate(); // the units of all have to be right: whatever is invalid is done
        const { scale, translate } = this;
        w.pass = { scale, translate, touched: [], handlers: [], only: !!this.onlyScaled };
        try {
            return validate.apply(this, arguments);
        } finally {
            if (w.pass) { // it broke off
                w.pass = null;
                this.scale = scale;
                this.translate = translate;
                w.whole = false;
            }
        }
    };

    const isRootPass = (view, w, cell) => w && w.pass && cell === (view.currentRoot || view.graph.model.root);

    const validateCell = View.prototype.validateCell;
    View.prototype.validateCell = function (cell) {
        const w = largeView(this);
        if (w && w.pass && !w.pass.begun && isRootPass(this, w, cell)) {
            w.pass.begun = true;
            if (w.pass.only) return cell;
            w.flat.forEach(loadUnit);
            this.scale = 1;
            this.translate = new mxPoint(0, 0);
        }
        return validateCell.apply(this, arguments);
    };

    const validateCellState = View.prototype.validateCellState;
    View.prototype.validateCellState = function (cell) {
        const w = largeView(this);
        if (w && w.pass && w.pass.only) return this.getState(cell);
        return validateCellState.apply(this, arguments);
    };

    /** The box of all shapes and labels at 100 %. Only labels that could reach beyond the shapes are drawn for their size. */
    function boundsOf(w) {
        const { s, x: tx, y: ty } = w.now;
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        const add = (x, y, width, height) => {
            if (!(width >= 0 && height >= 0)) return;
            if (x < x0) x0 = x;
            if (y < y0) y0 = y;
            if (x + width > x1) x1 = x + width;
            if (y + height > y1) y1 = y + height;
        };
        const addText = (state) => {
            const box = state.drawnText && state.drawnText.boundingBox;
            if (box) add(box.x / s - tx, box.y / s - ty, box.width / s, box.height / s);
        };
        const open = [];
        for (const state of w.flat) {
            const { box } = state.unit;
            if (box && state.shape) add(box.x, box.y, box.width, box.height);
            if (state.late & LABEL) open.push(state);
            else addText(state);
        }
        for (const state of open) {
            const { cell, unit: u, style } = state;
            const text = w.graph.getLabel(cell);
            if (!state.shape || !text || !(cell.edge || cell.vertex)) continue;
            const [width, height] = typeof text === 'string' ? roomFor(text, Number(style.fontSize) || 11) : [2000, 2000];
            const [x, y] = cell.edge ? [u.ox, u.oy] : [u.x + u.ox, u.y + u.oy];
            const [ew, eh] = cell.edge ? [0, 0] : [u.w, u.h];
            if (x - width >= x0 && y - height >= y0 && x + ew + width <= x1 && y + eh + height <= y1) continue;
            w.completeLabel(state);
            addText(state);
        }
        return x1 >= x0 ? { x: x0, y: y0, width: x1 - x0, height: y1 - y0 } : null;
    }

    const getBoundingBox = View.prototype.getBoundingBox;
    View.prototype.getBoundingBox = function (state) {
        const w = largeView(this);
        if (!w || !w.pass || !w.pass.begun || state && !isRootPass(this, w, state.cell)) return getBoundingBox.apply(this, arguments);
        const { pass } = w;
        w.pass = null;
        this.scale = pass.scale;
        this.translate = pass.translate;
        if (!state) {
            w.flat = [];
            w.whole = false;
            return null;
        }
        if (!pass.only) {
            pass.touched.forEach((own) => {
                takeUnit(own);
                own.sketch = own.labelSketch = null;
            });
            w.parts = null;
            w.allSketched = false;
            // The cells in the order in which they are drawn
            w.flat = [];
            const { model } = this.graph;
            const collect = (cell) => {
                const own = this.states.get(cell);
                if (own) {
                    if (!own.unit) takeUnit(own);
                    own.order = w.flat.length;
                    w.flat.push(own);
                }
                const children = model.getChildCount(cell);
                for (let i = 0; i < children; i++) collect(model.getChildAt(cell, i));
            };
            collect(state.cell);
        }
        w.putAll();
        w.whole = true;
        w.moved = true;
        if (!pass.only) {
            pass.handlers.forEach((own) => this.graph.selectionCellsHandler.updateHandler(own));
            if (!w.region) w.look();
            // Changes on the screen are there at once; many of them, or those elsewhere, when their turn comes
            const start = performance.now();
            for (const own of pass.touched) {
                if (own.invalid || !own.shape) continue;
                own.late |= LABEL;
                if (w.overview || !meets(own, w.region)) w.hide(own);
                else if (performance.now() - start < 150) w.paint(own, own.forced);
                else own.blank = true;
                own.forced = false;
            }
            w.arrange();
            w.bounds = boundsOf(w);
        }
        w.schedule();
        const { bounds: b } = w;
        const { s, x, y } = w.now;
        return b && new mxRectangle(s * (b.x + x), s * (b.y + y), s * b.width, s * b.height);
    };

    const validateBackgroundStyles = View.prototype.validateBackgroundStyles;
    View.prototype.validateBackgroundStyles = function () {
        validateBackgroundStyles.apply(this, arguments);
        const w = views.get(this);
        if (w && this.graph.container === w.container) w.picture.takeGround(!!this.backgroundPageShape);
    };

    const viewStateChanged = View.prototype.viewStateChanged;
    View.prototype.viewStateChanged = function () {
        const w = largeView(this);
        if (!w || w.pass || !w.whole || this.graph.model.updateLevel > 0 || w.flat.some((state) => state.invalid)) return viewStateChanged.apply(this, arguments);
        this.onlyScaled = true;
        try {
            this.validate();
        } finally {
            this.onlyScaled = false;
        }
        this.graph.sizeDidChange();
        w.sizePage();
        return undefined;
    };

    const stateValidated = View.prototype.stateValidated;
    View.prototype.stateValidated = function () {
        const w = largeView(this);
        if (!w || !w.pass) stateValidated.apply(this, arguments); // else arrange() does it, for what is in the page
    };

    const removeState = View.prototype.removeState;
    View.prototype.removeState = function () {
        const state = removeState.apply(this, arguments);
        const w = state && views.get(this);
        if (w) w.whole = false;
        return state;
    };

    // ----- drawing

    Renderer.prototype.redraw = function (state, force, rendering) {
        const w = rendering == null || rendering ? largeView(state.view) : null;
        if (!w || !state.shape && !w.pass) return redraw.apply(this, arguments);
        if (w.quiet) return redraw.apply(this, arguments);
        if (w.pass) { // only the geometry, the style and the place among the others
            const changed = this.redrawShape(state, force, false);
            if (changed && state.shape) {
                const { shape } = state;
                shape.updateBoundsFromPoints();
                if (shape.visible && shape.checkBounds()) shape.updateBoundingBox();
                else shape.boundingBox = null; // as in mxShape.redraw()
                state.blank = true;
            }
            state.forced = state.forced || !!force;
            w.pass.touched.push(state);
            return undefined;
        }
        if (state.late & FAR && !meets(state, w.region)) state.blank = true;
        else w.paint(state, force);
        return undefined;
    };

    Renderer.prototype.redrawLabel = function (state) {
        const w = largeView(state.view);
        if (!w) return redrawLabel.apply(this, arguments);
        const node = state.drawnText && state.drawnText.node;
        if (state.late & FAR || isTiny(state, w.view.scale)) {
            state.late |= LABEL;
            if (node) node.remove();
            return undefined;
        }
        state.late &= ~LABEL;
        const behindShape = (own) => {
            const next = state.shape.node.nextSibling;
            if (next !== own) w.pane.insertBefore(own, next);
        };
        if (node && !node.parentNode) behindShape(node);
        redrawLabel.apply(this, arguments);
        const text = state.drawnText;
        if (text && text.node !== node) behindShape(text.node);
        return undefined;
    };

    const getShapesForState = Renderer.prototype.getShapesForState;
    Renderer.prototype.getShapesForState = function (state) {
        const w = largeView(state.view);
        return w ? quietly(w, () => getShapesForState.call(this, state)) : getShapesForState.apply(this, arguments);
    };

    const destroy = Renderer.prototype.destroy;
    Renderer.prototype.destroy = function (state) {
        state.late = 0;
        return destroy.apply(this, arguments);
    };

    /** A shape that is drawn by itself (a new colour, a picture that has loaded): at the zoom of the moment, or later. */
    const redrawShape = Shape.prototype.redraw;
    Shape.prototype.redraw = function () {
        const { state } = this;
        const w = state && state.shape === this ? largeView(state.view) : null;
        if (!w || w.quiet || w.pass) return redrawShape.apply(this, arguments);
        state.sketch = null;
        w.allSketched = false;
        if (w.overview) {
            w.drawAgain = true;
            w.schedule();
        }
        if (state.late & FAR) state.blank = true;
        else if (state.at !== w.now) w.paint(state, true);
        else redrawShape.apply(this, arguments);
        return undefined;
    };

    const createSvgCanvas = Shape.prototype.createSvgCanvas;
    Shape.prototype.createSvgCanvas = function () {
        const canvas = createSvgCanvas.apply(this, arguments);
        const { state, node } = this;
        const w = state && node && (state.shape === this || state.drawnText === this) ? largeView(state.view) : null;
        if (w) {
            node.ownTransform = node.getAttribute('transform') || '';
            if (state.at && state.at !== w.base) node.setAttribute('transform', matrix(between(state.at, w.base)) + node.ownTransform);
        }
        return canvas;
    };

    const updateHandler = SelectionHandler.prototype.updateHandler;
    SelectionHandler.prototype.updateHandler = function (state) {
        const w = largeView(state.view);
        if (w && w.pass) w.pass.handlers.push(state);
        else updateHandler.apply(this, arguments);
    };

    // ----- exports and print

    const complete = (graph) => {
        const w = graph && largeView(graph.view);
        if (w && w.whole) w.settle();
    };

    const drawState = ImageExport.prototype.drawState;
    ImageExport.prototype.drawState = function (state) {
        if (state) complete(state.view.graph);
        return drawState.apply(this, arguments);
    };

    const addGraphFragment = PrintPreview.prototype.addGraphFragment;
    PrintPreview.prototype.addGraphFragment = function () {
        complete(this.graph);
        return addGraphFragment.apply(this, arguments);
    };

    // ----- the cell under the mouse

    /** The cells in the picture get no events of their own. */
    const updateMouseEvent = Graph.prototype.updateMouseEvent;
    Graph.prototype.updateMouseEvent = function (me, name) {
        const result = updateMouseEvent.apply(this, arguments);
        const w = largeView(this.view);
        const moves = name === mxEvent.MOUSE_MOVE && this.panningHandler.active; // the view: no cell is wanted
        if (w && w.overview && !me.state && me.graphX != null && !moves && w.container.contains(me.getSource())) {
            const beside = (state, x, y) => !!state.absolutePoints && !isOnRoute(state.absolutePoints, x, y, this.tolerance + 0.5);
            me.state = this.view.getState(this.getCellAt(me.graphX, me.graphY, null, null, null, beside)) || null;
        }
        return result;
    };

    const getScaledCellAt = Graph.prototype.getScaledCellAt;
    Graph.prototype.getScaledCellAt = function (x, y, parent, vertices, edges, ignore) {
        const w = largeView(this.view);
        if (!w || !w.whole || parent && parent !== (this.getCurrentRoot() || this.model.root)) return getScaledCellAt.apply(this, arguments);
        const slack = this.tolerance + 1;
        for (let i = w.flat.length - 1; i > 0; i--) {
            const state = w.flat[i];
            const reach = state.style && Number(state.style.rotation) ? slack + Math.max(state.width, state.height) : slack;
            if (x < state.x - reach || y < state.y - reach || x > state.x + state.width + reach || y > state.y + state.height + reach) continue;
            const { cell } = state;
            if (!(edges !== false && cell.edge || vertices !== false && cell.vertex) || state.invalid) continue;
            if ((!ignore || !ignore(state, x, y)) && this.intersects(state, x, y) && this.isCellVisible(cell)) return cell;
        }
        return null;
    };
    return true;
}

/* global mxGraphView, mxCellState, mxCellRenderer, mxShape, Graph, mxImageExport, mxPrintPreview, mxSelectionCellsHandler,
   mxAbstractCanvas2D, mxMouseEvent, mxPoint, mxRectangle, mxEvent, mxConstants, mxUtils */
if (typeof mxGraphView !== 'undefined' && typeof Graph !== 'undefined') {
    install({
        View: mxGraphView, State: mxCellState, Renderer: mxCellRenderer, Shape: mxShape, Graph, ImageExport: mxImageExport,
        PrintPreview: mxPrintPreview, SelectionHandler: mxSelectionCellsHandler, AbstractCanvas: mxAbstractCanvas2D
    });
}
