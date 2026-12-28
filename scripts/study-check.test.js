/**
 * Before a study: what is still open in the network (js/electrisim/elementPanel/obstacles.js), in words for users.
 * Run: node scripts/study-check.test.js
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');

const js = path.join(__dirname, '..', 'src', 'main', 'webapp', 'js');

(async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'elx-study-'));
    try {
        fs.writeFileSync(path.join(tmp, 'package.json'), '{"type":"module"}');
        for (const file of ['elementPanel/fields.js', 'elementPanel/missing.js', 'elementPanel/obstacles.js', 'utils/connectionRules.js']) {
            fs.mkdirSync(path.dirname(path.join(tmp, file)), { recursive: true });
            fs.writeFileSync(path.join(tmp, file), fs.readFileSync(path.join(js, 'electrisim', file), 'utf8').replace(/\.js\?v=[0-9a-f]+/g, '.js'));
        }
        const load = (file) => import(pathToFileURL(path.join(tmp, file)).href);
        const { REFUSED, obstaclesIn, refusal } = await load('elementPanel/obstacles.js');
        const { checkConnections } = await load('utils/connectionRules.js');

        // 110 kV - transformer - 20 kV with a load, a switch between two busbars, an external grid.
        const data = {
            HV: ['Bus', { vn_kv: '110' }], MV: ['Bus', { vn_kv: '20' }], MV2: ['Bus', { vn_kv: '20' }], Grid: ['External Grid', {}], Load: ['Load', { p_mw: '0', q_mvar: '0' }],
            T1: ['Transformer', { sn_mva: '25', vn_hv_kv: '110', vn_lv_kv: '20', vk_percent: '12' }], CB: ['Switch', { closed: 'true' }]
        };
        const wires = [['Grid', 'HV'], ['T1', 'HV'], ['T1', 'MV'], ['CB', 'MV'], ['CB', 'MV2'], ['Load', 'MV2']];
        const network = ({ without = [], change = {}, drop = [] } = {}) => {
            const names = Object.keys(data).filter((name) => !drop.includes(name));
            const attrs = (name) => ({ name, ...data[name][1], ...(change[name] || {}) });
            const cells = names.map((name) => ({ id: name, isEdge: false, shape: data[name][0], style: '', name, attrs: attrs(name) }))
                .concat(wires.filter((_, i) => !without.includes(i)).filter((ends) => ends.every((end) => names.includes(end)))
                    .map(([source, target], i) => ({ id: `w${i}`, isEdge: true, shape: 'NotEditableLine', style: '', name: '', attrs: {}, source, target })));
            const elements = names.map((name) => ({ id: name, type: data[name][0], name, get: (key) => (key in attrs(name) ? attrs(name)[key] : null) }));
            return obstaclesIn(checkConnections(cells), elements);
        };
        const said = (what) => network(what).map(({ id, text }) => [id, text]);

        assert.deepStrictEqual(said(), [], 'complete, and a load without power is no obstacle');
        assert.deepStrictEqual(said({ without: [2] }), [['T1', 'Transformer "T1": 1 of 2 sides connected']]);
        assert.deepStrictEqual(said({ without: [3] }), [['CB', 'Switch "CB": 1 of 2 sides connected']]);
        assert.deepStrictEqual(said({ without: [5] }), [['Load', 'Load "Load" is not connected']]);
        assert.deepStrictEqual(said({ change: { T1: { sn_mva: '' } } }), [['T1', 'Transformer "T1": rated power missing']]);
        assert.deepStrictEqual(said({ change: { MV2: { vn_kv: '0' } } }).map(([id]) => id), ['MV2']);
        assert.deepStrictEqual(said({ drop: ['Grid'] }), [[null, 'No external grid supplies the network']]);
        assert.deepStrictEqual(obstaclesIn([], []), [], 'an empty page is no network');
        assert.ok(network({ without: [2] }).every(({ hint }) => /^[A-Z].*\.$/.test(hint)), 'every point says what to do');
        assert.deepStrictEqual(obstaclesIn([{ severity: 'error', code: 'line-voltage', cellId: 'L', title: 'x', detail: 'y' }, { severity: 'warning', code: 'unconnected', cellId: 'L', title: 'x', detail: 'y' }], []), [], 'what can be calculated is no obstacle');

        // An error of the server side of the diagram, for people.
        const error = 'Switch "a#7" must connect a bus to a line. Found 1 connection(s). (Imported models use one graph edge to the bus plus pp_import_switch_link on the switch.)';
        assert.ok(REFUSED.test(error) && REFUSED.test('Impedance must be connected to two buses') && !REFUSED.test("Cannot read properties of null (reading 'x')"));
        assert.strictEqual(refusal(error, (id) => (id === 'a#7' ? 'LV tie' : '')), 'Switch "LV tie" must connect a bus to a line. Found 1 connection(s).');
        console.log('study-check: what keeps a network from being calculated is right');
    } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
    }
})().catch((error) => {
    console.error(error);
    process.exit(1);
});
