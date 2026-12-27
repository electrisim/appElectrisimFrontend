/**
 * A click on a shape in the sidebar puts it into the diagram, as in draw.io. Elements of the network are added by
 * autoConnect/ (a click on them goes to the selected busbar); this is for the other shapes: texts, arrows, frames.
 */
const MARGIN = 20;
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

/** Called by Sidebar.prototype.itemClicked. */
export function insertClicked(graph, cells, dragSource, event) {
    const { model, view: { scale, translate } } = graph;
    const rect = (cell) => {
        const s = graph.view.getState(cell);
        return s && { x: s.x / scale - translate.x, y: s.y / scale - translate.y, width: s.width / scale, height: s.height / scale };
    };
    const box = graph.getBoundingBoxFromGeometry(cells, true);
    const size = { width: box?.width || 60, height: box?.height || 60 };
    const taken = Object.values(model.cells).filter((c) => model.isVertex(c) && c.geometry && !c.geometry.relative).map(rect).filter(Boolean);
    const { scrollLeft, scrollTop, clientWidth, clientHeight } = graph.container;
    const view = { x: scrollLeft / scale - translate.x, y: scrollTop / scale - translate.y, width: clientWidth / scale, height: clientHeight / scale };
    const spot = freeSpot(size, taken, view, graph.gridSize || 10);
    dragSource.placeElement(event, graph, null, spot.x, spot.y, true);
}

if (typeof window !== 'undefined') window.electrisimInsertClicked = insertClicked;
