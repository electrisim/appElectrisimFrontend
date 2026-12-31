/** Part "Horizontal directional drillings" of the tab "Cable routes": finds them along the routes, lists them and draws them on the map (drillings.js). */
import { el } from '../map/mapDom.js?v=f81fa3089c';
import { lineKey } from '../map/mapUtils.js?v=e6b3bcc053';
import { LONG_M, OSM_CREDIT, drillingText, drillingsOf, fetchObstacles, landfallDrilling, part } from './drillings.js?v=e0ec425eef';

const COLOUR = '#d84315';
const PANE = 'cable-drillings';
const NAMES = 'cable-drilling-names';
const NAMES_ZOOM = 12;

export class DrillingsPanel {
    /** host: map(), drillRoutes() -> { land: [{ id, use, name, coords, overhead }], sea: [{ id, name, coords }], landfallKm }, applyDrillings([{ id, drillings }]), found() -> [{ id, name, coords, drillings }] */
    constructor(host) {
        this.host = host;
        this.root = el('div', { class: 'owf-plots' });
        this.button = el('button', { type: 'button', class: 'emap-wide', text: 'Find the drillings', onclick: () => this.run() });
        this.message = el('p', { class: 'emap-message', role: 'status' });
        this.answer = el('div');
        this.later = el('p', { class: 'emap-note' });
        this.root.append(el('h4', { text: 'Horizontal directional drillings' }),
            el('p', { class: 'emap-note', text: 'Marks where the cables are drilled instead of laid in a trench: under the beach at the landfall, and on land under main roads, railways, rivers, canals, lakes and dykes. They are looked up again with every new route over the plots.' }),
            this.button, this.message, this.answer, this.later);
    }

    _say(text, kind = '') {
        this.message.textContent = text;
        this.message.className = `emap-message ${kind}`;
    }

    /** The drillings that belong to the routes as they are now. */
    _valid() {
        return this.host.found().filter((c) => c.drillings?.key === lineKey(c.coords)).flatMap((c) => c.drillings.rows.map((d) => ({ ...d, route: c.name })));
    }

    refresh() {
        const { land, sea, landfallKm, landfall } = this.host.drillRoutes();
        this.later.textContent = land.length && landfall && !sea.length && landfallKm ? 'The drilling at the landfall is marked as soon as there is a route at sea.' : '';
        this.button.disabled = !!this.controller || !(land.length || sea.length);
        const old = this.host.found().some((c) => c.drillings && c.drillings.key !== lineKey(c.coords));
        if (old && !this.controller) this._say('A route was changed. Click "Find the drillings" to look at it again.', 'owf-stale');
        else if (this.message.classList.contains('owf-stale')) this._say('');
        else if (!land.length && !sea.length && !this.controller) this._say('Propose cable routes or draw a route first.');
        else if (/^Propose cable routes or draw/.test(this.message.textContent)) this._say('');
        this._list();
    }

    async run() {
        if (this.controller || !this.host.map()) return;
        const { land, sea, landfallKm } = this.host.drillRoutes();
        const controller = this.controller = new AbortController();
        this.refresh();
        this._say('Looking for roads, railways and waters on the routes…');
        const out = sea.map((r) => ({ id: r.id, drillings: { key: lineKey(r.coords), rows: [landfallDrilling(r.coords, landfallKm)].filter(Boolean) } }));
        const cables = land.filter((r) => !r.overhead);
        out.push(...land.filter((r) => r.overhead).map((r) => ({ id: r.id, drillings: { key: lineKey(r.coords), rows: [] } })));
        let text = '';
        try {
            const obstacles = cables.length ? await fetchObstacles(cables.map((r) => r.coords), { signal: controller.signal }) : [];
            out.push(...cables.map((r) => ({ id: r.id, drillings: { key: lineKey(r.coords), rows: drillingsOf(r.coords, obstacles) } })));
            const n = out.reduce((s, r) => s + r.drillings.rows.length, 0);
            text = n ? '' : 'No drilling is needed on these routes.';
        } catch (err) {
            if (controller.signal.aborted) return;
            console.error('Drillings:', err);
            text = `${err instanceof TypeError ? 'OpenStreetMap did not answer.' : err.message} The drillings on land are missing. Try again later.`;
        } finally { this.controller = null; }
        if (!this.host.map()) return;
        this.host.applyDrillings(out);
        this._say(text, /missing/.test(text) ? 'emap-error' : '');
        this.refresh();
    }

    _list() {
        const rows = this._valid();
        const key = JSON.stringify(rows.map((d) => [d.route, d.from, d.m]));
        if (key === this.key) return;
        this.key = key;
        const total = rows.reduce((s, d) => s + d.m, 0);
        this.answer.replaceChildren(...(rows.length ? [
            el('table', { class: 'emap-table' }, [el('thead', {}, [el('tr', {}, ['', 'Under', 'm', 'Route, from km', ''].map((text) => el('th', { text })))]),
                el('tbody', {}, rows.map((d, i) => el('tr', { title: drillingText(d) }, [el('td', { text: String(i + 1) }), el('td', { text: drillingText(d).replace(/, about .*/, '') }), el('td', { class: 'emap-num', text: String(d.m) }), el('td', { text: `${d.route}, ${d.from.toFixed(2)}` }),
                    el('td', {}, [el('button', { type: 'button', text: 'Show', 'aria-label': `Show drilling ${i + 1}`, onclick: () => this.host.map().map.fitBounds(L.latLngBounds(d.coords), { padding: [80, 80], maxZoom: 17 }) })])])))]),
            el('p', { class: 'emap-note', text: `${rows.length} drilling${rows.length > 1 ? 's' : ''}, ${(total / 1000).toFixed(1)} km for each circuit. The lengths are planning values: the width of the obstacle and 30 to 50 m on both sides.${rows.some((d) => d.m > LONG_M) ? ` Above ${LONG_M} m look for a place to divide the drilling.` : ''} `
                + 'The costs contain the landfall drilling only. Cables in deep ducts carry less current than in a trench: enter the depth under "Cable laying conditions and soil" if a drilling decides the rating. Small roads, pipes and other cables are not in the list.' }),
            el('p', { class: 'emap-credit', text: OSM_CREDIT })] : []));
    }

    /** On the map, also while other tabs are open. */
    draw() {
        const editor = this.host.map();
        if (!editor) return;
        const rows = this._valid();
        const key = JSON.stringify(rows.map((d) => [d.coords, d.m]));
        if (key === this.drawnKey) return;
        this.drawnKey = key;
        const { map } = editor;
        this.layer?.remove();
        this.layer = null;
        if (!rows.length) return;
        if (!map.getPane(PANE)) map.createPane(PANE).style.zIndex = 420;       // above the routes, below the markers
        if (!map.getPane(NAMES)) {
            const names = map.createPane(NAMES);
            names.style.zIndex = 421;
            names.style.pointerEvents = 'none';
            const show = () => { names.style.display = map.getZoom() >= NAMES_ZOOM ? '' : 'none'; };        // from afar they would lie on top of each other
            map.on('zoomend', show);
            show();
        }
        this.layer = L.featureGroup([], { attribution: '© OpenStreetMap contributors' });
        rows.forEach((d, i) => {
            const text = `Drilling ${i + 1}: ${drillingText(d)}\n${d.route}, from km ${d.from.toFixed(2)}`;
            const add = (shape) => {
                shape.bindTooltip(() => { const s = document.createElement('span'); s.style.cssText = 'display:block;white-space:pre-line;width:max-content;max-width:340px'; s.textContent = text; return s; }, { sticky: true });
                shape.on('click', (e) => { L.DomEvent.stopPropagation(e); const route = editor.mode === 'select' && editor._routeNear(e.latlng); if (route) editor.select(route); else editor._mapClick(e.latlng); });
                this.layer.addLayer(shape);
            };
            add(L.polyline(d.coords, { pane: PANE, color: '#fff', weight: 11, opacity: 0.9, lineCap: 'butt' }));
            add(L.polyline(d.coords, { pane: PANE, color: COLOUR, weight: 7, opacity: 1, lineCap: 'butt' }));
            [d.coords[0], d.coords[d.coords.length - 1]].forEach((p) => add(L.circleMarker(p, { pane: PANE, radius: 4, color: COLOUR, weight: 2, fillColor: '#fff', fillOpacity: 1 })));
            const name = document.createElement('span');
            name.textContent = `HDD ${i + 1}`;
            name.style.cssText = `position:absolute;left:10px;top:-8px;white-space:nowrap;font:600 11px/15px sans-serif;color:#fff;background:${COLOUR};border-radius:3px;padding:0 5px`;
            this.layer.addLayer(L.marker(part(d.coords, d.m / 2000, d.m / 2000)[0] || d.coords[0], { pane: NAMES, interactive: false, icon: L.divIcon({ className: '', iconSize: [0, 0], html: name }) }));
        });
        this.layer.addTo(map);
    }
}
