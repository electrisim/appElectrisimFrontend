// cableDatasheetParser.js - read cable parameters from the text of a manufacturer datasheet.
//
// Works on the positioned text items that pdf.js returns for each page: items on the same
// height become one row, the row is split into a label and a value, the label is matched
// against a multilingual dictionary (EN, NL, DE, FR, PL), and the value is converted to the
// unit Electrisim works in. Every value keeps its source: page, the printed text, and the
// conditions found in the label (temperature, frequency, duration, installation).
//
// No AI and no network: this runs in the browser on the text layer of the PDF. Scanned
// datasheets (no text layer) and catalogue tables with one row per cable size need the AI route,
// which returns the same structure through parametersFromAiJson().
//
// Pure functions only (no DOM), so scripts/cable-datasheet.test.js runs them in Node.

/** Parameters the reader looks for. quantity selects the unit conversion. */
export const CABLE_PARAMETERS = {
    type_designation: { label: 'Type designation', quantity: 'text' },
    article_number: { label: 'Article number', quantity: 'text' },
    description: { label: 'Description', quantity: 'text' },
    conductor_material: { label: 'Conductor material', quantity: 'text' },
    insulation_material: { label: 'Insulation material', quantity: 'text' },
    n_cores: { label: 'Number of cores', quantity: 'count' },
    cross_section: { label: 'Conductor cross-section', quantity: 'area' },
    screen_cross_section: { label: 'Screen / armour cross-section', quantity: 'area' },
    u0: { label: 'Rated voltage U0 (phase-earth)', quantity: 'voltage' },
    u: { label: 'Rated voltage U (phase-phase)', quantity: 'voltage' },
    um: { label: 'Highest voltage Um', quantity: 'voltage' },
    r_dc20: { label: 'Conductor DC resistance at 20 °C', quantity: 'ohm_per_km' },
    r_ac: { label: 'Conductor AC resistance', quantity: 'ohm_per_km' },
    screen_r_dc: { label: 'Screen DC resistance', quantity: 'ohm_per_km' },
    reactance: { label: 'Reactance (positive sequence)', quantity: 'ohm_per_km' },
    inductance: { label: 'Inductance', quantity: 'mh_per_km' },
    capacitance: { label: 'Operating capacitance', quantity: 'nf_per_km' },
    r0: { label: 'Zero-sequence resistance', quantity: 'ohm_per_km' },
    x0: { label: 'Zero-sequence reactance', quantity: 'ohm_per_km' },
    c0: { label: 'Zero-sequence capacitance', quantity: 'nf_per_km' },
    current_ground: { label: 'Current rating in ground', quantity: 'current' },
    current_air: { label: 'Current rating in air', quantity: 'current' },
    current_duct: { label: 'Current rating in duct', quantity: 'current' },
    rating_conditions: { label: 'Current rating conditions', quantity: 'text' },
    max_conductor_temp: { label: 'Max. continuous conductor temperature', quantity: 'temperature' },
    sc_temp: { label: 'Max. short-circuit conductor temperature', quantity: 'temperature' },
    sc_current_conductor: { label: 'Short-circuit current, conductor', quantity: 'current' },
    sc_current_screen: { label: 'Short-circuit current, screen', quantity: 'current' },
    conductor_diameter: { label: 'Conductor diameter', quantity: 'length_mm' },
    insulation_thickness: { label: 'Insulation thickness', quantity: 'length_mm' },
    diameter_over_insulation: { label: 'Diameter over insulation', quantity: 'length_mm' },
    outer_diameter: { label: 'Outer diameter', quantity: 'length_mm' },
    frequency: { label: 'Frequency', quantity: 'frequency' },
};

/** Canonical unit per quantity, as shown in the review table. */
export const CANONICAL_UNIT = {
    ohm_per_km: 'Ω/km',
    mh_per_km: 'mH/km',
    nf_per_km: 'nF/km',
    current: 'A',
    voltage: 'kV',
    temperature: '°C',
    area: 'mm²',
    length_mm: 'mm',
    frequency: 'Hz',
    count: '',
    text: '',
};

const MI = 1.609344; // km per mile
const KFT = 3.28084; // 1000 ft per km

// Factor that converts the printed unit (normalised by normaliseUnit) to the canonical unit.
const UNIT_FACTORS = {
    ohm_per_km: {
        'ohm/km': 1, 'mohm/m': 1, 'ohm/m': 1000, 'mohm/km': 0.001, 'uohm/m': 0.001,
        'ohm/1000m': 1, 'ohm/100m': 10, 'ohm/mi': 1 / MI, 'ohm/mile': 1 / MI,
        'ohm/1000ft': KFT, 'ohm/kft': KFT, 'mohm/ft': KFT, 'ohm/ft': KFT * 1000,
    },
    nf_per_km: {
        'uf/km': 1000, 'nf/km': 1, 'pf/m': 1, 'nf/m': 1000, 'f/km': 1e9,
        'uf/mi': 1000 / MI, 'uf/mile': 1000 / MI, 'nf/mi': 1 / MI, 'pf/ft': KFT,
        'uf/1000ft': 1000 * KFT, 'uf/kft': 1000 * KFT,
    },
    mh_per_km: {
        'mh/km': 1, 'uh/m': 1, 'h/km': 1000, 'mh/m': 1000, 'nh/m': 0.001,
        'mh/mi': 1 / MI, 'mh/mile': 1 / MI, 'uh/ft': KFT, 'mh/1000ft': KFT, 'mh/kft': KFT,
    },
    current: { a: 1, ka: 1000, amp: 1, amps: 1 },
    voltage: { kv: 1, v: 0.001 },
    temperature: { c: 1, '°c': 1, degc: 1 },
    area: { mm2: 1, kcmil: 0.506707, mcm: 0.506707 },
    length_mm: { mm: 1, cm: 10, in: 25.4 },
    frequency: { hz: 1 },
    count: { '': 1 },
};

// ---------------------------------------------------------------------------------------------
// Label dictionary. Order matters: the first rule whose test passes wins.
// Each rule: key, include (all must match), exclude (none may match).
// ---------------------------------------------------------------------------------------------
const RX = {
    resistance: /(resist|weerstand|widerstand|r[ée]sistance|rezystancj|oporno|wirkwiderstand)/,
    insulationRes: /(insulation|isolatie|isolations|isolier|izolacj|isolement)/,
    screen: /(screen|shield|sheath|scherm|schirm|[ée]cran|ekran|concentric|armou?r|bewapening|bewehrung|armure|pancerz|aardscherm)/,
    ac: /(\bac\b|\ba\.c\.|wechselstrom|wisselstroom|courant alternatif|przemienn|effective resistance)/,
    dc: /(\bdc\b|\bd\.c\.|gleichstrom|gelijkstroom|courant continu|sta[łl]ego|sta[łl]opr)/,
    reactance: /(reactan|reactantie|reaktanz|blindwiderstand|r[ée]actance|reaktancj|reaktywn)/,
    inductance: /(induct|inductie|induktivit|indukcyjn)/,
    capacitance: /(capacitan|capaciteit|kapazit|capacit[ée]|pojemno)/,
    zeroSeq: /(zero.?sequence|nulsysteem|nulvolgorde|nullsystem|homopolai|zerow|homopolar|\b[rxc]0\b|\b[rxc]₀\b)/,
    shortCircuit: /(short.?circuit|kortsluit|kurzschluss|court.?circuit|zwarci|\bs\.?c\.?\b)/,
    current: /(current|stroom|strom|courant|obci[ąa][żz]alno|pr[ąa]d|ampacit|belastbaar|belastbarkeit|intensit)/,
    temperature: /(temp)/,
    conductor: /(conductor|geleider|leiter|[âa]me|[żz]y[łl])/,
    notOperatingTemp: /(outer|outside|ambient|install|montage|handling|handeling|buiten|au[ßs]en|verleg|laying|pose|ok[łl]adania|storage|opslag)/,
    voltage: /(voltage|spanning|spannung|tension|napi[ęe]ci)/,
    crossSection: /(cross.?section|doorsnede|querschnitt|\bsection\b|przekr[óo]j|secci[óo]n)/,
    cores: /(number of (cores|conductors)|aantal aders|aderzahl|anzahl (der )?adern|nombre de conducteurs|liczba [żz]y[łl]|no\.? of cores|\bcores\b)/,
    material: /(material|materiaal|werkstoff|mat[ée]riau|materia[łl])/,
    insulation: /(insulation|isolatie|isolierung|isolation|izolacj|isolant)/,
    thickness: /(thickness|dikte|dicke|wanddicke|[ée]paisseur|grubo)/,
    diameter: /(diameter|durchmesser|diam[èe]tre|[śs]rednic)/,
    outer: /(outer|overall|outside|buiten|au[ßs]en|ext[ée]rieur|zewn[ęe]trz)/,
    overInsulation: /(over (the )?(insulation|isolatie)|over de isolatie|[üu]ber (der )?isolierung|sur isolant|na izolacji)/,
    frequency: /(frequen|frequenz|cz[ęe]stotliw)/,
    typeLabel: /^(type|typ|cable type|kabeltype|kabeltyp|designation|type designation|typebenaming|bezeichnung|d[ée]signation|oznaczenie)\b/,
    article: /(article|artikel|art\.? ?n|part (number|no)|item (number|no)|sachnummer|r[ée]f[ée]rence|numer kat)/,
    ratingConditions: /(belastbaarheids? ?condities|rating conditions|laying conditions|verlegebedingungen|conditions de pose|warunki u[łl]o[żz]enia|reference conditions)/,
    descriptionLabel: /^(description|omschrijving|beschreibung|opis)\b/,
};

const has = (rx, s) => rx.test(s);

/**
 * Return the parameter key a normalised label belongs to, or null.
 * The label is lower case; the value text helps with combined U0/U rows.
 */
export function matchLabel(label, valueText = '') {
    const l = label;
    if (!l) return null;
    if (has(RX.ratingConditions, l)) return 'rating_conditions';
    if (has(RX.descriptionLabel, l)) return 'description';
    if (has(RX.article, l) && !has(RX.resistance, l)) return 'article_number';

    if (has(RX.zeroSeq, l)) {
        if (has(RX.reactance, l)) return 'x0';
        if (has(RX.capacitance, l)) return 'c0';
        if (has(RX.resistance, l)) return 'r0';
        if (/\bx0\b|\bx₀\b/.test(l)) return 'x0';
        if (/\bc0\b|\bc₀\b/.test(l)) return 'c0';
        if (/\br0\b|\br₀\b/.test(l)) return 'r0';
    }
    if (has(RX.reactance, l)) return 'reactance';
    if (has(RX.inductance, l)) return 'inductance';
    if (has(RX.capacitance, l)) return 'capacitance';

    if (has(RX.resistance, l) && !has(RX.insulationRes, l)) {
        if (has(RX.screen, l)) return 'screen_r_dc';
        if (has(RX.ac, l)) return 'r_ac';
        if (has(RX.dc, l)) return 'r_dc20';
        // "Conductor resistance at 90 °C" is an operating value, at 20 °C a DC reference value.
        const t = l.match(/(\d{2,3})\s*°?\s*c\b/);
        if (t && Number(t[1]) > 25) return 'r_ac';
        return 'r_dc20';
    }

    if (has(RX.shortCircuit, l)) {
        if (has(RX.temperature, l)) return 'sc_temp';
        if (has(RX.current, l) || /\bk?a\b/.test(valueText.toLowerCase())) {
            return has(RX.screen, l) ? 'sc_current_screen' : 'sc_current_conductor';
        }
    }

    if (has(RX.current, l) && !has(RX.shortCircuit, l)) {
        if (/(ground|soil|buried|laid direct|in earth|grond|erde|erdreich|\bterre\b|\bsol\b|ziemi|grunt)/.test(l)) return 'current_ground';
        if (/(duct|pipe|conduit|buis|rohr|fourreau|\brur|kana[łl])/.test(l)) return 'current_duct';
        if (/(\bair\b|lucht|\bluft\b|l'air|powietrz)/.test(l)) return 'current_air';
    }

    if (has(RX.temperature, l) && has(RX.conductor, l) && !has(RX.notOperatingTemp, l)) {
        return 'max_conductor_temp';
    }

    if (has(RX.voltage, l)) {
        // Combined "U0/U (Um)" rows: parsed by splitVoltageTriple(), stored under u0.
        if (/\bu\s*[0o₀]\s*\/\s*u\b/.test(l)) return 'u0';
        if (/\bu\s*m\b|\bum\b|highest|h[öo]chste|najwy[żz]sze/.test(l)) return 'um';
        if (/\bu\s*[0o₀]\b|\buo\b|\bu0\s*\//.test(l) && !/\bu\s*[0o₀]\s*\/\s*u\b/.test(l)) return 'u0';
        if (/\bu\b/.test(l) && !/\//.test(l)) return 'u';
        return 'u0'; // combined U0/U(Um) rows: parsed by splitVoltageTriple()
    }

    if (has(RX.crossSection, l)) return has(RX.screen, l) ? 'screen_cross_section' : 'cross_section';
    if (has(RX.cores, l)) return 'n_cores';

    if (has(RX.insulation, l)) {
        if (has(RX.thickness, l)) return 'insulation_thickness';
        if (has(RX.diameter, l)) return 'diameter_over_insulation';
        if (has(RX.material, l) || /^(insulation|isolatie|isolierung|isolation|izolacja)$/.test(l)) return 'insulation_material';
    }
    if (has(RX.diameter, l)) {
        if (has(RX.overInsulation, l)) return 'diameter_over_insulation';
        if (has(RX.outer, l)) return 'outer_diameter';
        if (has(RX.conductor, l) && !has(RX.screen, l)) return 'conductor_diameter';
    }
    if (has(RX.conductor, l) && has(RX.material, l) && !/(norm|standard|class|klasse)/.test(l)) return 'conductor_material';
    if (has(RX.frequency, l)) return 'frequency';
    if (has(RX.typeLabel, l)) return 'type_designation';
    return null;
}

// ---------------------------------------------------------------------------------------------
// Numbers and units
// ---------------------------------------------------------------------------------------------

/** True if the document writes decimals with a comma (1,15 rather than 1.15). */
export function detectDecimalComma(text) {
    const commas = (text.match(/\d,\d/g) || []).length;
    const points = (text.match(/\d\.\d(?!\d\d(?!\d))/g) || []).length; // ignore 1.600-style thousands
    return commas > points;
}

/** Parse "1,15", "1.600", "0.0754", "1,234.5" (decimalComma picks the convention). */
export function parseNumber(str, decimalComma = false) {
    if (str == null) return NaN;
    let s = String(str).trim().replace(/[\s  ]/g, '').replace(/[−–]/g, '-');
    if (!/^-?[\d.,]+$/.test(s)) return NaN;
    const hasComma = s.includes(',');
    const hasPoint = s.includes('.');
    if (hasComma && hasPoint) {
        // The last separator is the decimal one.
        if (s.lastIndexOf(',') > s.lastIndexOf('.')) s = s.replace(/\./g, '').replace(',', '.');
        else s = s.replace(/,/g, '');
    } else if (hasComma) {
        // 1,15 is a decimal; 1,600 in an English document is a thousands group.
        if (!decimalComma && /^-?\d{1,3}(,\d{3})+$/.test(s)) s = s.replace(/,/g, '');
        else s = s.replace(',', '.');
    } else if (hasPoint && decimalComma && /^-?\d{1,3}(\.\d{3})+$/.test(s)) {
        s = s.replace(/\./g, ''); // 1.600 in a Dutch document
    }
    const n = Number(s);
    return Number.isFinite(n) ? n : NaN;
}

/** Normalise a printed unit: "μF/km" -> "uf/km", "Ohm/km" -> "ohm/km", "mΩ/m" -> "mohm/m". */
export function normaliseUnit(unit) {
    if (!unit) return '';
    let u = String(unit).trim();
    u = u.replace(/[μµ]/g, 'u').replace(/Ω|Ω/g, 'ohm').replace(/ohms?/gi, 'ohm');
    u = u.replace(/²/g, '2').replace(/\^2/g, '2').replace(/º/g, '°');
    u = u.replace(/\s+/g, '').replace(/per/gi, '/').replace(/\.km/gi, '/km');
    u = u.replace(/\/1000m\b/i, '/1000m').replace(/\/1000ft\b/i, '/1000ft');
    u = u.toLowerCase();
    if (u === '°c' || u === 'c' || u === 'degc' || u === 'deg.c') return 'c';
    if (u === 'sec' || u === 'seconds' || u === 'seconden' || u === 'sekunden') return 's';
    if (u === 'amp' || u === 'amps' || u === 'ampere') return 'a';
    return u.replace(/^°/, '');
}

// Number followed by an optional unit. Unit stops at a space followed by text or at a bracket.
const NUMBER_RX = /(-?\d[\d.,  ]*\d|-?\d)/;
const UNIT_TOKEN_RX = /^\s*((?:[kmuμµnpMG]?(?:Ω|Ω|ohms?|Ohms?|OHM|F|H|A|V|Hz|mm²|mm2|mm\^2|mm|cm|kcmil|MCM|s|sec)|°\s*C|ºC|°C|C)(?:\s*\/\s*(?:\d+\s*)?(?:km|m|mi|mile|ft|kft))?)/;

/**
 * Parse a printed value for a quantity. Returns
 * { ok, value, unit, rawValue, rawUnit, factor, reason }.
 * unitHint is a unit found in the label ("Resistance (Ω/km)") or column header.
 */
export function parseQuantity(text, quantity, { decimalComma = false, unitHint = '' } = {}) {
    const raw = String(text ?? '').trim();
    if (quantity === 'text') {
        return raw ? { ok: true, value: raw, unit: '', rawValue: raw, rawUnit: '', factor: 1 } : { ok: false, reason: 'empty' };
    }
    const m = raw.match(NUMBER_RX);
    if (!m) return { ok: false, reason: 'no number', rawValue: raw };
    const num = parseNumber(m[1], decimalComma);
    if (!Number.isFinite(num)) return { ok: false, reason: 'unreadable number', rawValue: raw };
    if (quantity === 'count') {
        return { ok: true, value: Math.round(num), unit: '', rawValue: m[1], rawUnit: '', factor: 1 };
    }
    const after = raw.slice(m.index + m[0].length);
    const tok = after.match(UNIT_TOKEN_RX);
    let rawUnit = tok ? tok[1].trim() : '';
    let unitKey = normaliseUnit(rawUnit);
    const table = UNIT_FACTORS[quantity] || {};
    if (!(unitKey in table) && unitHint) {
        const hint = normaliseUnit(unitHint);
        if (hint in table) { rawUnit = unitHint; unitKey = hint; }
    }
    if (!(unitKey in table)) {
        return { ok: false, reason: rawUnit ? `unit "${rawUnit}" not recognised` : 'no unit', rawValue: m[1], rawUnit, value: num };
    }
    const factor = table[unitKey];
    return { ok: true, value: num * factor, unit: CANONICAL_UNIT[quantity], rawValue: m[1], rawUnit, factor };
}

/** "6/10 (12) kV" -> {u0: 6, u: 10, um: 12} in kV; null if the text is not a voltage triple. */
export function splitVoltageTriple(text, decimalComma = false) {
    const m = String(text || '').match(/(\d+(?:[.,]\d+)?)\s*\/\s*(\d+(?:[.,]\d+)?)\s*(?:\(\s*(\d+(?:[.,]\d+)?)\s*\))?\s*(kV|V)\b/i);
    if (!m) return null;
    const f = m[4].toLowerCase() === 'v' ? 0.001 : 1;
    const out = { u0: parseNumber(m[1], decimalComma) * f, u: parseNumber(m[2], decimalComma) * f, raw: m[0] };
    if (m[3]) out.um = parseNumber(m[3], decimalComma) * f;
    return out;
}

/** Conditions printed in a label: temperature, frequency, duration, installation, formation. */
export function parseConditions(label) {
    const l = String(label || '').toLowerCase();
    const c = {};
    const t = l.match(/(-?\d{1,3}(?:[.,]\d)?)\s*°?\s*c\b/);
    if (t) c.temperatureC = Number(t[1].replace(',', '.'));
    if (/max\.?\s*(cont|oper|bedrijf|betrieb|toelaatbare|perm)|operating temp|bedrijfstemp|betriebstemp|max\.? conductor temp|geleidertemp/.test(l)) c.atMaxOperatingTemp = true;
    const f = l.match(/\b(50|60)\s*hz\b/);
    if (f) c.frequencyHz = Number(f[1]);
    const d = l.match(/(\d+(?:[.,]\d+)?)\s*(s|sec|second|seconde|sekunde|sekund)\w*\b/);
    if (d) c.durationS = Number(d[1].replace(',', '.'));
    if (/trefoil|driehoek|dreieck|tr[èe]fle|tr[óo]jk[ąa]t/.test(l)) c.formation = 'trefoil';
    else if (/\bflat\b|plat\b|vlak|nebeneinander|nappe|p[łl]asko/.test(l)) c.formation = 'flat';
    return c;
}

/** Describe conditions in words, for the review table. */
export function describeConditions(c = {}) {
    if (c.text) return c.text; // printed condition (AI route): already says it all
    const parts = [];
    if (c.temperatureC != null) parts.push(`${c.temperatureC} °C`);
    if (c.atMaxOperatingTemp && c.temperatureC == null) parts.push('at max. operating temperature');
    if (c.frequencyHz) parts.push(`${c.frequencyHz} Hz`);
    if (c.durationS) parts.push(`${c.durationS} s`);
    if (c.formation) parts.push(c.formation);
    return parts.join(', ');
}

// ---------------------------------------------------------------------------------------------
// Rows from pdf.js text items
// ---------------------------------------------------------------------------------------------

/**
 * Turn pdf.js text content into rows of cells.
 * pages: [{ page: 1, items: [{ str, x, y, width, height }] }] (x, y from item.transform[4], [5]).
 * Returns [{ page, y, cells: [{ text, x }], text }], top to bottom.
 */
export function buildRows(pages) {
    const rows = [];
    for (const pg of pages || []) {
        const items = (pg.items || []).filter(it => it && String(it.str || '').trim());
        if (!items.length) continue;
        items.sort((a, b) => (b.y - a.y) || (a.x - b.x));
        const pageRows = [];
        for (const it of items) {
            const h = Math.max(4, it.height || 8);
            let row = pageRows.find(r => Math.abs(r.y - it.y) <= h * 0.45);
            if (!row) { row = { page: pg.page, y: it.y, h, items: [] }; pageRows.push(row); }
            row.items.push(it);
        }
        for (const r of pageRows) {
            r.items.sort((a, b) => a.x - b.x);
            const cells = [];
            for (const it of r.items) {
                const last = cells[cells.length - 1];
                const gap = last ? it.x - last.xEnd : Infinity;
                const charW = (it.height || 8) * 0.5;
                if (last && gap < charW * 2.2) {
                    last.text += (gap > charW * 0.15 && !/\s$/.test(last.text) ? ' ' : '') + it.str;
                    last.xEnd = it.x + (it.width || 0);
                } else {
                    cells.push({ text: it.str, x: it.x, xEnd: it.x + (it.width || 0) });
                }
            }
            r.cells = cells.map(c => ({ text: c.text.replace(/\s+/g, ' ').trim(), x: c.x })).filter(c => c.text);
        }
        pageRows.sort((a, b) => b.y - a.y);
        // A wrapped label: a lone cell at the label column just below a row that has a value.
        const merged = [];
        for (const r of pageRows) {
            const prev = merged[merged.length - 1];
            if (prev && r.cells.length === 1 && prev.cells.length >= 2
                && Math.abs(r.cells[0].x - prev.cells[0].x) < 2
                && prev.y - r.y < prev.h * 1.8 && !prev.wrapped) {
                prev.cells[0].text += ' ' + r.cells[0].text;
                prev.wrapped = true;
                continue;
            }
            merged.push(r);
        }
        for (const r of merged) {
            rows.push({ page: r.page, y: r.y, cells: r.cells, text: r.cells.map(c => c.text).join(' | ') });
        }
    }
    return rows;
}

/** Rows from plain text (pasted text, or a datasheet without positions): split on tabs, 2+ spaces or ':'. */
export function rowsFromPlainText(text, page = 1) {
    return String(text || '').split(/\r?\n/).map(line => line.trim()).filter(Boolean).map(line => {
        let cells = line.split(/\t|\s{2,}|\s\|\s/).map(s => s.trim()).filter(Boolean);
        if (cells.length === 1) {
            const m = line.match(/^(.*?[^\d\s(]):\s*(.+)$/);
            if (m) cells = [m[1], m[2]];
        }
        return { page, y: 0, cells: cells.map(t => ({ text: t, x: 0 })), text: cells.join(' | ') };
    });
}

function normaliseLabel(s) {
    return String(s || '').toLowerCase().replace(/\s+/g, ' ').replace(/[:：]\s*$/, '').trim();
}

/** Split one row into label and value cells. */
function splitRow(row) {
    const cells = row.cells || [];
    if (cells.length >= 2) {
        // "Article no.: 9591 | 15-12-2025": the label carries its own value.
        const own = cells[0].text.match(/^(.*?[^\d\s(]):\s*(.+)$/);
        if (own) return { label: own[1], values: [own[2], ...cells.slice(1).map(c => c.text)] };
        // Label = leading cells without a number-with-unit; values = the rest.
        let i = 1;
        while (i < cells.length - 1 && !/\d/.test(cells[i].text)) i++;
        return { label: cells.slice(0, i).map(c => c.text).join(' '), values: cells.slice(i).map(c => c.text) };
    }
    if (cells.length === 1) {
        const t = cells[0].text;
        const colon = t.match(/^(.*?[^\d\s(]):\s*(.+)$/);
        if (colon) return { label: colon[1], values: [colon[2]] };
        const m = t.match(/^(.*?[A-Za-zÀ-ž)\].])\s+(-?\d[\d.,]*\s*\S*(?:\s.*)?)$/);
        if (m) return { label: m[1], values: [m[2]] };
        return { label: t, values: [] };
    }
    return { label: '', values: [] };
}

const UNIT_IN_LABEL_RX = /[([]\s*([^()[\]]*?(?:Ω|Ω|ohm|F|H|A|kV|V|°C|mm²|mm)[^()[\]]*?)\s*[)\]]/i;

function guessConductorMaterial(text) {
    const t = String(text || '').toLowerCase();
    if (/(alumin|\bal\b|aluminium|glin)/.test(t)) return 'Al';
    if (/(copper|koper|kupfer|cuivre|mied[źz]|\bcu\b)/.test(t)) return 'Cu';
    return '';
}

function guessInsulation(text) {
    const t = String(text || '').toLowerCase();
    if (/(xlpe|\bvpe\b|\bpex\b|cross.?linked|gevulkaniseerd|vernetzt|r[ée]ticul|usieciowan|\b2x\b)/.test(t)) return 'XLPE';
    if (/(hepr|\bepr\b|ethylene.?propylene|ethyleen.?propyleen|etylen.?propylen)/.test(t)) return 'EPR';
    if (/\bpvc\b|polyvinyl|polichlorek/.test(t)) return 'PVC';
    if (/(paper|papier|oil.?impregnated|mass.?impregnated)/.test(t)) return 'Paper';
    if (/(\bpe\b|polyeth|polyethyleen|polyethylen|polietylen)/.test(t)) return 'PE';
    return '';
}

/**
 * Extract cable parameters from rows (buildRows or rowsFromPlainText).
 * Returns { meta, params: { key: [candidate] }, decimalComma, rowsUsed, rowsTotal }.
 * candidate: { key, value, unit, rawText, rawValue, rawUnit, page, label, conditions, column, columns, ok, reason, source }
 */
export function extractCableParameters(rows, { decimalComma } = {}) {
    const allText = (rows || []).map(r => r.text).join('\n');
    const dc = decimalComma ?? detectDecimalComma(allText);
    const params = {};
    const add = (cand) => {
        (params[cand.key] = params[cand.key] || []);
        // Page headers repeat on every page: keep the first copy of an identical value.
        const dup = params[cand.key].find(c => c.rawText === cand.rawText && c.column === cand.column && c.label === cand.label);
        if (!dup) params[cand.key].push(cand);
    };
    let rowsUsed = 0;

    for (const row of rows || []) {
        const { label, values } = splitRow(row);
        const nl = normaliseLabel(label);
        if (!nl || !values.length) continue;
        const key = matchLabel(nl, values.join(' '));
        if (!key) continue;
        const def = CABLE_PARAMETERS[key];
        const conditions = parseConditions(label);
        const unitHint = (label.match(UNIT_IN_LABEL_RX) || [])[1] || '';
        rowsUsed++;

        if (['u0', 'u', 'um'].includes(key)) {
            const triple = splitVoltageTriple(values.join(' '), dc);
            if (triple && (key === 'u0' || /\//.test(nl))) {
                for (const k of ['u0', 'u', 'um']) {
                    if (triple[k] == null) continue;
                    add({ key: k, value: triple[k], unit: 'kV', rawText: triple.raw, rawValue: triple.raw, rawUnit: 'kV', page: row.page, label, conditions: {}, column: 0, columns: 1, ok: true, source: 'reader' });
                }
                continue;
            }
        }

        const numericValues = def.quantity === 'text' ? [values[0]] : values.filter(v => /\d/.test(v));
        const list = numericValues.length ? numericValues : values;
        list.forEach((v, idx) => {
            const p = parseQuantity(v, def.quantity, { decimalComma: dc, unitHint });
            let value = p.value;
            if (key === 'conductor_material') value = guessConductorMaterial(v) || v;
            if (key === 'insulation_material') value = guessInsulation(v) || v;
            const cond = { ...conditions };
            if (key === 'frequency' || def.quantity !== 'ohm_per_km') delete cond.temperatureC;
            if (['current_ground', 'current_air', 'current_duct', 'sc_current_conductor', 'sc_current_screen'].includes(key)) delete cond.temperatureC;
            add({
                key, value, unit: p.unit ?? CANONICAL_UNIT[def.quantity], rawText: v, rawValue: p.rawValue, rawUnit: p.rawUnit, factor: p.factor,
                page: row.page, label, conditions: cond, column: idx, columns: list.length,
                ok: !!p.ok, reason: p.reason || '', source: 'reader',
            });
        });
    }

    // Fallbacks from free text: designation like "3x240/25", "2 x 16", "NA2XS2Y", "12/20 kV".
    const meta = { title: '', decimalComma: dc };
    const firstRows = (rows || []).filter(r => r.page === (rows[0]?.page ?? 1)).slice(0, 8);
    const titleRow = firstRows.find(r => /\d+(?:[.,]\d+)?\s*\/\s*\d+(?:[.,]\d+)?\s*(?:\(\s*\d+(?:[.,]\d+)?\s*\))?\s*kV/i.test(r.text))
        || firstRows.find(r => /[A-Z]{2,}/.test(r.text));
    if (titleRow) meta.title = titleRow.cells.map(c => c.text).join(' ');
    if (!params.u0 && !params.u) {
        const src = (rows || []).find(r => splitVoltageTriple(r.text, dc));
        const triple = src && splitVoltageTriple(src.text, dc);
        if (triple) {
            for (const k of ['u0', 'u', 'um']) {
                if (triple[k] == null) continue;
                add({ key: k, value: triple[k], unit: 'kV', rawText: triple.raw, rawValue: triple.raw, rawUnit: 'kV', page: src.page, label: '(from the type designation)', conditions: {}, column: 0, columns: 1, ok: true, source: 'reader' });
            }
        }
    }
    if (!params.n_cores || !params.cross_section) {
        const src = (rows || []).find(r => /\b(\d{1,2})\s*[x×]\s*(\d{1,4}(?:[.,]\d+)?)\b/.test(r.text) && !/mm\b(?!²)/.test(r.text.replace(/mm²|mm2/g, '')));
        const m = src && src.text.match(/\b(\d{1,2})\s*[x×]\s*(\d{1,4}(?:[.,]\d+)?)\b/);
        if (m) {
            if (!params.n_cores) add({ key: 'n_cores', value: Number(m[1]), unit: '', rawText: m[0], rawValue: m[1], rawUnit: '', page: src.page, label: '(from the description)', conditions: {}, column: 0, columns: 1, ok: true, source: 'reader' });
            if (!params.cross_section) add({ key: 'cross_section', value: parseNumber(m[2], dc), unit: 'mm²', rawText: m[0], rawValue: m[2], rawUnit: 'mm²', page: src.page, label: '(from the description)', conditions: {}, column: 0, columns: 1, ok: true, source: 'reader' });
        }
    }
    if (!params.conductor_material) {
        const d = (params.type_designation?.[0]?.value || meta.title || '');
        // German/Dutch type codes: N A2XS2Y = aluminium (A after N), N2XS2Y = copper.
        const code = String(d).match(/\b(N|NA|EG-|GK|YM|VMvKas|YMeKas)[A-Z0-9-]*\b/);
        if (code && /^NA/.test(code[0])) add({ key: 'conductor_material', value: 'Al', unit: '', rawText: code[0], rawValue: code[0], rawUnit: '', page: 1, label: '(from the type code: NA… = aluminium)', conditions: {}, column: 0, columns: 1, ok: true, source: 'reader' });
    }
    if (!params.insulation_material) {
        const ins = guessInsulation(meta.title);
        if (ins) add({ key: 'insulation_material', value: ins, unit: '', rawText: meta.title, rawValue: meta.title, rawUnit: '', page: 1, label: '(from the title)', conditions: {}, column: 0, columns: 1, ok: true, source: 'reader' });
    }
    if (!params.frequency) {
        const m = allText.match(/\b(50|60)\s*Hz\b/i);
        const src = m && rows.find(r => /\b(50|60)\s*Hz\b/i.test(r.text));
        if (m) add({ key: 'frequency', value: Number(m[1]), unit: 'Hz', rawText: m[0], rawValue: m[1], rawUnit: 'Hz', page: src?.page ?? 1, label: '(mentioned in the text)', conditions: {}, column: 0, columns: 1, ok: true, source: 'reader' });
    }

    meta.type = params.type_designation?.[0]?.value || meta.title || '';
    return { meta, params, decimalComma: dc, rowsUsed, rowsTotal: (rows || []).length };
}

// ---------------------------------------------------------------------------------------------
// AI route: same structure from the JSON an AI model returns
// ---------------------------------------------------------------------------------------------

/** JSON schema for the AI answer (Claude structured outputs and the copy-paste prompt). */
export const AI_RESULT_SCHEMA = {
    type: 'object',
    properties: {
        cable: {
            type: 'object',
            properties: {
                name: { type: 'string', description: 'Product name or type designation with size, e.g. "N2XS2Y 1x240/25 12/20 kV"' },
                manufacturer: { type: 'string' },
                article_number: { type: 'string' },
                selected_size_note: { type: 'string', description: 'Which size/row was used if the datasheet lists several; empty otherwise' },
            },
            required: ['name', 'manufacturer', 'article_number', 'selected_size_note'],
            additionalProperties: false,
        },
        parameters: {
            type: 'array',
            items: {
                type: 'object',
                properties: {
                    key: { type: 'string', enum: Object.keys(CABLE_PARAMETERS) },
                    value: { type: 'string', description: 'Value exactly as printed, without the unit (keep the decimal comma if printed)' },
                    unit: { type: 'string', description: 'Unit exactly as printed, e.g. "Ohm/km", "µF/km", "mH/km", "A", "kA", "kV", "°C", "mm²"; empty for text values' },
                    page: { type: 'integer', description: 'Page number (1-based) where the value is printed' },
                    source_text: { type: 'string', description: 'The printed label and value, copied from the datasheet' },
                    condition: { type: 'string', description: 'Reference conditions printed with the value: temperature, frequency, duration, installation, formation; empty if none' },
                },
                required: ['key', 'value', 'unit', 'page', 'source_text', 'condition'],
                additionalProperties: false,
            },
        },
        notes: { type: 'array', items: { type: 'string' } },
    },
    required: ['cable', 'parameters', 'notes'],
    additionalProperties: false,
};

/** Instructions for the AI model (used both for the API call and the copy-paste prompt). */
export function buildAiInstructions({ sizeHint = '' } = {}) {
    const keys = Object.entries(CABLE_PARAMETERS).map(([k, d]) => `- ${k}: ${d.label}`).join('\n');
    return [
        'You read an electrical power cable datasheet and report the printed values for one cable.',
        sizeHint ? `If the datasheet lists several cables or sizes, use this one: ${sizeHint}.` : 'If the datasheet lists several cables or sizes, use the first one and say which in cable.selected_size_note.',
        'Report values exactly as printed: do not convert units, do not calculate, do not estimate, and leave out any parameter that is not printed.',
        'A parameter may appear more than once (for example current ratings for trefoil and flat formation): report each as its own entry with its condition.',
        'Use these keys:',
        keys,
        'Notes on keys: r_ac is the AC resistance at the operating temperature (put the temperature in condition); r_dc20 is the DC conductor resistance at 20 °C; reactance and inductance are the positive-sequence (operating) values per phase; capacitance is the operating capacitance per phase; current_ground / current_air / current_duct are continuous current ratings (put formation, soil resistivity, depth and ambient temperature in condition); sc_current_conductor and sc_current_screen are short-circuit currents (put the duration in condition, e.g. "1 s").',
        'For text values (type_designation, conductor_material, insulation_material, rating_conditions, description, article_number) give the printed text in value and leave unit empty.',
    ].join('\n');
}

/** Pull the first JSON object out of an AI answer (it may be wrapped in ``` fences or prose). */
export function parseAiAnswerText(text) {
    const s = String(text || '').trim();
    const fenced = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const body = fenced ? fenced[1] : s;
    const start = body.indexOf('{');
    const end = body.lastIndexOf('}');
    if (start < 0 || end <= start) throw new Error('No JSON object found in the answer.');
    return JSON.parse(body.slice(start, end + 1));
}

/** Convert the AI JSON into the same { meta, params } structure as extractCableParameters. */
export function parametersFromAiJson(json, { decimalComma } = {}) {
    const list = Array.isArray(json?.parameters) ? json.parameters : [];
    const dc = decimalComma ?? detectDecimalComma(list.map(p => p.value).join(' '));
    const params = {};
    for (const p of list) {
        const key = String(p.key || '');
        const def = CABLE_PARAMETERS[key];
        if (!def) continue;
        const printed = `${p.value ?? ''} ${p.unit ?? ''}`.trim();
        const conditions = { ...parseConditions(`${p.condition || ''} ${p.source_text || ''}`) };
        if (p.condition) conditions.text = String(p.condition);
        if (def.quantity !== 'ohm_per_km') delete conditions.temperatureC;
        let cand;
        if (['u0', 'u', 'um'].includes(key) && splitVoltageTriple(printed, dc)) {
            const triple = splitVoltageTriple(printed, dc);
            cand = { value: triple[key] ?? triple.u0, ok: true, unit: 'kV', rawValue: printed, rawUnit: 'kV' };
        } else {
            const q = parseQuantity(def.quantity === 'text' ? String(p.value ?? '') : printed, def.quantity, { decimalComma: dc });
            cand = { value: q.value, ok: !!q.ok, unit: q.unit ?? CANONICAL_UNIT[def.quantity], rawValue: q.rawValue, rawUnit: q.rawUnit, factor: q.factor, reason: q.reason || '' };
        }
        if (key === 'conductor_material') cand.value = guessConductorMaterial(p.value) || p.value;
        if (key === 'insulation_material') cand.value = guessInsulation(p.value) || p.value;
        (params[key] = params[key] || []).push({
            key, ...cand, rawText: p.source_text || printed, page: Number(p.page) || null,
            label: p.source_text || '', conditions, column: 0, columns: 1, source: 'ai',
        });
    }
    const cable = json?.cable || {};
    const meta = {
        title: cable.name || '', type: cable.name || '', manufacturer: cable.manufacturer || '',
        article: cable.article_number || '', sizeNote: cable.selected_size_note || '',
        notes: Array.isArray(json?.notes) ? json.notes : [], decimalComma: dc,
    };
    return { meta, params, decimalComma: dc, rowsUsed: list.length, rowsTotal: list.length };
}
