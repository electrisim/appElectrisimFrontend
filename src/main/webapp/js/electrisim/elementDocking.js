/**
 * A symbol dropped on a busbar, or with its terminal next to one, is connected to it.
 *
 * Dropping a load onto a busbar used to put it *inside* the busbar, as draw.io does with containers: the
 * busbar grew to the size of the load, and nothing was connected. Works for symbols from the palette and for
 * unconnected symbols moved with the mouse; the connection is part of the same undo step. A busbar dropped
 * next to free terminals takes them. Part of the Connection Lock (connectionLock.js), which can be switched off.
 * The geometry is in utils/connectionRules.js.
 */
import { shapeFromStyle, vertexKind, pickSnapTarget, planDocking, pinPosition, busConnectionPoint } from './utils/connectionRules.js?v=c4d8763e44';
import { ELEMENT_TYPES } from './aiAgent/elementCatalog.js?v=c8aec95e9e';

const GAP = 30;
/** Terminals of the symbols that the catalogue of the AI agent does not have. */
const MORE_TERMINALS = {
    'Load 1ph': [[0.5, 2 / 64]], 'Generator 1ph': [[0.5, 0]], 'Source 1ph': [[0.5, 1]],
    'Transformer 1ph': [[0, 0.5], [1, 0.5]], 'PVSystem': [[0.5, 0.79]]
};

const kindOf = (cell) => vertexKind(shapeFromStyle(cell?.style), cell?.style);
const isBus = (cell) => kindOf(cell) === 'bus' || kindOf(cell) === 'dcbus';
const isDc = (cell) => kindOf(cell) === 'dcbus';

/** Terminals of a symbol, as fractions of its size. */
export function terminalsOf(cell) {
    const shape = shapeFromStyle(cell?.style);
    return Object.values(ELEMENT_TYPES[shape]?.terminals || MORE_TERMINALS[shape] || {});
}

/** Position in the diagram: also of a cell in a group. */
function rectOf(graph, cell) {
    const g = cell.geometry;
    let x = g.x, y = g.y;
    for (let p = graph.model.getParent(cell); p && p.geometry && !p.geometry.relative; p = graph.model.getParent(p)) {
        x += p.geometry.x;
        y += p.geometry.y;
    }
    return { id: cell.id, x, y, width: g.width, height: g.height };
}

function turnOf(cell) {
    const get = (key) => new RegExp(`(?:^|;)${key}=([^;]*)`).exec(cell.style || '')?.[1];
    return { rotation: Number(get('rotation')) || 0, flipH: get('flipH') === '1', flipV: get('flipV') === '1' };
}

function freePins(graph, cell) {
    const used = (cell.edges || []).filter((e) => graph.model.contains(e)).map((e) => {
        const end = e.source === cell ? 'exit' : 'entry';
        const at = (axis) => Number(new RegExp(`(?:^|;)${end}${axis}=([-0-9.]+)`).exec(e.style || '')?.[1]);
        return [at('X'), at('Y')];
    });
    const free = terminalsOf(cell);
    for (const u of used) {
        // a connection without a fixed point still takes one terminal
        const taken = free.findIndex((p) => Math.hypot(p[0] - u[0], p[1] - u[1]) < 0.2);
        free.splice(taken >= 0 ? taken : 0, 1);
    }
    return free;
}

/** DC elements belong on DC busbars; converters take both. */
function fits(cell, bus) {
    const shape = shapeFromStyle(cell.style);
    if (shape === 'Load DC' || shape === 'Source DC') return isDc(bus);
    return !isDc(bus) || /VSC/.test(shape);
}

function connect(graph, cell, pin, bus, at) {
    const style = 'edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=none;startArrow=none;'
        + `exitX=${pin[0]};exitY=${pin[1]};exitDx=0;exitDy=0;exitPerimeter=0;`
        + `entryX=${at.x};entryY=${at.y};entryDx=0;entryDy=0;entryPerimeter=0;shapeELXXX=NotEditableLine`;
    return graph.insertEdge(graph.getDefaultParent(), null, '', cell, bus, style);
}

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

/**
 * Connect the cells just dropped or moved. Call it inside the model update of the drop.
 * @param {object} graph
 * @param {object[]} cells
 * @param {number} snap distance in diagram units
 * @returns {Array<{cell, bus}>} the connections made
 */
export function dockCells(graph, cells, snap) {
    const model = graph.model;
    const moved = new Set(cells);
    const visible = (c) => model.isVertex(c) && c.geometry && !c.geometry.relative && graph.isCellVisible(c);
    const all = Object.values(model.cells).filter(visible);
    const buses = all.filter(isBus);
    const made = [];

    for (const cell of cells) {
        if (!visible(cell) || isBus(cell) || !terminalsOf(cell).length || graph.isCellLocked(cell)) continue;
        const pins = freePins(graph, cell);
        const near = buses.filter((b) => !moved.has(b) && fits(cell, b)
            && !(cell.edges || []).some((e) => e.source === b || e.target === b));
        if (!pins.length || !near.length) continue;
        const plan = planDocking(rectOf(graph, cell), pins, near.map((b) => rectOf(graph, b)),
            { snap, gap: GAP, grid: graph.gridSize || 10, turn: turnOf(cell) });
        // Moving an element that hangs on other connections would bend them: connect it where it is
        if ((plan.dx || plan.dy) && !(cell.edges || []).length) {
            const g = cell.geometry.clone();
            g.x += plan.dx;
            g.y += plan.dy;
            model.setGeometry(cell, g);
        }
        for (const { pin, bus, at } of plan.links) {
            const target = near.find((b) => b.id === bus);
            connect(graph, cell, pin, target, at);
            made.push({ cell, bus: target });
        }
    }
    for (const bus of cells) {
        if (!visible(bus) || !isBus(bus) || graph.isCellLocked(bus)) continue;
        const bar = rectOf(graph, bus);
        for (const cell of all) {
            if (moved.has(cell) || isBus(cell) || !terminalsOf(cell).length || !fits(cell, bus)) continue;
            if ((cell.edges || []).some((e) => e.source === bus || e.target === bus)) continue;
            for (const pin of freePins(graph, cell)) {
                const pos = pinPosition(rectOf(graph, cell), pin, turnOf(cell));
                if (!pickSnapTarget(pos, [{ ...bar, kind: 'bus' }], snap, ['bus'])) continue;
                connect(graph, cell, pin, bus, busConnectionPoint(pos, bar));
                made.push({ cell, bus });
                break;
            }
        }
    }
    return made;
}

/**
 * @param {object} graph
 * @param {{enabled: function, say: function, flash: function, nameOf: function, snap: function}} lock
 */
export function installDocking(graph, lock) {
    // Network symbols are not containers: nothing is ever dropped into them
    const validTarget = graph.isValidDropTarget;
    graph.isValidDropTarget = function (target) {
        const kind = target && this.model.isVertex(target) ? kindOf(target) : 'other';
        return kind === 'other' ? validTarget.apply(this, arguments) : false;
    };

    const dock = (cells) => {
        if (!lock.enabled() || !Array.isArray(cells) || !cells.length) return;
        try {
            const made = dockCells(graph, cells, lock.snap());
            if (!made.length) return;
            const names = [...new Set(made.map((m) => lock.nameOf(m.bus)))];
            lock.say(`${made.length === 1 ? lock.nameOf(made[0].cell) + ' connected' : made.length + ' connections made'} to ${names.join(' and ')}.`);
            setTimeout(() => made.forEach((m) => lock.flash(m.bus)), 0);
        } catch (e) {
            console.warn('Connection Lock: the dropped symbol was not connected', e);
        }
    };

    graph.addListener('cellsInserted', (sender, evt) => dock(evt.getProperty('cells')));

    const removeCells = graph.removeCells;
    graph.removeCells = function (cells, includeEdges) {
        const removed = cells || this.getDeletableCells(this.getSelectionCells());
        const leads = leadsOf(removed || []).filter((e) => this.isCellDeletable(e));
        return removeCells.call(this, leads.length ? [...removed, ...leads] : cells, includeEdges);
    };

    const cellsResized = graph.cellsResized;
    graph.cellsResized = function (cells) {
        const bars = (cells || []).filter((c) => isBus(c) && c.geometry).map((c) => [c, c.geometry]);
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

    const handler = graph.graphHandler;
    const moveCells = handler.moveCells;
    handler.moveCells = function () {
        const model = graph.getModel();
        model.beginUpdate(); // one undo step with the move
        try {
            const result = moveCells.apply(this, arguments);
            dock(graph.getSelectionCells());
            return result;
        } finally {
            model.endUpdate();
        }
    };
}
