/**
 * MapEditorDialog - window with the map: tools on top, the map on the left, and on the right the array cable
 * study (map/ArrayCablePanel.js) or the properties of the selected element.
 * Generates the electrical model with real cable lengths from geographic coordinates.
 */

import { MapEditor, NODE_TYPES, NODE_TYPES_WITH_MW, nodeDisplayName } from '../map/MapEditor.js?v=c36dd453a4';
import { PLACE_CSS, PlaceSearch } from '../map/placeSearch.js?v=462a49c076';
import { RESIZE_CSS, sidebarGrip } from '../map/sidebarResize.js?v=56fec4072b';
import { selectionPanel } from '../map/selectionPanel.js?v=748d566c86';
import { ArrayCablePanel } from '../map/ArrayCablePanel.js?v=234b669e40';
import { mapToElectricalModel } from '../map/mapToElectricalModel.js?v=5c87535250';
import { modelWarnings } from '../map/farmLayout.js?v=7d09e2e87d';
import { cableRow, libraryCableNames, positionsCsv } from '../map/arrayCables.js?v=7768f04b10';
import { parseCoordinateText, polygonAreaKm2 } from '../map/mapUtils.js?v=e6b3bcc053';
import { el, downloadText, numberField, textField, selectField, checkField } from '../map/mapDom.js?v=f81fa3089c';
import { showConfirmDialog } from '../utils/confirmDialog.js?v=f83f7cac6d';
import { PUBLIC_AREAS_CSS, PublicAreasPanel } from '../owfDesign/PublicAreasPanel.js?v=74ab35bdae';

const DRAFT_KEY = 'electrisim-map-editor-draft';
const OLD_SAVE_KEY = 'electrisim-map-editor-data'; // "Save to browser" of earlier versions
const T = NODE_TYPES;

const OTHER_ELEMENTS = [
    ['Buses', [T.BUS, T.DC_BUS]],
    ['Sources', [T.WIND_TURBINE, T.STATIC_GENERATOR, T.PVSYSTEM, T.SOURCE_DC]],
    ['Transformers', [T.TRANSFORMER_3W]],
    ['Loads and storage', [T.LOAD, T.LOAD_ASYMMETRIC, T.MOTOR, T.STORAGE, T.LOAD_DC, T.WARD, T.EXTENDED_WARD, T.IMPEDANCE]],
    ['Compensation', [T.SHUNT_REACTOR, T.CAPACITOR, T.SVC, T.TCSC, T.SSC]],
    ['Converters and other', [T.VSC, T.B2B_VSC, T.DC_LINE, T.SWITCH, T.GROUND]]
];

const HINTS = {
    select: 'Click an element to edit it. Ctrl or Shift and click selects more. Drag a marker to move it.',
    select_box: 'Drag a box around the elements. Hold Ctrl or Shift to add them to the selection. Areas, corridors and cables count when they lie in the box completely. Esc goes back.',
    draw_cable: 'Cable: click the first element, then bends on the map if needed, then the other element. Esc goes back.',
    draw_area: 'Wind farm area: click the corners. Double-click, press Enter or click the first corner to close it.',
    draw_exclusion: 'Exclusion zone: click the corners. Double-click, press Enter or click the first corner to close it.'
};

export const CSS = `
.emap-overlay{position:fixed;inset:0;background:rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;z-index:10000}
.emap{width:calc(100vw - 32px);height:calc(100vh - 32px);background:#fff;border-radius:8px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 8px 32px rgba(0,0,0,.3);font:13px/1.4 Arial,sans-serif;color:#1f2933;text-align:left}
.emap *{box-sizing:border-box}
.emap button{font:inherit;padding:6px 10px;border:1px solid #c5ced6;border-radius:4px;background:#fff;color:#1f2933;cursor:pointer;white-space:nowrap}
.emap button:hover:not(:disabled){background:#eef3f7}
.emap button:disabled{opacity:.45;cursor:default}
.emap button[aria-pressed=true]{background:#1565c0;border-color:#1565c0;color:#fff}
.emap button[aria-pressed=true]:hover:not(:disabled){background:#0d47a1}
.emap button.emap-primary{background:#2e7d32;border-color:#2e7d32;color:#fff;font-weight:600}
.emap button.emap-primary:hover:not(:disabled){background:#1b5e20}
.emap button.emap-wide{width:100%;margin-top:8px;padding:9px}
.emap :focus-visible{outline:2px solid #1565c0;outline-offset:1px}
.emap select,.emap input[type=number],.emap input[type=text],.emap input[type=search]{font:inherit;width:100%;min-width:0;padding:5px 6px;border:1px solid #c5ced6;border-radius:4px;background:#fff;color:inherit;height:30px}
.emap path.leaflet-interactive:focus{outline:none}
.emap-head,.emap-tools{display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding:8px 12px;border-bottom:1px solid #dde3e8;flex-shrink:0}
.emap-head h2{font-size:16px;margin:0 8px 0 0}
.emap-head .emap-gap{flex:1}
.emap-tools{background:#f6f8fa}
.emap-tools select{width:auto}
.emap-tools .emap-sep{width:1px;height:22px;background:#c5ced6;margin:0 4px}
.emap-main{flex:1;min-height:0;display:flex}
.emap-map{flex:1;min-width:0;position:relative;z-index:0}
.emap-side{width:400px;flex-shrink:0;border-left:1px solid #dde3e8;display:flex;flex-direction:column;min-height:0}
.emap .emap-danger{color:#b3261e;border-color:#e0a9a5}
.emap .emap-danger:hover{background:#b3261e;border-color:#b3261e;color:#fff}
.emap-tabs{display:flex;border-bottom:1px solid #dde3e8}
.emap-tabs button{flex:1;border:0;border-bottom:3px solid transparent;border-radius:0;padding:9px}
.emap-tabs button[aria-selected=true]{border-bottom-color:#1565c0;font-weight:600}
.emap-panel{flex:1;overflow-y:auto;padding:12px;min-height:0}
.emap-status{padding:6px 12px;border-top:1px solid #dde3e8;display:flex;gap:16px;justify-content:space-between;flex-shrink:0}
.emap-status span:last-child{color:#52606d;white-space:nowrap}
.emap-summary{margin-bottom:8px}
.emap-group{border:1px solid #dde3e8;border-radius:6px;margin-bottom:8px;padding:0 10px 10px}
.emap-group:not([open]){padding-bottom:0}
.emap-group summary{cursor:pointer;font-weight:600;padding:8px 0}
.emap-field{display:block;margin-top:8px;flex:1;min-width:0}
.emap-field span{display:block;font-size:12px;color:#52606d;margin-bottom:2px}
.emap-check{display:flex;gap:6px;align-items:flex-start;margin-top:8px}
.emap-check input{margin:2px 0 0}
.emap-row{display:flex;gap:8px;align-items:flex-end;margin-top:8px;flex-wrap:wrap}
.emap-row .emap-field{margin-top:0}
.emap-row button{flex:1}
.emap-table{width:100%;border-collapse:collapse;margin:8px 0;font-size:12px}
.emap-table th{text-align:left;color:#52606d;font-weight:600;padding:3px 4px;border-bottom:1px solid #dde3e8}
.emap-table td{padding:3px 4px;border-bottom:1px solid #edf1f4;vertical-align:middle}
.emap-table .emap-num{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.emap .emap-table input.emap-small{width:62px;padding:3px 4px;height:26px}
.emap .emap-table .emap-x{padding:1px 6px;border-color:transparent;font-size:15px}
.emap-own{display:flex;gap:4px;margin-top:3px}
.emap-own label{font-size:11px;color:#52606d}
.emap-pick{cursor:pointer}
.emap-pick:hover td{background:#eef3f7}
.emap-chosen td{background:#e3f2fd!important;font-weight:600}
.emap-swatch{display:inline-block;width:26px;border-radius:2px;vertical-align:middle}
.emap-tiles{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:8px 0}
.emap-tile{border:1px solid #dde3e8;border-radius:6px;padding:7px 9px}
.emap-tile span,.emap-tile small{display:block;font-size:11px;color:#52606d}
.emap-tile b{font-size:16px}
.emap h4{margin:12px 0 0;font-size:13px}
.emap h3{margin:0 0 4px;font-size:15px}
.emap-message{margin-top:8px;min-height:18px}
.emap-message.emap-error{color:#b71c1c;background:#ffebee;border-radius:4px;padding:7px 9px}
.emap-warning{background:#fff8e1;border-left:3px solid #f9a825;padding:6px 9px;margin-top:8px;font-size:12px}
.emap-hint{color:#a15c00;font-size:12px}
.emap-note{font-size:12px;color:#52606d;margin:8px 0 0}
.emap-pop{position:absolute;inset:0;background:rgba(0,0,0,.4);display:flex;align-items:center;justify-content:center;z-index:2000}
.emap-pop>div{background:#fff;border-radius:8px;padding:16px;width:min(560px,92%);max-height:90%;overflow:auto}
.emap-pop textarea{width:100%;height:190px;font:12px/1.5 Consolas,monospace;border:1px solid #c5ced6;border-radius:4px;padding:8px}
@media (max-width:900px){.emap{width:100vw;height:100vh;border-radius:0}.emap-main{flex-direction:column}.emap-side{width:100%;height:45%;border-left:0;border-top:1px solid #dde3e8}}
`;

export class MapEditorDialog {
    constructor(editorUi) {
        this.ui = editorUi || window.App?.main?.editor?.editorUi;
        this.mapEditor = null;
    }

    get graph() {
        return this.ui?.editor?.graph;
    }

    show(callback) {
        if (document.querySelector('.emap-overlay:not([aria-hidden])')) return; // already open
        this.callback = callback;
        this.ui = this.ui || window.App?.main?.editor?.editorUi;
        this._build();
        document.body.append(this.overlay);
        this._keyHandler = (e) => this._key(e);
        document.addEventListener('keydown', this._keyHandler, true);
        try {
            this.mapEditor = new MapEditor('electrisim-map-editor-container').init();
            this.places = new PlaceSearch(this.mapEditor, document.getElementById('electrisim-map-editor-container'));
        } catch (err) {
            console.error('MapEditor init error:', err);
            this._status('The map could not be opened. Reload the page and try again.');
            return;
        }
        const editor = this.mapEditor;
        this.panel = new ArrayCablePanel(editor, this.cablePanel, { onStatus: (t) => this._status(t) });
        editor.on('change', () => this._changed());
        editor.on('selection', (ids) => {
            this._renderSelection();
            if (ids.length) this._tab('selected');
        });
        editor.on('mode', (mode) => this._modeChanged(mode));
        editor.on('status', (text) => this._status(text));
        editor.on('placed', (node) => {
            const has = (type) => [...editor.nodes.values()].some((n) => n.type === type);
            if (node.type === T.OFFSHORE_SUBSTATION && has(T.OFFSHORE_WIND_TURBINE)) {
                this._tab('cables');
                this._status(`${node.name} placed. "Optimise array cables" connects the turbines to it.`);
            } else if (node.type === T.ONSHORE_GRID && has(T.OFFSHORE_SUBSTATION)) {
                this._status(`${node.name} placed. Use "Cable" to draw the export cable from the offshore substation to it.`);
            }
        });
        this._renderSelection();
        this._restoreDraft();
        this._refreshCounts();
        this._modeChanged('select');
        requestAnimationFrame(() => {
            if (!this.mapEditor) return;
            this.mapEditor.map.invalidateSize();
            this.mapEditor.fitView();
        });
    }

    // ---- window ------------------------------------------------------------------------------------------

    _build() {
        const button = (text, onclick, attrs = {}) => el('button', { type: 'button', text, onclick, ...attrs });
        this.undoButton = button('Undo', () => this.mapEditor.undo(), { title: 'Undo (Ctrl+Z)' });
        this.redoButton = button('Redo', () => this.mapEditor.redo(), { title: 'Redo (Ctrl+Y)' });
        this.fileInput = el('input', { type: 'file', accept: '.json,application/json', style: 'display:none', onchange: (e) => this._openFile(e.target) });
        const head = el('div', { class: 'emap-head' }, [
            el('h2', { text: 'Map Editor' }), this.undoButton, this.redoButton,
            button('New', () => this._new()), button('Open…', () => this.fileInput.click(), { title: 'Open a map file (.json)' }),
            button('Save', () => this._save(), { title: 'Save the map as a file' }),
            button('Import positions…', () => this._importDialog(), { title: 'Turbines and other elements from a list of coordinates' }),
            button('Export positions', () => downloadText('map-positions.csv', positionsCsv(this.mapEditor.getData()), 'text/csv'), { title: 'All elements with their coordinates (.csv)' }),
            this.fileInput, el('span', { class: 'emap-gap' }),
            el('a', { href: 'https://electrisim.com/documentation.html#maps', target: '_blank', rel: 'noopener noreferrer', text: 'Help' }),
            button('Generate electrical model', () => this._generate(), { class: 'emap-primary', title: 'Draw the map as a single line diagram for the studies' }),
            button('Close', () => this._close())
        ]);

        this.toolButtons = [];
        const tool = (text, title, mode, type) => {
            const b = button(text, () => this.mapEditor.setMode(mode, type), { title, 'aria-pressed': 'false' });
            this.toolButtons.push({ b, mode, type });
            return b;
        };
        this.otherSelect = el('select', { 'aria-label': 'Place another element', onchange: (e) => {
            if (e.target.value) this.mapEditor.setMode('add_node', e.target.value);
            e.target.blur();
        } }, [el('option', { value: '', text: 'Other element…' }), ...OTHER_ELEMENTS.map(([label, types]) =>
            el('optgroup', { label }, types.map((t) => el('option', { value: t, text: nodeDisplayName(t) }))))]);
        const sep = () => el('span', { class: 'emap-sep' });
        const tools = el('div', { class: 'emap-tools', role: 'toolbar', 'aria-label': 'Map tools' }, [
            tool('Select', 'Select, move and edit elements. Shift and drag selects in a box', 'select'),
            tool('Select in a box', 'Drag a box around the elements to select', 'select_box'),
            button('Select all', () => this.mapEditor.selectAll(), { title: 'Select everything on the map (Ctrl+A)' }), sep(),
            tool('Wind farm area', 'Draw an area and fill it with turbines', 'draw_area'),
            tool('Exclusion zone', 'Draw a zone without turbines and cables', 'draw_exclusion'), sep(),
            tool('Turbine', 'Place wind turbines', 'add_node', T.OFFSHORE_WIND_TURBINE),
            tool('Offshore substation', 'Place an offshore substation', 'add_node', T.OFFSHORE_SUBSTATION),
            tool('External grid', 'Place the connection to the onshore grid', 'add_node', T.ONSHORE_GRID),
            this.otherSelect, sep(),
            tool('Cable', 'Draw a cable by hand, for example the export cable', 'draw_cable'), sep(),
            button('Fit view', () => this.mapEditor.fitView(), { title: 'Show the whole map' }),
            (this.deleteButton = button('Delete', () => this._delete(), { title: 'Delete the selected elements (Del)' }))
        ]);

        this.cablePanel = el('div', { class: 'emap-panel', role: 'tabpanel' });
        this.selectionPanel = el('div', { class: 'emap-panel', role: 'tabpanel' });
        this.areasPanel = el('div', { class: 'emap-panel', role: 'tabpanel' });
        this.publicAreas = new PublicAreasPanel(this.areasPanel, {
            map: () => this.mapEditor, turbineMw: () => 15,
            use: (kind, ids, area) => {
                if (kind === 'areas') this.mapEditor.select(ids[0]);
                this._status(kind === 'areas' ? `${area.name} is on the map. Place its turbines next.` : `${area.name} is an exclusion zone now.`);
            }
        });
        this.tabs = {
            cables: button('Array cables', () => this._tab('cables'), { role: 'tab' }),
            selected: button('Selected element', () => this._tab('selected'), { role: 'tab' }),
            areas: button('Public areas', () => this._tab('areas'), { role: 'tab', title: 'Existing and planned offshore wind farm areas' })
        };
        this.statusText = el('span', { role: 'status' });
        this.countText = el('span');
        const side = el('div', { class: 'emap-side' }, [el('div', { class: 'emap-tabs', role: 'tablist' }, [this.tabs.cables, this.tabs.selected, this.tabs.areas]), this.cablePanel, this.selectionPanel, this.areasPanel]);
        this.box = el('div', { class: 'emap', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Map Editor' }, [
            head, tools,
            el('div', { class: 'emap-main' }, [
                el('div', { class: 'emap-map', id: 'electrisim-map-editor-container' }),
                sidebarGrip(side, () => this.mapEditor?.map.invalidateSize({ pan: false })), side
            ]),
            el('div', { class: 'emap-status' }, [this.statusText, this.countText])
        ]);
        // No close on a click beside the window: a slip would interrupt the work on the map.
        this.overlay = el('div', { class: 'emap-overlay' }, [el('style', { text: CSS + PLACE_CSS + RESIZE_CSS + PUBLIC_AREAS_CSS }), this.box]);
        this._tab('cables');
    }

    _tab(name) {
        this.cablePanel.style.display = name === 'cables' ? '' : 'none';
        this.selectionPanel.style.display = name === 'selected' ? '' : 'none';
        this.areasPanel.style.display = name === 'areas' ? '' : 'none';
        if (name === 'areas') this.publicAreas.show();
        else this.publicAreas.hide();
        Object.entries(this.tabs).forEach(([key, b]) => b.setAttribute('aria-selected', String(key === name)));
    }

    _status(text) {
        this.statusText.textContent = text;
    }

    _modeChanged(mode) {
        const type = this.mapEditor.nodeType;
        let found = false;
        this.toolButtons.forEach((t) => {
            const on = t.mode === mode && (!t.type || t.type === type);
            found = found || on;
            t.b.setAttribute('aria-pressed', String(on));
        });
        this.otherSelect.value = mode === 'add_node' && !found ? type : '';
        this._status(HINTS[mode] || `Click the map to place: ${nodeDisplayName(type)}. Esc goes back.`);
    }

    _key(e) {
        // a window on top of the map (confirmation, subscription) has its own keys
        if (!this.mapEditor || (e.target !== document.body && !this.overlay.contains(e.target))) return;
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
        let used = true;
        if (e.key === 'Escape') this.mapEditor.cancel();
        else if (e.key === 'Delete' || e.key === 'Backspace') this._delete();
        else if (e.key === 'Enter' && !e.target.closest?.('button, a, summary, tr')) this.mapEditor.finishShape();
        else if (ctrl && (key === 'y' || (key === 'z' && e.shiftKey))) this.mapEditor.redo();
        else if (ctrl && key === 'z') this.mapEditor.undo();
        else if (ctrl && key === 'a') this.mapEditor.selectAll();
        else if (ctrl && key === 's') this._save();
        else used = false;
        if (used) e.preventDefault();
    }

    _delete() {
        const n = this.mapEditor.deleteSelected();
        if (n) this._status(`Deleted ${n} element(s). Undo brings them back.`);
    }

    // ---- changes and the draft -----------------------------------------------------------------------------

    _changed() {
        this._refreshCounts();
        this.panel.refresh();
        // not while a field of the panel is being typed in
        if (!this.selectionPanel.contains(document.activeElement)) this._renderSelection();
        clearTimeout(this._draftTimer);
        this._draftTimer = setTimeout(() => this._keepDraft(), 400);
    }

    _refreshCounts() {
        const d = this.mapEditor.getData();
        const km = d.cables.reduce((s, c) => s + c.length_km * (c.parallel || 1), 0);
        this.countText.textContent = `${d.nodes.length} elements, ${d.cables.length} cables (${km.toFixed(1)} km)`;
        this.undoButton.disabled = !this.mapEditor.canUndo();
        this.redoButton.disabled = !this.mapEditor.canRedo();
        this.deleteButton.disabled = !this.mapEditor.selection.size;
    }

    _document() {
        return { version: 2, savedAt: new Date().toISOString(), ...this.mapEditor.getData(), arrayCables: this.panel.getState() };
    }

    _keepDraft() {
        if (!this.mapEditor || this.panel.controller) return; // a layout found during a run is not the result yet
        try {
            localStorage.setItem(DRAFT_KEY, JSON.stringify(this._document()));
        } catch (e) {
            if (!this._draftFailed) this._status('This browser cannot keep the map for the next time. Save it as a file.');
            this._draftFailed = true;
        }
    }

    _restoreDraft() {
        for (const key of [DRAFT_KEY, OLD_SAVE_KEY]) {
            try {
                const data = JSON.parse(localStorage.getItem(key) || 'null');
                if (data && this._isMap(data)) {
                    this._loadDocument(data);
                    this.mapEditor._undo = []; // opening the window is not a step to undo
                    return;
                }
            } catch (e) { console.warn('Map Editor: stored map not readable', e); }
        }
    }

    _isMap(data) {
        return ['nodes', 'cables', 'areas', 'exclusions'].some((k) => Array.isArray(data[k]) && data[k].length);
    }

    _loadDocument(data) {
        const list = (v) => (Array.isArray(v) ? v : []);
        const place = (p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]);
        const shape = (a) => a && list(a.coords).length >= 3 && a.coords.every(place);
        const nodes = list(data.nodes).filter((n) => n && Number.isFinite(n.lat) && Number.isFinite(n.lng));
        this.panel.controller?.abort();
        this.mapEditor.loadData({
            nodes, cables: list(data.cables).filter((c) => c && (!c.coords || list(c.coords).every(place))),
            areas: list(data.areas).filter(shape), exclusions: list(data.exclusions).filter(shape)
        });
        if (data.arrayCables) this.panel.setState(data.arrayCables);
        else this.panel.setState({});
        this.mapEditor.fitView();
        this._refreshCounts();
        return list(data.nodes).length - nodes.length;
    }

    async _new() {
        if (!this._isMap(this.mapEditor.getData())) return;
        const ok = await showConfirmDialog({
            title: 'Start a new map?', message: 'The elements, areas and cables on the map are removed. Undo brings them back until you close the window.',
            confirmLabel: 'New map'
        });
        if (!ok || !this.mapEditor) return;
        this.panel.controller?.abort();
        this.mapEditor.clear();
        this.panel.setState({});
    }

    _save() {
        downloadText(`electrisim-map-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(this._document(), null, 2), 'application/json');
    }

    async _openFile(input) {
        const file = input.files?.[0];
        input.value = '';
        if (!file) return;
        try {
            const data = JSON.parse(await file.text());
            if (!this.mapEditor) return;
            if (!data || !this._isMap(data)) throw new Error('it contains no map');
            const dropped = this._loadDocument(data);
            this._status(`Opened ${file.name}.` + (dropped ? ` ${dropped} element(s) without coordinates were left out.` : ''));
        } catch (err) {
            this._status(`${file.name} cannot be opened: ${err instanceof SyntaxError ? 'it is not a map file' : err.message}.`);
        }
    }

    // ---- import of positions -----------------------------------------------------------------------------------

    _closePop() {
        this.pop?.remove();
        this.pop = null;
    }

    _importDialog() {
        this._closePop();
        const state = { utmZone: '', south: false, type: T.OFFSHORE_WIND_TURBINE, p_mw: 15, replace: false };
        const text = el('textarea', { 'aria-label': 'Positions', spellcheck: 'false', placeholder: 'name, lat, lon, mw\nWT01, 54.5012, 6.3021, 15\nWT02, 54.5100, 6.3150, 15' });
        const report = el('div', { class: 'emap-message' });
        const add = el('button', { type: 'button', class: 'emap-primary', text: 'Import' });
        let parsed = null;
        const read = () => {
            parsed = parseCoordinateText(text.value, { utmZone: state.utmZone || undefined, south: state.south });
            zone.style.display = parsed.utm ? '' : 'none';
            const shown = parsed.errors.slice(0, 4).join(' ') + (parsed.errors.length > 4 ? ` And ${parsed.errors.length - 4} more.` : '');
            report.textContent = text.value.trim() ? `${parsed.points.length} position(s) found. ${shown}` : '';
            report.className = 'emap-message' + (parsed.errors.length && text.value.trim() ? ' emap-error' : '');
            add.disabled = !parsed.points.length;
        };
        text.addEventListener('input', read);
        const file = el('input', { type: 'file', accept: '.csv,.txt,.tsv,text/csv,text/plain', style: 'display:none', onchange: async (e) => {
            const f = e.target.files[0];
            if (!f) return;
            text.value = await f.text();
            read();
        } });
        const zone = el('div', { class: 'emap-row', style: 'display:none' }, [
            numberField('UTM zone', '', '', { min: 1, max: 60, step: 1, placeholder: 'e.g. 32' }, (v) => { state.utmZone = v; read(); }),
            checkField('Southern hemisphere', false, (v) => { state.south = v; read(); })
        ]);
        const types = [T.OFFSHORE_WIND_TURBINE, T.OFFSHORE_SUBSTATION, T.ONSHORE_GRID, T.BUS, T.LOAD];
        add.addEventListener('click', () => {
            const known = new Set(Object.values(T));
            const editor = this.mapEditor;
            editor.transact(() => {
                if (state.replace) {
                    [...editor.nodes.values()].filter((n) => n.type === T.OFFSHORE_WIND_TURBINE).forEach((n) => editor._dropNode(n.id));
                }
                const farm = parsed.points.length > 1;
                parsed.points.forEach((p) => {
                    const type = known.has(p.type) ? p.type : state.type;
                    const node = { type, lat: p.lat, lng: p.lng, name: p.name || undefined };
                    if (type === T.OFFSHORE_WIND_TURBINE) Object.assign(node, { vn_kv: 66, p_mw: p.p_mw || state.p_mw });
                    else if (p.p_mw) node.p_mw = p.p_mw;
                    if (type === T.ONSHORE_GRID && farm) node.vn_kv = 275;
                    editor.addNode(node);
                });
            });
            editor.fitView();
            this._closePop();
            this._status(`Imported ${parsed.points.length} position(s).`);
        });
        this.pop = el('div', { class: 'emap-pop' }, [el('div', { role: 'dialog', 'aria-label': 'Import positions' }, [
            el('h3', { text: 'Import positions' }),
            el('p', { class: 'emap-note', text: 'Paste a table or choose a file. Columns: name, latitude, longitude, MW – or name, easting, northing, MW in UTM metres. A header row may name them in any order.' }),
            el('div', { class: 'emap-row' }, [el('button', { type: 'button', text: 'Choose a file…', onclick: () => file.click() }), file]),
            el('div', { class: 'emap-row' }, [text]), zone,
            el('div', { class: 'emap-row' }, [
                selectField('Import as', types.map((t) => [t, nodeDisplayName(t)]), state.type, (v) => { state.type = v; }),
                numberField('Turbine rating when not in the list', 15, 'MW', { min: 0.1 }, (v) => { state.p_mw = v; })
            ]),
            checkField('Replace the turbines on the map', false, (v) => { state.replace = v; }), report,
            el('div', { class: 'emap-row' }, [el('button', { type: 'button', text: 'Cancel', onclick: () => this._closePop() }), add])
        ])]);
        this.box.style.position = 'relative';
        this.box.append(this.pop);
        read();
        text.focus();
    }

    // ---- properties of the selected element ----------------------------------------------------------------------

    _renderSelection() {
        const panel = this.selectionPanel;
        const editor = this.mapEditor;
        if (!editor) return;
        this.deleteButton.disabled = !editor.selection.size;
        panel.textContent = '';
        const ids = [...editor.selection];
        if (!ids.length) {
            panel.append(...selectionPanel(editor));
            return;
        }
        if (ids.length > 1) {
            this._renderMany(panel, ids);
            return;
        }
        const [id] = ids;
        if (editor.nodes.has(id)) this._renderNode(panel, editor.nodes.get(id));
        else if (editor.cables.has(id)) this._renderCable(panel, editor.cables.get(id));
        else this._renderShape(panel, id);
    }

    _renderMany(panel, ids) {
        const editor = this.mapEditor;
        const turbines = ids.filter((id) => editor.nodes.get(id)?.type === T.OFFSHORE_WIND_TURBINE);
        const extra = [];
        if (turbines.length > 1) {
            extra.push(numberField(`Rating of the ${turbines.length} turbines`, editor.nodes.get(turbines[0]).p_mw, 'MW', { min: 0.1 }, (v) =>
                editor.transact(() => turbines.forEach((id) => editor.update(id, { p_mw: v })))));
        }
        panel.append(...selectionPanel(editor, { onDelete: () => this._delete(), extra }));
    }

    _renderNode(panel, n) {
        const editor = this.mapEditor;
        const set = (key) => (v) => editor.update(n.id, { [key]: v });
        const row = (...fields) => el('div', { class: 'emap-row' }, fields);
        panel.append(el('h3', { text: nodeDisplayName(n.type) }),
            textField('Name', n.name, (v) => { if (v) editor.update(n.id, { name: v }); else this._renderSelection(); }),
            row(numberField('Latitude', Number(n.lat.toFixed(7)), '°', { min: -84, max: 84 }, set('lat')),
                numberField('Longitude', Number(n.lng.toFixed(7)), '°', { min: -180, max: 180 }, set('lng'))));
        if (n.type === T.OFFSHORE_SUBSTATION) {
            panel.append(
                row(numberField('Export voltage', n.hv_kv ?? 275, 'kV', { min: 1 }, set('hv_kv')),
                    numberField('Transformer', n.sn_mva ?? '', 'MVA', { min: 1, placeholder: 'from turbines' }, set('sn_mva'))),
                el('h4', { text: 'Limits for the array cables' }),
                row(numberField('Array cable connections, at most', n.max_feeders ?? '', '', { min: 1, step: 1, placeholder: 'no limit' }, set('max_feeders')),
                    numberField('Power, at most', n.max_mw ?? '', 'MW', { min: 0.1, placeholder: 'no limit' }, set('max_mw'))));
        } else if (n.type === T.OFFSHORE_WIND_TURBINE) {
            panel.append(numberField('Rating', n.p_mw, 'MW', { min: 0.1 }, set('p_mw')));
        } else {
            const fields = [numberField('Bus voltage', n.vn_kv, 'kV', { min: 0.01 }, set('vn_kv'))];
            if (NODE_TYPES_WITH_MW.has(n.type)) fields.push(numberField('Power', n.p_mw, 'MW', { min: 0 }, set('p_mw')));
            panel.append(row(...fields));
        }
        if (n.type === T.SHUNT_REACTOR || n.type === T.CAPACITOR) {
            panel.append(numberField('Reactive power', n.q_mvar ?? 0, 'Mvar', {}, set('q_mvar')));
        }
        this._deleteRow(panel);
    }

    _renderCable(panel, c) {
        const editor = this.mapEditor;
        const name = (id) => editor.nodes.get(id)?.name || id;
        panel.append(el('h3', { text: `Cable ${name(c.from)} – ${name(c.to)}` }));
        const names = libraryCableNames();
        const options = [['', 'No type (sized from the turbines or default data)'], ...names.map((n) => [n, n])];
        if (c.cable_type && !names.includes(c.cable_type)) options.splice(1, 0, [c.cable_type, c.cable_type]);
        const type = selectField('Cable type', options, c.cable_type || '', (v) => {
            const row = v ? cableRow(v) : null;
            // the study's figures and colour belong to the type it chose
            const cleared = { type_rank: undefined, load_mw: undefined, loading_pct: undefined, loss_kw: undefined, design_mw: undefined };
            const { name: cable_type, use, cost_per_km, ...electrical } = row || {};
            editor.update(c.id, row ? { ...cleared, ...electrical, cable_type } : { ...cleared, cable_type: undefined });
            this._renderSelection();
        });
        panel.append(type, numberField('Parallel cables', c.parallel || 1, '', { min: 1, max: 10, step: 1 }, (v) => editor.update(c.id, { parallel: v })),
            el('p', { text: `Length ${c.length_km.toFixed(3)} km` + (c.length_factor > 1 || c.length_extra_km ? ', with the allowance of the array cable settings' : '') + '. It follows the elements when you move them.' }));
        if (c.load_mw !== undefined) {
            panel.append(el('p', { text: c.normally_open ? 'Normally open link of a ring: it carries no power in normal operation.'
                : `${Number(c.load_mw).toFixed(1)} MW from ${c.turbines} turbine(s), ${Number(c.loading_pct).toFixed(1)} % loaded, ${Number(c.loss_kw).toFixed(0)} kW losses at full output.` }));
        }
        this._deleteRow(panel);
    }

    _renderShape(panel, id) {
        const editor = this.mapEditor;
        const shape = editor.shapeOf(id);
        if (!shape) return;
        const zone = editor.exclusions.has(id);
        const area = polygonAreaKm2(shape.coords);
        panel.append(el('h3', { text: zone ? 'Exclusion zone' : 'Wind farm area' }),
            textField('Name', shape.name, (v) => { if (v) editor.update(id, { name: v }); else this._renderSelection(); }),
            el('p', { text: `${area.toFixed(1)} km². Drag the white squares to move the corners, a small circle to add one; right-click removes a corner.` }));
        if (shape.source) panel.append(el('p', { class: 'emap-note', text: `Outline: ${shape.source}.` }));
        if (zone) {
            panel.append(el('p', { class: 'emap-note', text: 'Array cables go around it and no turbine is placed in it.' }));
        } else {
            const o = {
                count: shape.turbineCount || 66, minDistKm: shape.minDistanceKm || 1, angleDeg: shape.angleDeg || 0,
                staggered: !!shape.staggered, p_mw: shape.p_mw || 15
            };
            const placed = [...editor.nodes.values()].filter((n) => n.area_id === id).length;
            panel.append(el('h4', { text: 'Turbines' }),
                el('div', { class: 'emap-row' }, [
                    numberField('Number', o.count, '', { min: 1, max: 400, step: 1 }, (v) => { o.count = v; }),
                    numberField('Rating', o.p_mw, 'MW', { min: 0.1 }, (v) => { o.p_mw = v; })
                ]),
                el('div', { class: 'emap-row' }, [
                    numberField('Spacing, at least', o.minDistKm, 'km', { min: 0.2, max: 20 }, (v) => { o.minDistKm = v; }),
                    numberField('Row direction', o.angleDeg, '°', { min: -180, max: 180, title: 'Clockwise from east' }, (v) => { o.angleDeg = v; })
                ]),
                checkField('Staggered rows', o.staggered, (v) => { o.staggered = v; }),
                el('button', { type: 'button', class: 'emap-primary emap-wide', text: placed ? `Replace the ${placed} turbines of this area` : 'Place turbines', onclick: () => {
                    const { placed: n } = editor.placeTurbinesInArea(id, o);
                    this._renderSelection();
                    this._status(n < o.count
                        ? `Only ${n} of ${o.count} turbines fit with ${o.minDistKm} km spacing.`
                        : `Placed ${n} turbines. Next: place an offshore substation and optimise the array cables.`);
                } }));
        }
        this._deleteRow(panel);
    }

    _deleteRow(panel) {
        panel.append(el('button', { type: 'button', class: 'emap-wide', text: 'Delete', onclick: () => this._delete() }));
    }

    // ---- electrical model --------------------------------------------------------------------------------------------

    async _generate() {
        const data = { ...this.mapEditor.getData(), arrayCables: this.panel.getState() };
        if (this.panel.controller) {
            this._status('Wait for the array cable study to finish, or stop it.');
            return;
        }
        if (!this.graph) {
            this._status('The diagram is not ready. Close the map and try again.');
            return;
        }
        if (!data.nodes.length) {
            this._status('Place at least one element on the map first.');
            return;
        }
        const warnings = modelWarnings(data);
        if (this.panel.study?.stale.startsWith('The map')) warnings.unshift('The array cables are from an earlier position of the turbines or substations. Optimise again.');
        if (warnings.length && !await showConfirmDialog({
            title: 'Generate the electrical model?', message: 'Check these points first:', items: warnings.slice(0, 8), confirmLabel: 'Generate', cancelLabel: 'Back to the map'
        })) return;
        if (!this.mapEditor) return;
        try {
            const view = this.graph.view;
            const point = { x: (100 + view.translate.x) * view.scale, y: (100 + view.translate.y) * view.scale };
            mapToElectricalModel(this.graph, data, point);
        } catch (err) {
            console.error('mapToElectricalModel error:', err);
            this._status('The model could not be drawn: ' + err.message);
            return;
        }
        this._close();
        this.ui.actions?.get('fitWindow')?.funct?.(); // the model may start outside the visible part of the page
        if (this.callback) this.callback(data);
    }

    _close() {
        clearTimeout(this._draftTimer);
        if (this.panel) {
            const running = !!this.panel.controller;
            this.panel.destroy();
            if (!running && this.mapEditor) this._keepDraft();
        }
        document.removeEventListener('keydown', this._keyHandler, true);
        this.mapEditor?.destroy();
        this.mapEditor = null;
        this.overlay?.remove();
    }
}
