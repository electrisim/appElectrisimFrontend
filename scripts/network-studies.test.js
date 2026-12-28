/**
 * Network studies: the definitions, the menu entries, the settings memory, and the texts, CSV and
 * chart helpers of the results window.
 * Run: node scripts/network-studies.test.js
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '../src/main/webapp/js');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
/** A module's own functions without its imports (they need a browser). */
function load(file, names, given = {}) {
    const src = read(file).replace(/^import .*$/gm, '').replace(/^export default .*$/gm, '').replace(/^export (async function|function|const|class) /gm, '$1 ').replace(/\bextends Dialog\b/, 'extends (class {})');
    return new Function(...Object.keys(given), `${src}\nreturn { ${names.join(', ')} };`)(...Object.values(given));
}

// ---- definitions
const { STUDIES: ALL } = load('electrisim/networkStudies/definitions.js', ['STUDIES']);
// Studies that are an option of an existing window have no fields and no menu entry of their own.
const inWindow = Object.entries(ALL).filter(([, s]) => s.window);
const STUDIES = Object.fromEntries(Object.entries(ALL).filter(([, s]) => !s.window));
const TYPES = new Set(['number', 'text', 'select', 'radio', 'checkbox', 'section', 'bus', 'line', 'element', 'buses', 'lines', 'textarea']);
for (const [key, study] of Object.entries(STUDIES)) {
    assert.ok(study.title && study.menu && study.description && study.progress, `${key}: texts`);
    const ids = study.parameters.map((p) => p.id);
    assert.strictEqual(new Set(ids).size, ids.length, `${key}: a field id is used twice`);
    study.parameters.forEach((p) => {
        assert.ok(TYPES.has(p.type), `${key}.${p.id}: type ${p.type}`);
        Object.entries(p.when || {}).forEach(([field, wanted]) => {
            const other = study.parameters.find((q) => q.id === field);
            assert.ok(other && wanted.split(' ').every((w) => (other.options || []).some((o) => o.value === w)), `${key}.${p.id}: condition ${field}`);
        });
        if (p.type === 'radio') assert.strictEqual(p.options.filter((o) => o.default).length, 1, `${key}.${p.id}: one default`);
        if (p.type === 'number' && p.value !== '') {
            const v = Number(p.value);
            assert.ok(v >= Number(p.min) && (p.max === undefined || v <= Number(p.max)), `${key}.${p.id}: default outside its range`);
        }
    });
}

// ---- every study has an action, sits in the Simulate menu once, and has the same label there
const app = read('app.min.js');
const table = app.match(/var networkStudies = \{([\s\S]*?)\n\s*\};/)[1];
const labels = Object.fromEntries([...table.matchAll(/^\s*([a-z0-9_]+): "([^"]*)"/gm)].map((m) => [m[1], m[2]]));
assert.deepStrictEqual(labels, Object.fromEntries(Object.entries(STUDIES).map(([k, s]) => [k, s.menu])));
const submenus = app.match(/var networkStudyMenus = \{([\s\S]*?)\n\s*\};/)[1];
const inSubmenus = [...submenus.matchAll(/"([^"]*)"/g)].flatMap((m) => m[1].split(' '));
const direct = [...app.matchAll(/addMenuItems\(a, "([^"]*networkStudy_[^"]*)"/g)].flatMap((m) => m[1].split(' ')).filter((k) => k.startsWith('networkStudy_')).map((k) => k.slice(13));
assert.deepStrictEqual([...inSubmenus, ...direct].sort(), Object.keys(STUDIES).sort());
['networkAnalysis', 'distributionPlanning', 'powerQualityTools', 'networkTools', 'networkAutomation', 'substationDesign', 'lineCableDesign'].forEach((name) => assert.ok(app.includes(`addSubmenu("${name}"`), name));

// ---- N-2 and the unbalanced load flow are options of the Contingency and Load Flow windows
assert.deepStrictEqual(inWindow.map(([k, s]) => [k, s.window]).sort(), [['arc_flash_dguv', 'ArcFlashDialog'], ['arc_flash_open_air', 'ArcFlashDialog'], ['complete_short_circuit', 'ShortCircuitDialog'], ['contingency_cases', 'ContingencyDialog'], ['iec61363', 'ShortCircuitDialog'],
    ['multiple_faults', 'ShortCircuitDialog'], ['n2_contingency', 'ContingencyDialog'], ['probabilistic_dispatch', 'OptimalPowerFlowDialog'], ['probabilistic_load_flow', 'LoadFlowDialog'], ['pv_contingency', 'VoltageStabilityDialog'], ['unbalanced_load_flow', 'LoadFlowDialog']]);
const contingency = read('electrisim/contingencyAnalysis.js');
assert.ok(contingency.includes('runNetworkStudy("n2_contingency",') && contingency.indexOf('runNetworkStudy("n2_contingency",') < contingency.indexOf('typ:"ContingencyAnalysisPandaPower Parameters"'));
const contingencyWindow = read('electrisim/dialogs/ContingencyDialog.js');
assert.ok(/id:"outages"[^\]]*value:"1"[^}]*default:!0/.test(contingencyWindow), 'one outage stays the default');
// the N-1 study still gets its seven values in the same order
assert.ok(contingencyWindow.includes('const i=[e.element_type,e.voltage_limits,e.thermal_limits,e.min_vm_pu,e.max_vm_pu,e.max_loading_percent,e.frequency];'));
const loadFlow = read('electrisim/dialogs/LoadFlowDialog.js');
assert.ok(/id:"phases"[^\]]*value:"balanced"[^}]*default:!0/.test(loadFlow), 'balanced stays the default');
assert.ok(/function executePandapowerLoadFlow\(e,n,t\)\{if\("unbalanced"===e\?\.phases\|\|"probabilistic"===e\?\.phases\)/.test(read('electrisim/loadflowOpenDss.js')));

// ---- the other options in existing windows
const shortCircuit = read('electrisim/dialogs/ShortCircuitDialog.js');
assert.ok(['complete', 'multiple', 'iec61363'].every((k) => shortCircuit.includes(`addTick("${k}"`)) && /this\.pandapowerStandard="iec",this\.parameters=this\.pandapowerParameters/.test(shortCircuit), 'IEC 60909 stays the default');
assert.ok(read('electrisim/shortCircuit.js').includes('["complete","multiple","iec61363"].includes(e.standard)'));
assert.ok(read('electrisim/voltageStability.js').includes("runNetworkStudy('pv_contingency'"));

assert.ok(read('electrisim/contingencyAnalysis.js').includes('["groups","sweep"].includes(String(e?.outages))'));
const arcFlash = read('electrisim/dialogs/ArcFlashDialog.js');
assert.ok(/id: 'method'[\s\S]{0,200}value: 'ieee'[^}]*default: true/.test(arcFlash) && read('electrisim/arcFlash.js').includes("runNetworkStudy('arc_flash_dguv'") && read('electrisim/arcFlash.js').includes("runNetworkStudy('arc_flash_open_air'"));
const opfWindow = read('electrisim/dialogs/OptimalPowerFlowDialog.js');
const opfIds = [...opfWindow.match(/this\.parameters=\[([\s\S]*?)\],console\.log/)[1].matchAll(/\{id:"(\w+)"/g)].map((m) => m[1]);
assert.deepStrictEqual(opfIds.slice(0, 13), ['opf_type', 'frequency', 'ac_algorithm', 'dc_algorithm', 'calculate_voltage_angles', 'init', 'delta', 'trafo_model', 'trafo_loading', 'ac_line_model', 'numba', 'suppress_warnings', 'cost_function']);
assert.deepStrictEqual(opfIds.slice(13), ['samples', 'load_sigma_percent', 'load_correlation', 'renewables', 'mean_wind', 'renewable_correlation', 'max_loading_percent']);
assert.ok(/samples:v\[13\],load_sigma_percent:v\[14\],load_correlation:v\[15\],renewables:v\[16\],mean_wind:v\[17\],renewable_correlation:v\[18\],max_loading_percent:v\[19\]/.test(read('electrisim/optimalPowerFlow.js')));

// ---- variants: what a recording holds, and the order in which elements come back
const { compareSnapshots, insertionOrder, describeChanges } = load('electrisim/variantModel.js', ['compareSnapshots', 'insertionOrder', 'describeChanges']);
const piece = (id, more = {}) => ({ id, edge: false, style: 'shapeELXXX=Bus', attributes: { name: id }, text: null, geometry: null, parent: '1', source: null, target: null, visible: true, result: false, ...more });
const first = { a: piece('a'), b: piece('b'), r: piece('r', { result: true, parent: 'a', text: 'old' }), gone: piece('gone') };
const second = {
    a: piece('a', { attributes: { name: 'a', vn_kv: '110' } }), b: piece('b', { style: 'shapeELXXX=Bus;strokeColor=black' }), r: piece('r', { result: true, parent: 'a', text: 'new' }), lone: piece('lone', { result: true, parent: 'b' }),
    l: piece('l', { edge: true, source: 'c', target: 'b' }), c: piece('c'), box: piece('box', { result: true, parent: 'c' })
};
const delta = compareSnapshots(first, second);
assert.deepStrictEqual(delta.added.map((r) => r.id).sort(), ['box', 'c', 'l']);
assert.deepStrictEqual(delta.removed.map((r) => r.id), ['gone']);
assert.deepStrictEqual(delta.edited, [{ id: 'a', attributes: { vn_kv: [null, '110'] } }]);
assert.deepStrictEqual(insertionOrder([second.box, second.l, second.c], ['b', '1']).map((r) => r.id).indexOf('c'), 0);
assert.strictEqual(describeChanges(delta), '2 added, 1 removed, 1 changed');

// ---- the report escapes everything and has no script
const { reportHtml } = load('electrisim/studyReport.js', ['reportHtml'], { formatNumber: (v) => String(v), studyChart: null, attachBackdropCloseHandler: null });
const page = reportHtml([{ kind: 'study', title: '<script>x</script>', comment: 'a & b', result: { verdict: { tone: 'good', text: '<b>ok</b>' }, tiles: [], charts: [], tables: [{ title: 'T', columns: [{ key: 'x', label: '<i>' }], rows: [{ x: '"q"' }, { x: null }] }], notes: ['n<'] } }], { title: 'R', date: 'today' }, () => '');
assert.ok(!/<script|<b>ok|<i>/.test(page) && page.includes('&lt;script&gt;') && page.includes('a &amp; b') && page.includes('&quot;q&quot;'));

// ---- PSS/E and MATPOWER files go to their own endpoint, with the file name
assert.strictEqual((app.match(/"\/import-pandapower" : "\/import-grid-file"/g) || []).length, 3);
assert.strictEqual((app.match(/format: "pandapower", fileName: /g) || []).length, 3);

// ---- validation messages
assert.ok(STUDIES.connection_request.validate({ bus_id: '', s_mva: '1' }).includes('connection bus'));
assert.ok(STUDIES.connection_request.validate({ bus_id: 'x', s_mva: '0' }).includes('rated power'));
assert.strictEqual(STUDIES.connection_request.validate({ bus_id: 'x', s_mva: '2' }), '');
assert.ok(STUDIES.transfer_capacity.validate({ source_ids: 'a', sink_ids: '' }));
assert.strictEqual(STUDIES.state_estimation.validate({ source: 'simulate', measurements: '' }), '');

// ---- the rows of the unit table come from the diagram
const cell = (attrs) => ({ value: { getAttribute: (k) => attrs[k] ?? null } });
const units = STUDIES.unit_commitment.parameters.find((p) => p.id === 'units').value({
    graph: null,
    listDiagramElements: (_g, shapes) => (shapes[0] === 'Generator' ? [{ label: 'G1', cell: cell({ p_mw: '80', max_p_mw: '120', min_p_mw: '20', opf_marginal_cost_eur_per_mwh: '42' }) }, { label: 'G2', cell: cell({ p_mw: '40' }) }] : [{ label: 'Grid', cell: cell({}) }])
}).split('\n');
assert.deepStrictEqual(units.slice(1), ['G1; 20; 120; 42; 0; 0; 1; 1;', 'G2; 0; 40; 50; 0; 0; 1; 1;', 'Grid; 0; 10000; 90; 0; 0; 1; 1;']);

// ---- numbers, ticks and colours
const { niceTicks, formatNumber, assignColours, SERIES_COLOURS } = load('electrisim/networkStudies/charts.js', ['niceTicks', 'formatNumber', 'assignColours', 'SERIES_COLOURS']);
assert.strictEqual(formatNumber(null), '—');
assert.strictEqual(formatNumber(1234.567, 1), '1,234.6');
assert.strictEqual(formatNumber(-0.00001, 2), '0');
for (const [low, high] of [[0, 1], [-3.2, 7.9], [0.95, 1.02], [5, 5], [0, 0], [-1e-6, 2e-6], [0, 48000]]) {
    const t = niceTicks(low, high);
    assert.ok(t[0] <= low + 1e-12 && t[t.length - 1] >= high - 1e-12 && t.length >= 3 && t.length < 15, `${low}..${high}: ${t}`);
}
const many = assignColours([{ name: 'Total', bold: true }, ...Array.from({ length: 10 }, (_, i) => ({ name: `s${i}` }))]);
assert.strictEqual(many.hidden, 2);
assert.strictEqual(new Set(many.shown.map((s) => s.colour)).size, SERIES_COLOURS.length + 1);

// ---- table cells, sorting, CSV
const { cellText, resultCsv, sortRows } = load('electrisim/dialogs/NetworkStudyResultsDialog.js', ['cellText', 'resultCsv', 'sortRows'], { formatNumber });
assert.strictEqual(cellText(null, { digits: 2 }), '—');
assert.strictEqual(cellText('', { digits: null }), '');
assert.strictEqual(cellText(12.3456, { digits: 2 }), '12.35');
const rows = [{ v: 3 }, { v: null }, { v: 10 }, { v: 1 }];
assert.deepStrictEqual(sortRows(rows, 'v', false).map((r) => r.v), [1, 3, 10, null]);
assert.deepStrictEqual(sortRows(rows, 'v', true).map((r) => r.v), [10, 3, 1, null]);
assert.deepStrictEqual(sortRows([{ n: 'Bus 10' }, { n: 'Bus 2' }], 'n', false).map((r) => r.n), ['Bus 2', 'Bus 10']);
const csv = resultCsv({ title: 'T', verdict: { text: 'All good, yes' }, tiles: [{ label: 'a', value: '1' }], tables: [{ title: 'Tab', columns: [{ key: 'x', label: 'X' }, { key: 'y', label: 'Y' }], rows: [{ x: '=cmd', y: -2.5 }] }], notes: ['n'] }).split('\r\n');
assert.ok(csv.includes('"All good, yes"') && csv.includes("'=cmd,-2.5") && csv.includes('X,Y'));

// ---- each study keeps its own settings although all share one window class
const memory = read('electrisim/utils/studySettingsMemory.js');
assert.ok(/dialog\?\.studySettingsKey \|\| STUDY_KEYS/.test(memory));
assert.ok(read('electrisim/dialogs/NetworkStudyDialog.js').includes('this.studySettingsKey = `networkStudy_${key}`'));

// ---- heat map: colours from light to dark, and the line of a level
const { heatColour, contour } = load('electrisim/networkStudies/charts.js', ['heatColour', 'contour']);
assert.ok(heatColour(0)[0] > heatColour(0.5)[0] && heatColour(0.5)[0] > heatColour(1)[0]);
const crossing = contour([0, 1, 2], [0, 1], [[0, 1, 2], [0, 1, 2]], 0.5);
assert.deepStrictEqual(crossing, [[0.5, 0, 0.5, 1]]);

// ---- arc flash labels: one per bus with an energy, names stay plain text
const { arcFlashLabelsHtml } = load('electrisim/arcFlashLabels.js', ['arcFlashLabelsHtml']);
const sheet = arcFlashLabelsHtml([{ name: '<img src=x>', incident_energy_cal_cm2: 7.2, ppe_category: '2', arc_flash_boundary_mm: 1200, vn_kv: 0.4, ikss_ka: 20 }, { name: 'B', incident_energy_cal_cm2: 60, ppe_category: 'Dangerous' }, { name: 'C', incident_energy_cal_cm2: null }], { working_distance_mm: '455' }, new Date('2026-12-23T00:00:00Z'));
assert.strictEqual((sheet.match(/class="label"/g) || []).length, 2);
assert.ok(!sheet.includes('<img') && sheet.includes('DANGER') && sheet.includes('at least 8 cal/cm²') && sheet.includes('455 mm') && sheet.includes('not calculated'));

// ---- element data to Excel and back
(async () => {
    const writer = load('electrisim/utils/xlsxWriter.js', ['XlsxWorkbook', 'XLSX_MIME']);
    const { readXlsx } = load('electrisim/utils/xlsxReader.js', ['readXlsx']);
    const { elementTables, workbookChanges, elementWorkbook } = load('electrisim/elementSpreadsheet.js', ['elementTables', 'workbookChanges', 'elementWorkbook'], { readXlsx, ...writer, attachBackdropCloseHandler: null });
    const element = (id, type, attrs) => ({ id, style: `x=1;shapeELXXX=${type};`, value: { attributes: Object.entries(attrs).map(([nodeName, nodeValue]) => ({ nodeName, nodeValue })) } });
    const cells = [element('a1', 'Load', { name: 'Load 2', p_mw: '1.50', q_mvar: '0', in_service: 'true', Load_flow_parameters: '' }), element('a2', 'Load', { name: 'Load 10 & <b>', p_mw: '3', note: '007' }), element('b1', 'Bus', { name: 'B', vn_kv: '20' }), element('r', 'Result', { name: 'x' })];
    const tables = elementTables(cells);
    assert.deepStrictEqual(Object.keys(tables).sort(), ['Bus', 'Load']);
    assert.ok(tables.Load.columns[0] === 'name' && !tables.Load.columns.includes('Load_flow_parameters'));
    const sheets = await readXlsx((await elementWorkbook(tables)).slice().buffer);
    assert.deepStrictEqual(workbookChanges(sheets, tables), { changes: [], unknown: 0 });
    const loads = sheets.find((x) => x.name === 'Load').rows;
    const column = (n) => loads[0].indexOf(n);
    assert.strictEqual(loads[1][column('name')], 'Load 2');
    assert.ok(loads[2][column('note')] === '007' && loads[2][column('name')] === 'Load 10 & <b>' && loads[2][column('p_mw')] === 3);
    loads[1][column('p_mw')] = 2.5;
    loads[1][column('in_service')] = false;
    loads.push(['zz', 'New']);
    const found = workbookChanges(sheets, tables);
    assert.deepStrictEqual(found.changes.map((c) => [c.id, c.attribute, c.from, c.to]), [['a1', 'p_mw', '1.50', '2.5'], ['a1', 'in_service', 'true', 'false']]);
    assert.strictEqual(found.unknown, 1);
    console.log('network-studies.test.js: OK');
})().catch((e) => { console.error(e); process.exit(1); });
