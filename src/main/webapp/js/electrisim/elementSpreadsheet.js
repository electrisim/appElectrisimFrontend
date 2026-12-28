// elementSpreadsheet.js - all element data of the diagram as an Excel workbook, and the edited workbook back into it
import { attachBackdropCloseHandler } from './utils/dialogStyles.js?v=4b97fab69e';
import { readXlsx } from './utils/xlsxReader.js?v=f47019f434';
import { XlsxWorkbook, XLSX_MIME } from './utils/xlsxWriter.js?v=45b2f93b1b';

const ID = 'cell id (do not change)';
// Section headings, links to other cells and results: not data a user enters.
const HIDDEN = /_parameters$|^parameters$|^placeholderId$|^pp_|^term_label_|^elxxx|^cost_per_unit_by_currency$|^label$/;

const typeOf = (cell) => /(?:^|;)shapeELXXX=([^;]*)/.exec(String(cell.style || ''))?.[1] || '';

/** { type: { columns, rows: [{ id, attributes }] } } of everything on the diagram that has data. */
export function elementTables(cells) {
    const out = {};
    cells.forEach((cell) => {
        const type = typeOf(cell), attributes = cell.value?.attributes;
        if (!type || !attributes || /^Result|^NotEditable/.test(type)) return;
        const data = Object.fromEntries([...attributes].map((a) => [a.nodeName, a.nodeValue]).filter(([n]) => !HIDDEN.test(n)));
        const table = (out[type] ??= { columns: [], rows: [] });
        Object.keys(data).forEach((n) => { if (!table.columns.includes(n)) table.columns.push(n); });
        table.rows.push({ id: String(cell.id), attributes: data });
    });
    Object.values(out).forEach((t) => {
        t.columns.sort((a, b) => (b === 'name') - (a === 'name'));
        t.rows.sort((a, b) => String(a.attributes.name ?? '').localeCompare(String(b.attributes.name ?? ''), undefined, { numeric: true }));
    });
    return out;
}

/** A number where the text is one, so that Excel can calculate with it. */
export const cellValue = (t) => (t !== '' && t !== undefined && t !== null && String(Number(t)) === t ? Number(t) : t ?? null);

const asText = (v) => (typeof v === 'boolean' ? (v ? 'true' : 'false') : String(v));
/** The same value, although Excel may write 0.10 as 0.1 or true as TRUE. */
export function sameValue(old, now) {
    if (old === now) return true;
    if (old !== '' && now !== '' && Number(old) === Number(now)) return true;
    return /^(true|false)$/i.test(old) && old.toLowerCase() === now.toLowerCase();
}

/** Differences between a workbook and the diagram: { changes: [{ id, type, name, attribute, from, to }], unknown }. */
export function workbookChanges(sheets, tables) {
    const known = new Map(Object.entries(tables).flatMap(([type, t]) => t.rows.map((r) => [r.id, { type, ...r }])));
    const changes = [];
    let unknown = 0;
    sheets.forEach((sheet) => {
        const [head, ...rows] = sheet.rows;
        const idAt = (head || []).indexOf(ID);
        if (idAt < 0) return;
        rows.forEach((row) => {
            const id = row[idAt];
            if (id === null || id === undefined || id === '') return;
            const element = known.get(String(id));
            if (!element) { unknown++; return; }
            head.forEach((attribute, k) => {
                if (k === idAt || !attribute || HIDDEN.test(attribute)) return;
                const old = element.attributes[attribute], value = row[k];
                if (value === null || value === undefined) {
                    if (old) changes.push({ id: element.id, type: element.type, name: element.attributes.name || element.id, attribute, from: old, to: '' });
                    return;
                }
                const text = asText(value);
                if (old === undefined ? text !== '' : !sameValue(old, text)) changes.push({ id: element.id, type: element.type, name: element.attributes.name || element.id, attribute, from: old ?? '', to: text });
            });
        });
    });
    return { changes, unknown };
}

export async function elementWorkbook(tables) {
    const book = new XlsxWorkbook({ title: 'Element data' });
    const header = { font: { bold: true }, fill: 'D9E1F2', border: { bottom: 'thin', color: '8EA9DB' } }, locked = { font: { color: '808080' } };
    Object.entries(tables).sort(([a], [b]) => a.localeCompare(b)).forEach(([type, table]) => {
        const sheet = book.sheet(type);
        [ID, ...table.columns].forEach((name, k) => { sheet.set(1, k + 1, name, header); sheet.width(k + 1, k ? Math.min(30, Math.max(10, name.length + 2)) : 12); });
        table.rows.forEach((row, r) => {
            sheet.set(r + 2, 1, row.id, locked);
            table.columns.forEach((name, k) => { const v = cellValue(row.attributes[name]); if (v !== null && v !== '') sheet.set(r + 2, k + 2, v); });
        });
        sheet.freeze(1, 2);
    });
    return book.bytes();
}

export function applyChanges(graph, changes) {
    const model = graph.getModel(), byId = new Map();
    changes.forEach((c) => byId.set(c.id, [...(byId.get(c.id) || []), c]));
    model.beginUpdate();
    try {
        byId.forEach((list, id) => {
            const cell = model.getCell(id), node = cell?.value?.cloneNode?.(true);
            if (!node) return;
            list.forEach((c) => node.setAttribute(c.attribute, c.to));
            model.setValue(cell, node);
        });
    } finally { model.endUpdate(); }
    return byId.size;
}

function el(tag, style, text) {
    const node = document.createElement(tag);
    if (style) node.style.cssText = style;
    if (text != null) node.textContent = text;
    return node;
}

export function openElementSpreadsheet(editorUi, graph) {
    if (!graph?.isEnabled?.()) return;
    const cells = () => Object.values(graph.getModel().cells || {});
    const overlay = el('div', 'position:fixed;inset:0;background:rgba(0,0,0,0.55);z-index:10000;display:flex;align-items:center;justify-content:center;padding:16px;');
    const box = el('div', 'background:#fff;border-radius:10px;box-shadow:0 8px 32px rgba(0,0,0,0.28);max-width:860px;width:100%;max-height:92vh;display:flex;flex-direction:column;overflow:hidden;font-family:-apple-system,Segoe UI,Roboto,sans-serif;color:#191919;');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'Element Data in Excel');
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    const close = () => { document.removeEventListener('keydown', onKey); overlay.remove(); };
    document.addEventListener('keydown', onKey);
    const button = (text, onclick, primary) => {
        const b = el('button', `padding:8px 16px;border-radius:6px;font-size:13px;font-weight:600;cursor:pointer;border:1px solid ${primary ? '#0b5ed7' : '#ced4da'};background:${primary ? '#0b5ed7' : '#fff'};color:${primary ? '#fff' : '#191919'};`, text);
        b.type = 'button';
        b.onclick = onclick;
        return b;
    };
    const head = el('div', 'padding:16px 24px;border-bottom:1px solid #e9ecef;');
    head.append(el('h2', 'margin:0 0 4px;font-size:18px;', 'Element Data in Excel'), el('div', 'font-size:13px;color:#666;line-height:1.5;', 'Download the data of all elements, one sheet per type, change values in Excel, and read the file back. You see every change before it goes into the diagram. New rows are not turned into new elements.'));
    const body = el('div', 'flex:1;overflow-y:auto;padding:18px 24px;font-size:13px;');
    const footer = el('div', 'padding:12px 24px;border-top:1px solid #e9ecef;display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end;background:#fafbfc;');
    const pick = el('input');
    pick.type = 'file';
    pick.accept = '.xlsx';
    pick.style.display = 'none';
    const tables = elementTables(cells());
    const summary = Object.entries(tables).map(([type, t]) => `${t.rows.length} × ${type}`).join(', ');
    body.append(el('div', 'line-height:1.6;', summary ? `On this diagram: ${summary}.` : 'This diagram has no elements with data yet.'), pick);
    const apply = button('Apply the changes', () => {}, true);
    apply.style.display = 'none';
    pick.onchange = async () => {
        const file = pick.files[0];
        pick.value = '';
        if (!file) return;
        try {
            const { changes, unknown } = workbookChanges(await readXlsx(await file.arrayBuffer()), elementTables(cells()));
            const table = el('table', 'border-collapse:collapse;width:100%;font-size:12px;margin-top:12px;');
            const row = (tag, values, style) => { const tr = el('tr'); values.forEach((v) => tr.appendChild(el(tag, `text-align:left;padding:6px 8px;border-bottom:1px solid #eef0f2;${style || ''}`, v))); return tr; };
            table.appendChild(row('th', ['Type', 'Element', 'Value', 'Now', 'New'], 'background:#f6f7f8;'));
            changes.slice(0, 500).forEach((c) => table.appendChild(row('td', [c.type, c.name, c.attribute, c.from === '' ? '(empty)' : c.from, c.to === '' ? '(empty)' : c.to])));
            const count = `${changes.length} ${changes.length === 1 ? 'value differs' : 'values differ'} from the diagram.`;
            body.replaceChildren(el('div', 'font-size:15px;font-weight:700;', changes.length ? count : 'The file and the diagram have the same values.'),
                el('div', 'color:#666;margin-top:4px;', [changes.length > 500 ? 'The first 500 are shown.' : '', unknown ? `${unknown} rows belong to no element of this diagram and are left out.` : ''].filter(Boolean).join(' ')), pick);
            if (changes.length) body.appendChild(table);
            apply.style.display = changes.length ? '' : 'none';
            apply.onclick = () => {
                const n = applyChanges(graph, changes);
                body.replaceChildren(el('div', 'font-size:15px;font-weight:700;', `${changes.length} values changed in ${n} elements. Undo (Ctrl+Z) takes them back.`), pick);
                apply.style.display = 'none';
            };
        } catch (e) { alert(`The workbook could not be read.\n\n${e.message || e}`); }
    };
    footer.append(button('Download workbook', async () => {
        const bytes = await elementWorkbook(elementTables(cells()));
        const url = URL.createObjectURL(new Blob([bytes], { type: XLSX_MIME })), a = el('a');
        a.href = url;
        a.download = `${String(editorUi?.getCurrentFile?.()?.getTitle?.() || 'network').replace(/\.[a-z]+$/i, '')}-elements.xlsx`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
    }), button('Read a workbook…', () => pick.click()), apply, button('Close', close));
    box.append(head, body, footer);
    overlay.appendChild(box);
    attachBackdropCloseHandler(overlay, box, close);
    document.body.appendChild(overlay);
}

globalThis.openElementSpreadsheet = openElementSpreadsheet;
