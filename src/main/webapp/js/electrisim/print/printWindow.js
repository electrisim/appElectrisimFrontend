/**
 * File > Print and File > Export as > PDF: the diagram on a drawing sheet, with a preview. By default everything is on one
 * sheet, upright or lying as it fits better, in a frame with a title block. Printing goes through the browser, which can
 * save the sheets as a PDF with sharp lines and texts at any size.
 */
import { framesOf } from '../utils/drawingFrame.js?v=17c684fb8b';
import { installCopyPicture } from './picture.js?v=1c7f32793b';
import { contentFor, drawingOf } from './drawings.js?v=705116e320';
import { PAPERS, layoutOf, paperFor, sheetSvg, tilesOf } from './sheet.js?v=f422c79d42';

const KEY = 'electrisimPrint';
const CAPITAL = 0.72; // the height of a capital letter as a part of the size of a text
const READABLE = 1; // mm
const STYLE = `
.esim-print{display:flex;gap:20px;height:100%;box-sizing:border-box;color:#1e293b;font:13px/1.4 "Segoe UI",system-ui,-apple-system,Roboto,Arial,sans-serif;text-align:left}
.esim-print .preview{flex:1;min-width:0;display:flex;flex-direction:column;border-radius:8px;background:#e2e8f0}
.esim-print .view{flex:1;min-height:0;display:flex;align-items:center;justify-content:center;padding:18px}
.esim-print .view svg.sheet{display:block;box-shadow:0 2px 14px rgba(15,23,42,.25)}
.esim-print .pager{display:flex;align-items:center;justify-content:center;gap:10px;height:34px;color:#334155;font-size:12px}
.esim-print .pager button{width:26px;height:24px;border:1px solid #cbd5e1;border-radius:6px;background:#fff;color:#334155;font-size:14px;line-height:1;cursor:pointer}
.esim-print .pager button:disabled{opacity:.4;cursor:default}
.esim-print form{width:284px;flex:none;display:flex;flex-direction:column;margin:0}
.esim-print h2{margin:0 0 14px;font-size:17px;font-weight:600;color:#0f172a}
.esim-print .options{flex:1;min-height:0;overflow-y:auto;padding-right:4px;scrollbar-width:thin}
.esim-print .row{display:grid;grid-template-columns:82px 1fr;align-items:center;gap:8px;margin:0 0 8px}
.esim-print .row>span{color:#475569}
.esim-print select,.esim-print input[type=text],.esim-print input[type=number]{width:100%;height:28px;padding:3px 7px;border:1px solid #cbd5e1;border-radius:6px;background:#fff;color:#0f172a;font:inherit;box-sizing:border-box}
.esim-print select:focus,.esim-print input:focus{outline:2px solid #93c5fd;outline-offset:0;border-color:#2563eb}
.esim-print .spread{display:flex;align-items:center;gap:6px}
.esim-print .spread input{width:46px}
.esim-print .check{display:flex;align-items:center;gap:8px;margin:14px 0 8px;font-weight:600;cursor:pointer}
.esim-print .check input{margin:0;accent-color:#2563eb}
.esim-print .check.minor{margin:0 0 8px;font-weight:400}
.esim-print .note{margin:0 0 10px;padding:7px 9px;border-radius:6px;background:#fffbeb;border:1px solid #fcd34d;color:#78350f;font-size:12px}
.esim-print .note button{padding:0;border:0;background:none;color:#92400e;font:inherit;font-weight:600;text-decoration:underline;cursor:pointer}
.esim-print .buttons{display:flex;gap:8px;justify-content:flex-end;padding-top:12px}
.esim-print .buttons button{height:32px;padding:0 14px;border:1px solid #cbd5e1;border-radius:6px;background:#fff;color:#1e293b;font:inherit;font-weight:600;cursor:pointer}
.esim-print .buttons button:hover{background:#f1f5f9}
.esim-print .buttons .main{border-color:#2563eb;background:#2563eb;color:#fff}
.esim-print .buttons .main:hover{background:#1d4ed8}
.esim-print .buttons .main:disabled{opacity:.5;cursor:default}
.esim-print [hidden]{display:none!important}
`;

/** Letter where it is the usual paper. */
const usualPaper = () => (/-(?:US|CA|MX|PH|CL|CO)\b/i.test(navigator.language || '') ? 'Letter' : 'A4');

function remembered() {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { /* no storage, or not ours */ }
    return { paper: PAPERS[saved.paper] ? saved.paper : usualPaper(), orientation: 'auto', frame: true, legend: true, company: '', drawn: '', approved: '', project: '', ...saved, across: 1, down: 1, number: '' };
}

function remember({ paper, orientation, frame, legend, company, drawn, approved, project }) {
    try { localStorage.setItem(KEY, JSON.stringify({ paper, orientation, frame, legend, company, drawn, approved, project })); } catch (e) { /* no storage */ }
}

function make(tag, { text, on = {}, ...props } = {}, ...children) {
    const el = Object.assign(document.createElement(tag), props);
    if (text !== undefined) el.textContent = text;
    Object.entries(on).forEach(([name, f]) => el.addEventListener(name, f));
    el.append(...children.filter(Boolean));
    return el;
}

const today = () => {
    const now = new Date();
    return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
};

function titleOf(ui) {
    const file = ui.getCurrentFile && ui.getCurrentFile();
    return String((file && file.getTitle && file.getTitle()) || '').replace(/\.(?:drawio|xml)$/i, '') || 'Diagram';
}

/** The sheets of some pages as SVG elements. */
function sheetsOf(drawings, options) {
    const layouts = drawings.map((drawing) => layoutOf({ ...options, legend: options.legend ? drawing.legend : null, content: drawing }));
    const count = layouts.length * options.across * options.down;
    const sheets = [];
    drawings.forEach((drawing, i) => tilesOf(layouts[i], drawing).forEach((tile) => {
        const named = drawing.name && !/^Page-\d+$/.test(drawing.name) ? `${drawing.name}, single-line diagram` : 'Single-line diagram';
        const subtitle = named + (drawing.legend && drawing.legend.study ? ` with the results of a ${drawing.legend.study}` : '');
        const holder = make('div');
        holder.innerHTML = sheetSvg(layouts[i], tile, { ...options, subtitle, date: options.date, sheet: `${sheets.length + 1} / ${count}` });
        const place = holder.querySelector('svg.drawing');
        place.append(...contentFor(drawing, layouts[i].scale));
        sheets.push(holder.firstChild);
    }));
    return { sheets, layouts };
}

/** Prints sheets from a frame of their own: the page of the app is not part of it, and no window is opened. */
export function printSheets(sheets, { w, h }, title) {
    const frame = make('iframe', { title: 'Print', style: 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;visibility:hidden' });
    document.body.append(frame);
    const { contentDocument: page, contentWindow: inside } = frame;
    const own = document.title;
    const done = () => {
        document.title = own;
        window.setTimeout(() => frame.remove(), 500);
    };
    page.title = title;
    // A hair less than the paper: rounded up, a sheet would begin a second one.
    page.head.append(Object.assign(page.createElement('style'), { textContent: `@page{size:${w}mm ${h}mm;margin:0}html,body{margin:0;padding:0}body>div{width:${w}mm;height:${h - 0.2}mm;overflow:hidden;break-after:page}body>div:last-child{break-after:auto}svg.sheet{display:block}` }));
    sheets.forEach((sheet) => {
        const holder = page.createElement('div');
        holder.append(page.importNode(sheet, true));
        page.body.append(holder);
    });
    inside.addEventListener('afterprint', done, { once: true });
    // The name of a PDF is that of the document: in some browsers of this one, in others of the page around it.
    document.title = title;
    window.setTimeout(() => {
        inside.focus();
        inside.print();
    }, 60);
    window.setTimeout(done, 120000);
}

export function openPrintWindow(ui, { pdf = false } = {}) {
    const { graph } = ui.editor;
    if (!document.getElementById('esim-print-style')) document.head.append(make('style', { id: 'esim-print-style', textContent: STYLE }));
    const options = { ...remembered(), title: titleOf(ui), date: today() };
    const hasFrame = framesOf(graph).length > 0; // drawn in the diagram itself
    if (hasFrame) Object.assign(options, { frame: false, legend: false });
    const pages = ui.pages && ui.pages.length > 1 ? ui.pages : [ui.currentPage];
    let all = false;
    let drawings = [];
    let at = 0;
    let sheets = [];
    let size = null;

    const view = make('div', { className: 'view' });
    const back = make('button', { type: 'button', text: '\u2039', title: 'Previous sheet', on: { click: () => show(at - 1) } });
    const next = make('button', { type: 'button', text: '\u203a', title: 'Next sheet', on: { click: () => show(at + 1) } });
    const count = make('span');
    const pager = make('div', { className: 'pager' }, back, count, next);
    const note = make('div', { className: 'note' });
    const print = make('button', { type: 'button', className: 'main', text: pdf ? 'Save as PDF\u2026' : 'Print or save as PDF\u2026' });

    const show = (i) => {
        at = Math.max(0, Math.min(sheets.length - 1, i));
        const sheet = sheets[at];
        pager.hidden = sheets.length < 2;
        count.textContent = `Sheet ${at + 1} of ${sheets.length}`;
        back.disabled = at === 0;
        next.disabled = at === sheets.length - 1;
        if (!sheet) return;
        const shown = sheet.cloneNode(true);
        const k = Math.min((view.clientWidth - 36) / size.w, (view.clientHeight - 36) / size.h);
        shown.setAttribute('width', size.w * k);
        shown.setAttribute('height', size.h * k);
        view.replaceChildren(shown);
    };

    const refresh = () => {
        print.disabled = !drawings.length;
        if (!drawings.length) return;
        const made = sheetsOf(drawings, options);
        // One kind of paper for all: a printer does not turn it between two sheets.
        const turned = made.layouts.some((l) => l.landscape !== made.layouts[0].landscape);
        const { sheets: list, layouts } = turned ? sheetsOf(drawings, { ...options, orientation: 'landscape' }) : made;
        sheets = list;
        [size] = layouts;
        const least = drawings.map((d, i) => ({ d, mm: layouts[i].scale * d.text * CAPITAL })).sort((a, b) => a.mm - b.mm)[0];
        const better = paperFor({ ...options, legend: options.legend ? least.d.legend : null, content: least.d }, least.d.text * CAPITAL, READABLE);
        note.hidden = least.mm >= READABLE - 0.05;
        note.replaceChildren(`The smallest texts are only ${least.mm.toFixed(1)} mm high on this paper. `);
        if (better !== options.paper) {
            note.append(make('button', { type: 'button', text: `Take ${better}`, on: { click: () => { options.paper = better; paper.value = better; refresh(); } } }));
        } else note.append('In a PDF they can be zoomed.');
        show(at);
    };

    const load = async () => {
        view.replaceChildren(make('span', { text: 'Drawing the preview\u2026' }));
        const wanted = all ? pages : [ui.currentPage];
        const made = [];
        for (const page of wanted) made.push(await drawingOf(ui, page));
        drawings = made.filter(Boolean);
        if (!drawings.length) view.replaceChildren(make('span', { text: 'There is nothing on this page yet.' }));
        refresh();
    };

    const change = (name, value) => {
        options[name] = value;
        refresh();
    };
    const row = (label, control) => make('label', { className: 'row' }, make('span', { text: label }), control);
    const select = (value, entries, f) => {
        const el = make('select', { on: { change: () => f(el.value) } }, ...entries.map(([key, text]) => make('option', { value: key, text })));
        el.value = value;
        return el;
    };
    const field = (name, label) => {
        const el = make('input', { type: 'text', value: options[name], spellcheck: false, on: { input: () => change(name, el.value.trim()), keydown: (e) => e.stopPropagation() } });
        return row(label, el);
    };
    const number = (name) => {
        const el = make('input', { type: 'number', min: 1, max: 6, value: 1, on: { input: () => change(name, Math.max(1, Math.min(6, Math.round(Number(el.value)) || 1))), keydown: (e) => e.stopPropagation() } });
        return el;
    };
    const check = (name, text, minor) => {
        const el = make('input', { type: 'checkbox', checked: options[name], on: { change: () => { change(name, el.checked); if (name === 'frame') fields.hidden = !el.checked; } } });
        return make('label', { className: `check${minor ? ' minor' : ''}` }, el, text);
    };

    const paper = select(options.paper, Object.entries(PAPERS).map(([key, [w, h]]) => [key, `${key} (${Math.round(w)} \u00d7 ${Math.round(h)} mm)`]), (v) => change('paper', v));
    const fields = make('div', { hidden: !options.frame }, field('title', 'Title'), field('number', 'Drawing no.'), field('company', 'Company'), field('project', 'Project'), field('drawn', 'Drawn by'), field('approved', 'Approved by'));
    const form = make('form', { on: { submit: (e) => e.preventDefault() } },
        make('h2', { text: pdf ? 'Export as PDF' : 'Print' }),
        make('div', { className: 'options' },
            row('Paper', paper),
            row('Orientation', select(options.orientation, [['auto', 'As it fits better'], ['landscape', 'Landscape'], ['portrait', 'Portrait']], (v) => change('orientation', v))),
            pages.length > 1 && row('Pages', select('one', [['one', 'This page'], ['all', `All ${pages.length} pages`]], (v) => { all = v === 'all'; at = 0; load(); })),
            row('Spread over', make('span', { className: 'spread' }, number('across'), '\u00d7', number('down'), 'sheets')),
            note,
            hasFrame ? make('div', { className: 'row', style: 'display:block;margin-top:12px;color:#475569', text: 'The diagram has a drawing frame of its own (View > Drawing Frame).' }) : check('frame', 'Frame with title block'),
            !hasFrame && fields,
            !hasFrame && check('legend', 'Legend of the colours', true)),
        make('div', { className: 'buttons' }, make('button', { type: 'button', text: 'Cancel', on: { click: () => ui.hideDialog() } }), print));
    note.hidden = true;
    print.disabled = true;
    print.addEventListener('click', () => {
        if (!hasFrame) remember(options);
        const name = [options.number, options.title].filter(Boolean).join(' ') || 'Diagram';
        ui.hideDialog();
        printSheets(sheets, size, name);
    });
    const box = make('div', { className: 'esim-print' }, make('div', { className: 'preview' }, view, pager), form);
    ui.showDialog(box, Math.min(1000, window.innerWidth - 100), Math.min(620, window.innerHeight - 100), true, true);
    pager.hidden = true;
    load();
    return box;
}

export function installPrint(ui) {
    installCopyPicture(ui);
    if (typeof EditorUi !== 'undefined' && EditorUi.isElectronApp) return; // the desktop editor writes PDF files itself
    [['print', false], ['exportPdf', true]].forEach(([name, pdf]) => {
        const action = ui.actions.get(name);
        if (action) action.funct = () => openPrintWindow(ui, { pdf });
    });
}
