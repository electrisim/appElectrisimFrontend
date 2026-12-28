/**
 * Single line diagram of a microgrid: the connection point on top, below it one column of transformer and busbar for each
 * section, and under every busbar its battery, its feeders with their places one below the other, and its solar farms.
 * No DOM or mxGraph access; checked by scripts/microgrid-design.test.js.
 */
const BUS_H = 12;
const GAP = 45;
const SLOT = 330;            // width of a feeder or a plant
const BETWEEN = 190;         // from one busbar to the next, with the coupler between them
const STEP = 250;            // from place to place along a feeder
const PLACE_W = 230;

const baseType = (typ) => typ.replace(/\d+$/, '');

/**
 * network: { elements, hints } of the result; size: { trafo, grid, load, gen, battery, coupler } symbol sizes [width, height]
 * Returns { vertices: [{ name, x, y, w, h, turned }], leads: [{ from, to, top, points, entryX, exit }], lines: [{ name, from, to, exit, entry, points, open, labelAt }] }; labelAt: place of the text of a cable, from -1 to 1
 */
export function layoutMicrogrid(network, size) {
    const elements = Object.values(network.elements);
    const hint = (e) => network.hints[e.name] || {};
    const byRole = (role, more = {}) => elements.filter((e) => hint(e).role === role && Object.entries(more).every(([k, v]) => hint(e)[k] === v));
    const at = new Map();
    const out = { vertices: [], leads: [], lines: [] };
    const put = (name, x, y, [w, h], turned = false) => out.vertices.push({ name, x: x - w / 2, y, w, h, turned });
    const putBus = (name, x, y, w) => { at.set(name, { x: x - w / 2, y, w }); out.vertices.push({ name, x: x - w / 2, y, w, h: BUS_H, turned: false }); };
    const share = (bus, x) => (x - at.get(bus).x) / at.get(bus).w;
    const lead = (from, to, top, x, exit) => out.leads.push({ from, to, top, points: [], entryX: share(to, x), ...(exit ? { exit } : {}) });
    /** An element with one connection, below a busbar. */
    const hang = (e, x, box) => { put(e.name, x, at.get(e.bus).y + BUS_H + GAP, box); lead(e.name, e.bus, true, x); };
    const cable = (e, x) => out.lines.push({ name: e.name, from: e.busFrom, to: e.busTo, exit: [share(e.busFrom, x), 1], entry: [share(e.busTo, x), 0], points: [], open: e.in_service === 'false', labelAt: 0.72 });

    const [pcc] = byRole('pcc');
    const bars = byRole('bar').sort((a, b) => hint(a).section - hint(b).section);
    const yBar = BUS_H + 2 * GAP + size.trafo[1];
    let left = 0;
    const columns = bars.map((bar) => {
        const section = { section: hint(bar).section };
        const feeders = [...new Set(byRole('place', section).map((p) => hint(p).feeder))].sort((a, b) => a - b);
        const plants = byRole('plant', section).sort((a, b) => hint(a).plant - hint(b).plant);
        const batteries = byRole('battery', section);
        const width = SLOT * Math.max(1, batteries.length + feeders.length + plants.length);
        const column = { bar, section, feeders, plants, batteries, x: left + width / 2, width };
        left += width + BETWEEN;
        return column;
    });
    const right = left - BETWEEN;
    putBus(pcc.name, right / 2, 0, right);
    byRole('grid').forEach((e) => { put(e.name, right / 2, -GAP - size.grid[1], size.grid); lead(e.name, e.bus, false, right / 2); });

    columns.forEach(({ bar, section, feeders, plants, batteries, x, width }) => {
        putBus(bar.name, x, yBar, width);
        byRole('trafo', section).forEach((t) => { put(t.name, x, BUS_H + GAP, size.trafo); lead(t.name, t.hv_bus, true, x); lead(t.name, t.lv_bus, false, x); });
        let slot = x - width / 2 + SLOT / 2;
        batteries.forEach((e) => { hang(e, slot, size.battery); slot += SLOT; });
        feeders.forEach((feeder) => {
            byRole('place', { ...section, feeder }).sort((a, b) => hint(a).order - hint(b).order).forEach((bus, i) => {
                putBus(bus.name, slot, yBar + STEP * (i + 0.75), PLACE_W);
                byRole('feeder').filter((l) => l.busTo === bus.name).forEach((l) => cable(l, slot));
                byRole('load').filter((l) => l.bus === bus.name).forEach((l) => hang(l, slot - PLACE_W / 2 + 30, size.load));
                byRole('roof').filter((l) => l.bus === bus.name).forEach((l) => hang(l, slot + PLACE_W / 2 - 30, size.gen));
            });
            slot += SLOT;
        });
        plants.forEach((bus) => {
            putBus(bus.name, slot, yBar + STEP * 0.75, PLACE_W * 0.6);
            byRole('plant_line').filter((l) => l.busTo === bus.name).forEach((l) => cable(l, slot));
            [...byRole('solar'), ...byRole('gen')].filter((e) => e.bus === bus.name).forEach((e) => hang(e, slot, size.gen));
            slot += SLOT;
        });
    });
    byRole('coupler').forEach((e) => {
        const [a, b] = [at.get(e.bus), at.get(e.element)];
        const x = (a.x + a.w + b.x) / 2;
        put(e.name, x, yBar + BUS_H / 2 - size.coupler[1] / 2, size.coupler);
        out.leads.push({ from: e.name, to: e.bus, top: true, points: [], entryX: 1, exit: [0, 0.5] }, { from: e.name, to: e.element, top: false, points: [], entryX: 0, exit: [1, 0.5] });
    });

    const placed = new Set([...out.vertices, ...out.lines].map((v) => v.name));
    const missing = elements.filter((e) => !placed.has(e.name)).map((e) => `${baseType(e.typ)} ${e.userFriendlyName}`);
    if (missing.length) throw new Error(`No place on the diagram for ${missing.slice(0, 3).join(', ')}.`);
    return out;
}
