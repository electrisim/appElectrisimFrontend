/**
 * The Load Flow dialog's settings reach the backend and are remembered in the diagram.
 *
 * Simulate > Load Flow runs loadflowOpenDss.js, which rebuilt the pandapower settings from a
 * fixed list of keys. Anything not on it never reached the request, so "External Grid Model"
 * (user model ESM004: the 380 kV bus stayed at the grid voltage with S"k max selected),
 * Max Iterations and Tolerance were silently dropped. The remembered settings also skipped
 * every radio of this dialog, and a module loaded under two ?v= suffixes runs twice.
 * Run: node scripts/load-flow-settings-path.test.js
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');

const webapp = path.join(__dirname, '../src/main/webapp');
let failed = 0;
function assert(cond, msg) {
    if (!cond) {
        failed++;
        console.error('FAIL:', msg);
    }
}

(async () => {
    // 1. Menu path: every dialog value reaches loadFlowPandaPower.
    const dss = fs.readFileSync(path.join(webapp, 'js/electrisim/loadflowOpenDss.js'), 'utf8');
    const start = dss.indexOf('function executePandapowerCoreLogic(e,n,t){');
    const endMarker = 'alert("Error executing Pandapower load flow: "+e.message)}}';
    const end = dss.indexOf(endMarker, start);
    assert(start >= 0 && end > start, 'executePandapowerCoreLogic found in loadflowOpenDss.js');
    if (start >= 0 && end > start) {
        const src = dss.slice(start, end + endMarker.length);
        const run = new Function('dssLog', 'dssWarn', 'globalThis', 'alert',
            `${src}\nreturn executePandapowerCoreLogic;`);
        const g = { loadFlowPandaPower() { g.ran = g.__electrisimPendingPandapowerParams; } };
        const core = run(() => {}, () => {}, g, () => {});
        core({
            frequency: '60', algorithm: 'nr', calculate_voltage_angles: 'auto', initialization: 'auto',
            maxIterations: '250', tolerance: '1e-8', enforceLimits: true, ext_grid_model: 'sk_max',
            run_control_trafo2w: true, run_control_trafo3w: false, run_control_shunt: false,
            exportPython: false, exportPandapowerResults: false, engine: 'pandapower'
        }, null, null);
        const p = g.ran || {};
        assert(p.ext_grid_model === 'sk_max', 'External Grid Model reaches the load flow (got ' + p.ext_grid_model + ')');
        assert(p.maxIterations === '250' && p.tolerance === '1e-8', 'Max Iterations and Tolerance reach the load flow');
        assert(p.frequency === '60' && p.enforceLimits === true && p.run_control === true, 'existing settings still normalised');
    }

    // 2. One ?v= per module across index.html and every import (two suffixes = two module copies).
    const versions = {};
    function scan(file) {
        const text = fs.readFileSync(file, 'utf8');
        const re = /([A-Za-z0-9_]+\.js)\?v=([A-Za-z0-9._-]+)/g;
        let m;
        while ((m = re.exec(text))) {
            (versions[m[1]] = versions[m[1]] || new Set()).add(m[2]);
        }
    }
    scan(path.join(webapp, 'index.html'));
    (function walk(dir) {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) walk(full);
            else if (entry.name.endsWith('.js') && entry.name !== 'app.min.js') scan(full);
        }
    })(path.join(webapp, 'js/electrisim'));
    for (const name of ['loadFlow.js', 'loadflowOpenDss.js', 'resultBoxes.js', 'loadFlowAnimation.js']) {
        const set = versions[name] || new Set();
        assert(set.size === 1, `${name} is loaded under one version (found ${[...set].join(', ') || 'none'})`);
    }

    // 3. Remembered settings keep the dialog's radios (LoadFlowDialog stores each radio group's
    //    container under the parameter id).
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'elx-lfset-'));
    fs.copyFileSync(path.join(webapp, 'js/electrisim/utils/studySettingsMemory.js'), path.join(tmp, 'studySettingsMemory.mjs'));
    const mem = await import(pathToFileURL(path.join(tmp, 'studySettingsMemory.mjs')).href);
    class LoadFlowDialog {}
    const dialog = new LoadFlowDialog();
    const radioGroup = (name, value) => ({
        querySelector: (sel) => (sel.includes(`[name="${name}"]`) && sel.includes(':checked') ? { value } : null)
    });
    dialog.parameters = [
        { id: 'frequency', type: 'radio', options: [{ value: '50', default: true }, { value: '60' }] },
        { id: 'ext_grid_model', type: 'radio', options: [{ value: 'ideal', default: true }, { value: 'sk_max' }, { value: 'sk_min' }] },
        { id: 'maxIterations', type: 'number', value: '100' }
    ];
    dialog.inputs = new Map([
        ['frequency', radioGroup('frequency', '60')],
        ['ext_grid_model', radioGroup('ext_grid_model', 'sk_max')],
        ['maxIterations', { value: '100' }]
    ]);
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
    dialog.graph = { getModel: () => ({ getRoot: () => root, beginUpdate() {}, endUpdate() {}, setValue(cell, v) { cell.value = v; } }) };
    let called = null;
    mem.rememberStudySettings(dialog, (v) => { called = v; })({ any: true });
    const saved = JSON.parse((attrs.find((a) => a.nodeName === 'electrisim_study_settings') || {}).nodeValue || '{}').loadFlow || {};
    assert(called && saved.ext_grid_model === 'sk_max' && saved.frequency === '60',
        'Load Flow radios are remembered: ' + JSON.stringify(saved));

    // ...and come back as the dialog's defaults next time.
    const again = new LoadFlowDialog();
    again.graph = dialog.graph;
    again.parameters = JSON.parse(JSON.stringify(dialog.parameters));
    mem.rememberStudySettings(again, () => {});
    const sk = again.parameters[1].options.find((o) => o.default);
    assert(sk && sk.value === 'sk_max', 'remembered External Grid Model is preselected');

    if (failed) {
        console.error(`load-flow-settings-path: ${failed} check(s) failed`);
        process.exit(1);
    }
    console.log('load-flow-settings-path: all checks passed');
})();
