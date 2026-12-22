/** Results of the Offshore Wind Farm Design: one page with tabs, next to the map. */
import { el } from '../map/mapDom.js?v=7fcf2447d5';
import { bars, capabilityChart, fmt, harmonicChart, timeChart } from './designCharts.js?v=e645cfa390';
import { CHECK_NAMES, COST_NAMES, LCC_PARTS, LOSS_NAMES, STATUS, optionName, resultTables } from './designReport.js?v=8dee3fe6e1';

export const RESULTS_CSS = `
.owf-page{position:absolute;inset:0;background:#fff;overflow:auto;padding:14px 18px;z-index:1200}
.owf-page h3{font-size:16px;margin:0 0 6px}
.owf-page h4{font-size:14px;margin:18px 0 6px}
.owf-page .owf-actions{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0}
.owf-page .emap-tiles{grid-template-columns:repeat(auto-fill,minmax(170px,1fr));max-width:1080px}
.owf-page .owf-subtabs{display:flex;flex-wrap:wrap;border-bottom:1px solid #dde3e8;margin:12px 0}
.owf-page .owf-subtabs button{border:0;border-bottom:3px solid transparent;border-radius:0;padding:8px 12px}
.owf-page .owf-subtabs button[aria-selected=true]{border-bottom-color:#1565c0;font-weight:600}
.owf-scroll{overflow-x:auto;max-width:1180px}
.owf-scroll .emap-table td{vertical-align:top}
.owf-scroll .emap-table th{vertical-align:bottom}
.owf-row{display:flex;flex-wrap:wrap;gap:8px 28px}
.owf-row>*{flex:1 1 420px;min-width:0}
.owf-state{display:inline-block;min-width:64px;text-align:center;border-radius:10px;padding:1px 8px;font-size:12px;font-weight:600;white-space:nowrap}
.owf-pass{background:#e3f4e5;color:#14591c}
.owf-review{background:#fff1cf;color:#6b4700}
.owf-fail{background:#fde4e4;color:#8f1414}
.owf-banner{border-radius:6px;padding:9px 12px;max-width:1080px;margin-bottom:8px}
`;

const SIGN = { pass: '✓', review: '!', fail: '✕' };
const state = (status) => el('span', { class: `owf-state owf-${status}`, text: `${SIGN[status] || ''} ${STATUS[status] || status}` });

export function tableElement(tab, { status } = {}) {
    const cell = (v, d) => {
        if (typeof v !== 'number') return el('td', { text: v ?? '–' });
        return el('td', { class: 'emap-num', text: d === 'auto' ? fmt(v, Number.isInteger(v) ? 0 : 1) : fmt(v, d ?? 0) });
    };
    return el('div', { class: 'owf-scroll' }, [el('table', { class: 'emap-table' }, [
        el('thead', {}, [el('tr', {}, tab.head.map((h, i) => el('th', { text: h, class: tab.digits[i] === null || tab.digits[i] === undefined ? null : 'emap-num' })))]),
        el('tbody', {}, tab.rows.map((r, k) => el('tr', { class: String(r[0]).endsWith('(chosen)') || r[0] === 'Total' ? 'emap-chosen' : null },
            r.map((v, i) => (status && i === 1 ? el('td', {}, [state(status[k])]) : cell(v, tab.digits[i]))))))
    ])]);
}

const million = (v) => `${fmt(v / 1000, v >= 1e6 ? 0 : 1)} M€`;

export class ResultsPage {
    /** actions: { draw, excel, map } */
    constructor(host, actions) {
        this.host = host;
        this.actions = actions;
        this.tab = 'overview';
    }

    show(result, stale) {
        this.result = result;
        this.tables = resultTables(result);
        const { summary: s } = result;
        const list = (keys) => keys.map((k) => CHECK_NAMES[k] || k).join(', ');
        const banner = s.status === 'fail' ? `The design does not meet every requirement: ${list(s.failed)}. See the "Checks" tab.`
            : s.status === 'review' ? `Every calculated requirement is met. Points to look at: ${list(s.review)}.` : 'The design meets every requirement that was checked.';
        const tabs = [['overview', 'Overview', () => this._overview()], ['options', 'Options compared', () => this._options()], ['equipment', 'Equipment', () => this._equipment()],
            ['checks', 'Checks', () => this._checks()], ['studies', 'Studies', () => this._studies()], ['cost', 'Losses and cost', () => this._cost()],
            ['strings', 'Array cables', () => this._table('strings')]];
        this.host.textContent = '';
        const body = el('div');
        const buttons = tabs.map(([key, label, render]) => {
            const b = el('button', { type: 'button', role: 'tab', text: label, onclick: () => open(key) });
            b.dataset.key = key;
            b.render = render;
            return b;
        });
        const open = (key) => {
            this.tab = key;
            buttons.forEach((b) => b.setAttribute('aria-selected', String(b.dataset.key === key)));
            body.replaceChildren(...buttons.find((b) => b.dataset.key === key).render().filter(Boolean));
        };
        const button = (text, onclick, attrs = {}) => el('button', { type: 'button', text, onclick, ...attrs });
        this.host.append(el('h3', { text: `${fmt(s.installed_mw, 0)} MW offshore wind farm: proposed design` }),
            stale ? el('div', { class: 'emap-warning', style: 'max-width:1080px;margin-bottom:8px', text: 'The input data have changed since this design was calculated. Run the design again.' }) : '',
            el('div', { class: `owf-banner owf-${s.status}`, role: 'status', text: banner }),
            el('div', { class: 'owf-actions' }, [
                button('Draw the network diagram', this.actions.draw, { class: 'emap-primary', title: 'Draws the design as a single line diagram for every Electrisim study' }),
                button('Excel report', this.actions.excel), button('Show on the map', this.actions.map)]),
            el('div', { class: 'owf-subtabs', role: 'tablist' }, buttons), body);
        open(this.tab);
        this.host.scrollTop = 0;
    }

    _table(key, options) {
        const tab = this.tables[key];
        return tab ? [el('h4', { text: tab.title }), tableElement(tab, options)] : [];
    }

    _overview() {
        const { design: d, summary: s, energy: e, checks: c } = this.result;
        const tile = (label, value, sub) => el('div', { class: 'emap-tile' }, [el('span', { text: label }), el('b', { text: value }), sub ? el('small', { text: sub }) : null]);
        const n = d.n_circuits;
        const total = d.statcom_mvar * n;
        return [
            el('div', { class: 'emap-tiles' }, [
                tile('Array voltage', `${fmt(d.array_kv, 0)} kV`, `${this.result.layout.totals.strings} strings, ${fmt(this.result.layout.totals.length_km, 0)} km`),
                tile('Export', `${n} × ${fmt(d.export_kv, 0)} kV`, d.cables.sea.name),
                tile('Offshore substations', fmt(d.stations, 0), `${n * d.transformers_per_circuit} transformers of ${fmt(d.trafo_off.sn_mva, 0)} MVA`),
                d.trafo_on ? tile('Onshore transformers', `${n} × ${fmt(d.trafo_on.sn_mva, 0)} MVA`, `${fmt(d.trafo_on.vn_hv_kv, 0)}/${fmt(d.trafo_on.vn_lv_kv, 0)} kV`)
                    : tile('Onshore transformers', 'none', 'export at the grid voltage'),
                tile('Shunt reactors', `${fmt(n * (d.reactor_off_mvar + d.reactor_on_mvar), 0)} Mvar`, `per circuit ${fmt(d.reactor_off_mvar, 0)} offshore, ${fmt(d.reactor_on_mvar, 0)} onshore`),
                tile('STATCOM', total ? `${n} × ±${fmt(d.statcom_mvar, 0)} Mvar` : 'not needed', `turbines give up to ${fmt(d.q_share_pct, 0)} % of their Mvar`),
                tile('Harmonic filter', d.filter_mvar ? `${fmt(d.filter_mvar, 0)} Mvar` : 'none', c.harmonics ? null : 'not studied'),
                tile('Electrical losses', `${fmt(e.losses_pct, 2)} %`, `${fmt(e.losses_total_mwh / 1000, 0)} GWh per year`),
                tile('Energy to the grid', `${fmt(e.net_mwh / 1000, 0)} GWh/a`, `capacity factor ${fmt(100 * e.capacity_factor, 0)} %`),
                tile('Investment', million(s.capex_total), 'with your unit costs'),
                tile('Lifetime cost', million(s.lcc), `present value, ${fmt(this.result.economics.years, 0)} years`),
                tile('Electrical system', `${fmt(e.cost_eur_per_mwh, 1)} €/MWh`, 'lifetime cost per MWh')
            ]),
            ...this._table('checks', { status: Object.keys(CHECK_NAMES).filter((k) => c[k]).map((k) => c[k].status) }),
            ...this._notes()
        ];
    }

    _notes() {
        const list = (title, rows) => (rows?.length ? [el('h4', { text: title }), el('ul', { style: 'max-width:1000px;padding-left:20px;margin:0' }, rows.map((r) => el('li', { text: r })))] : []);
        return [...list('Notes', this.result.notes), ...list('Assumptions and limits', this.result.assumptions)];
    }

    _options() {
        const rows = this.result.alternatives.map((a) => ({ label: optionName(a), best: a.chosen, parts: LCC_PARTS.map(([k]) => a[k] / 1000) }));
        return [
            el('p', { class: 'emap-note', text: `${fmt(this.result.options_compared, 0)} combinations of voltage, circuits, transformers and cables were compared by lifetime cost. ` +
                'The best ones were sized with load flows for reactive power and are listed here. The harmonic filter is added after this comparison.' }),
            bars({ title: 'Lifetime cost of the options (M€, present value)', rows, names: LCC_PARTS.map((p) => p[1]), unit: 'M€', digits: 0 }),
            ...this._table('options'), ...this._table('rejected')
        ];
    }

    _equipment() {
        return [...this._table('equipment'), ...this._table('quantities')];
    }

    _checks() {
        const { pq, uq } = this.result.checks;
        const requirement = (r, x, k = 1) => r[x].map((v, i) => [v * k, r.q_min_mvar[i], r.q_max_mvar[i]]);
        const pair = (a, b, qa, qb) => a.map((v, i) => [v, qa[i], qb[Math.min(i, b.length - 1)]]);
        const charts = [];
        if (pq?.curve && pq.requirement) {
            charts.push(capabilityChart({ title: 'P-Q capability at nominal voltage', levelLabel: 'Active power (MW)', levelUnit: 'MW',
                curve: pair(pq.curve.p_max_mw, pq.curve.p_min_mw, pq.curve.q_min_mvar, pq.curve.q_max_mvar), requirement: requirement(pq.requirement, 'p_mw') }));
        }
        if (uq?.curve && uq.requirement) {
            charts.push(capabilityChart({ title: 'U-Q capability at full power', levelLabel: 'Voltage (pu)', levelUnit: 'pu', levelDigits: 3,
                curve: pair(uq.curve.u_pu, uq.curve.u_pu, uq.curve.q_min_mvar, uq.curve.q_max_mvar), requirement: requirement(uq.requirement, 'u_pu') }));
        }
        return [el('div', { class: 'owf-row' }, charts), ...this._table('pq'), ...this._table('uq'), ...this._table('ampacity'), ...this._table('short_circuit')];
    }

    _studies() {
        const { stability, harmonics } = this.result.checks;
        const charts = [];
        if (stability?.series?.length) {
            charts.push(timeChart({ title: `Voltage during a three-phase fault at the connection point, ${fmt(1000 * (stability.fault[1] - stability.fault[0]), 0)} ms`,
                time: stability.time, series: stability.series, xLabel: 'Time (s)', yLabel: 'Voltage (pu)' }));
        }
        if (harmonics?.orders?.length) {
            const filter = !!harmonics.filter;
            charts.push(harmonicChart({ title: `Harmonic voltages caused by the wind farm${filter ? ', with the proposed filter' : ''}`, yLabel: 'Voltage (% of nominal)',
                valueName: filter ? 'Farm with filter' : 'Farm', limitName: 'Limit for the farm',
                rows: harmonics.orders.map((r) => ({ order: r.order, value: filter ? r.filter_owf_pct : r.owf_pct, limit: r.limit_pct })) }));
        }
        const text = ['stability', 'harmonics', 'energisation', 'grid_strength'].filter((k) => this.result.checks[k]).map((k) =>
            el('p', { style: 'max-width:1000px' }, [state(this.result.checks[k].status), el('b', { text: ` ${CHECK_NAMES[k]}: ` }), this.result.checks[k].text]));
        return [el('div', { class: 'owf-row' }, charts), ...text, ...this._table('harmonics')];
    }

    _cost() {
        const single = (source, names, factor) => Object.entries(source).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ label: names[k] || k, parts: [v * factor] }));
        return [
            bars({ title: 'Energy losses per year (GWh)', rows: single(this.result.energy.losses_mwh, LOSS_NAMES, 0.001), unit: 'GWh', digits: 1 }),
            bars({ title: 'Investment (M€)', rows: single(this.result.capex, COST_NAMES, 0.001), unit: 'M€', digits: 1 }),
            ...this._table('economics'), ...this._table('losses'), ...this._table('capex')
        ];
    }
}
