/** Number of export cables: the calculation of the server (owf_sizing.circuits_needed), in words and as a table. */
import { el } from '../map/mapDom.js?v=f81fa3089c';
import { courseChart, fmt } from './designCharts.js?v=5ed2b294a2';

export const COUNT_CSS = `
.owf-count{border:1px solid #dde3e8;border-radius:6px;padding:9px 11px;margin-top:8px;max-width:1080px}
.owf-count>b{font-size:15px;display:block}
.owf-count table{margin-bottom:4px}
.owf-count .owf-ok{color:#14591c;font-weight:600}
.owf-count .owf-no{color:#8f1414}
.owf-count dl{display:grid;grid-template-columns:minmax(120px,max-content) 1fr;gap:3px 12px;margin:6px 0;font-size:12px}
.owf-count dt{color:#52606d}
.owf-count dd{margin:0}
`;

const cables = (n) => `${n} cable${n === 1 ? '' : 's'}`;
const PLACE_OF = { landfall: 'at the landfall', land: 'on land', sea: 'at sea' };
const PLACE = { landfall: 'at the landfall', 'land cable': 'on land', 'submarine cable': 'at sea' };

/** How the number came about, row by row: [[what, value]]. Also for the report. */
export function countFacts(r) {
    const k = r.kms;
    const facts = [
        ['Power', `${fmt(r.station_mw, 0)} MW from each offshore substation${r.stations > 1 ? `, ${r.stations} substations` : ''}`],
        ['Length', `${fmt(r.km, 1)} km: ${[['sea', 'at sea'], ['landfall', 'landfall'], ['land', 'on land']].filter(([key]) => k[key] > 0).map(([key, text]) => `${fmt(k[key], 1)} km ${text}`).join(', ')}`],
        ['Weakest place', `${PLACE[r.limit] || r.limit}: ${r.cable} may carry ${fmt(r.rating_a, 0)} A in this soil, with the wind load`],
        ['Charging current', `${fmt(r.charging_mvar, 0)} Mvar, ${fmt(r.charging_total_a, 0)} A for each cable. Shared between both ends so that the weakest place carries least of it: ` +
            `${r.course.places.map((p) => `${fmt(p.charging_a, 0)} A ${PLACE_OF[p.place]}`).join(', ')}`],
        ['One cable carries', `${fmt(Math.min(r.capacity_mw, r.max_circuit_mw), 0)} MW${r.capacity_mw > r.max_circuit_mw ? ` (${fmt(r.capacity_mw, 0)} MW by its current; ${fmt(r.max_circuit_mw, 0)} MW is taken as the most to lose at once)` : ''}`]
    ];
    const { copper, aluminium } = r.metals || {};
    if (copper && aluminium) {
        const need = (m) => (m.needed ? `${cables(m.needed)} per substation, up to ${fmt(m.capacity_mw, 0)} MW each` : 'more than 8 per substation');
        facts.push(['With copper', need(copper)], ['With aluminium', need(aluminium)]);
    }
    return facts;
}

export const countTitle = (r) => (r.needed ? `${fmt(r.kv, 0)} kV: ${cables(r.needed_per_station)} per offshore substation${r.stations > 1 ? `, ${r.needed} in total` : ''}` : `${fmt(r.kv, 0)} kV: not possible, more than 8 cables per offshore substation`);

const PLACES = { sea: 'at sea', landfall: 'at the landfall', land: 'on land' };

/** One card per HVDC voltage: the links the power needs and what each conductor would be. */
export function linkCards(links) {
    return (links || []).map((r) => el('div', { class: 'owf-count' }, [
        el('b', { text: `±${fmt(r.dc_kv, 0)} kV HVDC: ${r.links} link${r.links === 1 ? '' : 's'}, ${r.cables} DC cables${r.returns ? ' and a return cable' : ''} each` }),
        el('dl', {}, [['Link', `${r.link}, up to ${fmt(r.limit_mw, 0)} MW`], ['Power', `${fmt(r.link_mw, 0)} MW on each link, one converter platform per link`], ['Current', `${fmt(r.current_a, 0)} A in each cable, without charging current`],
            ['One outage loses', `${fmt(r.outage_mw, 0)} MW`]].flatMap(([a, b]) => [el('dt', { text: a }), el('dd', { text: b })])),
        el('table', { class: 'emap-table' }, [
            el('thead', {}, [el('tr', {}, [['Place', 0], ['Conductor', 0], ['Cable', 0], ['It may carry A', 1], ['Loading %', 1]].map(([t, num]) => el('th', { text: t, class: num ? 'emap-num' : null })))]),
            el('tbody', {}, r.places.map((p) => el('tr', {}, [el('td', { text: `${fmt(p.km, 1)} km ${PLACES[p.place]}` }), el('td', { text: p.material }), el('td', { text: p.cable || 'none carries the current' }),
                ...[p.rating_a, p.loading_pct].map((v) => el('td', { class: 'emap-num', text: v === null ? '–' : fmt(v, 0) }))])))
        ])
    ]));
}

/** One card per voltage. use(kv): take this voltage for the design. */
export function countCards(rows, { use = null, used = [] } = {}) {
    return rows.map((r) => el('div', { class: 'owf-count' }, [
        el('b', { text: countTitle(r) }),
        el('dl', {}, countFacts(r).flatMap(([a, b]) => [el('dt', { text: a }), el('dd', { text: b })])),
        el('table', { class: 'emap-table' }, [
            el('thead', {}, [el('tr', {}, [['Cables', 1], ['MW per cable', 1], ['It can carry MW', 1], ['Loading %', 1], ['', 0]].map(([t, n]) => el('th', { text: t, class: n ? 'emap-num' : null })))]),
            el('tbody', {}, r.tries.map((t) => el('tr', {}, [
                ...[t.circuits, t.mw, Math.min(t.capacity_mw, r.max_circuit_mw), t.loading_pct].map((v) => el('td', { class: 'emap-num', text: fmt(v, 0) })),
                el('td', { class: t.fits ? 'owf-ok' : 'owf-no', text: t.fits ? '✓ enough' : '✕ too few' })])))
        ]),
        r.needed ? courseChart(r) : null,
        use && r.needed ? el('button', { type: 'button', text: used.length === 1 && used[0] === r.kv ? `${fmt(r.kv, 0)} kV is chosen` : `Use ${fmt(r.kv, 0)} kV for the design`, disabled: used.length === 1 && used[0] === r.kv, onclick: () => use(r.kv) }) : null
    ]));
}
