/**
 * Results hold for the network as it was calculated. When it is changed afterwards they are out of date: their figures
 * turn pale, the colours of the study give way to the voltage levels, and the dashboard offers to calculate again. Moving
 * things or renaming them changes nothing, and an undo back to the calculated network makes the results valid again.
 */
import { isAsking } from '../utils/confirmDialog.js?v=f83f7cac6d';
import { edgeKind, isElectricalEdgeKind, shapeFromStyle, vertexKind } from '../utils/connectionRules.js?v=1e1bc3e602';
import { installResultUndo, lastStudy } from './resultUndo.js?v=383a392726';
import { isOutdated, setOutdated } from '../utils/diagramColours.js?v=a9c30be429';

/** Data that no study reads. */
const NO_INPUT = /^(?:id|name|label|placeholders?|placeholderId|tooltip|link|nameplate|timestamp|term_label_\d|geo_\w+|latitude|longitude|lat|lng|lon)$|cost|[Ee]conomic|_parameters$/;

const calculated = new WeakMap(); // root of a page -> its network when the results were written

const kindOf = (cell) => (cell && cell.vertex ? vertexKind(shapeFromStyle(cell.style), cell.style) : null);
const isResult = (cell) => /(?:^|;)shapeELXXX=Result/.test((cell && cell.style) || '');

/**
 * A value as it counts: "1.0" is 1, "True" is true, and what is empty, zero, no or in service is as if it was not written,
 * for the dialogs add such values when they are applied.
 */
export function valueKey(name, text) {
    const plain = String(text == null ? '' : text).trim();
    const value = plain !== '' && Number.isFinite(Number(plain)) ? String(Number(plain)) : plain.toLowerCase();
    if (/^(?:|0|false|no|none|null|undefined|nan|n\/a|\{\}|\[\])$/.test(value) && !(name === 'in_service' || name === 'closed')) return '';
    return name === 'in_service' && /^(?:|1|true|yes)$/.test(value) ? '' : value;
}

/** A short text that differs when a study would get another network: the elements, their data and their wires. */
export function networkKey(model) {
    let [h1, h2, count] = [0x9dc5811c, 0x41c6ce57, 0];
    const add = (text) => {
        for (let i = 0; i < text.length; i++) {
            const c = text.charCodeAt(i);
            h1 = Math.imul(h1 ^ c, 2654435761);
            h2 = Math.imul(h2 ^ c, 1597334677);
        }
    };
    for (const cell of Object.values(model.cells || {})) {
        const kind = kindOf(cell);
        if (cell.vertex ? kind === 'other' : !cell.edge || !isElectricalEdgeKind(edgeKind(shapeFromStyle(cell.style), kindOf(cell.source), kindOf(cell.target)))) continue;
        count++;
        add(`${cell.id}|${shapeFromStyle(cell.style)}|${cell.source ? cell.source.id : ''}|${cell.target ? cell.target.id : ''}`);
        const { attributes } = cell.value || {};
        const sorted = [];
        for (let i = 0; attributes && i < attributes.length; i++) {
            const { name, value } = attributes[i];
            const counts = NO_INPUT.test(name) ? '' : valueKey(name, value);
            if (counts) sorted.push(`${name}=${counts}`);
        }
        add(`|${sorted.sort().join('|')}\n`);
    }
    return `${count}:${(h1 >>> 0).toString(36)}${(h2 >>> 0).toString(36)}`;
}

const STYLE = `
.elxxx-figures,.elxxx-name{transition:opacity .2s}
.esimOutdated .elxxx-figures,.esimOutdated .elxxx-name{opacity:.32}
.esimOutdated #electrisim-loadflow-animation-overlay{display:none!important}
.esimOutdated #electrisim-health-dashboard .ehd-body>:not(.esim-outdated){opacity:.5}
.esim-outdated{display:flex;align-items:center;gap:10px;margin:0 0 12px;padding:8px 10px;border:1px solid #fcd34d;border-radius:8px;background:#fffbeb;color:#78350f;font-size:12px;line-height:1.35}
.esim-outdated span{flex:1}
.esim-outdated button{flex:none;padding:5px 9px;border:1px solid #d97706;border-radius:6px;background:#fff;color:#92400e;font:inherit;font-weight:600;cursor:pointer}
.esim-outdated button:hover{background:#fef3c7}
`;

/** Runs the last study once more, with the settings that its dialog remembers. */
export function calculateAgain(ui) {
    const shortCircuit = Object.values(ui.editor.graph.model.cells).some((cell) => /(?:^|;)elStudyColour=1/.test(cell.style || ''));
    ui.actions.get(shortCircuit ? 'shortCircuitCalculation' : 'loadFlowCalculationPandaPower').funct();
    const press = (tries) => {
        const button = [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Calculate' && b.offsetParent);
        if (button) button.click();
        else if (tries) window.setTimeout(() => press(isAsking('study-check') ? tries : tries - 1), 40);
    };
    press(75);
}

/** The notice that the results are out of date. */
export function outdatedNote(ui) {
    const note = Object.assign(document.createElement('div'), { className: 'esim-outdated' });
    const button = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Calculate again' });
    button.addEventListener('click', () => calculateAgain(ui));
    note.append(Object.assign(document.createElement('span'), { textContent: 'The network has changed since the last calculation.' }), button);
    return note;
}

export function installResultAge(ui) {
    const { graph } = ui.editor;
    const { model } = graph;
    if (model.electrisimResultAge) return;
    model.electrisimResultAge = true;
    document.head.appendChild(Object.assign(document.createElement('style'), { textContent: STYLE }));
    installResultUndo(ui);
    const { resultFigures } = window;
    if (!resultFigures) return;
    // A study writes plain text; the diagram keeps it in the style and shows a label (resultBoxes.js).
    const writes = (change) => change instanceof mxValueChange && isResult(change.cell) && resultFigures.isStudyText(String(change.value || ''));
    const hasText = (cell) => isResult(cell) && !!resultFigures.studyText(cell.style, cell.value);
    let [timer, written] = [0, false];

    /** What the dashboard says about it. */
    const tell = () => {
        const body = document.querySelector('#electrisim-health-dashboard .ehd-body');
        if (!body) return;
        const note = body.querySelector('.esim-outdated');
        if (!isOutdated(graph)) {
            if (note) note.remove();
            return;
        }
        if (note) return;
        body.prepend(outdatedNote(ui));
    };

    const check = () => {
        timer = 0;
        const { root } = model;
        const results = Object.values(model.cells || {}).some(hasText);
        const before = calculated.get(root);
        if (!results) calculated.delete(root);
        else if (written || !calculated.has(root)) calculated.set(root, networkKey(model));
        const step = written && lastStudy(ui.editor.undoManager);
        if (step) step.electrisimNetworks = [step.electrisimNetworks ? step.electrisimNetworks[0] : before, calculated.get(root)];
        written = false;
        const now = results && calculated.get(root) !== networkKey(model);
        if (now !== isOutdated(graph)) {
            setOutdated(graph, now);
            document.body.classList.toggle('esimOutdated', now);
            graph.view.validate();
            if (ui.format) ui.format.refresh();
            ui.fireEvent(new mxEventObject('electrisimResultsChanged'));
        }
        tell();
    };

    model.addListener(mxEvent.CHANGE, (_, e) => {
        const edit = e.getProperty('edit');
        const { changes = [], undone, redone, electrisimNetworks: networks } = edit || {};
        if (edit && !undone && !redone && changes.some(writes)) written = true;
        // With the results of a study its network is undone too: the results before it belong to another one.
        if (networks && (undone || redone)) {
            const network = networks[undone ? 0 : 1];
            if (network) calculated.set(model.root, network);
            else calculated.delete(model.root);
        }
        window.clearTimeout(timer);
        timer = window.setTimeout(check, written ? 0 : 120);
    });
    // A dashboard that is opened later.
    new MutationObserver(() => isOutdated(graph) && tell()).observe(document.body, { childList: true });
}
