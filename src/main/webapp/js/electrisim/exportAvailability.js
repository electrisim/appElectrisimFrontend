// exportAvailability.js - availability of an offshore wind export system (Dz.U. 2022 poz. 1257, chapter 3,
// and the TSO's verification procedure of the design availability)
import { ExportAvailabilityDialog } from './dialogs/ExportAvailabilityDialog.js?v=56a7776bb3';
import { ExportAvailabilityResultsDialog } from './dialogs/ExportAvailabilityResultsDialog.js?v=6290cfcfb8';
import ENV from './config/environment.js?v=99cfb3065e';
import { prepareNetworkData } from './utils/networkDataPreparation.js?v=f6e23c5291';
import {
    startSimulationProgress,
    settleSimulationProgress,
    formatDurationMs,
    readNdjsonStream,
    isAbortError
} from './utils/simulationProgressOverlay.js?v=520bed893f';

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

async function runExportAvailabilityStudy(ui, graph, values) {
    const simProgress = startSimulationProgress({
        title: 'Export system availability progress',
        statusText: 'Devices of the export system and load flows with each outage…',
        filePrefix: 'export-availability'
    });
    try {
        // the dialog returns its values by position and by field id; only the named ones are sent
        const named = {};
        Object.keys(values || {}).forEach((key) => {
            if (!/^\d+$/.test(key) && key !== 'undefined') named[key] = values[key];
        });
        const simulationParameters = {
            ...named,
            typ: 'OffshoreExportAvailability Parameters',
            user_email: getUserEmail(),
            rpc_stream: true
        };

        simProgress.overlay.setStatus('Preparing diagram data…');
        simProgress.overlay.append('Preparing diagram data…', { time: true });
        const obj = prepareNetworkData(graph, simulationParameters, { removeResultCells: false });
        simProgress.overlay.setStatus('Sending request…');
        simProgress.overlay.append('Sending request…', { time: true });
        const t0 = performance.now();
        const response = await fetch(ENV.backendUrl + '/', {
            mode: 'cors',
            method: 'post',
            headers: {
                'Content-Type': 'application/json',
                Accept: 'application/x-ndjson, application/json',
                'Accept-Encoding': 'identity'
            },
            body: JSON.stringify(obj),
            signal: simProgress.signal
        });
        if (response.status !== 200) {
            throw new Error(await response.text() || response.statusText);
        }
        const contentType = (response.headers.get('Content-Type') || '').toLowerCase();
        let dataJson = null;
        if (contentType.includes('ndjson') && response.body?.getReader) {
            dataJson = await readNdjsonStream(response, {
                onProgress: (msg) => {
                    simProgress.overlay.append(msg, { time: true });
                    simProgress.overlay.setStatus(msg);
                }
            });
        } else {
            let text = await response.text();
            text = text.replace(/:\s*-Infinity/g, ': null').replace(/:\s*Infinity/g, ': null').replace(/:\s*NaN/g, ': null');
            try { dataJson = JSON.parse(text); } catch (e) { throw new Error(text || 'The study returned no result.'); }
        }
        if (!dataJson) throw new Error('The study returned no result.');
        simProgress.overlay.append(`Response in ${formatDurationMs(performance.now() - t0)}`, { time: true });

        if (dataJson.error) {
            alert('Export system availability study could not run.\n\n' +
                (typeof dataJson.error === 'string' ? dataJson.error : String(dataJson.message || dataJson.error)));
            await settleSimulationProgress(simProgress.overlay, null, simProgress.abortController);
            return;
        }

        if (typeof window !== 'undefined') window.__electrisimLastExportAvailabilityResultJson = dataJson;
        new ExportAvailabilityResultsDialog(dataJson, ui).show();
        simProgress.overlay.append('Done.', { time: true });
        await settleSimulationProgress(simProgress.overlay, null, simProgress.abortController);
    } catch (err) {
        const aborted = isAbortError(err) || simProgress.abortController?.signal?.aborted;
        await settleSimulationProgress(simProgress.overlay, err, simProgress.abortController);
        if (!aborted) alert('Export system availability study failed: ' + (err.message || err));
    }
}

function offshoreExportAvailability(a, b, c) {
    const graph = b;
    if (!graph.isEnabled() || graph.isCellLocked(graph.getDefaultParent())) return;
    new ExportAvailabilityDialog(a).show((values) => runExportAvailabilityStudy(a, graph, values));
}

globalThis.offshoreExportAvailability = offshoreExportAvailability;
export { offshoreExportAvailability };
export default offshoreExportAvailability;
