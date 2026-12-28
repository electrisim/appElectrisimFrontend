/**
 * Tab "Cable routes": public cable corridors, landfalls, grid substations and lines of the Polish coast on the map, and the
 * proposal of cable routes, landfall and onshore substation made with them (cableRouting.js).
 */
import { el } from '../map/mapDom.js?v=f81fa3089c';
import { CREDIT, covered, loadRouteData, proposeRoutes } from './cableRouting.js?v=95ac40b515';

const PANE = 'cable-routes';
const LAYERS = [
    ['plan', 'Cable corridors of the sea plan', '#ef8f00'], ['permit', 'Cable permits of wind farms and interconnectors', '#2e7d32'],
    ['farm', 'Wind farms, planned or being built', '#5e7fa3'], ['grid', 'Lines and cables from 220 kV, landfalls, substations', '#c2185b']
];
const KV_COLOUR = (kv) => (kv >= 380 ? '#c2185b' : '#7b1fa2');

export const ROUTES_CSS = `
.emap-routes{border-collapse:collapse;width:100%;font-size:12px;margin:6px 0}
.emap-routes td,.emap-routes th{text-align:left;padding:4px 6px 4px 0;border-top:1px solid #e3e8ed;vertical-align:top;font-weight:400}
.emap-routes thead th{color:#52606d;border-top:0}
.emap-routes td:nth-child(2){white-space:nowrap;text-align:right}
.emap-key{display:inline-block;width:14px;height:10px;border-radius:2px;margin:0 4px 0 2px;vertical-align:-1px}
.emap .owf-stale{color:#8a5300}`;

const km = (v) => (v < 10 ? v.toFixed(1) : String(Math.round(v)));

/** What a route runs through, in plain words. */
export function factsText(r) {
    const f = r.facts;
    if (r.use === 'sea') {
        return [`${Math.round(100 * f.corridor / Math.max(f.km, 1e-6))} % in cable corridors`, f.farm > 0.2 ? `${km(f.farm)} km through other wind farms` : '',
            f.wrecks ? `${f.wrecks} wreck${f.wrecks > 1 ? 's' : ''} closer than 150 m` : ''].filter(Boolean).join(', ');
    }
    const parts = [['forest', 'forest'], ['built', 'built-up land'], ['water', 'water or wetland'], ['natura', 'Natura 2000'], ['strict', 'national park or nature reserve']]
        .filter(([k]) => f[k] >= 0.1).map(([k, name]) => `${km(f[k])} km ${name}`);
    if (f.lines) parts.push(`${f.lines} crossing${f.lines > 1 ? 's' : ''} of lines or cables from 220 kV`);
    return parts.join(', ') || 'open land';
}

export class CableRoutesPanel {
    /**
     * @param {HTMLElement} panel
     * @param {object} host map(): MapEditor; site(): what proposeRoutes() needs, with only the places the user set;
     *   apply(proposal); place(kind, item): use a landfall or substation; corridor(item): use a corridor; status(text)
     */
    constructor(panel, host) {
        this.panel = panel;
        this.host = host;
        this.on = new Set(LAYERS.map(([id]) => id));
        this.open = false;
        this.proposal = null;
        this.chosen = null;
    }

    async show() {
        this.open = true;
        if (!this.data) {
            this.panel.replaceChildren(el('p', { class: 'emap-note', text: 'Loading the route data…' }));
            try {
                this.data = await loadRouteData();
            } catch (err) {
                console.error('Cable routes:', err);
                this.panel.replaceChildren(el('p', { class: 'emap-message emap-error', text: 'The route data could not be loaded. Check the connection and open this tab again.' }));
                return;
            }
            this._build();
        }
        if (!this.open || !this.host.map()) return;
        this._draw();
        this.refresh();
        const m = this.host.map();
        if (!m.nodes.size && !m.areas.size) m.map.fitBounds([[53.9, 14.4], [55.7, 18.9]]);
    }

    hide() {
        this.open = false;
        this.layer?.remove();
        this.layer = null;
    }

    _build() {
        const box = (id, name, colour) => el('label', { class: 'emap-check' }, [
            el('input', { type: 'checkbox', checked: true, onchange: (e) => { this.on[e.target.checked ? 'add' : 'delete'](id); this._draw(); } }),
            el('span', {}, [el('i', { class: 'emap-key', style: `background:${colour}` }), name])]);
        this.button = el('button', { type: 'button', class: 'emap-primary emap-wide', text: 'Propose cable routes', onclick: () => this.propose() });
        this.hint = el('p', { class: 'emap-note' });
        this.message = el('p', { class: 'emap-message', role: 'status' });
        this.answer = el('div');
        this.card = el('div');
        this.panel.replaceChildren(
            el('h3', { text: 'Cable routes in Poland' }),
            this.hint, this.button, this.message, this.answer, this.card,
            el('h4', { text: 'On the map' }), ...LAYERS.map((l) => box(...l)),
            el('p', { class: 'emap-note', text: 'Click a corridor, a landfall or a substation on the map to use it.' }),
            el('p', { class: 'emap-credit', text: `Sources: ${CREDIT}. Copy of ${this.data.date}, outlines simplified, land in cells of 150 m. For studies only: ownership, `
                + 'permits, seabed and soil surveys and free grid capacity are not in the data. Ask the maritime office and the TSO.' }));
    }

    /** After a change on the map. */
    refresh() {
        if (!this.button) return;
        const site = this.host.site();
        const missing = [['landfall', 'landfall'], ['onshore', 'onshore substation'], ['grid', 'grid substation']].filter(([k]) => !site[k]).map(([, name]) => name);
        const list = missing.length > 1 ? `${missing.slice(0, -1).join(', ')} and ${missing[missing.length - 1]}` : missing[0];
        this.button.disabled = !site.stations.length || this.busy;
        this.hint.textContent = !site.stations.length ? 'Place the turbines and the offshore substation first. The routes at sea then follow the public cable corridors, and the routes on land avoid buildings, forests, water and protected areas.'
            : missing.length ? `Finds the routes at sea and on land, and proposes the ${list}. Places you set yourself are kept.` : 'Finds the routes at sea and on land between the places you set.';
        if (this.proposal && !this.host.fits()) this._say('The places have changed. Propose the routes again.', 'owf-stale');
    }

    _say(text, kind = '') {
        this.message.textContent = text;
        this.message.className = `emap-message ${kind}`;
    }

    async propose(change = {}) {
        if (!this.data) await this.show();
        if (!this.data || this.busy) return;
        this.busy = true;
        this.button.disabled = true;
        this._say('Looking for routes…');
        await new Promise((r) => { setTimeout(r, 40); });       // the text first, the search keeps the page busy for some seconds
        try {
            const site = { ...this.host.site(), ...change };
            const proposal = proposeRoutes(this.data, site);
            // the alternatives of the first proposal stay on offer when one of them is chosen
            if (Object.keys(change).length && this.proposal) {
                Object.keys(proposal.places).forEach((k) => { if (change[k] && !proposal.places[k].length) proposal.places[k] = this.proposal.places[k]; });
            }
            this.proposal = proposal;
            this.host.apply(proposal);
            this._say('');
            this._answer();
        } catch (err) {
            if (!(err instanceof Error) || err.name !== 'Error') console.error('Cable routes:', err);
            this._say(err.message, 'emap-error');
        } finally {
            this.busy = false;
            this.refresh();
        }
    }

    _answer() {
        const { routes, places, notes } = this.proposal;
        const choice = (kind, label, name) => {
            const list = places[kind];
            if (list.length < 2) return null;
            const now = this.proposal[kind];
            const at = list.findIndex((p) => p.lat === now.lat && p.lng === now.lng);
            const select = el('select', { onchange: (e) => {
                // another grid substation or landfall also moves the proposed places behind it
                const keep = { landfall: ['grid'], grid: [], onshore: ['landfall', 'grid'] }[kind];
                this.propose(Object.fromEntries([[kind, list[Number(e.target.value)]], ...keep.map((k) => [k, this.proposal[k]])]));
            } }, list.map((p, i) => el('option', { value: String(i), text: name(p, i) })));
            select.value = String(at);
            return el('label', { class: 'emap-field' }, [el('span', { text: label }), select]);
        };
        const total = routes.filter((r) => r.use !== 'sea').reduce((s, r) => s + r.facts.km, 0);
        this.answer.replaceChildren(...[
            el('table', { class: 'emap-routes' }, [
                el('thead', {}, [el('tr', {}, ['Route', 'km', 'Through'].map((text) => el('th', { text })))]),
                el('tbody', {}, routes.map((r) => el('tr', {}, [el('td', { text: r.name }), el('td', { text: km(r.facts.km) }), el('td', { text: factsText(r) })])))]),
            choice('grid', 'Grid substation', (p) => `${p.name}, ${p.kv.join('/')} kV${p.state ? ` (${p.state})` : ''}`),
            choice('landfall', 'Landfall', (p) => p.name),
            choice('onshore', 'Place of the onshore substation', (p, i) => `Place ${i + 1}: ${km(p.km)} km from the grid substation`),
            el('p', { class: 'emap-note', text: `${km(total)} km on land. Best first, by length and by what the cable runs through. Select a route on the map to change it: drag its white squares.` }),
            ...notes.map((text) => el('p', { class: 'emap-note', text }))
        ].filter(Boolean));
    }

    _use(title, facts, actions) {
        this.card.replaceChildren(el('div', { class: 'emap-area-card' }, [el('h4', { text: title }), el('div', { text: facts }), el('div', { class: 'emap-row' }, actions)]));
        this.card.scrollIntoView({ block: 'nearest' });
    }

    _draw() {
        const editor = this.host.map();
        const { map } = editor;
        this.layer?.remove();
        if (!map.getPane(PANE)) map.createPane(PANE).style.zIndex = 385;      // below the site itself
        this.layer = L.featureGroup([], { attribution: 'Routes: SIPAM (CC BY 3.0 PL), © OpenStreetMap contributors, ESA WorldCover' });
        const add = (shape, text, click) => {
            shape.bindTooltip(() => { const s = document.createElement('span'); s.textContent = text; return s; }, { sticky: true });
            shape.on('click', (e) => {
                L.DomEvent.stopPropagation(e);
                if (editor.mode === 'select' && click) click();
                else editor._mapClick(e.latlng);
            });
            this.layer.addLayer(shape);
        };
        const button = (text, onclick) => el('button', { type: 'button', class: 'emap-primary', text, onclick });
        const d = this.data;
        const colour = Object.fromEntries(LAYERS.map(([id, , c]) => [id, c]));
        if (this.on.has('farm')) d.farms.forEach((f) => add(L.polygon(f.polygons, { pane: PANE, color: colour.farm, weight: 1, fillOpacity: 0.08 }), `${f.name} (wind farm)`));
        d.corridors.forEach((c) => {
            const kind = c.kind ? 'permit' : 'plan';
            if (!this.on.has(kind)) return;
            const what = c.kind ? `Cable permit, ${c.note}` : `Area for cables and pipelines in the sea plan, ${c.note}`;
            add(L.polygon(c.polygons, { pane: PANE, color: colour[kind], weight: 1, fillOpacity: 0.22 }), `${c.name}: ${what}`,
                () => this._use(c.name, `${what}.` + (c.kind ? ' It belongs to its investor: your cable would need its own permit beside it.' : ''), [button('Use as cable corridor', () => this.host.corridor(c))]));
        });
        if (this.on.has('grid')) {
            d.lines.forEach((l) => add(L.polyline(l.coords, { pane: PANE, color: KV_COLOUR(l.kv), weight: 1.5, dashArray: l.planned ? '4 4' : l.cable ? '1 5' : null }), `${l.kv} kV ${l.cable ? 'cable' : 'line'}${l.planned ? ', planned' : ''}`));
            d.landfalls.forEach((p) => add(L.circleMarker([p.lat, p.lng], { pane: PANE, radius: 6, color: '#fff', weight: 1.5, fillColor: colour[p.kind ? 'permit' : 'plan'], fillOpacity: 1 }), `Landfall: ${p.name}`,
                () => this._use('Landfall', p.name, [button('Use as landfall', () => this.host.place('landfall', p))])));
            d.substations.forEach((s) => add(L.circleMarker([s.lat, s.lng], { pane: PANE, radius: 7, color: '#fff', weight: 1.5, fillColor: s.private ? '#78909c' : KV_COLOUR(s.kv[0]), fillOpacity: 1 }), `${s.name}, ${s.kv.join('/')} kV${s.state ? `, ${s.state}` : ''}`,
                () => this._use(s.name, `${s.kv.join('/')} kV substation${s.state ? `, ${s.state}` : ''}.` + (s.private ? ' It belongs to a power plant.' : ''), s.private ? [] : [button('Use as grid connection point', () => this.host.place('grid', s))])));
        }
        this.layer.addTo(map);
    }
}

export const inPoland = (points) => !!points.length && covered({ grid: { south: 53.75, west: 14.2, cols: 1, dlng: 5.45 } }, points);
