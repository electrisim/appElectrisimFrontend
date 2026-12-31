/** Offshore Wind Farm Design: the single line diagram for a report. Preview of the sheets, title block, export as PDF, SVG and PNG. */
import { checkField, el, selectField, textField } from '../map/mapDom.js?v=f81fa3089c';
import { sheetToSvg, sheetsToPdf } from '../utils/vectorDrawing.js?v=ecaa69fcf6';
import { PAPER, singleLineSheets } from './singleLine.js?v=850c91fe65';

export const DRAWING_STORE = 'electrisim-owf-drawing';
const STORE = DRAWING_STORE;
const FIELDS = [['project', 'Project'], ['client', 'Client'], ['number', 'Drawing number'], ['revision', 'Revision'], ['status', 'Status'], ['drawn', 'Drawn'], ['checked', 'Checked'],
    ['approved', 'Approved'], ['date', 'Date']];
const PNG_DPI = 300;
const PNG_PIXELS = 60e6;            // what every browser can hold in one canvas

export const SINGLE_LINE_CSS = `
.owf-sld-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:0 10px;max-width:1080px}
.owf-sld-bar{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:10px 0 8px}
.owf-sld-bar .emap-check{margin:0 6px 0 0}
.owf-sld-bar .emap-field{max-width:220px;margin:0}
.owf-sld-view:fullscreen{height:100vh}
.owf-sld-bar button[aria-pressed=true]{background:#1565c0;border-color:#1565c0;color:#fff}
.owf-sld-view{border:1px solid #c5ced6;background:#e8ecf0;overflow:auto;height:calc(100vh - 330px);min-height:360px;padding:10px;cursor:grab}
.owf-sld-view svg{display:block;margin:0 auto;background:#fff;box-shadow:0 1px 6px rgba(0,0,0,.3);height:auto}
`;

function stored(store) {
    try { return JSON.parse(localStorage.getItem(store) || 'null') || {}; } catch (e) { return {}; }
}

function save(name, data, type) {
    const a = el('a', { href: URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type })), download: name });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/** The sheet as a picture of 300 dpi, or as fine as a browser can draw it. */
export async function sheetToPng(sheet, wanted = PNG_DPI) {
    const dpi = Math.min(wanted, 25.4 * Math.sqrt(PNG_PIXELS / (sheet.width * sheet.height)));
    const [w, h] = [sheet.width, sheet.height].map((v) => Math.round(v / 25.4 * dpi));
    const url = URL.createObjectURL(new Blob([sheetToSvg(sheet)], { type: 'image/svg+xml' }));
    try {
        const image = new Image();
        await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = () => reject(new Error('the picture could not be drawn')); image.src = url; });
        const canvas = el('canvas', { width: w, height: h });
        canvas.getContext('2d').drawImage(image, 0, 0, w, h);
        return await new Promise((resolve, reject) => { canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('the picture is too large'))), 'image/png'); });
    } finally {
        URL.revokeObjectURL(url);
    }
}

export class SingleLinePanel {
    /** drawing: another study's drawing: { sheets(options), store, note, warning, project, title }, else the offshore wind farm */
    constructor(result, request, drawing = null) {
        this.result = result;
        this.request = request;
        this.drawing = drawing || {
            store: STORE, title: 'Offshore wind farm',
            note: 'Drawing set for a report: overall single line diagram with switchgear and ratings, array cables with every turbine, and an equipment schedule. The PDF and SVG are vector drawings; SVG and PNG can be placed in Word.',
            warning: result.checks.short_circuit?.rows?.length ? null : 'This design has no short-circuit result, so the circuit breakers have no breaking current. Tick "Short circuit" under "Change and recalculate" and run it.',
            sheets: (o) => singleLineSheets(result, request, { ...o, turbines: request?.site?.turbines || [] })
        };
        const { meta, options } = stored(this.drawing.store);
        this.meta = { revision: '0', status: 'Preliminary design', ...(this.drawing.first || {}), ...meta, ...(this.drawing.project ? { project: this.drawing.project } : {}), date: new Date().toISOString().slice(0, 10) };
        this.options = { detailed: true, coloured: true, paper: 'auto', ...options };
        this.page = 0;
        this.zoom = 1;
    }

    render() {
        const button = (text, onclick, attrs = {}) => el('button', { type: 'button', text, onclick, ...attrs });
        const field = ([key, label]) => textField(label, this.meta[key], (v) => { this.meta[key] = v; this._draw(); });
        const option = (key) => (v) => { this.options[key] = v; this._draw(); };
        this.tabs = el('div', { class: 'owf-sld-bar', style: 'margin:0' });
        this.view = el('div', { class: 'owf-sld-view', tabindex: '0', 'aria-label': 'Preview of the drawing' });
        this.view.addEventListener('wheel', (e) => { if (e.ctrlKey) { e.preventDefault(); this._zoom(e.deltaY < 0 ? 1.25 : 0.8); } }, { passive: false });
        this.view.addEventListener('pointerdown', (e) => {
            const from = [e.clientX, e.clientY, this.view.scrollLeft, this.view.scrollTop];
            const move = (m) => { this.view.scrollLeft = from[2] - m.clientX + from[0]; this.view.scrollTop = from[3] - m.clientY + from[1]; };
            this.view.setPointerCapture(e.pointerId);
            this.view.addEventListener('pointermove', move);
            this.view.addEventListener('pointerup', () => this.view.removeEventListener('pointermove', move), { once: true });
        });
        this.message = el('span', { class: 'emap-note', role: 'status', style: 'margin:0' });
        const out = [
            el('p', { class: 'emap-note', text: this.drawing.note }),
            this.drawing.warning ? el('div', { class: 'emap-warning', style: 'max-width:1080px', text: this.drawing.warning }) : null,
            el('div', { class: 'owf-sld-form' }, FIELDS.map(field)),
            el('div', { class: 'owf-sld-bar' }, [
                button('Download PDF, all sheets', () => this._export('pdf'), { class: 'emap-primary' }), button('SVG of this sheet', () => this._export('svg')), button('PNG of this sheet', () => this._export('png')),
                this.message
            ]),
            el('div', { class: 'owf-sld-bar' }, [
                ...(this.drawing.plain ? [] : [checkField('Colours by voltage', this.options.coloured, option('coloured')),
                    checkField('Earthing switches, CTs, arresters', this.options.detailed, option('detailed'))]),
                selectField('Paper', [['auto', 'Smallest that is readable'], ...Object.keys(PAPER).map((k) => [k, k])], this.options.paper, option('paper'))
            ]),
            el('div', { class: 'owf-sld-bar' }, [this.tabs, el('span', { style: 'flex:1' }), button('−', () => this._zoom(0.8), { title: 'Smaller' }), button('Fit', () => this._zoom(0), { title: 'Whole width' }), button('+', () => this._zoom(1.25), { title: 'Larger' }),
                button('Full screen', () => this.view.requestFullscreen?.(), { title: 'Esc goes back' })]),
            this.view
        ];
        this._draw();
        return out.filter(Boolean);
    }

    _draw() {
        const { date, ...meta } = this.meta;
        void date;
        try { localStorage.setItem(this.drawing.store, JSON.stringify({ meta, options: this.options })); } catch (e) { /* the drawing works without it */ }
        try {
            this.sheets = this.drawing.sheets({ ...this.options, meta: this.meta });
        } catch (err) {
            console.error('Single line diagram', err);
            this.view.replaceChildren(el('p', { text: `The drawing could not be made: ${err.message}` }));
            return;
        }
        this.page = Math.min(this.page, this.sheets.length - 1);
        this.tabs.replaceChildren(...this.sheets.map((s, i) => el('button', { type: 'button', text: `${i + 1}. ${s.title} (${s.paper})`, 'aria-pressed': String(i === this.page), onclick: () => { this.page = i; this._draw(); } })));
        const svg = new DOMParser().parseFromString(sheetToSvg(this.sheets[this.page]), 'image/svg+xml').documentElement;
        svg.removeAttribute('height');
        svg.setAttribute('width', `${100 * this.zoom}%`);
        svg.setAttribute('role', 'img');
        this.view.replaceChildren(document.importNode(svg, true));
    }

    _zoom(factor) {
        const before = this.zoom;
        this.zoom = factor ? Math.min(6, Math.max(0.4, this.zoom * factor)) : 1;
        const [x, y] = [this.view.scrollLeft + this.view.clientWidth / 2, this.view.scrollTop + this.view.clientHeight / 2];
        this.view.firstChild?.setAttribute('width', `${100 * this.zoom}%`);
        this.view.scrollLeft = x * this.zoom / before - this.view.clientWidth / 2;
        this.view.scrollTop = y * this.zoom / before - this.view.clientHeight / 2;
    }

    async _export(kind) {
        const sheet = this.sheets?.[this.page];
        if (!sheet) return;
        const name = `${(this.meta.number || this.drawing.file || 'single-line-diagram').replace(/[^\w.-]+/g, '-')}${this.meta.revision ? `-rev-${this.meta.revision.replace(/[^\w.-]+/g, '-')}` : ''}`;
        try {
            this.message.textContent = 'Writing…';
            if (kind === 'pdf') save(`${name}.pdf`, await sheetsToPdf(this.sheets, { title: `${this.meta.project || this.drawing.title}: ${this.drawing.subject || 'single line diagram'}`, author: this.meta.drawn }), 'application/pdf');
            else if (kind === 'svg') save(`${name}-sheet-${sheet.index}.svg`, sheetToSvg(sheet), 'image/svg+xml');
            else save(`${name}-sheet-${sheet.index}.png`, await sheetToPng(sheet));
            this.message.textContent = 'Saved to your downloads.';
        } catch (err) {
            console.error('Single line diagram export', err);
            this.message.textContent = `The file could not be written: ${err.message}`;
        }
    }
}
