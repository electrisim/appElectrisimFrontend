import { OpenDssControlDialog, elementsOf } from './openDssControlDialog.js?v=5f0ea92e66';

const HINT = {
    Voltage: 'Secondary voltage (120 V = nominal): switches on below the ON setting, off above the OFF setting.',
    kvar: 'Reactive power towards the capacitor: switches on above the ON setting, off below the OFF setting. They must be further apart than the capacitor is large.',
    Current: 'Current towards the capacitor, after the CT: switches on above the ON setting, off below the OFF setting.',
    Time: 'Hour of the day (Daily mode): on from the ON setting, off from the OFF setting.'
};
const UNIT = { Voltage: 'V', kvar: 'kvar', Current: 'A', Time: 'h' };

export class CapControlDialog extends OpenDssControlDialog {
    constructor(editorUi) {
        const flow = (v) => v.type === 'kvar' || v.type === 'Current';
        super('CapControl Parameters', editorUi, 'Switches a capacitor on and off in the OpenDSS load flow.', [
            { id: 'name', label: 'Control name', type: 'text', value: 'CapControl' },
            { id: 'capacitor', label: 'Capacitor', type: 'element', of: ['Capacitor'], value: '' },
            { id: 'type', label: 'Controlled by', type: 'select', value: 'Voltage', hint: (v) => HINT[v.type],
                options: [['Voltage', 'Voltage'], ['kvar', 'Reactive power'], ['Current', 'Current'], ['Time', 'Time of day']] },
            { id: 'on_setting', label: (v) => `ON setting (${UNIT[v.type]})`, type: 'number', value: '115' },
            { id: 'off_setting', label: (v) => `OFF setting (${UNIT[v.type]})`, type: 'number', value: '125' },
            { id: 'monitor', label: 'Watched line or transformer', type: 'element', of: ['Line', 'Transformer', 'Three Winding Transformer'], value: '',
                empty: 'automatic', hint: 'Automatic: the one through which the capacitor\'s bus is supplied.', when: flow },
            { id: 'ctratio', label: 'CT ratio', type: 'number', value: '1', when: (v) => v.type === 'Current' },
            { id: 'ptratio', label: 'PT ratio', type: 'number', value: '', placeholder: 'automatic',
                hint: 'Empty: the ratio that makes the nominal voltage 120 V.', when: (v) => v.type === 'Voltage' },
            { id: 'delay', label: 'Delay (s)', type: 'number', value: '15' },
            { id: 'enabled', label: 'Enabled', type: 'checkbox', value: true }
        ]);
    }

    /** Settings that suit the type: volts say nothing about kvar or hours. */
    presets({ type, capacitor }) {
        if (type === 'Time') return ['6', '22'];
        if (type === 'Current') return ['300', '200'];
        if (type === 'kvar') {
            const cell = elementsOf(this.ui?.editor?.graph, ['Capacitor']).find((e) => e.value === capacitor)?.cell;
            const kvar = Math.abs(parseFloat(cell?.value?.getAttribute?.('q_mvar')) || 0) * 1000;
            const setting = String(Math.round(kvar * 0.6) || 600);
            return [setting, `-${setting}`];
        }
        return ['115', '125'];
    }

    changed(id) {
        super.changed();
        if (id === 'type') {
            const [on, off] = this.presets(this.values());
            this.set('on_setting', on);
            this.set('off_setting', off);
        }
    }
}

globalThis.CapControlDialog = CapControlDialog;
