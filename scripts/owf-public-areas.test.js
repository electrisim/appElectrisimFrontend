/**
 * Public offshore wind farm areas (js/electrisim/owfDesign/publicAreas.js and the copy of the data): the data can be read,
 * the outlines are sound, the search works, and an area becomes shapes the design accepts.
 * Run: node scripts/owf-public-areas.test.js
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
const strip = (src) => src.replace(/^import [^;]*;\r?\n/gm, '').replace(/^export /gm, '');
const names = (src) => [...src.matchAll(/^export (?:async )?(?:const|function|class) (\w+)/gm)].map((m) => m[1]);
const load = (file, scope = {}) => {
    const src = js(file);
    return new Function(...Object.keys(scope), `${strip(src)}\nreturn { ${names(src).join(', ')} };`)(...Object.values(scope));
};
const utils = load('map/mapUtils.js');
const lib = load('owfDesign/publicAreas.js', utils);
const data = load('owfDesign/publicAreasData.js');
const areas = lib.readAreas(data.ROWS, data.SCALE);

ok('date of the copy', /^20\d\d-\d\d-\d\d$/.test(data.DOWNLOADED));
ok('number of areas', areas.length > 400, areas.length);
ok('European and US areas', new Set(areas.map((a) => a.source)).size === 2);
ok('every source has a credit', areas.every((a) => lib.SOURCES[a.source]?.short));
const rings = areas.flatMap((a) => a.polygons.flat());
ok('outlines have 3 to 400 corners', rings.every((r) => r.length >= 3 && r.length <= 400));
ok('coordinates are at sea off Europe or the USA', rings.flat().every(([lat, lng]) => lat > 20 && lat < 75 && lng > -130 && lng < 40));
ok('no dismantled wind farms', !areas.some((a) => a.status === 'Dismantled'));
ok('no cable corridors among the US leases', !areas.some((a) => /0506/.test(a.name)));
ok('names are plain text', areas.every((a) => a.name && !/[<>]/.test(a.name)));

const horns = lib.findAreas(areas, { search: 'horns rev i', country: 'Denmark' }).find((a) => a.name === 'Horns Rev I');
ok('Horns Rev I: 160 MW, 19.6 km² published', horns && horns.mw === 160 && Math.abs(horns.km2 - 19.62) < 0.3, horns && horns.km2);
const vineyard = lib.findAreas(areas, { search: 'vineyard wind 1' })[0];
ok('Vineyard Wind 1: 65,296 acres published', vineyard && Math.abs(vineyard.km2 / (65296 * 0.00404686) - 1) < 0.02, vineyard && vineyard.km2);
ok('search ignores accents', lib.findAreas(areas, { search: 'samso' }).some((a) => a.name === 'Samsø'));
ok('search with a country', lib.findAreas(areas, { search: 'poland' }).length >= 5);
ok('filters combine', lib.findAreas(areas, { country: 'Belgium', status: 'Production' }).every((a) => a.country === 'Belgium' && a.status === 'Production'));
ok('counts of the filter', lib.valuesOf(areas, 'country').reduce((s, [, n]) => s + n, 0) === areas.length);

const used = lib.shapesToUse(horns, 2);
ok('turbines from the published power', !used.estimated && used.areas.reduce((s, a) => s + a.turbineCount, 0) === 80);
const lease = lib.shapesToUse(vineyard, 15);
ok('turbines from the size when no power is published', lease.estimated && Math.abs(lease.areas.reduce((s, a) => s + a.turbineCount, 0) - vineyard.km2 * 5 / 15) <= 1);
const several = areas.find((a) => a.polygons.length > 1);
ok('one shape per part', lib.shapesToUse(several, 10).areas.length === several.polygons.length);
const holed = areas.find((a) => a.polygons.some((p) => p.length > 1));
ok('openings become exclusion zones', holed && lib.shapesToUse(holed, 10).holes.length > 0);
let short = 0;
const sample = areas.filter((a) => a.mw && a.km2 > 20).slice(0, 80);
sample.forEach((a) => {
    const s = lib.shapesToUse(a, 15).areas[0];
    const got = utils.placeTurbinesInPolygon(s.coords, s.turbineCount, s.minDistanceKm, {}).length;
    if (got < 0.8 * s.turbineCount) short++;
});
ok('the proposed number of turbines fits', short <= sample.length * 0.1, `${short} of ${sample.length}`);

if (failed) process.exit(1);
console.log(`owf public areas: all checks passed (${areas.length} areas)`);
