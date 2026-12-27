/**
 * The right-click menu of the network (js/electrisim/elementMenu/entries.js): what it offers for a busbar, an element, a
 * switch, a line, a connection, several elements and the empty page.
 * Run: node scripts/element-menu.test.js
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const js = path.join(__dirname, '..', 'src', 'main', 'webapp', 'js');

(async () => {
    const source = fs.readFileSync(path.join(js, 'electrisim', 'elementMenu', 'entries.js'), 'utf8');
    const { entriesOf, pluralOf } = await import(`data:text/javascript,${encodeURIComponent(source)}`);
    const app = ['app.min.js', 'electrisim/connectionLock.js', 'electrisim/arrange/index.js'].map((file) => fs.readFileSync(path.join(js, file), 'utf8')).join('\n');
    const labels = (what) => entriesOf(what).filter((entry) => typeof entry === 'object').map((entry) => entry.label);
    const entry = (what, id) => entriesOf(what).find((e) => e.id === id);

    const bus = { kind: 'busbar', type: 'Bus', level: '20 kV' };
    assert.deepStrictEqual(labels(bus), ['Add', 'Short Circuit Here...', 'Select All Busbars', 'Select Everything at 20 kV']);
    assert.ok(!entry({ kind: 'busbar', type: 'DC Bus' }, 'fault'), 'no short circuit at a DC busbar');
    assert.deepStrictEqual(labels({ kind: 'element', type: 'Load', inService: true }), ['In Service', 'Turn by 90°', 'Select All Loads']);
    assert.strictEqual(entry({ kind: 'element', type: 'Load', inService: false }, 'service').tick, false);
    assert.ok(entry({ kind: 'element', type: 'Transformer', openEnd: true }, 'busbar'), 'a busbar for the open terminal');
    assert.strictEqual(entry({ kind: 'switch', type: 'Switch', closed: true }, 'position').label, 'Open Switch');
    assert.strictEqual(entry({ kind: 'switch', type: 'Switch', closed: false }, 'position').label, 'Close Switch');
    assert.deepStrictEqual(labels({ kind: 'line', type: 'Line', inService: true }), ['In Service', 'Divide with a Busbar Here', 'Insert Switch Here', 'Select All Lines']);
    assert.deepStrictEqual(entriesOf({ kind: 'wire' }).map((e) => e.id || e), ['insert', 'straighten', '-', 'delete'], 'a connection has no data');
    assert.deepStrictEqual(labels({ kind: 'several', count: 3, inService: true }), ['In Service']);
    assert.strictEqual(entry({ kind: 'several', count: 3, closed: true }, 'position').label, 'Open Switches');
    assert.deepStrictEqual(['Bus', 'Switch', 'External Grid', 'Storage'].map(pluralOf), ['Busbars', 'Switches', 'External Grids', 'Storage Units']);

    // Every name is in the palette, every action in the editor.
    const everything = [bus, { kind: 'element', type: 'Load' }, { kind: 'line', type: 'Line' }, { kind: 'page' }].flatMap(entriesOf);
    for (const { names } of everything.filter((e) => e.names)) {
        for (const name of names.filter((n) => n !== '-')) assert.ok(app.includes(`"${name}"`), `${name} is in the palette`);
    }
    const own = ['service', 'position', 'turn', 'fault', 'busbar', 'divide', 'insert', 'straighten', 'type', 'level', 'add', 'addHere'];
    for (const id of new Set(everything.map((e) => e.id || e).filter((e) => e !== '-' && !own.includes(e)))) {
        assert.ok(new RegExp(`(?:addAction|put)\\(["']${id}(?:\\.\\.\\.)?["']`).test(app), `the action ${id} exists`);
    }
    for (const what of [bus, { kind: 'element', type: 'Load' }, { kind: 'wire' }, { kind: 'page' }]) {
        const list = entriesOf(what);
        assert.ok(list[0] !== '-' && list[list.length - 1] !== '-' && !list.some((e, i) => e === '-' && list[i - 1] === '-'), 'groups are not empty');
    }
    console.log('element-menu: entries of all kinds are right');
})().catch((error) => {
    console.error(error);
    process.exit(1);
});
