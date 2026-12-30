/**
 * Horizontal directional drillings of the Offshore Wind Farm Design (js/electrisim/owfDesign/drillings.js), with made-up roads and rivers.
 * Run: node scripts/owf-drillings.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');

const js = (p) => fs.readFileSync(path.join(__dirname, '../src/main/webapp/js/electrisim', p), 'utf8');
let failed = 0;
const ok = (name, good, detail = '') => { if (!good) { failed++; console.error(`FAIL ${name}${detail === '' ? '' : `: ${detail}`}`); } };
const strip = (src) => src.replace(/^import [^;]*;\r?\n/gm, '').replace(/^export /gm, '');
const names = (src) => [...src.matchAll(/^export (?:async )?(?:const|function|class) (\w+)/gm)].map((m) => m[1]);
const load = (file, scope = {}) => new Function(...Object.keys(scope), `${strip(js(file))}\nreturn { ${names(js(file)).join(', ')} };`)(...Object.values(scope));
const utils = load('map/mapUtils.js');
let asked = [];
const fetch = async (url, options) => { asked.push([url, options]); return { ok: true, json: async () => answer }; };
let answer = { elements: [] };
const d = load('owfDesign/drillings.js', { ...utils, fetch });

// a route of 10 km to the east at 54.6 degrees north; x and y in km from its start
const at = (x, y = 0) => [54.6 + y / 111.2, 17.8 + x / (111.32 * Math.cos(54.6 * Math.PI / 180))];
const route = [at(0), at(4), at(10)];
const way = (tags, points) => ({ type: 'way', tags, geometry: points.map(([x, y]) => { const [lat, lon] = at(x, y); return { lat, lon }; }) });
const across = (x, tags) => way(tags, [[x, -1], [x, 1]]);
const find = (...ways) => d.drillingsOf(route, d.readObstacles({ elements: ways }));

const [road] = find(across(2, { highway: 'secondary', ref: '213', name: 'Main street' }));
ok('a main road is drilled under', road && Math.abs((road.from + road.to) / 2 - 2) < 0.006 && Math.abs(road.m - 72) <= 10, JSON.stringify(road));
ok('with its number', d.overText(road.over) === 'main road 213', d.overText(road.over));
ok('the piece of the route it covers', Math.abs(utils.polylineLengthKm(road.coords) - 0.072) < 0.003 && road.coords.every((p) => Math.abs(p[0] - 54.6) < 1e-6));
const [flat] = find(way({ highway: 'primary' }, [[1, -0.2], [2, 0.2]]));
ok('longer where the road is crossed at a flat angle', flat.m > road.m + 15, `${flat.m} m`);
ok('nothing without an obstacle', find(way({ highway: 'primary' }, [[1, 0.1], [2, 0.2]])).length === 0);
const both = find(across(5, { railway: 'rail', name: 'Line 202' }), across(5.08, { highway: 'trunk', ref: 'S6' }));
ok('railway and road close together are one drilling', both.length === 1 && d.overText(both[0].over) === 'railway Line 202 and motorway or expressway S6' && both[0].m > 180 && both[0].m < 230, JSON.stringify(both.map((x) => [x.m, d.overText(x.over)])));
ok('far apart they are two', find(across(5, { railway: 'rail' }), across(5.5, { highway: 'trunk' })).length === 2);
const water = find(way({ natural: 'water', water: 'river', name: 'Łeba' }, [[6, -1], [6.12, -1], [6.12, 1], [6, 1], [6, -1]]), across(6.06, { waterway: 'river', name: 'Łeba' }));
ok('a river between its banks', water.length === 1 && Math.abs(water[0].m - 220) <= 10 && d.overText(water[0].over) === 'river Łeba', JSON.stringify(water.map((x) => [x.m, d.overText(x.over)])));
ok('the width in the data counts', find(across(3, { waterway: 'canal', width: '40 m' }))[0].m === 140, find(across(3, { waterway: 'canal', width: '40 m' }))[0].m);
ok('small roads, ditches and tunnels are left out', d.readObstacles({ elements: [across(1, { highway: 'residential' }), across(1, { waterway: 'ditch' }), across(1, { railway: 'rail', tunnel: 'yes' })] }).filter((o) => o.kind === 'railway').length === 0
    && find(across(1, { waterway: 'ditch' })).length === 0);
ok('the start of the route is not passed', find(across(0.01, { highway: 'secondary' }))[0].from === 0);

const fall = d.landfallDrilling(route, 1);
ok('the landfall drilling ends at the landfall', Math.abs(fall.to - 10) < 0.03 && Math.abs(fall.to - fall.from - 1) < 0.002 && fall.m === 1000 && Math.abs(fall.coords[fall.coords.length - 1][1] - route[2][1]) < 1e-5, JSON.stringify(fall));
ok('no landfall drilling without a length', d.landfallDrilling(route, 0) === null);
ok('a long one is named', /long for one drilling/.test(d.drillingText(d.landfallDrilling(route, 1.5))) && !/long/.test(d.drillingText(fall)));

const wavy = Array.from({ length: 200 }, (_, i) => at(i / 20, 0.004 * (i % 2)));
ok('few points in the question, close to the line', d.thin(wavy).length < 12 && d.thin([at(0), at(1, 0.5), at(2)]).length === 3, d.thin(wavy).length);
(async () => {
    answer = { elements: [across(2, { highway: 'primary' })] };
    const found = await d.fetchObstacles([route]);
    const query = new URLSearchParams(asked[0][1].body).get('data');
    ok('asks OpenStreetMap once', found.length === 1 && (await d.fetchObstacles([route])).length === 1 && asked.length === 1 && asked[0][0] === d.OVERPASS);
    ok('only places are in the question', /around:30,54\.60000,17\.80000/.test(query) && !/@|user|name=/.test(query), query.slice(0, 120));
    console.log(failed ? `${failed} check(s) failed` : 'Drillings of the cable routes: all checks passed');
    process.exit(failed ? 1 : 0);
})();
