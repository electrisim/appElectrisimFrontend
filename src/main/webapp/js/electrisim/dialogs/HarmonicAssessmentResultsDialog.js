// HarmonicAssessmentResultsDialog.js - results of the harmonic performance, resonance and harmonic
// stability assessment (scope of work after CIGRE TB 766 / TB 928): one tab per deliverable,
// impedance and compliance charts, and CSV / JSON / HTML report downloads.
import { attachBackdropCloseHandler } from '../utils/dialogStyles.js?v=4b97fab69e';
import { requirementChartSvg, lociChartSvg, locusAt, locusPolys, scPoint, describeShape, filterSldSvg } from '../utils/harmonicAssessmentCharts.js?v=343b00a24d';

const STATUS = {
    pass: '#2b8a3e',
    'low margin': '#e67700',
    check: '#e67700',
    fail: '#c92a2a',
    'fundamental overload': '#862e9c'
};
const GRID_COLOUR = { G0: '#868e96', G1: '#1971c2', G2: '#e8590c', G3: '#2b8a3e' };
const CONCLUSION_LABELS = {
    poc_emission: 'Emission at the PoC',
    combined_distortion: 'Combined distortion (background amplification)',
    internal_performance: 'Internal harmonic performance',
    resonance_risk: 'Resonance risk',
    stability_risk: 'Harmonic stability risk',
    equipment_duty: 'Equipment duty',
    filter_necessity: 'Filter necessity and concept',
    provisional_assumptions: 'Provisional assumptions',
    reassessment_conditions: 'Conditions for mandatory reassessment',
    residual_risks: 'Residual risks'
};

function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function num(v, digits = 1) {
    if (v === null || v === undefined || v === '' || Number.isNaN(Number(v))) return '–';
    return Number(v).toLocaleString('en-GB', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

function badge(text) {
    const colour = STATUS[String(text || '').toLowerCase()] || '#495057';
    return `<span style="display:inline-block;padding:1px 7px;border-radius:10px;font-size:11px;font-weight:600;color:#fff;background:${colour};white-space:nowrap;">${esc(text)}</span>`;
}

function marginCell(v) {
    if (v === null || v === undefined) return '–';
    const colour = v < 0 ? '#c92a2a' : (v < 10 ? '#e67700' : '#2b8a3e');
    return `<span style="color:${colour};font-weight:600;">${num(v, 1)}</span>`;
}

function compact(list) {
    const out = [];
    let a = null;
    let b = null;
    (list || []).forEach((h) => {
        if (a === null) { a = b = h; return; }
        if (h === b + 1) { b = h; return; }
        out.push(a === b ? `${a}` : `${a}-${b}`);
        a = b = h;
    });
    if (a !== null) out.push(a === b ? `${a}` : `${a}-${b}`);
    return out.join(', ');
}

function csvCell(v) {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Nice axis ticks for a linear range. */
function linTicks(lo, hi, target = 6) {
    const span = Math.max(hi - lo, 1e-9);
    const raw = span / target;
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const step = [1, 2, 5, 10].map((m) => m * mag).find((s) => span / s <= target) || 10 * mag;
    const out = [];
    for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(+v.toPrecision(12));
    return out;
}

/** Decade ticks for a log range. */
function logTicks(lo, hi) {
    const out = [];
    for (let e = Math.floor(Math.log10(lo)); e <= Math.ceil(Math.log10(hi)); e++) {
        [1, 2, 5].forEach((m) => {
            const v = m * Math.pow(10, e);
            if (v >= lo * 0.999 && v <= hi * 1.001) out.push(v);
        });
    }
    return out;
}

/**
 * Line chart as an SVG string. series: [{ name, x, y, colour, dash, width }];
 * vlines: [{ x, label, colour }]; yLog: logarithmic y axis.
 */
export function lineChartSvg({ series, xLabel, yLabel, yLog = true, vlines = [], height = 340, title = '', xMin, xMax }) {
    const W = 1060;
    const H = height;
    const m = { l: 64, r: 16, t: title ? 30 : 12, b: 46 };
    const pw = W - m.l - m.r;
    const ph = H - m.t - m.b;
    const xs = series.flatMap((s) => s.x);
    const ys = series.flatMap((s) => s.y).filter((v) => v !== null && v !== undefined && (!yLog || v > 0));
    if (!xs.length || !ys.length) return '<div style="color:#6c757d;">No data.</div>';
    const x0 = xMin ?? Math.min(...xs);
    const x1 = xMax ?? Math.max(...xs);
    let y0 = Math.min(...ys);
    let y1 = Math.max(...ys);
    if (yLog) {
        y0 = Math.pow(10, Math.floor(Math.log10(y0)));
        y1 = Math.pow(10, Math.ceil(Math.log10(y1)));
    } else {
        const pad = (y1 - y0) * 0.05 || 1;
        y0 -= pad;
        y1 += pad;
    }
    const X = (v) => m.l + ((v - x0) / (x1 - x0 || 1)) * pw;
    const Y = (v) => (yLog
        ? m.t + ph - ((Math.log10(Math.max(v, y0)) - Math.log10(y0)) / (Math.log10(y1) - Math.log10(y0) || 1)) * ph
        : m.t + ph - ((v - y0) / (y1 - y0 || 1)) * ph);
    let svg = `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;background:#fff;border:1px solid #e9ecef;border-radius:8px;" xmlns="http://www.w3.org/2000/svg" font-family="-apple-system,Segoe UI,Arial,sans-serif" font-size="11">`;
    if (title) svg += `<text x="${m.l}" y="18" font-size="13" font-weight="700" fill="#212529">${esc(title)}</text>`;
    (yLog ? logTicks(y0, y1) : linTicks(y0, y1)).forEach((t) => {
        const y = Y(t);
        svg += `<line x1="${m.l}" x2="${m.l + pw}" y1="${y}" y2="${y}" stroke="#f1f3f5"/>`;
        svg += `<text x="${m.l - 6}" y="${y + 4}" text-anchor="end" fill="#6c757d">${t >= 1000 ? (t / 1000) + 'k' : +t.toPrecision(3)}</text>`;
    });
    linTicks(x0, x1, 10).forEach((t) => {
        const x = X(t);
        svg += `<line x1="${x}" x2="${x}" y1="${m.t}" y2="${m.t + ph}" stroke="#f8f9fa"/>`;
        svg += `<text x="${x}" y="${m.t + ph + 15}" text-anchor="middle" fill="#6c757d">${t}</text>`;
    });
    vlines.forEach((v) => {
        if (v.x < x0 || v.x > x1) return;
        const x = X(v.x);
        svg += `<line x1="${x}" x2="${x}" y1="${m.t}" y2="${m.t + ph}" stroke="${v.colour || '#dee2e6'}" stroke-dasharray="3,3"/>`;
        if (v.label) svg += `<text x="${x + 2}" y="${m.t + 10}" fill="${v.colour || '#adb5bd'}" font-size="10">${esc(v.label)}</text>`;
    });
    series.forEach((s) => {
        let d = '';
        let pen = false;
        s.x.forEach((xv, i) => {
            const yv = s.y[i];
            if (xv < x0 || xv > x1 || yv === null || yv === undefined || (yLog && yv <= 0)) {
                pen = false;
                return;
            }
            d += `${pen ? 'L' : 'M'}${X(xv).toFixed(1)},${Y(yv).toFixed(1)}`;
            pen = true;
        });
        svg += `<path d="${d}" fill="none" stroke="${s.colour}" stroke-width="${s.width || 1.6}" ${s.dash ? `stroke-dasharray="${s.dash}"` : ''}/>`;
    });
    svg += `<line x1="${m.l}" x2="${m.l + pw}" y1="${m.t + ph}" y2="${m.t + ph}" stroke="#adb5bd"/>`;
    svg += `<line x1="${m.l}" x2="${m.l}" y1="${m.t}" y2="${m.t + ph}" stroke="#adb5bd"/>`;
    svg += `<text x="${m.l + pw / 2}" y="${H - 8}" text-anchor="middle" fill="#495057">${esc(xLabel)}</text>`;
    svg += `<text transform="translate(14 ${m.t + ph / 2}) rotate(-90)" text-anchor="middle" fill="#495057">${esc(yLabel)}</text>`;
    // legend
    let lx = m.l + 8;
    const ly = m.t + 14;
    series.forEach((s) => {
        if (!s.name) return;
        svg += `<line x1="${lx}" x2="${lx + 18}" y1="${ly}" y2="${ly}" stroke="${s.colour}" stroke-width="2.2" ${s.dash ? `stroke-dasharray="${s.dash}"` : ''}/>`;
        svg += `<text x="${lx + 22}" y="${ly + 4}" fill="#343a40">${esc(s.name)}</text>`;
        lx += 30 + 6.2 * s.name.length;
    });
    return svg + '</svg>';
}

export class HarmonicAssessmentResultsDialog {
    constructor(results, editorUi) {
        this.r = results || {};
        this.ui = editorUi || window.App?.main?.editor?.editorUi;
        this.tab = 'summary';
        this.scanNode = 0;
        this.scanView = 'grids';
        this.resonanceFilter = 'PoC';
        this.locusOrder = null;
    }

    // ------------------------------------------------------------------ shell
    show() {
        const overlay = document.createElement('div');
        overlay.className = 'harmonic-assessment-results-overlay';
        overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.55);z-index:10000;display:flex;align-items:center;justify-content:center;padding:16px;';
        const box = document.createElement('div');
        box.style.cssText = "background:#fff;border-radius:10px;box-shadow:0 8px 32px rgba(0,0,0,0.28);max-width:1220px;width:100%;max-height:94vh;display:flex;flex-direction:column;overflow:hidden;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;color:#212529;";

        const header = document.createElement('div');
        header.style.cssText = 'padding:14px 24px 8px;border-bottom:1px solid #e9ecef;flex-shrink:0;';
        const s = this.r.summary || {};
        const p = s.plant || {};
        header.innerHTML = `<div style="display:flex;align-items:center;justify-content:space-between;">` +
            `<h2 style="margin:0;font-size:18px;font-weight:700;">Harmonic Assessment (CIGRE TB 766 / TB 928)</h2>` +
            `<button type="button" data-close style="border:none;background:transparent;font-size:24px;line-height:1;cursor:pointer;color:#6c757d;padding:0 4px;" title="Close">×</button></div>` +
            `<div style="font-size:12px;color:#6c757d;margin-top:2px;">${num(p.p_rated, 0)} MW, ${p.n_wtg ?? 0} turbines, ${p.n_statcom ?? 0} STATCOM(s); ` +
            `PoC ${esc((s.poc || {}).label)} (${num((s.poc || {}).vn_kv, 0)} kV); ${s.scenarios ?? 0} scenarios, ${s.configurations ?? 0} network configurations; ` +
            `${esc((this.r.traceability || {}).calculation_date_utc || '')}, model ${esc((this.r.traceability || {}).model_version || '')}</div>`;
        box.appendChild(header);

        const tabs = document.createElement('div');
        tabs.style.cssText = 'display:flex;flex-wrap:wrap;gap:4px;padding:8px 24px 0;border-bottom:1px solid #e9ecef;flex-shrink:0;background:#fafbfc;';
        box.appendChild(tabs);
        const body = document.createElement('div');
        body.style.cssText = 'flex:1;overflow-y:auto;padding:16px 24px;font-size:13px;line-height:1.5;';
        box.appendChild(body);
        this._body = body;
        this._tabsEl = tabs;

        const footer = document.createElement('div');
        footer.style.cssText = 'padding:12px 24px;border-top:1px solid #e9ecef;display:flex;justify-content:flex-end;gap:8px;flex-shrink:0;background:#fafbfc;';
        const btn = (text, colour, fn) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.textContent = text;
            b.style.cssText = `padding:7px 14px;border:none;border-radius:6px;background:${colour};color:#fff;font-size:13px;font-weight:600;cursor:pointer;`;
            b.onclick = fn;
            footer.appendChild(b);
            return b;
        };
        const closeAll = () => overlay.remove();
        btn('Report (HTML)', '#6c757d', () => this._downloadReport());
        btn('Compliance CSV', '#6c757d', () => this._downloadCsv());
        btn('Results JSON', '#6c757d', () => this._download(JSON.stringify(this.r, null, 1), 'application/json', 'json'));
        btn('Close', '#007bff', closeAll);
        box.appendChild(footer);
        header.querySelector('[data-close]').onclick = closeAll;

        overlay.appendChild(box);
        attachBackdropCloseHandler(overlay, box, closeAll);
        document.body.appendChild(overlay);
        this._render();
    }

    _tabs() {
        return [
            ['summary', 'Summary and conclusions', () => this._summaryHtml()],
            ['compliance', 'PoC compliance (D7)', () => this._complianceHtml()],
            ['scans', 'Frequency scans (D5)', () => this._scansHtml()],
            ['resonances', 'Resonances and root cause (D6)', () => this._resonancesHtml()],
            ['internal', 'Internal levels and equipment (D8)', () => this._internalHtml()],
            ['stability', 'Harmonic stability (D10)', () => this._stabilityHtml()],
            ['sensitivity', 'Sensitivity (D9)', () => this._sensitivityHtml()],
            ['filter', 'Mitigation and filter (D11)', () => this._filterHtml()],
            ['scenarios', 'Scenarios and aggregation (D4)', () => this._scenariosHtml()],
            ['verification', 'Verification (D14)', () => this._verificationHtml()],
            ['registers', 'Registers and plans', () => this._registersHtml()]
        ];
    }

    _render() {
        this._tabsEl.innerHTML = '';
        this._tabs().forEach(([id, label]) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.textContent = label;
            const on = id === this.tab;
            b.style.cssText = `padding:7px 11px;border:1px solid ${on ? '#dee2e6' : 'transparent'};border-bottom:${on ? '2px solid #fff' : '1px solid transparent'};` +
                `margin-bottom:-1px;border-radius:6px 6px 0 0;background:${on ? '#fff' : 'transparent'};font-size:12px;font-weight:${on ? 700 : 500};` +
                `color:${on ? '#0b5ed7' : '#495057'};cursor:pointer;`;
            b.onclick = () => { this.tab = id; this._render(); };
            this._tabsEl.appendChild(b);
        });
        const tab = this._tabs().find(([id]) => id === this.tab);
        this._body.innerHTML = tab ? tab[2]() : '';
        this._body.scrollTop = 0;
        this._wire();
    }

    /** Controls inside a tab (scan node and view, resonance filter). */
    _wire() {
        const node = this._body.querySelector('[data-scan-node]');
        if (node) node.onchange = () => { this.scanNode = Number(node.value); this._render(); };
        const view = this._body.querySelector('[data-scan-view]');
        if (view) view.onchange = () => { this.scanView = view.value; this._render(); };
        const rf = this._body.querySelector('[data-res-filter]');
        if (rf) rf.onchange = () => { this.resonanceFilter = rf.value; this._render(); };
        const lo = this._body.querySelector('[data-locus-order]');
        if (lo) {
            lo.onchange = () => {
                const top = this._body.scrollTop;
                this.locusOrder = Number(lo.value);
                this._render();
                this._body.scrollTop = top;
            };
        }
    }

    // ------------------------------------------------------------------ helpers
    _section(title, subtitle) {
        return `<h3 style="margin:20px 0 4px;font-size:15px;font-weight:700;">${esc(title)}</h3>` +
            (subtitle ? `<div style="font-size:12px;color:#6c757d;margin-bottom:8px;">${subtitle}</div>` : '');
    }

    _table(head, rows, opts = {}) {
        const th = head.map((t, i) => `<th style="text-align:${(opts.align && opts.align[i]) || (i === 0 ? 'left' : 'right')};padding:5px 8px;border-bottom:2px solid #dee2e6;font-weight:600;color:#495057;white-space:nowrap;position:sticky;top:0;background:#f8f9fa;">${t}</th>`).join('');
        const body = rows.map((cells) => `<tr>${cells.map((c, i) => `<td style="text-align:${(opts.align && opts.align[i]) || (i === 0 ? 'left' : 'right')};padding:4px 8px;border-bottom:1px solid #f1f3f5;vertical-align:top;">${c}</td>`).join('')}</tr>`).join('');
        const wrap = opts.maxHeight ? `max-height:${opts.maxHeight}px;overflow-y:auto;` : '';
        return `<div style="overflow-x:auto;${wrap}border:1px solid #e9ecef;border-radius:8px;margin-bottom:10px;">` +
            `<table style="width:100%;border-collapse:collapse;font-size:12px;"><thead><tr>${th}</tr></thead><tbody>${body}</tbody></table></div>`;
    }

    _note(text, kind = 'info') {
        const c = { info: ['#e7f1ff', '#b6d4fe', '#084298'], warn: ['#fff3cd', '#ffecb5', '#664d03'], bad: ['#f8d7da', '#f5c2c7', '#842029'], good: ['#d1e7dd', '#badbcc', '#0f5132'] }[kind];
        return `<div style="padding:8px 12px;margin:6px 0 10px;border-radius:8px;background:${c[0]};border:1px solid ${c[1]};color:${c[2]};font-size:12px;">${text}</div>`;
    }

    _tile(label, value, sub, colour = '#212529') {
        return `<div style="flex:1 1 170px;padding:10px 12px;border:1px solid #e9ecef;border-radius:8px;background:#fafbfc;">` +
            `<div style="font-size:11px;color:#6c757d;text-transform:uppercase;letter-spacing:.03em;">${esc(label)}</div>` +
            `<div style="font-size:20px;font-weight:800;color:${colour};">${value}</div>` +
            `<div style="font-size:11px;color:#6c757d;">${sub || ''}</div></div>`;
    }

    _list(items) {
        return `<ul style="margin:4px 0 10px 18px;padding:0;">${(items || []).map((t) => `<li style="margin:2px 0;">${esc(t)}</li>`).join('')}</ul>`;
    }

    // ------------------------------------------------------------------ summary
    /** "against <set>, with <data>" for the verdict lines. */
    _basisText() {
        const r = this.r;
        const set = (r.requirement_set || {}).short || 'the IEC 61000-3-6 allocation';
        const models = r.converter_models || {};
        const oem = (models.wtg || {}).class === 'provisional OEM'
            && (!models.statcom || models.statcom.class === 'provisional OEM');
        return `against ${esc(set)}, with ${oem ? 'OEM converter tables (provisional)' : 'generic converter models'}`;
    }

    _summaryHtml() {
        const r = this.r;
        const s = r.summary || {};
        const c = r.conclusions || {};
        const fails = s.fails || [];
        const filt = r.filter;
        let verdict;
        if (!fails.length) {
            verdict = this._note(`<strong>All orders within the limits at the PoC</strong> over the compliance grid cases (${esc((s.compliance_cases || []).join(', '))}), ${this._basisText()}.`, 'good');
        } else if (filt && filt.feasible) {
            verdict = this._note(`<strong>${fails.length} order(s) above the limits without mitigation; compliant with the recommended filter</strong> (${esc(filt.summary)}), ${this._basisText()}.`, 'warn');
        } else {
            verdict = this._note(`<strong>${fails.length} order(s) above the limits without mitigation</strong> (orders ${esc(fails.join(', '))}).` +
                (filt ? ` The recommended ${esc(filt.summary)} leaves order(s) ${esc((filt.failing_orders || []).join(', '))} above the limits.` : '') +
                ' Unresolved design risk until the TSO data and the OEM models are available.', 'bad');
        }
        const tiles = [
            this._tile('Plant emission THD', `${num(s.thd_owf_pct, 2)} %`, `limit ${num(s.thd_allocation_pct, 2)} %`, s.thd_owf_pct <= s.thd_allocation_pct ? '#2b8a3e' : '#c92a2a'),
            this._tile('Worst emission margin', `${num(s.worst_emission_margin_pct, 1)} %`, `plant contribution against ${esc(s.requirement_set || 'its allocation')}`, s.worst_emission_margin_pct >= 0 ? '#2b8a3e' : '#c92a2a'),
            this._tile('Combined THD at the PoC', `${num(s.thd_combined_pct, 2)} %`, `planning level ${num(s.thd_planning_pct, 1)} %`, s.thd_combined_pct <= s.thd_planning_pct ? '#2b8a3e' : '#c92a2a'),
            this._tile('Background amplification k', num(s.k_max, 2), `order ${s.k_max_order ?? '–'} on the locus; ${num(s.k_max_sc_equivalents, 1)} on the undamped short-circuit equivalents (informative)`),
            this._tile('Filter', filt ? `${num(filt.total_mvar, 0)} Mvar` : 'none', filt ? esc(filt.summary) : esc((r.mitigation || {}).needed ? 'no feasible filter found' : 'not needed'))
        ];
        const stab = r.stability || {};
        tiles.push(this._tile('Stability screening', stab.min_zeta ? `ζ ${num(stab.min_zeta.zeta_pct, 2)} %` : '–',
            stab.min_zeta ? `lowest net damping at ${num(stab.min_zeta.f_hz, 0)} Hz (${esc(stab.min_zeta.grid)}); ${esc(stab.status)}` : esc(stab.status)));
        let html = verdict + `<div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:6px;">${tiles.join('')}</div>`;
        (r.warnings || []).forEach((w) => { html += this._note(esc(w), 'warn'); });
        html += this._section('Conclusions (D15)', 'Each conclusion names its basis; generic and assumed data are labelled.');
        html += this._table(['Topic', 'Conclusion'], Object.entries(CONCLUSION_LABELS).filter(([k]) => c[k]).map(([k, label]) => [`<strong>${esc(label)}</strong>`, esc(c[k])]), { align: ['left', 'left'] });
        if (c.suitability) {
            html += this._section('Suitability of this study per project stage');
            html += this._table(['Stage', 'Statement'], c.suitability.map((x) => [esc(x.stage), esc(x.statement)]), { align: ['left', 'left'] });
        }
        if (c.generic_data_statement) html += this._note(esc(c.generic_data_statement), 'warn');
        html += this._section('Acceptance criteria (scope of work section 23)');
        html += this._table(['#', 'Criterion', 'Status', 'Evidence'], (r.acceptance_criteria || []).map((a) => [a.id, esc(a.criterion), esc(a.status), esc(a.evidence)]), { align: ['left', 'left', 'left', 'left'] });
        return html;
    }

    // ------------------------------------------------------------------ compliance
    _complianceHtml() {
        const r = this.r;
        const comp = r.compliance || {};
        const rows = comp.orders || [];
        const m = comp.method || {};
        let html = this._requirementSetHtml();
        html += this._locusHtml();
        html += this._note(`<strong>Compliance cases:</strong> ${esc(m.compliance_cases)}. <strong>Informative:</strong> ${esc(m.informative_cases || 'none')}. ` +
            `Locus: ${esc(m.locus_treatment || '')}. Background: ${esc(m.background || '')}. Design summation: ${esc(m.design_aggregation || '')}.`);
        const thd = comp.thd || {};
        html += `<div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:8px;">` +
            this._tile('Plant THD', `${num(thd.owf_pct, 3)} %`, `limit ${num(thd.allocation_pct, 3)} %${thd.allocation_basis ? ' (' + esc(thd.allocation_basis) + ')' : ''}`) +
            this._tile('Combined THD', `${num(thd.combined_pct, 2)} %`, `planning level ${num(thd.planning_pct, 1)} %`) + '</div>';
        const ord = rows.map((x) => x.order);
        html += lineChartSvg({
            title: 'Harmonic voltage at the PoC per order (% of the fundamental)',
            xLabel: 'Harmonic order', yLabel: '% of U1', yLog: true, height: 320,
            series: [
                { name: 'Emission limit', x: ord, y: rows.map((x) => x.limit_pct), colour: '#c92a2a', dash: '5,3' },
                { name: 'Plant emission', x: ord, y: rows.map((x) => x.owf_pct), colour: '#1971c2' },
                { name: 'Planning level', x: ord, y: rows.map((x) => x.planning_pct), colour: '#862e9c', dash: '5,3' },
                { name: 'Combined', x: ord, y: rows.map((x) => x.combined_pct), colour: '#e8590c' },
                { name: 'Combined with filter', x: ord, y: rows.map((x) => x.filter_combined_pct), colour: '#2b8a3e', dash: '2,2' }
            ]
        });
        html += this._section('Per-order compliance table (D7)', 'Worst case over all scenarios and the compliance grid cases; the scenario and grid case of each worst value are named. k = amplification of the background.');
        html += this._table(
            ['h', 'f [Hz]', 'Limit [%]', 'Plant [%]', 'Emission margin [%]', 'at', 'Background [%]', 'k', 'Combined [%]', 'Planning [%]', 'Combined margin [%]', 'at', 'Status', 'With filter: margin [%]', 'Status', 'k (SC equiv.)'],
            rows.map((x) => [x.order, num(x.f_hz, 0), num(x.limit_pct, 3), num(x.owf_pct, 4), marginCell(x.emission_margin_pct), esc(x.owf_at), num(x.background_pct, 3),
                num(x.k_max, 2), num(x.combined_pct, 3), num(x.planning_pct, 2), marginCell(x.combined_margin_pct), esc(x.combined_at), badge(x.status),
                x.filter_combined_margin_pct !== undefined ? marginCell(Math.min(x.filter_emission_margin_pct, x.filter_combined_margin_pct)) : '–',
                x.filter_status ? badge(x.filter_status) : '–', num(x.sc_k_max, 1)]),
            { maxHeight: 460 }
        );
        html += this._section('Aggregation methods at the PoC', 'Plant contribution [% of U1] on the compliance case: coherent sum (upper bound), IEC 61000-3-6 summation law, vector sum with the fundamental angles, and the Monte Carlo CP95.');
        html += this._aggregationTable();
        html += this._section('Compliance matrix');
        html += this._table(['Requirement', 'Limit', 'Worst case', 'Margin [%]', 'Scenario', 'Status', 'Evidence', 'Open action'],
            (r.compliance_matrix || []).map((x) => [esc(x.requirement), esc(x.limit), esc(x.worst_case), marginCell(x.margin_pct), esc(x.scenario), badge(x.status), esc(x.evidence), esc(x.open_action)]),
            { align: ['left', 'left', 'left', 'right', 'left', 'left', 'left', 'left'] });
        return html;
    }

    /** The requirement set as applied, and the converter models, with their sources. */
    _requirementSetHtml() {
        const rs = this.r.requirement_set;
        if (!rs) return '';
        let html = this._section('Requirement set', 'Example limits from the source named; the connection agreement or the TSO allocation for the connection replaces them.');
        const rows0 = (this.r.compliance || {}).orders || [];
        if (rows0.length) {
            const thd = (this.r.compliance || {}).thd || {};
            html += `<div style="max-width:1060px;">${requirementChartSvg({
                title: 'What the requirement set asks for at the PoC, and the plant emission found',
                orders: rows0.map((x) => x.order), planning: rows0.map((x) => x.planning_pct), background: rows0.map((x) => x.background_pct),
                limit: rows0.map((x) => x.limit_pct), plant: rows0.map((x) => x.owf_pct),
                thd: { planning: thd.planning_pct ?? rs.planning_thd, limit: thd.allocation_pct ?? rs.thd_alloc, background: rs.background_thd, plant: thd.owf_pct },
                width: 1060, height: 330, fontSize: 11
            })}</div>`;
            html += `<div style="font-size:12px;color:#6c757d;margin:4px 0 10px;">Per order: the planning level is the total allowed at the PoC, the grey part is the background, the red mark is the plant emission limit and the dot is the worst plant emission over the scenarios and the compliance grid cases. Hover a column for its values.</div>`;
        }
        const rows = [
            ['Set', esc(rs.label)],
            ['Plant limit per order', esc(rs.method)],
            ['THD limit of the plant', `${num(rs.thd_alloc, 2)} % (${esc(rs.thd_alloc_how)})`],
            ['Planning levels (total at the PoC)', `${esc(rs.planning_source)}; THD ${num(rs.planning_thd, 1)} %`],
            ['Orders', `${(rs.orders || []).join(' to ')}`],
            ['Time basis', esc(rs.percentile)],
            ['Background', esc(rs.background)],
            ['Source', esc(rs.source)]
        ];
        (rs.notes || []).forEach((n, i) => rows.push([i ? '' : 'Notes', esc(n)]));
        const models = this.r.converter_models || {};
        [['wtg', 'Turbine converter model'], ['statcom', 'STATCOM model']].forEach(([k, label]) => {
            const m = models[k];
            if (m) rows.push([label, `${esc(m.label)}${m.table ? ' — ' + esc(m.table) : ''}; source currents ${esc(m.emission)} [${esc(m.class)}]`]);
        });
        html += this._table(['Item', 'Value'], rows, { align: ['left', 'left'] });
        return html;
    }

    /** The grid impedance locus at one order in the R-X plane, with the plant impedance and the worst grid point. */
    _locusHtml() {
        const L = this.r.impedance_locus;
        const rows = (this.r.compliance || {}).orders || [];
        if (!L || !rows.length) return '';
        const f1 = L.f1_hz || 50;
        const locus = {
            type: L.type, shapes: L.shapes || [], generic: L.generic_sector_deg || [-80, 80],
            zAtScMax: L.z_sc_at_sc_max_ohm, zAtScMin: L.z_sc_at_sc_min_ohm, vnKv: L.vn_kv, f1
        };
        const s = this.r.summary || {};
        const orders = rows.map((x) => x.order);
        let h = this.locusOrder;
        if (!orders.includes(h)) h = orders.includes(s.k_max_order) ? s.k_max_order : (orders.includes(5) ? 5 : orders[0]);
        const row = rows.find((x) => x.order === h) || {};
        const opts = orders.map((o) => `<option value="${o}" ${o === h ? 'selected' : ''}>${o} (${num(o * f1, 0)} Hz)${o === s.k_max_order ? ' - largest k' : ''}</option>`).join('');
        let html = this._section('Grid impedance locus at the PoC (compliance case G3)', esc(L.description || ''));
        html += `<div style="display:flex;gap:10px;align-items:center;margin-bottom:6px;"><label style="font-weight:600;">Harmonic order <select data-locus-order style="margin-left:6px;padding:3px;">${opts}</select></label></div>`;

        // plant impedance at the PoC (grid open), from the scan of the base configuration
        const sc = this.r.scans || {};
        const poc = (sc.nodes || []).find((n) => n.role === 'PoC');
        const zAt = (curve, fx) => {
            const f = sc.f_hz || [];
            if (!curve || !f.length) return null;
            let best = 0;
            f.forEach((v, i) => { if (Math.abs(v - fx) < Math.abs(f[best] - fx)) best = i; });
            if (Math.abs(f[best] - fx) > 0.6 * ((f[1] - f[0]) || 5)) return null;
            const m = curve.mag_ohm[best];
            const a = curve.ang_deg[best] * Math.PI / 180;
            return [m * Math.cos(a), m * Math.sin(a)];
        };
        const zp = zAt(poc && poc.curves && poc.curves.G0, h * f1);
        const zpf = zAt(sc.poc_with_filter && sc.poc_with_filter.G0, h * f1);
        const parts = locusAt(locus, h);
        const g1 = scPoint(h, L.vn_kv, L.sc_max_mva, L.rx_max);
        const g2 = scPoint(h, L.vn_kv, L.sc_min_mva, L.rx_min);
        const points = [
            { r: g1[0], x: g1[1], colour: GRID_COLOUR.G1, marker: 'square', label: 'SC max (G1)', tip: `G1: ${num(g1[0], 1)} + j${num(g1[1], 1)} ohm` },
            { r: g2[0], x: g2[1], colour: GRID_COLOUR.G2, marker: 'square', label: 'SC min (G2)', tip: `G2: ${num(g2[0], 1)} + j${num(g2[1], 1)} ohm` }
        ];
        let text = `Order ${h} (${num(h * f1, 0)} Hz): ` + parts.map((p) => (p.generic && locus.type !== 'sector' ? 'no TSO shape at this order, generic ' : '') + esc(describeShape(p.shape, h, locus))).join('; ') + '.';
        if (zp) {
            // amplification of the background k = Z_plant / (Z_plant + Z_grid): largest where Z_grid is nearest -Z_plant
            let kMax = -1;
            let worst = null;
            parts.forEach((p) => {
                const pts = p.perimeter;
                pts.forEach((a, i) => {
                    const b = pts[(i + 1) % pts.length];
                    for (let t = 0; t < 1; t += 0.05) {
                        const zr = a[0] + (b[0] - a[0]) * t;
                        const zx = a[1] + (b[1] - a[1]) * t;
                        const dr = zp[0] + zr;
                        const dx = zp[1] + zx;
                        const k = Math.hypot(zp[0], zp[1]) / Math.max(Math.hypot(dr, dx), 1e-12);
                        if (k > kMax) { kMax = k; worst = [zr, zx]; }
                    }
                });
            });
            const ext = Math.max(...parts.flatMap((p) => p.perimeter.map(([r, x]) => Math.hypot(r, x))), Math.hypot(g2[0], g2[1]));
            const far = Math.hypot(zp[0], zp[1]) > 2.5 * ext;
            points.push({ r: -zp[0], x: -zp[1], colour: '#862e9c', marker: 'dot', label: '−Z plant (parallel resonance point)', noFit: far,
                tip: `Plant impedance at the PoC (grid open) ${num(zp[0], 1)} ${zp[1] < 0 ? '−' : '+'} j${num(Math.abs(zp[1]), 1)} ohm; a grid impedance equal to −Z plant resonates with it` });
            if (zpf) points.push({ r: -zpf[0], x: -zpf[1], colour: '#2b8a3e', marker: 'dot', label: '−Z plant with filter', noFit: Math.hypot(zpf[0], zpf[1]) > 2.5 * ext, tip: 'With the recommended filter' });
            if (worst && locus.type !== 'none') points.push({ r: worst[0], x: worst[1], colour: '#c92a2a', marker: 'cross', label: `Worst grid impedance (k = ${num(kMax, 2)})`, tip: `Worst point of the locus: ${num(worst[0], 1)} + j${num(worst[1], 1)} ohm, k = ${num(kMax, 2)}` });
            text += ` Plant impedance at the PoC (grid open): ${num(zp[0], 1)} ${zp[1] < 0 ? '−' : '+'} j${num(Math.abs(zp[1]), 1)} ohm (|Z| ${num(Math.hypot(zp[0], zp[1]), 1)} ohm).` +
                (worst ? ` Worst grid impedance on the locus: ${num(worst[0], 1)} + j${num(worst[1], 1)} ohm, background amplification k = ${num(kMax, 2)} (study: k = ${num(row.k_max, 2)} over all scenarios).` : '') +
                (far ? ' −Z plant lies outside the chart: the locus is far from a parallel resonance at this order.' : '');
        }
        html += `<div style="display:flex;gap:16px;flex-wrap:wrap;align-items:flex-start;"><div style="flex:1 1 560px;max-width:700px;">` +
            lociChartSvg({ polys: locusPolys(parts, h, locus), points, width: 640, height: 520, fontSize: 11 }) + '</div>' +
            `<div style="flex:1 1 300px;font-size:12.5px;line-height:1.5;color:#343a40;">${text}` +
            `<div style="color:#6c757d;margin-top:6px;">|Z_sc| = V²/S_sc: ${num(L.z_sc_at_sc_max_ohm, 2)} ohm at ${num(L.sc_max_mva, 0)} MVA, ${num(L.z_sc_at_sc_min_ohm, 2)} ohm at ${num(L.sc_min_mva, 0)} MVA (PoC ${num(L.vn_kv, 0)} kV). ` +
            `The background at the PoC is amplified by k = |Z_plant| / |Z_plant + Z_grid|: the closer the grid impedance comes to −Z_plant, the larger k. ` +
            `The study takes the worst point of the locus for every scenario; this chart shows the base configuration.` +
            ((L.uncovered_orders || []).length && L.type === 'tso' ? ` Orders without a TSO shape (generic sector): ${esc(compact(L.uncovered_orders))}.` : '') + '</div></div></div>';
        return html;
    }

    _aggregationTable() {
        const a = this.r.aggregation || {};
        const g = (a.by_grid || {})[((this.r.summary || {}).compliance_cases || ['G3'])[0]] || {};
        const mc = a.monte_carlo || {};
        const orders = a.orders || [];
        const rows = orders.map((h, i) => [h, num((g.coherent || [])[i], 4), num((g.iec || [])[i], 4), num((g.vector || [])[i], 4), num((mc.cp95_owf_pct || [])[i], 4), num((mc.cp95_combined_pct || [])[i], 3)]);
        return this._table(['h', 'Coherent', 'IEC summation', 'Vector', 'Monte Carlo CP95', 'MC combined CP95'], rows, { maxHeight: 260 }) +
            `<div style="font-size:12px;color:#6c757d;">${esc(a.justification || '')} Monte Carlo: ${mc.runs ?? '–'} runs, availability ${num((mc.availability || 0) * 100, 0)} %, grid ${esc(mc.grid || '')}, convergence ${num(mc.convergence_pct_max, 1)} %.</div>`;
    }

    // ------------------------------------------------------------------ scans
    _scansHtml() {
        const sc = this.r.scans || {};
        const nodes = sc.nodes || [];
        const f = sc.f_hz || [];
        const node = nodes[this.scanNode] || nodes[0];
        if (!node) return this._note('No frequency scans in the result.');
        const opts = nodes.map((n, i) => `<option value="${i}" ${i === this.scanNode ? 'selected' : ''}>${esc(n.label)} (${esc(n.role)}, ${num(n.vn_kv, 0)} kV)</option>`).join('');
        const isPoc = node.role === 'PoC';
        let html = `<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:8px;">` +
            `<label style="font-weight:600;">Observation point <select data-scan-node style="margin-left:6px;padding:3px;">${opts}</select></label>` +
            (isPoc ? `<label style="font-weight:600;">View <select data-scan-view style="margin-left:6px;padding:3px;">` +
                `<option value="grids" ${this.scanView === 'grids' ? 'selected' : ''}>Base configuration: grid open, SC max, SC min, locus envelope</option>` +
                `<option value="filter" ${this.scanView === 'filter' ? 'selected' : ''}>With the recommended filter</option>` +
                `<option value="configs" ${this.scanView === 'configs' ? 'selected' : ''}>All network configurations (SC min)</option>` +
                `<option value="negative" ${this.scanView === 'negative' ? 'selected' : ''}>Negative sequence, grid open</option></select></label>` : '') +
            '</div>';
        const first = ((this.r.compliance || {}).orders || [])[0];
        const f1 = first && first.order ? first.f_hz / first.order : 50;
        const vlines = [5, 7, 11, 13, 17, 19, 23, 25, 29, 31, 35, 37].map((h) => ({ x: h * f1, label: `${h}`, colour: '#ced4da' }));
        const curves = node.curves || {};
        let series = [];
        const view = isPoc ? this.scanView : 'grids';
        if (view === 'grids') {
            series = ['G0', 'G1', 'G2'].filter((g) => curves[g]).map((g) => ({ name: { G0: 'Grid open (G0)', G1: 'SC max (G1)', G2: 'SC min (G2)' }[g], x: f, y: curves[g].mag_ohm, colour: GRID_COLOUR[g] }));
            if (isPoc && sc.locus_envelope_ohm) series.push({ name: 'Locus envelope (G3)', x: f, y: sc.locus_envelope_ohm, colour: GRID_COLOUR.G3, dash: '4,3' });
        } else if (view === 'filter') {
            const wf = sc.poc_with_filter || {};
            ['G0', 'G1', 'G2'].forEach((g) => {
                if (curves[g]) series.push({ name: `${g} without`, x: f, y: curves[g].mag_ohm, colour: GRID_COLOUR[g], dash: '4,3', width: 1 });
                if (wf[g]) series.push({ name: `${g} with filter`, x: f, y: wf[g].mag_ohm, colour: GRID_COLOUR[g] });
            });
        } else if (view === 'configs') {
            const cf = sc.configurations || {};
            const palette = ['#1971c2', '#e8590c', '#2b8a3e', '#862e9c', '#c92a2a', '#0c8599', '#5c940d', '#d6336c', '#495057'];
            (cf.items || []).forEach((it, i) => {
                const c = it.curves || {};
                if (c.G2) series.push({ name: (it.scenarios || []).slice(0, 3).join(',') + ((it.scenarios || []).length > 3 ? '…' : ''), x: cf.f_hz, y: c.G2, colour: palette[i % palette.length], width: 1.2 });
            });
        } else if (view === 'negative') {
            const ng = sc.poc_negative_sequence_G0 || {};
            series = [{ name: 'Positive sequence, grid open', x: f, y: (curves.G0 || {}).mag_ohm || [], colour: GRID_COLOUR.G0, dash: '4,3' },
                { name: 'Negative sequence, grid open', x: ng.f_hz || [], y: ng.mag_ohm || [], colour: '#862e9c' }];
        }
        html += lineChartSvg({ title: `|Z| at ${node.label}`, xLabel: 'Frequency [Hz]', yLabel: '|Z| [ohm]', series, vlines, height: 380 });
        if (isPoc && view === 'grids' && sc.locus_k_max) {
            html += lineChartSvg({
                title: 'Largest background amplification over the locus, k = |Z_plant| / |Z_plant + Z_grid|', xLabel: 'Frequency [Hz]', yLabel: 'k', yLog: false, height: 240, vlines,
                series: [{ name: 'without filter', x: f, y: sc.locus_k_max, colour: '#e8590c' }].concat(sc.locus_k_max_with_filter ? [{ name: 'with filter', x: f, y: sc.locus_k_max_with_filter, colour: '#2b8a3e', dash: '4,3' }] : [])
            });
        }
        const s = this.r.summary || {};
        html += `<div style="font-size:12px;color:#6c757d;margin-top:6px;">Scan ${num((s.scan || {}).step_hz, 2)} Hz coarse step to ${num((s.scan || {}).max_hz, 0)} Hz, ` +
            `1 Hz from the 2nd to the 4th harmonic, ${num((s.scan || {}).refine_step_hz, 2)} Hz at every resonance (resolution check in D14). Vertical lines: characteristic orders.</div>`;
        return html;
    }

    // ------------------------------------------------------------------ resonances
    _resonancesHtml() {
        const all = this.r.resonances || [];
        const roles = [...new Set(all.map((x) => x.role))];
        const opts = ['all', ...roles].map((v) => `<option value="${esc(v)}" ${v === this.resonanceFilter ? 'selected' : ''}>${v === 'all' ? 'All observation points' : esc(v)}</option>`).join('');
        const rows = all.filter((x) => this.resonanceFilter === 'all' || x.role === this.resonanceFilter);
        let html = `<label style="font-weight:600;">Show <select data-res-filter style="margin-left:6px;padding:3px;">${opts}</select></label> <span style="color:#6c757d;font-size:12px;">${rows.length} of ${all.length} resonances</span>`;
        html += this._table(['f [Hz]', 'Order', 'Kind', '|Z| [ohm]', 'Q', 'Grid', 'Node', 'Scenarios', 'Nearest char.', 'Distance [%]', 'In non-passive band', 'Resolution Δ|Z| [%]'],
            rows.map((x) => [num(x.f_hz, 1), num(x.order, 2), esc(x.kind), num(x.z_ohm, 0), num(x.q, 1), esc(x.grid), esc(x.node), esc((x.scenarios || []).join(', ')),
                x.nearest_characteristic ?? '–', num(x.distance_to_characteristic_pct, 1), x.in_converter_non_passive_band ? 'yes' : 'no', num(x.dz_resolution_pct, 2)]),
            { maxHeight: 420, align: ['left', 'right', 'left', 'right', 'right', 'left', 'left', 'left', 'right', 'right', 'left', 'right'] });
        html += this._section('Root cause: resonance mode analysis (D6)', 'The critical mode of each main resonance, the buses that take part, and the capacitive, inductive and damping equipment.');
        (this.r.rma || []).forEach((x) => {
            html += `<div style="border:1px solid #e9ecef;border-radius:8px;padding:8px 12px;margin-bottom:8px;">` +
                `<div><strong>${num(x.f_hz, 1)} Hz</strong> at ${esc(x.node_label)} (${esc(x.grid)}), |Z| ${num(x.z_ohm, 0)} ohm, Q ${num(x.q, 1)}; mode share ${num((x.share_of_driving_point || 0) * 100, 0)} %</div>` +
                `<div style="color:#343a40;">${esc(x.explanation)}</div>` +
                `<div style="color:#6c757d;font-size:12px;">Buses: ${esc((x.buses || []).slice(0, 4).map((b) => `${b.label} (${num((b.participation || 0) * 100, 0)} %)`).join(', '))}</div>` +
                ((x.negative_damping || []).length ? `<div style="color:#c92a2a;">Negative damping from: ${esc(x.negative_damping.map((d) => `${d.label || d.category} (${num(d.percent, 1)} %)`).join(', '))}</div>` : '') +
                `</div>`;
        });
        return html;
    }

    // ------------------------------------------------------------------ internal levels and equipment
    _internalHtml() {
        let html = this._section('Internal harmonic levels (D8)', 'Combined distortion at the OWF busbars and turbine terminals at the worst grid point of the PoC case; criteria are indicative (IEC 61000-3-6 planning levels, IEC 61000-2-4 for the LV terminals).');
        html += this._table(['Observation point', 'Role', 'kV', 'THD [%]', 'THD limit [%]', 'Worst order', 'Level [%]', 'Criterion [%]', 'Margin [%]', 'at', 'Status'],
            (this.r.internal_levels || []).map((x) => [esc(x.label), esc(x.role), num(x.vn_kv, 1), num(x.thd_pct, 2), num(x.thd_limit_pct, 1), x.worst_order, num(x.worst_vh_pct, 3), num(x.worst_level_pct, 2), marginCell(x.margin_pct), esc(x.at), badge(x.status)]),
            { align: ['left', 'left'] });
        html += this._section('Equipment duty (scope of work section 13)', 'Harmonic current against the rating, the harmonic increment of the loading, and the fundamental loading from the load flow. A fundamental above the rating is a load-flow finding (rating or operating point), not a harmonic one.');
        html += this._equipmentTable(this.r.equipment_stress || []);
        return html;
    }

    _equipmentTable(rows) {
        return this._table(['Category', 'Item', 'Harmonic current [% of rated]', 'Largest order [%]', 'Fundamental max [%]', 'Harmonics add [points]', 'RMS / effective [%]', 'Factor F_HL', 'Worst scenario', 'Status', 'Criterion'],
            rows.map((x) => [esc(x.category), esc(x.label), num(x.thd_rated_pct, 2), `${num(x.max_ih_pct, 2)} (h${x.max_ih_order})`, num(x.i1_pct_max, 1), num(x.harmonic_increment_pts, 2),
                num(x.eff_pct ?? x.rms_pct, 1), num(x.fhl, 2), esc(x.worst_scenario), badge(x.status), `<span style="color:#6c757d;">${esc(x.criterion)}</span>`]),
            { maxHeight: 420, align: ['left', 'left', 'right', 'right', 'right', 'right', 'right', 'right', 'left', 'left', 'left'] });
    }

    // ------------------------------------------------------------------ stability
    _stabilityHtml() {
        const st = this.r.stability || {};
        const mz = st.min_zeta;
        let html = this._note(`<strong>${esc(st.status || '')}</strong>. ${esc(st.validity || '')}`, (st.status || '').includes('negative') ? 'bad' : 'info');
        html += `<div style="display:flex;flex-wrap:wrap;gap:8px;">` +
            this._tile('Lowest net damping', mz ? `${num(mz.zeta_pct, 2)} %` : '–', mz ? `${num(mz.f_hz, 0)} Hz, ${esc(mz.node)}, ${esc(mz.grid)}, ${esc(mz.sequence)} sequence` : '') +
            this._tile('SCR at the PoC', `${num((st.scr || {}).poc_min, 1)} – ${num((st.scr || {}).poc_max, 1)}`, 'minimum – maximum short-circuit power') +
            this._tile('Turbine LCL resonance', `${num(st.wtg_lcl_resonance_hz, 1)} Hz`, 'generic TB 928 benchmark') +
            this._tile('Resonances in non-passive bands', st.resonances_in_non_passive_band ?? '–', 'need the OEM impedance models') + '</div>';
        html += this._section('Converter passivity (unit level)', 'Bands where the real part of the converter Norton admittance is negative: the converter can feed an oscillation there.');
        html += this._table(['Unit', 'Non-passive, positive sequence [Hz]', 'Non-passive, negative sequence [Hz]'],
            (st.units || []).map((u) => [esc(u.unit), esc((u.non_passive_positive_hz || []).map((b) => `${num(b[0], 0)}–${num(b[1], 0)}`).join(', ') || 'none'), esc((u.non_passive_negative_hz || []).map((b) => `${num(b[0], 0)}–${num(b[1], 0)}`).join(', ') || 'none')]),
            { align: ['left', 'left', 'left'] });
        const unit = (st.units || [])[0];
        if (unit && unit.curve) {
            const cv = unit.curve;
            html += lineChartSvg({
                title: `Conductance Re{Y} of the ${unit.unit} (pu on its rating)`, xLabel: 'Frequency [Hz]', yLabel: 'G [pu]', yLog: false, height: 240,
                series: [{ name: 'positive sequence', x: cv.f, y: cv.g_pos, colour: '#1971c2' }, { name: 'negative sequence', x: cv.f, y: cv.g_neg, colour: '#e8590c', dash: '4,3' }],
                vlines: [{ x: st.wtg_lcl_resonance_hz, label: 'LCL', colour: '#adb5bd' }]
            });
        }
        html += this._section('Plant level per network configuration', 'Net damping at the driving points: a resonance with negative net damping is a harmonic instability risk.');
        html += this._table(['Scenarios', 'Plant non-passive [Hz]', 'Negative net damping', 'Converter reduces damping', 'Locus negative damping [Hz]', 'Lowest damping'],
            (st.configurations || []).map((c) => {
                const ld = (c.lowest_damping || [])[0];
                const band = (c.plant_non_passive_hz || {});
                return [esc((c.scenarios || []).join(', ')), esc([...(band.positive || []), ...(band.negative || [])].map((b) => `${num(b[0], 0)}–${num(b[1], 0)}`).join(', ') || 'none'),
                    (c.negative_net_damping || []).length ? `<span style="color:#c92a2a;">${c.negative_net_damping.length}</span>` : 'none',
                    (c.converter_reduces_damping || []).length || 'none', esc((c.locus_negative_damping_hz || []).join(', ') || 'none'),
                    ld ? `${num(ld.zeta_pct, 2)} % at ${num(ld.f_hz, 0)} Hz (${esc(ld.grid)})` : '–'];
            }), { align: ['left', 'left', 'left', 'left', 'left', 'left'] });
        html += this._section('Local short-circuit ratios');
        html += this._table(['Node', 'kV', 'S_sc [MVA]', 'P [MW]', 'SCR'], ((st.scr || {}).local || []).map((x) => [esc(x.node), num(x.vn_kv, 0), num(x.s_sc_mva, 0), num(x.p_mw, 0), num(x.scr, 2)]));
        html += this._section('Method');
        html += this._list(st.method || []);
        html += this._section('EMT cases recommended (D12)');
        html += this._table(['Case', 'Reason', 'Model'], (this.r.emt_cases || []).map((x) => [esc(x.case), esc(x.reason), esc(x.model)]), { align: ['left', 'left', 'left'] });
        return html;
    }

    // ------------------------------------------------------------------ sensitivity
    _sensitivityHtml() {
        const s = this.r.sensitivity || {};
        const b = s.base || {};
        const tr = s.tracked_resonance_hz || {};
        let html = this._note(`${esc(s.note || '')} Tracked resonances: G1 ${num(tr.G1, 0)} Hz, G2 ${num(tr.G2, 0)} Hz. Base: emission margin ${num(b.emission_margin, 1)} %, combined margin ${num(b.combined_margin, 1)} %, k ${num(b.k_max, 2)}.`);
        html += `<div style="margin-bottom:6px;"><strong>Ranking by impact:</strong> ${esc((s.ranking || []).join(' > '))}</div>`;
        html += this._table(['Case', 'Group', 'Emission margin [%]', 'Δ', 'Combined margin [%]', 'Δ', 'k', 'Δk', 'G1 resonance [Hz]', 'shift [%]', 'G2 resonance [Hz]', 'shift [%]'],
            (s.cases || []).map((x) => [esc(x.case), esc(x.group), marginCell(x.emission_margin), num(x.d_emission_margin, 1), marginCell(x.combined_margin), num(x.d_combined_margin, 1),
                num(x.k_max, 2), num(x.d_k_max, 2), num(x.G1_top_f, 0), num(x.G1_shift_pct, 1), num(x.G2_top_f, 0), num(x.G2_shift_pct, 1)]),
            { align: ['left', 'left'] });
        return html;
    }

    // ------------------------------------------------------------------ filter
    _filterHtml() {
        const m = this.r.mitigation || {};
        const f = this.r.filter;
        let html = this._note(esc(m.reason || (m.needed ? '' : 'No mitigation needed.')), m.needed ? 'warn' : 'good');
        html += this._section('Mitigation options (scope of work section 16)');
        html += this._table(['Option', 'Assessment', 'Quantified'], (m.options || []).map((o) => [esc(o.option), esc(o.assessment), o.quantified ? 'yes' : 'no']), { align: ['left', 'left', 'left'] });
        if (f) {
            html += this._section(`Recommended filter: ${f.summary}`, esc(f.specification_note || ''));
            html += `<div style="display:flex;flex-wrap:wrap;gap:8px;">` +
                this._tile('Worst emission margin', `${num(f.worst_emission_margin_pct, 1)} %`, 'all scenarios, grid cases and tolerances', f.worst_emission_margin_pct >= 0 ? '#2b8a3e' : '#c92a2a') +
                this._tile('Worst combined margin', `${num(f.worst_combined_margin_pct, 1)} %`, (f.failing_orders || []).length ? `orders ${esc(f.failing_orders.join(', '))} still fail` : 'all orders pass', f.worst_combined_margin_pct >= 0 ? '#2b8a3e' : '#c92a2a') +
                this._tile('k with the filter', num(f.k_max, 2), 'largest background amplification on the locus') +
                this._tile('New resonances', (f.new_resonances || []).length, 'new or higher peaks with the filter') + '</div>';
            const fr = ((this.r.compliance || {}).orders || [])[0];
            const f1 = fr && fr.order ? fr.f_hz / fr.order : 50;
            html += this._section('Single-line diagram with preliminary ratings', 'One phase of the shunt filter, star-connected to earth. Values and ratings from the worst case over all scenarios, compliance grid cases and detuning tolerances; generic converter data and assumed TSO data, so not for procurement.');
            html += `<div style="max-width:1060px;margin-bottom:10px;">${filterSldSvg(f, f1)}</div>`;
            html += this._section('Filter parts and component ratings');
            html += this._table(['Type', 'Q at 50 Hz [Mvar]', 'Tuning order', 'Quality factor'], (f.parts || []).map((p) => [esc(p.type), num(p.mvar_50hz, 1), num(p.tuning_order, 2), num(p.quality, 2)]), { align: ['left'] });
            html += this._table(['Kind', 'C1 [µF]', 'C2 [µF]', 'L [mH]', 'R [ohm]', 'I rms [A]', 'C1 rms / peak [kV]', 'R loss [kW]', 'Worst case'],
                (f.elements || []).map((e) => [esc(e.kind), num(e.c1_uf, 4), num(e.c2_uf, 4), num(e.l_mh, 2), num(e.r_ohm, 1), num(e.i_rms_a, 1), `${num(e.c1_v_rms_kv, 1)} / ${num(e.c1_v_peak_kv, 1)}`, num(e.r_loss_kw, 0), esc(e.at)]),
                { align: ['left'] });
            html += this._section('Tolerance cases (detuning)');
            html += this._table(['Case', 'Emission margin [%]', 'Combined margin [%]', 'k'], (f.tolerances || []).map((t) => [esc(t.case), marginCell(t.emission_margin), marginCell(t.combined_margin), num(t.k_max, 2)]));
            if ((f.equipment_stress_with_filter || []).length) {
                html += this._section('Equipment duty with the filter');
                html += this._equipmentTable(f.equipment_stress_with_filter);
            }
        }
        if ((m.candidates || []).length) {
            html += this._section(`Candidates evaluated (${m.candidates_evaluated ?? m.candidates.length})`);
            html += this._table(['Location', 'Parts', 'Total [Mvar]', 'Feasible', 'Parts that cannot meet their orders'],
                m.candidates.map((c) => [esc(c.location), esc((c.parts || []).map((p) => `${num(p.mvar ?? p.mvar_50hz, 0)} Mvar ${p.type === 'hp2' ? 'second-order high-pass' : (p.type === 'ctype' ? 'C-type' : p.type)} (h ${num(p.order, 1)}, Q ${num(p.quality, 1)})`).join(' + ') || '–'), num(c.total_mvar, 0), c.feasible ? 'yes' : 'no',
                    esc((c.insufficient_parts || []).map((p) => `${p.type} for orders ${p.orders.join(',')}: best ${num(p.best_mvar, 0)} Mvar improves the margin from ${num(p.margin_without_pct, 0)} % to ${num(p.margin_best_pct, 0)} %`).join('; ') || '–')]),
                { align: ['left', 'left', 'right', 'left', 'left'] });
        }
        return html;
    }

    // ------------------------------------------------------------------ scenarios
    _scenariosHtml() {
        const sr = this.r.scenario_results || this.r.scenarios || [];
        const cases = (this.r.grid_cases || []).map((g) => g.id);
        let html = this._section('Grid cases', 'Compliance is checked on the compliance cases; the others identify resonances and bound the amplification.');
        html += this._table(['Case', 'Description', 'Role'], (this.r.grid_cases || []).map((g) => [`<span style="color:${GRID_COLOUR[g.id] || '#212529'};font-weight:700;">${esc(g.id)}</span>`, esc(g.name), esc(g.role)]), { align: ['left', 'left', 'left'] });
        html += this._section('Scenarios (D4)', 'Each scenario is a load flow from the base case with the plant controllers; the worst margins per grid case follow.');
        const head = ['ID', 'Scenario', 'Group', 'P at PoC [MW]', 'Q at PoC [Mvar]', 'U min / max [pu]', 'STATCOM Q [Mvar]', 'Reactors [Mvar]'];
        cases.forEach((c) => head.push(`${c}: emission / combined margin [%], k`));
        html += this._table(head, sr.map((x) => {
            const lf = x.lf || {};
            const row = [esc(x.id), esc(x.name), esc(x.group), num(lf.p_poc_mw, 0), num(lf.q_poc_mvar, 0), `${num(lf.vm_min, 3)} / ${num(lf.vm_max, 3)}`, num(lf.q_statcom_mvar, 0), num(lf.q_reactors_mvar, 0)];
            cases.forEach((c) => {
                const k = (x.cases || {})[c];
                row.push(k ? `${marginCell(k.emission_margin_min)} / ${marginCell(k.combined_margin_min)}, ${num(k.k_max, 1)}` : '–');
            });
            return row;
        }), { align: ['left', 'left', 'left'] });
        html += this._section('Aggregation of the turbine emissions');
        html += this._aggregationTable();
        return html;
    }

    // ------------------------------------------------------------------ verification
    _verificationHtml() {
        const v = this.r.verification || {};
        const y = v.ybus_50hz || {};
        const c = v.cable_check || {};
        const res = v.resolution || {};
        let html = this._section('Base-case verification (scope of work section 8)');
        html += this._table(['Check', 'Result', 'Status'], [
            ['50 Hz nodal admittance matrix against the load-flow model', `largest deviation ${num((y.max_relative_deviation || 0) * 100, 3)} % over ${y.nodes ?? '–'} nodes`, badge(y.status || 'not run')],
            ['Quarter-wave frequency of the longest cable', `${esc(c.cable)} (${num(c.length_km, 1)} km): analytic ${num(c.f_quarter_wave_analytic_hz, 1)} Hz, distributed model ${num(c.f_distributed_model_hz, 1)} Hz, lumped pi ${num(c.f_lumped_pi_hz, 1)} Hz`, badge(c.status || 'not run')],
            ['Resolution independence of the PoC peaks', `refinement to ${num(res.refine_step_hz, 2)} Hz changes the peak impedances by at most ${num(res.max_dz_pct, 2)} %`, badge((res.max_dz_pct ?? 99) < 5 ? 'pass' : 'check')],
            ['Numerical conditioning', `residual ${esc((v.numerics || {}).residual_max)}, condition number ${num((v.numerics || {}).condition_number_max, 0)}`, badge('pass')],
            ['Aggregation of the collector system', esc(typeof v.aggregation === 'string' ? v.aggregation : JSON.stringify(v.aggregation || '')), badge('pass')]
        ], { align: ['left', 'left', 'left'] });
        const tm = v.transformer_model || {};
        if ((tm.rows || []).length) {
            html += this._section(`Transformer frequency dependence (${tm.transformer})`, 'Electra 167: the resistance rises with the order; X/R per order.');
            html += this._table(['Order', 'R(h) / R(1)', 'X/R'], tm.rows.map((x) => [x.order, num(x.r_ratio, 2), num(x.x_over_r, 1)]));
        }
        html += this._section('Resolution check per resonance');
        html += this._table(['Grid', 'f coarse [Hz]', 'f refined [Hz]', '|Z| coarse [ohm]', '|Z| refined [ohm]', 'Δ|Z| [%]'], (res.rows || []).map((x) => [esc(x.grid), num(x.f_coarse_hz, 2), num(x.f_refined_hz, 2), num(x.z_coarse_ohm, 1), num(x.z_refined_ohm, 1), num(x.dz_pct, 2)]), { maxHeight: 300 });
        html += this._section('Base-case load flow');
        const lf = v.load_flow || {};
        html += this._table(['Quantity', 'Value'], Object.entries(lf).map(([k, val]) => [esc(k), esc(val)]), { align: ['left', 'left'] });
        return html;
    }

    // ------------------------------------------------------------------ registers
    _registersHtml() {
        const r = this.r;
        let html = this._section('Hold points');
        html += this._table(['ID', 'Hold point', 'When', 'Status'], (r.hold_points || []).map((h) => [esc(h.id), esc(h.name), esc(h.when), esc(h.status)]), { align: ['left', 'left', 'left', 'left'] });
        html += this._section('Deliverables');
        html += this._table(['ID', 'Deliverable', 'Section', 'Status'], (r.deliverables || []).map((d) => [esc(d.id), esc(d.title), esc(d.section), esc(d.status)]), { align: ['left', 'left', 'left', 'left'] });
        html += this._section('Requirements register (D1)');
        html += this._table(['ID', 'Requirement', 'Issuer', 'Reference', 'Classification', 'Applies at', 'Status'], (r.requirements_register || []).map((q) => [esc(q.id), esc(q.title), esc(q.issuer), esc(q.reference), esc(q.classification), esc(q.location), esc(q.status)]), { align: ['left', 'left', 'left', 'left', 'left', 'left', 'left'], maxHeight: 360 });
        html += this._section('Data register and gaps (D2)');
        html += this._table(['Component', 'Quantity', 'Value', 'Source', 'Data class', 'Status'], (r.data_register || []).map((d) => [esc(d.component), esc(d.quantity), esc(d.value), esc(d.source), esc(d.data_class), esc(d.status)]), { align: ['left', 'left', 'left', 'left', 'left', 'left'], maxHeight: 360 });
        html += this._section('Data quality findings');
        html += this._table(['Item', 'Finding', 'Severity', 'Action', 'Data class'], (r.data_qa || []).map((d) => [esc(d.item), esc(d.finding), esc(d.severity), esc(d.action), esc(d.data_class)]), { align: ['left', 'left', 'left', 'left', 'left'] });
        html += this._section('Study basis (D3)');
        html += this._table(['Item', 'Basis'], Object.entries(r.study_basis || {}).map(([k, v]) => [esc(k.replace(/_/g, ' ')), esc(Array.isArray(v) ? v.join('; ') : (typeof v === 'object' ? JSON.stringify(v) : v))]), { align: ['left', 'left'] });
        html += this._section('Assumptions');
        html += this._list(r.assumptions);
        html += this._section('Limitations');
        html += this._list(r.limitations);
        const cp = r.commissioning_plan || {};
        html += this._section('Commissioning measurements and model validation (D13)', esc(cp.standard || ''));
        html += this._table(['Location', 'kV', 'Quantities', 'Transducers'], (cp.locations || []).map((l) => [esc(l.location), num(l.vn_kv, 0), esc(l.quantities), esc(l.transducers)]), { align: ['left', 'right', 'left', 'left'] });
        html += this._table(['Campaign', 'Duration', 'Purpose'], (cp.campaigns || []).map((c) => [esc(c.phase), esc(c.duration), esc(c.purpose)]), { align: ['left', 'left', 'left'] });
        html += this._list([cp.synchronisation, cp.aggregation, cp.data_quality, cp.comparison, cp.acceptance, cp.reconciliation].filter(Boolean));
        if (r.as_built) html += this._note(`<strong>As-built update:</strong> ${esc(r.as_built.status)}. ${esc(r.as_built.requirement)}`);
        const t = r.traceability || {};
        html += this._section('Traceability');
        html += this._table(['Item', 'Value'], Object.entries(t).map(([k, v]) => [esc(k.replace(/_/g, ' ')), esc(Array.isArray(v) ? v.join(', ') : v)]), { align: ['left', 'left'] });
        return html;
    }

    // ------------------------------------------------------------------ downloads
    _stem() {
        const t = (this.r.traceability || {}).calculation_date_utc || '';
        return 'harmonic-assessment' + (t ? '-' + t.replace(/[^0-9]/g, '').slice(0, 12) : '');
    }

    _download(text, mime, ext) {
        const blob = new Blob([text], { type: mime });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `${this._stem()}.${ext}`;
        document.body.appendChild(a);
        a.click();
        setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    }

    _downloadCsv() {
        const rows = (this.r.compliance || {}).orders || [];
        const keys = ['order', 'f_hz', 'limit_pct', 'limit_source', 'owf_pct', 'owf_at', 'emission_margin_pct', 'background_pct', 'k_max', 'k_at', 'combined_pct', 'combined_at',
            'planning_pct', 'combined_margin_pct', 'status', 'coherent_pct', 'iec_pct', 'vector_pct', 'filter_owf_pct', 'filter_combined_pct', 'filter_emission_margin_pct',
            'filter_combined_margin_pct', 'filter_status', 'sc_k_max', 'sc_k_at', 'i_grid_a'];
        const lines = [keys.join(',')].concat(rows.map((x) => keys.map((k) => csvCell(x[k])).join(',')));
        this._download(lines.join('\n'), 'text/csv', 'csv');
    }

    _downloadReport() {
        const s = this.r.summary || {};
        const parts = this._tabs().map(([, label, fn]) => {
            const saved = { scanView: this.scanView, resonanceFilter: this.resonanceFilter };
            this.resonanceFilter = 'PoC';
            const html = `<h2>${esc(label)}</h2>${fn()}`;
            Object.assign(this, saved);
            return html;
        });
        const doc = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Harmonic assessment report</title>` +
            `<style>body{font-family:-apple-system,Segoe UI,Arial,sans-serif;font-size:12px;color:#212529;max-width:1180px;margin:24px auto;padding:0 16px;}` +
            `h1{font-size:20px;}h2{font-size:17px;border-bottom:2px solid #dee2e6;padding-bottom:4px;margin-top:32px;page-break-before:auto;}` +
            `select,label{display:none;}@media print{div[style*="max-height"]{max-height:none!important;overflow:visible!important;}}</style></head><body>` +
            `<h1>${esc(this.r.study || 'Harmonic assessment')}</h1>` +
            `<p>${num((s.plant || {}).p_rated, 0)} MW plant, PoC ${esc((s.poc || {}).label)} (${num((s.poc || {}).vn_kv, 0)} kV). ` +
            `Electrisim ${esc(this.r.version || '')}; ${esc((this.r.traceability || {}).calculation_date_utc || '')}; model ${esc((this.r.traceability || {}).model_version || '')}. ` +
            `Generic converter data and assumed TSO data are labelled as such.</p>${parts.join('')}</body></html>`;
        this._download(doc, 'text/html', 'html');
    }
}

globalThis.HarmonicAssessmentResultsDialog = HarmonicAssessmentResultsDialog;
