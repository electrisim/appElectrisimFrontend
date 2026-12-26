// openDssOnly.js - Elements that only OpenDSS calculates. After a pandapower load flow they were
// missing without a word: the 100 MW PV example took power from the grid instead of supplying it.

const OPENDSS_ONLY = ['PVSystem', 'Source 1ph', 'Generator 1ph', 'Load 1ph', 'Transformer 1ph', 'Line 1ph'];

/**
 * @param {object} graph - mxGraph
 * @returns {string|null} message for the pandapower load flow, or null when the diagram has none of them
 */
export function openDssOnlyNote(graph) {
    const count = new Map();
    Object.values(graph?.getModel?.()?.cells || {}).forEach((cell) => {
        const kind = /(?:^|;)shapeELXXX=([^;]+)/.exec(cell?.style || cell?.getStyle?.() || '')?.[1]?.trim();
        if (!OPENDSS_ONLY.includes(kind)) return;
        const inService = cell.value?.getAttribute?.('in_service');
        if (inService === 'false') return;
        count.set(kind, (count.get(kind) || 0) + 1);
    });
    if (!count.size) return null;
    const list = [...count].map(([kind, n]) => `${n} × ${kind}`).join(', ');
    return `Not part of this calculation: ${list}. Only OpenDSS calculates these elements: choose the OpenDSS tab `
        + 'in the Load Flow dialog' + (count.has('PVSystem') ? ', or draw the PV system as a Static Generator.' : '.');
}
