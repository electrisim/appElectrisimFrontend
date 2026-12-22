/**
 * Cable Current Rating (IEC 60287): the study is on the Simulate menu (Planning & Sizing), its action loads the
 * module, the lazy loader and the study settings memory know it, and the dialog offers every CIGRE TB 880 worked
 * example the backend verifies (cable_ampacity_tb880_cases.py, 27 variants).
 * Run: node scripts/cable-ampacity.test.js
 */
const fs = require('fs');
const path = require('path');

const js = path.join(__dirname, '../src/main/webapp/js');
let failed = 0;
function assert(cond, msg) {
    if (!cond) {
        failed++;
        console.error('FAIL:', msg);
    }
}

const app = fs.readFileSync(path.join(js, 'app.min.js'), 'utf8');
assert(/this\.put\("cableAmpacityIEC60287",\s*new Action\("Cable Current Rating \(IEC 60287\)"/.test(app), 'the action is defined');
assert(/import\('\.\/electrisim\/cableAmpacity\.js(\?v=[\w-]+)?'\)/.test(app), 'the action loads cableAmpacity.js');
assert(/[" ]cableAmpacityIEC60287 gridFormingStatcomSizing/.test(app), 'the menu lists it in Planning & Sizing');

const lazy = fs.readFileSync(path.join(js, 'electrisim/lazy-loader.js'), 'utf8');
assert(/'cableAmpacity',/.test(lazy), 'the lazy loader lists the module');
const memory = fs.readFileSync(path.join(js, 'electrisim/utils/studySettingsMemory.js'), 'utf8');
assert(/CableAmpacityDialog: 'cableAmpacity'/.test(memory), 'the dialog remembers its settings');

const dialog = fs.readFileSync(path.join(js, 'electrisim/dialogs/CableAmpacityDialog.js'), 'utf8');
const ids = [...dialog.matchAll(/^\s*\['([\w-]+)', 'Case /gm)].map((m) => m[1]);
const expected = ['0-1a', '0-1b', '0-1c', '0-1d', '0-2a', '0-2b', '0-3a', '0-3b', '0-3c', '0-4a', '0-4b', '0-4c', '0-4d',
    '0-5a', '0-5b', '1a', '1b', '2', '3', '4', '5a', '5b', '6', '7', '8', '9', '10'];
assert(JSON.stringify(ids) === JSON.stringify(expected), `the dialog offers the 27 TB 880 cases (got ${ids.join(' ')})`);

// field ids of the single-core form are the keys the backend builder reads (build_single_core_study)
const builderKeys = ['voltage_kv', 'frequency_hz', 'theta_max', 'conductor_material', 'area_mm2', 'd_conductor_mm',
    'r20_ohm_per_km', 'conductor_construction', 'insulation', 't_conductor_screen_mm', 't_insulation_mm',
    't_insulation_screen_mm', 't_bedding_mm', 'screen_type', 't_sheath_mm', 'n_wires', 'd_wire_mm', 'wire_lay_length_mm',
    't_foil_mm', 'oversheath_material', 't_oversheath_mm', 'installation_type', 'formation', 'touching', 'spacing_mm',
    'circuits', 'circuit_spacing_mm', 'depth_mm', 'rho_soil', 'theta_ambient', 'duct_material', 'duct_inner_mm', 'duct_outer_mm', 'duct_filling', 'rho_fill', 'group_factor', 'solar', 'bonding',
    'transposed', 'include_eddy'];
builderKeys.forEach((k) => assert(dialog.includes(`id: '${k}'`), `the dialog has the field ${k}`));

// the construction editor: the dialog uses it, every result can reopen it, and its diameters follow the backend
const editorSrc = fs.readFileSync(path.join(js, 'electrisim/cableConstructionEditor.js'), 'utf8');
assert(/import \{ CableConstructionEditor \} from '\.\.\/cableConstructionEditor\.js/.test(dialog), 'the dialog uses the construction editor');
const runner = fs.readFileSync(path.join(js, 'electrisim/cableAmpacity.js'), 'utf8');
assert(/export async function loadCableModel/.test(runner) && /mode: 'model'/.test(runner), 'the runner loads models from the backend');
assert(/globalThis\.openCableAmpacityEditor =/.test(runner), 'the runner opens the editor with a model');
const results = fs.readFileSync(path.join(js, 'electrisim/dialogs/CableAmpacityResultsDialog.js'), 'utf8');
assert(/'Edit construction'/.test(results), 'the results offer "Edit construction"');
// layer types of the backend (cable_ampacity_iec60287._parse_layers / _parse_metal)
['thermal', 'sheath', 'tube', 'tube_sheath', 'foil', 'corrugated_sheath', 'wire_screen', 'helical', 'armour_wires', 'armour',
    'armour_tape', 'pipe', 'core_assembly', 'sl_filler', 'belted_insulation', 'pipe_space'].forEach((t) => {
    assert(new RegExp(`(^|\\n)\\s*${t}: \\{|LAYER_TYPES\\.${t} =`).test(editorSrc), `the editor knows the layer type ${t}`);
});

async function editorChecks() {
    const os = require('os');
    const tmp = path.join(os.tmpdir(), `cable-editor-${process.pid}.mjs`);
    fs.writeFileSync(tmp, editorSrc);
    try {
        const ed = await import(require('url').pathToFileURL(tmp).href);
        const study = {
            cable: {
                cores: 1,
                conductor: { material: 'copper', R0: 28.3e-6, d_mm: 30.3 },
                layers: [
                    { name: 'conductor screen', d_out: 33.3, rho: 2.5 },
                    { name: 'XLPE insulation', d_out: 64.3, rho: 3.5, insulation: true },
                    { name: 'insulation screen', d_out: 66.9, rho: 2.5 },
                    { type: 'sheath', name: 'Al sheath', material: 'aluminium', t: 0.8, d_out: 68.5 },
                    { name: 'PE oversheath', d_out: 75.5, rho: 3.5 }
                ]
            },
            installation: { type: 'buried' },
            theta_ambient: 15
        };
        let ch = ed.layerChain(study);
        assert(Math.abs(ch.De - 75.5) < 1e-9 && ch.warnings.length === 0, `TB 880 case 0 cable: De 75.5 mm, no warnings (${ch.De}, ${ch.warnings})`);
        const swapped = JSON.parse(JSON.stringify(study));
        [swapped.cable.layers[3], swapped.cable.layers[4]] = [swapped.cable.layers[4], swapped.cable.layers[3]];
        ch = ed.layerChain(swapped);
        assert(ch.warnings.some((w) => /smaller than the layer below/.test(w)), 'layers in the wrong order are flagged');
        const n = ed.normaliseStudy(study);
        assert(n.installation.theta_ambient === 15 && n.theta_ambient === undefined && study.theta_ambient === 15,
            'the ambient temperature moves under the installation, on a copy');
        assert(/<svg[\s\S]*<circle/.test(ed.crossSectionSvg(study)), 'the cross-section is drawn');
        const wires = ed.LAYER_TYPES.wire_screen.make(60);
        const ch2 = ed.layerChain({ cable: { conductor: { d_mm: 60, R0: 1e-5 }, layers: [{ d_out: 60, rho: 3.5, insulation: true }, wires] } });
        assert(Math.abs(ch2.De - (60 + 2 * wires.d_wire)) < 1e-9, 'a wire screen without d_out adds two wire diameters');
    } finally {
        fs.unlinkSync(tmp);
    }
}

async function libraryChecks() {
    const os = require('os');
    const tmp = path.join(os.tmpdir(), `cable-library-${process.pid}.mjs`);
    fs.writeFileSync(tmp, fs.readFileSync(path.join(js, 'electrisim/cableLibrary.js'), 'utf8'));
    try {
        const lib = await import(require('url').pathToFileURL(tmp).href);
        const mem = new Map();
        const store = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)) };
        const model = (name, layers = 2) => ({
            voltage_kv: 132,
            cable: { name, conductor: { d_mm: 30, R0: 2.8e-5 }, layers: Array.from({ length: layers }, (_, i) => ({ d_out: 32 + i, rho: 3.5 })) },
            installation: { type: 'buried' }
        });
        assert(lib.listCables(store).length === 0, 'library: empty at first');
        let r = lib.saveCable('My 132 kV', model('a'), store);
        assert(r.saved && !r.replaced, 'library: a cable is saved');
        r = lib.saveCable('my 132 KV ', model('b', 3), store);
        assert(r.exists && lib.getCable('My 132 kV', store).study.cable.layers.length === 2, 'library: a taken name (case ignored) is not overwritten unasked');
        r = lib.saveCable('my 132 KV', model('b', 3), store, { overwrite: true });
        assert(r.replaced && lib.listCables(store).length === 1 && lib.getCable('My 132 kV', store).study.cable.layers.length === 3,
            'library: replaced when asked');
        lib.saveCable('A cable', model('c'), store);
        assert(lib.listCables(store).map((e) => e.name).join('|') === 'A cable|my 132 KV', 'library: sorted by name');
        const saved = model('d');
        lib.saveCable('copy check', saved, store);
        saved.cable.layers.push({ d_out: 99, rho: 1 });
        assert(lib.getCable('copy check', store).study.cable.layers.length === 2, 'library: keeps a copy, not the edited object');
        let threw = false;
        try { lib.saveCable('  ', model('e'), store); } catch (e) { threw = true; }
        assert(threw, 'library: a name is required');
        threw = false;
        try { lib.saveCable('empty', { cable: { layers: [] } }, store); } catch (e) { threw = true; }
        assert(threw, 'library: an empty construction is refused');
        const exported = lib.exportLibrary(store);
        assert(lib.deleteCable('A CABLE', store) && !lib.getCable('A cable', store), 'library: delete (case ignored)');
        r = lib.importLibrary(exported, store);
        assert(r.added === 1 && r.skipped === 2 && lib.listCables(store).length === 3, `library: import adds the missing, skips the taken (${JSON.stringify(r)})`);
        r = lib.importLibrary(exported, store, { replace: true });
        assert(r.replaced === 3 && r.added === 0, 'library: import replaces when asked');
        r = lib.importLibrary(JSON.stringify(model('single model')), store);
        assert(r.added === 1 && lib.getCable('single model', store), 'library: a copied model imports under its cable name');
        threw = false;
        try { lib.importLibrary('{"x":1}', store); } catch (e) { threw = true; }
        assert(threw, 'library: a file without cables is refused');
        // the asynchronous interface over the browser storage
        const browser = lib.browserLibrary(store);
        assert(browser.where === 'browser' && (await browser.list()).length === lib.listCables(store).length, 'library: browser library lists the same');

        // the account library talks to /api/cable-library with the login token
        const calls = [];
        const server = new Map();
        const fakeFetch = async (url, init) => {
            calls.push({ url, init });
            const auth = init.headers.Authorization;
            const reply = (status, body) => ({ status, ok: status < 400, json: async () => body });
            if (auth !== 'Bearer T0K') return reply(401, { error: 'Invalid token' });
            const u = new URL(url);
            const name = decodeURIComponent(u.pathname.split('/cable-library')[1].slice(1));
            const body = init.body ? JSON.parse(init.body) : null;
            if (init.method === 'GET') return reply(200, { cables: [...server.values()] });
            if (init.method === 'PUT') {
                const had = server.get(name.toLowerCase());
                if (had && !body.overwrite) return reply(409, { exists: true, entry: had });
                const entry = { name, saved: '2026-12-20T00:00:00.000Z', study: body.study };
                server.set(name.toLowerCase(), entry);
                return reply(had ? 200 : 201, { saved: true, replaced: !!had, entry });
            }
            if (init.method === 'DELETE') return server.delete(name.toLowerCase()) ? reply(200, { deleted: true }) : reply(404, { error: 'No cable of that name in your library.' });
            if (init.method === 'POST' && name === 'import') {
                const out = { added: [], replaced: [], skipped: [], invalid: 0 };
                body.cables.forEach((c) => {
                    const k = c.name.trim().toLowerCase();
                    if (server.has(k) && !body.replace) out.skipped.push(c.name.trim());
                    else { (server.has(k) ? out.replaced : out.added).push(c.name.trim()); server.set(k, { name: c.name.trim(), saved: c.saved, study: c.study }); }
                });
                return reply(200, out);
            }
            return reply(404, {});
        };
        let token = 'T0K';
        const acct = lib.accountLibrary({ apiBaseUrl: 'https://api.example.test/api/', getToken: () => token, fetchFn: fakeFetch });
        r = await acct.save('Cable / A', model('x'));
        assert(r.saved && calls[0].url === 'https://api.example.test/api/cable-library/Cable%20%2F%20A' && calls[0].init.method === 'PUT',
            `account: save goes to PUT /cable-library/<name> (${calls[0].url})`);
        r = await acct.save('cable / a', model('y', 3));
        assert(r.exists && r.entry.study.cable.layers.length === 2, 'account: a taken name answers exists');
        r = await acct.save('cable / a', model('y', 3), { overwrite: true });
        assert(r.replaced, 'account: overwrite');
        assert((await acct.list()).length === 1, 'account: list');
        r = await acct.importCables(lib.exportLibrary(store));
        assert(r.added === lib.listCables(store).length && Array.isArray(r.addedNames), `account: import a browser export (${JSON.stringify(r)})`);
        assert(JSON.parse(await acct.exportText()).cables.length === r.added + 1, 'account: export');
        assert(await acct.remove('Cable / A') && !(await acct.remove('Cable / A')), 'account: delete, then not found');
        token = 'expired';
        let msg = '';
        try { await acct.list(); } catch (e) { msg = e.message; }
        assert(/log in again/.test(msg), 'account: an expired login says so');
        token = null;
        msg = '';
        try { await acct.list(); } catch (e) { msg = e.message; }
        assert(/Log in/.test(msg), 'account: no login, no call');
        const down = lib.accountLibrary({ apiBaseUrl: 'https://x', getToken: () => 'T0K', fetchFn: async () => { throw new TypeError('Failed to fetch'); } });
        msg = '';
        try { await down.list(); } catch (e) { msg = e.message; }
        assert(/cannot be reached/.test(msg), 'account: an unreachable API says so');
        assert(lib.currentCableLibrary().where === 'browser', 'library: without a configured API the browser library is used');

        mem.set(lib.CABLE_LIBRARY_STORAGE, '{broken');
        assert(lib.listCables(store).length === 0, 'library: unreadable storage reads as empty');
        assert(/132 kV · 3 × 630 mm² Al · 1 layers · in ducts/.test(lib.cableSummary({ voltage_kv: 132, cable: { cores: 3, conductor: { area_mm2: 630, material: 'aluminium' }, layers: [{}] }, installation: { type: 'ducts' } })),
            'library: summary line');
    } finally {
        fs.unlinkSync(tmp);
    }
}

assert(/import \* as cableLibrary from '\.\.\/cableLibrary\.js/.test(dialog) && /current: cableLibrary\.currentCableLibrary/.test(dialog), 'the dialog gives the editor the cable library');
assert(/configureCableLibrary\(\{ apiBaseUrl: ENV\.apiBaseUrl \}\)/.test(runner), 'the library is kept on the account API');
assert(/currentCableLibrary\(\)/.test(results), 'the results save to the current library (account or browser)');
assert(/'Save to library'/.test(results), 'the results can save the cable to the library');

editorChecks().then(libraryChecks).then(finish, (e) => {
    failed++;
    console.error('FAIL: editor checks threw', e);
    finish();
});

function finish() {
    if (failed) {
        console.error(`${failed} check(s) failed`);
        process.exit(1);
    }
    console.log('cable-ampacity: all checks passed');
}
