/**
 * Shared by the tests of the onshore substation (owf-onshore-station.test.js, owf-onshore-drawings.test.js): loads the modules of the app, and has the designs and the
 * place they are tried on. The samples are results of the backend study.
 */
'use strict';
const fs = require('fs');
const path = require('path');

const js = path.join(__dirname, '../src/main/webapp/js/electrisim');
const kept = new Map();
/** Loads a module of the app: its imports are looked up, and every file keeps its own names. */
function load(file) {
    const p = path.resolve(js, file.replace(/\?.*$/, ''));
    if (kept.has(p)) return kept.get(p);
    const out = {};
    kept.set(p, out);
    const names = [];
    const source = fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n')
        .replace(/^import\s*\{([\s\S]*?)\}\s*from\s*'([^']+)';/gm, (_, list, from) => `const {${list.replace(/\bas\b/g, ':')}} = __load(${JSON.stringify(path.join(path.dirname(p), from.replace(/\?.*$/, '')))});`)
        .replace(/^export const \[([^\]]+)\]/gm, (_, list) => { names.push(...list.match(/\w+/g)); return `const [${list}]`; })
        .replace(/^export (async function|function|class|const|let) (\w+)/gm, (_, k, n) => { names.push(n); return `${k} ${n}`; });
    new Function('__load', '__out', `${source}\nObject.assign(__out, { ${names.join(', ')} });`)(load, out);
    return out;
}
const [S, C, D, P, V, B, L, G, F, W] = ['sizes', 'compose', 'details', 'place', 'station', 'solids', 'plan', 'drawing', 'files'].map((n) => load(`owfDesign/onshore/${n}.js`)).concat(load('utils/vectorDrawing.js'));
const fixture = (n) => JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', n), 'utf8'));

// ---- the designs: samples of the backend, and variants of them ------------------------------------------------------------------------------------------
const designs = [['export at the grid voltage', fixture('owf-design-result.json'), {}], ['ring', fixture('owf-design-ring.json'), {}], ['four circuits', fixture('owf-design-two.json').result || fixture('owf-design-two.json'), {}],
    ...['busbars', 'hvdc'].flatMap((f) => Object.entries(fixture(`owf-design-${f}.json`)).map(([k, x]) => [`${f} ${k}`, x.result, x.request]))];
const variant = (name, base, change) => { const [, r, q] = designs.find((x) => x[0] === base); const c = JSON.parse(JSON.stringify(r)); change(c.design, c); designs.push([name, c, q]); };
variant('overhead lines', 'four circuits', (d) => { d.cables.grid.material = 'overhead'; d.cables.land.material = 'overhead'; });
variant('nothing but transformers', 'ring', (d) => { d.reactor_on_mvar = 0; d.statcom_mvar = 0; d.filter_mvar = 0; });
variant('filter with its reactor', 'ring', (d) => { d.filter_reactor_mvar = 60; d.n_grid = 2; });
variant('HVDC of 2 GW', 'hvdc bipole', (d, c) => { d.hvdc.converter_mw = 1000; d.trafo_on.sn_mva = 1150; c.summary.installed_mw = 2000; d.n_grid = 2; });

// ---- the place: a large plot, with a house 600 m east of the marker ----------------------------------------------------------------------------------------
const node = { lat: 54.765223, lng: 17.909269 };
const ring = (pts) => pts.map((p) => P.toLatLng(p, [node.lat, node.lng]));
const large = ring([[-260, -300], [330, -280], [300, 310], [-280, 260]]);
const plot = { outline: [...large, large[0]], region: 'Example', number: '1/2', commune: 'Example', power: [] };
const place = { node, plot, land: P.toLatLng([-250, 900], [node.lat, node.lng]), grid: P.toLatLng([200, 700], [node.lat, node.lng]), homes: [ring([[600, 0], [610, 0], [610, 12], [600, 12]])] };

let failed = 0;
function ok(name, value, detail = '') {
    if (value) return;
    failed++;
    console.error(`FAIL ${name}${detail === '' ? '' : `: ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`}`);
}
const near = (a, b, d) => Math.abs(a - b) <= d;
/** Says how it went and ends the test. */
function end(text) {
    console.log(failed ? `${failed} failed` : `${text}, all checks passed`);
    process.exit(failed ? 1 : 0);
}

module.exports = { load, S, C, D, P, V, B, L, G, F, W, designs, node, ring, plot, place, ok, near, end };
