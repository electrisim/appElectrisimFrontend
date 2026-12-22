/**
 * Offshore Wind Farm Design: input data, defaults, checks before a run and the request to the server.
 * No DOM access; checked by scripts/owf-design.test.js.
 */
import { distanceKm, placeTurbinesInPolygon, polylineLengthKm } from '../map/mapUtils.js?v=30b79307ac';

export const TURBINE = 'offshore_wind_turbine';
export const SUBSTATION = 'offshore_substation';
export const LANDFALL = 'landfall';
export const ONSHORE_SUBSTATION = 'onshore_substation';
export const GRID_POINT = 'grid_point';

/** One number of the form: [key, label, unit, default, { min, max, step, title, placeholder }]. A default of '' is optional. */
const n = (key, label, unit, value, attrs = {}) => ({ key, label, unit, value, attrs });
const pick = (key, label, value, options) => ({ key, label, value, options });
const many = (key, label, value, options, title) => ({ key, label, value, options, many: true, title });
const flag = (key, label, value, title) => ({ key, label, value, flag: true, title });

const METALS = [['copper', 'Copper'], ['aluminium', 'Aluminium']];

/** The steps of the form. Every field goes into the request under `part`. */
export const STEPS = [
    {
        id: 'turbine', title: 'Wind turbines', part: 'turbine', fields: [
            n('p_mw', 'Rated power', 'MW', 15, { min: 0.5, max: 50 }),
            n('sn_mva', 'Converter rating', 'MVA', '', { min: 0.5, max: 100, placeholder: '1.17 × MW' }),
            n('lv_kv', 'Generator voltage', 'kV', 0.69, { min: 0.3, max: 15 }),
            n('ik_pu', 'Short-circuit current', 'pu', 1.1, { min: 0, max: 6, title: 'Steady contribution of the converter to a fault, in rated currents' })
        ]
    },
    {
        id: 'grid', title: 'Grid connection', part: 'grid', fields: [
            n('kv', 'Grid voltage', 'kV', 400, { min: 60, max: 800 }),
            pick('frequency', 'Frequency', '50', [['50', '50 Hz'], ['60', '60 Hz']]),
            n('s_sc_max_mva', 'Short-circuit power, maximum', 'MVA', '', { min: 50, max: 300000, placeholder: 'typical value', title: 'For the breaker ratings' }),
            n('s_sc_min_mva', 'Short-circuit power, minimum', 'MVA', '', { min: 20, max: 300000, placeholder: 'typical value', title: 'For the voltage step, the fault ride-through and the harmonics' }),
            n('rx', 'R/X', '', 0.1, { min: 0.01, max: 2 }),
            n('x0x', 'X0/X1', '', 1, { min: 0.1, max: 10 })
        ]
    },
    {
        id: 'code', title: 'Grid code requirements', part: 'grid_code', fields: [
            n('voltage_step_pct', 'Voltage step when a circuit is energised', '%', 3, { min: 0.5, max: 10 }),
            n('frt_residual_pu', 'Fault ride-through: residual voltage', 'pu', 0, { min: 0, max: 0.9 }),
            n('frt_duration_ms', 'Fault ride-through: fault duration', 'ms', 150, { min: 20, max: 1000 }),
            pick('harmonic_set', 'Harmonic limits', 'iec', [['iec', 'IEC 61000-3-6'], ['pl_reg_gen', 'Poland: regulation, 110 kV or above'],
                ['pl_iriesp_220', 'Poland: TSO grid code, 220 kV or above'], ['pl_iriesp_110', 'Poland: TSO grid code, 110 kV'],
                ['ie_eirgrid', 'Ireland: EirGrid'], ['dk_tr327', 'Denmark: TR 3.2.7']])
        ]
    },
    {
        id: 'options', title: 'Options to compare', part: 'options', fields: [
            many('array_voltages', 'Array voltage (kV)', ['66'], [['33', '33'], ['66', '66'], ['132', '132']]),
            many('export_voltages', 'Export voltage (kV)', [], [['132', '132'], ['220', '220'], ['275', '275'], ['400', '400']],
                'None ticked: the usual voltages for the grid voltage. An export voltage equal to the grid voltage needs no onshore transformer.'),
            many('circuits_per_station', 'Export circuits per offshore substation', ['1', '2', '3', '4'], ['1', '2', '3', '4', '5', '6'].map((v) => [v, v])),
            many('substations', 'Number of offshore substations', [], ['1', '2', '3', '4'].map((v) => [v, v]),
                'None ticked: chosen from the size of the farm. Substations placed on the map are always used as they are.'),
            pick('topology', 'Array cables', 'radial', [['radial', 'Radial strings'], ['branched', 'Branched strings'], ['ringed', 'Rings']]),
            pick('array_material', 'Array cable conductor', 'aluminium', METALS),
            many('sea_materials', 'Submarine cable conductor', ['copper', 'aluminium'], METALS),
            many('landfall_materials', 'Landfall cable conductor', ['copper', 'aluminium'], METALS),
            many('land_materials', 'Land cable conductor', ['copper', 'aluminium'], METALS)
        ]
    },
    {
        id: 'limits', title: 'Design margins', part: 'options', open: false, fields: [
            n('max_cable_loading_pct', 'Export cable loading, at most', '%', 97, { min: 50, max: 100 }),
            n('array_rating_factor', 'Array cable rating factor', '', 0.9, { min: 0.3, max: 1.2, title: 'For J-tubes, crossings and closer spacing near the substation' }),
            n('max_turbines_per_string', 'Turbines per string, at most', '', '', { min: 1, max: 50, step: 1, placeholder: 'cable limit' }),
            n('max_turbine_q_pct', 'Reactive power used from the turbines, at most', '%', 100, { min: 0, max: 100 }),
            n('statcom_margin_pct', 'STATCOM margin', '%', 5, { min: 0, max: 100 }),
            n('statcom_min_mvar', 'Smallest STATCOM per circuit', 'Mvar', 0, { min: 0, max: 500 }),
            n('min_grid_circuits', 'Grid connection circuits, at least', '', 1, { min: 1, max: 6, step: 1 }),
            n('length_allowance_pct', 'Cable length allowance', '%', 3, { min: 0, max: 50 }),
            n('landfall_km', 'Length of the landfall drilling', 'km', 1, { min: 0, max: 5 }),
            pick('harmonic_filter', 'Harmonic filter', 'auto', [['auto', 'Add when the study needs one'], ['none', 'Do not add one']]),
            pick('failure_data', 'Failure data', 'tso', [['tso', 'TSO reference values'], ['cigre', 'CIGRE'], ['lowest', 'Lowest of both']])
        ]
    },
    {
        id: 'environment', title: 'Cable laying conditions', part: 'environment', open: false, fields: [
            n('sea_depth_m', 'Seabed: burial depth', 'm', 1.5, { min: 0.1, max: 20 }),
            n('sea_rho', 'Seabed: thermal resistivity', 'K·m/W', 0.7, { min: 0.1, max: 5 }),
            n('sea_temp_c', 'Seabed: temperature', '°C', 15, { min: -5, max: 40 }),
            n('landfall_depth_m', 'Landfall: depth', 'm', 5, { min: 0.5, max: 50 }),
            n('landfall_rho', 'Landfall: thermal resistivity', 'K·m/W', 0.7, { min: 0.1, max: 5 }),
            n('landfall_temp_c', 'Landfall: temperature', '°C', 15, { min: -5, max: 40 }),
            n('landfall_spacing_m', 'Landfall: distance between ducts', 'm', 10, { min: 0.5, max: 200 }),
            n('land_depth_m', 'Land: burial depth', 'm', 1.3, { min: 0.3, max: 20 }),
            n('land_rho', 'Land: thermal resistivity', 'K·m/W', 1, { min: 0.1, max: 5 }),
            n('land_temp_c', 'Land: temperature', '°C', 20, { min: -5, max: 45 }),
            n('land_circuit_spacing_m', 'Land: distance between circuits', 'm', 5, { min: 0.5, max: 100 })
        ]
    },
    {
        id: 'economics', title: 'Wind and economics', part: 'economics', open: false, fields: [
            { ...n('mean_ms', 'Mean wind speed at hub height', 'm/s', 9.5, { min: 3, max: 15 }), part: 'wind' },
            { ...n('k', 'Weibull shape factor', '', 2.2, { min: 1, max: 5 }), part: 'wind' },
            { ...n('other_losses_pct', 'Wake and availability losses', '%', 12, { min: 0, max: 60 }), part: 'wind' },
            n('price_eur_mwh', 'Energy price', 'EUR/MWh', 75, { min: 0, max: 1000 }),
            n('discount_pct', 'Discount rate', '%', 6, { min: 0, max: 30 }),
            n('years', 'Lifetime', 'years', 30, { min: 1, max: 60, step: 1 }),
            n('opex_pct', 'Operation and maintenance per year', '% of investment', 1.5, { min: 0, max: 20 })
        ]
    },
    {
        id: 'costs', title: 'Unit costs', part: 'costs', open: false,
        note: 'In thousand EUR. The defaults are planning placeholders without a published source: they rank the options. Enter your own quotations before you use the amounts.',
        fields: [
            n('array_base', 'Array cable, per km', 'k€', 110), n('array_per_mm2_al', 'Array cable, per km and mm² Al', 'k€', 0.22),
            n('array_per_mm2_cu', 'Array cable, per km and mm² Cu', 'k€', 0.45), n('array_install', 'Array cable laying, per km', 'k€', 220),
            n('array_132_factor', 'Factor for 132 kV array cable', '', 1.35),
            n('sea_base_132', 'Submarine cable 132 kV, per km', 'k€', 400), n('sea_base_220', 'Submarine cable 220 kV, per km', 'k€', 550),
            n('sea_base_275', 'Submarine cable 275 kV, per km', 'k€', 680), n('sea_per_mm2_al', 'Submarine cable, per km and mm² Al', 'k€', 0.2),
            n('sea_per_mm2_cu', 'Submarine cable, per km and mm² Cu', 'k€', 0.42), n('sea_install', 'Submarine cable laying, per km', 'k€', 500),
            n('landfall_per_circuit', 'Landfall drilling, per circuit', 'k€', 3500),
            n('land_base_132', 'Land cable 132 kV, per km', 'k€', 180), n('land_base_220', 'Land cable 220 kV, per km', 'k€', 260),
            n('land_base_275', 'Land cable 275 kV, per km', 'k€', 310), n('land_base_400', 'Land cable 400 kV, per km', 'k€', 420),
            n('land_per_mm2_al', 'Land cable, per km and mm² Al', 'k€', 0.15), n('land_per_mm2_cu', 'Land cable, per km and mm² Cu', 'k€', 0.38),
            n('land_install', 'Land cable laying, per km', 'k€', 700),
            n('trafo_fixed', 'Transformer, each', 'k€', 1000), n('trafo_per_mva', 'Transformer, per MVA', 'k€', 12),
            n('offshore_factor', 'Factor for offshore equipment', '', 1.3),
            n('reactor_fixed', 'Shunt reactor, each', 'k€', 800), n('reactor_per_mvar', 'Shunt reactor, per Mvar', 'k€', 18),
            n('statcom_fixed', 'STATCOM, each', 'k€', 5000), n('statcom_per_mvar', 'STATCOM, per Mvar', 'k€', 75),
            n('filter_fixed', 'Harmonic filter, each', 'k€', 1000), n('filter_per_mvar', 'Harmonic filter, per Mvar', 'k€', 25),
            n('bay_66', 'Switchgear bay 66 kV', 'k€', 400), n('bay_132', 'Switchgear bay 132 kV', 'k€', 900),
            n('bay_220', 'Switchgear bay 220 kV', 'k€', 1500), n('bay_275', 'Switchgear bay 275 kV', 'k€', 1900), n('bay_400', 'Switchgear bay 400 kV', 'k€', 2600),
            n('platform_fixed', 'Offshore platform, each', 'k€', 45000), n('platform_per_mw', 'Offshore platform, per MW', 'k€', 110),
            n('onshore_station_fixed', 'Onshore substation, each', 'k€', 15000), n('onshore_station_per_mw', 'Onshore substation, per MW', 'k€', 20)
        ].map((f) => ({ ...f, attrs: { min: 0, ...f.attrs } }))
    },
    {
        id: 'checks', title: 'Studies', part: 'checks', open: false, fields: [
            flag('pq', 'P-Q capability', true), flag('uq', 'U-Q capability', true), flag('short_circuit', 'Short circuit (IEC 60909)', true),
            flag('stability', 'Fault ride-through', true), flag('harmonics', 'Harmonics and filter', true)
        ]
    }
];

export const CUSTOM = 'custom_manual';

/** Default values of every field: { stepId: { key: value } }, and the tables of the grid code. */
export function defaultSettings() {
    const out = {};
    STEPS.forEach((s) => { out[s.id] = Object.fromEntries(s.fields.map((f) => [f.key, Array.isArray(f.value) ? [...f.value] : f.value])); });
    Object.assign(out.code, { template: 'entsoe_ppm_inner', uq_template: 'entsoe_ppm_uq_inner', pq: [], uq: [] });
    out.turbine.q_curve = [];
    out.lengths = { sea_km: '', land_km: '', grid_km: '' };
    return out;
}

/** Saved settings on top of the defaults; unknown keys and values of the wrong kind are dropped. */
export function mergeSettings(saved) {
    const out = defaultSettings();
    if (!saved || typeof saved !== 'object') return out;
    Object.keys(out).forEach((id) => {
        Object.keys(out[id]).forEach((key) => {
            const v = saved[id]?.[key];
            const base = out[id][key];
            if (v === undefined || v === null || Array.isArray(v) !== Array.isArray(base)) return;
            if (typeof base === 'number' ? (typeof v === 'number' && Number.isFinite(v)) : base === '' ? (v === '' || Number.isFinite(Number(v))) : typeof v === typeof base) out[id][key] = v;
        });
    });
    return out;
}

const round = (v, d = 7) => Number(Number(v).toFixed(d));
const point = (node) => ({ id: node.id, name: node.name, lat: round(node.lat), lng: round(node.lng) });
const ring = (shape) => ({ name: shape.name, coords: shape.coords.map(([a, b]) => [round(a), round(b)]) });
const of = (data, type) => (data.nodes || []).filter((x) => x.type === type);

export function siteSummary(data) {
    const one = (type) => of(data, type)[0] || null;
    return {
        turbines: of(data, TURBINE), substations: of(data, SUBSTATION), landfall: one(LANDFALL),
        onshore: one(ONSHORE_SUBSTATION), grid: one(GRID_POINT)
    };
}

/** What is still missing or looks wrong: { errors: [], notes: [] } in plain words. */
export function checkInputs(data, settings) {
    const s = siteSummary(data);
    const errors = [];
    const notes = [];
    const far = (a, b) => distanceKm(a.lat, a.lng, b.lat, b.lng);
    if (s.turbines.length < 4) errors.push('Place at least four turbines: draw a wind farm area and fill it, or import positions.');
    if (!s.grid && settings.lengths.sea_km === '') errors.push('Place the grid connection point, or enter the cable lengths under "Site".');
    if (s.turbines.length && s.grid && far(s.turbines[0], s.grid) > 400) errors.push('The grid connection point is more than 400 km from the turbines.');
    if (!s.landfall && s.grid) notes.push('No landfall: the submarine cable runs up to the onshore end.');
    if (!s.onshore && s.grid) notes.push('No onshore substation: it stands at the grid connection point.');
    if (!s.substations.length) notes.push('Offshore substations are placed by the design.');
    if (settings.code.pq.length < 2) errors.push('The P-Q requirement needs at least two rows. Choose a grid code under "Grid code requirements".');
    if (settings.code.uq.length < 2) errors.push('The U-Q requirement needs at least two rows. Choose a grid code under "Grid code requirements".');
    [['pq', 'P-Q'], ['uq', 'U-Q']].forEach(([key, name]) => {
        if (settings.code[key].some((r) => r.slice(1).some((v) => !Number.isFinite(v)) || !Number.isFinite(r[0]))) errors.push(`The ${name} requirement has an empty cell.`);
        else if (settings.code[key].some((r) => r[1] > r[2])) errors.push(`The ${name} requirement has Q min above Q max.`);
    });
    ['array_voltages', 'circuits_per_station', 'sea_materials', 'landfall_materials', 'land_materials'].forEach((key) => {
        if (!settings.options[key].length) errors.push(`Tick at least one value for "${STEPS.find((x) => x.id === 'options').fields.find((f) => f.key === key).label}".`);
    });
    const kv = Number(settings.grid.kv);
    if (settings.options.export_voltages.length && settings.options.export_voltages.every((v) => Number(v) > kv * 1.06)) {
        errors.push('Every ticked export voltage is above the grid voltage.');
    }
    const { s_sc_max_mva: top, s_sc_min_mva: low } = settings.grid;
    if (top !== '' && low !== '' && Number(low) > Number(top)) errors.push('The minimum short-circuit power is above the maximum.');
    return { errors, notes };
}

/** Request of the backend study (owf_design_electrisim.py). */
export function buildRequest(data, settings, codeName = '') {
    const s = siteSummary(data);
    const req = { typ: 'OffshoreWindFarmDesign' };
    const put = (part, key, value) => {
        if (value === '' || value === undefined || (Array.isArray(value) && !value.length)) return;
        (req[part] ||= {})[key] = value;
    };
    STEPS.forEach((step) => step.fields.forEach((f) => {
        const v = settings[step.id][f.key];
        put(f.part || step.part, f.key, f.many ? v.map((x) => (Number.isFinite(Number(x)) ? Number(x) : x)) : v);
    }));
    req.frequency = Number(req.grid.frequency);
    delete req.grid.frequency;
    const { frt_residual_pu: residual_pu, frt_duration_ms, ...code } = req.grid_code;
    const table = (rows, x) => ({ [x]: rows.map((r) => r[0]), q_min_pu: rows.map((r) => r[1]), q_max_pu: rows.map((r) => r[2]) });
    req.grid_code = {
        ...code, name: codeName || 'User-defined', pq: table(settings.code.pq, 'p_pu'), uq: table(settings.code.uq, 'u_pu'),
        frt: { residual_pu, duration_s: frt_duration_ms / 1000 }
    };
    if (settings.turbine.q_curve.length > 1) {
        req.turbine.q_curve = settings.turbine.q_curve.map(([p, lo, hi]) => ({ p_mw: p, q_min_mvar: lo, q_max_mvar: hi }));
    }
    req.site = {
        turbines: s.turbines.map(point), substations: s.substations.map(point),
        areas: (data.areas || []).map(ring), exclusions: (data.exclusions || []).map(ring),
        corridors: (data.corridors || []).map((c) => ({ ...ring(c), kind: c.kind === 'line' ? 'line' : 'area', use: c.use || 'sea' }))
    };
    [['landfall', s.landfall], ['onshore_substation', s.onshore], ['grid_point', s.grid]].forEach(([key, node]) => {
        if (node) req.site[key] = { name: node.name, lat: round(node.lat), lng: round(node.lng) };
    });
    Object.entries(settings.lengths).forEach(([key, v]) => { if (v !== '') req.site[key] = Number(v); });
    return req;
}

/** Changes when anything that enters the design changes; used to mark old results. */
export const designSignature = (data, settings) => JSON.stringify(buildRequest(data, settings));

/** Number of buses that decides about the subscription: the generated network has at least these. */
export const busCount = (data) => 2 * siteSummary(data).turbines.length + 4;

/** An example off a straight coast: 60 turbines, an anchorage in the way of the cable, landfall, onshore substation. */
export function exampleSite() {
    const area = [[54.945, 17.02], [54.998, 17.10], [54.985, 17.29], [54.905, 17.31], [54.872, 17.13]];
    const zone = [[54.80, 17.10], [54.83, 17.24], [54.77, 17.28], [54.745, 17.13]];
    const turbines = placeTurbinesInPolygon(area, 40, 1.35, { angleDeg: 12, staggered: true })
        .map((p, i) => ({ id: `t${i + 1}`, type: TURBINE, name: `WT${String(i + 1).padStart(2, '0')}`, lat: p.lat, lng: p.lng, vn_kv: 66, p_mw: 15, area_id: 'area_1' }));
    return {
        nodes: [...turbines,
            { id: 'lf', type: LANDFALL, name: 'Landfall', lat: 54.69, lng: 17.06 },
            { id: 'on', type: ONSHORE_SUBSTATION, name: 'Onshore substation', lat: 54.635, lng: 17.02 },
            { id: 'poc', type: GRID_POINT, name: 'Grid connection', lat: 54.622, lng: 17.035 }],
        cables: [],
        areas: [{ id: 'area_1', name: 'Wind farm', coords: area, turbineCount: turbines.length, minDistanceKm: 1.35, angleDeg: 12, staggered: true, p_mw: 15 }],
        exclusions: [{ id: 'zone_1', name: 'Anchorage', coords: zone }]
    };
}

/** Array cables and offshore substations of a result, drawn over the map. */
export function resultOverlay(result, data) {
    const at = new Map((data.nodes || []).map((x) => [x.id, [x.lat, x.lng]]));
    (result.layout.stations || []).forEach((s) => at.set(s.id, [s.lat, s.lng]));
    const line = (s) => (s.route && s.route.length > 1 ? s.route : s.coords && s.coords.length > 1 ? s.coords : [at.get(s.from), at.get(s.to)]);
    const array = result.layout.sections.map((s) => ({
        coords: line(s), rank: s.cable, open: !!s.normally_open,
        tooltip: `${(result.layout.cables[s.cable] || {}).name || ''}, ${Number(s.length_km).toFixed(2)} km` + (s.normally_open ? ', normally open' : `, ${Number(s.load_mw).toFixed(0)} MW`)
    })).filter((s) => s.coords.every(Boolean));
    const cables = result.design.cables;
    const routes = (result.routes || []).filter((r) => r.coords.length > 1).map((r) => ({
        coords: r.coords, use: r.use, tooltip: `${r.name}: ${Number(r.km ?? polylineLengthKm(r.coords)).toFixed(1)} km, ${(cables[r.use] || {}).name || ''}`
    }));
    return { array, routes, stations: result.layout.stations || [] };
}

/** The input data as rows for the Excel report: [step, field, value, unit]. */
export function inputRows(data, settings, codeName) {
    const s = siteSummary(data);
    const place = (node) => (node ? `${node.lat.toFixed(6)}, ${node.lng.toFixed(6)}` : 'not given');
    const rows = [['Site', 'Wind turbines', s.turbines.length, ''], ['Site', 'Landfall', place(s.landfall), '°'], ['Site', 'Onshore substation', place(s.onshore), '°'],
        ['Site', 'Grid connection point', place(s.grid), '°'], ['Site', 'Offshore substations on the map', s.substations.length, ''],
        ['Site', 'Exclusion zones', (data.exclusions || []).length, ''], ['Site', 'Cable corridors', (data.corridors || []).length, ''],
        ['Grid code requirements', 'Grid code', codeName, '']];
    [['pq', 'P-Q requirement, P', 'pu of installed power'], ['uq', 'U-Q requirement, U', 'pu']].forEach(([key, label, unit]) =>
        settings.code[key].forEach(([x, lo, hi]) => rows.push(['Grid code requirements', `${label} = ${x}`, `Q ${lo} to ${hi}`, unit === 'pu' ? 'pu of installed power' : unit])));
    STEPS.forEach((step) => step.fields.forEach((f) => {
        const v = settings[step.id][f.key];
        const name = (x) => (f.options ? (f.options.find((o) => o[0] === x) || [x, x])[1] : x);
        rows.push([step.title, f.label, Array.isArray(v) ? v.map(name).join(', ') || 'default' : typeof v === 'boolean' ? (v ? 'yes' : 'no') : v === '' ? f.attrs?.placeholder || 'default' : name(v), f.unit || '']);
    }));
    return rows;
}
