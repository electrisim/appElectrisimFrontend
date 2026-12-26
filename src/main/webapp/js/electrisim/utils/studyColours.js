/**
 * Colours in which studies draw busbars, lines and transformers, and how to recognise them in a diagram: the diagram takes
 * them back before the next study (shortCircuitDiagramColour.js) and shows voltage levels when there are none
 * (diagramColours.js).
 */

function toHex2(v) {
    const s = Math.max(0, Math.min(255, Math.round(v))).toString(16);
    return s.length < 2 ? '0' + s : s;
}

function rgbHex(r, g, b) {
    return '#' + toHex2(r) + toHex2(g) + toHex2(b);
}

/** Same green → amber → red scale as load-flow line loading. */
export function dutyColor(percent) {
    const p = Number(percent);
    if (!Number.isFinite(p)) return null;
    const stops = [
        [0, [46, 125, 50]],
        [60, [249, 168, 37]],
        [85, [239, 108, 0]],
        [100, [198, 40, 40]]
    ];
    if (p <= stops[0][0]) return rgbHex(stops[0][1][0], stops[0][1][1], stops[0][1][2]);
    const last = stops[stops.length - 1];
    if (p >= last[0]) return rgbHex(last[1][0], last[1][1], last[1][2]);
    for (let i = 1; i < stops.length; i++) {
        if (p <= stops[i][0]) {
            const lo = stops[i - 1];
            const hi = stops[i];
            const t = (p - lo[0]) / (hi[0] - lo[0]);
            return rgbHex(
                lo[1][0] + (hi[1][0] - lo[1][0]) * t,
                lo[1][1] + (hi[1][1] - lo[1][1]) * t,
                lo[1][2] + (hi[1][2] - lo[1][2]) * t
            );
        }
    }
    return rgbHex(last[1][0], last[1][1], last[1][2]);
}

const GRADIENT_SAMPLES = [];
for (let p = 0; p <= 140; p += 1) GRADIENT_SAMPLES.push(dutyColor(p));

function parseHex(color) {
    const m = String(color || '').trim().match(/^#?([0-9a-f]{6})$/i);
    if (!m) return null;
    const h = m[1];
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

function nearGradient(color) {
    const rgb = parseHex(color);
    if (!rgb) return false;
    for (let i = 0; i < GRADIENT_SAMPLES.length; i++) {
        const g = parseHex(GRADIENT_SAMPLES[i]);
        const d = Math.abs(rgb[0] - g[0]) + Math.abs(rgb[1] - g[1]) + Math.abs(rgb[2] - g[2]);
        if (d <= 8) return true;
    }
    return false;
}

/** True for strokes written by load flow or by this short-circuit colouring. */
export function isAnalysisStroke(color) {
    const c = String(color || '').trim().toLowerCase();
    if (!c || c === 'none') return false;
    if (c === 'red' || c === 'orange' || c === 'green') return true;
    if (c === '#ff0000' || c === '#ffa500' || c === '#008000' || c === '#00ff00') return true;
    return nearGradient(c);
}
