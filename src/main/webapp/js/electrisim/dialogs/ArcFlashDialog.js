// ArcFlashDialog.js - Dialog for IEEE 1584-2018 Arc Flash parameters
import { Dialog } from '../Dialog.js?v=fc828cad8b';
import { ensureSubscriptionFunctions } from '../ensureSubscriptionFunctions.js?v=7aba60afee';

export class ArcFlashDialog extends Dialog {
    constructor(editorUi) {
        super('Arc Flash Parameters', 'Calculate');

        this.useStudyModalShell = true;
        this.studyModalBoxWidth = 720;

        this.ui = editorUi || window.App?.main?.editor?.editorUi;
        this.graph = this.ui?.editor?.graph;

        this.parameters = [
            {
                id: 'method',
                label: 'Method',
                type: 'radio',
                options: [
                    { value: 'ieee', label: 'IEEE 1584-2018: incident energy and PPE category', default: true },
                    { value: 'dguv', label: 'Arc energy method (DGUV 203-077): protection class APC 1 or 2' },
                    { value: 'open_air', label: 'Open air, one conductor to earth: lines and outdoor substations above 1 kV' }
                ]
            },
            {
                id: 'electrode_config',
                label: 'Electrode Configuration',
                type: 'radio',
                options: [
                    { value: 'VCB', label: 'VCB – Vertical in box (switchgear/MCC)', default: true },
                    { value: 'VCBB', label: 'VCBB – Vertical in box with barrier' },
                    { value: 'HCB', label: 'HCB – Horizontal in box' },
                    { value: 'VOA', label: 'VOA – Vertical open air' },
                    { value: 'HOA', label: 'HOA – Horizontal open air' }
                ]
            },
            {
                id: 'working_distance_mm',
                label: 'Working Distance (mm)',
                type: 'number',
                value: '455',
                min: '305',
                step: '1'
            },
            {
                id: 'conductor_gap_mm',
                label: 'Conductor Gap (mm)',
                type: 'number',
                value: '25',
                min: '1',
                step: '1'
            },
            {
                id: 'enclosure_height_mm',
                label: 'Enclosure Height (mm)',
                type: 'number',
                value: '508',
                min: '100',
                step: '1'
            },
            {
                id: 'enclosure_width_mm',
                label: 'Enclosure Width (mm)',
                type: 'number',
                value: '508',
                min: '100',
                step: '1'
            },
            {
                id: 'enclosure_depth_mm',
                label: 'Enclosure Depth (mm)',
                type: 'number',
                value: '508',
                min: '100',
                step: '1'
            },
            {
                id: 'clearing_time_s',
                label: 'Clearing Time at Iarc (s)',
                type: 'number',
                value: '0.2',
                min: '0.001',
                step: '0.001'
            },
            {
                id: 'clearing_time_min_s',
                label: 'Clearing Time at Iarc-min (s)',
                type: 'number',
                value: '0.2',
                min: '0.001',
                step: '0.001'
            },
            { id: 'clearing_s', label: 'Arc duration: time until the protection trips (s)', type: 'number', value: '0.2', min: '0.001', max: '10', step: '0.001' },
            { id: 'air_distance_mm', label: 'Working distance (mm)', type: 'number', value: '381', min: '100', max: '10000', step: '1' },
            { id: 'gap_mm', label: 'Arc length (mm; empty: usual for the voltage)', type: 'number', value: '', min: '1', step: '1' },
            { id: 'rating_cal', label: 'Arc rating of the clothing (cal/cm²)', type: 'number', value: '8', min: '0.1', step: '0.1' },
            { id: 'distance_mm', label: 'Working distance (mm)', type: 'number', value: '300', min: '100', max: '5000', step: '10' },
            { id: 'transmission_factor', label: 'Transmission factor kT (1 small enclosure, 1.5 to 1.9 large, 2.4 open)', type: 'number', value: '1', min: '0.5', max: '3', step: '0.1' },
            { id: 'current_factor', label: 'Arc current / smallest short-circuit current (low voltage)', type: 'number', value: '0.5', min: '0.1', max: '1', step: '0.05' },
            { id: 'class1_kj', label: 'Test energy of class APC 1 (kJ)', type: 'number', value: '168', min: '1', step: '1' },
            { id: 'class2_kj', label: 'Test energy of class APC 2 (kJ)', type: 'number', value: '320', min: '1', step: '1' }
        ];
        const dguv = new Set(['clearing_s', 'distance_mm', 'transmission_factor', 'current_factor', 'class1_kj', 'class2_kj']);
        const air = new Set(['air_distance_mm', 'gap_mm', 'rating_cal']);
        this.parameters.slice(1).forEach((p) => { p.when = { method: p.id === 'clearing_s' ? 'dguv open_air' : dguv.has(p.id) ? 'dguv' : air.has(p.id) ? 'open_air' : 'ieee' }; });
    }

    getDescription() {
        return '<strong>Configure IEEE 1584-2018 arc flash parameters</strong><br>' +
            'A 3-phase max short-circuit study is run first, then incident energy, arc-flash boundary, ' +
            'and PPE category are calculated for each bus. Buses above 15&nbsp;kV use the Ralph Lee method. ' +
            'Typical working distance: LV 455&nbsp;mm, MV 610&nbsp;mm. The arc energy method compares the energy of the arc with the test energy of protective clothing.';
    }

    show(callback) {
        super.show(async (values) => {
            try {
                const hasSubscription = await this.checkSubscriptionStatus();
                if (!hasSubscription) {
                    if (window.showSubscriptionModal) {
                        window.showSubscriptionModal();
                    } else {
                        alert('A subscription is required to use the Arc Flash analysis feature.');
                    }
                    return;
                }

                // Prefer named object if Dialog returns one; otherwise take them from the array
                let params;
                if (values && typeof values === 'object' && !Array.isArray(values) && ('electrode_config' in values || 'working_distance_mm' in values)) {
                    params = values;
                } else if (Array.isArray(values)) {
                    // Dialog gives the values by position and by name
                    params = Object.fromEntries(this.parameters.map((p, k) => [p.id, values[p.id] ?? values[k]]));
                } else {
                    params = values || {};
                }

                if (callback) {
                    callback(params);
                }
            } catch (error) {
                console.error('ArcFlashDialog: Error checking subscription status:', error);
                alert('Unable to verify subscription status. Please try again.');
            }
        });
    }

    async checkSubscriptionStatus() {
        try {
            await ensureSubscriptionFunctions();
            if (window.checkSubscriptionStatus) {
                return await window.checkSubscriptionStatus();
            }
            if (window.SubscriptionManager && window.SubscriptionManager.checkSubscriptionStatus) {
                return await window.SubscriptionManager.checkSubscriptionStatus();
            }
            return false;
        } catch (error) {
            console.error('ArcFlashDialog: Error in checkSubscriptionStatus:', error);
            return false;
        }
    }
}
