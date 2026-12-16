// aiAgentPanel.js - the AI Agent chat panel (toolbar "AI Agent", Edit > AI Agent).
//
// The user types what they want in plain words; Claude (with the user's own Anthropic API key,
// as in the datasheet import) or an OpenAI model (with the user's own OpenAI API key) reads and
// edits the diagram through the tools in graphEditor.js.
// Every tool call shows as a step in the chat; deletions can wait for the user's approval; one
// click undoes everything a request changed.

import { escapeHtml } from '../utils/htmlEscape.js?v=6ff35c4836';
import {
    CLAUDE_MODELS, loadAnthropicSdk, readStoredKey, storeKey, readStoredModel, storeModel,
    describeApiError, estimateCost, createClient,
} from '../utils/claudeApi.js?v=17424b8267';
import { AgentSession } from './agentLoop.js?v=bf4f86a254';
import { DiagramEditor, describeSelection } from './graphEditor.js?v=152e3be77e';
import { MUTATING_TOOLS } from './agentTools.js?v=88381201ae';
import {
    OPENAI_MODELS, createOpenAiClient, describeOpenAiError, readOpenAiKey, storeOpenAiKey,
    readOpenAiModel, storeOpenAiModel, cleanModelId, currentModelId, listOpenAiModels, pickOpenAiModel,
} from './openaiClient.js?v=d1a5d20bfa';

const PANEL_ID = 'electrisim-ai-agent';
const STYLE_ID = 'electrisim-ai-agent-style';
const AGENT_MODEL_STORAGE = 'electrisim.aiAgent.model';
const CONFIRM_DELETE_STORAGE = 'electrisim.aiAgent.confirmDelete';
const PROVIDER_STORAGE = 'electrisim.aiAgent.provider';
const PROVIDERS = { anthropic: 'Anthropic (Claude)', openai: 'OpenAI (ChatGPT models)' };
const PURPLE = '#6f42c1';

const EXAMPLES = [
    'Build a 110/20 kV substation: External Grid on 110 kV, a 40 MVA transformer and three 20 kV cable feeders of 3 km, each with a 4 MW load at power factor 0.95.',
    'Connect a 10 MW PV plant (Static Generator) to the 20 kV busbar through a 5 km cable.',
    'Check the network for connection problems and fix what you can.',
    'Set all loads to power factor 0.95 without changing their active power.',
];

const STYLE = `
#${PANEL_ID}{position:fixed;z-index:10003;top:96px;right:24px;width:400px;height:min(640px,calc(100vh - 140px));min-width:320px;min-height:320px;
  display:flex;flex-direction:column;box-sizing:border-box;background:#fff;color:#0f172a;border:1px solid #d0d7de;border-radius:10px;
  box-shadow:0 10px 30px rgba(15,23,42,.18);font:13px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;resize:both;overflow:hidden;}
#${PANEL_ID} *{box-sizing:border-box;}
#${PANEL_ID} [hidden]{display:none !important;}
#${PANEL_ID} .eai-head{display:flex;align-items:center;gap:8px;padding:8px 10px;background:${PURPLE};color:#fff;cursor:move;user-select:none;}
#${PANEL_ID} .eai-title{font-weight:600;flex:1;}
#${PANEL_ID} .eai-head button{all:unset;cursor:pointer;color:#fff;padding:2px 6px;border-radius:5px;font-size:12px;}
#${PANEL_ID} .eai-head button:hover{background:rgba(255,255,255,.18);}
#${PANEL_ID} .eai-settings{padding:10px 12px;border-bottom:1px solid #e5e7eb;background:#faf8ff;display:flex;flex-direction:column;gap:7px;}
#${PANEL_ID} .eai-settings label{display:flex;flex-direction:column;gap:3px;font-size:12px;color:#334155;}
#${PANEL_ID} .eai-settings label.eai-check{flex-direction:row;align-items:center;gap:6px;}
#${PANEL_ID} .eai-settings input[type=password],#${PANEL_ID} .eai-settings input[type=text],#${PANEL_ID} .eai-settings select{padding:5px 7px;border:1px solid #cbd5e1;border-radius:6px;font:inherit;}
#${PANEL_ID} .eai-note{font-size:11px;color:#64748b;}
#${PANEL_ID} .eai-log{flex:1;overflow-y:auto;padding:10px 12px;display:flex;flex-direction:column;gap:8px;}
#${PANEL_ID} .eai-user{align-self:flex-end;max-width:88%;background:#efe9fb;border-radius:10px 10px 2px 10px;padding:6px 9px;white-space:pre-wrap;word-break:break-word;}
#${PANEL_ID} .eai-text{max-width:100%;word-break:break-word;}
#${PANEL_ID} .eai-text p{margin:0 0 6px;}
#${PANEL_ID} .eai-text ul,#${PANEL_ID} .eai-text ol{margin:0 0 6px;padding-left:18px;}
#${PANEL_ID} .eai-text code{background:#f1f5f9;padding:0 3px;border-radius:3px;font-size:12px;}
#${PANEL_ID} .eai-progress{color:#64748b;font-style:italic;font-size:12px;}
#${PANEL_ID} .eai-step{font-size:12px;border-left:3px solid #cbd5e1;padding:2px 0 2px 7px;color:#334155;}
#${PANEL_ID} .eai-step.ok{border-color:#22c55e;}
#${PANEL_ID} .eai-step.err{border-color:#ef4444;}
#${PANEL_ID} .eai-step.run{border-color:${PURPLE};}
#${PANEL_ID} .eai-step .eai-step-line{display:flex;gap:6px;align-items:baseline;cursor:pointer;}
#${PANEL_ID} .eai-step .eai-step-label{flex:1;}
#${PANEL_ID} .eai-step .eai-step-err{color:#b91c1c;}
#${PANEL_ID} .eai-step a{color:${PURPLE};cursor:pointer;text-decoration:underline;white-space:nowrap;}
#${PANEL_ID} .eai-step pre{margin:4px 0 0;max-height:180px;overflow:auto;background:#f8fafc;border:1px solid #e2e8f0;border-radius:5px;padding:5px;font-size:11px;white-space:pre-wrap;word-break:break-all;}
#${PANEL_ID} .eai-error{color:#b91c1c;background:#fdecea;border-radius:6px;padding:6px 8px;}
#${PANEL_ID} .eai-notice{color:#8a5a00;font-size:12px;}
#${PANEL_ID} .eai-approve{border:1px solid #f59e0b;background:#fffbeb;border-radius:8px;padding:8px;display:flex;flex-direction:column;gap:6px;}
#${PANEL_ID} .eai-approve ul{margin:0;padding-left:18px;max-height:140px;overflow:auto;}
#${PANEL_ID} .eai-row{display:flex;gap:6px;flex-wrap:wrap;}
#${PANEL_ID} .eai-btn{border:1px solid #cbd5e1;background:#fff;border-radius:6px;padding:4px 10px;font:inherit;font-size:12px;cursor:pointer;color:#0f172a;}
#${PANEL_ID} .eai-btn:hover{background:#f8fafc;}
#${PANEL_ID} .eai-btn.primary{background:${PURPLE};border-color:${PURPLE};color:#fff;}
#${PANEL_ID} .eai-btn.primary:hover{background:#5a32a3;}
#${PANEL_ID} .eai-btn.danger{background:#dc2626;border-color:#dc2626;color:#fff;}
#${PANEL_ID} .eai-btn:disabled{opacity:.5;cursor:default;}
#${PANEL_ID} .eai-examples{display:flex;flex-direction:column;gap:6px;}
#${PANEL_ID} .eai-example{all:unset;cursor:pointer;border:1px solid #e2e8f0;border-radius:8px;padding:6px 8px;font-size:12px;color:#334155;}
#${PANEL_ID} .eai-example:hover{border-color:${PURPLE};background:#faf8ff;}
#${PANEL_ID} .eai-foot{border-top:1px solid #e5e7eb;padding:8px 10px;display:flex;flex-direction:column;gap:6px;}
#${PANEL_ID} textarea{width:100%;min-height:56px;max-height:160px;resize:vertical;padding:6px 8px;border:1px solid #cbd5e1;border-radius:7px;font:inherit;}
#${PANEL_ID} .eai-status{font-size:11px;color:#64748b;display:flex;gap:8px;align-items:center;}
#${PANEL_ID} .eai-status span{flex:1;}
#${PANEL_ID} .eai-after{display:flex;gap:6px;align-items:center;font-size:12px;color:#334155;}
`;

/* ------------------------------------------------------------------ small helpers */

function el(tag, attrs = {}, html = null) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
        if (k === 'class') e.className = v;
        else if (k === 'text') e.textContent = v;
        else e.setAttribute(k, v);
    }
    if (html != null) e.innerHTML = html;
    return e;
}

function ensureStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const s = document.createElement('style');
    s.id = STYLE_ID;
    s.textContent = STYLE;
    document.head.appendChild(s);
}

/** A small, safe subset of Markdown: paragraphs, - / 1. lists, **bold**, `code`. */
export function renderMarkdown(text) {
    const inline = s => escapeHtml(s)
        .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
        .replace(/`([^`]+)`/g, '<code>$1</code>');
    const out = [];
    let list = null;
    const close = () => { if (list) { out.push(`</${list}>`); list = null; } };
    for (const raw of String(text || '').split('\n')) {
        const line = raw.trimEnd();
        const ul = /^\s*[-*•]\s+(.*)$/.exec(line);
        const ol = /^\s*\d+[.)]\s+(.*)$/.exec(line);
        if (ul || ol) {
            const want = ul ? 'ul' : 'ol';
            if (list !== want) { close(); out.push(`<${want}>`); list = want; }
            out.push(`<li>${inline((ul || ol)[1])}</li>`);
            continue;
        }
        close();
        if (!line.trim()) continue;
        const h = /^#{1,6}\s+(.*)$/.exec(line);
        out.push(`<p>${h ? `<b>${inline(h[1])}</b>` : inline(line)}</p>`);
    }
    close();
    return out.join('');
}

function short(v, n = 40) {
    const s = String(v ?? '');
    return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}

function list(arr, n = 3, nm = x => x) {
    const a = (arr || []).map(x => `"${short(nm(x), 28)}"`);
    return a.length > n ? `${a.slice(0, n).join(', ')} +${a.length - n}` : a.join(', ');
}

/** One line for a tool call, in the user's terms (nm turns an element id into its name). */
export function describeToolCall(name, input = {}, nm = x => x) {
    switch (name) {
        case 'get_network': {
            const f = [input.type, input.name_contains && `"${input.name_contains}"`, input.vn_kv != null && `${input.vn_kv} kV`].filter(Boolean);
            return f.length ? `Read the diagram (${f.join(', ')})` : 'Read the diagram';
        }
        case 'get_elements': return `Read ${list(input.elements, 3, nm)}`;
        case 'describe_element_type': return `Look up ${input.type} parameters`;
        case 'search_library': return `Search the ${String(input.library || '').replace(/_/g, ' ')} library${input.query ? ` for "${short(input.query)}"` : ''}`;
        case 'add_bus': return `Add busbar "${short(input.name)}" (${input.vn_kv} kV${input.dc ? ' DC' : ''})`;
        case 'add_element': {
            const to = ['bus', 'hv_bus', 'mv_bus', 'lv_bus', 'from_bus', 'to_bus'].map(k => input[k]).filter(Boolean).map(nm);
            return `Add ${input.type}${input.name ? ` "${short(input.name)}"` : ''}${to.length ? ` → ${to.map(t => short(t, 24)).join(' / ')}` : ''}`;
        }
        case 'add_line': return `Add line ${short(nm(input.from_bus), 24)} – ${short(nm(input.to_bus), 24)}, ${input.length_km} km${input.library_type ? `, ${short(input.library_type, 30)}` : ''}`;
        case 'connect': return `Connect ${short(nm(input.element), 24)} ${input.terminal} → ${short(nm(input.bus), 24)}`;
        case 'set_parameters': {
            const keys = Object.keys(input.parameters || {});
            const what = [input.library_type && `type ${short(input.library_type, 24)}`, ...keys.slice(0, 4)].filter(Boolean).join(', ');
            return `Set ${what}${keys.length > 4 ? '…' : ''} on ${list(input.elements, 3, nm)}`;
        }
        case 'delete_elements': return `Delete ${list(input.elements, 3, nm)}`;
        case 'move_elements': return `Move ${list((input.moves || []).map(m => m.element), 3, nm)}`;
        case 'check_network': return 'Check the network';
        case 'focus_elements': return `Show ${list(input.elements, 3, nm)}`;
        default: return name;
    }
}

function resultNote(name, result) {
    if (!result) return '';
    if (result.error) return '';
    if (name === 'check_network') {
        return result.errors || result.warnings ? `${result.errors} error(s), ${result.warnings} warning(s)` : 'no problems';
    }
    if (name === 'get_network' && result.totals) {
        return `${result.totals.buses} busbars, ${result.totals.lines} lines, ${result.totals.elements} elements`;
    }
    if (name === 'search_library') return `${(result.matches || []).length} found`;
    if (result.warnings?.length) return `⚠ ${result.warnings.join(' ')}`;
    return '';
}

/** Ids a step can show on the diagram. */
function idsOfResult(name, input, result) {
    if (!result || result.error) return [];
    if (result.id) return [result.id];
    if (name === 'set_parameters') return (result.changes || []).map(c => c.id);
    if (name === 'move_elements') return (result.moved || []).map(m => m.id);
    if (name === 'check_network') return (result.issues || []).map(i => i.element).filter(Boolean);
    return [];
}

/* ------------------------------------------------------------------ the panel */

class AiAgentPanel {
    constructor(ui) {
        this.ui = ui;
        this.graph = ui.editor.graph;
        this.session = null;
        this.abort = null;
        this.outsideChanges = 0;
        this.agentEditing = false;
        this.hadTurn = false;
        this.pendingApproval = null;
        this.build();
        this.listenToModel();
    }

    /* ----------------------------------------------------------- DOM */

    build() {
        ensureStyle();
        const root = el('div', { id: PANEL_ID, role: 'dialog', 'aria-label': 'AI Agent' });
        root.innerHTML = `
            <div class="eai-head">
                <span class="eai-title">AI Agent</span>
                <button type="button" data-act="new" title="Start a new chat">New chat</button>
                <button type="button" data-act="settings" title="API key and model">Settings</button>
                <button type="button" data-act="close" title="Close (the chat is kept)">✕</button>
            </div>
            <div class="eai-settings" hidden>
                <label>AI provider
                    <select data-k="provider">${Object.entries(PROVIDERS).map(([k, v]) => `<option value="${k}">${escapeHtml(v)}</option>`).join('')}</select>
                </label>
                <label data-p="anthropic">Anthropic API key
                    <input type="password" data-k="key" placeholder="sk-ant-…" autocomplete="off" spellcheck="false">
                </label>
                <label data-p="openai">OpenAI API key
                    <input type="password" data-k="openaiKey" placeholder="sk-…" autocomplete="off" spellcheck="false">
                </label>
                <label class="eai-check"><input type="checkbox" data-k="remember"> Remember the key in this browser (stored locally, never sent to Electrisim; leave unticked on a shared computer)</label>
                <label data-p="anthropic">Model
                    <select data-k="model">${CLAUDE_MODELS.map(m => `<option value="${m.id}">${escapeHtml(m.label)}</option>`).join('')}</select>
                </label>
                <label data-p="openai">Model (any model your key can use)
                    <input type="text" data-k="openaiModel" list="eai-openai-models" autocomplete="off" spellcheck="false">
                    <datalist id="eai-openai-models">${OPENAI_MODELS.map(m => `<option value="${m.id}">${escapeHtml(m.label)}</option>`).join('')}</datalist>
                </label>
                <div class="eai-row" data-p="openai" style="align-items:center"><button type="button" class="eai-btn" data-act="loadModels">Load models from my key</button><span class="eai-note" data-k="modelsNote"></span></div>
                <label class="eai-check"><input type="checkbox" data-k="confirm"> Ask me before the agent deletes anything</label>
                <div class="eai-note" data-p="anthropic">The agent uses your own Claude API key, like the datasheet import. Your requests and the diagram data the agent reads go from this browser straight to Anthropic and are billed to your Anthropic account.</div>
                <div class="eai-note" data-p="openai">The agent uses your own OpenAI API key, created at platform.openai.com &gt; API keys. A ChatGPT Plus or Pro subscription does not include API use: the API is billed separately to your OpenAI account. Your requests and the diagram data the agent reads go from this browser straight to OpenAI.</div>
                <div class="eai-note">Text inside a diagram from someone else can try to steer the agent, so check its steps on shared files. Every change can be undone (Edit &gt; Undo, or "Undo these changes" below).</div>
                <div class="eai-row"><button type="button" class="eai-btn primary" data-act="save">Done</button></div>
            </div>
            <div class="eai-log" aria-live="polite"></div>
            <div class="eai-foot">
                <div class="eai-after" hidden></div>
                <textarea placeholder="Tell the agent what to build or change…  (Enter to send, Shift+Enter for a new line)"></textarea>
                <div class="eai-status">
                    <span></span>
                    <button type="button" class="eai-btn primary" data-act="send">Send</button>
                </div>
            </div>`;
        document.body.appendChild(root);
        this.root = root;
        this.logEl = root.querySelector('.eai-log');
        this.settingsEl = root.querySelector('.eai-settings');
        this.input = root.querySelector('textarea');
        this.statusEl = root.querySelector('.eai-status span');
        this.sendBtn = root.querySelector('[data-act=send]');
        this.afterEl = root.querySelector('.eai-after');
        this.keyInput = root.querySelector('[data-k=key]');
        this.rememberInput = root.querySelector('[data-k=remember]');
        this.modelSelect = root.querySelector('[data-k=model]');
        this.confirmInput = root.querySelector('[data-k=confirm]');
        this.providerSelect = root.querySelector('[data-k=provider]');
        this.openaiKeyInput = root.querySelector('[data-k=openaiKey]');
        this.openaiModelInput = root.querySelector('[data-k=openaiModel]');

        const stored = readStoredKey();
        const storedOpenAi = readOpenAiKey();
        this.keyInput.value = stored;
        this.openaiKeyInput.value = storedOpenAi;
        this.rememberInput.checked = !!(stored || storedOpenAi);
        this.modelSelect.value = readStoredModel(AGENT_MODEL_STORAGE);
        this.openaiModelInput.value = readOpenAiModel();
        let provider = 'anthropic';
        try { provider = localStorage.getItem(PROVIDER_STORAGE) === 'openai' ? 'openai' : 'anthropic'; } catch (e) { /* default */ }
        this.providerSelect.value = provider;
        this.showProvider();
        let confirmDelete = true;
        try { confirmDelete = localStorage.getItem(CONFIRM_DELETE_STORAGE) !== 'false'; } catch (e) { /* default */ }
        this.confirmInput.checked = confirmDelete;

        // Keys typed in the panel must not reach draw.io's shortcuts (Delete, Ctrl+A, arrows...).
        for (const type of ['keydown', 'keyup', 'keypress']) root.addEventListener(type, e => e.stopPropagation());

        root.addEventListener('click', (e) => {
            const act = e.target.closest('[data-act]')?.getAttribute('data-act');
            if (!act) return;
            if (act === 'close') this.hide();
            else if (act === 'settings') this.toggleSettings();
            else if (act === 'save') this.saveSettings();
            else if (act === 'loadModels') this.loadOpenAiModels();
            else if (act === 'new') this.newChat();
            else if (act === 'send') (this.abort ? this.stop() : this.send());
        });
        this.input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
                e.preventDefault();
                if (!this.abort) this.send();
            }
        });
        this.modelSelect.addEventListener('change', () => storeModel(this.modelSelect.value, AGENT_MODEL_STORAGE));
        this.providerSelect.addEventListener('change', () => {
            try { localStorage.setItem(PROVIDER_STORAGE, this.provider); } catch (e) { /* ignore */ }
            this.showProvider();
        });
        this.confirmInput.addEventListener('change', () => {
            try { localStorage.setItem(CONFIRM_DELETE_STORAGE, this.confirmInput.checked ? 'true' : 'false'); } catch (e) { /* ignore */ }
        });
        this.makeDraggable(root.querySelector('.eai-head'));
        this.showWelcome();
        if (!this.activeKeyInput.value) this.toggleSettings(true);
        this.updateStatus();
    }

    makeDraggable(handle) {
        let start = null;
        handle.addEventListener('pointerdown', (e) => {
            if (e.target.closest('button')) return;
            const r = this.root.getBoundingClientRect();
            start = { x: e.clientX, y: e.clientY, left: r.left, top: r.top };
            handle.setPointerCapture(e.pointerId);
        });
        handle.addEventListener('pointermove', (e) => {
            if (!start) return;
            const left = Math.max(0, Math.min(window.innerWidth - 120, start.left + e.clientX - start.x));
            const top = Math.max(0, Math.min(window.innerHeight - 40, start.top + e.clientY - start.y));
            Object.assign(this.root.style, { left: `${left}px`, top: `${top}px`, right: 'auto' });
        });
        const end = () => { start = null; };
        handle.addEventListener('pointerup', end);
        handle.addEventListener('pointercancel', end);
    }

    get provider() {
        return this.providerSelect.value === 'openai' ? 'openai' : 'anthropic';
    }

    get activeKeyInput() {
        return this.provider === 'openai' ? this.openaiKeyInput : this.keyInput;
    }

    /** The model id for the chosen provider. */
    get model() {
        return this.provider === 'openai' ? (currentModelId(this.openaiModelInput.value) || readOpenAiModel()) : this.modelSelect.value;
    }

    /**
     * Ask OpenAI which models the key can use, offer them in the model field and move a model the
     * key cannot use (or a retired one) to one it can. Returns the list (empty if it failed).
     */
    async loadOpenAiModels() {
        const note = this.settingsEl.querySelector('[data-k=modelsNote]');
        const key = this.openaiKeyInput.value.trim();
        if (!key) { note.textContent = 'Enter your OpenAI API key first.'; return []; }
        note.textContent = 'Asking OpenAI…';
        let ids;
        try {
            ids = await listOpenAiModels(key);
        } catch (e) {
            note.textContent = describeOpenAiError(e, this.model);
            return [];
        }
        if (!ids.length) { note.textContent = 'OpenAI listed no text models for this key.'; return []; }
        const labels = new Map(OPENAI_MODELS.map(m => [m.id, m.label]));
        const dl = this.root.querySelector('#eai-openai-models');
        dl.innerHTML = ids.map(id => `<option value="${escapeHtml(id)}">${escapeHtml(labels.get(id) || id)}</option>`).join('');
        const before = this.model;
        const chosen = pickOpenAiModel(ids, before);
        this.openaiModelInput.value = chosen;
        storeOpenAiModel(chosen);
        note.textContent = `${ids.length} model(s) available to your key${chosen !== before ? `; switched to ${chosen}` : ''}.`;
        return ids;
    }

    /** Show the settings rows of the chosen provider only. */
    showProvider() {
        for (const n of this.settingsEl.querySelectorAll('[data-p]')) n.hidden = n.getAttribute('data-p') !== this.provider;
        this.updateStatus?.();
    }

    toggleSettings(force) {
        const show = force ?? this.settingsEl.hidden;
        this.settingsEl.hidden = !show;
        if (show) setTimeout(() => (this.activeKeyInput.value ? this.providerSelect : this.activeKeyInput).focus(), 0);
    }

    saveSettings() {
        storeKey(this.keyInput.value.trim(), this.rememberInput.checked);
        storeOpenAiKey(this.openaiKeyInput.value.trim(), this.rememberInput.checked);
        storeModel(this.modelSelect.value, AGENT_MODEL_STORAGE);
        const typed = currentModelId(this.openaiModelInput.value);
        this.openaiModelInput.value = typed || readOpenAiModel();
        storeOpenAiModel(this.openaiModelInput.value);
        try { localStorage.setItem(PROVIDER_STORAGE, this.provider); } catch (e) { /* ignore */ }
        this.toggleSettings(false);
        this.input.focus();
    }

    show() {
        this.root.style.display = 'flex';
        setTimeout(() => this.input.focus(), 0);
    }

    hide() {
        this.root.style.display = 'none';
    }

    get visible() {
        return this.root.style.display !== 'none';
    }

    scrollDown() {
        this.logEl.scrollTop = this.logEl.scrollHeight;
    }

    add(node) {
        this.logEl.appendChild(node);
        this.scrollDown();
        return node;
    }

    showWelcome() {
        const box = el('div', { class: 'eai-examples' });
        box.appendChild(el('div', { class: 'eai-note' }, 'Describe a change in plain words. The agent reads the diagram, places and connects elements and sets their parameters. For example:'));
        for (const ex of EXAMPLES) {
            const b = el('button', { type: 'button', class: 'eai-example', text: ex });
            b.addEventListener('click', () => { this.input.value = ex; this.input.focus(); });
            box.appendChild(b);
        }
        this.welcome = this.add(box);
    }

    newChat() {
        if (this.abort) return;
        this.session = null;
        this.hadTurn = false;
        this.outsideChanges = 0;
        this.undoneLast = false;
        this.logEl.innerHTML = '';
        this.afterEl.hidden = true;
        this.showWelcome();
        this.updateStatus();
        this.input.focus();
    }

    updateStatus(extra = '') {
        const s = this.session;
        let t = '';
        if (s && (s.usage.input_tokens || s.usage.output_tokens)) {
            const u = s.usage;
            const tokensIn = u.input_tokens + u.cache_read_input_tokens + u.cache_creation_input_tokens;
            const tokens = `${Math.round(tokensIn / 1000)}k tokens in, ${Math.round(u.output_tokens / 1000)}k out`;
            // Claude prices are known; for OpenAI the token count is shown (prices vary by model).
            t = s.provider === 'openai' ? `${tokens} this chat` : `≈ $${estimateCost(s.model, u).toFixed(3)} this chat · ${tokens}`;
        }
        this.statusEl.textContent = [extra, t].filter(Boolean).join(' · ');
        this.sendBtn.textContent = this.abort ? 'Stop' : 'Send';
        this.sendBtn.classList.toggle('danger', !!this.abort);
        this.sendBtn.classList.toggle('primary', !this.abort);
    }

    /* ----------------------------------------------------------- diagram changes outside the agent */

    listenToModel() {
        this.onModelChange = () => { if (!this.agentEditing) this.outsideChanges += 1; };
        this.graph.getModel().addListener(mxEvent.CHANGE, this.onModelChange);
    }

    contextNote() {
        const parts = [];
        if (this.undoneLast) {
            parts.push('The user undid all changes of your previous request; the diagram is back to how it was before that request.');
        }
        if (this.hadTurn && this.outsideChanges > 0) {
            parts.push('The diagram was edited outside this chat since your last turn (by the user or a study run); call get_network again before relying on earlier ids or values.');
        }
        const sel = describeSelection(this.graph);
        if (sel.length) parts.push(`Selected on the diagram: ${sel.join(', ')}.`);
        return parts.join('\n');
    }

    /* ----------------------------------------------------------- running a request */

    async makeClient() {
        if (this.provider === 'openai') {
            const apiKey = this.openaiKeyInput.value.trim();
            if (!apiKey) {
                this.toggleSettings(true);
                throw new Error('Enter your OpenAI API key in Settings first (platform.openai.com > API keys).');
            }
            if (!cleanModelId(this.openaiModelInput.value)) {
                this.toggleSettings(true);
                throw new Error('Enter an OpenAI model name in Settings, for example gpt-5.');
            }
            return { Anthropic: null, client: createOpenAiClient(apiKey), provider: 'openai' };
        }
        const apiKey = this.keyInput.value.trim();
        if (!apiKey) {
            this.toggleSettings(true);
            throw new Error('Enter your Anthropic API key in Settings first.');
        }
        let mod;
        try {
            mod = await loadAnthropicSdk();
        } catch (e) {
            throw new Error(`Could not load the Anthropic SDK (${e.message}). Check the internet connection.`);
        }
        const Anthropic = mod.default;
        return { Anthropic, client: createClient(Anthropic, apiKey), provider: 'anthropic' };
    }

    async send() {
        const text = this.input.value.trim();
        if (!text || this.abort) return;
        let sdk;
        try {
            sdk = await this.makeClient();
        } catch (e) {
            this.add(el('div', { class: 'eai-error', text: e.message }));
            return;
        }
        if (!this.settingsEl.hidden) this.saveSettings(); // key typed, Send pressed without "Done"
        if (this.welcome) { this.welcome.remove(); this.welcome = null; }
        this.input.value = '';
        this.add(el('div', { class: 'eai-user', text }));
        this.afterEl.hidden = true;

        const model = this.model;
        if (!this.session) {
            this.session = new AgentSession({
                client: sdk.client,
                Anthropic: sdk.Anthropic,
                model,
                executeTool: (name, input, ctx) => this.executeTool(name, input, ctx),
                onEvent: ev => this.onEvent(ev),
            });
        } else {
            this.session.client = sdk.client;
            this.session.Anthropic = sdk.Anthropic;
            this.session.model = model;
        }
        this.session.provider = sdk.provider;
        this.Anthropic = sdk.Anthropic;

        const undo = this.ui.editor.undoManager;
        const startIndex = undo ? undo.indexOfNextAdd : 0;
        this.changed = new Set();
        this.editor = new DiagramEditor(this.ui, {
            confirmDelete: this.confirmInput.checked ? (items, reason) => this.askApproval(items, reason) : null,
        });
        const context = this.contextNote();
        this.outsideChanges = 0;
        this.undoneLast = false;
        this.abort = new AbortController();
        this.blocks = new Map();
        this.updateStatus('Working…');
        let outcome = null;
        try {
            outcome = await this.session.send(text, { context, signal: this.abort.signal });
        } catch (e) {
            const msg = sdk.provider === 'openai' ? describeOpenAiError(e, model) : describeApiError(e, this.Anthropic, model);
            this.add(el('div', { class: 'eai-error', text: msg }));
            if (sdk.provider === 'openai' && (e?.status === 404 || e?.status === 403)) {
                // The model is not available to this key: offer one that is.
                const ids = await this.loadOpenAiModels();
                if (ids.length && this.model !== model) {
                    this.add(el('div', { class: 'eai-notice', text: `Your key can use ${ids.slice(0, 6).join(', ')}${ids.length > 6 ? '…' : ''}. The model is now ${this.model} (Settings); send your request again.` }));
                }
            }
        } finally {
            this.cancelApproval();
            this.abort = null;
            this.hadTurn = true;
            this.outsideChanges = 0;
        }
        if (outcome?.stopReason === 'stopped') this.add(el('div', { class: 'eai-notice', text: 'Stopped. Changes made so far stay on the diagram.' }));
        const endIndex = undo ? undo.indexOfNextAdd : 0;
        this.offerUndo(startIndex, endIndex);
        this.updateStatus();
    }

    stop() {
        if (this.abort) this.abort.abort();
        this.cancelApproval();
    }

    async executeTool(name, input, ctx) {
        this.agentEditing = MUTATING_TOOLS.has(name) || name === 'focus_elements';
        try {
            const result = await this.editor.run(name, input, ctx);
            if (MUTATING_TOOLS.has(name) && !result?.error) this.changed.add(name);
            return result;
        } finally {
            this.agentEditing = false;
        }
    }

    offerUndo(startIndex, endIndex) {
        const steps = endIndex - startIndex;
        this.afterEl.innerHTML = '';
        if (steps <= 0) { this.afterEl.hidden = true; return; }
        const label = el('span', { text: `${steps} change${steps === 1 ? '' : 's'} on the diagram.` });
        const show = el('button', { type: 'button', class: 'eai-btn', text: 'Show' });
        const undoBtn = el('button', { type: 'button', class: 'eai-btn', text: 'Undo these changes' });
        show.addEventListener('click', () => {
            const cells = this.editor?.touchedCells() || [];
            if (cells.length) {
                this.graph.setSelectionCells(cells);
                try { this.graph.scrollCellToVisible(cells[0], true); } catch (e) { /* view only */ }
            }
        });
        undoBtn.addEventListener('click', () => {
            const um = this.ui.editor.undoManager;
            if (!um || um.indexOfNextAdd !== endIndex) {
                label.textContent = 'The diagram changed after this request; use Edit > Undo step by step.';
                undoBtn.disabled = true;
                return;
            }
            this.agentEditing = true;
            try {
                while (um.indexOfNextAdd > startIndex && um.canUndo()) um.undo();
            } finally {
                this.agentEditing = false;
            }
            this.undoneLast = true; // the agent's picture of the diagram is now out of date
            label.textContent = 'Undone.';
            undoBtn.disabled = true;
            show.disabled = true;
            this.add(el('div', { class: 'eai-notice', text: 'The changes of the last request were undone.' }));
        });
        this.afterEl.append(label, show, undoBtn);
        this.afterEl.hidden = false;
    }

    /* ----------------------------------------------------------- deletion approval */

    askApproval(items, reason) {
        return new Promise((resolve) => {
            const card = el('div', { class: 'eai-approve' });
            card.innerHTML = `<b>Delete ${items.length} item${items.length === 1 ? '' : 's'}?</b>${reason ? `<div>${escapeHtml(reason)}</div>` : ''}
                <ul>${items.map(i => `<li>${escapeHtml(i)}</li>`).join('')}</ul>`;
            const row = el('div', { class: 'eai-row' });
            const yes = el('button', { type: 'button', class: 'eai-btn danger', text: 'Delete' });
            const no = el('button', { type: 'button', class: 'eai-btn', text: 'Keep them' });
            row.append(yes, no);
            card.appendChild(row);
            const done = (ok) => {
                if (!this.pendingApproval) return;
                this.pendingApproval = null;
                yes.disabled = true;
                no.disabled = true;
                card.appendChild(el('div', { class: 'eai-note', text: ok ? 'Approved.' : 'Declined.' }));
                resolve(ok);
            };
            yes.addEventListener('click', () => done(true));
            no.addEventListener('click', () => done(false));
            this.pendingApproval = { done };
            this.add(card);
            this.updateStatus('Waiting for your approval…');
        });
    }

    cancelApproval() {
        if (this.pendingApproval) this.pendingApproval.done(false);
    }

    /* ----------------------------------------------------------- loop events */

    onEvent(ev) {
        switch (ev.type) {
            case 'text_delta': {
                let b = this.blocks.get(`t${ev.index}`);
                if (!b) {
                    b = { node: this.add(el('div', { class: 'eai-text' })), text: '' };
                    this.blocks.set(`t${ev.index}`, b);
                }
                b.text += ev.text;
                b.node.innerHTML = renderMarkdown(b.text);
                this.scrollDown();
                break;
            }
            case 'progress_delta': {
                let b = this.blocks.get(`p${ev.index}`);
                if (!b) {
                    b = { node: this.add(el('div', { class: 'eai-progress' })), text: '' };
                    this.blocks.set(`p${ev.index}`, b);
                }
                b.text += ev.text;
                b.node.textContent = b.text;
                this.scrollDown();
                break;
            }
            case 'assistant': {
                // Blocks that arrived without streamed deltas (or not as expected) are shown now.
                const streamedText = [...this.blocks.keys()].some(k => k.startsWith('t'));
                const streamedProgress = [...this.blocks.keys()].some(k => k.startsWith('p'));
                for (const b of ev.content || []) {
                    if (b.type === 'text' && !streamedText && b.text) {
                        this.add(el('div', { class: 'eai-text' }, renderMarkdown(b.text)));
                    } else if (b.type === 'thinking' && !streamedProgress && b.thinking) {
                        this.add(el('div', { class: 'eai-progress', text: b.thinking }));
                    }
                }
                this.blocks = new Map();
                break;
            }
            case 'tool_pending':
                this.updateStatus(`Preparing: ${ev.name.replace(/_/g, ' ')}…`);
                break;
            case 'tool_start':
                this.startStep(ev);
                this.updateStatus('Working…');
                break;
            case 'tool_end':
                this.endStep(ev);
                break;
            case 'usage':
                this.updateStatus(this.abort ? 'Working…' : '');
                break;
            case 'fallback':
                this.add(el('div', { class: 'eai-notice', text: `Continued on ${ev.to || 'another model'}.` }));
                break;
            case 'notice':
                this.add(el('div', { class: 'eai-notice', text: ev.text }));
                break;
            case 'error':
                this.add(el('div', { class: 'eai-error', text: ev.text }));
                break;
            default:
                break;
        }
    }

    startStep(ev) {
        const step = el('div', { class: 'eai-step run' });
        step.innerHTML = `<div class="eai-step-line"><span class="eai-step-label">${escapeHtml(describeToolCall(ev.name, ev.input, ref => this.refName(ref)))}</span></div>`;
        this.steps = this.steps || new Map();
        this.steps.set(ev.id, step);
        this.add(step);
    }

    /** Name of the element an id refers to (the id itself when it has none). */
    refName(ref) {
        const c = ref != null ? this.graph.getModel().getCell(String(ref)) : null;
        const n = c?.value?.getAttribute?.('name');
        return n || ref;
    }

    endStep(ev) {
        const step = this.steps?.get(ev.id) || this.add(el('div', { class: 'eai-step' }));
        const r = ev.result || {};
        step.classList.remove('run');
        step.classList.add(r.error ? 'err' : 'ok');
        const line = step.querySelector('.eai-step-line') || step;
        const note = r.error ? r.error : resultNote(ev.name, r);
        if (note) {
            const n = el('div', { class: r.error ? 'eai-step-err' : 'eai-note', text: note });
            step.appendChild(n);
        }
        const ids = idsOfResult(ev.name, ev.input, r).filter(id => this.graph.getModel().getCell(id));
        if (ids.length) {
            const a = el('a', { text: 'show', title: 'Select on the diagram' });
            a.addEventListener('click', (e) => {
                e.stopPropagation();
                const cells = ids.map(id => this.graph.getModel().getCell(id)).filter(Boolean);
                if (!cells.length) return;
                this.graph.setSelectionCells(cells);
                try { this.graph.scrollCellToVisible(cells[0], true); } catch (err) { /* view only */ }
            });
            line.appendChild(a);
        }
        line.addEventListener('click', () => {
            let pre = step.querySelector('pre');
            if (pre) { pre.remove(); return; }
            pre = el('pre', { text: `input: ${JSON.stringify(ev.input, null, 1)}\n\nresult: ${JSON.stringify(r, null, 1)}` });
            step.appendChild(pre);
        });
        this.scrollDown();
    }
}

let panel = null;

/** Open or close the AI Agent panel (the chat is kept while the page is open). */
export function toggleAiAgentPanel(ui) {
    if (!panel || !document.body.contains(panel.root)) {
        panel = new AiAgentPanel(ui);
        panel.show();
        return panel;
    }
    if (panel.visible) panel.hide();
    else panel.show();
    return panel;
}

export function openAiAgentPanel(ui) {
    if (!panel || !document.body.contains(panel.root)) panel = new AiAgentPanel(ui);
    panel.show();
    return panel;
}

if (typeof window !== 'undefined') window.toggleAiAgentPanel = toggleAiAgentPanel;
