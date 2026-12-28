/**
 * The results of a load flow or a short circuit as tables: which elements, which columns, in which unit. No DOM: tested in
 * Node (scripts/result-tables.test.js); shown by resultTables.js.
 */
import { faultClass, loadingState, voltageState } from '../utils/studyColours.js?v=8c748c23c0';

const num = (v) => (v === null || v === undefined || v === '' || typeof v === 'boolean' || !Number.isFinite(Number(v)) ? null : Number(v));
const first = (row, keys) => keys.map((key) => num(row[key])).find((v) => v !== null) ?? null;
const highest = (row, keys) => {
    const all = keys.map((key) => num(row[key])).filter((v) => v !== null).map(Math.abs);
    return all.length ? Math.max(...all) : null;
};
/** One value, or the sum of the phases of an element that is not symmetrical. */
const power = (row, whole, phases) => {
    const one = num(row[whole]);
    if (one !== null) return one;
    const parts = phases.map((key) => num(row[key])).filter((v) => v !== null);
    return parts.length ? parts.reduce((sum, v) => sum + v, 0) : null;
};

const MEGA = { p: [['MW', 1], ['kW', 1e3]], q: [['Mvar', 1], ['kvar', 1e3]], i: [['kA', 1], ['A', 1e3]] };
const P = { label: 'P', units: MEGA.p, of: (r) => power(r, 'p_mw', ['p_a_mw', 'p_b_mw', 'p_c_mw']) };
const Q = { label: 'Q', units: MEGA.q, of: (r) => power(r, 'q_mvar', ['q_a_mvar', 'q_b_mvar', 'q_c_mvar']) };
const LOADING = { label: 'Loading', units: [['%', 1]], digits: 1, of: (r) => num(r.loading_percent), state: loadingState };
const amps = (label, title, ...keys) => ({ label, title, units: MEGA.i, of: (r) => highest(r, keys) });
const kiloamps = (label, title, ...keys) => ({ label, title, units: [['kA', 1]], digits: 2, of: (r) => first(r, keys) });

/** sort: the column by which a table is sorted at first, counted from 1, negative from the highest. more: a column that is copied but not shown, for which the panel has no room. */
const LOAD_FLOW = [
    {
        key: 'busbars', title: 'Busbars', lists: ['busbars', 'buses'], sort: 1, columns: [
            { label: 'U', units: [['p.u.', 1]], digits: 3, of: (r) => num(r.vm_pu), state: voltageState },
            { label: 'U', units: [['kV', 1]], digits: 2, of: (r, nominal) => num(r.vm_kv) ?? (num(r.vm_pu) !== null && nominal > 0 ? num(r.vm_pu) * nominal : null) },
            { label: '\u03c6', title: 'Voltage angle', units: [['\u00b0', 1]], digits: 2, of: (r) => num(r.va_degree) }
        ]
    },
    {
        key: 'lines', title: 'Lines', lists: ['lines'], sort: -4, columns: [
            { ...P, title: 'Active power at the beginning of the line', of: (r) => num(r.p_from_mw) },
            { ...Q, title: 'Reactive power at the beginning of the line', of: (r) => num(r.q_from_mvar) },
            amps('I', 'The higher current of both ends', 'i_from_ka', 'i_to_ka', 'i_ka'),
            LOADING,
            { ...P, label: 'P at the end', more: true, of: (r) => num(r.p_to_mw) },
            { ...Q, label: 'Q at the end', more: true, of: (r) => num(r.q_to_mvar) },
            { ...P, label: 'Losses', more: true, of: (r) => num(r.pl_mw) }
        ]
    },
    {
        key: 'transformers', title: 'Transformers', lists: ['transformers', 'transformers3W', 'transformers3w'], sort: -4, columns: [
            { ...P, title: 'Active power on the high-voltage side', of: (r) => num(r.p_hv_mw) },
            { ...Q, title: 'Reactive power on the high-voltage side', of: (r) => num(r.q_hv_mvar) },
            { ...P, label: 'Losses', of: (r) => num(r.pl_mw) },
            LOADING,
            { ...amps('I HV', '', 'i_hv_ka'), more: true },
            { ...amps('I MV', '', 'i_mv_ka'), more: true },
            { ...amps('I LV', '', 'i_lv_ka'), more: true }
        ]
    },
    {
        key: 'sources', title: 'Sources', columns: [P, Q],
        lists: ['externalgrids', 'generators', 'staticgenerators', 'asymmetricstaticgenerators', 'pvsystems', 'storages', 'sscs', 'svc', 'svcs', 'vscs']
    },
    {
        key: 'loads', title: 'Loads', columns: [P, Q],
        lists: ['loads', 'asymmetricloads', 'motors', 'shunts', 'capacitors', 'wards', 'xwards', 'extendedwards']
    },
    {
        key: 'branches', title: 'Switches', lists: ['switches', 'impedances', 'dclines', 'tcsc', 'tcscs'], columns: [
            { ...P, of: (r) => num(r.p_from_mw) },
            { ...Q, of: (r) => num(r.q_from_mvar) },
            amps('I', '', 'i_ka', 'i_from_ka', 'i_to_ka')
        ]
    }
];

const IK = 'Initial symmetrical short-circuit current';
const SHORT_CIRCUIT = [
    {
        key: 'busbars', title: 'Busbars', lists: ['busbars', 'buses'], sort: -1, columns: [
            { ...kiloamps('Ik\u2033', IK, 'ikss_ka', 'i_first_sym_ka', 'i_ka'), level: faultClass },
            kiloamps('ip', 'Peak short-circuit current', 'ip_ka', 'i_first_peak_ka'),
            kiloamps('Ith', 'Thermal equivalent short-circuit current', 'ith_ka', 'i_interrupting_ka'),
            {
                label: 'X/R', digits: 1, units: [['', 1]], of: (r) => {
                    const [rk, xk, given] = [num(r.rk_ohm), num(r.xk_ohm), num(r.xr_first)];
                    return given ?? (rk > 0 && xk !== null ? xk / rk : null);
                }
            },
            { label: 'Rk', units: [['\u03a9', 1]], digits: 5, more: true, of: (r) => num(r.rk_ohm) },
            { label: 'Xk', units: [['\u03a9', 1]], digits: 5, more: true, of: (r) => num(r.xk_ohm) },
            { ...kiloamps('Ib', 'Breaking current', 'ib_ka'), more: true }
        ]
    },
    {
        key: 'lines', title: 'Lines', lists: ['lines_sc'], sort: -1, columns: [
            { ...kiloamps('Ik\u2033', IK, 'ikss_ka', 'i_first_sym_ka', 'i_ka', 'i_from_ka'), level: faultClass },
            kiloamps('ip', 'Peak short-circuit current', 'ip_ka'),
            kiloamps('Ith', 'Thermal equivalent short-circuit current', 'ith_ka')
        ]
    },
    {
        key: 'transformers', title: 'Transformers', lists: ['trafos_sc', 'trafos3w_sc'], sort: -3, columns: [
            kiloamps('Ik\u2033 HV', IK, 'ikss_hv_ka', 'i_hv_ka'),
            kiloamps('Ik\u2033 MV', IK, 'ikss_mv_ka', 'i_mv_ka'),
            kiloamps('Ik\u2033 LV', IK, 'ikss_lv_ka', 'i_lv_ka')
        ]
    }
];

/** The unit in which the highest value of a column reads well: kW when all of it is below half a megawatt. */
function suited(units, values) {
    const most = Math.max(0, ...values.filter((v) => v !== null).map(Math.abs));
    return units.find(([, factor]) => most * factor >= 0.5) || units[most > 0 ? units.length - 1 : 0];
}

/** As many decimals for a whole column as its highest value needs for four figures. */
function decimals(values) {
    const most = Math.max(0, ...values.filter((v) => v !== null).map(Math.abs));
    return most >= 1000 ? 0 : most >= 100 ? 1 : most >= 10 ? 2 : 3;
}

/**
 * @param {object} data the answer of a study
 * @param {{ shortCircuit?: boolean, nameOf: (row) => string, nominalOf?: (row) => number }} options
 * @returns {Array<{ key, title, order: { by: number, down: boolean }, columns: Array<{ label, title, unit, digits, more }>, rows: Array<{ id, name, source, values, states, level }> }>}
 *   order: the column that sorts at first (sorted). states: what the value of a column means, '' for nothing.
 *   level: class of the short-circuit current, or -1.
 */
export function tablesOf(data, { shortCircuit = false, nameOf, nominalOf = () => 0 }) {
    return (shortCircuit ? SHORT_CIRCUIT : LOAD_FLOW).map(({ key, title, lists, columns, sort = 0 }) => {
        const sources = [...new Set(lists.flatMap((list) => (Array.isArray(data && data[list]) ? data[list] : [])))].filter(Boolean);
        const all = columns.map((column) => ({ column, values: sources.map((row) => column.of(row, nominalOf(row))) }));
        // What no element has is left out: the reactive power in a DC network, a medium-voltage side.
        const used = all.filter(({ values }) => values.some((v) => v !== null));
        const shown = used.map(({ column, values }) => {
            const [unit, factor] = suited(column.units, values);
            const scaled = values.map((v) => (v === null ? null : v * factor));
            return { column, scaled, values, head: { label: column.label, title: column.title || '', unit, digits: column.digits ?? decimals(scaled), more: !!column.more } };
        });
        const at = shown.findIndex(({ column }) => column === columns[Math.abs(sort) - 1]);
        return {
            key,
            title,
            order: { by: at, down: at >= 0 && sort < 0 },
            columns: shown.map(({ head }) => head),
            rows: sources.map((source, i) => ({
                id: source.id,
                name: nameOf(source),
                source,
                values: shown.map(({ scaled }) => scaled[i]),
                states: shown.map(({ column, values }) => (column.state ? column.state(values[i]) : '')),
                level: shown.reduce((level, { column, values }) => (column.level ? column.level(values[i]) : level), -1)
            }))
        };
    }).filter(({ rows, columns }) => rows.length && columns.length);
}

const byName = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

/** The rows in the order of a column, -1 for the name; down: from the highest. Rows without a value come last. */
export function sorted(rows, { by, down }) {
    const names = (a, b) => byName.compare(a.name, b.name);
    if (by < 0) return [...rows].sort((a, b) => (down ? names(b, a) : names(a, b)));
    return [...rows].sort((a, b) => {
        const [v, w] = [a.values[by], b.values[by]];
        if (v === null || w === null) return (v === null) - (w === null) || names(a, b);
        return (down ? w - v : v - w) || names(a, b);
    });
}

export const formatted = (value, digits) => (value === null ? '' : value.toFixed(digits).replace(/^-(0(?:\.0*)?)$/, '$1').replace('-', '\u2212'));

/**
 * A table as text for a spreadsheet: tab-separated, with the units in the head and the decimal sign of the user's language.
 * @param {{ separator?: string, decimal?: string }} options
 */
export function tableText({ columns }, rows, { separator = '\t', decimal = '.' } = {}) {
    const cell = (text) => {
        const plain = String(text).replace(/\s+/g, ' ').trim();
        return plain.includes(separator) || plain.includes('"') ? `"${plain.replace(/"/g, '""')}"` : plain;
    };
    const number = (value) => (value === null ? '' : String(Number(value.toFixed(6))).replace('.', decimal));
    return [['Name', ...columns.map(({ label, unit }) => (unit ? `${label} [${unit}]` : label))], ...rows.map(({ name, values }) => [name, ...values.map(number)])]
        .map((row) => row.map(cell).join(separator)).join('\r\n');
}
