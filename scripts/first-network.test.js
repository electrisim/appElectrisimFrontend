/**
 * Drawing a first network (what connects the elements is checked by auto-connect.test.js): new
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

    // A click on a shape in the panel that is no element of the network: in free space
    const { freeSpot } = await load('electrisim/sidebarInsert.js');
    const view = { x: 0, y: 0, width: 1000, height: 600 };
    assert.deepStrictEqual(freeSpot({ width: 60, height: 40 }, [], view), { x: 470, y: 280 }, 'the middle of the view');
    const second = freeSpot({ width: 60, height: 40 }, [{ x: 470, y: 280, width: 60, height: 40 }], view);
    assert.ok(second.y >= 280 + 40 + 20 || Math.abs(second.x - 470) >= 80, 'beside the first one');

    // A longer or shorter busbar does not move its leads
    const leadsCode = read('electrisim/utils/busbarLeads.js').replace(/^import .*$/gm, '')
        + '\nconst shapeFromStyle = (s) => /shapeELXXX=([^;]+)/.exec(s || "")?.[1];\nconst vertexKind = () => "bus";';
    const { keepLeads, leadsOf } = await import('data:text/javascript;base64,' + Buffer.from(leadsCode).toString('base64'));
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
    // One thing connects what is dropped, and a click adds an element once
    assert.ok(!/installDocking/.test(read('electrisim/connectionLock.js')) && /isNetworkCell\(a\[0\]\) \|\| this\.addClickHandler/.test(read('app.min.js')));
    assert.ok(read('electrisim/connectionLock.js').includes("if (!edge && fixedKind === 'bus' && movingKind === 'bus') return null;"));
    console.log('✓ First network: names, leads, missing values, new diagram and line');
})().catch((error) => { console.error(error); process.exit(1); });
