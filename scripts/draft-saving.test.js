/**
 * The draft of an unsaved diagram (DrawioFile in src/main/webapp/js/app.min.js): written after every change while that
 * is quick, in a pause of the work when it takes long, and never for a file that was saved, discarded or replaced.
 * Run: node scripts/draft-saving.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const app = fs.readFileSync(path.join(__dirname, '../src/main/webapp/js/app.min.js'), 'utf8').replace(/\r\n/g, '\n');
const from = app.indexOf('DrawioFile.prototype.scheduleDraft = function');
const to = app.indexOf('DrawioFile.prototype.addUnsavedStatus = function');
assert(from > 0 && to > from, 'the draft functions of app.min.js');

function world(took, cells = 10) {
    let now = 1000;
    let timers = [];
    const listeners = {};
    const w = {
        written: [], removed: 0, console,
        Date: class { getTime() { return now; } },
        document: { visibilityState: 'visible', addEventListener: (name, f) => { listeners[name] = f; } },
        mxUtils: { bind: (scope, f) => f.bind(scope) },
        Editor: { guid: () => 'id' }, EditorUi: { debug() {} }
    };
    w.window = {
        setTimeout: (f, ms) => { const t = { f, at: now + ms }; timers.push(t); return t; },
        clearTimeout: (t) => { timers = timers.filter((x) => x !== t); }
    };
    vm.runInNewContext('function DrawioFile() {}\n' + app.slice(from, to) + '\nthis.DrawioFile = DrawioFile;', w);
    const ui = {
        editor: { graph: { model: { cells: Array(cells).fill(0) } } },
        getFileData: () => { now += took; return 'data'; }, getCurrentFile: () => ui.file,
        setDatabaseItem: () => w.written.push(now), removeDatabaseItem: () => { w.removed++; }
    };
    ui.file = Object.assign(new w.DrawioFile(), { ui, getTitle: () => 'a' });
    const pass = (ms) => {
        for (const end = now + ms; ;) {
            const next = timers.filter((t) => t.at <= end).sort((a, b) => a.at - b.at)[0];
            if (!next) { now = Math.max(now, end); return; }
            timers = timers.filter((x) => x !== next);
            now = Math.max(now, next.at);
            next.f();
        }
    };
    return { w, ui, file: ui.file, pass, hide: () => { w.document.visibilityState = 'hidden'; listeners.visibilitychange(); } };
}

// Quick: every change is written at once
let t = world(5);
for (let i = 0; i < 3; i++) { t.file.scheduleDraft(); t.pass(200); }
assert.strictEqual(t.w.written.length, 3);

// Slow: the first at once, then in a pause of the work ...
t = world(1000);
t.file.scheduleDraft(); t.pass(0);
assert.strictEqual(t.w.written.length, 1);
for (let i = 0; i < 5; i++) { t.file.scheduleDraft(); t.pass(2000); }
assert.strictEqual(t.w.written.length, 1, 'no draft while the changes keep coming');
t.pass(10000);
assert.strictEqual(t.w.written.length, 2, 'one draft in the pause');
// ... but not later than 30 s after the first change
for (let i = 0; i < 16; i++) { t.file.scheduleDraft(); t.pass(2000); }
assert.strictEqual(t.w.written.length, 3, 'a draft after 30 s of work without a pause');

// A large diagram: not even the first draft interrupts
const large = world(1000, 9000);
large.file.scheduleDraft(); large.pass(5000);
assert.strictEqual(large.w.written.length, 0);
large.pass(5000);
assert.strictEqual(large.w.written.length, 1);

// Leaving the page writes what is pending, once
t.pass(20000);
let n = t.w.written.length;
t.file.scheduleDraft(); t.hide(); t.pass(60000);
assert.strictEqual(t.w.written.length, n + 1);
t.hide();
assert.strictEqual(t.w.written.length, n + 1);

// Saved or discarded: the draft is removed and does not come back
t = world(1000);
t.file.scheduleDraft(); t.pass(0);
t.file.scheduleDraft(); t.file.removeDraft(); t.pass(60000);
assert.deepStrictEqual([t.w.written.length, t.w.removed], [1, 1]);

// Another file is open: its data must not be written as the draft of this one
t.file.scheduleDraft(); t.ui.file = {}; t.pass(60000);
assert.strictEqual(t.w.written.length, 1);

console.log('draft-saving: all checks passed');
