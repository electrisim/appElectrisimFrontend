/**
 * Offshore Wind Farm Design: request and input checks, import of site files (GeoJSON, KML, KMZ, shapefile, CSV) and the
 * single line diagram of a design (js/electrisim/owfDesign). The sample network is a small design of the backend study.
 * Run: node scripts/owf-design.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const js = (p) => fs.readFileSync(path.join(__dirname, '../src/main/webapp/js/electrisim', p), 'utf8');
let failed = 0;
function ok(name, value, detail = '') {
    if (!value) {
        failed++;
        console.error('FAIL ' + name + (detail === '' ? '' : ': ' + detail));
    }
}
const near = (name, a, b, tol) => ok(name, Math.abs(a - b) <= tol, `expected ${b}, got ${a}`);
const strip = (src) => src.replace(/^import [^;]*;\r?\n/gm, '').replace(/^export /gm, '');
const names = (src) => [...src.matchAll(/^export (?:async )?(?:const|function|class) (\w+)/gm)].map((m) => m[1]);
const load = (file, scope = {}) => {
    const src = js(file);
    return new Function(...Object.keys(scope), `${strip(src)}\nreturn { ${names(src).join(', ')} };`)(...Object.values(scope));
};
const utils = load('map/mapUtils.js');
const drill = load('owfDesign/drillings.js', utils);
const model = load('owfDesign/designModel.js', { ...utils, ...drill });
// Node before 21.2 has no 'deflate-raw', which every current browser has
const DecompressionStream = class { constructor() { return require('stream').Duplex.toWeb(zlib.createInflateRaw()); } };
const geo = load('owfDesign/geoImport.js', { ...utils, DecompressionStream });
const dialog = js('staticGeneratorDialog.js');
const curve = (name) => JSON.parse(new RegExp(`${name}=(\\[[^\\]]*\\])`).exec(dialog)[1].replace(/([{,])(\w+):/g, '$1"$2":'));
const scaleQCapabilityPointsForPlantRating = (rows, f) => rows.map((r) => ({ p_mw: r.p_mw * f, q_min_mvar: r.q_min_mvar * f, q_max_mvar: r.q_max_mvar * f }));
const capability = load('owfDesign/turbineCapability.js', { ...load('utils/qCapabilityVoltageDependent.js'), scaleQCapabilityPointsForPlantRating,
    qCapabilityCurve15MwOffshoreWt1UnChartPoints: curve('qCapabilityCurve15MwOffshoreWt1UnChartPoints'), qCapabilityCurve15MwOffshoreWtgPoints: curve('qCapabilityCurve15MwOffshoreWtgPoints') });
const guide = load('owfDesign/siteGuide.js', { ...utils, ...model, el: () => null });
const places = load('map/placeSearch.js', { el: () => null });
const farm = load('map/farmLayout.js', { TURBINE: 'offshore_wind_turbine', SUBSTATION: 'offshore_substation' });
const { layoutDesign } = load('owfDesign/designLayout.js', { layoutFarm: farm.layoutFarm });

const xlsx = load('utils/xlsxWriter.js');
const profile = load('owfDesign/loadProfile.js', { timeChart: (x) => x });
const further = load('owfDesign/furtherStudies.js');
const report = load('owfDesign/designReport.js', { XlsxWorkbook: xlsx.XlsxWorkbook, ...profile, ...further });

// ---- the steps of the window: every field stands in one group, and every group in a step
{
    const { PHASES, SECTIONS, STEPS, sectionFields } = model;
    const shown = SECTIONS.flatMap((x) => sectionFields(x).map(([s, f]) => `${s.id}.${f.key}`));
    const all = STEPS.flatMap((s) => s.fields.map((f) => `${s.id}.${f.key}`));
    ok('steps: every field in exactly one group', shown.length === new Set(shown).size && [...shown].sort().join() === [...all].sort().join(), all.filter((x) => !shown.includes(x)).join());
    ok('steps: the groups follow the order of the steps', SECTIONS.map((x) => PHASES.findIndex((p) => p.id === x.phase)).every((k, i, a) => k >= 0 && (!i || a[i - 1] <= k)));
    ok('steps: in the order of the work', PHASES.map((p) => p.id).join() === 'site,grid,routes,system,basis,studies,results,report');
    ok('steps: HVDC and interlinks have groups of their own', ['export', 'interlinks', 'reactive'].every((id) => SECTIONS.find((x) => x.id === id)?.phase === 'system') && /HVDC/.test(SECTIONS.find((x) => x.id === 'export').title)
        && sectionFields(SECTIONS.find((x) => x.id === 'export'))[0][1].key === 'technology' && model.sectionOf('options', 'interlink').id === 'interlinks' && model.sectionOf('grid', 'kv').id === 'grid');
}

// ---- input data and request
const site = model.exampleSite();
const settings = model.defaultSettings();
ok('example has 40 turbines', model.siteSummary(site).turbines.length === 40, model.siteSummary(site).turbines.length);
ok('a grid code is needed', model.checkInputs(site, settings).errors.some((e) => e.includes('P-Q')));
settings.code.pq = [[0.2, -0.33, 0.33], [1, -0.33, 0.33]];
settings.code.uq = [[0.9, 0, 0.33], [1.1, -0.33, 0]];
ok('example is complete', !model.checkInputs(site, settings).errors.length, model.checkInputs(site, settings).errors.join(' '));
const req = model.buildRequest(site, settings, 'Test code');
{
    const empty = model.checkInputs({ nodes: [] }, model.defaultSettings());
    ok('every error says in which step it is put right', empty.at.length === empty.errors.length && empty.at[0] === 'site' && empty.at.includes('grid') && empty.at.every((x, i, a) => !i || model.PHASES.findIndex((p) => p.id === a[i - 1]) <= model.PHASES.findIndex((p) => p.id === x)), empty.at.join());
    const ask = (change) => { const s = JSON.parse(JSON.stringify(settings)); change(s); return s; };
    const send = (change) => model.buildRequest(site, ask(change), 'x').options;
    ok('turbine Q: decided by cost needs no word', !('turbine_q' in req.options) && req.options.max_turbine_q_pct === 100);
    ok('turbine Q: sent when chosen', send((s) => { s.options.turbine_q = 'compensate'; }).turbine_q === 'compensate' && send((s) => { s.options.turbine_q = 'none'; }).max_turbine_q_pct === undefined
        && !('turbine_q' in send((s) => { s.options.turbine_q = 'compensate'; s.export.technology = 'hvdc'; })));
    ok('turbine Q: nothing left to compensate with', model.checkInputs(site, ask((s) => { s.options.turbine_q = 'compensate'; s.limits.max_turbine_q_pct = 0; })).at.join() === 'system');
    ok('turbine Q: changes the operation', [...model.affectedStudies(req, model.buildRequest(site, ask((s) => { s.options.turbine_q = 'compensate'; }), 'Test code'), {}, {})].sort().join() === 'harmonics,stability');
    ok('depths of the cables', req.environment.sea_depth_m === 1 && req.environment.landfall_depth_m === 5);
    const rows = (s) => Object.fromEntries(model.designChoices(site, s, 'Test code').map((r) => [r.section, r.value]));
    const plain = rows(settings);
    ok('choices: before the design', plain.turbine === '40 × 15 MW = 600 MW' && plain.export.startsWith('AC cables, voltage chosen by the design') && plain.interlinks === 'none, one offshore substation' && plain.costs === 'defaults from public sources' && plain.code === 'Test code', JSON.stringify(plain));
    ok('choices: every one leads to a group', model.designChoices(site, settings, 'x').every((r) => r.value && model.SECTIONS.some((x) => x.id === r.section)));
    const other = rows(ask((s) => { s.export.technology = 'compare'; s.export.export_voltages = ['220', '275']; s.options.turbine_q = 'compensate'; s.limits.max_turbine_q_pct = 60; s.costs.sea_install = 1; }));
    ok('choices: as chosen', /AC and HVDC compared\. AC: 220 kV and 275 kV compared/.test(other.export) && /compensate the export cables with up to 60 %/.test(other.reactive) && other.costs.startsWith('1 of your own'), JSON.stringify(other));
    const before = JSON.parse(JSON.stringify(settings.costs));
    Object.assign(before, { array_base: 110, sea_install: 500 });
    ok('unit costs: two of the earlier defaults are values of the user', model.costOrigin(before).own === 2 && !model.costOrigin(before).earlier && model.costOrigin(settings.costs).own === 0);
    const saved = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/owf-earlier-costs.json'), 'utf8'));
    ok('unit costs: a design saved with the earlier defaults says so', model.costOrigin(saved).earlier && model.costOrigin(saved).own === 0 && /earlier version/.test(rows(ask((s) => { s.costs = saved; })).costs), JSON.stringify(model.costOrigin(saved)));
    ok('unit costs: one more change of the user', model.costOrigin({ ...saved, trafo_fixed: 1 }).own === 1 && model.costOrigin({ ...saved, trafo_fixed: 1 }).earlier);
    const dc = rows(ask((s) => { s.export.technology = 'hvdc'; }));
    ok('choices: HVDC', /HVDC/.test(dc.export) && !dc.reactive && !dc.control && /HVDC/.test(dc.interlinks));
    const order = model.inputRows(site, settings, 'x').map((r) => r[0]).filter((x, i, a) => a.indexOf(x) === i);
    ok('input data of the report in the order of the window', order.slice(0, 5).join('|') === 'Site|Wind turbines|Offshore substations|Grid connection|Grid code requirements', order.join('|'));
}
ok('request: site', req.site.turbines.length === 40 && req.site.landfall.lat === 54.69 && req.site.exclusions.length === 1 && req.site.substations.length === 1);
ok('request: optional fields stay out', !('s_sc_max_mva' in req.grid) && !('sn_mva' in req.turbine) && !('q_type' in req.turbine) && !('station_mode' in req.options) && !('export_voltages' in req.options) && !('sea_km' in req.site));
ok('request: numbers and names', req.options.array_voltages[0] === 66 && req.options.sea_materials[1] === 'aluminium' && req.frequency === 50 && !('frequency' in req.grid));
ok('request: grid code', req.grid_code.pq.q_min_pu[0] === -0.33 && req.grid_code.uq.u_pu[1] === 1.1 && req.grid_code.frt.duration_s === 0.15 && req.grid_code.name === 'Test code');
ok('request: wind apart from economics', req.wind.mean_ms === 9.5 && !('mean_ms' in req.economics) && req.economics.years === 30);
ok('settings: unknown and wrong values are dropped', (() => {
    const m = model.mergeSettings({ grid: { kv: 'x', rx: 0.2, evil: 1 }, options: { array_voltages: '66', topology: 'ringed' }, code: { pq: [[1, 0, 0]] } });
    return m.grid.kv === 400 && m.grid.rx === 0.2 && !('evil' in m.grid) && Array.isArray(m.options.array_voltages) && m.options.topology === 'ringed' && m.code.pq.length === 1;
})());
// ---- conductor, number of cables, order of the site, capability of the turbine, harmonic data
const changed = (change) => { const s2 = model.mergeSettings(JSON.parse(JSON.stringify(settings))); change(s2); return s2; };
const request = (change) => model.buildRequest(site, changed(change), 'Test code');
ok('request: one conductor or both', req.options.sea_materials.join() === 'copper,aluminium' && req.options.array_material.join() === 'aluminium' && request((x) => { x.export.land_materials = 'copper'; }).options.land_materials.join() === 'copper');
ok('request: own number of cables', (() => {
    const r = request((x) => { Object.assign(x.export, { circuits_rule: 'own', circuits_per_station: ['3'] }); });
    return r.options.circuits_per_station.join() === '3' && r.options.circuits_rule === 'needed';
})());
ok('request: numbers that are not in use stay out', !('circuits_per_station' in request((x) => { x.export.circuits_per_station = ['3']; }).options) && !('substations' in request((x) => { x.options.substations = ['2']; }).options));
const without = (type) => ({ ...site, nodes: site.nodes.filter((x) => x.type !== type) });
ok('the substations and the grid have to be placed', ['offshore_substation', 'onshore_substation', 'grid_point'].every((t) => model.checkInputs(without(t), settings).errors.length === 1) && !model.checkInputs(without('landfall'), settings).errors.length);
const byDesign = changed((x) => { x.options.station_mode = 'design'; });
ok('the design may place the offshore substations', !model.checkInputs(without('offshore_substation'), byDesign).errors.length && !model.buildRequest(site, byDesign).site.substations.length);
ok('known cable lengths replace the points on land', !model.checkInputs({ ...site, nodes: site.nodes.filter((x) => !['onshore_substation', 'grid_point', 'landfall'].includes(x.type)) }, changed((x) => { x.lengths.sea_km = 40; })).errors.length);
const steps = guide.siteSteps(without('onshore_substation'), settings);
ok('order of the site', steps.map((x) => x.id).join() === 'turbines,stations,landfall,onshore,grid' && steps.find((x) => !x.done && !x.optional).id === 'onshore');
const two = guide.suggestStations(model.siteSummary(site).turbines, 2, site.exclusions.map((z) => z.coords));
ok('proposed substations keep their distance and share the farm', two.length === 2 && two.every((p) => model.siteSummary(site).turbines.every((t) => utils.distanceKm(p.lat, p.lng, t.lat, t.lng) >= 0.35)) && utils.distanceKm(two[0].lat, two[0].lng, two[1].lat, two[1].lng) > 3);
const rows15 = capability.capabilityRows('offshore_1un', 15);
const rows20 = capability.capabilityRows('offshore_1un', 20);
ok('capability: the curve of the dialogs at 15 MW', rows15.length === 7 && rows15[6].join() === '15,-6.5,6.5' && rows15[0].join() === '0,-16.5,16.5', JSON.stringify(rows15));
ok('capability: follows the power of the turbine', rows20[6][0] === 20 && Math.abs(rows20[6][2] - 6.5 * 20 / 15) < 0.002 && !capability.capabilityProblem(rows20, 20) && capability.capabilityProblem(rows15, 20).includes('ends at 15 MW'));
ok('capability: every curve reaches the rated power', ['offshore_1un', 'pf095', 'frc'].every((k) => !capability.capabilityProblem(capability.capabilityRows(k, 11.5), 11.5) && Math.abs(capability.CAPABILITY_CURVES[k].mva - model.MVA_PER_MW[k]) < 1e-9));
const turbine = request((x) => { x.turbine.p_mw = 20; x.turbine.q_curve = rows20; }).turbine;
ok('request: capability and converter rating', turbine.q_curve[6].p_mw === 20 && turbine.sn_mva === 23.33, JSON.stringify(turbine).slice(0, 200));
const tso = (change) => model.checkInputs(site, changed((x) => Object.assign(x.harmonics, change))).errors;
ok('harmonic data: chosen but not entered', tso({ background_type: 'values' }).length === 1 && !tso({ background_type: 'values', background_values: '5 0.9' }).length && tso({ wtg_model: 'table' })[0].includes('admittance'));
const harmonic = request((x) => Object.assign(x.harmonics, { background_type: 'values', background_values: '5 0.9', harmonic_set: 'pl_reg_gen', wtg_spectrum: '5 1.1' }));
ok('request: harmonic data', harmonic.harmonic.background_values === '5 0.9' && harmonic.harmonic.wtg_spectrum === '5 1.1' && harmonic.grid_code.harmonic_set === 'pl_reg_gen' && !('background_percent_of_planning' in harmonic.harmonic) && !('wtg_table_form' in harmonic.harmonic));
{
    // every text of the harmonic data has a button that inserts an example, which the field then understands
    const made = [];
    const node = (tag, attrs = {}, children = []) => { const x = { tag, attrs, children, value: '', replaceChildren(...c) { x.children = c; } }; made.push(x); return x; };
    const charts = load('utils/harmonicAssessmentCharts.js');
    const { HarmonicDataPanel } = load('owfDesign/HarmonicDataPanel.js', { ...model, ...charts, el: node, numberField: () => node('label'), selectField: () => node('label') });
    const own = changed((x) => Object.assign(x.harmonics, { background_type: 'values', locus_type: 'tso', wtg_model: 'table', statcom_model: 'table' }));
    const panel = new HarmonicDataPanel({ settings: () => own, set: (key, value) => { own.harmonics[key] = value; }, grid: () => ({ kv: 400, mw: 900 }) });
    panel.render();
    const texts = made.filter((x) => x.tag === 'div' && /owf-text/.test(x.attrs.class || ''));
    ok('harmonic data: all texts are drawn', texts.length === model.STEPS.find((s) => s.id === 'harmonics').fields.filter((f) => f.text).length, texts.length);
    texts.forEach((x) => {
        const [title, area, row] = x.children;
        ok(`example for "${title.attrs.text}": empty before`, area.value === '', area.value);
        row.children.find((b) => b.attrs.text === 'Insert an example').attrs.onclick();
        const note = row.children[row.children.length - 1];
        ok(`example for "${title.attrs.text}"`, area.value && area.value !== 'undefined' && note.textContent && note.className === '', `${area.value} / ${note.textContent}`);
    });
    ok('harmonic data: the examples are taken over', Object.keys(charts.parseOrderValues(own.harmonics.emission_limits)).length === 10 && !model.checkInputs(site, own).errors.length, own.harmonics.emission_limits);
}
// ---- load of the cables over time, cross-sections, busbars
{
    // the values of export_availability_electrisim.wind_output_distribution() on the server
    [[9.5, 2.2, 0.6838], [13, 2.2, 0.8003], [8, 1.6, 0.5772]].forEach(([mean, k, rms]) => near(`rms output at ${mean} m/s`, profile.rmsOutput(mean, k), rms, 2e-4));
    const calm = profile.loadEvents({ profile: 'tb610_worst_case' }, { mean_ms: 9.5, k: 2.2 });
    const windy = profile.loadEvents({ profile: 'tb610_worst_case' }, { mean_ms: 13, k: 2.2 });
    ok('load: a windy site raises the load before the event', calm[0].before_pu === 0.7 && windy[0].before_pu === 0.8, JSON.stringify(windy));
    const chart = profile.loadChartData(calm);
    ok('load: steps of the event in the chart', chart.time.every((t, i, all) => !i || t >= all[i - 1]) && Math.max(...chart.series[0].values) === 1 && chart.series[0].values[0] === 0.7 && new Set(chart.series[0].values).size === 4, JSON.stringify(chart));
    const area = chart.time.slice(1).reduce((a, t, i) => a + (t - chart.time[i]) * chart.series[0].values[i + 1], 0);
    near('load: energy of the event', area, 0.12 * 1200 * 0.7 + 830 + 114 + 80, 0.5);
    ok('load: two cases are two curves', profile.loadChartData(profile.loadEvents({ profile: 'tb610_two_cases' }, {})).series.map((s) => s.values[0]).join() === '0.8,0.5');
    const year = Array.from({ length: 8760 }, (_, i) => 500 + 500 * Math.sin(i / 50));
    const long = profile.loadChartData([], year);
    ok('load: a year of values is shortened, in per unit of the highest', long.time.length <= 400 && long.series.length === 2 && Math.max(...long.series[0].values) === 1 && !profile.loadChartData([], []), long.time.length);
    ok('load: own event with an unfinished row', profile.loadEvents({ profile: 'custom', preload_pu: 0.6, steps: [[1, 80], [NaN, 5]] }, {})[0].steps.length === 1);
    const plain = request(() => {});
    ok('request: defaults of the new choices are left out, so that earlier results stay valid', !('array_sections' in plain.options) && !('export_sections' in plain.options) && !('offshore_export_busbar' in plain.switchgear));
    const chosen = request((x) => { x.options.array_sections = '2'; x.export.export_sections = '1'; x.switchgear.offshore_export_busbar = 'double'; x.switchgear.onshore_export_busbar = 'single'; });
    ok('request: cross-sections and busbars', chosen.options.array_sections === 2 && chosen.options.export_sections === 1 && chosen.switchgear.offshore_export_busbar === 'double' && chosen.switchgear.onshore_export_busbar === 'single' &&
        chosen.switchgear.offshore_busbar === 'single' && chosen.switchgear.onshore_busbar === 'double', JSON.stringify([chosen.options, chosen.switchgear]));
    ok('another number of cross-sections needs another array layout', model.layoutKey(plain) !== model.layoutKey(chosen) && model.layoutKey(plain) === model.layoutKey(request((x) => { x.export.export_sections = '1'; })));
    ok('joined circuits change every study', model.affectedStudies(plain, request((x) => { x.switchgear.onshore_export_busbar = 'single'; }), {}, {}).size === model.STUDIES.length);
    const joined = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/owf-design-busbars.json'), 'utf8'))['single offshore, double onshore'].result;
    const busbars = report.equipmentRows(joined).filter((r) => /^Busbars/.test(r[1])).map((r) => `${r[0]} ${r[1]}: ${r[3]}`);
    ok('report: four kinds of busbars', busbars.length === 4 && busbars.includes('Offshore substation Busbars 220 kV: single busbar') && busbars.includes('Onshore substation Busbars 220 kV: double busbar') && busbars.includes('Onshore substation Busbars 400 kV: single busbar'), busbars.join('; '));
}
// ---- typical short-circuit power, overhead lines, interlinks
{
    // the values of owf_design_electrisim.clean() for an empty field: [kV, MW, maximum, minimum]
    [[400, 1005, 43648, 6900], [220, 300, 24006, 3000], [110, 200, 12003, 1200], [400, 3000, 43648, 15000]].forEach(([kv, mw, max, min]) => {
        const t = model.typicalShortCircuit(kv, mw);
        ok(`typical short-circuit power at ${kv} kV for ${mw} MW`, t.max === max && t.min === min, JSON.stringify(t));
    });
    ok('typical minimum never above the entered maximum', model.typicalShortCircuit(400, 3000, 9000).min === 9000);
    const grid = model.STEPS.find((s) => s.id === 'grid');
    const s = model.defaultSettings();
    ok('the note says the values', /43 648 MVA \(63\.0 kA, typical value\)/.test(grid.live(s, 1005)) && /6 900 MVA \(10\.0 kA/.test(grid.live(s, 1005)), grid.live(s, 1005));
    s.grid.s_sc_max_mva = 20000;
    ok('the note says what was entered', /maximum 20 000 MVA \(28\.9 kA\)/.test(grid.live(s, 1005)), grid.live(s, 1005));
    ok('the report has the typical value', model.inputRows(site, model.defaultSettings(), 'x').some((r) => r[1] === 'Short-circuit power, maximum' && r[2] === '43648 (typical value)'));

    // turbines per string, and the plot of the onshore substation
    ok('request: turbines per string', request((x) => { x.options.max_turbines_per_string = 4; }).options.max_turbines_per_string === 4 && !('max_turbines_per_string' in request(() => {}).options));
    ok('turbines per string of an earlier version are taken over', model.mergeSettings({ limits: { max_turbines_per_string: 5 }, options: { topology: 'radial' } }).options.max_turbines_per_string === 5 && model.mergeSettings({ limits: { max_turbines_per_string: 5 } }).options.max_turbines_per_string === 5);
    ok('another number per string needs another layout', model.layoutKey(request(() => {})) !== model.layoutKey(request((x) => { x.options.max_turbines_per_string = 4; })));
    const plot = { id: '221504_2.0016.17/128', number: '17/128', region: 'Kierzkowo', commune: 'Choczewo', use: 'arable land', owner: 'Private person', ha: 12.3, outline: [[54.63, 17.01], [54.63, 17.03], [54.64, 17.03], [54.64, 17.01], [54.63, 17.01]] };
    const at = (lat) => ({ ...site, nodes: site.nodes.map((x) => (x.type === model.ONSHORE_SUBSTATION ? { ...x, lat, lng: 17.02, plot } : x)) });
    const row = (d) => model.inputRows(d, model.defaultSettings(), 'x').find((r) => r[1] === 'Plot of the onshore substation');
    ok('report: the plot of the onshore substation', /Choczewo, Kierzkowo, 17\/128 .*arable land, Private person, 12\.3 ha/.test(row(at(54.635))?.[2]), row(at(54.635))?.[2]);
    ok('a substation dragged off its plot has none', !row(at(54.7)) && model.sitePlot(null) === null);

    const lines = request((x) => { x.export.land_line = 'overhead'; });
    ok('request: overhead line only where it was chosen', lines.options.land_line === 'overhead' && !('grid_line' in lines.options) && !('land_line' in request(() => {}).options));

    const three = [['a', 55, 17], ['b', 55, 17.1], ['c', 55, 17.3]].map(([id, lat, lng]) => ({ id, type: model.SUBSTATION, name: id.toUpperCase(), lat, lng }));
    const data = { nodes: [...site.nodes.filter((x) => x.type !== model.SUBSTATION), ...three], areas: [], exclusions: [], corridors: [] };
    const plan = (change = () => {}, corridors = []) => { const x = model.defaultSettings(); change(x); return model.plannedInterlinks({ ...data, corridors }, x).map((l) => l.a.name + l.b.name); };
    ok('interlinks: the shortest tree', plan().join() === 'AB,BC', plan().join());
    ok('interlinks: the pairs of the user', plan((x) => { x.options.interlink_pairs = [['a', 'c'], ['a', 'gone']]; }).join() === 'AC');
    const line = { id: 'l', kind: 'line', use: 'interlink', name: 'mine', coords: [[55, 17.001], [55.1, 17.2], [55, 17.299]] };
    ok('interlinks: a drawn one', plan(() => {}, [line]).join() === 'AC' && plan((x) => { x.options.interlink = 'none'; }).length === 0);
    const s3 = model.defaultSettings();
    s3.options.interlink_pairs = [['a', 'c'], ['a', 'gone']];
    const req3 = model.buildRequest({ ...data, corridors: [line, { id: 'p', kind: 'line', use: 'sea', auto: true, station: 'a', coords: [[55, 17], [54.69, 17.06]] }] }, s3);
    ok('request: interlinks between substations of the map', JSON.stringify(req3.options.interlink_pairs) === '[["a","c"]]' && req3.site.corridors.find((c) => c.use === 'interlink').coords.length === 3);
    ok('request: a proposed route may be moved, a drawn one not', req3.site.corridors.find((c) => c.use === 'sea').proposed === true && !('proposed' in req3.site.corridors.find((c) => c.use === 'interlink')));
    ok('results from before that flag stay valid', !/proposed/.test(model.requestSignature(req3)));
    ok('settings: the pairs are kept', JSON.stringify(model.mergeSettings(JSON.parse(JSON.stringify(s3))).options.interlink_pairs) === JSON.stringify(s3.options.interlink_pairs));

    const facts = { plots: [{ id: '221504_2.0016.18', number: '18', region: 'Kierzkowo', commune: 'Choczewo', use: 'road', owner: 'Commune', public: true, km: 0.008, power: [{ name: 'Cable', kind: 'line', year: '2024' }], houses: false, solar: false }] };
    const rows = model.inputRows({ ...data, corridors: [{ id: 'r', kind: 'line', use: 'land', name: 'Overhead line route', coords: [[54.69, 17.06], [54.635, 17.02]], plots: { text: '5.7 km, 21 plots', facts } }] }, s3, 'x');
    ok('report: the plots of the route', rows.some((r) => r[0] === 'Routes on land' && /21 plots/.test(r[2])) && rows.some((r) => r[0] === 'Plots: Overhead line route' && /Commune; permit: Cable \(2024\)/.test(r[2]) && r[3] === '8 m'));
}
const old = model.mergeSettings({ turbine: { q_curve: [[0, 0, 0], [15, -5, 5]] }, code: { harmonic_set: 'ie_eirgrid' }, options: { export_voltages: ['275'], circuits_per_station: ['2'], sea_materials: ['copper'], land_materials: ['copper', 'aluminium'], substations: ['2'] } });
ok('settings of the first version are taken over', old.export.export_voltages.join() === '275' && old.export.circuits_rule === 'own' && old.export.sea_materials === 'copper' && old.export.land_materials === 'compare' &&
    old.harmonics.harmonic_set === 'ie_eirgrid' && old.turbine.q_type === 'own' && old.options.station_mode === 'design', JSON.stringify(old.export));
const kept = changed((x) => { Object.assign(x.harmonics, { background_type: 'values', background_values: '5 0.9\n7 0.5', wtg_spectrum: '5:1.1, 7:0.8', emission_thd_pct: 1.5 }); Object.assign(x.export, { export_voltages: [], export_kv_other: 245, circuits_rule: 'own', circuits_per_station: ['2'] }); x.turbine.q_curve = rows15; x.cable_load.series = [1, 0.5]; });
ok('settings: everything entered is there again after saving and opening', JSON.stringify(model.mergeSettings(JSON.parse(JSON.stringify(kept)))) === JSON.stringify(kept) && kept.harmonics.background_values.length > 5);
ok('settings: text in a number field is dropped', model.mergeSettings({ export: { export_kv_other: 'abc' }, harmonics: { wtg_spectrum: 5 } }).export.export_kv_other === '' && model.mergeSettings({ harmonics: { wtg_spectrum: 5 } }).harmonics.wtg_spectrum === '');
ok('place search: coordinates', places.readCoordinates('54.76, 17.55').join() === '54.76,17.55' && places.readCoordinates('54,76; 17,55').join() === '54.76,17.55' && places.readCoordinates('10° S 20° W').join() === '-10,-20' && places.readCoordinates('Ustka') === null);
ok('place search: answer of the server', (() => {
    const [p] = places.readPlaces([{ display_name: 'Ustka, Słupsk County, Pomeranian Voivodeship, Poland', name: 'Ustka', type: 'town', lat: '54.58', lon: '16.86', boundingbox: ['54.56', '54.60', '16.80', '16.90'] }, { lat: 'x' }]);
    return p.name === 'Ustka' && p.box[0][0] === 54.56 && p.box[0][1] === 16.8 && p.detail.startsWith('town');
})());
// ---- load of the cables over time, and a design the user changed
ok('request: circuits are calculated unless entered', !('circuits_per_station' in req.options) && req.options.circuits_rule === 'needed' && req.cable_load.profile === 'tb610_worst_case' && req.checks.availability === false);
settings.cable_load.profile = 'series';
ok('a load series needs a file', model.checkInputs(site, settings).errors.some((e) => e.includes('168')));
settings.cable_load.series = model.readSeries(Array.from({ length: 200 }, (_, i) => `2025-01-01 ${i};${i % 7},5`).join('\n'));
ok('load series: last number of the line, highest = 1', settings.cable_load.series.length === 200 && Math.max(...settings.cable_load.series) === 1 && Math.abs(settings.cable_load.series[0] - 0.5 / 6.5) < 1e-3, settings.cable_load.series.slice(0, 3).join());
ok('load series: other formats', model.readSeries('t,mw\n2025-01-01 00:00,12.5\n2025-01-01 01:00,25').join() === '0.5,1' && model.readSeries('1,5\n3,0').join() === '0.5,1' && model.readSeries('a b').length === 0);
ok('request: load series', model.buildRequest(site, settings).cable_load.series.length === 200);
settings.cable_load.profile = 'custom';
ok('request: load event', model.buildRequest(site, settings).cable_load.steps[2].hours === 80 && model.buildRequest(site, settings).cable_load.preload_pu === 0.7);
settings.cable_load.steps = [[0.8, 100]];
ok('a load event needs full load', model.checkInputs(site, settings).errors.some((e) => e.includes('1 pu')));
settings.cable_load = model.defaultSettings().cable_load;
const studies = (change, fixed = {}) => {
    const s2 = model.mergeSettings(JSON.parse(JSON.stringify(settings)));
    change(s2);
    return [...model.affectedStudies(req, model.buildRequest(site, s2, 'Test code'), { a: 1 }, { a: 1, ...fixed })].sort().join();
};
ok('no change affects no study', studies(() => {}) === '', studies(() => {}));
ok('prices affect no study', studies((x) => { x.costs.array_base = 200; x.economics.price_eur_mwh = 60; }) === '');
ok('soil affects the reliability only', studies((x) => { x.environment.land_rho = 1.5; }) === 'availability');
ok('fault data affect the stability', studies((x) => { x.code.frt_duration_ms = 250; }) === 'stability');
ok('grid code affects P-Q and U-Q', studies((x) => { x.code.pq = [[0, 0, 0], [1, -0.4, 0.4]]; }) === 'pq,uq');
ok('harmonic data affect the harmonic study', studies((x) => { x.harmonics.wtg_spectrum = '5 0.5'; }) === 'harmonics');
ok('equipment affects everything', studies(() => {}, { statcom_mvar: 5 }).split(',').length === 6);
const moved = model.defaultSettings();
Object.assign(moved.code, { pq: settings.code.pq, uq: settings.code.uq });
moved.turbine.p_mw = 14;
ok('the array layout holds for new soil, not for other turbines', model.layoutKey(req) === model.layoutKey(model.buildRequest(site, { ...settings, environment: { ...settings.environment, land_rho: 2 } }, 'x')) &&
    model.layoutKey(req) !== model.layoutKey(model.buildRequest(site, moved, 'x')));
settings.code.uq[0] = [0.9, 1, 0];
ok('Q min above Q max is refused', model.checkInputs(site, settings).errors.some((e) => e.includes('U-Q')));
{
    const one = (type) => site.nodes.find((x) => x.type === type);
    const [oss, end] = [one('offshore_substation'), one('landfall')];
    const line = { kind: 'line', use: 'sea', auto: true, station: oss.id, name: 'Route', coords: [[oss.lat, oss.lng], [54.8, 17.2], [end.lat, end.lng]] };
    const fresh = model.defaultSettings();
    const sent = (nodes, extra) => model.buildRequest({ ...site, nodes, corridors: [{ ...line, ...extra }] }, fresh).site.corridors;
    const moved = site.nodes.map((x) => (x === oss ? { ...x, lat: x.lat + 0.05 } : x));
    ok('a proposed route is sent with its substation', sent(site.nodes)[0]?.station === oss.id);
    ok('a proposed route is left out after its substation moved', sent(moved).length === 0 && model.checkInputs({ ...site, nodes: moved, corridors: [line] }, fresh).notes.some((n) => n.includes('no longer fits')));
    ok('a line of the user is always sent', sent(moved, { auto: undefined }).length === 1);
}
ok('an empty map is refused', model.checkInputs({ nodes: [] }, settings).errors.length >= 2);

// ---- import
const collection = { type: 'FeatureCollection', features: [
    { type: 'Feature', properties: { name: 'Lease area' }, geometry: { type: 'Polygon', coordinates: [[[17, 55], [17.2, 55], [17.2, 55.1], [17, 55]]] } },
    { type: 'Feature', properties: { Name: 'Anchorage' }, geometry: { type: 'MultiPolygon', coordinates: [[[[17, 54.8], [17.1, 54.8], [17.1, 54.9]]]] } },
    { type: 'Feature', properties: { name: 'Export cable corridor' }, geometry: { type: 'LineString', coordinates: [[17, 55], [17, 54.5]] } },
    { type: 'Feature', properties: { name: 'Landfall' }, geometry: { type: 'Point', coordinates: [17, 54.5, 3] } },
    { type: 'Feature', properties: { name: 'A01' }, geometry: { type: 'MultiPoint', coordinates: [[17.1, 55.05], [17.11, 55.05]] } }
] };
const shapes = geo.readGeoJson(JSON.stringify(collection), 'site');
ok('GeoJSON: roles', shapes.map(geo.guessRole).join() === 'area,exclusion,corridor_sea,landfall,turbines,turbines', shapes.map(geo.guessRole).join());
ok('GeoJSON: closing corner dropped, latitude first', shapes[0].coords.length === 3 && shapes[0].coords[0][0] === 55);
ok('groups: turbines together', geo.groupShapes(shapes).length === 5 && geo.groupShapes(shapes)[4].detail === '2 points');
const utm = geo.projection('PROJCS["ETRS89_UTM_zone_33N",GEOGCS["GCS_ETRS_1989"]]')(500000, 6100000);
near('UTM 33N longitude', utm[1], 15, 1e-9);
near('UTM 33N latitude', utm[0], 55.0465, 0.001);
ok('EPSG 25832 and 32733', geo.projection('urn:ogc:def:crs:EPSG::25832')(500000, 6e6)[1].toFixed(6) === '9.000000' && geo.projection('EPSG:32733')(500000, 4e6)[0] < 0);
ok('CRS84 is degrees', geo.projection('urn:ogc:def:crs:OGC:1.3:CRS84')(17, 55)[0] === 55);
for (const bad of ['EPSG:2180', 'PROJCS["ETRS89 / Poland CS92",AUTHORITY["EPSG","2180"]]', 'PROJCS["British_National_Grid",GEOGCS["GCS_OSGB_1936"]]']) {
    let text = '';
    try { geo.projection(bad); } catch (e) { text = e.message; }
    ok(`refused: ${bad.slice(0, 24)}`, text.includes('not supported'));
}
const kml = `<?xml version="1.0"?><kml:kml xmlns:kml="x"><kml:Document><kml:Folder><kml:name>Turbines &amp; more</kml:name>
<kml:Placemark><kml:name><![CDATA[T1]]></kml:name><kml:Point><kml:coordinates>17.1,55.05,0</kml:coordinates></kml:Point></kml:Placemark></kml:Folder>
<kml:Placemark><kml:name>No-go zone</kml:name><kml:Polygon><kml:outerBoundaryIs><kml:LinearRing><kml:coordinates>17,55 17.1,55 17.1,55.1 17,55</kml:coordinates></kml:LinearRing></kml:outerBoundaryIs>
<kml:innerBoundaryIs><kml:LinearRing><kml:coordinates>17.01,55 17.02,55 17.02,55.01</kml:coordinates></kml:LinearRing></kml:innerBoundaryIs></kml:Polygon></kml:Placemark></kml:Document></kml:kml>`;
const k = geo.readKml(kml);
ok('KML', k.length === 2 && k[0].layer === 'Turbines & more' && k[0].name === 'T1' && geo.guessRole(k[1]) === 'exclusion' && k[1].coords.length === 3, JSON.stringify(k));
const circle = Array.from({ length: 5000 }, (_, i) => [55 + 0.1 * Math.sin(i / 5000 * 2 * Math.PI), 17 + 0.17 * Math.cos(i / 5000 * 2 * Math.PI)]);
const thin = geo.simplify(circle);
ok('simplified to 200 corners', thin.length === 200);
near('simplified area', utils.polygonAreaKm2(thin) / utils.polygonAreaKm2(circle), 1, 0.001);

/** Zip archive from [name, Buffer], deflated. */
function zip(files) {
    const parts = [];
    const dir = [];
    let at = 0;
    files.forEach(([name, data]) => {
        const n = Buffer.from(name);
        const packed = zlib.deflateRawSync(data);
        const head = Buffer.alloc(30);
        head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(8, 8); head.writeUInt32LE(packed.length, 18); head.writeUInt32LE(data.length, 22); head.writeUInt16LE(n.length, 26);
        const entry = Buffer.alloc(46);
        entry.writeUInt32LE(0x02014b50, 0); entry.writeUInt16LE(8, 10); entry.writeUInt32LE(packed.length, 20); entry.writeUInt32LE(data.length, 24); entry.writeUInt16LE(n.length, 28); entry.writeUInt32LE(at, 42);
        parts.push(head, n, packed);
        dir.push(entry, n);
        at += 30 + n.length + packed.length;
    });
    const size = dir.reduce((s, b) => s + b.length, 0);
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(size, 12); end.writeUInt32LE(at, 16);
    return new Uint8Array(Buffer.concat([...parts, ...dir, end]));
}
/** Shapefile with one polygon: a clockwise ring and a hole; and its dBASE table with one NAME. */
function shapefile() {
    const rings = [[[500000, 6100000], [500000, 6110000], [510000, 6110000], [510000, 6100000], [500000, 6100000]],
        [[501000, 6101000], [502000, 6101000], [502000, 6102000], [501000, 6101000]]];
    const pts = rings.flat();
    const body = Buffer.alloc(44 + 8 + 16 * pts.length);
    body.writeInt32LE(5, 0); body.writeInt32LE(2, 36); body.writeInt32LE(pts.length, 40); body.writeInt32LE(0, 44); body.writeInt32LE(5, 48);
    pts.forEach(([x, y], i) => { body.writeDoubleLE(x, 52 + 16 * i); body.writeDoubleLE(y, 60 + 16 * i); });
    const head = Buffer.alloc(108);
    head.writeInt32BE(9994, 0); head.writeInt32LE(1000, 28); head.writeInt32LE(5, 32); head.writeInt32BE(1, 100); head.writeInt32BE(body.length / 2, 104);
    const dbf = Buffer.alloc(32 + 32 + 1 + 21, 32);
    dbf.fill(0, 0, 64); dbf.writeUInt32LE(1, 4); dbf.writeUInt16LE(65, 8); dbf.writeUInt16LE(21, 10);
    dbf.write('NAME', 32); dbf[32 + 11] = 67; dbf[32 + 16] = 20; dbf[64] = 0x0d; dbf.write('Lease 1', 66);
    return [Buffer.concat([head, body]), dbf];
}
(async () => {
    const [shp, dbf] = shapefile();
    const prj = Buffer.from('PROJCS["ETRS_1989_UTM_Zone_33N",GEOGCS["GCS_ETRS_1989"]]');
    const archive = zip([['a/Site.shp', shp], ['a/site.dbf', dbf], ['a/Site.prj', prj], ['readme.txt', Buffer.from('x')]]);
    const s = await geo.readSiteFiles([{ name: 'site.zip', bytes: archive }]);
    ok('shapefile in a zip', s.shapes.length === 1 && s.shapes[0].name === 'Lease 1' && s.shapes[0].coords.length === 4, JSON.stringify(s).slice(0, 300));
    near('shapefile position', s.shapes[0].coords[0][1], 15, 1e-6);
    near('shapefile area', utils.polygonAreaKm2(s.shapes[0].coords), 100, 0.3);
    const z = await geo.readSiteFiles([{ name: 'a.kmz', bytes: zip([['doc.kml', Buffer.from(kml)]]) }, { name: 'wt.csv', bytes: Buffer.from('name,lat,lon\nA,55.1,17.1\nB,55.1,17.2\n') }]);
    ok('KMZ and CSV together', z.shapes.length === 4 && z.shapes[3].name === 'B', z.shapes.length);
    ok('other files are named', (await geo.readSiteFiles([{ name: 'a.dwg', bytes: new Uint8Array(3) }])).notes[0].includes('a.dwg'));
    let broken = '';
    try { await geo.readSiteFiles([{ name: 'a.zip', bytes: new Uint8Array(100) }]); } catch (e) { broken = e.message; }
    ok('damaged archive', broken.includes('damaged'));

    // ---- single line diagram
    const size = { trafo: [72, 108], grid: [58, 58], gen: [58, 58], reactor: [28, 56], capacitor: [50, 75], statcom: [50, 84], load: [50, 64], coupler: [74, 38], vsc: [70, 48] };
    const plant = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/owf-design-control.json'), 'utf8'));       // with controllers and the currents of the capability studies
    const links = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/owf-design-hvdc.json'), 'utf8'));     // HVDC: a monopole and a bipole
    // busbars at the export voltage that all circuits of a substation share
    const shared = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/owf-design-busbars.json'), 'utf8'));
    const networks = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/owf-design-networks.json'), 'utf8'));
    for (const network of [...networks, ...Object.entries(links).map(([name, x]) => ({ ...x.result.network, name: `HVDC ${name}` })), ...Object.entries(shared).map(([name, x]) => ({ ...x.result.network, name })), { ...plant.network, name: 'with controllers' }]) {
        const plan = layoutDesign(network, size);
        const label = network.name;
        const box = new Map(plan.vertices.map((v) => [v.name, v]));
        const elements = Object.values(network.elements);
        ok(`${label}: every element once`, plan.vertices.length + plan.lines.length === elements.length && box.size === plan.vertices.length);
        const list = plan.vertices;
        const clash = [];
        // a coupler is drawn upright: its box is turned by 90 degrees
        const real = (v) => (v.turned === 90 ? { ...v, x: v.x + (v.w - v.h) / 2, y: v.y + (v.h - v.w) / 2, w: v.h, h: v.w } : v);
        list.map(real).forEach((a, i, all) => all.slice(i + 1).forEach((b) => {
            if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) clash.push(`${a.name}/${b.name}`);
        }));
        ok(`${label}: no elements on top of each other`, !clash.length, clash.slice(0, 4).join(' '));
        elements.forEach((e) => {
            const leads = plan.leads.filter((l) => l.from === e.name).map((l) => l.to).join();
            const line = plan.lines.find((l) => l.name === e.name);
            const want = e.hv_bus ? `${e.hv_bus},${e.lv_bus}` : e.element ? `${e.bus},${e.element}` : e.bus_dc ? `${e.bus},${e.bus_dc}` : e.bus || '';
            ok(`${label}: ${e.name} is connected`, line ? line.from === e.busFrom && line.to === e.busTo : e.bus_dc ? leads.split(',').sort().join() === want.split(',').sort().join() : leads === want, leads);
        });
        ok(`${label}: connections on the busbars`, plan.leads.every((l) => l.entryX >= 0 && l.entryX <= 1) &&
            plan.lines.every((l) => [...l.exit, ...l.entry].every((v) => v >= 0 && v <= 1)));
        // two leads on one vertical line between a pair of busbars would look connected
        const ends = plan.leads.filter((l) => !/_vsc_|coupler/.test(l.from)).map((l) => ({ ...l, x: box.get(l.to).x + box.get(l.to).w * l.entryX }));
        const pairOf = (n) => n.replace(/_b$/, '');
        const mixed = ends.filter((p, i) => ends.slice(i + 1).some((q) => pairOf(p.to) === pairOf(q.to) && p.to !== q.to && Math.abs(p.x - q.x) < 5));
        ok(`${label}: no leads on one line`, !mixed.length || !/bus|offshore, |onshore, /.test(label), mixed.map((l) => l.from).join());
        // a lead meets its busbar straight above or below the symbol, or after its last bend
        plan.leads.forEach((l) => {
            const [v, b] = [box.get(l.from), box.get(l.to)];
            if (/_vsc_/.test(l.from)) {        // a converter stands between two busbars, in line with them
                near(`${label}: lead of ${l.from}`, b.y + b.h / 2, v.y + v.h / 2, 0.01);
                ok(`${label}: ${l.from} is beside ${l.to}`, l.entryX ? b.x + b.w <= v.x : b.x >= v.x + v.w);
                return;
            }
            const x = l.points.length ? l.points[l.points.length - 1][0] : v.x + v.w / 2;
            near(`${label}: lead of ${l.from}`, b.x + b.w * l.entryX, x, 0.01);
            const above = (l.points.length ? l.points[0][1] : v.y + v.h / 2) > b.y;
            ok(`${label}: ${l.from} leaves towards ${l.to}`, l.points.length || l.exit || (l.top !== !!v.turned) === above);
        });
    }
    // ---- report: every table has as many cells as headings, the totals agree, and the workbook is written
    const result = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/owf-design-result.json'), 'utf8'));
    const tables = Object.values(report.resultTables(result));
    ok('report: tables', tables.length >= 12, tables.length);
    tables.forEach((t) => {
        ok(`report: ${t.title} has rows`, t.rows.length > 0);
        ok(`report: ${t.title} cells`, t.rows.every((r) => r.length === t.head.length), `${t.head.length} headings`);
        ok(`report: ${t.title} values`, t.rows.every((r) => r.every((v) => v !== undefined && !Number.isNaN(v) && !/undefined|NaN|\[object/.test(String(v)))));
    });
    // HVDC: the same tables, the equipment for a recalculation, and what the request holds
    for (const [name, x] of Object.entries(links)) {
        const all = report.resultTables(x.result);
        Object.values(all).forEach((t) => ok(`HVDC ${name}: ${t.title}`, t.rows.length > 0 && t.rows.every((r) => r.length === t.head.length && r.every((v) => v !== undefined && !/undefined|NaN|\[object/.test(String(v))))));
        const text = JSON.stringify(all);
        ok(`HVDC ${name}: converters, no export circuits with AC words`, /HVDC converter/.test(text) && /Converter platform/.test(text) && !/STATCOM converter|Offshore substation/.test(text), text.match(/.{40}(?:STATCOM converter|Offshore substation).{20}/)?.[0]);
        const cable = Object.values(all).flatMap((t) => t.rows).find((r) => /Submarine cable/.test(r[1]) && /km of cable in total/.test(r[4]));
        const h = x.result.design.hvdc;
        near(`HVDC ${name}: length of the pole cables`, parseFloat(cable[4]), h.links * h.cables * x.result.design.circuits[0].sea_km, 0.1);
        const fixed = model.fixedOf(x.result.design);
        ok(`HVDC ${name}: the equipment of a result`, fixed.dc_kv === h.dc_kv && fixed.converter_mva === h.converter_mva && fixed.sea.area_mm2 === x.result.design.cables.sea.area_mm2 && !('statcom_mvar' in fixed), JSON.stringify(fixed));
        ok(`HVDC ${name}: workbook`, (await report.buildDesignWorkbook(x.result, [], new Date(2026, 0, 2)).bytes()).length > 10000);
    }
    // plant control and the highest currents of the export cables
    const own = report.resultTables(plant);
    Object.values(own).forEach((t) => ok(`control: ${t.title}`, t.rows.length > 0 && t.rows.every((r) => r.length === t.head.length && r.every((v) => v !== undefined && !/undefined|NaN|\[object/.test(String(v))))));
    ok('control: tables', own.controllers.rows.length === 3 && own.control.rows.length === 5 && own.control.rows.every((r) => Math.abs(r[3] - r[4]) < 1.5), JSON.stringify(own.control?.rows[0]));
    ok('currents: every cable of the export system', own.currents.rows.map((r) => r[0]).join() === 'On land,At the landfall,At sea,From the onshore substation to the grid', own.currents.rows.map((r) => r[0]).join());
    ok('currents: loading fits the current', own.currents.rows.every((r) => Math.abs(100 * r[5] / r[2] - r[6]) < 0.2 && Math.abs(100 * r[8] / r[2] - r[9]) < 0.2), JSON.stringify(own.currents.rows[2]));
    ok('currents: at least those at the corners of the grid code', own.currents.rows.every((r) => Math.max(r[6], r[9]) >= r[4] - 1), own.currents.rows.map((r) => `${r[4]} ${r[6]} ${r[9]}`).join('; '));
    {
        const s = model.defaultSettings();
        s.code.pq = [[0.2, -0.33, 0.33], [1, -0.33, 0.33]];
        s.code.uq = [[0.9, 0, 0.33], [1.1, -0.33, 0]];
        const plain = model.buildRequest(model.exampleSite(), s, 'x');
        ok('control: the usual settings are not in the request', !plain.control && !('detail' in plain.checks));
        s.control.psc_mode = 'V_droop';
        s.control.psc_droop_pct = 5;
        const droop = model.buildRequest(model.exampleSite(), s, 'x');
        ok('control: other settings are', droop.control.psc_mode === 'V_droop' && droop.control.psc_droop_pct === 5 && !('psc_q_mvar' in droop.control) && !('psc_cos_phi' in droop.control), JSON.stringify(droop.control));
        s.checks.detail = true;
        const more = model.buildRequest(model.exampleSite(), s, 'x');
        ok('detail: only the capability studies run again', more.checks.detail === true && [...model.affectedStudies(droop, more, {}, {})].join() === 'pq,uq', [...model.affectedStudies(droop, more, {}, {})].join());
        s.export.technology = 'hvdc';
        ok('control: none for HVDC', !model.buildRequest(model.exampleSite(), s, 'x').control);
        ok('control: in the input data of the report', model.inputRows(model.exampleSite(), model.defaultSettings(), 'x').some((r) => r[0] === 'Plant control' && r[1] === 'Target at the grid connection point'));
    }
    const asked = (technology) => { const s = model.defaultSettings(); s.export.technology = technology; return model.buildRequest(model.exampleSite(), s, 'x').options; };
    ok('request: AC sends no technology', !('technology' in asked('ac')) && asked('hvdc').technology === 'hvdc' && asked('compare').technology === 'compare');
    // the number of export cables, the conductors and the data of the harmonic study, from a farm with two offshore substations
    const cables = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/owf-design-cables.json'), 'utf8'));
    const more = report.resultTables({ ...result, circuits: cables.circuits, conductors: cables.conductors, checks: { ...result.checks, harmonics: { ...result.checks.harmonics, ...cables.harmonics } } });
    ['circuits', 'conductors', 'harmonic_data', 'harmonics'].forEach((k) => ok(`report: ${k} of the new results`, more[k]?.rows.length > 1 && more[k].rows.every((r) => r.length === more[k].head.length && r.every((v) => v !== undefined && !/undefined|NaN|\[object/.test(String(v))))));
    ok('report: the metal of the design is marked', more.conductors.rows.filter((r) => /in the design/.test(r[4])).length === cables.conductors.length, JSON.stringify(more.conductors.rows));
    const { countFacts, countTitle } = load('owfDesign/ExportCableCount.js', { fmt: (v, d) => Number(v).toFixed(d), el: () => null, courseChart: () => null });
    const [low, high] = cables.circuits;
    ok('number of cables: title', countTitle(low) === '220 kV: 2 cables per offshore substation, 4 in total' && countTitle(high) === '275 kV: 1 cable per offshore substation, 2 in total', countTitle(high));
    ok('number of cables: facts', countFacts(high).length === 7 && countFacts(high).every((f) => !/undefined|NaN/.test(f.join())) && /407 Mvar/.test(countFacts(high)[3][1]), JSON.stringify(countFacts(high)));
    const site = model.exampleSite();
    const settings = model.mergeSettings({});
    settings.code.pq = [[0, 0, 0], [1, -0.33, 0.33]];
    settings.code.uq = [[0.9, 0, 0.33], [1.1, -0.33, 0]];
    const inputs = model.inputRows(site, settings, 'Test code');
    ok('report: input rows', inputs.length > 60 && inputs.every((r) => r.length === 4 && r.every((v) => v !== undefined && !/undefined|\[object/.test(String(v)))));
    const book = await report.buildDesignWorkbook(result, inputs, new Date(2026, 0, 2)).bytes();
    ok('report: workbook', book.length > 10000 && book[0] === 0x50 && book[1] === 0x4b, book.length);
    const fixed = model.fixedOf(result.design);
    ok('recalculation: the equipment of a result', fixed.export_kv === result.design.export_kv && fixed.sea.area_mm2 === result.design.cables.sea.area_mm2 && fixed.trafo_off_mva > 0);
    const again = JSON.parse(JSON.stringify(result));
    again.checks = { load_flow: { status: 'pass', text: '' }, pq: { status: 'fail', text: '' } };
    const merged = model.mergeResults(result, again, new Set(['short_circuit']));
    ok('recalculation: new checks replace old ones, valid ones stay', merged.checks.pq.status === 'fail' && merged.checks.short_circuit === result.checks.short_circuit && !merged.checks.stability &&
        merged.summary.status === 'fail' && merged.summary.failed.join() === 'pq');
    ok('recalculation: the other options stay in the comparison', merged.alternatives.length === result.alternatives.length + 1 && merged.alternatives.filter((a) => a.chosen).length === 1 && merged.alternatives[0].own);
    {
        const later = JSON.parse(JSON.stringify(plant));
        later.circuits.forEach((r) => { r.with_mvar = []; r.tries.forEach((t) => delete t.mvar_loading_pct); });
        const rows = model.mergeResults(plant, later, new Set()).circuits;
        ok('recalculation: the load flows for the number of cables stay', rows.every((r) => r.with_mvar.length && r.tries[r.tries.length - 1].mvar_loading_pct > 0));
        later.circuits.forEach((r) => { r.rating_a *= 0.8; });
        ok('recalculation: not after the soil has changed', model.mergeResults(plant, later, new Set()).circuits.every((r) => !r.with_mvar.length));
    }
    const overlay = model.resultOverlay(result, site);
    ok('map: array cables and routes', overlay.array.length === result.layout.sections.length && overlay.routes.length === result.routes.length);

    console.log(failed ? `${failed} check(s) failed` : 'Offshore wind farm design: all checks passed');
    process.exit(failed ? 1 : 0);
})();
