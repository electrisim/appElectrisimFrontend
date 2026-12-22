/**
 * Array cable study of the Map Editor: cable types, the request to the backend (OptiWindNet, DTU Wind)
 * and the cable schedule. No DOM access; checked by scripts/map-array-cables.test.js.
 */
import { rowDefsLineLibrary } from '../lineLibraryDialog.js?v=d739e1cd00';

export const TURBINE = 'offshore_wind_turbine';
export const SUBSTATION = 'offshore_substation';

/** Line colours of the cable types on the map, thinnest cable first; each type also gets a wider line. */
export const CABLE_COLORS = ['#00796b', '#1565c0', '#6a1b9a', '#c2185b', '#d84315', '#5d4037', '#263238', '#827717'];

/** Cable types ticked at first for each array voltage. */
const DEFAULT_CABLES = {
    66: ['Offshore 66kV - 3x300 RM Al', 'Offshore 66kV - 3x500 RM Al', 'Offshore 66kV - 3x800 RM Al'],
    33: ['NA2XS2Y 1x240 RM/25 18/30 kV flat', 'NA2XS2Y 1x400 RM/35 18/30 kV flat', 'NA2XS2Y 1x500 RM/35 18/30 kV flat']
};

export const DEFAULT_SETTINGS = {
    topology: 'radial', ring_backup: false, method: 'standard', time_limit_s: '',
    voltage_kv: 66, power_factor: 0.95, rating_factor: 1,
    max_turbines_per_string: '', balanced: false,
    length_allowance_pct: 0, extra_per_end_m: 0, detour_clearance_m: 100, keep_in_area: false
};

export const TIME_LIMITS = {
    fast: { min: 1, max: 10, value: 5 },
    standard: { min: 2, max: 60, value: 10 },
    optimal: { min: 10, max: 180, value: 60 }
};

const KEEP = ['name', 'r_ohm_per_km', 'x_ohm_per_km', 'c_nf_per_km', 'g_us_per_km', 'max_i_ka', 'type',
    'r0_ohm_per_km', 'x0_ohm_per_km', 'c0_nf_per_km', 'endtemp_degree'];

/** A cable type of the Line Library as a row of the study. */
export function cableRow(name, extra = {}) {
    const def = rowDefsLineLibrary.find((r) => r.name === name);
    if (!def) return null;
    const row = {};
    KEEP.forEach((k) => { if (def[k] !== undefined) row[k] = def[k]; });
    return { ...row, use: true, cost_per_km: '', ...extra };
}

export function libraryCableNames() {
    return rowDefsLineLibrary.filter((r) => r.type === 'cs').map((r) => r.name);
}

export function hasDefaultCables(voltageKv) {
    return !!DEFAULT_CABLES[Number(voltageKv)];
}

export function defaultCables(voltageKv) {
    return (DEFAULT_CABLES[Number(voltageKv)] || []).map((n) => cableRow(n)).filter(Boolean);
}

/** Whether the rows are an untouched default set, so that a new voltage may replace them. */
export function isDefaultSet(rows) {
    return Object.values(DEFAULT_CABLES).some((names) => names.length === rows.length &&
        rows.every((r) => names.includes(r.name) && (r.cost_per_km === '' || r.cost_per_km == null)));
}

/** Power a cable carries at full rating, in MW. */
export function cableCapacityMw(row, settings) {
    return Math.sqrt(3) * Number(settings.voltage_kv) * Number(settings.power_factor) *
        Number(settings.rating_factor) * Number(row.max_i_ka);
}

/** Cable types whose name gives another voltage class than the array voltage. */
export function voltageMismatch(rows, voltageKv) {
    const classes = { 30: 33, 33: 33, 66: 66, 110: 110, 132: 132, 275: 275 };
    return rows.filter((r) => {
        const m = /(?:\/|\b)(\d{2,3})\s*kV/i.exec(r.name || '');
        const kv = m ? classes[Number(m[1])] : null;
        return kv && Math.abs(kv - Number(voltageKv)) / kv > 0.15;
    }).map((r) => r.name);
}

export const usedCables = (rows) => rows.filter((r) => r.use !== false);

/** Everything the layout depends on, to tell when the map has changed since the study. */
export function layoutSignature(data) {
    const at = (n) => [n.id, n.lat.toFixed(6), n.lng.toFixed(6), n.p_mw || 0].join(',');
    const nodes = data.nodes.filter((n) => n.type === TURBINE || n.type === SUBSTATION).map(at).sort();
    const zones = (data.exclusions || []).map((z) => JSON.stringify(z.coords)).sort();
    return JSON.stringify([nodes, zones]);
}

/** The request of the study; throws an Error worded for the user when something is missing. */
export function buildArrayCableRequest(data, settings, rows) {
    const turbines = data.nodes.filter((n) => n.type === TURBINE);
    const substations = data.nodes.filter((n) => n.type === SUBSTATION);
    if (turbines.length < 2) throw new Error('Place at least two wind turbines on the map.');
    if (!substations.length) throw new Error('Place an offshore substation on the map.');
    const cables = usedCables(rows);
    if (!cables.length) throw new Error('Select at least one cable type.');
    const blank = (v) => v === '' || v === null || v === undefined;
    const priced = cables.filter((c) => !blank(c.cost_per_km));
    if (priced.length && priced.length < cables.length) {
        throw new Error('Enter a cost for every selected cable type, or for none.');
    }
    if (settings.keep_in_area && !(data.areas || []).length) {
        throw new Error('"Keep cables inside the wind farm area" is on, but there is no wind farm area on the map.');
    }
    return {
        typ: 'ArrayCablesOptiWindNet',
        turbines: turbines.map((n) => ({ id: n.id, name: n.name || n.id, lat: n.lat, lng: n.lng, p_mw: n.p_mw || 15 })),
        substations: substations.map((n) => ({
            id: n.id, name: n.name || n.id, lat: n.lat, lng: n.lng,
            max_feeders: blank(n.max_feeders) ? null : n.max_feeders, max_mw: blank(n.max_mw) ? null : n.max_mw
        })),
        areas: settings.keep_in_area ? data.areas.map((a) => ({ name: a.name || a.id, coords: a.coords })) : [],
        exclusions: (data.exclusions || []).map((z) => ({ name: z.name || z.id, coords: z.coords })),
        cables: cables.map((c) => ({
            name: c.name, max_i_ka: c.max_i_ka, r_ohm_per_km: c.r_ohm_per_km,
            cost_per_km: blank(c.cost_per_km) ? null : c.cost_per_km
        })),
        topology: settings.topology, ring_backup: settings.topology === 'ringed' && !!settings.ring_backup,
        balanced: !!settings.balanced, method: settings.method,
        time_limit_s: blank(settings.time_limit_s) ? null : settings.time_limit_s,
        voltage_kv: settings.voltage_kv, power_factor: settings.power_factor, rating_factor: settings.rating_factor,
        max_turbines_per_string: blank(settings.max_turbines_per_string) ? null : settings.max_turbines_per_string,
        length_allowance_pct: settings.length_allowance_pct, extra_per_end_m: settings.extra_per_end_m,
        detour_clearance_m: settings.detour_clearance_m
    };
}

/**
 * Map cables from the sections of a result. rows: the cable types as sent (usedCables).
 * The electrical data of the type stay with the cable, so the model and a saved map keep them.
 */
export function cablesFromResult(result, rows, settings) {
    const byName = [...rows].sort((a, b) => a.max_i_ka - b.max_i_ka).map((r) => r.name);
    return result.sections.map((s, i) => {
        const row = rows[s.cable];
        const electrical = {};
        KEEP.forEach((k) => { if (row[k] !== undefined && k !== 'name') electrical[k] = row[k]; });
        return {
            ...electrical,
            id: `array_${i + 1}`, from: s.from, to: s.to, coords: s.coords, is_array: true,
            cable_type: row.name, type_rank: byName.indexOf(row.name), voltage_kv: Number(settings.voltage_kv),
            length_km: s.length_km, length_factor: 1 + Number(settings.length_allowance_pct || 0) / 100,
            length_extra_km: 2 * Number(settings.extra_per_end_m || 0) / 1000,
            load_mw: s.load_mw, design_mw: s.design_mw, turbines: s.turbines, loading_pct: s.loading_pct,
            loss_kw: s.loss_kw, string: s.string, normally_open: s.normally_open, passes: s.passes
        };
    });
}

/** Colour and width of a cable on the map. */
export function cableStyle(cable) {
    if (cable.cable_type && Number.isInteger(cable.type_rank) && cable.type_rank >= 0) {
        return {
            color: CABLE_COLORS[cable.type_rank % CABLE_COLORS.length],
            weight: 2.5 + Math.min(cable.type_rank, 5) * 0.8,
            opacity: 0.95,
            dashArray: cable.normally_open ? '3, 7' : null
        };
    }
    return { color: '#e74c3c', weight: 4, opacity: 0.8, dashArray: null };
}

const csvCell = (v) => {
    let s = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(s) && Number.isNaN(Number(s))) s = "'" + s;      // a name is never a formula
    return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};
const csv = (rows) => rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';

/** Cable schedule of the array cables on the map, as CSV. */
export function cableScheduleCsv(data) {
    const names = new Map(data.nodes.map((n) => [n.id, n.name || n.id]));
    const head = ['Cable', 'String', 'From', 'To', 'Type', 'Length (km)', 'Turbines fed', 'Load (MW)', 'Loading (%)',
        'Losses (kW)', 'Normally open', 'Passes'];
    return csv([head, ...data.cables.filter((c) => c.is_array).map((c) => [
        c.id, c.string ?? '', names.get(c.from), names.get(c.to), c.cable_type || '', c.length_km.toFixed(3),
        c.turbines ?? '', c.load_mw ?? '', c.loading_pct ?? '', c.loss_kw ?? '', c.normally_open ? 'yes' : '',
        (c.passes || []).map((id) => names.get(id) || id).join(' ')])]);
}

/** Positions of all elements, as CSV that "Import coordinates" reads again. */
export function positionsCsv(data) {
    return csv([['name', 'lat', 'lon', 'mw', 'type'],
        ...data.nodes.map((n) => [n.name || n.id, n.lat.toFixed(7), n.lng.toFixed(7), n.p_mw || '', n.type])]);
}
