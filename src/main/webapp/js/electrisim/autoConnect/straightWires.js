/**
 * Wires stay straight: when elements or busbars are moved, by whatever command, the taps slide along their busbar, and
 * when a busbar gets another length the taps keep their place.
 */
import { boxOf, isBar, kindOf, levelBar, pinOf, turnOf } from '../utils/networkCells.js?v=2283694c7e';
import { facing, lineOf, reachOut, seenBox, straightTaps, tapAt, terminalAt } from './rules.js?v=181acf5847';

const NEAR = 80; // a tap set by hand so near to the straight wire was meant to be straight

/** Moves the end of an edge along its busbar. */
function slide(model, edge, { isSource, bar }, x) {
    const tap = tapAt(bar, x);
    if (tap === null) return;
    const key = isSource ? 'exitX' : 'entryX';
    const style = edge.style.replace(new RegExp(`(^|;)${key}=[^;]*`), `$1${key}=${tap}`);
    if (style !== edge.style) model.setStyle(edge, style);
}

/** One end of an edge: where it is, the busbar on which it can slide, whether its terminal looks up or down. */
function endOf(model, edge, isSource) {
    const cell = isSource ? edge.source : edge.target;
    const pin = pinOf(edge, isSource);
    if (!cell || !cell.geometry || cell.geometry.relative || !pin) return null;
    const bar = levelBar(model, cell);
    const box = bar || boxOf(model, cell);
    return { cell, isSource, bar, x: terminalAt(box, pin, turnOf(cell)).x, faces: bar ? 1 : facing(box, pin, turnOf(cell)) };
}

function endsOf(model, edge) {
    const ends = [endOf(model, edge, true), endOf(model, edge, false)];
    return ends.every(Boolean) && ends.some((end) => end.bar) ? ends : null;
}

const hasBends = (edge) => !!(edge.geometry && edge.geometry.points && edge.geometry.points.length);

/** Where an end of an edge was, with the geometry its cell and the groups around it had. */
function xBefore(model, edge, end, before) {
    const now = [];
    try {
        for (let c = end.cell; c && c.geometry; c = model.getParent(c)) {
            if (!before.has(c)) continue;
            now.push([c, c.geometry]);
            c.geometry = before.get(c);
        }
        return terminalAt(boxOf(model, end.cell), pinOf(edge, end.isSource), turnOf(end.cell)).x;
    } finally {
        now.forEach(([c, g]) => { c.geometry = g; });
    }
}

/** A busbar gets longer for an element that was moved by hand past its end. */
function growBars(graph, edges, before, byHand, done) {
    const { model } = graph;
    for (const edge of edges) {
        const ends = !done.has(edge) && !hasBends(edge) && endsOf(model, edge);
        const element = ends && ends.find((end) => !end.bar && end.faces && byHand.has(end.cell));
        const tapped = element && ends.find((end) => end.bar);
        if (!element || before.has(tapped.cell) || graph.isCellLocked(tapped.cell)) continue;
        const solid = Object.values(model.cells)
            .filter((cell) => cell !== tapped.cell && kindOf(cell) && kindOf(cell) !== 'other' && cell.geometry && !cell.geometry.relative)
            .map((cell) => (isBar(cell) && levelBar(model, cell)) || seenBox(boxOf(model, cell), turnOf(cell)));
        const longer = reachOut(tapped.bar, element.x, solid);
        if (!longer) continue;
        const g = tapped.cell.geometry.clone();
        before.set(tapped.cell, tapped.cell.geometry);
        g.x += longer.x - tapped.bar.x;
        g.width = longer.w;
        model.setGeometry(tapped.cell, g);
    }
}

/**
 * After cells have moved or got another size.
 * @param {Map} before the geometry that the vertices had, for those that changed
 * @param {Set} byHand elements that were moved by hand: their wires become straight also when they were not
 * @param {Set} done edges that were made or wired in the same step
 */
export function followMoves(graph, before, byHand, done) {
    const { model } = graph;
    const edges = new Set();
    const collect = (cell) => {
        model.getEdges(cell).forEach((edge) => edges.add(edge));
        (cell.children || []).forEach(collect);
    };
    before.forEach((_, cell) => collect(cell));
    if (byHand.size) growBars(graph, [...edges], before, byHand, done);
    before.forEach((_, cell) => collect(cell));
    const moved = (cell) => {
        for (let c = cell; c; c = model.getParent(c)) if (before.has(c)) return true;
        return false;
    };
    for (const edge of edges) {
        const ends = !done.has(edge) && endsOf(model, edge);
        if (!ends) continue;
        const was = ends.map((end) => xBefore(model, edge, end, before));
        const element = ends.find((end) => !end.bar);
        const wished = !!element && element.faces !== 0 && ends.some((end) => byHand.has(end.cell));
        const straight = wished || Math.abs(was[0] - was[1]) < 1.5;
        const resized = ends.some((end) => before.has(end.cell) && before.get(end.cell).width !== end.cell.geometry.width);
        // Ends that moved together leave the wire as it was.
        if (!resized && Math.abs(ends[0].x - was[0] - ends[1].x + was[1]) < 0.01) continue;
        if (straight && Math.abs(ends[0].x - ends[1].x) < 0.05) continue;
        const taps = straight && !hasBends(edge) && straightTaps(...ends.map((end) => ({ ...end, moved: moved(end.cell) })));
        ends.forEach((end, i) => {
            if (!end.bar) return;
            const old = before.get(end.cell);
            const onBar = (x) => Math.min(end.bar.x + end.bar.w, Math.max(end.bar.x, x));
            if (taps) slide(model, edge, end, taps[i]);
            else if (wished && !hasBends(edge)) slide(model, edge, end, onBar(element.x));
            else if (old && old.width !== end.cell.geometry.width) slide(model, edge, end, onBar(was[i]));
        });
    }
}

/** While something is dragged or a busbar is made longer, the wires are drawn as they will be. */
export function installLiveWires(graph, isOn) {
    const { model, view } = graph;
    const { updateFixedTerminalPoints } = view;
    const hasMoved = (state) => {
        const box = boxOf(model, state.cell);
        const { scale, translate } = view;
        return Math.abs(state.x / scale - translate.x - box.x) > 0.5 || Math.abs(state.width / scale - box.w) > 0.5;
    };
    view.updateFixedTerminalPoints = function (state, source, target) {
        updateFixedTerminalPoints.apply(this, arguments);
        const edge = state && state.cell;
        if (!graph.isMouseDown || !source || !target || !edge || !edge.edge || hasBends(edge) || !isOn()) return;
        const moved = [hasMoved(source), hasMoved(target)];
        const ends = moved.includes(true) && endsOf(model, edge);
        const points = state.absolutePoints;
        if (!ends || !points || !points[0] || !points[points.length - 1]) return;
        const element = ends.find((end) => !end.bar);
        if (Math.abs(ends[0].x - ends[1].x) > 1.5 && !(element && element.faces)) return;
        const at = [points[0], points[points.length - 1]];
        // The tap slides on the busbar; on that which is dragged when both ends are busbars.
        const i = ends.findIndex((end, k) => end.bar && (element || moved[k]));
        const bar = i ? target : source;
        const { x } = at[1 - i];
        if (x >= bar.x && x <= bar.x + bar.width) state.setAbsoluteTerminalPoint(new mxPoint(x, at[i].y), i === 0);
    };
}

/**
 * A connection drawn by hand is straight when its ends are nearly above each other; between two busbars in one line it
 * goes from end to end.
 */
export function straighten(model, edge, near = NEAR) {
    const ends = !hasBends(edge) && endsOf(model, edge);
    if (ends && ends.every((end) => end.bar)) {
        const [left, right] = ends[0].bar.x < ends[1].bar.x ? ends : [ends[1], ends[0]];
        if (left.bar.x + left.bar.w <= right.bar.x && Math.abs(lineOf(left.bar) - lineOf(right.bar)) < 2) {
            slide(model, edge, left, left.bar.x + left.bar.w);
            slide(model, edge, right, right.bar.x);
            return;
        }
    }
    if (!ends || Math.abs(ends[0].x - ends[1].x) > near || !ends.every((end) => end.faces)) return;
    const taps = straightTaps(ends[0], { ...ends[1], moved: true });
    if (taps) ends.forEach((end, i) => end.bar && slide(model, edge, end, taps[i]));
}

/** A wire that shall be straight: without its bends, its tap as near to the other end as the busbar reaches. */
export function straightenWire(model, edge) {
    model.beginUpdate();
    try {
        if (hasBends(edge)) {
            const geometry = edge.geometry.clone();
            geometry.points = null;
            model.setGeometry(edge, geometry);
        }
        straighten(model, edge, Infinity);
    } finally {
        model.endUpdate();
    }
}
