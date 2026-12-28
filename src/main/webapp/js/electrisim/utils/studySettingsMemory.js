// studySettingsMemory.js - Remember each simulation tab's last settings in the diagram.
// Settings are saved as JSON on the diagram root cell, so they travel with the model file
// (same idea as the BESS Dispatch Reversal study, which stores them on its Storage cell).
// The attribute is not an element property, so it is never sent to the backend.

const SETTINGS_ATTR = 'electrisim_study_settings';

// Dialog class name -> study key. Every simulation tab that should remember its settings.
const STUDY_KEYS = {
    LoadFlowDialog: 'loadFlow',
    OpenDSSLoadFlowDialog: 'loadFlowOpenDss',
    ShortCircuitDialog: 'shortCircuit',
    OptimalPowerFlowDialog: 'optimalPowerFlow',
    TimeSeriesSimulationDialog: 'timeSeries',
    ContingencyDialog: 'contingency',
    GridCodePqDialog: 'gridCodePq',
    GridCodeVqDialog: 'gridCodeVq',
    HarmonicAnalysisDialog: 'harmonic',
    ProtectionCoordinationDialog: 'protectionCoordination',
    BessSizingDialog: 'bessSizing',
    BessPreliminaryDesignDialog: 'bessPreliminaryDesign',
    DataCenterSiteScreeningDialog: 'dataCenterSiteScreening',
    OvervoltageCascadeDialog: 'overvoltageCascade',
    DataCenterLoadLossDialog: 'dataCenterLoadLoss',
    VoltageStabilityDialog: 'voltageStability',
    GridFormingStatcomDialog: 'gridFormingStatcom',
    GridFormingEmtDialog: 'gridFormingEmt',
    WeakGridConnectionDialog: 'weakGridConnection',
    CableAmpacityDialog: 'cableAmpacity',
    HarmonicAssessmentDialog: 'harmonicAssessment',
    ExportAvailabilityDialog: 'exportAvailability',
    ArcFlashDialog: 'arcFlash',
    MotorStartingDialog: 'motorStarting',
    EigenvalueAnalysisDialog: 'eigenvalueAnalysis',
    TransientAnalysisDialog: 'transientAnalysis',
    EconomicAnalysisDialog: 'economicAnalysis'
};

// Studies that do not remember their settings here, but start with the frequency of the network too
const FREQUENCY_ONLY = new Set(['DgInterconnectionDialog', 'BessDispatchReversalDialog']);

/** The key of a dialog's settings: its own (one class for many studies) or by its class name. */
function studyKeyOf(dialog) {
    return dialog?.studySettingsKey || STUDY_KEYS[dialog?.constructor?.name];
}

/** True for the simulation input dialogs (the ones whose settings are remembered). */
export function isSimulationStudyDialog(dialog) {
    return !!studyKeyOf(dialog);
}

// Field types whose value is a plain string/boolean that can be stored and restored.
const REMEMBERED_TYPES = new Set(['text', 'number', 'select', 'checkbox', 'radio', 'textarea']);

// Custom fields (e.g. text areas) opt in with `remember: true`.
function _remembered(param) {
    return REMEMBERED_TYPES.has(param.type) || (param.type === 'custom' && param.remember === true);
}

function _graphOf(dialog) {
    return dialog?.graph
        || dialog?.ui?.editor?.graph
        || window.App?.main?.editor?.graph
        || window.App?.main?.editor?.editorUi?.editor?.graph
        || null;
}

function _readAll(graph) {
    try {
        const root = graph?.getModel?.().getRoot?.();
        const attrs = root?.value?.attributes;
        if (!attrs) return {};
        for (let i = 0; i < attrs.length; i++) {
            if (attrs[i].nodeName === SETTINGS_ATTR) {
                const parsed = JSON.parse(attrs[i].nodeValue);
                return parsed && typeof parsed === 'object' ? parsed : {};
            }
        }
    } catch (e) { /* ignore: missing or malformed settings start empty */ }
    return {};
}

/** Write attributes onto the diagram root (undoable; marks the diagram modified). */
function _writeRoot(graph, attributes) {
    const model = graph?.getModel?.();
    const root = model?.getRoot?.();
    if (!root) return false;
    // The same study with the same settings again: nothing to save, no redraw of the whole diagram, no undo step
    if (Object.entries(attributes).every(([key, value]) => root.value?.getAttribute?.(key) === String(value))) return true;
    let node;
    if (root.value && typeof root.value.cloneNode === 'function') {
        node = root.value.cloneNode(true);
    } else if (typeof mxUtils !== 'undefined') {
        node = mxUtils.createXmlDocument().createElement('object');
    } else {
        return false;
    }
    Object.entries(attributes).forEach(([key, value]) => node.setAttribute(key, value));
    model.beginUpdate();
    try {
        model.setValue(root, node);
    } finally {
        model.endUpdate();
    }
    return true;
}

// The frequency belongs to the network, not to one study: the import of a network sets it, and so does the last
// study that was run. Every study dialog starts with it. A 60 Hz network calculated at 50 Hz has 17 % less line
// charging, and nothing on the screen says so.
const FREQUENCY_ATTR = 'electrisim_system_frequency_hz';

/** Frequency of the network on this diagram in Hz, or null when it is not known. */
export function systemFrequency(graph) {
    const hz = Number(graph?.getModel?.()?.getRoot?.()?.value?.getAttribute?.(FREQUENCY_ATTR));
    return hz > 0 ? hz : null;
}

export function setSystemFrequency(graph, hz) {
    return _writeRoot(graph, { [FREQUENCY_ATTR]: String(hz) });
}

/** Parameter lists of a dialog with a frequency field; a dialog with tabs has one per tab. */
function _frequencyLists(dialog) {
    const lists = [dialog.parameters, ...Object.values(dialog)].filter((list) =>
        Array.isArray(list) && list.some((param) => param?.id === 'frequency'));
    return [...new Set(lists)];
}

function _applySystemFrequency(dialog, graph) {
    const hz = systemFrequency(graph);
    if (hz) _frequencyLists(dialog).forEach((list) => _applySaved(list, { frequency: String(hz) }));
}

function _applySaved(parameters, saved) {
    (parameters || []).forEach((param) => {
        if (!param || !param.id || !_remembered(param) || !(param.id in saved)) return;
        const value = saved[param.id];
        if (param.type === 'radio') {
            // A value no option has (e.g. a frequency typed into the old number field) would leave
            // every radio unchecked; keep the dialog's own default then, as for selects.
            if (!(param.options || []).some((option) => String(option.value) === String(value))) return;
            (param.options || []).forEach((option) => {
                option.default = String(option.value) === String(value);
            });
            return;
        }
        if (param.type === 'select' && Array.isArray(param.options) && param.options.length
            && !param.options.some((option) => String(option.value) === String(value))) {
            // Element ids change between diagrams; keep the dialog's own default when the saved one is gone.
            return;
        }
        param.value = param.type === 'checkbox' ? !!value : String(value);
    });
}

/**
 * Value of the checked radio of a radio parameter. Dialogs register radios differently
 * (Dialog.js by `${id}_${value}`, RPCDialog and its subclasses by `id` -> the checked radio,
 * others not at all), so try each, then fall back to the dialog's own DOM.
 */
function _checkedRadioValue(dialog, param) {
    const options = param.options || [];
    const byValue = options.find((option) =>
        dialog.inputs?.get?.(`${param.id}_${option.value}`)?.checked
    );
    if (byValue) return String(byValue.value);
    const roots = [dialog.container, dialog.dialogContent, dialog.modal, dialog.form]
        .filter((el) => el && typeof el.querySelector === 'function');
    for (const root of roots) {
        const radios = root.querySelectorAll('input[type="radio"]');
        for (const el of radios) {
            if (el.name === param.id && el.checked) return String(el.value);
        }
    }
    const byId = dialog.inputs?.get?.(param.id);
    if (byId && byId.type === 'radio' && byId.checked) return String(byId.value);
    // LoadFlowDialog registers the radio group's container under the parameter id.
    if (byId && typeof byId.querySelector === 'function') {
        const checked = byId.querySelector(`input[type="radio"][name="${param.id}"]:checked`);
        if (checked) return String(checked.value);
    }
    return null;
}

function _snapshot(dialog) {
    const values = {};
    (dialog.parameters || []).forEach((param) => {
        if (!param || !param.id || !_remembered(param)) return;
        if (param.type === 'radio') {
            const selected = _checkedRadioValue(dialog, param);
            if (selected != null) values[param.id] = selected;
            return;
        }
        const input = dialog.inputs?.get?.(param.id);
        if (!input) return;
        values[param.id] = param.type === 'checkbox' ? !!input.checked : String(input.value);
    });
    return values;
}

/**
 * Restore the remembered settings of this study into the dialog's fields, and return a callback
 * that also saves what the user ran with. Dialogs that are not simulation tabs are returned unchanged.
 */
export function rememberStudySettings(dialog, callback) {
    const studyKey = studyKeyOf(dialog);
    // A dialog with tabs keeps only the open tab in `parameters`: it can list all of them in
    // rememberedParameters() and give their values in rememberedValues(values).
    const parameters = typeof dialog?.rememberedParameters === 'function' ? dialog.rememberedParameters() : dialog?.parameters;
    const graph = _graphOf(dialog);
    if (FREQUENCY_ONLY.has(dialog?.constructor?.name)) _applySystemFrequency(dialog, graph);
    if (!studyKey || !Array.isArray(parameters)) return callback;
    if (graph) {
        const saved = _readAll(graph)[studyKey];
        if (saved && typeof saved === 'object') {
            // A dialog whose tabs share field ids (Load Flow: Pandapower and OpenDSS both have
            // frequency, algorithm, tolerance) restores its own tabs with applyRememberedSettings.
            if (typeof dialog.applyRememberedSettings === 'function') dialog.applyRememberedSettings(saved, _applySaved);
            else _applySaved(parameters, saved);
        }
        if (studyKey !== 'cableAmpacity') _applySystemFrequency(dialog, graph); // a cable alone has its own
    }
    return (values) => {
        if (values && graph) {
            try {
                const all = _readAll(graph);
                all[studyKey] = typeof dialog.rememberedValues === 'function' ? dialog.rememberedValues(values) : _snapshot(dialog);
                const attributes = { [SETTINGS_ATTR]: JSON.stringify(all) };
                const hz = Number(values.frequency ?? _snapshot(dialog).frequency);
                if (hz > 0 && studyKey !== 'cableAmpacity') attributes[FREQUENCY_ATTR] = String(hz);
                _writeRoot(graph, attributes);
            } catch (e) {
                console.warn(`studySettingsMemory: could not save ${studyKey} settings`, e);
            }
        }
        return callback?.(values);
    };
}

// Bundled dialogs (no module import) reach the helper through the global.
globalThis.rememberStudySettings = rememberStudySettings;
