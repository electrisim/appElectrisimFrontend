// gridFormingEmt.js - Grid-Forming STATCOM EMT Test runner (the sized STATCOM and bank in the time domain)
import { GridFormingEmtDialog } from './dialogs/GridFormingEmtDialog.js?v=7a34fbb8a8';
import { GridFormingEmtResultsDialog } from './dialogs/GridFormingEmtResultsDialog.js?v=b15b3c07ed';
import { GridFormingStatcomDialog, GRID_FORMING_REQUIREMENT_SETS } from './dialogs/GridFormingStatcomDialog.js?v=9cafd30fa5';
import ENV from './config/environment.js?v=d8318d17a9';
import { prepareNetworkData } from './utils/networkDataPreparation.js?v=fa0ac730a5';
import {
    startSimulationProgress,
    settleSimulationProgress,
    formatDurationMs,
    isAbortError
} from './utils/simulationProgressOverlay.js?v=c78285574e';

const SETTINGS_ATTR = 'electrisim_study_settings';

function getUserEmail() {
    try {
        const userStr = localStorage.getItem('user');
        if (userStr) {
            const user = JSON.parse(userStr);
            if (user?.email) return user.email;
        }
    } catch (e) { /* ignore */ }
    return 'unknown@user.com';
}

function savedStudySettings(graph, key) {
    try {
        const attrs = graph?.getModel?.().getRoot?.()?.value?.attributes;
        if (!attrs) return {};
        for (let i = 0; i < attrs.length; i++) {
            if (attrs[i].nodeName === SETTINGS_ATTR) {
                const all = JSON.parse(attrs[i].nodeValue);
                return (all && typeof all[key] === 'object' && all[key]) || {};
            }
        }
    } catch (e) { /* defaults */ }
    return {};
}

/**
 * The sizing settings the test is built on: the defaults of the sizing dialog, then the chosen
 * requirement set, then the sizing settings remembered in the diagram when they were made for the
 * same set (or always, for the custom set).
 */
export function sizingSettingsFor(editorUi, graph, requirementSet) {
    const out = {};
    try {
        const dialog = new GridFormingStatcomDialog(editorUi);
        (dialog.parameters || []).forEach((p) => {
            if (!p || !p.id || p.type === 'section') return;
            if (p.type === 'checkbox') out[p.id] = !!p.value;
            else if (p.type === 'select' || p.type === 'radio') {
                const opts = p.options || [];
                const pick = opts.find((o) => o.default) || opts[0];
                if (pick) out[p.id] = String(pick.value);
            } else if (p.value != null) out[p.id] = String(p.value);
        });
    } catch (e) { /* the backend has its own defaults */ }
    const setValues = GRID_FORMING_REQUIREMENT_SETS[requirementSet]?.values;
    if (setValues) Object.assign(out, setValues);
    const saved = savedStudySettings(graph, 'gridFormingStatcom');
    if (saved && typeof saved === 'object' && (requirementSet === 'custom' || saved.requirement_set === requirementSet)) {
        Object.assign(out, saved);
    }
    if (requirementSet !== 'custom') out.requirement_set = requirementSet;
    return out;
}

async function runGridFormingEmt(editorUi, graph, values) {
    const simProgress = startSimulationProgress({
        title: 'Grid-forming STATCOM EMT test progress',
        statusText: 'Sizing the STATCOM, then simulating the grid events in the time domain…',
        filePrefix: 'grid-forming-emt'
    });
    try {
        const saved = savedStudySettings(graph, 'loadFlow');
        const flag = (key) => (key in saved ? !!saved[key] : true);
        const rc2 = flag('run_control_trafo2w');
        const rc3 = flag('run_control_trafo3w');
        const rcs = flag('run_control_shunt');
        const named = {};
        Object.keys(values || {}).forEach((key) => { if (!/^\d+$/.test(key)) named[key] = values[key]; });
        const sizing = sizingSettingsFor(editorUi, graph, named.requirement_set || 'pse_grid_forming');
        if (named.statcom_id) sizing.statcom_id = named.statcom_id;
        if (named.frequency) sizing.frequency = named.frequency;
        const simulationParameters = {
            ...named,
            typ: 'GridFormingStatcomEmt Parameters',
            sizing_json: JSON.stringify(sizing),
            pcc_bus_id: sizing.pcc_bus_id || '',
            algorithm: 'nr',
            calculate_voltage_angles: 'auto',
            initialization: 'auto',
            enforce_q_lims: !!saved.enforceLimits,
            max_iteration: String(saved.maxIterations || '100'),
            tolerance_mva: String(saved.tolerance || '1e-6'),
            run_control: rc2 || rc3 || rcs,
            run_control_trafo2w: rc2,
            run_control_trafo3w: rc3,
            run_control_shunt: rcs,
            user_email: getUserEmail()
        };

        simProgress.overlay.append('Preparing network data…', { time: true });
        const obj = prepareNetworkData(graph, simulationParameters, { removeResultCells: false });
        simProgress.overlay.append('Sending request (sizing, then about ten EMT runs)…', { time: true });
        const t0 = performance.now();
        const response = await fetch(ENV.backendUrl + '/', {
            mode: 'cors',
            method: 'post',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(obj),
            signal: simProgress.signal
        });
        let text = await response.text();
        let dataJson = null;
        try {
            text = text.replace(/:\s*-Infinity/g, ': null').replace(/:\s*Infinity/g, ': null').replace(/:\s*NaN/g, ': null');
            dataJson = JSON.parse(text);
        } catch (e) { /* not JSON */ }
        if (response.status !== 200 && !(dataJson && dataJson.error)) {
            throw new Error(text || response.statusText);
        }
        if (!dataJson) throw new Error('The study returned no result.');
        simProgress.overlay.append(`Response in ${formatDurationMs(performance.now() - t0)}`, { time: true });

        if (dataJson.error) {
            alert('Grid-forming STATCOM EMT test could not run.\n\n' +
                (typeof dataJson.error === 'string' ? dataJson.error : String(dataJson.message || dataJson.error)));
            await settleSimulationProgress(simProgress.overlay, null, simProgress.abortController);
            return;
        }

        if (typeof window !== 'undefined') window.__electrisimLastGridFormingEmtResultJson = dataJson;
        new GridFormingEmtResultsDialog(dataJson).show();
        simProgress.overlay.append('Done.', { time: true });
        await settleSimulationProgress(simProgress.overlay, null, simProgress.abortController);
    } catch (err) {
        const aborted = isAbortError(err) || simProgress.abortController?.signal?.aborted;
        await settleSimulationProgress(simProgress.overlay, err, simProgress.abortController);
        if (!aborted) alert('Grid-forming STATCOM EMT test failed: ' + (err.message || err));
    }
}

/** Opens the test; `preset` (requirement set, STATCOM) comes from the sizing results that started it. */
function gridFormingStatcomEmt(a, b, c, preset = null) {
    const graph = b;
    if (!graph.isEnabled() || graph.isCellLocked(graph.getDefaultParent())) return;
    new GridFormingEmtDialog(a, { preset }).show((values) => runGridFormingEmt(a, graph, values));
}

globalThis.gridFormingStatcomEmt = gridFormingStatcomEmt;
export { gridFormingStatcomEmt };
export default gridFormingStatcomEmt;
