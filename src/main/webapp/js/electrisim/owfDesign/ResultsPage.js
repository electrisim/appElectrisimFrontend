/** Results of the Offshore Wind Farm Design: one page with tabs, next to the map. */
import { el } from '../map/mapDom.js?v=f81fa3089c';
import { bars, capabilityChart, fmt, harmonicChart, timeChart } from './designCharts.js?v=0c9770cf65';
import { CHECK_NAMES, COST_NAMES, LCC_PARTS, LOSS_NAMES, STATUS, inrushChart, optionName, resultTables, technologyChart } from './designReport.js?v=6c926e27c4';
import { RecalculatePanel } from './RecalculatePanel.js?v=af5e61418d';
import { CableLoadingPanel } from './CableLoadingPanel.js?v=d798c9da44';
import { countCards } from './ExportCableCount.js?v=3d5c3d4312';
import { ReportPanel } from './ReportPanel.js?v=bceaeb9b5f';
import { SINGLE_LINE_CSS, SingleLinePanel } from './SingleLinePanel.js?v=3a6fc10261';

export const RESULTS_CSS = `${SINGLE_LINE_CSS}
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
.owf-scroll .emap-table th{vertical-align:bottom;white-space:normal}
.owf-scroll .emap-table td:not(.emap-num){min-width:92px}
.owf-row{display:flex;flex-wrap:wrap;gap:8px 28px}
.owf-row>*{flex:1 1 420px;min-width:0}
.owf-state{display:inline-block;min-width:64px;text-align:center;border-radius:10px;padding:1px 8px;font-size:12px;font-weight:600;white-space:nowrap}
.owf-pass{background:#e3f4e5;color:#14591c}
.owf-review{background:#fff1cf;color:#6b4700}
.owf-fail{background:#fde4e4;color:#8f1414}
.owf-edits{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:12px;max-width:1080px;align-items:start}
.owf-edit{border:1px solid #dde3e8;border-radius:6px;padding:4px 12px 12px;margin:0;min-width:0}
.owf-edit legend{font-weight:600;padding:0 4px}
.owf-ticks{display:flex;flex-wrap:wrap;gap:2px 20px;max-width:1080px;margin-bottom:8px}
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
    /** actions: { draw, excel, powerfactory, map, report, request, recalculate, restore, affected } */
    constructor(host, actions) {
        this.host = host;
        this.actions = actions;
        this.tab = 'overview';
    }

    /** proposed: the design of the study, when `result` is a version of it the user changed. */
    show(result, stale, proposed = null, tab = null) {
        if (tab) this.tab = tab;
        this.result = result;
        this.panel = new RecalculatePanel(result, proposed, this.actions);
        this.tables = resultTables(result);
        const { summary: s } = result;
        const list = (keys) => keys.map((k) => CHECK_NAMES[k] || k).join(', ');
        const banner = s.status === 'fail' ? `The design does not meet every requirement: ${list(s.failed)}. See the "Checks" tab.`
            : s.status === 'review' ? `Every calculated requirement is met. Points to look at: ${list(s.review)}.` : 'The design meets every requirement that was checked.';
        const tabs = [['overview', 'Overview', () => this._overview()], ['options', 'Options compared', () => this._options()], ['equipment', 'Equipment', () => this._equipment()],
            ['drawing', 'Single line diagram', () => new SingleLinePanel(result, this.actions.request()).render()],
            ['cables', 'Export cables', () => this._cables()],
            ...(result.cable_loading ? [['loading', 'Cable loading', () => new CableLoadingPanel(result).render(tableElement)]] : []),
            ...(result.interlink ? [['interlinks', 'Interlinks', () => this._interlinks()]] : []),
            ['change', 'Change and recalculate', () => this.panel.render()],
            ['checks', 'Checks', () => this._checks()], ['studies', 'Studies', () => this._studies()],
            ...(result.checks.availability ? [['reliability', 'Reliability', () => this._reliability()]] : []), ['cost', 'Losses and cost', () => this._cost()],
            ['strings', 'Array cables', () => this._table('strings')], ['word', 'Word report', () => new ReportPanel(result, this.actions).render()]];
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
        this.host.append(el('h3', { text: `${fmt(s.installed_mw, 0)} MW offshore wind farm: ${proposed ? 'your version of the design' : 'proposed design'}` }),
            stale ? el('div', { class: 'emap-warning', style: 'max-width:1080px;margin-bottom:8px', text: 'The input data have changed since this design was calculated. Recalculate it with "Change and recalculate", or let the study look for a new design with "Design again".' }) : '',
            el('div', { class: `owf-banner owf-${s.status}`, role: 'status', text: banner }),
            el('div', { class: 'owf-actions' }, [
                button('Draw the network diagram', this.actions.draw, { class: 'emap-primary', title: 'Draws the design as a single line diagram for every Electrisim study' }),
                button('Single line diagram for a report', () => open('drawing'), { title: 'Drawing set with switchgear, equipment and ratings, as PDF, SVG or PNG' }),
                button('Change and recalculate', () => open('change')), button('Word report', () => open('word'), { title: 'Report with assumptions, results, drawings, charts and comments (.docx)' }), button('Excel report', this.actions.excel), button('PowerFactory model', this.actions.powerfactory, { title: 'The electrical model of the design as a DGS file for DIgSILENT PowerFactory' }), button('Show on the map', this.actions.map)]),
            el('div', { class: 'owf-subtabs', role: 'tablist' }, buttons), body);
        open(tabs.some(([key]) => key === this.tab) ? this.tab : 'overview');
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
                ...(d.hvdc ? [
                    tile('Export', `${fmt(d.hvdc.links, 0)} × ±${fmt(d.hvdc.dc_kv, 0)} kV HVDC`, `${d.cables.sea.name}, ${d.hvdc.cables}${d.hvdc.returns ? ' + return' : ''} cables per link`),
                    tile('Converter platforms', fmt(d.stations, 0), `${n * d.transformers_per_circuit} transformers of ${fmt(d.trafo_off.sn_mva, 0)} MVA`),
                    tile('Converters on land', `${n} × ${fmt(d.hvdc.converter_mva, 0)} MVA`, 'they give the reactive power, no STATCOM'),
                    tile('One outage loses', `${fmt(d.hvdc.converter_mw, 0)} MW`, d.hvdc.poles > 1 ? 'one pole; the other goes on' : 'the whole link')
                ] : [tile('Export cables', `${n} × ${fmt(d.export_kv, 0)} kV`, `${d.cables.sea.name}, ${d.cables.sea.material}`),
                tile('Offshore substations', fmt(d.stations, 0), `${n * d.transformers_per_circuit} transformers of ${fmt(d.trafo_off.sn_mva, 0)} MVA`),
                d.trafo_on ? tile('Onshore transformers', `${n} × ${fmt(d.trafo_on.sn_mva, 0)} MVA`, `${fmt(d.trafo_on.vn_hv_kv, 0)}/${fmt(d.trafo_on.vn_lv_kv, 0)} kV`)
                    : tile('Onshore transformers', 'none', 'export at the grid voltage'),
                tile('Shunt reactors', `${fmt(n * (d.reactor_off_mvar + d.reactor_on_mvar) + (d.filter_reactor_mvar || 0), 0)} Mvar`, `per circuit ${fmt(d.reactor_off_mvar, 0)} offshore, ${fmt(d.reactor_on_mvar, 0)} onshore${d.filter_reactor_mvar ? `; ${fmt(d.filter_reactor_mvar, 0)} for the filter` : ''}`),
                tile('STATCOM', total ? `${n} × ±${fmt(d.statcom_mvar, 0)} Mvar` : 'not needed', d.q_share_pct >= 0.5 ? `turbines give up to ${fmt(d.q_share_pct, 0)} % of their Mvar` : 'no Mvar from the turbines')]),
                tile('Harmonic filter', d.filter_mvar ? `${fmt(d.filter_mvar, 0)} Mvar` : 'none', d.filter_reactor_mvar ? `with a shunt reactor of ${fmt(d.filter_reactor_mvar, 0)} Mvar` : c.harmonics ? null : 'not studied'),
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
        const t = this.result.technology;
        const chart = technologyChart(t);
        const rows = this.result.alternatives.map((a) => ({ label: optionName(a) + (a.own ? ' (yours)' : ''), best: a.chosen, parts: LCC_PARTS.map(([k]) => a[k] / 1000) }));
        return [
            ...(t ? [el('p', { style: 'max-width:1000px;font-size:14px', text: t.text }), chart ? timeChart(chart) : null, ...this._table('technology')] : []),
            el('p', { class: 'emap-note', text: `${fmt(this.result.options_compared, 0)} combinations of voltage, circuits, transformers and cables were compared by lifetime cost. ` +
                'The best ones were sized with load flows for reactive power and are listed here. The harmonic filter is added after this comparison.' }),
            bars({ title: 'Lifetime cost of the options (M€, present value)', rows, names: LCC_PARTS.map((p) => p[1]), unit: 'M€', digits: 0 }),
            ...this._table('options'), ...this._table('rejected')
        ];
    }

    _interlinks() {
        const { interlink: r, layout } = this.result;
        const possible = r.rows.filter((x) => !x.reason);
        const names = (p) => `${layout.stations[p.a]?.name || p.a + 1} to ${layout.stations[p.b]?.name || p.b + 1}: ${fmt(p.km, 1)} km`;
        return [
            el('p', { style: 'max-width:1000px', text: r.text }),
            el('p', { class: 'emap-note', text: `${r.links.map(names).join('; ')}. The interlink is open in normal operation. At the array voltage it bridges a failed export circuit or offshore transformer, through the transformers and export cables of the neighbour. ` +
                'At the export voltage it bridges a failed export circuit only. The choice is under "Options to compare" in the input data.' }),
            possible.length ? bars({ title: 'Interlinks: energy saved against cost (M€, present value)', unit: 'M€', digits: 1,
                rows: possible.flatMap((x) => [{ label: `${fmt(x.kv, 0)} kV: value of the energy saved`, parts: [x.pv_saved / 1000], best: x.kind === r.better }, { label: `${fmt(x.kv, 0)} kV: cost with operation`, parts: [0, x.pv_cost / 1000] }]) }) : null,
            ...this._table('interlinks')
        ];
    }

    /** Number and conductor of the export cables: how they were found, and what the design has. */
    _cables() {
        const { design: d, circuits = [], conductors = [] } = this.result;
        const names = { sea: 'at sea', landfall: 'at the landfall', land: 'on land', grid: 'from the onshore substation to the grid' };
        const metal = { copper: 'copper', aluminium: 'aluminium' };
        const rows = circuits.filter((r) => r.tries);
        const now = circuits.find((r) => r.kv === d.export_kv && r.stations === d.stations);
        const why = !now?.needed ? '' : d.n_circuits === now.needed ? ' It is the smallest number that carries the power.' : d.n_circuits > now.needed ? ` ${now.needed} would carry the power.` : '';
        const array = [...new Set((d.array_cables || []).map((c) => c.material))].map((m) => metal[m]).join(' and ');
        const h = d.hvdc;
        return [
            el('p', { style: 'max-width:1000px;font-size:14px' }, h ? [el('b', { text: `The design has ${fmt(h.links, 0)} HVDC link${h.links === 1 ? '' : 's'}, ${h.link}, with ${h.cables} cables${h.returns ? ' and a metallic return' : ''} each.` }), ` ${fmt(1000 * h.current_ka, 0)} A at full power.`] : [el('b', { text: `The design has ${fmt(d.n_circuits, 0)} export cable${d.n_circuits === 1 ? '' : 's'} at ${fmt(d.export_kv, 0)} kV, ${fmt(d.circuits_per_station, 0)} from each offshore substation.` }), why]),
            el('ul', { style: 'max-width:1000px;padding-left:20px;margin:0' }, [...Object.entries(names).filter(([k]) => d.cables[k] && (k !== 'grid' || d.grid_km)).map(([k, where]) =>
                el('li', { text: `${metal[d.cables[k].material].replace(/^./, (x) => x.toUpperCase())} ${where}: ${k === 'grid' ? `${fmt(d.n_grid, 0)} × ` : ''}${d.cables[k].name}` })), array ? el('li', { text: `${array.replace(/^./, (x) => x.toUpperCase())} between the turbines: ${d.array_cables.map((c) => c.name).join(', ')}` }) : null].filter(Boolean)),
            rows.length ? el('h4', { text: 'How the number was found' }) : null,
            el('div', { class: 'owf-row' }, countCards(rows)),
            ...(conductors.length ? [...this._table('conductors'), el('p', { class: 'emap-note', text: 'For every cable the smallest section of each metal that carries the current was compared by investment and losses over the lifetime. The load flows at the corners of the reactive power requirement can ask for a larger section afterwards.' })] : []),
            ...this._table('circuits')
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
        const curves = this.result.checks.ampacity?.curves || [];
        const cables = curves.map((c) => timeChart({ title: `${c.where}: conductor temperature`, time: c.hours, xLabel: 'Time (h)', yLabel: 'Conductor (°C)', digits: 0,
            series: [{ name: 'Conductor', values: c.conductor_c }], limits: [[90, 'Limit in °C:']] }));
        if (curves.length) {
            const [c] = curves;
            cables.unshift(timeChart({ title: 'Load of the cables over time', time: c.hours, xLabel: 'Time (h)', yLabel: 'Load (pu of full wind power)', digits: 2, series: [{ name: 'Load', values: c.load_pu }] }));
        }
        return [
            ...this._table('ampacity'), cables.length ? el('p', { class: 'emap-note', text: `Load: ${this.result.cable_load}. The curves are for the highest current at a corner of the reactive power requirement.` }) : null,
            el('div', { class: 'owf-row' }, cables),
            el('h4', { text: 'Reactive power' }), el('div', { class: 'owf-row' }, charts), ...this._table('pq'), ...this._table('uq'), ...this._table('short_circuit')
        ];
    }

    _reliability() {
        const { availability: a } = this.result.checks;
        return [
            el('p', { style: 'max-width:1000px' }, [state(a.status), ` ${a.text}`]),
            a.report ? el('div', { class: 'owf-actions' }, [el('button', { type: 'button', text: 'Open the full reliability study', onclick: () => this.actions.report(a.report) })]) : null,
            ...this._table('availability'), ...this._table('availability_devices')
        ];
    }

    _studies() {
        const { stability, harmonics, rvc } = this.result.checks;
        const charts = [];
        const inrush = inrushChart(rvc);
        if (inrush) charts.push(timeChart(inrush));
        if (stability?.series?.length) {
            charts.push(timeChart({ title: `Voltage during a three-phase fault at the connection point, ${fmt(1000 * (stability.fault[1] - stability.fault[0]), 0)} ms`,
                time: stability.time, series: stability.series, xLabel: 'Time (s)', yLabel: 'Voltage (pu)' }));
        }
        if (harmonics?.orders?.length) {
            const filter = !!harmonics.filter;
            charts.push(harmonicChart({ title: `Harmonic voltages caused by the wind farm${filter ? ', with the proposed filter' : ''}`, yLabel: 'Voltage (% of nominal)',
                valueName: filter ? 'Farm with filter' : 'Farm', limitName: 'Limit for the farm',
                rows: harmonics.orders.map((r) => ({ order: r.order, value: filter ? r.filter_owf_pct : r.owf_pct, limit: r.limit_pct })) }),
            harmonicChart({ title: `Total harmonic voltages with the background of the grid${filter ? ' and the filter' : ''}`, yLabel: 'Voltage (% of nominal)', valueName: 'Farm and background', limitName: 'Planning level',
                rows: harmonics.orders.map((r) => ({ order: r.order, value: filter ? r.filter_combined_pct : r.combined_pct, limit: r.planning_pct })) }));
        }
        const text = ['rvc', 'energisation', 'stability', 'harmonics', 'grid_strength'].filter((k) => this.result.checks[k]).map((k) =>
            el('p', { style: 'max-width:1000px' }, [state(this.result.checks[k].status), el('b', { text: ` ${CHECK_NAMES[k]}: ` }), this.result.checks[k].text]));
        const assumed = rvc?.assumptions ? [el('details', { class: 'emap-note', style: 'max-width:1000px' }, [el('summary', { text: 'How the rapid voltage changes are calculated' }), el('ul', {}, rvc.assumptions.map((t) => el('li', { text: t })))])] : [];
        return [el('div', { class: 'owf-row' }, charts), ...text, ...this._table('rvc'), ...assumed, ...this._table('harmonic_data'), ...this._table('harmonics')];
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
