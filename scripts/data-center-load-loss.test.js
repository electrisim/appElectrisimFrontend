/**
 * Data Center Load Loss: the texts, colours and CSV of the results window, and the first choice of loads.
 * Run: node scripts/data-center-load-loss.test.js
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const DIR = path.join(__dirname, '../src/main/webapp/js/electrisim/dialogs');

/** Loads a module's own functions without its imports (they need a browser). */
function load(file, names) {
    const src = fs.readFileSync(path.join(DIR, file), 'utf8')
        .replace(/^import .*$/gm, '')
        .replace(/^export (function|const|class) /gm, '$1 ')
        .replace(/\bextends Dialog\b/, 'extends (class {})');
    return new Function(`${src}\nreturn { ${names.join(', ')} };`)();
}

const { verdict, resultsCsv, faultName, dipColour, mw } =
    load('DataCenterLoadLossResultsDialog.js', ['verdict', 'resultsCsv', 'faultName', 'dipColour', 'mw']);
const { defaultLoadChoice, listDiagramLoads } =
    load('DataCenterLoadLossDialog.js', ['defaultLoadChoice', 'listDiagramLoads']);

const settings = { clearing_ms: 80, clearing_lv_ms: 300, limit_mw: 0 };
const summary = { total_mw: 2600, faults: 100, faults_with_loss: 85, max_lost_mw: 2600, faults_over_limit: 0, max_second_mw: 0, max_ups_mw: 1800 };

// ---- the headline
let v = verdict({ summary, settings });
assert.strictEqual(v.tone, 'bad');
assert.strictEqual(v.text, '85 of 100 faults make data centers leave the grid. The worst fault takes all 2,600 MW at once.');
v = verdict({ summary: { ...summary, max_lost_mw: 900, max_second_mw: 400 }, settings });
assert.ok(v.text.endsWith('The worst fault takes 900 MW of 2,600 MW.'));
assert.ok(v.detail.includes('pushes out up to 400 MW more'));
v = verdict({ summary: { ...summary, faults_with_loss: 0, max_lost_mw: 0 }, settings });
assert.strictEqual(v.tone, 'good');
assert.ok(v.detail.includes('1,800 MW moves to UPS'));
// a limit decides the tone
assert.strictEqual(verdict({ summary: { ...summary, max_lost_mw: 900 }, settings: { ...settings, limit_mw: 1000 } }).tone, 'good');
assert.strictEqual(verdict({ summary: { ...summary, faults_over_limit: 3 }, settings: { ...settings, limit_mw: 1000 } }).tone, 'bad');

// ---- names and colours
assert.strictEqual(faultName({ kind: 'line', label: 'A - B', x_percent: 10, from: 'A' }), 'A - B, 10 % from A');
assert.strictEqual(faultName({ kind: 'bus', label: 'C' }), 'Bus C');
assert.strictEqual(mw(0.4), '0.4 MW');
assert.strictEqual(dipColour(0.95).background, '#ffffff');
assert.strictEqual(dipColour(0).background, '#0e3d7e');
assert.notStrictEqual(dipColour(0.8).background, dipColour(0.3).background);

// ---- CSV: one line per fault, names quoted, no formula injection
const csv = resultsCsv({
    loads: [{ name: 'DC, north' }, { name: '=1+1' }],
    faults: [{ kind: 'line', label: '=cmd', x_percent: 10, type: '3ph', vn_kv: 230, clearing_ms: 80, lost_mw: 400, second_mw: 0,
        isolated_mw: 0, ups_mw: 300, max_vm_after: 1.05, v: [0.3, 0.8], why: ['curve', 'ups'] }]
}).split('\r\n');
assert.strictEqual(csv.length, 2);
assert.ok(csv[0].includes('"DC, north: voltage (p.u.)"'));
assert.ok(csv[0].includes("'=1+1: outcome"));
assert.ok(csv[1].startsWith("line,'=cmd,10,three-phase,230,80,400,"));
assert.ok(csv[1].endsWith('0.3,leaves: dip too long,0.8,"UPS, returns"'));

// ---- loads ticked at first
const pick = (loads) => defaultLoadChoice(loads).map((l) => l.label);
assert.deepStrictEqual(pick([{ label: 'City' }, { label: 'X', computational: true }]), ['X']);
assert.deepStrictEqual(pick([{ label: 'City' }, { label: 'DC A' }, { label: 'Data centre 2' }]), ['DC A', 'Data centre 2']);
assert.deepStrictEqual(pick([{ label: 'City' }, { label: 'Factory' }]), ['City', 'Factory']);

// ---- the example template: five data centers, and small enough for the free plan
const tpl = fs.readFileSync(path.join(DIR, '../../../templates/tutorials/data_center_load_loss.drawio'), 'utf8');
const count = (shape) => (tpl.match(new RegExp(`shapeELXXX=${shape}[;"]`, 'g')) || []).length;
assert.strictEqual(count('Bus'), 8);
assert.strictEqual((tpl.match(/dc_computational_enabled="true"/g) || []).length, 5);
const cells = {};
for (const m of tpl.matchAll(/<object name="([^"]*)"([^>]*)id="([^"]*)">\s*<mxCell style="([^"]*)"/g)) {
    const attrs = Object.fromEntries([...m[2].matchAll(/(\w+)="([^"]*)"/g)].map((a) => [a[1], a[2]]));
    cells[m[3]] = { id: m[3], vertex: true, style: m[4], mxObjectId: `mxCell#${m[3]}`,
        value: { getAttribute: (k) => (k === 'name' ? m[1] : attrs[k] ?? null) } };
}
const loads = listDiagramLoads({ getModel: () => ({ cells }) });
assert.deepStrictEqual(loads.map((l) => l.label), ['City', 'DC A', 'DC B', 'DC C', 'DC D', 'DC E']);
assert.strictEqual(defaultLoadChoice(loads).reduce((sum, l) => sum + l.p_mw, 0), 2600);

console.log('data-center-load-loss.test.js: OK');
