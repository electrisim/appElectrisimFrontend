/**
 * Existing power grid on the maps (js/electrisim/map/powerInfrastructure.js): reading a vector tile, what is shown at
 * which zoom, and the data of what is clicked.
 * Run: node scripts/power-infrastructure.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const src = fs.readFileSync(path.join(__dirname, '../src/main/webapp/js/electrisim/map/powerInfrastructure.js'), 'utf8');
const names = [...src.matchAll(/^export (?:const|function) (\w+)/gm)].map((m) => m[1]);
const m = new Function(src.replace(/^import [^;]*;\r?\n/gm, '').replace(/^export /gm, '') + '\nreturn { ' + names.join(', ') + ' };')();

// Tile 14/8958/5250, a 110 kV line near Słupsk. Data © OpenStreetMap contributors (ODbL), tile from Open Infrastructure Map.
const TILE = Buffer.from('Gt4ECgpwb3dlcl9saW5lEkII+N/RUxIeAAABAQICFgMXBBkFHAEdAR8BIAYhByIGJAglCCgJGAIiGQnGHIBEMge1BTWBDUWVFzPzDFnfC9oC3QUaBm9zbV9pZBoHaXNfbm9kZRoEbmFtZRoHbmFtZV9jeRoHbmFtZV9kZRoHbmFtZV9lbhoHbmFtZV9lcxoHbmFtZV9lbBoHbmFtZV9mchoHbmFtZV9oaRoHbmFtZV91choHbmFtZV96aBoHbmFtZV9ydRoHbmFtZV9wdBoHbmFtZV9qYRoHbmFtZV9wbBoHbmFtZV9pdBoHbmFtZV9ubBoHbmFtZV9zdhoHbmFtZV90YRoHbmFtZV9pZBoHbmFtZV9sdhoIb3BlcmF0b3IaEW9wZXJhdG9yX3dpa2lkYXRhGgNyZWYaCWZyZXF1ZW5jeRoId2lraWRhdGEaCXdpa2lwZWRpYRoMY29uc3RydWN0aW9uGgdkaXN1c2VkGgpzdGFydF9kYXRlGgZ0dW5uZWwaCGxvY2F0aW9uGgR0eXBlGgRsaW5lGgdyZWZfbGVuGgd2b2x0YWdlGgl2b2x0YWdlXzIaCXZvbHRhZ2VfMxoJdm9sdGFnZV80GghjaXJjdWl0cxoDdXJsGghtYXRlcmlhbCIFKPjf0VMiAjgAIjgKNjExMGtWIMW7eWRvd28gLSBTxYJ1cHNrIFBvem5hxYRza2EgLyDFu3lkb3dvLU9ixYLEmcW8ZSIICgZFbmVyZ2EiCgoIUTkyNTM5NTciBAoCNTAiAgoAIgYKBGxpbmUiBRUAANxCIgIoAiiAIHgCGrsGCgtwb3dlcl90b3dlchIfCLS1m+wGEg4AAAEBGQIaAicCKAMxBBgBIgUJvhzKPhIfCK21m+wGEg4ABQEBGQIaAicCKAMxBhgBIgUJiBzIMRIfCLX/l+wGEg4ABwEBGQIaAicCKAMxCBgBIgUJjhu+DRIfCMq0m+wGEg4ACQEBGQIaAicCKAMxBhgBIgUJwhuyGhIfCL60m+wGEg4ACgEBGQIaAicCKAMxBBgBIgUJ5Bv4JRIfCLf/l+wGEg4ACwEBGQIaAicCKAMxDBgBIgUJtBreARoGb3NtX2lkGgdpc19ub2RlGgRuYW1lGgduYW1lX2N5GgduYW1lX2RlGgduYW1lX2VuGgduYW1lX2VzGgduYW1lX2VsGgduYW1lX2ZyGgduYW1lX2hpGgduYW1lX3VyGgduYW1lX3poGgduYW1lX3J1GgduYW1lX3B0GgduYW1lX2phGgduYW1lX3BsGgduYW1lX2l0GgduYW1lX25sGgduYW1lX3N2GgduYW1lX3RhGgduYW1lX2lkGgduYW1lX2x2GghvcGVyYXRvchoRb3BlcmF0b3Jfd2lraWRhdGEaA3JlZhoMY29uc3RydWN0aW9uGgdkaXN1c2VkGgN1cmwaCnN0YXJ0X2RhdGUaD3ZvbHRhZ2VfcHJpbWFyeRoRdm9sdGFnZV9zZWNvbmRhcnkaEHZvbHRhZ2VfdGVydGlhcnkaBnJhdGluZxoIbG9jYXRpb24aCHdpbmRpbmdzGgZwaGFzZXMaDWNvbmZpZ3VyYXRpb24aEHRyYW5zZm9ybWVyX3R5cGUaB2RldmljZXMaCnRyYW5zaXRpb24aBHR5cGUaBnN3aXRjaBoKc3Vic3RhdGlvbhoGZGVzaWduGg9saW5lX2F0dGFjaG1lbnQaD2xpbmVfbWFuYWdlbWVudBoQbGluZV9hcnJhbmdlbWVudBoKZGVzaWduX3JlZhoIbWF0ZXJpYWwaBWFuZ2xlIgYotLWb7AYiAjgBIgI4ACIHCgV0b3dlciIDKLMBIgYorbWb7AYiAyiyASIGKLX/l+wGIgMosQEiBijKtJvsBiIGKL60m+wGIgYot/+X7AYiAigLKIAgeAI=', 'base64');
const bytes = new Uint8Array(TILE);
const tile = m.decodeTile(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));

assert.deepStrictEqual(Object.keys(tile).sort(), ['power_line', 'power_tower']);
const [line] = tile.power_line;
assert.strictEqual(line.props.osm_id, 175403000);
assert.strictEqual(line.props.name, '110kV Żydowo - Słupsk Poznańska / Żydowo-Obłęże');
assert.deepStrictEqual(m.voltages(line.props), [110, 110]);
assert.strictEqual(tile.power_tower.length, 6);
// The towers stand on the line: a check of the coordinates of points and of lines against each other.
for (const tower of tile.power_tower) {
    assert.strictEqual(m.featuresAt([{ layer: 'power_line', ...line }], tower.parts[0][0], 0.002).length, 1, 'tower on the line');
}
const [start] = line.parts[0];
assert.strictEqual(m.featuresAt([{ layer: 'power_line', ...line }], [start[0] + 0.3, start[1] + 0.3], 0.01).length, 0, 'nothing beside the line');
assert.throws(() => m.decodeTile(new Uint8Array([255, 255, 255]).buffer));
assert.deepStrictEqual(m.decodeTile(new ArrayBuffer(0)), {}); // a tile of the open sea

// ---- zoom, colours, texts
assert.ok(m.visibleAt(5, { voltage: '400.0000' }) && !m.visibleAt(5, { voltage: 110 }) && m.visibleAt(6, { voltage: 110 }));
assert.ok(!m.visibleAt(11, {}) && m.visibleAt(12, {}));
const color = (kv, more) => m.colorOf({ voltage: kv, ...more });
assert.strictEqual(color(400), color('380.000'));
assert.notStrictEqual(color(400), color(220));
assert.notStrictEqual(color(400), color(400, { frequency: '0' })); // HVDC
assert.strictEqual(color(400, { frequency: '' }), color(400));
assert.strictEqual(color(undefined), m.VOLTAGE_CLASSES[m.VOLTAGE_CLASSES.length - 1][1]);

assert.deepStrictEqual(m.describe('power_line', line.props), { title: 'Overhead line', name: line.props.name, rows: ['110 kV', '2 circuits'] });
assert.deepStrictEqual(m.describe('power_line', { voltage: 450, frequency: '0', location: 'underwater', name: 'SwePol' }),
    { title: 'Submarine cable', name: 'SwePol', rows: ['450 kV DC'] });
assert.deepStrictEqual(m.describe('power_substation_point', { voltage: '275.0000', voltage_2: '400.0000', construction: 1 }).rows, ['275/400 kV', 'Under construction']);
assert.deepStrictEqual(m.describe('power_line', {}).rows, ['Voltage not in the data']);
assert.deepStrictEqual(m.describe('power_generator', { source: 'wind', output: '6.1500' }), { title: 'Wind turbine', name: '', rows: ['6.15 MW'] });
assert.strictEqual(m.shortName('Stacja elektroenergetyczna 400/110kV „Żarnowiec”'), '400/110kV „Żarnowiec”');
assert.strictEqual(m.osmUrl({ osm_id: 5, is_node: 1 }), 'https://www.openstreetmap.org/node/5');
assert.strictEqual(m.osmUrl({ osm_id: 5, is_node: 0 }), 'https://www.openstreetmap.org/way/5');
assert.strictEqual(m.osmUrl({ osm_id: -5, is_node: 0 }), 'https://www.openstreetmap.org/relation/5');

// ---- a click: the substation without its lines, a wind farm area only inside it, each element once
const ring = [[0.2, 0.2], [0.8, 0.2], [0.8, 0.8], [0.2, 0.8], [0.2, 0.2]];
const features = m.shownFeatures({
    power_line: [{ props: { osm_id: 1, voltage: 110 }, parts: [[[0, 0.5], [1, 0.5]]] }, { props: { osm_id: 2, voltage: 400 }, parts: [[[0, 0.501], [1, 0.501]]] },
        { props: { osm_id: 2, voltage: 400 }, parts: [[[0, 0.502], [1, 0.502]]] }, { props: { osm_id: 3, voltage: 400, line: 'busbar' }, parts: [[[0, 0.5], [1, 0.5]]] }],
    power_substation_point: [{ props: { osm_id: 4, voltage: '400.0' }, parts: [[[0.9, 0.5]]] }],
    power_plant: [{ props: { osm_id: 5, source: 'wind' }, parts: [ring] }],
    power_tower: [{ props: { osm_id: 6 }, parts: [[[0.5, 0.5]]] }]
}, 10);
const ids = (x, y) => m.featuresAt(features, [x, y], 0.01).map((f) => f.props.osm_id);
assert.deepStrictEqual(ids(0.5, 0.5), [2, 1, 5]);
assert.deepStrictEqual(ids(0.9, 0.5), [4]);
assert.deepStrictEqual(ids(0.5, 0.3), [5]);
assert.deepStrictEqual(ids(0.1, 0.3), []);

// No operator names, and nothing is requested before the layer is switched on.
assert.ok(!/operator/.test(src));
assert.ok(!/fetch\(/.test(src.slice(0, src.indexOf('createTile'))));
console.log('Power infrastructure on the maps: all checks passed');
