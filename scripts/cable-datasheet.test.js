/**
 * Unit checks for the cable datasheet import: utils/cableDatasheetParser.js (reading values from
 * datasheet text) and utils/cableDatasheetChecker.js (engineering checks and Line values).
 * Run: node scripts/cable-datasheet.test.js
 *
 * The datasheet rows below copy the layout of a two-column manufacturer product sheet
 * (label | value, Dutch labels, decimal commas, one wrapped label).
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const dir = path.join(__dirname, '..', 'src', 'main', 'webapp', 'js', 'electrisim', 'utils');
const strip = (src) => src.replace(/^import [\s\S]*?;\s*$/gm, '').replace(/^export /gm, '');
const sandbox = {};
vm.runInNewContext(
    strip(fs.readFileSync(path.join(dir, 'cableDatasheetParser.js'), 'utf8')) + '\n' +
    strip(fs.readFileSync(path.join(dir, 'cableDatasheetChecker.js'), 'utf8')) +
    '\n;Object.assign(this, { parseNumber, parseQuantity, splitVoltageTriple, matchLabel, buildRows, rowsFromPlainText,' +
    ' extractCableParameters, parametersFromAiJson, parseAiAnswerText, evaluateCable, impliedFrequency,' +
    ' adiabaticEndTemperature, geometricCapacitance, formatCheckReport, detectDecimalComma });',
    sandbox
);
const S = sandbox;

let failed = 0;
let passed = 0;
function check(actual, expected, label, tol = 1e-9) {
    const ok = typeof expected === 'number'
        ? Number.isFinite(actual) && Math.abs(actual - expected) <= tol * Math.max(1, Math.abs(expected))
        : actual === expected;
    if (!ok) {
        failed++;
        console.error(`FAIL ${label}: got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`);
    } else {
        passed++;
    }
}

// ------------------------------------------------------------------ numbers and units
check(S.parseNumber('1,15', true), 1.15, 'decimal comma');
check(S.parseNumber('1.600', true), 1600, 'thousands point in a decimal-comma document');
check(S.parseNumber('1.600', false), 1.6, 'decimal point');
check(S.parseNumber('1,234.5', false), 1234.5, 'thousands comma + decimal point');
check(S.parseNumber('0.0754', true), 0.0754, 'decimal point in a decimal-comma document');
check(S.parseNumber('1,600', false), 1600, 'thousands comma in an English document');

const q = (t, quantity, dc = true) => S.parseQuantity(t, quantity, { decimalComma: dc });
check(q('0,236 μF/km', 'nf_per_km').value, 236, 'µF/km (Greek mu) to nF/km');
check(q('0,236 µF/km', 'nf_per_km').value, 236, 'µF/km (micro sign) to nF/km');
check(q('0,27 mH/km', 'mh_per_km').value, 0.27, 'mH/km');
check(q('0.36 µH/m', 'mh_per_km', false).value, 0.36, 'µH/m = mH/km');
check(q('1 kA', 'current').value, 1000, 'kA to A');
check(q('119 A', 'current').value, 119, 'A');
check(q('1,15 Ohm/km', 'ohm_per_km').value, 1.15, 'Ohm/km');
check(q('75.4 mΩ/km', 'ohm_per_km', false).value, 0.0754, 'mΩ/km');
check(q('0.0754 Ω/km', 'ohm_per_km', false).value, 0.0754, 'Ω/km');
check(q('0.115 Ω/1000ft', 'ohm_per_km', false).value, 0.115 * 3.28084, 'Ω/1000 ft', 1e-6);
check(q('210 pF/m', 'nf_per_km', false).value, 210, 'pF/m = nF/km');
check(q('90 °C', 'temperature').value, 90, '°C');
check(q('16 mm²', 'area').value, 16, 'mm²');
check(q('1,4 furlongs', 'ohm_per_km').ok, false, 'unknown unit is not accepted');
check(S.parseQuantity('0.08', 'ohm_per_km', { unitHint: 'Ω/km' }).value, 0.08, 'unit from the label');

const t1 = S.splitVoltageTriple('12/20 (24) kV');
check(t1.u0, 12, 'U0 of 12/20 (24) kV'); check(t1.u, 20, 'U'); check(t1.um, 24, 'Um');
const t2 = S.splitVoltageTriple('0,6/1 kV', true);
check(t2.u0, 0.6, 'U0 of 0,6/1 kV'); check(t2.u, 1, 'U of 0,6/1 kV');

// ------------------------------------------------------------------ labels in several languages
const labels = [
    ['geleider dc weerstand @ 20°c', 'r_dc20'],
    ['geleider ac weerstand @ max. cont. geleidertemp.', 'r_ac'],
    ['scherm dc weerstand', 'screen_r_dc'],
    ['bedrijfscapaciteit (nom.)', 'capacitance'],
    ['inductie', 'inductance'],
    ['bedrijfsreactantie', 'reactance'],
    ['kortsluitstroom geleider (5 sec)', 'sc_current_conductor'],
    ['kortsluitstroom scherm (5 sec)', 'sc_current_screen'],
    ['toelaatbare stroom in grond', 'current_ground'],
    ['toelaatbare stroom in lucht', 'current_air'],
    ['max. toelaatbare geleidertemperatuur', 'max_conductor_temp'],
    ['toegestane kabelbuitentemperatuur tijdens montage/handeling', null],
    ['nom. spanning u0', 'u0'],
    ['nom. spanning u', 'u'],
    ['nom. geleiderdoorsnede', 'cross_section'],
    ['nom. equivalente koperdoorsnede bewapening', 'screen_cross_section'],
    ['aantal aders', 'n_cores'],
    ['geleidermateriaal', 'conductor_material'],
    ['norm geleidermateriaal', null],
    ['materiaal aderisolatie', 'insulation_material'],
    ['nom. geleiderdiameter', 'conductor_diameter'],
    ['diameter over binnenmantel (nom.)', null],
    ['diameter over isolatie (bij sector: sector hoogte)', 'diameter_over_insulation'],
    ['max. dc resistance of conductor at 20 °c', 'r_dc20'],
    ['ac resistance at 90 °c', 'r_ac'],
    ['conductor resistance at 90 °c', 'r_ac'],
    ['insulation resistance', null],
    ['operating capacitance', 'capacitance'],
    ['current carrying capacity, laid direct in ground', 'current_ground'],
    ['current rating in duct', 'current_duct'],
    ['inductive reactance', 'reactance'],
    ['zero sequence resistance', 'r0'],
    ['zero sequence reactance', 'x0'],
    ['max. short-circuit temperature', 'sc_temp'],
    ['rated voltage u0/u (um)', 'u0'],
    ['leiterwiderstand bei 20 °c', 'r_dc20'],
    ['betriebskapazität', 'capacitance'],
    ['induktivität', 'inductance'],
    ['belastbarkeit in erde', 'current_ground'],
    ['belastbarkeit in luft', 'current_air'],
    ['rezystancja żyły przy 20°c', 'r_dc20'],
    ['obciążalność prądowa w ziemi', 'current_ground'],
    ['pojemność robocza', 'capacitance'],
    ['résistance de l\'âme à 20 °c', 'r_dc20'],
];
labels.forEach(([l, key]) => check(S.matchLabel(l), key, `label "${l}"`));

// ------------------------------------------------------------------ rows from positioned text
// Two-column sheet: labels at x = 58, values at x = 253, 19 pt per row; one wrapped label.
function sheet(rows, page = 3, top = 400) {
    const items = [];
    let y = top;
    rows.forEach(([label, value, wrap]) => {
        items.push({ str: label, x: 58.1, y, width: label.length * 4.2, height: 8.3 });
        if (value) items.push({ str: value, x: 253.1, y, width: value.length * 4.2, height: 8.3 });
        if (wrap) items.push({ str: wrap, x: 58.1, y: y - 9.9, width: wrap.length * 4.2, height: 8.3 });
        y -= 19.1;
    });
    return { page, items };
}
const pages = [
    { page: 1, items: [{ str: 'EG-YMeKas 3,0/3,0 kV', x: 53.9, y: 717, width: 166, height: 16.5 }] },
    sheet([['Type', 'EG-YMeKas 3,0/3,0 kV'], ['Aantal aders', '2'], ['Nom. geleiderdoorsnede', '16 mm²']], 1, 600),
    sheet([['Geleidermateriaal', 'Koper'], ['Materiaal aderisolatie', 'Gevulkaniseerd polyetheen (XLPE)'],
        ['Nom. geleiderdiameter', '4,85 mm'], ['Diameter over isolatie (bij sector: sector hoogte)', '8,8 mm']], 2, 600),
    sheet([
        ['Max. toelaatbare geleidertemperatuur', '90 °C'],
        ['Trekkracht met kop', '1.600 N'],
        ['Nom. spanning U0', '3 kV'],
        ['Nom. spanning U', '3 kV'],
        ['Geleider DC weerstand @ 20°C', '1,15 Ohm/km'],
        ['Geleider AC weerstand @ max. cont.', '1,4 Ohm/km', 'geleidertemp.'],
        ['Scherm DC weerstand', '1,15 Ohm/km'],
        ['Bedrijfscapaciteit (nom.)', '0,236 μF/km'],
        ['Inductie', '0,27 mH/km'],
        ['Kortsluitstroom geleider (5 sec)', '1 kA'],
        ['Bedrijfsreactantie', '0,0848 Ohm/km'],
        ['Belastbaarheids condities', 'Nederlandse Praktijk Richtlijn NPR 3626'],
        ['Toelaatbare stroom in grond', '119 A'],
        ['Toelaatbare stroom in lucht', '129 A'],
    ]),
];
const rows = S.buildRows(pages);
check(rows.some(r => r.text === 'Geleider AC weerstand @ max. cont. geleidertemp. | 1,4 Ohm/km'), true, 'wrapped label joined to its row');
const ex = S.extractCableParameters(rows);
check(ex.decimalComma, true, 'decimal comma detected');
const val = (k) => ex.params[k]?.[0]?.value;
check(val('r_dc20'), 1.15, 'R DC 20');
check(val('r_ac'), 1.4, 'R AC');
check(ex.params.r_ac[0].conditions.atMaxOperatingTemp, true, 'R AC at max. operating temperature');
check(val('capacitance'), 236, 'C in nF/km');
check(val('inductance'), 0.27, 'L');
check(val('reactance'), 0.0848, 'X');
check(val('current_ground'), 119, 'I ground');
check(val('current_air'), 129, 'I air');
check(val('sc_current_conductor'), 1000, 'I sc');
check(ex.params.sc_current_conductor[0].conditions.durationS, 5, 'I sc duration');
check(val('u0'), 3, 'U0'); check(val('u'), 3, 'U');
check(val('n_cores'), 2, 'cores'); check(val('cross_section'), 16, 'cross-section');
check(val('conductor_material'), 'Cu', 'material'); check(val('insulation_material'), 'XLPE', 'insulation');
check(val('max_conductor_temp'), 90, 'max temperature');
check(val('rating_conditions'), 'Nederlandse Praktijk Richtlijn NPR 3626', 'rating conditions');
check(ex.params.r_dc20[0].page, 3, 'source page kept');

// plain text (pasted) rows
const plain = S.extractCableParameters(S.rowsFromPlainText('Conductor resistance at 20 °C: 0.0754 Ω/km\nCapacitance\t0.36 µF/km\nRated voltage: 12/20 (24) kV'));
check(plain.params.r_dc20[0].value, 0.0754, 'plain text: R');
check(plain.params.capacitance[0].value, 360, 'plain text: C');
check(plain.params.um[0].value, 24, 'plain text: Um');

// ------------------------------------------------------------------ checker
const base = { busVoltagesKv: [3, 3], lengthKm: 2.5 };
let r = S.evaluateCable(ex, base);
check(r.blocking, false, '3 kV cable on a 3 kV network: no errors');
check(r.values.r_ohm_per_km, 1.15, 'R at 20 °C (AC/DC ratio < 1 is not applied)');
check(r.values.x_ohm_per_km, 0.08482, 'X from L at 50 Hz');
check(r.values.c_nf_per_km, 236, 'C');
check(r.values.max_i_ka, 0.119, 'rating in ground');
check(r.values.endtemp_degree, 250, 'XLPE short-circuit limit');
check(r.values.length_km, 2.5, 'length');
const has = (res, status, re) => res.checks.some(c => c.status === status && re.test(c.title));
check(has(r, 'warn', /AC resistance is .* below the DC resistance/), true, 'AC below DC flagged');
check(has(r, 'pass', /agree at 50 Hz/), true, 'X and L agree at 50 Hz');
check(has(r, 'warn', /Two-core cable/), true, 'two-core cable flagged');
check(has(r, 'pass', /IEC 60228/), true, 'IEC 60228 check passes');
check(has(r, 'pass', /Capacitance agrees/), true, 'geometric capacitance check passes');
check(has(r, 'pass', /withstand 1 kA for 5 s is consistent/), true, 'short-circuit withstand consistent');

r = S.evaluateCable(ex, { ...base, busVoltagesKv: [20, 20] });
check(r.blocking, true, '3 kV cable on 20 kV: error');
check(has(r, 'error', /below the bus voltage 20 kV/), true, 'voltage error text');

r = S.evaluateCable(ex, { ...base, busVoltagesKv: [3, 0.4] });
check(has(r, 'error', /different voltages/), true, 'line across two voltage levels');

r = S.evaluateCable(ex, { ...base, frequencyHz: 60 });
check(r.values.x_ohm_per_km, 0.1018, 'X at 60 Hz from L');

r = S.evaluateCable(ex, { ...base, resistanceBasis: 'operating' });
check(r.values.r_ohm_per_km, 1.4, 'R at operating temperature');

r = S.evaluateCable(ex, { ...base, installation: 'air', df: 0.8, parallel: 2 });
check(r.values.max_i_ka, 0.129, 'rating in air');
check(r.values.df, 0.8, 'derating'); check(r.values.parallel, 2, 'parallel');

r = S.evaluateCable(ex, { ...base, installation: 'duct' });
check(r.blocking, true, 'no rating in duct: error');

r = S.evaluateCable(ex, { ...base, zeroSequence: 'estimate' });
check(r.values.r0_ohm_per_km, 4.6, 'rough R0 = R + 3 Rs');

r = S.evaluateCable(ex, { ...base, useCableName: true });
check(r.values.name, 'EG-YMeKas 3,0/3,0 kV 2x16', 'name from the cable type');

const imp = S.impliedFrequency(0.0848, 0.27);
check(imp.nominal, 50, 'implied frequency');
const ad = S.adiabaticEndTemperature(1000, 5, 16, 'Cu', 90);
check(Math.round(ad.endC), 241, 'adiabatic end temperature');
check(Math.round(S.geometricCapacitance(4.85, 8.8, 2.5)), 233, 'geometric capacitance');

// a conflicting X and L
const exBad = JSON.parse(JSON.stringify(ex));
exBad.params.reactance[0].value = 0.12;
r = S.evaluateCable(exBad, base);
check(has(r, 'error', /disagree/), true, 'X and L that disagree');

// no reactance at all
const exNoX = JSON.parse(JSON.stringify(ex));
delete exNoX.params.reactance; delete exNoX.params.inductance;
r = S.evaluateCable(exNoX, base);
check(has(r, 'error', /No reactance or inductance/), true, 'missing X is an error');

// ------------------------------------------------------------------ AI answer
const answer = 'Here you go:\n```json\n' + JSON.stringify({
    cable: { name: 'Test 1x240/25 12/20 kV', manufacturer: 'Example', article_number: '1', selected_size_note: '' },
    parameters: [
        { key: 'r_dc20', value: '0,0754', unit: 'Ohm/km', page: 2, source_text: 'R 20 °C 0,0754 Ohm/km', condition: '20 °C' },
        { key: 'u', value: '12/20 (24)', unit: 'kV', page: 1, source_text: '12/20 (24) kV', condition: '' },
        { key: 'capacitance', value: '0.36', unit: 'µF/km', page: 2, source_text: 'C 0.36 µF/km', condition: '' },
        { key: 'current_ground', value: '453', unit: 'A', page: 2, source_text: 'trefoil 453 A', condition: 'trefoil' },
        { key: 'unknown_key', value: '1', unit: '', page: 1, source_text: '', condition: '' },
    ],
    notes: [],
}) + '\n```';
const ai = S.parametersFromAiJson(S.parseAiAnswerText(answer));
check(ai.params.r_dc20[0].value, 0.0754, 'AI: decimal comma value converted by Electrisim');
check(ai.params.u[0].value, 20, 'AI: U from a voltage triple');
check(ai.params.capacitance[0].value, 360, 'AI: µF/km converted');
check(ai.params.current_ground[0].conditions.formation, 'trefoil', 'AI: condition kept');
check(ai.params.unknown_key, undefined, 'AI: unknown keys ignored');
check(ai.meta.type, 'Test 1x240/25 12/20 kV', 'AI: cable name');

const report = S.formatCheckReport({ fileName: 'x.pdf', extracted: ex, project: { frequencyHz: 50, lengthKm: 2.5, installation: 'ground', df: 1, parallel: 1, resistanceBasis: '20' }, result: S.evaluateCable(ex, base) });
check(/r_ohm_per_km = 1\.15/.test(report), true, 'report lists the line values');
check(/p\. 3 "1,15 Ohm\/km"/.test(report), true, 'report keeps the source');

if (failed) {
    console.error(`cable-datasheet: ${failed} failed, ${passed} passed`);
    process.exit(1);
}
console.log(`cable-datasheet: all ${passed} checks passed`);
