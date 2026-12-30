/**
 * Results tab "Further analyses": P-Q and U-Q studies the user sets up on the finished design in the windows of the grid code studies.
 * What they find is kept with the design and goes into its reports.
 */
import { el, checkField, selectField } from '../map/mapDom.js?v=f81fa3089c';
import { capabilityChart, fmt } from './designCharts.js?v=1334011d20';
import { levelTable, pointTable, stillValid } from './furtherStudies.js?v=e587824ca9';

export const FURTHER_CSS = `
.owf-entry{border:1px solid #dde3e8;border-radius:6px;padding:12px 14px;margin:0 0 14px;max-width:1080px}
.owf-page .owf-entry h4{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:0 0 6px}
.owf-entry h4 input{font:inherit;font-weight:600;border:1px solid transparent;border-radius:4px;padding:3px 6px;margin-left:-6px;flex:1 1 260px;background:none}
.owf-entry h4 input:hover,.owf-entry h4 input:focus{border-color:#c5ced6;background:#fff}
.owf-entry dl{display:grid;grid-template-columns:auto 1fr;gap:3px 14px;margin:8px 0;font-size:13px}
.owf-entry dt{color:#52606d}
.owf-entry dd{margin:0}
`;

/** Chart of one voltage (P-Q) or of the whole study (U-Q). level: entry of summary.levels */
export function furtherChart(entry, level, title = null) {
    const rows = level?.rows.filter((r) => Number.isFinite(r[1]) && Number.isFinite(r[2])) || [];
    if (rows.length < 2) return null;
    const pq = entry.kind === 'pq';
    return capabilityChart({ title: title ?? (pq ? `P-Q capability at ${level.name}` : `U-Q capability at ${level.name}`), levelLabel: pq ? 'Active power (MW)' : 'Voltage (pu)', levelUnit: pq ? 'MW' : 'pu', ...(pq ? {} : { levelDigits: 3 }),
        curve: rows.map((r) => r.slice(0, 3)), requirement: level.need || [] });
}

/** The voltage with the smallest reserve, for the report. */
export const hardestLevel = (entry) => entry.summary.levels.reduce((a, b) => {
    const least = (l) => Math.min(...[l.reserve_max, l.reserve_min].filter(Number.isFinite), Infinity);
    return !a || least(b) < least(a) ? b : a;
}, null);

export class FurtherPanel {
    /** actions: { study(kind, share, entry), compliance(kind, report), keep() }; state: what is kept while the results are open */
    constructor(result, actions, tableElement, state) {
        Object.assign(this, { result, actions, tableElement, state });
    }

    render() {
        const entries = this.result.further || [];
        const button = (text, onclick, attrs = {}) => el('button', { type: 'button', text, onclick, ...attrs });
        this.list = el('div');
        this._draw();
        const { design: d } = this.result;
        if (d.hvdc) return [el('p', { style: 'max-width:1000px;margin-top:0', text: 'Further P-Q and U-Q analyses are made for AC designs. Here the converter on land gives the reactive power; its capability is in the part "P-Q and U-Q".' })];
        const own = selectField('Reactive capability of the turbines in a new analysis', [['design', d.q_share_pct >= 0.5 ? `As in the design: up to ${fmt(d.q_share_pct, 0)} % of it` : 'As in the design: not used'], ['whole', 'The whole of it']], this.state.share || 'design', (v) => { this.state.share = v; });
        Object.assign(own.style, { maxWidth: '460px', margin: '10px 0 0' });
        const start = (kind) => this.actions.study(kind, this.state.share === 'whole' ? null : d.q_share_pct);
        return [
            el('p', { style: 'max-width:1000px;margin-top:0', text: 'Study the finished design further in the windows of the P-Q and U-Q grid code studies, with all of their settings: other voltages and steps, the Park Controller, a limit for overloads. The studies run on the full network of the design.' }), own,
            el('div', { class: 'owf-actions' }, [button('New P-Q analysis…', () => start('pq'), { class: 'emap-primary' }), button('New U-Q analysis…', () => start('uq'), { class: 'emap-primary' })]),
            entries.length ? null : el('p', { class: 'emap-note', text: 'The results are listed here and go into the Word and Excel report.' }), this.list
        ];
    }

    _draw() {
        const entries = this.result.further || [];
        this.list.replaceChildren(...[...entries].reverse().map((x) => this._entry(x)));
    }

    _entry(x) {
        const valid = stillValid(x, this.result);
        const s = x.summary;
        const verdict = s.met === null ? null : el('span', { class: `owf-state owf-${s.met ? 'pass' : 'fail'}`, text: s.met ? '✓ Met' : '✕ Not met' });
        const button = (text, onclick, attrs = {}) => el('button', { type: 'button', text, onclick, ...attrs });
        const chart = el('div');
        const show = (name) => { this.state[x.id] = name; chart.replaceChildren(...[furtherChart(x, s.levels.find((l) => l.name === name) || s.levels[0])].filter(Boolean)); };
        const first = s.levels.find((l) => l.name === this.state[x.id]) || hardestLevel(x);
        const pick = s.levels.length > 1 ? selectField('Voltage at the connection point', s.levels.map((l) => [l.name, l.name]), first?.name, show) : null;
        if (pick) pick.style.maxWidth = '300px';
        show(first?.name);
        return el('section', { class: 'owf-entry', 'aria-label': x.name }, [
            el('h4', {}, [el('input', { value: x.name, 'aria-label': 'Name of the analysis', onchange: (e) => { x.name = e.target.value.trim() || x.name; this.actions.keep(); this._draw(); } }), verdict]),
            valid ? null : el('div', { class: 'emap-warning', text: 'The design has changed since this analysis. It is not in the report. Run it again for the present design.' }),
            el('p', { style: 'margin:0', text: s.text }),
            el('dl', {}, x.settings.flatMap(([a, b]) => [el('dt', { text: a }), el('dd', { text: b })])),
            pick, chart, s.levels.length > 1 ? this.tableElement(levelTable(x)) : null,
            el('details', { class: 'emap-note' }, [el('summary', { text: 'Table of all points' }), this.tableElement(pointTable(x))]),
            s.warnings.length ? el('details', { class: 'emap-note' }, [el('summary', { text: `Remarks of the study (${s.warnings.length})` }), el('ul', {}, s.warnings.map((t) => el('li', { text: String(t) })))]) : null,
            valid ? checkField('In the Word and Excel report', x.inReport, (v) => { x.inReport = v; this.actions.keep(); }) : null,
            el('div', { class: 'owf-actions', style: 'margin-bottom:0' }, [
                x.report ? button('Open the whole result', () => this.actions.compliance(x.kind, x.report), { title: `All charts, tables and exports, ${fmt(JSON.stringify(x.report).length / 1000, 0)} kB` })
                    : el('span', { class: 'emap-note', style: 'align-self:center', text: 'The whole result was not kept when the window was closed. Save the design as a file to keep it.' }),
                button(valid ? 'Set up again…' : 'Run it again…', () => this.actions.study(x.kind, x.share ?? null, x)), button('Remove', () => { this.result.further = this.result.further.filter((y) => y !== x); this.actions.keep(); this._draw(); })])
        ]);
    }
}
