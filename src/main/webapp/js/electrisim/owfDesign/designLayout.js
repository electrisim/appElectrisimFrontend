/**
 * Single line diagram of a calculated offshore wind farm design: where every element of the network stands and how
 * the cables run. The turbines and strings are placed like those of the Map Editor (map/farmLayout.js); to the right
 * follow the offshore substations, one row per export circuit, the onshore substation and the grid.
 * No DOM or mxGraph access; checked by scripts/owf-design.test.js.
 */
import { layoutFarm } from '../map/farmLayout.js?v=7d09e2e87d';

export const BUS_W = 260;
export const BUS_H = 12;
const GAP = 45;
const STEP = 480;       // from busbar to busbar along an export circuit
const LANE = 60;        // distance between the circuits that enter the busbar on shore from below
const SLOT = 170;       // width of an element that hangs on a busbar
const PAIR = 90;        // from busbar A down to busbar B of a double busbar
const COUPLER = 70;     // room for the bus coupler at the end of a double busbar
const LV_W = 120;       // busbars of the turbines' low-voltage side and of the auxiliaries

const baseType = (typ) => typ.replace(/\d+$/, '');

/**
 * @param {{ elements: object, hints: object }} network of the design result
 * @param {{ trafo: number[], grid: number[], gen: number[], reactor: number[], capacitor: number[], statcom: number[], load: number[], coupler: number[] }} size
 *   symbol sizes [width, height]
 * @returns {{ vertices: object[], leads: object[], lines: object[] }} vertices: { name, x, y, w, h, turned }; leads (symbol to
 *   busbar, the HV lead of a transformer first): { from, to, top, points, entryX, exit }; lines: { name, from, to, exit, entry, points, open }
 */
export function layoutDesign(network, size) {
    const elements = Object.values(network.elements);
    const role = (e) => (network.hints[e.name] || {}).role;
    const hint = (e) => network.hints[e.name] || {};
    /** Number of the export circuit an element belongs to: from its hint, or from its name in results of earlier versions. */
    const circuitOf = (e) => hint(e).circuit ?? Number((/_(\d+)[a-f]?$/.exec(e.name) || [])[1]) - 1;
    const byRole = (r) => elements.filter((e) => role(e) === r);
    const isBus = (e) => ['Bus', 'DC Bus'].includes(baseType(e.typ));
    const buses = elements.filter(isBus);
    const lines = elements.filter((e) => baseType(e.typ) === 'Line');
    const at = new Map();       // busbar name -> { x, y, w }
    const out = { vertices: [], leads: [], lines: [] };
    const [tw, th] = size.trafo;
    const put = (name, x, y, w, h, turned = false) => out.vertices.push({ name, x, y, w, h, turned });     // turned: true = 180, or degrees
    const putBus = (name, x, y, w = BUS_W) => {
        at.set(name, { x, y, w });
        put(name, x, y, w, BUS_H);
    };
    const lead = (from, to, top, x, points = []) => {
        const b = at.get(to);
        out.leads.push({ from, to, top, points, entryX: (x - b.x) / b.w });
    };

    // ---- double busbars: B stands below A, with the coupler at their right end
    const second = new Map(byRole('second_bus').map((b) => [hint(b).first, b.name]));
    const first = (name) => (network.hints[name] || {}).first || name;
    const coupler = (a) => {
        const c = byRole('coupler').find((s) => s.bus === a);
        const [top, low] = [at.get(a), at.get(second.get(a))];
        const [w, h] = size.coupler;
        const x = top.x + top.w - COUPLER / 2;
        put(c.name, x - w / 2, (top.y + BUS_H + low.y) / 2 - h / 2, w, h, 90);
        out.leads.push({ from: c.name, to: a, top: true, points: [], entryX: (x - top.x) / top.w, exit: [0, 0.5] },
            { from: c.name, to: second.get(a), top: false, points: [], entryX: (x - low.x) / low.w, exit: [1, 0.5] });
    };

    // ---- wind turbines and array cables: one block per array busbar
    const arrayPair = byRole('array_bus').some((b) => second.has(b.name)) ? PAIR : 0;
    // a double busbar that all export circuits of a substation share needs the same room above the transformers
    const exportPair = byRole('export_bus').some((b) => second.has(b.name)) ? PAIR : 0;
    const drop = BUS_H + 2 * GAP + th + arrayPair + exportPair;
    const arrayBuses = byRole('array_bus');
    const nodes = [
        ...byRole('wt_hv').map((b) => ({ id: b.name, type: 'offshore_wind_turbine', lat: 0 })),
        ...arrayBuses.map((b) => ({ id: b.name, type: 'offshore_substation', lat: 0 }))
    ];
    const arrayLines = byRole('array_line').map((l) => ({
        name: l.name, from: first(l.busFrom), to: first(l.busTo), ends: [l.busFrom, l.busTo], string: hint(l).string, normally_open: l.in_service === 'false'
    }));
    const farm = layoutFarm(nodes, arrayLines, { stationDrop: drop, busW: BUS_W, busH: BUS_H });
    if (!farm) throw new Error('The design has no turbines or no array busbar.');
    byRole('wt_hv').forEach((b) => putBus(b.name, farm.positions.get(b.name).x, farm.positions.get(b.name).y));
    const auxiliaries = byRole('aux_trafo');
    const core = new Map();     // array busbar -> the part of it where the array cables end
    arrayBuses.forEach((b) => {
        const s = farm.stations.get(b.name);
        const aux = auxiliaries.filter((t) => first(t.hv_bus) === b.name);
        const w = s.width + SLOT * aux.length + (second.has(b.name) ? COUPLER : 0);
        core.set(b.name, s);
        putBus(b.name, s.x, s.y - arrayPair, w);
        if (second.has(b.name)) {
            putBus(second.get(b.name), s.x, s.y, w);
            coupler(b.name);
        }
        aux.forEach((t, i) => {
            const x = s.x + s.width + SLOT * (i + 0.5);
            const y = s.y + BUS_H + GAP;                    // below both busbars
            put(t.name, x - tw / 2, y, tw, th);
            putBus(t.lv_bus, x - LV_W / 2, y + th + GAP, LV_W);
            lead(t.name, t.hv_bus, true, x);
            lead(t.name, t.lv_bus, false, x);
            byRole('aux_load').filter((l) => l.bus === t.lv_bus).forEach((l) => {
                put(l.name, x - size.load[0] / 2, y + th + 2 * GAP + BUS_H, ...size.load);
                lead(l.name, l.bus, true, x);
            });
        });
    });
    byRole('wt_trafo').forEach((t) => {
        const hv = at.get(t.hv_bus);
        const cx = hv.x + BUS_W / 2;
        // below the busbar, where every symbol stands upright; the low-voltage busbar is short, for the branches of a string beside it
        const lvY = hv.y + 170;
        putBus(t.lv_bus, cx - LV_W / 2, lvY, LV_W);
        put(t.name, cx - tw / 2, hv.y + BUS_H + (170 - BUS_H - th) / 2, tw, th);
        lead(t.name, t.hv_bus, true, cx);
        lead(t.name, t.lv_bus, false, cx);
        const g = byRole('wt').find((x) => x.bus === t.lv_bus);
        if (!g) return;
        put(g.name, cx - size.gen[0] / 2, lvY + BUS_H + GAP, ...size.gen);
        lead(g.name, t.lv_bus, true, cx);
    });
    arrayLines.forEach((l) => {
        const r = farm.routes.get(l);
        const on = (name, [fx, fy]) => (core.has(name) ? [fx * core.get(name).width / at.get(name).w, fy] : [fx, fy]);
        out.lines.push({ name: l.name, from: l.ends[0], to: l.ends[1], exit: on(l.from, r.exit), entry: on(l.to, r.entry), points: r.points, open: l.normally_open });
    });

    // ---- offshore substations: the transformers of a circuit stand above each other and share the export busbar
    const right = Math.max(...arrayBuses.map((b) => at.get(b.name).x + at.get(b.name).w));
    const exportBuses = byRole('export_bus');
    const offshore = byRole('offshore_trafo');
    exportBuses.forEach((b) => {
        const own = offshore.filter((t) => first(t.hv_bus) === b.name).sort((s, t) => at.get(s.lv_bus).y - at.get(t.lv_bus).y);
        if (!own.length) return;
        const cx = core.get(first(own[0].lv_bus)).x + core.get(first(own[0].lv_bus)).width / 2;
        const y = farm.positions.get(own[0].lv_bus).y;
        const end = own.length > 1 ? right + 40 + LANE * (own.length - 1) : cx + BUS_W / 2;
        const wide = Math.max(end - cx + BUS_W / 2, BUS_W) + (second.has(b.name) ? COUPLER : 0);
        putBus(b.name, cx - BUS_W / 2, y, wide);
        if (second.has(b.name)) {
            putBus(second.get(b.name), cx - BUS_W / 2, y + PAIR, wide);
            coupler(b.name);
        }
        own.forEach((t, i) => {
            const low = at.get(t.lv_bus);
            const top = low.y - GAP - th;
            put(t.name, cx - tw / 2, top, tw, th);
            // the first one stands below its busbar, the others lead around the ones above them
            const lane = right + 40 + LANE * (i - 1);
            lead(t.name, t.hv_bus, true, i ? lane : cx, i ? [[cx, top - 25], [lane, top - 25]] : []);
            lead(t.name, t.lv_bus, false, cx);
        });
    });
    /** Hangs an element with one connection above or below a busbar, centred at x. */
    const hang = (e, busName, x, [w, h], above, turned = false) => {
        const b = at.get(busName);
        const low = at.get(second.get(first(busName))) || b;             // below both busbars
        put(e.name, x - w / 2, above ? at.get(first(busName)).y - GAP - h : low.y + BUS_H + GAP, w, h, turned);
        // the connection of a symbol is at its top; turned by 180 degrees it faces a busbar below
        lead(e.name, busName, true, x);
    };
    const hung = new Map();         // reactors at the same busbar stand side by side
    byRole('reactor_off').forEach((r) => {
        const i = hung.get(first(r.bus)) || 0;
        hung.set(first(r.bus), i + 1);
        hang(r, r.bus, at.get(r.bus).x + 50 + 48 * i + (i > 1 ? 32 : 0), size.reactor, true, true);     // beside the lead of the transformer in the middle
    });

    // ---- export circuits, from the offshore substation to the shore
    const chain = [...byRole('sea_line'), ...byRole('landfall_line').filter((e) => !isBus(e)), ...byRole('land_line')];
    const incoming = [];
    const startX = Math.max(...exportBuses.map((b) => at.get(b.name).x + at.get(b.name).w)) + STEP - BUS_W;
    const shore = byRole('onshore_hv_bus')[0] || byRole('poc_bus')[0];
    const poc = byRole('poc_bus')[0];
    let farRight = startX;
    // the circuits of a common busbar start there and run on the height of their own transformers
    const common = byRole('onshore_lv_bus').filter((b) => new Set(byRole('onshore_trafo').filter((t) => first(t.lv_bus) === b.name).map((t) => t.name)).size > 1 || second.has(b.name))[0];
    const arrivals = [];
    const circuits = [...new Set([...exportBuses, ...chain].map(circuitOf))].filter(Number.isFinite).sort((a, b) => a - b);
    circuits.forEach((circuit) => {
        const mine = (e) => circuitOf(e) === circuit;
        const start = exportBuses.find(mine) || chain.filter(mine).flatMap((l) => [l.busFrom, l.busTo]).map((n) => exportBuses.find((b) => b.name === first(n))).find(Boolean);
        const joined = chain.filter(mine).flatMap((l) => [l.busFrom, l.busTo]).find((n) => first(n) === start.name) || start.name;
        const row = offshore.filter(mine).map((t) => farm.positions.get(first(t.lv_bus)).y);
        const y = start.name !== joined || !exportBuses.find(mine) || offshore.some((t) => !mine(t) && first(t.hv_bus) === start.name) ? Math.min(...row) : at.get(start.name).y;
        let here = joined;
        let x = startX;
        const used = new Set();
        for (;;) {
            // a converter stands between its AC and its DC busbar, with a connection at each side
            const vsc = [...byRole('vsc_off'), ...byRole('vsc_on')].find((v) => !used.has(v.name) && (v.bus === here || v.bus_dc === here));
            if (vsc) {
                used.add(vsc.name);
                const other = vsc.bus === here ? vsc.bus_dc : vsc.bus;
                const [w, h] = size.vsc;
                const left = at.get(here).x + at.get(here).w;
                putBus(other, x, y);
                // the symbol has its AC side on the left; at the shore end it is turned
                const turned = vsc.bus !== here;
                put(vsc.name, (left + x) / 2 - w / 2, y + BUS_H / 2 - h / 2, w, h, turned);
                out.leads.push({ from: vsc.name, to: here, top: false, points: [], entryX: 1, exit: [turned ? 1 : 0, 0.5] }, { from: vsc.name, to: other, top: false, points: [], entryX: 0, exit: [turned ? 0 : 1, 0.5] });
                farRight = Math.max(farRight, x + BUS_W);
                here = other;
                x += STEP;
                continue;
            }
            const next = chain.find((l) => mine(l) && !used.has(l.name) && (l.busFrom === here || l.busTo === here));
            if (!next) break;
            used.add(next.name);
            const there = next.busFrom === here ? next.busTo : next.busFrom;
            if (common && first(there) === common.name) {
                arrivals.push({ line: next, from: here, to: there, y, circuit });
                break;
            }
            if (first(there) === shore.name || there === poc.name) {
                incoming.push({ line: next, from: here, to: there, y, circuit });
                break;
            }
            putBus(there, x, y);
            pushLine(next, here, there, [1, 0.5], [0, 0.5], away(here, x, y, circuit));
            farRight = Math.max(farRight, x + BUS_W);
            here = there;
            x += STEP;
        }
        const trafo = byRole('onshore_trafo').find((t) => t.lv_bus === here);
        if (trafo) incoming.push({ trafo, from: here, y });
        byRole('reactor_on').filter((r) => r.bus === here).forEach((r) => hang(r, here, at.get(here).x + 60, size.reactor, false));
        byRole('statcom').filter((s) => s.bus === here).forEach((s) => hang(s, here, at.get(here).x + BUS_W - 60, size.statcom, false));
    });
    /** From the right end of a busbar to a line at the height y; the circuits of a common busbar each have their own way up or down. */
    function away(from, x, y, circuit) {
        const b = at.get(from);
        const right = b.x + b.w;
        if (Math.abs(b.y - y) < 1) return [[(right + x) / 2, y + BUS_H / 2]];
        const lane = right + 25 + 18 * circuit;
        return [[lane, b.y + BUS_H / 2], [lane, y + BUS_H / 2]];
    }
    function pushLine(line, a, b, exit, entry, points) {
        out.lines.push(line.busFrom === a
            ? { name: line.name, from: a, to: b, exit, entry, points, open: line.in_service === 'false' }
            : { name: line.name, from: b, to: a, exit: entry, entry: exit, points: [...points].reverse(), open: line.in_service === 'false' });
    }

    /** A STATCOM transformer below a busbar, with the STATCOM at its low-voltage busbar. */
    const statcomBay = (e, x, floorY) => {
        put(e.name, x - tw / 2, floorY + BUS_H + GAP, tw, th);
        putBus(e.lv_bus, x - 60, floorY + BUS_H + 2 * GAP + th, 120);
        lead(e.name, e.hv_bus, true, x);
        lead(e.name, e.lv_bus, false, x);
        byRole('statcom').filter((s) => s.bus === e.lv_bus).forEach((s) => hang(s, e.lv_bus, x, size.statcom, false));
    };

    // ---- the busbar all export circuits share on shore: the cables come from below, the transformers stand above it
    if (common) {
        const trafos = byRole('onshore_trafo').filter((t) => first(t.lv_bus) === common.name);
        const below = [...byRole('reactor_on'), ...byRole('statcom_trafo'), ...byRole('statcom')].filter((e) => first(e.hv_bus || e.bus) === common.name);
        const two = second.has(common.name);
        const bx = farRight + 60;
        const wide = LANE * (arrivals.length + 1) + SLOT * Math.max(trafos.length, below.length) + (two ? COUPLER : 0);
        const by = Math.min(...arrivals.map((r) => r.y)) - 160 - (two ? PAIR : 0);
        putBus(common.name, bx, by, wide);
        if (two) {
            putBus(second.get(common.name), bx, by + PAIR, wide);
            coupler(common.name);
        }
        const low = two ? by + PAIR : by;
        arrivals.sort((a, b) => a.y - b.y).forEach(({ line, from, to, y, circuit }, i) => {
            const lane = bx + LANE * (i + 1);
            const b = at.get(from);
            pushLine(line, from, to, [1, 0.5], [(lane - bx) / wide, 1], [...(Math.abs(b.y - y) < 1 ? [] : away(from, 0, y, circuit)), [lane, y + BUS_H / 2]]);
        });
        const x1 = bx + LANE * (arrivals.length + 1);
        below.forEach((e, i) => {
            const x = x1 + SLOT * (i + 0.2);           // beside the leads of the transformers above
            if (role(e) === 'statcom_trafo') statcomBay(e, x, low);
            else hang(e, e.bus, x, role(e) === 'statcom' ? size.statcom : size.reactor, false);
        });
        trafos.forEach((t, i) => incoming.push({ trafo: t, from: t.lv_bus, y: by, cx: x1 + SLOT * (i + 0.5), head: by - GAP - th, turn: by - GAP - th - 25 - 14 * (trafos.length - 1 - i) }));
        farRight = Math.max(farRight, bx + wide);
    }

    // ---- the busbar on shore, above all circuits; what hangs on it stands to the right of their lanes
    const top = Math.min(...[...at.values()].map((b) => b.y));
    const y = top - 620;
    const x0 = farRight + 160;
    const onShore = [...byRole('reactor_on').filter((r) => first(r.bus) === shore.name), ...byRole('statcom_trafo').filter((t) => first(t.hv_bus) === shore.name)];
    const pair = second.has(shore.name);
    const width = Math.max(BUS_W, LANE * (incoming.length + 1) + SLOT * onShore.length) + (pair ? COUPLER : 0);
    putBus(shore.name, x0, y, width);
    if (pair) {
        putBus(second.get(shore.name), x0, y + PAIR, width);
        coupler(shore.name);
    }
    const floor = pair ? y + PAIR : y;
    incoming.sort((a, b) => a.y - b.y).forEach(({ line, trafo, from, to, y: level, circuit, ...own }, i) => {
        const lane = x0 + LANE * (i + 1);
        const b = at.get(from);
        if (line) {
            pushLine(line, from, to, [1, 0.5], [(lane - x0) / width, 1], [...(Math.abs(b.y - level) < 1 ? [] : away(from, 0, level, circuit)), [lane, level + BUS_H / 2]]);
            return;
        }
        const cx = own.cx ?? b.x + BUS_W / 2;
        const head = own.head ?? b.y - GAP - th;
        const turn = own.turn ?? head - 25;
        put(trafo.name, cx - tw / 2, head, tw, th);
        lead(trafo.name, trafo.hv_bus, true, lane, [[cx, turn], [lane, turn]]);
        lead(trafo.name, from, false, cx);
    });
    onShore.forEach((e, i) => {
        const x = x0 + LANE * (incoming.length + 1) + SLOT * (i + 0.5);
        if (baseType(e.typ) !== 'Transformer') {
            hang(e, e.bus, x, size.reactor, false);
            return;
        }
        statcomBay(e, x, floor);
    });
    byRole('filter').forEach((f, i) => hang(f, f.bus, at.get(f.bus)?.x + 90 + 60 * i, size.capacitor, true, true));
    byRole('filter_reactor').forEach((r) => hang(r, r.bus, at.get(r.bus)?.x + 150, size.reactor, true, true));

    // ---- the grid
    if (poc !== shore) {
        putBus(poc.name, x0 + width + STEP - BUS_W, y);
        const b = at.get(poc.name);
        const count = { A: 0, B: 0 };
        byRole('grid_line').forEach((l) => {
            const from = l.busFrom === poc.name ? l.busTo : l.busFrom;
            const a = at.get(from);
            const lower = from !== shore.name;
            const i = count[lower ? 'B' : 'A']++;
            if (!i && !lower) {
                pushLine(l, from, poc.name, [1, 0.5], [0, 0.5], [[(a.x + a.w + b.x) / 2, y + BUS_H / 2]]);
                return;
            }
            // the others of busbar A lead over it, those of busbar B come from below
            const k = lower ? i + 1 : i;
            const level = lower ? a.y + BUS_H + 25 + 18 * i : y - 25 - 18 * (i - 1);
            pushLine(l, from, poc.name, [1 - 14 * k / a.w, lower ? 1 : 0], [14 * k / b.w, lower ? 1 : 0], [[a.x + a.w - 14 * k, level], [b.x + 14 * k, level]]);
        });
    }
    // ---- interlinks between the offshore substations, on lanes to the right of them
    byRole('interlink').forEach((l, i) => {
        const [a, b] = [at.get(l.busFrom), at.get(l.busTo)];
        const ends = [a, b].map((q) => q.x + q.w - 22 - 14 * i);
        const lane = Math.max(...[...arrayBuses, ...exportBuses].map((q) => at.get(q.name).x + at.get(q.name).w)) + 50 + 30 * i;
        const [ya, yb] = [a, b].map((q) => q.y - 20 - 10 * i);
        pushLine(l, l.busFrom, l.busTo, [(ends[0] - a.x) / a.w, 0], [(ends[1] - b.x) / b.w, 0], [[ends[0], ya], [lane, ya], [lane, yb], [ends[1], yb]]);
    });

    byRole('grid').forEach((g) => { const b = at.get(g.bus); hang(g, g.bus, b.x + b.w - 70, size.grid, true, false); });
    // the grid symbol is not turned: its connection faces down
    out.leads.filter((l) => byRole('grid').some((g) => g.name === l.from)).forEach((l) => { l.top = false; });

    // ---- controllers: boxes without a connection, in a row above the diagram, at the end of the grid
    const controllers = byRole('controller');
    if (controllers.length) {
        const [w, h] = size.controller || [200, 36];
        const top = Math.min(...out.vertices.map((v) => v.y), ...out.lines.flatMap((l) => l.points.map((p) => p[1]))) - h - 60;
        const right = Math.max(...out.vertices.map((v) => v.x + v.w));
        controllers.forEach((c, i) => put(c.name, right - (controllers.length - i) * (w + 30) + 30, top, w, h));
    }

    const placed = new Set([...out.vertices.map((v) => v.name), ...out.lines.map((l) => l.name)]);
    const missing = elements.filter((e) => !placed.has(e.name)).map((e) => e.name);
    if (missing.length) throw new Error(`No place on the diagram for ${missing.slice(0, 3).join(', ')}.`);
    return out;
}
