// TransientAnalysisResultsDialog.js - results of the transient analysis: waveforms and tables of the EMT part with its
// ATP-EMTP file, and the stability curves of the ANDES part
import { attachBackdropCloseHandler } from '../utils/dialogStyles.js?v=4b97fab69e';
import './TransientStabilityResultsDialog.js?v=82efa5eda7';

const INK = '#191919';
const MUTED = '#666666';
// Same phase colours as the Fault Current Waveform viewer
export const PHASE_COLOUR = { A: '#d62828', B: '#e09f00', C: '#1d6fd8' };
const ATP_COLOUR = '#191919';
const ANDES_COLOUR = '#6c757d';
const CHART_HEIGHT = 210;

// ---------------------------------------------------------------------- numbers and curves

export function fmt(value, digits = 4) {
    const n = Number(value);
    if (value == null || !Number.isFinite(n)) return '—';
    if (n === 0) return '0';
    const size = Math.floor(Math.log10(Math.abs(n)));
    if (size < -4) return n.toExponential(1);
    return n.toLocaleString('en-US', { maximumFractionDigits: Math.min(Math.max(digits - 1 - size, 0), 6) });
}

export function niceStep(span, target) {
    const raw = (span || 1) / Math.max(1, target);
    const pow = Math.pow(10, Math.floor(Math.log10(raw)));
    const f = raw / pow;
    return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * pow;
}

/** A current with the unit that suits it. */
export function amps(ka) {
    return Math.abs(ka) < 0.1 ? `${fmt(ka * 1000, 3)} A` : `${fmt(ka, 3)} kA`;
}

/** Small currents in A: turns the channels of a plot over and keeps the factor for the curves of ATP. */
export function suitUnits(plot) {
    if (plot.unit !== 'kA' || plot.factor) return plot;
    const top = Math.max(0, ...plot.channels.map((c) => (c.y || [...c.lo, ...c.hi]).reduce((m, v) => Math.max(m, Math.abs(v)), 0)));
    if (top >= 0.1) return plot;
    const turn = (list) => list.map((v) => Number((v * 1000).toPrecision(5)));
    return { ...plot, unit: 'A', factor: 1000, channels: plot.channels.map((c) => ({ ...c, ...(c.y ? { y: turn(c.y) } : { lo: turn(c.lo), hi: turn(c.hi) }) })) };
}

/** Number of stored samples of a channel, whichever way it is stored. */
export function sampleCount(channel) {
    return (channel.y || channel.lo || []).length;
}

/** Lowest and highest value of a channel at one sample. */
export function sampleRange(channel, i) {
    return channel.y ? [channel.y[i], channel.y[i]] : [channel.lo[i], channel.hi[i]];
}

// ---------------------------------------------------------------------- plot file of ATP

/**
 * Reads a .pl4 plot file of ATP (the binary layout of the usual GNU/MinGW versions, NEWPL4 = 2):
 * the time step at byte 40, twice the number of curves at 48, the size at 56, then 16 bytes per curve
 * (type and two node names) from byte 80 and the rows of 4-byte numbers, time first.
 */
export function parsePl4(buffer) {
    const wrong = () => new Error('This is not a plot file this window can read. In ATP, the setting NEWPL4 = 2 in the '
        + 'STARTUP file writes the usual binary .pl4 file.');
    if (buffer.byteLength < 112) throw wrong();
    const view = new DataView(buffer);
    const dt = view.getFloat32(40, true);
    const count = view.getUint32(48, true) / 2;
    const size = view.getUint32(56, true) - 1;
    if (!(dt > 0 && dt < 1) || !Number.isInteger(count) || count < 1 || count > 20000) throw wrong();
    const head = 80 + 16 * count;
    const row = 4 * (count + 1);
    const end = size > head && size <= buffer.byteLength ? size : buffer.byteLength;
    const steps = Math.floor((end - head) / row);
    if (steps < 2) throw wrong();
    const text = (at) => {
        let s = '';
        for (let i = 0; i < 6; i++) s += String.fromCharCode(view.getUint8(at + i));
        return s.replace(/\0/g, ' ').trim();
    };
    const curves = [];
    for (let i = 0; i < count; i++) {
        const at = 80 + 16 * i;
        curves.push({ type: Number(String.fromCharCode(view.getUint8(at + 3))), from: text(at + 4), to: text(at + 10) });
    }
    const start = end - steps * row; // some versions leave zeros between the names and the numbers
    const column = (c) => {
        const out = new Float32Array(steps);
        for (let i = 0; i < steps; i++) out[i] = view.getFloat32(start + i * row + 4 * c, true);
        return out;
    };
    const t = column(0);
    if (!(t[1] > t[0]) || Math.abs(t[0]) > 1e-3) throw wrong();
    return { t, curves, column: (i) => column(i + 1), steps };
}

/** The curve of ATP that belongs to a channel of the study, in kV or kA; null when the file has not got it. */
export function atpCurve(pl4, atp) {
    const ground = (name) => (name === '' || name === 'TERRA' ? '' : name);
    const voltage = (node) => {
        const i = pl4.curves.findIndex((c) => c.type === 4 && c.from === node);
        return i < 0 ? null : pl4.column(i);
    };
    const current = ([k, m]) => {
        for (const [a, b, sign] of [[k, m, 1], [m, k, -1]]) {
            const i = pl4.curves.findIndex((c) => c.type === 9 && ground(c.from) === a && ground(c.to) === b);
            if (i >= 0) return pl4.column(i).map((v) => sign * v);
        }
        return null;
    };
    const parts = atp.kind === 'i' ? atp.pairs.map(current) : atp.nodes.map(voltage);
    if (!parts.length || parts.some((p) => !p)) return null;
    const out = new Float32Array(pl4.steps);
    parts.forEach((p, n) => {
        const sign = atp.kind === 'vv' && n === 1 ? -1 : 1;
        for (let i = 0; i < out.length; i++) out[i] += (sign * p[i]) / 1000;
    });
    return out;
}

/**
 * Highest value of both solvers and the largest gap between the curves of a plot, over the time both cover.
 * The time of the file, like the samples here, counts from the start of the waveforms.
 */
export function compareCurves(plot, time, pl4T) {
    let peak = 0;
    let atpPeak = 0;
    let gap = 0;
    let found = 0;
    plot.channels.forEach((ch) => {
        if (!ch.atpY) return;
        found += 1;
        const n = sampleCount(ch);
        const step = (pl4T[pl4T.length - 1] - pl4T[0]) / (pl4T.length - 1);
        for (let i = 0; i < n; i++) {
            const [lo, hi] = sampleRange(ch, i);
            peak = Math.max(peak, Math.abs(lo), Math.abs(hi));
            // the samples of ATP inside this interval, or the interpolated value at it
            const from = (i * time.dt_ms) / 1000;
            // an interval ends with its last step, one step before the next interval begins
            const upto = from + (ch.y ? 0 : (time.dt_ms / 1000) * (1 - 0.95 / (time.samples_per_point || 1)));
            const a = (from - pl4T[0]) / step;
            if (a > pl4T.length - 1) break;
            const k = Math.floor(a);
            const at = [ch.atpY[k] + (a - k) * ((ch.atpY[Math.min(k + 1, pl4T.length - 1)]) - ch.atpY[k])];
            for (let q = Math.ceil(a); q < pl4T.length && pl4T[q] <= upto; q++) at.push(ch.atpY[q]);
            at.forEach((v) => { gap = Math.max(gap, v > hi ? v - hi : v < lo ? lo - v : 0); });
        }
        ch.atpY.forEach((v) => { atpPeak = Math.max(atpPeak, Math.abs(v)); });
    });
    return found ? { peak, atpPeak, gap, share: gap / Math.max(peak, atpPeak, 1e-12) } : null;
}

// ---------------------------------------------------------------------- texts

/** The stability part in one or two sentences. */
export function stabilityText(stability) {
    if (!stability) return [];
    if (stability.error) return [stability.error];
    const s = stability.summary || {};
    const lines = [];
    const deg = (v) => `${Math.round(v)}°`;
    if (s.in_step === true) {
        lines.push(`The machines stay in step: their rotor angles move up to ${deg(s.spread_max_deg)} apart (${deg(s.spread_before_deg)} before the event).`);
    } else if (s.in_step === false) {
        lines.push(s.spread_max_deg >= 180
            ? `A machine falls out of step: the rotor angles pass 180° at about ${fmt(s.end_s, 3)} s.`
            : `The stability study stops at ${fmt(s.end_s, 3)} s; see the warnings in its tab.`);
    }
    const nadir = stability.poi_metrics?.frequency_nadir_hz;
    if (nadir != null && stability.frequency_base_hz && Math.abs(nadir - stability.frequency_base_hz) > 0.02) {
        lines.push(`Lowest frequency: ${fmt(nadir, 4)} Hz.`);
    }
    if (s.lowest_voltage_end_pu != null && s.lowest_voltage_end_pu < 0.9) {
        lines.push(`At ${fmt(s.end_s, 3)} s the voltage at ${s.lowest_voltage_end_bus} is only ${fmt(s.lowest_voltage_end_pu, 3)} p.u.`);
    }
    return lines;
}

/** Headline of the results: what the reader should take away first. */
export function headline(r) {
    const fault = (r.faults || []).reduce((best, f) => (f.peak_ka > (best?.peak_ka ?? -1) ? f : best), null);
    const top = (r.buses || [])[0];
    const arrester = (r.arresters || []).reduce((best, a) => (a.peak_ka > (best?.peak_ka ?? -1) ? a : best), null);
    const breaker = (r.breakers || []).reduce((best, b) => ((b.recovery_kv ?? -1) > (best?.recovery_kv ?? -1) ? b : best), null);
    const lines = [];
    if (fault) {
        lines.push(`The fault current peaks at ${amps(fault.peak_ka)} in phase ${fault.phase}`
            + (fault.rms_ka ? `, with ${amps(fault.rms_ka)} r.m.s. just before it is cleared.` : '.'));
    } else {
        const inrush = (r.breakers || []).reduce((best, b) => (b.closed_ms != null && b.peak_ka > (best?.peak_ka ?? -1) ? b : best), null);
        if (inrush) lines.push(`The current through the closing breaker peaks at ${amps(inrush.peak_ka)} in phase ${inrush.phase}.`);
    }
    if (top) {
        lines.push(`Highest voltage: ${fmt(top.peak_pu, 3)} p.u. (${fmt(top.peak_kv, 3)} kV) at ${top.bus}.`
            + (top.peak_pu > 6 ? ' The insulation would flash over before that; flashover is not in the model.' : ''));
    }
    if (breaker?.recovery_kv != null) lines.push(`Highest voltage across an opened breaker: ${fmt(breaker.recovery_kv, 3)} kV.`);
    if (arrester && arrester.peak_ka > 1e-4) lines.push(`Highest arrester current: ${amps(arrester.peak_ka)}, ${fmt(arrester.energy_kj, 3)} kJ.`);
    return lines;
}

/** All curves as text with one row per stored sample. */
export function wavesCsv(r) {
    const cell = (v) => {
        const s = String(v ?? '');
        const safe = /^[=+\-@\t]/.test(s) && Number.isNaN(Number(s)) ? `'${s}` : s;
        return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
    };
    const columns = [];
    r.plots.forEach((p) => p.channels.forEach((c) => {
        const name = `${p.title}, phase ${c.phase} (${p.unit})`;
        if (c.y) columns.push([name, c.y]);
        else columns.push([`${name} min`, c.lo], [`${name} max`, c.hi]);
    }));
    const n = Math.max(0, ...columns.map(([, y]) => y.length));
    const rows = [['Time (ms)', ...columns.map(([name]) => name)].map(cell).join(',')];
    for (let i = 0; i < n; i++) {
        rows.push([Number((r.time.start_ms + i * r.time.dt_ms).toPrecision(9)), ...columns.map(([, y]) => y[i] ?? '')].join(','));
    }
    return rows.join('\r\n');
}

// ---------------------------------------------------------------------- drawing

/** One chart: curves of up to three phases in a time window, on any canvas context. */
export function drawWaves(ctx, w, h, plot, opts) {
    const { time, window: [t0, t1], phases, perUnit, title } = opts;
    const envelope = opts.envelope && plot.stability && plot.base ? plot.stability : null;
    const scale = perUnit && plot.base ? 1 / plot.base : 1;
    const unit = perUnit && plot.base ? 'p.u.' : plot.unit;
    const left = 62;
    const right = w - 12;
    const top = title ? 30 : 10;
    const bottom = h - 24;
    const shown = plot.channels.filter((c) => phases.has(c.phase));
    const n = Math.max(0, ...plot.channels.map(sampleCount));
    const first = Math.max(Math.floor((t0 - time.start_ms) / time.dt_ms), 0);
    const last = Math.min(Math.ceil((t1 - time.start_ms) / time.dt_ms), n - 1);
    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    let lo = 0;
    let hi = 0;
    shown.forEach((c) => {
        for (let i = first; i <= last; i++) {
            const [a, b] = sampleRange(c, i);
            if (a < lo) lo = a;
            if (b > hi) hi = b;
        }
        if (c.atpY) {
            c.atpY.forEach((v, i) => {
                const t = opts.atpT[i] * 1000;
                if (t < t0 || t > t1) return;
                if (v < lo) lo = v;
                if (v > hi) hi = v;
            });
        }
    });
    if (envelope) {
        envelope.t_ms.forEach((t, i) => {
            if (t >= t0 && t <= t1) hi = Math.max(hi, envelope.v_pu[i] * plot.base);
        });
        lo = Math.min(lo, -hi);
    }
    lo *= scale;
    hi *= scale;
    if (hi - lo < 1e-9) { lo = -1; hi = 1; }
    const pad = 0.06 * (hi - lo);
    lo -= pad;
    hi += pad;
    const X = (t) => left + ((t - t0) / (t1 - t0)) * (right - left);
    const Y = (v) => bottom - ((v * scale - lo) / (hi - lo)) * (bottom - top);
    ctx.font = '11px -apple-system, "Segoe UI", Arial, sans-serif';
    ctx.lineWidth = 1;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'right';
    const yStep = niceStep(hi - lo, 4);
    for (let v = Math.ceil(lo / yStep) * yStep; v <= hi + 1e-12; v += yStep) {
        const y = bottom - ((v - lo) / (hi - lo)) * (bottom - top);
        ctx.strokeStyle = Math.abs(v) < yStep / 1e6 ? '#b9c0c7' : '#eceff2';
        ctx.beginPath(); ctx.moveTo(left, y); ctx.lineTo(right, y); ctx.stroke();
        ctx.fillStyle = MUTED;
        ctx.fillText(fmt(Math.abs(v) < yStep / 1e6 ? 0 : v, 4), left - 6, y);
    }
    ctx.textBaseline = 'top';
    ctx.textAlign = 'center';
    const micro = t1 - t0 < 0.5;
    const xStep = niceStep(t1 - t0, Math.max(3, (right - left) / 110));
    for (let t = Math.ceil(t0 / xStep) * xStep; t <= t1 + 1e-12; t += xStep) {
        ctx.fillStyle = MUTED;
        const label = micro ? fmt(t * 1000, 5) : fmt(t, 5);
        ctx.fillText(label, Math.min(X(t), right - 10), bottom + 6);
    }
    ctx.save();
    ctx.translate(12, (top + bottom) / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.textBaseline = 'middle';
    ctx.fillStyle = MUTED;
    ctx.fillText(unit, 0, 0);
    ctx.restore();
    if (title) {
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillStyle = INK;
        ctx.font = '600 13px -apple-system, "Segoe UI", Arial, sans-serif';
        ctx.fillText(title, left, 8);
    }
    ctx.beginPath();
    ctx.rect(left, top, right - left, bottom - top);
    ctx.clip();
    (opts.marks || []).forEach((t) => {
        if (t < t0 || t > t1) return;
        ctx.strokeStyle = '#9aa1a8';
        ctx.setLineDash([3, 4]);
        ctx.beginPath(); ctx.moveTo(X(t), top); ctx.lineTo(X(t), bottom); ctx.stroke();
        ctx.setLineDash([]);
    });
    ctx.lineJoin = 'round';
    shown.forEach((c) => {
        ctx.strokeStyle = PHASE_COLOUR[c.phase] || INK;
        ctx.lineWidth = 1.7;
        ctx.beginPath();
        for (let i = first; i <= last; i++) {
            const t = time.start_ms + i * time.dt_ms;
            const [a, b] = sampleRange(c, i);
            const go = i === first ? 'moveTo' : 'lineTo';
            if (a === b) { ctx[go](X(t), Y(a)); continue; }
            // lowest and highest value of an interval, in the order in which the curve runs through them
            const next = sampleRange(c, Math.min(i + 1, n - 1));
            const before = sampleRange(c, Math.max(i - 1, 0));
            const rises = next[0] + next[1] >= before[0] + before[1];
            ctx[go](X(t + 0.2 * time.dt_ms), Y(rises ? a : b));
            ctx.lineTo(X(t + 0.8 * time.dt_ms), Y(rises ? b : a));
        }
        ctx.stroke();
        if (!c.atpY) return;
        ctx.strokeStyle = ATP_COLOUR;
        ctx.lineWidth = 1.1;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        let started = false;
        const every = Math.max(1, Math.floor((c.atpY.length * (t1 - t0)) / ((opts.atpT[opts.atpT.length - 1] * 1000 || 1) * 6000)));
        for (let i = 0; i < c.atpY.length; i += every) {
            const t = opts.atpT[i] * 1000;
            if (t < t0 || t > t1) continue;
            if (started) ctx.lineTo(X(t), Y(c.atpY[i]));
            else ctx.moveTo(X(t), Y(c.atpY[i]));
            started = true;
        }
        ctx.stroke();
        ctx.setLineDash([]);
    });
    if (envelope) {
        ctx.strokeStyle = ANDES_COLOUR;
        ctx.lineWidth = 1.6;
        ctx.setLineDash([7, 4]);
        [1, -1].forEach((sign) => {
            ctx.beginPath();
            envelope.t_ms.forEach((t, i) => ctx[i ? 'lineTo' : 'moveTo'](X(t), Y(sign * envelope.v_pu[i] * plot.base)));
            ctx.stroke();
        });
        ctx.setLineDash([]);
    }
    ctx.restore();
    return { left, right, top, bottom, timeAt: (x) => t0 + ((x - left) / (right - left)) * (t1 - t0), xAt: X, scale, unit };
}

function el(tag, css, text) {
    const node = document.createElement(tag);
    if (css) node.style.cssText = css;
    if (text != null) node.textContent = text;
    return node;
}

function save(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---------------------------------------------------------------------- window

export class TransientAnalysisResultsDialog {
    constructor(results) {
        this.stability = results.stability || null;
        this.r = { ...results, plots: (results.plots || []).map(suitUnits) };
        this.fast = results.mode !== 'slow';
        if (this.fast) {
            const n = Math.max(1, ...this.r.plots.flatMap((p) => p.channels.map(sampleCount)));
            this.start = results.time.start_ms;
            this.end = this.start + (n - 1) * results.time.dt_ms;
            this.window = [this.start, this.end];
        }
        this.envelope = this.r.plots.some((p) => p.stability);
        this.phases = new Set(['A', 'B', 'C']);
        this.perUnit = false;
        this.charts = [];
    }

    show() {
        const overlay = el('div', 'position:fixed;inset:0;background:rgba(0,0,0,0.55);z-index:10000;display:flex;align-items:center;justify-content:center;padding:16px;');
        overlay.className = 'transient-results-overlay';
        const box = el('div', `background:#fff;border-radius:10px;box-shadow:0 8px 32px rgba(0,0,0,0.28);max-width:1180px;width:100%;max-height:94vh;display:flex;flex-direction:column;overflow:hidden;color:${INK};font-family:-apple-system,"Segoe UI",Arial,sans-serif;`);
        box.setAttribute('role', 'dialog');
        box.setAttribute('aria-label', 'Transient Analysis results');
        const onResize = () => this._draw();
        const close = () => {
            window.removeEventListener('resize', onResize);
            this._andes?.charts.forEach((c) => c.destroy?.());
            overlay.remove();
        };
        const header = el('div', 'padding:16px 24px;border-bottom:1px solid #e9ecef;display:flex;align-items:center;justify-content:space-between;flex-shrink:0;');
        header.appendChild(el('h2', 'margin:0;font-size:18px;font-weight:700;', 'Transient Analysis'));
        const x = el('button', 'border:none;background:transparent;font-size:24px;line-height:1;cursor:pointer;color:#6c757d;padding:0 4px;', '×');
        x.title = 'Close';
        x.setAttribute('aria-label', 'Close');
        x.onclick = close;
        header.appendChild(x);
        box.appendChild(header);

        const body = el('div', 'flex:1;overflow-y:auto;padding:18px 24px;');
        body.append(this._summary());
        const waves = el('div');
        const slow = el('div', 'margin-top:14px;');
        if (this.fast) {
            this._compareBox = el('div');
            waves.append(this._toolbar(), this._compareBox, this._plots(), this._tables(), this._notes());
        }
        const waveButtons = [];
        const slowButtons = [];
        if (this.fast && this.stability) body.append(this._tabs(waves, slow, waveButtons, slowButtons));
        body.append(waves, slow);
        box.appendChild(body);

        const footer = el('div', 'padding:12px 24px;border-top:1px solid #e9ecef;display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px;flex-shrink:0;background:#fafbfc;');
        const atp = this._button('Download ATP file (.atp)');
        atp.title = 'This network, time step and events as an input file of ATP-EMTP. Running it needs your own licensed ATP.';
        atp.onclick = () => save(new Blob([this.r.atp.text.replace(/\n/g, '\r\n')], { type: 'text/plain' }), this.r.atp.filename);
        const pl4 = this._button('Compare with ATP result (.pl4)');
        pl4.title = 'Run the ATP file in your ATP, then open its plot file here: both results are drawn over each other.';
        const file = el('input', 'display:none;');
        file.type = 'file';
        file.accept = '.pl4,.PL4';
        file.onchange = () => { if (file.files[0]) this._loadPl4(file.files[0]); file.value = ''; };
        pl4.onclick = () => file.click();
        const csv = this._button('Download CSV');
        csv.onclick = () => save(new Blob(['\ufeff' + wavesCsv(this.r)], { type: 'text/csv;charset=utf-8' }), 'emt_transients.csv');
        const image = this._button('Save image');
        image.onclick = () => this._saveImage();
        const done = this._button('Close', true);
        done.onclick = close;
        const slowCsv = this._button('Download CSV (stability)');
        slowCsv.onclick = () => this._andes?.exportCsv();
        waveButtons.push(atp, pl4, csv, image);
        if (this.stability && !this.stability.error) slowButtons.push(slowCsv);
        footer.append(...(this.fast ? waveButtons : []), file, ...slowButtons, done);
        box.appendChild(footer);
        overlay.appendChild(box);
        attachBackdropCloseHandler(overlay, box, close);
        document.body.appendChild(overlay);
        window.addEventListener('resize', onResize);
        if (this._choose) this._choose(true);
        else if (!this.fast) this._fillStability(slow);
        this._draw();
        return overlay;
    }

    _button(text, primary) {
        const b = el('button', `padding:8px 14px;border-radius:6px;font-size:13px;font-weight:600;cursor:pointer;border:1px solid ${primary ? '#0b5ed7' : '#ced4da'};background:${primary ? '#0b5ed7' : '#fff'};color:${primary ? '#fff' : INK};`, text);
        b.type = 'button';
        return b;
    }

    _heading(text, sub) {
        const wrap = el('div', 'margin:22px 0 8px;');
        wrap.appendChild(el('div', 'font-size:15px;font-weight:700;', text));
        if (sub) wrap.appendChild(el('div', `font-size:12px;color:${MUTED};margin-top:2px;line-height:1.5;`, sub));
        return wrap;
    }

    /** Two tabs, the footer buttons change with them. The ANDES charts are drawn when their tab first opens. */
    _tabs(waves, slow, waveButtons, slowButtons) {
        const bar = el('div', 'display:flex;gap:4px;border-bottom:1px solid #dee2e6;margin-top:16px;');
        bar.setAttribute('role', 'tablist');
        const tabs = [['Waveforms (EMT)', true], ['Stability (ANDES)', false]].map(([text, first]) => {
            const b = el('button', 'padding:8px 16px;border:none;border-bottom:3px solid transparent;background:transparent;font-size:14px;font-weight:600;cursor:pointer;', text);
            b.type = 'button';
            b.setAttribute('role', 'tab');
            b.onclick = () => this._choose(first);
            bar.appendChild(b);
            return b;
        });
        this._choose = (first) => {
            tabs.forEach((b, i) => {
                const on = (i === 0) === first;
                b.setAttribute('aria-selected', String(on));
                b.style.borderBottomColor = on ? '#0b5ed7' : 'transparent';
                b.style.color = on ? '#0b5ed7' : MUTED;
            });
            waves.style.display = first ? '' : 'none';
            slow.style.display = first ? 'none' : '';
            waveButtons.forEach((b) => { b.style.display = first ? '' : 'none'; });
            slowButtons.forEach((b) => { b.style.display = first ? 'none' : ''; });
            if (first) this._draw();
            else this._fillStability(slow);
        };
        return bar;
    }

    _fillStability(host) {
        if (this._andes || host.childElementCount) return;
        if (this.stability.error) {
            host.appendChild(el('div', 'padding:12px 14px;border-radius:8px;background:#fff8e6;border:1px solid #f0dca8;font-size:13px;line-height:1.5;', this.stability.error));
            return;
        }
        this._andes = new window.TransientStabilityResultsDialog(this.stability);
        host.appendChild(this._andes.buildSummary());
        const content = el('div', 'margin-top:14px;');
        host.appendChild(content);
        const charts = this._andes.fillBody(content);
        if (!this.fast) {
            const notes = el('div', `font-size:12px;color:${MUTED};line-height:1.6;margin-top:12px;`);
            this.r.notes.forEach((t) => notes.appendChild(el('div', '', `• ${t}`)));
            host.appendChild(notes);
        }
        this._andes.renderCharts(charts);
    }

    _summary() {
        const box = el('div', 'padding:14px 16px;border-radius:8px;border:1px solid #cfe0f5;background:#f4f8fd;');
        [...(this.fast ? headline(this.r) : []), ...stabilityText(this.stability)].forEach((text, i) => box.appendChild(
            el('div', i ? 'font-size:14px;line-height:1.5;' : 'font-size:16px;font-weight:700;line-height:1.4;', text)));
        const list = el('div', `font-size:12.5px;color:${MUTED};margin-top:8px;line-height:1.6;`);
        this.r.events.forEach((e, i) => list.appendChild(el('div', '', `${i + 1}. ${e}`)));
        box.appendChild(list);
        return box;
    }

    // ---------------------------------------------------------------- charts

    _toolbar() {
        const bar = el('div', 'display:flex;flex-wrap:wrap;gap:8px 18px;align-items:center;margin:16px 0 4px;font-size:13px;position:sticky;top:-18px;background:#fff;padding:8px 0;z-index:2;');
        const phases = el('div', 'display:flex;gap:12px;align-items:center;');
        ['A', 'B', 'C'].forEach((p) => {
            const label = el('label', 'display:inline-flex;align-items:center;gap:5px;cursor:pointer;');
            const tick = el('input');
            tick.type = 'checkbox';
            tick.checked = true;
            tick.onchange = () => { if (tick.checked) this.phases.add(p); else this.phases.delete(p); this._draw(); };
            label.append(tick, el('span', `width:18px;height:3px;border-radius:2px;background:${PHASE_COLOUR[p]};`), el('span', '', `Phase ${p}`));
            phases.appendChild(label);
        });
        this._atpLegend = el('span', 'display:none;align-items:center;gap:5px;');
        this._atpLegend.append(el('span', `width:18px;border-top:2px dashed ${ATP_COLOUR};`), el('span', '', 'ATP'));
        phases.appendChild(this._atpLegend);
        if (this.envelope) {
            const label = el('label', 'display:inline-flex;align-items:center;gap:5px;cursor:pointer;');
            label.title = 'Peak of the positive-sequence voltage in the stability study. The phases of an unbalanced fault lie above and below it.';
            const tick = el('input');
            tick.type = 'checkbox';
            tick.checked = true;
            tick.onchange = () => { this.envelope = tick.checked; this._draw(); };
            label.append(tick, el('span', `width:18px;border-top:2px dashed ${ANDES_COLOUR};`), el('span', '', 'ANDES envelope'));
            phases.appendChild(label);
        }
        const small = (text, act) => {
            const b = el('button', 'padding:4px 10px;border:1px solid #ced4da;border-radius:14px;background:#fff;font-size:12px;cursor:pointer;', text);
            b.type = 'button';
            b.onclick = act;
            return b;
        };
        const view = el('div', 'display:flex;gap:6px;align-items:center;');
        view.append(
            small('Whole run', () => this._setWindow(this.start, this.end)),
            small('At the event', () => {
                const t = this.r.first_event_ms;
                const cycle = 1000 / this.r.frequency;
                const whole = this.end - this.start;
                const span = Math.min(whole, whole < 2 * cycle ? whole : 4 * cycle);
                this._setWindow(Math.max(this.start, t - span / 8), Math.min(this.end, t + span * 7 / 8));
            }),
            small('Zoom in', () => this._zoom(0.5)),
            small('Zoom out', () => this._zoom(2))
        );
        const unit = el('label', 'display:inline-flex;align-items:center;gap:5px;cursor:pointer;');
        const pu = el('input');
        pu.type = 'checkbox';
        pu.onchange = () => { this.perUnit = pu.checked; this._draw(); };
        unit.append(pu, el('span', '', 'Voltages in p.u.'));
        unit.title = '1 p.u. is the peak of the rated phase-to-ground voltage';
        bar.append(phases, unit, view, el('span', `font-size:12px;color:${MUTED};`, 'Drag across a chart to zoom, double-click to go back.'));
        return bar;
    }

    _setWindow(a, b) {
        const least = Math.max(4 * this.r.time.dt_ms, 1e-6);
        if (b - a < least) {
            const middle = (a + b) / 2;
            a = middle - least / 2;
            b = middle + least / 2;
        }
        const span = Math.min(b - a, this.end - this.start);
        const start = Math.min(Math.max(a, this.start), this.end - span);
        this.window = [start, start + span];
        this._draw();
    }

    _zoom(factor) {
        const [a, b] = this.window;
        const middle = (a + b) / 2;
        this._setWindow(middle - ((b - a) * factor) / 2, middle + ((b - a) * factor) / 2);
    }

    _plots() {
        const wrap = el('div');
        this.r.plots.forEach((plot) => {
            const box = el('div', 'margin-top:14px;');
            box.appendChild(el('div', 'font-size:13px;font-weight:600;margin-bottom:2px;', plot.title));
            const area = el('div', 'position:relative;');
            const canvas = el('canvas', `display:block;width:100%;height:${CHART_HEIGHT}px;cursor:crosshair;touch-action:pan-y;`);
            canvas.setAttribute('role', 'img');
            canvas.setAttribute('aria-label', `${plot.title}: instantaneous values over time; the peaks are in the tables below`);
            const hair = el('div', 'position:absolute;top:10px;width:1px;background:#495057;display:none;pointer-events:none;');
            hair.style.height = `${CHART_HEIGHT - 34}px`;
            const band = el('div', 'position:absolute;top:10px;background:rgba(11,94,215,0.12);display:none;pointer-events:none;');
            band.style.height = hair.style.height;
            const tip = el('div', 'position:absolute;top:12px;display:none;pointer-events:none;background:#fff;border:1px solid #ced4da;border-radius:6px;box-shadow:0 2px 8px rgba(0,0,0,0.15);padding:6px 9px;font-size:12px;line-height:1.5;white-space:nowrap;z-index:1;');
            area.append(canvas, hair, band, tip);
            box.appendChild(area);
            wrap.appendChild(box);
            const chart = { plot, canvas, hair, band, tip, frame: null };
            this.charts.push(chart);
            this._interact(chart);
        });
        wrap.appendChild(el('div', `font-size:12px;color:${MUTED};margin-top:6px;text-align:right;`,
            this.end - this.start < 0.5 ? 'Time in microseconds' : 'Time in milliseconds (microseconds when zoomed in below 0.5 ms). Dashed grey lines: events.'));
        return wrap;
    }

    _interact(chart) {
        const { canvas, hair, band, tip, plot } = chart;
        let from = null;
        const at = (e) => {
            const x = e.clientX - canvas.getBoundingClientRect().left;
            return Math.min(Math.max(x, chart.frame.left), chart.frame.right);
        };
        const hide = () => { hair.style.display = 'none'; tip.style.display = 'none'; };
        canvas.addEventListener('pointerdown', (e) => {
            if (e.button !== 0) return;
            from = at(e);
            canvas.setPointerCapture?.(e.pointerId);
        });
        canvas.addEventListener('pointermove', (e) => {
            const x = at(e);
            if (from != null) {
                Object.assign(band.style, { display: 'block', left: `${Math.min(from, x)}px`, width: `${Math.abs(x - from)}px` });
            }
            const { time } = this.r;
            const n = Math.max(0, ...plot.channels.map(sampleCount));
            const i = Math.min(Math.max(Math.round((chart.frame.timeAt(x) - time.start_ms) / time.dt_ms), 0), n - 1);
            const t = time.start_ms + i * time.dt_ms;
            const px = chart.frame.xAt(t);
            Object.assign(hair.style, { display: 'block', left: `${px}px` });
            const rows = [el('div', `color:${MUTED};`, this.end - this.start < 0.5 || this.window[1] - this.window[0] < 0.5 ? `${fmt(t * 1000, 6)} µs` : `${fmt(t, 6)} ms`)];
            plot.channels.filter((c) => this.phases.has(c.phase)).forEach((c) => {
                const [lo, hi] = sampleRange(c, i).map((v) => v * chart.frame.scale);
                const row = el('div', 'display:flex;align-items:center;gap:6px;');
                let text = lo === hi ? `${fmt(lo)} ${chart.frame.unit}` : `${fmt(lo)} … ${fmt(hi)} ${chart.frame.unit}`;
                if (c.atpY) {
                    const step = (this.atpT[this.atpT.length - 1] - this.atpT[0]) / (this.atpT.length - 1);
                    const v = c.atpY[Math.round((t / 1000 - this.atpT[0]) / step)];
                    if (v != null) text += `  ·  ATP ${fmt(v * chart.frame.scale)}`;
                }
                row.append(el('span', `width:12px;height:3px;border-radius:2px;background:${PHASE_COLOUR[c.phase]};`), el('span', '', `${c.phase}: ${text}`));
                rows.push(row);
            });
            if (this.envelope && plot.stability) {
                const s = plot.stability;
                const k = s.t_ms.findIndex((v) => v >= t);
                const v = s.v_pu[k < 0 ? s.v_pu.length - 1 : k];
                rows.push(el('div', `color:${MUTED};`, `ANDES: ${fmt(v, 3)} p.u. positive sequence`));
            }
            tip.replaceChildren(...rows);
            tip.style.display = 'block';
            const width = tip.offsetWidth;
            tip.style.left = `${px + 12 + width > chart.frame.right ? px - 12 - width : px + 12}px`;
        });
        const finish = (e) => {
            if (from == null) return;
            const x = at(e);
            const start = from;
            from = null;
            band.style.display = 'none';
            if (Math.abs(x - start) > 6) this._setWindow(chart.frame.timeAt(Math.min(x, start)), chart.frame.timeAt(Math.max(x, start)));
        };
        canvas.addEventListener('pointerup', finish);
        canvas.addEventListener('pointercancel', () => { from = null; band.style.display = 'none'; });
        canvas.addEventListener('pointerleave', () => { if (from == null) hide(); });
        canvas.addEventListener('dblclick', () => this._setWindow(this.start, this.end));
    }

    _options(extra = {}) {
        return { time: this.r.time, window: this.window, phases: this.phases, perUnit: this.perUnit, envelope: this.envelope, marks: this.r.event_times_ms, atpT: this.atpT, ...extra };
    }

    _draw() {
        const ratio = Math.min(window.devicePixelRatio || 1, 2);
        this.charts.forEach((chart) => {
            const width = chart.canvas.clientWidth;
            if (!width) return;
            chart.canvas.width = Math.round(width * ratio);
            chart.canvas.height = Math.round(CHART_HEIGHT * ratio);
            const ctx = chart.canvas.getContext('2d');
            ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
            chart.frame = drawWaves(ctx, width, CHART_HEIGHT, chart.plot, this._options());
        });
    }

    _saveImage() {
        const width = 1200;
        const each = 260;
        const plots = this.r.plots;
        const canvas = document.createElement('canvas');
        const ratio = plots.length > 12 ? 1 : 2;
        canvas.width = width * ratio;
        canvas.height = (each * plots.length + 34) * ratio;
        const ctx = canvas.getContext('2d');
        ctx.scale(ratio, ratio);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, each * plots.length + 34);
        plots.forEach((plot, i) => {
            ctx.save();
            ctx.translate(0, i * each);
            drawWaves(ctx, width, each, plot, this._options({ title: plot.title }));
            ctx.restore();
        });
        ctx.font = '12px -apple-system, "Segoe UI", Arial, sans-serif';
        ctx.textBaseline = 'middle';
        const y = each * plots.length + 16;
        let x = 62;
        [...this.phases].sort().map((p) => [`Phase ${p}`, PHASE_COLOUR[p]]).concat(this.atpT ? [['ATP (dashed)', ATP_COLOUR]] : [], this.envelope ? [['ANDES envelope (dashed)', ANDES_COLOUR]] : []).forEach(([text, colour]) => {
            ctx.fillStyle = colour;
            ctx.fillRect(x, y - 1.5, 18, 3);
            ctx.fillStyle = INK;
            ctx.fillText(text, x + 24, y);
            x += 44 + ctx.measureText(text).width;
        });
        ctx.fillStyle = MUTED;
        ctx.textAlign = 'right';
        ctx.fillText(`Time in ${this.window[1] - this.window[0] < 0.5 ? 'microseconds' : 'milliseconds'}  ·  electrisim.com`, width - 12, y);
        canvas.toBlob((blob) => { if (blob) save(blob, 'emt_transients.png'); }, 'image/png');
    }

    // ---------------------------------------------------------------- comparison with ATP

    async _loadPl4(file) {
        try {
            this._usePl4(await file.arrayBuffer(), file.name);
        } catch (e) {
            alert(e.message || String(e));
        }
    }

    _usePl4(buffer, name) {
        const pl4 = parsePl4(buffer);
        const rows = [];
        this.r.plots.forEach((plot) => {
            plot.channels.forEach((c) => {
                c.atpY = atpCurve(pl4, c.atp);
                if (c.atpY && plot.factor) c.atpY = c.atpY.map((v) => v * plot.factor);
            });
            const c = compareCurves(plot, this.r.time, pl4.t);
            if (c) rows.push([plot, c]);
        });
        if (!rows.length) {
            throw new Error('None of the curves of this study is in the plot file. Open the .pl4 file that ATP wrote for the ATP file of this very run.');
        }
        this.atpT = pl4.t.map((t) => t + this.start / 1000); // from here on in the time of the charts
        this._atpLegend.style.display = 'inline-flex';
        const box = el('div', 'margin-top:6px;');
        box.appendChild(this._heading(`Compared with ATP: ${name}`,
            'Small gaps are normal right after a switching: ATP does not damp the numerical oscillation of the trapezoidal rule the way this study does.'));
        box.appendChild(this._table(['Curve', 'Peak here', 'Peak in ATP', 'Largest gap', 'Gap of the peak'], rows.map(([p, c]) => [
            p.title, `${fmt(c.peak)} ${p.unit}`, `${fmt(c.atpPeak)} ${p.unit}`, `${fmt(c.gap, 3)} ${p.unit}`, `${fmt(100 * c.share, 2)} %`])));
        this._compareBox.replaceChildren(box);
        this._draw();
    }

    // ---------------------------------------------------------------- tables

    _table(head, rows, limit) {
        const holder = el('div', 'overflow-x:auto;border:1px solid #e3e6e9;border-radius:8px;');
        const table = el('table', 'border-collapse:collapse;width:100%;font-size:13px;');
        const tr = el('tr');
        head.forEach((h, i) => tr.appendChild(el('th', `text-align:${i ? 'right' : 'left'};padding:7px 10px;background:#f6f8fa;font-weight:600;white-space:nowrap;`, h)));
        const thead = el('thead');
        thead.appendChild(tr);
        const body = el('tbody');
        const fill = (count) => {
            body.replaceChildren(...rows.slice(0, count).map((cells) => {
                const row = el('tr');
                cells.forEach((c, i) => row.appendChild(el('td', `text-align:${i ? 'right' : 'left'};padding:6px 10px;border-top:1px solid #edf0f2;${i ? 'white-space:nowrap;font-variant-numeric:tabular-nums;' : ''}`, c)));
                return row;
            }));
        };
        fill(limit || rows.length);
        table.append(thead, body);
        holder.appendChild(table);
        if (!limit || rows.length <= limit) return holder;
        const wrap = el('div');
        const more = this._button(`Show all ${rows.length}`);
        more.style.marginTop = '8px';
        more.onclick = () => { fill(rows.length); more.remove(); };
        wrap.append(holder, more);
        return wrap;
    }

    _tables() {
        const r = this.r;
        const wrap = el('div');
        const ms = (v) => (v == null ? '—' : fmt(v, 6));
        if (r.faults.length) {
            wrap.append(this._heading('Fault current', 'Peak of the instantaneous value, and the r.m.s. value of the power-frequency part over the last full cycle before a breaker opens or the run ends.'),
                this._table(['Place', 'Phase', 'Peak (kA)', 'at (ms)', 'R.m.s. (kA)', 'Ended (ms)'],
                    r.faults.map((f) => [f.place, f.phase, fmt(f.peak_ka), ms(f.peak_ms), fmt(f.rms_ka), f.cleared_ms == null ? 'stays' : ms(f.cleared_ms)])));
        }
        if (r.breakers.length) {
            wrap.append(this._heading('Breakers', 'A pole opens at its first current zero after the set time. The recovery voltage is the highest voltage across the open pole.'),
                this._table(['Breaker', 'Pole', 'Peak current (kA)', 'at (ms)', 'Closed (ms)', 'Opened (ms)', 'Recovery voltage (kV)', 'at (ms)'],
                    r.breakers.map((b) => [b.breaker, b.phase, fmt(b.peak_ka), ms(b.peak_ms), ms(b.closed_ms), b.missed ? 'no current zero' : ms(b.opened_ms), fmt(b.recovery_kv), ms(b.recovery_ms)])));
        }
        if (r.arresters.length) {
            wrap.append(this._heading('Surge arresters'),
                this._table(['Busbar', 'Phase', 'Residual voltage at 10 kA (kV)', 'Peak current (kA)', 'at (ms)', 'Voltage (kV)', 'Energy (kJ)'],
                    r.arresters.map((a) => [a.bus, a.phase, fmt(a.residual_kv), fmt(a.peak_ka, 3), ms(a.peak_ms), fmt(a.voltage_kv), fmt(a.energy_kj, 3)])));
        }
        wrap.append(this._heading('Highest voltage at every busbar', 'Phase to ground, over the whole run. 1 p.u. is the peak of the rated phase-to-ground voltage.'),
            this._table(['Busbar', 'Rated (kV)', 'Before (p.u.)', 'Highest (p.u.)', 'Highest (kV peak)', 'Phase', 'at (ms)'],
                r.buses.map((b) => [b.bus, fmt(b.vn_kv), fmt(b.before_pu, 4), fmt(b.peak_pu, 4), fmt(b.peak_kv), b.phase, ms(b.time_ms)]), 15));
        return wrap;
    }

    _notes() {
        const r = this.r;
        const wrap = el('div', `font-size:12px;color:${MUTED};line-height:1.6;margin-top:16px;`);
        const check = r.load_flow_check;
        const lines = [`${r.wave_lines} as travelling waves, ${r.pi_lines} as pi sections`];
        const each = r.time.samples_per_point;
        [
            `Time step ${fmt(r.dt_us)} µs, ${r.steps.toLocaleString('en-US')} steps, ${r.nodes} nodes, ${r.frequency} Hz. Line sections: ${lines[0]}.`
                + (each > 1 ? ` The curves show the lowest and highest value of every ${each} steps; simulate a shorter time to see every step.` : ''),
            check ? `Check: before the event the busbar voltages agree with the load flow within ${fmt(check.max_difference_pu, 2)} p.u.` : '',
            'Method of the EMTP programs: trapezoidal rule with critical damping adjustment at switchings, constant-parameter travelling-wave lines, '
                + 'ideal switches. Line parameters are those of power frequency, so fast transients are damped less than in reality.',
            'The ATP file holds the same circuit. ATP itself is not part of Electrisim: it is free of charge, but each user needs a licence from the ATP user group.',
            ...r.notes
        ].filter(Boolean).forEach((t) => wrap.appendChild(el('div', 'margin-bottom:4px;', `• ${t.trim()}`)));
        return wrap;
    }
}

globalThis.TransientAnalysisResultsDialog = TransientAnalysisResultsDialog;
