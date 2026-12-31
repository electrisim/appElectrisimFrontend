/**
 * Onshore substation of the Offshore Wind Farm Design: its plan as shapes in the axes of the layout, for the screen, the map, the drawing sheet and the CAD file.
 * A shape: { layer, id, pts, closed } or { layer, id, c, r }, with fill, stroke, w (1 thin to 4 thick) and dash. No DOM access; scripts/owf-onshore-station.test.js.
 */
import { extent } from './compose.js?v=55e7b014cd';
import { bushings, outOf, partsOf } from './details.js?v=eb49d1aa53';
import { onSite, toLatLng } from './place.js?v=4950881f96';
import { roundRect } from './solids.js?v=d77d25c04e';
import { yardName } from './station.js?v=fbee40e647';

/** Colours of the voltages, those of the single line diagram. */
export const voltageColor = (kv, need) => (kv === need.kvGrid ? '#a81c1c' : kv === need.kvExport ? '#0d4a9b' : '#8a5a00');
const INK = '#37474f';
const box = ([l, b, r, t]) => [[l, b], [r, b], [r, t], [l, t]];
const around = (u, v, w, h) => box([u - w / 2, v - h / 2, u + w / 2, v + h / 2]);

export function planShapes(st) {
    const { layout, details, need } = st;
    const out = [];
    const add = (layer, id, shape) => out.push({ layer, id, stroke: INK, w: 1, ...shape });
    const poly = (layer, id, pts, more = {}) => add(layer, id, { pts, closed: true, ...more });
    const line = (layer, id, pts, more = {}) => add(layer, id, { pts, closed: false, ...more });
    const circle = (layer, id, u, v, r, more = {}) => add(layer, id, { c: [u, v], r, ...more });

    // ground, roads and fence
    const f = details.fence;
    poly('FENCE', 'site', box(f), { fill: '#f3efe6', stroke: '#1b1b1b', w: 3 });
    const way = layout.road.way;
    if (details.ring) {
        const r = details.ring;
        add('ROADS', 'site', { pts: roundRect([r[0] - way / 2, r[1] - way / 2, r[2] + way / 2, r[3] + way / 2], 6), hole: roundRect([r[0] + way / 2, r[1] + way / 2, r[2] - way / 2, r[3] - way / 2], 3), closed: true, fill: '#cfd4d8', stroke: '#9aa3aa' });
    }
    details.roads.filter((r) => r.kind === 'trench').forEach((r) => poly('TRENCHES', 'site', box(r.rect), { fill: '#e3d9c6', stroke: '#b8ab92' }));
    details.roads.filter((r) => ['way', 'service', 'access'].includes(r.kind)).forEach((r) => poly('ROADS', 'site', box(r.rect), { fill: r.kind === 'service' ? '#e0e3e6' : '#cfd4d8', stroke: 'none' }));

    // blocks and their parts
    layout.blocks.forEach((b) => {
        const quad = (p) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => outOf(b, p.x + i * p.w / 2, p.y + j * p.h / 2));
        if (['statcom', 'filter', 'service'].includes(b.kind)) poly('COMPOUNDS', b.id, box(extent(b)), { fill: '#fbfaf7', stroke: '#8d99a3', dash: [1.6, 1] });
        partsOf(b).forEach((p) => {
            if (p.kind === 'pit') poly('OIL_PITS', b.id, quad(p), { fill: '#e6dcc8', stroke: '#7c6f57' });
            else if (p.kind === 'tank') poly('EQUIPMENT', b.id, quad(p), { fill: '#a9bcb2', w: 2 });
            else if (p.kind === 'cooler') {
                poly('EQUIPMENT', b.id, quad(p), { fill: '#d3ddd8' });
                for (let i = 1; i < 5; i++) { const x = p.x + (i / 5 - 0.5) * p.w; line('EQUIPMENT', b.id, [outOf(b, x, p.y - p.h / 2), outOf(b, x, p.y + p.h / 2)], { stroke: '#7f918a' }); }
            } else if (p.kind === 'building') poly('BUILDINGS', b.id, quad(p), { fill: p.of === 'diesel' || p.of === 'aux' ? '#dfe5ea' : '#cdd9e4', w: 3 });
            else if (p.kind === 'coil') circle('EQUIPMENT', b.id, ...outOf(b, p.x, p.y), p.w / 2, { fill: '#dfe4cf', w: 2 });
            else if (p.kind === 'cage') poly('INNER_FENCES', b.id, quad(p), { stroke: '#5b6770', dash: [2, 1] });
            else if (p.kind === 'fans' || p.kind === 'capacitor' || p.kind === 'resistor') poly('EQUIPMENT', b.id, quad(p), { fill: p.kind === 'fans' ? '#d5e6ea' : p.kind === 'capacitor' ? '#dad7ea' : '#ead9d0' });
            else if (p.kind === 'parking') { poly('ROADS', b.id, quad(p), { fill: '#dfe2e5', stroke: '#9aa3aa' }); const n = Math.floor(p.w / 2.6); for (let i = 1; i <= n; i++) { const x = p.x - p.w / 2 + 0.2 + i * 2.6; line('ROADS', b.id, [outOf(b, x, p.y - p.h / 2), outOf(b, x, p.y + p.h / 2)], { stroke: '#9aa3aa' }); } }
        });
        if (['trafo', 'reactor', 'filterReactor', 'statcom'].includes(b.kind)) {
            bushings(b, 'hv').forEach(([x, y]) => circle('EQUIPMENT', b.id, ...outOf(b, x, y), 0.42, { fill: '#ffffff', stroke: voltageColor(b.kv, need), w: 2 }));
            if (b.kind === 'trafo') bushings(b, 'lv').forEach(([x, y]) => circle('EQUIPMENT', b.id, ...outOf(b, x, y), 0.36, { fill: '#ffffff', stroke: voltageColor(b.kvLow, need), w: 2 }));
        }
    });
    details.walls.forEach((x) => poly('FIRE_WALLS', 'site', box(x.rect), { fill: '#8d3b2f', stroke: '#8d3b2f', w: 2 }));
    details.kiosks.forEach((k) => poly('BUILDINGS', k.owner, around(k.u, k.v, k.w, k.h), { fill: '#cdd9e4', w: 2 }));

    // conductors below the devices
    details.wires.forEach((x) => {
        const stroke = voltageColor(x.kv, need);
        const level = Math.round(x.kv);
        if (x.kind === 'duct') line(`DUCTS_${level}KV`, x.owner, x.pts.map((p) => [p[0], p[1]]), { stroke, w: 3 });
        else line(x.kind === 'bus' ? `BUSBARS_${level}KV` : `CONNECTIONS_${level}KV`, x.owner, (x.kind === 'line' || x.kind === 'rope' ? [x.pts[0], x.pts[x.pts.length - 1]] : x.pts).map((p) => [p[0], p[1]]), { stroke, w: x.kind === 'bus' ? 4 : x.kind === 'tube' ? 2 : 1 });
    });
    details.devices.forEach((d) => {
        const { u, v } = d;
        const stroke = voltageColor(d.kv, need);
        const layer = `DEVICES_${Math.round(d.kv)}KV`;
        const id = d.owner;
        const k = 0.6 + 0.4 * d.a.scale;
        if (d.kind === 'breaker') poly(layer, id, around(u, v, 1.05 * k, 2 * d.half), { fill: stroke, stroke });
        else if (d.kind === 'ct') { circle(layer, id, u, v, 0.62 * k, { fill: '#ffffff', stroke, w: 2 }); circle(layer, id, u, v, 0.2 * k, { fill: stroke, stroke }); } else if (d.kind === 'vt') { circle(layer, id, u, v, 0.55 * k, { fill: '#ffffff', stroke, w: 2 }); line(layer, id, [[u - 0.4 * k, v], [u + 0.4 * k, v]], { stroke }); } else if (d.kind === 'arrester') poly(layer, id, [[u, v + 0.6 * k], [u + 0.52 * k, v - 0.35 * k], [u - 0.52 * k, v - 0.35 * k]], { fill: '#ffffff', stroke, w: 2 });
        else if (d.kind === 'cableEnd') { poly(layer, id, around(u, v, 1.15, 1.15), { fill: '#ffffff', stroke: INK }); circle(layer, id, u, v, 0.42 * k, { fill: INK }); } else if (d.kind === 'disconnector') { line(layer, id, [[u, v - d.half], [u, v + d.half]], { stroke, w: 3 }); [-1, 1].forEach((i) => poly(layer, id, around(u, v + i * d.half * 0.86, 0.6 * k, 0.6 * k), { fill: '#ffffff', stroke, w: 2 })); } else if (d.kind === 'pantograph') poly(layer, id, [[u, v + 0.62 * k], [u + 0.62 * k, v], [u, v - 0.62 * k], [u - 0.62 * k, v]], { fill: '#ffffff', stroke, w: 2 });
        else if (d.kind === 'busSupport') { [-1, 1].forEach((i) => poly(layer, id, around(u, v + i * d.a.phase, 0.8, 0.8), { fill: '#b0bec5' })); line(layer, id, [[u, v - d.a.phase], [u, v + d.a.phase]], { w: 2 }); } else if (d.kind === 'gantry') { [-1, 1].forEach((i) => poly(layer, id, around(u + i * d.w / 2, v, 1.3, 1.3), { fill: '#b0bec5' })); poly(layer, id, around(u, v, d.w, 0.8), { stroke: INK }); } else if (d.kind === 'tower') { poly(layer, id, around(u, v, 5.6, 5.6), { stroke: INK }); line(layer, id, [[u - 2.8, v - 2.8], [u + 2.8, v + 2.8]]); line(layer, id, [[u - 2.8, v + 2.8], [u + 2.8, v - 2.8]]); } else if (d.kind === 'earthing') { poly(layer, id, around(u, v, 0.62 * k, 0.62 * k), { fill: '#ffffff', stroke, w: 2 }); line(layer, id, [[u + 0.3 * k, v], [u + 1.3 * k, v]], { stroke }); } else poly(layer, id, around(u, v, 0.5 * k, 0.5 * k), { fill: '#b0bec5' });
    });
    // cables in the ground
    [...details.cables, ...details.ground].forEach((c) => line(`CABLES_${Math.round(c.kv)}KV`, c.kind === 'inner' ? c.to : c.id, c.pts, { stroke: voltageColor(c.kv, need), w: 3, dash: [2.4, 1.4] }));
    details.masts.forEach((m) => { circle('LIGHTNING_MASTS', 'site', m.u, m.v, 0.9, { fill: '#ffffff', w: 2 }); line('LIGHTNING_MASTS', 'site', [[m.u - 0.9, m.v], [m.u + 0.9, m.v]]); line('LIGHTNING_MASTS', 'site', [[m.u, m.v - 0.9], [m.u, m.v + 0.9]]); });
    const g = details.gate;
    const flat = g.side === 'bottom' || g.side === 'top';
    poly('GATE', 'site', around(g.at[0], g.at[1], flat ? g.w : 1, flat ? 1 : g.w), { fill: '#f9a825', stroke: '#5d4037', w: 2 });
    return out;
}

/** Names on the plan: [{ id, text, sub, at: [u, v], room: width it may take in metres }]. */
export function planLabels(st) {
    const { layout, need } = st;
    const g = (v) => String(Number(Number(v).toPrecision(4)));
    const rows = layout.blocks.map((b) => {
        const r = extent(b);
        const short = { trafo: `T${b.id.slice(1)}`, reactor: `R${b.id.slice(1)}`, filterReactor: 'Filter reactor', statcom: b.name, filter: 'Filter', hall: b.name, converter: b.name, service: 'Control building' }[b.kind];
        const sub = { trafo: `${g(b.mva || 0)} MVA`, reactor: `${g(b.mvar || 0)} Mvar`, filterReactor: `${g(b.mvar || 0)} Mvar`, statcom: `±${g(b.mvar || 0)} Mvar`, filter: `${g(b.mvar || 0)} Mvar`, converter: `${g(b.mw || 0)} MW` }[b.kind] || '';
        // beside the machines, in the middle of the buildings
        const at = b.kind === 'statcom' ? outOf(b, 0, b.h / 2 - 2 - b.size.trafo.h - 3 - b.size.coils - b.size.building.h / 2) : b.kind === 'service' ? outOf(b, 0, b.h / 2 - 1 - b.size.control.h / 2) : b.kind === 'converter' ? outOf(b, 0, b.h / 2 - b.size.wide / 2) : b.kind === 'filter' ? [b.u, r[1] - 3] : ['trafo', 'reactor', 'filterReactor'].includes(b.kind) ? [r[0] - 1, b.v] : [b.u, b.v];
        return { id: b.id, text: short, sub, at, side: ['trafo', 'reactor', 'filterReactor'].includes(b.kind) ? 'end' : 'middle', room: r[2] - r[0], big: ['statcom', 'hall', 'converter'].includes(b.kind) };
    });
    layout.yards.forEach((y) => rows.push({ id: y.id, text: y.short ? `${g(y.kv)} kV` : yardName(y, need), sub: '', at: [y.left, y.v + y.span + (y.short ? 1.5 : 5)], side: 'start', room: y.right - y.left, big: !y.short }));
    // what every bay is for, at the end of the bay
    layout.yards.forEach((y) => y.bays.filter((b) => !['reserve'].includes(b.kind)).forEach((b) => rows.push({ id: b.id, bay: true, text: { trafo: `T${b.no + 1}`, grid: `Grid ${b.no + 1}`, cable: `Export ${b.no + 1}`, reactor: `R${b.no + 1}`, statcom: `STATCOM ${b.no + 1}`, filter: 'Filter', filterReactor: 'Filter reactor', coupler: 'Coupler' }[b.kind], sub: '', at: [b.u, b.side < 0 ? y.v + y.span + 1.4 : y.v - 1.4], side: 'middle', room: b.kind === 'coupler' ? b.w / 2 : b.w })));
    return rows;
}

const PX = { 1: 0.7, 2: 1.1, 3: 1.6, 4: 2.6 };
const n2 = (v) => String(Math.round(v * 100) / 100);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** The shapes as SVG elements in the axes of the layout, one group for each element; lines keep their width at every zoom. */
export function shapesToSvg(shapes) {
    const groups = [];
    shapes.forEach((s) => {
        const style = `fill="${s.fill || 'none'}" stroke="${s.stroke}" stroke-width="${PX[s.w]}"${s.dash ? ` stroke-dasharray="${s.dash.map((d) => d * 3).join(' ')}"` : ''}`;
        const path = (pts) => `M${pts.map((p) => `${n2(p[0])} ${n2(p[1])}`).join('L')}`;
        const text = s.c ? `<circle cx="${n2(s.c[0])}" cy="${n2(s.c[1])}" r="${n2(s.r)}" ${style}/>` : `<path d="${path(s.pts)}${s.closed ? 'Z' : ''}${s.hole ? `${path([...s.hole].reverse())}Z` : ''}" ${style}${s.hole ? ' fill-rule="evenodd"' : ''}/>`;
        const last = groups[groups.length - 1];
        if (last && last.id === s.id) last.parts.push(text);
        else groups.push({ id: s.id, parts: [text] });
    });
    return groups.map((x) => `<g data-id="${esc(x.id)}">${x.parts.join('')}</g>`).join('');
}

/** SVG transform from the layout to the site, whose y axis points down the screen. */
export function poseTransform(pose) {
    const a = pose.angle * Math.PI / 180;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    return `matrix(${[c, -s, -s, -c, pose.x, -pose.y].map((v) => v.toFixed(6)).join(' ')})`;
}

/** The plan for the map: an SVG document and the corners it covers, [[south, west], [north, east]]. */
export function planForMap(st) {
    const f = st.details.fence;
    const m = 60;                               // room for the lines and cables that leave the station
    const pts = box([f[0] - m, f[1] - m, f[2] + m, f[3] + m]).map((p) => onSite(p, st.pose));
    const [xs, ys] = [0, 1].map((k) => pts.map((p) => p[k]));
    const b = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${n2(b[0])} ${n2(-b[3])} ${n2(b[2] - b[0])} ${n2(b[3] - b[1])}" preserveAspectRatio="none"><style>path,circle{vector-effect:non-scaling-stroke}</style><g transform="${poseTransform(st.pose)}">${shapesToSvg(planShapes(st))}</g></svg>`;
    return { svg, bounds: [toLatLng([b[0], b[1]], st.origin), toLatLng([b[2], b[3]], st.origin)] };
}
