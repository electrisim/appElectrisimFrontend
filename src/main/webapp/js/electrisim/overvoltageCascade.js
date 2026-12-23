// overvoltageCascade.js - Overvoltage Cascade: one trip raises the voltage, and generating units trip one after the other
import { OvervoltageCascadeDialog } from './dialogs/OvervoltageCascadeDialog.js?v=54cbe46162';
import { OvervoltageCascadeResultsDialog } from './dialogs/OvervoltageCascadeResultsDialog.js?v=8ee2078179';
import ENV from './config/environment.js?v=99cfb3065e';
import { prepareNetworkData } from './utils/networkDataPreparation.js?v=c9753cf2ad';
import {
    startSimulationProgress,
    settleSimulationProgress,
    formatDurationMs,
    isAbortError
} from './utils/simulationProgressOverlay.js?v=520bed893f';

function getUserEmail() {
    try {
        const user = JSON.parse(localStorage.getItem('user') || 'null');
        if (user?.email) return user.email;
    } catch (e) { /* ignore */ }
    return 'unknown@user.com';
}

async function runOvervoltageCascade(graph, values) {
    const simProgress = startSimulationProgress({
        title: 'Overvoltage cascade progress',
        statusText: 'Following the chain after each first trip…',
        filePrefix: 'overvoltage-cascade'
    });
    try {
        const simulationParameters = {
            ...values,
            typ: 'OvervoltageCascadePandaPower Parameters',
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
        const text = await response.text();
        let data = null;
        try { data = JSON.parse(text); } catch (e) { /* not JSON */ }
        if (response.status !== 200 && !data?.error) throw new Error(text || response.statusText);
        if (!data) throw new Error('The study returned no result.');
        simProgress.overlay.append(`Response in ${formatDurationMs(performance.now() - t0)}`, { time: true });

        if (data.error) {
            alert('Overvoltage Cascade could not run.\n\n' +
                (typeof data.error === 'string' ? data.error : String(data.message || data.error)));
        } else if (data.study !== 'overvoltage_cascade') {
            throw new Error('The server does not know this study yet. Please try again later.');
        } else {
            window.__electrisimLastOvervoltageCascadeResult = data;
            new OvervoltageCascadeResultsDialog(data, graph).show();
            simProgress.overlay.append('Done.', { time: true });
        }
        await settleSimulationProgress(simProgress.overlay, null, simProgress.abortController);
    } catch (err) {
        const aborted = isAbortError(err) || simProgress.abortController?.signal?.aborted;
        await settleSimulationProgress(simProgress.overlay, err, simProgress.abortController);
        if (!aborted) alert('Overvoltage Cascade failed: ' + (err.message || err));
    }
}

function overvoltageCascadePandaPower(a, b) {
    const graph = b;
    if (!graph.isEnabled() || graph.isCellLocked(graph.getDefaultParent())) return;
    new OvervoltageCascadeDialog(a).show((values) => runOvervoltageCascade(graph, values));
}

globalThis.overvoltageCascadePandaPower = overvoltageCascadePandaPower;
export { overvoltageCascadePandaPower };
export default overvoltageCascadePandaPower;
