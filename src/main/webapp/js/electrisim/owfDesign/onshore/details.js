/**
 * Onshore substation of the Offshore Wind Farm Design: what stands inside the blocks of a layout (compose.js). Devices of every bay, conductors, cables in the ground,
 * parts of the compounds, roads, fire walls, lightning masts, fence and gate. Axes of the layout, metres; heights above the ground.
 * No DOM access; scripts/owf-onshore-station.test.js.
 */
import { BAYS, KIOSK, RING, ROAD_UNDER, TRENCH, along, fireDistance, mastHeight, openAir } from './sizes.js?v=e2182ef40d';
import { extent, ringOf, takenGround, yardZones } from './compose.js?v=55e7b014cd';

const RAD = Math.PI / 180;
/** From a block's own axes (its entry looks up at turn 0) to those of the layout. */
export function outOf(b, x, y) {
    const [c, s] = [Math.round(Math.cos(b.turn * RAD)), Math.round(Math.sin(b.turn * RAD))];
    return [b.u + c * x - s * y, b.v + s * x + c * y];
}

/** Parts of a transformer or reactor around its middle: tanks with their bushings, coolers. oil: with an oil pit. */
function machine(s, kind) {
    const units = s.units || 1;
    const pit = s.pit || { w: s.w, h: s.h };
    return Array.from({ length: units }, (_, k) => {
        const x = (k - (units - 1) / 2) * (pit.w + 1.2);
        const shift = units > 1 ? -(s.cooler + 1.4) / 2 : 0;
        const cooler = (side) => ({ kind: 'cooler', x: x + shift + side * (s.len / 2 + 1.2 + s.cooler / 2), y: 0, w: s.cooler, h: s.wid + 1.4, z: s.high * 0.96 });
        return [{ kind: 'pit', x, y: 0, w: pit.w, h: pit.h, z: 0.3 }, { kind: 'tank', of: kind, x: x + shift, y: 0, w: s.len, h: s.wid, z: s.high, single: units > 1 }, cooler(1), ...(units > 1 ? [] : [cooler(-1)])];
    }).flat();
}

/** Places of the bushings: hv towards the entry, lv on the other side; x, y in the axes of the block. */
export function bushings(b, side) {
    const s = b.kind === 'statcom' ? b.size.trafo : b.size;
    const at = b.kind === 'statcom' ? [b.shift || 0, b.h / 2 - 2 - s.h / 2] : [0, 0];
    const units = s.units || 1;
    const own = side === 'hv' ? s.wid / 2 - 0.55 : -s.wid / 2 + 0.55;
    if (units > 1) return [0, 1, 2].map((k) => [at[0] + (k - 1) * (s.pit.w + 1.2) - (s.cooler + 1.4) / 2, at[1] + own]);
    const step = Math.min(3.3, s.len / 3.1);
    return [-1, 0, 1].map((k) => [at[0] + k * step, at[1] + own]);
}

/** What a block consists of: [{ kind, x, y, w, h, z }] in its own axes. */
export function partsOf(b) {
    const s = b.size;
    const top = b.h / 2;
    if (b.kind === 'trafo' || b.kind === 'reactor' || b.kind === 'filterReactor') return machine(s, b.kind === 'trafo' ? 'trafo' : 'reactor');
    if (b.kind === 'hall') return [{ kind: 'building', of: 'hall', x: 0, y: 0, w: b.w, h: b.h, z: s.z }];
    if (b.kind === 'converter') {
        return [{ kind: 'building', of: 'converter', x: 0, y: top - s.wide / 2, w: s.long, h: s.wide, z: s.z }, { kind: 'fans', x: 0, y: -top + s.coolers / 2, w: s.long * 0.7, h: s.coolers, z: 3 }];
    }
    if (b.kind === 'statcom') {
        const t = top - 2 - s.trafo.h / 2;
        const c = t - s.trafo.h / 2 - 3 - s.coils / 2;
        const h = c - s.coils / 2 - s.building.h / 2;
        const r = Math.min(1.9, s.coils / 2 - 1.6, s.building.w / 9);
        return [...machine(s.trafo, 'trafo').map((p) => ({ ...p, x: p.x + (b.shift || 0), y: p.y + t })), { kind: 'cage', x: 0, y: c, w: s.building.w, h: s.coils, z: 2.4 },
            ...[-1, 0, 1].map((k) => ({ kind: 'coil', x: k * s.building.w / 3.3, y: c, w: 2 * r, h: 2 * r, z: 6.2 })), { kind: 'building', of: 'statcom', x: 0, y: h, w: s.building.w, h: s.building.h, z: s.building.z },
            { kind: 'fans', x: 0, y: h - s.building.h / 2 - 2 - s.coolers / 2, w: s.building.w * 0.9, h: s.coolers, z: 2.6 }];
    }
    if (b.kind === 'filter') {
        const k = openAir(b.kv).scale;
        return [{ kind: 'cage', x: 0, y: 0, w: b.w - 1, h: b.h - 1, z: 2.4 }, ...Array.from({ length: s.n }, (_, p) => {
            const y = top - 2.5 - p * s.depth;
            return [-1, 0, 1].flatMap((i) => [{ kind: 'capacitor', x: i * s.phase, y: y - s.depth * 0.24, w: Math.max(2, 3.6 * k), h: s.depth * 0.36, z: 2.5 + 7 * k },
                { kind: 'coil', x: i * s.phase, y: y - s.depth * 0.6, w: Math.max(1.4, 2.6 * k), h: Math.max(1.4, 2.6 * k), z: 2.5 + 4.5 * k }, { kind: 'resistor', x: i * s.phase, y: y - s.depth * 0.85, w: Math.max(1.4, 2.2 * k), h: Math.max(1.2, 1.8 * k), z: 2.5 + 3 * k }]);
        }).flat()];
    }
    const { control: c, store, diesel, aux, parking } = s;         // the service buildings
    const y = top - 1 - c.h - 3;
    const right = b.w / 2 - 2;
    return [{ kind: 'building', of: 'control', x: 0, y: top - 1 - c.h / 2, w: c.w, h: c.h, z: c.z }, { kind: 'building', of: 'store', x: -b.w / 2 + 2 + store.w / 2, y: y - store.h / 2, w: store.w, h: store.h, z: store.z },
        { kind: 'building', of: 'diesel', x: right - diesel.w / 2, y: y - diesel.h / 2, w: diesel.w, h: diesel.h, z: diesel.z }, { kind: 'building', of: 'aux', x: right - aux.w / 2, y: y - diesel.h - 1 - aux.h / 2, w: aux.w, h: aux.h, z: aux.z },
        { kind: 'parking', x: 0, y: -top + 1 + parking.h / 2, w: parking.w, h: parking.h, z: 0 }];
}

/** Heights of the terminals of the devices. */
export const heights = (a) => ({ low: a.low, road: a.overRoad, head: 2.55 + 1.3 * a.ins, breaker: 2.95 + 1.05 * a.ins, blade: a.low + 0.35, cable: 1.4 + 1.4 * Math.min(1, a.scale) + 1.45 * a.ins, high: a.bus });

/** A rope between two points, with sag. */
function rope(p, q, sag = 0.045, n = 6) {
    const l = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
    return Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [0, 1, 2].map((k) => p[k] + (q[k] - p[k]) * t - (k === 2 ? 4 * sag * l * t * (1 - t) : 0)); });
}

/** Devices and conductors of an open-air bay. link: { kind: 'air' or 'cable', long } to the unit it feeds. Returns the last terminal of every phase. */
function openBay(y, b, link, out) {
    const { a } = y;
    const s = b.side;
    const base = s < 0 ? y.v : y.v + y.span;
    const V = (x) => base + s * along(x, a.scale);
    const z = heights(a);
    const groups = y.double ? [y.v, y.v + 3.1 * a.phase] : [y.v];
    const k = a.scale;
    const dev = (kind, u, v, more = {}) => out.devices.push({ kind, u, v, dir: s, a, kv: y.kv, owner: b.id, ...more });
    const wire = (kind, pts) => out.wires.push({ kind, pts, kv: y.kv, owner: b.id });
    const phases = [-1, 0, 1].map((i) => i * a.phase);
    const down = (u, i, from) => {              // from the busbars over the service road
        from.forEach((v) => dev('pantograph', u, v + i * a.phase));
        const far = s < 0 ? Math.max(...from) + i * a.phase + 0.7 : Math.min(...from) + i * a.phase - 0.7;
        if (y.double && from.length > 1) dev('post', u, y.v + 2.55 * a.phase, { z: z.low });
        wire('tube', [[u, far, z.low], [u, V(8.2), z.low], [u, V(10), z.road], [u, V(17.5) + s * 0.9, z.road]]);
        dev('post', u, V(10), { z: z.road });
        dev('post', u, V(17.5), { z: z.road });
        const half = 0.5 + 2 * k;
        dev('breaker', u, V(24), { z: z.breaker, half });
        wire('rope', rope([u, V(17.5) + s * 0.9, z.road], [u, V(24) - s * half, z.breaker]));
        dev('ct', u, V(30.5), { z: z.head });
        wire('rope', rope([u, V(24) + s * half, z.breaker], [u, V(30.5), z.head]));
        return [u, V(30.5), z.head];
    };
    if (b.kind === 'reserve') return [];
    if (b.kind === 'coupler') {                 // out on one bay, back on the next; the cross connections run higher
        const [one, two] = [b.u - b.w / 4, b.u + b.w / 4];
        phases.forEach((p, i) => {
            const end = down(one + p, i, [groups[0]]);
            const v = V(34.5 + 4.2 * i);
            const u2 = two + p;
            const second = groups[1] ?? groups[0];
            dev('high', one + p, v, { z: z.high });
            dev('high', u2, v, { z: z.high });
            wire('rope', rope(end, [one + p, v, z.high], 0));
            wire('tube', [[one + p, v, z.high], [u2, v, z.high]]);
            wire('rope', rope([u2, v, z.high], [u2, V(24), z.road], 0));
            wire('tube', [[u2, V(24), z.road], [u2, V(10), z.road], [u2, V(8.2), z.low], [u2, (s < 0 ? second + i * a.phase + 0.7 : second + i * a.phase - 0.7), z.low]]);
            [24, 17.5, 10].forEach((x) => dev('post', u2, V(x), { z: z.road }));
            dev('pantograph', u2, second + i * a.phase);
        });
        return [];
    }
    const overhead = (b.kind === 'grid' && out.gridLine === 'overhead') || (b.kind === 'cable' && out.landLine === 'overhead');
    const line = b.kind === 'grid' || b.kind === 'cable';
    const list = (line ? (overhead ? BAYS.line : BAYS.cable) : BAYS.unit).slice(4, -1);
    const ends = phases.map((p, i) => {
        const u = b.u + p;
        let at = down(u, i, groups);
        list.forEach(([name, x]) => {
            const v = V(x);
            if (name === 'high') {
                if (link?.kind === 'cable') {
                    dev('cableEnd', u, v, { z: z.cable });
                    wire('rope', rope(at, [u, v, z.cable], 0.02));
                    at = [u, v, 0];
                } else if (link?.long) {
                    dev('high', u, v, { z: z.high });
                    wire('rope', rope(at, [u, v, z.high], 0));
                    at = [u, v, z.high];
                }
            } else if (name === 'disconnector') {
                const half = 1.9 * k + 0.1;
                dev(name, u, v, { z: z.blade, half });
                wire('rope', rope(at, [u, v - s * half, z.blade]));
                at = [u, v + s * half, z.blade];
            } else if (name === 'gantry') {
                const far = v + s * (RING.gap + 26 + 12 * k);           // the first tower of the line, outside the fence
                if (!i) {
                    dev('gantry', b.u, v, { z: a.top, w: b.w - 1.4 });
                    dev('tower', b.u, far, { z: a.top + 5 });
                }
                wire('rope', rope(at, [u, v - s * (0.45 + 0.9 * a.ins), a.top - 0.1 - 0.7 * a.ins], 0));
                wire('line', rope([u, v, a.top], [u, far, a.top + 5], 0.02));
                at = [u, v, a.top];
            } else {
                const zz = name === 'cableEnd' ? z.cable : z.head;
                dev(name, u, v, { z: zz });
                wire('rope', rope(at, [u, v, zz], name === 'cableEnd' ? 0.02 : 0.045));
                at = name === 'cableEnd' ? [u, v, 0] : [u, v, zz];
            }
        });
        return at;
    });
    if (!overhead && line) out.cables.push({ id: b.id, kind: b.kind, no: b.no, from: [b.u, V(54)], kv: y.kv });
    return ends;
}

/** Busbars with their supports at every border between two bays. */
function busbars(y, out) {
    const { a } = y;
    const groups = y.double ? [y.v, y.v + 3.1 * a.phase] : [y.v];
    const borders = [...new Set([y.left, y.right, ...y.bays.flatMap((b) => (b.kind === 'coupler' ? [b.u - b.w / 2, b.u, b.u + b.w / 2] : [b.u - b.w / 2, b.u + b.w / 2]))].map((v) => Math.round(v * 100) / 100))].sort((p, q) => p - q).filter((v, i, all) => !i || v - all[i - 1] > 1.5);
    groups.forEach((v, g) => {
        [0, 1, 2].forEach((i) => out.wires.push({ kind: 'bus', pts: [[y.left - 0.8, v + i * a.phase, a.bus], [y.right + 0.8, v + i * a.phase, a.bus]], kv: y.kv, owner: y.id }));
        borders.forEach((u) => out.devices.push({ kind: 'busSupport', u, v: v + a.phase, a, dir: -1, kv: y.kv, owner: y.id, group: g }));
    });
    return borders;
}

/** Shortest way of a cable in the ground on a grid of 2.5 m, around the blocks, with few bends. goals: [u, v] or a side of the fence. */
function wayOf(from, goal, fence, blocked, dear) {
    const S = 2.5;
    const [x0, y0] = [0, 1].map((k) => from[k] - S * Math.ceil((from[k] - fence[k] + S) / S));         // the start lies on the grid
    const [nx, ny] = [Math.ceil((fence[2] - x0) / S) + 2, Math.ceil((fence[3] - y0) / S) + 2];
    const cell = ([u, v]) => [Math.min(nx - 1, Math.max(0, Math.round((u - x0) / S))), Math.min(ny - 1, Math.max(0, Math.round((v - y0) / S)))];
    const cost = new Float32Array(nx * ny).fill(1);
    const fill = (r, value, grow) => {
        const [a, b] = [cell([r[0] - grow, r[1] - grow]), cell([r[2] + grow, r[3] + grow])];
        for (let j = b[1]; j >= a[1]; j--) for (let i = a[0]; i <= b[0]; i++) cost[j * nx + i] = value;
    };
    dear.forEach((r) => fill(r, 6, 0));
    blocked.forEach((r) => fill(r, 80, -0.6));
    const start = cell(from);
    const ends = new Uint8Array(nx * ny);
    if (Array.isArray(goal)) { const [i, j] = cell(goal); ends[j * nx + i] = 1; } else {
        for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if ({ left: i === 0, right: i === nx - 1, bottom: j === 0, top: j === ny - 1 }[goal]) ends[j * nx + i] = 1;
    }
    const D = [[1, 0], [0, 1], [-1, 0], [0, -1]];
    const dist = new Float32Array(nx * ny * 4).fill(Infinity);
    const back = new Int32Array(nx * ny * 4).fill(-1);
    const heap = [];
    const push = (d, s) => { let i = heap.push([d, s]) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => {
        const top = heap[0];
        const last = heap.pop();
        if (heap.length) {
            heap[0] = last;
            for (let i = 0; ;) { const l = 2 * i + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (l + 1 < heap.length && heap[l + 1][0] < heap[m][0]) m = l + 1; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; }
        }
        return top;
    };
    for (let d = 0; d < 4; d++) { const s = (start[1] * nx + start[0]) * 4 + d; dist[s] = 0; push(0, s); }
    let end = -1;
    while (heap.length) {
        const [d, s] = pop();
        if (d > dist[s]) continue;
        const c = s >> 2;
        if (ends[c]) { end = s; break; }
        const [i, j, dir] = [c % nx, (c / nx) | 0, s & 3];
        for (let t = 0; t < 4; t++) {
            if (t === ((dir + 2) & 3)) continue;
            const [p, q] = [i + D[t][0], j + D[t][1]];
            if (p < 0 || q < 0 || p >= nx || q >= ny) continue;
            const n = (q * nx + p) * 4 + t;
            const e = d + cost[q * nx + p] + (t === dir ? 0 : 5);
            if (e < dist[n]) { dist[n] = e; back[n] = s; push(e, n); }
        }
    }
    if (end < 0) return [from, Array.isArray(goal) ? goal : from];
    const pts = [];
    for (let s = end; s >= 0; s = back[s]) { const c = s >> 2; pts.push([x0 + (c % nx) * S, y0 + ((c / nx) | 0) * S]); }
    pts.reverse();
    const bends = pts.filter((p, i) => !i || i === pts.length - 1 || Math.sign(p[0] - pts[i - 1][0]) !== Math.sign(pts[i + 1][0] - p[0]) || Math.sign(p[1] - pts[i - 1][1]) !== Math.sign(pts[i + 1][1] - p[1]));
    if (!Array.isArray(goal)) return bends;
    // the end lies beside the grid: the last leg moves there, square to the one before it
    const [e, f] = [bends[bends.length - 1], bends[bends.length - 2]];
    if (!f) return [from, goal];
    const k = Math.abs(f[0] - e[0]) < Math.abs(f[1] - e[1]) ? 0 : 1;
    if (bends.length > 2) f[k] = goal[k];
    else if (Math.abs(f[k] - goal[k]) > 0.05) bends.splice(1, 0, k ? [e[0], f[1]] : [f[0], e[1]], k ? [e[0], goal[1]] : [goal[0], e[1]]);
    bends[bends.length - 1] = [...goal];
    return bends;
}

export const lengthOf = (pts) => pts.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0);

/** Does the air connection from a bay to a unit work? Otherwise a cable in the ground joins them. */
function linkOf(bay, yard, b, blocks) {
    const s = bay.side;
    const from = [bay.u, (s < 0 ? yard.v : yard.v + yard.span) + s * bay.depth];
    const low = b.kind === 'trafo' && yard.id !== 'M';          // the low-voltage side of a grid transformer
    const entry = outOf(b, 0, low ? -b.h / 2 : b.h / 2);
    const forward = s * (entry[1] - from[1]);
    const facing = b.turn === ((s < 0) !== low ? 0 : 180);
    b.shift = 0;
    if (b.kind === 'statcom' && facing) b.shift = -s * Math.max(-1, Math.min(1, (bay.u - b.u) / Math.max(0.01, (b.w - b.size.trafo.w) / 2 - 1))) * ((b.w - b.size.trafo.w) / 2 - 1);
    const aside = Math.abs(outOf(b, b.shift, 0)[0] - bay.u);
    const lane = [Math.min(from[0], entry[0]) - 3, Math.min(from[1], entry[1]), Math.max(from[0], entry[0]) + 3, Math.max(from[1], entry[1])];
    const free = blocks.every((x) => x === b || !(extent(x)[0] < lane[2] && lane[0] < extent(x)[2] && extent(x)[1] < lane[3] - 0.1 && lane[1] + 0.1 < extent(x)[3]));
    if (facing && forward > 0.5 && forward <= 34 && aside <= 0.35 * forward + 5 && free) return { kind: 'air', long: forward > 7 };
    if (b.kind === 'statcom') b.shift = 0;
    return { kind: 'cable' };
}

/** Everything inside a layout. exits: { grid, land } sides of the fence where the cables leave ('left', 'right', 'top', 'bottom'); access: side of the gate or null. */
export function stationDetails(layout, { exits = {}, access = null, ringRoad = true } = {}) {
    const { blocks, yards, need, road } = layout;
    const out = { devices: [], wires: [], cables: [], gridLine: need.gridLine, landLine: need.landLine };
    const taken = takenGround(layout);
    const box = taken.reduce((s, { rect: r }) => [Math.min(s[0], r[0]), Math.min(s[1], r[1]), Math.max(s[2], r[2]), Math.max(s[3], r[3])], [Infinity, Infinity, -Infinity, -Infinity]);
    const { road: ring, fence } = ringOf(box, road.way, ringRoad);
    const byId = new Map(blocks.map((b) => [b.id, b]));
    const yardOf = new Map([...yards, ...blocks.filter((b) => b.bays)].flatMap((y) => y.bays.map((b) => [b.id, [y, b]])));
    const links = new Map();
    const ground = [];                          // connections by cable inside the station
    const blockRects = blocks.map(extent);
    const covered = yards.flatMap(yardZones);   // cables keep out of the bays where they can
    const kinds = new Map();
    layout.links.forEach(([from, to, kv]) => {
        const b = byId.get(to);
        const [y, bay] = yardOf.get(from) || [];
        if (!b || !bay) return;
        links.set(from, y.type === 'gas' ? { kind: ['trafo'].includes(b.kind) ? 'duct' : 'cable' } : linkOf(bay, y, b, blocks));
        kinds.set(`${from}|${to}`, { ...links.get(from), kv });
    });

    // bays and busbars
    const ends = new Map();
    const borders = new Map();
    yards.forEach((y) => {
        borders.set(y.id, busbars(y, out));
        y.bays.forEach((b) => ends.set(b.id, openBay(y, b, links.get(b.id), out)));
    });

    // from the bays to their units
    const wire = (kind, pts, kv, owner) => out.wires.push({ kind, pts, kv, owner });
    const top = (b, side) => {
        const s = b.kind === 'statcom' ? b.size.trafo : b.size;
        const kv = side === 'hv' ? b.kv : b.kvLow || 33;
        return s.high + 0.9 + 1.12 * openAir(kv).ins;
    };
    layout.links.forEach(([from, to, kv]) => {
        const b = byId.get(to);
        if (!b) return;
        const a = openAir(kv);
        const z = heights(a);
        const [y, bay] = yardOf.get(from) || [];
        if (byId.get(from)?.kind === 'trafo') {                     // converter transformer to the building behind it
            const t = byId.get(from);
            const wall = extent(b)[3];
            bushings(t, 'lv').forEach(([x, yy]) => { const [u, v] = outOf(t, x, yy); wire('rope', rope([u, v, top(t, 'lv')], [u, Math.min(v - 1, wall), Math.min(9, b.size.z * 0.4)], 0.02), kv, from); });
            return;
        }
        if (!bay) {                             // a short busbar right below its transformer
            const own = yards.find((x) => x.id === from);
            if (!own) return;
            const spot = bushings(b, 'lv').map(([x, yy]) => outOf(b, x, yy));
            const row = b.v - b.h / 2 - 1.4;
            spot.forEach(([u, v], i) => {
                const [au, bv] = [b.u + (i - 1) * a.phase * 0.9, own.v + own.span - i * a.phase];
                out.devices.push({ kind: 'arrester', u: au, v: row, dir: -1, a, kv, owner: b.id, z: z.head });
                wire('rope', rope([u, v, top(b, 'lv')], [au, row, z.head]), kv, b.id);
                wire('tube', [[au, row, z.head], [au, bv, z.head]], kv, b.id);
                wire('rope', [[au, bv, z.head], [au, bv, a.bus]], kv, b.id);
            });
            return;
        }
        const link = links.get(from);
        const side = b.kind === 'trafo' && y.kv !== b.kv ? 'lv' : b.kind === 'trafo' && y.id !== 'M' ? 'lv' : 'hv';
        const spots = b.kind === 'filter' ? [-1, 0, 1].map((k) => [k * b.size.phase, b.h / 2 - 2.5]) : bushings(b, side);
        const zEnd = b.kind === 'filter' ? 2.5 + 7 * a.scale : top(b, side);
        const to3 = spots.map(([x, yy]) => outOf(b, x, yy)).sort((p, q) => p[0] - q[0]);
        if (link.kind === 'air') {
            const last = ends.get(from);
            const edge = b.v - bay.side * (extent(b)[3] - extent(b)[1]) / 2 - bay.side * 1.1;
            last.forEach((p, i) => {
                const [u, v] = to3[i];
                if (link.long) {
                    out.devices.push({ kind: 'high', u: p[0], v: edge, dir: bay.side, a, kv, owner: b.id, z: z.high });
                    wire('tube', [p, [p[0], edge, z.high]], kv, b.id);
                    wire('rope', rope([p[0], edge, z.high], [u, v, zEnd], 0.03), kv, b.id);
                } else wire('rope', rope(p, [u, v, zEnd], 0.03), kv, b.id);
            });
            return;
        }
        const s = bay.side;
        const start = y.type === 'gas' ? [bay.u, y.v + s * y.h / 2] : [bay.u, (s < 0 ? y.v : y.v + y.span) + s * bay.depth];
        if (link.kind === 'duct') {             // gas-insulated ducts from the hall over the road to the bushings of the transformer
            const lane = 1.8 + 2.2 * (side === 'hv' ? Math.min(2, Math.abs(bay.no - (need.circuits - 1) / 2)) : 0);
            const h = Math.max(6.5, z.road);
            to3.forEach(([u, v], i) => {
                const [x, off] = [bay.u + (i - 1) * 0.75, (i - 1) * 0.75];
                const turn = start[1] + s * lane - off * Math.sign((b.u - bay.u) || 1) * s;
                const over = b.u + (i - 1) * 1.2;
                const near = b.v - s * (b.h / 2 - 1.2);
                wire('duct', Math.abs(over - x) < 1.5 ? [[over, start[1], h], [over, near, h]] : [[x, start[1], h], [x, turn, h], [over, turn, h], [over, near, h]], kv, b.id);
                wire('rope', [[over, near, h], [u, v, zEnd]], kv, b.id);
            });
            return;
        }
        // by cable
        const entry = outOf(b, 0, b.h / 2 + 0.4);
        const inside = outOf(b, 0, b.h / 2 - 1);
        const path = wayOf(start, entry, fence, blockRects.map((r, i) => (blocks[i] === b ? [r[0] + 2, r[1] + 2, r[2] - 2, r[3] - 2] : r)), covered);
        ground.push({ id: `${from}-${to}`, kind: 'inner', pts: [...path, inside], kv, from, to });
        if (b.kind !== 'filter') {
            spots.forEach((_, i) => {
                const [cu, cv] = outOf(b, (i - 1) * Math.min(3, a.phase * 0.8) + (b.shift || 0), b.h / 2 - 1);
                out.devices.push({ kind: 'cableEnd', u: cu, v: cv, dir: 1, a, kv, owner: b.id, z: z.cable });
                const spot = outOf(b, ...spots[i]);
                wire('rope', rope([cu, cv, z.cable], [spot[0], spot[1], zEnd], 0.03), kv, b.id);
            });
        }
    });

    // cables of the export and grid circuits out of the station
    // out of a hall every circuit leaves as a cable, also to an overhead line: that begins at its first tower outside the fence
    const hallCables = blocks.filter((b) => b.bays).flatMap((y) => y.bays.filter((b) => b.kind === 'cable' || b.kind === 'grid').map((b) => ({ id: b.id, kind: b.kind, no: b.no, from: [b.u, b.kind === 'grid' ? y.v + y.h / 2 : y.v - y.h / 2], kv: y.kv })));
    const outer = [...out.cables, ...hallCables].map((c) => {
        const goal = (c.kind === 'grid' ? exits.grid : exits.land) || (c.kind === 'grid' ? 'top' : 'bottom');
        return { ...c, pts: wayOf(c.from, goal, fence, blockRects, covered) };
    });

    // roads: the ring, the ways across, and the narrow ones under the connections of the bays
    const roads = [];
    if (ring) roads.push({ kind: 'ring', rect: ring, w: road.way });
    const reach = ring ? [ring[0], ring[2]] : [fence[0] + 2, fence[2] - 2];
    layout.strips.forEach((r) => roads.push({ kind: 'way', rect: [reach[0], r.v - r.w / 2, reach[1], r.v + r.w / 2], w: r.w, stand: !!r.stand }));
    const narrow = [];
    yards.forEach((y) => [-1, 1].forEach((s) => {
        const own = y.bays.filter((b) => b.side === s && b.kind !== 'reserve');
        if (!own.length) return;
        const [first, last] = [Math.min(...own.map((b) => b.u - b.w / 2)), Math.max(...own.map((b) => b.u + b.w / 2))];
        const base = s < 0 ? y.v : y.v + y.span;
        const [p, q] = ROAD_UNDER.map((x) => base + s * along(x, y.a.scale)).sort((m, n) => m - n);
        const clear = (l, r) => blockRects.every((x) => x[2] <= l || x[0] >= r || x[3] <= p || x[1] >= q) && yards.every((o) => o === y || o.right <= l || o.left >= r || o.v + o.span + 40 * o.a.scale <= p || o.v - o.bays.reduce((m, b) => Math.max(m, b.side < 0 ? b.depth : 0), 0) >= q);
        // it goes on to the ring road where nothing is in the way, or meets that of the yard beside it
        const beside = narrow.find((x) => Math.abs(x.rect[1] - p) < 0.1 && clear(x.rect[2], first) && x.rect[2] <= first);
        const [l, r] = [clear(reach[0], first) ? reach[0] : first, clear(last, reach[1]) ? reach[1] : last];
        if (beside && l !== reach[0]) beside.rect[2] = r;
        else narrow.push({ kind: 'service', rect: [l, p, r, q], w: q - p });
        narrow.push({ kind: 'trench', rect: [first, base + s * along(TRENCH, y.a.scale) - 0.5, last, base + s * along(TRENCH, y.a.scale) + 0.5], w: 1 });
    }));
    roads.push(...narrow);

    // relay kiosks at the bays, lightning masts at every second border
    const kiosks = [];
    const masts = [];
    yards.forEach((y) => {
        const { a } = y;
        const room = a.bay / 2 - a.phase;
        const s = room > KIOSK.w + 0.3 ? [KIOSK.w, KIOSK.h] : room > KIOSK.h + 0.2 ? [KIOSK.h, KIOSK.w] : null;
        y.bays.filter((b) => b.kind !== 'reserve').forEach((b) => { if (s) kiosks.push({ owner: b.id, u: b.u - b.w / 2 + 0.35 + s[0] / 2, v: (b.side < 0 ? y.v : y.v + y.span) + b.side * along(KIOSK.at, a.scale), w: s[0], h: s[1], z: KIOSK.z }); });
        const marks = borders.get(y.id);
        const sides = [-1, 1].filter((s2) => y.bays.some((b) => b.side === s2 && b.kind !== 'reserve'));
        marks.filter((_, i) => i % 2 === 0 || i === marks.length - 1).forEach((u) => sides.forEach((s2) => [7, 53].forEach((x) => {
            const v = (s2 < 0 ? y.v : y.v + y.span) + s2 * along(x, a.scale);
            if (y.short && x === 7) return;
            if (blockRects.every((r) => u < r[0] - 1 || u > r[2] + 1 || v < r[1] - 1 || v > r[3] + 1) && layout.strips.every((r) => Math.abs(v - r.v) > r.w / 2 + 0.8) && masts.every((m) => Math.hypot(m.u - u, m.v - v) > 18)) masts.push({ u, v, z: mastHeight(a) });
        })));
    });
    if (!yards.length) blocks.filter((b) => b.kind !== 'service').forEach((b) => { const r = extent(b); const m = { u: r[2] + 1.6, v: r[3] - 2, z: 22 }; if (masts.every((x) => Math.hypot(x.u - m.u, x.v - m.v) > 25) && blockRects.every((q) => m.u < q[0] - 0.8 || m.u > q[2] + 0.8 || m.v < q[1] || m.v > q[3])) masts.push(m); });

    // fire walls between oil-filled units that stand closer than [1] asks for
    const oily = blocks.filter((b) => b.oil).map((b) => {
        if (b.kind !== 'statcom') return { id: b.id, name: b.name, oil: b.oil, rect: extent(b), z: b.size.high + 2.6 };
        const [p, q] = [outOf(b, (b.shift || 0) - b.size.trafo.w / 2, b.h / 2 - 2 - b.size.trafo.h), outOf(b, (b.shift || 0) + b.size.trafo.w / 2, b.h / 2 - 2)];
        return { id: b.id, name: `${b.name}, coupling transformer`, oil: b.oil, rect: [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1])], z: b.size.trafo.high + 2.4 };
    });
    const houses = blocks.flatMap((b) => partsOf(b).filter((p) => p.kind === 'building' && p.of !== 'diesel' && p.of !== 'aux').map((p) => {
        const [m, n] = [outOf(b, p.x - p.w / 2, p.y - p.h / 2), outOf(b, p.x + p.w / 2, p.y + p.h / 2)];
        return { id: b.id, name: { control: 'Control building', store: 'Workshop' }[p.of] || b.name, rect: [Math.min(m[0], n[0]), Math.min(m[1], n[1]), Math.max(m[0], n[0]), Math.max(m[1], n[1])] };
    }));
    const gapOf = (p, q) => Math.hypot(Math.max(0, p[0] - q[2], q[0] - p[2]), Math.max(0, p[1] - q[3], q[1] - p[3]));
    const walls = [];
    const fire = [];
    oily.forEach((p, i) => {
        oily.slice(i + 1).forEach((q) => {
            const [need2, gap] = [fireDistance(Math.max(p.oil, q.oil)), gapOf(p.rect, q.rect)];
            if (gap >= need2) return;
            const beside = Math.min(p.rect[3], q.rect[3]) - Math.max(p.rect[1], q.rect[1]) > 0.5;
            const [l, r] = beside ? (p.rect[0] < q.rect[0] ? [p, q] : [q, p]) : (p.rect[1] < q.rect[1] ? [p, q] : [q, p]);
            const k = beside ? 0 : 1;
            const mid = (l.rect[k + 2] + r.rect[k]) / 2;
            const span = [Math.min(p.rect[1 - k], q.rect[1 - k]), Math.max(p.rect[3 - k], q.rect[3 - k])];
            const long = Math.max(p.rect[3 - k] - p.rect[1 - k], q.rect[3 - k] - q.rect[1 - k]) + 1;
            const c = (span[0] + span[1]) / 2;
            const [from, to] = [Math.max(span[0] - 0.5, c - long / 2), Math.min(span[1] + 0.5, c + long / 2)];
            // in the middle, or beside one of the two where a road runs between them
            const both = [Math.max(p.rect[1 - k], q.rect[1 - k]), Math.min(p.rect[3 - k], q.rect[3 - k])];
            const place = [mid, l.rect[k + 2] + 0.5, r.rect[k] - 0.5].map((m) => {
                // it ends before a third unit, but covers at least where the two face each other
                let [a, b] = [from, to];
                blocks.filter((x) => x.id !== p.id && x.id !== q.id).map(extent).filter((x) => x[k] < m + 0.3 && x[k + 2] > m - 0.3).forEach((x) => { if (x[1 - k] >= c) b = Math.min(b, x[1 - k] - 0.3); else if (x[3 - k] <= c) a = Math.max(a, x[3 - k] + 0.3); else b = a; });
                if (b - a < 0.9 * (both[1] - both[0])) return null;
                return beside ? [m - 0.15, a, m + 0.15, b] : [a, m - 0.15, b, m + 0.15];
            }).find((w) => w && roads.every((x) => {
                if (x.kind === 'trench') return true;
                if (x.kind !== 'ring') return !(w[0] < x.rect[2] && x.rect[0] < w[2] && w[1] < x.rect[3] && x.rect[1] < w[3]);
                const e = x.w / 2;
                return w[0] >= x.rect[0] + e && w[1] >= x.rect[1] + e && w[2] <= x.rect[2] - e && w[3] <= x.rect[3] - e;
            }));
            const wall = gap > 0.6 && !!place;
            fire.push({ a: p.name, b: q.name, gap, need: need2, wall });
            if (wall) walls.push({ rect: place, z: Math.max(p.z, q.z) });
        });
        houses.filter((h) => h.id !== p.id).forEach((h) => { const [need2, gap] = [fireDistance(p.oil), gapOf(p.rect, h.rect)]; if (gap < need2) fire.push({ a: p.name, b: h.name, gap, need: need2, wall: true, building: true }); });
        const own = houses.find((h) => h.id === p.id);
        if (own) { const gap = gapOf(p.rect, own.rect); if (gap < fireDistance(p.oil)) fire.push({ a: p.name, b: 'its building', gap, need: fireDistance(p.oil), wall: true, building: true }); }
    });

    // the gate, where the service buildings are nearest to the fence
    const v = extent(blocks.find((b) => b.kind === 'service'));
    const far = { left: v[0] - fence[0], right: fence[2] - v[2], bottom: v[1] - fence[1], top: fence[3] - v[3] };
    const side = access || Object.entries(far).sort((p, q) => p[1] - q[1])[0][0];
    const mid = side === 'left' || side === 'right' ? (v[1] + v[3]) / 2 : (v[0] + v[2]) / 2;
    const gate = { side, at: { left: [fence[0], mid], right: [fence[2], mid], bottom: [mid, fence[1]], top: [mid, fence[3]] }[side], w: 8 };
    roads.push({ kind: 'access', w: road.way, rect: { left: [fence[0] - 14, mid - road.way / 2, (ring || fence)[0], mid + road.way / 2], right: [(ring || fence)[2], mid - road.way / 2, fence[2] + 14, mid + road.way / 2], bottom: [mid - road.way / 2, fence[1] - 14, mid + road.way / 2, (ring || fence)[1]], top: [mid - road.way / 2, (ring || fence)[3], mid + road.way / 2, fence[3] + 14] }[side] });
    return { ...out, cables: outer, ground, box, ring, fence, roads, kiosks, masts, walls, fire, gate, links: kinds };
}
