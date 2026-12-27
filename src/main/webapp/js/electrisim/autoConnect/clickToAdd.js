/**
 * A click on an element of the palette adds it to the diagram: to the selected busbar, or that of the selected element,
 * at the next free place; a busbar or a line to the open terminal of what is selected; else into the middle of the view.
 * So a network can be built from the top down without dragging. From there on it is the same as a drop.
 */
import { boxOf, facesOf, isBar, levelBar, otherEnd, terminalsIn, turnOf, wiresOf } from '../utils/networkCells.js?v=26063fe5fe';
import { LINE, WIRE, firstLine, firstPlace, lineOf } from './rules.js?v=181acf5847';
import { described, survey } from './scene.js?v=aa51de7e15';

/** The busbar to which something goes that is added while a cell is selected: the lowest one it is connected to. */
function barAt(model, cell) {
    if (isBar(cell)) return levelBar(model, cell) ? cell : null;
    const bars = (cell.edge ? [cell.source, cell.target] : wiresOf(model, cell).map((edge) => otherEnd(edge, cell)))
        .filter((bar) => isBar(bar) && levelBar(model, bar));
    return bars.sort((a, b) => boxOf(model, b).y - boxOf(model, a).y)[0] || null;
}

/** An open terminal or end of a line of the selected cell that looks up or down; the lower one first. */
const openAt = (scene, cell) => scene.open.filter((o) => o.cell === cell).sort((a, b) => b.faces - a.faces)[0];

/** Where a cell of the palette goes when it is clicked: { x, y } the corner of its box, bar: the busbar it goes to. */
export function placeFor(graph, cell) {
    const { model } = graph;
    const { width: w, height: h } = cell.geometry;
    const scene = survey(graph);
    const selected = graph.getSelectionCount() === 1 ? graph.getSelectionCell() : null;
    const bar = selected && barAt(model, selected);
    const box = bar && levelBar(model, bar);
    if (selected && (isBar(cell) || cell.edge)) {
        const open = openAt(scene, selected);
        if (open && isBar(cell)) return { x: open.x - w / 2, y: open.y + open.faces * WIRE - h / 2 };
        if (box && cell.edge) return { x: firstLine(box, scene.others) - w / 2, y: lineOf(box) + LINE / 2 - h / 2, bar };
    } else if (box) {
        const terminals = terminalsIn(cell);
        const lying = terminals && terminals.length === 2 && facesOf(model, cell, terminals).every((side) => !side);
        const element = described(graph, cell, { x: 0, y: 0, w, h }, true);
        const seen = scene.bars.find((b) => b.cell === bar);
        if (terminals) return { ...firstPlace({ ...element, turn: lying ? 90 : turnOf(cell) }, seen, scene.others), bar };
    }
    return freePlace(graph, w, h, scene.others);
}

/** In the upper part of what is seen, below what is there. */
function freePlace(graph, w, h, others) {
    const { container, view, gridSize } = graph;
    const { scale, translate } = view;
    const snap = (v) => Math.round(v / gridSize) * gridSize;
    const x = snap((container.scrollLeft + container.clientWidth / 2) / scale - translate.x - w / 2);
    let y = snap((container.scrollTop + container.clientHeight * 0.3) / scale - translate.y - h / 2);
    const taken = () => others.some((o) => x < o.x + o.w + 20 && o.x < x + w + 20 && y < o.y + o.h + 30 && o.y < y + h + 30);
    for (let i = 0; i < 60 && taken(); i++) y += gridSize;
    return { x, y };
}
