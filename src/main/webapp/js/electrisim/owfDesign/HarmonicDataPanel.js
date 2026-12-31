/**
 * Harmonic data of the Offshore Wind Farm Design: background distortion and limits of the TSO, emission and converter models of
 * the turbines and STATCOMs. The same data and charts as in the Harmonic Assessment study.
 */
import { el, numberField, selectField } from '../map/mapDom.js?v=f81fa3089c';
import { parseAdmittanceTable, parseLoci, parseOrderValues, requirementChartSvg, requirementCurves, sourceSpectrum, spectrumChartSvg } from '../utils/harmonicAssessmentCharts.js?v=19cebd127f';
import { STEPS } from './designModel.js?v=eefacab19e';

export const HARMONIC_CSS = `
.emap .owf-text textarea{width:100%;min-height:92px;font:12px/1.5 Consolas,monospace;border:1px solid #c5ced6;border-radius:4px;padding:6px 8px;resize:vertical}
.emap .owf-text .emap-row{margin-top:4px}
.emap .owf-text .emap-row button{flex:none;padding:3px 9px;font-size:12px}
.owf-text small{align-self:center;color:#52606d}
.owf-text small.bad{color:#8f1414}
.owf-svg svg{display:block;width:100%;max-width:560px;height:auto;margin-top:8px}
.emap .owf-text textarea.owf-low{min-height:52px}
`;

const EXAMPLES = {
    background_values: '2 0.10\n3 0.35\n5 0.90\n7 0.55\n11 0.30\n13 0.25\n17 0.12\n19 0.10\n23 0.08\n25 0.07',
    emission_limits: '2 0.20\n3 0.30\n5 0.50\n7 0.50\n11 0.60\n13 0.60\n17 0.50\n19 0.45\n23 0.35\n25 0.35',
    wtg_spectrum: '2 0.20\n3 0.20\n4 0.10\n5 0.90\n7 0.70\n11 0.40\n13 0.30\n17 0.20\n19 0.18\n23 0.12\n25 0.12',
    statcom_spectrum: '5 0.10\n7 0.08\n11 0.05\n13 0.05',
    tso_loci_text: '2-7: sector -85, 85\n8-19: sector -80, 80\n20-50: sector -75, 75',
    table: '50 0.35 85\n250 0.60 70\n500 0.45 -40\n1000 0.20 60\n2500 0.55 85'
};
const FORMS = [['z_polar', '|Z| and angle in degrees'], ['z_rect', 'R and X'], ['y_rect', 'G and B']];
const UNITS = [['pu', 'per unit of the converter'], ['si', 'ohm or siemens at the terminals']];

export class HarmonicDataPanel {
    /** settings: () => all settings; set(key, value): one value of the harmonic data; grid: () => { kv, mw } */
    constructor({ settings, set, grid }) {
        Object.assign(this, { settings, set, grid });
    }

    get values() { return this.settings().harmonics; }

    _pick(key, onChange) {
        const f = STEPS.find((s) => s.id === 'harmonics').fields.find((x) => x.key === key);
        return selectField(f.label, f.options, this.values[key], (v) => { this.set(key, v); (onChange || (() => this.draw()))(); });
    }

    _number(key) {
        const f = STEPS.find((s) => s.id === 'harmonics').fields.find((x) => x.key === key);
        return numberField(f.label, this.values[key], f.unit, f.attrs, (v) => { this.set(key, v); this._charts(); });
    }

    /** A text to paste or load from a file. count(text) says what was understood. */
    _text(key, label, hint, count, example = EXAMPLES[key]) {
        const note = el('small');
        const check = () => {
            const [text, good] = area.value.trim() ? count(area.value) : ['', true];
            note.textContent = text;
            note.className = good ? '' : 'bad';
        };
        const take = (text) => { area.value = text; this.set(key, text.trim()); check(); this._charts(); };
        const area = el('textarea', { class: key === 'emission_limits' ? 'owf-low' : null, 'aria-label': label, placeholder: hint, spellcheck: 'false', onchange: () => take(area.value), oninput: check });
        area.value = this.values[key] ?? '';
        const file = el('input', { type: 'file', accept: '.csv,.txt,.tsv,.dat', style: 'display:none', onchange: async () => { const f = file.files?.[0]; file.value = ''; if (f && f.size < 2e6) take(await f.text()); } });
        check();
        return el('div', { class: 'emap-field owf-text owf-wide' }, [el('span', { text: label }), area,
            el('div', { class: 'emap-row' }, [el('button', { type: 'button', text: 'From a file…', onclick: () => file.click() }), file, el('button', { type: 'button', text: 'Insert an example', onclick: () => take(example) }),
                el('button', { type: 'button', text: 'Clear', onclick: () => take('') }), note])]);
    }

    _orders(key, label, hint) {
        return this._text(key, label, hint, (text) => {
            const n = Object.keys(parseOrderValues(text)).length;
            return n ? [`${n} order${n === 1 ? '' : 's'}`, true] : ['No values found: one order and its value per row', false];
        });
    }

    _model(kind, name) {
        const v = this.values;
        const parts = [this._pick(`${kind}_model`)];
        if (v[`${kind}_model`] === 'table') {
            parts.push(el('div', { class: 'owf-grid' }, [selectField('Columns after the frequency', FORMS, v[`${kind}_table_form`], (x) => { this.set(`${kind}_table_form`, x); this.draw(); }),
                selectField('Unit', UNITS, v[`${kind}_table_unit`], (x) => { this.set(`${kind}_table_unit`, x); this.draw(); })]),
            this._text(`${kind}_admittance_table`, `Admittance table of the ${name}`, 'One frequency per row: Hz and two values; two more for the negative sequence', (text) => {
                const r = parseAdmittanceTable(text, v[`${kind}_table_form`], v[`${kind}_table_unit`]);
                return r.table ? [`${Math.round(r.table.fMin)} to ${Math.round(r.table.fMax)} Hz`, true] : [r.errors[r.errors.length - 1] || 'at least two rows are needed', false];
            }, EXAMPLES.table));
        }
        parts.push(this._orders(`${kind}_spectrum`, `Harmonic currents of one ${name}, % of its rated current`, 'Order and value per row, e.g. 5 1.1. Empty: a generic spectrum'));
        return parts;
    }

    render() {
        this.root ||= el('div');
        this.draw();
        return this.root;
    }

    draw() {
        const v = this.values;
        const box = (...parts) => el('div', { class: 'owf-grid' }, parts);
        this.limits = el('div', { class: 'owf-svg' });
        this.sources = el('div', { class: 'owf-svg' });
        const loci = v.locus_type === 'tso' ? [this._text('tso_loci_text', 'Impedance loci of the TSO, ohm at the connection point', 'Order band: sector, circle or polygon, e.g. 2-7: polygon 0,10; 60,200; 150,0', (text) => {
            const r = parseLoci(text, Number(this.settings().grid.frequency));
            return r.shapes.length ? [`${r.shapes.length} shape${r.shapes.length === 1 ? '' : 's'}`, true] : [r.errors[0] || 'no shape found', false];
        })] : [];
        this.root.replaceChildren(
            el('p', { class: 'emap-note', text: 'The design uses these data for the harmonic study and sizes a filter with them. Without your own data it takes generic ones and says so in the result.' }),
            el('h4', { text: 'TSO: background distortion and limits' }), this._pick('harmonic_set'),
            box(this._pick('background_type'), v.background_type === 'fraction' ? this._number('background_percent_of_planning') : null),
            ...(v.background_type === 'values' ? [this._orders('background_values', 'Background at the connection point, % of the nominal voltage', 'Order and value per row, as measured by the TSO, e.g. 5 0.9')] : []),
            this._orders('emission_limits', 'Limits of the TSO for the wind farm, % (optional)', 'Order and limit per row. Empty: from the limits chosen above'),
            box(this._number('emission_thd_pct'), this._number('planning_thd_pct')), this._pick('locus_type'), ...loci, this.limits,
            el('h4', { text: 'Wind turbines' }), ...this._model('wtg', 'turbine'), this._pick('aggregation'),
            el('h4', { text: 'STATCOMs' }), ...this._model('statcom', 'STATCOM'), this.sources
        );
        this._charts();
    }

    _charts() {
        const v = this.values;
        const { kv, mw } = this.grid();
        const r = requirementCurves({ ...v, requirement_set: v.harmonic_set, max_order: 50 }, { vnKv: kv, pRated: mw });
        const cut = r.orders.findIndex((h) => h > 31);
        const short = (list) => list.slice(0, cut < 0 ? undefined : cut);
        this.limits.innerHTML = requirementChartSvg({ orders: short(r.orders), planning: short(r.planning), background: short(r.background), limit: short(r.limit), thd: r.thd, width: 420, height: 250, title: 'Limits and background, % of the nominal voltage' });
        const orders = Array.from({ length: 24 }, (_, i) => i + 2);
        const unit = (kind, name, colour) => ({ name: `${name}: ${Object.keys(parseOrderValues(v[`${kind}_spectrum`])).length ? 'your data' : 'generic'}`, values: sourceSpectrum(kind, orders, parseOrderValues(v[`${kind}_spectrum`])), colour });
        this.sources.innerHTML = spectrumChartSvg({ orders, units: [unit('wtg', 'Turbine', '#1971c2'), unit('statcom', 'STATCOM', '#e8590c')], width: 420, height: 190, title: 'Harmonic currents, % of the rated current' });
    }
}
