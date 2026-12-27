/**
 * Where elements go at busbars. An element that is dropped near a busbar hangs from it, or stands on it, with a straight
 * wire and in one row with its neighbours; a transformer or a line goes between two bars; a bar goes to open terminals or
 * into a line; a switch goes into a wire.
 *
 * All places are in diagram units, y goes down. Only level busbars take part, upright ones are wired by hand.
 * No DOM, no mxGraph: tested in Node.
 */

export const WIRE = 50; // length of a new wire
const REACH = 110; // a busbar so far from a terminal is still meant
const BAR_REACH = 170; // and a terminal so far from a new busbar: there is no other for it
const LINE_REACH = 400; // a line goes to the next busbar, however far
export const LINE = 120; // length of a line that ends in the open
export const LEAST = 24; // the shortest wire
const BESIDE = 60; // so far beyond the end of a bar it is still meant: the bar grows
const END = 14; // from the end of a bar to its outermost tap
const GAP = 10; // free between neighbours
const ROW = 45; // elements whose wires differ by less stand in one row
const STEP = 10; // the grid
const FAR = 160; // further from where it was dropped it is not put, not even to find room
const GROW = 30; // rather than making a bar longer an element moves so far

/**
 * The terminals of a symbol as parts of its unturned cell, highest voltage first. They are the places at which wires are
 * drawn by hand (Graph.getAllConnectionConstraints in app.min.js).
 */
export function terminalsOf(type, image = '') {
    const upright = /sym-(?:3w-)?transformer-v/.test(image);
    switch (type) {
        case 'External Grid':
        case 'Source 1ph':
            return [[0.5, 1]];
        case 'Motor':
            return [[0.5, 12 / 64]];
        case 'PVSystem':
            return [[0.5, 88 / 112]];
        case 'Load':
        case 'Asymmetric Load':
        case 'Load 1ph':
        case 'Load DC':
            return [[0.5, 2 / 64]];
        case 'Source DC':
            return [[0.5, 0.05]];
        case 'Storage':
            return [/sym-(?:storage-v|pcs)/.test(image) ? [0.5, 0] : [0, 0.5]];
        case 'Transformer':
        case 'Transformer 1ph':
            return upright ? [[0.5, 4 / 90], [0.5, 86 / 90]] : [[4 / 90, 30 / 58], [86 / 90, 30 / 58]];
        case 'Three Winding Transformer':
            return upright ? [[0.5, 0], [0.375, 1], [0.625, 1]] : [[3 / 90, 37 / 95], [87 / 90, 37 / 95], [0.5, 87 / 95]];
        case 'Switch':
            return [[0, 22 / 40], [1, 22 / 40]];
        case 'TCSC':
            return [[0, 28 / 48], [1, 28 / 48]];
        case 'DC Line':
            return [[2 / 70, 0.5], [68 / 70, 0.5]];
        case 'Impedance':
        case 'VSC':
        case 'B2B VSC':
            return [[0, 0.5], [1, 0.5]];
        default: // generators, compensation, wards
            return [[0.5, /-down\.svg/.test(image) ? 1 : 0]];
    }
}

const turned = (x, y, turn) => {
    const [sin, cos] = [Math.sin(turn * Math.PI / 180), Math.cos(turn * Math.PI / 180)];
    return [x * cos - y * sin, x * sin + y * cos];
};

/** The place of a point of a cell, given as parts of its sides, when the cell is turned around its middle. */
export function terminalAt({ x, y, w, h }, [fx, fy], turn = 0) {
    const [dx, dy] = turned((fx - 0.5) * w, (fy - 0.5) * h, turn);
    return { x: x + w / 2 + dx, y: y + h / 2 + dy };
}

/** The box in which a turned cell appears. */
export function seenBox({ x, y, w, h }, turn = 0) {
    const [sin, cos] = turned(1, 0, turn).reverse().map(Math.abs);
    const [sw, sh] = [w * cos + h * sin, w * sin + h * cos];
    return { x: x + (w - sw) / 2, y: y + (h - sh) / 2, w: sw, h: sh };
}

/** Which way a terminal looks from the middle of its symbol: 1 down, -1 up, 0 to the side. */
export function facing(box, [fx, fy], turn = 0) {
    const [dx, dy] = turned((fx - 0.5) * box.w, (fy - 0.5) * box.h, turn);
    return Math.abs(dy) > Math.abs(dx) ? Math.sign(dy) : 0;
}

/** The place on a level bar at x as a part of its length; null beyond its ends. */
export function tapAt(bar, x) {
    const f = (x - bar.x) / bar.w;
    return f >= -1e-6 && f <= 1 + 1e-6 ? Math.min(1, Math.max(0, Number(f.toFixed(5)))) : null;
}

/** The height of a level bar in the diagram. */
export const lineOf = (bar) => bar.y + bar.h / 2;

/** Whether something can be on a side of a bar (1: below it); a terminal takes only what it looks at. */
const takes = (bar, side) => !bar.faces || bar.faces === side;

const besideOf = (bar, x) => Math.max(bar.x - x, x - bar.x - bar.w, 0);
const overlaps = (a, b) => a.x < b.x + b.w + GAP && b.x < a.x + a.w + GAP && a.y < b.y + b.h && b.y < a.y + a.h;

/** The length of a new wire that would be d long: at least the shortest one, and like that of its neighbours. */
function wireLength(bar, side, d) {
    const meant = d < LEAST ? WIRE : d;
    const [row] = (bar.taps || []).filter((t) => t.side === side && t.d >= LEAST).sort((a, b) => Math.abs(a.d - meant) - Math.abs(b.d - meant));
    if (row && (d < LEAST || Math.abs(row.d - d) <= ROW)) return row.d;
    return meant;
}

/**
 * A place along the bars for an element whose terminal would be at x: free of neighbours and as near as possible.
 * room(x) gives the boxes it takes there. A single bar grows when there is no place on it, or a nearer one beyond its end,
 * unless something is in its way. Where all is taken the element stays where it was dropped. The open terminal of a switch
 * is a bar without length.
 * @returns {{ x: number, widen: { id, x: number, w: number } | null }}
 */
function alongBars(bars, x, room, all, hard) {
    const port = bars.find((b) => !b.w);
    if (port) return { x: port.x, widen: null };
    const [others, solid] = [all, hard].map((boxes) => boxes.filter((o) => !bars.some((b) => o.x === b.x && o.y === b.y && o.w === b.w)));
    const from = Math.max(...bars.map((b) => b.x)) + END;
    const to = Math.min(...bars.map((b) => b.x + b.w)) - END;
    const [bar] = bars;
    // What a bar gets longer by for a wire at x; null when it cannot.
    const grown = (px) => {
        const [l, r] = [Math.min(bar.x, px - END - STEP), Math.max(bar.x + bar.w, px + END + STEP)];
        const added = [{ x: l, y: bar.y, w: bar.x - l, h: bar.h }, { x: bar.x + bar.w, y: bar.y, w: r - bar.x - bar.w, h: bar.h }].filter((a) => a.w > 0);
        const blocked = bars.length > 1 || bar.fixed || added.some((a) => solid.some((o) => overlaps(a, o)));
        return blocked ? null : { id: bar.id, x: l, w: r - l };
    };
    let best = null;
    for (let k = 0; k * STEP <= FAR && !(best && k * STEP >= best.cost); k++) {
        for (const px of k ? [x + k * STEP, x - k * STEP] : [x]) {
            const on = px >= from - 1e-6 && px <= to + 1e-6;
            const cost = k * STEP + (on ? 0 : GROW);
            if ((best && cost >= best.cost) || room(px).some((box) => others.some((o) => overlaps(box, o)))) continue;
            const widen = on ? null : grown(px);
            if (on || widen) best = { x: px, widen, cost };
        }
    }
    return best ? { x: best.x, widen: best.widen } : { x: from > to ? (from + to) / 2 : Math.min(to, Math.max(from, x)), widen: null };
}

/** The bar nearest to a terminal in a direction (side 1: the bar is above it, -1: below it), not further than REACH. */
function barAt(bars, pin, side, slack, meant) {
    return bars
        .map((bar) => ({ bar, d: side * (pin.y - lineOf(bar)), beside: besideOf(bar, pin.x) }))
        .filter(({ bar, d, beside }) => d >= -slack && d <= REACH && (beside <= BESIDE || bar.id === meant) && takes(bar, side))
        .sort((a, b) => Math.abs(a.d) + 2 * a.beside - Math.abs(b.d) - 2 * b.beside)[0] || null;
}

/**
 * Where a dropped element goes.
 * @param {{ box: {x, y, w, h}, turn: number, terminals: number[][], windings?: boolean,
 *           name?: { at: number[], side: number[], w: number, h: number }, meant?: string }} el
 *        name: the point of the cell at which its name stands, the side to which it runs from there and its size
 *        meant: the id of the busbar to which it goes when that is known, however far it is
 * @param {Array<{ id, x, y, w, h, kv?: number, fixed?: boolean, faces?: 1 | -1, taps?: Array<{ side, d }> }>} bars level
 *        busbars it may be connected to. taps: the wires that hang from them (side 1) or stand on them (side -1) and their
 *        length. faces: of the terminal of a switch, a bar without length: 1 when it looks down
 * @param {Array<{x, y, w, h}>} others symbols, names and wires that are there already
 * @param {Array<{x, y, w, h}>} solid  what a growing bar must not run into: other bars and symbols
 * @returns {null | { x, y, turn, wires: Array<{ terminal: number, bar, x: number }>, widen: null | { id, x, w } }}
 */
export function planElement(el, bars, others = [], solid = []) {
    return el.terminals.length === 1 ? planOne(el, bars, others, solid) : planBranch(el, bars, others, solid);
}

/** The cell with one of its terminals at a place. */
function cellWith(el, turn, terminal, pin) {
    const o = terminalAt({ ...el.box, x: 0, y: 0 }, el.terminals[terminal], turn);
    return { x: pin.x - o.x, y: pin.y - o.y };
}

/** The name of an element stays level and still runs away from it when it is turned. */
function nameBox({ box, name }, at, turn) {
    const p = terminalAt({ ...box, ...at }, name.at, turn);
    const [dx, dy] = turned(...name.side, turn);
    const place = (d, size) => (d > 0.3 ? 0 : d < -0.3 ? -size : -size / 2);
    return { x: p.x + place(dx, name.w), y: p.y + place(dy, name.h), w: name.w, h: name.h };
}

/** The room an element takes: its symbol, its name and the wires from its terminals to the bars. */
function roomOf(el, turn, at, wires) {
    const boxes = [seenBox({ ...el.box, ...at }, turn)];
    if (el.name) boxes.push(nameBox(el, at, turn));
    for (const [terminal, bar] of wires) {
        const pin = terminalAt({ ...el.box, ...at }, el.terminals[terminal], turn);
        const line = lineOf(bar);
        boxes.push({ x: pin.x, y: Math.min(pin.y, line), w: 0, h: Math.abs(pin.y - line) });
    }
    return boxes;
}

function planOne(el, bars, others, solid) {
    const box = seenBox(el.box, el.turn);
    const pin = terminalAt(el.box, el.terminals[0], el.turn);
    const natural = -facing(el.box, el.terminals[0], el.turn); // 1: it hangs from a bar, -1: it stands on one
    if (!natural) return null;
    const [best] = bars.map((bar) => {
        const [below, above] = [box.y - lineOf(bar), lineOf(bar) - box.y - box.h];
        return { bar, away: Math.max(below, above, 0), beside: besideOf(bar, pin.x), side: below >= 0 ? 1 : above >= 0 ? -1 : natural };
    }).filter(({ bar, away, beside, side }) => (el.meant ? bar.id === el.meant : away <= REACH && beside <= BESIDE) && takes(bar, side)).sort((a, b) => a.away + 2 * a.beside - b.away - 2 * b.beside);
    if (!best) return null;
    const { bar, side } = best;
    const turn = side === natural ? el.turn : (el.turn + 180) % 360;
    const d = wireLength(bar, side, side * (terminalAt(el.box, el.terminals[0], turn).y - lineOf(bar)));
    const cell = (x) => cellWith(el, turn, 0, { x, y: lineOf(bar) + side * d });
    const { x, widen } = alongBars([bar], pin.x, (px) => roomOf(el, turn, cell(px), [[0, bar]]), others, solid);
    return { ...cell(x), turn, wires: [{ terminal: 0, bar: bar.id, x }], widen };
}

/** Whether two bars can have the same voltage, as far as it is known. */
const sameLevel = (a, b) => !(a.kv > 0 && b.kv > 0) || Math.abs(a.kv - b.kv) <= 0.05 * Math.max(a.kv, b.kv);

/** Whether a straight wire can go from one bar to another. */
function share(a, b) {
    const common = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
    return a.w && b.w ? common >= 2 * END : common >= 0;
}

function planBranch(el, bars, others, solid) {
    let { turn } = el;
    let pins = el.terminals.map((t) => terminalAt(el.box, t, turn));
    if (Math.abs(pins[0].y - pins[1].y) < 1) {
        const lying = planBetween(el, bars, pins);
        if (lying) return lying;
        if (el.terminals.length > 2) return null;
        // A switch or an impedance at a bar stands in the feeder.
        const middle = { x: el.box.x + el.box.w / 2, y: el.box.y + el.box.h / 2 };
        if (!bars.some((bar) => (besideOf(bar, middle.x) === 0 || bar.id === el.meant) && Math.abs(middle.y - lineOf(bar)) <= REACH / 2 + el.box.w / 2)) return null;
        turn = (turn + 90) % 360;
        pins = el.terminals.map((t) => terminalAt(el.box, t, turn));
    }
    const top = pins[0].y < pins[1].y ? 0 : 1;
    const bottom = 1 - top;
    const long = pins[bottom].y - pins[top].y;
    let upper = barAt(bars, pins[top], 1, long / 2, el.meant);
    let lower = barAt(bars, pins[bottom], -1, long / 2, el.meant);
    const nearer = () => (Math.abs(upper.d) <= Math.abs(lower.d) ? [upper, null] : [null, lower]);
    if (upper && lower && upper.bar === lower.bar) [upper, lower] = nearer();
    const room = upper && lower ? lineOf(lower.bar) - lineOf(upper.bar) - long : 0;
    if (upper && lower && (room < 2 * LEAST || !share(upper.bar, lower.bar))) [upper, lower] = nearer();
    if (!upper && !lower) return null;
    // The high voltage side goes to the bar with the higher voltage.
    if (upper && lower && el.terminals.length === 2 && el.windings && upper.bar.kv > 0 && lower.bar.kv > 0 && (upper.bar.kv < lower.bar.kv) === (top === 0)) {
        turn = (turn + 180) % 360;
    }
    const heights = el.terminals.map((t) => terminalAt(el.box, t, turn).y);
    const up = heights.indexOf(Math.min(...heights));
    // Of two lower windings the first one: the next bar gets the other.
    const down = heights.findIndex((_, i) => i !== up);
    let y;
    if (upper && lower) y = lineOf(upper.bar) + Math.min(room - LEAST, Math.max(LEAST, upper.d));
    else if (upper) y = lineOf(upper.bar) + wireLength(upper.bar, 1, upper.d);
    else y = lineOf(lower.bar) - wireLength(lower.bar, -1, lower.d) - long;
    const cell = (x) => cellWith(el, turn, up, { x, y });
    const wired = [upper && [up, upper.bar], lower && [down, lower.bar]].filter(Boolean);
    const { x, widen } = alongBars(wired.map(([, bar]) => bar), pins[top].x, (px) => roomOf(el, turn, cell(px), wired), others, solid);
    const at = cell(x);
    return {
        ...at, turn, widen,
        wires: wired.map(([terminal, bar]) => ({ terminal, bar: bar.id, x: terminalAt({ ...el.box, ...at }, el.terminals[terminal], turn).x }))
            .sort((a, b) => a.terminal - b.terminal)
    };
}

/** Between the ends of two bars of one row, or at the end of one: a coupler. */
function planBetween(el, bars, pins) {
    const [l, r] = pins[0].x < pins[1].x ? [0, 1] : [1, 0];
    const at = (bar, pin, end) => ({ bar, d: Math.abs(pin.x - end), off: Math.abs(pin.y - lineOf(bar)) });
    const near = (list) => list.filter(({ d, off }) => d <= REACH && off <= REACH / 2).sort((a, b) => a.d + a.off - b.d - b.off)[0];
    const middle = el.box.x + el.box.w / 2;
    const left = near(bars.filter((b) => b.x + b.w < middle).map((b) => at(b, pins[l], b.x + b.w)));
    const right = near(bars.filter((b) => b.x > middle).map((b) => at(b, pins[r], b.x)));
    const row = [left, right].filter(Boolean);
    if (!row.length) return null;
    const both = row.length === 2 && Math.abs(lineOf(left.bar) - lineOf(right.bar)) < 2;
    const used = both ? row : [row.sort((a, b) => a.d + a.off - b.d - b.off)[0]];
    const y = el.box.y + lineOf(used[0].bar) - pins[l].y;
    let { x } = el.box;
    const long = pins[r].x - pins[l].x;
    if (both) {
        const gap = right.bar.x - left.bar.x - left.bar.w;
        if (gap >= long) x += left.bar.x + left.bar.w + (gap - long) / 2 - pins[l].x;
    }
    return {
        x, y, turn: el.turn, widen: null,
        wires: used.map(({ bar }) => (left && bar === left.bar ? { terminal: l, bar: bar.id, x: bar.x + bar.w } : { terminal: r, bar: bar.id, x: bar.x }))
            .sort((a, b) => a.terminal - b.terminal)
    };
}

/** The first free place along a bar, from the left, and beyond its end when it is full. room(x): the boxes taken at x */
function firstFree(bar, room, others) {
    const rest = others.filter((o) => o.x !== bar.x || o.y !== bar.y || o.w !== bar.w);
    let x = bar.x + Math.min(4 * STEP, bar.w / 2);
    while (x < bar.x + bar.w + 5 * FAR && room(x).some((box) => rest.some((o) => overlaps(box, o)))) x += STEP;
    return x;
}

/** Where an element goes that is added to a bar without dragging, as the corner of its cell. */
export function firstPlace(el, bar, others) {
    const side = el.terminals.length === 1 ? -facing(el.box, el.terminals[0], el.turn) || 1 : 1;
    const heights = el.terminals.map((t) => terminalAt(el.box, t, el.turn).y);
    const terminal = heights.indexOf(Math.min(...heights));
    const y = lineOf(bar) + side * wireLength(bar, side, 0);
    const cell = (x) => cellWith(el, el.turn, terminal, { x, y });
    return cell(firstFree(bar, (x) => roomOf(el, el.turn, cell(x), [[terminal, bar]]), others));
}

/** Where a line goes down that is added to a bar without dragging, with room for its name and results. */
export const firstLine = (bar, others) => firstFree(bar, (x) => [{ x: x - 20, y: lineOf(bar), w: 40, h: LINE }], others);

/**
 * Where a dropped busbar goes: to the open terminals above and below it.
 * @param {{x, y, w, h}} bar
 * @param {Array<{ id, terminal: number, x: number, y: number, faces: 1 | -1, loose?: boolean }>} open
 *        faces 1: looks down. loose: the wire may have a bend, as those of the two lower windings of a transformer
 * @returns {null | { x, y, wires: Array<{ id, terminal, x }> }}
 */
export function planBar(bar, open) {
    const away = (o, line) => o.faces * (line - o.y);
    const meant = open.filter((o) => away(o, lineOf(bar)) >= -bar.h - LEAST / 2 && away(o, lineOf(bar)) <= BAR_REACH && besideOf(bar, o.x) <= BESIDE);
    if (!meant.length) return null;
    const far = (o) => Math.abs(away(o, lineOf(bar))) + 2 * besideOf(bar, o.x);
    const [first] = meant.sort((a, b) => far(a) - far(b));
    const line = away(first, lineOf(bar)) < LEAST ? first.y + first.faces * WIRE : lineOf(bar);
    let { x } = bar;
    if (!first.loose && first.x < x + END) x = first.x - END - STEP;
    if (!first.loose && first.x > x + bar.w - END) x = first.x - bar.w + END + STEP;
    const placed = { ...bar, x, y: line - bar.h / 2 };
    const wires = [];
    for (const o of meant) {
        const tap = o.loose ? Math.min(x + bar.w - END, Math.max(x + END, o.x)) : o.x;
        // One winding of a transformer, not both, goes to a bar.
        if (away(o, line) >= LEAST - 1e-6 && besideOf(placed, tap) === 0 && !wires.some((w) => w.id === o.id)) wires.push({ id: o.id, terminal: o.terminal, x: tap });
    }
    return { x, y: placed.y, wires };
}

/**
 * What a bar gets longer by when an element at it was moved past its end.
 * @param {Array<{x, y, w, h}>} solid what it must not run into
 * @returns {null | { x: number, w: number }} the new bar; null when it reaches already, is too far away or blocked
 */
export function reachOut(bar, x, solid) {
    if (!besideOf(bar, x) || besideOf(bar, x) > BESIDE) return null;
    const [l, r] = [Math.min(bar.x, Math.floor((x - END) / STEP) * STEP), Math.max(bar.x + bar.w, Math.ceil((x + END) / STEP) * STEP)];
    const added = x < bar.x ? { x: l, y: bar.y, w: bar.x - l, h: bar.h } : { x: bar.x + bar.w, y: bar.y, w: r - bar.x - bar.w, h: bar.h };
    return solid.some((o) => overlaps(added, o)) ? null : { x: l, w: r - l };
}

/** How much a new bar moves up or down to be in line with one beside it; 0 when none is nearly level with it. */
export function inLine(bar, bars) {
    const [near] = bars.filter((b) => b.w && (b.x + b.w <= bar.x || bar.x + bar.w <= b.x)).map((b) => lineOf(b) - lineOf(bar))
        .filter((d) => Math.abs(d) <= 1.5 * STEP).sort((a, b) => Math.abs(a) - Math.abs(b));
    return near || 0;
}

/**
 * The taps of a wire whose ends have moved, so that it is straight again.
 * @param {{ x: number, bar?: {x, y, w, h}, moved?: boolean }} a one end: its place now, and its busbar when it can slide
 * @param {{ x: number, bar?: {x, y, w, h}, moved?: boolean }} b the other end
 * @returns {null | [number, number]} the new place of both ends; null when a straight wire does not reach
 */
export function straightTaps(a, b) {
    const reaches = (end, x) => (end.bar ? tapAt(end.bar, x) !== null : Math.abs(end.x - x) < 1e-6);
    // What was moved follows what stays; of an element and a bar always the bar.
    const [first, second] = a.bar && b.bar && a.moved && !b.moved ? [b, a] : [a, b];
    for (const x of [first.x, second.x]) if (reaches(a, x) && reaches(b, x)) return [x, x];
    if (a.bar && b.bar) {
        const [from, to] = [Math.max(a.bar.x, b.bar.x), Math.min(a.bar.x + a.bar.w, b.bar.x + b.bar.w)];
        if (from <= to) {
            const x = Math.min(to, Math.max(from, first.x));
            return [x, x];
        }
    }
    return null;
}

/**
 * Where a dropped line goes: from the next busbar above to the next one below; from one of them into the open when there
 * is no other, where the next busbar takes it up.
 * @param {{x: number, y: number}} middle of the line where it was dropped
 * @returns {null | { from: { x, y, bar }, to: { x, y, bar }, widen }} from: the upper end; bar: the id, null for an open end
 */
export function planLine(middle, bars, others = [], solid = []) {
    const next = (side) => bars
        .map((bar) => ({ bar, d: side * (lineOf(bar) - middle.y), beside: besideOf(bar, middle.x) }))
        .filter(({ bar, d, beside }) => d > 0 && d <= LINE_REACH && beside <= BESIDE && takes(bar, -side))
        .sort((a, b) => a.d + a.beside - b.d - b.beside).map(({ bar }) => bar)[0];
    let [above, below] = [next(-1), next(1)];
    if (above && below && !sameLevel(above, below)) {
        // Not between two voltages: that end counts which is nearer to its busbar.
        const [up, down] = [Math.abs(lineOf(above) - middle.y + LINE / 2), Math.abs(lineOf(below) - middle.y - LINE / 2)];
        if (up <= down) below = null;
        else above = null;
    }
    if (!above && !below) return null;
    const top = above ? lineOf(above) : lineOf(below) - LINE;
    const bottom = below ? lineOf(below) : lineOf(above) + LINE;
    const used = [above, below].filter(Boolean);
    const place = (some) => alongBars(some, middle.x, (x) => [{ x, y: top, w: 0, h: bottom - top }], others, solid);
    let [from, to] = [place(used)];
    if (used.length < 2 || share(above, below)) to = from;
    else [from, to] = [above, below].map((bar) => place([{ ...bar, fixed: true }]));
    return {
        from: { x: from.x, y: top, bar: above ? above.id : null }, to: { x: to.x, y: bottom, bar: below ? below.id : null },
        widen: used.length < 2 ? from.widen : null
    };
}

/**
 * The line into which a busbar is dropped.
 * @param {Array<{ id, points: Array<{x, y}> }>} lines their course from one end to the other
 * @returns {null | { id, x: number, y: number, segment: number, share: number }} share: the part of the line before the
 *          busbar; segment: the number of the point after it
 */
export function cutLine(bar, lines) {
    const y = lineOf(bar);
    const middle = bar.x + bar.w / 2;
    let best = null;
    for (const { id, points } of lines) {
        const long = points.slice(1).map((p, i) => Math.hypot(p.x - points[i].x, p.y - points[i].y));
        const total = long.reduce((sum, l) => sum + l, 0);
        points.slice(1).forEach((q, i) => {
            const p = points[i];
            const crosses = Math.abs(p.x - q.x) < 1 && Math.min(Math.abs(y - p.y), Math.abs(q.y - y)) >= LEAST && (y - p.y) * (q.y - y) > 0;
            const off = Math.abs(p.x - middle);
            if (!crosses || off > bar.w / 2 - END || (best && best.off <= off)) return;
            const before = long.slice(0, i).reduce((sum, l) => sum + l, 0) + Math.abs(y - p.y);
            best = { id, x: p.x, y, segment: i + 1, share: before / total, off };
        });
    }
    if (best) delete best.off;
    return best;
}

/**
 * The wire into which a switch is dropped. It goes to the end of the wire at the busbar, of a line to the nearer one.
 * @param {{ box: {x, y, w, h}, terminals: number[][] }} el the switch, which lies unturned
 * @param {Array<{ id, bar, y: number, x: number, side: 1 | -1, length: number, loose: boolean }>} wires the first straight
 *        piece of each wire from a busbar at the height y: up (-1) or down (1). loose: what hangs on it can be moved away
 * @returns {null | { id, x, y, turn: number, near: number, push: number }} near: the terminal of the switch at the busbar;
 *          push: how far the element on the wire has to move away
 */
export function planSwitch(el, wires) {
    const middle = { x: el.box.x + el.box.w / 2, y: el.box.y + el.box.h / 2 };
    const [wire] = wires
        .map((w) => ({ ...w, off: Math.abs(w.x - middle.x), along: w.side * (middle.y - w.y) }))
        .filter(({ off, along, length }) => off <= el.box.w / 2 && along >= 0 && along <= length)
        .sort((a, b) => a.off + a.along - b.off - b.along);
    if (!wire) return null;
    const turn = 90;
    const pins = el.terminals.map((t) => terminalAt(el.box, t, turn));
    const long = Math.abs(pins[1].y - pins[0].y);
    const push = Math.max(0, long + 1.5 * LEAST - wire.length);
    if (push && !wire.loose) return null;
    const near = (pins[0].y < pins[1].y) === (wire.side === 1) ? 0 : 1;
    return { id: wire.id, turn, near, push: push && long + 2 * LEAST - wire.length, ...cellWith(el, turn, near, { x: wire.x, y: wire.y + wire.side * LEAST }) };
}
