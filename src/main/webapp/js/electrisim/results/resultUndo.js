/**
 * What a study writes into the diagram is one step to undo. A load flow writes its results in several goes, some of them
 * much later than the first one; as steps of their own they would push what the user did before out of the history.
 */

const isResult = (cell) => /(?:^|;)shapeELXXX=(?:Result|FlowArrow)/.test((cell && cell.style) || '');

/** Colours of a study at lines and busbars, and the marks with which it finds them again. */
const COLOURS = /(?:^|;)(?:strokeColor|strokeWidth|fillColor|fontColor|opacity|electrisimFlowBase|el[A-Z]\w*)=[^;]*/g;
const withoutColours = (style) => String(style || '').replace(COLOURS, '').replace(/^;|;$/g, '');

const PAUSE = 3000; // between two goes of a study

/**
 * What an edit is: 'results' when it only writes results, with the colours of the study; 'colours' when it only takes
 * colours back, before the results come; '' for everything that a user does.
 * @param {(cell) => boolean} isSelected colours of what is selected are set by hand
 */
export function studyPart(edit, isSelected = () => false) {
    const others = edit.changes.filter((change) => !isResult(change.cell || change.child));
    const isColour = (change) => !change.child && change.cell && 'style' in change && withoutColours(change.style) === withoutColours(change.previous) && !isSelected(change.cell);
    if (!edit.changes.length || !others.every(isColour)) return '';
    return others.length < edit.changes.length ? 'results' : 'colours';
}

const kindOf = (change) => ('attribute' in change ? '' : ['child', 'value', 'style', 'geometry', 'visible', 'collapsed'].find((kind) => kind in change) || '');

/**
 * Adds an edit to an earlier one, so that both are undone together. A change that the earlier edit has already made to the
 * same cell is left out: undoing that one brings back the first state, and then keeps the last one for a redo.
 */
export function addTo(step, edit) {
    const done = step.electrisimDone || (step.electrisimDone = new Map());
    const isNew = (change) => {
        const [kind, cell] = [kindOf(change), change.child || change.cell];
        if (!kind || !cell) return true;
        if (!done.has(cell)) done.set(cell, new Set());
        const kinds = done.get(cell);
        const known = kinds.has(kind);
        kinds.add(kind);
        return !known;
    };
    if (!done.size) step.changes.forEach(isNew);
    step.changes.push(...edit.changes.filter(isNew));
}

/** @returns {object|null} the step to undo that holds the results of the last study */
export function lastStudy({ history, indexOfNextAdd }) {
    const step = history[indexOfNextAdd - 1];
    return step && step.electrisimStudy ? step : null;
}

export function installResultUndo({ editor }) {
    const { undoManager, graph } = editor;
    if (!undoManager || undoManager.electrisimStudies) return;
    undoManager.electrisimStudies = true;
    const { undoableEditHappened } = undoManager;
    undoManager.undoableEditHappened = function (edit) {
        const part = edit && edit.changes ? studyPart(edit, (cell) => graph.isCellSelected(cell)) : '';
        const step = lastStudy(this);
        const now = Date.now();
        const goesOn = part && step && this.indexOfNextAdd === this.history.length &&
            (now - step.electrisimStudy.at < PAUSE || (step.electrisimStudy.part === 'colours' && part === 'results'));
        if (goesOn) {
            addTo(step, edit);
            step.electrisimStudy = { at: now, part: step.electrisimStudy.part === 'results' ? 'results' : part };
            this.fireEvent(new mxEventObject(mxEvent.ADD, 'edit', step));
            return;
        }
        if (part) edit.electrisimStudy = { at: now, part };
        undoableEditHappened.apply(this, arguments);
    };
}
