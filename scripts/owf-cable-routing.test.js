// Cable routes from public data (cableRouting.js). Run: node scripts/owf-cable-routing.test.js
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { pathToFileURL } = require('url');

const root = path.join(__dirname, '../src/main/webapp');
const js = path.join(root, 'js/electrisim');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'owf-route-'));
let failed = 0;
const ok = (name, good, detail = '') => { if (!good) failed++; console.log(`${good ? 'ok  ' : 'FAIL'} ${name}${detail ? `: ${detail}` : ''}`); };

(async () => {
    fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}');
    for (const f of ['map/mapUtils.js', 'owfDesign/cableRouting.js', 'owfDesign/cableRouteData.js']) {
        fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
        fs.writeFileSync(path.join(dir, f), fs.readFileSync(path.join(js, f), 'utf8').replace(/\.js\?v=\w+/g, '.js'));
    }
    const load = (f) => import(pathToFileURL(path.join(dir, f)));
    const r = await load('owfDesign/cableRouting.js');
    const m = await load('owfDesign/cableRouteData.js');
    const land = new Uint8Array(zlib.gunzipSync(fs.readFileSync(path.join(root, 'data/coast-pl.bin'))));
    ok('land grid has the size of the table', land.length === m.GRID.rows * m.GRID.cols);
    const data = r.readRouteData(m, land);
    ok('no name of the TSO in the data', !/\bPSE\b/.test(fs.readFileSync(path.join(js, 'owfDesign/cableRouteData.js'), 'utf8')));
    ok('Choczewo is on land, the open sea is sea', (r.groundAt(data, 54.7713, 17.912) & 7) > 0 && r.groundAt(data, 55.2, 17) === 0);

    const show = (p) => p.routes.map((x) => `${x.use} ${x.facts.km.toFixed(1)} km${x.use === 'sea' ? ` (${x.facts.corridor.toFixed(1)} in corridors, ${x.facts.farm.toFixed(1)} other farms)` : ` (forest ${x.facts.forest.toFixed(1)}, built ${x.facts.built.toFixed(1)}, Natura ${x.facts.natura.toFixed(1)}, strict ${x.facts.strict.toFixed(1)}, lines ${x.facts.lines})`}`).join('; ');
    const timed = (site) => { const t = Date.now(); const p = r.proposeRoutes(data, site); p.ms = Date.now() - t; return p; };

    // farm PZP_44 north of Ustka with two substations
    const two = [{ id: 'a', name: 'OSS 1', lat: 55.07, lng: 16.62 }, { id: 'b', name: 'OSS 2', lat: 55.03, lng: 16.45 }];
    const a = timed({ stations: two, landfall: null, onshore: null, grid: null, gridKv: 400 });
    console.log('    ', a.landfall.name, '|', a.grid.name, '|', a.onshore, '|', show(a), `| ${a.ms} ms`);
    ok('farm north of Ustka lands near Ustka', a.landfall.lat < 54.59 && a.landfall.lng < 16.9);
    ok('grid connection near Slupsk', a.grid.lng > 16.8 && a.grid.lng < 17 && a.grid.lat < 54.55, a.grid.name);
    const [s1] = a.routes;
    ok('submarine cable mostly in corridors', s1.facts.corridor > 0.75 * s1.facts.km, `${(100 * s1.facts.corridor / s1.facts.km).toFixed(0)} %`);
    ok('one route per offshore substation', a.routes.filter((x) => x.use === 'sea').length === 2);
    ok('routes begin and end at the elements', a.routes.every((x) => {
        const from = x.use === 'sea' ? two.find((s) => s.id === x.station) : x.use === 'land' ? a.landfall : a.onshore;
        const to = x.use === 'sea' ? a.landfall : x.use === 'land' ? a.onshore : a.grid;
        const near = (p, q) => Math.abs(p[0] - q.lat) < 1e-5 && Math.abs(p[1] - q.lng) < 1e-5;
        return near(x.coords[0], from) && near(x.coords[x.coords.length - 1], to);
    }));
    ok('few enough points to edit', a.routes.every((x) => x.coords.length <= 60), a.routes.map((x) => x.coords.length).join(', '));
    ok('onshore substation on open ground', (r.groundAt(data, a.onshore.lat, a.onshore.lng) & 15) === 1);
    ok('fast enough', a.ms < 25000, `${a.ms} ms`);

    // farm of Baltic Power: lands near Choczewo
    const b = timed({ stations: [{ id: 'a', name: 'OSS 1', lat: 55.04, lng: 17.95 }], landfall: null, onshore: null, grid: null, gridKv: 400 });
    console.log('    ', b.landfall.name, '|', b.grid.name, '|', b.onshore, '|', show(b), `| ${b.ms} ms`);
    ok('farm north of Choczewo connects to Choczewo', /Choczewo|Biebrowo/.test(b.grid.name) && b.landfall.lng > 17.8 && b.landfall.lng < 17.95, b.grid.name);

    // compared with cables that are really built or planned (OpenStreetMap)
    [['Bałtyk II and III', { lat: 54.5779791, lng: 16.8064961 }, { lat: 54.5400879, lng: 16.8635626 }, 6.6], ['Baltic Power', { lat: 54.8202842, lng: 17.8878431 }, { lat: 54.7756046, lng: 17.9146034 }, null]].forEach(([name, from, to]) => {
        const p = timed({ stations: [{ id: 'a', lat: from.lat + 0.15, lng: from.lng }], landfall: from, onshore: to, grid: null });
        const route = p.routes.find((x) => x.use === 'land');
        const real = data.lines.filter((l) => l.cable).map((l) => l.coords).filter((c) => [c[0], c[c.length - 1]].some((q) => Math.abs(q[0] - from.lat) < 0.003 && Math.abs(q[1] - from.lng) < 0.003) && c.every((q) => q[0] < from.lat + 0.003));
        const km = real.length ? r.lengthKm(real[0]) : 0;
        const off = real.length ? Math.max(...route.coords.map(([x, y]) => Math.min(...real[0].map((q) => Math.hypot((q[0] - x) * 111.2, (q[1] - y) * 64.5))))) : 99;
        ok(`land route like the real one of ${name}`, km > 0 && Math.abs(route.facts.km - km) < 0.3 * km && off < 2.5, `${route.facts.km.toFixed(1)} km, real ${km.toFixed(1)} km, at most ${off.toFixed(1)} km apart`);
    });

    // an existing corridor chosen by the user: Baltica 3 with its landfall, first only at sea, then with the part on land
    const farm = [{ id: 'a', name: 'OSS 1', lat: 55.05, lng: 17.33 }, { id: 'b', name: 'OSS 2', lat: 55.05, lng: 17.47 }];
    const list = r.corridorChoices(data, farm[1]);
    const pick = (name) => list.find((g) => g.name === name);
    ok('corridors to choose from: every project once, the nearest first', list.length >= 12 && new Set(list.map((g) => g.name)).size === list.length && list.every((g, i) => !i || g.km >= list[i - 1].km) && ['Baltica 2', 'Baltica 3'].includes(list[0].name),
        list.map((g) => g.name).join(', '));
    ok('every corridor of a project has a landfall', list.every((g) => g.landfalls.length > 0), list.filter((g) => !g.landfalls.length).map((g) => g.name).join());
    ok('a corridor shared by two projects belongs to both', pick('Bałtyk II').pieces.some((c) => c.name === 'Bałtyk II and III') && pick('Bałtyk III').pieces.some((c) => c.name === 'Bałtyk II and III') && !pick('Bałtyk I').pieces.some((c) => c.name !== 'Bałtyk I'));
    const c3 = timed({ stations: farm, corridor: pick('Baltica 3'), part: 'sea' });
    ok('cables follow the corridor of Baltica 3', c3.routes.length === 2 && c3.routes.every((x) => x.use === 'sea' && x.facts.chosen > 0.85 * x.facts.km), c3.routes.map((x) => `${x.facts.chosen.toFixed(0)} of ${x.facts.km.toFixed(0)} km`).join(', '));
    ok('up to its landfall, nothing on land yet', /Baltica 3/.test(c3.landfall.name) && !c3.onshore && !c3.grid);
    const power = r.proposeRoutes(data, { stations: farm, corridor: pick('Baltic Power'), part: 'sea' });
    ok('another corridor gives another way', /Baltic Power/.test(power.landfall.name) && power.routes.every((x) => x.facts.chosen > 0.5 * x.facts.km), power.routes.map((x) => `${x.facts.chosen.toFixed(0)} of ${x.facts.km.toFixed(0)} km`).join(', '));
    const whole = r.proposeRoutes(data, { stations: farm, corridor: pick('Baltica 3'), landfall: c3.landfall, gridKv: 400 });
    ok('then the part on land', whole.onshore && whole.grid && ['sea', 'sea', 'land', 'grid'].join() === whole.routes.map((x) => x.use).join() && whole.routes[0].facts.chosen > 0.85 * whole.routes[0].facts.km);
    const here = r.corridorsAt(data, 54.95, 17.55, list);
    ok('a click finds the corridors that lie on top of each other', ['Baltica 2', 'Baltica 3'].every((n) => here.some((g) => g.name === n)) && here.some((g) => !g.permit), here.map((g) => g.name).join(', '));
    ok('a corridor is found again by its key', here.every((g) => r.choiceOf(data, g.key, list).name === g.name) && r.choiceOf(data, null, list) === null);

    // exclusion zone in the way, and a site elsewhere
    const zone = [[54.75, 16.7], [54.75, 17.05], [54.8, 17.05], [54.8, 16.7]];
    const z = timed({ stations: [two[0]], landfall: a.landfall, onshore: a.onshore, grid: a.grid, zones: [zone] });
    const crossing = z.routes[0].coords.slice(1).some((p, i) => { const q = z.routes[0].coords[i]; return Array.from({ length: 50 }, (_, k) => [0, 1].map((x) => q[x] + (p[x] - q[x]) * k / 50)).some(([x, y]) => x > 54.753 && x < 54.797 && y > 16.705 && y < 17.045); });
    ok('goes around an exclusion zone', !crossing && z.routes[0].facts.km > s1.facts.km, `${z.routes[0].facts.km.toFixed(1)} km instead of ${s1.facts.km.toFixed(1)}`);
    ok('given places are kept', z.landfall === a.landfall && z.onshore === a.onshore && z.places.onshore.length === 0);
    let text = '';
    try { r.proposeRoutes(data, { stations: [{ id: 'a', lat: 51.7, lng: 2.8 }] }); } catch (err) { text = err.message; }
    ok('says that the data are for Poland', /Polish coast only/.test(text));
    fs.rmSync(dir, { recursive: true, force: true });
    console.log(failed ? `${failed} FAILED` : 'all passed');
    process.exit(failed ? 1 : 0);
})();
