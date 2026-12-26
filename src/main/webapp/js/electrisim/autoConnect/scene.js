/**
 * The diagram as the rules see it: busbars with their wires, what takes room, which terminals and ends of lines are open,
 * the course of the lines. In diagram units.
 */
import { edgeKind, isElectricalEdgeKind } from '../utils/connectionRules.js?v=1e1bc3e602';
import { isNameplate } from '../utils/nameplates.js?v=3003cc5fc9';
import {
    attribute, boxOf, facesOf, isBar, kindOf, levelBar, openTerminals, otherEnd, pinOf, styleOf, terminalsIn, turnOf, typeOf, wiresOf
} from '../utils/networkCells.js?v=26063fe5fe';
import { lineOf, seenBox, terminalAt } from './rules.js?v=181acf5847';

/** What the studies accept behind a switch, besides lines and transformers. */
const BEHIND_SWITCH = /^(?:Load|Asymmetric Load|Generator|(?:Asymmetric )?Static Generator|Wind Turbine|PVSystem|Storage|Motor|Shunt Reactor|Capacitor|SVC|Transformer|Three Winding Transformer)$/;

/** Where the name of a new element stands and how much room it takes; a bit more than its text, it gets a number. */
function newName(type, image) {
    const size = { w: (type.length + 3) * 6.4, h: 16 };
    if (/sym-(?:3w-)?transformer-v/.test(image)) return { at: [0, 0.5], side: [-1, 0], ...size };
    if (/^(?:External Grid|PVSystem|Switch)$/.test(type)) return { at: [0.5, 0], side: [0, -1], ...size };
    return { at: [0.5, 1], side: [0, 1], ...size };
}

/** Where the name of an element stands in the diagram and how much room it takes. */
function shownName(graph, cell) {
    const plate = (cell.children || []).find(isNameplate);
    const state = plate && graph.view.getState(plate);
    const text = state && state.text && state.text.boundingBox;
    if (!text) return newName(typeOf(cell), styleOf(cell, 'image'));
    const side = styleOf(plate, 'align') === 'right' ? [-1, 0] : styleOf(plate, 'verticalAlign') === 'top' ? [0, 1] : [0, -1];
    return { at: [plate.geometry.x, plate.geometry.y], side, w: text.width / graph.view.scale, h: text.height / graph.view.scale };
}

/** An element as the rules see it. */
export const described = (graph, cell, box, isNew) => ({
    box,
    turn: turnOf(cell),
    terminals: terminalsIn(cell),
    windings: /Transformer/.test(typeOf(cell)),
    name: isNew ? newName(typeOf(cell), styleOf(cell, 'image')) : shownName(graph, cell)
});

/** The corners of an edge as it is drawn, without points on a straight piece. */
export function courseOf(view, edge) {
    const state = view.getState(edge);
    const points = ((state && state.absolutePoints) || []).filter(Boolean)
        .map((p) => ({ x: p.x / view.scale - view.translate.x, y: p.y / view.scale - view.translate.y }));
    const same = (a, b, c, key) => Math.abs(a[key] - b[key]) < 0.5 && Math.abs(b[key] - c[key]) < 0.5;
    for (let i = 1; i < points.length - 1;) {
        if (same(points[i - 1], points[i], points[i + 1], 'x') || same(points[i - 1], points[i], points[i + 1], 'y')) points.splice(i, 1);
        else i++;
    }
    return points;
}

/** The wires between a busbar and elements: the side on which they are and their length. */
function tapsOf(model, cell, bar) {
    return wiresOf(model, cell).flatMap((edge) => {
        const far = otherEnd(edge, cell);
        const pin = pinOf(edge, far === edge.source);
        if (!far || !pin || isBar(far) || !far.geometry || far.geometry.relative) return [];
        const d = terminalAt(boxOf(model, far), pin, turnOf(far)).y - lineOf(bar);
        return [{ side: Math.sign(d) || 1, d: Math.abs(d) }];
    });
}

/**
 * @param {mxGraph} graph
 * @param {Set} without cells that are left out, with their wires
 * @returns bars and ports (open terminals of switches): what elements can be connected to;
 *          others, solid: what takes room; open: open terminals and ends of lines;
 *          lines: with their course; wires: the first straight piece of what is connected to a busbar
 */
export function survey(graph, without = new Set()) {
    const { model, view } = graph;
    const { scale, translate } = view;
    const found = { bars: [], ports: [], others: [], solid: [], open: [], lines: [], wires: [] };
    const shown = (r) => ({ x: r.x / scale - translate.x, y: r.y / scale - translate.y, w: r.width / scale, h: r.height / scale });
    const out = (cell) => !!cell && without.has(cell);
    for (const cell of Object.values(model.cells)) {
        const state = view.getState(cell);
        if (!state || out(cell) || out(cell.parent) || out(cell.source) || out(cell.target)) continue;
        if (state.text && state.text.boundingBox && state.text.boundingBox.width > 0) found.others.push(shown(state.text.boundingBox));
        if (cell.edge) lookAtEdge(model, cell, courseOf(view, cell), found);
        else lookAtVertex(graph, cell, found);
    }
    return found;
}

function lookAtVertex(graph, cell, found) {
    const { model } = graph;
    const kind = kindOf(cell);
    if (!kind || kind === 'other' || !cell.geometry || cell.geometry.relative) return;
    const bar = levelBar(model, cell);
    const box = bar || seenBox(boxOf(model, cell), turnOf(cell));
    found.solid.push(box);
    found.others.push(box);
    if (bar) {
        found.bars.push({ ...bar, id: cell.id, cell, kv: Number(attribute(cell, 'vn_kv')), fixed: graph.isCellLocked(cell), taps: tapsOf(model, cell, bar) });
        return;
    }
    const terminals = terminalsIn(cell);
    const faces = terminals && facesOf(model, cell, terminals);
    for (const terminal of openTerminals(model, cell, terminals)) {
        if (!faces[terminal]) continue;
        const at = terminalAt(boxOf(model, cell), terminals[terminal], turnOf(cell));
        found.open.push({ id: cell.id, cell, terminal, ...at, faces: faces[terminal], loose: terminals.length > 2 && terminal > 0 });
        if (kind === 'switch') found.ports.push({ id: `${cell.id}/${terminal}`, cell, terminal, ...at, w: 0, h: 0, fixed: true, faces: faces[terminal] });
    }
}

function lookAtEdge(model, cell, points, found) {
    // Only what runs up and down is in the way of what hangs from a bar.
    for (let i = 1; i < points.length; i++) {
        const [p, q] = [points[i - 1], points[i]];
        if (Math.abs(p.x - q.x) < 1 && Math.abs(p.y - q.y) > 1) found.others.push({ x: p.x, y: Math.min(p.y, q.y), w: 0, h: Math.abs(p.y - q.y) });
    }
    const kind = edgeKind(typeOf(cell), kindOf(cell.source), kindOf(cell.target));
    if (!isElectricalEdgeKind(kind) || points.length < 2) return;
    if (kind === 'line') found.lines.push({ id: cell.id, cell, points });
    [cell.source, cell.target].forEach((end, terminal) => {
        const [p, q] = terminal ? [points[points.length - 1], points[points.length - 2]] : points;
        const upright = Math.abs(p.x - q.x) < 1;
        if (!end) {
            if (kind === 'line' && upright) found.open.push({ id: cell.id, cell, terminal, x: p.x, y: p.y, faces: Math.sign(p.y - q.y) });
            return;
        }
        const far = terminal ? cell.source : cell.target;
        if (!upright || !levelBar(model, end) || (kind !== 'line' && !BEHIND_SWITCH.test(typeOf(far)))) return;
        const loose = kind !== 'line' && terminalsIn(far) && terminalsIn(far).length === 1 && wiresOf(model, far).length === 1;
        found.wires.push({ id: `${cell.id}/${terminal}`, cell, terminal, bar: end, x: p.x, y: p.y, side: Math.sign(q.y - p.y), length: Math.abs(q.y - p.y), loose, far });
    });
}

/** Which busbars and terminals something can be connected to: DC elements to DC busbars, converters to both. */
export function fittingBars(type, { bars, ports }) {
    if (/VSC$/.test(type)) return bars;
    const dc = /^(?:Load|Source) DC$/.test(type);
    return bars.filter((bar) => (kindOf(bar.cell) === 'dcbus') === dc).concat(BEHIND_SWITCH.test(type) || type === 'Line' ? ports : []);
}
