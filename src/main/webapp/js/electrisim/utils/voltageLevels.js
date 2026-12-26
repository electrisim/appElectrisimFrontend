/**
 * Voltage levels of a diagram: their colours, their legend, and which wire and element is at which voltage.
 *
 * A level has the same colour in every diagram, on the canvas (diagramColours.js), in the navigator and in the previews.
 * The colours are thin lines on white, or on the dark canvas: each has a contrast of at least 3.2 : 1 there, and any two
 * of them stay apart with normal vision (OKLab dE >= 15) and with a red or green deficiency (dE >= 9). Low voltage has a
 * neutral grey.
 */
export const VOLTAGE_LEVELS = [
    { key: 'ehv', min: 300, color: '#d40640', dark: '#fb3046' },    // 330 to 765 kV
    { key: 'hv', min: 200, color: '#1b6d14', dark: '#7cd494' },     // 220, 230, 275 kV
    { key: 'hv1', min: 100, color: '#316ed1', dark: '#4a82f5' },    // 110, 132, 150 kV
    { key: 'sub', min: 30, color: '#c77f22', dark: '#f99604' },     // 30, 33, 66, 69 kV
    { key: 'mv', min: 12, color: '#039d91', dark: '#079686' },      // 13.8, 15, 20 kV
    { key: 'mv1', min: 1, color: '#822d97', dark: '#de98df' },      // 3.3, 6, 10, 11 kV
    { key: 'lv', min: 0, color: '#6a6a6a', dark: '#e8e8e8' }
];

export function parseKv(value) {
    if (value == null) return NaN;
    const n = Number(String(value).trim().replace(',', '.'));
    return Number.isFinite(n) ? n : NaN;
}

/** Index into VOLTAGE_LEVELS, -1 without a voltage. */
export const levelIndex = (kv) => (kv > 0 ? VOLTAGE_LEVELS.findIndex((l) => kv >= l.min) : -1);

/** The colour of a voltage, '' without one. */
export function levelColour(kv, dark = false) {
    const level = VOLTAGE_LEVELS[levelIndex(kv)];
    return level ? (dark ? level.dark : level.color) : '';
}

export const formatKv = (kv) => String(Math.round(kv * 1000) / 1000);

/** kvs: the voltages of the busbars. One entry for each level that occurs, the highest first: { index, color, dark, label }. */
export function legendOf(kvs) {
    const found = new Map();
    for (const kv of new Set(kvs)) {
        const index = levelIndex(kv);
        if (index >= 0) found.set(index, [...(found.get(index) || []), kv]);
    }
    return [...found].sort((a, b) => a[0] - b[0]).map(([index, list]) => {
        list.sort((a, b) => b - a);
        const { color, dark } = VOLTAGE_LEVELS[index];
        return { index, color, dark, label: `${list.slice(0, 3).map(formatKv).join('/')}${list.length > 3 ? '/…' : ''} kV` };
    });
}

const TRANSFORMER = /^(?:Transformer|Three Winding Transformer|Transformer 1ph)/;
/** What a voltage passes. Everything else is an end: loads and generators with one wire, converters with more. */
const PASSES = new Set(['Switch', 'switch', 'Line', 'Line 1ph', 'Impedance', 'TCSC']);

export function elementType(cell) {
    const style = String((cell && cell.style) || '');
    const m = /(?:^|;)shapeELXXX=([^;]+)/.exec(style);
    if (m) return m[1];
    return style.includes('shape=mxgraph.electrical.transmission.busbar') ? 'Bus' : '';
}

export const isBusbar = (cell) => /^(?:Bus|DC Bus|Busbar)$/.test(elementType(cell));

/** The element a wire ends at: the cell itself or, for ports and parts of a group, what they belong to. */
function elementAt(cell) {
    for (let c = cell; c && !c.edge; c = c.parent) if (elementType(c)) return c;
    return null;
}

/**
 * Which voltage is where, spread from the busbars along the wires.
 * @returns {{ kv: Map<cell, number>, windings: Map<cell, Array<[wire: cell, kv: number]>> }}
 *          kv: of busbars, wires and elements; windings: the wires of each transformer with their voltages
 */
export function voltagesOf(model) {
    const kv = new Map();
    const windings = new Map();
    const wiresOf = new Map();
    const busbars = [];
    for (const cell of Object.values(model.cells || {})) {
        if (cell.edge) {
            for (const end of [elementAt(cell.source), elementAt(cell.target)]) {
                if (end) wiresOf.set(end, [...(wiresOf.get(end) || []), cell]);
            }
        } else if (isBusbar(cell)) {
            const u = parseKv(cell.value && cell.value.getAttribute && cell.value.getAttribute('vn_kv'));
            if (u > 0) busbars.push([cell, u]);
        }
    }
    // The higher voltage first: a wire between two levels takes that one.
    busbars.sort((a, b) => b[1] - a[1]);
    busbars.forEach(([cell, u]) => kv.set(cell, u));
    for (const [busbar, u] of busbars) {
        const from = [busbar];
        while (from.length) {
            const element = from.pop();
            for (const wire of wiresOf.get(element) || []) {
                if (kv.has(wire)) continue;
                kv.set(wire, u);
                const other = [elementAt(wire.source), elementAt(wire.target)].find((e) => e && e !== element);
                if (!other || isBusbar(other)) continue;
                const type = elementType(other);
                if (TRANSFORMER.test(type)) {
                    windings.set(other, [...(windings.get(other) || []), [wire, u]]);
                } else if (!kv.has(other)) {
                    kv.set(other, u);
                    if (PASSES.has(type)) from.push(other);
                }
            }
        }
    }
    return { kv, windings };
}

// navigatorMap.js and templateGallery.js are plain scripts.
if (typeof window !== 'undefined') {
    window.ElectrisimVoltageLevels = { VOLTAGE_LEVELS, parseKv, levelIndex, levelColour, formatKv, legendOf, voltagesOf, elementType, isBusbar };
}
