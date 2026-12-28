/**
 * Offshore Wind Farm Design: window with the site map and the input data. The server proposes the electrical system from
 * the turbines to the grid (owf_design_electrisim.py) and checks it against the grid code; the result is shown next to
 * the map, drawn as a network diagram and written as an Excel report.
 */
import ENV from '../config/environment.js?v=d8318d17a9';
import { MapEditor, NODE_TYPES as T, nodeDisplayName } from '../map/MapEditor.js?v=e7c5630082';
import { selectionPanel } from '../map/selectionPanel.js?v=748d566c86';
import { cableStyle } from '../map/arrayCables.js?v=7768f04b10';
import { polygonAreaKm2, polylineLengthKm } from '../map/mapUtils.js?v=e206492a5f';
import { el, downloadText, numberField, textField, selectField, checkField } from '../map/mapDom.js?v=f81fa3089c';
import { showConfirmDialog } from '../utils/confirmDialog.js?v=f83f7cac6d';
import { ensureSubscriptionFunctions } from '../ensureSubscriptionFunctions.js?v=99777c1f1a';
import { readNdjsonStream, isAbortError, describeRequestError } from '../utils/simulationProgressOverlay.js?v=da74fa9ffa';
import { XLSX_MIME } from '../utils/xlsxWriter.js?v=ef7f379497';
import { CSS as MAP_CSS } from './MapEditorDialog.js?v=d5af491f87';
import {
    PQ_TO_UQ_TEMPLATE, UQ_GRID_CODE_TEMPLATES, getGridTemplateRequirementsMw, getUqGridTemplateRequirementsMw, listGridTemplates
} from './RPCDialog.js?v=4991290e7a';
import { parkOverlayForCanvas } from '../utils/dialogStyles.js?v=c6070de861';
import {
    CUSTOM, EXAMPLE_SETTINGS, STEPS, affectedStudies, buildRequest, busCoordinates, busCount, checkInputs, defaultSettings, designSignature, exampleSite, fixedOf, inputRows, layoutKey,
    mergeResults, mergeSettings, readSeries, resultOverlay, routeFits, siteSummary
} from '../owfDesign/designModel.js?v=69c8ae0c0d';
import { ROLES, groupShapes, readSiteFiles } from '../owfDesign/geoImport.js?v=e398bf17db';
import { buildDesignWorkbook } from '../owfDesign/designReport.js?v=6c926e27c4';
import { CHART_CSS, turbineChart } from '../owfDesign/designCharts.js?v=0c9770cf65';
import { RESULTS_CSS, ResultsPage } from '../owfDesign/ResultsPage.js?v=4730638ffc';
import { PowerFactoryExportDialog } from './PowerFactoryExportDialog.js?v=2e6bbae054';
import { PUBLIC_AREAS_CSS, PublicAreasPanel } from '../owfDesign/PublicAreasPanel.js?v=56838cb79e';
import { CableRoutesPanel, ROUTES_CSS, inPoland } from '../owfDesign/CableRoutesPanel.js?v=f1e73b8268';
import { PLACE_CSS, PlaceSearch } from '../map/placeSearch.js?v=462a49c076';
import { RESIZE_CSS, sidebarGrip } from '../map/sidebarResize.js?v=56fec4072b';
import { GUIDE_CSS, SiteGuide, suggestStations } from '../owfDesign/siteGuide.js?v=09810fe3ad';
import { CAPABILITY_CURVES, OWN_CURVE, capabilityProblem, capabilityRows, scaleRows } from '../owfDesign/turbineCapability.js?v=fc5070dca4';
import { HARMONIC_CSS, HarmonicDataPanel } from '../owfDesign/HarmonicDataPanel.js?v=01231659fb';
import { COUNT_CSS, countCards, linkCards } from '../owfDesign/ExportCableCount.js?v=3d5c3d4312';
import { PROGRESS_CSS, DesignProgress } from '../owfDesign/DesignProgress.js?v=c059db5e33';
import { drawDesign, drawnCells } from '../owfDesign/designToModel.js?v=fa13bfccee';

const DRAFT_KEY = 'electrisim-owf-design-draft';
const FILE_KIND = 'electrisim-offshore-wind-design';
const ROUTE_COLORS = { sea: '#1565c0', land: '#795548', landfall: '#00838f', grid: '#c62828' };
const USES = [['sea', 'Submarine cable'], ['land', 'Land cable'], ['grid', 'Grid connection cable']];
const SHAPE_HINT = 'click the corners. Double-click, press Enter or click the first corner to close it.';
const HINTS = {
    select: 'Click an element to edit it. Ctrl or Shift and click selects more. Drag a marker to move it.',
    select_box: 'Drag a box around the elements. Hold Ctrl or Shift to add them to the selection. Areas, corridors and cables count when they lie in the box completely. Esc goes back.',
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
.owf .owf-total{background:#eef5fc;border-radius:6px;padding:7px 10px;margin:0 0 4px}
.owf .owf-total b{font-size:15px}
.owf .owf-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:0 10px;align-items:end}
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

/** The window that waits behind the diagram ("Back to the wind farm design"). */
let parked = null;

export class OffshoreWindDesignDialog {
    /** Opens the window, or brings back the one that waits behind the diagram. */
    static open(editorUi, graph) {
        if (parked?.map) parked.comeBack();
        else new OffshoreWindDesignDialog(editorUi, graph).show();
    }

    constructor(editorUi, graph) {
        this.ui = editorUi;
        this.graph = graph || editorUi?.editor?.graph;
        this.settings = defaultSettings();
        this.defaults = defaultSettings();
        this.result = null;         // { data, signature, inputs, stale, request, fixed }
        this.proposed = null;       // the design of the study, while the result is a version the user changed
        this.controller = null;
        this.open = new Set(['site', 'turbine', 'grid', 'code', 'options', 'harmonics', 'export', 'switchgear', 'cable_load', 'environment', 'checks']);
    }

    show() {
        if (document.querySelector('.emap-overlay:not([aria-hidden])')) return;
        this._applyTemplate('pq', this.settings.code.template);
        this._applyTemplate('uq', this.settings.code.uq_template);
        this._applyCapability();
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
            if (ids.length && !this._applying) this._tab('selected');
        });
        this.map.on('mode', (mode) => this._modeChanged(mode));
        this.map.on('status', (text) => this._status(text));
        this.map.on('placed', (node) => this._placed(node));
        this.places = new PlaceSearch(this.map, this.mapBox);
        this._restoreDraft();
        this._renderForm();
        this._renderSelection();
        this._refresh();
        this._modeChanged('select');
        requestAnimationFrame(() => {
            if (!this.map) return;
            this.map.map.invalidateSize();
            this.map.fitView();
            if (this.result && !this.result.stale) this._view('results');
        });
    }

    /** Hides the window so that the diagram can be used; a button in the corner brings it back as it was. */
    _park() {
        parked = this;
        this._closePop();
        this._chip = parkOverlayForCanvas(this.overlay, { restoreLabel: 'Back to the wind farm design', accent: '#1565c0' });
        const { restore } = this._chip;
        this.overlay._electrisimRestoreBtn.addEventListener('click', () => { parked = null; this._shown(); });
        this._chip.restore = () => { restore(); parked = null; this._shown(); };
    }

    _shown() {
        this.map?.map.invalidateSize();
        this._refresh();
    }

    comeBack() {
        this._chip.restore();
    }

    // ---- window ----------------------------------------------------------------------------------------------

    _build() {
        const button = (text, onclick, attrs = {}) => el('button', { type: 'button', text, onclick, ...attrs });
        this.undoButton = button('Undo', () => this.map.undo(), { title: 'Undo (Ctrl+Z)' });
        this.redoButton = button('Redo', () => this.map.redo(), { title: 'Redo (Ctrl+Y)' });
        this.fileInput = el('input', { type: 'file', accept: '.json,application/json', style: 'display:none', onchange: (e) => this._openFile(e.target) });
        this.viewButtons = {
            map: button('Map', () => this._view('map'), { 'aria-pressed': 'true' }),
            progress: button('Progress', () => this._view('progress'), { 'aria-pressed': 'false', style: 'display:none' }),
            results: button('Results', () => this._view('results'), { 'aria-pressed': 'false', disabled: true })
        };
        const head = el('div', { class: 'emap-head' }, [
            el('h2', { text: 'Offshore Wind Farm Design' }), this.viewButtons.map, this.viewButtons.progress, this.viewButtons.results, el('span', { class: 'emap-sep' }),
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
            tool('Select', 'Select, move and edit elements. Shift and drag selects in a box', 'select'),
            tool('Select in a box', 'Drag a box around the elements to select', 'select_box'),
            button('Select all', () => { this._view('map'); this.map.selectAll(); }, { title: 'Select everything on the map (Ctrl+A)' }), sep(),
            tool('Wind farm area', 'Draw an area and fill it with turbines', 'draw_area'),
            tool('Turbine', 'Place wind turbines one by one', 'add_node', T.OFFSHORE_WIND_TURBINE), sep(),
            tool('Offshore substation', 'Place an offshore substation, one click for each', 'add_node', T.OFFSHORE_SUBSTATION),
            tool('Landfall', 'Where the export cables come ashore', 'add_node', T.LANDFALL),
            tool('Onshore substation', 'Site of the onshore substation', 'add_node', T.ONSHORE_SUBSTATION),
            tool('Grid connection', 'Connection point at the substation of the grid operator', 'add_node', T.GRID_POINT), sep(),
            tool('Exclusion zone', 'Draw a zone without turbines and cables', 'draw_exclusion'),
            tool('Cable corridor', 'Draw an area the export cables must stay in. Existing corridors are in the tab "Cable routes"', 'draw_corridor'),
            tool('Cable route', 'Draw the route of the export cables as a line', 'draw_route'), sep(),
            button('Fit view', () => this.map.fitView(), { title: 'Show the whole site' }),
            (this.deleteButton = button('Delete', () => this._delete(), { title: 'Delete the selected elements (Del)' }))
        ]);
        this.guide = new SiteGuide({ go: (id) => this._goTo(id), suggest: (n) => this._suggest(n), another: () => this._goTo('stations'), routes: () => this._proposeRoutes(), corridors: () => { this._view('map'); this._tab('routes'); } });
        this.harmonicPanel = new HarmonicDataPanel({
            settings: () => this.settings, set: (key, value) => this._set('harmonics', key, value),
            grid: () => ({ kv: Number(this.settings.grid.kv), mw: (this.map ? siteSummary(this.map.getData()).turbines.length : 0) * this.settings.turbine.p_mw })
        });
        this.inputPanel = el('div', { class: 'emap-panel', role: 'tabpanel' });
        this.selectionPanel = el('div', { class: 'emap-panel', role: 'tabpanel' });
        this.areasPanel = el('div', { class: 'emap-panel', role: 'tabpanel' });
        this.publicAreas = new PublicAreasPanel(this.areasPanel, {
            map: () => this.map, turbineMw: () => this.settings.turbine.p_mw,
            use: (kind, ids, area) => this._usePublicArea(kind, ids, area)
        });
        this.routesPanel = el('div', { class: 'emap-panel', role: 'tabpanel' });
        this.cableRoutes = new CableRoutesPanel(this.routesPanel, {
            map: () => this.map, site: () => this._routeSite(), apply: (p, chosen) => this._applyRoutes(p, chosen), fits: () => this._routesFit(),
            place: (kind, item) => this._usePlace(kind, item), corridor: (c) => this._useCorridor(c)
        });
        this.tabs = {
            inputs: button('Input data', () => this._tab('inputs'), { role: 'tab' }),
            selected: button('Selected element', () => this._tab('selected'), { role: 'tab' }),
            areas: button('Public areas', () => { this._view('map'); this._tab('areas'); }, { role: 'tab', title: 'Existing and planned offshore wind farm areas' }),
            routes: button('Cable routes', () => { this._view('map'); this._tab('routes'); }, { role: 'tab', title: 'Public cable corridors, landfalls and grid substations; proposed cable routes' })
        };
        this.missing = el('ul', { class: 'owf-missing' });
        this.runButton = button('Design the electrical system', () => this.run(), { class: 'emap-primary', style: 'flex:2' });
        this.stopButton = button('Stop', () => this.controller?.abort(), { style: 'display:none' });
        this.progress = el('div', { class: 'owf-progress', style: 'display:none' }, [el('i')]);
        this.stepsPage = el('div', { class: 'owf-page', style: 'display:none' });
        this.steps = new DesignProgress(this.stepsPage, { stop: () => this.controller?.abort() });
        this.message = el('div', { class: 'emap-message', role: 'status' });
        this.page = el('div', { class: 'owf-page', style: 'display:none' });
        this.results = new ResultsPage(this.page, { draw: () => this._draw(), excel: () => this._excel(), powerfactory: () => this._powerFactory(), map: () => this._view('map'), report: (r) => this._report(r), request: () => this.result.request, inputs: () => this.result.inputs || [],
            recalculate: (fixed, studies, sizeAgain) => this.recalculate(fixed, studies, sizeAgain), restore: () => this._restoreProposed(), affected: (fixed) => this._affected(fixed) });
        this.statusText = el('span', { role: 'status' });
        this.countText = el('span');
        this.mapBox = el('div', { class: 'emap-map' }, [el('div', { id: 'electrisim-owf-map', style: 'position:absolute;inset:0' }), this.stepsPage, this.page]);
        const side = el('div', { class: 'emap-side' }, [
            el('div', { class: 'emap-tabs', role: 'tablist' }, [this.tabs.inputs, this.tabs.selected, this.tabs.areas, this.tabs.routes]), this.inputPanel, this.selectionPanel, this.areasPanel, this.routesPanel,
            el('div', { class: 'owf-foot' }, [this.missing, el('div', { class: 'emap-row', style: 'margin-top:0' }, [this.runButton, this.stopButton]), this.progress, this.message])
        ]);
        this.box = el('div', { class: 'emap owf', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Offshore Wind Farm Design', style: 'position:relative' }, [
            head, this.tools, this.guide.root,
            el('div', { class: 'emap-main' }, [this.mapBox, sidebarGrip(side, () => this.map?.map.invalidateSize({ pan: false })), side]),
            el('div', { class: 'emap-status' }, [this.statusText, this.countText])
        ]);
        this.overlay = el('div', { class: 'emap-overlay', style: 'z-index:10003' }, [el('style', { text: MAP_CSS + CSS + PLACE_CSS + RESIZE_CSS + GUIDE_CSS + CHART_CSS + RESULTS_CSS + PUBLIC_AREAS_CSS + ROUTES_CSS + HARMONIC_CSS + COUNT_CSS + PROGRESS_CSS }), this.box]);
        this._tab('inputs');
    }

    _tab(name) {
        this.inputPanel.style.display = name === 'inputs' ? '' : 'none';
        this.selectionPanel.style.display = name === 'selected' ? '' : 'none';
        this.areasPanel.style.display = name === 'areas' ? '' : 'none';
        this.routesPanel.style.display = name === 'routes' ? '' : 'none';
        // a click on a public area, a corridor or a landfall selects it, instead of placing the element of the tool used last
        if ((name === 'areas' || name === 'routes') && this.map && !this.map.areaDrawPoints?.length && this.map.mode !== 'select') this.map.setMode('select');
        if (name === 'areas') this.publicAreas.show();
        else this.publicAreas.hide();
        if (name === 'routes') this.cableRoutes.show();
        else this.cableRoutes.hide();
        this.tab = name;
        Object.entries(this.tabs).forEach(([key, b]) => b.setAttribute('aria-selected', String(key === name)));
    }

    _view(name) {
        if (name === 'results' && !this.result) return;
        this.view = name;
        this.page.style.display = name === 'results' ? '' : 'none';
        this.stepsPage.style.display = name === 'progress' ? '' : 'none';
        this.tools.style.display = name === 'map' ? '' : 'none';
        this.guide.root.style.display = name === 'map' ? '' : 'none';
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
        if (!this.map || parked === this || (e.target !== document.body && !this.overlay.contains(e.target))) return;
        if (document.querySelector('.export-availability-results-overlay')) return;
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
        const onMap = (this.view || 'map') === 'map';
        let used = true;
        if (ctrl && key === 's') this._save();
        else if (!onMap) used = false;
        else if (e.key === 'Escape') this.map.cancel();
        else if (e.key === 'Delete' || e.key === 'Backspace') this._delete();
        else if (e.key === 'Enter' && !e.target.closest?.('button, a, summary, tr')) this.map.finishShape();
        else if (ctrl && (key === 'y' || (key === 'z' && e.shiftKey))) this.map.redo();
        else if (ctrl && key === 'z') this.map.undo();
        else if (ctrl && key === 'a') this.map.selectAll();
        else used = false;
        if (used) e.preventDefault();
    }

    _delete() {
        const n = this.map.deleteSelected();
        if (n) this._status(`Deleted ${count(n, 'element')}. Undo brings them back.`);
    }

    // ---- order of the site --------------------------------------------------------------------------------------------

    /** A step of the bar: the tool for it. */
    _goTo(id) {
        this._view('map');
        const s = siteSummary(this.map.getData());
        if (id === 'turbines') this.map.setMode(s.turbines.length || !(this.map.areas.size) ? 'draw_area' : 'select');
        else this.map.setMode('add_node', { stations: T.OFFSHORE_SUBSTATION, landfall: T.LANDFALL, onshore: T.ONSHORE_SUBSTATION, grid: T.GRID_POINT }[id]);
    }

    /** After an element was placed: on with the next one that is missing. */
    _placed(node) {
        this._drawGuide();
        const next = { stations: T.OFFSHORE_SUBSTATION, onshore: T.ONSHORE_SUBSTATION, grid: T.GRID_POINT }[this.guide.now];
        if (this.tab === 'routes' && this.map.mode === 'add_node') {
            this.map.setMode('select');
            this._status(`${node.name} placed.`);
        } else if (next && next !== node.type && node.type !== T.OFFSHORE_WIND_TURBINE && node.type !== T.OFFSHORE_SUBSTATION) {
            this.map.setMode('add_node', next);
            this._status(`${node.name} placed. Now click the map to place: ${nodeDisplayName(next)}. Esc goes back.`);
        } else this._status(`${node.name} placed.` + (node.type === T.OFFSHORE_SUBSTATION ? ' Drag it to move it. "Another offshore substation" adds one more.' : ''));
    }

    _drawGuide() {
        const data = this.map.getData();
        const s = siteSummary(data);
        const places = [...s.substations, s.landfall, s.onshore, s.grid].filter(Boolean);
        const routes = s.substations.length && inPoland(places) ? this._routesFit() ? (s.landfall && !(data.corridors || []).some((c) => c.kind === 'line' && c.use === 'land') ? 'sea' : 'done') : (data.corridors || []).some((c) => c.auto) ? 'old' : 'none' : '';
        this.guide.draw(data, this.settings, routes);
        if (this.tab === 'routes') this.cableRoutes.refresh();
    }

    // ---- cable routes from public data ------------------------------------------------------------------------------------

    /** A place that came from a proposal and was not moved since. */
    _isProposed(node) {
        return !!node?.proposed && node.proposed[0] === node.lat && node.proposed[1] === node.lng;
    }

    _routeSite() {
        const data = this.map.getData();
        const s = siteSummary(data);
        const own = (node) => (node && !this._isProposed(node) ? { lat: node.lat, lng: node.lng, name: node.name, corridor: node.corridor } : null);
        return {
            stations: this.settings.options.station_mode === 'design' ? [] : s.substations, landfall: own(s.landfall), onshore: own(s.onshore), grid: own(s.grid),
            zones: (data.exclusions || []).map((z) => z.coords), drawn: (data.corridors || []).filter((c) => c.kind !== 'line' && (c.use || 'sea') === 'sea').map((c) => c.coords),
            gridKv: Number(this.settings.grid.kv), land: !!(s.onshore || s.grid), corridor: (data.corridors || []).find((c) => c.existing)?.existing || null
        };
    }

    /** Are there proposed routes for every offshore substation, and do they still end at the places? */
    _routesFit() {
        const data = this.map.getData();
        const auto = (data.corridors || []).filter((c) => c.auto);
        const s = siteSummary(data);
        const drawnAtSea = (data.corridors || []).some((c) => c.kind === 'line' && !c.auto && (c.use || 'sea') === 'sea');
        return auto.length > 0 && auto.every((c) => routeFits(c, s)) && (drawnAtSea || s.substations.every((x) => auto.some((c) => c.station === x.id)));
    }

    _proposeRoutes() {
        this._view('map');
        this._tab('routes');
        this.cableRoutes.propose();
    }

    /** Puts the proposed places and routes on the map, in one step that can be undone. */
    /** chosen: an existing corridor the user chose for the submarine cables, null when it was given up, undefined when nothing changed there. */
    _applyRoutes(p, chosen) {
        const { map } = this;
        const s = siteSummary(map.getData());
        const drawn = new Set([...map.corridors.values()].filter((c) => c.kind === 'line' && !c.auto).map((c) => c.use || 'sea'));   // the user's own routes stay
        this._applying = true;
        try {
            map.transact(() => {
                [...map.corridors.values()].filter((c) => c.auto || (chosen !== undefined && c.existing)).forEach((c) => map._dropShape(c.id));
                if (chosen) this._markCorridor(chosen);
                const atCorridor = !!chosen?.landfalls.length && chosen.landfalls.some((l) => l.lat === p.landfall.lat && l.lng === p.landfall.lng);
                if (chosen !== undefined && s.landfall && (s.landfall.lat !== p.landfall.lat || s.landfall.lng !== p.landfall.lng)) {
                    map._dropNode(s.landfall.id);
                    s.landfall = null;
                }
                [[T.LANDFALL, s.landfall, p.landfall], [T.ONSHORE_SUBSTATION, s.onshore, p.onshore], [T.GRID_POINT, s.grid, p.grid]].forEach(([type, old, place]) => {
                    if (!place || (old && !this._isProposed(old))) return;
                    if (old) map._dropNode(old.id);
                    map.addNode({ type, lat: place.lat, lng: place.lng, ...(type === T.LANDFALL && atCorridor ? { corridor: true } : { proposed: [place.lat, place.lng] }), ...(type === T.GRID_POINT ? { name: place.name } : {}) });
                });
                p.routes.filter((r) => !drawn.has(r.use)).forEach((r) => map._insertShape({ coords: r.coords, kind: 'line', use: r.use, name: r.name, auto: true, station: r.station, source: 'proposed from public data' }, 'corridors'));
            });
        } finally { this._applying = false; }
        map.map.fitBounds(L.latLngBounds(p.routes.flatMap((r) => r.coords)), { padding: [40, 40] });
        this._status((chosen ? `The export cables follow the corridor ${chosen.name}. Undo takes them away.` : 'Cable routes placed. The design follows them. Undo takes them away.') + (drawn.size ? ' Routes you drew yourself are kept.' : ''));
    }

    /** A landfall or grid substation from the public data as the user's own choice. */
    _usePlace(kind, item) {
        const type = kind === 'grid' ? T.GRID_POINT : T.LANDFALL;
        const old = siteSummary(this.map.getData())[kind];
        this.map.transact(() => {
            if (old) this.map._dropNode(old.id);
            this.map.addNode({ type, lat: item.lat, lng: item.lng, ...(kind === 'grid' ? { name: item.name } : {}) });
        });
        if (kind === 'grid' && !item.kv.includes(Number(this.settings.grid.kv))) {
            [this.settings.grid.kv] = item.kv;
            this._renderForm();
            this._changed();
            this._status(`${item.name} is the grid connection point. The grid voltage is ${item.kv[0]} kV now.`);
        } else this._status(`${kind === 'grid' ? `${item.name} is the grid connection point.` : 'The landfall is on the map.'}`);
    }

    /** The outlines of an existing corridor (see corridorChoices) as corridors of the site; existing: it is the one the export cables follow. */
    _markCorridor(c, existing = c.key) {
        const outlines = c.pieces.flatMap((x) => x.polygons.map(([outline]) => outline));
        outlines.forEach((coords, i) => this.map._insertShape({ coords, name: outlines.length > 1 ? `${c.name}, part ${i + 1}` : c.name, use: 'sea', source: 'SIPAM, CC BY 3.0 PL, simplified', ...(existing ? { existing } : {}) }, 'corridors'));
    }

    _useCorridor(c) {
        this.map.transact(() => this._markCorridor(c, ''));
        this._status(`${c.name} is a cable corridor of your site. "Propose cable routes" prefers it to the others.`);
    }

    /** Offshore substations in the middle of the turbines they serve; earlier ones are replaced. */
    _suggest(n) {
        const { map } = this;
        const s = siteSummary(map.getData());
        const places = suggestStations(s.turbines, n, [...map.exclusions.values()].map((z) => z.coords));
        map.transact(() => {
            s.substations.forEach((x) => map._dropNode(x.id));
            places.forEach((p) => map.addNode({ type: T.OFFSHORE_SUBSTATION, ...p }));
        });
        map.setMode('select');
        map.fitView();
        this._status(`${count(places.length, 'offshore substation')} placed in the middle of the turbines. Drag to move, then place the landfall or the onshore substation.`);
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
        const before = this.settings[step][key];
        this.settings[step][key] = value;
        if (step === 'turbine' && key === 'p_mw') {
            const { turbine } = this.settings;
            // the user's own table grows with the turbine like the ready-made ones
            if (turbine.q_type === OWN_CURVE) turbine.q_curve = scaleRows(turbine.q_curve, value / before);
            else this._applyCapability();
            this.map?.setTurbinePower(value);
            this._renderCapability();
        }
        this._changed();
    }

    /** The table of the chosen capability for the rated power of the turbine. */
    _applyCapability() {
        const { turbine } = this.settings;
        if (CAPABILITY_CURVES[turbine.q_type]) turbine.q_curve = capabilityRows(turbine.q_type, turbine.p_mw);
    }

    /** Reactive capability of one turbine: which curve, its chart, and the table to change it. */
    _renderCapability() {
        const { turbine } = this.settings;
        this.capabilityBox ||= el('div');
        const field = STEPS[0].fields.find((f) => f.key === 'q_type');
        const chart = el('div');
        const draw = () => {
            const problem = capabilityProblem(turbine.q_curve, turbine.p_mw);
            chart.replaceChildren(problem ? el('p', { class: 'emap-warning', text: `The table ${problem}.` }) : turbineChart({ rows: turbine.q_curve, pMw: turbine.p_mw }));
        };
        const select = selectField(field.label, field.options, turbine.q_type, (v) => {
            turbine.q_type = v;
            this._applyCapability();
            this._renderCapability();
            this._changed();
        });
        const text = CAPABILITY_CURVES[turbine.q_type]?.text || 'Your own table. It is scaled when you change the active power of the turbine.';
        this.capabilityBox.replaceChildren(select, el('p', { class: 'emap-note', text: `${text} Scaled to ${turbine.p_mw} MW.` }), chart,
            el('details', {}, [el('summary', { class: 'emap-note', style: 'cursor:pointer', text: 'Table, to change single points' }),
                this._numberTable(['P (MW)', 'Q min (Mvar)', 'Q max (Mvar)'], turbine.q_curve, () => {
                    if (turbine.q_type !== OWN_CURVE) {
                        turbine.q_type = OWN_CURVE;
                        select.querySelector('select').value = OWN_CURVE;
                    }
                    draw();
                    this._changed();
                }, [0, 0, 0])]));
        this.capabilityBox.querySelector('details').open = turbine.q_type === OWN_CURVE;
        draw();
        return this.capabilityBox;
    }

    _field(step, f) {
        const value = this.settings[step.id][f.key];
        const set = (v) => this._set(step.id, f.key, v);
        if (f.many) {
            const box = el('fieldset', { class: 'owf-many owf-wide', title: f.title }, [el('legend', { text: f.label + (f.auto ? ` (none ticked: ${f.auto})` : '') }), el('div', {}, f.options.map(([v, label]) =>
                checkField(label, value.includes(v), (on) => {
                    const chosen = new Set(this.settings[step.id][f.key]);
                    if (on) chosen.add(v); else chosen.delete(v);
                    set(f.options.map((o) => o[0]).filter((x) => chosen.has(x)));
                })))]);
            return box;
        }
        if (f.flag) return checkField(f.label, value, set, f.title);
        if (f.options) {
            const select = selectField(f.label, f.options, value, (v) => {
                set(v);
                if (step.id === 'cable_load' || ['circuits_rule', 'station_mode', 'rvc_limits', 'technology'].includes(f.key)) this._renderForm();
            });
            if (Math.max(...f.options.map((o) => o[1].length)) > 26) select.classList.add('owf-wide');
            return select;
        }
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
            const shown = step.id === 'harmonics' ? [] : step.fields.filter((f) => f.key !== 'q_type' && (!f.when || f.when(settings)));
            const fields = el('div', { class: 'owf-grid' }, shown.map((f) => this._field(step, f)));
            const parts = [step.note ? el('p', { class: 'emap-note', text: step.note }) : null];
            if (step.id === 'code') parts.push(...this._codeFields(fields));
            else parts.push(fields);
            if (step.id === 'turbine') {
                this.totalBox = el('p', { class: 'owf-total' });
                parts.unshift(this.totalBox);
                parts.push(this._renderCapability());
            }
            if (step.id === 'harmonics') parts.push(this.harmonicPanel.render());
            if (step.id === 'export') parts.push(this._cableCount());
            if (step.id === 'cable_load') parts.push(...this._loadFields());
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

    /** How many export cables the power needs, calculated before the design. */
    _cableCount() {
        this.countBox ||= el('div');
        this.countButton = el('button', { type: 'button', class: 'emap-wide', text: 'Calculate the number of export cables', onclick: () => this._countCables() });
        this._drawCount();
        return el('div', {}, [this.countButton, this.countBox]);
    }

    _drawCount() {
        const found = this.counted;
        if (!this.countBox) return;
        const old = found?.rows && found.signature !== this._countSignature();
        const { export: e } = this.settings;
        const used = [...e.export_voltages.map(Number), ...(e.export_kv_other === '' ? [] : [Number(e.export_kv_other)])];
        this.countBox.replaceChildren(...[
            found?.text ? el('p', { class: found.error ? 'emap-message emap-error' : 'emap-note', text: found.text }) : null,
            old ? el('div', { class: 'emap-warning', text: 'The input data have changed. Calculate again.' }) : null,
            ...(found?.rows ? countCards(found.rows, { used, use: (kv) => {
                const ready = STEPS.find((s) => s.id === 'export').fields.find((x) => x.key === 'export_voltages').options.some(([v]) => Number(v) === kv);
                Object.assign(this.settings.export, { export_voltages: ready ? [String(kv)] : [], export_kv_other: ready ? '' : kv });
                this._renderForm();
                this._changed();
            } }) : []), ...linkCards(found?.links)
        ].filter(Boolean));
    }

    /** What the number of cables depends on; the choice of the voltage among those calculated is not part of it. */
    _countSignature() {
        const { site, turbine, environment, cable_load, options, wind, grid } = buildRequest(this.map.getData(), this.settings);
        return JSON.stringify([site, turbine.p_mw, environment, cable_load, wind, grid.kv, options.sea_materials, options.landfall_materials, options.land_materials, options.max_cable_loading_pct, options.length_allowance_pct, options.landfall_km, options.substations, options.technology, options.dc_voltages, options.dc_max_link_mw, options.dc_max_loss_mw]);
    }

    async _countCables() {
        const data = this.map.getData();
        const { errors } = checkInputs(data, this.settings);
        const tell = (text, error = false) => { this.counted = { text, error }; this._drawCount(); };
        if (errors.length) { tell(errors[0], true); return; }
        if (!await this._allowed(busCount(data))) return;
        const signature = this._countSignature();
        this.countButton.disabled = true;
        tell('Calculating…');
        try {
            const result = await this._send({ ...buildRequest(data, this.settings, this._codeName()), only: 'export_cables' });
            if (!this.map) return;
            this.counted = { rows: result.rows, links: result.hvdc, signature, text: `For ${Math.round(result.installed_mw)} MW. Loading limit ${result.loading_limit_pct} %. Load over time: ${result.cable_load}.` };
            this._drawCount();
        } catch (error) {
            if (this.map) tell(describeRequestError(error), true);
        } finally {
            this.countButton.disabled = false;
        }
    }

    /** The fields of the chosen load of the cables. */
    _loadFields() {
        const load = this.settings.cable_load;
        if (load.profile === 'custom') {
            return [numberField('Load before the event', load.preload_pu, 'pu', { min: 0, max: 1 }, (v) => this._set('cable_load', 'preload_pu', v)),
                this._numberTable(['Load (pu)', 'Duration (h)'], load.steps, () => this._changed(), [1, 80]),
                el('p', { class: 'emap-note', text: 'In per unit of full wind power, in the order of time. The conductor may not get warmer than 90 °C at any moment.' })];
        }
        if (load.profile === 'series') {
            const file = el('input', { type: 'file', accept: '.csv,.txt,.tsv', style: 'display:none', onchange: async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                const values = readSeries(await f.text());
                if (values.length < 168 || values.length > 43848) {
                    this._status(`${f.name} has ${values.length} values. One week (168) to five years (43848) of hourly values are possible.`);
                    return;
                }
                Object.assign(load, { series: values, series_name: f.name });
                this._renderForm();
                this._changed();
            } });
            return [el('p', { class: 'emap-note', text: 'One value per hour, for example the calculated production of a few years in MW. The last number of each line is read, and the highest value counts as full load.' }),
                el('div', { class: 'emap-row' }, [el('button', { type: 'button', text: 'Choose file…', onclick: () => file.click() }), file,
                    el('span', { style: 'align-self:center;flex:2', text: load.series.length ? `${load.series_name}: ${load.series.length} hours` : 'no file yet' })])];
        }
        return [];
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
            el('p', { class: 'emap-note', text: 'Put the site on the map in the order shown above it: wind turbines, offshore substation, landfall, onshore substation, grid connection point. GIS files and public wind farm areas can be imported.' }),
            el('div', { class: 'owf-site' }, [
                ...row('Wind turbines', s.turbines.length ? `${s.turbines.length} (${Number((s.turbines.length * this.settings.turbine.p_mw).toFixed(1))} MW)` : 'none'),
                ...row('Landfall', place(s.landfall)), ...row('Onshore substation', place(s.onshore)), ...row('Grid connection point', place(s.grid)),
                ...row('Offshore substations', this.settings.options.station_mode === 'design' ? 'placed by the design' : s.substations.length ? `${s.substations.length} on the map` : 'not placed'),
                ...row('Exclusion zones, corridors', `${(data.exclusions || []).length}, ${(data.corridors || []).length}`)
            ]),
            el('div', { class: 'emap-row' }, [el('button', { type: 'button', text: 'Import site data…', onclick: () => this._importDialog() }),
                el('button', { type: 'button', text: 'Public wind farm areas…', onclick: () => { this._view('map'); this._tab('areas'); } })]),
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
        if (ids.length !== 1) {
            panel.append(...selectionPanel(map, { onDelete: () => this._delete() }));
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
            if (node.type === T.OFFSHORE_SUBSTATION) panel.append(...this._substation(node));
            if (node.type === T.OFFSHORE_WIND_TURBINE) panel.append(this._powerField());
            panel.append(remove);
            return;
        }
        const shape = map.shapeOf(id);
        if (!shape) return;
        if (map.corridors.has(id)) {
            const line = shape.kind === 'line';
            panel.append(el('h3', { text: line ? 'Cable route' : 'Cable corridor' }), named(shape),
                selectField('Used by', USES, shape.use || 'sea', (v) => map.update(id, { use: v })),
                shape.source ? el('p', { class: 'emap-note', text: `Source: ${shape.source}.` }) : '',
                el('p', { text: line ? `${polylineLengthKm(shape.coords).toFixed(1)} km. The cables follow this line. Drag the white squares to change it.` : `${polygonAreaKm2(shape.coords).toFixed(1)} km². The cables stay inside where it can be reached.` }), remove);
            return;
        }
        const zone = map.exclusions.has(id);
        panel.append(el('h3', { text: zone ? 'Exclusion zone' : 'Wind farm area' }), named(shape),
            el('p', { text: `${polygonAreaKm2(shape.coords).toFixed(1)} km². Drag the white squares to move the corners.` }));
        if (shape.source) panel.append(el('p', { class: 'emap-note', text: `Outline: ${shape.source}.` }));
        if (zone) panel.append(el('p', { class: 'emap-note', text: 'Array and export cables go around it, and no turbine is placed in it.' }));
        else panel.append(...this._placement(id, shape));
        panel.append(remove);
    }

    /** Transformers and shunt reactors of an offshore substation. */
    _substation(node) {
        const field = STEPS.find((s) => s.id === 'options').fields.find((f) => f.key === 'offshore_reactor');
        const parts = [el('h4', { text: 'Equipment' }), el('p', { class: 'emap-note', text: 'Transformers, shunt reactors and switchgear are sized by the design, the same for every offshore substation.' }),
            selectField('Shunt reactors', field.options, this.settings.options.offshore_reactor, (v) => { this._set('options', 'offshore_reactor', v); this._renderForm(); })];
        const result = this.result && !this.result.stale ? this.result.data : null;
        const station = result?.layout.stations.find((s) => s.id === node.id);
        if (station) {
            const d = result.design;
            const c = d.circuits_per_station;
            const rows = [['Power', `${Math.round(station.mw)} MW, ${station.strings} strings`],
                ...(d.hvdc ? [['HVDC link', d.hvdc.link], ['Converter', `${Math.round(d.hvdc.converter_mw * d.hvdc.poles)} MW`]] : []),
                ['Transformers', `${c * d.transformers_per_circuit} × ${d.trafo_off.sn_mva} MVA, ${d.export_kv}/${d.array_kv} kV`],
                ['Shunt reactors', d.reactor_off_mvar ? `${c} × ${d.reactor_off_mvar} Mvar, ${d.export_kv} kV` : 'none'],
                ['Export circuits', `${c} × ${d.cables.sea.name}`]];
            parts.push(el('div', { class: 'owf-site' }, rows.flatMap(([a, b]) => [el('span', { text: a }), el('b', { text: b })])),
                el('button', { type: 'button', class: 'emap-wide', text: 'Change and recalculate…', onclick: () => { this._view('results'); this._showResult('change'); } }));
        }
        return parts;
    }

    /** Active power of every turbine, the same field as in the input data. */
    _powerField() {
        return numberField('Active power of one turbine, for all turbines', this.settings.turbine.p_mw, 'MW', { min: 0.5, max: 50 }, (v) => { this._set('turbine', 'p_mw', v); this._renderForm(); });
    }

    _placement(id, shape) {
        const { map } = this;
        const o = { count: shape.turbineCount || 40, minDistKm: shape.minDistanceKm || 1.3, angleDeg: shape.angleDeg || 0, staggered: !!shape.staggered };
        const placed = [...map.nodes.values()].filter((n) => n.area_id === id).length;
        const mw = this.settings.turbine.p_mw;
        const number = numberField('Number', o.count, '', { min: 1, max: 400, step: 1 }, (v) => { o.count = v; total.textContent = `${v} × ${mw} MW = ${Number((v * mw).toFixed(1))} MW`; });
        const total = el('p', { class: 'emap-note', text: `${o.count} × ${mw} MW = ${Number((o.count * mw).toFixed(1))} MW` });
        return [el('h4', { text: 'Turbines' }), this._powerField(),
            numberField('Power of the whole wind farm, sets the number', '', 'MW', { min: 1, max: 6000, placeholder: 'e.g. 1000' }, (v) => {
                if (v === '') return;
                const input = number.querySelector('input');
                input.value = String(Math.min(400, Math.max(1, Math.round(v / mw))));
                input.dispatchEvent(new Event('change'));
            }), total,
            el('div', { class: 'emap-row' }, [number,
                numberField('Spacing, at least', o.minDistKm, 'km', { min: 0.2, max: 20 }, (v) => { o.minDistKm = v; }),
                numberField('Row direction', o.angleDeg, '°', { min: -180, max: 180, title: 'Clockwise from east' }, (v) => { o.angleDeg = v; })]),
            checkField('Staggered rows', o.staggered, (v) => { o.staggered = v; }),
            el('button', { type: 'button', class: 'emap-primary emap-wide', text: placed ? `Replace the ${placed} turbines of this area` : 'Place turbines', onclick: () => {
                const { placed: n } = map.placeTurbinesInArea(id, { ...o, p_mw: this.settings.turbine.p_mw });
                this._renderSelection();
                const next = !siteSummary(map.getData()).substations.length && this.settings.options.station_mode !== 'design';
                if (next) map.setMode('add_node', T.OFFSHORE_SUBSTATION);
                this._status((n < o.count ? `Only ${n} of ${o.count} turbines fit with ${o.minDistKm} km spacing.` : `Placed ${n} turbines.`) + (next ? ' Now click the map to place the offshore substation, or use "Propose positions".' : ''));
            } })];
    }

    _usePublicArea(kind, ids, area) {
        if (kind === 'areas') {
            this.map.select(ids[0]);
            this._status(`${area.name} is on the map. Place its turbines next.` + (ids.length > 1 ? ` It has ${ids.length} parts.` : ''));
        } else this._status(`${area.name} is an exclusion zone now.`);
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
        this._drawGuide();
        this._drawCount();
        const farm = siteSummary(data).turbines.length;
        if (this.totalBox) this.totalBox.replaceChildren(...(farm ? [`${farm} turbines × ${this.settings.turbine.p_mw} MW = `, el('b', { text: `${Number((farm * this.settings.turbine.p_mw).toFixed(1))} MW` })] : ['The wind farm has no turbines yet.']));
        this.missing.replaceChildren(...(running ? [] : empty ? [el('li', { class: 'owf-soft', text: 'Start with "Wind farm area", "Import site data…", "Public areas" or "Load example".' })]
            : [...errors.map((t) => el('li', { text: t })), ...(errors.length ? [] : notes.map((t) => el('li', { class: 'owf-soft', text: t })))]));
        this.runButton.disabled = running || errors.length > 0;
        this.runButton.textContent = running ? 'Designing…' : this.result ? 'Design again' : 'Design the electrical system';
        this.stopButton.style.display = running ? '' : 'none';
        this.progress.style.display = running ? '' : 'none';
        this.undoButton.disabled = !map.canUndo();
        this.redoButton.disabled = !map.canRedo();
        this.deleteButton.disabled = !map.selection.size;
        this.viewButtons.results.disabled = !this.result;
        this.viewButtons.progress.style.display = this.steps.title ? '' : 'none';
        const s = siteSummary(data);
        this.countText.textContent = `${count(s.turbines.length, 'turbine')}, ${Number((s.turbines.length * this.settings.turbine.p_mw).toFixed(1))} MW`;
        if (this.result) {
            const stale = designSignature(data, this.settings) !== this.result.signature;
            if (stale !== this.result.stale) {
                this.result.stale = stale;
                this._showResult();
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
            // a result that no longer fits the inputs is kept with the request it was made for
            ...(withResult && this.result ? { result: this.result.data, basis: { request: this.result.request, fixed: this.result.fixed }, proposed: this.proposed } : {})
        };
    }

    _keepDraft() {
        if (!this.map) return;
        try {
            try {
                localStorage.setItem(DRAFT_KEY, JSON.stringify(this._document(true)));
            } catch (full) {            // the result does not fit into the browser's store: at least the inputs
                localStorage.setItem(DRAFT_KEY, JSON.stringify(this._document(false)));
            }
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
        this.proposed = null;
        this.settings = mergeSettings(doc.settings);
        const { code } = this.settings;
        if (code.pq.length < 2) this._applyTemplate('pq', listGridTemplates().some((t) => t.key === code.template) ? code.template : 'entsoe_ppm_inner');
        if (!doc.settings?.export && doc.result && !nodes.some((n) => n.type === T.OFFSHORE_SUBSTATION)) this.settings.options.station_mode = 'design';
        this._applyCapability();
        this.map.setTurbinePower(this.settings.turbine.p_mw);
        if (code.uq.length < 2) this._applyTemplate('uq', UQ_GRID_CODE_TEMPLATES[code.uq_template] ? code.uq_template : 'entsoe_ppm_uq_inner');
        this.map.showOverlay([]);
        this.map.loadData({ nodes, cables: [], areas: list(m.areas).filter(shape(3)), exclusions: list(m.exclusions).filter(shape(3)), corridors: list(m.corridors).filter(shape(3)) });
        this._renderForm();
        this._view('map');
        this._say('');
        if (doc.result?.summary && doc.result.network && doc.result.design) {
            const now = buildRequest(this.map.getData(), this.settings, this._codeName());
            const request = doc.basis?.request?.site ? doc.basis.request : now;
            this.proposed = doc.proposed?.data?.summary ? doc.proposed : null;
            this._setResult(doc.result, { request, fixed: doc.basis?.fixed || null, inputs: inputRows(this.map.getData(), this.settings, this._codeName()) });
        }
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
        this._load({ map: exampleSite(), settings: EXAMPLE_SETTINGS });
        this._status('Example: 40 turbines of 15 MW, an offshore substation with transformers and shunt reactors, an anchorage in the way of the export cables, a landfall and an onshore substation.');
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

    /** Looks for the best design. */
    async run() {
        if (this.controller || !this.map) return;
        const data = this.map.getData();
        if (checkInputs(data, this.settings).errors.length) return;
        const request = buildRequest(data, this.settings, this._codeName());
        const inputs = inputRows(data, this.settings, this._codeName());
        const result = await this._calculate(request, data, `Designing the electrical system: ${count(siteSummary(data).turbines.length, 'turbine')}, ${Number((siteSummary(data).turbines.length * this.settings.turbine.p_mw).toFixed(1))} MW`);
        if (!result) return;
        this.proposed = null;
        this._setResult(result, { request, fixed: null, inputs }, 'overview');
        this._view('results');
    }

    /** Which studies a changed equipment or changed inputs affect; possible: the array cables still fit the site. */
    _affected(fixed) {
        const none = { possible: false, studies: new Set(), inputs: false };
        if (!this.result || !this.map) return none;
        const data = this.map.getData();
        if (checkInputs(data, this.settings).errors.length) return none;
        const { request } = this.result;
        const now = buildRequest(data, this.settings, this._codeName());
        const had = this.result.data.checks;
        const on = this.settings.checks;
        const studies = affectedStudies(request, now, this.result.fixed || fixedOf(this.result.data.design), fixed);
        // a study that was switched on but has no result yet belongs to it as well
        const wanted = new Set(Object.keys(on).filter((k) => on[k] && (studies.has(k) || !had[k])));
        return { possible: layoutKey(request) === layoutKey(now), studies: wanted, inputs: !!this.result.stale };
    }

    /** Runs the chosen studies on the design with the given equipment. */
    async recalculate(fixed, studies, sizeAgain) {
        if (this.controller || !this.map || !this.result) return;
        const data = this.map.getData();
        const { possible } = this._affected(fixed);
        if (!possible) return;
        const before = this.result;
        const request = buildRequest(data, this.settings, this._codeName());
        const affected = affectedStudies(before.request, request, before.fixed || fixedOf(before.data.design), fixed);
        const keep = new Set(Object.keys(before.data.checks).filter((k) => !affected.has(k) && !studies.has(k)));
        const inputs = inputRows(data, this.settings, this._codeName());
        const result = await this._calculate({
            ...request, layout: before.data.layout, fixed: { ...fixed, size_reactive_again: sizeAgain },
            checks: Object.fromEntries(Object.keys(this.settings.checks).map((k) => [k, studies.has(k) || (sizeAgain && this.settings.checks[k])]))
        }, data, 'Calculating the changed design');
        if (!result) return;
        this.proposed ||= before;
        this._setResult(mergeResults(before.data, result, sizeAgain ? new Set() : keep), { request, fixed: fixedOf(result.design), inputs }, 'change');
        this._view('results');
    }

    _restoreProposed() {
        if (!this.proposed) return;
        const { data, request, fixed, inputs } = this.proposed;
        this.proposed = null;
        this._setResult(data, { request, fixed, inputs }, 'change');
        this._refresh();
    }

    /** One request to the calculation server; the answer comes as a stream. Throws with the server's words. */
    async _send(request, signal, on = {}) {
        const response = await fetch((window.ENV?.backendUrl || ENV.backendUrl) + '/', {
            mode: 'cors', method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/x-ndjson, application/json' },
            body: JSON.stringify({ owf_design_params: { ...request, user_email: userEmail() } }), signal
        });
        const kind = (response.headers.get('Content-Type') || '').toLowerCase();
        if (!response.ok || !kind.includes('ndjson')) {
            let own = '';
            try { own = JSON.parse(await response.text()).error; } catch (e) { /* not JSON */ }
            throw new Error(own || 'The calculation server does not offer this study yet.');
        }
        const result = await readNdjsonStream(response, on);
        if (!result) throw new Error('The study returned no result.');
        return result;
    }

    /** Sends a request and shows its steps. Returns the result, or null when it failed or was stopped. */
    async _calculate(request, data, title) {
        const controller = new AbortController();
        this.controller = controller;
        this._refresh();
        const { steps } = this;
        const before = this.view || 'map';
        try {
            if (!await this._allowed(busCount(data))) return null;
            const started = Date.now();
            steps.begin(title);
            this._status('The design runs on the server. "Map" shows the site meanwhile.');
            this._view('progress');
            this._refresh();
            const result = await this._send(request, controller.signal, {
                onProgress: (m) => { steps.say(m); const { now, all } = steps.count; this._say(all ? `Step ${now || steps.count.done} of ${all}: ${m}` : m); },
                onStep: (kind, value) => { if (kind === 'steps') steps.setSteps(value); else steps.update(value); }
            });
            if (!this.map || this.controller !== controller) return null;
            const text = `Finished in ${Math.round((Date.now() - started) / 1000)} s.`;
            steps.end('done', text);
            this._status(text);
            this._say(text);
            return result;
        } catch (error) {
            if (!this.map) return null;
            const stopped = isAbortError(error) || controller.signal.aborted;
            const text = stopped ? 'Stopped.' : describeRequestError(error);
            steps.end(stopped ? 'stopped' : 'failed', text);
            this._say(text, stopped ? '' : 'error');
            if (stopped && this.view === 'progress') this._view(before === 'progress' ? 'map' : before);
            return null;
        } finally {
            if (this.controller === controller) this.controller = null;
            this._refresh();
        }
    }

    /** basis: { request, fixed, inputs } the result was calculated for. */
    _setResult(data, basis, tab) {
        const signature = JSON.stringify({ ...basis.request, grid_code: { ...basis.request.grid_code, name: 'User-defined' } });
        const stale = !!this.map && signature !== designSignature(this.map.getData(), this.settings);
        this.result = { data, signature, stale, ...basis };
        this._showResult(tab);
        this._overlayLines();
        this._refresh();
        this._draftTimer = setTimeout(() => this._keepDraft(), 500);
    }

    _showResult(tab) {
        this.results.show(this.result.data, this.result.stale, this.proposed?.data || null, tab);
    }

    async _report(report) {
        const { ExportAvailabilityResultsDialog } = await import('./ExportAvailabilityResultsDialog.js?v=6b512c64dc');
        const dialog = new ExportAvailabilityResultsDialog(report, this.ui);
        dialog.show();
        if (dialog._overlay) dialog._overlay.style.zIndex = '10004'; // above this window
    }

    // ---- diagram and report -----------------------------------------------------------------------------------------------------------

    async _draw() {
        const { graph } = this;
        if (!graph || !this.result) return;
        const model = graph.getModel();
        const parent = graph.getDefaultParent();
        // an earlier version of this design in the diagram is replaced on the same place
        const earlier = drawnCells(graph);
        let at = null;
        if (earlier.length) {
            const box = graph.getBoundingBoxFromGeometry?.(earlier, true);
            if (await showConfirmDialog({
                title: 'Replace the wind farm in the diagram?', message: 'The diagram has an earlier version of this wind farm. It is replaced with the design on show. Changes you made to it in the diagram are lost; Undo brings it back.',
                confirmLabel: 'Replace it', cancelLabel: 'Back to the results'
            }) !== true) return;
            at = box ? { x: box.x, y: box.y } : null;
        }
        const rest = (model.getChildren(parent) || []).filter((c) => !earlier.includes(c));
        const bounds = !earlier.length && rest.length ? graph.getBoundingBoxFromGeometry?.(rest, true) : null;
        if (!earlier.length && rest.length && !await showConfirmDialog({
            title: 'Add to this diagram?', message: 'The diagram already has elements. The wind farm is drawn below them, and a study then covers both networks. Open a new diagram first to keep them apart.',
            confirmLabel: 'Draw below', cancelLabel: 'Back to the results'
        })) return;
        if (!this.map) return;
        const { network } = this.result.data;
        try {
            model.beginUpdate();
            try {
                if (earlier.length) graph.removeCells(earlier, true);
                drawDesign(graph, network, at || { x: 100, y: bounds ? bounds.y + bounds.height + 300 : 100 });
            } finally {
                model.endUpdate();
            }
        } catch (err) {
            console.error('Offshore Wind Farm Design: diagram', err);
            this._status(`The diagram could not be drawn: ${err.message}`);
            this._say(`The diagram could not be drawn: ${err.message}`, 'error');
            return;
        }
        this._keepDraft();
        this._park();
        this.ui?.actions?.get('fitWindow')?.funct?.();
    }

    _powerFactory() {
        const { data, request } = this.result;
        const elements = Object.values(data.network.elements);
        new PowerFactoryExportDialog({
            project: `Wind farm ${Math.round(data.summary.installed_mw)} MW`, frequency: data.network.frequency, elements: () => data.network.elements,
            buses: elements.filter((e) => /^Bus/.test(e.typ)).length, coordinates: busCoordinates(data, request)
        }).show();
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
        if (parked === this) parked = null;
    }
}
