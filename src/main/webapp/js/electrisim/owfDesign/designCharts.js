/** Charts of the Offshore Wind Farm Design results: SVG and HTML, with tooltips. Text always goes in as text. */
import { el } from '../map/mapDom.js?v=f81fa3089c';

export const SERIES = ['#257de0', '#f47230', '#00b894', '#f2a600'];
const INK = '#191919';
const MUTED = '#666666';
const BEFORE = '#9aa5b1';
const GRID = '#e6e6e6';
export const [W, H] = [560, 320];
export const BOX = { left: 58, right: 18, top: 14, bottom: 42 };

export const CHART_CSS = `
.owf-chart{position:relative;margin:0 0 18px;max-width:640px}
.owf-chart figcaption{font-weight:600;margin-bottom:4px}
.owf-chart svg{display:block;width:100%;height:auto;font:12px Arial,sans-serif}
.owf-legend{display:flex;flex-wrap:wrap;gap:4px 14px;font-size:12px;color:#444;margin:2px 0 6px}
.owf-legend i{display:inline-block;width:14px;height:10px;border-radius:2px;margin-right:5px;vertical-align:-1px}
.owf-legend i.line{height:0;border-top:2px solid;border-radius:0;vertical-align:4px}
.owf-legend i.dash{border-top-style:dashed}
.owf-tip{position:absolute;pointer-events:none;background:#fff;border:1px solid #c5ced6;border-radius:4px;box-shadow:0 2px 8px rgba(0,0,0,.18);padding:5px 8px;font-size:12px;white-space:pre;z-index:5;display:none}
.owf-bars{display:grid;grid-template-columns:minmax(120px,max-content) 1fr;gap:6px 10px;align-items:center;max-width:760px}
.owf-bars .owf-track{display:flex;align-items:center;gap:6px}
.owf-bars .owf-track>div{display:flex;gap:2px;height:16px;min-width:1px}
.owf-bars .owf-track span{font-variant-numeric:tabular-nums;white-space:nowrap}
.owf-bars i{display:block;height:16px}
.owf-bars i:last-child{border-radius:0 4px 4px 0}
.owf-bars .owf-best{font-weight:600}
`;

export const fmt = (v, digits = 1) => {
    if (v === null || v === undefined || !Number.isFinite(Number(v))) return '–';
    const text = Number(v).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
    return /^-[0.,]*$/.test(text) ? text.slice(1) : text.replace('-', '−');
};

export function s(tag, attrs = {}, text) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, v));
    if (text !== undefined) node.textContent = text;
    return node;
}

/** Clean axis steps that cover lo to hi. */
export function ticks(lo, hi, count = 6) {
    const span = hi - lo || Math.abs(hi) || 1;
    const raw = span / count;
    const base = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 2.5, 5, 10].map((k) => k * base).find((k) => k >= raw * 0.999);
    const from = Math.floor(lo / step + 1e-9) * step;
    const to = Math.ceil(hi / step - 1e-9) * step;
    const digits = Math.max(0, (String(step / base).includes('.') ? 1 : 0) - Math.floor(Math.log10(step) + 1e-9));
    const out = [];
    for (let v = from; v <= to + step / 2; v += step) out.push(Number(v.toFixed(digits)));
    return { values: out, digits, lo: out[0], hi: out[out.length - 1] };
}

export function legend(items) {
    return el('div', { class: 'owf-legend' }, items.map(([label, color, kind = '']) => el('span', {}, [
        el('i', { class: kind, style: kind ? `border-color:${color}` : `background:${color}` }), label])));
}

/** Frame with axes; returns the parts a chart draws into. */
export function frame(title, x, y, xLabel, yLabel) {
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': title });
    const X = (v) => BOX.left + (v - x.lo) / (x.hi - x.lo) * (W - BOX.left - BOX.right);
    const Y = (v) => H - BOX.bottom - (v - y.lo) / (y.hi - y.lo) * (H - BOX.top - BOX.bottom);
    y.values.forEach((v) => {
        svg.append(s('line', { x1: BOX.left, x2: W - BOX.right, y1: Y(v), y2: Y(v), stroke: GRID }),
            s('text', { x: BOX.left - 6, y: Y(v) + 4, 'text-anchor': 'end', fill: MUTED }, fmt(v, y.digits)));
    });
    (x.values || []).forEach((v) => {
        svg.append(s('line', { x1: X(v), x2: X(v), y1: H - BOX.bottom, y2: H - BOX.bottom + 4, stroke: MUTED }),
            s('text', { x: X(v), y: H - BOX.bottom + 17, 'text-anchor': 'middle', fill: MUTED }, fmt(v, x.digits)));
    });
    svg.append(s('line', { x1: BOX.left, x2: W - BOX.right, y1: H - BOX.bottom, y2: H - BOX.bottom, stroke: '#9a9a9a' }),
        s('text', { x: (BOX.left + W - BOX.right) / 2, y: H - 6, 'text-anchor': 'middle', fill: INK }, xLabel),
        s('text', { x: 14, y: (BOX.top + H - BOX.bottom) / 2, 'text-anchor': 'middle', fill: INK, transform: `rotate(-90 14 ${(BOX.top + H - BOX.bottom) / 2})` }, yLabel));
    const tip = el('div', { class: 'owf-tip' });
    const figure = el('figure', { class: 'owf-chart' }, [el('figcaption', { text: title })]);
    const show = (event, text) => {
        const r = figure.getBoundingClientRect();
        tip.textContent = text;
        tip.style.display = 'block';
        const left = event.clientX - r.left + 14;
        tip.style.left = `${Math.max(0, left + tip.offsetWidth > r.width ? left - tip.offsetWidth - 28 : left)}px`;
        tip.style.top = `${event.clientY - r.top + 12}px`;
    };
    const hide = () => { tip.style.display = 'none'; };
    return { svg, X, Y, figure, tip, show, hide };
}

/**
 * Capability of the wind farm against the requirement, reactive power to the right.
 * curve and requirement: [[level, qMin, qMax]]; level is active power or voltage.
 */
export function capabilityChart({ title, curve, requirement, levelLabel, levelDigits = 0, levelUnit }) {
    const all = [...curve, ...requirement];
    const x = ticks(Math.min(0, ...all.map((r) => r[1])), Math.max(0, ...all.map((r) => r[2])), 7);
    const levels = all.map((r) => r[0]);
    const pad = Math.max(...levels) - Math.min(...levels) || 1;
    const fromZero = Math.min(...levels) / Math.max(...levels) < 0.6;
    const y = ticks(fromZero ? 0 : Math.min(...levels) - pad * 0.08, Math.max(...levels) + pad * 0.04, 5);
    const c = frame(title, x, y, 'Reactive power at the connection point (Mvar), + = supplied to the grid', levelLabel);
    const outline = (rows) => [...rows.map((r) => [r[2], r[0]]), ...[...rows].reverse().map((r) => [r[1], r[0]])];
    const path = (rows) => 'M' + outline(rows).map(([q, l]) => `${c.X(q).toFixed(1)} ${c.Y(l).toFixed(1)}`).join('L') + 'Z';
    if (x.lo < 0) c.svg.append(s('line', { x1: c.X(0), x2: c.X(0), y1: BOX.top, y2: H - BOX.bottom, stroke: '#c4c4c4' }));
    c.svg.append(s('path', { d: path(curve), fill: SERIES[0], 'fill-opacity': 0.1, stroke: SERIES[0], 'stroke-width': 2, 'stroke-linejoin': 'round' }),
        s('path', { d: path(requirement), fill: 'none', stroke: MUTED, 'stroke-width': 1.5, 'stroke-dasharray': '6 4' }));
    [[curve, SERIES[0], 'Capability'], [requirement, MUTED, 'Requirement']].forEach(([rows, color, name]) => outline(rows).forEach(([q, l]) => {
        const dot = s('circle', { cx: c.X(q), cy: c.Y(l), r: 4, fill: color, stroke: '#fff', 'stroke-width': 2 });
        const hit = s('circle', { cx: c.X(q), cy: c.Y(l), r: 11, fill: 'transparent' });
        hit.addEventListener('mousemove', (e) => c.show(e, `${name}\n${fmt(l, levelDigits)} ${levelUnit}: ${fmt(q, 0)} Mvar`));
        hit.addEventListener('mouseleave', c.hide);
        c.svg.append(dot, hit);
    }));
    c.figure.append(legend([['Capability of the design', SERIES[0]], ['Requirement', MUTED, 'line dash']]), c.svg, c.tip);
    return c.figure;
}

/** Current along one export cable against what it may carry. r: row of the calculation of the number of cables. */
export function courseChart(r) {
    const { course: k } = r;
    const x = ticks(0, k.km[k.km.length - 1], 6);
    x.hi = k.km[k.km.length - 1];
    x.values = x.values.filter((v) => v <= x.hi);
    const y = ticks(0, Math.max(...k.current_a, ...k.places.map((p) => p.rating_a)) * 1.02, 5);
    const c = frame(r.title || `Current along one ${fmt(r.kv, 0)} kV cable with ${fmt(r.station_mw / r.needed_per_station, 0)} MW`, x, y, 'Distance from the onshore end (km)', 'Current (A)');
    const line = (values) => 'M' + values.map((v, i) => `${c.X(k.km[i]).toFixed(1)} ${c.Y(v).toFixed(1)}`).join('L');
    c.svg.append(s('path', { d: k.places.map((p) => `M${c.X(p.from_km).toFixed(1)} ${c.Y(p.rating_a).toFixed(1)}H${c.X(p.from_km + p.km).toFixed(1)}`).join(''), fill: 'none', stroke: MUTED, 'stroke-width': 2, 'stroke-dasharray': '6 4' }),
        s('path', { d: line(k.charging_a), fill: 'none', stroke: SERIES[1], 'stroke-width': 2, 'stroke-linejoin': 'round' }), s('path', { d: line(k.current_a), fill: 'none', stroke: SERIES[0], 'stroke-width': 2.5, 'stroke-linejoin': 'round' }));
    const cross = s('line', { y1: BOX.top, y2: H - BOX.bottom, stroke: MUTED, visibility: 'hidden' });
    const area = s('rect', { x: BOX.left, y: BOX.top, width: W - BOX.left - BOX.right, height: H - BOX.top - BOX.bottom, fill: 'transparent' });
    area.addEventListener('mousemove', (e) => {
        const b = c.svg.getBoundingClientRect();
        const km = ((e.clientX - b.left) / b.width * W - BOX.left) / (W - BOX.left - BOX.right) * x.hi;
        const i = k.km.reduce((a, v, j) => (Math.abs(v - km) < Math.abs(k.km[a] - km) ? j : a), 0);
        const p = k.places.find((q) => km <= q.from_km + q.km) || k.places[k.places.length - 1];
        ['x1', 'x2'].forEach((a) => cross.setAttribute(a, c.X(k.km[i])));
        cross.setAttribute('visibility', 'visible');
        c.show(e, `${fmt(k.km[i], 1)} km, ${p.cable}\nCurrent: ${fmt(k.current_a[i], 0)} A\nCharging current in it: ${fmt(k.charging_a[i], 0)} A\nIt may carry: ${fmt(p.rating_a, 0)} A`);
    });
    area.addEventListener('mouseleave', () => { cross.setAttribute('visibility', 'hidden'); c.hide(); });
    c.svg.append(cross, area);
    c.figure.append(legend([['Current', SERIES[0], 'line'], ['Charging current in it', SERIES[1], 'line'], ['The cable may carry', MUTED, 'line dash']]), c.svg, c.tip);
    return c.figure;
}

/**
 * Lines with their own points, each point with a tooltip. series: [{ name, points: [[x, y, text]] }]; limit: [value, name, unit].
 * Used for the highest cable current over the active power or the voltage.
 */
export function pointChart({ title, series, xLabel, yLabel, limit = null, xDigits = 0 }) {
    const all = series.flatMap((r) => r.points);
    const xs = all.map((p) => p[0]);
    const far = Math.min(...xs) / Math.max(...xs) > 0.6;                // voltages: the axis need not start at zero
    const x = ticks(far ? Math.min(...xs) : 0, Math.max(...xs), 6);
    const y = ticks(0, Math.max(...all.map((p) => p[1]), limit ? limit[0] : 0) * 1.02, 5);
    x.digits = Math.max(x.digits, xDigits);
    const c = frame(title, x, y, xLabel, yLabel);
    if (limit) {
        c.svg.append(s('line', { x1: BOX.left, x2: W - BOX.right, y1: c.Y(limit[0]), y2: c.Y(limit[0]), stroke: MUTED, 'stroke-width': 1.5, 'stroke-dasharray': '6 4' }),
            s('text', { x: W - BOX.right, y: c.Y(limit[0]) - 4, 'text-anchor': 'end', fill: MUTED }, `${limit[1]} ${fmt(limit[0], 0)} ${limit[2] || ''}`));
    }
    series.forEach((r, i) => c.svg.append(s('path', { d: 'M' + r.points.map((p) => `${c.X(p[0]).toFixed(1)} ${c.Y(p[1]).toFixed(1)}`).join('L'), fill: 'none', stroke: SERIES[i], 'stroke-width': 2, 'stroke-linejoin': 'round' })));
    series.forEach((r, i) => r.points.forEach((p) => {
        const hit = s('circle', { cx: c.X(p[0]), cy: c.Y(p[1]), r: 11, fill: 'transparent' });
        hit.addEventListener('mousemove', (e) => c.show(e, `${r.name}\n${p[2]}`));
        hit.addEventListener('mouseleave', c.hide);
        c.svg.append(s('circle', { cx: c.X(p[0]), cy: c.Y(p[1]), r: 4, fill: SERIES[i], stroke: '#fff', 'stroke-width': 2 }), hit);
    }));
    c.figure.append(legend([...series.map((r, i) => [r.name, SERIES[i], 'line']), ...(limit ? [[limit[1], MUTED, 'line dash']] : [])]), c.svg, c.tip);
    return c.figure;
}

/** Reactive capability of one turbine. rows: [[P MW, Q min, Q max]] */
export function turbineChart({ rows, pMw }) {
    const sorted = [...rows].sort((a, b) => a[0] - b[0]);
    const x = ticks(Math.min(0, ...sorted.map((r) => r[1])), Math.max(0, ...sorted.map((r) => r[2])), 7);
    const y = ticks(0, Math.max(...sorted.map((r) => r[0])) * 1.02, 5);
    const c = frame(`Reactive capability of one turbine of ${fmt(pMw, Number.isInteger(pMw) ? 0 : 1)} MW`, x, y, 'Reactive power (Mvar), + = supplied', 'Active power (MW)');
    const outline = [...sorted.map((r) => [r[2], r[0]]), ...[...sorted].reverse().map((r) => [r[1], r[0]])];
    c.svg.append(s('line', { x1: c.X(0), x2: c.X(0), y1: BOX.top, y2: H - BOX.bottom, stroke: '#c4c4c4' }),
        s('path', { d: 'M' + outline.map(([q, p]) => `${c.X(q).toFixed(1)} ${c.Y(p).toFixed(1)}`).join('L') + 'Z', fill: SERIES[0], 'fill-opacity': 0.12, stroke: SERIES[0], 'stroke-width': 2, 'stroke-linejoin': 'round' }));
    outline.forEach(([q, p]) => {
        const hit = s('circle', { cx: c.X(q), cy: c.Y(p), r: 11, fill: 'transparent' });
        hit.addEventListener('mousemove', (e) => c.show(e, `${fmt(p, 1)} MW: ${fmt(q, 2)} Mvar`));
        hit.addEventListener('mouseleave', c.hide);
        c.svg.append(s('circle', { cx: c.X(q), cy: c.Y(p), r: 4, fill: SERIES[0], stroke: '#fff', 'stroke-width': 2 }), hit);
    });
    c.figure.append(c.svg, c.tip);
    return c.figure;
}

/** Curves over time with a crosshair; limits: [[value, name]]. A series may bring its own color. */
export function timeChart({ title, time, series, xLabel, yLabel, limits = [], digits = 3, xDigits = null, limitDigits = null }) {
    const values = series.flatMap((r) => r.values).filter(Number.isFinite);
    const y = ticks(Math.min(0, ...values), Math.max(...values, ...limits.map((l) => l[0])), 6);
    const x = ticks(time[0], time[time.length - 1], 6);
    x.values = x.values.filter((v) => v <= time[time.length - 1]);
    x.hi = time[time.length - 1];
    const c = frame(title, x, y, xLabel, yLabel);
    limits.forEach(([v, name]) => c.svg.append(s('line', { x1: BOX.left, x2: W - BOX.right, y1: c.Y(v), y2: c.Y(v), stroke: MUTED, 'stroke-width': 1.5, 'stroke-dasharray': '6 4' }),
        s('text', { x: W - BOX.right, y: c.Y(v) - 4, 'text-anchor': 'end', fill: MUTED }, `${name} ${fmt(v, limitDigits ?? (digits && 2))}`)));
    series.forEach((r, i) => c.svg.append(s('path', {
        d: 'M' + r.values.map((v, k) => `${c.X(time[k]).toFixed(1)} ${c.Y(v).toFixed(1)}`).join('L'),
        fill: 'none', stroke: r.color || SERIES[i], 'stroke-width': 2, 'stroke-linejoin': 'round'
    })));
    const cross = s('line', { y1: BOX.top, y2: H - BOX.bottom, stroke: MUTED, visibility: 'hidden' });
    const area = s('rect', { x: BOX.left, y: BOX.top, width: W - BOX.left - BOX.right, height: H - BOX.top - BOX.bottom, fill: 'transparent' });
    area.addEventListener('mousemove', (e) => {
        const r = c.svg.getBoundingClientRect();
        const t = x.lo + ((e.clientX - r.left) / r.width * W - BOX.left) / (W - BOX.left - BOX.right) * (x.hi - x.lo);
        let k = time.findIndex((v) => v >= t);
        if (k < 0) k = time.length - 1;
        cross.setAttribute('x1', c.X(time[k]));
        cross.setAttribute('x2', c.X(time[k]));
        cross.setAttribute('visibility', 'visible');
        c.show(e, [`${xLabel}: ${fmt(time[k], xDigits ?? (digits === 3 ? 3 : 0))}`, ...series.map((q) => `${q.name}: ${fmt(q.values[k], digits)}`)].join('\n'));
    });
    area.addEventListener('mouseleave', () => { cross.setAttribute('visibility', 'hidden'); c.hide(); });
    c.svg.append(cross, area);
    c.figure.append(series.length > 1 ? legend(series.map((r, i) => [r.name, r.color || SERIES[i], 'line'])) : '', c.svg, c.tip);
    return c.figure;
}

/**
 * One column per cable: loading at full power, and a mark at the highest loading of the grid code. rows as in cable_loading of the result.
 * onPick(row): a column was clicked.
 */
export function cableChart({ title, rows, chosen = null, onPick = null }) {
    const [w, h] = [1080, 324];
    const box = { left: 58, right: 14, top: 14, bottom: 58 };
    const y = ticks(0, Math.max(100, ...rows.map((r) => r.worst_pct)) * 1.02, 5);
    y.digits = 0;
    const Y = (v) => h - box.bottom - (v - y.lo) / (y.hi - y.lo) * (h - box.top - box.bottom);
    const svg = s('svg', { viewBox: `0 0 ${w} ${h}`, role: 'img', 'aria-label': title });
    y.values.forEach((v) => svg.append(s('line', { x1: box.left, x2: w - box.right, y1: Y(v), y2: Y(v), stroke: GRID }), s('text', { x: box.left - 6, y: Y(v) + 4, 'text-anchor': 'end', fill: MUTED }, fmt(v, y.digits))));
    svg.append(s('text', { x: 14, y: h / 2 - 10, 'text-anchor': 'middle', fill: INK, transform: `rotate(-90 14 ${h / 2 - 10})` }, 'Loading (% of max_i_ka)'));
    const tip = el('div', { class: 'owf-tip' });
    const figure = el('figure', { class: 'owf-chart', style: 'max-width:1080px' }, [el('figcaption', { text: title })]);
    const groups = [...new Set(rows.map((r) => r.group))];
    const gap = 14;
    const slot = (w - box.left - box.right - gap * (groups.length - 1)) / rows.length;
    let x = box.left;
    let line = 0;
    groups.forEach((g) => {
        const own = rows.filter((r) => r.group === g);
        const from = x;
        own.forEach((r) => {
            const width = Math.min(26, Math.max(2, slot - 2));
            const at = x + (slot - width) / 2;
            svg.append(s('rect', { x: at, y: Y(r.loading_pct), width, height: Math.max(0, Y(0) - Y(r.loading_pct)), fill: SERIES[0], 'fill-opacity': !chosen || chosen === r ? 1 : 0.35, rx: Math.min(2, width / 3) }),
                s('line', { x1: at - 1, x2: at + width + 1, y1: Y(r.worst_pct), y2: Y(r.worst_pct), stroke: r.worst_pct > 100 ? '#b3261e' : INK, 'stroke-width': 2 }));
            const hit = s('rect', { x, y: box.top, width: slot, height: h - box.top - box.bottom, fill: 'transparent', style: onPick ? 'cursor:pointer' : '' });
            hit.addEventListener('mousemove', (e) => {
                const b = figure.getBoundingClientRect();
                tip.textContent = `${r.label}\nmax_i_ka: ${fmt(1000 * r.max_i_ka, 0)} A\nFull power: ${fmt(1000 * r.i_ka, 0)} A, ${fmt(r.loading_pct, 1)} %\nGrid code: ${fmt(1000 * r.worst_i_ka, 0)} A, ${fmt(r.worst_pct, 1)} %`;
                tip.style.display = 'block';
                const left = e.clientX - b.left + 14;
                tip.style.left = `${Math.max(0, left + tip.offsetWidth > b.width ? left - tip.offsetWidth - 28 : left)}px`;
                tip.style.top = `${e.clientY - b.top + 12}px`;
            });
            hit.addEventListener('mouseleave', () => { tip.style.display = 'none'; });
            if (onPick) hit.addEventListener('click', () => onPick(r));
            svg.append(hit);
            x += slot;
        });
        // the names of narrow groups take turns on four lines
        line = x - from < 90 ? line % 4 + 1 : 1;
        svg.append(s('text', { x: Math.min(w - box.right - 44, (from + x) / 2), y: h - box.bottom + 2 + 13 * line, 'text-anchor': 'middle', fill: INK }, g));
        x += gap;
    });
    svg.append(s('line', { x1: box.left, x2: w - box.right, y1: Y(0), y2: Y(0), stroke: '#9a9a9a' }), s('line', { x1: box.left, x2: w - box.right, y1: Y(100), y2: Y(100), stroke: MUTED, 'stroke-width': 1.5, 'stroke-dasharray': '6 4' }));
    figure.append(legend([['Full power, Q = 0', SERIES[0]], ['Highest at the corners of the grid code', INK, 'line'], ['max_i_ka', MUTED, 'line dash']]), svg, tip);
    return figure;
}

/** One column per harmonic order with its limit as a mark. rows: [{ order, value, limit }] */
/** rows: [{ order, value, limit, before }]; before: the value without the wind farm, drawn into the same bar. */
export function harmonicChart({ title, rows, valueName, limitName, yLabel, beforeName = null }) {
    const y = ticks(0, Math.max(...rows.flatMap((r) => [r.value || 0, r.limit || 0, beforeName ? r.before || 0 : 0]), 0.1), 5);
    const c = frame(title, { lo: 0, hi: 1, values: [] }, y, 'Harmonic order', yLabel);
    const slot = (W - BOX.left - BOX.right) / rows.length;
    const every = Math.ceil(26 / slot);
    rows.forEach((r, i) => {
        const x = BOX.left + slot * i;
        const w = Math.min(24, Math.max(2, slot - 2));
        const bar = (value, fill) => {
            const h = Math.max(0, H - BOX.bottom - c.Y(value || 0));
            const k = Math.min(4, w / 2, h);
            c.svg.append(s('path', { d: `M${x + (slot - w) / 2} ${H - BOX.bottom}v${-(h - k)}q0 ${-k} ${k} ${-k}h${w - 2 * k}q${k} 0 ${k} ${k}v${h - k}z`, fill }));
        };
        // the higher one behind
        [[r.value, SERIES[0]], ...(beforeName ? [[r.before, BEFORE]] : [])].sort((a, b) => (b[0] || 0) - (a[0] || 0)).forEach(([v, fill]) => bar(v, fill));
        if (Number.isFinite(r.limit)) c.svg.append(s('line', { x1: x + 0.5, x2: x + slot - 0.5, y1: c.Y(r.limit), y2: c.Y(r.limit), stroke: INK, 'stroke-width': 1.5 }));
        if (i % every === 0) c.svg.append(s('text', { x: x + slot / 2, y: H - BOX.bottom + 15, 'text-anchor': 'middle', fill: MUTED }, r.order));
        const hit = s('rect', { x, y: BOX.top, width: slot, height: H - BOX.top - BOX.bottom, fill: 'transparent' });
        hit.addEventListener('mousemove', (e) => c.show(e, `Order ${r.order}\n${beforeName ? `${beforeName}: ${fmt(r.before, 3)} %\n` : ''}${valueName}: ${fmt(r.value, 3)} %\n${limitName}: ${fmt(r.limit, 3)} %`));
        hit.addEventListener('mouseleave', c.hide);
        c.svg.append(hit);
    });
    c.figure.append(legend([...(beforeName ? [[beforeName, BEFORE]] : []), [valueName, SERIES[0]], [limitName, INK, 'line']]), c.svg, c.tip);
    return c.figure;
}

/** The same bars as a drawing, for the report. */
export function barsChart({ title, rows, names = [], unit = '', digits = 0 }) {
    const sum = (r) => r.parts.reduce((a, b) => a + Math.max(0, b || 0), 0);
    const top = Math.max(...rows.map(sum), 1e-9);
    const left = Math.min(330, 14 + 6.6 * Math.max(...rows.map((r) => r.label.length)));
    const [w, step] = [760, 26];
    const svg = s('svg', { viewBox: `0 0 ${w} ${rows.length * step + 10}`, role: 'img', 'aria-label': title });
    rows.forEach((r, i) => {
        const y = 6 + i * step;
        const text = { fill: INK, 'font-weight': r.best ? 'bold' : 'normal' };
        svg.append(s('text', { x: left - 10, y: y + 13, 'text-anchor': 'end', ...text }, r.label));
        let x = left;
        r.parts.forEach((v, k) => {
            if (!(v > 0)) return;
            const width = Math.max(1, v / top * (w - left - 90));
            svg.append(s('rect', { x, y, width, height: 17, fill: SERIES[k] }));
            x += width + 1;
        });
        svg.append(s('text', { x: x + 6, y: y + 13, ...text }, `${fmt(sum(r), digits)}${unit ? ' ' + unit : ''}`));
    });
    return el('figure', { class: 'owf-chart' }, [names.length > 1 ? legend(names.map((name, i) => [name, SERIES[i]])) : null, svg]);
}

/**
 * Horizontal bars, stacked when there are several parts. rows: [{ label, parts: [numbers], best }]; names: names of the parts.
 */
export function bars({ title, rows, names = [], unit = '', digits = 0 }) {
    const sum = (r) => r.parts.reduce((a, b) => a + Math.max(0, b || 0), 0);
    const top = Math.max(...rows.map(sum), 1e-9);
    const grid = el('div', { class: 'owf-bars' }, rows.flatMap((r) => [
        el('span', { text: r.label, class: r.best ? 'owf-best' : null }),
        el('div', { class: 'owf-track' }, [
            el('div', { style: `width:${(sum(r) / top * 78).toFixed(2)}%` }, r.parts.map((v, i) => (v > 0 ? el('i', {
                style: `flex:${v} 0 0;background:${SERIES[i]}`, title: `${names[i] ? names[i] + ': ' : ''}${fmt(v, digits)} ${unit}`
            }) : null))),
            el('span', { text: `${fmt(sum(r), digits)}${unit ? ' ' + unit : ''}`, class: r.best ? 'owf-best' : null })
        ])
    ]));
    return el('figure', { class: 'owf-chart', style: 'max-width:760px' }, [
        el('figcaption', { text: title }), names.length > 1 ? legend(names.map((name, i) => [name, SERIES[i]])) : null, grid]);
}
