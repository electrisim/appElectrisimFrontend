// GridFormingEmtResultsDialog.js - results of the Grid-Forming STATCOM EMT Test: checks and time-domain charts
import { attachBackdropCloseHandler } from '../utils/dialogStyles.js?v=bf7e8bca51';

const MODE = {
    gfm: { label: 'Grid forming (VSM + supercapacitors)', short: 'Grid forming', colour: '#0b5ed7' },
    gfl: { label: 'Grid following (no storage)', short: 'Grid following', colour: '#e8590c' }
};
const GRID_COLOUR = '#495057';
const PHASE_COLOURS = ['#c2410c', '#1d4ed8', '#15803d'];
const STATUS = {
    ok: { text: 'Covered', colour: '#198754' },
    check: { text: 'Check', colour: '#c92a2a' },
    plant: { text: 'Plant control', colour: '#0b7285' },
    info: { text: 'Note', colour: '#6c757d' }
};
const SET_NAMES = {
    pse_island: 'TSO, 1st set of requirements: island operation, no grid forming',
    pse_grid_forming: 'TSO, 2nd set of requirements: grid-forming STATCOM',
    custom: 'Custom'
};

function num(v, digits = 1) {
    if (v == null || !Number.isFinite(Number(v))) return '—';
    let x = Number(v);
    if (Math.abs(x) < 0.5 * Math.pow(10, -digits)) x = 0;
    return x.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

function niceStep(span, target) {
    const raw = (span || 1) / Math.max(1, target);
    const pow = Math.pow(10, Math.floor(Math.log10(raw)));
    const f = raw / pow;
    return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * pow;
}

/** Time window that shows the event best. */
function eventWindow(ev, series) {
    const all = Object.values(series).filter(Boolean);
    const tEnd = Math.max(...all.map((s) => (s.t && s.t.length ? s.t[s.t.length - 1] : 0)), 1);
    if (ev.kind === 'phase_jump') return [0.2, Math.min(tEnd, 1.8)];
    if (ev.kind === 'dip') return [0.2, Math.min(tEnd, 0.3 + (ev.duration_s || 0.15) + 0.85)];
    return [0, tEnd];
}

/** Stacked panels on one time axis. Each series carries its own time array. */
function drawPanels(ctx, W, H, spec, u) {
    const font = (px, weight = 400) => `${weight} ${Math.round(px * u)}px -apple-system, "Segoe UI", Arial, sans-serif`;
    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);
    const left = 78 * u;
    const right = W - 22 * u;
    let top = 14 * u;
    if (spec.title) {
        ctx.fillStyle = '#12263a';
        ctx.font = font(15, 700);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(spec.title, left, top);
        top += 24 * u;
    }
    // legend
    let lx = left;
    ctx.font = font(12);
    ctx.textBaseline = 'middle';
    (spec.legend || []).forEach((item) => {
        ctx.strokeStyle = item.colour;
        ctx.lineWidth = Math.max(1, 3 * u);
        ctx.save();
        if (item.dash) ctx.setLineDash([6 * u, 4 * u]);
        ctx.beginPath(); ctx.moveTo(lx, top + 7 * u); ctx.lineTo(lx + 22 * u, top + 7 * u); ctx.stroke();
        ctx.restore();
        ctx.fillStyle = '#33475b';
        ctx.textAlign = 'left';
        ctx.fillText(item.label, lx + 28 * u, top + 7 * u);
        lx += 28 * u + ctx.measureText(item.label).width + 22 * u;
    });
    top += 24 * u;
    const bottom = H - 44 * u;
    const gap = 18 * u;
    const plotW = right - left;
    const panels = spec.panels;
    const total = bottom - top - gap * (panels.length - 1);
    const weights = panels.map((p) => p.weight || 1);
    const wsum = weights.reduce((a, b) => a + b, 0);
    const [t0, t1] = spec.window;
    const X = (x) => left + ((x - t0) / ((t1 - t0) || 1)) * plotW;

    let y0 = top;
    panels.forEach((panel, pi) => {
        const h = total * weights[pi] / wsum;
        let lo = Infinity;
        let hi = -Infinity;
        panel.series.forEach((s) => {
            (s.y || []).forEach((v, i) => {
                const tt = s.t[i];
                if (tt < t0 || tt > t1 || !Number.isFinite(v)) return;
                if (v < lo) lo = v;
                if (v > hi) hi = v;
            });
        });
        (panel.lines || []).forEach((l) => { if (Number.isFinite(l.y)) { lo = Math.min(lo, l.y); hi = Math.max(hi, l.y); } });
        if (panel.zero) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }
        if (!Number.isFinite(lo)) { lo = 0; hi = 1; }
        if (hi - lo < (panel.minSpan || 1e-6)) {
            const mid = 0.5 * (hi + lo);
            lo = mid - (panel.minSpan || 1) / 2;
            hi = mid + (panel.minSpan || 1) / 2;
        }
        const pad = (hi - lo) * 0.08;
        lo -= pad; hi += pad * 3.4;
        const step = niceStep(hi - lo, 4);
        const Y = (v) => y0 + h - ((v - lo) / (hi - lo)) * h;

        ctx.strokeStyle = '#e6eaee';
        ctx.lineWidth = Math.max(1, u);
        ctx.fillStyle = '#5c6b7a';
        ctx.font = font(11.5);
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        const dec = step < 0.01 ? 3 : step < 0.1 ? 2 : step < 1 ? 1 : 0;
        for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) {
            ctx.beginPath(); ctx.moveTo(left, Y(v)); ctx.lineTo(right, Y(v)); ctx.stroke();
            ctx.fillText((Math.abs(v) < step / 1e6 ? 0 : v).toFixed(dec), left - 8 * u, Y(v));
        }
        ctx.strokeStyle = '#9aa7b4';
        ctx.strokeRect(left, y0, plotW, h);
        if (panel.zero && lo < 0 && hi > 0) {
            ctx.beginPath(); ctx.moveTo(left, Y(0)); ctx.lineTo(right, Y(0)); ctx.stroke();
        }
        (panel.lines || []).forEach((l) => {
            if (!Number.isFinite(l.y)) return;
            ctx.save();
            ctx.setLineDash([6 * u, 5 * u]);
            ctx.strokeStyle = l.colour;
            ctx.lineWidth = Math.max(1, 1.3 * u);
            ctx.beginPath(); ctx.moveTo(left, Y(l.y)); ctx.lineTo(right, Y(l.y)); ctx.stroke();
            ctx.restore();
            if (l.label) {
                ctx.fillStyle = l.colour;
                ctx.font = font(11);
                ctx.textAlign = 'right';
                ctx.textBaseline = 'bottom';
                ctx.fillText(l.label, right - 6 * u, Y(l.y) - 2 * u);
            }
        });
        ctx.save();
        ctx.beginPath(); ctx.rect(left, y0, plotW, h); ctx.clip();
        panel.series.forEach((s) => {
            ctx.strokeStyle = s.colour;
            ctx.lineWidth = Math.max(1, (s.width || 1.8) * u);
            ctx.lineJoin = 'round';
            if (s.dash) ctx.setLineDash([6 * u, 4 * u]); else ctx.setLineDash([]);
            ctx.beginPath();
            let started = false;
            (s.y || []).forEach((v, i) => {
                const tt = s.t[i];
                if (tt < t0 - 0.05 * (t1 - t0) || tt > t1 + 0.05 * (t1 - t0) || !Number.isFinite(v)) return;
                if (started) ctx.lineTo(X(tt), Y(v)); else { ctx.moveTo(X(tt), Y(v)); started = true; }
            });
            ctx.stroke();
        });
        ctx.restore();
        ctx.fillStyle = '#33475b';
        ctx.font = font(12, 600);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(panel.title, left + 8 * u, y0 + 5 * u);
        y0 += h + gap;
    });

    const span = t1 - t0;
    const xStep = niceStep(span, 9);
    ctx.fillStyle = '#5c6b7a';
    ctx.font = font(12);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const xd = xStep < 0.1 ? 2 : xStep < 1 ? 1 : 0;
    for (let x = Math.ceil(t0 / xStep) * xStep; x <= t1 + 1e-9; x += xStep) {
        ctx.fillText(x.toFixed(xd), X(x), bottom + 6 * u);
    }
    ctx.fillStyle = '#33475b';
    ctx.font = font(12, 600);
    ctx.fillText('Time [s]', left + plotW / 2, bottom + 24 * u);
    ctx.restore();
}

/** Chart of one event: frequency, active and reactive power, current, bank voltage (or the phase currents). */
export function drawEmtEventChart(ctx, W, H, results, eventKey, view = 'rms', u = 1, withTitle = false) {
    const ev = (results.events || []).find((e) => e.key === eventKey);
    if (!ev) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); return; }
    const modes = Object.keys(ev.modes || {});
    const series = {};
    modes.forEach((m) => { series[m] = ev.modes[m].series; });
    const st = results.statcom || {};
    const title = withTitle ? `${ev.label} — ${st.name || 'STATCOM'}, ${num(st.rating_mva, 0)} MVA at ${num(st.vn_kv, 0)} kV` : '';

    if (view === 'abc') {
        const panels = [];
        modes.forEach((m) => {
            const abc = ev.modes[m].abc;
            if (!abc) return;
            const lim = abc.i_limit_ka;
            panels.push({
                title: `${MODE[m].label}: phase currents [kA]`,
                series: ['ia_ka', 'ib_ka', 'ic_ka'].map((k, i) => ({ t: abc.t, y: abc[k], colour: PHASE_COLOURS[i], width: 1.5 })),
                lines: Number.isFinite(lim) ? [{ y: lim, colour: '#c92a2a', label: 'current limit (peak)' }, { y: -lim, colour: '#c92a2a' }] : [],
                zero: true
            });
        });
        const ts = modes.map((m) => ev.modes[m].abc).filter(Boolean);
        const t0 = Math.min(...ts.map((a) => a.t[0]));
        const t1 = Math.max(...ts.map((a) => a.t[a.t.length - 1]));
        drawPanels(ctx, W, H, {
            title,
            legend: [{ label: 'Phase a', colour: PHASE_COLOURS[0] }, { label: 'Phase b', colour: PHASE_COLOURS[1] }, { label: 'Phase c', colour: PHASE_COLOURS[2] }],
            panels, window: [t0, t1]
        }, u);
        return;
    }

    const legend = [{ label: 'Grid', colour: GRID_COLOUR, dash: true }].concat(modes.map((m) => ({ label: MODE[m].label, colour: MODE[m].colour })));
    const modeSeries = (key, scale = 1) => modes.map((m) => ({
        t: series[m].t, y: scale === 1 ? series[m][key] : series[m][key].map((v) => v * scale), colour: MODE[m].colour, width: 1.9
    }));
    const firstMode = modes[0];
    const panels = [
        {
            title: 'Frequency [Hz]  (grid, and the unit: VSM or PLL)',
            series: [{ t: series[firstMode].t, y: series[firstMode].f_grid_hz, colour: GRID_COLOUR, width: 1.6, dash: true }].concat(modeSeries('f_unit_hz')),
            minSpan: 0.02, weight: 0.9
        },
        { title: 'Active power [MW]  (+ into the grid)', series: modeSeries('p_mw'), zero: true, minSpan: 2, weight: 1.25 },
        { title: 'Reactive power [Mvar]  (+ capacitive)', series: modeSeries('q_mvar'), zero: true, minSpan: 2, weight: 1 },
        {
            title: 'Converter current [p.u. of the rating]', series: modeSeries('i_pu'), minSpan: 0.05,
            lines: [{ y: st.i_max_pu, colour: '#c92a2a', label: 'current limit' }], weight: 0.9
        }
    ];
    if (series.gfm && series.gfm.v_bank_v) {
        const b = results.bank || {};
        panels.push({
            title: 'Supercapacitor bank voltage [V]  (end of life)',
            series: [{ t: series.gfm.t, y: series.gfm.v_bank_v, colour: '#0b7285', width: 2 }],
            lines: [{ y: b.v_max, colour: '#d39e00', label: 'highest' }, { y: b.v_min, colour: '#d39e00', label: 'lowest working' }],
            minSpan: 10, weight: 1
        });
        legend.push({ label: 'Bank voltage', colour: '#0b7285' });
    }
    drawPanels(ctx, W, H, { title, legend, panels, window: eventWindow(ev, series) }, u);
}

const METRIC_ROWS = {
    phase_jump: [
        ['p_first_cycle_mw', 'Active power in the first cycle [MW]', 1],
        ['p_peak_mw', 'Peak active power [MW]', 1],
        ['t_peak_ms', 'Time to the peak [ms]', 0],
        ['p_quasi_static_mw', 'Instant value E·V·sin(Δθ)/X [MW]', 1],
        ['p_sizing_mw', 'Phase-jump power of the sizing [MW]', 1],
        ['i_peak_pu', 'Peak current [p.u.]', 2]
    ],
    rocof: [
        ['p_inertia_ramp_mw', 'Inertial power during the ramp [MW]', 1],
        ['p_expected_mw', '2·H·S·RoCoF/f0 [MW]', 1],
        ['p_pod_ramp_mw', 'Added by the oscillation damping [MW]', 1],
        ['p_peak_mw', 'Peak active power [MW]', 1],
        ['f_track_hz', 'Largest frequency difference unit − grid during the ramp [Hz]', 3],
        ['i_peak_pu', 'Peak current [p.u.]', 2],
        ['limited_in_ramp_s', 'Time at the current limit during the ramp [s]', 2],
        ['energy_delivered_mj', 'Energy delivered [MJ]', 1],
        ['energy_absorbed_mj', 'Energy absorbed [MJ]', 1],
        ['bank_v_low', 'Bank voltage, lowest [V]', 0],
        ['bank_v_high', 'Bank voltage, highest [V]', 0],
        ['cell_current_peak_a', 'Cell current, peak [A]', 0]
    ],
    oscillation: [
        ['damping_power_mw', 'Damping power, in phase opposition to the frequency [± MW]', 1],
        ['d_equivalent_mw_per_hz', 'Damping [MW/Hz]', 0],
        ['p_amplitude_mw', 'Active power amplitude [± MW]', 1],
        ['bank_v_low', 'Bank voltage, lowest [V]', 0],
        ['bank_v_high', 'Bank voltage, highest [V]', 0]
    ],
    dip: [
        ['v_dip_pu', 'Bus voltage in the dip [p.u.]', 3],
        ['q_dip_mvar', 'Reactive power in the dip [Mvar]', 1],
        ['iq_dip_pu', 'Reactive current in the dip [p.u.]', 2],
        ['i_dip_pu', 'Current in the dip [p.u.]', 2],
        ['i_peak_dip_pu', 'Peak current [p.u.]', 2],
        ['f_dev_max_hz', 'Largest frequency deviation of the unit after the dip [Hz]', 3],
        ['v_end_pu', 'Bus voltage at the end [p.u.]', 3],
        ['vdc_low_pu', 'DC-link voltage, lowest [p.u.]', 3],
        ['vdc_high_pu', 'DC-link voltage, highest [p.u.]', 3]
    ]
};
METRIC_ROWS.design = METRIC_ROWS.rocof;

export class GridFormingEmtResultsDialog {
    constructor(results) {
        this.results = results || {};
        this._event = (this.results.events || [])[0]?.key || '';
        this._view = 'rms';
    }

    _escape(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }

    _button(text, colour) {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = text;
        b.style.cssText = `padding:7px 13px;background:${colour};color:#fff;border:none;border-radius:6px;cursor:pointer;font-size:12.5px;font-weight:500;`;
        return b;
    }

    show() {
        const r = this.results;
        const overlay = document.createElement('div');
        overlay.className = 'grid-forming-emt-results-overlay';
        overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.55);z-index:10000;display:flex;align-items:center;justify-content:center;padding:16px;';
        const box = document.createElement('div');
        box.style.cssText = "background:#fff;border-radius:10px;box-shadow:0 8px 32px rgba(0,0,0,0.28);max-width:1200px;width:100%;max-height:94vh;display:flex;flex-direction:column;overflow:hidden;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;color:#212529;";

        const header = document.createElement('div');
        header.style.cssText = 'padding:16px 24px;border-bottom:1px solid #e9ecef;display:flex;align-items:center;justify-content:space-between;flex-shrink:0;';
        const h = document.createElement('h2');
        h.textContent = 'Grid-Forming STATCOM EMT Test';
        h.style.cssText = 'margin:0;font-size:18px;font-weight:700;';
        const close = document.createElement('button');
        close.textContent = '×';
        close.title = 'Close';
        close.style.cssText = 'border:none;background:transparent;font-size:24px;line-height:1;cursor:pointer;color:#6c757d;padding:0 4px;';
        const closeAll = () => {
            if (this._resizeHandler) window.removeEventListener('resize', this._resizeHandler);
            overlay.remove();
        };
        close.onclick = closeAll;
        header.appendChild(h);
        header.appendChild(close);
        box.appendChild(header);

        const body = document.createElement('div');
        body.style.cssText = 'flex:1;overflow-y:auto;padding:18px 24px;';
        box.appendChild(body);

        body.appendChild(this._buildVerdict());
        body.appendChild(this._buildTiles());
        (r.warnings || []).forEach((w) => {
            const d = document.createElement('div');
            d.style.cssText = 'padding:8px 12px;margin-bottom:10px;border-radius:8px;background:#fff3cd;border:1px solid #ffecb5;color:#664d03;font-size:12px;line-height:1.5;';
            d.textContent = String(w);
            body.appendChild(d);
        });
        if ((r.checks || []).length) body.appendChild(this._buildChecks());

        // event picker
        const picker = document.createElement('div');
        picker.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:14px 0 8px;';
        const evButtons = new Map();
        (r.events || []).forEach((ev) => {
            const b = this._button(ev.label, '#6c757d');
            b.onclick = () => this._pick(ev.key);
            evButtons.set(ev.key, b);
            picker.appendChild(b);
        });
        body.appendChild(picker);
        this._evButtons = evButtons;

        const controls = document.createElement('div');
        controls.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:0 0 8px;';
        const rmsBtn = this._button('Power, current and frequency', '#0b5ed7');
        const abcBtn = this._button('Phase currents (EMT waveforms)', '#6c757d');
        const pngBtn = this._button('Save image', '#198754');
        const csvBtn = this._button('Download CSV', '#6c757d');
        [rmsBtn, abcBtn, pngBtn, csvBtn].forEach((el) => controls.appendChild(el));
        body.appendChild(controls);
        this._rmsBtn = rmsBtn;
        this._abcBtn = abcBtn;

        const wrap = document.createElement('div');
        wrap.style.cssText = 'border:1px solid #dee2e6;border-radius:8px;overflow:hidden;background:#fff;';
        const canvas = document.createElement('canvas');
        canvas.style.cssText = 'display:block;width:100%;height:auto;';
        wrap.appendChild(canvas);
        body.appendChild(wrap);
        this._canvas = canvas;

        this._metrics = document.createElement('div');
        body.appendChild(this._metrics);
        body.appendChild(this._buildModelTable());
        if (r.small_signal && Object.keys(r.small_signal).length) body.appendChild(this._buildSmallSignal());

        const notes = document.createElement('div');
        notes.style.cssText = 'font-size:12px;color:#6c757d;line-height:1.55;margin-top:10px;';
        notes.innerHTML = (r.notes || []).map((n) => `<div>• ${this._escape(n)}</div>`).join('');
        body.appendChild(notes);

        const footer = document.createElement('div');
        footer.style.cssText = 'padding:12px 24px;border-top:1px solid #e9ecef;display:flex;justify-content:flex-end;gap:8px;flex-shrink:0;background:#fafbfc;';
        const closeBtn = this._button('Close', '#007bff');
        closeBtn.onclick = closeAll;
        footer.appendChild(closeBtn);
        box.appendChild(footer);

        overlay.appendChild(box);
        attachBackdropCloseHandler(overlay, box, closeAll);
        document.body.appendChild(overlay);

        rmsBtn.onclick = () => { this._view = 'rms'; this._refresh(); };
        abcBtn.onclick = () => { this._view = 'abc'; this._refresh(); };
        pngBtn.onclick = () => this._savePng();
        csvBtn.onclick = () => this._downloadCsv();
        this._resizeHandler = () => this._drawScreen();
        window.addEventListener('resize', this._resizeHandler);
        this._pick(this._event);
    }

    _currentEvent() {
        return (this.results.events || []).find((e) => e.key === this._event);
    }

    _hasAbc(ev) {
        return !!ev && Object.values(ev.modes || {}).some((m) => m.abc && (m.abc.t || []).length);
    }

    _pick(key) {
        this._event = key;
        if (!this._hasAbc(this._currentEvent())) this._view = 'rms';
        this._refresh();
    }

    _refresh() {
        const ev = this._currentEvent();
        (this._evButtons || new Map()).forEach((b, key) => { b.style.background = key === this._event ? '#0b5ed7' : '#6c757d'; });
        const abc = this._hasAbc(ev);
        this._abcBtn.style.display = abc ? '' : 'none';
        this._rmsBtn.style.background = this._view === 'rms' ? '#0b5ed7' : '#6c757d';
        this._abcBtn.style.background = this._view === 'abc' ? '#0b5ed7' : '#6c757d';
        this._drawScreen();
        this._metrics.innerHTML = '';
        if (ev) this._metrics.appendChild(this._buildMetricTable(ev));
    }

    _drawScreen() {
        const canvas = this._canvas;
        if (!canvas || !canvas.parentElement) return;
        const cssW = Math.max(520, canvas.parentElement.clientWidth || 960);
        const panels = this._view === 'abc' ? 2 : (this.results.bank ? 5 : 4);
        const cssH = Math.round(Math.min(860, Math.max(480, 150 + panels * 118)));
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        canvas.width = Math.round(cssW * dpr);
        canvas.height = Math.round(cssH * dpr);
        drawEmtEventChart(canvas.getContext('2d'), canvas.width, canvas.height, this.results, this._event, this._view, dpr, false);
    }

    _fileStem() {
        return 'electrisim_grid_forming_emt_' + new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5);
    }

    _savePng() {
        const c = document.createElement('canvas');
        c.width = 1920;
        c.height = 1080;
        drawEmtEventChart(c.getContext('2d'), c.width, c.height, this.results, this._event, this._view, 1.45, true);
        const a = document.createElement('a');
        a.href = c.toDataURL('image/png');
        a.download = `${this._fileStem()}_${this._event}_${this._view}.png`;
        document.body.appendChild(a);
        a.click();
        a.remove();
    }

    _downloadCsv() {
        const ev = this._currentEvent();
        if (!ev) return;
        const csv = (v) => {
            const s = v == null ? '' : String(v);
            return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
        };
        const rows = [['Electrisim Grid-Forming STATCOM EMT Test'], ['Event', ev.label], []];
        Object.entries(ev.modes || {}).forEach(([mode, block]) => {
            rows.push([MODE[mode]?.label || mode]);
            Object.entries(block.metrics || {}).forEach(([k, v]) => rows.push([k, v]));
            const s = block.series || {};
            const keys = ['t', 'f_grid_hz', 'f_unit_hz', 'p_mw', 'q_mvar', 'i_pu', 'v_pu', 'v_bank_v', 'v_dc_pu'].filter((k) => Array.isArray(s[k]));
            rows.push([]);
            rows.push(keys);
            (s.t || []).forEach((_, i) => rows.push(keys.map((k) => s[k][i])));
            if (block.abc) {
                rows.push([]);
                rows.push(['t', 'ia_ka', 'ib_ka', 'ic_ka']);
                block.abc.t.forEach((t, i) => rows.push([t, block.abc.ia_ka[i], block.abc.ib_ka[i], block.abc.ic_ka[i]]));
            }
            rows.push([]);
        });
        const blob = new Blob([rows.map((row) => row.map(csv).join(',')).join('\n')], { type: 'text/csv;charset=utf-8;' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `${this._fileStem()}_${ev.key}.csv`;
        document.body.appendChild(a);
        a.click();
        a.remove();
    }

    _buildVerdict() {
        const r = this.results;
        const checks = (r.checks || []).filter((c) => c.status === 'ok' || c.status === 'check');
        const failed = checks.filter((c) => c.status === 'check');
        const gfm = r.primary === 'gfm';
        const d = document.createElement('div');
        d.style.cssText = `padding:12px 16px;margin-bottom:14px;border-radius:8px;border-left:6px solid ${failed.length ? '#c92a2a' : '#198754'};background:#f8f9fa;font-size:14px;line-height:1.55;`;
        const what = gfm
            ? `Grid forming (virtual synchronous machine) with the supercapacitor bank of the sizing at end of life`
            : 'Grid following STATCOM, no energy storage';
        d.innerHTML = `<strong>${this._escape(what)}.</strong> ` +
            (failed.length
                ? `${failed.length} of ${checks.length} checks need attention.`
                : `All ${checks.length} time-domain checks are covered.`) +
            `<div style="font-size:12px;color:#6c757d;margin-top:2px;">Requirement set: ${this._escape(SET_NAMES[r.requirement_set] || r.requirement_set || 'Custom')}</div>`;
        return d;
    }

    _buildTiles() {
        const r = this.results;
        const s = r.statcom || {};
        const g = r.grid || {};
        const cg = r.control?.gfm;
        const b = r.sizing?.bank;
        const tiles = [
            ['Converter', `${num(s.rating_mva, 0)} MVA`, `current limit ${num(s.i_max_pu, 2)} p.u., ${num(s.vn_kv, 0)} kV`],
            ['Grid at the STATCOM bus', `SCR ${num(g.scr, 1)}`, `S"k ${num(g.sk_mva, 0)} MVA (${g.case === 'scr' ? 'entered' : g.case === 'min' ? 'minimum' : 'maximum'}), X/R ${num(g.xr, 1)}`],
            ['Before the event', `${num(s.q0_mvar, 0)} Mvar`, `bus ${num(s.v0_pu, 3)} p.u.`]
        ];
        if (cg) tiles.push(['Grid-forming control', `H ${num(cg.h_s, 2)} s`, `${num(cg.h_plant_s, 2)} s on the plant, swing mode ${num(cg.swing_hz, 2)} Hz`]);
        if (b) tiles.push(['Supercapacitor bank', `${num(b.cells_total, 0)} cells`, `${b.cells_series} × ${num(b.strings, 0)}, ${num(b.capacitance_eol_f, 0)} F at end of life`]);
        else tiles.push(['Supercapacitor bank', 'None', 'the sizing asks for no stored energy']);
        const wrap = document.createElement('div');
        wrap.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;margin-bottom:14px;';
        tiles.forEach(([label, value, sub]) => {
            const t = document.createElement('div');
            t.style.cssText = 'border:1px solid #e9ecef;border-radius:8px;padding:10px 12px;background:#fff;';
            t.innerHTML = `<div style="font-size:11px;color:#6c757d;text-transform:uppercase;letter-spacing:.03em;">${this._escape(label)}</div>` +
                `<div style="font-size:19px;font-weight:700;margin:2px 0;">${this._escape(value)}</div>` +
                `<div style="font-size:11.5px;color:#495057;">${this._escape(sub)}</div>`;
            wrap.appendChild(t);
        });
        return wrap;
    }

    _table(headers, rows) {
        const table = document.createElement('table');
        table.style.cssText = 'width:100%;border-collapse:collapse;font-size:12.5px;margin:6px 0 14px;';
        const head = document.createElement('tr');
        headers.forEach((hd) => {
            const th = document.createElement('th');
            th.textContent = hd;
            th.style.cssText = 'text-align:left;padding:7px 8px;background:#f1f3f5;border-bottom:2px solid #dee2e6;font-weight:600;';
            head.appendChild(th);
        });
        table.appendChild(head);
        rows.forEach((cells) => {
            const tr = document.createElement('tr');
            cells.forEach((c) => {
                const td = document.createElement('td');
                td.style.cssText = 'padding:7px 8px;border-bottom:1px solid #e9ecef;vertical-align:top;line-height:1.45;';
                if (c instanceof HTMLElement) td.appendChild(c); else td.textContent = c == null ? '—' : String(c);
                tr.appendChild(td);
            });
            table.appendChild(tr);
        });
        return table;
    }

    _buildChecks() {
        const r = this.results;
        const showGfm = (r.modes || []).includes('gfm');
        const showGfl = (r.modes || []).includes('gfl');
        const headers = ['Topic', 'Requirement'];
        if (showGfm) headers.push(MODE.gfm.label);
        if (showGfl) headers.push(MODE.gfl.label);
        headers.push('Status');
        const rows = (r.checks || []).map((c) => {
            const st = STATUS[c.status] || STATUS.info;
            const badge = document.createElement('span');
            badge.textContent = st.text;
            badge.style.cssText = `display:inline-block;padding:2px 8px;border-radius:10px;background:${st.colour};color:#fff;font-size:11px;font-weight:600;white-space:nowrap;`;
            const row = [c.item, c.requirement];
            if (showGfm) row.push(c.gfm || '—');
            if (showGfl) row.push(c.gfl || '—');
            row.push(badge);
            return row;
        });
        const wrap = document.createElement('div');
        const title = document.createElement('div');
        title.textContent = 'Requirements in the time domain';
        title.style.cssText = 'font-weight:700;font-size:14px;margin-top:4px;';
        wrap.appendChild(title);
        wrap.appendChild(this._table(headers, rows));
        return wrap;
    }

    _buildMetricTable(ev) {
        const modes = Object.keys(ev.modes || {});
        const list = METRIC_ROWS[ev.kind] || [];
        const rows = [];
        list.forEach(([key, label, digits]) => {
            if (!modes.some((m) => ev.modes[m].metrics?.[key] != null)) return;
            rows.push([label].concat(modes.map((m) => {
                const v = ev.modes[m].metrics?.[key];
                return v == null ? '—' : (typeof v === 'boolean' ? (v ? 'yes' : 'no') : num(v, digits));
            })));
        });
        rows.push(['Stays in step after the event'].concat(modes.map((m) => {
            const met = ev.modes[m].metrics || {};
            if (met.unstable_at_s != null) return `no (unstable at ${num(met.unstable_at_s, 2)} s)`;
            return met.stable === false ? 'no' : 'yes';
        })));
        const wrap = document.createElement('div');
        const title = document.createElement('div');
        title.textContent = `Results: ${ev.label}`;
        title.style.cssText = 'font-weight:700;font-size:14px;margin-top:14px;';
        wrap.appendChild(title);
        wrap.appendChild(this._table(['Quantity'].concat(modes.map((m) => MODE[m].label)), rows));
        return wrap;
    }

    /** Eigenvalues of the linearised STATCOM on this grid (TB 928) and the time step they set. */
    _buildSmallSignal() {
        const r = this.results;
        const step = (dt) => (dt == null ? '—' : dt < 1e-4 ? `${num(dt * 1e6, 1)} µs` : `${num(dt * 1e3, 2)} ms`);
        const rows = Object.entries(r.small_signal || {}).map(([mode, b]) => {
            const label = MODE[mode]?.label || mode;
            if (b.error) return [label, 'not calculated', b.error, '—'];
            const w = b.worst;
            const u = b.unstable_mode;
            const state = b.stable ? 'stable' : 'unstable';
            const modeText = !b.stable && u
                ? `${u.f_hz >= 0.05 ? num(u.f_hz, 1) + ' Hz' : 'non-oscillatory'}, growing: ${u.text}`
                : (w ? `${num(w.f_hz, 2)} Hz at ${num(w.zeta_percent, 1)} % damping: ${w.text}` : 'no oscillatory mode');
            let stepText = `${step(b.dt_fast_s)} (phase jump, dip), ${step(b.dt_slow_s)} (frequency events)`;
            if (b.step_mode) stepText += `; set by ${num(b.step_mode.f_hz, 0)} Hz at ${num(b.step_mode.zeta_percent, 1)} % (${b.step_mode.text})`;
            return [label, state, modeText, stepText];
        });
        const wrap = document.createElement('div');
        const title = document.createElement('div');
        title.textContent = 'Small-signal check (CIGRE TB 928)';
        title.style.cssText = 'font-weight:700;font-size:14px;margin-top:6px;';
        const sub = document.createElement('div');
        sub.textContent = 'Eigenvalues of the linearised STATCOM model on this grid at the operating point: the least damped mode and the controls in it. ' +
            'The network is solved exactly and the controls explicitly, so a lightly damped fast mode needs a smaller time step; the step comes from these eigenvalues.';
        sub.style.cssText = 'font-size:12px;color:#6c757d;margin:2px 0 4px;line-height:1.5;';
        wrap.appendChild(title);
        wrap.appendChild(sub);
        wrap.appendChild(this._table(['Control', 'Linear model', 'Least damped mode', 'Time step'], rows));
        return wrap;
    }

    _buildModelTable() {
        const r = this.results;
        const s = r.statcom || {};
        const g = r.grid || {};
        const cg = r.control?.gfm;
        const cl = r.control?.gfl || {};
        const bank = r.bank;
        // the sizing may run with a typed rating above the STATCOM in the diagram
        const diagram = Number(s.rating_diagram_mva);
        const ratingFrom = diagram > 0 && Math.abs(diagram - Number(s.rating_model_mva)) > 0.05
            ? `sizing ${num(s.rating_model_mva, 1)} MVA, STATCOM in the diagram ${num(diagram, 1)} MVA`
            : `model ${num(s.rating_model_mva, 1)} MVA`;
        const rows = [
            ['STATCOM', `${s.name || '—'} at ${s.bus || '—'} (${num(s.vn_kv, 0)} kV)`],
            ['Converter rating used', `${num(s.rating_mva, 1)} MVA (${ratingFrom}; the sizing asks for ${num(s.required_rating_mva, 1)} MVA)`],
            ['Coupling impedance', `${num(s.r_coupling_pu, 4)} + j${num(s.x_coupling_pu, 4)} p.u.`],
            ['Grid equivalent', `${num(g.r_pu, 4)} + j${num(g.x_pu, 4)} p.u. (SCR ${num(g.scr, 2)}, X/R ${num(g.xr, 1)})`]
        ];
        if (cg) {
            rows.push(['Virtual synchronous machine', `H ${num(cg.h_s, 2)} s on the converter (swing equation ${num(cg.h_virtual_s, 2)} s, the rest from the damping), damping ${num(cg.d_sync_pu, 0)} p.u., swing mode ${num(cg.swing_hz, 2)} Hz`]);
            rows.push(['Oscillation damping', cg.pod_gain_pu ? `gain ${num(cg.pod_gain_pu, 1)} p.u. (droop ${num(cg.pod_droop_percent, 2)} %), limited to ±${num(cg.pod_limit_mw, 1)} MW` : 'off (no damping duty in the sizing)']);
        }
        rows.push(['Grid-following control', `PLL ${num(cl.pll_hz, 0)} Hz, current control ${num(cl.current_control_hz, 0)} Hz, k-factor ${num(cl.frt_k, 1)} outside ±${num(cl.frt_deadband_percent, 0)} %, voltage slope ${num(cl.v_slope_percent, 0)} %`]);
        if (bank) {
            rows.push(['Bank at end of life', `${num(bank.c_f, 1)} F, ${num(bank.r_ohm * 1000, 3)} mΩ, rest voltage ${num(bank.v0, 0)} V, window ${num(bank.v_min, 0)} to ${num(bank.v_max, 0)} V, ${num(bank.strings, 0)} strings, efficiency ${num(bank.eta * 100, 1)} %`]);
        }
        const wrap = document.createElement('div');
        const title = document.createElement('div');
        title.textContent = 'Model';
        title.style.cssText = 'font-weight:700;font-size:14px;margin-top:6px;';
        wrap.appendChild(title);
        wrap.appendChild(this._table(['', ''], rows));
        return wrap;
    }
}

globalThis.GridFormingEmtResultsDialog = GridFormingEmtResultsDialog;
