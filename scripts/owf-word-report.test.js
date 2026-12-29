/**
 * Word report of the Offshore Wind Farm Design: the document writer (utils/docxWriter.js), the comments made from the results and
 * the chapters (owfDesign/wordReport.js). The sample result is a design with two offshore substations and an interlink.
 * Run: node scripts/owf-word-report.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');

const js = (p) => fs.readFileSync(path.join(__dirname, '../src/main/webapp/js/electrisim', p), 'utf8');
let failed = 0;
function ok(name, value, detail = '') {
    if (!value) {
        failed++;
        console.error('FAIL ' + name + (detail === '' ? '' : ': ' + detail));
    }
}
const strip = (src) => src.replace(/^import [^;]*;\r?\n/gm, '').replace(/^export /gm, '');
const names = (src) => [...src.matchAll(/^export (?:async )?(?:const|function|class) (\w+)/gm)].map((m) => m[1]);
const load = (file, scope = {}) => {
    const src = js(file);
    return new Function(...Object.keys(scope), `${strip(src)}\nreturn { ${names(src).join(', ')} };`)(...Object.values(scope));
};
const xlsx = load('utils/xlsxWriter.js');
const docx = load('utils/docxWriter.js', xlsx);
const profile = load('owfDesign/loadProfile.js', { timeChart: (x) => x });
const further = load('owfDesign/furtherStudies.js');
const report = load('owfDesign/designReport.js', { XlsxWorkbook: xlsx.XlsxWorkbook, ...profile, ...further });
const { countFacts } = load('owfDesign/ExportCableCount.js', { fmt: (v, d) => Number(v).toFixed(d), el: () => null });
const word = load('owfDesign/wordReport.js', { ...docx, ...report, ...profile, ...further, countFacts });
const { result, request } = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/owf-design-two.json'), 'utf8'));

/** Checks that every tag is closed in order; returns the first problem. */
function xmlProblem(text) {
    const open = [];
    for (const m of text.matchAll(/<(\/?)([\w:]+)((?:\s+[\w:]+="[^"<]*")*)\s*(\/?)>|<\?[^>]*\?>|<|&(?!(?:amp|lt|gt|quot|#\d+);)/g)) {
        if (m[0].startsWith('<?')) continue;
        if (!m[2]) return `stray ${m[0]} at ${text.slice(m.index, m.index + 60)}`;
        if (m[1]) { if (open.pop() !== m[2]) return `</${m[2]}> at ${m.index}`; } else if (!m[4]) open.push(m[2]);
    }
    return open.length ? `not closed: ${open.join()}` : '';
}
const textOf = (xml) => xml.replace(/<w:p[ >]/g, '\n$&').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');

(async () => {
    const png = { data: new Uint8Array([137, 80, 78, 71]), width: 1000, height: 500 };
    const pictures = { drawings: [{ title: 'Overall single line diagram', picture: { ...png, height: 707 } }], ...Object.fromEntries(['options', 'loading', 'levels', 'pq', 'uq', 'stability', 'harmonics', 'losses', 'capex', 'interlinks'].map((k) => [k, png])),
        profile: { title: 'Export circuit 1', picture: png }, temperature: { title: 'Landfall', picture: png } };
    const comments = { assumptions: 'First line <with> & signs\nSecond line', recommendations: 'Do this\nDo that' };
    const doc = word.buildWordReport({ result, request, inputs: [['Site', 'Wind turbines', 70, ''], ['Site', 'Outline of PZP_60', 'EMODnet, CC BY 4.0', '']], meta: { project: 'Bałtyk & Co', number: 'R-1', revision: 'A' }, comments, pictures, date: new Date(Date.UTC(2026, 0, 2)) });
    const files = Object.fromEntries(doc.files().map((f) => [f.name, f.data]));
    Object.entries(files).filter(([n]) => /xml|rels/.test(n)).forEach(([n, data]) => ok(`${n} is well-formed`, !xmlProblem(data), xmlProblem(data)));
    const xml = files['word/document.xml'];
    const text = textOf(xml);
    ok('no missing values in the text', !/undefined|NaN|\[object|null/.test(text), text.match(/.{40}(?:undefined|NaN|\[object|null).{20}/)?.[0]);
    ok('chapters', doc.headings.filter((h) => h.level === 1).map((h) => h.text).join('|') ===
        'Summary|Basis and assumptions|Proposed design|Comparison of options|Results of the studies|Losses, energy and cost|Conclusions and recommendations|Appendix A: Input data|Appendix B: Loading of every cable|Appendix C: Array cable strings and quantities|Appendix D: Harmonic voltages',
    doc.headings.filter((h) => h.level === 1).map((h) => h.text).join('|'));
    ok('contents point to the headings', doc.headings.every((h) => xml.includes(`w:name="${h.id}"`)) && [...xml.matchAll(/w:anchor="([^"]+)"/g)].every((m) => doc.headings.some((h) => h.id === m[1])));
    ok('every picture is in the file', [...xml.matchAll(/r:embed="rIdImage(\d+)"/g)].length === doc.images.length && doc.images.length === 13 && doc.images.every((_, i) => files[`word/media/image${i + 1}.png`]), doc.images.length);
    ok('pictures stay inside the page', [...xml.matchAll(/<wp:extent cx="(\d+)" cy="(\d+)"/g)].every((m) => m[1] / 36000 <= 375.1 && m[2] / 36000 <= 252));
    ok('tables: as many cells as columns', [...xml.matchAll(/<w:tbl>.*?<\/w:tbl>/gs)].every(([t]) => {
        const n = (t.match(/<w:gridCol /g) || []).length;
        return [...t.matchAll(/<w:tr>.*?<\/w:tr>/gs)].every(([r]) => (r.match(/<w:tc>/g) || []).length === n);
    }));
    ok('comments of the user', text.includes('Comment: First line <with> & signs') && text.includes('Second line') && text.includes('Do that'));
    ok('source of the outline', text.includes('PZP_60: EMODnet, CC BY 4.0'));
    ok('pages in three shapes', (xml.match(/<w:sectPr>/g) || []).length === 4 && xml.includes('w:orient="landscape"'));
    ok('both interlinks', /66 kV/.test(result.interlink.text) && text.includes(result.interlink.text.slice(0, 80)));
    ok('earthing transformer is explained', text.includes('Earthing and auxiliary supply offshore') && text.includes('ZNyn'));
    const bytes = await doc.bytes();
    ok('zip', bytes[0] === 0x50 && bytes[1] === 0x4b && bytes.length > 15000, bytes.length);

    const say = word.commentary(result);
    ok('comments on every subject', ['design', 'options', 'cables', 'reactive', 'recommendations'].every((k) => say[k].length && say[k].every((x) => /[.!]$/.test(x) && !/undefined|NaN|–/.test(x))), JSON.stringify(say).slice(0, 400));
    const over = JSON.parse(JSON.stringify(result));
    over.cable_loading.rows[0].worst_pct = 130;
    ok('an overloaded cable is named', word.commentary(over).cables[0].startsWith('1 cable exceeds'), word.commentary(over).cables[0]);
    const bare = JSON.parse(JSON.stringify(result));
    ['interlink', 'cable_loading'].forEach((k) => delete bare[k]);
    ['pq', 'uq', 'short_circuit', 'stability', 'harmonics'].forEach((k) => delete bare.checks[k]);
    delete bare.design.aux;
    delete bare.design.busbars;
    ok('a result of an earlier version or with few studies', !/undefined|NaN/.test(textOf(word.buildWordReport({ result: bare, request: {} }).files().find((f) => f.name === 'word/document.xml').data)));

    {
        const plant = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/owf-design-control.json'), 'utf8'));
        const words = textOf(word.buildWordReport({ result: plant, request: {} }).files().find((f) => f.name === 'word/document.xml').data);
        ok('plant control and highest currents', words.includes('Plant control') && words.includes('Park Controller 1') && words.includes('Highest current of the export cables') && !/undefined|NaN|\[object/.test(words), words.match(/.{40}(?:undefined|NaN|\[object).{20}/)?.[0]);
    }
    for (const [name, x] of Object.entries(JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/owf-design-hvdc.json'), 'utf8')))) {
        const files = word.buildWordReport({ result: x.result, request: x.request }).files();
        const part = files.find((f) => f.name === 'word/document.xml').data;
        const words = textOf(part);
        ok(`HVDC ${name}: the report is complete`, !xmlProblem(part) && !/undefined|NaN|\[object|null/.test(words), words.match(/.{40}(?:undefined|NaN|\[object|null).{20}/)?.[0]);
        ok(`HVDC ${name}: the report explains the link`, words.includes(x.result.design.hvdc.link) && /converter platform/i.test(words) && !/STATCOMs? of|cable charging|no STATCOM is needed/.test(words), words.match(/.{60}(?:STATCOMs? of|cable charging|no STATCOM is needed).{20}/)?.[0]);
    }

    console.log(failed ? `${failed} check(s) failed` : 'Word report: all checks passed');
    process.exit(failed ? 1 : 0);
})();
