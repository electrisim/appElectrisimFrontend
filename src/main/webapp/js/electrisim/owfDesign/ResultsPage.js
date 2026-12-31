/** Results of the Offshore Wind Farm Design: the steps "Results" and "Report" of its window, with their parts in a list at the side. */
import { el } from '../map/mapDom.js?v=f81fa3089c';
import { bars, fmt, harmonicChart, timeChart } from './designCharts.js?v=1334011d20';
import { CHECK_NAMES, COST_NAMES, COVERS, LCC_PARTS, LOSS_NAMES, STATUS, inrushChart, investment, optionName, resultTables, technologyChart } from './designReport.js?v=3514d63861';
import { loadChart } from './loadProfile.js?v=4101333f79';
import { RecalculatePanel } from './RecalculatePanel.js?v=8ba9c309a6';
import { CableLoadingPanel } from './CableLoadingPanel.js?v=6aa2d2fdae';
import { CompliancePanel } from './CompliancePanel.js?v=ecc19642a0';
import { countCards } from './ExportCableCount.js?v=e4b005343d';
import { FURTHER_CSS, FurtherPanel } from './FurtherPanel.js?v=23baf4528b';
import { stillValid } from './furtherStudies.js?v=e587824ca9';
import { ReportPanel } from './ReportPanel.js?v=f9379f6c8f';
import { STATION_DRAWING, readTitle } from './onshore/files.js?v=f35c04fbc0';
import { stationSheets } from './onshore/drawing.js?v=3ac97c088a';
import { buildStation } from './onshore/station.js?v=fbee40e647';
import { STATION_CSS, StationPanel } from './onshore/StationPanel.js?v=a309f3d231';
import { SINGLE_LINE_CSS, SingleLinePanel } from './SingleLinePanel.js?v=9c4e78be50';

export const RESULTS_CSS = `${SINGLE_LINE_CSS}${FURTHER_CSS}${STATION_CSS}
.owf-page{position:absolute;inset:0;background:#fff;overflow:auto;padding:14px 18px;z-index:1200}
.owf-page h3{font-size:16px;margin:0 0 6px}
.owf-page h4{font-size:14px;margin:18px 0 6px}
.owf-page .owf-actions{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0}
.owf-page .emap-tiles{grid-template-columns:repeat(auto-fill,minmax(170px,1fr));max-width:1080px}
.owf-parts{display:flex;gap:26px;align-items:flex-start;margin-top:14px}
.owf-parts>.owf-body{flex:1;min-width:0}
.owf-parts>.owf-body>:first-child{margin-top:0}
.owf-list{flex:0 0 212px;position:sticky;top:0;border-right:1px solid #dde3e8;padding-right:8px;max-height:calc(100vh - 172px);overflow-y:auto;overscroll-behavior:contain}
.owf-list b{display:block;font-size:12px;color:#52606d;margin:14px 0 4px 10px}
.owf-list b:first-child{margin-top:0}
.emap .owf-list button{display:flex;justify-content:space-between;gap:8px;width:100%;text-align:left;border:0;border-left:3px solid transparent;border-radius:0;background:none;padding:6px 8px 6px 9px}
.emap .owf-list button:hover{background:#f1f5f9}
.emap .owf-list button[aria-selected=true]{border-left-color:#1565c0;background:#eef5fc;font-weight:600}
.owf-list i{font:700 12px/18px sans-serif;width:18px;height:18px;border-radius:50%;text-align:center;flex:none}
.owf-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:12px;max-width:1080px}
.owf-cards section{border:1px solid #dde3e8;border-radius:6px;padding:12px 14px;display:flex;flex-direction:column;gap:8px;align-items:flex-start}
.owf-page .owf-cards h4{margin:0}
.owf-cards p{margin:0;flex:1;font-size:13px;color:#3e4c59}
.owf-engine{color:#52606d;font-size:13px;margin:-6px 0 12px}
@media (max-width:900px){.owf-parts{flex-direction:column;align-items:stretch}.owf-list{position:static;max-height:none;width:100%;border-right:0;border-bottom:1px solid #dde3e8;padding:0 0 8px}}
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
    /** actions: { draw, excel, powerfactory, report, request, recalculate, restore, affected, study, go } */
    constructor(host, actions) {
        this.host = host;
        this.actions = actions;
        this.tab = { results: 'overview', report: 'outputs' };         // the part on show of each step
        this.state = {};
    }

    /**
     * proposed: the design of the study, when `result` is a version of it the user changed. step: 'results' or 'report'
     */
    show(result, stale, proposed = null, tab = null, step = 'results') {
        if (tab) this.tab[step] = tab;
        this.leave();
        this.result = result;
        this.panel = new RecalculatePanel(result, proposed, this.actions);
        this.tables = resultTables(result);
        const { summary: s, checks: c } = result;
        const list = (keys) => keys.map((k) => CHECK_NAMES[k] || k).join(', ');
        const banner = s.status === 'fail' ? `The design does not meet every requirement: ${list(s.failed)}.`
            : s.status === 'review' ? `Every calculated requirement is met. Points to look at: ${list(s.review)}.` : 'The design meets every requirement that was checked.';
        const groups = step === 'report' ? this._reportParts() : this._resultParts();
        this.host.textContent = '';
        const body = el('div', { class: 'owf-body' });
        const buttons = [];
        const item = ([key, label, render, checks = []]) => {
            const found = checks.map((k) => c[k]?.status).filter(Boolean);
            const worst = ['fail', 'review', 'pass'].find((x) => found.includes(x));
            const b = el('button', { type: 'button', role: 'tab', onclick: () => open(key), title: worst ? `${label}: ${STATUS[worst]}` : null }, [label, worst ? el('i', { class: `owf-${worst}`, text: SIGN[worst], 'aria-label': STATUS[worst] }) : null]);
            b.dataset.key = key;
            b.render = render;
            buttons.push(b);
            return b;
        };
        const mark = (key) => {
            this.tab[step] = key;
            buttons.forEach((b) => b.setAttribute('aria-selected', String(b.dataset.key === key)));
        };
        this.mark = mark;
        const open = (key) => {
            this.leave();
            mark(key);
            const chosen = buttons.find((b) => b.dataset.key === key);
            body.replaceChildren(...chosen.render().filter(Boolean));
        };
        Object.assign(this, { open, step });
        const nav = el('div', { class: 'owf-list', role: 'tablist', 'aria-orientation': 'vertical', 'aria-label': step === 'report' ? 'Reports and drawings' : 'Results' },
            groups.flatMap(([title, parts]) => [title ? el('b', { text: title }) : null, ...parts.map(item)]).filter(Boolean));
        this.host.append(el('h3', { text: `${fmt(s.installed_mw, 0)} MW offshore wind farm: ${proposed ? 'your version of the design' : 'proposed design'}` }),
            stale ? el('div', { class: 'emap-warning', style: 'max-width:1080px;margin-bottom:8px' }, ['The input data have changed since this design was calculated. Recalculate it, or let the study look for a new design in the step "Studies". ',
                el('button', { type: 'button', text: 'Recalculate…', onclick: () => (step === 'report' ? this.actions.go('results', 'change') : open('change')) })]) : '',
            el('div', { class: `owf-banner owf-${s.status}`, role: 'status', text: banner }), el('div', { class: 'owf-parts' }, [nav, body]));
        open(buttons.some((b) => b.dataset.key === this.tab[step]) ? this.tab[step] : buttons[0].dataset.key);
        this.host.scrollTop = 0;
    }

    /** The surroundings of the onshore substation became known: its layout is made again. */
    placeChanged() {
        this.station?.placeChanged();
        if (this.step === 'report' && this.tab.report === 'substation') this.open('substation');
    }

    /** Frees the 3D view when another part is opened. */
    leave() {
        this.station?.end();
        this.station = null;
    }

    /** The onshore substation: 'plan' or 'solid' (3D). */
    _station(mode) {
        this.station = new StationPanel(this.result, this.actions, this.state.station ||= {}, tableElement, (now) => this.mark(now === 'solid' ? 'station3d' : 'station'));
        return this.station.render(mode);
    }

    /** The parts of the step "Results": the design, what the studies found, and what to do with it. */
    _resultParts() {
        const { result } = this;
        const c = result.checks;
        const has = (...keys) => keys.some((k) => c[k]);
        return [
            ['Design', [['overview', 'Overview', () => this._overview()], ['equipment', 'Equipment', () => this._equipment()], ['cables', 'Export cables', () => this._cables()], ['strings', 'Array cables', () => this._table('strings')],
                ...(result.interlink ? [['interlinks', 'Interlinks', () => this._interlinks()]] : []), ...(this._reactive().length ? [['reactive', 'Reactive power', () => this._reactive()]] : []),
                ['options', 'Options compared', () => this._options()], ['cost', 'Losses and cost', () => this._cost()]]],
            ['Onshore substation', [['station', 'Layout on the plot', () => this._station('plan')], ['station3d', '3D view', () => this._station('solid')]]],
            ['Studies', [...(result.cable_loading ? [['loading', 'Cable loading', () => [...this._found('load_flow'), ...new CableLoadingPanel(result).render(tableElement)], ['load_flow']]] : []),
                ['checks', 'Cable ratings', () => this._ratings(), ['ampacity']], ...(has('pq', 'uq') ? [['compliance', 'P-Q and U-Q', () => new CompliancePanel(result, this.actions).render((k) => this._table(k)), ['pq', 'uq']]] : []),
                ...(has('short_circuit') ? [['short_circuit', 'Short circuit', () => [...this._found('short_circuit'), ...this._table('short_circuit')], ['short_circuit']]] : []),
                ...(has('energisation', 'rvc') ? [['voltage', 'Energising and voltage change', () => this._voltage(), ['energisation', 'rvc']]] : []),
                ...(has('stability', 'grid_strength') ? [['fault', 'Fault ride-through', () => this._fault(), ['stability', 'grid_strength']]] : []),
                ...(has('harmonics') ? [['harmonics', 'Harmonics', () => this._harmonics(), ['harmonics']]] : []),
                ...(has('control') ? [['control', 'Plant control', () => [...this._found('control'), ...this._table('controllers'), ...this._table('control')], ['control']]] : []),
                ...(has('dc_link') ? [['dc_link', 'HVDC link', () => this._found('dc_link'), ['dc_link']]] : []),
                ...(has('availability') ? [['reliability', 'Reliability', () => this._reliability(), ['availability']]] : [])]],
            ['Continue', [['further', 'Further analyses', () => new FurtherPanel(result, this.actions, tableElement, this.state).render()], ['change', 'Change and recalculate', () => this.panel.render()]]]
        ];
    }

    /** The parts of the step "Report". */
    _reportParts() {
        const { result, actions } = this;
        const n = (result.further || []).filter((x) => x.inReport && stillValid(x, result)).length;
        const card = (title, text, label, onclick, attrs = {}) => el('section', {}, [el('h4', { text: title }), el('p', { text }), el('button', { type: 'button', text: label, onclick, ...attrs })]);
        const show = (key) => () => actions.go('report', key);
        return [['', [['outputs', 'All outputs', () => [el('div', { class: 'owf-cards' }, [
            card('Network diagram', 'Draws the design into the Electrisim diagram, with every turbine, cable and controller, ready for every study there.', 'Draw the network diagram', actions.draw, { class: 'emap-primary' }),
            card('Word report', `Basis, design, options, results of every study${n ? `, ${n} further ${n === 1 ? 'analysis' : 'analyses'}` : ''}, comments and recommendations, with drawings and charts.`, 'Set up the Word report…', show('word')),
            card('Single line diagram', 'Drawing set with switchgear, equipment and ratings, as PDF, SVG or PNG.', 'Open the drawing set…', show('drawing')),
            card('Onshore substation drawings', 'General arrangement on the plot, sections and equipment with coordinates, to scale. The CAD file and the 3D model are under "Layout on the plot" in the results.', 'Open the substation drawings…', show('substation')),
            card('Excel report', 'Every table of the results and the input data, one sheet for each study.', 'Save the Excel report', actions.excel),
            card('PowerFactory model', 'The electrical model as a DGS file for PowerFactory.', 'Export the model…', actions.powerfactory)])]],
        ['word', 'Word report', () => new ReportPanel(result, actions).render()], ['drawing', 'Single line diagram', () => new SingleLinePanel(result, actions.request()).render()], ['substation', 'Onshore substation', () => this._substationDrawings()]]]];
    }

    /** Drawing set of the onshore substation with its title block. */
    _substationDrawings() {
        const { result, actions } = this;
        const place = actions.stationPlace();
        if (!place) return [el('p', { class: 'emap-warning', style: 'max-width:900px', text: 'The onshore substation is not on the map. Place it in the step "Site".' })];
        const station = buildStation(result, actions.request(), place, actions.station());
        return new SingleLinePanel(result, actions.request(), {
            store: STATION_DRAWING, first: readTitle(), title: 'Offshore wind farm', subject: 'onshore substation', file: 'onshore-substation', plain: true, warning: station.checks.some((c) => c.status === 'fail') ? `Look at the layout first: ${station.checks.filter((c) => c.status === 'fail').map((c) => c.text).join(' ')}` : null,
            note: 'Drawing set of the onshore substation: general arrangement on the plot with dimensions and coordinates, sections through the bays, and the equipment. Change the layout under "Layout on the plot" in the step "Results".',
            sheets: (o) => stationSheets(station, { ...o, poland: actions.poland() })
        }).render();
    }

    /** The finding of a study, and what calculated it. */
    _found(...keys) {
        return keys.filter((k) => this.result.checks[k]).flatMap((k) => {
            const c = this.result.checks[k];
            return [el('p', { style: 'max-width:1000px' }, [state(c.status), el('b', { text: ` ${CHECK_NAMES[k]}: ` }), c.text]), c.engine ? el('p', { class: 'owf-engine', text: `Calculated with ${c.engine}.` }) : null];
        });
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
        const cost = investment(this.result);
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
                tile('Investment', million(cost.system), `electrical system; offshore platforms ${million(cost.platforms)} extra`),
                tile('Lifetime cost', million(s.lcc), `present value, ${fmt(this.result.economics.years, 0)} years`),
                tile('Electrical system', `${fmt(e.cost_eur_per_mwh, 1)} €/MWh`, 'lifetime cost per MWh')
            ]),
            el('div', { class: 'owf-actions' }, [['station', 'Onshore substation: layout on the plot'], ['station3d', 'Onshore substation in 3D']].map(([tab, text]) => el('button', { type: 'button', text, onclick: () => this.actions.go('results', tab) }))),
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
                'At the export voltage it bridges a failed export circuit only. The choice is under "Interlinks between offshore substations" in the step "Electrical system".' }),
            possible.length ? bars({ title: 'Interlinks: energy saved against cost (M€, present value)', unit: 'M€', digits: 1,
                rows: possible.flatMap((x) => [{ label: `${fmt(x.kv, 0)} kV: value of the energy saved`, parts: [x.pv_saved / 1000], best: x.kind === r.better }, { label: `${fmt(x.kv, 0)} kV: cost with operation`, parts: [0, x.pv_cost / 1000] }]) }) : null,
            ...this._table('interlinks')
        ];
    }

    /** Number and conductor of the export cables: how they were found, and what the design has. */
    _cables() {
        const { design: d, circuits = [], conductors = [] } = this.result;
        const names = { sea: 'at sea', landfall: 'at the landfall', land: 'on land', grid: 'from the onshore substation to the grid' };
        const metal = { copper: 'copper', aluminium: 'aluminium', overhead: 'overhead line' };
        const rows = circuits.filter((r) => r.tries);
        const now = circuits.find((r) => r.kv === d.export_kv && r.stations === d.stations);
        const why = !now?.needed ? '' : d.n_circuits === now.needed ? ' It is the smallest number that carries the power with the reactive power of the grid code.' : d.n_circuits > now.needed ? ` ${now.needed} would carry the power.` : '';
        const array = [...new Set((d.array_cables || []).map((c) => c.material))].map((m) => metal[m]).join(' and ');
        const h = d.hvdc;
        return [
            el('p', { style: 'max-width:1000px;font-size:14px' }, h ? [el('b', { text: `The design has ${fmt(h.links, 0)} HVDC link${h.links === 1 ? '' : 's'}, ${h.link}, with ${h.cables} cables${h.returns ? ' and a metallic return' : ''} each.` }), ` ${fmt(1000 * h.current_ka, 0)} A at full power.`] : [el('b', { text: `The design has ${fmt(d.n_circuits, 0)} export cable${d.n_circuits === 1 ? '' : 's'} at ${fmt(d.export_kv, 0)} kV, ${fmt(d.circuits_per_station, 0)} from each offshore substation.` }), why]),
            el('ul', { style: 'max-width:1000px;padding-left:20px;margin:0' }, [...Object.entries(names).filter(([k]) => d.cables[k] && (k !== 'grid' || d.grid_km)).map(([k, where]) =>
                el('li', { text: `${metal[d.cables[k].material].replace(/^./, (x) => x.toUpperCase())} ${where}: ${k === 'grid' ? `${fmt(d.n_grid, 0)} × ` : ''}${d.cables[k].name.replace('overhead line ', '')}` })), array ? el('li', { text: `${array.replace(/^./, (x) => x.toUpperCase())} between the turbines: ${d.array_cables.map((c) => c.name).join(', ')}` }) : null].filter(Boolean)),
            rows.length ? el('h4', { text: 'How the number was found' }) : null,
            el('div', { class: 'owf-row' }, countCards(rows)),
            ...(conductors.length ? [...this._table('conductors'), el('p', { class: 'emap-note', text: 'For every cable the smallest section of each metal that carries the current was compared by investment and losses over the lifetime. The load flows at the corners of the reactive power requirement can ask for a larger section afterwards.' })] : []),
            ...this._table('circuits')
        ];
    }

    _equipment() {
        return [...this._table('equipment'), ...this._table('quantities')];
    }

    /** What gives and takes the reactive power: the choice for the turbines, and the normal operation over the output. */
    _reactive() {
        const { design: d, energy } = this.result;
        if (d.hvdc || !this.tables.reactive_levels) return [];
        const flows = energy.levels;
        const n = d.n_circuits;
        const words = { compensate: `The turbines compensate the export cables with up to ${fmt(d.q_share_pct, 0)} % of their reactive capability, as you chose. In normal operation they take up as much of the cable charging as they can, and the STATCOMs keep their range for changes.`,
            none: 'The turbines run at power factor 1, as you chose. Shunt reactors and STATCOMs do the whole work.',
            cost: d.q_share_pct >= 0.5 ? `At the corners of the grid code requirement the turbines give up to ${fmt(d.q_share_pct, 0)} % of their reactive capability, because this costs least over the lifetime. In normal operation they run at power factor 1 as long as the STATCOMs have enough.`
                : 'It costs least over the lifetime when the turbines run at power factor 1.' };
        return [
            el('p', { style: 'max-width:1000px', text: words[d.turbine_q || 'cost'] }),
            el('p', { style: 'max-width:1000px', text: `The export cables supply ${fmt(d.charging_mvar, 0)} Mvar of charging with the array cables. The design has ${fmt(n * d.reactor_off_mvar, 0)} Mvar of shunt reactors offshore, ${fmt(n * d.reactor_on_mvar, 0)} Mvar onshore and ${d.statcom_mvar ? `${n} STATCOM${n > 1 ? 's' : ''} of ±${fmt(d.statcom_mvar, 0)} Mvar` : 'no STATCOM'}. The choice for the turbines is in the step "Electrical system".` }),
            ...this._table('turbine_q'), this.tables.turbine_q ? el('p', { class: 'emap-note', style: 'max-width:1000px', text: 'Each share was sized with the first choice of cables, before the harmonic filter. More reactive power from the turbines saves reactors and STATCOMs but loads the export cables.' }) : null,
            timeChart({ title: 'Reactive power in normal operation, with none at the connection point', time: flows.map((r) => 100 * r.output), xLabel: 'Output of the wind farm (%)', yLabel: 'Supplied (+) or absorbed (-), Mvar', digits: 0,
                series: [{ name: 'Wind turbines', values: flows.map((r) => r.q_turbines_mvar) }, { name: 'STATCOMs', values: flows.map((r) => r.q_statcoms_mvar) }] }),
            ...this._table('reactive_levels')
        ];
    }

    _ratings() {
        const curves = this.result.checks.ampacity?.curves || [];
        const cables = curves.map((c) => timeChart({ title: `${c.where}: conductor temperature`, time: c.hours, xLabel: 'Time (h)', yLabel: 'Conductor (°C)', digits: 0,
            series: [{ name: 'Conductor', values: c.conductor_c }], limits: [[90, 'Limit in °C:']] }));
        const load = this._load();
        if (load) cables.unshift(load);
        else if (curves.length) {
            const [c] = curves;
            cables.unshift(timeChart({ title: 'Load of the cables over time', time: c.hours, xLabel: 'Time (h)', yLabel: 'Load (pu of full wind power)', digits: 2, series: [{ name: 'Load', values: c.load_pu }] }));
        }
        return [
            ...this._found('ampacity'), ...this._table('cable_load'), ...this._table('ampacity'), cables.length ? el('p', { class: 'emap-note', text: `Load: ${this.result.cable_load}. The curves are for the highest current at a corner of the reactive power requirement.` }) : null,
            el('div', { class: 'owf-row' }, cables)
        ];
    }

    /** The load over time the cables are rated for. */
    _load() {
        const p = this.result.cable_load_profile;
        return p ? loadChart(p.events, p.series_hours ? this.actions.request()?.cable_load?.series || [] : []) : null;
    }

    _reliability() {
        const { availability: a } = this.result.checks;
        return [
            ...this._found('availability'),
            a.report ? el('div', { class: 'owf-actions' }, [el('button', { type: 'button', text: 'Open the full reliability study', onclick: () => this.actions.report(a.report) })]) : null,
            ...this._table('availability'), ...this._table('availability_devices')
        ];
    }

    _voltage() {
        const { rvc } = this.result.checks;
        const inrush = inrushChart(rvc);
        const assumed = rvc?.assumptions ? [el('details', { class: 'emap-note', style: 'max-width:1000px' }, [el('summary', { text: 'How the rapid voltage changes are calculated' }), el('ul', {}, rvc.assumptions.map((t) => el('li', { text: t })))])] : [];
        return [...this._found('energisation', 'rvc'), ...this._table('rvc'), inrush ? timeChart(inrush) : null, ...assumed];
    }

    _fault() {
        const { stability } = this.result.checks;
        return [...this._found('stability', 'grid_strength'), stability?.series?.length ? timeChart({ title: `Voltage during a three-phase fault at the connection point, ${fmt(1000 * (stability.fault[1] - stability.fault[0]), 0)} ms`,
            time: stability.time, series: stability.series, xLabel: 'Time (s)', yLabel: 'Voltage (pu)' }) : null];
    }

    _harmonics() {
        const { harmonics } = this.result.checks;
        if (!harmonics.orders?.length) return this._found('harmonics');
        const filter = !!harmonics.filter;
        const chart = (o) => harmonicChart({ yLabel: 'Voltage (% of nominal)', ...o });
        return [...this._found('harmonics'), el('div', { class: 'owf-row' }, [
            chart({ title: 'Background of the grid, alone and with the wind farm connected', valueName: 'With the wind farm, without a filter', beforeName: 'Background alone', limitName: 'Planning level',
                rows: harmonics.orders.map((r) => ({ order: r.order, value: r.combined_pct, before: r.background_pct, limit: r.planning_pct })) }),
            filter ? chart({ title: 'The same with the filter', valueName: 'With the wind farm and the filter', beforeName: 'Background alone', limitName: 'Planning level',
                rows: harmonics.orders.map((r) => ({ order: r.order, value: r.filter_combined_pct, before: r.background_pct, limit: r.planning_pct })) }) : null,
            chart({ title: `Harmonic voltages caused by the wind farm itself${filter ? ', with the filter' : ''}`, valueName: filter ? 'Farm with filter' : 'Farm', limitName: 'Limit for the farm',
                rows: harmonics.orders.map((r) => ({ order: r.order, value: filter ? r.filter_owf_pct : r.owf_pct, limit: r.limit_pct })) })].filter(Boolean)),
        ...this._table('harmonic_data'), ...this._table('harmonics')];
    }

    _cost() {
        const single = (source, names, factor) => Object.entries(source).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ label: names[k] || k, parts: [v * factor] }));
        return [
            bars({ title: 'Energy losses per year (GWh)', rows: single(this.result.energy.losses_mwh, LOSS_NAMES, 0.001), unit: 'GWh', digits: 1 }),
            el('p', { style: 'max-width:1000px', text: COVERS }),
            bars({ title: 'Investment in the electrical system (M€)', rows: single({ ...this.result.capex, offshore_platforms: 0 }, COST_NAMES, 0.001), unit: 'M€', digits: 1 }),
            ...this._table('economics'), ...this._table('losses'), ...this._table('capex')
        ];
    }
}
