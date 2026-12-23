// weakGridConnection.js - Weak Grid Connection (CIGRE TB 671) runner: grid strength of a wind or PV plant
import { WeakGridConnectionDialog } from './dialogs/WeakGridConnectionDialog.js?v=19c2f9bcb4';
import { WeakGridConnectionResultsDialog } from './dialogs/WeakGridConnectionResultsDialog.js?v=fe260d5063';
import ENV from './config/environment.js?v=d8318d17a9';
import { prepareNetworkData } from './utils/networkDataPreparation.js?v=737de3b564';
import {
    startSimulationProgress,
    settleSimulationProgress,
    formatDurationMs,
    isAbortError
} from './utils/simulationProgressOverlay.js?v=1620d31d2c';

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

async function runWeakGridConnectionStudy(ui, graph, values) {
    const simProgress = startSimulationProgress({
        title: 'Weak grid connection (CIGRE TB 671) progress',
        statusText: 'Fault levels, short-circuit ratios and outages…',
        filePrefix: 'weak-grid-connection'
    });
    try {
        // the dialog returns its values by position and by field id; only the named ones are sent
        const named = {};
        Object.keys(values || {}).forEach((key) => { if (!/^\d+$/.test(key)) named[key] = values[key]; });
        const simulationParameters = {
            ...named,
            typ: 'WeakGridConnectionTB671 Parameters',
            user_email: getUserEmail()
        };

        simProgress.overlay.append('Preparing network data…', { time: true });
        const obj = prepareNetworkData(graph, simulationParameters, { removeResultCells: false });
        simProgress.overlay.append('Sending request…', { time: true });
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
            alert('Weak grid connection study could not run.\n\n' +
                (typeof dataJson.error === 'string' ? dataJson.error : String(dataJson.message || dataJson.error)));
            await settleSimulationProgress(simProgress.overlay, null, simProgress.abortController);
            return;
        }

        if (typeof window !== 'undefined') window.__electrisimLastWeakGridConnectionResultJson = dataJson;
        new WeakGridConnectionResultsDialog(dataJson, ui).show();
        simProgress.overlay.append('Done.', { time: true });
        await settleSimulationProgress(simProgress.overlay, null, simProgress.abortController);
    } catch (err) {
        const aborted = isAbortError(err) || simProgress.abortController?.signal?.aborted;
        await settleSimulationProgress(simProgress.overlay, err, simProgress.abortController);
        if (!aborted) alert('Weak grid connection study failed: ' + (err.message || err));
    }
}

function weakGridConnectionTB671(a, b, c) {
    const graph = b;
    if (!graph.isEnabled() || graph.isCellLocked(graph.getDefaultParent())) return;
    new WeakGridConnectionDialog(a).show((values) => runWeakGridConnectionStudy(a, graph, values));
}

globalThis.weakGridConnectionTB671 = weakGridConnectionTB671;
export { weakGridConnectionTB671 };
export default weakGridConnectionTB671;
