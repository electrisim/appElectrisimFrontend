// harmonicAssessment.js - harmonic performance, resonance and harmonic stability assessment of a
// converter-based plant (scope of work after CIGRE TB 766 and TB 928). The backend streams its
// progress as NDJSON; the result opens in HarmonicAssessmentResultsDialog.
import { HarmonicAssessmentDialog } from './dialogs/HarmonicAssessmentDialog.js?v=c1bb502d28';
import { HarmonicAssessmentResultsDialog } from './dialogs/HarmonicAssessmentResultsDialog.js?v=eaf36d4bce';
import ENV from './config/environment.js?v=99cfb3065e';
import { prepareNetworkData } from './utils/networkDataPreparation.js?v=4b43dc3512';
import {
    startSimulationProgress,
    settleSimulationProgress,
    formatDurationMs,
    readNdjsonStream,
    isAbortError
} from './utils/simulationProgressOverlay.js?v=faa02ecbaa';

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

const FIELDS = [
    'frequency', 'study_depth', 'max_order', 'scan_max_hz', 'scan_step_hz', 'refine_step_hz',
    'tso_name', 'grid_s_sc_max_mva', 'grid_s_sc_min_mva', 'grid_rx_max', 'grid_rx_min',
    'locus_type', 'locus_angle_min_deg', 'locus_angle_max_deg', 'background_percent_of_planning',
    'background_values', 'emission_limits', 'allocation_s_t_mva', 'aggregation', 'mc_runs', 'mc_seed',
    'wtg_spectrum', 'statcom_spectrum', 'statcom_mode', 'input_revision',
    // example data sets: requirement set (TSO limits), loci, background and converter models
    'requirement_set', 'planning_margin_pct', 'emission_thd_pct', 'planning_levels', 'planning_thd_pct',
    'locus_bands', 'tso_loci_text', 'background_type', 'wtg_model', 'wtg_admittance_table', 'wtg_table_form',
    'wtg_table_unit', 'statcom_model', 'statcom_admittance_table', 'statcom_table_form', 'statcom_table_unit'
];

/** Study request from the dialog values: empty fields are left out so the backend uses its defaults. */
export function assessmentParameters(values) {
    const p = { typ: 'HarmonicAssessmentPandaPower Parameters' };
    FIELDS.forEach((k) => {
        const v = values[k];
        if (v !== undefined && v !== null && String(v).trim() !== '') p[k] = String(v).trim();
    });
    p.design_filter = values.design_filter === false ? 'false' : 'true';
    p.frequency = p.frequency || '50';
    p.user_email = getUserEmail();
    p.rpc_stream = true;
    return p;
}

function harmonicAssessment(a, b, c) {
    const graph = b;
    if (!graph.isEnabled() || graph.isCellLocked(graph.getDefaultParent())) return;

    const dialog = new HarmonicAssessmentDialog(a);
    dialog.show(async (values) => {
        const simProgress = startSimulationProgress({
            title: 'Harmonic assessment progress',
            statusText: 'Running the harmonic assessment…',
            filePrefix: 'harmonic-assessment'
        });
        try {
            const simulationParameters = assessmentParameters(values);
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
            let dataJson;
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
                dataJson = JSON.parse(text);
            }
            if (!dataJson) {
                throw new Error('The harmonic assessment returned no result.');
            }
            simProgress.overlay.append(`Response in ${formatDurationMs(performance.now() - t0)}`, { time: true });

            if (dataJson.error) {
                alert('Harmonic assessment failed: ' + (typeof dataJson.error === 'string' ? dataJson.error : String(dataJson.message || dataJson.error)));
                await settleSimulationProgress(simProgress.overlay, null, simProgress.abortController);
                return;
            }

            new HarmonicAssessmentResultsDialog(dataJson, a).show();
            simProgress.overlay.append('Done.', { time: true });
            await settleSimulationProgress(simProgress.overlay, null, simProgress.abortController);
        } catch (err) {
            const aborted = isAbortError(err) || simProgress.abortController?.signal?.aborted;
            await settleSimulationProgress(simProgress.overlay, err, simProgress.abortController);
            if (!aborted) alert('Harmonic assessment failed: ' + (err.message || err));
        }
    });
}

globalThis.harmonicAssessment = harmonicAssessment;
export { harmonicAssessment };
export default harmonicAssessment;
