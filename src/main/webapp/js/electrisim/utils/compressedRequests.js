/**
 * Sends the diagrams of all studies compressed.
 *
 * A study posts the whole network as JSON: 450 kB for a 300-bus case, 15 kB compressed. Load Flow and a few
 * others compressed their request themselves, the rest did not, and on an office connection the upload took
 * longer than the calculation. This wraps window.fetch for the simulation backend only: a JSON text body of
 * more than MIN_BYTES is sent with gzip, which the backend has always accepted. All other requests, and
 * requests that are compressed already, pass through untouched.
 */
import ENV from '../config/environment.js?v=d8318d17a9';

const MIN_BYTES = 4096;

/** True for a request this module compresses. No DOM access, checked by scripts/compressed-requests.test.js. */
export function isStudyRequest(url, init, backendUrl) {
    if (!init || String(init.method || 'GET').toUpperCase() !== 'POST') return false;
    if (typeof init.body !== 'string' || init.body.length < MIN_BYTES) return false;
    const base = String(backendUrl || '').replace(/\/+$/, '');
    if (!base || !(String(url) === base || String(url).startsWith(base + '/'))) return false;
    return !new Headers(init.headers || {}).has('Content-Encoding');
}

export async function gzip(text) {
    const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
    return new Response(stream).arrayBuffer();
}

/** What the backend says about a request it refused ({"error": "Line 'L1' has no impedance ..."}), or null. */
export async function refusalReason(response) {
    try {
        const { error, message } = JSON.parse(await response.clone().text());
        const reason = [error, message].find((text) => typeof text === 'string' && text.trim());
        return reason ? reason.trim() : null;
    } catch (e) {
        return null; // not JSON: the page of a proxy, or nothing
    }
}

export function installCompressedRequests(target, getBackendUrl) {
    if (target.fetch.__electrisimCompressed || typeof CompressionStream === 'undefined') return;
    const browserFetch = target.fetch.bind(target);
    // Most studies only look whether the status is 200. The reason is kept for the message that follows
    // (settleSimulationProgress in simulationProgressOverlay.js).
    const plainFetch = async (input, init) => {
        const response = await browserFetch(input, init);
        const base = String(getBackendUrl() || '').replace(/\/+$/, '');
        if (base && typeof input === 'string' && input.startsWith(base)) {
            target.electrisimRefusalReason = response.ok ? null : refusalReason(response);
        }
        return response;
    };
    const compressedFetch = async (input, init) => {
        const url = typeof input === 'string' || input instanceof URL ? String(input) : '';
        if (!url || !isStudyRequest(url, init, getBackendUrl())) return plainFetch(input, init);
        let body;
        try {
            body = await gzip(init.body);
        } catch (e) {
            console.warn('Request sent uncompressed:', e);
            return plainFetch(input, init);
        }
        const headers = new Headers(init.headers || {});
        headers.set('Content-Encoding', 'gzip');
        if (!headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
        return plainFetch(input, { ...init, headers, body });
    };
    compressedFetch.__electrisimCompressed = true;
    target.fetch = compressedFetch;
}

if (typeof window !== 'undefined') {
    installCompressedRequests(window, () => (window.ENV && window.ENV.backendUrl) || ENV.backendUrl);
}
