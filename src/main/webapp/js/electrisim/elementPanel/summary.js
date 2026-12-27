/** The network in figures, for the panel beside the diagram when nothing is selected. No DOM: tested in Node. */
import { isTrue } from './fields.js?v=8dc6c71a59';

/** What is counted under one name, in the order in which it is shown. */
const GROUPS = [
    ['Busbars', /^(?:DC )?Bus$/], ['Lines', /^(?:Line|Line 1ph|DC Line)$/], ['Transformers', /Transformer/], ['External grids', /^(?:External Grid|Source 1ph)$/],
    ['Generators', /^(?:Generator|Generator 1ph|Static Generator|Asymmetric Static Generator|Wind Turbine|PVSystem)$/], ['Storage units', /^Storage$/],
    ['Loads', /^(?:Load|Load 1ph|Asymmetric Load|Load DC)$/], ['Motors', /^Motor$/], ['Switches', /^Switch$/], ['Compensation', /^(?:Shunt Reactor|Capacitor|SVC|SSC|TCSC)$/],
    ['Other elements', /^(?:Impedance|Ward|Extended Ward|VSC|B2B VSC|Source DC)$/]
];

const number = (get, name) => Number(get(name)) || 0;
const sum = (list) => list.reduce((total, v) => total + v, 0);
/** Three digits that count, more only before the point: the figures have to fit beside each other. */
const round = (v) => (Math.abs(v) >= 100 ? Math.round(v) : Number(v.toPrecision(3)));

/** The power of an element in MW and Mvar, as it is entered. */
function powerOf(type, get) {
    const scaling = get('scaling') == null || get('scaling') === '' ? 1 : number(get, 'scaling');
    if (/^Asymmetric/.test(type)) return [sum(['a', 'b', 'c'].map((p) => number(get, `p_${p}_mw`))), sum(['a', 'b', 'c'].map((p) => number(get, `q_${p}_mvar`)))];
    if (/ 1ph$/.test(type)) return [number(get, 'p_kw') / 1000, number(get, 'q_kvar') / 1000];
    if (type === 'PVSystem') return [number(get, 'pmpp') * (number(get, 'irradiance') || 1) / 1000, 0];
    return [number(get, 'p_mw') * scaling, number(get, 'q_mvar') * scaling];
}

const inService = (get) => get('in_service') == null || get('in_service') === '' || isTrue(get('in_service'));

/**
 * @param {Array<{ type: string, get: (name: string) => string|null }>} elements
 * @returns {Array<{ name, count, note }>} note: their size in all, '' when nothing is entered
 */
export function summaryOf(elements) {
    return GROUPS.map(([name, pattern]) => {
        const members = elements.filter(({ type }) => pattern.test(type));
        const live = members.filter(({ get }) => inService(get));
        let note = '';
        if (/^(?:Loads|Generators)$/.test(name)) {
            const powers = live.map(({ type, get }) => powerOf(type, get));
            const [p, q] = [sum(powers.map((v) => v[0])), sum(powers.map((v) => v[1]))];
            note = [p ? `${round(p)} MW` : '', q ? `${round(q)} Mvar` : ''].filter(Boolean).join(', ');
        } else if (name === 'Lines') {
            const km = sum(members.map(({ get }) => number(get, 'length_km')));
            note = km ? `${round(km)} km` : '';
        } else if (name === 'Transformers') {
            const mva = sum(members.map(({ type, get }) => number(get, 'sn_mva') * (number(get, 'parallel') || 1) || number(get, 'sn_hv_mva') || (type === 'Transformer 1ph' ? number(get, 'sn_kva') / 1000 : 0)));
            note = mva ? `${round(mva)} MVA` : '';
        }
        return { name, count: members.length, note };
    }).filter(({ count }) => count);
}
