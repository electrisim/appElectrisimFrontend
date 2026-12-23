// WeakGridConnectionDialog.js - settings for the weak grid connection assessment of CIGRE TB 671
import { Dialog } from '../Dialog.js?v=647b4dea31';
import { ensureSubscriptionFunctions } from '../ensureSubscriptionFunctions.js?v=7aba60afee';
import { listDiagramBusbars } from '../utils/scFaultBuses.js?v=a79f3b5042';

export const NEARBY_PLANT_ROWS = 3;

function cellAttr(cell, name) {
    try {
        return cell?.value?.getAttribute ? (cell.value.getAttribute(name) || '') : '';
    } catch (e) {
        return '';
    }
}

function cellsOf(graph) {
    const model = graph?.getModel?.();
    if (!model) return [];
    return (typeof model.getDescendants === 'function' ? model.getDescendants() : null)
        || Object.values(model.cells || {});
}

/** External Grid cells with the fault levels typed into them. */
export function listExternalGrids(graph) {
    const out = [];
    cellsOf(graph).forEach((cell) => {
        const style = typeof cell?.getStyle === 'function' ? (cell.getStyle() || '') : (cell?.style || '');
        if (!/shapeELXXX=External Grid(;|$)/.test(style) || !cell.value) return;
        out.push({
            id: String(cell.getId ? cell.getId() : cell.id),
            name: cellAttr(cell, 'name') || 'External Grid',
            sk_max_mva: cellAttr(cell, 's_sc_max_mva'),
            sk_min_mva: cellAttr(cell, 's_sc_min_mva'),
            rx_max: cellAttr(cell, 'rx_max'),
            rx_min: cellAttr(cell, 'rx_min')
        });
    });
    return out;
}

const GRID_FIELDS = [
    { id: 'sk_min_mva', attr: 'sk_min_mva', unit: 'MVA' },
    { id: 'sk_max_mva', attr: 'sk_max_mva', unit: 'MVA' },
    { id: 'rx_min', attr: 'rx_min', unit: '' },
    { id: 'rx_max', attr: 'rx_max', unit: '' }
];

export class WeakGridConnectionDialog extends Dialog {
    constructor(editorUi) {
        super('Weak Grid Connection (CIGRE TB 671)', 'Calculate');
        this.useStudyModalShell = true;
        this.studyModalBoxWidth = 820;
        this.ui = editorUi || window.App?.main?.editor?.editorUi;
        this.graph = this.ui?.editor?.graph;

        const buses = listDiagramBusbars(this.graph);
        const busOptions = buses.map((b) => ({ value: b.id, label: b.label }));
        this._grids = listExternalGrids(this.graph);
        const first = this._grids[0] || {};
        const gridHint = (attr, unit) => {
            const v = first[attr];
            return v !== undefined && v !== '' ? `Empty uses the External Grid: ${v}${unit ? ' ' + unit : ''}.` : 'Empty uses the External Grid in the model.';
        };

        const nearby = [];
        for (let k = 1; k <= NEARBY_PLANT_ROWS; k++) {
            nearby.push(
                {
                    id: `nearby_${k}_bus`, label: `Plant ${k}: connected at`, type: 'select',
                    options: [{ value: '', label: 'No plant', default: true }, ...busOptions]
                },
                { id: `nearby_${k}_mw`, label: `Plant ${k}: rated power [MW]`, type: 'number', value: '', min: '0', step: '10' },
                { id: `nearby_${k}_mscr`, label: `Plant ${k}: minimum SCR of its technology`, type: 'number', value: '3', min: '0.5', step: '0.5' },
                {
                    id: `nearby_${k}_x_percent`, label: `Plant ${k}: reactance to its MV collector [% on its rating]`, type: 'number', value: '15', min: '0.1', step: '1',
                    description: k === 1 ? 'Its transformers: about 15 % for one step-up, more with an export cable.' : undefined
                }
            );
        }

        this.parameters = [
            { type: 'section', label: 'Plant and connection point' },
            {
                id: 'poc_bus_id', label: 'Connection point (bus)', type: 'select',
                description: 'Automatic: the control bus of the Plant Supervisory Controller, else the External Grid bus.',
                options: [{ value: '', label: 'Automatic', default: true }, ...busOptions]
            },
            {
                id: 'mv_bus_id', label: 'MV collector bus', type: 'select',
                description: 'Automatic: for every turbine, the bus before its first voltage step (after the unit transformer).',
                options: [{ value: '', label: 'Automatic (every collector)', default: true }, ...busOptions]
            },
            {
                id: 'aggregation', label: 'Collector system model', type: 'select',
                description: 'WECC equivalent (WECC Wind Power Plant Power Flow Modeling Guide): the MV cables become one branch with the same losses, ' +
                    'the unit transformers one transformer and the turbines one generator. A load flow checks it against the detailed model.',
                options: [
                    { value: '', label: 'Detailed (every turbine and cable)', default: true },
                    { value: 'collector', label: 'WECC equivalent: one per MV collector bus' },
                    { value: 'feeder', label: 'WECC equivalent: one per feeder' }
                ]
            },
            {
                id: 'plant_mw', label: 'Plant rated power [MW]', type: 'number', value: '', min: '0', step: '10',
                description: 'Empty uses the Static Generators in service; a value here scales every unit.'
            },
            {
                id: 'scr_base', label: 'SCR base', type: 'select',
                options: [
                    { value: 'mw', label: 'Rated active power (MW), as in TB 671', default: true },
                    { value: 'mva', label: 'Rated apparent power (MVA)' }
                ]
            },
            {
                id: 'frequency', label: 'Frequency', type: 'radio',
                options: [{ value: '50', label: '50 Hz', default: true }, { value: '60', label: '60 Hz' }]
            },

            {
                type: 'section', label: 'Grid strength at the connection point',
                subtitle: 'The fault levels the TSO gives for the connection point, system intact. The minimum decides whether the grid is weak.'
            },
            {
                id: 'ext_grid_id', label: 'External Grid', type: 'select',
                options: this._grids.length
                    ? this._grids.map((g, i) => ({ value: g.id, label: g.name, default: i === 0 }))
                    : [{ value: '', label: 'No External Grid on this diagram' }]
            },
            { id: 'sk_min_mva', label: 'Minimum short-circuit power S"k min [MVA]', type: 'number', value: '', min: '0', step: '100', description: gridHint('sk_min_mva', 'MVA') },
            {
                id: 'sk_n1_mva', label: 'Minimum short-circuit power after a grid outage (N-1) [MVA]', type: 'number', value: '', min: '0', step: '100',
                description: 'TSO value at the connection point for the worst credible outage in the grid. It is checked as one more outage case; empty checks only the outages in the model.'
            },
            { id: 'sk_max_mva', label: 'Maximum short-circuit power S"k max [MVA]', type: 'number', value: '', min: '0', step: '100', description: gridHint('sk_max_mva', 'MVA') },
            { id: 'rx_min', label: 'R/X at minimum fault level', type: 'number', value: '', min: '0', step: '0.01', description: gridHint('rx_min', '') },
            { id: 'rx_max', label: 'R/X at maximum fault level', type: 'number', value: '', min: '0', step: '0.01', description: gridHint('rx_max', '') },
            {
                id: 'outages', label: 'Include credible outages (N-1 of the grid and the export system)', type: 'checkbox', value: true
            },

            { type: 'section', label: 'Technology', subtitle: 'Ask the manufacturer for these numbers.' },
            {
                id: 'wtg_min_scr', label: 'Lowest SCR the turbines are designed for (at their terminals)', type: 'number', value: '2', min: '0.5', step: '0.1'
            },
            {
                id: 'plant_mscr', label: 'Minimum SCR of this plant for the fault level allocation (MSCR)', type: 'number', value: '3', min: '0.5', step: '0.5',
                description: 'Each converter-based plant uses up MSCR x its rating of the fault level (TB 671 6.6).'
            },
            { id: 'power_factor', label: 'Power factor at rated output (voltage sensitivity)', type: 'number', value: '0.95', min: '0.5', max: '1', step: '0.01' },
            {
                id: 'wscr_limit', label: 'Reference weighted SCR (NERC WSCR)', type: 'number', value: '1.5', min: '0.5', step: '0.1',
                description: '1.5 is the level ERCOT confirmed with EMT studies for its Panhandle region (NERC 2017). Use the limit the TSO or the manufacturer gives.'
            },

            {
                type: 'section', label: 'Small-signal screening (CIGRE TB 928)',
                subtitle: 'Eigenvalues of the plant with generic converter controls over the grid strength: the plant alone, with a grid-following and with a grid-forming STATCOM.'
            },
            { id: 'small_signal', label: 'Run the small-signal screening', type: 'checkbox', value: true },
            {
                id: 'ss_q_mode', label: 'Turbine control', type: 'select',
                options: [
                    { value: 'q', label: 'Reactive power control (the plant controller sets Q)', default: true },
                    { value: 'v', label: 'Voltage control at the turbine terminals' }
                ]
            },
            { id: 'ss_pll_hz', label: 'PLL bandwidth of the turbines [Hz]', type: 'number', value: '15', min: '1', max: '60', step: '1' },
            { id: 'ss_target_zeta_percent', label: 'Damping target [%]', type: 'number', value: '5', min: '0.5', max: '30', step: '0.5' },
            {
                id: 'ss_statcom_mva', label: 'STATCOM rating [MVA]', type: 'number', value: '', min: '0', step: '10',
                description: 'Empty uses the STATCOMs in the diagram, or one of 20 % of the plant at the connection point if there is none. With several STATCOMs this is their total, split by their ratings.'
            },
            { id: 'ss_gfm_h_s', label: 'Grid-forming STATCOM inertia H [s on its rating]', type: 'number', value: '2', min: '0.5', max: '20', step: '0.5' },
            {
                id: 'ss_scr', label: 'SCR at the connection point for the screening', type: 'number', value: '', min: '0.2', step: '0.1',
                description: 'Empty uses the lowest index at the connection point (intact minimum fault level and outages).'
            },

            {
                type: 'section', label: 'Nearby converter-based plants (optional)',
                subtitle: 'Existing or planned wind, PV, battery and HVDC nearby. They share the fault level and lower the ESCR of this plant.'
            },
            ...nearby,

            {
                type: 'section', label: 'Frequency: rate of change after the largest infeed loss (optional)',
                subtitle: 'A low-inertia system is weak too. Leave the inertia empty to skip this part.'
            },
            { id: 'inertia_mws', label: 'Kinetic energy of the synchronous system [MW s]', type: 'number', value: '', min: '0', step: '1000' },
            { id: 'infeed_loss_mw', label: 'Largest infeed loss [MW]', type: 'number', value: '', min: '0', step: '10', description: 'Empty uses the rating of this plant.' },
            { id: 'inertia_lost_mws', label: 'Kinetic energy lost with it [MW s]', type: 'number', value: '0', min: '0', step: '100' },
            { id: 'rocof_withstand_hz_s', label: 'RoCoF the plant must ride through [Hz/s]', type: 'number', value: '2', min: '0.1', step: '0.1' },

            {
                type: 'section', label: 'Synchronous condenser (mitigation)',
                subtitle: 'Sized to lift the weakest SCR to the "very weak" and "weak" limits.'
            },
            {
                id: 'sync_location', label: 'Connected at', type: 'select',
                options: [
                    { value: 'mv', label: 'The main MV collector bus (largest share of the plant)', default: true },
                    { value: 'poc', label: 'The connection point' },
                    ...busOptions
                ]
            },
            { id: 'sync_xd_pu', label: 'Subtransient reactance x"d [p.u. on its rating]', type: 'number', value: '0.15', min: '0.01', step: '0.01' },
            { id: 'sync_xt_pu', label: 'Step-up transformer reactance [p.u. on its rating]', type: 'number', value: '0.10', min: '0', step: '0.01' },
            { id: 'sync_h_s', label: 'Inertia constant H [s]', type: 'number', value: '1.5', min: '0', step: '0.5' }
        ];
    }

    getDescription() {
        return (
            '<strong>Is the grid strong enough for this wind or PV plant, and which studies does it need?</strong><br>' +
            'Following CIGRE Technical Brochure 671 (Connection of wind farms to weak AC networks), the study calculates the fault levels ' +
            'without the converter contribution, the SCR at the connection point, the ESCR and composite SCR at the MV collector and the turbines, ' +
            'the X/R ratio, the voltage sensitivity, the fault level left for other plants and the RoCoF, for the system intact and with outages. ' +
            'It adds the weighted SCR (WSCR) of the NERC guideline on low short-circuit strength systems, by MW and by MVA with STATCOMs and SVCs, ' +
            'and can replace the collector system by its WECC power flow equivalent. ' +
            'A small-signal screening after CIGRE TB 928 (2024) gives the modes of the plant over the grid strength, alone and with a ' +
            'grid-following or grid-forming STATCOM, and the smallest grid-forming STATCOM that keeps the plant stable. ' +
            'It classifies the connection as strong, weak or very weak, follows the planning flowchart of the brochure (Fig. 7-16) ' +
            'and lists the studies to run next. ' +
            '<a href="https://electrisim.com/documentation.html#weak-grid-connection" target="_blank" rel="noopener noreferrer">Documentation</a>'
        );
    }

    /** Show the fault levels of the chosen External Grid in the empty fields. */
    _showGridPlaceholders() {
        const id = this.inputs.get('ext_grid_id')?.value;
        const grid = this._grids.find((g) => g.id === id) || this._grids[0];
        GRID_FIELDS.forEach(({ id: field, attr, unit }) => {
            const input = this.inputs.get(field);
            if (!input) return;
            const v = grid ? grid[attr] : '';
            input.placeholder = v !== undefined && v !== '' ? `${v}${unit ? ' ' + unit : ''} from the External Grid` : '';
        });
    }

    show(callback) {
        super.show(async (values) => {
            try {
                const hasSubscription = await this.checkSubscriptionStatus();
                if (!hasSubscription) {
                    if (window.showSubscriptionModal) window.showSubscriptionModal();
                    else alert('A subscription is required for the Weak Grid Connection study.');
                    return;
                }
            } catch (e) {
                alert('Unable to verify subscription status. Please try again.');
                return;
            }
            if (callback) callback(values);
        });
        this._showGridPlaceholders();
        const select = this.inputs.get('ext_grid_id');
        if (select) this.addEventListener(select, 'change', () => this._showGridPlaceholders());
        for (let k = 1; k <= NEARBY_PLANT_ROWS; k++) {
            const bus = this.inputs.get(`nearby_${k}_bus`);
            if (bus) this.addEventListener(bus, 'change', () => this._showNearbyRows());
        }
        this._showNearbyRows();
    }

    /** A nearby plant row opens once its bus is chosen; the next row's bus appears after that. */
    _showNearbyRows() {
        const group = (id) => this.inputs.get(id)?.parentElement;
        const setShown = (id, shown) => { const g = group(id); if (g) g.style.display = shown ? '' : 'none'; };
        let previousSet = true;
        for (let k = 1; k <= NEARBY_PLANT_ROWS; k++) {
            const isSet = !!this.inputs.get(`nearby_${k}_bus`)?.value;
            setShown(`nearby_${k}_bus`, previousSet || isSet);
            ['mw', 'mscr', 'x_percent'].forEach((f) => setShown(`nearby_${k}_${f}`, isSet));
            previousSet = isSet;
        }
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

globalThis.WeakGridConnectionDialog = WeakGridConnectionDialog;
