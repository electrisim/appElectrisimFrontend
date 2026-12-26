/**
 * Checks the pure parts of the navigator map (js/electrisim/navigatorMap.js): voltage bands,
 * legend labels, panel sizing and the model-to-map transform.
 * Run: node scripts/navigator-map.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const read = (file) => fs.readFileSync(path.join(__dirname, '..', 'src', 'main', 'webapp', 'js', 'electrisim', file), 'utf8').replace(/^import .*$/gm, '').replace(/^export /gm, '');
const sandbox = vm.createContext({ window: {}, console });
vm.runInContext(read('utils/voltageLevels.js'), sandbox);
vm.runInContext(read('navigatorMap.js'), sandbox);
const nav = sandbox.window.ElectrisimNavigatorMap;

let failed = 0;
function eq(name, got, want) {
    const ok = JSON.stringify(got) === JSON.stringify(want);
    if (!ok) failed++;
    console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  got ' + JSON.stringify(got) + ', want ' + JSON.stringify(want)));
}
function near(a, b) { return Math.abs(a - b) < 1e-9; }

// voltage bands
const band = (kv) => nav._bandIndex(kv);
eq('400 kV and 380 kV share the top band', [band(400), band(380), band(300)], [0, 0, 0]);
eq('220 / 275 kV', [band(220), band(275), band(299.9)], [1, 1, 1]);
eq('110 / 132 / 150 kV', [band(110), band(132), band(150)], [2, 2, 2]);
eq('33 / 66 kV', [band(33), band(66)], [3, 3]);
eq('MV 13.8-22 kV', [band(13.8), band(15), band(20)], [4, 4, 4]);
eq('MV up to 11 kV', [band(11), band(6), band(1)], [5, 5, 5]);
eq('LV', [band(0.4), band(0.69)], [6, 6]);
eq('no voltage: no band', [band(0), band(NaN), band(-1), band(nav._parseKv('')), band(nav._parseKv(null))], [-1, -1, -1, -1, -1]);
eq('decimal comma is read', nav._parseKv(' 0,4 '), 0.4);
eq('every band has a colour, bar and line width', nav._BANDS.every((b) => /^#[0-9a-f]{6}$/.test(b.color) && b.bar > 0 && b.line > 0), true);
eq('higher voltage draws wider bars', nav._BANDS.every((b, i, a) => i === 0 || a[i - 1].bar > b.bar), true);
eq('band colours are distinct', new Set(nav._BANDS.map((b) => b.color)).size, nav._BANDS.length);

// legend
const legend = nav._legendEntries({ '380': 629, '220': 1748, '150': 412, '110': 80 });
eq('legend groups levels per band, highest first',
    legend.map((e) => e.label), ['380 kV', '220 kV', '150/110 kV']);
eq('legend for an offshore farm',
    nav._legendEntries({ '400': 2, '275': 4, '66': 10, '15': 3, '0.69': 60, '0.4': 2 }).map((e) => e.label),
    ['400 kV', '275 kV', '66 kV', '15 kV', '0.69/0.4 kV']);
eq('more than three levels in a band are cut',
    nav._legendEntries({ '22': 1, '20': 1, '15': 1, '13.8': 1, '6': 1 }).map((e) => e.label), ['22/20/15/… kV', '6 kV']);
eq('no levels, no legend', nav._legendEntries({}), []);

// sizing
eq('width is clamped', [nav._clampWidth(50, 2000), nav._clampWidth(5000, 2000), nav._clampWidth('x', 2000)], [170, 560, 240]);
eq('width never exceeds half the diagram area', nav._clampWidth(400, 600), 300);
eq('tall content is limited to 1.15 x width', nav._mapHeight(200, 100, 1000, 0), 230);
eq('wide content gets at least 0.42 x width', nav._mapHeight(200, 1000, 10, 0), 84);
eq('height respects the room left', nav._mapHeight(200, 100, 1000, 120), 120);

// transform: content centred, aspect kept, padding respected
const b = { x: -500, y: 100, width: 1000, height: 500 };
const T = nav._fitTransform(b, 228, 200);
const left = T.ox + b.x * T.k, right = T.ox + (b.x + b.width) * T.k;
const top = T.oy + b.y * T.k, bottom = T.oy + (b.y + b.height) * T.k;
eq('content is centred horizontally', near((left + right) / 2, 114), true);
eq('content is centred vertically', near((top + bottom) / 2, 100), true);
eq('content fits inside the padding', left >= 7 - 1e-9 && right <= 221 + 1e-9 && top >= 7 - 1e-9 && bottom <= 193 + 1e-9, true);
const single = nav._fitTransform({ x: 10, y: 10, width: 0, height: 0 }, 228, 200);
eq('a single point does not break the transform', isFinite(single.k) && isFinite(single.ox) && isFinite(single.oy), true);

if (failed) {
    console.error(failed + ' check(s) failed');
    process.exit(1);
}
console.log('PASS navigator map helpers');
