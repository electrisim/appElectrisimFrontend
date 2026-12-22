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
const model = load('owfDesign/designModel.js', utils);
// Node before 21.2 has no 'deflate-raw', which every current browser has
const DecompressionStream = class { constructor() { return require('stream').Duplex.toWeb(zlib.createInflateRaw()); } };
const geo = load('owfDesign/geoImport.js', { ...utils, DecompressionStream });
const farm = load('map/farmLayout.js', { TURBINE: 'offshore_wind_turbine', SUBSTATION: 'offshore_substation' });
const { layoutDesign } = load('owfDesign/designLayout.js', { layoutFarm: farm.layoutFarm });

const xlsx = load('utils/xlsxWriter.js');
const report = load('owfDesign/designReport.js', { XlsxWorkbook: xlsx.XlsxWorkbook });

// ---- input data and request
const site = model.exampleSite();
const settings = model.defaultSettings();
ok('example has 40 turbines', model.siteSummary(site).turbines.length === 40, model.siteSummary(site).turbines.length);
ok('a grid code is needed', model.checkInputs(site, settings).errors.some((e) => e.includes('P-Q')));
settings.code.pq = [[0.2, -0.33, 0.33], [1, -0.33, 0.33]];
settings.code.uq = [[0.9, 0, 0.33], [1.1, -0.33, 0]];
ok('example is complete', !model.checkInputs(site, settings).errors.length, model.checkInputs(site, settings).errors.join(' '));
const req = model.buildRequest(site, settings, 'Test code');
ok('request: site', req.site.turbines.length === 40 && req.site.landfall.lat === 54.69 && req.site.exclusions.length === 1 && !req.site.substations.length);
ok('request: optional fields stay out', !('s_sc_max_mva' in req.grid) && !('sn_mva' in req.turbine) && !('export_voltages' in req.options) && !('sea_km' in req.site));
ok('request: numbers and names', req.options.array_voltages[0] === 66 && req.options.sea_materials[1] === 'aluminium' && req.frequency === 50 && !('frequency' in req.grid));
ok('request: grid code', req.grid_code.pq.q_min_pu[0] === -0.33 && req.grid_code.uq.u_pu[1] === 1.1 && req.grid_code.frt.duration_s === 0.15 && req.grid_code.name === 'Test code');
ok('request: wind apart from economics', req.wind.mean_ms === 9.5 && !('mean_ms' in req.economics) && req.economics.years === 30);
ok('settings: unknown and wrong values are dropped', (() => {
    const m = model.mergeSettings({ grid: { kv: 'x', rx: 0.2, evil: 1 }, options: { array_voltages: '66', topology: 'ringed' }, code: { pq: [[1, 0, 0]] } });
    return m.grid.kv === 400 && m.grid.rx === 0.2 && !('evil' in m.grid) && Array.isArray(m.options.array_voltages) && m.options.topology === 'ringed' && m.code.pq.length === 1;
})());
settings.code.uq[0] = [0.9, 1, 0];
ok('Q min above Q max is refused', model.checkInputs(site, settings).errors.some((e) => e.includes('U-Q')));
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
    const size = { trafo: [72, 108], grid: [58, 58], gen: [58, 58], reactor: [28, 56], capacitor: [50, 75], statcom: [50, 84] };
    for (const network of JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/owf-design-networks.json'), 'utf8'))) {
        const plan = layoutDesign(network, size);
        const label = network.name;
        const box = new Map(plan.vertices.map((v) => [v.name, v]));
        const elements = Object.values(network.elements);
        ok(`${label}: every element once`, plan.vertices.length + plan.lines.length === elements.length && box.size === plan.vertices.length);
        const list = plan.vertices;
        const clash = [];
        list.forEach((a, i) => list.slice(i + 1).forEach((b) => {
            if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) clash.push(`${a.name}/${b.name}`);
        }));
        ok(`${label}: no elements on top of each other`, !clash.length, clash.slice(0, 4).join(' '));
        elements.forEach((e) => {
            const leads = plan.leads.filter((l) => l.from === e.name).map((l) => l.to).join();
            const line = plan.lines.find((l) => l.name === e.name);
            const want = e.hv_bus ? `${e.hv_bus},${e.lv_bus}` : e.bus || '';
            ok(`${label}: ${e.name} is connected`, line ? line.from === e.busFrom && line.to === e.busTo : leads === want, leads);
        });
        ok(`${label}: connections on the busbars`, plan.leads.every((l) => l.entryX >= 0 && l.entryX <= 1) &&
            plan.lines.every((l) => [...l.exit, ...l.entry].every((v) => v >= 0 && v <= 1)));
        // a lead meets its busbar straight above or below the symbol, or after its last bend
        plan.leads.forEach((l) => {
            const [v, b] = [box.get(l.from), box.get(l.to)];
            const x = l.points.length ? l.points[l.points.length - 1][0] : v.x + v.w / 2;
            near(`${label}: lead of ${l.from}`, b.x + b.w * l.entryX, x, 0.01);
            const above = (l.points.length ? l.points[0][1] : v.y + v.h / 2) > b.y;
            ok(`${label}: ${l.from} leaves towards ${l.to}`, l.points.length || (l.top !== !!v.turned) === above);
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
    const site = model.exampleSite();
    const settings = model.mergeSettings({});
    settings.code.pq = [[0, 0, 0], [1, -0.33, 0.33]];
    settings.code.uq = [[0.9, 0, 0.33], [1.1, -0.33, 0]];
    const inputs = model.inputRows(site, settings, 'Test code');
    ok('report: input rows', inputs.length > 60 && inputs.every((r) => r.length === 4 && r.every((v) => v !== undefined && !/undefined|\[object/.test(String(v)))));
    const book = await report.buildDesignWorkbook(result, inputs, new Date(2026, 0, 2)).bytes();
    ok('report: workbook', book.length > 10000 && book[0] === 0x50 && book[1] === 0x4b, book.length);
    const overlay = model.resultOverlay(result, site);
    ok('map: array cables and routes', overlay.array.length === result.layout.sections.length && overlay.routes.length === result.routes.length);

    console.log(failed ? `${failed} check(s) failed` : 'Offshore wind farm design: all checks passed');
    process.exit(failed ? 1 : 0);
})();
