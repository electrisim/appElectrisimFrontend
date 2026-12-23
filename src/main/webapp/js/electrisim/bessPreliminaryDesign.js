// bessPreliminaryDesign.js - BESS preliminary design study orchestrator
import { BessPreliminaryDesignDialog } from './dialogs/BessPreliminaryDesignDialog.js?v=2d9c2f7ef6';
import { BessPreliminaryDesignResultsDialog } from './dialogs/BessPreliminaryDesignResultsDialog.js?v=90ea652ea5';
import { prepareNetworkData } from './utils/networkDataPreparation.js?v=3b77b5594b';
import { findBessPlantElements } from './bessPlantBuilder.js?v=b04a8a359c';
import { applyBessPreliminaryResultsToSld } from './utils/bessPreliminarySldResults.js?v=185b910e28';
import { getBackendUrlCandidates } from './config/environment.js?v=d8318d17a9';
import {
    startSimulationProgress,
    settleSimulationProgress,
    readNdjsonStream,
    isNetworkStreamError,
    isAbortError,
} from './utils/simulationProgressOverlay.js?v=530ed6e42e';

const LOCAL_BACKEND = 'http://127.0.0.1:5000/';

function withSlash(url) {
    const s = String(url || '');
    return s.endsWith('/') ? s : `${s}/`;
}

function getBackendUrls() {
    const fromEnv = (typeof getBackendUrlCandidates === 'function' ? getBackendUrlCandidates() : [])
        .map(withSlash);
    const urls = fromEnv.length ? fromEnv : [withSlash(window.ENV?.backendUrl || LOCAL_BACKEND)];
    if (!urls.includes(LOCAL_BACKEND) && String(window.location.protocol).toLowerCase() !== 'https:') {
        urls.push(LOCAL_BACKEND);
    }
    return urls;
}

function getUserEmail() {
    try {
        const user = JSON.parse(localStorage.getItem('user') || '{}');
        return user?.email || 'unknown@user.com';
    } catch {
        return 'unknown@user.com';
    }
}

const STORAGE_STYLE_RE = /(^|;)shapeELXXX=Storage(;|$)/;

function cellName(cell) {
    return cell?.value?.getAttribute?.('name') || '';
}

function shapeOf(cell) {
    const m = String(cell?.getStyle?.() || cell?.style || '').match(/(?:^|;)shapeELXXX=([^;]+)/);
    return m ? m[1] : '';
}

/**
 * Every in-service PCS / Storage on the diagram, including units added or
 * copied by hand after Generate SLD (those carry no plant role tag).
 */
function sldStorageCells(graph) {
    const model = graph.getModel();
    const cells = model.getDescendants?.(model.getRoot?.()) || [];
    return cells.filter((cell) => model.isVertex?.(cell)
        && STORAGE_STYLE_RE.test(cell.getStyle?.() || '')
        && String(cell.value?.getAttribute?.('in_service') ?? 'true').toLowerCase() !== 'false'
        && cellName(cell));
}

function sldStorageNames(graph) {
    const names = [];
    const seen = new Map();
    sldStorageCells(graph).forEach((cell) => {
        const name = cellName(cell);
        seen.set(name, (seen.get(name) || 0) + 1);
        if (seen.get(name) === 1) names.push(name);
    });
    const dup = [...seen].filter(([, n]) => n > 1).map(([name]) => name);
    if (dup.length) {
        throw new Error(
            `Several PCS / Storage elements share the name ${dup.map((d) => `"${d}"`).join(', ')}. `
            + 'Give each unit a unique name so the study can report it separately.');
    }
    return names;
}

function connectedCells(graph, cell) {
    const model = graph.getModel();
    const edges = model.getEdges?.(cell) || [];
    return edges.map((e) => (e.source === cell ? e.target : e.source)).filter(Boolean);
}

function dcPmaxOf(cell) {
    const v = Math.abs(Number(cell?.value?.getAttribute?.('battery_dc_pmax_mw')));
    return Number.isFinite(v) && v > 0 ? v : null;
}

/**
 * Battery rack wired to each PCS on the SLD (PCS -> DC bus -> Source DC),
 * keyed by PCS name. The backend pairs DC results by this wiring, not by list
 * order, and caps each PCS at its own rack's DC Pmax.
 */
function sldDcRacks(graph) {
    const racks = {};
    sldStorageCells(graph).forEach((pcs) => {
        const dcBus = connectedCells(graph, pcs).find((c) => shapeOf(c) === 'DC Bus') || null;
        const battery = dcBus
            ? connectedCells(graph, dcBus).find((c) => shapeOf(c) === 'Source DC') || null
            : connectedCells(graph, pcs).find((c) => shapeOf(c) === 'Source DC') || null;
        const limits = [pcs, dcBus, battery].map(dcPmaxOf).filter((v) => v != null);
        if (!dcBus && !battery && !limits.length) return;
        racks[cellName(pcs)] = {
            battery_id: battery?.id ?? null,
            battery_name: cellName(battery) || null,
            dc_bus_id: dcBus?.id ?? null,
            dc_bus_name: cellName(dcBus) || null,
            pmax_mw: limits.length ? Math.min(...limits) : null,
        };
    });
    return racks;
}

function buildStudyPayload(graph, wizardParams) {
    const plant = findBessPlantElements(graph);
    const asDrawn = wizardParams.useSldAsDrawn === true;
    const pocCell = plant.pocBus || plant.mvBus;
    const pocName = cellName(pocCell) || wizardParams.pocBusName || 'POC_HV';
    const extName = cellName(plant.extGrid) || wizardParams.extGridName || 'Grid';
    const storageNames = asDrawn
        ? sldStorageNames(graph)
        : plant.storages.map(cellName).filter(Boolean);
    if (asDrawn && !pocCell) {
        throw new Error('No BESS plant POC bus found. Use "Generate / Update SLD" once, then edit the diagram.');
    }
    if (!storageNames.length) {
        throw new Error('No in-service PCS / Storage elements found on the SLD.');
    }

    const studyParams = {
        typ: 'BessPreliminaryPandaPower',
        pocBusName: pocName,
        extGridName: extName,
        storageNames,
        hvTrafoName: (asDrawn && cellName(plant.hvTrafo)) || wizardParams.hvTrafoName || 'POC_Transformer',
        pocP_MW: wizardParams.pocP_MW,
        pocQ_Mvar: wizardParams.pocQ_Mvar,
        powerFactor: wizardParams.powerFactor,
        specifyQDirectly: wizardParams.specifyQDirectly === true,
        pMaxDischarge_MW: wizardParams.pMaxDischarge_MW,
        pMaxCharge_MW: wizardParams.pMaxCharge_MW,
        batteryPmax_MW: wizardParams.batteryPmax_MW,
        unom_pu: wizardParams.unom_pu,
        umin_pu: wizardParams.umin_pu,
        umax_pu: wizardParams.umax_pu,
        frequency: wizardParams.frequency,
        vmin_pu: wizardParams.vmin_allow_pu ?? 0.9,
        vmax_pu: wizardParams.vmax_allow_pu ?? 1.1,
        max_loading_percent: 100,
        algorithm: 'nr',
        user_email: getUserEmail(),
        rpc_stream: true,
        oltcEnabled: wizardParams.hvTrafoEnabled !== false && wizardParams.oltcEnabled !== false,
        oltcVmLower: wizardParams.oltcVmLower,
        oltcVmUpper: wizardParams.oltcVmUpper,
        tapSweep: wizardParams.hvTrafoEnabled !== false && wizardParams.tapSweep === true,
        tapQCapability: true,
        storageSnMva: wizardParams.storageSnMva,
        useQCurve: wizardParams.useQCurve === true,
        // Ratings per PCS from the diagram, not the wizard table (mixed OEM fleets).
        useSldRatings: asDrawn,
        sldDcRacks: asDrawn ? sldDcRacks(graph) : undefined,
    };

    const networkData = prepareNetworkData(graph, studyParams, { removeResultCells: false });
    const in_data = {};

    for (const key of Object.keys(networkData)) {
        const item = networkData[key];
        if (item?.typ === 'BessPreliminaryPandaPower') {
            in_data.bess_preliminary_params = { ...item };
        } else if (item?.typ) {
            in_data[key] = item;
        }
    }

    if (!in_data.bess_preliminary_params) {
        throw new Error('Failed to prepare BESS preliminary design parameters');
    }
    return in_data;
}

function describeFetchError(error, urls) {
    const msg = String(error?.message || error);
    if (!/failed to fetch|network error/i.test(msg)) return msg;
    return (
        `Failed to reach the simulation backend (${urls.join(', ')}). ` +
        'Open the app at http://127.0.0.1:5501 and keep python app.py running on port 5000. ' +
        'If localStorage.electrisimBackend is set to "tunnel", remove it or add ?backend=local to the URL.'
    );
}

async function fetchStudyOnce(backendUrl, in_data, overlay, signal, useStream) {
    in_data.bess_preliminary_params.rpc_stream = !!useStream;

    const response = await fetch(backendUrl, {
        mode: 'cors',
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Accept: useStream ? 'application/x-ndjson, application/json' : 'application/json',
            'Accept-Encoding': 'identity',
        },
        body: JSON.stringify(in_data),
        signal,
    });

    if (!response.ok) {
        const txt = await response.text();
        throw new Error(`HTTP ${response.status}: ${txt}`);
    }

    const ct = (response.headers.get('Content-Type') || '').toLowerCase();
    if (useStream && ct.includes('ndjson') && response.body?.getReader) {
        return readNdjsonStream(response, {
            onProgress: (msg) => overlay?.append(msg),
        });
    }
    return JSON.parse(await response.text());
}

async function fetchStudy(in_data, overlay, signal) {
    const urls = getBackendUrls();
    overlay?.append(`Using backend ${urls[0]}`, { time: true });
    let lastErr = null;

    for (let i = 0; i < urls.length; i++) {
        const backendUrl = urls[i];
        try {
            return await fetchStudyOnce(backendUrl, in_data, overlay, signal, true);
        } catch (firstError) {
            lastErr = firstError;
            if (isAbortError(firstError) || signal?.aborted) throw firstError;
            if (isNetworkStreamError(firstError)) {
                overlay?.append(`Streaming unavailable at ${backendUrl} — retrying…`, { time: true });
                try {
                    return await fetchStudyOnce(backendUrl, in_data, overlay, signal, false);
                } catch (secondError) {
                    lastErr = secondError;
                    if (isAbortError(secondError) || signal?.aborted) throw secondError;
                }
            } else {
                throw firstError;
            }
            if (i + 1 < urls.length) {
                overlay?.append(`Retrying at ${urls[i + 1]}…`, { time: true });
            }
        }
    }
    throw new Error(describeFetchError(lastErr, urls));
}

function bessPreliminaryDesign(a, b, c) {
    const editorUi = a || window.App?.main?.editor?.editorUi;
    const graph = editorUi?.editor?.graph;
    if (!graph) {
        alert('Editor not ready');
        return;
    }

    const dialog = new BessPreliminaryDesignDialog(editorUi);
    dialog.show(async (values) => {
        if (!values) return;

        const simProgress = startSimulationProgress({
            title: 'BESS preliminary design',
            statusText: 'Running study…',
            filePrefix: 'bess-preliminary',
        });
        const overlay = simProgress.overlay;

        try {
            overlay.append('Preparing network…', { time: true });
            const in_data = buildStudyPayload(graph, values);
            overlay.append('Running load-flow cases and P/Q envelope…', { time: true });
            const dataJson = await fetchStudy(in_data, overlay, simProgress.signal);

            if (!dataJson) {
                throw new Error('Empty study response from the server');
            }
            if (dataJson?.error) {
                // thrown, not alerted: the progress window has to close too, it covers the editor
                throw new Error(typeof dataJson.error === 'string' ? dataJson.error : String(dataJson.message || dataJson.error));
            }

            overlay.append('Done.', { time: true });
            await settleSimulationProgress(overlay, null, simProgress.abortController);
            try {
                applyBessPreliminaryResultsToSld(graph, dataJson?.bess_preliminary_results || dataJson, {
                    umin_pu: values.umin_pu,
                    umax_pu: values.umax_pu,
                });
            } catch (paintErr) {
                console.warn('BESS preliminary SLD paint failed', paintErr);
            }
            // With the SLD as drawn the table ratings were not used: show the
            // effective average-unit ratings the backend derived from the diagram.
            const used = (dataJson?.bess_preliminary_results || dataJson)?.params || {};
            const shownValues = used.useSldRatings
                ? {
                    ...values,
                    numUnits: (used.storageNames || []).length || values.numUnits,
                    storageSnMva: used.storageSnMva,
                    pMaxDischarge_MW: used.pMaxDischarge_MW,
                    pMaxCharge_MW: used.pMaxCharge_MW,
                    batteryPmax_MW: used.batteryPmax_MW,
                }
                : values;
            const resultsDlg = new BessPreliminaryDesignResultsDialog(editorUi, dataJson, graph, shownValues);
            resultsDlg.show();
        } catch (err) {
            const settled = await settleSimulationProgress(overlay, err, simProgress.abortController);
            if (!settled.aborted) {
                console.error(err);
                alert('BESS Preliminary Design failed: ' + (err?.message || err));
            }
        }
    });
}

window.bessPreliminaryDesign = bessPreliminaryDesign;
export { bessPreliminaryDesign };
export default bessPreliminaryDesign;
