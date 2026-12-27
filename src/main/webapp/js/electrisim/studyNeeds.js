/**
 * Says at once when the diagram has nothing for a study to work on.
 *
 * Without this the user filled in a study's dialog, sent it, and only then read "No motors found". The check
 * runs when a study is chosen in the menu, before its dialog opens. It only looks for the kind of element:
 * whether the elements are connected and in service is still checked by the study.
 *
 * Then the values a study cannot do without are asked for (missingValuesDialog.js).
 *
 * missingForStudy() has no DOM access and is checked by scripts/study-needs.test.js.
 */

import { valuesComplete, askMissingValues } from './missingValuesDialog.js?v=abab1407de';

const BUS = ['Bus', 'Busbar', 'DC Bus'];
const PLANT = { any: ['Static Generator', 'Asymmetric Static Generator', 'Wind Turbine'], one: 'Static Generator or Wind Turbine' };
const LOAD = { any: ['Load', 'Asymmetric Load', 'Load 1ph', 'Load DC'], one: 'Load' };
const STORAGE = { any: ['Storage'], one: 'Storage (battery)' };

/** Action name -> study name and the kinds of element it cannot do without, besides a bus. */
export const STUDY_NEEDS = {
    loadFlowCalculationPandaPower: { study: 'Load Flow' },
    shortCircuitCalculation: { study: 'Short Circuit' },
    optimalPowerFlowCalculationPandaPower: { study: 'Optimal Power Flow' },
    contingencyAnalysisPandaPower: { study: 'Contingency Analysis' },
    timeSeriesSimulationPanda: { study: 'Time Series Simulation' },
    voltageStabilityPandaPower: { study: 'Voltage Stability' },
    transientStabilityAndes: { study: 'Transient Stability' },
    overvoltageCascadePandaPower: { study: 'Overvoltage Cascade' },
    eigenvalueAnalysisAndes: { study: 'Eigenvalue Analysis' },
    harmonicAnanalysis: { study: 'Harmonic Analysis' },
    arcFlashAnalysis: { study: 'Arc Flash' },
    economicAnalysisPandaPower: { study: 'Economic Analysis' },
    motorStartingAnalysis: { study: 'Motor Starting', needs: { any: ['Motor'], one: 'Motor' } },
    protectionCoordinationPandaPower: { study: 'Protection Coordination', needs: { any: ['Switch'], one: 'Switch' } },
    weakGridConnectionTB671: { study: 'Weak Grid Connection', needs: PLANT },
    gridCodePqCalculation: { study: 'Grid Code Compliance (P-Q)', needs: PLANT },
    gridCodeVqCalculation: { study: 'Grid Code Compliance (V-Q)', needs: PLANT },
    dataCenterLoadLossPandaPower: { study: 'Data Center Load Loss', needs: LOAD },
    dataCenterSiteScreeningPandaPower: { study: 'Data Center Site Screening', needs: LOAD },
    bessSizingCalculation: { study: 'BESS Sizing', needs: STORAGE },
    bessDispatchReversalStudy: { study: 'BESS Dispatch Reversal', needs: STORAGE },
    dgInterconnectionOpenDss: {
        study: 'DG Interconnection Screening',
        needs: {
            any: ['PVSystem', 'Storage', 'Generator', 'Static Generator', 'Wind Turbine', 'Generator 1ph'],
            one: 'Generator, PV System or Storage'
        }
    }
};

/**
 * The message for a study that cannot run on this diagram, or null when it can.
 * @param {string} action - name of the menu action
 * @param {Set<string>} kinds - the kinds of element (shapeELXXX) on the diagram
 */
export function missingForStudy(action, kinds) {
    const entry = STUDY_NEEDS[action];
    if (!entry) return null;
    if (!BUS.some((k) => kinds.has(k))) {
        return `The diagram has no buses yet:\n\n${entry.study} needs a network. Draw one with the symbols in the panel on ` +
            'the left, or open an example with File > New.';
    }
    const { needs } = entry;
    if (!needs || needs.any.some((k) => kinds.has(k))) return null;
    const article = /^[AEIOU]/i.test(needs.one) ? 'an' : 'a';
    return `${entry.study} needs ${article} ${needs.one}:\n\nThis diagram has none. Drag one from the panel on the left, ` +
        'connect it to a bus and start the study again.';
}

/** The kinds of element on the page that is open. */
export function kindsOnDiagram(graph) {
    const kinds = new Set();
    for (const cell of Object.values(graph.getModel().cells || {})) {
        const m = /(?:^|;)shapeELXXX=([^;]+)/.exec(cell.getStyle?.() || '');
        if (m) kinds.add(m[1]);
    }
    return kinds;
}

export function installStudyNeeds(editorUi) {
    const { actions, editor } = editorUi || {};
    if (!actions || !editor || editorUi.electrisimStudyNeeds) return;
    editorUi.electrisimStudyNeeds = true;
    Object.keys(STUDY_NEEDS).forEach((name) => {
        const action = actions.get(name);
        if (!action || typeof action.funct !== 'function') return;
        const start = action.funct;
        action.funct = function (...args) {
            let message = null;
            try {
                message = missingForStudy(name, kindsOnDiagram(editor.graph));
            } catch (e) {
                console.warn('Study check skipped:', e); // the study does its own checks
            }
            if (message) {
                alert(message);
                return undefined;
            }
            const open = () => start.apply(this, args);
            let complete = true;
            try {
                complete = valuesComplete(editor.graph);
            } catch (e) {
                console.warn('Check for missing values skipped:', e);
            }
            if (complete) return open();
            askMissingValues(editorUi, STUDY_NEEDS[name].study, open).catch((e) => {
                console.warn('Missing values could not be asked for:', e);
                open();
            });
            return undefined;
        };
    });
}
