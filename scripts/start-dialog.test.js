/**
 * The start window (js/electrisim/startDialog.js): its example networks exist, have a preview and are small
 * enough for the free plan.
 * Run: node scripts/start-dialog.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const WEBAPP = path.join(__dirname, '../src/main/webapp');
const read = (f) => fs.readFileSync(path.join(WEBAPP, f), 'utf8');

(async () => {
    const load = (f) => import('data:text/javascript;base64,' + Buffer.from(read(f)).toString('base64'));
    const { EXAMPLES } = await load('js/electrisim/startDialog.js');
    const { FREE_TIER_MAX_BUSES } = await load('js/electrisim/loginsubscription/freeTier.js');
    const templates = JSON.parse(read('templates/previews/manifest.json')).templates;
    assert(EXAMPLES.length === 3);
    EXAMPLES.forEach(({ url }) => {
        assert(fs.existsSync(path.join(WEBAPP, 'templates', url)), `${url} is missing`);
        assert(fs.existsSync(path.join(WEBAPP, 'templates/previews', url.replace(/\.drawio$/, '.webp'))), `no preview of ${url}`);
        const { buses } = templates[url].stats;
        assert(buses > 0 && buses <= FREE_TIER_MAX_BUSES, `${url} has ${buses} buses, the free plan ends at ${FREE_TIER_MAX_BUSES}`);
    });
    assert(read('js/electrisim/startDialog.js').includes(`up to ${FREE_TIER_MAX_BUSES} buses`), 'the window states the free plan');
    console.log('Start window: all checks passed');
})().catch((e) => { console.error(e.message || e); process.exit(1); });
