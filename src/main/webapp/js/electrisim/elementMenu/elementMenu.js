/**
 * The menu of the right mouse button for the network: what an engineer does with a busbar, an element, a switch, a line
 * or the empty page. Texts and drawn shapes keep the menu of the editor.
 */
import { addElement } from '../autoConnect/index.js?v=7bac0c62cc';
import { straightenWire } from '../autoConnect/straightWires.js?v=d9c5272298';
import { changeData } from '../elementPanel/changes.js?v=80197b62a9';
import { isTrue, yesText } from '../elementPanel/fields.js?v=8dc6c71a59';
import { isAsking } from '../utils/confirmDialog.js?v=f83f7cac6d';
import { attribute, isBar, kindOf, nameOf, openTerminals, typeOf } from '../utils/networkCells.js?v=2283694c7e';
import { isInService } from '../utils/supply.js?v=eec2abc464';
import { formatKv, levelIndex, voltagesOf } from '../utils/voltageLevels.js?v=a25dcbf8f5';
import { entriesOf } from './entries.js?v=389e7be7c7';

const isLine = (cell) => !!cell && cell.edge && /^(?:DC )?Line(?: 1ph)?$/.test(typeOf(cell));
const isWire = (cell) => !!cell && cell.edge && !isLine(cell) && [cell.source, cell.target].some((end) => /^(?:bus|dcbus|switch|element)$/.test(kindOf(end) || ''));
const isPart = (cell) => isLine(cell) || /^(?:bus|dcbus|switch|element|linevertex)$/.test(kindOf(cell) || '');
/** New elements do not say that they are in service; busbars and switches have the value only in some networks. */
const hasService = (cell) => attribute(cell, 'in_service') != null || !(isBar(cell) || kindOf(cell) === 'switch');

/** What is selected, as entriesOf wants it; null when it is not (only) of the network. */
export function describe(graph, cells) {
    const { model } = graph;
    if (!cells.length) return { kind: 'page' };
    if (cells.length === 1 && isWire(cells[0])) return { kind: 'wire' };
    const parts = cells.filter(isPart);
    if (!parts.length || parts.length + cells.filter(isWire).length < cells.length) return null;
    const [cell] = parts;
    const switches = parts.filter((part) => kindOf(part) === 'switch');
    const served = parts.filter(hasService);
    const closed = switches.length === parts.length ? switches.every((part) => isTrue(attribute(part, 'closed'))) : null;
    const inService = served.length ? served.every(isInService) : null;
    if (parts.length > 1) return { kind: 'several', count: parts.length, closed, inService };
    const kv = Number(attribute(cell, 'vn_kv'));
    const what = { kind: isBar(cell) ? 'busbar' : isLine(cell) ? 'line' : kindOf(cell) === 'switch' ? 'switch' : 'element', type: typeOf(cell), closed, inService };
    if (what.kind === 'busbar' && kv > 0) what.level = `${formatKv(kv)} kV`;
    what.openEnd = what.kind === 'line' ? !cell.source || !cell.target : what.kind === 'element' && openTerminals(model, cell).length > 0 && openTerminals(model, cell).length < 3;
    return what;
}

/** The heading of the menu: what it is about. */
function titleOf(cells, { kind, count, type }) {
    if (kind === 'page') return '';
    if (kind === 'several') return `${count} elements`;
    if (kind === 'wire') return 'Connection';
    const name = nameOf(cells.find(isPart));
    return name === type || name.replace(/ \d+$/, '') === type ? name : `${name} · ${type}`;
}

/** The short circuit dialog with the busbar as the place of the fault. */
function faultAt(ui, cell) {
    ui.editor.graph.setSelectionCell(cell);
    ui.actions.get('shortCircuitCalculation').funct();
    let tries = 0;
    const choose = () => {
        const choice = document.querySelector('input[name="fault_bus_mode"][value="selection"]');
        if (choice) choice.click();
        else if (isAsking('study-check') || tries++ < 40) window.setTimeout(choose, 100);
    };
    choose();
}

/** What an entry does. at: the point of the diagram under the pointer. */
function run(ui, cells, at, { id }) {
    const { graph } = ui.editor;
    const { model } = graph;
    const parts = cells.filter(isPart);
    const [cell] = parts.length ? parts : cells;
    const select = (test) => graph.setSelectionCells(Object.values(model.cells).filter((other) => isPart(other) && test(other)));
    const add = (name, point) => addElement(graph, ui.sidebar.powerItem(name), point);
    switch (id) {
        case 'service': {
            const served = parts.filter(hasService);
            const on = !served.every(isInService);
            return changeData(graph, served, 'in_service', (before) => yesText(on, before));
        }
        case 'position': {
            const close = !parts.every((part) => isTrue(attribute(part, 'closed')));
            return changeData(graph, parts, 'closed', (before) => yesText(close, before));
        }
        case 'turn': return graph.turnShapes(parts);
        case 'fault': return faultAt(ui, cell);
        case 'busbar': return add('Bus');
        case 'divide': return add('Bus', at);
        case 'insert': return add('Switch', at);
        case 'straighten': return straightenWire(model, cell);
        case 'type': return select((other) => typeOf(other) === typeOf(cell));
        case 'level': {
            const { kv } = voltagesOf(model);
            return select((other) => levelIndex(kv.get(other)) === levelIndex(Number(attribute(cell, 'vn_kv'))) && Math.abs(kv.get(other) / Number(attribute(cell, 'vn_kv')) - 1) < 0.05);
        }
        default: return ui.actions.get(id).funct();
    }
}

function pointOf(graph, evt) {
    if (!evt) return null;
    const { x, y } = mxUtils.convertPoint(graph.container, mxEvent.getClientX(evt), mxEvent.getClientY(evt));
    const { scale, translate } = graph.view;
    return { x: x / scale - translate.x, y: y / scale - translate.y };
}

export function installElementMenu(ui) {
    const { menus, editor: { graph } } = ui;
    if (!menus || menus.networkMenu) return;
    menus.networkMenu = true;
    const { createPopupMenu } = menus;
    menus.createPopupMenu = function (menu, cell, evt) {
        const cells = graph.getSelectionCells();
        const what = graph.isEnabled() && !graph.isCellLocked(graph.getDefaultParent()) ? describe(graph, cells) : null;
        if (!what) return createPopupMenu.apply(this, arguments);
        menu.smartSeparators = true;
        const at = pointOf(graph, evt);
        const title = titleOf(cells, what);
        if (title) this.addMenuSectionHeader(menu, title).classList.add('esimMenuTitle');
        for (const entry of entriesOf(what)) {
            if (entry === '-') menu.addSeparator();
            else if (typeof entry === 'string') this.addMenuItem(menu, entry, null, evt);
            else if (entry.names) {
                const sub = menu.addItem(entry.label, null, null);
                for (const name of entry.names) {
                    if (name === '-') menu.addSeparator(sub);
                    else menu.addItem(name, null, () => addElement(graph, ui.sidebar.powerItem(name), entry.id === 'addHere' ? at : null), sub);
                }
            } else {
                const row = menu.addItem(entry.label, null, () => run(ui, cells, at, entry));
                if (entry.tick) menu.addCheckmark(row, Editor.checkmarkImage);
            }
        }
        return undefined;
    };
}
