// graphEditor.js - runs the AI agent's tool calls on the diagram (mxGraph).
//
// Elements get the same data as a palette drop: the configure function of their type fills the
// value (captured on a stand-in graph, so the defaults stay in one place), then the agent's
// parameters are applied on top. Each changing tool call is one model update, so it is one
// step in Edit > Undo, and a whole request can be undone from the agent panel.

import * as configure from '../configureAttributes.js?v=084bbcda00';
import { syncInServiceCellStyle } from '../utils/inServiceCellStyle.js?v=594274239c';
import { checkConnections } from '../utils/connectionRules.js?v=c4d8763e44';
import {
    ELEMENT_TYPES, LINE_TYPE, INTERNAL_ATTRIBUTES, groupParameters, shapeOfStyle, canonicalType,
    snapBusFraction, connectorStyle, lineStyle, freeSlotOnBus, centreBetween, requiredTerminals,
    isSectionMarker,
} from './elementCatalog.js?v=c87bd080ad';
import { arrangeNetwork, showWholeNetwork } from '../networkLayout.js?v=c78d12497c';
import { coerceParameters, closest, searchRows } from './agentTools.js?v=84f6b0be07';

export class AgentToolError extends Error {}

const fail = (msg) => { throw new AgentToolError(msg); };

/* ------------------------------------------------------------------ cell helpers */

function attrOf(cell, name) {
    const v = cell?.value;
    if (!v || typeof v !== 'object' || typeof v.getAttribute !== 'function') return null;
    return v.hasAttribute?.(name) ? v.getAttribute(name) : null;
}

function attrPairs(cell) {
    const a = cell?.value?.attributes;
    const out = [];
    if (!a) return out;
    for (let i = 0; i < a.length; i++) out.push([a[i].nodeName, a[i].nodeValue]);
    return out;
}

function shapeOf(cell) {
    return shapeOfStyle(cell?.style);
}

function isBusCell(cell) {
    if (!cell || cell.edge) return false;
    const s = shapeOf(cell);
    return s === 'Bus' || s === 'DC Bus' || s === 'Busbar' ||
        (!s && /shape=mxgraph\.electrical\.transmission\.busbar/.test(String(cell.style || '')));
}

function isDcBus(cell) {
    return shapeOf(cell) === 'DC Bus';
}

function isLineEdge(cell) {
    return !!cell?.edge && (shapeOf(cell) === 'Line' || shapeOf(cell) === 'Line 1ph');
}

function isElementCell(cell) {
    return !!cell && !cell.edge && !isBusCell(cell) && !!ELEMENT_TYPES[shapeOf(cell)];
}

/** Busbars, lines and placeable elements (not labels, result boxes or connectors). */
function isNetworkCell(cell) {
    if (!cell) return false;
    if (cell.geometry?.relative && !cell.edge) return false;
    return isBusCell(cell) || isLineEdge(cell) || isElementCell(cell);
}

function typeOf(cell) {
    if (isLineEdge(cell)) return 'Line';
    if (isBusCell(cell)) return isDcBus(cell) ? 'DC Bus' : 'Bus';
    return shapeOf(cell);
}

function nameOf(cell) {
    const n = attrOf(cell, 'name');
    return n != null && String(n).trim() !== '' ? String(n) : null;
}

/** A name as shown to the model: long text (pasted documents, planted instructions) cut short. */
function shownName(n) {
    return n != null && n.length > 80 ? `${n.slice(0, 79)}…` : n;
}

function label(cell) {
    const n = shownName(nameOf(cell));
    return n ? `${typeOf(cell)} "${n}"` : `${typeOf(cell)} ${cell.id}`;
}

function num(v) {
    if (v == null || v === '') return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
}

/** Stored value -> compact JSON value (numbers as numbers, flags as booleans, long JSON shortened). */
function compactValue(v) {
    if (v == null) return v;
    const s = String(v);
    if (/^(true|false)$/i.test(s)) return s.toLowerCase() === 'true';
    if (s.trim() !== '' && Number.isFinite(Number(s)) && !/^0\d/.test(s.trim())) return Number(s);
    if (s.length > 160) return `<${s.trim().startsWith('[') || s.trim().startsWith('{') ? 'JSON' : 'text'}, ${s.length} characters>`;
    return s;
}

function round(v) {
    return Math.round(v);
}

/** Absolute bounds of a vertex (cells inside groups are offset by their parents). */
function boundsOf(graph, cell) {
    const g = graph.getModel().getGeometry(cell);
    if (!g) return null;
    let x = g.x, y = g.y;
    let p = graph.getModel().getParent(cell);
    while (p && graph.getModel().isVertex(p) && p.geometry && !p.geometry.relative) {
        x += p.geometry.x;
        y += p.geometry.y;
        p = graph.getModel().getParent(p);
    }
    return { x, y, w: g.width, h: g.height };
}

function allCells(graph) {
    const cells = graph.getModel().cells || {};
    return Object.keys(cells).map(k => cells[k]).filter(Boolean);
}

function networkCells(graph) {
    return allCells(graph).filter(isNetworkCell);
}

function otherEnd(edge, cell) {
    if (!edge) return null;
    if (edge.source === cell) return edge.target;
    if (edge.target === cell) return edge.source;
    return null;
}

function edgesOf(graph, cell) {
    return (graph.getModel().getEdges(cell) || []).filter(e => e && e.edge);
}

/** The point an edge uses on `cell` ([x, y] in the cell, 0..1), or null when it floats. */
function pinOnCell(edge, cell) {
    const st = String(edge?.style || '');
    const prefix = edge.source === cell ? 'exit' : 'entry';
    const mx = new RegExp(`(?:^|;)${prefix}X=([-0-9.]+)`).exec(st);
    const my = new RegExp(`(?:^|;)${prefix}Y=([-0-9.]+)`).exec(st);
    return mx && my ? [Number(mx[1]), Number(my[1])] : null;
}

/**
 * Which terminal of an element each connection uses: by the pin the connection leaves from
 * (palette symbols), else by busbar voltage (transformers) or order.
 * Returns { terminal: neighbourCell }.
 */
function terminalsOf(graph, cell) {
    const def = ELEMENT_TYPES[shapeOf(cell)];
    const out = {};
    if (!def?.terminals) return out;
    const names = Object.keys(def.terminals);
    const conns = [];
    for (const e of edgesOf(graph, cell)) {
        const peer = otherEnd(e, cell);
        if (!peer || peer === cell) continue;
        conns.push({ edge: e, peer, pin: pinOnCell(e, cell) });
    }
    if (names.length === 1) {
        if (conns[0]) out[names[0]] = conns[0].peer;
        return out;
    }
    const free = new Set(names);
    const rest = [];
    for (const c of conns) {
        if (!c.pin) { rest.push(c); continue; }
        let best = null, bestD = 0.2;
        for (const n of free) {
            const p = def.terminals[n];
            const d = Math.hypot(p[0] - c.pin[0], p[1] - c.pin[1]);
            if (d < bestD) { best = n; bestD = d; }
        }
        if (best) { out[best] = c.peer; free.delete(best); } else rest.push(c);
    }
    if (rest.length) {
        const byKv = rest.slice().sort((a, b) => (num(attrOf(b.peer, 'vn_kv')) ?? 0) - (num(attrOf(a.peer, 'vn_kv')) ?? 0));
        const order = names.filter(n => free.has(n));
        byKv.forEach((c, i) => { if (order[i]) out[order[i]] = c.peer; });
    }
    return out;
}

function edgeAtTerminal(graph, cell, terminal) {
    const def = ELEMENT_TYPES[shapeOf(cell)];
    const map = terminalsOf(graph, cell);
    const peer = map[terminal];
    if (!peer) return null;
    const edges = edgesOf(graph, cell).filter(e => otherEnd(e, cell) === peer);
    if (edges.length <= 1 || !def?.terminals?.[terminal]) return edges[0] || null;
    const want = def.terminals[terminal];
    return edges.sort((a, b) => {
        const pa = pinOnCell(a, cell) || [9, 9], pb = pinOnCell(b, cell) || [9, 9];
        return Math.hypot(pa[0] - want[0], pa[1] - want[1]) - Math.hypot(pb[0] - want[0], pb[1] - want[1]);
    })[0];
}

/* ------------------------------------------------------------------ configured values */

/**
 * Run a configure function on a stand-in graph: the value it would set and the label
 * children it would add. Keeps the palette defaults in configureAttributes.js only.
 */
function captureConfigure(fnName, options = {}) {
    const fn = configure[fnName];
    if (typeof fn !== 'function') fail(`Electrisim has no ${fnName}.`);
    let value = null;
    const labels = [];
    const model = {
        setValue: (_cell, v) => { value = v; },
        getValue: () => null,
        getStyle: () => '',
    };
    const stand = {
        getModel: () => model,
        insertVertex: (_parent, _id, text, x, y, _w, _h, style) => { labels.push({ text, x, y, style }); return null; },
        setCellStyle: () => {},
    };
    fn(stand, {}, options);
    if (!value) fail(`${fnName} gave no data.`);
    return { value, labels };
}

const CONFIGURE_FOR = (type) => {
    if (type === 'Line') return 'configureLineAttributes';
    return ELEMENT_TYPES[type]?.configure;
};

function defaultsOf(type) {
    const fnName = CONFIGURE_FOR(type);
    if (!fnName) fail(`Unknown element type "${type}".`);
    const { value } = captureConfigure(fnName, {});
    const known = {};
    const a = value.attributes;
    for (let i = 0; i < a.length; i++) known[a[i].nodeName] = a[i].nodeValue;
    return { value, known };
}

function currentParams(cell) {
    const known = {};
    for (const [n, v] of attrPairs(cell)) known[n] = v;
    return known;
}

const SETTABLE_INTERNAL = new Set([...INTERNAL_ATTRIBUTES]);

function applyValues(value, values) {
    for (const [k, v] of Object.entries(values)) value.setAttribute(k, v);
}

/* ------------------------------------------------------------------ libraries */

let libraryCache = null;
async function libraries() {
    if (libraryCache) return libraryCache;
    const [lines, trafos, trafos3w] = await Promise.all([
        import('../lineLibraryDialog.js?v=d739e1cd00').catch(() => ({})),
        import('../transformerLibraryDialog.js?v=0177a198d9').catch(() => ({})),
        import('../threeWindingTransformerLibraryDialog.js?v=d0283606d3').catch(() => ({})),
    ]);
    const merge = (base, key) => {
        const rows = Array.isArray(base) ? base.slice() : [];
        try {
            const saved = JSON.parse(localStorage.getItem(key) || '[]');
            if (Array.isArray(saved)) {
                for (const r of saved) if (r?.name && !rows.some(x => x.name === r.name)) rows.push(r);
            }
        } catch (e) { /* storage unavailable */ }
        return rows;
    };
    libraryCache = {
        line: merge(lines.rowDefsLineLibrary, 'electrisim.userLineTypes'),
        transformer: merge(trafos.rowDefsTransformerLibrary, 'electrisim.userTransformerTypes'),
        three_winding_transformer: merge(trafos3w.rowDefsThreeWindingTransformerLibrary, 'electrisim.userTrafo3wTypes'),
    };
    return libraryCache;
}

async function libraryRow(library, name) {
    const rows = (await libraries())[library] || [];
    const row = rows.find(r => r.name === name) || rows.find(r => String(r.name).toLowerCase() === String(name).toLowerCase());
    if (!row) {
        const hint = closest(name, rows.map(r => r.name), 5);
        fail(`No ${library.replace(/_/g, ' ')} type "${name}" in the library.${hint.length ? ` Closest: ${hint.map(h => `"${h}"`).join(', ')}.` : ''} Use search_library.`);
    }
    return row;
}

/** Library row -> attribute values the element has (the row's own "name" is the type name). */
function rowValues(row, known) {
    const out = {};
    for (const [k, v] of Object.entries(row)) {
        if (k === 'name' || v == null || typeof v === 'object') continue;
        if (Object.prototype.hasOwnProperty.call(known, k)) {
            out[k] = typeof v === 'boolean' ? String(v) : /^(True|False)$/.test(String(v)) ? String(v).toLowerCase() : String(v);
        }
    }
    return out;
}

/* ------------------------------------------------------------------ the editor */

export class DiagramEditor {
    /**
     * @param {object} ui EditorUi
     * @param {object} hooks { confirmDelete(items) -> Promise<boolean> }
     */
    constructor(ui, hooks = {}) {
        this.ui = ui;
        this.graph = ui.editor.graph;
        this.hooks = hooks;
        this.touched = new Set();
    }

    get model() {
        return this.graph.getModel();
    }

    /* ----------------------------------------------------------- lookup */

    resolve(ref, { want = 'any', role = 'element' } = {}) {
        if (ref == null || String(ref).trim() === '') fail(`No ${role} given.`);
        const key = String(ref).trim();
        const cells = networkCells(this.graph);
        const fits = (c) => want === 'any' ? true
            : want === 'bus' ? isBusCell(c)
                : want === 'busOrSwitch' ? (isBusCell(c) || shapeOf(c) === 'Switch')
                    : want === 'line' ? isLineEdge(c)
                        : want === 'element' ? (isElementCell(c) || isLineEdge(c)) : true;
        const byId = this.model.getCell(key);
        if (byId && isNetworkCell(byId)) {
            if (!fits(byId)) fail(`${label(byId)} (id ${byId.id}) is not a ${want === 'bus' ? 'busbar' : want}.`);
            return byId;
        }
        let hits = cells.filter(c => nameOf(c) === key && fits(c));
        if (!hits.length) hits = cells.filter(c => (nameOf(c) || '').toLowerCase() === key.toLowerCase() && fits(c));
        if (hits.length === 1) return hits[0];
        if (hits.length > 1) {
            fail(`"${key}" names ${hits.length} ${want === 'bus' ? 'busbars' : 'elements'}: ${hits.slice(0, 8).map(c => `${label(c)} id ${c.id}`).join(', ')}. Use the id.`);
        }
        const pool = cells.filter(fits).map(c => nameOf(c)).filter(Boolean);
        const hint = closest(key, pool, 5);
        fail(`No ${want === 'bus' ? 'busbar' : role} "${key}".${hint.length ? ` Did you mean ${hint.map(h => `"${h}"`).join(', ')}?` : ''} Call get_network for ids and names.`);
    }

    /* ----------------------------------------------------------- reading */

    describeCell(cell, { full = false } = {}) {
        const type = typeOf(cell);
        const out = { id: cell.id, type, name: shownName(nameOf(cell)) };
        if (isBusCell(cell)) {
            out.vn_kv = num(attrOf(cell, 'vn_kv'));
        } else if (isLineEdge(cell)) {
            out.from = cell.source?.id ?? null;
            out.to = cell.target?.id ?? null;
        } else {
            const t = terminalsOf(this.graph, cell);
            const conn = {};
            for (const [k, peer] of Object.entries(t)) conn[k] = peer.id;
            const def = ELEMENT_TYPES[type];
            if (def?.terminals) {
                for (const k of Object.keys(def.terminals)) if (!conn[k]) conn[k] = null;
            }
            out.connections = conn;
        }
        if (!cell.edge) {
            const b = boundsOf(this.graph, cell);
            if (b) Object.assign(out, { x: round(b.x), y: round(b.y), ...(isBusCell(cell) ? { width: round(b.w) } : {}) });
        }
        const keys = isLineEdge(cell) ? LINE_TYPE.keyParams : (ELEMENT_TYPES[type]?.keyParams || []);
        if (!full) {
            // Under "params": parameter names such as "type" (line / switch type) must not
            // overwrite the element's own fields.
            const params = {};
            for (const k of keys) {
                if (k === 'vn_kv' && isBusCell(cell)) continue;
                const v = attrOf(cell, k);
                if (v != null && v !== '') params[k] = compactValue(v);
            }
            const ins = attrOf(cell, 'in_service');
            if (ins != null && String(ins).toLowerCase() === 'false') params.in_service = false;
            if (Object.keys(params).length) out.params = params;
        } else {
            out.parameters = groupParameters(attrPairs(cell).filter(([n]) => !INTERNAL_ATTRIBUTES.has(n)))
                .map(g => ({ section: g.section, values: Object.fromEntries(g.params.map(p => [p.name, compactValue(p.value)])) }));
        }
        return out;
    }

    getNetwork({ type, name_contains, vn_kv, limit = 150 } = {}) {
        const cells = networkCells(this.graph);
        const wantType = type ? (String(type).toLowerCase() === 'line' ? 'Line' : canonicalType(type) || type) : null;
        const busKv = new Map();
        for (const c of cells) if (isBusCell(c)) busKv.set(c.id, num(attrOf(c, 'vn_kv')));
        const touchesKv = (c) => {
            if (vn_kv == null) return true;
            const near = (id) => {
                const kv = busKv.get(id);
                return kv != null && Math.abs(kv - vn_kv) <= Math.max(0.01, 0.02 * vn_kv);
            };
            if (isBusCell(c)) return near(c.id);
            if (isLineEdge(c)) return near(c.source?.id) || near(c.target?.id);
            return Object.values(terminalsOf(this.graph, c)).some(p => near(p.id));
        };
        const text = name_contains ? String(name_contains).toLowerCase() : null;
        const pick = cells.filter(c => (!wantType || typeOf(c) === wantType)
            && (!text || (nameOf(c) || '').toLowerCase().includes(text))
            && touchesKv(c));
        const lim = Math.max(1, Math.min(1000, limit || 150));
        const groups = { buses: [], lines: [], elements: [] };
        for (const c of pick) {
            const g = isBusCell(c) ? 'buses' : isLineEdge(c) ? 'lines' : 'elements';
            groups[g].push(c);
        }
        const totals = { buses: groups.buses.length, lines: groups.lines.length, elements: groups.elements.length };
        const out = {
            totals,
            buses: groups.buses.slice(0, lim).map(c => this.describeCell(c)),
            lines: groups.lines.slice(0, lim).map(c => this.describeCell(c)),
            elements: groups.elements.slice(0, lim).map(c => this.describeCell(c)),
        };
        if (totals.buses > lim || totals.lines > lim || totals.elements > lim) {
            out.note = `Lists cut at ${lim} items each. Narrow with type / name_contains / vn_kv, or raise limit.`;
        }
        if (!cells.length) out.note = 'The diagram has no busbars, lines or elements yet.';
        const sel = (this.graph.getSelectionCells?.() || []).filter(isNetworkCell);
        if (sel.length) out.selected = sel.slice(0, 50).map(c => c.id);
        const used = allCells(this.graph).filter(c => !c.edge && c.geometry && !c.geometry.relative && isNetworkCell(c))
            .map(c => boundsOf(this.graph, c)).filter(Boolean);
        if (used.length) {
            const minX = Math.min(...used.map(b => b.x)), minY = Math.min(...used.map(b => b.y));
            const maxX = Math.max(...used.map(b => b.x + b.w)), maxY = Math.max(...used.map(b => b.y + b.h));
            out.extent = { x: round(minX), y: round(minY), width: round(maxX - minX), height: round(maxY - minY) };
        }
        return out;
    }

    getElements({ elements }) {
        const list = (elements || []).slice(0, 20);
        const results = [];
        for (const ref of list) {
            try {
                const c = this.resolve(ref);
                results.push(this.describeCell(c, { full: true }));
            } catch (e) {
                results.push({ ref, error: e.message });
            }
        }
        return { elements: results };
    }

    describeElementType({ type }) {
        const t = type === 'Line' ? 'Line' : canonicalType(type);
        if (!t) fail(`Unknown type "${type}".`);
        const { value, labels } = captureConfigure(CONFIGURE_FOR(t), {});
        void labels;
        const pairs = [];
        for (let i = 0; i < value.attributes.length; i++) pairs.push([value.attributes[i].nodeName, value.attributes[i].nodeValue]);
        const groups = groupParameters(pairs.filter(([n]) => !INTERNAL_ATTRIBUTES.has(n)))
            .map(g => ({ section: g.section, defaults: Object.fromEntries(g.params.map(p => [p.name, compactValue(p.value)])) }));
        const def = t === 'Line' ? null : ELEMENT_TYPES[t];
        return {
            type: t,
            summary: t === 'Line' ? LINE_TYPE.summary : def.summary,
            terminals: t === 'Line' ? ['from_bus', 'to_bus'] : Object.keys(def.terminals || {}),
            key_parameters: t === 'Line' ? LINE_TYPE.keyParams : def.keyParams,
            parameters: groups,
        };
    }

    async searchLibrary({ library, query = '', limit = 25 }) {
        const rows = (await libraries())[library] || [];
        const found = searchRows(rows, query, Math.min(100, limit || 25));
        return {
            library,
            total_in_library: rows.length,
            matches: found.map((r) => {
                const o = {};
                for (const [k, v] of Object.entries(r)) {
                    if (v == null || typeof v === 'object') continue;
                    if (/^(r0|x0|c0|vk0|vkr0|mag0|si0)/.test(k) && Number(v) === 0) continue;
                    o[k] = v;
                }
                return o;
            }),
            ...(found.length ? {} : { note: 'Nothing matched every word; try fewer words.' }),
        };
    }

    /* ----------------------------------------------------------- placing */

    contentBottom() {
        const used = networkCells(this.graph).filter(c => !c.edge).map(c => boundsOf(this.graph, c)).filter(Boolean);
        if (!used.length) return { x: 80, y: 80 };
        return { x: Math.min(...used.map(b => b.x)), y: Math.max(...used.map(b => b.y + b.h)) + 150 };
    }

    /** Vertices (other than `except`) in the horizontal band [y, y + h]. */
    occupiedBand(y, h, except = []) {
        const skip = new Set(except);
        return networkCells(this.graph)
            .filter(c => !c.edge && !skip.has(c))
            .map(c => ({ c, b: boundsOf(this.graph, c) }))
            .filter(({ b }) => b && b.y < y + h + 10 && b.y + b.h + 10 > y)
            .map(({ b }) => ({ x: b.x, w: b.w }));
    }

    /** Clear x near `x0` for a w-wide cell in the band [y, y + h] (steps right, then left). */
    clearX(x0, y, w, h, except = []) {
        const occ = this.occupiedBand(y, h, except);
        const free = x => !occ.some(o => x < o.x + o.w + 16 && x + w + 16 > o.x);
        for (let i = 0; i < 40; i++) {
            if (free(x0 + i * 70)) return x0 + i * 70;
            if (i && free(x0 - i * 70)) return x0 - i * 70;
        }
        return x0;
    }

    widenBus(bus, needWidth) {
        const g = this.model.getGeometry(bus);
        if (g && needWidth > g.width) {
            const ng = g.clone();
            ng.width = Math.ceil(needWidth / 10) * 10;
            this.model.setGeometry(bus, ng);
        }
    }

    autoPosition(type, def, buses) {
        const w = def.w, h = def.h;
        const bs = Object.entries(buses).filter(([, c]) => c).map(([k, c]) => ({ k, c, b: boundsOf(this.graph, c) }));
        if (!bs.length) {
            const p = this.contentBottom();
            return { x: p.x, y: p.y };
        }
        if (bs.length === 1) {
            const { c, b } = bs[0];
            const above = def.side === 'above';
            const y = above ? b.y - h - 50 : b.y + b.h + 50;
            const occ = this.occupiedBand(y, h, [c]).filter(o => o.x + o.w > b.x - 40 && o.x < b.x + b.w + 400);
            const slot = freeSlotOnBus({ x: b.x, w: b.w }, occ, w);
            if (slot.needWidth <= b.w) return { x: slot.x, y };
            // The bar would have to grow: only up to the next busbar on the same row.
            const limit = this.rowLimit(c, b);
            if (b.x + slot.needWidth <= limit) {
                this.widenBus(c, slot.needWidth);
                return { x: slot.x, y };
            }
            // Second tier, between the elements of the first one (the connection runs in the gap).
            const y2 = above ? y - h - 70 : y + h + 70;
            const occ2 = this.occupiedBand(y2, h, [c]).filter(o => o.x + o.w > b.x - 40 && o.x < b.x + b.w + 400);
            const slot2 = freeSlotOnBus({ x: b.x + 45, w: b.w - 45 }, occ2, w);
            if (slot2.needWidth <= b.w - 45) return { x: slot2.x, y: y2 };
            this.widenBus(c, slot.needWidth);
            return {
                x: slot.x, y,
                warning: `${label(c)} was lengthened and now reaches into the next busbar on its row; move that busbar to the right with move_elements (its elements move with it).`,
            };
        }
        // Two or three busbars: between the highest-voltage one and the others.
        const first = bs.find(x => x.k === 'hv_bus' || x.k === 'from_bus') || bs[0];
        const others = bs.filter(x => x !== first);
        const avg = others.reduce((s, o) => ({ x: s.x + o.b.x / others.length, y: s.y + o.b.y / others.length, w: s.w + o.b.w / others.length, h: s.h + o.b.h / others.length }), { x: 0, y: 0, w: 0, h: 0 });
        const a = first.b;
        const cx = centreBetween(a, avg);
        const sameRow = Math.abs((a.y + a.h / 2) - (avg.y + avg.h / 2)) < 30;
        if (sameRow) {
            // In the gap between the bar ends; further elements between the same bars go below.
            const y0 = a.y + a.h / 2 - h / 2;
            const [left, right] = a.x <= avg.x ? [a, avg] : [avg, a];
            const gap = right.x - (left.x + left.w);
            const x0 = (gap > w + 20 ? left.x + left.w + gap / 2 : cx) - w / 2;
            for (let k = 0; k < 12; k++) {
                const y = y0 + k * (h + 34);
                if (this.rectFree(x0, y, w, h, bs.map(o => o.c))) return { x: x0, y };
            }
            return { x: x0, y: y0 };
        }
        const upper = a.y <= avg.y ? a : avg;
        const lower = a.y <= avg.y ? avg : a;
        const y = (upper.y + upper.h + lower.y) / 2 - h / 2;
        const x = this.clearX(cx - w / 2, y, w, h, bs.map(o => o.c));
        return { x, y };
    }

    /** True when no busbar or element (other than `except`) lies in the rectangle (+ margin). */
    rectFree(x, y, w, h, except = []) {
        const skip = new Set(except);
        return !networkCells(this.graph).some((c) => {
            if (c.edge || skip.has(c)) return false;
            const b = boundsOf(this.graph, c);
            return b && x < b.x + b.w + 14 && x + w + 14 > b.x && y < b.y + b.h + 14 && y + h + 14 > b.y;
        });
    }

    /** Right end up to which a busbar may grow: the next busbar on its row, else no limit. */
    rowLimit(bus, b) {
        let limit = Infinity;
        for (const c of networkCells(this.graph)) {
            if (c === bus || !isBusCell(c)) continue;
            const o = boundsOf(this.graph, c);
            if (!o || Math.abs((o.y + o.h / 2) - (b.y + b.h / 2)) > 30 || o.x < b.x + b.w - 1) continue;
            limit = Math.min(limit, o.x - 40);
        }
        return limit;
    }

    /** One-terminal elements hanging only on this busbar (they move with it). */
    attachedDevices(bus) {
        const out = [];
        for (const e of edgesOf(this.graph, bus)) {
            const peer = otherEnd(e, bus);
            if (!peer || !isElementCell(peer) || ELEMENT_TYPES[shapeOf(peer)]?.kind !== 'device') continue;
            if (!out.includes(peer)) out.push(peer);
        }
        return out;
    }

    addLabels(cell, labels, name) {
        let named = false;
        for (const l of labels) {
            let text = l.text;
            if (!named && name && text != null && String(text) !== '') {
                text = name;
                named = true;
            }
            this.graph.insertVertex(cell, null, text, l.x, l.y, 0, 0, l.style, true);
        }
    }

    connectTerminal(cell, pin, bus) {
        const cb = boundsOf(this.graph, cell);
        const bb = boundsOf(this.graph, bus);
        const pinX = cb.x + pin[0] * cb.w;
        let style;
        if (isBusCell(bus)) {
            style = connectorStyle(pin, snapBusFraction((pinX - bb.x) / (bb.w || 1)));
        } else {
            // Switch (or another element): its free side pin.
            const def = ELEMENT_TYPES[shapeOf(bus)];
            const pins = Object.values(def?.terminals || {});
            const used = edgesOf(this.graph, bus).map(e => pinOnCell(e, bus)).filter(Boolean);
            const freePin = pins.find(p => !used.some(u => Math.hypot(u[0] - p[0], u[1] - p[1]) < 0.1)) || pins[0] || [0.5, 0.5];
            style = 'edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=none;startArrow=none;' +
                `exitX=${pin[0]};exitY=${pin[1]};exitDx=0;exitDy=0;exitPerimeter=0;` +
                `entryX=${freePin[0]};entryY=${freePin[1]};entryDx=0;entryDy=0;entryPerimeter=0;shapeELXXX=NotEditableLine`;
        }
        return this.graph.insertEdge(this.graph.getDefaultParent(), null, '', cell, bus, style);
    }

    remember(...cells) {
        for (const c of cells) if (c) this.touched.add(c.id);
    }

    update(fn) {
        const model = this.model;
        model.beginUpdate();
        try {
            return fn();
        } finally {
            model.endUpdate();
        }
    }

    /* ----------------------------------------------------------- tools that change the diagram */

    addBus({ name, vn_kv, dc = false, width, x, y, parameters }) {
        const type = dc ? 'DC Bus' : 'Bus';
        const def = ELEMENT_TYPES[type];
        if (!(vn_kv > 0)) fail('vn_kv must be a positive voltage in kV.');
        const { value, labels } = captureConfigure(def.configure, { name, vn_kv: String(vn_kv) });
        const known = {};
        for (let i = 0; i < value.attributes.length; i++) known[value.attributes[i].nodeName] = value.attributes[i].nodeValue;
        const { values, errors } = coerceParameters(parameters || {}, known, { internal: SETTABLE_INTERNAL });
        if (errors.length) fail(errors.join(' '));
        applyValues(value, values);
        value.setAttribute('name', name);
        value.setAttribute('vn_kv', String(vn_kv));
        const pos = (x != null && y != null) ? { x, y } : (() => {
            const p = this.contentBottom();
            return { x: x ?? p.x, y: y ?? p.y };
        })();
        const w = Math.max(40, width || def.w);
        const cell = this.update(() => {
            const v = this.graph.insertVertex(this.graph.getDefaultParent(), null, value, pos.x, pos.y, w, def.h, def.style);
            this.addLabels(v, labels, name);
            if (!dc && typeof window !== 'undefined' && typeof window.createBusResultPlaceholder === 'function') {
                try { window.createBusResultPlaceholder(this.graph, v); } catch (e) { /* result box is optional */ }
            }
            return v;
        });
        this.remember(cell);
        return { ok: true, id: cell.id, type, name, vn_kv, x: round(pos.x), y: round(pos.y), width: w };
    }

    async addElement(input) {
        const type = canonicalType(input.type);
        if (!type || ELEMENT_TYPES[type]?.kind === 'bus') fail(`"${input.type}" is not an element type that add_element places (use add_bus for busbars).`);
        const def = ELEMENT_TYPES[type];
        const termNames = Object.keys(def.terminals || {});
        const given = ['bus', 'hv_bus', 'mv_bus', 'lv_bus', 'from_bus', 'to_bus'].filter(k => input[k] != null && input[k] !== '');
        const wrong = given.filter(k => !termNames.includes(k));
        if (wrong.length) fail(`${type} connects with ${termNames.join(' + ')}, not ${wrong.join(', ')}.`);
        const missing = requiredTerminals(type).filter(k => !given.includes(k));
        if (missing.length) fail(`${type} needs ${missing.join(' and ')}.`);

        const buses = {};
        for (const k of given) {
            const want = type === 'Switch' ? 'busOrSwitch' : 'bus';
            buses[k] = this.resolve(input[k], { want, role: 'busbar' });
        }
        const uniq = new Set(Object.values(buses).map(c => c.id));
        if (uniq.size < Object.keys(buses).length) fail(`${type} cannot connect two terminals to the same busbar.`);

        // AC / DC sides.
        for (const [k, b] of Object.entries(buses)) {
            if (!isBusCell(b)) continue;
            const dcBus = isDcBus(b);
            if (type === 'B2B VSC' && k === 'to_bus') continue;      // two AC busbars, or AC and DC
            const wantDc = def.dc || (type === 'VSC' && k === 'to_bus');
            if (dcBus !== !!wantDc) {
                fail(`${type} ${k} must be ${wantDc ? 'a DC Bus' : 'an AC busbar'}; ${label(b)} is ${dcBus ? 'a DC Bus' : 'AC'}.`);
            }
        }

        const { value, labels } = captureConfigure(def.configure, { name: input.name });
        const known = {};
        for (let i = 0; i < value.attributes.length; i++) known[value.attributes[i].nodeName] = value.attributes[i].nodeValue;
        const warnings = [];
        const kvOf = (c) => num(attrOf(c, 'vn_kv'));

        // Library data first, then the agent's own parameters.
        if (input.library_type) {
            const lib = type === 'Transformer' ? 'transformer' : type === 'Three Winding Transformer' ? 'three_winding_transformer' : null;
            if (!lib) fail(`library_type is for Transformer and Three Winding Transformer (lines use add_line).`);
            applyValues(value, rowValues(await libraryRow(lib, input.library_type), known));
        }
        const { values, errors } = coerceParameters(input.parameters || {}, known, { internal: SETTABLE_INTERNAL });
        if (errors.length) fail(errors.join(' '));
        applyValues(value, values);
        if (input.name) value.setAttribute('name', input.name);
        const p = input.parameters || {};

        // Winding and rated voltages from the busbars when not given.
        const fillKv = (attr, bus) => {
            if (!bus || !isBusCell(bus) || !Object.prototype.hasOwnProperty.call(known, attr)) return;
            const kv = kvOf(bus);
            const set = num(value.getAttribute(attr));
            if (p[attr] == null && !input.library_type && kv) {
                value.setAttribute(attr, String(kv));
            } else if (kv && set && Math.abs(set - kv) / kv > 0.1) {
                warnings.push(`${attr} = ${set} kV but ${label(bus)} is ${kv} kV.`);
            }
        };
        if (type === 'Transformer') {
            if (kvOf(buses.hv_bus) != null && kvOf(buses.lv_bus) != null && kvOf(buses.hv_bus) < kvOf(buses.lv_bus)) {
                fail(`hv_bus ${label(buses.hv_bus)} (${kvOf(buses.hv_bus)} kV) is below lv_bus ${label(buses.lv_bus)} (${kvOf(buses.lv_bus)} kV): swap them.`);
            }
            fillKv('vn_hv_kv', buses.hv_bus);
            fillKv('vn_lv_kv', buses.lv_bus);
            if (!(num(value.getAttribute('sn_mva')) > 0)) fail('Transformer needs sn_mva (rated power, MVA) or a library_type.');
        } else if (type === 'Three Winding Transformer') {
            fillKv('vn_hv_kv', buses.hv_bus);
            fillKv('vn_mv_kv', buses.mv_bus);
            fillKv('vn_lv_kv', buses.lv_bus);
        } else if (buses.bus) {
            fillKv('vn_kv', buses.bus);
        }

        const name = value.getAttribute('name');
        let pos = null;
        const cell = this.update(() => {
            // Inside the update: a lengthened busbar is part of the same undo step.
            pos = (input.x != null && input.y != null)
                ? { x: input.x, y: input.y }
                : this.autoPosition(type, def, buses);
            if (input.x != null) pos.x = input.x;
            if (input.y != null) pos.y = input.y;
            if (pos.warning) warnings.push(pos.warning);
            const v = this.graph.insertVertex(this.graph.getDefaultParent(), null, value, pos.x, pos.y, def.w, def.h, def.style);
            this.addLabels(v, labels, input.name || null);
            for (const [k, bus] of Object.entries(buses)) this.connectTerminal(v, def.terminals[k], bus);
            if (type === 'Switch') configure.updateSwitchCellStyle(this.graph, v, value.getAttribute('closed'));
            if (String(value.getAttribute('in_service')).toLowerCase() === 'false') syncInServiceCellStyle(this.graph, v);
            return v;
        });
        this.remember(cell, ...Object.values(buses));
        const connections = Object.fromEntries(Object.entries(buses).map(([k, b]) => [k, `${label(b)} (id ${b.id})`]));
        return {
            ok: true, id: cell.id, type, name, connections,
            x: round(pos.x), y: round(pos.y),
            ...(warnings.length ? { warnings } : {}),
        };
    }

    async addLine({ from_bus, to_bus, name, length_km, library_type, parameters }) {
        const a = this.resolve(from_bus, { want: 'busOrSwitch', role: 'busbar' });
        const b = this.resolve(to_bus, { want: 'busOrSwitch', role: 'busbar' });
        if (a === b) fail('A line needs two different ends.');
        if (isBusCell(a) !== isBusCell(b)) fail('A line runs between two busbars, or between two Switches (one at each line end). Put a Switch on the busbar side too, or connect both ends to busbars.');
        if (isBusCell(a) && isDcBus(a) !== isDcBus(b)) fail('A line cannot join an AC and a DC busbar: use a VSC between them. (Between two DC busbars a Line is a DC cable: length and r_ohm_per_km count.)');
        if (!(length_km > 0)) fail('length_km must be positive.');
        const kvA = num(attrOf(a, 'vn_kv')), kvB = num(attrOf(b, 'vn_kv'));
        if (isBusCell(a) && kvA && kvB && Math.abs(kvA - kvB) / Math.max(kvA, kvB) > 0.05) {
            fail(`${label(a)} is ${kvA} kV and ${label(b)} is ${kvB} kV: a line cannot join different voltages - add a Transformer.`);
        }
        const lineName = name || this.uniqueName('Line');
        const { value } = captureConfigure('configureLineAttributes', { name: lineName });
        const known = {};
        for (let i = 0; i < value.attributes.length; i++) known[value.attributes[i].nodeName] = value.attributes[i].nodeValue;
        if (library_type) applyValues(value, rowValues(await libraryRow('line', library_type), known));
        const { values, errors } = coerceParameters(parameters || {}, known, { internal: SETTABLE_INTERNAL });
        if (errors.length) fail(errors.join(' '));
        applyValues(value, values);
        value.setAttribute('length_km', String(length_km));
        value.setAttribute('name', lineName);
        const r = num(value.getAttribute('r_ohm_per_km')), x = num(value.getAttribute('x_ohm_per_km'));
        if (!(r > 0) && !(x > 0)) {
            fail('The line has no impedance: give library_type (search_library) or r_ohm_per_km and x_ohm_per_km in parameters.');
        }
        const ba = boundsOf(this.graph, a), bb = boundsOf(this.graph, b);
        let style;
        if (isBusCell(a)) {
            const lo = Math.max(ba.x, bb.x), hi = Math.min(ba.x + ba.w, bb.x + bb.w);
            const sameRow = Math.abs((ba.y + ba.h / 2) - (bb.y + bb.h / 2)) < 30;
            let fa, fb;
            if (!sameRow && hi - lo >= 20) {
                const xm = this.freeLineX(a, b, lo, hi);
                fa = snapBusFraction((xm - ba.x) / ba.w);
                fb = snapBusFraction((xm - bb.x) / bb.w);
            } else {
                const right = bb.x + bb.w / 2 > ba.x + ba.w / 2;
                fa = right ? 0.95 : 0.05;
                fb = right ? 0.05 : 0.95;
            }
            style = lineStyle(fa, fb);
        } else {
            const pa = this.freePin(a), pb = this.freePin(b);
            style = 'edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=none;startArrow=none;' +
                `exitX=${pa[0]};exitY=${pa[1]};exitDx=0;exitDy=0;exitPerimeter=0;entryX=${pb[0]};entryY=${pb[1]};entryDx=0;entryDy=0;entryPerimeter=0;shapeELXXX=Line`;
        }
        const edge = this.update(() => {
            const e = this.graph.insertEdge(this.graph.getDefaultParent(), null, value, a, b, style);
            try {
                const id = (c) => (typeof mxObjectIdentity !== 'undefined' ? mxObjectIdentity.get(c) : c.id);
                const v = e.value.cloneNode(true);
                v.setAttribute('from_bus', id(a));
                v.setAttribute('to_bus', id(b));
                this.model.setValue(e, v);
            } catch (err) { /* bookkeeping only */ }
            return e;
        });
        this.remember(edge, a, b);
        return {
            ok: true, id: edge.id, type: 'Line', name: lineName, from: `${label(a)} (id ${a.id})`, to: `${label(b)} (id ${b.id})`,
            length_km, r_ohm_per_km: r, x_ohm_per_km: x, c_nf_per_km: num(value.getAttribute('c_nf_per_km')), max_i_ka: num(value.getAttribute('max_i_ka')),
        };
    }

    /** x for a vertical line between two stacked busbars, away from other drops. */
    freeLineX(a, b, lo, hi) {
        const ba = boundsOf(this.graph, a), bb = boundsOf(this.graph, b);
        const top = Math.min(ba.y, bb.y), bottom = Math.max(ba.y + ba.h, bb.y + bb.h);
        const occ = this.occupiedBand(top + 15, Math.max(1, bottom - top - 30), [a, b]);
        // Points where something already connects to either busbar: a new line there would look
        // like a continuation of that connection.
        const taken = [];
        for (const [bus, bounds] of [[a, ba], [b, bb]]) {
            for (const e of edgesOf(this.graph, bus)) {
                const p = pinOnCell(e, bus);
                if (p) taken.push(bounds.x + p[0] * bounds.w);
            }
        }
        for (let i = 0; i < 20; i++) {
            const xs = [(lo + hi) / 2 + i * 20, (lo + hi) / 2 - i * 20];
            for (const x of xs) {
                if (x < lo + 8 || x > hi - 8) continue;
                if (occ.some(o => x > o.x - 20 && x < o.x + o.w + 20)) continue;
                if (taken.some(t => Math.abs(t - x) < 25)) continue;
                return x;
            }
        }
        return (lo + hi) / 2;
    }

    freePin(cell) {
        const def = ELEMENT_TYPES[shapeOf(cell)];
        const pins = Object.values(def?.terminals || {});
        const used = edgesOf(this.graph, cell).map(e => pinOnCell(e, cell)).filter(Boolean);
        return pins.find(p => !used.some(u => Math.hypot(u[0] - p[0], u[1] - p[1]) < 0.1)) || pins[pins.length - 1] || [0.5, 0.5];
    }

    uniqueName(base) {
        const names = new Set(networkCells(this.graph).map(nameOf).filter(Boolean));
        for (let i = 1; i < 100000; i++) if (!names.has(`${base} ${i}`)) return `${base} ${i}`;
        return base;
    }

    connect({ element, terminal, bus }) {
        const cell = this.resolve(element, { want: 'element' });
        const target = this.resolve(bus, { want: 'busOrSwitch', role: 'busbar' });
        if (isLineEdge(cell)) {
            if (terminal !== 'from_bus' && terminal !== 'to_bus') fail('A line has the terminals from_bus and to_bus.');
            const source = terminal === 'from_bus';
            const other = source ? cell.target : cell.source;
            if (other === target) fail('Both line ends would be on the same busbar.');
            const kvT = num(attrOf(target, 'vn_kv')), kvO = num(attrOf(other, 'vn_kv'));
            if (isBusCell(target) && kvT && kvO && Math.abs(kvT - kvO) / Math.max(kvT, kvO) > 0.05) {
                fail(`${label(target)} is ${kvT} kV but the other end ${label(other)} is ${kvO} kV.`);
            }
            this.update(() => {
                this.model.setTerminal(cell, target, source);
                const bt = boundsOf(this.graph, target), bo = other ? boundsOf(this.graph, other) : null;
                const f = bo ? snapBusFraction(((bo.x + bo.w / 2) - bt.x) / bt.w) : 0.5;
                let st = String(cell.style || '');
                const key = source ? 'exitX' : 'entryX';
                st = new RegExp(`(^|;)${key}=`).test(st) ? st.replace(new RegExp(`((?:^|;)${key}=)[-0-9.]+`), `$1${f}`) : `${st};${key}=${f}`;
                this.model.setStyle(cell, st);
                if (cell.value && typeof cell.value === 'object' && cell.value.cloneNode) {
                    const v = cell.value.cloneNode(true);
                    v.setAttribute(terminal, typeof mxObjectIdentity !== 'undefined' ? mxObjectIdentity.get(target) : target.id);
                    this.model.setValue(cell, v);
                }
            });
            this.remember(cell, target);
            return { ok: true, id: cell.id, [terminal]: `${label(target)} (id ${target.id})` };
        }
        const def = ELEMENT_TYPES[shapeOf(cell)];
        if (!def?.terminals?.[terminal]) fail(`${label(cell)} has the terminals ${Object.keys(def?.terminals || {}).join(', ')}.`);
        if (isBusCell(target)) {
            const wantDc = def.dc || (shapeOf(cell) === 'VSC' && terminal === 'to_bus');
            const either = shapeOf(cell) === 'B2B VSC' && terminal === 'to_bus';
            if (!either && isDcBus(target) !== !!wantDc) fail(`${terminal} of ${label(cell)} must be ${wantDc ? 'a DC Bus' : 'an AC busbar'}.`);
        }
        const current = terminalsOf(this.graph, cell);
        for (const [k, peer] of Object.entries(current)) {
            if (k !== terminal && peer === target) fail(`${label(target)} is already on ${k} of ${label(cell)}.`);
        }
        this.update(() => {
            const old = edgeAtTerminal(this.graph, cell, terminal);
            if (old) this.graph.removeCells([old], true);
            this.connectTerminal(cell, def.terminals[terminal], target);
        });
        this.remember(cell, target);
        const warnings = [];
        const kv = num(attrOf(target, 'vn_kv'));
        const attr = { hv_bus: 'vn_hv_kv', mv_bus: 'vn_mv_kv', lv_bus: 'vn_lv_kv', bus: 'vn_kv' }[terminal];
        const set = attr ? num(attrOf(cell, attr)) : null;
        if (kv && set && Math.abs(set - kv) / kv > 0.1) warnings.push(`${attr} of ${label(cell)} is ${set} kV but ${label(target)} is ${kv} kV.`);
        return { ok: true, id: cell.id, [terminal]: `${label(target)} (id ${target.id})`, ...(warnings.length ? { warnings } : {}) };
    }

    async setParameters({ elements, parameters = {}, library_type }) {
        if (!elements?.length) fail('No elements given.');
        if (!Object.keys(parameters).length && !library_type) fail('No parameters given.');
        const cells = elements.map(ref => this.resolve(ref));
        const plans = [];
        for (const cell of cells) {
            const known = currentParams(cell);
            if (!('in_service' in known) && 'in_service' in parameters) known.in_service = 'true';
            let lib = {};
            if (library_type) {
                const t = typeOf(cell);
                const libName = t === 'Line' ? 'line' : t === 'Transformer' ? 'transformer' : t === 'Three Winding Transformer' ? 'three_winding_transformer' : null;
                if (!libName) fail(`library_type is for lines and transformers, not ${label(cell)}.`);
                lib = rowValues(await libraryRow(libName, library_type), known);
            }
            const { values, errors } = coerceParameters(parameters, known, { internal: SETTABLE_INTERNAL });
            if (errors.length) fail(`${label(cell)}: ${errors.join(' ')}`);
            plans.push({ cell, values: { ...lib, ...values }, before: known });
        }
        const changes = [];
        this.update(() => {
            for (const { cell, values, before } of plans) {
                const oldName = nameOf(cell);
                const v = cell.value.cloneNode(true);
                const diff = {};
                for (const [k, val] of Object.entries(values)) {
                    if (String(before[k] ?? '') !== val) diff[k] = { from: compactValue(before[k] ?? null), to: compactValue(val) };
                    v.setAttribute(k, val);
                }
                if (!Object.keys(diff).length) {
                    changes.push({ id: cell.id, element: label(cell), changed: {}, note: 'already had these values' });
                    continue;
                }
                this.model.setValue(cell, v);
                if (values.name != null && values.name !== oldName) this.renameLabel(cell, oldName, values.name);
                if ('closed' in values && shapeOf(cell) === 'Switch') configure.updateSwitchCellStyle(this.graph, cell, values.closed);
                if ('in_service' in values) syncInServiceCellStyle(this.graph, cell);
                changes.push({ id: cell.id, element: label(cell), changed: diff });
            }
        });
        this.remember(...cells);
        return { ok: true, changes };
    }

    /** Keep the name label in step with the name (the label showed the old name or the type). */
    renameLabel(cell, oldName, newName) {
        const n = this.model.getChildCount(cell);
        const type = typeOf(cell);
        for (let i = 0; i < n; i++) {
            const ch = this.model.getChildAt(cell, i);
            if (!ch || ch.edge || !ch.geometry?.relative) continue;
            if (/shapeELXXX=Result/.test(String(ch.style || ''))) continue;
            const text = typeof ch.value === 'string' ? ch.value : null;
            if (text == null || text === '') continue;
            if (text === oldName || text === type || text.replace(/\s/g, '') === type.replace(/\s/g, '')) {
                this.model.setValue(ch, newName);
                return;
            }
        }
    }

    async deleteElements({ elements, reason }) {
        if (!elements?.length) fail('No elements given.');
        const cells = [...new Set(elements.map(ref => this.resolve(ref)))];
        const items = cells.map(c => label(c));
        if (this.hooks.confirmDelete) {
            const ok = await this.hooks.confirmDelete(items, reason || '');
            if (!ok) return { error: 'The user declined this deletion. Do not delete these elements; ask what they want instead.', declined: true };
        }
        const loose = new Set();
        for (const c of cells) {
            if (!isBusCell(c)) continue;
            for (const e of edgesOf(this.graph, c)) {
                const peer = otherEnd(e, c);
                if (peer && !cells.includes(peer) && (isElementCell(peer))) loose.add(peer);
                if (isLineEdge(e) && !cells.includes(e)) loose.add(e);
            }
        }
        this.update(() => {
            const before = new Set(allCells(this.graph).map(c => c.id));
            this.graph.removeCells(cells, true);
            // Result boxes of what was removed (they point at their element by connectedTo).
            const gone = new Set([...before].filter(id => !this.model.getCell(id)));
            const boxes = allCells(this.graph).filter((c) => {
                const m = /(?:^|;)connectedTo=([^;]+)/.exec(String(c.style || ''));
                return m && gone.has(m[1]) && /(?:^|;)shapeELXXX=Result/.test(String(c.style || ''));
            });
            if (boxes.length) this.graph.removeCells(boxes, true);
        });
        const stillThere = [...loose].filter(c => this.model.contains(c));
        return {
            ok: true,
            deleted: items,
            ...(stillThere.length ? { now_unconnected: stillThere.map(c => `${label(c)} (id ${c.id})`) } : {}),
        };
    }

    tidyNetwork() {
        let busbars = 0;
        this.update(() => { busbars = arrangeNetwork(this.graph); });
        if (!busbars) fail('There are no busbars on this page.');
        const ui = typeof window !== 'undefined' ? window.App?._editorUi : null;
        if (ui?.editor?.graph === this.graph) showWholeNetwork(ui);
        return { ok: true, arranged_busbars: busbars };
    }

    moveElements({ moves }) {
        const plans = moves.map(m => ({ m, cell: this.resolve(m.element) }));
        for (const { m, cell } of plans) {
            if (cell.edge) fail(`${label(cell)} is a line: move its busbars instead.`);
            if (m.width != null && !isBusCell(cell)) fail(`Only busbars can be resized (${label(cell)}).`);
        }
        const named = new Set(plans.map(p => p.cell));
        const carried = [];
        const shift = (cell, dx, dy) => {
            const g = this.model.getGeometry(cell)?.clone();
            if (!g) return;
            g.x += dx;
            g.y += dy;
            this.model.setGeometry(cell, g);
        };
        this.update(() => {
            for (const { m, cell } of plans) {
                const g = this.model.getGeometry(cell)?.clone();
                if (!g) continue;
                const abs = boundsOf(this.graph, cell);
                const dx = m.x != null ? m.x - abs.x : 0;
                const dy = m.y != null ? m.y - abs.y : 0;
                g.x += dx;
                g.y += dy;
                if (m.width != null) g.width = Math.max(40, m.width);
                this.model.setGeometry(cell, g);
                // A busbar takes the one-terminal elements hanging on it along.
                if (isBusCell(cell) && (dx || dy)) {
                    for (const dev of this.attachedDevices(cell)) {
                        if (named.has(dev)) continue;
                        shift(dev, dx, dy);
                        carried.push(dev);
                    }
                }
            }
        });
        this.remember(...plans.map(p => p.cell), ...carried);
        return {
            ok: true,
            moved: plans.map(({ cell }) => ({ id: cell.id, ...boundsXY(boundsOf(this.graph, cell)) })),
            ...(carried.length ? { moved_with_their_busbar: carried.map(c => `${label(c)} (id ${c.id})`) } : {}),
        };
    }

    checkNetwork() {
        const m = this.model;
        const light = [];
        for (const c of allCells(this.graph)) {
            if (c === m.root || m.getParent(c) === m.root) continue;
            if (!m.isEdge(c) && !m.isVertex(c)) continue;
            const attrs = {};
            for (const a of ['vn_kv', 'vn_hv_kv', 'vn_mv_kv', 'vn_lv_kv']) { const v = attrOf(c, a); if (v != null && v !== '') attrs[a] = v; }
            light.push({
                id: c.id, isEdge: m.isEdge(c), shape: shapeOf(c), style: c.style || '', name: nameOf(c) || '', attrs,
                source: m.isEdge(c) ? (m.getTerminal(c, true)?.id ?? null) : null,
                target: m.isEdge(c) ? (m.getTerminal(c, false)?.id ?? null) : null,
            });
        }
        const issues = checkConnections(light).map(i => ({ severity: i.severity, element: i.cellId, problem: i.title, fix: i.detail }));
        const cells = networkCells(this.graph);
        for (const b of cells.filter(isBusCell)) {
            if (!(num(attrOf(b, 'vn_kv')) > 0)) issues.push({ severity: 'error', element: b.id, problem: `${label(b)} has no nominal voltage (vn_kv).`, fix: 'Set vn_kv.' });
        }
        for (const l of cells.filter(isLineEdge)) {
            const r = num(attrOf(l, 'r_ohm_per_km')), x = num(attrOf(l, 'x_ohm_per_km')), len = num(attrOf(l, 'length_km'));
            if (!(r > 0) && !(x > 0)) issues.push({ severity: 'error', element: l.id, problem: `${label(l)} has R = X = 0.`, fix: 'Choose a library type or set r_ohm_per_km / x_ohm_per_km.' });
            if (!(len > 0)) issues.push({ severity: 'error', element: l.id, problem: `${label(l)} has length 0 km.`, fix: 'Set length_km.' });
        }
        for (const island of this.islands()) {
            if (!island.hasSource) {
                issues.push({
                    severity: 'warning', element: island.buses[0].id,
                    problem: `No External Grid or slack generator in the part of the network with ${island.buses.slice(0, 5).map(label).join(', ')}${island.buses.length > 5 ? ` and ${island.buses.length - 5} more busbars` : ''}.`,
                    fix: 'Add an External Grid, set a Generator as slack, or connect this part to the rest.',
                });
            }
        }
        const rank = { error: 0, warning: 1 };
        issues.sort((a, b) => rank[a.severity] - rank[b.severity]);
        return {
            ok: true,
            errors: issues.filter(i => i.severity === 'error').length,
            warnings: issues.filter(i => i.severity === 'warning').length,
            issues: issues.slice(0, 40),
            ...(issues.length > 40 ? { note: `${issues.length - 40} more not shown.` } : {}),
        };
    }

    /** AC islands (busbars joined by lines, transformers, closed switches...) and whether each has a source. */
    islands() {
        const cells = networkCells(this.graph);
        const parent = new Map();
        const find = (x) => { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x); } return x; };
        const union = (a, b) => { const ra = find(a), rb = find(b); if (ra !== rb) parent.set(ra, rb); };
        for (const c of cells) parent.set(c.id, c.id);
        const isOpen = c => shapeOf(c) === 'Switch' && String(attrOf(c, 'closed')).toLowerCase() === 'false';
        for (const c of cells) {
            if (isLineEdge(c)) {
                if (c.source && parent.has(c.source.id) && c.target && parent.has(c.target.id)) union(c.source.id, c.target.id);
                continue;
            }
            if (isBusCell(c) || isOpen(c)) continue;
            if (shapeOf(c) === 'VSC' || shapeOf(c) === 'DC Line' || shapeOf(c) === 'B2B VSC') continue; // separate AC systems
            for (const e of edgesOf(this.graph, c)) {
                const peer = otherEnd(e, c);
                if (peer && parent.has(peer.id) && !isOpen(peer)) union(c.id, peer.id);
            }
        }
        const groups = new Map();
        for (const c of cells) {
            const r = find(c.id);
            if (!groups.has(r)) groups.set(r, { buses: [], hasSource: false });
            const g = groups.get(r);
            if (isBusCell(c) && !isDcBus(c)) g.buses.push(c);
            const s = shapeOf(c);
            if (s === 'External Grid' || (s === 'Generator' && String(attrOf(c, 'slack')).toLowerCase() === 'true')) g.hasSource = true;
        }
        // An island fed only through a VSC / B2B / DC line from a sourced island is fine for the check's purpose.
        return [...groups.values()].filter(g => g.buses.length).map(g => g);
    }

    focusElements({ elements }) {
        const cells = elements.map(ref => this.resolve(ref));
        this.graph.setSelectionCells(cells);
        try { this.graph.scrollCellToVisible(cells[0], true); } catch (e) { /* view only */ }
        return { ok: true, selected: cells.map(c => `${label(c)} (id ${c.id})`) };
    }

    /* ----------------------------------------------------------- dispatcher */

    async run(name, input) {
        switch (name) {
            case 'get_network': return this.getNetwork(input);
            case 'get_elements': return this.getElements(input);
            case 'describe_element_type': return this.describeElementType(input);
            case 'search_library': return this.searchLibrary(input);
            case 'add_bus': return this.addBus(input);
            case 'add_element': return this.addElement(input);
            case 'add_line': return this.addLine(input);
            case 'connect': return this.connect(input);
            case 'set_parameters': return this.setParameters(input);
            case 'delete_elements': return this.deleteElements(input);
            case 'move_elements': return this.moveElements(input);
            case 'tidy_network': return this.tidyNetwork();
            case 'check_network': return this.checkNetwork(input);
            case 'focus_elements': return this.focusElements(input);
            default: fail(`Unknown tool ${name}.`);
        }
        return null;
    }

    /** Ids of the cells this editor added or changed that are still on the diagram. */
    touchedCells() {
        return [...this.touched].map(id => this.model.getCell(id)).filter(c => c && this.model.contains(c) && isNetworkCell(c));
    }
}

function boundsXY(b) {
    return b ? { x: round(b.x), y: round(b.y) } : {};
}

/** Short description of a cell for the user's selection note. */
export function describeSelection(graph) {
    const sel = (graph.getSelectionCells?.() || []).filter(isNetworkCell);
    return sel.slice(0, 20).map(c => `${label(c)} (id ${c.id})`);
}

export { isNetworkCell, label as cellLabel, isSectionMarker };
