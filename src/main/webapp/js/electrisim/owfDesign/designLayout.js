/**
 * Single line diagram of a calculated offshore wind farm design: where every element of the network stands and how
 * the cables run. The turbines and strings are placed like those of the Map Editor (map/farmLayout.js); to the right
 * follow the offshore substations, one row per export circuit, the onshore substation and the grid.
 * No DOM or mxGraph access; checked by scripts/owf-design.test.js.
 */
import { layoutFarm } from '../map/farmLayout.js?v=dfa2c377e5';

export const BUS_W = 260;
export const BUS_H = 12;
const GAP = 45;
const STEP = 480;       // from busbar to busbar along an export circuit
const LANE = 60;        // distance between the circuits that enter the busbar on shore from below
const SLOT = 170;       // width of an element that hangs on a busbar

const baseType = (typ) => typ.replace(/\d+$/, '');

/**
 * @param {{ elements: object, hints: object }} network of the design result
 * @param {{ trafo: number[], grid: number[], gen: number[], reactor: number[], capacitor: number[], statcom: number[] }} size
 *   symbol sizes [width, height]
 * @returns {{ vertices: object[], leads: object[], lines: object[] }} vertices: { name, x, y, w, h, turned }; leads (symbol to
 *   busbar, the HV lead of a transformer first): { from, to, top, points, entryX }; lines: { name, from, to, exit, entry, points, open }
 */
export function layoutDesign(network, size) {
    const elements = Object.values(network.elements);
    const role = (e) => (network.hints[e.name] || {}).role;
    const hint = (e) => network.hints[e.name] || {};
    const byRole = (r) => elements.filter((e) => role(e) === r);
    const isBus = (e) => baseType(e.typ) === 'Bus';
    const buses = elements.filter(isBus);
    const lines = elements.filter((e) => baseType(e.typ) === 'Line');
    const at = new Map();       // busbar name -> { x, y, w }
    const out = { vertices: [], leads: [], lines: [] };
    const [tw, th] = size.trafo;
    const put = (name, x, y, w, h, turned = false) => out.vertices.push({ name, x, y, w, h, turned });
    const putBus = (name, x, y, w = BUS_W) => {
        at.set(name, { x, y, w });
        put(name, x, y, w, BUS_H);
    };
    const lead = (from, to, top, x, points = []) => {
        const b = at.get(to);
        out.leads.push({ from, to, top, points, entryX: (x - b.x) / b.w });
    };

    // ---- wind turbines and array cables: one block per array busbar
    const drop = BUS_H + 2 * GAP + th;
    const arrayBuses = byRole('array_bus');
    const nodes = [
        ...byRole('wt_hv').map((b) => ({ id: b.name, type: 'offshore_wind_turbine', lat: 0 })),
        ...arrayBuses.map((b) => ({ id: b.name, type: 'offshore_substation', lat: 0 }))
    ];
    const arrayLines = byRole('array_line').map((l) => ({
        name: l.name, from: l.busFrom, to: l.busTo, string: hint(l).string, normally_open: l.in_service === 'false'
    }));
    const farm = layoutFarm(nodes, arrayLines, { stationDrop: drop, busW: BUS_W, busH: BUS_H });
    if (!farm) throw new Error('The design has no turbines or no array busbar.');
    byRole('wt_hv').forEach((b) => putBus(b.name, farm.positions.get(b.name).x, farm.positions.get(b.name).y));
    arrayBuses.forEach((b) => { const s = farm.stations.get(b.name); putBus(b.name, s.x, s.y, s.width); });
    byRole('wt_trafo').forEach((t) => {
        const hv = at.get(t.hv_bus);
        const cx = hv.x + BUS_W / 2;
        const lvY = hv.y - 170;
        putBus(t.lv_bus, hv.x, lvY);
        put(t.name, cx - tw / 2, lvY + BUS_H + (170 - BUS_H - th) / 2, tw, th, true);
        lead(t.name, t.hv_bus, true, cx);
        lead(t.name, t.lv_bus, false, cx);
        const g = byRole('wt').find((x) => x.bus === t.lv_bus);
        if (!g) return;
        put(g.name, cx - size.gen[0] / 2, lvY - 70 - size.gen[1], ...size.gen, true);
        lead(g.name, t.lv_bus, true, cx);
    });
    arrayLines.forEach((l) => {
        const r = farm.routes.get(l);
        out.lines.push({ name: l.name, from: l.from, to: l.to, exit: r.exit, entry: r.entry, points: r.points, open: l.normally_open });
    });

    // ---- offshore substations: the transformers of a circuit stand above each other and share the export busbar
    const right = Math.max(...arrayBuses.map((b) => at.get(b.name).x + at.get(b.name).w));
    const exportBuses = byRole('export_bus');
    const offshore = byRole('offshore_trafo');
    exportBuses.forEach((b) => {
        const own = offshore.filter((t) => t.hv_bus === b.name).sort((s, t) => at.get(s.lv_bus).y - at.get(t.lv_bus).y);
        if (!own.length) return;
        const cx = at.get(own[0].lv_bus).x + at.get(own[0].lv_bus).w / 2;
        const y = farm.positions.get(own[0].lv_bus).y;
        const end = own.length > 1 ? right + 40 + LANE * (own.length - 1) : cx + BUS_W / 2;
        putBus(b.name, cx - BUS_W / 2, y, Math.max(end - cx + BUS_W / 2, BUS_W));
        own.forEach((t, i) => {
            const low = at.get(t.lv_bus);
            const top = low.y - GAP - th;
            put(t.name, cx - tw / 2, top, tw, th);
            // the first one stands below its busbar, the others lead around the ones above them
            const lane = right + 40 + LANE * (i - 1);
            lead(t.name, b.name, true, i ? lane : cx, i ? [[cx, top - 25], [lane, top - 25]] : []);
            lead(t.name, t.lv_bus, false, cx);
        });
    });
    /** Hangs an element with one connection above or below a busbar, centred at x. */
    const hang = (e, busName, x, [w, h], above, turned = false) => {
        const b = at.get(busName);
        put(e.name, x - w / 2, above ? b.y - GAP - h : b.y + BUS_H + GAP, w, h, turned);
        // the connection of a symbol is at its top; turned by 180 degrees it faces a busbar below
        lead(e.name, busName, true, x);
    };
    byRole('reactor_off').forEach((r) => hang(r, r.bus, at.get(r.bus).x + 50, size.reactor, true, true));

    // ---- export circuits, from the offshore substation to the shore
    const chain = [...byRole('sea_line'), ...byRole('landfall_line').filter((e) => !isBus(e)), ...byRole('land_line')];
    const incoming = [];
    const startX = Math.max(...exportBuses.map((b) => at.get(b.name).x + at.get(b.name).w)) + STEP - BUS_W;
    const shore = byRole('onshore_hv_bus')[0] || byRole('poc_bus')[0];
    const poc = byRole('poc_bus')[0];
    let farRight = startX;
    exportBuses.forEach((b) => {
        const { y } = at.get(b.name);
        let here = b.name;
        let x = startX;
        const used = new Set();
        for (;;) {
            const next = chain.find((l) => !used.has(l.name) && (l.busFrom === here || l.busTo === here));
            if (!next) break;
            used.add(next.name);
            const there = next.busFrom === here ? next.busTo : next.busFrom;
            if (there === shore.name || there === poc.name) {
                incoming.push({ line: next, from: here, y });
                break;
            }
            putBus(there, x, y);
            pushLine(next, here, there, [1, 0.5], [0, 0.5], [[(at.get(here).x + at.get(here).w + x) / 2, y + BUS_H / 2]]);
            farRight = Math.max(farRight, x + BUS_W);
            here = there;
            x += STEP;
        }
        const trafo = byRole('onshore_trafo').find((t) => t.lv_bus === here);
        if (trafo) incoming.push({ trafo, from: here, y });
        byRole('reactor_on').filter((r) => r.bus === here).forEach((r) => hang(r, here, at.get(here).x + 60, size.reactor, false));
        byRole('statcom').filter((s) => s.bus === here).forEach((s) => hang(s, here, at.get(here).x + BUS_W - 60, size.statcom, false));
    });
    function pushLine(line, a, b, exit, entry, points) {
        out.lines.push(line.busFrom === a
            ? { name: line.name, from: a, to: b, exit, entry, points, open: line.in_service === 'false' }
            : { name: line.name, from: b, to: a, exit: entry, entry: exit, points: [...points].reverse(), open: line.in_service === 'false' });
    }

    // ---- the busbar on shore, above all circuits; what hangs on it stands to the right of their lanes
    const top = Math.min(...[...at.values()].map((b) => b.y));
    const y = top - 620;
    const x0 = farRight + 160;
    const onShore = [...byRole('reactor_on').filter((r) => r.bus === shore.name), ...byRole('statcom_trafo').filter((t) => t.hv_bus === shore.name)];
    const width = Math.max(BUS_W, LANE * (incoming.length + 1) + SLOT * onShore.length);
    putBus(shore.name, x0, y, width);
    incoming.sort((a, b) => a.y - b.y).forEach(({ line, trafo, from }, i) => {
        const lane = x0 + LANE * (i + 1);
        const b = at.get(from);
        if (line) {
            pushLine(line, from, shore.name, [1, 0.5], [(lane - x0) / width, 1], [[lane, b.y + BUS_H / 2]]);
            return;
        }
        const cx = b.x + BUS_W / 2;
        const head = b.y - GAP - th;
        put(trafo.name, cx - tw / 2, head, tw, th);
        lead(trafo.name, shore.name, true, lane, [[cx, head - 25], [lane, head - 25]]);
        lead(trafo.name, from, false, cx);
    });
    onShore.forEach((e, i) => {
        const x = x0 + LANE * (incoming.length + 1) + SLOT * (i + 0.5);
        if (baseType(e.typ) !== 'Transformer') {
            hang(e, shore.name, x, size.reactor, false);
            return;
        }
        put(e.name, x - tw / 2, y + BUS_H + GAP, tw, th);
        const low = y + BUS_H + 2 * GAP + th;
        putBus(e.lv_bus, x - 60, low, 120);
        lead(e.name, shore.name, true, x);
        lead(e.name, e.lv_bus, false, x);
        byRole('statcom').filter((s) => s.bus === e.lv_bus).forEach((s) => hang(s, e.lv_bus, x, size.statcom, false));
    });
    byRole('filter').forEach((f, i) => hang(f, f.bus, at.get(f.bus)?.x + 90 + 60 * i, size.capacitor, true, true));

    // ---- the grid
    if (poc !== shore) {
        putBus(poc.name, x0 + width + STEP - BUS_W, y);
        const [a, b] = [at.get(shore.name), at.get(poc.name)];
        byRole('grid_line').forEach((l, i) => {
            if (!i) {
                pushLine(l, shore.name, poc.name, [1, 0.5], [0, 0.5], [[(a.x + a.w + b.x) / 2, y + BUS_H / 2]]);
                return;
            }
            const up = y - 25 - 18 * (i - 1);
            pushLine(l, shore.name, poc.name, [1 - 14 * i / a.w, 0], [14 * i / b.w, 0], [[a.x + a.w - 14 * i, up], [b.x + 14 * i, up]]);
        });
    }
    byRole('grid').forEach((g) => { const b = at.get(g.bus); hang(g, g.bus, b.x + b.w - 70, size.grid, true, false); });
    // the grid symbol is not turned: its connection faces down
    out.leads.filter((l) => byRole('grid').some((g) => g.name === l.from)).forEach((l) => { l.top = false; });

    const placed = new Set([...out.vertices.map((v) => v.name), ...out.lines.map((l) => l.name)]);
    const missing = elements.filter((e) => !placed.has(e.name)).map((e) => e.name);
    if (missing.length) throw new Error(`No place on the diagram for ${missing.slice(0, 3).join(', ')}.`);
    return out;
}
