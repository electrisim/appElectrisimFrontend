/**
 * The windows of the OpenDSS controllers: elements to choose from, and settings that suit the type.
 * Run: node scripts/opendss-controls.test.js
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import os from 'node:os';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'main', 'webapp', 'js', 'electrisim');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

// The dialog without its base class and the DOM
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'controls-'));
try {
    fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}');
    fs.writeFileSync(path.join(dir, 'Dialog.js'), 'export class Dialog { constructor(title) { this.title = title; } }');
    fs.mkdirSync(path.join(dir, 'dialogs'));
    for (const file of ['openDssControlDialog.js', 'RegControlDialog.js', 'CapControlDialog.js', 'StorageControllerDialog.js']) {
        fs.writeFileSync(path.join(dir, 'dialogs', file), read(`dialogs/${file}`).replace(/\?v=[0-9a-f]+/g, ''));
    }
    globalThis.window = {};
    const load = (file) => import(pathToFileURL(path.join(dir, 'dialogs', file)).href);
    const { elementsOf } = await load('openDssControlDialog.js');
    const cell = (id, kind, name, values = {}) => ({
        id, style: `shape=x;shapeELXXX=${kind};`, value: { getAttribute: (key) => (key === 'name' ? name : values[key]) }
    });
    const cells = [cell('2', 'Capacitor', 'Capacitor 10', { q_mvar: '-3' }), cell('3', 'Capacitor', 'Capacitor 2'),
        cell('4', 'Transformer', 'T1'), cell('5', 'Transformer', 't1'), { id: '0' }];
    const graph = { getModel: () => ({ cells: Object.fromEntries(cells.map((c) => [c.id, c])) }) };

    // sorted as people count, and the id where a name occurs twice
    assert.deepEqual(elementsOf(graph, ['Capacitor']).map((e) => e.value), ['Capacitor 2', 'Capacitor 10']);
    assert.deepEqual(elementsOf(graph, ['Transformer']).map((e) => [e.value, e.label]), [['4', 'T1 (4)'], ['5', 't1 (5)']]);

    const { CapControlDialog } = await load('CapControlDialog.js');
    const cap = new CapControlDialog({ editor: { graph } });
    assert.deepEqual(cap.presets({ type: 'Voltage' }), ['115', '125']);
    const [on, off] = cap.presets({ type: 'kvar', capacitor: 'Capacitor 10' }).map(Number);
    assert.ok(on - off > 3000 && on > 0 && off > -3000, 'the band is wider than the capacitor, and both limits can be reached');
    cap.populateDialog({ attributes: [{ name: 'capacitor', value: 'Capacitor 2' }, { name: 'enabled', value: 'false' }, { name: 'other', value: '1' }] });
    assert.equal(cap.fields.find((f) => f.id === 'capacitor').value, 'Capacitor 2');
    assert.equal(cap.fields.find((f) => f.id === 'enabled').value, false);

    // what the windows store is what the load flow sends
    const sender = read('loadflowOpenDss.js');
    const { RegControlDialog } = await load('RegControlDialog.js');
    const { StorageControllerDialog } = await load('StorageControllerDialog.js');
    for (const [kind, dialog] of [['RegControl', new RegControlDialog({})], ['CapControl', cap], ['StorageController', new StorageControllerDialog({})]]) {
        const start = sender.indexOf(`"${kind}"===i.shapeELXXX`);
        const part = sender.slice(start, sender.indexOf('shapeELXXX)', start + 40));
        for (const { id } of dialog.fields) assert.ok(part.includes(`${id}:"${id}"`), `${kind}: ${id} is not read from the diagram`);
    }
} finally {
    fs.rmSync(dir, { recursive: true });
}
console.log('OpenDSS controllers: all checks passed');
