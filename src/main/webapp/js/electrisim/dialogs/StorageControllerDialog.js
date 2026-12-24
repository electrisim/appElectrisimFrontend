import { OpenDssControlDialog } from './openDssControlDialog.js?v=5f0ea92e66';

const HINT = {
    PeakShave: 'Discharges as much as needed to keep the watched power at or below the target.',
    LoadFollow: 'From the discharge hour on, keeps the watched power at what it was then.',
    Time: 'Discharges from the discharge hour on, at the storage\'s rate.',
    Support: 'Discharges to keep power flowing back at or above the target.'
};

export class StorageControllerDialog extends OpenDssControlDialog {
    constructor(editorUi) {
        const mode = (...modes) => (v) => modes.includes(v.mode);
        super('StorageController Parameters', editorUi,
            'Charges and discharges storages in the OpenDSS load flow. The solution mode Daily shows it over 24 hours.', [
                { id: 'name', label: 'Control name', type: 'text', value: 'StorageController' },
                { id: 'element', label: 'Controlled storages', type: 'elements', of: ['Storage'], value: '' },
                { id: 'monitor', label: 'Watched line or transformer', type: 'element', of: ['Line', 'Transformer', 'Three Winding Transformer'], value: '',
                    empty: 'automatic', hint: 'Automatic: the one at the external grid.' },
                { id: 'mode', label: 'Discharging', type: 'select', value: 'PeakShave', hint: (v) => HINT[v.mode],
                    options: [['PeakShave', 'Peak shaving'], ['LoadFollow', 'Load following'], ['Time', 'By time'], ['Support', 'Support']] },
                { id: 'kwtarget', label: 'Target (kW)', type: 'number', value: '0', when: mode('PeakShave', 'Support') },
                { id: 'kwtarget_low', label: 'Charge while below (kW)', type: 'number', value: '', placeholder: 'charge by time',
                    hint: 'Empty: charging starts at the charging hour.', when: mode('PeakShave') },
                { id: 'discharge_hour', label: 'Discharge from (hour)', type: 'number', value: '17', when: mode('LoadFollow', 'Time') },
                { id: 'charge_hour', label: 'Charge from (hour)', type: 'number', value: '2', when: (v) => v.mode !== 'PeakShave' || !(parseFloat(v.kwtarget_low) > 0) },
                { id: 'pct_reserve', label: 'Minimum reserve (%)', type: 'number', value: '20' },
                { id: 'enabled', label: 'Enabled', type: 'checkbox', value: true }
            ]);
    }
}

globalThis.StorageControllerDialog = StorageControllerDialog;
