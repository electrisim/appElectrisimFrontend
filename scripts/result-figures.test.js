/**
 * Figures of the studies on the diagram (js/electrisim/results/resultFigures.js): what is shown of each study text, in
 * which units, and that nothing is shown before the first study.
 * Run: node scripts/result-figures.test.js
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

global.window = global;
const RESULTS = path.join(__dirname, '../src/main/webapp/js/electrisim/results');
vm.runInThisContext(fs.readFileSync(path.join(RESULTS, 'resultFigures.js'), 'utf8'), { filename: 'resultFigures.js' });
const F = global.resultFigures;

const plain = (html) => html.replace(/<\/(?:tr|div)>/g, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();
const shown = (text, opts) => plain(F.labelHtml(text, opts)).split('\n');
const down = (back) => (back ? '\u2191' : '\u2193');

// ----- every kind of study text, as loadFlow.js, loadflowOpenDss.js, shortCircuit.js, motorStarting.js, … write it
const CASES = {
    'busbar, load flow': ['Bus 1\nU[pu]: 1.023\nU[kV]: 112.530\nU[deg]: -3.214\nP[MW]: 0.000\nQ\u22480 (unity PF)\nPF: 0', ['112.5 kV', '1.023 p.u.', '\u22123.2\u00b0']],
    'busbar below 1 kV': ['Bus 1\nU[pu]: 1.021\nU[kV]: 0.408\nU[deg]: 0.000', ['0.408 kV', '1.021 p.u.', '0.0\u00b0']],
    'line, plain text': ['L1\nP_from[MW]: 16.240\nQ_from[MVar]: 7.520\ni_from[kA]: 0.094\nLoading[%]: 14.5\nP_to[MW]: -16.1\nQ_to[MVar]: -9.0', ['16.2 MW', '7.52 Mvar', '14.5 %']],
    'line, with the direction': ['L1\nP flow: Bus A \u2192 Bus B  (16.234 MW)\n@Bus A: Q=7.500 MVar out of bus (inductive draw)\n  i=0.085 kA\nLoading: 14.5 %\n@Bus B: Q=-7.1 MVar into bus (capacitive supply)', ['16.2 MW', '7.50 Mvar', '14.5 %']],
    'line without load': ['L1\nP flow: \u2248 0 MW\n@A: Q\u22480\n  i=0.000 kA\nLoading: 0.0 %\n@B: Q\u22480', ['0 MW', '0 Mvar', '0.0 %']],
    'transformer': ['T1\n(trafo_1)\nP flow: A \u2192 B  (0.223 MW)\nP_HV[MW]: 0.223\n@HV: Q=0.101 MVar out of bus (inductive draw)\nP_LV[MW]: -0.221\n@LV: Q=-0.1 MVar into bus\ni_HV[kA]: 0.006\nloading[%]: 35.400', ['223 kW', '101 kvar', '35.4 %']],
    'transformer, tap moved': ['T1\nP_HV[MW]: 12.000\nP_LV[MW]: -11.9\nloading[%]: 65.1\n            tap_pos: 6 \u2192 13 [1\u202621]\n            U_lv[pu]: 1.000 [0.990\u20261.010]', ['12.0 MW', '65.1 %', 'tap 6\u219213']],
    'transformer, tap kept': ['T1\nP_HV[MW]: 12.000\nloading[%]: 65.1\n            tap_pos (after control): 11 [1\u202621] (DiscreteTapControl)', ['12.0 MW', '65.1 %', 'tap 11']],
    'transformer, tap at its end': ['T1\nP_HV[MW]: 12.000\n            tap_pos: 11 \u2192 21 [1\u202621]\n            U_lv[pu]: 1.032 [0.990\u20261.010] NOT held (tap at limit)', ['12.0 MW', 'tap 11\u219221', 'U band not held']],
    'three windings': ['T3\n            HV: P=31.500 MW, Q=6.200 MVar out of bus (inductive draw)\n            MV: P=-31.200 MW, Q=-3.000 MVar into bus\n            LV: P=-0.200 MW, Q=10.000 MVar\n            i_HV[kA]: 0.1\n            loading[%]: 20.1', ['HV 31.5 MW', 'MV \u221231.2 MW', 'LV \u22120.20 MW', ' 20.1 %'.trim()]],
    'three windings, OpenDSS': ['T3\ni_HV[kA]: 0.100\ni_MV[kA]: 1.250\ni_LV[kA]: 0.020\nLoading[%]: 20.1', ['20.1 %', 'HV 100 A', 'MV 1.25 kA', 'LV 20 A']],
    'load of a few kW': ['Load\nP[MW]: 0.006\nQ[MVar]: 0.002', ['6 kW', '2 kvar']],
    'load in kW, OpenDSS': ['Load\nP[kW]: 12.500\nQ[kVar]: 3.100', ['12.5 kW', '3.10 kvar']],
    'external grid': ['Grid\nP[MW]: 31.500\nQ=6.200 MVar (grid supplies Q; network side is inductive)\nPF: 0.981\nQ/P: 0.197', ['31.5 MW', '6.20 Mvar']],
    'generator at its limit': ['G1\nP[MW]: 163.000\nQ[MVar]: 6.654\nU[degree]: 9.28\nUm[pu]: 1.025\n            Q at max limit (6.654 MVar)\n            U setpoint 1.030 pu not held', ['163.0 MW', '6.65 Mvar', 'Q at max. limit']],
    'capacitor': ['C1\nP[MW]: 0.000\nQ[MVar]: -10.691\nUm[pu]: 1.034', ['\u221210.7 Mvar']],
    'shunt with steps': ['R1\nP[MW]: 0.000\nQ[MVar]: 5.000\nUm[pu]: 1.000\n            step: 2 \u2192 3 [0\u20265]', ['5.00 Mvar', 'step 2\u21923']],
    'PV without reactive power': ['PV\nP[MW]: 0.600\nQ[MVar]: 0.000', ['600 kW', '0 kvar']],
    'open switch': ['CB\nclosed: false\nP_from[MW]: 0.000', ['open']],
    'worst case of a contingency analysis': ['L1\nP_from[MW]: 74.300\nQ_from[MVar]: 27.200\nLoading[%]: 85.0\n(worst-case N-1)', ['74.3 MW', '27.2 Mvar', '85.0 %', 'worst N-1']],
    'short circuit': ['Bus 1\nikss[kA]: 7.777\nip[kA]: 20.120\nith[kA]: 7.900\nrk[ohm]: 0.1\nxk[ohm]: 1.2', ['I\u2033k 7.78 kA', 'ip 20.1 kA', 'Ith 7.90 kA']],
    'short circuit, transformer': ['T1\nikss_hv[kA]: 0.777\nikss_lv[kA]: 7.100', ['HV 777 A', 'LV 7.10 kA']],
    'busbar without a fault': ['Bus 1\nFault not applied', ['Fault not applied']],
    'ANSI fault': ['Bus 1\nI\u00bd sym[kA]: 12.345\nI\u00bd peak[kA]: 30.100\nI int[kA]: 11.000\nI30[kA]: 10.000\nX/R: 12.1', ['I\u00bd 12.3 kA', 'peak 30.1 kA', 'int. 11.0 kA']],
    'motor start': ['Bus 1\n                Vbef[pu]: 1.000\n                Vdur[pu]: 0.861\n                Vaft[pu]: 0.990\n                Dip[%]: 13.90\n                FAIL', ['start 0.861 p.u.', 'dip 13.9 %', 'FAIL']],
    'motor': ['M1\n                Method: dol\n                Istart[kA]: 0.512\n                tstart[s]: 3.200', ['Method: dol', 'Istart 0.512 kA', 'tstart 3.200 s']],
    'arc flash': ['Bus 1\nIE 12.34\nPPE Cat 3', ['12.3 cal/cm\u00b2', 'PPE cat. 3']],
    'SVC': ['SVC\nFiring angle[degree]: 144.400\nx[Ohm]: 12.000\nq[MVar]: -5.500\nvm[pu]: 1.010\nva[degree]: 3.000', ['\u22125.50 Mvar']],
    'phases of a load': ['Load\nP_A[MW]: 1.200\nQ_A[MVar]: 0.300\nP_B[MW]: 1.100', ['P A 1.200 MW', 'Q A 0.300 Mvar', 'P B 1.100 MW']]
};
for (const [name, [text, expected]] of Object.entries(CASES)) assert.deepStrictEqual(shown(text).map((l) => l.trim()), expected, name);

// ----- no digits that the study did not give, and no "-0.0"
assert.deepStrictEqual(shown('L\nP[MW]: 0.05\nQ[MVar]: 0.012'), ['50 kW', '12 kvar']);
assert.deepStrictEqual(shown('L\nP[MW]: -0.0004\nQ[MVar]: 2.000'), ['2.00 Mvar'], 'losses of a capacitor below the last digit');
assert.deepStrictEqual(shown('B\nU[kV]: 20.000\nU[pu]: 1.000\nU[deg]: -0.010')[2], '0.0\u00b0');

// ----- direction: the arrow replaces the sign, for P and Q alike
assert.deepStrictEqual(shown('L\nP_from[MW]: -8.900\nQ_from[MVar]: -3.100\nLoading[%]: 7.9', { arrow: down }), ['\u2191 8.90 MW', '3.10 Mvar', '7.9 %']);
assert.deepStrictEqual(shown('L\nP_from[MW]: -8.900\nQ_from[MVar]: 3.100', { arrow: down }), ['\u2191 8.90 MW', '\u22123.10 Mvar']);
assert.deepStrictEqual(shown('Load\nP[MW]: 8.900\nQ[MVar]: 3.100', { arrow: down }), ['8.90 MW', '3.10 Mvar'], 'an element with one end has no direction');
let asked;
F.labelHtml('L\nP flow: Bus A \u2192 Bus B  (8.9 MW)', { arrow: (back, sender) => { asked = [back, sender]; return ''; } });
assert.deepStrictEqual(asked, [false, 'Bus A'], 'the sending end that the study names is passed on');

// ----- what is out of limits stands out, with the limits of the colours on the diagram
const tone = (text) => (/<font color="(#\w+)">/.exec(F.labelHtml(text)) || [])[1] || '';
const RED = tone('L\nP_from[MW]: 1.0\nLoading[%]: 129.0');
const ORANGE = tone('L\nP_from[MW]: 1.0\nLoading[%]: 85.0');
assert(RED && ORANGE && RED !== ORANGE);
assert.strictEqual(tone('L\nP_from[MW]: 1.0\nLoading[%]: 80.0'), '');
for (const [pu, colour] of [['0.899', RED], ['0.900', ORANGE], ['0.949', ORANGE], ['0.950', ''], ['1.050', ''], ['1.051', ORANGE], ['1.100', ORANGE], ['1.101', RED]]) {
    assert.strictEqual(tone('B\nU[pu]: ' + pu + '\nU[kV]: 20.0'), colour, pu + ' p.u.');
}

// ----- names: escaped, and in two lines when long
assert(!/<img/.test(F.labelHtml('<img src=x onerror=alert(1)>\nP[MW]: 1.0', { withName: true })), 'a name is text, not markup');
assert(!/<img/.test(F.labelHtml('x\n<img src=x onerror=alert(1)>', { open: true })), 'so is what a study wrote');
assert.deepStrictEqual(shown('Cable to compressor (NA2XS2Y 1x185, 350 m)\nP_from[MW]: 1.000', { withName: true }), ['Cable to compressor', 'NA2XS2Y 1x185, 350 m', '1.00 MW']);
assert.deepStrictEqual(shown('Line 4-5\nP_from[MW]: 1.000', { withName: true }), ['Line 4-5', '1.00 MW']);

// ----- the complete text, opened or as tooltip
const open = shown('T1\nP_HV[MW]: 0.223\n            tap_pos: 6 \u2192 13 [1\u202621]\nloading[%]: 35.4', { open: true });
assert.deepStrictEqual(open, ['T1', 'P HV  0.223 MW', 'tap_pos: 6 \u2192 13 [1\u202621]', 'loading  35.4 %']);

// ----- the size counts every row and the widest one
const size = (text, opts) => F.labelSize(F.labelHtml(text, opts), opts && opts.open);
assert.strictEqual(size('B\nU[kV]: 112.5\nU[pu]: 1.023\nU[deg]: -3.2').h, 33);
assert(size('B\nU[kV]: 112.5\nU[pu]: 1.023\nU[deg]: -3.2').w < 50);
assert.strictEqual(size('Cable to compressor (NA2XS2Y 1x185, 350 m)\nP_from[MW]: 1.0', { withName: true }).h, 33);

// ----- cells: empty before the first study, whatever version made them
const box = (style, value) => F.studyText(style, value);
assert.strictEqual(box('shapeELXXX=Result', F.EMPTY_TEXT), '');
assert.strictEqual(box('shapeELXXX=Result', ''), '');
assert.strictEqual(box('shapeELXXX=Result;elxxxFull=' + F.encode(F.EMPTY_TEXT), F.EMPTY_TEXT), '', 'older versions stored the text of empty boxes');
const stored = 'shapeELXXX=Result;elxxxFull=' + F.encode('B \u2013 1\nU[pu]: 1.000');
assert.strictEqual(box(stored, 'B\n1.000 pu\n<span class="elxxx-result-toggle">[+]</span>'), 'B \u2013 1\nU[pu]: 1.000', 'the summary of an older version stands for the stored text');
assert.strictEqual(box(stored, F.labelHtml('B\nU[pu]: 1.000')), 'B \u2013 1\nU[pu]: 1.000');
assert.strictEqual(box(stored, 'B\nU[pu]: 0.900'), 'B\nU[pu]: 0.900', 'the text of a new study comes first');

// ----- the look keeps what ties a cell to its element, and nothing of the dashed boxes
const old = 'shapeELXXX=ResultExternalGrid;shape=rounded;rounded=1;fillColor=#F8F9FA;strokeColor=#6C757D;dashed=1;fontSize=7;connectedTo=12;placeholderId=34;elxxxFull=QQ==;elxxxAutoPos=1';
const look = F.look(old, 'right');
for (const part of ['shapeELXXX=ResultExternalGrid;', 'connectedTo=12', 'placeholderId=34', 'elxxxFull=QQ==', 'align=left', F.MARK + '=1']) assert(look.includes(part), part);
assert(!/dashed|fillColor|strokeColor|AutoPos/.test(look));
assert(/fillColor=#ffffff/.test(F.look(old + ';elxxxOpen=1', 'right')), 'opened, it is a card');
assert.strictEqual(F.look(look, 'right'), look, 'applied twice, it stays');

// ----- in the view: hidden when empty, the look of today for old cells
{
    class Graph {
        constructor() { this.labelsVisible = true; this.stylesheet = { getCellStyle: (s) => ({ from: s }), getDefaultVertexStyle: () => ({}) }; }
        postProcessCellStyle(s) { return s; }
        isCellVisible(c) { return c.visible !== false; }
        getCellStyle(c) { return { from: c.style }; }
        getLabel(c) { return 'plain ' + c.value; }
    }
    assert(F.install(Graph) && !F.install(Graph), 'installed once');
    const g = new Graph();
    const cell = (style, value) => ({ vertex: true, style, value });
    assert(!g.isCellVisible(cell(old.replace(/elxxxFull=[^;]*;/, ''), F.EMPTY_TEXT)), 'an empty result cell is not shown');
    const filled = cell(old.replace(/elxxxFull=[^;]*/, 'elxxxFull=' + F.encode('G\nP[MW]: 1.000')), 'G\nP 1.0\n[+]');
    assert(g.isCellVisible(filled));
    assert(!g.isCellVisible({ ...filled, visible: false }), 'hidden stays hidden');
    assert(/elxxxFigures=1/.test(g.getCellStyle(filled).from) && !/dashed/.test(g.getCellStyle(filled).from));
    assert.strictEqual(plain(g.getLabel(filled)), '1.00 MW');
    const load = cell('shapeELXXX=Load', 'Load 1');
    assert(g.isCellVisible(load) && g.getCellStyle(load).from === load.style && g.getLabel(load) === 'plain Load 1', 'other cells are left alone');
}
console.log('result figures: ok');
