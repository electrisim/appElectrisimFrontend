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
    ' adiabaticEndTemperature, geometricCapacitance, formatCheckReport, detectDecimalComma, findCatalogueTables,' +
    ' applyCatalogueEntry, pickCatalogueEntry, matchColumnLabel, summariseRatingNote, parseSize, describeConditions });',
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

// ------------------------------------------------------------------ catalogue datasheet
// Layout of a medium-voltage catalogue: page 1 has two text columns ("Label: value" on the
// right), page 2 one table per voltage class (title line with U0/U (Um), a header of five
// lines with symbols and units, one row per size, footnotes and a note), page 3 a table of
// short-circuit current density per duration.
check(S.parseSize('1 x 240', true).crossSection, 240, 'size: 1 x 240');
check(S.parseSize('3x240/25', true).screen, 25, 'size: screen after the slash');
check(S.parseSize('1x240RM/25', true).nCores, 1, 'size: conductor shape code');
check(S.parseSize('Weight', true), null, 'size: text is not a size');
const colKey = (l) => S.matchColumnLabel(l).key;
check(colKey('R max. 20°C (Ω/km)'), 'r_dc20', 'column: R max. 20 °C');
check(colKey('R 90°C AC (Ω/km)'), 'r_ac', 'column: R at 90 °C');
check(colKey('X (Ω/km)'), 'reactance', 'column: X');
check(colKey('L (mH/km)'), 'inductance', 'column: L');
check(colKey('C (μF/km)'), 'capacitance', 'column: C');
check(colKey('Open air (A) 1'), 'current_air', 'column: open air');
check(colKey('Buried (A) 2'), 'current_ground', 'column: buried');
check(S.matchColumnLabel('Buried (A) 2').footnote, '2', 'column: footnote mark');
check(colKey('In duct (A)'), 'current_duct', 'column: duct');
check(colKey('Screen (mm2)'), 'screen_cross_section', 'column: screen');
check(colKey('External Diameter (mm)'), 'outer_diameter', 'column: external diameter');
check(colKey('Insulation Diameter (mm)'), 'diameter_over_insulation', 'column: diameter over insulation');
check(colKey('Weight (Kg/Km)'), null, 'column: weight ignored');
check(S.summariseRatingNote('Three single-core cables direct buried at 0,8 m depth with soil thermal resistivity of 1,5 K·m/W and 20°C of ground temperature according to IEC 60502-2.'),
    '3 single-core, buried, 0.8 m deep, 1.5 K·m/W, 20 °C ground, IEC 60502-2', 'rating footnote summary');

function cataloguePages() {
    const page = (n) => ({ page: n, items: [] });
    const p1 = page(1); const p2 = page(2); const p3 = page(3);
    const T = (pg, str, x, y, h = 7) => pg.items.push({ str, x, y, width: str.length * h * 0.5, height: h });
    T(p1, 'X-VOLT CU', 172, 802, 30);
    T(p1, 'Medium Voltage copper cable, XLPE insulation.', 172, 746, 10);
    T(p1, 'APPLICATION X-VOLT RHZ1 (S) is a Medium Voltage copper cable halogen-free', 37, 645); T(p1, 'CHARACTERISTICS', 306, 645, 10);
    T(p1, 'Medium Voltage: 6/10 (12) kV', 327, 618);
    T(p1, 'Electrolytic annealed copper, class 2 according to EN 60228 and', 37, 559); T(p1, 'Maximum conductor temperature: 90°C.', 327, 559);
    T(p1, 'IEC 60228.', 37, 549); T(p1, 'Maximum short-circuit temperature: 250°C (max 5 s).', 327, 549);
    T(p1, 'Copper wires and copper tape screen, with a minimum cross-', 37, 401);
    T(p1, 'section of 16mm2.', 37, 394);
    T(p1, 'and -2OL). Outer sheath', 37, 360); T(p1, 'Water Resistance: AD6 Waves.', 327, 360);
    let y = 640;
    const xs = [71, 133, 187, 240, 284, 323, 359, 399, 438, 480, 518];
    const table = (title, sizes) => {
        T(p2, title, 214, y, 10); y -= 18;
        T(p2, 'Conductor', 176, y); T(p2, 'Insulation', 229, y); T(p2, 'External', 276, y); T(p2, 'R max.', 357, y); y -= 4.8;
        ['Cross-section@60', 'Screen@128', 'Weight@319', 'X@406', 'C@445', 'Open air@471', 'Buried@513'].forEach((s) => { const [t, x] = s.split('@'); T(p2, t, Number(x), y); }); y -= 4.2;
        T(p2, 'Diameter', 178, y); T(p2, 'Diameter', 231, y); T(p2, 'Diameter', 275, y); T(p2, '20°C', 364, y, 5); y -= 2.6;
        ['(mm2)@73', '(mm2)@129', '(Kg/Km)@317', '(Ω/km)@396', '(μF/km)@433', '(A) 1@479', '(A) 2@517'].forEach((s) => { const [t, x] = s.split('@'); T(p2, t, Number(x), y); }); y -= 7.1;
        T(p2, '(mm)', 185, y); T(p2, '(mm)', 238, y); T(p2, '(mm)', 282, y); T(p2, '(Ω/km)', 357, y); y -= 11;
        sizes.forEach((row) => { row.split(' | ').forEach((s, k) => T(p2, s, xs[k], y)); y -= 11.4; });
        y -= 22;
    };
    table('X-VOLT RHZ1 (S) 6/10 (12) kV', ['1 x 70 | H16 | 10,0 | 17,2 | 25,1 | 1.215 | 0,268 | 0,117 | 0,270 | 296 | 239',
        '1 x 240 | H16 | 18,1 | 25,3 | 31,6 | 2.810 | 0,0754 | 0,094 | 0,463 | 641 | 469']);
    table('X-VOLT RHZ1 (S) 12/20 (24) kV', ['1 x 95 | H16 | 11,1 | 22,1 | 28,2 | 1.535 | 0,193 | 0,118 | 0,216 | 361 | 285',
        '1 x 240 | H16 | 18,1 | 29,1 | 36,3 | 3,040 | 0,0754 | 0,103 | 0,309 | 641 | 469',
        '1 x 630 | H16 | 30,0 | 42,1 | 50,8 | 7.215 | 0,0283 | 0,092 | 0,592 | 1.196 | 772']);
    T(p2, '1 Three single-core cables in open air at 30°C ambient temperature according to IEC 60502-2.', 37, y); y -= 9.5;
    T(p2, '2 Three single-core cables direct buried at 0,8 m depth with soil thermal resistivity of 1,5 K·m/W and 20°C of ground temperature according to IEC 60502-2.', 37, y); y -= 22;
    T(p2, 'Reactance (X) is calculated at 50 Hz and for three single-core cables (in triangle or trefoil formation).', 37, y);
    T(p3, 'Time (s)', 37, 705); ['0,1', '0,5', '1', '2', '3'].forEach((s, k) => T(p3, s, 96 + k * 45, 705));
    T(p3, 'A/mm2', 37, 691); ['452', '202', '143', '101', '83'].forEach((s, k) => T(p3, s, 95 + k * 45, 691));
    return [p1, p2, p3];
}
const catRows = S.buildRows(cataloguePages());
const cx = S.extractCableParameters(catRows);
check(cx.catalogue && cx.catalogue.kind, 'rows', 'catalogue: tables found');
check(cx.catalogue.tables.length, 2, 'catalogue: one table per voltage class');
check(cx.catalogue.entries.length, 5, 'catalogue: one entry per row');
check(cx.catalogue.tables[1].label, '12/20 (24) kV', 'catalogue: voltage from the title line');
check(cx.catalogue.tables[1].baseType, 'X-VOLT RHZ1 (S)', 'catalogue: type from the title line');
check(cx.catalogue.tables[1].columns.map(c => c.key || '-').join(','),
    'cross_section,screen_cross_section,conductor_diameter,diameter_over_insulation,outer_diameter,-,r_dc20,reactance,capacitance,current_air,current_ground',
    'catalogue: header lines joined per column');
check(cx.catalogue.tables[1].columns[6].label, 'R max. 20°C (Ω/km)', 'catalogue: three-line header label');
check(cx.params.reactance, undefined, 'prose: no reactance from "Reactance (X) is calculated at 50 Hz ..."');
check(cx.params.r_dc20, undefined, 'prose: "Water Resistance: AD6" is not a conductor resistance');
check(cx.params.cross_section, undefined, 'prose: "section of 16mm2" is not the conductor size');
check(cx.params.max_conductor_temp[0].value, 90, 'two-column page: "Label: value" cell on the right');
check(cx.params.sc_temp[0].value, 250, 'two-column page: short-circuit temperature');
check(cx.params.conductor_material[0].value, 'Cu', 'material from the title line');
check(cx.params.insulation_material[0].value, 'XLPE', 'insulation from the title line');
const pick20 = S.pickCatalogueEntry(cx.catalogue, { busKv: 20, hintText: 'A1-2 cable 1x240 Al, 0.8 km' });
check(cx.catalogue.entries[pick20].label + ' ' + cx.catalogue.tables[cx.catalogue.entries[pick20].table].label, '1 x 240 12/20 (24) kV', 'preselect: 20 kV bus, size from the line name');
check(S.pickCatalogueEntry(cx.catalogue, { busKv: 10, hintText: '' }), 0, 'preselect: 10 kV bus, first size of the 6/10 kV table');
const c240 = S.applyCatalogueEntry(cx, pick20);
const cv = (k) => c240.params[k]?.[0]?.value;
check(cv('r_dc20'), 0.0754, 'row: R 20 °C');
check(cv('reactance'), 0.103, 'row: X');
check(cv('capacitance'), 309, 'row: C µF/km -> nF/km');
check(cv('current_ground'), 469, 'row: buried rating');
check(cv('current_air'), 641, 'row: rating in air');
check(cv('u0') + '/' + cv('u') + '/' + cv('um'), '12/20/24', 'row: voltage of its table, not the family list on page 1');
check(cv('n_cores'), 1, 'row: single core'); check(cv('cross_section'), 240, 'row: 240 mm²'); check(cv('screen_cross_section'), 16, 'row: screen H16');
check(cv('sc_current_conductor'), 143 * 240, 'short circuit: 143 A/mm² for 1 s × 240 mm²');
check(c240.params.sc_current_conductor[0].conditions.durationS, 1, 'short circuit: 1 s');
check(c240.params.reactance[0].conditions.frequencyHz, 50, 'note under the table: 50 Hz');
check(c240.params.reactance[0].conditions.formation, 'trefoil', 'note under the table: trefoil');
check(/0\.8 m deep, 1\.5 K·m\/W, 20 °C ground/.test(S.describeConditions(c240.params.current_ground[0].conditions)), true, 'footnote 2 on the buried rating');
check(c240.meta.type, 'X-VOLT RHZ1 (S) 1 x 240 12/20 (24) kV', 'cable name: type, size and voltage');
r = S.evaluateCable(c240, { busVoltagesKv: [20, 20], lengthKm: 0.8 });
check(r.blocking, false, 'catalogue cable on a 20 kV line: no errors');
check(r.values.r_ohm_per_km, 0.0754, 'catalogue: R');
check(r.values.x_ohm_per_km, 0.103, 'catalogue: X');
check(r.values.c_nf_per_km, 309, 'catalogue: C');
check(r.values.max_i_ka, 0.469, 'catalogue: rating in ground');
check(has(r, 'pass', /IEC 60228 for 240 mm² Cu/), true, 'catalogue: IEC 60228');
check(has(r, 'pass', /Capacitance agrees/), true, 'catalogue: capacitance vs. diameters');
check(has(r, 'pass', /withstand 34\.32 kA for 1 s is consistent/), true, 'catalogue: short-circuit withstand');
check(has(r, 'info', /Single-core cables in trefoil formation/), true, 'catalogue: formation of the reactance');
check(r.checks.some(c => /Current rating for the installation/.test(c.title) && /Valid for 3 single-core, buried, 0\.8 m deep/.test(c.detail)), true, 'catalogue: rating conditions from the footnote');
const c610 = S.applyCatalogueEntry(cx, 1);
r = S.evaluateCable(c610, { busVoltagesKv: [20, 20], lengthKm: 0.8 });
check(has(r, 'error', /rated U = 10 kV is below the bus voltage 20 kV/), true, 'catalogue: 6/10 kV cable on a 20 kV line');

// sizes across the columns of one row
const cols = S.extractCableParameters(S.rowsFromPlainText(
    'Nominal cross-section (mm²)\t95\t120\t150\nDC resistance at 20 °C (Ω/km)\t0,320\t0,253\t0,206\nCapacitance (µF/km)\t0,20\t0,22\t0,24\nRated voltage: 12/20 (24) kV'));
check(cols.catalogue && cols.catalogue.kind, 'columns', 'size columns: catalogue');
check(cols.catalogue.entries.length, 3, 'size columns: one entry per size');
const c120 = S.applyCatalogueEntry(cols, 1);
check(c120.params.r_dc20.length + ' ' + c120.params.r_dc20[0].value, '1 0.253', 'size columns: R of the 120 mm² column');
check(c120.params.capacitance[0].value, 220, 'size columns: C of the 120 mm² column');
check(c120.params.u[0].value, 20, 'size columns: values for all sizes kept');

if (failed) {
    console.error(`cable-datasheet: ${failed} failed, ${passed} passed`);
    process.exit(1);
}
console.log(`cable-datasheet: all ${passed} checks passed`);
