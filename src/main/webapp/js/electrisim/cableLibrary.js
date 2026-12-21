// cableLibrary.js - the user's library of cable constructions for the IEC 60287 rating
//
// Each entry is a whole model of the rating (system values, cable layer by layer, installation, options) under a
// name. A logged-in user keeps it in their Electrisim account (the account API, /api/cable-library); without a login
// it is kept in this browser (localStorage), like the user's line and transformer types. Cables saved in the browser
// can be moved to the account. The library can be exported to a JSON file and imported elsewhere.
//
// The synchronous functions below work on the browser storage; browserLibrary() and accountLibrary() give the same
// asynchronous interface for both places, and currentCableLibrary() picks the one that applies.

export const CABLE_LIBRARY_STORAGE = 'electrisim.userCableConstructions';
export const CABLE_LIBRARY_FORMAT = 'electrisim-cable-library';

function storageOf(storage) {
    const s = storage || globalThis.localStorage;
    if (!s) throw new Error('This browser does not allow saving data (local storage is off).');
    return s;
}

function isEntry(e) {
    return !!(e && typeof e.name === 'string' && e.name.trim() && e.study && typeof e.study === 'object'
        && e.study.cable && Array.isArray(e.study.cable.layers));
}

function readAll(storage) {
    try {
        const raw = JSON.parse(storageOf(storage).getItem(CABLE_LIBRARY_STORAGE) || '[]');
        return Array.isArray(raw) ? raw.filter(isEntry) : [];
    } catch (e) {
        return [];
    }
}

function writeAll(entries, storage) {
    try {
        storageOf(storage).setItem(CABLE_LIBRARY_STORAGE, JSON.stringify(entries));
    } catch (e) {
        throw new Error(`The cable library could not be saved in this browser (${e.message || e}). Export it to a file, then delete cables you no longer need.`);
    }
}

const byName = (a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true });
const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The saved cables, sorted by name. */
export function listCables(storage) {
    return readAll(storage).sort(byName);
}

export function getCable(name, storage) {
    return readAll(storage).find((e) => same(e.name, String(name))) || null;
}

/**
 * Save a model under a name. A cable of that name (case ignored) is replaced only with { overwrite: true };
 * otherwise { exists: true } is returned and nothing changes.
 */
export function saveCable(name, study, storage, { overwrite = false, now = new Date() } = {}) {
    const n = String(name || '').trim();
    if (!n) throw new Error('Give the cable a name.');
    if (!study || !study.cable || !Array.isArray(study.cable.layers) || !study.cable.layers.length) {
        throw new Error('There is no cable construction to save.');
    }
    const all = readAll(storage);
    const i = all.findIndex((e) => same(e.name, n));
    if (i >= 0 && !overwrite) return { exists: true, entry: all[i] };
    const entry = { name: n, saved: now.toISOString(), study: JSON.parse(JSON.stringify(study)) };
    if (i >= 0) all[i] = entry;
    else all.push(entry);
    writeAll(all, storage);
    return { saved: true, replaced: i >= 0, entry };
}

export function deleteCable(name, storage) {
    const all = readAll(storage);
    const left = all.filter((e) => !same(e.name, String(name)));
    if (left.length !== all.length) writeAll(left, storage);
    return left.length !== all.length;
}

/** The library as the text of a JSON file. */
export function exportLibrary(storage) {
    return JSON.stringify({ format: CABLE_LIBRARY_FORMAT, version: 1, cables: listCables(storage) }, null, 2);
}

/**
 * The cables of an exported library, of a list of entries, or of one model (named after its cable).
 * Throws when the text is not JSON or holds no cables.
 */
export function parseLibraryFile(text, now = new Date()) {
    let data;
    try {
        data = typeof text === 'string' ? JSON.parse(text) : text;
    } catch (e) {
        throw new Error(`The file is not valid JSON (${e.message}).`);
    }
    if (data && data.format === CABLE_LIBRARY_FORMAT && Array.isArray(data.cables)) return data.cables;
    if (Array.isArray(data)) return data;
    if (data && data.cable && Array.isArray(data.cable.layers)) {
        return [{ name: data.cable.name || 'Imported cable', saved: now.toISOString(), study: data }];
    }
    throw new Error('The file holds no cables: export a cable library from Electrisim, or copy a model as JSON.');
}

/**
 * Add the cables of an exported library (or of a list of entries, or one model with a cable name) to the library.
 * Cables whose name is taken are replaced with { replace: true }, otherwise skipped.
 */
export function importLibrary(text, storage, { replace = false, now = new Date() } = {}) {
    const entries = parseLibraryFile(text, now);
    const all = readAll(storage);
    const out = { added: 0, replaced: 0, skipped: 0, invalid: 0, skippedNames: [] };
    entries.forEach((e) => {
        if (!isEntry(e)) {
            out.invalid++;
            return;
        }
        const entry = { name: e.name.trim(), saved: e.saved || now.toISOString(), study: e.study };
        const i = all.findIndex((x) => same(x.name, entry.name));
        if (i < 0) {
            all.push(entry);
            out.added++;
        } else if (replace) {
            all[i] = entry;
            out.replaced++;
        } else {
            out.skipped++;
            out.skippedNames.push(entry.name);
        }
    });
    if (out.added || out.replaced) writeAll(all, storage);
    return out;
}

/** One line about the cable: voltage, cores and conductor. */
export function cableSummary(study) {
    const s = study || {};
    const c = s.cable || {};
    const cond = c.conductor || {};
    const parts = [];
    if (s.voltage_kv) parts.push(`${s.voltage_kv} kV${s.dc ? ' DC' : ''}`);
    const cores = Number(c.cores || 1);
    const mat = String(cond.material || 'copper').startsWith('alu') ? 'Al' : 'Cu';
    parts.push(`${cores === 3 ? '3 × ' : ''}${cond.area_mm2 ? `${cond.area_mm2} mm² ` : ''}${mat}`);
    parts.push(`${(c.layers || []).length} layers`);
    const ins = s.installation || {};
    const laid = { buried: 'buried', ducts: 'in ducts', air: 'in air', trough: 'in a trough' }[ins.type || 'buried'];
    if (laid) parts.push(laid);
    return parts.join(' · ');
}

// ------------------------------------------------------------------------------------------- where the library is
const exportText = (cables) => JSON.stringify({ format: CABLE_LIBRARY_FORMAT, version: 1, cables }, null, 2);

/** The library in this browser, with the asynchronous interface of the account library. */
export function browserLibrary(storage) {
    return {
        where: 'browser',
        list: async () => listCables(storage),
        save: async (name, study, { overwrite = false } = {}) => saveCable(name, study, storage, { overwrite }),
        remove: async (name) => deleteCable(name, storage),
        importCables: async (textOrEntries, { replace = false } = {}) => importLibrary(textOrEntries, storage, { replace }),
        exportText: async () => exportLibrary(storage)
    };
}

/**
 * The library of the user's account on the account API (apiBaseUrl, e.g. https://api.electrisim.com/api).
 * getToken() gives the login token; every call needs it.
 */
export function accountLibrary({ apiBaseUrl, getToken, fetchFn = (...a) => globalThis.fetch(...a), user = null }) {
    const base = `${String(apiBaseUrl).replace(/\/+$/, '')}/cable-library`;
    async function call(method, path, body) {
        const token = getToken();
        if (!token) throw new Error('Log in to use the cable library of your account.');
        let r;
        try {
            r = await fetchFn(base + path, {
                method,
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                body: body === undefined ? undefined : JSON.stringify(body)
            });
        } catch (e) {
            throw new Error('The cable library of your account cannot be reached. Check the connection and try again.');
        }
        let data = null;
        try {
            data = await r.json();
        } catch (e) { /* no JSON body */ }
        if (r.status === 401) throw new Error('Your login has expired: log in again to reach the cable library of your account.');
        if (r.status === 409) return { status: 409, data };
        if (!r.ok) throw new Error((data && data.error) || `The cable library of your account answered with an error (${r.status}).`);
        return { status: r.status, data };
    }
    const list = async () => ((await call('GET', '')).data.cables || []).filter(isEntry);
    return {
        where: 'account',
        user,
        list,
        async save(name, study, { overwrite = false } = {}) {
            const n = String(name || '').trim();
            if (!n) throw new Error('Give the cable a name.');
            const r = await call('PUT', `/${encodeURIComponent(n)}`, { study, overwrite });
            if (r.status === 409) return { exists: true, entry: r.data.entry };
            return r.data;
        },
        async remove(name) {
            try {
                return !!(await call('DELETE', `/${encodeURIComponent(String(name).trim())}`)).data.deleted;
            } catch (e) {
                if (/No cable of that name/.test(e.message)) return false;
                throw e;
            }
        },
        async importCables(textOrEntries, { replace = false } = {}) {
            const entries = parseLibraryFile(textOrEntries);
            const d = (await call('POST', '/import', { cables: entries, replace })).data;
            return {
                added: d.added.length, replaced: d.replaced.length, skipped: d.skipped.length, invalid: d.invalid,
                skippedNames: d.skipped, addedNames: d.added, replacedNames: d.replaced, full: !!d.full
            };
        },
        exportText: async () => exportText(await list())
    };
}

let accountApiBaseUrl = null;

/** Where the account API is (set once by the study module from the environment). */
export function configureCableLibrary({ apiBaseUrl } = {}) {
    accountApiBaseUrl = apiBaseUrl || null;
}

const loginToken = () => {
    try {
        return globalThis.localStorage?.getItem('token') || null;
    } catch (e) {
        return null;
    }
};

const loginUser = () => {
    try {
        return JSON.parse(globalThis.localStorage?.getItem('user') || 'null');
    } catch (e) {
        return null;
    }
};

/** The account library when the user is logged in and the account API is known, otherwise the browser library. */
export function currentCableLibrary() {
    if (accountApiBaseUrl && loginToken()) {
        return accountLibrary({ apiBaseUrl: accountApiBaseUrl, getToken: loginToken, user: loginUser() });
    }
    return browserLibrary();
}

globalThis.ElectrisimCableLibrary = { listCables, getCable, saveCable, deleteCable, exportLibrary, importLibrary, cableSummary, currentCableLibrary };
