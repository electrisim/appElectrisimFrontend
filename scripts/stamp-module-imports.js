/**
 * Version stamps on module imports: every literal import of a local module gets "?v=<stamp>", where
 * the stamp is a hash of that module and of every module it imports, directly or further down.
 *
 * Why: the site has no build step and serves the modules with a 4 h cache. After a deploy a browser
 * could run a new module against an old copy of one it imports (from its cache, or loaded earlier in
 * the page), and a missing export then stops the whole module from loading ("does not provide an
 * export named ..."). With the stamps, a module that changes, or that imports one that changed, gets
 * a new URL, so the browser fetches it fresh; every import of one file carries the same stamp, so
 * the page still holds one instance of each module.
 *
 * What is stamped: static imports and re-exports (from '...'), side-effect imports (import '...'),
 * import('...') with a string literal, and <script type="module" src="..."> in the HTML pages, when
 * the path is relative or starts with / and names a .js or .mjs file of the site; and, in index.html
 * and js/electrisim, every quoted page-relative path 'js/electrisim/....js' (the modulepreload links,
 * the script tags and the script lists of boot/appLoader.js), so a module loaded by a script tag and
 * imported elsewhere still has one URL. The same goes for 'js/app.min.js', the app with the menus: a new
 * menu entry reaches every browser with the deploy. A file can also hold a table of all module stamps between
 * "// @module-stamps-begin" and "// @module-stamps-end" (lazy-loader.js, which builds its paths at
 * run time); it is rewritten here. Other paths built at run time (import(modulePath)) are not stamped.
 * In the HTML pages the local stylesheets ("styles/....css", "mxgraph/....css") are stamped as well, with a
 * hash of the file.
 *
 * Startup preloads: the block of index.html between "<!-- @startup-preload-begin" and
 * "@startup-preload-end -->" lists every script the editor runs at startup (the lists of
 * boot/appLoader.js) and every module those import, so the browser downloads them all at once instead
 * of finding them one round trip after another. It is rewritten here too.
 *
 * The stamps are the same on every system: line endings and path separators do not change them.
 *
 * Run:  node scripts/stamp-module-imports.js           rewrites the files whose stamps are out of date
 *       node scripts/stamp-module-imports.js --check   lists them and exits 1 (part of npm test)
 * Run it after any change to a module, and after npm run minify (deploy:prod does both).
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '../src/main/webapp');
const CHECK = process.argv.includes('--check');
const STAMP_RE = /\?v=[A-Za-z0-9._-]*/;

function walk(dir, out) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p, out);
        else if (/\.(m?js)$/.test(e.name)) out.push(p);
    }
    return out;
}

const jsFiles = walk(path.join(ROOT, 'js'), []);
const htmlFiles = fs.readdirSync(ROOT).filter((f) => f.endsWith('.html')).map((f) => path.join(ROOT, f));
const text = new Map([...jsFiles, ...htmlFiles].map((f) => [f, fs.readFileSync(f, 'utf8')]));
const INDEX = path.join(ROOT, 'index.html');
const LOADER = path.join(ROOT, 'js', 'electrisim', 'boot', 'appLoader.js');
/** Path from the site root with forward slashes, on Windows too. */
const rel = (f) => path.relative(ROOT, f).split(path.sep).join('/');
/** Git may check a file out with CRLF line endings; its stamp must not depend on that. */
const hashOf = (src) => crypto.createHash('sha256').update(src.replace(/\r\n/g, '\n'));

/** The site file a specifier names, or null (bare names, URLs, missing files). */
function resolve(fromFile, spec) {
    const bare = spec.replace(STAMP_RE, '');
    if (!/\.m?js$/.test(bare)) return null;
    let target;
    if (bare.startsWith('/')) target = path.join(ROOT, bare);
    else if (bare.startsWith('./') || bare.startsWith('../')) target = path.resolve(path.dirname(fromFile), bare);
    else if (fromFile.endsWith('.html') && !/^[a-z]+:/i.test(bare)) target = path.resolve(path.dirname(fromFile), bare);
    else return null;
    return text.has(target) && target.startsWith(ROOT) ? target : null;
}

// Specifier patterns. Group 1 is everything before the path, group 2 the quote, group 3 the path.
const STATIC_PATTERNS = [
    /(\bfrom\s*)(['"])([^'"\n]+?)\2/g, // import ... from '...', export ... from '...'
    /((?:^|[;{}\s])import\s*)(['"])([^'"\n]+?)\2/g // import '...'
];
const JS_PATTERNS = [
    ...STATIC_PATTERNS,
    /(\bimport\s*\(\s*)(['"`])([^'"`$\n]+?)\2(?=\s*\))/g // import('...')
];
// Page-relative paths: resolved against the site root, in the HTML pages and js/electrisim only.
const PAGE_PATTERN = /()(['"`])(js\/(?:electrisim\/[A-Za-z0-9_.\/-]+?|app\.min)\.m?js(?:\?v=[A-Za-z0-9._-]*)?)\2/g;
const PAGE_FILES = (f) => f.endsWith('.html') || f.startsWith(path.join(ROOT, 'js', 'electrisim') + path.sep);
const HTML_PATTERN = /(<script\b(?=[^>]*\btype\s*=\s*["']module["'])[^>]*?\bsrc\s*=\s*)(["'])([^"']+)\2/gi;

function specifiers(file) {
    const src = text.get(file);
    const found = new Map();
    const patterns = (file.endsWith('.html') ? [HTML_PATTERN] : JS_PATTERNS).map((re) => [re, false]);
    if (PAGE_FILES(file)) patterns.push([PAGE_PATTERN, true]);
    for (const [re, page] of patterns) {
        re.lastIndex = 0;
        let m;
        while ((m = re.exec(src))) {
            const target = page ? resolve(INDEX, m[3]) : resolve(file, m[3]);
            const index = m.index + m[1].length + 1;
            if (target && !found.has(index)) found.set(index, { index, spec: m[3], target, isStatic: STATIC_PATTERNS.includes(re) });
        }
    }
    return [...found.values()].sort((a, b) => a.index - b.index);
}

const specs = new Map([...text.keys()].map((f) => [f, specifiers(f)]));

// Stamp tables: every module of js/electrisim, keyed by its path there without .js.
const TABLE_RE = /(\/\/ @module-stamps-begin\r?\n)([\s\S]*?)(\r?\n[ \t]*\/\/ @module-stamps-end)/;
const ELECTRISIM = path.join(ROOT, 'js', 'electrisim');
const tableFiles = [...text.keys()].filter((f) => f.endsWith('.js') && TABLE_RE.test(text.get(f)));
const tableModules = jsFiles.filter((f) => f.startsWith(ELECTRISIM + path.sep) && f.endsWith('.js'));
const deps = (f) => [...specs.get(f).map((s) => s.target), ...(tableFiles.includes(f) ? tableModules.filter((m) => m !== f) : [])];
const withoutTable = (src) => src.replace(TABLE_RE, '$1$3');

// A file's own content without any stamps, so the stamps never feed back into the hashes.
const ownHash = new Map();
for (const [f, src] of text) {
    let unstamped = src;
    for (const s of [...specs.get(f)].reverse()) {
        unstamped = unstamped.slice(0, s.index) + s.spec.replace(STAMP_RE, '') + unstamped.slice(s.index + s.spec.length);
    }
    unstamped = withoutTable(unstamped);
    ownHash.set(f, hashOf(unstamped).digest('hex'));
}

// stamp(module) = hash over the module and everything it imports (cycles included).
const stampCache = new Map();
function stamp(file) {
    if (stampCache.has(file)) return stampCache.get(file);
    const seen = new Set();
    const stack = [file];
    while (stack.length) {
        const f = stack.pop();
        if (seen.has(f)) continue;
        seen.add(f);
        for (const d of deps(f)) stack.push(d);
    }
    const h = crypto.createHash('sha256');
    for (const line of [...seen].map((f) => rel(f) + '\0' + ownHash.get(f) + '\n').sort()) h.update(line);
    const v = h.digest('hex').slice(0, 10);
    stampCache.set(file, v);
    return v;
}

// Local stylesheets of the pages: <link ... href="styles/....css">, stamped with a hash of the file.
const CSS_RE = /(<link\b[^>]*?\bhref=")((?:styles|mxgraph|js)\/[^"?]+\.css)(\?v=[^"]*)?(")/g;
function stampStylesheets(html) {
    return html.replace(CSS_RE, (all, before, file, _, after) => {
        const p = path.join(ROOT, file);
        return fs.existsSync(p) ? `${before}${file}?v=${hashOf(fs.readFileSync(p, 'utf8')).digest('hex').slice(0, 10)}${after}` : all;
    });
}

// Startup preloads of index.html, from the script lists of boot/appLoader.js.
const PRELOAD_RE = /([ \t]*)(<!-- @startup-preload-begin[^\n]*?-->\r?\n)([\s\S]*?)([ \t]*<!-- @startup-preload-end -->)/;
function startupPreloads(indent) {
    const src = text.get(LOADER);
    const list = (name) => {
        const m = src.match(new RegExp('var ' + name + ' = \\[([\\s\\S]*?)\\n\\s*\\];'));
        if (!m) throw new Error(`${rel(LOADER)}: script list ${name} not found`);
        const body = m[1].replace(/^\s*\/\/.*$/gm, '');
        return [...body.matchAll(/'([^']+)'/g)].map((x) => path.join(ROOT, x[1].replace(STAMP_RE, '')));
    };
    // Classic scripts in the order they run: the literal paths of addScript(...) and of bootScripts
    const classic = [...src.matchAll(/addScript\('([^']+)', false/g)].map((x) => x[1]);
    const at = classic.findIndex((x) => /app\.min\.js/.test(x)) + 1;
    classic.splice(at, 0, ...list('bootScripts').map((f) => rel(f)), 'js/PostConfig.js', 'shapes/mxElectrical.js');
    const seen = new Set();
    const modules = [];
    const visit = (f) => {
        if (seen.has(f) || !text.has(f)) return;
        seen.add(f);
        modules.push(f);
        specs.get(f).filter((x) => x.isStatic).forEach((x) => visit(x.target));
    };
    [...list('electrisimScripts'), ...list('authScripts')].forEach(visit);
    // The editor starts connectionLock.js itself, with import()
    specs.get(LOADER).filter((x) => /connectionLock\.js/.test(x.spec)).forEach((x) => visit(x.target));
    const url = (f) => (fs.existsSync(f) && text.has(f) && f.startsWith(path.join(ROOT, 'js')) &&
        (f.startsWith(ELECTRISIM + path.sep) || /app\.min\.js$/.test(f)) ? `${rel(f)}?v=${stamp(f)}` : rel(f));
    return [
        ...[...new Set(classic.map((x) => x.replace(STAMP_RE, '')))]
            .map((x) => `${indent}<link rel="preload" href="${url(path.join(ROOT, x))}" as="script">`),
        ...modules.map((f) => `${indent}<link rel="modulepreload" href="${url(f)}">`)
    ];
}

const stale = [];
for (const [f, src] of text) {
    let out = src;
    for (const s of [...specs.get(f)].reverse()) {
        const want = s.spec.replace(STAMP_RE, '') + '?v=' + stamp(s.target);
        if (want !== s.spec) out = out.slice(0, s.index) + want + out.slice(s.index + s.spec.length);
    }
    if (tableFiles.includes(f)) {
        const m = out.match(TABLE_RE);
        const indent = (m[2].match(/^[ \t]*/) || [''])[0];
        const eol = m[1].endsWith('\r\n') ? '\r\n' : '\n';
        const rows = tableModules.filter((x) => x !== f)
            .map((x) => [rel(x).replace(/^js\/electrisim\//, '').replace(/\.js$/, ''), stamp(x)])
            .sort((a, b) => (a[0] < b[0] ? -1 : 1))
            .map(([k, v]) => `${indent}    '${k}': '${v}',`);
        const table = `${indent}const MODULE_STAMPS = {${eol}${rows.join(eol)}${eol}${indent}};`;
        out = out.replace(TABLE_RE, (_, a, __, c) => a + table + c);
    }
    if (f.endsWith('.html')) out = stampStylesheets(out);
    if (f === INDEX) {
        if (!PRELOAD_RE.test(out)) throw new Error('index.html: the @startup-preload block is missing');
        const eol = /\r\n/.test(out) ? '\r\n' : '\n';
        out = out.replace(PRELOAD_RE, (_, indent, begin, __, end) => indent + begin + startupPreloads(indent).join(eol) + eol + end);
    }
    if (out !== src) {
        stale.push(rel(f));
        if (!CHECK) fs.writeFileSync(f, out);
    }
}

const total = [...specs.values()].reduce((n, l) => n + l.length, 0);
if (CHECK) {
    if (stale.length) {
        console.error(`✗ module import stamps out of date in ${stale.length} file(s); run: node scripts/stamp-module-imports.js`);
        stale.slice(0, 20).forEach((f) => console.error('  ' + f));
        process.exit(1);
    }
    console.log(`✓ module import stamps up to date (${total} imports)`);
} else {
    console.log(`Stamped ${total} module imports; rewrote ${stale.length} file(s).`);
}
