/**
 * Wires and the arrows on them: a wire between two fixed ends in line is straight, also at the thin busbars of imported
 * networks (mxEdgeStyle.runsStraight in app.min.js), and the arrows of the power flow stay on their lines
 * (js/electrisim/results/flowArrows.js).
 * Run: node scripts/flow-arrows.test.js
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const js = path.join(__dirname, '..', 'src', 'main', 'webapp', 'js');

(async () => {
    const source = fs.readFileSync(path.join(js, 'electrisim', 'results', 'flowArrows.js'), 'utf8');
    const { partOf, pointAt } = await import(`data:text/javascript,${encodeURIComponent(source)}`);
    const course = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 300 }];
    assert.deepStrictEqual(pointAt(course, 0.125), { x: 50, y: 0, dx: 1, dy: 0 });
    assert.deepStrictEqual(pointAt(course, 0.5), { x: 100, y: 100, dx: 0, dy: 1 });
    assert.deepStrictEqual(pointAt(course, 1), { x: 100, y: 300, dx: 0, dy: 1 });
    assert.deepStrictEqual(partOf(course, { x: 103, y: 100 }), { part: 0.5, away: 3 });
    for (const part of [0, 0.1, 0.28, 0.6, 1]) assert.ok(Math.abs(partOf(course, pointAt(course, part)).part - part) < 1e-9);
    assert.strictEqual(partOf(course, { x: 500, y: 500 }).away, Infinity, 'an arrow that was left behind belongs to no place');
    assert.strictEqual(pointAt([{ x: 1, y: 1 }, { x: 1, y: 1 }], 0.5), null);

    const app = fs.readFileSync(path.join(js, 'app.min.js'), 'utf8');
    const from = app.indexOf('runsStraight: function');
    const runsStraight = new Function(`return ${app.slice(from + 'runsStraight: '.length, app.indexOf('OrthConnector: function', from)).replace(/,\s*$/, '')}`)();
    const cell = (x, y, width, height, type = 'Bus') => ({ x, y, width, height, style: type ? { shapeELXXX: type } : {}, getCenterX: () => x + width / 2, getCenterY: () => y + height / 2 });
    const straight = (a, b, source, target, hints, type = 'NotEditableLine', scale = 1) => runsStraight({ absolutePoints: [a, b].map(([x, y]) => ({ x, y })), view: { scale }, style: type ? { shapeELXXX: type } : {} }, source, target, hints);
    const [thin, load, below] = [cell(0, 100, 260, 2), cell(180, 150, 40, 50, 'Load'), cell(0, 400, 260, 2)];
    assert.ok(straight([200, 152], [200, 101], load, thin), 'a load below a thin busbar');
    assert.ok(straight([200, 101], [200, 401], thin, below), 'a line between two of them');
    assert.ok(straight([200.3, 101], [200, 401], thin, below), 'the taps are rounded');
    assert.ok(!straight([200, 101], [240, 401], thin, below), 'not in line: with corners');
    assert.ok(!straight([200, 101], [200, 401], thin, below, [{ x: 300, y: 200 }]), 'corners made by hand stay');
    assert.ok(!straight([200, 198], [200, 101], cell(180, 150, 40, 50, 'External Grid'), thin), 'the terminal looks away from the busbar: around the symbol');
    assert.ok(straight([260, 101], [400, 101], thin, cell(400, 100, 200, 2)), 'a coupler between two ends');
    assert.ok(!straight([0, 101], [400, 101], thin, cell(400, 100, 200, 2)), 'not along the busbar itself');
    assert.ok(!straight([200, 152], [200, 101], cell(180, 150, 40, 50, ''), cell(0, 100, 260, 2, ''), null, ''), 'drawings without a network are left to the editor');
    console.log('flow-arrows: straight wires and the places of arrows are right');
})().catch((error) => {
    console.error(error);
    process.exit(1);
});
