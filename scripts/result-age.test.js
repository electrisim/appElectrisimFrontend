/**
 * When results of a study are out of date (js/electrisim/results/resultAge.js): the key of a network changes with what a
 * study would get, and with nothing else.
 * Run: node scripts/result-age.test.js
 */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');

const js = path.join(__dirname, '..', 'src', 'main', 'webapp', 'js', 'electrisim');

function network() {
    const cells = {};
    const value = (data) => ({ attributes: Object.entries(data).map(([name, text]) => ({ name, value: text })) });
    const vertex = (id, type, data) => (cells[id] = { id, vertex: true, style: `shape=image;shapeELXXX=${type};strokeColor=black`, value: value(data) });
    const edge = (id, source, target, type = 'NotEditableLine', data = null) => (cells[id] = { id, edge: true, style: `shapeELXXX=${type};`, source, target, value: data && value(data) });
    const [a, b] = [vertex('a', 'Bus', { name: 'A', vn_kv: '20' }), vertex('b', 'Bus', { name: 'B', vn_kv: '20' })];
    const load = vertex('l', 'Load', { name: 'Town', p_mw: '5', cost_per_unit_by_currency: '{}' });
    const line = edge('k', a, b, 'Line', { name: 'Cable', length_km: '2', in_service: 'true' });
    edge('w', load, b);
    vertex('r', 'Result', {});
    cells.t = { id: 't', vertex: true, style: 'text;html=1', value: 'Note' };
    const set = (cell, name, text) => {
        const { attributes } = cell.value;
        const found = attributes.find((x) => x.name === name);
        if (found) found.value = text;
        else attributes.push({ name, value: text });
    };
    return { model: { cells }, a, b, load, line, set, edge };
}

(async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'el-age-'));
    fs.writeFileSync(path.join(tmp, 'package.json'), '{"type":"module"}');
    /** Copies a module and everything it imports. */
    (function copy(file) {
        const to = path.join(tmp, file);
        if (fs.existsSync(to)) return copy;
        const text = fs.readFileSync(path.join(js, file), 'utf8').replace(/\.js\?v=[0-9a-f]+/g, '.js');
        fs.mkdirSync(path.dirname(to), { recursive: true });
        fs.writeFileSync(to, text);
        for (const [, from] of text.matchAll(/^\s*(?:import|\}) .*?from '(\.[^']+)'/gm)) copy(path.join(path.dirname(file), from));
        return copy;
    }('results/resultAge.js'));
    const { networkKey } = await import(pathToFileURL(path.join(tmp, 'results/resultAge.js')).href);
    fs.rmSync(tmp, { recursive: true, force: true });

    const key = networkKey(network().model);
    const after = (change) => {
        const n = network();
        change(n);
        return networkKey(n.model);
    };
    const same = {
        'nothing': () => {},
        'a name': ({ a, set }) => set(a, 'name', 'Main'),
        'the costs': ({ load, set }) => set(load, 'cost_per_unit_by_currency', '{"EUR":1}'),
        'a colour': ({ a }) => { a.style += ';strokeColor=green'; },
        'results': ({ model }) => { model.cells.r.value = 'Town\nP[MW]: 5.000'; },
        'a note': ({ model }) => { model.cells.t.value = 'Another note'; },
        'Apply in a dialog where nothing was changed': ({ a, load, line, set }) => {
            set(a, 'vn_kv', '20.0');
            set(a, 'in_service', 'true');
            set(load, 'q_mvar', '0');
            set(load, 'p_mw', '5.000');
            set(load, 'const_z_percent', '');
            set(line, 'in_service', 'True');
            load.value.attributes.reverse();
        }
    };
    const other = {
        'a load': ({ load, set }) => set(load, 'p_mw', '6'),
        'a value that was not there': ({ load, set }) => set(load, 'scaling', '0.5'),
        'a load of nothing': ({ load, set }) => set(load, 'p_mw', '0'),
        'an outage': ({ line, set }) => set(line, 'in_service', 'false'),
        'an open switch': ({ model }) => {
            const cell = { id: 's', vertex: true, style: 'shapeELXXX=Switch', value: { attributes: [{ name: 'closed', value: 'false' }] } };
            model.cells.s = cell;
        },
        'a closed switch': ({ model }) => { model.cells.s = { id: 's', vertex: true, style: 'shapeELXXX=Switch', value: { attributes: [{ name: 'closed', value: 'true' }] } }; },
        'another busbar': ({ model, a }) => { model.cells.w.target = a; },
        'an open end': ({ line }) => { line.target = null; },
        'a line less': ({ model }) => { delete model.cells.k; },
        'a line more': ({ edge, a, b }) => edge('k2', a, b, 'Line', { length_km: '2' })
    };
    Object.entries(same).forEach(([what, change]) => assert.strictEqual(after(change), key, `${what} makes no difference`));
    Object.entries(other).forEach(([what, change]) => assert.notStrictEqual(after(change), key, `${what} makes the results out of date`));
    assert.strictEqual(new Set(Object.values(other).map(after)).size, Object.keys(other).length, 'each change gives another key');
    console.log('result-age: what makes results out of date is right');
})().catch((error) => {
    console.error(error);
    process.exit(1);
});
