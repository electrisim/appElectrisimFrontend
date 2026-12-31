/**
 * Results tab "P-Q and U-Q": the capability of the design against the grid code, and the highest current the export cables carry
 * in the load flows of both studies.
 */
import { el, selectField } from '../map/mapDom.js?v=f81fa3089c';
import { capabilityChart, fmt, pointChart } from './designCharts.js?v=1334011d20';
import { CHECK_NAMES, CURRENT_PLACES } from './designReport.js?v=3514d63861';

const SIDES = [['supply', 'Most reactive power supplied'], ['absorb', 'Most reactive power absorbed']];

/** The capability of the P-Q or U-Q study as a chart, or null. */
export function capability(check, kind, title = null) {
    const { curve: c, requirement: r } = check || {};
    if (!c || !r) return null;
    const need = (x) => r[x].map((v, i) => [v, r.q_min_mvar[i], r.q_max_mvar[i]]);
    if (kind === 'uq') {
        return capabilityChart({ title: title ?? 'U-Q capability at full power', levelLabel: 'Voltage (pu)', levelUnit: 'pu', levelDigits: 3, curve: c.u_pu.map((v, i) => [v, c.q_min_mvar[i], c.q_max_mvar[i]]), requirement: need('u_pu') });
    }
    return capabilityChart({ title: title ?? 'P-Q capability at nominal voltage', levelLabel: 'Active power (MW)', levelUnit: 'MW', curve: c.p_max_mw.map((v, i) => [v, c.q_min_mvar[i], c.q_max_mvar[Math.min(i, c.p_min_mw.length - 1)]]), requirement: need('p_mw') });
}

/** Highest current of the cables at one place in the load flows of a study, or null. kind: 'pq' over the power, 'uq' over the voltage. */
export function currentChart(check, kind, place, title = null) {
    const k = check?.currents;
    if (!k?.highest[place]) return null;
    const full = Math.max(...k.points.map((p) => p.p_mw));
    const at = (p) => (kind === 'pq' ? p.p_mw : p.u_pu);
    const points = (side) => k.points.filter((p) => p.side === side && p.i[place] && (kind === 'pq' || p.p_mw > 0.9 * full)).sort((a, b) => at(a) - at(b))
        .map((p) => [at(p), 1000 * p.i[place][0], `${fmt(p.p_mw, 0)} MW, ${fmt(p.u_pu, 3)} pu, ${fmt(p.q_mvar, 0)} Mvar\nCurrent: ${fmt(1000 * p.i[place][0], 0)} A\nLoading: ${fmt(p.i[place][1], 1)} %`]);
    const series = SIDES.map(([side, name]) => ({ name, points: points(side) })).filter((r) => r.points.length);
    if (!series.length) return null;
    return pointChart({ title: title ?? `Highest current ${CURRENT_PLACES[place]}: ${kind === 'pq' ? 'P-Q study, nominal voltage' : 'U-Q study, full power'}`, series, limit: [1000 * k.highest[place].max_i_ka, 'The cable may carry', 'A'],
        xLabel: kind === 'pq' ? 'Active power at the connection point (MW)' : 'Voltage at the connection point (pu)', yLabel: 'Current (A)', xDigits: kind === 'pq' ? 0 : 2 });
}

/** The place whose cable has the highest loading in both studies. */
export function hardestPlace(checks) {
    const all = ['pq', 'uq'].flatMap((k) => Object.entries(checks[k]?.currents?.highest || {}));
    return all.length ? all.reduce((a, b) => (b[1].loading_pct > a[1].loading_pct ? b : a))[0] : null;
}

export class CompliancePanel {
    /** actions: { compliance(kind, report), detail() } */
    constructor(result, actions) {
        this.result = result;
        this.actions = actions;
        this.place = hardestPlace(result.checks);
    }

    render(tableOf) {
        const { checks } = this.result;
        const kinds = ['pq', 'uq'].filter((k) => checks[k]);
        if (!kinds.length) return [el('p', { text: 'The P-Q and U-Q capability were not studied. Switch them on under "Studies" in the input data.' })];
        const out = [...kinds.map((k) => el('p', { style: 'max-width:1000px' }, [el('b', { text: `${CHECK_NAMES[k]}: ` }), checks[k].text])),
            el('div', { class: 'owf-row' }, kinds.map((k) => capability(checks[k], k))), this._detail(kinds)];
        if (this.place) out.push(...this._currents(tableOf));
        return [...out, ...tableOf('pq'), ...tableOf('uq')].filter(Boolean);
    }

    /** The whole result of the studies in their own windows, once it was calculated with them. */
    _detail(kinds) {
        const { checks } = this.result;
        const ready = kinds.filter((k) => checks[k].report);
        const button = (text, onclick) => el('button', { type: 'button', text, onclick });
        return el('div', { class: 'owf-actions' }, ready.length ? ready.map((k) => button(`Open the detailed ${k === 'pq' ? 'P-Q' : 'U-Q'} results`, () => this.actions.compliance(k, checks[k].report)))
            : [button('Calculate detailed P-Q and U-Q results', () => this.actions.detail()), el('span', { class: 'emap-note', style: 'align-self:center', text: 'Keeps every load flow and opens in the windows of the grid code studies. Takes about a minute.' })]);
    }

    _currents(tableOf) {
        const { checks } = this.result;
        const places = Object.keys(CURRENT_PLACES).filter((p) => checks.pq?.currents?.highest[p] || checks.uq?.currents?.highest[p]);
        const charts = el('div', { class: 'owf-row' });
        const draw = () => charts.replaceChildren(...['pq', 'uq'].map((k) => currentChart(checks[k], k, this.place)).filter(Boolean));
        const select = selectField('Cable', places.map((p) => [p, `${CURRENT_PLACES[p].replace(/^./, (x) => x.toUpperCase())}: ${(checks.pq?.currents?.highest[p] || checks.uq.currents.highest[p]).cable}`]), this.place, (v) => { this.place = v; draw(); });
        Object.assign(select.style, { maxWidth: '460px', marginBottom: '12px' });
        draw();
        return [el('h4', { text: 'Highest current of the export cables' }), select, charts,
            el('p', { class: 'emap-note', style: 'max-width:1000px', text: 'The studies look for the most reactive power the design can give or take, with the turbines and STATCOMs at their limits. That is more than the grid code asks for, so a cable can come close to its rating here, or exceed it: the plant control then has to limit the reactive power. The cables themselves are chosen for the corners of the grid code, the first column of currents in the table.' }),
            ...tableOf('currents')];
    }
}
