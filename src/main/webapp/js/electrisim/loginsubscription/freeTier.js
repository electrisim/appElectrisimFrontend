/**
 * Free plan: anyone, with or without an account, can run every study on a network of up to
 * FREE_TIER_MAX_BUSES buses. A larger network needs a subscription.
 *
 * The buses are counted on the diagram page the study runs on: AC buses ("Bus", "Busbar") and
 * DC buses ("DC Bus"). Result boxes ("ResultBus") are not buses.
 *
 * A study that draws its own network before it runs (BESS Preliminary Design builds the whole
 * plant) is not judged by the diagram it starts from: it calls
 * checkSubscriptionStatus({ freeTier: false }) and always needs a subscription.
 * The array cable study runs on the map, not on the diagram: it passes the number of its turbines and
 * substations as checkSubscriptionStatus({ busCount }).
 *
 * busShapeOf, countBuses and freeTierDecision have no DOM access and are checked by
 * scripts/free-tier.test.js.
 */

export const FREE_TIER_MAX_BUSES = 10;

const BUS_SHAPES = new Set(['Bus', 'Busbar', 'DC Bus']);

/** The Electrisim element type in a cell style ("shapeELXXX=Bus;..." gives "Bus"), or ''. */
export function busShapeOf(style) {
    const m = /(?:^|;)shapeELXXX=([^;]*)/.exec(String(style || ''));
    return m ? m[1] : '';
}

/** Number of AC and DC buses among the cells of a graph model (its cells map, or an array). */
export function countBuses(cells) {
    let n = 0;
    for (const cell of Object.values(cells || {})) {
        if (!cell || cell.edge) continue;
        const style = typeof cell.getStyle === 'function' ? cell.getStyle() : cell.style;
        if (BUS_SHAPES.has(busShapeOf(style))) n++;
    }
    return n;
}

/**
 * Whether a run is free, and why not.
 * busCount: the buses on the diagram, or null when the diagram could not be read.
 * options.freeTier === false: the study builds its own network, so it is never free.
 * Returns { free, reason, busCount, maxBuses } with reason 'free', 'network-size', 'study'
 * or 'unknown'.
 */
export function freeTierDecision(busCount, options) {
    const base = { busCount, maxBuses: FREE_TIER_MAX_BUSES };
    if (options && options.freeTier === false) return { ...base, free: false, reason: 'study' };
    if (typeof busCount !== 'number' || !Number.isFinite(busCount)) {
        return { ...base, free: false, reason: 'unknown' };
    }
    if (busCount <= FREE_TIER_MAX_BUSES) return { ...base, free: true, reason: 'free' };
    return { ...base, free: false, reason: 'network-size' };
}

/** The graph of the open diagram, or null before the editor has loaded. */
function currentGraph() {
    const app = typeof window !== 'undefined' ? window.App : null;
    if (!app) return null;
    const ui = app._editorUi || app._instance;
    return ui?.editor?.graph || app.main?.editor?.graph || null;
}

/** Buses on the open diagram page, or null when there is no diagram to read. */
export function countDiagramBuses(graph = currentGraph()) {
    const model = graph?.getModel?.();
    if (!model || !model.cells) return null;
    return countBuses(model.cells);
}

/** freeTierDecision for the open diagram. */
export function checkFreeTier(options) {
    if (options && typeof options.busCount === 'number') return freeTierDecision(options.busCount, options);
    let busCount = null;
    try {
        busCount = countDiagramBuses();
    } catch (e) {
        busCount = null;
    }
    return freeTierDecision(busCount, options);
}
