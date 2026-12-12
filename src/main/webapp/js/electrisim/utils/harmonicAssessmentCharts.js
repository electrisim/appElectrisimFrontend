// harmonicAssessmentCharts.js - characteristic charts of the harmonic assessment: what the requirement
// set (TSO limits) asks for at every order, and the grid impedance locus in the R-X plane.
//
// The study dialog draws them from its inputs, before the study runs. For that, this file repeats the
// rules of the backend (harmonic_assessment_presets.py and harmonic_assessment_requirements.py): the
// planning-level tables, the emission-limit methods of each requirement set, the background options
// and the locus format. The backend stays the reference: the results dialog draws the values the
// study returned. Keep both in step when a set or a table changes.

const LIMIT_FLOOR = 0.01;

// ---------------------------------------------------------------------------------------------- tables

const LEVEL_TABLES = {
    lv: {
        thd: 8.0, odd: { 5: 6.0, 7: 5.0, 11: 3.5, 13: 3.0 }, oddRest: (h) => 2.27 * 17.0 / h - 0.27,
        triplen: { 3: 5.0, 9: 1.5, 15: 0.4, 21: 0.3 }, triplenRest: 0.2,
        even: { 2: 2.0, 4: 1.0, 6: 0.5, 8: 0.5 }, evenRest: (h) => 0.25 * 10.0 / h + 0.25,
        source: 'IEC 61000-2-2 compatibility levels (LV)'
    },
    mv: {
        thd: 6.5, odd: { 5: 5.0, 7: 4.0, 11: 3.0, 13: 2.5 }, oddRest: (h) => 1.9 * 17.0 / h - 0.2,
        triplen: { 3: 4.0, 9: 1.2, 15: 0.3, 21: 0.2 }, triplenRest: 0.2,
        even: { 2: 1.8, 4: 1.0, 6: 0.5, 8: 0.5 }, evenRest: (h) => 0.25 * 10.0 / h + 0.22,
        source: 'IEC 61000-3-6 planning levels (MV)'
    },
    hv: {
        thd: 3.0, odd: { 5: 2.0, 7: 2.0, 11: 1.5, 13: 1.5 }, oddRest: (h) => 1.2 * 17.0 / h,
        triplen: { 3: 2.0, 9: 1.0, 15: 0.3, 21: 0.2 }, triplenRest: 0.2,
        even: { 2: 1.4, 4: 0.8, 6: 0.4, 8: 0.4 }, evenRest: (h) => 0.19 * 10.0 / h + 0.16,
        source: 'IEC 61000-3-6 planning levels (HV-EHV)'
    }
};

function levelKey(kv) {
    if (kv <= 1.0) return 'lv';
    if (kv <= 35.0) return 'mv';
    return 'hv';
}

function iecLevel(h, kv) {
    const t = LEVEL_TABLES[levelKey(kv)];
    if (h % 2 === 0) return t.even[h] ?? t.evenRest(h);
    if (h % 3 === 0) return t.triplen[h] ?? t.triplenRest;
    return t.odd[h] ?? Math.max(t.oddRest(h), 0.1);
}

/** Poland, regulation § 45 ust. 1 pkt 4 lit. b (110 kV and above), % of the fundamental. */
function polandLevel(h) {
    if (h % 2 === 0) return { 2: 1.5, 4: 1.0 }[h] ?? 0.5;
    if (h % 3 === 0) return { 3: 2.0, 9: 1.0, 15: 0.5 }[h] ?? 0.5;
    return { 5: 2.0, 7: 2.0, 11: 1.5, 13: 1.5, 17: 1.0, 19: 1.0, 23: 0.7, 25: 0.7 }[h] ?? (0.2 + 0.5 * 25.0 / h);
}

const PLANNING = {
    iec: { level: iecLevel, thd: (kv) => LEVEL_TABLES[levelKey(kv)].thd, source: (kv) => LEVEL_TABLES[levelKey(kv)].source },
    pl_s45: { level: (h) => polandLevel(h), thd: () => 3.0, source: () => 'Polish regulation § 45 ust. 1 (orders 2 to 50, THD 3 %)' }
};

/** The numbers of each requirement set (harmonic_assessment_presets.REQUIREMENT_SETS). */
const SETS = {
    iec: { short: 'IEC 61000-3-6 allocation (generic)', planning: 'iec', maxOrder: 50, emission: { method: 'iec_allocation' }, thd: null },
    pl_reg_gen: { short: 'Poland, regulation § 45 ust. 4', planning: 'pl_s45', maxOrder: 50, minKv: 110, emission: { method: 'fraction_of_planning', fraction: 0.5 }, thd: 1.5 },
    pl_iriesp_220: { short: 'Poland, IRiESP 2.2.3.3.3.8.3', planning: 'pl_s45', maxOrder: 50, minKv: 220, emission: { method: 'fixed', value: 1.0 }, thd: 1.5 },
    pl_iriesp_110: { short: 'Poland, IRiESP 2.2.3.3.3.8.4', planning: 'pl_s45', maxOrder: 50, minKv: 110, maxKv: 110, emission: { method: 'fixed', value: 1.5 }, thd: 2.5 },
    ie_eirgrid: { short: 'EirGrid policy on harmonics', planning: 'iec', maxOrder: 40, emission: { method: 'headroom_share', share: 0.30, uplift: 1.20, zeroFloor: 0.05 }, thd: 'method' },
    dk_tr327: { short: 'Energinet TR 3.2.7 headroom method', planning: 'iec', maxOrder: 50, emission: { method: 'headroom_margin', margin: 0.10 }, thd: 'method' },
    custom: { short: 'TSO values entered in the dialog', planning: 'iec', maxOrder: 50, emission: { method: 'iec_allocation' }, thd: null }
};

const EHV_BACKGROUND = {
    2: 0.10, 3: 0.40, 4: 0.08, 5: 1.00, 6: 0.05, 7: 0.60, 8: 0.05, 9: 0.15, 10: 0.04, 11: 0.35, 12: 0.03, 13: 0.30,
    14: 0.03, 15: 0.06, 16: 0.03, 17: 0.15, 18: 0.02, 19: 0.12, 20: 0.02, 21: 0.04, 22: 0.02, 23: 0.10, 24: 0.02, 25: 0.08
};

function illustrativeBackground(h) {
    if (EHV_BACKGROUND[h] !== undefined) return EHV_BACKGROUND[h];
    if (h % 2 === 0) return 0.02;
    if (h % 3 === 0) return 0.03;
    return 0.05;
}

function summationExponent(h) {
    if (h < 5) return 1.0;
    if (h <= 10) return 1.4;
    return 2.0;
}

function iecAllocation(h, planning, background, si, st) {
    const a = summationExponent(h);
    const g = Math.pow(Math.max(Math.pow(planning, a) - Math.pow(background, a), 0), 1 / a);
    return g * Math.pow(Math.max(si, 1e-9) / Math.max(st, si, 1e-9), 1 / a);
}

function methodLimit(m, h, planning, background, si, st, stGiven, margin, thd = false) {
    switch (m.method) {
        case 'fraction_of_planning': return m.fraction * planning;
        case 'fixed': return m.value;
        case 'headroom_share': {
            const v = m.share * Math.max(planning - m.uplift * background, 0);
            return v > 0 ? v : m.zeroFloor;
        }
        case 'headroom_margin': {
            const share = stGiven ? Math.min(Math.max(si, 1e-9) / Math.max(stGiven, si, 1e-9), 1) : 1;
            return Math.max(planning * (1 - margin) - background, 0) * share;
        }
        default: return iecAllocation(thd ? 2 : h, planning, background, si, st);
    }
}

function methodText(set, si, st, stGiven, margin) {
    const m = set.emission;
    switch (m.method) {
        case 'fraction_of_planning': return `${Math.round(m.fraction * 100)} % of the planning level of each order`;
        case 'fixed': return `${m.value} % at every order`;
        case 'headroom_share': return `${Math.round(m.share * 100)} % of (planning level − ${m.uplift} × background); at least ${m.zeroFloor} %`;
        case 'headroom_margin':
            return `planning level − background − planning margin ${Math.round(margin * 100)} %` + (stGiven && si ? ` × S_i/S_t (${Math.round(si)} / ${Math.round(stGiven)} MVA)` : '');
        default: return `IEC 61000-3-6 allocation: G_h × (S_i/S_t)^(1/α), S_i ${Math.round(si)} MW, S_t ${Math.round(st)} MVA`;
    }
}

/** '5:1.1, 7:0.8' or one order and value per row (as harmonic_assessment_requirements.parse_order_values). */
export function parseOrderValues(text) {
    const out = {};
    const items = [];
    String(text || '').split(/\r?\n/).forEach((raw) => {
        const line = raw.split('#')[0].trim();
        if (!line) return;
        if (line.includes(':')) {
            line.replace(/;/g, ',').split(',').forEach((tok) => {
                const i = tok.indexOf(':');
                if (i > 0) items.push([tok.slice(0, i), tok.slice(i + 1)]);
            });
            return;
        }
        let parts;
        if (line.includes(';') || line.includes('\t')) parts = line.replace(/\t/g, ';').split(';').map((t) => t.trim().replace(',', '.')).filter(Boolean);
        else parts = line.replace(/,/g, ' ').split(/\s+/).filter(Boolean);
        if (parts.length >= 2) items.push([parts[0], parts[1]]);
    });
    items.forEach(([k, v]) => {
        const h = Math.trunc(parseFloat(String(k).trim()));
        const val = Number(String(v).trim());
        if (h > 1 && h <= 100 && Number.isFinite(val) && val >= 0) out[h] = val;
    });
    return out;
}

function numOr(v, d) {
    const n = parseFloat(v);
    return Number.isFinite(n) ? n : d;
}

/**
 * What the requirement set asks for at every order, from the dialog values.
 * ctx: { vnKv (PoC voltage), pRated (plant rating, MW) }.
 * Returns { orders, planning, background, limit, entered, thd: {...}, set, method, warnings }.
 */
export function requirementCurves(values, ctx) {
    const key = SETS[values.requirement_set] ? values.requirement_set : 'iec';
    const set = SETS[key];
    const kv = ctx.vnKv || 400;
    const maxOrder = Math.round(Math.min(Math.max(numOr(values.max_order, set.maxOrder), 25), 100));
    const orders = [];
    for (let h = 2; h <= maxOrder; h++) orders.push(h);
    const plEntered = parseOrderValues(values.planning_levels);
    const limEntered = parseOrderValues(values.emission_limits);
    const bgEntered = parseOrderValues(values.background_values);
    const pt = PLANNING[set.planning];
    const planning = orders.map((h) => plEntered[h] ?? pt.level(h, kv));

    let bgType = String(values.background_type || '').toLowerCase();
    if (!['fraction', 'illustrative_ehv', 'none', 'values'].includes(bgType)) bgType = Object.keys(bgEntered).length ? 'values' : 'fraction';
    if (bgType === 'values' && !Object.keys(bgEntered).length) bgType = 'fraction';
    const frac = Math.min(Math.max(numOr(values.background_percent_of_planning, 50), 0), 100) / 100;
    const background = orders.map((h, k) => {
        if (bgType === 'values') return bgEntered[h] ?? 0;
        if (bgType === 'illustrative_ehv') return Math.min(illustrativeBackground(h), 0.9 * planning[k]);
        if (bgType === 'none') return 0;
        return frac * planning[k];
    });

    const si = Math.max(ctx.pRated || 0, 0);
    const stGiven = numOr(values.allocation_s_t_mva, null) || null;
    const st = stGiven || 4 * Math.max(si, 1);
    const margin = Math.min(Math.max(numOr(values.planning_margin_pct, 100 * (set.emission.margin ?? 0.10)), 0), 90) / 100;
    const entered = orders.map((h) => limEntered[h] !== undefined);
    const limit = orders.map((h, k) => Math.max(limEntered[h] ?? methodLimit(set.emission, h, planning[k], background[k], si, st, stGiven, margin), LIMIT_FLOOR));

    const plThdIn = numOr(values.planning_thd_pct, null);
    const planningThd = plThdIn > 0 ? plThdIn : pt.thd(kv);
    const bgThd = Math.sqrt(background.reduce((a, v) => a + v * v, 0));
    const thdIn = numOr(values.emission_thd_pct, null);
    let thdLimit;
    let thdHow;
    if (thdIn > 0) { thdLimit = thdIn; thdHow = 'entered in the dialog'; }
    else if (typeof set.thd === 'number') { thdLimit = set.thd; thdHow = 'fixed by the requirement set'; }
    else if (set.thd === 'method') { thdLimit = methodLimit(set.emission, 0, planningThd, bgThd, si, st, stGiven, margin, true); thdHow = "the set's method applied to the THD"; }
    else { thdLimit = Math.sqrt(limit.reduce((a, v) => a + v * v, 0)); thdHow = 'root-sum-square of the per-order limits'; }

    const warnings = [];
    if (set.minKv !== undefined && kv < set.minKv - 1e-6) warnings.push(`The set applies at ${set.minKv} kV and above; the PoC is at ${kv} kV.`);
    if (set.maxKv !== undefined && kv > set.maxKv + 1e-6) warnings.push(`The set applies at ${set.maxKv} kV; the PoC is at ${kv} kV.`);
    let method = methodText(set, si, st, stGiven, margin);
    const enteredOrders = orders.filter((h, k) => entered[k]);
    if (enteredOrders.length) method += `; TSO limits entered at ${enteredOrders.length} order(s)`;
    return {
        orders, planning, background, limit, entered, set: set.short, method, warnings,
        planningSource: pt.source(kv) + (Object.keys(plEntered).length ? '; values entered in the dialog' : ''),
        thd: { planning: planningThd, limit: Math.max(thdLimit, LIMIT_FLOOR), how: thdHow, background: bgThd }
    };
}

// ---------------------------------------------------------------------------------------------- loci

const BAND_RE = /^\s*([0-9]+(?:\.[0-9]*)?)\s*(?:-\s*([0-9]+(?:\.[0-9]*)?))?\s*(hz)?\s*:\s*([a-z]+)\s*(.*)$/i;
const NUM_RE = /[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g;

/** Impedance loci per order band, one per line (as harmonic_assessment_presets.parse_loci). */
export function parseLoci(text, f1 = 50) {
    const shapes = [];
    const errors = [];
    String(text || '').split(/\r?\n/).forEach((raw, i) => {
        const n = i + 1;
        const line = raw.split('#')[0].trim();
        if (!line) return;
        const m = BAND_RE.exec(line);
        if (!m) { errors.push(`line ${n}: expected "<from>-<to>: sector|circle|polygon <values>"`); return; }
        let lo = parseFloat(m[1]);
        let hi = parseFloat(m[2] || m[1]);
        if (m[3]) { lo /= f1; hi /= f1; }
        if (hi < lo) [lo, hi] = [hi, lo];
        let kind = m[4].toLowerCase();
        const nums = (m[5].match(NUM_RE) || []).map(Number);
        const shape = { h_min: lo, h_max: hi, kind, line: n, hz: !!m[3] };
        if (kind === 'sector') {
            if (![2, 4].includes(nums.length) || !(nums[0] >= -90 && nums[0] < nums[1] && nums[1] <= 90)) { errors.push(`line ${n}: sector needs angle_min, angle_max and optionally z_min, z_max`); return; }
            Object.assign(shape, { a_min: nums[0], a_max: nums[1] });
            if (nums.length === 4) {
                if (!(nums[2] > 0 && nums[2] < nums[3])) { errors.push(`line ${n}: z_min must be positive and below z_max`); return; }
                Object.assign(shape, { z_min: nums[2], z_max: nums[3] });
            }
        } else if (kind === 'circle') {
            if (![3, 4].includes(nums.length) || nums[2] <= 0) { errors.push(`line ${n}: circle needs centre R, centre X, radius and optionally minimum R`); return; }
            Object.assign(shape, { rc: nums[0], xc: nums[1], radius: nums[2] });
            if (nums.length === 4) {
                if (nums[3] >= nums[0] + nums[2]) { errors.push(`line ${n}: the minimum R leaves nothing of the circle`); return; }
                shape.r_min = nums[3];
            }
        } else if (kind === 'polygon' || kind === 'poly') {
            if (nums.length < 6 || nums.length % 2) { errors.push(`line ${n}: polygon needs at least three corners R, X`); return; }
            kind = shape.kind = 'polygon';
            shape.points = [];
            for (let k = 0; k < nums.length; k += 2) shape.points.push([nums[k], nums[k + 1]]);
        } else {
            errors.push(`line ${n}: unknown shape "${kind}"`);
            return;
        }
        shapes.push(shape);
    });
    return { shapes, errors };
}

export function covers(shape, h) {
    return shape.h_min - 1e-9 <= h && h <= shape.h_max + 1e-9;
}

function sectorPerimeter(zlo, zhi, aLo, aHi, n = 48) {
    const pts = [];
    const rad = Math.PI / 180;
    for (let i = 0; i <= n; i++) {
        const a = (aLo + (aHi - aLo) * i / n) * rad;
        pts.push([zlo * Math.cos(a), zlo * Math.sin(a)]);
    }
    for (let i = n; i >= 0; i--) {
        const a = (aLo + (aHi - aLo) * i / n) * rad;
        pts.push([zhi * Math.cos(a), zhi * Math.sin(a)]);
    }
    return pts;
}

/**
 * Closed perimeter [[R, X], ...] in ohm of one shape at order h. zAtScMax and zAtScMin are the
 * fundamental short-circuit impedances V^2/S_sc at the maximum and the minimum short-circuit power.
 */
export function shapePerimeter(shape, h, zAtScMax, zAtScMin, n = 72) {
    if (shape.kind === 'sector') {
        const zlo = shape.z_min !== undefined ? shape.z_min : h * zAtScMax;
        const zhi = shape.z_max !== undefined ? shape.z_max : h * zAtScMin;
        return sectorPerimeter(zlo, Math.max(zhi, zlo * 1.0001), shape.a_min, shape.a_max);
    }
    if (shape.kind === 'circle') {
        const pts = [];
        const rmin = shape.r_min;
        for (let i = 0; i < n; i++) {
            const th = 2 * Math.PI * i / n;
            const r = shape.rc + shape.radius * Math.cos(th);
            const x = shape.xc + shape.radius * Math.sin(th);
            pts.push([rmin !== undefined ? Math.max(r, rmin) : r, x]);
        }
        return pts;
    }
    return (shape.points || []).map((p) => [p[0], p[1]]);
}

/**
 * The locus of the study: { type, shapes, generic: [aMin, aMax], zAtScMax, zAtScMin, errors }.
 * values: the dialog values; grid: { vnKv, scMax, scMin } (MVA).
 */
export function locusFromValues(values, grid, f1 = 50) {
    let type = String(values.locus_type || 'sector').toLowerCase();
    if (type === 'polygons') type = 'tso';
    const aMax = Math.min(Math.max(numOr(values.locus_angle_max_deg, 80), 0), 89.9);
    const aMin = Math.min(Math.max(numOr(values.locus_angle_min_deg, -80), -89.9), 0);
    let shapes = [];
    let errors = [];
    if (type === 'sector_bands') {
        const r = parseLoci(String(values.locus_bands || '').trim() || '2-7: sector -85, 85\n8-19: sector -80, 80\n20-50: sector -75, 75', f1);
        shapes = r.shapes.filter((s) => s.kind === 'sector');
        errors = r.errors;
    } else if (type === 'tso') {
        const r = parseLoci(values.tso_loci_text, f1);
        shapes = r.shapes;
        errors = r.errors;
    }
    if ((type === 'sector_bands' || type === 'tso') && !shapes.length) type = 'sector';
    const vn = grid.vnKv || 400;
    return { type, shapes, generic: [aMin, aMax], zAtScMax: vn * vn / grid.scMax, zAtScMin: vn * vn / grid.scMin, errors, vnKv: vn, f1 };
}

/** The shapes that apply at order h (the generic sector where no shape covers it). */
export function locusAt(locus, h) {
    if (locus.type === 'none') return [];
    const own = locus.shapes.filter((s) => covers(s, h));
    if (own.length) return own.map((s) => ({ shape: s, perimeter: shapePerimeter(s, h, locus.zAtScMax, locus.zAtScMin), generic: false }));
    const g = { kind: 'sector', a_min: locus.generic[0], a_max: locus.generic[1] };
    return [{ shape: g, perimeter: shapePerimeter(g, h, locus.zAtScMax, locus.zAtScMin), generic: true }];
}

export function describeShape(shape, h, locus) {
    const band = shape.h_min === undefined ? '' : (shape.hz
        ? `${fmt(shape.h_min * locus.f1, 0)}-${fmt(shape.h_max * locus.f1, 0)} Hz`
        : `orders ${fmt(shape.h_min, 1)}-${fmt(shape.h_max, 1)}`);
    let what;
    if (shape.kind === 'sector') {
        const zlo = shape.z_min !== undefined ? shape.z_min : h * locus.zAtScMax;
        const zhi = shape.z_max !== undefined ? shape.z_max : h * locus.zAtScMin;
        what = `sector ${fmt(shape.a_min, 0)}° to +${fmt(shape.a_max, 0)}°, |Z| ${fmt(zlo, 1)} to ${fmt(zhi, 1)} Ω`;
    } else if (shape.kind === 'circle') {
        what = `circle, centre ${fmt(shape.rc, 0)} + j${fmt(shape.xc, 0)} Ω, radius ${fmt(shape.radius, 0)} Ω` + (shape.r_min !== undefined ? `, R ≥ ${fmt(shape.r_min, 0)} Ω` : '');
    } else {
        what = `polygon with ${(shape.points || []).length} corners`;
    }
    return band ? `${what} (${band})` : what;
}

/** Short-circuit equivalent R + jhX (ohm) at order h. */
export function scPoint(h, vnKv, sc, rx) {
    const z1 = vnKv * vnKv / sc;
    const x = z1 / Math.sqrt(1 + rx * rx);
    return [rx * x, h * x];
}

// ---------------------------------------------------------------------------------------------- SVG

function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function fmt(v, d = 2) {
    if (v === null || v === undefined || !Number.isFinite(Number(v))) return '–';
    if (Math.abs(Number(v)) < 1e-9) return '0';
    return Number(v).toLocaleString('en-GB', { minimumFractionDigits: 0, maximumFractionDigits: d });
}

function niceTicks(lo, hi, target = 5) {
    const span = Math.max(hi - lo, 1e-9);
    const raw = span / target;
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= target) || 10 * mag;
    const out = [];
    for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) out.push(+v.toPrecision(10));
    return out;
}

function svgOpen(W, H) {
    return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;background:#fff;border:1px solid #e9ecef;border-radius:6px;" ` +
        'xmlns="http://www.w3.org/2000/svg" font-family="-apple-system,Segoe UI,Arial,sans-serif">';
}

function legend(items, x, y, fs, maxW) {
    let svg = '';
    let lx = x;
    let ly = y;
    items.forEach((it) => {
        const w = 22 + fs * 0.56 * it.label.length + 14;
        if (lx + w > x + maxW && lx > x) { lx = x; ly += fs + 6; }
        if (it.kind === 'bar') svg += `<rect x="${lx}" y="${ly - fs * 0.75}" width="14" height="${fs * 0.85}" fill="${it.fill}" stroke="${it.stroke || 'none'}"/>`;
        else if (it.kind === 'square') svg += `<rect x="${lx + 7 - fs * 0.32}" y="${ly - fs * 0.64}" width="${fs * 0.64}" height="${fs * 0.64}" fill="${it.fill}"/>`;
        else if (it.kind === 'cross') svg += `<g stroke="${it.fill}" stroke-width="2"><line x1="${lx + 2}" x2="${lx + 12}" y1="${ly - fs * 0.8}" y2="${ly}"/><line x1="${lx + 2}" x2="${lx + 12}" y1="${ly}" y2="${ly - fs * 0.8}"/></g>`;
        else if (it.kind === 'dot') svg += `<circle cx="${lx + 7}" cy="${ly - fs * 0.32}" r="${fs * 0.3}" fill="${it.fill}" stroke="#fff" stroke-width="0.8"/>`;
        else svg += `<line x1="${lx}" x2="${lx + 14}" y1="${ly - fs * 0.32}" y2="${ly - fs * 0.32}" stroke="${it.stroke}" stroke-width="2.2" ${it.dash ? `stroke-dasharray="${it.dash}"` : ''}/>`;
        svg += `<text x="${lx + 18}" y="${ly}" font-size="${fs}" fill="#343a40">${esc(it.label)}</text>`;
        lx += w;
    });
    return { svg, bottom: ly };
}

/**
 * Requirement characteristic: per order, the planning level (total allowed at the PoC), the part the
 * background takes, and the emission limit of the plant; a THD group at the right. Optional plant
 * emission (dots) for the results.
 */
export function requirementChartSvg({ orders, planning, background, limit, plant = null, thd = null, width = 420, height = 300, title = '', fontSize = 10 }) {
    if (!orders || !orders.length) return '<div style="color:#6c757d;font-size:12px;">No orders.</div>';
    const W = width;
    const H = height;
    const fs = fontSize;
    const leg = legend([
        { kind: 'bar', fill: '#e5dbff', stroke: '#b197fc', label: 'Planning level (total at the PoC)' },
        { kind: 'bar', fill: '#ced4da', label: 'Background' },
        { kind: 'line', stroke: '#c92a2a', label: 'Plant emission limit' }
    ].concat(plant ? [{ kind: 'dot', fill: '#1971c2', label: 'Plant emission (worst case)' }] : []), 48, (title ? fs * 3.0 : fs * 1.4), fs, W - 60);
    const m = { l: 40, r: 10, t: leg.bottom + 10, b: fs * 3.4 };
    const nThd = thd ? 3 : 0;
    const slots = orders.length + nThd;
    const pw = W - m.l - m.r;
    const ph = H - m.t - m.b;
    const all = planning.concat(limit, background, plant ? plant.filter((v) => v !== null && v !== undefined) : [], thd ? [thd.planning, thd.limit, thd.background || 0].concat(thd.plant !== undefined && thd.plant !== null ? [thd.plant] : []) : []);
    const yMax = Math.max(...all.filter((v) => Number.isFinite(v)), 0.5) * 1.08;
    const ticks = niceTicks(0, yMax, 5);
    const y1 = ticks[ticks.length - 1] >= yMax ? ticks[ticks.length - 1] : yMax;
    const Y = (v) => m.t + ph - (Math.max(v, 0) / y1) * ph;
    const slot = pw / slots;
    const X = (i) => m.l + slot * (i + 0.5);
    let svg = svgOpen(W, H);
    if (title) svg += `<text x="${m.l}" y="${fs * 1.5}" font-size="${fs * 1.2}" font-weight="700" fill="#212529">${esc(title)}</text>`;
    svg += leg.svg;
    ticks.forEach((t) => {
        svg += `<line x1="${m.l}" x2="${m.l + pw}" y1="${Y(t)}" y2="${Y(t)}" stroke="#f1f3f5"/>`;
        svg += `<text x="${m.l - 4}" y="${Y(t) + fs * 0.35}" text-anchor="end" font-size="${fs}" fill="#6c757d">${fmt(t, 2)}</text>`;
    });
    const bw = Math.max(slot * 0.8, 1.2);
    const column = (i, pl, bg, lim, pv, label, tip) => {
        const x = X(i);
        svg += `<g><title>${esc(tip)}</title>`;
        svg += `<rect x="${x - bw / 2}" y="${Y(pl)}" width="${bw}" height="${Math.max(Y(0) - Y(pl), 0)}" fill="#e5dbff" stroke="#b197fc" stroke-width="0.6"/>`;
        if (bg > 0) svg += `<rect x="${x - bw / 2}" y="${Y(Math.min(bg, y1))}" width="${bw}" height="${Math.max(Y(0) - Y(Math.min(bg, y1)), 0)}" fill="#ced4da"/>`;
        svg += `<line x1="${x - bw / 2 - 0.6}" x2="${x + bw / 2 + 0.6}" y1="${Y(lim)}" y2="${Y(lim)}" stroke="#c92a2a" stroke-width="${Math.max(fs * 0.22, 1.6)}"/>`;
        if (pv !== null && pv !== undefined) svg += `<circle cx="${x}" cy="${Y(pv)}" r="${Math.max(Math.min(bw * 0.38, fs * 0.36), 1.6)}" fill="#1971c2" stroke="#fff" stroke-width="0.6"/>`;
        svg += `<rect x="${x - slot / 2}" y="${m.t}" width="${slot}" height="${ph}" fill="transparent"/></g>`;
        if (label) svg += `<text x="${x}" y="${m.t + ph + fs * 1.25}" text-anchor="middle" font-size="${fs}" fill="#6c757d">${esc(label)}</text>`;
    };
    const every = orders.length > 30 ? 5 : (orders.length > 16 ? 2 : 1);
    orders.forEach((h, i) => {
        const tip = `Order ${h}: planning level ${fmt(planning[i], 3)} %, background ${fmt(background[i], 3)} %, plant limit ${fmt(limit[i], 3)} %` +
            (plant && plant[i] !== null && plant[i] !== undefined ? `, plant emission ${fmt(plant[i], 4)} %` : '');
        column(i, planning[i], background[i], limit[i], plant ? plant[i] : null, (h % every === 0 || h === orders[0]) ? String(h) : '', tip);
    });
    if (thd) {
        const i = orders.length + 1.5;
        column(i, thd.planning, thd.background || 0, thd.limit, thd.plant ?? null, 'THD',
            `THD: planning level ${fmt(thd.planning, 2)} %, background ${fmt(thd.background, 2)} %, plant limit ${fmt(thd.limit, 2)} %` + (thd.plant !== undefined && thd.plant !== null ? `, plant ${fmt(thd.plant, 3)} %` : ''));
        const xs = m.l + slot * orders.length + slot * 0.3;
        svg += `<line x1="${xs}" x2="${xs}" y1="${m.t}" y2="${m.t + ph}" stroke="#dee2e6" stroke-dasharray="3,3"/>`;
    }
    svg += `<line x1="${m.l}" x2="${m.l + pw}" y1="${Y(0)}" y2="${Y(0)}" stroke="#adb5bd"/>`;
    svg += `<line x1="${m.l}" x2="${m.l}" y1="${m.t}" y2="${m.t + ph}" stroke="#adb5bd"/>`;
    svg += `<text x="${m.l + pw / 2}" y="${H - fs * 0.6}" text-anchor="middle" font-size="${fs}" fill="#495057">Harmonic order</text>`;
    svg += `<text transform="translate(${fs * 1.1} ${m.t + ph / 2}) rotate(-90)" text-anchor="middle" font-size="${fs}" fill="#495057">% of U1</text>`;
    return svg + '</svg>';
}

/**
 * R-X chart of the locus (equal scales). polys: [{ pts: [[R, X]], fill, stroke, label, dash }];
 * points: [{ r, x, label, colour, marker: 'dot'|'square'|'cross' }].
 */
export function lociChartSvg({ polys = [], points = [], width = 420, height = 340, title = '', fontSize = 10 }) {
    const W = width;
    const H = height;
    const fs = fontSize;
    const leg = legend(polys.filter((p) => p.label).map((p) => ({ kind: 'bar', fill: p.fill, stroke: p.stroke, label: p.label }))
        .concat(points.filter((p) => p.label).map((p) => ({ kind: p.marker === 'square' ? 'square' : (p.marker === 'cross' ? 'cross' : 'dot'), fill: p.colour, label: p.label }))), 48, (title ? fs * 3.0 : fs * 1.4), fs, W - 60);
    const m = { l: 46, r: 12, t: leg.bottom + 10, b: fs * 3.4 };
    const pw = W - m.l - m.r;
    const ph = H - m.t - m.b;
    const xs = [0];
    const ys = [0];
    polys.forEach((p) => p.pts.forEach(([r, x]) => { xs.push(r); ys.push(x); }));
    points.forEach((p) => { if (Number.isFinite(p.r) && Number.isFinite(p.x) && !p.noFit) { xs.push(p.r); ys.push(p.x); } });
    let r0 = Math.min(...xs);
    let r1 = Math.max(...xs);
    let x0 = Math.min(...ys);
    let x1 = Math.max(...ys);
    const pad = 0.06 * Math.max(r1 - r0, x1 - x0, 1);
    r0 -= pad; r1 += pad; x0 -= pad; x1 += pad;
    const k = Math.min(pw / (r1 - r0), ph / (x1 - x0));
    const cr = (r0 + r1) / 2;
    const cx = (x0 + x1) / 2;
    r0 = cr - pw / k / 2; r1 = cr + pw / k / 2;
    x0 = cx - ph / k / 2; x1 = cx + ph / k / 2;
    const PX = (r) => m.l + (r - r0) * k;
    const PY = (x) => m.t + ph - (x - x0) * k;
    let svg = svgOpen(W, H);
    if (title) svg += `<text x="${m.l}" y="${fs * 1.5}" font-size="${fs * 1.2}" font-weight="700" fill="#212529">${esc(title)}</text>`;
    svg += leg.svg;
    svg += `<defs><clipPath id="rxclip${W}${H}"><rect x="${m.l}" y="${m.t}" width="${pw}" height="${ph}"/></clipPath></defs>`;
    const step = niceTicks(0, Math.max(r1 - r0, x1 - x0), 6);
    const d = step.length > 1 ? step[1] - step[0] : 1;
    for (let v = Math.ceil(r0 / d) * d; v <= r1; v += d) {
        svg += `<line x1="${PX(v)}" x2="${PX(v)}" y1="${m.t}" y2="${m.t + ph}" stroke="${Math.abs(v) < d / 1e6 ? '#adb5bd' : '#f1f3f5'}"/>`;
        svg += `<text x="${PX(v)}" y="${m.t + ph + fs * 1.25}" text-anchor="middle" font-size="${fs}" fill="#6c757d">${fmt(v, 1)}</text>`;
    }
    for (let v = Math.ceil(x0 / d) * d; v <= x1; v += d) {
        svg += `<line x1="${m.l}" x2="${m.l + pw}" y1="${PY(v)}" y2="${PY(v)}" stroke="${Math.abs(v) < d / 1e6 ? '#adb5bd' : '#f1f3f5'}"/>`;
        svg += `<text x="${m.l - 4}" y="${PY(v) + fs * 0.35}" text-anchor="end" font-size="${fs}" fill="#6c757d">${fmt(v, 1)}</text>`;
    }
    svg += `<g clip-path="url(#rxclip${W}${H})">`;
    polys.forEach((p) => {
        const dpath = p.pts.map(([r, x], i) => `${i ? 'L' : 'M'}${PX(r).toFixed(1)},${PY(x).toFixed(1)}`).join('') + 'Z';
        svg += `<path d="${dpath}" fill="${p.fill}" fill-opacity="${p.opacity ?? 0.45}" stroke="${p.stroke}" stroke-width="1.4" ${p.dash ? `stroke-dasharray="${p.dash}"` : ''}>${p.tip ? `<title>${esc(p.tip)}</title>` : ''}</path>`;
    });
    points.forEach((p) => {
        if (!Number.isFinite(p.r) || !Number.isFinite(p.x)) return;
        const X = PX(p.r);
        const Yp = PY(p.x);
        const s = fs * 0.42;
        const tip = `<title>${esc(p.tip || p.label || '')}</title>`;
        if (p.marker === 'square') svg += `<rect x="${X - s}" y="${Yp - s}" width="${2 * s}" height="${2 * s}" fill="${p.colour}" stroke="#fff" stroke-width="0.8">${tip}</rect>`;
        else if (p.marker === 'cross') svg += `<g stroke="${p.colour}" stroke-width="2.2">${tip}<line x1="${X - s * 1.3}" x2="${X + s * 1.3}" y1="${Yp - s * 1.3}" y2="${Yp + s * 1.3}"/><line x1="${X - s * 1.3}" x2="${X + s * 1.3}" y1="${Yp + s * 1.3}" y2="${Yp - s * 1.3}"/></g>`;
        else svg += `<circle cx="${X}" cy="${Yp}" r="${s * 1.1}" fill="${p.colour}" stroke="#fff" stroke-width="0.8">${tip}</circle>`;
    });
    svg += '</g>';
    svg += `<rect x="${m.l}" y="${m.t}" width="${pw}" height="${ph}" fill="none" stroke="#adb5bd"/>`;
    svg += `<text x="${m.l + pw / 2}" y="${H - fs * 0.6}" text-anchor="middle" font-size="${fs}" fill="#495057">R [Ω]</text>`;
    svg += `<text transform="translate(${fs * 1.1} ${m.t + ph / 2}) rotate(-90)" text-anchor="middle" font-size="${fs}" fill="#495057">X [Ω]</text>`;
    return svg + '</svg>';
}

export const LOCUS_STYLE = {
    own: { fill: '#b2f2bb', stroke: '#2b8a3e' },
    generic: { fill: '#dee2e6', stroke: '#868e96' }
};

/** Polygons for lociChartSvg from locusAt(). */
export function locusPolys(parts, h, locus) {
    return parts.map((p, i) => ({
        pts: p.perimeter,
        fill: p.generic && locus.type !== 'sector' ? LOCUS_STYLE.generic.fill : LOCUS_STYLE.own.fill,
        stroke: p.generic && locus.type !== 'sector' ? LOCUS_STYLE.generic.stroke : LOCUS_STYLE.own.stroke,
        label: i === 0 ? (p.generic ? (locus.type === 'sector' ? 'Grid impedance locus (generic sector)' : 'Generic sector (no TSO shape at this order)') : 'Grid impedance locus') : '',
        tip: describeShape(p.shape, h, locus)
    }));
}

// ---------------------------------------------------------------------------------------------- converters
// Norton admittance of the converter models (harmonic_fd_model.py: CIGRE TB 928 benchmark VSC with
// LCL filter, generic MMC STATCOM, grid-forming variants, OEM tables) and the generic source spectra
// (harmonic_assessment_requirements.py). Admittances in pu on the converter rating.

const TB928_GFL_WTG = {
    f_samp_hz: 5900.0, delay_samples: 1.5, l_f: 0.1055776, r_f: 0.1055776 / 20.0, c_f: 0.0757204, r_cf: 0.003,
    kp_c: 0.2, ki_c: 5.0, k_ff: 1.0, f_ff_hz: 0.0, k_ad: 0.2, f_aa_hz: 2950.0, gfm_l_v: 0.15, gfm_r_v: 0.015
};
const GENERIC_MMC_STATCOM = {
    delay_s: 150e-6, bandwidth_hz: 300.0, k_ff: 1.0, f_ff_hz: 1000.0, f_aa_hz: 5000.0, l_arm_eq: 0.05, gfm_l_v: 0.10, gfm_r_v: 0.02
};
const STATCOM_PARAMS = { mmc_gfl_slow: { bandwidth_hz: 150.0, delay_s: 250e-6 } };

const C = {
    of: (re, im = 0) => [re, im],
    add: (a, b) => [a[0] + b[0], a[1] + b[1]],
    sub: (a, b) => [a[0] - b[0], a[1] - b[1]],
    mul: (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]],
    div: (a, b) => {
        const d = b[0] * b[0] + b[1] * b[1] || 1e-300;
        return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d];
    },
    inv: (a) => C.div([1, 0], a),
    scale: (a, k) => [a[0] * k, a[1] * k]
};

function butterworth2(s, wc) {
    // wc^2 / (s^2 + sqrt(2) wc s + wc^2)
    const den = C.add(C.add(C.mul(s, s), C.scale(s, Math.SQRT2 * wc)), [wc * wc, 0]);
    return C.div([wc * wc, 0], den);
}

function controlParts(f, f1, p, delayS) {
    const w = 2 * Math.PI * f;
    const w1 = 2 * Math.PI * f1;
    const s = [0, w];
    let sdq = [0, w - w1];
    if (Math.abs(sdq[1]) < 1e-9) sdq = [0, 1e-9];
    const delay = [Math.cos(w * delayS), -Math.sin(w * delayS)];
    const haa = p.f_aa_hz ? butterworth2(s, 2 * Math.PI * p.f_aa_hz) : [1, 0];
    let hff;
    if (p.f_ff_hz) {
        const wlp = 2 * Math.PI * p.f_ff_hz;
        hff = C.div([p.k_ff * wlp, 0], C.add(sdq, [wlp, 0]));
    } else {
        hff = [p.k_ff, 0];
    }
    return { w, w1, sdq, delay, haa, hff };
}

function ycfOf(w, w1, p) {
    const ws = Math.abs(w) < 1e-6 ? 1e-6 : w;
    return C.inv(C.add([p.r_cf, 0], C.inv([0, (ws / w1) * p.c_f])));
}

function gflLcl(f, p, f1) {
    const { w, w1, sdq, delay, haa, hff } = controlParts(f, f1, p, p.delay_s || p.delay_samples / p.f_samp_hz);
    const zl = [p.r_f, (w / w1) * p.l_f];
    const ycf = ycfOf(w, w1, p);
    const gc = C.add([p.kp_c, 0], C.div([p.ki_c, 0], sdq));
    const dh = C.mul(delay, haa);
    const num = C.add(C.sub([1, 0], C.mul(dh, hff)), C.mul(C.scale(dh, p.k_ad), ycf));
    const den = C.add(zl, C.mul(dh, gc));
    return C.add(C.div(num, den), ycf);
}

function gflL(f, p, f1, rc, lc) {
    const { w, w1, sdq, delay, haa, hff } = controlParts(f, f1, p, p.delay_s);
    const zc = [rc, (w / w1) * lc];
    const kp = lc * 2 * Math.PI * p.bandwidth_hz / w1;
    const ki = kp * (rc * w1 / Math.max(lc, 1e-9));
    const gc = C.add([kp, 0], C.div([ki, 0], sdq));
    const dh = C.mul(delay, haa);
    return C.div(C.sub([1, 0], C.mul(dh, hff)), C.add(zc, C.mul(dh, gc)));
}

/** OEM Norton table (as harmonic_assessment_presets.parse_admittance_table). */
export function parseAdmittanceTable(text, form = 'z_polar', unit = 'pu') {
    form = ['z_polar', 'z_rect', 'y_rect'].includes(form) ? form : 'z_polar';
    unit = ['si', 'ohm', 's'].includes(String(unit).toLowerCase()) ? 'si' : 'pu';
    const rows = [];
    const errors = [];
    String(text || '').split(/\r?\n/).forEach((raw, i) => {
        const line = raw.split('#')[0].trim();
        if (!line) return;
        const toks = (line.includes(';') || line.includes('\t'))
            ? line.split(/[;\t]+/).map((t) => t.trim().replace(',', '.')).filter(Boolean)
            : line.split(/[,\s]+/).filter(Boolean);
        const vals = toks.map(Number);
        if (vals.some((v) => Number.isNaN(v))) {
            if (rows.length) errors.push(`table line ${i + 1}: not numeric`);
            return;
        }
        if (![3, 5].includes(vals.length)) { errors.push(`table line ${i + 1}: expected 3 or 5 numbers`); return; }
        if (!vals.every(Number.isFinite) || vals[0] <= 0) { errors.push(`table line ${i + 1}: invalid frequency or value`); return; }
        if (form === 'z_polar' && (vals[1] <= 0 || (vals.length === 5 && vals[3] <= 0))) { errors.push(`table line ${i + 1}: |Z| must be positive`); return; }
        rows.push(vals);
    });
    if (rows.length < 2) return { table: null, errors: errors.concat(['the admittance table needs at least two valid rows']) };
    rows.sort((a, b) => a[0] - b[0]);
    const uniq = [rows[0]];
    rows.slice(1).forEach((r) => { if (r[0] > uniq[uniq.length - 1][0] + 1e-9) uniq.push(r); });
    const neg = uniq.every((r) => r.length === 5);
    return {
        table: {
            form, unit, f: uniq.map((r) => r[0]), pos: [uniq.map((r) => r[1]), uniq.map((r) => r[2])],
            neg: neg ? [uniq.map((r) => r[3]), uniq.map((r) => r[4])] : null, fMin: uniq[0][0], fMax: uniq[uniq.length - 1][0]
        },
        errors
    };
}

function interp(x, xs, ys) {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[xs.length - 1]) return ys[ys.length - 1];
    let i = 1;
    while (xs[i] < x) i++;
    const t = (x - xs[i - 1]) / (xs[i] - xs[i - 1]);
    return ys[i - 1] + t * (ys[i] - ys[i - 1]);
}

function unwrapRad(degs) {
    const out = [];
    degs.forEach((d, i) => {
        let v = d * Math.PI / 180;
        if (i) {
            while (v - out[i - 1] > Math.PI) v -= 2 * Math.PI;
            while (v - out[i - 1] < -Math.PI) v += 2 * Math.PI;
        }
        out.push(v);
    });
    return out;
}

function tableY(tab, f, seq, zBase) {
    const [a, b] = seq < 0 && tab.neg ? tab.neg : tab.pos;
    let y;
    if (tab.form === 'z_polar') {
        const lm = interp(f, tab.f, a.map((v) => Math.log(Math.max(v, 1e-12))));
        const ang = interp(f, tab.f, unwrapRad(b));
        y = C.inv([Math.exp(lm) * Math.cos(ang), Math.exp(lm) * Math.sin(ang)]);
    } else if (tab.form === 'z_rect') {
        y = C.inv([interp(f, tab.f, a), interp(f, tab.f, b)]);
    } else {
        y = [interp(f, tab.f, a), interp(f, tab.f, b)];
    }
    return tab.unit === 'si' ? C.scale(y, zBase) : y;
}

/**
 * Norton admittance curves of one converter model, pu on its rating.
 * conv: { kind: 'wtg'|'statcom', model, rc, lc (STATCOM coupling, pu), vnKv, snMva, table }.
 * Returns { f, gPos, bPos, gNeg, bNeg } or null for an ideal source.
 */
export function converterAdmittance(conv, f1, fMax = 3000, step = 5) {
    const wtg = conv.kind === 'wtg';
    let model = conv.model;
    if (model === 'ideal') return null;
    if (model === 'table' && !conv.table) model = wtg ? 'tb928_gfl' : 'mmc_gfl';
    const p = wtg ? { ...TB928_GFL_WTG } : { ...GENERIC_MMC_STATCOM, ...(STATCOM_PARAMS[model] || {}) };
    const lc = (conv.lc ?? 0.15) + (wtg ? 0 : p.l_arm_eq);
    const rc = conv.rc ?? 0;
    const generic = (fs) => {
        const w = 2 * Math.PI * fs;
        const w1 = 2 * Math.PI * f1;
        if (wtg) {
            if (model === 'gfm') return C.add(C.inv([p.r_f + p.gfm_r_v, (w / w1) * (p.l_f + p.gfm_l_v)]), ycfOf(w, w1, p));
            if (model === 'filter_only') return ycfOf(w, w1, p);
            return gflLcl(fs, p, f1);
        }
        if (model === 'mmc_gfm') return C.inv([rc + p.gfm_r_v, (w / w1) * (lc + p.gfm_l_v)]);
        return gflL(fs, p, f1, rc, lc);
    };
    const zBase = (conv.vnKv || 1) ** 2 / Math.max(conv.snMva || 1, 1e-9);
    const out = { f: [], gPos: [], bPos: [], gNeg: [], bNeg: [] };
    for (let f = 10; f <= fMax + 1e-9; f += step) {
        out.f.push(f);
        [1, -1].forEach((seq) => {
            let y;
            if (model === 'table' && f >= conv.table.fMin - 1e-9 && f <= conv.table.fMax + 1e-9) y = tableY(conv.table, f, seq, zBase);
            else {
                y = generic(seq > 0 ? f : -f);
                if (seq < 0) y = [y[0], -y[1]];
            }
            out[seq > 0 ? 'gPos' : 'gNeg'].push(y[0]);
            out[seq > 0 ? 'bPos' : 'bNeg'].push(y[1]);
        });
    }
    return out;
}

const WTG_TABLE = { 2: 0.20, 3: 0.20, 4: 0.12, 5: 1.10, 6: 0.08, 7: 0.80, 8: 0.08, 9: 0.10, 10: 0.07, 11: 0.45, 12: 0.05, 13: 0.35, 14: 0.05, 15: 0.06, 16: 0.05, 17: 0.25, 18: 0.04, 19: 0.20, 20: 0.04, 21: 0.05, 22: 0.04, 23: 0.15, 24: 0.04, 25: 0.15 };
const STATCOM_TABLE = { 2: 0.03, 3: 0.03, 4: 0.02, 5: 0.10, 7: 0.10, 11: 0.05, 13: 0.05 };

/** Source current per order, % of rated current: entered values, else the generic spectrum. */
export function sourceSpectrum(kind, orders, entered = {}) {
    return orders.map((h) => {
        if (entered[h] !== undefined) return entered[h];
        if (kind === 'wtg') {
            if (WTG_TABLE[h] !== undefined) return WTG_TABLE[h];
            if (h % 2 === 0) return 0.03;
            if (h % 3 === 0) return 0.04;
            return h <= 37 ? 0.10 : 0.08;
        }
        if (STATCOM_TABLE[h] !== undefined) return STATCOM_TABLE[h];
        return h % 2 === 0 ? 0.02 : 0.03;
    });
}

/** Frequency bands [[f_from, f_to]] where values < 0. */
export function negativeBands(f, v) {
    const out = [];
    let start = null;
    f.forEach((x, i) => {
        if (v[i] < 0 && start === null) start = x;
        if (!(v[i] < 0) && start !== null) { out.push([start, f[i - 1]]); start = null; }
    });
    if (start !== null) out.push([start, f[f.length - 1]]);
    return out;
}

/**
 * Conductance G = Re{Y} of a converter over frequency, linear axis through zero, with the
 * non-passive bands (G < 0, TB 928) shaded. series: [{ name, y, colour, dash }].
 */
export function conductanceChartSvg({ f, series, width = 420, height = 210, title = '', fontSize = 10, f1 = 50, marks = [] }) {
    const W = width;
    const H = height;
    const fs = fontSize;
    const bandsAll = [];
    series.forEach((s) => negativeBands(f, s.y).forEach((b) => bandsAll.push(b)));
    const leg = legend(series.map((s) => ({ kind: 'line', stroke: s.colour, dash: s.dash, label: s.name }))
        .concat(bandsAll.length ? [{ kind: 'bar', fill: '#ffe3e3', label: 'Non-passive (G < 0)' }] : []), 46, (title ? fs * 3.0 : fs * 1.4), fs, W - 56);
    const m = { l: 44, r: 20, t: leg.bottom + 8, b: fs * 3.4 };
    const pw = W - m.l - m.r;
    const ph = H - m.t - m.b;
    const ys = series.flatMap((s) => s.y).filter(Number.isFinite);
    let y0 = Math.min(0, ...ys);
    let y1 = Math.max(0, ...ys);
    const pad = (y1 - y0) * 0.06 || 0.1;
    y0 -= pad; y1 += pad;
    const x0 = f[0];
    const x1 = f[f.length - 1];
    const X = (v) => m.l + (v - x0) / (x1 - x0) * pw;
    const Y = (v) => m.t + ph - (v - y0) / (y1 - y0) * ph;
    let svg = svgOpen(W, H);
    if (title) svg += `<text x="${m.l}" y="${fs * 1.5}" font-size="${fs * 1.2}" font-weight="700" fill="#212529">${esc(title)}</text>`;
    svg += leg.svg;
    bandsAll.forEach(([a, b]) => {
        svg += `<rect x="${X(a)}" y="${m.t}" width="${Math.max(X(b) - X(a), 1.5)}" height="${ph}" fill="#ffe3e3"><title>Non-passive ${fmt(a, 0)}-${fmt(b, 0)} Hz</title></rect>`;
    });
    niceTicks(y0, y1, 5).forEach((t) => {
        svg += `<line x1="${m.l}" x2="${m.l + pw}" y1="${Y(t)}" y2="${Y(t)}" stroke="${Math.abs(t) < 1e-12 ? '#868e96' : '#f1f3f5'}"/>`;
        svg += `<text x="${m.l - 4}" y="${Y(t) + fs * 0.35}" text-anchor="end" font-size="${fs}" fill="#6c757d">${fmt(t, 2)}</text>`;
    });
    niceTicks(x0, x1, 6).forEach((t) => {
        svg += `<text x="${X(t)}" y="${m.t + ph + fs * 1.25}" text-anchor="middle" font-size="${fs}" fill="#6c757d">${fmt(t, 0)}</text>`;
    });
    marks.forEach((mk) => {
        if (mk.x < x0 || mk.x > x1) return;
        svg += `<line x1="${X(mk.x)}" x2="${X(mk.x)}" y1="${m.t}" y2="${m.t + ph}" stroke="${mk.colour || '#adb5bd'}" stroke-dasharray="3,3"/>`;
        svg += `<text x="${X(mk.x) + 3}" y="${m.t + fs}" font-size="${fs * 0.9}" fill="${mk.colour || '#868e96'}">${esc(mk.label)}</text>`;
    });
    series.forEach((s) => {
        const d = f.map((x, i) => `${i ? 'L' : 'M'}${X(x).toFixed(1)},${Y(s.y[i]).toFixed(1)}`).join('');
        svg += `<path d="${d}" fill="none" stroke="${s.colour}" stroke-width="1.6" ${s.dash ? `stroke-dasharray="${s.dash}"` : ''}/>`;
    });
    svg += `<rect x="${m.l}" y="${m.t}" width="${pw}" height="${ph}" fill="none" stroke="#adb5bd"/>`;
    svg += `<text x="${m.l + pw / 2}" y="${H - fs * 0.6}" text-anchor="middle" font-size="${fs}" fill="#495057">Frequency [Hz]</text>`;
    svg += `<text transform="translate(${fs * 1.1} ${m.t + ph / 2}) rotate(-90)" text-anchor="middle" font-size="${fs}" fill="#495057">G [pu]</text>`;
    return svg + '</svg>';
}

/** Source current spectra (bars per order, two units side by side). units: [{ name, values, colour }]. */
export function spectrumChartSvg({ orders, units, width = 420, height = 200, title = '', fontSize = 10 }) {
    const W = width;
    const H = height;
    const fs = fontSize;
    const leg = legend(units.map((u) => ({ kind: 'bar', fill: u.colour, label: u.name })), 46, (title ? fs * 3.0 : fs * 1.4), fs, W - 56);
    const m = { l: 40, r: 10, t: leg.bottom + 8, b: fs * 3.4 };
    const pw = W - m.l - m.r;
    const ph = H - m.t - m.b;
    const yMax = Math.max(...units.flatMap((u) => u.values), 0.1) * 1.08;
    const ticks = niceTicks(0, yMax, 4);
    const y1 = Math.max(ticks[ticks.length - 1], yMax);
    const Y = (v) => m.t + ph - v / y1 * ph;
    const slot = pw / orders.length;
    const bw = slot * 0.8 / units.length;
    let svg = svgOpen(W, H);
    if (title) svg += `<text x="${m.l}" y="${fs * 1.5}" font-size="${fs * 1.2}" font-weight="700" fill="#212529">${esc(title)}</text>`;
    svg += leg.svg;
    ticks.forEach((t) => {
        svg += `<line x1="${m.l}" x2="${m.l + pw}" y1="${Y(t)}" y2="${Y(t)}" stroke="#f1f3f5"/>`;
        svg += `<text x="${m.l - 4}" y="${Y(t) + fs * 0.35}" text-anchor="end" font-size="${fs}" fill="#6c757d">${fmt(t, 2)}</text>`;
    });
    const every = orders.length > 30 ? 5 : (orders.length > 16 ? 2 : 1);
    orders.forEach((h, i) => {
        const x = m.l + slot * i + slot * 0.1;
        units.forEach((u, k) => {
            const v = u.values[i];
            svg += `<rect x="${x + k * bw}" y="${Y(v)}" width="${Math.max(bw - 0.4, 0.8)}" height="${Math.max(Y(0) - Y(v), 0)}" fill="${u.colour}"><title>${esc(u.name)}, order ${h}: ${fmt(v, 3)} %</title></rect>`;
        });
        if (h % every === 0 || i === 0) svg += `<text x="${m.l + slot * (i + 0.5)}" y="${m.t + ph + fs * 1.25}" text-anchor="middle" font-size="${fs}" fill="#6c757d">${h}</text>`;
    });
    svg += `<line x1="${m.l}" x2="${m.l + pw}" y1="${Y(0)}" y2="${Y(0)}" stroke="#adb5bd"/>`;
    svg += `<line x1="${m.l}" x2="${m.l}" y1="${m.t}" y2="${m.t + ph}" stroke="#adb5bd"/>`;
    svg += `<text x="${m.l + pw / 2}" y="${H - fs * 0.6}" text-anchor="middle" font-size="${fs}" fill="#495057">Harmonic order</text>`;
    svg += `<text transform="translate(${fs * 1.1} ${m.t + ph / 2}) rotate(-90)" text-anchor="middle" font-size="${fs}" fill="#495057">% of I_n</text>`;
    return svg + '</svg>';
}

// ---------------------------------------------------------------------------------------------- filter SLD

/**
 * Simplified single-line diagram of the recommended filter with its preliminary ratings: busbar,
 * circuit breaker, main capacitor C1, then the damping network to earth (second-order high-pass:
 * L parallel R; C-type: L + C2 in series, parallel R; single-tuned: R, L in series).
 * filter: the study's `filter` block (location, parts, elements); f1 in Hz.
 */
export function filterSldSvg(filter, f1 = 50, { fontSize = 12 } = {}) {
    const els = filter?.elements || [];
    const parts = filter?.parts || [];
    if (!els.length) return '';
    const fs = fontSize;
    const colW = 520;
    const W = Math.max(colW * els.length + 40, 900);
    let H = 640;
    let maxY = 0;
    const stroke = '#212529';
    const lw = 2;
    const busY = 58;
    let svg = svgOpen(W, H);
    const t = (x, y, s, o = {}) => `<text x="${x}" y="${y}" font-size="${o.fs || fs}" ${o.anchor ? `text-anchor="${o.anchor}"` : ''} ${o.bold ? 'font-weight="700"' : ''} fill="${o.fill || '#212529'}">${esc(s)}</text>`;
    const line = (x1, y1, x2, y2) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" stroke-width="${lw}"/>`;
    // labelled block of value lines beside a component
    const labels = (x, y, rows, anchor = 'start') => rows.map((r, i) => t(x, y + i * (fs + 4), r, { anchor, bold: i === 0, fill: i === 0 ? '#212529' : '#495057', fs: i === 0 ? fs : fs * 0.92 })).join('');
    const capacitor = (cx, y) => line(cx, y, cx, y + 22) + `<line x1="${cx - 22}" y1="${y + 22}" x2="${cx + 22}" y2="${y + 22}" stroke="${stroke}" stroke-width="3"/>` +
        `<line x1="${cx - 22}" y1="${y + 32}" x2="${cx + 22}" y2="${y + 32}" stroke="${stroke}" stroke-width="3"/>` + line(cx, y + 32, cx, y + 54); // 54 tall
    const inductor = (cx, y) => {
        let d = `M${cx},${y} L${cx},${y + 8}`;
        for (let k = 0; k < 4; k++) d += ` a9,9 0 0,1 0,18`;
        d += ` L${cx},${y + 88}`;
        return `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${lw}"/>`; // 88 tall
    };
    const resistor = (cx, y) => line(cx, y, cx, y + 14) + `<rect x="${cx - 11}" y="${y + 14}" width="22" height="58" fill="#fff" stroke="${stroke}" stroke-width="${lw}"/>` + line(cx, y + 72, cx, y + 88); // 88 tall
    const breaker = (cx, y) => line(cx, y, cx, y + 12) + `<rect x="${cx - 14}" y="${y + 12}" width="28" height="28" fill="#fff" stroke="${stroke}" stroke-width="${lw}"/>` +
        `<line x1="${cx - 14}" y1="${y + 12}" x2="${cx + 14}" y2="${y + 40}" stroke="${stroke}" stroke-width="1.2"/><line x1="${cx + 14}" y1="${y + 12}" x2="${cx - 14}" y2="${y + 40}" stroke="${stroke}" stroke-width="1.2"/>` + line(cx, y + 40, cx, y + 52); // 52 tall
    const earth = (cx, y) => line(cx, y, cx, y + 14) + [26, 16, 6].map((w, i) => `<line x1="${cx - w}" y1="${y + 14 + i * 6}" x2="${cx + w}" y2="${y + 14 + i * 6}" stroke="${stroke}" stroke-width="${lw}"/>`).join('');
    const kv = parseFloat(String(filter.location || '').match(/\(([\d.]+)\s*kV\)/)?.[1]) || null;

    // busbar
    const x0 = 30;
    const x1 = W - 30;
    svg += `<line x1="${x0}" y1="${busY}" x2="${x1}" y2="${busY}" stroke="${stroke}" stroke-width="6"/>`;
    svg += t(x0, busY - 14, `${filter.location || 'Filter busbar'}`, { bold: true, fs: fs * 1.15 });
    svg += t(x1, busY - 14, 'Preliminary: generic data, worst case over scenarios, grid cases and tolerances', { anchor: 'end', fill: '#868e96', fs: fs * 0.9 });

    els.forEach((e, i) => {
        const p = parts[i] || {};
        const cx = (W / els.length) * (i + 0.5) - (els.length === 1 ? 60 : 0);
        let y = busY;
        svg += breaker(cx, y);
        svg += labels(cx + 30, y + 22, [`${els.length > 1 ? `Filter ${i + 1}` : 'Filter'}: ${p.type || e.kind}`,
            `${fmt(e.q_50hz_mvar ?? p.mvar_50hz, 1)} Mvar at ${f1} Hz${kv ? `, ${kv} kV` : ''}`,
            `tuned to h ${fmt(p.tuning_order, 2)} (${fmt((p.tuning_order || 0) * f1, 0)} Hz), quality ${fmt(p.quality, 2)}`,
            `I rms ${fmt(e.i_rms_a, 1)} A (${fmt(e.i_50hz_a, 1)} A at ${f1} Hz)`]);
        y += 52;
        svg += line(cx, y, cx, y + 44);
        y += 44;
        svg += capacitor(cx, y);
        svg += labels(cx + 34, y + 10, [`C1 = ${fmt(e.c1_uf, 4)} µF`, `U rms ${fmt(e.c1_v_rms_kv, 1)} kV, peak ${fmt(e.c1_v_peak_kv, 1)} kV`,
            `U at ${f1} Hz ${fmt(e.c1_v_50hz_kv, 1)} kV; I rms ${fmt(e.i_rms_a, 1)} A`,
            `I / I(${f1} Hz) ${fmt(e.c1_current_ratio, 3)}, U / U(${f1} Hz) ${fmt(e.c1_voltage_ratio, 3)}`]);
        y += 54;
        svg += line(cx, y, cx, y + 24);
        y += 24;
        const kind = e.kind;
        if (kind === 'hp2' || kind === 'ctype') {
            const lx = cx - 70;
            const rx = cx + 70;
            svg += line(lx, y, rx, y);
            const top = y;
            // left: L (and C2 for the C-type)
            svg += line(lx, y, lx, y + 16);
            svg += inductor(lx, y + 16);
            svg += labels(lx - 22, y + 46, [`L = ${fmt(e.l_mh, 2)} mH`, `I rms ${fmt(e.l_i_rms_a, 1)} A`], 'end');
            let yl = y + 104;
            if (kind === 'ctype') {
                svg += capacitor(lx, yl);
                svg += labels(lx - 34, yl + 20, [`C2 = ${fmt(e.c2_uf, 4)} µF`, `U rms ${fmt(e.c2_v_rms_kv, 1)} kV`, `L-C2 tuned to ${f1} Hz`], 'end');
                yl += 54;
            }
            // right: R
            svg += line(rx, y, rx, y + 16);
            svg += resistor(rx, y + 16);
            svg += labels(rx + 22, y + 46, [`R = ${fmt(e.r_ohm, 1)} Ω`, `I rms ${fmt(e.r_i_rms_a, 1)} A`, `loss ${fmt(e.r_loss_kw, 0)} kW (${fmt(e.r_loss_50hz_kw, 1)} kW at ${f1} Hz)`]);
            const bottom = Math.max(yl, top + 104) + 16;
            svg += line(lx, yl, lx, bottom) + line(rx, top + 104, rx, bottom) + line(lx, bottom, rx, bottom);
            svg += line(cx, bottom, cx, bottom + 22);
            svg += earth(cx, bottom + 22);
            maxY = Math.max(maxY, bottom + 40);
        } else {
            svg += resistor(cx, y);
            svg += labels(cx + 22, y + 34, [`R = ${fmt(e.r_ohm, 2)} Ω`, `loss ${fmt(e.r_loss_kw, 0)} kW`]);
            y += 88;
            svg += inductor(cx, y);
            svg += labels(cx + 22, y + 34, [`L = ${fmt(e.l_mh, 2)} mH`, `I rms ${fmt(e.l_i_rms_a ?? e.i_rms_a, 1)} A`]);
            y += 88;
            svg += earth(cx, y + 10);
            maxY = Math.max(maxY, y + 28);
        }
        if (e.at) svg += t(cx, '__FOOT__', `Worst case for the ratings: ${e.at}`, { anchor: 'middle', fill: '#868e96', fs: fs * 0.9 });
    });
    H = maxY + 44;
    return svg.replace(/__FOOT__/g, String(maxY + 28)).replace(`viewBox="0 0 ${W} 640"`, `viewBox="0 0 ${W} ${H}"`) + '</svg>';
}
