/**
 * Layout for importing a small network that has no coordinates, drawn the way a single-line
 * diagram is drawn: the supply on top and every busbar above the busbars it feeds.
 *
 * A bar is as long as its feeders and devices need. Each feeder, transformer, load and generator
 * gets its own tap and hangs straight down from it, parallel transformers stand side by side, and
 * two bars never touch. A link that closes a loop (ring, tie, coupler) runs in the free space
 * between the columns, never through a bar or a symbol.
 *
 * planFeeders reads the tables of the import, layoutFeederTree gives the places, drawFeederTree
 * moves the imported cells there and wires them. drawPlacedNetwork does the wiring alone, for a
 * network whose busbars have coordinates.
 */
import { busText, NAME_LENGTH } from './utils/nameplates.js?v=36ea8937c1';

const ROW = 200; // from one row of busbars to the next
const COLUMN = 170; // least room for a busbar
const DEVICE = 104; // a load, generator or shunt with its result box beside it
const PARALLEL = 104; // between parallel lines
const SUPPLY = 76; // from the middle of the bar to a supply beside the incoming feeder
const END = 45; // bar beyond its outer taps
const LEAST_BAR = 110;
const MARGIN = 16; // free on both sides of a bar inside its room: loops run down there
const NEARLY = 24; // so near to the incoming wire a feeder or device stands in line with it
const LANE = 142; // height above a row of busbars where a loop may cross: only straight wires are there
const SWITCH = { w: 56, h: 29, axis: 22 / 40 }; // the contacts sit a little below the middle of the symbol
const IMPEDANCE = { w: 56, h: 21, axis: 0.5 };
const TRANSFORMER = { long: 72, wide: 48 };
const PLATE = 64; // the ratings beside a transformer, its results on the other side
const THREE_WINDING = { w: 69, h: 72 };

/** Width of a 12 px label, near enough to keep names apart; names in capitals are wider. */
export const textWidth = (text) => {
    const name = String(text == null ? '' : text);
    return name.length * 6.4 + (name.match(/[A-Z_]/g) || []).length * 1.2;
};

/** Width of the name of another element: long ones are broken into lines. */
const nameWidth = (name) => Math.min(textWidth(name), 6.4 * NAME_LENGTH);

/** Positions of n parallel taps around x. */
const spread = (x, n, apart = PARALLEL) => Array.from({ length: n }, (_, i) => x + (i - (n - 1) / 2) * apart);

/** Length of a piece of wire with a body (transformer, line body, coupler) and switches in it. */
const roomFor = (body, switches) => body + switches * (SWITCH.w + 14) + 24;

const LINE_BODY = 24;

const pairKey = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/**
 * @param {object} net
 * @param {number} net.count      number of buses
 * @param {number[]} net.roots    buses to start from, best first: every island gets its own tree
 * @param {number[][]} net.links  [busA, busB, length, wide] of every line, transformer and bus coupler, parallel ones
 *                                repeated; length is what the symbols in the link need, 0 for a plain line, wide the
 *                                room for a symbol with its name and results
 * @param {string[]} net.names    bus names; they stand above the left end of the bar
 * @param {string[][]} net.devices  names of the loads, generators, shunts, ... of every bus
 * @param {number[]} net.supplies external grids per bus
 * @param {number[][]} [net.ties] [busA, busB, length] of open links: they feed nothing, but two busbars side by side
 *                                leave room for them
 * @param {object} [net.places]   { buses: number[], devices: number[][] }, from left to right: the order in which the
 *                                feeders and devices of a busbar stand; without it the feeders come first
 * @param {number} centreX        middle of the drawing
 * @param {number} topY           first busbar
 * @returns {null|object} null when a bus cannot be reached from the roots, otherwise
 *   buses[i] {x, y, w}: origin and length of the bar;
 *   connect(a, b): x of the next link between a bus and the bus that feeds it, null for a link that closes a loop;
 *   loop(a, b, length): corners of the way of such a link, from bar a to bar b;
 *   device(i): x of the next device below bus i;
 *   supply(i): x of the next external grid above bus i;
 *   middle(i): x of the incoming feeder of bus i;
 *   cells: bus cell id -> bus, filled in by the importer when it draws the bars.
 */
export function layoutFeederTree(net, centreX, topY) {
    const { count } = net;
    const valid = (b) => Number.isInteger(b) && b >= 0 && b < count;
    const around = Array.from({ length: count }, () => new Map()); // neighbour -> parallel links
    const need = new Map(); // pair of buses -> length of the symbols in their longest link
    const wide = new Map(); // pair of buses -> room for the widest link between them
    (net.links || []).forEach(([a, b, length, width]) => {
        if (!valid(a) || !valid(b) || a === b) return;
        around[a].set(b, (around[a].get(b) || 0) + 1);
        around[b].set(a, (around[b].get(a) || 0) + 1);
        need.set(pairKey(a, b), Math.max(need.get(pairKey(a, b)) || 0, length || 0));
        wide.set(pairKey(a, b), Math.max(wide.get(pairKey(a, b)) || 0, width || 0));
    });
    (net.ties || []).forEach(([a, b, length]) => need.set(pairKey(a, b), Math.max(need.get(pairKey(a, b)) || 0, length || 0)));

    const parent = new Array(count).fill(-1);
    const depth = new Array(count).fill(-1);
    const feeds = Array.from({ length: count }, () => []);
    const order = [];
    const roots = [];
    (net.roots || []).forEach((root) => {
        if (!valid(root) || depth[root] >= 0) return;
        roots.push(root);
        depth[root] = 0;
        order.push(root);
        for (let i = order.length - 1; i < order.length; i++) {
            const b = order[i];
            around[b].forEach((_, n) => {
                if (depth[n] >= 0) return;
                depth[n] = depth[b] + 1;
                parent[n] = b;
                feeds[b].push(n);
                order.push(n);
            });
        }
    });
    if (!count || order.length < count) return null;

    const incoming = (b) => (parent[b] < 0 ? 1 : around[b].get(parent[b]));
    const widthOf = (b) => (parent[b] < 0 ? 0 : wide.get(pairKey(b, parent[b])));
    const apart = (b) => Math.max(PARALLEL, widthOf(b)); // between the parallel feeders of a bus
    const size = new Array(count);
    // From the far ends towards the supply: how much room a bus needs with everything below it.
    for (let i = order.length - 1; i >= 0; i--) {
        const b = order[i];
        const { places } = net;
        const below = feeds[b].map((n) => ({
            bus: n, place: places && places.buses[n], room: size[n].room, tap: size[n].middle, n: incoming(n), apart: apart(n), before: 0,
        }));
        ((net.devices && net.devices[b]) || []).forEach((name, i) => {
            const room = Math.max(DEVICE, nameWidth(name) + 14);
            below.push({ place: places && places.devices[b][i], room, tap: room / 2, n: 1, before: 0 });
        });
        if (places) below.sort((p, q) => p.place - q.place);
        // Two busbars side by side with a tie between them: the tie fits into the gap.
        let [last, between] = [null, 0];
        below.forEach((item) => {
            if (item.bus == null) {
                between += item.room;
                return;
            }
            const tie = last && need.get(pairKey(last.bus, item.bus));
            if (tie) item.before = Math.max(0, tie - (size[last.bus].room - size[last.bus].to + between + size[item.bus].from));
            [last, between] = [item, 0];
        });
        const beside = Math.max(0, Number(net.supplies && net.supplies[b]) || 0) - (parent[b] < 0 ? 1 : 0);
        const least = Math.max(
            LEAST_BAR,
            2 * (textWidth(net.names && net.names[b]) + 10),
            (incoming(b) - 1) * apart(b) + 2 * END,
            beside > 0 ? 2 * (beside * SUPPLY + END) : 0,
        );
        const used = below.reduce((sum, item) => sum + item.before + item.room, 0);
        let room = Math.max(COLUMN, used, least + 2 * MARGIN, incoming(b) * widthOf(b));
        let at = (room - used) / 2;
        const taps = [];
        below.forEach((item) => {
            item.at = at + item.before;
            at = item.at + item.room;
            taps.push(...spread(item.at + item.tap, item.n, item.apart));
        });
        let from = taps.length ? Math.min(...taps) - END : room / 2;
        let to = taps.length ? Math.max(...taps) + END : room / 2;
        const missing = least - (to - from);
        if (missing > 0) {
            from -= missing / 2;
            to += missing / 2;
        }
        // Feeders of different width make a bar that is not in the middle: more room on that side.
        const shift = Math.max(0, MARGIN - from);
        below.forEach((item) => { item.at += shift; });
        from += shift;
        to += shift;
        room = Math.max(room + shift, to + MARGIN);
        // What hangs nearly below the incoming wire hangs in line with it, unless the wire then ran into the name.
        const clear = from + textWidth(net.names && net.names[b]) + 10;
        const middle = (from + to) / 2;
        const [inLine = middle] = incoming(b) > 1 ? [] : taps.map((tap) => tap + shift)
            .filter((tap) => Math.abs(tap - middle) < NEARLY && tap >= clear).sort((p, q) => Math.abs(p - middle) - Math.abs(q - middle));
        size[b] = { room, from, to, middle: inLine, below };
    }

    // A row of busbars is as far below the last one as the longest link between them needs.
    const heights = [0];
    order.forEach((b) => {
        if (depth[b]) heights[depth[b]] = Math.max(heights[depth[b]] || ROW, Math.ceil((need.get(pairKey(b, parent[b])) || 0) / 10) * 10);
    });
    const rows = heights.map((_, d) => topY + heights.slice(0, d + 1).reduce((sum, h) => sum + h, 0));
    const buses = new Array(count);
    const taps = Array.from({ length: count }, () => []);
    const left = new Array(count);
    const width = roots.reduce((sum, b) => sum + size[b].room, 0);
    roots.reduce((x, b) => {
        left[b] = x;
        return x + size[b].room;
    }, centreX - (roots.length > 1 ? width / 2 : size[roots[0]].middle));
    order.forEach((b) => {
        const s = size[b];
        buses[b] = { x: left[b] + s.from, y: rows[depth[b]], w: s.to - s.from };
        s.below.forEach((item) => {
            if (item.bus == null) taps[b].push(left[b] + item.at + item.tap);
            else left[item.bus] = left[b] + item.at;
        });
    });

    const middle = (b) => left[b] + size[b].middle;
    const used = new Map();
    const next = (key) => {
        const n = used.get(key) || 0;
        used.set(key, n + 1);
        return n;
    };

    const end = (b, side) => (side < 0 ? buses[b].x : buses[b].x + buses[b].w);
    /** A tap near the end of a bar, beyond its feeders and devices. */
    const endTap = (b, side) => end(b, side) - side * (10 + (next(`end ${b} ${side}`) % 3) * 10);
    const lane = (n) => (n ? rows[n - 1] : topY - ROW) + ROW - LANE - (next(`lane ${n}`) % 4) * 9;
    const neighbour = (b, side) => order
        .filter((n) => depth[n] === depth[b] && (middle(n) - middle(b)) * side > 0)
        .sort((p, q) => Math.abs(middle(p) - middle(b)) - Math.abs(middle(q) - middle(b)))[0];
    const isTied = (a, b) => b != null && need.has(pairKey(a, b)) && parent[a] !== b && parent[b] !== a;
    /** From a bar sideways to x: straight from its end, or below it when a tie or another loop already leaves there. */
    const exit = (b, side, x) => {
        const { y } = buses[b];
        const n = next(`exit ${b} ${side}`) + (isTied(b, neighbour(b, side)) ? 1 : 0);
        if (!n) return [[end(b, side), y], [x, y]];
        const tap = endTap(b, side);
        const drop = y + 17 + (n % 4) * 9;
        return [[tap, y], [tap, drop], [x, drop]];
    };
    const loop = (a, b, length) => {
        if (depth[a] > depth[b] || (depth[a] === depth[b] && middle(a) > middle(b))) return loop(b, a, length).reverse();
        const [ya, yb] = [buses[a].y, buses[b].y];
        if (depth[a] === depth[b]) {
            const direct = neighbour(a, 1) === b && end(b, -1) - end(a, 1) > (length || 0) - 0.5 && !next(`tie ${a} ${b}`);
            if (direct) return [[end(a, 1), ya], [end(b, -1), yb]];
            const [ta, tb, y] = [endTap(a, 1), endTap(b, -1), lane(depth[a])];
            return [[ta, ya], [ta, y], [tb, y], [tb, yb]];
        }
        // Down beside the columns that hold b: under a itself, or at the edge of everything below a.
        let branch = b;
        while (depth[branch] > depth[a] + 1) branch = parent[branch];
        const beside = parent[branch] === a ? branch : a;
        const edges = [left[beside], left[beside] + size[beside].room];
        const right = Math.abs(edges[1] - middle(b)) < Math.abs(edges[0] - middle(b));
        const shift = [0, 6, -6, 12, -12][next(`edge ${beside} ${right}`) % 5];
        const x = edges[right ? 1 : 0] + shift;
        const isOver = x > end(a, -1) + 6 && x < end(a, 1) - 6;
        if (!isOver && depth[b] === depth[a] + 1) {
            // Only straight wires are between the two rows: down from a, across, down to b.
            const [ta, tc, across] = [endTap(a, x < middle(a) ? -1 : 1), endTap(b, middle(a) < middle(b) ? -1 : 1), lane(depth[b])];
            return [[ta, ya], [ta, across], [tc, across], [tc, yb]];
        }
        const start = isOver ? [[x, ya]] : exit(a, x < middle(a) ? -1 : 1, x);
        const [tb, y] = [endTap(b, x < middle(b) ? -1 : 1), lane(depth[b])];
        return [...start, [x, y], [tb, y], [tb, yb]];
    };

    return {
        buses,
        cells: new Map(),
        middle,
        loop: (a, b, length) => loop(a, b, length),
        connect(a, b) {
            if (!valid(a) || !valid(b)) return null;
            const child = parent[b] === a ? b : parent[a] === b ? a : -1;
            if (child < 0) return null;
            const places = spread(middle(child), incoming(child), apart(child));
            const n = next(`link ${child}`);
            return n < places.length ? places[n] : null;
        },
        device(b) {
            const n = next(`device ${b}`);
            return n < taps[b].length ? taps[b][n] : middle(b);
        },
        supply(b) {
            const n = next(`supply ${b}`) + (parent[b] < 0 ? 0 : 1);
            return middle(b) + n * SUPPLY;
        },
    };
}

/**
 * The plan for the tables of an import, as the back end sends them (rows with fixed columns).
 * @param {object} tables bus, line, trafo, trafo3w, impedance, switches, supplies, generators and hanging: [table, column of
 *                        the bus, column of the name or the name itself]
 */
export function planFeeders(tables, centreX, topY) {
    const rows = (table) => ((table && table.data) || []).filter(Array.isArray);
    const buses = rows(tables.bus);
    const names = buses.map((r) => busText(String(r[0]), r[1]));
    const supplies = buses.map(() => 0);
    const devices = buses.map(() => []);
    const indexIn = (list, ref) => {
        const text = String(ref == null ? '' : ref).trim();
        return /^\d+$/.test(text) && Number(text) < list.length ? Number(text) : list.findIndex((r) => String(r[0]) === text);
    };
    rows(tables.supplies).forEach((r) => {
        if (supplies[Number(r[1])] != null) supplies[Number(r[1])]++;
    });
    (tables.hanging || []).forEach(([table, bus, name]) => rows(table).forEach((r) => {
        const list = devices[Number(r[bus])];
        if (list) list.push(typeof name === 'string' ? name : r[name]);
    }));

    const links = [];
    const gates = { l: new Map(), t: new Map() }; // switches per line and per transformer
    rows(tables.switches).forEach((r) => {
        const what = String(r[3] || 'l');
        if (what === 'b') links.push([indexIn(buses, r[1]), indexIn(buses, r[2]), roomFor(SWITCH.w, 0)]);
        else if (gates[what]) {
            const i = indexIn(rows(what === 'l' ? tables.line : tables.trafo), r[2]);
            gates[what].set(i, (gates[what].get(i) || 0) + 1);
        }
    });
    rows(tables.line).forEach((r, i) => links.push([Number(r[2]), Number(r[3]), gates.l.has(i) ? roomFor(LINE_BODY, gates.l.get(i)) : 0]));
    const wide = (name) => Math.max(nameWidth(name), PLATE) + TRANSFORMER.wide + PLATE;
    rows(tables.trafo).forEach((r, i) => links.push([Number(r[2]), Number(r[3]), roomFor(TRANSFORMER.long, gates.t.get(i) || 0), wide(r[0])]));
    rows(tables.trafo3w).forEach((r) => links.push([Number(r[2]), Number(r[3]), 0], [Number(r[2]), Number(r[4]), 0]));
    rows(tables.impedance).forEach((r) => links.push([Number(r[1]), Number(r[2]), roomFor(IMPEDANCE.w, 0)]));
    // An island starts at its external grid, else at a generator, else at its highest voltage.
    const byVoltage = buses.map((_, i) => i).sort((a, b) => Number(buses[b][1]) - Number(buses[a][1]));
    const roots = rows(tables.supplies).concat(rows(tables.generators)).map((r) => Number(r[1])).concat(byVoltage);
    return layoutFeederTree({ count: buses.length, roots, links, names, devices, supplies }, centreX, topY);
}

const styleValue = (cell, key) => {
    const found = new RegExp(`(?:^|;)${key}=([^;]*)`).exec(String((cell && cell.style) || ''));
    return found ? found[1] : '';
};
const kind = (cell) => styleValue(cell, 'shapeELXXX');

/** The style with these keys set; null removes a key, everything else stays as it is. */
const styleWith = (style, values) => {
    const rest = String(style || '').split(';').filter((part) => part && !(part.split('=')[0] in values));
    const set = Object.keys(values).filter((key) => values[key] != null).map((key) => `${key}=${values[key]}`);
    return rest.concat(set).join(';') + ';';
};

const DROP = 78; // from the bar to the top of a device
const LIFT = 90; // from the bar up to the middle of a supply

/** Terminal of a device that hangs from a bar, as a part of its size (see the artwork in images/electrical). */
const TERMINAL = { Motor: 12 / 64, Load: 2 / 64, PVSystem: 1 - 88 / 112 };

/** Both terminals of an element that stands in a line, as parts of its size before it is turned. */
function terminalsOf(cell) {
    if (kind(cell) === 'Switch') return [[0, SWITCH.axis], [1, SWITCH.axis]];
    if (kind(cell) === 'Impedance') return [[0, IMPEDANCE.axis], [1, IMPEDANCE.axis]];
    if (kind(cell) === 'Transformer') {
        return /sym-transformer-v/.test(cell.style || '') ? [[0.5, 4 / 90], [0.5, 86 / 90]] : [[4 / 90, 30 / 58], [86 / 90, 30 / 58]];
    }
    return [[0.5, 0.5], [0.5, 0.5]]; // the body of a line that has a switch
}

/** Tools to move imported cells and to wire them along given corners. */
function wiring(graph, isBus) {
    const model = graph.getModel();
    const level = (cell) => cell.geometry.y + cell.geometry.height / 2;
    const wiresOf = (cell) => (graph.getEdges(cell) || []).filter((e) => e && e.source && e.target && e.source !== e.target);
    const other = (edge, cell) => (edge.source === cell ? edge.target : edge.source);
    const drawn = []; // straight pieces of the wires so far, to keep symbols off them

    const place = (cell, midX, midY, w, h) => {
        const g = cell.geometry.clone();
        g.width = w || g.width;
        g.height = h || g.height;
        g.x = midX - g.width / 2;
        g.y = midY - g.height / 2;
        model.setGeometry(cell, g);
    };
    const onBar = (bus, x) => ({ pin: [+((x - bus.geometry.x) / bus.geometry.width).toFixed(6), 0.5], x, y: level(bus) });
    /** Wire along these corners. from and to: { pin, x, y } at the end that belongs to cell a and at the other one. */
    const wire = (edge, a, from, to, corners) => {
        const forward = edge.source === a;
        const [exit, entry] = forward ? [from, to] : [to, from];
        const via = corners.length ? corners : [[(from.x + to.x) / 2, (from.y + to.y) / 2]];
        model.setStyle(edge, styleWith(edge.style, {
            edgeStyle: 'orthogonalEdgeStyle', rounded: 0, orthogonalLoop: 1, jettySize: 0, html: 1, endArrow: 'none', noEdgeStyle: null,
            exitX: exit.pin[0], exitY: exit.pin[1], exitDx: 0, exitDy: 0, exitPerimeter: 0,
            entryX: entry.pin[0], entryY: entry.pin[1], entryDx: 0, entryDy: 0, entryPerimeter: 0,
        }));
        const g = edge.geometry.clone();
        g.points = (forward ? via : via.slice().reverse()).map(([x, y]) => new mxPoint(x, y));
        model.setGeometry(edge, g);
        const all = [[from.x, from.y], ...corners, [to.x, to.y]];
        for (let i = 1; i < all.length; i++) drawn.push([all[i - 1], all[i]]);
    };

    /** Where a terminal, given as a part of the size of its element, stands in the drawing. */
    const pointOf = (cell, pin) => {
        const g = cell.geometry;
        const angle = ((parseFloat(styleValue(cell, 'rotation')) || 0) * Math.PI) / 180;
        const [dx, dy, cos, sin] = [(pin[0] - 0.5) * g.width, (pin[1] - 0.5) * g.height, Math.cos(angle), Math.sin(angle)];
        return { pin, x: g.x + g.width / 2 + dx * cos - dy * sin, y: g.y + g.height / 2 + dx * sin + dy * cos };
    };
    /** Both terminals of an element that stands in a link, the upper or left one first. */
    const standing = (cell) => terminalsOf(cell)
        .map((pin) => pointOf(cell, pin))
        .sort((p, q) => (Math.abs(p.y - q.y) > Math.abs(p.x - q.x) ? p.y - q.y : p.x - q.x));
    const lengthOf = (cell) => (kind(cell) === 'Switch' ? SWITCH.w : kind(cell) === 'Impedance' ? IMPEDANCE.w : kind(cell) === 'Transformer' ? TRANSFORMER.long : LINE_BODY);
    /**
     * Puts an element with its axis on a piece of a wire, x and y being the middle of its length.
     * turned: the first terminal of a transformer (hv) is the lower or the right one.
     */
    const putInline = (cell, x, y, upright, turned) => {
        if (kind(cell) === 'Switch') {
            model.setStyle(cell, styleWith(cell.style, { rotation: upright ? 90 : null }));
            place(cell, x, y, SWITCH.w, SWITCH.h);
        } else if (kind(cell) === 'Impedance') {
            model.setStyle(cell, styleWith(cell.style, { rotation: upright ? 90 : null }));
            place(cell, x, y, IMPEDANCE.w, IMPEDANCE.h);
        } else if (kind(cell) === 'Transformer') {
            const file = upright ? 'sym-transformer-v.svg' : 'sym-transformer.svg';
            const style = String(cell.style).replace(/sym-transformer(-v)?\.svg/, file);
            model.setStyle(cell, styleWith(style, { rotation: turned ? 180 : null }));
            place(cell, x, y, upright ? TRANSFORMER.wide : TRANSFORMER.long, upright ? TRANSFORMER.long : 46);
        } else {
            model.setStyle(cell, styleWith(cell.style, { direction: upright ? 'north' : null }));
            place(cell, x, y, upright ? 8 : LINE_BODY, upright ? LINE_BODY : 8);
        }
        const [p, q] = standing(cell);
        const g = cell.geometry;
        place(cell, x + (upright ? g.x + g.width / 2 - p.x : 0), y + (upright ? 0 : g.y + g.height / 2 - (p.y + q.y) / 2));
    };

    /** Room around a point of a wire until the next wire that crosses it. */
    const clearance = ([x, y], upright) => drawn.reduce((least, [p, q]) => {
        const along = upright ? 1 : 0;
        if (Math.abs(p[along] - q[along]) > 1) return least; // not across
        const [lo, hi] = [Math.min(p[1 - along], q[1 - along]), Math.max(p[1 - along], q[1 - along])];
        const [here, there] = upright ? [x, y] : [y, x];
        return here < lo - 20 || here > hi + 20 ? least : Math.min(least, Math.abs(p[along] - there));
    }, 1e9);

    /**
     * A link along these corners from bus a to bus b with the elements that stand in it: the switch at a, the body
     * (transformer, line body or coupler) and the switch at b. hv is the bus at the hv side of a transformer.
     */
    const strand = (a, b, corners, { atA, body, atB, hv }) => {
        const pieces = corners.slice(1).map((q, i) => ({ p: corners[i], q, i }));
        const reach = ({ p, q }) => Math.abs(q[0] - p[0]) + Math.abs(q[1] - p[1]);
        const point = ({ p, q }, d) => {
            const f = d / (reach({ p, q }) || 1);
            return [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f];
        };
        const upright = ({ p, q }) => Math.abs(q[1] - p[1]) > Math.abs(q[0] - p[0]);
        const longest = pieces.reduce((best, piece) => (reach(piece) > reach(best) ? piece : best));
        const standsAt = [];
        const put = (cell, piece, d) => {
            const at = point(piece, d);
            const forward = upright(piece) ? piece.q[1] > piece.p[1] : piece.q[0] > piece.p[0];
            putInline(cell, at[0], at[1], upright(piece), (hv === a) !== forward);
            standsAt.push({ cell, piece, d });
        };
        const whole = reach(longest);
        const own = lengthOf(body);
        if (pieces.length === 1) {
            if (atA) put(atA, longest, (whole - own) / 4);
            put(body, longest, whole / 2);
            if (atB) put(atB, longest, whole - (whole - own) / 4);
        } else {
            const long = pieces.filter((piece) => reach(piece) >= SWITCH.w + 24);
            if (atA) put(atA, long[0] || longest, 40);
            // The body stands where no other wire crosses, as near to the middle as possible.
            let best = { d: whole / 2, score: -1e9 };
            for (let d = own / 2 + 8; d <= whole - own / 2 - 8; d += 6) {
                const taken = standsAt.some((s) => s.piece === longest && Math.abs(s.d - d) < (own + SWITCH.w) / 2 + 6);
                const score = Math.min(clearance(point(longest, d), upright(longest)), own / 2 + 12) * 4 - Math.abs(d - whole / 2) / 10 - (taken ? 1e6 : 0);
                if (score > best.score) best = { d, score };
            }
            put(body, longest, best.d);
            const last = long[long.length - 1] || longest;
            if (atB) put(atB, last, reach(last) - 40);
            standsAt.sort((s, t) => s.piece.i - t.piece.i || s.d - t.d);
        }
        // Wires from one element to the next, round the corners between them.
        const stops = [{ cell: a, i: -1 }, ...standsAt.map((s) => ({ cell: s.cell, i: s.piece.i, piece: s.piece })), { cell: b, i: pieces.length }];
        const sideOf = (stop, towards) => {
            const [first, last] = standing(stop.cell);
            const along = upright(stop.piece) ? stop.piece.q[1] - stop.piece.p[1] : stop.piece.q[0] - stop.piece.p[0];
            return (along >= 0) === (towards < 0) ? first : last;
        };
        for (let k = 1; k < stops.length; k++) {
            const [s, t] = [stops[k - 1], stops[k]];
            const edge = wiresOf(s.cell).find((e) => other(e, s.cell) === t.cell);
            if (!edge) continue;
            const from = s.piece ? sideOf(s, 1) : onBar(a, corners[0][0]);
            const to = t.piece ? sideOf(t, -1) : onBar(b, corners[corners.length - 1][0]);
            wire(edge, s.cell, from, to, corners.slice(Math.max(1, s.i + 1), Math.min(corners.length - 1, t.i + 1)));
        }
    };

    /** The bus at each end of an element that stands between two busbars, with the switch in front of it. */
    const endsOf = (cell) => wiresOf(cell).map((edge) => {
        const next = other(edge, cell);
        if (isBus(next)) return { bus: next };
        const on = kind(next) === 'Switch' && wiresOf(next).find((e) => e !== edge && isBus(other(e, next)));
        return on ? { bus: other(on, next), gate: next } : null;
    });

    /** An element between two busbars: the upper or left bus a, the other one b, and what stands in the link. */
    const linkOf = (cell) => {
        const gated = endsOf(cell).filter((end) => end && end.gate).map((end) => end.bus);
        // A wire past the switch would short-circuit it.
        wiresOf(cell).filter((edge) => gated.includes(other(edge, cell))).forEach((edge) => model.remove(edge));
        const ends = endsOf(cell);
        if (ends.length !== 2 || ends.includes(null) || ends[0].bus === ends[1].bus) return null;
        const middleOf = ({ bus }) => bus.geometry.x + bus.geometry.width / 2;
        const byX = kind(cell) === 'Transformer' && !/sym-transformer-v/.test(cell.style || '');
        const order = (p, q, across) => (across ? middleOf(p) - middleOf(q) : level(p.bus) - level(q.bus));
        // The importer turned the symbol by 180 degrees when the hv bus is the lower or the right one.
        const [first, second] = ends.slice().sort((p, q) => order(p, q, byX));
        const hv = (styleValue(cell, 'rotation') === '180' ? second : first).bus;
        const [a, b] = ends.sort((p, q) => order(p, q, Math.abs(level(p.bus) - level(q.bus)) <= 1));
        const switches = [a, b].filter((end) => end.gate).length;
        return { a: a.bus, b: b.bus, parts: { atA: a.gate, body: cell, atB: b.gate, hv }, switches, length: roomFor(lengthOf(cell), switches) };
    };
    /** Every transformer, line body with switches and bus coupler of the import as a link. */
    const linksIn = (cells) => cells
        .filter((cell) => /^(Transformer|Line)$/.test(kind(cell)))
        .concat(cells.filter((cell) => /^(Switch|Impedance)$/.test(kind(cell)) && wiresOf(cell).length === 2 && wiresOf(cell).every((e) => isBus(other(e, cell)))))
        .map(linkOf)
        .filter(Boolean);

    return { model, level, wiresOf, other, place, onBar, pointOf, wire, strand, linksIn, lengthOf };
}

const elementsOf = (graph, parent) => (graph.getChildCells(parent, true, false) || []).filter((cell) => cell.geometry);

const placeResultBoxes = (graph) => {
    if (typeof window !== 'undefined' && typeof window.repositionAllResultBoxes === 'function') window.repositionAllResultBoxes(graph);
};

/**
 * Moves the cells of an import to the places of the plan and draws their wires.
 * @param {mxGraph} graph
 * @param {mxCell} parent layer or group of the import
 * @param {object} plan   result of planFeeders with its cells filled in
 */
export function drawFeederTree(graph, parent, plan) {
    const busOf = new Map();
    plan.cells.forEach((bus, id) => {
        const cell = graph.getModel().getCell(id);
        if (cell) busOf.set(cell, bus);
    });
    const isBus = (cell) => busOf.has(cell);
    const { model, level, wiresOf, other, place, onBar, wire, strand, linksIn } = wiring(graph, isBus);
    const half = busOf.size ? busOf.keys().next().value.geometry.height / 2 : 0; // plan heights are the top of the bars
    const cells = elementsOf(graph, parent).filter((cell) => !isBus(cell));
    const loops = [];
    linksIn(cells).forEach((link) => {
        const { a, b, parts } = link;
        const x = plan.connect(busOf.get(a), busOf.get(b));
        if (x != null) strand(a, b, [[x, level(a)], [x, level(b)]], parts);
        else loops.push(link);
    });
    (graph.getChildCells(parent, false, true) || []).forEach((edge) => {
        if (kind(edge) !== 'Line' || !isBus(edge.source) || !isBus(edge.target) || edge.source === edge.target) return;
        const [a, b] = [edge.source, edge.target];
        const x = plan.connect(busOf.get(a), busOf.get(b));
        if (x != null) wire(edge, a, onBar(a, x), onBar(b, x), []);
        else loops.push({ a, b, edge, length: 0 });
    });

    cells.filter((cell) => kind(cell) === 'Three Winding Transformer').forEach((cell) => {
        const side = { hv: null, mv: null, lv: null };
        wiresOf(cell).forEach((edge) => {
            if (!isBus(other(edge, cell))) return;
            const at = parseFloat(styleValue(edge, edge.source === cell ? 'exitX' : 'entryX'));
            side[at < 0.2 ? 'hv' : at > 0.8 ? 'mv' : 'lv'] = edge;
        });
        if (!side.hv || !side.mv || !side.lv) return;
        const bus = (name) => other(side[name], cell);
        const hv = bus('hv');
        const down = ['mv', 'lv'].map((name) => ({ edge: side[name], bus: bus(name), x: plan.middle(busOf.get(bus(name))) }));
        if (down.some((d) => level(d.bus) <= level(hv))) return;
        const bar = hv.geometry;
        const x = Math.max(bar.x + END, Math.min(bar.x + bar.width - END, (down[0].x + down[1].x) / 2));
        place(cell, x, (level(hv) + Math.min(level(down[0].bus), level(down[1].bus))) / 2, THREE_WINDING.w, THREE_WINDING.h);
        const g = cell.geometry;
        wire(side.hv, cell, { pin: [0.5, 0], x, y: g.y }, onBar(hv, x), []);
        // The mv terminal is the left one: when its bus is on the right, its wire passes below the other one.
        const crossed = down[0].x > down[1].x;
        down.forEach((d, i) => {
            const part = i ? 0.625 : 0.375;
            const from = { pin: [part, 1], x: g.x + part * g.width, y: g.y + g.height };
            const turn = from.y + (crossed && !i ? 34 : 18);
            wire(d.edge, cell, from, onBar(d.bus, d.x), [[from.x, turn], [d.x, turn]]);
        });
    });

    cells.forEach((cell) => {
        const wires = wiresOf(cell);
        if (wires.length !== 1 || !isBus(other(wires[0], cell))) return;
        const bus = other(wires[0], cell);
        const supply = kind(cell) === 'External Grid';
        const x = supply ? plan.supply(busOf.get(bus)) : plan.device(busOf.get(bus));
        const part = supply ? 1 : TERMINAL[kind(cell)] || 0;
        place(cell, x, supply ? level(bus) - LIFT : level(bus) + DROP + cell.geometry.height / 2);
        const turned = kind(cell) === 'PVSystem'; // its terminal is at the bottom of the symbol
        if (turned) model.setStyle(cell, styleWith(cell.style, { rotation: 180 }));
        const g = cell.geometry;
        wire(wires[0], cell, { pin: [0.5, turned ? 1 - part : part], x, y: g.y + part * g.height }, onBar(bus, x), []);
    });

    loops.forEach(({ a, b, parts, edge, length }) => {
        const corners = plan.loop(busOf.get(a), busOf.get(b), length).map(([x, y]) => [x, y + half]);
        if (edge) wire(edge, a, onBar(a, corners[0][0]), onBar(b, corners[corners.length - 1][0]), corners.slice(1, -1));
        else strand(a, b, corners, parts);
    });
    placeResultBoxes(graph);
}

/**
 * For a small network whose busbars have coordinates: the bars and devices stay where they are, the wires become
 * level and upright. Transformers and links with switches, which the importer draws slanted from bar to bar, get
 * their switches next to the busbars. Where the bars are too close together a link stays as it is.
 * @param {mxGraph} graph
 * @param {mxCell} parent      layer or group of the import
 * @param {Set<mxCell>} buses  the imported busbars; whatever else the page holds is left alone
 */
export function drawPlacedNetwork(graph, parent, buses) {
    const isBus = (cell) => buses.has(cell);
    const { model, level, wiresOf, other, onBar, pointOf, wire, strand, linksIn, lengthOf } = wiring(graph, isBus);
    const elements = elementsOf(graph, parent).filter((cell) => !isBus(cell));
    const links = linksIn(elements);
    const inLinks = new Set(links.flatMap(({ parts }) => [parts.atA, parts.body, parts.atB]).filter(Boolean));
    const within = (bus, x) => x > bus.geometry.x + 6 && x < bus.geometry.x + bus.geometry.width - 6;
    const pinAt = (edge, cell) => {
        const end = edge.source === cell ? 'exit' : 'entry';
        return [parseFloat(styleValue(edge, `${end}X`)), parseFloat(styleValue(edge, `${end}Y`))];
    };
    const taps = new Map(); // bus -> x of the wires on it
    const tapsOf = (bus) => taps.get(bus) || taps.set(bus, []).get(bus);

    // A device that stands over or under its bar: straight wire.
    elements.filter((cell) => !inLinks.has(cell)).forEach((cell) => wiresOf(cell).forEach((edge) => {
        const bus = other(edge, cell);
        const pin = pinAt(edge, cell);
        if (!isBus(bus) || pin.some((v) => !Number.isFinite(v))) return;
        const at = pointOf(cell, pin);
        const faces = (at.y - level(cell)) * (level(bus) - at.y) > 0;
        const x = faces && within(bus, at.x) ? at.x : bus.geometry.x + pinAt(edge, bus)[0] * bus.geometry.width;
        if (x === at.x) wire(edge, cell, at, onBar(bus, x), []);
        if (Number.isFinite(x)) tapsOf(bus).push(x);
    }));

    /** The name of a bar stands above its left end, in the way of wires from above. */
    const nameEnd = (bus) => {
        const get = (name) => (bus.value && bus.value.getAttribute ? bus.value.getAttribute(name) : '');
        return Math.min(bus.geometry.x + textWidth(busText(get('name'), get('vn_kv'))) + 12, bus.geometry.x + bus.geometry.width - 20);
    };
    /** The place between from and to that is farthest from the taps already on these bars. lower: bar reached from above. */
    const freeTap = (bars, from, to, lower) => {
        const used = bars.flatMap(tapsOf);
        let best = { x: (from + to) / 2, room: -1e9 };
        for (let i = 0; i <= 20; i++) {
            const x = from + ((to - from) * i) / 20;
            const room = Math.min(60, ...used.map((u) => Math.abs(u - x))) - (lower && x < nameEnd(lower) ? 100 : 0);
            if (room > best.room) best = { x, room };
        }
        bars.forEach((bar) => tapsOf(bar).push(best.x));
        return best.x;
    };
    const wayOf = ({ a, b, parts, length }) => {
        const [p, q] = [a.geometry, b.geometry];
        const [ya, yb] = [level(a), level(b)];
        const shared = [Math.max(p.x, q.x) + 14, Math.min(p.x + p.width, q.x + q.width) - 14];
        if (yb - ya < 1) return q.x - p.x - p.width >= length ? [[p.x + p.width, ya], [q.x, yb]] : null;
        if (shared[1] >= shared[0]) {
            if (yb - ya < length) return null;
            const x = freeTap([a, b], shared[0], shared[1], b);
            return [[x, ya], [x, yb]];
        }
        // Down from one bar, level, and down to the other one. The switches stand in the upright parts.
        const leg = SWITCH.w + 24;
        const across = Math.abs(p.x + p.width / 2 - q.x - q.width / 2);
        const own = lengthOf(parts.body);
        if (yb - ya < 2 * leg || (across < own + 60 && (yb - ya) / 2 < leg + own + 16)) return null;
        const half = ({ x, width }, right) => (right ? [x + width / 2, x + width - 14] : [x + 14, x + width / 2]);
        const right = q.x > p.x;
        const y = Math.max(ya + leg, Math.min(yb - leg, level(parts.body)));
        const [ta, tb] = [freeTap([a], ...half(p, right)), freeTap([b], ...half(q, !right), b)];
        return [[ta, ya], [ta, y], [tb, y], [tb, yb]];
    };
    links.forEach((link) => {
        const corners = wayOf(link);
        if (corners) strand(link.a, link.b, corners, link.parts);
    });

    // Lines between bars that stand above each other: straight, instead of a small step between two rounded taps.
    (graph.getChildCells(parent, false, true) || []).forEach((edge) => {
        const { source: a, target: b } = edge;
        if (kind(edge) !== 'Line' || !isBus(a) || !isBus(b) || a === b || Math.abs(level(a) - level(b)) < 40) return;
        const [p, q] = [a.geometry, b.geometry];
        const lower = level(a) > level(b) ? a : b;
        const [from, to] = [Math.max(p.x, q.x) + 6, Math.min(p.x + p.width, q.x + q.width) - 6];
        if (to >= from) {
            const x = freeTap([a, b], from, to, lower);
            wire(edge, a, onBar(a, x), onBar(b, x), []);
            return;
        }
        // Not above each other: the importer's way, but clear of the name of the lower bar.
        const at = lower.geometry.x + pinAt(edge, lower)[0] * lower.geometry.width;
        if (!(at < nameEnd(lower))) return;
        const [pin] = onBar(lower, freeTap([lower], nameEnd(lower), Math.max(nameEnd(lower), lower.geometry.x + lower.geometry.width / 2), lower)).pin;
        model.setStyle(edge, styleWith(edge.style, { [edge.source === lower ? 'exitX' : 'entryX']: pin }));
    });
    placeResultBoxes(graph);
}
