#!/usr/bin/env node
/**
 * The Protection Coordination dialog has three tabs (Fault scenario, Grading, Output), but its
 * `parameters` list holds only the open tab. The settings memory therefore saved and restored only
 * the Fault scenario tab: "Manual" time grading fell back to "Automatic" on every new run.
 * The dialog now lists all tabs in rememberedParameters() and gives their values in rememberedValues().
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
    const src = fs.readFileSync(path.join(webapp, 'js/electrisim/dialogs/ProtectionCoordinationDialog.js'), 'utf8');
    assert(/rememberedParameters\(\)\s*\{[\s\S]*faultParameters[\s\S]*gradingParameters[\s\S]*outputParameters/.test(src),
        'the dialog lists all three tabs for the settings memory');
    assert(/rememberedValues\(values\)/.test(src), 'the dialog gives the values of all tabs');

    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'elx-protmem-'));
    fs.copyFileSync(path.join(webapp, 'js/electrisim/utils/studySettingsMemory.js'), path.join(tmp, 'studySettingsMemory.mjs'));
    const mem = await import(pathToFileURL(path.join(tmp, 'studySettingsMemory.mjs')).href);

    const attrs = [];
    const node = {
        attributes: attrs,
        cloneNode() { return node; },
        setAttribute(k, v) {
            const a = attrs.find((x) => x.nodeName === k);
            if (a) a.nodeValue = v; else attrs.push({ nodeName: k, nodeValue: v });
        }
    };
    const root = { value: node };
    const graph = { getModel: () => ({ getRoot: () => root, beginUpdate() {}, endUpdate() {}, setValue(cell, v) { cell.value = v; } }) };

    class ProtectionCoordinationDialog {
        constructor() {
            this.graph = graph;
            this.faultParameters = [
                { id: 'fault_type', type: 'radio', options: [{ value: '3ph', default: true }, { value: '1ph' }] },
                { id: 'sc_fraction', type: 'number', value: '0.5' }
            ];
            this.gradingParameters = [
                { id: 'grading_mode', type: 'radio', options: [{ value: 'auto', default: true }, { value: 'manual' }] },
                { id: 't_diff', type: 'number', value: '0.3' }
            ];
            this.outputParameters = [{ id: 'show_curves', type: 'checkbox', value: true }];
            this.parameters = this.faultParameters;      // the open tab only, as in the dialog
            this.inputs = new Map();
        }
        rememberedParameters() { return [...this.faultParameters, ...this.gradingParameters, ...this.outputParameters]; }
        rememberedValues(values) { return { ...values }; }
    }

    // A run with Manual time grading, a 0.25 s margin and the fault near the start of the line.
    const first = new ProtectionCoordinationDialog();
    let ran = null;
    mem.rememberStudySettings(first, (v) => { ran = v; })({ fault_type: '3ph', sc_fraction: '0.02', grading_mode: 'manual', t_diff: '0.25', show_curves: false });
    const saved = JSON.parse((attrs.find((a) => a.nodeName === 'electrisim_study_settings') || {}).nodeValue || '{}').protectionCoordination || {};
    assert(ran && saved.grading_mode === 'manual' && saved.t_diff === '0.25' && saved.sc_fraction === '0.02' && saved.show_curves === false,
        'all tabs are saved: ' + JSON.stringify(saved));

    // The next time the dialog opens, every tab comes back.
    const again = new ProtectionCoordinationDialog();
    mem.rememberStudySettings(again, () => {});
    const mode = again.gradingParameters[0].options.find((o) => o.default);
    assert(mode && mode.value === 'manual', 'Manual time grading is preselected again');
    assert(again.gradingParameters[1].value === '0.25', 'the grading margin comes back');
    assert(again.faultParameters[1].value === '0.02', 'the fault location comes back');
    assert(again.outputParameters[0].value === false, 'the output options come back');

    // Dialogs without the hooks keep the old behaviour (their `parameters`).
    class LoadFlowDialog {}
    const lf = new LoadFlowDialog();
    lf.graph = graph;
    lf.parameters = [{ id: 'maxIterations', type: 'number', value: '100' }];
    lf.inputs = new Map([['maxIterations', { value: '50' }]]);
    mem.rememberStudySettings(lf, () => {})({ any: true });
    const all = JSON.parse(attrs.find((a) => a.nodeName === 'electrisim_study_settings').nodeValue);
    assert(all.loadFlow && all.loadFlow.maxIterations === '50' && all.protectionCoordination.grading_mode === 'manual',
        'other studies are saved as before, next to it');

    if (failed) {
        console.error(`protection-settings-memory: ${failed} check(s) failed`);
        process.exit(1);
    }
    console.log('protection-settings-memory: all checks passed');
})();
