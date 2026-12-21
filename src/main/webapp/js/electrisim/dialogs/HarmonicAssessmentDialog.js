// HarmonicAssessmentDialog.js - settings for the harmonic performance, resonance and harmonic
// stability assessment of a converter-based plant (CIGRE TB 766 / TB 928, IEC 61000-3-6).
import { Dialog } from '../Dialog.js?v=1c87154add';
import { ensureSubscriptionFunctions } from '../ensureSubscriptionFunctions.js?v=99777c1f1a';
import { listExternalGrids } from './WeakGridConnectionDialog.js?v=4546ca6ae0';
import {
    requirementCurves, requirementChartSvg, locusFromValues, locusAt, locusPolys, lociChartSvg, scPoint, describeShape,
    converterAdmittance, parseAdmittanceTable, sourceSpectrum, negativeBands, conductanceChartSvg, spectrumChartSvg, parseOrderValues
} from '../utils/harmonicAssessmentCharts.js?v=19cebd127f';

const ORDER_LIST_HINT = 'Order:value pairs (5:1.1, 7:0.8, 11:0.45) or one order and value per row, as copied from a spreadsheet.';

// Requirement sets (TSO limits). The backend (harmonic_assessment_presets.py) holds the values; these
// texts tell the user what each set does and where it comes from. Grid-code sets are examples: the
// connection agreement or the TSO's allocation for the connection replaces them.
const REQUIREMENT_SETS = {
    iec: {
        label: 'IEC/TR 61000-3-6 (generic): planning levels, allocation by the share of the supply capacity',
        maxOrder: 50, showSt: true,
        info: 'Planning levels: IEC/TR 61000-3-6:2008 indicative levels (HV-EHV: 2nd 1.4 %, 3rd 2 %, 5th 2 %, 7th 2 %, ' +
            '11th and 13th 1.5 %, THD 3 %).\nPlant limit per order: E = G (S_i / S_t)^(1/alpha), G = (L^alpha - B^alpha)^(1/alpha).\n' +
            'Time basis: weekly 95 % values. Generic method: the TSO allocation replaces it.'
    },
    pl_reg_gen: {
        label: 'Poland: regulation § 45 ust. 4, generating module at 110 kV or above',
        maxOrder: 50,
        info: 'Plant limit: harmonic voltages of orders 2 to 50 caused at the connection point at most 50 % of the § 45 ust. 1 table; ' +
            'THD up to the 50th order at most 1.5 %; met 99 % of the time in each week.\n' +
            'Planning table (§ 45 ust. 1, groups I and II): 2nd 1.5 %, 3rd 2 %, 4th 1 %, 5th 2 %, 7th 2 %, 9th 1 %, 11th and 13th 1.5 %, ' +
            '15th 0.5 %, 17th and 19th 1 %, 23rd and 25th 0.7 %, odd above 25: 0.2 + 0.5 x 25/h %, triplen above 15 and even above 4: 0.5 %; THD 3 %.\n' +
            'Source: Regulation of the Minister of Climate and Environment of 22 March 2023 (Dz.U. 2023 poz. 819, amended by poz. 2280; ' +
            'consolidated text Dz.U. 2025 poz. 919). Contract values may replace these parameters (§ 45 ust. 2).'
    },
    pl_iriesp_220: {
        label: 'Poland: TSO grid code (IRiESP) 2.2.3.3.3.8.3, wind farm at 220 kV or above',
        maxOrder: 50,
        info: 'Plant limit: harmonic voltages of orders 2 to 50 at the connection point at most 1.0 %; THD below 1.5 %; ' +
            'met with 99 % probability over a week (2.2.3.3.3.8.5). The total level is checked against the § 45 ust. 1 table of the regulation (THD 3 %).\n' +
            'Source: IRiESP, Warunki korzystania, prowadzenia ruchu, eksploatacji i planowania rozwoju sieci, consolidated text in force from 13 May 2022.'
    },
    pl_iriesp_110: {
        label: 'Poland: TSO grid code (IRiESP) 2.2.3.3.3.8.4, wind farm on the coordinated 110 kV network',
        maxOrder: 50,
        info: 'Plant limit: harmonic voltages of orders 2 to 50 at the connection point at most 1.5 %; THD below 2.5 %; ' +
            'met with 99 % probability over a week. The total level is checked against the § 45 ust. 1 table (THD 3 %).\n' +
            'Source: IRiESP, consolidated text in force from 13 May 2022, 2.2.3.3.3.8.4 and 2.2.3.3.3.8.5.'
    },
    ie_eirgrid: {
        label: 'Ireland: EirGrid policy on harmonics (issue 3, 2021)',
        maxOrder: 40,
        info: 'Planning levels: IEC/TR 61000-3-6:2008 HV-EHV, the THD and each order from the 2nd to the 40th, in N and N-1 conditions.\n' +
            'Allocation: the background increased by 20 %, 30 % of the remaining headroom to the plant, zero allocations raised to 0.05 %; ' +
            'the same for the THD.\nSource: EirGrid, Policy on Harmonics, issue 3, August 2021. The TSO issues the allocation and the loci for the connection.'
    },
    dk_tr327: {
        label: 'Denmark: Energinet TR 3.2.7 rev. 2 method (2019, published copy marked expired)',
        maxOrder: 50, showSt: true, showMargin: true,
        info: 'Plant limit = planning level - background - planning margin (- limits of other planned facilities), shared by apparent power ' +
            'when S_t is given; the same for the THD. Planning levels: IEC/TR 61000-3-6 HV. Weekly 95 % values.\n' +
            'The TSO sets the margin for each connection point: the value below is an example. The revision read is marked expired: check the regulation in force.'
    },
    custom: {
        label: 'Custom: the TSO values entered below',
        maxOrder: 50, showSt: true,
        info: 'Enter the TSO planning levels and plant limits per order, and the THD limits, below. Orders without a value use ' +
            'the IEC 61000-3-6 planning level and allocation.'
    }
};

const LOCUS_FORMAT = '# order band: shape values (ohm at the PoC, angles in degrees)\n' +
    '2-4: circle 40, 120, 110, 2        # centre R, centre X, radius, optional minimum R\n' +
    '5-13: polygon 2,20; 80,300; 400,200; 500,-100; 80,-350; 2,-30\n' +
    '14-25: sector -80, 80, 50, 900     # angle limits, optional |Z| range in ohm\n' +
    '1250-2500 Hz: sector -75, 75       # band in Hz; |Z| from the short-circuit range';

const EXAMPLE_LOCUS_BANDS = '2-7: sector -85, 85\n8-19: sector -80, 80\n20-50: sector -75, 75';

const TABLE_HINT = 'One frequency per row: f [Hz], then the two values of the selected form; two more columns give the negative ' +
    'sequence. Separators: comma, space, tab or semicolon (decimal comma with tabs or semicolons). Applied at the converter terminals ' +
    '(the Static Generator or SSC bus); the generic model is used outside the frequency range of the table.';

const TABLE_FORMS = [
    { value: 'z_polar', label: 'Impedance |Z| and angle [deg]', default: true },
    { value: 'z_rect', label: 'Impedance R and X' },
    { value: 'y_rect', label: 'Admittance G and B' }
];
const TABLE_UNITS = [
    { value: 'pu', label: 'pu on the converter rating and terminal voltage', default: true },
    { value: 'si', label: 'ohm / siemens at the converter terminals' }
];

/** Cell attribute (the value is an XML node in the diagram). */
function attrOf(cell, name) {
    const v = cell?.value;
    if (v && typeof v.getAttribute === 'function') return v.getAttribute(name);
    return undefined;
}

function shapeOf(cell) {
    const style = typeof cell?.getStyle === 'function' ? (cell.getStyle() || '') : (cell?.style || '');
    const m = /shapeELXXX=([^;]+)/.exec(style);
    return m ? m[1] : '';
}

/**
 * What the charts of the dialog need from the diagram: the PoC voltage (the bus of the External
 * Grid), the plant rating (the Static Generators in service) and the External Grid short-circuit data.
 */
function modelContext(graph, grid) {
    const out = { vnKv: null, pRated: 0, nGen: 0, grid };
    try {
        const model = graph?.getModel?.();
        const cells = model ? Object.values(model.cells || {}) : [];
        const eg = cells.find((c) => shapeOf(c) === 'External Grid' && attrOf(c, 'in_service') !== 'false');
        if (eg && model.getEdges) {
            model.getEdges(eg).some((e) => {
                const other = e.source === eg ? e.target : e.source;
                const kv = parseFloat(attrOf(other, 'vn_kv'));
                if (shapeOf(other) === 'Bus' && kv > 0) { out.vnKv = kv; return true; }
                return false;
            });
        }
        if (!out.vnKv) {
            const kvs = cells.filter((c) => shapeOf(c) === 'Bus').map((c) => parseFloat(attrOf(c, 'vn_kv'))).filter((v) => v > 0);
            if (kvs.length) out.vnKv = Math.max(...kvs);
        }
        const busKv = (cell) => {
            let kv = null;
            (model.getEdges ? model.getEdges(cell) : []).some((e) => {
                const other = e.source === cell ? e.target : e.source;
                const v = parseFloat(attrOf(other, 'vn_kv'));
                if (shapeOf(other) === 'Bus' && v > 0) { kv = v; return true; }
                return false;
            });
            return kv;
        };
        cells.forEach((c) => {
            if (attrOf(c, 'in_service') === 'false') return;
            if (shapeOf(c) === 'Static Generator') {
                const p = Math.abs(parseFloat(attrOf(c, 'p_mw')));
                if (Number.isFinite(p)) { out.pRated += p; out.nGen += 1; }
                if (!out.wtg) out.wtg = { vnKv: busKv(c), snMva: parseFloat(attrOf(c, 'sn_mva')) || null };
            } else if (shapeOf(c) === 'SSC') {
                out.nStatcom = (out.nStatcom || 0) + 1;
                if (!out.statcom) {
                    const vn = busKv(c);
                    const s = Math.max(Math.abs(parseFloat(attrOf(c, 'q_max_mvar')) || 0), Math.abs(parseFloat(attrOf(c, 'q_min_mvar')) || 0), 1);
                    const zb = vn ? vn * vn / s : null;
                    out.statcom = {
                        vnKv: vn, snMva: s,
                        rc: zb ? (parseFloat(attrOf(c, 'r_ohm')) || 0) / zb : 0,
                        lc: zb ? Math.max((parseFloat(attrOf(c, 'x_ohm')) || 0) / zb, 0.05) : 0.15
                    };
                }
            }
        });
    } catch (e) { /* the charts fall back to defaults */ }
    return out;
}

function compactRanges(list) {
    const out = [];
    let a = null;
    let b = null;
    list.forEach((h) => {
        if (a === null) { a = b = h; return; }
        if (h === b + 1) { b = h; return; }
        out.push(a === b ? `${a}` : `${a}-${b}`);
        a = b = h;
    });
    if (a !== null) out.push(a === b ? `${a}` : `${a}-${b}`);
    return out.join(', ');
}

const CHART_TEXT = 'font-size:11.5px;line-height:1.45;color:#495057;margin-top:4px;';

export class HarmonicAssessmentDialog extends Dialog {
    constructor(editorUi) {
        super('Harmonic Assessment (CIGRE TB 766 / TB 928)', 'Calculate');
        this.useStudyModalShell = true;
        this.studyModalBoxWidth = 820;
        this.ui = editorUi || window.App?.main?.editor?.editorUi;
        this.graph = this.ui?.editor?.graph;
        const grid = listExternalGrids(this.graph)[0] || {};
        this._model = modelContext(this.graph, grid);
        const fromGrid = (v, unit) => (v !== undefined && v !== '' ? `Empty uses the External Grid: ${v}${unit ? ' ' + unit : ''}.` : 'Empty uses the External Grid in the model.');

        this.parameters = [
            { type: 'section', label: 'Study', subtitle: 'From the turbine converter terminals to the Point of Connection (the External Grid bus).' },
            {
                id: 'study_depth', label: 'Scope', type: 'select',
                options: [
                    { value: 'comprehensive', label: 'Comprehensive: all scenarios, sensitivity, stability screening and filter design', default: true },
                    { value: 'standard', label: 'Standard: fewer scenarios (faster)' }
                ]
            },
            {
                id: 'frequency', label: 'Frequency', type: 'radio',
                options: [{ value: '50', label: '50 Hz', default: true }, { value: '60', label: '60 Hz' }]
            },
            { id: 'max_order', label: 'Highest harmonic order for compliance', type: 'number', value: '50', min: '25', max: '100', step: '1' },
            {
                id: 'scan_max_hz', label: 'Frequency scan up to [Hz]', type: 'number', value: '3000', min: '500', max: '5000', step: '100',
                description: 'Covers the converter control bandwidth for the stability screening (TB 928).'
            },
            {
                id: 'scan_step_hz', label: 'Coarse scan step [Hz]', type: 'number', value: '5', min: '0.5', max: '10', step: '0.5',
                description: 'TB 766: at most f1/10. The scan is refined at every resonance; 1 Hz between the 2nd and 4th harmonic.'
            },
            { id: 'refine_step_hz', label: 'Refinement step at the resonances [Hz]', type: 'number', value: '0.25', min: '0.05', max: '1', step: '0.05' },

            {
                type: 'section', label: 'Requirement set (TSO limits)',
                subtitle: 'Examples from grid codes and a generic method. The connection agreement or the TSO allocation for the connection replaces them; values entered per order replace the set order by order.'
            },
            {
                id: 'requirement_set', label: 'Requirement set', type: 'select',
                options: Object.entries(REQUIREMENT_SETS).map(([value, set], i) => ({ value, label: set.label, default: i === 0 }))
            },
            { id: 'requirement_info', label: 'What the set applies', type: 'custom', kind: 'info' },
            {
                id: 'planning_margin_pct', label: 'Planning margin [% of the planning level]', type: 'number', value: '10', min: '0', max: '90', step: '1',
                description: 'Set by the TSO for each connection point; 10 % is an example.'
            },
            {
                id: 'allocation_s_t_mva', label: 'Total supply capacity S_t for the allocation [MVA]', type: 'number', value: '', min: '0', step: '100',
                description: 'IEC allocation: empty uses four times the plant rating (assumed). Headroom method: empty gives the plant the whole headroom.'
            },
            {
                id: 'emission_limits', label: 'TSO limits for the plant [% of U1 per order]', type: 'custom', kind: 'textarea', rows: 2, remember: true,
                description: "Replace the set's limit at the orders given. " + ORDER_LIST_HINT
            },
            {
                id: 'emission_thd_pct', label: 'THD limit for the plant [%]', type: 'number', value: '', min: '0', step: '0.1',
                description: 'Empty: from the requirement set.'
            },
            {
                id: 'planning_levels', label: 'Planning levels [% of U1 per order]', type: 'custom', kind: 'textarea', rows: 2, remember: true,
                description: "Replace the set's planning level at the orders given (total distortion at the PoC). " + ORDER_LIST_HINT
            },
            {
                id: 'planning_thd_pct', label: 'THD planning level [%]', type: 'number', value: '', min: '0', step: '0.1',
                description: 'Empty: from the requirement set.'
            },
            { id: 'requirement_chart', label: 'What the requirement set asks for at the PoC', type: 'custom', kind: 'chart', chart: 'requirement' },

            {
                type: 'section', label: 'Grid at the PoC (TSO data)',
                subtitle: 'The final compliance needs the TSO impedance loci and background levels. Without them generic or illustrative ones are used and labelled as such.'
            },
            { id: 'tso_name', label: 'Name of the TSO (used in the texts)', type: 'text', value: 'TSO' },
            { id: 'grid_s_sc_max_mva', label: 'Maximum short-circuit power [MVA]', type: 'number', value: '', min: '0', step: '100', description: fromGrid(grid.sk_max_mva, 'MVA') },
            { id: 'grid_s_sc_min_mva', label: 'Minimum short-circuit power [MVA]', type: 'number', value: '', min: '0', step: '100', description: fromGrid(grid.sk_min_mva, 'MVA') },
            { id: 'grid_rx_max', label: 'R/X at maximum short-circuit power', type: 'number', value: '', min: '0', step: '0.01', description: fromGrid(grid.rx_max, '') },
            { id: 'grid_rx_min', label: 'R/X at minimum short-circuit power', type: 'number', value: '', min: '0', step: '0.01', description: fromGrid(grid.rx_min, '') },
            {
                id: 'locus_type', label: 'Grid impedance locus (compliance case)', type: 'select',
                description: 'Compliance is checked at the worst point of the locus; the short-circuit equivalents R + jhX have no network damping and are shown as an upper bound.',
                options: [
                    { value: 'sector', label: 'Generic sector between |Z| at the minimum and maximum short-circuit power', default: true },
                    { value: 'sector_bands', label: 'Sectors with angle limits per order band (illustrative example, editable)' },
                    { value: 'tso', label: 'TSO loci: polygons, circles or sectors per order or frequency band' },
                    { value: 'none', label: 'None: short-circuit equivalents only (not for final compliance)' }
                ]
            },
            {
                id: 'locus_angle_example', label: 'Sector angle limits', type: 'select',
                description: 'Typical generic choices; the TSO loci replace them.',
                options: [
                    { value: '80', label: '±80 deg (common generic choice)', default: true },
                    { value: '85', label: '±85 deg (lightly damped, cable-rich network)' },
                    { value: '75', label: '±75 deg (well-damped meshed network)' },
                    { value: '89', label: '±89 deg (nearly lossless: most onerous)' },
                    { value: 'custom', label: 'Other: enter the limits below' }
                ]
            },
            { id: 'locus_angle_min_deg', label: 'Sector angle, lower limit [deg]', type: 'number', value: '-80', min: '-89.9', max: '0', step: '5' },
            { id: 'locus_angle_max_deg', label: 'Sector angle, upper limit [deg]', type: 'number', value: '80', min: '0', max: '89.9', step: '5' },
            {
                id: 'locus_bands', label: 'Sectors per order band', type: 'custom', kind: 'textarea', rows: 3, remember: true, value: EXAMPLE_LOCUS_BANDS,
                example: EXAMPLE_LOCUS_BANDS,
                description: 'One band per row: orders, then "sector" with the angle limits; |Z| follows the short-circuit range (or give z_min, z_max in ohm).'
            },
            {
                id: 'tso_loci_text', label: 'TSO impedance loci (ohm at the PoC)', type: 'custom', kind: 'textarea', rows: 6, remember: true,
                placeholder: LOCUS_FORMAT, example: LOCUS_FORMAT, file: true,
                description: 'One shape per row: an order band (or a band in Hz), then sector, circle or polygon. Orders no shape covers use the generic sector.'
            },
            { id: 'locus_chart', label: 'Grid impedance locus in the R-X plane', type: 'custom', kind: 'chart', chart: 'locus' },

            {
                type: 'section', label: 'Background distortion at the PoC',
                subtitle: 'Applied in every grid case, phase unknown (combined with the plant contribution by the IEC summation law).'
            },
            {
                id: 'background_type', label: 'Background', type: 'select',
                options: [
                    { value: 'fraction', label: 'A fraction of the planning levels at every order', default: true },
                    { value: 'illustrative_ehv', label: 'Illustrative HV/EHV spectrum: 5th 1 %, 7th 0.6 %, 3rd 0.4 %, 11th 0.35 %, 13th 0.3 % (not measured data)' },
                    { value: 'none', label: 'None: plant emission only' },
                    { value: 'values', label: 'TSO values per order (enter below)' }
                ]
            },
            {
                id: 'background_percent_of_planning', label: 'Background [% of the planning level]', type: 'number', value: '50', min: '0', max: '100', step: '5',
                description: 'The same fraction at every order overstates the background THD; 25 to 75 % are common screening values.'
            },
            {
                id: 'background_values', label: 'Background from the TSO [% of U1 per order]', type: 'custom', kind: 'textarea', rows: 3, remember: true, file: true,
                description: ORDER_LIST_HINT + ' Orders without a value have no background.'
            },

            {
                type: 'section', label: 'Converter models',
                subtitle: "The generic models are illustrative and are not any manufacturer's data. Enter the OEM Norton equivalent (IEC 61400-21-2: admittance and source currents) when it is available."
            },
            {
                id: 'wtg_model', label: 'Turbine converter admittance', type: 'select',
                options: [
                    { value: 'tb928_gfl', label: 'CIGRE TB 928 benchmark: grid-following VSC with LCL filter', default: true },
                    { value: 'gfm', label: 'Grid-forming: voltage source behind the filter and a virtual impedance (illustrative)' },
                    { value: 'filter_only', label: 'Current source behind the LCL filter capacitor (control not modelled)' },
                    { value: 'ideal', label: 'Ideal current source: no admittance (sensitivity)' },
                    { value: 'table', label: 'OEM Norton admittance table (enter below)' }
                ]
            },
            { id: 'wtg_admittance_table', label: 'Turbine Norton admittance table', type: 'custom', kind: 'textarea', rows: 5, remember: true, file: true, description: TABLE_HINT },
            { id: 'wtg_table_form', label: 'Turbine table columns', type: 'select', options: TABLE_FORMS },
            { id: 'wtg_table_unit', label: 'Turbine table unit', type: 'select', options: TABLE_UNITS },
            {
                id: 'wtg_spectrum', label: 'Turbine Norton source currents [% of rated current]', type: 'custom', kind: 'textarea', rows: 2, remember: true, file: true,
                description: 'Empty: generic spectrum (illustrative). ' + ORDER_LIST_HINT
            },
            {
                id: 'statcom_model', label: 'STATCOM admittance', type: 'select',
                options: [
                    { value: 'mmc_gfl', label: 'Generic MMC, grid-following (300 Hz bandwidth, 150 µs delay)', default: true },
                    { value: 'mmc_gfm', label: 'Generic MMC, grid-forming (virtual impedance)' },
                    { value: 'mmc_gfl_slow', label: 'Generic MMC, grid-following with slower control (150 Hz, 250 µs; illustrative)' },
                    { value: 'ideal', label: 'Ideal current source: no admittance (sensitivity)' },
                    { value: 'table', label: 'Supplier Norton admittance table (enter below)' }
                ]
            },
            { id: 'statcom_admittance_table', label: 'STATCOM Norton admittance table', type: 'custom', kind: 'textarea', rows: 5, remember: true, file: true, description: TABLE_HINT },
            { id: 'statcom_table_form', label: 'STATCOM table columns', type: 'select', options: TABLE_FORMS },
            { id: 'statcom_table_unit', label: 'STATCOM table unit', type: 'select', options: TABLE_UNITS },
            {
                id: 'statcom_spectrum', label: 'STATCOM Norton source currents [% of rated current]', type: 'custom', kind: 'textarea', rows: 2, remember: true,
                description: 'Empty: generic MMC spectrum (illustrative). ' + ORDER_LIST_HINT
            },
            { id: 'converter_chart', label: 'Converter characteristics: Norton conductance and source currents', type: 'custom', kind: 'chart', chart: 'converter' },
            {
                id: 'aggregation', label: 'Summation of the turbine emissions (design)', type: 'select',
                description: 'The coherent and vector sums and a Monte Carlo CP95 are always reported for comparison.',
                options: [
                    { value: 'iec', label: 'IEC 61000-3-6 summation law (exponents 1 / 1.4 / 2)', default: true },
                    { value: 'coherent', label: 'Coherent (arithmetic, upper bound)' },
                    { value: 'vector', label: 'Vector sum with the fundamental angles' }
                ]
            },
            { id: 'mc_runs', label: 'Monte Carlo runs', type: 'number', value: '2000', min: '200', max: '20000', step: '100' },

            { type: 'section', label: 'Mitigation and traceability' },
            { id: 'design_filter', label: 'Size a damped filter when the limits are exceeded (C-type and second-order high-pass)', type: 'checkbox', value: true },
            { id: 'input_revision', label: 'Input data revision (shown on every result)', type: 'text', value: '' }
        ];
    }

    getDescription() {
        return (
            '<strong>Does the plant meet the harmonic limits at the PoC, where are its resonances, and is it stable?</strong><br>' +
            'The study runs the load flow with the plant controllers and every scenario of the scope of work (power levels, ' +
            'half the turbines, strings out, reactive power import and export, export circuit out, reactors, STATCOM, partial energisation). ' +
            'For each it builds a frequency-dependent model (distributed cables with skin effect, Electra 167 transformers, converter ' +
            'Norton admittances; CIGRE TB 766), scans the impedances with refinement at every resonance, finds the equipment that ' +
            'forms each resonance (resonance mode analysis), and checks the emission and the combined distortion at the PoC against ' +
            'the selected requirement set (the IEC 61000-3-6 allocation or a grid-code example such as the Polish § 45) over the grid ' +
            'impedance locus. It adds the internal levels, equipment duty, sensitivity, ' +
            'the harmonic stability screening of CIGRE TB 928 (passivity, net damping, SCR), a damped filter when needed, and the ' +
            'registers of the scope of work (requirements, data, hold points, acceptance criteria, deliverables). ' +
            'Generic converter data and assumed TSO data are labelled as such: the result supports concept and preliminary design, ' +
            'not filter procurement or final compliance. ' +
            '<a href="https://electrisim.com/documentation.html#harmonic-assessment" target="_blank" rel="noopener noreferrer">Documentation</a>'
        );
    }

    show(callback) {
        super.show(async (values) => {
            try {
                const hasSubscription = await this.checkSubscriptionStatus();
                if (!hasSubscription) {
                    if (window.showSubscriptionModal) window.showSubscriptionModal();
                    else alert('A subscription is required for the Harmonic Assessment.');
                    return;
                }
            } catch (e) {
                alert('Unable to verify subscription status. Please try again.');
                return;
            }
            if (callback) callback(values);
        });
        ['locus_type', 'background_type', 'wtg_model', 'statcom_model'].forEach((id) => {
            const el = this.inputs.get(id);
            if (el) this.addEventListener(el, 'change', () => this._refresh());
        });
        const set = this.inputs.get('requirement_set');
        if (set) {
            this.addEventListener(set, 'change', () => {
                // a new set brings its own order range
                const maxOrder = this.inputs.get('max_order');
                const def = REQUIREMENT_SETS[set.value];
                if (maxOrder && def) maxOrder.value = String(def.maxOrder);
                this._refresh();
            });
        }
        const angle = this.inputs.get('locus_angle_example');
        if (angle) {
            this.addEventListener(angle, 'change', () => {
                if (angle.value !== 'custom') {
                    const lo = this.inputs.get('locus_angle_min_deg');
                    const hi = this.inputs.get('locus_angle_max_deg');
                    if (lo) lo.value = String(-Number(angle.value));
                    if (hi) hi.value = String(Number(angle.value));
                }
                this._refresh();
            });
            // remembered limits that are not one of the choices show as "Other"
            const lo = Number(this.inputs.get('locus_angle_min_deg')?.value);
            const hi = Number(this.inputs.get('locus_angle_max_deg')?.value);
            const match = ['80', '85', '75', '89'].find((a) => -lo === Number(a) && hi === Number(a));
            angle.value = match || 'custom';
        }
        this._refresh();
        this._wireCharts();
    }

    /** Redraw the requirement and locus charts whenever an input of the form changes. */
    _wireCharts() {
        const anyChart = this._charts && [...this._charts.values()][0];
        const form = anyChart?.closest('form');
        if (!form) return;
        let timer = null;
        const later = () => {
            clearTimeout(timer);
            timer = setTimeout(() => this._renderCharts(), 120);
        };
        this.addEventListener(form, 'input', later);
        this.addEventListener(form, 'change', later);
        this._renderCharts();
    }

    /** Values of the fields the charts read. */
    _chartValues() {
        const ids = ['requirement_set', 'max_order', 'planning_margin_pct', 'allocation_s_t_mva', 'emission_limits', 'emission_thd_pct',
            'planning_levels', 'planning_thd_pct', 'grid_s_sc_max_mva', 'grid_s_sc_min_mva', 'grid_rx_max', 'grid_rx_min', 'locus_type',
            'locus_angle_min_deg', 'locus_angle_max_deg', 'locus_bands', 'tso_loci_text', 'background_type', 'background_percent_of_planning',
            'background_values', 'scan_max_hz', 'wtg_model', 'wtg_admittance_table', 'wtg_table_form', 'wtg_table_unit', 'wtg_spectrum',
            'statcom_model', 'statcom_admittance_table', 'statcom_table_form', 'statcom_table_unit', 'statcom_spectrum'];
        const v = {};
        ids.forEach((id) => { const el = this.inputs.get(id); if (el) v[id] = el.value; });
        v.frequency = this.inputs.get('frequency_60')?.checked ? '60' : '50';
        return v;
    }

    /** Short-circuit range as the study uses it (the backend replaces a minimum that is not credible). */
    _chartGrid(v) {
        const g = this._model?.grid || {};
        const n = (a, b) => { const x = parseFloat(a); if (Number.isFinite(x) && x > 0) return x; const y = parseFloat(b); return Number.isFinite(y) && y > 0 ? y : null; };
        let scMax = n(v.grid_s_sc_max_mva, g.sk_max_mva) || 10000;
        let scMin = n(v.grid_s_sc_min_mva, g.sk_min_mva);
        const rxIn = (a, b, d) => { const x = parseFloat(a); if (Number.isFinite(x) && x >= 0) return x; const y = parseFloat(b); return Number.isFinite(y) && y >= 0 ? y : d; };
        const rxMax = rxIn(v.grid_rx_max, g.rx_max, 0.1);
        const rxMin = rxIn(v.grid_rx_min, g.rx_min, rxMax);
        const p = this._model?.pRated || 0;
        let note = '';
        if (!scMin || scMin < 0.05 * scMax || scMin < 3 * p) {
            note = `The minimum short-circuit power ${Math.round(scMin || 0).toLocaleString('en-GB')} MVA is not credible for this plant: the study uses 25 % of the maximum.`;
            scMin = 0.25 * scMax;
        }
        if (scMin > scMax) [scMin, scMax] = [scMax, scMin];
        return { vnKv: this._model?.vnKv || 400, scMax, scMin, rxMax, rxMin, note };
    }

    _renderCharts() {
        if (!this._charts) return;
        const v = this._chartValues();
        const kv = this._model?.vnKv || 400;
        const f1 = Number(v.frequency) || 50;
        const req = this._charts.get('requirement');
        if (req) {
            const r = requirementCurves(v, { vnKv: kv, pRated: this._model?.pRated || 0 });
            req._svg.innerHTML = requirementChartSvg({ orders: r.orders, planning: r.planning, background: r.background, limit: r.limit, thd: r.thd, width: 420, height: 290 });
            const fx = (x, d = 2) => Number(x).toLocaleString('en-GB', { maximumFractionDigits: d });
            const strict = r.orders.map((h, k) => [h, r.limit[k]]).sort((a, b) => a[1] - b[1]).slice(0, 3).map(([h, l]) => `${h} (${fx(l, 3)} %)`);
            req._text.innerHTML = `<strong>${r.set}</strong>, PoC ${fx(kv, 0)} kV, plant ${fx(this._model?.pRated || 0, 0)} MW. ` +
                `Plant limit: ${r.method}. THD: planning level ${fx(r.thd.planning)} %, plant limit ${fx(r.thd.limit, 3)} % (${r.thd.how}). ` +
                `Tightest orders: ${strict.join(', ')}.` +
                (r.warnings.length ? `<div style="color:#c92a2a;margin-top:2px;">${r.warnings.join(' ')}</div>` : '') +
                '<div style="color:#868e96;">Hover a column for its values. The study computes these values again and reports them in the results.</div>';
        }
        const cv = this._charts.get('converter');
        if (cv) this._renderConverterChart(cv, v, f1);
        const loc = this._charts.get('locus');
        if (loc) {
            const grid = this._chartGrid(v);
            const locus = locusFromValues(v, grid, f1);
            const maxOrder = Math.round(Math.min(Math.max(parseFloat(v.max_order) || 50, 25), 100));
            loc._order.max = String(maxOrder);
            const h = Math.min(Math.max(Number(loc._order.value) || 5, 2), maxOrder);
            loc._orderLabel.textContent = `Order h = ${h} (${h * f1} Hz)`;
            const parts = locusAt(locus, h);
            const g1 = scPoint(h, grid.vnKv, grid.scMax, grid.rxMax);
            const g2 = scPoint(h, grid.vnKv, grid.scMin, grid.rxMin);
            const fx = (x, d = 1) => Number(x).toLocaleString('en-GB', { maximumFractionDigits: d });
            const points = [
                { r: g1[0], x: g1[1], colour: '#1971c2', marker: 'square', label: 'SC max (G1)', tip: `G1: ${fx(g1[0])} + j${fx(g1[1])} Ω` },
                { r: g2[0], x: g2[1], colour: '#e8590c', marker: 'square', label: 'SC min (G2)', tip: `G2: ${fx(g2[0])} + j${fx(g2[1])} Ω` }
            ];
            loc._svg.innerHTML = lociChartSvg({ polys: locusPolys(parts, h, locus), points, width: 420, height: 360 });
            let text;
            if (locus.type === 'none') {
                text = 'No locus: compliance on the short-circuit equivalents R + jhX only (not for final compliance).';
            } else {
                text = parts.map((p) => (p.generic && locus.type !== 'sector' ? 'No TSO shape covers this order: generic ' : '') + describeShape(p.shape, h, locus)).join('; ') + '.';
                const covered = (hh) => locus.shapes.some((s) => s.h_min - 1e-9 <= hh && hh <= s.h_max + 1e-9);
                if (locus.type !== 'sector') {
                    const gaps = [];
                    for (let k = 2; k <= maxOrder; k++) if (!covered(k)) gaps.push(k);
                    if (gaps.length) text += ` Orders without a shape (generic sector): ${compactRanges(gaps)}.`;
                }
            }
            text += ` |Z_sc| = V²/S_sc: ${fx(locus.zAtScMax, 2)} Ω at ${fx(grid.scMax, 0)} MVA, ${fx(locus.zAtScMin, 2)} Ω at ${fx(grid.scMin, 0)} MVA (PoC ${fx(grid.vnKv, 0)} kV).`;
            if (grid.note) text += ` ${grid.note}`;
            if (locus.errors.length) text += `<div style="color:#c92a2a;">${locus.errors.slice(0, 3).join('; ')}</div>`;
            loc._text.innerHTML = text + '<div style="color:#868e96;">The study takes the worst point of the locus at every order.</div>';
        }
    }

    /** Norton conductance of the turbine and STATCOM models (non-passive bands shaded) and their source currents. */
    _renderConverterChart(cv, v, f1) {
        const fMax = Math.min(Math.max(parseFloat(v.scan_max_hz) || 3000, 10 * f1), 5000);
        const fx = (x, d = 0) => Number(x).toLocaleString('en-GB', { maximumFractionDigits: d });
        const bandsText = (b) => (b.length ? b.map(([a, c]) => (a === c ? `${fx(a)} Hz` : `${fx(a)}-${fx(c)} Hz`)).join(', ') : 'none');
        const units = [
            { kind: 'wtg', name: 'Turbine converter', model: v.wtg_model || 'tb928_gfl', ctx: this._model?.wtg || {}, colour: '#1971c2', light: '#74c0fc',
              table: v.wtg_admittance_table, form: v.wtg_table_form, unit: v.wtg_table_unit, present: (this._model?.nGen || 0) > 0 },
            { kind: 'statcom', name: 'STATCOM', model: v.statcom_model || 'mmc_gfl', ctx: this._model?.statcom || {}, colour: '#e8590c', light: '#ffa94d',
              table: v.statcom_admittance_table, form: v.statcom_table_form, unit: v.statcom_table_unit, present: (this._model?.nStatcom || 0) > 0 }
        ];
        let svg = '';
        const notes = [];
        units.forEach((u) => {
            if (!u.present) return;
            let table = null;
            if (u.model === 'table') {
                const r = parseAdmittanceTable(u.table, u.form, u.unit);
                table = r.table;
                if (!table) notes.push(`${u.name}: ${r.errors.slice(-1)[0]}; the generic model is shown.`);
                else notes.push(`${u.name}: table ${fx(table.fMin)} to ${fx(table.fMax)} Hz, generic model outside it.`);
            }
            const y = converterAdmittance({ kind: u.kind, model: u.model, table, rc: u.ctx.rc, lc: u.ctx.lc, vnKv: u.ctx.vnKv, snMva: u.ctx.snMva }, f1, fMax);
            if (!y) {
                notes.push(`${u.name}: ideal current source, no admittance (sensitivity case).`);
                return;
            }
            svg += conductanceChartSvg({
                title: `${u.name}: G = Re{Y}, pu on the converter rating`, f: y.f, f1, width: 420, height: 200,
                series: [{ name: 'positive sequence', y: y.gPos, colour: u.colour }, { name: 'negative sequence', y: y.gNeg, colour: u.light, dash: '4,3' }]
            });
            svg += '<div style="height:6px;"></div>';
            notes.push(`${u.name} non-passive (G < 0): positive sequence ${bandsText(negativeBands(y.f, y.gPos))}; negative sequence ${bandsText(negativeBands(y.f, y.gNeg))}.`);
        });
        const maxOrder = Math.round(Math.min(Math.max(parseFloat(v.max_order) || 50, 25), 100));
        const orders = [];
        for (let h = 2; h <= maxOrder; h++) orders.push(h);
        const specUnits = [];
        const specNote = [];
        units.forEach((u) => {
            if (!u.present) return;
            const entered = parseOrderValues(u.kind === 'wtg' ? v.wtg_spectrum : v.statcom_spectrum);
            const n = Object.keys(entered).length;
            specUnits.push({ name: u.name, values: sourceSpectrum(u.kind, orders, entered), colour: u.colour });
            specNote.push(`${u.kind === 'wtg' ? 'turbine' : 'STATCOM'} ${n ? `entered at ${n} order(s), generic elsewhere` : 'generic (illustrative)'}`);
        });
        if (specUnits.length) {
            svg += spectrumChartSvg({ title: 'Norton source currents, % of rated current', orders, units: specUnits, width: 420, height: 200 });
            notes.push(`Source currents: ${specNote.join('; ')}.`);
        }
        cv._svg.innerHTML = svg;
        cv._text.innerHTML = notes.join(' ') +
            '<div style="color:#868e96;">A converter with G < 0 adds negative damping in that band: a network resonance there is a harmonic stability risk (CIGRE TB 928). The study screens it in the harmonic stability results.</div>';
    }

    /** Form group (the row with the label and the hint) of a field. */
    _group(id) {
        let el = this.inputs.get(id) || this._custom?.get(id);
        while (el && el.parentElement && el.parentElement.tagName !== 'FORM') el = el.parentElement;
        return el;
    }

    _show(id, visible) {
        const g = this._group(id);
        if (g) g.style.display = visible ? '' : 'none';
    }

    /** Show the fields the selected options use, and describe the selected requirement set. */
    _refresh() {
        const v = (id, d) => this.inputs.get(id)?.value || d;
        const set = REQUIREMENT_SETS[v('requirement_set', 'iec')] || REQUIREMENT_SETS.iec;
        const info = this._custom?.get('requirement_info');
        if (info) info.textContent = set.info;
        this._show('planning_margin_pct', !!set.showMargin);
        this._show('allocation_s_t_mva', !!set.showSt);
        const locus = v('locus_type', 'sector');
        this._show('locus_angle_example', locus === 'sector');
        const other = v('locus_angle_example', '80') === 'custom';
        this._show('locus_angle_min_deg', locus === 'sector' && other);
        this._show('locus_angle_max_deg', locus === 'sector' && other);
        this._show('locus_bands', locus === 'sector_bands');
        this._show('tso_loci_text', locus === 'tso');
        const bg = v('background_type', 'fraction');
        this._show('background_percent_of_planning', bg === 'fraction');
        this._show('background_values', bg === 'values');
        const wt = v('wtg_model', 'tb928_gfl') === 'table';
        ['wtg_admittance_table', 'wtg_table_form', 'wtg_table_unit'].forEach((id) => this._show(id, wt));
        const st = v('statcom_model', 'mmc_gfl') === 'table';
        ['statcom_admittance_table', 'statcom_table_form', 'statcom_table_unit'].forEach((id) => this._show(id, st));
    }

    /** Text areas (with optional "Load from file" and "Insert example" buttons) and the information box. */
    createCustomParameter(param) {
        this._custom = this._custom || new Map();
        if (param.kind === 'chart') {
            this._charts = this._charts || new Map();
            const box = document.createElement('div');
            box.dataset.chart = param.chart;
            if (param.chart === 'locus') {
                const bar = document.createElement('div');
                bar.style.cssText = 'display:flex;align-items:center;gap:8px;margin-bottom:4px;font-size:12px;';
                const label = document.createElement('span');
                label.style.cssText = 'min-width:150px;font-weight:600;color:#343a40;';
                const order = document.createElement('input');
                order.type = 'range';
                order.min = '2';
                order.max = '50';
                order.step = '1';
                order.value = '5';
                order.style.cssText = 'flex:1;';
                order.title = 'Harmonic order shown';
                bar.appendChild(label);
                bar.appendChild(order);
                box.appendChild(bar);
                box._order = order;
                box._orderLabel = label;
            }
            box._svg = document.createElement('div');
            box._text = document.createElement('div');
            box._text.style.cssText = CHART_TEXT;
            box.appendChild(box._svg);
            box.appendChild(box._text);
            this._charts.set(param.chart, box);
            this._custom.set(param.id, box);
            return box;
        }
        if (param.kind === 'info') {
            const box = document.createElement('div');
            Object.assign(box.style, {
                fontSize: '12px', lineHeight: '1.45', color: '#334155', background: '#f8fafc',
                border: '1px solid #e2e8f0', borderRadius: '4px', padding: '8px 10px', whiteSpace: 'pre-line'
            });
            this._custom.set(param.id, box);
            return box;
        }
        const wrap = document.createElement('div');
        const ta = document.createElement('textarea');
        ta.id = param.id;
        ta.rows = param.rows || 3;
        ta.value = param.value || '';
        ta.placeholder = param.placeholder || '';
        ta.spellcheck = false;
        Object.assign(ta.style, {
            width: '100%', padding: '6px 10px', border: '1px solid #ced4da', borderRadius: '4px', fontSize: '12px',
            fontFamily: 'Consolas, Menlo, monospace', backgroundColor: '#ffffff', boxSizing: 'border-box', resize: 'vertical'
        });
        this.inputs.set(param.id, ta);
        wrap.appendChild(ta);
        if (param.file || param.example) {
            const bar = document.createElement('div');
            bar.style.cssText = 'display:flex;gap:6px;margin-top:4px;';
            const button = (text) => {
                const b = document.createElement('button');
                b.type = 'button';
                b.textContent = text;
                b.style.cssText = 'font-size:12px;padding:3px 10px;border:1px solid #ced4da;border-radius:4px;background:#f8f9fa;cursor:pointer;';
                bar.appendChild(b);
                return b;
            };
            if (param.file) {
                const picker = document.createElement('input');
                picker.type = 'file';
                picker.accept = '.csv,.txt,.tsv,.dat';
                picker.style.display = 'none';
                bar.appendChild(picker);
                this.addEventListener(button('Load from file...'), 'click', () => picker.click());
                this.addEventListener(picker, 'change', () => {
                    const file = picker.files && picker.files[0];
                    if (!file) return;
                    if (file.size > 2 * 1024 * 1024) {
                        alert('The file is larger than 2 MB.');
                        return;
                    }
                    const reader = new FileReader();
                    reader.onload = () => { ta.value = String(reader.result || ''); ta.dispatchEvent(new Event('input', { bubbles: true })); };
                    reader.readAsText(file);
                    picker.value = '';
                });
            }
            if (param.example) {
                this.addEventListener(button('Insert example'), 'click', () => { ta.value = param.example; ta.dispatchEvent(new Event('input', { bubbles: true })); });
            }
            wrap.appendChild(bar);
        }
        return wrap;
    }

    async checkSubscriptionStatus() {
        await ensureSubscriptionFunctions();
        if (window.checkSubscriptionStatus) return window.checkSubscriptionStatus();
        if (window.SubscriptionManager?.checkSubscriptionStatus) {
            return window.SubscriptionManager.checkSubscriptionStatus();
        }
        return false;
    }
}

globalThis.HarmonicAssessmentDialog = HarmonicAssessmentDialog;
