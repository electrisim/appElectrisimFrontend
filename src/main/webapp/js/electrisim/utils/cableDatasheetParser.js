// cableDatasheetParser.js - read cable parameters from the text of a manufacturer datasheet.
//
// Works on the positioned text items that pdf.js returns for each page: items on the same
// height become one row, the row is split into a label and a value, the label is matched
// against a multilingual dictionary (EN, NL, DE, FR, PL), and the value is converted to the
// unit Electrisim works in. Every value keeps its source: page, the printed text, and the
// conditions found in the label (temperature, frequency, duration, installation).
//
// Catalogue datasheets with one table row per cable size (often one table per voltage class) are
// read as tables: the column headers give the parameter and unit, footnotes and notes below the
// table give the reference conditions, and the user picks the cable (applyCatalogueEntry).
//
// No AI and no network: this runs in the browser on the text layer of the PDF. Scanned
// datasheets (no text layer) and unusual layouts need the AI route, which returns the same
// structure through parametersFromAiJson().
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
    outer: /(outer|overall|outside|external|buiten|au[ßs]en|ext[ée]rieur|zewn[ęe]trz)/,
    // "Water resistance", "UV resistant": properties of the sheath, not of the conductor.
    nonElectrical: /(water|fire|flame|\buv\b|abrasion|tear|chemical|\boil\b|corros|weather|ozone|impact|crush|termite|rodent|hydrocarbon)/,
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

    if (has(RX.resistance, l) && has(RX.nonElectrical, l)) return null;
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
    if (c.formation && !(c.note && c.note.includes(c.formation))) parts.push(c.formation);
    if (c.note) parts.push(c.note); // footnote of a catalogue table column
    return parts.join(', ');
}

// ---------------------------------------------------------------------------------------------
// Rows from pdf.js text items
// ---------------------------------------------------------------------------------------------

/**
 * Turn pdf.js text content into rows of cells.
 * pages: [{ page: 1, items: [{ str, x, y, width, height }] }] (x, y from item.transform[4], [5]).
 * Returns [{ page, y, h, cells: [{ text, x, xEnd }], text }], top to bottom (h = text height).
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
            r.cells = cells.map(c => ({ text: c.text.replace(/\s+/g, ' ').trim(), x: c.x, xEnd: c.xEnd })).filter(c => c.text);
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
            rows.push({ page: r.page, y: r.y, h: r.h, cells: r.cells, text: r.cells.map(c => c.text).join(' | ') });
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

export function normaliseLabel(s) {
    return String(s || '').toLowerCase().replace(/\s+/g, ' ').replace(/[:：]\s*$/, '').trim();
}

/** Split one row into label and value cells. */
export function splitRow(row) {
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

/** Label/value pairs of a row: the row itself, plus "Label: value" cells further right (two-column pages). */
export function labelValuePairs(row) {
    const pairs = [splitRow(row)];
    const cells = row.cells || [];
    for (let i = 1; i < cells.length; i++) {
        const m = cells[i].text.match(/^(.*?[^\d\s(]):\s*(.+)$/);
        if (m) pairs.push({ label: m[1], values: [m[2]] });
    }
    return pairs;
}

const PROSE_WORDS_RX = /\b(is|are|was|were|been|calculated|according|supposed|reserves?|shall|should|must|may|can|will|wird|werden|ist|sind|wordt|worden|zijn|est|sont|jest|please|note)\b/;
const TRAILING_WORD_RX = /\b(of|at|to|for|with|by|in|on|from|the|an|and|or|than|van|von|de|der|die|das|des|du|mit|bei|met|voor|bij|op|en|und|et|ou|à|au|aux|na|do|przy|dla|oraz)$/;

/** A sentence of running text ("Reactance (X) is calculated at 50 Hz and for ..."), not a label. */
export function isProse(label, valueText, quantity) {
    const l = normaliseLabel(label).replace(/[.,;]+$/, '');
    if (l.split(/\s+/).filter(Boolean).length > 9) return true;
    if (PROSE_WORDS_RX.test(l) || TRAILING_WORD_RX.test(l)) return true;
    if (quantity !== 'text') {
        const tail = String(valueText || '').replace(NUMBER_RX, ' ').replace(/[()[\],.;:]/g, ' ');
        const words = tail.split(/\s+/).filter(w => /^[a-zà-ž-]{3,}$/i.test(w) && !/^(max|min|nom|approx|per|bei|bij|und|and|sec|cont|kcmil)$/i.test(w));
        if (words.length >= 4) return true;
    }
    return false;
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
 * Returns { meta, params: { key: [candidate] }, decimalComma, rowsUsed, rowsTotal, catalogue, scDensity }.
 * candidate: { key, value, unit, rawText, rawValue, rawUnit, page, label, conditions, column, columns, ok, reason, source }
 * catalogue: null, or the cables of a catalogue datasheet; pick one with applyCatalogueEntry().
 */
export function extractCableParameters(rows, { decimalComma } = {}) {
    rows = rows || [];
    const allText = rows.map(r => r.text).join('\n');
    const dc = decimalComma ?? detectDecimalComma(allText);
    const params = {};
    const add = (cand) => {
        (params[cand.key] = params[cand.key] || []);
        // Page headers repeat on every page: keep the first copy of an identical value.
        const dup = params[cand.key].find(c => c.rawText === cand.rawText && c.column === cand.column && c.label === cand.label);
        if (!dup) params[cand.key].push(cand);
    };
    let rowsUsed = 0;

    // Catalogue tables (one row per size) and short-circuit current-density tables are not
    // label | value rows: read them as tables and keep them out of the label pass.
    const tables = findCatalogueTables(rows, dc);
    const scDensity = findScDensity(rows, dc);
    const inTable = new Set();
    tables.forEach(t => t.rowIndexes.forEach(i => inTable.add(i)));
    (scDensity?.rowIndexes || []).forEach(i => inTable.add(i));
    const freeRows = rows.filter((r, i) => !inTable.has(i));

    for (const row of freeRows) {
        for (const { label, values } of labelValuePairs(row)) {
            const nl = normaliseLabel(label);
            if (!nl || !values.length) continue;
            const key = matchLabel(nl, values.join(' '));
            if (!key) continue;
            const def = CABLE_PARAMETERS[key];
            if (isProse(label, values.join(' '), def.quantity)) continue;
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
    }

    // Fallbacks from free text: designation like "3x240/25", "2 x 16", "NA2XS2Y", "12/20 kV".
    const meta = { title: '', decimalComma: dc };
    const firstRows = freeRows.filter(r => r.page === (rows[0]?.page ?? 1)).slice(0, 8);
    const titleRow = firstRows.find(r => /\d+(?:[.,]\d+)?\s*\/\s*\d+(?:[.,]\d+)?\s*(?:\(\s*\d+(?:[.,]\d+)?\s*\))?\s*kV/i.test(r.text))
        || firstRows.find(r => /[A-Z]{2,}/.test(r.text));
    if (titleRow) meta.title = titleRow.cells.map(c => c.text).join(' ');
    if (!params.u0 && !params.u) {
        const src = freeRows.find(r => splitVoltageTriple(r.text, dc));
        const triple = src && splitVoltageTriple(src.text, dc);
        if (triple) {
            for (const k of ['u0', 'u', 'um']) {
                if (triple[k] == null) continue;
                add({ key: k, value: triple[k], unit: 'kV', rawText: triple.raw, rawValue: triple.raw, rawUnit: 'kV', page: src.page, label: '(from the type designation)', conditions: {}, column: 0, columns: 1, ok: true, source: 'reader' });
            }
        }
    }
    if (!params.n_cores || !params.cross_section) {
        const src = freeRows.find(r => /\b(\d{1,2})\s*[x×]\s*(\d{1,4}(?:[.,]\d+)?)\b/.test(r.text) && !/mm\b(?!²)/.test(r.text.replace(/mm²|mm2/g, '')));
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
    // The heading lines of the first page ("Medium voltage copper cable, XLPE insulation").
    const intro = firstRows.filter(r => r.cells.length <= 2);
    if (!params.conductor_material) {
        const src = intro.find(r => guessConductorMaterial(r.text));
        if (src) add({ key: 'conductor_material', value: guessConductorMaterial(src.text), unit: '', rawText: src.text, rawValue: src.text, rawUnit: '', page: src.page, label: '(from the title)', conditions: {}, column: 0, columns: 1, ok: true, source: 'reader' });
    }
    if (!params.insulation_material) {
        const src = [{ text: meta.title, page: 1 }, ...intro].find(r => guessInsulation(r.text));
        if (src) add({ key: 'insulation_material', value: guessInsulation(src.text), unit: '', rawText: src.text, rawValue: src.text, rawUnit: '', page: src.page, label: '(from the title)', conditions: {}, column: 0, columns: 1, ok: true, source: 'reader' });
    }
    if (!params.frequency) {
        const m = allText.match(/\b(50|60)\s*Hz\b/i);
        const src = m && rows.find(r => /\b(50|60)\s*Hz\b/i.test(r.text));
        if (m) add({ key: 'frequency', value: Number(m[1]), unit: 'Hz', rawText: m[0], rawValue: m[1], rawUnit: 'Hz', page: src?.page ?? 1, label: '(mentioned in the text)', conditions: {}, column: 0, columns: 1, ok: true, source: 'reader' });
    }

    meta.type = params.type_designation?.[0]?.value || meta.title || '';

    // Catalogue: tables with one row per size, or one label row with a value per size.
    let catalogue = null;
    const entries = [];
    tables.forEach((t, ti) => t.rows.forEach((row, ri) => entries.push({ table: ti, row: ri, size: row.size, cells: row.cells, label: row.size.raw })));
    if (entries.length) {
        catalogue = { kind: 'rows', tables, entries };
    } else {
        const sizes = (params.cross_section || []).filter(c => c.ok && c.columns >= 2 && c.source === 'reader');
        if (sizes.length >= 2 && new Set(sizes.map(c => c.label)).size === 1) {
            catalogue = {
                kind: 'columns',
                tables: [{ label: sizes[0].label || 'Sizes', title: sizes[0].label, page: sizes[0].page, voltage: null, columns: [] }],
                entries: sizes.map(c => ({ table: 0, column: c.column, columns: c.columns, size: { nCores: null, crossSection: c.value, screen: null, raw: `${c.value} mm²` }, label: `${c.value} mm²` })),
            };
        }
    }
    if (!catalogue && scDensity && !params.sc_current_conductor) {
        const S = (params.cross_section || []).find(c => c.ok)?.value;
        if (S) addScFromDensity(params, scDensity, S);
    }
    return { meta, params, decimalComma: dc, rowsUsed, rowsTotal: rows.length, catalogue, scDensity };
}

// ---------------------------------------------------------------------------------------------
// Catalogue tables: one row per cable size, column headers above, footnotes below
// ---------------------------------------------------------------------------------------------

const SIZE_RX = /^(\d{1,2})\s*[x×]\s*(\d{1,4}(?:[.,]\d+)?)(?:\s*(?:rm|re|sm|se|rmv|ocu|oal)\b\.?)?(?:\s*\/\s*(\d{1,3}(?:[.,]\d+)?))?/i;

/** "1 x 240", "3x240/25", "1x240RM/25" -> { nCores, crossSection, screen, raw }; null otherwise. */
export function parseSize(text, decimalComma = false) {
    const m = String(text || '').trim().match(SIZE_RX);
    if (!m) return null;
    const crossSection = parseNumber(m[2], decimalComma);
    if (!(crossSection > 0)) return null;
    const screen = m[3] ? parseNumber(m[3], decimalComma) : NaN;
    return { nCores: Number(m[1]), crossSection, screen: Number.isFinite(screen) ? screen : null, raw: m[0].trim().replace(/\s+/g, ' ') };
}

const cellCentre = (c) => (Number.isFinite(c.xEnd) && c.xEnd > c.x ? (c.x + c.xEnd) / 2 : c.x);
const median = (xs) => { const s = xs.filter(Number.isFinite).sort((a, b) => a - b); return s.length ? s[Math.floor((s.length - 1) / 2)] : NaN; };
const SUPERSCRIPT_DIGITS = { '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9' };
const ELECTRICAL_KEYS = ['r_dc20', 'r_ac', 'reactance', 'inductance', 'capacitance', 'current_ground', 'current_air', 'current_duct',
    'sc_current_conductor', 'r0', 'x0', 'c0'];

/** Size of a table row: "1 x 240 | H16 | 18,1 | ..." (or a plain cross-section "240 | ..."); null if not a data row. */
function dataRowSize(row, dc) {
    const cells = row.cells || [];
    if (cells.length < 4 || cells.slice(1).filter(c => /\d/.test(c.text)).length < 3) return null;
    const size = parseSize(cells[0].text, dc);
    if (size) return size;
    const t = cells[0].text.trim();
    if (/^\d{1,4}(?:[.,]\d+)?$/.test(t) && cells.every(c => /\d/.test(c.text))) {
        return { nCores: null, crossSection: parseNumber(t, dc), screen: null, raw: `${t} mm²`, plain: true };
    }
    return null;
}

/**
 * Column header of a catalogue table -> { key, unit, conditions, footnote }.
 * Headers use words ("Conductor diameter (mm)", "Current rating in ground (A)") or symbols
 * ("R max. 20°C (Ω/km)", "X (Ω/km)", "C (µF/km)", "Open air (A) 1").
 */
export function matchColumnLabel(label) {
    const text = String(label || '').trim();
    const fnMatch = text.match(/\)\s*([1-9])\s*$/) || text.match(/([¹²³⁴⁵⁶⁷⁸⁹])\s*$/);
    const footnote = fnMatch ? (SUPERSCRIPT_DIGITS[fnMatch[1]] || fnMatch[1]) : null;
    const clean = fnMatch ? text.slice(0, fnMatch.index + (fnMatch[0].startsWith(')') ? 1 : 0)).trim() : text;
    const l = normaliseLabel(clean);
    const unit = (clean.match(UNIT_IN_LABEL_RX) || [])[1] || '';
    const nu = normaliseUnit(unit);
    const sym = l.replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim();
    const inTable = (q) => nu in (UNIT_FACTORS[q] || {});
    let key = matchLabel(l);
    if (['type_designation', 'article_number', 'description', 'rating_conditions', 'frequency'].includes(key)) key = null;
    if (!key) {
        if (/^r\s*[0₀]\b/.test(sym)) key = 'r0';
        else if (/^x\s*[0₀]\b/.test(sym)) key = 'x0';
        else if (/^c\s*[0₀]\b/.test(sym)) key = 'c0';
        else if (/^r(\s|$|[.'′]|1\b|dc|ac|20|70|90)/.test(sym) && (inTable('ohm_per_km') || !nu)) {
            const t = sym.match(/(\d{2,3})\s*°?\s*c\b/);
            key = /\bac\b|^rac/.test(sym) || (t && Number(t[1]) > 25) ? 'r_ac' : 'r_dc20';
        } else if (/^x(\s|$|[.'′]|1\b|l\b)/.test(sym) && inTable('ohm_per_km')) key = 'reactance';
        else if (/^l(\s|$|[.'′]|1\b)/.test(sym) && inTable('mh_per_km')) key = 'inductance';
        else if (/^c(\s|$|[.'′]|1\b|b\b)/.test(sym) && inTable('nf_per_km')) key = 'capacitance';
        else if (inTable('current')) {
            if (/(short|kurz|kort|zwarc|court|\bi\s*k\b|\bsc\b)/.test(sym)) key = /(screen|shield|scherm|schirm|[ée]cran|ekran)/.test(sym) ? 'sc_current_screen' : 'sc_current_conductor';
            else if (/(ground|soil|buried|earth|direct|grond|erde|terre|\bsol\b|ziemi|grunt)/.test(sym)) key = 'current_ground';
            else if (/(duct|pipe|conduit|buis|rohr|fourreau|\brur|kana[łl])/.test(sym)) key = 'current_duct';
            else if (/(\bair\b|lucht|\bluft\b|powietrz)/.test(sym)) key = 'current_air';
        } else if (nu === 'mm2' && /(screen|shield|scherm|schirm|[ée]cran|ekran|concentric)/.test(sym)) key = 'screen_cross_section';
    }
    const conditions = parseConditions(clean);
    if (key !== 'r_dc20' && key !== 'r_ac') delete conditions.temperatureC;
    return { key, unit, conditions, footnote };
}

/** Short summary of a rating footnote: installation, depth, soil, temperatures, formation, standard. */
export function summariseRatingNote(note) {
    const n = String(note || '').replace(/\s+/g, ' ').trim();
    const l = n.toLowerCase();
    const parts = [];
    if (/three single.?core|3 single.?core|3\s*[x×]\s*1/.test(l)) parts.push('3 single-core');
    if (/buried|in (the )?ground|in soil|laid direct|in earth|in erde|in de grond|w ziemi/.test(l)) parts.push('buried');
    else if (/(open|free|still)\s+air|in air|in luft|in lucht|w powietrzu/.test(l)) parts.push('in air');
    else if (/duct|conduit|pipe|rohr|buis/.test(l)) parts.push('in duct');
    const depth = l.match(/(\d+(?:[.,]\d+)?)\s*m\s*(?:of\s*)?(?:depth|deep|laying depth)|depth\s*(?:of\s*)?(\d+(?:[.,]\d+)?)\s*m\b/);
    if (depth) parts.push(`${(depth[1] || depth[2]).replace(',', '.')} m deep`);
    const rho = n.match(/(\d+(?:[.,]\d+)?)\s*K\s*[·.⋅*]?\s*m\s*\/\s*W/i);
    if (rho) parts.push(`${rho[1].replace(',', '.')} K·m/W`);
    const tg = l.match(/(\d{1,2})\s*°\s*c\s*(?:of\s*)?(?:ground|soil)|(?:ground|soil)\s*temperature\s*(?:of\s*)?(\d{1,2})\s*°\s*c/);
    if (tg) parts.push(`${tg[1] || tg[2]} °C ground`);
    const ta = l.match(/(\d{1,2})\s*°\s*c\s*(?:of\s*)?(?:ambient|air)|(?:ambient|air)\s*temperature\s*(?:of\s*)?(\d{1,2})\s*°\s*c/);
    if (ta) parts.push(`${ta[1] || ta[2]} °C ambient`);
    if (/trefoil|triangle|driehoek|dreieck/.test(l)) parts.push('trefoil');
    else if (/\bflat\b|vlak|nebeneinander/.test(l)) parts.push('flat');
    const std = n.match(/\b(IEC\s*60287(?:-\d+(?:-\d+)?)?|IEC\s*60502-2|VDE\s*0276(?:-\d+)?|NPR\s*3626|HD\s*620|BS\s*7671)\b/i);
    if (std) parts.push(std[1].replace(/\s+/g, ' '));
    return parts.length >= 2 ? parts.join(', ') : n.slice(0, 90);
}

// Notes under a table that qualify a column ("Reactance (X) is calculated at 50 Hz ... trefoil").
const NOTE_WORDS = {
    reactance: /(reactance|reactantie|reaktanz|r[ée]actance|reaktancj|\(x\))/i,
    inductance: /(inductance|inductie|induktivit|indukcyjn|\(l\))/i,
    capacitance: /(capacitance|capaciteit|kapazit|capacit[ée]|pojemno|\(c\))/i,
};

/** Catalogue tables of a document: data rows with the header lines above and the title line. */
export function findCatalogueTables(rows, dc = false) {
    const tables = [];
    let i = 0;
    while (i < rows.length) {
        const first = dataRowSize(rows[i], dc);
        if (!first) { i++; continue; }
        const block = [{ idx: i, size: first }];
        let j = i + 1;
        while (j < rows.length && rows[j].page === rows[i].page) {
            const s = dataRowSize(rows[j], dc);
            if (!s || !!s.plain !== !!first.plain || Math.abs(rows[j].cells.length - rows[i].cells.length) > 2) break;
            block.push({ idx: j, size: s });
            j++;
        }
        const t = buildCatalogueTable(rows, block, dc);
        if (t) tables.push(t);
        i = j;
    }
    // Footnotes ("1 Three single-core cables in open air at 30 °C ...") and notes of each page.
    const used = new Set(tables.flatMap(t => t.rowIndexes));
    for (const t of tables) {
        const pageRows = rows.map((r, k) => ({ r, k })).filter(({ r, k }) => r.page === t.page && !used.has(k));
        const footnotes = {};
        const notes = [];
        for (const { r } of pageRows) {
            const txt = r.cells.map(c => c.text).join(' ');
            const words = txt.split(/\s+/).filter(w => /[a-zà-ž]{2,}/i.test(w)).length;
            const fn = txt.match(/^([1-9¹²³⁴⁵⁶⁷⁸⁹])\s*([A-Z(].*)$/);
            if (fn && words >= 4) footnotes[SUPERSCRIPT_DIGITS[fn[1]] || fn[1]] = fn[2];
            else if (words >= 6) notes.push(txt);
        }
        for (const col of t.columns) {
            if (!col.key) continue;
            const note = col.footnote && footnotes[col.footnote];
            if (note) col.conditions.note = /^current_|^sc_current/.test(col.key) ? summariseRatingNote(note) : note.slice(0, 90);
            const words = NOTE_WORDS[col.key];
            if (words) {
                notes.filter(n => words.test(n)).forEach((n) => {
                    const nc = parseConditions(n);
                    if (nc.frequencyHz && !col.conditions.frequencyHz) col.conditions.frequencyHz = nc.frequencyHz;
                    if (nc.formation && !col.conditions.formation) col.conditions.formation = nc.formation;
                });
            }
        }
    }
    return tables;
}

function buildCatalogueTable(rows, block, dc) {
    const page = rows[block[0].idx].page;
    const dataRows = block.map(b => rows[b.idx]);
    // Column centres from the rows with the most common number of cells.
    const counts = {};
    dataRows.forEach(r => { counts[r.cells.length] = (counts[r.cells.length] || 0) + 1; });
    const n = Number(Object.entries(counts).sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0]);
    const ref = dataRows.filter(r => r.cells.length === n);
    const centres = Array.from({ length: n }, (_, k) => median(ref.map(r => cellCentre(r.cells[k]))));
    const nearest = (x) => centres.reduce((best, c, k) => (Math.abs(c - x) < Math.abs(centres[best] - x) ? k : best), 0);
    const cellsOf = (r) => {
        const out = new Array(n).fill('');
        if (r.cells.length === n) r.cells.forEach((c, k) => { out[k] = c.text; });
        else r.cells.forEach((c) => { const k = nearest(cellCentre(c)); out[k] = out[k] ? `${out[k]} ${c.text}` : c.text; });
        return out;
    };
    const xMin = Math.min(...ref.map(r => r.cells[0].x)) - 15;
    const xMax = Math.max(...ref.map(r => { const c = r.cells[n - 1]; return Number.isFinite(c.xEnd) ? c.xEnd : c.x + 20; })) + 15;

    // Header lines directly above the first data row, up to the title line or a gap.
    const pitch = dataRows.length > 1 ? median(dataRows.slice(1).map((r, k) => dataRows[k].y - r.y)) : (dataRows[0].h || 8) * 1.5;
    const headerIdx = [];
    let prevY = dataRows[0].y;
    for (let k = block[0].idx - 1; k >= 0 && headerIdx.length < 6; k--) {
        const r = rows[k];
        if (r.page !== page || r.y - prevY > Math.max(1.45 * pitch, 2.2 * (r.h || 8))) break;
        if (splitVoltageTriple(r.text, dc) || dataRowSize(r, dc)) break;
        if (!r.cells.some(c => cellCentre(c) >= xMin && cellCentre(c) <= xMax)) break;
        headerIdx.unshift(k);
        prevY = r.y;
    }
    // Title: a line with a voltage ("X-VOLT RHZ1 (S) 12/20 (24) kV") just above the header.
    const top = headerIdx.length ? headerIdx[0] : block[0].idx;
    let titleIdx = null;
    for (let k = top - 1; k >= 0 && k >= top - 3; k--) {
        const r = rows[k];
        if (r.page !== page || r.y - rows[top].y > 4 * pitch) break;
        if (splitVoltageTriple(r.text, dc)) { titleIdx = k; break; }
    }
    if (titleIdx == null && top > 0) {
        const r = rows[top - 1];
        if (r.page === page && r.cells.length === 1 && r.y - rows[top].y <= 2.5 * pitch && /[A-Za-z]/.test(r.text)) titleIdx = top - 1;
    }

    const colText = centres.map(() => []);
    headerIdx.forEach(k => rows[k].cells.forEach((c) => {
        const x = cellCentre(c);
        if (x >= xMin - 15 && x <= xMax + 15) colText[nearest(x)].push(c.text);
    }));
    const columns = colText.map((parts) => {
        const label = parts.join(' ').replace(/\s+/g, ' ').trim();
        return { label, ...matchColumnLabel(label) };
    });
    // A table of cables has at least two electrical columns (not a table of correction factors).
    if (columns.filter(c => ELECTRICAL_KEYS.includes(c.key)).length < 2) return null;
    if (block[0].size.plain && columns[0].key !== 'cross_section') return null;

    const title = titleIdx != null ? rows[titleIdx].cells.map(c => c.text).join(' ') : '';
    const voltage = title ? splitVoltageTriple(title, dc) : null;
    const baseType = voltage ? title.replace(voltage.raw, '').replace(/\s+/g, ' ').trim() : title;
    return {
        page,
        title,
        baseType,
        voltage,
        label: voltage ? voltage.raw : (title || `Table on page ${page}`),
        columns,
        rows: block.map((b) => ({ size: b.size, cells: cellsOf(rows[b.idx]), y: rows[b.idx].y })),
        rowIndexes: [...(titleIdx != null ? [titleIdx] : []), ...headerIdx, ...block.map(b => b.idx)],
    };
}

/** "Time (s) | 0,1 | ... | 1 | ..." above "A/mm2 | 452 | ... | 143 | ...": short-circuit current density. */
export function findScDensity(rows, dc = false) {
    for (let i = 0; i < rows.length - 1; i++) {
        const a = rows[i];
        if (!/^(time|duration|tijd|duur|zeit|dauer|czas|dur[ée]e|t)\b[^|]*(\(\s*s\s*\)|\[\s*s\s*\])/i.test(a.cells[0]?.text || '')) continue;
        for (let j = i + 1; j <= i + 2 && j < rows.length; j++) {
            const b = rows[j];
            if (b.page !== a.page) break;
            if (!/^(a\s*\/\s*mm\s*(2|²)|j\b|current density|stroomdichtheid|stromdichte)/i.test(b.cells[0]?.text || '')) continue;
            const ts = a.cells.slice(1).map(c => c.text);
            const js = b.cells.slice(1).map(c => c.text);
            if (ts.length < 2 || ts.length !== js.length) continue;
            const points = ts.map((t, k) => ({ t: parseNumber(t, dc), j: parseNumber(js[k], dc), raw: js[k] })).filter(p => p.t > 0 && p.j > 0);
            if (points.length >= 2) return { page: a.page, points, label: `${a.cells[0].text} / ${b.cells[0].text}`, rowIndexes: [i, j] };
        }
    }
    return null;
}

/** Short-circuit current of the conductor = density (A/mm² for 1 s) × cross-section. */
function addScFromDensity(params, d, S) {
    if (!d || !(S > 0)) return;
    const pt = d.points.find(p => Math.abs(p.t - 1) < 1e-9) || d.points.slice().sort((a, b) => Math.abs(a.t - 1) - Math.abs(b.t - 1))[0];
    if (!pt) return;
    params.sc_current_conductor = [{
        key: 'sc_current_conductor', value: pt.j * S, unit: 'A', rawText: `${pt.raw} A/mm² × ${S} mm² for ${pt.t} s`,
        rawValue: pt.raw, rawUnit: 'A/mm²', factor: S, page: d.page, label: `${d.label}: current density × cross-section`,
        conditions: { durationS: pt.t }, column: 0, columns: 1, ok: true, source: 'reader',
    }];
}

/** Candidates of one catalogue row: size, voltage of its table, and one value per known column. */
function catalogueRowParams(t, entry, dc) {
    const out = {};
    const where = { label: t.label, size: entry.size.raw, page: t.page };
    const put = (cand) => { (out[cand.key] = out[cand.key] || []).push({ page: t.page, column: 0, columns: 1, source: 'reader', table: where, conditions: {}, ok: true, ...cand }); };
    const sizeLabel = t.columns[0]?.label || 'Size';
    if (entry.size.nCores) put({ key: 'n_cores', value: entry.size.nCores, unit: '', rawText: entry.size.raw, rawValue: String(entry.size.nCores), rawUnit: '', label: sizeLabel });
    put({ key: 'cross_section', value: entry.size.crossSection, unit: 'mm²', rawText: entry.size.raw, rawValue: String(entry.size.crossSection), rawUnit: 'mm²', label: sizeLabel });
    if (entry.size.screen) put({ key: 'screen_cross_section', value: entry.size.screen, unit: 'mm²', rawText: entry.size.raw, rawValue: String(entry.size.screen), rawUnit: 'mm²', label: sizeLabel });
    if (t.voltage) {
        for (const k of ['u0', 'u', 'um']) {
            if (t.voltage[k] != null) put({ key: k, value: t.voltage[k], unit: 'kV', rawText: t.voltage.raw, rawValue: t.voltage.raw, rawUnit: 'kV', label: 'Table title' });
        }
    }
    t.columns.forEach((col, k) => {
        if (!col.key || (k === 0 && (col.key === 'cross_section' || col.key === 'n_cores'))) return;
        if (out[col.key]) return; // size and voltage come from the row and the table title
        const text = entry.cells[k];
        if (!text || !/\d/.test(text)) return;
        const def = CABLE_PARAMETERS[col.key];
        const p = parseQuantity(text, def.quantity, { decimalComma: dc, unitHint: col.unit });
        put({
            key: col.key, value: p.value, unit: p.unit ?? CANONICAL_UNIT[def.quantity], rawText: text, rawValue: p.rawValue, rawUnit: p.rawUnit,
            factor: p.factor, label: col.label, conditions: { ...col.conditions }, ok: !!p.ok, reason: p.reason || '',
        });
    });
    return out;
}

/**
 * The extraction for one cable of a catalogue (index into result.catalogue.entries): its row
 * values replace the general values of the document, the rest (temperatures, material) stays.
 */
export function applyCatalogueEntry(result, index) {
    const cat = result?.catalogue;
    const entry = cat?.entries?.[index];
    if (!entry) return result;
    const t = cat.tables[entry.table];
    let params = {};
    let type = result.meta?.type || '';
    let sizeNote;
    if (cat.kind === 'columns') {
        for (const [k, list] of Object.entries(result.params)) {
            const kept = list.filter(c => c.columns !== entry.columns || c.column === entry.column);
            if (kept.length) params[k] = kept;
        }
        type = `${type} ${entry.size.raw}`.trim();
        sizeNote = `Column ${entry.column + 1} of ${entry.columns} (${entry.size.raw}), page ${t.page}.`;
    } else {
        const fromRow = catalogueRowParams(t, entry, result.decimalComma);
        const replaced = new Set([...Object.keys(fromRow), 'n_cores', 'cross_section', 'screen_cross_section', ...(t.voltage ? ['u0', 'u', 'um'] : [])]);
        for (const [k, list] of Object.entries(result.params)) if (!replaced.has(k)) params[k] = list;
        params = { ...params, ...fromRow };
        type = [t.baseType || type, entry.size.raw, t.voltage?.raw].filter(Boolean).join(' ');
        sizeNote = `Row ${entry.size.raw} of the ${t.label} table, page ${t.page}.`;
    }
    if (!params.sc_current_conductor && result.scDensity) addScFromDensity(params, result.scDensity, entry.size.crossSection);
    return { ...result, params, meta: { ...result.meta, type, sizeNote }, catalogueIndex: index };
}

/**
 * Catalogue entry to preselect: the lowest rated voltage U that covers the bus voltage, then the
 * size named in the line ("A1-2 cable 1x240 Al" -> 240 mm²); otherwise the first entry.
 */
export function pickCatalogueEntry(catalogue, { busKv = null, hintText = '' } = {}) {
    const entries = catalogue?.entries || [];
    if (!entries.length) return -1;
    let pool = entries.map((e, i) => ({ e, i }));
    const vOf = (e) => catalogue.tables[e.table]?.voltage;
    if (busKv > 0) {
        const fits = pool.filter(({ e }) => { const v = vOf(e); return v && v.u >= busKv * 0.95 && (v.um ?? v.u * 1.1) >= busKv; });
        if (fits.length) {
            const minU = Math.min(...fits.map(({ e }) => vOf(e).u));
            pool = fits.filter(({ e }) => vOf(e).u === minU);
        }
    }
    const m = String(hintText || '').match(/(\d{1,2})\s*[x×]\s*(\d{2,4})(?![\d.,])/);
    if (m) {
        const hit = pool.find(({ e }) => e.size.crossSection === Number(m[2]) && e.size.nCores === Number(m[1]))
            || pool.find(({ e }) => e.size.crossSection === Number(m[2]));
        if (hit) return hit.i;
    }
    return pool[0].i;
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
