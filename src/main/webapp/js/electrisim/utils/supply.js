/**
 * What gets a voltage in a diagram: everything that closed switches and elements in service join to an external grid, or
 * to another source that holds the voltage. A load flow leaves the rest out; the diagram draws it grey (diagramColours.js).
 * While nothing holds a voltage yet, the network is still being drawn and nothing is marked. No DOM: tested in Node.
 */
import { edgeKind, isElectricalEdgeKind, shapeFromStyle, vertexKind } from './connectionRules.js?v=1e1bc3e602';

/** Elements that lead on from one busbar to another one. */
const JOINS = /^(?:Switch|switch|Transformer|Three Winding Transformer|Transformer 1ph|Impedance|TCSC|VSC|B2B VSC|Line|Line 1ph|DC Line)$/;

const attribute = (cell, name) => String((cell.value && cell.value.getAttribute && cell.value.getAttribute(name)) || '').trim();
const isNo = (text) => /^(?:false|0|no)$/i.test(text);
const isYes = (text) => /^(?:true|1|yes)$/i.test(text);
const typeOf = (cell) => shapeFromStyle(cell.style);

export const isInService = (cell) => !isNo(attribute(cell, 'in_service'));
export const isOpenSwitch = (cell) => /^switch$/i.test(typeOf(cell)) && isNo(attribute(cell, 'closed'));

/** Whether a busbar, element or line is out of service. */
export function isOutOfService(cell) {
    if (!cell || !cell.value || isInService(cell)) return false;
    const type = typeOf(cell);
    return cell.edge ? /^(?:DC )?Line(?: 1ph)?$/.test(type) : !/^(?:other|control)$/.test(vertexKind(type, cell.style));
}

/** Whether an element holds the voltage of its network: a grid, a source, a generator that is the slack. */
export function holdsVoltage(cell) {
    const type = typeOf(cell);
    return /^(?:External Grid|Source 1ph|Source DC)$/.test(type) || (type === 'Generator' && isYes(attribute(cell, 'slack')));
}

/** The element an edge ends at: the cell itself or, for ports and parts of a group, what they belong to. */
function elementAt(cell) {
    for (let c = cell; c && !c.edge; c = c.parent) {
        const kind = vertexKind(typeOf(c), c.style);
        if (kind !== 'other') return kind === 'control' ? null : c;
    }
    return null;
}

/** The network as a graph: what is there, and for each element its edges with what is at their far ends. */
function networkOf(model) {
    const [elements, lines, connections] = [[], [], []];
    const at = new Map(); // element -> [{ edge, isLine, far }]
    for (const cell of Object.values(model.cells || {})) {
        if (cell.vertex) {
            if (elementAt(cell) === cell) elements.push(cell);
            continue;
        }
        if (!cell.edge) continue;
        const ends = [elementAt(cell.source), elementAt(cell.target)];
        const kind = edgeKind(typeOf(cell), ...ends.map((end) => (end ? vertexKind(typeOf(end), end.style) : null)));
        if (!isElectricalEdgeKind(kind)) continue;
        const isLine = kind !== 'connector';
        (isLine ? lines : connections).push({ cell, ends });
        ends.forEach((end, i) => {
            if (!end) return;
            if (!at.has(end)) at.set(end, []);
            at.get(end).push({ edge: cell, isLine, far: ends[1 - i] });
        });
    }
    return { elements, lines, connections, at };
}

const isBar = (cell) => /bus$/.test(vertexKind(typeOf(cell), cell.style));
/** Whether a voltage goes on from an element to its other wires. */
const leadsOn = (cell) => isBar(cell) || (JOINS.test(typeOf(cell)) && !isOpenSwitch(cell));

/**
 * @param model the graph model, or { cells }
 * @returns {Set<cell>} busbars, elements, lines and connections without a voltage; empty when nothing holds one
 */
export function unsuppliedOf(model) {
    const { elements, lines, connections, at } = networkOf(model);
    const sources = elements.filter((cell) => holdsVoltage(cell) && isInService(cell));
    if (!sources.length) return new Set();

    const live = new Set(sources);
    const touched = new Set(); // connections at something that has a voltage
    const from = [...sources];
    while (from.length) {
        for (const { edge, isLine, far } of at.get(from.pop()) || []) {
            if (isLine && !isInService(edge)) continue;
            (isLine ? live : touched).add(edge);
            if (!far || live.has(far) || !isInService(far)) continue;
            live.add(far);
            if (leadsOn(far)) from.push(far);
        }
    }
    // The wire to an element without a voltage has none either.
    connections.forEach(({ cell, ends }) => {
        if (touched.has(cell) && ends.every((end) => !end || live.has(end))) live.add(cell);
    });
    return new Set([...elements, ...lines.map(({ cell }) => cell), ...connections.map(({ cell }) => cell)].filter((cell) => !live.has(cell)));
}

/**
 * Why something has no voltage: the open switches, and the lines, transformers and busbars out of service that are
 * around it. Empty when there is no way to a source at all.
 */
export function cutOffBy(model, cell) {
    const { at, lines } = networkOf(model);
    const reasons = new Set();
    const line = cell.edge && lines.find((l) => l.cell === cell);
    const from = line ? line.ends.filter(Boolean) : [cell];
    const seen = new Set([cell, ...from]);
    const reach = (next) => {
        if (!next || seen.has(next)) return;
        seen.add(next);
        if (isOpenSwitch(next) || (!isInService(next) && (isBar(next) || JOINS.test(typeOf(next))))) reasons.add(next);
        else if (leadsOn(next)) from.push(next);
    };
    if (line) from.splice(0).forEach((end) => { seen.delete(end); reach(end); });
    while (from.length) {
        for (const { edge, isLine, far } of at.get(from.pop()) || []) {
            if (isLine && !isInService(edge)) reasons.add(edge);
            else reach(far);
        }
    }
    return [...reasons];
}
