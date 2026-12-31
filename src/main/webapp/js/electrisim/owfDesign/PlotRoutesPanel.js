/**
 * Part "On land, over the plots" of the tab "Cable routes": cable or overhead line for the two sections on land, their route from plot to
 * plot (plotRouting.js), and the plots with owner group, land use and building permits, as a table and on the map.
 */
import { downloadText, el, selectField } from '../map/mapDom.js?v=f81fa3089c';
import { lineKey } from '../map/mapUtils.js?v=e6b3bcc053';
import { PLOT_CREDIT, loadPermits, plotSummary, plotsCsv, routeOverPlots } from './plotRouting.js?v=a053b9d3a5';

const PANE = 'cable-plots';
const LINES = [['cable', 'Cable in the ground'], ['overhead', 'Overhead line']];
export const LAND_PARTS = [['land', 'Landfall to onshore substation', 'landfall', 'onshore'], ['grid', 'Onshore substation to grid connection', 'onshore', 'grid']];
const COLOURS = { public: '#1565c0', private: '#c77700', unknown: '#607080', line: '#2e7d32', solar: '#7b1fa2', houses: '#c62828' };
export const PLOTS_CSS = `
.emap .owf-plots summary{cursor:pointer;font-size:12px;margin:6px 0}
.emap .owf-plots .emap-table{font-size:11px}
.emap .owf-plots .emap-table td{vertical-align:top}
.emap .owf-plot-list{max-height:320px;overflow:auto}
.emap .owf-projects{margin:4px 0 8px;padding-left:16px;font-size:12px}`;

const km = (v) => (v < 0.05 ? 'under 0.1' : v < 10 ? v.toFixed(1) : String(Math.round(v)));
const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** What a route on land runs over, in plain words. */
export function plotText(facts, overhead) {
    const s = plotSummary(facts);
    const parts = [count(s.count, 'plot')];
    if (s.unknown === s.count) parts.push('owners not published');
    else parts.push(`${s.public} public (${km(s.publicKm)} km)`, `${s.private} private (${km(s.privateKm)} km)`, ...(s.unknown ? [`${s.unknown} unknown`] : []));
    if (facts.lines) parts.push(`${count(facts.lines, 'crossing')} of lines or cables from 220 kV`);
    if (facts.railways) parts.push(count(facts.railways, 'railway crossing'));
    parts.push(facts.houseM === null || facts.houseM === undefined ? 'no house within 200 m' : `nearest house ${facts.houseM} m`);
    parts.push(`${overhead ? 'lane' : 'strip'} ${facts.laneM} m wide`);
    if (s.houses) parts.push(`${count(s.houses, 'plot')} with a permit for new houses`);
    if (s.solar) parts.push(`${count(s.solar, 'plot')} with a permit for a solar farm`);
    return parts.join(', ');
}

export class PlotRoutesPanel {
    /** host: map(), landSite() -> { landfall, onshore, grid, zones, own: { land, grid }, line(use) }, kind(use), setKind(use, value), applyLand(results), routes() -> [{ use, name, coords, plots }] */
    constructor(host) {
        this.host = host;
        this.found = {};            // use -> outlines for the map
        this.root = el('div', { class: 'owf-plots' });
        this.selects = LAND_PARTS.map(([use, label]) => selectField(label, LINES, host.kind(use), (v) => {
            host.setKind(use, v);
            if (this._ready() && this.data) this.run();
        }));
        this.button = el('button', { type: 'button', class: 'emap-primary emap-wide', text: 'Route over the plots', onclick: () => this.run() });
        this.stopButton = el('button', { type: 'button', text: 'Stop', style: 'display:none', onclick: () => this.controller?.abort() });
        this.message = el('p', { class: 'emap-message', role: 'status' });
        this.answer = el('div');
        this.show = true;
        this.root.append(el('h4', { text: 'On land, over the plots' }),
            el('p', { class: 'emap-note', text: 'Finds the way from plot to plot with the land register: few owners, public land first, away from houses and forests, and beside the lines and cables that already have a building permit. A route you drew yourself is kept and checked.' }),
            el('div', { class: 'emap-row' }, this.selects), el('div', { class: 'emap-row' }, [this.button, this.stopButton]), this.message, this.answer);
    }

    /** data: of loadRouteData() */
    start(data) {
        this.data = data;
        this.refresh();
    }

    _ready() {
        const s = this.host.landSite();
        return LAND_PARTS.some(([, , a, b]) => s[a] && s[b]);
    }

    refresh() {
        this.selects.forEach((s, i) => { s.querySelector('select').value = this.host.kind(LAND_PARTS[i][0]); });
        this.button.disabled = !!this.controller || !this._ready();
        const old = this.host.routes().filter((r) => r.plots && r.plots.key !== lineKey(r.coords));
        if (old.length && !this.controller) this._say('A route was changed. Click "Route over the plots" to look at its plots again.', 'owf-stale');
        else if (this.message.classList.contains('owf-stale')) this._say('');
        this._drawAnswer();
    }

    _say(text, kind = '') {
        this.message.textContent = text;
        this.message.className = `emap-message ${kind}`;
    }

    /** Both sections one after the other; resolves to true when at least one was found. */
    async run() {
        if (this.controller || !this.data) return false;
        const controller = this.controller = new AbortController();
        const site = this.host.landSite();
        const results = [];
        this.button.disabled = true;
        this.stopButton.style.display = '';
        this._say('Loading the building permits…');
        try {
            const permits = await loadPermits();
            for (const [use, name, a, b] of LAND_PARTS) {
                if (!site[a] || !site[b]) continue;
                const line = site.line(use);
                const found = await routeOverPlots(this.data, permits, {
                    from: site[a], to: site[b], line, zones: site.zones, keep: site.own[use], signal: controller.signal,
                    onProgress: (done, all, what) => this._say(what === 'route' ? `${name}: finding the way…` : `${name}: plots and buildings from the land register, ${done} of ${all} parts`)
                });
                this.found[use] = found;
                results.push({ use, name: line.overhead ? { land: 'Overhead line route', grid: 'Overhead line to the grid' }[use] : { land: 'Land cable route', grid: 'Grid connection route' }[use],
                    coords: found.coords, own: !!site.own[use], plots: { key: lineKey(found.coords), text: `${km(found.facts.km)} km, ${plotText(found.facts, line.overhead)}`, overhead: line.overhead, facts: found.facts, notes: found.notes, date: new Date().toISOString().slice(0, 10) } });
            }
            if (!this.host.map()) return false;
            this.host.applyLand(results);
            this._say('');
            this.host.landDone?.();
        } catch (err) {
            if (controller.signal.aborted) this._say('Stopped.');
            else {
                console.error('Routes over plots:', err);
                this._say(err instanceof TypeError || /^Land register/.test(err.message) ? 'The land register did not answer. The routes over the land cover stay on the map. Try again later.' : err.message, 'emap-error');
            }
        } finally {
            this.controller = null;
            this.stopButton.style.display = 'none';
            if (this.host.map()) { this.refresh(); this.draw(); }
        }
        return results.length > 0;
    }

    _drawAnswer() {
        const routes = this.host.routes().filter((r) => r.plots);
        const key = JSON.stringify(routes.map((r) => [r.id, r.name, r.plots.key, r.plots.date]));
        if (key === this.key) return;
        this.key = key;
        if (!routes.length) { this.answer.replaceChildren(); return; }
        const projects = [...new Set(routes.flatMap((r) => plotSummary(r.plots.facts).projects))];
        const notes = [...new Set(routes.flatMap((r) => r.plots.notes || []))];
        const cell = (text, attrs = {}) => el('td', { text, ...attrs });
        this.answer.replaceChildren(...[
            el('table', { class: 'emap-routes' }, [el('thead', {}, [el('tr', {}, ['Route', 'km', 'Over'].map((text) => el('th', { text })))]),
                el('tbody', {}, routes.map((r) => el('tr', {}, [cell(r.name), cell(km(r.plots.facts.km)), cell(plotText(r.plots.facts, r.plots.overhead))])))]),
            ...notes.map((text) => el('p', { class: 'emap-note', text })),
            projects.length ? el('details', {}, [el('summary', { text: `Lines and cables with a building permit on these plots: ${projects.length}` }), el('ul', { class: 'owf-projects' }, projects.map((text) => el('li', { text })))]) : null,
            ...routes.map((r) => el('details', {}, [el('summary', { text: `${r.name}: list of ${count(r.plots.facts.plots.length, 'plot')}` }), el('div', { class: 'owf-plot-list' }, [el('table', { class: 'emap-table' }, [
                el('thead', {}, [el('tr', {}, ['Plot', 'Land use', 'Owner', 'm', 'Permits'].map((text) => el('th', { text })))]),
                el('tbody', {}, r.plots.facts.plots.map((p) => el('tr', { title: p.id }, [cell(`${p.region} ${p.number}`), cell(p.use || '–'), cell(p.owner || '–'), cell(String(Math.round(1000 * p.km)), { class: 'emap-num' }),
                    cell([p.power.length ? `${count(p.power.length, 'power project')}` : '', p.houses ? 'new houses' : '', p.solar ? 'solar farm' : ''].filter(Boolean).join(', '), { title: p.power.map((x) => `${x.name} (${x.year})`).join('\n') })])))])])])),
            el('button', { type: 'button', class: 'emap-wide', text: 'Save the list of plots (CSV)', onclick: () => downloadText('plots-on-the-route.csv', plotsCsv(routes.map((r) => ({ name: r.name, plots: r.plots.facts.plots }))), 'text/csv') }),
            el('p', { class: 'emap-credit', text: `Sources: ${PLOT_CREDIT}. For studies only: the binding data are with the county. Environmental decisions, local plans and agreements with the owners are not in the data.` })
        ].filter(Boolean));
    }

    /** Plots under the routes, and those around them with a permit. */
    draw() {
        const editor = this.host.map();
        if (!editor) return;
        const { map } = editor;
        this.layer?.remove();
        if (!this.show) return;
        if (!map.getPane(PANE)) map.createPane(PANE).style.zIndex = 388;        // above the corridors, below the site
        this.layer = L.featureGroup([], { attribution: 'Plots: GUGiK, permits: GUNB' });
        const add = (p, style, text) => {
            const shape = L.polygon(p.polygons, { pane: PANE, weight: 1, ...style });
            shape.bindTooltip(() => { const s = document.createElement('span'); s.style.cssText = 'display:block;white-space:pre-line;width:max-content;max-width:340px'; s.textContent = text; return s; }, { sticky: true });
            shape.on('click', (e) => { L.DomEvent.stopPropagation(e); editor._mapClick(e.latlng); });
            this.layer.addLayer(shape);
        };
        const title = (p) => `Plot ${p.region} ${p.number}, ${p.commune}`;
        Object.entries(this.found).forEach(([use, f]) => {
            const under = new Map(f.facts.plots.map((p) => [p.id, p]));
            f.permitted.filter((p) => !under.has(p.id)).forEach((p) => {
                const kind = p.permit.power.length ? 'line' : p.permit.solar ? 'solar' : 'houses';
                add(p, { color: COLOURS[kind], fillOpacity: 0.12, dashArray: '3 3' }, `${title(p)}\nBuilding permit: ${p.permit.power.map((x) => `${x.name} (${x.year})`).join('\n') || (kind === 'solar' ? 'solar farm' : 'new houses')}`);
            });
            if (!this.host.routes().some((r) => r.use === use && r.plots?.key === lineKey(r.coords))) return;       // moved since
            f.plots.forEach((p) => {
                const row = under.get(p.id);
                const kind = row.public === null ? 'unknown' : row.public ? 'public' : 'private';
                add(p, { color: COLOURS[kind], fillOpacity: 0.16 }, [title(p), `${row.owner || 'Owner group not published'}${row.use ? `, ${row.use}` : ''}, ${Math.round(1000 * row.km)} m of the route`, ...row.power.map((x) => `Permit: ${x.name} (${x.year})`),
                    row.houses ? 'Permit for new houses' : '', row.solar ? 'Permit for a solar farm' : ''].filter(Boolean).join('\n'));
            });
        });
        this.layer.addTo(map);
    }

    hide() {
        this.layer?.remove();
        this.layer = null;
    }
}
export const PLOT_LEGEND = [['public', 'public owner'], ['private', 'private owner'], ['unknown', 'not published'], ['line', 'permit for a line or cable'], ['houses', 'permit for new houses'], ['solar', 'permit for a solar farm']].map(([k, name]) => [COLOURS[k], name]);
