/**
 * Connection rules for the Electrisim diagram (no DOM, no mxGraph: unit-tested in Node).
 *
 * Used by connectionLock.js for
 *  - auto-connect: which shapes an edge end may snap to, and the nearest one to a point;
 *  - the red markers on free line ends and on elements without a connection;
 *  - Simulate > Check Connections: the list of connection problems.
 *
 * The diagram is passed as a light model: an array of
 *   { id, isEdge, shape, name, attrs: { vn_kv, vn_hv_kv, ... }, source, target }
 * where source/target are cell ids (or null) and shape is the style's shapeELXXX value ('' if none).
 */

/** Shapes that are busbars, lines, connectors and the number of connections each element needs. */
export const BUS_SHAPES = new Set(['Bus', 'Busbar']);
export const DC_BUS_SHAPES = new Set(['DC Bus']);
export const LINE_SHAPES = new Set(['Line', 'Line 1ph']);
export const DC_LINE_SHAPES = new Set(['DC Line']);
export const SWITCH_SHAPES = new Set(['Switch', 'switch']);
export const DC_ELEMENT_SHAPES = new Set(['Load DC', 'Source DC']);

export const ELEMENT_TERMINALS = {
    'External Grid': 1,
    'Generator': 1,
    'Generator 1ph': 1,
    'Static Generator': 1,
    'Asymmetric Static Generator': 1,
    'Wind Turbine': 1,
    'PVSystem': 1,
    'PV System': 1,
    'Storage': 1,
    'Load': 1,
    'Load 1ph': 1,
    'Asymmetric Load': 1,
    'Motor': 1,
    'Shunt Reactor': 1,
    'Capacitor': 1,
    'Ward': 1,
    'Extended Ward': 1,
    'SVC': 1,
    'SSC': 1,
    'Source 1ph': 1,
    'Load DC': 1,
    'Source DC': 1,
    'Transformer': 2,
    'Transformer 1ph': 2,
    'Impedance': 2,
    'TCSC': 2,
    'VSC': 2,
    'B2B VSC': 2,
    'Three Winding Transformer': 3
};

/** Voltage mismatch tolerances. */
export const LINE_VOLTAGE_TOLERANCE = 0.05;   // a line between 20 kV and 21 kV busbars is still "the same voltage"
export const WINDING_VOLTAGE_TOLERANCE = 0.10; // a 21 kV winding on a 20 kV busbar is normal (off-nominal ratio)

/** shapeELXXX value of a style string ('' if none). */
export function shapeFromStyle(style) {
    const m = /(?:^|;)shapeELXXX=([^;]*)/.exec(String(style || ''));
    return m ? m[1].trim() : '';
}

/**
 * Kind of a vertex: 'bus' | 'dcbus' | 'switch' | 'linevertex' | 'element' | 'control' | 'other'.
 * 'control' = controllers and other non-electrical model blocks: edges touching them are control links.
 * 'other' = text, result boxes, plain shapes: not part of the network.
 */
export function vertexKind(shape, style) {
    const s = String(shape || '');
    if (BUS_SHAPES.has(s)) return 'bus';
    if (DC_BUS_SHAPES.has(s)) return 'dcbus';
    if (SWITCH_SHAPES.has(s)) return 'switch';
    if (LINE_SHAPES.has(s) || DC_LINE_SHAPES.has(s)) return 'linevertex';
    if (Object.prototype.hasOwnProperty.call(ELEMENT_TERMINALS, s)) return 'element';
    if (/control/i.test(s) || s === 'Pandapower Network' || /measurement/i.test(s)) return 'control';
    if (!s && /shape=mxgraph\.electrical\.transmission\.busbar/.test(String(style || ''))) return 'bus';
    return 'other';
}

/** A pass-through vertex: a line endpoint may sit on it and the bus is found behind it. */
export function isPassThrough(kind) {
    return kind === 'switch' || kind === 'linevertex';
}

/**
 * Kind of an edge: 'line' | 'dcline' | 'connector' | 'control' | 'annotation'.
 * Only 'line', 'dcline' and 'connector' are electrical.
 * @param {string} shape the edge's own shapeELXXX
 * @param {string|null} srcKind vertexKind of the source (null if free)
 * @param {string|null} tgtKind vertexKind of the target (null if free)
 */
export function edgeKind(shape, srcKind, tgtKind) {
    const s = String(shape || '');
    if (LINE_SHAPES.has(s)) return 'line';
    if (DC_LINE_SHAPES.has(s)) return 'dcline';
    if (srcKind === 'control' || tgtKind === 'control') return 'control';
    if (s && s !== 'NotEditableLine') return 'annotation';
    const electrical = k => k === 'bus' || k === 'dcbus' || k === 'switch' || k === 'element' || k === 'linevertex';
    if (s === 'NotEditableLine') return 'connector';
    return (electrical(srcKind) || electrical(tgtKind)) ? 'connector' : 'annotation';
}

export function isElectricalEdgeKind(kind) {
    return kind === 'line' || kind === 'dcline' || kind === 'connector';
}

/**
 * Vertex kinds an edge end may snap to.
 * @param {string} kind edgeKind of the edge being drawn or moved
 * @param {string|null} fixedKind vertexKind at the other (fixed) end, null if that end is free
 */
export function snapKinds(kind, fixedKind) {
    if (kind === 'line') return ['bus', 'switch', 'linevertex'];
    if (kind === 'dcline') return ['dcbus'];
    if (kind !== 'connector') return [];
    if (fixedKind === 'element' || fixedKind === 'linevertex') return ['bus', 'dcbus', 'switch'];
    if (fixedKind === 'bus' || fixedKind === 'dcbus') return ['element', 'switch'];
    if (fixedKind === 'switch') return ['bus', 'dcbus', 'element'];
    return ['bus', 'dcbus', 'switch', 'element'];
}

/** Distance from a point to a rectangle (0 inside). */
export function pointRectDistance(pt, r) {
    const dx = Math.max(r.x - pt.x, 0, pt.x - (r.x + r.width));
    const dy = Math.max(r.y - pt.y, 0, pt.y - (r.y + r.height));
    return Math.hypot(dx, dy);
}

/**
 * Nearest snap target within maxDist.
 * @param {{x:number,y:number}} pt
 * @param {Array<{id:string, kind:string, x:number, y:number, width:number, height:number}>} candidates
 * @param {number} maxDist
 * @param {string[]} kinds allowed kinds (snapKinds)
 * @param {string[]} [exclude] ids that may not be chosen (the edge's other terminal)
 * A busbar wins over an element at about the same distance (within 4 px): the busbar is
 * usually what the user aimed at when an element sits right on it.
 */
export function pickSnapTarget(pt, candidates, maxDist, kinds, exclude = []) {
    let best = null;
    for (const c of candidates || []) {
        if (!kinds.includes(c.kind) || exclude.includes(c.id)) continue;
        const d = pointRectDistance(pt, c);
        if (d > maxDist) continue;
        const busLike = c.kind === 'bus' || c.kind === 'dcbus';
        const score = d - (busLike ? 4 : 0);
        if (!best || score < best.score) best = { id: c.id, kind: c.kind, dist: d, score };
    }
    return best;
}

/**
 * Where on a busbar to connect: the relative position along the bar nearest the point.
 * Horizontal bars give {x: 0..1, y: 0.5}, vertical bars {x: 0.5, y: 0..1}.
 */
export function busConnectionPoint(pt, r) {
    const clamp = v => Math.min(1, Math.max(0, v));
    const round = v => Math.round(v * 10000) / 10000;
    if (r.width >= r.height) {
        return { x: round(clamp(r.width > 0 ? (pt.x - r.x) / r.width : 0.5)), y: 0.5 };
    }
    return { x: 0.5, y: round(clamp(r.height > 0 ? (pt.y - r.y) / r.height : 0.5)) };
}

/** Where a terminal of an element is on the diagram: pin [x, y] in the cell (0..1), turned and mirrored with it. */
export function pinPosition(rect, pin, turn = {}) {
    const px = turn.flipH ? 1 - pin[0] : pin[0];
    const py = turn.flipV ? 1 - pin[1] : pin[1];
    const cx = rect.x + rect.width / 2, cy = rect.y + rect.height / 2;
    const dx = (px - 0.5) * rect.width, dy = (py - 0.5) * rect.height;
    const a = (Number(turn.rotation) || 0) * Math.PI / 180;
    return { x: cx + dx * Math.cos(a) - dy * Math.sin(a), y: cy + dx * Math.sin(a) + dy * Math.cos(a) };
}

/**
 * An element dropped on or next to busbars: how far to move it, and which terminal goes to which busbar.
 *
 * Dropped onto a busbar, the element moves off the bar, to the side its terminal points away from, and is
 * connected with a short line. Dropped next to a busbar it stays where it is. Every free terminal takes the
 * nearest busbar within `snap`, no two terminals the same one.
 * @param {{x,y,width,height}} rect the element
 * @param {number[][]} pins its free terminals
 * @param {Array<{id,x,y,width,height}>} buses
 * @param {{snap:number, gap:number, grid:number, turn:object}} options
 * @returns {{dx:number, dy:number, links:Array<{pin:number[], bus:string, at:{x,y}}>}}
 */
export function planDocking(rect, pins, buses, { snap = 22, gap = 30, grid = 10, turn = {} } = {}) {
    const plan = { dx: 0, dy: 0, links: [] };
    const free = [...pins];
    const bar = (b) => (b.width >= b.height ? { axis: 'y', along: 'x', at: b.y + b.height / 2, from: b.x, to: b.x + b.width }
        : { axis: 'x', along: 'y', at: b.x + b.width / 2, from: b.y, to: b.y + b.height });
    const size = { x: 'width', y: 'height' };
    // A terminal on the side of the symbol goes out sideways first: straight up, the line would cross the symbol
    const link = (pin, bus, pos, body) => {
        const t = bar(bus);
        const out = pos[t.along] - (body[t.along] + body[size[t.along]] / 2);
        const off = pos[t.axis] - (body[t.axis] + body[size[t.axis]] / 2);
        const sideways = Math.abs(out) > Math.abs(off) + 1 ? Math.sign(out) * 2 * grid : 0;
        plan.links.push({ pin, bus: bus.id, at: busConnectionPoint({ ...pos, [t.along]: pos[t.along] + sideways }, bus) });
        free.splice(free.indexOf(pin), 1);
    };
    const hit = free.length ? buses.find((b) => {
        const t = bar(b);
        // just beside the bar counts as on it: the connection would be too short to see
        return t.at > rect[t.axis] - gap / 2 && t.at < rect[t.axis] + rect[size[t.axis]] + gap / 2
            && t.to > rect[t.along] && t.from < rect[t.along] + rect[size[t.along]];
    }) : null;
    if (hit) {
        const t = bar(hit);
        const pin = free.map((p) => ({ p, d: Math.abs(pinPosition(rect, p, turn)[t.axis] - t.at) })).sort((a, b) => a.d - b.d)[0].p;
        const pos = pinPosition(rect, pin, turn);
        const middle = rect[t.axis] + rect[size[t.axis]] / 2;
        const lean = middle - pos[t.axis];                          // > 0: the terminal is on the upper (left) side
        const side = Math.abs(lean) > 1 ? Math.sign(lean) : (middle >= t.at ? 1 : -1);
        const near = Math.abs(lean) > 1 ? pos[t.axis] : (side > 0 ? rect[t.axis] : rect[t.axis] + rect[size[t.axis]]);
        // the line of a side terminal needs room to turn
        const wanted = rect[t.axis] + (t.at + side * (Math.abs(lean) > 1 ? gap : gap + 2 * grid) - near);
        const snapped = Math.round(wanted / grid) * grid;
        plan['d' + t.axis] = snapped - rect[t.axis];
        const inset = Math.min(10, (t.to - t.from) / 4);
        const inside = Math.min(t.to - inset, Math.max(t.from + inset, pos[t.along]));
        plan['d' + t.along] = inside - pos[t.along];
        const moved = { ...rect, x: rect.x + plan.dx, y: rect.y + plan.dy };
        link(pin, hit, pinPosition(moved, pin, turn), moved);
    }
    const placed = { ...rect, x: rect.x + plan.dx, y: rect.y + plan.dy };
    for (const pin of [...free]) {
        const pos = pinPosition(placed, pin, turn);
        const best = buses.filter((b) => !plan.links.some((l) => l.bus === b.id))
            .map((b) => ({ b, d: pointRectDistance(pos, b) })).filter((x) => x.d <= snap).sort((x, y) => x.d - y.d)[0];
        if (best) link(pin, best.b, pos, placed);
    }
    return plan;
}

function num(v) {
    const n = parseFloat(String(v ?? '').replace(',', '.'));
    return Number.isFinite(n) ? n : NaN;
}

function relDiff(a, b) {
    return Math.abs(a - b) / Math.max(Math.abs(a), Math.abs(b), 1e-9);
}

function fmtKv(v) {
    if (!Number.isFinite(v)) return '?';
    return `${Number(v.toPrecision(4))} kV`;
}

/**
 * Index the light model: kinds of every cell and the electrical edges at each vertex.
 */
export function indexModel(cells) {
    const byId = new Map();
    for (const c of cells || []) byId.set(c.id, c);
    const vKind = new Map();
    for (const c of cells || []) if (!c.isEdge) vKind.set(c.id, vertexKind(c.shape, c.style));
    const eKind = new Map();
    const edgesAt = new Map(); // vertex id -> [edge]
    for (const c of cells || []) {
        if (!c.isEdge) continue;
        const sk = c.source != null && byId.has(c.source) ? vKind.get(c.source) || 'other' : null;
        const tk = c.target != null && byId.has(c.target) ? vKind.get(c.target) || 'other' : null;
        const k = edgeKind(c.shape, sk, tk);
        eKind.set(c.id, k);
        if (!isElectricalEdgeKind(k)) continue;
        for (const end of [c.source, c.target]) {
            if (end == null || !byId.has(end)) continue;
            if (!edgesAt.has(end)) edgesAt.set(end, []);
            edgesAt.get(end).push(c);
        }
    }
    return { byId, vKind, eKind, edgesAt };
}

/** Display name of a cell. */
export function cellName(c) {
    if (!c) return '';
    const n = c.name && String(c.name).trim();
    if (n) return n;
    const shape = c.shape && c.shape !== 'NotEditableLine' ? c.shape : (c.isEdge ? 'Connection' : 'Shape');
    return `${shape} ${c.id}`;
}

/** Name for messages: Word "name" when the cell has a name, otherwise "<Shape> <id>". */
export function named(word, c) {
    const n = c && c.name && String(c.name).trim();
    if (n) return word ? `${word} "${n}"` : `"${n}"`;
    return cellName(c);
}

/**
 * The busbar behind a line end: the end itself if it is a bus, otherwise walk through
 * switches and line vertices (as the load flow does). Returns the bus cell or null.
 */
export function resolveBus(idx, startId, viaEdgeId) {
    const seen = new Set();
    const stack = [{ id: startId, via: viaEdgeId, depth: 0 }];
    while (stack.length) {
        const { id, via, depth } = stack.pop();
        if (id == null || seen.has(id) || depth > 48) continue;
        seen.add(id);
        const kind = idx.vKind.get(id);
        if (kind === 'bus' || kind === 'dcbus') return idx.byId.get(id);
        if (!isPassThrough(kind)) continue;
        for (const e of idx.edgesAt.get(id) || []) {
            if (e.id === via) continue;
            const other = e.source === id ? e.target : e.source;
            if (other != null) stack.push({ id: other, via: e.id, depth: depth + 1 });
        }
    }
    return null;
}

/** Free ends of electrical edges: [{ edgeId, ends: ['source'|'target'] }]. */
export function findOpenEnds(cells, idx = indexModel(cells)) {
    const out = [];
    for (const c of cells || []) {
        if (!c.isEdge || !isElectricalEdgeKind(idx.eKind.get(c.id))) continue;
        const ends = [];
        if (c.source == null || !idx.byId.has(c.source)) ends.push('source');
        if (c.target == null || !idx.byId.has(c.target)) ends.push('target');
        if (ends.length) out.push({ edgeId: c.id, ends });
    }
    return out;
}

/** Elements with fewer connections than they need: [{ id, have, need }]. */
export function findUnconnectedElements(cells, idx = indexModel(cells)) {
    const out = [];
    for (const c of cells || []) {
        if (c.isEdge) continue;
        const kind = idx.vKind.get(c.id);
        let need = 0;
        if (kind === 'element') need = ELEMENT_TERMINALS[c.shape] || 1;
        else if (kind === 'switch') need = 2;
        if (!need) continue;
        const have = new Set((idx.edgesAt.get(c.id) || []).map(e => (e.source === c.id ? e.target : e.source))).size;
        if (have < need) out.push({ id: c.id, have, need });
    }
    return out;
}

/**
 * All connection problems, errors first.
 * @returns {Array<{severity:'error'|'warning', code:string, cellId:string, title:string, detail:string}>}
 */
export function checkConnections(cells) {
    const idx = indexModel(cells);
    const issues = [];
    const add = (severity, code, cell, title, detail) => issues.push({ severity, code, cellId: cell.id, title, detail });
    const kv = c => num(c && c.attrs && c.attrs.vn_kv);

    // 1. Free ends of lines and connections.
    for (const { edgeId, ends } of findOpenEnds(cells, idx)) {
        const e = idx.byId.get(edgeId);
        const fixedId = ends.length === 1 ? (ends[0] === 'source' ? e.target : e.source) : null;
        const fixed = fixedId != null ? idx.byId.get(fixedId) : null;
        const ek = idx.eKind.get(edgeId);
        const what = ek === 'connector'
            ? (fixed ? `Connection of ${named('', fixed)}` : named('', e))
            : named(ek === 'dcline' ? 'DC line' : 'Line', e);
        add('error', 'open-end', e,
            ends.length === 2 ? `${what}: both ends are free` : `${what}: one end is free`,
            'Drag the end marked with a red dot onto a busbar. An end that only touches a busbar is not connected.');
    }

    // 2. Edges attached to shapes that are not part of the network; lines on the wrong kind of shape.
    for (const e of cells || []) {
        if (!e.isEdge) continue;
        const k = idx.eKind.get(e.id);
        if (!isElectricalEdgeKind(k)) continue;
        const ends = [e.source, e.target].filter(id => id != null && idx.byId.has(id));
        for (const id of ends) {
            const vk = idx.vKind.get(id);
            const v = idx.byId.get(id);
            if (vk === 'other') {
                add(k === 'connector' ? 'warning' : 'error', 'not-network', e,
                    `${named('', e)} ends on ${named('', v)}, which is not part of the network`,
                    k === 'connector'
                        ? 'If this is only a note arrow, ignore this. Otherwise connect it to a busbar or an element.'
                        : 'Connect the line to a busbar.');
            } else if (k === 'line' && vk === 'element') {
                add('error', 'line-on-element', e, `${named('Line', e)} is connected to ${named(v.shape, v)}`,
                    'A line must run between two busbars. Add a busbar at the element and connect both to it.');
            } else if (k === 'line' && vk === 'dcbus') {
                add('error', 'ac-dc', e, `${named('AC line', e)} is connected to ${named('DC busbar', v)}`,
                    'Use a DC Line between DC busbars, or a VSC between the AC and the DC side.');
            } else if (k === 'dcline' && vk !== 'dcbus') {
                add('error', 'ac-dc', e, `${named('DC line', e)} is connected to ${named('', v)}`,
                    'A DC line must run between two DC busbars.');
            }
        }
    }

    // 3. Lines: both ends on busbars of the same voltage.
    for (const e of cells || []) {
        if (!e.isEdge || idx.eKind.get(e.id) !== 'line') continue;
        if (e.source == null || e.target == null) continue;
        const a = resolveBus(idx, e.source, e.id);
        const b = resolveBus(idx, e.target, e.id);
        if (!a || !b) continue;
        if (idx.vKind.get(a.id) !== 'bus' || idx.vKind.get(b.id) !== 'bus') continue; // AC/DC mix-up reported above
        if (a.id === b.id) {
            add('warning', 'line-loop', e, `${named('Line', e)} starts and ends at ${named('busbar', a)}`,
                'Connect the other end to the busbar at the far end of the cable.');
            continue;
        }
        const va = kv(a), vb = kv(b);
        if (Number.isFinite(va) && Number.isFinite(vb) && va > 0 && vb > 0 && relDiff(va, vb) > LINE_VOLTAGE_TOLERANCE) {
            add('error', 'line-voltage', e,
                `${named('Line', e)} connects busbars of different voltage: ${named('', a)} ${fmtKv(va)} and ${named('', b)} ${fmtKv(vb)}`,
                'A line joins busbars of one voltage. Put a transformer between different voltages, or correct the busbar voltage.');
        }
    }

    // 4. Connections between two elements without a busbar; AC elements on DC busbars and the reverse.
    for (const e of cells || []) {
        if (!e.isEdge || idx.eKind.get(e.id) !== 'connector') continue;
        const ends = [e.source, e.target].filter(id => id != null && idx.byId.has(id));
        if (ends.length !== 2) continue;
        const [k1, k2] = ends.map(id => idx.vKind.get(id));
        const [v1, v2] = ends.map(id => idx.byId.get(id));
        if (k1 === 'element' && k2 === 'element') {
            add('error', 'element-to-element', e, `${named(v1.shape, v1)} is connected directly to ${named(v2.shape, v2)}`,
                'Elements connect through a busbar. Add a busbar between them and connect both to it.');
        }
        if ((k1 === 'bus' || k1 === 'dcbus') && (k2 === 'bus' || k2 === 'dcbus')) {
            add('warning', 'bus-to-bus', e, `Busbars ${named('', v1)} and ${named('', v2)} are joined by a plain connection`,
                'A plain connection between busbars is not part of the calculation. Use a Line, a Switch or an Impedance.');
        }
        for (let i = 0; i < 2; i++) {
            const el = i === 0 ? v1 : v2, elKind = i === 0 ? k1 : k2;
            const bus = i === 0 ? v2 : v1, busKind = i === 0 ? k2 : k1;
            if (elKind !== 'element' || (busKind !== 'bus' && busKind !== 'dcbus')) continue;
            if (el.shape === 'VSC' || el.shape === 'B2B VSC') continue;
            const dcEl = DC_ELEMENT_SHAPES.has(el.shape);
            if (dcEl && busKind === 'bus') {
                add('error', 'ac-dc', e, `${named(el.shape, el)} is connected to ${named('AC busbar', bus)}`, 'Connect it to a DC busbar.');
            } else if (!dcEl && busKind === 'dcbus') {
                add('error', 'ac-dc', e, `${named(el.shape, el)} is connected to ${named('DC busbar', bus)}`,
                    'Connect it to an AC busbar, or connect the DC side through a VSC.');
            }
        }
    }

    // 5. Elements with missing connections (and single-terminal elements on several busbars).
    const missing = new Map(findUnconnectedElements(cells, idx).map(m => [m.id, m]));
    for (const c of cells || []) {
        if (c.isEdge) continue;
        const kind = idx.vKind.get(c.id);
        if (kind !== 'element' && kind !== 'switch') continue;
        const m = missing.get(c.id);
        const label = named(kind === 'switch' ? 'Switch' : c.shape, c);
        if (m) {
            if (m.have === 0) {
                add('error', 'unconnected', c, `${label} is not connected`,
                    m.need === 1 ? 'Draw a connection from it to a busbar.' : `It needs ${m.need} connections to busbars.`);
            } else {
                add('error', 'unconnected', c, `${label}: ${m.have} of ${m.need} sides connected`,
                    `Connect every side to a busbar (${m.need} in total).`);
            }
            continue;
        }
        if (kind === 'element' && (ELEMENT_TERMINALS[c.shape] || 1) === 1) {
            const buses = new Set((idx.edgesAt.get(c.id) || []).map(e => (e.source === c.id ? e.target : e.source)));
            if (buses.size > 1) {
                add('warning', 'multi-bus', c, `${label} is connected to ${buses.size} shapes`,
                    'A single-terminal element belongs to one busbar; only one of these connections is used.');
            }
        }
    }

    // 6. Transformers: busbar voltages against the winding ratings; VSC on one AC and one DC busbar.
    for (const c of cells || []) {
        if (c.isEdge || idx.vKind.get(c.id) !== 'element') continue;
        const neighbours = [...new Set((idx.edgesAt.get(c.id) || []).map(e => (e.source === c.id ? e.target : e.source)))]
            .map(id => {
                const v = idx.byId.get(id);
                const k = idx.vKind.get(id);
                if (k === 'bus' || k === 'dcbus') return v;
                if (k === 'switch') return resolveBus(idx, id, (idx.edgesAt.get(c.id) || []).find(e => e.source === id || e.target === id)?.id);
                return null;
            })
            .filter(Boolean);
        if (c.shape === 'Transformer' || c.shape === 'Three Winding Transformer') {
            const windings = (c.shape === 'Transformer' ? ['vn_hv_kv', 'vn_lv_kv'] : ['vn_hv_kv', 'vn_mv_kv', 'vn_lv_kv'])
                .map(k => num(c.attrs && c.attrs[k]));
            if (windings.some(v => !(v > 0))) continue;
            const used = new Set();
            for (const bus of neighbours) {
                const vb = kv(bus);
                if (!(vb > 0)) continue;
                let match = -1;
                windings.forEach((w, i) => { if (match < 0 && !used.has(i) && relDiff(w, vb) <= WINDING_VOLTAGE_TOLERANCE) match = i; });
                if (match < 0) {
                    const any = windings.findIndex(w => relDiff(w, vb) <= WINDING_VOLTAGE_TOLERANCE);
                    if (any >= 0) {
                        add('error', 'trafo-same-side', c,
                            `${named('Transformer', c)}: two sides are on ${fmtKv(vb)} busbars`,
                            `Its windings are ${windings.map(fmtKv).join(' / ')}; each side should go to a busbar of its own voltage.`);
                    } else {
                        add('warning', 'trafo-voltage', c,
                            `${named('Transformer', c)} (${windings.map(fmtKv).join(' / ')}) is connected to ${named('busbar', bus)} at ${fmtKv(vb)}`,
                            'No winding matches this busbar voltage within 10 %. Check the busbar voltage, the transformer ratings or the connection.');
                    }
                } else {
                    used.add(match);
                }
            }
        }
        if (c.shape === 'VSC' && neighbours.length === 2) {
            const kinds = neighbours.map(b => idx.vKind.get(b.id)).sort().join('+');
            if (kinds !== 'bus+dcbus') {
                add('warning', 'vsc-sides', c, `${named('VSC', c)} should connect one AC busbar and one DC busbar`,
                    `It is connected to ${neighbours.map(b => `${named('', b)} (${idx.vKind.get(b.id) === 'dcbus' ? 'DC' : 'AC'})`).join(' and ')}.`);
            }
        }
    }

    // 7. Busbars without any connection.
    for (const c of cells || []) {
        if (c.isEdge) continue;
        const k = idx.vKind.get(c.id);
        if ((k === 'bus' || k === 'dcbus') && !(idx.edgesAt.get(c.id) || []).length) {
            add('warning', 'isolated-bus', c, `${named('Busbar', c)} is not connected to anything`,
                'Delete it, or connect lines and elements to it.');
        }
    }

    const rank = { error: 0, warning: 1 };
    return issues.sort((a, b) => rank[a.severity] - rank[b.severity]);
}

/** Counts used in the check summary. */
export function summariseModel(cells) {
    const idx = indexModel(cells);
    let buses = 0, lines = 0, elements = 0, connections = 0;
    for (const c of cells || []) {
        if (c.isEdge) {
            const k = idx.eKind.get(c.id);
            if (k === 'line' || k === 'dcline') lines++;
            else if (k === 'connector') connections++;
        } else {
            const k = idx.vKind.get(c.id);
            if (k === 'bus' || k === 'dcbus') buses++;
            else if (k === 'element' || k === 'switch') elements++;
        }
    }
    return { buses, lines, elements, connections };
}
