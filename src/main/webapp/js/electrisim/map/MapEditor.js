/**
 * MapEditor - Leaflet map for placing elements, areas and cables with their real lengths.
 * Uses Leaflet; raster tiles from Esri (no API key; Carto now watermarks tiles without one).
 * The panels and buttons around the map are in dialogs/MapEditorDialog.js and map/ArrayCablePanel.js.
 */

import { distanceKm, polylineLengthKm, generateMapId, nextName, placeTurbinesInPolygon, nearPolygon } from './mapUtils.js?v=e6b3bcc053';
import { addPowerInfrastructure } from './powerInfrastructure.js?v=f7e0bbdcbe';
import { cableStyle } from './arrayCables.js?v=7768f04b10';
import { escapeHtml } from '../utils/htmlEscape.js?v=82651b2fd5';

const MIN_SUBSTATION_DISTANCE_KM = 0.3;
const ZONE_MARGIN_KM = 0.05; // placed turbines stay this far from exclusion zones: the study refuses one at the edge
const UNDO_STEPS = 60;

export const NODE_TYPES = {
    // Sources (backward compatible)
    WIND_TURBINE: 'wind_turbine',
    /** Offshore wind turbine: expands to Static Gen + LV Bus (0.69 kV) + Transformer (0.69/66 kV) + HV Bus (66 kV) */
    OFFSHORE_WIND_TURBINE: 'offshore_wind_turbine',
    OFFSHORE_SUBSTATION: 'offshore_substation',
    ONSHORE_GRID: 'onshore_grid',
    // Offshore Wind Farm Design only (dialogs/OffshoreWindDesignDialog.js)
    LANDFALL: 'landfall',
    ONSHORE_SUBSTATION: 'onshore_substation',
    GRID_POINT: 'grid_point',
    BUS: 'bus',
    // Additional palette elements
    STATIC_GENERATOR: 'static_generator',
    SOURCE_DC: 'source_dc',
    TRANSFORMER_3W: 'transformer_3w',
    SHUNT_REACTOR: 'shunt_reactor',
    CAPACITOR: 'capacitor',
    GROUND: 'ground',
    LOAD: 'load',
    LOAD_ASYMMETRIC: 'load_asymmetric',
    IMPEDANCE: 'impedance',
    WARD: 'ward',
    EXTENDED_WARD: 'extended_ward',
    MOTOR: 'motor',
    STORAGE: 'storage',
    SVC: 'svc',
    TCSC: 'tcsc',
    SSC: 'ssc',
    DC_LINE: 'dc_line',
    DC_BUS: 'dc_bus',
    LOAD_DC: 'load_dc',
    SWITCH: 'switch',
    VSC: 'vsc',
    B2B_VSC: 'b2b_vsc',
    PVSYSTEM: 'pvsystem'
};
const T = NODE_TYPES;

/** [display name as in the Electrisim palette, marker text, colour, prefix of new names, default MW] */
const NODE_INFO = {
    [T.OFFSHORE_WIND_TURBINE]: ['Wind Turbine', null, '#1565c0', 'WT', 15],
    [T.OFFSHORE_SUBSTATION]: ['Offshore Substation', null, '#2e7d32', 'OSS', 0],
    [T.ONSHORE_GRID]: ['External Grid', null, '#c62828', 'Grid', 0],
    [T.LANDFALL]: ['Landfall', null, '#00838f', 'Landfall', 0],
    [T.ONSHORE_SUBSTATION]: ['Onshore Substation', null, '#6a1b9a', 'Onshore substation', 0],
    [T.GRID_POINT]: ['Grid Connection Point', null, '#c62828', 'Grid connection', 0],
    [T.WIND_TURBINE]: ['Generator', 'G', '#3388ff', 'Gen', 15],
    [T.BUS]: ['Bus', 'B', '#607d8b', 'Bus', 0],
    [T.STATIC_GENERATOR]: ['Static Gen', '⊙', '#3498db', 'SGen', 1],
    [T.SOURCE_DC]: ['Source DC', '⊡', '#9b59b6', 'SrcDC', 0],
    [T.TRANSFORMER_3W]: ['3W Transformer', '⚙', '#27ae60', 'Trafo3W', 0],
    [T.SHUNT_REACTOR]: ['Shunt Reactor', '∿', '#f39c12', 'Reactor', 0],
    [T.CAPACITOR]: ['Capacitor', '⊓', '#e67e22', 'Cap', 0],
    [T.GROUND]: ['Ground', '⊥', '#7f8c8d', 'Ground', 0],
    [T.LOAD]: ['Load', '▽', '#1abc9c', 'Load', 1],
    [T.LOAD_ASYMMETRIC]: ['A.Load', '△', '#16a085', 'ALoad', 0],
    [T.IMPEDANCE]: ['Impedance', 'Z', '#8e44ad', 'Imp', 0],
    [T.WARD]: ['Ward', 'W', '#2980b9', 'Ward', 0],
    [T.EXTENDED_WARD]: ['Ex.Ward', 'E', '#34495e', 'XWard', 0],
    [T.MOTOR]: ['Motor', 'M', '#d35400', 'Motor', 1],
    [T.STORAGE]: ['Storage', '⊞', '#c0392b', 'Storage', 1],
    [T.SVC]: ['SVC', 'S', '#b7950b', 'SVC', 0],
    [T.TCSC]: ['TCSC', 'T', '#b7950b', 'TCSC', 0],
    [T.SSC]: ['SSC', 'C', '#b7950b', 'SSC', 0],
    [T.DC_LINE]: ['DC Line', '—', '#1a5276', 'DCLine', 0],
    [T.DC_BUS]: ['DC Bus', '▬', '#2471a3', 'DCBus', 0],
    [T.LOAD_DC]: ['Load DC', '▽', '#148f77', 'LoadDC', 1],
    [T.SWITCH]: ['Switch', '◯', '#5d6d7e', 'Switch', 0],
    [T.VSC]: ['VSC', 'V', '#a569bd', 'VSC', 0],
    [T.B2B_VSC]: ['B2B VSC', 'B', '#7d3c98', 'B2B', 0],
    [T.PVSYSTEM]: ['PVSystem', '☀', '#d4ac0d', 'PV', 1]
};
export const nodeDisplayName = (type) => (NODE_INFO[type] || [type])[0];

/** Elements whose MW the electrical model uses. */
export const NODE_TYPES_WITH_MW = new Set([T.OFFSHORE_WIND_TURBINE, T.WIND_TURBINE, T.STATIC_GENERATOR, T.LOAD, T.MOTOR,
    T.STORAGE, T.LOAD_DC]);

// White symbols of the wind farm elements, drawn in a 24 x 24 box.
const NODE_SVG = {
    [T.OFFSHORE_WIND_TURBINE]: '<path d="M12 11V22M12 11L12 2.5M12 11L19.4 15.2M12 11L4.6 15.2" stroke="#fff" stroke-width="2.2" stroke-linecap="round" fill="none"/><circle cx="12" cy="11" r="2" fill="#fff"/>',
    [T.OFFSHORE_SUBSTATION]: '<path d="M13.5 3L6 13.5H11.5L10.5 21L18 10.5H12.5Z" fill="#fff"/>',
    [T.ONSHORE_GRID]: '<path d="M4 4H20V20H4ZM4 4L20 20M20 4L4 20M12 4V20M4 12H20" stroke="#fff" stroke-width="1.6" fill="none"/>',
    [T.LANDFALL]: '<path d="M2 17Q5 13 8 17T14 17T20 17M12 3V12M8 9L12 13L16 9" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>'
};
NODE_SVG[T.ONSHORE_SUBSTATION] = NODE_SVG[T.OFFSHORE_SUBSTATION];
NODE_SVG[T.GRID_POINT] = NODE_SVG[T.ONSHORE_GRID];
const MAIN_NODES = new Set([T.OFFSHORE_SUBSTATION, T.ONSHORE_GRID, T.LANDFALL, T.ONSHORE_SUBSTATION, T.GRID_POINT]);
/** One of these on the map; placing it again moves it. */
const SINGLE_NODES = new Set([T.LANDFALL, T.ONSHORE_SUBSTATION, T.GRID_POINT]);
const DRAW_MODES = { draw_area: ['areas', 'area'], draw_exclusion: ['exclusions', 'area'], draw_corridor: ['corridors', 'area'], draw_route: ['corridors', 'line'],
    draw_site: ['sites', 'area'] };          // the area of a substation: only reported with the event 'site'
const SHAPE_COLORS = { areas: '#1e88e5', exclusions: '#c62828', corridors: '#00897b', sites: '#6a1b9a' };
const HANDLE_ROOM = 46;              // pixels between two points of a shape from which on a new one is offered between them
const SELECTED_COLOR = '#ff9800';

const TILES = 'https://server.arcgisonline.com/ArcGIS/rest/services/';
const TRANSPARENT_PX = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==';

/** With a browser zoom such as 90 % the tiles do not end on whole pixels and thin light lines show between them: each one covers them. */
export function closeSeams({ tile, target }) {
    const { x, y } = target.getTileSize();
    tile.style.width = `${x + 1}px`;
    tile.style.height = `${y + 1}px`;
    tile.style.mixBlendMode = 'normal';
}

const clone = (o) => JSON.parse(JSON.stringify(o));
const isMulti = (e) => !!(e.originalEvent && (e.originalEvent.ctrlKey || e.originalEvent.shiftKey || e.originalEvent.metaKey));
const stop = (e) => L.DomEvent.stopPropagation(e); // the click on an element is not also one on the map

export class MapEditor {
    constructor(containerId, options = {}) {
        this.containerId = containerId;
        this.options = { defaultCenter: [54.5, 8.0], defaultZoom: 8, ...options };
        this.map = null;
        this.nodes = new Map(); // id -> { id, type, lat, lng, name, vn_kv, p_mw, ... }
        this.cables = new Map(); // id -> { id, from, to, coords, length_km, voltage_kv, r_ohm_per_km, x_ohm_per_km, ... }
        this.areas = new Map(); // id -> { id, name, coords } wind farm areas
        this.exclusions = new Map(); // id -> { id, name, coords } zones without cables and turbines
        this.corridors = new Map(); // id -> { id, name, coords, kind: 'area' | 'line', use } cable corridors and drawn routes
        this.markers = new Map(); // id -> L.Marker
        this.polylines = new Map(); // id -> L.Polyline
        this.shapes = new Map(); // id of an area, exclusion zone or corridor -> L.Polygon or L.Polyline
        this.mode = 'select'; // 'select' | 'select_box' | 'add_node' | 'draw_cable' | 'draw_area' | 'draw_exclusion' | 'draw_corridor' | 'draw_route' | 'draw_site' | 'pick_plot'
        this.nodeType = T.OFFSHORE_WIND_TURBINE;
        this.cableDrawFrom = null;
        this.cableDrawPoints = [];
        this.areaDrawPoints = [];
        this.temp = {}; // layers of the drawing in progress
        this.vertexHandles = [];
        this.selection = new Set(); // ids of nodes, cables, areas and exclusion zones
        this.highlight = null; // string number shown on its own, or null
        this._undo = [];
        this._redo = [];
        this._quiet = 0;
        this._listeners = { change: [], selection: [], mode: [], status: [], placed: [], pick: [], site: [], overlay: [] };
    }

    // ---- set-up ------------------------------------------------------------------------------------

    init() {
        const container = document.getElementById(this.containerId);
        if (!container) throw new Error(`Map container #${this.containerId} not found`);
        this.map = L.map(this.containerId, { doubleClickZoom: false })
            .setView(this.options.defaultCenter, this.options.defaultZoom);

        // Esri rasters need no key and are on a global CDN (note z/y/x order). The transparent errorTileUrl
        // avoids broken-image icons when a tile transiently fails (ad blockers / flaky networks).
        const layer = (path, attribution, extra = {}) => L.tileLayer(TILES + path + '/MapServer/tile/{z}/{y}/{x}', {
            attribution: `Tiles &copy; Esri &mdash; Source: ${attribution}`,
            maxZoom: 19, crossOrigin: true, errorTileUrl: TRANSPARENT_PX, ...extra
        }).on('tileloadstart', closeSeams);
        const bases = {
            Street: layer('World_Street_Map', 'Esri, Garmin, USGS, HERE, OpenStreetMap contributors'),
            'Sea depth': layer('Ocean/World_Ocean_Base', 'Esri, GEBCO, NOAA, Garmin and others', { maxNativeZoom: 10 }),
            Satellite: layer('World_Imagery', 'Esri, Maxar, Earthstar Geographics')
        };
        let wanted = 'Street';
        try { wanted = localStorage.getItem('electrisim-map-base') || wanted; } catch (e) { /* storage blocked */ }
        (bases[wanted] || bases.Street).addTo(this.map);
        const layers = L.control.layers(bases, null, { position: 'topright' }).addTo(this.map);
        this.powerGrid = addPowerInfrastructure(this.map, layers);
        L.control.scale({ imperial: false }).addTo(this.map);
        this.map.on('baselayerchange', (e) => {
            try { localStorage.setItem('electrisim-map-base', e.name); } catch (err) { /* storage blocked */ }
        });

        if (L.control.polylineMeasure) this.measureControl = L.control.polylineMeasure({
            unit: 'kilometres',
            measureControlTitleOn: 'Turn off measuring',
            measureControlTitleOff: 'Turn on measuring',
            measureControlLabel: 'km',
            showBearings: false,
            clearMeasurementsOnStop: false
        }).addTo(this.map);

        this.map.on('click', (e) => this._mapClick(e.latlng));
        this.map.on('dblclick', () => this.finishShape());
        this.map.on('mousemove', (e) => {
            if (this.mode === 'draw_cable' && this.cableDrawFrom) this._drawTempCable(e.latlng);
            else if (this._drawsShape() && this.areaDrawPoints.length) this._drawTempShape(e.latlng);
        });
        this.map.on('zoomend', () => this._refreshMarkers());
        this.map.on('zoomend moveend', () => this._showMidpoints());
        this._watchBox();
        return this;
    }

    on(event, fn) {
        if (this._listeners[event]) this._listeners[event].push(fn);
    }

    _emit(event, payload) {
        (this._listeners[event] || []).forEach((fn) => fn(payload));
    }

    // ---- changes, undo and redo ----------------------------------------------------------------------

    /** Run fn as one change: one undo step and one 'change' event. */
    transact(fn) {
        const before = this._quiet ? null : JSON.stringify(this.getData());
        this._quiet++;
        let result;
        try {
            result = fn();
        } finally {
            this._quiet--;
        }
        if (before !== null) {
            const after = this.getData();
            if (JSON.stringify(after) !== before) {
                this._undo.push(before);
                if (this._undo.length > UNDO_STEPS) this._undo.shift();
                this._redo = [];
                this._emit('change', after);
            }
        }
        return result;
    }

    canUndo() { return this._undo.length > 0; }
    canRedo() { return this._redo.length > 0; }
    undo() { this._travel(this._undo, this._redo); }
    redo() { this._travel(this._redo, this._undo); }

    _travel(from, to) {
        if (!from.length) return;
        this._cancelDrawing();
        to.push(JSON.stringify(this.getData()));
        this._fill(JSON.parse(from.pop()));
        this._emit('change', this.getData());
    }

    getData() {
        return {
            nodes: Array.from(this.nodes.values()),
            cables: Array.from(this.cables.values()),
            areas: Array.from(this.areas.values()),
            exclusions: Array.from(this.exclusions.values()),
            ...(this.corridors.size ? { corridors: Array.from(this.corridors.values()) } : {})
        };
    }

    /** Replace the map, as one undoable change. */
    loadData(data) {
        this.transact(() => this._fill(clone(data)));
    }

    _fill(data) {
        this._quiet++;
        try {
            this._removeAll();
            (data.areas || []).forEach((a) => this._insertShape(a, 'areas'));
            (data.exclusions || []).forEach((a) => this._insertShape(a, 'exclusions'));
            (data.corridors || []).forEach((a) => this._insertShape(a, 'corridors'));
            (data.nodes || []).forEach((n) => this.addNode(n));
            (data.cables || []).forEach((c) => this._insertCable(c));
            this.highlight = null;
        } finally {
            this._quiet--;
        }
        this._selectionChanged();
    }

    _removeAll() {
        [this.markers, this.polylines, this.shapes].forEach((layers) => {
            layers.forEach((l) => l.remove());
            layers.clear();
        });
        [this.nodes, this.cables, this.areas, this.exclusions, this.corridors, this.selection].forEach((c) => c.clear());
        this._showVertexHandles();
    }

    clear() {
        this.transact(() => this._removeAll());
        this._selectionChanged();
    }

    /** Show the whole map content. */
    fitView() {
        const points = [...this.nodes.values()].map((n) => [n.lat, n.lng]);
        [...this.areas.values(), ...this.exclusions.values(), ...this.corridors.values()].forEach((a) => points.push(...a.coords));
        if (points.length) this.map.fitBounds(L.latLngBounds(points).pad(0.12), { maxZoom: 13 });
    }

    // ---- modes and drawing ---------------------------------------------------------------------------

    setMode(mode, nodeType) {
        this._cancelDrawing();
        this.mode = mode;
        if (nodeType) this.nodeType = nodeType;
        if (mode !== 'select') this.clearSelection();
        const el = this.map.getContainer();
        el.style.cursor = mode === 'select' ? '' : 'crosshair';
        this._emit('mode', mode);
    }

    _drawsShape() {
        return this.mode in DRAW_MODES;
    }

    _cancelDrawing() {
        this.cableDrawFrom = null;
        this.cableDrawPoints = [];
        this.areaDrawPoints = [];
        Object.values(this.temp).forEach((l) => l.remove());
        this.temp = {};
        this._box = null;
    }

    /** Esc: drop the drawing in progress, else go back to Select. True when something was cancelled. */
    cancel() {
        if (this._box) {
            this._cancelDrawing();
            return true;
        }
        if (this.cableDrawFrom || this.areaDrawPoints.length) {
            this._cancelDrawing();
            this._emit('mode', this.mode);
            return true;
        }
        if (this.mode !== 'select') {
            this.setMode('select');
            return true;
        }
        if (this.selection.size) {
            this.clearSelection();
            return true;
        }
        return false;
    }

    _pixels(a, b) {
        return this.map.latLngToContainerPoint(a).distanceTo(this.map.latLngToContainerPoint(b));
    }

    _nodeNear(latlng, pixels = 16) {
        let closest = null;
        for (const node of this.nodes.values()) {
            const d = this._pixels(latlng, [node.lat, node.lng]);
            if (d < pixels) {
                pixels = d;
                closest = node;
            }
        }
        return closest;
    }

    _mapClick(latlng) {
        if (this.mode === 'add_node') this._placeNode(latlng);
        else if (this._drawsShape()) this._shapeClick(latlng);
        else if (this.mode === 'draw_cable') {
            const node = this._nodeNear(latlng);
            if (node) this._cableClick(node);
            else if (this.cableDrawFrom) {
                this.cableDrawPoints.push([latlng.lat, latlng.lng]);
                this._drawTempCable();
            }
        } else if (this.mode === 'pick_plot') this._emit('pick', latlng);
        else {
            this.clearSelection();
            if (this.mode === 'select') this.powerGrid.showAt(latlng);
        }
    }

    _cableClick(node) {
        if (!this.cableDrawFrom) {
            this.cableDrawFrom = node.id;
            this._emit('status', `Cable from ${node.name}: click the map for bends, then the other end. Esc cancels.`);
        } else if (this.cableDrawFrom === node.id) {
            this._cancelDrawing();
            this._emit('mode', this.mode);
        } else {
            const from = this.nodes.get(this.cableDrawFrom);
            const coords = [[from.lat, from.lng], ...this.cableDrawPoints, [node.lat, node.lng]];
            this._cancelDrawing();
            const id = this.addCable(from.id, node.id, coords);
            this._emit('status', `Cable from ${from.name} to ${node.name}: ${this.cables.get(id).length_km.toFixed(2)} km. ` +
                'Click the next start point, or Esc to finish.');
        }
    }

    _drawTempCable(mouse) {
        const from = this.nodes.get(this.cableDrawFrom);
        if (!from) return;
        const points = [[from.lat, from.lng], ...this.cableDrawPoints];
        if (mouse) points.push([mouse.lat, mouse.lng]);
        if (this.temp.line) this.temp.line.setLatLngs(points);
        else {
            this.temp.line = L.polyline(points, { color: '#e74c3c', weight: 3, opacity: 0.8, dashArray: '5, 10', interactive: false })
                .addTo(this.map);
        }
        this._emit('status', `Cable from ${from.name}: ${polylineLengthKm(points).toFixed(2)} km. ` +
            'Click the map for bends, then the other end. Esc cancels.');
    }

    _shapeClick(latlng) {
        const pts = this.areaDrawPoints;
        if (pts.length >= 3 && DRAW_MODES[this.mode][1] === 'area' && this._pixels(latlng, pts[0]) < 16) {
            this.finishShape();
            return;
        }
        // the second click of a double click
        if (pts.length && this._pixels(latlng, pts[pts.length - 1]) < 4) return;
        pts.push([latlng.lat, latlng.lng]);
        this._drawTempShape();
    }

    _drawTempShape(mouse) {
        const [kind, form] = DRAW_MODES[this.mode];
        const color = SHAPE_COLORS[kind];
        const line = form === 'line';
        const pts = [...this.areaDrawPoints];
        if (!this.temp.first) {
            this.temp.first = L.circleMarker(pts[0], { radius: 9, fillColor: '#4caf50', color: '#2e7d32', weight: 3, fillOpacity: 0.9 })
                .addTo(this.map);
            this.temp.first.on('click', (e) => { stop(e); if (!line) this.finishShape(); });
        }
        if (mouse) pts.push([mouse.lat, mouse.lng]);
        if (this.temp.shape) this.temp.shape.setLatLngs(pts);
        else {
            this.temp.shape = (line ? L.polyline : L.polygon)(pts, { color, fill: !line, fillColor: color, fillOpacity: 0.15, weight: 3, dashArray: '5, 10', interactive: false })
                .addTo(this.map);
        }
    }

    /** Close the polygon or end the line being drawn (first point, double click or Enter). */
    finishShape() {
        if (!this._drawsShape()) return false;
        const [kind, form] = DRAW_MODES[this.mode];
        if (this.areaDrawPoints.length < (form === 'line' ? 2 : 3)) {
            this._emit('status', form === 'line' ? 'A route needs at least two points.' : 'A polygon needs at least three corners.');
            return false;
        }
        const extra = kind === 'corridors' ? { kind: form, use: 'sea' } : {};
        const coords = this.areaDrawPoints.map((p) => [...p]);
        this._cancelDrawing();
        if (kind === 'sites') {
            this.setMode('select');
            this._emit('site', coords);
            return true;
        }
        const id = this.transact(() => this._insertShape({ coords, ...extra }, kind));
        this.setMode('select');
        this.select(id);
        return true;
    }

    // ---- areas and exclusion zones -------------------------------------------------------------------

    shapeOf(id) {
        return this.areas.get(id) || this.exclusions.get(id) || this.corridors.get(id) || null;
    }

    _insertShape(shape, kind) {
        const store = this[kind];
        const line = shape.kind === 'line';
        const id = shape.id || generateMapId({ areas: 'area', exclusions: 'exclusion', corridors: 'corridor' }[kind], store.keys());
        const number = store.size + 1;
        const label = { areas: 'Area', exclusions: 'Exclusion zone', corridors: line ? 'Cable route' : 'Cable corridor' }[kind];
        const a = { ...shape, id, name: shape.name || `${label} ${number}`, coords: shape.coords || [] };
        store.set(id, a);
        const poly = (line ? L.polyline : L.polygon)(a.coords, {}).addTo(this.map);
        poly.bindTooltip(() => escapeHtml(a.name), { sticky: true });
        poly.on('click', (e) => {
            stop(e);
            if (this.mode === 'select' && a.existing && this.onExistingCorridor) this.onExistingCorridor(e.latlng);    // the panel of the public corridors is open
            else if (this.mode === 'select') this.select(id, isMulti(e));
            else this._mapClick(e.latlng);
        });
        this.shapes.set(id, poly);
        this._styleShape(id);
        return id;
    }

    _styleShape(id) {
        const selected = this.selection.has(id);
        const zone = this.exclusions.has(id);
        const corridor = this.corridors.get(id);
        const color = selected ? SELECTED_COLOR : SHAPE_COLORS[zone ? 'exclusions' : corridor ? 'corridors' : 'areas'];
        const line = corridor?.kind === 'line';
        this.shapes.get(id)?.setStyle({
            color, fillColor: color, fill: !line, fillOpacity: zone ? 0.22 : corridor ? 0.12 : 0.08, weight: (selected ? 4 : 2) + (line ? 1 : 0),
            dashArray: zone ? '6, 5' : line ? '10, 6' : null
        });
        if (selected && line) this.shapes.get(id)?.bringToFront();
    }

    _showVertexHandles() {
        this.vertexHandles.forEach((h) => h.remove());
        this.vertexHandles = [];
        const [id] = this.selection;
        const shape = this.selection.size === 1 ? this.shapeOf(id) : null;
        this._showMidpoints();
        if (!shape) return;
        const line = shape.kind === 'line';
        shape.coords.forEach((c, i) => {
            const handle = L.marker(c, {
                draggable: true, zIndexOffset: 500, title: `Drag to move this ${line ? 'point' : 'corner'}. Right-click removes it.`,
                icon: L.divIcon({ className: 'map-vertex-handle', iconSize: [12, 12],
                    html: `<div style="width:12px;height:12px;box-sizing:border-box;background:#fff;border:2px solid ${SELECTED_COLOR};border-radius:2px;"></div>` })
            }).addTo(this.map);
            const moved = () => {
                const p = handle.getLatLng();
                return shape.coords.map((q, k) => (k === i ? [p.lat, p.lng] : q));
            };
            handle.on('drag', () => this.shapes.get(id)?.setLatLngs(moved()));
            handle.on('dragend', () => {
                const coords = moved();
                // the end of a route that is dropped on an element is joined to it
                const node = line && (i === 0 || i === coords.length - 1) && this._nodeNear(handle.getLatLng());
                if (node) coords[i] = [node.lat, node.lng];
                this._reshape(id, coords);
            });
            const remove = (e) => {
                L.DomEvent.stop(e);
                if (shape.coords.length > (line ? 2 : 3)) this._reshape(id, shape.coords.filter((_, k) => k !== i));
                else this._emit('status', line ? 'A route needs at least two points.' : 'A polygon needs at least three corners.');
            };
            handle.on('contextmenu', remove);
            handle.on('dblclick', remove);
            this.vertexHandles.push(handle);
        });
    }

    /** Small circles between the points of the selected shape: dragging one adds a point there. */
    _showMidpoints() {
        (this.midpoints || []).forEach((h) => h.remove());
        this.midpoints = [];
        const [id] = this.selection;
        const shape = this.selection.size === 1 && this.mode === 'select' ? this.shapeOf(id) : null;
        if (!shape) return;
        const { coords } = shape;
        const view = this.map.getBounds().pad(0.1);
        for (let i = shape.kind === 'line' ? 1 : 0; i < coords.length; i++) {
            const [a, b] = [coords[(i || coords.length) - 1], coords[i]];
            const middle = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
            if (this._pixels(a, b) < HANDLE_ROOM || !view.contains(middle)) continue;
            const handle = L.marker(middle, {
                draggable: true, zIndexOffset: 400, title: 'Drag to add a point here',
                icon: L.divIcon({ className: 'map-midpoint-handle', iconSize: [12, 12],
                    html: `<div style="width:12px;height:12px;box-sizing:border-box;background:#fff;border:2px solid ${SELECTED_COLOR};border-radius:50%;opacity:.75"></div>` })
            }).addTo(this.map);
            const added = () => { const p = handle.getLatLng(); return [...coords.slice(0, i), [p.lat, p.lng], ...coords.slice(i)]; };
            handle.on('drag', () => this.shapes.get(id)?.setLatLngs(added()));
            handle.on('dragend', () => this._reshape(id, added()));
            this.midpoints.push(handle);
        }
    }

    /** New points for a shape, as one change. A proposed cable route becomes the user's own with it. */
    _reshape(id, coords) {
        const shape = this.shapeOf(id);
        this.transact(() => {
            shape.coords = coords;
            if (shape.auto) { delete shape.auto; shape.changed = true; }
        });
        this.shapes.get(id)?.setLatLngs(coords);
        this._showVertexHandles();
    }

    /** The cable route drawn within some pixels of a place, or null. */
    _routeNear(latlng, pixels = 10) {
        const p = this.map.latLngToContainerPoint(latlng);
        let best = null;
        this.corridors.forEach((c) => {
            if (c.kind !== 'line') return;
            const at = c.coords.map((q) => this.map.latLngToContainerPoint(q));
            for (let i = 1; i < at.length; i++) {
                const d = L.LineUtil.pointToSegmentDistance(p, at[i - 1], at[i]);
                if (d <= (best?.d ?? pixels)) best = { id: c.id, d };
            }
        });
        return best?.id || null;
    }

    /** Turbines on a regular grid in the area; turbines placed there before are replaced. */
    placeTurbinesInArea(areaId, options) {
        const area = this.areas.get(areaId);
        if (!area) return { placed: 0 };
        const { count, minDistKm, angleDeg, staggered, p_mw } = options;
        return this.transact(() => {
            [...this.nodes.values()].filter((n) => n.area_id === areaId).forEach((n) => this._dropNode(n.id));
            const zones = [...this.exclusions.values()].map((z) => z.coords);
            const others = [...this.nodes.values()].filter((n) =>
                n.type === T.OFFSHORE_SUBSTATION || n.type === T.OFFSHORE_WIND_TURBINE);
            const avoid = (lat, lng) => zones.some((z) => nearPolygon(lat, lng, z, ZONE_MARGIN_KM)) ||
                others.some((n) => distanceKm(lat, lng, n.lat, n.lng) <
                    (n.type === T.OFFSHORE_SUBSTATION ? MIN_SUBSTATION_DISTANCE_KM : minDistKm));
            const positions = placeTurbinesInPolygon(area.coords, count, minDistKm, { angleDeg, staggered, avoid });
            const used = this._names();
            positions.forEach((p) => {
                const name = nextName('WT', used);
                used.add(name);
                this.addNode({ ...p, type: T.OFFSHORE_WIND_TURBINE, name, vn_kv: 66, p_mw, area_id: areaId });
            });
            Object.assign(area, { turbineCount: count, minDistanceKm: minDistKm, angleDeg, staggered, p_mw });
            return { placed: positions.length };
        });
    }

    // ---- nodes -----------------------------------------------------------------------------------------

    _names() {
        return new Set([...this.nodes.values()].map((n) => n.name));
    }

    _placeNode(latlng) {
        const type = this.nodeType;
        if (type === T.OFFSHORE_SUBSTATION || type === T.OFFSHORE_WIND_TURBINE) {
            const other = type === T.OFFSHORE_SUBSTATION ? T.OFFSHORE_WIND_TURBINE : T.OFFSHORE_SUBSTATION;
            for (const n of this.nodes.values()) {
                if (n.type === other && distanceKm(latlng.lat, latlng.lng, n.lat, n.lng) < MIN_SUBSTATION_DISTANCE_KM) {
                    this._emit('status', `Keep at least ${MIN_SUBSTATION_DISTANCE_KM} km between an offshore substation and a wind turbine.`);
                    return;
                }
            }
        }
        const farm = [...this.nodes.values()].some((n) => n.type === T.OFFSHORE_SUBSTATION || n.type === T.OFFSHORE_WIND_TURBINE);
        const vn = type === T.OFFSHORE_WIND_TURBINE || type === T.WIND_TURBINE ? 66 : type === T.ONSHORE_GRID && farm ? 275 : 110;
        const there = SINGLE_NODES.has(type) ? [...this.nodes.values()].find((n) => n.type === type) : null;
        if (there) this.update(there.id, { lat: latlng.lat, lng: latlng.lng });
        const id = there ? there.id : this.transact(() => this.addNode({ type, lat: latlng.lat, lng: latlng.lng, vn_kv: vn }));
        // mostly there is one of these: a second click would rather be a mistake
        if (MAIN_NODES.has(type)) this.setMode('select');
        this._emit('placed', this.nodes.get(id));
    }

    addNode(node) {
        const info = NODE_INFO[node.type] || NODE_INFO[T.BUS];
        const n = {
            ...node,
            id: node.id || generateMapId('node', this.nodes.keys()),
            type: node.type || T.BUS,
            vn_kv: node.vn_kv || 110,
            p_mw: node.p_mw ?? info[4]
        };
        if (!n.name) n.name = SINGLE_NODES.has(n.type) && !this._names().has(info[3]) ? info[3] : nextName(info[3], this._names());
        return this.transact(() => {
            this.nodes.set(n.id, n);
            const marker = L.marker([n.lat, n.lng], { draggable: true, icon: this._icon(n), zIndexOffset: MAIN_NODES.has(n.type) ? 2000 : 0 }).addTo(this.map);
            marker.bindTooltip(() => `<b>${escapeHtml(n.name)}</b><br>${nodeDisplayName(n.type)}` +
                (NODE_TYPES_WITH_MW.has(n.type) ? `<br>${escapeHtml(n.p_mw)} MW` : ''), { direction: 'top', offset: [0, -10] });
            marker.on('click', (e) => {
                stop(e);
                if (this.mode === 'draw_cable') this._cableClick(n);
                else if (this.mode === 'select') this.select(n.id, isMulti(e));
                else this._mapClick(e.latlng);
            });
            marker.on('drag', () => this._moveCableEnds(n, marker.getLatLng(), false));
            marker.on('dragend', () => this.transact(() => {
                const p = marker.getLatLng();
                n.lat = p.lat;
                n.lng = p.lng;
                this._moveCableEnds(n, p, true);
            }));
            this.markers.set(n.id, marker);
            return n.id;
        });
    }

    /** Change fields of a node, a cable, an area or an exclusion zone. */
    update(id, fields) {
        this.transact(() => {
            const node = this.nodes.get(id);
            const cable = this.cables.get(id);
            const item = node || cable || this.shapeOf(id);
            if (!item) return;
            Object.assign(item, fields);
            if (node && ('lat' in fields || 'lng' in fields)) {
                this.markers.get(id).setLatLng([node.lat, node.lng]);
                this._moveCableEnds(node, node, true);
            }
        });
        this._refresh(id);
    }

    /** The rated power of every offshore wind turbine follows the input data; not a step to undo. */
    setTurbinePower(mw) {
        for (const n of this.nodes.values()) if (n.type === T.OFFSHORE_WIND_TURBINE) n.p_mw = mw;
        for (const a of this.areas.values()) if (a.p_mw !== undefined) a.p_mw = mw;
    }

    /** The cable keeps its bends; only the end at the node moves. */
    _moveCableEnds(node, latlng, commit) {
        for (const cable of this.cables.values()) {
            if (cable.from !== node.id && cable.to !== node.id) continue;
            const coords = cable.coords.map((c) => [...c]);
            if (cable.from === node.id) coords[0] = [latlng.lat, latlng.lng];
            if (cable.to === node.id) coords[coords.length - 1] = [latlng.lat, latlng.lng];
            this.polylines.get(cable.id)?.setLatLngs(coords);
            if (commit) {
                cable.coords = coords;
                cable.length_km = polylineLengthKm(coords) * (cable.length_factor || 1) + (cable.length_extra_km || 0);
            }
        }
    }

    _dropNode(id) {
        for (const [cableId, cable] of [...this.cables]) {
            if (cable.from === id || cable.to === id) this._dropCable(cableId);
        }
        this.markers.get(id)?.remove();
        this.markers.delete(id);
        this.nodes.delete(id);
        this.selection.delete(id);
    }

    _icon(n) {
        const zoom = this.map.getZoom();
        const base = zoom < 9 ? 12 : zoom < 11 ? 16 : zoom < 12 ? 20 : 26;
        const main = MAIN_NODES.has(n.type);
        const size = main ? Math.max(24, base + 4) : NODE_SVG[n.type] ? base : Math.max(20, base);
        const [, text, color] = NODE_INFO[n.type] || NODE_INFO[T.BUS];
        const selected = this.selection.has(n.id);
        const symbol = NODE_SVG[n.type]
            ? `<svg viewBox="0 0 24 24" width="${Math.round(size * 0.75)}" height="${Math.round(size * 0.75)}">${NODE_SVG[n.type]}</svg>`
            : escapeHtml(text || '▣');
        const label = zoom >= 12 || main
            ? `<div style="position:absolute;top:${size + 1}px;left:50%;transform:translateX(-50%);font:600 11px Arial,sans-serif;color:#1b2733;white-space:nowrap;text-shadow:0 0 3px #fff,0 0 3px #fff,0 0 3px #fff;">${escapeHtml(n.name)}</div>`
            : '';
        return L.divIcon({
            className: 'map-node-marker',
            html: `<div style="width:${size}px;height:${size}px;box-sizing:border-box;border-radius:${main ? '5px' : '50%'};background:${selected ? SELECTED_COLOR : color};border:${selected ? '2px solid #333' : `${size < 16 ? 1 : 2}px solid #fff`};box-shadow:0 1px 4px rgba(0,0,0,0.35);display:flex;align-items:center;justify-content:center;font-size:12px;color:#fff;">${symbol}</div>${label}`,
            iconSize: [size, size],
            iconAnchor: [size / 2, size / 2]
        });
    }

    _refreshMarkers() {
        for (const [id, marker] of this.markers) marker.setIcon(this._icon(this.nodes.get(id)));
    }

    // ---- cables ----------------------------------------------------------------------------------------

    addCable(fromId, toId, coords = null, fields = {}) {
        const from = this.nodes.get(fromId);
        const to = this.nodes.get(toId);
        if (!from || !to || fromId === toId) return null;
        return this.transact(() => this._insertCable({
            ...fields, from: fromId, to: toId, coords: coords || [[from.lat, from.lng], [to.lat, to.lng]]
        }));
    }

    _insertCable(c) {
        const from = this.nodes.get(c.from);
        const to = this.nodes.get(c.to);
        if (!from || !to) return null;
        const id = c.id && !this.cables.has(c.id) ? c.id : generateMapId('cable', this.cables.keys());
        const coords = c.coords && c.coords.length > 1 ? c.coords : [[from.lat, from.lng], [to.lat, to.lng]];
        const kv = (n, other) => (n.type === T.OFFSHORE_SUBSTATION
            ? (other.type === T.OFFSHORE_WIND_TURBINE ? other.vn_kv : Number(n.hv_kv) || 275) : n.vn_kv || 110);
        const cable = {
            r_ohm_per_km: 0.122, x_ohm_per_km: 0.112, max_i_ka: 0.5,
            ...c,
            id, coords,
            length_km: c.length_km ?? polylineLengthKm(coords),
            voltage_kv: c.voltage_kv ?? Math.min(kv(from, to), kv(to, from))
        };
        if (cable.is_array === undefined && id.startsWith('array_')) cable.is_array = true;      // maps of earlier versions
        this.cables.set(id, cable);
        const line = L.polyline(coords, cableStyle(cable)).addTo(this.map);
        line.bindTooltip(() => this._cableTooltip(cable), { sticky: true });
        line.on('click', (e) => {
            stop(e);
            if (this.mode === 'select') this.select(id, isMulti(e));
            else this._mapClick(e.latlng);
        });
        this.polylines.set(id, line);
        return id;
    }

    _cableTooltip(c) {
        const name = (id) => escapeHtml(this.nodes.get(id)?.name || id);
        const lines = [`<b>${name(c.from)} – ${name(c.to)}</b>`, `${c.length_km.toFixed(2)} km, ${escapeHtml(c.voltage_kv)} kV`];
        if (c.cable_type) lines.push(escapeHtml(c.cable_type));
        if (c.load_mw !== undefined) {
            lines.push(c.normally_open ? 'Normally open link of a ring'
                : `${Number(c.load_mw).toFixed(1)} MW from ${escapeHtml(c.turbines)} turbine(s), ${Number(c.loading_pct).toFixed(0)} % loaded`);
        }
        if (c.passes && c.passes.length) lines.push(`Passes ${c.passes.map(name).join(', ')} without a connection`);
        return lines.join('<br>');
    }

    _dropCable(id) {
        this.polylines.get(id)?.remove();
        this.polylines.delete(id);
        this.cables.delete(id);
        this.selection.delete(id);
    }

    arrayCables() {
        return [...this.cables.values()].filter((c) => c.is_array);
    }

    /** Replace all array cables. preview: show them without an undo step (layouts found during a run). */
    setArrayCables(cables, preview = false) {
        const replace = () => {
            this.arrayCables().forEach((c) => this._dropCable(c.id));
            cables.forEach((c) => this._insertCable(clone(c)));
            this.highlight = null;
        };
        if (!preview) {
            this.transact(replace);
            return;
        }
        this._quiet++;
        try { replace(); } finally { this._quiet--; }
    }

    /** Show one string and dim the other array cables; null shows all. */
    highlightString(number) {
        this.highlight = number;
        this._styleCables();
    }

    _styleCables() {
        for (const [id, line] of this.polylines) {
            const cable = this.cables.get(id);
            const style = cableStyle(cable);
            if (this.selection.has(id)) Object.assign(style, { color: SELECTED_COLOR, weight: 6, opacity: 1 });
            else if (this.highlight !== null && cable.is_array) {
                if (cable.string === this.highlight) style.weight += 3;
                else style.opacity = 0.18;
            }
            line.setStyle(style);
        }
    }

    /** Lines on top of the map that are not part of it, such as the routes of a calculated design.
     *  [{ coords, color, weight, dashArray, tooltip, info }], with one point in coords a dot; an empty list removes them. A click on
     *  a line with info selects the cable route under it; without one the event 'overlay' has the info. */
    showOverlay(lines = []) {
        (this.overlayLines || []).forEach((l) => l.remove());
        this.overlayLines = lines.map(({ coords, tooltip, color = '#333', weight = 4, dashArray = null, info = null }) => {
            const line = (coords.length === 1 ? L.circleMarker(coords[0], { radius: 9, color: '#fff', weight: 2, fillColor: color, fillOpacity: 1 })
                : L.polyline(coords, { color, weight, dashArray, opacity: 0.9 })).addTo(this.map);
            if (tooltip) line.bindTooltip(escapeHtml(tooltip), { sticky: true });
            line.on('click', (e) => {
                stop(e);
                const route = this.mode === 'select' && info ? this._routeNear(e.latlng) : null;
                if (route) this.select(route, isMulti(e));
                else if (this.mode === 'select' && info) {
                    this.clearSelection();
                    this._emit('overlay', info);
                } else this._mapClick(e.latlng);
            });
            return line;
        });
    }

    // ---- selection -------------------------------------------------------------------------------------

    select(id, add = false) {
        if (add) {
            if (!this.selection.delete(id)) this.selection.add(id);
        } else {
            this.selection.clear();
            this.selection.add(id);
        }
        this._selectionChanged();
    }

    /** Select these elements, or add them to the selection. */
    selectMany(ids, add = false) {
        if (!add) this.selection.clear();
        ids.forEach((id) => this.selection.add(id));
        this._selectionChanged();
        if (this.selection.size) this._emit('status', `${this.selection.size} element${this.selection.size === 1 ? '' : 's'} selected. Delete removes ${this.selection.size === 1 ? 'it' : 'them'}, Esc clears the selection.`);
    }

    selectAll() {
        if (this.mode !== 'select') this.setMode('select');
        this.selectMany([...this.nodes.keys(), ...this.cables.keys(), ...this.shapes.keys()]);
    }

    /** The elements by kind: [{ name, ids }]. Without ids: everything on the map. */
    kinds(ids = [...this.nodes.keys(), ...this.cables.keys(), ...this.shapes.keys()]) {
        const out = new Map();
        ids.forEach((id) => {
            const node = this.nodes.get(id);
            const corridor = this.corridors.get(id);
            const name = node ? nodeDisplayName(node.type) : this.cables.has(id) ? (this.cables.get(id).is_array ? 'Array cable' : 'Cable')
                : this.areas.has(id) ? 'Wind farm area' : this.exclusions.has(id) ? 'Exclusion zone' : corridor?.kind === 'line' ? 'Cable route' : 'Cable corridor';
            out.set(name, [...(out.get(name) || []), id]);
        });
        return [...out].map(([name, list]) => ({ name, ids: list }));
    }

    /** Elements inside the box between two corners: nodes, and cables and shapes that lie in it completely. */
    inBox(a, b) {
        const [south, north] = [Math.min(a[0], b[0]), Math.max(a[0], b[0])];
        const [west, east] = [Math.min(a[1], b[1]), Math.max(a[1], b[1])];
        const inside = ([lat, lng]) => lat >= south && lat <= north && lng >= west && lng <= east;
        return [...[...this.nodes.values()].filter((n) => inside([n.lat, n.lng])),
            ...[...this.cables.values(), ...this.areas.values(), ...this.exclusions.values(), ...this.corridors.values()].filter((x) => x.coords.length && x.coords.every(inside))].map((x) => x.id);
    }

    /** Selection box: drag in the mode 'select_box', or with Shift in 'select' (instead of Leaflet's box zoom). */
    _watchBox() {
        const el = this.map.getContainer();
        this.map.boxZoom.disable();
        const wanted = (e) => (this.mode === 'select_box' || (this.mode === 'select' && e.shiftKey)) && !e.button && !this.measureControl?._measuring && !e.target.closest?.('.leaflet-control');
        const point = (e) => {
            const r = el.getBoundingClientRect();
            return this.map.containerPointToLatLng([Math.max(0, Math.min(r.width, e.clientX - r.left)), Math.max(0, Math.min(r.height, e.clientY - r.top))]);
        };
        let swallow = false;            // the click that follows a drag
        const still = (e) => { if (this._box || wanted(e)) { e.stopPropagation(); if (e.type === 'mousedown') e.preventDefault(); } };
        el.addEventListener('pointerdown', (e) => {
            swallow = false;
            if (!wanted(e)) return;
            e.stopPropagation();        // neither the map nor a marker is dragged
            this._box = { x: e.clientX, y: e.clientY, from: point(e), id: e.pointerId, moved: false };
        }, true);
        el.addEventListener('mousedown', still, true);
        el.addEventListener('touchstart', still, true);
        el.addEventListener('pointermove', (e) => {
            const box = this._box;
            if (!box || e.pointerId !== box.id) return;
            if (!box.moved && Math.hypot(e.clientX - box.x, e.clientY - box.y) < 5) return;
            if (!box.moved) {
                box.moved = true;
                el.setPointerCapture(e.pointerId);
                this.temp.box = L.rectangle([box.from, box.from], { color: SELECTED_COLOR, weight: 2, dashArray: '6 4', fillOpacity: 0.12, interactive: false }).addTo(this.map);
            }
            e.stopPropagation();
            this.temp.box?.setBounds(L.latLngBounds(box.from, point(e)));
        }, true);
        const end = (e) => {
            const box = this._box;
            if (!box || e.pointerId !== box.id) return;
            const tool = this.mode === 'select_box';
            const to = point(e);
            const add = e.ctrlKey || e.metaKey || (e.shiftKey && tool);
            this._cancelDrawing();
            if (tool) this.setMode('select');           // without a drag the click selects one element as usual
            if (!box.moved || e.type === 'pointercancel') return;
            swallow = true;
            const ids = this.inBox([box.from.lat, box.from.lng], [to.lat, to.lng]);
            this.selectMany(ids, add);
            if (!ids.length) this._emit('status', 'No element lies in the box. Areas, corridors and cables must be inside it completely.');
        };
        el.addEventListener('pointerup', end, true);
        el.addEventListener('pointercancel', end, true);
        el.addEventListener('click', (e) => { if (swallow) { swallow = false; e.stopPropagation(); e.preventDefault(); } }, true);
    }

    clearSelection() {
        if (!this.selection.size) return;
        this.selection.clear();
        this._selectionChanged();
    }

    _selectionChanged() {
        this._refreshMarkers();
        this._styleCables();
        this.shapes.forEach((_, id) => this._styleShape(id));
        this._showVertexHandles();
        this._emit('selection', [...this.selection]);
    }

    _refresh(id) {
        if (this.markers.has(id)) this.markers.get(id).setIcon(this._icon(this.nodes.get(id)));
        this._styleCables();
    }

    _dropShape(id) {
        this.shapes.get(id)?.remove();
        this.shapes.delete(id);
        this.areas.delete(id);
        this.exclusions.delete(id);
        this.corridors.delete(id);
        this.selection.delete(id);
    }

    deleteSelected() {
        const ids = [...this.selection];
        if (!ids.length) return 0;
        this.transact(() => ids.forEach((id) => {
            if (this.nodes.has(id)) this._dropNode(id);
            else if (this.cables.has(id)) this._dropCable(id);
            else this._dropShape(id);
        }));
        this.selection.clear();
        this._selectionChanged();
        return ids.length;
    }

    destroy() {
        this._listeners = {};
        this._cancelDrawing();
        this._removeAll();
        this.showOverlay([]);
        if (this.measureControl) this.map.removeControl(this.measureControl);
        this.map.remove();
        this.map = null;
    }
}
