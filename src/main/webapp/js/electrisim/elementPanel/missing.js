/** What still has to be entered before the network can be calculated. No DOM: tested in Node. */
import { FIELDS, isTrue } from './fields.js?v=8dc6c71a59';

/** Without these an element cannot be calculated. */
const NEEDED = {
    Bus: ['vn_kv'],
    'DC Bus': ['vn_kv'],
    Transformer: ['sn_mva', 'vn_hv_kv', 'vn_lv_kv', 'vk_percent'],
    'Three Winding Transformer': FIELDS['Three Winding Transformer'].map(({ name }) => name),
    Line: ['length_km'],
    Impedance: ['sn_mva'],
    Motor: ['pn_mech_mw'],
    Capacitor: ['q_mvar', 'vn_kv'],
    'Shunt Reactor': ['vn_kv'],
    'Load DC': ['p_mw']
};

/** Of these one is enough; the first is asked for. */
const ONE_OF = { Line: ['x_ohm_per_km', 'r_ohm_per_km'], Impedance: ['x_pu', 'r_pu'], Load: ['p_mw', 'q_mvar'], 'Shunt Reactor': ['q_mvar', 'p_mw'] };

/**
 * @param {string} type shapeELXXX
 * @param {(name: string) => string|null} get the data of the element
 * @returns {string[]} the names of the values that are still 0 or empty
 */
export function missingIn(type, get) {
    const service = get('in_service');
    if (service != null && service !== '' && !isTrue(service)) return [];
    const isZero = (name) => !(Math.abs(Number(get(name))) > 0);
    const one = ONE_OF[type] || [];
    return [...(NEEDED[type] || []).filter(isZero), ...(one.length && one.every(isZero) ? one.slice(0, 1) : [])];
}

/** The labels of such values: "length, reactance". */
export const labelsOf = (type, names) => names.map((name) => FIELDS[type].find((field) => field.name === name).label)
    .map((label) => (/^[A-Z][a-z]/.test(label) ? label[0].toLowerCase() + label.slice(1) : label)).join(', ');

/** Whether anything holds the voltage of the network: a grid, or a generator that is its slack. */
export const isSupplied = (elements) => elements.some(({ type, get }) => /^(?:External Grid|Source 1ph)$/.test(type) || (type === 'Generator' && isTrue(get('slack'))));
