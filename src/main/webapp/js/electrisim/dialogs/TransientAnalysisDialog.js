// TransientAnalysisDialog.js - settings of the transient analysis: one list of events for the EMT waveforms and for
// the ANDES stability study
import { Dialog } from '../Dialog.js?v=647b4dea31';
import { ensureSubscriptionFunctions } from '../ensureSubscriptionFunctions.js?v=7aba60afee';
import { parseCellStyle, getLineBusEndpointsForPayload } from '../loadFlow.js?v=638e696169';

/** Shapes the study knows: what the list calls them, whether a breaker can be put there, and its sides. */
const TYPES = {
    Bus: { group: 'Busbars' },
    Line: { group: 'Lines', breaker: true, sides: ['from', 'to'] },
    Transformer: { group: 'Transformers', breaker: true, sides: ['hv', 'lv'] },
    'Three Winding Transformer': { group: 'Three-winding transformers', breaker: true, sides: ['hv', 'mv', 'lv'] },
    Capacitor: { group: 'Capacitors', breaker: true },
    'Shunt Reactor': { group: 'Shunt reactors', breaker: true },
    Load: { group: 'Loads', breaker: true },
    Motor: { group: 'Motors', breaker: true },
    Switch: { group: 'Switches', breaker: true, noCurrent: true },
    Generator: { group: 'Generators', breaker: true },
    'External Grid': { group: 'External grids', breaker: true },
    Impedance: { group: 'Impedances', breaker: true, sides: ['from', 'to'] }
};
const SIDE_NAMES = { from: 'from-bus end', to: 'to-bus end', hv: 'HV side', mv: 'MV side', lv: 'LV side' };

export const FAULT_TYPES = [
    ['abcg', 'Three-phase to ground'], ['abc', 'Three-phase'], ['ag', 'Single-phase (A) to ground'],
    ['bc', 'Phase to phase (B-C)'], ['bcg', 'Two phases (B, C) to ground']
];
const WAVE = [
    ['time', 'exactly at this time'], ['zero', 'next voltage zero (largest DC offset)'], ['peak', 'next voltage peak']
];
export const SCENARIOS = [
    ['short_circuit', 'Short circuit'],
    ['fault_clearing', 'Fault cleared by breakers (recovery voltage)'],
    ['line_outage', 'Line outage'],
    ['generator_trip', 'Generator trip'],
    ['line_energisation', 'Switch on a line or cable'],
    ['transformer_inrush', 'Switch on a transformer (inrush current)'],
    ['capacitor_switching', 'Switch on a capacitor bank'],
    ['lightning', 'Lightning stroke'],
    ['own', 'Own sequence of events']
];
const KIND_NAMES = { fault: 'Short circuit', close: 'Breaker closes', open: 'Breaker opens', lightning: 'Lightning stroke' };

function attributeOf(cell, name) {
    return cell?.value?.getAttribute ? cell.value.getAttribute(name) : null;
}

function shapeOf(cell) {
    const style = cell?.style || '';
    return style ? parseCellStyle(style)?.shapeELXXX : null;
}

/** Elements of the diagram the study can use: [{ id, label, type, vn_kv, ends }], sorted by type and name. */
export function listStudyElements(graph) {
    const model = graph?.getModel?.();
    if (!model?.cells) return [];
    const found = [];
    const seen = new Map();
    const byPayloadName = new Map();
    for (const cell of Object.values(model.cells)) {
        const type = shapeOf(cell);
        if (!TYPES[type]) continue;
        const base = String(attributeOf(cell, 'name') || '').trim() || type;
        const n = (seen.get(type + base) || 0) + 1;
        seen.set(type + base, n);
        const item = {
            id: String(cell.id), name: String(cell.mxObjectId || '').replace('#', '_'), type, label: n > 1 ? `${base} (${n})` : base, cell,
            vn_kv: Number(attributeOf(cell, 'vn_kv')) || 0,
            size: Number(attributeOf(cell, type === 'Line' ? 'length_km' : 'sn_mva')) || 0
        };
        found.push(item);
        if (type === 'Bus' && cell.mxObjectId) byPayloadName.set(String(cell.mxObjectId).replace('#', '_'), item);
    }
    for (const item of found) {
        if (item.type !== 'Line') continue;
        try {
            const ends = getLineBusEndpointsForPayload(item.cell, model);
            const buses = [byPayloadName.get(String(ends?.busFrom)), byPayloadName.get(String(ends?.busTo))];
            item.ends = buses.map((b) => b?.label);
            item.vn_kv = buses[0]?.vn_kv || buses[1]?.vn_kv || 0;
        } catch (e) { /* not connected: the plain side names are used */ }
    }
    const order = Object.keys(TYPES);
    return found.sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type)
        || a.label.localeCompare(b.label, undefined, { numeric: true }));
}

/** Does the diagram hold anything that moves in a stability study? */
export function hasDynamics(graph) {
    return Object.values(graph?.getModel?.()?.cells || {}).some((cell) => {
        const type = shapeOf(cell);
        if (type === 'Generator' || type === 'SSC') return true;
        if (type === 'Load') return attributeOf(cell, 'dc_computational_enabled') === 'true';
        return (type === 'Static Generator' || type === 'Wind Turbine')
            && !['', 'NONE', 'OFF'].includes(String(attributeOf(cell, 'dyn_plant_kind') || '').toUpperCase());
    });
}

/**
 * Settings that a diagram saved with the former Transient Stability window, in the form of this one.
 * ``old`` holds that window's fields; its names of elements are the ones of the request (mxCell_12).
 */
export function fromStabilitySettings(old, elements) {
    if (!old || typeof old !== 'object') return null;
    const find = (name) => (name ? elements.find((e) => e.name === name) : null);
    const ms = (seconds) => String(Number((Number(seconds) * 1000).toPrecision(9)));
    const events = [];
    const bus = find(old.fault_bus);
    if (bus) {
        const ohm = (pu) => String(Number(((Number(pu) || 0) * bus.vn_kv ** 2 / (Number(old.sn_mva) || 100)).toPrecision(5)));
        const start = Number(old.fault_tf ?? 1);
        events.push({
            kind: 'fault', target: bus.id, fault_type: 'abcg', wave: 'time', t_ms: ms(start), position_percent: '50',
            duration_ms: ms(Math.max(Number(old.fault_tc ?? 1.1) - start, 0.001)),
            r_ohm: ohm(old.fault_rf), x_ohm: Number(old.fault_xf) > 0.0001 ? ohm(old.fault_xf) : '0'
        });
    }
    [[old.toggle_line, old.toggle_t], [old.toggle_gen, old.toggle_gen_t]].forEach(([name, t]) => {
        const item = find(name);
        if (item) events.push({ kind: 'open', target: item.id, side: 'both', t_ms: ms(t ?? 2), chop_a: '0' });
    });
    if (!events.length) return null;
    return {
        mode: 'slow', scenario: 'own', events, tf_s: String(old.tf ?? 10), poi_bus: find(old.poi_bus)?.name || '',
        tstep_ms: Number(old.tstep) > 0 ? ms(old.tstep) : '', frequency: String(old.frequency ?? 50)
    };
}

/** Events and model settings of a ready-made scenario; ``chosen`` is the element selected on the diagram. */
export function scenarioSettings(scenario, elements, chosen) {
    const pick = (types) => {
        const fits = elements.filter((e) => types.includes(e.type));
        const selected = chosen && fits.find((e) => e.id === chosen);
        if (selected || types.includes('Bus')) return selected || fits[0] || null;
        // nothing selected: the main line or transformer rather than the first in the alphabet
        return fits.reduce((best, e) => (!best || e.vn_kv > best.vn_kv || (e.vn_kv === best.vn_kv && e.size > best.size) ? e : best), null);
    };
    const id = (e) => (e ? e.id : '');
    const model = { t_end_ms: '', dt_us: '', stray_nf: '0', saturation: false, residual_flux_percent: '0' };
    const fault = { kind: 'fault', fault_type: 'abcg', r_ohm: '0', x_ohm: '0', t_ms: '20', duration_ms: '', wave: 'zero', position_percent: '50' };
    switch (scenario) {
        case 'short_circuit':
            return { events: [{ ...fault, target: id(pick(chosen ? ['Bus', 'Line'] : ['Bus'])), duration_ms: '100' }], model };
        case 'fault_clearing': {
            const line = pick(['Line']);
            return {
                events: [{ ...fault, target: id(line) },
                    { kind: 'open', target: id(line), side: 'both', t_ms: '80', chop_a: '0' }],
                model: { ...model, stray_nf: '5' }
            };
        }
        case 'line_outage':
            return { events: [{ kind: 'open', target: id(pick(['Line'])), side: 'both', t_ms: '20', chop_a: '0' }], model: { ...model, stray_nf: '5' } };
        case 'generator_trip':
            return { events: [{ kind: 'open', target: id(pick(['Generator'])), side: 'both', t_ms: '20', chop_a: '0' }], model: { ...model, stray_nf: '5' } };
        case 'line_energisation':
            return {
                events: [{ kind: 'close', target: id(pick(['Line'])), side: 'from', t_ms: '20', wave: 'peak', spread_ms: '0' }],
                model: { ...model, stray_nf: '1' }
            };
        case 'transformer_inrush':
            return {
                events: [{ kind: 'close', target: id(pick(['Transformer', 'Three Winding Transformer'])), side: 'hv', t_ms: '20', wave: 'zero', spread_ms: '0' }],
                model: { ...model, t_end_ms: '300', dt_us: '20', saturation: true, residual_flux_percent: '70' }
            };
        case 'capacitor_switching':
            return {
                events: [{ kind: 'close', target: id(pick(['Capacitor'])), side: 'both', t_ms: '20', wave: 'peak', spread_ms: '0' }],
                model
            };
        case 'lightning':
            return {
                events: [{ kind: 'lightning', target: id(pick(chosen ? ['Line', 'Bus'] : ['Line'])) || id(pick(['Bus'])), position_percent: '50',
                    phase: 'A', peak_ka: '10', front_us: '1.2', tail_us: '50', t_ms: '0.005' }],
                model: { ...model, stray_nf: '1' }
            };
        default:
            return null;
    }
}

/** First thing that keeps the study from starting, as a sentence; '' when all is there. */
export function whatIsMissing(events) {
    if (!events.length) return 'Add at least one event.';
    for (let i = 0; i < events.length; i++) {
        if (!events[i].target) return `Event ${i + 1} (${KIND_NAMES[events[i].kind].toLowerCase()}): choose where it happens.`;
    }
    return '';
}

function parseList(text) {
    try {
        const list = JSON.parse(text || '[]');
        return Array.isArray(list) ? list : [];
    } catch (e) {
        return [];
    }
}

const FIELD = 'width:100%;padding:5px 8px;border:1px solid #ced4da;border-radius:4px;font-size:13px;font-family:inherit;background:#fff;box-sizing:border-box;';

function el(tag, css, text) {
    const node = document.createElement(tag);
    if (css) node.style.cssText = css;
    if (text != null) node.textContent = text;
    return node;
}

export class TransientAnalysisDialog extends Dialog {
    constructor(editorUi) {
        super('Transient Analysis: Stability (ANDES) and Waveforms (EMT)', 'Calculate');
        this.useStudyModalShell = true;
        this.studyModalBoxWidth = 860;
        this.ui = editorUi || window.App?.main?.editor?.editorUi;
        this.graph = this.ui?.editor?.graph;
        this._elements = listStudyElements(this.graph);
        const selected = (this.graph?.getSelectionCells?.() || []).map((c) => String(c.id));
        this._chosen = this._elements.find((e) => selected.includes(e.id))?.id || null;
        const type = this._elements.find((e) => e.id === this._chosen)?.type;
        const scenario = {
            Line: 'fault_clearing', Transformer: 'transformer_inrush', Capacitor: 'capacitor_switching', Generator: 'generator_trip'
        }[type] || 'short_circuit';
        const start = scenarioSettings(scenario, this._elements, this._chosen);
        const mode = hasDynamics(this.graph) ? 'both' : 'fast';

        const num = (id, label, value, min, max, step, description) =>
            ({ id, label, type: 'number', value: String(value), min: String(min), max: String(max), step: String(step), description });
        this.parameters = [
            {
                id: 'scenario', label: 'What to study', type: 'select', value: scenario,
                options: SCENARIOS.map(([value, label]) => ({ value, label })),
                description: 'Fills in the events and the settings that suit them. Everything can be changed below.'
            },
            {
                id: 'mode', label: 'Time scale', type: 'radio',
                options: [
                    { value: 'both', label: 'Both, linked: first cycles and seconds', default: mode === 'both' },
                    { value: 'fast', label: 'Waveforms only (EMT): microseconds to cycles', default: mode === 'fast' },
                    { value: 'slow', label: 'Stability only (ANDES): r.m.s. over seconds' }
                ]
            },
            {
                id: 'frequency', label: 'Frequency', type: 'radio',
                options: [{ value: '50', label: '50 Hz', default: true }, { value: '60', label: '60 Hz' }]
            },
            { id: 'events', label: 'Events', type: 'custom', remember: true, value: JSON.stringify(start.events) },
            {
                id: 'arresters', label: 'Surge arresters', type: 'custom', remember: true, value: '[]',
                description: 'Metal-oxide arresters from each phase to ground, with a typical voltage-current curve.'
            },
            { id: 'monitor_buses', label: 'Voltage curves', type: 'custom', remember: true, value: '[]' },
            { id: 'monitor_elements', label: 'Current curves', type: 'custom', remember: true, value: '[]' },
            {
                id: 'slow_section', label: 'Stability (ANDES)', type: 'section',
                subtitle: 'Machines, exciters, governors and converter controls from the Dynamics tabs of the elements.'
            },
            num('tf_s', 'Time of the stability study (s)', 10, 0.1, 120, 'any'),
            num('tstep_ms', 'Its time step (ms)', '', 0, 100, 'any', 'Empty = 10 ms.'),
            {
                id: 'poi_bus', label: 'Busbar of the ride-through check', type: 'select', value: '',
                options: [{ value: '', label: 'None (or the busbar of a data centre load)' },
                    ...this._elements.filter((e) => e.type === 'Bus').map((e) => ({ value: e.name, label: e.label }))]
            },
            { id: 'fast_section', label: 'Waveforms (EMT)', type: 'section' },
            num('t_end_ms', 'Simulated until (ms)', start.model.t_end_ms, 0.001, 20000, 'any', 'Empty = 100 ms after the last event; shorter for lightning.'),
            num('dt_us', 'Time step (µs)', start.model.dt_us, 0.001, 200, 'any', 'Empty = chosen from the events: 20 µs for a fault down to 0.05 µs for lightning.'),
            {
                id: 'sc_case', label: 'Short-circuit power of the grid', type: 'radio',
                options: [
                    { value: 'max', label: 'Maximum (highest fault current)', default: true },
                    { value: 'min', label: 'Minimum (highest switching overvoltage)' }
                ]
            },
            {
                id: 'line_model', label: 'Lines and cables', type: 'radio',
                options: [
                    { value: 'auto', label: 'Travelling waves (constant parameters)', default: true },
                    { value: 'pi', label: 'Pi sections' }
                ]
            },
            num('stray_nf', 'Stray capacitance per phase (nF)', start.model.stray_nf, 0, 10000, 'any',
                'At every busbar and behind every breaker of the study: about 1 to 10 nF. It sets the frequency of a recovery voltage.'),
            { id: 'saturation', label: 'Transformer cores saturate', type: 'checkbox', value: start.model.saturation },
            num('knee_pu', 'Saturation begins at (p.u. flux)', 1.2, 1, 2, 'any'),
            num('air_core_pu', 'Air-core reactance (p.u.)', '', 0, 5, 'any', 'Empty = twice the short-circuit voltage.'),
            num('residual_flux_percent', 'Residual flux in phase A (% of rated peak)', start.model.residual_flux_percent, -100, 100, 'any',
                'For a transformer without voltage at the start. Phases B and C get minus half of it.')
        ];
        this._takeOverOldSettings();
    }

    /** A diagram last studied with the former Transient Stability window opens with what was entered there. */
    _takeOverOldSettings() {
        let saved = {};
        try {
            saved = JSON.parse(this.graph?.getModel?.().getRoot?.()?.value?.getAttribute?.('electrisim_study_settings') || '{}') || {};
        } catch (e) { /* no saved settings */ }
        if (saved.transientAnalysis) return;
        const old = fromStabilitySettings(saved.transientStability, this._elements);
        if (!old) return;
        this.parameters.forEach((param) => {
            if (!(param.id in old)) return;
            if (param.type === 'radio') {
                if (param.options.some((o) => o.value === old[param.id])) {
                    param.options.forEach((o) => { o.default = o.value === old[param.id]; });
                }
            } else param.value = param.id === 'events' ? JSON.stringify(old.events) : old[param.id];
        });
    }

    getDescription() {
        return (
            '<strong>One disturbance on two time scales.</strong> The <strong>EMT</strong> part shows voltages and currents as they really run in the first ' +
            'cycles: DC offset, overvoltages, breaker and lightning stresses. The <strong>ANDES</strong> part shows over seconds whether the machines stay ' +
            'in step and voltage and frequency recover. Linked, machines and converters in the waveforms follow the stability study, and ANDES gets ' +
            'single-phase and line faults from the three-phase network. The waveforms part also writes an <strong>ATP-EMTP</strong> input file. ' +
            '<a href="https://electrisim.com/documentation.html#data-centre-ride-through" target="_blank" rel="noopener noreferrer">Documentation</a>'
        );
    }

    createCustomParameter(param) {
        const wrap = el('div');
        const hidden = el('input');
        hidden.type = 'hidden';
        hidden.id = param.id;
        hidden.value = param.value || '[]';
        this.inputs.set(param.id, hidden);
        wrap.appendChild(hidden);
        if (param.id === 'events' || param.id === 'arresters') {
            // full width: the rows have many fields
            queueMicrotask(() => { if (wrap.parentElement) wrap.parentElement.dataset.studySpan = 'all'; });
        }
        const holder = el('div');
        wrap.appendChild(holder);
        if (param.id === 'events') this._eventEditor(holder, hidden);
        else if (param.id === 'arresters') this._arresterEditor(holder, hidden);
        else {
            const buses = param.id === 'monitor_buses';
            this._checkList(holder, hidden, this._elements.filter((e) => (buses ? e.type === 'Bus' : TYPES[e.type].breaker && !TYPES[e.type].noCurrent)),
                buses ? 'The busbars at the events always get curves. Tick more, up to 12 in all.'
                    : 'Faults and breakers always get curves. Tick more, up to 8.');
        }
        return wrap;
    }

    // ---------------------------------------------------------------- events

    _targets(kind) {
        if (kind === 'fault' || kind === 'lightning') return this._elements.filter((e) => e.type === 'Bus' || e.type === 'Line');
        return this._elements.filter((e) => TYPES[e.type].breaker);
    }

    _targetSelect(items, value, onChange) {
        const select = el('select', FIELD);
        const none = el('option', '', items.length ? 'Choose…' : 'Nothing suitable on this diagram');
        none.value = '';
        select.appendChild(none);
        const groups = new Map();
        items.forEach((item) => {
            const name = TYPES[item.type].group;
            if (!groups.has(name)) {
                const g = document.createElement('optgroup');
                g.label = name;
                groups.set(name, g);
                select.appendChild(g);
            }
            const o = el('option', '', item.vn_kv ? `${item.label} (${item.vn_kv} kV)` : item.label);
            o.value = item.id;
            groups.get(name).appendChild(o);
        });
        select.value = items.some((i) => i.id === value) ? value : '';
        select.onchange = () => onChange(select.value);
        return select;
    }

    _sideOptions(event) {
        const item = this._elements.find((e) => e.id === event.target);
        const sides = item && TYPES[item.type].sides;
        if (!sides) return null;
        const name = (s) => {
            const end = item.ends?.[sides.indexOf(s)];
            return end ? `at ${end}` : SIDE_NAMES[s];
        };
        return [
            ['both', item.type === 'Three Winding Transformer' ? 'all sides' : 'both ends'],
            ...sides.map((s) => [s, event.kind === 'close' ? `${name(s)}, other end open` : `${name(s)} only`])
        ];
    }

    _eventEditor(holder, hidden) {
        const events = parseList(hidden.value).filter((e) => KIND_NAMES[e?.kind]);
        // an element that is no longer on the diagram leaves the field empty
        events.forEach((e) => { if (!this._elements.some((x) => x.id === e.target)) e.target = ''; });
        const save = () => { hidden.value = JSON.stringify(events); };
        const draw = () => {
            holder.replaceChildren();
            events.forEach((event, i) => holder.appendChild(this._eventCard(event, i, save, draw, () => {
                events.splice(i, 1);
                save();
                draw();
            })));
            if (!events.length) holder.appendChild(el('div', 'font-size:13px;color:#6c757d;padding:4px 0 8px;', 'No events yet.'));
            const bar = el('div', 'display:flex;flex-wrap:wrap;gap:6px;align-items:center;font-size:12px;color:#495057;');
            bar.appendChild(el('span', '', 'Add:'));
            Object.entries(KIND_NAMES).forEach(([kind, label]) => {
                const b = el('button', 'padding:4px 10px;border:1px solid #ced4da;border-radius:14px;background:#fff;font-size:12px;cursor:pointer;', label);
                b.type = 'button';
                b.onclick = () => {
                    const last = Math.max(20, ...events.map((e) => (Number(e.t_ms) || 0) + (Number(e.duration_ms) || 0)));
                    const base = {
                        fault: { fault_type: 'ag', r_ohm: '0', x_ohm: '0', duration_ms: '100', wave: 'time', position_percent: '50' },
                        close: { side: 'both', wave: 'time', spread_ms: '0' },
                        open: { side: 'both', chop_a: '0' },
                        lightning: { phase: 'A', peak_ka: '10', front_us: '1.2', tail_us: '50', position_percent: '50' }
                    }[kind];
                    const target = this._targets(kind).find((e) => e.id === this._chosen);
                    events.push({ kind, target: target ? target.id : '', t_ms: String(events.length ? last + 60 : 20), ...base });
                    save();
                    draw();
                };
                bar.appendChild(b);
            });
            holder.appendChild(bar);
        };
        save();
        draw();
        this._setEvents = (list) => {
            events.splice(0, events.length, ...list.map((e) => ({ ...e })));
            save();
            draw();
        };
    }

    _eventCard(event, index, save, redraw, remove) {
        const card = el('div', 'border:1px solid #dee2e6;border-left:3px solid #0b5ed7;border-radius:6px;padding:8px 10px;margin-bottom:8px;background:#fbfcfd;');
        const head = el('div', 'display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;');
        head.appendChild(el('div', 'font-size:13px;font-weight:700;color:#212529;', `${index + 1}. ${KIND_NAMES[event.kind]}`));
        const x = el('button', 'border:none;background:transparent;color:#6c757d;font-size:12px;cursor:pointer;text-decoration:underline;', 'Remove');
        x.type = 'button';
        x.setAttribute('aria-label', `Remove event ${index + 1}`);
        x.onclick = remove;
        head.appendChild(x);
        card.appendChild(head);
        const grid = el('div', 'display:grid;grid-template-columns:repeat(auto-fill,minmax(168px,1fr));gap:8px 12px;align-items:end;');
        card.appendChild(grid);
        const cell = (label, node, wide) => {
            const box = el('label', `display:block;font-size:12px;color:#495057;min-width:0;${wide ? 'grid-column:span 2;' : ''}`);
            box.appendChild(el('span', 'display:block;margin-bottom:2px;', label));
            box.appendChild(node);
            grid.appendChild(box);
        };
        const number = (key, label, min, max, placeholder) => {
            const input = el('input', FIELD);
            input.type = 'number';
            input.step = 'any';
            input.min = String(min);
            input.max = String(max);
            input.value = event[key] ?? '';
            if (placeholder) input.placeholder = placeholder;
            input.oninput = () => { event[key] = input.value; save(); };
            cell(label, input);
        };
        const choice = (key, label, options, wide) => {
            const select = el('select', FIELD);
            options.forEach(([value, text]) => {
                const o = el('option', '', text);
                o.value = value;
                select.appendChild(o);
            });
            if (!options.some(([v]) => v === event[key])) event[key] = options[0][0];
            select.value = event[key];
            select.onchange = () => { event[key] = select.value; save(); };
            cell(label, select, wide);
        };
        const breaker = event.kind === 'open' || event.kind === 'close';
        cell(breaker ? 'Breaker of' : 'Where', this._targetSelect(this._targets(event.kind), event.target, (value) => {
            event.target = value;
            save();
            redraw();
        }), true);
        const onLine = this._elements.find((e) => e.id === event.target)?.type === 'Line';
        if (breaker) {
            const sides = this._sideOptions(event);
            if (sides) choice('side', 'Operates', sides, true);
        } else if (onLine) {
            number('position_percent', 'Position from the from-bus (%)', 0, 100);
        }
        if (event.kind === 'fault') {
            choice('fault_type', 'Type', FAULT_TYPES);
            number('r_ohm', 'Fault resistance (ohm)', 0, 1e6);
            number('x_ohm', 'Fault reactance (ohm)', 0, 1e6, '0 = right here');
        }
        if (event.kind === 'lightning') {
            choice('phase', 'Phase', [['A', 'A'], ['B', 'B'], ['C', 'C']]);
            number('peak_ka', 'Peak current (kA)', 0.01, 500);
            number('front_us', 'Front time (µs)', 0.05, 100);
            number('tail_us', 'Time to half value (µs)', 0.5, 2000);
        }
        number('t_ms', 'Time (ms)', 0, 10000);
        if (event.kind === 'fault' || event.kind === 'close') choice('wave', 'Starts', WAVE);
        if (event.kind === 'fault') number('duration_ms', 'Cleared after (ms)', 0, 10000, 'stays');
        if (event.kind === 'close') number('spread_ms', 'Last pole later by (ms)', 0, 100);
        if (event.kind === 'open') number('chop_a', 'Chops currents below (A)', 0, 1000);
        save();
        return card;
    }

    // ---------------------------------------------------------------- arresters and curves

    _arresterEditor(holder, hidden) {
        const rows = parseList(hidden.value);
        const buses = this._elements.filter((e) => e.type === 'Bus');
        const save = () => { hidden.value = JSON.stringify(rows.filter((r) => r.bus)); };
        const draw = () => {
            holder.replaceChildren();
            rows.forEach((row, i) => {
                const line = el('div', 'display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1.4fr) auto;gap:8px;align-items:center;margin-bottom:6px;');
                line.appendChild(this._targetSelect(buses, row.bus, (value) => { row.bus = value; save(); draw(); }));
                const input = el('input', FIELD);
                input.type = 'number';
                input.step = 'any';
                input.min = '0';
                input.value = row.residual_kv ?? '';
                const vn = buses.find((b) => b.id === row.bus)?.vn_kv;
                input.placeholder = vn ? `Residual voltage at 10 kA: ${Number((2.2 * vn).toPrecision(3))} kV` : 'Residual voltage at 10 kA (kV)';
                input.setAttribute('aria-label', 'Residual voltage at 10 kA in kV');
                input.oninput = () => { row.residual_kv = input.value; save(); };
                line.appendChild(input);
                const x = el('button', 'border:none;background:transparent;color:#6c757d;font-size:12px;cursor:pointer;text-decoration:underline;', 'Remove');
                x.type = 'button';
                x.onclick = () => { rows.splice(i, 1); save(); draw(); };
                line.appendChild(x);
                holder.appendChild(line);
            });
            const add = el('button', 'padding:4px 10px;border:1px solid #ced4da;border-radius:14px;background:#fff;font-size:12px;cursor:pointer;', 'Add an arrester');
            add.type = 'button';
            add.onclick = () => { rows.push({ bus: '', residual_kv: '' }); draw(); };
            holder.appendChild(add);
        };
        save();
        draw();
    }

    _checkList(holder, hidden, items, help) {
        const chosen = new Set(parseList(hidden.value).filter((id) => items.some((i) => i.id === id)));
        const save = () => { hidden.value = JSON.stringify([...chosen]); };
        save();
        holder.appendChild(el('div', 'font-size:12px;color:#6c757d;line-height:1.4;margin-bottom:4px;font-style:italic;', help));
        if (!items.length) return;
        const list = el('div', 'border:1px solid #ced4da;border-radius:4px;max-height:150px;overflow-y:auto;background:#fff;');
        items.forEach((item) => {
            const row = el('label', 'display:flex;align-items:center;gap:8px;padding:4px 8px;cursor:pointer;font-size:13px;border-bottom:1px solid #f1f3f5;');
            const box = el('input');
            box.type = 'checkbox';
            box.checked = chosen.has(item.id);
            box.onchange = () => { if (box.checked) chosen.add(item.id); else chosen.delete(item.id); save(); };
            const name = el('span', 'flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;', item.label);
            row.append(box, name, el('span', 'color:#6c757d;font-size:12px;', item.type === 'Bus' ? (item.vn_kv ? `${item.vn_kv} kV` : '') : item.type));
            list.appendChild(row);
        });
        holder.appendChild(list);
    }

    // ---------------------------------------------------------------- shell

    _applyScenario(name) {
        const preset = scenarioSettings(name, this._elements, this._chosen);
        if (!preset) return;
        this._setEvents?.(preset.events);
        Object.entries(preset.model).forEach(([key, value]) => {
            const input = this.inputs.get(key);
            if (!input) return;
            if (typeof value === 'boolean') input.checked = value;
            else input.value = value;
        });
    }

    getFormValues() {
        const values = {};
        this.parameters.filter((param) => param.type !== 'section').forEach((param) => {
            const input = this.inputs.get(param.id);
            if (param.type === 'radio') {
                const on = param.options.find((o) => this.inputs.get(`${param.id}_${o.value}`)?.checked);
                values[param.id] = (on || param.options.find((o) => o.default)).value;
            } else if (param.type === 'checkbox') values[param.id] = !!input?.checked;
            else if (param.type === 'custom') values[param.id] = parseList(input?.value);
            else values[param.id] = input?.value ?? param.value ?? '';
        });
        return values;
    }

    show(callback) {
        super.show(async (values) => {
            try {
                if (!(await this.checkSubscriptionStatus())) {
                    if (window.showSubscriptionModal) window.showSubscriptionModal();
                    else alert('A subscription is required for the Transient Analysis.');
                    return;
                }
            } catch (e) {
                alert('Unable to verify subscription status. Please try again.');
                return;
            }
            const missing = whatIsMissing(values.events);
            if (missing) {
                alert(missing);
                return;
            }
            callback?.(values);
        });
        this.inputs.get('scenario')?.addEventListener('change', (e) => this._applyScenario(e.target.value));
    }

    async checkSubscriptionStatus() {
        await ensureSubscriptionFunctions();
        if (window.checkSubscriptionStatus) return window.checkSubscriptionStatus();
        return window.SubscriptionManager?.checkSubscriptionStatus?.() ?? false;
    }
}

globalThis.TransientAnalysisDialog = TransientAnalysisDialog;
