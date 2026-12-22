#!/usr/bin/env node
/**
 * The Load Flow dialog has two tabs, Pandapower and OpenDSS, whose fields share ids (frequency,
 * algorithm, maxIterations, tolerance). The settings memory kept one flat map for the open tab and
 * the dialog always opened on Pandapower, so settings saved from an OpenDSS run (60 Hz, Admittance
 * loads in the CIGRE North American templates) never reached the OpenDSS tab: it opened at 50 Hz.
 * The dialog now keeps both engines and the one that ran last, and opens on that tab.
 * Run: node scripts/load-flow-engine-memory.test.js
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');

let failed = 0;
function assert(cond, msg) {
    if (cond) console.log('  ok ' + msg);
    else { failed++; console.error('  FAIL ' + msg); }
}

(async () => {
    const webapp = path.join(__dirname, '..', 'src', 'main', 'webapp');
    const src = fs.readFileSync(path.join(webapp, 'js/electrisim/dialogs/LoadFlowDialog.js'), 'utf8');
    assert(/createTabHeader\("Pandapower","pandapower","opendss"!==this\.currentTab\)/.test(src)
        && /createTabHeader\("OpenDSS","opendss","opendss"===this\.currentTab\)/.test(src),
        'the tab headers follow the open tab');

    // The two memory methods of the dialog, on a stand-in class with the same tab lists.
    const a = src.indexOf('applyRememberedSettings(e,t){');
    const b = src.indexOf('getDescription(){', a);
    assert(a >= 0 && b > a, 'applyRememberedSettings and rememberedValues found');
    const LoadFlowDialog = new Function(`return class LoadFlowDialog {
        constructor(graph) {
            this.graph = graph;
            this.inputs = new Map();
            this.pandapowerParameters = [
                { id: 'frequency', type: 'radio', options: [{ value: '50', default: true }, { value: '60' }] },
                { id: 'algorithm', type: 'radio', options: [{ value: 'nr', default: true }, { value: 'gs' }] },
                { id: 'tolerance', type: 'number', value: '1e-6' }
            ];
            this.opendssParameters = [
                { id: 'frequency', type: 'radio', options: [{ value: '50', default: true }, { value: '60' }, { value: '75' }] },
                { id: 'algorithm', type: 'radio', options: [{ value: 'Normal', default: true }, { value: 'Newton' }] },
                { id: 'loadmodel', type: 'radio', options: [{ value: 'Powerflow', default: true }, { value: 'Admittance' }] },
                { id: 'tolerance', type: 'number', value: '0.0001' }
            ];
            this.currentTab = 'pandapower';
            this.parameters = this.pandapowerParameters;
        }
        ${src.slice(a, b)}
    };`)();

    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'elx-lfeng-'));
    fs.copyFileSync(path.join(webapp, 'js/electrisim/utils/studySettingsMemory.js'), path.join(tmp, 'studySettingsMemory.mjs'));
    const mem = await import(pathToFileURL(path.join(tmp, 'studySettingsMemory.mjs')).href);

    function graphWith(settings) {
        const attrs = settings ? [{ nodeName: 'electrisim_study_settings', nodeValue: JSON.stringify(settings) }] : [];
        const node = {
            attributes: attrs,
            cloneNode() { return node; },
            setAttribute(k, v) {
                const x = attrs.find((y) => y.nodeName === k);
                if (x) x.nodeValue = v; else attrs.push({ nodeName: k, nodeValue: v });
            }
        };
        const root = { value: node };
        return {
            stored: () => JSON.parse((attrs.find((x) => x.nodeName === 'electrisim_study_settings') || {}).nodeValue || '{}'),
            getModel: () => ({ getRoot: () => root, beginUpdate() {}, endUpdate() {}, setValue(cell, v) { cell.value = v; } })
        };
    }
    const chosen = (params, id) => (params.find((p) => p.id === id).options.find((o) => o.default) || {}).value;
    const valueOf = (params, id) => params.find((p) => p.id === id).value;

    // 1. A file saved before this change: one flat map from an OpenDSS run.
    let d = new LoadFlowDialog(graphWith({ loadFlow: { frequency: '60', algorithm: 'Normal', loadmodel: 'Admittance', tolerance: '0.0001', controlmode: 'Static' } }));
    mem.rememberStudySettings(d, () => {});
    assert(d.currentTab === 'opendss' && d.parameters === d.opendssParameters, 'old OpenDSS settings open the OpenDSS tab');
    assert(chosen(d.opendssParameters, 'frequency') === '60' && chosen(d.opendssParameters, 'loadmodel') === 'Admittance',
        'old OpenDSS settings select 60 Hz and Admittance on the OpenDSS tab');
    assert(chosen(d.pandapowerParameters, 'frequency') === '50', 'the Pandapower tab keeps its own defaults');

    // 2. A file saved before this change from a Pandapower run: unchanged behaviour.
    d = new LoadFlowDialog(graphWith({ loadFlow: { frequency: '60', algorithm: 'gs', tolerance: '1e-8' } }));
    mem.rememberStudySettings(d, () => {});
    assert(d.currentTab === 'pandapower', 'old Pandapower settings keep the Pandapower tab');
    assert(chosen(d.pandapowerParameters, 'frequency') === '60' && chosen(d.pandapowerParameters, 'algorithm') === 'gs'
        && valueOf(d.pandapowerParameters, 'tolerance') === '1e-8', 'old Pandapower settings are restored');
    assert(chosen(d.opendssParameters, 'frequency') === '50', 'the OpenDSS tab keeps its own defaults');

    // 3. The format of the CIGRE North American templates.
    const lv = fs.readFileSync(path.join(webapp, 'templates/testing_with_other_software/verification_cigre_na_lv_tb575.drawio'), 'utf8');
    const attr = /electrisim_study_settings="([^"]*)"/.exec(lv);
    const tpl = attr && JSON.parse(attr[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&'));
    assert(tpl && tpl.loadFlow.engine === 'opendss' && tpl.loadFlow.opendss.frequency === '60'
        && tpl.loadFlow.opendss.loadmodel === 'Admittance', 'the NA LV template stores OpenDSS, 60 Hz, Admittance');
    const g = graphWith(tpl);
    d = new LoadFlowDialog(g);
    let ran = null;
    const run = mem.rememberStudySettings(d, (v) => { ran = v; });
    assert(d.currentTab === 'opendss' && chosen(d.opendssParameters, 'frequency') === '60'
        && chosen(d.opendssParameters, 'loadmodel') === 'Admittance', 'the NA LV template opens on OpenDSS at 60 Hz with Admittance');

    // 4. Running keeps the other engine's settings and records the engine.
    run({ frequency: '60', algorithm: 'Newton', loadmodel: 'Admittance', tolerance: '0.0001', engine: 'opendss' });
    let saved = g.stored().loadFlow;
    assert(ran && saved.engine === 'opendss' && saved.opendss.algorithm === 'Newton' && !('engine' in saved.opendss),
        'an OpenDSS run saves its values under opendss');
    d = new LoadFlowDialog(g);
    const run2 = mem.rememberStudySettings(d, () => {});
    d.currentTab = 'pandapower'; d.parameters = d.pandapowerParameters;   // the user switches tab
    run2({ frequency: '60', algorithm: 'nr', tolerance: '1e-8', engine: 'pandapower', run_control: false });
    saved = g.stored().loadFlow;
    assert(saved.engine === 'pandapower' && saved.pandapower.tolerance === '1e-8' && !('run_control' in saved.pandapower),
        'a Pandapower run saves its values under pandapower');
    assert(saved.opendss && saved.opendss.algorithm === 'Newton' && saved.opendss.loadmodel === 'Admittance',
        'the OpenDSS settings survive a Pandapower run');
    d = new LoadFlowDialog(g);
    mem.rememberStudySettings(d, () => {});
    assert(d.currentTab === 'pandapower' && chosen(d.pandapowerParameters, 'frequency') === '60'
        && chosen(d.opendssParameters, 'algorithm') === 'Newton', 'both tabs come back, on the engine that ran last');

    if (failed) {
        console.error(`load-flow-engine-memory: ${failed} check(s) failed`);
        process.exit(1);
    }
    console.log('load-flow-engine-memory: all checks passed');
})();
