// claudeApi.js - what the Electrisim AI features share about calling Claude with the user's own
// Anthropic API key: the SDK, the stored key (the same one the cable / transformer datasheet
// import uses, so the user enters it once), the model list and readable error messages.
// The key stays in the user's browser; requests go straight from the browser to Anthropic.

// The official SDK, bundled into this repository (scripts/vendor-anthropic-sdk.js) instead of
// loaded from a CDN: a CDN serving altered code could read every user's key.
export const ANTHROPIC_SDK_URL = new URL('../../vendor/anthropic-sdk.js', import.meta.url).href;
// Keys are sent only here; the SDK must not pick another host up from the environment.
export const ANTHROPIC_API_URL = 'https://api.anthropic.com';

// Same storage keys as dialogs/CableDatasheetImportDialog.js.
export const KEY_STORAGE = 'electrisim.cableDatasheet.anthropicKey';
export const MODEL_STORAGE = 'electrisim.cableDatasheet.model';

export const CLAUDE_MODELS = [
    { id: 'claude-opus-5-5', label: 'Claude Opus 5.5 (most capable)' },
    { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5 (faster, cheaper)' },
    { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5 (cheapest, simple edits)' },
];

/** USD per million tokens: input, output, cache read, cache write (5 min). */
export const PRICES = {
    'claude-opus-5-5': { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
    'claude-sonnet-5-5': { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
    'claude-haiku-5-5': { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
};

let sdkPromise = null;
export function loadAnthropicSdk() {
    if (!sdkPromise) {
        sdkPromise = import(ANTHROPIC_SDK_URL).catch((e) => {
            sdkPromise = null;
            throw e;
        });
    }
    return sdkPromise;
}

/** An SDK client for the user's key that talks only to the Anthropic API. */
export function createClient(Anthropic, apiKey) {
    return new Anthropic({ apiKey, baseURL: ANTHROPIC_API_URL, dangerouslyAllowBrowser: true, maxRetries: 2 });
}

export function readStoredKey() {
    try {
        return localStorage.getItem(KEY_STORAGE) || '';
    } catch (e) {
        return '';
    }
}

export function storeKey(key, remember) {
    try {
        if (remember && key) localStorage.setItem(KEY_STORAGE, key);
        else localStorage.removeItem(KEY_STORAGE);
    } catch (e) { /* private mode */ }
}

export function readStoredModel(storageKey = MODEL_STORAGE) {
    try {
        const m = localStorage.getItem(storageKey);
        return CLAUDE_MODELS.some(x => x.id === m) ? m : CLAUDE_MODELS[0].id;
    } catch (e) {
        return CLAUDE_MODELS[0].id;
    }
}

export function storeModel(model, storageKey = MODEL_STORAGE) {
    try { localStorage.setItem(storageKey, model); } catch (e) { /* private mode */ }
}

/** A readable message for an SDK error (the SDK's typed errors, by class). */
export function describeApiError(e, Anthropic, model) {
    if (!e) return 'Unknown error.';
    if (e.name === 'AbortError' || (Anthropic?.APIUserAbortError && e instanceof Anthropic.APIUserAbortError)) return 'Stopped.';
    if (Anthropic) {
        if (e instanceof Anthropic.AuthenticationError) return 'The API key was not accepted (401). Check the key in the Claude Console.';
        if (e instanceof Anthropic.PermissionDeniedError) return `The key has no access to ${model} (403).`;
        if (e instanceof Anthropic.RateLimitError) return 'Rate limit reached (429). Wait a moment and try again.';
        if (e instanceof Anthropic.BadRequestError) return `Request rejected (400): ${e.message}`;
        if (e instanceof Anthropic.APIConnectionError) return 'Could not reach the Anthropic API. Check the internet connection.';
        if (e instanceof Anthropic.APIError) {
            if (e.status === 529 || e.status === 503) return 'Anthropic is overloaded right now. Try again in a minute.';
            return `Anthropic API error ${e.status ?? ''}: ${e.message}`;
        }
    }
    return e.message || String(e);
}

/** Cost in USD of a usage record, for the running estimate shown to the user. */
export function estimateCost(model, usage) {
    const p = PRICES[model];
    if (!p || !usage) return 0;
    const m = 1e6;
    return ((usage.input_tokens || 0) * p.input
        + (usage.output_tokens || 0) * p.output
        + (usage.cache_read_input_tokens || 0) * p.cacheRead
        + (usage.cache_creation_input_tokens || 0) * p.cacheWrite) / m;
}
