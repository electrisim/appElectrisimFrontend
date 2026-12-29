/**
 * The picture of a large diagram that is seen from afar (largeDiagrams.js): thousands of cells on the screen at once.
 *
 * Tens of thousands of SVG parts take the browser a good part of a second at every change. Here each cell is painted once
 * by its own shape, not into the page but into a recorder: its sketch, the lines, areas, pictures and texts at 100 %.
 * The sketches are then drawn on one canvas, lines of the same look together, which takes milliseconds at every zoom.
 */

const TILE = 6000; // side of the squares, in diagram units, by which the lines are filed
const SMALL = 12; // diagram units: an area below that (a connection point, an arrow head) hides nothing that matters
const LEAST = 0.4; // px: what is smaller is left out
const DOTS = 12e6; // of the canvas

/** Text of an HTML label. Nothing in it is run or loaded. */
const plain = new Map();
function plainText(html) {
    if (!/[<&]/.test(html)) return html;
    if (!plain.has(html)) {
        if (plain.size > 5000) plain.clear();
        const { body } = new DOMParser().parseFromString(html.replace(/<br\s*\/?>|<\/(?:div|p|h\d|li|tr)>/gi, '$&\n'), 'text/html');
        plain.set(html, body.textContent.replace(/\n+$/, ''));
    }
    return plain.get(html);
}

const times = ([a, b, c, d, e, f], [g, h, i, j, k, l]) => [a * g + c * h, b * g + d * h, a * i + c * j, b * i + d * j, a * k + c * l + e, b * k + d * l + f];

/** The recorder: what a shape may call of mxSvgCanvas2D. */
export function recorderOf(AbstractCanvas) {
    return class Recorder extends AbstractCanvas {
        constructor() {
            super();
            this.items = [];
            this.turn = null;
            this.turns = [];
        }

        format(v) { return Number(v); }

        save() {
            super.save();
            this.turns.push(this.turn);
        }

        restore() {
            super.restore();
            if (this.turns.length) this.turn = this.turns.pop();
        }

        rotate(theta, flipH, flipV, cx, cy) {
            const { dx, dy, scale } = this.state;
            const [x, y] = [(cx + dx) * scale, (cy + dy) * scale];
            const add = (m) => { this.turn = this.turn ? times(this.turn, m) : m; };
            let angle = Number(theta) || 0;
            if (flipH && flipV) angle += 180;
            else if (flipH || flipV) {
                add(flipH ? [-1, 0, 0, 1, 2 * x, 0] : [1, 0, 0, -1, 0, 2 * y]);
                angle = -angle;
            }
            if (angle % 360) {
                const [c, s] = [Math.cos(angle * Math.PI / 180), Math.sin(angle * Math.PI / 180)];
                add([c, s, -s, c, x - c * x + s * y, y - s * x - c * y]);
            }
        }

        rect(x, y, w, h) {
            this.begin();
            this.moveTo(x, y);
            this.lineTo(x + w, y);
            this.lineTo(x + w, y + h);
            this.lineTo(x, y + h);
            this.close();
        }

        roundrect(x, y, w, h, rx, ry) {
            this.begin();
            this.moveTo(x + rx, y);
            this.lineTo(x + w - rx, y);
            this.quadTo(x + w, y, x + w, y + ry);
            this.lineTo(x + w, y + h - ry);
            this.quadTo(x + w, y + h, x + w - rx, y + h);
            this.lineTo(x + rx, y + h);
            this.quadTo(x, y + h, x, y + h - ry);
            this.lineTo(x, y + ry);
            this.quadTo(x, y, x + rx, y);
            this.close();
        }

        ellipse(x, y, w, h) {
            const k = 0.5522848;
            const [rx, ry, cx, cy] = [w / 2, h / 2, x + w / 2, y + h / 2];
            this.begin();
            this.moveTo(cx + rx, cy);
            this.curveTo(cx + rx, cy + k * ry, cx + k * rx, cy + ry, cx, cy + ry);
            this.curveTo(cx - k * rx, cy + ry, cx - rx, cy + k * ry, cx - rx, cy);
            this.curveTo(cx - rx, cy - k * ry, cx - k * rx, cy - ry, cx, cy - ry);
            this.curveTo(cx + k * rx, cy - ry, cx + rx, cy - k * ry, cx + rx, cy);
            this.close();
        }

        /** The path with its turns, and its box. */
        ops() {
            const { path, turn } = this;
            const ops = [];
            let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
            for (let i = 0; i < (path || []).length;) {
                if (typeof path[i] === 'string') ops.push(path[i++]);
                else {
                    let [x, y] = [path[i++], path[i++]];
                    if (turn) [x, y] = [turn[0] * x + turn[2] * y + turn[4], turn[1] * x + turn[3] * y + turn[5]];
                    ops.push(x, y);
                    if (x < x0) x0 = x;
                    if (x > x1) x1 = x;
                    if (y < y0) y0 = y;
                    if (y > y1) y1 = y;
                }
            }
            return x1 >= x0 ? { ops, box: [x0, y0, x1, y1] } : null;
        }

        stroke() {
            const s = this.state;
            const drawn = s.strokeColor && this.ops();
            if (!drawn) return;
            const width = s.strokeWidth * s.scale;
            const dash = s.dashed ? s.dashPattern.split(' ').map((v) => Number(v) * (s.fixDash ? 1 : s.strokeWidth) * s.scale).join(' ') : '';
            this.items.push({ kind: 'stroke', key: `s|${s.strokeColor}|${width}|${dash}|${s.alpha * s.strokeAlpha}`, color: s.strokeColor, alpha: s.alpha * s.strokeAlpha, width, dash, ...drawn });
        }

        fill() {
            const s = this.state;
            const drawn = s.fillColor && this.ops();
            if (drawn) this.items.push({ kind: 'fill', key: `f|${s.fillColor}|${s.alpha * s.fillAlpha}`, color: s.fillColor, alpha: s.alpha * s.fillAlpha, ...drawn });
        }

        fillAndStroke() {
            this.fill();
            this.stroke();
        }

        image(x, y, w, h, src, aspect) {
            if (!src) return;
            const { dx, dy, scale, alpha, fillAlpha } = this.state;
            const [px, py, pw, ph] = [(x + dx) * scale, (y + dy) * scale, w * scale, h * scale];
            this.items.push({
                kind: 'image', key: 'i', src: this.converter ? this.converter.convert(src) : src, own: src, aspect: aspect !== false, x: px, y: py, w: pw, h: ph,
                alpha: alpha * fillAlpha, turn: this.turn, box: [px - ph, py - pw, px + pw + ph, py + ph + pw]
            });
        }

        text(x, y, w, h, value, align, valign, wrap, format, overflow, clip, rotation) {
            const { dx, dy, scale, alpha, fontSize, fontFamily, fontColor, fontStyle } = this.state;
            const text = typeof value === 'string' ? (format === 'html' ? plainText(value) : value) : value && value.textContent;
            if (!text || !text.trim()) return;
            const at = { x: (x + dx) * scale, y: (y + dy) * scale };
            const reach = text.length * fontSize;
            this.items.push({
                kind: 'text', key: 't', lines: text.split('\n'), ...at, align, valign, rotation: Number(rotation) || 0, color: fontColor || '#000000', alpha, size: fontSize * scale,
                font: `${fontStyle & 2 ? 'italic ' : ''}${fontStyle & 1 ? 'bold ' : ''}${fontSize * scale}px ${fontFamily}`,
                box: [at.x - reach, at.y - reach, at.x + reach, at.y + reach]
            });
        }
    };
}

/** What the shape of a state paints, at 100 % without translation. The state may be at any zoom. */
export function sketchOf(state, Recorder) {
    const { shape, view } = state;
    const recorder = new Recorder();
    recorder.translate(-view.translate.x, -view.translate.y);
    recorder.scale(1 / view.scale);
    const { shapePointerEvents, stencilPointerEvents, bounds, points, scale } = shape;
    shape.shapePointerEvents = shape.stencilPointerEvents = false; // else it adds a part to the page
    shape.points = state.absolutePoints ? state.absolutePoints.slice() : null;
    shape.bounds = state.absolutePoints ? null : new mxRectangle(state.x, state.y, state.width, state.height);
    shape.scale = view.scale;
    shape.updateBoundsFromPoints();
    try {
        if (shape.visible !== false && shape.checkBounds()) {
            recorder.save();
            shape.beforePaint(recorder);
            shape.paint(recorder);
            shape.afterPaint(recorder);
            recorder.restore();
        }
    } catch (e) {
        // One odd shape must not cost the picture: it shows what it has drawn until then
    } finally {
        Object.assign(shape, { shapePointerEvents, stencilPointerEvents, bounds, points, scale });
    }
    const { items } = recorder;
    const picture = items.find((item) => item.kind === 'image');
    items.image = picture ? picture.own : null; // see transformerTerminalLabels.js
    return items;
}

/** What a label paints, at 100 %: without a place in the page. */
export function labelSketchOf(state, Recorder) {
    const { view, drawnText } = state;
    const renderer = view.graph.cellRenderer;
    const value = renderer.getLabelValue(state);
    if (!value) return [];
    const recorder = new Recorder();
    recorder.translate(-view.translate.x, -view.translate.y);
    recorder.scale(1 / view.scale);
    const init = Object.getOwnPropertyDescriptor(renderer, 'initializeLabel');
    renderer.initializeLabel = (_, text) => { text.node = document.createElementNS('http://www.w3.org/2000/svg', 'g'); };
    try {
        state.drawnText = null;
        renderer.createLabel(state, value);
        const text = state.drawnText;
        if (!text) return [];
        text.scale = view.scale;
        text.bounds = renderer.getLabelBounds(state);
        renderer.resolveColor(state, 'color', 'fontColor');
        text.paint(recorder);
        return recorder.items;
    } catch (e) {
        return [];
    } finally {
        state.drawnText = drawnText;
        if (init) Object.defineProperty(renderer, 'initializeLabel', init);
        else delete renderer.initializeLabel;
    }
}

const STEPS = { M: 2, L: 2, Q: 4, C: 6, Z: 0 };

/** Adds the lines of one sketch to a path. closePath() is not used: its time grows with all that is in the path already. */
function trace(path, ops) {
    let start = 0;
    for (let i = 0; i < ops.length;) {
        const op = ops[i++];
        if (op === 'M') {
            path.moveTo(ops[i], ops[i + 1]);
            start = i;
        }
        else if (op === 'L') path.lineTo(ops[i], ops[i + 1]);
        else if (op === 'Q') path.quadraticCurveTo(ops[i], ops[i + 1], ops[i + 2], ops[i + 3]);
        else if (op === 'C') path.bezierCurveTo(ops[i], ops[i + 1], ops[i + 2], ops[i + 3], ops[i + 4], ops[i + 5]);
        else path.lineTo(ops[start], ops[start + 1]);
        i += STEPS[op] || 0;
    }
}

/**
 * The sketches in the order of the cells, lines and areas of one look in one part. An area hides what was drawn before
 * it: what follows it is not joined with that.
 * @returns {Array<{ item, path, items, box }>}
 */
export function partsOf(sketches, newPath) {
    const parts = [];
    let open = new Map();
    for (const items of sketches) {
        for (const item of items) {
            const { kind, key, box } = item;
            if (kind === 'fill' && Math.max(box[2] - box[0], box[3] - box[1]) > SMALL) open = new Map();
            const place = `${key}|${Math.floor(box[0] / TILE)}|${Math.floor(box[1] / TILE)}|${kind === 'fill' && Math.max(box[2] - box[0], box[3] - box[1]) <= SMALL ? 'dot' : ''}`;
            let part = open.get(place);
            if (!part) {
                part = { item, path: kind === 'stroke' || kind === 'fill' ? newPath() : null, items: [], box: box.slice(), reach: 0 };
                open.set(place, part);
                parts.push(part);
            }
            if (part.path) trace(part.path, item.ops);
            else part.items.push(item);
            part.box = [Math.min(part.box[0], box[0]), Math.min(part.box[1], box[1]), Math.max(part.box[2], box[2]), Math.max(part.box[3], box[3])];
            part.reach = Math.max(part.reach, box[2] - box[0], box[3] - box[1]);
        }
    }
    return parts;
}

export class Picture {
    /** @param {function} changed runs when an image has loaded that is missing in the picture */
    constructor(container, before, changed) {
        const frame = document.createElement('div'); // as large as the diagram: the picture must not add to what can be scrolled
        frame.className = 'esim-overview';
        frame.style.cssText = 'position:absolute;left:0;top:0;overflow:hidden;pointer-events:none;display:none';
        const canvas = document.createElement('canvas');
        canvas.style.cssText = 'position:absolute;left:0;top:0;transform-origin:0 0';
        // The graphics card was reset (sleep, a new driver): what was drawn is gone, the small images as well
        canvas.addEventListener('contextrestored', () => {
            this.sprites.clear();
            this.changed();
        });
        frame.appendChild(canvas);
        container.insertBefore(frame, before);
        Object.assign(this, { container, page: before, frame, canvas, changed, turned: () => {}, at: null, region: null, images: new Map(), sprites: new Map(), size: 0, shown: false });
    }

    show(on) {
        if (this.shown === on) return;
        this.shown = on;
        this.frame.style.display = on ? '' : 'none';
        if (!on) this.canvas.width = this.canvas.height = 0; // gives the memory back
        if (!on) this.at = null;
        this.turned();
    }

    /**
     * Without page view the grid and the colour of the ground are those of the SVG, which lies above the picture and would
     * cover it. While the picture is shown, its frame has them. Runs after the editor has set them on the SVG.
     */
    takeGround(hasPage) {
        const names = ['backgroundColor', 'backgroundImage', 'backgroundPosition'];
        const [from, to] = [this.page.style, this.frame.style];
        const take = this.shown && !hasPage;
        names.forEach((name) => { to[name] = take ? from[name] : ''; });
        if (take) {
            from.backgroundColor = 'transparent';
            from.backgroundImage = 'none';
        }
    }

    place(transform) {
        const { style } = this.page;
        this.frame.style.width = `max(100%, ${style.minWidth || '0px'})`;
        this.frame.style.height = `max(100%, ${style.minHeight || '0px'})`;
        this.canvas.style.transform = transform;
    }

    /** Half the room around the screen that the canvas may have on this display. */
    static margin(width, height, ratio, wanted) {
        const room = Math.sqrt(DOTS / (width * height * ratio * ratio));
        return Math.max(0, Math.min(wanted, (room - 1) / 2));
    }

    /** An image in the size in which it is seen: an SVG file would be drawn anew each time. */
    sprite(src, w, h) {
        let image = this.images.get(src);
        if (!image) {
            image = new Image();
            image.onload = () => this.changed();
            image.src = src;
            this.images.set(src, image);
        }
        if (!image.complete || !image.naturalWidth) return null;
        const [pw, ph] = [Math.max(1, Math.ceil(w)), Math.max(1, Math.ceil(h))];
        const key = `${pw}x${ph}|${src}`;
        let sprite = this.sprites.get(key);
        if (!sprite) {
            if (this.sprites.size > 400) this.sprites.clear();
            sprite = document.createElement('canvas');
            sprite.width = pw;
            sprite.height = ph;
            sprite.getContext('2d').drawImage(image, 0, 0, pw, ph);
            this.sprites.set(key, sprite);
        }
        return sprite;
    }

    drawImage(ctx, item, f, ox, oy) {
        let { x, y, w, h } = item;
        const image = this.images.get(item.src);
        if (item.aspect && image && image.naturalWidth && image.naturalHeight) {
            const k = Math.min(w / image.naturalWidth, h / image.naturalHeight);
            const [iw, ih] = [k * image.naturalWidth, k * image.naturalHeight];
            [x, y, w, h] = [x + (w - iw) / 2, y + (h - ih) / 2, iw, ih];
        }
        const sprite = this.sprite(item.src, w * f, h * f);
        if (!sprite) return;
        ctx.globalAlpha = item.alpha;
        if (item.turn) {
            const [a, b, c, d, e, g] = item.turn;
            ctx.setTransform(f * a, f * b, f * c, f * d, f * e + ox, f * g + oy);
            ctx.drawImage(sprite, x, y, w, h);
        } else {
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.drawImage(sprite, x * f + ox, y * f + oy, w * f, h * f);
        }
    }

    drawText(ctx, item) {
        ctx.save();
        ctx.translate(item.x, item.y);
        if (item.rotation) ctx.rotate(item.rotation * Math.PI / 180);
        ctx.globalAlpha = item.alpha;
        ctx.fillStyle = item.color;
        ctx.font = item.font;
        ctx.textAlign = item.align === 'left' || item.align === 'right' ? item.align : 'center';
        ctx.textBaseline = 'middle';
        const step = 1.2 * item.size;
        const { length } = item.lines;
        const top = item.valign === 'top' ? 0 : item.valign === 'bottom' ? -length * step : -length * step / 2;
        item.lines.forEach((line, i) => ctx.fillText(line, 0, top + (i + 0.5) * step));
        ctx.restore();
    }

    /** Draws the parts that meet the region, at the zoom `at`. */
    draw(parts, at, region, least) {
        const { canvas } = this;
        const ratio = window.devicePixelRatio || 1;
        const [width, height] = [Math.ceil((region.x1 - region.x0) * ratio), Math.ceil((region.y1 - region.y0) * ratio)];
        this.show(true);
        canvas.width = width; // also clears it
        canvas.height = height;
        canvas.style.width = `${width / ratio}px`;
        canvas.style.height = `${height / ratio}px`;
        const ctx = canvas.getContext('2d');
        const f = at.s * ratio;
        const [ox, oy] = [(at.s * at.x - region.x0 + 0.5) * ratio, (at.s * at.y - region.y0 + 0.5) * ratio];
        const seen = [region.x0 / at.s - at.x, region.y0 / at.s - at.y, region.x1 / at.s - at.x, region.y1 / at.s - at.y];
        const meets = (box, room) => box[0] - room <= seen[2] && box[2] + room >= seen[0] && box[1] - room <= seen[3] && box[3] + room >= seen[1];
        for (const { item, path, items, box, reach } of parts) {
            if (!meets(box, 5) || reach * at.s < LEAST) continue;
            if (path) {
                ctx.setTransform(f, 0, 0, f, ox, oy);
                ctx.globalAlpha = item.alpha;
                if (item.kind === 'fill') {
                    if (item.box[2] - item.box[0] <= SMALL && reach * at.s < 1.2) continue; // connection points
                    ctx.fillStyle = item.color;
                    ctx.fill(path);
                } else {
                    ctx.strokeStyle = item.color;
                    ctx.lineWidth = Math.max(1 / at.s, item.width);
                    ctx.setLineDash(item.dash ? item.dash.split(' ').map(Number) : []);
                    ctx.stroke(path);
                }
            } else if (item.kind === 'image') {
                for (const one of items) if (meets(one.box, 0)) this.drawImage(ctx, one, f, ox, oy);
            } else {
                ctx.setTransform(f, 0, 0, f, ox, oy);
                for (const one of items) if (one.size * at.s >= least && meets(one.box, 0)) this.drawText(ctx, one);
            }
        }
        Object.assign(this, { at, region });
    }
}
