/**
 * Time series: what an element starts with in the dialog (utils/timeSeriesProfiles.js), and the parts of the
 * results window that work on the numbers (dialogs/TimeSeriesSimulationResultsDialog.js).
 * Run: node scripts/time-series.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');
const JS = path.join(__dirname, '../src/main/webapp/js/electrisim');

(async () => {
    const source = fs.readFileSync(path.join(JS, 'utils/timeSeriesProfiles.js'), 'utf8');
    const p = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
    const start = (elementType, label, componentType = '', basePMw = 2) => p.buildStartProfile({ elementType, label, componentType, basePMw }, 24);

    const load = start('load', 'Load_1');
    assert.strictEqual(load.mode, 'scale');
    assert.deepStrictEqual(start('load', 'Load_1'), load, 'the same every time');
    assert(load.values[2] < load.values[10], 'more load by day than at night');
    assert.strictEqual(start('sgen', 'PV 600 kWp', 'Static Generator').values[0], 0, 'no sun at midnight');
    assert(start('sgen', 'WTG 4', 'Static Generator').values.some((v) => v !== 1));
    assert(start('sgen', '7', 'Wind Turbine').values.some((v) => v !== 1));
    for (const steady of ['Diesel G1', 'Steam turbine 2', 'Generator', 'Substation SPV-1']) {
        assert(start('gen', steady).values.every((v) => v === 1), steady);
    }
    const battery = start('storage', 'BESS');
    assert(battery.mode === 'absolute' && Math.max(...battery.values) === 2 && Math.min(...battery.values) === -2);

    const window = {};
    vm.runInNewContext(fs.readFileSync(path.join(JS, 'dialogs/TimeSeriesSimulationResultsDialog.js'), 'utf8')
        .replace(/^import .*$/gm, ''), { window, globalThis: window, console });
    // Arrays from the other context are not "deep strict equal" to ours
    const same = (a, b, text) => assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), b, text);
    const Dialog = window.TimeSeriesSimulationResultsDialog;
    const row = (id, name, time_step, p_mw) => ({ id, name, time_step, p_mw, q_mvar: 0, vm_pu: 1 });
    const dialog = new Dialog({
        gens: [row('a', 'Generator', 0, 1), row('b', 'Generator', 0, 2), row('a', 'Generator', 1, 3), row('b', 'Generator', 1, 6)],
        profiles_used: { b: { display_name: 'Generator', element_type: 'gen', mode: 'absolute', values: [2, 6] } }
    });
    const { names, steps } = dialog.rowsByName('gens');
    same([...names.keys()], ['Generator', 'Generator (2)'], 'two elements with one name are two');
    same([...steps], [0, 1]);
    same(dialog.statisticsOf('gens', 'p_mw', 1),
        [['Generator', '1.0', '3.0', '2.0'], ['Generator (2)', '2.0', '6.0', '4.0']]);
    assert.strictEqual(dialog.resolveProfileDisplayName('b', dialog.results.profiles_used.b), 'Generator (2)');
    same(dialog.buildExportSheets().map((s) => s.name), ['Summary', 'res_gen', 'profiles']);

    const parts = Dialog.splitLongSheets([{ name: 'res', rows: [['h'], [1], [2], [3], [4], [5]] }], 3);
    same(parts.map((s) => [s.name, s.rows.length]), [['res', 3], ['res_2', 3], ['res_3', 2]]);
    assert.strictEqual(parts.reduce((n, s) => n + s.rows.length - 1, 0), 5, 'no row lost');
    console.log('time-series: all checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
