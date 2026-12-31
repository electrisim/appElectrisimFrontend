/**
 * Onshore substation of the Offshore Wind Farm Design: its body in three dimensions, made of a few simple shapes. Axes of the layout (u, v) and height z, metres.
 * A solid is a unit shape with its three axes and its foot: box (-0.5 to 0.5, height 0 to 1), tube and insulator (radius 1, height 0 to 1), ring (radius 1), ball.
 * Used by the 3D view, the sections of the drawing and the export of the model. No DOM access; scripts/owf-onshore-station.test.js.
 */
import { FENCE, openAir } from './sizes.js?v=e2182ef40d';
import { extent } from './compose.js?v=55e7b014cd';
import { bushings, heights, outOf, partsOf } from './details.js?v=eb49d1aa53';

/** Colours: [red, green, blue, gloss], 0 to 255. */
const C = {
    steel: [158, 168, 175, 90], dark: [84, 94, 102, 60], aluminium: [206, 212, 217, 130], porcelain: [128, 72, 50, 150], silicone: [150, 160, 168, 90], concrete: [188, 185, 176, 10], machine: [116, 138, 128, 70],
    machineLight: [139, 160, 150, 70], wall: [222, 226, 229, 20], wallBlue: [196, 209, 219, 25], roof: [141, 151, 158, 20], door: [84, 104, 120, 60], glass: [88, 118, 142, 200], black: [38, 42, 46, 60],
    coil: [199, 205, 182, 40], can: [214, 217, 208, 60], fan: [52, 60, 66, 60], wood: [112, 86, 60, 0], leaf: [70, 104, 58, 0], leaf2: [88, 122, 66, 0], house: [226, 214, 196, 0], tiles: [156, 84, 66, 0], red: [190, 48, 40, 90], yellow: [226, 178, 40, 60], white: [238, 240, 241, 60], fire: [176, 172, 163, 5]
};
export const GROUND = { grass: [126, 150, 92], gravel: [196, 190, 176], asphalt: [104, 108, 112], stone: [150, 146, 137], trench: [168, 164, 154], line: [232, 232, 228], paving: [176, 175, 170] };

export class Solids {
    constructor() {
        this.shapes = { box: [], tube: [], insulator: [], ring: [], ball: [] };      // 17 numbers each: axes x, y, z, foot, taper, colour, gloss, owner
        this.count = { box: 0, tube: 0, insulator: 0, ring: 0, ball: 0 };
        this.flats = [];        // on the ground, in the order of painting: { pts, color, kind }
        this.panels = [];       // fences: { p, q, z0, z1, owner }
        this.prisms = [];       // houses: { pts, z, roof, owner }
        this.owners = [];
        this.owner = -1;
    }

    /** What follows belongs to this element. */
    of(id) {
        let k = this.owners.indexOf(id);
        if (k < 0) k = this.owners.push(id) - 1;
        this.owner = k;
        return this;
    }

    add(shape, x, y, z, foot, color, taper = 1) {
        this.shapes[shape].push(...x, ...y, ...z, ...foot, taper, color[0], color[1], color[2], color[3], this.owner);
        this.count[shape]++;
        return this;
    }

    /** A box on its foot. turn in degrees. */
    box(u, v, z0, w, d, h, color, turn = 0, taper = 1) {
        const [c, s] = [Math.cos(turn * Math.PI / 180), Math.sin(turn * Math.PI / 180)];
        return this.add('box', [c * w, s * w, 0], [-s * d, c * d, 0], [0, 0, h], [u, v, z0], color, taper);
    }

    /** An upright cylinder or cone. */
    pole(u, v, z0, r, h, color, taper = 1, shape = 'tube') {
        return this.add(shape, [r, 0, 0], [0, r, 0], [0, 0, h], [u, v, z0], color, taper);
    }

    /** A cylinder between two points. */
    rod(p, q, r, color, shape = 'tube', taper = 1) {
        const z = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
        const l = Math.hypot(...z);
        if (l < 1e-6) return this;
        const n = z.map((k) => k / l);
        const a = Math.abs(n[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1];
        let x = [a[1] * n[2] - a[2] * n[1], a[2] * n[0] - a[0] * n[2], a[0] * n[1] - a[1] * n[0]];
        const lx = Math.hypot(...x);
        x = x.map((k) => k / lx);
        const y = [n[1] * x[2] - n[2] * x[1], n[2] * x[0] - n[0] * x[2], n[0] * x[1] - n[1] * x[0]];
        return this.add(shape, x.map((k) => k * r), y.map((k) => k * r), z, p, color, taper);
    }

    insulator(p, q, r, color = C.porcelain, taper = 1) { return this.rod(p, q, r, color, 'insulator', taper); }

    ring(u, v, z, r, color = C.aluminium) { return this.add('ring', [r, 0, 0], [0, r, 0], [0, 0, r], [u, v, z], color); }

    line(pts, r, color) {
        for (let i = 1; i < pts.length; i++) this.rod(pts[i - 1], pts[i], r, color);
        return this;
    }

    flat(pts, color, kind = '') { this.flats.push({ pts, color, kind }); return this; }

    rect([l, b, r, t], color, kind) { return this.flat([[l, b], [r, b], [r, t], [l, t]], color, kind); }

    /** A lattice mast or beam between two points. */
    lattice(p, q, width, color = C.steel, r = 0.05) {
        const z = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
        const l = Math.hypot(...z);
        const n = z.map((k) => k / l);
        const upright = Math.abs(n[2]) > 0.9;
        const x = upright ? [1, 0, 0] : [-n[1], n[0], 0];
        const y = upright ? [0, 1, 0] : [0, 0, 1];
        const panels = Math.max(2, Math.round(l / (width * 1.5)));
        const at = (t, a, b) => [0, 1, 2].map((k) => p[k] + z[k] * t + (x[k] * a + y[k] * b) * width / 2);
        const legs = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
        legs.forEach(([a, b]) => this.rod(at(0, a, b), at(1, a, b), r, color));
        for (let i = 0; i < panels; i++) legs.forEach(([a, b], k) => { const [c, d] = legs[(k + 1) % 4]; this.rod(i % 2 ? at(i / panels, a, b) : at(i / panels, c, d), i % 2 ? at((i + 1) / panels, c, d) : at((i + 1) / panels, a, b), r * 0.6, color); });
        return this;
    }
}

/** Fine numbers for the thickness of the parts at a voltage. */
const thick = (a) => 0.62 + 0.38 * Math.min(1.3, a.scale);

/** Support: foundation and steel column up to z. */
function stand(S, u, v, z, w = 0.26) {
    S.box(u, v, 0, 0.95, 0.95, 0.25, C.concrete);
    S.pole(u, v, 0.25, w / 2, z - 0.25, C.steel);
}

function device(S, d) {
    const { u, v, a, z } = d;
    const s = d.dir || -1;
    const k = thick(a);
    const Y = (y) => v + s * y;
    switch (d.kind) {
        case 'post': stand(S, u, v, z - a.ins - 0.1); S.insulator([u, v, z - a.ins - 0.1], [u, v, z - 0.1], 0.17 * k).box(u, v, z - 0.1, 0.3, 0.3, 0.1, C.aluminium); break;
        case 'high': stand(S, u, v, z - a.ins - 0.1, 0.36); S.insulator([u, v, z - a.ins - 0.1], [u, v, z - 0.1], 0.19 * k); break;
        case 'busSupport': {
            const beam = a.bus - a.ins - 0.35;
            [-1, 1].forEach((i) => stand(S, u, v + i * a.phase, beam, 0.42 * k));
            S.box(u, v, beam, 0.34 * k, 2 * a.phase + 0.6, 0.3, C.steel);
            [-1, 0, 1].forEach((i) => S.insulator([u, v + i * a.phase, beam + 0.3], [u, v + i * a.phase, a.bus - 0.12], 0.17 * k));
            break;
        }
        case 'breaker': {
            const top = z - 0.25;
            S.box(u, v, 0, 1.3, 1.3, 0.25, C.concrete).box(u, v, 0.25, 0.55 * k, 0.55 * k, 2.15, C.steel).box(u + 0.62 * k, v, 0.95, 0.55, 0.8, 1.25, C.wall);
            S.insulator([u, v, 2.4], [u, v, top - 0.1], 0.23 * k, C.silicone).box(u, v, top - 0.1, 0.5 * k, 0.7 * k, 0.55 * k, C.aluminium);
            [-1, 1].forEach((i) => { S.insulator([u, Y(i * 0.34 * k), z], [u, Y(i * (d.half - 0.15)), z], 0.21 * k, C.silicone); S.rod([u, Y(i * (d.half - 0.15)), z], [u, Y(i * d.half), z], 0.15 * k, C.aluminium); });
            break;
        }
        case 'ct':
            stand(S, u, v, 2.3, 0.4);
            S.box(u, v, 2.3, 0.75 * k, 0.75 * k, 0.45, C.dark).insulator([u, v, 2.75], [u, v, z - 0.45 * k], 0.25 * k).pole(u, v, z - 0.45 * k, 0.44 * k, 0.85 * k, C.aluminium);
            S.rod([u, Y(-0.75 * k), z], [u, Y(0.75 * k), z], 0.07, C.aluminium);
            break;
        case 'vt': stand(S, u, v, 2.3, 0.4); S.pole(u, v, 2.3, 0.36 * k, 0.75, C.dark).insulator([u, v, 3.05], [u, v, z - 0.25], 0.22 * k).pole(u, v, z - 0.25, 0.26 * k, 0.3, C.aluminium); break;
        case 'arrester': {
            const foot = z - 0.95 * a.ins;
            stand(S, u, v, foot, 0.3);
            S.insulator([u, v, foot], [u, v, z], 0.14 * k, C.silicone);
            if (a.kv > 180) { S.ring(u, v, z - 0.35, 0.6 * k); [0, 90, 180, 270].forEach((t) => S.rod([u, v, z - 0.02], [u + 0.6 * k * Math.cos(t * Math.PI / 180), v + 0.6 * k * Math.sin(t * Math.PI / 180), z - 0.35], 0.02, C.aluminium)); }
            break;
        }
        case 'cableEnd': {
            const foot = z - 1.45 * a.ins;
            [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([p, q]) => { S.box(u + p * 0.5, v + q * 0.5, 0, 0.45, 0.45, 0.2, C.concrete); S.rod([u + p * 0.5, v + q * 0.5, 0.2], [u + p * 0.42, v + q * 0.42, foot], 0.06, C.steel); S.rod([u + p * 0.5, v + q * 0.5, 0.2], [u + (p === q ? -p : p) * 0.42, v + (p === q ? q : -q) * 0.42, foot], 0.03, C.steel); });
            S.box(u, v, foot - 0.08, 1.1, 1.1, 0.1, C.steel).insulator([u, v, foot + 0.02], [u, v, z - 0.1], 0.28 * k, C.porcelain, 0.72).pole(u, v, z - 0.1, 0.16 * k, 0.2, C.aluminium);
            if (a.kv > 180) S.ring(u, v, z - 0.25, 0.42 * k);
            S.rod([u, v, 0], [u, v, foot], 0.075, C.black);
            break;
        }
        case 'disconnector': {
            const h = d.half;
            const foot = z - a.ins - 0.2;
            [-1, 1].forEach((i) => { stand(S, u, Y(i * h * 0.72), foot - 0.2, 0.3); S.insulator([u, Y(i * h * 0.86), foot], [u, Y(i * h * 0.86), z - 0.15], 0.17 * k); S.box(u, Y(i * h * 0.86), z - 0.15, 0.3, 0.35, 0.25, C.aluminium); });
            S.box(u, v, foot - 0.2, 0.3, 2 * h + 0.3, 0.2, C.steel).rod([u, Y(-h), z], [u, Y(h), z], 0.055, C.aluminium).box(u + 0.32, Y(-h * 0.72), 1.1, 0.35, 0.5, 0.75, C.wall);
            S.rod([u + 0.2, Y(h * 0.86), foot], [u + 0.2, Y(-h * 0.1), foot + 0.35], 0.03, C.red);
            break;
        }
        case 'earthing':
            stand(S, u, v, z - a.ins - 0.15);
            S.insulator([u, v, z - a.ins - 0.15], [u, v, z - 0.1], 0.17 * k).box(u + 0.3, v, 1.1, 0.35, 0.5, 0.75, C.wall).rod([u + 0.22, v, z - a.ins - 0.1], [u + 0.22, Y(a.ins * 0.92), z - a.ins + 0.15], 0.032, C.red);
            break;
        case 'pantograph': {
            const [low, high] = [a.low, a.bus - 0.15];
            const mid = (low + high) / 2;
            stand(S, u, v, 2.3, 0.34);
            S.box(u + 0.32, v, 1.1, 0.35, 0.5, 0.75, C.wall).insulator([u, v, 2.3], [u, v, low - 0.1], 0.18 * k).box(u, v, low - 0.1, 0.4, 0.5, 0.2, C.aluminium);
            const r = 0.28 * (high - low);
            [-1, 1].forEach((i) => { S.rod([u, v, low + 0.1], [u, v + i * r, mid], 0.035, C.aluminium); S.rod([u, v + i * r, mid], [u, v, high], 0.03, C.aluminium); });
            S.rod([u - 0.35, v, high], [u + 0.35, v, high], 0.035, C.aluminium);
            break;
        }
        case 'gantry': {
            const half = d.w / 2;
            [-1, 1].forEach((i) => { S.box(u + i * half, v, 0, 1.7, 1.7, 0.3, C.concrete).lattice([u + i * half, v, 0.3], [u + i * half, v, z + 0.6], 1.0).pole(u + i * half, v, z + 0.6, 0.09, 3.4, C.steel, 0.3); });
            S.lattice([u - half, v, z], [u + half, v, z], 0.9);
            [-1, 0, 1].forEach((i) => S.insulator([u + i * a.phase, v - s * 0.45, z - 0.1], [u + i * a.phase, v - s * (0.45 + 0.9 * a.ins), z - 0.1 - 0.7 * a.ins], 0.11 * k, C.silicone));
            break;
        }
        case 'tower': {                         // the first tower of an overhead line
            const arm = a.phase + 1.2;
            [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([p, q]) => { S.box(u + p * 2.6, v + q * 2.6, 0, 1.4, 1.4, 0.35, C.concrete); S.rod([u + p * 2.6, v + q * 2.6, 0.35], [u + p * 0.75, v + q * 0.75, z - 2], 0.1, C.steel); });
            for (let i = 0; i < 6; i++) {
                const at = (t) => { const r = 2.6 - 1.85 * t; return [r, 0.35 + (z - 2.35) * t]; };
                const [[r0, z0], [r1, z1]] = [at(i / 6), at((i + 1) / 6)];
                [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]].forEach(([p, q, m, n]) => { S.rod([u + p * r0, v + q * r0, z0], [u + m * r1, v + n * r1, z1], 0.045, C.steel).rod([u + m * r0, v + n * r0, z0], [u + p * r1, v + q * r1, z1], 0.045, C.steel); });
            }
            S.lattice([u, v, z - 2], [u, v, z + 7], 1.5).lattice([u - arm, v, z + 0.4], [u + arm, v, z + 0.4], 0.8);
            break;
        }
        default:
    }
}

const TAU = Math.PI * 2;

/** A building with doors, a row of windows and vents. */
function house(S, b, p, look = {}) {
    const { x, y, w, h, z } = p;
    const [u, v] = outOf(b, x, y);
    const turn = b.turn;
    const color = look.wall || C.wall;
    S.box(u, v, 0, w + 0.3, h + 0.3, 0.2, C.concrete, turn).box(u, v, 0.2, w, h, z - 0.2, color, turn);
    if (look.gable) {
        const n = 8;                            // two slopes of a low roof, in steps
        for (let i = 0; i < n; i++) S.box(u, v, z + i * 0.16, w + 0.5, (h + 0.5) * (1 - (i + 0.5) / n), 0.16, C.roof, turn);
    } else S.box(u, v, z, w + 0.4, h + 0.4, 0.35, C.roof, turn);
    const on = (side, along, z0, ww, hh, c, out = 0.06) => {                      // a plate on a wall: side n, s, e, w of the block
        const [px, py, a, d] = { n: [x + along, y + h / 2, ww, out * 2], s: [x + along, y - h / 2, ww, out * 2], e: [x + w / 2, y + along, out * 2, ww], w: [x - w / 2, y + along, out * 2, ww] }[side];
        const [q, r] = outOf(b, px, py);
        S.box(q, r, z0, a, d, hh, c, turn);
    };
    (look.doors || []).forEach(([side, along, ww, hh]) => on(side, along, 0.2, ww, hh, C.door));
    (look.windows || []).forEach(([side, n, z0]) => { const l = side === 'n' || side === 's' ? w : h; for (let i = 0; i < n; i++) on(side, (i + 0.5 - n / 2) * l * 0.86 / n, z0, Math.min(1.8, l * 0.5 / n), 1.2, C.glass, 0.04); });
    (look.vents || []).forEach(([side, n, z0]) => { const l = side === 'n' || side === 's' ? w : h; for (let i = 0; i < n; i++) on(side, (i + 0.5 - n / 2) * l * 0.86 / n, z0, Math.min(2.6, l * 0.6 / n), 1.3, C.roof, 0.08); });
    (look.seams || []).forEach(([side, step]) => { const l = side === 'n' || side === 's' ? w : h; for (let q = -l / 2 + step; q < l / 2 - 0.3; q += step) on(side, q, 0.4, 0.09, z - 0.6, C.roof, 0.03); });
    return S;
}

/** Transformer or reactor with its tank, coolers, bushings and expansion vessel. */
function machineOf(S, b, quiet) {
    const s = b.kind === 'statcom' ? b.size.trafo : b.size;
    const reactor = b.kind === 'reactor' || b.kind === 'filterReactor';
    const turn = b.turn;
    const parts = partsOf(b);
    const box = (x, y, z0, w, d, h, c) => { const [u, v] = outOf(b, x, y); S.box(u, v, z0, w, d, h, c, turn); };
    parts.filter((p) => p.kind === 'pit').forEach((p) => {
        [[0, p.h / 2, p.w, 0.25], [0, -p.h / 2, p.w, 0.25], [p.w / 2, 0, 0.25, p.h], [-p.w / 2, 0, 0.25, p.h]].forEach(([x, y, w, h]) => box(p.x + x, p.y + y, 0, w, h, 0.3, C.concrete));
    });
    parts.filter((p) => p.kind === 'tank').forEach((p) => {
        const top = 0.5 + p.z;
        [-1, 1].forEach((i) => box(p.x, p.y + i * p.h * 0.33, 0, p.w + 1.4, 0.35, 0.45, C.concrete));
        if (quiet) {
            box(p.x, p.y, 0.45, p.w + 1.5, p.h + 1.5, p.z + 1.1, C.wallBlue);
            box(p.x, p.y, p.z + 1.55, p.w + 1.7, p.h + 1.7, 0.18, C.roof);
        } else {
            box(p.x, p.y, 0.5, p.w, p.h, p.z, C.machine);
            box(p.x, p.y, top, p.w + 0.24, p.h + 0.24, 0.12, C.machineLight);
            for (let q = -p.w / 2 + 0.55; q < p.w / 2 - 0.2; q += 0.95) [-1, 1].forEach((i) => box(p.x + q, p.y + i * p.h / 2, 0.75, 0.12, 0.24, p.z - 0.5, C.machineLight));
        }
        // expansion vessel on its frame, over the low-voltage side
        const side = -p.h * 0.18;
        const z = top + 1.55;
        const [e, f] = [outOf(b, p.x - p.w * 0.36, p.y + side), outOf(b, p.x + p.w * 0.24, p.y + side)];
        S.rod([...e, z + 0.35], [...f, z + 0.35], 0.52, C.machineLight);
        [e, f].forEach((q) => S.rod([...q, top], [...q, z], 0.08, C.dark));
        box(p.x + p.w * 0.42, p.y + p.h / 2 + 0.35, 0.9, 0.9, 0.55, 1.7, C.wall);              // control cubicle
        if (!reactor) { const q = outOf(b, p.x + p.w * 0.43, p.y); S.pole(...q, top, 0.42, 0.55, C.machineLight); }   // tap changer
    });
    parts.filter((p) => p.kind === 'cooler').forEach((p) => {
        const n = Math.max(5, Math.round(p.w / 0.27));
        for (let i = 0; i < n; i++) box(p.x + (i + 0.5 - n / 2) * p.w / n, p.y, 1.05, 0.07, p.h, p.z - 0.9, C.machineLight);
        [-1, 1].forEach((i) => box(p.x, p.y + i * p.h * 0.38, 0, p.w, 0.2, 1.05, C.dark));
        [0.95, p.z - 0.05].forEach((z) => { const [q, r] = [outOf(b, p.x - p.w / 2, p.y), outOf(b, p.x + p.w / 2, p.y)]; S.rod([...q, z], [...r, z], 0.13, C.machine); });
        const m = Math.max(1, Math.round(p.w / 1.4));
        for (let i = 0; i < m; i++) { const q = outOf(b, p.x + (i + 0.5 - m / 2) * p.w / m, p.y); S.pole(...q, 0.75, Math.min(0.55, p.w / m / 2 - 0.06), 0.16, C.fan); }
        const to = parts.filter((t) => t.kind === 'tank').reduce((m2, t) => (Math.abs(t.x - p.x) < Math.abs(m2.x - p.x) ? t : m2));
        const dir = Math.sign(to.x - p.x);
        [1.0, p.z - 0.05].forEach((z) => S.rod([...outOf(b, p.x + dir * p.w / 2, p.y), z], [...outOf(b, to.x - dir * to.w / 2, p.y), z], 0.14, C.machine));
    });
    // bushings lean outwards a little
    const put = (side, kv) => {
        const a = openAir(kv);
        const k = thick(a);
        const foot = s.high + 0.5;
        bushings(b, side).forEach(([x, y]) => {
            const lean = side === 'hv' ? 0.09 : -0.09;
            const [p, q, r] = [[x, y, foot], [x, y, foot + 0.45 + (quiet ? 0.6 : 0)], [x, y + lean * a.ins, s.high + 0.9 + 1.12 * a.ins]].map(([m, n, z]) => [...outOf(b, m, n), z]);
            S.rod(p, q, 0.34 * k, C.machineLight).insulator(q, r, 0.24 * k, C.porcelain, 0.6);
            if (kv > 180) S.ring(r[0], r[1], r[2] - 0.12, 0.34 * k);
        });
    };
    put('hv', b.kv);
    if (!reactor) put('lv', b.kind === 'statcom' ? 33 : b.kvLow || 33);
    else { const [x, y] = [s.len * 0.36, -s.wid / 2 + 0.6]; const [p, q] = [[...outOf(b, x, y), s.high + 0.5], [...outOf(b, x, y), s.high + 1.7]]; S.insulator(p, q, 0.13); }
}

/** Air-core reactor on post insulators. */
function coil(S, b, p, z0 = 2.5, height = 0) {
    const r = p.w / 2;
    const h = height || Math.max(1.2, Math.min(3.4, r * 1.7));
    const [u, v] = outOf(b, p.x, p.y);
    S.box(u, v, 0, 2 * r + 0.6, 2 * r + 0.6, 0.25, C.concrete);
    for (let i = 0; i < 6; i++) { const [c, s] = [Math.cos(i * TAU / 6) * r * 0.78, Math.sin(i * TAU / 6) * r * 0.78]; S.insulator([u + c, v + s, 0.25], [u + c, v + s, z0], 0.11); }
    S.pole(u, v, z0, r, h, C.coil);
    [z0 - 0.06, z0 + h].forEach((z) => { for (let i = 0; i < 4; i++) { const t = i * Math.PI / 4; S.rod([u - Math.cos(t) * r, v - Math.sin(t) * r, z], [u + Math.cos(t) * r, v + Math.sin(t) * r, z], 0.05, C.aluminium); } });
    S.pole(u, v, z0 + h + 0.25, r * 1.02, 0.1, C.can, 0.86);
}

function cage(S, b, p) {
    const pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => outOf(b, p.x + i * p.w / 2, p.y + j * p.h / 2));
    pts.forEach((q, i) => mesh(S, q, pts[(i + 1) % 4], p.z));
}

/** Fence between two points: posts and a mesh panel. */
function mesh(S, p, q, z, step = 3) {
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const n = Math.max(1, Math.round(l / step));
    for (let i = 0; i < n; i++) S.pole(p[0] + (q[0] - p[0]) * i / n, p[1] + (q[1] - p[1]) * i / n, 0, 0.045, z + 0.05, C.dark);
    S.panels.push({ p, q, z0: 0.05, z1: z, owner: S.owner });
}

function fans(S, b, p) {
    const [u, v] = outOf(b, p.x, p.y);
    S.box(u, v, 0.9, p.w, p.h, p.z - 0.9, C.wallBlue, b.turn);
    const [nx, ny] = [Math.max(1, Math.round(p.w / 1.9)), Math.max(1, Math.round(p.h / 1.9))];
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const q = outOf(b, p.x + (i + 0.5 - nx / 2) * p.w / nx, p.y + (j + 0.5 - ny / 2) * p.h / ny); S.pole(...q, p.z, 0.72, 0.22, C.steel); S.pole(...q, p.z + 0.2, 0.62, 0.04, C.fan); }
    [-1, 1].forEach((i) => [-1, 1].forEach((j) => { const q = outOf(b, p.x + i * (p.w / 2 - 0.3), p.y + j * (p.h / 2 - 0.3)); S.box(...q, 0, 0.25, 0.25, 0.9, C.steel); }));
}

function capacitors(S, b, p) {
    const levels = Math.max(3, Math.round((p.z - 2.5) / 1.25));
    const n = Math.max(3, Math.round(p.h / 0.62));
    [-1, 1].forEach((i) => [-1, 1].forEach((j) => { const q = outOf(b, p.x + i * p.w * 0.42, p.y + j * p.h * 0.45); S.box(...q, 0, 0.5, 0.5, 0.25, C.concrete).insulator([...q, 0.25], [...q, 2.4], 0.13).rod([...q, 2.4], [...q, p.z], 0.05, C.steel); }));
    for (let l = 0; l < levels; l++) {
        const z = 2.45 + l * (p.z - 2.5) / levels;
        const [u, v] = outOf(b, p.x, p.y);
        S.box(u, v, z, p.w, p.h, 0.08, C.steel, b.turn);
        for (let i = 0; i < n; i++) [-1, 1].forEach((side) => { const q = outOf(b, p.x + side * p.w * 0.24, p.y + (i + 0.5 - n / 2) * p.h * 0.92 / n); S.box(...q, z + 0.1, p.w * 0.3, 0.32, 0.72, C.can, b.turn); });
    }
}

/** What stands in a block. */
function blockSolids(S, b, quiet) {
    S.of(b.id);
    const parts = partsOf(b);
    if (['trafo', 'reactor', 'filterReactor'].includes(b.kind)) { machineOf(S, b, quiet); return; }
    parts.forEach((p) => {
        if (p.kind === 'coil') coil(S, b, p, b.kind === 'filter' ? 2.4 : 2.5, b.kind === 'filter' ? p.z - 2.5 : 0);
        else if (p.kind === 'cage') cage(S, b, p);
        else if (p.kind === 'fans') fans(S, b, p);
        else if (p.kind === 'capacitor') capacitors(S, b, p);
        else if (p.kind === 'resistor') {
            const [u, v] = outOf(b, p.x, p.y);
            [-1, 1].forEach((i) => { const q = outOf(b, p.x + i * p.w * 0.35, p.y); S.box(...q, 0, 0.5, 0.5, 0.25, C.concrete).insulator([...q, 0.25], [...q, 2.4], 0.12); });
            S.box(u, v, 2.4, p.w, p.h, p.z - 2.4, C.steel, b.turn).box(u, v, p.z, p.w + 0.3, p.h + 0.3, 0.12, C.roof, b.turn);
        } else if (p.kind === 'building') {
            const of = p.of;
            if (of === 'hall') house(S, b, p, { seams: [['n', 3], ['s', 3], ['e', 3], ['w', 3]], doors: [['e', 0, 5, 5.2], ['w', 0, 1.1, 2.2], ['s', p.w / 2 - 2, 1.1, 2.2]], vents: [['n', Math.max(2, Math.round(p.w / 8)), p.z - 2.4], ['s', Math.max(2, Math.round(p.w / 8)), p.z - 2.4]] });
            else if (of === 'converter') {
                house(S, b, p, { wall: C.wallBlue, seams: [['n', 5], ['s', 5], ['e', 5], ['w', 5]], doors: [['e', -p.h * 0.3, 5, 6], ['w', p.h * 0.3, 5, 6], ['s', 0, 1.2, 2.3], ['s', p.w * 0.3, 1.2, 2.3]], vents: [['e', 4, p.z - 3], ['w', 4, p.z - 3], ['s', 6, p.z - 3]] });
                for (let i = 0; i < 4; i++) { const q = outOf(b, p.x + (i - 1.5) * p.w / 4.6, p.y); S.box(...q, p.z + 0.35, p.w / 9, p.h * 0.5, 0.9, C.roof, b.turn); }
            } else if (of === 'statcom') house(S, b, p, { seams: [['e', 2.5], ['w', 2.5], ['s', 2.5]], doors: [['e', -p.h * 0.32, 3, 3.6], ['w', -p.h * 0.2, 1.1, 2.2], ['w', p.h * 0.2, 1.1, 2.2]], vents: [['e', 3, p.z - 2], ['w', 3, p.z - 2]] });
            else if (of === 'control') house(S, b, p, { doors: [['s', -p.w * 0.36, 2, 2.4], ['e', 0, 1.1, 2.2]], windows: [['s', Math.round(p.w / 3.6), 1.1], ['n', Math.round(p.w / 3.6), 1.1]] });
            else if (of === 'store') house(S, b, p, { gable: true, doors: [['e', 0, 3.6, 3.8], ['s', -p.w * 0.3, 1.1, 2.2]] });
            else { house(S, b, p, { wall: of === 'diesel' ? C.machine : C.machineLight, vents: [['s', 2, 1]] }); if (of === 'diesel') { const q = outOf(b, p.x + p.w * 0.35, p.y); S.pole(...q, p.z, 0.12, 1.8, C.dark); } }
        }
    });
    if (b.kind === 'statcom') {
        machineOf(S, b, quiet);
        // from the coupling transformer over the phase reactors into the building
        const wall = parts.find((p) => p.kind === 'building');
        parts.filter((p) => p.kind === 'coil').forEach((p, i) => {
            const h = Math.max(1.2, Math.min(3.4, p.w / 2 * 1.7));
            const [x, y] = bushings(b, 'lv')[i];
            const a = openAir(33);
            const start = [...outOf(b, x, y), b.size.trafo.high + 0.9 + 1.12 * a.ins];
            const top = [...outOf(b, p.x, p.y + p.w / 2), 2.5 + h + 0.2];
            S.line([start, top], 0.05, C.aluminium);
            const [m, n] = [[...outOf(b, p.x, p.y - p.w / 2), 3], [...outOf(b, p.x, wall.y + wall.h / 2 + 0.9), 3]];
            S.line([m, n], 0.05, C.aluminium).insulator(n, [...outOf(b, p.x, wall.y + wall.h / 2), 3], 0.16, C.silicone);
        });
    }
}

/** A tree of a planting belt. r: a number from 0 to 1. */
function tree(S, u, v, r) {
    const h = 5 + 4 * r;
    S.pole(u, v, 0, 0.14, h * 0.3, C.wood);
    if (r > 0.45) { S.pole(u, v, h * 0.18, 1.5 + r * 0.5, h * 0.5, C.leaf, 0.25); S.pole(u, v, h * 0.45, 1.1 + r * 0.4, h * 0.55, C.leaf2, 0.02); } else S.add('ball', [1.7 + r, 0, 0], [0, 1.7 + r, 0], [0, 0, 2 + r], [u, v, h * 0.6], C.leaf2);
}

/** Rounded rectangle as points. */
export function roundRect([l, b, r, t], q, n = 6) {
    const e = Math.min(q, (r - l) / 2, (t - b) / 2);
    return [[r - e, b + e, -90], [r - e, t - e, 0], [l + e, t - e, 90], [l + e, b + e, 180]].flatMap(([x, y, from]) => Array.from({ length: n + 1 }, (_, i) => { const a = (from + 90 * i / n) * Math.PI / 180; return [x + e * Math.cos(a), y + e * Math.sin(a)]; }));
}

const chance = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

/** The whole station. plot: its outline and the houses in the axes of the layout, or null. */
export function stationSolids(st, { plot = null, houses = [], fence = true, scale = true } = {}) {
    const S = new Solids();
    const { layout, details } = st;
    const quiet = st.settings.quiet;
    const f = details.fence;
    // the ground: gravel inside the fence, roads, trenches, pits
    S.of('ground');
    S.flat(roundRect(f, 3), GROUND.gravel, 'gravel');
    const w = layout.road.way;
    details.roads.filter((r) => r.kind === 'trench').forEach((r) => S.rect(r.rect, GROUND.trench, 'trench'));
    details.roads.filter((r) => r.kind === 'service').forEach((r) => S.rect(r.rect, GROUND.paving, 'road'));
    details.roads.filter((r) => r.kind === 'way' || r.kind === 'access').forEach((r) => S.rect(r.rect, GROUND.asphalt, 'road'));
    if (details.ring) {
        const r = details.ring;
        S.flats.push({ pts: roundRect([r[0] - w / 2, r[1] - w / 2, r[2] + w / 2, r[3] + w / 2], 6), hole: roundRect([r[0] + w / 2, r[1] + w / 2, r[2] - w / 2, r[3] - w / 2], 3), color: GROUND.asphalt, kind: 'road' });
    }
    layout.blocks.forEach((b) => {
        if (['hall', 'converter', 'service'].includes(b.kind)) S.rect(extent(b), GROUND.paving, 'pad');
        const quad = (p) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => outOf(b, p.x + i * p.w / 2, p.y + j * p.h / 2));
        partsOf(b).forEach((p) => {
            if (p.kind === 'pit') S.flat(quad(p), GROUND.stone, 'pit');
            else if (p.kind === 'parking') {
                S.flat(quad(p), GROUND.asphalt, 'road');
                const n = Math.floor(p.w / 2.6);
                for (let i = 0; i <= n; i++) S.flat(quad({ x: p.x - p.w / 2 + 0.2 + i * 2.6, y: p.y, w: 0.1, h: p.h }), GROUND.line, 'line');
                if (scale) [1, 2, 5, 8].filter((i) => i < n).forEach((i) => { const [u, v] = outOf(b, p.x - p.w / 2 + 0.2 + (i + 0.5) * 2.6, p.y); S.of('cars').box(u, v, 0.3, 1.8, 4.3, 0.65, [C.white, C.wallBlue, C.red, C.dark][i % 4], b.turn).box(u, v, 0.95, 1.6, 2.3, 0.55, C.glass, b.turn); S.of('ground'); });
            }
        });
    });

    layout.blocks.forEach((b) => blockSolids(S, b, quiet));
    details.devices.forEach((d) => device(S.of(d.owner), d));
    const radius = { bus: 0.125, tube: 0.085, rope: 0.034, line: 0.03, duct: 0.27 };
    details.wires.forEach((x) => {
        S.of(x.owner);
        const a = openAir(x.kv);
        const r = radius[x.kind] * (x.kind === 'duct' ? 1 : 0.6 + 0.4 * Math.min(1.2, a.scale));
        S.line(x.pts, r, x.kind === 'duct' ? C.machineLight : C.aluminium);
        if (x.kind === 'duct') x.pts.slice(1).forEach((p, i) => { const q = x.pts[i]; const l = Math.hypot(p[0] - q[0], p[1] - q[1]); for (let t = 4; t < l - 2; t += 9) { const [u, v] = [q[0] + (p[0] - q[0]) * t / l, q[1] + (p[1] - q[1]) * t / l]; if (details.roads.every((o) => o.kind === 'ring' || o.kind === 'trench' || u < o.rect[0] || u > o.rect[2] || v < o.rect[1] || v > o.rect[3])) S.pole(u, v, 0, 0.09, p[2] - r, C.steel); } });
    });
    details.kiosks.forEach((k) => S.of(k.owner).box(k.u, k.v, 0, k.w + 0.2, k.h + 0.2, 0.2, C.concrete).box(k.u, k.v, 0.2, k.w, k.h, k.z - 0.2, C.wall).box(k.u, k.v, k.z, k.w + 0.3, k.h + 0.3, 0.18, C.roof).box(k.u, k.v - k.h / 2, 0.25, 1, 0.12, 2.1, C.door));
    S.of('walls');
    details.walls.forEach((x) => { const [l, b, r, t] = x.rect; S.box((l + r) / 2, (b + t) / 2, 0, r - l, t - b, x.z, C.fire); });
    S.of('masts');
    details.masts.forEach((m) => S.box(m.u, m.v, 0, 1.4, 1.4, 0.4, C.concrete).pole(m.u, m.v, 0.4, 0.28, m.z * 0.72, C.steel, 0.55).pole(m.u, m.v, 0.4 + m.z * 0.72, 0.1, m.z * 0.28 - 0.4, C.steel, 0.2));
    // fence with its gate
    if (fence) {
        S.of('fence');
        const g = details.gate;
        const c = [[f[0], f[1]], [f[2], f[1]], [f[2], f[3]], [f[0], f[3]]];
        c.forEach((p, i) => {
            const q = c[(i + 1) % 4];
            const side = ['bottom', 'right', 'top', 'left'][i];
            if (side !== g.side) { mesh(S, p, q, FENCE); return; }
            const k = i % 2;
            const d = Math.sign(q[k] - p[k]);
            const [a, b] = [-1, 1].map((e) => { const x = [...g.at]; x[k] += d * e * g.w / 2; return x; });
            mesh(S, p, a, FENCE);
            mesh(S, b, q, FENCE);
            [a, b].forEach((x) => S.box(...x, 0, 0.4, 0.4, FENCE + 0.3, C.dark));
            for (let t = 0; t <= 16; t++) S.pole(a[0] + (b[0] - a[0]) * t / 16, a[1] + (b[1] - a[1]) * t / 16, 0.15, 0.03, FENCE - 0.3, C.steel);
            [0.15, FENCE - 0.2].forEach((z) => S.rod([...a, z], [...b, z], 0.05, C.steel));
        });
    }
    // a lorry and people, to see how large things are
    if (scale) {
        S.of('scale');
        const [gu, gv] = details.gate.at;
        const at = details.ring ? { left: [details.ring[0], gv + 16], right: [details.ring[2], gv + 16], bottom: [gu + 16, details.ring[1]], top: [gu + 16, details.ring[3]] }[details.gate.side] : [gu, gv];
        const turn = details.gate.side === 'left' || details.gate.side === 'right' ? 0 : 90;
        const o = { u: at[0], v: at[1], turn };
        const put = (x, y, z, w2, d2, h2, color) => { const [u, v] = outOf(o, x, y); S.box(u, v, z, w2, d2, h2, color, turn); };
        put(0, -1.2, 1, 2.45, 6.2, 2.7, C.white);
        put(0, 3.2, 0.7, 2.4, 2, 2.5, C.wallBlue);
        put(0, 3.95, 1.8, 2.1, 0.6, 1, C.glass);
        [-3.2, -1.8, 3].forEach((y) => [-1.05, 1.05].forEach((x) => { const [p, q] = [outOf(o, x - 0.15, y), outOf(o, x + 0.15, y)]; S.rod([...p, 0.5], [...q, 0.5], 0.5, C.black); }));
        [[3.2, 1.5], [3.9, 2.2], [-9, 5]].forEach(([x, y], i) => { const [u, v] = outOf(o, x, y); S.pole(u, v, 0, 0.17, 0.85, C.dark).pole(u, v, 0.85, 0.22, 0.6, i ? C.yellow : C.red, 0.85); S.add('ball', [0.13, 0, 0], [0, 0.13, 0], [0, 0, 0.13], [u, v, 1.62], C.house); S.pole(u, v, 1.7, 0.14, 0.1, C.white); });
    }
    // planting around the fence, where it stays on the plot
    if (st.settings.planting) {
        S.of('trees');
        const inside = (p) => { if (!plot) return true; let on = false; for (let i = 0, j = plot.length - 1; i < plot.length; j = i++) if ((plot[i][1] > p[1]) !== (plot[j][1] > p[1]) && p[0] < (plot[j][0] - plot[i][0]) * (p[1] - plot[i][1]) / (plot[j][1] - plot[i][1]) + plot[i][0]) on = !on; return on; };
        let k = 0;
        [4, 8.5].forEach((d, row) => {
            const o = [f[0] - d, f[1] - d, f[2] + d, f[3] + d];
            const c = [[o[0], o[1]], [o[2], o[1]], [o[2], o[3]], [o[0], o[3]]];
            c.forEach((p, i) => {
                const q = c[(i + 1) % 4];
                const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
                for (let t = row * 2.4; t < l; t += 4.8) {
                    k++;
                    const x = [p[0] + (q[0] - p[0]) * t / l + 1.3 * (chance(k) - 0.5), p[1] + (q[1] - p[1]) * t / l + 1.3 * (chance(k + 500) - 0.5)];
                    const [gu, gv] = details.gate.at;
                    if (inside(x) && Math.hypot(x[0] - gu, x[1] - gv) > 13) tree(S, x[0], x[1], chance(k + 900));
                }
            });
        });
    }
    S.of('houses');
    houses.forEach((h) => S.prisms.push({ pts: h, z: 4.2, roof: 2.6, wall: C.house, top: C.tiles, owner: S.owner }));
    if (plot) S.border = plot;
    return S;
}

/** What can be pointed at: [{ id, box: [l, b, r, t], z }], the smallest first. */
export function pickBoxes(st) {
    const { layout, details } = st;
    const out = details.devices.map((d) => { const r = d.kind === 'busSupport' ? [0.4, d.a.phase + 0.4] : [0.55, d.half || 0.6]; return { id: d.owner, device: d.kind, box: [d.u - r[0], d.v - r[1], d.u + r[0], d.v + r[1]], z: d.kind === 'busSupport' ? d.a.bus : d.z || d.a.bus, kv: d.kv }; });
    layout.blocks.forEach((b) => {
        const compound = ['statcom', 'filter', 'service'].includes(b.kind);
        partsOf(b).filter((p) => p.z > 0.4 && p.kind !== 'cage').forEach((p) => {
            const [m, n] = [outOf(b, p.x - p.w / 2, p.y - p.h / 2), outOf(b, p.x + p.w / 2, p.y + p.h / 2)];
            out.push({ id: b.id, part: p.kind === 'building' ? p.of : p.kind, box: [Math.min(m[0], n[0]), Math.min(m[1], n[1]), Math.max(m[0], n[0]), Math.max(m[1], n[1])], z: p.kind === 'tank' ? b.kind === 'statcom' ? b.size.trafo.z : b.z : p.z });
        });
        if (compound) out.push({ id: b.id, box: extent(b), z: 0.3 });
    });
    return out;
}
