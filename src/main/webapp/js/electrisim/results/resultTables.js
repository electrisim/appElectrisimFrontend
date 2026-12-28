/**
 * The results of a study as tables, a tab of its dashboard (networkHealthDashboard.js) beside the overview. A click on a
 * column sorts, a click on a row shows the element in the diagram, and a table goes into a spreadsheet by the clipboard or
 * as a file. What is calculated is in resultTableData.js.
 */
import { formatted, sorted, tableText, tablesOf } from './resultTableData.js?v=643be3b251';
import { STATES, faultClasses } from '../utils/studyColours.js?v=8c748c23c0';

const MOST = 400; // rows shown at once
const MARK = '#2563eb';
const CLASS = 'esim-tables';

const STYLE = `
.${CLASS}-tabs{display:flex;gap:2px;margin:0 0 12px;padding:2px;border-radius:8px;background:#eef2f6}
.${CLASS}-tabs button{flex:1;padding:5px 8px;border:0;border-radius:6px;background:transparent;color:#475569;font:600 12px/1.3 inherit;font-family:inherit;cursor:pointer}
.${CLASS}-tabs button[aria-selected=true]{background:#fff;color:#0f172a;box-shadow:0 1px 2px rgba(15,23,42,.16)}
.${CLASS}-kinds{display:flex;flex-wrap:wrap;gap:4px;margin:0 0 8px}
.${CLASS}-kinds button{padding:3px 8px;border:1px solid #dbe2ea;border-radius:99px;background:#fff;color:#334155;font:500 11.5px/1.4 inherit;font-family:inherit;cursor:pointer}
.${CLASS}-kinds button span{color:#64748b;margin-left:3px}
.${CLASS}-kinds button:hover{background:#f1f5f9}
.${CLASS}-kinds button[aria-pressed=true]{background:#1e293b;border-color:#1e293b;color:#fff}
.${CLASS}-kinds button[aria-pressed=true] span{color:#cbd5e1}
.${CLASS}-tools{display:flex;gap:6px;margin:0 0 6px}
.${CLASS}-tools input{flex:1;min-width:0;padding:4px 8px;border:1px solid #cbd5e1;border-radius:6px;font:12px/1.4 inherit;font-family:inherit;color:#0f172a}
.${CLASS}-tools button{padding:4px 9px;border:1px solid #cbd5e1;border-radius:6px;background:#fff;color:#334155;font:500 12px/1.4 inherit;font-family:inherit;cursor:pointer}
.${CLASS}-tools button:hover{background:#f1f5f9}
.${CLASS} table{width:100%;border-collapse:collapse;font-size:11.5px;font-variant-numeric:tabular-nums}
.${CLASS} th{position:sticky;top:-12px;padding:0;border-bottom:1px solid #cbd5e1;background:#fff;text-align:right;white-space:nowrap}
.${CLASS} th:first-child,.${CLASS} td:first-child{text-align:left}
.${CLASS} th button{padding:4px;border:0;background:none;color:#475569;font:600 11px/1.3 inherit;font-family:inherit;cursor:pointer}
.${CLASS} th button:hover{color:#0f172a}
.${CLASS} th small{display:block;font-weight:400;font-size:10px;color:#64748b}
.${CLASS} th[aria-sort] button{color:#0f172a}
.${CLASS} td{padding:4px;border-bottom:1px solid #f1f5f9;text-align:right;white-space:nowrap;color:#0f172a}
.${CLASS} td:first-child{max-width:112px;overflow:hidden;text-overflow:ellipsis}
.${CLASS} tbody tr{cursor:pointer}
.${CLASS} tbody tr:hover,.${CLASS} tbody tr:focus{background:#eff6ff;outline:none}
.${CLASS} td i{display:inline-block;width:7px;height:7px;margin-right:5px;border-radius:2px;vertical-align:1px}
.${CLASS} td b{font-weight:600}
.${CLASS}-note{padding:8px 4px;font-size:11.5px;color:#64748b}
.esim-pointed{animation:esim-pointed .45s ease-in-out 5 alternate}
@keyframes esim-pointed{from{opacity:.25}to{opacity:1}}
`;

const chosen = { tab: 'overview', kind: '' }; // stays from one study to the next

function make(tag, { text, on = {}, ...props } = {}, ...children) {
    const el = Object.assign(document.createElement(tag), props);
    if (text !== undefined) el.textContent = text;
    Object.entries(on).forEach(([name, f]) => el.addEventListener(name, f));
    el.append(...children.filter(Boolean));
    return el;
}

let pointed = []; // the marks around the elements that were shown last

function unpoint() {
    pointed.forEach((mark) => mark.destroy());
    pointed = [];
}

/** A frame around an element, or a stripe along a wire. */
function markAt(graph, state) {
    const points = state.cell.edge && (state.absolutePoints || []).filter(Boolean);
    const gap = 7;
    const mark = points && points.length > 1
        ? new mxPolyline(points, MARK, 9)
        : new mxRectangleShape(new mxRectangle(state.x - gap, state.y - gap, state.width + 2 * gap, state.height + 2 * gap), null, MARK, 3);
    if (points) mark.opacity = 45;
    else Object.assign(mark, { isRounded: true, style: { absoluteArcSize: 1, arcSize: 12 } });
    mark.dialect = mxConstants.DIALECT_SVG;
    mark.pointerEvents = false;
    mark.init(graph.view.getOverlayPane());
    mark.redraw();
    mark.node.classList.add('esim-pointed');
    return mark;
}

/**
 * Shows where elements are, without selecting them: the table stays. A single one comes into view, a diagram that is far
 * away nearer; of several ones the view changes when none can be seen.
 */
export function pointAt(graph, ...cells) {
    unpoint();
    if (!graph || !cells[0]) return;
    if (cells.length === 1 && graph.view.scale < 0.5) graph.zoomTo(0.8);
    const states = cells.slice(0, 200).map((cell) => graph.view.getState(cell)).filter(Boolean);
    if (!states.length) return;
    const { container } = graph;
    const { scrollLeft, scrollTop, clientWidth, clientHeight } = container;
    const isSeen = (state) => {
        const [x, y] = [state.getCenterX() - scrollLeft, state.getCenterY() - scrollTop];
        return x > 40 && x < clientWidth - 40 && y > 40 && y < clientHeight - 40;
    };
    if (!states.some(isSeen)) {
        container.scrollLeft = states[0].getCenterX() - clientWidth / 2;
        container.scrollTop = states[0].getCenterY() - clientHeight / 2;
    }
    const marks = states.map((state) => markAt(graph, state));
    pointed = marks;
    window.setTimeout(() => pointed === marks && unpoint(), 2600);
}

const decimalSign = () => (1.5).toLocaleString().replace(/\d/g, '') || '.';

function said(button, text) {
    const before = button.textContent;
    button.textContent = text;
    window.setTimeout(() => { button.textContent = before; }, 1400);
}

/** One table with its sorted head; the rows that fit the filter. */
function tableView(table, { graph, cellOf, dark }) {
    const classes = faultClasses(dark);
    const shown = table.columns.map((column, i) => ({ ...column, i })).filter(({ more }) => !more);
    let { order } = table;
    let typed = '';
    const rows = () => sorted(table.rows.filter(({ name }) => name.toLowerCase().includes(typed)), order);
    const head = make('tr');
    const body = make('tbody');
    const note = make('div', { className: `${CLASS}-note` });

    const valueOf = (row, { i, digits }) => {
        const text = formatted(row.values[i], digits);
        const state = row.states[i];
        const cell = make('td', state === 'warn' || state === 'bad' ? {} : { text });
        if (state === 'warn' || state === 'bad') cell.append(make('b', { text, style: `color:${STATES[state].text}` }));
        return cell;
    };
    const rowOf = (row) => {
        const show = () => pointAt(graph, cellOf(row));
        const worst = ['bad', 'warn'].find((state) => row.states.includes(state));
        const colour = row.level >= 0 ? classes[row.level].colour : worst ? STATES[worst].color : '';
        const name = make('td', { title: row.name }, colour && make('i', { style: `background:${colour}` }));
        name.append(row.name);
        return make('tr', { tabIndex: 0, on: { click: show, keydown: (e) => e.key === 'Enter' && show() } }, name, ...shown.map((column) => valueOf(row, column)));
    };
    const fill = () => {
        const all = rows();
        body.replaceChildren(...all.slice(0, MOST).map(rowOf));
        note.textContent = !all.length ? 'Nothing has this name.' : all.length > MOST ? `The first ${MOST} of ${all.length}. Type a part of a name to see others; copied are all.` : '';
        note.hidden = !note.textContent;
        [...head.children].forEach((th, k) => {
            const by = k ? shown[k - 1].i : -1;
            if (by === order.by) th.setAttribute('aria-sort', order.down ? 'descending' : 'ascending');
            else th.removeAttribute('aria-sort');
            th.querySelector('span').textContent = by === order.by ? (order.down ? ' \u25be' : ' \u25b4') : '';
        });
    };
    const column = (by, label, unit, title) => {
        const button = make('button', { type: 'button', title: title ? `${title}. Click to sort.` : 'Click to sort', on: { click: () => {
            // The first click on a figure brings the highest to the top, on the name the first.
            order = { by, down: order.by === by ? !order.down : by >= 0 };
            fill();
        } } }, label, make('span'));
        if (unit) button.append(make('small', { text: unit }));
        return make('th', {}, button);
    };
    head.append(column(-1, 'Name', ''), ...shown.map(({ i, label, unit, title }) => column(i, label, unit, title)));

    const filter = make('input', { type: 'search', placeholder: 'Filter by name', spellcheck: false, on: {
        input: () => { typed = filter.value.trim().toLowerCase(); fill(); },
        keydown: (e) => e.stopPropagation()
    } });
    const copy = make('button', { type: 'button', text: 'Copy', title: 'Copy the table, to paste it into Excel or another spreadsheet', on: { click: () => {
        const text = tableText(table, rows(), { decimal: decimalSign() });
        const done = () => said(copy, 'Copied');
        navigator.clipboard.writeText(text).then(done, () => said(copy, 'Not allowed'));
    } } });
    const save = make('button', { type: 'button', text: 'CSV', title: 'Save the table as a CSV file', on: { click: () => {
        const decimal = decimalSign();
        const text = `\ufeff${tableText(table, rows(), { decimal, separator: decimal === ',' ? ';' : ',' })}`;
        const url = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
        make('a', { href: url, download: `${table.title}.csv` }).click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } } });
    fill();
    return [make('div', { className: `${CLASS}-tools` }, table.rows.length > 8 && filter, copy, save), make('table', {}, make('thead', {}, head), body), note];
}

/**
 * Adds the tab with the tables to a dashboard.
 * @param {HTMLElement} panel with the overview in .ehd-overview
 * @param {{ data, graph, shortCircuit: boolean, nameOf: (row) => string, cellOf: (row) => mxCell }} study
 */
export function addTables(panel, { data, graph, shortCircuit, nameOf, cellOf }) {
    const overview = panel.querySelector('.ehd-overview');
    const nominalOf = (row) => {
        const cell = cellOf(row);
        return cell && cell.value && cell.value.getAttribute ? Number(cell.value.getAttribute('vn_kv')) : 0;
    };
    const tables = overview ? tablesOf(data, { shortCircuit, nameOf, nominalOf }) : [];
    if (!tables.length) return;
    if (!document.getElementById(`${CLASS}-style`)) document.head.append(make('style', { id: `${CLASS}-style`, textContent: STYLE }));
    const view = make('div', { className: CLASS });
    const tabs = make('div', { className: `${CLASS}-tabs`, role: 'tablist' });
    const kinds = make('div', { className: `${CLASS}-kinds` });
    const content = make('div');
    view.append(kinds, content);

    const openKind = (key) => {
        const table = tables.find((t) => t.key === key) || tables[0];
        if (key) chosen.kind = key;
        [...kinds.children].forEach((button) => button.setAttribute('aria-pressed', button.dataset.kind === table.key));
        content.replaceChildren(...tableView(table, { graph, cellOf: ({ source }) => cellOf(source) }));
    };
    kinds.append(...tables.map(({ key, title, rows }) => {
        const button = make('button', { type: 'button', on: { click: () => openKind(key) } }, title, make('span', { text: String(rows.length) }));
        button.dataset.kind = key;
        return button;
    }));
    const openTab = (tab) => {
        chosen.tab = tab;
        overview.hidden = tab !== 'overview';
        view.hidden = tab === 'overview';
        [...tabs.children].forEach((button) => button.setAttribute('aria-selected', button.dataset.tab === tab));
        if (!view.hidden && !content.children.length) openKind(chosen.kind);
    };
    tabs.append(...[['overview', 'Overview'], ['tables', 'Tables']].map(([tab, text]) => {
        const button = make('button', { type: 'button', role: 'tab', text, on: { click: () => openTab(tab) } });
        button.dataset.tab = tab;
        return button;
    }));
    overview.before(tabs);
    overview.after(view);
    openTab(chosen.tab);
}

if (typeof window !== 'undefined') window.ElectrisimResultTables = { addTables, pointAt };
