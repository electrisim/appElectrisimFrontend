/**
 * Marks the busbars at which a short circuit was calculated: flashes at the end of the busbar, one for each phase of the
 * fault, where no name, wire or figure is. When every busbar of the diagram was calculated, none is marked: all of them
 * show their current. Cleared at the start of the next study of any type.
 */
import { isBusbar } from './voltageLevels.js?v=a25dcbf8f5';

export const FAULT_MARKER_SHAPE = 'FaultMarker';

const FLASH = { w: 9, h: 15, gap: 1 };
const AWAY = 4; // from the end of the busbar

/** 3ph → 3 flashes, 2ph → 2, 1ph → 1. Unknown studies stay at three-phase. */
export function faultMarkerCount(faultType) {
    const t = String(faultType || '').trim().toLowerCase().replace(/\s+/g, '');
    if (t === '1ph' || t === '1' || t === 'slg' || t === 'lg' || t.includes('single')) return 1;
    if (t === '2ph' || t === '2' || t === 'll' || t.includes('two')) return 2;
    return 3;
}

const sizeOf = (count) => ({ w: count * FLASH.w + (count - 1) * FLASH.gap, h: FLASH.h });

function markerStyle(count) {
    const { w, h } = sizeOf(count);
    const flashes = Array.from({ length: count }, (_, i) =>
        `<path transform="translate(${i * (FLASH.w + FLASH.gap)},0)" fill="#b8101c" d="M5.4 0L.6 8.3h3.3L2.6 15 8.6 6.2H5.1L7 0z"/>`).join('');
    const image = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">${flashes}</svg>`)}`;
    return [
        `shapeELXXX=${FAULT_MARKER_SHAPE}`, 'shape=image', `image=${image}`, 'aspect=fixed', 'fillColor=none', 'strokeColor=none', 'connectable=0',
        'editable=0', 'movable=0', 'resizable=0', 'rotatable=0', 'deletable=0', 'cloneable=0', 'selectable=0'
    ].join(';');
}

export function isFaultMarkerCell(cell) {
    if (!cell) return false;
    const style = cell.style || (typeof cell.getStyle === 'function' ? cell.getStyle() : '') || '';
    return String(style).includes(`shapeELXXX=${FAULT_MARKER_SHAPE}`);
}

export function isFaultMarkerStyle(style) {
    return !!style && String(style).includes(`shapeELXXX=${FAULT_MARKER_SHAPE}`);
}

function resolveGraph(graph) {
    if (graph && typeof graph.getModel === 'function') return graph;
    try {
        const app = typeof window !== 'undefined' ? window.App : null;
        return app?._editorUi?.editor?.graph
            || app?.editor?.graph
            || app?._instance?.editor?.graph
            || app?.main?.editor?.graph
            || null;
    } catch (e) {
        return null;
    }
}

function listModelCells(graph) {
    const model = graph.getModel();
    if (typeof model.getDescendants === 'function') {
        return model.getDescendants() || [];
    }
    return Object.values(model.cells || {});
}

export function clearFaultLocationMarkers(graph) {
    const g = resolveGraph(graph);
    if (!g?.getModel) return 0;
    const model = g.getModel();
    const toRemove = listModelCells(g).filter(isFaultMarkerCell);
    if (!toRemove.length) return 0;
    const alreadyUpdating = typeof model.updateLevel === 'number' && model.updateLevel > 0;
    if (!alreadyUpdating) model.beginUpdate();
    try {
        toRemove.forEach((cell) => {
            try {
                model.remove(cell);
            } catch (e) { /* ignore */ }
        });
    } finally {
        if (!alreadyUpdating) model.endUpdate();
    }
    return toRemove.length;
}

/** Everything that is drawn beside a busbar: the boxes of elements, texts and wires, without the zoom. */
function drawnBoxes(graph, bus) {
    const { view } = graph;
    const { scale, translate } = view;
    const boxes = [];
    const add = (r) => r && boxes.push({ x: r.x / scale - translate.x, y: r.y / scale - translate.y, w: r.width / scale, h: r.height / scale });
    listModelCells(graph).forEach((cell) => {
        const state = view.getState && view.getState(cell);
        if (!state || (!cell.vertex && !cell.edge)) return;
        if (cell.edge) {
            const points = (state.absolutePoints || []).filter(Boolean);
            points.slice(1).forEach((q, k) => add({ x: Math.min(points[k].x, q.x), y: Math.min(points[k].y, q.y), width: Math.abs(points[k].x - q.x), height: Math.abs(points[k].y - q.y) }));
        } else if (cell !== bus && !isFrame(cell)) add(state);
        add(state.text && state.text.boundingBox);
    });
    return boxes;
}

/** A frame or a coloured field behind the network is no obstacle. */
const isFrame = (cell) => !/shapeELXXX=|^text|;text;/.test(cell.style || '') && !!cell.geometry && cell.geometry.width * cell.geometry.height > 40000;

/** The place of a marker: at the right end of a busbar, the left one or above it; upright ones at the top or the bottom. */
function placeAt(graph, bus, size) {
    const geo = graph.getModel().getGeometry(bus);
    const upright = geo.height > geo.width;
    const places = upright
        ? [[0.5, 0, -size.w / 2, -size.h - AWAY], [0.5, 1, -size.w / 2, AWAY]]
        : [[1, 0.5, AWAY, -size.h / 2], [0, 0.5, -size.w - AWAY, -size.h / 2], [0.75, 0, -size.w / 2, -size.h - AWAY], [0.25, 0, -size.w / 2, -size.h - AWAY]];
    const state = graph.view && graph.view.getState && graph.view.getState(bus);
    if (!state || !graph.view.translate) return places[0];
    const { scale, translate } = graph.view;
    const [x, y, w, h] = [state.x / scale - translate.x, state.y / scale - translate.y, state.width / scale, state.height / scale];
    const taken = drawnBoxes(graph, bus);
    const isFree = ([fx, fy, dx, dy]) => {
        const [left, top] = [x + fx * w + dx, y + fy * h + dy];
        return !taken.some((b) => b.x < left + size.w && left < b.x + b.w && b.y < top + size.h && top < b.y + b.h);
    };
    return places.find(isFree) || places[0];
}

function insertMarkerOnBus(graph, bus, faultType) {
    const model = graph.getModel();
    const count = faultMarkerCount(faultType);
    const size = sizeOf(count);
    const [x, y, dx, dy] = placeAt(graph, bus, size);
    const marker = graph.insertVertex(bus, null, '', x, y, size.w, size.h, markerStyle(count), true);
    if (!marker) return null;
    const geo = model.getGeometry(marker);
    if (geo) {
        Object.assign(geo, { relative: true, x, y });
        if (typeof mxPoint !== 'undefined') geo.offset = new mxPoint(dx, dy);
        model.setGeometry(marker, geo);
    }
    return marker;
}

/**
 * Marks each of these busbars after clearing the markers there were; none when they are all the busbars of the diagram.
 * faultType: "3ph" draws three flashes, "2ph" two, "1ph" one.
 */
export function placeFaultLocationMarkers(graph, busCells, faultType) {
    const g = resolveGraph(graph);
    if (!g?.getModel) return 0;
    clearFaultLocationMarkers(g);
    const buses = [...new Set((Array.isArray(busCells) ? busCells : []).filter(Boolean))];
    const all = listModelCells(g).filter(isBusbar);
    if (!buses.length || (buses.length > 1 && all.every((bus) => buses.includes(bus)))) return 0;
    const model = g.getModel();
    const alreadyUpdating = typeof model.updateLevel === 'number' && model.updateLevel > 0;
    if (!alreadyUpdating) model.beginUpdate();
    try {
        return buses.filter((bus) => insertMarkerOnBus(g, bus, faultType)).length;
    } finally {
        if (!alreadyUpdating) model.endUpdate();
    }
}

/**
 * Resolve result-row buses and mark them as the short-circuit fault locations.
 */
export function placeFaultMarkersForScRows(graph, rows, resolveRow, faultType) {
    const g = resolveGraph(graph);
    if (!g) return 0;
    const buses = [];
    (Array.isArray(rows) ? rows : []).forEach((row) => {
        try {
            const cell = resolveRow ? resolveRow(row) : null;
            if (cell) buses.push(cell);
        } catch (e) { /* skip unmatched */ }
    });
    return placeFaultLocationMarkers(g, buses, faultType);
}

if (typeof window !== 'undefined') {
    window.clearFaultLocationMarkers = clearFaultLocationMarkers;
    window.placeFaultLocationMarkers = placeFaultLocationMarkers;
}
