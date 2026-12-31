/**
 * Onshore substation of the Offshore Wind Farm Design: its files. Drawing set as PDF, plan as DXF for CAD and GIS programs, model as GLB (glTF 2.0) for 3D programs.
 * The writers have no DOM access; scripts/owf-onshore-station.test.js.
 */
import { sheetsToPdf } from '../../utils/vectorDrawing.js?v=ecaa69fcf6';
import { surfaceMesh, triangles, unitShapes } from '../../utils/solidView.js?v=0fe9951825';
import { BAY_NAMES } from './compose.js?v=55e7b014cd';
import { stationSheets } from './drawing.js?v=3ac97c088a';
import { inLayout, onSite, surveyGrid, toLatLng } from './place.js?v=4950881f96';
import { planLabels, planShapes } from './plan.js?v=45fa2b2b5e';
import { stationSolids } from './solids.js?v=d77d25c04e';
import { yardName } from './station.js?v=fbee40e647';

/** The title block of these drawings; until it is filled in, that of the single line diagram without its number. */
export const STATION_DRAWING = 'electrisim-owf-station-drawing';
export function readTitle() {
    const read = (key) => { try { return JSON.parse(localStorage.getItem(key) || 'null')?.meta || {}; } catch (e) { return {}; } };
    const { number, ...first } = read('electrisim-owf-drawing');
    void number;
    return { ...first, ...read(STATION_DRAWING) };
}

/** Names of the elements for the files. */
export function elementNames(st) {
    const { layout, need } = st;
    const out = new Map(layout.blocks.map((b) => [b.id, b.name]));
    [...layout.yards, ...layout.blocks.filter((b) => b.bays)].forEach((y) => {
        if (!out.has(y.id)) out.set(y.id, yardName(y, need));
        y.bays.forEach((b) => out.set(b.id, `Bay ${y.kv} kV, ${BAY_NAMES[b.kind]}${['trafo', 'grid', 'cable', 'reactor', 'statcom'].includes(b.kind) ? ` ${b.no + 1}` : ''}`));
    });
    Object.entries({ ground: 'Ground', walls: 'Fire walls', masts: 'Lightning masts', fence: 'Fence', trees: 'Planting', houses: 'Houses', cars: 'Cars' }).forEach(([k, v]) => out.set(k, v));
    return out;
}

// ---- DXF ------------------------------------------------------------------------------------------------------------------------------------------

/** AutoCAD colour numbers of the layers, by the start of their name. */
const LAYER_COLOR = [['FENCE', 7], ['PLOT', 6], ['ROADS', 8], ['TRENCHES', 33], ['BUILDINGS', 5], ['COMPOUNDS', 9], ['INNER_FENCES', 9], ['OIL_PITS', 34], ['EQUIPMENT', 94], ['FIRE_WALLS', 14], ['LIGHTNING_MASTS', 7], ['GATE', 30], ['HOUSES', 32], ['NAMES', 7], ['CABLES', 30], ['POWER_LINES', 6]];

/** The plan as DXF (release 12, which every program reads). grid: see surveyGrid; the coordinates are metres of that system. */
export function stationDxf(st, poland = false) {
    const grid = surveyGrid(...st.origin, poland);
    const at = (p) => grid.of(...toLatLng(onSite(p, st.pose), st.origin));
    const shapes = [...planShapes(st), ...(st.ring ? [{ layer: 'PLOT', pts: st.ring.map((p) => inLayout(p, st.pose)), closed: true, dash: [1] }] : []), ...st.houses.map((h) => ({ layer: 'HOUSES', pts: h.map((p) => inLayout(p, st.pose)), closed: true })), ...st.power.map((l) => ({ layer: 'POWER_LINES', pts: l.pts.map((p) => inLayout(p, st.pose)), closed: false, dash: [1] }))];
    const layers = [...new Set([...shapes.map((s) => s.layer), 'NAMES'])];
    const main = Math.round(st.need.kvGrid);
    const color = (l) => LAYER_COLOR.find(([k]) => l.startsWith(k))?.[1] ?? (l.includes(`_${main}KV`) ? 1 : 5);
    const n = (v) => v.toFixed(3);
    const out = [];
    const put = (...pairs) => { for (let i = 0; i < pairs.length; i += 2) out.push(String(pairs[i]), String(pairs[i + 1])); };
    const all = shapes.flatMap((s) => (s.c ? [at(s.c)] : s.pts.map(at)));
    const [xs, ys] = [0, 1].map((k) => all.map((p) => p[k]));
    const [low, high] = [[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]];
    put(999, `Electrisim, onshore substation. Coordinates in metres: ${grid.name}`, 0, 'SECTION', 2, 'HEADER', 9, '$ACADVER', 1, 'AC1009', 9, '$EXTMIN', 10, n(low[0]), 20, n(low[1]), 30, '0.0', 9, '$EXTMAX', 10, n(high[0]), 20, n(high[1]), 30, '0.0', 0, 'ENDSEC');
    put(0, 'SECTION', 2, 'TABLES', 0, 'TABLE', 2, 'LTYPE', 70, 2, 0, 'LTYPE', 2, 'CONTINUOUS', 70, 0, 3, 'Solid line', 72, 65, 73, 0, 40, '0.0', 0, 'LTYPE', 2, 'DASHED', 70, 0, 3, '__ __ __', 72, 65, 73, 2, 40, '3.0', 49, '2.0', 49, '-1.0', 0, 'ENDTAB');
    put(0, 'TABLE', 2, 'LAYER', 70, layers.length);
    layers.forEach((l) => put(0, 'LAYER', 2, l, 70, 0, 62, color(l), 6, 'CONTINUOUS'));
    put(0, 'ENDTAB', 0, 'ENDSEC', 0, 'SECTION', 2, 'ENTITIES');
    const poly = (s, pts, closed) => {
        put(0, 'POLYLINE', 8, s.layer, 6, s.dash ? 'DASHED' : 'CONTINUOUS', 66, 1, 70, closed ? 1 : 0, 10, '0.0', 20, '0.0', 30, '0.0');
        pts.forEach((p) => { const [x, y] = at(p); put(0, 'VERTEX', 8, s.layer, 10, n(x), 20, n(y), 30, '0.0'); });
        put(0, 'SEQEND', 8, s.layer);
    };
    shapes.forEach((s) => {
        if (s.c) { const [x, y] = at(s.c); put(0, 'CIRCLE', 8, s.layer, 10, n(x), 20, n(y), 30, '0.0', 40, n(s.r)); } else { poly(s, s.pts, s.closed); if (s.hole) poly(s, s.hole, true); }
    });
    // texts lie along the busbars, never upside down
    let turn = st.pose.angle % 180;
    if (turn > 90) turn -= 180;
    if (turn <= -90) turn += 180;
    planLabels(st).forEach((l) => {
        const [x, y] = at(l.at);
        const text = [l.text, l.sub].filter(Boolean).join(', ').replace(/±/g, '%%p').normalize('NFD').replace(/[^\x20-\x7e]/g, '');
        const align = { start: 0, middle: 1, end: 2 }[l.side];
        put(0, 'TEXT', 8, 'NAMES', 10, n(x), 20, n(y), 30, '0.0', 40, l.bay ? '1.6' : '2.4', 1, text, 50, turn.toFixed(2), 72, align, 11, n(x), 21, n(y), 31, '0.0');
    });
    put(0, 'ENDSEC', 0, 'EOF');
    return `${out.join('\r\n')}\r\n`;
}

// ---- GLB ------------------------------------------------------------------------------------------------------------------------------------------

const HEIGHT = { gravel: 0, border: 0.02, pad: 0.02, trench: 0.03, road: 0.04, pit: 0.05, line: 0.06 };

/** Triangles of the model by element and colour, in the axes of glTF: x east, y up, z south, from the marker of the substation on the map. */
export function stationMeshes(st) {
    const turned = (p) => inLayout(p, st.pose);
    const solids = stationSolids(st, { plot: st.ring ? st.ring.map(turned) : null, houses: st.houses.map((h) => h.map(turned)), scale: false });
    const a = st.pose.angle * Math.PI / 180;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const place = ([u, v, z]) => [st.pose.x + c * u - s * v, z, -(st.pose.y + s * u + c * v)];
    const spin = ([u, v, z]) => [c * u - s * v, z, -(s * u + c * v)];
    const parts = new Map();                    // element -> colour -> { pos, nor, idx }
    const bin = (owner, color, gloss, alpha = 1) => {
        const key = `${color.join(',')},${gloss},${alpha}`;
        if (!parts.has(owner)) parts.set(owner, new Map());
        const own = parts.get(owner);
        if (!own.has(key)) own.set(key, { color, gloss, alpha, pos: [], nor: [], idx: [] });
        return own.get(key);
    };
    const unit = unitShapes(4, 8);
    Object.entries(solids.shapes).forEach(([shape, d]) => {
        const { pos, idx } = unit[shape];
        for (let i = 0; i < d.length; i += 18) {
            const [X, Y, Z, T] = [0, 3, 6, 9].map((k) => [d[i + k], d[i + k + 1], d[i + k + 2]]);
            const [x2, y2, z2] = [X, Y, Z].map((q) => q[0] ** 2 + q[1] ** 2 + q[2] ** 2);
            const b = bin(solids.owners[d[i + 17]] || 'ground', [d[i + 13], d[i + 14], d[i + 15]], d[i + 16]);
            const base = b.pos.length / 3;
            for (let k = 0; k < pos.length; k += 6) {
                const m = 1 + (d[i + 12] - 1) * pos[k + 2];
                b.pos.push(...place([0, 1, 2].map((q) => T[q] + X[q] * pos[k] * m + Y[q] * pos[k + 1] * m + Z[q] * pos[k + 2])));
                const normal = [0, 1, 2].map((q) => X[q] * pos[k + 3] / x2 + Y[q] * pos[k + 4] / y2 + Z[q] * pos[k + 5] / z2);
                const l = Math.hypot(...normal) || 1;
                b.nor.push(...spin(normal.map((q) => q / l)));
            }
            idx.forEach((k) => b.idx.push(base + k));
        }
    });
    solids.flats.forEach((f) => {
        const b = bin('ground', f.color, 0);
        const mesh = surfaceMesh([f]);
        for (let k = 0; k < mesh.length; k += 5) { b.idx.push(b.pos.length / 3); b.pos.push(...place([mesh[k], mesh[k + 1], 0.01 + (HEIGHT[f.kind] ?? 0.03)])); b.nor.push(0, 1, 0); }
    });
    solids.panels.forEach((p) => {
        const b = bin(solids.owners[p.owner] || 'fence', [120, 130, 128], 0, 0.35);
        const l = Math.hypot(p.q[0] - p.p[0], p.q[1] - p.p[1]) || 1;
        const base = b.pos.length / 3;
        const normal = spin([(p.q[1] - p.p[1]) / l, (p.p[0] - p.q[0]) / l, 0]);
        [[p.p, p.z0], [p.q, p.z0], [p.q, p.z1], [p.p, p.z1]].forEach(([q, z]) => { b.pos.push(...place([...q, z])); b.nor.push(...normal); });
        [0, 1, 2, 0, 2, 3].forEach((k) => b.idx.push(base + k));
    });
    solids.prisms.forEach((h) => {
        const area = h.pts.reduce((sum, p, i) => { const q = h.pts[(i + 1) % h.pts.length]; return sum + p[0] * q[1] - q[0] * p[1]; }, 0);
        const ring = area > 0 ? h.pts : [...h.pts].reverse();
        const wall = bin('houses', h.wall.slice(0, 3), 0);
        ring.forEach((p, i) => {
            const q = ring[(i + 1) % ring.length];
            const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
            const base = wall.pos.length / 3;
            const normal = spin([(q[1] - p[1]) / l, (p[0] - q[0]) / l, 0]);
            [[p, 0], [q, 0], [q, h.z], [p, h.z]].forEach(([r, z]) => { wall.pos.push(...place([...r, z])); wall.nor.push(...normal); });
            [0, 1, 2, 0, 2, 3].forEach((k) => wall.idx.push(base + k));
        });
        const top = bin('houses', h.top.slice(0, 3), 0);
        const base = top.pos.length / 3;
        ring.forEach((p) => { top.pos.push(...place([...p, h.z])); top.nor.push(0, 1, 0); });
        triangles(ring).forEach((k) => top.idx.push(base + k));
    });
    return parts;
}

/** The model as a binary glTF file (bytes). */
export function stationGlb(st) {
    const parts = stationMeshes(st);
    const names = elementNames(st);
    const linear = (v) => { const x = v / 255; return Number((x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4).toFixed(4)); };
    const materials = [];
    const materialOf = new Map();
    const [views, accessors, meshes, nodes] = [[], [], [], []];
    const chunks = [];
    let size = 0;
    const view = (typed, target) => { const bytes = new Uint8Array(typed.buffer, typed.byteOffset, typed.byteLength); views.push({ buffer: 0, byteOffset: size, byteLength: bytes.length, target }); chunks.push(bytes); size += bytes.length; const pad = (4 - size % 4) % 4; if (pad) { chunks.push(new Uint8Array(pad)); size += pad; } return views.length - 1; };
    parts.forEach((own, id) => {
        const primitives = [...own.entries()].filter(([, b]) => b.idx.length).map(([key, b]) => {
            if (!materialOf.has(key)) {
                materialOf.set(key, materials.length);
                materials.push({ name: `Colour ${b.color.join(' ')}`, pbrMetallicRoughness: { baseColorFactor: [...b.color.map(linear), b.alpha], metallicFactor: 0, roughnessFactor: Number((1 - 0.55 * b.gloss / 255).toFixed(3)) }, ...(b.alpha < 1 ? { alphaMode: 'BLEND', doubleSided: true } : {}) });
            }
            const pos = new Float32Array(b.pos);
            const low = [Infinity, Infinity, Infinity];
            const high = [-Infinity, -Infinity, -Infinity];
            for (let i = 0; i < pos.length; i++) { const k = i % 3; if (pos[i] < low[k]) low[k] = pos[i]; if (pos[i] > high[k]) high[k] = pos[i]; }
            const count = pos.length / 3;
            accessors.push({ bufferView: view(pos, 34962), componentType: 5126, count, type: 'VEC3', min: low, max: high });
            accessors.push({ bufferView: view(new Float32Array(b.nor), 34962), componentType: 5126, count, type: 'VEC3' });
            accessors.push({ bufferView: view(count > 65535 ? new Uint32Array(b.idx) : new Uint16Array(b.idx), 34963), componentType: count > 65535 ? 5125 : 5123, count: b.idx.length, type: 'SCALAR' });
            const k = accessors.length;
            return { attributes: { POSITION: k - 3, NORMAL: k - 2 }, indices: k - 1, material: materialOf.get(key) };
        });
        if (!primitives.length) return;
        nodes.push({ name: names.get(id) || id, mesh: meshes.length });
        meshes.push({ name: names.get(id) || id, primitives });
    });
    const [lat, lng] = st.origin;
    const text = JSON.stringify({
        asset: { version: '2.0', generator: 'Electrisim', extras: { origin: { latitude: lat, longitude: lng }, axes: 'x east, y up, z south, metres' } }, scene: 0, scenes: [{ name: 'Onshore substation', nodes: nodes.map((_, i) => i) }],
        nodes, meshes, materials, accessors, bufferViews: views, buffers: [{ byteLength: size }]
    });
    const json = new TextEncoder().encode(text + ' '.repeat((4 - new TextEncoder().encode(text).length % 4) % 4));
    const out = new Uint8Array(12 + 8 + json.length + 8 + size);
    const head = new DataView(out.buffer);
    [0x46546c67, 2, out.length, json.length, 0x4e4f534a].forEach((v, i) => head.setUint32(i * 4, v, true));
    out.set(json, 20);
    head.setUint32(20 + json.length, size, true);
    head.setUint32(24 + json.length, 0x004e4942, true);
    let at = 28 + json.length;
    chunks.forEach((b) => { out.set(b, at); at += b.length; });
    return out;
}

/** Writes one file of the station and saves it. */
export async function saveStation(kind, st, { save, poland = false }) {
    if (kind === 'dxf') save('onshore-substation.dxf', stationDxf(st, poland), 'application/dxf');
    else if (kind === 'glb') save('onshore-substation.glb', new Blob([stationGlb(st)], { type: 'model/gltf-binary' }));
    else {
        const meta = { revision: '0', status: 'Preliminary design', ...readTitle(), date: new Date().toISOString().slice(0, 10) };
        const sheets = stationSheets(st, { meta, poland });
        save(`${(meta.number ? `${meta.number}-` : '').replace(/[^\w.-]+/g, '-')}onshore-substation.pdf`, new Blob([await sheetsToPdf(sheets, { title: `${meta.project || 'Offshore wind farm'}: onshore substation`, author: meta.drawn })], { type: 'application/pdf' }));
    }
}
