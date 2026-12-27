/**
 * "Find a study" in the Simulate menu (js/electrisim/menuSearch.js): the words people use find the study, and
 * every entry of the menu has other words (so a new study is not forgotten).
 * Run: node scripts/menu-search.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const WEBAPP = path.join(__dirname, '../src/main/webapp');

(async () => {
    const source = fs.readFileSync(path.join(WEBAPP, 'js/electrisim/menuSearch.js'), 'utf8');
    const { matchesStudy, STUDY_WORDS } = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
    const labels = Object.keys(STUDY_WORDS);
    const found = (query) => labels.filter((l) => matchesStudy(query, l));

    assert(found('fault').includes('Short Circuit'));
    assert(found('short circuit').includes('Short Circuit'));
    assert.deepStrictEqual(found('n-1'), ['Contingency Analysis']);
    assert.deepStrictEqual(found('ampacity'), ['Cable Current Rating (IEC 60287)']);
    assert.strictEqual(found('BATTERY').filter((l) => /^BESS /.test(l)).length, 3);
    assert(found('pq').includes('Grid Code Compliance (P-Q)') && found('p-q').includes('Grid Code Compliance (P-Q)'));
    assert(found('relay').includes('Protection Coordination'));
    assert(found('harmonic filter').length === 2);
    assert.strictEqual(found('').length, labels.length);
    assert.deepStrictEqual(found('zzz'), []);
    assert(matchesStudy('stability', 'Motor Starting', 'Stability & Dynamics'), 'the group counts too');

    // The menu of app.min.js: action keys -> labels
    const app = fs.readFileSync(path.join(WEBAPP, 'js/app.min.js'), 'utf8');
    const menu = app.slice(app.indexOf('window.electrisimAddMenuSearch(a)'));
    const keys = [...menu.slice(0, menu.indexOf('this.put("insertLayout"')).matchAll(/addMenuItems\(a, "([^"]+)"/g)]
        .flatMap((m) => m[1].split(' ')).filter((k) => k !== '-');
    assert(keys.length > 20, `found ${keys.length} entries`);
    keys.forEach((key) => {
        const names = [...app.matchAll(new RegExp('put\\("' + key + '",\\s*new Action\\("([^"]+)"', 'g'))].map((m) => m[1]);
        assert(names.length === 0 || names.some((n) => STUDY_WORDS[n]), `${key} (${names.join(' / ')}) has no words in STUDY_WORDS`);
    });
    console.log(`Menu search: all checks passed (${keys.length} entries)`);
})().catch((e) => { console.error(e.message || e); process.exit(1); });
