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

    // Copies: a name of their own, unless nothing else has it
    const { copyName, renameCopies } = await load('electrisim/utils/elementNames.js');
    assert.strictEqual(copyName('Load 3', 'Load', ['Load 3', 'Load 7']), 'Load 8');
    assert.strictEqual(copyName('Cable 240', 'Line', ['Cable 240']), 'Cable 240 (2)', 'a number in a name of one\'s own is no counter');
    assert.strictEqual(copyName('T1 110/20 (2)', 'Transformer', ['T1 110/20', 'T1 110/20 (2)']), 'T1 110/20 (3)');
    const original = cell('Feeder', 'shapeELXXX=Load', [{ value: 'Feeder' }]);
    const twins = [cell('Feeder', 'shapeELXXX=Load;x=1', [{ value: 'Feeder' }]), cell('Feeder', 'shapeELXXX=Load'), cell('Only here', 'shapeELXXX=Load')];
    const group = { style: 'group', children: [cell('Feeder', 'shapeELXXX=Load')] };
    const pasted = { original, ...twins, g: group, h: group.children[0] };
    renameCopies({ getModel: () => ({ cells: pasted, beginUpdate() {}, endUpdate() {}, setValue: (c, v) => { c.value = v; } }) }, [...twins, group]);
    assert.deepStrictEqual([...twins, group.children[0]].map((c) => c.value.getAttribute('name')), ['Feeder (2)', 'Feeder (3)', 'Only here', 'Feeder (4)']);
    assert.strictEqual(twins[0].children[0].value, 'Feeder (2)');
    assert.strictEqual(original.value.getAttribute('name'), 'Feeder');
    assert.ok(/pasteElements = function[\s\S]{0,600}processClonedCellsForPlaceholders/.test(read('app.min.js')), 'Ctrl+V, too');

    const { okButton } = await load('electrisim/utils/dialogKeyboard.js');
    const button = (textContent, more) => ({ textContent, disabled: false, classList: { contains: () => false }, ...more });
    const row = [button('Import'), button('Run all tests'), button('Cancel'), button(' ▶ Calculate '), button('Apply', { disabled: true }), button('OK', { classList: { contains: () => true } })];
    assert.strictEqual(okButton(row), row[3], 'the last one that can be pressed; draw.io\'s own dialogs are left alone');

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
    // FACTS and DC lines from the palette: every zero here ended the load flow in "divide by zero"
    const facts = [el('S', 'SVC', { set_vm_pu: '0', x_l_ohm: '0', x_cvar_ohm: '0' }, { bus: 'B1' }), el('D', 'DC Line', { vm_from_pu: '1', vm_to_pu: '0' }, {}),
        el('Q', 'SSC', { set_vm_pu: '1.02' }, {}), el('X', 'TCSC', { x_l_ohm: '1', x_cvar_ohm: '-10' }, {})];
    assert.deepStrictEqual(mv.findMissingValues(facts).map((m) => `${m.id}:${m.fields.map((f) => f.attr)}`),
        ['S:set_vm_pu,x_l_ohm,x_cvar_ohm', 'D:vm_to_pu']);
    p = mv.proposeVoltages(facts);
    assert.deepStrictEqual([p.S, p.D, p.Q], [{ set_vm_pu: { value: 1, from: 'usual' } }, { vm_to_pu: { value: 1, from: 'usual' } }, undefined]);
    p = mv.proposeVoltages(net, { T: { vn_hv_kv: '10', vn_lv_kv: '0,4' } });
    assert.deepStrictEqual([p.B1.vn_kv.value, p.B2.vn_kv.value, p.B3.vn_kv.value], [10, 0.4, 0.4], 'from the transformer to its busbars');
    const types = [{ name: 'a', vn_hv_kv: 110, vn_lv_kv: 20 }, { name: 'b', vn_hv_kv: 20, vn_lv_kv: 0.4 }, { name: 'c', vn_hv_kv: 110, vn_lv_kv: 21 }];
    assert.deepStrictEqual(mv.fittingTransformers(types, 110, 20).map((t) => t.name), ['a', 'c']);
    assert.strictEqual(mv.fittingTransformers(types, 500, 3).length, 3, 'nothing fits: all of them');

    // A click on a symbol in the panel: at the selected busbar, which grows when it is full, or in free space
    const shared = 'data:text/javascript;base64,' + Buffer.from(read('electrisim/utils/connectionRules.js')).toString('base64');
    const code = read('electrisim/sidebarInsert.js').replace(/import [^;]*connectionRules[^;]*;/, `import { shapeFromStyle, vertexKind } from '${shared}';`)
        .replace(/import [^;]*elementDocking[^;]*;/, 'const terminalsOf = () => [];');
    const { freeSpot, spotAtBus } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
    const view = { x: 0, y: 0, width: 1000, height: 600 };
    assert.deepStrictEqual(freeSpot({ width: 60, height: 40 }, [], view), { x: 470, y: 280 }, 'the middle of the view');
    const second = freeSpot({ width: 60, height: 40 }, [{ x: 470, y: 280, width: 60, height: 40 }], view);
    assert.ok(second.y >= 280 + 40 + 20 || Math.abs(second.x - 470) >= 80, 'beside the first one');
    const bar = { x: 100, y: 200, width: 160, height: 10 };
    const size = { width: 44, height: 56 };
    let spot = spotAtBus(size, bar, [], 1);
    assert.deepStrictEqual([spot.x, spot.extend], [160, 0], 'the middle of the busbar');
    spot = spotAtBus(size, bar, [{ x: 160, y: 120, width: 56, height: 56 }], 1);
    assert.deepStrictEqual([spot.x, spot.extend], [160, 0], 'a source above the bar does not take the place below');
    spot = spotAtBus(size, bar, [{ x: 160, y: 240, width: 44, height: 56 }], 1);
    assert.ok(spot.x >= 160 + 44 + 62 && spot.extend > 0 && spot.x + 22 < 260 + spot.extend, 'full: the busbar gets longer and reaches the new symbol');

    // A longer or shorter busbar does not move its leads
    const docking = read('electrisim/elementDocking.js').replace(/^import .*$/gm, '').replace(/ELEMENT_TYPES\[/g, '({})[')
        + '\n;export const nothing = 0;';
    const { keepLeads } = await import('data:text/javascript;base64,' + Buffer.from(docking).toString('base64'));
    const busbar = { geometry: { x: 50, y: 0, width: 400, height: 10 } };
    const lead = { source: {}, target: busbar, style: 'entryX=0.25;entryY=0.5;exitX=0.5' };
    const out = { source: busbar, target: {}, style: 'exitX=1;exitY=0.5' };
    busbar.edges = [lead, out];
    keepLeads({ model: { setStyle: (c, st) => { c.style = st; } } }, busbar, { x: 100, y: 0, width: 200, height: 10 });
    assert.strictEqual(lead.style, 'entryX=0.25;entryY=0.5;exitX=0.5', '100 + 0.25 * 200 = 50 + 0.25 * 400; the other end stays');
    assert.strictEqual(out.style, 'exitX=0.625;exitY=0.5', '300 = 50 + 0.625 * 400');
    busbar.geometry = { x: 50, y: 0, width: 100, height: 10 };
    keepLeads({ model: { setStyle: (c, st) => { c.style = st; } } }, busbar, { x: 50, y: 0, width: 400, height: 10 });
    assert.strictEqual(out.style, 'exitX=1;exitY=0.5', 'beyond the end of a shorter bar: at the end');
    // Leads go with a deleted element; lines, which have data, stay
    const { leadsOf } = await import('data:text/javascript;base64,' + Buffer.from(docking
        + '\nconst shapeFromStyle = (s) => /shapeELXXX=([^;]+)/.exec(s || "")?.[1];').toString('base64'));
    const cable = { style: 'shapeELXXX=Line' }, wire = { style: 'shapeELXXX=NotEditableLine' }, chosen = { style: 'shapeELXXX=NotEditableLine' };
    assert.deepStrictEqual(leadsOf([{ edges: [cable, wire, chosen] }, chosen, { edges: [wire] }]), [wire]);
    // Dragged or clicked, a symbol gets its parameters in one place
    assert.strictEqual(read('app.min.js').split('configureExternalGridAttributes(graph, cell)').length, 2);
    assert.ok(/dragSource\.placeElement\(/.test(read('electrisim/sidebarInsert.js')) && /this\.placeElement\(a, this\.currentGraph/.test(read('app.min.js')));

    // The save dialog of the operating system does not stand between a new user and the first symbol
    const gallery = read('electrisim/templateGallery.js');
    assert.ok(/ui\.mode == App\.MODE_DEVICE\)[\s\S]{0,260}null, null, true,/.test(gallery), 'a new diagram opens without asking where to save it');
    assert.ok(read('app.min.js').includes('suggestedName: null != a ? a : void 0'), 'and the first save proposes its name');
    // A connection drawn from busbar to busbar is a line, not a mistake
    assert.ok(read('electrisim/connectionLock.js').includes("if (!edge && fixedKind === 'bus' && movingKind === 'bus') return null;"));
    console.log('✓ First network: docking, names, missing values, new diagram and line');
})().catch((error) => { console.error(error); process.exit(1); });
