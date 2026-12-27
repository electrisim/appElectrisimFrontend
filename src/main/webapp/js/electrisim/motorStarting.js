import { devLog } from './utils/devLog.js?v=d72973e05e';
// motorStarting.js - Motor starting / voltage dip analysis engine
import { formatResultNameHeader } from './utils/attributeUtils.js?v=7e12db0907';
import { MotorStartingDialog } from './dialogs/MotorStartingDialog.js?v=3f6cc44da8';
import ENV from './config/environment.js?v=d8318d17a9';
import { prepareNetworkData } from './utils/networkDataPreparation.js?v=8d4788634c';
import {
    startSimulationProgress,
    settleSimulationProgress,
    formatDurationMs
} from './utils/simulationProgressOverlay.js?v=c920c74a72';

window.motorStartingPandaPower = function (a, b, c) {
    const apka = a;
    const grafka = b;
    let simProgress = null;

    const STYLES = {
        label: {
            [mxConstants.STYLE_FONTSIZE]: '6',
            [mxConstants.STYLE_ALIGN]: 'ALIGN_LEFT'
        },
        line: {
            [mxConstants.STYLE_FONTSIZE]: '6',
            [mxConstants.STYLE_STROKE_OPACITY]: '0',
            [mxConstants.STYLE_STROKECOLOR]: 'white',
            [mxConstants.STYLE_STROKEWIDTH]: '0',
            [mxConstants.STYLE_OVERFLOW]: 'hidden'
        }
    };

    const formatNumber = (num, decimals = 3) => {
        if (num === null || num === undefined || num === 'NaN' || (typeof num === 'number' && isNaN(num))) {
            return 'N/A';
        }
        return parseFloat(num).toFixed(decimals);
    };

    const replaceUnderscores = (name) => String(name || '').replace('_', '#');

    function getUserEmail() {
        try {
            const userStr = localStorage.getItem('user');
            if (userStr) {
                const user = JSON.parse(userStr);
                if (user?.email) return user.email;
            }
            if (typeof getCurrentUser === 'function') {
                const currentUser = getCurrentUser();
                if (currentUser?.email) return currentUser.email;
            }
            if (window.getCurrentUser?.()?.email) return window.getCurrentUser().email;
            if (window.authHandler?.getCurrentUser?.()?.email) {
                return window.authHandler.getCurrentUser().email;
            }
        } catch (error) {
            console.warn('Error getting user email:', error);
        }
        return 'unknown@user.com';
    }

    const resolveCell = (cell, graph, cellIdMap) => {
        const model = graph.getModel();
        const id = cell.id;
        const name = cell.name;
        const nameUnderscore = (name || '').replace('#', '_');
        const nameHash = (name || '').replace('_', '#');
        return (cellIdMap && (cellIdMap.get(id) || cellIdMap.get(nameUnderscore) || cellIdMap.get(nameHash)))
            || model.getCell(id)
            || model.getCell(nameUnderscore)
            || model.getCell(nameHash)
            || null;
    };

    function handleErrors(dataJson) {
        if (dataJson.error) {
            const msg = dataJson.message || 'Motor starting calculation failed.';
            const detail = dataJson.exception ? `\n\n${dataJson.exception}` : '';
            alert(msg + detail);
            return true;
        }
        return false;
    }

    function upsertResultBox(graph, parent, resultString) {
        const existing = window.findResultPlaceholder?.(graph, parent);
        if (existing) graph.getModel().setValue(existing, resultString);
        else window.insertResultBox?.(graph, parent, resultString);
    }

    const elementProcessors = {
        buses: (data, graph, _grafka, cellIdMap) => {
            data.forEach((cell) => {
                const resultCell = resolveCell(cell, graph, cellIdMap);
                if (!resultCell) {
                    console.warn('Motor starting: bus not found id=', cell.id, 'name=', cell.name);
                    return;
                }
                cell.name = replaceUnderscores(cell.name);
                const busLabel = formatResultNameHeader(resultCell, cell.name, 'Bus');
                const status = cell.pass === false ? 'FAIL' : 'PASS';
                const resultString = `${busLabel}
                Vbef[pu]: ${formatNumber(cell.vm_before)}
                Vdur[pu]: ${formatNumber(cell.vm_during)}
                Vaft[pu]: ${formatNumber(cell.vm_after)}
                Dip[%]: ${formatNumber(cell.dip_percent, 2)}
                ${status}`;
                upsertResultBox(graph, resultCell, resultString);
            });
        },
        motors: (data, graph, _grafka, cellIdMap) => {
            data.forEach((cell) => {
                const resultCell = resolveCell(cell, graph, cellIdMap);
                if (!resultCell) return;
                cell.name = replaceUnderscores(cell.name);
                const motorLabel = formatResultNameHeader(resultCell, cell.name, 'Motor');
                const iStr = cell.i_start_ka != null
                    ? `Istart[kA]: ${formatNumber(cell.i_start_ka)}`
                    : `Istart[pu]: ${formatNumber(cell.i_start_pu)}`;
                const tStr = cell.start_time_s != null
                    ? `\n                tstart[s]: ${formatNumber(cell.start_time_s)}`
                    : '';
                const resultString = `${motorLabel}
                Method: ${cell.method || 'dol'}
                ${iStr}${tStr}`;
                upsertResultBox(graph, resultCell, resultString);
            });
        }
    };

    async function processNetworkData(url, obj, graph, _grafka) {
        try {
            graph.getStylesheet().putCellStyle('labelstyle', STYLES.label);
            graph.getStylesheet().putCellStyle('lineStyle', STYLES.line);

            const overlay = simProgress?.overlay;
            overlay?.append('Sending request…', { time: true });
            const requestStart = performance.now();
            const response = await fetch(url, {
                mode: 'cors',
                method: 'post',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept-Encoding': 'gzip'
                },
                body: JSON.stringify(obj),
                signal: simProgress?.signal
            });

            if (response.status !== 200) {
                throw new Error('server');
            }

            let text = await response.text();
            text = text.replace(/:\s*-Infinity/g, ': null').replace(/:\s*Infinity/g, ': null').replace(/:\s*NaN/g, ': null');
            const dataJson = JSON.parse(text);
            overlay?.append(`Response ${response.status} in ${formatDurationMs(performance.now() - requestStart)}`, { time: true });
            overlay?.append('Processing results…', { time: true });
            devLog('Motor starting backend response:', dataJson);

            if (handleErrors(dataJson)) {
                overlay?.remove();
                simProgress = null;
                return;
            }

            if (Array.isArray(dataJson.warnings) && dataJson.warnings.length > 0) {
                console.warn('Motor starting warnings:', dataJson.warnings);
            }

            const cellIdMap = new Map();
            const cells = graph.getModel().cells;
            if (cells && typeof cells === 'object') {
                Object.keys(cells).forEach((key) => {
                    const cell = cells[key];
                    if (cell && cell.id != null) {
                        cellIdMap.set(String(cell.id), cell);
                        if (cell.mxObjectId) {
                            cellIdMap.set(String(cell.mxObjectId), cell);
                            cellIdMap.set(String(cell.mxObjectId).replace('#', '_'), cell);
                            cellIdMap.set(String(cell.mxObjectId).replace('_', '#'), cell);
                        }
                    }
                });
            }

            const model = graph.getModel();
            model.beginUpdate();
            try {
                Object.entries(elementProcessors).forEach(([type, processor]) => {
                    if (dataJson[type]) {
                        processor(dataJson[type], graph, _grafka, cellIdMap);
                    }
                });
            } finally {
                model.endUpdate();
                if (graph.getView && graph.getView().refresh) {
                    graph.getView().refresh();
                }
                // One box per element: drops stale or old-template boxes, places and styles the rest.
                if (typeof window.repositionAllResultBoxes === 'function') {
                    window.repositionAllResultBoxes(graph);
                }
            }

            // Detailed report dialog
            try {
                if (!window.MotorStartingResultsDialog) {
                    await import('./dialogs/MotorStartingResultsDialog.js?v=44f1349af5');
                }
                if (window.MotorStartingResultsDialog) {
                    new window.MotorStartingResultsDialog(dataJson).show();
                }
            } catch (e) {
                console.warn('Motor starting results dialog failed:', e);
            }
            overlay?.append('Done.', { time: true });
            await settleSimulationProgress(overlay, null, simProgress?.abortController);
            simProgress = null;
        } catch (err) {
            const settled = await settleSimulationProgress(simProgress?.overlay, err, simProgress?.abortController);
            simProgress = null;
            if (settled.aborted) return;
            if (err.message === 'server') {
                alert('Motor starting server error. Check that the backend is running.');
                return;
            }
            alert('Error processing motor starting results. ' + err + '\n\nCheck input data or contact electrisim@electrisim.com');
        }
    }

    if (b.isEnabled() && !b.isCellLocked(b.getDefaultParent())) {
        const dialog = new MotorStartingDialog(a);
        dialog.show(async function (values) {
            simProgress = startSimulationProgress({
                title: 'Motor starting progress',
                statusText: 'Running motor starting…',
                filePrefix: 'motor-starting'
            });
            simProgress.overlay.append('Preparing network data…', { time: true });

            if (!values || typeof values !== 'object') {
                simProgress.overlay.remove();
                simProgress = null;
                return;
            }

            const motorIds = values.motor_ids === 'all' || !values.motor_ids
                ? 'all'
                : values.motor_ids;

            const simulationParameters = {
                typ: 'MotorStartingPandaPower Parameters',
                mode: values.mode || 'steady',
                motor_ids: motorIds,
                starting_method: values.starting_method || 'dol',
                i_limit_pu: values.i_limit_pu || '3',
                at_tap_pu: values.at_tap_pu || '0.8',
                reactor_x_pu: values.reactor_x_pu || '0.25',
                voltage_limit_percent: values.voltage_limit_percent || '15',
                thermal_limit_percent: values.thermal_limit_percent || '100',
                t_start: values.t_start || '0.1',
                t_end: values.t_end || '5',
                frequency: values.frequency || '50',
                grid_sc_case: values.grid_sc_case || 'min',
                sn_mva: values.sn_mva || '100',
                user_email: getUserEmail()
            };

            try {
                const obj = prepareNetworkData(b, simulationParameters, { removeResultCells: false });
                devLog('Motor starting data prepared:', obj);
                processNetworkData(ENV.backendUrl + '/', obj, b, grafka);
            } catch (error) {
                console.error('Motor starting network preparation failed:', error);
                alert('Motor starting preparation failed: ' + (error.message || error));
                if (simProgress) {
                    simProgress.overlay.remove();
                    simProgress = null;
                }
            }
        });
    }
};

export const motorStartingPandaPower = window.motorStartingPandaPower;
