/**
 * The network that is drawn in a diagram: its busbars, the links between them with everything that stands in a link, what
 * hangs from a busbar, and the transformers between three of them. For the arrangement as a single-line diagram.
 */
import { terminalsOf } from '../autoConnect/rules.js?v=181acf5847';
import { isBar, kindOf, nameOf, otherEnd, pinOf, styleOf, terminalsIn, typeOf, wiresOf } from '../utils/networkCells.js?v=2283694c7e';

const isThree = (cell) => typeOf(cell) === 'Three Winding Transformer';

/** The body of a line that has switches: its wires end in its middle. */
export const isBody = (cell) => kindOf(cell) === 'linevertex';

const wires = (cell) => wiresOf({ getEdges: ({ edges }) => edges || [] }, cell);
const apart = ([x, y], [u, v]) => Math.hypot(x - u, y - v);

/**
 * The terminals of what stands in a wire or hangs from it, as parts of its size before it is turned. The symbols of the
 * library have theirs in the file; an older symbol has them where its wires end.
 */
export function portsOf(cell) {
    if (isBody(cell)) return [[0.5, 0.5], [0.5, 0.5]];
    const usual = terminalsIn(cell) || terminalsOf(typeOf(cell), styleOf(cell, 'image'));
    if (/\/sym-[\w-]+\.svg/.test(styleOf(cell, 'image') || '')) return usual;
    const pins = wires(cell).slice(0, usual.length).map((edge) => pinOf(edge, edge.source === cell));
    const isClear = pins.length === usual.length && pins.every(Boolean) && pins.every((p, i) => pins.slice(i + 1).every((q) => apart(p, q) > 0.2));
    return isClear ? pins : usual;
}

/**
 * The port at which an edge ends: the nearest one. Where that is not clear, because a wire floats or two end at the same
 * port, in the order of the wires, as the studies take them: the first one is at the high voltage.
 */
export function portOf(edge, cell) {
    if (isBody(cell)) return 0;
    const ports = portsOf(cell);
    const own = wires(cell);
    const nearest = own.map((wire) => {
        const pin = pinOf(wire, wire.source === cell);
        const away = pin && ports.map((port) => apart(port, pin));
        return pin ? away.indexOf(Math.min(...away)) : -1;
    });
    const isClear = new Set(nearest).size === nearest.length && !nearest.includes(-1);
    return Math.min(isClear ? nearest[own.indexOf(edge)] : own.indexOf(edge), ports.length - 1);
}

/**
 * A chain goes from a busbar through the elements that stand in a wire:
 *   { a: number of the busbar, cells: what stands in it, edges: the wires and lines, one more than cells between busbars }
 * @returns {{ problem: string } | {
 *   bars: mxCell[], links: Array<chain & { b }>, hanging: Array<chain & { open: boolean }>,
 *   threes: Array<{ cell, ends: chain[] }>, loose: mxCell[] }}
 *   hanging: the last cell is the element, or the last edge ends in the open; ends: those at hv, mv and lv; loose: what
 *   is not connected to any busbar
 */
export function readNetwork(model) {
    const drawn = Object.values(model.cells).filter((cell) => cell.geometry && cell.vertex && !cell.geometry.relative);
    const bars = drawn.filter(isBar);
    const numberOf = new Map(bars.map((bar, i) => [bar, i]));
    const [seen, taken, threes] = [new Set(), new Set(), new Map()];
    const [links, hanging] = [[], []];
    let problem = '';

    const walk = (a, first) => {
        const chain = { a, cells: [], edges: [first] };
        let edge = first;
        let cell = otherEnd(first, bars[a]);
        seen.add(edge);
        while (cell && !isBar(cell)) {
            if (isThree(cell)) {
                const ends = threes.get(cell) || threes.set(cell, []).get(cell);
                const port = portOf(edge, cell);
                if (ends[port]) problem = `Two wires end at the same terminal of ${nameOf(cell)}.`;
                ends[port] = chain;
                return;
            }
            const before = edge;
            const on = wiresOf(model, cell).filter((other) => other !== before);
            if (taken.has(cell) || !kindOf(cell) || on.length > 1 || (on.length && portsOf(cell).length < 2)) {
                problem = `${nameOf(cell)} has more connections than terminals.`;
                return;
            }
            taken.add(cell);
            chain.cells.push(cell);
            if (!on.length) {
                hanging.push({ ...chain, open: false });
                return;
            }
            [edge] = on;
            seen.add(edge);
            chain.edges.push(edge);
            cell = otherEnd(edge, cell);
        }
        if (!cell) hanging.push({ ...chain, open: true });
        else if (numberOf.get(cell) === a) problem = `${nameOf(chain.cells[0] || first)} begins and ends at the same busbar.`;
        else links.push({ ...chain, b: numberOf.get(cell) });
    };
    bars.forEach((bar, a) => wiresOf(model, bar).forEach((edge) => {
        if (!problem && !seen.has(edge)) walk(a, edge);
    }));
    threes.forEach((ends, cell) => {
        if ([0, 1, 2].some((i) => !ends[i])) problem = problem || `${nameOf(cell)} is not connected on all three sides.`;
    });
    if (problem) return { problem };
    const loose = drawn.filter((cell) => /^(?:element|switch|linevertex)$/.test(kindOf(cell) || '') && !taken.has(cell) && !threes.has(cell));
    return { bars, links, hanging, threes: [...threes].map(([cell, ends]) => ({ cell, ends })), loose };
}
