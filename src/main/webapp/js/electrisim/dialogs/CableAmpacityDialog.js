// CableAmpacityDialog.js - settings of the cable current rating after IEC 60287 (verified with CIGRE TB 880)
import { Dialog } from '../Dialog.js?v=cfd6f5eee1';
import { ensureSubscriptionFunctions } from '../ensureSubscriptionFunctions.js?v=7aba60afee';
import { CableConstructionEditor } from '../cableConstructionEditor.js?v=a74f70c3fb';
import * as cableLibrary from '../cableLibrary.js?v=b9738fe52c';

/** The worked examples of CIGRE TB 880 (2022) that the backend rates and compares with the brochure. */
export const TB880_CASES = [
    ['0-1a', 'Case 0-1: buried trefoil touching, both-ends bonding, IEC (circulating losses only)'],
    ['0-1b', 'Case 0-1: as 0-1a with the exact T4 expression (GP8)'],
    ['0-1c', 'Case 0-1: single-point bonding (eddy current losses only)'],
    ['0-1d', 'Case 0-1: both-ends bonding, circulating + eddy losses with F (GP6, GP31)'],
    ['0-2a', 'Case 0-2: touching HDPE ducts in trefoil, circulating losses only'],
    ['0-2b', 'Case 0-2: touching HDPE ducts in trefoil, circulating + eddy losses with F'],
    ['0-3a', 'Case 0-3: PVC ducts in flat formation in a concrete duct bank, circulating losses only'],
    ['0-3b', 'Case 0-3: duct bank, single-point bonding'],
    ['0-3c', 'Case 0-3: duct bank, circulating + eddy losses with F'],
    ['0-4a', 'Case 0-4: free air, trefoil touching, solar radiation, circulating losses only'],
    ['0-4b', 'Case 0-4: free air, protected from solar radiation'],
    ['0-4c', 'Case 0-4: free air with solar radiation, single-point bonding'],
    ['0-4d', 'Case 0-4: free air with solar radiation, circulating + eddy losses with F'],
    ['0-5a', 'Case 0-5: unfilled trough, flat touching, circulating losses only'],
    ['0-5b', 'Case 0-5: unfilled trough, circulating + eddy losses with F'],
    ['1a', 'Case 1: 132 kV buried trefoil touching, wire screen + foil, both-ends bonding'],
    ['1b', 'Case 1: 132 kV flat 500 mm, unbalanced cross bonding, no transposition'],
    ['2', 'Case 2: 30 kV 3-core submarine array cable buried in the seabed'],
    ['3', 'Case 3: 230 kV HPFF pipe-type cable, special backfill, load factor 0.8'],
    ['4', 'Case 4: 33 kV land cable, trefoil touching, wire screen with 47.5 % cover'],
    ['5a', 'Case 5: 400 kV LPOF, corrugated Al sheath, trefoil touching, both-ends bonding'],
    ['5b', 'Case 5: 400 kV LPOF, flat 500 mm, balanced cross bonding'],
    ['6', 'Case 6: 400 kV single-core submarine, flat 10 m, magnetic armour'],
    ['7', 'Case 7: 320 kV HVDC bipole, limited by the temperature drop across the insulation'],
    ['8', 'Case 8: 220 kV 3-core submarine export cable'],
    ['9', 'Case 9: 110 kV 3-core armoured cable in a PE-covered steel pipe'],
    ['10', 'Case 10: 10 kV 3-core PILC belted cable, sector conductors, steel tape armour']
];

const EXAMPLE_STUDY = {
    frequency_hz: 50,
    voltage_kv: 132,
    theta_max: 90,
    cable: {
        name: '132 kV 630 mm2 Cu XLPE, Al sheath',
        cores: 1,
        conductor: { material: 'copper', R0: 28.3e-6, d_mm: 30.3, ks: 1, kp: 1 },
        dielectric: { eps: 2.5, tan_delta: 0.001, Di_mm: 64.3, dc_screen_mm: 33.3 },
        layers: [
            { name: 'conductor screen', d_out: 33.3, rho: 2.5 },
            { name: 'XLPE insulation', d_out: 64.3, rho: 3.5, insulation: true },
            { name: 'insulation screen', d_out: 66.9, rho: 2.5 },
            { type: 'sheath', name: 'Al sheath', material: 'aluminium', t: 0.8, d_out: 68.5 },
            { name: 'PE oversheath', d_out: 75.5, rho: 3.5 }
        ]
    },
    installation: { type: 'buried', formation: 'trefoil', touching: true, depth_mm: 1000, rho_soil: 1.0, theta_ambient: 20, bonding: 'both_ends' },
    options: { include_eddy: true }
};

// Which fields belong to which mode and construction. A field not listed here is always shown.
const BUILDER_ONLY = 'builder';

export class CableAmpacityDialog extends Dialog {
    /**
     * @param {object} editorUi
     * @param {object} [options] { study: open the construction editor with this model, loadModel(source, formValues) }
     */
    constructor(editorUi, options = {}) {
        super('Cable Current Rating (IEC 60287)', 'Calculate');
        this.options = options || {};
        this.useStudyModalShell = true;
        this.studyModalBoxWidth = 900;
        this.ui = editorUi || window.App?.main?.editor?.editorUi;
        this.graph = this.ui?.editor?.graph;

        const b = BUILDER_ONLY;
        this.parameters = [
            { type: 'section', label: 'Study' },
            {
                id: 'mode', label: 'What to rate', type: 'select',
                options: [
                    { value: 'builder', label: 'Single-core cable circuit from its datasheet dimensions', default: true },
                    { value: 'tb880_case', label: 'A CIGRE TB 880 worked example' },
                    { value: 'tb880_verification', label: 'Verify Electrisim against all CIGRE TB 880 worked examples' },
                    { value: 'rate', label: 'Edit the cable construction layer by layer (any cable: 3-core, armour, pipe-type, HVDC)' }
                ]
            },
            {
                id: 'case_id', label: 'TB 880 worked example', type: 'select', show: 'tb880_case',
                options: TB880_CASES.map(([id, title], i) => ({ value: id, label: title, default: i === 3 }))
            },
            {
                id: 'study_json', label: 'Cable construction and installation', type: 'custom', remember: true, show: 'rate',
                value: JSON.stringify(EXAMPLE_STUDY, null, 2),
                description: 'Change any value, add, remove or reorder layers and change their type; the drawing follows. ' +
                    '"Start from" loads a TB 880 example, the cable of the datasheet form or a cable of your library, and every result offers "Edit construction". ' +
                    '"Cable library" saves the cable in your account (in this browser when you are not logged in) and exports or imports it as a file. ' +
                    'The JSON view shows the whole model.'
            },

            { type: 'section', label: 'System', show: b },
            { id: 'voltage_kv', label: 'Rated voltage U (phase to phase) [kV]', type: 'number', value: '132', min: '1', step: '1', show: b },
            {
                id: 'frequency_hz', label: 'Frequency', type: 'select', show: b,
                options: [{ value: '50', label: '50 Hz', default: true }, { value: '60', label: '60 Hz' }]
            },
            { id: 'theta_max', label: 'Maximum conductor temperature [°C]', type: 'number', value: '90', min: '30', max: '250', step: '5', show: b },

            { type: 'section', label: 'Conductor', show: b },
            {
                id: 'conductor_material', label: 'Material', type: 'select', show: b,
                options: [{ value: 'copper', label: 'Copper', default: true }, { value: 'aluminium', label: 'Aluminium' }]
            },
            { id: 'area_mm2', label: 'Cross-section [mm²]', type: 'number', value: '630', min: '10', step: '10', show: b },
            {
                id: 'd_conductor_mm', label: 'Conductor diameter [mm]', type: 'number', value: '30.3', min: '1', step: '0.1', show: b,
                description: 'Empty estimates it from the cross-section (compacted stranding).'
            },
            {
                id: 'r20_ohm_per_km', label: 'DC resistance at 20 °C [Ω/km]', type: 'number', value: '', min: '0', step: '0.0001', show: b,
                description: 'Empty uses the IEC 60228 class 2 maximum for the cross-section.'
            },
            {
                id: 'conductor_construction', label: 'Construction (skin and proximity effect, IEC 60287-1-1 Table 2)', type: 'select', show: b,
                options: [
                    { value: 'round_stranded', label: 'Round, stranded (ks = 1, kp = 1)', default: true },
                    { value: 'round_solid', label: 'Round, solid (ks = 1, kp = 1)' },
                    { value: 'milliken', label: 'Segmental (Milliken) (ks = 0.435, kp = 0.37)' }
                ]
            },

            { type: 'section', label: 'Insulation', show: b },
            {
                id: 'insulation', label: 'Insulation', type: 'select', show: b,
                options: [{ value: 'xlpe', label: 'XLPE (ρ 3.5 K·m/W, ε 2.5, tan δ 0.001)', default: true }, { value: 'epr', label: 'EPR (ρ 5.0 K·m/W, ε 3.0, tan δ 0.005)' }]
            },
            { id: 't_conductor_screen_mm', label: 'Conductor screen thickness [mm]', type: 'number', value: '1.5', min: '0', step: '0.1', show: b },
            { id: 't_insulation_mm', label: 'Insulation thickness [mm]', type: 'number', value: '15.5', min: '0.5', step: '0.1', show: b },
            { id: 't_insulation_screen_mm', label: 'Insulation screen thickness [mm]', type: 'number', value: '1.3', min: '0', step: '0.1', show: b },
            {
                id: 't_bedding_mm', label: 'Water blocking tape under the screen [mm]', type: 'number', value: '0', min: '0', step: '0.1', show: b,
                description: 'Thermal resistivity 12 K·m/W, as in TB 880.'
            },

            { type: 'section', label: 'Metallic screen and oversheath', show: b },
            {
                id: 'screen_type', label: 'Metallic screen', type: 'select', show: b,
                options: [
                    { value: 'aluminium_sheath', label: 'Smooth aluminium sheath', default: true },
                    { value: 'lead_sheath', label: 'Lead sheath' },
                    { value: 'copper_wires', label: 'Copper wire screen' },
                    { value: 'copper_wires_al_foil', label: 'Copper wire screen + aluminium laminated foil' }
                ]
            },
            { id: 't_sheath_mm', label: 'Sheath thickness [mm]', type: 'number', value: '0.8', min: '0.1', step: '0.1', show: b },
            { id: 'n_wires', label: 'Number of screen wires', type: 'number', value: '57', min: '1', step: '1', show: b },
            { id: 'd_wire_mm', label: 'Screen wire diameter [mm]', type: 'number', value: '1.77', min: '0.1', step: '0.01', show: b },
            {
                id: 'wire_lay_length_mm', label: 'Lay length of the screen wires [mm]', type: 'number', value: '500', min: '0', step: '10', show: b,
                description: 'Empty treats the wires as straight.'
            },
            { id: 't_foil_mm', label: 'Aluminium foil thickness [mm]', type: 'number', value: '0.2', min: '0.05', step: '0.05', show: b },
            {
                id: 'oversheath_material', label: 'Oversheath', type: 'select', show: b,
                options: [{ value: 'pe', label: 'PE (ρ 3.5 K·m/W)', default: true }, { value: 'pvc', label: 'PVC (ρ 5.0 K·m/W)' }]
            },
            { id: 't_oversheath_mm', label: 'Oversheath thickness [mm]', type: 'number', value: '3.5', min: '0.5', step: '0.1', show: b },

            { type: 'section', label: 'Installation', show: b },
            {
                id: 'installation_type', label: 'Laid', type: 'select', show: b,
                options: [
                    { value: 'buried', label: 'Direct in the ground', default: true },
                    { value: 'ducts', label: 'In ducts in the ground (one cable per duct)' },
                    { value: 'hdd', label: 'Landfall: HDD bores (one cable per bore, deep, metres apart)' },
                    { value: 'air', label: 'In free air' }
                ]
            },
            {
                id: 'formation', label: 'Formation', type: 'select', show: b,
                options: [
                    { value: 'trefoil', label: 'Trefoil (three cables)', default: true },
                    { value: 'flat', label: 'Flat (three cables)' },
                    { value: 'single', label: 'One cable on its own' }
                ]
            },
            { id: 'touching', label: 'Cables (or ducts) touching', type: 'checkbox', value: true, show: b },
            { id: 'spacing_mm', label: 'Axial spacing between cables (or ducts) [mm]', type: 'number', value: '250', min: '1', step: '10', show: b },
            {
                id: 'circuits', label: 'Parallel circuits', type: 'select', show: b,
                description: 'Identical circuits laid side by side at the same depth, sharing the load equally. Buried, in ducts or in HDD bores they heat each other through the soil; in air the group factor you enter applies.',
                options: [1, 2, 3, 4, 5, 6].map((n) => ({ value: String(n), label: n === 1 ? 'One circuit' : `${n} circuits in parallel`, default: n === 1 }))
            },
            {
                id: 'group_factor', label: 'Group reduction factor of the arrangement in air', type: 'number', value: '', min: '0.3', max: '1', step: '0.01', show: b,
                description: 'From IEC 60287-2-2 or the tables of IEC 60364-5-52 for your arrangement (trays, ladders, spacing, number of circuits). ' +
                    'It multiplies the rating of one circuit alone; Electrisim does not calculate it.'
            },
            {
                id: 'circuit_spacing_mm', label: 'Distance between the axes of neighbouring circuits [mm]', type: 'number', value: '1000', min: '50', step: '50', show: b,
                description: 'At least the width of one circuit (touching circuits). The middle circuit is the hottest and sets the rating.'
            },
            { id: 'depth_mm', label: 'Depth to the axis of the circuit [mm]', type: 'number', value: '1000', min: '100', step: '50', show: b },
            { id: 'rho_soil', label: 'Soil thermal resistivity [K·m/W]', type: 'number', value: '1.0', min: '0.3', step: '0.1', show: b },
            {
                id: 'theta_ambient', label: 'Ambient temperature [°C]', type: 'number', value: '20', min: '-30', max: '60', step: '1', show: b,
                description: 'Of the soil at the depth of the cables, or of the air.'
            },
            {
                id: 'duct_material', label: 'Duct material (IEC 60287-2-1 Table 4)', type: 'select', show: b,
                options: [
                    { value: 'pe', label: 'PE / HDPE (ρ 3.5 K·m/W)', default: true },
                    { value: 'pvc', label: 'PVC (ρ 6.0 K·m/W)' },
                    { value: 'earthenware', label: 'Earthenware (ρ 1.2 K·m/W)' },
                    { value: 'metallic', label: 'Metallic' }
                ]
            },
            { id: 'duct_inner_mm', label: 'Duct inner diameter [mm]', type: 'number', value: '119.4', min: '10', step: '1', show: b },
            { id: 'duct_outer_mm', label: 'Duct outer diameter [mm]', type: 'number', value: '140', min: '10', step: '1', show: b },
            {
                id: 'duct_filling', label: 'Inside the duct', type: 'select', show: b,
                options: [
                    { value: 'air', label: 'Air (IEC 60287-2-1 constants U, V, Y)', default: true },
                    { value: 'filled', label: 'Filled: bentonite, grout or water' }
                ]
            },
            {
                id: 'rho_fill', label: 'Thermal resistivity of the filling [K·m/W]', type: 'number', value: '1.6', min: '0.2', step: '0.1', show: b,
                description: 'Water by conduction only is about 1.6 K·m/W. Ask the drilling contractor for bentonite or thermal grout.'
            },
            { id: 'solar', label: 'Exposed to the sun (1000 W/m², absorption 0.4)', type: 'checkbox', value: false, show: b },
            {
                id: 'bonding', label: 'Bonding of the metallic screens', type: 'select', show: b,
                options: [
                    { value: 'both_ends', label: 'Both ends (solid bonding): circulating currents', default: true },
                    { value: 'single_point', label: 'Single point: no circulating currents' },
                    { value: 'cross_bonded', label: 'Cross-bonded, balanced sections: no circulating currents' }
                ]
            },
            { id: 'transposed', label: 'Cables transposed', type: 'checkbox', value: false, show: b },
            {
                id: 'include_eddy', label: 'Include the eddy current losses of the screens (with the F factor of TB 880 GP31)', type: 'checkbox', value: true, show: b
            }
        ];
    }

    getDescription() {
        return (
            '<strong>How much current can the cable carry continuously?</strong><br>' +
            'The rating follows IEC 60287-1-1 and IEC 60287-2-1: AC resistance with skin and proximity effect, dielectric losses, ' +
            'circulating and eddy current losses of screens, sheaths and armour, the thermal resistances of the cable and of the soil, ' +
            'ducts or air, and the mutual heating of the cables. Electrisim reproduces every worked example of CIGRE Technical Brochure 880 ' +
            '(Power cable rating examples for calculation tool verification, 2022); choose "Verify" to see the comparison. ' +
            'The default values are the 132 kV cable of TB 880 case 0 (it rates 803 A, case 0-1d). ' +
            '<a href="https://electrisim.com/documentation.html#cable-ampacity" target="_blank" rel="noopener noreferrer">Documentation</a>'
        );
    }

    createCustomParameter(param) {
        if (param.id !== 'study_json') return null;
        let study = EXAMPLE_STUDY;
        let unreadable = false;
        try {
            study = JSON.parse(param.value || '');
        } catch (e) {
            unreadable = true; // a remembered model that is not valid JSON: the editor opens it in its JSON view
        }
        const sources = [['default', 'Default: 132 kV 630 mm² Cu XLPE (TB 880 case 0)'], ['builder', 'The datasheet form (single-core circuit)']]
            .concat(TB880_CASES.map(([id, title]) => [`tb880:${id}`, title]));
        const editor = new CableConstructionEditor(study, {
            sources,
            library: {
                current: cableLibrary.currentCableLibrary,
                browser: () => cableLibrary.browserLibrary(),
                summary: cableLibrary.cableSummary,
                parse: cableLibrary.parseLibraryFile
            },
            loadModel: async (source) => {
                if (source === 'default') return EXAMPLE_STUDY;
                if (typeof this.options.loadModel !== 'function') throw new Error('not available');
                return this.options.loadModel(source, this.getFormValues());
            }
        });
        if (unreadable) editor.setJson(param.value);
        this.editor = editor;
        this.inputs.set(param.id, editor.element);
        return editor.element;
    }

    show(callback) {
        super.show(async (values) => {
            try {
                const hasSubscription = await this.checkSubscriptionStatus();
                if (!hasSubscription) {
                    if (window.showSubscriptionModal) window.showSubscriptionModal();
                    else alert('A subscription is required for the Cable Current Rating study.');
                    return;
                }
            } catch (e) {
                alert('Unable to verify subscription status. Please try again.');
                return;
            }
            if (callback) callback(values);
        });
        const form = this.container?.querySelector('form');
        this._groups = form ? Array.from(form.children) : [];
        const instSel = this.inputs.get('installation_type');
        if (instSel) this.addEventListener(instSel, 'change', () => this._landfallDefaults());
        ['mode', 'screen_type', 'installation_type', 'formation', 'bonding', 'circuits', 'duct_filling'].forEach((id) => {
            const el = this.inputs.get(id);
            if (el) this.addEventListener(el, 'change', () => this._refresh());
        });
        const touching = this.inputs.get('touching');
        if (touching) this.addEventListener(touching, 'change', () => this._refresh());
        if (this.options.study && this.editor) {
            // opened from a result: straight into the construction editor with that cable
            const mode = this.inputs.get('mode');
            if (mode) mode.value = 'rate';
            this.editor.setJson(this.options.study);
        }
        this._refresh();
    }

    /** Typical landfall values when HDD is chosen, for the fields still at the defaults of a shallow trench. */
    _landfallDefaults() {
        if (this.inputs.get('installation_type')?.value !== 'hdd') return;
        const set = (id, from, to) => {
            const el = this.inputs.get(id);
            if (el && (el.value === from || el.value === '')) el.value = to;
        };
        set('depth_mm', '1000', '10000');
        set('spacing_mm', '250', '5000');
        set('circuit_spacing_mm', '1000', '20000');
        set('duct_inner_mm', '119.4', '163.6');
        set('duct_outer_mm', '140', '200');
        set('duct_filling', 'air', 'filled');
        set('bonding', 'both_ends', 'single_point');
        const formation = this.inputs.get('formation');
        if (formation?.value === 'trefoil') formation.value = 'flat';
        this._refresh();
    }

    /** Show only the fields that apply to the chosen mode, screen and installation. */
    _refresh() {
        const val = (id) => this.inputs.get(id)?.value;
        const mode = val('mode') || 'builder';
        const screen = val('screen_type');
        const inst = val('installation_type');
        const formation = val('formation');
        const touching = !!this.inputs.get('touching')?.checked;
        const hdd = inst === 'hdd';
        const ducts = inst === 'ducts' || hdd;
        const wires = screen === 'copper_wires' || screen === 'copper_wires_al_foil';
        const rules = {
            t_sheath_mm: screen === 'aluminium_sheath' || screen === 'lead_sheath',
            n_wires: wires,
            d_wire_mm: wires,
            wire_lay_length_mm: wires,
            t_foil_mm: screen === 'copper_wires_al_foil',
            touching: formation !== 'single' && !hdd,
            spacing_mm: formation !== 'single' && (!touching || hdd),
            depth_mm: inst !== 'air',
            rho_soil: inst !== 'air',
            duct_material: ducts,
            duct_inner_mm: ducts,
            duct_outer_mm: ducts,
            duct_filling: ducts,
            rho_fill: ducts && val('duct_filling') === 'filled',
            solar: inst === 'air',
            group_factor: inst === 'air' && Number(val('circuits') || 1) > 1,
            circuit_spacing_mm: inst !== 'air' && Number(val('circuits') || 1) > 1,
            bonding: formation !== 'single',
            transposed: formation === 'flat' && val('bonding') === 'cross_bonded'
        };
        (this.parameters || []).forEach((param, i) => {
            const group = this._groups[i];
            if (!group) return;
            let shown = !param.show || param.show === mode;
            if (shown && param.show === BUILDER_ONLY && param.id && param.id in rules) shown = rules[param.id];
            group.style.display = shown ? '' : 'none';
        });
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

globalThis.CableAmpacityDialog = CableAmpacityDialog;
