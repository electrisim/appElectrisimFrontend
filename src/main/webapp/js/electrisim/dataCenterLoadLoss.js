// dataCenterLoadLoss.js - Data Center Load Loss: which grid faults make data centers leave the grid, and how many MW
import { DataCenterLoadLossDialog } from './dialogs/DataCenterLoadLossDialog.js?v=cd27ae3a37';
import { DataCenterLoadLossResultsDialog } from './dialogs/DataCenterLoadLossResultsDialog.js?v=75739de2f7';
import ENV from './config/environment.js?v=d8318d17a9';
import { prepareNetworkData } from './utils/networkDataPreparation.js?v=0d481e7e38';
import {
    startSimulationProgress,
    settleSimulationProgress,
    formatDurationMs,
    isAbortError
} from './utils/simulationProgressOverlay.js?v=1620d31d2c';

function getUserEmail() {
    try {
        const user = JSON.parse(localStorage.getItem('user') || 'null');
        if (user?.email) return user.email;
    } catch (e) { /* ignore */ }
    return 'unknown@user.com';
}

async function runDataCenterLoadLoss(graph, values) {
    const simProgress = startSimulationProgress({
        title: 'Data center load loss progress',
        statusText: 'Placing faults along the network…',
        filePrefix: 'data-center-load-loss'
    });
    try {
        const simulationParameters = {
            ...values,
            typ: 'DataCenterLoadLossPandaPower Parameters',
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
            alert('Data Center Load Loss could not run.\n\n' +
                (typeof data.error === 'string' ? data.error : String(data.message || data.error)));
        } else if (data.study !== 'data_center_load_loss') {
            throw new Error('The server does not know this study yet. Please try again later.');
        } else {
            window.__electrisimLastLoadLossResult = data;
            new DataCenterLoadLossResultsDialog(data, graph).show();
            simProgress.overlay.append('Done.', { time: true });
        }
        await settleSimulationProgress(simProgress.overlay, null, simProgress.abortController);
    } catch (err) {
        const aborted = isAbortError(err) || simProgress.abortController?.signal?.aborted;
        await settleSimulationProgress(simProgress.overlay, err, simProgress.abortController);
        if (!aborted) alert('Data Center Load Loss failed: ' + (err.message || err));
    }
}

function dataCenterLoadLossPandaPower(a, b) {
    const graph = b;
    if (!graph.isEnabled() || graph.isCellLocked(graph.getDefaultParent())) return;
    new DataCenterLoadLossDialog(a).show((values) => runDataCenterLoadLoss(graph, values));
}

globalThis.dataCenterLoadLossPandaPower = dataCenterLoadLossPandaPower;
export { dataCenterLoadLossPandaPower };
export default dataCenterLoadLossPandaPower;
