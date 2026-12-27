/**
 * Connection Lock: keeps the electrical connections of the diagram correct while drawing.
 *
 *  - Auto-connect: an element dropped at a busbar is connected to it, and wires stay straight when
 *    something is moved (autoConnect/). An end of a line or connection released near a busbar (or,
 *    for a connection from a busbar, near an element) is connected to it. While dragging, the shape
 *    it will connect to is outlined in green.
 *  - Lock: dropping the connected end of a line in empty space keeps the connection, and moving
 *    a line or a selection does not disconnect it from the busbars that stay in place.
 *  - Markers: free ends of lines and connections get a red dot, elements without a connection a
 *    red badge, so a connection that only looks right is visible at once.
 *  - Simulate > Check Connections: lists free ends, unconnected elements, lines between busbars of
 *    different voltage, transformers on busbars that match no winding, AC/DC mix-ups.
 *
 * On by default; Simulate > Connection Lock turns it off (stored in localStorage).
 * The rules themselves are in utils/connectionRules.js.
 */
import { installFlowArrows } from './results/flowArrows.js?v=63eb29b866';
import { installAutoConnect } from './autoConnect/index.js?v=258f1c5816';
import {
    shapeFromStyle,
    vertexKind,
    edgeKind,
    isElectricalEdgeKind,
    snapKinds,
    pickSnapTarget,
    busConnectionPoint,
    findOpenEnds,
    findUnconnectedElements,
    indexModel,
    checkConnections,
    summariseModel
} from './utils/connectionRules.js?v=1e1bc3e602';
import { installBusbarLeads } from './utils/busbarLeads.js?v=52148de930';

export const CONNECTION_LOCK_STORAGE = 'electrisim.connectionLock';
const SNAP_PX = 22;          // screen pixels around a shape that count as "on" it
const SNAP_MODEL_MAX = 60;   // never further than this in diagram units (zoomed out)
const GREEN = '#16a34a';
const RED = '#dc2626';

let enabled = (() => {
    try { return localStorage.getItem(CONNECTION_LOCK_STORAGE) !== 'off'; } catch (e) { return true; }
})();
const installedGraphs = new Set();
let prototypesPatched = false;
let moveToastShown = false;

export function isConnectionLockEnabled() {
    return enabled;
}

export function setConnectionLockEnabled(on) {
    enabled = !!on;
    try { localStorage.setItem(CONNECTION_LOCK_STORAGE, enabled ? 'on' : 'off'); } catch (e) { /* private mode */ }
    installedGraphs.forEach(g => g.__esimConnLock && g.__esimConnLock.refreshMarkers(true));
    showToast(enabled
        ? 'Connection Lock is on: elements and line ends connect to busbars and stay connected.'
        : 'Connection Lock is off: nothing is connected by itself and moving a line disconnects it.');
}

/* ------------------------------------------------------------------ cell helpers */

function shapeOf(cell) {
    return cell ? shapeFromStyle(cell.style) : '';
}

function kindOfVertex(graph, cell) {
    if (!cell || !graph.model.isVertex(cell)) return cell ? 'other' : null;
    return vertexKind(shapeOf(cell), cell.style);
}

function edgeKindOf(graph, edge, styleOverride) {
    const m = graph.model;
    const style = styleOverride != null ? styleOverride : edge && edge.style;
    return edgeKind(shapeFromStyle(style), kindOfVertex(graph, edge ? m.getTerminal(edge, true) : null),
        kindOfVertex(graph, edge ? m.getTerminal(edge, false) : null));
}

function attrOf(cell, name) {
    const v = cell && cell.value;
    if (v && typeof v.getAttribute === 'function') return v.getAttribute(name);
    return null;
}

function displayName(cell) {
    const n = attrOf(cell, 'name');
    if (n && String(n).trim()) return String(n).trim();
    const shape = shapeOf(cell);
    return shape && shape !== 'NotEditableLine' ? shape : 'the shape';
}

/** The whole diagram as the light model used by connectionRules.js. */
export function lightModel(graph) {
    const m = graph.model;
    const out = [];
    const ATTRS = ['vn_kv', 'vn_hv_kv', 'vn_mv_kv', 'vn_lv_kv'];
    for (const id in m.cells) {
        if (!Object.prototype.hasOwnProperty.call(m.cells, id)) continue;
        const c = m.cells[id];
        if (!c || c === m.root || m.getParent(c) === m.root) continue; // root and layers
        if (!m.isEdge(c) && !m.isVertex(c)) continue;
        const attrs = {};
        for (const a of ATTRS) { const v = attrOf(c, a); if (v != null && v !== '') attrs[a] = v; }
        const src = m.isEdge(c) ? m.getTerminal(c, true) : null;
        const tgt = m.isEdge(c) ? m.getTerminal(c, false) : null;
        out.push({
            id: c.id,
            isEdge: m.isEdge(c),
            shape: shapeOf(c),
            style: c.style || '',
            name: attrOf(c, 'name') || '',
            attrs,
            source: src ? src.id : null,
            target: tgt ? tgt.id : null
        });
    }
    return out;
}

/* ------------------------------------------------------------------ snapping */

/** Shapes on screen that an end of `edge` may snap to (screen coordinates). */
function snapCandidates(graph, exclude) {
    const out = [];
    const states = graph.view.states;
    if (!states || typeof states.visit !== 'function') return out;
    states.visit((key, state) => {
        const cell = state && state.cell;
        if (!cell || !graph.model.isVertex(cell) || exclude.has(cell)) return;
        if (!graph.isCellVisible || graph.isCellVisible(cell)) {
            const kind = kindOfVertex(graph, cell);
            if (kind === 'other' || kind === 'control') return;
            out.push({ id: cell.id, cell, kind, x: state.x, y: state.y, width: state.width, height: state.height, state });
        }
    });
    return out;
}

/**
 * Snap target for an edge end at screen point `pt`.
 * @param {mxCell|null} edge the edge being moved (null for a new edge)
 * @param {mxCell|null} fixed the terminal at the other end
 * @param {string} kind edgeKind of the edge
 */
function findSnap(graph, edge, fixed, kind, pt) {
    if (!pt || !isElectricalEdgeKind(kind)) return null;
    const fixedKind = fixed ? kindOfVertex(graph, fixed) : null;
    const kinds = snapKinds(kind, fixedKind, !edge);
    if (!kinds.length) return null;
    const exclude = new Set([fixed, edge].filter(Boolean));
    const cands = snapCandidates(graph, exclude);
    const maxDist = Math.min(SNAP_PX, SNAP_MODEL_MAX * graph.view.scale);
    const best = pickSnapTarget(pt, cands, maxDist, kinds);
    if (!best) return null;
    const cand = cands.find(c => c.id === best.id);
    return cand ? { cell: cand.cell, kind: cand.kind, state: cand.state, constraint: constraintFor(graph, cand, pt) } : null;
}

/** Where to attach: along a busbar at the release point, else the nearest fixed connection point. */
function constraintFor(graph, cand, pt) {
    if (cand.kind === 'bus' || cand.kind === 'dcbus') {
        const p = busConnectionPoint(pt, cand);
        return new mxConnectionConstraint(new mxPoint(p.x, p.y), false);
    }
    try {
        const all = graph.getAllConnectionConstraints(cand.state, false) || [];
        let best = null, bestD = Infinity;
        for (const c of all) {
            if (!c || !c.point) continue;
            const p = graph.getConnectionPoint(cand.state, c);
            if (!p) continue;
            const d = Math.hypot(p.x - pt.x, p.y - pt.y);
            if (d < bestD) { bestD = d; best = c; }
        }
        if (best) return best;
    } catch (e) { /* shapes without fixed points */ }
    return new mxConnectionConstraint();
}

function connectEnd(graph, edge, isSource, snap) {
    const m = graph.model;
    m.beginUpdate();
    try {
        graph.connectCell(edge, snap.cell, isSource, snap.constraint);
    } finally {
        m.endUpdate();
    }
}

/* ------------------------------------------------------------------ feedback */

function flash(graph, cell, color) {
    try {
        const state = graph.view.getState(cell);
        if (!state) return;
        const hl = new mxCellHighlight(graph, color || GREEN, 3);
        hl.highlight(state);
        setTimeout(() => hl.destroy(), 900);
    } catch (e) { /* cosmetic */ }
}

let toastEl = null;
let toastTimer = null;
/** A short message at the bottom of the window. */
export function showToast(text) {
    if (typeof document === 'undefined') return;
    if (!toastEl) {
        toastEl = document.createElement('div');
        toastEl.className = 'esim-connlock-toast';
        toastEl.setAttribute('role', 'status');
        // Below dialogs, whose buttons it would cover
        toastEl.style.cssText = 'position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:9000;'
            + 'max-width:560px;padding:9px 14px;border-radius:8px;background:#0f172a;color:#f8fafc;'
            + 'font:13px/1.4 system-ui,-apple-system,Segoe UI,sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.25);'
            + 'pointer-events:none;opacity:0;transition:opacity .15s';
        document.body.appendChild(toastEl);
    }
    toastEl.textContent = text;
    toastEl.style.opacity = '1';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { if (toastEl) toastEl.style.opacity = '0'; }, 3800);
}

/* ------------------------------------------------------------------ handler patches */

function patchPrototypes() {
    if (prototypesPatched || typeof mxEdgeHandler === 'undefined') return;
    prototypesPatched = true;

    // Remember where the mouse was released, in screen coordinates.
    const origMouseUp = mxEdgeHandler.prototype.mouseUp;
    mxEdgeHandler.prototype.mouseUp = function (sender, me) {
        try { this.__esimUpPoint = me ? new mxPoint(me.getGraphX(), me.getGraphY()) : null; } catch (e) { this.__esimUpPoint = null; }
        const graph = this.graph;
        const endCell = this.index != null && (this.isSource || this.isTarget) && this.state ? this.state.cell : null;
        try {
            return origMouseUp.apply(this, arguments);
        } finally {
            this.__esimUpPoint = null;
            // A refused or kept end leaves the model as it was, but the live preview edited the
            // cached style (entry/exit point): rebuild it so the line is drawn where it is connected.
            if (endCell && enabled && graph && graph.__esimConnLock) {
                try {
                    const st = graph.view.getState(endCell);
                    if (st) {
                        st.invalidStyle = true;
                        graph.view.invalidate(endCell, true, true);
                        graph.view.validate();
                    }
                } catch (e) { /* cosmetic */ }
            }
        }
    };

    // An end released on no shape: snap to a busbar nearby, or keep the old connection.
    const origChangeTerminalPoint = mxEdgeHandler.prototype.changeTerminalPoint;
    mxEdgeHandler.prototype.changeTerminalPoint = function (edge, point, isSource, clone) {
        const graph = this.graph;
        try {
            if (enabled && !clone && graph && graph.__esimConnLock && edge) {
                const kind = edgeKindOf(graph, edge);
                if (isElectricalEdgeKind(kind)) {
                    const pt = this.__esimUpPoint || toScreen(graph, edge, point);
                    const fixed = graph.model.getTerminal(edge, !isSource);
                    const snap = findSnap(graph, edge, fixed, kind, pt);
                    if (snap) {
                        connectEnd(graph, edge, isSource, snap);
                        flash(graph, snap.cell);
                        showToast(`Connected to ${displayName(snap.cell)}.`);
                        return edge;
                    }
                    const current = graph.model.getTerminal(edge, isSource);
                    if (current) {
                        // The live preview edited the cached style (entry/exit point); rebuild it.
                        const st = graph.view.getState(edge);
                        if (st) st.invalidStyle = true;
                        graph.view.invalidate(edge, true, true);
                        graph.view.validate();
                        flash(graph, current);
                        showToast(`Still connected to ${displayName(current)}: drop the end on a busbar to move it. `
                            + 'Simulate > Connection Lock turns this off.');
                        return edge;
                    }
                }
            }
        } catch (e) {
            console.warn('Connection Lock: auto-connect skipped', e);
        }
        return origChangeTerminalPoint.apply(this, arguments);
    };
}

function toScreen(graph, edge, point) {
    const view = graph.view;
    const s = view.scale, t = view.translate;
    const pstate = view.getState(graph.model.getParent(edge));
    const ox = pstate && pstate.origin ? pstate.origin.x : 0;
    const oy = pstate && pstate.origin ? pstate.origin.y : 0;
    return new mxPoint((point.x + ox + t.x) * s, (point.y + oy + t.y) * s);
}

function patchGraph(graph) {
    // Labels and result boxes belong to their symbol. A line released on the result box of a busbar was attached
    // to the box: it looked connected, and the busbar was not.
    const connectable = graph.isCellConnectable;
    graph.isCellConnectable = function (cell) {
        const parent = cell && this.model.getParent(cell);
        if (/^Result/.test(shapeOf(cell)) || (parent && kindOfVertex(this, parent) !== 'other' && kindOfVertex(this, parent))) return false;
        return connectable.apply(this, arguments);
    };

    // A new connection released near a busbar is connected to it.
    const ch = graph.connectionHandler;
    if (ch && !ch.__esimConnLock) {
        ch.__esimConnLock = true;
        const origConnect = ch.connect;
        ch.connect = function (source, target, evt, dropTarget) {
            try {
                if (enabled && target == null && source != null && this.currentPoint && this.first) {
                    const moved = Math.hypot(this.currentPoint.x - this.first.x, this.currentPoint.y - this.first.y);
                    const style = this.edgeState && this.edgeState.cell ? this.edgeState.cell.style : '';
                    const kind = edgeKind(shapeFromStyle(style), kindOfVertex(graph, source), null);
                    if (moved > 8 && isElectricalEdgeKind(kind)) {
                        const snap = findSnap(graph, null, source, kind, this.currentPoint);
                        if (snap) {
                            this.constraintHandler.currentConstraint = snap.constraint;
                            target = snap.cell;
                            flash(graph, snap.cell);
                            showToast(`Connected to ${displayName(snap.cell)}.`);
                        }
                    }
                }
                // Released on the label or between two points of a busbar: connect there, not in its middle
                const kindT = target && kindOfVertex(graph, target);
                if ((kindT === 'bus' || kindT === 'dcbus') && this.currentPoint && !this.constraintHandler.currentConstraint) {
                    const st = graph.view.getState(target);
                    if (st) this.constraintHandler.currentConstraint = constraintFor(graph, { kind: kindT, x: st.x, y: st.y, width: st.width, height: st.height, state: st }, this.currentPoint);
                }
            } catch (e) {
                console.warn('Connection Lock: auto-connect skipped', e);
            }
            // The connection with its data is one step to undo.
            graph.model.beginUpdate();
            try {
                return origConnect.call(this, source, target, evt, dropTarget);
            } finally {
                graph.model.endUpdate();
            }
        };
    }

    // While drawing or moving an end: refuse a target that makes a wrong connection
    // (draw.io then outlines it in red and leaves the edge as it was).
    const origValidation = graph.getEdgeValidationError;
    graph.getEdgeValidationError = function (edge, source, target) {
        const err = origValidation.apply(this, arguments);
        if (err != null || !enabled) return err;
        try {
            const msg = wrongConnectionMessage(this, edge, source, target);
            if (msg) {
                showToast(msg);
                return '';
            }
        } catch (e) {
            console.warn('Connection Lock: validation skipped', e);
        }
        return err;
    };

    // Moving lines (alone or with elements) keeps them on the busbars that stay in place.
    const origDisconnect = graph.disconnectGraph;
    graph.disconnectGraph = function (cells) {
        if (enabled && Array.isArray(cells)) {
            const kept = cells.filter(c => this.model.isEdge(c) && isElectricalEdgeKind(edgeKindOf(this, c))
                && (this.model.getTerminal(c, true) || this.model.getTerminal(c, false)));
            if (kept.length) {
                cells = cells.filter(c => !kept.includes(c));
                if (!moveToastShown) {
                    moveToastShown = true;
                    showToast('Lines and connections stay connected while moving (Connection Lock).');
                }
            }
        }
        return origDisconnect.call(this, cells);
    };
}

/**
 * Message when the end being drawn or moved would make a wrong connection, else null.
 * Only during an interactive drag (connection handler or an edge end handle), so files,
 * paste and undo are never affected.
 */
function wrongConnectionMessage(graph, edge, source, target) {
    let fixed, moving, style;
    const ch = graph.connectionHandler;
    if (!edge && ch && typeof ch.isConnecting === 'function' && ch.isConnecting()) {
        fixed = source;
        moving = target;
        style = ch.edgeState && ch.edgeState.cell ? ch.edgeState.cell.style : '';
    } else if (edge) {
        const h = graph.selectionCellsHandler && graph.selectionCellsHandler.getHandler(edge);
        if (!h || h.index == null || !(h.isSource || h.isTarget)) return null;
        fixed = h.isSource ? target : source;
        moving = h.isSource ? source : target;
        style = edge.style;
    } else {
        return null;
    }
    if (!moving) return null;
    const fixedKind = fixed ? kindOfVertex(graph, fixed) : null;
    const movingKind = kindOfVertex(graph, moving);
    if (!edge && fixedKind === 'bus' && movingKind === 'bus') return null; // becomes a Line (resultBoxes.js)
    const kind = edgeKind(shapeFromStyle(style), fixedKind, movingKind);
    const what = shapeOf(moving) || 'shape';
    if (kind === 'line') {
        if (movingKind === 'bus' || movingKind === 'switch' || movingKind === 'linevertex') return null;
        if (movingKind === 'dcbus') return `${displayName(moving)} is a DC busbar: an AC line connects AC busbars.`;
        return `A line connects busbars, not ${what === 'shape' ? 'this shape' : `${what} "${displayName(moving)}"`}: drop the end on a busbar.`;
    }
    if (kind === 'dcline') {
        return movingKind === 'dcbus' ? null : 'A DC line connects DC busbars: drop the end on a DC busbar.';
    }
    if (kind === 'connector') {
        if (fixedKind === 'element' && movingKind === 'element') {
            return `${displayName(fixed)} cannot connect directly to ${displayName(moving)}: connect both to a busbar.`;
        }
        if ((fixedKind === 'bus' || fixedKind === 'dcbus') && (movingKind === 'bus' || movingKind === 'dcbus')) {
            if (fixedKind !== movingKind) return 'An AC and a DC busbar are joined by a converter (VSC).';
            if (fixedKind === 'dcbus') return 'Join two DC busbars with the DC Line symbol from the panel on the left.';
            return 'Join two busbars with a Line, a Switch or an Impedance, not a plain connection.';
        }
    }
    return null;
}

/* ------------------------------------------------------------------ live snap preview */

function activeDrag(graph) {
    const ch = graph.connectionHandler;
    if (ch && typeof ch.isConnecting === 'function' && ch.isConnecting() && ch.previous) {
        const style = ch.edgeState && ch.edgeState.cell ? ch.edgeState.cell.style : '';
        const hasTarget = (ch.marker && (ch.marker.markedState || ch.marker.hasValidState())) || (ch.constraintHandler && ch.constraintHandler.currentFocus);
        return { edge: null, fixed: ch.previous.cell, kind: edgeKind(shapeFromStyle(style), kindOfVertex(graph, ch.previous.cell), null), hasTarget };
    }
    const sel = graph.getSelectionCells ? graph.getSelectionCells() : [];
    for (const c of sel) {
        if (!graph.model.isEdge(c)) continue;
        const h = graph.selectionCellsHandler && graph.selectionCellsHandler.getHandler(c);
        if (h && h.index != null && (h.isSource || h.isTarget)) {
            const hasTarget = (h.marker && (h.marker.markedState || h.marker.hasValidState())) || (h.constraintHandler && h.constraintHandler.currentFocus);
            return { edge: c, fixed: graph.model.getTerminal(c, !h.isSource), kind: edgeKindOf(graph, c), hasTarget };
        }
    }
    return null;
}

function installSnapPreview(graph) {
    let hl = null;
    let shown = null;
    const hide = () => { if (hl) hl.hide(); shown = null; };
    graph.addMouseListener({
        mouseDown() { hide(); },
        mouseMove(sender, me) {
            if (!enabled) { if (shown) hide(); return; }
            const drag = activeDrag(graph);
            if (!drag || drag.hasTarget) { if (shown) hide(); return; }
            const snap = findSnap(graph, drag.edge, drag.fixed, drag.kind, new mxPoint(me.getGraphX(), me.getGraphY()));
            if (!snap) { if (shown) hide(); return; }
            if (shown === snap.cell) return;
            if (!hl) hl = new mxCellHighlight(graph, GREEN, 3, true);
            hl.highlight(snap.state);
            shown = snap.cell;
        },
        mouseUp() { hide(); }
    });
}

/* ------------------------------------------------------------------ markers */

const DOT_IMG = 'data:image/svg+xml,' + encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14"><circle cx="7" cy="7" r="5.5" fill="${RED}" stroke="#fff" stroke-width="1.5"/></svg>`);
const BADGE_IMG = 'data:image/svg+xml,' + encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><circle cx="8" cy="8" r="7" fill="${RED}" stroke="#fff" stroke-width="1.5"/>`
    + '<rect x="7" y="3.6" width="2" height="5.6" rx="1" fill="#fff"/><circle cx="8" cy="11.6" r="1.2" fill="#fff"/></svg>');

function endOverlay(graph, edge, end) {
    const ov = new mxCellOverlay(new mxImage(DOT_IMG, 14, 14),
        'Not connected: drag this end onto a busbar.', mxConstants.ALIGN_CENTER, mxConstants.ALIGN_MIDDLE, null, 'pointer');
    ov.__esimConnLock = true;
    ov.getBounds = function (state) {
        const pts = state && state.absolutePoints;
        const p = pts && pts.length ? (end === 'source' ? pts[0] : pts[pts.length - 1]) : null;
        if (!p) return mxCellOverlay.prototype.getBounds.apply(this, arguments);
        const s = Math.max(0.7, Math.min(1.4, state.view.scale));
        const w = this.image.width * s, h = this.image.height * s;
        return new mxRectangle(Math.round(p.x - w / 2), Math.round(p.y - h / 2), w, h);
    };
    ov.addListener(mxEvent.CLICK, () => graph.setSelectionCell(edge));
    return ov;
}

function badgeOverlay(graph, cell, have, need) {
    const tip = have === 0
        ? 'Not connected: move this element to a busbar, or draw a connection from it to one.'
        : `${have} of ${need} sides connected: connect every side to a busbar.`;
    const ov = new mxCellOverlay(new mxImage(BADGE_IMG, 16, 16), tip, mxConstants.ALIGN_RIGHT, mxConstants.ALIGN_TOP, new mxPoint(-2, 2), 'pointer');
    ov.__esimConnLock = true;
    ov.addListener(mxEvent.CLICK, () => graph.setSelectionCell(cell));
    return ov;
}

function installMarkers(graph) {
    const shown = new Map(); // cell id -> { cell, key, overlays }
    let timer = null;

    function wanted() {
        const out = new Map();
        if (!enabled) return out;
        const cells = lightModel(graph);
        const idx = indexModel(cells);
        for (const { edgeId, ends } of findOpenEnds(cells, idx)) {
            const cell = graph.model.getCell(edgeId);
            if (cell && graph.view.getState(cell)) out.set(edgeId, { cell, key: 'end:' + ends.join(','), ends });
        }
        for (const { id, have, need } of findUnconnectedElements(cells, idx)) {
            const cell = graph.model.getCell(id);
            if (cell && graph.view.getState(cell)) out.set(id, { cell, key: `el:${have}/${need}`, have, need });
        }
        return out;
    }

    function refresh(force) {
        timer = null;
        let want;
        try { want = wanted(); } catch (e) { console.warn('Connection Lock: markers skipped', e); return; }
        for (const [id, rec] of shown) {
            const w = want.get(id);
            const still = rec.overlays.every(o => (graph.getCellOverlays(rec.cell) || []).includes(o));
            if (force || !w || w.key !== rec.key || w.cell !== rec.cell || !still) {
                rec.overlays.forEach(o => { try { graph.removeCellOverlay(rec.cell, o); } catch (e) { /* cell gone */ } });
                shown.delete(id);
            }
        }
        for (const [id, w] of want) {
            if (shown.has(id)) continue;
            const overlays = w.ends
                ? w.ends.map(end => endOverlay(graph, w.cell, end))
                : [badgeOverlay(graph, w.cell, w.have, w.need)];
            overlays.forEach(o => graph.addCellOverlay(w.cell, o));
            shown.set(id, { cell: w.cell, key: w.key, overlays });
        }
    }

    const schedule = () => { if (timer == null) timer = setTimeout(() => refresh(false), 150); };
    graph.model.addListener(mxEvent.CHANGE, schedule);
    schedule();
    return { refresh: force => refresh(!!force) };
}

/* ------------------------------------------------------------------ install */

/**
 * Install the Connection Lock on the app's graph (index.html calls this once the app has started).
 */
export function installConnectionLock(ui) {
    const graph = ui && ui.editor && ui.editor.graph;
    if (!graph || graph.__esimConnLock) return;
    patchPrototypes();
    patchGraph(graph);
    installSnapPreview(graph);
    installAutoConnect(graph, { ui, isOn: () => enabled, toast: showToast, flash: (cell) => flash(graph, cell) });
    installBusbarLeads(graph);
    installFlowArrows(graph); // behind it: the arrows follow the wires, when these are straight again
    const markers = installMarkers(graph);
    graph.__esimConnLock = { refreshMarkers: force => markers.refresh(force) };
    installedGraphs.add(graph);
    window.ElectrisimConnectionLock = {
        isEnabled: isConnectionLockEnabled,
        setEnabled: setConnectionLockEnabled,
        toggle: () => setConnectionLockEnabled(!enabled),
        check: () => openConnectionCheck(ui)
    };
}

/* ------------------------------------------------------------------ Check Connections dialog */

const CHECK_STYLE_ID = 'esim-conncheck-style';
const CHECK_CSS = `
.esim-cc{font:13px/1.45 system-ui,-apple-system,Segoe UI,sans-serif;color:#1e293b;display:flex;flex-direction:column;height:100%;box-sizing:border-box}
.esim-cc h2{font-size:17px;margin:0 0 4px}
.esim-cc .sub{color:#64748b;margin:0 0 10px}
.esim-cc .sum{padding:9px 12px;border-radius:8px;margin-bottom:10px;font-weight:600}
.esim-cc .sum.ok{background:#f0fdf4;border:1px solid #86efac;color:#166534}
.esim-cc .sum.warn{background:#fffbeb;border:1px solid #fcd34d;color:#92400e}
.esim-cc .sum.err{background:#fef2f2;border:1px solid #fca5a5;color:#991b1b}
.esim-cc .list{flex:1;overflow:auto;border:1px solid #e2e8f0;border-radius:8px}
.esim-cc .item{display:flex;gap:10px;padding:8px 12px;border-bottom:1px solid #f1f5f9;cursor:pointer}
.esim-cc .item:hover{background:#f8fafc}
.esim-cc .item:last-child{border-bottom:0}
.esim-cc .tag{flex:0 0 auto;font-size:11px;font-weight:700;border-radius:4px;padding:1px 6px;height:fit-content;margin-top:2px}
.esim-cc .tag.error{background:#fee2e2;color:#991b1b}
.esim-cc .tag.warning{background:#fef3c7;color:#92400e}
.esim-cc .t{font-weight:600}
.esim-cc .d{color:#475569;font-size:12px}
.esim-cc .foot{display:flex;gap:8px;justify-content:space-between;align-items:center;margin-top:10px}
.esim-cc .foot .lock{color:#475569;font-size:12px}
.esim-cc button{font:inherit;border-radius:6px;padding:6px 14px;border:1px solid #cbd5e1;background:#fff;cursor:pointer}
.esim-cc button.primary{background:#2563eb;border-color:#2563eb;color:#fff}
.esim-cc button:hover{filter:brightness(.96)}
`;

function ensureCheckStyle() {
    if (document.getElementById(CHECK_STYLE_ID)) return;
    const st = document.createElement('style');
    st.id = CHECK_STYLE_ID;
    st.textContent = CHECK_CSS;
    document.head.appendChild(st);
}

/** Run the check and show the result (Simulate > Check Connections). */
export function openConnectionCheck(ui) {
    const graph = ui && ui.editor && ui.editor.graph;
    if (!graph) return;
    if (!graph.__esimConnLock) installConnectionLock(ui);
    ensureCheckStyle();
    const cells = lightModel(graph);
    const issues = checkConnections(cells);
    const counts = summariseModel(cells);
    const nErr = issues.filter(i => i.severity === 'error').length;
    const nWarn = issues.length - nErr;

    const root = document.createElement('div');
    root.className = 'esim-cc';
    const h = document.createElement('h2');
    h.textContent = 'Check Connections';
    const sub = document.createElement('p');
    sub.className = 'sub';
    sub.textContent = `${counts.buses} busbars, ${counts.lines} lines, ${counts.elements} elements and switches, ${counts.connections} connections checked.`;
    const sum = document.createElement('div');
    if (!issues.length) {
        sum.className = 'sum ok';
        sum.textContent = '✓ Every line and element is connected, and the busbar voltages fit.';
    } else {
        sum.className = nErr ? 'sum err' : 'sum warn';
        sum.textContent = [nErr ? `${nErr} error${nErr > 1 ? 's' : ''}` : '', nWarn ? `${nWarn} warning${nWarn > 1 ? 's' : ''}` : '']
            .filter(Boolean).join(', ') + ' — click a row to find it on the diagram.';
    }
    root.append(h, sub, sum);

    let close = () => ui.hideDialog();
    if (issues.length) {
        const list = document.createElement('div');
        list.className = 'list';
        for (const it of issues) {
            const row = document.createElement('div');
            row.className = 'item';
            row.tabIndex = 0;
            const tag = document.createElement('span');
            tag.className = 'tag ' + it.severity;
            tag.textContent = it.severity === 'error' ? 'Error' : 'Warning';
            const body = document.createElement('div');
            const t = document.createElement('div');
            t.className = 't';
            t.textContent = it.title;
            const d = document.createElement('div');
            d.className = 'd';
            d.textContent = it.detail;
            body.append(t, d);
            row.append(tag, body);
            const go = () => {
                const cell = graph.model.getCell(it.cellId);
                close();
                if (!cell) return;
                graph.setSelectionCell(cell);
                graph.scrollCellToVisible(cell, true);
                flash(graph, cell, it.severity === 'error' ? RED : '#d97706');
            };
            row.addEventListener('click', go);
            row.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
            list.appendChild(row);
        }
        root.appendChild(list);
    } else {
        const spacer = document.createElement('div');
        spacer.style.flex = '1';
        root.appendChild(spacer);
    }

    const foot = document.createElement('div');
    foot.className = 'foot';
    const lock = document.createElement('span');
    lock.className = 'lock';
    lock.textContent = enabled
        ? 'Connection Lock is on: elements and line ends connect to busbars, free ends show a red dot.'
        : 'Connection Lock is off (Simulate > Connection Lock).';
    const ok = document.createElement('button');
    ok.className = 'primary';
    ok.textContent = 'Close';
    ok.addEventListener('click', () => close());
    foot.append(lock, ok);
    root.appendChild(foot);

    const height = issues.length ? Math.min(560, 230 + issues.length * 52) : 230;
    ui.showDialog(root, 640, height, true, true);
    setTimeout(() => ok.focus(), 0);
    return { issues, counts };
}

