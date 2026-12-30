/**
 * Horizontal directional drillings of the export cables: under the beach at the landfall, and on land under the main roads, railways,
 * rivers, canals and dykes a cable route crosses. What a route crosses comes from OpenStreetMap (Overpass API, only the surroundings
 * of the route). The lengths are planning values. No DOM access; scripts/owf-drillings.test.js.
 */
import { pointInPolygon, polylineLengthKm } from '../map/mapUtils.js?v=e6b3bcc053';

export const OVERPASS = 'https://overpass-api.de/api/interpreter';
export const OSM_CREDIT = 'Roads, railways and waters: © OpenStreetMap contributors (ODbL)';
const KM_LAT = 111.2;
const kmLng = (lat) => 111.32 * Math.cos(lat * Math.PI / 180);

/** Kinds of obstacle: [name, usual width m, distance of entry and exit from its edges m]. Planning values of Electrisim. */
export const OBSTACLES = {
    motorway: ['motorway or expressway', 50, 50], road: ['main road', 12, 30], railway: ['railway', 20, 40], river: ['river', 30, 50], canal: ['canal', 20, 50], water: ['lake or pond', 0, 50], dyke: ['dyke', 30, 45], beach: ['beach and dunes', 0, 0]
};
/** Drillings closer than this are drilled as one (m), and the length from which on one drilling is long for a cable duct (m). */
export const JOIN_M = 60;
export const LONG_M = 1200;
const MAIN_ROADS = 'motorway|trunk|primary|secondary|tertiary';

/** Question to OpenStreetMap: everything a cable is drilled under within some metres of the lines. */
export function overpassQuery(lines) {
    const parts = lines.flatMap((coords) => {
        const at = `(around:30,${thin(coords).map((p) => `${p[0].toFixed(5)},${p[1].toFixed(5)}`).join(',')})`;
        return [`way${at};`];
    });
    return `[out:json][timeout:40];(${parts.join('')})->.near;(way.near["highway"~"^(${MAIN_ROADS})(_link)?$"];way.near["railway"~"^(rail|light_rail|narrow_gauge|tram|subway)$"];way.near["waterway"~"^(river|canal)$"];`
        + 'way.near["natural"="water"];way.near["man_made"="dyke"];);out tags geom;';
}

/** Fewer points of a line for the question, at most 12 m beside it. */
export function thin(coords) {
    const keep = [coords[0]];
    const part = (a, b) => {
        let [far, at] = [0.012, -1];
        for (let i = a + 1; i < b; i++) { const d = beside(coords[i], coords[a], coords[b]); if (d > far) [far, at] = [d, i]; }
        if (at < 0) keep.push(coords[b]);
        else { part(a, at); part(at, b); }
    };
    part(0, coords.length - 1);
    return keep;
}
function beside(p, a, b) {
    const x = kmLng(p[0]);
    const [ax, ay, bx, by] = [(a[1] - p[1]) * x, (a[0] - p[0]) * KM_LAT, (b[1] - p[1]) * x, (b[0] - p[0]) * KM_LAT];
    const [dx, dy] = [bx - ax, by - ay];
    const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(ax + t * dx, ay + t * dy);
}

const answers = new Map();      // kept while the page is open

export async function fetchObstacles(lines, { signal } = {}) {
    const query = overpassQuery(lines);
    if (answers.has(query)) return answers.get(query);
    const answer = await fetch(OVERPASS, { method: 'POST', body: new URLSearchParams({ data: query }), signal, credentials: 'omit' });
    if (!answer.ok) throw new Error(answer.status === 429 || answer.status === 504 ? 'OpenStreetMap is busy. Try again in a minute.' : `OpenStreetMap: ${answer.status}`);
    const found = readObstacles(await answer.json());
    answers.set(query, found);
    return found;
}

/** Answer of the Overpass API -> [{ kind, name, width, coords, area }]. Tunnels and bridges over the route are not in the way of a cable. */
export function readObstacles(json) {
    return (json.elements || []).filter((x) => x.geometry?.length > 1 && x.tags && !['yes', 'building_passage'].includes(x.tags.tunnel)).map(({ tags: t, geometry }) => {
        const coords = geometry.map((p) => [p.lat, p.lon]);
        const width = Number.parseFloat(t.width);
        const area = t.natural === 'water';
        const kind = area ? (['river', 'canal'].includes(t.water) ? t.water : 'water') : t.highway ? (/^(motorway|trunk)/.test(t.highway) ? 'motorway' : 'road') : t.railway ? 'railway' : t.man_made === 'dyke' ? 'dyke' : t.waterway;
        return { kind, name: t.ref && t.highway ? t.ref : t.name || t.ref || '', width: Number.isFinite(width) && width > 0 && width < 2000 ? width : null, coords, area };
    }).filter((x) => OBSTACLES[x.kind] && (!x.area || x.coords.length > 3));
}

/** Where two pieces cross: share of a to b, or null. */
function crossing(a, b, c, d) {
    const [px, py, qx, qy] = [b[1] - a[1], b[0] - a[0], d[1] - c[1], d[0] - c[0]];
    const det = px * qy - py * qx;
    if (Math.abs(det) < 1e-18) return null;
    const [ex, ey] = [c[1] - a[1], c[0] - a[0]];
    const [t, u] = [(ex * qy - ey * qx) / det, (ex * py - ey * px) / det];
    return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : null;
}

/** Part of a line between two distances from its start (km). */
export function part(coords, from, to) {
    const out = [];
    let at = 0;
    for (let i = 1; i < coords.length; i++) {
        const [a, b] = [coords[i - 1], coords[i]];
        const len = polylineLengthKm([a, b]);
        const place = (km) => [0, 1].map((k) => a[k] + (b[k] - a[k]) * Math.max(0, Math.min(1, len ? (km - at) / len : 0)));
        if (at + len >= from && at <= to) {
            if (!out.length) out.push(place(from));
            out.push(at + len > to ? place(to) : [...b]);
        }
        at += len;
        if (at > to) break;
    }
    return out;
}

/**
 * Drillings of a route on land: [{ from, to (km from its start), m, coords, over: [{ kind, name }] }].
 * An obstacle met at a flat angle, or followed for a while, takes the length it needs along the route.
 */
export function drillingsOf(coords, obstacles) {
    const total = polylineLengthKm(coords);
    const marks = [];
    obstacles.forEach((o) => {
        const [, usual, room] = OBSTACLES[o.kind];
        const lat = coords[0][0];
        const hits = [];
        let at = 0;
        for (let i = 1; i < coords.length; i++) {
            const [a, b] = [coords[i - 1], coords[i]];
            const len = polylineLengthKm([a, b]);
            for (let k = 1; k < o.coords.length; k++) {
                const [c, d] = [o.coords[k - 1], o.coords[k]];
                const t = crossing(a, b, c, d);
                if (t === null) continue;
                const x = kmLng(lat);
                const angle = Math.abs(Math.atan2((b[0] - a[0]) * KM_LAT, (b[1] - a[1]) * x) - Math.atan2((d[0] - c[0]) * KM_LAT, (d[1] - c[1]) * x));
                hits.push({ km: at + t * len, sin: Math.max(0.35, Math.abs(Math.sin(angle))) });
            }
            at += len;
        }
        if (!hits.length) return;
        if (o.area) {                       // between the banks
            hits.sort((p, q) => p.km - q.km);
            const inside = pointInPolygon(coords[0][0], coords[0][1], o.coords);
            const edges = [...(inside ? [0] : []), ...hits.map((h) => h.km)];
            for (let i = 0; i < edges.length; i += 2) marks.push({ from: edges[i] - room / 1000, to: (edges[i + 1] ?? total) + room / 1000, kind: o.kind, name: o.name });
            return;
        }
        hits.forEach((h) => { const half = ((o.width || usual) / h.sin / 2 + room) / 1000; marks.push({ from: h.km - half, to: h.km + half, kind: o.kind, name: o.name }); });
    });
    marks.sort((a, b) => a.from - b.from);
    const joined = [];
    marks.forEach((m) => {
        const last = joined[joined.length - 1];
        const over = { kind: m.kind, name: m.name };
        if (last && m.from - last.to < JOIN_M / 1000) {
            last.to = Math.max(last.to, m.to);
            if (!last.over.some((x) => x.kind === over.kind && x.name === over.name)) last.over.push(over);
        } else joined.push({ from: m.from, to: m.to, over: [over] });
    });
    return joined.map((j) => finish(coords, Math.max(0, j.from), Math.min(total, j.to), j.over)).filter((j) => j.m > 0);
}

const finish = (coords, from, to, over) => ({ from: Number(from.toFixed(3)), to: Number(to.toFixed(3)), m: Math.ceil((to - from) * 100) * 10, coords: part(coords, from, to).map((p) => p.map((v) => Number(v.toFixed(6)))), over });

/** The drilling at the landfall: from the place where the cables come ashore out to sea. coords: route at sea with its end at the landfall. */
export function landfallDrilling(coords, km) {
    const total = polylineLengthKm(coords);
    return km > 0 && total > 0 ? finish(coords, Math.max(0, total - km), total, [{ kind: 'beach', name: '' }]) : null;
}

/** A river can be there twice, as a line and as the area between its banks: the same words once. */
export function overText(over) {
    const names = new Map();
    over.forEach(({ kind, name }) => { const what = OBSTACLES[kind][0]; if (!names.has(what)) names.set(what, new Set()); if (name) names.get(what).add(name); });
    if ((names.has('river') || names.has('canal')) && names.has('lake or pond')) names.delete('lake or pond');
    return [...names].map(([what, list]) => `${what}${list.size ? ` ${[...list].join(', ')}` : ''}`).join(' and ');
}

export const drillingText = (d) => `${overText(d.over)}, about ${d.m} m${d.m > LONG_M ? ', long for one drilling' : ''}`;
