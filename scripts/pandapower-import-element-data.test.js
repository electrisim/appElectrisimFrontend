/**
 * File > Import from > Device... (pandapower .py) keeps element data.
 *
 * Before the fix an imported diagram lost:
 * - generator and static generator names (always "Generator" / "Static Generator"),
 * - every value of the import sidecar: generator vn_kv / xdss_pu / rdss_ohm, static
 *   generator k / rx, breaker interrupting and momentary ratings. The builder applied
 *   the sidecar of a global example model instead of the model being imported, and the
 *   sidecar matched generators by the name "Generator";
 * - rdss_pu was written into rdss_ohm unconverted;
 * - in a Radial import, a line next to a switched line was redrawn as a NotEditableLine
 *   connector, so it was no longer a line;
 * - a line without a type got the text "null", and zero-sequence data never arrived.
 * Run: node scripts/pandapower-import-element-data.test.js
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');

const webapp = path.join(__dirname, '../src/main/webapp');
const js = (p) => fs.readFileSync(path.join(webapp, 'js/electrisim', p), 'utf8');
let failed = 0;
function assert(cond, msg) {
    if (!cond) {
        failed++;
        console.error('FAIL:', msg);
    } else {
        console.log('ok', msg);
    }
}

// 1. Diagram builder (stored minified).
const sf = js('supportingFunctions.js');
assert(sf.includes('const[r,n,o,i,a,l,c,u,d,m,y,p,g,f,elR0,elX0,elC0,elEt]=e;'),
    'line rows read zero-sequence data from positions 14-17');
assert(sf.includes('r0_ohm_per_km:elR0,x0_ohm_per_km:elX0,c0_nf_per_km:elC0,endtemp_degree:elEt}'),
    'line zero-sequence data reaches configureLineAttributes');
assert(/B&&B\._object&&B\._object\.electrisim_import_sidecar\?B:globalPandaPowerData;elScData&&elApplySidecar\(s,elScData\)/.test(sf),
    'the sidecar of the imported model is applied');
assert(!sf.includes('globalPandaPowerData&&elApplySidecar(s,globalPandaPowerData)'),
    'the global example model is no longer the only sidecar source');
const wire = sf.slice(sf.indexOf('const wire=(ed,ex,ey,nx,ny,pts)=>'), sf.indexOf('const via=(x,y)=>'));
assert(wire.length > 0 && wire.includes('/shapeELXXX=Line(;|$)/.test(String(ed.style||""))?"Line":"NotEditableLine"'),
    'radial re-routing keeps a Line edge a Line');

// 2. Configure functions: imported names and "null" values.
const ca = js('configureAttributes.js');
const ivoSrc = ca.slice(ca.indexOf('export function importValueOr'), ca.indexOf('/** Default scaling'));
// eslint-disable-next-line no-new-func
const importValueOr = new Function(ivoSrc.replace('export function', 'return function'))();
assert(importValueOr('null', 'cs') === 'cs' && importValueOr('NaN', '0') === '0' && importValueOr(undefined, 'x') === 'x',
    'importValueOr treats null / NaN / undefined as missing');
assert(importValueOr('ol', 'cs') === 'ol' && importValueOr(0, '0.1') === '0' && importValueOr(0.15, '0.1') === '0.15',
    'importValueOr keeps real values, zero included');
const genFn = ca.slice(ca.indexOf('export function configureGeneratorAttributes'), ca.indexOf('export function configureStaticGeneratorAttributes'));
assert(genFn.includes('g.setAttribute("name", importValueOr(options.name, "Generator"))'), 'Generator keeps its imported name');
const sgenFn = ca.slice(ca.indexOf('export function configureStaticGeneratorAttributes'), ca.indexOf('export function configureWindTurbineAttributes'));
assert(sgenFn.includes('g.setAttribute("name", importValueOr(options.name, "Static Generator"))'), 'Static Generator keeps its imported name');
const lineFn = ca.slice(ca.indexOf('export function configureLineAttributes'), ca.indexOf('export function configureDcBusAttributes'));
assert(lineFn.includes('importValueOr(options.type, "cs")') && lineFn.includes('importValueOr(options.endtemp_degree, "0")'),
    'line type and end temperature come from the import');

// 3. Sidecar on a stand-in graph (the module has no imports, so it loads as ESM from a copy).
function cell(style, attrs) {
    const a = Object.assign({}, attrs);
    return {
        style,
        getStyle() { return this.style; },
        value: {
            get attributes() { return Object.keys(a).map((k) => ({ nodeName: k, nodeValue: a[k] })); },
            getAttribute: (k) => (k in a ? a[k] : null),
            setAttribute: (k, v) => { a[k] = String(v); },
        },
        attrs: a,
    };
}
(async () => {
    const tmp = path.join(os.tmpdir(), `el-sidecar-${process.pid}.mjs`);
    // Its import (the frequency of the diagram) goes in as text, so the module can stand alone
    const memory = 'data:text/javascript;base64,' + Buffer.from(js('utils/studySettingsMemory.js')).toString('base64');
    fs.writeFileSync(tmp, js('applyElectrisimImportSidecar.js').replace(/'\.\/utils\/studySettingsMemory\.js[^']*'/, `'${memory}'`));
    const mod = await import(pathToFileURL(tmp).href);
    fs.unlinkSync(tmp);

    const gen = cell('image;shapeELXXX=Generator', { name: 'Remote_Gen', sn_mva: '150', vn_kv: '0', xdss_pu: '0', rdss_ohm: '0' });
    const oldGen = cell('image;shapeELXXX=Generator', { name: 'Old_Gen', sn_mva: '50' });
    const sgen = cell('image;shapeELXXX=Static Generator', { name: 'Campus_BESS', k: '0', rx: '0' });
    const twin = cell('image;shapeELXXX=Static Generator', { name: 'Remote_Gen', k: '0' });
    const sw = cell('image;shapeELXXX=Switch', { name: 'POI_CB_LineA', interrupting_rating_ka: '0', momentary_rating_ka: '0' });
    const label = { style: '', getStyle: () => '', value: 'Generator' };
    const sidecar = {
        gen: {
            Remote_Gen: { vn_kv: 138, xdss_pu: 0.18, rdss_ohm: 1.2696, cos_phi: 0.85 },
            Old_Gen: { vn_kv: 34.5, xdss_pu: 0.12, rdss_ohm: null, rdss_pu: 0.01 },
        },
        sgen: { Campus_BESS: { k: 1, rx: 0.1, current_source: true } },
        switch: { POI_CB_LineA: { interrupting_rating_ka: 40, momentary_rating_ka: 50, type: 'CB' } },
    };
    const all = [gen, oldGen, sgen, twin, sw, label];
    const graph = { getModel: () => ({ getRoot: () => ({}), getDescendants: () => all }) };
    mod.applyElectrisimImportSidecar(graph, { _object: { electrisim_import_sidecar: { _object: JSON.stringify(sidecar) } } });

    assert(gen.attrs.vn_kv === '138' && gen.attrs.xdss_pu === '0.18' && gen.attrs.rdss_ohm === '1.2696' && gen.attrs.cos_phi === '0.85',
        'generator named after its pandapower element gets its short-circuit data');
    assert(Math.abs(Number(oldGen.attrs.rdss_ohm) - 0.01 * 34.5 * 34.5 / 50) < 1e-9,
        'rdss_pu from an older backend is converted on the machine base, not copied as ohm');
    assert(sgen.attrs.k === '1' && sgen.attrs.rx === '0.1', 'static generator gets k and rx');
    assert(twin.attrs.k === '0' && !('xdss_pu' in twin.attrs), 'a Static Generator is not mistaken for a Generator of the same name');
    assert(sw.attrs.interrupting_rating_ka === '40' && sw.attrs.momentary_rating_ka === '50', 'breaker ratings arrive');
    assert(mod.rdssOhmFromPu(0.01, 138, 0) === null && mod.rdssOhmFromPu(null, 138, 150) === null, 'rdss conversion needs a rating');

    if (failed) {
        console.error(`\n${failed} check(s) failed`);
        process.exit(1);
    }
    console.log('\nPASS pandapower import element data');
})().catch((e) => {
    console.error(e);
    process.exit(1);
});
