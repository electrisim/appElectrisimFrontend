// cableAmpacity.js - Cable current rating (IEC 60287-1-1 / 60287-2-1), verified against CIGRE TB 880
import { CableAmpacityDialog } from './dialogs/CableAmpacityDialog.js?v=8ce36037cd';
import { CableAmpacityResultsDialog } from './dialogs/CableAmpacityResultsDialog.js?v=d7c0ef2b33';
import ENV from './config/environment.js?v=d8318d17a9';
import { configureCableLibrary } from './cableLibrary.js?v=4d76f68cd0';
import {
    startSimulationProgress,
    settleSimulationProgress,
    formatDurationMs,
    isAbortError
} from './utils/simulationProgressOverlay.js?v=530ed6e42e';

// the cable library is kept in the user's account on the account API
configureCableLibrary({ apiBaseUrl: ENV.apiBaseUrl });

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

/** The request of the study from the dialog values (by field id). */
export function buildCableAmpacityParams(values) {
    const v = values || {};
    const mode = v.mode || 'builder';
    const params = { typ: 'CableAmpacityIEC60287', mode, user_email: getUserEmail() };
    if (mode === 'tb880_case') {
        params.case_id = v.case_id;
    } else if (mode === 'rate') {
        params.study = v.study_json;
    } else if (mode === 'builder') {
        const inputs = {};
        Object.keys(v).forEach((key) => {
            if (/^\d+$/.test(key) || ['mode', 'case_id', 'study_json'].includes(key)) return;
            inputs[key] = v[key];
        });
        params.cable_inputs = inputs;
    }
    return params;
}

async function runCableAmpacityStudy(ui, values) {
    const params = buildCableAmpacityParams(values);
    if (params.mode === 'rate') {
        try {
            JSON.parse(params.study || '');
        } catch (e) {
            alert('The cable model is not valid JSON.\n\n' + e.message);
            return;
        }
    }
    const simProgress = startSimulationProgress({
        title: 'Cable current rating (IEC 60287) progress',
        statusText: params.mode === 'tb880_verification' ? 'Rating every CIGRE TB 880 worked example…' : 'Losses, thermal resistances and temperatures…',
        filePrefix: 'cable-ampacity'
    });
    try {
        simProgress.overlay.append('Sending request…', { time: true });
        const t0 = performance.now();
        const response = await fetch(ENV.backendUrl + '/', {
            mode: 'cors',
            method: 'post',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ cable_ampacity_params: params }),
            signal: simProgress.signal
        });
        const text = await response.text();
        let dataJson = null;
        try {
            dataJson = JSON.parse(text);
        } catch (e) { /* not JSON */ }
        if (response.status !== 200 && !(dataJson && dataJson.error)) {
            throw new Error(text || response.statusText);
        }
        if (!dataJson) throw new Error('The study returned no result.');
        simProgress.overlay.append(`Response in ${formatDurationMs(performance.now() - t0)}`, { time: true });

        if (dataJson.error) {
            alert('Cable current rating could not run.\n\n' + String(dataJson.error));
            await settleSimulationProgress(simProgress.overlay, null, simProgress.abortController);
            return;
        }
        if (typeof window !== 'undefined') window.__electrisimLastCableAmpacityResultJson = dataJson;
        new CableAmpacityResultsDialog(dataJson, ui, params.mode).show();
        simProgress.overlay.append('Done.', { time: true });
        await settleSimulationProgress(simProgress.overlay, null, simProgress.abortController);
    } catch (err) {
        const aborted = isAbortError(err) || simProgress.abortController?.signal?.aborted;
        await settleSimulationProgress(simProgress.overlay, err, simProgress.abortController);
        if (!aborted) alert('Cable current rating failed: ' + (err.message || err));
    }
}

/**
 * The layered model of a TB 880 example or of the datasheet form, without rating it, for the construction editor.
 * source: 'tb880:<case id>' or 'builder' (with the values of the datasheet form).
 */
export async function loadCableModel(source, formValues) {
    const params = { typ: 'CableAmpacityIEC60287', mode: 'model', user_email: getUserEmail() };
    if (String(source).startsWith('tb880:')) {
        params.case_id = String(source).slice(6);
    } else if (source === 'builder') {
        params.cable_inputs = buildCableAmpacityParams({ ...(formValues || {}), mode: 'builder' }).cable_inputs;
    } else {
        throw new Error(`Unknown cable '${source}'`);
    }
    const response = await fetch(ENV.backendUrl + '/', {
        mode: 'cors',
        method: 'post',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cable_ampacity_params: params })
    });
    const text = await response.text();
    let data = null;
    try {
        data = JSON.parse(text);
    } catch (e) { /* not JSON */ }
    if (!data) throw new Error(text || response.statusText);
    if (data.error) throw new Error(data.error);
    return data.study;
}

function openDialog(ui, study) {
    new CableAmpacityDialog(ui, { study, loadModel: loadCableModel }).show((values) => runCableAmpacityStudy(ui, values));
}

function cableAmpacityIEC60287(a, b, c) {
    const graph = b;
    if (graph && (!graph.isEnabled() || graph.isCellLocked(graph.getDefaultParent()))) return;
    openDialog(a, null);
}

/** Open the study in the construction editor with this model (the "Edit construction" button of the results). */
globalThis.openCableAmpacityEditor = (ui, study) => openDialog(ui || window.App?.main?.editor?.editorUi, study);

globalThis.cableAmpacityIEC60287 = cableAmpacityIEC60287;
export { cableAmpacityIEC60287 };
export default cableAmpacityIEC60287;
