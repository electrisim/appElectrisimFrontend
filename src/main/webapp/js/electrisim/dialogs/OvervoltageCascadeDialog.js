// OvervoltageCascadeDialog.js - settings of the Overvoltage Cascade study (pandapower)
import { Dialog } from '../Dialog.js?v=cfd6f5eee1';
import { ensureSubscriptionFunctions } from '../ensureSubscriptionFunctions.js?v=7aba60afee';

const UNIT_SHAPES = /(?:^|;)shapeELXXX=(Static Generator|Generator|Wind Turbine|Storage)(?:;|$)/;

function attributeOf(cell, name) {
    return cell?.value?.getAttribute ? cell.value.getAttribute(name) : null;
}

/** Generating units on the diagram that deliver power: { id, name, p_mw, fixed_q }. */
export function listGeneratingUnits(graph) {
    const cells = graph?.getModel?.()?.cells;
    if (!cells) return [];
    const units = [];
    for (const cell of Object.values(cells)) {
        const shape = UNIT_SHAPES.exec(cell?.style || '');
        if (!cell?.vertex || !shape) continue;
        const p = Number(attributeOf(cell, 'p_mw')) || 0;
        const delivered = shape[1] === 'Storage' ? -p : p;
        if (!(delivered > 0) || attributeOf(cell, 'in_service') === 'false') continue;
        units.push({ id: String(cell.id), name: String(attributeOf(cell, 'name') || '').trim() || shape[1], p_mw: delivered, fixed_q: shape[1] === 'Static Generator' });
    }
    return units.sort((x, y) => x.name.localeCompare(y.name, undefined, { numeric: true }));
}

/** The settings the user gave to single units, as sent to the backend; empty fields use the values for all units. */
export function unitTable(rows) {
    const out = {};
    rows.forEach((r) => {
        const own = {};
        const trip = String(r.trip_pu ?? '').trim().replace(',', '.');
        const delay = String(r.delay_s ?? '').trim().replace(',', '.');
        if (trip !== '' && Number.isFinite(Number(trip))) own.trip_pu = Number(trip);
        if (delay !== '' && Number.isFinite(Number(delay))) own.delay_s = Number(delay);
        if (r.can_trip === false) own.can_trip = false;
        if (r.holds_v === true) own.holds_v = true;
        if (Object.keys(own).length) out[r.id] = own;
    });
    return out;
}

function parseTable(text) {
    try {
        const v = JSON.parse(text || '{}');
        return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
    } catch (e) { return {}; }
}

export class OvervoltageCascadeDialog extends Dialog {
    constructor(editorUi) {
        super('Overvoltage Cascade', 'Calculate');
        this.useStudyModalShell = true;
        this.ui = editorUi || window.App?.main?.editor?.editorUi;
        this.graph = this.ui?.editor?.graph;
        this._units = listGeneratingUnits(this.graph);

        const num = (id, label, value, min, max, step, description) =>
            ({ id, label, type: 'number', value: String(value), min: String(min), max: String(max), step: String(step), description });
        this.parameters = [
            num('trip_pu', 'Overvoltage protection trips above (p.u.)', 1.1, 0.8, 3, 0.005, 'Of the rated voltage of the bus where the unit is connected.'),
            num('delay_s', 'Delay of the overvoltage protection (s)', 1, 0, 600, 0.1),
            {
                id: 'units', label: 'Settings of single units', type: 'custom', remember: true, value: '{}',
                description: 'Leave a field empty to use the two values above.'
            },
            {
                id: 'events', label: 'First event: loss of', type: 'select',
                options: [
                    { value: 'unit', label: 'each generating unit', default: true },
                    { value: 'unit,line', label: 'each generating unit and line' },
                    { value: 'unit,line,trafo', label: 'each generating unit, line and transformer' },
                    { value: 'unit,line,trafo,load', label: 'each generating unit, line, transformer and load' }
                ]
            },
            {
                id: 'q_mode', label: 'Reactive power of static generators', type: 'radio',
                options: [
                    { value: 'as_drawn', label: 'Fixed, as drawn (fixed power factor)', default: true },
                    { value: 'voltage', label: 'Voltage control: hold the voltage from before the event' },
                    { value: 'chosen', label: 'Voltage control only at the units marked “Holds V” in the table' }
                ]
            },
            num('q_range_percent', 'Reactive power range with voltage control (± % of P)', 33, 0, 200, 1),
            {
                id: 'reactors_auto', label: 'Shunt reactors that are out of service', type: 'radio',
                options: [
                    { value: 'false', label: 'Stay out (switched by hand)', default: true },
                    { value: 'true', label: 'Switch in automatically' }
                ]
            },
            num('reactor_pu', 'Automatic reactors switch in above (p.u.)', 1.08, 0.8, 2, 0.005),
            num('reactor_delay_s', 'Automatic reactors switch in after (s)', 1, 0, 600, 0.1),
            num('compare_trip_pu', 'Higher protection setting to compare (p.u.)', 1.15, 0.8, 3, 0.005),
            num('limit_mw', 'Largest acceptable loss of generation (MW)', 0, 0, 1000000, 1, '0 = no limit to check. The reference incident of Continental Europe is 3,000 MW.'),
            {
                id: 'frequency', label: 'Frequency', type: 'radio',
                options: [{ value: '50', label: '50 Hz', default: true }, { value: '60', label: '60 Hz' }]
            }
        ];
    }

    getDescription() {
        return (
            '<strong>One unit trips, the voltage rises, the next unit trips. How far does the chain go?</strong><br>' +
            'Every first event is followed step by step until no unit is above its overvoltage setting. The study then repeats ' +
            'the same events with one measure at a time: voltage control at the plants, automatic shunt reactors, a higher setting. ' +
            '<a href="https://electrisim.com/documentation.html#overvoltage-cascade" target="_blank" rel="noopener noreferrer">Documentation</a>'
        );
    }

    createCustomParameter(param) {
        if (param.id !== 'units') return null;
        const wrap = document.createElement('div');
        const hidden = document.createElement('input');
        hidden.type = 'hidden';
        hidden.id = param.id;
        this.inputs.set(param.id, hidden);
        wrap.appendChild(hidden);
        if (!this._units.length) {
            const empty = document.createElement('div');
            empty.textContent = 'No unit on this diagram delivers power. Draw the plants as Static Generators or Generators.';
            Object.assign(empty.style, { fontSize: '13px', color: '#6c757d' });
            wrap.appendChild(empty);
            hidden.value = '{}';
            return wrap;
        }
        const saved = parseTable(param.value);
        const box = document.createElement('div');
        Object.assign(box.style, { border: '1px solid #ced4da', borderRadius: '4px', maxHeight: '230px', overflowY: 'auto', background: '#fff' });
        const table = document.createElement('table');
        table.id = 'overvoltage-units';
        Object.assign(table.style, { width: '100%', borderCollapse: 'collapse', fontSize: '12px' });
        const head = table.insertRow();
        ['Unit', 'MW', 'Trips above (p.u.)', 'Delay (s)', 'Trips', 'Holds V'].forEach((t) => {
            const th = document.createElement('th');
            th.textContent = t;
            Object.assign(th.style, { textAlign: 'left', padding: '5px 6px', background: '#f6f7f8', fontWeight: '600', position: 'sticky', top: '0' });
            head.appendChild(th);
        });
        const rows = this._units.map((unit) => {
            const own = saved[unit.id] || {};
            const tr = table.insertRow();
            const text = (t) => { const td = tr.insertCell(); td.textContent = t; td.style.padding = '4px 6px'; };
            text(unit.name);
            text(unit.p_mw.toLocaleString('en-US', { maximumFractionDigits: 1 }));
            const field = (key, step, title) => {
                const td = tr.insertCell();
                td.style.padding = '3px 6px';
                const input = document.createElement('input');
                input.type = 'number';
                input.step = step;
                input.min = '0';
                input.value = own[key] ?? '';
                input.dataset.unit = unit.name;
                input.dataset.key = key;
                input.setAttribute('aria-label', `${title}, ${unit.name}`);
                Object.assign(input.style, { width: '74px', padding: '3px 5px', border: '1px solid #ced4da', borderRadius: '4px', fontSize: '12px' });
                td.appendChild(input);
                return input;
            };
            const trip = field('trip_pu', '0.005', 'Trips above, p.u.');
            const delay = field('delay_s', '0.1', 'Delay in seconds');
            const tick = (key, on, title, label) => {
                const td = tr.insertCell();
                td.style.padding = '3px 6px';
                const input = document.createElement('input');
                input.type = 'checkbox';
                input.checked = on;
                input.title = title;
                input.dataset.unit = unit.name;
                input.dataset.key = key;
                input.setAttribute('aria-label', `${label}, ${unit.name}`);
                td.appendChild(input);
                return input;
            };
            const can = tick('can_trip', own.can_trip !== false, 'Clear it for a unit without overvoltage protection', 'Can trip');
            const holds = tick('holds_v', unit.fixed_q && own.holds_v === true, unit.fixed_q
                ? 'This plant holds its voltage with reactive power'
                : 'Generators hold their voltage as drawn; this applies to Static Generators', 'Holds the voltage');
            holds.disabled = !unit.fixed_q;
            holds.addEventListener('change', () => {        // marking a plant only counts with this choice
                const chosen = this.inputs.get('q_mode_chosen');
                if (holds.checked && chosen && !this.inputs.get('q_mode_voltage')?.checked) chosen.checked = true;
            });
            return { id: unit.id, trip, delay, can, holds };
        });
        const sync = () => {
            hidden.value = JSON.stringify(unitTable(rows.map((r) => ({ id: r.id, trip_pu: r.trip.value, delay_s: r.delay.value, can_trip: r.can.checked, holds_v: r.holds.checked }))));
            // empty fields show the value that applies
            const all = { trip_pu: this.inputs.get('trip_pu')?.value, delay_s: this.inputs.get('delay_s')?.value };
            rows.forEach((r) => { r.trip.placeholder = all.trip_pu || '1.1'; r.delay.placeholder = all.delay_s || '1'; });
        };
        table.addEventListener('input', sync);
        table.addEventListener('change', sync);
        setTimeout(() => {
            ['trip_pu', 'delay_s'].forEach((id) => this.inputs.get(id)?.addEventListener?.('input', sync));
            sync();
        }, 0);
        box.appendChild(table);
        wrap.appendChild(box);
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
                    else alert('A subscription is required for Overvoltage Cascade.');
                    return;
                }
            } catch (e) {
                alert('Unable to verify subscription status. Please try again.');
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

globalThis.OvervoltageCascadeDialog = OvervoltageCascadeDialog;
