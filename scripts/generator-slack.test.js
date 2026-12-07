/**
 * The Generator "Slack Generator" tick reaches the Load Flow.
 *
 * The pandapower Load Flow request never sent the Generator's `slack` field, so the
 * backend's island fallback always made the largest generator the reference machine and
 * the user's choice was ignored. The shared network builder used by the other studies
 * already sent it; Load Flow now does the same, always (also beside an External Grid,
 * where the ticked machine becomes a second reference bus, as in pandapower).
 *
 * The template check keeps that last case visible: a template with a ticked Generator
 * next to an in-service External Grid would change its Load Flow results.
 * Run: node scripts/generator-slack.test.js
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const webapp = path.join(__dirname, '../src/main/webapp');
const js = (p) => fs.readFileSync(path.join(webapp, 'js/electrisim', p), 'utf8');
let failed = 0;
function assert(cond, msg) {
    if (!cond) {
        failed++;
        console.error('FAIL:', msg);
    }
}

// 1. Load Flow request: the Generator case of loadFlow.js (stored minified).
const lf = js('loadFlow.js');
const lfStart = lf.indexOf('typ:"Generator"');
const lfGen = lf.slice(lfStart, lf.indexOf('V.generator.push', lfStart));
assert(lfStart > 0 && lfGen.length > 0 && lfGen.length < 2000, 'Generator payload found in loadFlow.js');
assert(lfGen.includes('slack:{name:"slack",optional:!0}'), 'loadFlow.js sends Generator slack (optional)');

// 2. Shared builder sends it the same way, so every study sees the same reference machine.
const ndp = js('utils/networkDataPreparation.js');
const ndpGen = ndp.slice(ndp.indexOf('case COMPONENT_TYPES.GENERATOR:'), ndp.indexOf('componentArrays.generator.push'));
assert(ndpGen.includes("slack: { name: 'slack', optional: true }"), 'networkDataPreparation.js sends Generator slack');

// 3. The dialog default is unticked, so untouched generators do not become references.
assert(/defaultGeneratorData=\{[^}]*slack:!1/.test(js('generatorDialog.js')), 'Generator dialog default slack is false');

// 4. Templates: a ticked Generator only where no in-service External Grid sets the reference.
function decodeDiagrams(text) {
    const out = [];
    const re = /<diagram[^>]*>([\s\S]*?)<\/diagram>/g;
    let m;
    while ((m = re.exec(text))) {
        const body = m[1].trim();
        if (body.startsWith('<')) {
            out.push(body);
        } else {
            out.push(decodeURIComponent(zlib.inflateRawSync(Buffer.from(body, 'base64')).toString('latin1')));
        }
    }
    return out.length ? out.join('\n') : text;
}
function walk(dir) {
    return fs.readdirSync(dir, { withFileTypes: true })
        .flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
}
const attr = (tag, name) => (tag.match(new RegExp(`\\b${name}="([^"]*)"`)) || [])[1];
const shapeOf = (tag) => ((attr(tag, 'style') || '').match(/shapeELXXX=([^;]*)/) || [])[1] || '';

const templatesDir = path.join(webapp, 'templates');
const slackTemplates = [];
let generatorsSeen = 0;
for (const file of walk(templatesDir).filter((f) => /\.(drawio|xml)$/.test(f))) {
    const xml = decodeDiagrams(fs.readFileSync(file, 'utf8'));
    const objects = xml.match(/<object\b[^>]*>(?:\s*<mxCell\b[^>]*>)?/g) || [];
    let slackGens = 0;
    let liveGrids = 0;
    for (const o of objects) {
        const shape = shapeOf(o);
        const live = attr(o, 'in_service') !== 'false';
        if (shape === 'Generator') {
            generatorsSeen++;
            if (attr(o, 'slack') === 'true' && live) slackGens++;
        } else if (/^External ?Grid$/i.test(shape) && live) {
            liveGrids++;
        }
    }
    if (slackGens) {
        const rel = path.relative(templatesDir, file).replace(/\\/g, '/');
        slackTemplates.push(rel);
        assert(liveGrids === 0, `${rel}: ${slackGens} slack Generator(s) beside ${liveGrids} External Grid(s) — two reference buses in Load Flow`);
        assert(slackGens === 1, `${rel}: ${slackGens} slack Generators on one island`);
    }
}
assert(generatorsSeen > 100, `template scan found Generators (${generatorsSeen})`);
assert(slackTemplates.includes('renewables/islanded_microgrid.drawio'),
    'islanded microgrid template keeps its ticked reference diesel');

if (failed) {
    console.error(`generator-slack: ${failed} failure(s)`);
    process.exit(1);
}
console.log(`generator-slack: OK (slack templates: ${slackTemplates.join(', ')})`);
