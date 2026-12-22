/**
 * Offshore Wind Farm Design: window with the site map and the input data. The server proposes the electrical system from
 * the turbines to the grid (owf_design_electrisim.py) and checks it against the grid code; the result is shown next to
 * the map, drawn as a network diagram and written as an Excel report.
 */
import ENV from '../config/environment.js?v=99cfb3065e';
import { MapEditor, NODE_TYPES as T, nodeDisplayName } from '../map/MapEditor.js?v=972af835ca';
import { cableStyle } from '../map/arrayCables.js?v=f816c635ca';
import { polygonAreaKm2, polylineLengthKm } from '../map/mapUtils.js?v=7cb8671de2';
import { el, downloadText, numberField, textField, selectField, checkField } from '../map/mapDom.js?v=7fcf2447d5';
import { showConfirmDialog } from '../utils/confirmDialog.js?v=1def426cc4';
import { ensureSubscriptionFunctions } from '../ensureSubscriptionFunctions.js?v=7aba60afee';
import { readNdjsonStream, isAbortError, describeRequestError } from '../utils/simulationProgressOverlay.js?v=520bed893f';
import { XLSX_MIME } from '../utils/xlsxWriter.js?v=45b2f93b1b';
import { CSS as MAP_CSS } from './MapEditorDialog.js?v=7f2c6b3ec0';
import {
    PQ_TO_UQ_TEMPLATE, UQ_GRID_CODE_TEMPLATES, getGridTemplateRequirementsMw, getUqGridTemplateRequirementsMw, listGridTemplates
} from './RPCDialog.js?v=b23f5eebed';
import {
    CUSTOM, STEPS, buildRequest, busCount, checkInputs, defaultSettings, designSignature, exampleSite, inputRows, mergeSettings, resultOverlay, siteSummary
} from '../owfDesign/designModel.js?v=64d83db997';
import { ROLES, groupShapes, readSiteFiles } from '../owfDesign/geoImport.js?v=9db545b842';
import { buildDesignWorkbook } from '../owfDesign/designReport.js?v=b90ed6363f';
import { CHART_CSS } from '../owfDesign/designCharts.js?v=327ee8420b';
import { RESULTS_CSS, ResultsPage } from '../owfDesign/ResultsPage.js?v=67b8abfd9d';
import { drawDesign } from '../owfDesign/designToModel.js?v=a1b3053b56';

const DRAFT_KEY = 'electrisim-owf-design-draft';
const FILE_KIND = 'electrisim-offshore-wind-design';
const ROUTE_COLORS = { sea: '#1565c0', land: '#795548', landfall: '#00838f', grid: '#c62828' };
const USES = [['sea', 'Submarine cable'], ['land', 'Land cable'], ['grid', 'Grid connection cable']];
const SHAPE_HINT = 'click the corners. Double-click, press Enter or click the first corner to close it.';
const HINTS = {
    select: 'Click an element to edit it. Ctrl or Shift and click selects more. Drag a marker to move it.',
    draw_area: `Wind farm area: ${SHAPE_HINT}`,
    draw_exclusion: `Exclusion zone: ${SHAPE_HINT}`,
    draw_corridor: `Cable corridor: ${SHAPE_HINT}`,
    draw_route: 'Cable route: click the points of the route. Double-click or press Enter to end it.'
};

const CSS = `
.owf .emap-side{width:430px}
.owf .owf-foot{border-top:1px solid #dde3e8;padding:10px 12px;flex-shrink:0}
.owf .owf-foot .emap-message{margin-top:0;max-height:120px;overflow:auto}
.owf .owf-foot .emap-message:empty{display:none}
.owf .owf-missing{margin:0 0 8px;padding-left:18px;font-size:12px;max-height:96px;overflow:auto}
.owf .owf-missing li{color:#8f1414}
.owf .owf-missing li.owf-soft{color:#52606d}
.owf .owf-many{border:0;margin:8px 0 0;padding:0;min-width:0}
.owf .owf-many legend{font-size:12px;color:#52606d;padding:0;margin-bottom:2px}
.owf .owf-many div{display:flex;flex-wrap:wrap;gap:2px 14px}
.owf .owf-many .emap-check{margin-top:2px}
.owf .owf-grid{display:grid;grid-template-columns:1fr 1fr;gap:0 10px;align-items:end}
.owf .owf-grid>.owf-wide{grid-column:1/-1}
.owf .owf-site{display:grid;grid-template-columns:1fr auto;gap:4px 8px;align-items:center;margin-top:6px}
.owf .owf-progress{height:4px;background:#e3e8ed;border-radius:2px;overflow:hidden;margin:6px 0}
.owf .owf-progress i{display:block;height:100%;width:30%;background:#1565c0;animation:owf-run 1.6s linear infinite}
@keyframes owf-run{from{transform:translateX(-100%)}to{transform:translateX(330%)}}
@media (prefers-reduced-motion:reduce){.owf .owf-progress i{animation:none;width:100%}}
@media (max-width:900px){.owf .emap-side{width:100%}}
`;

const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

function userEmail() {
    try { return JSON.parse(localStorage.getItem('user') || 'null')?.email || 'unknown@user.com'; } catch (e) { return 'unknown@user.com'; }
}

export class OffshoreWindDesignDialog {
    constructor(editorUi, graph) {
        this.ui = editorUi;
        this.graph = graph || editorUi?.editor?.graph;
        this.settings = defaultSettings();
        this.defaults = defaultSettings();
        this.result = null;         // { data, signature, inputs, stale }
        this.controller = null;
        this.open = new Set(['site', 'turbine', 'grid', 'code', 'options']);
    }

    show() {
        if (document.querySelector('.emap-overlay')) return;
        this._applyTemplate('pq', this.settings.code.template);
        this._applyTemplate('uq', this.settings.code.uq_template);
        this._build();
        document.body.append(this.overlay);
        this._keyHandler = (e) => this._key(e);
        document.addEventListener('keydown', this._keyHandler, true);
        try {
            this.map = new MapEditor('electrisim-owf-map').init();
        } catch (err) {
            console.error('Offshore Wind Farm Design: map', err);
            this._status('The map could not be opened. Reload the page and try again.');
            return;
        }
        this.map.on('change', () => this._changed());
        this.map.on('selection', (ids) => {
            this._renderSelection();
            if (ids.length) this._tab('selected');
        });
        this.map.on('mode', (mode) => this._modeChanged(mode));
        this.map.on('status', (text) => this._status(text));
        this.map.on('placed', (node) => this._status(`${node.name} placed.`));
        this._restoreDraft();
        this._renderForm();
        this._renderSelection();
        this._refresh();
        this._modeChanged('select');
        requestAnimationFrame(() => {
            if (!this.map) return;
            this.map.map.invalidateSize();
            this.map.fitView();
        });
    }

    // ---- window ----------------------------------------------------------------------------------------------

    _build() {
        const button = (text, onclick, attrs = {}) => el('button', { type: 'button', text, onclick, ...attrs });
        this.undoButton = button('Undo', () => this.map.undo(), { title: 'Undo (Ctrl+Z)' });
        this.redoButton = button('Redo', () => this.map.redo(), { title: 'Redo (Ctrl+Y)' });
        this.fileInput = el('input', { type: 'file', accept: '.json,application/json', style: 'display:none', onchange: (e) => this._openFile(e.target) });
        this.viewButtons = {
            map: button('Map', () => this._view('map'), { 'aria-pressed': 'true' }),
            results: button('Results', () => this._view('results'), { 'aria-pressed': 'false', disabled: true })
        };
        const head = el('div', { class: 'emap-head' }, [
            el('h2', { text: 'Offshore Wind Farm Design' }), this.viewButtons.map, this.viewButtons.results, el('span', { class: 'emap-sep' }),
            this.undoButton, this.redoButton, button('New', () => this._new()), button('Load example', () => this._example()),
            button('Open…', () => this.fileInput.click(), { title: 'Open a saved design (.json)' }), button('Save', () => this._save(), { title: 'Save the site, the input data and the result as a file' }),
            button('Import site data…', () => this._importDialog(), { title: 'Areas, corridors, turbines and connection points from GIS files' }),
            this.fileInput, el('span', { class: 'emap-gap' }), button('Close', () => this._close())
        ]);
        this.toolButtons = [];
        const tool = (text, title, mode, type) => {
            const b = button(text, () => { this._view('map'); this.map.setMode(mode, type); }, { title, 'aria-pressed': 'false' });
            this.toolButtons.push({ b, mode, type });
            return b;
        };
        const sep = () => el('span', { class: 'emap-sep' });
        this.tools = el('div', { class: 'emap-tools', role: 'toolbar', 'aria-label': 'Map tools' }, [
            tool('Select', 'Select, move and edit elements', 'select'), sep(),
            tool('Wind farm area', 'Draw an area and fill it with turbines', 'draw_area'),
            tool('Turbine', 'Place wind turbines one by one', 'add_node', T.OFFSHORE_WIND_TURBINE), sep(),
            tool('Landfall', 'Where the export cables come ashore', 'add_node', T.LANDFALL),
            tool('Onshore substation', 'Site of the onshore substation', 'add_node', T.ONSHORE_SUBSTATION),
            tool('Grid connection', 'Connection point at the substation of the grid operator', 'add_node', T.GRID_POINT), sep(),
            tool('Exclusion zone', 'Draw a zone without turbines and cables', 'draw_exclusion'),
            tool('Cable corridor', 'Draw an area the export cables must stay in', 'draw_corridor'),
            tool('Cable route', 'Draw the route of the export cables as a line', 'draw_route'),
            tool('Offshore substation', 'Fix the place of an offshore substation; without one the design places them', 'add_node', T.OFFSHORE_SUBSTATION), sep(),
            button('Fit view', () => this.map.fitView(), { title: 'Show the whole site' }),
            (this.deleteButton = button('Delete', () => this._delete(), { title: 'Delete the selected elements (Del)' }))
        ]);
        this.inputPanel = el('div', { class: 'emap-panel', role: 'tabpanel' });
        this.selectionPanel = el('div', { class: 'emap-panel', role: 'tabpanel' });
        this.tabs = {
            inputs: button('Input data', () => this._tab('inputs'), { role: 'tab' }),
            selected: button('Selected element', () => this._tab('selected'), { role: 'tab' })
        };
        this.missing = el('ul', { class: 'owf-missing' });
        this.runButton = button('Design the electrical system', () => this.run(), { class: 'emap-primary', style: 'flex:2' });
        this.stopButton = button('Stop', () => this.controller?.abort(), { style: 'display:none' });
        this.progress = el('div', { class: 'owf-progress', style: 'display:none' }, [el('i')]);
        this.message = el('div', { class: 'emap-message', role: 'status' });
        this.page = el('div', { class: 'owf-page', style: 'display:none' });
        this.results = new ResultsPage(this.page, { draw: () => this._draw(), excel: () => this._excel(), map: () => this._view('map') });
        this.statusText = el('span', { role: 'status' });
        this.countText = el('span');
        this.box = el('div', { class: 'emap owf', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Offshore Wind Farm Design', style: 'position:relative' }, [
            head, this.tools,
            el('div', { class: 'emap-main' }, [
                el('div', { class: 'emap-map' }, [el('div', { id: 'electrisim-owf-map', style: 'position:absolute;inset:0' }), this.page]),
                el('div', { class: 'emap-side' }, [
                    el('div', { class: 'emap-tabs', role: 'tablist' }, [this.tabs.inputs, this.tabs.selected]), this.inputPanel, this.selectionPanel,
                    el('div', { class: 'owf-foot' }, [this.missing, el('div', { class: 'emap-row', style: 'margin-top:0' }, [this.runButton, this.stopButton]), this.progress, this.message])
                ])
            ]),
            el('div', { class: 'emap-status' }, [this.statusText, this.countText])
        ]);
        this.overlay = el('div', { class: 'emap-overlay' }, [el('style', { text: MAP_CSS + CSS + CHART_CSS + RESULTS_CSS }), this.box]);
        this._tab('inputs');
    }

    _tab(name) {
        this.inputPanel.style.display = name === 'inputs' ? '' : 'none';
        this.selectionPanel.style.display = name === 'selected' ? '' : 'none';
        Object.entries(this.tabs).forEach(([key, b]) => b.setAttribute('aria-selected', String(key === name)));
    }

    _view(name) {
        if (name === 'results' && !this.result) return;
        this.page.style.display = name === 'results' ? '' : 'none';
        this.tools.style.display = name === 'results' ? 'none' : '';
        Object.entries(this.viewButtons).forEach(([key, b]) => b.setAttribute('aria-pressed', String(key === name)));
        if (name === 'map') this.map?.map.invalidateSize();
    }

    _status(text) {
        this.statusText.textContent = text;
    }

    _say(text, kind = '') {
        this.message.textContent = text;
        this.message.className = 'emap-message' + (kind ? ` emap-${kind}` : '');
    }

    _modeChanged(mode) {
        const type = this.map.nodeType;
        this.toolButtons.forEach((t) => t.b.setAttribute('aria-pressed', String(t.mode === mode && (!t.type || t.type === type))));
        this._status(HINTS[mode] || `Click the map to place: ${nodeDisplayName(type)}. Esc goes back.`);
    }

    _key(e) {
        if (!this.map || (e.target !== document.body && !this.overlay.contains(e.target))) return;
        if (document.querySelector('.emap-overlay ~ div [role=dialog], .emap-overlay ~ div [role=alertdialog]')) return;
        e.stopPropagation(); // the diagram behind has the same shortcuts
        if (this.pop) {
            if (e.key === 'Escape') this._closePop();
            return;
        }
        if (e.target.matches && e.target.matches('input, textarea, select')) {
            if (e.key === 'Escape') e.target.blur();
            return;
        }
        const ctrl = e.ctrlKey || e.metaKey;
        const key = e.key.toLowerCase();
        const onMap = this.page.style.display === 'none';
        let used = true;
        if (ctrl && key === 's') this._save();
        else if (!onMap) used = false;
        else if (e.key === 'Escape') this.map.cancel();
        else if (e.key === 'Delete' || e.key === 'Backspace') this._delete();
        else if (e.key === 'Enter' && !e.target.closest?.('button, a, summary, tr')) this.map.finishShape();
        else if (ctrl && (key === 'y' || (key === 'z' && e.shiftKey))) this.map.redo();
        else if (ctrl && key === 'z') this.map.undo();
        else used = false;
        if (used) e.preventDefault();
    }

    _delete() {
        const n = this.map.deleteSelected();
        if (n) this._status(`Deleted ${count(n, 'element')}. Undo brings them back.`);
    }

    // ---- input data ---------------------------------------------------------------------------------------------

    _codeName() {
        const { template } = this.settings.code;
        return template === CUSTOM ? 'User-defined' : (listGridTemplates().find((t) => t.key === template) || {}).name || template;
    }

    _applyTemplate(kind, key) {
        const { code } = this.settings;
        code[kind === 'pq' ? 'template' : 'uq_template'] = key;
        if (key === CUSTOM) return;
        code[kind] = kind === 'pq' ? getGridTemplateRequirementsMw(key, 1).map((r) => [r.p, r.qMin, r.qMax])
            : getUqGridTemplateRequirementsMw(key, 1).map((r) => [r.u, r.qMin, r.qMax]);
    }

    _set(step, key, value) {
        this.settings[step][key] = value;
        this._changed();
    }

    _field(step, f) {
        const value = this.settings[step.id][f.key];
        const set = (v) => this._set(step.id, f.key, v);
        if (f.many) {
            const box = el('fieldset', { class: 'owf-many owf-wide', title: f.title }, [el('legend', { text: f.label + (this.defaults[step.id][f.key].length ? '' : ', chosen automatically if none is ticked') }), el('div', {}, f.options.map(([v, label]) =>
                checkField(label, value.includes(v), (on) => {
                    const chosen = new Set(this.settings[step.id][f.key]);
                    if (on) chosen.add(v); else chosen.delete(v);
                    set(f.options.map((o) => o[0]).filter((x) => chosen.has(x)));
                })))]);
            return box;
        }
        if (f.flag) return checkField(f.label, value, set, f.title);
        if (f.options) return selectField(f.label, f.options, value, set);
        return numberField(f.label, value, f.unit, f.attrs, set);
    }

    _group(id, title, children) {
        const box = el('details', { class: 'emap-group' }, [el('summary', { text: title }), ...children]);
        box.open = this.open.has(id);
        box.addEventListener('toggle', () => { if (box.open) this.open.add(id); else this.open.delete(id); });
        return box;
    }

    /** Table of numbers with rows to add and remove. */
    _numberTable(head, rows, onChange, blank) {
        const holder = el('div');
        const draw = () => {
            holder.replaceChildren(el('table', { class: 'emap-table' }, [
                el('thead', {}, [el('tr', {}, [...head, ''].map((h) => el('th', { text: h })))]),
                el('tbody', {}, rows.map((r, i) => el('tr', {}, [
                    ...r.map((v, k) => el('td', {}, [el('input', { type: 'number', step: 'any', class: 'emap-small', style: 'width:92px', value: Number.isFinite(v) ? v : '', 'aria-label': `${head[k]}, row ${i + 1}`,
                        onchange: (e) => { rows[i][k] = e.target.value === '' ? NaN : Number(e.target.value); onChange(rows); } })])),
                    el('td', {}, [el('button', { type: 'button', class: 'emap-x', text: '×', title: 'Remove this row', onclick: () => { rows.splice(i, 1); onChange(rows); draw(); } })])
                ])))
            ]), el('button', { type: 'button', text: 'Add row', onclick: () => { rows.push(rows.length ? [...rows[rows.length - 1]] : [...blank]); onChange(rows); draw(); } }));
        };
        draw();
        return holder;
    }

    _renderForm() {
        const { settings } = this;
        this.siteBox = el('div');
        const groups = [this._group('site', 'Site', [this.siteBox])];
        STEPS.forEach((step) => {
            const fields = el('div', { class: 'owf-grid' }, step.fields.map((f) => this._field(step, f)));
            const parts = [step.note ? el('p', { class: 'emap-note', text: step.note }) : null];
            if (step.id === 'code') parts.push(...this._codeFields(fields));
            else parts.push(fields);
            if (step.id === 'turbine') {
                parts.push(el('h4', { text: 'Reactive capability of one turbine' }),
                    el('p', { class: 'emap-note', text: 'Optional. Without a table: ±0.215 of the rated power below 10 % output, ±0.45 at half and ±0.43 at full output, as a typical converter.' }),
                    this._numberTable(['P (MW)', 'Q min (Mvar)', 'Q max (Mvar)'], settings.turbine.q_curve, () => this._changed(), [0, 0, 0]));
            }
            if (step.id === 'costs') {
                parts.push(el('button', { type: 'button', class: 'emap-wide', text: 'Back to the default costs', onclick: () => {
                    settings.costs = defaultSettings().costs;
                    this._renderForm();
                    this._changed();
                } }));
            }
            groups.push(this._group(step.id, step.title, parts));
        });
        const at = this.inputPanel.scrollTop;
        this.inputPanel.replaceChildren(...groups);
        this.inputPanel.scrollTop = at;
        this._renderSite();
    }

    _codeFields(fields) {
        const { code } = this.settings;
        const custom = [CUSTOM, 'User-defined'];
        const table = (kind, head) => this._numberTable(head, code[kind], () => {
            const key = kind === 'pq' ? 'template' : 'uq_template';
            if (code[key] !== CUSTOM) {
                code[key] = CUSTOM;
                selects[kind].querySelector('select').value = CUSTOM;
            }
            this._changed();
        }, [1, -0.33, 0.33]);
        const selects = {
            pq: selectField('P-Q requirement', [...listGridTemplates().map((t) => [t.key, t.name]), custom], code.template, (v) => {
                this._applyTemplate('pq', v);
                if (v !== CUSTOM && PQ_TO_UQ_TEMPLATE[v]) this._applyTemplate('uq', PQ_TO_UQ_TEMPLATE[v]);
                this._renderForm();
                this._changed();
            }),
            uq: selectField('U-Q requirement', [...Object.entries(UQ_GRID_CODE_TEMPLATES).filter(([, t]) => t.rows?.length).map(([k, t]) => [k, t.name]), custom], code.uq_template, (v) => {
                this._applyTemplate('uq', v);
                this._renderForm();
                this._changed();
            })
        };
        return [selects.pq, table('pq', ['P (pu)', 'Q min (pu)', 'Q max (pu)']), selects.uq, table('uq', ['U (pu)', 'Q min (pu)', 'Q max (pu)']),
            el('p', { class: 'emap-note', text: 'In per unit of the installed power, at the grid connection point; Q above zero is supplied to the grid. Compare the rows with the grid code that applies to you.' }), fields];
    }

    _renderSite() {
        if (!this.siteBox || !this.map) return;
        const data = this.map.getData();
        const s = siteSummary(data);
        const place = (node) => (node ? `${node.lat.toFixed(4)}°, ${node.lng.toFixed(4)}°` : 'not placed');
        const row = (label, value) => [el('span', { text: label }), el('b', { text: value })];
        const { lengths } = this.settings;
        const length = (key, label) => numberField(label, lengths[key], 'km', { min: 0, max: 600, placeholder: 'from the map' }, (v) => this._set('lengths', key, v));
        this.siteBox.replaceChildren(
            el('p', { class: 'emap-note', text: 'Draw the site with the tools above the map or import GIS files. Then place the grid connection point.' }),
            el('div', { class: 'owf-site' }, [
                ...row('Wind turbines', s.turbines.length ? `${s.turbines.length} (${Number((s.turbines.length * this.settings.turbine.p_mw).toFixed(1))} MW)` : 'none'),
                ...row('Landfall', place(s.landfall)), ...row('Onshore substation', place(s.onshore)), ...row('Grid connection point', place(s.grid)),
                ...row('Offshore substations', s.substations.length ? `${s.substations.length} on the map` : 'placed by the design'),
                ...row('Exclusion zones, corridors', `${(data.exclusions || []).length}, ${(data.corridors || []).length}`)
            ]),
            el('div', { class: 'emap-row' }, [el('button', { type: 'button', text: 'Import site data…', onclick: () => this._importDialog() })]),
            el('h4', { text: 'Known cable lengths' }),
            el('p', { class: 'emap-note', text: 'Optional. They replace the lengths measured on the map, for each circuit.' }),
            el('div', { class: 'emap-row' }, [length('sea_km', 'At sea'), length('land_km', 'On land'), length('grid_km', 'To the grid')])
        );
    }

    // ---- selected element --------------------------------------------------------------------------------------------

    _renderSelection() {
        const panel = this.selectionPanel;
        const { map } = this;
        if (!map) return;
        this.deleteButton.disabled = !map.selection.size;
        panel.replaceChildren();
        const ids = [...map.selection];
        const remove = el('button', { type: 'button', class: 'emap-wide', text: 'Delete', onclick: () => this._delete() });
        if (!ids.length) {
            panel.append(el('p', { class: 'emap-note', text: 'Click an element, an area or a corridor on the map to see and change its data.' }));
            return;
        }
        if (ids.length > 1) {
            panel.append(el('h3', { text: `${ids.length} elements selected` }), remove);
            return;
        }
        const [id] = ids;
        const node = map.nodes.get(id);
        const named = (item) => textField('Name', item.name, (v) => { if (v) map.update(id, { name: v }); else this._renderSelection(); });
        if (node) {
            const set = (key) => (v) => map.update(id, { [key]: v });
            panel.append(el('h3', { text: nodeDisplayName(node.type) }), named(node), el('div', { class: 'emap-row' }, [
                numberField('Latitude', Number(node.lat.toFixed(7)), '°', { min: -84, max: 84 }, set('lat')),
                numberField('Longitude', Number(node.lng.toFixed(7)), '°', { min: -180, max: 180 }, set('lng'))]));
            if (node.type === T.OFFSHORE_WIND_TURBINE) panel.append(el('p', { class: 'emap-note', text: 'All turbines have the rated power of the input data.' }));
            panel.append(remove);
            return;
        }
        const shape = map.shapeOf(id);
        if (!shape) return;
        if (map.corridors.has(id)) {
            const line = shape.kind === 'line';
            panel.append(el('h3', { text: line ? 'Cable route' : 'Cable corridor' }), named(shape),
                selectField('Used by', USES, shape.use || 'sea', (v) => map.update(id, { use: v })),
                el('p', { text: line ? `${polylineLengthKm(shape.coords).toFixed(1)} km. The cables follow this line.` : `${polygonAreaKm2(shape.coords).toFixed(1)} km². The cables stay inside where it can be reached.` }), remove);
            return;
        }
        const zone = map.exclusions.has(id);
        panel.append(el('h3', { text: zone ? 'Exclusion zone' : 'Wind farm area' }), named(shape),
            el('p', { text: `${polygonAreaKm2(shape.coords).toFixed(1)} km². Drag the white squares to move the corners.` }));
        if (zone) panel.append(el('p', { class: 'emap-note', text: 'Array and export cables go around it, and no turbine is placed in it.' }));
        else panel.append(...this._placement(id, shape));
        panel.append(remove);
    }

    _placement(id, shape) {
        const { map } = this;
        const o = { count: shape.turbineCount || 40, minDistKm: shape.minDistanceKm || 1.3, angleDeg: shape.angleDeg || 0, staggered: !!shape.staggered };
        const placed = [...map.nodes.values()].filter((n) => n.area_id === id).length;
        return [el('h4', { text: 'Turbines' }),
            el('div', { class: 'emap-row' }, [numberField('Number', o.count, '', { min: 1, max: 400, step: 1 }, (v) => { o.count = v; }),
                numberField('Spacing, at least', o.minDistKm, 'km', { min: 0.2, max: 20 }, (v) => { o.minDistKm = v; }),
                numberField('Row direction', o.angleDeg, '°', { min: -180, max: 180, title: 'Clockwise from east' }, (v) => { o.angleDeg = v; })]),
            checkField('Staggered rows', o.staggered, (v) => { o.staggered = v; }),
            el('button', { type: 'button', class: 'emap-primary emap-wide', text: placed ? `Replace the ${placed} turbines of this area` : 'Place turbines', onclick: () => {
                const { placed: n } = map.placeTurbinesInArea(id, { ...o, p_mw: this.settings.turbine.p_mw });
                this._renderSelection();
                this._status(n < o.count ? `Only ${n} of ${o.count} turbines fit with ${o.minDistKm} km spacing.` : `Placed ${n} turbines.`);
            } })];
    }

    // ---- changes, draft and files ------------------------------------------------------------------------------------------

    _changed() {
        this._refresh();
        if (!this.selectionPanel.contains(document.activeElement)) this._renderSelection();
        if (!this.siteBox?.contains(document.activeElement)) this._renderSite();
        clearTimeout(this._draftTimer);
        this._draftTimer = setTimeout(() => this._keepDraft(), 500);
    }

    _refresh() {
        const { map } = this;
        if (!map) return;
        const data = map.getData();
        const { errors, notes } = checkInputs(data, this.settings);
        const running = !!this.controller;
        const empty = !data.nodes.length && !(data.areas || []).length;
        this.missing.replaceChildren(...(running ? [] : empty ? [el('li', { class: 'owf-soft', text: 'Start with "Wind farm area", "Import site data…" or "Load example".' })]
            : [...errors.map((t) => el('li', { text: t })), ...(errors.length ? [] : notes.map((t) => el('li', { class: 'owf-soft', text: t })))]));
        this.runButton.disabled = running || errors.length > 0;
        this.runButton.textContent = running ? 'Designing…' : this.result ? 'Design again' : 'Design the electrical system';
        this.stopButton.style.display = running ? '' : 'none';
        this.progress.style.display = running ? '' : 'none';
        this.undoButton.disabled = !map.canUndo();
        this.redoButton.disabled = !map.canRedo();
        this.deleteButton.disabled = !map.selection.size;
        this.viewButtons.results.disabled = !this.result;
        const s = siteSummary(data);
        this.countText.textContent = `${count(s.turbines.length, 'turbine')}, ${Number((s.turbines.length * this.settings.turbine.p_mw).toFixed(1))} MW`;
        if (this.result) {
            const stale = designSignature(data, this.settings) !== this.result.signature;
            if (stale !== this.result.stale) {
                this.result.stale = stale;
                this.results.show(this.result.data, stale);
                this._overlayLines();
            }
        }
    }

    /** The design on the map: array cables by type, the routes of the export cables, and the offshore substations. */
    _overlayLines() {
        if (!this.result || this.result.stale) {
            this.map.showOverlay([]);
            return;
        }
        const o = resultOverlay(this.result.data, this.map.getData());
        const own = new Set(siteSummary(this.map.getData()).substations.map((s) => s.id));
        this.map.showOverlay([
            ...o.array.map((a) => ({ ...a, ...cableStyle({ cable_type: 'x', type_rank: a.rank, normally_open: a.open }) })),
            ...o.routes.map((r) => ({ ...r, color: ROUTE_COLORS[r.use] || '#333', weight: 5 })),
            ...o.stations.filter((s) => !own.has(s.id)).map((s) => ({ coords: [[s.lat, s.lng]], color: '#6a1b9a', tooltip: `${s.name}: proposed offshore substation, ${Math.round(s.mw)} MW` }))
        ]);
    }

    _document(withResult) {
        return {
            kind: FILE_KIND, version: 1, savedAt: new Date().toISOString(), map: this.map.getData(), settings: this.settings,
            ...(withResult && this.result && !this.result.stale ? { result: this.result.data } : {})
        };
    }

    _keepDraft() {
        if (!this.map) return;
        try {
            localStorage.setItem(DRAFT_KEY, JSON.stringify(this._document(false)));
        } catch (e) {
            if (!this._draftFailed) this._status('This browser cannot keep the design for the next time. Save it as a file.');
            this._draftFailed = true;
        }
    }

    _restoreDraft() {
        try {
            const doc = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
            if (doc?.kind !== FILE_KIND) return;
            this._load(doc);
            this.map._undo = []; // opening the window is not a step to undo
        } catch (e) { console.warn('Offshore Wind Farm Design: stored design not readable', e); }
    }

    _load(doc) {
        const list = (v) => (Array.isArray(v) ? v : []);
        const place = (p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]);
        const shape = (least) => (a) => a && list(a.coords).length >= (a.kind === 'line' ? 2 : least) && a.coords.every(place);
        const m = doc.map || {};
        const types = new Set([T.OFFSHORE_WIND_TURBINE, T.OFFSHORE_SUBSTATION, T.LANDFALL, T.ONSHORE_SUBSTATION, T.GRID_POINT]);
        const nodes = list(m.nodes).filter((n) => n && types.has(n.type) && Number.isFinite(n.lat) && Number.isFinite(n.lng));
        this.controller?.abort();
        this.result = null;
        this.settings = mergeSettings(doc.settings);
        const { code } = this.settings;
        if (code.pq.length < 2) this._applyTemplate('pq', listGridTemplates().some((t) => t.key === code.template) ? code.template : 'entsoe_ppm_inner');
        if (code.uq.length < 2) this._applyTemplate('uq', UQ_GRID_CODE_TEMPLATES[code.uq_template] ? code.uq_template : 'entsoe_ppm_uq_inner');
        this.map.showOverlay([]);
        this.map.loadData({ nodes, cables: [], areas: list(m.areas).filter(shape(3)), exclusions: list(m.exclusions).filter(shape(3)), corridors: list(m.corridors).filter(shape(3)) });
        this._renderForm();
        this._view('map');
        this._say('');
        if (doc.result?.summary && doc.result.network && doc.result.design) this._setResult(doc.result, designSignature(this.map.getData(), this.settings), inputRows(this.map.getData(), this.settings, this._codeName()));
        this._refresh();
        this.map.fitView();
    }

    async _replaceOk(title) {
        const data = this.map.getData();
        if (!data.nodes.length && !(data.areas || []).length) return true;
        return await showConfirmDialog({ title, message: 'The site on the map and the input data are replaced. Save them first if you want to keep them.', confirmLabel: 'Replace' }) && !!this.map;
    }

    async _new() {
        if (await this._replaceOk('Start a new design?')) this._load({});
    }

    async _example() {
        if (!await this._replaceOk('Load the example?')) return;
        this._load({ map: exampleSite() });
        this._status('Example: 40 turbines of 15 MW, an anchorage in the way of the export cables, a landfall and an onshore substation.');
    }

    _save() {
        downloadText(`offshore-wind-design-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(this._document(true)), 'application/json');
    }

    async _openFile(input) {
        const file = input.files?.[0];
        input.value = '';
        if (!file) return;
        try {
            const doc = JSON.parse(await file.text());
            if (!this.map) return;
            if (doc?.kind !== FILE_KIND) throw new Error('it is not a saved offshore wind farm design. Use "Import site data…" for GIS files');
            this._load(doc);
            this._status(`Opened ${file.name}.`);
        } catch (err) {
            this._status(`${file.name} cannot be opened: ${err instanceof SyntaxError ? 'it is not a design file' : err.message}.`);
        }
    }

    // ---- import of site data --------------------------------------------------------------------------------------------------

    _closePop() {
        this.pop?.remove();
        this.pop = null;
    }

    _importDialog() {
        this._closePop();
        this._view('map');
        const state = { groups: [], replace: false, utmZone: '', south: false, files: [] };
        const report = el('div', { class: 'emap-message' });
        const list = el('div', { style: 'max-height:330px;overflow:auto' });
        const add = el('button', { type: 'button', class: 'emap-primary', text: 'Import', disabled: true });
        const read = async () => {
            if (!state.files.length) return;
            report.className = 'emap-message';
            report.textContent = 'Reading…';
            try {
                const files = await Promise.all(state.files.map(async (f) => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) })));
                const { shapes, notes } = await readSiteFiles(files, { utmZone: state.utmZone || undefined, south: state.south });
                state.groups = groupShapes(shapes);
                report.textContent = [shapes.length ? `${count(shapes.length, 'shape')} found. Check what each one is.` : 'No shapes were found.', ...notes.slice(0, 4)].join(' ');
            } catch (err) {
                state.groups = [];
                report.className = 'emap-message emap-error';
                report.textContent = err.message;
            }
            list.replaceChildren(state.groups.length ? el('table', { class: 'emap-table' }, [
                el('thead', {}, [el('tr', {}, ['Shape', 'Data', 'Import as'].map((h) => el('th', { text: h })))]),
                el('tbody', {}, state.groups.map((g) => {
                    const select = el('select', { 'aria-label': `Import ${g.title} as`, onchange: (e) => { g.role = e.target.value; } },
                        Object.entries(ROLES).filter(([, r]) => r[1].includes(g.kind)).map(([v, r]) => el('option', { value: v, text: r[0] })));
                    select.value = g.role;
                    return el('tr', {}, [el('td', { text: g.title }), el('td', { text: g.detail }), el('td', {}, [select])]);
                }))
            ]) : '');
            add.disabled = !state.groups.length;
        };
        const file = el('input', { type: 'file', multiple: '', accept: '.geojson,.json,.kml,.kmz,.zip,.shp,.prj,.dbf,.csv,.txt,.tsv', style: 'display:none', onchange: (e) => { state.files = [...e.target.files]; read(); } });
        add.addEventListener('click', () => {
            const text = this._addShapes(state.groups, state.replace);
            this._closePop();
            this.map.fitView();
            this._status(text);
        });
        const drop = el('div', { class: 'emap-row', style: 'border:1px dashed #9fb0bf;border-radius:6px;padding:14px' }, [
            el('button', { type: 'button', text: 'Choose files…', onclick: () => file.click() }), el('span', { text: 'or drop them here', style: 'flex:2' }), file]);
        drop.addEventListener('dragover', (e) => e.preventDefault());
        drop.addEventListener('drop', (e) => { e.preventDefault(); state.files = [...e.dataTransfer.files]; read(); });
        this.pop = el('div', { class: 'emap-pop' }, [el('div', { role: 'dialog', 'aria-label': 'Import site data', style: 'width:min(680px,92%)' }, [
            el('h3', { text: 'Import site data' }),
            el('p', { class: 'emap-note', text: 'GeoJSON, KML, KMZ, shapefile (zipped, or .shp with .prj and .dbf) or a coordinate list (CSV: name, lat, lon). Coordinates in WGS 84 or UTM. The files are read in your browser.' }),
            drop,
            el('div', { class: 'emap-row' }, [numberField('UTM zone, for a list without one', '', '', { min: 1, max: 60, step: 1, placeholder: 'e.g. 33' }, (v) => { state.utmZone = v; read(); }),
                checkField('Southern hemisphere', false, (v) => { state.south = v; read(); })]),
            report, list, checkField('Replace the site on the map', false, (v) => { state.replace = v; }),
            el('div', { class: 'emap-row' }, [el('button', { type: 'button', text: 'Cancel', onclick: () => this._closePop() }), add])
        ])]);
        this.box.append(this.pop);
    }

    _addShapes(groups, replace) {
        const { map } = this;
        const nodeTypes = { turbines: T.OFFSHORE_WIND_TURBINE, substations: T.OFFSHORE_SUBSTATION, landfall: T.LANDFALL, onshore: T.ONSHORE_SUBSTATION, grid: T.GRID_POINT };
        const single = new Set(['landfall', 'onshore', 'grid']);
        let added = 0;
        const doubled = [];
        map.transact(() => {
            if (replace) map._removeAll();
            groups.filter((g) => g.role !== 'skip').forEach((g) => g.shapes.forEach((s, i) => {
                if (nodeTypes[g.role]) {
                    const type = nodeTypes[g.role];
                    if (single.has(g.role)) {
                        if (i) { doubled.push(ROLES[g.role][0]); return; }
                        [...map.nodes.values()].filter((n) => n.type === type).forEach((n) => map._dropNode(n.id));
                    }
                    map.addNode({ type, lat: s.coords[0][0], lng: s.coords[0][1], name: s.name || undefined, ...(type === T.OFFSHORE_WIND_TURBINE ? { vn_kv: 66, p_mw: this.settings.turbine.p_mw } : {}) });
                } else if (g.role === 'area') map._insertShape({ coords: s.coords, name: s.name || undefined }, 'areas');
                else if (g.role === 'exclusion') map._insertShape({ coords: s.coords, name: s.name || undefined }, 'exclusions');
                else map._insertShape({ coords: s.coords, name: s.name || undefined, kind: s.kind === 'line' ? 'line' : 'area', use: g.role.replace('corridor_', '') }, 'corridors');
                added++;
            }));
        });
        return `Imported ${count(added, 'shape')}.` + (doubled.length ? ` Only the first point was used for: ${[...new Set(doubled)].join(', ')}.` : '');
    }

    // ---- the run -------------------------------------------------------------------------------------------------------------------

    async _allowed(buses) {
        await ensureSubscriptionFunctions();
        const ok = window.checkSubscriptionStatus ? await window.checkSubscriptionStatus({ busCount: buses }) : false;
        if (!ok) {
            if (window.showSubscriptionModal) window.showSubscriptionModal();
            else this._say('A subscription is needed for a network of this size.', 'error');
        }
        return ok;
    }

    async run() {
        if (this.controller || !this.map) return;
        const data = this.map.getData();
        if (checkInputs(data, this.settings).errors.length) return;
        const request = buildRequest(data, this.settings, this._codeName());
        const signature = designSignature(data, this.settings);
        const inputs = inputRows(data, this.settings, this._codeName());
        const controller = new AbortController();
        this.controller = controller;
        this._refresh();
        this._say('Sending the site…');
        const started = Date.now();
        let step = '';
        const clock = setInterval(() => {
            const t = Math.round((Date.now() - started) / 1000);
            if (step) this._say(`${step} (${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')})`);
        }, 1000);
        try {
            if (!await this._allowed(busCount(data))) {
                this._say('');
                return;
            }
            const response = await fetch((window.ENV?.backendUrl || ENV.backendUrl) + '/', {
                mode: 'cors', method: 'POST',
                headers: { 'Content-Type': 'application/json', Accept: 'application/x-ndjson, application/json' },
                body: JSON.stringify({ owf_design_params: { ...request, user_email: userEmail() } }),
                signal: controller.signal
            });
            const kind = (response.headers.get('Content-Type') || '').toLowerCase();
            if (!response.ok || !kind.includes('ndjson')) {
                let own = '';
                try { own = JSON.parse(await response.text()).error; } catch (e) { /* not JSON */ }
                throw new Error(own || 'The calculation server does not offer this study yet.');
            }
            const result = await readNdjsonStream(response, { onProgress: (m) => { step = m; this._say(m); } });
            if (!result) throw new Error('The study returned no result.');
            if (!this.map || this.controller !== controller) return;
            step = '';
            this._setResult(result, signature, inputs);
            this._say(`Finished in ${Math.round((Date.now() - started) / 1000)} s.`);
            this._view('results');
        } catch (error) {
            step = '';
            if (!this.map) return;
            const stopped = isAbortError(error) || controller.signal.aborted;
            this._say(stopped ? 'Stopped.' : describeRequestError(error), stopped ? '' : 'error');
        } finally {
            clearInterval(clock);
            if (this.controller === controller) this.controller = null;
            this._refresh();
        }
    }

    _setResult(data, signature, inputs) {
        this.result = { data, signature, inputs, stale: false };
        this.results.show(data, false);
        this._overlayLines();
    }

    // ---- diagram and report -----------------------------------------------------------------------------------------------------------

    async _draw() {
        const { graph } = this;
        if (!graph || !this.result) return;
        const model = graph.getModel();
        const parent = graph.getDefaultParent();
        const bounds = model.getChildCount(parent) ? graph.getBoundingBoxFromGeometry?.(model.getChildren(parent), true) : null;
        if (model.getChildCount(parent) && !await showConfirmDialog({
            title: 'Add to this diagram?', message: 'The diagram already has elements. The wind farm is drawn below them, and a study then covers both networks. Open a new diagram first to keep them apart.',
            confirmLabel: 'Draw below', cancelLabel: 'Back to the results'
        })) return;
        if (!this.map) return;
        const { network } = this.result.data;
        try {
            drawDesign(graph, network, { x: 100, y: bounds ? bounds.y + bounds.height + 300 : 100 });
        } catch (err) {
            console.error('Offshore Wind Farm Design: diagram', err);
            this._status(`The diagram could not be drawn: ${err.message}`);
            this._say(`The diagram could not be drawn: ${err.message}`, 'error');
            return;
        }
        this._close();
        this.ui?.actions?.get('fitWindow')?.funct?.();
    }

    async _excel() {
        try {
            const book = buildDesignWorkbook(this.result.data, this.result.inputs);
            const a = el('a', { href: URL.createObjectURL(new Blob([await book.bytes()], { type: XLSX_MIME })), download: `offshore-wind-design-${new Date().toISOString().slice(0, 10)}.xlsx` });
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 2000);
        } catch (err) {
            console.error('Offshore Wind Farm Design: report', err);
            this._say(`The report could not be written: ${err.message}`, 'error');
        }
    }

    _close() {
        clearTimeout(this._draftTimer);
        this._keepDraft();
        const { controller } = this;
        document.removeEventListener('keydown', this._keyHandler, true);
        this.map?.destroy();
        this.map = null;
        controller?.abort();
        this.overlay?.remove();
    }
}
