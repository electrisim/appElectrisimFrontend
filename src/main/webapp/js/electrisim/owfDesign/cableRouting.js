/**
 * Cable routes from public data: the way with the least cost over a grid, at sea along the cable corridors of the Polish sea plan
 * and of granted permits, on land over open ground, away from buildings, forests, water and protected areas. Also proposes
 * the landfall, the grid substation and a place for the onshore substation. No DOM access; scripts/owf-cable-routing.test.js.
 */
import { distanceKm } from '../map/mapUtils.js?v=e6b3bcc053';

export const CREDIT = 'SIPAM (CC BY 3.0 PL); OpenStreetMap contributors (ODbL); ESA WorldCover 2021 (CC BY 4.0); GDOŚ';
export const [SEA, OPEN, FOREST, BUILT, WATER, STRICT] = [0, 1, 2, 3, 4, 5];
export const NATURA = 8;
const LINE = 16;
/** A metre counts as this many metres of the best ground. Planning values, compared with the cables built near Ustka and Choczewo. */
export const LAND_COST = { [OPEN]: 1, [FOREST]: 2.2, [BUILT]: 10, [WATER]: 8, [STRICT]: 60 };
/** The same for an overhead line: it spans water, but keeps away from houses and needs a wide lane in a forest. */
export const OVERHEAD_COST = { [OPEN]: 1, [FOREST]: 3, [BUILT]: 15, [WATER]: 1.5, [STRICT]: 80 };
const NATURA_FACTOR = 1.8;
const LINE_FACTOR = 0.85;
export const SEA_COST = { turbine: 5, corridor: 1, beside: 4, ownFarm: 1.3, outside: 3, otherFarm: 8, closed: 12, wreck: 6 };
const KM_LAT = 111.2;
const kmLng = (lat) => 111.32 * Math.cos(lat * Math.PI / 180);

function unpack(steps, scale) {
    const out = [];
    let [a, b] = [0, 0];
    for (let i = 0; i < steps.length; i += 2) {
        a += steps[i];
        b += steps[i + 1];
        out.push([a / scale, b / scale]);
    }
    return out;
}

/** The tables of cableRouteData.js and the values of the land grid, ready to use. */
export function readRouteData(m, land) {
    const shapes = (polygons) => polygons.map((rings) => rings.map((r) => unpack(r, m.SCALE)));
    return {
        date: m.DOWNLOADED, grid: m.GRID, land,
        corridors: m.CORRIDORS.map(([name, kind, note, p], id) => ({ id, name, kind, note, polygons: shapes(p) })),
        landfalls: m.LANDFALLS.map(([name, kind, lat, lng]) => ({ name, kind, lat, lng })),
        substations: m.SUBSTATIONS.map(([name, kv, state, lat, lng, own], id) => ({ id, name, kv, state, lat, lng, private: !!own })),
        lines: m.LINES.map(([kv, cable, planned, p]) => ({ kv, cable: !!cable, planned: !!planned, coords: unpack(p, m.SCALE) })),
        farms: m.FARMS.map(([name, p]) => ({ name, polygons: shapes(p) })),
        zones: m.CLOSED_ZONES.map(([name, p]) => ({ name, polygons: shapes(p) })),
        wrecks: m.WRECKS.map(([a, b]) => [a / m.SCALE, b / m.SCALE])
    };
}

let loading = null;
export function loadRouteData() {
    loading ||= (async () => {
        const m = await import('./cableRouteData.js?v=e2c610719f');
        const answer = await fetch(new URL(`../../../data/coast-pl.bin?v=${m.DOWNLOADED}`, import.meta.url));
        if (!answer.ok) throw new Error('The land data could not be loaded.');
        const land = new Uint8Array(await new Response(answer.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
        return readRouteData(m, land);
    })().catch((err) => { loading = null; throw err; });
    return loading;
}

/** Value of the land grid; the open sea north of it is sea, everything else outside is unknown (null). */
export function groundAt(data, lat, lng) {
    const g = data.grid;
    const r = Math.floor((g.north - lat) / g.dlat);
    const c = Math.floor((lng - g.west) / g.dlng);
    if (c < 0 || c >= g.cols || r >= g.rows) return lat > g.north ? SEA : null;
    return r < 0 ? SEA : data.land[r * g.cols + c];
}

export const inPolygon = (lat, lng, ring) => {
    let on = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [a, b] = ring[i];
        const [c, d] = ring[j];
        if ((b > lng) !== (d > lng) && lat < (c - a) * (lng - b) / (d - b) + a) on = !on;
    }
    return on;
};
const inShape = (lat, lng, polygons) => polygons.some(([outline, ...holes]) => inPolygon(lat, lng, outline) && !holes.some((h) => inPolygon(lat, lng, h)));

/** Is the site where the data are? */
export const covered = (data, points) => points.length > 0 && points.every((p) => p.lat > data.grid.south && p.lat < 56 && p.lng > data.grid.west && p.lng < data.grid.west + data.grid.cols * data.grid.dlng);

// ---- grid --------------------------------------------------------------------------------------------------------------------------

/** Cells over the points with a margin: { rows, cols, cell (km), at(i) -> [lat, lng], index(lat, lng), cost }. */
export function makeGrid(points, margin, finest, most) {
    const lats = points.map((p) => p.lat);
    const lngs = points.map((p) => p.lng);
    const mid = (Math.min(...lats) + Math.max(...lats)) / 2;
    const kx = kmLng(mid);
    const north = Math.max(...lats) + margin / KM_LAT;
    const west = Math.min(...lngs) - margin / kx;
    const high = (north - Math.min(...lats)) * KM_LAT + margin;
    const wide = (Math.max(...lngs) - west) * kx + margin;
    const cell = Math.max(finest, Math.sqrt(high * wide / most));
    const [rows, cols] = [Math.ceil(high / cell), Math.ceil(wide / cell)];
    const [dlat, dlng] = [cell / KM_LAT, cell / kx];
    return {
        rows, cols, cell, cost: new Float32Array(rows * cols),
        at: (i) => [north - (Math.floor(i / cols) + 0.5) * dlat, west + (i % cols + 0.5) * dlng],
        index: (lat, lng) => {
            const r = Math.min(rows - 1, Math.max(0, Math.floor((north - lat) / dlat)));
            return r * cols + Math.min(cols - 1, Math.max(0, Math.floor((lng - west) / dlng)));
        },
        /** Calls paint(i) for the cells with their middle inside the polygons. */
        fill(polygons, paint) {
            polygons.forEach((rings) => {
                const all = rings[0].map((p) => p[0]);
                const r0 = Math.max(0, Math.floor((north - Math.max(...all)) / dlat));
                const r1 = Math.min(rows - 1, Math.floor((north - Math.min(...all)) / dlat));
                for (let r = r0; r <= r1; r++) {
                    const lat = north - (r + 0.5) * dlat;
                    const cuts = [];
                    rings.forEach((ring) => {
                        for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
                            const [a, b] = ring[i];
                            const [c, d] = ring[j];
                            if ((a > lat) !== (c > lat)) cuts.push((d - b) * (lat - a) / (c - a) + b);
                        }
                    });
                    cuts.sort((x, y) => x - y);
                    for (let k = 0; k + 1 < cuts.length; k += 2) {
                        const c0 = Math.max(0, Math.ceil((cuts[k] - west) / dlng - 0.5));
                        const c1 = Math.min(cols - 1, Math.floor((cuts[k + 1] - west) / dlng - 0.5));
                        for (let c = c0; c <= c1; c++) paint(r * cols + c);
                    }
                }
            });
        }
    };
}

export function landGrid(data, points, zones, margin = 8, overhead = false) {
    const [table, natura] = overhead ? [OVERHEAD_COST, 3] : [LAND_COST, NATURA_FACTOR];
    const g = makeGrid(points, margin, 0.15, 260000);
    for (let i = 0; i < g.cost.length; i++) {
        const [lat, lng] = g.at(i);
        const v = groundAt(data, lat, lng);
        g.cost[i] = v === null || (v & 7) === SEA ? Infinity : table[v & 7] * (v & NATURA ? natura : 1) * (v & LINE ? LINE_FACTOR : 1);
    }
    g.fill(zones.map((z) => [z]), (i) => { g.cost[i] = Infinity; });
    return g;
}

// ---- existing corridors ------------------------------------------------------------------------------------------------------------

/** "Bałtyk II and III" -> ["Bałtyk II", "Bałtyk III"]; B-Wind and C-Wind are one project, BC-Wind. */
function projectsOf(name) {
    const m = /^(.+) (\S+) and (\S+)$/.exec(name);
    return m ? [`${m[1]} ${m[2]}`, `${m[1]} ${m[3]}`] : [name === 'B-Wind' ? 'BC-Wind' : name];
}

/**
 * The existing corridors an export cable can follow: every project with a cable permit (all its pieces, those it shares with another
 * project included), nearest to `from` first. Returns [{ key, name, permit, pieces, landfalls, km }].
 */
export function corridorChoices(data, from = null) {
    const names = [...new Set(data.corridors.filter((c) => c.kind).flatMap((c) => projectsOf(c.name)))];
    const all = names.map((name) => {
        const pieces = data.corridors.filter((c) => c.kind && projectsOf(c.name).includes(name));
        return {
            key: name, name, permit: true, pieces, landfalls: data.landfalls.filter((l) => l.name.split(/, (?!HVDC)/).some((n) => projectsOf(n).includes(name))),
            km: from ? Math.min(...pieces.flatMap((c) => c.polygons.flatMap(([outline]) => outline.map((p) => distanceKm(from.lat, from.lng, p[0], p[1]))))) : 0
        };
    });
    return from ? all.sort((a, b) => a.km - b.km) : all.sort((a, b) => a.name.localeCompare(b.name, 'pl'));
}

/** One area for cables of the sea plan as a choice. */
export const planChoice = (data, c) => ({ key: `#${c.id}`, name: c.name, permit: false, pieces: [c], landfalls: data.landfalls.filter((l) => l.name.split(', ').includes(c.name)), km: 0 });

/** The choices at a point of the map: a click often hits several corridors that lie on top of each other. */
export function corridorsAt(data, lat, lng, choices) {
    const here = data.corridors.filter((c) => inShape(lat, lng, c.polygons));
    return [...choices.filter((g) => g.pieces.some((c) => here.includes(c))), ...here.filter((c) => !c.kind).map((c) => planChoice(data, c))];
}

export const choiceOf = (data, key, choices) => (key?.startsWith('#') ? planChoice(data, data.corridors[Number(key.slice(1))]) : choices.find((g) => g.key === key)) || null;

const ringsOf = (group) => group.pieces.flatMap((c) => c.polygons.map(([outline]) => outline));

const TURBINE_KM = 0.3;

function seaGrid(data, points, zones, own, drawn, chosen, turbines = []) {
    const g = makeGrid(points, 15, 0.18, 260000);
    g.cost.fill(chosen ? SEA_COST.beside : SEA_COST.outside);
    const set = (v) => (i) => { g.cost[i] = v; };
    data.zones.forEach((z) => g.fill(z.polygons, set(SEA_COST.closed)));
    data.farms.forEach((f) => g.fill(f.polygons, set(own(f) ? SEA_COST.ownFarm : SEA_COST.otherFarm)));
    data.corridors.forEach((c) => g.fill(c.polygons, set(chosen ? SEA_COST.beside : SEA_COST.corridor * (drawn.length ? 1.6 : 1))));
    data.wrecks.forEach(([lat, lng]) => {
        const i = g.index(lat, lng);
        const [a, b] = g.at(i);
        if (Math.abs(a - lat) * KM_LAT < g.cell && Math.abs(b - lng) * 60 < g.cell) g.cost[i] = Math.max(g.cost[i], SEA_COST.wreck);
    });
    g.fill(drawn.map((c) => [c]), set(SEA_COST.corridor));
    turbines.forEach((t) => {           // the export cables pass between the turbines, not over them
        const [i, n] = [g.index(t.lat, t.lng), Math.ceil(TURBINE_KM / g.cell)];
        const [r, c] = [Math.floor(i / g.cols), i % g.cols];
        for (let y = Math.max(0, r - n); y <= Math.min(g.rows - 1, r + n); y++) {
            for (let x = Math.max(0, c - n); x <= Math.min(g.cols - 1, c + n); x++) {
                const [lat, lng] = g.at(y * g.cols + x);
                if (distanceKm(lat, lng, t.lat, t.lng) < TURBINE_KM) g.cost[y * g.cols + x] = Math.max(g.cost[y * g.cols + x], SEA_COST.turbine);
            }
        }
    });
    for (let i = 0; i < g.cost.length; i++) {
        const [lat, lng] = g.at(i);
        const v = groundAt(data, lat, lng);
        if (v === null || (v & 7) !== SEA) g.cost[i] = Infinity;
    }
    g.fill(zones.map((z) => [z]), (i) => { g.cost[i] = Infinity; });
    return g;
}

/** Nearest cell a cable may use, within `reach` km. */
export function snap(g, lat, lng, reach = 2.5) {
    const start = g.index(lat, lng);
    if (Number.isFinite(g.cost[start])) return start;
    const [r0, c0] = [Math.floor(start / g.cols), start % g.cols];
    let best = -1;
    let least = Infinity;
    const n = Math.ceil(reach / g.cell);
    for (let r = Math.max(0, r0 - n); r <= Math.min(g.rows - 1, r0 + n); r++) {
        for (let c = Math.max(0, c0 - n); c <= Math.min(g.cols - 1, c0 + n); c++) {
            const d = (r - r0) ** 2 + (c - c0) ** 2;
            if (d < least && d <= n * n && Number.isFinite(g.cost[r * g.cols + c])) { least = d; best = r * g.cols + c; }
        }
    }
    return best;
}

const MOVES = [[0, 1], [1, 0], [0, -1], [-1, 0], [1, 1], [1, -1], [-1, 1], [-1, -1], [1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]].map(([r, c]) => [r, c, Math.hypot(r, c)]);

/**
 * Least cost (km of the best ground) from one cell to every cell, or until `to` is reached: { cost, before }.
 * With g.plot (number of the plot of every cell) and g.entry (cost of entering a plot, by its number) routes over few plots are cheaper.
 */
export function spread(g, from, to = -1) {
    const { rows, cols, cell, plot, entry } = g;
    const best = new Float64Array(rows * cols).fill(Infinity);
    const before = new Int32Array(rows * cols).fill(-1);
    if (from < 0) return { cost: best, before };
    const heap = [from];
    const keys = [0];
    best[from] = 0;
    const push = (k, v) => {
        let i = heap.length;
        heap.push(v);
        keys.push(k);
        while (i) {
            const p = (i - 1) >> 1;
            if (keys[p] <= k) break;
            heap[i] = heap[p];
            keys[i] = keys[p];
            i = p;
        }
        heap[i] = v;
        keys[i] = k;
    };
    while (heap.length) {
        const [u, d] = [heap[0], keys[0]];
        const [v, k] = [heap.pop(), keys.pop()];
        if (heap.length) {
            let i = 0;
            for (;;) {
                let c = 2 * i + 1;
                if (c >= heap.length) break;
                if (c + 1 < heap.length && keys[c + 1] < keys[c]) c++;
                if (keys[c] >= k) break;
                heap[i] = heap[c];
                keys[i] = keys[c];
                i = c;
            }
            heap[i] = v;
            keys[i] = k;
        }
        if (u === to) break;
        if (d > best[u]) continue;
        const [r, c] = [Math.floor(u / cols), u % cols];
        for (const [dr, dc, len] of MOVES) {
            const [r2, c2] = [r + dr, c + dc];
            if (r2 < 0 || c2 < 0 || r2 >= rows || c2 >= cols) continue;
            const w = r2 * cols + c2;
            let step = (g.cost[u] + g.cost[w]) / 2;
            if (len > 2) step = (g.cost[u] + g.cost[w] + g.cost[(r + Math.trunc(dr / 2)) * cols + c + Math.trunc(dc / 2)] + g.cost[(r + Math.sign(dr)) * cols + c + Math.sign(dc)]) / 4;
            else if (dr && dc) step = Math.max(step, Math.min(g.cost[r * cols + c2], g.cost[r2 * cols + c]));
            const next = d + step * len * cell + (plot && plot[u] !== plot[w] ? entry[plot[w]] : 0);
            if (next < best[w]) {
                best[w] = next;
                before[w] = u;
                push(next, w);
            }
        }
    }
    return { cost: best, before };
}

export const wayBack = (field, to) => {
    const out = [];
    for (let i = to; i >= 0; i = field.before[i]) out.push(i);
    return out;
};

/** Straightens the steps of the grid where that costs nothing, or no more than `slack`. cells -> [[lat, lng], …] */
export function straighten(g, cells, slack = 1.015) {
    const pts = cells.map((i) => g.at(i));
    const xy = cells.map((i) => [i % g.cols, Math.floor(i / g.cols)]);
    const along = (i, j) => {
        const n = Math.max(1, Math.ceil(2 * Math.hypot(xy[j][0] - xy[i][0], xy[j][1] - xy[i][1])));
        let sum = 0;
        let entries = 0;
        let last = g.plot ? g.plot[cells[i]] : 0;
        for (let k = 0; k <= n; k++) {
            const x = Math.round(xy[i][0] + (xy[j][0] - xy[i][0]) * k / n);
            const y = Math.round(xy[i][1] + (xy[j][1] - xy[i][1]) * k / n);
            const at = y * g.cols + x;
            sum += g.cost[at] * (k && k < n ? 1 : 0.5);
            if (g.plot && g.plot[at] !== last) { last = g.plot[at]; entries += g.entry[last] / g.cell; }
        }
        return entries + sum / n * Math.hypot(xy[j][0] - xy[i][0], xy[j][1] - xy[i][1]);
    };
    const total = [0];
    for (let i = 1; i < cells.length; i++) total.push(total[i - 1] + along(i - 1, i));
    const out = [pts[0]];
    for (let i = 0; i < cells.length - 1;) {
        let j = i + 1;
        for (let k = Math.min(cells.length - 1, i + 400); k > i + 1; k--) if (along(i, k) <= (total[k] - total[i]) * slack + 0.05) { j = k; break; }
        out.push(pts[j]);
        i = j;
    }
    return out;
}

export const lengthKm = (coords) => coords.slice(1).reduce((s, p, i) => s + distanceKm(coords[i][0], coords[i][1], p[0], p[1]), 0);

function crossings(coords, lines) {
    const side = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    let n = 0;
    for (let i = 1; i < coords.length; i++) {
        lines.forEach((l) => {
            for (let k = 1; k < l.coords.length; k++) {
                const [a, b, c, d] = [coords[i - 1], coords[i], l.coords[k - 1], l.coords[k]];
                if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) n++;
            }
        });
    }
    return n;
}

/** What a route runs through, in km: { km, corridor, farm, forest, built, water, natura, strict, wrecks, lines }. */
export function describe(data, coords, use, own = () => false) {
    const out = { km: lengthKm(coords), corridor: 0, farm: 0, forest: 0, built: 0, water: 0, natura: 0, strict: 0, wrecks: 0, lines: crossings(coords, data.lines) };
    const near = new Set();
    for (let i = 1; i < coords.length; i++) {
        const [a, b] = [coords[i - 1], coords[i]];
        const len = lengthKm([a, b]);
        const n = Math.max(1, Math.ceil(len / 0.075));
        for (let k = 0; k < n; k++) {
            const [lat, lng] = [0, 1].map((x) => a[x] + (b[x] - a[x]) * (k + 0.5) / n);
            const part = len / n;
            if (use === 'sea') {
                if (data.corridors.some((c) => inShape(lat, lng, c.polygons))) out.corridor += part;
                else if (data.farms.some((f) => !own(f) && inShape(lat, lng, f.polygons))) out.farm += part;
                data.wrecks.forEach((w, j) => { if (Math.abs(w[0] - lat) < 0.002 && distanceKm(lat, lng, w[0], w[1]) < 0.15) near.add(j); });
            } else {
                const v = groundAt(data, lat, lng) ?? 0;
                const key = { [FOREST]: 'forest', [BUILT]: 'built', [WATER]: 'water', [STRICT]: 'strict' }[v & 7];
                if (key) out[key] += part;
                if (v & NATURA) out.natura += part;
            }
        }
    }
    out.wrecks = near.size;
    return out;
}

/** km of a route for which test(lat, lng) holds. */
function lengthInside(coords, test) {
    let km = 0;
    for (let i = 1; i < coords.length; i++) {
        const [a, b] = [coords[i - 1], coords[i]];
        const len = lengthKm([a, b]);
        const n = Math.max(1, Math.ceil(len / 0.075));
        for (let k = 0; k < n; k++) if (test(...[0, 1].map((x) => a[x] + (b[x] - a[x]) * (k + 0.5) / n))) km += len / n;
    }
    return km;
}

export const exact = (from, coords, to) => {
    const inner = coords.slice(1, -1);
    return [[from.lat, from.lng], ...inner, [to.lat, to.lng]].map((p) => p.map((v) => Number(v.toFixed(6))));
};

// ---- places ------------------------------------------------------------------------------------------------------------------------

/**
 * Places for the onshore substation: 750 m of open ground without houses near it, outside protected areas, 0.4 to 6 km from the
 * grid substation; those with the cheapest cables first. Returns up to n of { lat, lng, km }.
 */
function substationPlaces(data, g, fromSea, fromGrid, grid, n = 3) {
    const { rows, cols } = g;
    const good = new Uint8Array(rows * cols);
    const homes = new Uint8Array(rows * cols);
    for (let i = 0; i < good.length; i++) {
        const v = groundAt(data, ...g.at(i));
        good[i] = v === OPEN && Number.isFinite(g.cost[i]) ? 1 : 0;
        homes[i] = v !== null && (v & 7) === BUILT ? 1 : 0;
    }
    const count = (a, r, c, k) => {
        let s = 0;
        for (let y = r - k; y <= r + k; y++) for (let x = c - k; x <= c + k; x++) s += y >= 0 && x >= 0 && y < rows && x < cols ? a[y * cols + x] : 0;
        return s;
    };
    const half = Math.max(1, Math.round(0.3 / g.cell));
    const all = (2 * half + 1) ** 2;
    const found = [];
    for (const [least, clear] of [[1, 2], [1, 1], [0.8, 1], [0.6, 0]]) {
        for (let i = 0; i < good.length; i++) {
            const [lat, lng] = g.at(i);
            const d = distanceKm(lat, lng, grid.lat, grid.lng);
            if (!good[i] || d < 0.4 || d > 6) continue;
            const [r, c] = [Math.floor(i / cols), i % cols];
            if (count(good, r, c, half) < least * all || (clear && count(homes, r, c, half + clear))) continue;
            const cost = fromSea.cost[i] + 1.3 * fromGrid.cost[i];
            if (Number.isFinite(cost)) found.push({ lat, lng, km: d, cost });
        }
        if (found.length) break;
    }
    found.sort((a, b) => a.cost - b.cost);
    const out = [];
    for (const p of found) {
        if (out.length === n) break;
        if (out.every((q) => distanceKm(p.lat, p.lng, q.lat, q.lng) > 1)) out.push(p);
    }
    return out.map(({ cost, ...p }) => ({ ...p, lat: Number(p.lat.toFixed(6)), lng: Number(p.lng.toFixed(6)) }));
}

// ---- proposal ----------------------------------------------------------------------------------------------------------------------

/**
 * Proposes what is missing on the site and the cable routes.
 * site: { stations: [{ id, name, lat, lng }], landfall, onshore, grid (each { lat, lng } or null), zones: [ring], drawn: [ring of a corridor for the submarine cable],
 *         gridKv: only substations with this voltage, corridor: one of corridorChoices() the submarine cables have to follow,
 *         part: 'sea' = only the submarine cables and the landfall, while there is nothing on land }
 * Returns { landfall, onshore, grid, places: { landfall, onshore, grid } (the alternatives), routes: [{ use, station, coords, facts }], notes }.
 */
export function proposeRoutes(data, site) {
    const { stations, zones = [], corridor = null } = site;
    const chosen = corridor ? ringsOf(corridor) : null;
    const drawn = [...(site.drawn || []), ...(chosen || [])];
    const seaOnly = site.part === 'sea' && !site.onshore && !site.grid;
    if (!stations.length) throw new Error('Place the offshore substation first.');
    const given = [site.landfall, site.onshore, site.grid].filter(Boolean);
    if (!covered(data, [...stations, ...given])) throw new Error('The public route data cover the Polish coast only. Draw the cable routes here, or use a corridor from your own files.');
    const notes = [];
    const own = (f) => stations.some((s) => inShape(s.lat, s.lng, f.polygons));
    const mean = { lat: stations.reduce((s, p) => s + p.lat, 0) / stations.length, lng: stations.reduce((s, p) => s + p.lng, 0) / stations.length };

    // ---- landfall and grid substation: the cheapest way through one of the known landfalls
    const ends = seaOnly ? [] : site.onshore ? [site.onshore] : site.grid ? [site.grid] : data.substations.filter((s) => !s.private && (!site.gridKv || s.kv.includes(site.gridKv)))
        .sort((a, b) => distanceKm(a.lat, a.lng, mean.lat, mean.lng) - distanceKm(b.lat, b.lng, mean.lat, mean.lng)).slice(0, 6);
    if (!ends.length && !seaOnly) throw new Error(`No substation of ${site.gridKv} kV near the Polish coast is in the data. Place the grid connection point on the map.`);
    const reach = Math.min(...stations.map((s) => Math.min(...data.landfalls.map((l) => distanceKm(s.lat, s.lng, l.lat, l.lng)))));
    const landfalls = site.landfall ? [site.landfall] : corridor?.landfalls.length ? corridor.landfalls
        : data.landfalls.filter((l) => distanceKm(l.lat, l.lng, mean.lat, mean.lng) < 2.2 * reach + 40);
    const sea = seaGrid(data, [...stations, ...landfalls, ...(chosen || []).flat().map(([lat, lng]) => ({ lat, lng }))], zones, own, drawn, !!chosen, site.turbines);
    const land = seaOnly ? null : landGrid(data, [...landfalls, ...ends], zones);
    const seaFields = stations.map((s) => spread(sea, snap(sea, s.lat, s.lng)));
    const seaCell = landfalls.map((l) => snap(sea, l.lat, l.lng));
    const landCell = landfalls.map((l) => (land ? snap(land, l.lat, l.lng) : 0));
    const pairs = [];
    const atSea = (i) => Math.max(...seaFields.map((f) => f.cost[seaCell[i]]));
    if (seaOnly) landfalls.forEach((l, i) => { if (seaCell[i] >= 0 && Number.isFinite(atSea(i))) pairs.push({ end: null, l, i, cost: atSea(i) }); });
    ends.forEach((end) => {
        const field = spread(land, snap(land, end.lat, end.lng));
        landfalls.forEach((l, i) => {
            if (seaCell[i] < 0 || landCell[i] < 0) return;
            const cost = atSea(i) + field.cost[landCell[i]];
            if (Number.isFinite(cost)) pairs.push({ end, l, i, cost });
        });
    });
    if (!pairs.length) throw new Error('No way was found: check that the landfall is at the coast and that no exclusion zone closes the way.');
    pairs.sort((a, b) => a.cost - b.cost);
    const { end, l: landfall, i: at } = pairs[0];
    const grid = site.grid || (site.onshore ? null : end);
    const unique = (list) => list.filter((x, i) => list.indexOf(x) === i);
    const places = { landfall: site.landfall ? [] : unique(pairs.filter((p) => p.end === end).map((p) => p.l)).slice(0, 3), grid: seaOnly || site.grid || site.onshore ? [] : unique(pairs.map((p) => p.end)).slice(0, 3), onshore: [] };

    // ---- routes at sea; through the chosen corridor, also where another way would be a little cheaper
    const seaRoutes = () => {
        let back = null;
        const inside = chosen && ((lat, lng) => chosen.some((ring) => inPolygon(lat, lng, ring)));
        return stations.map((s, k) => {
            let cells = wayBack(seaFields[k], seaCell[at]).reverse();
            if (inside && !cells.some((c) => inside(...sea.at(c)))) {
                back ||= spread(sea, seaCell[at]);
                let via = -1;
                for (let i = 0, least = Infinity; i < sea.cost.length; i++) {
                    const cost = seaFields[k].cost[i] + back.cost[i];
                    if (cost < least && inside(...sea.at(i))) { least = cost; via = i; }
                }
                if (via >= 0) cells = [...wayBack(seaFields[k], via).reverse(), ...wayBack(back, via).slice(1)];
            }
            const coords = exact(s, straighten(sea, cells), landfall);
            const facts = describe(data, coords, 'sea', own);
            if (inside) facts.chosen = lengthInside(coords, inside);
            return { use: 'sea', station: s.id, name: `Submarine cable route ${s.name || ''}`.trim(), coords, facts };
        });
    };
    if (seaOnly) return { landfall, onshore: null, grid: null, places, routes: seaRoutes(), notes, corridor };

    // ---- onshore substation
    const fromSea = spread(land, landCell[at]);
    let { onshore } = site;
    let fromGrid = null;
    if (grid) fromGrid = spread(land, snap(land, grid.lat, grid.lng));
    if (!onshore) {
        places.onshore = substationPlaces(data, land, fromSea, fromGrid, grid);
        [onshore] = places.onshore;
        if (!onshore) throw new Error('No open ground for the onshore substation was found within 6 km of the grid connection. Place it on the map.');
    }

    // ---- routes
    const routes = seaRoutes();
    const onLand = (use, name, field, to, a, b) => {
        const cell = snap(land, to.lat, to.lng);
        if (cell < 0 || !Number.isFinite(field.cost[cell])) { notes.push(`${name}: no way was found on land.`); return; }
        const coords = exact(a, straighten(land, wayBack(field, cell).reverse()), b);
        routes.push({ use, name, coords, facts: describe(data, coords, 'land') });
    };
    onLand('land', 'Land cable route', fromSea, onshore, landfall, onshore);
    if (grid && distanceKm(onshore.lat, onshore.lng, grid.lat, grid.lng) > 0.1) onLand('grid', 'Grid connection route', fromGrid, onshore, grid, onshore);
    const last = routes[routes.length - 1];
    if (last.use === 'grid') last.coords.reverse();
    return { landfall, onshore, grid, places, routes, notes, corridor };
}
