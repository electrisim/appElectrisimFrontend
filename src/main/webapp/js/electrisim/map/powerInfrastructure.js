/**
 * Power grid of Open Infrastructure Map (openinframap.org) as a layer of the maps: lines and cables by voltage,
 * substations, power plants and wind turbines, with a legend and the data of what is clicked.
 * The data is from OpenStreetMap (ODbL). The tiles are vector tiles (Mapbox Vector Tile, protobuf), read and drawn here;
 * nothing is requested before the user switches the layer on.
 */
import { escapeHtml } from '../utils/htmlEscape.js?v=82651b2fd5';

const TILE_URL = 'https://openinframap.org/map/power/';
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors, ' +
    '<a href="https://openinframap.org/copyright" target="_blank" rel="noopener">Open Infrastructure Map</a>';
export const POWER_LAYER_NAME = 'Power grid (Open Infrastructure Map)';
const STORE = 'electrisim-map-power-grid';
const TILE_SIZE = 512; // one tile covers four of the raster tiles, so it is the tile of one zoom step less
const MIN_ZOOM = 5;

/** [from kV, colour, legend text], the voltage classes and colours of Open Infrastructure Map */
export const VOLTAGE_CLASSES = [
    [550, '#00a3b0', '550 kV and more'], [310, '#B54EB2', '310 to 550 kV'], [220, '#C73030', '220 to 310 kV'],
    [132, '#B55D00', '132 to 220 kV'], [52, '#9a870d', '52 to 132 kV'], [25, '#3f9a3f', '25 to 52 kV'],
    [10, '#4f7fa8', '10 to 25 kV'], [0, '#7A7A85', 'below 10 kV or unknown']
];
const HVDC = '#4E01B5';
const PLANT = '#8a6d3b';

// ---- vector tiles ------------------------------------------------------------------------------------

/** Calls on(field, value) for every field of a protobuf message; value is a number or the bytes. */
function readFields(bytes, on) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const at = { p: 0 };
    while (at.p < bytes.length) {
        const tag = varint(bytes, at);
        const field = Math.floor(tag / 8);
        const wire = tag & 7;
        if (wire === 0) on(field, varint(bytes, at));
        else if (wire === 2) {
            const length = varint(bytes, at);
            on(field, bytes.subarray(at.p, at.p + length));
            at.p += length;
        } else if (wire === 5) {
            on(field, view.getFloat32(at.p, true));
            at.p += 4;
        } else if (wire === 1) {
            on(field, view.getFloat64(at.p, true));
            at.p += 8;
        } else throw new Error('Not a vector tile');
    }
}

function varint(bytes, at) {
    let result = 0;
    let factor = 1;
    let byte;
    do {
        if (at.p >= bytes.length) throw new Error('Not a vector tile');
        byte = bytes[at.p++];
        result += (byte & 127) * factor;
        factor *= 128;
    } while (byte & 128);
    return result;
}

const numbers = (bytes) => {
    const at = { p: 0 };
    const list = [];
    while (at.p < bytes.length) list.push(varint(bytes, at));
    return list;
};
const zigzag = (n) => (n % 2 ? -(n + 1) / 2 : n / 2);

/** The parts of a geometry: arrays of [x, y] in the units of the tile. */
function parts(commands) {
    const result = [];
    let [x, y, i] = [0, 0, 0];
    while (i < commands.length) {
        const command = commands[i] & 7;
        let count = commands[i++] >> 3;
        if (command === 7) {
            const ring = result[result.length - 1];
            if (ring) ring.push(ring[0]);
            continue;
        }
        while (count-- > 0) {
            x += zigzag(commands[i++]);
            y += zigzag(commands[i++]);
            if (command === 1) result.push([]);
            result[result.length - 1].push([x, y]);
        }
    }
    return result;
}

/** { layer name: [{ props, parts }] } with coordinates from 0 to 1 across the tile. */
export function decodeTile(buffer) {
    const text = new TextDecoder();
    const layers = {};
    readFields(new Uint8Array(buffer), (field, layer) => {
        if (field !== 3) return;
        let name = '';
        let extent = 4096;
        const [keys, values, features] = [[], [], []];
        readFields(layer, (f, v) => {
            if (f === 1) name = text.decode(v);
            else if (f === 2) features.push(v);
            else if (f === 3) keys.push(text.decode(v));
            else if (f === 4) readFields(v, (kind, value) => values.push(kind === 1 ? text.decode(value) : kind === 6 ? zigzag(value) : value));
            else if (f === 5) extent = v;
        });
        layers[name] = features.map((bytes) => {
            const props = {};
            let shape = [];
            readFields(bytes, (f, v) => {
                if (f === 2) {
                    const tags = numbers(v);
                    for (let i = 0; i + 1 < tags.length; i += 2) props[keys[tags[i]]] = values[tags[i + 1]];
                } else if (f === 4) shape = parts(numbers(v)).map((part) => part.map(([x, y]) => [x / extent, y / extent]));
            });
            return { props, parts: shape };
        });
    });
    return layers;
}

// ---- what is shown and how ---------------------------------------------------------------------------

export const voltages = (props) => [props.voltage, props.voltage_2, props.voltage_3].map(Number).filter((v) => v > 0);
const isDc = (props) => props.frequency !== undefined && props.frequency !== '' && Number(props.frequency) === 0;
export const colorOf = (props) => (isDc(props) ? HVDC : VOLTAGE_CLASSES.find(([from]) => (voltages(props)[0] || 0) >= from - 0.01)[1]);

/** Lower voltages appear as the map is zoomed in. */
export function visibleAt(zoom, props) {
    const kv = voltages(props)[0] || 0;
    return zoom >= (kv > 199 ? 0 : kv > 99 ? 6 : kv > 49 ? 7 : kv > 24 ? 9 : kv > 9 ? 11 : 12);
}
const labelAt = (zoom, props) => zoom >= [[399, 8], [199, 9], [99, 11], [49, 13], [-1, 14]].find(([kv]) => (voltages(props)[0] || 0) > kv)[1];

const buried = (props) => props.location === 'underground' || props.location === 'underwater' || Number(props.tunnel) === 1;
const kvText = (props) => [...new Set(voltages(props))].map((v) => String(Math.round(v * 10) / 10)).join('/') + ' kV';

/** Title and lines of text for the popup. */
export function describe(layer, props) {
    const rows = [];
    let title;
    if (layer === 'power_line') {
        title = props.line === 'busbar' ? 'Busbar' : props.location === 'underwater' ? 'Submarine cable' : buried(props) ? 'Underground cable' : 'Overhead line';
        const circuits = Number(props.circuits);
        if (circuits > 1) rows.push(`${circuits} circuits`);
    } else if (layer.startsWith('power_substation')) title = props.substation === 'converter' ? 'Converter station' : 'Substation';
    else {
        const source = props.source ? String(props.source).replace(/;/g, ', ') : '';
        const unit = layer.startsWith('power_generator') ? (source === 'wind' ? 'Wind turbine' : 'Generator') : source === 'wind' ? 'Wind farm' : 'Power plant';
        title = unit + (source && source !== 'wind' ? ` (${source})` : '');
        if (Number(props.output) > 0) rows.push(`${Math.round(Number(props.output) * 100) / 100} MW`);
    }
    if (voltages(props).length) rows.unshift(kvText(props) + (isDc(props) ? ' DC' : ''));
    else if (!/plant|generator/.test(layer)) rows.unshift('Voltage not in the data');
    if (Number(props.construction)) rows.push('Under construction');
    if (Number(props.disused)) rows.push('Out of use');
    return { title, name: props.name ? String(props.name) : '', rows };
}

/** Address of the element in OpenStreetMap; relations have negative numbers. */
export const osmUrl = ({ osm_id: id, is_node: node }) =>
    `https://www.openstreetmap.org/${Number(node) ? 'node' : id < 0 ? 'relation' : 'way'}/${Math.abs(id)}`;

function toSegment([px, py], [ax, ay], [bx, by]) {
    const [dx, dy] = [bx - ax, by - ay];
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}
function inside([x, y], ring) {
    let is = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [[xi, yi], [xj, yj]] = [ring[i], ring[j]];
        if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) is = !is;
    }
    return is;
}

/** Order of drawing (first is at the bottom); the reverse is the order in the popup. */
const DRAWN = ['power_plant', 'power_substation', 'power_line', 'power_plant_point', 'power_generator', 'power_substation_point'];
const isArea = (layer) => layer === 'power_plant' || layer === 'power_substation';
const isPoint = (layer) => /_point$|generator$/.test(layer);

/** The features of a tile that are shown at this zoom. */
export function shownFeatures(layers, zoom) {
    const stations = (props) => visibleAt(zoom, props) && (props.substation !== 'transition' || zoom >= 14);
    const shown = {
        power_plant: () => zoom >= 8,
        power_substation: stations,
        power_substation_point: stations,
        power_line: (props) => visibleAt(zoom, props) && (!props.line || zoom >= 14),
        power_plant_point: (props) => zoom >= (Number(props.output) >= 100 ? 7 : Number(props.output) >= 10 ? 9 : 12),
        power_generator: (props) => zoom >= (props.source === 'wind' ? 10 : 14)
    };
    return DRAWN.flatMap((layer) => (layers[layer] || []).filter((f) => f.parts.length && shown[layer](f.props)).map((f) => ({ layer, ...f })));
}

/** Features within `reach` (part of the tile) of a point of the tile, the most important first, each element once. */
export function featuresAt(features, point, reach) {
    const hits = features.filter(({ layer, parts: shape }) => {
        if (isPoint(layer)) return shape.some((p) => p.some(([x, y]) => Math.hypot(x - point[0], y - point[1]) <= reach * 1.4));
        if (isArea(layer)) return shape.reduce((is, ring) => is !== inside(point, ring), false);
        return shape.some((line) => line.some((b, i) => i && toSegment(point, line[i - 1], b) <= reach));
    });
    const seen = new Set();
    // Every line of a substation ends at it: a click on the substation means the substation.
    const station = hits.some(({ layer }) => layer === 'power_substation_point');
    return hits.filter(({ layer }) => !station || layer !== 'power_line').sort((a, b) => DRAWN.indexOf(b.layer) - DRAWN.indexOf(a.layer) || (voltages(b.props)[0] || 0) - (voltages(a.props)[0] || 0))
        .filter(({ props }) => !seen.has(props.osm_id) && seen.add(props.osm_id));
}

// ---- drawing -----------------------------------------------------------------------------------------

function trace(ctx, shape, size) {
    ctx.beginPath();
    shape.forEach((part) => part.forEach(([x, y], i) => (i ? ctx.lineTo(x * size, y * size) : ctx.moveTo(x * size, y * size))));
}

function draw(ctx, features, size, zoom) {
    ctx.lineJoin = 'round';
    const widthOf = (props) => (0.7 + Math.min(voltages(props)[0] || 0, 500) / 250) * Math.min(1.5, Math.max(0.6, zoom / 10));
    const lines = features.filter((f) => f.layer === 'power_line').sort((a, b) => (voltages(a.props)[0] || 0) - (voltages(b.props)[0] || 0));
    features.filter((f) => isArea(f.layer)).forEach(({ layer, props, parts: shape }) => {
        const color = layer === 'power_plant' ? PLANT : colorOf(props);
        trace(ctx, shape, size);
        ctx.globalAlpha = 0.15;
        ctx.fillStyle = color;
        ctx.fill('evenodd');
        ctx.globalAlpha = 0.8;
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.stroke();
    });
    ctx.strokeStyle = '#fff'; // light edge, so that the lines can be read on the satellite picture as well
    ctx.globalAlpha = 0.6;
    lines.forEach(({ props, parts: shape }) => {
        trace(ctx, shape, size);
        ctx.lineWidth = widthOf(props) + 1.6;
        ctx.stroke();
    });
    lines.forEach(({ props, parts: shape }) => {
        trace(ctx, shape, size);
        ctx.globalAlpha = Number(props.disused) || Number(props.construction) ? 0.55 : 1;
        ctx.setLineDash(buried(props) ? [6, 3] : []);
        ctx.strokeStyle = colorOf(props);
        ctx.lineWidth = widthOf(props);
        ctx.stroke();
    });
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    features.filter((f) => isPoint(f.layer)).forEach(({ layer, props, parts: shape }) => {
        const station = layer === 'power_substation_point';
        const r = station ? (voltages(props)[0] > 199 ? 5 : 3.5) : layer === 'power_generator' ? 2 : 3.5;
        shape.forEach((part) => part.forEach(([x, y]) => {
            ctx.beginPath();
            if (station) ctx.rect(x * size - r, y * size - r, 2 * r, 2 * r);
            else ctx.arc(x * size, y * size, r, 0, 2 * Math.PI);
            ctx.fillStyle = station ? colorOf(props) : PLANT;
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 1.2;
            ctx.fill();
            ctx.stroke();
        }));
    });
}

/** Names on the map without the general words in front that every substation has. */
export const shortName = (name) => String(name).replace(/^stacja (elektroenergetyczna|transformatorowa)\s+/i, '');

/**
 * Names of the substations as text over the tile, which may reach into the next tile (a canvas would cut them).
 * used: places with a name already, as { tile, x, y } in pixels of the whole map; corner: the tile's own place there.
 */
function addLabels(box, features, size, zoom, used, corner) {
    features.filter(({ layer, props }) => layer === 'power_substation_point' && props.name && labelAt(zoom, props))
        .sort((a, b) => (voltages(b.props)[0] || 0) - (voltages(a.props)[0] || 0))
        .forEach(({ props, parts: [[[x, y]]] }) => {
            if (x < 0 || y < 0 || x >= 1 || y >= 1) return; // the next tile has it too
            const at = [x * size, y * size];
            const [px, py] = [corner[0] + at[0], corner[1] + at[1]];
            if (used.some((u) => Math.abs(u.x - px) < 130 && Math.abs(u.y - py) < 40)) return;
            used.push({ tile: box, x: px, y: py });
            const text = document.createElement('span');
            text.textContent = shortName(props.name);
            text.style.cssText = `position:absolute;left:${at[0] - 65}px;top:${at[1] + 7}px;width:130px;text-align:center;` +
                'font:600 11px/1.15 sans-serif;color:#222;text-shadow:0 0 2px #fff,0 0 2px #fff,0 0 3px #fff,0 0 4px #fff;pointer-events:none';
            box.appendChild(text);
        });
}

// ---- the layer ---------------------------------------------------------------------------------------

function createLayer() {
    const waiting = new WeakMap(); // tile -> AbortController
    const labels = new Map(); // zoom -> places with a name
    const Layer = L.GridLayer.extend({
        createTile(coords, done) {
            const box = document.createElement('div');
            const ratio = Math.min(2, window.devicePixelRatio || 1);
            const stop = new AbortController();
            waiting.set(box, stop);
            fetch(`${TILE_URL}${coords.z - 1}/${coords.x}/${coords.y}.pbf`, { signal: stop.signal, credentials: 'omit' })
                .then((response) => {
                    if (!response.ok) throw new Error(`Open Infrastructure Map: ${response.status}`);
                    return response.arrayBuffer();
                })
                .then((buffer) => {
                    box.features = shownFeatures(decodeTile(buffer), coords.z);
                    const canvas = document.createElement('canvas');
                    canvas.width = canvas.height = TILE_SIZE * ratio;
                    canvas.style.cssText = `width:${TILE_SIZE}px;height:${TILE_SIZE}px;display:block`;
                    const ctx = canvas.getContext('2d');
                    ctx.scale(ratio, ratio);
                    draw(ctx, box.features, TILE_SIZE, coords.z);
                    box.appendChild(canvas);
                    if (!labels.has(coords.z)) labels.set(coords.z, []);
                    addLabels(box, box.features, TILE_SIZE, coords.z, labels.get(coords.z), [coords.x * TILE_SIZE, coords.y * TILE_SIZE]);
                    done(null, box);
                })
                .catch((error) => { if (error.name !== 'AbortError') done(error, box); });
            return box;
        },
        /** What is drawn within a few pixels of a place. */
        at(latlng) {
            if (!this._map || this._tileZoom === undefined) return [];
            const p = this._map.project(latlng, this._tileZoom).divideBy(TILE_SIZE);
            const n = 2 ** (this._tileZoom - 1);
            const x = Math.floor(p.x);
            const tile = Object.values(this._tiles).find(({ coords: c }) => c.z === this._tileZoom && c.y === Math.floor(p.y) && (((c.x - x) % n) + n) % n === 0);
            return tile && tile.el.features ? featuresAt(tile.el.features, [p.x - x, p.y - Math.floor(p.y)], 7 / TILE_SIZE) : [];
        }
    });
    const layer = new Layer({ tileSize: TILE_SIZE, minZoom: MIN_ZOOM, maxNativeZoom: 18, maxZoom: 19, zIndex: 5, updateWhenZooming: false, attribution: ATTRIBUTION });
    layer.on('tileunload', (e) => {
        const stop = waiting.get(e.tile);
        if (stop) stop.abort();
        labels.forEach((list, zoom) => labels.set(zoom, list.filter(({ tile }) => tile !== e.tile)));
    });
    return layer;
}

function createLegend() {
    const legend = L.control({ position: 'bottomright' });
    legend.onAdd = () => {
        const box = L.DomUtil.create('details', 'power-grid-legend');
        box.open = true;
        box.style.cssText = 'background:rgba(255,255,255,.93);color:#222;border-radius:5px;padding:6px 9px;font:12px/1.5 sans-serif;box-shadow:0 1px 4px rgba(0,0,0,.35)';
        const key = (style, text) => `<div style="white-space:nowrap"><span style="display:inline-block;vertical-align:middle;margin-right:7px;${style}"></span>${text}</div>`;
        const line = (color, text, kind = 'solid') => key(`width:20px;border-top:3px ${kind} ${color}`, text);
        box.innerHTML = '<summary style="cursor:pointer;font-weight:600">Existing power grid</summary>' +
            VOLTAGE_CLASSES.map(([, color, text]) => line(color, text)).join('') + line(HVDC, 'HVDC') + line('#555', 'Cable', 'dashed') +
            key('width:9px;height:9px;margin:0 12px 0 5px;background:#555', 'Substation') +
            key(`width:8px;height:8px;margin:0 13px 0 5px;border-radius:50%;background:${PLANT}`, 'Power plant or wind turbine') +
            '<div class="power-grid-note" style="color:#555"></div>';
        L.DomEvent.disableClickPropagation(box);
        L.DomEvent.disableScrollPropagation(box);
        return box;
    };
    return legend;
}

/**
 * Adds the layer to the list of layers of a map, switched on when it was on the last time.
 * Returns { layer, showAt(latlng) }: showAt opens the data of what is drawn there.
 */
export function addPowerInfrastructure(map, layersControl) {
    const layer = createLayer();
    const legend = createLegend();
    let failed = false;
    const note = () => {
        const box = legend.getContainer && legend.getContainer();
        if (!box) return;
        box.querySelector('.power-grid-note').textContent = map.getZoom() < MIN_ZOOM ? 'Zoom in to see the grid.'
            : failed ? 'Some of the data could not be loaded.' : map.getZoom() < 12 ? 'Zoom in for lower voltages.' : '';
    };
    const remember = (on) => { try { localStorage.setItem(STORE, on ? '1' : '0'); } catch (e) { /* storage blocked */ } };
    layer.on('add', () => { legend.addTo(map); remember(true); note(); });
    layer.on('remove', () => { legend.remove(); });
    layer.on('loading', () => { failed = false; });
    layer.on('tileerror', () => { failed = true; note(); });
    layer.on('load', note);
    map.on('zoomend', note);
    map.on('overlayremove', (e) => { if (e.layer === layer) remember(false); }); // by the user, not when the window closes
    layersControl.addOverlay(layer, POWER_LAYER_NAME);
    let on = false;
    try { on = localStorage.getItem(STORE) === '1'; } catch (e) { /* storage blocked */ }
    if (on) layer.addTo(map);

    return {
        layer,
        showAt(latlng) {
            const hits = map.hasLayer(layer) ? layer.at(latlng) : [];
            if (!hits.length) return false;
            const html = hits.slice(0, 5).map(({ layer: kind, props }) => {
                const { title, name, rows } = describe(kind, props);
                return `<div style="margin:0 0 8px"><strong>${escapeHtml(title)}</strong>${name ? `<br>${escapeHtml(name)}` : ''}` +
                    `<br>${escapeHtml(rows.join(', '))}${rows.length ? ' &middot; ' : ''}<a href="${escapeHtml(osmUrl(props))}" target="_blank" rel="noopener">OpenStreetMap</a></div>`;
            }).join('');
            const more = hits.length > 5 ? `<div>and ${hits.length - 5} more here; zoom in to see them.</div>` : '';
            L.popup({ maxWidth: 280, maxHeight: 260 }).setLatLng(latlng).setContent(html + more).openOn(map);
            return true;
        }
    };
}
