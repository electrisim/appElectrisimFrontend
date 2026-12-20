// cableLibrary.js - the user's library of cable constructions for the IEC 60287 rating
//
// Each entry is a whole model of the rating (system values, cable layer by layer, installation, options) under a
// name, kept in this browser like the user's line and transformer types (localStorage). The library can be exported
// to a JSON file and imported on another computer or by a colleague.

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
 * Add the cables of an exported library (or of a list of entries, or one model with a cable name) to the library.
 * Cables whose name is taken are replaced with { replace: true }, otherwise skipped.
 */
export function importLibrary(text, storage, { replace = false, now = new Date() } = {}) {
    let data;
    try {
        data = typeof text === 'string' ? JSON.parse(text) : text;
    } catch (e) {
        throw new Error(`The file is not valid JSON (${e.message}).`);
    }
    let entries;
    if (data && data.format === CABLE_LIBRARY_FORMAT && Array.isArray(data.cables)) entries = data.cables;
    else if (Array.isArray(data)) entries = data;
    else if (data && data.cable && Array.isArray(data.cable.layers)) {
        entries = [{ name: data.cable.name || 'Imported cable', saved: now.toISOString(), study: data }];
    } else {
        throw new Error('The file holds no cables: export a cable library from Electrisim, or copy a model as JSON.');
    }
    const all = readAll(storage);
    const out = { added: 0, replaced: 0, skipped: 0, invalid: 0 };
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

globalThis.ElectrisimCableLibrary = { listCables, getCable, saveCable, deleteCable, exportLibrary, importLibrary, cableSummary };
