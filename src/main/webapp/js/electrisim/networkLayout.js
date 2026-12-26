/**
 * Automatic single line diagram: busbars in rows from the grid downwards.
 *
 * planLayout() is pure (checked by scripts/network-layout.test.js); arrangeNetwork() reads the cells of the diagram and
 * applies the plan in one undo step. Used after an import whose file has no coordinates, and by Arrange > Tidy up network.
 *
 * Every row holds the busbars that are the same number of steps away from the grid. A busbar is as wide as what is
 * connected to it needs, every connection has a pin of its own, and horizontal runs between two rows have a height of
 * their own, so that no two connections lie on top of each other and none crosses a busbar.
 */
import { vertexSizeFromElectrisimSymbol, vertexStyleFromElectrisimSymbol } from './electricalSymbols.js?v=929da86033';
import { resolveThreeWindingEdgeSides } from './utils/gridUtils.js?v=6c3ab719e9';

const GAP = 70;             // between two busbars of a row
const CHANNEL = 12;         // between two horizontal runs
const SWEEPS = 10;

/** Room of the attachments, incl. the result box next to the symbol. */
const ROOM = {
    'Transformer': 176, 'Three Winding Transformer': 230, 'External Grid': 140, 'Generator': 130, 'Static Generator': 130, 'Asymmetric Static Generator': 130,
    'Transformer 1ph': 176, 'Source 1ph': 140, 'Generator 1ph': 130, 'Load 1ph': 112, 'Wind Turbine': 130, 'PVSystem': 130, 'Storage': 130, 'Impedance': 160, 'Switch': 130, 'Line': 130, 'Load': 112, 'Motor': 120
};
/** Where the lines of a three-winding transformer leave: beside the symbol (HV left, MV right) or below it (LV). */
const BESIDE = { hv: -50, mv: 50, lv: 0 };
const PORT_Y = -0.111;      // the HV and MV ports are a little above the middle
const roomOf = (symbols) => Math.max(...symbols.map((s) => Math.max(ROOM[s.kind] || 116, (s.w || 0) + 60)), 0);

/**
 * @param {object} network
 *   buses: [{ id, name }]
 *   units: [{ id, symbols: [{ id, kind, w, h }], ends: [busId, ...], ports, up }] what is connected: a branch has two ends (or
 *     three, with their ports 'hv', 'mv', 'lv'), a load one. The symbols are in order from ends[0] on; `up` puts a unit with
 *     one end above its busbar.
 *   roots: [busId] where the drawing starts (external grids)
 * @returns {object} { buses: { id: { x, y, w } }, symbols: { id: { x, y } } centres, pins: { unitId: [{ x, y }] } on the busbars,
 *   routes: { unitId: [[{x, y}, ...], ...] } corner points per end, turned: Set of unit ids drawn from the lower end }
 */
export function planLayout({ buses, units, roots = [] }) {
    const ids = buses.map((b) => b.id);
    const branches = units.filter((u) => u.ends.length > 1);
    const near = new Map(ids.map((id) => [id, []]));
    branches.forEach((u) => u.ends.forEach((a, i) => u.ends.forEach((b, j) => { if (i !== j && a !== b) near.get(a).push(b); })));

    // --- rows: steps from the grid; a part without grid starts at its busbar with most connections
    const row = new Map();
    const parts = [];
    const start = (root) => {
        if (row.has(root)) return;
        const part = [root];
        row.set(root, 0);
        for (let i = 0; i < part.length; i++) {
            near.get(part[i]).forEach((b) => { if (!row.has(b)) { row.set(b, row.get(part[i]) + 1); part.push(b); } });
        }
        parts.push(part);
    };
    roots.filter((r) => near.has(r)).forEach(start);
    [...ids].sort((a, b) => near.get(b).length - near.get(a).length).forEach(start);
    // two grids in one part: the second one is found from the first, which is right for one drawing

    // --- what hangs above and below every busbar
    const lanes = new Map(ids.map((id) => [id, { up: [], down: [] }]));
    const turned = new Set();
    units.forEach((u) => {
        if (u.ends.length === 1) {
            lanes.get(u.ends[0])[u.up ? 'up' : 'down'].push({ unit: u, end: 0, room: roomOf(u.symbols) });
            return;
        }
        const rows = u.ends.map((b) => row.get(b));
        const top = Math.min(...rows);
        const main = rows.indexOf(top);             // the symbols hang under the upper busbar
        if (main !== 0 && u.ends.length === 2) turned.add(u.id);
        u.main = main;
        u.ends.forEach((b, end) => {
            lanes.get(b)[rows[end] === top ? 'down' : 'up'].push({ unit: u, end, room: end === main && u.symbols.length ? roomOf(u.symbols) : 40 });
        });
    });
    const sum = (list) => list.reduce((s, l) => s + l.room, 0);
    // the name stands on the left end of the busbar: nothing comes in from above there
    const nameRoom = new Map(buses.map((b) => [b.id, Math.min(130, 16 + 7 * String(b.name || '').length)]));
    const width = new Map(ids.map((id) => {
        const { up, down } = lanes.get(id);
        return [id, Math.max(150, Math.ceil(Math.max(up.length ? sum(up) + nameRoom.get(id) + 12 : 0, sum(down) + 24) / 10) * 10)];
    }));

    // --- order in the rows (barycentres), then positions as close to the neighbours as the widths allow
    const x = new Map();
    let left = 0;
    parts.forEach((part) => {
        const rows = [];
        part.forEach((id) => (rows[row.get(id)] ||= []).push(id));
        const place = (list) => {
            let at = 0;
            list.forEach((id) => { x.set(id, at + width.get(id) / 2); at += width.get(id) + GAP; });
            const shift = (at - GAP) / 2;
            list.forEach((id) => x.set(id, x.get(id) - shift));
        };
        rows.forEach(place);
        const middle = (id) => {
            const around = near.get(id).filter((b) => b !== id);
            return around.length ? around.reduce((s, b) => s + x.get(b), 0) / around.length : x.get(id);
        };
        const push = (list) => {                    // keep the order, remove the overlaps, stay near the wish
            const wish = new Map(list.map((id) => [id, middle(id)]));
            const need = (a, b) => (width.get(a) + width.get(b)) / 2 + GAP;
            const right = [], back = [];
            list.forEach((id, i) => { right[i] = i ? Math.max(wish.get(id), right[i - 1] + need(list[i - 1], id)) : wish.get(id); });
            for (let i = list.length - 1; i >= 0; i--) back[i] = i < list.length - 1 ? Math.min(wish.get(list[i]), back[i + 1] - need(list[i], list[i + 1])) : wish.get(list[i]);
            list.forEach((id, i) => x.set(id, (right[i] + back[i]) / 2));
        };
        for (let sweep = 0; sweep < SWEEPS; sweep++) {
            const order = sweep % 2 ? [...rows].reverse() : rows;
            order.forEach((list) => {
                if (sweep < SWEEPS - 3) list.sort((a, b) => middle(a) - middle(b) || x.get(a) - x.get(b));
                push(list);
            });
        }
        const from = Math.min(...part.map((id) => x.get(id) - width.get(id) / 2));
        const to = Math.max(...part.map((id) => x.get(id) + width.get(id) / 2));
        part.forEach((id) => x.set(id, Math.round((x.get(id) - from + left) / 10) * 10));
        left += to - from + 2 * GAP;
    });

    // --- pins: sorted by where the other end is; loads and generators at the outside
    const pin = new Map();                          // `${unit}:${end}` -> x
    const middleOf = new Map();                     // unit -> x of its symbols
    ids.forEach((id) => {
        ['up', 'down'].forEach((side) => {
            const list = lanes.get(id)[side];
            const goal = ({ unit, end }) => {
                if (unit.ends.length === 1) return Infinity;
                const others = unit.ends.filter((_, i) => i !== end).map((b) => x.get(b));
                return others.reduce((s, v) => s + v, 0) / others.length;
            };
            list.sort((a, b) => goal(a) - goal(b) || 0);
            const half = width.get(id) / 2;
            let at = side === 'down' ? x.get(id) - sum(list) / 2 : x.get(id) - half + nameRoom.get(id) + (2 * half - nameRoom.get(id) - sum(list)) / 2;
            list.forEach((lane) => {
                const { unit, end, room } = lane;
                const symbol = unit.ends.length === 1 || end === unit.main ? unit.symbols[0] : null;
                const half = Math.max(0, ...unit.symbols.map((s) => s.w || 40)) / 2 + (unit.ports ? 24 : 10);
                // pins of the two sides on different grids: a run from above and one from below never share a vertical
                const centre = Math.round((at + (symbol ? Math.min(room / 2, half) : room / 2)) / 10) * 10 + (side === 'up' ? 5 : 0);
                if (symbol) middleOf.set(unit.id, centre);
                pin.set(`${unit.id}:${end}`, symbol && unit.ports ? centre + BESIDE[unit.ports[end]] : centre);
                at += room;
            });
        });
    });

    // a run of a few pixels is a kink: move the pin at the lower busbar under the upper one where there is room
    branches.forEach((u) => u.ends.forEach((bus, end) => {
        if (end === u.main) return;
        const key = `${u.id}:${end}`, goal = startOf(u, end), side = lanes.get(bus).up.some((l) => l.unit === u && l.end === end) ? 'up' : 'down';
        if (Math.abs(goal - pin.get(key)) > 60 || goal === pin.get(key)) return;
        const from = x.get(bus) - width.get(bus) / 2 + (side === 'up' ? nameRoom.get(bus) : 10), to = x.get(bus) + width.get(bus) / 2 - 10;
        const others = lanes.get(bus)[side].filter((l) => !(l.unit === u && l.end === end));
        const free = others.every((l) => Math.abs(pin.get(`${l.unit.id}:${l.end}`) - goal) >= (l.end === l.unit.main || l.unit.ends.length === 1 ? 44 : 20));
        if (goal >= from && goal <= to && free) pin.set(key, goal);
    }));

    /** x at which the connection to `end` leaves the symbols (or the pin of the upper busbar) downwards. */
    function startOf(u, end) { return (u.symbols.length ? middleOf.get(u.id) + (u.ports ? BESIDE[u.ports[end]] : 0) : pin.get(`${u.id}:${u.main}`)); }

    // --- heights: under a row its loads and transformers, then the horizontal runs, then the generators of the next row
    const rowCount = Math.max(-1, ...row.values()) + 1;
    const tall = (unit) => unit.symbols.reduce((s, y) => s + (y.h || 40) + 24, 0) + 26;
    const below = new Array(rowCount).fill(56), above = new Array(rowCount + 1).fill(30), runs = Array.from({ length: rowCount }, () => []);
    units.forEach((u) => {
        const rows = u.ends.map((b) => row.get(b));
        const top = Math.min(...rows);
        if (u.ends.length === 1) {
            if (u.up) above[top] = Math.max(above[top], tall(u) + 36);
            else below[top] = Math.max(below[top], tall(u) + 24);
            return;
        }
        below[top] = Math.max(below[top], u.symbols.length ? tall(u) : 40);
        u.ends.forEach((_, end) => {
            if (end === u.main) return;
            const from = startOf(u, end), to = pin.get(`${u.id}:${end}`);
            if (Math.abs(from - to) > 1) runs[top].push({ key: `${u.id}:${end}`, from: Math.min(from, to), to: Math.max(from, to) });
        });
    });
    const channel = new Map();                      // `${unit}:${end}` -> number of its horizontal run
    const height = runs.map((list) => {
        const taken = [];
        // short runs near the upper row, long ones below them: fewer crossings
        list.sort((a, b) => (a.to - a.from) - (b.to - b.from)).forEach((run) => {
            let n = taken.findIndex((used) => used.every((u) => run.from > u.to + 8 || run.to < u.from - 8));
            if (n < 0) n = taken.push([]) - 1;
            taken[n].push(run);
            channel.set(run.key, n);
        });
        return taken.length * CHANNEL;
    });
    const y = [above[0]];
    for (let r = 1; r < rowCount; r++) y[r] = y[r - 1] + below[r - 1] + height[r - 1] + above[r] + 20;

    // --- the result
    const plan = { buses: {}, symbols: {}, pins: {}, routes: {}, turned };
    ids.forEach((id) => { plan.buses[id] = { x: x.get(id) - width.get(id) / 2, y: y[row.get(id)], w: width.get(id) }; });
    units.forEach((u) => {
        const rows = u.ends.map((b) => row.get(b));
        const at = u.ends.map((b, end) => ({ x: pin.get(`${u.id}:${end}`), y: y[rows[end]] }));
        plan.pins[u.id] = at;
        const main = u.ends.length === 1 ? 0 : u.main;
        const direction = u.ends.length === 1 && u.up ? -1 : 1;
        let reach = at[main].y + direction * (direction < 0 ? 44 : 26);     // the name of a generator stands below it
        const order = turned.has(u.id) ? [...u.symbols].reverse() : u.symbols;
        const centre = middleOf.get(u.id) ?? at[main].x;
        order.forEach((s) => {
            plan.symbols[s.id] = { x: centre, y: reach + direction * (s.h || 40) / 2 };
            reach += direction * ((s.h || 40) + 24);
        });
        // a point on every straight connection: without any, the router makes detours
        const straight = u.symbols.length ? [{ x: at[main].x, y: at[main].y + direction * 13 }] : [];
        if (u.ends.length === 1) {
            plan.routes[u.id] = [straight];
            return;
        }
        const top = rows[main];
        const base = y[top] + below[top];
        const portY = u.ports ? plan.symbols[u.symbols[0].id].y + PORT_Y * (u.symbols[0].h || 40) : 0;
        plan.routes[u.id] = at.map((p, end) => {
            const x0 = startOf(u, end);
            const besides = u.ports && BESIDE[u.ports[end]] ? [{ x: x0, y: portY }] : [];
            if (end === main) return u.ports ? besides : straight;
            const level = base + (channel.get(`${u.id}:${end}`) ?? 0) * CHANNEL;
            return [...besides, { x: x0, y: level }, ...(Math.abs(p.x - x0) < 1 ? [] : [{ x: p.x, y: level }])];
        });
    });
    return plan;
}

const KIND = /(?:^|;)shapeELXXX=([^;]+)/;
const kindOf = (cell) => KIND.exec(cell?.style || '')?.[1] || '';
const isBus = (cell) => /^(DC )?Bus(bar)?$/.test(kindOf(cell));
const voltageOf = (bus) => parseFloat(bus?.value?.getAttribute?.('vn_kv'));
/** Sources stand above their busbar, everything else hangs below it. */
const SOURCE = /^(External Grid|Generator|Static Generator|Asymmetric Static Generator|Wind Turbine|PVSystem|PV System|Source 1ph|Generator 1ph)$/;

/** The network of the given cells: busbars, and what is connected to them as units of one or more symbols. */
export function readNetwork(graph, cells) {
    const mine = new Set(cells);
    const edges = [...mine].filter((c) => c.edge && c.source && c.target && mine.has(c.source) && mine.has(c.target));
    const buses = [...mine].filter((c) => c.vertex && isBus(c));
    const own = new Map();                          // symbol -> its edges
    edges.forEach((e) => [e.source, e.target].forEach((t) => { if (!isBus(t)) own.set(t, [...(own.get(t) || []), e]); }));
    const units = [];
    edges.filter((e) => isBus(e.source) && isBus(e.target))
        .forEach((e) => units.push({ id: e.id, symbols: [], ends: [e.source.id, e.target.id], links: [{ edge: e }], direct: e }));
    const seen = new Set();
    for (const symbol of own.keys()) {
        if (seen.has(symbol)) continue;
        const group = [symbol];
        let links = [];
        seen.add(symbol);
        for (let i = 0; i < group.length; i++) {
            own.get(group[i]).forEach((e) => {
                const other = e.source === group[i] ? e.target : e.source;
                if (isBus(other)) links.push({ edge: e, bus: other, symbol: group[i] });
                else if (!seen.has(other)) { seen.add(other); group.push(other); }
            });
        }
        if (!links.length) continue;
        // in order from the first busbar on (a switch, then its line)
        const ordered = [links[0].symbol];
        while (ordered.length < group.length) {
            const last = ordered[ordered.length - 1];
            const next = own.get(last).map((e) => (e.source === last ? e.target : e.source)).find((c) => !isBus(c) && !ordered.includes(c));
            ordered.push(next || group.find((c) => !ordered.includes(c)));
        }
        let ports = null;
        if (links.length === 3 && ordered.length === 1) {
            ports = portsOf(links, ordered[0]);
            links = ['hv', 'mv', 'lv'].map((side) => links[ports.indexOf(side)]);
            ports = ['hv', 'mv', 'lv'];
        }
        units.push({
            id: symbol.id, symbols: ordered.map((c) => ({ id: c.id, kind: kindOf(c), w: c.geometry.width, h: c.geometry.height, ...sizeOf(c, own.get(c), links) })),
            ends: links.map((l) => l.bus.id), links, up: ordered.some((c) => SOURCE.test(kindOf(c))), ...(ports ? { ports } : {})
        });
    }
    const roots = units.filter((u) => u.ends.length === 1 && u.symbols.some((s) => /^(External Grid|Source 1ph)$/.test(s.kind))).map((u) => u.ends[0]);
    if (!roots.length) {
        const slack = [...mine].find((c) => String(c.value?.getAttribute?.('slack')) === 'true');
        const unit = slack && units.find((u) => u.symbols.some((s) => s.id === slack.id));
        if (unit) roots.push(unit.ends[0]);
    }
    return { buses: buses.map((c) => ({ id: c.id, name: c.value?.getAttribute?.('name') || '' })), units, roots };
}

/** Room a symbol takes as it will stand: a transformer upright, a lying switch or impedance turned by 90 degrees. */
function sizeOf(cell, edges, links) {
    const kind = kindOf(cell);
    if (kind === 'Transformer' && edges.length === 2) return { w: 72, h: 108, upright: true };
    if (kind === 'Three Winding Transformer' && links.length === 3 && edges.length === 3) {
        const [w, h] = vertexSizeFromElectrisimSymbol('sym-3w-transformer');
        return { w, h, threeWinding: true };
    }
    const { width, height } = cell.geometry;
    return edges.length === 2 && width > height * 1.1 ? { w: height, h: width, lying: true } : {};
}

/** The point of `cell` (0..1) an edge is attached to. */
function pinOn(edge, cell) {
    const side = edge.source === cell ? 'exit' : 'entry';
    const value = (axis) => Number(new RegExp(`(?:^|;)${side}${axis}=([-0-9.]+)`).exec(edge.style || '')?.[1] ?? NaN);
    return [value('X'), value('Y')];
}

/** Winding of each of the three links of a three-winding transformer, by the rules of the load flow (gridUtils.js). */
function portsOf(links, cell) {
    const sides = resolveThreeWindingEdgeSides(cell);
    if (sides) return links.map((l) => ['hv', 'mv', 'lv'].find((side) => sides[side] === l.edge));
    const lowest = cell.edges.map((e) => links.findIndex((l) => l.edge === e));
    const kv = links.map((l) => voltageOf(l.bus));
    if (kv.every(Number.isFinite)) lowest.sort((a, b) => kv[a] - kv[b]);
    const ports = [];
    lowest.forEach((link, i) => { ports[link] = ['lv', 'mv', 'hv'][i]; });
    return ports;
}

const setStyle = (style, values) => Object.entries(values).reduce((s, [key, value]) => mxUtils.setStyle(s, key, value), style || '');

/** Attach `edge` to the point (x, y) of `cell`, its start or its end. */
function pinTo(model, edge, cell, x, y) {
    const end = edge.source === cell ? 'exit' : 'entry';
    model.setStyle(edge, setStyle(edge.style, { [`${end}X`]: x, [`${end}Y`]: y, [`${end}Dx`]: 0, [`${end}Dy`]: 0, [`${end}Perimeter`]: 0 }));
}

function route(model, edge, points, dx, dy) {
    const g = edge.geometry ? edge.geometry.clone() : new mxGeometry();
    g.relative = true;
    g.points = points.length ? points.map((p) => new mxPoint(p.x + dx, p.y + dy)) : null;
    model.setGeometry(edge, g);
}

/** Turn a symbol the way the plan has it, and attach its connections at top and bottom. */
function orient(model, unit, index, cell, edges) {
    const symbol = unit.symbols[index];
    const single = unit.ends.length === 1;
    // which end of the unit an edge leads to: 0 or 1
    const endOf = (edge) => {
        const link = unit.links.findIndex((l) => l.edge === edge);
        if (link >= 0) return link;
        const other = edge.source === cell ? edge.target : edge.source;
        return unit.symbols.findIndex((s) => s.id === other.id) < index ? 0 : 1;
    };
    const isUpper = (edge) => (single ? (endOf(edge) === 0) !== !!unit.up : endOf(edge) === unit.main);
    if (symbol.upright) {
        const [a, b] = edges;
        const side = (edge) => { const [x, y] = pinOn(edge, cell); return x < 0.3 || y < 0.3 ? 'hv' : x > 0.7 || y > 0.7 ? 'lv' : ''; };
        let hv = side(a) === 'hv' && side(b) === 'lv' ? a : side(a) === 'lv' && side(b) === 'hv' ? b : null;
        const kv = unit.links.map((l) => voltageOf(l.bus));
        // the load flow takes the busbar with the higher voltage; the symbol must say the same
        if (!single && Math.abs(kv[0] - kv[1]) > 1e-9) hv = (kv[0] > kv[1]) === (endOf(a) === 0) ? a : b;
        hv = hv || a;
        const base = vertexStyleFromElectrisimSymbol('sym-transformer-v', 'Transformer');
        model.setStyle(cell, isUpper(hv) ? base : `${base};rotation=180`);
        pinTo(model, hv, cell, 0.5, 4 / 90);
        pinTo(model, hv === a ? b : a, cell, 0.5, 86 / 90);
    } else if (symbol.threeWinding) {
        model.setStyle(cell, vertexStyleFromElectrisimSymbol('sym-3w-transformer', 'Three Winding Transformer'));
        unit.links.forEach((l, i) => pinTo(model, l.edge, cell, ...{ hv: [0.033, 0.389], mv: [0.967, 0.389], lv: [0.5, 0.916] }[unit.ports[i]]));
    } else if (symbol.lying) {
        const [a, b] = edges;
        const [xa] = pinOn(a, cell), [xb] = pinOn(b, cell);
        let left = xa > xb ? b : a;
        // a single-phase transformer that was only connected somewhere: HV is the left side of its symbol
        const kv = unit.links.map((l) => voltageOf(l.bus));
        if (symbol.kind === 'Transformer 1ph' && !(Math.abs(xa - xb) > 0.5) && !single && Math.abs(kv[0] - kv[1]) > 1e-9) left = (kv[0] > kv[1]) === (endOf(a) === 0) ? a : b;
        model.setStyle(cell, setStyle(cell.style, { rotation: isUpper(left) ? 90 : 270 }));
        pinTo(model, left, cell, 0, 0.5);
        pinTo(model, left === a ? b : a, cell, 1, 0.5);
    } else if (single && edges.length === 1) {
        // the lead of a generator leaves where its busbar is
        const style = unit.up ? cell.style.replace('sym-generator.svg', 'sym-generator-down.svg') : cell.style.replace('sym-generator-down.svg', 'sym-generator.svg');
        model.setStyle(cell, /(^|;)rotation=/.test(style) ? setStyle(style, { rotation: 0 }) : style);
        pinTo(model, edges[0], cell, 0.5, unit.up ? 1 : 0);
    }
}

/** The cells that do not belong to the network: small ones close to a symbol are its caption, with their distance to it. */
function captionsOf(cells, network) {
    const inside = cells.filter((c) => network.has(String(c.id)));
    const beside = [], loose = [];
    cells.filter((c) => !network.has(String(c.id))).forEach((cell) => {
        const g = cell.geometry;
        let anchor = null, nearest = 45;
        if (g.width <= 260 && g.height <= 90) {
            inside.forEach((other) => {
                const o = other.geometry;
                const gap = Math.hypot(Math.max(o.x - g.x - g.width, g.x - o.x - o.width, 0), Math.max(o.y - g.y - g.height, g.y - o.y - o.height, 0));
                // of two that are equally near, a symbol rather than a busbar
                if (gap + (isBus(other) ? 15 : 0) < nearest) { nearest = gap + (isBus(other) ? 15 : 0); anchor = other; }
            });
        }
        if (!anchor) { loose.push(cell); return; }
        const o = anchor.geometry;
        beside.push({ cell, anchor, dx: g.x - o.x - o.width / 2, dy: g.y - o.y - o.height / 2 });
    });
    return { beside, loose };
}

/**
 * Arrange the network of `cells` (default: everything on the page). One undo step.
 * @returns {number} busbars arranged
 */
export function arrangeNetwork(graph, cells) {
    const model = graph.getModel();
    const list = cells || Object.values(model.cells).filter((c) => (c.vertex || c.edge) && model.getParent(c) === graph.getDefaultParent());
    const network = readNetwork(graph, list);
    if (!network.buses.length) return 0;
    const plan = planLayout(network);
    const old = list.filter((c) => c.vertex && c.geometry && !c.geometry.relative);
    const start = (values) => { const v = Math.min(...values); return Math.round((Number.isFinite(v) ? Math.max(v, 40) : 40) / 10) * 10; };
    const shiftX = start(old.map((c) => c.geometry.x));
    const shiftY = start(old.map((c) => c.geometry.y));
    const cellOf = (id) => model.getCell(id);
    const captions = captionsOf(old, new Set([...Object.keys(plan.buses), ...Object.keys(plan.symbols)]));
    const place = (cell, x, y, w, h) => {
        const g = cell.geometry.clone();
        Object.assign(g, { x: x + shiftX, y: y + shiftY, width: w, height: h });
        model.setGeometry(cell, g);
    };

    model.beginUpdate();
    try {
        Object.entries(plan.buses).forEach(([id, p]) => {
            const cell = cellOf(id);
            const thick = Math.max(Math.min(cell.geometry.height, cell.geometry.width), 10);       // the name stands half of it above the line
            if (/(^|;)(direction|rotation)=/.test(cell.style)) model.setStyle(cell, setStyle(cell.style, { direction: null, rotation: null }));
            place(cell, p.x, p.y - thick / 2, p.w, thick);
        });
        network.units.forEach((u) => {
            u.main ??= 0;
            u.symbols.forEach((s, index) => {
                const cell = cellOf(s.id);
                const p = plan.symbols[s.id];
                const [w, h] = s.lying ? [s.h, s.w] : [s.w, s.h];
                place(cell, p.x - w / 2, p.y - h / 2, w, h);
                orient(model, u, index, cell, (cell.edges || []).filter((e) => e.source && e.target));
            });
            const pinAt = (end) => (plan.pins[u.id][end].x - plan.buses[u.ends[end]].x) / plan.buses[u.ends[end]].w;
            if (u.direct) {
                const e = u.direct;
                model.setStyle(e, setStyle(e.style, { edgeStyle: 'orthogonalEdgeStyle', jettySize: 0, exitX: pinAt(0), exitY: 0.5, exitDx: 0, exitDy: 0, exitPerimeter: 0,
                    entryX: pinAt(1), entryY: 0.5, entryDx: 0, entryDy: 0, entryPerimeter: 0 }));
                const bends = plan.routes[u.id].find((r) => r.length) || [];
                route(model, e, u.main === 0 ? bends : [...bends].reverse(), shiftX, shiftY);
                return;
            }
            u.links.forEach((link, end) => {
                model.setStyle(link.edge, setStyle(link.edge.style, { edgeStyle: 'orthogonalEdgeStyle', jettySize: 0 }));
                pinTo(model, link.edge, link.bus, pinAt(end), 0.5);
                const bends = plan.routes[u.id]?.[end] || [];
                route(model, link.edge, link.edge.source === link.bus ? [...bends].reverse() : bends, shiftX, shiftY);
            });
            // connections between the symbols of one unit run straight
            u.symbols.forEach((s) => (cellOf(s.id).edges || []).forEach((e) => { if (e.source && e.target && !isBus(e.source) && !isBus(e.target)) route(model, e, [], 0, 0); }));
        });
        // the places of the result boxes belong to the old drawing: they look for new ones after the next study
        [...Object.keys(plan.buses), ...Object.keys(plan.symbols), ...network.units.flatMap((u) => u.links.map((l) => l.edge.id))].forEach((id) => {
            (cellOf(id)?.children || []).forEach((c) => {
                if (/shapeELXXX=Result/.test(c.style || '') && (!/elxxxAutoPos=1/.test(c.style) || /elxxxHandPos=1/.test(c.style))) model.setStyle(c, setStyle(c.style, { elxxxAutoPos: 1, elxxxHandPos: 0 }));
            });
        });
        // a caption stays where it was beside its symbol; other texts go to the right of the network, as they stand to each other
        captions.beside.forEach(({ cell, anchor, dx, dy }) => {
            const g = cell.geometry.clone();
            const a = anchor.geometry;
            g.x = a.x + a.width / 2 + dx;
            g.y = a.y + a.height / 2 + dy;
            model.setGeometry(cell, g);
        });
        if (captions.loose.length) {
            const right = Math.max(...Object.values(plan.buses).map((b) => b.x + b.w)) + shiftX + 150;
            const from = Math.min(...captions.loose.map((c) => c.geometry.x));
            captions.loose.forEach((c) => { const g = c.geometry.clone(); g.x += right - from; model.setGeometry(c, g); });
        }
    } finally {
        model.endUpdate();
    }
    return network.buses.length;
}

/** The whole drawing in the window, but no larger than 100 %: after an import the network was often outside the visible part. */
export function showWholeNetwork(ui) {
    const graph = ui.editor.graph;
    ui.actions.get('fitWindow')?.funct();
    if (graph.view.scale > 1) {
        graph.zoomTo(1);
        const bounds = graph.getGraphBounds();      // after zooming: the origin of the page moves with it
        const { container } = graph;
        container.scrollLeft = bounds.x + bounds.width / 2 - container.clientWidth / 2;
        container.scrollTop = bounds.y + bounds.height / 2 - container.clientHeight / 2;
    }
}

/** Arrange > Tidy up network. */
export function tidyUpNetwork(ui) {
    const graph = ui.editor.graph;
    if (!arrangeNetwork(graph)) {
        window.mxUtils?.alert('There are no busbars on this page. Drag a busbar from the palette, connect the elements to it, and tidy up then.');
        return;
    }
    graph.clearSelection();
    showWholeNetwork(ui);
    ui.editor.setStatus?.('Network arranged. Undo (Ctrl+Z) brings your drawing back.');
}

if (typeof window !== 'undefined') Object.assign(window, { electrisimArrangeNetwork: arrangeNetwork, electrisimTidyUpNetwork: tidyUpNetwork, electrisimShowWholeNetwork: showWholeNetwork });
