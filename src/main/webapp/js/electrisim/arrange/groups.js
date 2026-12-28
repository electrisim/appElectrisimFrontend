/** Groups and containers around elements that are arranged: their frames go along, as far around them as before. */
import { seenBox } from '../autoConnect/rules.js?v=181acf5847';
import { boxOf, originOf, turnOf } from '../utils/networkCells.js?v=26063fe5fe';
import { around } from './notes.js?v=9e638068fa';

/** @returns {Map<mxCell, mxCell[]>} every group around these cells -> which of them, and which groups, are in it */
export function groupsAround(model, cells) {
    const groups = new Map();
    const add = (cell) => {
        const group = model.getParent(cell);
        if (!group || !group.vertex || !group.geometry || group.geometry.relative) return;
        if (!groups.has(group)) {
            groups.set(group, []);
            add(group);
        }
        groups.get(group).push(cell);
    };
    cells.forEach(add);
    return groups;
}

/**
 * Remembers the frames before the elements in them get other places.
 * @returns {() => void} puts every frame around its elements again; whatever else is in a group moves with it
 */
export function rememberGroups(graph, cells) {
    const { model } = graph;
    const depthOf = (cell) => (cell ? 1 + depthOf(model.getParent(cell)) : 0);
    const contents = (inside) => around(inside.filter((cell) => cell.vertex).map((cell) => seenBox(boxOf(model, cell), turnOf(cell))));
    const groups = [...groupsAround(model, cells)].filter(([, inside]) => inside.some((cell) => cell.vertex))
        .sort(([p], [q]) => depthOf(q) - depthOf(p))
        .map(([group, inside]) => ({ group, inside, frame: boxOf(model, group), was: contents(inside) }));
    return () => groups.forEach(({ group, inside, frame, was }) => {
        const now = contents(inside);
        const origin = originOf(model, group);
        const g = group.geometry.clone();
        const [x, y] = [now.x - was.x + frame.x - origin.x, now.y - was.y + frame.y - origin.y];
        const [dx, dy] = [x - g.x, y - g.y];
        Object.assign(g, { x, y, width: now.w + frame.w - was.w, height: now.h + frame.h - was.h });
        model.setGeometry(group, g);
        inside.forEach((cell) => {
            const own = cell.geometry.clone();
            own.translate(-dx, -dy);
            model.setGeometry(cell, own);
        });
    });
}
