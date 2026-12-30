/**
 * Arranges a drawn network as a single-line diagram: the supply on top, every busbar above those it feeds, loads and
 * generators in a row below their busbar, straight wires. The places come from the layout of the imports
 * (importFeederLayout.js), the order from left to right stays that of the drawing. Only places, turns and the course of
 * the wires change, no data; all in one step to undo.
 */
import { facing, terminalAt } from '../autoConnect/rules.js?v=181acf5847';
import { layoutFeederTree, textWidth } from '../importFeederLayout.js?v=337701ebb3';
import { NAME_LENGTH, below, busText, isNameplate, left, placeNameplate } from '../utils/nameplates.js?v=36ea8937c1';
import { attribute, boxOf, isBar, kindOf, nameOf, originOf, styleOf, turnOf, typeOf } from '../utils/networkCells.js?v=2283694c7e';
import { holdsVoltage, isInService, isOpenSwitch } from '../utils/supply.js?v=eec2abc464';
import { rememberArrows } from '../results/flowArrows.js?v=63eb29b866';
import { groupsAround, rememberGroups } from './groups.js?v=56693a3bde';
import { rememberNotes } from './notes.js?v=99842d8911';
import { isBody, portOf, portsOf, readNetwork } from './readNetwork.js?v=1137a5b438';

const HANG = 76; // from a busbar to the terminal of what hangs below it: loops pass above it
const STAND = 64; // from the terminal of a supply down to its busbar
const GAP = 22; // around the symbols in a wire
const ROW = 200; // from one row of busbars to the next
const BODY = 24; // the body of a line that has switches
const MOST = 150; // busbars; more make a diagram that nobody can read
const LOOPS = 25; // and so do more loops

const isSupply = (cell) => /^(?:External Grid|Source 1ph)$/.test(typeOf(cell));
const snap = (v, step = 10) => Math.round(v / step) * step;
const lastOf = (list) => list[list.length - 1];

/** The texts inside an element that are not results: its name. */
const textsOf = (cell) => (cell.children || []).filter((child) => child.vertex && child.geometry && child.geometry.relative && !/shapeELXXX=/.test(child.style || ''));

/** The style with these keys set; null removes a key. */
const styleWith = (style, values) => [
    ...String(style || '').split(';').filter((part) => part && !(part.split('=')[0] in values)),
    ...Object.entries(values).filter(([, v]) => v != null).map(([k, v]) => `${k}=${v}`)
].join(';') + ';';

/* ------------------------------------------------------------------ symbols */

/** Symbols that are drawn lying and upright, with the sizes in their files. */
const TWINS = { 'sym-transformer': [90, 58, 60, 90], 'sym-3w-transformer': [95, 95, 96, 100], 'sym-storage': [52, 52, 36, 52] };

/**
 * Gives a symbol the form for a way down or to the side, neither mirrored nor turned by other means than a rotation.
 * @param {boolean} [keep] whether it stays the symbol it is and is only turned
 */
function takeForm(graph, cell, upright, keep) {
    const { model } = graph;
    const set = (style, w, h) => {
        model.setStyle(cell, style);
        const g = cell.geometry.clone();
        [g.width, g.height] = [w, h];
        model.setGeometry(cell, g);
    };
    if (isBody(cell)) {
        set(styleWith(cell.style, { direction: upright ? 'north' : null, rotation: null }), upright ? 8 : BODY, upright ? BODY : 8);
        return;
    }
    let { width, height } = cell.geometry;
    if (/^(?:north|south)$/.test(styleOf(cell, 'direction') || '')) [width, height] = [height, width];
    if (/(?:^|;)(?:direction|flipH|flipV)=/.test(cell.style)) set(styleWith(cell.style, { direction: null, flipH: null, flipV: null }), width, height);
    const image = styleOf(cell, 'image') || '';
    const texts = (cell.children || []).some((child) => child.vertex && !isNameplate(child) && !/shapeELXXX=/.test(child.style || ''));
    const down = /(sym-(?:static-gen|generator))-down\.svg/.exec(image);
    if (down && upright) {
        model.setStyle(cell, cell.style.replace(down[0], `${down[1]}.svg`));
        placeNameplate(graph, cell, below(0.88));
    }
    const [file, name, v] = /(sym-(?:3w-)?transformer|sym-storage)(-v)?\.svg/.exec(image) || [];
    if (!file || keep || !!v === upright || texts || (!upright && name !== 'sym-transformer')) return;
    const [lying, standing] = [TWINS[name].slice(0, 2), TWINS[name].slice(2)];
    const [was, is] = upright ? [lying, standing] : [standing, lying];
    set(cell.style.replace(file, `${name}${upright ? '-v' : ''}.svg`), Math.round(is[0] * width / was[0]), Math.round(is[1] * width / was[0]));
    placeNameplate(graph, cell, !upright ? below(0.83) : name === 'sym-storage' ? below() : left);
}

/**
 * How a symbol stands on a way in a direction: the port at which the way comes in is at its back.
 * @returns {{ turn: number, first: {x, y}, long: number }} first: from its middle to that port; long: to the other port
 */
function standing(cell, port, [dx, dy]) {
    if (isBody(cell)) return { turn: 0, first: { x: -dx * BODY / 2, y: -dy * BODY / 2 }, long: BODY };
    const { width: w, height: h } = cell.geometry;
    const ports = portsOf(cell);
    const at = (i, turn) => terminalAt({ x: -w / 2, y: -h / 2, w, h }, ports[i], turn);
    const wrong = (turn) => {
        const p = at(port, turn);
        return p.x * dx + p.y * dy + Math.abs(p.x * dy) + Math.abs(p.y * dx);
    };
    const turn = [turnOf(cell), 0, 180, 90, 270].reduce((best, t) => (wrong(t) < wrong(best) - 0.5 ? t : best));
    const [p, q] = [port, ports.length > 1 ? 1 - port : port].map((i) => at(i, turn));
    return { turn, first: p, long: Math.abs((q.x - p.x) * dx + (q.y - p.y) * dy) };
}

/** How long the symbols of a chain are with the wires around them. */
const lengthOf = (cells) => cells.reduce((sum, cell) => {
    const { width, height } = cell.geometry;
    return sum + (isBody(cell) ? BODY : portsOf(cell).length > 1 ? Math.max(width, height) : 0);
}, 0) + GAP * (cells.length + 1);

/* ------------------------------------------------------------------ drawing */

class Drawing {
    constructor(graph) {
        this.graph = graph;
        this.model = graph.model;
        this.drawn = []; // straight pieces of the wires so far
    }

    /** Puts a cell with its middle at a point. */
    put(cell, x, y, turn) {
        const { x: dx, y: dy } = originOf(this.model, cell);
        const g = cell.geometry.clone();
        g.x = x - g.width / 2 - dx;
        g.y = y - g.height / 2 - dy;
        this.model.setGeometry(cell, g);
        if (turn !== turnOf(cell)) this.model.setStyle(cell, styleWith(cell.style, { rotation: turn || null }));
    }

    /** A level busbar. */
    putBar(bar, { x, y, w }) {
        const { x: dx, y: dy } = originOf(this.model, bar);
        const g = bar.geometry.clone();
        g.height = Math.min(g.width, g.height);
        Object.assign(g, { x: x - dx, y: y - g.height / 2 - dy, width: w });
        this.model.setGeometry(bar, g);
        if (/(?:^|;)(?:rotation|direction)=/.test(bar.style)) this.model.setStyle(bar, styleWith(bar.style, { rotation: null, direction: null }));
    }

    /** The name of a busbar stands over it, at the left end or right of the wires that go up there. */
    nameBar(bar) {
        const { x, y, w, h } = boxOf(this.model, bar);
        const level = y + h / 2;
        const needs = textWidth(busText(nameOf(bar), attribute(bar, 'vn_kv'))) + 8;
        const up = this.drawn.flatMap(([p, q]) => (Math.abs(p.x - q.x) > 1 ? [] : [[p, q], [q, p]]))
            .filter(([p, q]) => Math.abs(p.y - level) < 1 && q.y < level - 1 && p.x >= x - 1 && p.x <= x + w + 1).map(([p]) => p.x).sort((p, q) => p - q);
        const starts = [x, ...up.map((tap) => tap + 5)];
        const ends = [...up, x + w];
        const at = Math.max(starts.findIndex((from, i) => ends[i] - from >= needs), 0);
        textsOf(bar).forEach((name) => {
            const g = name.geometry.clone();
            Object.assign(g, { x: (starts[at] - x) / w, y: Math.min(-0.5, 0.5 - 12 / h), offset: null });
            this.model.setGeometry(name, g);
            this.model.setStyle(name, styleWith(name.style, { align: 'left', verticalAlign: null, spacingRight: null }));
        });
    }

    /** The name that an older diagram has as a text in its element stands where no wire is: below, over a supply above. */
    nameAt(cell, side) {
        if ((cell.children || []).some(isNameplate)) return;
        textsOf(cell).forEach((name) => {
            const g = name.geometry.clone();
            Object.assign(g, { x: 0.5, y: side < 0 ? 0 : 1, offset: null });
            this.model.setGeometry(name, g);
            const spacing = side < 0 ? { spacingBottom: 4, spacingTop: null } : { spacingTop: -2, spacingBottom: null };
            this.model.setStyle(name, styleWith(name.style, { align: 'center', verticalAlign: side < 0 ? 'bottom' : 'top', ...spacing }));
        });
    }

    /**
     * Wires an edge along corners from one end to the other: { cell, port }, { cell, x } on a busbar, or { x, y } in the
     * open.
     */
    wire(edge, from, to, corners) {
        const forward = from.cell ? edge.source === from.cell : edge.target === to.cell;
        const style = { edgeStyle: 'orthogonalEdgeStyle', rounded: 0, orthogonalLoop: 1, jettySize: corners.length ? 0 : 'auto', html: 1, endArrow: 'none', noEdgeStyle: null, curved: null };
        const { x: dx, y: dy } = originOf(this.model, edge);
        const g = edge.geometry.clone();
        (forward ? [from, to] : [to, from]).forEach((end, i) => {
            const name = i ? 'entry' : 'exit';
            if (!end.cell) {
                g.setTerminalPoint(new mxPoint(end.x - dx, end.y - dy), !i);
                return;
            }
            const box = boxOf(this.model, end.cell);
            const [x, y] = isBar(end.cell) ? [Number(((end.x - box.x) / box.w).toFixed(5)), 0.5] : portsOf(end.cell)[end.port];
            Object.assign(style, { [`${name}X`]: x, [`${name}Y`]: y, [`${name}Dx`]: 0, [`${name}Dy`]: 0, [`${name}Perimeter`]: 0 });
        });
        this.model.setStyle(edge, styleWith(edge.style, style));
        const points = (forward ? corners : corners.slice().reverse()).map(({ x, y }) => new mxPoint(x - dx, y - dy));
        g.points = points.length ? points : null;
        this.model.setGeometry(edge, g);
    }

    /** How far a point on a level or upright piece is from the next wire that crosses it. */
    room({ x, y }, upright) {
        const [along, across] = upright ? ['y', 'x'] : ['x', 'y'];
        const at = { x, y };
        return this.drawn.reduce((least, [p, q]) => {
            if (Math.abs(p[along] - q[along]) > 1) return least;
            const [lo, hi] = [Math.min(p[across], q[across]), Math.max(p[across], q[across])];
            return at[across] < lo - 25 || at[across] > hi + 25 ? least : Math.min(least, Math.abs(p[along] - at[along]));
        }, 1e9);
    }

    /**
     * Puts what stands in a chain on a way and wires it.
     * @param {Array<{x, y}>} way corners from the busbar to the other end
     * @param from and to the ends of the way, as in wire()
     */
    lay(way, { cells, edges }, from, to) {
        const pieces = way.slice(1).map((q, i) => ({ p: way[i], q, i, long: Math.abs(q.x - way[i].x) + Math.abs(q.y - way[i].y) }));
        const { p, q, i: piece, long } = pieces.reduce((best, one) => (one.long > best.long + 1 ? one : best));
        const direction = [Math.sign(Math.round(q.x - p.x)), Math.sign(Math.round(q.y - p.y))];
        const ports = cells.map((cell, i) => portOf(edges[i], cell));
        cells.forEach((cell) => takeForm(this.graph, cell, direction[1] !== 0));
        const stands = cells.map((cell, i) => ({ cell, port: ports[i], ...standing(cell, ports[i], direction) }));
        const total = stands.reduce((sum, s) => sum + s.long, 0);
        const even = (long - total) / (stands.length + 1);
        const on = (d) => ({ x: p.x + direction[0] * d, y: p.y + direction[1] * d });
        // How well the symbols stand when the first one begins at d: free of the wires that cross, near the middle.
        const score = (d, space) => {
            const length = total + space * (stands.length - 1);
            let at = d;
            const free = stands.map(({ long: own }) => {
                const room = this.room(on(at + own / 2), direction[1] !== 0) - own / 2;
                at += own + space;
                return Math.max(-20, Math.min(room, 12));
            });
            return Math.min(12, ...free) * 100 - Math.abs(d + length / 2 - long / 2);
        };
        let [gap, start] = [pieces.length === 1 ? even : Math.min(GAP, even), 0];
        start = (long - total - gap * (stands.length - 1)) / 2;
        if (stands.length && score(start, gap) < 1000) {
            gap = Math.min(GAP, even);
            for (let d = 12; d <= long - total - gap * (stands.length - 1) - 12; d += 4) if (score(d, gap) > score(start, gap)) start = d;
        }
        const stops = [{ out: from, i: -1 }];
        let d = start;
        stands.forEach((s) => {
            const at = on(d);
            this.put(s.cell, at.x - s.first.x, at.y - s.first.y, s.turn);
            stops.push({ in: { cell: s.cell, port: s.port }, out: { cell: s.cell, port: portsOf(s.cell).length > 1 ? 1 - s.port : 0 }, i: piece });
            d += s.long + gap;
        });
        stops.push({ in: to, i: pieces.length });
        edges.forEach((edge, k) => {
            const [a, b] = [stops[k], stops[k + 1]];
            this.wire(edge, a.out, b.in, way.slice(Math.max(1, a.i + 1), Math.min(way.length - 1, b.i + 1)));
        });
        pieces.forEach((one) => this.drawn.push([one.p, one.q]));
    }
}

/* ------------------------------------------------------------------ the network as the layout wants it */

const nameWidth = (cell) => Math.min(nameOf(cell).length, NAME_LENGTH) * 6.4;
const isClosed = ({ cells, edges }) => cells.every((cell) => !isOpenSwitch(cell) && isInService(cell)) && edges.every(isInService);

/**
 * Finds out which links feed: from the sources on, all that are closed; what is behind an open one only hangs there too.
 * The other open links are ties between parts that are fed otherwise. Sets feeds on every link, up on every transformer
 * with three windings: the side that is reached first.
 */
function followFeeders({ bars, links, threes }, sources) {
    const reached = new Set();
    const ways = links.map((link) => ({ link, ends: [link.a, link.b], open: !isClosed(link) }))
        .concat(threes.map((three) => ({ three, ends: three.ends.map((end) => end.a), open: false })));
    const at = bars.map((_, b) => ways.filter(({ ends }) => ends.includes(b)));
    const follow = (start) => {
        const queue = [start];
        reached.add(start);
        for (const b of queue) {
            for (const way of at[b]) {
                if (way.open) continue;
                if (way.three && way.three.up === undefined) way.three.up = way.ends.indexOf(b);
                for (const next of way.ends) {
                    if (reached.has(next)) continue;
                    reached.add(next);
                    queue.push(next);
                }
            }
        }
    };
    ways.forEach(({ link, open }) => { if (link) link.feeds = !open; });
    sources.forEach((b) => { if (!reached.has(b)) follow(b); });
    for (;;) {
        const bridge = ways.find(({ ends, open }) => open && ends.filter((b) => reached.has(b)).length === 1);
        if (!bridge) return;
        bridge.link.feeds = true;
        follow(bridge.ends.find((b) => !reached.has(b)));
    }
}

function planOf(graph, net) {
    const { model } = graph;
    const { bars, links, threes } = net;
    const xOf = (cell) => {
        const { x, w } = boxOf(model, cell);
        return x + w / 2;
    };
    const kvOf = (b) => Number(attribute(bars[b], 'vn_kv')) || 0;
    const places = bars.map(xOf);
    const endX = ({ cells }) => (cells.length ? xOf(lastOf(cells)) : 1e6);
    net.hanging.sort((p, q) => endX(p) - endX(q));
    const sourcesOf = (test) => net.hanging.filter(({ cells }) => cells.length && test(lastOf(cells))).map(({ a }) => a).sort((p, q) => kvOf(q) - kvOf(p) || places[p] - places[q]);
    const byVoltage = bars.map((_, b) => b).sort((p, q) => kvOf(q) - kvOf(p) || places[p] - places[q]);
    const live = sourcesOf((cell) => holdsVoltage(cell) && isInService(cell));
    followFeeders(net, live.length ? live : byVoltage.slice(0, 1));

    const across = ({ a, b }) => places[a] + places[b];
    links.sort((p, q) => across(p) - across(q));
    const besides = (cells) => Math.max(0, ...cells.filter((cell) => kindOf(cell) === 'element').map((cell) => 2 * Math.max(nameWidth(cell), 70) + 48));
    const length = ({ cells }) => (cells.length ? lengthOf(cells) : 0);
    const supplies = bars.map(() => 0);
    const devices = bars.map(() => []);
    const deviceAt = bars.map(() => []);
    net.hanging.forEach((chain) => {
        const cell = chain.open ? null : lastOf(chain.cells);
        if (cell && isSupply(cell)) supplies[chain.a]++;
        else {
            devices[chain.a].push(cell ? nameOf(cell) : '');
            deviceAt[chain.a].push(endX(chain));
        }
    });
    const feeding = links.filter((link) => link.feeds);
    return layoutFeederTree({
        count: bars.length,
        roots: [...live, ...sourcesOf(isSupply), ...byVoltage],
        links: [
            ...feeding.map((link) => [link.a, link.b, length(link), besides(link.cells)]),
            ...threes.flatMap(({ cell, ends, up = 0 }) => [0, 1, 2].filter((i) => i !== up).map((i, k) => [ends[up].a, ends[i].a, 0, k ? 0 : nameWidth(cell) + 120]))
        ],
        ties: links.filter((link) => !link.feeds).map((link) => [link.a, link.b, length(link)]),
        names: bars.map((bar) => busText(nameOf(bar), attribute(bar, 'vn_kv'))),
        devices,
        supplies,
        places: { buses: places, devices: deviceAt }
    }, 0, 0);
}

/* ------------------------------------------------------------------ arranging */

/** A transformer with three windings: below the busbar that feeds it, over the middle of the other two. */
function drawThree(drawing, plan, bars, { cell, ends, up = 0 }) {
    const { graph, model } = drawing;
    // The studies read the windings from the terminals of the lying symbol, but from the voltages at the upright one.
    const [hv, mv, lv] = ends.map(({ a }) => Number(attribute(bars[a], 'vn_kv')));
    takeForm(graph, cell, true, !(hv > mv && mv > lv && lv > 0));
    const barAt = (i) => plan.buses[ends[i].a];
    const taps = ends.map(({ a }, i) => (i === up ? 0 : plan.connect(ends[up].a, a) ?? plan.middle(a)));
    const others = [0, 1, 2].filter((i) => i !== up);
    const feed = barAt(up);
    taps[up] = snap(Math.max(feed.x + 45, Math.min(feed.x + feed.w - 45, (taps[others[0]] + taps[others[1]]) / 2)));
    const lower = others.map((i) => barAt(i).y).filter((y) => y > feed.y);
    const box = { x: 0, y: 0, w: cell.geometry.width, h: cell.geometry.height };
    const turn = [0, 180, 90, 270].find((t) => facing(box, portsOf(cell)[up], t) < 0) || 0;
    drawing.put(cell, taps[up], (feed.y + (lower.length ? Math.min(...lower) : feed.y + ROW)) / 2, turn);
    const at = ends.map((_, i) => terminalAt(boxOf(model, cell), portsOf(cell)[i], turnOf(cell)));
    const crossed = (at[others[0]].x - at[others[1]].x) * (taps[others[0]] - taps[others[1]]) < 0;
    ends.forEach((chain, i) => {
        const { x, y } = at[i];
        const bar = barAt(i);
        const face = facing(boxOf(model, cell), portsOf(cell)[i], turnOf(cell)) || 1;
        const step = y + face * (crossed && i === others[0] ? 34 : 18);
        let way = [{ x: taps[i], y: bar.y }, { x: taps[i], y: step }, { x, y: step }, { x, y }];
        if ((bar.y - y) * face > 0) {
            if (i === up && x > bar.x + 6 && x < bar.x + bar.w - 6) way = [{ x, y: bar.y }, { x, y }];
        } else if (Math.abs(taps[i] - x) < box.w / 2 + 20) {
            // Back past the symbol.
            const beside = snap(x + (taps[i] < x ? -1 : 1) * (box.w / 2 + 26));
            way = [{ x: beside, y: bar.y }, { x: beside, y: step }, { x, y: step }, { x, y }];
        }
        drawing.lay(way, chain, { cell: bars[chain.a], x: way[0].x }, { cell, port: i });
    });
}

/** What hangs below a busbar or, as a supply, stands on it. */
function drawHanging(drawing, plan, bars, { a, cells, edges, open }) {
    const device = open ? null : lastOf(cells);
    const within = open ? cells : cells.slice(0, -1);
    const side = device && isSupply(device) ? -1 : 1;
    const x = side < 0 ? plan.supply(a) : plan.device(a);
    const { y } = plan.buses[a];
    const far = y + side * ((side < 0 ? STAND : HANG) + (within.length ? lengthOf(within) - GAP : 0));
    let to = { x, y: far };
    if (device) {
        const port = portOf(lastOf(edges), device);
        takeForm(drawing.graph, device, true);
        const { first, turn } = standing(device, port, [0, side]);
        drawing.put(device, x - first.x, far - first.y, turn);
        if (!turn) drawing.nameAt(device, side);
        to = { cell: device, port };
    }
    drawing.lay([{ x, y }, { x, y: far }], { cells: within, edges }, { cell: bars[a], x }, to);
}

/** Shows what is in the model now, in the middle of an update. */
function showNow({ view }) {
    view.states.visit((_, state) => { state.invalid = state.invalidStyle = true; });
    view.validate();
}

/** The plan in the diagram: its places on the grid, the first busbars where they are now. */
function inDiagram(plan, old) {
    const dx = snap(Math.min(...old.map((b) => b.x)) - Math.min(...plan.buses.map((b) => b.x)));
    const dy = snap(Math.min(...old.map((b) => b.y + b.h / 2)));
    const x = (v) => (v == null ? null : snap(v + dx));
    const buses = plan.buses.map((b) => {
        const from = Math.floor((b.x + dx) / 10) * 10;
        return { x: from, y: b.y + dy, w: Math.ceil((b.x + b.w + dx) / 10) * 10 - from };
    });
    /** A coupler that begins at the end of a busbar still does so on the grid. */
    const atEnd = (b, v) => {
        const [raw, bar] = [plan.buses[b], buses[b]];
        return Math.abs(v - raw.x) < 1 ? bar.x : Math.abs(v - raw.x - raw.w) < 1 ? bar.x + bar.w : snap(v + dx, 5);
    };
    return {
        buses,
        middle: (b) => x(plan.middle(b)),
        connect: (a, b) => x(plan.connect(a, b)),
        device: (b) => x(plan.device(b)),
        supply: (b) => x(plan.supply(b)),
        loop: (a, b, length) => plan.loop(a, b, length).map(([px, py], i, way) => ({
            x: i === 0 ? atEnd(a, px) : i === way.length - 1 ? atEnd(b, px) : snap(px + dx, 5),
            y: py + dy
        }))
    };
}

/** @returns {{ done: boolean, text: string, isLarge?: boolean }} what to tell: that it was done, or why not */
export function arrangeNetwork(graph) {
    const { model } = graph;
    const net = readNetwork(model);
    const no = (text) => ({ done: false, text: `${text} Nothing was moved.` });
    if (net.problem) return no(net.problem);
    const { bars, links, hanging, threes } = net;
    if (bars.length < 2) return no('There are not enough busbars to arrange.');
    if (bars.length > MOST) return { ...no(`With more than ${MOST} busbars such a diagram cannot be read.`), isLarge: true };
    const chains = [...links, ...hanging, ...threes.flatMap(({ ends }) => ends)];
    const parts = [...new Set([...bars, ...chains.flatMap(({ cells, edges }) => [...cells, ...edges]), ...threes.map(({ cell }) => cell)])];
    if (parts.some((cell) => graph.isCellLocked(cell))) return no('Some elements are locked.');
    const pairs = new Set([...links.filter(isClosed).map(({ a, b }) => `${Math.min(a, b)} ${Math.max(a, b)}`)]);
    const loopCount = pairs.size + 2 * threes.length - bars.length + 1;
    if (loopCount > Math.min(LOOPS, Math.max(8, 0.6 * bars.length))) return no(`This network has ${loopCount} loops, too many for a diagram with the supply on top.`);
    const raw = planOf(graph, net);
    if (!raw) return no('This network cannot be arranged.');

    const plan = inDiagram(raw, bars.map((bar) => boxOf(model, bar)));
    const [moveNotes, moveArrows, moveGroups] = [rememberNotes(graph, parts, groupsAround(model, parts).keys()), rememberArrows(graph), rememberGroups(graph, parts)];
    const drawing = new Drawing(graph);
    model.beginUpdate();
    try {
        plan.buses.forEach((bus, i) => drawing.putBar(bars[i], bus));
        const taps = links.map((link) => (link.feeds ? plan.connect(link.a, link.b) : null));
        const loops = links.filter((_, i) => taps[i] === null).map((link) => ({ link, way: plan.loop(link.a, link.b, link.cells.length ? lengthOf(link.cells) : 0) }));
        loops.forEach(({ way }) => way.slice(1).forEach((q, i) => drawing.drawn.push([way[i], q])));
        links.forEach((link, i) => {
            const x = taps[i];
            if (x === null) return;
            const down = plan.buses[link.a].y <= plan.buses[link.b].y;
            const [a, b] = down ? [link.a, link.b] : [link.b, link.a];
            const chain = down ? link : { cells: link.cells.slice().reverse(), edges: link.edges.slice().reverse() };
            drawing.lay([{ x, y: plan.buses[a].y }, { x, y: plan.buses[b].y }], chain, { cell: bars[a], x }, { cell: bars[b], x });
        });
        threes.forEach((three) => drawThree(drawing, plan, bars, three));
        hanging.forEach((chain) => drawHanging(drawing, plan, bars, chain));
        loops.forEach(({ link, way }) => {
            drawing.lay(way, link, { cell: bars[link.a], x: way[0].x }, { cell: bars[link.b], x: lastOf(way).x });
        });
        bars.forEach((bar) => drawing.nameBar(bar));
        moveGroups();
        showNow(graph);
        if (window.repositionAllResultBoxes) window.repositionAllResultBoxes(graph);
        showNow(graph);
        moveArrows();
        moveNotes();
    } finally {
        model.endUpdate();
    }
    return { done: true, text: 'Arranged as a single-line diagram. Undo (Ctrl+Z) brings the old one back.' };
}
