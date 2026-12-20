/**
 * Cable Current Rating (IEC 60287): the study is on the Simulate menu (Planning & Sizing), its action loads the
 * module, the lazy loader and the study settings memory know it, and the dialog offers every CIGRE TB 880 worked
 * example the backend verifies (cable_ampacity_tb880_cases.py, 27 variants).
 * Run: node scripts/cable-ampacity.test.js
 */
const fs = require('fs');
const path = require('path');

const js = path.join(__dirname, '../src/main/webapp/js');
let failed = 0;
function assert(cond, msg) {
    if (!cond) {
        failed++;
        console.error('FAIL:', msg);
    }
}

const app = fs.readFileSync(path.join(js, 'app.min.js'), 'utf8');
assert(/this\.put\("cableAmpacityIEC60287",\s*new Action\("Cable Current Rating \(IEC 60287\)"/.test(app), 'the action is defined');
assert(/import\('\.\/electrisim\/cableAmpacity\.js(\?v=[\w-]+)?'\)/.test(app), 'the action loads cableAmpacity.js');
assert(/"cableAmpacityIEC60287 gridFormingStatcomSizing/.test(app), 'the menu lists it in Planning & Sizing');

const lazy = fs.readFileSync(path.join(js, 'electrisim/lazy-loader.js'), 'utf8');
assert(/'cableAmpacity',/.test(lazy), 'the lazy loader lists the module');
const memory = fs.readFileSync(path.join(js, 'electrisim/utils/studySettingsMemory.js'), 'utf8');
assert(/CableAmpacityDialog: 'cableAmpacity'/.test(memory), 'the dialog remembers its settings');

const dialog = fs.readFileSync(path.join(js, 'electrisim/dialogs/CableAmpacityDialog.js'), 'utf8');
const ids = [...dialog.matchAll(/^\s*\['([\w-]+)', 'Case /gm)].map((m) => m[1]);
const expected = ['0-1a', '0-1b', '0-1c', '0-1d', '0-2a', '0-2b', '0-3a', '0-3b', '0-3c', '0-4a', '0-4b', '0-4c', '0-4d',
    '0-5a', '0-5b', '1a', '1b', '2', '3', '4', '5a', '5b', '6', '7', '8', '9', '10'];
assert(JSON.stringify(ids) === JSON.stringify(expected), `the dialog offers the 27 TB 880 cases (got ${ids.join(' ')})`);

// field ids of the single-core form are the keys the backend builder reads (build_single_core_study)
const builderKeys = ['voltage_kv', 'frequency_hz', 'theta_max', 'conductor_material', 'area_mm2', 'd_conductor_mm',
    'r20_ohm_per_km', 'conductor_construction', 'insulation', 't_conductor_screen_mm', 't_insulation_mm',
    't_insulation_screen_mm', 't_bedding_mm', 'screen_type', 't_sheath_mm', 'n_wires', 'd_wire_mm', 'wire_lay_length_mm',
    't_foil_mm', 'oversheath_material', 't_oversheath_mm', 'installation_type', 'formation', 'touching', 'spacing_mm',
    'circuits', 'circuit_spacing_mm', 'depth_mm', 'rho_soil', 'theta_ambient', 'duct_material', 'duct_inner_mm', 'duct_outer_mm', 'duct_filling', 'rho_fill', 'group_factor', 'solar', 'bonding',
    'transposed', 'include_eddy'];
builderKeys.forEach((k) => assert(dialog.includes(`id: '${k}'`), `the dialog has the field ${k}`));

if (failed) {
    console.error(`${failed} check(s) failed`);
    process.exit(1);
}
console.log('cable-ampacity: all checks passed');
