/**
 * Diagram symbols (images/electrical/sym-*.svg), drawn after IEC 60617 for single-line diagrams.
 *
 * Wires end at fixed places of a symbol, given as parts of its cell. Saved diagrams, templates, the importer and
 * the studies rely on them, so whoever changes the artwork has to keep a line, circle or frame there. Checked:
 * - each terminal lies on the artwork, at the size of the catalogue and at the size of the palette;
 * - the results know the empty margins of the symbols that have some;
 * - one ink, letters in a group that the painter can turn back;
 * - the transformer files equal the symbol the painter draws with labels and vector group;
 * - the switch symbols for each type and position, and every referenced file, exist.
 * Run: node scripts/electrical-symbols.test.js
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');

const webapp = path.join(__dirname, '../src/main/webapp');
const images = path.join(webapp, 'images/electrical');
const js = (p) => fs.readFileSync(path.join(webapp, 'js/electrisim', p), 'utf8');
let failed = 0;
function assert(cond, msg) {
    if (cond) return console.log('ok', msg);
    failed++;
    return console.error('FAIL:', msg);
}

const SIDES = [[0, 0.5], [1, 0.5]];
const TOP = [[0.5, 0]];
const SWITCH = [[0, 22 / 40], [1, 22 / 40]];
const TERMINALS = {
    'sym-ext-grid': [[0.5, 1]],
    'sym-generator': TOP, 'sym-generator-down': [[0.5, 1]],
    'sym-static-gen': TOP, 'sym-static-gen-down': [[0.5, 1]],
    'sym-asym-static-gen': TOP, 'sym-wind-turbine': TOP,
    'sym-load': [[0.5, 2 / 64]], 'sym-asym-load': [[0.5, 2 / 64]], 'sym-load-dc': [[0.5, 2 / 64]],
    'sym-motor': [[0.5, 12 / 64], [0.5, 1]],
    'sym-pv': [[0.5, 88 / 112]],
    'sym-storage': [[0, 0.5]], 'sym-storage-v': TOP, 'sym-pcs': [[0.5, 0], [0.5, 1]],
    'sym-transformer': [[4 / 90, 30 / 58], [86 / 90, 30 / 58]],
    'sym-transformer-ct': [[4 / 90, 30 / 58], [86 / 90, 30 / 58]],
    'sym-transformer-v': [[0.5, 4 / 90], [0.5, 86 / 90]],
    'sym-3w-transformer': [[3 / 90, 37 / 95], [87 / 90, 37 / 95], [0.5, 87 / 95]],
    'sym-3w-transformer-v': [[0.5, 0], [0.375, 1], [0.625, 1]],
    'sym-switch': SWITCH, 'sym-switch-closed': SWITCH, 'sym-switch-ds': SWITCH, 'sym-switch-ds-closed': SWITCH,
    'sym-switch-lbs': SWITCH, 'sym-switch-lbs-closed': SWITCH, 'sym-switch-ls': SWITCH, 'sym-switch-ls-closed': SWITCH,
    'sym-capacitor': TOP, 'sym-shunt': TOP, 'sym-ward': TOP, 'sym-ext-ward': TOP, 'sym-svc': TOP, 'sym-ssc': TOP,
    'sym-impedance': SIDES, 'sym-tcsc': [[0, 28 / 48], [1, 28 / 48]], 'sym-dc-line': [[2 / 70, 0.5], [68 / 70, 0.5]],
    'sym-source-dc': [[0.5, 0.05], [0.5, 0.95]], 'sym-vsc': SIDES, 'sym-b2b-vsc': SIDES,
};

const attribute = (tag, name) => (new RegExp(`\\s${name}="([^"]*)"`).exec(tag) || [])[1];
const number = (tag, name) => Number(attribute(tag, name) || 0);

/** Straight pieces of a path; curves only move the pen. */
function pieces(d) {
    const out = [];
    const tokens = d.match(/[A-Za-z]|-?(?:\d+\.?\d*|\.\d+)/g) || [];
    let [i, x, y, x0, y0, cmd] = [0, 0, 0, 0, 0, ''];
    const next = () => Number(tokens[i++]);
    while (i < tokens.length) {
        if (/[A-Za-z]/.test(tokens[i])) cmd = tokens[i++];
        const [px, py, rel] = [x, y, cmd === cmd.toLowerCase()];
        const C = cmd.toUpperCase();
        if (C === 'Z') { [x, y] = [x0, y0]; out.push([px, py, x, y]); continue; }
        if (C === 'H') x = next() + (rel ? x : 0);
        else if (C === 'V') y = next() + (rel ? y : 0);
        else {
            i += { M: 0, L: 0, T: 0, S: 2, Q: 2, C: 4, A: 5 }[C];
            [x, y] = [next() + (rel ? px : 0), next() + (rel ? py : 0)];
        }
        if (C === 'M') { [x0, y0] = [x, y]; cmd = rel ? 'l' : 'L'; } else if ('LHV'.includes(C)) out.push([px, py, x, y]);
    }
    return out;
}

function readSymbol(svg) {
    const box = attribute(svg, 'viewBox').split(/\s+/).map(Number);
    const lines = [];
    const circles = [];
    for (const [tag] of svg.matchAll(/<(?:path|circle|rect)\b[^>]*>/g)) {
        if (/^<path/.test(tag)) lines.push(...pieces(attribute(tag, 'd')));
        else if (/^<circle/.test(tag)) circles.push([number(tag, 'cx'), number(tag, 'cy'), number(tag, 'r')]);
        else {
            const [x, y, w, h] = ['x', 'y', 'width', 'height'].map((n) => number(tag, n));
            lines.push([x, y, x + w, y], [x + w, y, x + w, y + h], [x + w, y + h, x, y + h], [x, y + h, x, y]);
        }
    }
    return { box, lines, circles };
}

/** Distance in px from a terminal to the artwork when the symbol fills a cell of w x h, keeping its proportions. */
function distance({ box, lines, circles }, [fx, fy], w, h) {
    const scale = Math.min(w / box[2], h / box[3]);
    const px = box[0] + box[2] / 2 + ((fx - 0.5) * w) / scale;
    const py = box[1] + box[3] / 2 + ((fy - 0.5) * h) / scale;
    const toLine = ([x1, y1, x2, y2]) => {
        const [dx, dy] = [x2 - x1, y2 - y1];
        const f = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy || 1)));
        return Math.hypot(px - x1 - f * dx, py - y1 - f * dy);
    };
    const toCircle = ([cx, cy, r]) => Math.abs(Math.hypot(px - cx, py - cy) - r);
    return Math.min(...lines.map(toLine), ...circles.map(toCircle)) * scale;
}

(async () => {
    const files = fs.readdirSync(images).filter((f) => /^sym-.*\.svg$/.test(f));
    const symbols = Object.fromEntries(files.map((f) => [f.slice(0, -4), fs.readFileSync(path.join(images, f), 'utf8')]));
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'el-symbols-'));
    /** Copies a module and the modules of the same folder that it imports. */
    const load = (name) => {
        const copy = path.join(dir, path.basename(name, '.js') + '.mjs');
        if (!fs.existsSync(copy)) {
            const text = js(name);
            const imports = /from\s*'\.\/(\w+)\.js(?:\?v=\w+)?'/g;
            fs.writeFileSync(copy, text.replace(imports, "from './$1.mjs'"));
            [...text.matchAll(imports)].forEach((m) => load(path.posix.join(path.posix.dirname(name), `${m[1]}.js`)));
        }
        return pathToFileURL(copy).href;
    };
    const hrefs = ['utils/transformerVectorGroupSymbol.js', 'utils/symbolImage.js', 'utils/transformerTerminalLabels.js', 'electricalSymbols.js'].map(load);
    const [, { switchImage, shapeTurn, isSymbolFile, adaptedImage }, { renderTransformerSymbolSvg }, { ELECTRICAL_SYMBOLS }] = await Promise.all(hrefs.map((h) => import(h)));
    fs.rmSync(dir, { recursive: true });

    // 1. Artwork.
    const inks = new Set(Object.values(symbols).flatMap((s) => [...s.matchAll(/(?:stroke|fill)="([^"]+)"/g)].map((m) => m[1])));
    assert([...inks].every((c) => c === '#000' || c === 'none'), `one ink on a transparent ground (${[...inks].join(', ')})`);
    const loose = Object.keys(symbols).filter((n) => /<text\b/.test(symbols[n].replace(/<g class="upright">[\s\S]*?<\/g>/g, '')));
    assert(!loose.length, `letters stand in the group "upright"${loose.length ? `: not in ${loose.join(', ')}` : ''}`);
    const sizes = Object.keys(symbols).filter((n) => {
        const [, , w, h] = attribute(symbols[n], 'viewBox').split(/\s+/).map(Number);
        return Math.abs(number(symbols[n], 'width') / number(symbols[n], 'height') - w / h) > 0.02;
    });
    assert(!sizes.length, `width and height match the viewBox${sizes.length ? `: not in ${sizes.join(', ')}` : ''}`);

    // 2. Terminals, in the catalogue (importer, map, assistant) and in the palette.
    const used = Object.entries(ELECTRICAL_SYMBOLS).map(([name, { w, h }]) => ({ name, w, h, where: 'catalogue' }));
    const app = fs.readFileSync(path.join(webapp, 'js/app.min.js'), 'utf8');
    for (const m of app.matchAll(/\bentry\("(sym-[\w-]+)", "[^"]+", (\d+), (\d+)|powerEntry\(\(elxxxImg \+ "(sym-[\w-]+)\.svg;[^"]*"\)(?:\.replace\([^)]*\))+, (\d+), (\d+)/g)) {
        const [name, w, h] = m.slice(1).filter((v) => v !== undefined);
        used.push({ name, w: +w, h: +h, where: 'palette' });
    }
    assert(used.filter((u) => u.where === 'palette').length > 25, `palette entries found (${used.filter((u) => u.where === 'palette').length})`);
    const off = [];
    let count = 0;
    for (const { name, w, h, where } of used) {
        for (const pin of TERMINALS[name] || []) {
            count++;
            const d = distance(readSymbol(symbols[name]), pin, w, h);
            if (!(d <= 1)) off.push(`${where} ${name} ${w}x${h} at ${pin.map((v) => v.toFixed(3)).join(', ')}: ${d.toFixed(1)} px`);
        }
    }
    assert(!off.length, `${count} terminals lie on the artwork${off.length ? `, but not ${off.join('; ')}` : ''}`);
    for (const name of Object.keys(TERMINALS)) if (!symbols[name]) assert(false, `${name}.svg is missing`);

    // Results stand beside what a symbol draws, not beside its cell: the margins that resultBoxes.js knows are those of the files.
    const ink = Function(`return ${/var SYMBOL_INK = (\{[\s\S]*?\n\});/.exec(js('results/resultBoxes.js'))[1]}`)();
    const drawnParts = (name) => {
        const { box, lines, circles } = readSymbol(symbols[name]);
        const xs = [...lines.flatMap(([x1, , x2]) => [x1, x2]), ...circles.flatMap(([x, , r]) => [x - r, x + r])].map((x) => (x - box[0]) / box[2]);
        const ys = [...lines.flatMap(([, y1, , y2]) => [y1, y2]), ...circles.flatMap(([, y, r]) => [y - r, y + r])].map((y) => (y - box[1]) / box[3]);
        return [box[2] / box[3], Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    };
    const unknown = Object.keys(symbols).filter((name) => {
        const parts = drawnParts(name);
        if (ink[name]) return parts.some((v, i) => Math.abs(v - ink[name][i]) > 0.04);
        return parts[1] > 0.18 && parts[3] < 0.82;
    });
    assert(!unknown.length && Object.keys(ink).every((n) => symbols[n]), `margins of ${Object.keys(ink).length} symbols are known to the results${unknown.length ? `, but not of ${unknown.map((n) => `${n} [${drawnParts(n).map((v) => v.toFixed(2)).join(', ')}]`).join('; ')}` : ''}`);

    // 3. Transformers: file and painter show the same.
    const shape = (svg) => {
        const { box, lines, circles } = readSymbol(svg);
        const width = (tag) => [...svg.matchAll(new RegExp(`<${tag}\\b[^>]*stroke-width="([^"]+)"`, 'g'))].map((m) => m[1]).slice(0, 1);
        return JSON.stringify([box, circles, lines.map((l) => l.map((v) => +v.toFixed(2))).sort(), width('g'), width('path')]);
    };
    const pairs = { '2h': 'sym-transformer', '2v': 'sym-transformer-v', '2ct': 'sym-transformer-ct', '3h': 'sym-3w-transformer', '3v': 'sym-3w-transformer-v' };
    for (const [which, name] of Object.entries(pairs)) {
        assert(shape(renderTransformerSymbolSvg(which, [], '', [])) === shape(symbols[name]), `${name}.svg equals the painted symbol`);
    }
    const labelled = renderTransformerSymbolSvg('2v', ['HV', 'LV'], 'Dyn5', [0, 5], 0);
    assert(/>HV</.test(labelled) && />LV</.test(labelled) && !/#(?!000\b)/.test(labelled), 'labels, vector group and tap arrow in the same ink');

    // 4. Switches follow type and position.
    const cell = (attrs) => ({ value: { getAttribute: (n) => attrs[n] } });
    const wrong = [];
    for (const [type, mark] of [['CB', ''], ['DS', '-ds'], ['LBS', '-lbs'], ['LS', '-ls'], [undefined, '']]) {
        for (const [closed, end] of [['true', '-closed'], ['false', '']]) {
            const got = switchImage(cell({ type, closed }), 'images/electrical/sym-switch.svg');
            if (got !== `images/electrical/sym-switch${mark}${end}.svg` || !symbols[path.basename(got, '.svg')]) wrong.push(`${type} ${closed}: ${got}`);
        }
    }
    assert(!wrong.length, `symbol for each switch type, open and closed${wrong.length ? `: ${wrong.join('; ')}` : ''}`);
    assert(switchImage(cell({}), 'images/electrical/sym-switch-closed.svg') === 'images/electrical/sym-switch-closed.svg', 'a switch without data keeps the position of its image');
    assert(switchImage(cell({}), 'images/electrical/sym-load.svg') === null && isSymbolFile('images/electrical/sym-load.svg') && !isSymbolFile('images/x.png'), 'other images are left alone');

    // 5. Letters stay upright: undo turns back what the painter does.
    const turned = (rotation, flipH, flipV) => shapeTurn({ getShapeRotation: () => rotation, flipH, flipV });
    assert(turned(0).undo === '' && turned(90).undo === 'rotate(-90)' && turned(-90).angle === 270, 'rotation');
    assert(turned(0, true, true).angle === 180 && turned(90, true, false).undo === 'rotate(-270)scale(-1 1)', 'flips');

    globalThis.fetch = async (file) => ({ ok: true, text: async () => symbols[path.basename(file, '.svg')] });
    const adapted = async (name, change) => {
        const file = `images/electrical/${name}.svg`;
        const first = await new Promise((done) => { if (adaptedImage(file, change, () => done(true))) done(false); });
        return first && decodeURIComponent(adaptedImage(file, change) || '');
    };
    assert((await adapted('sym-motor', { undo: 'rotate(-90)' })).includes('<g class="upright" transform="rotate(-90)">'), 'letters of a turned symbol, once its file is loaded');
    const light = await adapted('sym-load', { ink: '#f0f0f0' });
    assert(light.includes('#f0f0f0') && !light.includes('#000'), 'symbols in the colour of the wires on a dark canvas');
    assert(adaptedImage('images/electrical/sym-load.svg', { undo: 'rotate(-90)' }) === null && adaptedImage('images/electrical/sym-motor.svg', {}) === null, 'a symbol without letters or without a turn is shown as it is');

    // 6. Every file that code or templates mention exists.
    const missing = new Set();
    const look = (dirName, ext) => fs.readdirSync(dirName, { withFileTypes: true }).forEach((e) => {
        const p = path.join(dirName, e.name);
        if (e.isDirectory()) return look(p, ext);
        if (!ext.test(e.name)) return undefined;
        for (const m of fs.readFileSync(p, 'utf8').matchAll(/images\/electrical\/([\w-]+)\.svg/g)) if (!fs.existsSync(path.join(images, `${m[1]}.svg`))) missing.add(`${m[1]} (${e.name})`);
        return undefined;
    });
    look(path.join(webapp, 'js/electrisim'), /\.js$/);
    look(path.join(webapp, 'templates'), /\.(drawio|xml)$/);
    assert(!missing.size, `all referenced symbols exist${missing.size ? `: missing ${[...missing].join(', ')}` : ''}`);

    console.log(failed ? `\n${failed} failed` : '\nAll symbol checks passed');
    process.exit(failed ? 1 : 0);
})();
