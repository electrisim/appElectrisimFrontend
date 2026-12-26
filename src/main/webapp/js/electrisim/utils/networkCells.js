/**
 * Cells of the diagram as parts of the network: what they are, where they are, which wires they have. Used by
 * autoConnect/, voltageFill.js and the element panel.
 */
import { facing, terminalsOf } from '../autoConnect/rules.js?v=181acf5847';
import { edgeKind, isElectricalEdgeKind, shapeFromStyle, vertexKind } from './connectionRules.js?v=1e1bc3e602';

export const styleOf = (cell, key) => (new RegExp(`(?:^|;)${key}=([^;]*)`).exec((cell && cell.style) || '') || [])[1];
export const typeOf = (cell) => shapeFromStyle(cell && cell.style);
export const kindOf = (cell) => (cell && cell.vertex ? vertexKind(typeOf(cell), cell.style) : null);
export const turnOf = (cell) => (((Number(styleOf(cell, 'rotation')) || 0) % 360) + 360) % 360;
export const isBar = (cell) => /^(?:dc)?bus$/.test(kindOf(cell) || '');

export const attribute = (cell, name) => (cell && cell.value && cell.value.getAttribute ? cell.value.getAttribute(name) : null);

/** Changes data of an element, as a step that can be undone. */
export function setData(model, cell, data) {
    const value = cell.value.cloneNode(true);
    for (const [name, text] of Object.entries(data)) value.setAttribute(name, String(text));
    model.setValue(cell, value);
}

/** What an element is called: its name, else its type. */
export function nameOf(cell) {
    const name = (attribute(cell, 'name') || '').trim();
    return name && name !== '-' ? name : typeOf(cell);
}

/** Where the geometry of a cell counts from: cells in groups are offset by these. */
export function originOf(model, cell) {
    const at = { x: 0, y: 0 };
    for (let p = model.getParent(cell); p && p.geometry && !p.geometry.relative; p = model.getParent(p)) {
        at.x += p.geometry.x;
        at.y += p.geometry.y;
    }
    return at;
}

/** The unturned box of a vertex in the diagram. */
export function boxOf(model, cell) {
    const { x, y } = originOf(model, cell);
    const g = cell.geometry;
    return { x: g.x + x, y: g.y + y, w: g.width, h: g.height };
}

/** The box of a level busbar; null for everything else. */
export function levelBar(model, cell) {
    if (!isBar(cell) || !cell.geometry || cell.geometry.relative || turnOf(cell)) return null;
    const box = boxOf(model, cell);
    return box.w > 2 * box.h ? box : null;
}

/** The terminals of an element or switch, mirrored as it is; null when it is turned by other means than a rotation. */
export function terminalsIn(cell) {
    if (!/^(?:element|switch)$/.test(kindOf(cell) || '') || /^(?:north|south|west)$/.test(styleOf(cell, 'direction') || '')) return null;
    const [h, v] = [styleOf(cell, 'flipH') === '1', styleOf(cell, 'flipV') === '1'];
    return terminalsOf(typeOf(cell), styleOf(cell, 'image')).map(([x, y]) => [h ? 1 - x : x, v ? 1 - y : y]);
}

/** The lines and connections at a cell. */
export const wiresOf = (model, cell) => model.getEdges(cell).filter((edge) => isElectricalEdgeKind(edgeKind(typeOf(edge), kindOf(edge.source), kindOf(edge.target))));

export const otherEnd = (edge, cell) => (edge.source === cell ? edge.target : edge.source);

/** The point of a cell at which an edge ends, as parts of its sides; null when the end floats. */
export function pinOf(edge, isSource) {
    const end = isSource ? 'exit' : 'entry';
    const [x, y] = [parseFloat(styleOf(edge, `${end}X`)), parseFloat(styleOf(edge, `${end}Y`))];
    return Number.isFinite(x) && Number.isFinite(y) ? [x, y] : null;
}

/** The terminal, as its index, at which an edge ends; the first one when the end floats. */
export function terminalOf(edge, cell, terminals = terminalsIn(cell)) {
    const pin = pinOf(edge, edge.source === cell);
    const away = terminals.map(([x, y]) => (pin ? Math.hypot(x - pin[0], y - pin[1]) : 0));
    return away.indexOf(Math.min(...away));
}

/** The terminals of an element that no wire has reached yet, as indexes. */
export function openTerminals(model, cell, terminals = terminalsIn(cell)) {
    const open = (terminals || []).map((_, i) => i);
    for (const edge of open.length ? wiresOf(model, cell) : []) {
        const at = open.indexOf(terminalOf(edge, cell, terminals));
        open.splice(at < 0 ? 0 : at, 1);
    }
    return open;
}

/** Whether the terminals of an element look up or down, for each -1, 1 or 0. */
export const facesOf = (model, cell, terminals = terminalsIn(cell)) => terminals.map((t) => facing(boxOf(model, cell), t, turnOf(cell)));
