/**
 * The data of an element that are looked at and changed most, for the panel beside the diagram. Everything else is in the
 * dialog of the element.
 */
const field = (name, label, unit = '') => ({ name, label, unit });
const choice = (name, label, options) => ({ name, label, options });
const yesNo = (name, label) => ({ name, label, check: true });

const VOLTAGE = field('vn_kv', 'Nominal voltage', 'kV');
const P = field('p_mw', 'Active power', 'MW');
const Q = field('q_mvar', 'Reactive power', 'Mvar');
const SN = field('sn_mva', 'Rated power', 'MVA');
const SCALING = field('scaling', 'Scaling');
const phases = (name, label, unit) => ['a', 'b', 'c'].map((phase, i) => field(name.replace('#', phase), `${label}${i + 1}`, unit));
const VECTOR_GROUPS = ['Dyn', 'Yd', 'Yy', 'YNd', 'Dd', 'Yz', 'Dz'].map((group) => [group, group]);
const SHUNT = [field('q_mvar', 'Reactive power', 'Mvar'), field('vn_kv', 'Rated voltage', 'kV'), field('step', 'Step'), field('max_step', 'Steps in all')];

export const FIELDS = {
    Bus: [VOLTAGE],
    'DC Bus': [VOLTAGE],
    'External Grid': [
        field('vm_pu', 'Voltage', 'p.u.'), field('va_degree', 'Angle', '°'), field('s_sc_max_mva', 'S″k max', 'MVA'), field('s_sc_min_mva', 'S″k min', 'MVA'),
        field('rx_max', 'R/X max')
    ],
    Generator: [P, field('vm_pu', 'Voltage setpoint', 'p.u.'), SN, field('vn_kv', 'Rated voltage', 'kV'), field('xdss_pu', 'Reactance x″d', 'p.u.')],
    'Static Generator': [P, Q, SN, SCALING],
    'Wind Turbine': [field('wind_speed_ms', 'Wind speed', 'm/s'), P, Q, SN],
    'Asymmetric Static Generator': [...phases('p_#_mw', 'P', 'MW'), ...phases('q_#_mvar', 'Q', 'Mvar')],
    Load: [P, Q, SCALING],
    'Asymmetric Load': [...phases('p_#_mw', 'P', 'MW'), ...phases('q_#_mvar', 'Q', 'Mvar')],
    Motor: [
        field('pn_mech_mw', 'Mechanical power', 'MW'), field('cos_phi', 'cos φ'), field('efficiency_n_percent', 'Efficiency', '%'), field('loading_percent', 'Loading', '%'),
        field('vn_kv', 'Rated voltage', 'kV')
    ],
    Storage: [field('p_mw', 'Power (+ charging)', 'MW'), Q, SN, field('max_e_mwh', 'Capacity', 'MWh'), field('soc_percent', 'State of charge', '%')],
    'Shunt Reactor': SHUNT,
    Capacitor: SHUNT,
    Ward: [field('ps_mw', 'P constant', 'MW'), field('qs_mvar', 'Q constant', 'Mvar'), field('pz_mw', 'P impedance', 'MW'), field('qz_mvar', 'Q impedance', 'Mvar')],
    'Extended Ward': [
        field('ps_mw', 'P constant', 'MW'), field('qs_mvar', 'Q constant', 'Mvar'), field('pz_mw', 'P impedance', 'MW'), field('qz_mvar', 'Q impedance', 'Mvar'),
        field('r_ohm', 'Resistance', 'Ω'), field('x_ohm', 'Reactance', 'Ω'), field('vm_pu', 'Voltage setpoint', 'p.u.')
    ],
    SVC: [field('x_l_ohm', 'Reactor', 'Ω'), field('x_cvar_ohm', 'Capacitor', 'Ω'), field('set_vm_pu', 'Voltage setpoint', 'p.u.')],
    SSC: [field('r_ohm', 'Resistance', 'Ω'), field('x_ohm', 'Reactance', 'Ω'), field('set_vm_pu', 'Voltage setpoint', 'p.u.')],
    TCSC: [field('x_l_ohm', 'Reactor', 'Ω'), field('x_cvar_ohm', 'Capacitor', 'Ω'), field('set_p_to_mw', 'Power setpoint', 'MW')],
    'Load DC': [P],
    'Source DC': [field('vm_pu', 'Voltage', 'p.u.')],
    Transformer: [
        SN, field('vn_hv_kv', 'High voltage', 'kV'), field('vn_lv_kv', 'Low voltage', 'kV'), field('vk_percent', 'Short-circuit uk', '%'), field('vkr_percent', 'Losses ukr', '%'),
        choice('vector_group', 'Vector group', VECTOR_GROUPS), field('shift_degree', 'Phase shift', '°'), field('tap_pos', 'Tap position'), field('parallel', 'In parallel')
    ],
    'Three Winding Transformer': [
        field('sn_hv_mva', 'Rated power HV', 'MVA'), field('sn_mv_mva', 'Rated power MV', 'MVA'), field('sn_lv_mva', 'Rated power LV', 'MVA'),
        field('vn_hv_kv', 'Voltage HV', 'kV'), field('vn_mv_kv', 'Voltage MV', 'kV'), field('vn_lv_kv', 'Voltage LV', 'kV'),
        field('vk_hv_percent', 'uk HV-MV', '%'), field('vk_mv_percent', 'uk MV-LV', '%'), field('vk_lv_percent', 'uk HV-LV', '%')
    ],
    'Transformer 1ph': [field('sn_kva', 'Rated power', 'kVA'), field('vn_hv_kv', 'High voltage', 'kV'), field('vn_lv_kv', 'Low voltage', 'kV'), field('vk_percent', 'Short-circuit uk', '%'), field('tap_pos', 'Tap position')],
    Impedance: [field('r_pu', 'Resistance', 'p.u.'), field('x_pu', 'Reactance', 'p.u.'), SN],
    Switch: [yesNo('closed', 'Closed'), choice('type', 'Type', [['CB', 'Circuit breaker'], ['LBS', 'Load break switch'], ['LS', 'Load switch'], ['DS', 'Disconnector']]), field('in_ka', 'Rated current', 'kA')],
    VSC: [field('r_ohm', 'Resistance', 'Ω'), field('x_ohm', 'Reactance', 'Ω'), field('r_dc_ohm', 'DC resistance', 'Ω')],
    'B2B VSC': [field('r_ohm', 'Resistance', 'Ω'), field('x_ohm', 'Reactance', 'Ω'), field('r_dc_ohm', 'DC resistance', 'Ω')],
    'DC Line': [P, field('loss_percent', 'Losses', '%'), field('loss_mw', 'Fixed losses', 'MW'), field('vm_from_pu', 'Voltage from', 'p.u.'), field('vm_to_pu', 'Voltage to', 'p.u.')],
    Line: [
        field('length_km', 'Length', 'km'), field('r_ohm_per_km', 'Resistance', 'Ω/km'), field('x_ohm_per_km', 'Reactance', 'Ω/km'), field('c_nf_per_km', 'Capacitance', 'nF/km'),
        field('max_i_ka', 'Rated current', 'kA'), field('parallel', 'In parallel'), choice('type', 'Type', [['cs', 'Cable'], ['ol', 'Overhead line']])
    ],
    'Line 1ph': [field('length_km', 'Length', 'km'), field('r_ohm_per_km', 'Resistance', 'Ω/km'), field('x_ohm_per_km', 'Reactance', 'Ω/km')],
    PVSystem: [field('irradiance', 'Irradiance', 'kW/m²'), field('pmpp', 'Peak power', 'kW'), field('kva', 'Inverter', 'kVA'), field('kv', 'Rated voltage', 'kV'), field('pf', 'cos φ')],
    'Load 1ph': [field('p_kw', 'Active power', 'kW'), field('q_kvar', 'Reactive power', 'kvar'), field('phase', 'Phase')],
    'Source 1ph': [field('vm_pu', 'Voltage', 'p.u.'), field('s_sc_max_mva', 'S″k max', 'MVA'), field('phase', 'Phase')],
    'Generator 1ph': [field('p_kw', 'Active power', 'kW'), field('q_kvar', 'Reactive power', 'kvar'), field('phase', 'Phase')]
};

/** How the sides of a branch are called, in the order of its terminals. */
export const SIDES = { Transformer: ['HV', 'LV'], 'Transformer 1ph': ['HV', 'LV'], 'Three Winding Transformer': ['HV', 'MV', 'LV'] };

export const isTrue = (value) => /^(?:true|1|yes)$/i.test(String(value == null ? '' : value).trim());

/** A yes or no as it is written in the data of this element already. */
export const yesText = (yes, before) => (/^[TF]/.test(before || '') ? (yes ? 'True' : 'False') : String(yes));

/**
 * What was typed as it goes into the data: "12,5" is 12.5.
 * @returns {string|null} null when it is not a number
 */
export function numberText(typed) {
    const text = String(typed).trim().replace(/\s/g, '').replace(',', '.');
    return /^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i.test(text) ? text.replace(/^\+/, '') : null;
}

/** A value as it is shown: without zeros at its end and without the noise of a conversion. */
export function shown(value) {
    const n = Number(value);
    if (value == null || String(value).trim() === '' || !Number.isFinite(n)) return value == null ? '' : String(value);
    return String(Number(n.toPrecision(7)));
}

/**
 * The lines of a result, "P[MW]: 3.000" as { label: 'P', value: '3.000', unit: 'MW' }.
 * @param {string} text as a study wrote it
 * @param {string} name of the element, which many studies write into the first line
 */
export function resultLines(text, name = '') {
    const lines = String(text || '').split('\n').map((line) => line.trim()).filter(Boolean);
    const isFigure = (line) => /^[^:=]*(?:\[[^\]]*\])?\s*[:=]\s*\S/.test(line);
    if (lines.length && (lines[0] === name || !isFigure(lines[0]))) lines.shift();
    return lines.map((line) => {
        const [, label, unit, value] = /^(.*?)\s*(?:\[([^\]]*)\])?\s*[:=]\s*(.*)$/.exec(line) || [null, '', '', line];
        // "@HV Q=1 Mvar into the busbar" is a sentence.
        return /^@/.test(line) ? { label: '', value: line, unit: '' } : { label, value, unit: unit && unit !== '-' ? unit : '' };
    });
}
