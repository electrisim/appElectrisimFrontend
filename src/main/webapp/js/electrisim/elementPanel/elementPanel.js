/**
 * The first tab of the panel at the right: the main data of the selected element with what it is connected to, its last
 * results and what is wrong with it; of several elements of one type the data they share; of the whole network when
 * nothing is selected. Format.refresh in app.min.js makes the tab.
 */
import { checkConnections } from '../utils/connectionRules.js?v=1e1bc3e602';
import { isOutdated, withoutVoltage } from '../utils/diagramColours.js?v=a9c30be429';
import {
    attribute, isBar, kindOf, nameOf, openTerminals, otherEnd, styleOf, terminalOf, terminalsIn, typeOf, wiresOf
} from '../utils/networkCells.js?v=26063fe5fe';
import { cutOffBy, isOpenSwitch, isOutOfService } from '../utils/supply.js?v=160f2b9d6e';
import { formatKv, legendOf, levelColour, levelIndex } from '../utils/voltageLevels.js?v=a25dcbf8f5';
import { lightModel } from '../connectionLock.js?v=8e4a4b0076';
import { outdatedNote } from '../results/resultAge.js?v=06b8c6e2bc';
import '../results/resultTables.js?v=f83683bddd';
import { changeData } from './changes.js?v=9db7dba90a';
import { dock, isDocked } from './dashboardDock.js?v=83d53c17d1';
import { installEmptyPage } from './emptyPage.js?v=03d8e9ea0a';
import { find } from './find.js?v=6fc445f212';
import { FIELDS, SIDES, isTrue, numberText, shown, yesText } from './fields.js?v=8dc6c71a59';
import { isSupplied, labelsOf, missingIn } from './missing.js?v=998160f329';
import { resultRows } from './resultRows.js?v=11ac6f419b';
import { summaryOf } from './summary.js?v=8b080c6330';

const LIST = 7; // so many connections and problems are listed

const STYLE = `
.esim-panel{padding:11px 12px 18px 15px;font:12px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif;color:#1e293b;white-space:normal;text-align:left;cursor:default}
.esim-panel h3{margin:16px 0 6px;font-size:11px;font-weight:600;letter-spacing:.03em;color:#64748b}
.esim-panel .name{width:100%;box-sizing:border-box;margin:0 0 0 -7px;padding:3px 6px;border:1px solid transparent;border-radius:4px;background:transparent;color:inherit;font-family:inherit;font-size:15px;font-weight:600;line-height:1.3}
.esim-panel div.name{margin-left:0;padding-left:0;border:0}
.esim-panel .name:hover{border-color:#cbd5e1}
.esim-panel .kind{color:#64748b}
.esim-panel .row{display:flex;align-items:center;min-height:26px;gap:6px}
.esim-panel .row.tight{min-height:20px}
.esim-panel .row>label{flex:1;min-width:0}
.esim-panel .row input[type=text],.esim-panel .row select{width:70px;box-sizing:border-box;height:22px;padding:0 5px;border:1px solid #cbd5e1;border-radius:4px;background:#fff;color:inherit;font:inherit;text-align:right}
.esim-panel .row select{width:112px;text-align:left}
.esim-panel .row input[type=checkbox]{margin:0;width:15px;height:15px}
.esim-panel .name:focus,.esim-panel .row input[type=text]:focus,.esim-panel .row select:focus{outline:none;border-color:#2563eb;box-shadow:0 0 0 2px rgba(37,99,235,.18)}
.esim-panel .wrong{border-color:#dc2626!important;box-shadow:0 0 0 2px rgba(220,38,38,.18)!important}
.esim-panel .row input.missing{border-color:#d97706;background:#fffbeb}
.esim-panel .unit{width:35px;color:#64748b;white-space:nowrap}
.esim-panel .value{font-variant-numeric:tabular-nums;white-space:nowrap}
.esim-panel .note{min-width:104px;color:#64748b;text-align:right;white-space:nowrap}
.esim-panel .part{margin:7px 0 1px;color:#64748b}
.esim-panel .said{margin:3px 0;color:#475569;overflow-wrap:anywhere}
.esim-panel .link{display:flex;align-items:center;gap:7px;width:100%;box-sizing:border-box;margin:0 -6px;padding:3px 6px;border:0;border-radius:4px;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer}
.esim-panel .link:hover{background:#eff6ff}
.esim-panel .link .side{width:20px;color:#64748b}
.esim-panel .link .far{margin-left:auto;color:#64748b;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.esim-panel .dot{flex:none;width:9px;height:9px;border-radius:50%}
.esim-panel .dot.none{box-sizing:border-box;border:1.5px dashed #8390a0}
.esim-panel .problem{color:#b91c1c}
.esim-panel .warning{color:#a16207}
.esim-panel .good{color:#15803d}
.esim-panel .more{margin-top:10px;padding:5px 10px;width:100%;box-sizing:border-box;border:1px solid #cbd5e1;border-radius:4px;background:#fff;color:inherit;font:inherit;cursor:pointer}
.esim-panel .more:hover{background:#f1f5f9}
.esim-panel .back{margin:0 0 10px -4px;padding:2px 4px;border:0;background:none;color:#2563eb;font:inherit;cursor:pointer}
.esim-panel .esim-outdated{margin:10px 0 0;flex-wrap:wrap}
.esim-panel .esim-outdated span{flex:1 0 100%}
.esim-panel .search{width:100%;box-sizing:border-box;height:28px;margin:10px 0 0;padding:3px 9px;border:1px solid #cbd5e1;border-radius:6px;background:#fff;color:inherit;font:inherit}
.esim-panel .found{margin-top:4px}
.esim-panel .found .far{flex:none;max-width:45%}
.esim-panel .search:focus{outline:none;border-color:#2563eb;box-shadow:0 0 0 2px rgba(37,99,235,.18)}
.esim-panel .hint{color:#64748b;margin:6px 0 0}
`;

let ui = null;
let latest = null; // the container that is shown
let focused = null; // the field that had the focus before the panel was made again
const problems = { model: null, list: [] };

/* ------------------------------------------------------------------ helpers */

function make(tag, { className, text, title, on = {}, ...props } = {}, ...children) {
    const node = Object.assign(document.createElement(tag), props);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    if (title) node.title = title;
    Object.entries(on).forEach(([event, run]) => node.addEventListener(event, run));
    node.append(...children.filter(Boolean));
    return node;
}

const graphOf = () => ui.editor.graph;
const isElement = (cell) => !!cell && (cell.edge ? wireKind(cell) !== null : /^(?:bus|dcbus|switch|element|control|linevertex)$/.test(kindOf(cell) || ''));

/** 'line', 'wire' or null for other edges. */
function wireKind(edge) {
    if (/^(?:DC )?Line(?: 1ph)?$/.test(typeOf(edge))) return 'line';
    return [edge.source, edge.target].some((end) => end && /^(?:bus|dcbus|switch|element)$/.test(kindOf(end) || '')) ? 'wire' : null;
}

/** What is wrong in the diagram, found once for every state of it. */
function problemsIn(graph) {
    if (!problems.model) {
        graph.model.addListener(mxEvent.CHANGE, () => { problems.stale = true; });
        problems.model = graph.model;
        problems.stale = true;
    }
    if (problems.stale) problems.list = checkConnections(lightModel(graph));
    problems.stale = false;
    return problems.list;
}

function goTo(cell) {
    const graph = graphOf();
    graph.setSelectionCell(cell);
    graph.scrollCellToVisible(cell, !graph.view.getState(cell));
}

const reader = (cell) => (name) => attribute(cell, name);

const change = (cells, name, text) => changeData(graphOf(), cells, name, text);

/* ------------------------------------------------------------------ parts */

/** After the focus has moved on, so that the panel can be made again without losing it. */
const later = (run) => window.setTimeout(run, 0);

function nameField(cells) {
    const [cell] = cells;
    const input = make('input', { className: 'name', type: 'text', value: attribute(cell, 'name') || '', title: attribute(cell, 'name') || 'Name', spellcheck: false });
    input.dataset.field = 'name';
    const apply = () => input.value.trim() && later(() => change([cell], 'name', input.value.trim()));
    input.addEventListener('change', apply);
    keys(input, () => { input.value = attribute(cell, 'name') || ''; });
    return input;
}

/** Enter takes a value over, Escape brings the old one back. */
function keys(input, reset) {
    input.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Enter') {
            input.dispatchEvent(new Event('change'));
            input.select && input.select();
        } else if (e.key === 'Escape') {
            reset();
            graphOf().container.focus();
        }
    });
}

function dataRow(cells, { name, label, unit, options, check }) {
    const values = cells.map((cell) => attribute(cell, name));
    const same = values.every((v) => v === values[0]);
    let input;
    if (check) {
        const on = name === 'in_service' ? (v) => v == null || v === '' || isTrue(v) : isTrue;
        input = make('input', { type: 'checkbox', checked: values.every(on), indeterminate: !values.every(on) && values.some(on) });
        input.addEventListener('change', () => change(cells, name, (before) => yesText(input.checked, before)));
    } else if (options) {
        const list = options.some(([value]) => value === values[0]) || !same || !values[0] ? options : [[values[0], values[0]], ...options];
        input = make('select', {}, ...list.map(([value, text]) => make('option', { value, text })));
        input.value = same ? values[0] : '';
        input.addEventListener('change', () => change(cells, name, input.value));
    } else {
        input = make('input', { type: 'text', inputMode: 'decimal', value: same ? shown(values[0]) : '', placeholder: same ? '' : 'several' });
        if (cells.some((cell) => missingIn(typeOf(cell), reader(cell)).includes(name))) Object.assign(input, { className: 'missing', title: 'Still to enter' });
        input.addEventListener('change', () => {
            const text = numberText(input.value);
            input.classList.toggle('wrong', text === null);
            if (text !== null && text !== (same ? shown(values[0]) : null)) later(() => change(cells, name, text));
        });
        input.addEventListener('focus', () => input.select());
        keys(input, () => {
            input.value = same ? shown(values[0]) : '';
            input.classList.remove('wrong');
        });
    }
    input.dataset.field = name;
    input.id = `esim-panel-${name}`;
    return make('div', { className: 'row' }, make('label', { text: label, htmlFor: input.id }), input, check || options ? null : make('span', { className: 'unit', text: unit }));
}

function link(cell, { side = null, far = '' } = {}) {
    const kv = isBar(cell) ? Number(attribute(cell, 'vn_kv')) : 0;
    return make('button', { className: 'link', type: 'button', title: 'Show it in the diagram', on: { click: () => goTo(cell) } },
        side !== null && make('span', { className: 'side', text: side }),
        isBar(cell) && make('span', { className: 'dot', style: `background:${kv > 0 ? levelColour(kv) : '#94a3b8'}` }),
        make('span', { text: nameOf(cell) }), make('span', { className: 'far', text: far || (kv > 0 ? `${formatKv(kv)} kV` : '') }));
}

/** To what the element is connected, and which side is not. */
function connections(model, cell) {
    if (cell.edge) return [cell.source, cell.target].map((end) => (end ? link(end) : make('div', { className: 'problem', text: 'One end is free' })));
    const wires = wiresOf(model, cell);
    if (isBar(cell)) {
        const others = wires.map((edge) => ({ cell: wireKind(edge) === 'line' ? edge : otherEnd(edge, cell), far: wireKind(edge) === 'line' && otherEnd(edge, cell) }))
            .filter(({ cell: other }) => other);
        const rows = others.slice(0, LIST).map(({ cell: other, far }) => link(other, { far: far ? `to ${nameOf(far)}` : typeOf(other) === nameOf(other).replace(/ \d+$/, '') ? '' : typeOf(other) }));
        if (others.length > LIST) rows.push(make('div', { className: 'hint', text: `and ${others.length - LIST} more` }));
        return rows.length ? rows : [make('div', { className: 'hint', text: 'Nothing is connected yet.' })];
    }
    const terminals = terminalsIn(cell);
    const sides = SIDES[typeOf(cell)];
    const rows = wires.map((edge) => ({ at: terminals ? terminalOf(edge, cell, terminals) : 0, other: otherEnd(edge, cell) })).filter(({ other }) => other)
        .sort((a, b) => a.at - b.at).map(({ at, other }) => link(other, { side: sides ? sides[at] : null }));
    openTerminals(model, cell, terminals).forEach((at) => rows.push(make('div', { className: 'problem', text: `${sides ? `The ${sides[at]} side is` : terminals.length > 1 ? 'One side is' : 'It is'} not connected` })));
    return rows;
}

/** What the last study wrote about an element. */
function resultsOf(model, cell) {
    const { studyText, EMPTY_TEXT } = window.resultFigures || {};
    if (!studyText) return [];
    for (const box of Object.values(model.cells)) {
        if (!box.vertex || !/shapeELXXX=Result/.test(box.style || '') || (styleOf(box, 'connectedTo') !== cell.id && box.parent !== cell)) continue;
        const text = studyText(box.style, box.value);
        if (text && text !== EMPTY_TEXT) return resultRows(text, nameOf(cell));
    }
    return [];
}

/** A figure stands at the right, a sentence below its label. */
function resultRow({ label, value, unit, note, figure }) {
    const withUnit = `${value}${unit && unit !== '°' ? ' ' : ''}${unit}`;
    return figure ? make('div', { className: 'row tight', title: note }, make('label', { text: label }), make('span', { className: 'value', text: withUnit.replace('-', '−') })) :
        make('div', { className: 'said', text: `${label ? `${label}: ` : ''}${withUnit}` });
}

const problemRow = ({ severity, title, detail, cellId }, withLink) => {
    const cell = graphOf().model.getCell(cellId);
    const className = severity === 'error' ? 'problem' : 'warning';
    return withLink && cell ? make('button', { className: `link ${className}`, type: 'button', title: detail, on: { click: () => goTo(cell) } }, make('span', { text: title })) :
        make('div', { className, text: title, title: detail });
};

const heading = (text) => make('h3', { text });

/** Why an element has no voltage, with the way to what cuts it off. */
function noVoltage(graph, cell) {
    if (!withoutVoltage(graph).has(cell) || isOutOfService(cell)) return [];
    const reasons = cutOffBy(graph.model, cell);
    return [heading('No voltage'), ...(reasons.length ? reasons.slice(0, LIST).map((reason) => link(reason, { far: isOpenSwitch(reason) ? 'open' : 'out of service' })) :
        [make('div', { className: 'hint', text: 'It has no way to an external grid.' })])];
}

/* ------------------------------------------------------------------ the panel */

function elementContent(cells) {
    const graph = graphOf();
    const { model } = graph;
    const [cell] = cells;
    const type = typeOf(cell);
    const rows = [];
    if (cells.length > 1) {
        const types = [...new Set(cells.map((c) => typeOf(c)))];
        rows.push(make('div', { className: 'name', text: types.length === 1 ? `${cells.length} × ${type}` : `${cells.length} elements` }));
        if (types.length > 1) {
            types.forEach((t) => rows.push(make('div', { className: 'row' }, make('label', { text: t }), make('span', { className: 'value', text: String(cells.filter((c) => typeOf(c) === t).length) }))));
            rows.push(make('p', { className: 'hint', text: 'Select elements of one type to change their data together.' }));
        } else {
            rows.push(make('div', { className: 'kind', text: 'What you enter goes to all of them.' }));
        }
        if (types.length > 1) return rows;
    } else if (cell.edge && wireKind(cell) === 'wire') {
        rows.push(make('div', { className: 'name', text: 'Connection' }), make('div', { className: 'kind', text: 'It has no data of its own.' }));
    } else {
        rows.push(cell.value && cell.value.getAttribute ? nameField(cells) : make('div', { className: 'name', text: nameOf(cell) }));
        if (nameOf(cell) !== type) rows.push(make('div', { className: 'kind', text: type }));
    }
    const isWire = cell.edge && wireKind(cell) === 'wire';
    const known = cells.every((c) => c.value && c.value.getAttribute);
    if (known && !isWire) {
        rows.push(heading(cells.length > 1 ? 'Data of all' : 'Data'));
        (FIELDS[type] || []).forEach((field) => rows.push(dataRow(cells, field)));
        if (!isBar(cell) && type !== 'Switch') rows.push(dataRow(cells, { name: 'in_service', label: 'In service', check: true }));
    }
    if (cells.length > 1) return rows;
    if (!isWire) rows.push(make('button', { className: 'more', type: 'button', text: 'All data…', on: { click: () => ui.actions.get('editData').funct() } }));
    const wired = connections(model, cell);
    if (wired.length) rows.push(heading('Connected to'), ...wired);
    rows.push(...noVoltage(graph, cell));
    const wrong = problemsIn(graph).filter((p) => p.cellId === cell.id && !/^(?:unconnected|open-end)$/.test(p.code));
    if (wrong.length) rows.push(heading('Check'), ...wrong.map((p) => problemRow(p, false)));
    const results = resultsOf(model, cell);
    if (results.length) {
        rows.push(heading(isOutdated(graph) ? 'Last results, out of date' : 'Last results'), ...results.flatMap((row, i) => [
            row.at && row.at !== (results[i - 1] || {}).at && make('div', { className: 'part', text: row.at }), resultRow(row)]));
    }
    return rows;
}

let searched = ''; // what was typed into the search field

/** A field that finds elements by their names, with what it has found below it. */
function searchField(elements) {
    const found = make('div', { className: 'found' });
    const input = make('input', { type: 'search', className: 'search', placeholder: 'Find an element', title: 'Find an element by its name (Ctrl+F)', value: searched, spellcheck: false });
    input.dataset.field = 'search';
    const named = elements.map((element) => ({ ...element, name: nameOf(element.cell) }));
    let hits = [];
    const show = () => {
        searched = input.value;
        hits = find(named, searched);
        found.replaceChildren(...hits.slice(0, LIST + 2).map(({ cell, name, type }) => link(cell, { far: name.replace(/ \d+$/, '') === type ? '' : type })),
            ...(hits.length > LIST + 2 ? [make('div', { className: 'hint', text: `and ${hits.length - LIST - 2} more` })] : []),
            ...(searched.trim() && !hits.length ? [make('div', { className: 'hint', text: 'Nothing has this name.' })] : []));
    };
    input.addEventListener('input', show);
    input.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Enter' && hits.length) goTo(hits[0].cell);
        if (e.key !== 'Escape') return;
        input.value = '';
        show();
        graphOf().container.focus();
    });
    if (searched) show();
    return [input, found];
}

function networkContent() {
    const graph = graphOf();
    const { model } = graph;
    const cells = Object.values(model.cells).filter((cell) => isElement(cell) && !(cell.edge && wireKind(cell) === 'wire'));
    const elements = cells.map((cell) => ({ cell, type: typeOf(cell), get: reader(cell) }));
    const rows = [make('div', { className: 'name', text: 'Network' })];
    if (!cells.length) {
        rows.push(make('p', { className: 'hint', text: 'Nothing is drawn yet.' }));
        return rows;
    }
    if (isOutdated(graph)) rows.push(outdatedNote(ui));
    if (elements.length > 5) rows.push(...searchField(elements));
    rows.push(heading('Elements'), ...summaryOf(elements).map(({ name, count, note }) => make('div', { className: 'row tight' },
        make('label', { text: name }), make('span', { className: 'value', text: String(count) }), make('span', { className: 'note', text: note }))));
    const bars = cells.filter(isBar).map((bar) => Number(attribute(bar, 'vn_kv')) || 0);
    const levels = legendOf(bars.filter((kv) => kv > 0));
    if (levels.length) {
        rows.push(heading('Voltage levels'), ...levels.map(({ index, color, label }) => {
            const count = bars.filter((kv) => kv > 0 && levelIndex(kv) === index).length;
            return make('div', { className: 'row tight' },
                make('span', { className: 'dot', style: `background:${color}` }), make('label', { text: label }), make('span', { className: 'value', text: `${count} busbar${count > 1 ? 's' : ''}` }));
        }));
    }
    const list = problemsIn(graph);
    rows.push(heading('Check'));
    if (!list.length) rows.push(make('div', { className: 'good', text: '✓ Everything is connected and the voltages fit.' }));
    rows.push(...list.slice(0, LIST).map((p) => problemRow(p, true)));
    if (list.length > LIST) rows.push(make('button', { className: 'more', type: 'button', text: `All ${list.length} problems…`, on: { click: () => window.ElectrisimConnectionLock.check() } }));
    const dead = cells.filter((cell) => withoutVoltage(graph).has(cell));
    if (dead.length) {
        rows.push(make('button', { className: 'link', type: 'button', title: 'Select them in the diagram', on: { click: () => graph.setSelectionCells(dead) } },
            make('span', { className: 'dot none' }), make('span', { text: `${dead.length} element${dead.length > 1 ? 's' : ''} without voltage` })));
    }
    if (bars.length && !isSupplied(elements)) rows.push(make('div', { className: 'warning', text: 'There is no external grid that supplies the network.' }));
    const open = elements.map((element) => ({ ...element, names: missingIn(element.type, element.get) })).filter(({ names }) => names.length);
    if (open.length) {
        rows.push(heading('Still to enter'), ...open.slice(0, LIST).map(({ cell, type, names }) => link(cell, { far: labelsOf(type, names.slice(0, 2)) + (names.length > 2 ? ' …' : '') })));
        if (open.length > LIST) rows.push(make('div', { className: 'hint', text: `and ${open.length - LIST} more elements` }));
    }
    rows.push(make('button', { className: 'more', type: 'button', text: 'Data of all elements…', on: { click: () => ui.showDataDialog(model.getRoot()) } }));
    const arrange = ui.actions.get('arrangeNetwork');
    if (arrange && bars.length > 1) {
        rows.push(make('button', { className: 'more', type: 'button', text: 'Arrange as single-line diagram', title: 'Supply on top, straight wires, loads in rows. One undo brings the old drawing back.', on: { click: () => arrange.funct() } }));
    }
    return rows;
}

/** Before the browser paints, and once for several changes in a row. */
function fill() {
    if (!latest || !latest.isConnected) return;
    const graph = graphOf();
    const cells = graph.getSelectionCells().filter(isElement);
    const back = !graph.isSelectionEmpty() && isDocked() && make('button', { className: 'back', type: 'button', text: '‹ Results of the network', on: { click: () => graph.clearSelection() } });
    const panel = make('div', { className: 'esim-panel' }, back, ...(graph.isSelectionEmpty() ? networkContent() : elementContent(cells)));
    latest.replaceChildren(panel);
    const again = focused && panel.querySelector(`[data-field="${focused}"]`);
    focused = null;
    if (again) {
        again.focus();
        if (again.select) again.select();
    }
}

export const elementPanel = {
    /** Whether the panel has something to say about what is selected. */
    isFor: (graph) => !!ui && graph === graphOf() && (graph.isSelectionEmpty() || graph.getSelectionCells().some(isElement)),
    render(container) {
        latest = container;
        window.requestAnimationFrame(fill);
    },
    /** Puts the cursor into the search field, after the key that asked for it; false when the panel is not there. */
    search() {
        const graph = graphOf();
        const isShown = () => !!latest && latest.isConnected && latest.offsetWidth > 0;
        if (!isShown() || isDocked()) return false;
        if (!graph.isSelectionEmpty()) graph.clearSelection();
        else if (!latest.querySelector('[data-field=search]')) return false;
        const put = (tries) => {
            const input = isShown() && latest.querySelector('[data-field=search]');
            if (input) {
                input.focus();
                input.select();
            } else if (tries) window.setTimeout(() => put(tries - 1), 30);
        };
        window.setTimeout(() => put(10), 0);
        // When Ctrl goes up, the editor gives the focus back to the diagram: it held it for a text to be pasted.
        const again = (e) => {
            if (!/^(?:Control|Meta)$/.test(e.key)) return;
            document.removeEventListener('keyup', again, true);
            window.setTimeout(() => put(0), 30);
        };
        document.addEventListener('keyup', again, true);
        window.setTimeout(() => document.removeEventListener('keyup', again, true), 2000);
        return true;
    },
    /** Shows the dashboard of a study in place of the panel, as long as nothing is selected. */
    dock: (dashboard) => dock(ui, dashboard)
};

export function installElementPanel(editorUi) {
    if (ui || !editorUi || !editorUi.format) return;
    ui = editorUi;
    document.head.appendChild(make('style', { text: STYLE }));
    const { clear } = editorUi.format;
    editorUi.format.clear = function () {
        const { activeElement } = document;
        if (latest && latest.contains(activeElement)) focused = activeElement.dataset.field || null;
        return clear.apply(this, arguments);
    };
    window.ElectrisimElementPanel = elementPanel;
    // Ctrl+F finds elements of the network; without the field it opens the search window of the editor.
    const action = editorUi.actions.get('find');
    if (action) {
        const { funct } = action;
        action.funct = function () {
            if (!elementPanel.search()) funct.apply(this, arguments);
        };
    }
    editorUi.format.refresh();
    installEmptyPage(editorUi);
}
