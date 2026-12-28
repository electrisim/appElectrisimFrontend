// networkStudy.js - runs the studies of networkStudies/definitions.js: settings window, request, results window
import { NetworkStudyDialog } from './dialogs/NetworkStudyDialog.js?v=4c31599fc8';
import { NetworkStudyResultsDialog } from './dialogs/NetworkStudyResultsDialog.js?v=f67529092b';
import { STUDIES } from './networkStudies/definitions.js?v=c70428955a';
import ENV from './config/environment.js?v=99cfb3065e';
import { prepareNetworkData } from './utils/networkDataPreparation.js?v=04944bcf11';
import { clearStudyLabels } from './networkStudies/diagramLabels.js?v=64f3e9fcb7';
import { startSimulationProgress, settleSimulationProgress, formatDurationMs, isAbortError } from './utils/simulationProgressOverlay.js?v=520bed893f';

function getUserEmail() {
    try {
        const user = JSON.parse(localStorage.getItem('user') || 'null');
        if (user?.email) return user.email;
    } catch (e) { /* ignore */ }
    return 'unknown@user.com';
}

/** Runs a study with the values of its window and shows the results. */
export async function runNetworkStudy(key, graph, values) {
    const study = STUDIES[key];
    const progress = startSimulationProgress({ title: `${study.title} progress`, statusText: study.progress || 'Calculating…', filePrefix: key.replace(/_/g, '-') });
    try {
        const named = Object.fromEntries((study.parameters || []).filter((p) => p.type !== 'section').map((p) => [p.id, values[p.id]]));
        const parameters = { ...(study.window ? values : named), typ: 'NetworkStudyPandaPower Parameters', study: key, user_email: getUserEmail() };
        progress.overlay.append('Preparing network data…', { time: true });
        clearStudyLabels(graph);
        const payload = study.network === false ? { 0: parameters } : prepareNetworkData(graph, parameters, { removeResultCells: false });
        progress.overlay.append('Sending request…', { time: true });
        const started = performance.now();
        const response = await fetch(`${ENV.backendUrl}/`, {
            mode: 'cors', method: 'post', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), signal: progress.signal
        });
        const text = await response.text();
        let data = null;
        try { data = JSON.parse(text); } catch (e) { /* not JSON */ }
        if (!data) throw new Error(response.ok ? 'The study returned no result.' : (text || response.statusText));
        progress.overlay.append(`Response in ${formatDurationMs(performance.now() - started)}`, { time: true });
        if (data.error) {
            alert(`${study.title} could not run.\n\n${typeof data.error === 'string' ? data.error : (data.message || data.error)}`);
        } else if (data.study !== key) {
            throw new Error('The server does not know this study yet. Please try again later.');
        } else {
            window.__electrisimLastNetworkStudy = data;
            new NetworkStudyResultsDialog(data, graph).show();
            progress.overlay.append('Done.', { time: true });
        }
        await settleSimulationProgress(progress.overlay, null, progress.abortController);
    } catch (err) {
        const aborted = isAbortError(err) || progress.abortController?.signal?.aborted;
        await settleSimulationProgress(progress.overlay, err, progress.abortController);
        if (!aborted) alert(`${study.title} failed: ${err.message || err}`);
    }
}

/** Menu entry: opens the settings window of a study. */
export function openNetworkStudy(key, editorUi, graph) {
    if (!STUDIES[key]?.parameters) throw new Error(`Unknown network study: ${key}`);
    if (!graph.isEnabled() || graph.isCellLocked(graph.getDefaultParent())) return;
    new NetworkStudyDialog(editorUi, key).show((values) => runNetworkStudy(key, graph, values));
}

globalThis.openNetworkStudy = openNetworkStudy;
export default openNetworkStudy;
