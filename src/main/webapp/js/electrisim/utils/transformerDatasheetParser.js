// transformerDatasheetParser.js - read two- and three-winding transformer parameters from the
// text of a manufacturer datasheet (the transformer counterpart of cableDatasheetParser.js).
//
// Works on the rows that buildRows() makes from the pdf.js text items. Three layouts are read:
//   - product sheets: one "label | value | unit" row per parameter (EN, DE, NL, FR, PL, ES, IT);
//   - three-winding sheets: values per winding (HV / MV / LV, primary / secondary / tertiary)
//     and per winding pair (HV-MV, HV-LV, MV-LV), in rows or in columns under a winding header;
//   - rating tables: one row per rated power (kVA) with no-load losses, load losses, impedance
//     and no-load current in columns; the user picks the rating (applyRatingEntry).
// Every value keeps its source (page, printed text, column) and the conditions printed with it:
// reference temperature of the losses, reference power of the impedance, cooling stage, tap.
//
// No AI and no network. Scanned datasheets and unusual layouts go through the AI route, which
// returns the same structure through parametersFromAiJson().
//
// Pure functions only (no DOM), so scripts/transformer-datasheet.test.js runs them in Node.

import {
    buildRows, rowsFromPlainText, parseNumber, detectDecimalComma, labelValuePairs, normaliseLabel, parseAiAnswerText, isProse,
} from './cableDatasheetParser.js?v=7b2e684583';

export { buildRows, rowsFromPlainText, parseAiAnswerText };

/** Parameters the reader looks for. windings: 2 or 3 = only for that transformer kind. */
export const TRAFO_PARAMETERS = {
    type_designation: { label: 'Type designation', quantity: 'text' },
    manufacturer: { label: 'Manufacturer', quantity: 'text' },
    sn: { label: 'Rated power', quantity: 'power', windings: 2 },
    sn_hv: { label: 'Rated power, HV winding', quantity: 'power', windings: 3 },
    sn_mv: { label: 'Rated power, MV winding', quantity: 'power', windings: 3 },
    sn_lv: { label: 'Rated power, LV winding', quantity: 'power', windings: 3 },
    un_hv: { label: 'Rated voltage HV', quantity: 'voltage' },
    un_mv: { label: 'Rated voltage MV', quantity: 'voltage', windings: 3 },
    un_lv: { label: 'Rated voltage LV', quantity: 'voltage' },
    frequency: { label: 'Rated frequency', quantity: 'frequency' },
    vector_group: { label: 'Vector group', quantity: 'text' },
    uk: { label: 'Short-circuit impedance uk', quantity: 'percent', windings: 2 },
    ur: { label: 'Resistive part of uk (ur)', quantity: 'percent', windings: 2 },
    pk: { label: 'Load losses Pk', quantity: 'loss', windings: 2 },
    uk_hv_mv: { label: 'uk HV-MV', quantity: 'percent', windings: 3 },
    uk_mv_lv: { label: 'uk MV-LV', quantity: 'percent', windings: 3 },
    uk_hv_lv: { label: 'uk HV-LV', quantity: 'percent', windings: 3 },
    ur_hv_mv: { label: 'ur HV-MV', quantity: 'percent', windings: 3 },
    ur_mv_lv: { label: 'ur MV-LV', quantity: 'percent', windings: 3 },
    ur_hv_lv: { label: 'ur HV-LV', quantity: 'percent', windings: 3 },
    pk_hv_mv: { label: 'Load losses HV-MV', quantity: 'loss', windings: 3 },
    pk_mv_lv: { label: 'Load losses MV-LV', quantity: 'loss', windings: 3 },
    pk_hv_lv: { label: 'Load losses HV-LV', quantity: 'loss', windings: 3 },
    p0: { label: 'No-load losses P0', quantity: 'loss' },
    i0: { label: 'No-load current I0', quantity: 'percent' },
    uk0: { label: 'Zero-sequence impedance', quantity: 'percent', windings: 2 },
    tap_range: { label: 'Tapping range', quantity: 'text' },
    tap_changer: { label: 'Tap changer', quantity: 'text' },
    cooling: { label: 'Cooling', quantity: 'text' },
    ref_temp: { label: 'Reference temperature of the losses', quantity: 'temperature' },
};

export const CANONICAL_UNIT = {
    power: 'MVA', loss: 'kW', percent: '%', voltage: 'kV', frequency: 'Hz', temperature: '°C', text: '',
};

const UNIT_FACTORS = {
    power: { mva: 1, kva: 0.001, va: 1e-6 },
    loss: { kw: 1, w: 0.001, mw: 1000 },
    percent: { '%': 1 },
    voltage: { kv: 1, v: 0.001 },
    frequency: { hz: 1 },
    temperature: { c: 1 },
};

const NUMBER_RX = /-?\d[\d.,  ]*\d|-?\d/;
const UNIT_RX = /^\s*(MVA|kVA|KVA|VA|MW|kW|KW|W|kV|KV|V|Hz|HZ|°\s*C|ºC|%)(?![A-Za-z])/i;
/** A cell that holds only a unit ("kV", "%", "W"): a unit column or a unit printed above/below. */
export const UNIT_ONLY_RX = /^\s*[([]?\s*(MVA|kVA|KVA|VA|MW|kW|KW|W|kV|KV|V|Hz|°\s*C|ºC|%)\s*[)\]]?\s*$/i;

function unitKey(u) {
    const s = String(u || '').replace(/\s+/g, '').toLowerCase().replace('º', '°');
    if (s === '°c' || s === 'c') return 'c';
    return s;
}

/**
 * Parse a printed value. Returns { ok, value, unit, rawValue, rawUnit, factor, reason, assumed }.
 * unitHint: a unit found in the label, the column header or a unit cell next to the value.
 */
/**
 * A number in a decimal-comma document, except "20,000 V" or "1,250 kVA"-style thousands groups before a
 * V, VA, kVA or W: no datasheet prints 20 V or 1.25 kVA with three decimals (kW and MVA can be 4,600).
 */
function readNumber(numText, decimalComma, unitText = '') {
    const t = String(numText).trim();
    if (decimalComma && /^\d{1,3}(,\d{3})+$/.test(t) && /^\s*(V|VA|kVA|W)\b/.test(unitText)) return Number(t.replace(/,/g, ''));
    return parseNumber(t, decimalComma);
}

export function parseTrafoQuantity(text, quantity, { decimalComma = false, unitHint = '' } = {}) {
    const raw = String(text ?? '').trim();
    if (quantity === 'text') return raw ? { ok: true, value: raw, unit: '', rawValue: raw, rawUnit: '', factor: 1 } : { ok: false, reason: 'empty' };
    const m = raw.match(NUMBER_RX);
    if (!m) return { ok: false, reason: 'no number', rawValue: raw };
    const after = raw.slice(m.index + m[0].length);
    const num = readNumber(m[0], decimalComma, after);
    if (!Number.isFinite(num)) return { ok: false, reason: 'unreadable number', rawValue: raw };
    const tok = after.match(UNIT_RX);
    let rawUnit = tok ? tok[1].trim() : '';
    let key = unitKey(rawUnit);
    const table = UNIT_FACTORS[quantity] || {};
    if (!(key in table) && unitHint) {
        const h = unitKey(String(unitHint).match(UNIT_RX)?.[1] || unitHint);
        if (h in table) { rawUnit = String(unitHint).trim(); key = h; }
    }
    if (key in table) {
        return { ok: true, value: num * table[key], unit: CANONICAL_UNIT[quantity], rawValue: m[0].trim(), rawUnit, factor: table[key] };
    }
    // No unit printed: some quantities are unambiguous.
    if (!rawUnit) {
        if (quantity === 'percent' && num > 0 && num < 100) return { ok: true, value: num, unit: '%', rawValue: m[0].trim(), rawUnit: '', factor: 1, assumed: '%' };
        if (quantity === 'frequency' && (num === 50 || num === 60)) return { ok: true, value: num, unit: 'Hz', rawValue: m[0].trim(), rawUnit: '', factor: 1, assumed: 'Hz' };
        if (quantity === 'temperature' && num > 0 && num < 250) return { ok: true, value: num, unit: '°C', rawValue: m[0].trim(), rawUnit: '', factor: 1, assumed: '°C' };
        if (quantity === 'voltage' && num > 0) {
            const inVolt = num >= 1000;
            return { ok: true, value: inVolt ? num / 1000 : num, unit: 'kV', rawValue: m[0].trim(), rawUnit: '', factor: inVolt ? 0.001 : 1, assumed: inVolt ? 'V' : 'kV' };
        }
    }
    return { ok: false, reason: rawUnit ? `unit "${rawUnit}" not recognised` : 'no unit printed', rawValue: m[0].trim(), rawUnit, value: num };
}

// ---------------------------------------------------------------------------------------------
// Vector group, tapping range, voltage lists
// ---------------------------------------------------------------------------------------------

const VG_RX = /\b(YN|Y|D|ZN|Z)(?:0)?[\s-]?(yn|y|d|zn|z)[\s-]?(\d{1,2})(?:[\s-]?(yn|y|d|zn|z)[\s-]?(\d{1,2}))?(?![A-Za-z\d])/;

/**
 * "Dyn11" -> { hv: 'D', w2: 'yn', clock2: 11, letters: 'Dyn', shift2: 330 }
 * "YNyn0d5" -> { ..., w3: 'd', clock3: 5, letters: 'YNynd', shift2: 0, shift3: 150 }
 * Letters without clock numbers are what pandapower expects in vector_group; the clock number
 * becomes the phase shift (clock x 30 degrees, LV lagging HV).
 */
export function parseVectorGroup(text) {
    const m = String(text || '').match(VG_RX);
    if (!m) return null;
    const hv = m[1].toUpperCase();
    const w2 = m[2].toLowerCase();
    const clock2 = Number(m[3]);
    if (!(clock2 >= 0 && clock2 <= 11)) return null;
    const out = { raw: m[0].trim(), hv, w2, clock2, shift2: clock2 * 30, letters: hv === 'YN' || hv === 'ZN' ? hv.slice(0, 1) + 'N' + w2 : hv + w2 };
    out.letters = (hv === 'YN' ? 'YN' : hv === 'ZN' ? 'ZN' : hv) + w2;
    if (m[4]) {
        const clock3 = Number(m[5]);
        if (clock3 >= 0 && clock3 <= 11) {
            out.w3 = m[4].toLowerCase();
            out.clock3 = clock3;
            out.shift3 = clock3 * 30;
            out.letters += out.w3;
        }
    }
    return out;
}

const NUM = '(\\d+(?:[.,]\\d+)?)';
const X = '\\s*[x×*]\\s*';

/**
 * Tapping range: "±2x2.5%", "+/- 2 x 2,5 %", "-2+2x2.5%", "+3/-1 x 2.5 %", "+4 -12 x 1.25%",
 * "+2x2.5% / -2x2.5%", "5 steps ±2.5%", "± 8 × 1,25 %".
 * Returns { ok, tapMin, tapMax, stepPercent, raw } or { ok: false, reason, raw }.
 */
export function parseTapRange(text, decimalComma = false) {
    const t = String(text || '').replace(/[−–]/g, '-').replace(/\+\s*\/\s*-|\+\s*-(?=\s*\d+\s*[x×*])/g, '±');
    const num = (s) => parseNumber(s, decimalComma);
    let m = t.match(new RegExp(`±\\s*(\\d+)${X}${NUM}\\s*%`));
    if (m) return { ok: true, tapMin: -Number(m[1]), tapMax: Number(m[1]), stepPercent: num(m[2]), raw: m[0] };
    m = t.match(new RegExp(`\\+\\s*(\\d+)${X}${NUM}\\s*%[^\\d+-]*[/,;]?\\s*-\\s*(\\d+)${X}${NUM}\\s*%`));
    if (m) return { ok: true, tapMin: -Number(m[3]), tapMax: Number(m[1]), stepPercent: num(m[2]), raw: m[0] };
    m = t.match(new RegExp(`-\\s*(\\d+)\\s*[/,]?\\s*\\+\\s*(\\d+)${X}${NUM}\\s*%`));
    if (m) return { ok: true, tapMin: -Number(m[1]), tapMax: Number(m[2]), stepPercent: num(m[3]), raw: m[0] };
    m = t.match(new RegExp(`\\+\\s*(\\d+)\\s*[/,]?\\s*-\\s*(\\d+)${X}${NUM}\\s*%`));
    if (m) return { ok: true, tapMin: -Number(m[2]), tapMax: Number(m[1]), stepPercent: num(m[3]), raw: m[0] };
    // "5 steps ±2.5 %" / "5 positions ± 5 %": positions and a percentage
    const pos = t.match(/(\d+)\s*(?:steps?|positions?|stappen|stufen|stellungen|positions|pozycj\w*|zaczep\w*)/i);
    const pc = t.match(new RegExp(`±\\s*${NUM}\\s*%`));
    if (pos && pc) {
        const N = Number(pos[1]);
        const p = num(pc[1]);
        if (N >= 3 && N % 2 === 1 && p > 0) {
            const n = (N - 1) / 2;
            const step = n * p <= 15 ? p : (p / n);
            return { ok: true, tapMin: -n, tapMax: n, stepPercent: Number(step.toPrecision(4)), raw: `${pos[0]} ${pc[0]}` };
        }
    }
    if (pc) return { ok: false, reason: 'range printed without the number of steps', raw: pc[0] };
    return { ok: false, reason: 'no tapping range recognised', raw: t.trim() };
}

const TAP_EXPR_RX = /(?:±|\+\s*\/\s*-)\s*\d+\s*[x×*]\s*\d+(?:[.,]\d+)?\s*%|[+-]\s*\d+\s*[x×*]\s*\d+(?:[.,]\d+)?\s*%/g;

/**
 * "20/0.4 kV" -> [20, 0.4]; "20 000 / 400 V" -> [20, 0.4]; "110 ± 8x1.25% / 21 / 10.5 kV" -> [110, 21, 10.5]
 * (kV), with the tapping expression returned separately.
 */
export function parseVoltageList(text, decimalComma = false) {
    const raw = String(text || '');
    const taps = raw.match(TAP_EXPR_RX) || [];
    const clean = raw.replace(TAP_EXPR_RX, ' ');
    const unitM = clean.match(/(kV|V)\b(?![^/]*\d)/i) || clean.match(/\b(kV|V)\b/i);
    const defaultFactor = unitM ? (unitM[1].toLowerCase() === 'v' ? 0.001 : 1) : null;
    const parts = clean.split('/').map(s => s.trim()).filter(Boolean);
    const values = [];
    for (const part of parts) {
        const m = part.match(NUMBER_RX);
        if (!m) return null;
        const own = part.slice(m.index + m[0].length).match(/^\s*(kV|V)\b/i);
        const n = readNumber(m[0], decimalComma, own ? own[1] : (unitM?.[1] === 'V' ? 'V' : ''));
        if (!Number.isFinite(n)) return null;
        const f = own ? (own[1].toLowerCase() === 'v' ? 0.001 : 1) : defaultFactor;
        values.push({ n, f });
    }
    if (values.length < 2) return null;
    // No unit at all: V if the numbers are large.
    const out = values.map(({ n, f }) => (f != null ? n * f : (n >= 1000 ? n / 1000 : n)));
    return { values: out, tapText: taps.join(' '), assumed: defaultFactor == null };
}

// ---------------------------------------------------------------------------------------------
// Windings and winding pairs
// ---------------------------------------------------------------------------------------------

const WINDING_TOKENS = [
    ['ter', /tertiary|terti[äa]r|tertiair|tertiaire|terciari|terziari|stabili[sz]|\bTV\b|\bW3\b|winding 3|wicklung 3/i],
    ['hv', /\bH\.?V\.?\b|high[- ]?voltage|\bprimary\b|\bprim\b\.?|\bOS\b|oberspannung|hoogspanning|haute tension|\bHT\b|g[óo]rn\w* (napi|stron)|pierwotn|alta tensi|\bAT\b|\bW1\b|winding 1|wicklung 1|\bHS\b/],
    ['mv', /\bM\.?V\.?\b|medium[- ]?voltage|mittelspannung|middenspanning|moyenne tension|\bMT\b|\bMS\b|[śs]redni\w* napi|media tensi|\bW2\b|winding 2|wicklung 2|\bLV\s*1\b/],
    ['sec', /\bsecondary\b|\bsec\b\.?|sekund[äa]r|secundair|secondaire|wt[óo]rn|secundari|secondari/i],
    ['lv', /\bL\.?V\.?\b|low[- ]?voltage|\bUS\b|unterspannung|laagspanning|basse tension|\bBT\b|doln\w* (napi|stron)|baja tensi|bassa tensi|\bLV\s*2\b|\bNS\b/],
];
// Case-insensitive words; short upper-case codes (OS, US, MS, HT, BT, AT) only as printed.
const WINDING_WORDS_CI = [
    ['hv', /high[- ]?voltage|\bprimary\b|oberspannung|hoogspanning|haute tension|pierwotn|alta tensi|\bhv\b|\bh\.v\./i],
    ['mv', /medium[- ]?voltage|mittelspannung|middenspanning|moyenne tension|media tensi|\bmv\b/i],
    ['lv', /low[- ]?voltage|unterspannung|laagspanning|basse tension|baja tensi|bassa tensi|\blv\b|\bl\.v\./i],
];

/** Winding tokens in a text, in order of appearance: [{ w: 'hv'|'mv'|'lv'|'sec'|'ter', at }]. */
function windingTokens(text) {
    const s = String(text || '');
    const found = [];
    const seen = new Set();
    const push = (w, at) => { if (!seen.has(at)) { seen.add(at); found.push({ w, at }); } };
    for (const [w, rx] of WINDING_TOKENS) {
        const g = new RegExp(rx.source, rx.flags.includes('g') ? rx.flags : rx.flags + 'g');
        let m;
        while ((m = g.exec(s))) push(w, m.index);
    }
    for (const [w, rx] of WINDING_WORDS_CI) {
        const g = new RegExp(rx.source, 'gi');
        let m;
        while ((m = g.exec(s))) if (!found.some(f => Math.abs(f.at - m.index) < 3)) push(w, m.index);
    }
    // Pair codes: "1-2", "P-T", "H-X", "Z12"
    const codes = { 1: 'hv', 2: 'mv', 3: 'lv', P: 'hv', S: 'mv', T: 'lv', H: 'hv', X: 'mv', Y: 'lv' };
    const pc = s.match(/\b([123PSTHXY])\s*[-–/]\s*([123PSTHXY])\b/) || s.match(/\b(?:uk|ek|ez|z|x|u_k)\s*([123])([123])\b/i);
    if (pc && codes[pc[1]] && codes[pc[2]] && codes[pc[1]] !== codes[pc[2]]) {
        return [{ w: codes[pc[1]], at: pc.index, code: true }, { w: codes[pc[2]], at: pc.index + 1, code: true }];
    }
    return found.sort((a, b) => a.at - b.at);
}

/**
 * Resolve winding names for the transformer kind. Two-winding: everything below HV is LV.
 * Three-winding: secondary = MV, tertiary = LV; "LV" is the middle winding when the document
 * calls the third one tertiary and has no MV.
 */
export function makeWindingResolver(mode, docText = '') {
    const hasTer = /tertiary|terti[äa]r|tertiair|tertiaire|stabili[sz]|\bTV\b/i.test(docText);
    const hasMv = /\bMV\b|medium[- ]?voltage|mittelspannung|middenspanning|\bLV\s*1\b/i.test(docText);
    return (w) => {
        if (!w) return null;
        if (mode !== '3w') return w === 'hv' ? 'hv' : 'lv';
        if (w === 'hv') return 'hv';
        if (w === 'mv' || w === 'sec') return 'mv';
        if (w === 'ter') return 'lv';
        if (w === 'lv') return hasTer && !hasMv ? 'mv' : 'lv';
        return null;
    };
}

const PAIR_KEY = { 'hv|mv': 'hv_mv', 'mv|hv': 'hv_mv', 'mv|lv': 'mv_lv', 'lv|mv': 'mv_lv', 'hv|lv': 'hv_lv', 'lv|hv': 'hv_lv' };

/** Windings and pair named in a label: { windings: ['hv', ...], pair: 'hv_mv' | null }. */
export function windingsIn(text, resolve) {
    const toks = windingTokens(text);
    const ws = [];
    for (const t of toks) {
        const w = t.code ? t.w : resolve(t.w);
        if (w && !ws.includes(w)) ws.push(w);
    }
    const pair = ws.length >= 2 ? PAIR_KEY[`${ws[0]}|${ws[1]}`] || null : null;
    return { windings: ws, pair };
}

// ---------------------------------------------------------------------------------------------
// Conditions printed with a value
// ---------------------------------------------------------------------------------------------

const COOLING_RX = /\b(ONAN|ONAF|OFAF|ODAF|OFWF|ODWF|KNAN|KNAF|KFAF|ANAN|ANAF|AN|AF)\b/g;

/** Conditions in a label or value: temperature, reference power, cooling stage, tap, voltage %. */
export function parseTrafoConditions(text, decimalComma = false) {
    const s = String(text || '');
    const c = {};
    const t = s.match(/(\d{2,3})\s*°\s*C|(\d{2,3})\s*ºC|\bat\s+(\d{2,3})\s*C\b/i);
    if (t) c.temperatureC = Number(t[1] || t[2] || t[3]);
    const r = s.match(/(?:ref(?:erred|\.)?\s*(?:to)?|base[d]?(?:\s+on)?|bezogen auf|basis|bei|on|at|@)\s*:?\s*(\d+(?:[.,]\d+)?)\s*(MVA|kVA)\b/i)
        || s.match(/\(\s*(\d+(?:[.,]\d+)?)\s*(MVA|kVA)\s*(?:base)?\s*\)/i);
    if (r) {
        const v = parseNumber(r[1], decimalComma);
        if (Number.isFinite(v)) c.refPowerMva = /kva/i.test(r[2]) ? v / 1000 : v;
    }
    const cool = s.match(COOLING_RX);
    if (cool && cool.length === 1) c.cooling = cool[0];
    if (/(principal|nominal|rated|middle|mid|neutral|main)\s*(tap|tapping|position)|tap\s*(position\s*)?(nom|0\b|mid)/i.test(s)) c.tap = 'principal';
    else if (/(min(imum)?|lowest)\s*(tap|tapping|position)|tap\s*(position\s*)?min/i.test(s)) c.tap = 'min';
    else if (/(max(imum)?|highest)\s*(tap|tapping|position)|tap\s*(position\s*)?max/i.test(s)) c.tap = 'max';
    const v = s.match(/(\d{2,3})\s*%\s*(?:of\s*)?(?:u\s*n|un|ur|rated voltage|voltage|spannung|v\s*n)/i);
    if (v) c.voltagePercent = Number(v[1]);
    return c;
}

/** Conditions in words, for the review table. */
export function describeTrafoConditions(c = {}) {
    if (c.text) return c.text;
    const parts = [];
    if (c.temperatureC != null) parts.push(`${c.temperatureC} °C`);
    if (c.refPowerMva != null) parts.push(`ref. ${c.refPowerMva >= 1 ? `${c.refPowerMva} MVA` : `${Math.round(c.refPowerMva * 1000)} kVA`}`);
    if (c.cooling) parts.push(c.cooling);
    if (c.tap) parts.push(`${c.tap} tap`);
    if (c.voltagePercent) parts.push(`at ${c.voltagePercent} % voltage`);
    if (c.note) parts.push(c.note);
    return parts.join(', ');
}

// ---------------------------------------------------------------------------------------------
// Label dictionary
// ---------------------------------------------------------------------------------------------

const LOSS = /(loss|verlust|verlies|pertes?|strat|p[ée]rdida|perdit)/;
const NOLOAD = /(no[- ]?load|unloaded|off[- ]?load loss|leerlauf|nullast|onbelast|nullast|[àa] vide|ja[łl]ow|bieg(u)? ja[łl]ow|en vac[ií]o|a vuoto|iron|core|ijzer|eisen|fer\b|\bp\s*0\b|\bp\s*o\b|\bpfe\b)/;
const CURRENT = /(current|strom|stroom|courant|pr[ąa]d|corriente|corrente|\bi\s*0\b|\bi\s*o\b|magneti[sz]ing|exciting|excitation)/;
const LOADLOSS = /(load|copper|short[- ]?circuit|winding|last|belasting|kortsluit|kurzschluss|charge|court[- ]?circuit|obci[ąa][żz]|zwarci|carga|cortocircuito|carico|\bpk\b|\bpcu\b|\bpcc\b|\bp\s*k\b)/;
const IMPEDANCE = /(impedance|impedanz|impedantie|imp[ée]dance|impedancj|impedancia|impedenza|\bu\s*k\b|\bu_k\b|\buk%?|\bvk\b|\bucc\b|\bz\s*%|\bz\s*k\b|\bez\b|\bek\b|short[- ]?circuit voltage|kurzschlussspannung|kortsluitspanning|tension de court[- ]?circuit|napi[ęe]cie zwarcia|tensi[oó]n de cortocircuito|tensione di cortocircuito|percentage impedance|per ?cent impedance)/;
const RESISTIVE = /(resistive|ohmic|ohmsche|ohmse|r[ée]sistive|czynn|\bu\s*r\b|\bukr\b|\bu_r\b|\bvkr\b|\buk\s*r\b)/;
const ZERO = /(zero[- ]?sequence|nullsystem|nulvolgorde|homopolai|zerow|homopolar|\bz\s*0\b|\bx\s*0\b)/;
const POWER = /(rated (power|capacity|output)|nominal (power|rating|capacity)|power rating|rated kva|\bkva rating|capacity|bemessungsleistung|nennleistung|nominaal vermogen|vermogen|puissance|moc znamionowa|moc\b|potencia|potenza|\bsn\b|\bs\s*r\b|^power|^rating|rated (mva|kva))/;
const VOLTAGE = /(voltage|spannung|spanning|tension|napi[ęe]ci|tensi[oó]n|tensione|\bu\s*n\b|\bun\b|\bur\b|\bv\s*n\b|\bratio\b|[üu]bersetzung|overzetting|przek[łl]adni)/;
const NOT_VOLTAGE = /(insulation|isolation|isolier|isolatie|izolac|impulse|lightning|withstand|\bbil\b|\bli\b|\bac test|applied|induced|1\s*min|highest voltage|\bum\b|max(imum)? system|test|class|klasse|drop|regulation|short[- ]?circuit|kurzschluss|impedance|kortsluit|court|zwarci|cortocircuito|step|tap|ripple|aux|control|motor|fan|supply)/;
const NOT_POWER = /(sound|noise|acoustic|loss|verlust|short[- ]?circuit (power|apparent)|network|grid|netz|fault level|aux|fan|pump|motor|reactive|power factor|cos)/;

/** Family a normalised label belongs to, or null. */
export function matchTrafoLabel(nl, valueText = '') {
    const v = String(valueText || '');
    if (/(sound|noise|weight|gewicht|masse|dimension|length|width|height|abmess|oil volume|ölmenge|total mass|bushing|paint|colou?r|altitude|ambient|ip\d|protection|standard|norm\b|insulation level|isolation level|temperature rise|übertemperatur|efficiency|wirkungsgrad|rendement|sprawno)/.test(nl)) {
        if (!/reference temp|bezugstemp/.test(nl)) return null;
    }
    if (LOSS.test(nl) && NOLOAD.test(nl)) return 'p0';
    if (CURRENT.test(nl) && NOLOAD.test(nl) && !LOSS.test(nl)) return 'i0';
    if (/\b(p\s*0|p\s*o|pfe)\b/.test(nl) && !/\d/.test(nl.replace(/\bp\s*0\b|\bp\s*o\b/g, ''))) return 'p0';
    if (/\b(i\s*0|i\s*o)\b/.test(nl) && /%/.test(v + nl)) return 'i0';
    if (ZERO.test(nl) && (IMPEDANCE.test(nl) || /\bz\s*0\b/.test(nl))) return 'uk0';
    if (LOSS.test(nl) && LOADLOSS.test(nl)) return 'pk';
    if (LOSS.test(nl) && /^(losses?|verluste?)\b/.test(nl) && /\b(at|bei|@)?\s*\d{2,3}\s*°/.test(nl)) return 'pk';
    if (RESISTIVE.test(nl) && (IMPEDANCE.test(nl) || /\bu\s*r\b|\bukr\b/.test(nl))) return 'ur';
    if (IMPEDANCE.test(nl) && !/(withstand|duration|ability|power of the (network|system)|network|grid|netz|current|strom|courant|pr[ąa]d|corriente|apparent power|dauer|time|tijd)/.test(nl)) return 'uk';
    if (/(vector group|connection group|group of connection|connection symbol|vector symbol|schaltgruppe|schakelgroep|couplage|groupe de couplage|grupa po[łl][ąa]cze|grupo de conexi|gruppo vettoriale|^connection$|^vector$|^group$)/.test(nl)) return 'vector_group';
    if (/(frequen|frequenz|cz[ęe]stotliw|frecuencia)/.test(nl) && !/(sound|noise|test|harmonic)/.test(nl)) return 'frequency';
    if (/(tap(ping)?|tap[- ]?changer|regulation range|voltage regulation|anzapf|stufenschalter|umsteller|regelbereich|aftak|prises|r[ée]glage|zakres regulacji|odczep|prze[łl][ąa]cznik zaczep|tomas|regolazione|commutatore)/.test(nl)) {
        if (/(type|kind|art\b|on[- ]?load|off[- ]?(load|circuit)|oltc|detc|octc)/.test(nl) && !/range|bereich|steps?|%/.test(nl + v)) return 'tap_changer';
        return 'tap_range';
    }
    if (/(cooling|k[üu]hlung|koeling|kühlart|refroidissement|ch[łl]odzeni|refrigeraci|raffreddamento)/.test(nl)) return 'cooling';
    if (/(reference temp|bezugstemp|referentietemp|temp[ée]rature de r[ée]f[ée]rence|temperatura odniesienia)/.test(nl)) return 'ref_temp';
    if (POWER.test(nl) && !NOT_POWER.test(nl)) return 'sn';
    if (VOLTAGE.test(nl) && !NOT_VOLTAGE.test(nl)) return 'un';
    if (/^(type|typ|transformer type|transformer|model|designation|type designation|bezeichnung|typebenaming|d[ée]signation|oznaczenie|product)$/.test(nl)) return 'type_designation';
    if (/^(manufacturer|hersteller|fabrikant|fabricant|producent|fabricante|costruttore|make)$/.test(nl)) return 'manufacturer';
    return null;
}

const PAIRED = new Set(['uk', 'ur', 'pk']);
const PER_WINDING = new Set(['sn', 'un']);
const TEXT_FAMILIES = new Set(['type_designation', 'manufacturer', 'vector_group', 'tap_range', 'tap_changer', 'cooling']);

const REF_POWER_RX = /(reference|base|bezug|referentie|odniesieni|r[ée]f[ée]rence|referencia|riferimento|related to|referred to)\b.*(power|mva|kva|leistung|vermogen|puissance|moc|potencia|potenza)|^(s\s*ref|sref|s\s*base)\b/;

/** Column-table header: winding or pair names, or parameter families. */
function headerKind(cells, resolve) {
    if (cells.length < 2) return null;
    const body = /^(winding|windings|wicklung|wikkeling|enroulement|uzwojeni|devanado|avvolgiment|side|seite|zijde|c[oô]t[ée]|parameter|item|description)s?$/i.test(cells[0].text) ? cells.slice(1) : cells;
    if (body.length < 2) return null;
    const asPairs = body.map(c => windingsIn(c.text, resolve).pair);
    if (asPairs.every(Boolean) && new Set(asPairs).size === asPairs.length) return { kind: 'pair', cols: body.map((c, i) => ({ ...c, pair: asPairs[i] })) };
    const asW = body.map(c => {
        const ws = windingsIn(c.text, resolve).windings;
        return ws.length === 1 && c.text.length < 40 && !/\d/.test(c.text.replace(/\b(W|LV\s*)[123]\b/g, '')) ? ws[0] : null;
    });
    if (asW.every(Boolean) && new Set(asW).size === asW.length) return { kind: 'winding', cols: body.map((c, i) => ({ ...c, winding: asW[i] })) };
    const asFam = body.map(c => {
        const nl = normaliseLabel(c.text);
        // "Reference power (MVA)": the power the uk and Pk of the row are referred to.
        if (REF_POWER_RX.test(nl)) return 'ref_power';
        const f = matchTrafoLabel(nl);
        return PAIRED.has(f) ? f : null;
    });
    if (asFam.filter(f => f && f !== 'ref_power').length >= 2) return { kind: 'family', cols: body.map((c, i) => ({ ...c, family: asFam[i], unitHint: (c.text.match(/[([]\s*(kW|W|%|MVA|kVA)\s*[)\]]/i) || [])[1] || '' })) };
    return null;
}

const centre = (c) => (Number.isFinite(c.xEnd) && c.xEnd > c.x ? (c.x + c.xEnd) / 2 : c.x);

function nearestCol(cols, cell) {
    let best = null;
    let bd = Infinity;
    for (const col of cols) {
        const d = Math.abs(centre(col) - centre(cell));
        if (d < bd) { bd = d; best = col; }
    }
    return best;
}

/** Label cells and value cells of a row: label = leading cells without digits. */
function splitRowCells(row) {
    const cells = row.cells || [];
    if (!cells.length) return { label: '', valueCells: [] };
    let i = 0;
    while (i < cells.length - 1 && !/\d/.test(cells[i].text) && !UNIT_ONLY_RX.test(cells[i].text)) i++;
    if (i === 0) return { label: '', valueCells: cells.slice() };
    return { label: cells.slice(0, i).map(c => c.text).join(' '), valueCells: cells.slice(i) };
}

/** Join a value cell with a unit cell right after it ("630" | "kVA"). */
function valueTexts(valueCells) {
    const out = [];
    for (let i = 0; i < valueCells.length; i++) {
        const c = valueCells[i];
        if (UNIT_ONLY_RX.test(c.text)) {
            if (out.length && !UNIT_RX.test(out[out.length - 1].text.replace(NUMBER_RX, '').trim())) out[out.length - 1] = { ...out[out.length - 1], text: `${out[out.length - 1].text} ${c.text.replace(/[()[\]]/g, '').trim()}` };
            continue;
        }
        out.push({ ...c });
    }
    return out;
}

/** A unit printed alone on the row just above or below (vertically centred unit columns). */
function neighbourUnit(rows, i) {
    const row = rows[i];
    for (const j of [i - 1, i + 1]) {
        const r = rows[j];
        if (!r || r.page !== row.page || Math.abs(r.y - row.y) > (row.h || 8) * 1.7) continue;
        if (r.cells.length === 1 && UNIT_ONLY_RX.test(r.cells[0].text) && r.cells[0].x > (row.cells[0]?.x ?? 0) + 20) {
            return r.cells[0].text.replace(/[()[\]]/g, '').trim();
        }
    }
    return '';
}

const UNIT_IN_LABEL_RX = /[([]\s*(MVA|kVA|KVA|kW|KW|W|kV|KV|V|%|Hz|°\s*C)\s*[)\]]/;

function guessMedium(text) {
    const t = String(text || '');
    if (/cast[- ]?resin|dry[- ]?type|\bdry\b|trocken|giethars|r[ée]sine|[żz]ywic|\bseco\b|resina|\bAN\b|\bAF\b|\bANAN\b/i.test(t)) return 'dry';
    if (/\boil\b|liquid|ONAN|ONAF|OFAF|ODAF|KNAN|hermetic|\b[öo]l\b|[öo]lgef|olie|huile|olej|aceite|\bolio\b|mineral|ester/i.test(t)) return 'oil';
    return '';
}

/**
 * Extract transformer parameters from rows (buildRows or rowsFromPlainText).
 * mode: '2w' or '3w'. Returns { meta, params, decimalComma, rowsUsed, rowsTotal, catalogue }.
 * candidate: { key, value, unit, rawText, rawValue, rawUnit, page, label, conditions, column, columns, ok, reason, source }
 */
export function extractTransformerParameters(rows, { mode = '2w', decimalComma } = {}) {
    rows = rows || [];
    const allText = rows.map(r => r.text).join('\n');
    const dc = decimalComma ?? detectDecimalComma(allText);
    const resolve = makeWindingResolver(mode, allText);
    const params = {};
    const add = (cand) => {
        if (!TRAFO_PARAMETERS[cand.key]) return;
        const list = (params[cand.key] = params[cand.key] || []);
        if (list.some(c => c.rawText === cand.rawText && c.label === cand.label && (c.column ?? 0) === (cand.column ?? 0))) return;
        list.push({ column: 0, columns: 1, source: 'reader', conditions: {}, ...cand });
    };
    const numberCand = (key, text, base, unitHint = '') => {
        const q = TRAFO_PARAMETERS[key].quantity;
        const p = parseTrafoQuantity(text, q, { decimalComma: dc, unitHint });
        add({
            key, value: p.value, unit: p.unit ?? CANONICAL_UNIT[q], rawText: text, rawValue: p.rawValue, rawUnit: p.rawUnit, factor: p.factor,
            ok: !!p.ok, reason: p.reason || '', assumedUnit: p.assumed || '', ...base,
        });
    };

    let rowsUsed = 0;
    const catalogue = mode === '2w' ? findRatingTables(rows, dc) : null;
    const inTable = new Set();
    (catalogue?.tables || []).forEach(t => t.rowIndexes.forEach(i => inTable.add(i)));

    let header = null; // last winding / pair / family header row
    for (let i = 0; i < rows.length; i++) {
        if (inTable.has(i)) continue;
        const row = rows[i];
        if (header && (header.page !== row.page || i - header.index > 25)) header = null;
        const hk = headerKind(row.cells || [], resolve);
        if (hk && !(row.cells || []).some(c => /\d+(?:[.,]\d+)?\s*(%|kW|W|kV|MVA|kVA)\b/i.test(c.text))) {
            header = { ...hk, page: row.page, index: i };
            continue;
        }
        const { label: cellLabel, valueCells } = splitRowCells(row);
        const pairs = labelValuePairs(row);
        const useCells = cellLabel && valueCells.length >= 1 && (row.cells || []).length >= 2;
        const entries = useCells ? [{ label: cellLabel, cells: valueTexts(valueCells) }] : [];
        pairs.forEach((p, k) => { if (!(useCells && k === 0)) entries.push({ label: p.label, cells: p.values.map(v => ({ text: v, x: NaN })) }); });

        for (const { label, cells } of entries) {
            const nl = normaliseLabel(label);
            if (!nl || !cells.length) continue;
            const valueText = cells.map(c => c.text).join(' ');
            let family = matchTrafoLabel(nl, valueText);
            // Sentences of a brochure ("…36 kV, ensuring reliable performance…") are not parameter rows.
            if (family && isProse(label, valueText, TEXT_FAMILIES.has(family) ? 'text' : 'number')) continue;
            // Rows named by a winding pair under a header of families ("HV-MV | 12 % | 160 kW").
            if (!family && header?.kind === 'family') {
                const wp = windingsIn(label, resolve);
                if (wp.pair || (mode === '2w' && wp.windings.length)) {
                    const colOf = (cell) => (Number.isFinite(cell.x) ? nearestCol(header.cols, cell) : null);
                    const refCell = cells.find(cell => colOf(cell)?.family === 'ref_power');
                    const refCol = refCell && colOf(refCell);
                    const ref = refCell && parseTrafoQuantity(refCell.text, 'power', { decimalComma: dc, unitHint: (refCol.text.match(/(MVA|kVA)/i) || [])[1] || 'MVA' });
                    cells.forEach((cell) => {
                        const col = colOf(cell);
                        if (!col?.family || col.family === 'ref_power') return;
                        const key = mode === '3w' ? `${col.family}_${wp.pair}` : col.family;
                        if (!TRAFO_PARAMETERS[key]) return;
                        const conditions = parseTrafoConditions(`${label} ${col.text}`, dc);
                        if (ref?.ok && ref.value > 0 && (col.family === 'uk' || col.family === 'ur' || col.family === 'pk')) {
                            conditions.refPowerMva = ref.value;
                            conditions.refPowerText = refCell.text;
                        }
                        numberCand(key, cell.text, { page: row.page, label: `${label} · ${col.text}`, conditions, table: true }, col.unitHint);
                    });
                    rowsUsed++;
                }
                continue;
            }
            if (!family) continue;
            const def0 = TRAFO_PARAMETERS[family] || { quantity: family === 'un' ? 'voltage' : 'power' };
            if (family === 'type_designation' || family === 'manufacturer') {
                add({ key: family, value: valueText, unit: '', rawText: valueText, rawValue: valueText, rawUnit: '', page: row.page, label, ok: true });
                rowsUsed++;
                continue;
            }
            const unitHint = (label.match(UNIT_IN_LABEL_RX) || [])[1] || neighbourUnit(rows, i) || '';
            const conditions = parseTrafoConditions(`${label} ${valueText}`, dc);
            const base = { page: row.page, label, conditions };
            rowsUsed++;

            if (family === 'vector_group') {
                const vg = parseVectorGroup(valueText) || parseVectorGroup(label);
                add({ key: 'vector_group', value: vg ? vg.raw : valueText, unit: '', rawText: valueText, rawValue: valueText, rawUnit: '', ok: !!vg, reason: vg ? '' : 'not a vector group', vg, ...base });
                continue;
            }
            if (family === 'tap_range') {
                const tr = parseTapRange(`${label} ${valueText}`, dc);
                const kind = /on[- ]?load|oltc|ultc|under load|unter last|onder belasting|en charge|pod obci/i.test(`${label} ${valueText}`) ? 'on-load'
                    : /off[- ]?(load|circuit)|de-?energi|detc|octc|nltc|no[- ]?load tap|spannungslos|stroomloos|hors tension|beznapi/i.test(`${label} ${valueText}`) ? 'off-circuit' : '';
                if (tr.ok || !kind) add({ key: 'tap_range', value: tr.ok ? tr.raw : valueText, unit: '', rawText: valueText, rawValue: valueText, rawUnit: '', ok: tr.ok, reason: tr.reason || '', tap: tr, ...base });
                if (kind) add({ key: 'tap_changer', value: kind, unit: '', rawText: valueText, rawValue: valueText, rawUnit: '', ok: true, ...base });
                continue;
            }
            if (family === 'tap_changer') {
                const kind = /on[- ]?load|oltc|ultc|under load|unter last|onder belasting|en charge|pod obci/i.test(valueText) ? 'on-load'
                    : /off[- ]?(load|circuit)|de-?energi|detc|octc|nltc|no[- ]?load|spannungslos|stroomloos|hors tension|beznapi/i.test(valueText) ? 'off-circuit' : valueText;
                add({ key: 'tap_changer', value: kind, unit: '', rawText: valueText, rawValue: valueText, rawUnit: '', ok: true, ...base });
                if (/±|\+\s*\/\s*-|x\s*\d/.test(valueText)) {
                    const tr = parseTapRange(valueText, dc);
                    if (tr.ok) add({ key: 'tap_range', value: tr.raw, unit: '', rawText: valueText, rawValue: valueText, rawUnit: '', ok: true, tap: tr, ...base });
                }
                continue;
            }
            if (family === 'cooling') {
                const cool = valueText.match(COOLING_RX);
                add({ key: 'cooling', value: cool ? cool.join('/') : valueText, unit: '', rawText: valueText, rawValue: valueText, rawUnit: '', ok: true, ...base });
                continue;
            }
            if (family === 'frequency' || family === 'ref_temp' || family === 'p0' || family === 'i0' || family === 'uk0') {
                if (family === 'i0' && /\d\s*A\b/.test(valueText) && !/%/.test(valueText + unitHint)) {
                    add({ key: 'i0', value: NaN, unit: '%', rawText: valueText, rawValue: valueText, rawUnit: 'A', ok: false, reason: 'printed in A: enter it in % of the rated current', ...base });
                    continue;
                }
                if (family === 'uk0' && mode === '3w') continue;
                const list = cells.filter(c => /\d/.test(c.text));
                list.forEach((cell, idx) => {
                    const cond = { ...conditions };
                    if (list.length > 1 && header?.kind === 'winding' && Number.isFinite(cell.x)) cond.note = `column ${nearestCol(header.cols, cell)?.text}`;
                    numberCand(family, cell.text, { ...base, conditions: cond, column: idx, columns: list.length }, unitHint);
                });
                continue;
            }

            const { windings, pair } = windingsIn(label, resolve);
            if (PER_WINDING.has(family)) {
                const q = family === 'sn' ? 'power' : 'voltage';
                if (family === 'un') {
                    // Tapping printed with the voltage: "110 ± 8 x 1.25 % kV"
                    const tr = parseTapRange(valueText, dc);
                    if (tr.ok) add({ key: 'tap_range', value: tr.raw, unit: '', rawText: valueText, rawValue: valueText, rawUnit: '', ok: true, tap: tr, page: row.page, label, conditions: {} });
                }
                if (windings.length === 1) {
                    const w = windings[0];
                    const key = family === 'sn' ? (mode === '3w' ? `sn_${w}` : 'sn') : `un_${w}`;
                    if (!TRAFO_PARAMETERS[key]) continue;
                    const texts = cells.filter(c => /\d/.test(c.text));
                    const cool = (label + ' ' + valueText).match(COOLING_RX) || [];
                    if (family === 'sn' && texts.length === 1 && /\//.test(texts[0].text) && cool.length >= 2) {
                        stageCandidates(key, texts[0].text, cool, base);
                    } else if (family === 'un' && texts.length === 1) {
                        const clean = texts[0].text.replace(TAP_EXPR_RX, ' ');
                        numberCand(key, clean, { ...base, rawText: texts[0].text }, unitHint);
                    } else {
                        texts.forEach((c, idx) => numberCand(key, c.text, { ...base, column: idx, columns: texts.length }, unitHint));
                    }
                    continue;
                }
                // No winding in the label: a list "20/0.4 kV", "40/40/13.3 MVA", cooling stages, or columns.
                const texts = cells.filter(c => /\d/.test(c.text));
                if (header?.kind === 'winding' && texts.length >= 2 && texts.every(c => Number.isFinite(c.x))) {
                    texts.forEach((cell) => {
                        const col = nearestCol(header.cols, cell);
                        const key = family === 'sn' ? (mode === '3w' ? `sn_${col.winding}` : 'sn') : `un_${col.winding}`;
                        if (TRAFO_PARAMETERS[key]) numberCand(key, cell.text, { ...base, label: `${label} · ${col.text}` }, unitHint);
                    });
                    continue;
                }
                const joined = texts.map(c => c.text).join(' ');
                if (family === 'un') {
                    const vl = parseVoltageList(joined + (unitHint && !/\b(k?V)\b/i.test(joined) ? ` ${unitHint}` : ''), dc);
                    if (vl) {
                        if (vl.tapText) {
                            const tr = parseTapRange(vl.tapText, dc);
                            if (tr.ok) add({ key: 'tap_range', value: tr.raw, unit: '', rawText: joined, rawValue: joined, rawUnit: '', ok: true, tap: tr, page: row.page, label, conditions: {} });
                        }
                        const order = vl.values.length === 3 ? ['un_hv', 'un_mv', 'un_lv'] : vl.values.length === 2 ? ['un_hv', 'un_lv'] : null;
                        if (order && (mode === '3w' || order.length === 2)) {
                            order.forEach((key, idx) => add({ key, value: vl.values[idx], unit: 'kV', rawText: joined, rawValue: joined, rawUnit: '', ok: true, assumedUnit: vl.assumed ? 'kV/V' : '', ...base, column: idx, columns: order.length, conditions: { note: `${idx + 1} of ${order.length} in "${joined}"` } }));
                        }
                    }
                    continue;
                }
                // Rated power without winding ("Power transformer 110/21 kV" is a title with voltages, not a rating).
                if (/\d\s*k?V\b/i.test(joined) && !/VA\b/i.test(joined)) continue;
                const cool = (label + ' ' + joined).match(COOLING_RX) || [];
                if (texts.length === 1 && /\//.test(joined)) {
                    if (cool.length >= 2) {
                        stageCandidates(mode === '3w' ? 'sn_hv' : 'sn', joined, cool, base);
                        continue;
                    }
                    const parts = joined.split('/');
                    const unit = (joined.match(/(MVA|kVA|VA)\b/i) || [])[1] || unitHint;
                    if (mode === '3w' && parts.length === 3) {
                        ['sn_hv', 'sn_mv', 'sn_lv'].forEach((key, idx) => numberCand(key, `${parts[idx].replace(/(MVA|kVA|VA)\b/i, '')} ${unit}`, { ...base, rawText: joined, column: idx, columns: 3 }));
                        continue;
                    }
                    parts.forEach((p, idx) => numberCand(mode === '3w' ? 'sn_hv' : 'sn', `${p.replace(/(MVA|kVA|VA)\b/i, '')} ${unit}`, { ...base, rawText: joined, column: idx, columns: parts.length, conditions: { ...conditions, note: `${idx + 1} of ${parts.length} in "${joined}"` } }));
                    continue;
                }
                texts.forEach((c, idx) => numberCand(mode === '3w' ? 'sn_hv' : 'sn', c.text, { ...base, column: idx, columns: texts.length, conditions: { ...conditions, ...(cool.length === texts.length && cool[idx] ? { cooling: cool[idx] } : {}) } }, unitHint));
                continue;
            }

            if (PAIRED.has(family)) {
                const texts = cells.filter(c => /\d/.test(c.text));
                if (!texts.length) continue;
                if (mode === '3w') {
                    if (pair) {
                        texts.forEach((c, idx) => numberCand(`${family}_${pair}`, c.text, { ...base, column: idx, columns: texts.length }, unitHint));
                        continue;
                    }
                    if (header?.kind === 'pair' && texts.every(c => Number.isFinite(c.x))) {
                        texts.forEach((cell) => {
                            const col = nearestCol(header.cols, cell);
                            numberCand(`${family}_${col.pair}`, cell.text, { ...base, label: `${label} · ${col.text}`, conditions: { ...conditions, ...parseTrafoConditions(col.text, dc) } }, unitHint);
                        });
                        continue;
                    }
                    // "uk HV-MV / HV-LV / MV-LV | 12 / 20 / 6 %": pairs listed in the label in value order
                    const pairList = [...label.matchAll(/\b([A-Za-z]{1,3}\d?)\s*[-–]\s*([A-Za-z]{1,3}\d?)\b/g)].map(m => windingsIn(m[0], resolve).pair).filter(Boolean);
                    const nums = texts.length === 1 ? texts[0].text.split('/') : texts.map(c => c.text);
                    if (pairList.length >= 2 && pairList.length === nums.length) {
                        const unit = (texts.map(c => c.text).join(' ').match(/(%|kW|W)\s*$/) || [])[1] || unitHint;
                        pairList.forEach((p, idx) => numberCand(`${family}_${p}`, `${nums[idx].replace(/(%|kW|W)\s*$/, '')} ${unit}`.trim(), { ...base, column: idx, columns: nums.length }));
                    }
                    continue;
                }
                const list = texts;
                list.forEach((cell, idx) => {
                    const cond = { ...conditions };
                    if (list.length > 1 && header?.kind === 'winding' && Number.isFinite(cell.x)) cond.note = `column ${nearestCol(header.cols, cell)?.text}`;
                    numberCand(family, cell.text, { ...base, conditions: cond, column: idx, columns: list.length }, unitHint);
                });
            }
        }
    }

    function stageCandidates(key, text, cool, base) {
        const unit = (text.match(/(MVA|kVA|VA)\b/i) || [])[1] || '';
        const parts = text.replace(/(MVA|kVA|VA)\b/i, '').split('/');
        parts.forEach((p, idx) => numberCand(key, `${p} ${unit}`.trim(), { ...base, rawText: text, column: idx, columns: parts.length, conditions: { ...base.conditions, cooling: cool[idx] || undefined } }));
    }

    // ---------------------------------------------------------------- fallbacks from free text
    const meta = { title: '', decimalComma: dc, medium: guessMedium(allText) };
    const firstRows = rows.filter(r => r.page === (rows[0]?.page ?? 1)).slice(0, 8);
    const titleRow = firstRows.find(r => /\d+(?:[.,]\d+)?\s*(kVA|MVA)/i.test(r.text)) || firstRows.find(r => /[A-Za-z]{4,}/.test(r.text));
    if (titleRow) meta.title = titleRow.cells.map(c => c.text).join(' ');
    if (!params.vector_group) {
        const src = rows.find(r => parseVectorGroup(r.text));
        const vg = src && parseVectorGroup(src.text);
        if (vg) add({ key: 'vector_group', value: vg.raw, unit: '', rawText: src.text, rawValue: vg.raw, rawUnit: '', page: src.page, label: '(mentioned in the text)', ok: true, vg });
    }
    if (!params.frequency) {
        const src = rows.find(r => /\b(50|60)\s*Hz\b/i.test(r.text));
        const m = src && src.text.match(/\b(50|60)\s*Hz\b/i);
        if (m) add({ key: 'frequency', value: Number(m[1]), unit: 'Hz', rawText: m[0], rawValue: m[1], rawUnit: 'Hz', page: src.page, label: '(mentioned in the text)', ok: true });
    }
    if (!params.tap_range) {
        const src = rows.find(r => parseTapRange(r.text, dc).ok && /tap|prise|anzapf|aftak|regul|odczep|toma|±|\+\/-/i.test(r.text));
        if (src) {
            const tr = parseTapRange(src.text, dc);
            add({ key: 'tap_range', value: tr.raw, unit: '', rawText: src.text, rawValue: tr.raw, rawUnit: '', page: src.page, label: '(mentioned in the text)', ok: true, tap: tr });
        }
    }
    if (!params.cooling) {
        const src = rows.find(r => /\b(ONAN|ONAF|OFAF|ODAF|KNAN|ANAN|ANAF)\b/.test(r.text));
        const m = src && src.text.match(/\b(ONAN|ONAF|OFAF|ODAF|KNAN|ANAN|ANAF)(\s*\/\s*(ONAN|ONAF|OFAF|ODAF))?\b/);
        if (m) add({ key: 'cooling', value: m[0].replace(/\s+/g, ''), unit: '', rawText: src.text, rawValue: m[0], rawUnit: '', page: src.page, label: '(mentioned in the text)', ok: true });
    }
    if (mode === '2w' && (!params.un_hv || !params.un_lv)) {
        const src = rows.find(r => parseVoltageList((r.text.match(/\d[\d.,\s]*\/\s*\d[\d.,\s]*(kV|V)\b/i) || [])[0] || '', dc)?.values.length === 2);
        const m = src && src.text.match(/\d[\d.,\s]*\/\s*\d[\d.,\s]*(kV|V)\b/i);
        const vl = m && parseVoltageList(m[0], dc);
        if (vl && vl.values[0] > vl.values[1]) {
            if (!params.un_hv) add({ key: 'un_hv', value: vl.values[0], unit: 'kV', rawText: m[0], rawValue: m[0], rawUnit: '', page: src.page, label: '(from the title)', ok: true });
            if (!params.un_lv) add({ key: 'un_lv', value: vl.values[1], unit: 'kV', rawText: m[0], rawValue: m[0], rawUnit: '', page: src.page, label: '(from the title)', ok: true });
        }
    }
    if (mode === '2w' && !params.sn && !catalogue) {
        const src = firstRows.find(r => /\b\d+(?:[.,]\d+)?\s*(kVA|MVA)\b/i.test(r.text));
        const m = src && src.text.match(/\b(\d+(?:[.,]\d+)?)\s*(kVA|MVA)\b/i);
        if (m) numberCand('sn', m[0], { page: src.page, label: '(from the title)' });
    }
    meta.type = String(params.type_designation?.[0]?.value || meta.title || '').trim();

    return { meta, params, decimalComma: dc, rowsUsed, rowsTotal: rows.length, catalogue: catalogue?.entries?.length ? catalogue : null, mode };
}

// ---------------------------------------------------------------------------------------------
// Rating tables: one row per rated power, columns P0 / Pk / uk / I0 (two-winding catalogues)
// ---------------------------------------------------------------------------------------------

/** Column header of a rating table -> { key, unitHint } or null. */
export function matchRatingColumn(label) {
    const l = normaliseLabel(label);
    const unit = (label.match(/[([]\s*(MVA|kVA|KVA|kW|KW|W|%)\s*[)\]]/) || label.match(/\b(MVA|kVA|KVA|kW|KW|%)\b/) || [])[1] || '';
    if (LOSS.test(l) && NOLOAD.test(l)) return { key: 'p0', unitHint: unit };
    if (/\b(p\s*0|p\s*o|pfe)\b/.test(l) && !CURRENT.test(l)) return { key: 'p0', unitHint: unit };
    if (CURRENT.test(l) && NOLOAD.test(l)) return { key: 'i0', unitHint: unit || '%' };
    if (/\b(i\s*0|i\s*o)\b/.test(l)) return { key: 'i0', unitHint: unit || '%' };
    if (LOSS.test(l) && LOADLOSS.test(l)) return { key: 'pk', unitHint: unit };
    if (/\b(p\s*k|pcu|pcc)\b/.test(l)) return { key: 'pk', unitHint: unit };
    if (IMPEDANCE.test(l) && !/(current|strom)/.test(l)) return { key: 'uk', unitHint: unit || '%' };
    if (/(rated (power|capacity|output)|^power|^rating|capacity|leistung|vermogen|puissance|\bmoc\b|potencia|potenza|\bsn\b|kva|mva)/.test(l) && !/(sound|noise|loss)/.test(l)) return { key: 'sn', unitHint: unit };
    if (/(vector|group|schaltgruppe|couplage)/.test(l)) return { key: 'vector_group', unitHint: '' };
    return null;
}

const RATING_FIRST_RX = /^\s*(\d{2,6}(?:[.,]\d+)?)\s*(kVA|MVA)?\s*$/i;

/** Rating tables of a catalogue. Returns { tables, entries } (entries in table order). */
export function findRatingTables(rows, dc = false) {
    const tables = [];
    const isData = (r) => {
        const first = r?.cells?.[0]?.text || '';
        const m = first.match(RATING_FIRST_RX);
        if (!m) return null;
        const n = parseNumber(m[1], dc);
        const numeric = r.cells.filter(c => /^\s*[-\d.,/]+\s*(%|W|kW)?\s*$/.test(c.text)).length;
        return n > 0 && numeric >= 3 ? n : null;
    };
    let i = 0;
    while (i < rows.length) {
        const n0 = isData(rows[i]);
        if (n0 == null) { i++; continue; }
        const block = [i];
        let last = n0;
        let j = i + 1;
        while (j < rows.length && rows[j].page === rows[i].page) {
            const n = isData(rows[j]);
            if (n != null && n > last) { block.push(j); last = n; j++; continue; }
            if (n == null && j + 1 < rows.length && isData(rows[j + 1]) > last && rows[j + 1].page === rows[i].page) { j++; continue; }
            break;
        }
        if (block.length >= 3) {
            const t = buildRatingTable(rows, block, dc);
            if (t) tables.push(t);
        }
        i = block[block.length - 1] + 1;
    }
    const entries = [];
    tables.forEach((t, ti) => t.rows.forEach((r, ri) => entries.push({ table: ti, row: ri, snMva: r.snMva, label: r.label, cells: r.cells })));
    return { tables, entries };
}

function buildRatingTable(rows, block, dc) {
    const data = block.map(i => rows[i]);
    const anchorRow = data.reduce((a, r) => (r.cells.length > a.cells.length ? r : a), data[0]);
    const anchors = anchorRow.cells.map(c => ({ x: c.x, xEnd: c.xEnd, c: centre(c), labels: [] }));
    // Header: the rows just above the block on the same page that hold words.
    const top = block[0];
    const headerIdx = [];
    for (let k = top - 1; k >= 0 && k >= top - 6; k--) {
        const r = rows[k];
        if (r.page !== rows[top].page) break;
        if (r.cells.filter(c => /^\s*[-\d.,/]+\s*$/.test(c.text)).length >= 3) break;
        headerIdx.unshift(k);
    }
    for (const k of headerIdx) {
        for (const cell of rows[k].cells) {
            const span = anchors.filter(a => a.c >= cell.x - 6 && a.c <= (cell.xEnd || cell.x) + 6);
            const target = span.length ? span : [anchors.reduce((b, a) => (Math.abs(a.c - centre(cell)) < Math.abs(b.c - centre(cell)) ? a : b), anchors[0])];
            if (!span.length && Math.abs(target[0].c - centre(cell)) > 40) continue;
            target.forEach(a => a.labels.push(cell.text));
        }
    }
    const columns = anchors.map((a, idx) => {
        const text = a.labels.join(' ');
        const m = matchRatingColumn(text);
        return { index: idx, label: text, key: m?.key || (idx === 0 ? 'sn' : null), unitHint: m?.unitHint || '', c: a.c, conditions: parseTrafoConditions(text, dc) };
    });
    const known = new Set(columns.filter(c => ['p0', 'pk', 'uk', 'i0'].includes(c.key)).map(c => c.key));
    if (known.size < 2) return null;
    // Context above the header: voltages, losses class, title.
    const ctxRows = [];
    for (let k = (headerIdx[0] ?? top) - 1; k >= 0 && ctxRows.length < 8; k--) {
        if (rows[k].page !== rows[top].page) break;
        ctxRows.unshift(rows[k]);
    }
    const ctxText = [...ctxRows.map(r => r.text), ...headerIdx.map(k => rows[k].text)].join(' \n ');
    let voltage = null;
    const vm = ctxText.match(/(\d+(?:[.,]\d+)?)\s*(?:kV)?\s*\/\s*(\d+(?:[.,]\d+)?)\s*kV/i);
    if (vm) {
        const a = parseNumber(vm[1], dc);
        const b = parseNumber(vm[2], dc);
        if (a > b) voltage = { hv: a, lv: b, raw: vm[0] };
    }
    const snCol = columns.find(c => c.key === 'sn') || columns[0];
    const unitText = `${snCol.unitHint} ${snCol.label} ${ctxText}`;
    const firstVals = data.map(r => parseNumber((r.cells[0].text.match(RATING_FIRST_RX) || [])[1], dc));
    const inMva = /\bMVA\b/.test(snCol.unitHint || snCol.label) || (!/kVA/i.test(unitText) && Math.max(...firstVals) < 100);
    const tableRows = data.map((r) => {
        const cells = {};
        for (const cell of r.cells) {
            const col = columns.reduce((b, c) => (Math.abs(c.c - centre(cell)) < Math.abs(b.c - centre(cell)) ? c : b), columns[0]);
            if (!col.key || cells[col.key]) continue;
            cells[col.key] = { text: cell.text, column: col };
        }
        const n = parseNumber((r.cells[0].text.match(RATING_FIRST_RX) || [])[1], dc);
        const snMva = inMva ? n : n / 1000;
        return { snMva, label: inMva ? `${n} MVA` : `${n} kVA`, cells, page: r.page };
    });
    return {
        page: rows[top].page, rowIndexes: [...headerIdx, ...block], columns, voltage, rows: tableRows,
        label: voltage ? voltage.raw : `Table on page ${rows[top].page}`, inMva, context: ctxText,
    };
}

/** Index of the entry that fits the transformer: closest rating (and the table that fits the bus). */
export function pickRatingEntry(catalogue, { snMva = null, busHvKv = null } = {}) {
    if (!catalogue?.entries?.length) return -1;
    const fits = (t) => !busHvKv || !t.voltage || Math.abs(t.voltage.hv / busHvKv - 1) <= 0.12;
    const pool = catalogue.entries.map((e, i) => ({ e, i })).filter(x => fits(catalogue.tables[x.e.table]));
    const list = pool.length ? pool : catalogue.entries.map((e, i) => ({ e, i }));
    if (snMva > 0) {
        return list.reduce((b, x) => (Math.abs(Math.log(x.e.snMva / snMva)) < Math.abs(Math.log(b.e.snMva / snMva)) ? x : b), list[0]).i;
    }
    return list[0].i;
}

/** The extraction with one rating of the catalogue in use. */
export function applyRatingEntry(result, index) {
    const cat = result?.catalogue;
    const e = cat?.entries?.[index];
    if (!e) return result;
    const t = cat.tables[e.table];
    const r = t.rows[e.row];
    const dc = !!result.decimalComma;
    const params = {};
    Object.entries(result.params).forEach(([k, list]) => { params[k] = list.slice(); });
    params.sn = [{
        key: 'sn', value: r.snMva, unit: 'MVA', ok: true, rawText: r.label, rawValue: r.label, rawUnit: t.inMva ? 'MVA' : 'kVA',
        page: r.page, label: t.columns[0].label || 'Rated power', conditions: {}, column: 0, columns: 1, source: 'reader', table: true,
    }];
    for (const [key, cell] of Object.entries(r.cells)) {
        if (key === 'sn') continue;
        const q = TRAFO_PARAMETERS[key]?.quantity;
        if (!q) continue;
        if (key === 'vector_group') {
            const vg = parseVectorGroup(cell.text);
            params.vector_group = [{ key, value: vg ? vg.raw : cell.text, unit: '', ok: !!vg, rawText: cell.text, rawValue: cell.text, rawUnit: '', page: r.page, label: cell.column.label, conditions: {}, column: 0, columns: 1, source: 'reader', table: true, vg }];
            continue;
        }
        // "630/600": two values (e.g. two vector groups or loss classes): the first one, noted.
        const text = cell.text.split('/')[0];
        const p = parseTrafoQuantity(text, q, { decimalComma: dc, unitHint: cell.column.unitHint || (key === 'p0' || key === 'pk' ? (/\bkW\b/i.test(cell.column.label) ? 'kW' : 'W') : '') });
        const cond = { ...cell.column.conditions };
        if (/\//.test(cell.text)) cond.note = `first of "${cell.text}"`;
        params[key] = [{
            key, value: p.value, unit: p.unit ?? CANONICAL_UNIT[q], ok: !!p.ok, reason: p.reason || '', rawText: cell.text, rawValue: p.rawValue, rawUnit: p.rawUnit,
            page: r.page, label: cell.column.label, conditions: cond, column: 0, columns: 1, source: 'reader', table: true, assumedUnit: p.assumed || (!/\b(kW|W)\b/i.test(cell.column.label) && (key === 'p0' || key === 'pk') ? 'W' : ''),
        }];
    }
    if (t.voltage) {
        if (!params.un_hv?.length) params.un_hv = [{ key: 'un_hv', value: t.voltage.hv, unit: 'kV', ok: true, rawText: t.voltage.raw, rawValue: t.voltage.raw, rawUnit: 'kV', page: t.page, label: '(table heading)', conditions: {}, column: 0, columns: 1, source: 'reader' }];
        if (!params.un_lv?.length) params.un_lv = [{ key: 'un_lv', value: t.voltage.lv, unit: 'kV', ok: true, rawText: t.voltage.raw, rawValue: t.voltage.raw, rawUnit: 'kV', page: t.page, label: '(table heading)', conditions: {}, column: 0, columns: 1, source: 'reader' }];
    }
    return { ...result, params, meta: { ...result.meta, sizeNote: `Rating ${r.label} from the table on page ${t.page}${t.voltage ? ` (${t.voltage.raw})` : ''}.` } };
}

// ---------------------------------------------------------------------------------------------
// AI route
// ---------------------------------------------------------------------------------------------

export const AI_RESULT_SCHEMA = {
    type: 'object',
    properties: {
        transformer: {
            type: 'object',
            properties: {
                name: { type: 'string', description: 'Product name or type designation, e.g. "TUMETIC 630 kVA 20/0.4 kV"' },
                manufacturer: { type: 'string' },
                windings: { type: 'integer', description: '2 for a two-winding transformer, 3 for a three-winding transformer' },
                selected_rating_note: { type: 'string', description: 'Which rating/row was used if the datasheet lists several; empty otherwise' },
            },
            required: ['name', 'manufacturer', 'windings', 'selected_rating_note'],
            additionalProperties: false,
        },
        parameters: {
            type: 'array',
            items: {
                type: 'object',
                properties: {
                    key: { type: 'string', enum: Object.keys(TRAFO_PARAMETERS) },
                    value: { type: 'string', description: 'Value exactly as printed, without the unit (keep the decimal comma if printed)' },
                    unit: { type: 'string', description: 'Unit exactly as printed, e.g. "kVA", "MVA", "kV", "V", "W", "kW", "%", "Hz", "°C"; empty for text values' },
                    page: { type: 'integer', description: 'Page number (1-based) where the value is printed' },
                    source_text: { type: 'string', description: 'The printed label and value, copied from the datasheet' },
                    condition: { type: 'string', description: 'Conditions printed with the value: reference temperature, reference power ("referred to 40 MVA"), cooling stage, tap position; empty if none' },
                },
                required: ['key', 'value', 'unit', 'page', 'source_text', 'condition'],
                additionalProperties: false,
            },
        },
        notes: { type: 'array', items: { type: 'string' } },
    },
    required: ['transformer', 'parameters', 'notes'],
    additionalProperties: false,
};

export function buildAiInstructions({ mode = '2w', ratingHint = '' } = {}) {
    const keys = Object.entries(TRAFO_PARAMETERS)
        .filter(([, d]) => !d.windings || d.windings === (mode === '3w' ? 3 : 2))
        .map(([k, d]) => `- ${k}: ${d.label}`).join('\n');
    return [
        `You read a power transformer datasheet (${mode === '3w' ? 'three-winding' : 'two-winding'}) and report the printed values for one transformer.`,
        ratingHint ? `If the datasheet lists several transformers or ratings, use this one: ${ratingHint}.` : 'If the datasheet lists several ratings, use the first one and say which in transformer.selected_rating_note.',
        'Report values exactly as printed: do not convert units, do not calculate, do not estimate, and leave out any parameter that is not printed.',
        'A parameter may appear more than once (for example the impedance at several taps, or ratings for ONAN and ONAF cooling): report each as its own entry with its condition.',
        'Use these keys:',
        keys,
        mode === '3w'
            ? 'Windings: hv = high-voltage (primary) winding, mv = medium-voltage (secondary) winding, lv = low-voltage (tertiary) winding. Pairs: hv_mv, mv_lv, hv_lv. For each short-circuit impedance and load loss of a pair, put the reference power in condition exactly as printed (e.g. "referred to 40 MVA") and the temperature (e.g. "75 °C").'
            : 'uk is the short-circuit impedance (impedance voltage) at the principal tap; pk the load losses; p0 the no-load losses; i0 the no-load current in % of rated current. Put the reference temperature of the losses and any reference power in condition.',
        'vector_group is the printed connection symbol with clock numbers (e.g. "Dyn11", "YNyn0d5"). tap_range is the printed tapping range (e.g. "±2x2.5%", "+4/-12 x 1.25 %"). For text values give the printed text in value and leave unit empty.',
    ].join('\n');
}

/** Convert the AI JSON into the { meta, params } structure of extractTransformerParameters. */
export function parametersFromAiJson(json, { mode = '2w', decimalComma } = {}) {
    const list = Array.isArray(json?.parameters) ? json.parameters : [];
    const dc = decimalComma ?? detectDecimalComma(list.map(p => p.value).join(' '));
    const params = {};
    for (const p of list) {
        let key = String(p.key || '');
        // A two-winding key in a three-winding answer and the other way round.
        if (mode === '3w' && key === 'sn') key = 'sn_hv';
        const def = TRAFO_PARAMETERS[key];
        if (!def) continue;
        const printed = `${p.value ?? ''} ${p.unit ?? ''}`.trim();
        const conditions = { ...parseTrafoConditions(`${p.condition || ''} ${p.source_text || ''}`, dc) };
        if (p.condition) conditions.text = String(p.condition);
        let cand;
        if (key === 'vector_group') {
            const vg = parseVectorGroup(String(p.value || '')) || parseVectorGroup(String(p.source_text || ''));
            cand = { value: vg ? vg.raw : String(p.value || ''), ok: !!vg, reason: vg ? '' : 'not a vector group', unit: '', rawValue: String(p.value || ''), rawUnit: '', vg };
        } else if (key === 'tap_range') {
            const tr = parseTapRange(`${p.value || ''} ${p.source_text || ''}`, dc);
            cand = { value: tr.ok ? tr.raw : String(p.value || ''), ok: tr.ok, reason: tr.reason || '', unit: '', rawValue: String(p.value || ''), rawUnit: '', tap: tr };
        } else if (key.startsWith('un_') && /\//.test(String(p.value || ''))) {
            const vl = parseVoltageList(printed, dc);
            const idx = { un_hv: 0, un_mv: 1, un_lv: vl?.values.length === 3 ? 2 : 1 }[key];
            cand = vl ? { value: vl.values[idx], ok: true, unit: 'kV', rawValue: printed, rawUnit: '' } : { value: NaN, ok: false, reason: 'unreadable', unit: 'kV', rawValue: printed, rawUnit: '' };
        } else {
            const q = parseTrafoQuantity(def.quantity === 'text' ? String(p.value ?? '') : printed, def.quantity, { decimalComma: dc });
            cand = { value: q.value, ok: !!q.ok, unit: q.unit ?? CANONICAL_UNIT[def.quantity], rawValue: q.rawValue, rawUnit: q.rawUnit, factor: q.factor, reason: q.reason || '', assumedUnit: q.assumed || '' };
        }
        (params[key] = params[key] || []).push({
            key, ...cand, rawText: p.source_text || printed, page: Number(p.page) || null,
            label: p.source_text || '', conditions, column: 0, columns: 1, source: 'ai',
        });
    }
    const tr = json?.transformer || {};
    const meta = {
        title: tr.name || '', type: tr.name || '', manufacturer: tr.manufacturer || '', windings: Number(tr.windings) || null,
        sizeNote: tr.selected_rating_note || '', notes: Array.isArray(json?.notes) ? json.notes : [], decimalComma: dc,
        medium: guessMedium(`${tr.name || ''} ${list.map(p => `${p.value} ${p.source_text}`).join(' ')}`),
    };
    return { meta, params, decimalComma: dc, rowsUsed: list.length, rowsTotal: list.length, mode };
}
