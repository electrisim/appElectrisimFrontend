/**
 * The question for the layout of an imported network (js/electrisim/importLayoutDialog.js): only choices that exist,
 * and the most suitable one first.
 * Run: node scripts/import-layout.test.js
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'main', 'webapp', 'js', 'electrisim', 'importLayoutDialog.js'), 'utf8');
const { layoutChoices } = new Function(`${source.replace(/^import .*$/m, 'const escapeHtml = String;').replace(/^export /gm, '')}\nreturn { layoutChoices };`)();
const names = (network) => layoutChoices(network).map((c) => c.value).join(' ');

assert.strictEqual(names({ busbars: 9, coordinates: false }), 'rows radial', 'no coordinates: nothing to offer');
assert.strictEqual(names({ busbars: 9, coordinates: true }), 'rows vertical radial');
assert.strictEqual(names({ busbars: 1500, coordinates: true, computed: true }), 'vertical rows radial', 'rows of a large network are very wide');
assert.strictEqual(names({ busbars: 1500, coordinates: true }), 'vertical rows radial');
const large = layoutChoices({ busbars: 1500, coordinates: true, computed: true })[0];
assert(large.name === 'Like a map' && large.text.includes('1500 busbars'), 'computed coordinates are not those of the file');
assert.strictEqual(layoutChoices({ busbars: 9, coordinates: true })[1].name, 'Coordinates of the file');

// the columns drew static generators called "Wind ..." as elements of type Wind Turbine: without wind data they had 0 MW
const builder = fs.readFileSync(path.join(__dirname, '..', 'src', 'main', 'webapp', 'js', 'electrisim', 'supportingFunctions.js'), 'utf8');
assert(!/e\(symKey, ?"Wind Turbine"\)/.test(builder) && /e\(symKey, ?"Static Generator"\)/.test(builder), 'the drawing must not change the data');
console.log('import-layout.test.js OK');
