/**
 * Files of other programs (js/electrisim/modelFiles.js): which are taken, their code page, where they go, and what the
 * user is told. And "Fit to window" for the large networks such files bring.
 * Run: node scripts/model-files.test.js
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');

const app = path.join(__dirname, '..', 'src', 'main', 'webapp', 'js');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'elx-files-'));
fs.copyFileSync(path.join(app, 'electrisim', 'utils', 'htmlEscape.js'), path.join(tmp, 'htmlEscape.mjs'));
fs.writeFileSync(path.join(tmp, 'modelFiles.mjs'), fs.readFileSync(path.join(app, 'electrisim', 'modelFiles.js'), 'utf8').replace(/'\.\/utils\/htmlEscape\.js[^']*'/, "'./htmlEscape.mjs'"));

// a page with just what the module uses
const shown = [];
const element = () => ({ setAttribute() {}, querySelector: () => ({}), remove() { shown.length = 0; }, append() {} });
globalThis.document = { querySelector: () => null, getElementById: () => null, createElement: element, head: { append() {} }, body: { append: (box) => shown.push(box.innerHTML) } };
const said = [], sent = [], opened = [];
globalThis.mxUtils = { alert: (text) => said.push(text) };
globalThis.LocalFile = function LocalFile(ui, xml, title) { this.title = title; };
globalThis.RenamePage = function RenamePage(ui, page, name) { this.name = name; };
globalThis.window = { ENV: { backendUrl: 'http://backend' }, mxUtils, RenamePage };
let answer = {};
globalThis.fetch = async (url, options) => { sent.push([url, JSON.parse(options.body)]); return { ok: !answer.status, status: answer.status || 200, statusText: 'Bad', text: async () => JSON.stringify(answer.body) }; };
const ui = (file, empty) => ({
    editor: { graph: { model: { execute: (change) => opened.push(['page', change.name]) } } }, getCurrentFile: () => file, isDiagramEmpty: () => empty, currentPage: {},
    fileLoaded: (f) => opened.push(['file', f.title]), insertPage: () => opened.push(['new page'])
});

(async () => {
    const { isModelFile, decodeText, importModelFile, openModelFile } = await import(pathToFileURL(path.join(tmp, 'modelFiles.mjs')).href);
    for (const name of ['Grid.dgs', 'GRID.DGS', 'net.py', 'feeder.dss', 'project.pfd', 'case.raw', 'case.RAWX', 'case9.m', 'case.sav', 'case9.mat']) assert(isModelFile(name), name);
    // many things are called .json
    assert(isModelFile('net.json', '{"_module": "pandapower.auxiliary", "_class": "pandapowerNet"'));
    for (const content of ['{"a": 1}', undefined, null, {}]) assert(!isModelFile('net.json', content));
    for (const name of ['net.drawio', 'pfd', 'x.pyc', 'dgs.xml', '', null]) assert(!isModelFile(name), String(name));

    // PowerFactory writes the code page of the computer
    assert.strictEqual(decodeText(new Uint8Array([0x4d, 0xfc, 0x6e, 0x63, 0x68, 0x65, 0x6e])), 'München');
    assert.strictEqual(decodeText(new TextEncoder().encode('Gdańsk')), 'Gdańsk');

    // drawn, with the report
    answer = { body: { _object: { electrisim_import_report: { title: 'Imported <b>', counts: ['2 busbars'], check: { ok: true, text: 'agree' }, notes: ['ENTER THE DATA of L1', 'Just a note'] } } } };
    let drawn = 0;
    window.buildDiagramFromModelJson = async () => { drawn++; return true; };
    const file = { arrayBuffer: async () => new Uint8Array([0x24, 0x24, 0xfc]).buffer };
    assert.strictEqual(await importModelFile(ui({}, false), 'München.dgs', '$$?', file), true);
    assert.deepStrictEqual(sent.pop(), ['http://backend/import-network', { content: '$$ü', format: 'powerfactory' }]);
    assert(drawn === 1 && shown.length === 1);
    assert(shown[0].includes('Imported &lt;b&gt;') && shown[0].includes('2 busbars') && shown[0].includes('class="check"'), shown[0]);
    assert(/<li class="important">ENTER/.test(shown[0]) && /<li>Just a note/.test(shown[0]));

    // cancelled at the question for the layout: no report
    shown.length = 0;
    window.buildDiagramFromModelJson = async () => false;
    assert.strictEqual(await importModelFile(ui({}, false), 'a.dgs', '$$'), false);
    assert.strictEqual(shown.length, 0);

    // the other programs
    await importModelFile(ui({}, false), 'a.py', 'import pandapower');
    await importModelFile(ui({}, false), 'a.dss', 'New Circuit.a');
    assert.deepStrictEqual(sent.slice(-2).map(([url]) => url), ['http://backend/import-pandapower', 'http://backend/import-opendss']);

    for (const [name, format] of [['a.raw', 'psse'], ['a.rawx', 'psse'], ['a.m', 'matpower'], ['a.json', 'pandapower-json']]) {
        await importModelFile(ui({}, false), name, 'text');
        assert.deepStrictEqual(sent.pop(), ['http://backend/import-network', { content: 'text', format }]);
    }

    // what is wrong with a file is said in the words of the backend; a project file never leaves the computer
    const before = sent.length;
    answer = { status: 400, body: { error: 'The file has no busbars.' } };
    assert.strictEqual(await importModelFile(ui({}, false), 'a.dgs', '$$'), false);
    assert(said.pop().includes('The file has no busbars.'));
    assert.strictEqual(await importModelFile(ui({}, false), 'a.pfd', 'binary'), false);
    assert(/File > Export > DGS/.test(said.pop()));
    await importModelFile(ui({}, false), 'a.sav', 'binary');
    assert(/Power Flow Raw Data/.test(said.pop()));
    assert.strictEqual(sent.length, before + 1);

    // "Open a file": a diagram of its own, or a page of the one that is open
    answer = { body: { _object: {} } };
    await openModelFile(ui(null, true), 'Grid 1.dgs', '$$');
    await openModelFile(ui({}, false), 'Grid 2.dgs', '$$');
    assert.deepStrictEqual(opened, [['file', 'Grid 1.drawio'], ['new page'], ['page', 'Grid 2']]);

    // a drawing 30 times larger than the window was fitted with 0 %: a blank page
    const source = fs.readFileSync(path.join(app, 'app.min.js'), 'utf8').replace(/\r/g, '');
    assert.ok(/a\[q\]\.size > p && !\(window\.electrisimModelFiles && window\.electrisimModelFiles\.isModelFile\(a\[q\]\.name\)\)/.test(source), 'a large .raw file is not asked about as an image');
    const at = source.search(/Graph\.prototype\.fitWindow ?= ?function/);
    const from = source.indexOf('{', at);
    let depth = 0, to = from;
    do { depth += { '{': 1, '}': -1 }[source[to]] || 0; to++; } while (depth);
    const fit = new Function(...source.slice(source.indexOf('(', at) + 1, source.indexOf(')', at)).split(','), source.slice(from + 1, to - 1));
    globalThis.mxUtils.hasScrollbars = () => true;
    for (const [width, expected] of [[29000, 0.03], [400000, 0.01], [7000, 0.14], [900, 1.1]]) {
        const graph = { container: { clientWidth: 1010, clientHeight: 1010 }, view: { translate: { x: 100, y: 100 } }, zoomTo(z) { this.zoom = z; } };
        fit.call(graph, { x: 50, y: 50, width, height: width });
        assert.strictEqual(graph.zoom, expected, `${width} px`);
        assert(Number.isFinite(graph.container.scrollLeft));
    }
    fs.rmSync(tmp, { recursive: true, force: true });
    console.log('model-files.test.js OK');
})().catch((e) => { console.error(e); process.exit(1); });
