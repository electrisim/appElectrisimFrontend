/**
 * The answer of Battery Sizing in words (bessSizing.js sizingConclusion).
 * Run: node scripts/bess-sizing.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const JS = path.join(__dirname, '../src/main/webapp/js/electrisim');

(async () => {
    const code = fs.readFileSync(path.join(JS, 'bessSizing.js'), 'utf8').replace(/^import [^;]*;/gm, '');
    global.window = {};
    const { sizingConclusion } = await import('data:text/javascript;base64,' + Buffer.from('const devLog = () => {}, escapeHtml = String;' + code).toString('base64'));
    const base = { storage_name: 'BESS 2', bess_p_mw: 15.2426, bess_q_mvar: -9.6991, bess_s_mva: 18.0669, converged: true, iterations: 43, rated_mva: 5, rating_enough: false };
    let r = sizingConclusion(base);
    assert.strictEqual(r.kind, 'warn');
    assert.strictEqual(r.text, 'BESS 2 charges with 15.243 MW and supplies 9.699 Mvar: 18.067 MVA. That is more than its rating of 5.00 MVA, so a larger battery is needed.');
    r = sizingConclusion({ ...base, bess_p_mw: -3, bess_q_mvar: 0.0001, bess_s_mva: 3, rating_enough: true });
    assert.deepStrictEqual([r.kind, r.text], ['good', 'BESS 2 discharges 3.000 MW and no reactive power: 3.000 MVA. Its rating of 5.00 MVA is enough.']);
    r = sizingConclusion({ ...base, converged: false, iterations: 50, rating_enough: null });
    assert.strictEqual(r.kind, 'bad');
    assert.ok(/not reached within 50 iterations/.test(r.text) && !/rating/.test(r.text), 'nothing about the rating without a solution');
    assert.strictEqual(sizingConclusion({ error: 'No External Grid' }).text, 'No External Grid');
    assert.ok(/no rated power/.test(sizingConclusion({ ...base, rated_mva: null, rating_enough: null }).text));
    console.log('bess-sizing.test.js OK');
})().catch((error) => { console.error(error); process.exit(1); });
