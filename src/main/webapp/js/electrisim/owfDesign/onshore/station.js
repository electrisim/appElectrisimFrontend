/**
 * Onshore substation of the Offshore Wind Farm Design: the whole station for a design on its plot. Takes the arrangement that fits the plot with the least ground,
 * applies what the user moved, and checks the result. No DOM access; scripts/owf-onshore-station.test.js.
 */
import { STATION_DEFAULTS } from '../designModel.js?v=eefacab19e';
import { FENCE, sound } from './sizes.js?v=e2182ef40d';
import { BAY_NAMES, apart, compose, extent, ringOf, stationNeeds, takenGround, yardZones } from './compose.js?v=55e7b014cd';
import { lengthOf, stationDetails } from './details.js?v=eb49d1aa53';
import { fitOnPlot, inLayout, onSite, ringArea, shareOutside, toLatLng, toSite, touches } from './place.js?v=4950881f96';

/** What the user can choose for the arrangement; the other settings are in STATION_DEFAULTS. */
export const ARRANGEMENTS = {
    auto: 'Automatic: least ground', 'down-square': 'Bays on one side, compact', 'down-wide': 'Bays on one side, wide', 'down-long': 'Bays on one side, narrow', 'up-square': 'Bays on both sides, compact', 'up-wide': 'Bays on both sides, wide', 'up-long': 'Bays on both sides, narrow'
};
const SWITCHGEAR = { air: 'air-insulated', gas: 'gas-insulated' };
const fmt = (v, d = 0) => v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });

function moved(layout, du, dv) {
    layout.blocks.forEach((b) => { b.u += du; b.v += dv; b.bays?.forEach((x) => { x.u += du; }); });
    layout.yards.forEach((y) => { y.left += du; y.right += du; y.v += dv; y.bays.forEach((x) => { x.u += du; }); });
    layout.strips.forEach((s) => { s.v += dv; });
    return layout;
}

const fenceOf = (layout, ringRoad) => ringOf(takenGround(layout).reduce((s, { rect: r }) => [Math.min(s[0], r[0]), Math.min(s[1], r[1]), Math.max(s[2], r[2]), Math.max(s[3], r[3])], [Infinity, Infinity, -Infinity, -Infinity]), layout.road.way, ringRoad).fence;

/** Layouts of one kind of switchgear that differ in their arrangement, each on its best place. */
function tryAll(need, s, kinds, ground) {
    const list = s.arrangement !== 'auto' && ARRANGEMENTS[s.arrangement] ? [s.arrangement] : Object.keys(ARRANGEMENTS).slice(1);
    const out = [];
    const seen = new Set();
    list.forEach((name) => {
        const [gridSide, shape] = name.split('-');
        if (need.hvdc) [false, true].forEach((dcTurn) => out.push({ name, gridSide, shape, dcTurn }));
        else out.push({ name, gridSide, shape });
    });
    return out.map((o) => {
        const layout = compose(need, { ...kinds, gridSide: o.gridSide, shape: o.shape, dcTurn: o.dcTurn, bayMain: s.bay_main, bayExport: s.bay_export });
        const f = fenceOf(layout, s.ring_road);
        const [w, h] = [f[2] - f[0], f[3] - f[1]];
        const key = `${Math.round(w)}|${Math.round(h)}|${layout.options.gridSide}`;
        if (seen.has(key)) return null;
        seen.add(key);
        moved(layout, -(f[0] + f[2]) / 2, -(f[1] + f[3]) / 2);
        const pose = ground.fit([w, h], layout.options.gridSide);
        return { ...kinds, arrangement: o.name, layout, w, h, ha: w * h / 10000, pose, fits: pose.fits, outside: pose.outside };
    }).filter(Boolean);
}
const better = (a, b) => (a.fits !== b.fits ? a.fits : a.fits && a.pose.clear !== b.pose.clear ? a.pose.clear : a.fits ? a.ha < b.ha - 0.005 : a.outside * a.ha < b.outside * b.ha - 0.005);

/** The best layout of one kind of switchgear; the last ones are kept, because moving something changes nothing of the choice. */
const kept = new Map();
function bestOf(need, s, kinds, ground, place) {
    const key = JSON.stringify([need, kinds, s.arrangement, s.bay_main, s.bay_export, s.ring_road, s.setback, ground.origin, ground.ring, ground.toLand, ground.toGrid, (place.homes || []).length, ground.avoid.map((o) => o.pts)]);
    if (!kept.has(key)) {
        if (kept.size > 11) kept.delete(kept.keys().next().value);
        kept.set(key, tryAll(need, s, kinds, ground).reduce((a, b) => (better(b, a) ? b : a)));
    }
    return kept.get(key);
}

const good = (x) => x.fits && x.pose.clear !== false;
/** The kinds of switchgear the settings allow, open-air equipment first: it costs less. */
function kindsOf(need, s) {
    const twice = !need.direct && !need.hvdc;
    return [['air', 'air'], ...(twice ? [['air', 'gas']] : []), ['gas', 'air'], ...(twice ? [['gas', 'gas']] : [])].map(([main, exp]) => ({ main, export: exp }))
        .filter((k) => (s.main === 'auto' || k.main === s.main) && (!twice || s.export === 'auto' || k.export === s.export));
}
/** The first of them that fits the plot and keeps clear of power lines, or the one with the least trouble. missed: what did not fit before it. */
function chosenOf(need, s, ground, place) {
    let least = null;
    const missed = [];
    for (const kinds of kindsOf(need, s)) {
        const best = bestOf(need, s, kinds, ground, place);
        if (!ground.ring || good(best)) return { best, missed };
        missed.push(best);
        if (!least || better(best, least)) least = best;
    }
    return { best: least, missed: missed.filter((x) => x !== least), none: true };
}

/** The side of the layout that looks at a place of the site. */
function sideTo(point, pose) {
    const [u, v] = inLayout(point, pose);
    return Math.abs(u) > Math.abs(v) ? (u > 0 ? 'right' : 'left') : v > 0 ? 'top' : 'bottom';
}

/** What the plan needs to know about the place: origin is the onshore substation on the map. */
export function groundOf({ node, plot = null, land = null, grid = null, homes = null, lines = [], zones = [] }, setback = 5) {
    const origin = [node.lat, node.lng];
    const site = (p) => (p ? toSite(p, origin) : null);
    const ring = plot?.outline?.length > 2 ? plot.outline.map(site) : null;
    if (ring && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1]) ring.pop();
    const houses = (homes || []).map((h) => h.map(site));
    const middles = houses.map((h) => [0, 1].map((k) => h.reduce((s, p) => s + p[k], 0) / h.length));
    const [toLand, toGrid] = [site(land), site(grid)];
    const power = lines.map((l) => ({ ...l, pts: l.coords.map(site), half: laneHalf(l) }));
    const avoid = [...power, ...zones.map((z) => ({ pts: z.map(site), half: 0, closed: true }))];
    const facing = (p) => (p && Math.hypot(...p) > 1 ? p : undefined);
    return {
        origin, ring, houses, middles, toLand, toGrid, power, avoid,
        fit: (size, gridSide) => {
            const toward = { down: facing(toLand) || (facing(toGrid) && gridSide === 'up' ? [-toGrid[0], -toGrid[1]] : undefined), up: gridSide === 'up' ? facing(toGrid) : undefined };
            if (ring) return fitOnPlot(ring, size, { setback, toward, houses: middles, avoid });
            const [x, y] = toward.down || (toward.up ? [-toward.up[0], -toward.up[1]] : [0, -1]);
            return { x: 0, y: 0, angle: Math.round(Math.atan2(y, x) * 180 / Math.PI + 90), fits: true, clear: true, outside: 0 };
        }
    };
}

/** Half the lane of a line in metres: 70 m in all for an overhead line of 400 kV, 50 m at 220 kV; 5 m on both sides of a cable. */
export const laneHalf = ({ kv, cable }) => (cable ? 5 : kv >= 300 ? 35 : 25);

const cleanTurn = (t) => ((Math.round(t / 90) * 90) % 360 + 360) % 360;

/** Sources of sound of the station on the site: [{ x, y, power, name }]. */
export function soundSources(layout, pose, quiet) {
    return layout.blocks.flatMap((b) => {
        const power = { trafo: () => sound.trafo(b.mva, quiet), reactor: () => sound.reactor(b.mvar, quiet), filterReactor: () => sound.reactor(b.mvar, quiet), statcom: () => sound.statcom(quiet), filter: () => sound.filter(quiet), converter: () => sound.converter(quiet) }[b.kind]?.();
        if (!power) return [];
        const [x, y] = onSite([b.u, b.v], pose);
        return [{ x, y, power, name: b.name }];
    });
}
/** Sound pressure in dB(A): half space, 2 dB per km taken by the air, no screening and no ground effect: on the safe side. */
export const soundAt = (sources, x, y) => 10 * Math.log10(sources.reduce((s, q) => { const r = Math.max(3, Math.hypot(q.x - x, q.y - y)); return s + 10 ** ((q.power - 20 * Math.log10(r) - 8 - 0.002 * r) / 10); }, 0) || 1e-9);

/** The line around the station where the sound has fallen to a level. */
export function soundLine(sources, level, n = 72) {
    if (!sources.length) return null;
    const total = sources.reduce((s, q) => s + 10 ** (q.power / 10), 0);
    const mid = [0, 1].map((k) => sources.reduce((s, q) => s + (k ? q.y : q.x) * 10 ** (q.power / 10), 0) / total);
    return Array.from({ length: n }, (_, i) => {
        const a = 2 * Math.PI * i / n;
        let [near, far] = [5, 6000];
        for (let k = 0; k < 24; k++) { const r = (near + far) / 2; if (soundAt(sources, mid[0] + r * Math.cos(a), mid[1] + r * Math.sin(a)) > level) near = r; else far = r; }
        return [mid[0] + near * Math.cos(a), mid[1] + near * Math.sin(a)];
    });
}

/**
 * The station for a design. place: { node: { lat, lng }, plot, land: [lat, lng] the export cables come from, grid: [lat, lng], homes: outlines [[lat, lng], ...] };
 * settings: see STATION_DEFAULTS; pose: a place the user is just dragging it to.
 */
export function buildStation(result, request, place, settings = {}) {
    const s = { ...STATION_DEFAULTS, ...settings };
    const need = stationNeeds(result, request);
    const setback = Number(s.setback) || 0;
    const ground = groundOf(place, setback);
    const { best, missed, none } = chosenOf(need, s, ground, place);
    const layout = structuredClone(best.layout);
    const own = s.place && s.place.key === placeKey(place) ? s.place : null;
    const pose = own ? { x: own.x, y: own.y, angle: own.angle } : { x: best.pose.x, y: best.pose.y, angle: best.pose.angle };

    // what the user moved
    let changes = 0;
    Object.entries(s.moves || {}).forEach(([id, m]) => {
        const b = layout.blocks.find((x) => x.id === id);
        const y = layout.yards.find((x) => x.id === id);
        const [du, dv] = [Number(m.du) || 0, Number(m.dv) || 0];
        if (b) {
            b.u += du;
            b.v += dv;
            b.turn = cleanTurn(b.turn + (Number(m.turn) || 0));
            b.bays?.forEach((x) => { x.u += du; });
            b.moved = true;
            changes++;
        } else if (y) {
            y.left += du;
            y.right += du;
            y.v += dv;
            y.bays.forEach((x) => { x.u += du; });
            y.moved = true;
            changes++;
        }
    });

    const exits = { land: ground.toLand && Math.hypot(...ground.toLand) > 1 ? sideTo(ground.toLand, pose) : null, grid: ground.toGrid && Math.hypot(...ground.toGrid) > 1 ? sideTo(ground.toGrid, pose) : null };
    const details = stationDetails(layout, { exits, access: s.access === 'auto' ? null : s.access, ringRoad: s.ring_road });
    const { fence } = details;
    const [w, h] = [fence[2] - fence[0], fence[3] - fence[1]];
    const wide = [fence[0] - setback, fence[1] - setback, fence[2] + setback, fence[3] + setback];
    const outside = shareOutside(wide, pose, ground.ring);
    const plotHa = ground.ring ? ringArea(ground.ring) / 10000 : null;
    const sources = soundSources(layout, pose, s.quiet);
    const levels = ground.middles.map(([x, y], i) => ({ i, x, y, level: soundAt(sources, x, y), distance: Math.min(...layout.blocks.map((b) => { const [a, c] = onSite([b.u, b.v], pose); return Math.hypot(a - x, c - y); })) })).sort((a, b) => b.level - a.level);
    const station = {
        need, settings: s, layout, details, pose, own: !!own, changes, origin: ground.origin, ring: ground.ring, houses: ground.houses, known: !!place.homes, power: ground.power, lanes: ground.power.filter((l) => touches(fence, { ...l, pts: l.pts.map((p) => inLayout(p, pose)) })), plot: place.plot || null, exits, size: { w, h, ha: w * h / 10000 }, plotHa, setback, outside,
        arrangement: best.arrangement, kinds: { main: best.main, export: best.export }, missed: none ? [] : missed, sources, levels, limit: Number(s.noise_limit) || 40, fits: outside === 0
    };
    station.checks = stationChecks(station);
    station.equipment = stationEquipment(station);
    return station;
}

/** A place the user chose belongs to one position of the marker on the map. */
export const placeKey = ({ node }) => `${node.lat.toFixed(5)},${node.lng.toFixed(5)}`;

/** Area inside the fence of the smallest arrangement, in hectares, without a plot. */
export function stationArea(result, request, settings = {}) {
    const s = { ...STATION_DEFAULTS, ...settings, place: null };
    const nowhere = { node: { lat: 0, lng: 0 } };
    return chosenOf(stationNeeds(result, request), s, groundOf(nowhere, 0), nowhere).best.ha;
}

/** The four kinds of switchgear side by side: how much ground each needs, and whether it fits. */
export function compareSwitchgear(result, request, place, settings = {}) {
    const s = { ...STATION_DEFAULTS, ...settings };
    const need = stationNeeds(result, request);
    const ground = groundOf(place, Number(s.setback) || 0);
    const twice = !need.direct && !need.hvdc;
    const now = chosenOf(need, s, ground, place).best;
    return kindsOf(need, { main: 'auto', export: 'auto' }).map(({ main, export: exp }) => {
        const best = bestOf(need, s, { main, export: exp }, ground, place);
        return { main, export: exp, name: twice ? `${need.kvGrid} kV ${SWITCHGEAR[main]}, ${need.kvExport} kV ${SWITCHGEAR[exp]}` : `${need.kvGrid} kV ${SWITCHGEAR[main]}`, w: best.w, h: best.h, ha: best.ha, fits: best.fits, clear: best.pose.clear !== false, chosen: main === now.main && (!twice || exp === now.export) };
    });
}

/** Does a line run over the plot? */
const near = (l, ring) => l.pts.some((p, i) => i && ring.some((q, k) => { const r = ring[(k + 1) % ring.length]; const o = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])); return o(l.pts[i - 1], p, q) !== o(l.pts[i - 1], p, r) && o(q, r, l.pts[i - 1]) !== o(q, r, p); }));

/** What to look at: [{ status: 'pass', 'review' or 'fail', title, text }]. */
export function stationChecks(st) {
    const { layout, details, need } = st;
    const out = [];
    const add = (status, title, text) => out.push({ status, title, text });
    const { w, h, ha } = st.size;
    const need2 = `The fence is ${fmt(w)} × ${fmt(h)} m, ${fmt(ha, 1)} ha`;
    if (!st.ring) add('review', 'Plot', `${need2}. No plot is chosen, so it cannot be checked whether it fits. Choose or draw one in the step "Cable routes".`);
    else if (st.outside) add('fail', 'Plot', `${need2}. About ${fmt(Math.max(0.01, st.outside * (w + 2 * st.setback) * (h + 2 * st.setback) / 10000), 2)} ha of it${st.setback ? `, with ${fmt(st.setback)} m to the border,` : ''} lie outside the plot of ${fmt(st.plotHa, 1)} ha. Move or turn it, take another arrangement or gas-insulated switchgear, or a larger plot.`);
    else add('pass', 'Plot', `${need2}. It stands on the plot of ${fmt(st.plotHa, 1)} ha with at least ${fmt(st.setback)} m to the border.`);

    if (st.missed.length) {
        const line = st.missed.some((x) => x.fits);
        add('review', 'Switchgear', `Air-insulated switchgear at every voltage needs ${fmt(st.missed[0].ha, 1)} ha and does not fit ${line ? 'on the plot beside the power line' : 'on the plot'}. Taken instead: ${stationFacts(st).switchgear}. Gas-insulated bays cost more: check the unit prices of the bays in the step "Soil and costs".`);
    }
    if (st.lanes.length) add('fail', 'Power lines', `${st.lanes.map((l) => `The ${l.planned ? 'planned ' : ''}${fmt(l.kv)} kV ${l.cable ? 'cable' : 'overhead line'}`).join(' and ')} on the map run${st.lanes.length === 1 ? 's' : ''} over the station or closer than ${fmt(Math.max(...st.lanes.map((l) => l.half)))} m. Move or turn the station, take gas-insulated switchgear, which needs less ground, or another plot.`);
    else if (st.ring && st.power.some((l) => near(l, st.ring))) add('pass', 'Power lines', `The ${[...new Set(st.power.filter((l) => near(l, st.ring)).map((l) => `${fmt(l.kv)} kV ${l.cable ? 'cable' : 'line'}`))].join(' and ')} on the plot keeps its lane of ${fmt(2 * Math.max(...st.power.filter((l) => near(l, st.ring)).map((l) => l.half)))} m.`);

    const zones = takenGround(layout);
    const clash = new Set();
    zones.forEach((a, i) => zones.slice(i + 1).forEach((b) => { if (a.id !== b.id && !apart(a.rect, b.rect, -0.4)) clash.add([a.id, b.id].sort().join('|')); }));
    const nameOf = (id) => layout.blocks.find((b) => b.id === id)?.name || yardName(layout.yards.find((y) => y.id === id), need);
    if (clash.size) add('fail', 'Room between the equipment', `These stand in each other: ${[...clash].map((k) => k.split('|').map(nameOf).join(' and ')).join('; ')}.`);
    const onRoad = layout.blocks.filter((b) => details.roads.some((r) => ['way', 'access'].includes(r.kind) && !apart(extent(b), r.rect, -0.3)));
    if (onRoad.length) add('fail', 'Roads', `On a road: ${onRoad.map((b) => b.name).join(', ')}.`);
    if (!clash.size && !onRoad.length) add('pass', 'Room and roads', `Nothing overlaps. The way for the transformers is ${layout.road.way} m wide, and ${layout.road.stand} m in front of them.`);

    const open = details.fire.filter((f) => !f.wall);
    const walls = details.fire.filter((f) => f.wall && !f.building);
    const walled = details.fire.filter((f) => f.building);
    if (open.length) add('fail', 'Fire distances', `Too close for a fire wall: ${open.map((f) => `${f.a} and ${f.b}, ${fmt(f.gap, 1)} m`).join('; ')}.`);
    else add(walled.length ? 'review' : 'pass', 'Fire distances', details.fire.length ? [walls.length ? `Fire walls stand between ${walls.map((f) => `${f.a} and ${f.b} (${fmt(f.gap, 1)} m instead of ${fmt(f.need, 1)} m)`).join('; ')}.` : '', walled.length ? `The building's wall must be a fire wall at: ${walled.map((f) => `${f.a} and ${f.b === 'its building' ? f.b : f.b} (${fmt(f.gap, 1)} m)`).join('; ')}.` : ''].filter(Boolean).join(' ')
        : 'Every oil-filled unit stands as far from the others as the guide asks for.');

    if (st.levels.length) {
        const [top] = st.levels;
        const over = st.levels.filter((l) => l.level > st.limit);
        add(over.length ? 'review' : 'pass', 'Sound at the houses', `${fmt(top.level, 0)} dB(A) at the house with the most, ${fmt(top.distance)} m from the nearest equipment, against ${fmt(st.limit)} dB(A). ` +
            (over.length ? `${over.length} house${over.length > 1 ? 's are' : ' is'} above it. ${st.settings.quiet ? 'Move the station away, or plan noise barriers.' : 'Low-noise equipment with enclosures helps: tick it on the right.'}` : 'An estimate without screening, on the safe side.'));
    }
    else if (st.known) add('pass', 'Sound at the houses', 'The land register has no house within 1.2 km.');
    const line = (st.plot?.power || []).filter((p) => p.kind !== 'station');
    if (line.length) add('review', 'Permits on the plot', `There is a building permit for a power line or cable on this plot: ${[...new Set(line.map((p) => p.name.replace(/[\s…”„"'\-–]+$/, '')))].slice(0, 2).join('; ')}. ${st.power.length ? 'Compare it with the lines on the plan.' : 'Keep its lane free.'}`);
    if (need.direct) add('review', 'Connection', 'The export voltage is the grid voltage: the busbars go on to the substation of the grid operator, which has to be next to this station.');
    return out;
}

export const yardName = (y, need) => (y ? `Switchyard ${y.kv} kV${y.circuit !== undefined && need.circuits > 1 ? `, circuit ${y.circuit + 1}` : ''}` : '');

/** The equipment with its size and place: [{ id, name, rating, w, h, z, u, v, lat, lng, turn, moved }]. */
export function stationEquipment(st) {
    const { layout, pose, origin, need } = st;
    const at = (u, v) => { const [lat, lng] = toLatLng(onSite([u, v], pose), origin); return { u, v, lat, lng }; };
    const rows = layout.yards.map((y) => {
        const zones = yardZones(y);
        const r = zones.reduce((s, z) => [Math.min(s[0], z[0]), Math.min(s[1], z[1]), Math.max(s[2], z[2]), Math.max(s[3], z[3])], [Infinity, Infinity, -Infinity, -Infinity]);
        const kinds = {};
        y.bays.forEach((b) => { kinds[b.kind] = (kinds[b.kind] || 0) + 1; });
        return { id: y.id, name: yardName(y, need), kind: 'yard', rating: `${y.double ? 'double busbar' : 'single busbar'}, ${Object.entries(kinds).map(([k, c]) => `${c} × ${BAY_NAMES[k].toLowerCase().replace('statcom', 'STATCOM')}`).join(', ')}; bays ${fmt(y.a.bay, 1)} m wide`,
            short: `${y.double ? 'double busbar' : 'single busbar'}, ${y.bays.filter((b) => b.kind !== 'reserve').length} bays, ${fmt(y.a.bay, 1)} m wide`,
            w: r[2] - r[0], h: r[3] - r[1], z: y.bays.some((b) => (b.kind === 'grid' && need.gridLine === 'overhead') || (b.kind === 'cable' && need.landLine === 'overhead')) ? y.a.top : y.a.bus, ...at((r[0] + r[2]) / 2, (r[1] + r[3]) / 2), turn: 0, moved: !!y.moved };
    });
    const rank = ['hall', 'trafo', 'converter', 'reactor', 'statcom', 'filter', 'filterReactor', 'service'];
    const blocks = [...layout.blocks].sort((a, b) => rank.indexOf(a.kind) - rank.indexOf(b.kind) || a.id.localeCompare(b.id));
    return [...rows, ...blocks.map((b) => ({ id: b.id, name: b.name, kind: b.kind, rating: [b.rating, b.oil ? `about ${b.oil} m³ of oil` : ''].filter(Boolean).join('; '), w: b.w, h: b.h, z: b.z || Math.max(0, ...(b.kind === 'service' ? [b.size.control.z] : [0])), ...at(b.u, b.v), turn: b.turn, moved: !!b.moved }))];
}

/** Facts for texts and reports. */
export function stationFacts(st) {
    const { layout, details, need, size } = st;
    const paved = (details.ring ? 2 * layout.road.way * (details.ring[2] - details.ring[0] + details.ring[3] - details.ring[1]) : 0) + details.roads.filter((r) => ['way', 'service'].includes(r.kind)).reduce((s, r) => s + (r.rect[2] - r.rect[0]) * (r.rect[3] - r.rect[1]), 0);
    const built = layout.blocks.reduce((s, b) => { const r = extent(b); return s + (r[2] - r[0]) * (r[3] - r[1]); }, 0);
    return {
        ha: size.ha, w: size.w, h: size.h, fenceM: 2 * (size.w + size.h), fenceZ: FENCE, pavedM2: paved, builtM2: built, masts: details.masts.length, mastZ: details.masts.length ? Math.max(...details.masts.map((m) => m.z)) : 0,
        highest: Math.max(...layout.blocks.map((b) => b.z || 0), ...layout.yards.map((y) => y.a.bus)), innerCableM: details.ground.reduce((s, c) => s + lengthOf(c.pts), 0), walls: details.walls.length,
        switchgear: need.direct || need.hvdc ? `${need.kvGrid} kV ${SWITCHGEAR[st.kinds.main]}` : `${need.kvGrid} kV ${SWITCHGEAR[st.kinds.main]}, ${need.kvExport} kV ${SWITCHGEAR[st.kinds.export]}`, haPerGw: size.ha / need.mw * 1000
    };
}

/** The station for the Word and Excel reports: { text, checks, tables }. */
export function stationReport(st) {
    const f = stationFacts(st);
    const { need, details, plot } = st;
    const where = plot ? (plot.drawn ? 'the area that was drawn for it' : `plot ${plot.region} ${plot.number}, ${plot.commune}`) : '';
    return {
        text: [
            `The onshore substation takes ${fmt(f.w)} × ${fmt(f.h)} m inside its fence, ${fmt(f.ha, 1)} ha${where ? `, on ${where}${st.plotHa ? ` with ${fmt(st.plotHa, 1)} ha` : ''}` : ''}. Switchgear: ${f.switchgear}. The highest equipment is ${fmt(f.highest, 1)} m high${f.masts ? `, the lightning masts ${fmt(f.mastZ)} m` : ''}.`,
            `The transformers stand at a road ${st.layout.road.stand} m wide, and the way to them is ${st.layout.road.way} m wide. ${details.walls.length ? `${details.walls.length === 1 ? 'One fire wall separates' : `${details.walls.length} fire walls separate`} oil-filled units that stand closer than 15.2 m or the smaller distance for their amount of oil. ` : ''}` +
                `${need.gridLine === 'overhead' ? (st.kinds.main === 'gas' ? 'The grid circuits leave the hall as cables and go over to the overhead line at its first tower.' : 'The grid circuits leave as overhead lines from gantries.') : need.direct ? 'The busbars go on to the substation of the grid operator.' : 'The grid circuits leave as cables in the ground.'}`,
            'The order and distances of the devices in a bay follow the published drawings of a 380 kV substation and are scaled for other voltages. Bay widths, clearances, fire distances and roads follow the guide of the Polish transmission system operator. The sizes of the transformers, reactors, STATCOMs, filters and buildings are planning values. The layout shows that the equipment has room on the plot. It is not the detailed design of the substation.'
        ],
        checks: st.checks,
        tables: [
            { title: 'Equipment of the onshore substation', head: ['Equipment', 'Data', 'Length (m)', 'Width (m)', 'Height (m)', 'Latitude', 'Longitude'], digits: [null, null, 1, 1, 1, null, null], rows: st.equipment.map((e) => [e.name, e.short || e.rating, e.w, e.h, e.z || null, e.lat.toFixed(6), e.lng.toFixed(6)]) },
            { title: 'Ground of the onshore substation', head: ['Quantity', 'Value', 'Unit'], digits: [null, 'auto', null], rows: [['Inside the fence', f.ha, 'ha'], ...(st.plotHa ? [['Plot', st.plotHa, 'ha']] : []), ['Fence', Math.round(f.fenceM), 'm'], ['Roads', Math.round(f.pavedM2), 'm²'], ['Equipment and buildings', Math.round(f.builtM2), 'm²'], ['Highest equipment', f.highest, 'm'], ['Cables inside the station', Math.round(f.innerCableM), 'm']] }
        ]
    };
}
