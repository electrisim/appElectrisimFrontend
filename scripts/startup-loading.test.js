/**
 * Startup of the editor (index.html, js/electrisim/boot/appLoader.js, _headers):
 *   - nothing the editor needs to start comes from another site, so a blocked CDN cannot stop it;
 *   - every module of the startup lists, and every module they import, is preloaded in index.html;
 *   - only files whose URL changes with their content are cached for a year;
 *   - the graph speed-ups leave the graph model, the undo history and draw.io's shortcuts alone.
 * Run: node scripts/startup-loading.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');

const WEBAPP = path.join(__dirname, '../src/main/webapp');
const read = (f) => fs.readFileSync(path.join(WEBAPP, f), 'utf8');
let failed = 0;
const check = (name, ok, detail) => {
    if (!ok) {
        failed++;
        console.error('FAIL ' + name + (detail ? ': ' + detail : ''));
    }
};

const index = read('index.html');
const loader = read('js/electrisim/boot/appLoader.js');
const bare = (u) => u.replace(/\?.*$/, '');

// 1. No third party in the way of the start
const externalTags = [...index.matchAll(/<(?:script|link)\b[^>]*(?:src|href)="(https?:\/\/[^"]+)"[^>]*>/g)]
    .filter((m) => !/rel="(?:canonical|chrome-webstore-item|preconnect)"/.test(m[0])).map((m) => m[1]);
check('index.html loads no external script or stylesheet', externalTags.length === 0, externalTags.join(', '));
check('the loader loads no external script', !/addScript\('https?:/.test(loader) && !/^\s*'https?:\/\//m.test(loader));
const agGrid = (loader.match(/AG_GRID = '([^']+)'/) || [])[1];
check('AG Grid is served from this site', agGrid && fs.existsSync(path.join(WEBAPP, agGrid)), agGrid);

// 2. Preloads cover the startup lists
const preloads = new Set([...index.matchAll(/<link rel="(?:module)?preload" href="([^"]+)"/g)].map((m) => m[1]));
const preloadedFiles = new Set([...preloads].map(bare));
const list = (name) => [...loader.match(new RegExp('var ' + name + ' = \\[([\\s\\S]*?)\\n\\s*\\];'))[1]
    .replace(/^\s*\/\/.*$/gm, '').matchAll(/'([^']+)'/g)].map((m) => m[1]);
const startup = [...list('electrisimScripts'), ...list('authScripts')];
check('the startup list is not empty', startup.length > 50, String(startup.length));
startup.forEach((src) => check('preloaded with the same URL: ' + src, preloads.has(src)));
const visited = new Set();
(function visit(files) {
    for (const f of files) {
        if (visited.has(f)) continue;
        visited.add(f);
        check('preloaded: ' + f, preloadedFiles.has(f));
        visit([...read(f).matchAll(/(?:\bfrom|\bimport)\s*["'](\.[^"']+)["']/g)]
            .map((m) => path.posix.join(path.posix.dirname(f), bare(m[1])))
            .filter((x) => fs.existsSync(path.join(WEBAPP, x))));
    }
})(startup.map(bare));
[...preloads].filter((u) => /^js\/electrisim\//.test(u))
    .forEach((u) => check('stamped preload: ' + u, /\?v=[0-9a-f]{10}$/.test(u)));

// 3. Cache rules: a year only for stamped or versioned files, and no two rules for one file
//    (Cloudflare Pages joins the values of both)
const rules = [];
read('_headers').split(/\r?\n/).forEach((line) => {
    if (/^\/\S*$/.test(line)) rules.push({ path: line, headers: {} });
    const m = line.match(/^\s+([A-Za-z-]+):\s*(.+)$/);
    if (m && rules.length) rules[rules.length - 1].headers[m[1].toLowerCase()] = m[2];
});
const caching = rules.filter((r) => r.headers['cache-control']);
const matches = (rule, url) => new RegExp('^' + rule.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$').test(url);
caching.filter((r) => /immutable/.test(r.headers['cache-control'])).forEach((r) => {
    check('a year in the cache only for stamped or versioned files: ' + r.path,
        r.path === '/js/electrisim/*' || r.path === '/js/app.min.js' || /\d+\.\d+\.\d+/.test(r.path));
});
['js/app.min.js', 'js/electrisim/loadFlow.js', agGrid, 'styles/grapheditor.css', 'images/clear.gif',
    'shapes/mxElectrical.js', 'robots.txt', 'index.html', 'js/PreConfig.js'].forEach((f) => {
    const hit = caching.filter((r) => matches(r.path, '/' + f)).map((r) => r.path);
    check('at most one cache rule for ' + f, hit.length <= 1, hit.join(' and '));
});
check('index.html is not cached by a rule', !caching.some((r) => matches(r.path, '/index.html') || matches(r.path, '/')));

// 4. The graph speed-ups
const optimizer = read('js/electrisim/safe-performance-optimizer.js').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
['beginUpdate', 'endUpdate', 'mxUndoManager', 'keydown'].forEach((word) =>
    check('safe-performance-optimizer.js does not touch ' + word, !optimizer.includes(word)));

if (failed) {
    console.error(failed + ' startup check(s) failed');
    process.exit(1);
}
console.log(`Startup loading: all checks passed (${visited.size} modules preloaded)`);
