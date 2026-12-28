/**
 * Checks the web build's Content-Security-Policy (src/main/webapp/_headers) against the code:
 *   - the policy line fits Cloudflare Pages' 2,000 character limit and keeps its hard rules
 *     (no 'unsafe-inline' or 'unsafe-eval' for scripts, no plugins, no framing, no <base> elsewhere);
 *   - the app's pages have no inline scripts, inline event handlers or javascript: links;
 *   - every external script and stylesheet the code loads is allowed, and every origin the policy
 *     allows for scripts, styles or connections is still used (so stale origins get removed);
 *   - the production backends in config/environment.js and the Anthropic API are reachable.
 * Run: node scripts/csp-headers.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');

const WEBAPP = path.join(__dirname, '..', 'src', 'main', 'webapp');
// Pages people open on app.electrisim.com (the editor, sign-in and checkout pages, error pages).
const PAGES = ['index.html', 'login.html', 'subscription.html', 'success.html', 'cancel.html', 'auth-callback.html',
    'forgot-password.html', 'reset-password.html', '404.html', 'offline.html'];

let failed = 0;
let checks = 0;
function check(name, ok, detail) {
    checks++;
    if (!ok) {
        failed++;
        console.error('FAIL ' + name + (detail ? ': ' + detail : ''));
    }
}

// ---- the policy ------------------------------------------------------------------------------
const headersText = fs.readFileSync(path.join(WEBAPP, '_headers'), 'utf8');
const lines = headersText.split(/\r?\n/);
lines.forEach((l, i) => check('_headers line ' + (i + 1) + ' within 2,000 characters', l.length <= 2000, l.length + ' characters'));
const ruleStart = lines.indexOf('/*');
check('_headers has a /* rule', ruleStart >= 0);
let cspLine = null;
for (let i = ruleStart + 1; i < lines.length && /^\s+\S/.test(lines[i]); i++) {
    const m = lines[i].match(/^\s+(Content-Security-Policy(?:-Report-Only)?):\s*(.+)$/);
    if (m) cspLine = m[2];
}
check('the /* rule sets a Content-Security-Policy', cspLine != null);
const policy = {};
(cspLine || '').split(';').map((d) => d.trim()).filter(Boolean).forEach((d) => {
    const [name, ...values] = d.split(/\s+/);
    policy[name] = values;
});
const has = (directive, value) => (policy[directive] || policy['default-src'] || []).includes(value);
const scriptSrc = policy['script-src'] || [];
check("script-src has no 'unsafe-inline'", !scriptSrc.includes("'unsafe-inline'"));
check("script-src has no 'unsafe-eval'", !scriptSrc.includes("'unsafe-eval'"));
check("script-src has no wildcard or https:", !scriptSrc.some((v) => v === '*' || v === 'https:' || v.includes('*')));
check("object-src is 'none'", JSON.stringify(policy['object-src']) === JSON.stringify(["'none'"]));
check("frame-ancestors is 'none'", JSON.stringify(policy['frame-ancestors']) === JSON.stringify(["'none'"]));
check("base-uri is 'self'", JSON.stringify(policy['base-uri']) === JSON.stringify(["'self'"]));
check("connect-src has no wildcard", !(policy['connect-src'] || []).some((v) => v.includes('*') || v === 'https:'));

// ---- the pages ---------------------------------------------------------------------------------
for (const page of PAGES) {
    const html = fs.readFileSync(path.join(WEBAPP, page), 'utf8');
    const inline = [...html.matchAll(/<script(\s[^>]*)?>([\s\S]*?)<\/script>/gi)]
        .filter((m) => !/\ssrc\s*=/i.test(m[1] || '') && !/type\s*=\s*["']text\/vbscript["']/i.test(m[1] || ''));
    check(page + ': no inline <script>', inline.length === 0, inline.map((m) => m[2].trim().slice(0, 60)).join(' | '));
    const handlers = html.match(/<[^>]+\son[a-z]+\s*=\s*["'][^>]*>/gi) || [];
    check(page + ': no inline event handlers', handlers.length === 0, handlers.map((h) => h.slice(0, 80)).join(' | '));
    check(page + ': no javascript: URLs', !/javascript:/i.test(html));
}

// Scripts moved out of the pages live in js/electrisim/boot/ and js/electrisim/pages/; their import()
// and import ... from resolve against the file, not the page, so page-relative paths would 404.
for (const dir of ['boot', 'pages']) {
    const folder = path.join(WEBAPP, 'js', 'electrisim', dir);
    for (const name of fs.existsSync(folder) ? fs.readdirSync(folder) : []) {
        const code = fs.readFileSync(path.join(folder, name), 'utf8');
        check('js/electrisim/' + dir + '/' + name + ': imports are relative to the file',
            !/(import\(\s*|from\s+)['"`]\.\/js\//.test(code));
    }
}

// ---- external scripts and stylesheets in the code ---------------------------------------------
function listFiles(dir, out) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, entry.name);
        if (entry.isDirectory()) listFiles(p, out);
        else if (/\.(m?js|html)$/.test(entry.name)) out.push(p);
    }
    return out;
}
const sources = [
    ...PAGES.map((p) => path.join(WEBAPP, p)),
    ...listFiles(path.join(WEBAPP, 'js', 'electrisim'), []),
    ...(fs.existsSync(path.join(WEBAPP, 'js', 'vendor')) ? listFiles(path.join(WEBAPP, 'js', 'vendor'), []) : []),
];
const scriptUses = new Map(); // origin -> example file
const styleUses = new Map();
const allOrigins = new Set();
for (const file of sources) {
    const rel = path.relative(WEBAPP, file).replace(/\\/g, '/');
    fs.readFileSync(file, 'utf8').split(/\r?\n/).forEach((line) => {
        for (const m of line.matchAll(/https:\/\/([a-z0-9.-]+)(\/[^'"`\s)<>]*)?/gi)) {
            const origin = 'https://' + m[1].toLowerCase();
            const rest = m[2] || '';
            allOrigins.add(origin);
            const before = line.slice(0, m.index);
            // A script: a .js/.mjs URL, the argument of import(), an SDK/pdf.js base constant, or Stripe.js.
            // (https://github.com/.../blob/... is a source link in the licence comment of a library.)
            const isScript = (/\.m?js$/i.test(rest.replace(/[?#].*$/, '')) && !/\/blob\//.test(rest)) ||
                /import\(\s*['"`]$/.test(before) || /(SDK_URL|PDFJS_BASE)\s*=\s*['"`]$/.test(before) ||
                /^https:\/\/js\.stripe\.com\/v3/.test(m[0]);
            const isStyle = /\.css$/i.test(rest.replace(/[?#].*$/, ''));
            // Links to documentation pages and the like are neither.
            if (isScript && !scriptUses.has(origin)) scriptUses.set(origin, rel);
            if (isStyle && !styleUses.has(origin)) styleUses.set(origin, rel);
        }
        // The Anthropic SDK talks to https://api.anthropic.com without the code naming it.
        if (/@anthropic-ai\/sdk|anthropic-sdk/.test(line)) allOrigins.add('https://api.anthropic.com');
    });
}
for (const [origin, file] of scriptUses) check('script-src allows ' + origin + ' (used in ' + file + ')', has('script-src', origin));
for (const [origin, file] of styleUses) check('style-src allows ' + origin + ' (used in ' + file + ')', has('style-src', origin));

// Every external origin the policy allows must still be used somewhere (stale origins widen the policy).
for (const directive of ['script-src', 'style-src', 'img-src', 'connect-src', 'frame-src']) {
    for (const value of policy[directive] || []) {
        if (!/^https:\/\//.test(value)) continue;
        check(directive + ' ' + value + ' is still used by the code', allOrigins.has(value),
            'remove it from _headers if nothing loads from it any more');
    }
}

// ---- backends ------------------------------------------------------------------------------------
const envJs = fs.readFileSync(path.join(WEBAPP, 'js', 'electrisim', 'config', 'environment.js'), 'utf8');
const production = envJs.slice(envJs.indexOf('production:'));
for (const key of ['backendUrl', 'apiBaseUrl']) {
    const m = production.match(new RegExp(key + ":\\s*'([^']+)'"));
    const origin = m ? new URL(m[1]).origin : null;
    check('connect-src allows the production ' + key + ' ' + origin, origin != null && has('connect-src', origin));
}
check('connect-src allows https://api.anthropic.com (Claude with the user\'s own key)', has('connect-src', 'https://api.anthropic.com'));
check('connect-src allows https://api.openai.com (OpenAI models with the user\'s own key)', has('connect-src', 'https://api.openai.com'));

if (failed) {
    console.error(failed + ' of ' + checks + ' Content-Security-Policy check(s) failed');
    process.exit(1);
}
console.log('Content-Security-Policy: ' + checks + ' checks passed');
