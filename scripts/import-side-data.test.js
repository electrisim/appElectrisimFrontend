/**
 * What an imported network brings besides its element tables (applyElectrisimImportSidecar.js), the frequency that
 * stays with a diagram (utils/studySettingsMemory.js), and the server's own words when it refuses a request
 * (utils/compressedRequests.js).
 * Run: node scripts/import-side-data.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const JS = path.join(__dirname, '../src/main/webapp/js/electrisim');
const data = (text) => 'data:text/javascript;base64,' + Buffer.from(text).toString('base64');
const read = (file) => fs.readFileSync(path.join(JS, file), 'utf8');

function element(attributes = {}) {
    const a = { ...attributes };
    return {
        a, getAttribute: (k) => (k in a ? a[k] : null), setAttribute: (k, v) => { a[k] = String(v); },
        cloneNode: () => element(a), get attributes() { return Object.entries(a).map(([nodeName, nodeValue]) => ({ nodeName, nodeValue })); }
    };
}
const cell = (kind, attributes) => ({ value: element(attributes), getStyle: () => `shape=image;shapeELXXX=${kind};x=1` });

(async () => {
    const memoryUrl = data(read('utils/studySettingsMemory.js'));
    const memory = await import(memoryUrl);
    const side = await import(data(read('applyElectrisimImportSidecar.js').replace(/'\.\/utils\/studySettingsMemory\.js[^']*'/, `'${memoryUrl}'`)));

    // Rows go to the last cells of their kind, in order; names repeat, so they cannot be the key
    const old = cell('Load', { name: 'same' });
    const [first, second] = [cell('Load', { name: 'same' }), cell('Load', { name: 'same' })];
    const wind = cell('Static Generator', { name: 'Park A', pp_element_name: 'sgen_1' });
    side.applyImportRows([old, first, wind, second], {
        load: [['same', {}], ['same', { in_service: 'false', scaling: 0 }]],
        sgen: [['sgen_1', { max_p_mw: 12.5 }]]
    });
    assert.deepStrictEqual([old, first, second].map((c) => c.value.getAttribute('in_service')), [null, null, 'false']);
    assert.strictEqual(second.value.getAttribute('scaling'), '0', 'a scaling of 0 stays 0');
    assert.strictEqual(wind.value.getAttribute('max_p_mw'), '12.5');

    // A table that does not match its cells is left alone
    const warn = console.warn;
    let warned = 0;
    console.warn = () => { warned++; };
    // One table, two kinds of elements: a capacitor that was switched off was calculated in service
    const shunts = [cell('Capacitor', { name: 'Bank 1' }), cell('Shunt Reactor', { name: 'Choke' }), cell('Capacitor', { name: 'Bank 2' })];
    side.applyImportRows(shunts, { shunt: [['Bank 1', { in_service: 'false' }], ['Choke', {}], ['Bank 2', { in_service: 'false' }]] });
    assert.deepStrictEqual(shunts.map((c) => c.value.getAttribute('in_service')), ['false', null, 'false']);
    // The names decide whether the rows belong to the cells, so every kind of element has to keep the name of the file
    const configure = read('configureAttributes.js');
    const fixed = [...configure.matchAll(/g\.setAttribute\("name",\s*"([^"]+)"\)/g)].map((m) => m[1]);
    assert.deepStrictEqual(fixed, [], `these elements forget their name: ${fixed}`);
    side.applyImportRows([cell('Load', { name: 'A' })], { load: [['B', { in_service: 'false' }]] });
    side.applyImportRows([cell('Load', { name: 'A' })], { load: [['A', {}], ['A', { in_service: 'false' }]] });
    console.warn = warn;
    assert.strictEqual(warned, 2);

    // The frequency is kept on the diagram and every study starts with it
    const root = { value: element() };
    const graph = { getModel: () => ({ getRoot: () => root, setValue: (c, v) => { c.value = v; }, beginUpdate() {}, endUpdate() {} }) };
    assert.strictEqual(memory.systemFrequency(graph), null);
    memory.setSystemFrequency(graph, 60);
    assert.strictEqual(memory.systemFrequency(graph), 60);
    const radio = () => ({ id: 'frequency', type: 'radio', options: [{ value: '50', default: true }, { value: '60' }] });
    const chosen = (p) => p.options.find((o) => o.default).value;
    class VoltageStabilityDialog { constructor() { this.graph = graph; this.parameters = [radio()]; } }
    class DgInterconnectionDialog { constructor() { this.graph = graph; this.parameters = [radio()]; } }
    class LoadDialog { constructor() { this.graph = graph; this.parameters = [radio()]; } }
    let ran = null;
    const study = new VoltageStabilityDialog();
    const run = memory.rememberStudySettings(study, (values) => { ran = values; });
    assert.strictEqual(chosen(study.parameters[0]), '60');
    // Running it at 50 Hz makes 50 Hz the frequency of the diagram, for the other studies as well
    run({ frequency: '50' });
    assert.deepStrictEqual(ran, { frequency: '50' });
    assert.strictEqual(memory.systemFrequency(graph), 50);
    memory.setSystemFrequency(graph, 60);
    const again = new VoltageStabilityDialog();
    memory.rememberStudySettings(again, () => {});
    assert.strictEqual(chosen(again.parameters[0]), '60', 'the diagram counts more than what one study remembers');
    const dg = new DgInterconnectionDialog();
    memory.rememberStudySettings(dg, () => {});
    assert.strictEqual(chosen(dg.parameters[0]), '60');
    const other = new LoadDialog();
    memory.rememberStudySettings(other, () => {});
    assert.strictEqual(chosen(other.parameters[0]), '50', 'element dialogs are left alone');

    // The reason of a refused request
    const requests = await import(data(read('utils/compressedRequests.js').replace(/import ENV from [^;]+;/, 'const ENV = {};')));
    const answer = (body, status = 400) => new Response(body, { status });
    assert.strictEqual(await requests.refusalReason(answer('{"error": "Line L1 has no impedance."}')), 'Line L1 has no impedance.');
    assert.strictEqual(await requests.refusalReason(answer('{"error": true, "message": "No bus."}')), 'No bus.');
    assert.strictEqual(await requests.refusalReason(answer('<html>Bad gateway</html>', 502)), null);
    const page = { fetch: async (url) => (url.endsWith('/bad') ? answer('{"error": "why"}') : answer('{}', 200)) };
    requests.installCompressedRequests(page, () => 'https://backend');
    assert.strictEqual((await page.fetch('https://backend/bad', { method: 'POST', body: '{}' })).status, 400);
    assert.strictEqual(await page.electrisimRefusalReason, 'why');
    await page.fetch('https://backend/good', { method: 'POST', body: '{}' });
    assert.strictEqual(await page.electrisimRefusalReason, null, 'an old reason does not explain a later failure');

    console.log('import-side-data: all checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
