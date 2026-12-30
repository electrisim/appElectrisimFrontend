// networkVariants.js - network variants and expansion stages: record, switch on and off, by date, compare
import ENV from './config/environment.js?v=d8318d17a9';
import { ensureSubscriptionFunctions } from './ensureSubscriptionFunctions.js?v=99777c1f1a';
import { attachBackdropCloseHandler } from './utils/dialogStyles.js?v=c6070de861';
import { prepareNetworkData } from './utils/networkDataPreparation.js?v=c32b94dc55';
import { startSimulationProgress, settleSimulationProgress, isAbortError } from './utils/simulationProgressOverlay.js?v=da74fa9ffa';
import { NetworkStudyResultsDialog } from './dialogs/NetworkStudyResultsDialog.js?v=212c8cace8';
import { compareSnapshots, describeChanges, isEmpty, readVariants, showVariants, takeSnapshot, withEachState, writeVariants } from './variantModel.js?v=d684491bde';

let recording = null;

function el(tag, style, text) {
    const node = document.createElement(tag);
    if (style) node.style.cssText = style;
    if (text != null) node.textContent = text;
    return node;
}

function button(text, onclick, primary) {
    const b = el('button', `padding:7px 14px;border-radius:6px;font-size:13px;font-weight:600;cursor:pointer;border:1px solid ${primary ? '#0b5ed7' : '#ced4da'};background:${primary ? '#0b5ed7' : '#fff'};color:${primary ? '#fff' : '#191919'};`, text);
    b.type = 'button';
    b.onclick = onclick;
    return b;
}

const INPUT = 'box-sizing:border-box;border:1px solid #ced4da;border-radius:4px;padding:6px 8px;font-size:13px;background:#fff;color:#191919;';

function stopRecording() {
    recording?.bar.remove();
    recording = null;
}

function startRecording(graph, name) {
    const root = graph.getModel().getRoot();
    const bar = el('div', 'position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:9000;display:flex;gap:10px;align-items:center;padding:10px 16px;border-radius:8px;background:#fff;border:2px solid #dc3c3d;box-shadow:0 4px 18px rgba(0,0,0,0.2);font:13px -apple-system,Segoe UI,sans-serif;');
    bar.setAttribute('role', 'status');
    bar.append(el('span', 'color:#dc3c3d;font-size:16px;line-height:1;', '●'), el('span', 'font-weight:600;', `Recording: ${name}`), el('span', 'color:#666;', 'Change the diagram, then save.'));
    bar.append(button('Save variant', () => {
        const { before } = recording;
        if (graph.getModel().getRoot() !== root) {
            alert('Another diagram was opened in the meantime. The recording cannot be saved.');
            stopRecording();
            return;
        }
        const changes = compareSnapshots(before, takeSnapshot(graph));
        if (isEmpty(changes)) {
            alert('Nothing has changed yet.');
            return;
        }
        const state = readVariants(graph);
        const id = `v${Date.now().toString(36)}`;
        state.variants.push({ id, name, date: '', changes });
        state.active.push(id);
        writeVariants(graph, state);
        stopRecording();
        new VariantsWindow(graph).show();
    }, true), button('Stop', () => {
        if (confirm('Stop without saving a variant? Your changes stay in the diagram.')) stopRecording();
    }));
    document.body.appendChild(bar);
    recording = { name, before: takeSnapshot(graph), bar };
}

async function compareVariants(graph, mode, limits) {
    const state = readVariants(graph);
    const states = [{ name: 'Base network', ids: [] }];
    if (mode === 'stages') {
        const dated = state.variants.filter((v) => v.date).sort((a, b) => a.date.localeCompare(b.date));
        dated.forEach((v, i) => states.push({ name: `${v.date}: ${v.name}`, ids: dated.slice(0, i + 1).map((d) => d.id) }));
    } else state.variants.forEach((v) => states.push({ name: v.name, ids: [v.id] }));
    if (states.length < 2) {
        alert('Give at least one variant a date first.');
        return;
    }
    // Calculations need a subscription like every other study; recording and showing variants does not.
    await ensureSubscriptionFunctions();
    if (!await window.checkSubscriptionStatus?.()) {
        if (window.showSubscriptionModal) window.showSubscriptionModal(); else alert('A subscription is required to compare variants.');
        return;
    }
    const progress = startSimulationProgress({ title: 'Comparison of variants progress', statusText: 'Calculating every variant…', filePrefix: 'variants' });
    try {
        const parameters = { typ: 'NetworkStudyPandaPower Parameters', study: 'key_figures', ...limits, user_email: JSON.parse(localStorage.getItem('user') || 'null')?.email || 'unknown@user.com' };
        const payloads = withEachState(graph, states.map((s) => s.ids), () => JSON.stringify(prepareNetworkData(graph, parameters, { removeResultCells: false })));
        const rows = [];
        for (let i = 0; i < states.length; i++) {
            progress.overlay.append(states[i].name, { time: true });
            const response = await fetch(`${ENV.backendUrl}/`, { mode: 'cors', method: 'post', headers: { 'Content-Type': 'application/json' }, body: payloads[i], signal: progress.signal });
            const data = await response.json();
            if (data.error || !data.figures) throw new Error(`${states[i].name}: ${data.error || 'no answer'}`);
            rows.push({ name: states[i].name, ...data.figures });
        }
        new NetworkStudyResultsDialog(comparisonResult(rows, limits), graph).show();
        await settleSimulationProgress(progress.overlay, null, progress.abortController);
    } catch (err) {
        const aborted = isAbortError(err) || progress.abortController?.signal?.aborted;
        await settleSimulationProgress(progress.overlay, err, progress.abortController);
        if (!aborted) alert(`The comparison failed: ${err.message || err}`);
    }
}

/** The figures of all variants as one result for the results window. */
export function comparisonResult(rows, limits) {
    const solved = rows.filter((r) => r.solved);
    const best = solved.filter((r) => !r.violations && !r.unsupplied).sort((a, b) => a.losses - b.losses)[0];
    const worse = solved.length < rows.length ? ` No load flow solution: ${rows.filter((r) => !r.solved).map((r) => r.name).join(', ')}.` : '';
    const x = solved.map((r) => r.name);
    return {
        study: 'variant_comparison', title: 'Comparison of Variants',
        verdict: best ? { tone: 'good', text: `${best.name} keeps all limits with the lowest losses (${best.losses.toPrecision(4)} MW).`, detail: worse.trim() } : { tone: 'bad', text: 'No variant keeps all limits.', detail: worse.trim() },
        tiles: [], charts: solved.length > 1 ? [
            { title: 'Losses', type: 'bar', x_label: '', y_label: 'MW', series: [{ name: 'Losses', x, y: solved.map((r) => r.losses) }], limits: [] },
            { title: 'Highest loading', type: 'bar', x_label: '', y_label: '%', series: [{ name: 'Highest loading', x, y: solved.map((r) => r.loading) }], limits: [] }] : [],
        tables: [{
            title: 'Key figures', note: '', rows: rows.map((r) => ({ ...r, _tone: r.solved && !r.violations && !r.unsupplied ? '' : 'bad' })),
            columns: [['name', 'Network'], ['vmin', 'Lowest voltage (p.u.)', 4], ['vmin_at', 'at'], ['vmax', 'Highest voltage (p.u.)', 4], ['vmax_at', 'at'], ['loading', 'Highest loading (%)', 1], ['loading_at', 'at'], ['losses', 'Losses (MW)', 4],
                ['violations', 'Violations', 0], ['unsupplied', 'Buses without supply', 0], ['ik_max', 'Highest Ik" (kA)', 2], ['ik_max_at', 'at'], ['ik_min', 'Lowest Ik" (kA)', 2], ['lines', 'Lines', 0], ['transformers', 'Transformers', 0]].map(([key, label, digits]) => ({ key, label, digits: digits ?? null }))
        }],
        notes: [`Limits: ${limits.min_vm_pu} to ${limits.max_vm_pu} p.u., ${limits.max_loading_percent} % loading.`, 'Load flow of the drawn operating point; three-phase short-circuit currents after IEC 60909, maximum case.', rows.some((r) => r.ik_max == null) ? 'Networks without short-circuit currents: the External Grid or a generator has no short-circuit data.' : '', 'For costs over the lifetime use Investment Comparison with these losses.'].filter(Boolean), files: [], overlay: []
    };
}

export class VariantsWindow {
    constructor(graph) {
        this.graph = graph;
        this.stash = new Map();
    }

    show() {
        const overlay = el('div', 'position:fixed;inset:0;background:rgba(0,0,0,0.55);z-index:10000;display:flex;align-items:center;justify-content:center;padding:16px;');
        const box = el('div', 'background:#fff;border-radius:10px;box-shadow:0 8px 32px rgba(0,0,0,0.28);max-width:960px;width:100%;max-height:92vh;display:flex;flex-direction:column;overflow:hidden;font-family:-apple-system,Segoe UI,Roboto,sans-serif;color:#191919;');
        box.setAttribute('role', 'dialog');
        box.setAttribute('aria-label', 'Network Variants');
        this.close = () => { document.removeEventListener('keydown', onKey); overlay.remove(); };
        const onKey = (e) => { if (e.key === 'Escape') this.close(); };
        document.addEventListener('keydown', onKey);
        const header = el('div', 'padding:16px 24px;border-bottom:1px solid #e9ecef;');
        header.append(el('h2', 'margin:0 0 4px;font-size:18px;', 'Network Variants and Expansion Stages'),
            el('div', 'font-size:13px;color:#666;line-height:1.5;', 'A variant is a set of changes to the diagram: new, removed and changed elements. Switch variants on and off, give them a date to get expansion stages, and compare their key figures. They are saved in the diagram file.'));
        this.body = el('div', 'flex:1;overflow-y:auto;padding:16px 24px;');
        const footer = el('div', 'padding:12px 24px;border-top:1px solid #e9ecef;display:flex;justify-content:flex-end;background:#fafbfc;');
        footer.appendChild(button('Close', this.close, true));
        box.append(header, this.body, footer);
        overlay.appendChild(box);
        attachBackdropCloseHandler(overlay, box, this.close);
        document.body.appendChild(overlay);
        this.draw();
        return overlay;
    }

    _change(edit) {
        const state = readVariants(this.graph);
        edit(state);
        writeVariants(this.graph, state);
        this.draw();
    }

    _show(ids) {
        const skipped = showVariants(this.graph, ids, this.stash);
        if (skipped) alert(`${skipped} change${skipped === 1 ? '' : 's'} no longer fit the diagram and ${skipped === 1 ? 'was' : 'were'} left out. The elements were deleted or changed in the meantime.`);
        this.draw();
    }

    draw() {
        const state = readVariants(this.graph);
        const row = (...nodes) => { const r = el('div', 'display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:14px;'); r.append(...nodes); return r; };
        const name = el('input', `${INPUT}flex:1;min-width:200px;`);
        name.type = 'text';
        name.placeholder = 'Name of the new variant, for example: Second transformer';
        name.setAttribute('aria-label', 'Name of the new variant');
        const start = () => {
            if (recording) { alert('A recording is already running.'); return; }
            if (!name.value.trim()) { name.focus(); return; }
            this.close();
            startRecording(this.graph, name.value.trim());
        };
        name.onkeydown = (e) => { if (e.key === 'Enter') start(); };
        this.body.replaceChildren(row(name, button('Record changes', start, true)));
        if (!state.variants.length) {
            this.body.appendChild(el('div', 'font-size:13px;color:#666;padding:12px 0;', 'No variants yet. Enter a name and record: everything you then change in the diagram belongs to the variant.'));
            return;
        }
        const table = el('table', 'border-collapse:collapse;width:100%;font-size:13px;margin-bottom:16px;');
        const head = el('tr');
        ['On', 'Variant', 'In service from', 'Changes', ''].forEach((t) => head.appendChild(el('th', 'text-align:left;padding:8px;background:#f6f7f8;border-bottom:1px solid #e3e6e9;font-weight:600;', t)));
        table.appendChild(head);
        state.variants.forEach((v, i) => {
            const tr = el('tr');
            const cell = (...nodes) => { const td = el('td', 'padding:8px;border-bottom:1px solid #f0f1f2;vertical-align:middle;'); td.append(...nodes); tr.appendChild(td); };
            const on = el('input', 'width:16px;height:16px;');
            on.type = 'checkbox';
            on.checked = state.active.includes(v.id);
            on.setAttribute('aria-label', `Show ${v.name}`);
            on.onchange = () => this._show(on.checked ? [...state.active, v.id] : state.active.filter((id) => id !== v.id));
            const label = el('input', `${INPUT}width:100%;`);
            label.value = v.name;
            label.setAttribute('aria-label', 'Name');
            label.onchange = () => this._change((s) => { s.variants[i].name = label.value.trim() || v.name; });
            const date = el('input', INPUT);
            date.type = 'date';
            date.value = v.date || '';
            date.setAttribute('aria-label', `Date of ${v.name}`);
            date.onchange = () => this._change((s) => { s.variants[i].date = date.value; });
            cell(on); cell(label); cell(date); cell(el('span', '', describeChanges(v.changes)));
            const keep = button('Make permanent', () => {
                if (!state.active.includes(v.id)) { alert('Switch the variant on first.'); return; }
                if (confirm(`Make "${v.name}" part of the base network? It then cannot be switched off any more.`)) this._change((s) => { s.variants.splice(i, 1); s.active = s.active.filter((id) => id !== v.id); });
            });
            const remove = button('Delete', () => {
                if (!confirm(`Delete the variant "${v.name}"? Its changes are taken out of the diagram.`)) return;
                if (state.active.includes(v.id)) this._show(state.active.filter((id) => id !== v.id));
                this._change((s) => { s.variants = s.variants.filter((o) => o.id !== v.id); });
            });
            const actions = el('div', 'display:flex;gap:6px;justify-content:flex-end;');
            actions.append(keep, remove);
            cell(actions);
            table.appendChild(tr);
        });
        this.body.appendChild(table);
        const day = el('input', INPUT);
        day.type = 'date';
        day.setAttribute('aria-label', 'Date');
        this.body.appendChild(row(el('span', 'font-size:13px;font-weight:600;', 'Network on'), day, button('Show', () => {
            if (!day.value) { day.focus(); return; }
            this._show(readVariants(this.graph).variants.filter((v) => v.date && v.date <= day.value).map((v) => v.id));
        }), button('Base network', () => this._show([]))));
        const field = (label, value, step) => { const input = el('input', `${INPUT}width:80px;`); input.type = 'number'; input.step = step; input.value = value; const wrap = el('label', 'font-size:12px;color:#495057;display:flex;gap:6px;align-items:center;', label); wrap.appendChild(input); return [wrap, input]; };
        const [lowWrap, low] = field('Voltage from', '0.95', '0.01'), [highWrap, high] = field('to (p.u.)', '1.05', '0.01'), [loadWrap, load] = field('Loading up to (%)', '100', '1');
        const run = (mode) => { const limits = { min_vm_pu: low.value, max_vm_pu: high.value, max_loading_percent: load.value }; this.close(); compareVariants(this.graph, mode, limits); };
        this.body.appendChild(row(lowWrap, highWrap, loadWrap));
        this.body.appendChild(row(button('Compare each variant with the base', () => run('each'), true), button('Compare the stages by date', () => run('stages'))));
    }
}

export function openNetworkVariants(_editorUi, graph) {
    if (!graph?.isEnabled?.()) return;
    if (recording) { alert(`"${recording.name}" is being recorded. Save or stop it first.`); return; }
    new VariantsWindow(graph).show();
}

globalThis.openNetworkVariants = openNetworkVariants;
