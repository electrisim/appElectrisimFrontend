/**
 * After a successful short-circuit study, drop load-flow (and other) diagram colours and paint buses, lines and
 * transformers by their short-circuit current: the higher, the darker, in classes of rated breaking currents
 * (studyColours.js). A high fault level is a property of the network, not a fault of it, so these are no alarm colours.
 */

import { buildGraphCellLookupMap, resolveGraphCellForResult } from './attributeUtils.js?v=7e12db0907';
import { faultColour, isAnalysisStroke } from './studyColours.js?v=8c748c23c0';

const STUDY_FLAG = 'elStudyColour';
const STUDY_BASE = 'elStudyBaseStroke';

function num(v) {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
}

function styleValue(style, key) {
    const m = String(style || '').match(new RegExp('(?:^|;)' + key + '=([^;]*)'));
    return m ? m[1] : null;
}

function cellStyle(model, cell) {
    return (model.getStyle && model.getStyle(cell)) || cell.style || '';
}

function isSkippedShape(style) {
    const s = String(style || '');
    if (!s.includes('shapeELXXX=')) return true;
    if (s.includes('shapeELXXX=Result')) return true;
    if (s.includes('shapeELXXX=FaultMarker')) return true;
    if (s.includes('shapeELXXX=NotEditable')) return true;
    if (styleValue(s, 'electrisimOutOfService') === '1') return true;
    return false;
}

function listCells(graph) {
    const model = graph.getModel();
    if (typeof model.getDescendants === 'function') return model.getDescendants() || [];
    return Object.values(model.cells || {});
}

function setStyleKey(style, key, value) {
    if (typeof mxUtils !== 'undefined') return mxUtils.setStyle(style, key, value);
    const parts = String(style || '').split(';').filter((p) => p && p.split('=')[0] !== key);
    if (value != null && value !== '') parts.push(key + '=' + value);
    return parts.join(';');
}

function busFaultKa(row) {
    return num(row && (row.ikss_ka ?? row.i_first_sym_ka ?? row.i_ka));
}

/** The highest current of a branch: that of the side with the lower voltage on a transformer. */
function branchFaultKa(row) {
    if (!row) return null;
    const direct = num(row.ikss_ka ?? row.i_first_sym_ka ?? row.i_ka);
    if (direct != null) return direct;
    const ends = [
        row.i_from_ka, row.i_to_ka, row.ikss_from_ka, row.ikss_to_ka,
        row.ikss_hv_ka ?? row.i_hv_ka, row.ikss_mv_ka ?? row.i_mv_ka, row.ikss_lv_ka ?? row.i_lv_ka
    ].map(num).filter((n) => n != null);
    return ends.length ? Math.max(...ends) : null;
}

function rememberBaseStroke(style) {
    if (styleValue(style, STUDY_BASE) != null) return style;
    const current = styleValue(style, 'strokeColor');
    const base = (!current || isAnalysisStroke(current)) ? '-' : encodeURIComponent(current);
    return setStyleKey(style, STUDY_BASE, base);
}

function applyStroke(graph, cell, color) {
    const model = graph.getModel();
    let style = rememberBaseStroke(cellStyle(model, cell));
    style = setStyleKey(style, STUDY_FLAG, '1');
    const strokeKey = (typeof mxConstants !== 'undefined' && mxConstants.STYLE_STROKECOLOR) || 'strokeColor';
    style = setStyleKey(style, strokeKey, color);
    if (typeof graph.setCellStyle === 'function') graph.setCellStyle(style, [cell]);
    else model.setStyle(cell, style);
}

function clearAnalysisStroke(graph, cell) {
    const model = graph.getModel();
    let style = cellStyle(model, cell);
    const stroke = styleValue(style, 'strokeColor');
    const flagged = styleValue(style, STUDY_FLAG) === '1';
    if (!flagged && !isAnalysisStroke(stroke)) return false;
    const encoded = styleValue(style, STUDY_BASE);
    let base = null;
    if (encoded && encoded !== '-') {
        try { base = decodeURIComponent(encoded); } catch (_) { base = null; }
    }
    style = setStyleKey(style, STUDY_FLAG, null);
    style = setStyleKey(style, STUDY_BASE, null);
    const strokeKey = (typeof mxConstants !== 'undefined' && mxConstants.STYLE_STROKECOLOR) || 'strokeColor';
    style = setStyleKey(style, strokeKey, base);
    if (typeof graph.setCellStyle === 'function') graph.setCellStyle(style, [cell]);
    else model.setStyle(cell, style);
    return true;
}

function stopOtherStudyVisuals(graph) {
    if (typeof window === 'undefined') return;
    try { window.stopLoadFlowDiagramColour && window.stopLoadFlowDiagramColour(); } catch (_) { /* ignore */ }
    try { window.stopLoadFlowPowerAnimation && window.stopLoadFlowPowerAnimation(); } catch (_) { /* ignore */ }
    try { window.clearFlowArrows && window.clearFlowArrows(graph); } catch (_) { /* ignore */ }
    try { window.hideFlowConventionLegend && window.hideFlowConventionLegend(); } catch (_) { /* ignore */ }
}

function resolveRows(graph, rows) {
    let lookup = null;
    try { lookup = buildGraphCellLookupMap(graph); } catch (_) { lookup = null; }
    const out = [];
    (rows || []).forEach((row) => {
        if (!row) return;
        let cell = null;
        try { cell = resolveGraphCellForResult(lookup, row, graph); } catch (_) { cell = null; }
        if (!cell && graph.getModel) {
            const model = graph.getModel();
            const id = row.id != null ? String(row.id) : '';
            cell = (id && model.getCell && model.getCell(id)) || null;
        }
        if (cell) out.push({ cell, row });
    });
    return out;
}

/**
 * Clear previous analysis colours and paint this short-circuit result.
 * @returns {number} cells coloured from the short-circuit result
 */
export function applyShortCircuitDiagramColours(graph, dataJson) {
    if (!graph?.getModel || !dataJson || dataJson.error) return 0;
    const busRows = dataJson.busbars || dataJson.buses || [];
    const lineRows = dataJson.lines_sc || [];
    const trafoRows = dataJson.trafos_sc || [];
    const trafo3Rows = dataJson.trafos3w_sc || [];
    if (!busRows.length && !lineRows.length && !trafoRows.length && !trafo3Rows.length) return 0;

    stopOtherStudyVisuals(graph);

    const colorByCell = new Map();
    const paint = (rows, currentOf) => resolveRows(graph, rows).forEach(({ cell, row }) => {
        const color = faultColour(currentOf(row));
        if (color) colorByCell.set(cell, color);
    });
    paint(busRows, busFaultKa);
    paint([...lineRows, ...trafoRows, ...trafo3Rows], branchFaultKa);

    const model = graph.getModel();
    const alreadyUpdating = typeof model.updateLevel === 'number' && model.updateLevel > 0;
    if (!alreadyUpdating && typeof model.beginUpdate === 'function') model.beginUpdate();
    try {
        listCells(graph).forEach((cell) => {
            if (!cell) return;
            const style = cellStyle(model, cell);
            if (isSkippedShape(style)) return;
            if (colorByCell.has(cell)) return;
            clearAnalysisStroke(graph, cell);
        });
        colorByCell.forEach((color, cell) => applyStroke(graph, cell, color));
    } finally {
        if (!alreadyUpdating && typeof model.endUpdate === 'function') model.endUpdate();
    }
    if (graph.getView && graph.getView().refresh) {
        try { graph.getView().refresh(); } catch (_) { /* ignore */ }
    }
    return colorByCell.size;
}

if (typeof window !== 'undefined') {
    window.applyShortCircuitDiagramColours = applyShortCircuitDiagramColours;
}
