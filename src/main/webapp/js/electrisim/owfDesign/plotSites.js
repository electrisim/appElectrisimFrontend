/**
 * Plots for the onshore substation, from the land register (plotRouting.js): what is known about a plot, where on it the substation
 * fits best, and which plots near the grid connection suit. No DOM access; scripts/owf-plot-routing.test.js.
 */
import { NATURA, STRICT, groundAt, inPolygon } from './cableRouting.js?v=56df56efab';
import { fetchPlots, ownerOf, tilesAlong, useAt, useName } from './plotRouting.js?v=a053b9d3a5';

const KM_LAT = 111.2;
const kmLng = (lat) => 111.32 * Math.cos(lat * Math.PI / 180);
const GROUND = new Set(['R', 'Ł', 'Ps', 'N', 'Bp', 'Tr', 'Ba']);
/** How far from the grid connection point plots are looked for, km: usual value and the most the land register is asked for. */
export const SUGGEST_KM = 2.5;
export const MOST_KM = 6;

/** Area of an onshore substation (ha): a planning value of Electrisim, 6 ha for 1000 MW and at least 2 ha. */
export const usualArea = (mw) => Math.max(2, Math.round(0.012 * mw) / 2);

const flat = (ring, lat0, lng0) => ring.map(([lat, lng]) => [(lng - lng0) * 1000 * kmLng(lat0), (lat - lat0) * 1000 * KM_LAT]);
const shoelace = (p) => Math.abs(p.reduce((s, [x, y], i) => { const [a, b] = p[(i + 1) % p.length]; return s + x * b - a * y; }, 0)) / 2;

/** Hectares of a plot, without its holes. */
export function hectares(polygons) {
    const [lat0, lng0] = polygons[0][0][0];
    return polygons.reduce((s, [outline, ...holes]) => s + shoelace(flat(outline, lat0, lng0)) - holes.reduce((h, r) => h + shoelace(flat(r, lat0, lng0)), 0), 0) / 10000;
}

function toRing(x, y, ring) {
    let least = Infinity;
    for (let i = 1; i < ring.length; i++) {
        const [ax, ay, bx, by] = [ring[i - 1][0] - x, ring[i - 1][1] - y, ring[i][0] - x, ring[i][1] - y];
        const [dx, dy] = [bx - ax, by - ay];
        const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
        least = Math.min(least, Math.hypot(ax + t * dx, ay + t * dy));
    }
    return least;
}
const within = (x, y, ring) => inPolygon(y, x, ring.map(([a, b]) => [b, a]));

/** The place on a plot farthest from its borders and from buildings: { lat, lng, freeM } - freeM: radius of the free circle around it. */
export function bestPlace(polygons, buildings = []) {
    const [outline, ...holes] = [...polygons].sort((a, b) => b[0].length && a[0].length ? hectares([b]) - hectares([a]) : 0)[0];
    const [lat0, lng0] = outline[0];
    const rings = [outline, ...holes].map((r) => flat(r, lat0, lng0));
    const houses = buildings.flatMap((b) => b.polygons.map(([r]) => flat(r, lat0, lng0)));
    const free = (x, y) => {
        if (!within(x, y, rings[0]) || rings.slice(1).some((h) => within(x, y, h)) || houses.some((h) => within(x, y, h))) return -1;
        return Math.min(...rings.map((r) => toRing(x, y, r)), ...houses.map((h) => toRing(x, y, h)));
    };
    const [xs, ys] = [0, 1].map((k) => rings[0].map((p) => p[k]));
    let [x0, y0, w, h] = [Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
    let best = [(x0 + w / 2), (y0 + h / 2), -1];
    for (let round = 0; round < 3; round++) {
        const n = round ? 10 : 26;
        for (let i = 0; i <= n; i++) {
            for (let j = 0; j <= n; j++) {
                const [x, y] = [x0 + w * i / n, y0 + h * j / n];
                const d = free(x, y);
                if (d > best[2]) best = [x, y, d];
            }
        }
        [w, h] = [w / (round ? 5 : 13), h / (round ? 5 : 13)];
        [x0, y0] = [best[0] - w / 2, best[1] - h / 2];
    }
    if (best[2] < 0) best = [rings[0][0][0], rings[0][0][1], 0];
    return { lat: Number((lat0 + best[1] / 1000 / KM_LAT).toFixed(6)), lng: Number((lng0 + best[0] / 1000 / kmLng(lat0)).toFixed(6)), freeM: Math.max(0, Math.round(best[2])) };
}

const box = (rings) => { const p = rings.flat(2); return [Math.min(...p.map((q) => q[0])), Math.min(...p.map((q) => q[1])), Math.max(...p.map((q) => q[0])), Math.max(...p.map((q) => q[1]))]; };

/** Houses are looked for this far around the substation: the sound of a large one may matter there. */
export const HOMES_KM = 1.2;
/** Outlines of the houses around a place, the nearest first: for the sound of the substation and its 3D view. */
export function homesNear(at, buildings, reach = 1000 * HOMES_KM, most = 80) {
    return buildings.filter((b) => b.home).map((b) => { const ring = b.polygons[0][0]; return { ring, m: 1000 * Math.min(...ring.map(([lat, lng]) => Math.hypot((lat - at.lat) * KM_LAT, (lng - at.lng) * kmLng(at.lat)))) }; })
        .filter((h) => h.m < reach).sort((a, b) => a.m - b.m).slice(0, most).map((h) => h.ring.slice(0, -1).map((p) => p.map((v) => Number(v.toFixed(6)))));
}

/** What is known about a plot: { id, number, region, commune, use, owner, public, ha, at, freeM, houseM, buildings, power, solar, houses, polygons }. */
export function plotInfo(plot, { buildings, permits, data }) {
    const [a, b, c, d] = box(plot.polygons);
    const near = buildings.filter((x) => { const [e, f, g, h] = (x.box ||= box(x.polygons)); return g > a - 0.002 && e < c + 0.002 && h > b - 0.0035 && f < d + 0.0035; });
    const on = near.filter((x) => plot.polygons.some(([outline]) => inPolygon(x.polygons[0][0][0][0], x.polygons[0][0][0][1], outline)));
    const at = bestPlace(plot.polygons, on);
    const homes = near.filter((x) => x.home).map((x) => 1000 * Math.min(...x.polygons[0][0].map(([lat, lng]) => Math.hypot((lat - at.lat) * KM_LAT, (lng - at.lng) * kmLng(at.lat)))));
    const owner = ownerOf(plot.owner);
    const ground = groundAt(data, at.lat, at.lng);
    const use = useAt(plot.uses, ground);
    return {
        id: plot.id, number: plot.number, region: plot.region, commune: plot.commune, use: plot.uses.length ? useName(use) : '', owner: owner ? owner[0] : '', public: owner ? owner[1] : null,
        ha: Math.round(100 * hectares(plot.polygons)) / 100, at: { lat: at.lat, lng: at.lng }, freeM: at.freeM, houseM: homes.length ? Math.round(Math.min(...homes)) : null, buildings: on.length,
        open: GROUND.has(use), natura: !!(ground & NATURA), strict: (ground & 7) === STRICT, ...permits.of(plot.id), polygons: plot.polygons
    };
}

/** What speaks against a plot for a substation of this area, in plain words. */
export function concerns(p, ha) {
    const side = Math.sqrt(ha * 10000);
    return [p.ha < ha ? `only ${p.ha} ha` : 2 * p.freeM < 0.95 * side ? `too narrow for a square of ${Math.round(side)} m` : '', !p.open ? `ground: ${p.use || 'no open ground'}` : '',
        p.houseM !== null && p.houseM < side / 2 + 100 ? `a house ${p.houseM} m from the middle` : '', p.buildings ? `${p.buildings} building${p.buildings > 1 ? 's' : ''} on it` : '',
        p.power.some((x) => x.kind === 'station') ? 'permit for the substation of another project' : p.power.length ? 'permit for a power line or cable' : '', p.houses ? 'permit for new houses' : '', p.solar ? 'permit for a solar farm' : '',
        p.strict ? 'national park or nature reserve' : p.natura ? 'Natura 2000' : ''].filter(Boolean);
}

const km = (a, b) => Math.hypot((a.lat - b.lat) * KM_LAT, (a.lng - b.lng) * kmLng(a.lat));

/** Plots around a place with the register's buildings; reach in km. */
export const plotsNear = (at, reach, options) => fetchPlots(tilesAlong([[at.lat, at.lng], [at.lat, at.lng]], reach), options);

/**
 * Plots that suit a substation of `ha` hectares near the grid connection, the best first: enough open ground in one piece, away from
 * houses, short ways to the grid and to the landfall, public land before private.
 */
export async function suggestPlots(data, permits, { grid, landfall = null, ha, zones = [], most = 8, reach = SUGGEST_KM, signal, onProgress }) {
    const found = await plotsNear(grid, reach, { signal, onProgress });
    const side = Math.sqrt(ha * 10000);
    const rows = found.plots.filter((p) => hectares(p.polygons) >= ha).map((p) => plotInfo(p, { ...found, permits, data }))
        .filter((p) => p.open && !p.strict && !p.houses && !p.solar && !p.power.some((x) => x.kind === 'station') && 2 * p.freeM >= 0.95 * side && km(p.at, grid) <= reach + (reach < 1 ? 0.2 : 0.5) && km(p.at, grid) > side / 2000 + 0.1
            && !zones.some((z) => inPolygon(p.at.lat, p.at.lng, z)));
    rows.forEach((p) => {
        p.gridKm = km(p.at, grid);
        const house = p.houseM === null ? Infinity : p.houseM - side / 2;
        p.score = 1.3 * p.gridKm + (landfall ? km(p.at, landfall) : 0) + (p.public ? 0 : 0.3) + (house < 100 ? 4 : house < 200 ? 1 : 0) + (p.natura ? 3 : 0) + (p.power.length ? 0.5 : 0);
    });
    return { plots: rows.sort((a, b) => a.score - b.score).slice(0, most), looked: found.plots.length };
}

/** The name of a plot, or of an area the user drew. */
export const plotTitle = (p) => (p.drawn ? 'the area you drew' : `plot ${p.region} ${p.number}, ${p.commune}`);

/** Share of a drawn area on every plot, by points on a grid: Map of plot -> hectares. */
function overlaps(ring, plots) {
    const [a, b, c, d] = box([[ring]]);
    const n = 40;
    const cell = (c - a) * KM_LAT * (d - b) * kmLng(a) * 100 / n / n;
    const boxes = plots.map((p) => box(p.polygons));
    const out = new Map();
    for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
            const [lat, lng] = [a + (c - a) * (i + 0.5) / n, b + (d - b) * (j + 0.5) / n];
            if (!inPolygon(lat, lng, ring)) continue;
            const k = plots.findIndex((p, x) => boxes[x][0] <= lat && boxes[x][2] >= lat && boxes[x][1] <= lng && boxes[x][3] >= lng && p.polygons.some(([outline, ...holes]) => inPolygon(lat, lng, outline) && !holes.some((h) => inPolygon(lat, lng, h))));
            if (k >= 0) out.set(plots[k], (out.get(plots[k]) || 0) + cell);
        }
    }
    return out;
}

/**
 * An area the user drew for the substation, in the form of plotInfo(). found: plots and buildings of the register around it, null where there
 * is none; then only its size is known.
 */
export function drawnSite(coords, { found = null, permits = null, data = null } = {}) {
    const ring = [...coords, coords[0]];
    const ha = Math.round(100 * hectares([[ring]])) / 100;
    if (!found) return { id: 'drawn', drawn: true, number: '', region: '', commune: '', use: '', owner: '', public: null, ha, ...(({ lat, lng, freeM }) => ({ at: { lat, lng }, freeM }))(bestPlace([[ring]])), houseM: null, buildings: 0, open: true, natura: false, strict: false, power: [], solar: false, houses: false, covers: [], polygons: [[ring]] };
    const under = [...overlaps(ring, found.plots)].filter(([, area]) => area > 0.005 * ha).sort((x, y) => y[1] - x[1]);
    const info = plotInfo({ id: 'drawn', number: '', region: '', commune: under[0]?.[0].commune || '', uses: [], owner: '', polygons: [[ring]] }, { ...found, permits, data });
    const covers = under.map(([p, area]) => {
        const owner = ownerOf(p.owner);
        return { id: p.id, number: p.number, region: p.region, commune: p.commune, use: p.uses.length ? useName(useAt(p.uses, groundAt(data, info.at.lat, info.at.lng))) : '', owner: owner ? owner[0] : '', public: owner ? owner[1] : null, ha: Math.round(100 * area) / 100, ...permits.of(p.id) };
    });
    return { ...info, drawn: true, covers, open: true, use: '', owner: '', public: covers.length && covers.every((p) => p.public !== null) ? covers.every((p) => p.public) : null,
        power: covers.flatMap((p) => p.power), solar: covers.some((p) => p.solar), houses: covers.some((p) => p.houses) };
}

/** The part of plotInfo() that is kept with the substation. */
export const keptPlot = ({ id, number, region, commune, use, owner, public: open, ha, polygons, power, solar, houses, drawn, covers }) => ({ id, number, region, commune, use, owner, public: open, ha, power, solar, houses, ...(drawn ? { drawn, covers } : {}),
    outline: polygons[0][0].map((p) => p.map((v) => Number(v.toFixed(6)))) });
