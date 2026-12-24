// ExportAvailabilityDialog.js - settings for the availability of an offshore wind export system
// (Polish regulation Dz.U. 2022 poz. 1257, chapter 3, and the TSO's verification procedure of the design availability)
import { Dialog } from '../Dialog.js?v=07a59f78d0';
import { ensureSubscriptionFunctions } from '../ensureSubscriptionFunctions.js?v=99777c1f1a';
import { listDiagramBusbars } from '../utils/scFaultBuses.js?v=f99badcf7b';

export class ExportAvailabilityDialog extends Dialog {
    constructor(editorUi) {
        super('Offshore Wind Export System Availability', 'Calculate');
        this.useStudyModalShell = true;
        this.studyModalBoxWidth = 820;
        this.ui = editorUi || window.App?.main?.editor?.editorUi;
        this.graph = this.ui?.editor?.graph;

        const buses = listDiagramBusbars(this.graph);
        const busOptions = buses.map((b) => ({ value: b.id, label: b.label }));

        this.parameters = [
            { type: 'section', label: 'Wind farm and connection point' },
            {
                id: 'poc_bus_id', label: 'Connection point (bus)', type: 'select',
                description: 'Automatic: the control bus of the Plant Supervisory Controller, else the External Grid bus.',
                options: [{ value: '', label: 'Automatic', default: true }, ...busOptions]
            },
            {
                id: 'connection_mw', label: 'Connection capacity [MW]', type: 'number', value: '', min: '0', step: '10',
                description: 'Empty uses the installed power of the turbines in the diagram. The study runs the wind farm at 100 % of it, as the TSO procedure requires.'
            },
            {
                id: 'cdf_basis', label: 'Measure the CDF against', type: 'select',
                description: 'The two are the same when the export system carries the connection capacity with all devices in service. ' +
                    'When it cannot, the connection capacity also counts that shortfall in every outage.',
                options: [
                    { value: 'capability', label: 'The export capability with all devices in service', default: true },
                    { value: 'connection', label: 'The connection capacity (TSO procedure: the wind farm at 100 % of it)' }
                ]
            },
            {
                id: 'export_kv', label: 'Lowest voltage of the export system [kV]', type: 'number', value: '', min: '30', step: '1',
                description: 'Empty: the high-voltage side of the offshore substation transformers, found from the turbines towards the connection point. ' +
                    'The export system runs from there to the connection point; the TSO\'s bays and circuit breakers at the connection point are not counted.'
            },
            {
                id: 'frequency', label: 'Frequency', type: 'radio',
                options: [{ value: '50', label: '50 Hz', default: true }, { value: '60', label: '60 Hz' }]
            },

            {
                type: 'section', label: 'Failure data',
                subtitle: 'Failure rate (FR) and mean time to repair (MTTR) of each device. You can edit every value in the results.'
            },
            {
                id: 'data_set', label: 'Data set', type: 'select',
                options: [
                    { value: 'tso', label: 'TSO reference values (TSO procedure, July 2022)', default: true },
                    { value: 'cigre', label: 'Latest CIGRE surveys (TB 815 cables, TB 939 transformers and reactors, TB 947 switchgear), TSO values elsewhere' },
                    { value: 'lowest', label: 'Lowest failure rate of the two sets, device by device (with the repair time of the same set)' }
                ]
            },
            {
                id: 'sl_busbar', label: 'Onshore substation busbars', type: 'select',
                options: [
                    { value: 'single', label: 'Single busbar (a busbar outage takes out all its bays)', default: true },
                    { value: 'double', label: 'Double busbar (the bays move to the healthy busbar)' }
                ]
            },
            {
                id: 'sm_busbar', label: 'Offshore substation busbars', type: 'select',
                options: [
                    { value: 'single', label: 'Single busbar', default: true },
                    { value: 'double', label: 'Double busbar' }
                ]
            },
            {
                id: 'land_section_km', label: 'Onshore cable section length [km]', type: 'number', value: '1', min: '0.1', step: '0.1',
                description: 'Distance between joint bays: 3 single-core joints at each section boundary.'
            },
            {
                id: 'sea_section_km', label: 'Offshore cable delivery length [km]', type: 'number', value: '50', min: '1', step: '1',
                description: 'One three-core field joint at each boundary between delivery lengths.'
            },
            {
                id: 'onshore_km', label: 'Onshore length of each export cable [km]', type: 'number', value: '', min: '0', step: '0.5',
                description: 'Empty: lines whose name or type says onshore (or land) form the onshore section.'
            },

            {
                type: 'section', label: 'Capability with a device out (load flows)',
                subtitle: 'For each outage the study finds the largest output the export system carries within the limits.'
            },
            {
                id: 'q_mode', label: 'Reactive power at the connection point', type: 'select',
                options: [
                    { value: 'zero', label: 'Q = 0 at the connection point', default: true },
                    { value: 'value', label: 'A fixed value' },
                    { value: 'psc', label: 'The rule of the Plant Supervisory Controller (Q, cos φ or Q(P))' },
                    { value: 'none', label: 'No target (reactive power devices as set in the diagram)' }
                ]
            },
            { id: 'q_poc_mvar', label: 'Reactive power at the connection point [Mvar] (+ export)', type: 'number', value: '0', step: '10' },
            {
                id: 'q_band_mvar', label: 'Allowed deviation from the target [Mvar]', type: 'number', value: '', min: '0', step: '5',
                description: 'Empty: 5 % of the connection capacity. An operating point counts only if the reactive power stays within it.'
            },
            {
                id: 'turbine_q_relief', label: 'Turbine reactive power support', type: 'checkbox', value: true,
                description: 'With a reactor or STATCOM out, the turbines of that export circuit take the reactive power, within their capability and voltage limits.'
            },
            { id: 'max_loading_lines', label: 'Maximum loading of lines and cables [%]', type: 'number', value: '100', min: '50', max: '200', step: '5' },
            {
                id: 'max_loading_trafos', label: 'Maximum loading of transformers [%]', type: 'number', value: '130', min: '50', max: '200', step: '5',
                description: 'The onshore substation transformers, for the duration of an outage.'
            },
            { id: 'v_min_pu', label: 'Lowest bus voltage [p.u.]', type: 'number', value: '0.9', min: '0.5', max: '1', step: '0.01' },
            { id: 'v_max_pu', label: 'Highest bus voltage [p.u.]', type: 'number', value: '1.1', min: '1', max: '1.5', step: '0.01' },

            {
                type: 'section', label: 'Expected operational availability Dp (optional)',
                subtitle: 'Section 21 of the regulation: the energy that could be exported over the energy the wind farm would produce. Wind speeds follow a Weibull distribution.'
            },
            { id: 'energy_estimate', label: 'Estimate the expected Dp', type: 'checkbox', value: true },
            { id: 'wind_mean_ms', label: 'Mean wind speed at hub height [m/s]', type: 'number', value: '9.5', min: '3', max: '15', step: '0.1' },
            { id: 'weibull_k', label: 'Weibull shape factor k', type: 'number', value: '2.2', min: '1', max: '4', step: '0.1' },
            { id: 'cut_in_ms', label: 'Cut-in wind speed [m/s]', type: 'number', value: '3', min: '0', step: '0.5' },
            { id: 'rated_ms', label: 'Rated wind speed [m/s]', type: 'number', value: '11', min: '5', step: '0.5' },
            { id: 'cut_out_ms', label: 'Cut-out wind speed [m/s]', type: 'number', value: '25', min: '10', step: '1' }
        ];
    }

    getDescription() {
        return (
            '<strong>Does the export system of the offshore wind farm meet the availability the regulation requires?</strong><br>' +
            'Following the Polish regulation on the offshore wind export system (Dz.U. 2022 poz. 1257, chapter 3) and the TSO\'s ' +
            'procedure for verifying the design availability, the study lists the devices of the export system with their failure rates and ' +
            'repair times, finds with load flows how much of the output each outage takes away (CDF), and adds up the FCU of every device. ' +
            'It checks both criteria of the procedure (98.84 % and 99 % with more than one export cable, 96.80 % and 98 % with one) ' +
            'and the largest loss after a single outage (section 24). ' +
            '<a href="https://electrisim.com/documentation.html#export-availability" target="_blank" rel="noopener noreferrer">Documentation</a>'
        );
    }

    show(callback) {
        super.show(async (values) => {
            try {
                const hasSubscription = await this.checkSubscriptionStatus();
                if (!hasSubscription) {
                    if (window.showSubscriptionModal) window.showSubscriptionModal();
                    else alert('A subscription is required for the Export System Availability study.');
                    return;
                }
            } catch (e) {
                alert('Unable to verify subscription status. Please try again.');
                return;
            }
            if (callback) callback(values);
        });
        const kv = this.inputs.get('export_kv');
        if (kv) kv.placeholder = 'Automatic: the HV side of the offshore substation transformers';
        const mode = this.inputs.get('q_mode');
        if (mode) this.addEventListener(mode, 'change', () => this._showDependentFields());
        const energy = this.inputs.get('energy_estimate');
        if (energy) this.addEventListener(energy, 'change', () => this._showDependentFields());
        this._showDependentFields();
    }

    /** The fixed value shows for 'A fixed value' only, the band not for 'No target', the wind fields with the estimate. */
    _showDependentFields() {
        const group = (id) => {
            const input = this.inputs.get(id);
            if (!input) return null;
            // a checkbox sits in its own row inside the form group
            return input.type === 'checkbox' ? input.parentElement?.parentElement : input.parentElement;
        };
        const setShown = (id, shown) => { const g = group(id); if (g) g.style.display = shown ? '' : 'none'; };
        const mode = this.inputs.get('q_mode')?.value || 'zero';
        setShown('q_poc_mvar', mode === 'value');
        setShown('q_band_mvar', mode !== 'none');
        const energy = !!this.inputs.get('energy_estimate')?.checked;
        ['wind_mean_ms', 'weibull_k', 'cut_in_ms', 'rated_ms', 'cut_out_ms'].forEach((id) => setShown(id, energy));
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

globalThis.ExportAvailabilityDialog = ExportAvailabilityDialog;
