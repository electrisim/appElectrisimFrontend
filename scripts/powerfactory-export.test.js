/**
 * Export to PowerFactory (js/electrisim/powerFactoryExport.js, dialogs/PowerFactoryExportDialog.js): equipment that is left out is
 * named, the summary is readable, the busbars of a wind farm design get their coordinates, and the menu offers the export.
 * The file itself is written and checked on the server (samples/test_powerfactory_export.py).
 * Run: node scripts/powerfactory-export.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '../src/main/webapp/js');
const js = (p) => fs.readFileSync(path.join(root, 'electrisim', p), 'utf8');
let failed = 0;
function ok(name, value, detail = '') {
    if (!value) {
        failed++;
        console.error('FAIL ' + name + (detail === '' ? '' : ': ' + detail));
    }
}
const strip = (src) => src.replace(/^import [^;]*;\r?\n/gm, '').replace(/^export (?:default [^;]*;|\{[^}]*\};)/gm, '').replace(/^export /gm, '');
const names = (src) => [...src.matchAll(/^export (?:async )?(?:const|function|class) (\w+)/gm)].map((m) => m[1]);
const load = (file, scope = {}) => {
    const src = js(file);
    return new Function(...Object.keys(scope), `${strip(src)}\nreturn { ${names(src).join(', ')} };`)(...Object.values(scope));
};

// ---- the diagram
const rows = { 0: { typ: 'PowerFactoryExport' }, 1: { typ: 'Bus0', id: 'a' }, 2: { typ: 'Load0', id: 'b' } };
const main = load('powerFactoryExport.js', { PowerFactoryExportDialog: class {}, TARGETS: {}, prepareNetworkData: () => rows, showConfirmDialog: () => {} });
const cells = {
    a: { id: 'a', style: 'shape=rect;shapeELXXX=Bus' }, b: { id: 'b', style: 'shapeELXXX=Load;x=1' }, c: { id: 'c', style: 'shapeELXXX=PVSystem' }, d: { id: 'd', style: 'rounded=1;shapeELXXX=PVSystem;' },
    e: { id: 'e', style: 'shapeELXXX=FlowArrow' }, f: { id: 'f', style: 'shapeELXXX=ResultBus' }, g: { id: 'g', style: 'shapeELXXX=NotEditableLine' }, h: { id: 'h' }, i: { id: 'i', style: 'shapeELXXX=ParkController' }
};
const elements = main.diagramElements({});
ok('the row of the study is not an element', Object.keys(elements).join() === '1,2');
const left = main.leftOut({ getModel: () => ({ cells }) }, elements);
ok('equipment that is left out', JSON.stringify(left) === '{"PVSystem":2}', JSON.stringify(left));

// ---- the summary
const dialog = load('dialogs/PowerFactoryExportDialog.js', { ENV: {}, el: () => {}, downloadText: () => {}, selectField: () => {}, MAP_CSS: '', ensureSubscriptionFunctions: () => {} });
const s = dialog.exportSummary({ counts: { busbars: 3, 'external grids': 1, 'lines and cables': 1 }, notes: ['one'], check: { grid_p_mw: -871.401, grid_q_mvar: 0.145, losses_mw: 26.8, vm_min: 0.99948, vm_max: 1.02 } }, left);
ok('contents', s.contents === '3 busbars, 1 external grid, 1 line or cable', s.contents);
ok('values to compare', s.check[0][1] === '-871.40 MW, 0.15 Mvar' && s.check[2][1] === '0.9995 and 1.0200 pu', JSON.stringify(s.check));
ok('notes: what is missing comes first', s.notes.length === 2 && s.notes[0].startsWith('NOT in the file: 2 × PVSystem'));
ok('without a load flow', dialog.exportSummary({ counts: {}, check: null }).check.length === 0);

// ---- coordinates of a design
const model = load('owfDesign/designModel.js', load('map/mapUtils.js'));
const design = {
    layout: { stations: [{ lat: 54.9, lng: 17.1 }, { lat: 55.0, lng: 17.4 }] },
    network: { hints: {
        owf_poc: { role: 'poc_bus' }, owf_grid: { role: 'grid' }, owf_onshore_1: { role: 'onshore_lv_bus', circuit: 0, oss: 0 }, owf_joint_1: { role: 'joint_bus', oss: 0 },
        owf_oss_2: { role: 'export_bus', circuit: 1, oss: 1 }, owf_array_2a: { role: 'array_bus', oss: 1, section: 0 }, owf_wt_hv_1: { role: 'wt_hv', turbine: 't0' }, owf_wt_lv_1: { role: 'wt_lv', turbine: 't0' },
        owf_wt_1: { role: 'wt', turbine: 't0' }, owf_wt_hv_2: { role: 'wt_hv', turbine: 'gone' }
    } }
};
const request = { site: { turbines: [{ id: 't0', lat: 54.95, lng: 17.2 }], grid_point: { lat: 54.5, lng: 17.3 }, landfall: { lat: 54.7, lng: 17.2 } } };
const at = model.busCoordinates(design, request);
ok('coordinates of the busbars', JSON.stringify(at) === JSON.stringify({
    owf_poc: [54.5, 17.3], owf_onshore_1: [54.5, 17.3], owf_joint_1: [54.7, 17.2], owf_oss_2: [55.0, 17.4], owf_array_2a: [55.0, 17.4], owf_wt_hv_1: [54.95, 17.2], owf_wt_lv_1: [54.95, 17.2]
}), JSON.stringify(at));

// ---- menu
const app = fs.readFileSync(path.join(root, 'app.min.js'), 'utf8');
ok('action', /this\.put\("exportPowerFactory",/.test(app) && /import\('\.\/electrisim\/powerFactoryExport\.js\?v=/.test(app));
ok('in File > Export as', /"exportHtml", "exportXml", "exportUrl"\], c\);\s*this\.addMenuItems\(a, \["-", "exportPowerFactory", "exportPsse", "exportMatpower"\], c\);/.test(app));
for (const [key, target] of [['exportPsse', 'psse'], ['exportMatpower', 'matpower']]) {
    ok(key, new RegExp(`this\\.put\\("${key}",[\\s\\S]{0,400}powerFactoryExport\\(a, b, '${target}'\\)`).test(app));
    const t = dialog.TARGETS[target];
    ok(`${target}: what the server expects`, t.key === 'network_export_params' && t.params.typ === 'NetworkExport' && t.params.format === target);
}
ok('MATPOWER: the name of the file is the name of the function', dialog.TARGETS.matpower.steps('case_x').every((step) => step.includes('case_x')));

if (failed) process.exit(1);
console.log('PowerFactory export: all checks passed');
