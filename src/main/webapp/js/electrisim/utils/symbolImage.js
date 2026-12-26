/**
 * Images of diagram symbols that depend on more than the file in the cell style. The style, and with it the saved
 * diagram, keeps the plain image; transformerTerminalLabels.js exchanges it when the shape is painted.
 */

const UPRIGHT = '<g class="upright">';

/** The symbol files of images/electrical. */
export const isSymbolFile = (image) => /(?:^|\/)sym-[\w-]+\.svg$/.test(image || '');

/** IEC 60617 marks of the switch types of pandapower: circuit breaker, disconnector, load break switch, load switch. */
const SWITCH_MARKS = { CB: '', DS: '-ds', LBS: '-lbs', LS: '-ls' };

/** The symbol of a switch for its type and position, or null when the image is not a switch. */
export function switchImage(cell, image) {
    const m = /^(.*?)sym-switch(?:-(?:ds|lbs|ls))?(-closed)?\.svg$/.exec(image || '');
    if (!m) return null;
    const attr = (name) => String((cell && cell.value && cell.value.getAttribute && cell.value.getAttribute(name)) || '').trim();
    const position = attr('closed').toLowerCase();
    const closed = position ? position === 'true' : !!m[2];
    return `${m[1]}sym-switch${SWITCH_MARKS[attr('type').toUpperCase()] || ''}${closed ? '-closed' : ''}.svg`;
}

/**
 * How a shape is painted turned: angle in degrees after its flips (the order of mxSvgCanvas2D.rotate), and undo, the
 * SVG transform that turns a mark back around the origin; '' when there is nothing to undo.
 */
export function shapeTurn(shape) {
    let angle = Number(shape && shape.getShapeRotation && shape.getShapeRotation()) || 0;
    const [h, v] = [!!(shape && shape.flipH), !!(shape && shape.flipV)];
    if (h && v) angle += 180;
    else if (h || v) angle = -angle;
    angle = ((angle % 360) + 360) % 360;
    return { angle, undo: (angle ? `rotate(${-angle})` : '') + (h !== v ? `scale(${h ? '-1 1' : '1 -1'})` : '') };
}

/** The text of a symbol in another ink; every symbol is drawn in #000. */
export const inInk = (svg, ink) => (ink ? svg.replace(/#000\b/g, ink) : svg);

const files = new Map();        // address of a symbol -> its text once loaded, '' when that failed
const waiting = new Map();      // address -> what to do when it is loaded

/**
 * A symbol as it is needed on this canvas: its letters (the group "upright", around the origin) turned back by undo of
 * shapeTurn(), and in the ink of a dark theme. Null when the file can be shown as it is, or while it is loading, in
 * which case onLoad runs when it is there.
 */
export function adaptedImage(image, { undo = '', ink = '' }, onLoad) {
    if ((!undo && !ink) || !isSymbolFile(image)) return null;
    if (files.has(image)) {
        const svg = files.get(image);
        if (!svg || (!ink && !svg.includes(UPRIGHT))) return null;
        const turned = undo ? svg.replace(UPRIGHT, `<g class="upright" transform="${undo}">`) : svg;
        return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(inInk(turned, ink));
    }
    if (waiting.has(image)) {
        waiting.get(image).push(onLoad);
        return null;
    }
    waiting.set(image, [onLoad]);
    fetch(image)
        .then((r) => (r.ok ? r.text() : ''))
        .catch(() => '')
        .then((svg) => {
            files.set(image, svg);
            const todo = waiting.get(image);
            waiting.delete(image);
            if (svg) todo.forEach((f) => f && f());
        });
    return null;
}
