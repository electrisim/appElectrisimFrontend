/**
 * Cosmetic terminal labels, IEC vector-group marks and tap changer of 2W / 3W transformers.
 * Port order matches grid export: edges[0]=hv, edges[1]=lv (2W); edges[0..2]=hv,mv,lv (3W).
 *
 * They are drawn into the symbol's own SVG, which takes the place of the plain image whenever the shape is painted
 * (installSymbolImageHook): on the screen, in exports and in print. The symbols of switches and of rotated elements
 * (symbolImage.js) and the colours of the voltage levels (diagramColours.js) get there the same way.
 */

import { installConnectionPoints, installStrokeInk, refreshInk, symbolInk, windingInks } from './diagramColours.js?v=a9c30be429';
import { installLegend, refreshLegend } from './drawingFrame.js?v=17c684fb8b';
import { installLabelSizes } from './labelSizes.js?v=cc58b53a16';
import { installNameplates } from './nameplates.js?v=36ea8937c1';
import { INK, clockHourFromDegrees, renderVectorGroupSymbols } from './transformerVectorGroupSymbol.js?v=17cc49f433';
import { adaptedImage, inInk, isSymbolFile, shapeTurn, switchImage } from './symbolImage.js?v=9e718c9c3c';

export const TERM_LABEL_ATTRS = ['term_label_0', 'term_label_1', 'term_label_2'];

export function getTermLabel(cell, index, fallback) {
    if (!cell || !cell.value || typeof cell.value.getAttribute !== 'function') {
        return fallback;
    }
    const v = cell.value.getAttribute(`term_label_${index}`);
    if (v == null || String(v).trim() === '') {
        return fallback;
    }
    return String(v).trim();
}

function isHtmlShapeNode(n) {
    return n && n.nodeType === 1 && String(n.nodeName).toUpperCase() === 'DIV';
}

/** state.style may omit shapeELXXX; fall back to the raw style string on the cell. */
function getShapeELXXXFromState(state, mxUtils) {
    let v = mxUtils && state.style && mxUtils.getValue(state.style, 'shapeELXXX', null);
    if (v) {
        return v;
    }
    const cell = state.cell;
    const s = cell && typeof cell.getStyle === 'function' ? cell.getStyle() : '';
    if (typeof s !== 'string') {
        return null;
    }
    const m = /shapeELXXX=([^;]+)/.exec(s);
    return m ? String(m[1]).trim() : null;
}

const trafoKindCache = new WeakMap();

function kindFromImageRef(ref) {
    if (ref == null || typeof ref !== 'string') {
        return null;
    }
    const lower = ref.toLowerCase();
    if (lower.indexOf('sym-3w-transformer') >= 0) {
        return 'Three Winding Transformer';
    }
    if (lower.indexOf('sym-transformer') >= 0) {
        return 'Transformer';
    }
    return null;
}

/** Programmatic inserts use image=...sym-transformer.svg; sidebar drops use shape=stencil(...) without shapeELXXX. */
function kindFromImageStyle(styleStr, state, mxUtils) {
    if (mxUtils && state.style) {
        const img = mxUtils.getValue(state.style, 'image', null);
        const k = kindFromImageRef(img);
        if (k) {
            return k;
        }
    }
    if (typeof styleStr !== 'string') {
        return null;
    }
    const m = /(?:^|;)image=([^;]+)/.exec(styleStr);
    if (!m || !m[1]) {
        return null;
    }
    let raw = m[1];
    try {
        raw = decodeURIComponent(raw);
    } catch (e) {
        /* keep raw */
    }
    return kindFromImageRef(raw);
}

function kindFromStencilStyle(styleStr) {
    if (typeof styleStr !== 'string' || styleStr.indexOf('stencil(') < 0) {
        return null;
    }
    const Graph = typeof window !== 'undefined' && window.Graph;
    if (!Graph || typeof Graph.decompress !== 'function') {
        return null;
    }
    const m = /(?:^|;)shape=stencil\(([^)]+)\)/.exec(styleStr);
    if (!m || !m[1]) {
        return null;
    }
    try {
        const xml = Graph.decompress(m[1]);
        if (typeof xml !== 'string' || xml.length < 20) {
            return null;
        }
        if (xml.indexOf('sym-3w-transformer') >= 0) {
            return 'Three Winding Transformer';
        }
        if (xml.indexOf('sym-transformer.svg') >= 0) {
            return 'Transformer';
        }
    } catch (e) {
        /* ignore */
    }
    return null;
}

/**
 * Sidebar / saved cells from the abstract electrical library use the stencil registry id on style.shape
 * (see mxStencilRegistry.addStencil in Graph.js: package + stencilName.toLowerCase()).
 */
function kindFromMxgraphShapeStyle(state, mxUtils) {
    if (!mxUtils || !state.style) {
        return null;
    }
    const shapeKey = mxUtils.getValue(state.style, 'shape', null);
    if (typeof shapeKey !== 'string') {
        return null;
    }
    const k = shapeKey.toLowerCase();
    if (k === 'mxgraph.electrical.abstract.three_winding_transformer') {
        return 'Three Winding Transformer';
    }
    if (k === 'mxgraph.electrical.abstract.transformer') {
        return 'Transformer';
    }
    /* shape=image + image=...sym-*.svg (export / grid inserts), not a registry stencil id */
    if (k === 'image') {
        const img = mxUtils.getValue(state.style, 'image', null);
        return kindFromImageRef(img);
    }
    return null;
}

/** Sidebar / stencil cells: mxShape holds the live mxStencil; no need to decompress the style string. */
function kindFromLiveStencilDesc(state) {
    const stencil = state.shape && state.shape.stencil;
    const desc = stencil && stencil.desc;
    if (!desc) {
        return null;
    }
    const mxUtils = typeof window !== 'undefined' && window.mxUtils;
    if (!mxUtils || typeof mxUtils.getXml !== 'function') {
        return null;
    }
    try {
        const xml = mxUtils.getXml(desc);
        if (typeof xml !== 'string') {
            return null;
        }
        if (xml.indexOf('sym-3w-transformer') >= 0 || xml.indexOf('name="three_winding_transformer"') >= 0) {
            return 'Three Winding Transformer';
        }
        if (xml.indexOf('sym-transformer.svg') >= 0) {
            return 'Transformer';
        }
        /* abstract.xml 2W shape: name="Transformer" w="82" (distinct from other libraries' "Transformer") */
        if (/name="Transformer"/.test(xml) && /w="82"/.test(xml) && xml.indexOf('three_winding') < 0) {
            return 'Transformer';
        }
    } catch (e) {
        /* ignore */
    }
    return null;
}

/**
 * Resolves Electrisim 2W / 3W transformer for overlay (shapeELXXX, image=, or compressed stencil).
 */
function resolveElectrisimTransformerKind(state, mxUtils) {
    const cell = state.cell;
    const styleStr = cell && typeof cell.getStyle === 'function' ? cell.getStyle() : '';

    const explicit = getShapeELXXXFromState(state, mxUtils);
    if (explicit === 'Transformer' || explicit === 'Three Winding Transformer') {
        return explicit;
    }

    const cached = trafoKindCache.get(cell);
    if (cached && cached.s === styleStr) {
        return cached.k;
    }

    let k = kindFromMxgraphShapeStyle(state, mxUtils);
    if (!k) {
        k = kindFromLiveStencilDesc(state);
    }
    if (!k) {
        k = kindFromImageStyle(styleStr, state, mxUtils);
    }
    if (!k) {
        k = kindFromStencilStyle(styleStr);
    }

    if (k) {
        trafoKindCache.set(cell, { s: styleStr, k });
    }
    return k;
}

const LABEL_SIZE = 9;

/**
 * The four transformer symbols, the same artwork as images/electrical/sym-transformer.svg (2h), sym-transformer-v.svg (2v),
 * sym-3w-transformer.svg (3h) and sym-3w-transformer-v.svg (3v); scripts/electrical-symbols.test.js compares them.
 * centers: windings [HV, LV] or [HV, MV, LV]. leads: x1, y1, x2, y2 in the same order.
 * sides: where the label of each lead stands, seen from the middle of the lead.
 */
const TRAFO_LAYOUTS = {
    '2h': {
        box: [-45, -30, 90, 58], r: 15.5, stroke: 1.4, lead: 1.2,
        centers: [{ x: -11.5, y: 0 }, { x: 11.5, y: 0 }],
        leads: [[-45, 0, -27, 0], [27, 0, 45, 0]],
        sides: [[0, -1], [0, -1]]
    },
    '2v': {
        box: [-30, -45, 60, 90], r: 15.5, stroke: 1.4, lead: 1.2,
        centers: [{ x: 0, y: -11.5 }, { x: 0, y: 11.5 }],
        leads: [[0, -45, 0, -27], [0, 27, 0, 45]],
        sides: [[1, 0], [1, 0]]
    },
    '3h': {
        box: [-47.5, -45, 95, 95], r: 15, stroke: 1.6, lead: 1.4,
        centers: [{ x: -10.5, y: -8 }, { x: 10.5, y: -8 }, { x: 0, y: 10 }],
        leads: [[-47.5, -8, -25.5, -8], [25.5, -8, 47.5, -8], [0, 25, 0, 50]],
        sides: [[0, -1], [0, -1], [1, 0]]
    },
    '3v': {
        box: [-48, -48, 96, 100], r: 15, stroke: 1.4, lead: 1.2,
        centers: [{ x: 0, y: -9 }, { x: -12, y: 11 }, { x: 12, y: 11 }],
        leads: [[0, -48, 0, -24], [-12, 26, -12, 52], [12, 26, 12, 52]],
        sides: [[1, 0], [-1, 0], [1, 0]]
    }
};
/** sym-transformer-ct.svg: the horizontal symbol with an earthed centre tap on the LV winding. */
TRAFO_LAYOUTS['2ct'] = { ...TRAFO_LAYOUTS['2h'], tap: 'M11.5 15.5V20.5M5 20.5h13M7.41 23.1h8.19M9.74 25.7h3.51' };

function escapeXml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const round = (v) => String(+v.toFixed(2));

/** Turns a mark back around its own middle, so that it stays upright when the cell is rotated or flipped. */
function upright(markup, x, y, { undo }) {
    return markup && undo ? `<g transform="translate(${round(x)} ${round(y)})${undo}translate(${round(-x)} ${round(-y)})">${markup}</g>` : markup;
}

/** The direction from the middle of the symbol to a winding. */
function outward(center, centers) {
    const x = center.x - centers.reduce((s, c) => s + c.x, 0) / centers.length;
    const y = center.y - centers.reduce((s, c) => s + c.y, 0) / centers.length;
    const len = Math.hypot(x, y) || 1;
    return { x: x / len, y: y / len };
}

/** Text of a terminal beside its lead, clear of the lead at any rotation of the cell. */
function terminalLabel(text, [x1, y1, x2, y2], [sx, sy], turn) {
    if (!text) {
        return '';
    }
    const onScreen = Math.atan2(sy, sx) + turn.angle * Math.PI / 180;
    const halfWidth = 0.31 * LABEL_SIZE * text.length;
    const gap = Math.abs(Math.cos(onScreen)) * halfWidth + Math.abs(Math.sin(onScreen)) * 0.36 * LABEL_SIZE + 3;
    const x = (x1 + x2) / 2 + sx * gap;
    const y = (y1 + y2) / 2 + sy * gap;
    return upright(`<text x="${round(x)}" y="${round(y + 0.36 * LABEL_SIZE)}" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" ` +
        `font-size="${LABEL_SIZE}" fill="${INK}">${escapeXml(text)}</text>`, x, y, turn);
}

/** IEC 60617 tap-changer mark: a thin arrow across the tapped winding, pointing up-right. */
function renderTapArrow(center, r) {
    const [x1, y1] = [center.x - 0.95 * r, center.y + 0.95 * r];
    const [x2, y2] = [center.x + 1.08 * r, center.y - 1.08 * r];
    return `<path class="electrisim-tap-arrow" fill="none" stroke="${INK}" stroke-width="1.1" ` +
        `d="M${round(x1)} ${round(y1)}L${round(x2)} ${round(y2)}M${round(x2 - 5.2)} ${round(y2 + 1.6)}L${round(x2)} ${round(y2)}L${round(x2 - 1.6)} ${round(y2 + 5.2)}"/>`;
}

/**
 * Winding index (into TRAFO_LAYOUTS centers) that carries the tap changer, or -1 when the
 * transformer has no usable tap range. 2W: [hv, lv]; 3W: [hv, mv, lv].
 */
export function getTapWindingIndex(cell, threeWinding) {
    const num = (name) => {
        const v = parseFloat(getCellAttr(cell, name));
        return Number.isFinite(v) ? v : NaN;
    };
    const tapMin = num('tap_min');
    const tapMax = num('tap_max');
    const step = num('tap_step_percent');
    if (!(tapMax > tapMin) || !(Math.abs(step) > 0)) {
        return -1;
    }
    const sides = threeWinding ? ['hv', 'mv', 'lv'] : ['hv', 'lv'];
    const side = getCellAttr(cell, 'tap_side').toLowerCase() || 'hv';
    return sides.indexOf(side);
}

function getCellAttr(cell, name) {
    if (!cell || !cell.value || typeof cell.value.getAttribute !== 'function') {
        return '';
    }
    const v = cell.value.getAttribute(name);
    return v == null ? '' : String(v).trim();
}

/**
 * Full transformer SVG (circles, leads, terminal labels, vector-group marks).
 * `which` is 2h, 2v, 2ct, 3h, or 3v; `turn` that of the shape (shapeTurn); `inks` the colours of the windings, if they
 * differ. Used by the canvas painter and by visual checks.
 */
export function renderTransformerSymbolSvg(which, labels, vectorGroup, fallbackClocks, tapIndex = -1, turn = { angle: 0, undo: '' }, inks = null) {
    const { box, r, stroke, lead, centers, leads, sides, tap = '' } = TRAFO_LAYOUTS[which] || TRAFO_LAYOUTS['2h'];
    // The marks stand in the part of the circle that the other windings leave free.
    const marks = centers.map((c) => {
        const out = outward(c, centers);
        return { x: c.x + 4 * out.x, y: c.y + 4 * out.y };
    });
    const symbols = renderVectorGroupSymbols(vectorGroup, marks, fallbackClocks);
    const all = centers.map((_, i) => i);
    /** The given windings: circles, leads, marks, the arrow of the tap changer, labels. */
    const draw = (windings) => {
        const tapped = windings.includes(tapIndex) && centers[tapIndex];
        return `<g fill="none" stroke="${INK}" stroke-width="${stroke}">` +
            windings.map((i) => `<circle cx="${centers[i].x}" cy="${centers[i].y}" r="${r}"/>`).join('') +
            `<path stroke-width="${lead}" d="${windings.map((i) => leads[i]).map(([x1, y1, x2, y2]) => `M${x1} ${y1}L${x2} ${y2}`).join('')}${windings.includes(1) ? tap : ''}"/></g>` +
            windings.map((i) => upright(symbols[i], marks[i].x, marks[i].y, turn)).join('') +
            (tapped ? upright(renderTapArrow(tapped, r), tapped.x, tapped.y, turn) : '') +
            windings.map((i) => terminalLabel(labels[i], leads[i], sides[i], turn)).join('');
    };
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box.join(' ')}" width="${box[2]}" height="${box[3]}">` +
        (inks && new Set(inks).size > 1 ? all.map((i) => inInk(draw([i]), inks[i])).join('') : inInk(draw(all), inks && inks[0])) + '</svg>';
}

const imageCache = new Map();

/** The symbol of a transformer as a data URI. Large networks repeat a few variants, so they are kept. */
function transformerSvgUri(...args) {
    const key = JSON.stringify(args);
    let uri = imageCache.get(key);
    if (!uri) {
        if (imageCache.size > 500) {
            imageCache.clear();
        }
        uri = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(renderTransformerSymbolSvg(...args));
        imageCache.set(key, uri);
    }
    return uri;
}

/** True when the cell uses the vertical winding asset (not merely rotation on a horizontal SVG). */
function isVerticalTwoWindingTrafo(state, mxUtils) {
    const styleStr = state.cell && typeof state.cell.getStyle === 'function'
        ? String(state.cell.getStyle() || '')
        : '';
    const img = mxUtils && state.style ? String(mxUtils.getValue(state.style, 'image', '') || '') : '';
    // Important: do NOT treat rotation=90 as vertical here. That rotates the *horizontal*
    // asset; painting the vertical template as well double-orients and stretches the circles.
    return (/sym-transformer-v/i.test(styleStr) || /sym-transformer-v/i.test(img))
        && !/sym-3w-transformer/i.test(styleStr)
        && !/sym-3w-transformer/i.test(img);
}

/** The split-phase transformer with an earthed centre tap (OpenDSS). */
function isCentreTapTrafo(state, mxUtils) {
    return /sym-transformer-ct/i.test(String(mxUtils.getValue(state.style, 'image', '') || ''));
}

function isVerticalThreeWindingTrafo(state, mxUtils) {
    const styleStr = state.cell && typeof state.cell.getStyle === 'function'
        ? String(state.cell.getStyle() || '')
        : '';
    const img = mxUtils && state.style ? String(mxUtils.getValue(state.style, 'image', '') || '') : '';
    return /sym-3w-transformer-v/i.test(styleStr) || /sym-3w-transformer-v/i.test(img);
}

const XLINK_NS = 'http://www.w3.org/1999/xlink';
const TRUE_VALUES = ['true', '1', 'yes', 'on'];

/** True when a shunt reactor has a step controller (DiscreteShuntController or Line P → step). */
export function isShuntTapControlled(cell) {
    return ['discrete_shunt_control', 'line_flow_step_control']
        .some((name) => TRUE_VALUES.includes(getCellAttr(cell, name).toLowerCase()));
}

/**
 * The same arrow across a shunt reactor whose steps are controlled. Shunt reactors use the choke stencil, so it is
 * drawn together with the stencil.
 */
function installShuntTapArrowHook() {
    const Stencil = resolveDrawioClass('mxStencil');
    if (!Stencil || Stencil.prototype.__electrisimShuntTapArrow) {
        return;
    }
    Stencil.prototype.__electrisimShuntTapArrow = true;
    const drawShape = Stencil.prototype.drawShape;
    Stencil.prototype.drawShape = function (canvas, shape, x, y, w, h) {
        drawShape.apply(this, arguments);
        const cell = shape && shape.state && shape.state.cell;
        if (!cell || !shape.style || shape.style.shapeELXXX !== 'Shunt Reactor') {
            return;
        }
        shape.tapArrow = isShuntTapControlled(cell);
        if (shape.tapArrow) {
            const k = 0.55 * Math.min(w, h / 2);
            const [tipX, tipY] = [x + w / 2 + k, y + 0.46 * h - k];     // the arc is around 0.46 h
            canvas.begin();
            canvas.moveTo(tipX - 2 * k, tipY + 2 * k);
            canvas.lineTo(tipX, tipY);
            canvas.moveTo(tipX - 0.34 * k, tipY + 0.1 * k);
            canvas.lineTo(tipX, tipY);
            canvas.lineTo(tipX - 0.1 * k, tipY + 0.34 * k);
            canvas.stroke();
        }
    };
}

/**
 * The colours of the windings: that of the wire at each terminal, or ink without one.
 * A wire ends at a terminal by its style (exitX, entryX: parts of the unturned cell) or where it is drawn.
 */
export function inksOfWindings(state, which, turn, ink) {
    const { box, leads } = TRAFO_LAYOUTS[which];
    const pins = leads.map(([x1, y1, x2, y2]) => (Math.hypot(x1, y1) > Math.hypot(x2, y2) ? [x1, y1] : [x2, y2])).map(([x, y]) => [(x - box[0]) / box[2], (y - box[1]) / box[3]]);
    const inks = pins.map(() => ink);
    windingInks(state.view.graph, state.cell).forEach(([wire, colour]) => {
        const out = wire.source === state.cell;
        const at = ['X', 'Y'].map((axis) => parseFloat((new RegExp(`(?:^|;)${out ? 'exit' : 'entry'}${axis}=([^;]*)`).exec(wire.style || '') || [])[1]));
        if (!at.every(Number.isFinite)) {
            const points = (state.view.getState(wire) || {}).absolutePoints;
            const end = points && points[out ? 0 : points.length - 1];
            if (!end) return;
            const angle = -turn.angle * Math.PI / 180;
            const [dx, dy] = [end.x - state.getCenterX(), end.y - state.getCenterY()];
            at[0] = 0.5 + (dx * Math.cos(angle) - dy * Math.sin(angle)) / state.width;
            at[1] = 0.5 + (dx * Math.sin(angle) + dy * Math.cos(angle)) / state.height;
        }
        const far = pins.map(([x, y]) => Math.hypot(x - at[0], y - at[1]));
        inks[far.indexOf(Math.min(...far))] = colour || ink;
    });
    return inks;
}

/** The symbol of a transformer with its labels, winding marks and tap changer as a data URI, or null for other cells. */
function transformerImage(state, mxUtils, turn, ink) {
    const trafoKind = resolveElectrisimTransformerKind(state, mxUtils);
    if (trafoKind !== 'Transformer' && trafoKind !== 'Three Winding Transformer') {
        return null;
    }
    const cell = state.cell;
    const threeWinding = trafoKind === 'Three Winding Transformer';
    let which, labels, fallbackClocks;
    if (threeWinding) {
        which = isVerticalThreeWindingTrafo(state, mxUtils) ? '3v' : '3h';
        labels = [getTermLabel(cell, 0, 'HV'), getTermLabel(cell, 1, 'MV'), getTermLabel(cell, 2, 'LV')];
        fallbackClocks = [
            0,
            clockHourFromDegrees(getCellAttr(cell, 'shift_mv_degree')),
            clockHourFromDegrees(getCellAttr(cell, 'shift_lv_degree'))
        ];
    } else {
        which = isVerticalTwoWindingTrafo(state, mxUtils) ? '2v' : isCentreTapTrafo(state, mxUtils) ? '2ct' : '2h';
        labels = [getTermLabel(cell, 0, 'HV'), getTermLabel(cell, 1, 'LV')];
        fallbackClocks = [0, clockHourFromDegrees(getCellAttr(cell, 'shift_degree'))];
    }
    return transformerSvgUri(which, labels, getCellAttr(cell, 'vector_group'), fallbackClocks, getTapWindingIndex(cell, threeWinding), turn, inksOfWindings(state, which, turn, ink));
}

/** What to paint instead of the plain image of a shape, or null to keep it. */
function symbolImage(shape) {
    const mxUtils = typeof window !== 'undefined' && window.mxUtils;
    const state = shape.state;
    if (!state || !state.cell || !state.cell.vertex || !state.style || !mxUtils || !mxUtils.getValue) {
        return null;
    }
    const graph = state.view && state.view.graph;
    if (state.style.previewSymbol || (graph && graph.plainSymbols)) {
        return null; // drawn for the small scale of the gallery (boldSymbolStyle in templateGallery.js) or the palette
    }
    const turn = shapeTurn(shape);
    const ink = symbolInk(graph, state.cell);
    const transformer = transformerImage(state, mxUtils, turn, ink);
    if (transformer) {
        return transformer;
    }
    const file = switchImage(state.cell, shape.image);
    return adaptedImage(file || shape.image, { undo: turn.undo, ink }, () => shape.node && shape.redraw()) || file;
}

/** Brings a painted shape up to date: values and voltages can change without a new paint. */
function paintTransformerTerminalLabels(state) {
    if (!state || !state.cell || !state.shape) {
        return;
    }
    refreshInk(state);
    const model = state.view && state.view.graph && state.view.graph.getModel();
    if (!model || !model.isVertex(state.cell)) {
        return;
    }
    const mxUtils = typeof window !== 'undefined' && window.mxUtils;
    if (!mxUtils || !mxUtils.getValue) {
        return;
    }
    if (getShapeELXXXFromState(state, mxUtils) === 'Shunt Reactor') {
        // The arrow comes and goes with the control of the steps (tapArrow: as painted, see installShuntTapArrowHook).
        const painted = state.shape.tapArrow;
        if (painted !== undefined && painted !== isShuntTapControlled(state.cell)) {
            state.shape.redraw();
        }
        return;
    }
    const host = state.shape.node;
    const src = host && symbolImage(state.shape);
    if (!src) {
        return;
    }
    if (state.sketch && state.sketch.image && state.sketch.image !== src) {
        state.shape.redraw(); // it is in the picture of a large diagram (overviewPicture.js)
        return;
    }

    if (isHtmlShapeNode(host)) {
        const img = host.querySelector('img');
        if (img && img.getAttribute('src') !== src) {
            img.src = src;
        }
    } else {
        const img = host.querySelector('image');
        const now = img && (img.getAttribute('href') || img.getAttributeNS(XLINK_NS, 'href') || '');
        if (img && !now.endsWith(src)) {
            img.setAttribute('href', src);
            try { img.setAttributeNS(XLINK_NS, 'xlink:href', src); } catch (_) {}
        }
    }
}

/**
 * Paints symbolImage() instead of the image in the cell style, for the screen, exports and print alike, and puts the
 * symbols on the same half pixel as the wires, so that leads and wires are one line.
 */
function installSymbolImageHook() {
    const Shape = resolveDrawioClass('mxShape');
    const Image = resolveDrawioClass('mxImageShape');
    if (!Shape || !Image || Image.prototype.__electrisimSymbols) {
        return;
    }
    const proto = Image.prototype;
    proto.__electrisimSymbols = true;
    const screenOffset = proto.getSvgScreenOffset;
    proto.getSvgScreenOffset = function () {
        return (isSymbolFile(this.image) ? Shape.prototype.getSvgScreenOffset : screenOffset).call(this);
    };
    ['paintVertexShape', 'redrawHtmlShape'].forEach((name) => {
        const paint = proto[name];
        proto[name] = function (canvas) {
            const plain = this.image;
            const offset = canvas && isSymbolFile(plain) ? canvas.imageOffset : 0;
            this.image = symbolImage(this) || plain;
            if (offset) {
                canvas.imageOffset = 0;
            }
            try {
                return paint.apply(this, arguments);
            } finally {
                this.image = plain;
                if (offset) {
                    canvas.imageOffset = offset;
                }
            }
        };
    });
}

let installed = false;
let installRetries = 0;
const MAX_INSTALL_RETRIES = 80;
let validateHookRetries = 0;
const MAX_VALIDATE_HOOK_RETRIES = 80;

function installTrafoValidateSweepHook() {
    if (typeof window === 'undefined' || window.__electrisimTrafoValidateHooked) {
        return;
    }
    const V = resolveDrawioClass('mxGraphView');
    if (!V || !V.prototype || !V.prototype.validate) {
        if (validateHookRetries < MAX_VALIDATE_HOOK_RETRIES) {
            validateHookRetries++;
            setTimeout(installTrafoValidateSweepHook, 250);
        }
        return;
    }
    window.__electrisimTrafoValidateHooked = true;
    const origValidate = V.prototype.validate;
    V.prototype.validate = function () {
        origValidate.apply(this, arguments);
        const view = this;
        const fn = window.__electrisimPaintTrafoLabels;
        // A zoom of a large diagram changes no value; hidden cells are brought up to date when they are drawn (largeDiagrams.js)
        if (view.onlyScaled || !fn || !view.states || typeof view.states.visit !== 'function') {
            return;
        }
        if (view.__electrisimTrafoRaf != null) {
            cancelAnimationFrame(view.__electrisimTrafoRaf);
        }
        view.__electrisimTrafoRaf = requestAnimationFrame(function () {
            view.__electrisimTrafoRaf = null;
            try {
                view.states.visit(function (_id, st) {
                    if (st && st.shape && (!st.late || st.sketch)) {
                        fn(st);
                        refreshLegend(st);
                    }
                });
            } catch (err) {
                if (typeof console !== 'undefined' && console.warn) {
                    console.warn('transformerTerminalLabels (validate sweep):', err);
                }
            }
        });
    };
}

function globalRoot() {
    return typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null;
}

/** ES modules do not see bare mx*; bridge script sets __drawio_mxShape on globalThis. */
function resolveDrawioClass(name) {
    const g = globalRoot();
    const bridged = g && g['__drawio_' + name];
    if (typeof bridged === 'function') {
        return bridged;
    }
    if (g && typeof g[name] === 'function') {
        return g[name];
    }
    try {
        const v = (0, eval)('typeof ' + name + ' !== "undefined" ? ' + name + ' : null');
        return typeof v === 'function' ? v : null;
    } catch (e) {
        return null;
    }
}

function scheduleGraphRefreshForTrafoLabels() {
    function tryRefresh() {
        try {
            const ed =
                (window.App && window.App.main && window.App.main.editor) ||
                (window.App && window.App._instance && window.App._instance.editor);
            const graph = ed && ed.graph;
            if (graph && typeof graph.refresh === 'function') {
                graph.refresh();
                return true;
            }
        } catch (e) {
            /* ignore */
        }
        return false;
    }
    if (!tryRefresh()) {
        setTimeout(tryRefresh, 400);
        setTimeout(tryRefresh, 2000);
    }
}

/**
 * Hook mxShape.redraw (primary) and mxCellRenderer.redraw (backup). Stencil vertices rebuild DOM inside shape.redraw().
 * Globals: use drawioGlobalsBridge.js + __drawio_* on globalThis.
 */
export function installTransformerTerminalLabelOverlay() {
    if (typeof window !== 'undefined') {
        window.__electrisimPaintTrafoLabels = paintTransformerTerminalLabels;
    }
    installStrokeInk(resolveDrawioClass('mxShape'));
    installConnectionPoints(resolveDrawioClass('mxConnector'));
    installLegend(resolveDrawioClass('Graph'));
    installNameplates(resolveDrawioClass('Graph'));
    installLabelSizes(resolveDrawioClass('mxText'));
    installSymbolImageHook();
    installShuntTapArrowHook();
    installTrafoValidateSweepHook();
    if (installed) {
        return;
    }
    if (typeof window !== 'undefined' && window.__electrisimTrafoRedrawHooked) {
        installed = true;
        scheduleGraphRefreshForTrafoLabels();
        return;
    }
    const S = resolveDrawioClass('mxShape');
    const R = resolveDrawioClass('mxCellRenderer');
    if (!S || !S.prototype || !S.prototype.redraw || !R || !R.prototype || !R.prototype.redraw) {
        if (installRetries < MAX_INSTALL_RETRIES) {
            installRetries++;
            setTimeout(installTransformerTerminalLabelOverlay, 250);
        }
        return;
    }
    installed = true;

    const origShapeRedraw = S.prototype.redraw;
    S.prototype.redraw = function () {
        origShapeRedraw.apply(this, arguments);
        try {
            if (this.state) {
                paintTransformerTerminalLabels(this.state);
            }
        } catch (err) {
            if (typeof console !== 'undefined' && console.warn) {
                console.warn('transformerTerminalLabels (mxShape):', err);
            }
        }
    };

    const origCellRedraw = R.prototype.redraw;
    R.prototype.redraw = function (state, force, rendering) {
        origCellRedraw.apply(this, arguments);
        try {
            if (state) {
                paintTransformerTerminalLabels(state);
            }
        } catch (err) {
            if (typeof console !== 'undefined' && console.warn) {
                console.warn('transformerTerminalLabels (mxCellRenderer):', err);
            }
        }
    };

    installModelChangeListener();
    scheduleGraphRefreshForTrafoLabels();
}

/**
 * Listen for mxGraphModel changes so that when a dialog writes new term_label_* values,
 * the shape redraws immediately instead of waiting for a zoom/pan event.
 */
function installModelChangeListener() {
    if (typeof window === 'undefined' || window.__electrisimTrafoModelListenerInstalled) {
        return;
    }
    function tryInstall() {
        try {
            const ed =
                (window.App && window.App.main && window.App.main.editor) ||
                (window.App && window.App._instance && window.App._instance.editor);
            const graph = ed && ed.graph;
            if (!graph || !graph.getModel || !graph.getView) {
                return false;
            }
            const model = graph.getModel();
            const mxEvent = window.mxEvent;
            if (!model || !mxEvent || typeof model.addListener !== 'function') {
                return false;
            }
            window.__electrisimTrafoModelListenerInstalled = true;
            model.addListener(mxEvent.CHANGE, function (_sender, evt) {
                const changes = evt.getProperty('edit').changes;
                if (!changes) {
                    return;
                }
                for (let i = 0; i < changes.length; i++) {
                    const ch = changes[i];
                    const cell = ch.cell;
                    if (!cell) {
                        continue;
                    }
                    const state = graph.getView().getState(cell);
                    if (state && state.shape && typeof state.shape.redraw === 'function') {
                        try {
                            state.shape.redraw();
                        } catch (_) { /* ignore */ }
                    }
                }
            });
            return true;
        } catch (e) {
            return false;
        }
    }
    if (!tryInstall()) {
        setTimeout(tryInstall, 500);
        setTimeout(tryInstall, 2000);
    }
}

(function bootstrapTransformerTerminalLabelOverlay() {
    if (typeof window === 'undefined') {
        return;
    }
    const run = () => installTransformerTerminalLabelOverlay();
    if (typeof queueMicrotask === 'function') {
        queueMicrotask(run);
    } else {
        setTimeout(run, 0);
    }
})();
