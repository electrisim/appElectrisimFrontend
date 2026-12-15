// ExportAvailabilityResultsDialog.js - design availability of an offshore wind export system: the TSO matrix
// (count, FR, MTBF, MTTR, AOD, CDF, EOD, FCU), both criteria of the TSO procedure, the loss after a single
// outage (section 24 of Dz.U. 2022 poz. 1257) and the expected operational availability Dp (section 21).
import { attachBackdropCloseHandler, parkOverlayForCanvas } from '../utils/dialogStyles.js?v=4b97fab69e';
import { mtbfYears, aodHours, fcuPercent, expectedDp } from '../exportAvailabilityMath.js?v=ecedfe65c9';

const GREEN = '#198754';
const RED = '#c92a2a';
const AMBER = '#b45309';
const GREY = '#6c757d';
const EDITED = '#fff4d6';

const STATUS = {
    full: { text: 'Full output', colour: GREEN },
    curtailed: { text: 'Curtailed', colour: AMBER },
    lost: { text: 'No export', colour: RED },
    blocked: { text: 'No export', colour: RED }
};
const ROLE = {
    poc: 'Connection point (TSO)',
    sl_hv: 'Onshore substation, HV',
    sl_lv: 'Onshore substation, export cable side',
    sub: 'Intermediate substation',
    sm: 'Offshore substation'
};
const CHAIN_KIND = {
    export: 'Export cable',
    circuit: 'Export cable',
    ppsl: 'Connection point to onshore substation',
    interlink: 'Interlink between offshore substations'
};
const DATA_SET_LABEL = {
    calc: 'As calculated',
    tso: 'TSO reference values',
    cigre: 'Latest CIGRE surveys',
    lowest: 'Lowest failure rate of the two sets'
};

/** Loading limits of the study: lines and transformers have their own (older results have one for both). */
function loadingText(limits) {
    const l = limits || {};
    const lines = l.loading_lines ?? l.loading;
    const trafos = l.loading_trafos ?? l.loading;
    return lines === trafos ? `${num(lines, 0)} % loading` : `${num(lines, 0)} % loading of lines and cables, ${num(trafos, 0)} % of transformers,`;
}

// ------------------------------------------------------------------ formulas of the TSO procedure
// They live in exportAvailabilityMath.js (shared with the Excel report); exported here as before.
export { mtbfYears, aodHours, fcuPercent, expectedDp };

// ------------------------------------------------------------------ formatting
function num(v, digits = 1) {
    if (v == null || !Number.isFinite(Number(v))) return '—';
    return Number(v).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function badge(text, colour) {
    return `<span style="display:inline-block;padding:2px 8px;border-radius:10px;background:${colour};color:#fff;font-size:11px;font-weight:600;white-space:nowrap;">${esc(text)}</span>`;
}

function passBadge(ok) {
    return badge(ok ? 'PASS' : 'FAIL', ok ? GREEN : RED);
}

function csvCell(v) {
    const s = v == null ? '' : String(v);
    return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** A long note shown on two lines; a click shows all of it. */
function clamp(text, extraStyle = '') {
    return `<div class="ea-clamp" title="Click to show all" style="font-size:11px;color:#6c757d;line-height:1.35;white-space:normal;cursor:pointer;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;${extraStyle}">${text}</div>`;
}

/** Wire the two-line notes inside host: a click opens or closes one (and does not select the row). */
function wireClamps(host) {
    host.querySelectorAll('.ea-clamp').forEach((el) => {
        el.addEventListener('click', (ev) => {
            ev.stopPropagation();
            const open = el.style.webkitLineClamp === 'unset';
            el.style.webkitLineClamp = open ? '2' : 'unset';
            el.style.display = open ? '-webkit-box' : 'block';
        });
    });
}

function siteLabel(site) {
    return { land: 'onshore', ppsl: 'onshore', sea: 'offshore' }[site] || site || '';
}

function unique(list) {
    const seen = new Set();
    return (list || []).filter((x) => (seen.has(x) ? false : (seen.add(x), true)));
}

export class ExportAvailabilityResultsDialog {
    constructor(results, editorUi) {
        this.results = results || {};
        this.ui = editorUi || window.App?.main?.editor?.editorUi;
        this.graph = this.ui?.editor?.graph;
        this.original = (this.results.devices || []).map((d) => ({ ...d }));
        this.rows = this.original.map((d) => ({ ...d }));
        this.dataSet = 'calc';
    }

    show() {
        const overlay = document.createElement('div');
        overlay.className = 'export-availability-results-overlay';
        overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.55);z-index:10000;display:flex;align-items:center;justify-content:center;padding:16px;';
        this._overlay = overlay;
        const box = document.createElement('div');
        box.style.cssText = "background:#fff;border-radius:10px;box-shadow:0 8px 32px rgba(0,0,0,0.28);max-width:1180px;width:100%;max-height:94vh;display:flex;flex-direction:column;overflow:hidden;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;color:#212529;";

        const header = document.createElement('div');
        header.style.cssText = 'padding:16px 24px;border-bottom:1px solid #e9ecef;display:flex;align-items:center;justify-content:space-between;flex-shrink:0;';
        const h = document.createElement('h2');
        h.textContent = 'Offshore Wind Export System Availability';
        h.style.cssText = 'margin:0;font-size:18px;font-weight:700;';
        const close = document.createElement('button');
        close.textContent = '×';
        close.title = 'Close';
        close.style.cssText = 'border:none;background:transparent;font-size:24px;line-height:1;cursor:pointer;color:#6c757d;padding:0 4px;';
        const closeAll = () => {
            this._parkHandle?.dismiss?.();
            overlay.remove();
        };
        close.onclick = closeAll;
        header.appendChild(h);
        header.appendChild(close);
        box.appendChild(header);

        const body = document.createElement('div');
        body.style.cssText = 'flex:1;overflow-y:auto;padding:18px 24px;font-size:13px;';
        box.appendChild(body);

        this._verdictHost = document.createElement('div');
        body.appendChild(this._verdictHost);
        (this.results.warnings || []).forEach((w) => {
            body.appendChild(this._html(`<div style="padding:8px 12px;margin-bottom:10px;border-radius:8px;background:#fff3cd;border:1px solid #ffecb5;color:#664d03;font-size:12px;line-height:1.5;">${esc(w)}</div>`));
        });
        this._tilesHost = document.createElement('div');
        body.appendChild(this._tilesHost);
        body.appendChild(this._html(this._lossHtml()));
        body.appendChild(this._matrix());
        body.appendChild(this._cases());
        body.appendChild(this._html(this._criticalHtml()));
        this._energyHost = document.createElement('div');
        body.appendChild(this._energyHost);
        body.appendChild(this._structure());
        body.appendChild(this._html(this._assumptionsHtml()));

        const footer = document.createElement('div');
        footer.style.cssText = 'padding:12px 24px;border-top:1px solid #e9ecef;display:flex;justify-content:flex-end;gap:8px;flex-shrink:0;background:#fafbfc;';
        footer.style.alignItems = 'center';
        const status = document.createElement('span');
        status.style.cssText = 'margin-right:auto;font-size:12px;color:#495057;';
        this._footerStatus = status;
        const xlsxBtn = this._button('Download Excel', '#198754');
        xlsxBtn.title = 'Excel workbook: the inputs, the failure data, the TSO matrix and the outage cases with live formulas, ' +
            'and a summary that shows whether each requirement of the regulation and the TSO procedure is met';
        xlsxBtn.onclick = () => this._downloadExcel(xlsxBtn);
        const csvBtn = this._button('Download CSV', '#6c757d');
        csvBtn.onclick = () => this._downloadCsv();
        const closeBtn = this._button('Close', '#007bff');
        closeBtn.onclick = closeAll;
        footer.appendChild(status);
        footer.appendChild(xlsxBtn);
        footer.appendChild(csvBtn);
        footer.appendChild(closeBtn);
        box.appendChild(footer);

        overlay.appendChild(box);
        attachBackdropCloseHandler(overlay, box, closeAll);
        document.body.appendChild(overlay);
        this._refresh();
    }

    // ------------------------------------------------------------------ building blocks
    _html(html) {
        const d = document.createElement('div');
        d.innerHTML = html;
        return d;
    }

    _button(text, colour) {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = text;
        b.style.cssText = `padding:7px 14px;border:none;border-radius:6px;background:${colour};color:#fff;font-size:13px;font-weight:600;cursor:pointer;`;
        return b;
    }

    _section(title, subtitle) {
        return `<h3 style="margin:22px 0 4px;font-size:15px;font-weight:700;">${esc(title)}</h3>` +
            (subtitle ? `<div style="font-size:12px;color:#6c757d;margin-bottom:8px;line-height:1.5;">${subtitle}</div>` : '');
    }

    _table(head, rows, opts = {}) {
        const th = head.map((t, i) => `<th style="text-align:${(opts.align && opts.align[i]) || (i === 0 ? 'left' : 'right')};padding:6px 8px;border-bottom:2px solid #dee2e6;font-weight:600;color:#495057;white-space:nowrap;position:sticky;top:0;background:#f8f9fa;z-index:1;">${t}</th>`).join('');
        const wrap = opts.maxHeight ? `max-height:${opts.maxHeight}px;overflow-y:auto;` : '';
        return `<div style="overflow-x:auto;${wrap}border:1px solid #e9ecef;border-radius:8px;margin-bottom:8px;">` +
            `<table style="width:100%;border-collapse:collapse;font-size:12px;"><thead><tr>${th}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
    }

    _summary() {
        return this.results.summary || {};
    }

    /** Totals and both criteria from the (possibly edited) rows. */
    _assess() {
        const s = this._summary();
        let total = 0;
        let cable = 0;
        this.rows.forEach((r) => {
            const f = fcuPercent(r.count, r.fr, r.mttr, r.cdf);
            total += f;
            if (r.export_cable) cable += f;
        });
        const avail = 100 - total;
        const partial = avail + cable;
        const c1 = s.criterion1?.limit ?? (s.multi ? 98.84 : 96.8);
        const c2 = s.criterion2?.limit ?? (s.multi ? 99 : 98);
        const ok1 = avail >= c1 - 1e-9;
        const ok2 = partial >= c2 - 1e-9;
        return { total, cable, avail, partial, c1, c2, ok1, ok2, positive: ok1 && ok2 };
    }

    _edited() {
        return this.rows.some((r, i) => {
            const o = this.original[i];
            return ['count', 'fr', 'mttr', 'cdf'].some((k) => Math.abs((Number(r[k]) || 0) - (Number(o[k]) || 0)) > 1e-12);
        });
    }

    _refresh() {
        const a = this._assess();
        this._verdictHost.innerHTML = this._verdictHtml(a);
        this._tilesHost.innerHTML = this._tilesHtml(a);
        this._energyHost.innerHTML = this._energyHtml();
        if (this._totalsRow) this._totalsRow.innerHTML = this._totalsHtml(a);
        if (this._editNote) this._editNote.style.display = this._edited() ? '' : 'none';
    }

    // ------------------------------------------------------------------ verdict and tiles
    _verdictHtml(a) {
        const s = this._summary();
        const colour = a.positive ? GREEN : RED;
        const tint = a.positive ? '#e8f5ee' : '#fdecec';
        const cables = s.export_cables ?? 0;
        const kind = s.multi ? `${cables} export cables` : 'one export cable';
        const edited = this._edited() ? ' <span style="color:#b45309;font-weight:600;">(with your edits in the table)</span>' : '';
        return `<div style="display:flex;gap:16px;align-items:flex-start;padding:14px 16px;border-radius:10px;background:${tint};border:1px solid ${colour};margin-bottom:14px;">` +
            `<div style="font-size:22px;font-weight:800;color:${colour};white-space:nowrap;">${a.positive ? 'Positive' : 'Negative'}</div>` +
            `<div style="line-height:1.6;">` +
            `<div>Criterion 1: design availability <strong>${num(a.avail, 3)} %</strong>, at least ${num(a.c1, 2)} % ${passBadge(a.ok1)}</div>` +
            `<div>Criterion 2: with the export cable line counted as available <strong>${num(a.partial, 3)} %</strong>, at least ${num(a.c2, 2)} % ${passBadge(a.ok2)}</div>` +
            `<div style="color:#495057;font-size:12px;margin-top:4px;">The TSO assesses the design positively only if both criteria pass${edited}. ` +
            `Connection capacity ${num(s.connection_mw, 1)} MW (${esc(s.connection_source)}), ${kind}, connection point ${esc(s.poc)} (${esc(s.poc_source)}). ` +
            (s.export_kv != null ? `The export system runs from ${num(s.export_kv, 0)} kV (${esc(s.export_kv_source || '')}) to the connection point; the TSO's bays there are not counted. ` : '') +
            `Criterion 1 is the 25-year average of the operational minimum: ${s.multi ? '23 years at 99 % and 2 years at 97 %' : '23 years at 98 % and 2 years at 83 %'} (sections 16 and 20).</div>` +
            `</div></div>`;
    }

    _tile(title, value, sub, colour) {
        return `<div style="flex:1 1 170px;min-width:150px;padding:10px 12px;border:1px solid #e9ecef;border-radius:8px;background:#fafbfc;">` +
            `<div style="font-size:11px;color:#6c757d;text-transform:uppercase;letter-spacing:0.03em;">${esc(title)}</div>` +
            `<div style="font-size:20px;font-weight:700;color:${colour || '#212529'};margin:2px 0;">${value}</div>` +
            `<div style="font-size:11px;color:#6c757d;line-height:1.4;">${sub || ''}</div></div>`;
    }

    _tilesHtml(a) {
        const s = this._summary();
        const lc = this.results.loss_check || {};
        const dp = expectedDp(this.rows, this.results.energy);
        const en = this.results.energy;
        const intactOk = s.intact_status === 'full';
        const tiles = [
            this._tile('Design availability', `${num(a.avail, 3)} %`, `100 % − ΣFCU (${num(a.total, 4)} %)`, a.ok1 ? GREEN : RED),
            this._tile('With the export cable line available', `${num(a.partial, 3)} %`, `+ FCU of the export cable line ${num(a.cable, 4)} %`, a.ok2 ? GREEN : RED),
            this._tile('Capability, all devices in service', `${num(s.p_intact_mw, 1)} MW`,
                (intactOk ? `the full connection capacity, ${esc(s.q_rule || '')}` : `of ${num(s.p_ref_mw, 1)} MW: ${esc(s.intact_worst || 'limited')}`) +
                (s.cdf_basis === 'connection' ? '; CDF against the connection capacity' : (intactOk ? '' : '; CDF against this capability')),
                intactOk ? GREEN : RED),
            this._tile('Largest loss after one outage', `${num(lc.worst_mw, 1)} MW`, `limit ${num(lc.limit_mw, 1)} MW (section 24)`, lc.pass ? GREEN : RED)
        ];
        if (en && dp != null) {
            tiles.push(this._tile('Expected operational availability Dp', `${num(dp, 3)} %`,
                `energy weighted, at least ${num(en.dp_min_percent, 0)} % (section 20)`, dp >= (en.dp_min_percent ?? 99) - 1e-9 ? GREEN : RED));
        }
        tiles.push(this._tile('Load flows', `${num(s.load_flows, 0)}`, `${num(s.seconds, 1)} s, ${num(s.newton_raphson_runs, 0)} Newton-Raphson runs`, '#212529'));
        return `<div style="display:flex;flex-wrap:wrap;gap:10px;margin-bottom:6px;">${tiles.join('')}</div>`;
    }

    // ------------------------------------------------------------------ section 24
    _lossHtml() {
        const lc = this.results.loss_check || {};
        const over = lc.over || [];
        const rows = over.map((o) => `<tr style="border-bottom:1px solid #f1f3f5;"><td style="padding:5px 8px;">${esc(o.label)}</td>` +
            `<td style="text-align:right;padding:5px 8px;color:${RED};font-weight:600;">${num(o.delta_p_mw, 1)}</td></tr>`);
        return this._section('Loss after a single device outage (section 24)',
            `The export lost after one device outage may not exceed ${esc(lc.basis || 'the limit')}: <strong>${num(lc.limit_mw, 1)} MW</strong> here ` +
            `(${num(lc.connections, 0)} connection${lc.connections === 1 ? '' : 's'} between the wind farm and the connection point). ` +
            `Worst case: ${esc(lc.worst_case || '—')}, ${num(lc.worst_mw, 1)} MW. ${passBadge(!!lc.pass)}`) +
            (rows.length ? this._table(['Outage over the limit', 'Loss [MW]'], rows) : '');
    }

    // ------------------------------------------------------------------ the TSO matrix
    _matrix() {
        const wrap = document.createElement('div');
        const s = this._summary();
        wrap.appendChild(this._html(this._section('Devices of the export system (TSO matrix)',
            'FCU = count × AOD × CDF / 8760 × 100 %, with MTBF = 1 / FR and AOD = (1 − MTBF·8760 / (MTBF·8760 + MTTR·24)) · 8760 h. ' +
            'Count, FR, MTTR and CDF can be edited: the totals, both criteria and the expected Dp follow at once. ' +
            `Rows marked ⚡ belong to the export cable line (criterion 2). Failure data used: ${esc(DATA_SET_LABEL[s.data_set] || s.data_set)}.`)));

        const bar = document.createElement('div');
        bar.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-bottom:8px;font-size:12px;';
        const label = document.createElement('span');
        label.textContent = 'Failure data:';
        label.style.color = '#495057';
        const select = document.createElement('select');
        select.style.cssText = 'padding:4px 8px;border:1px solid #ced4da;border-radius:4px;font-size:12px;';
        ['calc', 'tso', 'cigre', 'lowest'].forEach((k) => {
            const o = document.createElement('option');
            o.value = k;
            o.textContent = DATA_SET_LABEL[k];
            select.appendChild(o);
        });
        select.onchange = () => this._applyDataSet(select.value);
        this._dataSetSelect = select;
        const reset = this._button('Reset to the calculation', '#6c757d');
        reset.style.padding = '4px 10px';
        reset.style.fontSize = '12px';
        reset.onclick = () => {
            this.rows = this.original.map((d) => ({ ...d }));
            select.value = 'calc';
            this._renderMatrixBody();
            this._refresh();
        };
        const note = document.createElement('span');
        note.textContent = 'Edited values are highlighted.';
        note.style.cssText = 'color:#b45309;font-weight:600;display:none;';
        this._editNote = note;
        bar.appendChild(label);
        bar.appendChild(select);
        bar.appendChild(reset);
        bar.appendChild(note);
        wrap.appendChild(bar);

        const host = document.createElement('div');
        host.style.cssText = 'overflow:auto;max-height:520px;border:1px solid #e9ecef;border-radius:8px;margin-bottom:8px;';
        const table = document.createElement('table');
        table.style.cssText = 'width:100%;border-collapse:collapse;font-size:12px;';
        const head = ['Device', 'kV', 'Count', 'FR [1/yr]', 'MTBF [yr]', 'MTTR [days]', 'AOD [h/yr]', 'CDF', 'EOD [h/yr]', 'FCU [%]'];
        table.innerHTML = `<thead><tr>${head.map((t, i) => `<th style="text-align:${i === 0 ? 'left' : 'right'};padding:6px 8px;border-bottom:2px solid #dee2e6;font-weight:600;color:#495057;white-space:nowrap;position:sticky;top:0;background:#f8f9fa;z-index:1;">${t}</th>`).join('')}</tr></thead>`;
        this._tbody = document.createElement('tbody');
        table.appendChild(this._tbody);
        const tfoot = document.createElement('tfoot');
        this._totalsRow = document.createElement('tr');
        this._totalsRow.style.cssText = 'background:#f8f9fa;font-weight:700;';
        tfoot.appendChild(this._totalsRow);
        table.appendChild(tfoot);
        host.appendChild(table);
        wrap.appendChild(host);
        this._renderMatrixBody();
        return wrap;
    }

    _applyDataSet(set) {
        const sets = this.results.data_sets || {};
        this.rows.forEach((r, i) => {
            const o = this.original[i];
            if (set === 'calc') {
                r.fr = o.fr;
                r.mttr = o.mttr;
                r.fr_source = o.fr_source;
                r.mttr_source = o.mttr_source;
                return;
            }
            const d = sets[r.key]?.[set];
            if (!d) return;
            r.fr = d[0];
            r.mttr = d[1];
            r.fr_source = d[2];
            r.mttr_source = d[3];
        });
        this._renderMatrixBody();
        this._refresh();
    }

    _renderMatrixBody() {
        const tbody = this._tbody;
        tbody.innerHTML = '';
        const sections = this.results.sections || {};
        const order = Object.keys(sections);
        const bySection = new Map();
        this.rows.forEach((r, i) => {
            const key = order.includes(r.section) ? r.section : 'other';
            if (!bySection.has(key)) bySection.set(key, []);
            bySection.get(key).push(i);
        });
        this._sectionCells = {};
        [...order, ...[...bySection.keys()].filter((k) => !order.includes(k))].forEach((sec) => {
            const idx = bySection.get(sec);
            if (!idx || !idx.length) return;
            const hr = document.createElement('tr');
            hr.style.cssText = 'background:#eef2f7;';
            hr.innerHTML = `<td colspan="9" style="padding:6px 8px;font-weight:700;color:#343a40;">${esc(sections[sec] || sec)}</td>` +
                `<td style="padding:6px 8px;text-align:right;font-weight:700;" data-sec="${esc(sec)}"></td>`;
            this._sectionCells[sec] = { cell: hr.lastChild, rows: idx };
            tbody.appendChild(hr);
            idx.forEach((i) => tbody.appendChild(this._matrixRow(i)));
        });
        this._updateComputed();
    }

    _input(i, field, step) {
        const r = this.rows[i];
        const o = this.original[i];
        const inp = document.createElement('input');
        inp.type = 'number';
        inp.step = step;
        inp.min = '0';
        if (field === 'cdf') inp.max = '1';
        inp.value = String(r[field] ?? '');
        inp.style.cssText = 'width:78px;padding:2px 4px;border:1px solid #ced4da;border-radius:3px;font-size:12px;text-align:right;';
        const mark = () => {
            const changed = Math.abs((Number(r[field]) || 0) - (Number(o[field]) || 0)) > 1e-12;
            inp.style.background = changed ? EDITED : '#fff';
        };
        mark();
        inp.oninput = () => {
            let v = parseFloat(String(inp.value).replace(',', '.'));
            if (!Number.isFinite(v) || v < 0) v = 0;
            if (field === 'cdf') v = Math.min(1, v);
            r[field] = v;
            mark();
            this._updateComputed();
            this._refresh();
        };
        if (field === 'fr') inp.title = `Source: ${r.fr_source || '—'}` + (r.tso_fr != null ? `\nTSO reference: ${r.tso_fr}` : '');
        if (field === 'mttr') inp.title = `Source: ${r.mttr_source || '—'}` + (r.tso_mttr != null ? `\nTSO reference: ${r.tso_mttr} days` : '');
        if (field === 'cdf') inp.title = 'Share of the export capability lost while the device is out (load flows).';
        return inp;
    }

    _matrixRow(i) {
        const r = this.rows[i];
        const tr = document.createElement('tr');
        tr.style.cssText = 'border-bottom:1px solid #f1f3f5;';
        const name = document.createElement('td');
        name.style.cssText = 'padding:4px 8px;min-width:240px;max-width:380px;';
        const cableMark = r.export_cable ? '<span title="Export cable line (criterion 2)" style="margin-right:4px;">⚡</span>' : '';
        name.innerHTML = `${cableMark}<span style="font-weight:600;">${esc(r.device)}</span>` + (r.comment ? clamp(esc(r.comment)) : '');
        wireClamps(name);
        tr.appendChild(name);
        const kv = document.createElement('td');
        kv.style.cssText = 'padding:4px 8px;text-align:right;';
        kv.textContent = r.kv ?? '';
        tr.appendChild(kv);
        const cell = (content) => {
            const td = document.createElement('td');
            td.style.cssText = 'padding:4px 6px;text-align:right;white-space:nowrap;';
            if (content instanceof Node) td.appendChild(content);
            else td.innerHTML = content;
            tr.appendChild(td);
            return td;
        };
        const count = cell(this._input(i, 'count', '1'));
        if (r.unit) {
            const u = document.createElement('div');
            u.style.cssText = 'font-size:10px;color:#6c757d;';
            u.textContent = r.unit;
            count.appendChild(u);
        }
        cell(this._input(i, 'fr', '0.0001'));
        const mtbf = cell('');
        cell(this._input(i, 'mttr', '0.1'));
        const aod = cell('');
        cell(this._input(i, 'cdf', '0.01'));
        const eod = cell('');
        const fcu = cell('');
        r._cells = { mtbf, aod, eod, fcu };
        return tr;
    }

    _updateComputed() {
        this.rows.forEach((r) => {
            if (!r._cells) return;
            const a = aodHours(r.fr, r.mttr);
            const f = fcuPercent(r.count, r.fr, r.mttr, r.cdf);
            r._cells.mtbf.textContent = num(mtbfYears(r.fr), 1);
            r._cells.aod.textContent = num(a, 3);
            r._cells.eod.textContent = num(a * (Number(r.cdf) || 0), 3);
            r._cells.fcu.textContent = num(f, 4);
            r._cells.fcu.style.fontWeight = f > 0.05 ? '700' : '400';
            r._cells.fcu.style.color = f > 0.1 ? RED : '#212529';
        });
        Object.values(this._sectionCells || {}).forEach(({ cell, rows }) => {
            const sum = rows.reduce((acc, i) => acc + fcuPercent(this.rows[i].count, this.rows[i].fr, this.rows[i].mttr, this.rows[i].cdf), 0);
            cell.textContent = num(sum, 4);
        });
    }

    _totalsHtml(a) {
        return `<td colspan="9" style="padding:6px 8px;border-top:2px solid #dee2e6;">ΣFCU (of which the export cable line ${num(a.cable, 4)} %) → availability ${num(a.avail, 3)} %</td>` +
            `<td style="padding:6px 8px;text-align:right;border-top:2px solid #dee2e6;">${num(a.total, 4)}</td>`;
    }

    // ------------------------------------------------------------------ outage cases
    _cases() {
        const wrap = document.createElement('div');
        const s = this._summary();
        const cases = [...(this.results.cases || [])].sort((x, y) => (y.fcu_percent || 0) - (x.fcu_percent || 0) || (y.cdf || 0) - (x.cdf || 0));
        wrap.appendChild(this._html(this._section('Export with each device out (CDF)',
            `The wind farm at 100 % of the connection capacity; for each outage the largest output the export system carries within ` +
            `${loadingText(s.limits)} and ${num(s.limits?.vmin, 2)}–${num(s.limits?.vmax, 2)} p.u., ${esc(s.q_rule || '')}. ` +
            (s.cdf_basis === 'connection'
                ? `CDF = (connection capacity − capability with the device out) / connection capacity (${num(s.p_cdf_mw ?? s.p_ref_mw, 1)} MW), as the TSO procedure states. `
                : `CDF = (capability with all devices in service − capability with the device out) / capability with all devices in service ` +
                  `(${num(s.p_intact_mw, 1)} MW). `) +
            'Click a row to show the device on the diagram.')));
        const rows = cases.map((c, i) => {
            const st = STATUS[c.status] || { text: c.status, colour: GREY };
            const groups = (c.groups || []).map((g) => `${esc(g.label)}: ${num(g.max_mw, 1)} of ${num(g.connected_mw, 1)} MW` +
                (g.turbine_q_mvar != null ? `, turbines ${g.turbine_q_mvar > 0 ? '+' : ''}${num(g.turbine_q_mvar, 1)} Mvar` : '')).join('<br>');
            const route = unique(c.path || []);
            const detail = [c.detail ? esc(c.detail) : '', c.in_zu === false ? '<span style="color:#6c757d;">outside the export system: not in section 24</span>' : '']
                .filter(Boolean).join('<br>');
            return `<tr data-case="${i}" style="border-bottom:1px solid #f1f3f5;cursor:${(c.cell_ids || []).length ? 'pointer' : 'default'};">` +
                `<td style="padding:5px 8px;max-width:320px;"><div style="font-weight:600;">${esc(c.label)}</div>` +
                (route.length ? clamp(`Route: ${esc(route.join(', '))}`) : '') + `</td>` +
                `<td style="padding:5px 8px;text-align:center;">${badge(st.text, st.colour)}</td>` +
                `<td style="padding:5px 8px;text-align:right;">${num(c.p_max_mw, 1)}</td>` +
                `<td style="padding:5px 8px;text-align:right;font-weight:600;">${num(c.cdf, 4)}</td>` +
                `<td style="padding:5px 8px;text-align:right;">${num(c.fcu_percent, 4)}</td>` +
                `<td style="padding:5px 8px;font-size:11px;line-height:1.4;">${detail || '—'}</td>` +
                `<td style="padding:5px 8px;font-size:11px;line-height:1.4;">${groups || '—'}</td></tr>`;
        });
        const host = this._html(this._table(['Outage', 'Status', 'Export [MW]', 'CDF', 'FCU [%]', 'Limited by', 'Each export circuit'], rows,
            { align: ['left', 'center', 'right', 'right', 'right', 'left', 'left'], maxHeight: 460 }));
        wireClamps(host);
        host.querySelectorAll('tr[data-case]').forEach((tr) => {
            const c = cases[Number(tr.getAttribute('data-case'))];
            tr.onmouseenter = () => { tr.style.background = '#f8f9fa'; };
            tr.onmouseleave = () => { tr.style.background = ''; };
            tr.onclick = () => this._showOnDiagram(c.cell_ids || [], c.label);
        });
        wrap.appendChild(host);
        return wrap;
    }

    _showOnDiagram(cellIds, name) {
        const graph = this.graph;
        const model = graph?.getModel?.();
        if (!model) return;
        const cells = (cellIds || []).map((id) => model.getCell(id)).filter(Boolean);
        if (!cells.length) return;
        try {
            graph.setSelectionCells(cells);
            if (graph.scrollCellToVisible) graph.scrollCellToVisible(cells[0], true);
        } catch (e) { /* ignore */ }
        this._parkHandle = parkOverlayForCanvas(this._overlay, { restoreLabel: `Back to Export System Availability (${name || 'outage'})` });
    }

    // ------------------------------------------------------------------ critical failures, energy, structure
    _criticalHtml() {
        const crit = this._summary().critical || [];
        if (!crit.length) {
            return this._section('Critical failures', 'No device of the export system takes out the whole export (CDF = 1).');
        }
        const rows = crit.map((c) => `<tr style="border-bottom:1px solid #f1f3f5;"><td style="padding:5px 8px;">${esc(c.device)}</td>` +
            `<td style="text-align:right;padding:5px 8px;">${num(c.count, 0)}</td><td style="text-align:right;padding:5px 8px;">${num(c.mtbf, 1)}</td>` +
            `<td style="text-align:right;padding:5px 8px;">${num(c.mttr, 1)}</td></tr>`);
        return this._section('Critical failures', 'Devices whose failure stops the whole export (CDF = 1), as the TSO procedure asks to list them with MTBF and MTTR.') +
            this._table(['Device', 'Count', 'MTBF [yr]', 'MTTR [days]'], rows);
    }

    _energyHtml() {
        const en = this.results.energy;
        if (!en) return '';
        const dp = expectedDp(this.rows, en);
        const min = en.dp_min_percent ?? 99;
        const low = en.dp_low_percent ?? 97;
        return this._section('Expected operational availability Dp (section 21)',
            `Dp is the energy that could be exported over the energy the wind farm would produce, averaged over a year of quarter-hours. ` +
            `With an outage the export is capped at (1 − CDF) of the connection capacity, so at low wind it loses less than at full output. ` +
            `Weibull wind (mean ${num(en.mean_ms, 1)} m/s, k ${num(en.k, 1)}), generic power curve ${num(en.cut_in_ms, 1)} / ${num(en.rated_ms, 1)} / ${num(en.cut_out_ms, 1)} m/s, no wake losses.`) +
            `<div style="display:flex;flex-wrap:wrap;gap:10px;margin-bottom:6px;">` +
            this._tile('Expected Dp', `${num(dp, 3)} %`, `at least ${num(min, 0)} % (twice in 25 years ${num(low, 0)} %)`, dp >= min - 1e-9 ? GREEN : RED) +
            this._tile('Capacity factor', `${num(100 * (en.capacity_factor || 0), 1)} %`, 'of the connection capacity', '#212529') +
            this._tile('Time at full output', `${num(en.time_at_full_output_percent, 1)} %`, 'when every outage counts in full', '#212529') +
            this._tile('Time without output', `${num(en.time_without_output_percent, 1)} %`, 'below cut-in or above cut-out', '#212529') +
            `</div>`;
    }

    _structure() {
        const wrap = document.createElement('div');
        const chains = this.results.chains || [];
        const subs = this.results.substations || [];
        wrap.appendChild(this._html(this._section('Export system found in the diagram',
            'From the high-voltage side of the offshore substation transformers to the connection point. Click a row to show it on the diagram.')));
        const cRows = chains.map((ch, i) => {
            const lines = (ch.lines || []).map((l) => `${esc(l.name)} (${num(l.km, 1)} km, ${esc(siteLabel(l.site))}, ${num(l.max_i_ka, 2)} kA)`).join('<br>');
            return `<tr data-chain="${i}" style="border-bottom:1px solid #f1f3f5;cursor:pointer;"><td style="padding:5px 8px;font-weight:600;">${esc(ch.label)}</td>` +
                `<td style="padding:5px 8px;">${esc(CHAIN_KIND[ch.kind] || ch.kind)}</td><td style="padding:5px 8px;">${esc(ch.span)}</td>` +
                `<td style="padding:5px 8px;text-align:right;">${num(ch.km, 1)}</td><td style="padding:5px 8px;text-align:right;">${num(ch.parallel, 0)}</td>` +
                `<td style="padding:5px 8px;font-size:11px;line-height:1.4;">${lines}</td></tr>`;
        });
        const cHost = this._html(this._table(['Connection', 'Type', 'Between', 'Length [km]', 'Parallel', 'Lines'], cRows,
            { align: ['left', 'left', 'left', 'right', 'right', 'left'] }));
        cHost.querySelectorAll('tr[data-chain]').forEach((tr) => {
            const ch = chains[Number(tr.getAttribute('data-chain'))];
            tr.onclick = () => this._showOnDiagram((ch.lines || []).map((l) => l.cell_id).filter(Boolean), ch.label);
        });
        wrap.appendChild(cHost);
        const sRows = subs.map((b, i) => `<tr data-sub="${i}" style="border-bottom:1px solid #f1f3f5;cursor:pointer;"><td style="padding:5px 8px;font-weight:600;">${esc(b.bus)}</td>` +
            `<td style="padding:5px 8px;text-align:right;">${num(b.kv, 0)}</td><td style="padding:5px 8px;">${esc(ROLE[b.role] || b.role)}</td>` +
            `<td style="padding:5px 8px;text-align:right;">${b.systems === 2 ? 'double' : 'single'}</td>` +
            `<td style="padding:5px 8px;font-size:11px;line-height:1.4;">${(b.bays || []).map(esc).join('<br>')}</td>` +
            `<td style="padding:5px 8px;text-align:center;">${b.counted ? 'yes' : '<span style="color:#6c757d;">no (TSO)</span>'}</td></tr>`);
        const sHost = this._html(this._table(['Busbar', 'kV', 'Role', 'Busbars', 'Bays', 'Counted'], sRows,
            { align: ['left', 'right', 'left', 'right', 'left', 'center'] }));
        sHost.querySelectorAll('tr[data-sub]').forEach((tr) => {
            const b = subs[Number(tr.getAttribute('data-sub'))];
            tr.onclick = () => this._showOnDiagram([b.cell_id].filter(Boolean), b.bus);
        });
        wrap.appendChild(sHost);
        return wrap;
    }

    _assumptionsHtml() {
        const list = [...(this.results.assumptions || []), ...(this.results.notes || [])];
        return this._section('Assumptions') +
            `<div style="font-size:12px;color:#495057;line-height:1.55;">${list.map((n) => `<div>• ${esc(n)}</div>`).join('')}</div>`;
    }

    // ------------------------------------------------------------------ Excel
    // The workbook carries the matrix as shown here (edits and the chosen failure data included) with live formulas.
    async _downloadExcel(btn) {
        if (this._excelBusy) return;
        this._excelBusy = true;
        const text = btn.textContent;
        btn.disabled = true;
        btn.textContent = 'Preparing Excel…';
        btn.style.opacity = '0.7';
        btn.style.cursor = 'wait';
        const status = this._footerStatus;
        if (status) {
            status.textContent = '';
            status.style.color = '#495057';
        }
        try {
            const { downloadExportAvailabilityWorkbook } = await import('../exportAvailabilityWorkbook.js?v=28cf088d25');
            let fileName = '';
            try {
                fileName = this.ui?.getCurrentFile?.()?.getTitle?.() || '';
            } catch (_) {
                fileName = '';
            }
            const out = await downloadExportAvailabilityWorkbook(this.results, {
                rows: this.rows,
                dataSet: this._dataSetSelect?.value || 'calc',
                fileName
            });
            if (status) {
                const met = out.values.requirementsMet ? 'requirements met' : 'requirements not met';
                status.textContent = `Saved ${out.name} (${met})`;
            }
        } catch (err) {
            console.error('Export availability: Excel export failed', err);
            if (status) {
                status.textContent = `The Excel file could not be created: ${err?.message || err}`;
                status.style.color = '#b02a37';
            }
        } finally {
            this._excelBusy = false;
            btn.disabled = false;
            btn.textContent = text;
            btn.style.opacity = '';
            btn.style.cursor = 'pointer';
        }
    }

    // ------------------------------------------------------------------ CSV
    _downloadCsv() {
        const s = this._summary();
        const a = this._assess();
        const sections = this.results.sections || {};
        const lines = [];
        const row = (...cells) => lines.push(cells.map(csvCell).join(','));
        row('Offshore wind export system availability');
        row('Connection point', s.poc);
        row('Connection capacity [MW]', s.connection_mw);
        row('Export cables', s.export_cables);
        row('Failure data', DATA_SET_LABEL[this._dataSetSelect?.value] || s.data_set, this._edited() ? 'edited in the results' : '');
        row('CDF measured against', s.cdf_basis === 'connection' ? 'the connection capacity' : 'the export capability with all devices in service',
            s.cdf_basis === 'connection' ? s.p_cdf_mw : s.p_intact_mw);
        row();
        row('Section', 'Device', 'kV', 'Unit', 'Count', 'FR [1/yr]', 'MTBF [yr]', 'MTTR [days]', 'AOD [h/yr]', 'CDF', 'EOD [h/yr]', 'FCU [%]',
            'Export cable line', 'FR source', 'MTTR source', 'Comment');
        this.rows.forEach((r) => {
            const aod = aodHours(r.fr, r.mttr);
            row(sections[r.section] || r.section, r.device, r.kv, r.unit, r.count, r.fr, mtbfYears(r.fr), r.mttr, aod, r.cdf,
                aod * (Number(r.cdf) || 0), fcuPercent(r.count, r.fr, r.mttr, r.cdf), r.export_cable ? 'yes' : 'no',
                r.fr_source, r.mttr_source, r.comment);
        });
        row();
        row('Sum of FCU [%]', a.total);
        row('FCU of the export cable line [%]', a.cable);
        row('Design availability [%]', a.avail, `criterion 1: at least ${a.c1}`, a.ok1 ? 'PASS' : 'FAIL');
        row('Availability with the export cable line available [%]', a.partial, `criterion 2: at least ${a.c2}`, a.ok2 ? 'PASS' : 'FAIL');
        row('Assessment', a.positive ? 'positive' : 'negative');
        const lc = this.results.loss_check || {};
        row('Largest loss after one outage [MW]', lc.worst_mw, `limit ${lc.limit_mw} (section 24)`, lc.pass ? 'PASS' : 'FAIL');
        const dp = expectedDp(this.rows, this.results.energy);
        if (dp != null) row('Expected operational availability Dp [%]', dp);
        row();
        row('Outage', 'Status', 'Export [MW]', 'Connected [MW]', 'CDF', 'FCU [%] (calculated)', 'Limited by', 'In the export system');
        (this.results.cases || []).forEach((c) => {
            row(c.label, c.status, c.p_max_mw, c.p_connected_mw, c.cdf, c.fcu_percent, c.detail, c.in_zu === false ? 'no' : 'yes');
        });
        row();
        (this.results.assumptions || []).forEach((t) => row('Assumption', t));
        (this.results.warnings || []).forEach((t) => row('Warning', t));

        const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'export-system-availability.csv';
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
}

globalThis.ExportAvailabilityResultsDialog = ExportAvailabilityResultsDialog;
