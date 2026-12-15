// TransformerDatasheetImportDialog.js - fill the Transformer or Three Winding Transformer dialog
// from a manufacturer datasheet PDF (the transformer counterpart of CableDatasheetImportDialog.js).
//
// Workflow (opened from the dialog, "Import datasheet (PDF)"):
//   1. The user drops a datasheet PDF: a product sheet, a three-winding sheet or a rating table.
//   2. The values are read by the built-in reader (pdf.js, nothing leaves the browser), or by an
//      AI of the user's own (Claude with their own API key, or any AI chat through a prompt).
//   3. utils/transformerDatasheetChecker.js converts them the way pandapower expects (reference
//      powers, Pk -> vkr, clock number -> shift) and checks them against each other, IEC 60076
//      and the connected buses.
//   4. The values go into the transformer dialog (and optionally its library); the user still
//      presses Apply there.

import {
    TRAFO_PARAMETERS, CANONICAL_UNIT, buildRows, extractTransformerParameters, describeTrafoConditions,
    buildAiInstructions, AI_RESULT_SCHEMA, parseAiAnswerText, parametersFromAiJson,
    applyRatingEntry, pickRatingEntry, parseVectorGroup, parseTapRange,
} from '../utils/transformerDatasheetParser.js?v=fe210197e5';
import { evaluateTransformer, formatTrafoReport, defaultSelection } from '../utils/transformerDatasheetChecker.js?v=c1f78cd949';
import { chosen, sig } from '../utils/cableDatasheetChecker.js?v=f694e12ac8';
import {
    readPdfText, loadPdfJs, ensureDatasheetStyle, askClaudeForJson, CLAUDE_MODELS, KEY_STORAGE, MODEL_STORAGE,
} from './CableDatasheetImportDialog.js?v=8789acd276';
import { escapeHtml } from '../utils/htmlEscape.js?v=6ff35c4836';
import { getTransformerSideBusVoltagesKv } from '../utils/gridUtils.js?v=13f523fa58';

export const USER_TRAFO_TYPES_STORAGE = 'electrisim.userTransformerTypes';
export const USER_TRAFO3W_TYPES_STORAGE = 'electrisim.userTrafo3wTypes';

const TABLE_KEYS = {
    '2w': ['type_designation', 'sn', 'un_hv', 'un_lv', 'frequency', 'vector_group', 'uk', 'ur', 'pk', 'p0', 'i0', 'uk0', 'tap_range', 'tap_changer', 'cooling', 'ref_temp'],
    '3w': ['type_designation', 'sn_hv', 'sn_mv', 'sn_lv', 'un_hv', 'un_mv', 'un_lv', 'frequency', 'vector_group', 'uk_hv_mv', 'uk_mv_lv', 'uk_hv_lv',
        'ur_hv_mv', 'ur_mv_lv', 'ur_hv_lv', 'pk_hv_mv', 'pk_mv_lv', 'pk_hv_lv', 'p0', 'i0', 'tap_range', 'tap_changer', 'cooling', 'ref_temp'],
};
const ALWAYS_SHOWN = {
    '2w': new Set(['sn', 'un_hv', 'un_lv', 'vector_group', 'uk', 'pk', 'p0', 'i0', 'tap_range']),
    '3w': new Set(['sn_hv', 'sn_mv', 'sn_lv', 'un_hv', 'un_mv', 'un_lv', 'vector_group', 'uk_hv_mv', 'uk_mv_lv', 'uk_hv_lv', 'pk_hv_mv', 'pk_mv_lv', 'pk_hv_lv', 'p0', 'i0', 'tap_range']),
};

const FIELDS = {
    '2w': [
        ['name', 'Name'], ['sn_mva', 'sn_mva (MVA)'], ['vn_hv_kv', 'vn_hv_kv (kV)'], ['vn_lv_kv', 'vn_lv_kv (kV)'],
        ['vk_percent', 'vk_percent (%)'], ['vkr_percent', 'vkr_percent (%)'], ['pfe_kw', 'pfe_kw (kW)'], ['i0_percent', 'i0_percent (%)'],
        ['vector_group', 'vector_group'], ['shift_degree', 'shift_degree (°)'], ['tap_side', 'tap_side'], ['tap_neutral', 'tap_neutral'],
        ['tap_min', 'tap_min'], ['tap_max', 'tap_max'], ['tap_step_percent', 'tap_step_percent (%)'], ['tap_pos', 'tap_pos'],
        ['vk0_percent', 'vk0_percent (%)'], ['vkr0_percent', 'vkr0_percent (%)'],
    ],
    '3w': [
        ['name', 'Name'], ['sn_hv_mva', 'sn_hv_mva (MVA)'], ['sn_mv_mva', 'sn_mv_mva (MVA)'], ['sn_lv_mva', 'sn_lv_mva (MVA)'],
        ['vn_hv_kv', 'vn_hv_kv (kV)'], ['vn_mv_kv', 'vn_mv_kv (kV)'], ['vn_lv_kv', 'vn_lv_kv (kV)'],
        ['vk_hv_percent', 'vk_hv_percent (HV-MV, %)'], ['vk_mv_percent', 'vk_mv_percent (MV-LV, %)'], ['vk_lv_percent', 'vk_lv_percent (HV-LV, %)'],
        ['vkr_hv_percent', 'vkr_hv_percent (%)'], ['vkr_mv_percent', 'vkr_mv_percent (%)'], ['vkr_lv_percent', 'vkr_lv_percent (%)'],
        ['pfe_kw', 'pfe_kw (kW)'], ['i0_percent', 'i0_percent (%)'], ['vector_group', 'vector_group'],
        ['shift_mv_degree', 'shift_mv_degree (°)'], ['shift_lv_degree', 'shift_lv_degree (°)'], ['tap_side', 'tap_side'],
        ['tap_neutral', 'tap_neutral'], ['tap_min', 'tap_min'], ['tap_max', 'tap_max'], ['tap_step_percent', 'tap_step_percent (%)'], ['tap_pos', 'tap_pos'],
        ['vk0_hv_percent', 'vk0_hv_percent (%)'], ['vk0_mv_percent', 'vk0_mv_percent (%)'], ['vk0_lv_percent', 'vk0_lv_percent (%)'],
        ['vkr0_hv_percent', 'vkr0_hv_percent (%)'], ['vkr0_mv_percent', 'vkr0_mv_percent (%)'], ['vkr0_lv_percent', 'vkr0_lv_percent (%)'],
    ],
};

const STATUS = {
    pass: { icon: '✓', color: '#1e7e34', bg: '#e8f5e9' },
    info: { icon: 'i', color: '#1565c0', bg: '#e3f2fd' },
    warn: { icon: '!', color: '#8a5a00', bg: '#fff4e0' },
    error: { icon: '✕', color: '#b71c1c', bg: '#fdecea' },
    missing: { icon: '?', color: '#555', bg: '#f1f3f5' },
};
const GROUP_ORDER = ['Units and reference conditions', 'Frequency and connection basis', 'Missing or conflicting values', 'Plausibility'];

function studyFrequency(graph) {
    try {
        const raw = graph?.getModel?.().getRoot?.()?.value?.getAttribute?.('electrisim_study_settings');
        if (!raw) return null;
        const all = JSON.parse(raw);
        const f = Number(all?.loadFlow?.frequency ?? all?.shortCircuit?.frequency ?? all?.optimalPowerFlow?.frequency);
        return f === 50 || f === 60 ? f : null;
    } catch (e) { return null; }
}

function trafoCellFrom(graph, windings) {
    const cells = graph?.getSelectionCells?.() || [];
    const rx = windings === 3 ? /shapeELXXX=Three Winding Transformer/ : /shapeELXXX=Transformer(?!s)/;
    return cells.find(c => c?.vertex && rx.test(c.getStyle?.() || c.style || '')) || null;
}

function readInput(dialog, id) {
    const el = dialog?.inputs?.get?.(id);
    if (!el) return undefined;
    if (el.type === 'checkbox') return el.checked;
    const n = parseFloat(el.value);
    return el.tagName === 'SELECT' || id === 'name' || Number.isNaN(n) ? el.value : n;
}

function saveUserType(storageKey, row) {
    let list = [];
    try { list = JSON.parse(localStorage.getItem(storageKey) || '[]'); } catch (e) { list = []; }
    if (!Array.isArray(list)) list = [];
    list = list.filter(r => r && r.name !== row.name);
    list.push(row);
    localStorage.setItem(storageKey, JSON.stringify(list));
}

/** Set a dialog select to a value, adding the option when the list does not have it. */
function setSelect(el, value) {
    const v = String(value);
    if (![...el.options].some(o => o.value === v)) el.appendChild(new Option(v, v));
    el.value = v;
}

/**
 * Open the importer on top of a transformer dialog.
 * dialog: the TransformerDialog / ThreeWindingTransformerDialog (its inputs receive the values).
 * windings: 2 or 3. cell: the transformer on the diagram (optional, for the bus voltages).
 */
export function openTransformerDatasheetImport({ ui, dialog, cell, windings = 2 } = {}) {
    ui = ui || window.App?.main?.editor?.editorUi;
    const graph = ui?.editor?.graph;
    const mode = windings === 3 ? '3w' : '2w';
    const trafoCell = cell || dialog?.cell || trafoCellFrom(graph, windings);
    const bus = trafoCell ? getTransformerSideBusVoltagesKv(trafoCell, windings) : null;
    const busKnown = bus && Object.values(bus).some(v => v > 0);

    const existing = {};
    FIELDS[mode].forEach(([k]) => {
        const val = readInput(dialog, k);
        if (val !== undefined && val !== '') existing[k] = val;
    });
    const dtc = readInput(dialog, 'discrete_tap_control');
    if (dtc !== undefined) existing.discrete_tap_control = dtc;

    const state = {
        fileName: '', bytes: null, rowsText: '',
        baseResult: null, catalogueIndex: -1, readerResult: null, aiResult: null, use: 'reader',
        selection: {}, overrides: {}, ackErrors: false, saveToLibrary: false, ratingHintAuto: true,
        project: {
            mode,
            frequencyHz: studyFrequency(graph) || 50,
            busVoltagesKv: busKnown ? bus : null,
            existing,
            zeroSequence: 'keep',
            refBasis3w: 'pair',
            tapSide: '',
            medium: '',
            useTypeName: false,
        },
        result: null,
    };

    ensureDatasheetStyle();
    const kindLabel = mode === '3w' ? 'Three Winding Transformer' : 'Transformer';
    const root = document.createElement('div');
    root.className = 'esim-cds';
    root.innerHTML = `
      <div class="banner"><strong>Import ${mode === '3w' ? 'three-winding ' : ''}transformer datasheet</strong> — Electrisim reads the values, converts them the way pandapower expects, checks them and fills the ${kindLabel} dialog.
        The built-in reader works in your browser; the datasheet is sent nowhere unless you choose an AI reader.
        The checks support your engineering review; they do not prove the transformer is represented correctly.</div>
      <div class="cols">
        <div class="col">
          <div class="card">
            <h3><span class="step">1</span>Datasheet</h3>
            <div class="drop" data-r="drop">Drop a transformer datasheet PDF here, or <u>choose a file</u>
              <div class="muted">Product sheets, ${mode === '3w' ? 'three-winding sheets with values per winding pair' : 'rating tables (one row per kVA rating)'} and guaranteed technical particulars are read in your browser.</div></div>
            <input type="file" accept="application/pdf,.pdf" data-r="file" style="display:none">
            <div class="status-line" data-r="fileStatus"></div>
            <div class="cat" data-r="catalogueBox" style="display:none"></div>
            <details data-r="aiBox">
              <summary>Read with your own AI (scanned PDFs, unusual layouts)</summary>
              <div class="muted" style="margin:6px 0">The AI only reports what is printed and where; Electrisim converts the units and runs the checks.</div>
              <label class="f" style="margin-bottom:6px">Transformer to read, if the datasheet lists several
                <input type="text" data-r="ratingHint" placeholder="e.g. 630 kVA 20/0.4 kV"></label>
              <div style="font-weight:600;font-size:12px;margin:8px 0 4px">Option A — Claude, with your Anthropic API key</div>
              <div class="grid2">
                <label class="f">API key<input type="password" data-r="apiKey" placeholder="sk-ant-…" autocomplete="off"></label>
                <label class="f">Model<select data-r="model">${CLAUDE_MODELS.map(m => `<option value="${m.id}">${escapeHtml(m.label)}</option>`).join('')}</select></label>
              </div>
              <label class="chk" style="margin-top:6px"><input type="checkbox" data-r="rememberKey"> Remember the key in this browser (stored locally, never sent to Electrisim)</label>
              <div style="display:flex;gap:8px;align-items:center;margin-top:6px">
                <button class="btn sm" style="background:#6f42c1" data-r="runClaude" disabled>Read with Claude</button>
                <span class="muted">The PDF goes from your browser straight to Anthropic, billed to your API account (typically a few cents).</span>
              </div>
              <div class="status-line" data-r="claudeStatus"></div>
              <div style="font-weight:600;font-size:12px;margin:12px 0 4px">Option B — any AI chat you already use (ChatGPT, Claude, Copilot, Gemini…)</div>
              <div class="muted">Copy the prompt, paste it into the chat (attach the PDF if it is scanned), then paste the answer here.</div>
              <div style="display:flex;gap:8px;margin:6px 0"><button class="btn sm" style="background:#495057" data-r="copyPrompt" disabled>Copy prompt</button></div>
              <textarea data-r="pasteBox" placeholder='Paste the JSON answer here, e.g. {"transformer": {...}, "parameters": [...], "notes": []}'></textarea>
              <div style="display:flex;gap:8px;align-items:center;margin-top:6px"><button class="btn sm" style="background:#495057" data-r="usePaste">Use this answer</button>
                <span class="status-line" data-r="pasteStatus" style="margin:0"></span></div>
            </details>
          </div>
          <div class="card">
            <h3><span class="step">2</span>Values read from the datasheet</h3>
            <div data-r="sourceSwitch" class="muted" style="margin-bottom:6px"></div>
            <div data-r="valuesTable" class="muted">Load a datasheet to see the values.</div>
          </div>
        </div>
        <div class="col">
          <div class="card">
            <h3><span class="step">3</span>Project information</h3>
            <div class="grid2">
              <label class="f">Operating frequency<span class="seg" data-r="freq"><button data-v="50">50 Hz</button><button data-v="60">60 Hz</button></span></label>
              <label class="f">Tap changer side<select data-r="tapSide">
                <option value="">HV winding (usual)</option><option value="hv">HV</option>${mode === '3w' ? '<option value="mv">MV</option>' : ''}<option value="lv">LV</option></select></label>
              <label class="f">Insulation<select data-r="medium">
                <option value="">From the datasheet</option><option value="oil">Liquid-immersed</option><option value="dry">Dry-type / cast resin</option></select></label>
              <label class="f">Zero-sequence values (if not in the datasheet)<select data-r="zeroSequence">
                <option value="keep">Keep the dialog's values</option><option value="equal">Estimate: equal to positive sequence</option></select></label>
              ${mode === '3w' ? `<label class="f" style="grid-column:1 / -1">uk of a winding pair printed without a reference power<select data-r="refBasis3w">
                <option value="pair">Referred to the smaller rating of the pair (IEC 60076-1 practice)</option><option value="hv">Referred to the HV rating</option></select></label>` : ''}
            </div>
            <label class="chk" style="margin-top:8px"><input type="checkbox" data-r="useTypeName"> Name the transformer after the type</label>
            <div class="muted" style="margin-top:6px" data-r="busInfo"></div>
          </div>
          <div class="card focus">
            <h3><span class="step">4</span>Engineering check</h3>
            <div data-r="checks" class="muted">Waiting for a datasheet.</div>
          </div>
          <div class="card">
            <h3><span class="step">5</span>Values for the ${escapeHtml(kindLabel)}</h3>
            <div data-r="trafoValues" class="muted">—</div>
          </div>
        </div>
      </div>
      <div class="footer">
        <div style="display:flex;gap:8px;align-items:center">
          <button class="btn sm" style="background:#495057" data-r="copyReport" disabled>Copy check report</button>
          <label class="chk"><input type="checkbox" data-r="saveLib"> Also save as a ${escapeHtml(kindLabel)} Library type</label>
        </div>
        <div style="display:flex;gap:8px;align-items:center">
          <label class="chk" data-r="ackWrap" style="display:none;color:#b71c1c"><input type="checkbox" data-r="ack"> Use the values despite the errors</label>
          <button class="btn" style="background:#6c757d" data-r="cancel">Cancel</button>
          <button class="btn" style="background:#1f8a70" data-r="apply" disabled>Fill the ${escapeHtml(kindLabel)} dialog</button>
        </div>
      </div>`;

    const $ = (r) => root.querySelector(`[data-r="${r}"]`);

    // ------------------------------------------------------------------ project inputs
    const setFreqButtons = () => $('freq').querySelectorAll('button').forEach(b => b.classList.toggle('on', Number(b.dataset.v) === state.project.frequencyHz));
    setFreqButtons();
    $('freq').querySelectorAll('button').forEach(b => b.addEventListener('click', (e) => {
        e.preventDefault();
        state.project.frequencyHz = Number(b.dataset.v);
        setFreqButtons();
        refresh();
    }));
    const bindProject = (r, key) => {
        const el = $(r);
        if (!el) return;
        el.addEventListener('change', () => {
            state.project[key] = el.type === 'checkbox' ? el.checked : el.value;
            refresh();
        });
    };
    bindProject('tapSide', 'tapSide');
    bindProject('medium', 'medium');
    bindProject('zeroSequence', 'zeroSequence');
    bindProject('refBasis3w', 'refBasis3w');
    bindProject('useTypeName', 'useTypeName');
    const wnames = mode === '3w' ? ['hv', 'mv', 'lv'] : ['hv', 'lv'];
    $('busInfo').textContent = !trafoCell
        ? 'The transformer is not selected on the diagram: its bus voltages are not checked.'
        : `Connected buses: ${wnames.map(w => `${w.toUpperCase()} ${bus?.[w] ? bus[w] + ' kV' : '(not connected)'}`).join(', ')}.`;

    // ------------------------------------------------------------------ AI settings
    try {
        const savedKey = localStorage.getItem(KEY_STORAGE);
        if (savedKey) { $('apiKey').value = savedKey; $('rememberKey').checked = true; }
        const savedModel = localStorage.getItem(MODEL_STORAGE);
        if (savedModel && CLAUDE_MODELS.some(m => m.id === savedModel)) $('model').value = savedModel;
    } catch (e) { /* storage unavailable */ }
    const updateAiButtons = () => {
        $('runClaude').disabled = !state.bytes || !$('apiKey').value.trim();
        $('copyPrompt').disabled = !state.bytes;
    };
    $('apiKey').addEventListener('input', updateAiButtons);

    // ------------------------------------------------------------------ helpers
    const active = () => (state.use === 'ai' && state.aiResult) ? state.aiResult : state.readerResult;
    const selectionFor = (base) => ({ ...defaultSelection(base), ...state.selection });

    /** The extraction with the user's typed values applied. */
    function effective() {
        const base = active();
        if (!base) return null;
        const params = { ...base.params };
        const baseSel = selectionFor(base);
        for (const [key, val] of Object.entries(state.overrides)) {
            if (val === '' || val == null) continue;
            const prev = chosen(base, key, baseSel);
            const q = TRAFO_PARAMETERS[key].quantity;
            const cand = {
                key, value: q === 'text' ? String(val) : Number(val), unit: CANONICAL_UNIT[q], ok: q === 'text' ? true : Number.isFinite(Number(val)),
                rawText: 'entered by you', rawValue: String(val), rawUnit: CANONICAL_UNIT[q], page: null, label: 'entered by you',
                conditions: prev?.conditions ? { ...prev.conditions } : {}, column: 0, columns: 1, source: 'user', factor: 1,
            };
            if (key === 'vector_group') { cand.vg = parseVectorGroup(String(val)); cand.ok = !!cand.vg; cand.reason = cand.ok ? '' : 'not a vector group'; }
            if (key === 'tap_range') { cand.tap = parseTapRange(String(val)); cand.ok = cand.tap.ok; cand.reason = cand.tap.reason || ''; }
            params[key] = [cand];
        }
        const sel = { ...baseSel };
        Object.keys(state.overrides).forEach(k => { delete sel[k]; });
        return { extracted: { ...base, params }, selection: sel };
    }

    function setStatus(r, text, isErr = false) {
        const el = $(r);
        el.textContent = text;
        el.classList.toggle('err', !!isErr);
    }

    // ------------------------------------------------------------------ file loading
    async function loadFile(file) {
        if (!file) return;
        if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') {
            setStatus('fileStatus', 'Choose a PDF file.', true);
            return;
        }
        state.fileName = file.name;
        state.bytes = new Uint8Array(await file.arrayBuffer());
        state.aiResult = null;
        state.use = 'reader';
        state.selection = {};
        state.overrides = {};
        updateAiButtons();
        setStatus('fileStatus', `Reading ${file.name}…`);
        try {
            const { numPages, pages } = await readPdfText(state.bytes);
            const rows = buildRows(pages);
            state.rowsText = pages.map(pg => `--- page ${pg.page} ---\n` + rows.filter(r => r.page === pg.page).map(r => r.text).join('\n')).join('\n');
            state.baseResult = extractTransformerParameters(rows, { mode });
            const cat = state.baseResult.catalogue;
            const sn = Number(existing.sn_mva) > 0 ? Number(existing.sn_mva) : null;
            state.catalogueIndex = cat ? pickRatingEntry(cat, { snMva: sn, busHvKv: bus?.hv || null }) : -1;
            state.readerResult = cat ? applyRatingEntry(state.baseResult, state.catalogueIndex) : state.baseResult;
            if (cat && state.ratingHintAuto) $('ratingHint').value = entryHint();
            const n = Object.keys(state.readerResult.params).length;
            if (!rows.length) {
                setStatus('fileStatus', `${file.name}: ${numPages} page(s) but no text layer (scanned PDF?). Use "Read with your own AI" below.`, true);
                $('aiBox').open = true;
            } else if (cat) {
                setStatus('fileStatus', `${file.name}: a rating table with ${cat.entries.length} transformers${cat.tables.length > 1 ? ` in ${cat.tables.length} tables` : ''}, read from ${numPages} page(s) by the built-in reader. Nothing left your browser.`);
            } else if (n < 4) {
                setStatus('fileStatus', `${file.name}: only ${n} value(s) recognised. Try "Read with your own AI" below, or type the values in the table.`, true);
                $('aiBox').open = true;
            } else {
                setStatus('fileStatus', `${file.name}: ${n} values read from ${numPages} page(s) by the built-in reader. Nothing left your browser.`);
            }
        } catch (e) {
            console.error('Transformer datasheet: PDF reading failed', e);
            state.baseResult = state.readerResult = { meta: {}, params: {}, rowsUsed: 0, rowsTotal: 0, mode };
            state.catalogueIndex = -1;
            setStatus('fileStatus', `Could not read the PDF (${e.message}). You can still use an AI reader or type the values.`, true);
            $('aiBox').open = true;
        }
        renderCatalogue();
        renderValues();
        refresh();
    }

    function entryHint() {
        const cat = state.baseResult?.catalogue;
        const e = cat?.entries?.[state.catalogueIndex];
        if (!e) return '';
        const t = cat.tables[e.table];
        return [e.label, t?.voltage?.raw].filter(Boolean).join(' ');
    }
    $('ratingHint').addEventListener('input', () => { state.ratingHintAuto = !$('ratingHint').value.trim(); });

    function renderCatalogue() {
        const box = $('catalogueBox');
        const cat = state.baseResult?.catalogue;
        if (!cat?.entries?.length) { box.style.display = 'none'; box.innerHTML = ''; return; }
        const rowsHtml = cat.tables.map((t, ti) => {
            const list = cat.entries.map((e, i) => ({ e, i })).filter(x => x.e.table === ti);
            if (!list.length) return '';
            let fit = '';
            let dim = false;
            if (t.voltage && bus?.hv) {
                const ok = Math.abs(t.voltage.hv / bus.hv - 1) <= 0.12;
                fit = ok ? `<small class="fit">fits the ${bus.hv} kV bus</small>` : `<small class="low">not for ${bus.hv} kV</small>`;
                dim = !ok;
            }
            return `<div class="cat-row${dim ? ' dim' : ''}"><div class="cat-v">${escapeHtml(t.label)}<small>page ${escapeHtml(t.page)}</small>${fit}</div>
              <div class="chips">${list.map(({ e, i }) => `<button class="chip${i === state.catalogueIndex ? ' on' : ''}" data-entry="${i}">${escapeHtml(e.label)}</button>`).join('')}</div></div>`;
        }).join('');
        box.innerHTML = `<div class="cat-h">Pick your rating: ${cat.entries.length} transformers in this table</div>${rowsHtml}`;
        box.style.display = '';
        box.querySelectorAll('[data-entry]').forEach(b => b.addEventListener('click', (e) => {
            e.preventDefault();
            chooseEntry(Number(b.dataset.entry));
        }));
    }

    function chooseEntry(i) {
        state.catalogueIndex = i;
        state.readerResult = applyRatingEntry(state.baseResult, i);
        state.use = 'reader';
        state.selection = {};
        state.overrides = {};
        if (state.ratingHintAuto) $('ratingHint').value = entryHint();
        renderCatalogue();
        renderValues();
        refresh();
    }

    const drop = $('drop');
    drop.addEventListener('click', () => $('file').click());
    $('file').addEventListener('change', (e) => loadFile(e.target.files?.[0]));
    drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('over'));
    drop.addEventListener('drop', (e) => {
        e.preventDefault();
        drop.classList.remove('over');
        loadFile(e.dataTransfer?.files?.[0]);
    });

    // ------------------------------------------------------------------ AI readers
    function acceptAiJson(json, origin) {
        const res = parametersFromAiJson(json, { mode });
        if (!Object.keys(res.params).length) throw new Error('The answer contains no recognised parameters.');
        state.aiResult = res;
        state.use = 'ai';
        state.selection = {};
        state.overrides = {};
        state.aiOrigin = origin;
        renderValues();
        refresh();
        return Object.keys(res.params).length;
    }

    $('runClaude').addEventListener('click', async (e) => {
        e.preventDefault();
        const apiKey = $('apiKey').value.trim();
        const model = $('model').value;
        try {
            if ($('rememberKey').checked) localStorage.setItem(KEY_STORAGE, apiKey); else localStorage.removeItem(KEY_STORAGE);
            localStorage.setItem(MODEL_STORAGE, model);
        } catch (err) { /* storage unavailable */ }
        $('runClaude').disabled = true;
        setStatus('claudeStatus', `Sending ${state.fileName} to ${model}…`);
        try {
            const json = await askClaudeForJson({
                apiKey, model, bytes: state.bytes,
                system: buildAiInstructions({ mode, ratingHint: $('ratingHint').value.trim() }),
                schema: AI_RESULT_SCHEMA,
                userText: `Report the parameters of the ${mode === '3w' ? 'three-winding ' : ''}transformer in this datasheet.`,
                cutOffHint: 'Enter the rating to read and try again.',
            });
            const n = acceptAiJson(json, `Claude (${model})`);
            setStatus('claudeStatus', `${n} parameters read by ${model}.`);
        } catch (err) {
            console.error('Transformer datasheet: Claude reading failed', err);
            setStatus('claudeStatus', err.message || String(err), true);
        } finally {
            updateAiButtons();
        }
    });

    $('copyPrompt').addEventListener('click', async (e) => {
        e.preventDefault();
        const prompt = [
            buildAiInstructions({ mode, ratingHint: $('ratingHint').value.trim() }),
            '',
            'Answer with one JSON object only, no other text, matching this JSON schema:',
            JSON.stringify(AI_RESULT_SCHEMA),
            '',
            state.rowsText.trim()
                ? `Datasheet "${state.fileName}", text page by page (table cells separated by " | "). If you can, also look at the attached PDF.\n${state.rowsText}`
                : `The datasheet "${state.fileName}" is attached to this message as a PDF.`,
        ].join('\n');
        try {
            await navigator.clipboard.writeText(prompt);
            setStatus('pasteStatus', state.rowsText.trim() ? 'Prompt copied (with the datasheet text). Paste it into your AI chat.' : 'Prompt copied. Paste it into your AI chat and attach the PDF.');
        } catch (err) {
            $('pasteBox').value = prompt;
            setStatus('pasteStatus', 'Could not copy: the prompt is in the box above, copy it from there.', true);
        }
    });

    $('usePaste').addEventListener('click', (e) => {
        e.preventDefault();
        try {
            const n = acceptAiJson(parseAiAnswerText($('pasteBox').value), 'AI chat answer');
            setStatus('pasteStatus', `${n} parameters taken from the answer.`);
        } catch (err) {
            setStatus('pasteStatus', `Not usable: ${err.message}`, true);
        }
    });

    // ------------------------------------------------------------------ values table
    const shown = (cand) => (typeof cand.value === 'number' ? (Number.isFinite(cand.value) ? sig(cand.value, 6) : '') : (cand.value ?? ''));

    function renderValues() {
        const base = active();
        const sw = $('sourceSwitch');
        if (state.aiResult && state.readerResult) {
            sw.innerHTML = `Values from: <span class="seg"><button data-v="reader" class="${state.use === 'reader' ? 'on' : ''}">Built-in reader</button><button data-v="ai" class="${state.use === 'ai' ? 'on' : ''}">${escapeHtml(state.aiOrigin || 'AI answer')}</button></span>`;
            sw.querySelectorAll('button').forEach(b => b.addEventListener('click', (e) => {
                e.preventDefault();
                state.use = b.dataset.v;
                state.selection = {};
                state.overrides = {};
                renderValues();
                refresh();
            }));
        } else if (state.aiResult) {
            sw.textContent = `Values from: ${state.aiOrigin || 'AI answer'}.`;
        } else {
            sw.textContent = '';
        }
        const box = $('valuesTable');
        if (!base) { box.textContent = 'Load a datasheet to see the values.'; return; }
        const meta = base.meta || {};
        const notes = (meta.notes || []).filter(Boolean);
        const sel = selectionFor(base);
        const keys = TABLE_KEYS[mode].filter(k => ALWAYS_SHOWN[mode].has(k) || (base.params[k] || []).length);
        const rows = keys.map((key) => {
            const def = TRAFO_PARAMETERS[key];
            const list = base.params[key] || [];
            const cand = chosen(base, key, sel);
            const override = state.overrides[key];
            const shownVal = override !== undefined ? override : (cand ? shown(cand) : '');
            const cls = override !== undefined ? 'user' : (cand && !cand.ok ? 'bad' : '');
            const input = `<input data-k="${key}" class="${cls}" type="${def.quantity === 'text' ? 'text' : 'number'}" step="any" value="${escapeHtml(shownVal)}" placeholder="${cand ? '' : 'not in datasheet'}">`;
            let source;
            if (override !== undefined) source = '<span class="src">entered by you</span>';
            else if (!cand) source = '<span class="src">—</span>';
            else if (list.length > 1) {
                source = `<select data-pick="${key}">${list.map((c, i) => `<option value="${i}"${c === cand ? ' selected' : ''}>${escapeHtml(`${shown(c)} ${c.unit || ''} — p. ${c.page ?? '?'} ${describeTrafoConditions(c.conditions) || (c.columns > 1 ? `value ${c.column + 1}` : '')}`.trim())}</option>`).join('')}</select>`;
            } else if (cand.table) {
                source = `<span class="src">p. ${escapeHtml(cand.page ?? '?')} · ${escapeHtml(cand.label)}: <b>${escapeHtml(cand.rawText)}</b>${cand.ok ? '' : ` <b style="color:#b71c1c">(${escapeHtml(cand.reason)})</b>`}</span>`;
            } else {
                source = `<span class="src">p. ${escapeHtml(cand.page ?? '?')}: ${escapeHtml(cand.label && !/^\(/.test(cand.label) ? `${cand.label}: ` : '')}${escapeHtml(cand.rawText)}${cand.ok ? '' : ` <b style="color:#b71c1c">(${escapeHtml(cand.reason)})</b>`}</span>`;
            }
            const cond = cand && override === undefined ? describeTrafoConditions(cand.conditions) : '';
            return `<tr class="${cand || override !== undefined ? '' : 'missing'}"><td>${escapeHtml(def.label)}</td><td style="width:110px">${input}</td><td style="width:40px">${escapeHtml(CANONICAL_UNIT[def.quantity])}</td><td>${source}</td><td class="src" style="width:110px">${escapeHtml(cond)}</td></tr>`;
        }).join('');
        box.classList.remove('muted');
        box.innerHTML = `
          ${meta.type ? `<div style="font-weight:600;margin-bottom:4px">${escapeHtml(meta.type)}${meta.manufacturer ? ' — ' + escapeHtml(meta.manufacturer) : ''}</div>` : ''}
          ${meta.sizeNote ? `<div class="muted">${escapeHtml(meta.sizeNote)}</div>` : ''}
          ${notes.length ? `<div class="muted">AI notes: ${notes.map(escapeHtml).join(' · ')}</div>` : ''}
          <table><thead><tr><th>Parameter</th><th>Value</th><th>Unit</th><th>Source</th><th>Conditions</th></tr></thead><tbody>${rows}</tbody></table>
          <div class="muted" style="margin-top:6px">Values are shown in the units of the dialog (MVA, kV, kW, %). Type a value to correct or add it; purple = entered by you.</div>`;
        box.querySelectorAll('[data-k]').forEach((el) => {
            el.addEventListener('input', () => {
                const key = el.dataset.k;
                const cand = chosen(active(), key, selectionFor(active()));
                const orig = cand ? String(shown(cand)) : '';
                if (el.value === orig) delete state.overrides[key];
                else state.overrides[key] = el.value;
                el.classList.toggle('user', key in state.overrides);
                refresh();
            });
        });
        box.querySelectorAll('[data-pick]').forEach((el) => {
            el.addEventListener('change', () => {
                state.selection[el.dataset.pick] = Number(el.value);
                delete state.overrides[el.dataset.pick];
                renderValues();
                refresh();
            });
        });
    }

    // ------------------------------------------------------------------ checks and transformer values
    function refresh() {
        const eff = effective();
        if (!eff) return;
        state.result = evaluateTransformer(eff.extracted, state.project, eff.selection);
        const res = state.result;
        const sum = res.blocking ? STATUS.error : res.counts.warn ? STATUS.warn : STATUS.pass;
        const groups = GROUP_ORDER.filter(g => res.checks.some(ch => ch.group === g));
        const order = { error: 0, missing: 1, warn: 2, info: 3, pass: 4 };
        $('checks').classList.remove('muted');
        $('checks').innerHTML = `
          <div class="summary" style="background:${sum.bg};color:${sum.color}">${escapeHtml(res.summary)}
            <span style="font-weight:400;font-size:11px;margin-left:6px">${res.counts.pass} passed · ${res.counts.warn} to review · ${res.counts.error} errors · ${res.counts.missing} missing</span>
            ${res.blocking ? `<ul style="margin:4px 0 0 18px;padding:0;font-weight:400;font-size:12px">${res.checks.filter(ch => ch.status === 'error').map(ch => `<li>${escapeHtml(ch.title)}</li>`).join('')}</ul>` : ''}</div>
          ${groups.map(g => `<div class="chk-group">${escapeHtml(g)}</div>` + res.checks.filter(ch => ch.group === g)
              .sort((a, b) => order[a.status] - order[b.status])
              .map(ch => `<div class="chk-item" style="background:${STATUS[ch.status].bg}"><span class="ic" style="background:${STATUS[ch.status].color}">${STATUS[ch.status].icon}</span>
                 <div><div class="t" style="color:${STATUS[ch.status].color}">${escapeHtml(ch.title)}</div>${ch.detail ? `<div class="d">${escapeHtml(ch.detail)}</div>` : ''}</div></div>`).join('')).join('')}`;

        const rows = FIELDS[mode].filter(([k]) => res.values[k] !== undefined).map(([k, label]) => {
            const cur = existing[k];
            const nv = res.values[k];
            const changed = cur === undefined || String(cur) !== String(nv);
            return `<tr class="${changed ? 'changed' : ''}"><td>${escapeHtml(label)}</td><td>${escapeHtml(cur ?? '')}</td><td><b>${escapeHtml(nv)}</b></td><td class="how">${escapeHtml(res.derivations[k] || '')}</td></tr>`;
        }).join('');
        $('trafoValues').classList.remove('muted');
        $('trafoValues').innerHTML = `<table><thead><tr><th>Field</th><th>Now</th><th>New</th><th>How</th></tr></thead><tbody>${rows}</tbody></table>
          <div class="muted" style="margin-top:6px">Highlighted rows change. After filling, check the ${escapeHtml(kindLabel)} dialog and press Apply there.</div>`;

        $('ackWrap').style.display = res.blocking ? '' : 'none';
        if (!res.blocking) { state.ackErrors = false; $('ack').checked = false; }
        $('apply').disabled = res.blocking && !state.ackErrors;
        $('apply').textContent = res.blocking ? `Fill the ${kindLabel} dialog anyway` : `Fill the ${kindLabel} dialog`;
        $('copyReport').disabled = false;
    }

    $('ack').addEventListener('change', () => { state.ackErrors = $('ack').checked; refresh(); });
    $('saveLib').addEventListener('change', () => { state.saveToLibrary = $('saveLib').checked; });

    $('copyReport').addEventListener('click', async (e) => {
        e.preventDefault();
        const eff = effective();
        if (!eff || !state.result) return;
        const text = formatTrafoReport({ fileName: state.fileName, extracted: eff.extracted, project: state.project, result: state.result, selection: eff.selection });
        try {
            await navigator.clipboard.writeText(text);
            $('copyReport').textContent = 'Report copied';
            setTimeout(() => { $('copyReport').textContent = 'Copy check report'; }, 1800);
        } catch (err) {
            console.log(text);
            alert('Could not copy to the clipboard; the report is in the browser console.');
        }
    });

    // ------------------------------------------------------------------ apply / close
    function close() {
        if (ui && typeof ui.hideDialog === 'function' && shownWithUi) ui.hideDialog();
        else fallbackOverlay?.remove();
    }
    $('cancel').addEventListener('click', (e) => { e.preventDefault(); close(); });

    $('apply').addEventListener('click', (e) => {
        e.preventDefault();
        const res = state.result;
        if (!res || (res.blocking && !state.ackErrors)) return;
        const vals = { ...res.values };
        if (!state.project.useTypeName) delete vals.name;
        const changed = [];
        Object.entries(vals).forEach(([k, val]) => {
            const el = dialog?.inputs?.get?.(k);
            if (!el || val === undefined || val === null) return;
            if (el.type === 'checkbox') el.checked = Boolean(val);
            else if (el.tagName === 'SELECT') setSelect(el, val);
            else el.value = String(val);
            changed.push(el);
        });
        changed.forEach((el) => {
            el.style.transition = 'background-color 0.6s';
            el.style.backgroundColor = '#fff3b0';
            setTimeout(() => { el.style.backgroundColor = '#ffffff'; }, 2500);
        });
        if (state.saveToLibrary) saveToLibrary(vals, res);
        console.log('Transformer datasheet import applied to the dialog:', vals);
        close();
    });

    function saveToLibrary(vals, res) {
        const meta = active()?.meta || {};
        const fromSheet = (k, dflt = 0) => (/^Kept/.test(res.derivations[k] || '') || vals[k] == null ? dflt : vals[k]);
        const baseName = vals.name || `${meta.type || state.fileName.replace(/\.pdf$/i, '')}`.trim() || 'Imported transformer';
        const tap = {
            tap_side: vals.tap_side ?? 'hv', tap_neutral: vals.tap_neutral ?? 0, tap_min: vals.tap_min ?? -2, tap_max: vals.tap_max ?? 2,
            tap_step_percent: vals.tap_step_percent ?? 2.5, tap_step_degree: 0, tap_pos: 0, tap_phase_shifter: 'False',
        };
        let row;
        let storage;
        let modulePath;
        let rowsExport;
        if (mode === '3w') {
            const name = vals.name || /\d\s*(MVA|kVA)/i.test(baseName) ? baseName
                : `${baseName} ${vals.sn_hv_mva ?? ''} MVA ${vals.vn_hv_kv ?? ''}/${vals.vn_mv_kv ?? ''}/${vals.vn_lv_kv ?? ''} kV`.replace(/\s+/g, ' ').trim();
            row = {
                name, sn_hv_mva: vals.sn_hv_mva, sn_mv_mva: vals.sn_mv_mva, sn_lv_mva: vals.sn_lv_mva,
                vn_hv_kv: vals.vn_hv_kv, vn_mv_kv: vals.vn_mv_kv, vn_lv_kv: vals.vn_lv_kv,
                vk_hv_percent: vals.vk_hv_percent, vk_mv_percent: vals.vk_mv_percent, vk_lv_percent: vals.vk_lv_percent,
                vkr_hv_percent: fromSheet('vkr_hv_percent'), vkr_mv_percent: fromSheet('vkr_mv_percent'), vkr_lv_percent: fromSheet('vkr_lv_percent'),
                pfe_kw: fromSheet('pfe_kw'), i0_percent: fromSheet('i0_percent'),
                shift_mv_degree: vals.shift_mv_degree ?? 0, shift_lv_degree: vals.shift_lv_degree ?? 0,
                ...(vals.vector_group ? { vector_group: vals.vector_group } : {}), ...tap,
            };
            if (vals.vk0_hv_percent != null && !/^Kept/.test(res.derivations.vk0_hv_percent || '')) {
                ['vk0_hv_percent', 'vk0_mv_percent', 'vk0_lv_percent', 'vkr0_hv_percent', 'vkr0_mv_percent', 'vkr0_lv_percent'].forEach((k) => { row[k] = vals[k] ?? 0; });
            }
            storage = USER_TRAFO3W_TYPES_STORAGE;
            modulePath = '../threeWindingTransformerLibraryDialog.js';
            rowsExport = 'rowDefsThreeWindingTransformerLibrary';
        } else {
            const name = vals.name ? baseName : `${baseName}${/\d\s*(kVA|MVA)/i.test(baseName) ? '' : ` ${vals.sn_mva < 1 ? `${sig(vals.sn_mva * 1000, 4)} kVA` : `${vals.sn_mva} MVA`}`}`.trim();
            row = {
                name, sn_mva: vals.sn_mva, vn_hv_kv: vals.vn_hv_kv, vn_lv_kv: vals.vn_lv_kv,
                vkr_percent: fromSheet('vkr_percent'), vk_percent: vals.vk_percent, pfe_kw: fromSheet('pfe_kw'), i0_percent: fromSheet('i0_percent'),
                shift_degree: vals.shift_degree ?? 0, ...(vals.vector_group ? { vector_group: vals.vector_group } : {}),
                ...(vals.vk0_percent != null && !/^Kept/.test(res.derivations.vk0_percent || '') ? { vk0_percent: vals.vk0_percent, vkr0_percent: vals.vkr0_percent ?? 0 } : {}),
                ...tap,
            };
            storage = USER_TRAFO_TYPES_STORAGE;
            modulePath = '../transformerLibraryDialog.js';
            rowsExport = 'rowDefsTransformerLibrary';
        }
        if (state.project.frequencyHz !== 50) row.name += ` (${state.project.frequencyHz} Hz)`;
        row.source = 'datasheet';
        try {
            saveUserType(storage, row);
            import(modulePath).then((m) => {
                const lib = m[rowsExport];
                if (Array.isArray(lib)) {
                    const i = lib.findIndex(r => r.name === row.name);
                    if (i >= 0) lib[i] = row; else lib.push(row);
                }
            }).catch(() => { /* restored at next start */ });
        } catch (err) {
            console.warn('Could not save the transformer type to the library', err);
        }
    }

    // ------------------------------------------------------------------ show
    let shownWithUi = false;
    let fallbackOverlay = null;
    const w = Math.min(1240, window.innerWidth - 40);
    const h = window.innerHeight - 80;
    root.style.height = `${h - 40}px`;
    if (ui && typeof ui.showDialog === 'function') {
        ui.showDialog(root, w, h, true, false);
        shownWithUi = true;
    } else {
        fallbackOverlay = document.createElement('div');
        Object.assign(fallbackOverlay.style, { position: 'fixed', inset: '0', background: 'rgba(0,0,0,0.4)', zIndex: '10050', display: 'flex', alignItems: 'center', justifyContent: 'center' });
        const panel = document.createElement('div');
        Object.assign(panel.style, { background: '#fff', borderRadius: '8px', padding: '16px', width: `${w}px`, height: `${h}px` });
        panel.appendChild(root);
        fallbackOverlay.appendChild(panel);
        document.body.appendChild(fallbackOverlay);
    }
    updateAiButtons();
    loadPdfJs().catch(() => { /* reported when a file is read */ });
    return { root, state, loadFile };
}

if (typeof window !== 'undefined') window.openTransformerDatasheetImport = openTransformerDatasheetImport;
