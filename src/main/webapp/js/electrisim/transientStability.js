// transientStability.js - transient analysis: stability over seconds (ANDES) and instantaneous waveforms (EMT, with an
// ATP-EMTP input file) from one window and one list of events
import { TransientAnalysisDialog } from './dialogs/TransientAnalysisDialog.js?v=f59fcd41d5';
import ENV from './config/environment.js?v=99cfb3065e';
import { prepareNetworkData } from './utils/networkDataPreparation.js?v=a4ad0fecb5';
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

async function runTransientAnalysis(graph, values) {
    const simProgress = startSimulationProgress({
        title: 'Transient analysis progress',
        statusText: values.mode === 'slow' ? 'Running the stability study (ANDES)…'
            : 'Solving the network step by step (up to about a minute)…',
        filePrefix: 'transient-analysis'
    });
    try {
        const simulationParameters = {
            ...values,
            typ: 'TransientAnalysisPandaPower Parameters',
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
            alert('The Transient Analysis could not run.\n\n' +
                (typeof data.error === 'string' ? data.error : String(data.message || data.error)) +
                '\n\nYour settings are kept: open the study again to change them.');
        } else if (data.study !== 'transient_analysis') {
            throw new Error('The server does not know this study yet. Please try again later.');
        } else {
            window.__electrisimLastTransientResult = data;
            // this file is loaded with the app, the results window only when there are results
            const { TransientAnalysisResultsDialog } = await import('./dialogs/TransientAnalysisResultsDialog.js?v=d165d5cf9c');
            new TransientAnalysisResultsDialog(data).show();
            simProgress.overlay.append('Done.', { time: true });
        }
        await settleSimulationProgress(simProgress.overlay, null, simProgress.abortController);
    } catch (err) {
        const aborted = isAbortError(err) || simProgress.abortController?.signal?.aborted;
        await settleSimulationProgress(simProgress.overlay, err, simProgress.abortController);
        if (!aborted) alert('The Transient Analysis failed: ' + (err.message || err));
    }
}

function transientStabilityAndes(a, b) {
    const graph = b;
    if (!graph.isEnabled() || graph.isCellLocked(graph.getDefaultParent())) return;
    new TransientAnalysisDialog(a).show((values) => runTransientAnalysis(graph, values));
}

globalThis.transientStabilityAndes = transientStabilityAndes;
export { transientStabilityAndes };
export default transientStabilityAndes;
