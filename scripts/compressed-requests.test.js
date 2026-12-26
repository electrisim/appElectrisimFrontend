/**
 * Compressed study requests (js/electrisim/utils/compressedRequests.js): which requests are compressed, that
 * the backend gets back the same text, and that everything else is passed on untouched.
 * Run: node scripts/compressed-requests.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const assert = require('assert');

(async () => {
    const file = path.join(__dirname, '../src/main/webapp/js/electrisim/utils/compressedRequests.js');
    const source = fs.readFileSync(file, 'utf8').replace(/^import ENV from .*$/m, 'const ENV = {};');
    const m = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
    const backend = 'https://sim.example.com';
    const body = JSON.stringify({ text: 'Trafo 110/20 kV, Łódź '.repeat(400) });
    const post = (extra) => ({ method: 'POST', body, headers: { 'Content-Type': 'application/json' }, ...extra });

    assert(m.isStudyRequest(backend + '/', post(), backend));
    assert(m.isStudyRequest(backend, post(), backend + '/'));
    assert(m.isStudyRequest(backend + '/import-opendss', post(), backend));
    assert(!m.isStudyRequest('https://sim.example.com.evil.org/', post(), backend), 'another host');
    assert(!m.isStudyRequest('https://api.example.com/login', post(), backend), 'another API');
    assert(!m.isStudyRequest(backend + '/', { method: 'GET' }, backend));
    assert(!m.isStudyRequest(backend + '/', post({ body: '{}' }), backend), 'small bodies');
    assert(!m.isStudyRequest(backend + '/', post({ body: new Uint8Array(9999) }), backend), 'binary bodies');
    assert(!m.isStudyRequest(backend + '/', post({ headers: { 'content-encoding': 'gzip' } }), backend), 'compressed already');

    const sent = [];
    const target = { fetch: async (url, init) => { sent.push([url, init]); return 'answer'; } };
    m.installCompressedRequests(target, () => backend);
    const wrapped = target.fetch;
    m.installCompressedRequests(target, () => backend);
    assert.strictEqual(target.fetch, wrapped, 'installed once');

    const signal = new AbortController().signal;
    assert.strictEqual(await target.fetch(backend + '/', post({ signal })), 'answer');
    const [, init] = sent[0];
    assert.strictEqual(init.headers.get('Content-Encoding'), 'gzip');
    assert.strictEqual(init.headers.get('Content-Type'), 'application/json');
    assert.strictEqual(init.signal, signal, 'Stop still works');
    assert(init.body.byteLength < body.length / 5);
    assert.strictEqual(zlib.gunzipSync(Buffer.from(init.body)).toString('utf8'), body);

    const other = post();
    await target.fetch('https://api.example.com/login', other);
    assert.strictEqual(sent[1][1], other, 'other requests are passed on as they are');
    console.log('Compressed requests: all checks passed');
})().catch((e) => { console.error(e.stack || e); process.exit(1); });
