// definitions.js - the network studies: title, menu label, description and settings fields.
// The key is the study name the backend knows (network_studies/__init__.py), the field ids are its parameters.
// Field types: number, text, select, radio, checkbox, section (see Dialog.js) and
//   bus / line / element (with `shapes`)   one element of the diagram      buses / lines   check list
//   textarea   small table, one row per line
// `when: { field: 'a b' }` shows a field only while another one has one of these values.
// `network: false` marks a study that does not read the diagram.
// `window` names the existing window a study is an option of: it has no menu entry and no fields here.

const FREQUENCY = { id: 'frequency', label: 'Frequency', type: 'radio', options: [{ value: '50', label: '50 Hz', default: true }, { value: '60', label: '60 Hz' }] };
const num = (id, label, value, min, max, step, description) => ({ id, label, type: 'number', value: String(value), min: String(min), ...(max === undefined ? {} : { max: String(max) }), step: String(step ?? 'any'), ...(description ? { description } : {}) });
const optional = (id, label, description) => ({ id, label, type: 'number', value: '', min: '0', step: 'any', description });
const choice = (id, label, options, type = 'radio') => ({ id, label, type, options: options.map(([value, text], i) => ({ value, label: text, default: i === 0 })) });
const tick = (id, label, value) => ({ id, label, type: 'checkbox', value });
const rows = (id, label, count, placeholder, description, value) => ({ id, label, type: 'textarea', rows: count, ...(placeholder ? { placeholder } : {}), ...(description ? { description } : {}), ...(value === undefined ? {} : { value }) });
const only = (when, ...params) => params.map((p) => ({ ...p, when }));
const section = (label, subtitle) => ({ id: `section_${label.toLowerCase().replace(/[^a-z]+/g, '_')}`, label, subtitle, type: 'section' });
const limits = (vmin, vmax) => [num('min_vm_pu', 'Lowest voltage (p.u.)', vmin, 0.3, 1.1, 0.01), num('max_vm_pu', 'Highest voltage (p.u.)', vmax, 0.9, 1.5, 0.01), num('max_loading_percent', 'Highest loading (%)', 100, 10, 300, 1)];

/** One row per generator and External Grid of the diagram, ready to be completed. */
export function unitRows({ graph, listDiagramElements }) {
    // Elements with the same name go by their id; the results show the name again.
    const all = listDiagramElements(graph, ['Generator', 'External Grid']);
    const nameOf = (g) => (all.filter((o) => o.label === g.label).length > 1 && g.id ? g.id : g.label);
    const value = (cell, name) => { const n = parseFloat(cell.value?.getAttribute?.(name)); return Number.isFinite(n) ? n : null; };
    const units = listDiagramElements(graph, ['Generator']).map((g) => {
        const top = value(g.cell, 'max_p_mw') || value(g.cell, 'sn_mva') || Math.abs(value(g.cell, 'p_mw') || 0) || 100;
        return `${nameOf(g)}; ${value(g.cell, 'min_p_mw') || 0}; ${top}; ${value(g.cell, 'opf_marginal_cost_eur_per_mwh') ?? 50}; 0; 0; 1; 1;`;
    });
    listDiagramElements(graph, ['External Grid']).forEach((g) => units.push(`${nameOf(g)}; 0; 10000; ${value(g.cell, 'opf_marginal_cost_eur_per_mwh') ?? 90}; 0; 0; 1; 1;`));
    return `# name; min MW; max MW; cost per MWh; cost per hour on; start cost; min hours on; min hours off; ramp MW/h; energy MWh (storage lakes)\n${units.join('\n')}`;
}

export const STUDIES = {
    // ------------------------------------------------------------------ power flow
    unbalanced_load_flow: {
        title: 'Load Flow: Unbalanced Phases',
        window: 'LoadFlowDialog',
        progress: 'Solving the three phases…'
    },
    sensitivity: {
        title: 'Load Flow Sensitivities (PTDF, LODF)',
        menu: 'Load Flow Sensitivities (PTDF, LODF)',
        description: '<strong>What does 1 MW or 1 MVAr more change?</strong><br>Voltage change per MW and MVAr, change of the losses, the share of a power injection on each branch (PTDF), and where the power of a lost line goes (LODF).',
        progress: 'Changing the power at each bus…',
        parameters: [choice('mode', 'What to calculate', [['all', 'Every bus: how strongly it reacts to its own power'], ['bus', 'One bus: effect on all voltages and branches (PTDF)'], ['outage', 'Line outages: where the power goes (LODF)'], ['tap', 'Transformer taps: effect of one step']]),
            { id: 'bus_ids', label: 'Bus (for "One bus"; the first ticked) or buses to compare', type: 'buses', empty: 'none chosen: all buses', when: { mode: 'all bus' } },
            { id: 'line_id', label: 'Line outage', type: 'line', empty: 'None', description: 'One bus: also shows the effect with this line out (OTDF). Line outages: shows this one in full.', when: { mode: 'bus outage' } },
            optional('step_mw', 'Size of the injection (MW, MVAr)', 'Empty: chosen from the size of the network.'), FREQUENCY],
        validate: (v) => (v.mode === 'bus' && !v.bus_ids ? 'Tick the bus to study.' : '')
    },
    probabilistic_load_flow: {
        title: 'Load Flow: Probabilistic',
        window: 'LoadFlowDialog',
        progress: 'Solving the samples…'
    },
    complete_short_circuit: {
        title: 'Short Circuit at the Operating Point',
        window: 'ShortCircuitDialog',
        progress: 'Load flow and fault currents…'
    },
    iec61363: {
        title: 'Short Circuit on Ships and Offshore Units (IEC 61363)',
        window: 'ShortCircuitDialog',
        network: false,
        progress: 'Following the current over time…'
    },
    pv_contingency: {
        title: 'Voltage Stability Margin with Outages',
        window: 'VoltageStabilityDialog',
        progress: 'Raising the load after each outage…'
    },
    n2_contingency: {
        title: 'Contingency Analysis: Two Outages (N-2)',
        window: 'ContingencyDialog',
        progress: 'Screening every pair of outages…'
    },
    transfer_capacity: {
        title: 'Transfer Capacity',
        menu: 'Transfer Capacity Between Areas',
        description: '<strong>How many more MW can go from one area to another?</strong><br>Generation grows at the exporting buses and load at the importing ones until a voltage or loading limit is met, in the intact network and with any one line or transformer out.',
        progress: 'Raising the transfer until a limit is met…',
        parameters: [{ id: 'source_ids', label: 'Exporting buses', type: 'buses' }, { id: 'sink_ids', label: 'Importing buses', type: 'buses', useSelection: false },
            tick('n1', 'Also with one line or transformer out (N-1)', true), ...limits(0.9, 1.1), num('margin_percent', 'Reliability margin (%)', 5, 0, 50, 1), FREQUENCY],
        validate: (v) => (!v.source_ids || !v.sink_ids ? 'Tick at least one exporting and one importing bus.' : '')
    },
    state_estimation: {
        title: 'State Estimation',
        menu: 'State Estimation',
        description: '<strong>What is the real state of the network, and which meter is wrong?</strong><br>Weighted least squares over all measurements, with a check that finds and leaves out measurements that cannot be right. ' +
            'Start with the trial run to see how it works, then paste your own values.',
        progress: 'Fitting the network to the measurements…',
        parameters: [choice('phases', 'Network', [['balanced', 'Balanced: one value for the three phases'], ['unbalanced', 'Unbalanced: every phase on its own (radial and small networks, up to 150 buses)']]), choice('source', 'Measurements', [['simulate', 'Trial run: load flow results with noise and one wrong meter'], ['text', 'The values below']]),
            {
                id: 'measurements', label: 'Measurements: quantity; element; side; value; standard deviation', type: 'textarea', rows: 8,
                placeholder: 'V; Bus 1; ; 1.02; 0.004\nP; Line 1; from; 12.4; 0.2\nQ; Line 1; from; 3.1; 0.2\nP; Transformer 1; hv; 25; 0.5\nI; Line 2; to; 0.21; 0.005\nP; Bus 3; ; -8.0; 0.2',
                description: 'V in p.u., P in MW, Q in MVAr, I in kA. P and Q of a bus: generation minus load. An empty standard deviation takes 2 % of the value. Unbalanced: quantity (V, P, Q); element; side; phase (a, b, c); value; standard deviation, with the power per phase.', when: { source: 'text' }
            },
            tick('remove_bad', 'Leave out measurements that do not fit', true), num('threshold', 'Suspicious above (difference / standard deviation)', 4, 2, 10, 0.5), FREQUENCY],
        validate: (v) => (v.source === 'text' && !String(v.measurements || '').trim() ? 'Enter the measurements, one per line.' : '')
    },
    // ------------------------------------------------------------------ stability
    qv_curves: {
        title: 'Q-V Curves and Modal Analysis',
        menu: 'Q-V Curves and Modal Analysis',
        description: '<strong>How much reactive power is left before the voltage collapses?</strong><br>The curve shows the reactive power needed to hold a bus at each voltage; its lowest point is the reactive margin. ' +
            'The modal analysis shows which buses belong to the weakest part of the network, where support helps most.',
        progress: 'Tracing the curves…',
        parameters: [{ id: 'bus_ids', label: 'Buses (up to 12)', type: 'buses', empty: 'none chosen: the five weakest' }, num('v_low', 'Lowest voltage of the curve (p.u.)', 0.5, 0.2, 0.95, 0.05),
            num('v_top', 'Highest voltage of the curve (p.u.)', 1.15, 1, 1.4, 0.05), num('step', 'Voltage step (p.u.)', 0.01, 0.002, 0.05, 0.001), FREQUENCY]
    },
    // ------------------------------------------------------------------ short circuit, protection
    voltage_sag: {
        title: 'Voltage Sags',
        menu: 'Voltage Sags (Dips per Year)',
        description: '<strong>How often and how deep does the voltage dip at a site?</strong><br>Faults are placed at the buses and along the lines; with fault rates this gives the number of dips per year and their depth (SARFI indices, dip table).',
        progress: 'Placing faults along the lines…',
        parameters: [{ id: 'bus_ids', label: 'Buses to study', type: 'buses', empty: 'none chosen: all buses with a load' }, num('points_per_line', 'Fault positions per line', 5, 1, 20, 1),
            section('Faults per year'), num('line_rate', 'Overhead lines (per 100 km)', 5, 0, undefined, 0.1), num('cable_rate', 'Cables (per 100 km)', 2, 0, undefined, 0.1), num('bus_rate', 'Per bus', 0.01, 0, undefined, 0.001),
            num('single_phase_percent', 'Share of single-phase faults (%)', 80, 0, 100, 5), section('Fault clearing'), num('clearing_ms', 'From 100 kV up (ms)', 100, 1, 10000, 10), num('clearing_lv_ms', 'Below 100 kV (ms)', 500, 1, 10000, 10),
            choice('sc_case', 'Short-circuit power of the grid', [['max', 'Maximum'], ['min', 'Minimum (deeper dips)']]), FREQUENCY]
    },
    distance_protection: {
        title: 'Distance Protection',
        menu: 'Distance Protection',
        description: '<strong>Zone settings for the relays at both ends of every line.</strong><br>The study sets three zones, checks them against the next lines, transformers, load and infeed from other sources, and draws the R-X and the time-distance diagram.',
        progress: 'Setting the zones and checking their reach…',
        parameters: [{ id: 'line_id', label: 'Line to draw', type: 'line', empty: 'The first line' }, num('min_kv', 'Lines from this voltage up (kV)', 30, 0, undefined, 1),
            section('Zones'), num('zone1_percent', 'Zone 1 (% of the line)', 85, 50, 95, 1), num('zone2_percent', 'Zone 2 (% of the line, at least)', 120, 100, 200, 1), num('zone3_percent', 'Zone 3 (% of the line and the longest next line)', 120, 100, 200, 1),
            num('t1', 'Time of zone 1 (s)', 0, 0, 5, 0.05), num('t2', 'Time of zone 2 (s)', 0.4, 0, 5, 0.05), num('t3', 'Time of zone 3 (s)', 0.8, 0, 10, 0.05),
            section('Relay and fault'), num('ct_ratio', 'Current transformer ratio', 600, 1, undefined, 1, 'For example 600 for 600/1 A.'), num('vt_secondary', 'Secondary voltage of the voltage transformer (V)', 100, 1, 250, 1),
            num('arc_length_m', 'Arc length for the arc resistance (m)', 3, 0, 30, 0.5), FREQUENCY]
    },
    dc_short_circuit: {
        title: 'DC Short Circuit',
        menu: 'DC Short Circuit (IEC 61660, IEEE 946)',
        network: false,
        description: '<strong>Fault currents in DC auxiliary systems of power stations and substations.</strong><br>Batteries, rectifiers, capacitors and motors feed one fault location. Enter the sources below: this study does not read the diagram.',
        progress: 'Adding the currents of the sources…',
        parameters: [choice('method', 'Method', [['iec', 'IEC 61660: current over time'], ['ieee', 'IEEE 946: resistances only, chargers at their current limit']]), num('voltage', 'Rated DC voltage (V)', 220, 1, 3000, 1), choice('case', 'Case', [['max', 'Highest current (rating of equipment)'], ['min', 'Lowest current (protection must still trip)']]),
            {
                id: 'sources', label: 'Sources: type; name; cable R (mΩ); cable L (µH); type data', type: 'textarea', rows: 7,
                value: 'battery; Battery; 5; 30; 20\nrectifier; Charger; 10; 20; 100; 6; 170; 50; 2\ncapacitor; Smoothing; 8; 10; 50; 5',
                description: 'battery: internal R (mΩ). rectifier: transformer kVA; uk %; AC voltage (V); grid MVA; ur %. capacitor: mF; own R (mΩ). motor: rated A; armature R (mΩ); L (µH); run-down time (ms).'
            },
            { ...num('charger_limit', 'Current limit of the chargers (× rated current)', 1.5, 1, 20, 0.1), when: { method: 'ieee' } },
            num('common_r_mohm', 'Common branch to the fault: R (mΩ)', 5, 0, undefined, 'any'), num('common_l_uh', 'Common branch to the fault: L (µH)', 10, 0, undefined, 'any'), num('duration_ms', 'Fault duration (ms)', 200, 1, 10000, 10),
            optional('breaking_ka', 'Breaking capacity to check (kA)', 'Empty: no check.'), section('Arc flash', 'Leave the gap empty when it is not needed'), optional('arc_gap_mm', 'Gap between the conductors (mm)', 'Empty: no arc flash.'),
            num('arc_distance_mm', 'Working distance (mm)', 450, 50, 5000, 5), num('arc_time_ms', 'Arc duration: clearing time (ms)', 200, 1, 10000, 10),
            choice('arc_enclosure', 'Where', [['open', 'Open air'], ['panelboard', 'Panelboard'], ['lv_switchgear', 'Low-voltage switchgear'], ['mv_switchgear', 'Medium-voltage switchgear']]), FREQUENCY],
        validate: (v) => (!String(v.sources || '').trim() ? 'Enter at least one source.' : '')
    },
    // ------------------------------------------------------------------ grid connection
    connection_request: {
        title: 'Connection Request Assessment',
        menu: 'Connection Request Assessment',
        description: '<strong>May this plant, load or motor connect here?</strong><br>Checks the voltage change, switching, flicker, harmonic currents and the short-circuit current at the connection bus against limits you can change.',
        progress: 'Checking the connection…',
        parameters: [{ id: 'bus_id', label: 'Connection bus', type: 'bus' }, choice('kind', 'What connects', [['generation', 'Generation (solar, wind, storage)'], ['load', 'Load or motor']]), num('s_mva', 'Rated power (MVA)', 1, 0.0001, undefined, 'any'),
            num('units', 'Number of equal units', 1, 1, 10000, 1), num('power_factor', 'Power factor', 1, 0.1, 1, 0.01), choice('rules', 'Rules for the limits', [['general', 'Common values'], ['vde_lv', 'VDE-AR-N 4105 (low voltage)'], ['vde_mv', 'VDE-AR-N 4110 (medium voltage)'], ['bdew', 'BDEW guideline 2008 (medium voltage)'], ['dach', 'D-A-CH-CZ technical rules']], 'select'), choice('reactive', 'Reactive power', [['absorbs', 'Absorbs (inductive)'], ['supplies', 'Supplies (capacitive)']]),
            section('Switching and flicker', 'From the data sheet or test report'), num('inrush_factor', 'Highest current when switching (× rated current)', 1.2, 0, 20, 0.1), num('switchings_2h', 'Switchings per unit in 2 hours', 0, 0, undefined, 1),
            num('flicker_coefficient', 'Flicker coefficient c while running', 0, 0, 200, 'any', '0: not checked.'), num('flicker_step_factor', 'Flicker step factor kf', 0, 0, 20, 'any', '0: estimated from the voltage steps.'),
            section('Harmonics'), { id: 'harmonics', label: 'Harmonic currents: order; % of the rated current', type: 'textarea', rows: 4, placeholder: '5; 2.0\n7; 1.4\n11; 0.8\n13; 0.6' },
            section('Unbalance, notches, ripple control', 'Leave at 0 what does not apply'), num('single_phase_mva', 'Power connected between two phases or to one phase (MVA)', 0, 0, undefined, 'any'), num('converter_mva', 'Line-commutated converter (MVA)', 0, 0, undefined, 'any'), num('converter_reactor_percent', 'Its commutation reactor (% on its own power)', 4, 0, 50, 0.1),
                num('ripple_hz', 'Ripple control frequency (Hz)', 0, 0, 3000, 'any'), num('ripple_impedance_percent', 'Impedance of the plant at this frequency (% on its own power)', 100, 1, undefined, 1), num('limit_ripple_percent', 'Allowed loss of the ripple signal (%)', 5, 0.1, 100, 0.1),
            section('Limits', 'Empty: the values of the rules above'), optional('limit_static_percent', 'Slow voltage change (%)', 'Empty: 3 % up to 1 kV, 2 % above.'), optional('limit_switching_percent', 'Voltage change when switching (%)', 'Empty: 3 % up to 1 kV, 2 % above.'),
            optional('limit_plt', 'Long-term flicker Plt', 'Empty: 0.5 up to 1 kV, 0.46 above.'), optional('sk_mva', 'Short-circuit power at the bus (MVA)', 'Empty: calculated from the diagram.'), optional('switchgear_ka', 'Short-circuit rating of the switchgear (kA)', 'Empty: not checked.'), FREQUENCY],
        validate: (v) => (!v.bus_id ? 'Choose the connection bus.' : (!(Number(v.s_mva) > 0) ? 'Enter the rated power.' : ''))
    },
    // ------------------------------------------------------------------ distribution planning
    hosting_capacity: {
        title: 'Hosting Capacity',
        menu: 'Hosting Capacity',
        description: '<strong>How much solar, wind or new load can each bus take?</strong><br>Power is raised at each bus until a voltage, voltage change or loading limit is met. Use the case with little load for generation and the one with high load for new load.',
        progress: 'Raising the power at each bus…',
        parameters: [choice('kind', 'What connects', [['generation', 'Generation'], ['load', 'Load']]), choice('mode', 'Where', [['each', 'Each bus on its own'], ['together', 'All chosen buses at the same time']]),
            { id: 'bus_ids', label: 'Buses', type: 'buses', empty: 'none chosen: all buses' }, num('power_factor', 'Power factor (generation absorbs reactive power below 1)', 1, 0.5, 1, 0.01), num('max_change_percent', 'Largest voltage change (%)', 3, 0.1, 20, 0.1), ...limits(0.9, 1.1), FREQUENCY]
    },
    reliability: {
        title: 'Reliability of Supply (SAIFI, SAIDI)',
        menu: 'Reliability of Supply (SAIFI, SAIDI)',
        description: '<strong>How often and how long are customers without supply?</strong><br>Every line, transformer and bus fails in turn: breakers trip, switches isolate the fault, tie lines take over when they can carry the load, the rest waits for the repair. ' +
            'Draw breakers as Switch type CB and disconnectors as LBS or DS.',
        progress: 'Failing every element in turn…',
        parameters: [choice('task', 'What to calculate', [['indices', 'Reliability indices (SAIFI, SAIDI, energy not supplied)'], ['restoration', 'Switching plan after a fault at the line below'], ['remote', 'Best places for remote-controlled switches'], ['reclosers', 'Best places for reclosers']]),
            { id: 'fault_id', label: 'Line with the fault', type: 'line', when: { task: 'restoration' } }, ...only({ task: 'remote reclosers' }, num('remote_count', 'Switches or reclosers at most', 3, 1, 20, 1)), ...only({ task: 'remote restoration' }, num('remote_h', 'Remote switching time (h)', 0.02, 0, 5, 0.01)), ...only({ task: 'reclosers' }, num('transient_percent', 'Faults that pass by themselves (%)', 70, 0, 100, 5)),
            ...only({ task: 'indices' }, tick('second_failures', 'Also a second failure during a repair', false), num('breaker_failure_percent', 'Breakers that fail to open (%)', 0, 0, 100, 0.1)),
            choice('protection', 'Breakers', [['auto', 'As drawn; typical ones when none is drawn'], ['feeder', 'One at the start of each feeder'], ['every', 'At both ends of every line and transformer']]),
            choice('isolation', 'Switches to isolate a fault', [['drawn', 'As drawn'], ['every', 'At both ends of every line']]), num('switching_h', 'Time to isolate and switch over (h)', 1, 0, 24, 0.1),
            tick('use_ties', 'Close open switches to supply from the other side', true), tick('check_backfeed', 'Only when voltage and loading allow it', true),
            section('Failures', 'Typical values: replace them with your own statistics'), num('line_rate', 'Overhead lines (per 100 km and year)', 5, 0, undefined, 'any'), num('line_repair', 'Repair of an overhead line (h)', 5, 0, undefined, 'any'), num('cable_rate', 'Cables (per 100 km and year)', 3, 0, undefined, 'any'),
            num('cable_repair', 'Repair of a cable (h)', 12, 0, undefined, 'any'), num('trafo_rate', 'Transformers (per year)', 0.005, 0, undefined, 'any'), num('trafo_repair', 'Replacing a transformer (h)', 48, 0, undefined, 'any'), num('bus_rate', 'Buses (per year)', 0, 0, undefined, 'any'), num('bus_repair', 'Repair of a bus (h)', 6, 0, undefined, 'any'),
            { id: 'element_rates', label: 'Own data for single elements: name; failures per year; repair hours', type: 'textarea', rows: 3, placeholder: 'Line 1; 0.2; 4' }, { id: 'customers', label: 'Customers: load; number', type: 'textarea', rows: 3, placeholder: 'Load 1; 250\nLoad 2; 80' },
            num('load_factor', 'Average load / load in the diagram', 1, 0.01, 1, 0.01), FREQUENCY]
    },
    tie_open_point: {
        title: 'Open Point Optimisation',
        menu: 'Open Point Optimisation (Lowest Losses)',
        description: '<strong>Where should a ring be open?</strong><br>Finds the open points with the lowest losses, with every bus supplied from one side and within the limits. An open point is a line with an open switch, or a line that is out of service.',
        progress: 'Comparing switching states…',
        parameters: [choice('candidates', 'Lines that may be opened', [['switched', 'Lines with a switch, and the ones open now'], ['all', 'Every line']]), num('min_vm_pu', 'Lowest voltage (p.u.)', 0.9, 0.3, 1.1, 0.01), num('max_loading_percent', 'Highest loading (%)', 100, 10, 300, 1),
            num('loss_hours', 'Hours of full losses per year', 4000, 0, 8760, 100), num('price_mwh', 'Price of energy (per MWh)', 80, 0, undefined, 1), FREQUENCY]
    },
    capacitor_placement: {
        title: 'Placement of Capacitors, Batteries and Regulators',
        menu: 'Placement of Capacitors, Batteries, Regulators',
        description: '<strong>Where does new equipment help most?</strong><br>Capacitors: placed as long as the saved losses are worth more than the bank. Battery: the smallest one that keeps a feeder within its limits over a day. ' +
            'Voltage regulator: the line start from which one regulator holds the voltage.',
        progress: 'Trying the places…',
        parameters: [choice('equipment', 'What to place', [['capacitor', 'Capacitors (lowest cost of losses)'], ['storage', 'A battery (keep the limits over the day)'], ['regulator', 'A line voltage regulator (keep the voltage band)']]),
            { id: 'bus_ids', label: 'Possible buses', type: 'buses', empty: 'none chosen: all buses' }, section('Limits'), num('min_vm_pu', 'Lowest voltage (p.u.)', 0.95, 0.3, 1.1, 0.01), num('max_vm_pu', 'Highest voltage (p.u.)', 1.05, 0.9, 1.5, 0.01), num('max_loading_percent', 'Highest loading (%)', 100, 10, 300, 1),
            section('Capacitors'), num('bank_kvar', 'Size of one bank (kvar)', 150, 1, undefined, 1), num('max_banks', 'Banks at most', 10, 1, 60, 1), num('max_places', 'Places at most', 3, 1, 20, 1), num('cost_per_kvar', 'Cost per kvar', 15, 0, undefined, 'any'),
            num('price_mwh', 'Price of energy (per MWh)', 80, 0, undefined, 1), num('loss_hours', 'Hours of full losses per year', 4000, 0, 8760, 100), num('lifetime', 'Lifetime (years)', 15, 1, 50, 1), num('interest_percent', 'Interest (%)', 5, 0, 30, 0.1),
            section('Battery and regulator'), num('cost_per_kw', 'Battery: cost per kW', 250, 0, undefined, 'any'), num('cost_per_kwh', 'Battery: cost per kWh', 300, 0, undefined, 'any'), num('efficiency_percent', 'Battery: efficiency of a full cycle (%)', 90, 30, 100, 1),
            num('target_pu', 'Regulator: voltage held behind it (p.u.)', 1, 0.9, 1.1, 0.01), choice('renewable', 'Static generators over the day', [['constant', 'Constant output as drawn'], ['solar', 'Solar day']]), num('cost_per_place', 'Fixed cost per place (all equipment)', 1000, 0, undefined, 'any'), FREQUENCY]
    },
    phase_balancing: {
        title: 'Phase Balancing',
        menu: 'Phase Balancing',
        description: '<strong>Which single-phase loads should move to another phase?</strong><br>Finds the fewest changes that spread the load over the phases, and shows the unbalance and the losses before and after. Needs Asymmetric Loads.',
        progress: 'Moving loads between the phases…',
        parameters: [num('max_moves', 'Loads to reconnect at most', 10, 1, 1000, 1), choice('swap', 'Allowed changes', [['rotate', 'Rotation (motors keep their direction)'], ['any', 'Any exchange of phases']]), FREQUENCY]
    },
    tap_optimisation: {
        title: 'Transformer Tap Optimisation',
        menu: 'Transformer Tap Optimisation',
        description: '<strong>Which fixed taps keep the voltage in its band all year?</strong><br>One tap position per transformer has to suit high load without generation and low load with full generation. Transformers need a tap range (Tap Min, Tap Max, Tap Step).',
        progress: 'Trying tap positions at high and low load…',
        parameters: [choice('goal', 'Within the band, prefer', [['voltage', 'Voltages close to the target'], ['losses', 'Low losses']]), num('min_vm_pu', 'Lowest voltage (p.u.)', 0.95, 0.3, 1.1, 0.01), num('max_vm_pu', 'Highest voltage (p.u.)', 1.05, 0.9, 1.5, 0.01), num('target_pu', 'Target voltage (p.u.)', 1, 0.8, 1.2, 0.01),
            optional('max_kv', 'Only buses up to this voltage (kV)', 'Empty: all buses.'), section('High load', 'In % of the values in the diagram'), num('high_load', 'Loads (%)', 100, 0, 300, 5), num('high_gen', 'Static generators (%)', 0, 0, 300, 5),
            section('Low load', 'In % of the values in the diagram'), num('low_load', 'Loads (%)', 25, 0, 300, 5), num('low_gen', 'Static generators (%)', 100, 0, 300, 5), FREQUENCY]
    },
    cable_sizing: {
        title: 'Cable and Line Sizing',
        menu: 'Cable and Line Sizing',
        description: '<strong>The smallest standard type for every line.</strong><br>Each type has to carry the load current, withstand the short circuit and keep the voltage. For the exact rating of a laid cable use Cable Current Rating (IEC 60287).',
        progress: 'Sizing the lines…',
        parameters: [num('derating', 'Rating factor for the laying conditions', 0.8, 0.1, 1.5, 0.01), num('reserve_percent', 'Reserve on the current (%)', 0, 0, 200, 5), choice('conductor', 'Conductor', [['any', 'Aluminium or copper'], ['al', 'Aluminium'], ['cu', 'Copper']]), num('max_parallel', 'Parallel systems at most', 3, 1, 8, 1),
            tick('allow_smaller', 'Also propose smaller types than drawn', true), tick('check_voltage', 'Keep the lowest voltage', true), num('min_vm_pu', 'Lowest voltage (p.u.)', 0.95, 0.5, 1, 0.01), tick('check_short_circuit', 'Check the heating by a short circuit', true),
            num('clearing_s', 'Fault clearing time (s)', 0.5, 0.01, 10, 0.05),
            rows('catalogue', 'Own types: name; kV; mm²; A; Ω/km; X Ω/km; nF/km; cable or line', 4, 'My cable 150 Al; 20; 150; 319; 0.206; 0.122; 250; cable', 'Empty: the standard types. With own types only these are used.'), FREQUENCY]
    },
    // ------------------------------------------------------------------ operation and network tools
    unit_commitment: {
        title: 'Unit Commitment',
        menu: 'Unit Commitment',
        description: '<strong>Which generators should run in which hour?</strong><br>Finds the cheapest schedule with minimum powers, start costs, minimum running times, ramps, reserve and the ratings of the lines.',
        progress: 'Searching the cheapest schedule…',
        parameters: [num('hours', 'Hours', 24, 1, 72, 1), { id: 'units', label: 'Units', type: 'textarea', rows: 7, value: unitRows, description: 'One row per unit; empty cells take the default. The External Grid is an import with its price.' },
            { id: 'load_profile', label: 'Load per hour (1 = the diagram)', type: 'text', value: '', description: 'Numbers separated by spaces. Empty: a typical day.' }, choice('renewable', 'Static generators', [['constant', 'Constant output as drawn'], ['solar', 'Solar day']]),
            { id: 'renewable_profile', label: 'Own profile of the static generators', type: 'text', value: '', description: 'Numbers separated by spaces. Empty: the choice above.' }, { id: 'batteries', label: 'Batteries: name; MW; MWh; efficiency %; charge at the start %', type: 'textarea', rows: 2, placeholder: 'Bus 5; 10; 20; 90; 50', description: 'The name is a Storage element or a bus of the diagram.' },
            num('reserve_percent', 'Spinning reserve (% of the load)', 5, 0, 100, 1),
            tick('network', 'Respect the ratings of lines and transformers', true), tick('n1', 'Also after any single line or transformer outage (N-1)', false), num('max_loading_percent', 'Highest loading (%)', 100, 10, 300, 1), FREQUENCY]
    },
    network_reduction: {
        title: 'Network Reduction',
        menu: 'Network Reduction (Equivalent)',
        description: '<strong>Replace the network around your study area by an equivalent.</strong><br>Tick the buses to keep. The rest becomes impedances and ward equivalents at the boundary, with the same load flow inside the area. The reduced network can be downloaded and opened as a diagram.',
        progress: 'Eliminating the outer buses…',
        parameters: [{ id: 'bus_ids', label: 'Buses to keep', type: 'buses' }, choice('equivalent', 'Equivalent', [['ward', 'Ward: impedances, shunts and constant powers'], ['xward', 'Extended ward: also holds the voltage at the boundary'], ['load', 'Loads only'], ['rei', 'REI: one node for the generation and one for the load outside']]), num('max_impedance_pu', 'Leave out links with a higher impedance (p.u. on 100 MVA)', 500, 1, undefined, 1), FREQUENCY],
        validate: (v) => (!v.bus_ids ? 'Tick the buses to keep.' : '')
    },
    line_constants: {
        title: 'Overhead Line Constants',
        menu: 'Overhead Line Constants (from the Tower)',
        network: false,
        description: '<strong>R, X and C of an overhead line from its geometry.</strong><br>Positive and zero sequence with earth return, bundles and earth wires, for the fields of the Line element. This study does not read the diagram.',
        progress: 'Calculating the line constants…',
        parameters: [{
            id: 'conductors', label: 'Conductors: name; horizontal position (m); height at the tower (m)', type: 'textarea', rows: 6, value: 'A; -4; 18\nB; 0; 18\nC; 4; 18\nE; 0; 23',
            description: 'Three phases for one circuit, six for two (A1, B1, C1, A2, B2, C2). Names that start with E or G are earth wires.'
        }, num('voltage_kv', 'Rated voltage (kV)', 110, 0.1, 1500, 'any'), num('earth_resistivity', 'Earth resistivity (Ωm)', 100, 1, 100000, 1), section('Phase conductor'), num('diameter_mm', 'Diameter (mm)', 21.8, 0.1, 100, 'any'), num('r_ohm_km', 'AC resistance (Ω/km)', 0.12, 0, 50, 'any'),
        optional('gmr_mm', 'Geometric mean radius (mm)', 'Empty: 0.809 of the radius (aluminium with steel core).'), num('bundle', 'Conductors per phase', 1, 1, 8, 1), num('bundle_spacing_cm', 'Distance in the bundle (cm)', 40, 1, 200, 1), num('sag_m', 'Sag (m)', 6, 0, 100, 0.1),
        section('Earth wire'), num('earth_diameter_mm', 'Diameter (mm)', 15.7, 0.1, 100, 'any'), num('earth_r_ohm_km', 'AC resistance (Ω/km)', 0.3, 0, 100, 'any'), num('earth_sag_m', 'Sag (m)', 5, 0, 100, 0.1), FREQUENCY],
        validate: (v) => (!String(v.conductors || '').trim() ? 'Enter the conductors.' : '')
    },
    grid_export: {
        title: 'Export Network (CIM, PSS/E, MATPOWER, UCTE)',
        menu: 'Export Network (CIM, PSS/E, MATPOWER, UCTE)',
        button: 'Create files',
        description: '<strong>Use the network in another program.</strong><br>Creates CIM files (CGMES 2.4.15: EQ, SSH, TP, SV), a PSS/E RAW file (version 33), a MATPOWER case and, for transmission voltages, a UCTE file with the load flow data of the diagram. To read such files, use File &gt; Import with a .raw, .m or .uct file, or File &gt; Import CIM (CGMES).',
        progress: 'Writing the files…',
        parameters: [FREQUENCY]
    },
    redispatch: {
        title: 'Redispatch',
        menu: 'Redispatch (Remove Overloads)',
        description: '<strong>Which generators have to move to remove the overloads, and what does it cost?</strong><br>Finds the cheapest change of generation that keeps every line and transformer within its rating, also after any single outage.',
        progress: 'Searching the cheapest redispatch…',
        parameters: [tick('n1', 'Also after any single line or transformer outage (N-1)', true), num('max_loading_percent', 'Highest loading (%)', 100, 10, 300, 1), num('cost_up', 'Raising a generator (per MWh)', 100, -1000, undefined, 'any'), num('cost_down', 'Lowering a generator (per MWh)', 20, -1000, undefined, 'any'),
            num('cost_shedding', 'Shedding load (per MWh)', 5000, 0, undefined, 'any'), { id: 'units', label: 'Own data: generator; raising; lowering; min MW; max MW', type: 'textarea', rows: 4, placeholder: 'Gen 1; 80; 10; 20; 200' }, FREQUENCY]
    },
    outage_planning: {
        title: 'Outage Planning',
        menu: 'Outage Planning',
        description: '<strong>Do the planned outages fit together?</strong><br>Checks every period in which something is out of service, and what one more failure would do in that time. Shows a time plan.',
        progress: 'Checking every period…',
        parameters: [{ id: 'outages', label: 'Planned outages: element; start; end; reason; repeat', type: 'textarea', rows: 7, placeholder: 'Line 1; 2027-03-01; 2027-03-05; maintenance\nTransformer 2; 2027-03-04 08:00; 2027-03-04 16:00; tap changer; weekly x 3', description: 'Repeat: daily, weekly or monthly, then x and the number of times. Empty: once.' }, tick('n1', 'Also with one more failure (N-1)', true), ...limits(0.9, 1.1), FREQUENCY],
        validate: (v) => (!String(v.outages || '').trim() ? 'Enter the planned outages, one per line.' : '')
    },
    feeder_analysis: {
        title: 'Feeder Analysis',
        menu: 'Feeder Analysis (Voltage Profile, Coincidence)',
        description: '<strong>Voltage along the feeders.</strong><br>Draws the voltage over the distance; scales the loads of a feeder to a measured power; or calculates low-voltage feeders with the coincidence of many customers.',
        progress: 'Following the feeders…',
        parameters: [choice('task', 'What to calculate', [['profile', 'Voltage profile with the loads of the diagram'], ['scale', 'Scale the loads of one feeder to a measured power'], ['coincidence', 'Coincident load of many customers (radial networks)']]),
            { id: 'line_id', label: 'First line of the measured feeder', type: 'line', when: { task: 'scale' } }, ...only({ task: 'scale' }, optional('measured_kw', 'Measured power there (kW)')), ...only({ task: 'coincidence' }, num('g_infinity', 'Coincidence of very many customers', 0.2, 0.01, 1, 0.01),
                rows('customers', 'Customers: load; number; peak of one customer in kW', 4, 'Load 1; 24; 8\nLoad 2; 12; 8')), num('min_vm_pu', 'Lowest voltage (p.u.)', 0.9, 0.3, 1.1, 0.01), num('max_vm_pu', 'Highest voltage (p.u.)', 1.1, 0.9, 1.5, 0.01), FREQUENCY],
        validate: (v) => (v.task === 'coincidence' && !String(v.customers || '').trim() ? 'Enter the customers per load.' : '')
    },
    energy_yield: {
        title: 'Energy Yield',
        menu: 'Energy Yield of a Wind or Solar Park',
        description: '<strong>How much energy does the park deliver in a year?</strong><br>Load flow for every wind speed or solar output, weighted with its hours: energy, network losses, full-load hours and revenue. Wind Turbine elements use their own power curve.',
        progress: 'Load flow for every state…',
        parameters: [choice('resource', 'Resource', [['wind', 'Wind (Weibull distribution)'], ['solar', 'Solar (typical duration curve)']]), num('mean_wind', 'Mean wind speed at hub height (m/s)', 9, 1, 25, 0.1), num('weibull_k', 'Weibull shape factor k', 2, 0.5, 10, 0.1), num('wake_percent', 'Wake losses (%)', 8, 0, 60, 0.5),
            num('full_load_hours', 'Solar: full-load hours', 1000, 50, 3500, 10), num('availability_percent', 'Availability (%)', 97, 1, 100, 0.5), num('price_mwh', 'Price of energy (per MWh)', 70, 0, undefined, 1), FREQUENCY]
    },
    site_hourly: {
        title: 'Site Study: DC Power Flow for 8,760 Hours',
        menu: 'Site Study: DC Power Flow for 8,760 Hours',
        description: '<strong>In which hours of the year can the network serve one site?</strong><br>DC power flow for every hour, with load, wind, sun and the site changing from hour to hour: the hours in which a line or transformer is overloaded, the power available at the site, and what limits it, also with any one line or transformer out of service (N-1). Made for large cases, such as a PSS/E planning case with thousands of buses.',
        progress: 'DC power flow for 8,760 hours…',
        button: 'Run 8,760 hours',
        parameters: [section('Site'), { id: 'bus_id', label: 'Bus where the site is connected', type: 'bus', description: 'Select the bus on the diagram before you open this window to have it chosen here.' },
            num('site_load_mw', 'Highest load of the site (MW)', 300, 0, undefined, 1), choice('site_load_shape', 'Load over the year', [['data_center', 'Data centre: nearly constant, more cooling on hot days'], ['constant', 'Constant'], ['day_shift', 'Working days, 7 to 18 h'], ['system', 'Like the load of the network']], 'select'),
            num('site_generation_mw', 'Rated generation at the site (MW)', 0, 0, undefined, 1), choice('site_generation_shape', 'Generation over the year', [['solar', 'Sun'], ['wind', 'Wind'], ['constant', 'Constant']], 'select'),
            section('Network over the year', 'The case is taken as the peak hour. Without a table, load, wind and sun follow typical shapes of a hot-summer system.'),
            { ...rows('hourly_table', 'Hourly values (CSV, one header line, 8,760 rows)', 4, 'load;wind;solar;site_load_mw\n0.52;0.31;0;280', 'Columns, all optional: load, wind, solar, site_load_mw, site_generation_mw. "load:COAST" is the load of the area or zone COAST of the case. MW or p.u.; the highest value of a load column is the load of the case.'), file: '.csv,.txt' },
            { id: 'wind_names', label: 'Wind farms: part of the name', type: 'text', value: 'wind, wnd', description: 'Wind machines of a PSS/E case are found without it.' }, { id: 'solar_names', label: 'Solar plants: part of the name', type: 'text', value: 'solar, sun, pv' },
            num('load_factor_percent', 'Load of the network (% of the case)', 100, 1, 300, 1),
            section('Limits'), num('limit_percent', 'Highest loading (% of the rating)', 100, 10, 200, 1), num('lowest_kv', 'Watch lines and transformers from (kV)', 60, 0, undefined, 1),
            num('cutoff_percent', 'Watch them when they carry this share of the site\'s power or more (%)', 3, 0.1, 50, 0.1), tick('only_new', 'Do not count overloads that exist without the site', false),
            section('Outages (N-1)', 'Every hour is calculated again with each line and transformer out of service, one at a time. On a network of thousands of buses this can take a minute or more.'),
            tick('n_1', 'Include the outage of any one line or transformer', false), num('outage_limit_percent', 'Highest loading after an outage (% of the rating)', 100, 10, 200, 1), FREQUENCY],
        validate: (v) => (!v.bus_id ? 'Choose the bus where the site is connected.' : !(Number(v.site_load_mw) > 0) && !(Number(v.site_generation_mw) > 0) && !/site_(load|generation)_mw/i.test(String(v.hourly_table || '')) ? 'Enter the load or the generation of the site.' : '')
    },
    generation_adequacy: {
        title: 'Generation Adequacy',
        menu: 'Generation Adequacy (LOLE)',
        description: '<strong>How often can the power plants not cover the load?</strong><br>Loss of load expectation and energy not supplied from the forced outage rates, and the capacity credit of wind or solar.',
        progress: 'Combining the outages of all units…',
        parameters: [{ id: 'units', label: 'Power plants: name; MW; forced outage rate %; number', type: 'textarea', rows: 7, value: ({ graph, listDiagramElements }) => listDiagramElements(graph, ['Generator']).map((g) => `${g.label}; ${parseFloat(g.cell.value?.getAttribute?.('max_p_mw')) || parseFloat(g.cell.value?.getAttribute?.('sn_mva')) || parseFloat(g.cell.value?.getAttribute?.('p_mw')) || 100}; 5; 1`).join('\n') },
            optional('peak_mw', 'Peak load (MW)', 'Empty: the load of the diagram.'), num('target_h', 'Target LOLE (hours a year)', 3, 0, 1000, 0.1), num('weekend_percent', 'Weekend load (% of a weekday)', 80, 10, 100, 1), num('season_percent', 'Lowest season below the highest (%)', 25, 0, 90, 1),
            { id: 'load_values', label: 'Own load values (one per period)', type: 'text', value: '', description: 'Numbers separated by spaces, for example daily peaks. Empty: a typical year.' }, section('Wind or solar'), num('renewable_mw', 'Installed power (MW)', 0, 0, undefined, 'any'), choice('renewable', 'Type', [['wind', 'Wind'], ['solar', 'Solar']]), num('mean_wind', 'Mean wind speed (m/s)', 7.5, 1, 20, 0.1)],
        validate: (v) => (!String(v.units || '').trim() ? 'Enter the power plants.' : '')
    },
    investment_comparison: {
        title: 'Investment Comparison',
        menu: 'Investment Comparison (Net Present Cost)',
        network: false,
        description: '<strong>Which variant is cheapest over its life, and when should it be built?</strong><br>Compares investment, losses, interruptions and upkeep as net present cost. The first variant is the reference. This study does not read the diagram.',
        progress: 'Discounting the costs…',
        parameters: [{ id: 'variants', label: 'Variants: name; investment; upkeep a year; losses MWh a year; not supplied MWh a year; life in years', type: 'textarea', rows: 5, value: 'Leave as it is; 0; 0; 900; 12; 40\nSecond cable; 450000; 2000; 520; 3; 40\nNew transformer; 300000; 1500; 640; 9; 35' }, num('interest_percent', 'Interest (%)', 6, 0, 50, 0.1),
            num('years', 'Period (years)', 30, 1, 80, 1), num('price_mwh', 'Value of losses (per MWh)', 80, 0, undefined, 1), num('price_growth_percent', 'Rise of the price a year (%)', 0, -20, 30, 0.1), num('price_ens_mwh', 'Cost of energy not supplied (per MWh)', 5000, 0, undefined, 1), num('load_growth_percent', 'Load growth a year (%)', 0, -10, 20, 0.1)],
        validate: (v) => (!String(v.variants || '').trim() ? 'Enter at least two variants.' : '')
    },
    motor_identification: {
        title: 'Motor Parameter Identification',
        menu: 'Motor Parameters from the Data Sheet',
        network: false,
        description: '<strong>Equivalent circuit of an induction motor.</strong><br>Finds resistances and reactances of a double-cage motor from its data sheet and draws torque and current over the speed. This study does not read the diagram.',
        progress: 'Fitting the circuit…',
        parameters: [num('voltage_kv', 'Rated voltage (kV)', 6, 0.05, 50, 'any'), num('p_kw', 'Rated power (kW)', 500, 0.1, undefined, 'any'), num('cos_phi', 'Power factor', 0.88, 0.3, 0.99, 0.001), num('efficiency_percent', 'Efficiency (%)', 95, 30, 99.9, 0.1), num('pole_pairs', 'Pole pairs', 2, 1, 30, 1), num('speed_rpm', 'Rated speed (rpm)', 1485, 1, 4000, 0.1),
            num('i_start', 'Starting current / rated current', 6, 1.5, 15, 0.1), num('t_start', 'Starting torque / rated torque', 1.2, 0.05, 6, 0.05), num('t_max', 'Breakdown torque / rated torque', 2.3, 1.05, 8, 0.05), FREQUENCY]
    },
    flickermeter: {
        title: 'Flickermeter (IEC 61000-4-15)',
        menu: 'Flickermeter (IEC 61000-4-15)',
        network: false,
        description: '<strong>Short-term flicker Pst of a voltage.</strong><br>From a recording (RMS or instantaneous values) or from regular voltage steps. This study does not read the diagram.',
        progress: 'Filtering the voltage…',
        parameters: [choice('source', 'Voltage', [['steps', 'Regular voltage steps'], ['rms', 'Recording of RMS values'], ['instantaneous', 'Recording of instantaneous values']]), num('change_percent', 'Steps: voltage change (%)', 1, 0.01, 50, 'any'), num('changes_per_minute', 'Steps: changes per minute', 10, 0.1, 2400, 'any'),
            { id: 'samples', label: 'Recording: time in s; voltage', type: 'textarea', rows: 5, file: '.csv,.txt', placeholder: '0.00; 230.1\n0.01; 230.0' }, choice('lamp', 'Lamp', [['230', '230 V'], ['120', '120 V']]), num('limit_pst', 'Limit for Pst', 1, 0.05, 10, 0.05), FREQUENCY],
        validate: (v) => (v.source !== 'steps' && !String(v.samples || '').trim() ? 'Load a file or paste the recording.' : '')
    },
    harmonic_filter: {
        title: 'Harmonic Filter Design',
        menu: 'Harmonic Filter Design',
        network: false,
        description: '<strong>Capacitor, reactor and resistor of a filter.</strong><br>Sizes a single-tuned, double-tuned or high-pass filter for a reactive power and shows the voltage distortion with and without it, the resonance with the grid and the rating of the capacitor. This study does not read the diagram.',
        progress: 'Sizing the filter…',
        parameters: [choice('filter', 'Type', [['single', 'Single-tuned'], ['double', 'Double-tuned'], ['high_pass', 'Damped high-pass']]), num('voltage_kv', 'Voltage (kV)', 20, 0.1, 800, 'any'), num('q_mvar', 'Reactive power (MVAr)', 2, 0.0001, undefined, 'any'), num('tuning_order', 'Tuned to order', 4.85, 1.2, 60, 0.01), ...only({ filter: 'double' }, num('second_order', 'Second tuned order', 6.8, 1.2, 60, 0.01)), num('quality', 'Quality factor', 50, 0.5, 500, 'any', 'About 30 to 80 for single-tuned, 1 to 5 for high-pass.'),
            num('sk_mva', 'Short-circuit power of the grid (MVA)', 250, 0.01, undefined, 'any'), num('grid_rx', 'R/X of the grid', 0.1, 0, 10, 0.01), { id: 'harmonics', label: 'Harmonic source: order; current (A)', type: 'textarea', rows: 5, value: '5; 20\n7; 12\n11; 7\n13; 5' }, FREQUENCY]
    },
    transformer_harmonics: {
        title: 'Transformer Loading by Harmonics',
        menu: 'Transformer Loading by Harmonics (K-Factor)',
        network: false,
        description: '<strong>How much can a transformer carry with harmonic currents?</strong><br>Harmonic loss factor and K-factor (IEEE C57.110, UL 1562) and the European factor K. This study does not read the diagram.',
        progress: 'Adding the losses…',
        parameters: [num('s_kva', 'Rated power (kVA)', 1000, 0.1, undefined, 'any'), { id: 'harmonics', label: 'Currents: order; % of the fundamental', type: 'textarea', rows: 6, value: '3; 5\n5; 20\n7; 14\n11; 9\n13; 8' }, num('eddy_percent', 'Winding eddy losses (% of the I²R losses)', 8, 0, 50, 'any'), num('eddy_share', 'European method: e', 0.1, 0, 0.5, 0.01), num('exponent', 'European method: q', 1.7, 1, 2, 0.05)]
    },
    // ------------------------------------------------------------------ options of existing windows
    contingency_cases: {
        title: 'Contingency Analysis: Own Cases',
        window: 'ContingencyDialog',
        progress: 'Solving the cases…'
    },
    multiple_faults: {
        title: 'Several Faults and Open Conductors',
        window: 'ShortCircuitDialog',
        progress: 'Combining the faults…'
    },
    arc_flash_dguv: {
        title: 'Arc Flash: Arc Energy Method',
        window: 'ArcFlashDialog',
        progress: 'Calculating the arc energy…'
    },
    probabilistic_dispatch: {
        title: 'Probabilistic Optimal Dispatch',
        window: 'OptimalPowerFlowDialog',
        progress: 'Dispatching the samples…'
    },
    // ------------------------------------------------------------------ transmission
    loop_flows: {
        title: 'Loop Flows and Transit',
        menu: 'Loop Flows and Transit',
        description: '<strong>Whose power flows through a line?</strong><br>Splits the flow of every line into trade inside its area, import and export, transit and loop flow. Every area covers its own load first; the rest is exchanged with the other areas.',
        progress: 'Splitting the flows…',
        parameters: [rows('areas', 'Areas, one per line: name; bus; bus; ...', 5, 'North; Bus 1; Bus 2; Bus 3\nSouth; Bus 4; Bus 5'), FREQUENCY],
        validate: (v) => (!String(v.areas || '').trim() ? 'Enter at least two areas, one per line.' : '')
    },
    reactive_optimisation: {
        title: 'Reactive Power Optimisation',
        menu: 'Reactive Power Optimisation',
        description: '<strong>Which voltage set points, taps and shunt steps give the lowest losses?</strong><br>Moves generators, tap changers and switched shunts in real steps until nothing improves any more, within voltage, loading and reactive limits.',
        progress: 'Trying voltages, taps and steps…',
        parameters: [choice('goal', 'Goal', [['losses', 'Lowest losses'], ['reserve', 'Most reactive reserve in the generators']]), tick('use_generators', 'Voltage set points of the generators', true), tick('use_taps', 'Transformer taps', true), tick('use_shunts', 'Steps of the shunts', true), tick('move_grid_voltage', 'Also the voltage of the External Grid', false),
            num('voltage_step', 'Step of the set points (p.u.)', 0.005, 0.001, 0.05, 0.001), num('min_vm_pu', 'Lowest voltage (p.u.)', 0.95, 0.3, 1.1, 0.01), num('max_vm_pu', 'Highest voltage (p.u.)', 1.05, 0.9, 1.5, 0.01), num('max_loading_percent', 'Highest loading (%)', 100, 10, 300, 1), FREQUENCY]
    },
    // ------------------------------------------------------------------ stability
    frequency_response: {
        title: 'Frequency after a Loss of Generation',
        menu: 'Frequency after a Loss of Generation',
        description: '<strong>How low does the frequency go when a power station trips?</strong><br>Inertia, governors, secondary control and load shedding relays of one system. Of the diagram only the load is used.',
        progress: 'Following the frequency…',
        parameters: [num('lost_mw', 'Generation that is lost (MW)', 300, 0.001, undefined, 'any'), optional('demand_mw', 'Load of the system (MW)', 'Empty: the load of the diagram.'),
            rows('units', 'Units that stay: name; MVA; inertia H (s); droop (%); reserve (MW); governor time (s); turbine time (s)', 6, '', 'Droop and reserve empty: the unit gives inertia only. Wind and solar plants without droop control do not belong here.', 'Hydro; 1500; 3.5; 4; 300; 0.3; 2\nGas; 1200; 5; 5; 200; 0.2; 0.5\nSteam; 2000; 6; 5; 100; 0.2; 0.4'),
            rows('relays', 'Load shedding: frequency in Hz or rate in Hz/s; delay (s); load (%)', 4, '49.0; 0.15; 10\n48.8; 0.15; 10\n1.5 Hz/s; 0.2; 10'), num('load_damping', 'Self-regulation of the load (% per Hz)', 2, 0, 10, 0.1), num('deadband_mhz', 'Dead band of the governors (mHz)', 10, 0, 500, 1),
            optional('min_frequency', 'Lowest allowed frequency (Hz)', 'Empty: 2 % below the rated one.'), section('Secondary control', '0 MW: none'), num('secondary_mw', 'Secondary reserve (MW)', 0, 0, undefined, 'any'), num('secondary_delay', 'Starts after (s)', 30, 0, 600, 1), num('secondary_time', 'Fully there after another (s)', 300, 5, 3600, 1), num('seconds', 'Time shown (s)', 60, 5, 1800, 5), FREQUENCY],
        validate: (v) => (!(Number(v.lost_mw) > 0) ? 'Enter the generation that is lost.' : (!String(v.units || '').trim() ? 'Enter the units that stay connected.' : ''))
    },
    critical_clearing: {
        title: 'Critical Fault Clearing Time',
        menu: 'Critical Fault Clearing Time',
        description: '<strong>How fast must the protection be to keep the generators in step?</strong><br>Three-phase faults at both ends of every line, cleared by opening the line. Classical generator model; for controllers and one fault in detail use Transient Stability.',
        progress: 'Searching the clearing time of every line…',
        parameters: [{ id: 'line_id', label: 'Line', type: 'line', empty: 'All lines' }, num('clearing_ms', 'Clearing time of the protection (ms)', 100, 1, 5000, 1), num('min_kv', 'Lines from this voltage up (kV)', 60, 0, undefined, 1),
            rows('machines', 'Own data: generator; H (s); transient reactance (p.u.)', 4, 'Generator 1; 4.0; 0.25', 'Empty: H = 4 s and typical reactances.'), num('longest_ms', 'Longest time to try (ms)', 1000, 50, 5000, 10), num('seconds', 'Time followed after the fault (s)', 2, 0.5, 10, 0.5), FREQUENCY]
    },
    // ------------------------------------------------------------------ protection
    differential_protection: {
        title: 'Transformer Differential Protection',
        menu: 'Transformer Differential Protection',
        description: '<strong>Pickup, slopes and high-set stage of the differential relay.</strong><br>Set from the tap range, the current transformers and the fault currents, and checked in the tripping diagram with load, faults outside and inside, and inrush.',
        progress: 'Setting the relay…',
        parameters: [{ id: 'trafo_id', label: 'Transformer', type: 'element', shapes: ['Transformer'], empty: 'All two-winding transformers' }, num('ct_error_percent', 'Error of the current transformers at high current (%)', 10, 0, 50, 1), num('mismatch_percent', 'Error of the ratio matching (%)', 2, 0, 20, 0.5), num('margin_percent', 'Safety margin (%)', 5, 0, 30, 1),
            num('knee', 'Second slope from (× rated current)', 4, 1, 20, 0.5), num('inrush', 'Inrush current (× rated current)', 10, 1, 30, 0.5), FREQUENCY]
    },
    // ------------------------------------------------------------------ distribution
    backbone: {
        title: 'Backbone of the Feeders',
        menu: 'Backbone of the Feeders',
        description: '<strong>Which way through each feeder deserves the strong cable and the remote switches?</strong><br>Finds the main way from the substation to the best open tie, and the reserve it has to supply the neighbour.',
        progress: 'Following the feeders…',
        parameters: [choice('criterion', 'Choose the way with', [['load', 'The most load along it'], ['section', 'The largest cross-section'], ['length', 'The shortest length']]), FREQUENCY]
    },
    // ------------------------------------------------------------------ lines
    line_rating: {
        title: 'Weather-Dependent Line Rating',
        menu: 'Weather-Dependent Line Rating',
        description: '<strong>How much can an overhead line carry in this weather?</strong><br>Heat balance of the conductor after the method of IEEE 738, compared with the weather behind the rating in the diagram. Cables are left out: use Cable Current Rating.',
        progress: 'Balancing the heat of the conductors…',
        parameters: [{ id: 'line_ids', label: 'Lines', type: 'lines', empty: 'none chosen: all overhead lines' }, section('Weather now'), num('air_c', 'Air (°C)', 25, -50, 60, 1), num('wind_ms', 'Wind (m/s)', 0.6, 0, 40, 0.1), num('wind_angle', 'Angle between wind and line (°)', 90, 0, 90, 5), num('sun_w', 'Sun (W/m²)', 1000, 0, 1400, 50),
            section('Weather behind the rating in the diagram'), num('rated_air_c', 'Air (°C)', 35, -50, 60, 1), num('rated_wind_ms', 'Wind across the line (m/s)', 0.6, 0, 40, 0.1), num('rated_sun_w', 'Sun (W/m²)', 900, 0, 1400, 50),
            section('Conductor'), num('conductor_c', 'Highest temperature (°C)', 80, 30, 250, 5), optional('diameter_mm', 'Diameter (mm)', 'Empty: estimated from the resistance.'), num('emissivity', 'Emissivity', 0.5, 0.1, 1, 0.05), num('absorptivity', 'Absorptivity', 0.5, 0.1, 1, 0.05), num('altitude_m', 'Altitude (m)', 0, 0, 5000, 10), FREQUENCY]
    },
    // ------------------------------------------------------------------ scripts and model fitting
    script: {
        title: 'Script',
        menu: 'Script',
        button: 'Run',
        description: '<strong>Your own calculation on the network of the diagram.</strong><br>A small subset of Python: variables, lists, if, for, while, functions. The diagram itself is not changed.<br>' +
            'Network: <code>elements(kind)</code>, <code>get(kind, name, column)</code>, <code>change(kind, name, column, value)</code>, <code>reset()</code>. ' +
            'Results: <code>load_flow()</code>, <code>voltage(bus)</code>, <code>loading(name)</code>, <code>losses()</code>, <code>lowest_voltage()</code>, <code>highest_voltage()</code>, <code>highest_loading()</code>, <code>result(kind, name, column)</code>, <code>short_circuit(bus, fault, case)</code>, <code>study(name, setting=value)</code>. ' +
            'Output: <code>show(...)</code>, <code>table(title, rows, columns)</code>, <code>chart(title, x, y, x_label, y_label)</code>, <code>mark(kind, name, text)</code>. ' +
            'Kinds: bus, line, transformer, load, generator, static_generator, external_grid, shunt, storage, switch, motor.',
        progress: 'Running the script…',
        parameters: [{
            ...rows('script', 'Script', 18, '', '', "# Raise all loads step by step and watch the network\nstart = {}\nfor name in elements('load'):\n    start[name] = [get('load', name, 'p_mw'), get('load', name, 'q_mvar')]\n\nrows = []\nfor percent in range(50, 151, 10):\n    for name in start:\n        change('load', name, 'p_mw', start[name][0] * percent / 100)\n        change('load', name, 'q_mvar', start[name][1] * percent / 100)\n    if load_flow():\n        rows.append([percent, lowest_voltage(), highest_loading(), losses()])\n    else:\n        show(f'No solution at {percent} %')\n\ntable('Load steps', rows, ['Load (%)', 'Lowest voltage (p.u.)', 'Highest loading (%)', 'Losses (MW)'])\nchart('Lowest voltage', [r[0] for r in rows], [r[1] for r in rows], 'Load (%)', 'p.u.')\n"),
            file: '.txt,.py', keep: true
        }, FREQUENCY],
        validate: (v) => (!String(v.script || '').trim() ? 'Write a script first.' : '')
    },
    neural_load_flow: {
        title: 'Neural Network for Load Flows',
        menu: 'Neural Network for Load Flows',
        description: '<strong>Thousands of load cases in a moment.</strong><br>A small neural network learns the load flow of this network from some hundred solved cases, is tested on cases it has never seen, and then answers the rest. The worst cases are calculated again with the real load flow.',
        progress: 'Solving the training cases and training…',
        parameters: [num('cases', 'Load cases to answer', 20000, 100, 200000, 100), num('training', 'Load flows to learn from', 600, 100, 3000, 50), section('Range of the load', 'In % of the values in the diagram'), num('load_low_percent', 'From (%)', 30, 0, 300, 5), num('load_high_percent', 'To (%)', 120, 1, 400, 5),
            section('Range of the generation', 'In % of the values in the diagram'), num('gen_low_percent', 'From (%)', 0, 0, 300, 5), num('gen_high_percent', 'To (%)', 100, 1, 400, 5), num('own_share_percent', 'Share that every element varies on its own (%)', 30, 0, 100, 5),
            section('Limits'), num('vm_min', 'Lowest voltage (p.u.)', 0.95, 0.5, 1, 0.01), num('vm_max', 'Highest voltage (p.u.)', 1.05, 1, 1.5, 0.01), num('loading_limit', 'Highest loading (%)', 100, 1, 1000, 1),
            section('Training'), num('hidden', 'Neurons per layer', 48, 4, 256, 4), num('epochs', 'Passes through the training cases', 300, 10, 2000, 10), FREQUENCY]
    },
    parameter_identification: {
        title: 'Parameter Identification from Measurements',
        menu: 'Element Parameters from Measurements',
        description: '<strong>Which data make the model follow the measurements?</strong><br>Changes the parameters you name until the load flow agrees with measured voltages, powers and currents of one or more operating points, and says when the measurements cannot tell.',
        progress: 'Fitting the parameters…',
        parameters: [rows('unknown', 'Parameters to find: element; column; lower limit; upper limit', 4, 'Line 1; r_ohm_per_km; 0.05; 0.5\nLine 1; x_ohm_per_km; 0.1; 0.6\nTransformer 1; vk_percent; 8; 16', 'Columns are the names of the calculation, for example r_ohm_per_km, x_ohm_per_km, c_nf_per_km, vk_percent, vkr_percent, tap_pos, vm_pu, p_mw, q_mvar.'),
            rows('operating_points', 'Operating points: case; element; column; value', 5, 'morning; Load 1; p_mw; 12\nmorning; Load 1; q_mvar; 3\nevening; Load 1; p_mw; 31', 'What was different from the diagram in each case. Empty: the diagram as drawn.'),
            rows('measurements', 'Measurements: case; element; quantity; value; standard deviation', 7, 'morning; Bus 3; vm_pu; 1.012\nmorning; Line 1; p_from_mw; 12.2\nevening; Bus 3; vm_pu; 0.981', 'Quantities: vm_pu, va_degree, p_from_mw, q_from_mvar, p_to_mw, q_to_mvar, i_ka, p_hv_mw, q_hv_mvar, p_lv_mw, q_lv_mvar, i_hv_ka, i_lv_ka, p_mw, q_mvar, pl_mw, loading_percent.'), FREQUENCY],
        validate: (v) => (!String(v.unknown || '').trim() ? 'Name at least one parameter to find.' : (!String(v.measurements || '').trim() ? 'Enter the measurements.' : ''))
    },
    step_identification: {
        title: 'Controller Constants from a Step Response',
        menu: 'Controller Constants from a Step Response',
        network: false,
        description: '<strong>Gain, time constant, damping and dead time from a recording.</strong><br>Fits a first- and a second-order model to the answer of a controller or plant after a step. This study does not read the diagram.',
        progress: 'Fitting the response…',
        parameters: [{ ...rows('recording', 'Recording: time (s); value', 8, '0.00; 1.000\n0.02; 1.000\n0.04; 1.013'), file: '.csv,.txt' }, num('step_time', 'Time of the step (s)', 0, -1000000, undefined, 'any'), num('step_size', 'Size of the step', 1, -1000000, undefined, 'any'), choice('order', 'Model', [['auto', 'The better one'], ['first', 'First order'], ['second', 'Second order']])],
        validate: (v) => (!String(v.recording || '').trim() ? 'Load a file or paste the recording.' : (!Number(v.step_size) ? 'The size of the step cannot be zero.' : ''))
    },
    arc_flash_open_air: {
        title: 'Arc Flash: Open Air',
        window: 'ArcFlashDialog',
        progress: 'Calculating the arcs…'
    },
    // ------------------------------------------------------------------ substation and equipment design
    ground_grid: {
        title: 'Grounding Grid',
        menu: 'Grounding Grid (IEEE 80)',
        network: false,
        description: '<strong>Is a substation safe to touch and to walk in during an earth fault?</strong><br>Touch and step voltage, resistance and voltage rise of a rectangular grid with rods, by a field calculation in soil of one or two layers and by the formulas of IEEE 80. Can also find the cheapest grid that is safe. This study does not read the diagram.',
        progress: 'Solving the field of the grid…',
        parameters: [choice('task', 'What to do', [['check', 'Check this grid'], ['design', 'Find the cheapest grid that is safe']]), section('Soil'), num('rho', 'Resistivity of the soil (Ωm)', 100, 0.1, undefined, 'any'), optional('rho2', 'Resistivity of the lower layer (Ωm)', 'Empty: the same soil all the way down.'), num('layer_m', 'Thickness of the upper layer (m)', 0, 0, undefined, 'any', '0: one layer.'),
            num('surface_rho', 'Resistivity of the surface material, wet (Ωm)', 2500, 1, undefined, 'any', 'Crushed rock 2000 to 5000, asphalt 10000.'), num('surface_m', 'Thickness of the surface material (m)', 0.1, 0, 1, 0.01),
            section('Grid'), num('length_m', 'Length (m)', 60, 1, 2000, 'any'), num('width_m', 'Width (m)', 40, 1, 2000, 'any'), num('depth_m', 'Depth (m)', 0.6, 0.1, 5, 0.05), ...only({ task: 'check' }, num('conductors_x', 'Conductors along the length', 6, 2, 100, 1), num('conductors_y', 'Conductors across', 8, 2, 100, 1), num('rods', 'Number of rods', 8, 0, 400, 1)),
            num('rod_length_m', 'Length of a rod (m)', 3, 0.3, 60, 'any'), num('diameter_mm', 'Diameter of the conductor (mm)', 12, 1, 100, 'any'), num('rod_diameter_mm', 'Diameter of the rods (mm)', 16, 1, 100, 'any'), choice('material', 'Material', [['copper', 'Copper, welded'], ['bolted', 'Copper, bolted joints'], ['copper_steel', 'Copper-clad steel'], ['steel', 'Galvanised steel']], 'select'),
            section('Earth fault'), num('fault_ka', 'Earth-fault current 3·I0 (kA)', 5, 0.001, undefined, 'any', 'From a single-phase Short Circuit at this substation.'), num('split_percent', 'Share that flows into the earth (%)', 60, 1, 100, 1), num('x_r', 'X/R of the fault', 10, 0, undefined, 'any'), num('fault_s', 'Duration (s)', 0.5, 0.02, 10, 0.05), choice('weight', 'Person', [['50', '50 kg'], ['70', '70 kg']]), tick('touch_outside', 'Also touch voltage 1 m outside (metal fence on the edge of the grid)', false),
            ...only({ task: 'design' }, num('cost_m', 'Cost per metre of conductor in the ground', 30, 0, undefined, 'any'), num('cost_rod', 'Extra cost per rod', 150, 0, undefined, 'any')), FREQUENCY]
    },
    lightning_risk: {
        title: 'Lightning Risk',
        menu: 'Lightning Risk (IEC 62305-2)',
        network: false,
        description: '<strong>Does a building need lightning protection, and of which class?</strong><br>Compares the risk to people with the tolerable one, with and without each class of lightning and surge protection. This study does not read the diagram.',
        progress: 'Adding the parts of the risk…',
        parameters: [num('ng', 'Ground flashes per km² and year', 2.5, 0.01, 100, 0.1), section('Building'), num('length_m', 'Length (m)', 40, 1, undefined, 'any'), num('width_m', 'Width (m)', 20, 1, undefined, 'any'), num('height_m', 'Height (m)', 12, 0.5, undefined, 'any'), choice('place', 'Surroundings', [['similar', 'Objects of the same height or smaller'], ['surrounded', 'Surrounded by higher objects'], ['isolated', 'Isolated'], ['hilltop', 'Isolated on a hilltop']], 'select'),
            choice('use', 'Use', [['other', 'Homes, offices, others'], ['industry', 'Industry, commerce'], ['public', 'Entertainment, church, museum'], ['school', 'School, hotel, civic building'], ['hospital', 'Hospital']], 'select'), num('hours', 'Hours a year with people inside', 8760, 1, 8760, 10), choice('panic', 'Danger of panic', [['none', 'None'], ['low', 'Low: up to 100 people, two floors'], ['average', 'Average: up to 1000 people'], ['high', 'High: more people, or hard to leave']], 'select'),
            choice('fire', 'Risk of fire', [['ordinary', 'Ordinary'], ['none', 'None'], ['low', 'Low'], ['high', 'High'], ['explosion', 'Explosion']], 'select'), choice('fire_protection', 'Fire protection', [['manual', 'Extinguishers, hydrants, escape routes'], ['none', 'None'], ['automatic', 'Automatic extinguishing or alarm with fast fire service']], 'select'), choice('floor', 'Floor', [['marble', 'Concrete, marble, ceramic'], ['soil', 'Soil'], ['carpet', 'Carpet, gravel'], ['wood', 'Wood, asphalt, linoleum']], 'select'), choice('systems', 'Failure of electronic systems endangers people', [['none', 'No'], ['hospital', 'Yes: hospital'], ['intensive', 'Yes: intensive care, operating rooms'], ['explosive', 'Yes: danger of explosion']], 'select'),
            section('Lines into the building'), num('power_line_m', 'Power line: length (m)', 1000, 0, undefined, 'any'), choice('power_line', 'Power line', [['buried', 'Underground'], ['aerial', 'Overhead']]), tick('own_transformer', 'High-voltage supply with its own transformer', false), num('data_line_m', 'Data line: length (m)', 1000, 0, undefined, 'any'), choice('data_line', 'Data line', [['buried', 'Underground'], ['aerial', 'Overhead']]), choice('area', 'Area', [['suburban', 'Suburban'], ['rural', 'Rural'], ['urban', 'Urban'], ['tall', 'City with buildings above 20 m']], 'select'), num('withstand_kv', 'Impulse withstand of the equipment (kV)', 1.5, 0.35, 10, 'any'),
            section('Protection there is now'), choice('lps', 'Lightning protection system', [['none', 'None'], ['IV', 'Class IV'], ['III', 'Class III'], ['II', 'Class II'], ['I', 'Class I']], 'select'), choice('spd', 'Coordinated surge protection', [['none', 'None'], ['III-IV', 'Level III to IV'], ['II', 'Level II'], ['I', 'Level I']], 'select'), num('tolerable', 'Tolerable risk per year', 0.00001, 0.000000001, 1, 'any')]
    },
    battery_sizing: {
        title: 'Battery Sizing',
        menu: 'Battery Sizing and Discharge (IEEE 485)',
        network: false,
        description: '<strong>How large must the battery of a substation or power station be?</strong><br>Capacity and cells from the duty cycle, the charger, and the voltage while the battery discharges. This study does not read the diagram.',
        progress: 'Working through the duty cycle…',
        parameters: [choice('type', 'Battery', [['lead', 'Lead-acid'], ['nicd', 'Nickel-cadmium']]), num('voltage', 'Rated voltage (V)', 110, 1, undefined, 1), num('min_percent', 'Lowest voltage (% of rated)', 87.5, 50, 100, 0.5), num('max_percent', 'Highest voltage (% of rated)', 112.5, 100, 150, 0.5), rows('duty', 'Duty cycle: A; minutes; what', 7, '', 'One line per period, one after the other. A load that may come at any time: random; A; minutes.', '180; 1; tripping, motors start\n60; 59; emergency\n35; 60; control and light\n90; 1; closing the breakers\nrandom; 25; 1'),
            num('temperature', 'Lowest temperature of the cells (°C)', 20, -20, 50, 1), num('margin_percent', 'Design margin (%)', 10, 0, 200, 1), num('aging', 'Ageing factor', 1.25, 1, 2, 0.05), optional('capacity_ah', 'Check this capacity (Ah)', 'Empty: the smallest one that is enough.'), num('size_step', 'Capacities available in steps of (Ah)', 25, 1, undefined, 1), optional('cells', 'Number of cells', 'Empty: from the highest voltage.'),
            num('cable_mohm', 'Resistance of the cables to the load (mΩ)', 0, 0, undefined, 'any'), num('recharge_h', 'Recharge within (h)', 10, 0.5, 100, 0.5), num('steady_a', 'Steady load on the charger (A)', 35, 0, undefined, 'any'), rows('factors', 'Capacity factors of the cell: minutes; Kt', 4, '1; 0.9\n60; 2.0\n180; 4.0\n480; 8', 'From the data sheet: rated Ah / A for this time to the end voltage. Empty: a general curve.')],
        validate: (v) => (!String(v.duty || '').trim() ? 'Enter the duty cycle.' : '')
    },
    generator_set: {
        title: 'Generator Set: Load Steps',
        menu: 'Generator Set: Start and Load Steps',
        network: false,
        description: '<strong>Can the emergency generator take its loads one after the other?</strong><br>Frequency and voltage dip of every step, motors starting included, against the classes of ISO 8528-5. This study does not read the diagram.',
        progress: 'Connecting the loads…',
        parameters: [num('s_kva', 'Rated power of the generator (kVA)', 1000, 1, undefined, 'any'), optional('p_kw', 'Power of the engine (kW)', 'Empty: 0.8 of the kVA.'), rows('steps', 'Steps: second; kW; power factor; starting current / rated; run-up (s); name', 6, '', 'Starting current and run-up only for motors switched on directly.', '0; 200; 0.95; ; ; lighting and control\n10; 160; 0.86; 6; 4; fire pump\n20; 110; 0.85; 6; 3; ventilation\n30; 180; 0.9; ; ; chargers'), choice('grade', 'Class to keep', [['G2', 'G2: lighting, pumps, fans'], ['G1', 'G1: simple loads'], ['G3', 'G3: data centres, telecommunication']]), num('start_s', 'Ready after the start signal (s)', 10, 0, 300, 1),
            section('Data of the set'), num('xd1_percent', "Transient reactance x'd (%)", 18, 1, 100, 0.5), num('h_s', 'Inertia constant H (s)', 0.8, 0.05, 10, 0.05), num('first_step_percent', 'Power the engine gives at once (%)', 70, 5, 110, 5, 'Highly charged engines: 35 to 60.'), num('governor_s', 'Time constant of the governor (s)', 0.1, 0.01, 2, 0.01), num('engine_s', 'Time constant of the engine (s)', 0.15, 0.02, 5, 0.01), FREQUENCY],
        validate: (v) => (!String(v.steps || '').trim() ? 'Enter the load steps.' : '')
    },
    transformer_thermal: {
        title: 'Transformer Loading and Ageing',
        menu: 'Transformer Loading and Ageing (IEC 60076-7)',
        network: false,
        description: '<strong>How far may an oil-filled transformer be overloaded?</strong><br>Oil and hot spot temperature over a day, the ageing of the insulation, and the highest load without losing life. This study does not read the diagram.',
        progress: 'Following the temperatures…',
        parameters: [choice('cooling', 'Cooling', [['distribution', 'Distribution transformer (ONAN)'], ['onan', 'Power transformer ONAN'], ['onaf', 'Power transformer ONAF'], ['of', 'Power transformer OF'], ['od', 'Power transformer OD']], 'select'), num('peak_percent', 'Highest load of the day (% of rated)', 100, 1, 400, 1), { id: 'profile', label: 'Load over the day (1 = the highest load)', type: 'text', value: '', description: 'Numbers separated by spaces. Empty: a typical day. One number: constant load.' }, { id: 'ambient', label: 'Air temperature over the day (°C)', type: 'text', value: '', description: 'Numbers separated by spaces. Empty: 15 to 25 °C. One number: constant.' },
            tick('upgraded', 'Thermally upgraded paper', false), num('limit_hot', 'Highest hot spot (°C)', 120, 60, 200, 1), num('limit_oil', 'Highest top oil (°C)', 105, 50, 150, 1), section('From the test report', 'Empty: usual values'), num('loss_ratio', 'Load losses / no-load losses', 8, 0.1, 100, 0.1), optional('oil_rise', 'Top oil rise at rated load (K)'), optional('hot_rise', 'Hot spot above top oil at rated load (K)'), optional('oil_min', 'Oil time constant (min)'), optional('winding_min', 'Winding time constant (min)')]
    },
    transformer_inrush: {
        title: 'Transformer Inrush',
        menu: 'Transformer Inrush Current',
        network: false,
        description: '<strong>What happens when a transformer is switched on?</strong><br>Peak and decay of the inrush current, its second harmonic, the voltage dip, and whether an overcurrent relay trips. This study does not read the diagram.',
        progress: 'Following the flux…',
        parameters: [num('s_kva', 'Rated power (kVA)', 1000, 1, undefined, 'any'), num('voltage_kv', 'Voltage of the winding switched on (kV)', 20, 0.1, undefined, 'any'), num('uk_percent', 'Short-circuit voltage uk (%)', 6, 0.5, 40, 0.1), num('losses_percent', 'Load losses (%)', 1, 0, 10, 0.05), choice('phases', 'Phases', [['three', 'Three'], ['one', 'One']]), choice('winding', 'Winding switched on', [['delta', 'Delta'], ['star', 'Star, earthed']]), choice('moment', 'Moment of switching', [['worst', 'Worst: voltage zero with remanence'], ['best', 'Best for one phase: voltage peak, no remanence']]),
            section('Grid'), num('sk_mva', 'Short-circuit power (MVA)', 200, 0.01, undefined, 'any'), num('grid_rx', 'R/X', 0.1, 0, 10, 0.01), section('Core'), num('knee_pu', 'Saturation starts at (p.u. flux)', 1.2, 1, 2, 0.01), num('remanence_percent', 'Remanence (%)', 70, 0, 90, 1), optional('air_core_percent', 'Reactance of the saturated winding (%)', 'Empty: 2.5 times uk.'),
            section('Relay'), optional('pickup', 'Pickup (× rated current)', 'Empty: no check.'), num('delay_s', 'Delay (s)', 0.1, 0, 10, 0.01), num('seconds', 'Time shown (s)', 1, 0.1, 20, 0.1), FREQUENCY]
    },
    ct_saturation: {
        title: 'Current Transformer Sizing',
        menu: 'Current Transformer Sizing and Saturation',
        network: false,
        description: '<strong>Is the current transformer large enough for the relay?</strong><br>Accuracy limit with the real burden, the effect of the DC part, the time to saturation and the current the relay sees. This study does not read the diagram.',
        progress: 'Magnetising the core…',
        parameters: [num('primary_a', 'Rated primary current (A)', 600, 1, undefined, 'any'), num('secondary_a', 'Rated secondary current (A)', 1, 0.1, 10, 'any'), choice('ct_class', 'Class', [['P', '5P or 10P (IEC): burden and accuracy limit factor'], ['C', 'C class (IEEE): voltage'], ['PX', 'PX: knee point voltage']]), ...only({ ct_class: 'P' }, num('rated_va', 'Rated burden (VA)', 10, 0, undefined, 'any'), num('alf', 'Accuracy limit factor', 20, 1, 100, 1)), ...only({ ct_class: 'C' }, num('c_voltage', 'C voltage (V)', 200, 1, undefined, 1)), ...only({ ct_class: 'PX' }, num('knee_v', 'Knee point voltage (V)', 200, 1, undefined, 1)),
            num('rct_ohm', 'Resistance of the secondary winding (Ω)', 3, 0, undefined, 'any'), num('burden_ohm', 'Connected burden: leads and relay (Ω)', 2, 0, undefined, 'any'), section('Fault'), num('fault_ka', 'Largest fault current (kA)', 20, 0.001, undefined, 'any'), num('x_r', 'X/R of the fault', 15, 0, undefined, 'any'), num('offset_percent', 'DC offset (%)', 100, 0, 100, 5), num('remanence_percent', 'Remanence of the core (%)', 0, 0, 90, 5), num('time_ms', 'Time the relay needs without saturation (ms)', 20, 1, 1000, 1), FREQUENCY]
    },
    lv_circuits: {
        title: 'Low-Voltage Circuits and Shock Protection',
        menu: 'Low-Voltage Circuits, Shock Protection (IEC 60364)',
        description: '<strong>Is every circuit protected, and is a fault switched off in time?</strong><br>Overload, voltage drop, loop impedance, disconnection time, touch voltage, size of the protective conductor and the longest length. The supply comes from a bus of the diagram or from typed values.',
        progress: 'Checking the circuits…',
        parameters: [{ id: 'bus_id', label: 'Bus of the distribution board', type: 'bus', empty: 'None: use the values below' }, num('ik3_ka', 'Smallest three-phase short-circuit current at the board (kA)', 10, 0.01, undefined, 'any', 'Only without a bus.'), optional('ik1_ka', 'Smallest earth-fault current at the board (kA)', 'Only without a bus. Empty: 0.9 of the three-phase one.'), num('voltage', 'Voltage between phases (V)', 400, 24, 1000, 1), choice('system', 'Earthing system', [['TN', 'TN'], ['TT', 'TT']]), ...only({ system: 'TT' }, num('earth_ohm', 'Resistance of the earth electrode (Ω)', 10, 0.01, undefined, 'any')), num('drop_percent', 'Largest voltage drop in a circuit (%)', 4, 0.1, 20, 0.1),
            rows('circuits', 'Circuits: name; device; load A; length m; phase mm²; PE mm²; cable rating A; RCD mA; kind', 8, '', 'Device: B16, C32, D63, K20 (miniature breaker), gG100 (fuse) or CB 250/2500 (breaker: rated / magnetic A). Kind: final or distribution, 1 for single-phase, al for aluminium.', 'Sockets; B16; 12; 25; 2.5; 2.5; 24; 30; final, 1\nLight; B10; 6; 40; 1.5; 1.5; 17; 30; final, 1\nPump; C32; 25; 60; 6; 6; 41; ; final\nBoard 2; gG100; 70; 80; 35; 16; 126; ; distribution'), FREQUENCY],
        validate: (v) => (!String(v.circuits || '').trim() ? 'Enter the circuits, one per line.' : '')
    },
    load_schedule: {
        title: 'Load Schedule',
        menu: 'Load Schedule (Demand and Coincidence)',
        description: '<strong>How much of the connected load runs at the same time, and is every transformer large enough?</strong><br>Connected load, demand and coincidence per category, bus and transformer, and the years until a transformer is full.',
        progress: 'Adding the loads…',
        parameters: [num('demand_percent', 'Usual demand factor (%)', 100, 0, 300, 1), rows('demands', 'Loads: name; demand factor %; category', 6, 'Load 1; 60; Pumps\nLoad 2; 90; Lighting', 'Loads that are not listed take the usual factor and the category General.'), rows('coincidence', 'Categories: name; coincidence (0 to 1)', 4, 'Pumps; 0.7\nLighting; 0.9'), num('growth_percent', 'Growth a year (%)', 2, -20, 50, 0.1), FREQUENCY]
    },
    // ------------------------------------------------------------------ lines and cables
    cable_pulling: {
        title: 'Cable Pulling',
        menu: 'Cable Pulling Tension',
        network: false,
        description: '<strong>Can the cable be pulled into its route, and from which end?</strong><br>Tension and side wall pressure along straight sections, slopes and bends in both directions, and the filling of the duct. This study does not read the diagram.',
        progress: 'Pulling the cable…',
        parameters: [rows('route', 'Route: straight; length m; slope °   |   bend; radius m; angle °; horizontal, up or down', 7, '', 'In the order from start to end. Slope: positive uphill.', 'straight; 60; 0\nbend; 3; 90; horizontal\nstraight; 80; 0\nbend; 5; 30; up\nstraight; 20; 30\nbend; 5; 30; down\nstraight; 40; 0'), num('cable_mm', 'Outer diameter of a cable (mm)', 45, 1, undefined, 'any'), num('weight_kg_m', 'Weight of a cable (kg/m)', 3, 0.01, undefined, 'any'), num('cables', 'Cables pulled together', 1, 1, 4, 1), num('duct_mm', 'Inner diameter of the duct (mm)', 0, 0, undefined, 'any', '0: trench with rollers, no duct.'), num('friction', 'Friction coefficient', 0.35, 0.01, 2, 0.01, 'Rollers 0.15 to 0.25, duct with lubricant 0.2 to 0.35, dry 0.5.'),
            section('Allowed'), choice('conductor', 'Conductor', [['copper', 'Copper'], ['aluminium', 'Aluminium']]), num('area_mm2', 'Cross-section of a conductor (mm²)', 240, 0.5, undefined, 'any'), num('cores', 'Conductors in a cable', 1, 1, 5, 1), optional('max_tension_kn', 'Largest pulling force (kN)', 'Empty: from the cross-section (copper 70, aluminium 40 N/mm²).'), num('max_side_kn_m', 'Largest side wall pressure (kN/m)', 7.3, 0.01, undefined, 'any'), num('back_tension_kn', 'Tension at the drum (kN)', 0, 0, undefined, 'any')],
        validate: (v) => (!String(v.route || '').trim() ? 'Enter the route, one section per line.' : '')
    },
    cable_transient: {
        title: 'Cable Rating over Time',
        menu: 'Cable Rating for Daily Load and Overload (IEC 60853)',
        network: false,
        description: '<strong>How much more can a buried cable carry when the load changes over the day, or for some hours?</strong><br>Cyclic rating factor and overload for a limited time, from the continuous rating. This study does not read the diagram.',
        progress: 'Warming the soil…',
        parameters: [num('rated_a', 'Continuous rating (A)', 600, 1, undefined, 'any', 'From Cable Current Rating (IEC 60287).'), num('max_c', 'Conductor temperature at that rating (°C)', 90, 30, 200, 1), num('ambient_c', 'Soil temperature (°C)', 15, -20, 50, 1), { id: 'profile', label: 'Load over the day (1 = the highest load)', type: 'text', value: '', description: 'Numbers separated by spaces. Empty: a typical day.' }, section('Overload'), num('preload_percent', 'Load before (% of the rating)', 70, 0, 100, 1), num('overload_h', 'Duration (h)', 6, 0.1, 500, 0.5), num('emergency_c', 'Allowed conductor temperature in that time (°C)', 105, 30, 300, 1),
            section('Cable and soil'), choice('conductor', 'Conductor', [['copper', 'Copper'], ['aluminium', 'Aluminium']]), choice('group', 'Laid', [['three', 'Three single-core cables touching'], ['one', 'One three-core cable']]), num('cable_mm', 'Outer diameter of a cable (mm)', 70, 5, undefined, 'any'), num('depth_m', 'Depth (m)', 1, 0.1, 50, 0.05), num('soil_rho', 'Thermal resistivity of the soil (K·m/W)', 1, 0.1, 10, 0.05), num('soil_percent', 'Share of the temperature rise in the soil (%)', 60, 1, 99, 1), num('cable_h', 'Time constant of the cable itself (h)', 1.5, 0.01, 100, 0.1)]
    },
    sag_tension: {
        title: 'Sag and Tension',
        menu: 'Line Sag and Tension',
        network: false,
        description: '<strong>How far does an overhead line hang down, and how hard does it pull?</strong><br>Sag, tension and height above ground for heat, cold, wind and ice, with a stringing table. This study does not read the diagram.',
        progress: 'Hanging the conductor…',
        parameters: [{ id: 'spans', label: 'Spans between two tension towers (m)', type: 'text', value: '300 320 280', description: 'Numbers separated by spaces.' }, num('height_m', 'Height of the conductor at the towers (m)', 18, 0, undefined, 'any'), num('clearance_m', 'Smallest height above ground (m)', 7, 0, undefined, 'any'), rows('cases', 'States: name; °C; wind pressure (Pa); ice (mm)', 6, '', '', 'Hot; 80; 0; 0\nEveryday; 15; 0; 0\nCold; -20; 0; 0\nIce; -5; 0; 15\nWind; 15; 500; 0\nIce and wind; -5; 200; 10'),
            section('Stringing'), num('string_percent', 'Tension when strung (% of the strength)', 18, 1, 60, 0.5), optional('string_kn', 'or in kN', 'Empty: the percentage.'), num('string_c', 'at (°C)', 15, -60, 60, 1), num('creep_k', 'Creep as a rise of temperature (K)', 0, 0, 60, 1), num('max_percent', 'Largest tension (% of the strength)', 40, 1, 100, 1),
            section('Conductor'), num('mass_kg_m', 'Mass (kg/m)', 0.976, 0.001, undefined, 'any'), num('diameter_mm', 'Diameter (mm)', 21.8, 1, undefined, 'any'), num('area_mm2', 'Cross-section (mm²)', 281, 1, undefined, 'any'), num('e_gpa', 'Modulus of elasticity (GPa)', 77, 1, undefined, 'any'), num('alpha', 'Thermal expansion (10⁻⁶/K)', 18.9, 0.1, undefined, 'any'), num('strength_kn', 'Rated strength (kN)', 85, 0.1, undefined, 'any')]
    },
    line_fields: {
        title: 'Magnetic and Electric Field',
        menu: 'Magnetic and Electric Field of Lines and Cables',
        network: false,
        description: '<strong>How strong are the fields next to a line or above a cable?</strong><br>Flux density and electric field strength at a height above ground, compared with a limit. This study does not read the diagram.',
        progress: 'Adding the fields…',
        parameters: [rows('conductors', 'Conductors: name; x (m); height (m); phase; current (A)', 7, '', 'Below ground: negative height. Phase: a, b, c or an angle in degrees; anything else is an earth wire. Current empty: the value below.', 'L1; -4; 12; a\nL2; 0; 12; b\nL3; 4; 12; c\nEarth wire; 0; 18; earth'), num('current_a', 'Current (A)', 500, 0, undefined, 'any'), num('voltage_kv', 'Voltage between phases (kV)', 110, 0, undefined, 'any', '0: magnetic field only.'), num('diameter_mm', 'Diameter of the conductors (mm)', 25, 0.1, undefined, 'any', 'Bundles: the equivalent diameter.'),
            num('height_m', 'Height above ground (m)', 1, 0, 50, 0.1), num('width_m', 'Shown on both sides (m)', 40, 1, 1000, 1), num('limit_ut', 'Limit for the flux density (µT)', 100, 0.001, undefined, 'any'), num('limit_kv_m', 'Limit for the electric field (kV/m)', 5, 0.001, undefined, 'any')],
        validate: (v) => (!String(v.conductors || '').trim() ? 'Enter the conductors, one per line.' : '')
    },
    // ------------------------------------------------------------------ operation
    load_shedding: {
        title: 'Load Shedding Table',
        menu: 'Load Shedding Table',
        description: '<strong>Which loads have to go when a source is lost?</strong><br>For every generator and External Grid: the missing power, the loads to switch off by priority, and the frequency afterwards.',
        progress: 'Losing every source in turn…',
        parameters: [rows('priorities', 'Loads: name; priority', 6, 'Load 1; 1\nLoad 2; 3\nLoad 3; 0', '1 goes first, 0 is never switched off.'), num('usual_priority', 'Priority of all other loads', 5, 0, 1000, 1), rows('machines', 'Generators: name; inertia H (s); highest power (MW)', 4, 'Generator 1; 4.0; 60', 'Empty: H = 4 s and the highest power of the diagram.'), num('margin_percent', 'Shed more than missing (% of the load)', 5, 0, 50, 1), num('reaction_ms', 'Time until the loads are off (ms)', 200, 1, 5000, 10), optional('min_frequency', 'Lowest allowed frequency (Hz)', 'Empty: 4 % below the rated one.'), FREQUENCY]
    },
    switching_sequence: {
        title: 'Switching Sequence',
        menu: 'Switching Sequence Check',
        description: '<strong>Can the switching be done in this order?</strong><br>Checks every step for disconnectors under load, earthing of live parts, lost loads, loops, separate networks and overloads.',
        progress: 'Going through the steps…',
        parameters: [rows('steps', 'Steps: open or close; switch   |   off or on; element   |   dead, earth or unearth; bus', 9, 'close; Tie switch\nopen; Breaker 1\nopen; Disconnector 1\ndead; Bus 4\nearth; Bus 4'), num('no_load_a', 'Current a disconnector may break (A)', 5, 0, undefined, 'any', 'Charging current of a short, unloaded piece.'), ...limits(0.9, 1.1), FREQUENCY],
        validate: (v) => (!String(v.steps || '').trim() ? 'Enter the steps, one per line.' : '')
    },
    emissions: {
        title: 'Greenhouse Gas Emissions',
        menu: 'Greenhouse Gas Emissions',
        description: '<strong>How much CO₂ does the network cause in a year?</strong><br>Supply, network losses, SF₆ leakage and the making of the equipment, from the load flow and emission factors.',
        progress: 'Adding the emissions…',
        parameters: [num('grid_factor', 'External Grid (g CO₂e/kWh)', 250, 0, undefined, 'any'), num('gen_factor', 'Generators (g CO₂e/kWh)', 500, 0, undefined, 'any'), num('green_factor', 'Static generators (g CO₂e/kWh)', 0, 0, undefined, 'any'), rows('factors', 'Single sources: name; g CO₂e/kWh; full-load hours', 3, 'Generator 1; 820; 6000'), section('Energy of a year'), num('load_hours', 'Full-load hours of the loads', 5000, 1, 8760, 10), num('loss_hours', 'Hours of full losses', 3000, 0, 8760, 10), num('green_hours', 'Full-load hours of the static generators', 1500, 0, 8760, 10),
            section('Equipment'), num('sf6_kg', 'SF₆ in the switchgear (kg)', 0, 0, undefined, 'any'), num('leak_percent', 'Leakage a year (%)', 0.5, 0, 100, 0.1), num('gwp', 'Global warming potential of SF₆', 24300, 1, undefined, 1), rows('equipment', 'Making the equipment: name; t CO₂e; life in years', 3, 'Transformer 1; 120; 40'), num('price_t', 'Price per tonne of CO₂', 80, 0, undefined, 'any'), FREQUENCY]
    },
    energy_balance: {
        title: 'Energy Balance',
        menu: 'Energy Balance and Unbilled Energy',
        description: '<strong>Where does energy disappear?</strong><br>Compares the metered energy of each transformer with the billed energy and the technical losses of its network. What is left over points to wrong meters or theft.',
        progress: 'Balancing the transformers…',
        parameters: [rows('energies', 'Energy: transformer or load; MWh', 8, 'Transformer 1; 210.5\nLoad 1; 88.2\nLoad 2; 110.4', 'Transformers: metered energy fed into the network below. Loads: billed energy.'), num('hours', 'Hours of the period', 720, 1, 8784, 1), num('form_factor', 'Form factor of the load', 1.15, 1, 3, 0.01, 'RMS value / mean value of the load: 1 for constant load.'), num('limit_percent', 'Report unexplained energy above (%)', 3, 0.1, 100, 0.1), FREQUENCY],
        validate: (v) => (!String(v.energies || '').trim() ? 'Enter the energies, one per line.' : '')
    },
    dc_traction: {
        title: 'DC Railway Supply',
        menu: 'DC Railway Supply',
        network: false,
        description: '<strong>Is the voltage at the trains high enough, and how large must the substations be?</strong><br>Runs trains in both directions over the stations and solves the contact line with substations, braking energy and rail return. This study does not read the diagram.',
        progress: 'Running the trains…',
        parameters: [choice('nominal_v', 'System', [['1500', '1500 V'], ['600', '600 V'], ['750', '750 V'], ['3000', '3000 V']], 'select'), rows('substations', 'Substations: name; km; no-load voltage (V); internal resistance (mΩ); feeds back (yes)', 5, '', '', 'West; 0; 1620; 20\nMiddle; 6; 1620; 20\nEast; 12; 1620; 20'), num('line_mohm_km', 'Contact line (mΩ/km)', 40, 0.1, undefined, 'any'), num('rail_mohm_km', 'Rails (mΩ/km)', 15, 0, undefined, 'any'), { id: 'stops', label: 'Stations (km)', type: 'text', value: '0 2 4.5 7 9.5 12', description: 'Numbers separated by spaces.' }, num('headway_s', 'Interval between trains (s)', 300, 30, 7200, 10), num('dwell_s', 'Stop at a station (s)', 30, 0, 600, 5),
            section('Train'), num('mass_t', 'Mass with passengers (t)', 200, 1, undefined, 'any'), num('vmax_kmh', 'Highest speed (km/h)', 100, 5, 400, 5), num('power_mw', 'Traction power at the wheel (MW)', 2.4, 0.01, undefined, 'any'), num('acceleration', 'Acceleration (m/s²)', 0.9, 0.05, 3, 0.05), num('braking', 'Braking (m/s²)', 0.9, 0.05, 3, 0.05), num('auxiliary_kw', 'Auxiliaries: air conditioning, light (kW)', 150, 0, undefined, 'any'), num('efficiency_percent', 'Efficiency of the drive (%)', 87, 10, 100, 1), num('regeneration_percent', 'Braking energy the drive can return (%)', 90, 0, 100, 1)],
        validate: (v) => (!String(v.substations || '').trim() ? 'Enter the substations, one per line.' : '')
    }
};
