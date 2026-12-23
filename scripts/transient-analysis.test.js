/**
 * Transient analysis: scenarios of the settings window, settings of the former stability window, reading a plot file of ATP, comparison, CSV and texts.
 * Run: node scripts/transient-analysis.test.js [file.pl4]
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const DIR = path.join(__dirname, '../src/main/webapp/js/electrisim/dialogs');

/** Loads a module's own functions without its imports (they need a browser). */
function load(file, names, globals = {}) {
    const src = fs.readFileSync(path.join(DIR, file), 'utf8')
        .replace(/^import .*$/gm, '')
        .replace(/^export (function|const|class) /gm, '$1 ')
        .replace(/\bextends Dialog\b/, 'extends (class {})');
    return new Function(...Object.keys(globals), `${src}\nreturn { ${names.join(', ')} };`)(...Object.values(globals));
}

const { parsePl4, atpCurve, compareCurves, wavesCsv, headline, fmt, niceStep, suitUnits, amps, stabilityText } = load('TransientAnalysisResultsDialog.js',
    ['parsePl4', 'atpCurve', 'compareCurves', 'wavesCsv', 'headline', 'fmt', 'niceStep', 'suitUnits', 'amps', 'stabilityText']);

const parseCellStyle = (style) => Object.fromEntries(style.split(';').filter((s) => s.includes('=')).map((s) => s.split('=')));
const { listStudyElements, scenarioSettings, whatIsMissing, SCENARIOS, hasDynamics, fromStabilitySettings } = load('TransientAnalysisDialog.js',
    ['listStudyElements', 'scenarioSettings', 'whatIsMissing', 'SCENARIOS', 'hasDynamics', 'fromStabilitySettings'],
    { parseCellStyle, getLineBusEndpointsForPayload: () => ({ busFrom: 'mxCell_1', busTo: 'mxCell_2' }) });

// ---- elements of the diagram
const cell = (id, type, name, extra = {}) => ({ id: `c${id}`, mxObjectId: `mxCell#${id}`, style: `shapeELXXX=${type};x=1`,
    value: { getAttribute: (k) => ({ name, ...extra }[k] ?? null) } });
const cells = [cell(1, 'Bus', 'North', { vn_kv: '110' }), cell(2, 'Bus', 'South', { vn_kv: '110' }), cell(3, 'Line', 'L1'),
    cell(4, 'Transformer', 'T1'), cell(5, 'Load', 'City'), cell(6, 'Load', 'City'), cell(7, 'Result', 'x'), { id: '0' }];
const elements = listStudyElements({ getModel: () => ({ cells: Object.fromEntries(cells.map((c) => [c.id, c])) }) });
assert.deepStrictEqual(elements.map((e) => e.label), ['North', 'South', 'L1', 'T1', 'City', 'City (2)']);
assert.deepStrictEqual(elements[2].ends, ['North', 'South']);
assert.strictEqual(elements[0].vn_kv, 110);

// ---- ready-made scenarios point at something that fits, or stay empty and say so
for (const [name] of SCENARIOS) {
    const s = scenarioSettings(name, elements, null);
    if (name === 'own') { assert.strictEqual(s, null); continue; }
    assert.ok(s.events.length >= 1, name);
    assert.strictEqual(whatIsMissing(s.events) === '', !['capacitor_switching', 'generator_trip'].includes(name), name);
}
assert.strictEqual(scenarioSettings('short_circuit', elements, 'c2').events[0].target, 'c2');
assert.strictEqual(scenarioSettings('short_circuit', elements, null).events[0].target, 'c1');
assert.strictEqual(scenarioSettings('fault_clearing', elements, null).events.map((e) => e.target).join(), 'c3,c3');
assert.strictEqual(scenarioSettings('transformer_inrush', elements, null).model.saturation, true);
assert.ok(whatIsMissing([]).includes('at least one event'));
assert.ok(whatIsMissing([{ kind: 'open', target: '' }]).startsWith('Event 1 (breaker opens)'));

// ---- both time scales are the start when something on the diagram moves in a stability study
const graphOf = (...list) => ({ getModel: () => ({ cells: Object.fromEntries(list.map((c) => [c.id, c])) }) });
assert.strictEqual(hasDynamics(graphOf(...cells)), false);
assert.strictEqual(hasDynamics(graphOf(cell(1, 'Generator', 'G'))), true);
assert.strictEqual(hasDynamics(graphOf(cell(1, 'Static Generator', 'PV', { dyn_plant_kind: 'NONE' }))), false);
assert.strictEqual(hasDynamics(graphOf(cell(1, 'Static Generator', 'PV', { dyn_plant_kind: 'IBR' }))), true);
assert.strictEqual(hasDynamics(graphOf(cell(1, 'Load', 'DC', { dc_computational_enabled: 'true' }))), true);

// ---- what a diagram saved with the former Transient Stability window
const old = { frequency: '60', sn_mva: '100', tf: '10', tstep: '0', fault_bus: 'mxCell_1', fault_tf: '1.0', fault_tc: '1.15', fault_xf: '0.05',
    fault_rf: '0', toggle_line: 'mxCell_3', toggle_t: '2.5', toggle_gen: '', toggle_gen_t: '2', poi_bus: 'mxCell_2' };
let taken = fromStabilitySettings(old, elements);
assert.strictEqual(taken.mode, 'slow');
assert.deepStrictEqual([taken.frequency, taken.tf_s, taken.poi_bus, taken.tstep_ms], ['60', '10', 'mxCell_2', '']);
assert.deepStrictEqual(taken.events.map((e) => [e.kind, e.target, e.t_ms]), [['fault', 'c1', '1000'], ['open', 'c3', '2500']]);
assert.deepStrictEqual([taken.events[0].duration_ms, taken.events[0].x_ohm, taken.events[0].r_ohm], ['150', '6.05', '0'], '0.05 p.u. of 121 ohm');
taken = fromStabilitySettings({ ...old, fault_xf: '0.0001', toggle_line: '' }, elements);
assert.deepStrictEqual([taken.events.length, taken.events[0].x_ohm], [1, '0'], 'the smallest reactance is a solid fault');
assert.strictEqual(fromStabilitySettings({ ...old, fault_bus: 'gone', toggle_line: '' }, elements), null);
assert.strictEqual(fromStabilitySettings(undefined, elements), null);

// ---- a plot file of ATP, written here by the layout of the format
function writePl4(dt, curves, rows) {
    const head = 80 + 16 * curves.length;
    const buffer = new ArrayBuffer(head + rows.length * 4 * (curves.length + 1));
    const v = new DataView(buffer);
    v.setFloat32(40, dt, true);
    v.setUint32(48, 2 * curves.length, true);
    v.setUint32(56, buffer.byteLength + 1, true);
    curves.forEach(([type, from, to], i) => {
        [...String(type) + from.padEnd(6) + to.padEnd(6)].forEach((ch, k) => v.setUint8(80 + 16 * i + 3 + k, ch.charCodeAt(0)));
    });
    rows.forEach((row, i) => row.forEach((x, k) => v.setFloat32(head + 4 * (i * (curves.length + 1) + k), x, true)));
    return buffer;
}
const dt = 1e-4;
const wave = (i) => 1000 * Math.sin(2 * Math.PI * 50 * i * dt);
const rows = Array.from({ length: 201 }, (_, i) => [i * dt, wave(i), 0.25 * wave(i), -40 * i, 3000]);
const pl4 = parsePl4(writePl4(dt, [[4, 'NORTHA', ''], [4, 'K001A', ''], [9, 'K001A', 'NORTHA'], [9, 'F001', 'TERRA']], rows));
assert.strictEqual(pl4.steps, 201);
assert.deepStrictEqual(pl4.curves[2], { type: 9, from: 'K001A', to: 'NORTHA' });
assert.ok(Math.abs(atpCurve(pl4, { kind: 'v', nodes: ['NORTHA'] })[50] - 1) < 1e-6, 'volts become kV');
assert.ok(Math.abs(atpCurve(pl4, { kind: 'vv', nodes: ['NORTHA', 'K001A'] })[50] - 0.75) < 1e-6, 'voltage across a breaker');
assert.ok(Math.abs(atpCurve(pl4, { kind: 'i', pairs: [['NORTHA', 'K001A']] })[10] - 0.4) < 1e-6, 'a switch the other way round');
assert.ok(Math.abs(atpCurve(pl4, { kind: 'i', pairs: [['F001', '']] })[10] - 3) < 1e-6, 'a switch to ground');
assert.strictEqual(atpCurve(pl4, { kind: 'v', nodes: ['NOBODY'] }), null);
assert.throws(() => parsePl4(new ArrayBuffer(4000)), /not a plot file/);
assert.throws(() => parsePl4(new ArrayBuffer(10)), /not a plot file/);

// ---- comparison: no gap for the same curve, whether every sample is stored or minimum and maximum
const time = { start_ms: 0, dt_ms: 0.1, samples_per_point: 1 };
const y = rows.map((r) => r[1] / 1000);
const plot = { title: 'North', unit: 'kV', channels: [{ phase: 'A', y, atpY: atpCurve(pl4, { kind: 'v', nodes: ['NORTHA'] }) }] };
let c = compareCurves(plot, time, pl4.t);
assert.ok(c.gap < 1e-6 && Math.abs(c.peak - 1) < 1e-6, JSON.stringify(c));
const lo = [];
const hi = [];
for (let i = 0; i + 4 <= y.length; i += 4) { lo.push(Math.min(...y.slice(i, i + 4))); hi.push(Math.max(...y.slice(i, i + 4))); }
c = compareCurves({ channels: [{ phase: 'A', lo, hi, atpY: plot.channels[0].atpY }] }, { start_ms: 0, dt_ms: 0.4, samples_per_point: 4 }, pl4.t);
assert.ok(c.gap < 1e-6, `the first sample of the next interval does not count: ${c.gap}`);
c = compareCurves({ channels: [{ phase: 'A', y: y.map((v) => v * 1.1), atpY: plot.channels[0].atpY }] }, time, pl4.t);
assert.ok(Math.abs(c.share - 0.1 / 1.1) < 1e-3);
assert.strictEqual(compareCurves({ channels: [{ phase: 'A', y }] }, time, pl4.t), null);

// ---- CSV: names quoted, no formula injection, both limits of a packed curve
const csv = wavesCsv({ time: { start_ms: 0, dt_ms: 0.5 }, plots: [
    { title: '=1+1', unit: 'kV', channels: [{ phase: 'A', y: [1, 2] }] },
    { title: 'a, b', unit: 'kA', channels: [{ phase: 'B', lo: [-1, -2], hi: [3, 4] }] }] }).split('\r\n');
assert.strictEqual(csv[0], 'Time (ms),"\'=1+1, phase A (kV)","a, b, phase B (kA) min","a, b, phase B (kA) max"');
assert.deepStrictEqual(csv.slice(1), ['0,1,-1,3', '0.5,2,-2,4']);

// ---- texts
const base = { buses: [{ bus: 'North', peak_pu: 1.734, peak_kv: 155.7 }], faults: [], breakers: [], arresters: [] };
assert.deepStrictEqual(headline(base), ['Highest voltage: 1.73 p.u. (156 kV) at North.']);
assert.ok(headline({ ...base, buses: [{ bus: 'North', peak_pu: 27, peak_kv: 2430 }] })[0].includes('would flash over'));
assert.ok(headline({ ...base, faults: [{ phase: 'B', peak_ka: 40.12, rms_ka: 15.5 }] })[0].startsWith('The fault current peaks at 40.1 kA in phase B, with 15.5 kA r.m.s.'));
assert.ok(headline({ ...base, breakers: [{ phase: 'A', peak_ka: 1.2, closed_ms: 20, recovery_kv: null }] })[0].includes('closing breaker peaks at 1.2 kA'));
assert.strictEqual(fmt(null), '—');
assert.strictEqual(fmt(1234.567), '1,235');
assert.strictEqual(fmt(0.00001234), '1.2e-5');
assert.strictEqual(niceStep(37, 4), 10);

// ---- the stability part in words
assert.deepStrictEqual(stabilityText(null), []);
assert.deepStrictEqual(stabilityText({ error: 'No machine.' }), ['No machine.']);
assert.deepStrictEqual(stabilityText({ summary: { in_step: true, spread_max_deg: 66.6, spread_before_deg: 50.2 } }),
    ['The machines stay in step: their rotor angles move up to 67° apart (50° before the event).']);
assert.ok(stabilityText({ summary: { in_step: false, spread_max_deg: 181, end_s: 0.54 } })[0].includes('falls out of step'));
assert.deepStrictEqual(stabilityText({ frequency_base_hz: 50, poi_metrics: { frequency_nadir_hz: 49.5 },
    summary: { end_s: 10, lowest_voltage_end_pu: 0.7, lowest_voltage_end_bus: 'X' } }), ['Lowest frequency: 49.5 Hz.', 'At 10 s the voltage at X is only 0.7 p.u.']);

// ---- small currents in A
assert.strictEqual(amps(0.0123), '12.3 A');
assert.strictEqual(amps(12.34), '12.3 kA');
const small = suitUnits({ unit: 'kA', channels: [{ phase: 'A', lo: [-0.01], hi: [0.02] }] });
assert.deepStrictEqual([small.unit, small.factor, small.channels[0].lo, small.channels[0].hi], ['A', 1000, [-10], [20]]);
assert.strictEqual(suitUnits({ unit: 'kA', channels: [{ y: [3] }] }).unit, 'kA');
assert.strictEqual(suitUnits({ unit: 'kV', channels: [{ y: [0.01] }] }).unit, 'kV');

// ---- the main line, not the first in the alphabet
const lines = [{ id: 'x', type: 'Line', vn_kv: 0.4, size: 9 }, { id: 'y', type: 'Line', vn_kv: 110, size: 5 }, { id: 'z', type: 'Line', vn_kv: 110, size: 30 }];
assert.strictEqual(scenarioSettings('line_energisation', lines, null).events[0].target, 'z');
assert.strictEqual(scenarioSettings('line_energisation', lines, 'x').events[0].target, 'x');

// ---- a real plot file, when one is given
if (process.argv[2]) {
    const file = process.argv[2] === '-' ? fs.readFileSync(0) : fs.readFileSync(process.argv[2]);
    const real = parsePl4(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
    console.log(`real file: ${real.steps} rows, step ${(real.t[1] - real.t[0]).toExponential(3)} s, end ${real.t[real.steps - 1].toFixed(5)} s, curves`,
        real.curves.slice(0, 8).map((q) => `${q.type}:${q.from}-${q.to}`).join(' '),
        '| max |first curve|', Math.max(...real.column(0).map(Math.abs)).toPrecision(5));
}

console.log('transient-analysis.test.js: OK');
