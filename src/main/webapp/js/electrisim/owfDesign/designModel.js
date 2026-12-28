/**
 * Offshore Wind Farm Design: input data, defaults, checks before a run and the request to the server.
 * No DOM access; checked by scripts/owf-design.test.js.
 */
import { distanceKm, placeTurbinesInPolygon, polylineLengthKm } from '../map/mapUtils.js?v=e206492a5f';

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
const flag = (key, label, value, title) => ({ key, label, value, flag: true, title });
/** Text to paste or load; drawn by its own panel. */
const text = (key, label) => ({ key, label, value: '', text: true });

const COMPARE = 'compare';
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
            n('sn_mva', 'Converter rating', 'MVA', '', { min: 0.5, max: 100, placeholder: 'from the reactive capability' }),
            n('lv_kv', 'Generator voltage', 'kV', 0.69, { min: 0.3, max: 15 }),
            n('ik_pu', 'Short-circuit current', 'pu', 1.1, { min: 0, max: 6, title: 'Steady contribution of the converter to a fault, in rated currents' }),
            { ...pick('q_type', 'Reactive power capability', 'offshore_1un', [['offshore_1un', 'Offshore turbine, 15 MW class, 1·Un chart'], ['pf095', 'Power factor ±0.95 at every output'], ['frc', 'Fully rated converter, 2.5 MW class'], ['own', 'Own table']]), local: true }
        ]
    },
    {
        id: 'grid', title: 'Grid connection', part: 'grid', fields: [
            n('kv', 'Grid voltage', 'kV', 400, { min: 60, max: 800 }),
            pick('frequency', 'Frequency', '50', [['50', '50 Hz'], ['60', '60 Hz']]),
            n('s_sc_max_mva', 'Short-circuit power, maximum', 'MVA', '', { min: 50, max: 300000, placeholder: 'typical value', title: 'For the breaker ratings' }),
            n('s_sc_min_mva', 'Short-circuit power, minimum', 'MVA', '', { min: 20, max: 300000, placeholder: 'typical value', title: 'For the voltage step, the fault ride-through and the harmonics' }),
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
        id: 'harmonics', title: 'Harmonic data', part: 'harmonic', fields: [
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
        id: 'export', title: 'Export cables', part: 'options',
        note: 'The number of export cables follows from the power of the wind farm: what one cable carries in the soil entered below, with the wind load over time, after its own charging current over the whole length. Calculate it here first, or let the design do it.',
        fields: [
            pick('technology', 'Export technology', 'ac', [['ac', 'AC cables'], ['compare', 'Compare AC and HVDC, use the cheaper one over the lifetime'], ['hvdc', 'HVDC']]),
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
            metal('land_materials', 'Conductor of the land cable', COMPARE)
        ]
    },
    {
        id: 'options', title: 'Offshore substations and array cables', part: 'options', fields: [
            { ...pick('station_mode', 'Offshore substations', 'map', [['map', 'Where I place them on the map'], ['design', 'Number and places chosen by the design']]), local: true },
            { ...many('substations', 'Number of offshore substations to compare', [], ['1', '2', '3', '4'].map((v) => [v, v]), 'None ticked: from the power of the wind farm, one up to 900 MW, one and two up to 1600 MW, two and three above'), when: (s) => s.options.station_mode === 'design', auto: 'from the power of the wind farm' },
            many('array_voltages', 'Array voltage (kV)', ['66'], [['33', '33'], ['66', '66'], ['132', '132']]),
            pick('interlink', 'Interlink between offshore substations', 'auto', [['auto', 'Compare array and export voltage, add the better one if it pays'], ['array', 'At the array voltage'], ['export', 'At the export voltage'], ['none', 'None']]),
            pick('offshore_reactor', 'Shunt reactors on the offshore substation', 'auto', [['auto', 'Where the cable needs them'], ['half', 'Always, for half of the cable charging'], ['none', 'None, all onshore']]),
            pick('topology', 'Array cables', 'radial', [['radial', 'Radial strings'], ['branched', 'Branched strings'], ['ringed', 'Rings']]),
            metal('array_material', 'Conductor of the array cables', 'aluminium')
        ]
    },
    {
        id: 'switchgear', title: 'Busbars and auxiliary supply', part: 'switchgear',
        note: 'The diagram, the single line diagram for the report, the costs and the reliability study follow the busbars. The earthing transformers give the array busbars an earth-fault current (the main transformers have a delta winding there) and supply the platform.',
        fields: [
            pick('offshore_busbar', 'Busbars offshore (array voltage)', 'single', [['single', 'Single busbar'], ['double', 'Double busbar with coupler']]),
            pick('onshore_busbar', 'Busbars onshore (grid voltage)', 'double', [['single', 'Single busbar'], ['double', 'Double busbar with coupler']]),
            { ...pick('mode', 'Earthing and auxiliary transformers offshore', 'combined', [['combined', 'One at every array busbar'], ['none', 'Not included']]), part: 'auxiliary' },
            { ...n('load_mw', 'Auxiliary load of an offshore substation', 'MW', 0.8, { min: 0.01, max: 20, title: 'Every transformer is rated for all of it' }), part: 'auxiliary' },
            { ...n('earth_fault_ka', 'Earth-fault current of an earthing transformer', 'kA', 1, { min: 0.1, max: 10 }), part: 'auxiliary' }
        ]
    },
    {
        id: 'limits', title: 'Design margins', part: 'options', open: false, fields: [
            n('max_cable_loading_pct', 'Export cable loading, at most', '%', 97, { min: 50, max: 100 }),
            n('array_rating_factor', 'Array cable rating factor', '', 0.9, { min: 0.3, max: 1.2, title: 'For J-tubes, crossings and closer spacing near the substation' }),
            n('max_turbines_per_string', 'Turbines per string, at most', '', '', { min: 1, max: 50, step: 1, placeholder: 'cable limit' }),
            n('max_turbine_q_pct', 'Reactive power used from the turbines, at most', '%', 100, { min: 0, max: 100 }),
            n('statcom_margin_pct', 'STATCOM margin', '%', 5, { min: 0, max: 100 }),
            n('statcom_min_mvar', 'Smallest STATCOM per circuit', 'Mvar', 0, { min: 0, max: 500 }),
            n('min_grid_circuits', 'Grid connection circuits, at least', '', 1, { min: 1, max: 6, step: 1 }),
            n('length_allowance_pct', 'Cable length allowance', '%', 3, { min: 0, max: 50 }),
            n('landfall_km', 'Length of the landfall drilling', 'km', 1, { min: 0, max: 5 }),
            pick('harmonic_filter', 'Harmonic filter', 'auto', [['auto', 'Add when the study needs one'], ['none', 'Do not add one']]),
            n('filter_compensation_pct', 'Shunt reactor of the harmonic filter', '% of its Mvar', 100, { min: 0, max: 120, title: 'Takes up the reactive power of the filter capacitors at 50 or 60 Hz; switched together with the filter' })
        ]
    },
    {
        id: 'cable_load', title: 'Cable loading over time', part: 'cable_load',
        note: 'The wind farm does not load its cables continuously, and the soil takes weeks to warm up. The ratings follow IEC 60287 for the soil below, raised for this load with the transient method of IEC 60853-2. ' +
            'The charging current counts as constant.',
        fields: [
            pick('profile', 'Load', 'tb610_worst_case', [['tb610_worst_case', 'CIGRE TB 610: worst case wind load event'], ['tb610_two_cases', 'CIGRE TB 610: 100 h full load after 0.8 pu or 0.5 pu'],
                ['custom', 'Own load event'], ['series', 'Hourly production from a file'], ['continuous', 'Continuous full load (IEC 60287)']])
        ]
    },
    {
        id: 'environment', title: 'Cable laying conditions and soil', part: 'environment', fields: [
            n('sea_depth_m', 'Seabed: burial depth', 'm', 1.5, { min: 0.1, max: 20 }),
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
        note: 'In thousand EUR. The defaults are planning placeholders without a published source: they rank the options. Enter your own quotations before you use the amounts.',
        fields: [
            n('array_base', 'Array cable, per km', 'k€', 110), n('array_per_mm2_al', 'Array cable, per km and mm² Al', 'k€', 0.22),
            n('array_per_mm2_cu', 'Array cable, per km and mm² Cu', 'k€', 0.45), n('array_install', 'Array cable laying, per km', 'k€', 220),
            n('array_132_factor', 'Factor for 132 kV array cable', '', 1.35),
            n('sea_base_132', 'Submarine cable 132 kV, per km', 'k€', 400), n('sea_base_220', 'Submarine cable 220 kV, per km', 'k€', 550),
            n('sea_base_275', 'Submarine cable 275 kV, per km', 'k€', 680), n('sea_per_mm2_al', 'Submarine cable, per km and mm² Al', 'k€', 0.2),
            n('sea_per_mm2_cu', 'Submarine cable, per km and mm² Cu', 'k€', 0.42), n('sea_install', 'Submarine cable laying, per km', 'k€', 500),
            n('landfall_per_circuit', 'Landfall drilling, per circuit', 'k€', 3500),
            n('land_base_132', 'Land cable 132 kV, per km', 'k€', 180), n('land_base_220', 'Land cable 220 kV, per km', 'k€', 260),
            n('land_base_275', 'Land cable 275 kV, per km', 'k€', 310), n('land_base_400', 'Land cable 400 kV, per km', 'k€', 420),
            n('land_per_mm2_al', 'Land cable, per km and mm² Al', 'k€', 0.15), n('land_per_mm2_cu', 'Land cable, per km and mm² Cu', 'k€', 0.38),
            n('land_install', 'Land cable laying, per km', 'k€', 700),
            n('trafo_fixed', 'Transformer, each', 'k€', 1000), n('trafo_per_mva', 'Transformer, per MVA', 'k€', 12),
            n('offshore_factor', 'Factor for offshore equipment', '', 1.3),
            n('reactor_fixed', 'Shunt reactor, each', 'k€', 800), n('reactor_per_mvar', 'Shunt reactor, per Mvar', 'k€', 18),
            n('dc_sea_base_320', 'DC submarine cable ±320 kV, per km of one cable', 'k€', 300), n('dc_sea_base_525', 'DC submarine cable ±525 kV, per km of one cable', 'k€', 420),
            n('dc_sea_per_mm2_al', 'DC submarine cable, per km and mm² Al', 'k€', 0.07), n('dc_sea_per_mm2_cu', 'DC submarine cable, per km and mm² Cu', 'k€', 0.15),
            n('dc_land_base_320', 'DC land cable ±320 kV, per km of one cable', 'k€', 200), n('dc_land_base_525', 'DC land cable ±525 kV, per km of one cable', 'k€', 280),
            n('dc_land_per_mm2_al', 'DC land cable, per km and mm² Al', 'k€', 0.05), n('dc_land_per_mm2_cu', 'DC land cable, per km and mm² Cu', 'k€', 0.13), n('dc_return_factor', 'Metallic return, factor to a pole cable', '', 0.5),
            n('dc_converter_on_per_mw', 'HVDC converter on land, per MVA', 'k€', 110), n('dc_converter_off_per_mw', 'HVDC converter at sea, per MW', 'k€', 150),
            n('dc_platform_fixed', 'Converter platform, each', 'k€', 100000), n('dc_platform_per_mw', 'Converter platform, per MW', 'k€', 150),
            n('statcom_fixed', 'STATCOM, each', 'k€', 5000), n('statcom_per_mvar', 'STATCOM, per Mvar', 'k€', 75),
            n('filter_fixed', 'Harmonic filter, each', 'k€', 1000), n('filter_per_mvar', 'Harmonic filter, per Mvar', 'k€', 25),
            n('bay_66', 'Switchgear bay 66 kV', 'k€', 400), n('bay_132', 'Switchgear bay 132 kV', 'k€', 900),
            n('bay_220', 'Switchgear bay 220 kV', 'k€', 1500), n('bay_275', 'Switchgear bay 275 kV', 'k€', 1900), n('bay_400', 'Switchgear bay 400 kV', 'k€', 2600),
            n('aux_trafo', 'Earthing and auxiliary transformer, each', 'k€', 450), n('double_busbar_factor', 'Factor for the bays of a double busbar', '', 1.25),
            n('platform_fixed', 'Offshore platform, each', 'k€', 45000), n('platform_per_mw', 'Offshore platform, per MW', 'k€', 110),
            n('onshore_station_fixed', 'Onshore substation, each', 'k€', 15000), n('onshore_station_per_mw', 'Onshore substation, per MW', 'k€', 20)
        ].map((f) => ({ ...f, attrs: { min: 0, ...f.attrs } }))
    },
    {
        id: 'checks', title: 'Studies', part: 'checks', fields: [
            flag('pq', 'P-Q capability', true), flag('uq', 'U-Q capability', true), flag('short_circuit', 'Short circuit (IEC 60909)', true),
            flag('stability', 'Fault ride-through', true), flag('harmonics', 'Harmonics and filter', true),
            flag('availability', 'Reliability: availability of the export system', false, 'Failure rates and repair times of every device, and a load flow with each of them out of service')
        ]
    },
    {
        id: 'reliability', title: 'Reliability data', part: 'reliability', open: false,
        note: 'For the reliability study, and for the energy that is not exported in the cost comparison (failure data only).',
        fields: [
            { ...pick('failure_data', 'Failure data', 'tso', [['tso', 'TSO reference values'], ['cigre', 'CIGRE'], ['lowest', 'Lowest of both']]), part: 'options' },
            n('connection_mw', 'Connection capacity', 'MW', '', { min: 1, max: 20000, placeholder: 'installed power' }),
            pick('cdf_basis', 'An outage counts against', 'capability', [['capability', 'What the export system can carry'], ['connection', 'The connection capacity']])
        ]
    }
];

export const CUSTOM = 'custom_manual';

/** Default values of every field: { stepId: { key: value } }, and the tables of the grid code. */
export function defaultSettings() {
    const out = {};
    STEPS.forEach((s) => { out[s.id] = Object.fromEntries(s.fields.map((f) => [f.key, Array.isArray(f.value) ? [...f.value] : f.value])); });
    Object.assign(out.code, { template: 'entsoe_ppm_inner', uq_template: 'entsoe_ppm_uq_inner', pq: [], uq: [] });
    out.turbine.q_curve = [];
    Object.assign(out.cable_load, { preload_pu: 0.7, steps: [[0.83, 1000], [0.95, 120], [1, 80]], series: [], series_name: 'no file' });
    out.lengths = { sea_km: '', land_km: '', grid_km: '' };
    return out;
}

/** Settings saved by an earlier version in today's form. */
function renewed(old) {
    const saved = JSON.parse(JSON.stringify(old));
    const { options: o = {}, code = {}, turbine = {} } = saved;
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
            if (typeof base === 'number' ? (typeof v === 'number' && Number.isFinite(v)) : base === '' ? (v === '' || (isText(id, key) ? typeof v === 'string' : Number.isFinite(Number(v)))) : typeof v === typeof base) out[id][key] = v;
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

/** Does a proposed cable route still end at the elements it was made for? Lines drawn by the user always fit. */
export function routeFits(c, s) {
    if (!c.auto) return true;
    const near = (p, q) => !!q && distanceKm(p[0], p[1], q.lat, q.lng) < 0.05;
    const [first, last] = [c.coords[0], c.coords[c.coords.length - 1]];
    if (c.use === 'sea') return near(first, s.substations.find((x) => x.id === c.station)) && near(last, s.landfall || s.onshore);
    return c.use === 'land' ? near(first, s.landfall) && near(last, s.onshore) : near(first, s.onshore) && near(last, s.grid);
}

/** What is still missing or looks wrong: { errors: [], notes: [] } in plain words. */
export function checkInputs(data, settings) {
    const s = siteSummary(data);
    const errors = [];
    const notes = [];
    const far = (a, b) => distanceKm(a.lat, a.lng, b.lat, b.lng);
    if (s.turbines.length < 4) errors.push('Place at least four turbines: draw a wind farm area and fill it, or import positions.');
    const lengths = settings.lengths.sea_km !== '';
    const byDesign = settings.options.station_mode === 'design';
    if (!s.substations.length && !byDesign) errors.push('Place the offshore substation on the map.');
    if (!s.onshore && !lengths) errors.push('Place the onshore substation on the map.');
    if (!s.grid && !lengths) errors.push('Place the grid connection point, or enter the cable lengths under "Site".');
    if (s.turbines.length && s.grid && far(s.turbines[0], s.grid) > 400) errors.push('The grid connection point is more than 400 km from the turbines.');
    if (!s.landfall && s.grid) notes.push('No landfall: the submarine cable runs up to the onshore end.');
    if (byDesign) notes.push(s.substations.length ? 'The design places the offshore substations. Those on the map are not used.' : 'Offshore substations are placed by the design.');
    if ((data.corridors || []).some((c) => !routeFits(c, s))) notes.push('A proposed cable route no longer fits the places and is not used. Propose the routes again, or the design takes the shortest way.');
    const curve = settings.turbine.q_curve;
    if (settings.turbine.q_type === 'own' && (curve.length < 2 || curve.some((r) => r.some((v) => !Number.isFinite(v)) || r[1] > r[2]))) {
        errors.push('The reactive capability of the turbine needs at least two complete rows with Q min below Q max.');
    }
    if (settings.export.circuits_rule === 'own' && !settings.export.circuits_per_station.length) errors.push('Tick the number of export cables per offshore substation, or let it be calculated.');
    const h = settings.harmonics;
    if (settings.checks.harmonics) {
        [['background_type', 'values', 'background_values', 'the background values of the TSO'], ['locus_type', 'tso', 'tso_loci_text', 'the impedance loci of the TSO'], ['wtg_model', 'table', 'wtg_admittance_table', 'the admittance table of the turbine'],
            ['statcom_model', 'table', 'statcom_admittance_table', 'the admittance table of the STATCOM']].forEach(([key, value, data, name]) => {
            if (h[key] === value && !h[data].trim()) errors.push(`Enter ${name} under "Harmonic data", or choose another option there.`);
        });
    }
    if (settings.code.pq.length < 2) errors.push('The P-Q requirement needs at least two rows. Choose a grid code under "Grid code requirements".');
    if (settings.code.uq.length < 2) errors.push('The U-Q requirement needs at least two rows. Choose a grid code under "Grid code requirements".');
    [['pq', 'P-Q'], ['uq', 'U-Q']].forEach(([key, name]) => {
        if (settings.code[key].some((r) => r.slice(1).some((v) => !Number.isFinite(v)) || !Number.isFinite(r[0]))) errors.push(`The ${name} requirement has an empty cell.`);
        else if (settings.code[key].some((r) => r[1] > r[2])) errors.push(`The ${name} requirement has Q min above Q max.`);
    });
    if (!settings.options.array_voltages.length) errors.push('Tick at least one array voltage.');
    const load = settings.cable_load;
    if (load.profile === 'series' && load.series.length < 168) errors.push('Load a file with at least 168 hourly values under "Cable loading over time".');
    if (load.profile === 'custom' && !(load.steps.length && load.steps.every((r) => r[0] >= 0 && r[0] <= 1 && r[1] > 0) && load.steps.some((r) => r[0] > 0.999))) {
        errors.push('The load event needs steps between 0 and 1 pu with a duration, and at least one at 1 pu.');
    }
    const kv = Number(settings.grid.kv);
    const wanted = [...settings.export.export_voltages, settings.export.export_kv_other].filter((v) => v !== '');
    if (wanted.length && wanted.every((v) => Number(v) > kv * 1.06)) {
        errors.push('Every chosen export voltage is above the grid voltage.');
    }
    const { s_sc_max_mva: top, s_sc_min_mva: low } = settings.grid;
    if (top !== '' && low !== '' && Number(low) > Number(top)) errors.push('The minimum short-circuit power is above the maximum.');
    return { errors, notes };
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
        corridors: (data.corridors || []).filter((c) => routeFits(c, s)).map((c) => ({ ...ring(c), kind: c.kind === 'line' ? 'line' : 'area', use: c.use || 'sea', ...(c.station ? { station: c.station } : {}) }))
    };
    [['landfall', s.landfall], ['onshore_substation', s.onshore], ['grid_point', s.grid]].forEach(([key, node]) => {
        if (node) req.site[key] = { name: node.name, lat: round(node.lat), lng: round(node.lng) };
    });
    Object.entries(settings.lengths).forEach(([key, v]) => { if (v !== '') req.site[key] = Number(v); });
    return req;
}

/** Changes when anything that enters the design changes; used to mark old results. */
export const designSignature = (data, settings) => JSON.stringify(buildRequest(data, settings));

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
        o.array_rating_factor, o.length_allowance_pct]);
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
    add((r) => r.grid_code.frt, 'stability');
    add((r) => [r.grid_code.harmonic_set, r.harmonic], 'harmonics');
    add((r) => [r.grid.s_sc_max_mva, r.grid.x0x], 'short_circuit', 'harmonics');
    add((r) => [r.grid.s_sc_min_mva, r.grid.rx], 'short_circuit', 'stability', 'harmonics');
    add((r) => [r.turbine.ik_pu, r.auxiliary], 'short_circuit');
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
    return {
        ...after, checks, options_compared: before.options_compared, rejected: before.rejected,
        summary: { ...after.summary, failed, review, status: failed.length ? 'fail' : review.length ? 'review' : 'pass' },
        alternatives: [{ ...after.alternatives[0], own: true }, ...before.alternatives.filter((a) => !a.own).map((a) => ({ ...a, chosen: false }))],
        circuits: [...(before.circuits || []).map((r) => { const now = after.circuits.find((x) => same(x, r)); return now ? { ...now, load_flow: r.load_flow } : r; }),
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
        coords: r.coords, use: r.use, tooltip: `${r.name}: ${Number(r.km ?? polylineLengthKm(r.coords)).toFixed(1)} km, ${(cables[r.use] || {}).name || ''}`
    }));
    return { array, routes, stations: result.layout.stations || [] };
}

/** The input data as rows for the Excel report: [step, field, value, unit]. */
export function inputRows(data, settings, codeName) {
    const s = siteSummary(data);
    const place = (node) => (node ? `${node.lat.toFixed(6)}, ${node.lng.toFixed(6)}` : 'not given');
    const rows = [['Site', 'Wind turbines', s.turbines.length, ''], ['Site', 'Landfall', place(s.landfall), '°'], ['Site', 'Onshore substation', place(s.onshore), '°'],
        ['Site', 'Grid connection point', place(s.grid), '°'], ['Site', 'Offshore substations on the map', s.substations.length, ''],
        ['Wind turbines', 'Power of the wind farm', Number((s.turbines.length * settings.turbine.p_mw).toFixed(3)), 'MW'],
        ...settings.turbine.q_curve.map(([p, lo, hi]) => ['Wind turbines', `Reactive capability at ${p} MW`, `Q ${lo} to ${hi}`, 'Mvar']),
        ['Site', 'Exclusion zones', (data.exclusions || []).length, ''], ['Site', 'Cable corridors', (data.corridors || []).length, ''],
        ...[...(data.areas || []), ...(data.exclusions || [])].filter((x) => x.source).map((x) => ['Site', `Outline of ${x.name}`, x.source, '']),
        ['Grid code requirements', 'Grid code', codeName, '']];
    [['pq', 'P-Q requirement, P', 'pu of installed power'], ['uq', 'U-Q requirement, U', 'pu']].forEach(([key, label, unit]) =>
        settings.code[key].forEach(([x, lo, hi]) => rows.push(['Grid code requirements', `${label} = ${x}`, `Q ${lo} to ${hi}`, unit === 'pu' ? 'pu of installed power' : unit])));
    STEPS.forEach((step) => step.fields.forEach((f) => {
        const v = settings[step.id][f.key];
        if ((f.when && !f.when(settings)) || (f.text && !v)) return;
        const name = (x) => (f.options ? (f.options.find((o) => o[0] === x) || [x, x])[1] : x);
        rows.push([step.title, f.label, f.text ? v.split(/\r?\n/).join('; ').slice(0, 1500) : Array.isArray(v) ? v.map(name).join(', ') || 'default' : typeof v === 'boolean' ? (v ? 'yes' : 'no') : v === '' ? (/^e\.g\./.test(f.attrs?.placeholder || 'e.g.') ? 'not given' : f.attrs.placeholder) : name(v), f.unit || '']);
    }));
    return rows;
}
