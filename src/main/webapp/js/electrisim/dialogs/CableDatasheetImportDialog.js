// CableDatasheetImportDialog.js - fill the Line dialog from a cable datasheet PDF.
//
// Workflow (opened from the Line dialog, "Import datasheet (PDF)"):
//   1. The user drops a datasheet PDF.
//   2. The values are read: by the built-in reader (pdf.js text layer, no AI, nothing leaves the
//      browser), or optionally by an AI model of the user's own: Claude with their API key, or any
//      AI chat through a copy-paste prompt. Each value keeps its source page and conditions.
//   3. The engineering checker (utils/cableDatasheetChecker.js) compares the values with each
//      other, with IEC rules and with the network, and asks for what only the user knows
//      (length, frequency, installation, derating).
//   4. Once the required checks pass, the values go into the Line dialog (and optionally the
//      Line Library); the user still presses Apply in the Line dialog.

import {
    CABLE_PARAMETERS, CANONICAL_UNIT, buildRows, extractCableParameters, describeConditions,
    buildAiInstructions, AI_RESULT_SCHEMA, parseAiAnswerText, parametersFromAiJson,
    applyCatalogueEntry, pickCatalogueEntry,
} from '../utils/cableDatasheetParser.js?v=7b2e684583';
import { evaluateCable, formatCheckReport, chosen, sig } from '../utils/cableDatasheetChecker.js?v=6538356454';
import { escapeHtml } from '../utils/htmlEscape.js?v=82651b2fd5';
import {
    OPENAI_MODELS, askOpenAiForJsonText, readOpenAiKey, storeOpenAiKey, readOpenAiModel, storeOpenAiModel,
    cleanModelId, readProvider, storeProvider,
} from '../aiAgent/openaiClient.js?v=c63cfaf845';

// pdf.js from this site; the CDN if that fails
const PDFJS_LOCAL = new URL('../../vendor/pdfjs-4.10.38/', import.meta.url).href;
const PDFJS_BASE = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/';
// Bundled in this repository (scripts/vendor-anthropic-sdk.js), not loaded from a CDN: the user's key passes through it.
const ANTHROPIC_SDK_URL = new URL('../../vendor/anthropic-sdk.js', import.meta.url).href;
// Shared with the transformer datasheet import: the user enters their own key once.
export const KEY_STORAGE = 'electrisim.cableDatasheet.anthropicKey';
export const MODEL_STORAGE = 'electrisim.cableDatasheet.model';
export const USER_LINE_TYPES_STORAGE = 'electrisim.userLineTypes';

export const CLAUDE_MODELS = [
    { id: 'claude-opus-5-5', label: 'Claude Opus 5.5 (most accurate)' },
    { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5' },
    { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5 (cheapest)' },
];

// Rows always shown in the table (missing ones can be typed in), in this order.
const TABLE_KEYS = [
    'type_designation', 'conductor_material', 'insulation_material', 'n_cores', 'cross_section',
    'u0', 'u', 'um', 'r_dc20', 'r_ac', 'max_conductor_temp', 'reactance', 'inductance', 'capacitance',
    'current_ground', 'current_air', 'current_duct', 'rating_conditions', 'screen_r_dc', 'r0', 'x0', 'c0',
    'sc_current_conductor', 'sc_temp', 'conductor_diameter', 'diameter_over_insulation', 'insulation_thickness', 'frequency',
];
const ALWAYS_SHOWN = new Set(['conductor_material', 'insulation_material', 'n_cores', 'cross_section', 'u0', 'u',
    'r_dc20', 'r_ac', 'reactance', 'inductance', 'capacitance', 'current_ground', 'current_air']);
const SELECT_OPTIONS = {
    conductor_material: ['', 'Cu', 'Al'],
    insulation_material: ['', 'XLPE', 'EPR', 'PVC', 'PE', 'Paper'],
};

const LINE_FIELDS = [
    ['name', 'Name'], ['length_km', 'Length (km)'], ['r_ohm_per_km', 'R′ (Ω/km)'], ['x_ohm_per_km', 'X′ (Ω/km)'],
    ['c_nf_per_km', 'C′ (nF/km)'], ['g_us_per_km', 'G′ (µS/km)'], ['max_i_ka', 'Max current (kA)'], ['type', 'Type'],
    ['parallel', 'Parallel'], ['df', 'Derating df'], ['r0_ohm_per_km', 'R0 (Ω/km)'], ['x0_ohm_per_km', 'X0 (Ω/km)'],
    ['c0_nf_per_km', 'C0 (nF/km)'], ['endtemp_degree', 'SC end temp. (°C)'],
];

const STATUS = {
    pass: { icon: '✓', color: '#1e7e34', bg: '#e8f5e9', label: 'Passed' },
    info: { icon: 'i', color: '#1565c0', bg: '#e3f2fd', label: 'Note' },
    warn: { icon: '!', color: '#8a5a00', bg: '#fff4e0', label: 'Review' },
    error: { icon: '✕', color: '#b71c1c', bg: '#fdecea', label: 'Error' },
    missing: { icon: '?', color: '#555', bg: '#f1f3f5', label: 'Missing' },
};
const GROUP_ORDER = ['Units and reference conditions', 'Frequency and connection basis', 'Missing or conflicting values', 'Plausibility'];

let pdfjsPromise = null;
export function loadPdfJs() {
    if (!pdfjsPromise) {
        const from = (base) => import(/* webpackIgnore: true */ base + 'pdf.min.mjs').then((m) => {
            m.GlobalWorkerOptions.workerSrc = base + 'pdf.worker.min.mjs';
            return m;
        });
        pdfjsPromise = from(PDFJS_LOCAL).catch(() => from(PDFJS_BASE)).catch((e) => { pdfjsPromise = null; throw e; });
    }
    return pdfjsPromise;
}

let sdkPromise = null;
function loadAnthropicSdk() {
    if (!sdkPromise) sdkPromise = import(/* webpackIgnore: true */ ANTHROPIC_SDK_URL).catch((e) => { sdkPromise = null; throw e; });
    return sdkPromise;
}

export function bytesToBase64(bytes) {
    let bin = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    return btoa(bin);
}

/** Text items of every page, for buildRows(). */
export async function readPdfText(bytes) {
    const pdfjs = await loadPdfJs();
    const doc = await pdfjs.getDocument({ data: bytes.slice(), isEvalSupported: false }).promise;
    const pages = [];
    for (let p = 1; p <= doc.numPages; p++) {
        const page = await doc.getPage(p);
        const tc = await page.getTextContent();
        pages.push({
            page: p,
            items: tc.items.filter(it => typeof it.str === 'string').map(it => ({
                str: it.str, x: it.transform[4], y: it.transform[5], width: it.width, height: it.height || Math.abs(it.transform[3]) || 8,
            })),
        });
    }
    doc.destroy?.();
    return { numPages: pages.length, pages };
}

function busVoltageOf(cell) {
    if (!cell) return null;
    const style = (typeof cell.getStyle === 'function' ? cell.getStyle() : cell.style) || '';
    if (!/shapeELXXX=Bus\b/.test(style)) return null;
    const v = parseFloat(cell.value?.getAttribute?.('vn_kv'));
    return Number.isFinite(v) ? v : null;
}

function studyFrequency(graph) {
    try {
        const root = graph?.getModel?.().getRoot?.();
        const raw = root?.value?.getAttribute?.('electrisim_study_settings');
        if (!raw) return null;
        const all = JSON.parse(raw);
        const f = Number(all?.loadFlow?.frequency ?? all?.shortCircuit?.frequency ?? all?.optimalPowerFlow?.frequency);
        return f === 50 || f === 60 ? f : null;
    } catch (e) { return null; }
}

function lineCellFrom(graph) {
    const cells = graph?.getSelectionCells?.() || [];
    return cells.find(c => c?.edge && /shapeELXXX=Line\b/.test(c.getStyle?.() || c.style || '')) || null;
}

function readInput(lineDialog, id) {
    const el = lineDialog?.inputs?.get?.(id);
    if (!el) return undefined;
    if (el.type === 'checkbox') return el.checked;
    const n = parseFloat(el.value);
    return el.tagName === 'SELECT' || id === 'name' || Number.isNaN(n) ? el.value : n;
}

/** Saved user cable types (Line Library), restored by lineLibraryDialog.js at start-up. */
export function saveUserLineType(row) {
    let list = [];
    try { list = JSON.parse(localStorage.getItem(USER_LINE_TYPES_STORAGE) || '[]'); } catch (e) { list = []; }
    if (!Array.isArray(list)) list = [];
    list = list.filter(r => r && r.name !== row.name);
    list.push(row);
    localStorage.setItem(USER_LINE_TYPES_STORAGE, JSON.stringify(list));
}

export const DATASHEET_STYLE = `
.esim-cds{font-family:Arial,sans-serif;font-size:13px;color:#222;display:flex;flex-direction:column;height:100%;box-sizing:border-box}
.esim-cds *{box-sizing:border-box}
.esim-cds h3{font-size:14px;margin:0 0 8px;color:#1a2b4a;display:flex;align-items:center;gap:8px}
.esim-cds h3 .step{display:inline-flex;width:22px;height:22px;border-radius:50%;background:#1a2b4a;color:#fff;font-size:12px;align-items:center;justify-content:center;flex:none}
.esim-cds .banner{padding:6px 10px;background:#e3f2fd;border:1px solid #bbdefb;border-radius:4px;font-size:12px;color:#1565c0;margin-bottom:10px}
.esim-cds .cols{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:14px;flex:1 1 auto;min-height:0}
.esim-cds .col{overflow-y:auto;overflow-x:hidden;min-height:0;padding-right:6px;scrollbar-width:thin}
.esim-cds .card{border:1px solid #dfe3e8;border-radius:8px;padding:12px;margin-bottom:12px;background:#fff}
.esim-cds .card.focus{border:2px solid #1f8a70}
.esim-cds .drop{border:2px dashed #9aa5b1;border-radius:8px;padding:16px;text-align:center;color:#555;cursor:pointer;background:#fafbfc}
.esim-cds .drop.over{border-color:#1f8a70;background:#eefaf5}
.esim-cds .muted{color:#6c757d;font-size:12px}
.esim-cds .status-line{margin-top:8px;font-size:12px}
.esim-cds .status-line.err{color:#b71c1c}
.esim-cds table{border-collapse:collapse;width:100%}
.esim-cds th,.esim-cds td{border-bottom:1px solid #eef0f2;padding:4px 5px;text-align:left;vertical-align:top;font-size:12px}
.esim-cds th{background:#f6f8fa;font-weight:600;color:#444;position:sticky;top:0}
.esim-cds td input,.esim-cds td select{width:100%;padding:3px 5px;border:1px solid #ced4da;border-radius:4px;font-size:12px;font-family:inherit}
.esim-cds td input.bad{border-color:#d32f2f;background:#fdecea}
.esim-cds td input.user{border-color:#6f42c1;background:#f5f0ff}
.esim-cds tr.missing td{color:#8a8f94}
.esim-cds .src{color:#555;font-size:11px;word-break:break-word}
.esim-cds .grid2{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px 12px}
.esim-cds .grid2>*{min-width:0}
.esim-cds label.f{display:flex;flex-direction:column;gap:3px;font-size:12px;font-weight:600;color:#444}
.esim-cds label.f input,.esim-cds label.f select{width:100%;max-width:100%;padding:5px 7px;border:1px solid #ced4da;border-radius:4px;font-size:12px;font-weight:400;font-family:inherit}
.esim-cds label.chk{display:flex;gap:6px;align-items:flex-start;font-size:12px;color:#333;font-weight:400}
.esim-cds .seg{display:inline-flex;border:1px solid #ced4da;border-radius:4px;overflow:hidden}
.esim-cds .seg button{border:0;background:#fff;padding:5px 10px;font-size:12px;cursor:pointer}
.esim-cds .seg button.on{background:#1a2b4a;color:#fff}
.esim-cds .chk-group{margin:8px 0 4px;font-weight:600;font-size:12px;color:#1a2b4a}
.esim-cds .chk-item{display:flex;gap:8px;padding:5px 6px;border-radius:5px;margin-bottom:3px}
.esim-cds .chk-item .ic{flex:none;width:18px;height:18px;border-radius:50%;color:#fff;font-size:11px;font-weight:700;display:flex;align-items:center;justify-content:center}
.esim-cds .chk-item .t{font-weight:600;font-size:12px}
.esim-cds .chk-item .d{font-size:11px;color:#444;margin-top:1px}
.esim-cds .summary{padding:8px 10px;border-radius:6px;font-weight:600;margin-bottom:6px}
.esim-cds details{margin-top:10px;border-top:1px solid #eef0f2;padding-top:8px}
.esim-cds summary{cursor:pointer;font-weight:600;color:#1a2b4a;font-size:12px}
.esim-cds textarea{width:100%;min-height:90px;font-family:Consolas,monospace;font-size:11px;padding:6px;border:1px solid #ced4da;border-radius:4px}
.esim-cds .btn{padding:7px 14px;border:none;border-radius:4px;cursor:pointer;font-size:13px;font-weight:500;color:#fff}
.esim-cds .btn:disabled{opacity:.45;cursor:not-allowed}
.esim-cds .btn.sm{padding:5px 10px;font-size:12px}
.esim-cds .footer{display:flex;justify-content:space-between;gap:8px;align-items:center;margin-top:10px;padding-top:10px;border-top:1px solid #e9ecef}
.esim-cds .changed{background:#fff8d6}
.esim-cds .how{color:#555;font-size:11px}
.esim-cds .cat{margin-top:8px;border:1px solid #dfe3e8;border-radius:6px;padding:8px 10px;background:#fbfcfd}
.esim-cds .cat-h{font-weight:600;font-size:12px;color:#1a2b4a;margin-bottom:6px}
.esim-cds .cat-row{display:flex;gap:8px;align-items:flex-start;padding:3px 0}
.esim-cds .cat-row+.cat-row{border-top:1px dashed #e9ecef}
.esim-cds .cat-v{flex:none;width:122px;font-size:12px;font-weight:600;color:#1a2b4a;padding-top:2px}
.esim-cds .cat-v small{display:block;font-weight:400;font-size:10.5px;color:#6c757d}
.esim-cds .cat-v small.fit{color:#1e7e34}
.esim-cds .cat-v small.low{color:#b71c1c}
.esim-cds .chips{display:flex;flex-wrap:wrap;gap:4px}
.esim-cds .chip{border:1px solid #ced4da;background:#fff;border-radius:12px;padding:2px 9px;font-size:11.5px;cursor:pointer;color:#333;font-family:inherit}
.esim-cds .chip:hover{border-color:#1f8a70}
.esim-cds .chip.on{background:#1f8a70;border-color:#1f8a70;color:#fff;font-weight:600}
.esim-cds .cat-row.dim .chip:not(.on){color:#8a8f94}
`;

/** Styles of the datasheet import dialogs (cable and transformer). */
export function ensureDatasheetStyle() {
    if (document.getElementById('esim-cds-style')) return;
    const st = document.createElement('style');
    st.id = 'esim-cds-style';
    st.textContent = DATASHEET_STYLE;
    document.head.appendChild(st);
}

/**
 * Open the importer on top of the Line dialog.
 * lineDialog: the LineDialog instance (its inputs receive the values). cell: the line edge (optional).
 */
export function openCableDatasheetImport({ ui, lineDialog, cell } = {}) {
    ui = ui || window.App?.main?.editor?.editorUi;
    const graph = ui?.editor?.graph;
    const lineCell = cell || lineCellFrom(graph);
    const busVoltagesKv = lineCell ? [busVoltageOf(lineCell.source), busVoltageOf(lineCell.target)] : null;

    const existing = {};
    ['name', 'length_km', 'r0_ohm_per_km', 'x0_ohm_per_km', 'c0_nf_per_km', 'endtemp_degree', 'parallel', 'df',
        'r_ohm_per_km', 'x_ohm_per_km', 'c_nf_per_km', 'g_us_per_km', 'max_i_ka', 'type'].forEach((k) => {
        const val = readInput(lineDialog, k);
        if (val !== undefined && val !== '') existing[k] = val;
    });

    const state = {
        fileName: '',
        bytes: null,
        rowsText: '',
        baseResult: null, // built-in reader, whole document (all cables of a catalogue)
        catalogueIndex: -1,
        sizeHintAuto: true,
        readerResult: null, // built-in reader, the cable in use
        aiResult: null,
        use: 'reader',
        selection: {},
        overrides: {},
        ackErrors: false,
        saveToLibrary: false,
        project: {
            frequencyHz: studyFrequency(graph) || 50,
            lengthKm: Number(existing.length_km) > 0 ? Number(existing.length_km) : 1,
            installation: 'ground',
            manualCurrentA: null,
            df: Number(existing.df) > 0 ? Number(existing.df) : 1,
            parallel: Number(existing.parallel) >= 1 ? Number(existing.parallel) : 1,
            resistanceBasis: '20',
            zeroSequence: 'keep',
            useCableName: false,
            busVoltagesKv,
            existing,
        },
        result: null,
    };

    ensureDatasheetStyle();

    const root = document.createElement('div');
    root.className = 'esim-cds';
    root.innerHTML = `
      <div class="banner"><strong>Import cable datasheet</strong> — Electrisim reads the values, checks them and fills the Line dialog.
        The built-in reader works in your browser; the datasheet is sent nowhere unless you choose an AI reader.
        The checks support your engineering review; they do not prove the real installation is represented correctly.</div>
      <div class="cols">
        <div class="col">
          <div class="card">
            <h3><span class="step">1</span>Datasheet</h3>
            <div class="drop" data-r="drop">Drop a cable datasheet PDF here, or <u>choose a file</u>
              <div class="muted">Product sheets and catalogue tables (one row per cable size) are read in your browser.</div></div>
            <input type="file" accept="application/pdf,.pdf" data-r="file" style="display:none">
            <div class="status-line" data-r="fileStatus"></div>
            <div class="cat" data-r="catalogueBox" style="display:none"></div>
            <details data-r="aiBox">
              <summary>Read with your own AI (scanned PDFs, unusual layouts)</summary>
              <div class="muted" style="margin:6px 0">The AI only reports what is printed and where; Electrisim converts the units and runs the checks.</div>
              <label class="f" style="margin-bottom:6px">Cable to read, if the datasheet lists several
                <input type="text" data-r="sizeHint" placeholder="e.g. 3x240/25 12/20 kV"></label>
              ${aiOptionAHtml()}
              <div style="font-weight:600;font-size:12px;margin:12px 0 4px">Option B — any AI chat you already use (ChatGPT, Claude, Copilot, Gemini…)</div>
              <div class="muted">Copy the prompt, paste it into the chat (attach the PDF if it is scanned), then paste the answer here.</div>
              <div style="display:flex;gap:8px;margin:6px 0"><button class="btn sm" style="background:#495057" data-r="copyPrompt" disabled>Copy prompt</button></div>
              <textarea data-r="pasteBox" placeholder='Paste the JSON answer here, e.g. {"cable": {...}, "parameters": [...], "notes": []}'></textarea>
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
              <label class="f">Cable length (km)<input type="number" min="0" step="0.001" data-r="lengthKm"></label>
              <label class="f">Operating frequency<span class="seg" data-r="freq"><button data-v="50">50 Hz</button><button data-v="60">60 Hz</button></span></label>
              <label class="f">Installation (current rating)<select data-r="installation">
                <option value="ground">In ground</option><option value="air">In air</option><option value="duct">In duct</option><option value="manual">Enter rating</option></select></label>
              <label class="f" data-r="manualWrap" style="display:none">Current rating (A)<input type="number" min="0" step="1" data-r="manualCurrentA"></label>
              <label class="f">Derating factor df (0–1)<input type="number" min="0" max="1" step="0.01" data-r="df"></label>
              <label class="f">Cables in parallel per phase<input type="number" min="1" step="1" data-r="parallel"></label>
              <label class="f">Resistance basis<select data-r="resistanceBasis">
                <option value="20">20 °C (pandapower / IEC 60909 reference)</option><option value="operating">Max. operating temperature (conservative voltage drop)</option></select></label>
              <label class="f">Zero-sequence values (if not in the datasheet)<select data-r="zeroSequence">
                <option value="keep">Keep the line's current values</option><option value="estimate">Rough estimate from the screen</option></select></label>
            </div>
            <label class="chk" style="margin-top:8px"><input type="checkbox" data-r="useCableName"> Name the line after the cable type</label>
            <div class="muted" style="margin-top:6px" data-r="busInfo"></div>
          </div>
          <div class="card focus">
            <h3><span class="step">4</span>Engineering check</h3>
            <div data-r="checks" class="muted">Waiting for a datasheet.</div>
          </div>
          <div class="card">
            <h3><span class="step">5</span>Values for the Line</h3>
            <div data-r="lineValues" class="muted">—</div>
          </div>
        </div>
      </div>
      <div class="footer">
        <div style="display:flex;gap:8px;align-items:center">
          <button class="btn sm" style="background:#495057" data-r="copyReport" disabled>Copy check report</button>
          <label class="chk"><input type="checkbox" data-r="saveLib"> Also save as a Line Library type</label>
        </div>
        <div style="display:flex;gap:8px;align-items:center">
          <label class="chk" data-r="ackWrap" style="display:none;color:#b71c1c"><input type="checkbox" data-r="ack"> Use the values despite the errors</label>
          <button class="btn" style="background:#6c757d" data-r="cancel">Cancel</button>
          <button class="btn" style="background:#1f8a70" data-r="apply" disabled>Fill the Line dialog</button>
        </div>
      </div>`;

    const $ = (r) => root.querySelector(`[data-r="${r}"]`);

    // ------------------------------------------------------------------ project inputs
    $('lengthKm').value = state.project.lengthKm;
    $('df').value = state.project.df;
    $('parallel').value = state.project.parallel;
    const setFreqButtons = () => $('freq').querySelectorAll('button').forEach(b => b.classList.toggle('on', Number(b.dataset.v) === state.project.frequencyHz));
    setFreqButtons();
    $('freq').querySelectorAll('button').forEach(b => b.addEventListener('click', (e) => {
        e.preventDefault();
        state.project.frequencyHz = Number(b.dataset.v);
        setFreqButtons();
        refresh();
    }));
    const bindProject = (r, key, parse = (x) => x) => {
        const el = $(r);
        el.addEventListener(el.tagName === 'SELECT' || el.type === 'checkbox' ? 'change' : 'input', () => {
            state.project[key] = el.type === 'checkbox' ? el.checked : parse(el.value);
            if (key === 'installation') $('manualWrap').style.display = el.value === 'manual' ? '' : 'none';
            refresh();
        });
    };
    bindProject('lengthKm', 'lengthKm', Number);
    bindProject('df', 'df', Number);
    bindProject('parallel', 'parallel', Number);
    bindProject('installation', 'installation');
    bindProject('manualCurrentA', 'manualCurrentA', Number);
    bindProject('resistanceBasis', 'resistanceBasis');
    bindProject('zeroSequence', 'zeroSequence');
    bindProject('useCableName', 'useCableName');
    $('busInfo').textContent = !lineCell
        ? 'The line is not selected on the diagram: its bus voltages are not checked.'
        : `Line ends: ${busVoltagesKv.map((v, i) => `${i ? 'to' : 'from'} bus ${v != null ? v + ' kV' : '(not connected)'}`).join(', ')}.`;

    // ------------------------------------------------------------------ AI settings
    const ai = setupAiOptionA($);
    const updateAiButtons = () => {
        $('runClaude').disabled = !state.bytes || !ai.hasKey();
        $('copyPrompt').disabled = !state.bytes;
    };
    ai.onChange(updateAiButtons);

    // ------------------------------------------------------------------ helpers
    const active = () => (state.use === 'ai' && state.aiResult) ? state.aiResult : state.readerResult;

    /** The extraction with the user's typed values applied. */
    function effective() {
        const base = active();
        if (!base) return null;
        const params = { ...base.params };
        for (const [key, val] of Object.entries(state.overrides)) {
            if (val === '' || val == null) continue;
            const prev = chosen(base, key, state.selection);
            const q = CABLE_PARAMETERS[key].quantity;
            params[key] = [{
                key, value: q === 'text' ? String(val) : Number(val), unit: CANONICAL_UNIT[q], ok: q === 'text' ? true : Number.isFinite(Number(val)),
                rawText: 'entered by you', rawValue: String(val), rawUnit: CANONICAL_UNIT[q], page: null, label: 'entered by you',
                conditions: prev?.conditions ? { ...prev.conditions } : {}, column: 0, columns: 1, source: 'user', factor: 1,
            }];
        }
        const sel = { ...state.selection };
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
            state.baseResult = extractCableParameters(rows);
            const cat = state.baseResult.catalogue;
            state.catalogueIndex = cat ? pickCatalogueEntry(cat, { busKv: maxBusKv(), hintText: lineHint() }) : -1;
            state.readerResult = cat ? applyCatalogueEntry(state.baseResult, state.catalogueIndex) : state.baseResult;
            if (cat && state.sizeHintAuto) $('sizeHint').value = entryHint();
            const n = Object.keys(state.readerResult.params).length;
            if (!rows.length) {
                setStatus('fileStatus', `${file.name}: ${numPages} page(s) but no text layer (scanned PDF?). Use "Read with your own AI" below.`, true);
                $('aiBox').open = true;
            } else if (cat) {
                setStatus('fileStatus', `${file.name}: a catalogue with ${cat.entries.length} cables in ${cat.tables.length} table${cat.tables.length > 1 ? 's' : ''}, read from ${numPages} page(s) by the built-in reader. Nothing left your browser.`);
            } else if (n < 4) {
                setStatus('fileStatus', `${file.name}: only ${n} value(s) recognised. The layout may be a catalogue table: try "Read with your own AI" below, or type the values in the table.`, true);
                $('aiBox').open = true;
            } else {
                setStatus('fileStatus', `${file.name}: ${n} values read from ${numPages} page(s) by the built-in reader. Nothing left your browser.`);
            }
        } catch (e) {
            console.error('Cable datasheet: PDF reading failed', e);
            state.baseResult = state.readerResult = { meta: {}, params: {}, rowsUsed: 0, rowsTotal: 0 };
            state.catalogueIndex = -1;
            setStatus('fileStatus', `Could not read the PDF (${e.message}). You can still use an AI reader or type the values.`, true);
            $('aiBox').open = true;
        }
        renderCatalogue();
        renderValues();
        refresh();
    }

    // ------------------------------------------------------------------ catalogue: pick the cable
    function maxBusKv() {
        const bus = (busVoltagesKv || []).filter(v => Number.isFinite(v) && v > 0);
        return bus.length ? Math.max(...bus) : null;
    }
    function lineHint() {
        return `${existing.name || ''} ${lineCell?.value?.getAttribute?.('name') || ''}`;
    }
    function entryHint() {
        const cat = state.baseResult?.catalogue;
        const e = cat?.entries?.[state.catalogueIndex];
        if (!e) return '';
        const t = cat.tables[e.table];
        return [e.size.raw, t?.voltage?.raw].filter(Boolean).join(' ');
    }
    $('sizeHint').addEventListener('input', () => { state.sizeHintAuto = !$('sizeHint').value.trim(); });

    function renderCatalogue() {
        const box = $('catalogueBox');
        const cat = state.baseResult?.catalogue;
        if (!cat?.entries?.length) { box.style.display = 'none'; box.innerHTML = ''; return; }
        const busKv = maxBusKv();
        const rowsHtml = cat.tables.map((t, ti) => {
            const list = cat.entries.map((e, i) => ({ e, i })).filter(x => x.e.table === ti);
            if (!list.length) return '';
            let fit = '';
            let dim = false;
            if (t.voltage && busKv) {
                const ok = t.voltage.u >= busKv * 0.95 && (t.voltage.um ?? t.voltage.u * 1.1) >= busKv;
                fit = ok ? `<small class="fit">fits the ${busKv} kV bus</small>` : `<small class="low">U below ${busKv} kV</small>`;
                dim = !ok;
            }
            const head = t.voltage ? t.voltage.raw : t.label;
            return `<div class="cat-row${dim ? ' dim' : ''}"><div class="cat-v">${escapeHtml(head)}<small>page ${escapeHtml(t.page)}</small>${fit}</div>
              <div class="chips">${list.map(({ e, i }) => `<button class="chip${i === state.catalogueIndex ? ' on' : ''}" data-entry="${i}">${escapeHtml(e.label)}</button>`).join('')}</div></div>`;
        }).join('');
        box.innerHTML = `<div class="cat-h">Pick your cable: ${cat.entries.length} cables in this catalogue</div>${rowsHtml}`;
        box.style.display = '';
        box.querySelectorAll('[data-entry]').forEach(b => b.addEventListener('click', (e) => {
            e.preventDefault();
            chooseEntry(Number(b.dataset.entry));
        }));
    }

    function chooseEntry(i) {
        state.catalogueIndex = i;
        state.readerResult = applyCatalogueEntry(state.baseResult, i);
        state.use = 'reader';
        state.selection = {};
        state.overrides = {};
        if (state.sizeHintAuto) $('sizeHint').value = entryHint();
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
        const res = parametersFromAiJson(json);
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
        const { provider, apiKey, model } = ai.save();
        $('runClaude').disabled = true;
        setStatus('claudeStatus', `Sending ${state.fileName} to ${model}…`);
        try {
            const json = await readWithAi({ provider, apiKey, model, bytes: state.bytes, fileName: state.fileName, sizeHint: $('sizeHint').value.trim() });
            const n = acceptAiJson(json, `${provider === 'openai' ? 'OpenAI' : 'Claude'} (${model})`);
            setStatus('claudeStatus', `${n} parameters read by ${model}.`);
        } catch (err) {
            console.error('Cable datasheet: AI reading failed', err);
            setStatus('claudeStatus', err.message || String(err), true);
        } finally {
            updateAiButtons();
        }
    });

    $('copyPrompt').addEventListener('click', async (e) => {
        e.preventDefault();
        const prompt = [
            buildAiInstructions({ sizeHint: $('sizeHint').value.trim() }),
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
            const json = parseAiAnswerText($('pasteBox').value);
            const n = acceptAiJson(json, 'AI chat answer');
            setStatus('pasteStatus', `${n} parameters taken from the answer.`);
        } catch (err) {
            setStatus('pasteStatus', `Not usable: ${err.message}`, true);
        }
    });

    // ------------------------------------------------------------------ values table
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
        const keys = TABLE_KEYS.filter(k => ALWAYS_SHOWN.has(k) || (base.params[k] || []).length);
        const rows = keys.map((key) => {
            const def = CABLE_PARAMETERS[key];
            const list = base.params[key] || [];
            const cand = chosen(base, key, state.selection);
            const override = state.overrides[key];
            const shownVal = override !== undefined ? override : (cand ? (typeof cand.value === 'number' ? sig(cand.value, 6) : (cand.value ?? '')) : '');
            let input;
            if (SELECT_OPTIONS[key]) {
                const opts = SELECT_OPTIONS[key].slice();
                if (shownVal && !opts.includes(shownVal)) opts.push(shownVal);
                input = `<select data-k="${key}">${opts.map(o => `<option value="${escapeHtml(o)}"${o === shownVal ? ' selected' : ''}>${o ? escapeHtml(o) : '—'}</option>`).join('')}</select>`;
            } else {
                const cls = override !== undefined ? 'user' : (cand && !cand.ok ? 'bad' : '');
                input = `<input data-k="${key}" class="${cls}" type="${def.quantity === 'text' ? 'text' : 'number'}" step="any" value="${escapeHtml(shownVal)}" placeholder="${cand ? '' : 'not in datasheet'}">`;
            }
            let source;
            if (override !== undefined) source = '<span class="src">entered by you</span>';
            else if (!cand) source = '<span class="src">—</span>';
            else if (list.length > 1) {
                source = `<select data-pick="${key}">${list.map((c, i) => `<option value="${i}"${c === cand ? ' selected' : ''}>${escapeHtml(`${typeof c.value === 'number' ? sig(c.value, 5) : c.value} ${c.unit || ''} — p. ${c.page ?? '?'} ${describeConditions(c.conditions) || (c.columns > 1 ? `column ${c.column + 1}` : '')}`.trim())}</option>`).join('')}</select>`;
            } else if (cand.table) {
                // catalogue cell: the printed column header and the value in the row of the cable
                source = `<span class="src">p. ${escapeHtml(cand.page ?? '?')} · ${escapeHtml(cand.label)}: <b>${escapeHtml(cand.rawText)}</b>${cand.ok ? '' : ` <b style="color:#b71c1c">(${escapeHtml(cand.reason)})</b>`}</span>`;
            } else {
                source = `<span class="src">p. ${escapeHtml(cand.page ?? '?')}: ${escapeHtml(cand.rawText)}${cand.ok ? '' : ` <b style="color:#b71c1c">(${escapeHtml(cand.reason)})</b>`}</span>`;
            }
            const cond = cand && override === undefined ? describeConditions(cand.conditions) : '';
            return `<tr class="${cand || override !== undefined ? '' : 'missing'}"><td title="${escapeHtml(cand?.label || '')}">${escapeHtml(def.label)}</td><td style="width:120px">${input}</td><td style="width:44px">${escapeHtml(CANONICAL_UNIT[def.quantity])}</td><td>${source}</td><td class="src" style="width:110px">${escapeHtml(cond)}</td></tr>`;
        }).join('');
        box.classList.remove('muted');
        box.innerHTML = `
          ${meta.type ? `<div style="font-weight:600;margin-bottom:4px">${escapeHtml(meta.type)}${meta.manufacturer ? ' — ' + escapeHtml(meta.manufacturer) : ''}</div>` : ''}
          ${meta.sizeNote ? `<div class="muted">${escapeHtml(meta.sizeNote)}</div>` : ''}
          ${notes.length ? `<div class="muted">AI notes: ${notes.map(escapeHtml).join(' · ')}</div>` : ''}
          <table><thead><tr><th>Parameter</th><th>Value</th><th>Unit</th><th>Source</th><th>Conditions</th></tr></thead><tbody>${rows}</tbody></table>
          <div class="muted" style="margin-top:6px">Values are shown in Electrisim units. Type a value to correct or add it; purple = entered by you.</div>`;
        box.querySelectorAll('[data-k]').forEach((el) => {
            el.addEventListener(el.tagName === 'SELECT' ? 'change' : 'input', () => {
                const key = el.dataset.k;
                const cand = chosen(active(), key, state.selection);
                const orig = cand ? String(typeof cand.value === 'number' ? sig(cand.value, 6) : cand.value) : '';
                if (el.value === orig) delete state.overrides[key];
                else state.overrides[key] = el.value;
                el.classList.toggle('user', key in state.overrides && el.tagName !== 'SELECT');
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

    // ------------------------------------------------------------------ checks and line values
    function refresh() {
        const eff = effective();
        if (!eff) return;
        state.result = evaluateCable(eff.extracted, state.project, eff.selection);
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

        const rows = LINE_FIELDS.filter(([k]) => res.values[k] !== undefined).map(([k, label]) => {
            const cur = existing[k];
            const nv = res.values[k];
            const changed = cur === undefined || String(cur) !== String(nv);
            return `<tr class="${changed ? 'changed' : ''}"><td>${escapeHtml(label)}</td><td>${escapeHtml(cur ?? '')}</td><td><b>${escapeHtml(nv)}</b></td><td class="how">${escapeHtml(res.derivations[k] || '')}</td></tr>`;
        }).join('');
        $('lineValues').classList.remove('muted');
        $('lineValues').innerHTML = `<table><thead><tr><th>Field</th><th>Now</th><th>New</th><th>How</th></tr></thead><tbody>${rows}</tbody></table>
          <div class="muted" style="margin-top:6px">Highlighted rows change. After filling, check the Line dialog and press Apply there.</div>`;

        $('ackWrap').style.display = res.blocking ? '' : 'none';
        if (!res.blocking) { state.ackErrors = false; $('ack').checked = false; }
        $('apply').disabled = res.blocking && !state.ackErrors;
        $('apply').textContent = res.blocking ? 'Fill the Line dialog anyway' : 'Fill the Line dialog';
        $('copyReport').disabled = false;
    }

    $('ack').addEventListener('change', () => { state.ackErrors = $('ack').checked; refresh(); });
    $('saveLib').addEventListener('change', () => { state.saveToLibrary = $('saveLib').checked; });

    $('copyReport').addEventListener('click', async (e) => {
        e.preventDefault();
        const eff = effective();
        if (!eff || !state.result) return;
        const text = formatCheckReport({ fileName: state.fileName, extracted: eff.extracted, project: state.project, result: state.result, selection: eff.selection });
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
        if (!state.project.useCableName) delete vals.name;
        const changedInputs = [];
        Object.entries(vals).forEach(([k, val]) => {
            const el = lineDialog?.inputs?.get?.(k);
            if (!el || val === undefined || val === null) return;
            if (el.type === 'checkbox') el.checked = Boolean(val);
            else el.value = String(val);
            changedInputs.push(el);
        });
        changedInputs.forEach((el) => {
            el.style.transition = 'background-color 0.6s';
            el.style.backgroundColor = '#fff3b0';
            setTimeout(() => { el.style.backgroundColor = '#ffffff'; }, 2500);
        });
        if (state.saveToLibrary) {
            const meta = active()?.meta || {};
            // A library type holds what the datasheet says: values kept from this line are not part of it.
            const fromSheet = (k) => (/^Kept/.test(res.derivations[k] || '') ? 0 : (vals[k] ?? 0));
            const row = {
                name: vals.name || `${meta.type || state.fileName.replace(/\.pdf$/i, '')}`.trim() || 'Imported cable',
                r_ohm_per_km: vals.r_ohm_per_km, x_ohm_per_km: vals.x_ohm_per_km, c_nf_per_km: vals.c_nf_per_km,
                g_us_per_km: vals.g_us_per_km ?? 0, max_i_ka: vals.max_i_ka ?? 0, type: 'cs',
                r0_ohm_per_km: fromSheet('r0_ohm_per_km'), x0_ohm_per_km: fromSheet('x0_ohm_per_km'), c0_nf_per_km: fromSheet('c0_nf_per_km'),
                endtemp_degree: /^Not derivable/.test(res.derivations.endtemp_degree || '') ? 250 : (vals.endtemp_degree ?? 250),
            };
            if (state.project.frequencyHz !== 50) row.name += ` (${state.project.frequencyHz} Hz)`;
            try {
                saveUserLineType(row);
                import('../lineLibraryDialog.js?v=d739e1cd00').then((m) => {
                    const lib = m.rowDefsLineLibrary;
                    if (Array.isArray(lib)) {
                        const i = lib.findIndex(r => r.name === row.name);
                        if (i >= 0) lib[i] = row; else lib.push(row);
                    }
                }).catch(() => { /* library module not loaded: restored at next start */ });
            } catch (err) {
                console.warn('Could not save the cable type to the Line Library', err);
            }
        }
        console.log('Cable datasheet import applied to the Line dialog:', vals);
        close();
    });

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
    // Warm up pdf.js while the user picks a file.
    loadPdfJs().catch(() => { /* reported when a file is read */ });
    return { root, state };
}

const PROVIDER_LABELS = { anthropic: 'Claude (Anthropic API key)', openai: 'OpenAI / ChatGPT models (OpenAI API key)' };

/** "Option A" of the AI box, shared by the cable and transformer datasheet imports. */
export function aiOptionAHtml() {
    return `<div style="font-weight:600;font-size:12px;margin:8px 0 4px">Option A — your own AI API key (Claude or OpenAI)</div>
              <div class="grid2">
                <label class="f" style="grid-column:1/-1">AI provider<select data-r="aiProvider">${Object.entries(PROVIDER_LABELS).map(([k, v]) => `<option value="${k}">${escapeHtml(v)}</option>`).join('')}</select></label>
                <label class="f" data-ai="anthropic">Anthropic API key<input type="password" data-r="apiKey" placeholder="sk-ant-…" autocomplete="off"></label>
                <label class="f" data-ai="anthropic">Model<select data-r="model">${CLAUDE_MODELS.map(m => `<option value="${m.id}">${escapeHtml(m.label)}</option>`).join('')}</select></label>
                <label class="f" data-ai="openai">OpenAI API key<input type="password" data-r="openaiKey" placeholder="sk-…" autocomplete="off"></label>
                <label class="f" data-ai="openai">Model<input type="text" data-r="openaiModel" list="eds-openai-models" autocomplete="off" spellcheck="false">
                  <datalist id="eds-openai-models">${OPENAI_MODELS.map(m => `<option value="${m.id}">${escapeHtml(m.label)}</option>`).join('')}</datalist></label>
              </div>
              <label class="chk" style="margin-top:6px"><input type="checkbox" data-r="rememberKey"> Remember the key in this browser (stored locally, never sent to Electrisim)</label>
              <div style="display:flex;gap:8px;align-items:center;margin-top:6px">
                <button class="btn sm" style="background:#6f42c1;white-space:nowrap;flex:none" data-r="runClaude" disabled>Read with Claude</button>
                <span class="muted" data-ai="anthropic">The PDF goes from your browser straight to Anthropic, billed to your API account (typically a few cents).</span>
                <span class="muted" data-ai="openai">The PDF goes from your browser straight to OpenAI, billed to your API account. A ChatGPT Plus or Pro subscription does not include API use: create the key and add credit at platform.openai.com.</span>
              </div>
              <div class="status-line" data-r="claudeStatus"></div>`;
}

/** Wire "Option A": saved keys/models/provider, provider switch. $ looks up data-r elements. */
export function setupAiOptionA($) {
    const root = $('aiProvider').closest('details') || document;
    const listeners = [];
    const provider = () => ($('aiProvider').value === 'openai' ? 'openai' : 'anthropic');
    const show = () => {
        for (const n of root.querySelectorAll('[data-ai]')) n.style.display = n.getAttribute('data-ai') === provider() ? '' : 'none';
        $('runClaude').textContent = provider() === 'openai' ? 'Read with OpenAI' : 'Read with Claude';
        listeners.forEach(f => f());
    };
    try {
        const savedKey = localStorage.getItem(KEY_STORAGE);
        if (savedKey) $('apiKey').value = savedKey;
        const savedModel = localStorage.getItem(MODEL_STORAGE);
        if (savedModel && CLAUDE_MODELS.some(m => m.id === savedModel)) $('model').value = savedModel;
    } catch (e) { /* storage unavailable */ }
    const savedOpenAi = readOpenAiKey();
    if (savedOpenAi) $('openaiKey').value = savedOpenAi;
    $('openaiModel').value = readOpenAiModel();
    $('rememberKey').checked = !!($('apiKey').value || savedOpenAi);
    $('aiProvider').value = readProvider();
    $('aiProvider').addEventListener('change', () => { storeProvider(provider()); show(); });
    for (const k of ['apiKey', 'openaiKey', 'openaiModel']) $(k).addEventListener('input', () => listeners.forEach(f => f()));
    show();
    const keyInput = () => (provider() === 'openai' ? $('openaiKey') : $('apiKey'));
    return {
        onChange(f) { listeners.push(f); f(); },
        hasKey: () => !!keyInput().value.trim() && (provider() === 'anthropic' || !!cleanModelId($('openaiModel').value)),
        /** Store the settings (key only with Remember) and return what to send. */
        save() {
            const p = provider();
            const remember = $('rememberKey').checked;
            const apiKey = keyInput().value.trim();
            let model;
            if (p === 'openai') {
                model = cleanModelId($('openaiModel').value) || readOpenAiModel();
                storeOpenAiKey(apiKey, remember);
                storeOpenAiModel(model);
            } else {
                model = $('model').value;
                try {
                    if (remember && apiKey) localStorage.setItem(KEY_STORAGE, apiKey); else localStorage.removeItem(KEY_STORAGE);
                    localStorage.setItem(MODEL_STORAGE, model);
                } catch (e) { /* storage unavailable */ }
            }
            storeProvider(p);
            return { provider: p, apiKey, model };
        },
    };
}

/** Send a datasheet PDF to the chosen provider and return the JSON object of the schema. */
export async function askAiForJson({ provider = 'anthropic', fileName, fetchImpl, ...args }) {
    if (provider !== 'openai') return askClaudeForJson(args);
    if (!args.bytes?.length) throw new Error('Load a datasheet PDF first.');
    const text = await askOpenAiForJsonText({ ...args, pdfBase64: bytesToBase64(args.bytes), filename: fileName, fetchImpl });
    try {
        return JSON.parse(text);
    } catch (e) {
        return parseAiAnswerText(text);
    }
}

/**
 * Read a cable datasheet PDF with the user's own AI key (Claude or OpenAI), from the browser.
 * Returns the JSON object described by AI_RESULT_SCHEMA.
 */
export async function readWithAi({ provider, apiKey, model, bytes, fileName, sizeHint = '', fetchImpl }) {
    return askAiForJson({
        provider, fileName, fetchImpl, apiKey, model, bytes,
        system: buildAiInstructions({ sizeHint }),
        schema: AI_RESULT_SCHEMA,
        userText: 'Report the parameters of the cable in this datasheet.',
        cutOffHint: 'Enter the cable size to read and try again.',
    });
}

/**
 * Send a datasheet PDF to Claude with the user's own API key (from the browser) and return the
 * JSON object of the given schema. Shared by the cable and transformer datasheet imports.
 */
export async function askClaudeForJson({ apiKey, model, bytes, system, schema, userText, cutOffHint = '' }) {
    if (!apiKey) throw new Error('Enter your Anthropic API key.');
    if (!bytes?.length) throw new Error('Load a datasheet PDF first.');
    let Anthropic;
    try {
        Anthropic = (await loadAnthropicSdk()).default;
    } catch (e) {
        throw new Error(`Could not load the Anthropic SDK (${e.message}). Check the internet connection.`);
    }
    const client = new Anthropic({ apiKey, baseURL: 'https://api.anthropic.com', dangerouslyAllowBrowser: true });
    const request = {
        model,
        max_tokens: 16000,
        system,
        output_config: { effort: 'medium', format: { type: 'json_schema', schema } },
        messages: [{
            role: 'user',
            content: [
                { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: bytesToBase64(bytes) } },
                { type: 'text', text: userText },
            ],
        }],
    };
    let response;
    try {
        // Opus and Sonnet: if a safety classifier declines, the API re-runs the request on a fallback model.
        response = model === 'claude-haiku-5-5'
            ? await client.messages.create(request)
            : await client.beta.messages.create({ ...request, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' });
    } catch (e) {
        if (e instanceof Anthropic.AuthenticationError) throw new Error('The API key was not accepted (401). Check the key in the Claude Console.');
        if (e instanceof Anthropic.PermissionDeniedError) throw new Error(`The key has no access to ${model} (403).`);
        if (e instanceof Anthropic.RateLimitError) throw new Error('Rate limit reached (429). Wait a moment and try again.');
        if (e instanceof Anthropic.BadRequestError) throw new Error(`Request rejected (400): ${e.message}`);
        if (e instanceof Anthropic.APIConnectionError) throw new Error('Could not reach the Anthropic API. Check the internet connection.');
        if (e instanceof Anthropic.APIError) throw new Error(`Anthropic API error ${e.status ?? ''}: ${e.message}`);
        throw e;
    }
    if (response.stop_reason === 'refusal') throw new Error('The model declined to read this document.');
    if (response.stop_reason === 'max_tokens') throw new Error(`The answer was cut off (too many parameters). ${cutOffHint}`.trim());
    const text = (response.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
    try {
        return JSON.parse(text);
    } catch (e) {
        return parseAiAnswerText(text);
    }
}

if (typeof window !== 'undefined') window.openCableDatasheetImport = openCableDatasheetImport;
