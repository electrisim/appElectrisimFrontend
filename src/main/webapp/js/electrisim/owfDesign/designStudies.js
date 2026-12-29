/**
 * Runs the P-Q and U-Q grid code studies of the diagram on a calculated design. They read their network from a diagram: the design is drawn into
 * one that is not on show, so the user's diagram stays as it is.
 */
import { drawDesign } from './designToModel.js?v=3ccc50fdff';
import { limitTurbines } from './furtherStudies.js?v=9a425d7ed4';
import { CUSTOM } from './designModel.js?v=551919801f';

const ABOVE = '10004';          // over the window of the wind farm design

/** The editor with the network of a design in place of the user's diagram. share: part of the turbines' capability (%), null for the whole of it. */
export function designEditor(ui, network, share = null) {
    const graph = new window.Graph(document.createElement('div'));
    graph.view.rendering = false;               // nobody looks at it
    drawDesign(graph, share === null ? network : { ...network, elements: limitTurbines(network.elements, share / 100) });
    Object.values(graph.getModel().cells).forEach((cell) => mxObjectIdentity.get(cell));         // the studies name the elements by it
    const editor = Object.create(ui.editor, { graph: { value: graph } });
    return Object.create(ui, { editor: { value: editor } });
}

/** The cell of an element of the design. */
const cellOf = (graph, name) => Object.values(graph.getModel().cells).find((c) => c.value?.getAttribute?.('owf_design') === name);

function put(dialog, id, value) {
    const input = dialog.inputs.get(id);
    if (!input || value === undefined || value === null) return;
    if (input.type === 'radio' || input.tagName === undefined) {
        const own = dialog.container?.querySelector(`input[type="radio"][name="${id}"][value="${value}"]`);
        if (own) { own.checked = true; own.dispatchEvent(new Event('change')); }
    } else if (input.type === 'checkbox') input.checked = value === true || value === 'true';
    else if ('value' in input && !input._multiCheckboxes) {
        input.value = String(value);
        input.dispatchEvent(new Event('change'));
    }
}

/** Ticks of a list of elements; ids: which ones, null for all. */
function tick(dialog, id, ids = null) {
    (dialog.inputs.get(id)?._multiCheckboxes || []).forEach((box) => { box.checked = !ids || ids.includes(box.value); });
}

/** The result with the names of the design in place of the numbers of the cells. */
function named(graph, data) {
    const names = new Map(Object.values(graph.getModel().cells).filter((c) => c.mxObjectId && c.value?.getAttribute?.('name')).map((c) => [c.mxObjectId.replace('#', '_'), c.value.getAttribute('name')]));
    const walk = (x) => (typeof x === 'string' ? names.get(x) ?? x : Array.isArray(x) ? x.map(walk) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, walk(v)])) : x);
    return walk(data);
}

/** The requirement table with own rows, [[P or U, Q min, Q max]] in MW, pu and Mvar. */
function fillRows(dialog, kind, rows) {
    const [body, key, add] = kind === 'pq' ? ['_requirementsBody', 'requirementRows', '_addRequirementRow'] : ['_uqRequirementsBody', 'uqRequirementRows', '_addUqRequirementRow'];
    if (!dialog[body] || !dialog[add]) return;
    dialog[body].replaceChildren();
    dialog[key] = [];
    rows.forEach((r) => dialog[add](dialog[body], ...r));
}

/** Fills the window of the study with the data of the design, or with what was entered the last time. */
function prefill(dialog, kind, graph, { result, request, template, values, same }) {
    const mw = result.summary.installed_mw;
    put(dialog, 'pccBusId', cellOf(graph, 'owf_poc')?.id);
    put(dialog, 'extGridId', cellOf(graph, 'owf_grid')?.id);
    put(dialog, 'frequency', String(result.network.frequency || 50));
    put(dialog, 'pnMw', mw);
    put(dialog, 'iTrfCtrl', true);
    ['generatorIds', 'shuntIds', 'sscIds'].forEach((id) => tick(dialog, id));           // the whole design works, with its harmonic filter
    if (dialog._pRatedInput) dialog._pRatedInput.value = String(mw);
    const code = request.grid_code || {};
    const table = code[kind] || {};
    const xs = table.p_pu || table.u_pu || [];
    const rows = xs.map((x, i) => [kind === 'pq' ? Number((x * mw).toFixed(2)) : x, Number((table.q_min_pu[i] * mw).toFixed(2)), Number((table.q_max_pu[i] * mw).toFixed(2))]);
    const select = kind === 'pq' ? dialog._templateSelect : dialog._uqTemplateSelect;
    if (select && rows.length) {
        select.value = [...select.options].some((o) => o.value === template) ? template : CUSTOM;
        select.dispatchEvent(new Event('change'));
        fillRows(dialog, kind, rows);           // also for a ready-made grid code: these are its values for this wind farm
    }
    if (!values) return;
    if (same) ['generatorIds', 'excludeGeneratorIds', 'shuntIds', 'sscIds'].forEach((id) => { if (Array.isArray(values[id])) tick(dialog, id, values[id].map(String)); });
    Object.entries(values).forEach(([id, v]) => { if (!Array.isArray(v) && typeof v !== 'object' && !/Id$/.test(id)) put(dialog, id, v); });
    const own = kind === 'pq' ? values.requirements?.map((r) => [r.p, r.qMin, r.qMax]) : values.uqRequirements?.map((r) => [r.u, r.qMin, r.qMax]);
    if (own?.length) fillRows(dialog, kind, own);
}

/**
 * Opens the window of a study for a design.
 * @param {'pq'|'uq'} kind
 * @param {object} study { result, request, share, template, values, same, done(report, parameters, values) }: share: see designEditor(); template: key of the grid code; values of an
 *   earlier run to start from; same: it was a run on this very network
 */
export async function openDesignStudy(kind, ui, { done, ...study }) {
    const module = kind === 'pq' ? await import('../gridCodePqAnalysis.js?v=1a81ac664b') : await import('../gridCodeVqAnalysis.js?v=aa10bf9b24');
    const editorUi = designEditor(ui, study.result.network, study.share);
    module.default(editorUi, null, null, {
        opened: (dialog) => {
            if (dialog.modalOverlay) dialog.modalOverlay.style.zIndex = ABOVE;
            prefill(dialog, kind, editorUi.editor.graph, study);
        },
        done: (report, params, values) => done(named(editorUi.editor.graph, report), params, values)
    });
}
