/**
 * Apply pandapower load-flow JSON to diagram result boxes (shared by RPC PQ point clicks).
 */
import { buildGraphCellLookupMap, resolveGraphCellForResult, formatResultNameHeader } from './attributeUtils.js?v=7e12db0907';

const COLOR_STATES = { DANGER: 'red', WARNING: 'orange', GOOD: 'green', DEAD: '#9E9E9E' };
const LARGE_LOAD_FLOW_BUS_COUNT = 200;
const SELECTION_PANEL_ID = 'electrisim-lf-selection-panel';

function formatNumber(num, decimals = 3) {
    if (num == null || num === '' || num === 'NaN' || (typeof num === 'number' && Number.isNaN(num))) {
        return 'N/A';
    }
    return parseFloat(num).toFixed(decimals);
}

function replaceUnderscores(name) {
    return String(name || '').replace('_', '#');
}

function vnKvFromGraphCell(graphCell) {
    if (!graphCell?.value?.getAttribute) return NaN;
    return Number(graphCell.value.getAttribute('vn_kv'));
}

function formatBusVmKvForCell(dataCell, graphCell, decimals = 3) {
    const kv = Number(dataCell?.vm_kv);
    if (Number.isFinite(kv)) return kv.toFixed(decimals);
    const pu = Number(dataCell?.vm_pu);
    const vn = vnKvFromGraphCell(graphCell);
    if (Number.isFinite(pu) && Number.isFinite(vn) && vn > 0) return (pu * vn).toFixed(decimals);
    return 'N/A';
}

function updateCellColor(grafka, cell, color) {
    if (!cell || !grafka?.getModel) return;
    const style = grafka.getModel().getStyle(cell) || '';
    let newStyle;
    if (typeof mxUtils !== 'undefined' && typeof mxConstants !== 'undefined') {
        newStyle = mxUtils.setStyle(style, mxConstants.STYLE_STROKECOLOR, color);
    } else {
        newStyle = `${style};strokeColor=${color}`;
    }
    grafka.setCellStyle(newStyle, [cell]);
}

function processVoltageColor(grafka, cell, vmPu) {
    const n = Number(vmPu);
    // switched off or without a source: grey, not the red of a voltage out of its limits
    if (!n) return void updateCellColor(grafka, cell, COLOR_STATES.DEAD);
    if (!Number.isFinite(n)) return;
    const voltage = parseFloat(n.toFixed(2));
    let color = null;
    if (voltage >= 1.1 || voltage <= 0.9) color = COLOR_STATES.DANGER;
    else if ((voltage > 1.05 && voltage <= 1.1) || (voltage > 0.9 && voltage <= 0.95)) color = COLOR_STATES.WARNING;
    else if ((voltage > 1 && voltage <= 1.05) || (voltage > 0.95 && voltage <= 1)) color = COLOR_STATES.GOOD;
    if (color) updateCellColor(grafka, cell, color);
}

/*
 * Lines and transformers turn black before a calculation, so that none keeps the colour of an old result. In a large
 * network that drew the diagram twice per run, mostly to end up with the same colours: there they wait, and turn
 * black together with the new colours if they have no result, or when the calculation fails.
 */
let waiting = null;

/** Call before the elements are collected. */
export function startBranchColours(large) {
    waiting = large ? new Set() : null;
}

/** True when the branch waits for the results; otherwise the caller turns it black at once. */
export function postponeBlack(cell) {
    waiting?.add(cell);
    return Boolean(waiting);
}

/** Turn black what still waits. */
export function finishBranchColours(graph) {
    const cells = waiting;
    waiting = null;
    if (!cells?.size) return;
    const model = graph.getModel();
    model.beginUpdate();
    try {
        cells.forEach((cell) => updateCellColor(graph, cell, 'black'));
    } finally {
        model.endUpdate();
    }
}

function processLoadingColor(grafka, cell, loadingPercent) {
    const n = Number(loadingPercent);
    if (!Number.isFinite(n)) return;
    const loading = parseFloat(n.toFixed(1));
    let color = null;
    if (loading > 100) color = COLOR_STATES.DANGER;
    else if (loading > 80) color = COLOR_STATES.WARNING;
    else if (loading > 0) color = COLOR_STATES.GOOD;
    if (!color) return;
    waiting?.delete(cell);
    updateCellColor(grafka, cell, color);
}

function findPlaceholder(graph, parentCell) {
    const fn = typeof window !== 'undefined' && window.findResultPlaceholder;
    return fn ? fn(graph, parentCell) : null;
}

function findPlaceholderForComponent(graph, componentCell) {
    const fn = typeof window !== 'undefined' && window.findResultPlaceholderForComponent;
    return fn ? fn(graph, componentCell) : findPlaceholder(graph, componentCell);
}

function insertBox(graph, parentCell, text, opts) {
    const fn = typeof window !== 'undefined' && window.insertResultBox;
    if (fn) return fn(graph, parentCell, text, opts);
    return null;
}

function busDisplayPq(cell) {
    if (typeof window !== 'undefined' && window.busDisplayPq) {
        return window.busDisplayPq(cell);
    }
    return { p: cell.p_mw, q: cell.q_mvar, pf: cell.pf, qp: cell.q_p };
}

function mergeTapControlIntoTransformers(dataJson) {
    const rows = dataJson.tap_control_results;
    if (!Array.isArray(rows) || rows.length === 0) return;
    const byCellId = new Map();
    const byInternalName = new Map();
    for (const row of rows) {
        if (row?.cell_id) byCellId.set(String(row.cell_id), row);
        if (row?.id != null) byInternalName.set(String(row.id), row);
    }
    const attach = (tr, requireTrafo3w) => {
        let m = tr.id != null ? byCellId.get(String(tr.id)) : null;
        if (!m && tr.name != null) m = byInternalName.get(String(tr.name));
        if (!m) return;
        const is3w = m.element === 'trafo3w';
        if (requireTrafo3w && !is3w) return;
        if (!requireTrafo3w && is3w) return;
        tr.tap_control_result = m;
    };
    (dataJson.transformers || []).forEach((tr) => attach(tr, false));
    (dataJson.transformers3W || []).forEach((tr) => attach(tr, true));
}

function mergeShuntControlIntoShunts(dataJson) {
    const rows = dataJson.shunt_control_results;
    if (!Array.isArray(rows) || rows.length === 0 || !dataJson.shunts?.length) return;
    const byCellId = new Map();
    const byInternalName = new Map();
    for (const row of rows) {
        if (row?.element !== 'shunt') continue;
        if (row.cell_id) byCellId.set(String(row.cell_id), row);
        if (row.id != null) byInternalName.set(String(row.id), row);
        if (row.name != null) byInternalName.set(String(row.name), row);
    }
    for (const s of dataJson.shunts) {
        let m = s.id != null ? byCellId.get(String(s.id)) : null;
        if (!m && s.name != null) m = byInternalName.get(String(s.name));
        if (m) s.shunt_control_result = m;
    }
}

function formatTapControlOnTrafo(cell) {
    const tc = cell.tap_control_result;
    if (!tc) return '';
    const range = `[${formatNumber(tc.tap_min, 0)}…${formatNumber(tc.tap_max, 0)}]`;
    let line;
    if (tc.tap_pos_initial != null && Number(tc.tap_pos_initial) !== Number(tc.tap_pos)) {
        line = `\n            tap_pos: ${formatNumber(tc.tap_pos_initial, 0)} → ${formatNumber(tc.tap_pos, 0)} ${range}`;
    } else {
        line = `\n            tap_pos: ${formatNumber(tc.tap_pos, 0)} ${range}`;
    }
    if (tc.controlled_vm_pu != null && tc.vm_lower_pu != null && tc.vm_upper_pu != null) {
        const side = tc.control_side || 'ctrl';
        line += `\n            U_${side}[pu]: ${formatNumber(tc.controlled_vm_pu, 3)} [${formatNumber(tc.vm_lower_pu, 3)}…${formatNumber(tc.vm_upper_pu, 3)}]`;
        if (tc.in_limits === false) {
            line += tc.at_limit ? ' NOT held (tap at limit)' : ' NOT held';
        }
    }
    return line;
}

function graphAttr(graphCell, name) {
    if (!graphCell?.value?.getAttribute) return '';
    const value = graphCell.value.getAttribute(name);
    return value == null ? '' : String(value);
}

// With Enforce Q Limits ticked, a generator on its Min/Max Reactive Power no longer
// holds its voltage setpoint. Say so, or Um[pu] looks like a regulator fault.
export function formatGeneratorQLimitNote(result) {
    const side = result && result.q_limit;
    if (side !== 'min' && side !== 'max') return '';
    let note = `\n            Q at ${side} limit (${formatNumber(result.q_limit_mvar)} MVar)`;
    const vSet = Number(result.vm_set_pu);
    const vm = Number(result.vm_pu);
    if (Number.isFinite(vSet) && Number.isFinite(vm) && Math.abs(vm - vSet) > 1e-4) {
        note += `\n            U setpoint ${formatNumber(vSet)} pu not held`;
    }
    return note;
}

// Load Flow option "External Grid model": the grid's voltage setpoint is the voltage behind
// its S"k impedance, so its busbar voltage differs from the setpoint. Show both.
export function formatExternalGridSourceNote(result) {
    const model = result && result.source_model;
    if (model !== 'sk_max' && model !== 'sk_min') return '';
    return `\n            behind S"k ${model.slice(3)}: U source ${formatNumber(result.vm_source_pu)} pu` +
        `\n            U busbar ${formatNumber(result.vm_bus_pu)} pu`;
}

function formatShuntRatingNote(result, graphCell) {
    const tableOn = ['true', '1', 'yes', 'on'].includes(graphAttr(graphCell, 'step_dependency_table').toLowerCase());
    if (tableOn) {
        return '\n            Q from the characteristic table × U²';
    }
    const qStep = Number(graphAttr(graphCell, 'q_mvar'));
    const step = Number(result?.step);
    if (!Number.isFinite(qStep) || !Number.isFinite(step)) return '';
    const at1pu = qStep * step;
    return `\n            ${formatNumber(qStep)} Mvar × step ${formatNumber(step, 0)} = ${formatNumber(at1pu)} Mvar at 1.0 pu`;
}

function formatShuntControlOnShunt(cell) {
    const sc = cell.shunt_control_result;
    if (!sc) {
        if (cell.step != null && !Number.isNaN(Number(cell.step))) {
            const mx = cell.max_step != null ? formatNumber(cell.max_step, 0) : '—';
            return `\n            step: ${formatNumber(cell.step, 0)} [0…${mx}]`;
        }
        return '';
    }
    const range = `[0…${formatNumber(sc.max_step, 0)}]`;
    if (sc.step_initial != null && Number(sc.step_initial) !== Number(sc.step)) {
        return `\n            step: ${formatNumber(sc.step_initial, 0)} → ${formatNumber(sc.step, 0)} ${range}`;
    }
    return `\n            step: ${formatNumber(sc.step, 0)} ${range}`;
}

function isResultPlaceholderStyle(style) {
    return style && (
        style.includes('shapeELXXX=ResultBus') ||
        style.includes('shapeELXXX=Result') ||
        style.includes('shapeELXXX=ResultExternalGrid')
    );
}

function findAllPlaceholdersForComponent(graph, componentCell) {
    const found = [];
    if (!graph?.getModel || !componentCell) return found;
    const model = graph.getModel();
    const compId = String(componentCell.id);
    const matches = (child, isDirectChild) => {
        const st = model.getStyle(child) || '';
        if (!isResultPlaceholderStyle(st)) return false;
        const tagged = st.match(/connectedTo=([^;]+)/);
        if (tagged && String(tagged[1]).trim() !== compId) return false;
        if (isDirectChild) return true;
        const m = st.match(/connectedTo=([^;]+)/);
        return m ? String(m[1]).trim() === compId : false;
    };
    const scan = (parent, isDirect) => {
        if (!parent) return;
        const n = model.getChildCount(parent);
        for (let i = 0; i < n; i++) {
            const child = model.getChildAt(parent, i);
            if (child && matches(child, isDirect)) found.push(child);
        }
    };
    scan(componentCell, true);
    const edges = (graph.getEdges && graph.getEdges(componentCell)) || componentCell.edges || [];
    for (let i = 0; i < edges.length; i++) scan(edges[i], false);
    return found;
}

function removeExtraPlaceholders(graph, keep, resultCell) {
    const model = graph.getModel();
    for (const ph of findAllPlaceholdersForComponent(graph, resultCell)) {
        if (ph !== keep) {
            try { model.remove(ph); } catch (_) { /* noop */ }
        }
    }
}

function repositionResultBox(graph, cell, opts) {
    if (!opts?.reposition || !cell || typeof mxPoint === 'undefined') return;
    const model = graph.getModel();
    const geo = model.getGeometry(cell);
    if (!geo) return;
    const ng = geo.clone();
    const w = opts.width || geo.width || 70;
    const h = opts.height || geo.height || 50;
    const px = typeof opts.positionX === 'number' ? opts.positionX : geo.x;
    const py = typeof opts.positionY === 'number' ? opts.positionY : (geo.y || 0);
    const isLine = !!opts.isLine || px === 0.5 || px === 0.2;
    const ox = opts.offsetXDelta || 0;
    const oy = opts.offsetYDelta || 0;
    ng.x = px;
    ng.y = py;
    ng.width = w;
    ng.height = h;
    ng.relative = true;
    ng.offset = new mxPoint(-w / 2 + ox, (isLine ? -h / 2 - 10 : -h / 2 - 5) + oy);
    model.setGeometry(cell, ng);
}

function updateOrCreatePlaceholder(graph, parent, text, opts) {
    const existing = findPlaceholder(graph, parent);
    if (existing) {
        if (typeof window !== 'undefined' && window.setResultPlaceholderValue) {
            window.setResultPlaceholderValue(graph, existing, text);
        } else {
            graph.getModel().setValue(existing, text);
        }
        repositionResultBox(graph, existing, opts);
        return existing;
    }
    return insertBox(graph, parent, text, opts);
}

/**
 * Update exactly one result box for a bus-connected component (trafo, shunt, ext grid, …).
 * Matches loadFlow.js: prefer edge-attached placeholder, drop vertex duplicates.
 */
function updateSingleComponentResult(graph, resultCell, text, opts = {}) {
    const model = graph.getModel();
    const edge = (graph.getEdges && graph.getEdges(resultCell))?.[0];
    const preferredParent = edge || resultCell;

    let keep = findPlaceholderForComponent(graph, resultCell);
    if (!keep) keep = findPlaceholder(graph, preferredParent);
    if (!keep) {
        const all = findAllPlaceholdersForComponent(graph, resultCell);
        if (all.length > 0) keep = all[0];
    }

    if (edge) {
        const orphanOnVertex = findPlaceholder(graph, resultCell);
        if (orphanOnVertex && orphanOnVertex !== keep) {
            try { model.remove(orphanOnVertex); } catch (_) { /* noop */ }
        }
    }

    if (keep) {
        model.setValue(keep, text);
        repositionResultBox(graph, keep, opts);
        removeExtraPlaceholders(graph, keep, resultCell);
        return keep;
    }

    const insertOpts = { ...opts };
    if (opts.tagComponent && insertOpts.connectedToId == null) {
        insertOpts.connectedToId = resultCell.id;
    }
    const created = insertBox(graph, preferredParent, text, insertOpts);
    if (created) removeExtraPlaceholders(graph, created, resultCell);
    return created;
}

/** Edge-attached injectors (External Grid, Generator, …): placeholder lives on the edge, not the vertex. */
function updateEdgeAttachedPlaceholder(graph, resultCell, text, opts) {
    return updateSingleComponentResult(graph, resultCell, text, opts);
}

function removeLeftoverResultCells(model) {
    const root = model.getRoot && model.getRoot();
    if (!root) return;
    const doomed = [];
    const stack = [root];
    while (stack.length) {
        const cell = stack.pop();
        const count = model.getChildCount(cell);
        for (let i = 0; i < count; i++) stack.push(model.getChildAt(cell, i));
        const style = String(model.getStyle(cell) || '');
        if (style.includes('shapeELXXX=Result')) doomed.push(cell);
    }
    doomed.forEach((cell) => {
        try { model.remove(cell); } catch (e) { /* parent already removed */ }
    });
}

function selectionPanelBlockedByDialog() {
    return !!(
        document.querySelector('.geDialog') ||
        document.querySelector('.modal-overlay') ||
        document.querySelector('.not-editable-message-dialog')
    );
}

/** The result card is fixed over the bottom-right, which is where dialog Apply sits. */
function syncSelectionPanelWithDialogs() {
    const panel = document.getElementById(SELECTION_PANEL_ID);
    if (!panel) return;
    const blocked = selectionPanelBlockedByDialog();
    panel.style.visibility = blocked ? 'hidden' : '';
    panel.style.pointerEvents = blocked ? 'none' : '';
}

function watchSelectionPanelAgainstDialogs() {
    if (typeof window === 'undefined' || window.__electrisimSelectionPanelDialogWatch) return;
    window.__electrisimSelectionPanelDialogWatch = true;
    const observer = new MutationObserver(() => syncSelectionPanelWithDialogs());
    observer.observe(document.body, { childList: true });
}

function ensureSelectionPanel() {
    watchSelectionPanelAgainstDialogs();
    let panel = document.getElementById(SELECTION_PANEL_ID);
    if (panel) return panel;
    panel = document.createElement('div');
    panel.id = SELECTION_PANEL_ID;
    panel.setAttribute('style', [
        'position:fixed', 'right:16px', 'bottom:16px', 'z-index:10050',
        'max-width:280px', 'max-height:40vh', 'overflow:auto',
        'padding:10px 12px', 'background:#fff', 'border:1px solid #b8dae9',
        'border-radius:6px', 'box-shadow:0 4px 16px rgba(0,0,0,.12)',
        'font:12px/1.45 Arial,sans-serif', 'color:#1a1a1a',
        'white-space:pre-wrap', 'display:none'
    ].join(';'));
    document.body.appendChild(panel);
    return panel;
}

function showSelectionPanel(text) {
    const panel = ensureSelectionPanel();
    if (!text) {
        panel.style.display = 'none';
        panel.textContent = '';
        return;
    }
    panel.textContent = text;
    panel.style.display = 'block';
    syncSelectionPanelWithDialogs();
}

function textForSelectedCell(graph, cell, texts) {
    if (!cell || !texts) return '';
    const seen = new Set();
    let current = cell;
    while (current && !seen.has(current)) {
        seen.add(current);
        const hit = texts.get(String(current.id));
        if (hit) return hit;
        current = graph.getModel().getParent(current);
    }
    return '';
}

function bindLoadFlowSelectionPanel(graph, texts) {
    graph.__electrisimLfSelectionTexts = texts;
    const cell = graph.getSelectionCell && graph.getSelectionCell();
    showSelectionPanel(textForSelectedCell(graph, cell, texts));
    if (graph.__electrisimLfSelectionBound) return;
    graph.__electrisimLfSelectionBound = true;
    const selection = graph.getSelectionModel && graph.getSelectionModel();
    if (!selection || !selection.addListener || typeof mxEvent === 'undefined') return;
    selection.addListener(mxEvent.CHANGE, () => {
        const map = graph.__electrisimLfSelectionTexts;
        if (!map) {
            showSelectionPanel('');
            return;
        }
        const selected = graph.getSelectionCell && graph.getSelectionCell();
        showSelectionPanel(textForSelectedCell(graph, selected, map));
    });
}

function clearLoadFlowSelectionPanel(graph) {
    if (graph) graph.__electrisimLfSelectionTexts = null;
    if (typeof document !== 'undefined' && document.getElementById(SELECTION_PANEL_ID)) {
        showSelectionPanel('');
    }
}

// For results/closeResultPanels.js: the texts belong to the diagram that has just been left
if (typeof window !== 'undefined') {
    window.hideLoadFlowSelectionPanel = () => {
        const ui = window.App && (window.App._editorUi || window.App._instance);
        clearLoadFlowSelectionPanel(ui && ui.editor && ui.editor.graph);
    };
}

/**
 * @param {mxGraph} graph
 * @param {object} dataJson - pandapower load-flow result payload
 */
export function applyLoadFlowResultsToGraph(graph, dataJson) {
    if (!graph || !dataJson) return;

    mergeTapControlIntoTransformers(dataJson);
    mergeShuntControlIntoShunts(dataJson);

    const lookup = buildGraphCellLookupMap(graph);
    const resolveCell = (row) => resolveGraphCellForResult(lookup, row, graph);
    const colorOnly = (dataJson.busbars || []).length >= LARGE_LOAD_FLOW_BUS_COUNT;
    const selectionTexts = colorOnly ? new Map() : null;
    const noteLargeResult = (resultCell, text) => {
        if (!selectionTexts || !resultCell) return false;
        const trimmed = String(text || '').trim();
        selectionTexts.set(String(resultCell.id), trimmed);
        const edges = graph.getEdges && graph.getEdges(resultCell);
        if (edges) {
            for (const edge of edges) {
                if (edge && edge.id != null) selectionTexts.set(String(edge.id), trimmed);
            }
        }
        return true;
    };

    if (typeof window !== 'undefined' && typeof window.stopLoadFlowPowerAnimation === 'function') {
        window.stopLoadFlowPowerAnimation();
    }
    if (typeof window !== 'undefined' && typeof window.clearFlowArrows === 'function') {
        window.clearFlowArrows(graph);
    }

    const model = graph.getModel();
    model.beginUpdate();
    try {
        if (colorOnly) removeLeftoverResultCells(model);
        (dataJson.busbars || []).forEach((cell) => {
            const resultCell = resolveCell(cell);
            if (!resultCell) return;
            const label = formatResultNameHeader(resultCell, replaceUnderscores(cell.name), 'Bus');
            const d = busDisplayPq(cell);
            const qLine = (typeof window !== 'undefined' && window.formatBusNetReactiveQ)
                ? window.formatBusNetReactiveQ(d.q)
                : `Q[MVar]: ${formatNumber(d.q)}`;
            const text = `${label}
U[pu]: ${formatNumber(cell.vm_pu)}
U[kV]: ${formatBusVmKvForCell(cell, resultCell)}
U[deg]: ${formatNumber(cell.va_degree)}
P[MW]: ${formatNumber(d.p)}
${qLine}
PF: ${formatNumber(d.pf)}
Q/P: ${formatNumber(d.qp)}`;
            if (noteLargeResult(resultCell, text)) {
                processVoltageColor(graph, resultCell, cell.vm_pu);
                return;
            }
            updateOrCreatePlaceholder(graph, resultCell, text, { width: 80, height: 76, positionX: 0, positionY: 1.0, offsetXDelta: 40, offsetYDelta: 35 });
            processVoltageColor(graph, resultCell, cell.vm_pu);
        });

        (dataJson.lines || []).forEach((cell) => {
            const resultCell = resolveCell(cell);
            if (!resultCell) return;
            const label = formatResultNameHeader(resultCell, replaceUnderscores(cell.name), 'Line');
            const text = `${label}
            P_from[MW]: ${formatNumber(cell.p_from_mw)}
            Q_from[MVar]: ${formatNumber(cell.q_from_mvar)}
            i_from[kA]: ${formatNumber(cell.i_from_ka)}
            Loading[%]: ${formatNumber(cell.loading_percent, 1)}
            P_to[MW]: ${formatNumber(cell.p_to_mw)}
            Q_to[MVar]: ${formatNumber(cell.q_to_mvar)}
            i_to[kA]: ${formatNumber(cell.i_to_ka)}`;
            if (noteLargeResult(resultCell, text)) {
                processLoadingColor(graph, resultCell, cell.loading_percent);
                return;
            }
            const edge = (graph.getEdges && graph.getEdges(resultCell))?.[0];
            const parent = edge || resultCell;
            updateOrCreatePlaceholder(graph, parent, text, { width: 70, height: 70, positionX: 0, positionY: 0, isLine: true });
            processLoadingColor(graph, resultCell, cell.loading_percent);
        });

        (dataJson.transformers || []).forEach((cell) => {
            const resultCell = resolveCell(cell);
            if (!resultCell) return;
            const label = formatResultNameHeader(resultCell, replaceUnderscores(cell.name), 'Trafo');
            const tapBlock = formatTapControlOnTrafo(cell);
            const text = `${label}
            P_HV[MW]: ${formatNumber(cell.p_hv_mw)}
            P_LV[MW]: ${formatNumber(cell.p_lv_mw)}
            i_HV[kA]: ${formatNumber(cell.i_hv_ka)}
            i_LV[kA]: ${formatNumber(cell.i_lv_ka)}
            loading[%]: ${formatNumber(cell.loading_percent)}${tapBlock}`;
            if (noteLargeResult(resultCell, text)) {
                processLoadingColor(graph, resultCell, cell.loading_percent);
                return;
            }
            const boxW = tapBlock ? 90 : 68;
            const boxH = tapBlock ? 88 : 64;
            updateSingleComponentResult(graph, resultCell, text, {
                width: boxW, height: boxH, positionX: -0.3, tagComponent: true
            });
            processLoadingColor(graph, resultCell, cell.loading_percent);
        });

        (dataJson.transformers3W || []).forEach((cell) => {
            const resultCell = resolveCell(cell);
            if (!resultCell) return;
            const label = formatResultNameHeader(resultCell, replaceUnderscores(cell.name), 'Trafo3W');
            const tapBlock = formatTapControlOnTrafo(cell);
            // P and Q at each winding terminal (pandapower: flow from the bus into the transformer).
            const windingLines = ['hv', 'mv', 'lv'].map((k) => {
                const q = cell[`q_${k}_mvar`];
                const qText = (typeof window !== 'undefined' && window.formatBranchTerminalQ)
                    ? window.formatBranchTerminalQ(q)
                    : `Q=${formatNumber(q)} MVar`;
                return `\n            ${k.toUpperCase()}: P=${formatNumber(cell[`p_${k}_mw`])} MW, ${qText}`;
            }).join('');
            const text = `${label}${windingLines}
            i_HV[kA]: ${formatNumber(cell.i_hv_ka)}
            i_MV[kA]: ${formatNumber(cell.i_mv_ka)}
            i_LV[kA]: ${formatNumber(cell.i_lv_ka)}
            loading[%]: ${formatNumber(cell.loading_percent)}${tapBlock}`;
            if (noteLargeResult(resultCell, text)) {
                processLoadingColor(graph, resultCell, cell.loading_percent);
                return;
            }
            const boxW = tapBlock ? 90 : 60;
            const boxH = tapBlock ? 72 : 50;
            updateSingleComponentResult(graph, resultCell, text, {
                width: boxW, height: boxH, positionX: -0.3, tagComponent: true
            });
            processLoadingColor(graph, resultCell, cell.loading_percent);
        });

        (dataJson.externalgrids || []).forEach((cell) => {
            const resultCell = resolveCell(cell);
            if (!resultCell) return;
            const label = formatResultNameHeader(resultCell, replaceUnderscores(cell.name), 'External Grid');
            const qLine = (typeof window !== 'undefined' && window.formatExternalGridReactiveQ)
                ? window.formatExternalGridReactiveQ(cell.q_mvar)
                : `Q[MVar]: ${formatNumber(cell.q_mvar)}`;
            const text = `${label}
            P[MW]: ${formatNumber(cell.p_mw)}
            ${qLine}
            PF: ${formatNumber(cell.pf)}
            Q/P: ${formatNumber(cell.q_p)}${formatExternalGridSourceNote(cell)}`;
            if (noteLargeResult(resultCell, text)) return;
            updateEdgeAttachedPlaceholder(graph, resultCell, text, { width: 95, height: 68, positionX: -0.3 });
        });

        (dataJson.staticgenerators || []).forEach((cell) => {
            const resultCell = resolveCell(cell);
            if (!resultCell) return;
            const styleStr = resultCell.style || '';
            const typeLabel = styleStr.includes('shapeELXXX=Wind Turbine') ? 'Wind Turbine' : 'Static Generator';
            const label = formatResultNameHeader(resultCell, replaceUnderscores(cell.name), typeLabel);
            const text = `${label}
            P[MW]: ${formatNumber(cell.p_mw)}
            Q[MVar]: ${formatNumber(cell.q_mvar)}`;
            if (noteLargeResult(resultCell, text)) return;
            updateEdgeAttachedPlaceholder(graph, resultCell, text, { width: 60, height: 40, positionX: -0.3 });
        });

        (dataJson.generators || []).forEach((cell) => {
            const resultCell = resolveCell(cell);
            if (!resultCell) return;
            const label = formatResultNameHeader(resultCell, replaceUnderscores(cell.name), 'Generator');
            const text = `${label}
            P[MW]: ${formatNumber(cell.p_mw)}
            Q[MVar]: ${formatNumber(cell.q_mvar)}
            U[degree]: ${formatNumber(cell.va_degree)}
            Um[pu]: ${formatNumber(cell.vm_pu)}${formatGeneratorQLimitNote(cell)}`;
            if (noteLargeResult(resultCell, text)) return;
            updateEdgeAttachedPlaceholder(graph, resultCell, text, { width: 60, height: 40, positionX: -0.3 });
        });

        (dataJson.shunts || []).forEach((cell) => {
            const resultCell = resolveCell(cell);
            if (!resultCell) return;
            const label = formatResultNameHeader(resultCell, replaceUnderscores(cell.name), 'Shunt');
            const shuntCtl = formatShuntControlOnShunt(cell);
            const ratingNote = formatShuntRatingNote(cell, resultCell);
            const text = `${label}
            P[MW]: ${formatNumber(cell.p_mw)}
            Q[MVar]: ${formatNumber(cell.q_mvar)}
            Um[pu]: ${formatNumber(cell.vm_pu)}${ratingNote}${shuntCtl}`;
            if (noteLargeResult(resultCell, text)) return;
            const boxW = ratingNote ? 220 : (shuntCtl ? 74 : 60);
            const boxH = 50 + (ratingNote ? 22 : 0) + (shuntCtl ? 22 : 0);
            updateSingleComponentResult(graph, resultCell, text, {
                width: boxW, height: boxH, positionX: -0.3
            });
        });

        (dataJson.capacitors || []).forEach((cell) => {
            const resultCell = resolveCell(cell);
            if (!resultCell) return;
            const label = formatResultNameHeader(resultCell, replaceUnderscores(cell.name), 'Capacitor');
            const text = `${label}
            P[MW]: ${formatNumber(cell.p_mw)}
            Q[MVar]: ${formatNumber(cell.q_mvar)}
            Um[pu]: ${formatNumber(cell.vm_pu)}`;
            if (noteLargeResult(resultCell, text)) return;
            updateSingleComponentResult(graph, resultCell, text, { width: 60, height: 40, positionX: -0.3 });
        });

        (dataJson.loads || []).forEach((cell) => {
            const resultCell = resolveCell(cell);
            if (!resultCell) return;
            const label = formatResultNameHeader(resultCell, replaceUnderscores(cell.name), 'Load');
            const text = `${label}
            P[MW]: ${formatNumber(cell.p_mw)}
            Q[MVar]: ${formatNumber(cell.q_mvar)}`;
            if (noteLargeResult(resultCell, text)) return;
            updateEdgeAttachedPlaceholder(graph, resultCell, text, { width: 60, height: 40, positionX: -0.3 });
        });

        (dataJson.storages || []).forEach((cell) => {
            const resultCell = resolveCell(cell);
            if (!resultCell) return;
            const label = formatResultNameHeader(resultCell, replaceUnderscores(cell.name), 'Storage');
            const loadLine = cell.loading_percent != null
                ? `\n            Loading[%]: ${formatNumber(cell.loading_percent, 1)}` : '';
            const text = `${label}
            P[MW]: ${formatNumber(cell.p_mw)}
            Q[MVar]: ${formatNumber(cell.q_mvar)}${loadLine}`;
            if (noteLargeResult(resultCell, text)) {
                processLoadingColor(graph, resultCell, cell.loading_percent);
                return;
            }
            updateEdgeAttachedPlaceholder(graph, resultCell, text, { width: 70, height: 80, positionX: -0.3 });
            processLoadingColor(graph, resultCell, cell.loading_percent);
        });

        (dataJson.svcs || []).forEach((cell) => {
            const resultCell = resolveCell(cell);
            if (!resultCell) return;
            const label = formatResultNameHeader(resultCell, replaceUnderscores(cell.name), 'SVC');
            const text = `${label}
            P[MW]: ${formatNumber(cell.p_mw)}
            Q[MVar]: ${formatNumber(cell.q_mvar)}
            Um[pu]: ${formatNumber(cell.vm_pu)}`;
            if (noteLargeResult(resultCell, text)) return;
            updateEdgeAttachedPlaceholder(graph, resultCell, text, { width: 70, height: 56, positionX: -0.3 });
        });

        (dataJson.sscs || []).forEach((cell) => {
            const resultCell = resolveCell(cell);
            if (!resultCell) return;
            const label = formatResultNameHeader(resultCell, replaceUnderscores(cell.name), 'SSC');
            // pandapower load convention: negative q_mvar = STATCOM supplies Q.
            const note = cell.forced_to_rating
                ? '\n            (held at its Q rating for this point)'
                : (cell.controller ? `\n            Led by ${cell.controller}` : '');
            const qSsc = Number(cell.q_mvar);
            const qWord = !Number.isFinite(qSsc) || Math.abs(qSsc) < 1e-3
                ? ''
                : (qSsc > 0 ? ' (absorbed, inductive)' : ' (supplied, capacitive)');
            const text = `${label}
            q_mvar: ${formatNumber(cell.q_mvar)}${qWord}
            vm_pu: ${formatNumber(cell.vm_pu)}${note}`;
            if (noteLargeResult(resultCell, text)) return;
            updateSingleComponentResult(graph, resultCell, text, { width: 80, height: 56, positionX: -0.3 });
        });

        (dataJson.switches || []).forEach((cell) => {
            const resultCell = resolveCell(cell);
            if (!resultCell) return;
            const label = formatResultNameHeader(resultCell, replaceUnderscores(cell.name), 'Switch');
            const text = `${label}
closed: ${(cell.closed === false || cell.closed === 'false') ? 'false' : 'true'}
P_from[MW]: ${formatNumber(cell.p_from_mw)}
Q_from[MVar]: ${formatNumber(cell.q_from_mvar)}
P_to[MW]: ${formatNumber(cell.p_to_mw)}
Q_to[MVar]: ${formatNumber(cell.q_to_mvar)}
i[kA]: ${formatNumber(cell.i_ka)}
Loading[%]: ${formatNumber(cell.loading_percent, 1)}`;
            if (noteLargeResult(resultCell, text)) {
                processLoadingColor(graph, resultCell, cell.loading_percent);
                return;
            }
            updateOrCreatePlaceholder(graph, resultCell, text, {
                width: 78, height: 102, positionX: 0, positionY: 0, offsetXDelta: 90, connectedToId: resultCell.id
            });
            processLoadingColor(graph, resultCell, cell.loading_percent);
        });
    } finally {
        finishBranchColours(graph);
        model.endUpdate();
        // Colours alone are drawn by the update itself; a refresh would draw the whole diagram a second time
        if (!colorOnly && graph.getView?.().refresh) graph.getView().refresh();
        if (!colorOnly && typeof window !== 'undefined' && typeof window.repositionAllResultBoxes === 'function') {
            window.repositionAllResultBoxes(graph);
        }
    }

    if (colorOnly) bindLoadFlowSelectionPanel(graph, selectionTexts);
    else clearLoadFlowSelectionPanel(graph);

    try {
        window.__electrisimLastLoadFlowResultJson = dataJson;
    } catch (_) { /* non-browser */ }

    try {
        if (colorOnly) return;
        const wantAnim = typeof window.readSavedAnimatePowerFlow === 'function'
            ? window.readSavedAnimatePowerFlow()
            : false;
        if (wantAnim && typeof window.startLoadFlowPowerAnimation === 'function') {
            window.startLoadFlowPowerAnimation(graph, dataJson);
        } else if (typeof window.stopLoadFlowPowerAnimation === 'function') {
            window.stopLoadFlowPowerAnimation();
        }
    } catch (e) {
        console.warn('Load flow animation skipped:', e);
    }
}

if (typeof window !== 'undefined') {
    window.applyLoadFlowResultsToGraph = applyLoadFlowResultsToGraph;
}
