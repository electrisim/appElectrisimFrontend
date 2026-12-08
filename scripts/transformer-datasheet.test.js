/**
 * Unit checks for the transformer datasheet import: utils/transformerDatasheetParser.js (reading values
 * from datasheet text) and utils/transformerDatasheetChecker.js (conversions for pandapower and checks).
 * Run: node scripts/transformer-datasheet.test.js
 *
 * The datasheets below are synthetic: a two-winding product sheet, a sheet with ONAN/ONAF ratings,
 * a three-winding sheet with values per winding pair and a rating table (one row per kVA rating).
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

// ------------------------------------------------------------------ load the ES modules in Node
const dir = path.join(__dirname, '..', 'src', 'main', 'webapp', 'js', 'electrisim', 'utils');
const read = (file) => fs.readFileSync(path.join(dir, file), 'utf8');
const strip = (src) => src.replace(/^import [\s\S]*?;\s*$/gm, '').replace(/^export \{[^}]*\};?\s*$/gm, '').replace(/^export /gm, '');
const exportsOf = (src) => [...src.matchAll(/^export (?:async )?(?:function|const|let|class) (\w+)/gm)].map(m => m[1])
    .concat(...[...src.matchAll(/^export \{([^}]*)\}/gm)].map(m => m[1].split(',').map(x => x.trim()).filter(Boolean)));
const importsOf = (src, from) => {
    const out = [];
    for (const m of src.matchAll(/^import\s*\{([^}]*)\}\s*from\s*'([^']+)'/gm)) if (m[2].includes(from)) out.push(...m[1].split(',').map(s => s.trim()).filter(Boolean));
    return out;
};
const ctx = vm.createContext({ console });
function load(file, deps = {}) {
    const src = read(file);
    const pre = Object.entries(deps).map(([from, global]) => `const {${importsOf(src, from).join(',')}} = ${global};`).join('\n');
    return vm.runInContext(`(function(){${pre}\n${strip(src)}\n;return {${exportsOf(src).join(',')}};})()`, ctx);
}
ctx.__cable = load('cableDatasheetParser.js');
ctx.__cableChecker = load('cableDatasheetChecker.js', { cableDatasheetParser: '__cable' });
ctx.__trafo = load('transformerDatasheetParser.js', { cableDatasheetParser: '__cable' });
const P = ctx.__trafo;
const C = load('transformerDatasheetChecker.js', { transformerDatasheetParser: '__trafo', cableDatasheetChecker: '__cableChecker' });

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
const has = (res, status, re) => res.checks.some(c => c.status === status && re.test(c.title));

// Two-column sheet: labels at x = 58, values at x = 300, 19 pt per row.
function sheet(rows, page = 1, top = 700) {
    const items = [];
    let y = top;
    rows.forEach(([label, value]) => {
        items.push({ str: label, x: 58, y, width: label.length * 4.2, height: 8.3 });
        if (value) items.push({ str: value, x: 300, y, width: value.length * 4.2, height: 8.3 });
        y -= 19;
    });
    return { page, items };
}
const val = (res, k) => res.params[k]?.[0]?.value;

// ------------------------------------------------------------------ quantities, vector groups, taps
const q = (t, k, dc = false) => P.parseTrafoQuantity(t, k, { decimalComma: dc });
check(q('1000 kVA', 'power').value, 1, 'kVA to MVA');
check(q('7600 W', 'loss').value, 7.6, 'W to kW');
check(q('0,4 kV', 'voltage', true).value, 0.4, 'decimal comma kV');
check(q('400 V', 'voltage').value, 0.4, 'V to kV');
check(q('6', 'percent').assumed, '%', 'percent assumed when no unit is printed');

const vg = (t) => P.parseVectorGroup(t);
check(vg('Dyn11').letters, 'Dyn', 'Dyn11 letters'); check(vg('Dyn11').shift2, 330, 'Dyn11 shift');
check(vg('Dyn5').shift2, 150, 'Dyn5 shift');
check(vg('YNd1').letters, 'YNd', 'YNd1 letters'); check(vg('YNd1').shift2, 30, 'YNd1 shift');
check(vg('Yzn11').letters, 'Yzn', 'Yzn11 letters');
check(vg('YNyn0d5').letters, 'YNynd', 'three-winding letters'); check(vg('YNyn0d5').shift2, 0, 'MV shift'); check(vg('YNyn0d5').shift3, 150, 'LV shift');
check(vg('xyz'), null, 'not a vector group');

const tap = (t, dc = false) => P.parseTapRange(t, dc);
check(tap('±2 x 2.5 %').tapMin, -2, '±2 x 2.5 % min'); check(tap('±2 x 2.5 %').tapMax, 2, '±2 x 2.5 % max'); check(tap('±2 x 2.5 %').stepPercent, 2.5, '±2 x 2.5 % step');
check(tap('+2/-4 x 2.5 %').tapMin, -4, '+2/-4 min'); check(tap('+2/-4 x 2.5 %').tapMax, 2, '+2/-4 max');
check(tap('-2+2x2.5%').tapMin, -2, '-2+2x2.5% min (APL20 notation)');
check(tap('+2x2.5%/-2x2.5%').tapMax, 2, '+2x2.5%/-2x2.5% max');
check(tap('17 steps ±10 %').tapMax, 8, '17 positions ±10 %'); check(tap('17 steps ±10 %').stepPercent, 1.25, '17 positions step');
check(tap('± 8 × 1,25 %', true).stepPercent, 1.25, 'decimal comma step');
check(tap('none').ok, false, 'no tapping range');

const vl = P.parseVoltageList('110 ± 8 x 1.25 % / 21 / 10.5 kV');
check(vl.values.join('/'), '110/21/10.5', 'voltages with a tap expression'); check(/8 x 1.25/.test(vl.tapText), true, 'tap expression kept apart');
check(P.parseVoltageList('20 / 0,42 kV', true).values[1], 0.42, 'decimal comma voltage list');
check(P.parseVoltageList('20,000 V / 400 V', true).values[0], 20, '"20,000 V" is 20 kV even in a decimal-comma document');
check(q('1,250 kVA', 'power', true).value, 1.25, '"1,250 kVA" is 1250 kVA even in a decimal-comma document');
check(q('0,630 MVA', 'power', true).value, 0.63, '"0,630 MVA" stays a decimal comma');

// Brochure sentences are not parameter rows ("integration" is not a voltage ratio).
const prose = P.extractTransformerParameters(P.buildRows([sheet([
    ['Our transformers up to 36 kV, ensuring reliable performance for local grids and renewable energy integration.', '& 2019/1783: Tier 2.'],
    ['Voltage', '20,000 V / 400 V'],
])]), { mode: '2w' });
check(prose.params.un_hv?.length, 1, 'only the real voltage row is read');
check(val(prose, 'un_hv'), 20, 'HV from "20,000 V"');

// ------------------------------------------------------------------ two-winding product sheet
const sheet2 = P.extractTransformerParameters(P.buildRows([sheet([
    ['Oil-immersed distribution transformer 1000 kVA 20/0.4 kV', ''],
    ['Rated power', '1000 kVA'], ['Rated voltage HV', '20 kV'], ['Rated voltage LV', '0.4 kV'], ['Frequency', '50 Hz'],
    ['Vector group', 'Dyn11'], ['Short-circuit impedance', '6 %'], ['Load losses at 75 °C', '7600 W'], ['No-load losses', '693 W'],
    ['No-load current', '0.3 %'], ['Tapping range', '±2 x 2.5 %'], ['Cooling', 'ONAN'],
])]), { mode: '2w' });
check(sheet2.meta.medium, 'oil', 'oil-immersed detected');
check(val(sheet2, 'sn'), 1, 'rated power'); check(val(sheet2, 'un_hv'), 20, 'HV'); check(val(sheet2, 'un_lv'), 0.4, 'LV');
check(val(sheet2, 'uk'), 6, 'uk'); check(val(sheet2, 'pk'), 7.6, 'Pk in kW'); check(val(sheet2, 'p0'), 0.693, 'P0 in kW');
check(sheet2.params.pk[0].conditions.temperatureC, 75, 'Pk reference temperature');
check(val(sheet2, 'i0'), 0.3, 'I0'); check(val(sheet2, 'vector_group'), 'Dyn11', 'vector group'); check(val(sheet2, 'cooling'), 'ONAN', 'cooling');

const project2 = { mode: '2w', frequencyHz: 50, busVoltagesKv: { hv: 20, lv: 0.4 }, existing: {}, zeroSequence: 'keep' };
const r2 = C.evaluateTransformer(sheet2, project2, {});
check(r2.blocking, false, 'two-winding sheet: no errors');
check(r2.values.sn_mva, 1, 'sn_mva'); check(r2.values.vk_percent, 6, 'vk_percent');
check(r2.values.vkr_percent, 0.76, 'vkr_percent = Pk / Sn (7.6 kW / 1000 kVA)', 1e-9);
check(r2.values.pfe_kw, 0.693, 'pfe_kw'); check(r2.values.i0_percent, 0.3, 'i0_percent');
check(r2.values.vector_group, 'Dyn', 'vector_group without the clock number (pandapower)'); check(r2.values.shift_degree, 330, 'shift_degree');
check(r2.values.tap_min, -2, 'tap_min'); check(r2.values.tap_max, 2, 'tap_max'); check(r2.values.tap_step_percent, 2.5, 'tap_step_percent');
check(r2.values.vk0_percent, undefined, 'zero sequence kept when not printed');
check(has(r2, 'missing', /zero-sequence/i), true, 'missing zero sequence reported');
check(has(r2, 'pass', /Ecodesign/), true, 'Ecodesign Tier 2 met at 1000 kVA');

const r2eq = C.evaluateTransformer(sheet2, { ...project2, zeroSequence: 'equal' }, {});
check(r2eq.values.vk0_percent, 6, 'zero sequence estimated = positive sequence');
check(has(r2eq, 'warn', /estimated/i), true, 'estimated zero sequence flagged for review');

const rRev = C.evaluateTransformer(sheet2, { ...project2, busVoltagesKv: { hv: 0.4, lv: 20 } }, {});
check(rRev.blocking, true, 'reversed connection blocks');
check(has(rRev, 'error', /wrong way round/), true, 'reversed connection explained');
const rFar = C.evaluateTransformer(sheet2, { ...project2, busVoltagesKv: { hv: 33, lv: 0.4 } }, {});
check(has(rFar, 'error', /HV rating/), true, '20 kV winding on a 33 kV bus is an error');
const rTap = C.evaluateTransformer(sheet2, { ...project2, busVoltagesKv: { hv: 21, lv: 0.4 } }, {});
check(rTap.blocking, false, '20 kV winding on a 21 kV bus is not an error');
// Off-nominal windings are judged by the ratio: the LV no-load voltage with the network voltage on the HV side.
const withVoltages = (hv, lv) => { const x = JSON.parse(JSON.stringify(sheet2)); x.params.un_hv = [{ ...x.params.un_hv[0], value: hv }]; x.params.un_lv = [{ ...x.params.un_lv[0], value: lv }]; return x; };
const r22 = C.evaluateTransformer(withVoltages(22, 0.4), project2, {});
const ratio22 = r22.checks.find(c => /^Ratio 22\/0.4 kV/.test(c.title));
check(ratio22?.status, 'warn', '22/0.4 kV on a 20/0.4 kV network: warning');
check(/0\.364 kV \(−9\.1 %\)/.test(ratio22?.detail || ''), true, 'LV no-load voltage 0.364 kV, −9.1 %');
check(/taps reach 0\.346–0\.383 kV/.test(ratio22?.detail || ''), true, 'voltage reach of the ±2 x 2.5 % taps');
check(r22.blocking, false, 'an off-nominal ratio does not block');
check(r22.checks.filter(c => /HV rating/.test(c.title)).length, 0, 'no separate HV line when the ratio line is shown');
check(C.evaluateTransformer(withVoltages(21, 0.42), project2, {}).checks.find(c => /^Ratio/.test(c.title))?.status, 'pass', '21/0.42 kV fits a 20/0.4 kV network');
check(C.evaluateTransformer(withVoltages(20, 0.42), project2, {}).checks.find(c => /^Ratio/.test(c.title))?.status, 'info', '20/0.42 kV: the usual +5 % secondary');
check(C.evaluateTransformer(sheet2, project2, {}).checks.some(c => /^Ratio/.test(c.title)), false, 'no ratio line when both windings match');
const r60 = C.evaluateTransformer(sheet2, { ...project2, frequencyHz: 60 }, {});
check(r60.checks.some(c => /frequency/i.test(c.title) && c.status !== 'pass'), true, '50 Hz transformer in a 60 Hz study reported');

// Values typed by the user in the dialog override the datasheet (vkr ≥ vk is an error).
const typed = JSON.parse(JSON.stringify(sheet2));
typed.params.pk = [{ ...typed.params.pk[0], value: 80 }];
check(C.evaluateTransformer(typed, project2, {}).blocking, true, 'Pk so high that vkr ≥ vk blocks');

// ------------------------------------------------------------------ ONAN/ONAF ratings and uk on another base
const sheetStages = P.extractTransformerParameters(P.buildRows([sheet([
    ['Power transformer 110/21 kV', ''], ['Rated power ONAN/ONAF', '40/50 MVA'], ['Rated voltage', '110/21 kV'], ['Vector group', 'YNd11'],
    ['Short-circuit impedance at 40 MVA', '12 %'], ['Load losses at 40 MVA, 75 °C', '180 kW'], ['No-load losses', '25 kW'],
    ['No-load current', '0.08 %'], ['On-load tap changer', '±10 x 1.5 %'],
])]), { mode: '2w' });
check(sheetStages.params.sn.length, 2, 'two cooling stages, no rating from the title voltages');
check(sheetStages.params.sn.every(c => c.ok), true, 'both stages usable');
check(sheetStages.params.uk[0].conditions.refPowerMva, 40, 'uk reference power read from the label');
const rS = C.evaluateTransformer(sheetStages, { ...project2, busVoltagesKv: { hv: 110, lv: 20 } }, {});
check(rS.values.sn_mva, 50, 'highest cooling stage is the rated power');
check(rS.values.vk_percent, 15, 'uk 12 % on 40 MVA → 15 % on 50 MVA', 1e-9);
check(rS.values.vkr_percent, 0.5625, 'Pk 180 kW at 40 MVA → vkr 0.5625 % on 50 MVA', 1e-9);
check(rS.values.vector_group, 'YNd', 'YNd'); check(rS.values.shift_degree, 330, 'YNd11 shift');
check(rS.values.tap_min, -10, 'OLTC tap_min');
check(has(rS, 'warn', /Several ratings/), true, 'several ratings reported');
const rS40 = C.evaluateTransformer(sheetStages, { ...project2, busVoltagesKv: { hv: 110, lv: 20 } }, { sn: sheetStages.params.sn.findIndex(c => c.value === 40) });
check(rS40.values.sn_mva, 40, 'ONAN rating picked by the user'); check(rS40.values.vk_percent, 12, 'uk unchanged on its own base');

// ------------------------------------------------------------------ three-winding sheet (values per winding pair)
const sheet3 = P.extractTransformerParameters(P.buildRows([sheet([
    ['Three-winding power transformer 40 MVA 110/21/10.5 kV', ''],
    ['Rated power HV / MV / LV', '40 / 40 / 13.3 MVA'], ['Rated voltage HV / MV / LV', '110 / 21 / 10.5 kV'], ['Frequency', '50 Hz'],
    ['Vector group', 'YNyn0d5'],
    ['Short-circuit impedance HV-MV (40 MVA)', '12 %'], ['Short-circuit impedance MV-LV (13.3 MVA)', '7 %'], ['Short-circuit impedance HV-LV (13.3 MVA)', '18 %'],
    ['Load losses HV-MV', '160 kW'], ['Load losses MV-LV', '45 kW'], ['Load losses HV-LV', '60 kW'],
    ['No-load losses', '30 kW'], ['No-load current', '0.1 %'], ['On-load tap changer', 'OLTC'], ['Tapping range', '±9 x 1.67 %'], ['Cooling', 'ONAN/ONAF'],
])]), { mode: '3w' });
check(val(sheet3, 'sn_hv'), 40, 'sn HV'); check(val(sheet3, 'sn_mv'), 40, 'sn MV'); check(val(sheet3, 'sn_lv'), 13.3, 'sn LV');
check(val(sheet3, 'un_hv'), 110, 'un HV'); check(val(sheet3, 'un_mv'), 21, 'un MV'); check(val(sheet3, 'un_lv'), 10.5, 'un LV');
check(val(sheet3, 'uk_hv_mv'), 12, 'uk HV-MV'); check(val(sheet3, 'uk_mv_lv'), 7, 'uk MV-LV'); check(val(sheet3, 'uk_hv_lv'), 18, 'uk HV-LV');
check(sheet3.params.uk_mv_lv[0].conditions.refPowerMva, 13.3, 'MV-LV reference power');
check(val(sheet3, 'pk_hv_mv'), 160, 'Pk HV-MV'); check(val(sheet3, 'pk_hv_lv'), 60, 'Pk HV-LV');
check(val(sheet3, 'tap_changer'), 'on-load', 'OLTC recognised');

const project3 = { mode: '3w', frequencyHz: 50, busVoltagesKv: { hv: 110, mv: 20, lv: 10 }, existing: {}, zeroSequence: 'keep', refBasis3w: 'pair' };
const r3 = C.evaluateTransformer(sheet3, project3, {});
check(r3.blocking, false, 'three-winding sheet: no errors');
check(r3.values.vk_hv_percent, 12, 'vk_hv_percent = HV-MV'); check(r3.values.vk_mv_percent, 7, 'vk_mv_percent = MV-LV'); check(r3.values.vk_lv_percent, 18, 'vk_lv_percent = HV-LV');
check(r3.values.vkr_hv_percent, 0.4, 'vkr HV-MV = 160 kW / 40 MVA', 1e-9);
check(r3.values.vkr_mv_percent, 45 / 133, 'vkr MV-LV = 45 kW / 13.3 MVA', 1e-3);
check(r3.values.vkr_lv_percent, 60 / 133, 'vkr HV-LV = 60 kW / 13.3 MVA', 1e-3);
check(r3.values.vector_group, 'YNynd', 'three-winding vector group'); check(r3.values.shift_mv_degree, 0, 'shift MV'); check(r3.values.shift_lv_degree, 150, 'shift LV');
check(r3.values.tap_min, -9, '3W tap_min'); check(r3.values.tap_step_percent, 1.67, '3W tap step');
check(has(r3, 'info', /Star equivalent/), true, 'negative star branch reported as information');

// The same impedances all printed on the 40 MVA HV rating, reference not printed: "Referred to the HV rating".
const hvBase = JSON.parse(JSON.stringify(sheet3));
hvBase.params.uk_mv_lv = [{ ...hvBase.params.uk_mv_lv[0], value: 7 * 40 / 13.3, conditions: {} }];
hvBase.params.uk_hv_lv = [{ ...hvBase.params.uk_hv_lv[0], value: 18 * 40 / 13.3, conditions: {} }];
hvBase.params.uk_hv_mv = [{ ...hvBase.params.uk_hv_mv[0], conditions: {} }];
const r3hv = C.evaluateTransformer(hvBase, { ...project3, refBasis3w: 'hv' }, {});
check(r3hv.values.vk_mv_percent, 7, 'MV-LV converted from the HV base to 13.3 MVA', 1e-6);
check(r3hv.values.vk_lv_percent, 18, 'HV-LV converted from the HV base to 13.3 MVA', 1e-6);
const r3pair = C.evaluateTransformer(hvBase, project3, {});
check(r3pair.values.vk_mv_percent, 7 * 40 / 13.3, 'pair basis keeps the printed value', 1e-3);
check(r3pair.checks.some(c => /reference power/i.test(c.title) && c.status !== 'pass'), true, 'assumed pair reference power reported');

// Pair table: "Winding pair | uk (%) | Load losses (kW) | Reference power (MVA)", all pairs on the 160 MVA HV rating.
const pairItems = [];
let py = 700;
const pput = (cells) => { cells.forEach(([t, x]) => pairItems.push({ str: t, x, y: py, width: t.length * 4, height: 8 })); py -= 18; };
pput([['Rated power HV / MV / LV', 50], ['160 / 160 / 50 MVA', 330]]);
pput([['Rated voltage HV / MV / LV', 50], ['220 ± 12 x 1.25 % / 115 / 21 kV', 330]]);
pput([['Vector group', 50], ['YNyn0d11', 330]]);
pput([['Tap changer', 50], ['On-load, HV neutral end', 330]]);
pput([['Winding pair', 50], ['Impedance uk (%)', 200], ['Load losses (kW)', 320], ['Reference power (MVA)', 440]]);
[['HV-MV', '12.0', '400', '160'], ['MV-LV', '25.6', '1228.8', '160'], ['HV-LV', '64.0', '1536', '160']].forEach(r => pput(r.map((t, i) => [t, [50, 200, 320, 440][i]])));
const pairs = P.extractTransformerParameters(P.buildRows([{ page: 1, items: pairItems }]), { mode: '3w' });
check(pairs.params.uk_mv_lv?.[0]?.conditions?.refPowerMva, 160, 'reference power column read for the pair');
check(pairs.params.tap_range?.length, 1, 'tapping range once, from the voltage row');
check(pairs.params.tap_range?.[0]?.tap?.tapMax, 12, 'tapping range in the voltage row');
check(val(pairs, 'tap_changer'), 'on-load', 'tap changer row gives only its kind');
const rPairs = C.evaluateTransformer(pairs, { ...project3, busVoltagesKv: { hv: 220, mv: 110, lv: 20 } }, {});
check(rPairs.values.vk_mv_percent, 8, 'MV-LV 25.6 % on 160 MVA → 8 % on 50 MVA', 1e-6);
check(rPairs.values.vk_lv_percent, 20, 'HV-LV 64 % on 160 MVA → 20 % on 50 MVA', 1e-6);
check(rPairs.values.vkr_mv_percent, 0.24, 'MV-LV Pk 1228.8 kW at 160 MVA → 120 kW at 50 MVA → vkr 0.24 %', 1e-3);
check(has(rPairs, 'pass', /Reference power of the impedances printed/), true, 'printed reference powers reported');

const r3rev = C.evaluateTransformer(sheet3, { ...project3, busVoltagesKv: { hv: 10, mv: 20, lv: 110 } }, {});
check(r3rev.blocking, true, 'three-winding transformer connected the wrong way blocks');

// ------------------------------------------------------------------ rating table (one row per kVA rating)
const tableItems = [];
let ty = 700;
const put = (cells) => { cells.forEach(([t, x]) => tableItems.push({ str: t, x, y: ty, width: t.length * 4, height: 8 })); ty -= 16; };
put([['Distribution transformers 20/0.4 kV, Dyn5, 50 Hz', 50]]);
put([['Rated power', 50], ['No-load losses', 140], ['Load losses', 230], ['Impedance voltage', 320], ['No-load current', 410]]);
put([['kVA', 50], ['W', 140], ['W', 230], ['%', 320], ['%', 410]]);
[['250', '270', '2350', '4', '1.2'], ['400', '387', '3250', '4', '1.0'], ['630', '540', '4600', '4', '0.9'], ['1000', '693', '7600', '6', '0.8']]
    .forEach(r => put(r.map((t, i) => [t, 50 + i * 90])));
const tab = P.extractTransformerParameters(P.buildRows([{ page: 2, items: tableItems }]), { mode: '2w' });
check(tab.catalogue?.entries?.length, 4, 'four ratings in the table');
const pick = P.pickRatingEntry(tab.catalogue, { snMva: 0.63, busHvKv: 20 });
check(tab.catalogue.entries[pick].snMva, 0.63, 'rating of the dialog picked');
const t630 = P.applyRatingEntry(tab, pick);
check(val(t630, 'sn'), 0.63, 'table sn'); check(val(t630, 'p0'), 0.54, 'table P0 in kW'); check(val(t630, 'pk'), 4.6, 'table Pk in kW');
check(val(t630, 'uk'), 4, 'table uk'); check(val(t630, 'i0'), 0.9, 'table I0');
check(val(t630, 'un_hv'), 20, 'HV from the table heading'); check(val(t630, 'un_lv'), 0.4, 'LV from the table heading');
const rT = C.evaluateTransformer(t630, project2, {});
check(rT.values.vkr_percent, 4.6 / 6.3, 'table vkr', 1e-3);
check(rT.values.shift_degree, 150, 'Dyn5 from the heading');
check(P.applyRatingEntry(tab, 3).params.uk[0].value, 6, 'another rating picked');

// ------------------------------------------------------------------ AI answer
const aiText = 'Here is the result:\n```json\n' + JSON.stringify({
    transformer: { name: 'Cast resin 630', manufacturer: 'Example', windings: 2, selected_rating_note: '' },
    parameters: [
        { key: 'sn', value: '630', unit: 'kVA', page: 1, source_text: 'Rated power 630 kVA', condition: '' },
        { key: 'un_hv', value: '20', unit: 'kV', page: 1, source_text: '20 kV', condition: '' },
        { key: 'un_lv', value: '400', unit: 'V', page: 1, source_text: '400 V', condition: '' },
        { key: 'uk', value: '6', unit: '%', page: 1, source_text: 'uk 6 %', condition: '' },
        { key: 'pk', value: '6500', unit: 'W', page: 1, source_text: 'Load losses 6500 W at 120 °C', condition: '120 °C' },
        { key: 'p0', value: '1100', unit: 'W', page: 1, source_text: 'No-load losses 1100 W', condition: '' },
        { key: 'vector_group', value: 'Dyn11', unit: '', page: 1, source_text: 'Dyn11', condition: '' },
        { key: 'not_a_key', value: '1', unit: '', page: 1, source_text: '', condition: '' },
    ],
    notes: ['dry-type'],
}) + '\n```';
const ai = P.parametersFromAiJson(P.parseAiAnswerText(aiText), { mode: '2w' });
check(val(ai, 'sn'), 0.63, 'AI rated power converted'); check(val(ai, 'un_lv'), 0.4, 'AI LV converted from V');
check(ai.params.not_a_key, undefined, 'unknown AI keys ignored');
check(ai.params.pk[0].conditions.temperatureC, 120, 'AI condition read');
const rAi = C.evaluateTransformer(ai, { ...project2, medium: 'dry' }, {});
check(has(rAi, 'pass', /120 °C/), true, '120 °C accepted for a dry-type transformer');
check(has(rAi, 'info', /Ecodesign/), true, 'P0 above the dry-type Tier 2 limit reported as information');
check(rAi.values.vkr_percent, 6.5 / 6.3, 'AI vkr', 1e-3);
const ai3 = P.parametersFromAiJson({ transformer: { name: '', manufacturer: '', windings: 3, selected_rating_note: '' },
    parameters: [{ key: 'uk_hv_mv', value: '12', unit: '%', page: 2, source_text: 'HV-MV 12 %', condition: 'on 40 MVA' }], notes: [] }, { mode: '3w' });
check(ai3.params.uk_hv_mv[0].conditions.refPowerMva, 40, 'AI reference power read from the condition');

// ------------------------------------------------------------------ Ecodesign interpolation and the report
check(C.ecodesignTier2(1000, 'oil').pkW, 7600, 'Tier 2 Pk at 1000 kVA');
check(C.ecodesignTier2(1000, 'oil').p0W, 693, 'Tier 2 P0 at 1000 kVA');
check(C.ecodesignTier2(1125, 'oil').pkW, 8550, 'Tier 2 Pk interpolated between 1000 and 1250 kVA');
check(C.ecodesignTier2(630, 'dry').p0W, 990, 'Tier 2 P0 dry-type 630 kVA');
check(C.ecodesignTier2(40000, 'oil'), null, 'no Tier 2 table above 3150 kVA');
const report = C.formatTrafoReport({ fileName: 'sheet.pdf', extracted: sheet2, project: project2, result: r2 });
check(/vkr_percent = 0\.76/.test(report), true, 'report lists the converted values');
check(/sheet\.pdf/.test(report), true, 'report names the datasheet');

if (failed) {
    console.error(`transformer-datasheet: ${failed} of ${failed + passed} checks failed`);
    process.exit(1);
}
console.log(`transformer-datasheet: all ${passed} checks passed`);
