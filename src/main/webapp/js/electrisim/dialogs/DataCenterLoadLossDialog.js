// DataCenterLoadLossDialog.js - settings of the Data Center Load Loss study (pandapower)
import { Dialog } from '../Dialog.js?v=c71ae0180e';
import { ensureSubscriptionFunctions } from '../ensureSubscriptionFunctions.js?v=7aba60afee';

const CURVE_HELP =
    'What the sites tolerate at their connection point. ITIC is what IT power supplies stand without a UPS; ' +
    'the grid rules ask a site to stay connected for longer.';

function attributeOf(cell, name) {
    return cell?.value?.getAttribute ? cell.value.getAttribute(name) : null;
}

/** The loads on the diagram: { refs, label, computational }. refs are the names the backend knows the load by. */
export function listDiagramLoads(graph) {
    const model = graph?.getModel?.();
    if (!model?.cells) return [];
    const loads = [];
    const seen = new Map();
    for (const cell of Object.values(model.cells)) {
        const style = cell?.style || '';
        if (!cell?.vertex || !/(?:^|;)shapeELXXX=Load(?:;|$)/.test(style)) continue;
        const base = String(attributeOf(cell, 'name') || '').trim() || 'Load';
        const n = (seen.get(base) || 0) + 1;
        seen.set(base, n);
        const objectId = typeof mxObjectIdentity !== 'undefined' ? mxObjectIdentity.get(cell) : cell.mxObjectId;
        loads.push({
            refs: [String(cell.id), String(objectId || '').replace('#', '_')].filter(Boolean),
            label: n > 1 ? `${base} (${n})` : base,
            p_mw: Number(attributeOf(cell, 'p_mw')) || 0,
            computational: attributeOf(cell, 'dc_computational_enabled') === 'true'
        });
    }
    return loads.sort((x, y) => x.label.localeCompare(y.label, undefined, { numeric: true }));
}

/** Loads ticked at first: those marked as computational, else those named like a data center, else all. */
export function defaultLoadChoice(loads) {
    const marked = loads.filter((l) => l.computational);
    if (marked.length) return marked;
    const named = loads.filter((l) => /data.?cent|(^|[^a-z])dc([^a-z]|$)/i.test(l.label));
    return named.length ? named : loads;
}

export class DataCenterLoadLossDialog extends Dialog {
    constructor(editorUi) {
        super('Data Center Load Loss', 'Calculate');
        this.useStudyModalShell = true;
        this.ui = editorUi || window.App?.main?.editor?.editorUi;
        this.graph = this.ui?.editor?.graph;
        this._loads = listDiagramLoads(this.graph);

        const num = (id, label, value, min, max, step, description) =>
            ({ id, label, type: 'number', value: String(value), min: String(min), max: String(max), step: String(step), description });
        this.parameters = [
            { id: 'load_ids', label: 'Data centers', type: 'custom', value: '' },
            {
                id: 'curve', label: 'Ride-through of the sites', type: 'select', description: CURVE_HELP,
                options: [
                    { value: 'itic', label: 'ITIC / CBEMA: IT equipment without a UPS', default: true },
                    { value: 'pjm', label: 'PJM proposal (2026)' },
                    { value: 'ercot', label: 'ERCOT NOGRR 282' },
                    { value: 'miso_spp', label: 'MISO / SPP' },
                    { value: 'custom', label: 'Own curve (enter below)' }
                ]
            },
            {
                id: 'custom_curve', label: 'Own curve: voltage in p.u., seconds; one step after the other', type: 'text',
                value: '0.9, 2; 0.8, 0.5; 0.5, 0.25',
                description: 'Each step: below this voltage the site stays connected this long. Used only with "Own curve".'
            },
            num('clearing_ms', 'Fault clearing time, 100 kV and above (ms)', 80, 1, 10000, 1),
            num('clearing_lv_ms', 'Fault clearing time, below 100 kV (ms)', 300, 1, 10000, 1),
            num('dips_per_fault', 'Dips per fault within one minute', 1, 1, 20, 1,
                '1 = no reclosing. Every reclosing onto a permanent fault adds a dip.'),
            num('counter_limit', 'Site controls leave the grid after this many dips', 3, 0, 20, 1,
                '0 = the sites do not count dips. Three in one minute is typical (NERC, 2025).'),
            num('transfer_pu', 'A dip counts, and the UPS takes over, below (p.u.)', 0.85, 0.05, 1, 0.01),
            num('high_voltage_pu', 'Sites also leave above this voltage (p.u.)', 1.1, 1, 2, 0.01,
                'Checked after the first sites have gone: the voltage rises and can push out more.'),
            {
                id: 'fault_type', label: 'Fault type', type: 'radio',
                options: [
                    { value: 'both', label: 'Three-phase and single-phase', default: true },
                    { value: '3ph', label: 'Three-phase' },
                    { value: '1ph', label: 'Single-phase to ground' }
                ]
            },
            {
                id: 'fault_places', label: 'Faults on', type: 'radio',
                options: [
                    { value: 'lines', label: 'Lines', default: true },
                    { value: 'buses', label: 'Buses' },
                    { value: 'both', label: 'Lines and buses' }
                ]
            },
            {
                id: 'voltage_measure', label: 'Voltage the sites react to', type: 'radio',
                options: [
                    { value: 'min_phase', label: 'Lowest phase voltage', default: true },
                    { value: 'positive_sequence', label: 'Positive sequence' }
                ]
            },
            {
                id: 'sc_case', label: 'Short-circuit power of the grid', type: 'radio',
                options: [
                    { value: 'max', label: 'Maximum', default: true },
                    { value: 'min', label: 'Minimum (deeper dips further away)' }
                ]
            },
            num('points_per_line', 'Fault positions per line', 5, 1, 20, 1),
            num('min_kv', 'Only faults at or above (kV)', 0, 0, 1500, 1),
            num('fault_resistance_ohm', 'Fault resistance (ohm)', 0, 0, 1000, 0.1),
            num('limit_mw', 'Largest acceptable load loss (MW)', 0, 0, 100000, 1, '0 = no limit to check.'),
            {
                id: 'frequency', label: 'Frequency', type: 'radio',
                options: [{ value: '60', label: '60 Hz', default: true }, { value: '50', label: '50 Hz' }]
            }
        ];
    }

    getDescription() {
        return (
            '<strong>Which grid faults make data centers leave the grid, and how many MW go at once?</strong><br>' +
            'A fault is placed along every line. The study finds the voltage dip at each data center, checks it against ' +
            'the ride-through curve and the dip counter of the site, and then checks whether the voltage rise after the ' +
            'loss pushes out more sites. ' +
            '<a href="https://electrisim.com/documentation.html#data-center-load-loss" target="_blank" rel="noopener noreferrer">Documentation</a>'
        );
    }

    createCustomParameter(param) {
        if (param.id !== 'load_ids') return null;
        const wrap = document.createElement('div');
        const hidden = document.createElement('input');
        hidden.type = 'hidden';
        hidden.id = param.id;
        this.inputs.set(param.id, hidden);
        wrap.appendChild(hidden);
        if (!this._loads.length) {
            const empty = document.createElement('div');
            empty.textContent = 'There is no Load on this diagram. Draw each data center as a Load.';
            Object.assign(empty.style, { fontSize: '13px', color: '#6c757d' });
            wrap.appendChild(empty);
            return wrap;
        }
        const list = document.createElement('div');
        Object.assign(list.style, {
            border: '1px solid #ced4da', borderRadius: '4px', maxHeight: '170px', overflowY: 'auto', background: '#fff'
        });
        const count = document.createElement('div');
        Object.assign(count.style, { fontSize: '12px', color: '#495057', marginTop: '4px' });
        const chosen = new Set(defaultLoadChoice(this._loads));
        const boxes = this._loads.map((load) => {
            const row = document.createElement('label');
            Object.assign(row.style, {
                display: 'flex', alignItems: 'center', gap: '8px', padding: '5px 8px', cursor: 'pointer',
                fontSize: '13px', borderBottom: '1px solid #f1f3f5'
            });
            const box = document.createElement('input');
            box.type = 'checkbox';
            box.checked = chosen.has(load);
            const name = document.createElement('span');
            name.textContent = load.label;
            name.style.flex = '1';
            const mw = document.createElement('span');
            mw.textContent = `${load.p_mw.toLocaleString('en-US')} MW`;
            mw.style.color = '#6c757d';
            row.append(box, name, mw);
            list.appendChild(row);
            return { box, load };
        });
        const sync = () => {
            const on = boxes.filter((b) => b.box.checked).map((b) => b.load);
            hidden.value = on.flatMap((l) => l.refs).join(',');
            const total = on.reduce((sum, l) => sum + l.p_mw, 0);
            count.textContent = on.length
                ? `${on.length} of ${boxes.length} loads, ${total.toLocaleString('en-US')} MW`
                : 'None selected';
        };
        boxes.forEach((b) => b.box.addEventListener('change', sync));
        wrap.append(list, count);
        sync();
        return wrap;
    }

    getFormValues() {
        const values = {};
        this.parameters.forEach((param) => {
            if (param.type === 'radio') {
                const on = param.options.find((o) => this.inputs.get(`${param.id}_${o.value}`)?.checked);
                values[param.id] = (on || param.options.find((o) => o.default)).value;
            } else {
                values[param.id] = this.inputs.get(param.id)?.value ?? param.value ?? '';
            }
        });
        return values;
    }

    show(callback) {
        super.show(async (values) => {
            try {
                if (!(await this.checkSubscriptionStatus())) {
                    if (window.showSubscriptionModal) window.showSubscriptionModal();
                    else alert('A subscription is required for Data Center Load Loss.');
                    return;
                }
            } catch (e) {
                alert('Unable to verify subscription status. Please try again.');
                return;
            }
            if (!String(values.load_ids || '').trim()) {
                alert('Select at least one data center.');
                return;
            }
            callback?.(values);
        });
    }

    async checkSubscriptionStatus() {
        await ensureSubscriptionFunctions();
        if (window.checkSubscriptionStatus) return window.checkSubscriptionStatus();
        return window.SubscriptionManager?.checkSubscriptionStatus?.() ?? false;
    }
}

globalThis.DataCenterLoadLossDialog = DataCenterLoadLossDialog;
