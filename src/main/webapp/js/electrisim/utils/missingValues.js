/**
 * Values a calculation cannot do without. A symbol from the palette starts with 0 everywhere; pandapower then
 * stops with "invalid value encountered in divide". This finds those zeros before the study starts and proposes
 * values from the connected busbars. No DOM, no mxGraph: checked by scripts/missing-values.test.js.
 *
 * Only zeros that really stop a load flow are asked for (tried one by one with both engines), so a diagram
 * that can be calculated never gets the window.
 *
 * The diagram comes as a list of { id, shape, name, attrs, ends }, where ends maps a terminal to a busbar id:
 * { hv, lv } for a transformer, { hv, mv, lv } with three windings, { a, b } for a line, switch or impedance,
 * { bus } for an element with one terminal.
 */

const kv = (attr, label) => ({ attr, label, unit: 'kV' });
const mva = (attr, label) => ({ attr, label, unit: 'MVA' });
/** A voltage set point: 1 is proposed. */
const setPoint = (attr, label) => ({ attr, label, unit: 'pu', usual: 1 });
/** A capacitor counts negative; the size alone can only mean the same. */
const thyristorReactances = [{ attr: 'x_l_ohm', label: 'X of the reactor', unit: 'Ω' },
    { attr: 'x_cvar_ohm', label: 'X of the capacitor', unit: 'Ω', negative: true }];

/** Fields per shape. `either`: a pair of which one must not be 0. */
export const REQUIRED_VALUES = {
    'Bus': [kv('vn_kv', 'Nominal voltage')],
    'DC Bus': [kv('vn_kv', 'Nominal voltage')],
    'Transformer': [mva('sn_mva', 'Rated power'), kv('vn_hv_kv', 'HV voltage'), kv('vn_lv_kv', 'LV voltage'),
        { attr: 'vk_percent', label: 'vk', unit: '%' }],
    'Three Winding Transformer': [
        mva('sn_hv_mva', 'Power HV'), mva('sn_mv_mva', 'Power MV'), mva('sn_lv_mva', 'Power LV'),
        kv('vn_hv_kv', 'Voltage HV'), kv('vn_mv_kv', 'Voltage MV'), kv('vn_lv_kv', 'Voltage LV'),
        { attr: 'vk_hv_percent', label: 'vk HV-MV', unit: '%' }, { attr: 'vk_mv_percent', label: 'vk MV-LV', unit: '%' },
        { attr: 'vk_lv_percent', label: 'vk HV-LV', unit: '%' }],
    'Line': [{ attr: 'length_km', label: 'Length', unit: 'km' }, { attr: 'r_ohm_per_km', label: "R'", unit: 'Ω/km', either: 'z' },
        { attr: 'x_ohm_per_km', label: "X'", unit: 'Ω/km', either: 'z' }],
    'Impedance': [mva('sn_mva', 'Reference power'), { attr: 'r_pu', label: 'R', unit: 'pu', either: 'z' },
        { attr: 'x_pu', label: 'X', unit: 'pu', either: 'z' }],
    'Shunt Reactor': [kv('vn_kv', 'Rated voltage')],
    'Capacitor': [kv('vn_kv', 'Rated voltage')],
    'SVC': [setPoint('set_vm_pu', 'Voltage set point'), ...thyristorReactances],
    'TCSC': thyristorReactances,
    'SSC': [setPoint('set_vm_pu', 'Voltage set point')],
    'DC Line': [setPoint('vm_from_pu', 'Voltage at start'), setPoint('vm_to_pu', 'Voltage at end')],
    'Extended Ward': [setPoint('vm_pu', 'Voltage of its source')]
};

/** Not needed for a calculation, but a network whose loads are all 0 says little: offered along with the others. */
export const USEFUL_VALUES = {
    'Load': [{ attr: 'p_mw', label: 'P', unit: 'MW' }, { attr: 'q_mvar', label: 'Q', unit: 'Mvar' }],
    'Static Generator': [{ attr: 'p_mw', label: 'P', unit: 'MW' }],
    'Generator': [{ attr: 'p_mw', label: 'P', unit: 'MW' }],
    'Motor': [{ attr: 'pn_mech_mw', label: 'Rated power', unit: 'MW' }]
};
const MOST_USEFUL = 12;   // more rows than this would hide the ones that matter

/** A number from an attribute or an input: decimal comma allowed, 0 for anything that is none. */
export function numberOf(text) {
    const n = parseFloat(String(text ?? '').trim().replace(',', '.'));
    return Number.isFinite(n) ? n : 0;
}

const outOfService = (attrs) => /^(false|no|0)$/i.test(String(attrs.in_service ?? '').trim());

/** The fields of one element that are still 0. An attribute the element does not have is not asked for. */
export function missingFields(shape, attrs) {
    const fields = (REQUIRED_VALUES[shape] || []).filter((f) => attrs[f.attr] !== undefined && attrs[f.attr] !== null);
    const zero = (f) => numberOf(attrs[f.attr]) === 0;   // negative is a value: series capacitors, some test networks
    return fields.filter((f) => zero(f) && (!f.either || fields.filter((g) => g.either === f.either).every(zero)));
}

/** All elements in service with missing values, busbars first: the others take their voltage. */
export function findMissingValues(elements) {
    const order = (shape) => (/Bus$/.test(shape) ? 0 : /Transformer/.test(shape) ? 1 : 2);
    return elements.filter((e) => !outOfService(e.attrs))
        .map((e) => ({ id: e.id, shape: e.shape, name: e.name, fields: missingFields(e.shape, e.attrs) }))
        .filter((e) => e.fields.length)
        .sort((a, b) => order(a.shape) - order(b.shape));
}

/** Loads and generators whose power is still 0 (none when there are many: then it is meant). */
export function findUsefulValues(elements) {
    const rows = elements.filter((e) => USEFUL_VALUES[e.shape] && !outOfService(e.attrs)
        && USEFUL_VALUES[e.shape].every((f) => e.attrs[f.attr] !== undefined && !numberOf(e.attrs[f.attr])))
        .map((e) => ({ id: e.id, shape: e.shape, name: e.name, fields: USEFUL_VALUES[e.shape].map((f) => ({ ...f, optional: true })) }));
    return rows.length <= MOST_USEFUL ? rows : [];
}

const WINDINGS = { hv: 'vn_hv_kv', mv: 'vn_mv_kv', lv: 'vn_lv_kv' };

/**
 * Voltages that follow from the network: busbars joined by a line or switch have the same one, a winding has that
 * of its busbar and the other way round, a shunt that of its busbar.
 * @param {object[]} elements
 * @param {object} typed values entered so far: { elementId: { attr: text } }
 * @returns {{[id]: {[attr]: {value: number, from: string}}}} proposals, only where nothing is entered
 */
export function proposeVoltages(elements, typed = {}) {
    const byId = new Map(elements.map((e) => [e.id, e]));
    const proposals = {};
    const known = (e, attr) => numberOf(typed[e.id]?.[attr]) || numberOf(e.attrs[attr]);
    const value = (e, attr) => known(e, attr) || proposals[e.id]?.[attr]?.value || 0;
    const propose = (e, attr, v, from) => {
        if (!e || !v || e.attrs[attr] === undefined || value(e, attr)) return false;
        (proposals[e.id] ||= {})[attr] = { value: v, from };
        return true;
    };
    const bus = (id) => byId.get(id);
    for (const e of elements) for (const f of REQUIRED_VALUES[e.shape] || []) if (f.usual) propose(e, f.attr, f.usual, 'usual');
    for (let changed = true, round = 0; changed && round < 200; round++) {
        changed = false;
        for (const e of elements) {
            const ends = e.ends || {};
            if ((e.shape === 'Line' || e.shape === 'Switch') && bus(ends.a) && bus(ends.b)) {
                const [a, b] = [bus(ends.a), bus(ends.b)];
                changed = propose(a, 'vn_kv', value(b, 'vn_kv'), b.name) || changed;
                changed = propose(b, 'vn_kv', value(a, 'vn_kv'), a.name) || changed;
            } else if (/Transformer$/.test(e.shape)) {
                const sides = Object.keys(WINDINGS).filter((s) => bus(ends[s]));
                // drawn upside down: the higher voltage is the HV side all the same
                const voltages = sides.map((s) => value(bus(ends[s]), 'vn_kv'));
                const at = Object.fromEntries(sides.map((s, i) => [s, i]));
                if (e.shape === 'Transformer' && voltages.length === 2 && voltages.every(Boolean) && voltages[at.hv] < voltages[at.lv]) {
                    [at.hv, at.lv] = [at.lv, at.hv];
                }
                for (const s of sides) {
                    const b = bus(ends[sides[at[s]]]);
                    changed = propose(e, WINDINGS[s], voltages[at[s]], b.name) || changed;
                    changed = propose(b, 'vn_kv', value(e, WINDINGS[s]), e.name) || changed;
                }
            } else if ((e.shape === 'Shunt Reactor' || e.shape === 'Capacitor') && bus(ends.bus)) {
                changed = propose(e, 'vn_kv', value(bus(ends.bus), 'vn_kv'), bus(ends.bus).name) || changed;
            }
        }
    }
    return proposals;
}

/** Library types that fit the voltages (10 %); all of them when nothing fits or no voltage is known. */
export function fittingTransformers(types, hv, lv) {
    const near = (a, b) => !b || Math.abs(a - b) <= 0.1 * b;
    const fit = types.filter((t) => near(t.vn_hv_kv, hv) && near(t.vn_lv_kv, lv));
    return fit.length ? fit : types;
}
