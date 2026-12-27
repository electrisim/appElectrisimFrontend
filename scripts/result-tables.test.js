/**
 * The results of a study as tables (js/electrisim/results/resultTableData.js): which tables and columns there are, units,
 * order, states, and the text for a spreadsheet.
 * Run: node scripts/result-tables.test.js
 */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');

const SRC = path.join(__dirname, '../src/main/webapp/js/electrisim');

async function load() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'el-tables-'));
    try {
        fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}');
        ['results/resultTableData.js', 'utils/studyColours.js'].forEach((f) => {
            fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
            fs.copyFileSync(path.join(SRC, f), path.join(dir, f));
        });
        return await import(pathToFileURL(path.join(dir, 'results/resultTableData.js')).href);
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
}

(async () => {
    const { formatted, sorted, tablesOf, tableText } = await load();
    const nameOf = (row) => row.name;
    const heads = ({ columns }) => columns.map(({ label, unit, more }) => `${label} ${unit}${more ? ' (copied)' : ''}`.trim());
    const order = (table, by = table.order) => sorted(table.rows, by).map(({ name }) => name);

    // ----- a load flow
    const data = {
        busbars: [{ id: '1', name: 'B1', vm_pu: 1.012, va_degree: 0 }, { id: '2', name: 'B2', vm_pu: 0.93, va_degree: -3.25 }, { id: '10', name: 'B10', vm_pu: null, va_degree: null }],
        lines: [
            { id: '3', name: 'L1', p_from_mw: 12.5, q_from_mvar: -1.2, i_from_ka: 0.14, i_to_ka: 0.151, loading_percent: 48.2, p_to_mw: -12.3 },
            { id: '4', name: 'L2', p_from_mw: 3.1, q_from_mvar: 0.4, i_from_ka: 0.05, loading_percent: 104.3, p_to_mw: -3 }
        ],
        transformers: [{ id: '5', name: 'T1', p_hv_mw: 15.2, q_hv_mvar: 2, pl_mw: 0.06, loading_percent: 88, i_hv_ka: 0.08, i_lv_ka: 0.44 }],
        transformers3W: [{ id: '6', name: 'T2', p_hv_mw: 40, q_hv_mvar: 5, loading_percent: 60, i_mv_ka: 0.9 }],
        externalgrids: [{ id: '7', name: 'Grid', p_mw: 21, q_mvar: 3 }],
        storages: [],
        loads: [{ id: '8', name: 'House', p_mw: 0.012, q_mvar: 0.004 }],
        asymmetricloads: [{ id: '9', name: 'Street', p_a_mw: 0.001, p_b_mw: 0.002, p_c_mw: 0.003, q_a_mvar: 0 }]
    };
    const tables = tablesOf(data, { nameOf, nominalOf: ({ id }) => ({ 1: 110, 2: 20 }[id] || 0) });
    const table = (key) => tables.find((t) => t.key === key);
    assert.deepStrictEqual(tables.map(({ title, rows }) => [title, rows.length]), [['Busbars', 3], ['Lines', 2], ['Transformers', 2], ['Sources', 1], ['Loads', 2]], 'only tables with rows');

    const [busbars, lines, transformers, loads] = ['busbars', 'lines', 'transformers', 'loads'].map(table);
    assert.deepStrictEqual(heads(busbars), ['U p.u.', 'U kV', '\u03c6 \u00b0']);
    assert.deepStrictEqual(busbars.rows[1].values, [0.93, 18.6, -3.25], 'the voltage in kV from the nominal one');
    assert.deepStrictEqual(busbars.rows.map(({ states }) => states[0]), ['good', 'warn', ''], 'near the limit; nothing is said about a busbar without a voltage');
    assert.deepStrictEqual(order(busbars), ['B2', 'B1', 'B10'], 'the lowest voltage first, without a value last');
    assert.deepStrictEqual(order(busbars, { by: 0, down: true }), ['B1', 'B2', 'B10'], 'also in the other direction');
    assert.deepStrictEqual(order(busbars, { by: -1, down: false }), ['B1', 'B2', 'B10'], 'names by their numbers');
    assert.deepStrictEqual(order(busbars, { by: -1, down: true }), ['B10', 'B2', 'B1']);

    assert.deepStrictEqual(heads(lines), ['P MW', 'Q Mvar', 'I A', 'Loading %', 'P at the end MW (copied)'], 'a column that no line has is left out');
    assert.strictEqual(lines.rows[0].values[2], 151, 'the higher current of both ends, in A for the whole column');
    assert.deepStrictEqual([order(lines), lines.rows.map(({ states }) => states[3])], [['L2', 'L1'], ['good', 'bad']], 'the highest loading first');
    assert.deepStrictEqual([transformers.columns[2].unit, transformers.rows[0].values[2], transformers.rows[1].values[2]], ['kW', 60, null]);
    assert.deepStrictEqual([heads(loads), loads.rows.map(({ values }) => values.map((v) => +v.toFixed(6)))], [['P kW', 'Q kvar'], [[12, 4], [6, 0]]], 'three phases together');
    assert.deepStrictEqual([lines.columns[0].digits, lines.columns[2].digits, busbars.columns[0].digits], [2, 1, 3], 'four figures for the highest value, all of a column alike');
    assert.deepStrictEqual([formatted(-1.204, 2), formatted(-0.001, 2), formatted(null, 2)], ['\u22121.20', '0.00', '']);

    // ----- a short circuit
    const [sc, , trafos] = tablesOf({
        busbars: [{ id: '1', name: 'A', ikss_ka: 12.1, ip_ka: 30.2, ith_ka: 12.4, rk_ohm: 0.1, xk_ohm: 1.2 }, { id: '2', name: 'B', ikss_ka: 41, ip_ka: 95, ith_ka: 42, rk_ohm: 0, xk_ohm: 1 }],
        lines_sc: [{ id: '3', name: 'L', ikss_ka: 3 }],
        trafos_sc: [{ id: '4', name: 'T', ikss_hv_ka: 0.8, ikss_lv_ka: 14 }]
    }, { shortCircuit: true, nameOf });
    assert.deepStrictEqual(heads(sc).slice(0, 4), ['Ik\u2033 kA', 'ip kA', 'Ith kA', 'X/R']);
    assert.deepStrictEqual([order(sc), sc.rows.map(({ level }) => level)], [['B', 'A'], [2, 4]]);
    assert.deepStrictEqual([+sc.rows[0].values[3].toFixed(3), sc.rows[1].values[3]], [12, null], 'no ratio without a resistance');
    assert.deepStrictEqual(heads(trafos), ['Ik\u2033 HV kA', 'Ik\u2033 LV kA'], 'no medium-voltage side');
    assert.strictEqual(trafos.rows[0].level, -1);
    const [ansi] = tablesOf({ busbars: [{ id: '1', name: 'A', i_first_sym_ka: 10, i_first_peak_ka: 25, i_interrupting_ka: 9, xr_first: 14 }] }, { shortCircuit: true, nameOf });
    assert.deepStrictEqual(ansi.rows[0].values, [10, 25, 9, 14]);
    assert.deepStrictEqual([tablesOf({}, { nameOf }), tablesOf(null, { nameOf })], [[], []]);

    // ----- into a spreadsheet
    assert.strictEqual(tableText(lines, sorted(lines.rows, lines.order), { decimal: ',' }),
        'Name\tP [MW]\tQ [Mvar]\tI [A]\tLoading [%]\tP at the end [MW]\r\nL2\t3,1\t0,4\t50\t104,3\t-3\r\nL1\t12,5\t-1,2\t151\t48,2\t-12,3');
    const [odd] = tablesOf({ busbars: [{ id: '1', name: 'Bus "A"; north\nside', vm_pu: 1 }] }, { nameOf });
    assert.strictEqual(tableText(odd, odd.rows, { separator: ';' }), 'Name;U [p.u.]\r\n"Bus ""A""; north side";1', 'signs of the format inside a name');
    console.log('result tables: ok');
})().catch((e) => {
    console.error(e);
    process.exit(1);
});
