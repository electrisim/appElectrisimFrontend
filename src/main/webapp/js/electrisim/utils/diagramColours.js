/**
 * Colours of the network on the diagram, as in PowerFactory: busbars, wires and symbols have the colour of their voltage
 * level, each winding of a transformer that of its side. A load flow or a short circuit colours the diagram by its
 * results, as long as they are not out of date; then everything else is black. View > Diagram Colours keeps the levels or turns them off.
 *
 * What gets no voltage, behind an open switch or without a way to a grid, is grey and its wires are dashed (supply.js);
 * a cross marks what is out of service.
 *
 * They exist in the view only: on the screen, in exports and in print. The cells and the saved diagram keep their style,
 * and a wire or busbar that somebody gave a colour of its own keeps that. The same goes for the connection points of the
 * wires on the busbars.
 */
import { elementType, isBusbar, legendOf, levelColour, voltagesOf } from './voltageLevels.js?v=a25dcbf8f5';
import { STATES, faultClasses, isAnalysisStroke, strokeShade, strokeState } from './studyColours.js?v=8c748c23c0';
import { isOutOfService, unsuppliedOf } from './supply.js?v=160f2b9d6e';

export const COLOUR_MODES = {
    auto: 'Voltage Levels, Results after a Study',
    levels: 'Voltage Levels',
    off: 'Black'
};
const KEY = 'electrisimDiagramColours';

/** Paler than low voltage; that of elements out of service looks the same behind their opacity (inServiceCellStyle.js). */
const NO_VOLTAGE = { color: '#a3acb8', dark: '#6f7885' };
const OUT_OF_SERVICE = { color: '#192f4d', dark: '#d6edff' };
const CROSS = '#b45309';
const isOut = (cell) => /(?:^|;)electrisimOutOfService=1/.test(cell.style || '');

let mode = null;

export function colourMode() {
    if (!mode) {
        try { mode = localStorage.getItem(KEY); } catch (e) { /* no storage */ }
        if (!COLOUR_MODES[mode]) mode = 'auto';
    }
    return mode;
}

export function setColourMode(next) {
    mode = COLOUR_MODES[next] ? next : 'auto';
    try { localStorage.setItem(KEY, mode); } catch (e) { /* no storage */ }
}

/**
 * On the dark canvas of the Dark theme wires are light; '' on a light ground: the other themes, the palette, exports, print.
 */
export function canvasInk(graph) {
    const canvas = graph && graph.container;
    const wire = canvas && canvas.classList && canvas.classList.contains('geDiagramContainer') && graph.getStylesheet().getDefaultEdgeStyle().strokeColor;
    return /^#([c-f][0-9a-f]){3}$/i.test(wire || '') ? wire : '';
}

const strokeOf = (cell) => (/(?:^|;)strokeColor=([^;]*)/.exec(cell.style || '') || [])[1] || '';

/** The study that has coloured this diagram: a short circuit marks what it colours, every load flow colours the busbars. */
function studyOf(model) {
    const cells = Object.values(model.cells || {});
    if (cells.some((cell) => /(?:^|;)elStudyColour=1/.test(cell.style || ''))) return 'short circuit';
    return cells.some((cell) => /^(?:green|orange|red)$/.test(strokeOf(cell)) && isBusbar(cell)) ? 'load flow' : '';
}

const outdated = new WeakSet(); // models whose results no longer fit the network (results/resultAge.js)

export const isOutdated = (graph) => !!graph && outdated.has(graph.model);

export function setOutdated(graph, now) {
    if (now) outdated.add(graph.model);
    else outdated.delete(graph.model);
}

const known = new WeakMap(); // model -> its voltages, until it changes

function voltagesIn(model) {
    let v = known.get(model);
    if (!v) {
        if (!model.electrisimVoltagesWatched && typeof mxEvent !== 'undefined' && model.addListener) {
            model.electrisimVoltagesWatched = true;
            const forget = () => known.delete(model);
            model.addListener(mxEvent.EXECUTE, forget);
            model.addListener(mxEvent.CHANGE, forget); // undo and redo
        }
        v = voltagesOf(model);
        v.studied = studyOf(model);
        v.none = unsuppliedOf(model);
        known.set(model, v);
    }
    return v;
}

/** The voltages of the diagram if it is drawn in their colours now, or null. */
function shownVoltages(graph) {
    const now = graph && colourModeOf(graph);
    if (now === 'off' || !graph || !graph.model) return null;
    const v = voltagesIn(graph.model);
    return v.studied && now === 'auto' && !isOutdated(graph) ? null : v;
}

/** A graph can have a mode of its own (electrisimColours): the previews of the template gallery. */
const colourModeOf = (graph) => graph.electrisimColours || colourMode();

/** Whether a cell is shown as one that gets no voltage: with the voltage levels and beside the results of a study. */
export function isDead(graph, cell) {
    if (!graph || !graph.model || colourModeOf(graph) === 'off') return false;
    return voltagesIn(graph.model).none.has(cell);
}

/** What has no voltage in a diagram, known until it changes. */
export const withoutVoltage = (graph) => voltagesIn(graph.model).none;

/** The colour of the level at which a cell is, '' to draw it black. */
export function levelInk(graph, cell) {
    if (isDead(graph, cell)) return (isOut(cell) ? OUT_OF_SERVICE : NO_VOLTAGE)[canvasInk(graph) ? 'dark' : 'color'];
    const v = shownVoltages(graph);
    return v ? levelColour(v.kv.get(cell), !!canvasInk(graph)) : '';
}

/** The wires of a transformer with the colours of their levels: [[wire, colour], …]. */
export function windingInks(graph, cell) {
    const v = !isDead(graph, cell) && shownVoltages(graph);
    return ((v && v.windings.get(cell)) || []).map(([wire, kv]) => [wire, levelColour(kv, !!canvasInk(graph))]);
}

/**
 * What the colours on the diagram mean now: { title, study, rows: [{ colour, label, short, state }] }, or null when it is black.
 * dark: for the dark canvas; short: title and labels where there is little room; state: of the results of a load flow.
 */
export function diagramLegend(graph, dark = !!canvasInk(graph)) {
    if (!graph || !graph.model) return null;
    const v = shownVoltages(graph);
    const none = colourModeOf(graph) !== 'off' && voltagesIn(graph.model).none.size ? [{ colour: dark ? NO_VOLTAGE.dark : NO_VOLTAGE.color, label: 'without voltage' }] : [];
    if (v) {
        const rows = legendOf([...v.kv].filter(([cell]) => isBusbar(cell)).map(([, kv]) => kv)).map((e) => ({ colour: dark ? e.dark : e.color, label: e.label }));
        return rows.length ? { title: 'Voltage levels', rows: [...rows, ...none] } : null;
    }
    const { studied } = voltagesIn(graph.model);
    if (!studied) return null;
    if (studied === 'short circuit') return { title: 'Short-circuit current Ik\u2033', short: 'Short circuit, Ik\u2033 in kA', study: studied, rows: [...faultClasses(dark), ...none] };
    const shade = (state) => (dark ? STATES[state].dark : STATES[state].color);
    return {
        title: 'Load flow',
        study: studied,
        rows: [
            { colour: shade('good'), label: '0.95 to 1.05 p.u., loading up to 80 %', short: 'normal', state: 'good' },
            { colour: shade('warn'), label: '0.90 to 1.10 p.u., loading up to 100 %', short: 'near a limit', state: 'warn' },
            { colour: shade('bad'), label: 'beyond: over the limit', short: 'over a limit', state: 'bad' },
            ...none
        ]
    };
}

/** The elements in each state after a load flow: { good, warn, bad }. */
export function resultStates(graph) {
    const states = { good: [], warn: [], bad: [] };
    Object.values(graph.model.cells || {}).forEach((cell) => {
        const state = elementType(cell) && strokeState(strokeOf(cell));
        if (state && !isDead(graph, cell)) states[state].push(cell);
    });
    return states;
}

/** The colour of the result that a study wrote into a cell, '' without one. */
const resultInk = (graph, cell) => (voltagesIn(graph.model).studied ? strokeShade(strokeOf(cell), !!canvasInk(graph)) : '');

/** The ink of a symbol that is an image, '' for the black of its file. */
export const symbolInk = (graph, cell) => levelInk(graph, cell) || resultInk(graph, cell) || canvasInk(graph);

/** The colour in which a wire, busbar or drawn symbol appears instead of the black of its style; '' to leave it as it is. */
export function strokeInk(state) {
    const graph = state && state.view && state.view.graph;
    const cell = state && state.cell;
    if (!graph || !cell || !elementType(cell)) return '';
    const own = strokeOf(cell).toLowerCase();
    const plain = !own || /^(?:none|black|default|#000|#000000)$/.test(own) || (own === '#9e9e9e' && isOut(cell));
    if (!plain && !(isAnalysisStroke(own) && voltagesIn(graph.model).studied)) return ''; // a colour that somebody gave it
    return levelInk(graph, cell) || resultInk(graph, cell);
}

/** The point halfway along a wire. */
function halfway(points) {
    const parts = points.slice(1).map((p, i) => Math.hypot(p.x - points[i].x, p.y - points[i].y));
    let rest = parts.reduce((sum, d) => sum + d, 0) / 2;
    const at = parts.findIndex((d) => (rest <= d ? true : ((rest -= d), false)));
    const [a, b, k] = [points[at], points[at + 1], parts[at] ? rest / parts[at] : 0];
    return [a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k];
}

/** The cross on an element that is out of service. */
function paintCross(canvas, { bounds, points, scale }) {
    const route = points && points.filter(Boolean);
    if (route ? route.length < 2 : !bounds) return;
    const [x, y] = (route ? halfway(route) : [bounds.getCenterX(), bounds.getCenterY()]).map((v) => v / scale);
    const k = route ? 6 : Math.max(5, Math.min(10, 0.25 * Math.min(bounds.width, Math.max(bounds.height, 20)) / scale));
    canvas.setAlpha(1);
    canvas.setShadow(false);
    canvas.setDashed(false);
    canvas.setStrokeColor(CROSS);
    canvas.setStrokeWidth(1.8);
    canvas.begin();
    canvas.moveTo(x - k, y - k);
    canvas.lineTo(x + k, y + k);
    canvas.moveTo(x + k, y - k);
    canvas.lineTo(x - k, y + k);
    canvas.stroke();
}

/** Paints wires, busbars and stencils in their ink, for the screen, exports and print alike. */
export function installStrokeInk(Shape) {
    const proto = Shape && Shape.prototype;
    if (!proto || proto.electrisimStrokeInk) return;
    proto.electrisimStrokeInk = true;
    const { paint: draw } = proto;
    const paint = function (canvas) {
        draw.apply(this, arguments);
        if (this.state && isOutOfService(this.state.cell)) paintCross(canvas, this);
    };
    proto.paint = function () {
        const ink = strokeInk(this.state);
        this.levelInk = ink;
        if (!ink) return paint.apply(this, arguments);
        const { stroke, strokewidth, isDashed } = this;
        this.stroke = ink;
        // Over a limit: wider, so that it stands out without colours too.
        if (ink === strokeShade('red', !!canvasInk(this.state.view.graph)) && strokeState(strokeOf(this.state.cell)) === 'bad') this.strokewidth = strokewidth * 1.5;
        if (this.state.cell.edge && isDead(this.state.view.graph, this.state.cell)) this.isDashed = true;
        try {
            return paint.apply(this, arguments);
        } finally {
            Object.assign(this, { stroke, strokewidth, isDashed });
        }
    };
}

const DOT = 2.6; // radius: a little wider than the busbar

/**
 * The connection points of a wire (IEC 60617: a dot): where it meets a busbar, on the line of the bar. A wire that ends at
 * the edge of the cell of a busbar is drawn on to that line.
 * @param {{x, y}[]} points of the wire, without the zoom
 * @returns {Array<{ x: number, y: number, r: number, from: {x, y} | null }>}
 */
export function connectionPoints(state, points, scale = 1) {
    if (!state || !points || points.length < 2 || !elementType(state.cell)) return [];
    return [[state.visibleSourceState, points[0]], [state.visibleTargetState, points[points.length - 1]]].map(([end, p]) => {
        if (!end || !p || !isBusbar(end.cell)) return null;
        const turned = Math.abs(Math.round((Number(end.style && end.style.rotation) || 0) / 90)) % 2 === 1;
        const [w, h] = (turned ? [end.height, end.width] : [end.width, end.height]).map((v) => v / scale);
        const [cx, cy] = [end.getCenterX() / scale, end.getCenterY() / scale];
        const level = w >= h;
        const [along, across, middle, axis, length, depth] = level ? [p.x, p.y, cx, cy, w, h] : [p.y, p.x, cy, cx, h, w];
        const beyond = Math.abs(along - middle) - length / 2;
        const off = Math.abs(across - axis);
        if (beyond > 3 || off > depth / 2 + 3) return null;
        const at = Math.max(middle - length / 2, Math.min(middle + length / 2, along));
        const [x, y] = level ? [at, axis] : [axis, at];
        return { x, y, r: Math.min(DOT, length / 12), from: off > 0.5 ? p : null };
    }).filter(Boolean);
}

/** Paints the connection points together with the wire. */
export function installConnectionPoints(Connector) {
    const proto = Connector && Connector.prototype;
    if (!proto || proto.electrisimConnectionPoints) return;
    proto.electrisimConnectionPoints = true;
    const paint = proto.paintEdgeShape;
    proto.paintEdgeShape = function (canvas, points) {
        paint.apply(this, arguments);
        for (const { x, y, r, from } of connectionPoints(this.state, points, this.scale)) {
            canvas.setShadow(false);
            canvas.setDashed(false);
            if (from) {
                canvas.begin();
                canvas.moveTo(from.x, from.y);
                canvas.lineTo(x, y);
                canvas.stroke();
            }
            canvas.setFillColor(this.stroke);
            canvas.ellipse(x - r, y - r, 2 * r, 2 * r);
            canvas.fill();
        }
    };
}

/** Draws a shape again when its colour has changed since: another voltage, another connection, a study. */
export function refreshInk(state) {
    const shape = state && state.shape;
    if (!shape || shape.levelInk === undefined) return;
    const ink = strokeInk(state);
    if (shape.levelInk === ink) return;
    shape.levelInk = ink; // first: redraw() comes back here
    shape.redraw();
}

/** View > Diagram Colours. */
export function installColourMenu(ui) {
    if (!ui || !ui.menus || !ui.menus.put || ui.menus.get('diagramColours') || typeof Menu === 'undefined') return;
    ui.menus.put('diagramColours', new Menu((menu, parent) => {
        Object.entries(COLOUR_MODES).forEach(([key, label]) => {
            const item = menu.addItem(label, null, () => {
                setColourMode(key);
                ui.editor.graph.refresh();
                ui.fireEvent(new mxEventObject('diagramColoursChanged'));
            }, parent);
            if (colourMode() === key) menu.addCheckmark(item, Editor.checkmarkImage);
        });
    }));
}
