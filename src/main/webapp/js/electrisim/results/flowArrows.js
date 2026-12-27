/**
 * The arrows of the power flow stay on their lines. A load flow puts each arrow as a cell of its own beside the line
 * (flowDirectionVisualization.js); when a line gets another course its arrow goes with it, and when the line is deleted
 * the arrow goes too, all in the same step to undo.
 */

const KEY = /(?:^|;)flowBranch=([^;]*)/;
const DIRECTIONS = { east: [1, 0], west: [-1, 0], south: [0, 1], north: [0, -1] };
const USUAL = 0.28; // where on the line an arrow stands
const NEAR = 40; // further away it has lost its line

const lineIdOf = (cell) => (cell && cell.vertex && /(?:^|;)shapeELXXX=FlowArrow/.test(cell.style || '') && (KEY.exec(cell.style) || [])[1]) || null;
const directionOf = (arrow) => DIRECTIONS[(/(?:^|;)direction=(\w+)/.exec(arrow.style) || [])[1]] || DIRECTIONS.east;

/** The point at a part of a course and the direction there. */
export function pointAt(course, part) {
    const pieces = course.slice(1).map((q, i) => ({ p: course[i], q, long: Math.hypot(q.x - course[i].x, q.y - course[i].y) })).filter((piece) => piece.long > 0);
    let left = part * pieces.reduce((sum, piece) => sum + piece.long, 0);
    for (const { p, q, long } of pieces) {
        if (left <= long || q === pieces[pieces.length - 1].q) {
            const f = Math.min(1, left / long);
            return { x: p.x + (q.x - p.x) * f, y: p.y + (q.y - p.y) * f, dx: (q.x - p.x) / long, dy: (q.y - p.y) / long };
        }
        left -= long;
    }
    return null;
}

/** The part of a course at which a point is nearest to it, and how far away it is. */
export function partOf(course, { x, y }) {
    let [best, before] = [{ part: USUAL, away: Infinity }, 0];
    course.slice(1).forEach((q, i) => {
        const p = course[i];
        const long = Math.hypot(q.x - p.x, q.y - p.y);
        const f = long ? Math.min(1, Math.max(0, ((x - p.x) * (q.x - p.x) + (y - p.y) * (q.y - p.y)) / long ** 2)) : 0;
        const away = Math.hypot(x - p.x - f * (q.x - p.x), y - p.y - f * (q.y - p.y));
        if (away < best.away - 1e-6) best = { part: before + f * long, away };
        before += long;
    });
    return before && best.away < NEAR ? { part: best.part / before, away: best.away } : { part: USUAL, away: Infinity };
}

/** The course of a line as it is shown, in the units of the diagram. */
function courseOf({ view }, line) {
    const state = view.getState(line);
    return ((state && state.absolutePoints) || []).filter(Boolean).map((p) => ({ x: p.x / view.scale - view.translate.x, y: p.y / view.scale - view.translate.y }));
}

const middleOf = ({ x, y, width, height }) => ({ x: x + width / 2, y: y + height / 2 });
const isUpright = (cell) => cell.geometry.height > cell.geometry.width;

/** Every arrow with its line. */
function arrowsIn(model) {
    const arrows = [];
    for (const cell of Object.values(model.cells || {})) {
        const id = lineIdOf(cell);
        if (id) arrows.push({ arrow: cell, line: model.getCell(id) || null });
    }
    return arrows;
}

/** Where an arrow stands on its line as it is shown now, and whether it points along the line or against it. */
function remember(graph, { arrow, line }) {
    const at = middleOf(arrow.geometry);
    const [dx, dy] = directionOf(arrow);
    if (!line.edge) {
        // A line with switches is drawn as a symbol with wires: the arrow keeps its distance from it.
        const m = middleOf(line.geometry);
        return { arrow, line, isOn: Math.hypot(at.x - m.x, at.y - m.y) < 4 * NEAR, off: [at.x - m.x, at.y - m.y], upright: isUpright(line) };
    }
    const course = courseOf(graph, line);
    if (course.length < 2) return null;
    const { part, away } = partOf(course, at);
    const there = pointAt(course, part);
    return { arrow, line, part, isOn: away < NEAR, along: !there || there.dx * dx + there.dy * dy >= 0 };
}

/** Puts an arrow on its line as it is shown now. */
function put(graph, { arrow, line, part, along, off, upright }) {
    const { model } = graph;
    let [at, direction] = [null, directionOf(arrow)];
    if (line.edge) {
        const course = courseOf(graph, line);
        at = course.length > 1 && pointAt(course, part);
        if (!at) return;
        direction = along ? [at.dx, at.dy] : [-at.dx, -at.dy];
    } else {
        const m = middleOf(line.geometry);
        const isTurned = upright !== isUpright(line);
        at = isTurned ? { x: m.x + off[1], y: m.y + off[0] } : { x: m.x + off[0], y: m.y + off[1] };
        if (isTurned) direction = [direction[1], direction[0]];
    }
    const [name, [level]] = Object.entries(DIRECTIONS).sort(([, a], [, b]) => b[0] * direction[0] + b[1] * direction[1] - a[0] * direction[0] - a[1] * direction[1])[0];
    const { x, y, width, height } = arrow.geometry;
    const [long, wide] = [Math.max(width, height), Math.min(width, height)];
    const [w, h] = level ? [long, wide] : [wide, long];
    if (Math.abs(at.x - w / 2 - x) > 0.1 || Math.abs(at.y - h / 2 - y) > 0.1 || w !== width) {
        const g = arrow.geometry.clone();
        Object.assign(g, { x: at.x - w / 2, y: at.y - h / 2, width: w, height: h });
        model.setGeometry(arrow, g);
    }
    const style = arrow.style.replace(/((?:^|;)direction=)\w+/, `$1${name}`);
    if (style !== arrow.style) model.setStyle(arrow, style);
}

/**
 * Remembers where all arrows stand on their lines, before the lines get another course.
 * @returns {() => void} puts them there again, when the lines are shown in their new course
 */
export function rememberArrows(graph) {
    const known = new Map(); // line -> its arrow; one that was left behind counts when the line has no other one
    arrowsIn(graph.model).filter(({ line }) => line).map((pair) => remember(graph, pair)).filter(Boolean).forEach((one) => {
        if (!known.has(one.line) || (one.isOn && !known.get(one.line).isOn)) known.set(one.line, one);
    });
    return () => known.forEach((one) => put(graph, one));
}

/** What of a style makes the course of a line or the form of an element. */
const formIn = (style) => (String(style || '').match(/(?:^|;)(?:(?:exit|entry)\w+|edgeStyle|noEdgeStyle|rotation|direction)=[^;]*/g) || []).join('');

/** The cells whose place, form or ends are changed by an edit, and the cells that it puts somewhere else or removes. */
function changedBy(edit) {
    const cells = new Set();
    for (const change of edit.changes) {
        if (change.child) cells.add(change.child);
        else if (change.cell && (change.geometry !== undefined || change.terminal !== undefined || formIn(change.style) !== formIn(change.previous))) cells.add(change.cell);
    }
    return cells;
}

/** @param {mxGraph} graph the graph of the editor; its arrows follow their lines from now on */
export function installFlowArrows(graph) {
    const { model, view } = graph;
    if (graph.followsFlow) return;
    graph.followsFlow = true;
    model.addListener(mxEvent.BEFORE_UNDO, (_, event) => {
        const edit = event.getProperty('edit');
        const changed = changedBy(edit);
        if (!changed.size) return;
        const isChanged = (cell) => {
            for (let c = cell; c; c = model.getParent(c)) if (changed.has(c)) return true;
            return false;
        };
        // An arrow that the edit itself puts somewhere is where it should be.
        const arrows = arrowsIn(model).filter(({ arrow }) => !changed.has(arrow));
        const lost = arrows.filter(({ line }) => !line).map(({ arrow }) => arrow);
        const moved = arrows.filter(({ line }) => line && (isChanged(line) || (line.edge && (isChanged(line.source) || isChanged(line.target)))));
        if (!lost.length && !moved.length) return;
        // The view still shows the old course.
        const known = moved.map((pair) => remember(graph, pair)).filter((one) => one && one.isOn);
        model.beginUpdate();
        try {
            lost.forEach((arrow) => model.remove(arrow));
            known.forEach(({ line }) => {
                [line, line.source, line.target].forEach((cell) => {
                    for (let c = cell; c; c = model.getParent(c)) {
                        const state = view.getState(c);
                        if (state) state.invalid = state.invalidStyle = true;
                    }
                });
                view.validateCellState(line, false);
            });
            known.forEach((one) => put(graph, one));
        } finally {
            model.endUpdate();
        }
    });
}
