// elementCatalog.js - the element types the AI agent can place on the diagram.
//
// For each type: the palette look (symbol and size, as in the Electrical palette), the
// configure function that gives it the same data as a palette drop, its terminals with the
// connection pins of Graph.getAllConnectionConstraints, where it is placed by default and the
// parameters shown in summaries. No DOM, no mxGraph: unit-tested in Node.

const IMG = 'images/electrical/';
const IMAGE_BASE = 'pointerEvents=1;verticalLabelPosition=bottom;shadow=0;dashed=0;align=center;html=1;' +
    'verticalAlign=top;aspect=fixed;imageAspect=1;fillColor=none;strokeColor=none;shape=image;image=' + IMG;

/** Palette busbar: a bar three times as thick as a wire, with a connection point every 5 %. */
export function busbarStyle(shape = 'Bus') {
    const pts = [[0, 0.5]];
    for (let x = 5; x < 100; x += 5) pts.push([x / 100, 0.5, 0]);
    pts.push([1, 0.5]);
    const extra = shape === 'DC Bus' ? ';strokeColor=#c2410c' : '';
    return `shape=line;strokeWidth=3;html=1;shapeELXXX=${shape};points=${JSON.stringify(pts)}${extra}`;
}

function img(symbol, shape) {
    return `${IMAGE_BASE}${symbol};shapeELXXX=${shape}`;
}

const TOP = [0.5, 0];
const BOTTOM = [0.5, 1];
const LOAD_STEM = [0.5, 2 / 64];

/**
 * kind: 'bus' (busbar), 'device' (one terminal), 'branch' (two terminals), 'trafo3w' (three).
 * terminals: input field -> connection pin [x, y] in the cell (0..1).
 * side: where a one-terminal device goes relative to its busbar when no position is given.
 */
export const ELEMENT_TYPES = {
    'Bus': {
        kind: 'bus', configure: 'configureBusAttributes', style: busbarStyle('Bus'), w: 240, h: 10,
        keyParams: ['vn_kv'],
        summary: 'AC busbar (node). Every element connects to busbars. vn_kv = nominal voltage (kV).',
    },
    'DC Bus': {
        kind: 'bus', dc: true, configure: 'configureDcBusAttributes', style: busbarStyle('DC Bus'), w: 160, h: 10,
        keyParams: ['vn_kv'],
        summary: 'DC busbar for VSC / Load DC / Source DC; two of them are joined with add_line (length and r_ohm_per_km count). vn_kv = DC voltage (kV). Every DC network needs one VSC with control_mode_dc vm_pu, or a Source DC.',
    },
    'External Grid': {
        kind: 'device', configure: 'configureExternalGridAttributes', style: img('sym-ext-grid.svg', 'External Grid'), w: 56, h: 56,
        terminals: { bus: BOTTOM }, side: 'above',
        keyParams: ['vm_pu', 'va_degree', 's_sc_max_mva', 's_sc_min_mva', 'rx_max'],
        summary: 'Grid infeed / slack (voltage reference). vm_pu setpoint, s_sc_max_mva short-circuit power.',
    },
    'Generator': {
        kind: 'device', configure: 'configureGeneratorAttributes', style: img('sym-generator.svg', 'Generator'), w: 56, h: 56,
        terminals: { bus: TOP }, side: 'below',
        keyParams: ['p_mw', 'vm_pu', 'sn_mva', 'vn_kv', 'slack', 'xdss_pu', 'cos_phi'],
        summary: 'Synchronous generator (PV node): p_mw, vm_pu setpoint, sn_mva, vn_kv, xdss_pu (subtransient reactance).',
    },
    'Static Generator': {
        kind: 'device', configure: 'configureStaticGeneratorAttributes', style: img('sym-static-gen.svg', 'Static Generator'), w: 56, h: 56,
        terminals: { bus: TOP }, side: 'below',
        keyParams: ['p_mw', 'q_mvar', 'sn_mva', 'generator_type'],
        summary: 'Converter-connected generation (PV plant, PQ injection): p_mw, q_mvar, sn_mva.',
    },
    'Wind Turbine': {
        kind: 'device', configure: 'configureWindTurbineAttributes', style: img('sym-wind-turbine.svg', 'Wind Turbine'), w: 56, h: 56,
        terminals: { bus: TOP }, side: 'below',
        keyParams: ['p_mw', 'q_mvar', 'sn_mva', 'wind_speed_ms'],
        summary: 'Wind turbine (static generator with a power curve): sn_mva, wind_speed_ms, p_mw, q_mvar.',
    },
    'Asymmetric Static Generator': {
        kind: 'device', configure: 'configureAsymmetricStaticGeneratorAttributes', style: img('sym-asym-static-gen.svg', 'Asymmetric Static Generator'), w: 56, h: 54,
        terminals: { bus: TOP }, side: 'below',
        keyParams: ['p_a_mw', 'p_b_mw', 'p_c_mw', 'q_a_mvar', 'q_b_mvar', 'q_c_mvar'],
        summary: 'Unbalanced generator, per-phase P/Q.',
    },
    'Load': {
        kind: 'device', configure: 'configureLoadAttributes', style: img('sym-load.svg', 'Load'), w: 44, h: 56,
        terminals: { bus: LOAD_STEM }, side: 'below',
        keyParams: ['p_mw', 'q_mvar', 'sn_mva', 'const_z_percent', 'const_i_percent'],
        summary: 'Constant-power load: p_mw, q_mvar.',
    },
    'Asymmetric Load': {
        kind: 'device', configure: 'configureAsymmetricLoadAttributes', style: img('sym-asym-load.svg', 'Asymmetric Load'), w: 44, h: 56,
        terminals: { bus: LOAD_STEM }, side: 'below',
        keyParams: ['p_a_mw', 'p_b_mw', 'p_c_mw', 'q_a_mvar', 'q_b_mvar', 'q_c_mvar'],
        summary: 'Unbalanced load, per-phase P/Q.',
    },
    'Motor': {
        kind: 'device', configure: 'configureMotorAttributes', style: img('sym-motor.svg', 'Motor'), w: 56, h: 56,
        terminals: { bus: [0.5, 12 / 64] }, side: 'below',
        keyParams: ['pn_mech_mw', 'cos_phi', 'cos_phi_n', 'efficiency_n_percent', 'lrc_pu', 'vn_kv', 'loading_percent'],
        summary: 'Induction motor: pn_mech_mw, cos_phi, efficiency, lrc_pu (locked-rotor current), vn_kv.',
    },
    'Storage': {
        kind: 'device', configure: 'configureStorageAttributes', style: img('sym-storage.svg', 'Storage'), w: 56, h: 56,
        terminals: { bus: [0, 0.5] }, side: 'below',
        keyParams: ['p_mw', 'q_mvar', 'sn_mva', 'max_e_mwh', 'soc_percent', 'max_p_mw', 'min_p_mw'],
        summary: 'Battery storage (PCS): p_mw (+ = charging), sn_mva, max_e_mwh, soc_percent.',
    },
    'Shunt Reactor': {
        kind: 'device', configure: 'configureShuntReactorAttributes',
        style: 'pointerEvents=1;verticalLabelPosition=bottom;shadow=0;dashed=0;align=center;html=1;verticalAlign=top;shape=mxgraph.electrical.inductors.choke;shapeELXXX=Shunt Reactor',
        w: 28, h: 56, terminals: { bus: TOP }, side: 'below',
        keyParams: ['q_mvar', 'p_mw', 'vn_kv', 'step', 'max_step'],
        summary: 'Shunt reactor: q_mvar (positive = absorbs reactive power) at vn_kv.',
    },
    'Capacitor': {
        kind: 'device', configure: 'configureCapacitorAttributes', style: img('sym-capacitor.svg', 'Capacitor'), w: 35, h: 56,
        terminals: { bus: TOP }, side: 'below',
        keyParams: ['q_mvar', 'vn_kv', 'loss_factor', 'step', 'max_step'],
        summary: 'Shunt capacitor bank: q_mvar (rating, Mvar) at vn_kv.',
    },
    'Ward': {
        kind: 'device', configure: 'configureWardAttributes', style: img('sym-ward.svg', 'Ward'), w: 56, h: 29,
        terminals: { bus: TOP }, side: 'below',
        keyParams: ['ps_mw', 'qs_mvar', 'pz_mw', 'qz_mvar'],
        summary: 'Ward equivalent (PQ + constant impedance).',
    },
    'Extended Ward': {
        kind: 'device', configure: 'configureExtendedWardAttributes', style: img('sym-ext-ward.svg', 'Extended Ward'), w: 56, h: 29,
        terminals: { bus: TOP }, side: 'below',
        keyParams: ['ps_mw', 'qs_mvar', 'pz_mw', 'qz_mvar', 'r_ohm', 'x_ohm', 'vm_pu'],
        summary: 'Extended Ward equivalent (Ward + voltage source behind impedance).',
    },
    'SVC': {
        kind: 'device', configure: 'configureSVCAttributes', style: img('sym-svc.svg', 'SVC'), w: 48, h: 56,
        terminals: { bus: TOP }, side: 'below',
        keyParams: ['x_l_ohm', 'x_cvar_ohm', 'set_vm_pu', 'controllable'],
        summary: 'Static var compensator (voltage control).',
    },
    'SSC': {
        kind: 'device', configure: 'configureSSCAttributes', style: img('sym-ssc.svg', 'SSC'), w: 50, h: 84,
        terminals: { bus: TOP }, side: 'below',
        keyParams: ['r_ohm', 'x_ohm', 'set_vm_pu', 'controllable'],
        summary: 'STATCOM (static synchronous compensator, voltage control).',
    },
    'Load DC': {
        kind: 'device', dc: true, configure: 'configureLoadDcAttributes', style: img('sym-load-dc.svg', 'Load DC'), w: 43, h: 56,
        terminals: { bus: LOAD_STEM }, side: 'below',
        keyParams: ['p_mw'],
        summary: 'DC load on a DC Bus: p_mw.',
    },
    'Source DC': {
        kind: 'device', dc: true, configure: 'configureSourceDcAttributes', style: img('sym-source-dc.svg', 'Source DC'), w: 56, h: 56,
        terminals: { bus: [0.5, 0.05] }, side: 'below',
        keyParams: ['vm_pu'],
        summary: 'DC voltage source on a DC Bus: vm_pu.',
    },
    'Transformer': {
        kind: 'branch', configure: 'configureTransformerAttributes', style: img('sym-transformer-v.svg', 'Transformer'), w: 48, h: 72,
        terminals: { hv_bus: [0.5, 4 / 90], lv_bus: [0.5, 86 / 90] },
        keyParams: ['sn_mva', 'vn_hv_kv', 'vn_lv_kv', 'vk_percent', 'vkr_percent', 'vector_group', 'tap_pos', 'parallel'],
        summary: 'Two-winding transformer between hv_bus and lv_bus: sn_mva, vn_hv_kv, vn_lv_kv, vk_percent, vkr_percent, pfe_kw, i0_percent, vector_group (e.g. Dyn11 -> "Dyn", shift_degree 150). Winding voltages should match the busbars.',
    },
    'Three Winding Transformer': {
        kind: 'trafo3w', configure: 'configureThreeWindingTransformerAttributes', style: img('sym-3w-transformer.svg', 'Three Winding Transformer'), w: 72, h: 72,
        terminals: { hv_bus: [3 / 90, 37 / 95], mv_bus: [87 / 90, 37 / 95], lv_bus: [0.5, 87 / 95] },
        keyParams: ['sn_hv_mva', 'sn_mv_mva', 'sn_lv_mva', 'vn_hv_kv', 'vn_mv_kv', 'vn_lv_kv', 'vk_hv_percent', 'vk_mv_percent', 'vk_lv_percent', 'vector_group'],
        summary: 'Three-winding transformer between hv_bus, mv_bus and lv_bus.',
    },
    'Impedance': {
        kind: 'branch', configure: 'configureImpedanceAttributes', style: img('sym-impedance.svg', 'Impedance'), w: 56, h: 21,
        terminals: { from_bus: [0, 0.5], to_bus: [1, 0.5] },
        keyParams: ['r_pu', 'x_pu', 'sn_mva'],
        summary: 'Series impedance between from_bus and to_bus (per unit on sn_mva).',
    },
    'TCSC': {
        kind: 'branch', configure: 'configureTCSCAttributes', style: img('sym-tcsc.svg', 'TCSC'), w: 80, h: 40,
        terminals: { from_bus: [0, 28 / 48], to_bus: [1, 28 / 48] },
        keyParams: ['x_l_ohm', 'x_cvar_ohm', 'set_p_to_mw', 'controllable'],
        summary: 'Thyristor-controlled series capacitor between from_bus and to_bus. x_cvar_ohm negative; set_p_to_mw = power at to_bus, negative when it delivers there.',
    },
    'Switch': {
        kind: 'branch', configure: 'configureSwitchAttributes', style: img('sym-switch-closed.svg', 'Switch'), w: 56, h: 29,
        terminals: { from_bus: [0, 22 / 40], to_bus: [1, 22 / 40] }, optionalTerminals: ['to_bus'],
        keyParams: ['closed', 'type', 'in_ka'],
        summary: 'Switch / circuit breaker. Between two busbars (bus coupler), or on a line end: connect from_bus only, then add_line between two such switches. closed = "true"/"false", type CB/LS/LBS/DS.',
    },
    'VSC': {
        kind: 'branch', configure: 'configureVscAttributes', style: img('sym-vsc.svg', 'VSC'), w: 70, h: 42,
        terminals: { from_bus: [0, 0.5], to_bus: [1, 0.5] },
        keyParams: ['r_ohm', 'x_ohm', 'r_dc_ohm', 'control_mode_ac', 'control_value_ac', 'control_mode_dc', 'control_value_dc'],
        summary: 'Voltage source converter: from_bus = AC busbar, to_bus = DC Bus. control_mode_ac vm_pu / q_mvar (positive absorbed) / slack (grid-forming, for an AC network without another source), control_mode_dc vm_pu (holds the DC voltage) / p_mw (positive: from DC into AC).',
    },
    'B2B VSC': {
        kind: 'branch', configure: 'configureB2bVscAttributes', style: img('sym-b2b-vsc.svg', 'B2B VSC'), w: 100, h: 37,
        terminals: { from_bus: [0, 0.5], to_bus: [1, 0.5] },
        keyParams: ['r_ohm', 'x_ohm', 'control_mode_ac', 'control_value_ac', 'control_mode_dc', 'control_value_dc'],
        summary: 'Back-to-back converter between two AC busbars: control_value_dc = MW from from_bus to to_bus, control_mode_ac / control_value_ac hold at to_bus (vm_pu, q_mvar, or slack for a network without another source).',
    },
    'DC Line': {
        kind: 'branch', configure: 'configureDCLineAttributes', style: img('sym-dc-line.svg', 'DC Line'), w: 56, h: 36,
        terminals: { from_bus: [2 / 70, 0.5], to_bus: [68 / 70, 0.5] },
        keyParams: ['p_mw', 'loss_percent', 'loss_mw', 'vm_from_pu', 'vm_to_pu'],
        summary: 'pandapower DC line (HVDC link modelled as P transfer) between two AC busbars.',
    },
};

/** The Line is an edge between two busbars (or two switches), not a palette symbol. */
export const LINE_TYPE = {
    keyParams: ['length_km', 'r_ohm_per_km', 'x_ohm_per_km', 'c_nf_per_km', 'max_i_ka', 'type', 'parallel'],
    summary: 'Line or cable between two busbars: length_km, r_ohm_per_km, x_ohm_per_km, c_nf_per_km, max_i_ka, type ("cs" cable, "ol" overhead line), parallel.',
};

export const PLACEABLE_TYPES = Object.keys(ELEMENT_TYPES).filter(t => ELEMENT_TYPES[t].kind !== 'bus');

/** Terminal fields that a type needs (all of them unless listed as optional). */
export function requiredTerminals(type) {
    const t = ELEMENT_TYPES[type];
    if (!t || !t.terminals) return [];
    const optional = new Set(t.optionalTerminals || []);
    return Object.keys(t.terminals).filter(k => !optional.has(k));
}

/** shapeELXXX value of a style string ('' if none). */
export function shapeOfStyle(style) {
    const m = /(?:^|;)shapeELXXX=([^;]*)/.exec(String(style || ''));
    return m ? m[1].trim() : '';
}

/** Canonical type name for a user/model spelling ("ext grid", "transformer 2w", "sgen" ...). */
export function canonicalType(name) {
    if (name == null) return null;
    const raw = String(name).trim();
    if (ELEMENT_TYPES[raw]) return raw;
    const k = raw.toLowerCase().replace(/[\s_-]+/g, ' ').trim();
    const aliases = {
        'bus': 'Bus', 'busbar': 'Bus', 'node': 'Bus', 'dc bus': 'DC Bus',
        'external grid': 'External Grid', 'ext grid': 'External Grid', 'grid': 'External Grid', 'slack': 'External Grid',
        'generator': 'Generator', 'gen': 'Generator', 'synchronous generator': 'Generator',
        'static generator': 'Static Generator', 'sgen': 'Static Generator', 'pv': 'Static Generator',
        'wind turbine': 'Wind Turbine', 'wtg': 'Wind Turbine', 'wind': 'Wind Turbine',
        'asymmetric static generator': 'Asymmetric Static Generator',
        'load': 'Load', 'asymmetric load': 'Asymmetric Load', 'motor': 'Motor',
        'storage': 'Storage', 'battery': 'Storage', 'bess': 'Storage',
        'shunt reactor': 'Shunt Reactor', 'reactor': 'Shunt Reactor', 'shunt': 'Shunt Reactor',
        'capacitor': 'Capacitor', 'capacitor bank': 'Capacitor',
        'ward': 'Ward', 'extended ward': 'Extended Ward', 'xward': 'Extended Ward',
        'svc': 'SVC', 'ssc': 'SSC', 'statcom': 'SSC',
        'load dc': 'Load DC', 'dc load': 'Load DC', 'source dc': 'Source DC', 'dc source': 'Source DC',
        'transformer': 'Transformer', 'trafo': 'Transformer', 'two winding transformer': 'Transformer', '2w transformer': 'Transformer',
        'three winding transformer': 'Three Winding Transformer', 'trafo3w': 'Three Winding Transformer', '3w transformer': 'Three Winding Transformer',
        'impedance': 'Impedance', 'tcsc': 'TCSC', 'switch': 'Switch', 'breaker': 'Switch', 'circuit breaker': 'Switch',
        'vsc': 'VSC', 'b2b vsc': 'B2B VSC', 'dc line': 'DC Line',
    };
    return aliases[k] || Object.keys(ELEMENT_TYPES).find(t => t.toLowerCase() === k) || null;
}

/**
 * Parameter list of a configured element value: attributes in order, grouped under the
 * section markers the dialogs use ("Load_flow_parameters" = ""). Returns
 * [{ section, params: [{ name, value }] }].
 */
export function groupParameters(attrPairs) {
    const groups = [];
    let current = { section: 'General', params: [] };
    groups.push(current);
    for (const [name, value] of attrPairs) {
        if (/_parameters$/i.test(name) && (value === '' || value == null)) {
            current = { section: name.replace(/_parameters$/i, '').replace(/_/g, ' '), params: [] };
            groups.push(current);
            continue;
        }
        current.params.push({ name, value });
    }
    return groups.filter(g => g.params.length);
}

/** Attributes that are bookkeeping, not model data (hidden from the agent, never written by it). */
export const INTERNAL_ATTRIBUTES = new Set([
    'label', 'placeholder', 'placeholderId', 'parameters', 'rowDefsLineLibrary', 'from_bus', 'to_bus',
    'bessPlantRole', 'pp_import_bus', 'pp_import_element', 'term_label_0', 'term_label_1', 'term_label_2',
]);

export function isSectionMarker(name, value) {
    return /_parameters$/i.test(name) && (value === '' || value == null);
}

/**
 * Snap a busbar connection point to the 5 % grid of the palette busbar, kept off the very ends.
 */
export function snapBusFraction(f) {
    const v = Math.max(0.05, Math.min(0.95, Number.isFinite(f) ? f : 0.5));
    return Math.round(v * 20) / 20;
}

/** The point of a busbar straight above or below x, so that the wire has no bend; the nearest tap beside the bar. */
export function busFractionAt(bar, x) {
    const f = (x - bar.x) / (bar.w || 1);
    return f >= 0.02 && f <= 0.98 ? Number(f.toFixed(5)) : snapBusFraction(f);
}

/** Edge style from a pin on a device to a point on a busbar (orthogonal, no arrows). */
export function connectorStyle(pin, busFraction, shape = 'NotEditableLine') {
    return 'edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=none;startArrow=none;' +
        `exitX=${round4(pin[0])};exitY=${round4(pin[1])};exitDx=0;exitDy=0;exitPerimeter=0;` +
        `entryX=${busFraction};entryY=0.5;entryDx=0;entryDy=0;entryPerimeter=0;shapeELXXX=${shape}`;
}

/** Edge style of a Line between two busbars. */
export function lineStyle(fromFraction, toFraction, fromY = 0.5, toY = 0.5) {
    return 'edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=none;startArrow=none;' +
        `exitX=${fromFraction};exitY=${fromY};exitDx=0;exitDy=0;exitPerimeter=0;` +
        `entryX=${toFraction};entryY=${toY};entryDx=0;entryDy=0;entryPerimeter=0;shapeELXXX=Line`;
}

function round4(v) {
    return Math.round(v * 10000) / 10000;
}

/**
 * Free x for a new device along a busbar: the first slot (left to right, `pitch` apart) whose
 * [x, x + w] does not overlap an occupied interval. Returns { x, needWidth } where needWidth is
 * the busbar width that would fit the slot (> bus width when the bar has to grow).
 */
export function freeSlotOnBus(bus, occupied, w, pitch = 90, margin = 30) {
    const start = bus.x + margin;
    for (let i = 0; i < 400; i++) {
        const x = start + i * pitch;
        const clash = occupied.some(o => x < o.x + o.w + 12 && x + w + 12 > o.x);
        if (!clash) {
            const needWidth = Math.max(bus.w, x + w + margin - bus.x);
            return { x, needWidth };
        }
    }
    return { x: bus.x + bus.w + margin, needWidth: bus.w + w + 2 * margin };
}

/** Horizontal centre for an element between two busbars (centre of their overlap, else midpoint). */
export function centreBetween(a, b) {
    const lo = Math.max(a.x, b.x);
    const hi = Math.min(a.x + a.w, b.x + b.w);
    if (hi - lo >= 20) return (lo + hi) / 2;
    return ((a.x + a.w / 2) + (b.x + b.w / 2)) / 2;
}
