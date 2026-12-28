/**
 * Texts on the dark drawing area (js/electrisim/utils/readableInk.js, darkDiagram.js): every text can be read on its
 * ground, colours keep their hue, and nothing changes on white.
 * Run: node scripts/dark-diagram.test.js
 */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');

const SRC = path.join(__dirname, '../src/main/webapp/js/electrisim');

async function load(...entries) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'el-dark-'));
    const seen = new Map();
    const copy = (file) => {
        if (seen.has(file)) return;
        const text = fs.readFileSync(file, 'utf8');
        seen.set(file, text);
        const out = path.join(dir, path.relative(SRC, file));
        fs.mkdirSync(path.dirname(out), { recursive: true });
        fs.writeFileSync(out, text);
        for (const m of text.matchAll(/\bfrom\s*['"](\.{1,2}\/[^'"?]+\.js)/g)) copy(path.resolve(path.dirname(file), m[1]));
    };
    try {
        fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}');
        entries.forEach((f) => copy(path.join(SRC, f)));
        return Object.assign({}, ...await Promise.all(entries.map((f) => import(pathToFileURL(path.join(dir, f)).href))));
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
}

(async () => {
    const { contrast, htmlOn, inkOn, installReadableTexts, rgbOf } = await load('utils/readableInk.js', 'utils/darkDiagram.js');

    // ----- colours
    assert.deepStrictEqual(['#fff', '#FF8000', 'black', 'rgb(255, 0, 51)', 'none', '', 'nonsense', '#12'].map(rgbOf),
        [[1, 1, 1], [1, 128 / 255, 0], [0, 0, 0], [1, 0, 0.2], null, null, null, null]);
    assert(Math.abs(contrast('#ffffff', '#000000') - 21) < 0.01 && contrast('#777', '#777') === 1);
    for (const ground of ['#2a2a2a', '#ffffff', '#e8f5e9', '#fff3cd', '#1e3a8a', '#808080']) {
        for (const ink of ['#000000', '#333333', '#b8101c', '#a35a00', '#157343', '#316ed1', '#f0f0f0', '#ffffff', 'red']) {
            const shown = inkOn(ink, ground);
            assert(contrast(shown, ground) >= 4.5 || /^#(?:000000|ffffff)$/.test(shown), `${ink} on ${ground}: ${shown}`);
            if (contrast(ink, ground) >= 4.5) assert.strictEqual(shown, ink, 'what can be read stays');
        }
    }
    const hue = (hex) => {
        const [r, g, b] = rgbOf(hex);
        return (Math.atan2(Math.sqrt(3) * (g - b), 2 * r - g - b) * 180) / Math.PI;
    };
    ['#b8101c', '#a35a00', '#157343', '#316ed1'].forEach((c) => assert(Math.abs(hue(inkOn(c, '#2a2a2a')) - hue(c)) < 3, `${c} keeps its hue`));
    assert.strictEqual(inkOn('inherit', '#2a2a2a'), 'inherit');
    assert.deepStrictEqual([inkOn('#333333', '#2a2a2a'), inkOn('#f0f0f0', '#e8f5e9')], ['#cccccc', '#0f0f0f'], 'greys change sides, as strong as before');

    // ----- inside the HTML of a label
    const html = htmlOn('<b>T1</b><br><font color="#b8101c"><b>93.7 %</b></font><span style="background-color:#ffffff;color: #333;font-size:9px">x</span>', '#2a2a2a');
    const [, tone] = /<font color="(#\w+)">/.exec(html);
    const [, grey] = /background-color:#ffffff;color: (#\w+);font-size:9px/.exec(html);
    assert(contrast(tone, '#2a2a2a') >= 4.5 && contrast(grey, '#2a2a2a') >= 4.5, html);
    assert.strictEqual(htmlOn('no colour here: <i>color</i>', '#2a2a2a'), 'no colour here: <i>color</i>');

    // ----- painted
    const canvas = { edge: '#f0f0f0' };
    const states = new Map();
    const graph = {
        container: { classList: { contains: () => true } },
        getStylesheet: () => ({ getDefaultEdgeStyle: () => ({ strokeColor: canvas.edge }) })
    };
    const view = { graph, getState: (cell) => states.get(cell) };
    const add = (style, parent, edge) => {
        const cell = { vertex: !edge, edge, parent };
        states.set(cell, { cell, style, view });
        return cell;
    };
    class Text {
        constructor(cell, color, value = 'text') { Object.assign(this, { state: states.get(cell), color, value }); }
        paint() { this.seen = [this.color, this.value]; }
    }
    installReadableTexts(Text);
    installReadableTexts(Text);
    const paint = (...args) => {
        const text = new Text(...args);
        const before = [text.color, text.value];
        text.paint();
        assert.deepStrictEqual([text.color, text.value], before, 'the text itself is left as it is');
        return text.seen;
    };
    const free = add({ fillColor: 'none' });
    const note = add({ fillColor: '#e8f5e9' });
    const inNote = add({ shape: 'text', fillColor: 'none' }, note);
    const below = add({ fillColor: '#ffffff', verticalLabelPosition: 'bottom' });
    const marked = add({ labelBackgroundColor: '#ffffff' }, null, true);
    const isLight = (cell, color) => contrast(paint(cell, color)[0], '#2a2a2a') >= 4.5;
    const isDark = (cell, color) => contrast(paint(cell, color)[0], '#ffffff') >= 4.5;
    assert(isLight(free, '#333333') && isLight(free, 'default') && isLight(below, '#000000'), 'light on the dark ground, also below a white symbol');
    assert(isDark(note, '#f0f0f0') && isDark(inNote, '#f0f0f0') && isDark(marked, '#f0f0f0'), 'dark on a light one: a note, a text in it, a text with its own background');
    assert(!paint(free, '#f0f0f0', '<font color="#b8101c">over</font>')[1].includes('#b8101c'));
    canvas.edge = '#000000';
    assert.deepStrictEqual(paint(free, '#dddddd', '<font color="#eeeeee">x</font>'), ['#dddddd', '<font color="#eeeeee">x</font>'], 'on white nothing is changed');
    console.log('dark diagram: ok');
})().catch((e) => {
    console.error(e);
    process.exit(1);
});
