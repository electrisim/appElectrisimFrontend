/**
 * Map Editor: distances, turbine placement, coordinate import, the request and result of the array cable
 * study (OptiWindNet), and the single line diagram layout (js/electrisim/map).
 * Run: node scripts/map-array-cables.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');

const js = (p) => fs.readFileSync(path.join(__dirname, '../src/main/webapp/js/electrisim', p), 'utf8');
let failed = 0;
function ok(name, value, detail = '') {
    if (!value) {
        failed++;
        console.error('FAIL ' + name + (detail === '' ? '' : ': ' + detail));
    }
}
const near = (name, actual, expected, tolerance) =>
    ok(name, Math.abs(actual - expected) <= tolerance, `expected ${expected}, got ${actual}`);
const throws = (name, fn, text) => {
    try { fn(); } catch (e) { ok(name, e.message.includes(text), e.message); return; }
    ok(name, false, 'no error');
};

// The modules have no DOM access: drop import and export and run them as function bodies.
const strip = (src) => src.replace(/^import [^;]*;\r?\n/gm, '').replace(/^export /gm, '');
const names = (src) => [...src.matchAll(/^export (?:const|function) (\w+)/gm)].map((m) => m[1]);
const load = (file, scope = {}) => {
    const src = js(file);
    return new Function(...Object.keys(scope), `${strip(src)}\nreturn { ${names(src).join(', ')} };`)(...Object.values(scope));
};
const librarySrc = js('lineLibraryDialog.js');
const start = librarySrc.indexOf('rowDefsLineLibrary=');
const end = librarySrc.indexOf('}]', start) + 2;
const rowDefsLineLibrary = new Function(`return ${librarySrc.slice(start + 'rowDefsLineLibrary='.length, end)}`)();

const utils = load('map/mapUtils.js');
const cables = load('map/arrayCables.js', { rowDefsLineLibrary });
const farm = load('map/farmLayout.js', { TURBINE: cables.TURBINE, SUBSTATION: cables.SUBSTATION });

// ---- distances (one degree of latitude / longitude on WGS84, from the standard series for arc length)
near('1 degree of latitude at the equator', utils.distanceKm(0, 0, 1, 0), 110.574, 0.001);
near('1 degree of longitude at the equator', utils.distanceKm(0, 0, 0, 1), 111.3195, 0.0001);
near('1 degree of latitude at 54.5 N', utils.distanceKm(54, 8, 55, 8), 111.3, 0.02);
near('same point', utils.distanceKm(54, 8, 54, 8), 0, 0);
ok('opposite points of the globe', utils.distanceKm(0, 0, 0.1, 179.9) > 19900);
near('polyline adds its parts', utils.polylineLengthKm([[0, 0], [0, 1], [0, 2]]), 222.639, 0.001);

// ---- turbine placement
const area = [[54.0, 7.0], [54.0, 7.4], [54.2, 7.45], [54.22, 7.05]];
for (const options of [{}, { angleDeg: 30 }, { staggered: true }, { angleDeg: -20, staggered: true }]) {
    const label = JSON.stringify(options);
    const t = utils.placeTurbinesInPolygon(area, 66, 1.5, options);
    let min = Infinity;
    t.forEach((a, i) => t.slice(i + 1).forEach((b) => { min = Math.min(min, utils.distanceKm(a.lat, a.lng, b.lat, b.lng)); }));
    ok(`placement ${label}: number`, t.length === 66, t.length);
    ok(`placement ${label}: spacing`, min >= 1.5, min);
    ok(`placement ${label}: uses the area`, min > 1.7, min);
    ok(`placement ${label}: inside`, t.every((p) => utils.pointInPolygon(p.lat, p.lng, area)));
}
const tight = utils.placeTurbinesInPolygon(area, 400, 3);
ok('too many turbines: fewer are placed', tight.length > 40 && tight.length < 100, tight.length);
// this farm got a turbine 0.2 m from the zone, which the study refuses
const zone = [[54.572, 6.395], [54.582, 6.42], [54.570, 6.435], [54.562, 6.41]];
const beside = utils.placeTurbinesInPolygon([[54.485, 6.31], [54.50, 6.54], [54.60, 6.585], [54.625, 6.43], [54.575, 6.30]], 50, 1.3,
    { staggered: true, avoid: (lat, lng) => utils.nearPolygon(lat, lng, zone, 0.05) });
ok('turbines clear of an exclusion zone: number', beside.length === 50, beside.length);
const edge = zone.flatMap((p, i) => Array.from({ length: 400 }, (_, k) =>
    p.map((v, j) => v + (zone[(i + 1) % 4][j] - v) * k / 400)));
const gap = Math.min(...beside.flatMap((t) => edge.map((e) => utils.distanceKm(t.lat, t.lng, e[0], e[1]))));
ok('turbines clear of an exclusion zone: distance', gap >= 0.0495 && beside.every((t) => !utils.pointInPolygon(t.lat, t.lng, zone)), gap);
ok('avoided positions stay free', utils.placeTurbinesInPolygon(area, 20, 1, { avoid: (lat) => lat > 54.1 }).every((p) => p.lat <= 54.1));

// ---- coordinates. UTM 32N 500000 / 0 is 9 E on the equator; the other point has its known scale on the axis
near('UTM: central meridian', utils.utmToLatLng(32, false, 500000, 0).lng, 9, 1e-9);
const p = utils.utmToLatLng(32, false, 500000, 0.9996 * 110574.38855);
near('UTM: 1 degree north', p.lat, 1, 1e-6);
near('UTM: south', utils.utmToLatLng(32, true, 500000, 1e7 - 0.9996 * 110574.38855).lat, -1, 1e-6);
{ // distances on the UTM grid match the ellipsoid within the scale factor of the zone
    const a = utils.utmToLatLng(31, false, 640000, 6040000);
    const b = utils.utmToLatLng(31, false, 643000, 6044000);
    const k = 0.9996 * (1 + (141500 / 6380000) ** 2 / 2);
    near('UTM: 5 km', utils.distanceKm(a.lat, a.lng, b.lat, b.lng), 5 / k, 0.0005);
}
const parse = utils.parseCoordinateText;
let r = parse('name,lat,lon,mw\nA1,54.5,6.3,15\n"A 2",54.6,6.4,\nbad,x,y,1');
ok('CSV with header', r.points.length === 2 && r.points[0].p_mw === 15 && r.points[1].name === 'A 2' && r.points[1].p_mw === null, JSON.stringify(r));
ok('CSV: bad line is named', r.errors.length === 1 && r.errors[0].startsWith('Line 4'), r.errors[0]);
r = parse('A1\t54,5\t6,3\nA2\t54,6\t6,4');
ok('tab-separated with decimal commas', r.points.length === 2 && r.points[1].lng === 6.4, JSON.stringify(r));
r = parse('54.5 6.3\n54.6 6.4');
ok('two plain columns', r.points.length === 2 && r.points[0].lat === 54.5 && r.points[0].name === null, JSON.stringify(r));
r = parse('1;54.5;6.3\n2;54.6;6.4');
ok('numbered rows', r.points.length === 2 && r.points[0].name === '1' && r.points[0].lat === 54.5, JSON.stringify(r));
r = parse('A,640000,6040000');
ok('UTM needs a zone', r.utm && !r.points.length && r.errors[0].includes('UTM zone'), JSON.stringify(r));
r = parse('A,640000,6040000', { utmZone: 31 });
near('UTM row', r.points[0].lat, 54.48, 0.02);
ok('out of range', parse('A,95,6').errors.length === 1);
ok('empty text', parse('  ').errors.length === 1);
ok('next name', utils.nextName('WT', new Set(['WT01', 'WT03'])) === 'WT02');

// ---- cable types
for (const kv of [66, 33]) ok(`default cables for ${kv} kV`, cables.defaultCables(kv).length === 3, cables.defaultCables(kv).length);
ok('no defaults for 45 kV', cables.defaultCables(45).length === 0);
ok('default set is recognised', cables.isDefaultSet(cables.defaultCables(66)) && !cables.isDefaultSet(cables.defaultCables(66).slice(1)));
const S = cables.DEFAULT_SETTINGS;
near('capacity', cables.cableCapacityMw({ max_i_ka: 1 }, S), Math.sqrt(3) * 66 * 0.95, 1e-9);
ok('66 kV cables at 33 kV are named', cables.voltageMismatch(cables.defaultCables(66), 33).length === 3);
ok('defaults suit their voltage', !cables.voltageMismatch(cables.defaultCables(66), 66).length && !cables.voltageMismatch(cables.defaultCables(33), 33).length);

// ---- request
const T = (id, lat, lng, extra) => ({ id, name: id, type: cables.TURBINE, lat, lng, p_mw: 15, ...extra });
const OSS = (id, lat, lng, extra) => ({ id, name: id, type: cables.SUBSTATION, lat, lng, ...extra });
const data = { nodes: [T('a', 54, 7), T('b', 54, 7.02), OSS('s', 54, 7.05, { max_feeders: 4 })], cables: [], areas: [], exclusions: [] };
const rows = cables.defaultCables(66);
const request = cables.buildArrayCableRequest(data, S, rows);
ok('request', request.turbines.length === 2 && request.substations[0].max_feeders === 4 && request.substations[0].max_mw === null &&
    request.cables.length === 3 && request.cables[0].cost_per_km === null && !request.areas.length && request.time_limit_s === null);
throws('one turbine', () => cables.buildArrayCableRequest({ ...data, nodes: data.nodes.slice(1) }, S, rows), 'two wind turbines');
throws('no substation', () => cables.buildArrayCableRequest({ ...data, nodes: data.nodes.slice(0, 2) }, S, rows), 'offshore substation');
throws('no cable', () => cables.buildArrayCableRequest(data, S, rows.map((c) => ({ ...c, use: false }))), 'cable type');
throws('some prices', () => cables.buildArrayCableRequest(data, S, rows.map((c, i) => ({ ...c, cost_per_km: i ? '' : 5 }))), 'every selected');
throws('no area', () => cables.buildArrayCableRequest(data, { ...S, keep_in_area: true }, rows), 'no wind farm area');
const signature = cables.layoutSignature(data);
ok('signature ignores names', cables.layoutSignature({ ...data, nodes: data.nodes.map((n) => ({ ...n, name: 'x' })) }) === signature);
ok('signature sees a move', cables.layoutSignature({ ...data, nodes: [T('a', 54.001, 7), ...data.nodes.slice(1)] }) !== signature);

// ---- result to cables
const section = (from, to, cable, extra) => ({ from, to, cable, coords: [[54, 7], [54, 7.02]], length_km: 1.3, turbines: 1, load_mw: 15,
    loading_pct: 30, loss_kw: 5, string: 1, normally_open: false, passes: [], ...extra });
const drawn = cables.cablesFromResult({ sections: [section('a', 'b', 0), section('b', 's', 2)] }, rows, { ...S, length_allowance_pct: 5, extra_per_end_m: 50 });
ok('cables keep the electrical data', drawn[0].r_ohm_per_km === rows[0].r_ohm_per_km && drawn[0].c_nf_per_km > 0 && drawn[1].cable_type === rows[2].name);
ok('cables keep the length allowance', drawn[0].length_factor === 1.05 && drawn[0].length_extra_km === 0.1);
ok('thicker cable, wider line', cables.cableStyle(drawn[1]).weight > cables.cableStyle(drawn[0]).weight && cables.cableStyle(drawn[1]).color !== cables.cableStyle(drawn[0]).color);
const schedule = cables.cableScheduleCsv({ nodes: data.nodes.map((n) => (n.id === 'a' ? { ...n, name: '=1+1,"x"' } : n)), cables: drawn });
ok('schedule', schedule.split('\r\n').length === 4 && schedule.includes(`"'=1+1,""x"""`), schedule);
const again = parse(cables.positionsCsv(data));
ok('exported positions can be imported', again.points.length === 3 && again.points[2].type === cables.SUBSTATION && again.points[0].p_mw === 15, JSON.stringify(again));

// ---- single line diagram: no two elements at one place and no two cables crossing
const DROP = 200;
function checkLayout(label, nodes, links) {
    const layout = farm.layoutFarm(nodes, links, { stationDrop: DROP });
    const at = [...layout.positions.values()];
    ok(`${label}: every element has a place`, layout.positions.size === nodes.length, layout.positions.size);
    ok(`${label}: every cable has a route`, layout.routes.size === links.length, layout.routes.size);
    const clash = at.some((a, i) => at.slice(i + 1).some((b) => Math.abs(a.x - b.x) < 300 && Math.abs(a.y - b.y) < 200));
    ok(`${label}: elements apart`, !clash);
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const box = (id, other) => (byId.get(id).type === cables.SUBSTATION && !farm.usesExportSide(byId.get(id), byId.get(other), 66)
        ? layout.stations.get(id) : { ...layout.positions.get(id), width: 260 });
    const lines = links.map((c) => {
        const route = layout.routes.get(c);
        const [a, b] = [box(c.from, c.to), box(c.to, c.from)];
        return [[a.x + route.exit[0] * a.width, a.y + route.exit[1] * 12], ...route.points, [b.x + route.entry[0] * b.width, b.y + route.entry[1] * 12]];
    });
    ok(`${label}: right angles only`, lines.every((l) => l.every((q, i) => !i || Math.abs(q[0] - l[i - 1][0]) < 0.01 || Math.abs(q[1] - l[i - 1][1]) < 0.01)));
    const segments = lines.flatMap((l, i) => l.slice(1).map((q, k) => [i, l[k], q]));
    const cross = ([i, a, b], [j, c, d]) => {
        if (i === j) return false;
        const [h, v] = Math.abs(a[1] - b[1]) < 0.01 ? [[a, b], [c, d]] : [[c, d], [a, b]];
        if (Math.abs(h[0][1] - h[1][1]) > 0.01 || Math.abs(v[0][0] - v[1][0]) > 0.01) return false;
        const [x, y] = [v[0][0], h[0][1]];
        return x > Math.min(h[0][0], h[1][0]) + 1 && x < Math.max(h[0][0], h[1][0]) - 1 &&
            y > Math.min(v[0][1], v[1][1]) + 1 && y < Math.max(v[0][1], v[1][1]) - 1;
    };
    let crossings = 0;
    segments.forEach((s, i) => segments.slice(i + 1).forEach((t) => { if (cross(s, t)) crossings++; }));
    ok(`${label}: no crossing`, crossings === 0, crossings);
    return layout;
}
const link = (from, to, extra) => ({ id: from + to, from, to, coords: [], length_km: 1, ...extra });
const ids = (prefix, n) => Array.from({ length: n }, (_, i) => T(prefix + i, 54 + i / 100, 7));
checkLayout('strings', [...ids('a', 4), ...ids('b', 3), OSS('s', 54, 7.1), { id: 'g', type: 'onshore_grid', vn_kv: 275, lat: 53, lng: 7 }], [
    link('a3', 'a2'), link('a2', 'a1'), link('a1', 'a0'), link('a0', 's'), link('b2', 'b1'), link('b1', 'b0'), link('s', 'b0'), link('s', 'g')]);
checkLayout('branches', [...ids('a', 7), OSS('s', 54, 7.1)], [
    link('a0', 's'), link('a1', 'a0'), link('a2', 'a1'), link('a3', 'a1'), link('a4', 'a3'), link('a5', 'a0'), link('a6', 'a0')]);
checkLayout('ring', [...ids('a', 5), OSS('s', 54, 7.1)], [
    link('a0', 's'), link('a1', 'a0'), link('a2', 'a1'), link('a2', 'a3', { normally_open: true }), link('a3', 'a4'), link('a4', 's')]);
checkLayout('two substations', [...ids('a', 3), ...ids('b', 2), OSS('s', 54, 7.1), OSS('q', 54, 7.2), { id: 'g', type: 'onshore_grid', vn_kv: 275, lat: 53, lng: 7 }], [
    link('a0', 's'), link('a1', 'a0'), link('a2', 's'), link('b0', 'q'), link('b1', 'b0'), link('s', 'g'), link('q', 'g')]);
ok('hand-drawn ring without an open link', farm.layoutFarm([...ids('a', 3), OSS('s', 54, 7.1)], [
    link('a0', 's'), link('a1', 'a0'), link('a2', 'a1'), link('a2', 's')], { stationDrop: DROP }).routes.size === 4);
ok('turbines without a cable have a place', farm.layoutFarm([...ids('a', 3), OSS('s', 54, 7.1)], [], { stationDrop: DROP }).positions.size === 4);
ok('no farm: no farm layout', farm.layoutFarm([{ id: 'x', type: 'bus' }], [], { stationDrop: DROP }) === null);

// ---- voltages
const grid = { id: 'g', name: 'g', type: 'onshore_grid', vn_kv: 110, lat: 53, lng: 7 };
ok('array voltage from the calculated cables', farm.arrayVoltage({ cables: [{ is_array: true, cable_type: 'x', voltage_kv: 33 }], arrayCables: { settings: { voltage_kv: 66 } } }) === 33);
ok('array voltage from the settings', farm.arrayVoltage({ cables: [], arrayCables: { settings: { voltage_kv: 132 } } }) === 132);
ok('array voltage of an old map', farm.arrayVoltage({ cables: [] }) === 66);
const model = { nodes: [T('a', 54, 7), OSS('s', 54, 7.1), grid], cables: [link('a', 's'), link('s', 'g')] };
ok('a 110 kV grid at a 275 kV busbar is reported', farm.modelWarnings(model).some((w) => w.includes('275 kV and 110 kV')), farm.modelWarnings(model).join());
model.nodes[2] = { ...grid, vn_kv: 275 };
ok('an export cable without a type is reported', farm.modelWarnings(model).length === 1 && farm.modelWarnings(model)[0].includes('no type'), farm.modelWarnings(model).join());
model.cables[1].cable_type = 'x';
ok('nothing to report', farm.modelWarnings(model).length === 0, farm.modelWarnings(model).join());

// ---- selecting several elements of the map
{
    const src = js('map/MapEditor.js');
    const { MapEditor } = new Function('distanceKm', 'polylineLengthKm', 'generateMapId', 'nextName', 'placeTurbinesInPolygon', 'nearPolygon', 'cableStyle', 'escapeHtml', 'L', `${strip(src)}\nreturn { MapEditor };`)();
    const map = new MapEditor('x');
    map.nodes = new Map([['a', { id: 'a', type: 'offshore_wind_turbine', lat: 54.1, lng: 8.1 }], ['b', { id: 'b', type: 'offshore_wind_turbine', lat: 54.9, lng: 8.1 }], ['s', { id: 's', type: 'offshore_substation', lat: 54.2, lng: 8.2 }]]);
    map.cables = new Map([['c', { id: 'c', from: 'a', to: 's', is_array: true, coords: [[54.1, 8.1], [54.2, 8.2]] }], ['d', { id: 'd', from: 'b', to: 's', coords: [[54.9, 8.1], [54.2, 8.2]] }]]);
    map.areas = new Map([['w', { id: 'w', coords: [[54, 8], [54, 8.3], [54.3, 8.3]] }]]);
    map.corridors = new Map([['r', { id: 'r', kind: 'line', coords: [[54.2, 8.2], [53, 8.2]] }]]);
    map.shapes = new Map([['w', {}], ['r', {}]]);
    ok('box: nodes in it, cables and shapes only when complete', map.inBox([54.35, 7.9], [53.9, 8.4]).join() === 'a,s,c,w', map.inBox([54.35, 7.9], [53.9, 8.4]).join());
    ok('box: the corners in any order', map.inBox([53.9, 8.4], [54.35, 7.9]).join() === 'a,s,c,w');
    ok('kinds of all elements', map.kinds().map((k) => `${k.name} ${k.ids.length}`).join() === 'Wind Turbine 2,Offshore Substation 1,Array cable 1,Cable 1,Wind farm area 1,Cable route 1', map.kinds().map((k) => k.name).join());
    map._selectionChanged = () => {};
    map.selectMany(['a', 'b']);
    map.selectMany(['s'], true);
    ok('adding to the selection', [...map.selection].join() === 'a,b,s');
    map.selectAll();
    ok('select all', map.selection.size === 7, map.selection.size);
}

if (failed) {
    console.error(`${failed} map check(s) failed`);
    process.exit(1);
}
console.log('map-array-cables: all checks passed');
