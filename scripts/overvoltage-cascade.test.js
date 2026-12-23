/**
 * Overvoltage Cascade: texts, voltage traces and CSV of the results window, the table of single units, the template.
 * Run: node scripts/overvoltage-cascade.test.js
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const DIR = path.join(__dirname, '../src/main/webapp/js/electrisim/dialogs');
function load(file, names) {
    const src = fs.readFileSync(path.join(DIR, file), 'utf8')
        .replace(/^import .*$/gm, '').replace(/^export (function|const|class) /gm, '$1 ')
        .replace(/\bextends Dialog\b/, 'extends (class {})');
    return new Function(`${src}\nreturn { ${names.join(', ')} };`)();
}
const { verdict, stepText, voltageTraces, resultsCsv, seconds, placeLabels } =
    load('OvervoltageCascadeResultsDialog.js', ['verdict', 'stepText', 'voltageTraces', 'resultsCsv', 'seconds', 'placeLabels']);
const { unitTable, listGeneratingUnits } = load('OvervoltageCascadeDialog.js', ['unitTable', 'listGeneratingUnits']);

const units = [{ id: 'a', name: 'PV A', p_mw: 300, can_trip: true, trip_pu: 1.1, v_before: 1.07 },
    { id: 'b', name: 'PV B', p_mw: 500, can_trip: true, trip_pu: 1.1, v_before: 1.07 },
    { id: 'c', name: 'Wind C', p_mw: 200, can_trip: true, trip_pu: 1.1, v_before: 1.05 }];
const event = { kind: 'unit', id: 'a', text: 'Loss of PV A', first_mw: 300, tripped_mw: 500, total_mw: 800, trips: 1, duration_s: 1.5, solved: true, vmax: 1.16,
    steps: [{ t: 0, vmax: 1.12, v: [1.11, 1.12, 1.08], actions: [{ what: 'event', id: 'a', name: 'PV A', mw: 300 }] },
        { t: 1.5, vmax: 1.16, v: [1.15, 1.16, 1.09], actions: [{ what: 'trip', id: 'b', name: 'PV B', mw: 500 }] }] };
const r = { summary: { events: 3, events_with_cascade: 1, no_solution: 0, generation_mw: 1000, events_over_limit: 0 }, settings: { limit_mw: 0 }, events: [event], units };

let v = verdict(r);
assert.strictEqual(v.tone, 'bad');
assert.strictEqual(v.text, 'Loss of PV A (300 MW) trips 1 more unit: 800 MW of 1,000 MW is gone in 1.5 s.');
assert.strictEqual(v.detail, '1 of 3 first events starts a cascade.');
assert.ok(verdict({ ...r, summary: { ...r.summary, generation_mw: 800 } }).text.includes('all 800 MW are gone'));
assert.strictEqual(verdict({ ...r, settings: { limit_mw: 3000 } }).tone, 'good');
assert.strictEqual(verdict({ ...r, settings: { limit_mw: 500 }, summary: { ...r.summary, events_over_limit: 1 } }).tone, 'bad');
// an event that trips nothing but has no solution is named even when another one cascades
const dark = { kind: 'line', id: 'l', text: 'Loss of line A - B', first_mw: 0, tripped_mw: 0, total_mw: 0, trips: 0, duration_s: 0, solved: false, vmax: null, steps: [{ t: 0, vmax: null, v: null, actions: [{ what: 'event', id: 'l', name: 'A - B', mw: 0 }] }] };
assert.ok(verdict({ ...r, events: [event, dark] }).detail.endsWith('Loss of line A - B trips no unit but leaves the load flow without a solution.'));
assert.ok(verdict({ ...r, events: [event, dark, dark] }).detail.endsWith('2 first events trip no unit but leave the load flow without a solution.'));
assert.deepStrictEqual(voltageTraces(dark, units, 1), []);
v = verdict({ ...r, summary: { ...r.summary, events_with_cascade: 0 } });
assert.strictEqual(v.tone, 'good');
assert.ok(v.text.startsWith('No cascade'));
assert.strictEqual(verdict({ ...r, summary: { ...r.summary, events_with_cascade: 0, no_solution: 2 } }).tone, 'bad');

assert.strictEqual(stepText(event.steps[1]), 'PV B trips, 500 MW');
assert.strictEqual(stepText({ actions: [{ what: 'reactor', name: 'R1', mvar: 150 }, { what: 'event', name: 'Line 1', mw: 0 }] }), 'R1 switches in, 150 Mvar; Line 1 is lost');
assert.strictEqual(seconds(1.5), '1.5 s');

// traces: the unit lost first has none, B ends at its trip with the voltage from before it, C runs to the end
const t = voltageTraces(event, units, 2);
assert.deepStrictEqual(t.map((x) => x.name), ['PV B', 'Wind C']);
assert.deepStrictEqual(t[0], { name: 'PV B', mw: 500, points: [[0, 1.12], [1.5, 1.12]], trip: { t: 1.5, v: 1.12 } });
assert.deepStrictEqual(t[1].points, [[0, 1.08], [1.5, 1.08], [1.5, 1.09], [2, 1.09]]);
// a chain that ends without a solution still ends the traces where they are known
const lost = { ...event, solved: false, steps: [event.steps[0], { t: 1.5, vmax: null, v: null, actions: event.steps[1].actions }] };
assert.strictEqual(voltageTraces(lost, units, 2).length, 2);

// names at the line ends: beside a free end, moved away from a line that runs on, never on top of each other
const area = { left: 50, right: 1100, top: 18, bottom: 290 };
assert.deepStrictEqual(placeLabels([{ x: 500, y: 100, text: 'PV B, 500 MW' }], [[300, 100, 500, 100]], area).map((l) => [l.x, l.y]), [[510, 104]]);
const moved = placeLabels([{ x: 500, y: 100, text: 'PV B, 500 MW' }], [[300, 100, 500, 100], [500, 101, 900, 101]], area)[0];
assert.ok(moved.y < 98 || moved.y - 12 > 101);
const pair = placeLabels([{ x: 500, y: 100, text: 'PV B, 500 MW' }, { x: 500, y: 104, text: 'PV C, 400 MW' }], [], area);
assert.ok(Math.abs(pair[0].y - pair[1].y) >= 12 || Math.abs(pair[0].x - pair[1].x) > 80);

const csv = resultsCsv({ ...r, units: [{ ...units[0], name: '=x' }, units[1], units[2]] }).split('\r\n');
assert.strictEqual(csv.length, 3);
assert.ok(csv[0].endsWith("'=x (p.u.),PV B (p.u.),Wind C (p.u.)"));
assert.strictEqual(csv[2], 'Loss of PV A,1,1.5,"PV B trips, 500 MW",800,1.16,1.15,1.16,1.09');

assert.deepStrictEqual(unitTable([{ id: '1', trip_pu: '', delay_s: '' , can_trip: true }, { id: '2', trip_pu: '1,12', delay_s: '0', can_trip: true }, { id: '3', trip_pu: '', delay_s: '', can_trip: false, holds_v: false }, { id: '4', trip_pu: '', delay_s: '', can_trip: true, holds_v: true }]),
    { 2: { trip_pu: 1.12, delay_s: 0 }, 3: { can_trip: false }, 4: { holds_v: true } });

// the template: six plants, 2,400 MW, free plan, and study settings that name its plants
const tpl = fs.readFileSync(path.join(DIR, '../../../templates/tutorials/overvoltage_cascade.drawio'), 'utf8');
assert.strictEqual((tpl.match(/shapeELXXX=Bus[;"]/g) || []).length, 6);
const cells = {};
for (const m of tpl.matchAll(/<object name="([^"]*)"([^>]*)id="([^"]*)">\s*<mxCell style="([^"]*)"/g)) {
    const attrs = Object.fromEntries([...m[2].matchAll(/(\w+)="([^"]*)"/g)].map((a) => [a[1], a[2]]));
    cells[m[3]] = { id: m[3], vertex: true, style: m[4], value: { getAttribute: (k) => (k === 'name' ? m[1] : attrs[k] ?? null) } };
}
const plants = listGeneratingUnits({ getModel: () => ({ cells }) });
assert.strictEqual(plants.length, 6);
assert.ok(plants.every((u) => u.fixed_q));
assert.strictEqual(plants.reduce((s, u) => s + u.p_mw, 0), 2400);
const saved = JSON.parse(/electrisim_study_settings="([^"]*)"/.exec(tpl)[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&')).overvoltageCascade;
assert.deepStrictEqual(Object.keys(JSON.parse(saved.units)).sort(), plants.map((u) => u.id).sort());

console.log('overvoltage-cascade.test.js: OK');
