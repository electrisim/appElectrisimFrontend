/**
 * Files saved in the browser can be opened again (browserFiles.js): draw.io lists them in a frame, which the
 * X-Frame-Options header of this site forbids.
 * Run: node scripts/browser-files.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const WEB = path.join(__dirname, '../src/main/webapp');
const read = (file) => fs.readFileSync(path.join(WEB, file), 'utf8');

(async () => {
    const code = read('js/electrisim/browserFiles.js').replace(/import [^;]*;/, 'const escapeHtml = String;');
    const { filesToShow } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
    const files = [{ title: 'Old.drawio', lastModified: 1 }, { title: 'new grid.drawio', lastModified: 9 }, { title: '' }, { title: 'No date' }];
    assert.deepStrictEqual(filesToShow(files).map((f) => f.title), ['new grid.drawio', 'Old.drawio', 'No date'], 'newest first');
    assert.deepStrictEqual(filesToShow(files, ' GRID ').map((f) => f.title), ['new grid.drawio']);

    const app = read('js/app.min.js');
    const dialog = app.slice(app.indexOf('var OpenDialog = function'), app.indexOf('OpenDialogExcel = function'));
    assert.ok(dialog.indexOf('electrisimBrowserFileList()') < dialog.indexOf('createElement("iframe")') && /electrisimBrowserFileList\(\); return/.test(dialog));
    for (const name of ['listBrowserFiles', 'openBrowserFile', 'deleteBrowserFile']) assert.ok(app.includes(`window.${name} = `), name);
    // Menus: Arrange had the Simulate menu as "Insert", View a "Search" for shapes that Electrisim does not have
    assert.ok(!app.includes('this.addSubmenu("insert", a, c)'));
    assert.ok(!app.includes('["-", "search"], c)'));
    console.log('browser-files.test.js OK');
})().catch((error) => { console.error(error); process.exit(1); });
