/**
 * What the colours of results mean (js/electrisim/utils/studyColours.js): the limits, that every place which colours a
 * result has the same ones, the classes of short-circuit currents, the strokes of earlier versions, and the marks at the
 * place of a short circuit (faultLocationMarkers.js).
 * Run: node scripts/study-colours.test.js
 */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const { pathToFileURL } = require('url');

const SRC = path.join(__dirname, '../src/main/webapp/js/electrisim');
const read = (file) => fs.readFileSync(path.join(SRC, file), 'utf8');

async function load(...files) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'el-study-colours-'));
    try {
        fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}');
        files.forEach((f) => fs.copyFileSync(path.join(SRC, 'utils', f), path.join(dir, f)));
        return Object.assign({}, ...await Promise.all(files.map((f) => import(pathToFileURL(path.join(dir, f)).href))));
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
}

(async () => {
    const M = await load('studyColours.js', 'voltageLevels.js', 'faultLocationMarkers.js');
    const { STATES, faultClass, faultClasses, faultColour, isAnalysisStroke, loadingState, loadingStroke, strokeShade, strokeState, voltageState, voltageStroke } = M;

    // ----- the limits; a value counts as it is shown
    assert.deepStrictEqual([0.8994, 0.8996, 0.9, 0.9494, 0.9496, 0.95, 1, 1.05, 1.0504, 1.0506, 1.1, 1.1004, 1.1006].map(voltageState),
        ['bad', 'warn', 'warn', 'warn', 'good', 'good', 'good', 'good', 'good', 'warn', 'warn', 'warn', 'bad']);
    assert.deepStrictEqual([0, 80, 80.04, 80.06, 100, 100.04, 100.06, 250].map(loadingState), ['good', 'good', 'good', 'warn', 'warn', 'warn', 'bad', 'bad']);
    assert.deepStrictEqual([null, undefined, '', 'N/A', NaN].flatMap((v) => [voltageState(v), loadingState(v)]), Array(10).fill(''), 'no value, no state');
    assert.deepStrictEqual([voltageStroke('1.02'), voltageStroke(0.93), voltageStroke(0.5), voltageStroke(NaN)], ['green', 'orange', 'red', null]);
    assert.deepStrictEqual([loadingStroke(20), loadingStroke('90'), loadingStroke(101), loadingStroke(0), loadingStroke(0.04), loadingStroke(null)], ['green', 'orange', 'red', null, null, null], 'where nothing flows there is nothing to say');

    // ----- every other scale has the same limits
    global.window = global;
    ['resultFigures.js', 'flowDirectionVisualization.js', 'networkHealthDashboard.js', 'engineeringReport.js', 'scenarioCompare.js'].forEach((f) => vm.runInThisContext(read(`results/${f}`), { filename: f }));
    const range = (from, to, step) => Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step);
    const figure = (text) => {
        const [, colour] = /<font color="(#\w+)"><b>[^<]*(?:p\.u\.|%)/.exec(global.resultFigures.labelHtml(text, {})) || [];
        return colour ? Object.keys(STATES).find((key) => STATES[key].text === colour) : 'good';
    };
    const metrics = (data) => global.computeNetworkHealthMetrics(data);
    const [report, compare] = [global._engineeringReportInternals, global._scenarioCompareInternals];
    const words = { good: 'OK', warn: 'WARN', bad: 'CRITICAL' };
    const bands = { good: 'good', warn: 'warn', bad: 'danger' };
    const only = (buckets) => ['good', 'warn', 'danger'].find((key) => buckets[key] === 1).replace('danger', 'bad');
    for (const pu of range(0.86, 1.14, 0.0007)) {
        const state = voltageState(pu);
        assert.strictEqual(figure(`B1\nU[pu]: ${pu.toFixed(3)}\nU[kV]: 20.1`), state, `figure of ${pu}`);
        const m = metrics({ busbars: [{ id: 'b', vm_pu: pu }] });
        assert.strictEqual(only(m.busBuckets), state, `dashboard, ${pu}`);
        assert.strictEqual(m.issues.length, state === 'good' ? 0 : 1, `issues, ${pu}`);
        assert.strictEqual(report.buildBusRows({ busbars: [{ vm_pu: pu }] }, () => '')[0][4], words[state], `report, ${pu}`);
        assert.strictEqual(compare.classifyVoltage(pu), bands[state], `comparison, ${pu}`);
    }
    for (const percent of range(60, 120, 0.13)) {
        const state = loadingState(percent);
        assert.strictEqual(figure(`L1\nP_from[MW]: 1.0\nLoading[%]: ${percent.toFixed(1)}`), state, `figure of ${percent} %`);
        assert.strictEqual(global.loadingFlowColor(percent), STATES[state].color, `line and arrow, ${percent} %`);
        assert.strictEqual(only(metrics({ lines: [{ id: 'l', loading_percent: percent }] }).equipmentBuckets), state, `dashboard, ${percent} %`);
        assert.strictEqual(report.buildLoadingRows({ lines: [{ loading_percent: percent }] }, () => '')[0][4], words[state], `report, ${percent} %`);
        assert.strictEqual(compare.classifyLoading(percent), bands[state], `comparison, ${percent} %`);
    }
    // Voltages in the histogram: no bar holds both sides of a limit.
    const { histMin, histMax, histogram } = metrics({ busbars: [{ id: 'b', vm_pu: 1 }] });
    for (const limit of M.LIMITS.voltage) {
        const at = (limit - histMin) / (histMax - histMin) * histogram.length;
        assert(Math.abs(at - Math.round(at)) < 1e-6, `a bar ends at ${limit}`);
    }
    // The load flows colour by them, none has limits of its own.
    ['loadFlow.js', 'loadflowOpenDss.js', 'utils/applyLoadFlowResults.js'].forEach((f) => {
        const text = read(f);
        assert(/import ?\{ ?loadingStroke, ?voltageStroke ?\} ?from ?["'][./]+(?:utils\/)?studyColours\.js/.test(text), `${f} takes the limits from studyColours.js`);
        assert(!/>=? ?1\.0?[15] ?[?&|]|> ?80 ?\?/.test(text), `${f} has no limits of its own`);
    });
    delete global.window;

    // ----- strokes: what a study wrote, now or in an earlier version
    assert.deepStrictEqual(['green', 'orange', 'red', '#008000', '#FFA500', '#ff0000', '#1f9059', '#e8960c', '#B8101C'].map(strokeState), ['good', 'warn', 'bad', 'good', 'warn', 'bad', 'good', 'warn', 'bad']);
    // The earlier scale ran from green over amber (60 %) and orange (85 %) to red at 100 %.
    assert.deepStrictEqual(['#2e7d32', '#94932c', '#f9a825', '#f17800', '#ef6c00', '#db4d18', '#c62828'].map(strokeState), ['good', 'good', 'good', 'good', 'warn', 'warn', 'bad']);
    assert.deepStrictEqual(['', 'none', '#000000', '#123456', '#316ed1', '#822d97', '#c77f22'].map(isAnalysisStroke), Array(7).fill(false), 'colours of voltage levels and of others are none of a study');
    assert.deepStrictEqual([strokeShade('green'), strokeShade('red', true), strokeShade('#2e7d32'), strokeShade('#123456')], [STATES.good.color, STATES.bad.dark, STATES.good.color, '']);

    // ----- short-circuit currents: classes of rated breaking currents, one hue, the higher the darker
    assert.deepStrictEqual([0.4, 2.5, 2.6, 6.3, 16, 16.1, 40, 40.1, 120, 0, null, 'x'].map(faultClass), [0, 0, 1, 1, 2, 3, 3, 4, 4, -1, -1, -1]);
    assert.strictEqual(faultColour(null), null);
    const light = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
    const steps = (dark) => faultClasses(dark).map(({ colour }) => light(colour));
    steps(false).slice(1).forEach((v, i) => assert(v < steps(false)[i], 'darker on white'));
    steps(true).slice(1).forEach((v, i) => assert(v > steps(true)[i], 'lighter on the dark canvas'));
    faultClasses().forEach(({ colour }, i) => {
        assert(isAnalysisStroke(colour) && !strokeState(colour), 'a stroke of a study, but no state');
        assert.strictEqual(strokeShade(colour, true), faultClasses(true)[i].colour);
    });
    assert.deepStrictEqual(faultClasses().map(({ label }) => label), ['up to 2.5 kA', '2.5 to 6.3 kA', '6.3 to 16 kA', '16 to 40 kA', 'above 40 kA']);

    // ----- the place of a short circuit
    const cells = {};
    const model = {
        cells, updateLevel: 1, getChildCount: () => 0, getGeometry: (cell) => cell.geometry, setGeometry: () => {},
        remove: (cell) => { delete cells[cell.id]; }
    };
    const states = new Map();
    const graph = {
        getModel: () => model,
        view: { scale: 2, translate: { x: 10, y: 0 }, getState: (cell) => states.get(cell) },
        insertVertex: (parent, _, value, x, y, width, height, style) => put({ parent, style, geometry: { x, y, width, height } })
    };
    global.mxPoint = class { constructor(x, y) { Object.assign(this, { x, y }); } };
    const put = (cell) => {
        const made = { id: `c${Object.keys(cells).length}`, vertex: true, ...cell };
        cells[made.id] = made;
        const { x, y, width, height } = made.geometry;
        if (!made.parent) states.set(made, { x: 2 * (x + 10), y: 2 * y, width: 2 * width, height: 2 * height });
        return made;
    };
    const bus = (x, y, width = 200, height = 4) => put({ style: 'shapeELXXX=Bus', geometry: { x, y, width, height } });
    const markers = () => Object.values(cells).filter(M.isFaultMarkerCell);
    const [a, b, c] = [bus(0, 0), bus(0, 100), bus(0, 200, 4, 100)];
    assert.strictEqual(M.placeFaultLocationMarkers(graph, [a, b, c], '3ph'), 0, 'every busbar: none is marked, all show their current');
    assert.strictEqual(M.placeFaultLocationMarkers(graph, [a], '3ph'), 1);
    const flashes = (cell) => (decodeURIComponent(cell.style).match(/<path/g) || []).length;
    assert.deepStrictEqual([markers()[0].parent, flashes(markers()[0]), markers()[0].geometry.x, markers()[0].geometry.offset.x], [a, 3, 1, 4], 'three flashes behind the right end');
    put({ style: 'shapeELXXX=Load', geometry: { x: 205, y: 90, width: 30, height: 30 } });
    assert.strictEqual(M.placeFaultLocationMarkers(graph, [b, b], '1ph'), 1, 'once, and the mark before is gone');
    assert.deepStrictEqual([markers().length, flashes(markers()[0]), markers()[0].geometry.x], [1, 1, 0], 'something stands at the right end: at the left one');
    M.placeFaultLocationMarkers(graph, [c], '2ph');
    assert.deepStrictEqual([flashes(markers()[0]), markers()[0].geometry.x, markers()[0].geometry.y], [2, 0.5, 0], 'above an upright busbar');
    assert.strictEqual(M.clearFaultLocationMarkers(graph), 1);
    assert.strictEqual(markers().length, 0);
    console.log('study colours: ok');
})().catch((e) => {
    console.error(e);
    process.exit(1);
});
