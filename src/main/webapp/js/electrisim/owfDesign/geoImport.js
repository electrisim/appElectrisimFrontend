/**
 * Offshore Wind Farm Design: reads the shapes of a site from GeoJSON, KML, KMZ, zipped or single shapefiles and
 * coordinate lists, and guesses what each one is. No DOM access; checked by scripts/owf-design.test.js.
 */
import { parseCoordinateText, polylineLengthKm, utmToLatLng } from '../map/mapUtils.js?v=e206492a5f';

const MAX_POINTS = 200;         // corners kept per shape; the server accepts 400
const MAX_BYTES = 60e6;
const MAX_UNPACKED = 250e6;

/** What an imported shape can become: value -> [name, kinds of geometry]. */
export const ROLES = {
    turbines: ['Wind turbines', ['point']],
    substations: ['Offshore substation', ['point']],
    landfall: ['Landfall', ['point']],
    onshore: ['Onshore substation', ['point']],
    grid: ['Grid connection point', ['point']],
    area: ['Wind farm area', ['polygon']],
    exclusion: ['Exclusion zone', ['polygon']],
    corridor_sea: ['Cable corridor at sea', ['polygon', 'line']],
    corridor_land: ['Cable corridor on land', ['polygon', 'line']],
    corridor_grid: ['Corridor to the grid connection', ['polygon', 'line']],
    skip: ['Do not import', ['point', 'line', 'polygon']]
};

const WORDS = [
    ['exclusion', /exclu|restrict|anchor|no[- _]?go|shipping|traffic|reef|munition|uxo|wreck|protect|natura|military|avoid|buffer/i, ['polygon']],
    ['onshore', /onshore|on-shore|\bons\b/i, ['point']],
    ['landfall', /land[- _]?fall|\btjb\b|transition joint/i, ['point']],
    ['grid', /grid|\bpoi\b|\bpcc\b|\bpoc\b|connection point|interconnection/i, ['point']],
    ['substations', /\boss\b|offshore sub|\bosp\b|sub-?station|platform/i, ['point']],
    ['corridor_grid', /grid/i, ['polygon', 'line']],
    ['corridor_land', /onshore|on-shore|\bland\b|overland/i, ['polygon', 'line']],
    ['corridor_sea', /corridor|cable|route|export|\becc\b/i, ['polygon', 'line']]
];

export function guessRole(shape) {
    const text = [shape.name, shape.layer, ...Object.values(shape.props || {})].filter((v) => typeof v === 'string').join(' ').replace(/_/g, ' ');
    const hit = WORDS.find(([, word, kinds]) => kinds.includes(shape.kind) && word.test(text));
    return hit ? hit[0] : { point: 'turbines', line: 'corridor_sea', polygon: 'area' }[shape.kind];
}

/** Fewer corners with the smallest possible change of the outline (Douglas-Peucker), at most MAX_POINTS. */
export function simplify(coords, limit = MAX_POINTS) {
    if (coords.length <= limit) return coords;
    const kx = Math.cos(coords[0][0] * Math.PI / 180);
    const off = (p, a, b) => {
        const [x, y] = [(b[1] - a[1]) * kx, b[0] - a[0]];
        const [u, v] = [(p[1] - a[1]) * kx, p[0] - a[0]];
        const t = Math.max(0, Math.min(1, (u * x + v * y) / (x * x + y * y || 1)));
        return Math.hypot(u - t * x, v - t * y);
    };
    // the importance of a corner is the tolerance at which it would go
    const weight = new Float64Array(coords.length).fill(0);
    weight[0] = weight[coords.length - 1] = Infinity;
    const stack = [[0, coords.length - 1, Infinity]];
    while (stack.length) {
        const [a, b, cap] = stack.pop();
        let at = -1;
        let far = -1;
        for (let i = a + 1; i < b; i++) {
            const d = off(coords[i], coords[a], coords[b]);
            if (d > far) { far = d; at = i; }
        }
        if (at < 0) continue;
        weight[at] = Math.min(far, cap);
        stack.push([a, at, weight[at]], [at, b, weight[at]]);
    }
    const keep = new Set([...weight.keys()].sort((a, b) => weight[b] - weight[a]).slice(0, limit));
    return coords.filter((_, i) => keep.has(i));
}

/** A shape with checked coordinates, or null when nothing useful is left. */
function shape(kind, coords, name = '', layer = '', props = {}) {
    let pts = coords.filter((p) => p.every(Number.isFinite));
    if (pts.some(([lat, lng]) => Math.abs(lat) > 90 || Math.abs(lng) > 180)) {
        throw new Error('The coordinates are not degrees. Export the file in WGS 84 (EPSG:4326) or UTM.');
    }
    pts = pts.filter((p, i) => !i || p[0] !== pts[i - 1][0] || p[1] !== pts[i - 1][1]);
    if (kind === 'polygon' && pts.length > 1 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) pts.pop();
    if (pts.length < { point: 1, line: 2, polygon: 3 }[kind]) return null;
    return { kind, name: String(name || '').trim().slice(0, 80), layer, props, coords: kind === 'point' ? pts.slice(0, 1) : simplify(pts) };
}

/** Projection by EPSG code or WKT text: function (x, y) -> [lat, lng]. */
export function projection(text) {
    const t = String(text || '');
    if (!t) return (x, y) => [y, x];
    const code = Number((t.match(/EPSG\D{0,6}(\d{4,5})/i) || t.match(/^\s*(\d{4,5})\s*$/) || [])[1]);
    const wkt = t.match(/UTM[_ ]zone[_ ](\d{1,2})([NS])/i);
    const projected = /PROJC(S|RS)/i.test(t);
    let zone = null;
    let south = false;
    if (wkt) [zone, south] = [Number(wkt[1]), /s/i.test(wkt[2])];
    else if (!projected || !t.includes('[')) {
        if (code >= 32601 && code <= 32660) zone = code - 32600;
        else if (code >= 32701 && code <= 32760) [zone, south] = [code - 32700, true];
        else if (code >= 25828 && code <= 25838) zone = code - 25800;
        else if (!code || [4326, 4258, 4979, 4269].includes(code) || /CRS84/i.test(t) || /GEOGC(S|RS)/i.test(t)) return (x, y) => [y, x];
    }
    if (!zone) throw new Error('The coordinate system of the file is not supported. Export it in WGS 84 (EPSG:4326) or UTM.');
    return (x, y) => {
        const p = utmToLatLng(zone, south, x, y);
        return Array.isArray(p) ? p : [p.lat, p.lng];
    };
}

export function readGeoJson(text, layer = '') {
    let doc;
    try { doc = JSON.parse(text); } catch (e) { throw new Error('The file is not valid GeoJSON.'); }
    const to = projection(doc.crs?.properties?.name);
    const out = [];
    const add = (g, props) => {
        if (!g) return;
        const name = props.name ?? props.Name ?? props.NAME ?? props.label ?? props.id ?? '';
        const put = (kind, list) => { const s = shape(kind, list.map((p) => to(p[0], p[1])), name, layer, props); if (s) out.push(s); };
        const c = g.coordinates;
        if (g.type === 'Point') put('point', [c]);
        else if (g.type === 'MultiPoint') c.forEach((p) => put('point', [p]));
        else if (g.type === 'LineString') put('line', c);
        else if (g.type === 'MultiLineString') c.forEach((l) => put('line', l));
        else if (g.type === 'Polygon') put('polygon', c[0]);
        else if (g.type === 'MultiPolygon') c.forEach((p) => put('polygon', p[0]));
        else if (g.type === 'GeometryCollection') (g.geometries || []).forEach((x) => add(x, props));
    };
    if (doc.type === 'FeatureCollection') (doc.features || []).forEach((f) => add(f.geometry, f.properties || {}));
    else if (doc.type === 'Feature') add(doc.geometry, doc.properties || {});
    else add(doc, {});
    return out;
}

const unescapeXml = (s) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]*>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Math.min(Number(n), 0x10ffff))).replace(/&amp;/g, '&').trim();

export function readKml(text) {
    const src = text.replace(/<!--[\s\S]*?-->/g, '').replace(/<(\/?)[A-Za-z0-9]+:/g, '<$1');
    const out = [];
    const folders = [];
    const first = (body, tag) => { const m = body.match(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`)); return m ? m[1] : ''; };
    // folders give the layer name of what they hold
    const token = /<Folder\b[^>]*>(?:\s*<name>([\s\S]*?)<\/name>)?|<\/Folder>|<Placemark\b[^>]*>([\s\S]*?)<\/Placemark>/g;
    for (let m = token.exec(src); m; m = token.exec(src)) {
        if (m[0].startsWith('<Folder')) folders.push(unescapeXml(m[1] || ''));
        else if (m[0] === '</Folder>') folders.pop();
        else {
            const name = unescapeXml(first(m[2], 'name'));
            const layer = folders.filter(Boolean).join(' / ');
            const put = (kind, body) => {
                const list = first(body, 'coordinates').trim().split(/\s+/).filter(Boolean).map((t) => t.split(',').map(Number)).map(([x, y]) => [y, x]);
                const s = shape(kind, list, name, layer);
                if (s) out.push(s);
            };
            let rest = m[2];
            [['Polygon', 'polygon'], ['LineString', 'line'], ['Point', 'point']].forEach(([tag, kind]) => {
                rest = rest.replace(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, 'g'), (_, body) => {
                    put(kind, kind === 'polygon' ? first(body, 'outerBoundaryIs') || body : body);
                    return '';
                });
            });
        }
    }
    return out;
}

/** Files of a zip archive: Map of name -> bytes; only the names that `wanted` accepts are unpacked. */
export async function unzip(bytes, wanted = () => true) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let end = bytes.length - 22;
    while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
    if (end < 0) throw new Error('The archive is damaged.');
    const files = new Map();
    let at = view.getUint32(end + 16, true);
    let total = 0;
    for (let i = view.getUint16(end + 10, true); i > 0; i--) {
        if (at + 46 > bytes.length || view.getUint32(at, true) !== 0x02014b50) throw new Error('The archive is damaged.');
        const [method, packed, size] = [view.getUint16(at + 10, true), view.getUint32(at + 20, true), view.getUint32(at + 24, true)];
        const [n, extra, comment] = [28, 30, 32].map((o) => view.getUint16(at + o, true));
        const local = view.getUint32(at + 42, true);
        const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + n));
        at += 46 + n + extra + comment;
        if (name.endsWith('/') || !wanted(name)) continue;
        total += size;
        if (total > MAX_UNPACKED) throw new Error('The archive is too large.');
        const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
        const raw = bytes.subarray(start, start + packed);
        if (method === 0) files.set(name, raw);
        else if (method === 8) files.set(name, await inflate(raw, MAX_UNPACKED));
        else throw new Error('The archive uses a compression that cannot be read.');
    }
    return files;
}

async function inflate(raw, limit) {
    const reader = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
    const parts = [];
    let size = 0;
    for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > limit) throw new Error('The archive is too large.');
        parts.push(value);
    }
    const out = new Uint8Array(size);
    let at = 0;
    parts.forEach((p) => { out.set(p, at); at += p.length; });
    return out;
}

/** Text columns of a dBASE table, one object per record. */
function readDbf(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const [count, head, width] = [view.getUint32(4, true), view.getUint16(8, true), view.getUint16(10, true)];
    const text = new TextDecoder();
    const fields = [];
    let from = 1;
    for (let at = 32; at + 32 <= head && bytes[at] !== 0x0d; at += 32) {
        fields.push({ name: text.decode(bytes.subarray(at, at + 11)).replace(/\0[\s\S]*$/, ''), from, to: from + bytes[at + 16] });
        from += bytes[at + 16];
    }
    const rows = [];
    for (let i = 0; i < count && head + (i + 1) * width <= bytes.length; i++) {
        const row = bytes.subarray(head + i * width, head + (i + 1) * width);
        rows.push(Object.fromEntries(fields.map((f) => [f.name, text.decode(row.subarray(f.from, f.to)).replace(/\0/g, '').trim()])));
    }
    return rows;
}

export function readShapefile(shp, { prj = '', dbf = null, layer = '' } = {}) {
    const view = new DataView(shp.buffer, shp.byteOffset, shp.byteLength);
    if (shp.length < 100 || view.getInt32(0) !== 9994) throw new Error('The shapefile is damaged.');
    const to = projection(prj);
    const rows = dbf ? readDbf(dbf) : [];
    const out = [];
    const xy = (at) => to(view.getFloat64(at, true), view.getFloat64(at + 8, true));
    for (let at = 100, record = 0; at + 12 <= shp.length; record++) {
        const next = at + 8 + 2 * view.getInt32(at + 4);
        if (next <= at + 8 || next > shp.length) break;
        const body = at + 8;
        const type = view.getInt32(body, true) % 10;        // Z and M variants hold the same x and y first
        const props = rows[record] || {};
        const key = Object.keys(props).find((k) => /^(name|label|id)$/i.test(k)) || Object.keys(props).find((k) => /name|label/i.test(k));
        const put = (kind, list) => { const s = shape(kind, list, key ? props[key] : '', layer, props); if (s) out.push(s); };
        if (type === 1) put('point', [xy(body + 4)]);
        else if (type === 8) {
            for (let i = 0; i < view.getInt32(body + 36, true); i++) put('point', [xy(body + 40 + 16 * i)]);
        } else if (type === 3 || type === 5) {
            const [parts, points] = [view.getInt32(body + 36, true), view.getInt32(body + 40, true)];
            const first = body + 44 + 4 * parts;
            if (parts < 1 || points < 1 || first + 16 * points > next) break;
            for (let i = 0; i < parts; i++) {
                const [a, b] = [view.getInt32(body + 44 + 4 * i, true), i + 1 < parts ? view.getInt32(body + 48 + 4 * i, true) : points];
                const raw = Array.from({ length: Math.max(0, b - a) }, (_, k) => first + 16 * (a + k));
                if (type === 5) {   // outer rings run clockwise, holes the other way
                    const pts = raw.map((o) => [view.getFloat64(o, true), view.getFloat64(o + 8, true)]);
                    const turn = pts.reduce((s, p, k) => { const q = pts[(k + 1) % pts.length]; return s + (q[0] - p[0]) * (q[1] + p[1]); }, 0);
                    if (turn < 0 && parts > 1) continue;
                }
                put(type === 5 ? 'polygon' : 'line', raw.map(xy));
            }
        }
        at = next;
    }
    return out;
}

/** Reads one or more files that belong together: [{ name, bytes: Uint8Array }]. Returns { shapes, notes }. */
export async function readSiteFiles(files, options = {}) {
    const shapes = [];
    const notes = [];
    const pool = new Map();
    const known = /\.(shp|prj|dbf|kml|geojson|json)$/i;
    for (const f of files) {
        if (f.bytes.length > MAX_BYTES) throw new Error(`${f.name} is larger than 60 MB.`);
        if (/\.(zip|kmz)$/i.test(f.name)) (await unzip(f.bytes, (n) => known.test(n) && !n.includes('__MACOSX'))).forEach((b, n) => pool.set(n, b));
        else pool.set(f.name, f.bytes);
    }
    const text = (b) => new TextDecoder().decode(b).replace(/^\uFEFF/, '');
    const stem = (n) => n.replace(/\.[^.]*$/, '');
    const find = (base, ext) => [...pool.keys()].find((n) => stem(n).toLowerCase() === base.toLowerCase() && n.toLowerCase().endsWith(ext));
    for (const [name, bytes] of pool) {
        const layer = stem(name.split('/').pop());
        if (/\.shp$/i.test(name)) {
            const prj = find(stem(name), '.prj');
            const dbf = find(stem(name), '.dbf');
            if (!prj) notes.push(`${layer}: no .prj file, read as degrees (WGS 84).`);
            shapes.push(...readShapefile(bytes, { prj: prj ? text(pool.get(prj)) : '', dbf: dbf ? pool.get(dbf) : null, layer }));
        } else if (/\.kml$/i.test(name)) shapes.push(...readKml(text(bytes)).map((s) => ({ ...s, layer: s.layer || layer })));
        else if (/\.(geojson|json)$/i.test(name)) shapes.push(...readGeoJson(text(bytes), layer));
        else if (/\.(csv|txt|tsv)$/i.test(name)) {
            const parsed = parseCoordinateText(text(bytes), options);
            notes.push(...(parsed.errors || []).slice(0, 5).map((e) => `${layer}: ${e}`));
            parsed.points.forEach((p) => shapes.push({ kind: 'point', name: p.name || '', layer, props: p.type ? { type: String(p.type).replace(/_/g, ' ') } : {}, coords: [[p.lat, p.lng]] }));
        } else if (!/\.(prj|dbf|shx|cpg|qpj|sbn|sbx|xml)$/i.test(name)) notes.push(`${name} was not read: use GeoJSON, KML, KMZ, a zipped shapefile or CSV.`);
    }
    return { shapes, notes };
}

/** Rows of the import dialog: points of the same layer and role together, every line and polygon on its own. */
export function groupShapes(shapes) {
    const groups = new Map();
    shapes.forEach((s, i) => {
        const role = guessRole(s);
        const key = s.kind === 'point' ? `point|${s.layer}|${role}` : `shape|${i}`;
        if (!groups.has(key)) groups.set(key, { kind: s.kind, role, shapes: [], layer: s.layer });
        groups.get(key).shapes.push(s);
    });
    return [...groups.values()].map((g) => ({
        ...g,
        title: g.shapes.length === 1 ? g.shapes[0].name || g.layer || { point: 'Point', line: 'Line', polygon: 'Area' }[g.kind] : g.layer || 'Points',
        detail: g.kind === 'point' ? `${g.shapes.length} point${g.shapes.length > 1 ? 's' : ''}`
            : g.kind === 'line' ? `line, ${polylineLengthKm(g.shapes[0].coords).toFixed(1)} km` : `area with ${g.shapes[0].coords.length} corners`
    }));
}
