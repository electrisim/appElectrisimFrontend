// charts.js - SVG charts of the network study results: line, step, scatter, horizontal bar, time plan, heat map
// and feeder schematic, with a hover readout
const INK = '#191919';
const MUTED = '#666666';
const GRID = '#e8eaec';
const SVG = 'http://www.w3.org/2000/svg';
// Categorical colours in a fixed order that stays apart for colour-blind readers; a ninth series is never drawn.
export const SERIES_COLOURS = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];

/** Round tick values that cover [low, high]. */
export function niceTicks(low, high, count = 6) {
    if (!(high > low)) { const pad = Math.abs(low) * 0.1 || 1; low -= pad; high += pad; }
    const raw = (high - low) / count;
    const power = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 2.5, 5, 10].find((m) => m * power >= raw * 0.999) * power;
    const ticks = [];
    for (let k = Math.floor(low / step + 1e-9); k * step <= high + step * 0.999; k++) ticks.push(Number((k * step).toPrecision(12)));
    return ticks;
}

export function formatNumber(value, digits) {
    const n = Number(value);
    if (value === null || value === undefined || value === '' || !Number.isFinite(n)) return '—';
    const places = digits ?? (Math.abs(n) >= 100 ? 1 : Math.abs(n) >= 1 ? 2 : 4);
    const text = n.toLocaleString('en-US', { maximumFractionDigits: places });
    return text === '-0' ? '0' : text;
}

/** Series with their colours: a bold one is drawn in ink, the others take the palette in order. */
export function assignColours(series) {
    let next = 0;
    const shown = [];
    let hidden = 0;
    (series || []).forEach((s) => {
        if (s.bold) shown.push({ ...s, colour: INK });
        else if (next < SERIES_COLOURS.length) shown.push({ ...s, colour: SERIES_COLOURS[next++] });
        else hidden++;
    });
    return { shown, hidden };
}

function svg(tag, attrs, text) {
    const node = document.createElementNS(SVG, tag);
    Object.entries(attrs || {}).forEach(([k, v]) => node.setAttribute(k, v));
    if (text != null) node.textContent = text;
    return node;
}

function div(style, text) {
    const node = document.createElement('div');
    node.style.cssText = style;
    if (text != null) node.textContent = text;
    return node;
}

function legend(series, bars) {
    const box = div(`display:flex;flex-wrap:wrap;gap:4px 16px;font-size:12px;color:${MUTED};margin:6px 0 2px;`);
    series.forEach((s) => {
        const item = div('display:inline-flex;align-items:center;gap:6px;');
        item.append(div(bars ? `width:12px;height:12px;border-radius:3px;background:${s.colour};` : `width:16px;height:${s.bold ? 3 : 2}px;border-radius:2px;background:${s.colour};`), div('', s.name));
        box.appendChild(item);
    });
    return box;
}

function readout(host) {
    const tip = div(`position:absolute;display:none;pointer-events:none;background:#fff;border:1px solid #d5d9dd;border-radius:6px;box-shadow:0 3px 12px rgba(0,0,0,.14);padding:7px 10px;font-size:12px;line-height:1.5;color:${INK};z-index:2;max-width:280px;`);
    host.appendChild(tip);
    return {
        show(x, y, title, rows) {
            tip.replaceChildren(div('font-weight:700;', title));
            rows.forEach(([colour, name, value]) => {
                const row = div('display:flex;align-items:center;gap:6px;');
                row.append(div(`width:8px;height:8px;border-radius:50%;flex:none;background:${colour};`), div(`flex:1;color:${MUTED};`, name), div('font-weight:600;', value));
                tip.appendChild(row);
            });
            tip.style.display = 'block';
            const left = x + 14 + tip.offsetWidth > host.clientWidth ? x - 14 - tip.offsetWidth : x + 14;
            tip.style.left = `${Math.max(0, left)}px`;
            tip.style.top = `${Math.max(0, y - tip.offsetHeight / 2)}px`;
        },
        hide() { tip.style.display = 'none'; }
    };
}

function barChart(chart, series) {
    const names = series[0].x;
    const W = 860, left = 190, right = 70, bar = Math.min(18, series.length > 1 ? 13 : 16), gap = 2;
    const band = series.length * (bar + gap) + 8, H = names.length * band + 34;
    const values = series.flatMap((s) => s.y.map((v) => Number(v) || 0));
    const ticks = niceTicks(Math.min(0, ...values), Math.max(0, ...values, 1e-9), 5);
    const [low, high] = [ticks[0], ticks[ticks.length - 1]];
    const sx = (v) => left + (v - low) / (high - low) * (W - left - right);
    const host = div('position:relative;');
    const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, width: '100%', role: 'img', 'aria-label': chart.title });
    ticks.forEach((t) => {
        root.append(svg('line', { x1: sx(t), x2: sx(t), y1: 4, y2: H - 28, stroke: GRID }), svg('text', { x: sx(t), y: H - 14, 'text-anchor': 'middle', 'font-size': 11, fill: MUTED }, formatNumber(t)));
    });
    root.appendChild(svg('text', { x: W - right, y: H - 1, 'text-anchor': 'end', 'font-size': 11, fill: MUTED }, chart.y_label || ''));
    const tip = readout(host);
    names.forEach((name, i) => {
        const y0 = 6 + i * band;
        const label = String(name);
        const text = svg('text', { x: left - 8, y: y0 + (band - 8) / 2 + 3, 'text-anchor': 'end', 'font-size': 12, fill: INK }, label.length > 28 ? `${label.slice(0, 27)}…` : label);
        text.appendChild(svg('title', {}, label));
        root.appendChild(text);
        series.forEach((s, k) => {
            const v = Number(s.y[i]) || 0, y = y0 + k * (bar + gap), a = sx(0), b = sx(v), w = Math.max(1, Math.abs(b - a)), r = Math.min(4, w / 2);
            // square at the baseline, rounded at the end of the bar
            const d = v >= 0 ? `M${a},${y}h${w - r}a${r},${r} 0 0 1 ${r},${r}v${bar - 2 * r}a${r},${r} 0 0 1 ${-r},${r}h${-(w - r)}z` : `M${a},${y}h${-(w - r)}a${r},${r} 0 0 0 ${-r},${r}v${bar - 2 * r}a${r},${r} 0 0 0 ${r},${r}h${w - r}z`;
            root.append(svg('path', { d, fill: s.colour }), svg('text', { x: v >= 0 ? b + 5 : a + 5, y: y + bar / 2 + 4, 'font-size': 11, fill: INK }, formatNumber(v)));
        });
        const hit = svg('rect', { x: 0, y: y0 - 3, width: W, height: band, fill: 'transparent' });
        hit.addEventListener('mousemove', (e) => {
            const box = host.getBoundingClientRect();
            tip.show(e.clientX - box.left, e.clientY - box.top, label, series.map((s) => [s.colour, s.name, `${formatNumber(s.y[i])} ${chart.y_label || ''}`.trim()]));
        });
        hit.addEventListener('mouseleave', () => tip.hide());
        root.appendChild(hit);
    });
    host.prepend(root);
    return host;
}

/** Bars from a start to an end time, one row per series. */
function ganttChart(chart, series) {
    const W = 860, left = 200, right = 20, band = 26, H = series.length * band + 40;
    const ticks = niceTicks(Math.min(...series.map((s) => s.x[0])), Math.max(...series.map((s) => s.x[1])), 8);
    const sx = (v) => left + (v - ticks[0]) / (ticks[ticks.length - 1] - ticks[0]) * (W - left - right);
    const host = div('position:relative;');
    const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, width: '100%', role: 'img', 'aria-label': chart.title });
    ticks.forEach((t) => root.append(svg('line', { x1: sx(t), x2: sx(t), y1: 4, y2: H - 34, stroke: GRID }), svg('text', { x: sx(t), y: H - 20, 'text-anchor': 'middle', 'font-size': 11, fill: MUTED }, formatNumber(t))));
    root.appendChild(svg('text', { x: (left + W - right) / 2, y: H - 3, 'text-anchor': 'middle', 'font-size': 12, fill: MUTED }, chart.x_label || ''));
    const tip = readout(host);
    series.forEach((s, i) => {
        const y = 6 + i * band, name = String(s.name);
        root.append(svg('text', { x: left - 8, y: y + 13, 'text-anchor': 'end', 'font-size': 12, fill: INK }, name.length > 30 ? `${name.slice(0, 29)}…` : name),
            svg('rect', { x: sx(s.x[0]), y, width: Math.max(2, sx(s.x[1]) - sx(s.x[0])), height: 18, rx: 4, fill: SERIES_COLOURS[0] }));
        const hit = svg('rect', { x: 0, y: y - 3, width: W, height: band, fill: 'transparent' });
        hit.addEventListener('mousemove', (e) => {
            const box = host.getBoundingClientRect();
            tip.show(e.clientX - box.left, e.clientY - box.top, name, [[SERIES_COLOURS[0], 'from day', formatNumber(s.x[0])], [SERIES_COLOURS[0], 'to day', formatNumber(s.x[1])]]);
        });
        hit.addEventListener('mouseleave', () => tip.hide());
        root.appendChild(hit);
    });
    host.prepend(root);
    return host;
}

function xyChart(chart, series) {
    const step = chart.type === 'step', dots = chart.type === 'scatter';
    const W = 860, left = 62, right = 20, top = 12, bottom = 44;
    const numbers = (list) => list.filter((v) => v !== null && Number.isFinite(Number(v))).map(Number);
    let xs = numbers(series.flatMap((s) => s.x)), ys = numbers(series.flatMap((s) => s.y));
    if (step && xs.length) xs = xs.concat(Math.min(...xs) - 1); // a value holds for the hour that ends at x
    if (!xs.length || !ys.length) return div(`font-size:12px;color:${MUTED};`, 'No values to draw.');
    const limits = (chart.limits || []).filter((l) => l.axis === 'y');
    ys = ys.concat(limits.map((l) => l.value));
    let xt = niceTicks(Math.min(...xs), Math.max(...xs), 8), yt = niceTicks(Math.min(...ys), Math.max(...ys), 6);
    let H = 340;
    if (chart.equal) {       // the same scale on both axes: circles stay round
        const scale = (W - left - right) / (xt[xt.length - 1] - xt[0]);
        H = top + bottom + scale * (yt[yt.length - 1] - yt[0]);
        if (H > 460) {
            const wanted = (460 - top - bottom) / (yt[yt.length - 1] - yt[0]);
            const middle = (xt[0] + xt[xt.length - 1]) / 2, half = (W - left - right) / wanted / 2;
            const size = xt[1] - xt[0];
            xt = [];
            for (let k = Math.ceil((middle - half) / size); k * size <= middle + half; k++) xt.push(Number((k * size).toPrecision(12)));
            xt.range = [middle - half, middle + half];
            H = 460;
        }
    }
    const [x0, x1] = xt.range || [xt[0], xt[xt.length - 1]], y0 = yt[0], y1 = yt[yt.length - 1];
    const sx = (v) => left + (v - x0) / (x1 - x0) * (W - left - right), sy = (v) => H - bottom - (v - y0) / (y1 - y0) * (H - top - bottom);
    const host = div('position:relative;');
    const root = svg('svg', { viewBox: `0 0 ${W} ${Math.round(H)}`, width: '100%', role: 'img', 'aria-label': chart.title });
    yt.forEach((t) => root.append(svg('line', { x1: left, x2: W - right, y1: sy(t), y2: sy(t), stroke: GRID }), svg('text', { x: left - 8, y: sy(t) + 4, 'text-anchor': 'end', 'font-size': 11, fill: MUTED }, formatNumber(t))));
    xt.forEach((t) => root.append(svg('line', { x1: sx(t), x2: sx(t), y1: H - bottom, y2: H - bottom + 4, stroke: '#b9bec4' }), svg('text', { x: sx(t), y: H - bottom + 17, 'text-anchor': 'middle', 'font-size': 11, fill: MUTED }, formatNumber(t))));
    root.append(svg('line', { x1: left, x2: W - right, y1: H - bottom, y2: H - bottom, stroke: '#b9bec4' }),
        svg('text', { x: (left + W - right) / 2, y: H - 6, 'text-anchor': 'middle', 'font-size': 12, fill: MUTED }, chart.x_label || ''),
        svg('text', { x: 14, y: (top + H - bottom) / 2, 'text-anchor': 'middle', 'font-size': 12, fill: MUTED, transform: `rotate(-90 14 ${(top + H - bottom) / 2})` }, chart.y_label || ''));
    limits.forEach((l) => {
        root.appendChild(svg('line', { x1: left, x2: W - right, y1: sy(l.value), y2: sy(l.value), stroke: MUTED, 'stroke-width': 1.5, 'stroke-dasharray': '6 4' }));
        if (l.label) root.appendChild(svg('text', { x: W - right, y: sy(l.value) + (sy(l.value) < top + 14 ? 14 : -5), 'text-anchor': 'end', 'font-size': 11, fill: MUTED }, l.label));
    });
    series.forEach((s) => {
        const points = s.x.map((x, i) => [x, s.y[i]]).filter((p) => p[0] !== null && p[1] !== null).map((p) => [sx(Number(p[0])), sy(Number(p[1]))]);
        if (dots) {
            points.forEach((p) => root.appendChild(svg('circle', { cx: p[0], cy: p[1], r: 5, fill: s.colour, stroke: '#fff', 'stroke-width': 2 })));
            return;
        }
        const at = (p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`;
        const path = step
            ? points.map((p, i) => `${i ? `V${p[1].toFixed(1)}` : `M${(p[0] - (sx(1) - sx(0))).toFixed(1)},${p[1].toFixed(1)}`}H${p[0].toFixed(1)}`).join('')
            : points.map((p, i) => `${i ? 'L' : 'M'}${at(p)}`).join('');
        root.appendChild(svg('path', { d: path, fill: 'none', stroke: s.colour, 'stroke-width': s.bold ? 2.5 : 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
    });
    // hover: the nearest point of every series on a common vertical line, or the nearest point when the axes are equal
    const tip = readout(host);
    const guide = svg('line', { y1: top, y2: H - bottom, stroke: '#9aa1a8', 'stroke-width': 1, visibility: 'hidden' });
    const marks = series.map((s) => svg('circle', { r: 4.5, fill: s.colour, stroke: '#fff', 'stroke-width': 2, visibility: 'hidden' }));
    root.append(guide, ...marks);
    const hit = svg('rect', { x: left, y: top, width: W - left - right, height: H - top - bottom, fill: 'transparent' });
    const nearest = (s, px, py) => {
        let best = null;
        s.x.forEach((x, i) => {
            if (x === null || s.y[i] === null) return;
            const d = chart.equal || dots ? Math.hypot(sx(x) - px, sy(s.y[i]) - py) : Math.abs(sx(x) - px);
            if (!best || d < best.d) best = { d, x: Number(x), y: Number(s.y[i]) };
        });
        return best;
    };
    hit.addEventListener('mousemove', (e) => {
        const box = root.getBoundingClientRect(), k = W / box.width;
        const px = (e.clientX - box.left) * k, py = (e.clientY - box.top) * k;
        let found = series.map((s, i) => ({ s, i, p: nearest(s, px, py) })).filter((f) => f.p);
        if (chart.equal || dots) found = found.sort((a, b) => a.p.d - b.p.d).slice(0, 1);
        else {
            const reach = Math.min(...found.map((f) => f.p.d));
            found = found.filter((f) => f.p.d <= reach + 12);
        }
        marks.forEach((m) => m.setAttribute('visibility', 'hidden'));
        if (!found.length) return;
        found.forEach((f) => {
            marks[f.i].setAttribute('cx', sx(f.p.x));
            marks[f.i].setAttribute('cy', sy(f.p.y));
            marks[f.i].setAttribute('visibility', 'visible');
        });
        const at = found[0].p;
        if (!chart.equal && !dots) {
            guide.setAttribute('x1', sx(at.x));
            guide.setAttribute('x2', sx(at.x));
            guide.setAttribute('visibility', 'visible');
        }
        const host0 = host.getBoundingClientRect();
        tip.show(e.clientX - host0.left, e.clientY - host0.top, `${chart.x_label || 'x'}: ${formatNumber(at.x)}`, found.map((f) => [f.s.colour, f.s.name, formatNumber(f.p.y)]));
    });
    hit.addEventListener('mouseleave', () => {
        tip.hide();
        guide.setAttribute('visibility', 'hidden');
        marks.forEach((m) => m.setAttribute('visibility', 'hidden'));
    });
    root.appendChild(hit);
    host.prepend(root);
    return host;
}

/** One hue from light to dark for a value between 0 and 1. */
export function heatColour(share) {
    const stops = [[234, 242, 252], [88, 154, 231], [10, 54, 120]];
    const s = Math.min(1, Math.max(0, share)) * 2, k = Math.min(1, Math.floor(s));
    return stops[k].map((v, i) => Math.round(v + (stops[k + 1][i] - v) * (s - k)));
}

/** Line pieces where a raster crosses a level: [[x0, y0, x1, y1]] in the units of x and y. */
export function contour(x, y, z, level) {
    const out = [];
    for (let j = 0; j + 1 < y.length; j++) {
        for (let i = 0; i + 1 < x.length; i++) {
            const corners = [[x[i], y[j], z[j][i]], [x[i + 1], y[j], z[j][i + 1]], [x[i + 1], y[j + 1], z[j + 1][i + 1]], [x[i], y[j + 1], z[j + 1][i]]];
            const cuts = [];
            corners.forEach((a, k) => {
                const b = corners[(k + 1) % 4];
                if ((a[2] > level) === (b[2] > level)) return;
                const t = (level - a[2]) / (b[2] - a[2]);
                cuts.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
            });
            for (let k = 0; k + 1 < cuts.length; k += 2) out.push([...cuts[k], ...cuts[k + 1]]);
        }
    }
    return out;
}

/** A value over an area, with the outline of what lies there and the line of a limit. */
function heatChart(chart) {
    const { x, y, z } = chart, W = 860, left = 62, right = 130, top = 12, bottom = 44;
    const [x0, x1, y0, y1] = [x[0], x[x.length - 1], y[0], y[y.length - 1]];
    // A map has one scale; `height` stretches a raster of two different things, such as the hour over the day.
    const scale = chart.height ? (W - left - right) / (x1 - x0) : Math.min((W - left - right) / (x1 - x0), 460 / (y1 - y0));
    const rise = chart.height ? chart.height / (y1 - y0) : scale;
    const H = top + bottom + rise * (y1 - y0);
    const sx = (v) => left + (v - x0) * scale, sy = (v) => H - bottom - (v - y0) * rise;
    const flat = z.flat(), low = flat.reduce((a, b) => Math.min(a, b)), high = flat.reduce((a, b) => Math.max(a, b)), span = high - low || 1;
    const host = div('position:relative;');
    const root = svg('svg', { viewBox: `0 0 ${W} ${Math.round(H)}`, width: '100%', role: 'img', 'aria-label': chart.title });
    const canvas = document.createElement('canvas');
    canvas.width = x.length;
    canvas.height = y.length;
    const context = canvas.getContext('2d'), pixels = context.createImageData(x.length, y.length);
    z.forEach((row, j) => row.forEach((v, i) => {
        const at = 4 * ((y.length - 1 - j) * x.length + i);
        pixels.data.set([...heatColour((v - low) / span), 255], at);
    }));
    context.putImageData(pixels, 0, 0);
    root.appendChild(svg('image', { x: sx(x0), y: sy(y1), width: (x1 - x0) * scale, height: (y1 - y0) * rise, preserveAspectRatio: 'none', href: canvas.toDataURL() }));
    (chart.lines || []).forEach(([a, b]) => root.appendChild(svg('line', { x1: sx(a[0]), y1: sy(a[1]), x2: sx(b[0]), y2: sy(b[1]), stroke: '#ffffff', 'stroke-width': 1, 'stroke-opacity': 0.75 })));
    (chart.points || []).forEach((p) => root.appendChild(svg('circle', { cx: sx(p[0]), cy: sy(p[1]), r: 4, fill: '#ffffff', stroke: INK, 'stroke-width': 1.5 })));
    const crossed = chart.limit !== undefined && chart.limit > low && chart.limit < high;
    if (crossed) contour(x, y, z, chart.limit).forEach(([a, b, c, d]) => root.appendChild(svg('line', { x1: sx(a), y1: sy(b), x2: sx(c), y2: sy(d), stroke: '#dc3c3d', 'stroke-width': 2.5, 'stroke-linecap': 'round' })));
    const ticks = (own, a, b, count) => own || niceTicks(a, b, count).filter((t) => t >= a && t <= b).map((t) => [t, formatNumber(t)]);
    ticks(chart.x_ticks, x0, x1, 8).forEach(([t, text]) => root.appendChild(svg('text', { x: sx(t), y: H - bottom + 17, 'text-anchor': chart.x_ticks ? 'start' : 'middle', 'font-size': 11, fill: MUTED }, text)));
    ticks(chart.y_ticks, y0, y1, 6).forEach(([t, text]) => root.appendChild(svg('text', { x: left - 8, y: sy(t) + 4, 'text-anchor': 'end', 'font-size': 11, fill: MUTED }, text)));
    root.append(svg('text', { x: (sx(x0) + sx(x1)) / 2, y: H - 6, 'text-anchor': 'middle', 'font-size': 12, fill: MUTED }, chart.x_label || ''));
    // scale of the colours
    const bar = sx(x1) + 26, height = Math.min(200, sy(y0) - sy(y1));
    for (let k = 0; k < 40; k++) root.appendChild(svg('rect', { x: bar, y: sy(y1) + height * (1 - (k + 1) / 40), width: 14, height: height / 40 + 0.5, fill: `rgb(${heatColour((k + 0.5) / 40).join(',')})` }));
    [[high, 0], [(low + high) / 2, 0.5], [low, 1]].forEach(([v, share]) => root.appendChild(svg('text', { x: bar + 20, y: sy(y1) + height * share + (share === 0 ? 9 : share === 1 ? 0 : 4), 'font-size': 11, fill: INK }, `${formatNumber(v, 0)} ${chart.unit || ''}`)));
    if (crossed) root.append(svg('line', { x1: bar, x2: bar + 14, y1: sy(y1) + height + 22, y2: sy(y1) + height + 22, stroke: '#dc3c3d', 'stroke-width': 2.5 }), svg('text', { x: bar + 20, y: sy(y1) + height + 26, 'font-size': 11, fill: INK }, `limit ${formatNumber(chart.limit, 0)} ${chart.unit || ''}`));
    const tip = readout(host);
    const hit = svg('rect', { x: sx(x0), y: sy(y1), width: (x1 - x0) * scale, height: (y1 - y0) * rise, fill: 'transparent' });
    const nearest = (list, v) => list.reduce((best, a, i) => (Math.abs(a - v) < Math.abs(list[best] - v) ? i : best), 0);
    hit.addEventListener('mousemove', (e) => {
        const box = root.getBoundingClientRect(), k = W / box.width;
        const i = nearest(x, ((e.clientX - box.left) * k - left) / scale + x0), j = nearest(y, (H - bottom - (e.clientY - box.top) * k) / rise + y0);
        const host0 = host.getBoundingClientRect();
        tip.show(e.clientX - host0.left, e.clientY - host0.top, chart.height ? `${chart.x_label} ${formatNumber(x[i])}, ${chart.y_label} ${formatNumber(y[j])}` : `${formatNumber(x[i])}, ${formatNumber(y[j])} ${chart.x_label || ''}`, [[`rgb(${heatColour((z[j][i] - low) / span).join(',')})`, chart.title, `${formatNumber(z[j][i], 0)} ${chart.unit || ''}`]]);
    });
    hit.addEventListener('mouseleave', () => tip.hide());
    root.appendChild(hit);
    host.prepend(root);
    return host;
}

/** Radial feeders drawn straight: buses from left to right, side branches below. */
function schematicChart(chart) {
    const { nodes, edges } = chart;
    const columns = Math.max(...nodes.map((n) => n.x)) + 1, lanes = Math.max(...nodes.map((n) => n.y)) + 1;
    const step = Math.max(46, Math.min(130, 800 / columns)), band = 54, W = Math.max(860, columns * step + 60), H = lanes * band + 30;
    const px = (n) => 40 + n.x * step, py = (n) => 26 + n.y * band;
    const host = div('position:relative;'), scroll = div('overflow-x:auto;');
    const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, width: W > 860 ? W : '100%', role: 'img', 'aria-label': chart.title });
    const tip = readout(host);
    const hover = (node, title, info, colour) => {
        node.addEventListener('mousemove', (e) => { const box = host.getBoundingClientRect(); tip.show(e.clientX - box.left, e.clientY - box.top, title, info.map(([n, v]) => [colour, n, v])); });
        node.addEventListener('mouseleave', () => tip.hide());
        return node;
    };
    const colour = (tone) => (tone === 'bad' ? '#dc3c3d' : INK);
    edges.forEach((e) => {
        const a = nodes[e.from], b = nodes[e.to];
        const d = a.y === b.y ? `M${px(a)},${py(a)}H${px(b)}` : `M${px(a)},${py(a)}V${py(b)}H${px(b)}`;
        root.append(svg('path', { d, fill: 'none', stroke: colour(e.tone), 'stroke-width': e.line ? 2 : 4, 'stroke-dasharray': e.line ? 'none' : '2 3' }), hover(svg('path', { d, fill: 'none', stroke: 'transparent', 'stroke-width': 14 }), e.name, e.info, colour(e.tone)));
    });
    const most = Math.max(4, Math.floor(step / 6.2));
    nodes.forEach((n) => {
        const x = px(n), y = py(n), name = String(n.name);
        if (n.load) root.append(svg('path', { d: `M${x},${y}v14m-4,0h8l-4,7z`, fill: MUTED, stroke: MUTED, 'stroke-width': 1.2 }));
        root.append(svg('line', { x1: x, x2: x, y1: y - 9, y2: y + 9, stroke: colour(n.tone), 'stroke-width': n.head ? 6 : 4, 'stroke-linecap': 'round' }),
            svg('text', { x, y: y - 14, 'text-anchor': 'middle', 'font-size': 10.5, fill: n.tone === 'bad' ? '#dc3c3d' : INK }, name.length > most ? `${name.slice(0, most - 1)}…` : name),
            hover(svg('rect', { x: x - 10, y: y - 22, width: 20, height: 44, fill: 'transparent' }), name, n.info, colour(n.tone)));
    });
    scroll.appendChild(root);
    host.prepend(scroll);
    return host;
}

/** DOM element for one chart of a study result. */
export function studyChart(chart) {
    const wrap = div('border:1px solid #e3e6e9;border-radius:8px;padding:10px 14px;');
    const own = { gantt: () => ganttChart(chart, chart.series), heatmap: () => heatChart(chart), schematic: () => schematicChart(chart) }[chart.type];
    if (own) {
        wrap.appendChild(own());
        return wrap;
    }
    const { shown, hidden } = assignColours(chart.series);
    if (!shown.length) return wrap;
    const bars = chart.type === 'bar';
    if (shown.length > 1) wrap.appendChild(legend(shown, bars));
    wrap.appendChild(bars ? barChart(chart, shown) : xyChart(chart, shown));
    if (hidden) wrap.appendChild(div(`font-size:12px;color:${MUTED};`, `${hidden} more in the table below.`));
    return wrap;
}
