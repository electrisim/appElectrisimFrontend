/**
 * Selecting and pointing at elements of the network, as in a tool for networks and not for drawings: a symbol keeps its
 * size and turns in right angles, a busbar is pulled at its ends, only the nearest place for a wire is marked, and no
 * arrows offer copies of an element. Texts and drawn shapes keep what the editor has. (The size of a symbol can still be
 * entered in the panel, Arrange.)
 */
import { isBar, kindOf, turnOf } from './networkCells.js?v=26063fe5fe';

const BLUE = '#2563eb';
const GREEN = '#16a34a';
const isNetwork = (cell) => /^(?:bus|dcbus|switch|element)$/.test(kindOf(cell) || '');

/** The handles by which something is made larger, counted from the upper left: those at the ends of a busbar. */
const endsOf = (bar) => (bar.geometry.width >= bar.geometry.height ? [3, 4] : [1, 6]);

function installHandles() {
    const proto = mxVertexHandler.prototype;
    if (proto.electrisimHandles) return;
    proto.electrisimHandles = true;
    const { createSelectionShape, getSelectionBounds, isRotationHandleVisible, isSizerVisible, rotateVertex } = proto;
    proto.isSizerVisible = function (index) {
        const { cell } = this.state;
        if (index >= 0 && index < 8 && isNetwork(cell)) return isBar(cell) && endsOf(cell).includes(index);
        return isSizerVisible.apply(this, arguments);
    };
    proto.isRotationHandleVisible = function () {
        return isRotationHandleVisible.apply(this, arguments) && !isBar(this.state.cell);
    };
    proto.createSelectionShape = function () {
        const shape = createSelectionShape.apply(this, arguments);
        if (isNetwork(this.state.cell)) Object.assign(shape, { stroke: BLUE, fill: BLUE, fillOpacity: 7, isDashed: false, isRounded: true });
        return shape;
    };
    proto.getSelectionBounds = function (state) {
        const bounds = getSelectionBounds.apply(this, arguments);
        if (isBar(state.cell)) bounds.grow(2);
        return bounds;
    };
    proto.rotateVertex = function (me) {
        rotateVertex.apply(this, arguments);
        if (!isNetwork(this.state.cell) || mxEvent.isAltDown(me.getEvent())) return;
        this.currentAlpha = Math.round(this.currentAlpha / 90) * 90;
        this.selectionBorder.rotation = this.currentAlpha;
        this.selectionBorder.redraw();
    };
}

const picture = (size, inner) => new mxImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${inner}</svg>`)}`, size, size);

/** Where a wire can begin or end: a ring at each terminal of an element, on a busbar only the place under the pointer. */
function installConnectionMarks(graph) {
    const { constraintHandler } = graph.connectionHandler || {};
    if (!constraintHandler) return;
    const terminal = picture(7, `<circle cx="3.5" cy="3.5" r="2.5" fill="#fff" stroke="${GREEN}" stroke-width="1.4"/>`);
    const hidden = picture(5, '');
    mxConstants.HIGHLIGHT_SIZE = 2;
    for (const handler of [constraintHandler, mxConstraintHandler.prototype]) {
        const { getImageForConstraint } = handler;
        handler.getImageForConstraint = function (state) {
            if (state && isBar(state.cell)) return hidden;
            return state && isNetwork(state.cell) ? terminal : getImageForConstraint.apply(this, arguments);
        };
        handler.createHighlightShape = () => new mxEllipse(null, '#ffffff', GREEN, 2);
        if (Object.prototype.hasOwnProperty.call(handler, 'electrisimMarks')) break;
        handler.electrisimMarks = true;
    }
}

/** Turning an element, by Ctrl+R or the menu, keeps its box and turns the symbol: its terminals go with it. */
function installTurning(graph) {
    const { turnShapes } = graph;
    graph.turnShapes = function (cells, backwards) {
        const own = cells.filter((cell) => isNetwork(cell) && !isBar(cell));
        const others = cells.filter((cell) => !own.includes(cell));
        graph.model.beginUpdate();
        try {
            own.forEach((cell) => graph.setCellStyles('rotation', String((turnOf(cell) + (backwards ? 270 : 90)) % 360), [cell]));
            const turned = others.length ? turnShapes.call(this, others, backwards) : [];
            return [...own, ...turned];
        } finally {
            graph.model.endUpdate();
        }
    };
}

export function installSelectionLook(ui) {
    const { graph } = ui.editor;
    if (graph.electrisimSelectionLook) return;
    graph.electrisimSelectionLook = true;
    installHandles();
    installConnectionMarks(graph);
    installTurning(graph);
    if (ui.hoverIcons) {
        const { getState } = ui.hoverIcons;
        ui.hoverIcons.getState = function () {
            const state = getState.apply(this, arguments);
            return state && isNetwork(state.cell) ? null : state;
        };
    }
}
