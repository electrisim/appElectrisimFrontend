// WeakGridConnectionResultsDialog.js - grid strength, short-circuit ratios and the study plan of CIGRE TB 671
import { attachBackdropCloseHandler, parkOverlayForCanvas } from '../utils/dialogStyles.js?v=32279381c1';

const CATEGORY = {
    strong: { text: 'Strong', colour: '#198754', tint: '#e8f5ee' },
    weak: { text: 'Weak', colour: '#b45309', tint: '#fff4e0' },
    very_weak: { text: 'Very weak', colour: '#c92a2a', tint: '#fdecec' }
};
const BRANCH_OF = { strong: 'generic', weak: 'rms', very_weak: 'emt' };
const PRIORITY = {
    required: { text: 'Required', colour: '#c92a2a' },
    recommended: { text: 'Recommended', colour: '#b45309' },
    optional: { text: 'Optional', colour: '#6c757d' },
    info: { text: 'Note', colour: '#0b7285' }
};
const GREY = '#adb5bd';
/** Lower-case the first letter only, so names, units and 'N-1' keep their case inside a sentence. */
const lcFirst = (t) => { const x = String(t || ''); return x ? x.charAt(0).toLowerCase() + x.slice(1) : x; };

const SS_STATUS = {
    ok: { text: 'Stable', colour: '#198754' },
    low_damping: { text: 'Low damping', colour: '#b45309' },
    unstable: { text: 'Unstable', colour: '#c92a2a' },
    no_operating_point: { text: 'No operating point', colour: '#c92a2a' }
};
const SS_COLOUR = { none: '#495057', gfl: '#e8590c', gfm: '#0b5ed7' };

function num(v, digits = 1) {
    if (v == null || !Number.isFinite(Number(v))) return '—';
    return Number(v).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function niceStep(span, target) {
    const raw = (span || 1) / Math.max(1, target);
    const pow = Math.pow(10, Math.floor(Math.log10(raw)));
    const f = raw / pow;
    return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * pow;
}

/** Category of one index against its two limits (weak, very weak). */
function categoryOf(value, weak, veryWeak) {
    if (value == null || !Number.isFinite(Number(value))) return null;
    if (value < veryWeak) return 'very_weak';
    if (value < weak) return 'weak';
    return 'strong';
}

function indexCell(value, cat, digits = 2) {
    const c = CATEGORY[cat];
    if (!c) return `<td style="text-align:right;">${num(value, digits)}</td>`;
    return `<td style="text-align:right;color:${c.colour};font-weight:600;">${num(value, digits)}</td>`;
}

function badge(text, colour) {
    return `<span style="display:inline-block;padding:2px 8px;border-radius:10px;background:${colour};color:#fff;font-size:11px;font-weight:600;white-space:nowrap;">${esc(text)}</span>`;
}

/** P-V curves (TB 671 6.4): voltage at the plant against its active power, one curve per reactive power. */
export function drawPvChart(ctx, W, H, block, title, u = 1) {
    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);
    const curves = (block?.pv_curves || []).filter((c) => (c.p_pu || []).length > 1);
    if (!curves.length) { ctx.restore(); return; }
    const font = (px, weight = 400) => `${weight} ${Math.round(px * u)}px -apple-system, "Segoe UI", Arial, sans-serif`;
    const left = 62 * u;
    const right = W - 160 * u;
    const top = 34 * u;
    const bottom = H - 46 * u;
    const pMax = Math.max(1.2, ...curves.map((c) => Number(c.p_max_pu) || 0));
    const xMax = pMax * 1.05;
    const yMin = 0;
    const vTop = Math.max(0, ...curves.flatMap((c) => (c.v_upper || []).filter(Number.isFinite)));
    const yMax = Math.min(1.6, Math.max(1.2, Math.ceil(vTop * 10 + 0.5) / 10));
    const X = (p) => left + (p / xMax) * (right - left);
    const Y = (v) => bottom - ((v - yMin) / (yMax - yMin)) * (bottom - top);
    // points above the axis are left out, not drawn along the frame
    const trace = (ps, vs) => {
        ctx.beginPath();
        let pen = false;
        ps.forEach((p, i) => {
            const v = vs[i];
            if (!Number.isFinite(v) || v > yMax || v < yMin) { pen = false; return; }
            if (pen) ctx.lineTo(X(p), Y(v)); else ctx.moveTo(X(p), Y(v));
            pen = true;
        });
        ctx.stroke();
    };

    ctx.fillStyle = '#212529';
    ctx.font = font(13, 600);
    ctx.textAlign = 'left';
    ctx.fillText(title, left, 20 * u);

    // normal voltage band
    ctx.fillStyle = 'rgba(25,135,84,0.07)';
    ctx.fillRect(left, Y(1.1), right - left, Y(0.9) - Y(1.1));

    // grid
    ctx.strokeStyle = '#e9ecef';
    ctx.lineWidth = 1 * u;
    ctx.font = font(11);
    ctx.fillStyle = '#6c757d';
    const xs = niceStep(xMax, 8);
    ctx.textAlign = 'center';
    for (let p = 0; p <= xMax + 1e-9; p += xs) {
        ctx.beginPath(); ctx.moveTo(X(p), top); ctx.lineTo(X(p), bottom); ctx.stroke();
        ctx.fillText(num(p, xs < 1 ? 1 : 0), X(p), bottom + 16 * u);
    }
    ctx.textAlign = 'right';
    for (let v = 0; v <= yMax + 1e-9; v += 0.1) {
        ctx.beginPath(); ctx.moveTo(left, Y(v)); ctx.lineTo(right, Y(v)); ctx.stroke();
        ctx.fillText(num(v, 1), left - 6 * u, Y(v) + 4 * u);
    }
    ctx.strokeStyle = '#adb5bd';
    ctx.strokeRect(left, top, right - left, bottom - top);
    ctx.fillStyle = '#495057';
    ctx.textAlign = 'center';
    ctx.fillText('Active power P [p.u. of the plant rating]', (left + right) / 2, H - 12 * u);
    ctx.save();
    ctx.translate(16 * u, (top + bottom) / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText('Voltage [p.u.]', 0, 0);
    ctx.restore();

    // rated output
    if (1 <= xMax) {
        ctx.strokeStyle = '#495057';
        ctx.setLineDash([4 * u, 4 * u]);
        ctx.beginPath(); ctx.moveTo(X(1), top); ctx.lineTo(X(1), bottom); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#495057';
        ctx.textAlign = 'left';
        ctx.fillText('rated', X(1) + 4 * u, top + 12 * u);
    }

    // curves: absorbing Q in orange, injecting in blue
    const colourOf = (q) => {
        if (Math.abs(q) < 1e-9) return '#12263a';
        const k = Math.min(1, Math.abs(q) / 0.3);
        return q < 0 ? `rgb(${Math.round(232 - 60 * (1 - k))},${Math.round(89 + 80 * (1 - k))},${Math.round(12 + 120 * (1 - k))})`
            : `rgb(${Math.round(31 + 110 * (1 - k))},${Math.round(119 + 70 * (1 - k))},${Math.round(180 + 40 * (1 - k))})`;
    };
    const legend = [];
    curves.forEach((c) => {
        const col = colourOf(Number(c.q_pu));
        ctx.strokeStyle = col;
        ctx.lineWidth = (Math.abs(c.q_pu) < 1e-9 ? 2.4 : 1.6) * u;
        trace(c.p_pu, c.v_upper);
        ctx.setLineDash([3 * u, 3 * u]);
        ctx.lineWidth = 1 * u;
        trace(c.p_pu, c.v_lower);
        ctx.setLineDash([]);
        legend.push({ col, text: `Q ${c.q_pu > 0 ? '+' : ''}${num(c.q_pu, 1)} p.u.`, pmax: c.p_max_pu });
    });
    ctx.font = font(11);
    ctx.textAlign = 'left';
    legend.forEach((l, i) => {
        const y = top + 8 * u + i * 18 * u;
        ctx.strokeStyle = l.col;
        ctx.lineWidth = 3 * u;
        ctx.beginPath(); ctx.moveTo(right + 12 * u, y); ctx.lineTo(right + 30 * u, y); ctx.stroke();
        ctx.fillStyle = '#212529';
        ctx.fillText(`${l.text}  Pmax ${num(l.pmax, 2)}`, right + 36 * u, y + 4 * u);
    });
    ctx.fillStyle = '#6c757d';
    ctx.font = font(10);
    const ly = top + 8 * u + legend.length * 18 * u + 8 * u;
    ctx.fillText('Q: + injecting, − absorbing', right + 12 * u, ly);
    ctx.fillText('dashed: unstable branch', right + 12 * u, ly + 14 * u);
    ctx.fillText('band: 0.9 to 1.1 p.u.', right + 12 * u, ly + 28 * u);
    ctx.restore();
}

export class WeakGridConnectionResultsDialog {
    constructor(results, editorUi) {
        this.results = results || {};
        this.ui = editorUi || window.App?.main?.editor?.editorUi;
        this.graph = this.ui?.editor?.graph;
        this._pvLevel = 'wtg';
    }

    show() {
        const r = this.results;
        const overlay = document.createElement('div');
        overlay.className = 'weak-grid-connection-results-overlay';
        overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.55);z-index:10000;display:flex;align-items:center;justify-content:center;padding:16px;';
        this._overlay = overlay;
        const box = document.createElement('div');
        box.style.cssText = "background:#fff;border-radius:10px;box-shadow:0 8px 32px rgba(0,0,0,0.28);max-width:1180px;width:100%;max-height:94vh;display:flex;flex-direction:column;overflow:hidden;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;color:#212529;";

        const header = document.createElement('div');
        header.style.cssText = 'padding:16px 24px;border-bottom:1px solid #e9ecef;display:flex;align-items:center;justify-content:space-between;flex-shrink:0;';
        const h = document.createElement('h2');
        h.textContent = 'Weak Grid Connection (CIGRE TB 671)';
        h.style.cssText = 'margin:0;font-size:18px;font-weight:700;';
        const close = document.createElement('button');
        close.textContent = '×';
        close.title = 'Close';
        close.style.cssText = 'border:none;background:transparent;font-size:24px;line-height:1;cursor:pointer;color:#6c757d;padding:0 4px;';
        const closeAll = () => {
            if (this._resizeHandler) window.removeEventListener('resize', this._resizeHandler);
            this._parkHandle?.dismiss?.();
            overlay.remove();
        };
        this._closeAll = closeAll;
        close.onclick = closeAll;
        header.appendChild(h);
        header.appendChild(close);
        box.appendChild(header);

        const body = document.createElement('div');
        body.style.cssText = 'flex:1;overflow-y:auto;padding:18px 24px;font-size:13px;';
        box.appendChild(body);

        body.appendChild(this._html(this._verdictHtml()));
        body.appendChild(this._html(this._flowchartSvg()));
        body.appendChild(this._html(this._tilesHtml()));
        (r.warnings || []).forEach((w) => {
            body.appendChild(this._html(`<div style="padding:8px 12px;margin-bottom:10px;border-radius:8px;background:#fff3cd;border:1px solid #ffecb5;color:#664d03;font-size:12px;line-height:1.5;">${esc(w)}</div>`));
        });
        body.appendChild(this._studyPlan());
        body.appendChild(this._html(this._casesHtml()));
        body.appendChild(this._html(this._mvHtml()));
        if (r.nerc) body.appendChild(this._html(this._nercHtml()));
        if (r.wecc) body.appendChild(this._html(this._weccHtml()));
        body.appendChild(this._turbines());
        body.appendChild(this._sensitivity());
        if (r.small_signal) body.appendChild(this._html(this._smallSignalHtml()));
        body.appendChild(this._html(this._allocationHtml()));
        if (r.rocof) body.appendChild(this._html(this._rocofHtml()));
        if (r.synchronous_condenser) body.appendChild(this._html(this._condenserHtml()));
        body.appendChild(this._html(`<div style="font-size:12px;color:#6c757d;line-height:1.55;margin-top:10px;">${(r.notes || []).map((n) => `<div>• ${esc(n)}</div>`).join('')}</div>`));

        const footer = document.createElement('div');
        footer.style.cssText = 'padding:12px 24px;border-top:1px solid #e9ecef;display:flex;justify-content:flex-end;gap:8px;flex-shrink:0;background:#fafbfc;';
        const csvBtn = this._button('Download CSV', '#6c757d');
        csvBtn.onclick = () => this._downloadCsv();
        const closeBtn = this._button('Close', '#007bff');
        closeBtn.onclick = closeAll;
        footer.appendChild(csvBtn);
        footer.appendChild(closeBtn);
        box.appendChild(footer);

        overlay.appendChild(box);
        attachBackdropCloseHandler(overlay, box, closeAll);
        document.body.appendChild(overlay);

        this._resizeHandler = () => this._drawPv();
        window.addEventListener('resize', this._resizeHandler);
        this._drawPv();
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
        const th = head.map((t, i) => `<th style="text-align:${(opts.align && opts.align[i]) || (i === 0 ? 'left' : 'right')};padding:6px 8px;border-bottom:2px solid #dee2e6;font-weight:600;color:#495057;white-space:nowrap;position:sticky;top:0;background:#f8f9fa;">${t}</th>`).join('');
        const wrap = opts.maxHeight ? `max-height:${opts.maxHeight}px;overflow-y:auto;` : '';
        return `<div style="overflow-x:auto;${wrap}border:1px solid #e9ecef;border-radius:8px;margin-bottom:8px;">` +
            `<table style="width:100%;border-collapse:collapse;font-size:12px;"><thead><tr>${th}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
    }

    _cls() {
        return this.results.classification || {};
    }

    // ------------------------------------------------------------------ verdict and flowchart
    _verdictHtml() {
        const c = this._cls();
        const cat = CATEGORY[c.category] || CATEGORY.weak;
        const g = c.governing || {};
        const advice = {
            generic: 'Generic models are acceptable for the stability studies.',
            rms: 'Consult the model provider and the turbine manufacturer and use detailed RMS models for the stability studies.',
            emt: 'Use manufacturer-specific models and EMT simulation, tune the controls with the manufacturer and consider mitigation (synchronous condenser, grid-forming control, network reinforcement).'
        }[c.branch] || '';
        const plant = this.results.plant || {};
        const poc = plant.poc || {};
        return `<div style="display:flex;gap:16px;align-items:flex-start;padding:14px 16px;border-radius:10px;background:${cat.tint};border:1px solid ${cat.colour};margin-bottom:14px;">` +
            `<div style="font-size:22px;font-weight:800;color:${cat.colour};white-space:nowrap;">${cat.text}</div>` +
            `<div style="line-height:1.55;">` +
            `<div><strong>${esc(g.index || 'Lowest short-circuit ratio')} = ${num(g.value, 2)}</strong>, ${esc(lcFirst(g.case))}.</div>` +
            `<div>${esc(advice)} <span style="color:#6c757d;">(TB 671 Fig. 7-16)</span></div>` +
            `<div style="color:#495057;font-size:12px;margin-top:4px;">${num(plant.p_rated_mw, 0)} MW, ${plant.units ?? 0} units, connection point ${esc(poc.bus)} (${num(poc.vn_kv, 0)} kV), found from ${esc(poc.source)}.</div>` +
            `</div></div>`;
    }

    /** The planning flowchart of TB 671 (Fig. 7-16) with this result's path highlighted. */
    _flowchartSvg() {
        const c = this._cls();
        const r = this.results;
        const intact = (r.cases || [])[0] || {};
        const branch = c.branch || BRANCH_OF[c.category] || 'rms';
        const outages = r.outages || {};
        const t = c.thresholds || { poc_weak: 5, poc_very_weak: 3, mv_weak: 4, mv_very_weak: 2 };
        const box = (x, y, w, hgt, lines, opt = {}) => {
            const stroke = opt.stroke || '#495057';
            const fill = opt.fill || '#f8f9fa';
            const op = opt.dim ? 0.45 : 1;
            const tspans = lines.map((ln, i) => {
                const weight = i === 0 ? 700 : 400;
                const size = i === 0 ? 12 : 11;
                return `<tspan x="${x + w / 2}" dy="${i === 0 ? 0 : 14}" font-weight="${weight}" font-size="${size}">${esc(ln)}</tspan>`;
            }).join('');
            const y0 = y + hgt / 2 - ((lines.length - 1) * 14) / 2 + 4;
            return `<g opacity="${op}"><rect x="${x}" y="${y}" width="${w}" height="${hgt}" rx="8" fill="${fill}" stroke="${stroke}" stroke-width="${opt.bold ? 2.4 : 1.2}"/>` +
                `<text x="${x + w / 2}" y="${y0}" text-anchor="middle" fill="#212529">${tspans}</text></g>`;
        };
        const arrow = (x1, y1, x2, y2, col = '#495057', bold = false, dim = false) =>
            `<path d="M${x1},${y1} L${x2},${y2}" stroke="${col}" stroke-width="${bold ? 2.4 : 1.2}" fill="none" marker-end="url(#wg-arrow${bold ? '-b' : ''})" opacity="${dim ? 0.45 : 1}"/>`;
        const elbow = (x1, y1, xm, y2, x2, col, bold, dim) =>
            `<path d="M${x1},${y1} L${xm},${y1} L${xm},${y2} L${x2},${y2}" stroke="${col}" stroke-width="${bold ? 2.4 : 1.2}" fill="none" marker-end="url(#wg-arrow${bold ? '-b' : ''})" opacity="${dim ? 0.45 : 1}"/>`;
        const branches = [
            { key: 'generic', cat: 'strong', y: 14, lines: ['Strong', `PoC ≥ ${t.poc_weak}, MV ≥ ${t.mv_weak}`, 'Generic models are fine', 'for stability studies'] },
            { key: 'rms', cat: 'weak', y: 112, lines: ['Weak', `PoC ${t.poc_very_weak} to ${t.poc_weak}, MV ${t.mv_very_weak} to ${t.mv_weak}`, 'Manufacturer + model provider,', 'detailed RMS models'] },
            { key: 'emt', cat: 'very_weak', y: 210, lines: ['Very weak', `PoC < ${t.poc_very_weak}, MV < ${t.mv_very_weak}`, 'Manufacturer models, EMT,', 'control tuning, mitigation'] }
        ];
        const nOut = outages.enabled ? `${outages.considered ?? 0} outages checked` : 'outages not checked';
        let svg = `<svg viewBox="0 0 980 300" style="width:100%;height:auto;display:block;margin-bottom:12px;font-family:-apple-system,'Segoe UI',Arial,sans-serif;" role="img" aria-label="Planning flowchart of CIGRE TB 671 with the result of this study">` +
            `<defs><marker id="wg-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#495057"/></marker>` +
            `<marker id="wg-arrow-b" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#0b5ed7"/></marker></defs>`;
        svg += box(6, 104, 168, 92, ['1. Fault levels', 'converters left out,', `system intact, ${nOut}`, `PoC S"k min ${num(intact.poc_sk_mva, 0)} MVA`], { stroke: '#0b5ed7', bold: true });
        svg += arrow(174, 150, 198, 150, '#0b5ed7', true);
        svg += box(200, 104, 168, 92, ['2. Short-circuit ratios', 'SCR, ESCR, CSCR, WSCR', `PoC ${num(c.poc_lowest, 2)}, MV ${num(c.mv_lowest, 2)}`, `turbines ${num(c.wtg_lowest, 2)} (min ${num(c.wtg_min, 1)})`], { stroke: '#0b5ed7', bold: true });
        svg += arrow(368, 150, 392, 150, '#0b5ed7', true);
        svg += `<g><polygon points="454,96 516,150 454,204 392,150" fill="#f8f9fa" stroke="#0b5ed7" stroke-width="2.4"/>` +
            `<text x="454" y="146" text-anchor="middle" font-size="12" font-weight="700" fill="#212529">Lowest</text>` +
            `<text x="454" y="160" text-anchor="middle" font-size="12" font-weight="700" fill="#212529">SCR?</text></g>`;
        branches.forEach((b) => {
            const on = b.key === branch;
            const cat = CATEGORY[b.cat];
            const col = on ? '#0b5ed7' : GREY;
            const yc = b.y + 38;
            svg += b.key === 'rms' ? arrow(516, 150, 568, yc, col, on, !on) : elbow(on ? 516 : 516, 150, 540, yc, 568, col, on, !on);
            svg += box(570, b.y, 196, 76, b.lines, { stroke: on ? cat.colour : GREY, fill: on ? cat.tint : '#ffffff', bold: on, dim: !on });
            svg += elbow(766, yc, 786, 150, 806, col, on, !on);
        });
        svg += box(808, 104, 166, 92, ['3. Further studies', 'harmonics, temporary', 'overvoltage, SSI, device', 'interaction (study plan)'], { stroke: '#0b5ed7', bold: true });
        svg += `<rect x="856" y="236" width="70" height="28" rx="14" fill="#f8f9fa" stroke="#495057"/><text x="891" y="254" text-anchor="middle" font-size="12" fill="#212529">Done</text>`;
        svg += arrow(891, 196, 891, 234, '#0b5ed7', true);
        svg += '</svg>';
        return svg;
    }

    _tilesHtml() {
        const r = this.results;
        const c = this._cls();
        const t = c.thresholds || {};
        const tile = (label, value, sub, cat) => {
            const col = CATEGORY[cat]?.colour || '#212529';
            return `<div style="flex:1 1 150px;min-width:150px;padding:10px 12px;border:1px solid #e9ecef;border-radius:8px;background:#fff;">` +
                `<div style="font-size:11px;color:#6c757d;text-transform:uppercase;letter-spacing:0.03em;">${esc(label)}</div>` +
                `<div style="font-size:20px;font-weight:700;color:${col};margin:2px 0;">${value}</div>` +
                `<div style="font-size:11px;color:#6c757d;line-height:1.4;">${sub}</div></div>`;
        };
        const alloc = r.allocation || {};
        const tiles = [
            tile('SCR at connection point', num(c.poc_lowest, 2), `weak below ${t.poc_weak}, very weak below ${t.poc_very_weak}`, c.poc_category),
            tile('ESCR / CSCR at MV collector', num(c.mv_lowest, 2), `weak below ${t.mv_weak}, very weak below ${t.mv_very_weak}`, c.mv_category),
            tile('Lowest ESCR at a turbine', num(c.wtg_lowest, 2), `manufacturer minimum ${num(c.wtg_min, 1)}`, c.wtg_ok ? 'strong' : 'very_weak'),
            tile('X/R at connection point', `${num(c.x_over_r, 1)}`, `angle ${num(c.angle_deg, 1)}°; weak below X/R ${t.xr_weak} or ${t.angle_weak_deg}°`, c.xr_weak ? 'weak' : 'strong'),
            tile('Largest plant here', `${num(alloc.max_capacity_mva, 0)} MVA`, `fault level left for MSCR ${num(alloc.plant_mscr, 1)}`, alloc.ok === false ? 'very_weak' : null)
        ];
        const n = r.nerc;
        if (n && Number.isFinite(n.lowest_mw)) {
            tiles.splice(1, 0, tile('Weighted SCR (NERC)', num(n.lowest_mw, 2),
                `WSCR-MVA ${num(n.lowest_mva, 2)}; reference ${num(n.limit, 1)}`, n.ok ? 'strong' : 'very_weak'));
        }
        if (Number.isFinite(r.rocof?.rocof_hz_s)) tiles.push(tile('RoCoF after infeed loss', `${num(r.rocof.rocof_hz_s, 2)} Hz/s`, `loss of ${num(r.rocof.delta_p_mw, 0)} MW`, r.rocof.category));
        return `<div style="display:flex;flex-wrap:wrap;gap:10px;margin-bottom:12px;">${tiles.join('')}</div>`;
    }

    // ------------------------------------------------------------------ study plan
    _studyPlan() {
        const wrap = document.createElement('div');
        wrap.innerHTML = this._section('Studies to run next', 'From the strength of the connection and TB 671 Chapter 7. A button opens that study in Electrisim.');
        const list = document.createElement('div');
        list.style.cssText = 'border:1px solid #e9ecef;border-radius:8px;overflow:hidden;';
        (this.results.study_plan || []).forEach((item, i) => {
            const p = PRIORITY[item.priority] || PRIORITY.info;
            const row = document.createElement('div');
            row.style.cssText = `display:flex;gap:12px;align-items:center;padding:8px 12px;${i ? 'border-top:1px solid #f1f3f5;' : ''}`;
            row.innerHTML = `<div style="width:96px;flex-shrink:0;">${badge(p.text, p.colour)}</div>` +
                `<div style="flex:1;line-height:1.45;">${item.study ? `<strong>${esc(item.study)}</strong> · ` : ''}${esc(item.why)}` +
                `<span style="color:#868e96;font-size:11px;"> (${esc(item.ref || ('TB 671 ' + (item.tb || '')))})</span></div>`;
            const action = item.action && this.ui?.actions?.get?.(item.action);
            if (action) {
                const btn = this._button('Open', '#0b5ed7');
                btn.style.padding = '4px 12px';
                btn.style.fontSize = '12px';
                btn.onclick = () => {
                    this._closeAll?.();
                    try { action.funct(); } catch (e) { console.error('Weak grid connection: could not open', item.action, e); }
                };
                row.appendChild(btn);
            }
            list.appendChild(row);
        });
        wrap.appendChild(list);
        return wrap;
    }

    // ------------------------------------------------------------------ tables
    _casesHtml() {
        const r = this.results;
        const c = this._cls();
        const t = c.thresholds || {};
        const wtgMin = c.wtg_min;
        const limit = r.nerc?.limit;
        const wscrCat = (v) => (Number.isFinite(limit) && v != null ? (v < limit ? 'very_weak' : 'strong') : null);
        const rows = (r.cases || []).map((cs) => {
            const cat = CATEGORY[cs.category];
            return `<tr style="border-bottom:1px solid #f1f3f5;">` +
                `<td style="padding:5px 8px;">${esc(cs.label)}</td>` +
                `<td style="text-align:right;">${esc(cs.case)}</td>` +
                `<td style="text-align:right;">${num(cs.poc_sk_mva, 0)}</td>` +
                indexCell(cs.poc_scr, categoryOf(cs.poc_index, t.poc_weak, t.poc_very_weak)) +
                `<td style="text-align:right;">${num(cs.x_over_r, 1)}</td>` +
                `<td style="text-align:right;">${num(cs.mv_composite_sk_mva, 0)}</td>` +
                indexCell(cs.cscr, categoryOf(cs.cscr, t.mv_weak, t.mv_very_weak)) +
                indexCell(cs.mv_escr_min, categoryOf(cs.mv_escr_min, t.mv_weak, t.mv_very_weak)) +
                indexCell(cs.wtg_escr_min, cs.wtg_escr_min != null && cs.wtg_escr_min < wtgMin ? 'very_weak' : 'strong') +
                indexCell(cs.nerc_wscr_mw, wscrCat(cs.nerc_wscr_mw)) +
                indexCell(cs.nerc_wscr_mva, wscrCat(cs.nerc_wscr_mva)) +
                `<td style="text-align:right;padding-right:8px;">${cat ? badge(cat.text, cat.colour) : '—'}</td></tr>`;
        });
        const out = r.outages || {};
        let extra = '';
        if (out.enabled) {
            const radial = out.radial || [];
            const one = (n, a, b) => (n === 1 ? a : b);
            extra += `<div style="font-size:12px;color:#495057;line-height:1.5;">${out.considered ?? 0} credible ${one(out.considered, 'outage', 'outages')} of the grid side and the export system ${one(out.considered, 'was', 'were')} considered; ` +
                `${out.calculated ?? 0} ${one(out.calculated, 'keeps', 'keep')} the plant connected and ${one(out.calculated, 'is', 'are')} in the table.` +
                (out.dead_ends ? ` ${out.dead_ends} ${one(out.dead_ends, 'leads', 'lead')} only to a dead end (no source behind ${one(out.dead_ends, 'it', 'them')}) and ${one(out.dead_ends, 'is', 'are')} left out.` : '') + '</div>';
            if (radial.length) {
                extra += `<details style="font-size:12px;margin:4px 0 6px;"><summary style="cursor:pointer;color:#495057;">${radial.length} outages disconnect the plant (radial connection), so they decide the export, not the grid strength</summary>` +
                    `<ul style="margin:4px 0 0 18px;padding:0;color:#495057;">${radial.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></details>`;
            }
        } else {
            extra = '<div style="font-size:12px;color:#495057;">Outages were not included.</div>';
        }
        return this._section('Fault levels and short-circuit ratios',
            'Fault levels as IEC 60909 with the converter-based units left out (TB 671 6.2.2). Colours follow 6.2.6: green strong, amber weak, red very weak; the turbine column is red below the manufacturer minimum.') +
            this._table(['Case', 'IEC case', 'PoC S"k [MVA]', 'SCR PoC', 'X/R', 'MV S"k tied [MVA]', 'CSCR', 'ESCR MV min', 'ESCR turbine min', 'WSCR-MW', 'WSCR-MVA', 'Category'], rows, { maxHeight: 330 }) + extra;
    }

    _mvHtml() {
        const intact = (this.results.cases || [])[0] || {};
        const t = this._cls().thresholds || {};
        const rows = (intact.mv_buses || []).map((b) => `<tr style="border-bottom:1px solid #f1f3f5;"><td style="padding:5px 8px;">${esc(b.bus)}</td>` +
            `<td style="text-align:right;">${num(b.sk_mva, 1)}</td><td style="text-align:right;">${num(b.p_mw, 1)}</td>` +
            indexCell(b.scr_section, categoryOf(b.scr_section, t.mv_weak, t.mv_very_weak)) +
            indexCell(b.escr, categoryOf(b.escr, t.mv_weak, t.mv_very_weak)) + '</tr>');
        let html = this._section('MV collector buses (system intact, minimum fault level)',
            'SCR of the section counts only the units on that bus; ESCR adds the other units weighted by the interaction factor WPIF = |Zij| / |Zii| (TB 671 6.2.4). ' +
            `Composite SCR with the collector buses tied together: <strong>${num(intact.cscr, 2)}</strong> (S"k ${num(intact.mv_composite_sk_mva, 0)} MVA).`) +
            this._table(['Bus', 'S"k [MVA]', 'Plant on it [MW]', 'SCR of section', 'ESCR'], rows);
        if (Array.isArray(intact.plants) && intact.plants.length > 1) {
            const prow = intact.plants.map((p) => `<tr style="border-bottom:1px solid #f1f3f5;"><td style="padding:5px 8px;">${esc(p.label)}</td>` +
                `<td style="text-align:right;">${num(p.mw, 0)}</td><td style="text-align:right;">${num(p.sk_mva, 0)}</td><td style="text-align:right;">${num(p.scr, 2)}</td>` +
                `<td style="text-align:right;">${num(p.escr_poc, 2)}</td><td style="text-align:right;">${num(p.escr_mv, 2)}</td></tr>`);
            html += this._section('Plants sharing the grid', `Weighted SCR of the group WSCR = ${num(intact.wscr, 2)} (TB 671 6.31).`) +
                this._table(['Plant', 'P [MW]', 'S"k at its bus [MVA]', 'SCR alone', 'ESCR at grid bus', 'ESCR at its MV'], prow);
        }
        return html;
    }

    /** Weighted SCR of the NERC guideline (2017), by MW and by MVA with STATCOMs and SVCs. */
    _nercHtml() {
        const n = this.results.nerc || {};
        const i = n.intact || {};
        const lim = n.limit;
        const cat = (v) => (v == null ? null : (v < lim ? 'very_weak' : 'strong'));
        const kind = { plant: 'This plant', nearby: 'Nearby plant', statcom: 'STATCOM', svc: 'SVC' };
        const rows = (n.groups || []).map((g) => `<tr style="border-bottom:1px solid #f1f3f5;"><td style="padding:5px 8px;">${esc(g.label)}</td>` +
            `<td style="text-align:right;">${esc(kind[g.kind] || g.kind)}</td><td style="text-align:right;">${esc(g.bus)}</td>` +
            `<td style="text-align:right;">${num(g.sk_mva, 0)}</td><td style="text-align:right;">${num(g.p_mw, 0)}</td><td style="text-align:right;">${num(g.s_mva, 0)}</td></tr>`);
        const mvRows = (n.mv_groups || []).map((g) => `<tr style="border-bottom:1px solid #f1f3f5;"><td style="padding:5px 8px;">${esc(g.bus)}</td>` +
            `<td style="text-align:right;">${num(g.sk_mva, 0)}</td><td style="text-align:right;">${num(g.p_mw, 0)}</td></tr>`);
        const res = [
            ['WSCR-MW at the connection points', i.wscr_mw, n.lowest_mw, n.lowest_mw_case],
            ['WSCR-MVA (converter ratings, STATCOMs and SVCs)', i.wscr_mva, n.lowest_mva, n.lowest_mva_case],
            ['WSCR-MW over the MV collector buses', i.wscr_mv, n.lowest_mv, n.lowest_mv_case]
        ].map(([label, intact, low, where]) => `<tr style="border-bottom:1px solid #f1f3f5;"><td style="padding:5px 8px;">${esc(label)}</td>` +
            indexCell(intact, cat(intact)) + indexCell(low, cat(low)) + `<td style="text-align:right;">${esc(where || '—')}</td></tr>`);
        const verdict = n.ok
            ? `<span style="color:#198754;font-weight:600;">WSCR-MW and WSCR-MVA stay at or above the reference ${num(lim, 1)}.</span>`
            : `<span style="color:#c92a2a;font-weight:600;">WSCR-MW or WSCR-MVA falls below the reference ${num(lim, 1)}: run EMT studies with the manufacturer models.</span>`;
        const cap = Number.isFinite(n.p_max_mw)
            ? ` With the other plants at full output, this plant can export up to <strong>${num(n.p_max_mw, 0)} MW</strong> (of ${num(n.p_mw, 0)} MW) before WSCR-MW falls to ${num(lim, 1)}` +
              (n.p_max_case ? ` (${esc(lcFirst(n.p_max_case))})` : '') + '. Curtailment does not change WSCR-MVA: the converters stay connected.'
            : '';
        return this._section('Weighted short-circuit ratio (NERC)',
            'NERC Reliability Guideline "Integrating Inverter-Based Resources into Low Short Circuit Strength Systems" (2017): ' +
            'WSCR = Σ(S"k<sub>i</sub> · P<sub>i</sub>) / (Σ P<sub>i</sub>)², with S"k<sub>i</sub> the fault level at plant i without the converters. ' +
            `It assumes the plants are strongly coupled. ${n.limit_is_reference ? 'The reference 1.5 is the level ERCOT confirmed with EMT studies for its Panhandle region.' : 'The reference is the value entered in the dialog.'} ${verdict}${cap}`) +
            this._table(['Index', 'System intact', 'Lowest', 'Lowest in'], res) +
            '<div style="font-weight:600;margin:6px 0 4px;">Converter-based equipment counted (system intact, minimum fault level)</div>' +
            this._table(['Equipment', 'Type', 'Bus', 'S"k without converters [MVA]', 'P [MW]', 'Rating [MVA]'], rows) +
            '<div style="font-weight:600;margin:6px 0 4px;">MV collector buses</div>' +
            this._table(['Bus', 'S"k [MVA]', 'Units behind it [MW]'], mvRows);
    }

    /** WECC power flow equivalent of the collector system and its check against the detailed model. */
    _weccHtml() {
        const w = this.results.wecc || {};
        const groups = w.groups || [];
        const cmp = w.comparison || {};
        const pct = (a, b) => (Number.isFinite(a) && Number.isFinite(b) && Math.abs(a) > 1e-9 ? `${num(100 * (b - a) / a, 1)} %` : '—');
        const params = groups.map((g) => {
            const t = g.trafo;
            return `<tr style="border-bottom:1px solid #f1f3f5;"><td style="padding:5px 8px;">${esc(g.label)}</td>` +
                `<td style="text-align:right;">${num(g.units, 0)}</td><td style="text-align:right;">${num(g.p_mw, 1)}</td><td style="text-align:right;">${num(g.q_mvar, 1)}</td>` +
                `<td style="text-align:right;">${num(g.r_ohm, 4)}</td><td style="text-align:right;">${num(g.x_ohm, 4)}</td><td style="text-align:right;">${num(g.b_us, 1)}</td>` +
                `<td style="text-align:right;">${num(g.r_pu_100, 5)} / ${num(g.x_pu_100, 5)} / ${num(g.b_pu_100, 4)}</td>` +
                `<td style="text-align:right;">${t ? `${num(t.sn_mva, 1)} MVA, ${num(t.vk_percent, 2)} % / ${num(t.vkr_percent, 2)} %` : 'none'}</td></tr>`;
        });
        const checks = groups.filter((g) => g.comparison).map((g) => {
            const c = g.comparison;
            return `<tr style="border-bottom:1px solid #f1f3f5;"><td style="padding:5px 8px;">${esc(g.label)}</td>` +
                `<td style="text-align:right;">${num(c.p_detailed_mw, 2)} / ${num(c.p_equivalent_mw, 2)}</td>` +
                `<td style="text-align:right;">${num(c.q_detailed_mvar, 2)} / ${num(c.q_equivalent_mvar, 2)}</td>` +
                `<td style="text-align:right;">${num(c.loss_detailed_mw, 3)} / ${num(c.loss_equivalent_mw, 3)} (${pct(c.loss_detailed_mw, c.loss_equivalent_mw)})</td>` +
                `<td style="text-align:right;">${num(c.qloss_detailed_mvar, 2)} / ${num(c.qloss_equivalent_mvar, 2)}</td>` +
                `<td style="text-align:right;">${num(c.v_min_pu, 4)} to ${num(c.v_max_pu, 4)} (mean ${num(c.v_mean_pu, 4)})</td>` +
                `<td style="text-align:right;">${num(c.v_equivalent_pu, 4)}</td></tr>`;
        });
        const ind = w.indices || {};
        const indRows = (ind.rows || []).map((row) => `<tr style="border-bottom:1px solid #f1f3f5;"><td style="padding:5px 8px;">${esc(row.label)}</td>` +
            `<td style="text-align:right;">${num(row.detailed, 2)}</td><td style="text-align:right;">${num(row.equivalent, 2)}</td></tr>`);
        const cat = (k) => (CATEGORY[k] ? CATEGORY[k].text : '—');
        let html = this._section('Collector system: WECC equivalent',
            'WECC Wind Power Plant Power Flow Modeling Guide (2008): the interconnection, the station transformers and the plant compensation stay as they are; ' +
            `the MV cables of each ${w.mode === 'feeder' ? 'feeder' : 'collector bus'} become one branch with Z = Σ Z<sub>i</sub> · (n<sub>i</sub> / N)² and B = Σ B<sub>i</sub> ` +
            '(n<sub>i</sub>: turbines whose power flows through cable i), the unit transformers one transformer of N times the rating at the same per-unit impedance and the turbines one generator. ' +
            `<strong>${num(w.units_detailed, 0)} turbines become ${num(groups.length, 0)} equivalent${groups.length === 1 ? '' : 's'}.</strong>`) +
            this._weccSvg(groups) +
            this._table(['Equivalent', 'Turbines', 'P [MW]', 'Q [Mvar]', 'R [Ω]', 'X [Ω]', 'B [µS]', 'R / X / B [p.u., 100 MVA]', 'Unit transformer'], params);
        if (checks.length) {
            html += '<div style="font-weight:600;margin:6px 0 4px;">Load flow: detailed model / WECC equivalent</div>' +
                this._table(['Equivalent', 'P into collector [MW]', 'Q into collector [Mvar]', 'Losses [MW]', 'Q losses [Mvar]', 'Turbine voltages [p.u.]', 'Equivalent turbine [p.u.]'], checks);
            if (Number.isFinite(cmp.grid_p_detailed_mw)) {
                html += `<div style="font-size:12px;color:#495057;margin-bottom:8px;">Exchange with the grid: ${num(cmp.grid_p_detailed_mw, 2)} / ${num(cmp.grid_p_equivalent_mw, 2)} MW and ` +
                    `${num(cmp.grid_q_detailed_mvar, 2)} / ${num(cmp.grid_q_equivalent_mvar, 2)} Mvar; connection point voltage ${num(cmp.poc_v_detailed_pu, 4)} / ${num(cmp.poc_v_equivalent_pu, 4)} p.u.</div>`;
            }
        } else if (cmp.error) {
            html += `<div style="font-size:12px;color:#c92a2a;margin-bottom:8px;">${esc(cmp.error)}</div>`;
        }
        if (indRows.length) {
            html += '<div style="font-weight:600;margin:6px 0 4px;">Screening indices: detailed model / WECC equivalent (system intact, minimum fault level)</div>' +
                this._table(['Index', 'Detailed', 'WECC equivalent'], indRows) +
                `<div style="font-size:12px;color:#495057;margin-bottom:8px;">Category: ${esc(cat(ind.detailed_category))} with the detailed model, ${esc(cat(ind.equivalent_category))} with the equivalent. ` +
                'The equivalent keeps the losses and the average turbine, so the lowest ESCR at a turbine terminal comes from the detailed model.</div>';
        } else if (ind.error) {
            html += `<div style="font-size:12px;color:#6c757d;margin-bottom:8px;">${esc(ind.error)}</div>`;
        }
        const extra = [];
        groups.forEach((g) => (g.notes || []).forEach((n) => extra.push(`${g.label}: ${n}`)));
        (w.skipped || []).forEach((s) => extra.push(`${s.label} stays detailed: ${s.why}.`));
        if (extra.length) html += `<div style="font-size:12px;color:#6c757d;line-height:1.5;">${extra.map((t) => `<div>• ${esc(t)}</div>`).join('')}</div>`;
        return html;
    }

    /** Small-signal screening after CIGRE TB 928: the plant alone, with a grid-following and a grid-forming STATCOM. */
    _smallSignalHtml() {
        const s = this.results.small_signal || {};
        const cfgs = s.configs || [];
        const ctl = s.control || {};
        const st = s.statcom || {};
        const scrs = s.scr || [];
        // inertia constants such as 6.75 s keep their second decimal
        const hTxt = (h) => num(h, Math.abs(h * 10 - Math.round(h * 10)) > 1e-6 ? 2 : 1);
        const source = {
            dialog: 'entered in the dialog',
            lowest: 'the lowest index at the connection point, intact minimum and outages',
            intact: 'system intact, minimum fault level'
        }[s.scr_check_source] || '';
        const limit = (lim) => {
            if (!lim) return '—';
            if (lim.holds) {
                const lo = lim.below_sweep ? `below ${num(scrs[0], 1)}` : `from ${num(lim.scr_low, 2)}`;
                return lim.scr_high != null ? `${lo} to ${num(lim.scr_high, 2)}` : lo;
            }
            return lim.scr_needed != null ? `from ${num(lim.scr_needed, 2)}` : `not up to ${num(scrs[scrs.length - 1], 1)}`;
        };
        const rows = cfgs.map((c) => {
            const a = c.at_check || {};
            const look = SS_STATUS[c.status] || SS_STATUS.unstable;
            const u = a.unstable_mode;
            const w = a.worst;
            let mode = '—';
            if (c.status === 'unstable' && u) mode = `${u.f_hz >= 0.05 ? num(u.f_hz, 1) + ' Hz' : 'Non-oscillatory'}, growing: ${esc(u.text)}`;
            else if (c.status === 'no_operating_point') mode = esc(a.why || 'no load flow solution at full output');
            else if (w) mode = `${num(w.f_hz, 1)} Hz at ${num(w.zeta_percent, 1)} %: ${esc(w.text)}`;
            return `<tr style="border-bottom:1px solid #f1f3f5;"><td style="padding:5px 8px;white-space:nowrap;">${esc(c.label)}</td>` +
                `<td style="text-align:right;">${badge(look.text, look.colour)}</td>` +
                `<td style="text-align:left;padding:5px 8px;">${mode}</td>` +
                `<td style="text-align:right;white-space:nowrap;">${limit(c.stability)}</td>` +
                `<td style="text-align:right;white-space:nowrap;">${limit(c.damping)}</td></tr>`;
        });
        const sentences = cfgs.map((c) => c.sentence).filter(Boolean);
        if (s.gfm_sentence) sentences.push(s.gfm_sentence);
        const nStat = st.count || 1;
        const statcomTxt = nStat > 1
            ? `The ${nStat} STATCOMs (${(st.units || []).map((u) => `${esc(u.name)}: ${num(u.s_mva, 0)} MVA at ${esc(u.bus)}`).join('; ')}) are grid following or grid forming together (H ${hTxt(st.h_s)} s, each on its own rating) and hold their bus voltages. `
            : `The ${st.assumed ? 'assumed ' : ''}STATCOM of ${num(st.s_mva, 0)} MVA at ${esc(st.bus)} is grid following or grid forming (H ${hTxt(st.h_s)} s) and holds its bus voltage. `;
        const intro = 'CIGRE TB 928 (2024) screens a converter-based plant with small-signal analysis before the time-domain and EMT studies: ' +
            'eigenvalues give the frequency and damping of each mode, participation factors the controls in it. ' +
            `Here the turbines of each MV collector bus are one converter with a generic grid-following control (PLL ${num(ctl.pll_hz, 0)} Hz, ` +
            `current control ${num(ctl.current_control_hz, 0)} Hz with voltage feedforward, DC-link control, ${ctl.q_mode === 'v' ? 'voltage' : 'reactive power'} control). ` +
            statcomTxt +
            `The grid keeps its X/R of ${num(s.x_over_r, 1)} and is swept over the SCR at the connection point. ` +
            `<strong>Screening SCR ${num(s.scr_check, 2)}</strong> (${esc(source)}); damping target ${num(s.target_zeta_percent, 1)} %.`;
        let html = this._section('Small-signal screening (CIGRE TB 928)', intro) +
            `<div style="padding:10px 12px;margin-bottom:8px;border-radius:8px;background:#f8f9fa;border:1px solid #e9ecef;line-height:1.55;">${sentences.map((t) => `<div>${esc(t)}</div>`).join('')}</div>` +
            this._table(['Configuration', `At SCR ${num(s.scr_check, 2)}`, 'Least damped or growing mode', 'Stable for SCR', `Damping ≥ ${num(s.target_zeta_percent, 1)} % for SCR`], rows, { align: [null, null, 'left'] });
        const series = cfgs.map((c) => ({ label: c.label, colour: SS_COLOUR[c.key] || '#495057', values: c.min_zeta_percent || [], stable: c.stable || [], equilibrium: c.equilibrium || [] }));
        const markers = [{ x: s.scr_check, label: `screening SCR ${num(s.scr_check, 2)}`, colour: '#c92a2a' }];
        if (s.scr_case != null && Math.abs(s.scr_case - s.scr_check) > 0.01) markers.push({ x: s.scr_case, label: `intact minimum ${num(s.scr_case, 2)}`, colour: '#6c757d' });
        html += this._zetaSvg({
            title: 'Damping of the least damped mode against the SCR at the connection point',
            xs: scrs, series, markers, target: s.target_zeta_percent, xLabel: 'SCR at the connection point (log scale)'
        });
        const r = s.gfm_rating;
        if (r && (r.ratings_mva || []).length) {
            const several = (r.statcoms || nStat) > 1;
            const all = several ? ' in all' : '';
            let txt;
            if (r.stable_from_mva == null) {
                txt = several
                    ? `At SCR ${num(r.scr, 2)} no grid-forming STATCOMs up to ${num(r.ratings_mva[r.ratings_mva.length - 1], 0)} MVA in all give a stable plant at full output.`
                    : `At SCR ${num(r.scr, 2)} no grid-forming STATCOM up to ${num(r.ratings_mva[r.ratings_mva.length - 1], 0)} MVA gives a stable plant at full output.`;
            } else if (r.stable_below_sweep) {
                txt = several
                    ? `At SCR ${num(r.scr, 2)} the plant is stable with grid-forming STATCOMs of any total from ${num(r.ratings_mva[0], 0)} MVA.`
                    : `At SCR ${num(r.scr, 2)} the plant is stable with any grid-forming STATCOM from ${num(r.ratings_mva[0], 0)} MVA.`;
            } else {
                txt = several
                    ? `At SCR ${num(r.scr, 2)} grid-forming STATCOMs of <strong>${num(r.stable_from_mva, 0)} MVA</strong> in all or more keep the plant stable`
                    : `At SCR ${num(r.scr, 2)} a grid-forming STATCOM of <strong>${num(r.stable_from_mva, 0)} MVA</strong> or more keeps the plant stable`;
                txt += r.target_from_mva != null ? `; <strong>${num(r.target_from_mva, 0)} MVA</strong>${all} reaches the ${num(s.target_zeta_percent, 1)} % damping target.` : ', but no rating in the sweep reaches the damping target.';
            }
            txt += several
                ? ` The ${r.statcoms || nStat} STATCOMs in the study have ${num(r.diagram_mva, 0)} MVA in all; the sweep scales them together in proportion to their ratings, H ${hTxt(r.h_s)} s on each rating, so the stored energy grows with them.`
                : ` The STATCOM in the study has ${num(r.diagram_mva, 0)} MVA; H ${hTxt(r.h_s)} s on its own rating, so its stored energy grows with it.`;
            html += `<div style="font-weight:600;margin:10px 0 4px;">${several ? 'Total grid-forming STATCOM rating' : 'Grid-forming STATCOM rating'} (as the rating sweep of the TB 928 offshore case)</div>` +
                `<div style="font-size:12px;color:#495057;margin-bottom:6px;line-height:1.5;">${txt}</div>` +
                this._zetaSvg({
                    title: `Damping of the least damped mode against the ${several ? 'total ' : ''}grid-forming STATCOM rating (SCR ${num(r.scr, 2)})`,
                    xs: r.ratings_mva, series: [{ label: several ? 'Grid-forming STATCOMs' : 'Grid-forming STATCOM', colour: SS_COLOUR.gfm, values: r.min_zeta_percent || [], stable: r.stable || [], equilibrium: (r.min_zeta_percent || []).map((v) => v != null) }],
                    markers: [{ x: r.diagram_mva, label: `${num(r.diagram_mva, 0)} MVA in the study`, colour: '#6c757d' }],
                    target: s.target_zeta_percent, xLabel: `${several ? 'Total grid-forming STATCOM' : 'Grid-forming STATCOM'} rating [MVA] (log scale)`, height: 230
                });
        }
        const modeRows = [];
        cfgs.forEach((c) => (c.modes || []).slice(0, 4).forEach((m, k) => {
            modeRows.push(`<tr style="border-bottom:1px solid #f1f3f5;"><td style="padding:5px 8px;white-space:nowrap;">${k === 0 ? esc(c.label) : ''}</td>` +
                `<td style="text-align:right;">${m.f_hz >= 0.05 ? num(m.f_hz, 2) : 'non-osc.'}</td>` +
                `<td style="text-align:right;color:${m.stable ? (m.zeta_percent < s.target_zeta_percent ? '#b45309' : '#212529') : '#c92a2a'};font-weight:${m.stable ? 400 : 600};">${m.stable ? num(m.zeta_percent, 1) : 'growing'}</td>` +
                `<td style="text-align:left;padding:5px 8px;">${esc(m.text)}</td></tr>`);
        }));
        if (modeRows.length) {
            html += `<div style="font-weight:600;margin:10px 0 4px;">Modes at SCR ${num(s.scr_check, 2)} (up to ${num(s.f_max_hz, 0)} Hz, least damped first)</div>` +
                this._table(['Configuration', 'Frequency [Hz]', 'Damping [%]', 'Controls taking part (participation factors)'], modeRows, { maxHeight: 320, align: [null, null, null, 'left'] });
        }
        return html;
    }

    /** Line chart of the least damping (per cent) over a log-scale x axis; unstable points sit at the bottom in red. */
    _zetaSvg({ title, xs, series, markers = [], target, xLabel, height = 300 }) {
        const pts = (xs || []).map(Number).filter((v) => v > 0);
        if (pts.length < 2) return '';
        const W = 1080;
        const left = 62;
        const right = W - 230;
        const lx0 = Math.log10(Math.min(...pts));
        const lx1 = Math.log10(Math.max(...pts));
        const X = (v) => left + ((Math.log10(v) - lx0) / Math.max(lx1 - lx0, 1e-9)) * (right - left);
        // marker labels sit in rows above the plot, so they never cross a curve; a label that would overlap another goes one row up
        const marks = markers.filter((m) => m.x > 0 && Math.log10(m.x) >= lx0 - 1e-9 && Math.log10(m.x) <= lx1 + 1e-9)
            .sort((a, b) => a.x - b.x)
            .map((m) => {
                const w = 5.4 * String(m.label).length;
                const end = X(m.x) + 4 + w > W - 6;
                return { ...m, w, end, x0: end ? X(m.x) - 4 - w : X(m.x) + 4 };
            });
        const rowEnd = [];
        marks.forEach((m) => {
            let r = rowEnd.findIndex((e) => m.x0 > e + 10);
            if (r < 0) { r = rowEnd.length; rowEnd.push(0); }
            rowEnd[r] = m.x0 + m.w;
            m.row = r;
        });
        const top = marks.length ? 40 + 14 * (rowEnd.length - 1) : 34;
        const H = height + (top - 34);
        const bottom = H - 44;
        const vals = series.flatMap((sr) => sr.values.filter((v, i) => v != null && sr.stable[i]));
        const yMin = -20;
        const yMax = Math.max(20, Math.ceil((Math.max(target || 0, ...vals) + 5) / 10) * 10);
        const Y = (z) => bottom - ((Math.max(yMin, Math.min(yMax, z)) - yMin) / (yMax - yMin)) * (bottom - top);
        const p = [];
        p.push(`<text x="${left}" y="20" font-size="13" font-weight="600" fill="#212529">${esc(title)}</text>`);
        p.push(`<rect x="${left}" y="${Y(0)}" width="${right - left}" height="${bottom - Y(0)}" fill="rgba(201,42,42,0.06)"/>`);
        for (let z = yMin; z <= yMax + 1e-9; z += 10) {
            p.push(`<line x1="${left}" y1="${Y(z)}" x2="${right}" y2="${Y(z)}" stroke="${z === 0 ? '#adb5bd' : '#e9ecef'}"/>`);
            p.push(`<text x="${left - 6}" y="${Y(z) + 4}" font-size="11" text-anchor="end" fill="#6c757d">${z}</text>`);
        }
        const ticks = [];
        [0.01, 0.1, 1, 10, 100, 1000, 10000].forEach((dec) => [1, 2, 3, 5].forEach((m) => ticks.push(dec * m)));
        ticks.filter((v) => Math.log10(v) >= lx0 - 1e-9 && Math.log10(v) <= lx1 + 1e-9).forEach((v) => {
            p.push(`<line x1="${X(v)}" y1="${top}" x2="${X(v)}" y2="${bottom}" stroke="#f1f3f5"/>`);
            p.push(`<text x="${X(v)}" y="${bottom + 16}" font-size="11" text-anchor="middle" fill="#6c757d">${v >= 1 ? v : v.toFixed(1)}</text>`);
        });
        p.push(`<rect x="${left}" y="${top}" width="${right - left}" height="${bottom - top}" fill="none" stroke="#adb5bd"/>`);
        p.push(`<text x="${(left + right) / 2}" y="${H - 10}" font-size="11" text-anchor="middle" fill="#495057">${esc(xLabel)}</text>`);
        p.push(`<text x="16" y="${(top + bottom) / 2}" font-size="11" text-anchor="middle" fill="#495057" transform="rotate(-90 16 ${(top + bottom) / 2})">Damping [%]</text>`);
        if (target != null) {
            p.push(`<line x1="${left}" y1="${Y(target)}" x2="${right}" y2="${Y(target)}" stroke="#b45309" stroke-dasharray="6 4"/>`);
            p.push(`<text x="${right - 4}" y="${Y(target) - 4}" font-size="10.5" text-anchor="end" fill="#b45309">target ${num(target, 1)} %</text>`);
        }
        marks.forEach((m) => {
            p.push(`<line x1="${X(m.x)}" y1="${top}" x2="${X(m.x)}" y2="${bottom}" stroke="${m.colour}" stroke-dasharray="3 3"/>`);
            p.push(`<text x="${m.end ? X(m.x) - 4 : X(m.x) + 4}" y="${top - 5 - 14 * m.row}" font-size="10.5" fill="${m.colour}"${m.end ? ' text-anchor="end"' : ''}>${esc(m.label)}</text>`);
        });
        series.forEach((sr) => {
            let d = '';
            let pen = false;
            const xsN = xs.map(Number);
            xsN.forEach((x, i) => {
                if (!(x > 0) || !sr.equilibrium[i]) { pen = false; return; }
                const v = sr.values[i];
                const z = sr.stable[i] ? (v == null ? yMax : v) : Math.min(v == null ? yMin : v, 0);
                d += `${pen ? 'L' : 'M'}${X(x).toFixed(1)},${Y(z).toFixed(1)} `;
                pen = true;
            });
            if (d) p.push(`<path d="${d}" fill="none" stroke="${sr.colour}" stroke-width="2.2"/>`);
            xsN.forEach((x, i) => {
                if (!(x > 0) || !sr.equilibrium[i]) return;
                const v = sr.values[i];
                if (sr.stable[i]) {
                    p.push(`<circle cx="${X(x)}" cy="${Y(v == null ? yMax : v)}" r="2.6" fill="${sr.colour}"/>`);
                } else {
                    const cx = X(x);
                    const cy = Y(Math.min(v == null ? yMin : v, 0));
                    p.push(`<path d="M${cx - 3.5},${cy - 3.5} L${cx + 3.5},${cy + 3.5} M${cx - 3.5},${cy + 3.5} L${cx + 3.5},${cy - 3.5}" stroke="#c92a2a" stroke-width="1.8"/>`);
                }
            });
        });
        series.forEach((sr, k) => {
            const y = top + 10 + 18 * k;
            p.push(`<line x1="${right + 14}" y1="${y}" x2="${right + 34}" y2="${y}" stroke="${sr.colour}" stroke-width="3"/>`);
            p.push(`<text x="${right + 40}" y="${y + 4}" font-size="11" fill="#212529">${esc(sr.label)}</text>`);
        });
        const ly = top + 10 + 18 * series.length + 10;
        p.push(`<path d="M${right + 20},${ly - 4} L${right + 28},${ly + 4} M${right + 20},${ly + 4} L${right + 28},${ly - 4}" stroke="#c92a2a" stroke-width="1.8"/>`);
        p.push(`<text x="${right + 40}" y="${ly + 4}" font-size="10.5" fill="#6c757d">unstable (growing mode)</text>`);
        p.push(`<text x="${right + 14}" y="${ly + 22}" font-size="10.5" fill="#6c757d">gap: no operating point</text>`);
        p.push(`<text x="${right + 14}" y="${ly + 36}" font-size="10.5" fill="#6c757d">at full output</text>`);
        return `<div style="overflow-x:auto;border:1px solid #e9ecef;border-radius:8px;margin-bottom:8px;background:#fff;">` +
            `<svg viewBox="0 0 ${W} ${H}" width="100%" style="min-width:760px;display:block;font-family:-apple-system,'Segoe UI',Arial,sans-serif;">${p.join('')}</svg></div>`;
    }

    /** One-line diagram of the equivalents: collector bus, equivalent cable, unit transformer, turbine. */
    _weccSvg(groups) {
        if (!groups.length) return '';
        const rowH = 64;
        const W = 1080;
        const H = 18 + rowH * groups.length;
        const parts = [];
        groups.forEach((g, k) => {
            const y = 16 + rowH * k + 24;
            const t = g.trafo;
            const busX = 40;
            parts.push(`<line x1="${busX}" y1="${y - 20}" x2="${busX}" y2="${y + 20}" stroke="#212529" stroke-width="5"/>`);
            parts.push(`<text x="${busX - 6}" y="${y + 36}" font-size="11" fill="#495057">${esc(g.collector)} (${num(g.vn_kv, 0)} kV)</text>`);
            let x = busX;
            if (g.branches) {
                parts.push(`<line x1="${x}" y1="${y}" x2="${x + 300}" y2="${y}" stroke="#1c7ed6" stroke-width="2.5"/>`);
                parts.push(`<rect x="${x + 95}" y="${y - 8}" width="110" height="16" rx="3" fill="#e7f5ff" stroke="#1c7ed6"/>`);
                parts.push(`<text x="${x + 150}" y="${y - 14}" font-size="11" text-anchor="middle" fill="#1c7ed6">Equivalent cable</text>`);
                parts.push(`<text x="${x + 150}" y="${y + 22}" font-size="11" text-anchor="middle" fill="#495057">${num(g.r_ohm, 3)} + j${num(g.x_ohm, 3)} Ω, B ${num(g.b_us, 0)} µS</text>`);
                x += 300;
                parts.push(`<line x1="${x}" y1="${y - 14}" x2="${x}" y2="${y + 14}" stroke="#212529" stroke-width="3"/>`);
            }
            if (t) {
                parts.push(`<line x1="${x}" y1="${y}" x2="${x + 120}" y2="${y}" stroke="#212529" stroke-width="2"/>`);
                parts.push(`<circle cx="${x + 140}" cy="${y}" r="14" fill="#fff" stroke="#212529" stroke-width="2"/>`);
                parts.push(`<circle cx="${x + 160}" cy="${y}" r="14" fill="#fff" stroke="#212529" stroke-width="2"/>`);
                parts.push(`<text x="${x + 150}" y="${y - 20}" font-size="11" text-anchor="middle" fill="#495057">${num(t.sn_mva, 0)} MVA (${num(g.units, 0)} × ${num(t.unit_sn_mva, 1)}), ${num(t.vk_percent, 1)} %</text>`);
                x += 174;
            }
            parts.push(`<line x1="${x}" y1="${y}" x2="${x + 110}" y2="${y}" stroke="#212529" stroke-width="2"/>`);
            parts.push(`<circle cx="${x + 128}" cy="${y}" r="17" fill="#fff" stroke="#2b8a3e" stroke-width="2.5"/>`);
            parts.push(`<text x="${x + 128}" y="${y + 5}" font-size="15" text-anchor="middle" fill="#2b8a3e">~</text>`);
            parts.push(`<text x="${x + 154}" y="${y - 2}" font-size="11" fill="#212529">Equivalent turbine: ${num(g.units, 0)} × ${num(g.p_mw / Math.max(g.units, 1), 1)} MW</text>`);
            parts.push(`<text x="${x + 154}" y="${y + 13}" font-size="11" fill="#495057">${num(g.p_mw, 1)} MW, ${num(g.q_mvar, 1)} Mvar, ${num(g.sn_mva, 1)} MVA</text>`);
        });
        return `<div style="overflow-x:auto;border:1px solid #e9ecef;border-radius:8px;margin-bottom:8px;background:#fff;">` +
            `<svg viewBox="0 0 ${W} ${H}" width="100%" style="min-width:760px;display:block;font-family:-apple-system,'Segoe UI',Arial,sans-serif;">${parts.join('')}</svg></div>`;
    }

    _turbines() {
        const wrap = document.createElement('div');
        const list = (this.results.turbines || []).map((u, i) => ({ ...u, no: i + 1 }))
            .sort((a, b) => (a.escr ?? 99) - (b.escr ?? 99));
        const wtgMin = this._cls().wtg_min;
        const below = list.filter((u) => u.ok === false).length;
        const agg = this.results.plant?.aggregation;
        wrap.innerHTML = this._section(agg ? 'Turbine terminals (WECC equivalent turbines)' : 'Turbine terminals',
            (agg
                ? `Each equivalent turbine stands for the turbines of its ${agg === 'feeder' ? 'feeder' : 'MV collector bus'} (${num(this.results.plant?.units_detailed, 0)} in the plant): it shows the average turbine. Run the detailed model for the weakest one. `
                : 'Each turbine shares the grid with every other unit of the plant (ESCR, TB 671 6.2.4). ') +
            `${below} of ${list.length} are below the manufacturer minimum of ${num(wtgMin, 1)}. ` +
            (agg ? 'Sorted from the weakest.' : 'Sorted from the weakest. Click a row to show the turbine on the diagram.'));
        const rows = list.map((u, i) => `<tr data-i="${i}" style="border-bottom:1px solid #f1f3f5;cursor:${u.cell_id ? 'pointer' : 'default'};">` +
            `<td style="padding:5px 8px;">${u.no}. ${esc(u.name)}</td><td style="text-align:right;">${esc(u.collector)}</td>` +
            `<td style="text-align:right;">${num(u.rating_mw, 1)}</td><td style="text-align:right;">${num(u.sk_mva, 1)}</td>` +
            `<td style="text-align:right;">${num(u.scr_alone, 2)}</td><td style="text-align:right;">${num(u.shared_mw, 1)}</td>` +
            indexCell(u.escr, u.ok === false ? 'very_weak' : 'strong') + '</tr>');
        const tableHost = this._html(this._table(['Unit', 'MV collector', 'Rating [MW]', 'S"k at terminal [MVA]', 'SCR alone', 'Plant seen [MW]', 'ESCR'], rows, { maxHeight: 260 }));
        tableHost.querySelectorAll('tr[data-i]').forEach((tr) => {
            const u = list[Number(tr.getAttribute('data-i'))];
            if (!u?.cell_id) return;
            tr.onmouseenter = () => { tr.style.background = '#f1f5ff'; };
            tr.onmouseleave = () => { tr.style.background = ''; };
            tr.onclick = () => this._showOnDiagram(u.cell_id, `${u.no}. ${u.name}`);
        });
        wrap.appendChild(tableHost);
        return wrap;
    }

    _showOnDiagram(cellId, name) {
        const graph = this.graph;
        const cell = graph?.getModel?.().getCell?.(cellId);
        if (!cell) return;
        try {
            graph.setSelectionCell(cell);
            if (graph.scrollCellToVisible) graph.scrollCellToVisible(cell, true);
        } catch (e) { /* ignore */ }
        this._parkHandle = parkOverlayForCanvas(this._overlay, { restoreLabel: `Back to Weak Grid Connection results (${name || 'unit'})` });
    }

    _sensitivity() {
        const vs = this.results.voltage_sensitivity || {};
        const wrap = document.createElement('div');
        const block = (key, title) => {
            const b = vs[key];
            if (!b) return '';
            const rows = (b.rows || []).map((rw) => `<tr style="border-bottom:1px solid #f1f3f5;"><td style="padding:5px 8px;">${rw.output_percent} %, ${rw.mode === 'export' ? 'injecting Q' : 'absorbing Q'}</td>` +
                `<td style="text-align:right;">${num(rw.lambda, 3)}</td><td style="text-align:right;">${num(rw.mu, 3)}</td>` +
                `<td style="text-align:right;">${num(rw.v_linear, 3)}</td><td style="text-align:right;">${num(rw.v_quadratic, 3)}</td>` +
                `<td style="text-align:right;font-weight:600;">${rw.collapsed ? 'collapse' : num(rw.v_exact, 3)}</td></tr>`);
            return `<div style="flex:1 1 440px;min-width:0;">` +
                `<div style="font-weight:600;margin-bottom:4px;">${esc(title)}</div>` +
                `<div style="font-size:12px;color:#495057;margin-bottom:6px;line-height:1.5;">Grid seen: r ${num(b.r_pu, 4)}, x ${num(b.x_pu, 4)} p.u. (SCR ${num(b.scr, 2)}, X/R ${num(b.x_over_r, 1)}). ` +
                `Largest power before voltage collapse: ${num(b.p_max_unity_pu, 2)} p.u. at unity pf, ${num(b.p_max_export_pu, 2)} injecting and ${num(b.p_max_import_pu, 2)} absorbing at pf ${num(vs.power_factor, 2)}. ` +
                `Least voltage change at pf ${num(b.optimal_pf, 3)} absorbing (λ = 0).</div>` +
                this._table(['Output', 'λ', 'μ', 'V linear', 'V quadratic', 'V exact'], rows) + '</div>';
        };
        wrap.innerHTML = this._section('Voltage sensitivity',
            `Voltage at the plant against a 1.0 p.u. grid source, with the plant at pf ${num(vs.power_factor, 2)} on ${num(vs.p_base_mw, 0)} MW (TB 671 6.4 and Appendix B; λ = rp + xq, μ = xp − rq). ` +
            'Above about 1.05 p.u. the voltage control of the plant has to work hard; a collapse means the plant cannot export that power at that power factor.') +
            `<div style="display:flex;flex-wrap:wrap;gap:16px;">${block('poc', 'At the connection point')}${block('wtg', 'At the turbine terminals (aggregate)')}</div>`;
        const controls = document.createElement('div');
        controls.style.cssText = 'display:flex;gap:8px;align-items:center;margin:8px 0;';
        const wtgBtn = this._button('P-V curves at the turbines', '#0b5ed7');
        const pocBtn = this._button('P-V curves at the connection point', '#6c757d');
        const pngBtn = this._button('Save image', '#198754');
        const pick = (lvl) => {
            this._pvLevel = lvl;
            wtgBtn.style.background = lvl === 'wtg' ? '#0b5ed7' : '#6c757d';
            pocBtn.style.background = lvl === 'poc' ? '#0b5ed7' : '#6c757d';
            this._drawPv();
        };
        wtgBtn.onclick = () => pick('wtg');
        pocBtn.onclick = () => pick('poc');
        pngBtn.onclick = () => this._savePng();
        [wtgBtn, pocBtn, pngBtn].forEach((b) => controls.appendChild(b));
        wrap.appendChild(controls);
        const host = document.createElement('div');
        host.style.cssText = 'border:1px solid #dee2e6;border-radius:8px;overflow:hidden;background:#fff;';
        const canvas = document.createElement('canvas');
        canvas.style.cssText = 'display:block;width:100%;height:auto;';
        host.appendChild(canvas);
        wrap.appendChild(host);
        this._canvas = canvas;
        return wrap;
    }

    _pvTitle() {
        return this._pvLevel === 'poc' ? 'P-V curves at the connection point' : 'P-V curves at the turbine terminals (plant aggregate)';
    }

    _drawPv() {
        const canvas = this._canvas;
        if (!canvas || !canvas.isConnected) return;
        const cssW = Math.max(520, canvas.parentElement.clientWidth || 900);
        const cssH = Math.round(Math.min(460, Math.max(320, cssW * 0.42)));
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        canvas.width = Math.round(cssW * dpr);
        canvas.height = Math.round(cssH * dpr);
        drawPvChart(canvas.getContext('2d'), canvas.width, canvas.height,
            this.results.voltage_sensitivity?.[this._pvLevel], this._pvTitle(), dpr);
    }

    _allocationHtml() {
        const a = this.results.allocation || {};
        const row = (p) => `<tr style="border-bottom:1px solid #f1f3f5;"><td style="padding:5px 8px;">${esc(p.label)}</td><td style="text-align:right;">${esc(p.bus)}</td>` +
            `<td style="text-align:right;">${p.rating_mva == null ? '—' : num(p.rating_mva, 0)}</td><td style="text-align:right;">${num(p.mscr, 1)}</td>` +
            `<td style="text-align:right;">${num(p.sg_mva, 0)}</td><td style="text-align:right;">${num(p.reduction_mva, 0)}</td>` +
            `<td style="text-align:right;font-weight:600;color:${p.afl_mva < 0 ? '#c92a2a' : '#212529'};">${num(p.afl_mva, 0)}</td></tr>`;
        const head = ['Plant', 'Bus', 'Rating [MVA]', 'MSCR', 'S"k without converters [MVA]', 'Used by converter plants [MVA]', 'Available fault level [MVA]'];
        return this._section('Fault level allocation',
            'Each converter-based plant uses up MSCR × its rating of the fault level; the rest is available for new plants (TB 671 6.6). ' +
            `With MSCR ${num(a.plant_mscr, 1)} the largest plant at the connection point is <strong>${num(a.max_capacity_mva, 0)} MVA</strong>` +
            (a.case ? ` (${esc(lcFirst(a.case))})` : '') +
            (a.limiting && a.limiting !== 'This plant (proposed)' ? `, limited by the fault level left at ${esc(a.limiting)}` : '') + `. ${a.ok === false ? '<span style="color:#c92a2a;font-weight:600;">This plant does not fit.</span>' : `Margin after this plant: ${num(a.margin_mva, 0)} MVA.`}`) +
            '<div style="font-weight:600;margin:6px 0 4px;">Before this plant</div>' + this._table(head, (a.before || []).map(row)) +
            '<div style="font-weight:600;margin:6px 0 4px;">With this plant</div>' + this._table(head, (a.after || []).map(row));
    }

    _rocofHtml() {
        const k = this.results.rocof || {};
        const needed = `Kinetic energy the synchronous system needs when ${num(k.delta_p_mw, 0)} MW is lost: ${num(k.k_needed_weak_mws, 0)} MW s to stay below 1 Hz/s, ` +
            `${num(k.k_needed_very_weak_mws, 0)} MW s to stay at or below 2 Hz/s, ${num(k.k_needed_withstand_mws, 0)} MW s for the ${num(k.withstand_hz_s, 1)} Hz/s the plant rides through.`;
        let text;
        if (Number.isFinite(k.rocof_hz_s)) {
            const cat = CATEGORY[k.category] || CATEGORY.strong;
            text = `Losing <strong>${num(k.delta_p_mw, 0)} MW</strong> with ${num(k.k_sys_mws, 0)} MW s of kinetic energy (${num(k.k_lost_mws, 0)} MW s lost with it) gives ` +
                `<strong style="color:${cat.colour};">${num(k.rocof_hz_s, 3)} Hz/s</strong> (${cat.text.toLowerCase()}). ` +
                `${k.withstand_ok ? 'The plant rides through it' : '<span style="color:#c92a2a;font-weight:600;">Above what the plant rides through</span>'} (${num(k.withstand_hz_s, 1)} Hz/s). ` + needed;
        } else {
            text = 'Enter the kinetic energy of the synchronous system in the dialog to calculate the RoCoF. ' + needed;
        }
        return this._section('Rate of change of frequency',
            'RoCoF = ΔP · f0 / (2 · (E_kin − E_lost)) (TB 671 7.1.6). Weak at 1 Hz/s and above, very weak above 2 Hz/s.') +
            `<div style="line-height:1.6;">${text}</div>`;
    }

    _condenserHtml() {
        const s = this.results.synchronous_condenser || {};
        const names = { very_weak: 'Out of "very weak"', weak: 'Out of "weak" (strong)' };
        const rows = (s.targets || []).map((t) => `<tr style="border-bottom:1px solid #f1f3f5;"><td style="padding:5px 8px;">${esc(names[t.target] || t.target)}</td>` +
            `<td style="text-align:right;">${num(t.poc_target, 1)} / ${num(t.mv_target, 1)} / ${num(t.wtg_target, 1)}</td>` +
            `<td style="text-align:right;font-weight:700;">${t.reachable === false ? 'not reachable' : num(t.required_mva, 1)}</td>` +
            `<td style="text-align:right;">${num(t.by_criterion?.poc, 1)} / ${num(t.by_criterion?.mv, 1)} / ${num(t.by_criterion?.wtg, 1)}</td>` +
            `<td style="text-align:right;">${num(t.after?.poc, 2)} / ${num(t.after?.mv, 2)} / ${num(t.after?.wtg, 2)}</td>` +
            `<td style="text-align:right;">${num(t.inertia_mws, 0)}</td></tr>`);
        return this._section('Synchronous condenser',
            `A synchronous condenser adds fault level without adding converter power (TB 671 7.3). Connected at ${esc(s.bus)}, x"d ${num(s.xd_pu, 2)} p.u., transformer ${num(s.xt_pu, 2)} p.u., H ${num(s.h_s, 1)} s. ` +
            `Sized on the intact minimum case and the worst outages. Now: PoC ${num(s.now?.poc, 2)}, MV ${num(s.now?.mv, 2)}, turbines ${num(s.now?.wtg, 2)}. ` +
            '— means a condenser at this bus cannot reach that limit (the impedance between them caps its contribution).') +
            this._table(['Target', 'Limits PoC / MV / turbine', 'Rating needed [MVA]', 'Per criterion PoC / MV / turbine [MVA]', 'After: PoC / MV / turbine', 'Inertia added [MW s]'], rows);
    }

    // ------------------------------------------------------------------ export
    _fileStem() {
        return 'electrisim_weak_grid_connection_' + new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5);
    }

    _savePng() {
        const c = document.createElement('canvas');
        c.width = 1920;
        c.height = 1000;
        drawPvChart(c.getContext('2d'), c.width, c.height, this.results.voltage_sensitivity?.[this._pvLevel], this._pvTitle(), 1.8);
        c.toBlob((blob) => {
            if (!blob) return;
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = this._fileStem() + '_pv.png';
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 1000);
        });
    }

    _downloadCsv() {
        const r = this.results;
        const q = (v) => {
            const s = v == null ? '' : String(v);
            return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
        };
        const lines = [];
        const c = this._cls();
        lines.push('Weak Grid Connection (CIGRE TB 671)');
        lines.push(['Category', c.category, 'Governing', c.governing?.level, c.governing?.value, c.governing?.case].map(q).join(','));
        lines.push('');
        lines.push(['Case', 'IEC case', 'PoC Sk [MVA]', 'SCR PoC', 'X/R', 'MV Sk tied [MVA]', 'CSCR', 'ESCR MV min', 'ESCR turbine min', 'WSCR TB 671', 'WSCR-MW NERC', 'WSCR-MVA NERC', 'WSCR-MW MV', 'P max for WSCR [MW]', 'Category'].join(','));
        (r.cases || []).forEach((cs) => lines.push([cs.label, cs.case, cs.poc_sk_mva, cs.poc_scr, cs.x_over_r, cs.mv_composite_sk_mva, cs.cscr, cs.mv_escr_min, cs.wtg_escr_min, cs.wscr, cs.nerc_wscr_mw, cs.nerc_wscr_mva, cs.nerc_wscr_mv, cs.nerc_p_max_mw, cs.category].map(q).join(',')));
        if (r.nerc) {
            lines.push('');
            lines.push(['NERC weighted SCR reference', r.nerc.limit, 'OK', r.nerc.ok].map(q).join(','));
            lines.push(['Equipment', 'Type', 'Bus', 'Sk without converters [MVA]', 'P [MW]', 'Rating [MVA]'].join(','));
            (r.nerc.groups || []).forEach((g) => lines.push([g.label, g.kind, g.bus, g.sk_mva, g.p_mw, g.s_mva].map(q).join(',')));
        }
        if (r.wecc) {
            const w = r.wecc;
            lines.push('');
            lines.push(['WECC equivalent of the collector system', w.mode, 'Turbines', w.units_detailed, 'Equivalents', (w.groups || []).length].map(q).join(','));
            lines.push(['Equivalent', 'Turbines', 'P [MW]', 'Q [Mvar]', 'S [MVA]', 'Vn [kV]', 'R [ohm]', 'X [ohm]', 'B [uS]', 'R [pu 100 MVA]', 'X [pu 100 MVA]', 'B [pu 100 MVA]',
                'Trafo S [MVA]', 'Trafo vk [%]', 'Trafo vkr [%]', 'Trafo pfe [kW]', 'Trafo i0 [%]',
                'Losses detailed [MW]', 'Losses equivalent [MW]', 'Q detailed [Mvar]', 'Q equivalent [Mvar]', 'V turbines min [pu]', 'V turbines mean [pu]', 'V turbines max [pu]', 'V equivalent [pu]'].join(','));
            (w.groups || []).forEach((g) => {
                const t = g.trafo || {};
                const c = g.comparison || {};
                lines.push([g.label, g.units, g.p_mw, g.q_mvar, g.sn_mva, g.vn_kv, g.r_ohm, g.x_ohm, g.b_us, g.r_pu_100, g.x_pu_100, g.b_pu_100,
                    t.sn_mva, t.vk_percent, t.vkr_percent, t.pfe_kw, t.i0_percent,
                    c.loss_detailed_mw, c.loss_equivalent_mw, c.q_detailed_mvar, c.q_equivalent_mvar, c.v_min_pu, c.v_mean_pu, c.v_max_pu, c.v_equivalent_pu].map(q).join(','));
            });
            if (w.indices?.rows) {
                lines.push(['Index', 'Detailed', 'WECC equivalent'].join(','));
                w.indices.rows.forEach((row) => lines.push([row.label, row.detailed, row.equivalent].map(q).join(',')));
            }
        }
        if (r.small_signal) {
            const s = r.small_signal;
            const cfgs = s.configs || [];
            lines.push('');
            lines.push(['Small-signal screening (CIGRE TB 928)', 'Screening SCR', s.scr_check, 'Damping target [%]', s.target_zeta_percent, 'PLL [Hz]', s.control?.pll_hz, 'Turbine control', s.control?.q_mode].map(q).join(','));
            lines.push(['Configuration', 'Status', 'Least damped or growing mode f [Hz]', 'Damping [%]', 'Controls', 'Stable from SCR', 'Damping target from SCR', 'Summary'].join(','));
            cfgs.forEach((c) => {
                const w = (c.status === 'unstable' && c.at_check?.unstable_mode) || c.at_check?.worst || {};
                const lim = (x) => (x ? (x.holds ? (x.below_sweep ? 'below sweep' : x.scr_low) : x.scr_needed) : '');
                lines.push([c.label, c.status, w.f_hz, w.zeta_percent, w.text, lim(c.stability), lim(c.damping), c.sentence].map(q).join(','));
            });
            lines.push(['SCR'].concat(cfgs.map((c) => `Damping ${c.label} [%]`), cfgs.map((c) => `Stable ${c.label}`)).map(q).join(','));
            (s.scr || []).forEach((x, i) => lines.push([x].concat(cfgs.map((c) => (c.min_zeta_percent || [])[i]), cfgs.map((c) => (c.stable || [])[i])).map(q).join(',')));
            if (s.gfm_rating) {
                const g = s.gfm_rating;
                lines.push([(g.statcoms || 1) > 1 ? `Total grid-forming STATCOM rating, ${g.statcoms} STATCOMs [MVA]` : 'Grid-forming STATCOM rating [MVA]', `Damping at SCR ${g.scr} [%]`, 'Stable'].map(q).join(','));
                (g.ratings_mva || []).forEach((x, i) => lines.push([x, (g.min_zeta_percent || [])[i], (g.stable || [])[i]].map(q).join(',')));
                lines.push(['Stable from [MVA]', g.stable_from_mva, 'Damping target from [MVA]', g.target_from_mva].map(q).join(','));
            }
        }
        lines.push('');
        lines.push(['Unit', 'MV collector', 'Rating [MW]', 'Sk at terminal [MVA]', 'SCR alone', 'Plant seen [MW]', 'ESCR', 'Above minimum'].join(','));
        (r.turbines || []).forEach((u) => lines.push([u.name, u.collector, u.rating_mw, u.sk_mva, u.scr_alone, u.shared_mw, u.escr, u.ok].map(q).join(',')));
        lines.push('');
        lines.push(['Priority', 'Study', 'Why', 'Reference'].join(','));
        (r.study_plan || []).forEach((p) => lines.push([p.priority, p.study, p.why, p.ref || ('TB 671 ' + (p.tb || ''))].map(q).join(',')));
        const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = this._fileStem() + '.csv';
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }
}

globalThis.WeakGridConnectionResultsDialog = WeakGridConnectionResultsDialog;
