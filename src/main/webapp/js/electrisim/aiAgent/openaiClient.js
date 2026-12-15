// openaiClient.js - the AI Agent with the user's own OpenAI API key (ChatGPT models).
//
// The agent loop (agentLoop.js) talks to an Anthropic-style client: messages.stream(body) yields
// content_block_* events and finalMessage() returns { content, stop_reason, usage }. This module
// gives the same interface on top of OpenAI's Chat Completions API, so the loop, the tools, the
// input checks and the approval for deletions are shared by both providers.
//
// The key stays in the user's browser; requests go straight from the browser to api.openai.com
// (fixed here, never taken from settings or the page) and are billed to the user's OpenAI account.
// A ChatGPT Plus / Pro subscription does not include API use: the key comes from
// platform.openai.com with its own billing.

export const OPENAI_API_URL = 'https://api.openai.com/v1/chat/completions';
export const OPENAI_KEY_STORAGE = 'electrisim.aiAgent.openaiKey';
export const OPENAI_MODEL_STORAGE = 'electrisim.aiAgent.openaiModel';

/** Suggestions only: the model field accepts any model id the user's key can use. */
export const OPENAI_MODELS = [
    { id: 'gpt-5', label: 'GPT-5' },
    { id: 'gpt-5-mini', label: 'GPT-5 mini (faster, cheaper)' },
];
export const DEFAULT_OPENAI_MODEL = OPENAI_MODELS[0].id;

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
 * Anthropic-style history -> OpenAI chat messages. Thinking blocks are dropped (they belong to
 * Claude); tool_use -> tool_calls, tool_result -> role "tool" right after the assistant turn.
 */
export function toOpenAiMessages(system, messages) {
    const out = [];
    if (system) out.push({ role: 'system', content: String(system) });
    for (const m of messages || []) {
        const blocks = blocksOf(m.content);
        if (m.role === 'assistant') {
            const text = blocks.filter(b => b?.type === 'text').map(b => b.text).join('\n');
            const calls = blocks.filter(b => b?.type === 'tool_use').map(b => ({
                id: b.id,
                type: 'function',
                function: { name: b.name, arguments: JSON.stringify(b.input ?? {}) },
            }));
            const msg = { role: 'assistant', content: text || null };
            if (calls.length) msg.tool_calls = calls;
            if (msg.content || calls.length) out.push(msg);
        } else {
            // Tool results first: OpenAI wants them directly after the assistant's tool_calls.
            for (const b of blocks.filter(x => x?.type === 'tool_result')) {
                out.push({ role: 'tool', tool_call_id: b.tool_use_id, content: resultText(b.content) });
            }
            const text = blocks.filter(b => b?.type === 'text').map(b => b.text).join('\n\n');
            if (text) out.push({ role: 'user', content: text });
        }
    }
    return out;
}

/** Anthropic tool definitions -> OpenAI function tools. */
export function toOpenAiTools(tools) {
    return (tools || []).map(t => ({
        type: 'function',
        function: { name: t.name, description: t.description || '', parameters: t.input_schema || { type: 'object', properties: {} } },
    }));
}

/** The Chat Completions request for an Anthropic-style body (Claude-only fields are left out). */
export function toOpenAiRequest(body) {
    const req = {
        model: body.model,
        messages: toOpenAiMessages(body.system, body.messages),
        stream: true,
        stream_options: { include_usage: true },
    };
    const tools = toOpenAiTools(body.tools);
    if (tools.length) {
        req.tools = tools;
        req.tool_choice = 'auto';
    }
    if (body.max_tokens) req.max_completion_tokens = body.max_tokens;
    return req;
}

const STOP_REASONS = { stop: 'end_turn', tool_calls: 'tool_use', function_call: 'tool_use', length: 'max_tokens', content_filter: 'refusal' };

function usageOf(u) {
    if (!u) return { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 };
    const cached = Number(u.prompt_tokens_details?.cached_tokens) || 0;
    return {
        input_tokens: Math.max(0, (Number(u.prompt_tokens) || 0) - cached),
        output_tokens: Number(u.completion_tokens) || 0,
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

/** Server-sent events of a fetch Response -> parsed JSON chunks. */
async function* sseChunks(res, signal) {
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = '';
    try {
        for (;;) {
            if (signal?.aborted) throw new DOMException('Stopped', 'AbortError');
            const { value, done } = await reader.read();
            if (done) break;
            buf += decoder.decode(value, { stream: true });
            let nl;
            while ((nl = buf.indexOf('\n')) >= 0) {
                const line = buf.slice(0, nl).trim();
                buf = buf.slice(nl + 1);
                if (!line.startsWith('data:')) continue;
                const data = line.slice(5).trim();
                if (data === '[DONE]') return;
                let chunk;
                try { chunk = JSON.parse(data); } catch (e) { continue; }
                if (chunk?.error) throw new OpenAIApiError(500, chunk.error.message || 'Stream error', chunk.error.code || null);
                yield chunk;
            }
        }
    } finally {
        try { reader.releaseLock(); } catch (e) { /* already released */ }
    }
}

/**
 * One streamed model call with the same shape as the Anthropic SDK's MessageStream:
 * iterate for content_block_* events, then finalMessage().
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
                body: JSON.stringify(toOpenAiRequest(body)),
                signal,
            });
        } catch (e) {
            if (e?.name === 'AbortError') throw e;
            throw new OpenAIApiError(0, 'Could not reach the OpenAI API. Check the internet connection.');
        }
        if (!res.ok) throw await errorFromResponse(res);

        let text = '';
        let textOpen = false;
        let refusal = '';
        const calls = []; // { id, name, args, index }
        let finish = null;
        let usage = null;
        for await (const chunk of sseChunks(res, signal)) {
            if (chunk.usage) usage = chunk.usage;
            const choice = chunk.choices?.[0];
            if (!choice) continue;
            const d = choice.delta || {};
            if (typeof d.content === 'string' && d.content) {
                if (!textOpen) { textOpen = true; yield { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }; }
                text += d.content;
                yield { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: d.content } };
            }
            if (typeof d.refusal === 'string') refusal += d.refusal;
            for (const tc of d.tool_calls || []) {
                const i = Number(tc.index) || 0;
                if (!calls[i]) {
                    calls[i] = { id: tc.id || `call_${i}`, name: tc.function?.name || '', args: '' };
                    yield { type: 'content_block_start', index: i + 1, content_block: { type: 'tool_use', id: calls[i].id, name: calls[i].name, input: {} } };
                } else if (tc.function?.name) {
                    calls[i].name += tc.function.name;
                }
                if (tc.id) calls[i].id = tc.id;
                if (tc.function?.arguments) calls[i].args += tc.function.arguments;
            }
            if (choice.finish_reason) finish = choice.finish_reason;
        }
        if (textOpen) yield { type: 'content_block_stop', index: 0 };
        const content = [];
        if (text) content.push({ type: 'text', text });
        for (let i = 0; i < calls.length; i++) {
            const c = calls[i];
            if (!c) continue;
            yield { type: 'content_block_stop', index: i + 1 };
            let input = {};
            if (c.args.trim()) {
                try {
                    input = JSON.parse(c.args);
                } catch (e) {
                    if (finish === 'length') { input = {}; } else throw new Error(`The arguments of tool call ${c.name} were not valid JSON.`);
                }
            }
            content.push({ type: 'tool_use', id: c.id, name: c.name, input });
        }
        let stop = STOP_REASONS[finish] || 'end_turn';
        if (refusal && !calls.length) {
            stop = 'refusal';
            if (!text) content.push({ type: 'text', text: refusal });
        }
        if (stop === 'end_turn' && content.some(b => b.type === 'tool_use')) stop = 'tool_use';
        final = { role: 'assistant', model: body.model, content, stop_reason: stop, usage: usageOf(usage) };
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

/** A readable message for an OpenAI error. */
export function describeOpenAiError(e, model) {
    if (!e) return 'Unknown error.';
    if (e.name === 'AbortError') return 'Stopped.';
    if (e instanceof OpenAIApiError || e?.name === 'OpenAIApiError') {
        if (e.status === 0) return e.message;
        if (e.status === 401) return 'The OpenAI API key was not accepted (401). Check the key at platform.openai.com.';
        if (e.status === 403) return `The key has no access to ${model} (403).`;
        if (e.status === 404) return `Model "${model}" was not found or your key cannot use it (404). Check the model name in Settings.`;
        if (e.status === 429) {
            return e.code === 'insufficient_quota'
                ? 'Your OpenAI account has no API credit (429). Add billing at platform.openai.com; a ChatGPT Plus subscription does not include API use.'
                : 'Rate limit reached (429). Wait a moment and try again.';
        }
        if (e.status === 400) return `Request rejected (400): ${e.message}`;
        if (e.status >= 500) return 'OpenAI is having problems right now. Try again in a minute.';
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

export function readOpenAiModel() { return cleanModelId(read(OPENAI_MODEL_STORAGE)) || DEFAULT_OPENAI_MODEL; }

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
 * the answer text, asked for as JSON of the given schema. One request, no streaming.
 */
export async function askOpenAiForJsonText({ apiKey, model, pdfBase64, filename = 'datasheet.pdf', system, schema, userText, cutOffHint = '', fetchImpl }) {
    if (!apiKey) throw new Error('Enter your OpenAI API key.');
    if (!pdfBase64) throw new Error('Load a datasheet PDF first.');
    const f = fetchImpl || ((...a) => fetch(...a));
    const body = {
        model,
        max_completion_tokens: 16000,
        messages: [
            { role: 'system', content: String(system || '') },
            {
                role: 'user',
                content: [
                    { type: 'file', file: { filename: String(filename).replace(/[^\w.\- ]/g, '_').slice(0, 100) || 'datasheet.pdf', file_data: `data:application/pdf;base64,${pdfBase64}` } },
                    { type: 'text', text: String(userText || '') },
                ],
            },
        ],
    };
    if (schema) body.response_format = { type: 'json_schema', json_schema: { name: 'datasheet_values', schema, strict: false } };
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
    if (!res.ok) throw new Error(describeOpenAiError(await errorFromResponse(res), model));
    const j = await res.json();
    const choice = j?.choices?.[0];
    const msg = choice?.message || {};
    if (msg.refusal) throw new Error('The model declined to read this document.');
    if (choice?.finish_reason === 'content_filter') throw new Error('The model declined to read this document.');
    if (choice?.finish_reason === 'length') throw new Error(`The answer was cut off (too many parameters). ${cutOffHint}`.trim());
    const text = typeof msg.content === 'string' ? msg.content : '';
    if (!text.trim()) throw new Error('The model returned an empty answer.');
    return text;
}
