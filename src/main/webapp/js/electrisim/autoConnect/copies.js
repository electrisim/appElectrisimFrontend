/**
 * Copies of elements, by copy and paste, duplicating or dragging with Ctrl: the wires between them are copied too, each
 * gets a name of its own, and a single element goes to the next free place at the busbar beside it.
 */
import { renameLabel } from '../utils/nameplates.js?v=3003cc5fc9';
import { attribute, kindOf, setData, typeOf, wiresOf } from '../utils/networkCells.js?v=26063fe5fe';
import { nextName } from './plans.js?v=4a54ae686f';

/** Cells with everything in them. */
function allOf(cells) {
    const all = new Set();
    const add = (cell) => {
        all.add(cell);
        (cell.children || []).forEach(add);
    };
    cells.forEach(add);
    return all;
}

/** Cells that are copied, with the wires between them. */
export function withWires(model, cells) {
    const inside = allOf(cells);
    const wires = new Set();
    inside.forEach((cell) => {
        if (!cell.vertex) return;
        wiresOf(model, cell).forEach((edge) => {
            if (!inside.has(edge) && inside.has(edge.source) && inside.has(edge.target)) wires.add(edge);
        });
    });
    return [...cells, ...wires];
}

/** A copy of "Load 1" beside it is the next free load; names that come with a whole network stay. */
export function renameCopies(graph, copies) {
    const { model } = graph;
    const own = allOf(copies);
    const taken = new Set();
    for (const cell of Object.values(model.cells)) if (!own.has(cell)) taken.add(attribute(cell, 'name'));
    for (const cell of own) {
        const name = attribute(cell, 'name');
        if (!name || !taken.has(name) || (cell.edge ? !/^Line/.test(typeOf(cell)) : kindOf(cell) === 'other')) continue;
        const next = nextName(model, name, 2);
        setData(model, cell, { name: next });
        renameLabel(graph, cell, name, next);
    }
}

/**
 * @param {(cells: mxCell[]) => void} after what else is done with copies, in the same step
 */
export function installCopies(ui, graph, after) {
    const { model } = graph;
    const { duplicateCells, moveCells } = graph;
    const inOneStep = (run) => {
        model.beginUpdate();
        try {
            return run();
        } finally {
            model.endUpdate();
        }
    };
    const finish = (cells) => {
        renameCopies(graph, cells);
        after(cells);
    };
    const selected = () => model.getTopmostCells(graph.getSelectionCells());

    graph.duplicateCells = function (cells, append) {
        return inOneStep(() => {
            const copies = duplicateCells.call(this, withWires(model, cells || selected()), append);
            finish((copies || []).filter(Boolean));
            return copies;
        });
    };
    graph.moveCells = function (cells, dx, dy, clone, ...rest) {
        return moveCells.call(this, clone ? withWires(model, cells) : cells, dx, dy, clone, ...rest);
    };

    /** While something reads the selection to copy it, the wires belong to it. */
    const copyWithWires = (owner, name) => {
        const copy = owner && owner[name];
        if (!copy) return;
        owner[name] = function (...args) {
            const own = Object.prototype.hasOwnProperty.call(graph, 'getSelectionCells') && graph.getSelectionCells;
            const cells = withWires(model, graph.getSelectionCells());
            graph.getSelectionCells = () => cells;
            try {
                return copy.apply(this, args);
            } finally {
                if (own) graph.getSelectionCells = own;
                else delete graph.getSelectionCells;
            }
        };
    };
    copyWithWires(ui, 'copyCells');
    if (typeof mxClipboard !== 'undefined') copyWithWires(mxClipboard, 'copy');

    const { pasteCells } = ui;
    if (pasteCells) {
        ui.pasteCells = function (...args) {
            const before = new Set(Object.keys(model.cells));
            return inOneStep(() => {
                const result = pasteCells.apply(this, args);
                const pasted = graph.getSelectionCells().filter((cell) => !before.has(cell.id));
                if (pasted.length) finish(pasted);
                return result;
            });
        };
    }
}
