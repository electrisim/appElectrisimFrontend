/**
 * A click on a symbol in the sidebar puts it into the diagram, as in draw.io.
 *
 * It had been switched off because a clicked symbol came without its parameters. Now it takes the way of a dragged symbol
 * (mxDragSource.prototype.placeElement): with parameters, a name of its own, a result box and the Connection Lock. Only
 * the place is chosen here: on the selected busbar, which connects the symbol (elementDocking.js), or free space in view.
 */
import { shapeFromStyle, vertexKind } from './utils/connectionRules.js?v=c4d8763e44';
import { terminalsOf } from './elementDocking.js?v=25100b661e';

const MARGIN = 20;
/** Between two symbols at a busbar: room for the result box of the left one. */
const BESIDE = 62;
const overlaps = (a, b, m) => a.x - m < b.x + b.width && b.x - m < a.x + a.width && a.y - m < b.y + b.height && b.y - m < a.y + a.height;

/**
 * The free place nearest to the middle of the view, upper left corner on the grid.
 * @param {{width, height}} size
 * @param {Array<{x, y, width, height}>} taken
 * @param {{x, y, width, height}} view the visible part of the diagram
 */
export function freeSpot(size, taken, view, grid = 10) {
    const on = (v) => Math.round(v / grid) * grid;
    const at = { x: view.x + (view.width - size.width) / 2, y: view.y + (view.height - size.height) / 2 };
    const free = (x, y) => !taken.some((t) => overlaps({ x, y, ...size }, t, MARGIN));
    const step = Math.max(grid * 2, 20);
    const reach = Math.max(view.width, view.height) / 2;
    for (let r = 0; r <= reach; r += step) {
        const turns = r ? Math.ceil((2 * Math.PI * r) / 60) : 1;
        for (let k = 0; k < turns; k++) {
            const angle = (2 * Math.PI * k) / turns + Math.PI / 2;      // downwards first
            const x = on(at.x + r * Math.cos(angle)), y = on(at.y + r * Math.sin(angle));
            const inside = x >= view.x && y >= view.y && x + size.width <= view.x + view.width && y + size.height <= view.y + view.height;
            if ((inside || !r) && free(x, y)) return { x, y };
        }
    }
    return { x: on(at.x), y: on(at.y) };
}

/**
 * Where a symbol is dropped to be connected to a busbar: at the free piece of the bar nearest to its middle.
 * @param {number} side 1: the symbol hangs below the bar (or right of it), -1: it stands above, 0: not known
 * @returns {{x, y, extend}} upper left corner (the Connection Lock moves the symbol off the bar); extend: how much longer
 *     the bar has to be, when it is full
 */
export function spotAtBus(size, bar, taken, side = 0, grid = 10) {
    const vertical = bar.height > bar.width;
    const [from, length, own] = vertical ? [bar.y, bar.height, size.height] : [bar.x, bar.width, size.width];
    const deep = (vertical ? size.width : size.height) + 50;
    const thick = vertical ? bar.width : bar.height;
    const start = (vertical ? bar.x : bar.y) - (side > 0 ? 0 : deep);
    const across = thick + (side ? deep : 2 * deep);
    const beside = vertical ? MARGIN : BESIDE;
    const place = (along) => (vertical ? { x: start, width: across, y: along - beside, height: own + 2 * beside } : { y: start, height: across, x: along - beside, width: own + 2 * beside });
    const result = (along, extend) => ({ extend, ...(vertical ? { x: bar.x + bar.width / 2 - size.width / 2, y: along } : { x: along, y: bar.y + bar.height / 2 - size.height / 2 }) });
    const free = (s) => !taken.some((t) => overlaps(place(s), t, 0));
    const middle = from + (length - own) / 2;
    const spots = [];
    for (let s = Math.ceil((from - own / 2 + 10) / grid) * grid; s <= from + length - own / 2 - 10; s += grid) spots.push(s);
    spots.sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle));
    const along = spots.find(free);
    if (along !== undefined) return result(along, 0);
    for (let s = Math.ceil((from + length) / grid) * grid; s < from + length + 5000; s += grid) {
        if (free(s)) return result(s, s + own / 2 + 20 - (from + length));
    }
    return result(middle, 0);
}

const isBus = (cell) => /bus/.test(vertexKind(shapeFromStyle(cell?.style), cell?.style));

/** Called by Sidebar.prototype.itemClicked. */
export function insertClicked(graph, cells, dragSource, event) {
    const model = graph.getModel();
    const { scale, translate } = graph.view;
    const rect = (cell) => {
        const s = graph.view.getState(cell);
        return s && { x: s.x / scale - translate.x, y: s.y / scale - translate.y, width: s.width / scale, height: s.height / scale };
    };
    const box = graph.getBoundingBoxFromGeometry(cells, true);
    const size = { width: box?.width || 60, height: box?.height || 60 };
    const selected = graph.getSelectionCell();
    const bus = graph.getSelectionCount() === 1 && model.isVertex(selected) && isBus(selected) ? selected : null;
    const taken = Object.values(model.cells)
        .filter((c) => model.isVertex(c) && c !== bus && c.geometry && !c.geometry.relative && /shapeELXXX=/.test(c.style || ''))
        .map(rect).filter(Boolean);
    const { scrollLeft, scrollTop, clientWidth, clientHeight } = graph.container;
    const view = { x: scrollLeft / scale - translate.x, y: scrollTop / scale - translate.y, width: clientWidth / scale, height: clientHeight / scale };

    let spot;
    if (bus && !isBus(cells[0])) {
        const pins = Object.values(terminalsOf(cells[0])).map((p) => p[bus.geometry.height > bus.geometry.width ? 0 : 1]);
        spot = spotAtBus(size, rect(bus), taken, pins.length ? (Math.min(...pins) < 0.5 ? 1 : -1) : 0, graph.gridSize || 10);
    } else spot = freeSpot(size, bus ? [...taken, rect(bus)] : taken, view, graph.gridSize || 10);
    const before = new Set(Object.keys(model.cells));
    model.beginUpdate();
    try {
        if (spot.extend) {
            const longer = bus.geometry.clone();
            longer[longer.height > longer.width ? 'height' : 'width'] += spot.extend;
            graph.resizeCell(bus, longer);
        }
        dragSource.placeElement(event, graph, null, spot.x, spot.y, true);
    } finally {
        model.endUpdate();
    }
    // The next symbol goes to the same busbar
    const added = Object.keys(model.cells).filter((id) => !before.has(id)).map((id) => model.cells[id]);
    if (bus && added.some((c) => model.isEdge(c) && (c.source === bus || c.target === bus))) graph.setSelectionCell(bus);
}

if (typeof window !== 'undefined') window.electrisimInsertClicked = insertClicked;
