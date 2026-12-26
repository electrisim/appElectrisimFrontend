import { OpenDssControlDialog } from './openDssControlDialog.js?v=6d88ed0a69';

export class RegControlDialog extends OpenDssControlDialog {
    constructor(editorUi) {
        super('RegControl Parameters', editorUi,
            'Tap changer control of a transformer in the OpenDSS load flow: it steps until the voltage is within the band.', [
                { id: 'name', label: 'Control name', type: 'text', value: 'RegControl' },
                { id: 'transformer', label: 'Transformer', type: 'element', of: ['Transformer'], value: '' },
                { id: 'winding', label: 'Controlled winding', type: 'select', value: '2', options: [['1', '1 (HV)'], ['2', '2 (LV)']] },
                { id: 'vreg', label: 'Regulated voltage (V)', type: 'number', value: '120', hint: 'Secondary voltage: 120 V is the nominal voltage, 122.4 V is 1.02 pu.' },
                { id: 'band', label: 'Bandwidth (V)', type: 'number', value: '3', hint: 'Whole band: 3 V is ±1.25 %. One step is 0.75 V.' },
                { id: 'ptratio', label: 'PT ratio', type: 'number', value: '', placeholder: 'automatic', hint: 'Empty: the ratio that makes the nominal voltage 120 V.' },
                { id: 'ctprim', label: 'CT primary rating (A)', type: 'number', value: '300' },
                { id: 'delaying', label: 'Delay (s)', type: 'number', value: '15' },
                { id: 'enabled', label: 'Enabled', type: 'checkbox', value: true }
            ]);
    }
}

globalThis.RegControlDialog = RegControlDialog;
