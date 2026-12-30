/**
 * Routes on land over the plots of the Polish land register: a cable or an overhead line from the landfall to the onshore substation and
 * from there to the grid connection. The plots with their owner group and land use and the buildings come live from the register of the
 * counties (GUGiK, public service, only for the surroundings of the route), the building permits from data/permits-pl.bin
 * (scripts/update-permits-pl.py). No DOM access; scripts/owf-plot-routing.test.js.
 */
import { BUILT, FOREST, NATURA, SEA, STRICT, describe, exact, groundAt, inPolygon, landGrid, lengthKm, makeGrid, snap, spread, straighten, wayBack } from './cableRouting.js?v=56df56efab';

export const REGISTER = 'https://mapy.geoportal.gov.pl/wss/service/PZGIK/EGIB/WFS/UslugaZbiorcza';
export const PLOT_CREDIT = 'Land and building register of the counties (GUGiK); building permits: GUNB';
/** One request covers about 1 km². */
const TILE = { lat: 0.009, lng: 0.0155 };
const PAGE = 1000;
const MAX_TILES = 220;
const KM_LAT = 111.2;
const kmLng = (lat) => 111.32 * Math.cos(lat * Math.PI / 180);

/** Owner groups of the register (§ 14 of the regulation of 27 July 2021): [name, public?] */
const OWNERS = {
    1: ['State', true], 2: ['State, perpetual usufruct', false], 3: ['State-owned company', true], 4: ['Commune', true], 5: ['Commune, perpetual usufruct', false], 6: ['Company of a commune or county', true],
    7: ['Private person', false], 8: ['Cooperative', false], 9: ['Church', false], 10: ['Land community', false], 11: ['County', true], 12: ['County, perpetual usufruct', false], 13: ['Voivodeship', true],
    14: ['Voivodeship, perpetual usufruct', false], 15: ['Company', false], 16: ['Other owner', false]
};
/** Land use of the register: symbol -> [name, cost of a metre for a cable, for an overhead line]. A metre of arable land costs 1. */
const USES = {
    R: ['arable land', 1, 1], Ł: ['meadow', 1.2, 1], Ps: ['pasture', 1.1, 1], S: ['orchard', 1.8, 2], Br: ['farm buildings', 5, 8], Lzr: ['trees on farmland', 1.8, 1.8], Wsr: ['pond', 6, 1.5],
    W: ['ditch', 1.3, 1], N: ['wasteland', 1.1, 1], Ls: ['forest', 2.4, 3.2], Lz: ['trees and bushes', 1.8, 2], B: ['housing', 8, 20], Ba: ['industry', 5, 6], Bi: ['other buildings', 5, 6],
    Bp: ['building land', 4, 8], Bz: ['recreation', 4, 6], K: ['mining', 5, 4], dr: ['road', 1, 1.3], Tk: ['railway', 3, 2], Ti: ['transport', 2, 2], Tp: ['land for a road', 1.2, 1.3],
    Wm: ['sea', 6, 1.5], Wp: ['river', 5, 1.3], Ws: ['lake', 8, 2], Tr: ['other land', 1.5, 1.5], E: ['ecological site', 4, 4]
};
const SYMBOL = /^(Lzr|Wsr|Wm|Wp|Ws|W|Ls|Lz|Br|Ba|Bi|Bp|Bz|B|dr|Tk|Ti|Tp|Tr|K|Ps|S|Ł|R|N|E)/;
const GROUND_USE = { [FOREST]: 'Ls', [BUILT]: 'B', 4: 'W' };
/** Factors on the cost of a plot, and the cost of entering one more plot (km of the best ground): every owner has to agree. */
export const PLOT_COST = { public: 0.85, powerLine: 0.7, substation: 3, solar: 8, houses: [8, 15], natura: [1.8, 3], strict: 60, beach: 4, enterPublic: 0.02, enterPrivate: 0.05 };
/** Half the width of the lane of an overhead line without houses (m), by voltage: 400 kV and 220 kV as the Polish TSO plans them, 110 kV an assumption. */
export const laneM = (kv) => (kv >= 300 ? 35 : kv >= 180 ? 25 : 20);

/** Land use in plain words. */
export const useName = (symbol) => (USES[symbol] || ['other land'])[0];
export const usesOf = (text) => [...new Set(String(text || '').split(',').map((s) => (SYMBOL.exec(s.trim()) || [])[1]).filter(Boolean))];
export const ownerOf = (text) => OWNERS[Number(String(text || '').split(',')[0])] || null;

// ---- data ------------------------------------------------------------------------------------------------------------------------

let permitsLoading = null;
export function loadPermits() {
    permitsLoading ||= (async () => {
        const answer = await fetch(new URL('../../../data/permits-pl.bin?v=2026-12-29', import.meta.url));
        if (!answer.ok) throw new Error('The building permits could not be loaded.');
        return readPermits(JSON.parse(await new Response(answer.body.pipeThrough(new DecompressionStream('gzip'))).text()));
    })().catch((err) => { permitsLoading = null; throw err; });
    return permitsLoading;
}

export function readPermits(raw) {
    const sets = (table) => new Map(Object.entries(table).map(([region, plots]) => [region, new Set(plots.split(' '))]));
    const [solar, houses] = [sets(raw.solar), sets(raw.houses)];
    return {
        date: raw.date, housesSince: raw.housesSince,
        /** What was permitted on a plot, by its number in the register such as 221504_2.0016.25/5. */
        of(id) {
            const cut = id.lastIndexOf('.');
            const [region, number] = [id.slice(0, cut), id.slice(cut + 1)];
            const power = (raw.power[region]?.[number] || []).map((i) => ({ name: raw.projects[i][0], kind: raw.projects[i][1], year: raw.projects[i][2] }));
            return { power, solar: !!solar.get(region)?.has(number), houses: !!houses.get(region)?.has(number) };
        }
    };
}

const swap = (rings) => rings.map((ring) => ring.map(([lng, lat]) => [lat, lng]));
const polygonsOf = (g) => (g?.type === 'Polygon' ? [swap(g.coordinates)] : g?.type === 'MultiPolygon' ? g.coordinates.map(swap) : []);
const tiles = new Map();        // answers of the register, kept while the page is open

async function layerOf(name, { row, col }, signal) {
    const box = [row * TILE.lat, col * TILE.lng, (row + 1) * TILE.lat, (col + 1) * TILE.lng].map((v) => v.toFixed(5)).join(',');
    const out = [];
    for (let start = 0; start < 8 * PAGE; start += PAGE) {
        const query = new URLSearchParams({ SERVICE: 'WFS', VERSION: '2.0.0', REQUEST: 'GetFeature', TYPENAMES: `ms:${name}`, COUNT: PAGE, STARTINDEX: start, SRSNAME: 'EPSG:4326', BBOX: `${box},EPSG:4326`, OUTPUTFORMAT: 'application/json' });
        let answer;
        for (let turn = 0; ; turn++) {
            try {
                answer = await fetch(`${REGISTER}?${query}`, { signal, credentials: 'omit' });
                if (answer.ok) break;
                throw new Error(`Land register: ${answer.status}`);
            } catch (err) {
                if (signal?.aborted || turn === 2) throw err;
                await new Promise((r) => { setTimeout(r, 700 * (turn + 1)); });
            }
        }
        const { features = [] } = await answer.json();
        out.push(...features);
        if (features.length < 0.85 * PAGE) break;       // a page has a little less than what was asked for
    }
    return out;
}

/** Plots and buildings of the tiles: { plots: [{ id, number, region, commune, uses, owner, polygons }], buildings: [{ home, polygons }] }. */
export async function fetchPlots(list, { signal, onProgress = () => {} } = {}) {
    let done = 0;
    const queue = [...list];
    const work = async () => {
        while (queue.length) {
            const tile = queue.shift();
            const key = `${tile.row}/${tile.col}`;
            if (!tiles.has(key)) {
                const [plots, buildings] = await Promise.all([layerOf('dzialki', tile, signal), layerOf('budynki', tile, signal)]);
                tiles.set(key, {
                    plots: plots.map(({ properties: p, geometry }) => ({ id: p.ID_DZIALKI, number: p.NUMER_DZIALKI, region: p.NAZWA_OBREBU, commune: p.NAZWA_GMINY, uses: usesOf(p.KLASOUZYTKI_EGIB), owner: p.GRUPA_REJESTROWA || '', polygons: polygonsOf(geometry) })),
                    buildings: buildings.map(({ properties: p, geometry }) => ({ id: p.ID_BUDYNKU, home: p.RODZAJ === 'm', polygons: polygonsOf(geometry) }))
                });
            }
            onProgress(++done, list.length);
        }
    };
    await Promise.all(Array.from({ length: 4 }, work));
    const unique = (kind) => [...new Map(list.flatMap((t) => tiles.get(`${t.row}/${t.col}`)[kind]).filter((x) => x.polygons.length).map((x, i) => [x.id || `#${i}`, x])).values()];
    return { plots: unique('plots'), buildings: unique('buildings') };
}

/** Tiles within `reach` km of a line. */
export function tilesAlong(coords, reach) {
    const out = new Map();
    for (let i = 1; i < coords.length; i++) {
        const n = Math.max(1, Math.ceil(lengthKm([coords[i - 1], coords[i]]) / 0.25));
        for (let k = 0; k <= n; k++) {
            const [lat, lng] = [0, 1].map((x) => coords[i - 1][x] + (coords[i][x] - coords[i - 1][x]) * k / n);
            const [a, b] = [reach / KM_LAT, reach / kmLng(lat)];
            for (let row = Math.floor((lat - a) / TILE.lat); row <= Math.floor((lat + a) / TILE.lat); row++) {
                for (let col = Math.floor((lng - b) / TILE.lng); col <= Math.floor((lng + b) / TILE.lng); col++) out.set(`${row}/${col}`, { row, col });
            }
        }
    }
    return [...out.values()];
}

// ---- cost of the ground ----------------------------------------------------------------------------------------------------------

/** The land use that counts at a place of a plot with several of them; ground: value of the land grid there. */
export function useAt(uses, ground) {
    const kind = ground === null ? 1 : ground & 7;
    if (!uses.length) return GROUND_USE[kind] || 'R';
    if (uses.length === 1) return uses[0];
    const woods = uses.find((u) => u === 'Ls' || u === 'Lz' || u === 'Lzr');
    const built = uses.find((u) => /^B/.test(u));
    if (kind === FOREST && woods) return woods;
    if (kind === BUILT && built) return built;
    return uses.filter((u) => u !== woods && !/^B|^W/.test(u)).sort((a, b) => USES[a][1] - USES[b][1])[0] || uses[0];
}

/** Factor of a plot from its owner and what was permitted on it; what: 0 cable, 1 overhead line. */
export function plotFactor(plot, permit, what) {
    let f = ownerOf(plot.owner)?.[1] ? PLOT_COST.public : 1;
    if (permit.houses) f *= PLOT_COST.houses[what];
    if (permit.solar) f *= PLOT_COST.solar;
    // where the line of another project was permitted one more is likely to be possible beside it; its substation is in the way
    if (permit.power.some((p) => p.kind === 'line')) f *= permit.power.some((p) => p.kind === 'station') ? 1 : PLOT_COST.powerLine;
    else if (permit.power.length) f *= PLOT_COST.substation;
    return f;
}

function plotGrid({ data, permits, plots, buildings, band, from, to, line, zones, blocked }) {
    const what = line.overhead ? 1 : 0;
    const corners = band.flatMap(({ row, col }) => [{ lat: row * TILE.lat, lng: col * TILE.lng }, { lat: (row + 1) * TILE.lat, lng: (col + 1) * TILE.lng }]);
    const g = makeGrid(corners, 0, 0.012, 1000000);
    g.plot = new Int32Array(g.cost.length);
    g.entry = [0, ...plots.map((p) => (ownerOf(p.owner)?.[1] ? PLOT_COST.enterPublic : PLOT_COST.enterPrivate))];
    const inBand = new Set(band.map(({ row, col }) => `${row}/${col}`));
    const factors = plots.map((p) => plotFactor(p, permits.of(p.id), what));
    plots.forEach((p, i) => g.fill(p.polygons.flat().length ? p.polygons : [], (c) => { g.plot[c] = i + 1; }));
    const near = (lat, lng, p, km) => Math.abs(lat - p.lat) * KM_LAT < km && Math.abs(lng - p.lng) * 64 < km;
    // the protected strip behind the beach is crossed the short way
    const beach = (lat, lng) => [0.0014, 0.0027].some((d) => (groundAt(data, lat + d, lng) & 7) === SEA);
    for (let i = 0; i < g.cost.length; i++) {
        const [lat, lng] = g.at(i);
        const ground = groundAt(data, lat, lng);
        const k = g.plot[i];
        if (!inBand.has(`${Math.floor(lat / TILE.lat)}/${Math.floor(lng / TILE.lng)}`) || ground === null || ((ground & 7) === SEA && !near(lat, lng, from, 0.4) && (!k || plots[k - 1].uses.includes('Wm')))) {
            g.cost[i] = Infinity;
            continue;
        }
        g.cost[i] = USES[useAt(k ? plots[k - 1].uses : [], ground)][1 + what] * (k ? factors[k - 1] : 1) * (ground & NATURA ? PLOT_COST.natura[what] : 1) * ((ground & 7) === STRICT ? PLOT_COST.strict : 1)
            * (beach(lat, lng) ? PLOT_COST.beach : 1);
    }
    // distance to the buildings: a cable keeps the width of its trenches, an overhead line the width of its lane
    const keep = line.halfWidthM / 1000;
    const steps = line.overhead ? [[keep, blocked, 20], [0.1, 6, 1.5], [0.2, 2, 1]] : [[keep + 0.003, blocked, blocked], [keep + 0.02, 4, 2], [keep + 0.05, 1.5, 1]];
    const factor = new Float32Array(g.cost.length).fill(1);
    buildings.forEach((b) => b.polygons.forEach(([outline]) => {
        const [lats, lngs] = [outline.map((p) => p[0]), outline.map((p) => p[1])];
        const [lo, hi] = [[Math.min(...lats), Math.min(...lngs)], [Math.max(...lats), Math.max(...lngs)]];
        const x = kmLng(lo[0]);
        const most = steps[steps.length - 1][0];
        const [first, last] = [g.index(hi[0] + most / KM_LAT, lo[1] - most / x), g.index(lo[0] - most / KM_LAT, hi[1] + most / x)];
        for (let r = Math.floor(first / g.cols); r <= Math.floor(last / g.cols); r++) {
            for (let c = first % g.cols; c <= last % g.cols; c++) {
                const i = r * g.cols + c;
                const [lat, lng] = g.at(i);
                const d = Math.hypot(Math.max(0, lo[0] - lat, lat - hi[0]) * KM_LAT, Math.max(0, lo[1] - lng, lng - hi[1]) * x);
                const step = steps.find(([km]) => d <= km);
                if (step) factor[i] = Math.max(factor[i], step[b.home ? 1 : 2]);
            }
        }
    }));
    for (let i = 0; i < g.cost.length; i++) g.cost[i] *= factor[i];
    g.fill(zones.map((z) => [z]), (i) => { g.cost[i] = Infinity; });
    // the ends themselves can always be reached
    [from, to].forEach((p) => {
        const n = Math.ceil(0.05 / g.cell);
        const at = g.index(p.lat, p.lng);
        for (let r = -n; r <= n; r++) for (let c = -n; c <= n; c++) { const i = at + r * g.cols + c; if (i >= 0 && i < g.cost.length && !(g.cost[i] < 3)) g.cost[i] = 3; }
    });
    return g;
}

// ---- what a route runs over --------------------------------------------------------------------------------------------------------

/** Plots by place, for quick questions. */
function finder(items) {
    const cells = new Map();
    const size = 0.002;
    items.forEach((item) => item.polygons.forEach(([outline]) => {
        const [lats, lngs] = [outline.map((p) => p[0]), outline.map((p) => p[1])];
        for (let r = Math.floor(Math.min(...lats) / size); r <= Math.floor(Math.max(...lats) / size); r++) {
            for (let c = Math.floor(Math.min(...lngs) / size); c <= Math.floor(Math.max(...lngs) / size); c++) {
                const key = r * 1e6 + c;
                if (!cells.has(key)) cells.set(key, new Set());
                cells.get(key).add(item);
            }
        }
    }));
    return (lat, lng, around = 0) => {
        const out = new Set();
        const [r0, c0] = [Math.floor(lat / size), Math.floor(lng / size)];
        for (let r = r0 - around; r <= r0 + around; r++) for (let c = c0 - around; c <= c0 + around; c++) (cells.get(r * 1e6 + c) || []).forEach((x) => out.add(x));
        return out;
    };
}
const covers = (item, lat, lng) => item.polygons.some(([outline, ...holes]) => inPolygon(lat, lng, outline) && !holes.some((h) => inPolygon(lat, lng, h)));

function toEdges([lat, lng], ring) {
    const x = kmLng(lat);
    let least = Infinity;
    for (let i = 1; i < ring.length; i++) {
        const [ax, ay, bx, by] = [(ring[i - 1][1] - lng) * x, (ring[i - 1][0] - lat) * KM_LAT, (ring[i][1] - lng) * x, (ring[i][0] - lat) * KM_LAT];
        const [dx, dy] = [bx - ax, by - ay];
        const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
        least = Math.min(least, Math.hypot(ax + t * dx, ay + t * dy));
    }
    return least;
}

/**
 * The plots under a line, in its order: { plots: [{ id, number, region, commune, use, owner, public, km, power, solar, houses }], houseM, roads, railways, waters }.
 * houseM: distance to the nearest house, up to 200 m; roads and so on: how often it crosses one.
 */
export function plotsUnder(coords, { plots, buildings, permits, data }) {
    const at = finder(plots);
    const homes = finder(buildings.filter((b) => b.home));
    const rows = new Map();
    const crossed = { road: 0, railway: 0, water: 0 };
    const kindOf = { dr: 'road', Tk: 'railway', Wp: 'water', Ws: 'water', W: 'water' };
    let [last, lastKind, house] = [null, '', Infinity];
    for (let i = 1; i < coords.length; i++) {
        const [a, b] = [coords[i - 1], coords[i]];
        const len = lengthKm([a, b]);
        const n = Math.max(1, Math.ceil(len / 0.004));
        for (let k = 0; k < n; k++) {
            const [lat, lng] = [0, 1].map((x) => a[x] + (b[x] - a[x]) * (k + 0.5) / n);
            const plot = last && covers(last, lat, lng) ? last : [...at(lat, lng)].find((p) => covers(p, lat, lng)) || null;
            const kind = plot ? kindOf[plot.uses.length === 1 ? plot.uses[0] : ''] || '' : '';
            if (kind && kind !== lastKind) crossed[kind]++;
            [last, lastKind] = [plot, kind];
            if (plot) {
                if (!rows.has(plot.id)) rows.set(plot.id, { plot, km: 0, uses: new Map() });
                const row = rows.get(plot.id);
                const use = useAt(plot.uses, groundAt(data, lat, lng));
                row.km += len / n;
                row.uses.set(use, (row.uses.get(use) || 0) + len / n);
            }
            if (k % 5 === 0) homes(lat, lng, 1).forEach((h) => h.polygons.forEach(([ring]) => { house = Math.min(house, inPolygon(lat, lng, ring) ? 0 : 1000 * toEdges([lat, lng], ring)); }));
        }
    }
    return {
        plots: [...rows.values()].map(({ plot, km, uses }) => {
            const owner = ownerOf(plot.owner);
            const main = [...uses].sort((x, y) => y[1] - x[1])[0][0];
            return { id: plot.id, number: plot.number, region: plot.region, commune: plot.commune, use: plot.uses.length ? USES[main][0] : '', owner: owner ? owner[0] : '', public: owner ? owner[1] : null, km: Math.round(km * 1e4) / 1e4, ...permits.of(plot.id) };
        }),
        houseM: house > 200 ? null : Math.round(house), roads: crossed.road, railways: crossed.railway, waters: crossed.water
    };
}

// ---- the route ---------------------------------------------------------------------------------------------------------------------

/**
 * Route over plots between two places.
 * line: { overhead, kv, circuits, spacingM }; zones: rings to stay out of; keep: a line the user drew, which is only looked at.
 * Returns { coords, facts (describe() and plotsUnder()), notes, plots, permitted } - plots: those under the route with their outlines, permitted: those around it with a permit.
 */
export async function routeOverPlots(data, permits, { from, to, line, zones = [], keep = null, signal, onProgress = () => {} }) {
    const width = line.overhead ? laneM(line.kv) * Math.ceil(Math.max(1, line.circuits) / 2) : (Math.max(1, line.circuits) - 1) / 2 * (line.spacingM || 5) + 5;
    line = { ...line, halfWidthM: width };
    const notes = [];
    let first = keep;
    if (!first) {                       // roughly over the land cover, to know which plots matter
        const g = landGrid(data, [from, to], zones, 6, line.overhead);
        const [a, b] = [snap(g, from.lat, from.lng), snap(g, to.lat, to.lng)];
        const field = spread(g, a, b);
        first = a < 0 || b < 0 || !Number.isFinite(field.cost[b]) ? [[from.lat, from.lng], [to.lat, to.lng]] : exact(from, straighten(g, wayBack(field, b).reverse()), to);
    }
    let band = [];
    for (const reach of keep ? [0.25] : [1, 0.7, 0.45, 0.25]) {
        band = tilesAlong(first, reach);
        if (band.length <= MAX_TILES) break;
    }
    if (band.length > MAX_TILES * 1.5) throw new Error(`The route is too long for the land register: ${Math.round(lengthKm(first))} km. Up to about 60 km are possible.`);
    const found = await fetchPlots(band, { signal, onProgress });
    if (!found.plots.length) throw new Error('The land register has no plots here.');
    let coords = keep;
    if (!coords) {
        onProgress(band.length, band.length, 'route');
        await new Promise((r) => { setTimeout(r, 30); });
        for (const blocked of [Infinity, 150]) {
            const g = plotGrid({ data, permits, ...found, band, from, to, line, zones, blocked });
            const [a, b] = [snap(g, from.lat, from.lng, 0.3), snap(g, to.lat, to.lng, 0.3)];
            const field = a < 0 || b < 0 ? null : spread(g, a, b);
            if (field && Number.isFinite(field.cost[b])) {
                coords = exact(from, straighten(g, wayBack(field, b).reverse(), line.overhead ? 1.05 : 1.02), to);
                break;
            }
            if (blocked === Infinity) notes.push(`There is no way that keeps ${Math.round(width)} m from every house. The route passes some of them closer.`);
        }
        if (!coords) throw new Error('No way over the plots was found. Check that no exclusion zone closes the way.');
    }
    const under = plotsUnder(coords, { ...found, permits, data });
    const unknown = under.plots.filter((p) => p.public === null).length;
    if (unknown) notes.push(`${unknown === under.plots.length ? 'This county does not publish' : `For ${unknown} plot${unknown > 1 ? 's' : ''} the county does not publish`} the owner group and the land use. There the route follows the land cover.`);
    const ids = new Set(under.plots.map((p) => p.id));
    return {
        coords, notes, facts: { ...describe(data, coords, 'land'), ...under, laneM: Math.round(2 * width) },
        plots: found.plots.filter((p) => ids.has(p.id)), permitted: found.plots.map((p) => ({ ...p, permit: permits.of(p.id) })).filter((p) => p.permit.power.length || p.permit.solar || p.permit.houses)
    };
}

/** Numbers for the table of the routes. */
export function plotSummary(facts) {
    const { plots } = facts;
    const sum = (test) => plots.filter(test).reduce((s, p) => s + p.km, 0);
    const [open, state] = [plots.filter((p) => p.public === false), plots.filter((p) => p.public)];
    const projects = [...new Set(plots.flatMap((p) => p.power.filter((x) => x.kind === 'line').map((x) => `${x.name} (${x.year})`)))];
    return { count: plots.length, private: open.length, privateKm: sum((p) => p.public === false), public: state.length, publicKm: sum((p) => p.public), unknown: plots.length - open.length - state.length, houses: plots.filter((p) => p.houses).length, solar: plots.filter((p) => p.solar).length, projects };
}

/** The plots of a route as CSV with semicolons, for a spreadsheet. */
export function plotsCsv(routes) {
    const cell = (v) => (/[;"\n]/.test(String(v ?? '')) ? `"${String(v).replace(/"/g, '""')}"` : String(v ?? ''));
    const rows = [['Route', 'Plot', 'Commune', 'District', 'Number', 'Land use', 'Owner group', 'Length on the plot (m)', 'Permits for power lines and substations', 'Permit for new houses', 'Permit for a solar farm']];
    routes.forEach(({ name, plots }) => plots.forEach((p) => rows.push([name, p.id, p.commune, p.region, p.number, p.use || 'not published', p.owner || 'not published', Math.round(1000 * p.km),
        p.power.map((x) => `${x.name} (${x.year})`).join(', '), p.houses ? 'yes' : '', p.solar ? 'yes' : ''])));
    return `\ufeff${rows.map((r) => r.map(cell).join(';')).join('\r\n')}\r\n`;
}

