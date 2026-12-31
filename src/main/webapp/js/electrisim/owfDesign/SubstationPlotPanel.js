/** Part "Plot of the onshore substation" of the tab "Cable routes": plots that suit, or any plot with a click on the map (plotSites.js). */
import { el, numberField } from '../map/mapDom.js?v=f81fa3089c';
import { polygonAreaKm2 } from '../map/mapUtils.js?v=e6b3bcc053';
import { loadPermits } from './plotRouting.js?v=a053b9d3a5';
import { MOST_KM, SUGGEST_KM, concerns, drawnSite, plotInfo, plotTitle, plotsNear, suggestPlots, usualArea } from './plotSites.js?v=dbd337e80d';

const PANE = 'site-plots';
const COLOUR = '#6a1b9a';
const title = (p) => (p.drawn ? 'Your own area' : `${p.region} ${p.number}, ${p.commune}`);
const covered = (p) => (p.covers?.length ? `on ${p.covers.length} plot${p.covers.length > 1 ? 's' : ''}: ${p.covers.slice(0, 6).map((x) => `${x.region} ${x.number} (${[x.owner, `${x.ha} ha`].filter(Boolean).join(', ')})`).join('; ')}${p.covers.length > 6 ? ' and others' : ''}` : '');
/** One line about a plot. */
export const plotLine = (p) => (p.drawn ? [`${p.ha} ha`, covered(p)].filter(Boolean).join(', ') : [p.use, p.owner || 'owner not published', `${p.ha} ha`].filter(Boolean).join(', '));

export class SubstationPlotPanel {
    /** host: map(), landSite(), power() -> MW, usePlot(info), sitePlot() -> the plot the substation stands on, or null, placeGrid(), register(at) -> is there a land register */
    constructor(host) {
        this.host = host;
        this.ha = '';               // empty: the usual area for the power
        this.reach = SUGGEST_KM;
        this.root = el('div', { class: 'owf-plots' });
        this.now = el('p', { class: 'emap-note' });
        this.area = el('div');
        this.suggestButton = el('button', { type: 'button', text: 'Suggest plots', title: 'Plots with enough open ground around the grid connection point', onclick: () => this.suggest() });
        this.pickButton = el('button', { type: 'button', text: 'Choose on the map', title: 'Click a place on land: its plots are drawn, and you choose one', 'aria-pressed': 'false', onclick: () => this.pick() });
        this.drawButton = el('button', { type: 'button', text: 'Draw the area', title: 'Draw the outline of the substation yourself: click its corners on the map', 'aria-pressed': 'false', onclick: () => this.draw() });
        this.needGrid = el('div', { class: 'emap-warning', style: 'display:none' }, [el('span', { text: 'Place the grid connection point first: the plots are looked for around it. ' }),
            el('button', { type: 'button', text: 'Place the grid connection point', onclick: () => this.host.placeGrid() })]);
        this.message = el('p', { class: 'emap-message', role: 'status' });
        this.list = el('div');
        this.card = el('div');
        this.root.append(el('h4', { text: 'Plot of the onshore substation' }), this.now, this.area, this.needGrid, el('div', { class: 'emap-row' }, [this.suggestButton, this.pickButton, this.drawButton]), this.message, this.card, this.list);
        this._drawArea();
    }

    start(data) {
        this.data = data;
        this.refresh();
        this._draw();
    }

    /** The area looked for: entered, that of the layout of a finished design, or the usual one for the power. */
    _need() { return this.ha === '' ? this._usual()[0] : this.ha; }

    _usual() { const layout = this.host.stationArea?.(); return layout ? [Math.ceil(layout * 10) / 10, 'layout'] : [usualArea(this.host.power()), 'typical']; }

    _drawArea() {
        const box = numberField('Area of the substation', this.ha, 'ha', { min: 0.1, max: 100, placeholder: 'typical', title: 'Planning value of Electrisim: 6 ha for 1000 MW, at least 2 ha. After a design: the area of its onshore substation, see "Layout on the plot" in the results' }, (v) => { this.ha = v; this._drawList(); this._drawCard(); });
        this.areaInput = box.querySelector('input');
        const reach = numberField('Look for plots within', this.reach, 'km', { min: 0.3, max: MOST_KM, step: 0.1, title: `Distance from the grid connection point, up to ${MOST_KM} km. A larger distance asks the land register for more parts and takes longer` }, (v) => { this.reach = v === '' ? SUGGEST_KM : v; this.refresh(); });
        this.area.replaceChildren(el('div', { class: 'emap-row' }, [box, reach]));
    }

    refresh() {
        const p = this.host.sitePlot();
        const grid = !!this.host.landSite().grid;
        this.now.textContent = p ? `The substation stands on ${plotTitle(p)}: ${plotLine(p)}.` : 'Choose the plot the substation is built on, or draw its area. It is placed where there is most room, and the routes on land lead there.';
        this.needGrid.style.display = grid ? 'none' : '';
        this.areaInput.placeholder = `${this._usual()[1]}: ${this._usual()[0]}`;
        this.suggestButton.disabled = !!this.controller || !grid;
        this.drawButton.disabled = !!this.controller;
        this.drawButton.setAttribute('aria-pressed', String(this.host.map()?.mode === 'draw_site'));
        this.pickButton.disabled = !!this.controller;
        this.pickButton.setAttribute('aria-pressed', String(this.host.map()?.mode === 'pick_plot'));
    }

    _say(text, kind = '') {
        this.message.textContent = text;
        this.message.className = `emap-message ${kind}`;
    }

    async _work(what, job) {
        if (this.controller || !this.data) return;
        const controller = this.controller = new AbortController();
        this.refresh();
        this._say(what);
        try {
            this.permits = await loadPermits();
            await job({ signal: controller.signal, onProgress: (done, all) => this._say(`${what} ${done} of ${all} parts`) });
        } catch (err) {
            if (!controller.signal.aborted) {
                console.error('Plots:', err);
                this._say(err instanceof TypeError || /^Land register/.test(err.message) ? 'The land register did not answer. Try again later.' : err.message, 'emap-error');
            }
        } finally {
            this.controller = null;
            if (this.host.map()) this.refresh();
        }
    }

    suggest() {
        const site = this.host.landSite();
        if (!site.grid) return undefined;
        if (this.host.map().mode === 'pick_plot') this.host.map().setMode('select');
        return this._work('Looking for plots in the land register…', async (options) => {
            const found = await suggestPlots(this.data, this.permits, { grid: site.grid, landfall: site.landfall, ha: this._need(), zones: site.zones, reach: this.reach, ...options });
            this.rows = found.plots;
            this.around = null;
            this.chosen = null;
            this._say(found.plots.length ? `${found.plots.length} of ${found.looked} plots suit best. Click one here or on the map.` : `None of the ${found.looked} plots within ${this.reach} km of the grid connection point suits. Try a longer distance or a smaller area, or choose on the map.`);
            this._drawList();
            this._drawCard();
            this._draw();
            if (found.plots.length) this.host.map().map.fitBounds(L.latLngBounds([...found.plots.flatMap((p) => p.polygons[0][0]), [site.grid.lat, site.grid.lng]]), { padding: [30, 30], maxZoom: 15 });
        });
    }

    /** The next click on the map chooses a place, the plots around it are drawn. */
    pick() {
        const editor = this.host.map();
        editor.setMode(editor.mode === 'pick_plot' ? 'select' : 'pick_plot');
        this.refresh();
    }

    /** The user draws the outline of the substation. */
    draw() {
        const editor = this.host.map();
        editor.setMode(editor.mode === 'draw_site' ? 'select' : 'draw_site');
        this.refresh();
    }

    /** The outline is drawn: the substation stands in it. In Poland the plots under it are looked up first. */
    async drawn(coords) {
        if (this.controller) return;
        const most = 400;
        if (polygonAreaKm2(coords) * 100 > most) { this._say(`That area is larger than ${most} ha. Draw the substation only.`, 'emap-error'); return; }
        const [lat, lng] = [0, 1].map((k) => coords.reduce((s, p) => s + p[k], 0) / coords.length);
        let info = null;
        if (this.host.register({ lat, lng })) {
            const reach = 0.25 + Math.max(...coords.map((p) => Math.hypot((p[0] - lat) * 111.2, (p[1] - lng) * 64.5)));
            await this._work('Reading the plots under the area…', async (options) => {
                const found = await plotsNear({ lat, lng }, reach, options);
                if (found.plots.length) info = drawnSite(coords, { found, permits: this.permits, data: this.data });
            });
        }
        if (!this.host.map()) return;
        const known = !!info;
        info ||= drawnSite(coords);
        this.around = null;
        this.chosen = null;
        this.rows = null;
        this._drawCard();
        this._drawList();
        this._draw();
        this.host.usePlot(info);
        const against = concerns(info, this._need());
        this._say(`${info.ha} ha. ${against.length ? `Check: ${against.join('; ')}.` : known ? `Suits a substation of ${this._need()} ha.` : ''}${known ? '' : ' The plots under it could not be looked up.'}`, against.length ? 'emap-warning' : '');
        this.refresh();
    }

    /** A click on the map while plots are chosen. */
    picked(at) {
        const known = (this.around?.plots || []).find((p) => p.polygons.some(([outline]) => L.polygon(outline).getBounds().contains(at) && this._inside(at, outline)));
        if (known) { this._choose(plotInfo(known, { ...this.around, permits: this.permits, data: this.data })); return undefined; }
        return this._work('Reading the plots here…', async (options) => {
            const found = await plotsNear(at, 0.45, options);
            this.around = found;
            this.rows = null;
            const plot = found.plots.find((p) => p.polygons.some(([outline]) => this._inside(at, outline)));
            this._say(plot ? 'Click another plot to look at it, or use this one.' : 'The land register has no plot here. Click a place on land in Poland.', plot ? '' : 'emap-error');
            this._drawList();
            if (plot) this._choose(plotInfo(plot, { ...found, permits: this.permits, data: this.data }));
            else this._draw();
            const { map } = this.host.map();
            if (plot && map.getZoom() < 14) map.setView(at, 15);
        });
    }

    _inside({ lat, lng }, ring) {
        let on = false;
        for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) if ((ring[i][1] > lng) !== (ring[j][1] > lng) && lat < (ring[j][0] - ring[i][0]) * (lng - ring[i][1]) / (ring[j][1] - ring[i][1]) + ring[i][0]) on = !on;
        return on;
    }

    _choose(info) {
        this.chosen = info;
        this._drawList();
        this._drawCard();
        this._draw();
    }

    _drawCard() {
        const p = this.chosen;
        if (!p) { this.card.replaceChildren(); return; }
        const against = concerns(p, this._need());
        this.card.replaceChildren(el('div', { class: 'emap-area-card' }, [el('h4', { text: `Plot ${title(p)}` }), el('div', { text: `${plotLine(p)}. Free circle of ${2 * p.freeM} m, ${p.houseM === null ? 'no house within 200 m of the plot' : `nearest house ${p.houseM} m from the middle`}.` }),
            against.length ? el('p', { class: 'emap-warning', text: `Check: ${against.join('; ')}.` }) : el('p', { class: 'emap-note', text: `Suits a substation of ${this._need()} ha.` }),
            el('div', { class: 'emap-row' }, [el('button', { type: 'button', class: 'emap-primary', text: 'Place the onshore substation here', onclick: () => {
                this.around = null;
                this.chosen = null;
                this.rows = null;
                this._say('');
                this.host.usePlot(p);
                this._drawCard();
                this._drawList();
                this._draw();
                this.refresh();
            } })])]));
        this.card.scrollIntoView({ block: 'nearest' });
    }

    _drawList() {
        const rows = this.rows || [];
        this.list.replaceChildren(...(rows.length ? [el('table', { class: 'emap-table' }, [
            el('thead', {}, [el('tr', {}, ['Plot', 'ha', 'Owner', 'Grid', ''].map((text) => el('th', { text })))]),
            el('tbody', {}, rows.map((p, i) => el('tr', { 'aria-selected': String(p === this.chosen), title: `${plotLine(p)}${concerns(p, this._need()).length ? `. Check: ${concerns(p, this._need()).join('; ')}` : ''}` }, [
                el('td', { text: `${i + 1}. ${p.region} ${p.number}` }), el('td', { class: 'emap-num', text: String(p.ha) }), el('td', { text: p.owner || '–' }), el('td', { class: 'emap-num', text: `${p.gridKm.toFixed(1)} km` }),
                el('td', {}, [el('button', { type: 'button', text: 'Show', 'aria-label': `Show plot ${title(p)}`, onclick: () => { this._choose(p); this.host.map().map.panTo([p.at.lat, p.at.lng]); } })])])))])] : []));
    }

    _draw() {
        const editor = this.host.map();
        if (!editor) return;
        const { map } = editor;
        this.layer?.remove();
        this.layer = null;
        const all = this.rows ? this.rows.map((p, i) => [p, `${i + 1}. ${title(p)}\n${plotLine(p)}`]) : (this.around?.plots || []).map((p) => [p, title(p)]);
        if (!all.length && !this.chosen) return;
        if (!map.getPane(PANE)) map.createPane(PANE).style.zIndex = 392;
        this.layer = L.featureGroup([], { attribution: 'Plots: GUGiK' });
        const add = (p, text, style) => {
            const shape = L.polygon(p.polygons, { pane: PANE, color: COLOUR, weight: 1, fillOpacity: 0.06, ...style });
            shape.bindTooltip(() => { const s = document.createElement('span'); s.style.cssText = 'display:block;white-space:pre-line;width:max-content;max-width:340px'; s.textContent = text; return s; }, { sticky: true });
            shape.on('click', (e) => {
                L.DomEvent.stopPropagation(e);
                if (editor.mode !== 'select' && editor.mode !== 'pick_plot') editor._mapClick(e.latlng);
                else this._choose(this.rows ? p : plotInfo(p, { ...this.around, permits: this.permits, data: this.data }));
            });
            this.layer.addLayer(shape);
        };
        all.filter(([p]) => p.id !== this.chosen?.id).forEach(([p, text]) => add(p, text, this.rows ? { weight: 2, fillOpacity: 0.15 } : {}));
        if (this.chosen) {
            add(this.chosen, `${title(this.chosen)}\n${plotLine(this.chosen)}`, { weight: 3, fillOpacity: 0.3 });
            this.layer.addLayer(L.circleMarker([this.chosen.at.lat, this.chosen.at.lng], { pane: PANE, radius: 5, color: '#fff', weight: 2, fillColor: COLOUR, fillOpacity: 1, interactive: false }));
        }
        this.layer.addTo(map);
    }

    hide() {
        this.controller?.abort();
        this.layer?.remove();
        this.layer = null;
    }
}
