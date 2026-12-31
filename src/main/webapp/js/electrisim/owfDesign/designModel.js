/**
 * Offshore Wind Farm Design: input data, defaults, checks before a run and the request to the server.
 * No DOM access; checked by scripts/owf-design.test.js.
 */
import { drillingText } from './drillings.js?v=e0ec425eef';
import { distanceKm, lineKey, placeTurbinesInPolygon, pointInPolygon, polylineLengthKm } from '../map/mapUtils.js?v=e6b3bcc053';

export const TURBINE = 'offshore_wind_turbine';
export const SUBSTATION = 'offshore_substation';
export const LANDFALL = 'landfall';
export const ONSHORE_SUBSTATION = 'onshore_substation';
export const GRID_POINT = 'grid_point';

/** One number of the form: [key, label, unit, default, { min, max, step, title, placeholder }]. A default of '' is optional. */
const n = (key, label, unit, value, attrs = {}) => ({ key, label, unit, value, attrs });
const pick = (key, label, value, options) => ({ key, label, value, options });
const many = (key, label, value, options, title) => ({ key, label, value, options, many: true, title });
const AC = (s) => s.export.technology !== 'hvdc';
const DC = (s) => s.export.technology !== 'ac';
/** Voltages for the labels of the busbars, as far as they are known before the design. */
const volts = (list) => { const known = list.filter((v) => v !== '').map(Number); return known.length ? ` (${known.join(' or ')} kV)` : ''; };
const EXPORT_BUSBARS = [['block', 'One busbar for every export circuit, not connected'], ['single', 'Single busbar for all export circuits'], ['double', 'Double busbar with coupler for all export circuits']];
const exportVolts = (s) => volts([...s.export.export_voltages, s.export.export_kv_other]);
const flag = (key, label, value, title) => ({ key, label, value, flag: true, title });
/** Text to paste or load; drawn by its own panel. */
const text = (key, label) => ({ key, label, value: '', text: true });

/** 27700 -> "27 700" */
const thousands = (v) => String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

/** Typical highest short-circuit current of the grid, kA (as in owf_design_electrisim.py). */
export const TYPICAL_MAX_KA = 63;

/**
 * Short-circuit power the design uses when the field is empty (as in owf_design_electrisim.py): the maximum at 63 kA, the minimum 20 % of
 * the usual breaking capacity of the grid (31.5 kA below 160 kV, 40 kA below 300 kV, 50 kA above), but at least five times the wind farm. MVA.
 */
export function typicalShortCircuit(kv, mw, top = '') {
    const level = Math.sqrt(3) * kv * (kv < 160 ? 31.5 : kv < 300 ? 40 : 50);
    const hundreds = (v) => Math.round(v / 100) * 100;
    const max = top === '' ? Math.round(Math.sqrt(3) * kv * TYPICAL_MAX_KA) : Number(top);
    return { max, min: hundreds(Math.min(max, Math.max(0.2 * level, 5 * mw))) };
}
const shortCircuit = (s, mw) => typicalShortCircuit(Number(s.grid.kv), mw, s.grid.s_sc_max_mva);
const kA = (mva, kv) => (mva / Math.sqrt(3) / kv).toFixed(1);

const COMPARE = 'compare';
const ARMOUR = [['steel', 'Galvanised steel wires (usual)'], ['stainless', 'Stainless steel wires (low losses, dearer)']];
const METALS = [[COMPARE, 'Compare both, use the cheaper one over the lifetime'], ['copper', 'Copper'], ['aluminium', 'Aluminium']];
const metal = (key, label, value) => ({ ...pick(key, label, value, METALS), metal: true });
const HARMONIC_MODELS = {
    wtg: [['tb928_gfl', 'Grid-following converter with LCL filter (CIGRE TB 928)'], ['gfm', 'Grid-forming converter (illustrative)'], ['filter_only', 'Current source behind the filter'], ['ideal', 'Ideal current source'],
        ['table', 'Admittance table of the manufacturer']],
    statcom: [['mmc_gfl', 'Modular multilevel converter, grid-following'], ['mmc_gfm', 'Modular multilevel converter, grid-forming'], ['mmc_gfl_slow', 'Modular multilevel converter, slower control'], ['ideal', 'Ideal current source'],
        ['table', 'Admittance table of the manufacturer']]
};

/** The steps of the form. Every field goes into the request under `part`. */
export const STEPS = [
    {
        id: 'turbine', title: 'Wind turbines', part: 'turbine', fields: [
            n('p_mw', 'Active power of one turbine', 'MW', 15, { min: 0.5, max: 50, title: 'Rated power. It holds for every turbine on the map' }),
            { ...n('sn_mva', 'Converter rating', 'MVA', '', { min: 0.5, max: 100, placeholder: 'from the reactive capability' }), typical: (s) => round(s.turbine.p_mw * (MVA_PER_MW[s.turbine.q_type] || 1.17), 2) },
            n('lv_kv', 'Generator voltage', 'kV', 0.69, { min: 0.3, max: 15 }),
            n('ik_pu', 'Short-circuit current', 'pu', 1.1, { min: 0, max: 6, title: 'Steady contribution of the converter to a fault, in rated currents' }),
            { ...pick('q_type', 'Reactive power capability', 'offshore_1un', [['offshore_1un', 'Offshore turbine, 15 MW class, 1·Un chart'], ['pf095', 'Power factor ±0.95 at every output'], ['frc', 'Fully rated converter, 2.5 MW class'], ['own', 'Own table']]), local: true }
        ]
    },
    {
        id: 'grid', title: 'Grid connection', part: 'grid',
        live: (s, mw) => {
            const kv = Number(s.grid.kv);
            const t = shortCircuit(s, mw);
            const value = (own, typical) => `${thousands(own === '' ? typical : own)} MVA (${kA(own === '' ? typical : own, kv)} kA${own === '' ? ', typical value' : ''})`;
            return `Short-circuit power in the design: maximum ${value(s.grid.s_sc_max_mva, t.max)}, minimum ${value(s.grid.s_sc_min_mva, t.min)}. ` +
                (s.grid.s_sc_max_mva === '' || s.grid.s_sc_min_mva === '' ? `Typical means a maximum of ${TYPICAL_MAX_KA} kA, and a minimum of 20 % of the usual breaking capacity at ${kv} kV, but at least 5 times the power of the wind farm. Enter the values of the TSO as soon as you have them.` : '');
        },
        fields: [
            n('kv', 'Grid voltage', 'kV', 400, { min: 60, max: 800 }),
            pick('frequency', 'Frequency', '50', [['50', '50 Hz'], ['60', '60 Hz']]),
            { ...n('s_sc_max_mva', 'Short-circuit power, maximum', 'MVA', '', { min: 50, max: 300000, placeholder: 'typical value', title: 'For the breaker ratings' }), typical: (s, mw) => shortCircuit(s, mw).max },
            { ...n('s_sc_min_mva', 'Short-circuit power, minimum', 'MVA', '', { min: 20, max: 300000, placeholder: 'typical value', title: 'For the voltage step, the fault ride-through and the harmonics' }), typical: (s, mw) => shortCircuit(s, mw).min },
            n('rx', 'R/X', '', 0.1, { min: 0.01, max: 2 }),
            n('x0x', 'X0/X1', '', 1, { min: 0.1, max: 10 })
        ]
    },
    {
        id: 'code', title: 'Grid code requirements', part: 'grid_code', fields: [
            pick('rvc_limits', 'Rapid voltage change: limits', 'p28_infrequent', [['p28_infrequent', 'P28 Issue 2, up to 4 events a month (10 % for 0.1 s, 6 % until 2 s)'],
                ['p28_very_infrequent', 'P28 Issue 2, 1 event in 3 months (12 % for 0.1 s, 10 % until 2 s)'], ['own', 'Own limit for the first 2 s']]),
            { ...n('rvc_max_pct', 'Rapid voltage change: largest change', '%', 5, { min: 0.5, max: 20, title: 'During the first two seconds' }), when: (s) => s.code.rvc_limits === 'own' },
            n('voltage_step_pct', 'Rapid voltage change: steady state', '%', 3, { min: 0.5, max: 10, title: 'Difference between the voltage before and after a switching operation' }),
            pick('trafo_switching', 'Energising of transformers', 'auto', [['auto', 'Controlled switching where the limits need it'], ['uncontrolled', 'Without controlled switching'], ['controlled', 'Always with controlled switching (point on wave)']]),
            n('rvc_remanence_pu', 'Remanent flux of the transformers', 'pu', 0.5, { min: 0, max: 0.9, title: '0.5 pu is the value of P28 Issue 2 where no other is known' }),
            n('frt_residual_pu', 'Fault ride-through: residual voltage', 'pu', 0, { min: 0, max: 0.9 }),
            n('frt_duration_ms', 'Fault ride-through: fault duration', 'ms', 150, { min: 20, max: 1000 })
        ]
    },
    {
        id: 'harmonics', title: 'Harmonic data and filter', part: 'harmonic', fields: [
            { ...pick('harmonic_set', 'Harmonic limits', 'iec', [['iec', 'IEC 61000-3-6'], ['pl_reg_gen', 'Poland: regulation, 110 kV or above'],
                ['pl_iriesp_220', 'Poland: TSO grid code, 220 kV or above'], ['pl_iriesp_110', 'Poland: TSO grid code, 110 kV'],
                ['ie_eirgrid', 'Ireland: EirGrid'], ['dk_tr327', 'Denmark: TR 3.2.7']]), part: 'grid_code' },
            pick('background_type', 'Background distortion of the grid', 'fraction', [['fraction', 'A fraction of the planning levels'], ['illustrative_ehv', 'Typical spectrum of a high-voltage grid'], ['values', 'Values of the TSO for every order'], ['none', 'None']]),
            n('background_percent_of_planning', 'Background', '% of the planning levels', 50, { min: 0, max: 100 }),
            text('background_values', 'Background values of the TSO'), text('emission_limits', 'Limits of the TSO for the wind farm'),
            n('emission_thd_pct', 'THD limit of the wind farm', '%', '', { min: 0.01, max: 100, placeholder: 'from the limits' }), n('planning_thd_pct', 'THD planning level', '%', '', { min: 0.01, max: 100, placeholder: 'from the limits' }),
            pick('locus_type', 'Impedance of the grid', 'sector', [['sector', 'Sector between the smallest and largest short-circuit power'], ['tso', 'Impedance loci of the TSO'], ['none', 'Short-circuit power only']]), text('tso_loci_text', 'Impedance loci of the TSO'),
            pick('wtg_model', 'Converter model of the turbines', 'tb928_gfl', HARMONIC_MODELS.wtg), text('wtg_admittance_table', 'Admittance table of the turbine'), pick('wtg_table_form', 'Columns of the turbine table', 'z_polar', [['z_polar', '|Z| and angle'], ['z_rect', 'R and X'], ['y_rect', 'G and B']]),
            pick('wtg_table_unit', 'Unit of the turbine table', 'pu', [['pu', 'per unit'], ['si', 'ohm or siemens']]), text('wtg_spectrum', 'Harmonic currents of the turbine'),
            pick('aggregation', 'Summation of the turbines', 'iec', [['iec', 'IEC 61000-3-6 summation law'], ['coherent', 'Arithmetic sum, the upper bound'], ['vector', 'Vector sum']]),
            pick('statcom_model', 'Converter model of the STATCOMs', 'mmc_gfl', HARMONIC_MODELS.statcom), text('statcom_admittance_table', 'Admittance table of the STATCOM'), pick('statcom_table_form', 'Columns of the STATCOM table', 'z_polar', [['z_polar', '|Z| and angle'], ['z_rect', 'R and X'], ['y_rect', 'G and B']]),
            pick('statcom_table_unit', 'Unit of the STATCOM table', 'pu', [['pu', 'per unit'], ['si', 'ohm or siemens']]), text('statcom_spectrum', 'Harmonic currents of the STATCOM')
        ]
    },
    {
        id: 'export', title: 'Export system: AC cables or HVDC', part: 'options',
        note: 'Choose AC cables, HVDC, or a comparison of both; HVDC can pay off for long routes. The number of AC cables follows from load flows of the wind farm at full power, with the reactive power the grid code asks for at every voltage. The cables are rated for the soil and the wind load of the step "Soil and costs". Calculate the number here first, or let the design do it.',
        fields: [
            pick('technology', 'Export technology: AC or HVDC', 'ac', [['ac', 'AC cables'], ['compare', 'Compare AC and HVDC, use the cheaper one over the lifetime'], ['hvdc', 'HVDC']]),
            { ...many('dc_voltages', 'HVDC voltage (kV)', [], [['320', '±320, up to 1400 MW per link'], ['525', '±525, up to 2000 MW per link']], 'None ticked: both are compared. ±320 kV is a symmetrical monopole, ±525 kV a bipole with metallic return'), when: DC },
            { ...n('dc_max_loss_mw', 'Largest permitted loss of power after one outage', 'MW', '', { min: 50, max: 5000, placeholder: 'not judged', title: 'From the TSO. An HVDC monopole loses its whole power, a bipole half of it' }), when: DC },
            { ...n('dc_max_link_mw', 'Largest power of an HVDC link', 'MW', '', { min: 50, max: 3000, placeholder: 'from the voltage', title: 'More power needs another link with its own converter platform' }), when: DC },
            { ...n('dc_converter_loss_pct', 'Losses of a converter at full power, without its transformer', '%', 0.8, { min: 0.1, max: 3 }), when: DC },
            { ...many('export_voltages', 'Export cable voltage (kV)', [], [['132', '132'], ['220', '220'], ['275', '275'], ['400', '400']],
                'Tick one to use it, or several to compare them. None ticked and no other voltage: 220 kV and 275 kV are compared where the grid voltage allows it. An export voltage equal to the grid voltage needs no onshore transformer.'), when: AC },
            { ...n('export_kv_other', 'Other export cable voltage', 'kV', '', { min: 60, max: 420, placeholder: 'e.g. 245', title: 'Any other nominal voltage; insulation and costs are taken between the values of the usual voltages' }), when: AC },
            { ...pick('circuits_rule', 'Export cables per offshore substation', 'needed', [['needed', 'As many as the power needs (calculated)'], [COMPARE, 'The calculated number, one more and two more: the cheapest over the lifetime'], ['own', 'A number I choose']]), when: AC },
            { ...many('circuits_per_station', 'Export cables per offshore substation', [], ['1', '2', '3', '4', '5', '6', '7', '8'].map((v) => [v, v]), 'Several numbers are compared by lifetime cost'), when: (s) => AC(s) && s.export.circuits_rule === 'own' },
            metal('sea_materials', 'Conductor of the submarine cable', COMPARE),
            metal('landfall_materials', 'Conductor at the landfall', COMPARE),
            { ...pick('sea_armour', 'Armour of the submarine export cables', 'steel', ARMOUR), when: AC, title: 'Magnetic steel wires add losses, so the cable carries 15 to 25 % less than with stainless steel' },
            { ...pick('landfall_form', 'Cables in the landfall drilling', 'three_core', [['three_core', 'One three-core cable per circuit, in one duct'], ['single_core', 'Three single-core cables per circuit, each in its own duct']]), when: AC,
                title: 'A deep landfall often limits the whole cable. Single-core cables in three ducts carry far more. They need three drillings for each circuit and a joint to the three-core cable at the sea end' },
            { ...pick('landfall_armour', 'Armour at the landfall', 'steel', ARMOUR), when: (s) => AC(s) && s.export.landfall_form !== 'single_core', title: 'Stainless steel in this section only is another way to more current at a deep landfall' },
            { ...pick('land_line', 'Landfall to onshore substation', 'cable', [['cable', 'Cable in the ground'], ['overhead', 'Overhead line']]), when: AC },
            pick('grid_line', 'Onshore substation to grid connection', 'cable', [['cable', 'Cable in the ground'], ['overhead', 'Overhead line']]),
            { ...metal('land_materials', 'Conductor of the land cable', COMPARE), when: (s) => s.export.land_line !== 'overhead' || s.export.grid_line !== 'overhead' || !AC(s) },
            pick('export_sections', 'Different cross-sections of the export cables, at most', '3', [['1', '1: the same at sea, at the landfall and on land'], ['2', '2'], ['3', '3: each place its own']])
        ]
    },
    {
        id: 'options', title: 'Offshore substations and array cables', part: 'options', fields: [
            { ...pick('station_mode', 'Offshore substations', 'map', [['map', 'Where I place them on the map'], ['design', 'Number and places chosen by the design']]), local: true },
            { ...many('substations', 'Number of offshore substations to compare', [], ['1', '2', '3', '4'].map((v) => [v, v]), 'None ticked: from the power of the wind farm, one up to 900 MW, one and two up to 1600 MW, two and three above'), when: (s) => s.options.station_mode === 'design', auto: 'from the power of the wind farm' },
            many('array_voltages', 'Array voltage (kV)', ['66'], [['33', '33'], ['66', '66'], ['132', '132']]),
            pick('interlink', 'Interlink between offshore substations', 'auto', [['auto', 'Compare both voltages, add the better if it pays'], ['array', 'At the array voltage'], ['export', 'At the export voltage'], ['none', 'None']]),
            { ...pick('turbine_q', 'The wind turbines compensate the export cables with their reactive power', 'cost', [['cost', 'Decided by the design, by lifetime cost'], ['compensate', 'Yes, as much as they can; reactors take the rest'],
                ['none', 'No, they run at power factor 1']]), when: AC },
            { ...pick('offshore_reactor', 'Shunt reactors on the offshore substation', 'auto', [['auto', 'Where the cable needs them'], ['half', 'Always, for half of the cable charging'], ['none', 'None, all onshore']]), when: AC },
            pick('topology', 'Array cables', 'radial', [['radial', 'Radial strings'], ['branched', 'Branched strings'], ['ringed', 'Rings']]),
            n('max_turbines_per_string', 'Turbines per string, at most', '', '', { min: 1, max: 50, step: 1, placeholder: 'as many as the cable carries', title: 'A string never gets more turbines than this, also where the cable would carry more. For rings: turbines of the whole ring' }),
            metal('array_material', 'Conductor of the array cables', 'aluminium'),
            pick('array_sections', 'Different cross-sections of the array cables, at most', '3', [['1', '1'], ['2', '2'], ['3', '3'], ['4', '4'], ['5', '5']])
        ]
    },
    {
        id: 'switchgear', title: 'Busbars and auxiliary supply', part: 'switchgear',
        note: 'The diagram, the single line diagram for the report, the costs and the reliability study follow the busbars. At the export voltage every circuit can have its own busbar, or all circuits of a substation share one: they then feed a fault together, which needs stronger switchgear. The earthing transformers give the array busbars an earth-fault current (the main transformers have a delta winding there) and supply the platform.',
        fields: [
            { ...pick('offshore_busbar', 'Offshore substation: busbars on the array side', 'single', [['single', 'Single busbar'], ['double', 'Double busbar with coupler']]), suffix: (s) => volts(s.options.array_voltages) },
            { ...pick('offshore_export_busbar', 'Offshore substation: busbars on the export side', 'block', EXPORT_BUSBARS), when: AC, suffix: exportVolts },
            { ...pick('onshore_export_busbar', 'Onshore substation: busbars on the export side', 'block', EXPORT_BUSBARS), when: AC, suffix: exportVolts },
            { ...pick('onshore_busbar', 'Onshore substation: busbars on the grid side', 'double', [['single', 'Single busbar'], ['double', 'Double busbar with coupler']]), suffix: (s) => volts([s.grid.kv]) },
            { ...pick('mode', 'Earthing and auxiliary transformers offshore', 'combined', [['combined', 'One at every array busbar'], ['none', 'Not included']]), part: 'auxiliary' },
            { ...n('load_mw', 'Auxiliary load of an offshore substation', 'MW', 0.8, { min: 0.01, max: 20, title: 'Every transformer is rated for all of it' }), part: 'auxiliary' },
            { ...n('earth_fault_ka', 'Earth-fault current of an earthing transformer', 'kA', 1, { min: 0.1, max: 10 }), part: 'auxiliary' }
        ]
    },
    {
        id: 'control', title: 'Plant control', part: 'control',
        note: 'The controllers are part of the network diagram, ready for the load flow and the grid code studies. The Plant Supervisory Controller leads the STATCOMs together to one target at the grid connection point. A Park Controller leads the turbines behind each offshore export busbar. ' +
            'In a design without STATCOMs one Park Controller for all turbines takes over the target at the grid connection point. The design checks the target with load flows of the full network. In an HVDC design the converter on land does this work, and no controller is added.',
        fields: [
            { ...flag('psc', 'Plant Supervisory Controller for the STATCOMs', true), when: AC },
            { ...pick('psc_mode', 'Target at the grid connection point', 'Q', [['Q', 'Constant reactive power'], ['V_droop', 'Voltage with Q-V droop'], ['cosphi', 'Constant power factor'], ['QP_max', 'Upper edge of the P-Q requirement'], ['QP_min', 'Lower edge of the P-Q requirement']]), when: AC, redraw: true },
            { ...n('psc_q_mvar', 'Reactive power', 'Mvar', 0, { min: -2000, max: 2000, title: 'Above zero is supplied to the grid' }), when: (s) => AC(s) && s.control.psc_mode === 'Q' },
            { ...n('psc_vm_pu', 'Voltage set point', 'pu', 1, { min: 0.85, max: 1.15 }), when: (s) => AC(s) && s.control.psc_mode === 'V_droop' },
            { ...n('psc_droop_pct', 'Droop', '%', 4, { min: 0.5, max: 20, title: 'Voltage change at which the plant gives its whole reactive power' }), when: (s) => AC(s) && s.control.psc_mode === 'V_droop' },
            { ...n('psc_cos_phi', 'Power factor', '', 1, { min: 0.5, max: 1 }), when: (s) => AC(s) && s.control.psc_mode === 'cosphi' },
            { ...pick('psc_excitation', 'Direction', 'Overexcited', [['Overexcited', 'Supplies reactive power'], ['Underexcited', 'Absorbs reactive power']]), when: (s) => AC(s) && s.control.psc_mode === 'cosphi' },
            { ...flag('park', 'Park Controllers for the turbines', true), when: AC, redraw: true },
            { ...pick('park_mode', 'Task of the Park Controllers', 'design', [['design', 'The reactive power of the design: power factor 1, or the compensation of the export cables'], ['Q', 'Constant reactive power'], ['V', 'Constant voltage of the offshore busbar']]), when: (s) => AC(s) && s.control.park, redraw: true },
            { ...n('park_q_mvar', 'Reactive power of the turbines of one export circuit', 'Mvar', 0, { min: -1000, max: 1000, title: 'Measured where the transformers feed the offshore export busbar' }), when: (s) => AC(s) && s.control.park && s.control.park_mode === 'Q' },
            { ...n('park_vm_pu', 'Voltage of the offshore export busbar', 'pu', 1, { min: 0.9, max: 1.1 }), when: (s) => AC(s) && s.control.park && s.control.park_mode === 'V' }
        ]
    },
    {
        id: 'limits', title: 'Design margins', part: 'options', open: false, fields: [
            n('max_cable_loading_pct', 'Export cable loading, at most', '%', 97, { min: 50, max: 100 }),
            n('array_rating_factor', 'Array cable rating factor', '', 0.9, { min: 0.3, max: 1.2, title: 'For J-tubes, crossings and closer spacing near the substation' }),
            { ...n('max_turbine_q_pct', 'Reactive power used from the turbines, at most', '% of their capability', 100, { min: 0, max: 100 }), when: (s) => AC(s) && s.options.turbine_q !== 'none' },
            { ...n('statcom_margin_pct', 'STATCOM margin', '%', 5, { min: 0, max: 100 }), when: AC },
            { ...n('statcom_min_mvar', 'Smallest STATCOM per circuit', 'Mvar', 0, { min: 0, max: 500 }), when: AC },
            n('min_grid_circuits', 'Grid connection circuits, at least', '', 1, { min: 1, max: 6, step: 1 }),
            n('length_allowance_pct', 'Cable length allowance', '%', 3, { min: 0, max: 50 }),
            n('landfall_km', 'Length of the landfall drilling', 'km', 1, { min: 0, max: 5 }),
            pick('harmonic_filter', 'Harmonic filter', 'auto', [['auto', 'Add when the study needs one'], ['none', 'Do not add one']]),
            n('filter_compensation_pct', 'Shunt reactor of the harmonic filter', '% of its Mvar', 100, { min: 0, max: 120, title: 'Takes up the reactive power of the filter capacitors at 50 or 60 Hz; switched together with the filter' })
        ]
    },
    {
        id: 'cable_load', title: 'Cable loading over time', part: 'cable_load',
        note: 'The wind farm does not load its cables continuously, and the soil takes weeks to warm up. The ratings follow IEC 60287 for the soil above, raised for this load with the transient method of IEC 60853-2. ' +
            'The charging current counts as constant.',
        fields: [
            pick('profile', 'Load', 'tb610_worst_case', [['tb610_worst_case', 'CIGRE TB 610: worst case wind load event'], ['tb610_two_cases', 'CIGRE TB 610: 100 h full load after 0.8 pu or 0.5 pu'],
                ['custom', 'Own load event'], ['series', 'Hourly production from a file'], ['continuous', 'Continuous full load (IEC 60287)']])
        ]
    },
    {
        id: 'environment', title: 'Cable laying conditions and soil', part: 'environment', fields: [
            n('sea_depth_m', 'Seabed: burial depth', 'm', 1, { min: 0.1, max: 20 }),
            n('sea_rho', 'Seabed: thermal resistivity', 'K·m/W', 0.7, { min: 0.1, max: 5 }),
            n('sea_temp_c', 'Seabed: temperature', '°C', 15, { min: -5, max: 40 }),
            n('landfall_depth_m', 'Landfall: depth', 'm', 5, { min: 0.5, max: 50 }),
            n('landfall_rho', 'Landfall: thermal resistivity', 'K·m/W', 0.7, { min: 0.1, max: 5 }),
            n('landfall_temp_c', 'Landfall: temperature', '°C', 15, { min: -5, max: 40 }),
            n('landfall_spacing_m', 'Landfall: distance between ducts', 'm', 10, { min: 0.5, max: 200 }),
            n('land_depth_m', 'Land: burial depth', 'm', 1.3, { min: 0.3, max: 20 }),
            n('land_rho', 'Land: thermal resistivity', 'K·m/W', 1, { min: 0.1, max: 5 }),
            n('land_temp_c', 'Land: temperature', '°C', 20, { min: -5, max: 45 }),
            n('land_circuit_spacing_m', 'Land: distance between circuits', 'm', 5, { min: 0.5, max: 100 })
        ]
    },
    {
        id: 'economics', title: 'Wind and economics', part: 'economics', open: false, fields: [
            { ...n('mean_ms', 'Mean wind speed at hub height', 'm/s', 9.5, { min: 3, max: 15 }), part: 'wind' },
            { ...n('k', 'Weibull shape factor', '', 2.2, { min: 1, max: 5 }), part: 'wind' },
            { ...n('other_losses_pct', 'Wake and availability losses', '%', 12, { min: 0, max: 60 }), part: 'wind' },
            n('price_eur_mwh', 'Energy price', 'EUR/MWh', 75, { min: 0, max: 1000 }),
            n('discount_pct', 'Discount rate', '%', 6, { min: 0, max: 30 }),
            n('years', 'Lifetime', 'years', 30, { min: 1, max: 60, step: 1 }),
            n('opex_pct', 'Operation and maintenance per year', '% of investment', 1.5, { min: 0, max: 20 })
        ]
    },
    {
        id: 'costs', title: 'Unit costs', part: 'costs', open: false,
        note: 'In thousand EUR at the price level of 2025. The defaults come from public sources: unit investment costs of the European energy regulators (ACER), audited costs of British export systems (Ofgem) and published contracts. The documentation names the source of each. With them the investment of two AC projects comes out within 12 %; HVDC prices doubled in recent years, and the values lie between those of an older and the present contracts. Replace them with quotations before you use the amounts.',
        fields: [
            n('array_base', 'Array cable, per km', 'k€', 130), n('array_per_mm2_al', 'Array cable, per km and mm² Al', 'k€', 0.45),
            n('array_per_mm2_cu', 'Array cable, per km and mm² Cu', 'k€', 0.7), n('array_install', 'Array cable laying, per km', 'k€', 500),
            n('array_132_factor', 'Factor for 132 kV array cable', '', 1.35),
            n('sea_base_132', 'Submarine cable 132 kV, per km', 'k€', 560), n('sea_base_220', 'Submarine cable 220 kV, per km', 'k€', 700),
            n('sea_base_275', 'Submarine cable 275 kV, per km', 'k€', 800), n('sea_per_mm2_al', 'Submarine cable, per km and mm² Al', 'k€', 0.25),
            n('sea_per_mm2_cu', 'Submarine cable, per km and mm² Cu', 'k€', 0.5), n('sea_install', 'Submarine cable laying, per km', 'k€', 600),
            n('landfall_per_circuit', 'Landfall drilling, per duct', 'k€', 7500), n('sea_stainless_extra', 'Stainless steel armour of an export cable, extra per km', 'k€', 100),
            n('land_base_132', 'Land cable 132 kV, per km', 'k€', 200), n('land_base_220', 'Land cable 220 kV, per km', 'k€', 300),
            n('land_base_275', 'Land cable 275 kV, per km', 'k€', 360), n('land_base_400', 'Land cable 400 kV, per km', 'k€', 1000),
            n('land_per_mm2_al', 'Land cable, per km and mm² Al', 'k€', 0.15), n('land_per_mm2_cu', 'Land cable, per km and mm² Cu', 'k€', 0.4),
            n('land_install', 'Land cable laying, per km', 'k€', 1300),
            n('ohl_base_132', 'Overhead line 132 kV, per km and circuit', 'k€', 200), n('ohl_base_220', 'Overhead line 220 kV, per km and circuit', 'k€', 300),
            n('ohl_base_275', 'Overhead line 275 kV, per km and circuit', 'k€', 380), n('ohl_base_400', 'Overhead line 400 kV, per km and circuit', 'k€', 500),
            n('ohl_per_mm2', 'Overhead line, per km and mm² of a phase', 'k€', 0.2), n('ohl_transition', 'Change from cable to overhead line, per circuit', 'k€', 800),
            n('trafo_fixed', 'Transformer, each', 'k€', 1000), n('trafo_per_mva', 'Transformer, per MVA', 'k€', 12),
            n('offshore_factor', 'Factor for offshore equipment', '', 1.3),
            n('reactor_fixed', 'Shunt reactor, each', 'k€', 800), n('reactor_per_mvar', 'Shunt reactor, per Mvar', 'k€', 18),
            n('dc_sea_base_320', 'DC submarine cable ±320 kV, per km of one cable', 'k€', 250), n('dc_sea_base_525', 'DC submarine cable ±525 kV, per km of one cable', 'k€', 370),
            n('dc_sea_per_mm2_al', 'DC submarine cable, per km and mm² Al', 'k€', 0.07), n('dc_sea_per_mm2_cu', 'DC submarine cable, per km and mm² Cu', 'k€', 0.15),
            n('dc_land_base_320', 'DC land cable ±320 kV, per km of one cable', 'k€', 400), n('dc_land_base_525', 'DC land cable ±525 kV, per km of one cable', 'k€', 500),
            n('dc_land_per_mm2_al', 'DC land cable, per km and mm² Al', 'k€', 0.05), n('dc_land_per_mm2_cu', 'DC land cable, per km and mm² Cu', 'k€', 0.13), n('dc_return_factor', 'Metallic return, factor to a pole cable', '', 0.5),
            n('dc_converter_on_per_mw', 'HVDC converter on land, per MVA', 'k€', 190), n('dc_converter_off_per_mw', 'HVDC converter at sea, per MW', 'k€', 225),
            n('dc_platform_fixed', 'Converter platform, each', 'k€', 120000), n('dc_platform_per_mw', 'Converter platform, per MW', 'k€', 190),
            n('statcom_fixed', 'STATCOM, each', 'k€', 5000), n('statcom_per_mvar', 'STATCOM, per Mvar', 'k€', 75),
            n('filter_fixed', 'Harmonic filter, each', 'k€', 1000), n('filter_per_mvar', 'Harmonic filter, per Mvar', 'k€', 25),
            n('bay_66', 'Switchgear bay 66 kV', 'k€', 400), n('bay_132', 'Switchgear bay 132 kV', 'k€', 900),
            n('bay_220', 'Switchgear bay 220 kV', 'k€', 1500), n('bay_275', 'Switchgear bay 275 kV', 'k€', 1900), n('bay_400', 'Switchgear bay 400 kV', 'k€', 2300),
            n('aux_trafo', 'Earthing and auxiliary transformer, each', 'k€', 450), n('double_busbar_factor', 'Factor for the bays of a double busbar', '', 1.25),
            n('platform_fixed', 'Offshore platform, each', 'k€', 60000), n('platform_per_mw', 'Offshore platform, per MW', 'k€', 155),
            n('onshore_station_fixed', 'Onshore substation, each', 'k€', 15000), n('onshore_station_per_mw', 'Onshore substation, per MW', 'k€', 20)
        ].map((f) => ({ ...f, attrs: { min: 0, ...f.attrs } }))
    },
    {
        id: 'checks', title: 'Studies to run', part: 'checks', fields: [
            flag('pq', 'P-Q capability', true), flag('uq', 'U-Q capability', true),
            flag('detail', 'Detailed P-Q and U-Q results', false, 'More operating points in the P-Q study, and every load flow of both studies kept: the results then open in the windows of the P-Q and U-Q grid code studies, with their charts and exports'),
            flag('short_circuit', 'Short circuit (IEC 60909)', true),
            flag('stability', 'Fault ride-through', true), flag('harmonics', 'Harmonics and filter', true),
            flag('availability', 'Reliability: availability of the export system', false, 'Failure rates and repair times of every device, and a load flow with each of them out of service')
        ]
    },
    {
        id: 'reliability', title: 'Reliability data', part: 'reliability', open: false,
        note: 'For the reliability study, and for the energy that is not exported in the cost comparison (failure data only).',
        fields: [
            { ...pick('failure_data', 'Failure data', 'tso', [['tso', 'TSO reference values'], ['cigre', 'CIGRE'], ['lowest', 'Lowest of both']]), part: 'options' },
            { ...n('connection_mw', 'Connection capacity', 'MW', '', { min: 1, max: 20000, placeholder: 'installed power' }), typical: (s, mw) => mw || '' },
            pick('cdf_basis', 'An outage counts against', 'capability', [['capability', 'What the export system can carry'], ['connection', 'The connection capacity']])
        ]
    }
];

// ---- order of the work ------------------------------------------------------------------------------------------------------

/** The steps of the window. */
export const PHASES = [
    { id: 'site', name: 'Site', title: 'Wind farm, offshore substations, landfall, onshore substation and grid connection point on the map' },
    { id: 'grid', name: 'Grid', title: 'Grid connection and the requirements of the grid code' },
    { id: 'routes', name: 'Cable routes', title: 'Corridors at sea, routes and plots on land, drillings and lengths' },
    { id: 'system', name: 'Electrical system', title: 'Array cables, AC or HVDC export, interlinks, reactive power, busbars and plant control' },
    { id: 'basis', name: 'Soil and costs', title: 'Laying conditions and load of the cables, wind, prices and unit costs' },
    { id: 'studies', name: 'Studies', title: 'Choose the studies, give their data and start the design' },
    { id: 'results', name: 'Results', title: 'The design, its studies, further analyses and changes' },
    { id: 'report', name: 'Report', title: 'Word and Excel report, drawings, network diagram and PowerFactory model' }
];

/**
 * The groups of the form in the order of the work. fields: 'step.key', or 'step.*' for all fields of a step that no other group shows.
 * The place of a value in the settings does not depend on it.
 */
export const SECTIONS = [
    { id: 'site', phase: 'site', title: 'Site', fields: [] },
    { id: 'turbine', phase: 'site', title: 'Wind turbines', fields: ['turbine.*'] },
    { id: 'stations', phase: 'site', title: 'Offshore substations', fields: ['options.station_mode', 'options.substations'] },
    { id: 'grid', phase: 'grid', title: 'Grid connection', fields: ['grid.*'] },
    { id: 'code', phase: 'grid', title: 'Grid code requirements', fields: ['code.*'] },
    { id: 'lengths', phase: 'routes', title: 'Lengths', fields: ['limits.landfall_km', 'limits.length_allowance_pct'],
        note: 'The lengths follow from the routes on the map. Known lengths, entered here, replace them for each circuit.' },
    { id: 'array', phase: 'system', title: 'Array cables', fields: ['options.array_voltages', 'options.topology', 'options.max_turbines_per_string', 'options.array_material', 'options.array_sections', 'limits.array_rating_factor'] },
    { id: 'export', phase: 'system', title: 'Export system: AC cables or HVDC', fields: ['export.*', 'limits.min_grid_circuits'] },
    { id: 'interlinks', phase: 'system', title: 'Interlinks between offshore substations', fields: ['options.interlink'],
        note: 'An interlink joins two offshore substations. After a failure of an export cable or a transformer the other substation takes over a part of the power. It is open in normal operation.' },
    { id: 'reactive', phase: 'system', title: 'Reactive power compensation', fields: ['options.turbine_q', 'limits.max_turbine_q_pct', 'options.offshore_reactor', 'limits.statcom_margin_pct', 'limits.statcom_min_mvar'],
        note: 'The export cables supply reactive power, their charging, and the grid code asks for a range of it at the connection point. Wind turbines, shunt reactors and STATCOMs share this work. The design sizes the reactors and STATCOMs.' },
    { id: 'switchgear', phase: 'system', title: 'Busbars and auxiliary supply', fields: ['switchgear.*'] },
    { id: 'control', phase: 'system', title: 'Plant control', fields: ['control.*'] },
    { id: 'environment', phase: 'basis', title: 'Cable laying conditions and soil', fields: ['environment.*'] },
    { id: 'cable_load', phase: 'basis', title: 'Cable loading over time', fields: ['cable_load.*', 'limits.max_cable_loading_pct'] },
    { id: 'economics', phase: 'basis', title: 'Wind and economics', fields: ['economics.*'] },
    { id: 'costs', phase: 'basis', title: 'Unit costs', fields: ['costs.*'] },
    { id: 'checks', phase: 'studies', title: 'Studies to run', fields: ['checks.*'] },
    { id: 'harmonics', phase: 'studies', title: 'Harmonic data and filter', fields: ['harmonics.*', 'limits.harmonic_filter', 'limits.filter_compensation_pct'] },
    { id: 'reliability', phase: 'studies', title: 'Reliability data', fields: ['reliability.*'] }
];

/** The fields of a group: [[step, field]]. */
export function sectionFields(section) {
    const named = new Set(SECTIONS.flatMap((x) => x.fields));
    return section.fields.flatMap((name) => {
        const [id, key] = name.split('.');
        const step = STEPS.find((x) => x.id === id);
        return step.fields.filter((f) => (key === '*' ? !named.has(`${id}.${f.key}`) : f.key === key)).map((f) => [step, f]);
    });
}

/** The group that shows a field, for texts that send the user there. */
export const sectionOf = (stepId, key) => SECTIONS.find((x) => x.fields.includes(`${stepId}.${key}`)) || SECTIONS.find((x) => x.fields.includes(`${stepId}.*`));

export const CUSTOM = 'custom_manual';

/** Layout of the onshore substation (onshore/station.js): switchgear 'air', 'gas' or 'auto' (air-insulated where it fits), arrangement, bay widths, and what the user moved. It is not part of the request. */
export const STATION_DEFAULTS = {
    main: 'auto', export: 'auto', arrangement: 'auto', bay_main: '', bay_export: '', ring_road: true, setback: 5, planting: false, access: 'auto', quiet: false, noise_limit: 40, place: null, moves: {}
};

/** Default values of every field: { stepId: { key: value } }, and the tables of the grid code. */
export function defaultSettings() {
    const out = {};
    STEPS.forEach((s) => { out[s.id] = Object.fromEntries(s.fields.map((f) => [f.key, Array.isArray(f.value) ? [...f.value] : f.value])); });
    Object.assign(out.code, { template: 'entsoe_ppm_inner', uq_template: 'entsoe_ppm_uq_inner', pq: [], uq: [] });
    out.turbine.q_curve = [];
    Object.assign(out.cable_load, { preload_pu: 0.7, steps: [[0.83, 1000], [0.95, 120], [1, 80]], series: [], series_name: 'no file' });
    out.options.interlink_pairs = [];      // ids of two offshore substations each; empty: the shortest connection of all
    out.lengths = { sea_km: '', land_km: '', grid_km: '' };
    out.station = { ...STATION_DEFAULTS, moves: {} };
    return out;
}

/** Settings saved by an earlier version in today's form. */
function renewed(old) {
    const saved = JSON.parse(JSON.stringify(old));
    const { options: o = {}, code = {}, turbine = {} } = saved;
    const { max_turbines_per_string: most } = saved.limits || {};       // was among the design margins
    if (most !== undefined && most !== '' && o.max_turbines_per_string === undefined) saved.options = { ...o, max_turbines_per_string: most };
    if (code.harmonic_set && !saved.harmonics) saved.harmonics = { harmonic_set: code.harmonic_set };
    if (!saved.export) {
        saved.export = Object.fromEntries(['export_voltages', 'export_kv_other', 'circuits_per_station', 'sea_materials', 'landfall_materials', 'land_materials'].filter((k) => k in o).map((k) => [k, o[k]]));
        if (saved.export.circuits_per_station?.length) saved.export.circuits_rule = 'own';
        if (o.substations?.length) o.station_mode = 'design';
    }
    ['sea_materials', 'landfall_materials', 'land_materials'].forEach((k) => {
        const v = saved.export[k];
        if (Array.isArray(v)) saved.export[k] = v.length === 1 ? v[0] : COMPARE;
    });
    if (turbine.q_curve?.length > 1 && !turbine.q_type) turbine.q_type = 'own';
    return saved;
}

/** Saved settings on top of the defaults; unknown keys and values of the wrong kind are dropped. */
export function mergeSettings(old) {
    const out = defaultSettings();
    if (!old || typeof old !== 'object') return out;
    const saved = renewed(old);
    const isText = (id, key) => !!STEPS.find((s) => s.id === id)?.fields.find((f) => f.key === key)?.text;
    Object.keys(out).forEach((id) => {
        Object.keys(out[id]).forEach((key) => {
            const v = saved[id]?.[key];
            const base = out[id][key];
            if (v === undefined || v === null || Array.isArray(v) !== Array.isArray(base)) return;
            if (base === null) { if (typeof v === 'object') out[id][key] = v; } else if (typeof base === 'number' ? (typeof v === 'number' && Number.isFinite(v)) : base === '' ? (v === '' || (isText(id, key) ? typeof v === 'string' : Number.isFinite(Number(v)))) : typeof v === typeof base) out[id][key] = v;
        });
    });
    return out;
}

const round = (v, d = 7) => Number(Number(v).toFixed(d));
const point = (node) => ({ id: node.id, name: node.name, lat: round(node.lat), lng: round(node.lng) });
const ring = (shape) => ({ name: shape.name, coords: shape.coords.map(([a, b]) => [round(a), round(b)]) });
const of = (data, type) => (data.nodes || []).filter((x) => x.type === type);

export function siteSummary(data) {
    const one = (type) => of(data, type)[0] || null;
    return {
        turbines: of(data, TURBINE), substations: of(data, SUBSTATION), landfall: one(LANDFALL),
        onshore: one(ONSHORE_SUBSTATION), grid: one(GRID_POINT)
    };
}

/** The interlinks the user ticked, as far as their substations are still on the map. */
export function interlinkPairs(settings, substations) {
    if (settings.options.station_mode === 'design' || settings.options.interlink === 'none') return [];
    const ids = new Set(substations.map((x) => x.id));
    return (settings.options.interlink_pairs || []).filter((p) => Array.isArray(p) && p.length === 2 && p.every((id) => ids.has(id)));
}

/** Interlinks as they are planned before a design: [{ a, b, coords, km, own }]; the user's choice or drawing, otherwise the shortest tree. */
export function plannedInterlinks(data, settings) {
    const { substations } = siteSummary(data);
    if (substations.length < 2 || settings.options.station_mode === 'design' || settings.options.interlink === 'none' || settings.export.technology === 'hvdc') return [];
    const km = (a, b) => distanceKm(a.lat, a.lng, b.lat, b.lng);
    const nearest = ([lat, lng]) => substations.reduce((x, y) => (km(y, { lat, lng }) < km(x, { lat, lng }) ? y : x));
    const drawn = (data.corridors || []).filter((c) => c.kind === 'line' && c.use === 'interlink').map((c) => ({ a: nearest(c.coords[0]), b: nearest(c.coords[c.coords.length - 1]), line: c })).filter((x) => x.a !== x.b);
    const at = new Map(substations.map((x) => [x.id, x]));
    let pairs = interlinkPairs(settings, substations).map(([a, b]) => [at.get(a), at.get(b)]);
    if (!pairs.length) pairs = drawn.map((x) => [x.a, x.b]);
    if (!pairs.length) {
        const joined = [substations[0]];
        while (joined.length < substations.length) {
            const rest = substations.filter((x) => !joined.includes(x));
            const best = joined.flatMap((a) => rest.map((b) => [a, b])).reduce((x, y) => (km(...y) < km(...x) ? y : x));
            pairs.push(best);
            joined.push(best[1]);
        }
    }
    return pairs.map(([a, b]) => {
        const own = drawn.find((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a));
        const coords = own ? own.line.coords : [[a.lat, a.lng], [b.lat, b.lng]];
        return { a, b, coords, km: polylineLengthKm(coords), own: !!own };
    });
}

/** The plot the onshore substation was placed on, as long as it still stands there. */
export const sitePlot = (node) => (node?.plot?.outline?.length > 2 && pointInPolygon(node.lat, node.lng, node.plot.outline) ? node.plot : null);

/** Does a proposed cable route still end at the elements it was made for? Lines drawn by the user always fit. */
export function routeFits(c, s) {
    if (!c.auto) return true;
    const near = (p, q) => !!q && distanceKm(p[0], p[1], q.lat, q.lng) < 0.05;
    const [first, last] = [c.coords[0], c.coords[c.coords.length - 1]];
    if (c.use === 'sea') return near(first, s.substations.find((x) => x.id === c.station)) && near(last, s.landfall || s.onshore);
    return c.use === 'land' ? near(first, s.landfall) && near(last, s.onshore) : near(first, s.onshore) && near(last, s.grid);
}

/**
 * What is still missing or looks wrong, in plain words: { errors: [], notes: [], at: [] }. at: the step of the window where each error is put right.
 */
export function checkInputs(data, settings) {
    const s = siteSummary(data);
    const errors = [];
    const at = [];
    const notes = [];
    const bad = (phase, text) => { errors.push(text); at.push(phase); };
    const far = (a, b) => distanceKm(a.lat, a.lng, b.lat, b.lng);
    if (s.turbines.length < 4) bad('site', 'Place at least four turbines: draw a wind farm area and fill it, or import positions.');
    const curve = settings.turbine.q_curve;
    if (settings.turbine.q_type === 'own' && (curve.length < 2 || curve.some((r) => r.some((v) => !Number.isFinite(v)) || r[1] > r[2]))) {
        bad('site', 'The reactive capability of the turbine needs at least two complete rows with Q min below Q max.');
    }
    const lengths = settings.lengths.sea_km !== '';
    const byDesign = settings.options.station_mode === 'design';
    if (!s.substations.length && !byDesign) bad('site', 'Place the offshore substation on the map.');
    if (!s.onshore && !lengths) bad('site', 'Place the onshore substation on the map.');
    if (!s.grid && !lengths) bad('site', 'Place the grid connection point on the map, or enter the cable lengths in the step "Cable routes".');
    if (s.turbines.length && s.grid && far(s.turbines[0], s.grid) > 400) bad('site', 'The grid connection point is more than 400 km from the turbines.');
    if (!s.landfall && s.grid) notes.push('No landfall: the submarine cable runs up to the onshore end.');
    if (byDesign) notes.push(s.substations.length ? 'The design places the offshore substations. Those on the map are not used.' : 'Offshore substations are placed by the design.');
    if ((data.corridors || []).some((c) => !routeFits(c, s))) notes.push('A proposed cable route no longer fits the places and is not used. Propose the routes again, or the design takes the shortest way.');
    const { s_sc_max_mva: top, s_sc_min_mva: low } = settings.grid;
    if (top !== '' && low !== '' && Number(low) > Number(top)) bad('grid', 'The minimum short-circuit power is above the maximum.');
    if (settings.code.pq.length < 2) bad('grid', 'The P-Q requirement needs at least two rows. Choose a grid code under "Grid code requirements".');
    if (settings.code.uq.length < 2) bad('grid', 'The U-Q requirement needs at least two rows. Choose a grid code under "Grid code requirements".');
    [['pq', 'P-Q'], ['uq', 'U-Q']].forEach(([key, name]) => {
        if (settings.code[key].some((r) => r.slice(1).some((v) => !Number.isFinite(v)) || !Number.isFinite(r[0]))) bad('grid', `The ${name} requirement has an empty cell.`);
        else if (settings.code[key].some((r) => r[1] > r[2])) bad('grid', `The ${name} requirement has Q min above Q max.`);
    });
    if (!settings.options.array_voltages.length) bad('system', 'Tick at least one array voltage.');
    const kv = Number(settings.grid.kv);
    const wanted = [...settings.export.export_voltages, settings.export.export_kv_other].filter((v) => v !== '');
    if (wanted.length && wanted.every((v) => Number(v) > kv * 1.06)) bad('system', 'Every chosen export voltage is above the grid voltage.');
    if (settings.export.circuits_rule === 'own' && !settings.export.circuits_per_station.length) bad('system', 'Tick the number of export cables per offshore substation, or let it be calculated.');
    if (AC(settings) && settings.options.turbine_q === 'compensate' && Number(settings.limits.max_turbine_q_pct) < 1) bad('system', 'The turbines cannot compensate the export cables with 0 % of their reactive power. Raise the largest share under "Reactive power compensation".');
    const load = settings.cable_load;
    if (load.profile === 'series' && load.series.length < 168) bad('basis', 'Load a file with at least 168 hourly values under "Cable loading over time".');
    if (load.profile === 'custom' && !(load.steps.length && load.steps.every((r) => r[0] >= 0 && r[0] <= 1 && r[1] > 0) && load.steps.some((r) => r[0] > 0.999))) {
        bad('basis', 'The load event needs steps between 0 and 1 pu with a duration, and at least one at 1 pu.');
    }
    const h = settings.harmonics;
    if (settings.checks.harmonics) {
        [['background_type', 'values', 'background_values', 'the background values of the TSO'], ['locus_type', 'tso', 'tso_loci_text', 'the impedance loci of the TSO'], ['wtg_model', 'table', 'wtg_admittance_table', 'the admittance table of the turbine'],
            ['statcom_model', 'table', 'statcom_admittance_table', 'the admittance table of the STATCOM']].forEach(([key, value, field, name]) => {
            if (h[key] === value && !h[field].trim()) bad('studies', `Enter ${name} under "Harmonic data and filter", or choose another option there.`);
        });
    }
    return { errors, notes, at };
}

/** Converter rating that goes with a reactive capability, MVA per MW (as in turbineCapability.js). */
export const MVA_PER_MW = { offshore_1un: 17.5 / 15, pf095: 1.1, frc: 1 / 0.9 };

/** Request of the backend study (owf_design_electrisim.py). */
export function buildRequest(data, settings, codeName = '') {
    const s = siteSummary(data);
    const req = { typ: 'OffshoreWindFarmDesign' };
    const put = (part, key, value) => {
        if (value === '' || value === undefined || (Array.isArray(value) && !value.length)) return;
        (req[part] ||= {})[key] = value;
    };
    STEPS.forEach((step) => step.fields.forEach((f) => {
        const v = settings[step.id][f.key];
        if (f.local || (f.when && !f.when(settings))) return;
        put(f.part || step.part, f.key, f.many ? v.map((x) => (Number.isFinite(Number(x)) ? Number(x) : x)) : f.metal ? (v === COMPARE ? ['copper', 'aluminium'] : [v]) : v);
    }));
    // data that only belong to an option that is not chosen would mark a result as outdated for nothing
    if (req.options.technology === 'ac') delete req.options.technology;
    if (req.options.turbine_q === 'cost') delete req.options.turbine_q;
    ['array_sections', 'export_sections'].forEach((k) => { if (req.options[k] === '3') delete req.options[k]; else req.options[k] = Number(req.options[k]); });
    ['land_line', 'grid_line'].forEach((k) => { if (req.options[k] === 'cable') delete req.options[k]; });
    const pairs = interlinkPairs(settings, s.substations);
    if (pairs.length) req.options.interlink_pairs = pairs;
    ['offshore_export_busbar', 'onshore_export_busbar'].forEach((k) => { if (req.switchgear?.[k] === 'block') delete req.switchgear[k]; });
    const usual = defaultSettings().control;
    if (Object.entries(req.control || {}).every(([k, v]) => v === usual[k])) delete req.control;
    if (!req.checks.detail) delete req.checks.detail;
    const h = req.harmonic;
    if (h.background_type !== 'fraction') delete h.background_percent_of_planning;
    if (h.background_type !== 'values') delete h.background_values;
    if (h.locus_type !== 'tso') delete h.tso_loci_text;
    ['wtg', 'statcom'].forEach((k) => { if (h[`${k}_model`] !== 'table') ['admittance_table', 'table_form', 'table_unit'].forEach((x) => delete h[`${k}_${x}`]); });
    if (req.options.circuits_rule === 'own') req.options.circuits_rule = 'needed';
    if (req.options?.export_kv_other) {
        req.options.export_voltages = [...new Set([...(req.options.export_voltages || []), Number(req.options.export_kv_other)])];
        delete req.options.export_kv_other;
    }
    req.frequency = Number(req.grid.frequency);
    delete req.grid.frequency;
    const { frt_residual_pu: residual_pu, frt_duration_ms, ...code } = req.grid_code;
    const table = (rows, x) => ({ [x]: rows.map((r) => r[0]), q_min_pu: rows.map((r) => r[1]), q_max_pu: rows.map((r) => r[2]) });
    req.grid_code = {
        ...code, name: codeName || 'User-defined', pq: table(settings.code.pq, 'p_pu'), uq: table(settings.code.uq, 'u_pu'),
        frt: { residual_pu, duration_s: frt_duration_ms / 1000 }
    };
    const load = settings.cable_load;
    if (load.profile === 'custom') Object.assign(req.cable_load, { preload_pu: load.preload_pu, steps: load.steps.map(([load_pu, hours]) => ({ load_pu, hours })) });
    if (load.profile === 'series') req.cable_load.series = load.series;
    if (settings.turbine.q_curve.length > 1) {
        if (!req.turbine.sn_mva) req.turbine.sn_mva = round(settings.turbine.p_mw * (MVA_PER_MW[settings.turbine.q_type] || 1.17), 2);
        req.turbine.q_curve = settings.turbine.q_curve.map(([p, lo, hi]) => ({ p_mw: p, q_min_mvar: lo, q_max_mvar: hi }));
    }
    req.site = {
        turbines: s.turbines.map(point), substations: settings.options.station_mode === 'design' ? [] : s.substations.map(point),
        areas: (data.areas || []).map(ring), exclusions: (data.exclusions || []).map(ring),
        corridors: (data.corridors || []).filter((c) => routeFits(c, s)).map((c) => ({ ...ring(c), kind: c.kind === 'line' ? 'line' : 'area', use: c.use || 'sea', ...(c.station ? { station: c.station } : {}),
            ...(c.auto && c.use === 'sea' ? { proposed: true } : {}) }))       // may be moved inside the wind farm
    };
    [['landfall', s.landfall], ['onshore_substation', s.onshore], ['grid_point', s.grid]].forEach(([key, node]) => {
        if (node) req.site[key] = { name: node.name, lat: round(node.lat), lng: round(node.lng) };
    });
    Object.entries(settings.lengths).forEach(([key, v]) => { if (v !== '') req.site[key] = Number(v); });
    return req;
}

/** Changes when anything that enters the design changes; used to mark old results. */
export const requestSignature = (request) => JSON.stringify({ ...request, grid_code: { ...request.grid_code, name: 'User-defined' },
    site: { ...request.site, corridors: (request.site.corridors || []).map(({ proposed, ...c }) => c) } });
export const designSignature = (data, settings) => requestSignature(buildRequest(data, settings));

/** Coordinates of the busbars of a design's network, for the export to other programs: { name: [lat, lng] }. */
export function busCoordinates(result, request) {
    const at = (p) => (p && Number.isFinite(p.lat) && Number.isFinite(p.lng) ? [p.lat, p.lng] : null);
    const { site } = request;
    const turbines = new Map(site.turbines.map((t) => [t.id, t]));
    const { stations } = result.layout;
    const onshore = site.onshore_substation || site.grid_point;
    const place = {
        second_bus: (h) => (/onshore/.test(h.first) ? at(onshore) : h.first === 'owf_poc' ? at(site.grid_point) : at(stations[h.oss])), aux_bus: (h) => at(stations[h.oss]),
        poc_bus: () => at(site.grid_point), onshore_hv_bus: () => at(onshore), onshore_lv_bus: () => at(onshore), statcom_bus: () => at(onshore), joint_bus: () => at(site.landfall),
        export_bus: (h) => at(stations[h.oss]), array_bus: (h) => at(stations[h.oss]), wt_hv: (h) => at(turbines.get(h.turbine)), wt_lv: (h) => at(turbines.get(h.turbine))
    };
    return Object.fromEntries(Object.entries(result.network.hints).map(([name, h]) => [name, place[h.role]?.(h)]).filter(([, p]) => p));
}

// ---- a design the user changed ------------------------------------------------------------------------------------------

export const STUDIES = ['pq', 'uq', 'short_circuit', 'stability', 'harmonics', 'availability'];

const cableOf = (c) => (c ? { material: c.material, area_mm2: c.area_mm2 } : null);

/** The equipment of a result, as the server takes it for a recalculation. */
export function fixedOf(design) {
    const c = design.cables;
    if (design.hvdc) {
        return {
            dc_kv: design.hvdc.dc_kv, transformers_per_circuit: design.transformers_per_circuit, trafo_off_mva: design.trafo_off.sn_mva, trafo_on_mva: design.trafo_on.sn_mva, converter_mva: design.hvdc.converter_mva,
            n_grid: Math.max(1, design.n_grid), filter_mvar: design.filter_mvar, filter_reactor_mvar: design.filter_reactor_mvar || 0,
            sea: cableOf(c.sea), landfall: cableOf(c.landfall), land: cableOf(c.land), grid: cableOf(c.grid)
        };
    }
    return {
        export_kv: design.export_kv, circuits_per_station: design.circuits_per_station, transformers_per_circuit: design.transformers_per_circuit,
        trafo_off_mva: design.trafo_off.sn_mva, trafo_on_mva: design.trafo_on ? design.trafo_on.sn_mva : null, n_grid: Math.max(1, design.n_grid),
        reactor_off_mvar: design.reactor_off_mvar, reactor_on_mvar: design.reactor_on_mvar, statcom_mvar: design.statcom_mvar, filter_mvar: design.filter_mvar, filter_reactor_mvar: design.filter_reactor_mvar || 0,
        q_share_pct: round(design.q_share_pct, 3), sea: cableOf(c.sea), landfall: cableOf(c.landfall), land: cableOf(c.land), grid: cableOf(c.grid)
    };
}

/** What the array cables depend on: with the same key the layout of a result still holds. */
export function layoutKey(req) {
    const { turbines, substations, areas, exclusions } = req.site;
    const o = req.options || {};
    return JSON.stringify([turbines, substations, areas, exclusions, req.turbine.p_mw, o.array_voltages, o.array_material, o.topology, o.max_turbines_per_string,
        o.array_rating_factor, o.length_allowance_pct, o.array_sections || 3, (req.site.corridors || []).filter((c) => c.kind === 'line' && c.use === 'sea').map((c) => c.coords)]);
}

/** The studies whose result changes from one request and equipment to the next. */
export function affectedStudies(before, after, fixedBefore, fixedAfter) {
    const differs = (f) => JSON.stringify(f(before)) !== JSON.stringify(f(after));
    const all = JSON.stringify(fixedBefore) !== JSON.stringify(fixedAfter) || differs((r) => r.site) || differs((r) => r.frequency) || differs((r) => r.grid.kv) ||
        differs((r) => ({ ...r.turbine, ik_pu: 0 })) || differs((r) => r.options?.landfall_km);
    if (all) return new Set(STUDIES);
    const out = new Set();
    const add = (f, ...keys) => { if (differs(f)) keys.forEach((k) => out.add(k)); };
    add((r) => [r.grid_code.pq, r.grid_code.uq], 'pq', 'uq');
    if (after.checks?.detail && !before.checks?.detail) ['pq', 'uq'].forEach((k) => out.add(k));
    add((r) => r.grid_code.frt, 'stability');
    add((r) => r.options?.turbine_q, 'stability', 'harmonics');          // the turbines work at another point
    add((r) => [r.grid_code.harmonic_set, r.harmonic], 'harmonics');
    add((r) => [r.grid.s_sc_max_mva, r.grid.x0x], 'short_circuit', 'harmonics');
    add((r) => [r.grid.s_sc_min_mva, r.grid.rx], 'short_circuit', 'stability', 'harmonics');
    add((r) => [r.turbine.ik_pu, r.auxiliary], 'short_circuit');
    add((r) => [r.switchgear?.offshore_export_busbar, r.switchgear?.onshore_export_busbar], ...STUDIES);     // the circuits are joined or not
    add((r) => [r.environment, r.cable_load, r.reliability, r.switchgear, r.wind, r.options?.failure_data], 'availability');
    return out;
}

/** The result of a recalculation with the studies of the earlier result that still hold. */
export function mergeResults(before, after, keep) {
    const checks = {};
    Object.keys({ ...before.checks, ...after.checks }).forEach((k) => {
        if (after.checks[k]) checks[k] = after.checks[k];
        else if (keep.has(k)) checks[k] = before.checks[k];
    });
    const having = (status) => Object.keys(checks).filter((k) => checks[k].status === status);
    const [failed, review] = [having('fail'), having('review')];
    const same = (a, b) => a.kv === b.kv && a.stations === b.stations;
    // a recalculation does not look for the number of cables again: its load flows still hold for the same cable and power
    const flows = (now, r) => (!now.with_mvar?.length && r.with_mvar?.length && Math.abs(now.station_mw - r.station_mw) < 0.6 && Math.abs(now.rating_a - r.rating_a) < 1 ? { with_mvar: r.with_mvar, tries: r.tries } : {});
    return {
        ...after, checks, options_compared: before.options_compared, rejected: before.rejected,
        ...(before.further?.length ? { further: before.further } : {}),            // they say themselves whether they still fit
        summary: { ...after.summary, failed, review, status: failed.length ? 'fail' : review.length ? 'review' : 'pass' },
        alternatives: [{ ...after.alternatives[0], own: true }, ...before.alternatives.filter((a) => !a.own).map((a) => ({ ...a, chosen: false }))],
        circuits: [...(before.circuits || []).map((r) => { const now = after.circuits.find((x) => same(x, r)); return now ? { ...now, load_flow: r.load_flow, ...flows(now, r) } : r; }),
            ...after.circuits.filter((x) => !(before.circuits || []).some((r) => same(x, r)))]
    };
}

/** Hourly production from a text file: the last number of every line. */
export function readSeries(text) {
    const values = [];
    text.split(/\r?\n/).forEach((line) => {
        let cells = line.trim().split(/[;\t]/);
        if (cells.length === 1 && !/^-?\d+,\d+$/.test(cells[0])) cells = cells[0].split(',');
        const last = cells[cells.length - 1].trim().split(/\s+/).pop().replace(',', '.');
        if (last !== '' && Number.isFinite(Number(last))) values.push(Math.max(0, Number(last)));
    });
    const top = values.reduce((a, b) => Math.max(a, b), 0);
    return top > 0 ? values.map((v) => round(v / top, 4)) : [];
}

/** Number of buses that decides about the subscription: the generated network has at least these. */
export const busCount = (data) => 2 * siteSummary(data).turbines.length + 4;

/** Settings of the example: a shunt reactor at both ends of every export cable. */
export const EXAMPLE_SETTINGS = { options: { offshore_reactor: 'half' } };

/** An example off a straight coast: 40 turbines, an offshore substation, an anchorage in the way of the cable, landfall, onshore substation. */
export function exampleSite() {
    const area = [[54.945, 17.02], [54.998, 17.10], [54.985, 17.29], [54.905, 17.31], [54.872, 17.13]];
    const zone = [[54.80, 17.10], [54.83, 17.24], [54.77, 17.28], [54.745, 17.13]];
    const turbines = placeTurbinesInPolygon(area, 40, 1.35, { angleDeg: 12, staggered: true })
        .map((p, i) => ({ id: `t${i + 1}`, type: TURBINE, name: `WT${String(i + 1).padStart(2, '0')}`, lat: p.lat, lng: p.lng, vn_kv: 66, p_mw: 15, area_id: 'area_1' }));
    return {
        nodes: [...turbines,
            { id: 'oss', type: SUBSTATION, name: 'OSS 1', lat: 54.894, lng: 17.1456 },
            { id: 'lf', type: LANDFALL, name: 'Landfall', lat: 54.69, lng: 17.06 },
            { id: 'on', type: ONSHORE_SUBSTATION, name: 'Onshore substation', lat: 54.635, lng: 17.02 },
            { id: 'poc', type: GRID_POINT, name: 'Grid connection', lat: 54.622, lng: 17.035 }],
        cables: [],
        areas: [{ id: 'area_1', name: 'Wind farm', coords: area, turbineCount: turbines.length, minDistanceKm: 1.35, angleDeg: 12, staggered: true, p_mw: 15 }],
        exclusions: [{ id: 'zone_1', name: 'Anchorage', coords: zone }]
    };
}

/** Array cables and offshore substations of a result, drawn over the map. */
export function resultOverlay(result, data) {
    const at = new Map((data.nodes || []).map((x) => [x.id, [x.lat, x.lng]]));
    (result.layout.stations || []).forEach((s) => at.set(s.id, [s.lat, s.lng]));
    const line = (s) => (s.route && s.route.length > 1 ? s.route : s.coords && s.coords.length > 1 ? s.coords : [at.get(s.from), at.get(s.to)]);
    const array = result.layout.sections.map((s) => ({
        coords: line(s), rank: s.cable, open: !!s.normally_open,
        tooltip: `${(result.layout.cables[s.cable] || {}).name || ''}, ${Number(s.length_km).toFixed(2)} km` + (s.normally_open ? ', normally open' : `, ${Number(s.load_mw).toFixed(0)} MW`)
    })).filter((s) => s.coords.every(Boolean));
    const cables = result.design.cables;
    const routes = (result.routes || []).filter((r) => r.coords.length > 1).map((r) => ({
        coords: r.coords, use: r.use, name: r.name, km: Number(r.km ?? polylineLengthKm(r.coords)), cable: (cables[r.use] || {}).name || '', tooltip: `${r.name}: ${Number(r.km ?? polylineLengthKm(r.coords)).toFixed(1)} km, ${(cables[r.use] || {}).name || ''}`
    }));
    return { array, routes, stations: result.layout.stations || [] };
}

/** Unit costs that had another default until December 2026. */
const EARLIER_COSTS = {
    array_base: 110, array_per_mm2_al: 0.22, array_per_mm2_cu: 0.45, array_install: 220, sea_base_132: 400, sea_base_220: 550, sea_base_275: 680, sea_per_mm2_al: 0.2, sea_per_mm2_cu: 0.42, sea_install: 500, landfall_per_circuit: 3500,
    land_base_132: 180, land_base_220: 260, land_base_275: 310, land_base_400: 420, land_per_mm2_cu: 0.38, land_install: 700, bay_400: 2600, platform_fixed: 45000, platform_per_mw: 110,
    dc_sea_base_320: 300, dc_sea_base_525: 420, dc_land_base_320: 200, dc_land_base_525: 280, dc_converter_on_per_mw: 110, dc_converter_off_per_mw: 150, dc_platform_fixed: 100000, dc_platform_per_mw: 150
};

/** Where the unit costs come from: { own: number the user changed, earlier: they are the defaults of an earlier version }. */
export function costOrigin(costs) {
    const differ = STEPS.find((x) => x.id === 'costs').fields.filter((f) => costs[f.key] !== undefined && costs[f.key] !== f.value);          // undefined: saved before this field existed
    const old = differ.filter((f) => costs[f.key] === EARLIER_COSTS[f.key]);
    const earlier = old.length === Object.keys(EARLIER_COSTS).length;
    return { own: earlier ? differ.length - old.length : differ.length, earlier };
}

/** The main choices of every step, for the list before the design starts: [{ name, value, section }]. */
export function designChoices(data, settings, codeName) {
    const s = siteSummary(data);
    const { turbine, grid, options: o, export: e, switchgear: g, control, checks, cable_load, costs, limits } = settings;
    const mw = Number((s.turbines.length * turbine.p_mw).toFixed(1));
    const word = (id, key) => { const v = settings[id][key]; return (STEPS.find((x) => x.id === id).fields.find((f) => f.key === key).options.find((x) => x[0] === v) || [v, String(v)])[1]; };
    const joined = (list) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}` : list[0] || '');
    const lines = (data.corridors || []).filter((c) => c.kind === 'line' && routeFits(c, s));
    const has = (use) => lines.some((c) => (c.use || 'sea') === use);
    const kv = [...e.export_voltages, e.export_kv_other].filter((v) => v !== '').map(Number);
    const ac = `${kv.length ? `${joined(kv.map((v) => `${v} kV`))}${kv.length > 1 ? ' compared' : ''}` : 'voltage chosen by the design'}, ${e.circuits_rule === 'own' ? `${joined(e.circuits_per_station)} cable(s) per substation` : 'number of cables calculated'}`;
    const dc = e.dc_voltages.length === 1 ? `±${e.dc_voltages[0]} kV` : '±320 and ±525 kV compared';
    const origin = costOrigin(costs);
    const many = s.substations.length > 1 || o.station_mode === 'design';
    const known = Object.values(settings.lengths).some((v) => v !== '');
    const top = grid.s_sc_max_mva === '' && grid.s_sc_min_mva === '' ? 'typical short-circuit power' : 'your short-circuit power';
    return [
        { section: 'turbine', name: 'Wind farm', value: `${s.turbines.length} × ${turbine.p_mw} MW = ${mw} MW` },
        { section: 'stations', name: 'Offshore substations', value: o.station_mode === 'design' ? 'number and places chosen by the design' : `${s.substations.length} on the map` },
        { section: 'grid', name: 'Grid', value: `${grid.kv} kV, ${grid.frequency} Hz, ${top}` },
        { section: 'code', name: 'Grid code', value: codeName },
        { section: 'lengths', name: 'Cable routes', value: known ? 'known lengths entered' : !has('sea') && !has('land') && !has('grid') ? 'the shortest way, found by the design' : `at sea ${has('sea') ? 'along your route' : 'the shortest way'}${s.onshore ? `, on land ${has('land') || has('grid') ? 'along your route' : 'the shortest way'}` : ''}` },
        { section: 'array', name: 'Array cables', value: `${joined(o.array_voltages.map((v) => `${v} kV`))}, ${word('options', 'topology').toLowerCase()}` },
        { section: 'export', name: 'Export system', value: e.technology === 'hvdc' ? `HVDC, ${dc}` : e.technology === 'compare' ? `AC and HVDC compared. AC: ${ac}. HVDC: ${dc}` : `AC cables, ${ac}` },
        { section: 'interlinks', name: 'Interlinks', value: e.technology === 'hvdc' ? 'none in an HVDC design' : !many ? 'none, one offshore substation' : o.interlink === 'auto' ? 'compared, built if they pay' : o.interlink === 'none' ? 'none' : `${word('options', 'interlink').replace(/^./, (x) => x.toLowerCase())}` },
        ...(AC(settings) ? [{ section: 'reactive', name: 'Reactive power', value: { cost: 'turbines as far as it lowers the cost, then reactors and STATCOMs', compensate: `turbines compensate the export cables${Number(limits.max_turbine_q_pct) < 100 ? ` with up to ${limits.max_turbine_q_pct} % of their capability` : ''}, reactors and STATCOMs the rest`, none: 'reactors and STATCOMs, turbines at power factor 1' }[o.turbine_q] }] : []),
        { section: 'switchgear', name: 'Busbars', value: `${g.offshore_busbar} offshore, ${g.onshore_busbar} onshore` },
        ...(AC(settings) ? [{ section: 'control', name: 'Plant control', value: [control.psc ? 'Plant Supervisory Controller' : '', control.park ? 'Park Controllers' : ''].filter(Boolean).join(' and ') || 'none' }] : []),
        { section: 'cable_load', name: 'Load of the cables', value: cable_load.profile === 'series' ? cable_load.series_name : word('cable_load', 'profile') },
        { section: 'costs', name: 'Unit costs', value: `${origin.own ? `${origin.own} of your own, the others are the ` : ''}defaults ${origin.earlier ? 'of an earlier version' : origin.own ? '' : 'from public sources'}`.trim() },
        { section: 'checks', name: 'Studies', value: joined(STEPS.find((x) => x.id === 'checks').fields.filter((f) => f.key !== 'detail' && checks[f.key]).map((f) => f.label.replace(/ \(.*\)| capability|: .*/g, '').replace(/^[A-Z](?=[a-z])/, (x) => x.toLowerCase()))) || 'only load flow and cable ratings' }
    ];
}

/** The input data as rows for the Excel report: [step, field, value, unit]. */
export function inputRows(data, settings, codeName) {
    const s = siteSummary(data);
    const mw = s.turbines.length * settings.turbine.p_mw;
    const place = (node) => (node ? `${node.lat.toFixed(6)}, ${node.lng.toFixed(6)}` : 'not given');
    const rows = [['Site', 'Wind turbines', s.turbines.length, ''], ['Site', 'Offshore substations on the map', s.substations.length, ''], ['Site', 'Landfall', place(s.landfall), '°'], ['Site', 'Onshore substation', place(s.onshore), '°'],
        ['Site', 'Grid connection point', place(s.grid), '°'], ['Site', 'Exclusion zones', (data.exclusions || []).length, ''], ['Site', 'Cable corridors', (data.corridors || []).length, ''],
        ...[...(data.areas || []), ...(data.exclusions || [])].filter((x) => x.source).map((x) => ['Site', `Outline of ${x.name}`, x.source, ''])];
    const own = {
        turbine: () => [['Power of the wind farm', Number((s.turbines.length * settings.turbine.p_mw).toFixed(3)), 'MW'], ...settings.turbine.q_curve.map(([p, lo, hi]) => [`Reactive capability at ${p} MW`, `Q ${lo} to ${hi}`, 'Mvar'])],
        code: () => [['Grid code', codeName, ''], ...[['pq', 'P-Q requirement, P'], ['uq', 'U-Q requirement, U']].flatMap(([key, label]) => settings.code[key].map(([x, lo, hi]) => [`${label} = ${x}`, `Q ${lo} to ${hi}`, 'pu of installed power']))],
        interlinks: () => {
            const pairs = interlinkPairs(settings, s.substations);
            return pairs.length ? [['Interlinks chosen', pairs.map((p) => p.map((id) => s.substations.find((x) => x.id === id).name).join(' - ')).join(', '), '']] : [];
        }
    };
    SECTIONS.forEach((section) => {
        (own[section.id]?.() || []).forEach((r) => rows.push([section.title, ...r]));
        sectionFields(section).forEach(([step, f]) => {
            const v = settings[step.id][f.key];
            if ((f.when && !f.when(settings)) || (f.text && !v)) return;
            const name = (x) => (f.options ? (f.options.find((o) => o[0] === x) || [x, x])[1] : x);
            rows.push([section.title, f.label, f.text ? v.split(/\r?\n/).join('; ').slice(0, 1500) : Array.isArray(v) ? v.map(name).join(', ') || 'default' : typeof v === 'boolean' ? (v ? 'yes' : 'no') : v === '' && f.typical ? `${f.typical(settings, mw)} (typical value)` : v === '' ? (/^e\.g\./.test(f.attrs?.placeholder || 'e.g.') ? 'not given' : f.attrs.placeholder) : name(v), f.unit || '']);
        });
    });
    const plot = sitePlot(s.onshore);
    if (plot?.drawn) rows.push(['Site', 'Area of the onshore substation, drawn', `${plot.ha} ha${plot.covers?.length ? `, on ${plot.covers.map((p) => `${p.commune}, ${p.region}, ${p.number} (${p.id}): ${[p.use, p.owner || 'owner not published', `${p.ha} ha`].filter(Boolean).join(', ')}`).join('; ')}` : ''}`, '']);
    else if (plot) rows.push(['Site', 'Plot of the onshore substation', `${plot.commune}, ${plot.region}, ${plot.number} (${plot.id}): ${[plot.use, plot.owner || 'owner not published', `${plot.ha} ha`].filter(Boolean).join(', ')}`, '']);
    (data.corridors || []).filter((c) => c.kind === 'line' && c.plots?.text).forEach((c) => rows.push(['Routes on land', c.name, c.plots.text, '']));
    (data.corridors || []).filter((c) => c.kind === 'line' && c.drillings?.key === lineKey(c.coords)).forEach((c) => c.drillings.rows.forEach((d) => rows.push(['Horizontal directional drillings', `${c.name}, km ${d.from.toFixed(2)} to ${d.to.toFixed(2)}`, drillingText(d), 'per circuit'])));
    // the plots the routes on land run over, with what is known about each of them
    (data.corridors || []).filter((c) => c.kind === 'line' && c.plots?.facts?.plots).forEach((c) => c.plots.facts.plots.forEach((p) => rows.push([`Plots: ${c.name}`, `${p.commune}, ${p.region}, ${p.number} (${p.id})`,
        [p.use, p.owner, ...p.power.map((x) => `permit: ${x.name} (${x.year})`), p.houses ? 'permit for new houses' : '', p.solar ? 'permit for a solar farm' : ''].filter(Boolean).join('; ') || 'no more data published', `${Math.round(1000 * p.km)} m`])));
    return rows;
}
