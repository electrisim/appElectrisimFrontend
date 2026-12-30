// Routes on land over the plots of the land register (plotRouting.js), with a made-up register. Run: node scripts/owf-plot-routing.test.js
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { pathToFileURL } = require('url');

const root = path.join(__dirname, '../src/main/webapp');
const js = path.join(root, 'js/electrisim');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'owf-plots-'));
let failed = 0;
const ok = (name, good, detail = '') => { if (!good) failed++; console.log(`${good ? 'ok  ' : 'FAIL'} ${name}${detail ? `: ${detail}` : ''}`); };

// a chessboard of plots south of Choczewo (open ground), 0.002 x 0.0035 degrees each (about 220 m)
const SIZE = [0.002, 0.0035];
const ORIGIN = [54.60, 17.85];
const plotAt = (r, c, more = {}) => {
    const [a, b] = [ORIGIN[0] + r * SIZE[0], ORIGIN[1] + c * SIZE[1]];
    return {
        type: 'Feature', properties: { ID_DZIALKI: `221504_2.0099.${r}/${c}`, NUMER_DZIALKI: `${r}/${c}`, NAZWA_OBREBU: 'Test', NAZWA_GMINY: 'Commune', KLASOUZYTKI_EGIB: 'RIVa', GRUPA_REJESTROWA: '7', ...more },
        geometry: { type: 'Polygon', coordinates: [[[b, a], [b + SIZE[1], a], [b + SIZE[1], a + SIZE[0]], [b, a + SIZE[0]], [b, a]]] }
    };
};
const house = (lat, lng, kind = 'm') => ({ type: 'Feature', properties: { ID_BUDYNKU: `${lat}/${lng}`, RODZAJ: kind }, geometry: { type: 'Polygon', coordinates: [[[lng, lat], [lng + 0.0002, lat], [lng + 0.0002, lat + 0.0001], [lng, lat + 0.0001], [lng, lat]]] } });

(async () => {
    fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}');
    for (const f of ['map/mapUtils.js', 'owfDesign/cableRouting.js', 'owfDesign/cableRouteData.js', 'owfDesign/plotRouting.js', 'owfDesign/plotSites.js']) {
        fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
        fs.writeFileSync(path.join(dir, f), fs.readFileSync(path.join(js, f), 'utf8').replace(/\.js\?v=\w+/g, '.js'));
    }
    const load = (f, n) => import(`${pathToFileURL(path.join(dir, f))}?${n}`);
    const r = await load('owfDesign/cableRouting.js', 0);
    const utils = await load('map/mapUtils.js', 0);
    const m = await load('owfDesign/cableRouteData.js', 0);
    const land = new Uint8Array(zlib.gunzipSync(fs.readFileSync(path.join(root, 'data/coast-pl.bin'))));
    const open = land.map((v) => ((v & 7) ? 1 : v));           // open ground everywhere, so that only the plots decide
    const data = r.readRouteData(m, open);
    const raw = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root, 'data/permits-pl.bin'))));
    const none = { date: '', housesSince: '', projects: [['Cable 220 kV', 'line', '2024'], ['Substation 400/110 kV', 'station', '2023']], power: {}, solar: {}, houses: {} };
    const [from, to] = [{ lat: 54.601, lng: 17.8545 }, { lat: 54.601, lng: 17.9 }];      // west to east through row 0
    const cable = { overhead: false, kv: 220, circuits: 2, spacingM: 5 };
    let n = 0;
    let asked = 0;
    /** One route; change(r, c) gives other properties of a plot. */
    const route = async ({ change = () => ({}), houses = [], permits = {}, line = cable, rows = 9, ...more } = {}) => {
        const p = await load('owfDesign/plotRouting.js', ++n);      // a fresh module: it keeps the answers of the register
        const plots = [];
        for (let i = -rows; i <= rows; i++) for (let c = -4; c < 20; c++) plots.push(plotAt(i, c, change(i, c)));
        asked = 0;
        global.fetch = async (url) => {
            asked++;
            const q = new URL(url).searchParams;
            const [s, w, no, e] = q.get('BBOX').split(',').map(Number);
            const inside = (f) => f.geometry.coordinates[0].some(([x, y]) => y >= s - SIZE[0] && y <= no + SIZE[0] && x >= w - SIZE[1] && x <= e + SIZE[1]);
            return { ok: true, json: async () => ({ features: (q.get('TYPENAMES') === 'ms:dzialki' ? plots : houses).filter(inside) }) };
        };
        const found = await p.routeOverPlots(data, p.readPermits({ ...none, ...permits }), { from, to, line, ...more });
        return { p, ...found, rowsUsed: new Set(found.facts.plots.map((x) => Number(x.number.split('/')[0]))) };
    };

    const plain = await route();
    ok('open ground: the straight way', plain.facts.km < 1.01 * r.lengthKm([[from.lat, from.lng], [to.lat, to.lng]]), `${plain.facts.km.toFixed(2)} km`);
    ok('the lengths on the plots add up', Math.abs(plain.facts.plots.reduce((s, x) => s + x.km, 0) - plain.facts.km) < 0.02);
    ok('the plots are private arable land', plain.facts.plots.every((x) => x.public === false && x.use === 'arable land' && x.owner === 'Private person'));
    ok('about 1 km² for every request', asked > 4 && asked < 60, String(asked));

    const forest = await route({ change: (i, c) => (i === 0 && c > 3 && c < 12 ? { KLASOUZYTKI_EGIB: 'LsV' } : {}) });
    const km = (f, use) => f.facts.plots.filter((x) => x.use === use).reduce((s, x) => s + x.km, 0);
    ok('goes around a forest', km(forest, 'forest') < 0.15 && forest.facts.km > plain.facts.km, `${km(forest, 'forest').toFixed(2)} km of forest, ${forest.facts.km.toFixed(2)} km`);

    const state = await route({ change: (i) => (i === 1 ? { GRUPA_REJESTROWA: '1' } : {}) });
    ok('prefers public land beside the way', state.facts.plots.filter((x) => x.public).reduce((s, x) => s + x.km, 0) > 0.6 * state.facts.km);

    const near = [house(54.60095, 17.876), house(54.60095, 17.8815)];
    const homes = await route({ houses: near });
    ok('a cable keeps its strip away from houses', homes.facts.houseM >= 8, `${homes.facts.houseM} m`);
    const tower = { overhead: true, kv: 400, circuits: 2 };
    const over = await route({ houses: near, line: tower });
    ok('an overhead line keeps its lane free of houses', over.facts.houseM >= 34 && over.facts.laneM === 70, `${over.facts.houseM} m, lane ${over.facts.laneM} m`);
    const four = await route({ houses: near, line: { overhead: true, kv: 220, circuits: 4 } });
    ok('four circuits need two tower lines', four.facts.laneM === 100 && four.facts.houseM >= 49, `${four.facts.houseM} m`);

    const region = '221504_2.0099';
    const permitted = await route({ permits: { power: { [region]: Object.fromEntries(Array.from({ length: 24 }, (_, c) => [`1/${c - 4}`, [0]])) } } });
    ok('follows plots with a permit for a cable', permitted.facts.plots.filter((x) => x.power.length).reduce((s, x) => s + x.km, 0) > 0.6 * permitted.facts.km);
    ok('names the permit', permitted.p.plotSummary(permitted.facts).projects.join() === 'Cable 220 kV (2024)');
    const building = await route({ permits: { houses: { [region]: Array.from({ length: 8 }, (_, c) => `0/${c + 3}`).join(' ') } } });
    ok('avoids plots with a permit for new houses', building.facts.plots.filter((x) => x.houses).reduce((s, x) => s + x.km, 0) < 0.1);
    const sun = await route({ permits: { solar: { [region]: Array.from({ length: 8 }, (_, c) => `0/${c + 3}`).join(' ') } } });
    ok('avoids a solar farm', sun.facts.plots.filter((x) => x.solar).reduce((s, x) => s + x.km, 0) < 0.1);

    const wall = [[54.5995, 17.87], [54.604, 17.87], [54.604, 17.872], [54.5995, 17.872]];
    const zone = await route({ zones: [wall] });
    ok('goes around an exclusion zone', !zone.coords.some(([a, b]) => r.inPolygon(a, b, wall)) && Math.max(...zone.coords.map((x) => x[0])) > 54.604 - 0.0002 || Math.min(...zone.coords.map((x) => x[0])) < 54.5996);

    const unknown = await route({ change: () => ({ GRUPA_REJESTROWA: '', KLASOUZYTKI_EGIB: '' }) });
    ok('a county without owners and land use', unknown.facts.plots.every((x) => x.public === null) && unknown.notes.some((x) => /does not publish/.test(x)));

    const drawn = [[from.lat, from.lng], [54.6055, 17.875], [to.lat, to.lng]];
    const own = await route({ keep: drawn });
    ok('a route of the user stays as it is', own.coords === drawn && own.rowsUsed.has(2) && own.facts.plots.length > 10);

    const { p } = plain;
    ok('land use of a plot with several', p.useAt(['R', 'Ls'], 2) === 'Ls' && p.useAt(['R', 'Ls'], 1) === 'R' && p.useAt(['B', 'R'], 3) === 'B' && p.useAt([], 2) === 'Ls' && p.usesOf('RIVb,W-ŁIV,Lzr-PsV,dr').join() === 'R,W,Lzr,dr');
    ok('owner groups', p.ownerOf('1')[1] === true && p.ownerOf('7,15')[1] === false && p.ownerOf('') === null);
    const csv = p.plotsCsv([{ name: 'Route; one', plots: own.facts.plots }]).split('\r\n');
    ok('list of plots as CSV', csv.length === own.facts.plots.length + 2 && csv[1].startsWith('"Route; one";221504_2.0099.'));
    ok('a moved route is another one', utils.lineKey(drawn) !== utils.lineKey([...drawn.slice(0, 2), [54.602, 17.9]]) && utils.lineKey(drawn) === utils.lineKey(JSON.parse(JSON.stringify(drawn))));

    // the real permits: the export cables of the wind farms near Choczewo
    const real = p.readPermits(raw);
    const at = real.of('221504_2.0016.322');
    ok('permits of the export cables near Choczewo', at.power.some((x) => /Baltica-2/.test(x.name) && x.kind === 'line'), at.power.map((x) => x.name.slice(0, 60)).join(' | '));
    ok('no name of the TSO and no person in the permits', !/\bPSE\b/.test(JSON.stringify(raw.projects)) && Object.keys(raw).sort().join() === 'date,houses,housesSince,power,projects,solar');

    // ---- plots for the onshore substation
    const sites = await load('owfDesign/plotSites.js', 0);
    ok('usual area of a substation', sites.usualArea(1000) === 6 && sites.usualArea(100) === 2);
    const square = [[[54.6, 17.85], [54.6, 17.85 + 0.3 / 64.483], [54.6 + 0.3 / 111.2, 17.85 + 0.3 / 64.483], [54.6 + 0.3 / 111.2, 17.85], [54.6, 17.85]]];      // 300 m x 300 m
    ok('hectares of a plot', Math.abs(sites.hectares([square]) - 9) < 0.02, sites.hectares([square]).toFixed(3));
    const middle = sites.bestPlace([square]);
    ok('the substation goes to the middle of a square plot', Math.abs(middle.freeM - 150) <= 3 && Math.abs(middle.lat - 54.60135) < 1e-4, JSON.stringify(middle));
    const barn = { polygons: [[[[54.6012, 17.8521], [54.6012, 17.8526], [54.6015, 17.8526], [54.6015, 17.8521], [54.6012, 17.8521]]]] };
    const beside = sites.bestPlace([square], [barn]);
    ok('beside a building on it', beside.freeM > 60 && beside.freeM < 110, JSON.stringify(beside));
    const ell = [[[54.6, 17.85], [54.6, 17.858], [54.6005, 17.858], [54.6005, 17.8505], [54.606, 17.8505], [54.606, 17.85], [54.6, 17.85]]];
    const bent = sites.bestPlace([ell]);
    ok('on the plot also when it is bent', r.inPolygon(bent.lat, bent.lng, ell[0]) && bent.freeM > 15 && bent.freeM < 45, JSON.stringify(bent));

    const wide = (i, c, more = {}) => { const f = plotAt(i, c, more); f.geometry.coordinates[0] = f.geometry.coordinates[0].map(([x, y]) => [ORIGIN[1] + (x - ORIGIN[1]) * 1.4, ORIGIN[0] + (y - ORIGIN[0]) * 1.6]); return f; };    // about 350 m x 316 m, 11 ha
    const near2 = { lat: 54.601, lng: 17.86 };
    const kinds = { '0/3': { GRUPA_REJESTROWA: '1' }, '0/4': { KLASOUZYTKI_EGIB: 'LsV' }, '1/3': {}, '1/4': {}, '-1/3': { KLASOUZYTKI_EGIB: 'B' } };
    const all = [];
    for (let i = -8; i < 9; i++) for (let c = -8; c < 14; c++) all.push(wide(i, c, kinds[`${i}/${c}`] || {}));
    const homes2 = [house(ORIGIN[0] + 1.5 * SIZE[0] * 1.6, ORIGIN[1] + 4.5 * SIZE[1] * 1.4)];
    global.fetch = async (url) => ({ ok: true, json: async () => ({ features: new URL(url).searchParams.get('TYPENAMES') === 'ms:dzialki' ? all : homes2 }) });
    const real2 = p.readPermits({ ...none, power: { '221504_2.0099': { '1/3': [1] } } });
    const found = await sites.suggestPlots(data, real2, { grid: near2, landfall: null, ha: 6 });
    const idsOf = found.plots.map((x) => x.number);
    ok('plots are suggested', found.plots.length === 8 && found.plots.every((x) => x.ha >= 6 && x.use === 'arable land' && x.at.lat && r.inPolygon(x.at.lat, x.at.lng, x.polygons[0][0])), idsOf.join(' '));
    ok('no forest, housing or plot of another substation', !['0/4', '-1/3', '1/3'].some((n2) => idsOf.includes(n2)));
    ok('a large area leaves none', (await sites.suggestPlots(data, real2, { grid: near2, ha: 60 })).plots.length === 0);
    const info = (n2) => sites.plotInfo({ ...found.plots[0], id: `221504_2.0099.${n2}`, uses: ['R'], owner: '7', polygons: found.plots[0].polygons }, { buildings: [], permits: real2, data });
    ok('what speaks against a plot', sites.concerns(info('5/5'), 6).length === 0 && sites.concerns(info('1/3'), 6).join() === 'permit for the substation of another project' && /^only/.test(sites.concerns(info('5/5'), 40)[0]), sites.concerns(info('5/5'), 40).join('; '));
    ok('kept with the site', Object.keys(sites.keptPlot(info('5/5'))).includes('outline') && !('polygons' in sites.keptPlot(info('5/5'))));

    // an area the user draws: half on each of two plots
    const box = [[ORIGIN[0] + 0.2 * SIZE[0], ORIGIN[1] + 0.5 * SIZE[1]], [ORIGIN[0] + 0.8 * SIZE[0], ORIGIN[1] + 0.5 * SIZE[1]], [ORIGIN[0] + 0.8 * SIZE[0], ORIGIN[1] + 1.5 * SIZE[1]], [ORIGIN[0] + 0.2 * SIZE[0], ORIGIN[1] + 1.5 * SIZE[1]]];
    const list = [[0, 0, { GRUPA_REJESTROWA: '1' }], [0, 1, {}], [0, 2, {}]].map(([i, c, more]) => { const { properties: q, geometry } = plotAt(i, c, more); return { id: q.ID_DZIALKI, number: q.NUMER_DZIALKI, region: q.NAZWA_OBREBU, commune: q.NAZWA_GMINY, uses: ['R'], owner: q.GRUPA_REJESTROWA, polygons: [geometry.coordinates.map((ring) => ring.map(([x, y]) => [y, x]))] }; });
    const ownSite = sites.drawnSite(box, { found: { plots: list, buildings: [] }, permits: p.readPermits({ ...none, houses: { '221504_2.0099': '0/1' } }), data });
    ok('a drawn area', ownSite.drawn && Math.abs(ownSite.ha - 133.44 * 225.7 / 10000) < 0.05 && r.inPolygon(ownSite.at.lat, ownSite.at.lng, ownSite.polygons[0][0]), `${ownSite.ha} ha`);
    ok('the plots under it with their share', ownSite.covers.map((x) => x.number).join() === '0/0,0/1' && ownSite.covers.every((x) => Math.abs(x.ha - ownSite.ha / 2) < 0.12) && ownSite.houses && ownSite.public === false, JSON.stringify(ownSite.covers.map((x) => [x.number, x.ha, x.owner])));
    ok('what speaks against it', /^only/.test(sites.concerns(ownSite, 6)[0]) && sites.concerns(ownSite, 6).includes('permit for new houses'), sites.concerns(ownSite, 6).join('; '));
    const kept = sites.keptPlot(ownSite);
    ok('a drawn area is kept with the site', kept.drawn && kept.covers.length === 2 && kept.outline.length === 5 && sites.plotTitle(kept) === 'the area you drew');
    const alone = sites.drawnSite(box);
    ok('without a land register', alone.ha === ownSite.ha && alone.covers.length === 0 && sites.concerns(alone, 1).length === 0, sites.concerns(alone, 1).join('; '));
    ok('plots only within the distance asked for', (await sites.suggestPlots(data, real2, { grid: near2, ha: 6, reach: 0.6 })).plots.every((x) => x.gridKm <= 0.8));

    global.fetch = async () => ({ ok: false, status: 503 });
    const down = await load('owfDesign/plotRouting.js', 'down');
    let message = '';
    const began = Date.now();
    try { await down.routeOverPlots(data, real, { from, to, line: cable }); } catch (err) { ({ message } = err); }
    ok('says when the register does not answer', /^Land register: 503/.test(message), `${message}, ${Date.now() - began} ms`);
    console.log(failed ? `${failed} failed` : 'All plot routing checks passed');
    process.exit(failed ? 1 : 0);
})();
