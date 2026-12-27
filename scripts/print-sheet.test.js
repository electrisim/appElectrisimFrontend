/**
 * The drawing sheet of the print window (js/electrisim/print/sheet.js): the diagram fits, nothing lies on top of something
 * else, the grid references of ISO 5457, the texts of the title block, and sheets that are put together.
 * Run: node scripts/print-sheet.test.js
 */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');

const FILE = path.join(__dirname, '../src/main/webapp/js/electrisim/print/sheet.js');

async function load() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'el-sheet-'));
    try {
        fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}');
        fs.copyFileSync(FILE, path.join(dir, 'sheet.js'));
        return await import(pathToFileURL(path.join(dir, 'sheet.js')).href);
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
}

const near = (a, b, by = 1e-6) => Math.abs(a - b) <= by;
const inside = (a, b, by = 0.01) => a.x >= b.x - by && a.y >= b.y - by && a.x + a.w <= b.x + b.w + by && a.y + a.h <= b.y + b.h + by;
const apart = (a, b) => a.x + a.w <= b.x + 1e-6 || b.x + b.w <= a.x + 1e-6 || a.y + a.h <= b.y + 1e-6 || b.y + b.h <= a.y + 1e-6;

(async () => {
    const { PAPERS, fieldsAlong, layoutOf, lineWidth, paperFor, sheetSvg, textWidth, tilesOf } = await load();
    const levels = { title: 'Voltage levels', rows: ['110 kV', '20 kV', '0.4 kV', 'without voltage'].map((label) => ({ label, colour: '#316ed1' })) };
    const results = { title: 'Load flow', rows: ['0.95 to 1.05 p.u., loading up to 80 %', '0.90 to 1.10 p.u., loading up to 100 %', 'beyond: over the limit', 'without voltage'].map((label) => ({ label, colour: '#1f9059' })) };
    const long = { title: 'Many', rows: Array.from({ length: 9 }, (_, i) => ({ label: `a long explanation of the colour with the number ${i}`, colour: '#1f9059' })) };
    const block = { title: 'Network', subtitle: 'Single-line diagram', company: '', number: '', drawn: '', approved: '', project: '', date: '2026-01-31', sheet: '1 / 1' };

    // ----- on every sheet everything has its place
    for (const paper of Object.keys(PAPERS)) {
        for (const orientation of ['portrait', 'landscape', 'auto']) {
            for (const frame of [true, false]) {
                for (const legend of [null, levels, results, long]) {
                    for (const content of [{ width: 900, height: 500 }, { width: 400, height: 3000 }, { width: 6000, height: 800 }, { width: 60, height: 40 }]) {
                        const name = [paper, orientation, frame ? 'frame' : 'plain', legend ? legend.title : 'no legend', content.width].join(', ');
                        const l = layoutOf({ paper, orientation, frame, legend, content });
                        const page = { x: 0, y: 0, w: l.w, h: l.h };
                        assert.deepStrictEqual([l.w, l.h].sort((a, b) => a - b), PAPERS[paper], name);
                        if (orientation !== 'auto') assert.strictEqual(l.w > l.h, orientation === 'landscape', name);
                        const [{ at, view }] = tilesOf(l, content);
                        assert(inside(at, l.area) && inside(l.area, l.inner) && inside(l.inner, page), `${name}: inside the frame`);
                        assert(near(at.w / view.w, l.scale) && near(at.h / view.h, l.scale), `${name}: not distorted`);
                        assert(near(at.w, l.area.w, 0.01) || near(at.h, l.area.h, 0.01) || near(l.scale, 0.36), `${name}: as large as it can be`);
                        const key = { x: l.legend.x, y: l.legend.y, w: Math.max(0, ...l.legend.items.map((i) => i.x + (i.colour ? 8.5 : 0) + textWidth(i.text, 2.5))), h: l.legend.height };
                        if (legend) {
                            assert.strictEqual(l.legend.items.length, legend.rows.length + 1, name);
                            assert(inside(key, l.inner) && apart(key, l.area), `${name}: the legend stands beside the diagram`);
                        }
                        if (frame) assert(inside(l.block, l.inner) && apart(l.block, l.area) && apart(l.block, key), `${name}: the title block covers nothing`);
                    }
                }
            }
        }
    }
    // Lying for a wide diagram, upright for a tall one; a small one is not blown up.
    const of = (width, height, more) => layoutOf({ paper: 'A4', frame: true, legend: levels, content: { width, height }, ...more });
    assert.deepStrictEqual([of(1600, 500).landscape, of(500, 1600).landscape, of(100, 60).landscape, of(100, 60).scale], [true, false, true, 0.36]);

    // ----- more than one sheet: together they show all of it, each part once, in the same scale
    {
        const content = { width: 3000, height: 1400 };
        const l = of(content.width, content.height, { across: 3, down: 2 });
        assert(l.scale > 2 * of(content.width, content.height).scale, 'much larger than on one sheet');
        const tiles = tilesOf(l, content);
        assert.strictEqual(tiles.length, 6);
        tiles.forEach(({ view, at }, i) => {
            assert.deepStrictEqual(at, l.area);
            assert(near(at.w / view.w, l.scale) && near(at.h / view.h, l.scale));
            if (i % 3) assert(near(view.x, tiles[i - 1].view.x + view.w), 'they join from left to right');
            if (i >= 3) assert(near(view.y, tiles[i - 3].view.y + view.h), 'and from top to bottom');
        });
        const last = tiles[5].view;
        assert(tiles[0].view.x <= 0 && tiles[0].view.y <= 0 && last.x + last.w >= content.width && last.y + last.h >= content.height, 'nothing is cut off');
    }

    // ----- the paper on which texts can be read
    const wanted = { paper: 'A4', orientation: 'auto', frame: true, legend: null, content: { width: 4000, height: 2500 } };
    const papers = [6.5, 3, 1].map((px) => paperFor(wanted, px, 1));
    assert.deepStrictEqual(papers.map((p, i) => layoutOf({ ...wanted, paper: p }).scale * [6.5, 3, 1][i] >= 1 || p === 'A0'), [true, true, true]);
    assert.strictEqual(paperFor({ ...wanted, content: { width: 700, height: 400 } }, 6.5, 1), 'A4');
    assert.strictEqual(paperFor({ ...wanted, paper: 'Letter' }, 6.5, 1), 'Tabloid', 'of the same family');
    assert.strictEqual(papers[2], 'A0', 'the largest one, when none is enough');

    // ----- lines on paper
    assert.deepStrictEqual([1, 3].map((px) => lineWidth(px, 0.3)), [1, 3], 'as they are drawn where that is wide enough');
    assert(near(lineWidth(1, 0.05) * 0.05, 0.15) && near(lineWidth(3, 0.05) * 0.05, 0.3), 'not thinner than 0.15 mm, busbars 0.3 mm');

    // ----- frame and title block
    assert.deepStrictEqual([297, 420, 594, 841, 1189].map((side) => fieldsAlong(side).length + 1), [6, 8, 12, 16, 24], 'the numbers of fields of ISO 5457');
    assert(fieldsAlong(420).every((x, i, all) => !i || near(x - all[i - 1], 50)) && near(fieldsAlong(420)[3], 210), '50 mm each, from the middle');
    const svgOf = (more, texts = {}) => {
        const l = layoutOf({ paper: 'A3', orientation: 'landscape', frame: true, legend: levels, content: { width: 900, height: 500 }, ...more });
        return sheetSvg(l, tilesOf(l, { width: 900, height: 500 })[0], { ...block, ...texts });
    };
    const texts = (svg) => [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);
    const a3 = texts(svgOf());
    assert.deepStrictEqual(['1', '8', 'A', 'F'].map((t) => a3.filter((x) => x === t).length), [2, 2, 2, 2], 'the fields on both sides');
    assert(!a3.includes('9') && !a3.includes('G'));
    assert(!texts(svgOf({ paper: 'A4' })).includes('A'), 'none on A4');
    for (const t of ['Electrisim', 'Network', 'Single-line diagram', 'A3', '2026-01-31', '1 / 1', 'Voltage levels', '0.4 kV']) assert(a3.includes(t), t);
    const plain = texts(svgOf({ frame: false }));
    assert.deepStrictEqual([plain.includes('Network'), plain.includes('Voltage levels')], [false, true]);
    const own = svgOf({}, { company: 'Smith & Sons <Ltd>', title: 'A very long title of a network that has to become smaller to fit into its field of the title block' });
    assert(own.includes('Smith &amp; Sons &lt;Ltd&gt;') && !texts(own).includes('Electrisim') && !own.includes('<Ltd>'), 'texts are texts');
    const [, size] = /font-size="([\d.]+)"[^>]*>A very long title/.exec(own);
    assert(Number(size) < 4.4 && textWidth('A very long title of a network that has to become smaller to fit into its field of the title block', Number(size)) <= 92, 'a long title gets smaller');
    assert(/<svg class="drawing"[^>]*><\/svg><\/svg>$/.test(own), 'the diagram goes in at the end');
    console.log('print sheet: ok');
})().catch((e) => {
    console.error(e);
    process.exit(1);
});
