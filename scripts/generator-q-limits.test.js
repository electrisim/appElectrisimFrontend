/**
 * Generator Min/Max Reactive Power reach the load flow, and a generator left on a
 * limit says so in its result box.
 *
 * The pandapower Load Flow request (and the shared network builder used by the other
 * studies) never sent min_q_mvar / max_q_mvar, so "Enforce Q Limits" had nothing to
 * enforce: a generator under an OLTC absorbed -344 Mvar against a -118 Mvar limit.
 * Run: node scripts/generator-q-limits.test.js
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

// 1. Load Flow request: the Generator case of loadFlow.js.
const lf = js('loadFlow.js');
const lfGen = lf.slice(lf.indexOf('typ:"Generator"'), lf.indexOf('V.generator.push'));
assert(lfGen.length > 0 && lfGen.length < 2000, 'Generator payload found in loadFlow.js');
for (const key of ['min_q_mvar', 'max_q_mvar']) {
    assert(lfGen.includes(`${key}:{name:"${key}",optional:!0}`), `loadFlow.js sends Generator ${key}`);
}

// 2. Shared builder (Contingency, Grid-Forming STATCOM, harmonic operating point, ...).
const ndp = js('utils/networkDataPreparation.js');
const ndpGen = ndp.slice(ndp.indexOf('case COMPONENT_TYPES.GENERATOR:'), ndp.indexOf('componentArrays.generator.push'));
for (const key of ['min_q_mvar', 'max_q_mvar']) {
    assert(ndpGen.includes(`${key}: { name: '${key}', optional: true }`), `networkDataPreparation.js sends Generator ${key}`);
}

// 3. Result box note for a generator on its limit.
const alr = js('utils/applyLoadFlowResults.js');
const fmtSrc = alr.match(/function formatNumber\(num, decimals = 3\) \{[\s\S]*?\n\}/)[0];
const noteSrc = alr.match(/export function formatGeneratorQLimitNote\(result\) \{[\s\S]*?\n\}/)[0].replace('export ', '');
const formatGeneratorQLimitNote = new Function(`${fmtSrc}\n${noteSrc}\nreturn formatGeneratorQLimitNote;`)();
assert(formatGeneratorQLimitNote({ q_mvar: -112.1, vm_pu: 1 }) === '', 'no note when not on a limit');
const atMin = formatGeneratorQLimitNote({ q_limit: 'min', q_limit_mvar: -118, vm_set_pu: 1, vm_pu: 1.0993 });
assert(atMin.includes('Q at min limit (-118.000 MVar)'), 'min limit named: ' + JSON.stringify(atMin));
assert(atMin.includes('U setpoint 1.000 pu not held'), 'lost setpoint named: ' + JSON.stringify(atMin));
const atMaxHeld = formatGeneratorQLimitNote({ q_limit: 'max', q_limit_mvar: 150, vm_set_pu: 1, vm_pu: 1 });
assert(atMaxHeld.includes('Q at max limit') && !atMaxHeld.includes('not held'), 'held setpoint not called lost');

// 4. Both result paths use the note.
assert(lf.includes('formatGeneratorQLimitNote(e)'), 'loadFlow.js generator box shows the note');
assert(/Um\[pu\]: \$\{formatNumber\(cell\.vm_pu\)\}\$\{formatGeneratorQLimitNote\(cell\)\}/.test(alr),
    'applyLoadFlowResults.js generator box shows the note');

if (failed) {
    console.error(`${failed} generator Q-limit check(s) failed`);
    process.exit(1);
}
console.log('Generator Q limits: request fields and result note OK');
