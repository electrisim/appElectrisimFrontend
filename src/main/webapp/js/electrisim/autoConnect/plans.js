/**
 * What happens to an element that is put somewhere: the plan, which is also shown while it is dragged, and carrying it
 * out in the diagram. A plan is
 *   { x, y, turn, widen?, wires: [...] }     an element or busbar moves to its place and gets its wires
 *   { line: { from, to }, wires: [...] }      a line between two busbars, or from one into the open
 *   { x, y, wires: [], cut: {...} }           a busbar goes into a line and divides it
 *   { x, y, wires: [], level: true }          a busbar gets in line with one beside it
 *   { x, y, turn, wires: [], insert: {...} }  a switch goes into a wire
 * and each wire { cell, terminal, pin, to, toTerminal?, x }: from a terminal of an element (or the end of a line, 0 or 1),
 * which will be at pin, to a busbar at x or to the terminal of a switch.
 */
import { isNameplate, left, placeNameplate } from '../utils/nameplates.js?v=3003cc5fc9';
import {
    attribute, boxOf, isBar, kindOf, levelBar, nameOf, originOf, setData, terminalsIn, turnOf, typeOf
} from '../utils/networkCells.js?v=26063fe5fe';
import { spreadVoltages } from '../utils/voltageFill.js?v=69b77d3462';
import { cutLine, inLine, planBar, planElement, planLine, planSwitch, tapAt, terminalAt } from './rules.js?v=181acf5847';
import { described, fittingBars, survey } from './scene.js?v=c8094f8f6f';

const middleOf = (box) => ({ x: box.x + box.w / 2, y: box.y + box.h / 2 });

/**
 * @param cell  the element, busbar or line; of the palette while it is still dragged
 * @param box   where it is put
 * @param scene what is in the diagram without it
 * @param isNew whether it comes from the palette
 * @param meant the busbar to which it goes, when that is known
 * @returns the plan, or null when nothing is near
 */
export function planFor(graph, cell, box, scene, isNew, meant) {
    if (cell.edge) return planForLine(cell, box, scene, meant);
    if (isBar(cell)) return planForBar(cell, box, scene);
    return (kindOf(cell) === 'switch' && !meant && planForSwitch(graph, cell, box, scene, isNew)) || planForElement(graph, cell, box, scene, isNew, meant);
}

const targetOf = (bars, id) => {
    const bar = bars.find((b) => b.id === id);
    return { to: bar.cell, toTerminal: bar.terminal };
};

function planForLine(cell, box, scene, meant) {
    const bars = fittingBars('Line', scene).filter((bar) => !meant || bar.cell === meant);
    const line = planLine(middleOf(box), bars, scene.others, scene.solid);
    if (!line) return null;
    const wires = [line.from, line.to].flatMap((end, terminal) => (
        end.bar ? [{ cell, terminal, pin: end, ...targetOf(bars, end.bar), x: end.x }] : []
    ));
    return { line, wires, widen: line.widen && { ...line.widen, bar: bars.find((b) => b.id === line.widen.id) } };
}

function planForBar(cell, box, scene) {
    if (box.w <= 2 * box.h || turnOf(cell)) return null;
    const cut = kindOf(cell) === 'bus' && cutLine(box, scene.lines);
    if (cut) return { x: box.x, y: box.y, turn: 0, wires: [], cut: { ...cut, cell: scene.lines.find((l) => l.id === cut.id).cell } };
    const dc = kindOf(cell) === 'dcbus';
    const plan = planBar(box, scene.open.filter((o) => /DC$/.test(typeOf(o.cell)) === dc));
    if (!plan) {
        const dy = inLine(box, scene.bars);
        return dy ? { x: box.x, y: box.y + dy, turn: 0, wires: [], level: true } : null;
    }
    return {
        x: plan.x, y: plan.y, turn: 0,
        wires: plan.wires.map((w) => {
            const open = scene.open.find((o) => o.id === w.id && o.terminal === w.terminal);
            return { cell: open.cell, terminal: w.terminal, pin: open, to: cell, x: w.x };
        })
    };
}

function planForSwitch(graph, cell, box, scene, isNew) {
    if (turnOf(cell)) return null;
    const element = described(graph, cell, box, isNew);
    const plan = element.terminals && planSwitch(element, scene.wires);
    return plan && { x: plan.x, y: plan.y, turn: plan.turn, wires: [], insert: { ...scene.wires.find((w) => w.id === plan.id), near: plan.near, push: plan.push } };
}

function planForElement(graph, cell, box, scene, isNew, meant) {
    const element = { ...described(graph, cell, box, isNew), meant: meant && meant.id };
    if (!element.terminals) return null;
    const type = typeOf(cell);
    const bars = fittingBars(type, scene);
    let plan = planElement(element, bars, scene.others, scene.solid);
    if (plan && /VSC$/.test(type)) {
        // The first terminal of a converter is its AC side.
        const fits = (p) => p.wires.every(({ terminal, bar }) => (kindOf(targetOf(bars, bar).to) === 'dcbus') === (terminal === 1 && type === 'VSC'));
        if (!fits(plan)) plan = planElement({ ...element, turn: (plan.turn + 180) % 360 }, bars, scene.others, scene.solid);
        if (plan && !fits(plan)) return null;
    }
    if (!plan) return null;
    const at = { ...box, x: plan.x, y: plan.y };
    return {
        ...plan,
        widen: plan.widen && { ...plan.widen, bar: bars.find((b) => b.id === plan.widen.id) },
        wires: plan.wires.map((w) => ({
            cell, terminal: w.terminal, pin: terminalAt(at, element.terminals[w.terminal], plan.turn), ...targetOf(bars, w.bar), x: w.x
        }))
    };
}

/* ------------------------------------------------------------------ carrying out */

const WIRE_STYLE = 'edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=none;startArrow=none;';
const number = (v) => Number(v.toFixed(5));
const pinned = (end, [x, y]) => `${end}X=${number(x)};${end}Y=${number(y)};${end}Dx=0;${end}Dy=0;${end}Perimeter=0;`;

/** The point of a busbar at x, or of the terminal of a switch, as parts of its sides. */
const endAt = (model, { to, toTerminal, x }) => (isBar(to) ? [tapAt(boxOf(model, to), x) ?? 0.5, 0.5] : terminalsIn(to)[toTerminal]);

/** The layer or group in which a wire between two cells is drawn. */
const layerOf = (graph, a, b) => (graph.model.getParent(a) === graph.model.getParent(b) ? graph.model.getParent(b) : graph.getDefaultParent());

/** A wire as if it was drawn by hand from a terminal to a busbar; the open end of a line is connected. */
function addWire(graph, wire) {
    const { cell, terminal, to } = wire;
    const { model } = graph;
    const end = endAt(model, wire);
    if (cell.edge) {
        graph.connectCell(cell, to, terminal === 0, new mxConnectionConstraint(new mxPoint(...end), false));
        return;
    }
    const style = `${WIRE_STYLE}${pinned('exit', terminalsIn(cell)[terminal])}${pinned('entry', end)}shapeELXXX=NotEditableLine`;
    graph.insertEdge(layerOf(graph, cell, to), null, '', cell, to, style);
}

function moveBy(model, cell, dx, dy) {
    const g = cell.geometry.clone();
    g.x += dx;
    g.y += dy;
    model.setGeometry(cell, g);
}

/** The first free one of "Bus 1", "Bus 2" …; from says whether "Cable A" itself is taken by the cell it comes from. */
export function nextName(model, name, from = 1) {
    const [, base, gap, count] = /^(.*?)(\s*)(\d+)?$/.exec(name);
    const taken = new Set();
    for (const cell of Object.values(model.cells)) if (!isNameplate(cell)) taken.add((attribute(cell, 'name') || '').trim());
    let n = from;
    while (taken.has(`${base}${count ? gap : ' '}${n}`)) n++;
    return `${base}${count ? gap : ' '}${n}`;
}

/** New elements are numbered, unless their name has a number: "Bus 2" when there is a "Bus 1". */
export function numbered(model, cell) {
    const name = nameOf(cell);
    if (name && !/\d$/.test(name)) setData(model, cell, { name: nextName(model, name) });
}

/**
 * Where a point of the diagram lies along a course, from its first point on.
 * @param {Array<{x, y}>} points
 */
function along(points, p) {
    let [best, before, at] = [Infinity, 0, 0];
    points.slice(1).forEach((b, i) => {
        const a = points[i];
        const long = Math.hypot(b.x - a.x, b.y - a.y);
        const t = long ? Math.min(1, Math.max(0, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / long ** 2)) : 0;
        const away = Math.hypot(p.x - a.x - t * (b.x - a.x), p.y - a.y - t * (b.y - a.y));
        if (away < best) [best, at] = [away, before + t * long];
        before += long;
    });
    return at;
}

/** A busbar divides a line: the first part keeps its name and results, both get their share of the length. */
function divide(graph, bar, { cell: line, x, y, share, points }) {
    const { model } = graph;
    const tap = [tapAt(boxOf(model, bar), x), 0.5];
    const { target } = line;
    const g = line.geometry;
    const cutAt = along(points, { x, y });
    const [before, after] = [[], []];
    (g.points || []).forEach((p) => (along(points, p) < cutAt ? before : after).push(p));

    const data = line.value.cloneNode(true);
    data.removeAttribute('placeholderId');
    data.setAttribute('name', nextName(model, nameOf(line), 2));
    const km = Number(attribute(line, 'length_km'));
    const parts = [km * share, km * (1 - share)].map((part) => String(Number(part.toPrecision(3))));
    if (km > 0) data.setAttribute('length_km', parts[1]);
    const style = line.style.replace(/exit(?:X|Y|Dx|Dy|Perimeter)=[^;]*;?/g, '').replace(/;?$/, ';') + pinned('exit', tap);
    const rest = graph.insertEdge(layerOf(graph, bar, target || bar), null, data, bar, target, style);
    const restGeometry = rest.geometry.clone();
    restGeometry.points = after.length ? after.map((p) => p.clone()) : null;
    if (!target) restGeometry.setTerminalPoint(g.getTerminalPoint(false), false);
    model.setGeometry(rest, restGeometry);

    graph.connectCell(line, bar, false, new mxConnectionConstraint(new mxPoint(...tap), false));
    const first = line.geometry.clone();
    first.points = before.length ? before.map((p) => p.clone()) : null;
    model.setGeometry(line, first);
    if (km > 0) setData(model, line, { length_km: parts[0] });
    return rest;
}

/** A switch goes into a wire: the wire ends at it, a new one goes on to the busbar. */
function insertSwitch(graph, cell, { cell: wire, terminal, bar, x, side, near, push, far }) {
    const { model } = graph;
    if (push) moveBy(model, far, 0, side * push);
    const pin = terminalsIn(cell)[1 - near];
    graph.connectCell(wire, cell, terminal === 0, new mxConnectionConstraint(new mxPoint(...pin), false));
    addWire(graph, { cell, terminal: near, to: bar, x });
}

/** The name of a busbar stands over its left end. Where a wire runs through it, it stands left of the bar. */
function clearName(graph, bar) {
    const plate = (bar.children || []).find(isNameplate);
    const box = levelBar(graph.model, bar);
    if (!plate || !box || plate.geometry.x !== 0 || !/align=left/.test(plate.style) || plate.geometry.y > 0.5) return;
    const wide = (nameOf(bar).length + (attribute(bar, 'vn_kv') || '').length + 5) * 6.4;
    const crossed = graph.model.getEdges(bar).some((edge) => {
        const isSource = edge.source === bar;
        const far = isSource ? edge.target : edge.source;
        const f = parseFloat((new RegExp(`(?:^|;)${isSource ? 'exit' : 'entry'}X=([^;]*)`).exec(edge.style) || [])[1]);
        return far && far.geometry && !far.geometry.relative && boxOf(graph.model, far).y < box.y - 5 && f * box.w < wide;
    });
    if (crossed) placeNameplate(graph, bar, left);
}

/** Carries out a plan for a cell that is in the diagram at box. */
export function carryOut(graph, cell, box, plan) {
    const { model } = graph;
    model.beginUpdate();
    try {
        if (plan.line) {
            const g = cell.geometry.clone();
            const { x: dx, y: dy } = originOf(model, cell);
            g.setTerminalPoint(new mxPoint(plan.line.from.x - dx, plan.line.from.y - dy), true);
            g.setTerminalPoint(new mxPoint(plan.line.to.x - dx, plan.line.to.y - dy), false);
            model.setGeometry(cell, g);
        } else {
            moveBy(model, cell, plan.x - box.x, plan.y - box.y);
            if (plan.turn !== turnOf(cell)) graph.setCellStyles('rotation', plan.turn || null, [cell]);
        }
        if (plan.widen) {
            const { bar, x, w } = plan.widen;
            const g = bar.cell.geometry.clone();
            g.x += x - bar.x;
            g.width = w;
            model.setGeometry(bar.cell, g);
        }
        plan.wires.forEach((wire) => addWire(graph, wire));
        if (plan.cut) divide(graph, cell, plan.cut);
        if (plan.insert) insertSwitch(graph, cell, plan.insert);
        [cell, ...plan.wires.map((w) => w.to)].filter(isBar).forEach((bar) => clearName(graph, bar));
        spreadVoltages(model, [cell]);
    } finally {
        model.endUpdate();
    }
}

/** Connects a cell that was just put somewhere, within an update of the model. Returns what was done, or null. */
export function attach(graph, cell, isNew, meant) {
    const { model } = graph;
    const box = cell.edge ? boxOfLine(model, cell) : boxOf(model, cell);
    const scene = survey(graph, new Set([cell]));
    const plan = planFor(graph, cell, box, scene, isNew, meant);
    if (!plan || !(plan.wires.length || plan.cut || plan.insert || plan.level)) return null;
    if (plan.cut) plan.cut.points = scene.lines.find((l) => l.cell === plan.cut.cell).points;
    carryOut(graph, cell, box, plan);
    return plan;
}

function boxOfLine(model, cell) {
    const [a, b] = [cell.geometry.getTerminalPoint(true), cell.geometry.getTerminalPoint(false)];
    const o = originOf(model, cell);
    return { x: Math.min(a.x, b.x) + o.x, y: Math.min(a.y, b.y) + o.y, w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) };
}

/** "Load 1 connected to Bus 1 (20 kV)." */
export function told(cell, plan) {
    const kv = (bar) => (Number(attribute(bar, 'vn_kv')) > 0 ? ` (${Number(attribute(bar, 'vn_kv'))} kV)` : '');
    const list = (names) => [...new Set(names)].join(' and ');
    if (plan.cut) return `${nameOf(cell)}${kv(cell)} divides ${nameOf(plan.cut.cell)}.`;
    if (plan.insert) return `${nameOf(cell)} put between ${nameOf(plan.insert.bar)} and ${nameOf(typeOf(plan.insert.cell) === 'Line' ? plan.insert.cell : plan.insert.far)}.`;
    return `${list(plan.wires.map((w) => nameOf(w.cell)))} connected to ${list(plan.wires.map((w) => nameOf(w.to) + kv(w.to)))}.`;
}
