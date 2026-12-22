// DataCenterLoadLossResultsDialog.js - results of the Data Center Load Loss study
import { attachBackdropCloseHandler, parkOverlayForCanvas } from '../utils/dialogStyles.js?v=4b97fab69e';

const INK = '#191919';
const MUTED = '#666666';
const CRITICAL = '#dc3c3d';
const SERIES = { off: '#257de0', on: '#f47230' }; // without / with the dip counter
// One hue, light to dark: the deeper the dip, the darker the cell.
const DEPTH = ['#cce3fd', '#b6d5f8', '#9dc8f7', '#84b9f3', '#6aabf1', '#519ced', '#338ced', '#257de0', '#2370cd', '#1b64be', '#1757ac', '#0f4a96', '#0e3d7e'];
const ROWS_SHOWN = 20;

const FAULT_TYPE = { '3ph': 'three-phase', '1ph': 'single-phase' };
export const REASON = {
    ok: '',
    ups: 'UPS, returns',
    curve: 'leaves: dip too long',
    counter: 'leaves: dip count',
    high_voltage: 'leaves: high voltage',
    isolated: 'cut off with the fault'
};
// Short forms for the table cells; the tooltip carries the full reason.
const CHIP = { curve: 'leaves', counter: 'leaves (count)', high_voltage: 'leaves (high V)', ups: 'on UPS', isolated: 'cut off' };
const LEAVES = new Set(['curve', 'counter', 'high_voltage']);

export function mw(value) {
    const n = Number(value);
    return Number.isFinite(n) ? `${n.toLocaleString('en-US', { maximumFractionDigits: n < 10 ? 1 : 0 })} MW` : '—';
}

export function faultName(row) {
    if (row.kind === 'bus') return `Bus ${row.label}`;
    const from = row.from ? ` from ${row.from}` : '';
    return `${row.label}, ${Number(row.x_percent).toLocaleString('en-US', { maximumFractionDigits: 1 })} %${from}`;
}

/** Background and ink of a voltage cell. */
export function dipColour(v) {
    const n = Number(v);
    if (!Number.isFinite(n) || n >= 0.9) return { background: '#ffffff', ink: INK };
    const i = Math.min(DEPTH.length - 1, Math.max(0, Math.floor((0.9 - n) / 0.9 * DEPTH.length)));
    return { background: DEPTH[i], ink: i >= 6 ? '#ffffff' : INK };
}

/** The headline: one sentence with the finding, and whether it passes. */
export function verdict(r) {
    const s = r.summary;
    const set = r.settings;
    const total = mw(s.total_mw);
    if (!s.faults_with_loss) {
        return {
            tone: 'good',
            text: `No data center leaves the grid for any of the ${s.faults} faults.`,
            detail: s.max_ups_mw > 0
                ? `Up to ${mw(s.max_ups_mw)} moves to UPS during the dip and comes back when the voltage returns.`
                : 'The dips stay above the UPS transfer voltage.'
        };
    }
    const share = `${s.faults_with_loss} of ${s.faults} faults make data centers leave the grid.`;
    const worst = s.max_lost_mw >= s.total_mw - 0.5
        ? `The worst fault takes all ${total} at once.`
        : `The worst fault takes ${mw(s.max_lost_mw)} of ${total}.`;
    let detail = `Every fault is cleared normally, in ${set.clearing_ms} ms (${set.clearing_lv_ms} ms below 100 kV).`;
    if (s.max_second_mw > 0) detail += ` The voltage rise after the first loss pushes out up to ${mw(s.max_second_mw)} more.`;
    if (set.limit_mw > 0) {
        return s.faults_over_limit
            ? { tone: 'bad', text: `${share} ${worst}`, detail: `${s.faults_over_limit} faults exceed the limit of ${mw(set.limit_mw)}. ${detail}` }
            : { tone: 'good', text: `${share} ${worst}`, detail: `All of them stay within the limit of ${mw(set.limit_mw)}. ${detail}` };
    }
    return { tone: 'bad', text: `${share} ${worst}`, detail };
}

export function resultsCsv(r) {
    const cell = (v) => {
        let t = v == null ? '' : String(v);
        if (typeof v === 'string' && /^[=+\-@\t\r]/.test(t)) t = `'${t}`;
        return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
    };
    const head = ['Fault on', 'Element', 'Position (%)', 'Fault type', 'kV', 'Clearing (ms)', 'Load leaving (MW)',
        'of it after the voltage rise (MW)', 'Cut off with the fault (MW)', 'On UPS, returns (MW)', 'Highest voltage after (p.u.)',
        ...r.loads.flatMap((l) => [`${l.name}: voltage (p.u.)`, `${l.name}: outcome`])];
    const lines = r.faults.map((f) => [f.kind, f.label, f.x_percent, FAULT_TYPE[f.type], f.vn_kv, f.clearing_ms, f.lost_mw,
        f.second_mw, f.isolated_mw, f.ups_mw, f.max_vm_after, ...f.v.flatMap((v, i) => [v, REASON[f.why[i]] || 'stays'])]);
    return [head, ...lines].map((row) => row.map(cell).join(',')).join('\r\n');
}

function el(tag, style, text) {
    const node = document.createElement(tag);
    if (style) node.style.cssText = style;
    if (text != null) node.textContent = text;
    return node;
}

export class DataCenterLoadLossResultsDialog {
    constructor(results, graph) {
        this.results = results;
        this.graph = graph || null;
        this._all = false;
        this._type = 'all';
    }

    show() {
        const r = this.results;
        const overlay = el('div', 'position:fixed;inset:0;background:rgba(0,0,0,0.55);z-index:10000;display:flex;align-items:center;justify-content:center;padding:16px;');
        overlay.className = 'load-loss-results-overlay';
        this._overlay = overlay;
        const box = el('div', `background:#fff;border-radius:10px;box-shadow:0 8px 32px rgba(0,0,0,0.28);max-width:1180px;width:100%;max-height:94vh;display:flex;flex-direction:column;overflow:hidden;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;color:${INK};`);
        const close = () => { this._park?.dismiss?.(); overlay.remove(); };

        const header = el('div', 'padding:16px 24px;border-bottom:1px solid #e9ecef;display:flex;align-items:center;justify-content:space-between;flex-shrink:0;');
        header.appendChild(el('h2', 'margin:0;font-size:18px;font-weight:700;', 'Data Center Load Loss'));
        const x = el('button', 'border:none;background:transparent;font-size:24px;line-height:1;cursor:pointer;color:#6c757d;padding:0 4px;', '×');
        x.title = 'Close';
        x.setAttribute('aria-label', 'Close');
        x.onclick = close;
        header.appendChild(x);
        box.appendChild(header);

        const body = el('div', 'flex:1;overflow-y:auto;padding:18px 24px;');
        body.append(this._verdict(), this._tiles(), this._comparison(), this._faults(), this._sites(), this._notes());
        box.appendChild(body);

        const footer = el('div', 'padding:12px 24px;border-top:1px solid #e9ecef;display:flex;justify-content:flex-end;gap:8px;flex-shrink:0;background:#fafbfc;');
        const csv = this._button('Download CSV', false);
        csv.onclick = () => this._downloadCsv();
        const done = this._button('Close', true);
        done.onclick = close;
        footer.append(csv, done);
        box.appendChild(footer);
        overlay.appendChild(box);
        attachBackdropCloseHandler(overlay, box, close);
        document.body.appendChild(overlay);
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

    _verdict() {
        const v = verdict(this.results);
        const bad = v.tone === 'bad';
        const box = el('div', `padding:14px 16px;border-radius:8px;border:1px solid ${bad ? '#f1b5b6' : '#a9dfb1'};background:${bad ? '#fdf1f1' : '#eefaf0'};`);
        box.appendChild(el('div', 'font-size:17px;font-weight:700;line-height:1.4;', `${bad ? '✕' : '✓'}  ${v.text}`));
        box.appendChild(el('div', `font-size:13px;color:${MUTED};margin-top:4px;line-height:1.5;`, v.detail));
        return box;
    }

    _tiles() {
        const r = this.results;
        const s = r.summary;
        const peak = Math.max(0, ...r.faults.map((f) => f.max_vm_after || 0));
        const deepest = Math.min(...r.loads.map((l) => l.v_min));
        const row = el('div', 'display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin-top:12px;');
        [
            [mw(s.max_lost_mw), 'largest load loss from one fault'],
            [`${s.faults_with_loss} of ${s.faults}`, 'faults with a load loss'],
            [`${deepest.toFixed(2)} p.u.`, 'deepest dip at a data center'],
            [peak ? `${peak.toFixed(3)} p.u.` : '—', 'highest voltage after a loss']
        ].forEach(([value, label]) => {
            const tile = el('div', 'border:1px solid #e3e6e9;border-radius:8px;padding:10px 14px;');
            tile.appendChild(el('div', 'font-size:22px;font-weight:700;', value));
            tile.appendChild(el('div', `font-size:12px;color:${MUTED};`, label));
            row.appendChild(tile);
        });
        return row;
    }

    /** Largest loss per ride-through curve, without and with the dip counter. */
    _comparison() {
        const r = this.results;
        const set = r.settings;
        const counts = set.counter_limit > 0 && set.dips_per_fault >= set.counter_limit;
        const wrap = el('div');
        wrap.appendChild(this._heading('Same faults, other ride-through rules',
            counts
                ? `Largest load loss from one fault. Each fault gives ${set.dips_per_fault} dips within a minute; the sites with a counter leave after ${set.counter_limit}.`
                : `Largest load loss from one fault, ${set.dips_per_fault === 1 ? 'one dip' : `${set.dips_per_fault} dips`} per fault. The sites' dip counter is not reached.`));
        if (counts) {
            const legend = el('div', `display:flex;gap:18px;font-size:12px;color:${MUTED};margin-bottom:8px;`);
            [['off', 'ride-through curve only'], ['on', 'curve and dip counter']].forEach(([key, text]) => {
                const item = el('span', 'display:inline-flex;align-items:center;gap:6px;');
                item.append(el('span', `width:12px;height:12px;border-radius:3px;background:${SERIES[key]};`), el('span', '', text));
                legend.appendChild(item);
            });
            wrap.appendChild(legend);
        }
        const max = r.summary.total_mw || 1;
        r.comparison.forEach((c) => {
            const row = el('div', 'display:grid;grid-template-columns:270px 1fr;gap:12px;align-items:center;padding:5px 0;');
            row.appendChild(el('div', `font-size:13px;${c.chosen ? 'font-weight:700;' : ''}`, c.name + (c.chosen ? ' (this run)' : '')));
            const bars = el('div', 'display:flex;flex-direction:column;gap:2px;');
            [['off', c.counter_off], ...(counts && c.counter_on ? [['on', c.counter_on]] : [])].forEach(([key, item]) => {
                const line = el('div', 'display:flex;align-items:center;gap:8px;height:16px;');
                line.title = `${c.name}, ${key === 'on' ? 'with' : 'without'} the dip counter: ${mw(item.max_mw)} at most, ${item.faults} of ${r.summary.faults} faults with a loss`;
                line.appendChild(el('div', `height:14px;width:calc((100% - 90px) * ${item.max_mw / max});min-width:2px;background:${SERIES[key]};border-radius:0 4px 4px 0;`));
                line.appendChild(el('div', 'font-size:12px;font-weight:600;white-space:nowrap;', mw(item.max_mw)));
                bars.appendChild(line);
            });
            row.appendChild(bars);
            wrap.appendChild(row);
        });
        return wrap;
    }

    _faults() {
        const wrap = el('div');
        wrap.appendChild(this._heading('Faults, largest load loss first',
            'Each cell is the voltage at the data center during the fault: the darker, the deeper the dip. "On UPS" comes back by itself. Click a fault to see it on the diagram.'));
        const bar = el('div', 'display:flex;gap:6px;margin-bottom:8px;');
        const holder = el('div', 'overflow-x:auto;border:1px solid #e3e6e9;border-radius:8px;');
        const more = el('div', 'margin-top:8px;');
        const types = this.results.settings.fault_types;
        const draw = () => {
            holder.replaceChildren(this._faultTable());
            const rows = this._rows().length;
            more.replaceChildren();
            if (rows > ROWS_SHOWN) {
                const b = this._button(this._all ? `Show the first ${ROWS_SHOWN}` : `Show all ${rows} faults`, false);
                b.onclick = () => { this._all = !this._all; draw(); };
                more.appendChild(b);
            }
            bar.querySelectorAll('button').forEach((b) => {
                const on = b.dataset.type === this._type;
                b.style.background = on ? '#e7f0fd' : '#fff';
                b.style.borderColor = on ? '#257de0' : '#ced4da';
                b.setAttribute('aria-pressed', String(on));
            });
        };
        if (types.length > 1) {
            [['all', 'All'], ['3ph', 'Three-phase'], ['1ph', 'Single-phase']].forEach(([type, label]) => {
                const b = this._button(label, false);
                b.dataset.type = type;
                b.style.padding = '5px 12px';
                b.onclick = () => { this._type = type; draw(); };
                bar.appendChild(b);
            });
            wrap.appendChild(bar);
        }
        wrap.append(holder, more);
        draw();
        if (this.results.faults_left_out) {
            wrap.appendChild(el('div', `font-size:12px;color:${MUTED};margin-top:6px;`,
                `${this.results.faults_left_out} faults with a smaller loss are not listed.`));
        }
        return wrap;
    }

    _rows() {
        return this.results.faults.filter((f) => this._type === 'all' || f.type === this._type);
    }

    _faultTable() {
        const r = this.results;
        const table = el('table', 'border-collapse:separate;border-spacing:0;width:100%;font-size:12px;');
        const th = 'padding:8px 10px;text-align:left;font-weight:600;background:#f6f7f8;border-bottom:1px solid #e3e6e9;white-space:nowrap;';
        const head = el('tr');
        ['Fault', 'Type', 'Load leaving', 'Highest voltage after'].forEach((t) => head.appendChild(el('th', th, t)));
        r.loads.forEach((l) => {
            const cell = el('th', `${th}text-align:center;`, l.name);
            cell.appendChild(el('div', `font-weight:400;color:${MUTED};`, mw(l.p_mw)));
            head.appendChild(cell);
        });
        const thead = el('thead');
        thead.appendChild(head);
        table.appendChild(thead);
        const tbody = el('tbody');
        const td = 'padding:6px 10px;border-bottom:1px solid #f0f1f2;white-space:nowrap;';
        const rows = this._rows();
        (this._all ? rows : rows.slice(0, ROWS_SHOWN)).forEach((f) => {
            const tr = el('tr', 'cursor:pointer;');
            tr.tabIndex = 0;
            tr.title = 'Show this fault on the diagram';
            tr.onclick = () => this._showOnDiagram(f);
            tr.onkeydown = (e) => { if (e.key === 'Enter') this._showOnDiagram(f); };
            tr.appendChild(el('td', td, faultName(f)));
            tr.appendChild(el('td', td, FAULT_TYPE[f.type] || f.type));
            const lost = el('td', `${td}font-weight:700;`, f.lost_mw > 0 ? mw(f.lost_mw) : '0');
            if (f.second_mw > 0) lost.appendChild(el('div', `font-weight:400;color:${MUTED};`, `${mw(f.second_mw)} in a second step`));
            if (f.isolated_mw > 0) lost.appendChild(el('div', `font-weight:400;color:${MUTED};`, `+ ${mw(f.isolated_mw)} cut off`));
            tr.appendChild(lost);
            tr.appendChild(el('td', td, f.max_vm_after == null ? '—' : `${f.max_vm_after.toFixed(3)} (${f.max_vm_bus})`));
            f.v.forEach((v, i) => {
                const c = dipColour(v);
                const why = f.why[i];
                const cell = el('td', `${td}text-align:center;background:${c.background};color:${c.ink};border-left:2px solid #fff;border-bottom:2px solid #fff;`);
                cell.appendChild(el('div', 'font-weight:700;', v.toFixed(2)));
                cell.title = `${r.loads[i].name}: ${v.toFixed(3)} p.u., ${REASON[why] || 'stays'}`;
                if (REASON[why]) {
                    const chip = LEAVES.has(why)
                        ? el('span', `display:inline-block;margin-top:2px;padding:1px 6px;border-radius:8px;background:#fff;color:${CRITICAL};font-size:11px;font-weight:600;`, `✕ ${CHIP[why]}`)
                        : el('span', 'font-size:11px;', CHIP[why]);
                    cell.appendChild(chip);
                }
                tr.appendChild(cell);
            });
            tbody.appendChild(tr);
        });
        table.appendChild(tbody);
        return table;
    }

    _sites() {
        const r = this.results;
        const wrap = el('div');
        wrap.appendChild(this._heading('Data centers'));
        const holder = el('div', 'overflow-x:auto;border:1px solid #e3e6e9;border-radius:8px;');
        const table = el('table', 'border-collapse:collapse;width:100%;font-size:12px;');
        const th = 'padding:8px 10px;text-align:left;font-weight:600;background:#f6f7f8;border-bottom:1px solid #e3e6e9;white-space:nowrap;';
        const td = 'padding:7px 10px;border-bottom:1px solid #f0f1f2;white-space:nowrap;';
        const head = el('tr');
        ['Data center', 'Bus', 'Load', 'Voltage before', 'Deepest dip', 'Fault that causes it',
            `Faults with a dip below ${r.settings.transfer_pu} p.u.`, 'Faults that make it leave'].forEach((t) => head.appendChild(el('th', th, t)));
        table.appendChild(head);
        r.loads.forEach((l) => {
            const tr = el('tr');
            [l.name, `${l.bus} (${l.vn_kv} kV)`, mw(l.p_mw), `${l.v_before.toFixed(3)} p.u.`, `${l.v_min.toFixed(2)} p.u.`, l.v_min_fault,
                `${l.faults_dip} of ${r.summary.faults}`, `${l.faults_lost} of ${r.summary.faults}`].forEach((t) => tr.appendChild(el('td', td, t)));
            table.appendChild(tr);
        });
        holder.appendChild(table);
        wrap.appendChild(holder);
        return wrap;
    }

    _notes() {
        const r = this.results;
        const s = r.settings;
        const wrap = el('div', `font-size:12px;color:${MUTED};line-height:1.6;margin-top:16px;`);
        const curve = s.bands.map(([v, t]) => `below ${v} p.u. for ${t} s`).join(', ');
        [
            `Ride-through curve used, ${s.curve_name}: stays connected ${curve}. ${s.curve_source}`,
            'The voltages are fundamental-frequency values during the fault: loads as constant impedance, generators behind x"d, '
                + 'converters with the current they had before the fault. Motor contribution and controls are left out.',
            'After a loss the load flow is solved with the faulted line and the lost sites out; transformer taps and capacitors stay as they were.',
            'This is a screening study. It finds the faults worth a dynamic simulation (Transient Stability) and does not replace one.',
            ...r.notes
        ].forEach((t) => wrap.appendChild(el('div', 'margin-bottom:4px;', `• ${t.trim()}`)));
        return wrap;
    }

    _showOnDiagram(fault) {
        const graph = this.graph;
        const model = graph?.getModel?.();
        if (!model) return;
        let cell = model.getCell?.(fault.id) || null;
        if (!cell && typeof window.buildGraphCellLookupMap === 'function' && typeof window.resolveGraphCellForResult === 'function') {
            try {
                cell = window.resolveGraphCellForResult(window.buildGraphCellLookupMap(graph), { id: fault.id, name: fault.label }, graph);
            } catch (e) { cell = null; }
        }
        if (!cell) return;
        this._park = parkOverlayForCanvas(this._overlay, { restoreLabel: `Back to results: ${faultName(fault)}`, zIndex: 10002 });
        graph.setSelectionCell(cell);
        graph.scrollCellToVisible?.(cell, true);
    }

    _downloadCsv() {
        const url = URL.createObjectURL(new Blob(['\ufeff' + resultsCsv(this.results)], { type: 'text/csv;charset=utf-8' }));
        const a = document.createElement('a');
        a.href = url;
        a.download = 'data_center_load_loss.csv';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
}

globalThis.DataCenterLoadLossResultsDialog = DataCenterLoadLossResultsDialog;
