/** Offshore Wind Farm Design: change the equipment of a calculated design and run the studies on it that this affects. */
import { checkField, el, numberField, selectField } from '../map/mapDom.js?v=f81fa3089c';
import { STUDIES, fixedOf } from './designModel.js?v=eefacab19e';
import { CHECK_NAMES } from './designReport.js?v=3514d63861';
import { fmt } from './designCharts.js?v=1334011d20';

const SECTIONS = {
    sea: { copper: [500, 630, 800, 1000, 1200, 1400, 1600, 1800, 2000], aluminium: [800, 1000, 1200, 1400, 1600, 1800, 2000, 2500] },
    landfall: { copper: [500, 630, 800, 1000, 1200, 1400, 1600, 1800, 2000, 2500], aluminium: [800, 1000, 1200, 1400, 1600, 1800, 2000, 2500] },
    land: { copper: [630, 800, 1000, 1200, 1400, 1600, 1800, 2000, 2500], aluminium: [800, 1000, 1200, 1400, 1600, 1800, 2000, 2500] }
};
SECTIONS.grid = SECTIONS.land;
const DC_SECTIONS = { copper: [800, 1000, 1200, 1400, 1600, 1800, 2000, 2500, 3000], aluminium: [1000, 1200, 1400, 1600, 1800, 2000, 2500, 3000] };
/** Overhead lines by voltage: [aluminium of a phase in mm², conductors], as in owf_library.py. */
const LINES = [[180, [[490, '1x490-AL1/64'], [486, '2x243-AL1/39'], [610, '2x305-AL1/39'], [679, '1x679-AL1/86'], [980, '2x490-AL1/64']]], [300, [[490, '1x490-AL1/64'], [610, '2x305-AL1/39'], [729, '3x243-AL1/39'], [915, '3x305-AL1/39'], [980, '2x490-AL1/64'], [1358, '2x679-AL1/86'],
    [1470, '3x490-AL1/64'], [2037, '3x679-AL1/86']]], [999, [[915, '3x305-AL1/39'], [972, '4x243-AL1/39'], [980, '2x490-AL1/64'], [1220, '4x305-AL1/39'], [1358, '2x679-AL1/86'], [1470, '3x490-AL1/64'], [1960, '4x490-AL1/64'], [2037, '3x679-AL1/86'], [2716, '4x679-AL1/86']]]];
const lineOptions = (kv) => LINES.find(([top]) => kv < top)[1].map(([a, name]) => [`overhead ${a}`, `Overhead line ${name}-ST1A`]);
const cableOptions = (kind) => ['copper', 'aluminium'].flatMap((m) => SECTIONS[kind][m].map((a) => [`${m} ${a}`, `${a} mm² ${m}`]));
const copy = (v) => JSON.parse(JSON.stringify(v));

export class RecalculatePanel {
    /**
     * actions: { recalculate(fixed, studies, sizeAgain), restore(), affected(fixed) -> { possible, studies: Set, inputs: boolean } }
     * result: the design on show; proposed: the one the study proposed, when they differ
     */
    constructor(result, proposed, actions) {
        this.result = result;
        this.proposed = proposed;
        this.actions = actions;
        this.fixed = fixedOf(result.design);
        this.start = copy(this.fixed);
        this.sizeAgain = false;
        this.studies = null;        // the ticks; null: the affected ones
    }

    render() {
        this.box = el('div');
        this._draw();
        return [this.box];
    }

    _set(key, value) {
        this.fixed[key] = value;
        this.studies = null;
        this._draw();
    }

    _draw() {
        const { fixed, result } = this;
        const focus = this.box.contains(document.activeElement) ? [...this.box.querySelectorAll('input,select')].indexOf(document.activeElement) : -1;
        const dc = !!fixed.dc_kv;
        const direct = !dc && Math.abs(fixed.export_kv - result.summary.grid_kv) <= 0.06 * result.summary.grid_kv;
        const number = (key, label, unit, attrs) => numberField(label, fixed[key], unit, attrs, (v) => this._set(key, v));
        const cable = (key, label) => (fixed[key] ? selectField(label, dc && key !== 'grid' ? ['copper', 'aluminium'].flatMap((m) => DC_SECTIONS[m].map((a) => [`${m} ${a}`, `${a} mm² ${m}`])) : [...cableOptions(key), ...(key === 'land' || key === 'grid' ? lineOptions(key === 'grid' ? result.summary.grid_kv : fixed.export_kv) : [])], `${fixed[key].material} ${fixed[key].area_mm2}`, (v) => {
            const [material, area] = v.split(' ');
            this._set(key, { material, area_mm2: Number(area) });
        }) : null);
        const voltages = [...new Set([132, 220, 275, 400, result.summary.grid_kv, ...(dc ? [] : [fixed.export_kv])])].filter((v) => v <= result.summary.grid_kv * 1.06 && v <= 420).sort((a, b) => a - b);
        const group = (title, fields) => el('fieldset', { class: 'owf-edit' }, [el('legend', { text: title }), ...fields.filter(Boolean)]);
        const { possible, studies: affected, inputs } = this.actions.affected(fixed);
        const changed = JSON.stringify(fixed) !== JSON.stringify(this.start);
        const ticks = this.studies || affected;
        const quick = `load flow, cable ratings and loading, ${dc ? '' : 'energising, '}rapid voltage change, losses and cost`;
        const parts = [
            el('p', { class: 'emap-note', text: 'Change the equipment, or the input data on the right, and run the studies on that design. Nothing is optimised here: the design is calculated exactly as entered. The array cables stay as they are.' }),
            el('div', { class: 'owf-edits' }, dc ? [
                group('Converter platform', [number('transformers_per_circuit', 'Transformers per pole', '', { min: 1, max: 6, step: 1 }), number('trafo_off_mva', 'Rating of a transformer', 'MVA', { min: 5, max: 2000 })]),
                group('HVDC link', [selectField('Voltage', [['320', '±320 kV monopole'], ['525', '±525 kV bipole']], String(fixed.dc_kv), (v) => this._set('dc_kv', Number(v))), cable('sea', 'Submarine cables'), cable('landfall', 'Landfall cables'), cable('land', 'Land cables')]),
                group('Onshore substation', [number('converter_mva', 'Rating of the converter per pole', 'MVA', { min: 5, max: 3000 }), number('trafo_on_mva', 'Rating of its transformer', 'MVA', { min: 5, max: 3000 }),
                    number('filter_mvar', 'Harmonic filter', 'Mvar', { min: 0, max: 2000 }), number('filter_reactor_mvar', 'Shunt reactor of the filter', 'Mvar', { min: 0, max: 2000 }),
                    checkField('Size the converter again', this.sizeAgain, (v) => { this.sizeAgain = v; this._draw(); }, 'For the P-Q and U-Q requirement; the values above are then replaced')]),
                fixed.grid ? group('Grid connection', [number('n_grid', 'Circuits', '', { min: 1, max: 8, step: 1 }), cable('grid', 'Land cable or overhead line')]) : null
            ] : [
                group('Offshore substation', [number('transformers_per_circuit', 'Transformers per export circuit', '', { min: 1, max: 4, step: 1 }),
                    number('trafo_off_mva', 'Rating of a transformer', 'MVA', { min: 5, max: 2000 }), number('reactor_off_mvar', 'Shunt reactor per circuit', 'Mvar', { min: 0, max: 1000 })]),
                group('Export circuits', [selectField('Voltage (kV)', voltages.map((v) => [String(v), String(v)]), String(fixed.export_kv), (v) => this._set('export_kv', Number(v))),
                    numberField('Other voltage', '', 'kV', { min: 60, max: 420, placeholder: 'e.g. 245' }, (v) => { if (v) this._set('export_kv', v); }),
                    number('circuits_per_station', 'Circuits per offshore substation', '', { min: 1, max: 8, step: 1 }),
                    cable('sea', 'Submarine cable'), cable('landfall', 'Landfall cable'), cable('land', 'Land cable or overhead line')]),
                group('Onshore substation', [direct ? null : numberField('Rating of a transformer', fixed.trafo_on_mva, 'MVA', { min: 5, max: 2000, placeholder: 'e.g. 400' }, (v) => this._set('trafo_on_mva', v)),
                    number('reactor_on_mvar', 'Shunt reactor per circuit', 'Mvar', { min: 0, max: 1000 }), number('statcom_mvar', 'STATCOM per circuit, ±', 'Mvar', { min: 0, max: 2000 }),
                    number('q_share_pct', 'Reactive power used from the turbines', '%', { min: 0, max: 100 }), number('filter_mvar', 'Harmonic filter', 'Mvar', { min: 0, max: 2000 }),
                    number('filter_reactor_mvar', 'Shunt reactor of the filter', 'Mvar', { min: 0, max: 2000 }),
                    checkField('Size onshore reactors and STATCOMs again', this.sizeAgain, (v) => { this.sizeAgain = v; this._draw(); }, 'For the P-Q and U-Q requirement; the values above are then replaced')]),
                fixed.grid && !direct ? group('Grid connection', [number('n_grid', 'Circuits', '', { min: 1, max: 8, step: 1 }), cable('grid', 'Land cable or overhead line')]) : null
            ]),
            el('h4', { text: 'Studies' }),
            el('p', { class: 'emap-note', text: `Ticked are the studies this change affects. Always calculated: ${quick}. Studies without a tick keep their result only if the change does not affect them.` }),
            el('div', { class: 'owf-ticks' }, STUDIES.map((k) => checkField(CHECK_NAMES[k], ticks.has(k), (on) => {
                this.studies ||= new Set(ticks);
                if (on) this.studies.add(k); else this.studies.delete(k);
            }))),
            possible ? null : el('div', { class: 'emap-warning', text: 'The turbines, areas, offshore substations or array cable settings have changed, so the array cables need a new layout. Use "Design again" on the right.' }),
            el('div', { class: 'owf-actions' }, [
                el('button', { type: 'button', class: 'emap-primary', text: 'Recalculate', disabled: !possible || (!direct && !fixed.trafo_on_mva),
                    onclick: () => this.actions.recalculate(copy(fixed), new Set(this.studies || this.actions.affected(fixed).studies), this.sizeAgain) }),
                changed ? el('button', { type: 'button', text: 'Undo these changes', onclick: () => { this.fixed = copy(this.start); this.studies = null; this._draw(); } }) : null,
                this.proposed ? el('button', { type: 'button', text: 'Back to the proposed design', onclick: () => this.actions.restore() }) : null,
                el('span', { class: 'emap-note', style: 'align-self:center;margin:0', text: changed ? 'Equipment changed, not calculated yet.' : inputs ? 'Input data changed, not calculated yet.' : '' })
            ])
        ];
        if (this.proposed) parts.unshift(...this._comparison());
        this.box.replaceChildren(...parts.filter(Boolean));
        if (focus >= 0) this.box.querySelectorAll('input,select')[focus]?.focus();
    }

    _comparison() {
        const [a, b] = [this.proposed, this.result];
        const row = (label, f, digits, unit) => {
            const [x, y] = [f(a), f(b)];
            return el('tr', {}, [el('td', { text: label }), ...[x, y, y - x].map((v, i) => el('td', { class: 'emap-num', text: Number.isFinite(v) ? `${i === 2 && v > 0 ? '+' : ''}${fmt(v, digits)} ${unit}` : '–' }))]);
        };
        const words = { pass: 'met', review: 'met, with points to check', fail: 'not met' };
        return [el('h4', { style: 'margin-top:0', text: 'Compared with the proposed design' }), el('div', { class: 'owf-scroll' }, [el('table', { class: 'emap-table' }, [
            el('thead', {}, [el('tr', {}, ['', 'Proposed', 'Your version', 'Difference'].map((t, i) => el('th', { text: t, class: i ? 'emap-num' : null })))]),
            el('tbody', {}, [
                el('tr', {}, [el('td', { text: 'Requirements' }), el('td', { class: 'emap-num', text: words[a.summary.status] }), el('td', { class: 'emap-num', text: words[b.summary.status] }), el('td')]),
                row(b.design.hvdc ? 'Converter on land, per pole' : 'Export circuits', (r) => (b.design.hvdc ? r.design.hvdc?.converter_mva ?? NaN : r.design.n_circuits), 0, b.design.hvdc ? 'MVA' : ''),
                row('Shunt reactors', (r) => r.design.n_circuits * (r.design.reactor_off_mvar + r.design.reactor_on_mvar) + (r.design.filter_reactor_mvar || 0), 0, 'Mvar'),
                row('STATCOMs, ±', (r) => r.design.n_circuits * r.design.statcom_mvar, 0, 'Mvar'),
                row('Losses', (r) => r.energy.losses_pct, 2, '%'),
                row('Investment, electrical system', (r) => (r.capex_total - (r.capex.offshore_platforms || 0)) / 1000, 1, 'M€'),
                row('Lifetime cost', (r) => r.economics.lcc / 1000, 1, 'M€')
            ])
        ])])];
    }
}
