/**
 * Order in which the site is put on the map: turbines, offshore substations, landfall, onshore substation, grid connection.
 * The bar under the tools shows what is done and what comes next. siteSteps() and suggestStations() have no DOM access.
 */
import { distanceKm, nearPolygon } from '../map/mapUtils.js?v=e6b3bcc053';
import { el } from '../map/mapDom.js?v=f81fa3089c';
import { siteSummary } from './designModel.js?v=eefacab19e';

export const GUIDE_CSS = `
.owf-guide{display:flex;flex-wrap:wrap;gap:6px 4px;align-items:center;padding:7px 12px;border-bottom:1px solid #dde3e8;background:#fff;flex-shrink:0}
.owf-guide ol{display:flex;flex-wrap:wrap;gap:4px;list-style:none;margin:0;padding:0;align-items:center}
.owf-guide li{display:flex;align-items:center;gap:4px}
.owf-guide li:not(:last-child)::after{content:'›';color:#7b8794;font-size:16px}
.emap .owf-guide li button{display:flex;gap:7px;align-items:center;border-radius:16px;padding:4px 11px 4px 5px;border-color:#dde3e8}
.owf-guide li i{font-style:normal;font-weight:700;font-size:12px;width:21px;height:21px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;background:#e3e8ed;color:#3e4c59}
.owf-guide li.done i{background:#2e7d32;color:#fff}
.emap .owf-guide li.now button{border-color:#1565c0;box-shadow:0 0 0 1px #1565c0;font-weight:600}
.owf-guide li.now i{background:#1565c0;color:#fff}
.owf-guide .owf-next{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-left:10px;color:#3e4c59}
.owf-guide .owf-next select{width:auto}
`;

/** Steps with their state: [{ id, name, done, optional, value }]; the first one that is not done and not optional comes next. */
export function siteSteps(data, settings) {
    const s = siteSummary(data);
    const byDesign = settings.options.station_mode === 'design';
    const lengths = settings.lengths.sea_km !== '';
    const mw = Number((s.turbines.length * settings.turbine.p_mw).toFixed(1));
    return [
        { id: 'turbines', name: 'Wind turbines', done: s.turbines.length >= 4, value: s.turbines.length ? `${s.turbines.length}, ${mw} MW` : '' },
        { id: 'stations', name: 'Offshore substation', done: byDesign || s.substations.length > 0, value: byDesign ? 'placed by the design' : s.substations.length ? String(s.substations.length) : '' },
        { id: 'landfall', name: 'Landfall', done: !!s.landfall, optional: true, value: s.landfall ? '' : 'optional' },
        { id: 'onshore', name: 'Onshore substation', done: !!s.onshore || lengths, value: '' },
        { id: 'grid', name: 'Grid connection point', done: !!s.grid || lengths, value: '' }
    ];
}

/** Number of offshore substations usual for a power; the user can choose another one. */
export const usualStations = (mw) => Math.max(1, Math.min(4, Math.ceil(mw / 900)));

/**
 * Places for n offshore substations: in the middle of n groups of turbines of similar size, as close to it as the distance to
 * the turbines and the exclusion zones allow. Returns [{ lat, lng }].
 */
export function suggestStations(turbines, n, zones = []) {
    if (!turbines.length) return [];
    const [lat0, lng0] = [turbines[0].lat, turbines[0].lng];
    const k = Math.cos(lat0 * Math.PI / 180) * 111.32;
    const pts = turbines.map((t) => [(t.lng - lng0) * k, (t.lat - lat0) * 111.2]);
    const mean = (list) => [0, 1].map((i) => list.reduce((a, p) => a + p[i], 0) / list.length);
    // cut the farm across its longest direction into groups of equal size
    const c = mean(pts);
    const [xx, yy, xy] = pts.reduce((a, [x, y]) => [a[0] + (x - c[0]) ** 2, a[1] + (y - c[1]) ** 2, a[2] + (x - c[0]) * (y - c[1])], [0, 0, 0]);
    const axis = 0.5 * Math.atan2(2 * xy, xx - yy);
    const order = [...pts].sort((a, b) => (a[0] - b[0]) * Math.cos(axis) + (a[1] - b[1]) * Math.sin(axis));
    const groups = Array.from({ length: n }, (_, i) => order.slice(Math.round(i * pts.length / n), Math.round((i + 1) * pts.length / n))).filter((g) => g.length);
    const at = ([x, y]) => ({ lat: lat0 + y / 111.2, lng: lng0 + x / k });
    let pitch = Infinity;
    turbines.slice(0, 60).forEach((a, i) => turbines.forEach((b, j) => { if (i !== j) pitch = Math.min(pitch, distanceKm(a.lat, a.lng, b.lat, b.lng)); }));
    const clear = Math.max(0.35, Math.min(1, 0.45 * (Number.isFinite(pitch) ? pitch : 1)));
    return groups.map((g) => {
        const m = mean(g);
        for (let r = 0; r <= 12; r += 0.1) {
            const steps = r ? Math.max(8, Math.round(2 * Math.PI * r / 0.15)) : 1;
            for (let i = 0; i < steps; i++) {
                const p = at([m[0] + r * Math.cos(2 * Math.PI * i / steps), m[1] + r * Math.sin(2 * Math.PI * i / steps)]);
                if (turbines.every((t) => distanceKm(p.lat, p.lng, t.lat, t.lng) >= clear) && !zones.some((z) => nearPolygon(p.lat, p.lng, z, 0.2))) return p;
            }
        }
        return at(m);
    });
}

/** The bar. host: { go(id), suggest(n), another(), next() } */
export class SiteGuide {
    constructor(host) {
        this.host = host;
        this.count = null;
        this.root = el('nav', { class: 'owf-guide', 'aria-label': 'Steps to describe the site' });
    }

    /** routes: '' = no public route data here, 'none', 'old' (a place was moved since), 'sea' (only the part at sea) or 'done' */
    draw(data, settings, routes = '', cables = false, plots = false) {
        const steps = siteSteps(data, settings);
        const now = steps.find((s) => !s.done && !s.optional) || null;
        this.now = now?.id || null;
        const button = (text, onclick, attrs = {}) => el('button', { type: 'button', text, onclick, ...attrs });
        const next = el('div', { class: 'owf-next' });
        const s = siteSummary(data);
        if (now?.id === 'turbines') next.append('Draw the wind farm area and fill it with turbines, or place them one by one.');
        else if (now?.id === 'stations') {
            const usual = this.count || usualStations(s.turbines.length * settings.turbine.p_mw);
            const pick = el('select', { 'aria-label': 'Number of offshore substations', onchange: (e) => { this.count = Number(e.target.value); } }, [1, 2, 3, 4].map((n) => el('option', { value: String(n), text: String(n) })));
            pick.value = String(usual);
            next.append('Click the map to place it, or let Electrisim propose', pick, button('Propose positions', () => this.host.suggest(Number(pick.value))));
        } else if (now) {
            next.append(`Click the map to place the ${now.name.toLowerCase()}.`);
            if (now.id === 'onshore' && plots) next.append(button('Choose a plot', () => this.host.plot(), { title: 'Plots of the Polish land register, with owner group, land use and building permits' }));
        }
        else {
            const landfall = steps.find((x) => x.id === 'landfall');
            next.append(landfall.done ? 'The site is complete. Go on with the grid.' : 'Ready. A landfall splits the export cable into its part at sea and on land.');
            next.append(button('Next: Grid', () => this.host.next()));
        }
        if (routes === 'old') next.append(' A place was moved: the proposed cable routes no longer fit.');
        if (routes === 'none') next.append(button('Use an existing corridor', () => this.host.corridors(), { title: 'Cable permits and the corridors of the sea plan: the export cables follow the one you choose' }));
        if (routes && routes !== 'done') next.append(button({ old: 'Propose the routes again', sea: 'Propose the routes on land' }[routes] || 'Propose cable routes', () => this.host.routes(), { title: 'Routes at sea and on land, landfall and onshore substation from public data' }));
        if (cables && (!routes || routes === 'done')) next.append(button('Draw array cables', () => this.host.cables(), { title: 'Calculates the array cables and the interlinks and draws them on the map, before the design' }));
        if (s.substations.length && now?.id !== 'stations') next.append(button('Another offshore substation', () => this.host.another()));
        this.root.replaceChildren(el('ol', {}, steps.map((x, i) => el('li', { class: x.done ? 'done' : x === now ? 'now' : null }, [
            el('button', { type: 'button', 'aria-current': x === now ? 'step' : null, onclick: () => this.host.go(x.id) }, [el('i', { text: x.done ? '✓' : String(i + 1) }), x.value ? `${x.name}: ${x.value}` : x.name])]))), next);
    }
}
