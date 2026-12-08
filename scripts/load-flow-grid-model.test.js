/**
 * Load Flow "External Grid Model": ideal source at its busbar (default) or the grid voltage
 * behind its S"k impedance, so the busbar voltage moves with the exchanged P and Q
 * (user model ESM004: "only the grid voltage should be constant").
 * Run: node scripts/load-flow-grid-model.test.js
 */
const fs = require('fs');
const path = require('path');

const js = (p) => fs.readFileSync(path.join(__dirname, '../src/main/webapp/js/electrisim', p), 'utf8');
let failed = 0;
function assert(cond, msg) {
    if (!cond) {
        failed++;
        console.error('FAIL:', msg);
    }
}

// 1. Dialog: a radio with the ideal source as the default.
const dlg = js('dialogs/LoadFlowDialog.js');
const opt = dlg.slice(dlg.indexOf('{id:"ext_grid_model"'), dlg.indexOf('{id:"include_controller_section"'));
assert(opt.length > 0 && opt.includes('type:"radio"'), 'Load Flow dialog has the External Grid Model radio');
for (const v of ['ideal', 'sk_max', 'sk_min']) assert(opt.includes(`value:"${v}"`), `dialog offers ${v}`);
assert(/value:"ideal",label:"[^"]*",default:!0/.test(opt), 'ideal source is the default');

// 2. Request: the choice reaches the backend, anything unknown falls back to ideal.
const lf = js('loadFlow.js');
const m = lf.match(/ext_grid_model:l&&\["sk_max","sk_min"\]\.includes\(t\.ext_grid_model\)\?t\.ext_grid_model:"ideal"/);
assert(m, 'loadFlow.js sends ext_grid_model');

// 3. External Grid result box shows the source and busbar voltages when behind S"k.
const alr = js('utils/applyLoadFlowResults.js');
const fmtSrc = alr.match(/function formatNumber\(num, decimals = 3\) \{[\s\S]*?\n\}/)[0];
const noteSrc = alr.match(/export function formatExternalGridSourceNote\(result\) \{[\s\S]*?\n\}/)[0].replace('export ', '');
const note = new Function(`${fmtSrc}\n${noteSrc}\nreturn formatExternalGridSourceNote;`)();
assert(note({ p_mw: -120, q_mvar: 3 }) === '', 'no note for an ideal grid');
const behind = note({ source_model: 'sk_max', vm_source_pu: 1.05, vm_bus_pu: 1.0469 });
assert(behind.includes('behind S"k max: U source 1.050 pu') && behind.includes('U busbar 1.047 pu'),
    'note names both voltages: ' + JSON.stringify(behind));
assert(lf.includes('formatExternalGridSourceNote(e)'), 'loadFlow.js External Grid box shows the note');
assert(alr.includes('Q/P: ${formatNumber(cell.q_p)}${formatExternalGridSourceNote(cell)}'),
    'applyLoadFlowResults.js External Grid box shows the note');

if (failed) {
    console.error(`${failed} grid model check(s) failed`);
    process.exit(1);
}
console.log('Load Flow grid model: dialog, request and result note OK');
