/**
 * What a study writes into the diagram is one step to undo (js/electrisim/results/resultUndo.js).
 * Run: node scripts/result-undo.test.js
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const cellOf = (type, style = '') => ({ style: `shapeELXXX=${type};${style}`, value: '' });
/** Changes as the model makes them: carried out at once, and turned round when they are carried out again. */
const change = (kind, cell, now) => {
    const one = { cell, [kind]: now, previous: cell[kind], execute() { [one[kind], one.previous] = [one.previous, cell[kind]]; cell[kind] = one[kind]; } };
    cell[kind] = now;
    return one;
};
const undo = (step) => step.changes.slice().reverse().forEach((c) => c.execute());
const redo = (step) => step.changes.forEach((c) => c.execute());

(async () => {
    const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'main', 'webapp', 'js', 'electrisim', 'results', 'resultUndo.js'), 'utf8');
    const { addTo, installResultUndo, lastStudy, studyPart } = await import(`data:text/javascript,${encodeURIComponent(source)}`);

    const [line, result, load] = [cellOf('Line', 'exitX=0.5;strokeColor=#111111;'), cellOf('Result'), cellOf('Load', 'rotation=90;')];
    const edit = (...changes) => ({ changes });
    assert.strictEqual(studyPart(edit(change('value', result, '1 MW'))), 'results');
    assert.strictEqual(studyPart(edit(change('value', result, '2 MW'), change('style', line, 'shapeELXXX=Line;exitX=0.5;strokeColor=#ff0000;'))), 'results');
    assert.strictEqual(studyPart(edit({ child: cellOf('FlowArrow'), parent: {}, index: 0 })), 'results');
    const recolour = change('style', line, 'shapeELXXX=Line;exitX=0.5;strokeColor=#00ff00;');
    assert.strictEqual(studyPart(edit(recolour)), 'colours');
    assert.strictEqual(studyPart(edit(recolour), (cell) => cell === line), '', 'colours of what is selected are set by hand');
    assert.strictEqual(studyPart(edit(change('style', line, 'shapeELXXX=Line;exitX=0.7;strokeColor=#00ff00;'))), '', 'another tap is no colour');
    assert.strictEqual(studyPart(edit(change('value', load, 'x'), change('value', result, '3 MW'))), '', 'data of an element: by the user');
    assert.strictEqual(studyPart(edit({ cell: load, geometry: {}, previous: {} })), '');
    assert.strictEqual(studyPart(edit()), '');

    // Two goes in one step: undo gives the first state, redo the last one, and no cell is in it twice.
    const [a, b] = [cellOf('Result'), cellOf('Result')];
    [a.value, b.value] = ['a0', 'b0'];
    const step = edit(change('value', a, 'a1'));
    addTo(step, edit(change('value', a, 'a2'), change('value', b, 'b2'), change('style', a, 'shapeELXXX=Result;x=1;')));
    addTo(step, edit(change('value', a, 'a3'), change('value', b, 'b3')));
    assert.strictEqual(step.changes.length, 3);
    for (let i = 0; i < 2; i++) {
        undo(step);
        assert.deepStrictEqual([a.value, b.value, a.style], ['a0', 'b0', 'shapeELXXX=Result;']);
        redo(step);
        assert.deepStrictEqual([a.value, b.value, a.style], ['a3', 'b3', 'shapeELXXX=Result;x=1;']);
    }

    // In the history: colours back, results much later, their places; then a change by the user and another study.
    global.mxEvent = { ADD: 'add' };
    global.mxEventObject = function () {};
    const manager = { history: [], indexOfNextAdd: 0, fireEvent() {}, undoableEditHappened(e) { this.history.length = this.indexOfNextAdd; this.history.push(e); this.indexOfNextAdd = this.history.length; } };
    installResultUndo({ editor: { undoManager: manager, graph: { isCellSelected: () => false } } });
    const { now } = Date;
    let clock = 0;
    Date.now = () => clock;
    const happens = (at, e) => { clock = at; manager.undoableEditHappened(e); return manager.history.length; };
    const results = () => edit(change('value', result, String(clock)));
    assert.strictEqual(happens(0, edit(change('value', load, 'p'))), 1);
    assert.strictEqual(lastStudy(manager), null);
    line.style = 'shapeELXXX=Line;exitX=0.5;strokeColor=#ff0000;';
    assert.strictEqual(happens(10, edit(change('style', line, 'shapeELXXX=Line;exitX=0.5;strokeColor=#000001;'))), 2);
    assert.strictEqual(happens(60000, results()), 2, 'the server took a minute');
    assert.strictEqual(happens(60100, results()), 2);
    assert.strictEqual(lastStudy(manager), manager.history[1]);
    assert.strictEqual(happens(90000, results()), 3, 'the next study is a step of its own');
    assert.strictEqual(happens(90100, edit(change('value', load, 'q'))), 4);
    assert.strictEqual(happens(90200, results()), 5, 'never into a change of the user');
    manager.indexOfNextAdd = 4; // undone
    assert.strictEqual(happens(90300, results()), 5, 'after an undo it replaces what was undone');
    Date.now = now;
    console.log('result-undo: a study is one step, undo and redo are exact');
})().catch((error) => {
    console.error(error);
    process.exit(1);
});
