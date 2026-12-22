/**
 * Side panel of the Map Editor: array cable layout with OptiWindNet (DTU Wind).
 * Settings, run with the best layout so far shown on the map, and results.
 */
import ENV from '../config/environment.js?v=99cfb3065e';
import { ensureSubscriptionFunctions } from '../ensureSubscriptionFunctions.js?v=7aba60afee';
import { readNdjsonStream, isAbortError, describeRequestError } from '../utils/simulationProgressOverlay.js?v=520bed893f';
import {
    TURBINE, SUBSTATION, DEFAULT_SETTINGS, TIME_LIMITS, buildArrayCableRequest, cableCapacityMw, cableRow, cablesFromResult,
    cableScheduleCsv, cableStyle, defaultCables, hasDefaultCables, isDefaultSet, layoutSignature, libraryCableNames,
    usedCables, voltageMismatch
} from './arrayCables.js?v=f816c635ca';
import { el, downloadText, numberField, selectField, checkField } from './mapDom.js?v=7fcf2447d5';

const SETTINGS_KEY = 'electrisim-map-array-settings';

const TOPOLOGIES = [
    ['radial', 'Radial strings'],
    ['branched', 'Branched strings'],
    ['ringed', 'Rings (open at one link)']
];
const METHODS = [
    ['fast', 'Fast – heuristic, about a second'],
    ['standard', 'Standard – genetic search'],
    ['optimal', 'Optimal – with proven gap']
];
const fmt = (v, digits = 2) => Number(v).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const count = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;

function userEmail() {
    try {
        return JSON.parse(localStorage.getItem('user') || '{}').email || 'unknown@user.com';
    } catch (e) {
        return 'unknown@user.com';
    }
}

export class ArrayCablePanel {
    /** @param {MapEditor} editor @param {HTMLElement} root @param {{ onStatus: function }} options */
    constructor(editor, root, options = {}) {
        this.editor = editor;
        this.root = root;
        this.onStatus = options.onStatus || (() => {});
        this.settings = { ...DEFAULT_SETTINGS };
        this.rows = defaultCables(this.settings.voltage_kv);
        this.study = null; // { result, rows, signature, previousKm }
        this.controller = null;
        this._restore();
        this.render();
    }

    // ---- settings kept between sessions and with the map ----------------------------------------------

    _restore() {
        try {
            const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null');
            if (saved) this.setState(saved, false);
        } catch (e) { /* damaged or blocked storage: defaults */ }
    }

    getState() {
        return { settings: this.settings, cables: this.rows };
    }

    setState(state, render = true) {
        if (state && state.settings) this.settings = { ...DEFAULT_SETTINGS, ...state.settings };
        if (state && Array.isArray(state.cables) && state.cables.length) {
            this.rows = state.cables.filter((r) => r && r.name && Number(r.max_i_ka) > 0);
        }
        this.study = null;
        if (render) this.render();
    }

    _keep() {
        try {
            localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.getState()));
        } catch (e) { /* storage blocked: settings last until the window closes */ }
    }

    _set(key, value, render = false) {
        this.settings[key] = value;
        this._keep();
        if (render) this.render();
    }

    // ---- the form -----------------------------------------------------------------------------------------

    render() {
        const scroll = this.root.scrollTop;
        this.root.textContent = '';
        this.summary = el('div', { class: 'emap-summary' });
        this.root.append(this.summary, this._layoutGroup(), this._cableGroup(), this._limitGroup());
        this.runButton = el('button', { type: 'button', class: 'emap-primary emap-wide', text: 'Optimise array cables', onclick: () => this.run() });
        this.stopButton = el('button', { type: 'button', class: 'emap-wide', text: 'Stop', onclick: () => this.controller?.abort() });
        this.message = el('div', { class: 'emap-message', role: 'status' });
        this.resultBox = el('div', { class: 'emap-results' });
        this.root.append(this.runButton, this.stopButton, this.message, this.resultBox,
            el('p', { class: 'emap-note' }, [
                'Calculated with ', el('a', { href: 'https://optiwindnet.readthedocs.io', target: '_blank', rel: 'noopener noreferrer', text: 'OptiWindNet' }),
                ' by DTU Wind (', el('a', { href: 'https://doi.org/10.1016/j.ejor.2025.07.069', target: '_blank', rel: 'noopener noreferrer', text: 'Souza de Alencar et al., 2026' }),
                '). It minimises cable length. With prices, every selected cable is also tried as the largest one and the cheapest farm is kept. ' +
                'Cables are sized for full turbine output, without charging current.'
            ]));
        this.refresh();
        this._renderResult();
        this.root.scrollTop = scroll;
    }

    _group(title, children, open = true) {
        const box = el('details', { class: 'emap-group' }, [el('summary', { text: title }), ...children]);
        box.open = this._open?.[title] ?? open;
        box.addEventListener('toggle', () => { this._open = { ...this._open, [title]: box.open }; });
        return box;
    }

    _layoutGroup() {
        const s = this.settings;
        const limits = TIME_LIMITS[s.method];
        const children = [
            selectField('Layout', TOPOLOGIES, s.topology, (v) => this._set('topology', v, true)),
            selectField('Method', METHODS, s.method, (v) => { this.settings.time_limit_s = ''; this._set('method', v, true); })
        ];
        if (s.topology === 'ringed') {
            children.splice(1, 0, checkField('One feeder can carry the whole ring', s.ring_backup, (v) => this._set('ring_backup', v),
                'Sizes every cable of a ring so that all its turbines keep exporting after a fault on any one section. ' +
                'Without it, each half of the ring is sized for its own turbines only.'));
        }
        if (s.method !== 'fast') {
            children.push(numberField('Time limit', s.time_limit_s === '' ? limits.value : s.time_limit_s, 's', { min: limits.min, max: limits.max, step: 1 },
                (v) => this._set('time_limit_s', v)));
        }
        return this._group('Layout', children);
    }

    _cableGroup() {
        const s = this.settings;
        const redo = () => this._updateCapacities();
        const table = el('table', { class: 'emap-table' }, [
            el('thead', {}, [el('tr', {}, ['', 'Cable type', 'A', 'MW', 'Cost / km', ''].map((t) => el('th', { text: t, class: t === 'MW' ? 'emap-num' : null })))]),
            el('tbody', {}, this.rows.map((row, i) => this._cableRow(row, i)))
        ]);
        const add = el('select', { 'aria-label': 'Add a cable type', onchange: (e) => {
            const value = e.target.value;
            if (value === '__own') this._addOwnCable();
            else if (value) this.rows.push(cableRow(value));
            this._keep();
            this.render();
        } }, [
            el('option', { value: '', text: 'Add a cable type…' }), el('option', { value: '__own', text: 'My own cable (enter the data)' }),
            ...libraryCableNames().filter((n) => !this.rows.some((r) => r.name === n)).map((n) => el('option', { value: n, text: n }))
        ]);
        this.cableHint = el('div', { class: 'emap-hint' });
        const group = this._group('Cables', [
            el('div', { class: 'emap-row' }, [
                numberField('Voltage', s.voltage_kv, 'kV', { min: 1, step: 1 }, (v) => {
                    const swap = isDefaultSet(this.rows) && hasDefaultCables(v);
                    if (swap) this.rows = defaultCables(v);
                    this._set('voltage_kv', v, swap);
                    redo();
                }),
                numberField('Power factor', s.power_factor, '', { min: 0.5, max: 1, step: 0.01 }, (v) => { this._set('power_factor', v); redo(); }),
                numberField('Rating factor', s.rating_factor, '', { min: 0.1, max: 2, step: 0.05, title: 'Multiplies the current rating of every cable, for burial depth, soil and sea temperature' },
                    (v) => { this._set('rating_factor', v); redo(); })
            ]),
            table, add, this.cableHint
        ]);
        this._updateCapacities();
        return group;
    }

    _cableRow(row, i) {
        const change = (key, value) => {
            row[key] = value;
            this._keep();
            this._updateCapacities();
        };
        const input = (key, attrs, scale = 1) => el('input', {
            type: 'number', min: 0, value: row[key] === '' || row[key] == null ? '' : Number((row[key] * scale).toFixed(4)), ...attrs,
            onchange: (e) => change(key, e.target.value === '' ? '' : Number(e.target.value) / scale)
        });
        const own = !!row.own;
        const cells = [
            el('td', {}, [el('input', { type: 'checkbox', checked: row.use !== false, 'aria-label': `Use ${row.name}`, onchange: (e) => change('use', e.target.checked) })]),
            el('td', {}, own ? [
                el('input', { type: 'text', value: row.name, 'aria-label': 'Cable name', onchange: (e) => change('name', e.target.value || 'Own cable') }),
                el('div', { class: 'emap-own' }, [['r_ohm_per_km', 'R Ω/km'], ['x_ohm_per_km', 'X Ω/km'], ['c_nf_per_km', 'C nF/km']].map(([key, label]) =>
                    el('label', {}, [label, input(key, { step: 'any', 'aria-label': label })])))
            ] : [el('span', { text: row.name.replace(/^Offshore /, ''), title: `${row.name}: R ${row.r_ohm_per_km} Ω/km, X ${row.x_ohm_per_km} Ω/km, C ${row.c_nf_per_km} nF/km` })]),
            el('td', {}, [input('max_i_ka', { class: 'emap-small', step: 1, 'aria-label': `Current rating of ${row.name} in A` }, 1000)]),
            el('td', { class: 'emap-num', 'data-capacity': i }),
            el('td', {}, [input('cost_per_km', { class: 'emap-small', step: 'any', placeholder: '–', 'aria-label': `Cost of ${row.name} per km` })]),
            el('td', {}, [el('button', { type: 'button', class: 'emap-x', text: '×', title: `Remove ${row.name}`, 'aria-label': `Remove ${row.name}`, onclick: () => {
                this.rows.splice(i, 1);
                this._keep();
                this.render();
            } })])
        ];
        return el('tr', {}, cells);
    }

    _addOwnCable() {
        let n = 1;
        while (this.rows.some((r) => r.name === `Own cable ${n}`)) n++;
        this.rows.push({
            name: `Own cable ${n}`, own: true, use: true, max_i_ka: 0.6, r_ohm_per_km: 0.08, x_ohm_per_km: 0.11, c_nf_per_km: 280,
            g_us_per_km: 0, type: 'cs', cost_per_km: ''
        });
    }

    _updateCapacities() {
        if (!this.cableHint) return;
        const p = Math.max(0, ...this._turbines().map((t) => Number(t.p_mw) || 0));
        queueMicrotask(() => this.root.querySelectorAll('[data-capacity]').forEach((cell) => {
            const row = this.rows[Number(cell.dataset.capacity)];
            const mw = row ? cableCapacityMw(row, this.settings) : 0;
            cell.textContent = Number.isFinite(mw) ? fmt(mw, 1) : '–';
            cell.title = p > 0 ? `Feeds up to ${count(Math.floor(mw / p + 1e-6), 'turbine')} of ${p} MW` : '';
        }));
        const wrong = voltageMismatch(usedCables(this.rows), this.settings.voltage_kv);
        this.cableHint.textContent = wrong.length ? `Not a ${this.settings.voltage_kv} kV cable: ${wrong.join(', ')}.` : '';
    }

    _limitGroup() {
        const s = this.settings;
        const optional = (v) => (v === '' ? '' : Number(v));
        return this._group('Limits and lengths', [
            numberField('Turbines per string, at most', s.max_turbines_per_string, '', { min: 1, step: 1, placeholder: 'cable limit' }, (v) => this._set('max_turbines_per_string', optional(v))),
            checkField('Keep cables inside the wind farm area', s.keep_in_area, (v) => this._set('keep_in_area', v)),
            checkField('Same number of turbines on every string', s.balanced, (v) => this._set('balanced', v), 'String sizes differ by one turbine at most, with the smallest possible number of strings'),
            el('div', { class: 'emap-row' }, [
                numberField('Length allowance', s.length_allowance_pct, '%', { min: 0, max: 100, step: 0.5, title: 'Added to the route length, for slack and route changes' }, (v) => this._set('length_allowance_pct', v)),
                numberField('Extra per end', s.extra_per_end_m, 'm', { min: 0, step: 10, title: 'Water depth, J-tube and hang-off, for each end of each cable' }, (v) => this._set('extra_per_end_m', v)),
                numberField('Clearance', s.detour_clearance_m, 'm', { min: 0, max: 1000, step: 10, title: 'Distance a cable keeps from a turbine it passes without a connection' }, (v) => this._set('detour_clearance_m', v))
            ]),
            el('p', { class: 'emap-note', text: 'Feeder and power limits are set on each offshore substation: select it on the map. Draw an exclusion zone to keep cables out of an area.' })
        ], false);
    }

    _turbines() {
        return [...this.editor.nodes.values()].filter((n) => n.type === TURBINE);
    }

    /** Called when the map changes. */
    refresh() {
        const turbines = this._turbines();
        const stations = [...this.editor.nodes.values()].filter((n) => n.type === SUBSTATION);
        const mw = turbines.reduce((s, t) => s + (Number(t.p_mw) || 0), 0);
        const ready = turbines.length > 1 && stations.length > 0;
        this.summary.textContent = `${count(turbines.length, 'turbine')} (${fmt(mw, mw % 1 ? 1 : 0)} MW), ${count(stations.length, 'offshore substation')}. ` +
            (turbines.length < 2 ? 'Draw a wind farm area or place turbines to start.' : !stations.length ? 'Place an offshore substation to connect them.' : '');
        const running = !!this.controller;
        this.runButton.disabled = running || !ready;
        this.runButton.textContent = running ? 'Optimising…' : 'Optimise array cables';
        this.stopButton.style.display = running ? '' : 'none';
        this._updateCapacities();
        if (this.study) {
            const stale = layoutSignature(this.editor.getData()) !== this.study.signature
                ? 'The map has changed since this layout was calculated. Optimise again.'
                : this._drawnLayout() !== this.study.drawn ? 'The array cables on the map are no longer the ones of this result.' : '';
            if (stale !== this.study.stale) {
                this.study.stale = stale;
                this._renderResult();
            }
        }
    }

    _drawnLayout() {
        return this.editor.arrayCables().map((c) => [c.from, c.to, c.cable_type].join()).join(';');
    }

    _say(text, kind = '') {
        this.message.textContent = text;
        this.message.className = 'emap-message' + (kind ? ` emap-${kind}` : '');
    }

    // ---- the run -------------------------------------------------------------------------------------------

    async _allowed(buses) {
        await ensureSubscriptionFunctions();
        // the free plan covers networks of up to 10 buses: here one per turbine and substation
        const ok = window.checkSubscriptionStatus ? await window.checkSubscriptionStatus({ busCount: buses }) : false;
        if (!ok) {
            if (window.showSubscriptionModal) window.showSubscriptionModal();
            else this._say('A subscription is needed for more than 10 turbines and substations.', 'error');
        }
        return ok;
    }

    async run() {
        if (this.controller) return;
        const { editor } = this;
        const data = editor.getData();
        const settings = { ...this.settings };
        const rows = usedCables(this.rows).map((r) => ({ ...r }));
        let request;
        try {
            request = buildArrayCableRequest(data, settings, rows);
        } catch (e) {
            this._say(e.message, 'error');
            return;
        }
        const signature = layoutSignature(data);
        const before = editor.arrayCables().map((c) => JSON.parse(JSON.stringify(c)));
        const controller = new AbortController();
        this.controller = controller;
        this.study = null;
        this._renderResult();
        this.refresh();
        this._say('Sending the layout…');
        let best = null;
        const closed = () => !editor.map;
        const show = (result) => {
            best = result;
            // turbines may have been moved during the run; the layout is then finished but not drawn
            if (!closed() && layoutSignature(editor.getData()) === signature) {
                editor.setArrayCables(cablesFromResult(result, rows, settings), true);
            }
        };
        try {
            if (!await this._allowed(request.turbines.length + request.substations.length)) {
                this._say('');
                return;
            }
            const response = await fetch((window.ENV?.backendUrl || ENV.backendUrl) + '/', {
                mode: 'cors', method: 'POST',
                headers: { 'Content-Type': 'application/json', Accept: 'application/x-ndjson, application/json' },
                body: JSON.stringify({ array_cables_params: { ...request, user_email: userEmail() } }),
                signal: controller.signal
            });
            const kind = (response.headers.get('Content-Type') || '').toLowerCase();
            if (!response.ok || !kind.includes('ndjson')) {
                const text = await response.text();
                let own = '';
                try { own = JSON.parse(text).error; } catch (e) { /* not JSON */ }
                throw new Error(own || 'The calculation server does not offer this study yet.');
            }
            const result = await readNdjsonStream(response, {
                onProgress: (m) => this._say(m),
                onIncumbent: show
            });
            if (!result) throw new Error('The study returned no result.');
            best = result;
            this._finish(before, best, rows, settings, signature);
            this._say('');
        } catch (error) {
            const stopped = isAbortError(error) || controller.signal.aborted;
            if (closed()) return;
            if (best && stopped) {
                best.warnings = [...(best.warnings || []), 'Stopped before the end: this is the best layout found until then.'];
                this._finish(before, best, rows, settings, signature);
                this._say('');
            } else {
                editor.setArrayCables(before, true);
                this._say(stopped ? 'Stopped.' : describeRequestError(error), stopped ? '' : 'error');
            }
        } finally {
            this.controller = null;
            if (!closed()) this.refresh();
        }
    }

    _finish(before, result, rows, settings, signature) {
        const { editor } = this;
        if (!editor.map) return;
        editor.setArrayCables(before, true); // so that one Undo brings the earlier cables back
        const unchanged = layoutSignature(editor.getData()) === signature;
        const previousKm = before.reduce((s, c) => s + c.length_km, 0);
        if (unchanged) editor.setArrayCables(cablesFromResult(result, rows, settings));
        this.study = { result, rows, signature, previousKm, drawn: unchanged ? this._drawnLayout() : null, stale: '' };
        this.refresh();
        const t = result.totals;
        this.onStatus(`Array cables: ${fmt(t.length_km)} km in ${count(t.strings, 'string')}.`);
        this._renderResult();
        this.resultBox.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }

    // ---- results ---------------------------------------------------------------------------------------------

    _renderResult() {
        const box = this.resultBox;
        if (!box) return;
        box.textContent = '';
        if (!this.study) return;
        const { result, previousKm, stale } = this.study;
        const t = result.totals;
        const e = result.engine;
        const ring = result.topology === 'ringed';
        if (stale) box.append(el('div', { class: 'emap-warning', text: stale }));
        (result.warnings || []).forEach((w) => box.append(el('div', { class: 'emap-warning', text: w })));
        const tile = (label, value, sub) => el('div', { class: 'emap-tile' }, [el('span', { text: label }), el('b', { text: value }), sub ? el('small', { text: sub }) : null]);
        const change = previousKm > 0 ? t.length_km - previousKm : null;
        box.append(el('div', { class: 'emap-tiles' }, [
            tile('Cable length', `${fmt(t.length_km)} km`, change === null ? null : `${change > 0 ? '+' : change < 0 ? '−' : '±'}${fmt(Math.abs(change))} km against the cables before`),
            tile(ring ? 'Rings' : 'Strings', String(t.strings), `up to ${count(t.max_string_turbines, 'turbine')}`),
            tile('Losses at full output', `${fmt(t.losses_mw)} MW`, `${fmt(t.losses_pct)} % of ${fmt(t.farm_mw, 0)} MW`),
            t.cost !== null ? tile('Cable cost', fmt(t.cost, 0), 'in your unit') : null,
            tile('Distance from optimum', e.gap_pct === null ? 'not proven' : `≤ ${fmt(e.gap_pct)} %`,
                e.gap_pct === null ? 'the Optimal method proves it' : `of the length, for up to ${count(Math.max(...result.strings.map((s) => s.n)), 'turbine')}`)
        ]));

        const legend = result.cable_totals.map((c) => {
            const style = cableStyle({ cable_type: c.name, type_rank: this._rank(c.name) });
            return el('tr', {}, [
                el('td', {}, [el('i', { class: 'emap-swatch', style: `background:${style.color};height:${style.weight}px` })]),
                el('td', { text: c.name.replace(/^Offshore /, '') }), el('td', { class: 'emap-num', text: `${fmt(c.length_km)} km` }),
                el('td', { class: 'emap-num', text: c.cost === null ? count(c.sections, 'section') : fmt(c.cost, 0) })
            ]);
        });
        box.append(el('table', { class: 'emap-table' }, [el('tbody', {}, legend)]));

        if (result.alternatives.length > 1) {
            box.append(el('h4', { text: 'Largest cable tried' }), el('table', { class: 'emap-table' }, [
                el('thead', {}, [el('tr', {}, ['Cable', 'Strings', 'km', 'Losses MW', 'Cost'].map((h, i) => el('th', { text: h, class: i ? 'emap-num' : null })))]),
                el('tbody', {}, result.alternatives.map((a) => el('tr', { class: a.chosen ? 'emap-chosen' : '' }, [
                    el('td', { text: a.largest_cable.replace(/^Offshore /, '') + (a.chosen ? ' (chosen)' : '') }), el('td', { class: 'emap-num', text: a.strings }),
                    el('td', { class: 'emap-num', text: fmt(a.length_km, 1) }), el('td', { class: 'emap-num', text: fmt(a.losses_mw) }),
                    el('td', { class: 'emap-num', text: a.cost === null ? '–' : fmt(a.cost, 0) })
                ])))
            ]));
        }

        const names = new Map([...this.editor.nodes.values()].map((n) => [n.id, n.name]));
        const several = result.substations.length > 1;
        const body = el('tbody', {}, result.strings.map((s) => {
            const row = el('tr', { class: 'emap-pick', tabindex: 0, title: s.turbines.map((id) => names.get(id) || id).join(', ') }, [
                el('td', { text: s.string }), several ? el('td', { text: names.get(s.substation) || s.substation }) : null,
                el('td', { class: 'emap-num', text: s.n }), el('td', { class: 'emap-num', text: fmt(s.mw, 0) }),
                el('td', { class: 'emap-num', text: fmt(s.length_km, 1) }), el('td', { class: 'emap-num', text: `${fmt(s.max_loading_pct, 0)} %` })
            ]);
            const pick = () => {
                const on = !row.classList.contains('emap-chosen');
                body.querySelectorAll('tr').forEach((r) => r.classList.remove('emap-chosen'));
                row.classList.toggle('emap-chosen', on);
                this.editor.highlightString(on ? s.string : null);
            };
            row.addEventListener('click', pick);
            row.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') pick(); });
            return row;
        }));
        box.append(el('h4', { text: ring ? 'Rings (click to highlight)' : 'Strings (click to highlight)' }), el('table', { class: 'emap-table' }, [
            el('thead', {}, [el('tr', {}, ['No.', several ? 'Substation' : null, 'Turbines', 'MW', 'km', 'Max. load'].filter(Boolean).map((h) => el('th', { text: h, class: h === 'No.' || h === 'Substation' ? null : 'emap-num' })))]), body
        ]));
        box.append(el('div', { class: 'emap-row' }, [
            el('button', { type: 'button', text: 'Cable schedule (CSV)', onclick: () => downloadText('array-cable-schedule.csv', cableScheduleCsv(this.editor.getData()), 'text/csv') }),
            el('button', { type: 'button', text: 'Remove array cables', onclick: () => {
                this.editor.setArrayCables([]);
                this.study = null;
                this._renderResult();
            } })
        ]), el('p', { class: 'emap-note', text: `Found by: ${e.found_by}, ${fmt(e.runtime_s, 1)} s, OptiWindNet ${e.version}.` }));
    }

    _rank(name) {
        return [...this.study.rows].sort((a, b) => a.max_i_ka - b.max_i_ka).findIndex((r) => r.name === name);
    }

    destroy() {
        this.controller?.abort();
    }
}
