/**
 * Export of a network to DIgSILENT PowerFactory, PSS/E or MATPOWER: asks for a name and the frequency, has the server write the
 * file (powerfactory_export.py, bus_branch_export.py) and shows what it contains, what to complete in the other program, and the
 * load flow to compare with.
 */
import ENV from '../config/environment.js?v=d8318d17a9';
import { el, downloadText, selectField } from '../map/mapDom.js?v=f81fa3089c';
import { CSS as MAP_CSS } from './MapEditorDialog.js?v=ec38ffa4a8';
import { ensureSubscriptionFunctions } from '../ensureSubscriptionFunctions.js?v=99777c1f1a';

const CSS = `
.pf-export{width:min(620px,94vw);height:auto;max-height:92vh}
.pf-export .pf-body{padding:14px 18px;overflow-y:auto}
.pf-export h3{margin:14px 0 6px;font-size:14px}
.pf-export ul,.pf-export ol{margin:4px 0 8px;padding-left:20px}
.pf-export li{margin:3px 0}
.pf-export dl{display:grid;grid-template-columns:1fr auto;gap:4px 16px;margin:4px 0 8px}
.pf-export dd{margin:0;text-align:right;font-variant-numeric:tabular-nums}
.pf-export .pf-foot{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;padding:12px 18px;border-top:1px solid #dde3e8}`;

/** The programs. steps: what to do there; name is the name of the file without its extension. */
export const TARGETS = {
    powerfactory: {
        program: 'PowerFactory', extension: 'dgs', label: 'Name of the grid in PowerFactory', key: 'powerfactory_export_params', params: { typ: 'PowerFactoryExport' },
        text: 'Writes the network as a DGS file, the exchange format of DIgSILENT PowerFactory, with the types, ratings, tap positions and set points of the diagram.',
        steps: () => ['Choose File, Import, DGS Format and select the .dgs file.', 'Import it into a new project and activate the study case.', 'Run a load flow and compare it with the values below.'],
        fixed: 'Calculated with the tap positions in the file, so switch off automatic tap adjustment in PowerFactory for the comparison.'
    },
    psse: {
        program: 'PSS/E', extension: 'raw', label: 'Title of the case', key: 'network_export_params', params: { typ: 'NetworkExport', format: 'psse' },
        text: 'Writes the network as a power flow case of Siemens PSS/E, a RAW file of version 33. Many other programs read this format, too, for example PowerWorld.',
        steps: () => ['Open the file as Power Flow Raw Data.', 'Solve the case with the full Newton-Raphson method and compare it with the values below.', 'Save it as a case (.sav).'],
        fixed: 'PSS/E keeps the reactive power limits of generators. This load flow does not, so generators beyond their limits are named below.'
    },
    matpower: {
        program: 'MATPOWER', extension: 'm', label: 'Name of the case', key: 'network_export_params', params: { typ: 'NetworkExport', format: 'matpower' },
        text: 'Writes the network as a case file of MATPOWER for MATLAB or GNU Octave, with generator costs if the diagram has them.',
        steps: (name) => [`Put ${name}.m into a folder on the MATLAB path. Keep the name: it is the name of the function.`, `Run runpf('${name}') and compare the results with the values below.`],
        fixed: ''
    }
};

function userEmail() {
    try { return JSON.parse(localStorage.getItem('user') || 'null')?.email || 'unknown@user.com'; } catch (e) { return 'unknown@user.com'; }
}

const number = (v, digits) => Number(v).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });

const ONE = { 'lines and cables': 'line or cable', 'capacitors and filters': 'capacitor or filter', 'switches between busbars': 'switch between busbars', batteries: 'battery' };
const amount = (name, n) => `${n} ${n === 1 ? ONE[name] || name.replace(/s$/, '') : name}`;

/** The texts of the finished export; no DOM access. */
export function exportSummary(answer, leftOut = {}) {
    const c = answer.check;
    return {
        contents: Object.entries(answer.counts || {}).map(([name, n]) => amount(name, n)).join(', '),
        check: c ? [['Power delivered by the external grids', `${number(c.grid_p_mw, 2)} MW, ${number(c.grid_q_mvar, 2)} Mvar`],
            ['Losses of lines and transformers', `${number(c.losses_mw, 2)} MW`], ['Lowest and highest voltage', `${number(c.vm_min, 4)} and ${number(c.vm_max, 4)} pu`]] : [],
        notes: [...Object.entries(leftOut).map(([kind, n]) => `NOT in the file: ${n} × ${kind}. The export covers the elements of the pandapower studies.`), ...(answer.notes || [])]
    };
}

export class PowerFactoryExportDialog {
    /**
     * @param {object} source project: proposed name; frequency: fixed frequency or null to ask;
     *        elements(frequency): the network as the studies send it; buses: number of busbars; coordinates: { busbar: [lat, lng] };
     *        leftOut: { kind: number } of the equipment the studies do not have; target: a key of TARGETS, PowerFactory by default
     */
    constructor(source) {
        this.source = source;
        this.target = TARGETS[source.target] || TARGETS.powerfactory;
        this.frequency = String(source.frequency || 50);
    }

    show() {
        if (document.querySelector('.pf-export')) return;
        this.before = document.activeElement;
        this.body = el('div', { class: 'pf-body' });
        this.foot = el('div', { class: 'pf-foot' });
        this.overlay = el('div', { class: 'emap-overlay', style: 'z-index:10010' }, [el('style', { text: MAP_CSS + CSS }),
            el('div', { class: 'emap pf-export', role: 'dialog', 'aria-modal': 'true', 'aria-label': `Export to ${this.target.program}` }, [
                el('div', { class: 'emap-head' }, [el('h2', { text: `Export to ${this.target.program}` }), el('span', { class: 'emap-gap' }), el('button', { type: 'button', text: 'Close', onclick: () => this.close() })]),
                this.body, this.foot])]);
        this._keys = (e) => {
            if (!this.overlay.contains(e.target) && e.target !== document.body) return;
            e.stopPropagation();                                    // the diagram behind has shortcuts for the same keys
            if (e.key === 'Escape') this.close();
        };
        window.addEventListener('keydown', this._keys, true);
        document.body.append(this.overlay);
        this._form();
    }

    close() {
        this.controller?.abort();
        window.removeEventListener('keydown', this._keys, true);
        this.overlay.remove();
        this.before?.focus?.();
    }

    _form() {
        const name = el('input', { type: 'text', value: this.source.project || 'Electrisim', maxlength: 40 });
        const go = el('button', { type: 'button', class: 'emap-primary', text: 'Create the file', onclick: () => this._run(name.value.trim() || 'Electrisim') });
        this.message = el('p', { role: 'status' });
        this.body.replaceChildren(
            el('p', { text: this.target.text }),
            el('label', { class: 'emap-field' }, [el('span', { text: this.target.label }), name]),
            this.source.frequency ? el('p', { text: `Frequency: ${this.source.frequency} Hz` })
                : selectField('Frequency', [['50', '50 Hz'], ['60', '60 Hz']], this.frequency, (v) => { this.frequency = v; }),
            this.message);
        this.foot.replaceChildren(el('button', { type: 'button', text: 'Cancel', onclick: () => this.close() }), go);
        this.go = go;
        name.addEventListener('keydown', (e) => { if (e.key === 'Enter') go.click(); });
        name.focus();
        name.select();
    }

    _say(text, error = false) {
        this.message.textContent = text;
        this.message.className = error ? 'emap-message emap-error' : 'emap-message';
    }

    async _run(project) {
        this.go.disabled = true;
        this._say('Writing the file and running a load flow to compare with…');
        this.controller = new AbortController();
        try {
            await ensureSubscriptionFunctions();
            const allowed = window.checkSubscriptionStatus ? await window.checkSubscriptionStatus({ busCount: this.source.buses }) : false;
            if (!allowed) {
                this._say('A subscription is needed for a network of this size.', true);
                this.go.disabled = false;
                if (window.showSubscriptionModal) { this.close(); window.showSubscriptionModal(); }
                return;
            }
            const params = { ...this.target.params, frequency: this.frequency, project, coordinates: this.source.coordinates || {}, user_email: userEmail() };
            const response = await fetch((window.ENV?.backendUrl || ENV.backendUrl) + '/', {
                mode: 'cors', method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ...this.source.elements(this.frequency), [this.target.key]: params }), signal: this.controller.signal
            });
            let answer = null;
            try { answer = await response.json(); } catch (e) { /* not JSON: an older server */ }
            if (answer?.error) throw new Error(answer.error);
            if (!answer?.dgs && !answer?.text) throw new Error('The calculation server does not offer this export yet.');
            this._done(answer);
        } catch (err) {
            if (err.name === 'AbortError') return;
            console.error(`Export to ${this.target.program}:`, err);
            this._say(err instanceof TypeError ? 'The calculation server could not be reached. Check the connection and try again.' : err.message, true);
            this.go.disabled = false;
        }
    }

    _done(answer) {
        const s = exportSummary(answer, this.source.leftOut);
        const model = () => downloadText(`${answer.file_name}.${this.target.extension}`, answer.dgs || answer.text, 'text/plain');
        this.body.replaceChildren(...[
            el('p', {}, [el('b', { text: 'The file is ready. ' }), `It contains ${s.contents}.`]),
            el('h3', { text: `In ${this.target.program}` }),
            el('ol', {}, this.target.steps(answer.file_name).map((text) => el('li', { text }))),
            s.check.length ? el('h3', { text: 'Load flow in Electrisim' }) : null,
            s.check.length ? el('dl', {}, s.check.flatMap(([a, b]) => [el('dt', { text: a }), el('dd', { text: b })])) : null,
            s.check.length && this.target.fixed ? el('p', { class: 'emap-note', text: this.target.fixed }) : null,
            el('h3', { text: 'To know and to complete' }), el('ul', {}, s.notes.map((text) => el('li', { text })))
        ].filter(Boolean));
        this.foot.replaceChildren(...[
            answer.check_csv ? el('button', { type: 'button', text: 'Load flow values (.csv)', onclick: () => downloadText(`${answer.file_name}-load-flow.csv`, '\ufeff' + answer.check_csv, 'text/csv') }) : null,
            el('button', { type: 'button', class: 'emap-primary', text: `Download the model (.${this.target.extension})`, onclick: model })].filter(Boolean));
        this.foot.lastChild.focus();
    }
}
