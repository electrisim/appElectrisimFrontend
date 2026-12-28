/**
 * Microgrid Design: the public data of the communes, the search, the values a commune starts with, the request and its
 * checks, the tables and the Excel report, and the single line diagram of a design.
 * The fixture is a design of the commune Lesznowola as the server returns it (samples/test_microgrid_design.py of the backend).
 * Run: node scripts/microgrid-design.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { pathToFileURL } = require('url');
const WEBAPP = path.join(__dirname, '../src/main/webapp');
const load = (name) => import(pathToFileURL(path.join(WEBAPP, 'js/electrisim/microgrid', name)));
const json = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

(async () => {
    const d = await load('communeData.js');
    const m = await load('designModel.js');

    // ---- the data of all communes
    const list = d.readList(json(path.join(WEBAPP, 'data/microgrid/communes.json')));
    const kinds = (k) => list.communes.filter((c) => c.kind === k).length;
    assert.strictEqual(list.communes.length, 2479, 'every commune of Poland');
    assert.strictEqual(list.regions.length, 16);
    assert(Math.abs(kinds('urban') - 302) < 20 && Math.abs(kinds('rural') - 1459) < 20, 'towns and rural communes as in the register');
    const residents = list.communes.reduce((a, c) => a + c.residents, 0);
    assert(residents > 36e6 && residents < 39.5e6, `${residents} residents`);
    const solar = list.communes.reduce((a, c) => a + c.residents * list.smallSolarKw[c.kind], 0) / 1e6;
    assert(Math.abs(solar - 13.1) < 0.05, `small solar of Poland: ${solar} GW`);
    let gwh = 0;
    list.regions.forEach((r) => {
        const file = json(path.join(WEBAPP, `data/microgrid/${r.file}.json`));
        const own = list.communes.filter((c) => c.region === r.name);
        assert.strictEqual(Object.keys(file).length, own.length, `${r.name}: details of every commune`);
        own.forEach((c) => {
            const s = m.communeSettings(c, file[c.id], list.smallSolarKw);
            gwh += s.demand.homes * s.demand.kwh_home / 1e6;
            assert(s.places.length > 0 && file[c.id].outline.length > 0, `${c.name} has places and an outline`);
            assert(Object.values(s.demand).every((v) => typeof v !== 'number' || Number.isFinite(v)), `${c.name}: demand`);
        });
    });
    assert(Math.abs(gwh - 30728) < 1800, `households of Poland: ${gwh} GWh, GUS 2025: 30 728 GWh`);

    // ---- search
    const names = (q, region) => d.findCommunes(list.communes, q, region).map((c) => c.name);
    assert.strictEqual(names('lesznowola')[0], 'Lesznowola');
    assert.strictEqual(names('LODZ')[0], 'Łódź', 'letters without Polish marks');
    assert(names('piaseczynski').includes('Lesznowola'), 'a county finds its communes');
    assert(names('', 'opolskie').length > 40 && d.findCommunes(list.communes, '', 'opolskie').every((c) => c.region === 'opolskie'));
    assert.deepStrictEqual(names('zzzz'), []);
    assert.strictEqual(d.where(list.communes.find((c) => c.id === m.EXAMPLE_ID)), 'rural commune, powiat piaseczyński, mazowieckie');

    // ---- the example
    const commune = list.communes.find((c) => c.id === m.EXAMPLE_ID);
    const details = json(path.join(WEBAPP, 'data/microgrid/mazowieckie.json'))[commune.id];
    const s = m.exampleSettings(commune, details, list.smallSolarKw);
    assert.strictEqual(commune.residents, 41459);
    assert(/Sękocin/.test(s.pcc.name), 'the substation with the shortest way to the load');
    assert.deepStrictEqual(m.checkInputs(s), { errors: [], notes: [] });
    const request = m.buildRequest(s);
    assert.strictEqual(request.typ, 'MicrogridDesign');
    assert.strictEqual(request.sites.length, s.sites.length);
    assert(!('series_name' in request.demand) && !('series' in request.demand), 'no empty load curve is sent');
    assert(!JSON.stringify(request).includes('"settlement":{') && request.settlement === 'cluster' && request.tariff.energy_mwh === 498.2 && request.economy.price_mwh === 567 && !('price_mwh' in request.tariff));

    // ---- changes and checks
    const change = (fn) => { const x = structuredClone(s); fn(x); return x; };
    const errors = (fn) => m.checkInputs(change(fn)).errors.join(' ');
    assert.strictEqual(m.checkInputs(m.defaultSettings()).errors[0], 'Choose a commune.');
    assert(/connection point/i.test(errors((x) => { x.pcc = null; })));
    assert(/Share of the commune/.test(errors((x) => { x.demand.homes = 600000; })));
    assert(/closer substation/.test(errors((x) => { x.pcc.lat = 54; })));
    assert(/both power and energy/.test(errors((x) => { Object.assign(x.goal, { mode: 'sizes', size_battery_mwh: 0 }); })));
    assert(/room for/.test(errors((x) => { Object.assign(x.goal, { mode: 'sizes', size_field: 900 }); })));
    assert(/at least one thing/.test(errors((x) => { Object.assign(x.options, { field: false, roof: false, battery: false }); })));
    assert.strictEqual(m.buildRequest(change((x) => { x.sites[0].on = false; })).sites.length, s.sites.length - 1, 'a site that is off is not sent');
    const drawn = change((x) => { x.sites = [{ id: 's1', name: 'Own', lat: 52.1, lng: 20.9, ha: 0, on: true, coords: [[52.1, 20.9], [52.1, 20.91], [52.11, 20.91], [52.11, 20.9]] }]; });
    assert(Math.abs(m.buildRequest(drawn).sites[0].ha - 0.9 * 76.1) < 2, `${m.buildRequest(drawn).sites[0].ha} ha`);
    assert.deepStrictEqual(m.buildRequest(change((x) => { Object.assign(x.goal, { mode: 'sizes', size_wind: 3 }); })).goal.sizes, { field: 50, roof: 0, battery_mw: 10, battery_mwh: 40, wind: 3, biogas: 0 });
    assert.notStrictEqual(m.signature(change((x) => { x.price.price_mwh = 600; })), m.signature(s));

    // ---- a saved file comes back; damaged values fall back to the defaults
    assert.strictEqual(m.signature(m.mergeSettings(JSON.parse(JSON.stringify(s)))), m.signature(s));
    const odd = m.mergeSettings({ demand: { homes: 'many', kwh_home: 3000 }, goal: 'none', sites: 'x', commune: commune });
    assert(odd.demand.homes === 0 && odd.demand.kwh_home === 3000 && odd.goal.mode === 'balance' && odd.sites.length === 0);
    assert.strictEqual(m.mergeSettings({ goal: { limit_mw: 12 } }).goal.limit_mw, 12);

    // ---- measured load
    assert.deepStrictEqual(m.readSeries('hour;MW\n1;2,5\n2;3.25\n\n3;4'), [2.5, 3.25, 4]);
    assert.deepStrictEqual(m.readSeries('2025-01-01 00:00\t1.5\n2025-01-01 01:00\t2'), [1.5, 2]);
    assert.deepStrictEqual(m.readSeries('1.5\n2\n'), [1.5, 2]);
    assert.deepStrictEqual(m.readSeries('0,10.5\n1,11.25'), [10.5, 11.25]);

    // ---- every field of the form has a value, and every value of the settings a field
    m.GROUPS.forEach((group) => group.fields.forEach((f) => assert(f.key in s[group.id], `${group.id}.${f.key}`)));

    // ---- results
    const result = json(path.join(__dirname, 'fixtures/microgrid-design.json'));
    const r = await load('designReport.js');
    const tables = r.resultTables(result);
    Object.entries(tables).forEach(([key, t]) => t.rows.forEach((row) => {
        assert.strictEqual(row.length, t.head.length, `${key}: ${row[0]}`);
        row.forEach((v, i) => assert(v !== undefined && !Number.isNaN(v), `${key}, column ${t.head[i]}, row ${row[0]}`));
    }));
    const months = tables.months.rows;
    assert.strictEqual(months.length, 12);
    assert(Math.abs(months.reduce((a, x) => a + x[3], 0) - result.energy.import_gwh) < 0.1);
    const total = tables.parts.rows.at(-1);
    [1, 2, 3].forEach((i) => assert(Math.abs(tables.parts.rows.slice(0, -1).reduce((a, x) => a + x[i], 0) - total[i]) < 1, 'parts of the price add up'));
    const bytes = await r.buildWorkbook(result, m.inputRows(s), new Date('2026-12-27')).bytes();
    assert(bytes.length > 9000 && bytes[0] === 0x50 && bytes[1] === 0x4b, 'an Excel file');

    // ---- the diagram: every element has its place, nothing lies on something else
    const { layoutMicrogrid } = await load('networkLayout.js');
    const plan = layoutMicrogrid(result.network, { trafo: [72, 108], grid: [58, 58], load: [50, 64], gen: [58, 58], battery: [54, 54], coupler: [74, 38] });
    const elements = Object.values(result.network.elements);
    assert.strictEqual(plan.vertices.length + plan.lines.length, elements.length);
    const apart = (a, b) => a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
    plan.vertices.forEach((a, i) => plan.vertices.slice(i + 1).forEach((b) => assert(apart(a, b), `${a.name} lies on ${b.name}`)));
    plan.leads.forEach((l) => assert(l.entryX >= 0 && l.entryX <= 1, `${l.from} meets ${l.to}`));
    const symbols = elements.filter((e) => !/^(Bus|Line)/.test(e.typ));
    symbols.forEach((e) => assert.strictEqual(plan.leads.filter((l) => l.from === e.name).length, /^(Transformer|Switch)/.test(e.typ) ? 2 : 1, `connections of ${e.name}`));

    // ---- the drawing set: complete, inside the frame, no text on text, as many breakers as the network has bays
    const { microgridSheets } = await load('singleLine.js');
    const { sheetToSvg, sheetsToPdf, textBoxes } = await load('../utils/vectorDrawing.js');
    const mixed = structuredClone(result);              // wind and biogas in place of two solar farms, and a section without battery
    [['wind', 'Wind turbines'], ['biogas', 'Biogas plant']].forEach(([kind, name], i) => {
        const site = mixed.plan.sites.splice(0, 1)[0];
        const rename = (e) => { e.userFriendlyName = e.userFriendlyName.replace(new RegExp(`${site.name}(?= )`), name); };
        Object.values(mixed.network.elements).forEach(rename);
        mixed.plan.plants.push({ name, kind, mw: 5 + i });
    });
    Object.entries(mixed.network.elements).forEach(([k, e]) => { if (e.name === 'mg_battery_2') delete mixed.network.elements[k]; });
    for (const [name, design, options] of [['example', result, {}], ['black, simple', result, { coloured: false, detailed: false }], ['A3', result, { paper: 'A3' }], ['wind and biogas', mixed, {}]]) {
        const sheets = microgridSheets(design, { ...options, meta: { number: 'MG-1' } });
        const all = Object.values(design.network.elements);
        const n = (re) => all.filter((e) => re.test(e.name)).length;
        const bays = 1 + 2 * n(/^mg_trafo/) + n(/^mg_coupler/) + n(/^mg_battery/) + n(/^mg_plant_cable/) + n(/^mg_cable_\d+_\d+_1$/);
        assert.strictEqual(sheets.breakers.length, bays, `${name}: breakers`);
        sheets.forEach((s) => {
            const boxes = textBoxes(s);
            boxes.forEach(({ text, box: [x, y, w, h] }, i) => {
                assert(!/undefined|NaN|null|\[object/.test(text), `${name}: ${text}`);
                assert(x >= 19.5 && y >= 9.5 && x + w <= s.width - 9.5 && y + h <= s.height - 9.5, `${name}: "${text}" leaves the frame`);
                boxes.slice(i + 1).forEach((b) => { const [p, q, r2, t] = b.box; assert(!(x + 0.15 < p + r2 && p + 0.15 < x + w && y + 0.15 < q + t && q + 0.15 < y + h), `${name}: "${text}" on "${b.text}"`); });
            });
            assert(/^<svg /.test(sheetToSvg(s)));
        });
        const words = sheets[0].items.filter((i) => i.kind === 'text').map((i) => i.text);
        all.filter((e) => /^mg_load/.test(e.name)).forEach((e) => assert.strictEqual(words.filter((t) => t === e.userFriendlyName).length, 1, `${name}: ${e.userFriendlyName} once`));
        const pdf = await sheetsToPdf(sheets, { title: 'Test' });
        assert(Buffer.from(pdf.slice(0, 5)).toString() === '%PDF-');
    }
    console.log('Microgrid design: all checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
