/**
 * The leads of busbars: the connections without data of their own between a symbol and a busbar.
 *
 *  - They go with an element that is deleted.
 *  - They keep their place when an upright busbar gets another length; autoConnect/straightWires.js does it for level ones.
 *
 * Installed by connectionLock.js.
 */
import { shapeFromStyle, vertexKind } from './connectionRules.js?v=764d67059d';

const isBus = (cell) => /^(?:dc)?bus$/.test(vertexKind(shapeFromStyle(cell?.style), cell?.style) || '');

/**
 * A busbar was resized: its leads stay where they are. Their ends are stored as fractions of its length, so all of them
 * moved along with the end that was dragged. A lead beyond the new end moves to the end.
 * @param {{x, y, width, height}} before its geometry before
 */
export function keepLeads(graph, bus, before) {
    const now = bus.geometry;
    const along = now.width >= now.height ? { at: 'x', size: 'width', key: 'X' } : { at: 'y', size: 'height', key: 'Y' };
    if (!(now[along.size] > 0) || (before[along.size] === now[along.size] && before[along.at] === now[along.at])) return;
    for (const edge of bus.edges || []) {
        for (const end of ['exit', 'entry']) {
            if ((end === 'exit' ? edge.source : edge.target) !== bus) continue;
            const style = edge.style || '';
            const place = new RegExp(`(^|;)${end}${along.key}=([-0-9.eE]+)`).exec(style);
            if (!place) continue;
            const position = before[along.at] + Number(place[2]) * before[along.size];
            const share = Math.min(1, Math.max(0, (position - now[along.at]) / now[along.size]));
            graph.model.setStyle(edge, style.replace(place[0], `${place[1]}${end}${along.key}=${Math.round(share * 1e5) / 1e5}`));
        }
    }
}

/**
 * The connections that go with elements that are deleted: a lead has no data of its own, it only connects a symbol to a
 * busbar. Left behind, it was a loose line in the diagram and kept the terminal of the symbol from being connected
 * again. Lines and cables stay: their data may be wanted elsewhere.
 */
export function leadsOf(cells) {
    const all = new Set(cells);
    const leads = [];
    for (const cell of cells) {
        for (const edge of cell?.edges || []) {
            if (all.has(edge) || shapeFromStyle(edge.style) !== 'NotEditableLine') continue;
            all.add(edge);
            leads.push(edge);
        }
    }
    return leads;
}

export function installBusbarLeads(graph) {
    const { removeCells, cellsResized } = graph;
    graph.removeCells = function (cells, includeEdges) {
        const removed = cells || this.getDeletableCells(this.getSelectionCells());
        const leads = leadsOf(removed || []).filter((e) => this.isCellDeletable(e));
        return removeCells.call(this, leads.length ? [...removed, ...leads] : cells, includeEdges);
    };
    graph.cellsResized = function (cells) {
        const bars = (cells || []).filter((c) => isBus(c) && c.geometry && c.geometry.height > c.geometry.width).map((c) => [c, c.geometry]);
        if (!bars.length) return cellsResized.apply(this, arguments);
        this.model.beginUpdate();
        try {
            const result = cellsResized.apply(this, arguments);
            bars.forEach(([bus, before]) => keepLeads(this, bus, before));
            return result;
        } finally {
            this.model.endUpdate();
        }
    };
}
