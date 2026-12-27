/**
 * Places of the result figures (js/electrisim/results/resultLayout.js): on random single-line diagrams no figure covers
 * anything as long as there is room, crowded ones come out better than by rule, and large ones are quick.
 * Run: node scripts/result-layout.test.js
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

global.window = global;
const file = path.join(__dirname, '../src/main/webapp/js/electrisim/results/resultLayout.js');
vm.runInThisContext(fs.readFileSync(file, 'utf8'), { filename: 'resultLayout.js' });
const L = global.resultLayout;

/** Repeatable random numbers. */
function random(seed) {
    return () => {
        seed = (seed * 1664525 + 1013904223) % 4294967296;
        return seed / 4294967296;
    };
}

/** Rows of busbars with names, feeders between the rows and symbols below; pitch is the distance between wires. */
function diagram(seed, rows, columns, pitch) {
    const r = random(seed);
    const d = { symbols: [], names: [], wires: [], taken: [] };
    const labels = [];
    const bars = [];
    for (let row = 0; row < rows; row++) {
        for (let col = 0; col < columns; col++) {
            const count = 2 + Math.floor(r() * 3);
            const x = col * pitch * 6 + r() * 20;
            const y = row * 260;
            const bar = { x, y: y - 2, w: pitch * (count + 0.4), h: 4 };
            const left = r() < 0.6;
            const name = { x: left ? x : x + bar.w - 70, y: y - 17, w: 70, h: 13 };
            const wires = [];
            d.symbols.push(bar);
            d.names.push(name);
            for (let k = 0; k < count; k++) {
                const wx = x + pitch * (k + 0.5) + r() * 6;
                const symbol = { x: wx - 15, y: y + 55, w: 30, h: 30 };
                const wire = { x1: wx, y1: y, x2: wx, y2: y + 55 };
                d.symbols.push(symbol);
                d.names.push({ x: wx - 25, y: y + 88, w: 50, h: 13 });
                d.wires.push(wire);
                wires.push(wire);
                labels.push({ w: 45, h: 22, spots: L.besideSymbol(symbol, 45, 22, [wire]), what: 'symbol' });
            }
            if (row) {
                const above = bars[(row - 1) * columns + col];
                const wx = Math.max(x, above.x) + 8 + r() * 30;
                const points = [{ x: wx, y: y - 260 }, { x: wx, y: y - 120 }, { x: wx + 6, y: y - 120 }, { x: wx + 6, y }];
                points.slice(1).forEach((p, i) => d.wires.push({ x1: points[i].x, y1: points[i].y, x2: p.x, y2: p.y }));
                wires.push(d.wires[d.wires.length - 1]);
                labels.push({ w: 55, h: 44, spots: L.alongLine(points, 55, 44), what: 'line' });
            }
            bars.push(bar);
            labels.push({ w: 42, h: 33, spots: L.alongBar(bar, 42, 33, name, wires), what: 'busbar' });
        }
    }
    return { d, labels };
}

/** Pairs of a label and what it covers. */
function covered(places, d) {
    let n = 0;
    places.forEach((p, i) => {
        d.symbols.concat(d.names).forEach((s) => { if (L.common(p, s, 0) > 0.01) n++; });
        d.wires.forEach((w) => { if (L.lengthInside(w, p) > 0.01) n++; });
        places.slice(i + 1).forEach((q) => { if (L.common(p, q, 0) > 0.01) n++; });
    });
    return n;
}

// ----- with room, nothing is covered
let labelsSeen = 0;
for (let seed = 1; seed <= 150; seed++) {
    const { d, labels } = diagram(seed, 2 + seed % 3, 1 + seed % 3, 90);
    const places = L.place(labels, d);
    labelsSeen += labels.length;
    assert.strictEqual(places.filter(Boolean).length, labels.length, 'every label has a place');
    assert.strictEqual(covered(places, d), 0, 'seed ' + seed + ': nothing is covered');
    places.forEach((p, i) => assert(p.w === labels[i].w && p.h === labels[i].h && p.side, 'size and side of the label'));
}

// ----- without room, far less is covered than with every label on its first spot
let byRule = 0;
let found = 0;
for (let seed = 1; seed <= 60; seed++) {
    const { d, labels } = diagram(seed, 3, 3, 52);
    byRule += covered(labels.map((l) => ({ ...l.spots.reduce((a, b) => (b.cost < a.cost ? b : a)), w: l.w, h: l.h })), d);
    found += covered(L.place(labels, d), d);
}
assert(found < byRule * 0.35, 'crowded diagrams: ' + found + ' instead of ' + byRule + ' pairs');

// ----- labels that stay are kept clear
{
    const { d, labels } = diagram(7, 2, 2, 90);
    const free = L.place(labels, d);
    d.taken = [{ x: free[0].x - 4, y: free[0].y - 4, w: free[0].w + 8, h: free[0].h + 8 }];
    L.place(labels, d).forEach((p) => assert(L.common(p, d.taken[0], 0) <= 0.01, 'a dragged label is not covered'));
}

// ----- single spots
{
    const symbol = { x: 100, y: 100, w: 30, h: 30 };
    const [alone] = L.place([{ w: 40, h: 22, spots: L.besideSymbol(symbol, 40, 22, []) }], { symbols: [symbol], names: [], wires: [] });
    assert(alone.x === 135 && alone.y === 104 && alone.side === 'right', 'a symbol has its figures on the right, level with it');
    const name = { x: 135, y: 108, w: 60, h: 14 };
    const [left] = L.place([{ w: 40, h: 22, spots: L.besideSymbol(symbol, 40, 22, []) }], { symbols: [symbol], names: [name], wires: [] });
    assert.strictEqual(left.side, 'left', 'on the left when its name stands on the right');

    const bar = { x: 0, y: 0, w: 300, h: 4 };
    const title = { x: 0, y: -16, w: 60, h: 13 };
    const under = L.place([{ w: 42, h: 33, spots: L.alongBar(bar, 42, 33, title, []) }], { symbols: [bar], names: [title], wires: [] })[0];
    assert(under.side === 'below' && under.x === 0, 'a busbar has its figures under its name');
    const upright = { x: 0, y: 0, w: 4, h: 300 };
    const beside = L.place([{ w: 42, h: 33, spots: L.alongBar(upright, 42, 33, null, []) }], { symbols: [upright], names: [], wires: [] })[0];
    assert(beside.side === 'right' && beside.y === 0, 'an upright busbar has them on its right');

    const slanted = [{ x: 0, y: 0 }, { x: 200, y: 160 }];
    const wire = { x1: 0, y1: 0, x2: 200, y2: 160 };
    const [onSlope] = L.place([{ w: 50, h: 33, spots: L.alongLine(slanted, 50, 33) }], { symbols: [], names: [], wires: [wire] });
    assert.strictEqual(L.lengthInside(wire, onSlope), 0, 'beside a slanted line, not on it');
    assert.deepStrictEqual(L.place([{ w: 10, h: 10, spots: [] }], { symbols: [], names: [], wires: [] }), [null], 'no spots, no place');
}

// ----- wires through a rectangle
assert.strictEqual(L.lengthInside({ x1: -10, y1: 5, x2: 30, y2: 5 }, { x: 0, y: 0, w: 20, h: 10 }), 20);
assert.strictEqual(L.lengthInside({ x1: 5, y1: 2, x2: 5, y2: 8 }, { x: 0, y: 0, w: 20, h: 10 }), 6);
assert.strictEqual(L.lengthInside({ x1: 25, y1: 0, x2: 25, y2: 10 }, { x: 0, y: 0, w: 20, h: 10 }), 0);
assert.strictEqual(L.lengthInside({ x1: 0, y1: 20, x2: 30, y2: 20 }, { x: 0, y: 0, w: 20, h: 10 }), 0);

// ----- the largest networks that are labelled (200 busbars, loadFlow.js) take a moment, not seconds
{
    const { d, labels } = diagram(3, 14, 14, 60);
    const start = process.hrtime.bigint();
    L.place(labels, d);
    const ms = Number(process.hrtime.bigint() - start) / 1e6;
    assert(ms < 1500, labels.length + ' labels took ' + ms.toFixed(0) + ' ms');
    console.log(`result layout: ok (${labelsSeen} labels on 150 random diagrams clear; crowded: ${found} instead of ${byRule} pairs covered; ${labels.length} labels in ${ms.toFixed(0)} ms)`);
}
