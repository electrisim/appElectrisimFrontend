/**
 * Map of the Microgrid Design: the commune with its places, the solar panels and substations that exist, the sites for new
 * solar farms, and the network of the design. Tiles as in map/MapEditor.js.
 */
import { polygonAreaKm2 } from '../map/mapUtils.js?v=e6b3bcc053';
import { closeSeams } from '../map/MapEditor.js?v=c36dd453a4';
import { addPowerInfrastructure } from '../map/powerInfrastructure.js?v=f7e0bbdcbe';
import { g, siteHa } from './designModel.js?v=2a0fd9680d';

const TILES = 'https://server.arcgisonline.com/ArcGIS/rest/services/';
const EMPTY = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==';
export const COLORS = { place: '#257de0', panels: '#f2a600', site: '#008a17', off: '#8a949e', station: '#b3261e', plant: '#6a4ce2', feeder: '#0f4a96', plantLine: '#008a17' };
const HINTS = { select: '', add_site: 'New site: click the corners. Double-click or press Enter to close it.', place_pcc: 'Click the map to place the connection point.' };

/** Square of the area of a site around its middle, as corners. */
export function siteSquare({ lat, lng, ha }) {
    const half = Math.sqrt(ha / 100) / 2;
    const [a, b] = [half / 111.2, half / (111.32 * Math.cos(lat * Math.PI / 180))];
    return [[lat - a, lng - b], [lat - a, lng + b], [lat + a, lng + b], [lat + a, lng - b]];
}

const label = (text) => { const node = document.createElement('span'); node.textContent = text; return node; };

export class MicrogridMap {
    /** on: { site(id), move(id, latlng), addSite(coords), station(index), place(latlng), mode(name, hint) } */
    constructor(id, on) {
        this.id = id;
        this.on = on;
        this.mode = 'select';
        this.corners = [];
        this.shown = { panels: true, places: true, sites: true };
    }

    init() {
        this.map = L.map(this.id, { doubleClickZoom: false, preferCanvas: true }).setView([52.1, 19.4], 6);
        const layer = (path, by) => L.tileLayer(`${TILES}${path}/MapServer/tile/{z}/{y}/{x}`, { attribution: `Tiles &copy; Esri &mdash; Source: ${by}`, maxZoom: 19, crossOrigin: true, errorTileUrl: EMPTY }).on('tileloadstart', closeSeams);
        const bases = { Street: layer('World_Street_Map', 'Esri, Garmin, USGS, HERE, OpenStreetMap contributors'), Satellite: layer('World_Imagery', 'Esri, Maxar, Earthstar Geographics') };
        bases.Street.addTo(this.map);
        const group = () => L.layerGroup().addTo(this.map);
        this.layers = { outline: group(), network: group(), places: group(), panels: group(), sites: group(), stations: group(), draft: group() };
        this.map.attributionControl.addAttribution('Data &copy; OpenStreetMap contributors');
        const control = L.control.layers(bases, { 'Existing solar panels and plants': this.layers.panels, 'Places': this.layers.places, 'Sites for solar farms': this.layers.sites, 'Network of the design': this.layers.network }, { position: 'topright' }).addTo(this.map);
        this.powerGrid = addPowerInfrastructure(this.map, control);
        L.control.scale({ imperial: false }).addTo(this.map);
        this.map.on('click', (e) => this._click(e.latlng));
        this.map.on('dblclick', () => this.finish());
        return this;
    }

    setMode(mode) {
        this.mode = mode;
        this.corners = [];
        this.layers.draft.clearLayers();
        this.map.getContainer().style.cursor = mode === 'select' ? '' : 'crosshair';
        this.on.mode(mode, HINTS[mode]);
    }

    _click(at) {
        if (this.mode === 'select') this.powerGrid.showAt(at);
        else if (this.mode === 'place_pcc') {
            this.setMode('select');
            this.on.place(at);
        } else if (this.mode === 'add_site') {
            const last = this.corners[this.corners.length - 1];
            const p = [at.lat, at.lng];
            if (last && this.map.latLngToContainerPoint(last).distanceTo(this.map.latLngToContainerPoint(p)) < 4) return;     // the second click of a double click
            this.corners.push(p);
            this.layers.draft.clearLayers();
            L.polygon(this.corners, { color: COLORS.site, weight: 2, dashArray: '6 4' }).addTo(this.layers.draft);
            this.corners.forEach((c) => L.circleMarker(c, { radius: 4, color: COLORS.site, fillColor: '#fff', fillOpacity: 1 }).addTo(this.layers.draft));
            if (this.corners.length > 2) this.on.mode('add_site', `${g(100 * polygonAreaKm2(this.corners), 1)} ha. Double-click or press Enter to close the site.`);
        }
    }

    /** Closes the site that is being drawn. */
    finish() {
        if (this.mode !== 'add_site' || this.corners.length < 3) return;
        const coords = this.corners;
        this.setMode('select');
        this.on.addSite(coords);
    }

    /** Outline, places, existing plants and substations. details: public data of the commune, settings: the form. */
    showCommune(settings, details) {
        const { outline, places, panels } = this.layers;
        [outline, places, panels].forEach((l) => l.clearLayers());
        if (!settings.commune) return;
        if (details) L.polygon(details.outline, { color: '#1f2933', weight: 2.5, fill: false, interactive: false }).addTo(outline);
        settings.places.forEach((p) => L.circleMarker([p.lat, p.lng], { radius: 3 + Math.sqrt(p.home + p.work) * 0.6, color: '#fff', weight: 1, fillColor: COLORS.place, fillOpacity: 0.75 })
            .bindTooltip(label(`${p.name}: ${g(p.home / 10)} % of the residents, ${g(p.work / 10)} % of business and industry, ${p.houses} houses`)).addTo(places));
        const dot = (lat, lng, radius, text, color = COLORS.panels) => L.circleMarker([lat, lng], { radius, color: '#5c4300', weight: 1, fillColor: color, fillOpacity: 0.95 }).bindTooltip(label(text)).addTo(panels);
        (details?.roof_pv || []).forEach(([lat, lng, kw]) => dot(lat, lng, 4, `Solar panels on a roof, about ${g(kw)} kWp`));
        settings.existing.field.forEach((f) => dot(f.lat, f.lng, 7, `${f.name}: ${g(f.mw, 2)} MWp`));
        settings.existing.other.forEach((f) => dot(f.lat, f.lng, 7, `${f.name} (${f.kind}): ${g(f.mw, 2)} MW`, COLORS.plant));
    }

    showStations(settings) {
        const { stations } = this.layers;
        stations.clearLayers();
        const { pcc } = settings;
        const own = pcc && !settings.stations.some((s) => s.lat === pcc.lat && s.lng === pcc.lng) ? [pcc] : [];
        [...settings.stations, ...own].forEach((s, i) => {
            const chosen = pcc && s.lat === pcc.lat && s.lng === pcc.lng;
            const icon = L.divIcon({ className: '', iconSize: [22, 22], html: `<div class="mg-station${chosen ? ' mg-chosen' : ''}">⚡</div>` });
            L.marker([s.lat, s.lng], { icon, title: `${s.name}, ${g(s.kv, 0)}/${g(s.mv_kv)} kV${chosen ? ': connection point' : '. Click to connect the microgrid here'}`, keyboard: true })
                .on('click', () => { if (i < settings.stations.length) this.on.station(i); }).addTo(stations);
        });
    }

    /** sites of the settings; used: { name: MWp } of the design, or null; chosen: id of the selected site. */
    showSites(settings, used, chosen) {
        const { sites } = this.layers;
        sites.clearLayers();
        settings.sites.forEach((site) => {
            const on = site.on !== false;
            const mwp = used?.[site.name];
            const color = on ? COLORS.site : COLORS.off;
            const text = `${site.name}: ${g(siteHa(site))} ha${on ? mwp ? `, ${g(mwp)} MWp in the design` : used ? ', not used by the design' : '' : ', left out'}`;
            L.polygon(site.coords || siteSquare(site), { color: chosen === site.id ? '#ff9800' : color, weight: chosen === site.id ? 4 : 2, dashArray: on ? null : '4 4', fillColor: color, fillOpacity: mwp ? 0.55 : on ? 0.22 : 0.05 })
                .bindTooltip(label(text)).on('click', (e) => { if (this.mode !== 'select') return; L.DomEvent.stopPropagation(e); this.on.site(site.id); }).addTo(sites);
            if (chosen === site.id && !site.coords) {
                L.marker([site.lat, site.lng], { draggable: true, icon: L.divIcon({ className: '', iconSize: [20, 20], html: '<div class="mg-move">✥</div>' }), title: 'Drag to move the site' })
                    .on('dragend', (e) => this.on.move(site.id, e.target.getLatLng())).addTo(sites);
            }
        });
    }

    /** Cables of the design. plan: result.plan or null */
    showNetwork(plan) {
        const { network } = this.layers;
        network.clearLayers();
        (plan?.lines || []).forEach((l) => L.polyline(l.coords, { color: l.kind === 'feeder' ? COLORS.feeder : COLORS.plantLine, weight: 2 + l.n, opacity: 0.85 })
            .bindTooltip(label(`${l.kind === 'feeder' ? 'Feeder to' : 'Cable of'} ${l.name}: ${l.n} × 3 × ${l.mm2} mm² Al, ${g(l.km)} km, ${g(l.mw)} MW, busbar ${l.section}`)).addTo(network));
        (plan?.plants || []).forEach((p) => L.circleMarker([p.lat, p.lng], { radius: 8, color: '#fff', weight: 2, fillColor: COLORS.plant, fillOpacity: 1 }).bindTooltip(label(`${p.name}: ${g(p.mw)} MW`)).addTo(network));
    }

    fit(details, settings) {
        this.map.invalidateSize();
        const points = [...(details?.outline?.flat() || []), ...(settings?.pcc ? [[settings.pcc.lat, settings.pcc.lng]] : [])];
        if (points.length) this.map.fitBounds(points, { padding: [18, 18] });
    }

    destroy() {
        this.map?.remove();
        this.map = null;
    }
}

export const MAP_EXTRA_CSS = `
.mg-station{width:22px;height:22px;border-radius:5px;background:#fff;border:2px solid ${COLORS.station};color:${COLORS.station};font-size:13px;line-height:18px;text-align:center;box-shadow:0 1px 4px rgba(0,0,0,.4)}
.mg-station.mg-chosen{background:${COLORS.station};color:#fff;box-shadow:0 0 0 3px #fff,0 0 0 5px ${COLORS.station}}
.mg-move{width:20px;height:20px;border-radius:50%;background:#ff9800;color:#fff;text-align:center;line-height:20px;cursor:move}
`;
