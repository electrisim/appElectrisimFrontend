/**
 * Microgrid Design: window with a commune of Poland on the map and the input data. The server sizes solar farms, battery and
 * other sources so that the commune balances itself behind one connection point, and calculates what the customers pay
 * (microgrid_design_electrisim.py). The result is shown next to the map, drawn as a network diagram and written as Excel report.
 */
import ENV from '../config/environment.js?v=d8318d17a9';
import { el, checkField, downloadText, numberField, selectField, textField } from '../map/mapDom.js?v=f81fa3089c';
import { showConfirmDialog } from '../utils/confirmDialog.js?v=f83f7cac6d';
import { ensureSubscriptionFunctions } from '../ensureSubscriptionFunctions.js?v=99777c1f1a';
import { readNdjsonStream, isAbortError, describeRequestError } from '../utils/simulationProgressOverlay.js?v=da74fa9ffa';
import { XLSX_MIME } from '../utils/xlsxWriter.js?v=ef7f379497';
import { parkOverlayForCanvas } from '../utils/dialogStyles.js?v=c6070de861';
import { CSS as MAP_CSS } from './MapEditorDialog.js?v=d5af491f87';
import { RESIZE_CSS, sidebarGrip } from '../map/sidebarResize.js?v=56fec4072b';
import { CHART_CSS } from '../owfDesign/designCharts.js?v=0c9770cf65';
import { RESULTS_CSS } from '../owfDesign/ResultsPage.js?v=501e102168';
import { PROGRESS_CSS, DesignProgress } from '../owfDesign/DesignProgress.js?v=c059db5e33';
import { drawPlan, drawnCells, size } from '../owfDesign/designToModel.js?v=fa13bfccee';
import { SOURCES, communeDetails, communeList, where } from '../microgrid/communeData.js?v=0e0777cfba';
import { CommunePicker, PICKER_CSS } from '../microgrid/CommunePicker.js?v=b1ea939c3f';
import { COLORS, MAP_EXTRA_CSS, MicrogridMap } from '../microgrid/MicrogridMap.js?v=9e20479e19';
import { MG_RESULTS_CSS, MicrogridResults } from '../microgrid/ResultsPage.js?v=232cdf9c41';
import { buildWorkbook } from '../microgrid/designReport.js?v=9e404d3441';
import { layoutMicrogrid } from '../microgrid/networkLayout.js?v=eec9969d15';
import {
    EXAMPLE_ID, GROUPS, buildRequest, busCount, checkInputs, communeSettings, defaultSettings, demandGwh, exampleSettings, g, inputRows, mergeSettings, readSeries, signature, siteHa, usedSites
} from '../microgrid/designModel.js?v=0e0d2b76e5';

const DRAFT_KEY = 'electrisim-microgrid-design-draft';
const FILE_KIND = 'electrisim-microgrid-design';
const MARK = 'microgrid_design';

const CSS = `
.mg .emap-side{width:430px}
.mg .mg-foot{border-top:1px solid #dde3e8;padding:10px 12px;flex-shrink:0}
.mg .mg-foot .emap-message{margin-top:0;max-height:120px;overflow:auto}
.mg .mg-foot .emap-message:empty{display:none}
.mg .mg-missing{margin:0 0 8px;padding-left:18px;font-size:12px;max-height:110px;overflow:auto}
.mg .mg-missing li{color:#8f1414}
.mg .mg-missing li.mg-soft{color:#52606d}
.mg .mg-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:0 10px;align-items:end}
.mg .mg-grid>.mg-wide{grid-column:1/-1}
.mg .mg-facts{display:grid;grid-template-columns:auto 1fr;gap:4px 12px;margin:6px 0}
.mg .mg-facts span{color:#52606d}
.mg .mg-total{background:#eef5fc;border-radius:6px;padding:7px 10px;margin:8px 0 0}
.mg .mg-site{display:grid;grid-template-columns:auto 1fr auto auto;gap:6px;align-items:center;padding:3px 0;border-bottom:1px solid #edf1f4}
.mg .mg-site.mg-now{background:#fff3e0}
.mg .mg-legend{position:absolute;left:10px;bottom:34px;z-index:1000;background:rgba(255,255,255,.93);border-radius:5px;box-shadow:0 1px 5px rgba(0,0,0,.35);padding:7px 10px;font-size:12px;pointer-events:none}
.mg .mg-legend div{display:flex;align-items:center;gap:7px;line-height:1.55}
.mg .mg-legend i{width:12px;height:12px;border-radius:50%;flex:none}
.mg .mg-legend i.mg-square{border-radius:2px}
@media (max-width:900px){.mg .emap-side{width:100%}.mg .mg-legend{display:none}}
`;

function userEmail() {
    try { return JSON.parse(localStorage.getItem('user') || 'null')?.email || 'unknown@user.com'; } catch (e) { return 'unknown@user.com'; }
}

/** The window that waits behind the diagram ("Back to the microgrid design"). */
let parked = null;

export class MicrogridDesignDialog {
    static open(editorUi, graph) {
        if (parked?.map) parked._chip.restore();
        else new MicrogridDesignDialog(editorUi, graph).show();
    }

    constructor(editorUi, graph) {
        this.ui = editorUi;
        this.graph = graph || editorUi?.editor?.graph;
        this.settings = defaultSettings();
        this.details = null;         // public data of the commune: outline and panels for the map
        this.result = null;          // { data, signature, inputs, stale }
        this.controller = null;
        this.chosen = null;          // id of the selected site
        this.open = new Set(['commune', 'demand', 'heat', 'goal', 'options']);
    }

    show() {
        if (document.querySelector('.emap-overlay:not([aria-hidden])')) return;
        this._build();
        document.body.append(this.overlay);
        this._keyHandler = (e) => this._key(e);
        document.addEventListener('keydown', this._keyHandler, true);
        try {
            this.map = new MicrogridMap('electrisim-microgrid-map', {
                site: (id) => this._chooseSite(id), move: (id, at) => this._changeSite(id, { lat: at.lat, lng: at.lng }), addSite: (coords) => this._addSite(coords), station: (i) => this._setPcc({ ...this.settings.stations[i] }),
                place: (at) => this._setPcc({ name: 'Connection point', lat: at.lat, lng: at.lng, kv: 110, mv_kv: this.settings.pcc?.mv_kv || 15 }), mode: (mode, hint) => this._modeChanged(mode, hint)
            }).init();
        } catch (err) {
            console.error('Microgrid Design: map', err);
            this._status('The map could not be opened. Reload the page and try again.');
            return;
        }
        this._modeChanged('select', '');
        this._renderForm();
        this._refresh();
        this._restoreDraft();
    }

    // ---- window ----------------------------------------------------------------------------------------------

    _build() {
        const button = (text, onclick, attrs = {}) => el('button', { type: 'button', text, onclick, ...attrs });
        this.fileInput = el('input', { type: 'file', accept: '.json,application/json', style: 'display:none', onchange: (e) => this._openFile(e.target) });
        this.viewButtons = {
            map: button('Map', () => this._view('map'), { 'aria-pressed': 'true' }), progress: button('Progress', () => this._view('progress'), { 'aria-pressed': 'false', style: 'display:none' }),
            results: button('Results', () => this._view('results'), { 'aria-pressed': 'false', disabled: true })
        };
        const head = el('div', { class: 'emap-head' }, [
            el('h2', { text: 'Microgrid Design (Beta)' }), this.viewButtons.map, this.viewButtons.progress, this.viewButtons.results, el('span', { class: 'emap-sep' }),
            button('Choose commune…', () => this._pick()), button('Load example', () => this._example(), { title: 'Commune Lesznowola near Warsaw' }), button('Open…', () => this.fileInput.click(), { title: 'Open a saved design (.json)' }),
            button('Save', () => this._save(), { title: 'Save the input data and the result as a file' }), this.fileInput, el('span', { class: 'emap-gap' }), button('Close', () => this._close())
        ]);
        this.toolButtons = {};
        const tool = (mode, text, title) => (this.toolButtons[mode] = button(text, () => { this._view('map'); this.map.setMode(mode); }, { title, 'aria-pressed': 'false' }));
        this.tools = el('div', { class: 'emap-tools', role: 'toolbar', 'aria-label': 'Map tools' }, [tool('select', 'Select', 'Choose sites and substations'), tool('add_site', 'Add a site', 'Draw land for a solar farm'),
            tool('place_pcc', 'Connection point', 'Place the connection point anywhere on the map'), el('span', { class: 'emap-sep' }), button('Fit view', () => this.map.fit(this.details, this.settings), { title: 'Show the whole commune' })]);
        const dot = (color, text, square = false) => el('div', {}, [el('i', { class: square ? 'mg-square' : null, style: `background:${color}` }), text]);
        this.legend = el('div', { class: 'mg-legend', 'aria-hidden': 'true' }, [dot(COLORS.place, 'Places, by residents and business'), dot(COLORS.panels, 'Existing solar panels'), dot(COLORS.site, 'Site for a solar farm', true), dot(COLORS.station, '110 kV substation', true)]);
        this.stepsPage = el('div', { class: 'owf-page', style: 'display:none' });
        this.steps = new DesignProgress(this.stepsPage, { stop: () => this.controller?.abort(), hint: 'A design takes about one minute; you can look at the map meanwhile.' });
        this.page = el('div', { class: 'owf-page', style: 'display:none' });
        this.results = new MicrogridResults(this.page, { draw: () => this._draw(), excel: () => this._excel(), map: () => this._view('map') });
        this.mapBox = el('div', { class: 'emap-map' }, [el('div', { id: 'electrisim-microgrid-map', style: 'position:absolute;inset:0' }), this.legend, this.stepsPage, this.page]);
        this.picker = new CommunePicker(this.mapBox, { choose: (c) => this._choose(c), example: () => this._example() });
        this.panel = el('div', { class: 'emap-panel' });
        this.missing = el('ul', { class: 'mg-missing' });
        this.runButton = button('Design the microgrid', () => this.run(), { class: 'emap-primary', style: 'flex:2' });
        this.stopButton = button('Stop', () => this.controller?.abort(), { style: 'display:none' });
        this.message = el('div', { class: 'emap-message', role: 'status' });
        const side = el('div', { class: 'emap-side' }, [this.panel, el('div', { class: 'mg-foot' }, [this.missing, el('div', { class: 'emap-row', style: 'margin-top:0' }, [this.runButton, this.stopButton]), this.message])]);
        this.statusText = el('span', { role: 'status' });
        this.countText = el('span');
        this.box = el('div', { class: 'emap mg', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Microgrid Design (Beta)', style: 'position:relative' }, [
            head, this.tools, el('div', { class: 'emap-main' }, [this.mapBox, sidebarGrip(side, () => this.map?.map.invalidateSize({ pan: false })), side]), el('div', { class: 'emap-status' }, [this.statusText, this.countText])
        ]);
        this.overlay = el('div', { class: 'emap-overlay', style: 'z-index:10003' }, [el('style', { text: MAP_CSS + RESIZE_CSS + CHART_CSS + RESULTS_CSS + PROGRESS_CSS + PICKER_CSS + MG_RESULTS_CSS + MAP_EXTRA_CSS + CSS }), this.box]);
    }

    _view(name) {
        if (name === 'results' && !this.result) return;
        this.view = name;
        this.page.style.display = name === 'results' ? '' : 'none';
        this.stepsPage.style.display = name === 'progress' ? '' : 'none';
        this.tools.style.display = name === 'map' ? '' : 'none';
        this.legend.style.display = name === 'map' ? '' : 'none';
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

    _modeChanged(mode, hint) {
        Object.entries(this.toolButtons).forEach(([key, b]) => b.setAttribute('aria-pressed', String(key === mode)));
        this._status(hint || (this.settings.commune ? 'Click a green site to change it, or a substation to connect the microgrid there.' : 'Choose a commune to start.'));
    }

    _key(e) {
        if (!this.map || parked === this || (e.target !== document.body && !this.overlay.contains(e.target))) return;
        if (document.querySelector('.emap-overlay ~ div [role=dialog], .emap-overlay ~ div [role=alertdialog]')) return;
        e.stopPropagation(); // the diagram behind has the same shortcuts
        if (e.target.matches?.('input, textarea, select')) return;
        const onMap = (this.view || 'map') === 'map' && !this.picker.open;
        let used = true;
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') this._save();
        else if (e.key === 'Escape' && onMap) {
            if (this.map.mode !== 'select') this.map.setMode('select');
            else this._chooseSite(null);
        } else if (e.key === 'Enter' && onMap && this.map.mode === 'add_site') this.map.finish();
        else if ((e.key === 'Delete' || e.key === 'Backspace') && onMap && this.chosen) this._removeSite(this.chosen);
        else used = false;
        if (used) e.preventDefault();
    }

    // ---- commune ---------------------------------------------------------------------------------------------------

    _pick() {
        this._view('map');
        this.picker.show(!!this.settings.commune);
    }

    async _replaceOk() {
        if (!this.settings.commune) return true;
        return await showConfirmDialog({ title: 'Start with another commune?', message: 'The input data and the result are replaced. Save them first if you want to keep them.', confirmLabel: 'Replace' }) && !!this.map;
    }

    async _choose(commune) {
        if (!await this._replaceOk()) return;
        await this._start(commune, communeSettings);
    }

    async _example() {
        if (!await this._replaceOk()) return;
        try {
            const { communes } = await communeList();
            await this._start(communes.find((c) => c.id === EXAMPLE_ID), exampleSettings);
        } catch (e) { this._status(e.message); }
    }

    async _start(commune, make) {
        this._status(`Loading ${commune.name}…`);
        try {
            const [details, { smallSolarKw }] = await Promise.all([communeDetails(commune), communeList()]);
            if (!this.map) return;
            this.controller?.abort();
            this.result = null;
            this.settings = make(commune, details, smallSolarKw);
            this.details = details;
            this._shown();
        } catch (e) {
            console.error('Microgrid Design: commune', e);
            this._status(e.message);
        }
    }

    /** Shows the settings from the start: map, form and view. */
    _shown() {
        this.chosen = null;
        this.picker.hide();
        this._view('map');
        this._say('');
        this.map.setMode('select');
        this.map.showCommune(this.settings, this.details);
        this._drawMap();
        this._renderForm();
        this._changed();
        this.map.fit(this.details, this.settings);
    }

    _drawMap() {
        const plan = this.result && !this.result.stale ? this.result.data.plan : null;
        this.map.showNetwork(plan);
        this.map.showStations(this.settings);
        this.map.showSites(this.settings, plan ? Object.fromEntries(plan.sites.map((x) => [x.name, x.mwp])) : null, this.chosen);
    }

    // ---- sites and connection point ------------------------------------------------------------------------------------

    _setPcc(pcc) {
        this.settings.pcc = pcc;
        this._drawMap();
        this._renderForm();
        this._changed();
        this._status(`Connection point: ${pcc.name}.`);
    }

    _chooseSite(id) {
        this.chosen = this.chosen === id ? null : id;
        if (this.chosen) this.open.add('sites');
        this._drawMap();
        this._renderForm();
    }

    _changeSite(id, change) {
        Object.assign(this.settings.sites.find((x) => x.id === id), change);
        this._drawMap();
        this._renderForm();
        this._changed();
    }

    _addSite(coords) {
        const middle = [0, 1].map((k) => coords.reduce((a, c) => a + c[k], 0) / coords.length);
        const next = 1 + Math.max(0, ...this.settings.sites.map((x) => Number(/^s(\d+)$/.exec(x.id)?.[1]) || 0));
        const site = { id: `s${next}`, name: `Solar farm ${next}`, lat: middle[0], lng: middle[1], ha: 0, coords, on: true };
        site.ha = siteHa(site);
        this.settings.sites.push(site);
        this.chosen = null;
        this._chooseSite(site.id);
        this._changed();
        this._status(`${site.name}: ${g(site.ha)} ha, room for about ${g(site.ha)} MWp.`);
    }

    _removeSite(id) {
        this.settings.sites = this.settings.sites.filter((x) => x.id !== id);
        this.chosen = null;
        this._drawMap();
        this._renderForm();
        this._changed();
    }

    // ---- form ---------------------------------------------------------------------------------------------------------

    _set(group, key, value) {
        this.settings[group][key] = value;
        this._changed();
    }

    _field(group, f) {
        const value = this.settings[group.id][f.key];
        const again = GROUPS.find((x) => x.id === group.id).fields.some((x) => x.when);
        const set = (v) => { this._set(group.id, f.key, v); if (again && (f.options || f.tick)) this._renderForm(); };
        if (f.tick) return checkField(f.label, value, set, f.title);
        if (f.options) {
            const select = selectField(f.label, f.options, value, set);
            if (Math.max(...f.options.map((o) => o[1].length)) > 26) select.classList.add('mg-wide');
            return select;
        }
        const { title, ...attrs } = f.attrs;
        return numberField(f.label, value, f.unit, { ...attrs, title: f.title || title }, set);
    }

    _group(id, title, children) {
        const box = el('details', { class: 'emap-group' }, [el('summary', { text: title }), ...children]);
        box.open = this.open.has(id);
        box.addEventListener('toggle', () => { if (box.open) this.open.add(id); else this.open.delete(id); });
        return box;
    }

    _renderForm() {
        const { settings } = this;
        const at = this.panel.scrollTop;
        if (!settings.commune) {
            this.panel.replaceChildren(el('p', { class: 'emap-note', text: 'Choose a commune first, or load the example.' }));
            return;
        }
        const groups = [this._group('commune', 'Commune', this._communeFields())];
        GROUPS.forEach((group) => {
            const fields = el('div', { class: 'mg-grid' }, group.fields.filter((f) => !f.when || f.when(settings)).map((f) => this._field(group, f)));
            const parts = [group.note ? el('p', { class: 'emap-note', text: group.note }) : null, fields];
            if (group.id === 'demand') parts.push(...this._measured(), this.totalBox = el('p', { class: 'mg-total' }));
            if (group.id === 'existing') parts.push(...this._existing());
            if (group.id === 'costs') parts.push(el('button', { type: 'button', class: 'emap-wide', text: 'Back to the default costs', onclick: () => { settings.costs = defaultSettings().costs; this._renderForm(); this._changed(); } }));
            groups.push(this._group(group.id, group.title, parts));
            if (group.id === 'options') groups.push(this._group('sites', `Sites for solar farms (${usedSites(settings).length})`, this._sites()), this._group('pcc', 'Connection point', this._pccFields()));
        });
        this.panel.replaceChildren(...groups);
        this.panel.scrollTop = at;
        this._total();
    }

    _total() {
        if (this.totalBox) this.totalBox.replaceChildren('Demand today: ', el('b', { text: `${g(demandGwh(this.settings))} GWh a year` }));
    }

    _communeFields() {
        const { commune: c } = this.settings;
        const row = (label, value) => [el('span', { text: label }), el('b', { text: value })];
        const d = this.details;
        return [
            el('div', { class: 'mg-facts' }, [...row('Name', c.name), ...row('Where', where(c)), ...row('Residents', c.residents.toLocaleString('en-US')), ...row('Area', `${g(c.area)} km²`),
                ...(d ? [...row('Buildings', `${d.buildings.houses.toLocaleString('en-US')} houses, ${g((d.buildings.commerce_m2 + d.buildings.industry_m2) / 10000, 0)} ha of business and industry`),
                    ...row('Solar on the map', `${d.roof_pv.length} on roofs, ${d.field_pv.length} in the field`)] : [])]),
            el('button', { type: 'button', class: 'emap-wide', text: 'Choose another commune…', onclick: () => this._pick() }), el('p', { class: 'emap-note', text: SOURCES })
        ];
    }

    /** Measured load curve instead of the estimate. */
    _measured() {
        const { demand } = this.settings;
        const file = el('input', { type: 'file', accept: '.csv,.txt,.tsv', style: 'display:none', onchange: async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            const values = readSeries(await f.text());
            if (values.length < 8760) { this._status(`${f.name} has ${values.length} values. One value for each of the 8760 hours of a year is needed, in MW.`); return; }
            Object.assign(demand, { series: values.slice(0, 8760), series_name: f.name });
            this._renderForm();
            this._changed();
        } });
        return [el('div', { class: 'emap-row' }, [el('button', { type: 'button', text: demand.series.length ? 'Remove the measured load' : 'Measured load (CSV)…', title: '8760 hourly values in MW. They replace households, business, industry and public services',
            onclick: () => { if (!demand.series.length) { file.click(); return; } Object.assign(demand, { series: [], series_name: '' }); this._renderForm(); this._changed(); } }), file,
        el('span', { style: 'align-self:center;flex:2', text: demand.series.length ? `${demand.series_name}: ${g(demand.series.reduce((a, v) => a + v, 0) / 1000)} GWh` : 'or the estimate above' })])];
    }

    _existing() {
        const { existing } = this.settings;
        const d = this.details;
        const mapped = d ? d.roof_pv.reduce((a, p) => a + p[2], 0) / 1000 : 0;
        const list = [...existing.field.map((f) => [f, existing.field, 'solar']), ...existing.other.map((f) => [f, existing.other, f.kind])];
        return [
            el('p', { class: 'emap-note', text: `The map shows ${d?.roof_pv.length ?? 0} roof installations with about ${g(mapped, 2)} MWp. Most panels are not on OpenStreetMap, so the field starts with the national figure per resident (URE, end of 2025). Your operator knows the real one.` }),
            ...(list.length ? [el('h4', { text: 'Plants on the map' }), ...list.map(([f, rows, kind]) => el('div', { class: 'mg-site', style: 'grid-template-columns:1fr auto auto' }, [el('span', { text: `${f.name} (${kind})` }),
                el('input', { type: 'number', min: 0, step: 'any', class: 'emap-small', style: 'width:90px', value: f.mw, 'aria-label': `${f.name}, MW`, onchange: (e) => { const v = Number(e.target.value); if (v >= 0) { f.mw = v; this._changed(); } } }),
                el('button', { type: 'button', class: 'emap-x', text: '×', title: 'Leave this plant out', onclick: () => { rows.splice(rows.indexOf(f), 1); this.map.showCommune(this.settings, this.details); this._renderForm(); this._changed(); } })]))] : [])
        ];
    }

    _sites() {
        const { sites } = this.settings;
        if (!sites.length) return [el('p', { class: 'emap-note', text: 'No open land was found. Draw a site with "Add a site" above the map.' })];
        const room = usedSites(this.settings).reduce((a, x) => a + siteHa(x), 0);
        return [
            el('p', { class: 'emap-note', text: `Open land away from buildings, forest, nature reserves and military areas, closest to a 110 kV substation. Whether it can be built on is for the local plan to say. Room for ${g(room, 0)} MWp, with one hectare for each.` }),
            ...sites.map((x) => el('div', { class: `mg-site${x.id === this.chosen ? ' mg-now' : ''}` }, [
                el('input', { type: 'checkbox', checked: x.on !== false, 'aria-label': `Use ${x.name}`, onchange: (e) => this._changeSite(x.id, { on: e.target.checked }) }),
                el('button', { type: 'button', text: x.name, style: 'text-align:left;border-color:transparent', title: 'Show on the map', onclick: () => { this._view('map'); this._chooseSite(x.id); this.map.map.panTo([x.lat, x.lng]); } }),
                x.coords ? el('span', { text: `${g(siteHa(x))} ha` }) : el('input', { type: 'number', min: 0.5, max: 500, step: 'any', class: 'emap-small', style: 'width:76px', value: x.ha, 'aria-label': `${x.name}, ha`, onchange: (e) => { const v = Number(e.target.value); if (v >= 0.5 && v <= 500) this._changeSite(x.id, { ha: v }); } }),
                el('button', { type: 'button', class: 'emap-x', text: '×', title: 'Remove this site', onclick: () => this._removeSite(x.id) })])),
            el('button', { type: 'button', class: 'emap-wide', text: 'Add a site on the map', onclick: () => { this._view('map'); this.map.setMode('add_site'); } })
        ];
    }

    _pccFields() {
        const { pcc, stations } = this.settings;
        const set = (key) => (v) => { this.settings.pcc = { ...pcc, [key]: v }; this._drawMap(); this._changed(); };
        const current = pcc ? stations.findIndex((s) => s.lat === pcc.lat && s.lng === pcc.lng) : -1;
        const select = selectField('Substation', [...stations.map((s, i) => [String(i), `${s.name}${s.inside ? '' : ', outside the commune'}`]), ...(current < 0 ? [['-1', pcc ? pcc.name : 'none yet']] : [])], String(current), (v) => { if (Number(v) >= 0) this._setPcc({ ...stations[Number(v)] }); });
        return [
            el('p', { class: 'emap-note', text: 'The microgrid meets the network of the distribution operator at one point. All exchange of power passes there.' }), select,
            ...(pcc ? [textField('Name', pcc.name, (v) => { if (v) set('name')(v); }), el('div', { class: 'mg-grid' }, [numberField('Grid voltage', pcc.kv, 'kV', { min: 60, max: 400 }, set('kv')), numberField('Medium voltage', pcc.mv_kv, 'kV', { min: 6, max: 40 }, set('mv_kv')),
                numberField('Short-circuit power', pcc.s_sc_mva ?? 2500, 'MVA', { min: 100, max: 50000 }, set('s_sc_mva'))])] : [])
        ];
    }

    // ---- changes, draft and files ------------------------------------------------------------------------------------------

    _changed() {
        this._refresh();
        this._total();
        clearTimeout(this._draftTimer);
        this._draftTimer = setTimeout(() => this._keepDraft(), 500);
    }

    _refresh() {
        const { settings } = this;
        const running = !!this.controller;
        const { errors, notes } = checkInputs(settings);
        this.missing.replaceChildren(...(running || !settings.commune ? [] : [...errors.map((t) => el('li', { text: t })), ...(errors.length ? [] : notes.map((t) => el('li', { class: 'mg-soft', text: t })))]));
        this.runButton.disabled = running || errors.length > 0;
        this.runButton.textContent = running ? 'Designing…' : this.result ? 'Design again' : 'Design the microgrid';
        this.stopButton.style.display = running ? '' : 'none';
        this.viewButtons.results.disabled = !this.result;
        this.viewButtons.progress.style.display = this.steps.title ? '' : 'none';
        this.countText.textContent = settings.commune ? `${settings.commune.name}, ${g(demandGwh(settings))} GWh/a` : '';
        if (this.result) {
            const stale = signature(settings) !== this.result.signature;
            if (stale !== this.result.stale) {
                this.result.stale = stale;
                this.results.show(this.result.data, stale);
                this._drawMap();
            }
        }
    }

    _document() {
        return { kind: FILE_KIND, version: 1, savedAt: new Date().toISOString(), settings: this.settings, ...(this.result ? { result: this.result.data, basis: { signature: this.result.signature, inputs: this.result.inputs } } : {}) };
    }

    _keepDraft() {
        if (!this.map || !this.settings.commune) return;
        try {
            try {
                localStorage.setItem(DRAFT_KEY, JSON.stringify(this._document()));
            } catch (full) {            // the result does not fit into the browser's store: at least the inputs
                localStorage.setItem(DRAFT_KEY, JSON.stringify({ kind: FILE_KIND, version: 1, settings: this.settings }));
            }
        } catch (e) {
            if (!this._draftFailed) this._status('This browser cannot keep the design for the next time. Save it as a file.');
            this._draftFailed = true;
        }
    }

    _restoreDraft() {
        let doc = null;
        try { doc = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null'); } catch (e) { console.warn('Microgrid Design: stored design not readable', e); }
        if (doc?.kind === FILE_KIND && doc.settings?.commune) this._load(doc);
        else this.picker.show(false);
    }

    async _load(doc) {
        this.controller?.abort();
        this.settings = mergeSettings(doc.settings);
        const { data } = { data: doc.result };
        this.result = data?.sizes && data.network && data.plan ? { data, signature: doc.basis?.signature || '', inputs: doc.basis?.inputs || [], stale: false } : null;
        if (this.result) this.result.stale = signature(this.settings) !== this.result.signature;
        this.details = null;
        this._shown();
        if (this.result) this.results.show(this.result.data, this.result.stale);
        this._refresh();
        try {
            const { communes } = await communeList();
            const own = communes.find((c) => c.id === this.settings.commune.id);
            const details = own ? await communeDetails(own) : null;
            if (!this.map || !details || this.settings.commune.id !== own.id) return;
            this.details = details;
            this.map.showCommune(this.settings, details);
            this.map.fit(details, this.settings);
            this._renderForm();
        } catch (e) { console.warn('Microgrid Design: outline of the commune', e); }
    }

    _save() {
        if (!this.settings.commune) return;
        downloadText(`microgrid-${this.settings.commune.name.replace(/\s+/g, '-')}-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(this._document()), 'application/json');
    }

    async _openFile(input) {
        const file = input.files?.[0];
        input.value = '';
        if (!file) return;
        try {
            const doc = JSON.parse(await file.text());
            if (!this.map) return;
            if (doc?.kind !== FILE_KIND || !Number.isFinite(doc.settings?.commune?.lat)) throw new Error('it is not a saved microgrid design');
            await this._load(doc);
            this._status(`Opened ${file.name}.`);
        } catch (err) {
            this._status(`${file.name} cannot be opened: ${err instanceof SyntaxError ? 'it is not a design file' : err.message}.`);
        }
    }

    // ---- the run -------------------------------------------------------------------------------------------------------------------

    async _allowed() {
        await ensureSubscriptionFunctions();
        const ok = window.checkSubscriptionStatus ? await window.checkSubscriptionStatus({ busCount: busCount(this.settings) }) : false;
        if (!ok) {
            if (window.showSubscriptionModal) window.showSubscriptionModal();
            else this._say('A subscription is needed for a network of this size.', 'error');
        }
        return ok;
    }

    async run() {
        if (this.controller || !this.map || checkInputs(this.settings).errors.length) return;
        const controller = this.controller = new AbortController();
        const request = buildRequest(this.settings);
        const basis = { signature: signature(this.settings), inputs: inputRows(this.settings) };
        const { steps } = this;
        const before = this.view || 'map';
        this._refresh();
        try {
            if (!await this._allowed()) return;
            const started = Date.now();
            steps.begin(`Designing the microgrid of ${this.settings.commune.name}`);
            this._view('progress');
            this._refresh();
            const data = await this._send(request, controller.signal, {
                onProgress: (m) => { steps.say(m); const { now, all } = steps.count; this._say(all && now ? `Step ${now} of ${all}: ${m}` : m); },
                onStep: (kind, value) => { if (kind === 'steps') steps.setSteps(value); else steps.update(value); }
            });
            if (!this.map || this.controller !== controller) return;
            const text = `Finished in ${Math.round((Date.now() - started) / 1000)} s.`;
            steps.end('done', text);
            this._status(text);
            this._say(text);
            this.result = { data, ...basis, stale: signature(this.settings) !== basis.signature };
            this.results.show(data, this.result.stale, 'overview');
            this._drawMap();
            this._view('results');
            this._keepDraft();
        } catch (error) {
            if (!this.map) return;
            const stopped = isAbortError(error) || controller.signal.aborted;
            const text = stopped ? 'Stopped.' : describeRequestError(error);
            steps.end(stopped ? 'stopped' : 'failed', text);
            this._say(text, stopped ? '' : 'error');
            if (stopped && this.view === 'progress') this._view(before === 'progress' ? 'map' : before);
        } finally {
            if (this.controller === controller) this.controller = null;
            if (this.map) this._refresh();
        }
    }

    /** One request to the calculation server; the answer comes as a stream. Throws with the server's words. */
    async _send(request, signal, on) {
        const response = await fetch((window.ENV?.backendUrl || ENV.backendUrl) + '/', {
            mode: 'cors', method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/x-ndjson, application/json' },
            body: JSON.stringify({ microgrid_design_params: { ...request, user_email: userEmail() } }), signal
        });
        if (!response.ok || !(response.headers.get('Content-Type') || '').toLowerCase().includes('ndjson')) {
            let own = '';
            try { own = JSON.parse(await response.text()).error; } catch (e) { /* not JSON */ }
            throw new Error(own || 'The calculation server does not offer this study yet.');
        }
        const result = await readNdjsonStream(response, on);
        if (!result) throw new Error('The study returned no result.');
        return result;
    }

    // ---- diagram and report -----------------------------------------------------------------------------------------------------------

    async _draw() {
        const { graph } = this;
        if (!graph || !this.result) return;
        const model = graph.getModel();
        const earlier = drawnCells(graph, MARK);
        const rest = (model.getChildren(graph.getDefaultParent()) || []).filter((c) => !earlier.includes(c));
        if (earlier.length && await showConfirmDialog({ title: 'Replace the microgrid in the diagram?', message: 'The diagram has an earlier microgrid. It is replaced with this design. Changes you made to it in the diagram are lost; Undo brings it back.', confirmLabel: 'Replace it', cancelLabel: 'Back to the results' }) !== true) return;
        if (!earlier.length && rest.length && await showConfirmDialog({ title: 'Add to this diagram?', message: 'The diagram already has elements. The microgrid is drawn below them, and a study then covers both networks. Open a new diagram first to keep them apart.', confirmLabel: 'Draw below', cancelLabel: 'Back to the results' }) !== true) return;
        if (!this.map) return;
        const box = earlier.length ? graph.getBoundingBoxFromGeometry?.(earlier, true) : null;
        const below = !earlier.length && rest.length ? graph.getBoundingBoxFromGeometry?.(rest, true) : null;
        const { network } = this.result.data;
        try {
            model.beginUpdate();
            try {
                if (earlier.length) graph.removeCells(earlier, true);
                const plan = layoutMicrogrid(network, { trafo: size('sym-transformer-v'), grid: size('sym-ext-grid'), load: size('sym-load'), gen: size('sym-static-gen'), battery: size('sym-storage'), coupler: size('sym-switch') });
                drawPlan(graph, network, plan, box ? { x: box.x, y: box.y } : { x: 100, y: below ? below.y + below.height + 300 : 100 }, MARK);
            } finally {
                model.endUpdate();
            }
        } catch (err) {
            console.error('Microgrid Design: diagram', err);
            this._say(`The diagram could not be drawn: ${err.message}`, 'error');
            return;
        }
        this._keepDraft();
        this._park();
        this.ui?.actions?.get('fitWindow')?.funct?.();
    }

    /** Hides the window so that the diagram can be used; a button in the corner brings it back as it was. */
    _park() {
        parked = this;
        const back = () => { parked = null; this.map?.map.invalidateSize(); this._refresh(); };
        this._chip = parkOverlayForCanvas(this.overlay, { restoreLabel: 'Back to the microgrid design', accent: '#1565c0' });
        const { restore } = this._chip;
        this.overlay._electrisimRestoreBtn.addEventListener('click', back);
        this._chip.restore = () => { restore(); back(); };
    }

    async _excel() {
        try {
            const book = buildWorkbook(this.result.data, this.result.inputs);
            const a = el('a', { href: URL.createObjectURL(new Blob([await book.bytes()], { type: XLSX_MIME })), download: `microgrid-${this.settings.commune.name.replace(/\s+/g, '-')}-${new Date().toISOString().slice(0, 10)}.xlsx` });
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 2000);
        } catch (err) {
            console.error('Microgrid Design: report', err);
            this._say(`The report could not be written: ${err.message}`, 'error');
        }
    }

    _close() {
        clearTimeout(this._draftTimer);
        this._keepDraft();
        document.removeEventListener('keydown', this._keyHandler, true);
        this.map?.destroy();
        this.map = null;
        this.controller?.abort();
        this.overlay?.remove();
        if (parked === this) parked = null;
    }
}
