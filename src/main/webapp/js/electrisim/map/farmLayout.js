/**
 * How a map with an offshore wind farm becomes a single line diagram: voltages, element positions and
 * cable routes on the drawing. No DOM or mxGraph access; checked by scripts/map-array-cables.test.js.
 */
import { TURBINE, SUBSTATION } from './arrayCables.js?v=f816c635ca';

const GRID = 'onshore_grid';
const BUS = 'bus';

export const COLUMN = 480;
export const ROW = 420;
const SLOT = 40; // distance between two cables that end at the same busbar

const num = (v, fallback) => (Number(v) > 0 ? Number(v) : fallback);

/** Voltage between the turbines: of the calculated cables, else of the array cable settings, else 66 kV. */
export function arrayVoltage(data) {
    const typed = (data.cables || []).find((c) => c.is_array && c.cable_type && Number(c.voltage_kv) > 0);
    return typed ? Number(typed.voltage_kv) : num(data.arrayCables?.settings?.voltage_kv, 66);
}

/** Export side voltage of an offshore substation. */
export const exportVoltage = (substation) => num(substation.hv_kv, 275);

/** Which busbar of an offshore substation a cable to `other` leaves from. */
export function usesExportSide(substation, other, arrayKv) {
    if (other.type === TURBINE) return false;
    if (other.type === SUBSTATION) return true;
    const kv = num(other.vn_kv, 110);
    if (Math.abs(kv - arrayKv) / arrayKv < 0.1) return false;
    return other.type === GRID || other.type === BUS ||
        Math.abs(kv - exportVoltage(substation)) <= Math.abs(kv - arrayKv);
}

/** Voltage of a map element at its cable to `other`. */
export function endVoltage(node, other, arrayKv = 66) {
    if (node.type === TURBINE) return arrayKv;
    if (node.type === SUBSTATION) return usesExportSide(node, other, arrayKv) ? exportVoltage(node) : arrayKv;
    return num(node.vn_kv, 110);
}

/** What the user should know before the model is drawn. */
export function modelWarnings(data) {
    const byId = new Map(data.nodes.map((n) => [n.id, n]));
    const kv = arrayVoltage(data);
    const name = (n) => n.name || n.id;
    const warnings = [];
    const joined = new Set();
    (data.cables || []).forEach((c) => {
        const [a, b] = [byId.get(c.from), byId.get(c.to)];
        if (!a || !b) return;
        joined.add(a.id).add(b.id);
        const [va, vb] = [endVoltage(a, b, kv), endVoltage(b, a, kv)];
        if (Math.abs(va - vb) / Math.max(va, vb) > 0.1) {
            warnings.push(`The cable ${name(a)} – ${name(b)} joins ${va} kV and ${vb} kV. Change the voltage of one end on the map.`);
        }
    });
    const isExport = (n, other) => n?.type === SUBSTATION && other && usesExportSide(n, other, kv);
    (data.cables || []).filter((c) => !c.cable_type).forEach((c) => {
        const [a, b] = [byId.get(c.from), byId.get(c.to)];
        if (isExport(a, b) || isExport(b, a)) {
            warnings.push(`The export cable ${name(a)} – ${name(b)} has no type, so it gets default data. Select it on the map to choose a type and the number of parallel cables.`);
        }
    });
    const loose = data.nodes.filter((n) => n.type === TURBINE && !joined.has(n.id));
    if (loose.length) {
        warnings.push(`${loose.length} wind turbine(s) without a cable: ${loose.slice(0, 5).map(name).join(', ')}${loose.length > 5 ? ' …' : ''}.`);
    }
    const grids = data.nodes.filter((n) => n.type === GRID);
    if (!grids.length) warnings.push('There is no external grid on the map. Load Flow needs one, or a slack generator.');
    else if (!grids.some((n) => joined.has(n.id))) warnings.push('The external grid has no cable.');
    return warnings;
}

/**
 * Positions and cable routes of a map with turbines and offshore substations: every string is a row that
 * ends at its substation on the right, branches are rows below, the two halves of a ring are neighbouring
 * rows with the open link at the left, and everything on shore stands to the right of the substations.
 * @param {number} stationDrop distance from the export busbar down to the array busbar of a substation
 * @returns {null | { positions: Map, stations: Map, routes: Map }} positions: id -> {x, y} of the busbar (the
 *   export busbar of a substation); stations: id -> {x, y, width} of its array busbar; routes: cable ->
 *   {exit: [fx, fy], entry: [fx, fy], points: [[x, y]]} from cable.from to cable.to
 */
export function layoutFarm(nodes, cables, { stationDrop, busW = 260, busH = 12, arrayKv = 66 }) {
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const type = (id) => byId.get(id)?.type;
    const turbines = nodes.filter((n) => n.type === TURBINE);
    const stations = nodes.filter((n) => n.type === SUBSTATION);
    if (!turbines.length || !stations.length) return null;
    const valid = cables.filter((c) => byId.has(c.from) && byId.has(c.to));
    const isFarm = (c) => [c.from, c.to].every((id) => type(id) === TURBINE || type(id) === SUBSTATION) &&
        !(type(c.from) === SUBSTATION && type(c.to) === SUBSTATION);

    // ---- strings as trees towards the substations
    const neighbours = new Map(nodes.map((n) => [n.id, []]));
    valid.filter((c) => isFarm(c) && !c.normally_open).forEach((c) => {
        neighbours.get(c.from).push([c.to, c]);
        neighbours.get(c.to).push([c.from, c]);
    });
    const children = new Map(nodes.map((n) => [n.id, []]));
    const seen = new Set(stations.map((s) => s.id));
    const treeCables = new Set();
    const grow = (starts) => {
        for (let i = 0; i < starts.length; i++) {
            const id = starts[i];
            neighbours.get(id).forEach(([other, cable]) => {
                if (seen.has(other)) return;
                seen.add(other);
                treeCables.add(cable);
                children.get(id).push([other, cable]);
                starts.push(other);
            });
        }
    };
    grow(stations.map((s) => s.id));
    const looseRoots = [];
    turbines.forEach((t) => {
        if (seen.has(t.id)) return;
        seen.add(t.id);
        looseRoots.push(t.id);
        grow([t.id]);
    });
    const height = new Map();
    const measure = (id) => {
        const h = 1 + Math.max(0, ...children.get(id).map(([c]) => measure(c)));
        height.set(id, h);
        return h;
    };
    [...stations.map((s) => s.id), ...looseRoots].forEach(measure);
    const maxDepth = Math.max(...stations.map((s) => height.get(s.id) - 2), ...looseRoots.map((id) => height.get(id) - 1), 0);

    const positions = new Map();
    const place = (id, depth, row, y0) => {
        positions.set(id, { x: (maxDepth - depth) * COLUMN, y: y0 + row * ROW });
        const kids = children.get(id).sort((a, b) => height.get(b[0]) - height.get(a[0]));
        let next = row + 1;
        kids.forEach(([kid], i) => { next = place(kid, depth + 1, i ? next : row, y0); });
        return next;
    };

    // ---- blocks, one per substation
    const extras = valid.filter((c) => isFarm(c) && !treeCables.has(c));
    const slotsOf = (id) => children.get(id).length + extras.filter((c) => c.from === id || c.to === id).length;
    const stationWidth = (id) => Math.max(busW, (slotsOf(id) + 1) * SLOT);
    const left = maxDepth * COLUMN + busW + 120;
    const widest = Math.max(...stations.map((s) => stationWidth(s.id)));
    const centre = left + widest / 2;
    const stationBuses = new Map();
    const slotX = (id, i) => {
        const b = stationBuses.get(id);
        return b.x + b.width * (i + 1) / (slotsOf(id) + 1);
    };
    let y0 = 0;
    stations.forEach((s) => {
        const width = stationWidth(s.id);
        stationBuses.set(s.id, { x: centre - width / 2, y: y0 - 60, width });
        positions.set(s.id, { x: centre - busW / 2, y: y0 - 60 - stationDrop });
        children.get(s.id).sort((a, b) => (a[1].string ?? 0) - (b[1].string ?? 0) ||
            byId.get(b[0]).lat - byId.get(a[0]).lat);
        let row = 0;
        children.get(s.id).forEach(([root]) => { row = place(root, 0, row, y0); });
        y0 += Math.max(row, 1) * ROW + 160;
    });
    let looseRow = 0;
    looseRoots.forEach((root) => { looseRow = place(root, 0, looseRow, y0); });
    y0 += looseRow * ROW;

    // ---- routes; written from a to b and turned when the cable runs the other way
    const routes = new Map();
    const mid = busH / 2;
    const route = (cable, a, exit, entry, points) => {
        routes.set(cable, cable.from === a ? { exit, entry, points } : { exit: entry, entry: exit, points: [...points].reverse() });
    };
    children.forEach((kids, id) => {
        const p = positions.get(id);
        kids.forEach(([kid, cable], i) => {
            const k = positions.get(kid);
            if (type(id) === SUBSTATION) {
                const x = slotX(id, i);
                const b = stationBuses.get(id);
                route(cable, kid, [1, 0.5], [(x - b.x) / b.width, 1], [[x, k.y + mid]]);
            } else if (i === 0) {
                route(cable, kid, [1, 0.5], [0, 0.5], [[(k.x + busW + p.x) / 2, p.y + mid]]);
            } else {
                const x = p.x + 30 * i;
                route(cable, kid, [1, 0.5], [30 * i / busW, 1], [[x, k.y + mid]]);
            }
        });
    });
    let lanes = 0;
    const slotsUsed = new Map();
    const below = 80;
    const detour = (cable) => { // under the elements of both rows and past the left end of the farm
        const [a, b] = [positions.get(cable.from), positions.get(cable.to)];
        const lane = -60 - 25 * lanes++;
        route(cable, cable.from, [20 / busW, 1], [20 / busW, 1],
            [[a.x + 20, a.y + below], [lane, a.y + below], [lane, b.y + below], [b.x + 20, b.y + below]]);
    };
    extras.forEach((cable) => {
        const station = [cable.from, cable.to].find((id) => type(id) === SUBSTATION);
        const [a, b] = [positions.get(cable.from), positions.get(cable.to)];
        if (station) {
            const turbine = cable.from === station ? cable.to : cable.from;
            const t = positions.get(turbine);
            const i = children.get(station).length + (slotsUsed.get(station) || 0);
            slotsUsed.set(station, (slotsUsed.get(station) || 0) + 1);
            const x = slotX(station, i);
            const s = stationBuses.get(station);
            route(cable, turbine, [1 - 20 / busW, 1], [(x - s.x) / s.width, 1],
                [[t.x + busW - 20, t.y + below], [x, t.y + below]]);
        } else if (Math.abs(a.y - b.y) === ROW && [cable.from, cable.to].every((id) => !children.get(id).length)) {
            const lane = Math.min(a.x, b.x) - 40;
            route(cable, cable.from, [0, 0.5], [0, 0.5], [[lane, a.y + mid], [lane, b.y + mid]]);
        } else detour(cable);
    });

    // ---- everything else, to the right of the substations in the order of the cables
    const outside = valid.filter((c) => !isFarm(c));
    const others = nodes.filter((n) => n.type !== TURBINE && n.type !== SUBSTATION);
    const right = centre + widest / 2 + 300;
    const taken = new Map();
    const settle = (id, column, wanted) => {
        const used = taken.get(column) || [];
        let y = wanted;
        while (used.some((u) => Math.abs(u - y) < ROW)) y += ROW;
        taken.set(column, [...used, y]);
        positions.set(id, { x: right + column * COLUMN, y });
    };
    const queue = stations.map((s) => [s.id, -1]);
    for (let i = 0; i < queue.length; i++) {
        const [id, column] = queue[i];
        outside.forEach((c) => {
            const other = c.from === id ? c.to : c.to === id ? c.from : null;
            if (!other || positions.has(other)) return;
            settle(other, column + 1, positions.get(id).y);
            queue.push([other, column + 1]);
        });
    }
    others.filter((n) => !positions.has(n.id)).forEach((n, i) => positions.set(n.id, { x: i * COLUMN, y: y0 + ROW }));
    const entering = new Map();
    outside.forEach((cable) => {
        const [from, to] = [cable.from, cable.to];
        const box = (id, other) => { // the busbar of a substation that this cable leaves from
            const s = type(id) === SUBSTATION && !usesExportSide(byId.get(id), byId.get(other), arrayKv);
            return s ? stationBuses.get(id) : { ...positions.get(id), width: busW };
        };
        if (type(from) === TURBINE || type(to) === TURBINE) {
            detour(cable);
            return;
        }
        const swap = positions.get(from).x > positions.get(to).x;
        const [a, b] = swap ? [to, from] : [from, to];
        const [p, q] = [box(a, b), box(b, a)];
        const n = entering.get(b) || 0;
        entering.set(b, n + 1);
        if (p.x + p.width + 60 > q.x) { // one above the other
            const lane = centre + Math.max(widest / 2, p.x + p.width - centre, q.x + q.width - centre) + 40 + 25 * n;
            route(cable, a, [1, 0.5], [1, 0.5], [[lane, p.y + mid], [lane, q.y + mid]]);
        } else {
            const lane = q.x - 40 - 25 * n;
            route(cable, a, [1, 0.5], [0, 0.5], p.y === q.y ? [[lane, p.y + mid]] : [[lane, p.y + mid], [lane, q.y + mid]]);
        }
    });
    return { positions, stations: stationBuses, routes };
}
