/**
 * Unit checks for the AI Agent (js/electrisim/aiAgent): element catalog, tool schemas and input
 * checks, parameter coercion, library search and the tool loop against a fake Claude client
 * (no network, no API key).
 * Run: node scripts/ai-agent.test.js
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');

const SRC = path.join(__dirname, '..', 'src', 'main', 'webapp', 'js', 'electrisim', 'aiAgent');
const FILES = ['elementCatalog', 'agentTools', 'agentLoop', 'openaiClient'];

let failed = 0;
let passed = 0;
function check(actual, expected, label) {
    const ok = JSON.stringify(actual) === JSON.stringify(expected);
    if (!ok) {
        failed++;
        console.error(`FAIL ${label}: got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`);
    } else {
        passed++;
    }
}
function ok(cond, label) {
    check(!!cond, true, label);
}

/** Fake stream: yields the events, then finalMessage() resolves the message (or rejects). */
function fakeStream(message, { events = [], error = null } = {}) {
    return {
        async *[Symbol.asyncIterator]() {
            for (const ev of events) yield ev;
            if (error) throw error;
        },
        finalMessage: async () => {
            if (error) throw error;
            return message;
        },
    };
}

function fakeClient(script) {
    const calls = [];
    const api = {
        stream(body, opts) {
            calls.push({ body: JSON.parse(JSON.stringify(body)), opts });
            const next = script.shift();
            if (!next) throw new Error('fake client: no more scripted responses');
            return typeof next === 'function' ? next(body, opts) : fakeStream(next.message, next);
        },
    };
    return { calls, client: { messages: api, beta: { messages: api } } };
}

const usage = { input_tokens: 100, output_tokens: 20, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 };
const msg = (content, stop_reason) => ({ content, stop_reason, usage });

(async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-agent-test-'));
    for (const f of FILES) {
        const src = fs.readFileSync(path.join(SRC, `${f}.js`), 'utf8').replace(/from '\.\/(\w+)\.js(?:\?v=[^']*)?'/g, "from './$1.mjs'");
        fs.writeFileSync(path.join(tmp, `${f}.mjs`), src);
    }
    const load = f => import(pathToFileURL(path.join(tmp, `${f}.mjs`)).href);
    const C = await load('elementCatalog');
    const T = await load('agentTools');
    const L = await load('agentLoop');

    // --- catalog -----------------------------------------------------------------------------
    for (const [type, def] of Object.entries(C.ELEMENT_TYPES)) {
        ok(/^configure\w+Attributes$/.test(def.configure), `${type}: configure function name`);
        check(C.shapeOfStyle(def.style), type, `${type}: style carries its shapeELXXX`);
        ok(def.w > 0 && def.h > 0, `${type}: size`);
        if (def.kind !== 'bus') {
            ok(def.terminals && Object.keys(def.terminals).length >= 1, `${type}: terminals`);
            for (const [k, p] of Object.entries(def.terminals)) {
                ok(p.length === 2 && p.every(v => v >= 0 && v <= 1), `${type}.${k}: pin inside the cell`);
            }
        }
    }
    check(C.requiredTerminals('Switch'), ['from_bus'], 'switch: to_bus optional');
    check(C.requiredTerminals('Transformer'), ['hv_bus', 'lv_bus'], 'transformer terminals');
    check(C.requiredTerminals('Three Winding Transformer'), ['hv_bus', 'mv_bus', 'lv_bus'], '3W terminals');
    check(C.canonicalType('ext grid'), 'External Grid', 'alias ext grid');
    check(C.canonicalType('STATCOM'), 'SSC', 'alias statcom');
    check(C.canonicalType('Load'), 'Load', 'exact type');
    check(C.canonicalType('static_generator'), 'Static Generator', 'underscores');
    check(C.canonicalType('banana'), null, 'unknown type');
    check(C.snapBusFraction(0.333), 0.35, 'snap to 5 %');
    check(C.snapBusFraction(-1), 0.05, 'snap keeps off the left end');
    check(C.snapBusFraction(NaN), 0.5, 'snap NaN to the middle');
    check(C.busFractionAt({ x: 100, w: 240 }, 158), 0.24167, 'a wire goes straight to the bar');
    check(C.busFractionAt({ x: 100, w: 240 }, 90), 0.05, 'beside the bar the nearest tap');
    check(C.groupParameters([['name', 'L'], ['Load_flow_parameters', ''], ['p_mw', '1'], ['Short_circuit_parameters', ''], ['Economic_parameters', ''], ['cost', '0']]),
        [{ section: 'General', params: [{ name: 'name', value: 'L' }] },
            { section: 'Load flow', params: [{ name: 'p_mw', value: '1' }] },
            { section: 'Economic', params: [{ name: 'cost', value: '0' }] }], 'parameter sections (empty ones dropped)');
    const slot = C.freeSlotOnBus({ x: 100, w: 240 }, [{ x: 130, w: 56 }], 44);
    check(slot, { x: 220, needWidth: 240 }, 'free slot skips an occupied one');
    const full = C.freeSlotOnBus({ x: 0, w: 100 }, [{ x: 30, w: 56 }], 56);
    check(full, { x: 120, needWidth: 206 }, 'free slot beyond the bar end widens it');
    check(C.centreBetween({ x: 0, w: 200 }, { x: 100, w: 300 }), 150, 'centre of the overlap');
    check(C.centreBetween({ x: 0, w: 100 }, { x: 500, w: 100 }), 300, 'midpoint without overlap');
    ok(C.connectorStyle([0.5, 0], 0.35).includes('exitX=0.5;exitY=0;') && C.connectorStyle([0.5, 0], 0.35).includes('entryX=0.35;entryY=0.5'), 'connector pins');
    ok(C.lineStyle(0.1, 0.9).endsWith('shapeELXXX=Line'), 'line style is a Line');

    // --- tool schemas --------------------------------------------------------------------------
    const names = T.TOOL_DEFINITIONS.map(t => t.name);
    check(new Set(names).size, names.length, 'tool names unique');
    for (const t of T.TOOL_DEFINITIONS) {
        ok(t.description.length > 20, `${t.name}: description`);
        check(t.input_schema.type, 'object', `${t.name}: object schema`);
    }
    ok(T.apiTools().every(t => t.eager_input_streaming === true), 'eager input streaming on every tool');
    check(JSON.stringify(T.apiTools()), JSON.stringify(T.apiTools()), 'tool list is deterministic');
    for (const m of T.MUTATING_TOOLS) ok(names.includes(m), `mutating tool ${m} exists`);

    check(T.validateToolInput('add_bus', { name: 'B1', vn_kv: 20 }).ok, true, 'valid add_bus');
    check(T.validateToolInput('add_bus', { name: 'B1' }).errors, ['input.vn_kv: required'], 'missing vn_kv');
    check(T.validateToolInput('add_bus', { name: 'B1', vn_kv: '20' }).errors, ['input.vn_kv: expected number, got string'], 'vn_kv as text');
    check(T.validateToolInput('add_bus', { name: 'B1', vn_kv: 20, colour: 'red' }).errors, ['input.colour: unknown field'], 'unknown field');
    check(T.validateToolInput('add_element', { type: 'Toaster' }).ok, false, 'unknown element type');
    check(T.validateToolInput('add_element', { type: 'Load', bus: 'B1', parameters: { p_mw: 2, in_service: true, type: 'wye' } }).ok, true, 'parameters of mixed types');
    check(T.validateToolInput('add_element', { type: 'Load', bus: 'B1', parameters: { p_mw: [1] } }).ok, false, 'array parameter rejected');
    check(T.validateToolInput('move_elements', { moves: [{ x: 1 }] }).errors, ['input.moves[0].element: required'], 'nested required');
    check(T.validateToolInput('check_network', {}).ok, true, 'empty input');
    check(T.validateToolInput('nope', {}).ok, false, 'unknown tool');
    check(T.validateToolInput('get_network', { limit: 2.5 }).ok, false, 'limit must be an integer');

    // --- parameters ------------------------------------------------------------------------------
    const known = { name: 'Load', Load_flow_parameters: '', p_mw: '0', q_mvar: '0', in_service: 'true', type: 'wye', from_bus: '' };
    const internal = new Set(['from_bus']);
    check(T.coerceParameters({ p_mw: 2.5, q_mvar: '0,8', type: 'delta', in_service: false }, known, { internal }),
        { values: { p_mw: '2.5', q_mvar: '0.8', type: 'delta', in_service: 'false' }, errors: [] }, 'coerce good values');
    const bad = T.coerceParameters({ p_mv: 1, p_mw: 'lots', in_service: 'maybe', from_bus: 'x', Load_flow_parameters: 'x' }, known, { internal });
    check(Object.keys(bad.values), [], 'nothing stored when wrong');
    check(bad.errors.length, 5, 'five problems');
    ok(bad.errors[0].includes('did you mean "p_mw"'), 'suggests the close name');
    ok(bad.errors.some(e => e.includes('managed by Electrisim')), 'internal attribute refused');
    ok(bad.errors.some(e => e.includes('section heading')), 'section marker refused');
    check(T.coerceParameters({ p_mw: true }, known).errors.length, 1, 'boolean for a number');

    // --- what the agent may write (diagrams from strangers can carry planted instructions) ----------
    const planted = { ...known, link: '', tooltip: '', placeholders: '', onclick: '', on_setting: '115' };
    for (const attr of ['link', 'tooltip', 'placeholders', 'onclick', 'label', 'style']) {
        ok(T.coerceParameters({ [attr]: 'x' }, planted).errors.some(e => e.includes('managed by Electrisim')), `${attr} cannot be set`);
    }
    check(T.coerceParameters({ on_setting: 120 }, planted).values, { on_setting: '120' }, 'on_setting is a real parameter');
    for (const text of ['<img src=x onerror=alert(1)>', 'a\nb', 'javascript:alert(1)', 'x'.repeat(T.MAX_TEXT_LENGTH + 1)]) {
        check(T.coerceParameters({ type: text }, known).errors.length, 1, `text refused: ${JSON.stringify(text.slice(0, 20))}`);
        check(T.validateToolInput('add_bus', { name: text, vn_kv: 20 }).ok, false, `name refused: ${JSON.stringify(text.slice(0, 20))}`);
    }
    check(T.coerceParameters({ type: 'delta', name: 'Feeder A1 (20 kV) - 3 & 4' }, known).errors, [], 'ordinary text accepted');
    check(T.validateToolInput('add_bus', { name: 'MV bus A', vn_kv: 20 }).ok, true, 'ordinary name accepted');

    // --- the user's key only meets code from this repository and only goes to api.anthropic.com -------
    {
        const webJs = path.join(__dirname, '..', 'src', 'main', 'webapp', 'js');
        for (const f of ['electrisim/utils/claudeApi.js', 'electrisim/dialogs/CableDatasheetImportDialog.js', 'electrisim/aiAgent/aiAgentPanel.js']) {
            const text = fs.readFileSync(path.join(webJs, f), 'utf8');
            ok(!/esm\.sh|unpkg\.com|cdn\.jsdelivr\.net\/npm\/@anthropic/.test(text), `${f} loads no SDK from a CDN`);
        }
        const sdk = fs.readFileSync(path.join(webJs, 'vendor', 'anthropic-sdk.js'), 'utf8');
        ok(sdk.startsWith('/* Anthropic TypeScript SDK 1.17.0'), 'bundled SDK present');
        ok(!/(^|[;}\s])import\s*[{*\w]/.test(sdk.slice(0, 5000)) && !/import\(["']https?:/.test(sdk), 'bundled SDK imports nothing from outside');
        const api = fs.readFileSync(path.join(webJs, 'electrisim/utils/claudeApi.js'), 'utf8');
        ok(/baseURL: ANTHROPIC_API_URL/.test(api) && /ANTHROPIC_API_URL = 'https:\/\/api\.anthropic\.com'/.test(api), 'client pinned to api.anthropic.com');
    }

    check(T.closest('vn_kw', ['vn_kv', 'vm_pu', 'p_mw']), ['vn_kv'], 'closest name');
    check(T.editDistance('kitten', 'sitting'), 3, 'edit distance');
    const rows = [{ name: 'NA2XS2Y 1x240 RM/25 12/20 kV' }, { name: 'NA2XS2Y 1x95 RM/25 12/20 kV' }, { name: '243-AL1/39-ST1A 110.0' }];
    check(T.searchRows(rows, '240 20 kv').map(r => r.name), ['NA2XS2Y 1x240 RM/25 12/20 kV'], 'library search all words');
    check(T.searchRows(rows, '').length, 3, 'empty query lists all');
    check(T.toolResultBlock('t1', { error: 'x' }), { type: 'tool_result', tool_use_id: 't1', content: '{"error":"x"}', is_error: true }, 'error result');
    check(T.toolResultBlock('t1', { ok: true }).is_error, undefined, 'ok result');

    // --- request body ------------------------------------------------------------------------------
    const sys = L.buildSystemPrompt();
    check(sys, L.buildSystemPrompt(), 'system prompt is stable');
    ok(sys.includes('- Three Winding Transformer [terminals: hv_bus + mv_bus + lv_bus]'), 'catalog in the prompt');
    ok(!/\bPSE\b/.test(sys), 'no PSE in the prompt');
    const opus = L.buildRequest({ model: 'claude-opus-5-5', system: sys, messages: [] });
    check(opus.beta, true, 'opus via beta (fallbacks)');
    check(opus.body.fallbacks, 'default', 'fallbacks default');
    check(opus.body.betas, ['server-side-fallback-2026-07-01', 'thinking-display-updates-2026-08-18'], 'betas');
    check(opus.body.thinking, { type: 'adaptive', display: 'updates' }, 'progress updates');
    check(opus.body.output_config, { effort: 'medium' }, 'effort set explicitly');
    check(opus.body.cache_control, { type: 'ephemeral' }, 'prompt caching');
    ok(!('tool_choice' in opus.body), 'no forced tool choice');
    ok(!('temperature' in opus.body), 'no sampling parameters');
    const haiku = L.buildRequest({ model: 'claude-haiku-5-5', system: sys, messages: [] });
    check(haiku.beta, false, 'haiku without fallbacks');
    check(haiku.body.thinking, { type: 'adaptive' }, 'haiku thinking');
    ok(!('betas' in haiku.body) && !('fallbacks' in haiku.body), 'haiku body has no betas');

    // --- fallback echo -----------------------------------------------------------------------------
    const mixed = [
        { type: 'thinking', thinking: '', signature: 's1' },
        { type: 'text', text: 'Partial ' },
        { type: 'tool_use', id: 'old', name: 'get_network', input: {} },
        { type: 'fallback', from: { model: 'a' }, to: { model: 'b' } },
        { type: 'thinking', thinking: '', signature: 's2' },
        { type: 'tool_use', id: 'new', name: 'get_network', input: {} },
    ];
    check(L.echoContent(mixed).map(b => b.type), ['text', 'fallback', 'thinking', 'tool_use'], 'echo after a mid-output fallback');
    check(L.echoContent([{ type: 'text', text: 'x' }]), [{ type: 'text', text: 'x' }], 'echo without fallback unchanged');

    // --- loop: tools run in order, results in one message, history append-only -----------------------
    {
        const { calls, client } = fakeClient([
            {
                message: msg([
                    { type: 'thinking', thinking: 'Adding the busbar.', signature: 'a' },
                    { type: 'tool_use', id: 't1', name: 'add_bus', input: { name: 'B1', vn_kv: 20 } },
                    { type: 'tool_use', id: 't2', name: 'add_element', input: { type: 'Load', bus: 'B1' } },
                ], 'tool_use'),
                events: [
                    { type: 'content_block_start', index: 0, content_block: { type: 'thinking' } },
                    { type: 'content_block_delta', index: 0, delta: { type: 'thinking_delta', thinking: 'Adding the busbar.' } },
                    { type: 'content_block_stop', index: 0 },
                    { type: 'content_block_start', index: 1, content_block: { type: 'tool_use', name: 'add_bus' } },
                ],
            },
            { message: msg([{ type: 'text', text: 'Done: B1 with a load.' }], 'end_turn'), events: [{ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Done' } }] },
        ]);
        const ran = [];
        const events = [];
        const s = new L.AgentSession({
            client, model: 'claude-opus-5-5',
            executeTool: async (name, input) => { ran.push(name); return name === 'add_element' ? { error: 'no bus' } : { ok: true, id: '7' }; },
            onEvent: e => events.push(e.type),
        });
        const out = await s.send('add a bus', { context: 'Selected on the diagram: nothing.' });
        check(out, { stopReason: 'end_turn', text: 'Done: B1 with a load.' }, 'loop result');
        check(ran, ['add_bus', 'add_element'], 'tools in order');
        check(s.messages.map(m => m.role), ['user', 'assistant', 'user', 'assistant'], 'history roles');
        check(s.messages[0].content[1].text.startsWith('<diagram_context>'), true, 'context in the user turn');
        check(s.messages[2].content.map(b => [b.tool_use_id, !!b.is_error]), [['t1', false], ['t2', true]], 'both results in one message, error flagged');
        check(calls.length, 2, 'two model calls');
        check(calls[1].body.messages.length, 3, 'second call carries the tool results');
        check(JSON.stringify(calls[1].body.messages[1]), JSON.stringify(s.messages[1]), 'assistant turn echoed unchanged');
        check(calls[0].body.system, calls[1].body.system, 'system unchanged between calls');
        ok(events.includes('progress_delta') && events.includes('tool_start') && events.includes('tool_end') && events.includes('text_delta'), 'UI events');
        check(s.usage.input_tokens, 200, 'usage summed');
    }

    // --- loop: invalid input never reaches the executor ------------------------------------------------
    {
        const { client } = fakeClient([
            { message: msg([{ type: 'tool_use', id: 't1', name: 'add_bus', input: { name: 'B1' } }], 'tool_use') },
            { message: msg([{ type: 'text', text: 'ok' }], 'end_turn') },
        ]);
        let ran = 0;
        const s = new L.AgentSession({ client, model: 'claude-opus-5-5', executeTool: async () => { ran++; return {}; } });
        await s.send('x');
        check(ran, 0, 'invalid input not executed');
        ok(s.messages[2].content[0].is_error && s.messages[2].content[0].content.includes('vn_kv: required'), 'invalid input answered as error');
    }

    // --- loop: refusal / max_tokens do not run tools; next request still valid ---------------------------
    for (const reason of ['refusal', 'max_tokens']) {
        const { calls, client } = fakeClient([
            { message: msg([{ type: 'tool_use', id: 't1', name: 'check_network', input: {} }], reason) },
            { message: msg([{ type: 'text', text: 'hello' }], 'end_turn') },
        ]);
        let ran = 0;
        const s = new L.AgentSession({ client, model: 'claude-opus-5-5', executeTool: async () => { ran++; return {}; } });
        const out = await s.send('x');
        check(out.stopReason, reason, `${reason}: stop`);
        check(ran, 0, `${reason}: tools not run`);
        await s.send('again');
        const next = calls[1].body.messages;
        check(next.map(m => m.role), ['user', 'assistant', 'user'], `${reason}: roles alternate`);
        check(next[2].content[0].type, 'tool_result', `${reason}: open tool call answered first`);
        check(next[2].content[1], { type: 'text', text: 'again' }, `${reason}: then the new request`);
    }

    // --- loop: stop while tools run --------------------------------------------------------------------
    {
        const ac = new AbortController();
        const { calls, client } = fakeClient([
            {
                message: msg([
                    { type: 'tool_use', id: 't1', name: 'check_network', input: {} },
                    { type: 'tool_use', id: 't2', name: 'check_network', input: {} },
                ], 'tool_use'),
            },
            { message: msg([{ type: 'text', text: 'ok' }], 'end_turn') },
        ]);
        let ran = 0;
        const s = new L.AgentSession({
            client, model: 'claude-opus-5-5',
            executeTool: async () => { ran++; ac.abort(); return { ok: true }; },
        });
        const out = await s.send('x', { signal: ac.signal });
        check(out.stopReason, 'stopped', 'stopped');
        check(ran, 1, 'second tool not run after stop');
        check(s.messages[2].content.map(b => b.type + (b.is_error ? '!' : '')), ['tool_result', 'tool_result!', 'text'], 'stopped tool answered, then the stop note');
        check(calls.length, 1, 'no model call after stop');
        await s.send('go on');
        check(calls[1].body.messages.map(m => m.role), ['user', 'assistant', 'user'], 'next request joins the open user turn');
    }

    // --- loop: a garbled tool input stream is retried, API errors are not ---------------------------------
    {
        const { calls, client } = fakeClient([
            () => fakeStream(null, { error: new Error('Unable to parse tool parameter JSON from model.') }),
            { message: msg([{ type: 'text', text: 'ok' }], 'end_turn') },
        ]);
        const s = new L.AgentSession({ client, model: 'claude-opus-5-5', executeTool: async () => ({}) });
        const out = await s.send('x');
        check(out.text, 'ok', 'JSON error retried');
        check(calls.length, 2, 'one retry');
    }
    {
        class APIError extends Error {}
        const err = new APIError('rate limited JSON');
        const { client } = fakeClient([() => fakeStream(null, { error: err })]);
        const s = new L.AgentSession({ client, Anthropic: { APIError }, model: 'claude-opus-5-5', executeTool: async () => ({}) });
        let thrown = null;
        try { await s.send('x'); } catch (e) { thrown = e; }
        check(thrown === err, true, 'API errors are not retried as JSON errors');
        check(s.busy, false, 'session free after an error');
    }

    // --- loop: step limit ------------------------------------------------------------------------------
    {
        const loop = () => fakeStream(msg([{ type: 'tool_use', id: `t${Math.random()}`, name: 'check_network', input: {} }], 'tool_use'));
        const { client } = fakeClient([loop, loop, loop]);
        const s = new L.AgentSession({ client, model: 'claude-sonnet-5-5', executeTool: async () => ({ ok: true }), maxModelCalls: 3 });
        const out = await s.send('x');
        check(out.stopReason, 'step_limit', 'step limit');
    }

    // --- loop: tool calls before a mid-output fallback are not run ----------------------------------------
    {
        const { client } = fakeClient([
            { message: msg(mixed, 'tool_use') },
            { message: msg([{ type: 'text', text: 'ok' }], 'end_turn') },
        ]);
        const ran = [];
        const s = new L.AgentSession({ client, model: 'claude-opus-5-5', executeTool: async (n, i) => { ran.push(n); return {}; } });
        await s.send('x');
        check(ran.length, 1, 'only the tool call after the fallback runs');
        check(s.messages[2].content.map(b => b.tool_use_id), ['new'], 'result only for the echoed call');
    }

    // --- OpenAI provider: Responses API (fake fetch, no network, no key) ----------------------
    {
        const O = await load('openaiClient');
        const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json' } });
        const fetches = [];
        const script = [];
        const fakeFetch = async (url, init = {}) => {
            fetches.push({ url, init, body: init.body ? JSON.parse(init.body) : null });
            const next = script.shift();
            if (!next) throw new Error('no scripted response');
            return typeof next === 'function' ? next() : next;
        };
        const client = O.createOpenAiClient('sk-test-not-a-key', { fetchImpl: fakeFetch });
        const usage = (i, o, c = 0) => ({ input_tokens: i, output_tokens: o, input_tokens_details: { cached_tokens: c } });

        // translation of the history
        const nativeItems = [{ type: 'reasoning', id: 'rs_1', encrypted_content: 'ENC', summary: [] }, { type: 'function_call', id: 'fc_9', call_id: 'c9', name: 'check_network', arguments: '{}' }];
        const hist = O.toResponsesInput('SYS', [
            { role: 'user', content: [{ type: 'text', text: 'hi' }] },
            { role: 'assistant', content: [{ type: 'thinking', thinking: 'x', signature: 's' }, { type: 'text', text: 'ok' }, { type: 'tool_use', id: 't1', name: 'get_network', input: { type: 'Load' } }] },
            { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't1', content: '{"ok":true}' }, { type: 'text', text: '(The user pressed Stop here.)' }] },
            { role: 'assistant', content: [{ type: 'tool_use', id: 'c9', name: 'check_network', input: {} }, { type: 'openai_output', items: nativeItems }] },
        ]);
        check(hist[0], { role: 'developer', content: 'SYS' }, 'openai: system prompt as the first developer message');
        check(hist[1], { role: 'user', content: [{ type: 'input_text', text: 'hi' }] }, 'openai: user text as input_text');
        check(hist[2], { role: 'assistant', content: 'ok' }, 'openai: Claude text kept, thinking dropped');
        check(hist[3], { type: 'function_call', call_id: 't1', name: 'get_network', arguments: '{"type":"Load"}' }, 'openai: tool_use -> function_call');
        check(hist[4], { type: 'function_call_output', call_id: 't1', output: '{"ok":true}' }, 'openai: tool_result -> function_call_output');
        check(hist[5].role, 'user', 'openai: user note after the tool output');
        check(hist.slice(6), nativeItems, 'openai: OpenAI\'s own items (with encrypted reasoning) sent back unchanged');
        const tools = O.toResponsesTools(T.apiTools());
        check(tools.length, T.apiTools().length, 'openai: every tool translated');
        ok(tools.every(t => t.type === 'function' && t.name && t.parameters.type === 'object' && t.strict === false && !('eager_input_streaming' in t)), 'openai: flat function tools with object schemas');
        const req = O.toResponsesRequest(L.buildRequest({ model: 'gpt-6.2-sol', system: 'S', messages: [{ role: 'user', content: [{ type: 'text', text: 'a' }] }] }).body);
        ok(!('thinking' in req) && !('betas' in req) && !('cache_control' in req) && !('output_config' in req) && !('fallbacks' in req) && !('messages' in req), 'openai: Claude-only fields left out');
        check([req.store, req.include, req.tool_choice, req.max_output_tokens], [false, ['reasoning.encrypted_content'], 'auto', 32000], 'openai: stateless request with encrypted reasoning');

        // a full agent turn through the real loop: reasoning + text + two tool calls, then a final answer
        const out1 = [
            { type: 'reasoning', id: 'rs_a', encrypted_content: 'E1', summary: [] },
            { type: 'message', id: 'msg_a', role: 'assistant', content: [{ type: 'output_text', text: 'Reading the diagram.' }] },
            { type: 'function_call', id: 'fc_a', call_id: 'call_a', name: 'get_network', arguments: '{"type":"Load"}' },
            { type: 'function_call', id: 'fc_b', call_id: 'call_b', name: 'check_network', arguments: '{}' },
        ];
        script.push(json({ status: 'completed', model: 'gpt-6.2-sol', output: out1, usage: usage(1200, 40, 1000) }));
        script.push(json({ status: 'completed', output: [{ type: 'message', role: 'assistant', content: [{ type: 'output_text', text: 'Done: no problems.' }] }], usage: usage(1300, 10) }));
        const ran = [];
        const events = [];
        const s = new L.AgentSession({ client, model: 'gpt-6.2-sol', executeTool: async (n, i) => { ran.push([n, i]); return { ok: true }; }, onEvent: e => events.push(e.type) });
        const out = await s.send('check feeder A1');
        check(ran, [['get_network', { type: 'Load' }], ['check_network', {}]], 'openai: tool calls run in order');
        check(out, { stopReason: 'end_turn', text: 'Done: no problems.' }, 'openai: final text');
        check(fetches.length, 2, 'openai: two model calls');
        check(fetches.every(f => f.url === 'https://api.openai.com/v1/responses'), true, 'openai: only the Responses API on api.openai.com');
        check(fetches[0].init.headers.Authorization, 'Bearer sk-test-not-a-key', 'openai: key in the Authorization header');
        const in2 = fetches[1].body.input;
        check(in2.slice(2, 6), out1, 'openai: second call sends back the first answer\'s items unchanged');
        check(in2.slice(6).map(x => [x.type, x.call_id]), [['function_call_output', 'call_a'], ['function_call_output', 'call_b']], 'openai: then both tool outputs');
        check(s.usage, { input_tokens: 1500, output_tokens: 50, cache_read_input_tokens: 1000, cache_creation_input_tokens: 0 }, 'openai: usage summed, cached tokens split');
        ok(events.includes('tool_pending') && events.includes('text_delta'), 'openai: panel events (tool_pending, text_delta)');

        // errors: OpenAI's own message is shown, not retried
        script.push(json({ error: { message: 'The model `gpt-5` does not exist or you do not have access to it.', code: 'model_not_found' } }, 404));
        let err = null;
        try { await new L.AgentSession({ client, model: 'gpt-5', executeTool: async () => ({}) }).send('x'); } catch (e) { err = e; }
        check([err?.status, script.length], [404, 0], 'openai: 404 thrown once, not retried as garbled JSON');
        const m404 = O.describeOpenAiError(err, 'gpt-5');
        ok(/not available to your key/.test(m404) && /does not exist or you do not have access/.test(m404), 'openai: 404 shows OpenAI\'s own message');
        script.push(json({ error: { message: 'Incorrect API key provided' } }, 401));
        err = null;
        try { await new L.AgentSession({ client, model: 'gpt-6.2-sol', executeTool: async () => ({}) }).send('x'); } catch (e) { err = e; }
        ok(/not accepted/.test(O.describeOpenAiError(err, 'gpt-6.2-sol')), 'openai: readable 401');
        ok(/ChatGPT Plus/.test(O.describeOpenAiError(new O.OpenAIApiError(429, 'quota', 'insufficient_quota'), 'gpt-6.2-sol')), 'openai: no-credit 429 explains ChatGPT Plus');

        // garbled tool arguments: asked again (same as the Claude path)
        script.push(json({ status: 'completed', output: [{ type: 'function_call', call_id: 'c1', name: 'get_network', arguments: '{"type": ' }] }));
        script.push(json({ status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: 'ok' }] }] }));
        check((await new L.AgentSession({ client, model: 'gpt-6.2-sol', executeTool: async () => ({}) }).send('x')).text, 'ok', 'openai: garbled arguments retried');

        // refusal, incomplete, failed
        script.push(json({ status: 'completed', output: [{ type: 'message', content: [{ type: 'refusal', refusal: 'I cannot help with that.' }] }] }));
        check((await new L.AgentSession({ client, model: 'gpt-6.2-sol', executeTool: async () => ({}) }).send('x')).stopReason, 'refusal', 'openai: refusal mapped');
        script.push(json({ status: 'incomplete', incomplete_details: { reason: 'max_output_tokens' }, output: [{ type: 'message', content: [{ type: 'output_text', text: 'long' }] }] }));
        check((await new L.AgentSession({ client, model: 'gpt-6.2-sol', executeTool: async () => ({}) }).send('x')).stopReason, 'max_tokens', 'openai: incomplete -> max_tokens');
        script.push(json({ status: 'incomplete', incomplete_details: { reason: 'content_filter' }, output: [] }));
        check((await new L.AgentSession({ client, model: 'gpt-6.2-sol', executeTool: async () => ({}) }).send('x')).stopReason, 'refusal', 'openai: content_filter -> refusal');
        script.push(json({ status: 'failed', error: { message: 'server broke' }, output: [] }));
        err = null;
        try { await new L.AgentSession({ client, model: 'gpt-6.2-sol', executeTool: async () => ({}) }).send('x'); } catch (e) { err = e; }
        check(err?.status, 500, 'openai: failed response is an error');

        // stop: an aborted fetch ends the request as stopped
        const ac = new AbortController();
        script.push(() => { ac.abort(); const e = new Error('aborted'); e.name = 'AbortError'; throw e; });
        check((await new L.AgentSession({ client, model: 'gpt-6.2-sol', executeTool: async () => ({}) }).send('x', { signal: ac.signal })).stopReason, 'stopped', 'openai: stop');

        // models: retired ids moved on, the key's list read and a usable model picked
        check([O.cleanModelId(' gpt-6.1-terra '), O.cleanModelId('gpt 5'), O.cleanModelId('<x>')], ['gpt-6.1-terra', '', ''], 'openai: model id cleaned');
        check([O.currentModelId('gpt-5'), O.currentModelId('gpt-5-mini'), O.currentModelId('gpt-6.2-astra')], ['gpt-6.2-sol', 'gpt-6.1-terra', 'gpt-6.2-astra'], 'openai: retired models moved to OpenAI\'s replacements');
        check(O.DEFAULT_OPENAI_MODEL, 'gpt-6.2-sol', 'openai: default is a current model');
        ok(O.OPENAI_MODELS.every(m => !O.RETIRED_OPENAI_MODELS[m.id]), 'openai: no retired model among the suggestions');
        fetches.length = 0;
        script.push(json({ object: 'list', data: [
            { id: 'gpt-5', created: 1 }, { id: 'text-embedding-3-large', created: 9 }, { id: 'gpt-6.2-astra', created: 7 },
            { id: 'gpt-6-luna', created: 5 }, { id: 'gpt-4.1', created: 3, shutdown_date: '2026-01-01' }, { id: 'gpt-6-realtime', created: 8 }, { id: 'gpt-5.4-mini', created: 6 },
        ] }));
        const ids = await O.listOpenAiModels('sk-test', { fetchImpl: fakeFetch, now: Date.parse('2026-12-16') });
        check(ids, ['gpt-6.2-astra', 'gpt-5.4-mini', 'gpt-6-luna'], 'openai: model list without retired, shut-down and non-text models, newest first');
        check([fetches[0].url, fetches[0].init.headers.Authorization], ['https://api.openai.com/v1/models', 'Bearer sk-test'], 'openai: model list from api.openai.com with the key');
        check([O.pickOpenAiModel(ids, 'gpt-5.4-mini'), O.pickOpenAiModel(ids, 'gpt-5'), O.pickOpenAiModel(['gpt-x', 'gpt-6.1-terra'], '')], ['gpt-5.4-mini', 'gpt-6-luna', 'gpt-6.1-terra'], 'openai: keep a usable model, else a suggestion, else the newest');

        // datasheet imports: one PDF request (Responses API) with JSON output
        const sent = [];
        const pdfFetch = reply => async (url, init) => { sent.push({ url, body: JSON.parse(init.body), auth: init.headers.Authorization }); return reply; };
        const okReply = json({ status: 'completed', output: [{ type: 'reasoning', id: 'rs' }, { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: '{"cable":{"name":"N2XSY"},"parameters":[],"notes":[]}' }] }] });
        const txt = await O.askOpenAiForJsonText({ apiKey: 'sk-test', model: 'gpt-5', pdfBase64: 'JVBERi0=', filename: 'sheet <1>.pdf', system: 'SYS', schema: { type: 'object' }, userText: 'Read it', fetchImpl: pdfFetch(okReply) });
        check(JSON.parse(txt).cable.name, 'N2XSY', 'openai pdf: answer text returned');
        const b = sent[0].body;
        check([sent[0].url, sent[0].auth, b.model, b.store, b.input[0]], ['https://api.openai.com/v1/responses', 'Bearer sk-test', 'gpt-6.2-sol', false, { role: 'developer', content: 'SYS' }], 'openai pdf: Responses API, key, retired model moved on');
        check(b.input[1].content, [{ type: 'input_file', filename: 'sheet _1_.pdf', file_data: 'data:application/pdf;base64,JVBERi0=' }, { type: 'input_text', text: 'Read it' }], 'openai pdf: PDF as an input_file part, safe filename');
        check([b.text.format.type, b.text.format.name, b.text.format.strict, b.max_output_tokens], ['json_schema', 'datasheet_values', false, 16000], 'openai pdf: JSON schema output');
        const pdfErr = async (reply) => { try { await O.askOpenAiForJsonText({ apiKey: 'k', model: 'gpt-6.2-sol', pdfBase64: 'x', fetchImpl: pdfFetch(reply) }); return ''; } catch (e) { return e.message; } };
        ok(/cut off/.test(await pdfErr(json({ status: 'incomplete', incomplete_details: { reason: 'max_output_tokens' }, output: [] }))), 'openai pdf: cut off');
        ok(/declined/.test(await pdfErr(json({ status: 'incomplete', incomplete_details: { reason: 'content_filter' }, output: [] }))), 'openai pdf: content filter');
        ok(/declined/.test(await pdfErr(json({ status: 'completed', output: [{ type: 'message', content: [{ type: 'refusal', refusal: 'no' }] }] }))), 'openai pdf: refusal');
        ok(/ChatGPT Plus/.test(await pdfErr(json({ error: { message: 'quota', code: 'insufficient_quota' } }, 429))), 'openai pdf: no credit explained');
        ok(/does not exist/.test(await pdfErr(json({ error: { message: 'The model `x` does not exist' } }, 404))), 'openai pdf: OpenAI\'s 404 text shown');
        ok(/Enter your OpenAI API key/.test(await (async () => { try { await O.askOpenAiForJsonText({ apiKey: '', pdfBase64: 'x' }); } catch (e) { return e.message; } })()), 'openai pdf: key required');
    }

    // the panel offers both providers and never sends the OpenAI key anywhere but OpenAI
    {
        const panel = fs.readFileSync(path.join(SRC, 'aiAgentPanel.js'), 'utf8');
        ok(/data-k="provider"/.test(panel) && /data-k="openaiKey"/.test(panel), 'panel: provider choice and OpenAI key field');
        ok(/ChatGPT Plus or Pro subscription does not include API use/.test(panel), 'panel: explains that ChatGPT Plus is not an API key');
        const cableDlg = fs.readFileSync(path.join(SRC, '..', 'dialogs', 'CableDatasheetImportDialog.js'), 'utf8');
        const trafoDlg = fs.readFileSync(path.join(SRC, '..', 'dialogs', 'TransformerDatasheetImportDialog.js'), 'utf8');
        ok(/data-r="aiProvider"/.test(cableDlg) && /data-r="openaiKey"/.test(cableDlg), 'datasheet: provider choice and OpenAI key field');
        ok(/\$\{aiOptionAHtml\(\)\}/.test(cableDlg) && /\$\{aiOptionAHtml\(\)\}/.test(trafoDlg), 'datasheet: both dialogs use the shared Option A');
        ok(/askAiForJson\(/.test(trafoDlg) && !/askClaudeForJson\(/.test(trafoDlg), 'datasheet: transformer import goes through the provider choice');
        const oc = fs.readFileSync(path.join(SRC, 'openaiClient.js'), 'utf8');
        check((oc.match(/https?:\/\/[a-z0-9.-]+/gi) || []).filter((u, i, a) => a.indexOf(u) === i), ['https://api.openai.com'], 'openaiClient: the only host is api.openai.com');
    }

    fs.rmSync(tmp, { recursive: true, force: true });
    console.log(`ai-agent: ${passed} passed, ${failed} failed`);
    if (failed) process.exit(1);
})().catch((e) => {
    console.error(e);
    process.exit(1);
});
