/**
 * Offshore Wind Farm Design: the drawing set for a report (js/electrisim/owfDesign/singleLine.js) and its SVG and PDF
 * (utils/vectorDrawing.js). The samples are results of the backend study: export at the grid voltage, and a farm with rings.
 * Run: node scripts/owf-single-line.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const js = (p) => fs.readFileSync(path.join(__dirname, '../src/main/webapp/js/electrisim', p), 'utf8').replace(/^import [^;]*;\r?\n/gm, '').replace(/^export /gm, '');
const sample = (p) => JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', p), 'utf8'));
const d = new Function(`${js('utils/vectorDrawing.js')}\n${js('owfDesign/singleLine.js')}
return { Sheet, sheetToSvg, sheetsToPdf, textBoxes, textWidth, singleLineSheets, ratedVoltage, ratedCurrent, choosePaper, feedersOf, feederTree, drawingData };`)();
let failed = 0;
function ok(name, value, detail = '') {
    if (!value) {
        failed++;
        console.error('FAIL ' + name + (detail === '' ? '' : ': ' + detail));
    }
}

(async () => {
    ok('widths of Helvetica', Math.abs(d.textWidth('String 3: 6 x 15 MW', 10) - 87.81) < 1e-6 && Math.abs(d.textWidth('Abc&@ wWm (12.5)', 10, true) - 93.65) < 1e-6);
    ok('letters with accents are as wide as without', d.textWidth('Zażółć', 10) > 0 && d.textWidth('ą', 10) === d.textWidth('a', 10));
    ok('rated voltages (IEC 62271-1)', [[33, 36], [66, 72.5], [110, 123], [132, 145], [220, 245], [275, 300], [345, 362], [400, 420]].every(([kv, um]) => d.ratedVoltage(kv) === um));
    ok('rated currents', d.ratedCurrent(300, 220) === 1250 && d.ratedCurrent(3061, 66) === 3150 && d.ratedCurrent(700, 33) === 800);

    const cases = [['grid voltage', sample('owf-design-result.json'), {}], ['rings', sample('owf-design-ring.json'), {}], ['one busbar', sample('owf-design-ring.json'), { reliability: { sl_busbar: 'single' } }],
        ...Object.entries(sample('owf-design-hvdc.json')).map(([k, x]) => [`HVDC ${k}`, x.result, x.request]),
        ...Object.entries(sample('owf-design-busbars.json')).map(([k, x]) => [k, x.result, x.request])];
    for (const [label, result, request] of cases) {
        for (const options of [{}, { detailed: false, coloured: false }, { paper: 'A1' }]) {
            const name = `${label} ${JSON.stringify(options)}`;
            const sheets = d.singleLineSheets(result, request, { ...options, meta: { project: 'Farma wiatrowa Bałtyk', number: 'E-001' } });
            ok(`${name}: sheets`, sheets.length >= 3 && sheets.every((s, i) => s.index === i + 1 && s.total === sheets.length), sheets.length);
            sheets.forEach((s) => {
                const boxes = d.textBoxes(s);
                const off = boxes.filter(({ box: [x, y, w, h] }) => x < 19.5 || y < 9.5 || x + w > s.width - 9.5 || y + h > s.height - 9.5);
                ok(`${name}: ${s.title}: text inside the frame`, !off.length, off.slice(0, 3).map((b) => b.text).join(' | '));
                const clash = [];
                boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => {
                    const [p, q] = [a.box, b.box];
                    if (p[0] + 0.15 < q[0] + q[2] && q[0] + 0.15 < p[0] + p[2] && p[1] + 0.15 < q[1] + q[3] && q[1] + 0.15 < p[1] + p[3]) clash.push(`${a.text}/${b.text}`);
                }));
                ok(`${name}: ${s.title}: no text on text`, !clash.length, clash.slice(0, 3).join(' | '));
                ok(`${name}: ${s.title}: text is complete`, !boxes.some((b) => /undefined|NaN|null|\[object/.test(b.text)), boxes.map((b) => b.text).find((t) => /undefined|NaN|null|\[object/.test(t)));
                if (options.coloured === false) ok(`${name}: ${s.title}: black and white`, s.items.every((i) => !/#(a81c1c|0d4a9b|1a6b2f|5b4a8a|8a5a00)/.test(JSON.stringify([i.stroke, i.fill, i.color]))));
            });
            const count = (kv) => sheets.breakers.filter((b) => b.kv === kv).length;
            const { design: x, layout } = result;
            const cables = layout.sections.filter((s) => !s.normally_open && layout.stations.some((t) => t.id === s.to)).length;
            ok(`${name}: one breaker per array cable and transformer`, count(x.array_kv) === cables + x.n_circuits * x.transformers_per_circuit * (x.aux ? 2 : 1), count(x.array_kv));
            const listed = result.quantities.filter((q) => /^Bay/.test(q[1])).reduce((a, q) => a + q[2], 0);
            ok(`${name}: as many bays as in the quantities`, sheets.breakers.length - count(x.array_kv) === listed, `${sheets.breakers.length - count(x.array_kv)} and ${listed}`);
            const names = sheets.slice(1, -1).flatMap((s) => s.items.filter((i) => i.kind === 'text').map((i) => i.text));
            ok(`${name}: every turbine once`, layout.strings.flatMap((s) => s.turbines).every((t) => names.filter((q) => q === t).length === 1));
        }
    }

    const ring = sample('owf-design-ring.json');
    const ends = ring.layout.strings.map((s) => d.feedersOf(ring.layout, s.string, s.substation));
    ok('a ring has two ends with all its turbines', ends.every((e, i) => e.length === 2 && e[0].n + e[1].n === ring.layout.strings[i].n));
    // a string that splits: the branch gets its own row
    const branched = { sections: [['a', 'st', 45], ['b', 'a', 30], ['c', 'b', 15], ['e', 'a', 10]].map(([from, to, load_mw]) => ({ from, to, load_mw, string: 1, cable: 0, length_km: 1, normally_open: false })) };
    const tree = d.feederTree(d.feedersOf(branched, 1, 'st')[0]);
    ok('branches', tree.rows === 2 && tree.columns === 3 && tree.nodes.find((n) => n.id === 'e').row === 1 && tree.nodes.find((n) => n.id === 'c').column === 2);

    const without = sample('owf-design-ring.json');
    delete without.checks.short_circuit;
    const plain = d.singleLineSheets(without, {});
    ok('no breaking current without a short-circuit study', plain[0].items.every((i) => i.kind !== 'text' || !/\d kA/.test(i.text)) && plain.breakers.every((b) => b.ik === null));

    const sheets = d.singleLineSheets(ring, {}, { meta: { project: 'Bałtyk <&> "1"', client: 'Žluťoučký ≥ 漢' } });
    const svg = d.sheetToSvg(sheets[0]);
    ok('SVG: text is escaped', svg.includes('Bałtyk &lt;&amp;&gt; &quot;1&quot;') && !/<&>/.test(svg) && svg.startsWith('<svg xmlns='));
    const pdf = Buffer.from(await d.sheetsToPdf(sheets, { title: 'Bałtyk', author: 'Ł' }));
    const text = pdf.toString('latin1');
    const table = Number(text.match(/startxref\n(\d+)/)[1]);
    const offsets = [...text.slice(table).matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]));
    ok('PDF: a page for every sheet', text.startsWith('%PDF-1.5') && text.includes(`/Count ${sheets.length} `) && (text.match(/\/Type \/Page /g) || []).length === sheets.length);
    ok('PDF: the table points at the objects', offsets.length > 8 && offsets.every((o, i) => text.slice(o, o + 12).startsWith(`${i + 1} 0 obj`)));
    ok('PDF: Polish letters by their names', /\/lslash/.test(text) && /<FEFF0042006100420?/.test(text.replace('0142', '0042')));
    const start = pdf.indexOf('stream\n', pdf.indexOf('/FlateDecode')) + 7;
    const page = zlib.inflateSync(pdf.subarray(start, pdf.indexOf('\nendstream', start))).toString('latin1');
    ok('PDF: page has lines and text', /BT \/F2 /.test(page) && / l S/.test(page) && !/NaN|undefined/.test(page));
    console.log(failed ? `${failed} check(s) failed` : 'Single line diagram: all checks passed');
    process.exit(failed ? 1 : 0);
})();
