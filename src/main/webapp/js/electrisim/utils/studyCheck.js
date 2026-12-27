/**
 * Before a study: is the network complete? An element that is connected on one side only, or a transformer without its
 * rating, would end in an error of the server, or in nothing at all. So the user is told first, in plain words, with a way
 * to each element.
 */
import { lightModel } from '../connectionLock.js?v=e877c8ca31';
import { FIELDS } from '../elementPanel/fields.js?v=8dc6c71a59';
import { REFUSED, obstaclesIn, refusal } from '../elementPanel/obstacles.js?v=f654a16602';
import { showConfirmDialog } from './confirmDialog.js?v=f83f7cac6d';
import { checkConnections } from './connectionRules.js?v=1e1bc3e602';
import { attribute, nameOf, typeOf } from './networkCells.js?v=26063fe5fe';
import { closeSimulationProgress } from './simulationProgressOverlay.js?v=da74fa9ffa';

/** The studies that calculate the network in the diagram. */
const STUDIES = [
    'loadFlowCalculationPandaPower', 'loadFlowCalculationOpenDss', 'contingencyAnalysisPandaPower', 'timeSeriesSimulationPanda', 'optimalPowerFlowCalculationPandaPower',
    'shortCircuitCalculation', 'protectionCoordinationPandaPower', 'arcFlashAnalysis', 'voltageStabilityPandaPower', 'overvoltageCascadePandaPower', 'dataCenterLoadLossPandaPower', 'motorStartingAnalysis',
    'transientStabilityAndes', 'eigenvalueAnalysisAndes', 'gridCodePqCalculation', 'gridCodeVqCalculation', 'weakGridConnectionTB671', 'harmonicAnanalysis',
    'harmonicAssessment', 'economicAnalysisPandaPower', 'dataCenterSiteScreeningPandaPower', 'dgInterconnectionOpenDss', 'bessSizingCalculation', 'bessDispatchReversalStudy'
];
const LIST = 6; // so many obstacles are named

function obstaclesOf(graph) {
    const elements = Object.values(graph.model.cells)
        .filter((cell) => FIELDS[typeOf(cell)] && cell.value && cell.value.getAttribute)
        .map((cell) => ({ id: cell.id, type: typeOf(cell), name: nameOf(cell), get: (name) => attribute(cell, name) }));
    return obstaclesIn(checkConnections(lightModel(graph)), elements);
}

/** @returns {Promise<boolean>} whether the study goes on; otherwise the element to look at is selected */
async function ask(graph, list) {
    let [shown] = list;
    const goesOn = await showConfirmDialog({
        name: 'study-check',
        title: 'The network is not complete yet',
        message: `${list.length > 1 ? 'These points keep' : 'This keeps'} the study from being calculated:`,
        items: [
            ...list.slice(0, LIST).map((one) => ({ text: one.text, hint: one.hint, onSelect: one.id ? () => { shown = one; } : null })),
            ...(list.length > LIST ? [`and ${list.length - LIST} more (Simulate > Check Connections)`] : [])
        ],
        cancelLabel: 'Show in Diagram',
        confirmLabel: 'Continue Anyway'
    });
    if (goesOn) return true;
    const cell = shown.id && graph.model.getCell(shown.id);
    if (cell) {
        graph.setSelectionCell(cell);
        graph.scrollCellToVisible(cell, true);
    }
    return false;
}

export function installStudyCheck(ui) {
    const { graph } = ui.editor;
    if (ui.actions.electrisimStudyCheck) return;
    ui.actions.electrisimStudyCheck = true;
    let accepted = ''; // not asked again for the same
    for (const name of STUDIES) {
        const action = ui.actions.get(name);
        if (!action || !action.funct) continue;
        const { funct } = action;
        action.funct = function (...args) {
            const list = obstaclesOf(graph);
            const key = list.map(({ text }) => text).join('|');
            if (!list.length || key === accepted) return funct.apply(this, args);
            ask(graph, list).then((goesOn) => {
                if (!goesOn) return;
                accepted = key;
                funct.apply(this, args);
            });
            return undefined;
        };
    }
    // A study that ends in an error of its own says so, and its progress window does not stay over the diagram.
    const tell = (error, hasEnded) => {
        const message = String((error && error.message) || '');
        const isRefused = REFUSED.test(message);
        const isRunning = !!document.getElementById('simulation-progress-overlay');
        if (!isRefused && !(hasEnded && isRunning && /\/js\/electrisim\//.test(error && error.stack) && error.name !== 'AbortError')) return;
        closeSimulationProgress();
        const named = refusal(message, (id) => {
            const cell = graph.model.getCell(id);
            return cell ? nameOf(cell) : '';
        });
        window.alert(isRefused ? `The calculation failed: ${named}` :
            `The calculation failed: The network could not be read. Simulate > Check Connections shows what is still open in it.\n\n${error.name || 'Error'}: ${named}`);
    };
    window.addEventListener('unhandledrejection', (e) => tell(e.reason, true));
    window.addEventListener('error', (e) => tell(e.error));
}
