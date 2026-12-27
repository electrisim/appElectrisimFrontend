/**
 * The names of data fields as an engineer writes them, for tables with all of them: "sn_mva" is "Rated power [MVA]". No DOM:
 * tested in Node (scripts/column-titles.test.js).
 */
import { FIELDS } from './fields.js?v=8dc6c71a59';

/** By the end of a field name; the longest first. */
const UNITS = [
    ['ohm_per_km', '\u03a9/km'], ['nf_per_km', 'nF/km'], ['us_per_km', '\u00b5S/km'], ['eur_per_mwh', 'EUR/MWh'], ['eur_per_mw2', 'EUR/MW\u00b2'],
    ['percent', '%'], ['degree', '\u00b0'], ['mvar', 'Mvar'], ['kvar', 'kvar'], ['mva', 'MVA'], ['kva', 'kVA'], ['mwh', 'MWh'], ['ohm', '\u03a9'], ['mw', 'MW'], ['kw', 'kW'],
    ['kv', 'kV'], ['ka', 'kA'], ['pu', 'p.u.'], ['km', 'km'], ['ms', 'ms'], ['s', 's']
];

/** The rest of a field name, without its unit. */
const NAMES = {
    bus: 'Busbar', from_bus: 'From busbar', to_bus: 'To busbar', in_service: 'In service', parallel: 'In parallel', scaling: 'Scaling', vector_group: 'Vector group',
    vn: 'Rated voltage', vn_hv: 'Rated voltage HV', vn_mv: 'Rated voltage MV', vn_lv: 'Rated voltage LV', sn: 'Rated power', sn_hv: 'Rated power HV', sn_mv: 'Rated power MV',
    sn_lv: 'Rated power LV', vm: 'Voltage', va: 'Angle', set_vm: 'Voltage setpoint', max_vm: 'U max', min_vm: 'U min', max_loading: 'Max. loading', max_i: 'Rated current',
    vk: 'uk', vkr: 'ukr', vk_hv: 'uk HV-MV', vk_mv: 'uk MV-LV', vk_lv: 'uk HV-LV', vkr_hv: 'ukr HV-MV', vkr_mv: 'ukr MV-LV', vkr_lv: 'ukr HV-LV', vk0: 'uk0', vkr0: 'ukr0',
    vk0_hv: 'uk0 HV-MV', vk0_mv: 'uk0 MV-LV', vk0_lv: 'uk0 HV-LV', vkr0_hv: 'ukr0 HV-MV', vkr0_mv: 'ukr0 MV-LV', vkr0_lv: 'ukr0 HV-LV', vm_from: 'Voltage from', vm_to: 'Voltage to',
    pfe: 'Iron losses', i0: 'No-load current', shift: 'Phase shift', shift_mv: 'Phase shift MV', shift_lv: 'Phase shift LV', mag0: 'Zm0/Zk0', mag0_rx: 'Rm0/Xm0',
    tap_pos: 'Tap position', tap_neutral: 'Neutral tap', tap_min: 'Lowest tap', tap_max: 'Highest tap', tap_step: 'Tap step', tap_side: 'Tap side',
    length: 'Length', p: 'P', q: 'Q', p_a: 'P L1', p_b: 'P L2', p_c: 'P L3', q_a: 'Q L1', q_b: 'Q L2', q_c: 'Q L3', max_p: 'P max', min_p: 'P min', max_q: 'Q max', min_q: 'Q min',
    cos_phi: 'cos \u03c6', cos_phi_n: 'cos \u03c6 rated', tan_phi: 'tan \u03c6', pf: 'cos \u03c6', efficiency_n: 'Rated efficiency', lrc: 'Starting current', pn_mech: 'Mechanical power',
    s_sc_max: 'S\u2033k max', s_sc_min: 'S\u2033k min', rx: 'R/X', rx_max: 'R/X max', rx_min: 'R/X min', r0x0_max: 'R0/X0 max', r0x0_min: 'R0/X0 min', x0x_max: 'X0/X max',
    x0x_min: 'X0/X min', xdss: 'x\u2033d', rdss: 'R\u2033d', df: 'Derating factor', soc: 'State of charge', max_e: 'Capacity', min_e: 'Lowest energy',
    const_z: 'Constant impedance', const_i: 'Constant current', const_z_p: 'P at constant impedance', const_i_p: 'P at constant current', const_z_q: 'Q at constant impedance',
    const_i_q: 'Q at constant current', et: 'Between'
};
const WHOLE = {
    endtemp_degree: 'End temperature [\u00b0C]', wind_speed_ms: 'Wind speed [m/s]', irradiance: 'Irradiance [kW/m\u00b2]', rated_i_a: 'Rated current [A]', lrc_pu: 'Starting current [\u00d7 In]',
    kva: 'Rated power [kVA]', kv: 'Rated voltage [kV]', kvar: 'Q [kvar]', pmpp: 'Peak power [kW]'
};
const PER_KM = { r: 'R\u2032', x: 'X\u2032', c: 'C\u2032', g: 'G\u2032', r0: 'R0\u2032', x0: 'X0\u2032', c0: 'C0\u2032', g0: 'G0\u2032', rm: 'Rm\u2032', xm: 'Xm\u2032' };
const IMPEDANCE = /^(?:r|x|z|rn|xn|r2|x2|r_dc|x_l|x_cvar|z1_r|z1_x|z2_r|z2_x|z3_r|z3_x)$/;
const CAPITALS = /^(?:hv|mv|lv|dc|ac|cb|ct|pf|opf|pv|id|soc|ups|pss|h|k|ka|ta|te|tr)$/i;

const words = (name) => {
    const text = name.split('_').filter(Boolean).map((w) => (CAPITALS.test(w) ? w.toUpperCase() : /^[A-Z][a-z]/.test(w) ? w.toLowerCase() : w)).join(' ');
    return text[0].toUpperCase() + text.slice(1);
};

/**
 * @param {string} type the kind of element, as in FIELDS
 * @param {string} name of the field in the data
 */
export function columnTitle(type, name) {
    const known = (FIELDS[type] || []).find((field) => field.name === name);
    if (known) return known.unit ? `${known.label} [${known.unit}]` : known.label;
    if (WHOLE[name]) return WHOLE[name];
    if (NAMES[name]) return NAMES[name];
    if (/^I_\w+_a$/.test(name)) return `${name.slice(0, -2).replace('_', ' ')} [A]`; // settings of a relay
    const [end, unit] = UNITS.find(([ending]) => name.endsWith(`_${ending}`)) || ['', ''];
    const base = end ? name.slice(0, -end.length - 1) : name;
    const plain = base.toLowerCase();
    const title = (/per_km$/.test(end) && PER_KM[plain]) || (end === 'ohm' && IMPEDANCE.test(plain) && plain.replace(/_([rx])$/, ' $1').replace(/_(\w+)$/, ' $1').toUpperCase().replace(' L', ' L').replace('CVAR', 'C'))
        || NAMES[plain] || words(base);
    return unit ? `${title} [${unit}]` : title;
}
