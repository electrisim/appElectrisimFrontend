// openaiClient.js - the AI Agent with the user's own OpenAI API key (ChatGPT models).
//
// The agent loop (agentLoop.js) talks to an Anthropic-style client: messages.stream(body) yields
// content_block_* events and finalMessage() returns { content, stop_reason, usage }. This module
// gives the same interface on top of OpenAI's Responses API (the GPT-6 models need it for tool
// calls), so the loop, the tools, the input checks and the approval for deletions are shared by
// both providers.
//
// Requests are stateless (store: false): every call sends the whole conversation. OpenAI's own
// output items (with encrypted reasoning) are kept in the history in an "openai_output" block and
// sent back unchanged, as OpenAI asks for tool-calling reasoning models.
//
// The key stays in the user's browser; requests go straight from the browser to api.openai.com
// (fixed here, never taken from settings or the page) and are billed to the user's OpenAI account.
// A ChatGPT Plus / Pro subscription does not include API use: the key comes from
// platform.openai.com with its own billing.

export const OPENAI_BASE_URL = 'https://api.openai.com/v1';
export const OPENAI_API_URL = `${OPENAI_BASE_URL}/responses`;
export const OPENAI_MODELS_URL = `${OPENAI_BASE_URL}/models`;
export const OPENAI_KEY_STORAGE = 'electrisim.aiAgent.openaiKey';
export const OPENAI_MODEL_STORAGE = 'electrisim.aiAgent.openaiModel';

/** Suggestions only: the model field accepts any model id the user's key can use. */
export const OPENAI_MODELS = [
    { id: 'gpt-6.2-sol', label: 'GPT-6.2 Sol (recommended)' },
    { id: 'gpt-6.3-astra', label: 'GPT-6.3 Astra (most capable)' },
    { id: 'gpt-6.1-terra', label: 'GPT-6.1 Terra (faster)' },
    { id: 'gpt-6-luna', label: 'GPT-6 Luna (cheapest)' },
];
export const DEFAULT_OPENAI_MODEL = OPENAI_MODELS[0].id;

/** Models OpenAI has shut down -> OpenAI's named replacement (a stored choice is moved on). */
export const RETIRED_OPENAI_MODELS = {
    'gpt-5': 'gpt-6.2-sol',
    'gpt-5-2025-08-07': 'gpt-6.2-sol',
    'gpt-5-mini': 'gpt-6.1-terra',
    'gpt-5-mini-2025-08-07': 'gpt-6.1-terra',
    'gpt-5-nano': 'gpt-6-luna',
    'gpt-5-pro': 'gpt-6.3-astra',
    'o3': 'gpt-6.2-sol',
    'o3-pro': 'gpt-6.3-astra',
    'o4-mini': 'gpt-6.1-terra',
    'gpt-4.1-nano': 'gpt-6-luna',
};

/** An HTTP error from the OpenAI API (status, OpenAI error code). */
export class OpenAIApiError extends Error {
    constructor(status, message, code = null) {
        super(message);
        this.name = 'OpenAIApiError';
        this.status = status;
        this.code = code;
    }
}

function blocksOf(content) {
    if (Array.isArray(content)) return content;
    return content == null ? [] : [{ type: 'text', text: String(content) }];
}

function resultText(content) {
    if (typeof content === 'string') return content;
    return blocksOf(content).map(b => (b?.type === 'text' ? b.text : JSON.stringify(b))).join('\n');
}

/**
 * Anthropic-style history -> Responses API input items. An assistant turn that came from OpenAI
 * is sent back as OpenAI's own output items; otherwise text -> assistant message, tool_use ->
 * function_call. Claude's thinking blocks are dropped. tool_result -> function_call_output.
 */
export function toResponsesInput(system, messages) {
    const out = [];
    if (system) out.push({ role: 'developer', content: String(system) });
    for (const m of messages || []) {
        const blocks = blocksOf(m.content);
        if (m.role === 'assistant') {
            const native = blocks.find(b => b?.type === 'openai_output' && Array.isArray(b.items));
            if (native) {
                out.push(...native.items);
                continue;
            }
            const text = blocks.filter(b => b?.type === 'text').map(b => b.text).join('\n');
            if (text) out.push({ role: 'assistant', content: text });
            for (const b of blocks.filter(x => x?.type === 'tool_use')) {
                out.push({ type: 'function_call', call_id: b.id, name: b.name, arguments: JSON.stringify(b.input ?? {}) });
            }
        } else {
            for (const b of blocks.filter(x => x?.type === 'tool_result')) {
                out.push({ type: 'function_call_output', call_id: b.tool_use_id, output: resultText(b.content) });
            }
            const text = blocks.filter(b => b?.type === 'text').map(b => b.text).join('\n\n');
            if (text) out.push({ role: 'user', content: [{ type: 'input_text', text }] });
        }
    }
    return out;
}

/** Anthropic tool definitions -> Responses API function tools. */
export function toResponsesTools(tools) {
    return (tools || []).map(t => ({
        type: 'function',
        name: t.name,
        description: t.description || '',
        parameters: t.input_schema || { type: 'object', properties: {} },
        strict: false,
    }));
}

/** The Responses API request for an Anthropic-style body (Claude-only fields are left out). */
export function toResponsesRequest(body) {
    const req = {
        model: body.model,
        input: toResponsesInput(body.system, body.messages),
        store: false,
        include: ['reasoning.encrypted_content'],
    };
    const tools = toResponsesTools(body.tools);
    if (tools.length) {
        req.tools = tools;
        req.tool_choice = 'auto';
    }
    if (body.max_tokens) req.max_output_tokens = body.max_tokens;
    return req;
}

function usageOf(u) {
    if (!u) return { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 };
    const cached = Number(u.input_tokens_details?.cached_tokens) || 0;
    return {
        input_tokens: Math.max(0, (Number(u.input_tokens) || 0) - cached),
        output_tokens: Number(u.output_tokens) || 0,
        cache_read_input_tokens: cached,
        cache_creation_input_tokens: 0,
    };
}

async function errorFromResponse(res) {
    let message = `HTTP ${res.status}`;
    let code = null;
    try {
        const j = await res.json();
        if (j?.error?.message) message = j.error.message;
        code = j?.error?.code || j?.error?.type || null;
    } catch (e) { /* not JSON */ }
    return new OpenAIApiError(res.status, message, code);
}

/** A Responses API answer -> the Anthropic-style final message the agent loop expects. */
export function fromResponsesOutput(json, model) {
    if (json?.status === 'failed') {
        throw new OpenAIApiError(500, json?.error?.message || 'The OpenAI request failed.', json?.error?.code || null);
    }
    const items = Array.isArray(json?.output) ? json.output : [];
    const content = [];
    let refusal = '';
    let calls = 0;
    for (const it of items) {
        if (it?.type === 'message') {
            const text = (it.content || []).filter(c => c?.type === 'output_text').map(c => c.text || '').join('');
            refusal += (it.content || []).filter(c => c?.type === 'refusal').map(c => c.refusal || '').join('');
            if (text) content.push({ type: 'text', text });
        } else if (it?.type === 'function_call') {
            calls++;
            let input = {};
            const args = String(it.arguments || '').trim();
            if (args) {
                try { input = JSON.parse(args); } catch (e) {
                    if (json?.status !== 'incomplete') throw new Error(`The arguments of tool call ${it.name} were not valid JSON.`);
                }
            }
            content.push({ type: 'tool_use', id: it.call_id || it.id, name: it.name, input });
        }
    }
    let stop = 'end_turn';
    if (json?.status === 'incomplete') {
        stop = json?.incomplete_details?.reason === 'content_filter' ? 'refusal' : 'max_tokens';
    } else if (refusal && !calls) {
        stop = 'refusal';
        if (!content.length) content.push({ type: 'text', text: refusal });
    } else if (calls) {
        stop = 'tool_use';
    }
    // OpenAI's own items go back unchanged on the next call (reasoning stays with its tool calls).
    content.push({ type: 'openai_output', items });
    return { role: 'assistant', model: json?.model || model, content, stop_reason: stop, usage: usageOf(json?.usage) };
}

/**
 * One model call with the same shape as the Anthropic SDK's MessageStream: iterate for
 * content_block_* events, then finalMessage(). The request itself is not streamed; the events
 * are produced from the answer.
 */
function openAiStream(apiKey, body, { signal } = {}, fetchImpl) {
    let final = null;
    let failure = null;
    const run = async function* () {
        let res;
        try {
            res = await fetchImpl(OPENAI_API_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
                body: JSON.stringify(toResponsesRequest(body)),
                signal,
            });
        } catch (e) {
            if (e?.name === 'AbortError') throw e;
            throw new OpenAIApiError(0, 'Could not reach the OpenAI API. Check the internet connection.');
        }
        if (!res.ok) throw await errorFromResponse(res);
        const json = await res.json();
        final = fromResponsesOutput(json, body.model);
        let i = 0;
        for (const b of final.content) {
            if (b.type === 'text') {
                yield { type: 'content_block_start', index: i, content_block: { type: 'text', text: '' } };
                yield { type: 'content_block_delta', index: i, delta: { type: 'text_delta', text: b.text } };
                yield { type: 'content_block_stop', index: i };
            } else if (b.type === 'tool_use') {
                yield { type: 'content_block_start', index: i, content_block: { type: 'tool_use', id: b.id, name: b.name, input: {} } };
                yield { type: 'content_block_stop', index: i };
            }
            i++;
        }
    };
    let iterated = false;
    return {
        async *[Symbol.asyncIterator]() {
            iterated = true;
            try {
                yield* run();
            } catch (e) {
                failure = e;
                throw e;
            }
        },
        async finalMessage() {
            if (!iterated) { for await (const ev of this) { /* drain */ } }
            if (failure) throw failure;
            return final;
        },
    };
}

/** A client with the interface agentLoop.js uses (messages.stream / beta.messages.stream). */
export function createOpenAiClient(apiKey, { fetchImpl } = {}) {
    const f = fetchImpl || ((...a) => fetch(...a));
    const api = { stream: (body, opts) => openAiStream(apiKey, body, opts, f) };
    return { messages: api, beta: { messages: api }, provider: 'openai' };
}

/** Ids that are not text/chat models (embeddings, speech, images, moderation...). */
const NOT_CHAT = /(embed|whisper|tts|dall-e|image|audio|realtime|transcribe|moderation|search|davinci|babbage|computer-use|sora)/i;

/**
 * The text models the key can use (GET /v1/models), newest first; retired ones and models with a
 * shutdown date in the past are left out.
 */
export async function listOpenAiModels(apiKey, { fetchImpl, now = Date.now() } = {}) {
    const f = fetchImpl || ((...a) => fetch(...a));
    let res;
    try {
        res = await f(OPENAI_MODELS_URL, { headers: { Authorization: `Bearer ${apiKey}` } });
    } catch (e) {
        throw new OpenAIApiError(0, 'Could not reach the OpenAI API. Check the internet connection.');
    }
    if (!res.ok) throw await errorFromResponse(res);
    const j = await res.json();
    return (Array.isArray(j?.data) ? j.data : [])
        .filter(m => typeof m?.id === 'string' && /^(gpt|o\d|chatgpt)/i.test(m.id) && !NOT_CHAT.test(m.id))
        .filter(m => !RETIRED_OPENAI_MODELS[m.id])
        .filter(m => !m.shutdown_date || Date.parse(m.shutdown_date) > now)
        .sort((a, b) => (Number(b.created) || 0) - (Number(a.created) || 0))
        .map(m => m.id);
}

/** The model to use from a list the key can use: the current one, else our suggestions, else the newest. */
export function pickOpenAiModel(available, current = '') {
    if (!available?.length) return current || DEFAULT_OPENAI_MODEL;
    if (current && available.includes(current)) return current;
    return OPENAI_MODELS.map(m => m.id).find(id => available.includes(id)) || available[0];
}

/** A readable message for an OpenAI error (OpenAI's own text included where it helps). */
export function describeOpenAiError(e, model) {
    if (!e) return 'Unknown error.';
    if (e.name === 'AbortError') return 'Stopped.';
    if (e instanceof OpenAIApiError || e?.name === 'OpenAIApiError') {
        const own = e.message && !/^HTTP \d+$/.test(e.message) ? ` OpenAI says: "${String(e.message).slice(0, 300)}"` : '';
        if (e.status === 0) return e.message;
        if (e.status === 401) return 'The OpenAI API key was not accepted (401). Check the key at platform.openai.com.';
        if (e.status === 403) return `The key has no access to ${model} (403).${own}`;
        if (e.status === 404) return `Model "${model}" is not available to your key (404).${own} Choose another model in Settings.`;
        if (e.status === 429) {
            return e.code === 'insufficient_quota'
                ? 'Your OpenAI account has no API credit (429). Add billing at platform.openai.com; a ChatGPT Plus subscription does not include API use.'
                : 'Rate limit reached (429). Wait a moment and try again.';
        }
        if (e.status === 400) return `Request rejected (400): ${e.message}`;
        if (e.status >= 500) return `OpenAI is having problems right now. Try again in a minute.${own}`;
        return `OpenAI API error ${e.status}: ${e.message}`;
    }
    return e.message || String(e);
}

function read(key, fallback = '') {
    try { return localStorage.getItem(key) || fallback; } catch (e) { return fallback; }
}

export function readOpenAiKey() { return read(OPENAI_KEY_STORAGE); }

export function storeOpenAiKey(key, remember) {
    try {
        if (remember && key) localStorage.setItem(OPENAI_KEY_STORAGE, key);
        else localStorage.removeItem(OPENAI_KEY_STORAGE);
    } catch (e) { /* private mode */ }
}

/** A model id as typed by the user: letters, digits and . _ : - only. */
export function cleanModelId(id) {
    const s = String(id || '').trim();
    return /^[A-Za-z0-9._:-]{1,80}$/.test(s) ? s : '';
}

/** A retired model id is moved on to OpenAI's replacement. */
export function currentModelId(id) {
    const m = cleanModelId(id);
    return RETIRED_OPENAI_MODELS[m] || m;
}

export function readOpenAiModel() { return currentModelId(read(OPENAI_MODEL_STORAGE)) || DEFAULT_OPENAI_MODEL; }

export function storeOpenAiModel(model) {
    const m = cleanModelId(model);
    try { if (m) localStorage.setItem(OPENAI_MODEL_STORAGE, m); } catch (e) { /* private mode */ }
}

/** The provider the user chose last (AI Agent and datasheet imports): 'anthropic' or 'openai'. */
export const PROVIDER_STORAGE = 'electrisim.aiAgent.provider';

export function readProvider() {
    return read(PROVIDER_STORAGE) === 'openai' ? 'openai' : 'anthropic';
}

export function storeProvider(provider) {
    try { localStorage.setItem(PROVIDER_STORAGE, provider === 'openai' ? 'openai' : 'anthropic'); } catch (e) { /* private mode */ }
}

/**
 * Datasheet imports: send a PDF (base64) to an OpenAI model with the user's own key and return
 * the answer text, asked for as JSON of the given schema. One Responses API request, no tools.
 */
export async function askOpenAiForJsonText({ apiKey, model, pdfBase64, filename = 'datasheet.pdf', system, schema, userText, cutOffHint = '', fetchImpl }) {
    if (!apiKey) throw new Error('Enter your OpenAI API key.');
    if (!pdfBase64) throw new Error('Load a datasheet PDF first.');
    const f = fetchImpl || ((...a) => fetch(...a));
    const useModel = currentModelId(model) || DEFAULT_OPENAI_MODEL;
    const body = {
        model: useModel,
        store: false,
        max_output_tokens: 16000,
        input: [
            { role: 'developer', content: String(system || '') },
            {
                role: 'user',
                content: [
                    { type: 'input_file', filename: String(filename).replace(/[^\w.\- ]/g, '_').slice(0, 100) || 'datasheet.pdf', file_data: `data:application/pdf;base64,${pdfBase64}` },
                    { type: 'input_text', text: String(userText || '') },
                ],
            },
        ],
    };
    if (schema) body.text = { format: { type: 'json_schema', name: 'datasheet_values', schema, strict: false } };
    let res;
    try {
        res = await f(OPENAI_API_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
            body: JSON.stringify(body),
        });
    } catch (e) {
        throw new Error('Could not reach the OpenAI API. Check the internet connection.');
    }
    if (!res.ok) throw new Error(describeOpenAiError(await errorFromResponse(res), useModel));
    const j = await res.json();
    if (j?.status === 'failed') throw new Error(`The OpenAI request failed: ${j?.error?.message || 'unknown error'}`);
    if (j?.status === 'incomplete') {
        if (j?.incomplete_details?.reason === 'content_filter') throw new Error('The model declined to read this document.');
        throw new Error(`The answer was cut off (too many parameters). ${cutOffHint}`.trim());
    }
    const parts = (Array.isArray(j?.output) ? j.output : []).filter(it => it?.type === 'message').flatMap(it => it.content || []);
    if (parts.some(c => c?.type === 'refusal')) throw new Error('The model declined to read this document.');
    const text = parts.filter(c => c?.type === 'output_text').map(c => c.text || '').join('');
    if (!text.trim()) throw new Error('The model returned an empty answer.');
    return text;
}
