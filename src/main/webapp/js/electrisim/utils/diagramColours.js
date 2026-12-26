/**
 * Colours of the network on the diagram, as in PowerFactory: busbars, wires and symbols have the colour of their voltage
 * level, each winding of a transformer that of its side. A load flow or a short circuit colours the diagram by its
 * results; then everything else is black. View > Diagram Colours keeps the levels or turns them off.
 *
 * They exist in the view only: on the screen, in exports and in print. The cells and the saved diagram keep their style,
 * and a wire or busbar that somebody gave a colour of its own keeps that. The same goes for the connection points of the
 * wires on the busbars.
 */
import { elementType, isBusbar, legendOf, levelColour, voltagesOf } from './voltageLevels.js?v=a25dcbf8f5';
import { dutyColor, isAnalysisStroke } from './studyColours.js?v=4643376743';

export const COLOUR_MODES = {
    auto: 'Voltage Levels, Results after a Study',
    levels: 'Voltage Levels',
    off: 'Black'
};
const KEY = 'electrisimDiagramColours';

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
        known.set(model, v);
    }
    return v;
}

/**
 * The voltages of the diagram if it is drawn in their colours now, or null. A graph can have a mode of its own
 * (electrisimColours): the previews of the template gallery.
 */
function shownVoltages(graph) {
    const now = (graph && graph.electrisimColours) || colourMode();
    if (now === 'off' || !graph || !graph.model) return null;
    const v = voltagesIn(graph.model);
    return v.studied && now === 'auto' ? null : v;
}

/** The colour of the level at which a cell is, '' to draw it black. */
export function levelInk(graph, cell) {
    const v = shownVoltages(graph);
    return v ? levelColour(v.kv.get(cell), !!canvasInk(graph)) : '';
}

/** The wires of a transformer with the colours of their levels: [[wire, colour], …]. */
export function windingInks(graph, cell) {
    const v = shownVoltages(graph);
    return ((v && v.windings.get(cell)) || []).map(([wire, kv]) => [wire, levelColour(kv, !!canvasInk(graph))]);
}

/**
 * What the colours on the diagram mean now: { title, rows: [{ colour, label, area }] }, or null when it is black.
 * area: the colour of a state, not of a line.
 */
export function diagramLegend(graph) {
    if (!graph || !graph.model) return null;
    const v = shownVoltages(graph);
    if (v) {
        const dark = !!canvasInk(graph);
        const rows = legendOf([...v.kv].filter(([cell]) => isBusbar(cell)).map(([, kv]) => kv)).map((e) => ({ colour: dark ? e.dark : e.color, label: e.label }));
        return rows.length ? { title: 'Voltage levels', rows } : null;
    }
    const { studied } = voltagesIn(graph.model);
    if (!studied) return null;
    const loading = (of) => [0, 60, 85, 100].map((p) => ({ colour: dutyColor(p), label: `${p} % ${p ? '' : of}`.trim() }));
    if (studied === 'short circuit') return { title: 'Short circuit', rows: loading('of the highest fault current, branches: of the rated current') };
    return {
        title: 'Load flow',
        rows: [
            { colour: 'green', label: '0.95 to 1.05 p.u.', area: true },
            { colour: 'orange', label: '0.90 to 0.95, 1.05 to 1.10 p.u.', area: true },
            { colour: 'red', label: 'below 0.90, above 1.10 p.u.', area: true },
            ...loading('loading')
        ]
    };
}

const analysis = new Map();

/** The colour in which a wire, busbar or drawn symbol appears instead of the black of its style; '' to leave it as it is. */
export function strokeInk(state) {
    const graph = state && state.view && state.view.graph;
    const cell = state && state.cell;
    if (!graph || !cell || !elementType(cell)) return '';
    const own = strokeOf(cell).toLowerCase();
    if (own && !/^(?:none|black|default|#000|#000000)$/.test(own)) {
        if (!analysis.has(own)) analysis.set(own, isAnalysisStroke(own));
        if (!analysis.get(own) || !voltagesIn(graph.model).studied) return '';
    }
    return levelInk(graph, cell);
}

/** Paints wires, busbars and stencils in their ink, for the screen, exports and print alike. */
export function installStrokeInk(Shape) {
    const proto = Shape && Shape.prototype;
    if (!proto || proto.electrisimStrokeInk) return;
    proto.electrisimStrokeInk = true;
    const paint = proto.paint;
    proto.paint = function () {
        const ink = strokeInk(this.state);
        this.levelInk = ink;
        if (!ink) return paint.apply(this, arguments);
        const own = this.stroke;
        this.stroke = ink;
        try {
            return paint.apply(this, arguments);
        } finally {
            this.stroke = own;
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
