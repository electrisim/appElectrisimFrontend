/**
 * Onshore substation of the Offshore Wind Farm Design: which equipment stands where. The layout has its own axes: u to the right along the busbars, v upwards from
 * the export side to the grid side, in metres. From top to bottom: busbars and bays at the grid voltage, a road, transformers, switchgear at the export voltage with
 * the shunt reactors (or the converter building), and what is left goes where it makes the station least larger.
 * No DOM access; scripts/owf-onshore-station.test.js.
 */
import { BAYS, RING, along, converterSize, enclosed, filterSize, openAir, reactorSize, roadWidth, serviceSize, statcomSize, transformerSize } from './sizes.js?v=e2182ef40d';

const g = (v) => String(Number(Number(v).toPrecision(4)));
const GAP = 4;                                  // between two neighbours, room for a small vehicle
const EPS = 1e-6;

/** What the design puts on land. */
export function stationNeeds(result, request = null) {
    const { design: d, summary, checks = {} } = result;
    const h = d.hvdc;
    const filter = checks.harmonics?.filter;
    const line = (key) => (d[`${key}_line`] === 'overhead' || d.cables[key]?.material === 'overhead' ? 'overhead' : 'cable');
    return {
        mw: summary.installed_mw, kvGrid: summary.grid_kv, kvExport: d.export_kv, direct: !!d.direct, circuits: d.n_circuits,
        gridCircuits: d.cables.grid ? d.n_grid : 0, gridLine: line('grid'), landLine: h ? 'cable' : line('land'),
        double: d.busbars ? d.busbars.onshore === 'double' : request?.reliability?.sl_busbar !== 'single',
        exportBus: !d.direct && !h && ['single', 'double'].includes(d.busbars?.onshore_export) ? d.busbars.onshore_export : null,
        trafo: d.trafo_on ? { mva: d.trafo_on.sn_mva, hv: d.trafo_on.vn_hv_kv, lv: d.trafo_on.vn_lv_kv } : null,
        reactor: h ? 0 : d.reactor_on_mvar || 0, statcom: h ? 0 : d.statcom_mvar || 0, filter: d.filter_mvar || 0, filterParts: d.filter_mvar ? Math.max(1, filter?.parts?.length || 1) : 0,
        filterReactor: d.filter_reactor_mvar || 0, hvdc: h ? { links: h.links, poles: h.poles, mw: h.converter_mw * h.poles, mva: h.converter_mva, kv: h.dc_kv } : null
    };
}

/** The ground a block covers: [left, bottom, right, top]. */
export function extent(b) {
    const [w, h] = b.turn % 180 ? [b.h, b.w] : [b.w, b.h];
    return [b.u - w / 2, b.v - h / 2, b.u + w / 2, b.v + h / 2];
}
export const apart = (a, b, gap = 0) => a[0] >= b[2] + gap - EPS || b[0] >= a[2] + gap - EPS || a[1] >= b[3] + gap - EPS || b[1] >= a[3] + gap - EPS;
const around = (rects) => rects.reduce((s, r) => [Math.min(s[0], r[0]), Math.min(s[1], r[1]), Math.max(s[2], r[2]), Math.max(s[3], r[3])], [Infinity, Infinity, -Infinity, -Infinity]);

export const BAY_NAMES = { trafo: 'Transformer', grid: 'Grid circuit', cable: 'Export circuit', reactor: 'Shunt reactor', statcom: 'STATCOM', filter: 'Harmonic filter', filterReactor: 'Reactor of the filter', coupler: 'Bus coupler', reserve: 'Reserve' };

/** Depth of a bay from the busbar. */
export function bayDepth(kind, a, overhead = false) {
    const list = BAYS[kind === 'coupler' ? 'coupler' : kind === 'grid' || kind === 'cable' ? (overhead ? 'line' : 'cable') : 'unit'];
    return along(list[list.length - 1][1], a.scale);
}

/** Height of the busbar group in the plan: three phases, or two times three with a gap [2]. */
export const busSpan = (a, double) => (double ? 5.1 * a.phase : 2 * a.phase);

/** The ground an open-air switchyard covers: its busbars, and every bay. */
export function yardZones(y) {
    const { a } = y;
    const side = a.clear + 1.5;
    return [[y.left, y.v - 1, y.right, y.v + y.span + (y.bays.some((b) => b.side > 0) ? 0 : side)],
        ...y.bays.filter((b) => b.kind !== 'reserve').map((b) => (b.side < 0 ? [b.u - b.w / 2, y.v - b.depth, b.u + b.w / 2, y.v] : [b.u - b.w / 2, y.v + y.span, b.u + b.w / 2, y.v + y.span + b.depth]))];
}

/** The whole ground of a switchyard: nothing else is put between its bays. */
export function yardGround(y) {
    const depth = (side) => Math.max(0, ...y.bays.filter((b) => b.side === side && b.kind !== 'reserve').map((b) => b.depth));
    const [first, last] = [-1, 1].map((side) => y.bays.filter((b) => b.side === side && b.kind !== 'reserve')).map((l) => (l.length ? [Math.min(...l.map((b) => b.u - b.w / 2)), Math.max(...l.map((b) => b.u + b.w / 2))] : null));
    return [...yardZones(y).slice(0, 1), ...(first ? [[first[0], y.v - depth(-1), first[1], y.v]] : []), ...(last ? [[last[0], y.v + y.span, last[1], y.v + y.span + depth(1)]] : [])];
}

/** Every rectangle that is taken: [{ id, rect }]. */
export const takenGround = ({ blocks, yards }) => [...blocks.map((b) => ({ id: b.id, rect: extent(b) })), ...yards.flatMap((y) => yardZones(y).map((rect) => ({ id: y.id, rect })))];

/**
 * One layout. options: main, export: 'air' or 'gas' (switchgear at the grid and at the export voltage); gridSide: 'down' (the bays to the grid stand beside those of the
 * transformers) or 'up' (on the other side of the busbars); shape: 'square', 'wide' or 'long'; bayMain, bayExport: widths of the bays; dcTurn: converter building along v.
 */
export function compose(need, options = {}) {
    const o = { main: 'air', export: 'air', gridSide: 'down', shape: 'square', dcTurn: false, ...options };
    if (need.gridLine === 'overhead') o.gridSide = 'up';
    const [A, B] = [openAir(need.kvGrid, o.bayMain), openAir(need.kvExport, o.bayExport)];
    const road = roadWidth(need.kvGrid);
    const n = need.circuits;
    const dc = need.hvdc;
    const mode = dc ? 'dc' : need.direct ? 'direct' : 'trafo';
    const size = {
        T: need.trafo && transformerSize(need.trafo.mva, need.kvGrid), R: need.reactor && reactorSize(need.reactor, need.kvExport), S: need.statcom && statcomSize(need.statcom, need.kvExport),
        F: need.filter && filterSize(need.filterParts, need.kvGrid), Q: need.filterReactor && reactorSize(need.filterReactor, need.kvGrid), C: dc && converterSize(dc.mw), V: serviceSize(need.mw)
    };
    const blocks = [];
    const yards = [];
    const links = [];
    const loose = [];                           // placed last
    const block = (id, kind, name, u, v, s, more = {}) => { const b = { id, kind, name, u, v, w: s.w, h: s.h, z: s.z, size: s, turn: 0, ...more }; blocks.push(b); return b; };
    const no = (i) => (n > 1 ? ` ${i + 1}` : '');
    const air = o.main === 'air';
    const names = {
        T: (i) => `${dc ? 'Converter' : 'Grid'} transformer${no(i)}`, R: (i) => `Shunt reactor${no(i)}`, S: (i) => `STATCOM${no(i)}`,
        Q: need.filterReactor && 'Shunt reactor of the filter', F: 'Harmonic filter'
    };
    const facts = {
        T: size.T && { rating: `${g(need.trafo.mva)} MVA, ${g(need.trafo.hv)}/${g(need.trafo.lv)} kV${size.T.units > 1 ? ', three single-phase units' : ''}`, oil: size.T.oil, mva: need.trafo.mva, kv: need.kvGrid, kvLow: need.kvExport },
        R: size.R && { rating: `${g(need.reactor)} Mvar, ${g(need.kvExport)} kV`, oil: size.R.oil, mvar: need.reactor, kv: need.kvExport },
        S: size.S && { rating: `±${g(need.statcom)} Mvar, ${g(need.kvExport)} kV, with coupling transformer`, oil: size.S.trafo.oil, mvar: need.statcom, kv: need.kvExport },
        Q: size.Q && { rating: `${g(need.filterReactor)} Mvar, ${g(need.kvGrid)} kV`, oil: size.Q.oil, mvar: need.filterReactor, kv: need.kvGrid },
        F: size.F && { rating: `${g(need.filter)} Mvar, ${g(need.kvGrid)} kV${need.filterParts > 1 ? `, ${need.filterParts} parts` : ''}`, mvar: need.filter, kv: need.kvGrid }
    };

    // ---- columns: a transformer with what stands below it; left and right: room it needs on both sides of its axis -----------------------
    const units = [need.reactor && 'reactor', 'cable', need.statcom && 'statcom'].filter(Boolean);
    const exportHall = (bays) => enclosed(need.kvExport, bays);
    const columns = [];
    const overhang = size.R ? Math.max(0, (size.R.w - B.bay) / 2) : 0;
    if (mode === 'trafo') {
        for (let i = 0; i < n; i++) {
            const outward = i < n / 2 && n > 1;             // reactors inside, STATCOMs outside
            let order = need.exportBus === 'double' ? units.flatMap((k) => (k === 'cable' ? ['trafo', 'cable'] : [k])) : [...units];
            if (outward) order = order.reverse();
            const c = { i, order };
            const half = size.T.w / 2 + 3;
            if (o.export === 'air') {
                const at = order.indexOf(need.exportBus === 'double' ? 'trafo' : 'cable');
                const edge = (k) => (order[k] === 'reactor' ? 2 * overhang : 0) + 2;
                c.left = Math.max(half, (at + 0.5) * B.bay + edge(0));
                c.right = Math.max(half, (order.length - at - 0.5) * B.bay + edge(order.length - 1));
                c.at = at;
            } else if (need.exportBus) c.left = c.right = Math.max(half, size.R ? size.R.w / 2 + 3 : 0);
            else {
                c.hall = exportHall(units.length + 1);
                const beside = size.R ? size.R.w + GAP + 2 : 2;
                c.left = Math.max(half, c.hall.w / 2 + (outward ? 2 : beside));
                c.right = Math.max(half, c.hall.w / 2 + (outward ? beside : 2));
            }
            if (o.export === 'air' && need.exportBus === 'double' && i === n - 1) c.right += 2 * B.bay + overhang;         // the bus coupler
            columns.push(c);
        }
    } else if (dc) {
        const [w, h] = o.dcTurn ? [size.C.h, size.C.w] : [size.C.w, size.C.h];
        const poles = Math.max(1, Math.round(n / dc.links));
        const step = size.T.w + 3;
        for (let k = 0; k < dc.links; k++) {
            const reach = Math.max(w, poles * step) / 2 + 3;
            for (let p = 0; p < poles; p++) {
                const off = (p - (poles - 1) / 2) * step;
                columns.push({ i: k * poles + p, link: k, pole: p, poles, off, w, h, left: p ? step / 2 : reach + off, right: p === poles - 1 ? reach - off : step / 2 });
            }
        }
    }
    const pitch = A.bay;
    columns.forEach((c, k) => {
        const before = columns[k - 1];
        const need2 = before ? before.right + c.left : c.left;
        c.u = !before ? need2 : air ? before.u + Math.ceil(need2 / pitch - 0.02) * pitch : before.u + need2;
    });

    // ---- switchgear at the grid voltage ------------------------------------------------------------------------------------------------------
    const depth = air ? along(55, A.scale) : 0;
    const mainBays = [];
    const rowB = [];                            // what stands below the first road: [left, right, only beside transformers]
    const stand = size.T ? size.T.h : 0;
    columns.forEach((c) => rowB.push([c.u - size.T.w / 2, c.u + size.T.w / 2, 'T'], [c.u - c.left, c.u + c.right, 'column']));
    let bus;                                    // the yard or hall at the grid voltage
    const topB = -(air ? depth + 1.5 : 9) - road.stand - 2;     // upper edge of the row below the road
    if (air) {
        const base = columns.length ? columns[0].u : pitch / 2;
        const slot = (s) => base + s * pitch;
        const taken = new Map();
        const first = columns.length ? -Math.floor((columns[0].left - pitch / 2) / pitch + 0.2) : 0;
        const take = (s, bay) => { taken.set(s, true); mainBays.push({ side: -1, u: slot(s), w: pitch, slot: s, ...bay }); };
        const free = (s) => !taken.has(s);
        columns.forEach((c) => take(Math.round((c.u - base) / pitch), { kind: 'trafo', no: c.i, id: `M-T${c.i + 1}`, to: `T${c.i + 1}` }));
        const own = [];
        if (mode === 'direct') {
            for (let i = 0; i < n; i++) units.forEach((k) => own.push([k, i]));
            own.forEach(([k, i], s) => take(s, { kind: k, no: i, id: `M-${k[0].toUpperCase()}${i + 1}`, to: k === 'cable' ? null : `${k === 'reactor' ? 'R' : 'S'}${i + 1}` }));
            mainBays.filter((b) => b.kind === 'reactor').forEach((b) => {
                block(b.to, 'reactor', names.R(b.no), b.u, topB - size.R.h / 2, size.R, facts.R);
                rowB.push([b.u - size.R.w / 2, b.u + size.R.w / 2, 'T']);
            });
        }
        /** A bay whose unit stands in the row below the road, up to one phase spacing beside its axis. */
        const below = (id, kind, name, s, more) => {
            const tall = !!dc || s.h > Math.max(stand, size.R ? size.R.h : 0) + 2;
            for (let k = first; k < 200; k++) {
                if (!free(k)) continue;
                const offs = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5].map((x) => x / 5 * A.phase);
                const off = offs.find((x) => rowB.every(([l, r, what]) => (what === 'column' && !tall) || slot(k) + x - s.w / 2 >= r + 3 || slot(k) + x + s.w / 2 <= l - 3));
                if (off === undefined) continue;
                take(k, { kind, id: `M-${id}`, to: id, no: 0 });
                const u = slot(k) + off;
                rowB.push([u - s.w / 2, u + s.w / 2, tall ? 'column' : 'T'], [u - s.w / 2, u + s.w / 2, 'T']);
                block(id, kind, name, u, topB - s.h / 2, s, more);
                return;
            }
        };
        if (size.Q) below('Q', 'filterReactor', names.Q, size.Q, facts.Q);
        if (size.F) {
            if (mode === 'direct') {            // the filter is deeper than the reactors: it stands apart and is joined by a cable
                let s = first;
                while (!free(s)) s++;
                take(s, { kind: 'filter', id: 'M-F', to: 'F', no: 0 });
                loose.push(['F', 'filter', names.F, size.F, facts.F]);
            } else below('F', 'filter', names.F, size.F, facts.F);
        }
        if (need.double) {
            let s = first;
            while (!free(s) || !free(s + 1)) s++;
            taken.set(s, true).set(s + 1, true);
            mainBays.push({ side: -1, u: slot(s) + pitch / 2, w: 2 * pitch, slot: s, kind: 'coupler', id: 'M-K', no: 0 });
        }
        for (let i = 0; i < need.gridCircuits; i++) {
            let s = first;
            while (!free(s)) s++;
            take(s, { kind: 'grid', no: i, id: `M-G${i + 1}`, side: o.gridSide === 'up' ? 1 : -1 });
        }
        const [begin, last] = [Math.min(...taken.keys()), Math.max(...taken.keys())];
        for (let s = begin; s <= last; s++) if (free(s)) take(s, { kind: 'reserve', id: `M-X${s}`, no: 0 });
        mainBays.forEach((b) => { b.depth = bayDepth(b.kind, A, b.kind === 'grid' ? need.gridLine === 'overhead' : b.kind === 'cable' && need.landLine === 'overhead'); });
        mainBays.sort((x, y) => x.u - y.u);
        bus = { id: 'M', type: 'air', kv: need.kvGrid, double: need.double, a: A, left: slot(begin) - pitch / 2, right: slot(last) + pitch / 2, v: 0, span: busSpan(A, need.double), bays: mainBays };
        yards.push(bus);
    } else {
        const list = [...columns.map((c) => ({ kind: 'trafo', no: c.i, id: `M-T${c.i + 1}`, to: `T${c.i + 1}` }))];
        if (mode === 'direct') for (let i = 0; i < n; i++) units.forEach((k) => list.push({ kind: k, no: i, id: `M-${k[0].toUpperCase()}${i + 1}`, to: k === 'cable' ? null : `${k === 'reactor' ? 'R' : 'S'}${i + 1}` }));
        for (let i = 0; i < need.gridCircuits; i++) list.push({ kind: 'grid', no: i, id: `M-G${i + 1}` });
        if (size.F) list.push({ kind: 'filter', id: 'M-F', to: 'F', no: 0 });
        if (size.Q) list.push({ kind: 'filterReactor', id: 'M-Q', to: 'Q', no: 0 });
        if (need.double) list.splice(Math.floor(list.length / 2), 0, { kind: 'coupler', id: 'M-K', no: 0 });
        const hall = enclosed(need.kvGrid, list.length);
        const mid = columns.length ? (columns[0].u + columns[columns.length - 1].u) / 2 : hall.w / 2;
        list.forEach((b, k) => Object.assign(b, { side: -1, w: hall.pitch, depth: 0, u: mid + (k - (list.length - 1) / 2) * hall.pitch }));
        bus = block('M', 'hall', `Switchgear hall ${g(need.kvGrid)} kV`, mid, hall.h / 2, hall, { type: 'gas', kv: need.kvGrid, double: need.double, bays: list, rating: `${list.length} bays, gas-insulated` });
        if (mode === 'direct' && size.R) {
            const step = size.R.w + 5;
            for (let i = 0; i < n; i++) block(`R${i + 1}`, 'reactor', names.R(i), mid + (i - (n - 1) / 2) * step, topB - size.R.h / 2, size.R, facts.R);
        }
        if (size.Q) loose.push(['Q', 'filterReactor', names.Q, size.Q, facts.Q]);
        if (size.F) loose.push(['F', 'filter', names.F, size.F, facts.F]);
        if (need.gridLine === 'overhead') bus.gantries = true;
    }
    // transformers, and the wall between two that stand too close
    columns.forEach((c) => {
        block(`T${c.i + 1}`, 'trafo', names.T(c.i), c.u, topB - size.T.h / 2, size.T, facts.T);
        links.push([`M-T${c.i + 1}`, `T${c.i + 1}`, need.kvGrid]);
    });
    ['Q', 'F'].forEach((id) => { if (size[id]) links.push([`M-${id}`, id, need.kvGrid]); });

    // ---- the export side ------------------------------------------------------------------------------------------------------------------------
    const underT = topB - (size.T ? size.T.h : 0);
    if (mode === 'trafo' && o.export === 'air') {
        const bay = (y, kind, i, u) => {
            const id = `${y.id}-${kind[0].toUpperCase()}${i + 1}`;
            y.bays.push({ kind, no: i, id, side: kind === 'trafo' ? 1 : -1, u, w: B.bay, depth: kind === 'trafo' ? along(38, B.scale) : bayDepth(kind, B, kind === 'cable' && need.landLine === 'overhead'), to: { reactor: `R${i + 1}`, statcom: `S${i + 1}`, trafo: `T${i + 1}` }[kind] || null });
        };
        const reactor = (c, k, u, v) => block(`R${c.i + 1}`, 'reactor', names.R(c.i), u + (k ? k === c.order.length - 1 ? 1 : 0 : -1) * overhang, v - along(50, B.scale) - size.R.h / 2, size.R, facts.R);
        if (need.exportBus) {
            const span = busSpan(B, need.exportBus === 'double');
            const v = underT - 2 - along(38, B.scale) - span;
            const y = { id: 'E', type: 'air', kv: need.kvExport, double: need.exportBus === 'double', a: B, v, span, bays: [] };
            columns.forEach((c) => {
                c.order.forEach((kind, k) => {
                    const u = c.u + (k - c.at) * B.bay;
                    bay(y, kind, c.i, u);
                    if (kind === 'reactor') reactor(c, k, u, v);
                });
                if (!y.double) bay(y, 'trafo', c.i, c.u);
            });
            y.left = Math.min(...y.bays.map((b) => b.u - b.w / 2));
            y.right = Math.max(...y.bays.map((b) => b.u + b.w / 2));
            if (y.double) {
                const reach = overhang && y.bays.filter((b) => b.kind === 'reactor').some((b) => b.u + B.bay / 2 >= y.right - 1) ? overhang : 0;
                y.bays.push({ kind: 'coupler', no: 0, id: 'E-K', side: -1, u: y.right + reach + B.bay, w: 2 * B.bay, depth: along(46, B.scale) });
                y.right += reach + 2 * B.bay;
            }
            yards.push(y);
            columns.forEach((c) => links.push([`E-T${c.i + 1}`, `T${c.i + 1}`, need.kvExport]));
        } else {
            columns.forEach((c) => {
                const y = { id: `E${c.i + 1}`, type: 'air', kv: need.kvExport, double: false, a: B, v: underT - 3 - along(4, B.scale) - 2 * B.phase, span: 2 * B.phase, bays: [], short: true, circuit: c.i };
                c.order.forEach((kind, k) => {
                    const u = c.u + (k - c.at) * B.bay;
                    bay(y, kind, c.i, u);
                    if (kind === 'reactor') reactor(c, k, u, y.v);
                });
                y.left = Math.min(...y.bays.map((b) => b.u - b.w / 2));
                y.right = Math.max(...y.bays.map((b) => b.u + b.w / 2));
                yards.push(y);
                links.push([y.id, `T${c.i + 1}`, need.kvExport]);
            });
        }
    } else if (mode === 'trafo') {
        const top = underT - 9;
        const make = (id, bays, u, name) => {
            const hall = exportHall(bays.length);
            bays.forEach((b, k) => Object.assign(b, { side: b.kind === 'trafo' ? 1 : -1, w: hall.pitch, depth: 0, u: u + (k - (bays.length - 1) / 2) * hall.pitch }));
            return block(id, 'hall', name, u, top - hall.h / 2, hall, { type: 'gas', kv: need.kvExport, double: need.exportBus === 'double', bays, rating: `${bays.length} bays, gas-insulated` });
        };
        const list = (i, id) => ['trafo', ...units].map((kind) => ({ kind, no: i, id: `${id}-${kind[0].toUpperCase()}${i + 1}`, to: { reactor: `R${i + 1}`, statcom: `S${i + 1}`, trafo: `T${i + 1}` }[kind] || null }));
        if (need.exportBus) {
            const bays = columns.flatMap((c) => list(c.i, 'E'));
            if (need.exportBus === 'double') bays.push({ kind: 'coupler', no: 0, id: 'E-K' });
            const e = make('E', bays, (columns[0].u + columns[n - 1].u) / 2, `Switchgear hall ${g(need.kvExport)} kV`);
            if (size.R) columns.forEach((c) => block(`R${c.i + 1}`, 'reactor', names.R(c.i), c.u, e.v - e.h / 2 - 9 - size.R.h / 2, size.R, facts.R));
        } else {
            columns.forEach((c) => {
                const e = make(`E${c.i + 1}`, list(c.i, `E${c.i + 1}`), c.u, `Switchgear hall ${g(need.kvExport)} kV${no(c.i)}`);
                if (size.R) block(`R${c.i + 1}`, 'reactor', names.R(c.i), c.u + (c.i < n / 2 && n > 1 ? 1 : -1) * (e.w / 2 + GAP + size.R.w / 2), top - size.R.h / 2, size.R, facts.R);
            });
        }
        columns.forEach((c) => links.push([`${need.exportBus ? 'E' : `E${c.i + 1}`}-T${c.i + 1}`, `T${c.i + 1}`, need.kvExport]));
    } else if (dc) {
        columns.filter((c) => !c.pole).forEach((c) => {
            const own = columns.filter((x) => x.link === c.link);
            const u = own.reduce((sum, x) => sum + x.u, 0) / own.length;
            block(`C${c.link + 1}`, 'converter', `Converter building${dc.links > 1 ? ` ${c.link + 1}` : ''}`, u, underT - 0.5 - c.h / 2, size.C, { turn: o.dcTurn ? 90 : 0, rating: `${g(dc.mw)} MW, ±${g(dc.kv)} kV DC`, mw: dc.mw, kv: need.kvExport });
        });
        columns.forEach((c) => links.push([`T${c.i + 1}`, `C${c.link + 1}`, need.kvExport]));
    }
    if (size.R) for (let i = 0; i < n; i++) links.push([mode === 'direct' ? `M-R${i + 1}` : `${need.exportBus ? 'E' : `E${i + 1}`}-R${i + 1}`, `R${i + 1}`, need.kvExport]);
    if (size.S) for (let i = 0; i < n; i++) links.push([mode === 'direct' ? `M-S${i + 1}` : `${need.exportBus ? 'E' : `E${i + 1}`}-S${i + 1}`, `S${i + 1}`, need.kvExport]);

    // ---- the rest: STATCOMs, what has no place yet, and the service buildings -----------------------------------------------------------------------
    const bays = new Map([...yards, ...blocks.filter((b) => b.bays)].flatMap((y) => y.bays.map((b) => [b.id, { ...b, end: y.type === 'gas' ? (b.side < 0 ? y.v - y.h / 2 : y.v + y.h / 2) : b.side < 0 ? y.v - b.depth : y.v + y.span + b.depth }])));
    const strips = [{ v: topB + 2 + road.stand / 2, w: road.stand, stand: true }];
    const low = around(takenGround({ blocks, yards }).map((x) => x.rect))[1];
    strips.push({ v: low - 1.5 - road.way / 2, w: road.way });
    if (size.S) for (let i = 0; i < n; i++) loose.unshift([`S${i + 1}`, 'statcom', names.S(i), size.S, facts.S]);
    loose.push(['V', 'service', 'Control building and workshop', size.V, { rating: 'with diesel generator, auxiliary transformers and car park' }]);
    const items = loose.sort((x, y) => (x[1] === 'service' ? 1 : 0) - (y[1] === 'service' ? 1 : 0) || y[3].w * y[3].h - x[3].w * x[3].h);
    // nothing stands under the overhead lines of the circuits
    const lines = yards.flatMap((y) => y.bays.filter((b) => (b.kind === 'grid' && need.gridLine === 'overhead') || (b.kind === 'cable' && need.landLine === 'overhead'))
        .map((b) => (b.side < 0 ? [b.u - b.w / 2, -1e4, b.u + b.w / 2, y.v - b.depth] : [b.u - b.w / 2, y.v + y.span + b.depth, b.u + b.w / 2, 1e4])));
    items.forEach(([id, kind, name, s, more]) => {
        const at = findPlace({ blocks, yards, strips, lines }, s, { from: bays.get(links.find((l) => l[1] === id)?.[0]), shape: o.shape, turns: kind === 'statcom' ? [0, 90, 270, 180] : [0, 90], road: ['statcom', 'filterReactor', 'service'].includes(kind) });
        block(id, kind, name, at.u, at.v, s, { ...more, turn: at.turn });
    });

    const taken = takenGround({ blocks, yards }).map((x) => x.rect);
    const box = around(taken);
    const used = strips.filter((r) => taken.some((t) => t[3] <= r.v - r.w / 2 + EPS) && taken.some((t) => t[1] >= r.v + r.w / 2 - EPS));
    return { need, options: o, A, B, road, blocks, yards, links, strips: used, box, mode };
}

/** The place for a block that makes the station least larger: beside or below what stands there, clear of the roads. */
function findPlace({ blocks, yards, strips, lines }, s, { from, shape, turns, road }) {
    const taken = [...blocks.map(extent), ...yards.flatMap(yardGround)];
    const box = around(taken);
    const lanes = strips.map((r) => [r.v - r.w / 2 - 1, r.v + r.w / 2 + 1]);
    const pay = shape === 'wide' ? [0, 260] : shape === 'long' ? [260, 0] : [40, 40];
    const uniq = (list) => [...new Set(list.map((v) => Math.round(v * 10) / 10))];
    let best = null;
    for (const turn of turns) {
        const [w, h] = turn % 180 ? [s.h, s.w] : [s.w, s.h];
        const us = uniq(taken.flatMap((t) => [t[0] - GAP - w / 2, t[2] + GAP + w / 2, t[0] + w / 2, t[2] - w / 2, (t[0] + t[2]) / 2]).concat(from ? [from.u, from.u + w / 2 - 10, from.u - w / 2 + 10] : []));
        const vs = uniq(taken.flatMap((t) => [t[1] - GAP - h / 2, t[3] + GAP + h / 2, t[3] - h / 2, t[1] + h / 2]).concat(lanes.flatMap(([a, b]) => [a - h / 2, b + h / 2])));
        for (const v of vs) {
            const [low, top] = [v - h / 2, v + h / 2];
            if (lanes.some(([a, b]) => low < b - EPS && top > a + EPS)) continue;
            const [bottom, upper] = [Math.min(box[1], low), Math.max(box[3], top)];
            const H = upper - bottom + 34;
            const least = box[2] - box[0] + 34;
            if (best && least * H + pay[0] * least + pay[1] * H >= best.cost) continue;     // nothing in this row can be better
            const beside = taken.filter((t) => low < t[3] + GAP - EPS && t[1] < top + GAP - EPS);
            const atRoad = !road || low <= bottom + 1 || top >= upper - 1 || lanes.some(([a, b]) => Math.abs(top - a) < 3 || Math.abs(low - b) < 3);
            for (const u of us) {
                const [l, e] = [u - w / 2, u + w / 2];
                const [first, last] = [Math.min(box[0], l), Math.max(box[2], e)];
                const W = last - first + 34;
                let cost = W * H + pay[0] * W + pay[1] * H;
                if (best && cost >= best.cost) continue;
                if (from) cost += 14 * (Math.abs((turn === 90 ? l : turn === 270 ? e : u) - from.u) + Math.abs((turn === 0 ? top : turn === 180 ? low : v) - from.end));
                if (!atRoad && l > first + 1 && e < last - 1) cost += 6000;
                if (best && cost >= best.cost) continue;
                const r = [l, low, e, top];
                if (beside.every((t) => apart(r, t, GAP)) && lines.every((t) => apart(r, t, 1))) best = { cost, u, v, turn };
            }
        }
    }
    return best;
}

/** Outer edge of the ring road's lane and of the fence around the equipment. */
export function ringOf(box, way, ringRoad = true) {
    const grow = (d) => [box[0] - d, box[1] - d, box[2] + d, box[3] + d];
    return ringRoad ? { road: grow(RING.gap + way / 2), fence: grow(RING.gap + way + RING.fence) } : { road: null, fence: grow(RING.gap + 3) };
}
