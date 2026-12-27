/**
 * What the colours of results mean, the same on the diagram, in its legend and in the panels.
 *
 * Load flow: a state. Voltages within 5 % of the nominal one and loadings up to 80 % are normal, up to 10 % and 100 % they
 * are near the limit, beyond that over it. The shades are as far apart as a traffic light can be for colour-blind users.
 *
 * Short circuit: how high the current is, without a verdict: the higher, the darker. The limits of the classes are
 * preferred values of the rated breaking currents of switchgear (R10), so a class tells which switchgear a busbar needs.
 *
 * The cells keep green, orange and red or the colour of a class; the view shows the shade for a white or a dark canvas
 * (diagramColours.js). The diagram takes them back before the next study (shortCircuitDiagramColour.js).
 */
export const STATES = {
    good: { stroke: 'green', color: '#1f9059', dark: '#44b782', text: '#157343' },
    warn: { stroke: 'orange', color: '#e8960c', dark: '#fab72a', text: '#a35a00' },
    bad: { stroke: 'red', color: '#b8101c', dark: '#e23439', text: '#b8101c' }
};

/** Voltage in p.u.: from the first to the last value within the outer limits, between the middle ones normal. Loading in %. */
export const LIMITS = { voltage: [0.9, 0.95, 1.05, 1.1], loading: [80, 100] };

const rounded = (value, decimals) => {
    const n = value === null || value === undefined || value === '' ? NaN : Number(value);
    return Number.isFinite(n) ? Number(n.toFixed(decimals)) : null;
};

/** 'good', 'warn', 'bad' or '' without a value. It counts as it is shown, with three decimals. */
export function voltageState(pu) {
    const v = rounded(pu, 3);
    const [min, low, high, max] = LIMITS.voltage;
    if (v === null) return '';
    return v < min || v > max ? 'bad' : v < low || v > high ? 'warn' : 'good';
}

export function loadingState(percent) {
    const v = rounded(percent, 1);
    if (v === null) return '';
    return v > LIMITS.loading[1] ? 'bad' : v > LIMITS.loading[0] ? 'warn' : 'good';
}

/** What a load flow writes into the style of a busbar or a branch; null to leave it as it is: no value, nothing flows. */
export const voltageStroke = (pu) => (STATES[voltageState(pu)] || { stroke: null }).stroke;
export const loadingStroke = (percent) => (rounded(percent, 1) > 0 ? STATES[loadingState(percent)].stroke : null);

/** kA; the limits of the classes of short-circuit currents. */
export const FAULT_LEVELS = [2.5, 6.3, 16, 40];
const FAULT_COLOURS = [
    { color: '#84b6fe', dark: '#1467c2' },
    { color: '#5295f2', dark: '#3d84db' },
    { color: '#2174de', dark: '#64a1ee' },
    { color: '#0657b3', dark: '#8fbefa' },
    { color: '#023d82', dark: '#c5ddfd' }
];

/** The class of a short-circuit current: 0 to 4, -1 without a value. */
export function faultClass(ka) {
    const v = rounded(ka, 3);
    if (v === null || v <= 0) return -1;
    const at = FAULT_LEVELS.findIndex((limit) => v <= limit);
    return at < 0 ? FAULT_LEVELS.length : at;
}

export const faultColour = (ka) => (FAULT_COLOURS[faultClass(ka)] || { color: null }).color;

/** The classes with their colours, from low to high: { colour, label, short }. */
export const faultClasses = (dark) => FAULT_COLOURS.map((c, i) => {
    const [from, to] = [FAULT_LEVELS[i - 1], FAULT_LEVELS[i]];
    const [label, short] = !from ? [`up to ${to} kA`, `\u2264 ${to}`] : !to ? [`above ${from} kA`, `> ${from}`] : [`${from} to ${to} kA`, `${from} \u2013 ${to}`];
    return { colour: dark ? c.dark : c.color, label, short };
});

/** The scale of lines in diagrams of earlier versions: from green over amber and orange to red at 100 %. */
const EARLIER = [[0, [46, 125, 50]], [60, [249, 168, 37]], [85, [239, 108, 0]], [100, [198, 40, 40]]];
const earlierScale = Array.from({ length: 101 }, (_, p) => {
    const i = EARLIER.findIndex(([at]) => p <= at) || 1;
    const [[low, from], [high, to]] = [EARLIER[i - 1], EARLIER[i]];
    return from.map((v, k) => v + ((to[k] - v) * (p - low)) / (high - low));
});

/** The loading in % for which the earlier scale had this colour, or -1. */
function earlierLoading(color) {
    const hex = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(color);
    if (!hex) return -1;
    const rgb = hex.slice(1).map((v) => parseInt(v, 16));
    const off = earlierScale.map((sample) => sample.reduce((sum, v, k) => sum + Math.abs(Math.round(v) - rgb[k]), 0));
    const least = Math.min(...off);
    return least <= 8 ? off.indexOf(least) : -1;
}

const known = new Map(); // colour -> { state } or { fault }, null for the colours of others

function meaningOf(color) {
    const c = String(color || '').trim().toLowerCase();
    if (!known.has(c)) {
        const state = Object.keys(STATES).find((key) => STATES[key].stroke === c || STATES[key].color === c)
            || { '#ff0000': 'bad', '#ffa500': 'warn', '#008000': 'good', '#00ff00': 'good' }[c];
        const fault = FAULT_COLOURS.findIndex((f) => f.color === c);
        const loading = state || fault >= 0 ? -1 : earlierLoading(c);
        // The earlier scale ends at 100 %: that colour stood for an overload.
        known.set(c, state ? { state } : fault >= 0 ? { fault } : loading >= 0 ? { state: loading < 100 ? loadingState(loading) : 'bad' } : null);
    }
    return known.get(c);
}

/** True for strokes written by a load flow or a short circuit, also by earlier versions. */
export const isAnalysisStroke = (color) => !!meaningOf(color);

/** The state that a stroke of a load flow stands for: 'good', 'warn', 'bad' or ''. */
export const strokeState = (color) => (meaningOf(color) || {}).state || '';

/** The shade in which the stroke of a study is shown, on the white or on the dark canvas; '' for other strokes. */
export function strokeShade(color, dark) {
    const { state, fault } = meaningOf(color) || {};
    const shade = state ? STATES[state] : FAULT_COLOURS[fault];
    return shade ? (dark ? shade.dark : shade.color) : '';
}

if (typeof window !== 'undefined') {
    // For the scripts that are no modules (results/*.js).
    window.ElectrisimStudyColours = { STATES, LIMITS, FAULT_LEVELS, voltageState, loadingState, faultClass, faultColour, faultClasses };
}
