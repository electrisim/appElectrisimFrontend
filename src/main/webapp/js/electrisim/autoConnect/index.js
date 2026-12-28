/**
 * Connects elements where they are put, as in ETAP and PowerFactory: dropped at a busbar they hang from it with a
 * straight wire, a transformer or a line between two busbars joins them, a busbar takes the open terminals above and
 * below it or divides a line, a switch goes into a wire. Voltages that are not entered yet follow from the other end of
 * the wire. Afterwards the wires stay straight when something is moved.
 *
 * Part of the Connection Lock (connectionLock.js); with Alt held down an element stays where it is dropped.
 */
import { attribute, boxOf, isBar, kindOf, levelBar, terminalsIn, typeOf, wiresOf } from '../utils/networkCells.js?v=2283694c7e';
import { enteredVoltage, spreadVoltages } from '../utils/voltageFill.js?v=0336d1d902';
import { placeFor } from './clickToAdd.js?v=8217359b7e';
import { installCopies, renameCopies } from './copies.js?v=88755897f9';
import { attach, numbered, planFor, told } from './plans.js?v=9189c7bf5d';
import { lineOf } from './rules.js?v=181acf5847';
import { survey } from './scene.js?v=7cfd68fb99';
import { followMoves, installLiveWires, straighten } from './straightWires.js?v=d9c5272298';

const settings = new WeakMap(); // graph -> { isOn, preview, done }
const isAlt = (evt) => !!(evt && mxEvent.isAltDown(evt));
const isNetwork = (cell) => !!(cell && kindOf(cell) !== 'other' && cell.value && cell.value.setAttribute);

/** Whether a cell can be connected by putting it somewhere: a line, a busbar, an element or switch. */
const attachable = (cell) => !!(cell && cell.geometry && (cell.edge ? typeOf(cell) === 'Line' : !cell.geometry.relative && (isBar(cell) || terminalsIn(cell))));

/* ------------------------------------------------------------------ preview while dragging */

/** Shows where a dragged element will be connected: the wires, the busbars, and what a busbar grows by. */
class Preview {
    constructor(graph) {
        this.graph = graph;
        this.lines = [];
    }

    line(x, y, w, h) {
        const { scale, translate } = this.graph.view;
        const node = document.createElement('div');
        node.className = 'esim-attach-line';
        const [wide, high] = [Math.max(w ? 1 : 2, w * scale), Math.max(h ? 1 : 4, h * scale)];
        node.style.cssText = 'position:absolute;z-index:3;pointer-events:none;background:#16a34a;'
            + `left:${(x + translate.x) * scale - (w ? 0 : 1)}px;top:${(y + translate.y) * scale - (h ? 0 : 2)}px;width:${wide}px;height:${high}px`;
        this.graph.container.appendChild(node);
        this.lines.push(node);
    }

    show(cell, box, plan) {
        this.hide();
        const { model } = this.graph;
        const own = { ...box, x: plan.x, y: plan.y };
        const boxOfBar = (bar) => (bar === cell ? own : plan.widen && plan.widen.bar.cell === bar ? { ...plan.widen.bar, ...plan.widen } : levelBar(model, bar));
        for (const { pin, to, x } of plan.wires) {
            const bar = isBar(to) && boxOfBar(to);
            if (bar) this.line(bar.x, lineOf(bar), bar.w, 0);
            if (bar && !plan.line) this.line(x, Math.min(pin.y, lineOf(bar)), 0, Math.abs(pin.y - lineOf(bar)));
        }
        if (plan.line) {
            const { from, to } = plan.line;
            const middle = (from.y + to.y) / 2;
            if (from.x === to.x) this.line(from.x, from.y, 0, to.y - from.y);
            else {
                this.line(from.x, from.y, 0, middle - from.y);
                this.line(Math.min(from.x, to.x), middle, Math.abs(from.x - to.x), 0.01);
                this.line(to.x, middle, 0, to.y - middle);
            }
        }
        if (plan.cut) this.line(own.x, lineOf(own), own.w, 0);
        if (plan.insert) this.line(plan.insert.x, Math.min(plan.insert.y, plan.insert.y + plan.insert.side * plan.insert.length), 0, plan.insert.length);
    }

    hide() {
        this.lines.forEach((node) => node.remove());
        this.lines = [];
    }
}

/* ------------------------------------------------------------------ dragging from the palette */

let patched = false;

function patchDragSource() {
    if (patched || typeof mxDragSource === 'undefined') return;
    patched = true;
    const proto = mxDragSource.prototype;
    const { dragOver, dragExit, drop, mouseUp } = proto;

    /** The element that is dragged, when it is a single one that can be connected. */
    const single = (source) => (source.cells && source.cells.length === 1 && attachable(source.cells[0]) ? source.cells[0] : null);

    proto.dragOver = function (graph, evt) {
        dragOver.apply(this, arguments);
        const set = settings.get(graph);
        const cell = set && single(this);
        if (!cell) return;
        const { scale, translate } = graph.view;
        const box = {
            x: this.currentPoint.x / scale - translate.x, y: this.currentPoint.y / scale - translate.y, w: cell.geometry.width, h: cell.geometry.height
        };
        this.scene = this.scene || survey(graph);
        const plan = set.isOn() && !isAlt(evt) ? planFor(graph, cell, box, this.scene, true) : null;
        const node = this.previewElement;
        if (node) {
            node.style.transform = plan && plan.turn ? `rotate(${plan.turn}deg)` : '';
            node.style.opacity = plan && plan.line ? '0' : '';
        }
        if (!plan) {
            set.preview.hide();
            return;
        }
        if (this.currentGuide) this.currentGuide.hide();
        if (node && !plan.line) {
            node.style.left = `${Math.round((plan.x + translate.x) * scale)}px`;
            node.style.top = `${Math.round((plan.y + translate.y) * scale)}px`;
        }
        set.preview.show(cell, box, plan);
    };

    proto.dragExit = function (graph) {
        const set = settings.get(graph);
        if (set) set.preview.hide();
        this.scene = null;
        return dragExit.apply(this, arguments);
    };

    proto.drop = function () {
        this.dropped = true;
        return drop.apply(this, arguments);
    };

    // A drop with everything that follows from it is one step to undo.
    proto.mouseUp = function (evt) {
        const graph = this.currentGraph;
        const set = settings.get(graph);
        if (!set) return mouseUp.apply(this, arguments);
        this.dropped = false;
        let [cells, plan] = [[], null];
        graph.model.beginUpdate();
        try {
            const result = mouseUp.apply(this, arguments);
            if (this.dropped) {
                cells = graph.getSelectionCells();
                if (cells.length === 1 && isNetwork(cells[0])) numbered(graph.model, cells[0]);
                if (set.isOn() && !isAlt(evt) && cells.length === 1 && single(this)) plan = attach(graph, cells[0], true, this.meantBar);
            }
            return result;
        } finally {
            graph.model.endUpdate();
            if (cells.length) graph.scrollCellToVisible(cells[0]);
            if (plan) set.done(cells[0], plan);
        }
    };
}

/**
 * Adds an element of the palette as if it was dropped there.
 * @param {HTMLElement} item its entry in the palette
 * @param {{ x, y }} [point] of the diagram where its middle goes; else the best place at what is selected
 */
export function addElement(graph, item, point) {
    const source = item && item.dragSource;
    if (!source || !source.cells || !graph.isEnabled() || graph.isCellLocked(graph.getDefaultParent())) return;
    const [cell] = source.cells;
    const { scale, translate } = graph.view;
    const box = source.cells.length === 1 ? cell : { geometry: { width: 180, height: 300 } };
    const at = point ? { x: point.x - box.geometry.width / 2, y: point.y - box.geometry.height / 2 } : placeFor(graph, box);
    source.currentGraph = graph;
    source.currentDropTarget = null;
    source.currentPoint = new mxPoint((at.x + translate.x) * scale, (at.y + translate.y) * scale);
    source.meantBar = at.bar;
    source.mouseUp(new MouseEvent('mouseup'));
    source.meantBar = null;
}

/* ------------------------------------------------------------------ install */

/**
 * @param graph the graph of the editor
 * @param {{ ui, isOn: () => boolean, toast: (text: string) => void, flash: (cell) => void }} lock the Connection Lock
 */
export function installAutoConnect(graph, lock) {
    if (settings.has(graph)) return;
    const set = {
        isOn: lock.isOn,
        preview: new Preview(graph),
        done(cell, plan) {
            [...new Set(plan.wires.map((w) => w.to))].forEach(lock.flash);
            if (!plan.level) lock.toast(told(cell, plan));
        }
    };
    settings.set(graph, set);
    patchDragSource();
    document.addEventListener('click', (evt) => {
        const item = evt.detail < 2 && evt.target.closest ? evt.target.closest('.geItem') : null;
        // Other shapes, as texts and arrows, are added by sidebarInsert.js
        if (item && item.dragSource && item.dragSource.cells && Sidebar.prototype.isNetworkCell(item.dragSource.cells[0])) addElement(graph, item);
    });
    installLiveWires(graph, lock.isOn);
    const { model } = graph;

    // Where an element without wires that is moved by hand will be connected.
    let scene = null;
    graph.addMouseListener({
        mouseDown() { scene = null; },
        mouseMove(_, me) {
            const { cells, first, currentDx: dx, currentDy: dy } = graph.graphHandler;
            const cell = first && cells && cells.length === 1 && cells[0].vertex ? cells[0] : null;
            if (!cell || !set.isOn() || isAlt(me.getEvent()) || !attachable(cell) || wiresOf(model, cell).length) {
                if (scene) set.preview.hide();
                return;
            }
            scene = scene || survey(graph, new Set([cell]));
            const box = boxOf(model, cell);
            const { scale } = graph.view;
            const plan = planFor(graph, cell, { ...box, x: box.x + (dx || 0) / scale, y: box.y + (dy || 0) / scale }, scene, false);
            if (plan) set.preview.show(cell, box, plan);
            else set.preview.hide();
        },
        mouseUp() {
            if (scene) set.preview.hide();
            scene = null;
        }
    });

    // An element that is moved to a busbar by hand and has no wire yet is connected; the wires of others follow them.
    const byHand = new Set();
    graph.addListener(mxEvent.MOVE_CELLS, (_, e) => {
        const cells = (e.getProperty('cells') || []).filter((cell) => cell.vertex);
        cells.forEach((cell) => byHand.add(cell));
        const evt = e.getProperty('event');
        if (e.getProperty('clone') && evt) renameCopies(graph, e.getProperty('cells'));
        if (evt && !isAlt(evt)) attachSingle(cells);
    });
    const attachSingle = (cells) => {
        const [cell] = cells;
        if (!set.isOn() || cells.length !== 1 || !attachable(cell) || cell.edge || wiresOf(model, cell).length) return;
        const plan = attach(graph, cell, false);
        if (plan) window.setTimeout(() => set.done(cell, plan), 0);
    };
    if (lock.ui) installCopies(lock.ui, graph, attachSingle);

    // A connection drawn by hand gets its data after the event, so the rest is done at the end of the edit.
    const drawn = new Set();
    if (graph.connectionHandler) {
        graph.connectionHandler.addListener(mxEvent.CONNECT, (_, e) => {
            const edge = e.getProperty('cell');
            if (!set.isOn() || !edge || !edge.source || !edge.target) return;
            straighten(model, edge);
            drawn.add(edge);
        });
    }

    // At the end of every edit: what has moved, by whatever command, keeps its wires straight, and a voltage that was
    // entered goes on to where none is known yet.
    model.addListener(mxEvent.BEFORE_UNDO, (_, e) => {
        const [moved, wired] = [new Set(byHand), new Set(drawn)];
        byHand.clear();
        drawn.clear();
        if (!set.isOn()) return;
        const { changes } = e.getProperty('edit');
        const before = new Map(); // vertices with another geometry -> the one they had
        const made = new Set(); // cells that are new or were wired in this edit
        for (const change of changes.slice()) {
            if (change instanceof mxGeometryChange && change.cell.vertex && !before.has(change.cell)) before.set(change.cell, change.previous);
            else if (change instanceof mxChildChange && change.child) made.add(change.child);
            else if ((change instanceof mxStyleChange || change instanceof mxTerminalChange) && change.cell.edge) made.add(change.cell);
        }
        wired.forEach((edge) => attribute(edge, 'name') && numbered(model, edge));
        for (const change of changes.slice()) {
            if (change instanceof mxValueChange && change.cell.vertex && !made.has(change.cell) && enteredVoltage(change.cell, change.previous)) wired.add(change.cell);
        }
        if (wired.size) spreadVoltages(model, wired);
        before.forEach((g, cell) => {
            if (!g || !cell.geometry || g.relative || made.has(cell)) before.delete(cell);
        });
        if (before.size && before.size < 3000) followMoves(graph, before, moved, made);
    });
}
