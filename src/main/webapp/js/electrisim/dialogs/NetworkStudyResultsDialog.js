// NetworkStudyResultsDialog.js - results of the network studies (verdict, figures, charts, tables, notes, downloads)
import { attachBackdropCloseHandler, parkOverlayForCanvas } from '../utils/dialogStyles.js?v=4b97fab69e';
import { formatNumber, studyChart } from '../networkStudies/charts.js?v=c0def13fa2';
import { addStudyToReport } from '../studyReport.js?v=3069c4c31b';
import { findCell, showStudyLabels } from '../networkStudies/diagramLabels.js?v=64f3e9fcb7';

const INK = '#191919';
const MUTED = '#666666';
const ROWS_SHOWN = 20;
const TONE = {
    good: { icon: '✓', border: '#a9dfb1', background: '#eefaf0' },
    bad: { icon: '✕', border: '#f1b5b6', background: '#fdf1f1' },
    info: { icon: 'ℹ', border: '#b6d5f8', background: '#f1f7fe' }
};

function el(tag, style, text) {
    const node = document.createElement(tag);
    if (style) node.style.cssText = style;
    if (text != null) node.textContent = text;
    return node;
}

/** One table cell as text: numbers with the digits of the column, a dash for a missing value. */
export function cellText(value, column) {
    if (value === null || value === undefined || value === '') return typeof column.digits === 'number' ? '—' : '';
    return typeof value === 'number' ? formatNumber(value, column.digits ?? undefined) : String(value);
}

/** All tables of a result as one CSV text. Texts that a spreadsheet would run as a formula are defused. */
export function resultCsv(result) {
    const cell = (v) => {
        let t = v == null ? '' : String(v);
        if (typeof v === 'string' && /^[=+\-@\t\r]/.test(t)) t = `'${t}`;
        return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
    };
    const lines = [[result.title], [result.verdict?.text || ''], []];
    (result.tiles || []).forEach((t) => lines.push([t.label, t.value]));
    (result.tables || []).forEach((t) => {
        lines.push([], [t.title], t.columns.map((c) => c.label));
        t.rows.forEach((row) => lines.push(t.columns.map((c) => row[c.key])));
    });
    if (result.notes?.length) lines.push([], ['Notes'], ...result.notes.map((n) => [n]));
    return lines.map((row) => row.map(cell).join(',')).join('\r\n');
}

/** Rows in the order of a column; missing values stay last in both directions. */
export function sortRows(rows, key, descending) {
    const missing = (v) => v === null || v === undefined || v === '';
    return [...rows].sort((a, b) => {
        const [p, q] = [a[key], b[key]];
        if (missing(p) || missing(q)) return missing(p) - missing(q);
        const order = typeof p === 'number' && typeof q === 'number' ? p - q : String(p).localeCompare(String(q), undefined, { numeric: true });
        return descending ? -order : order;
    });
}

export class NetworkStudyResultsDialog {
    constructor(result, graph) {
        this.result = result;
        this.graph = graph || null;
    }

    show() {
        const r = this.result;
        const overlay = el('div', 'position:fixed;inset:0;background:rgba(0,0,0,0.55);z-index:10000;display:flex;align-items:center;justify-content:center;padding:16px;');
        overlay.className = 'network-study-results-overlay';
        this._overlay = overlay;
        const box = el('div', `background:#fff;border-radius:10px;box-shadow:0 8px 32px rgba(0,0,0,0.28);max-width:1180px;width:100%;max-height:94vh;display:flex;flex-direction:column;overflow:hidden;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;color:${INK};`);
        box.setAttribute('role', 'dialog');
        box.setAttribute('aria-label', r.title);
        const onKey = (e) => { if (e.key === 'Escape' && overlay.style.display !== 'none') close(); };
        const close = () => {
            this._park?.dismiss?.();
            document.removeEventListener('keydown', onKey);
            overlay.remove();
        };
        document.addEventListener('keydown', onKey);

        const header = el('div', 'padding:16px 24px;border-bottom:1px solid #e9ecef;display:flex;align-items:center;justify-content:space-between;flex-shrink:0;');
        header.appendChild(el('h2', 'margin:0;font-size:18px;font-weight:700;', r.title));
        const x = el('button', 'border:none;background:transparent;font-size:24px;line-height:1;cursor:pointer;color:#6c757d;padding:0 4px;', '×');
        x.type = 'button';
        x.title = 'Close';
        x.setAttribute('aria-label', 'Close');
        x.onclick = close;
        header.appendChild(x);

        const body = el('div', 'flex:1;overflow-y:auto;padding:18px 24px;');
        if (r.verdict) body.appendChild(this._verdict(r.verdict));
        if (r.tiles?.length) body.appendChild(this._tiles(r.tiles));
        (r.charts || []).forEach((c) => body.append(this._heading(c.title, c.note), studyChart(c)));
        (r.tables || []).filter((t) => t.rows.length).forEach((t) => body.append(this._heading(t.title, t.note), this._table(t)));
        if (r.notes?.length) body.appendChild(this._notes(r.notes));

        const footer = el('div', 'padding:12px 24px;border-top:1px solid #e9ecef;display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px;flex-shrink:0;background:#fafbfc;');
        if (r.overlay?.length && this.graph) {
            const labels = this._button('Show on the diagram');
            labels.title = 'Writes the main result next to each element';
            labels.onclick = () => {
                const count = showStudyLabels(this.graph, r.overlay);
                if (count) this._toDiagram();
                else labels.textContent = 'No element found on the diagram';
            };
            footer.appendChild(labels);
        }
        (r.files || []).forEach((f) => {
            const b = this._button(`Download ${f.name}`);
            b.onclick = () => this._download(f.name, f.base64 ? Uint8Array.from(atob(f.content), (ch) => ch.charCodeAt(0)) : f.content, f.mime, f.base64);
            footer.appendChild(b);
        });
        const report = this._button('Add to the report');
        report.title = 'Collects results for one printable report (Simulate > Study Report)';
        report.onclick = () => {
            const count = addStudyToReport(r);
            report.textContent = `In the report (${count} ${count === 1 ? 'entry' : 'entries'})`;
            report.disabled = true;
        };
        footer.appendChild(report);
        const csv = this._button('Download CSV');
        csv.onclick = () => this._download(`${r.study || 'study'}.csv`, `\ufeff${resultCsv(r)}`, 'text/csv');
        const done = this._button('Close', true);
        done.onclick = close;
        footer.append(csv, done);
        box.append(header, body, footer);
        overlay.appendChild(box);
        attachBackdropCloseHandler(overlay, box, close);
        document.body.appendChild(overlay);
        done.focus({ preventScroll: true });
        return overlay;
    }

    _button(text, primary) {
        const b = el('button', `padding:8px 16px;border-radius:6px;font-size:13px;font-weight:600;cursor:pointer;border:1px solid ${primary ? '#0b5ed7' : '#ced4da'};background:${primary ? '#0b5ed7' : '#fff'};color:${primary ? '#fff' : '#343a40'};`, text);
        b.type = 'button';
        return b;
    }

    _heading(text, sub) {
        const wrap = el('div', 'margin:22px 0 10px;');
        wrap.appendChild(el('div', 'font-size:15px;font-weight:700;', text));
        if (sub) wrap.appendChild(el('div', `font-size:12px;color:${MUTED};margin-top:2px;line-height:1.5;`, sub));
        return wrap;
    }

    _verdict(v) {
        const tone = TONE[v.tone] || TONE.info;
        const box = el('div', `padding:14px 16px;border-radius:8px;border:1px solid ${tone.border};background:${tone.background};`);
        box.appendChild(el('div', 'font-size:17px;font-weight:700;line-height:1.4;', `${tone.icon}  ${v.text}`));
        if (v.detail) box.appendChild(el('div', `font-size:13px;color:${MUTED};margin-top:4px;line-height:1.5;`, v.detail));
        return box;
    }

    _tiles(tiles) {
        const row = el('div', 'display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin-top:12px;');
        tiles.forEach((t) => {
            const tile = el('div', 'border:1px solid #e3e6e9;border-radius:8px;padding:10px 14px;min-width:0;');
            const value = String(t.value);
            tile.appendChild(el('div', `font-size:${value.length > 18 ? 16 : 21}px;font-weight:700;overflow-wrap:anywhere;`, value));
            tile.appendChild(el('div', `font-size:12px;color:${MUTED};`, t.label));
            row.appendChild(tile);
        });
        return row;
    }

    _table(t) {
        const wrap = el('div');
        const holder = el('div', 'overflow-x:auto;border:1px solid #e3e6e9;border-radius:8px;');
        const more = el('div', 'margin-top:8px;');
        const numeric = new Set(t.columns.filter((c) => t.rows.some((r) => typeof r[c.key] === 'number')).map((c) => c.key));
        let sort = null, all = false;
        const draw = () => {
            const table = el('table', 'border-collapse:collapse;width:100%;font-size:12px;');
            const head = el('tr');
            t.columns.forEach((c) => {
                const on = sort?.key === c.key;
                const th = el('th', `padding:0;background:#f6f7f8;border-bottom:1px solid #e3e6e9;text-align:${numeric.has(c.key) ? 'right' : 'left'};`);
                th.setAttribute('aria-sort', on ? (sort.descending ? 'descending' : 'ascending') : 'none');
                const b = el('button', `all:unset;cursor:pointer;display:block;box-sizing:border-box;width:100%;padding:8px 10px;font-weight:600;color:${INK};text-align:inherit;`, `${c.label}${on ? (sort.descending ? ' ▾' : ' ▴') : ''}`);
                b.type = 'button';
                b.title = 'Sort by this column';
                b.onclick = () => {
                    sort = { key: c.key, descending: on ? !sort.descending : numeric.has(c.key) };
                    draw();
                };
                th.appendChild(b);
                head.appendChild(th);
            });
            const thead = el('thead');
            thead.appendChild(head);
            const tbody = el('tbody');
            const rows = sort ? sortRows(t.rows, sort.key, sort.descending) : t.rows;
            (all ? rows : rows.slice(0, ROWS_SHOWN)).forEach((row) => tbody.appendChild(this._row(t, row, numeric)));
            table.append(thead, tbody);
            holder.replaceChildren(table);
            more.replaceChildren();
            if (rows.length > ROWS_SHOWN) {
                const b = this._button(all ? `Show the first ${ROWS_SHOWN}` : `Show all ${rows.length} rows`);
                b.onclick = () => { all = !all; draw(); };
                more.appendChild(b);
            }
        };
        draw();
        wrap.append(holder, more);
        return wrap;
    }

    _row(t, row, numeric) {
        const linked = this.graph && (row._id || row._name);
        const tr = el('tr', `${linked ? 'cursor:pointer;' : ''}${row._tone === 'bad' ? 'background:#fdf1f1;' : ''}`);
        if (linked) {
            tr.tabIndex = 0;
            tr.title = 'Show this element on the diagram';
            tr.onclick = () => this._select(row);
            tr.onkeydown = (e) => { if (e.key === 'Enter') this._select(row); };
        }
        t.columns.forEach((c, i) => {
            const text = cellText(row[c.key], c);
            const long = text.length > 34;
            const td = el('td', `padding:6px 10px;border-bottom:1px solid #f0f1f2;text-align:${numeric.has(c.key) ? 'right' : 'left'};${long ? 'min-width:220px;' : 'white-space:nowrap;'}font-variant-numeric:tabular-nums;`, text);
            if (i === 0 && row._tone === 'bad') td.prepend(el('span', 'color:#dc3c3d;font-weight:700;margin-right:6px;', '✕'));
            tr.appendChild(td);
        });
        return tr;
    }

    _notes(notes) {
        const wrap = el('div', `font-size:12px;color:${MUTED};line-height:1.6;margin-top:18px;`);
        notes.forEach((n) => wrap.appendChild(el('div', 'margin-bottom:4px;', `• ${n}`)));
        return wrap;
    }

    _toDiagram() {
        this._park = parkOverlayForCanvas(this._overlay, { restoreLabel: `Back to results: ${this.result.title}`, zIndex: 10002 });
    }

    _select(row) {
        const cell = findCell(this.graph, { id: row._id, name: row._name });
        if (!cell) return;
        this._toDiagram();
        this.graph.setSelectionCell(cell);
        this.graph.scrollCellToVisible?.(cell, true);
    }

    _download(name, content, mime, binary) {
        const url = URL.createObjectURL(new Blob([content], { type: `${mime || 'text/plain'}${binary ? '' : ';charset=utf-8'}` }));
        const a = document.createElement('a');
        a.href = url;
        a.download = name;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
}

globalThis.NetworkStudyResultsDialog = NetworkStudyResultsDialog;
