/**
 * Panel with public offshore wind farm areas: search, list, outlines on the map, and "use this area".
 * Shared by the Offshore Wind Farm Design window and the Map Editor.
 */
import { el, selectField } from '../map/mapDom.js?v=f81fa3089c';
import { SOURCES, findAreas, loadPublicAreas, shapesToUse, valuesOf } from './publicAreas.js?v=ebff0e1a66';

const ROWS_SHOWN = 120;
const PANE = 'public-areas';
const COLOURS = { Production: '#2e7d32', Construction: '#b26a00', Approved: '#1565c0', Planned: '#6a4fb3', 'Test site': '#00796b', Leased: '#1565c0', 'Research lease': '#00796b' };
const colourOf = (a) => COLOURS[a.status] || '#546e7a';

export const PUBLIC_AREAS_CSS = `
.emap-areas{list-style:none;margin:8px 0;padding:0;border:1px solid #dde3e8;border-radius:6px;max-height:min(32vh,320px);overflow:auto}
.emap-areas li+li{border-top:1px solid #eef1f4}
.emap-areas button{display:grid;grid-template-columns:10px 1fr auto;gap:2px 8px;width:100%;text-align:left;border:0;border-radius:0;background:#fff;padding:7px 9px;color:#23313d}
.emap-areas button:hover{background:#f2f6fa;color:#23313d}
.emap .emap-areas button[aria-pressed=true],.emap .emap-areas button[aria-pressed=true]:hover:not(:disabled){background:#e3eefa;color:#12304d}
.emap-areas i{width:10px;height:10px;border-radius:2px;margin-top:4px}
.emap-areas small{grid-column:2 / 4;color:#51616f}
.emap-area-card{border:1px solid #c9d6e2;border-radius:6px;padding:10px 12px;margin:8px 0;background:#f8fafc}
.emap-area-card h4{margin:0 0 4px}
.emap-credit{font-size:11.5px;color:#51616f}`;

export class PublicAreasPanel {
    /**
     * @param {HTMLElement} panel
     * @param {object} host map(): MapEditor, turbineMw(): number, use(text, ids), status(text)
     */
    constructor(panel, host) {
        this.panel = panel;
        this.host = host;
        this.filter = { search: '', country: '', status: '' };
        this.shapes = new Map();
        this.chosen = null;
        this.open = false;
    }

    async show() {
        this.open = true;
        if (!this.areas) {
            this.panel.replaceChildren(el('p', { class: 'emap-note', text: 'Loading the areas…' }));
            try {
                const { areas, date } = await loadPublicAreas();
                this.areas = areas;
                this.date = date;
            } catch (err) {
                this.panel.replaceChildren(el('p', { class: 'emap-message emap-error', text: 'The areas could not be loaded. Check the connection and open this tab again.' }));
                return;
            }
            this._build();
        }
        if (this.open && this.host.map()) this._draw(!this._hasSite());
    }

    hide() {
        this.open = false;
        this.layer?.remove();
        this.layer = null;
        this.shapes.clear();
    }

    _hasSite() {
        const m = this.host.map();
        return m.nodes.size + m.areas.size + m.corridors.size > 0;
    }

    _build() {
        const all = this.areas.length;
        const options = (key, first) => [['', `${first} (${all})`], ...valuesOf(this.areas, key).map(([v, n]) => [v, `${v} (${n})`])];
        const search = el('input', { type: 'search', placeholder: 'Name of a wind farm or a lease', 'aria-label': 'Search the areas', oninput: (e) => this._filter({ search: e.target.value }) });
        this.list = el('ul', { class: 'emap-areas' });
        this.note = el('p', { class: 'emap-note', role: 'status' });
        this.card = el('div');
        const link = (text, href) => el('a', { text, href, target: '_blank', rel: 'noopener noreferrer' });
        this.panel.replaceChildren(
            el('h3', { text: 'Public wind farm areas' }),
            el('p', { class: 'emap-note', text: 'Existing and planned offshore wind farms in Europe, with the permits in Poland, and lease areas in the USA. Choose one in the list or on the map.' }),
            el('label', { class: 'emap-field' }, [el('span', { text: 'Search' }), search]),
            el('div', { class: 'emap-row' }, [
                selectField('Country', options('country', 'All countries'), '', (v) => this._filter({ country: v })),
                selectField('Status', options('status', 'Any status'), '', (v) => this._filter({ status: v }))]),
            this.note, this.list, this.card,
            el('p', { class: 'emap-credit' }, [
                'Sources: ', ...SOURCES.flatMap((s, i) => [i ? '; ' : '', link(s.name, s.url), ', ', s.licenceUrl ? link(s.licence, s.licenceUrl) : s.licence]),
                `. Copy of ${this.date}, outlines simplified. `,
                'For studies only: ask the authority for the binding boundaries.'])
        );
        this._list();
    }

    _filter(change) {
        Object.assign(this.filter, change);
        this._list();
        clearTimeout(this.timer);
        this.timer = setTimeout(() => { if (this.open && this.host.map()) this._draw(true); }, 'search' in change ? 350 : 0);
    }

    _list() {
        this.found = findAreas(this.areas, this.filter);
        if (this.chosen && !this.found.includes(this.chosen)) this.chosen = null;
        const n = this.found.length;
        this.note.textContent = !n ? 'No area matches. Try another name or fewer filters.'
            : `${n} ${n === 1 ? 'area' : 'areas'}` + (n > ROWS_SHOWN ? `; the first ${ROWS_SHOWN} are listed, all are on the map.` : '.');
        this.list.style.display = n ? '' : 'none';
        const shown = this.found.slice(0, ROWS_SHOWN);
        if (this.chosen && !shown.includes(this.chosen)) shown.unshift(this.chosen);
        this.list.replaceChildren(...shown.map((a) => el('li', {}, [el('button', { type: 'button', 'data-area': String(a.id), 'aria-pressed': String(a === this.chosen), onclick: () => this.choose(a, true) }, [
            el('i', { style: `background:${colourOf(a)}` }), el('span', { text: a.name }), el('span', { text: a.mw ? `${Math.round(a.mw)} MW` : '' }),
            el('small', { text: `${a.country}, ${a.status.toLowerCase()}, ${a.km2 < 10 ? a.km2.toFixed(1) : Math.round(a.km2)} km²` })])])));
        this._card();
    }

    _card() {
        const a = this.chosen;
        if (!a) { this.card.replaceChildren(); return; }
        const { estimated, areas, holes } = shapesToUse(a, this.host.turbineMw());
        const turbines = areas.reduce((s, x) => s + x.turbineCount, 0);
        const facts = [a.country, a.status.toLowerCase(), `${a.km2.toFixed(1)} km²`, a.mw ? `${a.mw} MW` : '', a.turbines ? `${a.turbines} turbines` : '', a.note].filter(Boolean).join(', ');
        this.card.replaceChildren(el('div', { class: 'emap-area-card' }, [
            el('h4', { text: a.name }), el('div', { text: facts }),
            el('p', { class: 'emap-note', text: `Proposed: ${turbines} turbines of ${this.host.turbineMw()} MW` + (estimated ? ', from 5 MW per km² because no power is published' : '') + '. You can change this after adding the area.'
                + (holes.length ? ' Openings inside the area become exclusion zones.' : '') }),
            el('div', { class: 'emap-row' }, [
                el('button', { type: 'button', class: 'emap-primary', text: 'Use as wind farm area', onclick: () => this.use('areas') }),
                el('button', { type: 'button', text: 'Add as exclusion zone', title: 'For a neighbouring wind farm: cables and turbines stay out of it', onclick: () => this.use('exclusions') })])
        ]));
    }

    choose(area, move) {
        const before = this.chosen;
        this.chosen = area;
        [before, area].forEach((a) => a && this._style(a));
        this.list.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.area === String(area.id))));
        const row = this.list.querySelector(`[data-area="${area.id}"]`);
        if (!row) this._list();
        else if (!move) row.scrollIntoView({ block: 'nearest' });
        this._card();
        this.card.scrollIntoView({ block: 'nearest' });
        const shape = this.shapes.get(area.id);
        if (move && shape) this.host.map().map.fitBounds(shape.getBounds(), { padding: [60, 60], maxZoom: 12 });
    }

    _style(a) {
        const on = a === this.chosen;
        this.shapes.get(a.id)?.setStyle({ color: colourOf(a), weight: on ? 4 : 1.5, fillColor: colourOf(a), fillOpacity: on ? 0.4 : 0.18 });
    }

    /** The outlines of the found areas on the map. fit: also move the map to them. */
    _draw(fit) {
        const editor = this.host.map();
        const { map } = editor;
        this.layer?.remove();
        this.shapes.clear();
        if (!map.getPane(PANE)) map.createPane(PANE).style.zIndex = 390;       // below the site itself
        this.layer = L.featureGroup([], { attribution: 'Areas: EMODnet Human Activities, CETMAR (CC BY 4.0); SIPAM (CC BY 3.0 PL); BOEM' });
        // large areas first: the wind farms inside an area of the sea plan stay on top
        [...this.found].sort((a, b) => b.km2 - a.km2).forEach((a) => {
            const shape = L.polygon(a.polygons, { pane: PANE });
            shape.bindTooltip(() => { const s = document.createElement('span'); s.textContent = `${a.name} (${a.status.toLowerCase()})`; return s; }, { sticky: true });
            shape.on('click', (e) => {
                L.DomEvent.stopPropagation(e);
                if (editor.mode === 'select') this.choose(a, false);
                else editor._mapClick(e.latlng);
            });
            this.shapes.set(a.id, shape);
            this._style(a);
            this.layer.addLayer(shape);
        });
        this.layer.addTo(map);
        if (!fit || !this.found.length) return;
        // all areas together would show the whole Atlantic: start with Europe
        const all = this.found.length === this.areas.length;
        const bounds = L.latLngBounds(this.found.filter((a) => !all || a.source !== 1).flatMap((a) => a.polygons.map(([outline]) => outline).flat()));
        map.fitBounds(bounds, { padding: [30, 30], maxZoom: 11 });
    }

    /** Copies the chosen area to the site as an area or as an exclusion zone. */
    use(kind) {
        const area = this.chosen;
        const editor = this.host.map();
        if (!area || !editor) return;
        const { areas, holes } = shapesToUse(area, this.host.turbineMw());
        const ids = editor.transact(() => {
            const main = areas.map((s) => editor._insertShape(kind === 'areas' ? s : { coords: s.coords, name: s.name, source: s.source }, kind));
            if (kind === 'areas') holes.forEach((s) => editor._insertShape(s, 'exclusions'));
            return main;
        });
        const bounds = L.latLngBounds(areas.flatMap((s) => s.coords));
        this.host.use(kind, ids, area);
        editor.map.fitBounds(bounds, { padding: [50, 50], maxZoom: 13 });
    }
}
