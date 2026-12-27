/**
 * Elements the OpenDSS data collection does not know or reads with the wrong names (utils/openDssElements.js).
 * Run: node scripts/opendss-elements.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const JS = path.join(__dirname, '../src/main/webapp/js/electrisim');
const data = (text) => 'data:text/javascript;base64,' + Buffer.from(text).toString('base64');

(async () => {
    const shared = data('export const prepareNetworkData = (graph) => { if (graph.broken) throw new Error("broken"); return graph.shared; };');
    const operatingPoint = data('export const buildHarmonicOperatingPointNetwork = (g, hz, user, control) => ({ hz, user, control });');
    const { completeOpenDssElements, addOpenDssControllers } = await import(data(
        fs.readFileSync(path.join(JS, 'utils/openDssElements.js'), 'utf8')
            .replace(/'\.\/networkDataPreparation\.js[^']*'/, `'${shared}'`)
            .replace(/'\.\/harmonicOperatingPoint\.js[^']*'/, `'${operatingPoint}'`)));

    const graph = {
        shared: {
            0: { typ: 'PowerFlowOpenDss Parameters' },
            1: { typ: 'Impedance0', name: 'z', busFrom: 'a', busTo: 'b', rft_pu: '0.05', xft_pu: '0.1' },
            2: { typ: 'Asymmetric Load0', name: 'al', bus: 'b', p_a_mw: '1' },
            3: { typ: 'Transformer0', name: 't', parallel: '3', vk_percent: '99' },
            4: { typ: 'Generator', name: 'g', slack: 'true' },
            5: { typ: 'Load0', name: 'ld', const_z_percent: '0', const_i_percent: '20' },
            6: { typ: 'ParkController', name: 'pc', userFriendlyName: 'Park', in_service: 'true', mode: 'x' },
            7: { typ: 'PlantSupervisoryController', name: 'psc', in_service: 'false' }
        }
    };
    const collected = [
        { typ: 'Impedance', name: 'z', bus: 'a', r_ohm: 0 }, { typ: 'Transformer', name: 't', vk_percent: '10' },
        { typ: 'Generator', name: 'g' }, { typ: 'Load', name: 'ld', const_z_percent: 100, const_i_percent: 100 }
    ];
    const list = completeOpenDssElements(collected, graph);
    const byName = Object.fromEntries(list.map((e) => [e.name, e]));
    assert.strictEqual(list.length, 5, 'only the asymmetric load is new');
    assert.deepStrictEqual([byName.z.typ, byName.z.busTo, byName.z.xft_pu, byName.z.r_ohm], ['Impedance', 'b', '0.1', undefined]);
    assert.deepStrictEqual([byName.al.typ, byName.al.p_a_mw], ['Asymmetric Load', '1']);
    assert.deepStrictEqual([byName.t.parallel, byName.t.vk_percent], ['3', '10'], 'the rest stays as collected');
    assert.strictEqual(byName.g.slack, 'true');
    assert.deepStrictEqual([byName.ld.const_z_percent, byName.ld.const_i_percent], ['0', '20']);

    // Controllers go by name, with the load flow that stands in for them and the load flow dialog's defaults
    const parameters = { frequency: '60', user_email: 'u' };
    assert.deepStrictEqual(addOpenDssControllers(parameters, graph),
        [{ typ: 'ParkController', name: 'pc', id: undefined, userFriendlyName: 'Park', in_service: 'true' }]);
    assert.deepStrictEqual(parameters.operatingPointNetwork, { hz: '60', user: 'u', control: false });
    const plain = {};
    assert.deepStrictEqual(addOpenDssControllers(plain, { shared: {} }), []);
    assert.ok(!('operatingPointNetwork' in plain));

    // A diagram the shared builder cannot read is calculated as collected
    const warn = console.warn;
    console.warn = () => {};
    assert.deepStrictEqual(completeOpenDssElements([{ typ: 'Load', name: 'x' }], { broken: true }), [{ typ: 'Load', name: 'x' }]);
    console.warn = warn;

    // The other way round: what a pandapower load flow leaves out is named
    const { openDssOnlyNote } = await import(data(fs.readFileSync(path.join(JS, 'utils/openDssOnly.js'), 'utf8')));
    const cell = (kind, inService) => ({ style: `shape=x;shapeELXXX=${kind};a=1`, value: { getAttribute: () => inService } });
    const diagram = (...cells) => ({ getModel: () => ({ cells: { ...cells } }) });
    assert.strictEqual(openDssOnlyNote(diagram(cell('Load'), cell('PVSystem', 'false'))), null);
    assert.match(openDssOnlyNote(diagram(cell('PVSystem', 'true'), cell('PVSystem'), cell('Load 1ph'))), /2 × PVSystem, 1 × Load 1ph.*OpenDSS tab.*Static Generator/);

    // The load flow request carries the setting for loads outside 0.95-1.05 pu, and the dialog offers it
    assert.ok(fs.readFileSync(path.join(JS, 'loadflowOpenDss.js'), 'utf8').includes('loadVoltageRange:e.loadVoltageRange||"opendss"'));
    assert.ok(fs.readFileSync(path.join(JS, 'dialogs/LoadFlowDialog.js'), 'utf8').includes('id:"loadVoltageRange"'));
    console.log('✓ OpenDSS elements: completed from the shared builder; controllers named');
})().catch((error) => { console.error(error); process.exit(1); });
