/**
 * Onshore substation of the Offshore Wind Farm Design: drawings for a report. General arrangement with dimensions, sections cut from the model, and the equipment
 * with its coordinates, on sheets with a title block like the single line diagram. No DOM access; scripts/owf-onshore-station.test.js.
 */
import { textWidth } from '../../utils/vectorDrawing.js?v=ecaa69fcf6';
import { L, M, PAPER, S, heading, newSheet, notes, tableSheets } from '../singleLine.js?v=850c91fe65';
import { FENCE, fireDistance } from './sizes.js?v=e2182ef40d';
import { extent } from './compose.js?v=55e7b014cd';
import { heights } from './details.js?v=eb49d1aa53';
import { inLayout, onSite, surveyGrid, toLatLng } from './place.js?v=4950881f96';
import { planLabels, planShapes, voltageColor } from './plan.js?v=45fa2b2b5e';
import { stationSolids } from './solids.js?v=d77d25c04e';
import { stationFacts, yardName } from './station.js?v=fbee40e647';

const SCALES = [50, 100, 200, 250, 500, 1000, 2000, 5000];
const WIDTH = { 1: 0.13, 2: 0.2, 3: 0.35, 4: 0.55 };
const DIM = '#455a64';
const fix = (v, d = 1) => v.toFixed(d);
const g = (v) => String(Number(Number(v).toPrecision(4)));

/** Room for the drawing on a paper, without the strip at the right. */
const roomOf = (paper) => [PAPER[paper][0] - 20 - 10 - 88 - 6, PAPER[paper][1] - 26];

/** Paper and scale for w x h metres: the smallest paper that shows it at 1:500 or larger, or the largest scale on the paper that is asked for. */
function fitScale(w, h, wanted, more = [30, 46], most = 500) {
    const fits = (paper, scale) => { const [a, b] = roomOf(paper); return w * 1000 / scale + more[0] <= a && h * 1000 / scale + more[1] <= b; };
    if (PAPER[wanted]) return [wanted, SCALES.find((s) => fits(wanted, s)) || SCALES[SCALES.length - 1]];
    for (const paper of ['A3', 'A2', 'A1', 'A0']) { const scale = SCALES.find((s) => s >= 200 && s <= most && fits(paper, s)); if (scale) return [paper, scale]; }
    return ['A0', SCALES.find((s) => fits('A0', s)) || SCALES[SCALES.length - 1]];
}

/** A line cut off at the edges of a rectangle [x, y, w, h], or null. */
function clip([x1, y1], [x2, y2], [x, y, w, h]) {
    let [a, b] = [0, 1];
    const [dx, dy] = [x2 - x1, y2 - y1];
    for (const [p, q] of [[-dx, x1 - x], [dx, x + w - x1], [-dy, y1 - y], [dy, y + h - y1]]) {
        if (!p) { if (q < 0) return null; continue; }
        const r = q / p;
        if (p < 0) { if (r > b) return null; a = Math.max(a, r); } else { if (r < a) return null; b = Math.min(b, r); }
    }
    return [[x1 + a * dx, y1 + a * dy], [x1 + b * dx, y1 + b * dy]];
}

/** Dimension between two places on a line: flat (y the same) or upright. Texts that do not fit stand beside it. */
function dimension(sheet, from, to, at, text, { upright = false, size = S } = {}) {
    const p = (a, b) => (upright ? [b, a] : [a, b]);
    const [a, b] = [Math.min(from, to), Math.max(from, to)];
    sheet.line(...p(a, at), ...p(b, at), { width: 0.13, stroke: DIM });
    [a, b].forEach((v) => sheet.line(...p(v - 0.7, at + (upright ? 0.7 : 0.7)), ...p(v + 0.7, at - 0.7), { width: 0.25, stroke: DIM }));
    const room = b - a;
    const w = textWidth(text, size);
    if (upright) sheet.text(at - 0.8, (a + b) / 2, text, { size, align: 'center', angle: -90, color: DIM });
    else if (w < room - 0.6) sheet.text((a + b) / 2, at - 0.8, text, { size, align: 'center', color: DIM });
    else sheet.text((a + b) / 2 + 0.75, at - 1, text, { size: Math.min(size, 1.9), angle: -90, align: 'left', color: DIM });
}

function northArrow(sheet, x, y, angle) {
    const a = angle * Math.PI / 180;
    const [n, e] = [[Math.sin(a), -Math.cos(a)], [Math.cos(a), Math.sin(a)]];       // north and east on the sheet, y down
    const at = (p, q) => [x + n[0] * p + e[0] * q, y + n[1] * p + e[1] * q];
    sheet.circle(x, y, 8, { width: 0.2, stroke: DIM });
    sheet.poly([at(7, 0), at(-4, 3), at(-2, 0)], { width: 0.2, fill: '#1f2d3a', stroke: '#1f2d3a' }, true);
    sheet.poly([at(7, 0), at(-4, -3), at(-2, 0)], { width: 0.2, stroke: '#1f2d3a' }, true);
    const [tx, ty] = at(10.5, 0);
    sheet.text(tx, ty + 1.1, 'N', { size: 3.2, bold: true, align: 'center' });
}

function scaleBar(sheet, x, y, scale) {
    const step = [1, 2, 5, 10, 20, 50, 100].find((v) => v * 1000 / scale >= 12) || 200;
    const w = step * 1000 / scale;
    for (let i = 0; i < 4; i++) sheet.rect(x + i * w, y, w, 1.6, { width: 0.15, fill: i % 2 ? '#ffffff' : '#1f2d3a', stroke: '#1f2d3a' });
    for (let i = 0; i <= 4; i++) sheet.text(x + i * w, y + 4.4, `${i * step}${i === 4 ? ' m' : ''}`, { size: S, align: 'center' });
}

/** Symbols of the plan with their names, in the strip at the right. */
function planLegend(sheet, st) {
    heading(sheet, 'Symbols');
    const { strip } = sheet;
    const c = voltageColor(st.need.kvGrid, st.need);
    const kinds = new Set(st.details.devices.map((d) => d.kind));
    const rows = [
        ['breaker', 'Circuit breaker', (x, y) => sheet.rect(x - 1, y - 1.9, 2, 3.8, { width: 0.13, fill: c, stroke: c })], ['ct', 'Current transformer', (x, y) => { sheet.circle(x, y, 1.3, { width: 0.25, stroke: c }); sheet.circle(x, y, 0.45, { width: 0.1, fill: c, stroke: c }); }],
        ['vt', 'Voltage transformer', (x, y) => { sheet.circle(x, y, 1.2, { width: 0.25, stroke: c }); sheet.line(x - 0.8, y, x + 0.8, y, { width: 0.15, stroke: c }); }], ['arrester', 'Surge arrester', (x, y) => sheet.poly([[x, y - 1.3], [x + 1.1, y + 0.8], [x - 1.1, y + 0.8]], { width: 0.25, stroke: c }, true)],
        ['disconnector', 'Disconnector', (x, y) => { sheet.line(x, y - 2, x, y + 2, { width: 0.35, stroke: c }); [-1.7, 1.7].forEach((d) => sheet.rect(x - 0.6, y + d - 0.6, 1.2, 1.2, { width: 0.2, fill: '#ffffff', stroke: c })); }], ['pantograph', 'Busbar disconnector', (x, y) => sheet.poly([[x, y - 1.3], [x + 1.3, y], [x, y + 1.3], [x - 1.3, y]], { width: 0.25, stroke: c }, true)],
        ['earthing', 'Earthing switch', (x, y) => { sheet.rect(x - 0.7, y - 0.7, 1.4, 1.4, { width: 0.25, stroke: c }); sheet.line(x + 0.7, y, x + 2.6, y, { width: 0.15, stroke: c }); }], ['cableEnd', 'Cable sealing end', (x, y) => { sheet.rect(x - 1.2, y - 1.2, 2.4, 2.4, { width: 0.13 }); sheet.circle(x, y, 0.8, { width: 0.1, fill: '#37474f', stroke: '#37474f' }); }],
        ['post', 'Post insulator', (x, y) => sheet.rect(x - 0.7, y - 0.7, 1.4, 1.4, { width: 0.13, fill: '#b0bec5' })], [null, 'Lightning mast', (x, y) => { sheet.circle(x, y, 1.3, { width: 0.2 }); sheet.line(x - 1.3, y, x + 1.3, y, { width: 0.13 }); sheet.line(x, y - 1.3, x, y + 1.3, { width: 0.13 }); }],
        [null, 'Cable in the ground', (x, y) => sheet.line(x - 3, y, x + 3, y, { width: 0.35, stroke: c, dash: [1.6, 0.9] })], [null, 'Fire wall', (x, y) => sheet.rect(x - 2.5, y - 0.4, 5, 0.8, { width: 0.1, fill: '#8d3b2f', stroke: '#8d3b2f' })]
    ].filter(([k, name]) => (!k || kinds.has(k)) && (name !== 'Fire wall' || st.details.walls.length) && (name !== 'Lightning mast' || st.details.masts.length));
    rows.forEach(([, name, draw], i) => {
        const x = strip.x + (i % 2) * strip.w / 2;
        const y = strip.y + 1 + Math.floor(i / 2) * 5.6;
        draw(x + 4, y);
        sheet.text(x + 9, y + 0.8, name, { size: S });
    });
    strip.y += Math.ceil(rows.length / 2) * 5.6 + 1;
    [...new Set([st.need.kvGrid, ...(st.need.direct ? [] : [st.need.kvExport])])].forEach((kv, i) => { sheet.line(strip.x + i * 30, strip.y, strip.x + 7 + i * 30, strip.y, { width: 0.9, stroke: voltageColor(kv, st.need) }); sheet.text(strip.x + 9 + i * 30, strip.y + 0.8, `${g(kv)} kV`, { size: S }); });
    strip.y += 7;
}

function arrangement(st, meta, wanted, poland) {
    const { layout, details, need, pose } = st;
    const f = details.fence;
    const [w, h] = [f[2] - f[0], f[3] - f[1]];
    const [paper, scale] = fitScale(w, h, wanted);
    const sheet = newSheet(paper, 'Onshore substation, general arrangement', { ...meta, scale: `1:${scale}` });
    const { area } = sheet;
    const k = 1000 / scale;
    const [x0, y0] = [area.x + 14 + Math.max(0, (area.w - 14 - w * k - 6) / 2), area.y + 20 + Math.max(0, (area.h - 20 - h * k - 18) / 2)];
    const P = ([u, v]) => [x0 + (u - f[0]) * k, y0 + (f[3] - v) * k];
    const frame = [area.x, area.y, area.w, area.h];
    const inside = (p) => p[0] >= frame[0] && p[0] <= frame[0] + frame[2] && p[1] >= frame[1] && p[1] <= frame[1] + frame[3];
    const line = (pts, style) => pts.slice(1).forEach((p, i) => { const c = clip(pts[i], p, frame); if (c) sheet.poly(c, style); });
    // the border of the plot, as far as it lies on the sheet
    if (st.ring) { const ring = st.ring.map((p) => P(inLayout(p, pose))); line([...ring, ring[0]], { width: 0.35, stroke: '#6a1b9a', dash: [4, 1.6] }); }
    st.power.forEach((l) => { const pts = l.pts.map((p) => P(inLayout(p, pose))); line(pts, { width: 0.35, stroke: '#c2185b', dash: [6, 1.5, 1, 1.5] }); });
    const fine = scale <= 500;
    planShapes(st).forEach((s) => {
        if (!fine && /^(DEVICES|INNER)/.test(s.layer) && s.c) return;
        const style = { width: WIDTH[s.w] * (fine ? 1 : 0.7), stroke: s.stroke === 'none' ? null : s.stroke, fill: s.fill || null, ...(s.dash ? { dash: s.dash } : {}) };
        if (s.c) { const [x, y] = P(s.c); if (inside([x, y])) sheet.circle(x, y, Math.max(0.15, s.r * k), style); return; }
        const pts = s.pts.map(P);
        if (!s.closed) line(pts, style);
        else if (s.hole) sheet.path([...pts.map((p, i) => [i ? 'L' : 'M', ...p]), ['Z'], ...[...s.hole].reverse().map(P).map((p, i) => [i ? 'L' : 'M', ...p]), ['Z']], style);
        else if (pts.every(inside)) sheet.poly(pts, style, true);
        else if (s.stroke !== 'none') line([...pts, pts[0]], style);
        else { const c = pts.map(([x, y]) => [Math.min(frame[0] + frame[2], Math.max(frame[0], x)), Math.min(frame[1] + frame[3], Math.max(frame[1], y))]); sheet.poly(c, style, true); }
    });
    // names on a white ground
    const boxes = [];
    const label = (text, sub, x, y, align, bold = true, size = fine ? M : 1.9) => {
        const rows = [[text, bold], ...(sub ? [[sub, false]] : [])];
        const tw = Math.max(...rows.map(([t, b]) => textWidth(t, size, b)));
        const left = align === 'center' ? x - tw / 2 : align === 'right' ? x - tw : x;
        const box = [left - 0.5, y - size * 0.85, tw + 1, rows.length * size * 1.25 + 0.2];
        if (!inside([box[0], box[1]]) || !inside([box[0] + box[2], box[1] + box[3]]) || boxes.some((q) => box[0] < q[0] + q[2] && q[0] < box[0] + box[2] && box[1] < q[1] + q[3] && q[1] < box[1] + box[3])) return;
        boxes.push(box);
        sheet.rect(...box, { width: 0.05, fill: '#ffffff', stroke: null });
        rows.forEach(([t, b], i) => sheet.text(x, y + i * size * 1.25, t, { size, bold: b, align }));
    };
    planLabels(st).filter((l) => !l.bay).forEach((l) => {
        const [x, y] = P(l.at);
        const b = layout.blocks.find((q) => q.id === l.id);
        if (['trafo', 'reactor', 'filterReactor'].includes(b?.kind)) { const r = extent(b); const [x1, y1] = P([r[0], r[1]]); label(b.name, l.sub, (x1 + P([r[2], 0])[0]) / 2, y1 + M + 0.6, 'center'); } else label(b ? b.name : l.text, l.sub, x, y, { middle: 'center', start: 'left', end: 'right' }[l.side]);
    });
    planLabels(st).filter((l) => l.bay && l.room * k > 9).forEach((l) => { const [x, y] = P(l.at); label(l.text, '', x, y, 'center', false, 1.9); });
    // dimensions: the fence, the bays above it, and the rows at the left
    dimension(sheet, P([f[0], 0])[0], P([f[2], 0])[0], y0 - 9.5, `${fix(w)} m`, { size: M });
    dimension(sheet, P([0, f[3]])[1], P([0, f[1]])[1], x0 - 9.5, `${fix(h)} m`, { upright: true, size: M });
    const main = layout.yards.find((y) => y.id === 'M') || layout.blocks.find((b) => b.id === 'M');
    const across = main?.bays && layout.yards.length ? (main.a ? [f[0], main.left, ...main.bays.flatMap((b) => (b.kind === 'coupler' ? [b.u, b.u + b.w / 2] : [b.u + b.w / 2])), f[2]] : [f[0], ...extent(main).filter((_, i) => i % 2 === 0), f[2]]) : [f[0], ...(main ? extent(main).filter((_, i) => i % 2 === 0) : []), f[2]];
    const chain = (list) => [...new Set(list.map((v) => Math.round(v * 100) / 100))].sort((a, b) => a - b).filter((v, i, all) => !i || v - all[i - 1] > 0.6);
    chain(across).forEach((v, i, all) => { if (i) dimension(sheet, P([all[i - 1], 0])[0], P([v, 0])[0], y0 - 4, fix(v - all[i - 1])); });
    const rows = [f[1], f[3], ...details.roads.filter((r) => r.kind === 'way').flatMap((r) => [r.rect[1], r.rect[3]]), ...(details.ring ? [details.ring[1] - layout.road.way / 2, details.ring[1] + layout.road.way / 2, details.ring[3] - layout.road.way / 2, details.ring[3] + layout.road.way / 2] : []), ...(main?.a ? [main.v, main.v + main.span] : [])];
    chain(rows).forEach((v, i, all) => { if (i) dimension(sheet, P([0, v])[1], P([0, all[i - 1]])[1], x0 - 4, fix(v - all[i - 1]), { upright: true }); });

    // where the sections of the next sheet are cut
    cutsOf(st).forEach((c) => [[f[3], -1], [f[1], 1]].forEach(([v, s]) => {
        const [x, y] = P([c.u, v]);
        const y1 = y + s * (s < 0 ? 12.6 : 2.5);
        sheet.line(x, y1, x, y1 + s * 5, { width: 0.6 });
        sheet.line(x, y1 + s * 2.5, x + 2.6, y1 + s * 2.5, { width: 0.3 });
        sheet.poly([[x + 3.8, y1 + s * 2.5], [x + 2.4, y1 + s * 2.5 - 0.7], [x + 2.4, y1 + s * 2.5 + 0.7]], { width: 0.1, fill: '#000000' }, true);
        sheet.text(x - 2.4, y1 + s * 2.5 + 1.1, c.name, { size: 3, bold: true, align: 'center' });
    }));

    northArrow(sheet, area.x + area.w - 13, area.y + 14, pose.angle);
    scaleBar(sheet, area.x + 16, area.y + area.h - 6.5, scale);
    // strip: symbols, coordinates of the fence, notes
    planLegend(sheet, st);
    const grid = surveyGrid(...st.origin, poland);
    heading(sheet, 'Corners of the fence');
    sheet.text(sheet.strip.x, sheet.strip.y - 0.6, grid.name, { size: S, color: DIM });
    sheet.strip.y += 2.6;
    ['A', 'B', 'C', 'D'].forEach((name, i) => {
        const c = [[f[0], f[3]], [f[2], f[3]], [f[2], f[1]], [f[0], f[1]]][i];
        const [x, y] = P(c);
        sheet.circle(x, y, 0.7, { width: 0.2, fill: '#1f2d3a', stroke: '#1f2d3a' });
        sheet.text(x + (i === 0 || i === 3 ? -2.4 : 1.2), y + (i < 2 ? -1 : 3), name, { size: M, bold: true });
        const [e, n] = grid.of(...toLatLng(onSite(c, pose), st.origin));
        sheet.text(sheet.strip.x, sheet.strip.y, name, { size: S, bold: true });
        sheet.text(sheet.strip.x + 5, sheet.strip.y, `E ${e.toFixed(1)}`, { size: S });
        sheet.text(sheet.strip.x + 32, sheet.strip.y, `N ${n.toFixed(1)}`, { size: S });
        sheet.strip.y += 3;
    });
    sheet.strip.y += 3.5;
    const facts = stationFacts(st);
    const oil = Math.max(0, ...layout.blocks.map((b) => b.oil || 0));
    notes(sheet, 'Notes', [
        `${g(need.mw)} MW. ${facts.switchgear}. Fence ${fix(facts.fenceM, 0)} m long, ${FENCE} m high; ground inside ${fix(facts.ha, 2)} ha${st.plotHa ? ` of a plot of ${fix(st.plotHa, 1)} ha` : ''}.`,
        `Dimensions in metres. Bay widths: ${[...new Map(layout.yards.map((y) => [y.kv, `${g(y.kv)} kV ${g(y.a.bay)} m`])).values()].join(', ') || 'none in the open air'}. Order and distances of the devices in a bay after a published 380 kV substation, scaled for other voltages.`,
        `Way for the transformers ${layout.road.way} m wide, ${layout.road.stand} m in front of their stands${oil >= 45 ? `; ${fireDistance(oil)} m between units with more than 45 m³ of oil, or a fire wall` : ''}.`,
        'Sizes of transformers, reactors, STATCOMs, filters and buildings are planning values: replace them with those of the manufacturers.',
        'Not shown: earthing system, drainage, oil separators, cable ducts and lighting. The lightning masts are placed by rule, their protected zone is not calculated.'
    ]);
    return sheet;
}

// ---- sections -------------------------------------------------------------------------------------------------------------------------------------

/** Outline of points in a plane (monotone chain). */
function hull(points) {
    const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const half = (list) => list.reduce((h, q) => { while (h.length > 1 && turn(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop(); h.push(q); return h; }, []);
    const [a, b] = [half(p), half([...p].reverse())];
    return [...a.slice(0, -1), ...b.slice(0, -1)];
}

/** What a cut along v at u shows: outlines in (v, z), the far ones first. */
function sectionShapes(st, u, [low, high]) {
    const solids = stationSolids(st, { fence: false, scale: false });
    const whole = new Set(st.layout.blocks.filter((b) => { const r = extent(b); return r[0] <= u && r[2] >= u; }).map((b) => b.id));
    const phase = Math.min(...st.layout.yards.map((y) => y.a.phase), 5) * 0.5;
    const pitch = Math.max(0, ...st.layout.yards.map((y) => y.a.bay)) * 0.62;
    const out = [];
    Object.entries(solids.shapes).forEach(([shape, d]) => {
        for (let i = 0; i < d.length; i += 18) {
            const [X, Y, Z, T] = [0, 3, 6, 9].map((k) => [d[i + k], d[i + k + 1], d[i + k + 2]]);
            const owner = solids.owners[d[i + 17]];
            if (owner === 'trees' || owner === 'cars') continue;
            const mid = [0, 1, 2].map((k) => T[k] + Z[k] / 2);
            const reach = (Math.abs(Z[0]) + (shape === 'box' ? Math.abs(X[0]) + Math.abs(Y[0]) : 0)) / 2;
            const cut = Math.abs(mid[0] - u) <= reach && reach > phase;                 // runs across the section, like a busbar
            const off = cut ? 0 : mid[0] - u;
            const near = whole.has(owner) || Math.abs(off) <= phase * 0.95;
            if (!near && (off < 0 || off > pitch)) continue;
            const v = [T[1], T[1] + Z[1]];
            if (Math.max(...v) + 6 < low || Math.min(...v) - 6 > high) continue;
            const taper = d[i + 12];
            const r = Math.min(Math.hypot(...X), Math.hypot(...Y)) * (shape === 'box' ? 0.5 : 1);
            const back = !near;
            const color = [d[i + 13], d[i + 14], d[i + 15]];
            if (shape !== 'box' && shape !== 'ball' && r < 0.07) { out.push({ depth: off, back, line: [[T[1], T[2]], [T[1] + Z[1], T[2] + Z[2]]], color }); continue; }
            const pts = [];
            if (shape === 'ring') { for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6; pts.push([T[1] + X[1] * Math.cos(a) + Y[1] * Math.sin(a), T[2] + X[2] * Math.cos(a) + Y[2] * Math.sin(a) + (k % 2 ? 0.06 : -0.06)]); } } else {
                const round = shape === 'box' ? [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]] : Array.from({ length: 10 }, (_, k) => [Math.cos(k * Math.PI / 5), Math.sin(k * Math.PI / 5)]);
                const thin = shape === 'insulator' ? 0.72 : 1;
                [0, 1].forEach((t) => round.forEach(([p, q]) => { const m = (t ? taper : 1) * thin; pts.push([1, 2].map((c) => T[c] + X[c] * p * m + Y[c] * q * m + Z[c] * t)); }));
            }
            out.push({ depth: off, back, pts: hull(pts), color, insulator: shape === 'insulator' ? { a: T, b: [T[0] + Z[0], T[1] + Z[1], T[2] + Z[2]], r } : null });
        }
    });
    return out.sort((a, b) => b.depth - a.depth);
}

const tint = ([r, q, b]) => `#${[r, q, b].map((c) => Math.round(255 - (255 - c) * 0.42).toString(16).padStart(2, '0')).join('')}`;
const TAGS = { breaker: 'CB', ct: 'CT', vt: 'VT', arrester: 'SA', disconnector: 'DS', earthing: 'ES', cableEnd: 'CSE', high: 'PI', post: 'PI', pantograph: 'BD', gantry: 'G' };
const TAG_NAMES = { CB: 'circuit breaker', CT: 'current transformer', VT: 'voltage transformer', SA: 'surge arrester', DS: 'disconnector', ES: 'earthing switch', CSE: 'cable sealing end', PI: 'post insulator', BD: 'busbar disconnector', G: 'gantry' };

/** Where the station is cut: along a transformer with its bays, and along a bay of the grid or export circuits. */
function cutsOf(st) {
    const { layout, details } = st;
    const cuts = [];
    const main = layout.yards.find((y) => y.id === 'M');
    const f = details.fence;
    const t = layout.blocks.find((b) => b.kind === 'trafo') || layout.blocks.find((b) => b.kind === 'reactor') || layout.blocks.find((b) => ['hall', 'statcom', 'converter'].includes(b.kind));
    const bayOf = (y, kind) => y?.bays.find((b) => b.kind === kind);
    const axis = bayOf(main, 'trafo')?.u ?? bayOf(main, 'reactor')?.u ?? t?.u;
    if (axis !== undefined) cuts.push({ name: 'A', u: axis, title: t?.kind === 'trafo' ? `through ${t.name.toLowerCase()} and its bays` : 'through the bays', from: f[3], to: f[1] });
    const grid = bayOf(main, 'grid') || bayOf(main, 'cable');
    if (grid) cuts.push({ name: 'B', u: grid.u, title: grid.kind === 'grid' ? 'through a bay of the grid connection' : 'through a bay of an export circuit', from: main.v + main.span + (grid.side > 0 ? grid.depth : 0) + 4, to: main.v - (grid.side < 0 ? grid.depth : 0) - 4 });
    return cuts;
}

function sections(st, meta, wanted) {
    const { layout, details, need } = st;
    const f = details.fence;
    const cuts = cutsOf(st);
    if (!cuts.length) return null;
    const mast = Math.max(12, ...cuts.map(() => Math.max(...layout.yards.map((y) => y.a.bus + 3), ...layout.blocks.map((b) => b.z || 0), 12)));
    // rows of the same scale: a long section goes on below
    const plan = (paper, scale) => {
        const [w, h] = roomOf(paper);
        const room = (w - 16) * scale / 1000;
        const rows = cuts.flatMap((c) => { const n = Math.max(1, Math.ceil((c.from - c.to) / room - 0.02)); const part = (c.from - c.to) / n; return Array.from({ length: n }, (_, i) => ({ ...c, part: n > 1 ? i + 1 : 0, a: c.from - i * part, b: c.from - (i + 1) * part })); });
        const each = mast * 1000 / scale + 30;
        return rows.length * each <= h ? { rows, each, scale, paper } : null;
    };
    const tries = (PAPER[wanted] ? [wanted] : ['A3', 'A2', 'A1', 'A0']).flatMap((paper) => [100, 200, 250, 500, 1000].map((scale) => plan(paper, scale))).filter(Boolean);
    const best = tries.find((x) => x.scale <= (PAPER[wanted] ? 1000 : 250)) || tries[0];
    if (!best) return null;
    const sheet = newSheet(best.paper, 'Onshore substation, sections', { ...meta, scale: `1:${best.scale}` });
    const { area } = sheet;
    const k = 1000 / best.scale;
    const used = new Set();
    best.rows.forEach((row, i) => {
        const ground = area.y + 8 + i * best.each + mast * k + 4;
        const x0 = area.x + 8 + Math.max(0, (area.w - 16 - (row.a - row.b) * k) / 2);
        const P = (v, z) => [x0 + (row.a - v) * k, ground - z * k];
        const frame = [x0 - 2, ground - (mast + 6) * k, (row.a - row.b) * k + 4, (mast + 6) * k + 0.01];
        sheet.text(area.x + 6, ground - mast * k - 5, `Section ${row.name}-${row.name} ${row.title}${row.part ? `, part ${row.part}` : ''}`, { size: L, bold: true });
        sectionShapes(st, row.u, [row.b, row.a]).forEach((s) => {
            const stroke = s.back ? '#a9b4bc' : '#26323a';
            if (s.line) { const c = clip(P(...s.line[0]), P(...s.line[1]), frame); if (c) sheet.poly(c, { width: s.back ? 0.1 : 0.18, stroke }); return; }
            const pts = s.pts.map((p) => P(...p));
            if (pts.some((p) => p[0] < frame[0] || p[0] > frame[0] + frame[2] || p[1] < frame[1])) return;
            sheet.poly(pts, { width: s.back ? 0.08 : 0.13, stroke, fill: s.back ? '#ffffff' : tint(s.color) }, true);
            if (s.insulator && !s.back && k > 3) {
                const { a, b, r } = s.insulator;
                const l = Math.hypot(b[1] - a[1], b[2] - a[2]);
                if (l > 0.6) { const [dv, dz] = [(b[1] - a[1]) / l, (b[2] - a[2]) / l]; for (let q = 0.25; q < l - 0.1; q += 0.32) { const [v, z] = [a[1] + dv * q, a[2] + dz * q]; sheet.line(...P(v - dz * r, z + dv * r), ...P(v + dz * r, z - dv * r), { width: 0.12, stroke }); } }
            }
        });
        const span = (list) => list.filter((v) => v <= row.a + 0.01 && v >= row.b - 0.01);
        sheet.line(P(row.a, 0)[0] - 2, ground, P(row.b, 0)[0] + 2, ground, { width: 0.5 });
        // roads with the room a vehicle needs, and the fence
        details.roads.filter((r) => ['way', 'service'].includes(r.kind) && r.rect[0] <= row.u && r.rect[2] >= row.u).forEach((r) => {
            if (r.rect[1] < row.b || r.rect[3] > row.a) return;
            const clear = r.kind === 'way' ? 5.5 : 4;
            const [x1, y1] = P(r.rect[3], clear);
            const [x2] = P(r.rect[1], 0);
            sheet.rect(x1, y1, x2 - x1, ground - y1, { width: 0.13, stroke: '#7d8a94', dash: [1.2, 0.8] });
            sheet.text((x1 + x2) / 2, ground - 0.9, `Road ${g(r.w)} m`, { size: 1.8, align: 'center', color: DIM });
            sheet.text((x1 + x2) / 2, y1 + 2.4, `${clear.toFixed(1)} m clear`, { size: 1.8, align: 'center', color: DIM });
        });
        span([f[1], f[3]]).forEach((v) => { sheet.line(...P(v, 0), ...P(v, FENCE), { width: 0.4 }); sheet.text(P(v, 0)[0] + (v === f[3] ? 1.2 : -1.2), P(v, FENCE)[1] + 1, `Fence ${FENCE} m`, { size: S, align: v === f[3] ? 'left' : 'right' }); });
        // devices on the axis with their distances
        const list = details.devices.filter((d) => Math.abs(d.u - row.u) < 1.3 && TAGS[d.kind]).map((d) => [d.v, TAGS[d.kind]]);
        layout.blocks.filter((b) => { const r = extent(b); return r[0] <= row.u && r[2] >= row.u; }).forEach((b) => { const r = extent(b); list.push([r[1], ''], [r[3], '']); const [x, y] = P(b.v, 0); if (b.v <= row.a && b.v >= row.b) sheet.text(x, y + 13, b.name, { size: S, bold: true, align: 'center' }); });
        const marks = [...span(list.map((x) => x[0]))].sort((p, q) => q - p).filter((v, n, all) => !n || all[n - 1] - v > 0.4);
        const all = [row.a, ...marks, row.b].filter((v, n, x) => !n || x[n - 1] - v > 0.4);
        all.forEach((v, n) => { if (n) dimension(sheet, P(all[n - 1], 0)[0], P(v, 0)[0], ground + 8, fix(all[n - 1] - v)); });
        list.filter(([v, tag]) => tag && v <= row.a && v >= row.b).forEach(([v, tag]) => { used.add(tag); sheet.text(P(v, 0)[0], ground + 3.4, tag, { size: 1.9, align: 'center', bold: true }); });
        // heights of the busbars and connections
        layout.yards.forEach((y) => {
            if (y.left > row.u || y.right < row.u) return;
            const z = heights(y.a);
            const side = y.bays.find((b) => Math.abs(b.u - row.u) < b.w / 2)?.side || -1;
            [[y.v + (side < 0 ? y.span + 1.6 : -1.6), z.high], [y.v + (side < 0 ? y.span + 3.4 : -3.4), z.low]].forEach(([v, h]) => {
                if (v > row.a - 0.5 || v < row.b + 0.5) return;
                const [x, top] = P(v, h);
                dimension(sheet, top, ground, x, `${fix(h)} m`, { upright: true });
            });
        });
    });
    heading(sheet, 'Abbreviations');
    [...used].sort().forEach((tag) => { sheet.text(sheet.strip.x, sheet.strip.y, tag, { size: S, bold: true }); sheet.text(sheet.strip.x + 9, sheet.strip.y, TAG_NAMES[tag], { size: S }); sheet.strip.y += 3.2; });
    sheet.strip.y += 4;
    const levels = [...new Map(layout.yards.map((y) => [y.kv, y.a])).values()];
    notes(sheet, 'Notes', [
        'Each section shows the middle phase of the bays it runs through. Grey: supports of the busbars and equipment behind it.',
        ...levels.map((a) => `${g(a.kv)} kV: clearance to earth ${g(a.clear)} m, phases ${g(a.phase)} m apart, busbars ${g(a.bus)} m high, connections ${g(a.low)} m and ${g(a.overRoad)} m over the service road.`),
        `Clear height on the way of the transformers 5.5 m. ${details.devices.some((x) => x.kind === 'gantry') ? 'Overhead lines end at a gantry.' : 'The circuits leave the station as cables in the ground.'}`,
        'Distances in metres. Preliminary design: foundations, cable basements and the slope of the ground are not shown.'
    ]);
    return sheet;
}

/** The drawing set of the station: [sheets]. options: { meta: title block, paper: 'auto' or a key of PAPER, poland: coordinates in the Polish grid } */
export function stationSheets(st, { meta = {}, paper = 'auto', poland = false } = {}) {
    const facts = stationFacts(st);
    const { pose, need } = st;
    const grid = surveyGrid(...st.origin, poland);
    const at = (e) => grid.of(e.lat, e.lng).map((v) => v.toFixed(1));
    const tables = tableSheets([
        ['Equipment', [['Equipment'], ['Data'], ['Length\nm', 'right'], ['Width\nm', 'right'], ['Height\nm', 'right'], ['Easting\nm', 'right'], ['Northing\nm', 'right']],
            st.equipment.map((e) => [e.name, e.short || e.rating, fix(e.w), fix(e.h), e.z ? fix(e.z) : null, ...at(e)])],
        ['Ground', [['Quantity'], ['Value', 'right'], ['Unit']], [['Inside the fence', fix(facts.ha, 2), 'ha'], ...(st.plotHa ? [['Plot', fix(st.plotHa, 2), 'ha']] : []), ['Fence', fix(facts.fenceM, 0), 'm'], ['Roads', fix(facts.pavedM2, 0), 'm²'], ['Equipment and buildings', fix(facts.builtM2, 0), 'm²'],
            ['Highest equipment', fix(facts.highest, 1), 'm'], ['Lightning masts', `${facts.masts} × ${facts.mastZ}`, 'm'], ['Cables inside the station', fix(facts.innerCableM, 0), 'm'], ['Turned against east', fix(pose.angle, 1), '°']]]
    ], { paper: PAPER[paper] ? paper : 'A3' }, meta);
    notes(tables[0], 'Basis', [`Coordinates: ${grid.name}, middle of the equipment.`, `For a wind farm of ${g(need.mw)} MW: ${st.layout.yards.map((y) => yardName(y, need)).concat(st.layout.blocks.filter((b) => b.kind === 'hall').map((b) => b.name)).join(', ')}.`,
        'Sizes are planning values; the data of the manufacturers replace them.']);
    const sheets = [arrangement(st, meta, paper, poland), sections(st, meta, paper), ...tables].filter(Boolean);
    sheets.forEach((s, i) => { s.index = i + 1; s.total = sheets.length; s.number(); });
    return sheets;
}
