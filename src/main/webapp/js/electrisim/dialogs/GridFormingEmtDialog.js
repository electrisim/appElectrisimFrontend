// GridFormingEmtDialog.js - settings of the Grid-Forming STATCOM EMT Test
import { Dialog } from '../Dialog.js?v=07a59f78d0';
import { ensureSubscriptionFunctions } from '../ensureSubscriptionFunctions.js?v=99777c1f1a';

function cellAttr(cell, name) {
    try {
        return cell?.value?.getAttribute ? (cell.value.getAttribute(name) || '') : '';
    } catch (e) {
        return '';
    }
}

function listStatcoms(graph) {
    const model = graph?.getModel?.();
    if (!model) return [];
    const cells = (typeof model.getDescendants === 'function' ? model.getDescendants() : null)
        || Object.values(model.cells || {});
    const out = [];
    cells.forEach((cell) => {
        const style = typeof cell?.getStyle === 'function' ? (cell.getStyle() || '') : '';
        if (!/shapeELXXX=SSC(;|$)/.test(style) || !cell.value) return;
        const qMax = Math.abs(parseFloat(cellAttr(cell, 'q_max_mvar')));
        const qMin = Math.abs(parseFloat(cellAttr(cell, 'q_min_mvar')));
        const rating = Math.max(Number.isFinite(qMax) ? qMax : 0, Number.isFinite(qMin) ? qMin : 0);
        out.push({
            value: cell.getId(),
            label: `${cellAttr(cell, 'name') || 'STATCOM'} (${rating > 0 ? `±${rating} Mvar` : 'no Q rating set'})`
        });
    });
    return out;
}

export const EMT_REQUIREMENT_SETS = {
    pse_island: 'TSO, 1st set of requirements: island operation with FSM / LFSM, plain STATCOM, no supercapacitors',
    pse_grid_forming: 'TSO, 2nd set of requirements: grid-forming STATCOM with supercapacitors',
    custom: 'Custom: the sizing settings remembered in this diagram'
};

export class GridFormingEmtDialog extends Dialog {
    constructor(editorUi, options = {}) {
        super('Grid-Forming STATCOM EMT Test', 'Calculate');
        this.preset = options?.preset || null;
        this.useStudyModalShell = true;
        this.studyModalBoxWidth = 780;
        this.ui = editorUi || window.App?.main?.editor?.editorUi;
        this.graph = this.ui?.editor?.graph;
        const statcoms = listStatcoms(this.graph);
        this._hasStatcom = statcoms.length > 0;

        this.parameters = [
            { type: 'section', label: 'Model' },
            {
                id: 'statcom_id', label: 'STATCOM to test', type: 'select',
                options: statcoms.length ? statcoms : [{ value: '', label: 'No STATCOM on this diagram' }]
            },
            {
                id: 'requirement_set', label: 'Requirement set', type: 'select',
                description: 'The converter rating and the supercapacitor bank come from Grid-Forming STATCOM Sizing with this set (with your sizing settings when you ran the sizing for the same set).',
                options: Object.entries(EMT_REQUIREMENT_SETS).map(([value, label]) => ({ value, label, default: value === 'pse_grid_forming' }))
            },
            {
                id: 'control', label: 'STATCOM control', type: 'select',
                options: [
                    { value: 'auto', label: 'From the sizing: grid forming when it needs a bank, else grid following', default: true },
                    { value: 'gfm', label: 'Grid forming (virtual synchronous machine with supercapacitors)' },
                    { value: 'gfl', label: 'Grid following (PLL and current control, no storage)' }
                ]
            },
            { id: 'compare', label: 'Also run the other control on the same events, for comparison', type: 'checkbox', value: true },
            {
                id: 'rating_mode', label: 'Converter rating for the test', type: 'select',
                options: [
                    { value: 'model', label: 'The STATCOM rating in the model', default: true },
                    { value: 'sizing', label: 'The rating the sizing asks for (if larger)' },
                    { value: 'value', label: 'The rating in the next field' }
                ]
            },
            { id: 'rating_mva', label: 'Converter rating [MVA]', type: 'number', value: '', min: '1', step: '10' },
            {
                id: 'current_limit_pu', label: 'Current limit [p.u. of the rating]', type: 'number', value: '', min: '0.2', max: '3', step: '0.05',
                description: 'Leave empty to use the short-time current capability of the sizing.'
            },
            {
                id: 'q0_mode', label: 'Reactive power before the event', type: 'select',
                options: [
                    { value: 'load_flow', label: 'From the load flow of this model', default: true },
                    { value: 'value', label: 'The value in the next field' }
                ]
            },
            { id: 'q0_mvar', label: 'Reactive power before the event [Mvar] (+ capacitive)', type: 'number', value: '0', step: '10' },
            {
                id: 'grid_case', label: 'Grid strength at the STATCOM bus (turbines out of service)', type: 'select',
                options: [
                    { value: 'max', label: 'Maximum short-circuit power of the External Grid', default: true },
                    { value: 'min', label: 'Minimum short-circuit power of the External Grid' },
                    { value: 'scr', label: 'The short-circuit ratio in the next fields' }
                ]
            },
            { id: 'scr_value', label: 'Short-circuit ratio on the converter rating', type: 'number', value: '3', min: '0.2', step: '0.5' },
            { id: 'xr_value', label: 'X/R of the grid', type: 'number', value: '10', min: '0.5', step: '1' },
            {
                id: 'frequency', label: 'Frequency', type: 'radio',
                options: [{ value: '50', label: '50 Hz', default: true }, { value: '60', label: '60 Hz' }]
            },

            { type: 'section', label: 'Grid events', subtitle: 'Each event acts at the grid source and runs once per control. Empty fields take the values of the sizing.' },
            { id: 'ev_phase_jump', label: 'Phase jump of the grid voltage (voltage source behaviour)', type: 'checkbox', value: true },
            { id: 'phase_jump_deg', label: 'Phase jump [degrees]', type: 'number', value: '', min: '1', max: '60', step: '1' },
            { id: 'ev_rocof', label: 'RoCoF ramp, falling and rising (synthetic inertia)', type: 'checkbox', value: true },
            { id: 'rocof_hz_s', label: 'RoCoF [Hz/s]', type: 'number', value: '', min: '0.05', step: '0.1' },
            { id: 'f_min_hz', label: 'Lowest frequency [Hz]', type: 'number', value: '', step: '0.1' },
            { id: 'f_max_hz', label: 'Highest frequency [Hz]', type: 'number', value: '', step: '0.1' },
            { id: 'hold_s', label: 'Time at the lowest / highest frequency [s]', type: 'number', value: '2', min: '0.2', step: '0.5' },
            { id: 'ev_oscillation', label: 'Grid frequency oscillation (damping)', type: 'checkbox', value: true },
            { id: 'osc_hz', label: 'Oscillation frequency [Hz]', type: 'number', value: '', min: '0.05', max: '5', step: '0.1' },
            { id: 'osc_df_hz', label: 'Oscillation amplitude [± Hz]', type: 'number', value: '0.05', min: '0.001', max: '1', step: '0.01' },
            { id: 'ev_dip', label: 'Balanced voltage dip (fault ride-through, current limit)', type: 'checkbox', value: true },
            { id: 'dip_retained_pu', label: 'Retained voltage of the grid source [p.u.]', type: 'number', value: '0.2', min: '0', max: '0.95', step: '0.05' },
            { id: 'dip_duration_ms', label: 'Dip duration [ms]', type: 'number', value: '150', min: '10', max: '3000', step: '10' },
            { id: 'ev_design', label: 'Sizing check: phase jump, RoCoF and oscillation together, bank at end of life', type: 'checkbox', value: true },

            { type: 'section', label: 'Grid-forming control (virtual synchronous machine)', subtitle: 'The inertia and the oscillation damping come from the sizing duties; the damping of the swing mode is set for a damping ratio of 0.7.' },
            { id: 'h_override_s', label: 'Inertia constant on the converter rating [s]', type: 'number', value: '', min: '0.5', step: '0.5', description: 'Leave empty for the H of the sizing (converted to the converter rating).' },
            { id: 'pod_droop_percent', label: 'Oscillation damping gain as a droop [%]', type: 'number', value: '', min: '0.1', step: '0.5', description: 'Leave empty to reach the damping power of the sizing at the test oscillation. The output is limited to that power.' },

            { type: 'section', label: 'Grid-following control' },
            { id: 'pll_hz', label: 'PLL bandwidth [Hz]', type: 'number', value: '15', min: '1', max: '60', step: '1' },
            { id: 'frt_k_factor', label: 'Reactive current in a dip: k-factor', type: 'number', value: '2', min: '0', max: '10', step: '0.5' }
        ];
    }

    getDescription() {
        return (
            '<strong>Does the sized STATCOM do what the Grid Code asks, in the time domain?</strong><br>' +
            'The test runs Grid-Forming STATCOM Sizing first, then puts the STATCOM and its supercapacitor bank (at end of life) ' +
            'against the grid at its bus, the way grid-forming specifications test a unit: a phase jump, RoCoF ramps, a frequency ' +
            'oscillation, a voltage dip and the sizing events. It runs a balanced three-phase EMT model with the grid-forming control ' +
            '(virtual synchronous machine) and, for comparison, a plain grid-following STATCOM. ' +
            '<a href="https://electrisim.com/documentation.html#grid-forming-emt" target="_blank" rel="noopener noreferrer">Documentation</a>'
        );
    }

    show(callback) {
        super.show(async (values) => {
            try {
                const hasSubscription = await this.checkSubscriptionStatus();
                if (!hasSubscription) {
                    if (window.showSubscriptionModal) window.showSubscriptionModal();
                    else alert('A subscription is required for the Grid-Forming STATCOM EMT Test.');
                    return;
                }
            } catch (e) {
                alert('Unable to verify subscription status. Please try again.');
                return;
            }
            if (!this._hasStatcom) {
                alert('This study needs a STATCOM on the diagram. Add a STATCOM (SSC), connect it to a bus and try again.');
                return;
            }
            if (callback) callback(values);
        });
        this._applyPreset();
    }

    /** Selects what the sizing results asked for, over the remembered settings. */
    _applyPreset() {
        Object.entries(this.preset || {}).forEach(([id, value]) => {
            const input = this.inputs?.get?.(id);
            if (!input || value == null || value === '') return;
            if (input.tagName === 'SELECT' && ![...input.options].some((o) => o.value === String(value))) return;
            input.value = String(value);
            input.dispatchEvent(new Event('change', { bubbles: true }));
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

globalThis.GridFormingEmtDialog = GridFormingEmtDialog;
