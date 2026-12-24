/**
 * Drawing a first network: symbols dropped on busbars are connected (utils/connectionRules.js planDocking), new
 * symbols get their own names (utils/elementNames.js), values a study needs are asked for (utils/missingValues.js),
 * and the way to a new diagram and to a line is not blocked.
 * Run: node scripts/first-network.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const JS = path.join(__dirname, '../src/main/webapp/js');
const read = (file) => fs.readFileSync(path.join(JS, file), 'utf8');
const load = (file) => import('data:text/javascript;base64,' + Buffer.from(read(file)).toString('base64'));

(async () => {
    const { planDocking, pinPosition } = await load('electrisim/utils/connectionRules.js');
    const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} is not ${b}`);
    const bus = { id: 'B1', x: 100, y: 200, width: 200, height: 10 };           // the bar is at y = 205
    const load1 = { x: 150, y: 190, width: 44, height: 56 };
    let plan = planDocking(load1, [[0.5, 0]], [bus]);
    assert.deepStrictEqual([plan.dx, load1.y + plan.dy], [0, 240], 'a load goes below, on the grid');
    assert.deepStrictEqual(plan.links.map((l) => [l.bus, l.at.x, l.at.y]), [['B1', 0.36, 0.5]], 'straight up to the busbar');
    plan = planDocking({ x: 150, y: 190, width: 56, height: 56 }, [[0.5, 1]], [bus]);
    assert.strictEqual(190 + plan.dy + 56 < 205, true, 'an external grid (terminal below) goes above');
    plan = planDocking({ x: 280, y: 190, width: 44, height: 56 }, [[0.5, 0]], [bus]);
    near(280 + 22 + plan.dx, 290);                                              // not beyond the end of the busbar
    plan = planDocking({ x: 150, y: 226, width: 44, height: 56 }, [[0.5, 0]], [bus]);
    assert.deepStrictEqual([plan.dx, plan.dy, plan.links.length], [0, 0, 1], 'next to the busbar: connected where it is');
    plan = planDocking({ x: 150, y: 260, width: 44, height: 56 }, [[0.5, 0]], [bus]);
    assert.strictEqual(plan.links.length, 0, 'too far away: not connected');
    // A transformer between two busbars takes both
    const lower = { id: 'B2', x: 100, y: 300, width: 200, height: 10 };
    plan = planDocking({ x: 150, y: 224, width: 37, height: 60 }, [[0.5, 0], [0.5, 1]], [bus, lower]);
    assert.deepStrictEqual(plan.links.map((l) => l.bus).sort(), ['B1', 'B2']);
    // A terminal on the side leaves sideways, so that the line does not cross the symbol
    plan = planDocking({ x: 150, y: 195, width: 56, height: 20 }, [[0, 0.5], [1, 0.5]], [bus]);
    assert.strictEqual(plan.links.length, 1, 'only one terminal of an impedance on the same busbar');
    assert.ok(100 + plan.links[0].at.x * 200 < 150, 'to the left of the symbol');
    // A vertical busbar
    plan = planDocking({ x: 190, y: 300, width: 56, height: 56 }, [[0, 0.5]], [{ id: 'V', x: 200, y: 200, width: 10, height: 300 }]);
    assert.ok(190 + plan.dx > 210 && plan.links[0].at.x === 0.5, 'beside a vertical busbar');
    const turned = pinPosition({ x: 0, y: 0, width: 56, height: 36 }, [0, 0.5], { rotation: 90 });
    near(turned.x, 28);
    near(turned.y, -10);

    const { nextName, numberNames } = await load('electrisim/utils/elementNames.js');
    assert.strictEqual(nextName('Bus', []), 'Bus 1');
    assert.strictEqual(nextName('Bus', ['Bus', 'Bus 7', 'Bus bar 9', 'Busbar 3']), 'Bus 8');
    const cell = (name, style = '', children = []) => {
        const value = (n) => ({ getAttribute: () => n, setAttribute: (k, v) => { n = v; }, cloneNode: () => value(n) });
        return { value: value(name), style, children };
    };
    const cells = { a: cell('Bus 2') };
    const fresh = [cell('Bus', '', [{ value: 'Bus' }]), cell('-', 'shapeELXXX=Transformer;x=1'), cell('BESS BUSBAR 1')];
    fresh.forEach((c, i) => { cells['n' + i] = c; });
    numberNames({ getModel: () => ({ cells, beginUpdate() {}, endUpdate() {}, setValue: (c, v) => { c.value = v; } }) }, fresh);
    assert.deepStrictEqual(fresh.map((c) => c.value.getAttribute('name')), ['Bus 3', 'Transformer 1', 'BESS BUSBAR 1']);
    assert.strictEqual(fresh[0].children[0].value, 'Bus 3', 'the label follows');

    const mv = await load('electrisim/utils/missingValues.js');
    const el = (id, shape, attrs, ends) => ({ id, shape, name: id, attrs, ends });
    const net = [
        el('L', 'Load', { p_mw: '0', q_mvar: '0' }, { bus: 'B3' }),
        el('T', 'Transformer', { sn_mva: '0', vn_hv_kv: '0', vn_lv_kv: '0', vk_percent: '10' }, { hv: 'B1', lv: 'B2' }),
        el('B1', 'Bus', { vn_kv: '0' }), el('B2', 'Bus', { vn_kv: '0' }), el('B3', 'Bus', { vn_kv: '0' }),
        el('W', 'Line', { length_km: '1', r_ohm_per_km: '0', x_ohm_per_km: '0,1' }, { a: 'B2', b: 'B3' }),
        el('S', 'Shunt Reactor', { vn_kv: '' }, { bus: 'B3' }),
        el('off', 'Bus', { vn_kv: '0', in_service: 'false' }), el('old', 'Transformer', { sn_mva: '5', vn_hv_kv: '20', vn_lv_kv: '0.4' }, {})
    ];
    assert.deepStrictEqual(mv.findMissingValues(net).map((m) => `${m.id}:${m.fields.map((f) => f.attr)}`),
        ['B1:vn_kv', 'B2:vn_kv', 'B3:vn_kv', 'T:sn_mva,vn_hv_kv,vn_lv_kv', 'S:vn_kv'],
        'busbars first; one of R and X is enough; nothing for what is off or does not have the attribute');
    assert.deepStrictEqual(mv.findMissingValues([el('C', 'Line', { length_km: '1', r_ohm_per_km: '0', x_ohm_per_km: '-3' }, {}),
        el('N', 'Transformer', { sn_mva: '9', vn_hv_kv: '1', vn_lv_kv: '1', vk_percent: '-4' }, {})]), [], 'negative values are values');
    assert.deepStrictEqual(mv.findUsefulValues(net).map((m) => m.id), ['L'], 'a load of 0 is offered, not demanded');
    let p = mv.proposeVoltages(net, { B1: { vn_kv: '110' }, B2: { vn_kv: '20' } });
    assert.deepStrictEqual([p.T.vn_hv_kv.value, p.T.vn_lv_kv.value, p.B3.vn_kv.value, p.B3.vn_kv.from, p.S.vn_kv.value], [110, 20, 20, 'B2', 20]);
    p = mv.proposeVoltages(net, { B1: { vn_kv: '20' }, B2: { vn_kv: '110' } });
    assert.deepStrictEqual([p.T.vn_hv_kv.value, p.T.vn_lv_kv.value], [110, 20], 'drawn upside down: HV stays the higher one');
    p = mv.proposeVoltages(net, { T: { vn_hv_kv: '10', vn_lv_kv: '0,4' } });
    assert.deepStrictEqual([p.B1.vn_kv.value, p.B2.vn_kv.value, p.B3.vn_kv.value], [10, 0.4, 0.4], 'from the transformer to its busbars');
    const types = [{ name: 'a', vn_hv_kv: 110, vn_lv_kv: 20 }, { name: 'b', vn_hv_kv: 20, vn_lv_kv: 0.4 }, { name: 'c', vn_hv_kv: 110, vn_lv_kv: 21 }];
    assert.deepStrictEqual(mv.fittingTransformers(types, 110, 20).map((t) => t.name), ['a', 'c']);
    assert.strictEqual(mv.fittingTransformers(types, 500, 3).length, 3, 'nothing fits: all of them');

    // The save dialog of the operating system does not stand between a new user and the first symbol
    const gallery = read('electrisim/templateGallery.js');
    assert.ok(/ui\.mode == App\.MODE_DEVICE\)[\s\S]{0,260}null, null, true,/.test(gallery), 'a new diagram opens without asking where to save it');
    assert.ok(read('app.min.js').includes('suggestedName: null != a ? a : void 0'), 'and the first save proposes its name');
    // A connection drawn from busbar to busbar is a line, not a mistake
    assert.ok(read('electrisim/connectionLock.js').includes("if (!edge && fixedKind === 'bus' && movingKind === 'bus') return null;"));
    console.log('✓ First network: docking, names, missing values, new diagram and line');
})().catch((error) => { console.error(error); process.exit(1); });
