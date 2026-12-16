/**
 * Lines on the diagram with the index the backend gives them in pandapower's line table.
 *
 * prepareNetworkData sends the Line cells in diagram order and the backend adds them to the line
 * table in that order. A line between two DC buses becomes a DC line and a line without a bus at
 * both ends is left out of the studies, so neither takes an index. The index is what exported
 * scripts and result files show.
 */

import { parseCellStyle, getLineBusEndpointsForPayload } from '../loadFlow.js?v=b35c1a07e3';

function shapeOf(cell) {
    const style = cell?.style || (typeof cell?.getStyle === 'function' ? cell.getStyle() : '') || '';
    return style ? parseCellStyle(style)?.shapeELXXX : null;
}

function payloadName(cell) {
    return cell?.mxObjectId ? String(cell.mxObjectId).replace('#', '_') : '';
}

function displayName(cell) {
    try {
        const name = cell?.value?.getAttribute?.('name');
        if (name != null && String(name).trim() !== '') return String(name).trim();
    } catch (e) { /* ignore */ }
    return payloadName(cell) || String(cell?.id ?? '');
}

/**
 * @param {mxGraph|mxGraphModel} graphOrModel
 * @returns {Array<{cell: mxCell, id: string, name: string, index: (number|null), note: (string|null)}>}
 *   every Line cell in diagram order; index is null (and note says why) for a line that is not in
 *   the line table.
 */
export function listDiagramLines(graphOrModel) {
    const model = typeof graphOrModel?.getModel === 'function' ? graphOrModel.getModel() : graphOrModel;
    if (!model) return [];
    const cells = (typeof model.getDescendants === 'function' ? model.getDescendants() : null)
        || Object.values(model.cells || {});
    const busKind = new Map(); // payload bus name -> 'Bus' | 'DC Bus'
    cells.forEach((cell) => {
        const kind = shapeOf(cell);
        if ((kind === 'Bus' || kind === 'DC Bus') && payloadName(cell)) busKind.set(payloadName(cell), kind);
    });
    const lines = [];
    let next = 0;
    cells.forEach((cell) => {
        if (shapeOf(cell) !== 'Line') return;
        let ends = null;
        try {
            ends = getLineBusEndpointsForPayload(cell, model);
        } catch (e) { /* not connected */ }
        const kinds = [busKind.get(String(ends?.busFrom || '')), busKind.get(String(ends?.busTo || ''))];
        let index = null;
        let note = null;
        if (!kinds[0] || !kinds[1]) {
            note = 'Not connected to a bus at both ends, so studies leave it out.';
        } else if (kinds[0] === 'DC Bus' && kinds[1] === 'DC Bus') {
            note = 'Joins two DC buses, so it is calculated as a DC line.';
        } else {
            index = next++;
        }
        lines.push({ cell, id: String(cell.id), name: displayName(cell), index, note });
    });
    return lines;
}
