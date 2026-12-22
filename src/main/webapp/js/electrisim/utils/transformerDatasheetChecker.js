// transformerDatasheetChecker.js - engineering checks on transformer datasheet values and the
// values for the Transformer / Three Winding Transformer dialogs (pandapower trafo / trafo3w).
//
// Conversions follow pandapower:
//   vk_percent  = uk referred to sn_mva (uk x sn / S_ref when the datasheet gives another base)
//   vkr_percent = Pk / sn x 100 (Pk at S_ref: Pk x sn / S_ref^2 x 100)
//   trafo3w: each pair's vk / vkr is referred to the smaller rating of the two windings
//            (pandapower z_br_to_bus_vector), shift = clock number x 30 degrees.
// Checks are grouped like the cable checker: units and reference conditions, frequency and
// connection basis, missing or conflicting values, plausibility. Errors block "Fill" unless the
// user accepts them. Pure functions (no DOM).

import {
    TRAFO_PARAMETERS, CANONICAL_UNIT, parseVectorGroup, parseTapRange, describeTrafoConditions,
} from './transformerDatasheetParser.js?v=0ebf7f0011';
import { chosen, sig } from './cableDatasheetChecker.js?v=6538356454';

/** IEC 60076-5 Table 1: usual minimum short-circuit impedance by rated power (MVA -> %). */
export const IEC60076_5_MIN_UK = [[0.63, 4.0], [1.25, 5.0], [2.5, 6.0], [6.3, 7.0], [25, 8.0], [40, 10.0], [63, 11.0], [100, 12.5], [Infinity, 12.5]];

/**
 * EU Regulation 548/2014, Annex I, Tier 2 (from 1 July 2021): maximum load losses Pk and no-load
 * losses P0 in W for three-phase medium power transformers, one winding Um <= 24 kV and the other
 * Um <= 1.1 kV. Ratings in between: linear interpolation.
 */
export const ECODESIGN_TIER2 = {
    oil: [[25, 600, 63], [50, 750, 81], [100, 1250, 130], [160, 1750, 189], [250, 2350, 270], [315, 2800, 324], [400, 3250, 387], [500, 3900, 459], [630, 4600, 540], [800, 6000, 585], [1000, 7600, 693], [1250, 9500, 855], [1600, 12000, 1080], [2000, 15000, 1305], [2500, 18500, 1575], [3150, 23000, 1980]],
    dry: [[50, 1500, 180], [100, 1800, 252], [160, 2600, 360], [250, 3400, 468], [400, 4500, 675], [630, 7100, 990], [800, 8000, 1170], [1000, 9000, 1395], [1250, 11000, 1620], [1600, 13000, 1980], [2000, 16000, 2340], [2500, 19000, 2790], [3150, 22000, 3420]],
};

/** Tier 2 limits for a rating in kVA: { pkW, p0W } or null outside the table. */
export function ecodesignTier2(kva, medium) {
    const t = ECODESIGN_TIER2[medium];
    if (!t || !(kva > 0) || kva > t[t.length - 1][0] * 1.0001) return null;
    if (kva <= t[0][0]) return { pkW: t[0][1], p0W: t[0][2] };
    for (let i = 1; i < t.length; i++) {
        if (kva <= t[i][0]) {
            const [k0, pk0, p00] = t[i - 1];
            const [k1, pk1, p01] = t[i];
            const f = (kva - k0) / (k1 - k0);
            return { pkW: pk0 + f * (pk1 - pk0), p0W: p00 + f * (p01 - p00) };
        }
    }
    return null;
}

const fmt = (x, d = 4) => (Number.isFinite(x) ? String(sig(x, d)) : '—');
const kva = (mva) => (mva < 1 ? `${sig(mva * 1000, 4)} kVA` : `${sig(mva, 4)} MVA`);

const G_UNITS = 'Units and reference conditions';
const G_FREQ = 'Frequency and connection basis';
const G_MISS = 'Missing or conflicting values';
const G_PLAUS = 'Plausibility';

const PAIRS = [
    { pair: 'hv_mv', a: 'hv', b: 'mv', vk: 'vk_hv_percent', vkr: 'vkr_hv_percent', vk0: 'vk0_hv_percent', vkr0: 'vkr0_hv_percent', name: 'HV-MV' },
    { pair: 'mv_lv', a: 'mv', b: 'lv', vk: 'vk_mv_percent', vkr: 'vkr_mv_percent', vk0: 'vk0_mv_percent', vkr0: 'vkr0_mv_percent', name: 'MV-LV' },
    { pair: 'hv_lv', a: 'hv', b: 'lv', vk: 'vk_lv_percent', vkr: 'vkr_lv_percent', vk0: 'vk0_lv_percent', vkr0: 'vkr0_lv_percent', name: 'HV-LV' },
];

/** Default project inputs. */
export function defaultTrafoProject(overrides = {}) {
    return {
        mode: '2w', // '2w' | '3w'
        frequencyHz: 50,
        busVoltagesKv: null, // { hv, lv } or { hv, mv, lv }: nominal kV of the connected buses
        existing: {}, // current dialog values
        zeroSequence: 'keep', // keep | equal (vk0 = vk, vkr0 = vkr) when the datasheet has none
        refBasis3w: 'pair', // 3W uk without a printed base: 'pair' (smaller rating of the pair) | 'hv' (HV rating)
        tapSide: '', // '' = from the datasheet, else hv/lv (mv)
        medium: '', // '' = from the datasheet, else oil/dry
        useTypeName: false,
        ...overrides,
    };
}

/**
 * Candidate chosen by default when a parameter is printed several times: the highest cooling stage
 * for the rated power, the principal tap for the impedance, 100 % voltage for the no-load losses.
 * Returns { key: index } to merge under the user's own selection.
 */
export function defaultSelection(extracted) {
    const sel = {};
    for (const [key, list] of Object.entries(extracted?.params || {})) {
        if (!list || list.length < 2) continue;
        const ok = list.map((c, i) => ({ c, i })).filter(x => x.c.ok);
        if (ok.length < 2) continue;
        let best = null;
        if (/^sn/.test(key) && ok.some(x => x.c.conditions?.cooling)) best = ok.reduce((b, x) => (x.c.value > b.c.value ? x : b), ok[0]);
        else if (/^(uk|ur|pk)/.test(key)) best = ok.find(x => x.c.conditions?.tap === 'principal') || ok.find(x => !x.c.conditions?.tap) || null;
        else if (key === 'p0') best = ok.find(x => x.c.conditions?.voltagePercent === 100) || ok.find(x => !x.c.conditions?.voltagePercent) || null;
        if (best) sel[key] = best.i;
    }
    return sel;
}

/**
 * Evaluate the datasheet against the network.
 * Returns { values, derivations, checks, counts, blocking, summary }.
 */
export function evaluateTransformer(extracted, project, selection = {}) {
    const p = defaultTrafoProject(project);
    const is3 = p.mode === '3w';
    const sel = { ...defaultSelection(extracted), ...selection };
    const checks = [];
    const add = (group, status, title, detail = '') => checks.push({ group, status, title, detail });
    const values = {};
    const derivations = {};
    const c = (k) => chosen(extracted, k, sel);
    const n = (k) => { const x = c(k); return x && x.ok && Number.isFinite(x.value) ? x.value : null; };
    const ex = p.existing || {};
    const exNum = (k) => (Number(ex[k]) > 0 ? Number(ex[k]) : null);
    const src = (x) => (x ? `p. ${x.page ?? '?'} "${String(x.rawText ?? '').slice(0, 60)}"` : '');
    const medium = p.medium || extracted?.meta?.medium || '';

    // ---------------------------------------------------------------- units
    const converted = [];
    const assumed = [];
    for (const key of Object.keys(TRAFO_PARAMETERS)) {
        const x = c(key);
        if (!x || !x.ok || x.source === 'user') continue;
        if (x.assumedUnit) assumed.push(`${TRAFO_PARAMETERS[key].label} (${x.rawValue} read as ${x.assumedUnit})`);
        else if (x.factor && x.factor !== 1 && x.rawUnit) converted.push(`${x.rawValue} ${x.rawUnit} → ${fmt(x.value, 5)} ${x.unit}`);
    }
    if (converted.length) add(G_UNITS, 'pass', 'Units converted to the units of the dialog', converted.join('; '));
    if (assumed.length) add(G_UNITS, 'warn', 'No unit printed next to some values', `${assumed.join('; ')}. Check them against the datasheet.`);

    // ---------------------------------------------------------------- ratings and voltages
    const S = {};
    const U = {};
    if (is3) {
        for (const w of ['hv', 'mv', 'lv']) {
            S[w] = n(`sn_${w}`);
            U[w] = n(`un_${w}`);
        }
        if (S.hv == null && n('sn') != null) S.hv = n('sn');
    } else {
        S.t = n('sn');
        U.hv = n('un_hv');
        U.lv = n('un_lv');
    }

    const keep = (field, label, required) => {
        const e = exNum(field);
        if (e != null) {
            values[field] = e;
            derivations[field] = 'Kept from the dialog (not in the datasheet).';
            add(G_MISS, 'missing', `${label} not found in the datasheet`, `Kept ${e} from the dialog. Type the value in the table if the datasheet has it.`);
            return e;
        }
        add(G_MISS, required ? 'error' : 'missing', `${label} not found in the datasheet`, required ? 'Type it in the table (step 2): the transformer cannot be modelled without it.' : 'Type it in the table if the datasheet has it.');
        return null;
    };

    if (is3) {
        for (const w of ['hv', 'mv', 'lv']) {
            const f = `sn_${w}_mva`;
            if (S[w] != null) { values[f] = sig(S[w], 6); derivations[f] = `Rated power ${w.toUpperCase()}: ${src(c(`sn_${w}`) || c('sn'))}.`; } else S[w] = keep(f, `Rated power of the ${w.toUpperCase()} winding`, true);
            const fu = `vn_${w}_kv`;
            if (U[w] != null) { values[fu] = sig(U[w], 6); derivations[fu] = `Rated voltage ${w.toUpperCase()}: ${src(c(`un_${w}`))}.`; } else U[w] = keep(fu, `Rated voltage of the ${w.toUpperCase()} winding`, true);
        }
        if (n('sn_hv') == null && n('sn') != null) add(G_MISS, 'warn', 'One rated power for the whole transformer', `Used ${kva(S.hv)} as the HV rating. Three-winding transformers have a rating per winding: enter the MV and LV ratings if they differ.`);
    } else {
        if (S.t != null) { values.sn_mva = sig(S.t, 6); derivations.sn_mva = `Rated power: ${src(c('sn'))}${c('sn')?.conditions?.cooling ? ` (${c('sn').conditions.cooling})` : ''}.`; } else S.t = keep('sn_mva', 'Rated power', true);
        if (U.hv != null) { values.vn_hv_kv = sig(U.hv, 6); derivations.vn_hv_kv = `Rated HV voltage: ${src(c('un_hv'))}.`; } else U.hv = keep('vn_hv_kv', 'Rated HV voltage', true);
        if (U.lv != null) { values.vn_lv_kv = sig(U.lv, 6); derivations.vn_lv_kv = `Rated LV voltage (no-load): ${src(c('un_lv'))}.`; } else U.lv = keep('vn_lv_kv', 'Rated LV voltage', true);
        const stages = (extracted?.params?.sn || []).filter(x => x.ok && x.conditions?.cooling);
        if (stages.length >= 2) {
            add(G_UNITS, 'warn', `Several ratings: ${stages.map(x => `${x.conditions.cooling} ${kva(x.value)}`).join(', ')}`,
                `sn_mva = ${kva(S.t)} (the highest cooling stage is the rated power in IEC 60076-1). Loading in the results is referred to it. Pick another rating in the table if your study needs it.`);
        }
    }

    // ---------------------------------------------------------------- impedance and load losses
    const tempOf = (x) => (x?.conditions?.temperatureC != null ? x.conditions.temperatureC : n('ref_temp'));
    if (!is3) {
        const ukC = c('uk');
        const uk = n('uk');
        const Sn = S.t;
        if (uk != null && Sn > 0) {
            const ref = ukC.conditions?.refPowerMva;
            const vk = ref && Math.abs(ref / Sn - 1) > 1e-6 ? uk * Sn / ref : uk;
            values.vk_percent = sig(vk, 4);
            derivations.vk_percent = ref && vk !== uk ? `uk ${fmt(uk)} % on ${kva(ref)} × ${kva(Sn)} / ${kva(ref)} (${src(ukC)}).` : `uk ${src(ukC)}.`;
            if (ref && vk !== uk) add(G_UNITS, 'pass', `uk printed on a ${kva(ref)} base, referred to the rated power`, `${fmt(uk)} % × ${fmt(Sn, 5)} / ${fmt(ref, 5)} = ${fmt(vk)} % (pandapower refers vk_percent to sn_mva).`);
            if (ukC.conditions?.tap && ukC.conditions.tap !== 'principal') add(G_UNITS, 'warn', `uk is the value at the ${ukC.conditions.tap} tap`, 'pandapower expects uk at the principal (middle) tap; pick that value in the table if the datasheet has it.');
        } else if (uk == null) {
            const e = exNum('vk_percent');
            if (e != null) { values.vk_percent = e; derivations.vk_percent = 'Kept from the dialog (not in the datasheet).'; add(G_MISS, 'missing', 'Short-circuit impedance uk not found', `Kept ${e} % from the dialog.`); } else add(G_MISS, 'error', 'Short-circuit impedance uk not found', 'uk (impedance voltage) is needed for load flow and short circuit: type it in the table.');
        }
        const ur = n('ur');
        const pk = n('pk');
        const pkC = c('pk');
        if (ur != null && Sn > 0) {
            const ref = c('ur').conditions?.refPowerMva || ukC?.conditions?.refPowerMva;
            values.vkr_percent = sig(ref ? ur * Sn / ref : ur, 4);
            derivations.vkr_percent = `ur ${src(c('ur'))}.`;
        } else if (pk != null && Sn > 0) {
            const ref = pkC.conditions?.refPowerMva || ukC?.conditions?.refPowerMva || Sn;
            const vkr = 100 * (pk / 1000) * Sn / (ref * ref);
            values.vkr_percent = sig(vkr, 4);
            derivations.vkr_percent = `Pk / sn × 100 = ${fmt(pk, 5)} kW / ${fmt(Sn * 1000, 5)} kVA × 100${ref !== Sn ? ` (Pk at ${kva(ref)}, × (${fmt(Sn, 5)}/${fmt(ref, 5)})²)` : ''} = ${fmt(vkr)} %.`;
        } else {
            const e = ex.vkr_percent != null && ex.vkr_percent !== '' ? Number(ex.vkr_percent) : null;
            if (e != null && Number.isFinite(e)) { values.vkr_percent = e; derivations.vkr_percent = 'Kept from the dialog (not in the datasheet).'; }
            add(G_MISS, 'warn', 'Load losses Pk not found', `vkr_percent ${e != null ? `kept at ${e} %` : 'not set'}: without the load losses the copper losses and the X/R ratio of the transformer are unknown.`);
        }
        // Reference temperature of the load losses
        if (pk != null || ur != null) refTempCheck(tempOf(pkC || c('ur')));
    } else {
        const missingPairs = [];
        const assumedRef = [];
        const stated = [];
        for (const pr of PAIRS) {
            const Sa = S[pr.a];
            const Sb = S[pr.b];
            const Smin = Sa > 0 && Sb > 0 ? Math.min(Sa, Sb) : null;
            const ukC = c(`uk_${pr.pair}`);
            const uk = n(`uk_${pr.pair}`);
            if (uk == null || !Smin) {
                if (uk == null) missingPairs.push(pr.name);
                const e = ex[pr.vk] != null && Number(ex[pr.vk]) > 0 ? Number(ex[pr.vk]) : null;
                if (e != null) { values[pr.vk] = e; derivations[pr.vk] = 'Kept from the dialog (not in the datasheet).'; }
                continue;
            }
            let ref = ukC.conditions?.refPowerMva;
            if (ref) stated.push(`${pr.name} on ${kva(ref)}`);
            else { ref = p.refBasis3w === 'hv' ? S.hv : Smin; assumedRef.push(pr.name); }
            const vk = uk * Smin / ref;
            values[pr.vk] = sig(vk, 4);
            derivations[pr.vk] = `uk ${pr.name} ${fmt(uk)} %${Math.abs(ref - Smin) > 1e-9 ? ` on ${kva(ref)} × ${kva(Smin)} / ${kva(ref)}` : ` on ${kva(Smin)}`} (pandapower: referred to the smaller rating of the pair, ${kva(Smin)}).`;
            const urC = c(`ur_${pr.pair}`);
            const pkC = c(`pk_${pr.pair}`);
            const pk = n(`pk_${pr.pair}`);
            if (urC && n(`ur_${pr.pair}`) != null) {
                const r = urC.conditions?.refPowerMva || ref;
                values[pr.vkr] = sig(n(`ur_${pr.pair}`) * Smin / r, 4);
                derivations[pr.vkr] = `ur ${pr.name} ${src(urC)}.`;
            } else if (pk != null) {
                const r = pkC.conditions?.refPowerMva || ref;
                const vkr = 100 * (pk / 1000) * Smin / (r * r);
                values[pr.vkr] = sig(vkr, 4);
                derivations[pr.vkr] = `Pk ${pr.name} ${fmt(pk, 5)} kW at ${kva(r)}: ${fmt(pk, 5)} / ${fmt(r * 1000, 5)} kVA × 100${Math.abs(r - Smin) > 1e-9 ? ` × ${fmt(Smin, 5)}/${fmt(r, 5)}` : ''} = ${fmt(vkr)} %.`;
            } else {
                const e = ex[pr.vkr] != null && ex[pr.vkr] !== '' ? Number(ex[pr.vkr]) : null;
                if (e != null && Number.isFinite(e)) { values[pr.vkr] = e; derivations[pr.vkr] = 'Kept from the dialog (not in the datasheet).'; }
                add(G_MISS, 'warn', `Load losses ${pr.name} not found`, `vkr ${pr.name} ${e != null ? `kept at ${e} %` : 'not set'}: the X/R ratio of this pair is unknown.`);
            }
            if (ukC.conditions?.tap && ukC.conditions.tap !== 'principal') add(G_UNITS, 'warn', `uk ${pr.name} is the value at the ${ukC.conditions.tap} tap`, 'pandapower expects uk at the principal tap.');
        }
        if (missingPairs.length) add(G_MISS, 'error', `Short-circuit impedance missing for ${missingPairs.join(', ')}`, 'A three-winding transformer needs uk for all three winding pairs: type the missing ones in the table.');
        if (stated.length) add(G_UNITS, 'pass', 'Reference power of the impedances printed', `${stated.join(', ')}; each converted to the smaller rating of its pair, as pandapower expects.`);
        if (assumedRef.length) {
            add(G_UNITS, 'warn', `No reference power printed for uk ${assumedRef.join(', ')}`,
                p.refBasis3w === 'hv'
                    ? `Read as referred to the HV rating ${kva(S.hv)} and converted to the smaller rating of each pair. Change this in step 3 if the datasheet refers each pair to its own rating.`
                    : 'Read as referred to the smaller rating of each pair (IEC 60076-1 practice, and what pandapower expects). If the datasheet refers all pairs to the HV rating, change this in step 3.');
        }
        const pkAny = PAIRS.map(pr => c(`pk_${pr.pair}`)).find(Boolean);
        if (pkAny) refTempCheck(tempOf(pkAny));
    }

    function refTempCheck(t) {
        if (t == null) {
            add(G_UNITS, 'info', 'Reference temperature of the load losses not printed',
                medium === 'dry' ? 'IEC 60076-11 refers dry-type load losses to the reference temperature of the insulation class (120 °C for class F, 145 °C for class H).' : 'IEC 60076-1 refers the load losses of liquid-immersed transformers to 75 °C; the printed value was used as it is.');
            return;
        }
        if (medium === 'dry') {
            if ([100, 120, 145, 155].includes(t)) add(G_UNITS, 'pass', `Load losses at ${t} °C`, 'IEC 60076-11 reference temperature for the insulation class of a dry-type transformer.');
            else add(G_UNITS, 'warn', `Load losses at ${t} °C`, 'Dry-type load losses are normally given at 120 °C (class F) or 145 °C (class H), IEC 60076-11.');
        } else if (t === 75) {
            add(G_UNITS, 'pass', 'Load losses at 75 °C', 'The IEC 60076-1 reference temperature for liquid-immersed transformers.');
        } else {
            add(G_UNITS, 'warn', `Load losses at ${t} °C`, `${medium === 'oil' ? 'IEC 60076-1 refers liquid-immersed load losses to 75 °C. ' : ''}vkr_percent uses the printed value: losses at a lower temperature give a slightly lower resistance.`);
        }
    }

    // ---------------------------------------------------------------- no-load losses and current
    const Sbase = is3 ? S.hv : S.t;
    const p0 = n('p0');
    const i0 = n('i0');
    if (p0 != null) { values.pfe_kw = sig(p0, 5); derivations.pfe_kw = `No-load losses ${src(c('p0'))}.`; } else {
        const e = ex.pfe_kw != null && ex.pfe_kw !== '' ? Number(ex.pfe_kw) : null;
        if (Number.isFinite(e)) { values.pfe_kw = e; derivations.pfe_kw = 'Kept from the dialog (not in the datasheet).'; }
        add(G_MISS, 'missing', 'No-load losses P0 not found', `pfe_kw ${Number.isFinite(e) ? `kept at ${e} kW` : 'not set'}. Type the value in the table if the datasheet has it.`);
    }
    const i0C = c('i0');
    if (i0 != null) { values.i0_percent = sig(i0, 4); derivations.i0_percent = `No-load current ${src(i0C)}.`; } else {
        const e = ex.i0_percent != null && ex.i0_percent !== '' ? Number(ex.i0_percent) : null;
        if (Number.isFinite(e)) { values.i0_percent = e; derivations.i0_percent = 'Kept from the dialog (not in the datasheet).'; }
        add(G_MISS, 'missing', 'No-load current I0 not found', `${i0C && !i0C.ok ? `${i0C.reason}. ` : ''}i0_percent ${Number.isFinite(e) ? `kept at ${e} %` : 'not set'}: it sets the magnetising reactive power, a small effect in load flow.`);
    }

    // ---------------------------------------------------------------- frequency
    const f = n('frequency');
    if (f == null) add(G_FREQ, 'info', 'Rated frequency not printed', `Assumed to match the study frequency (${p.frequencyHz} Hz).`);
    else if (f === p.frequencyHz) add(G_FREQ, 'pass', `Rated frequency ${f} Hz matches the study`, '');
    else add(G_FREQ, 'error', `Rated frequency ${f} Hz, the study runs at ${p.frequencyHz} Hz`, `The reactance scales with frequency (× ${fmt(p.frequencyHz / f, 3)}) and the no-load losses change: use a datasheet for ${p.frequencyHz} Hz or change the study frequency.`);

    // ---------------------------------------------------------------- voltages against the buses
    const bus = p.busVoltagesKv;
    const windings = is3 ? ['hv', 'mv', 'lv'] : ['hv', 'lv'];
    let ratioSlot = -1; // 2W with an off-nominal winding: one line for the ratio, written once the taps are known
    let voltErr = false;
    if (!bus || windings.every(w => !(bus[w] > 0))) {
        add(G_FREQ, 'info', 'Bus voltages not checked', 'The transformer is not connected on the diagram (or its buses have no rated voltage).');
    } else {
        // Reversed connection (2W): HV rating on the LV bus and the other way round.
        if (!is3 && U.hv > 0 && U.lv > 0 && bus.hv > 0 && bus.lv > 0 && Math.abs(U.hv / bus.lv - 1) < 0.15 && Math.abs(U.lv / bus.hv - 1) < 0.15 && Math.abs(bus.hv / bus.lv - 1) > 0.2) {
            add(G_FREQ, 'error', 'The transformer is connected the wrong way round', `The HV winding (${fmt(U.hv)} kV) is connected to the ${fmt(bus.hv)} kV bus and the LV winding (${fmt(U.lv)} kV) to the ${fmt(bus.lv)} kV bus. The first connection of the symbol is the HV side: reconnect it, or swap the ports.`);
        } else {
            for (const w of windings) {
                const u = U[w];
                const b = bus[w];
                if (!(u > 0) || !(b > 0)) continue;
                const d = u / b - 1;
                const W = w.toUpperCase();
                if (Math.abs(d) <= 0.02) add(G_FREQ, 'pass', `${W} rating ${fmt(u)} kV matches the ${fmt(b)} kV bus`, '');
                else if (Math.abs(d) <= 0.105) {
                    if (!is3) { if (ratioSlot < 0) ratioSlot = checks.length; }
                    else add(G_FREQ, 'info', `${W} rating ${fmt(u)} kV on a ${fmt(b)} kV bus (${d > 0 ? '+' : ''}${(d * 100).toFixed(1)} %)`, w === 'hv' ? 'An off-nominal ratio: the load flow shows its effect on the voltages.' : 'Usual: the rated (no-load) voltage of the secondary winding sits above the network voltage to make up for the voltage drop under load.');
                } else {
                    voltErr = true;
                    add(G_FREQ, 'error', `${W} rating ${fmt(u)} kV does not fit the ${fmt(b)} kV bus`, `${(d * 100).toFixed(0)} % off: wrong transformer, wrong winding, or the bus voltage is wrong.`);
                }
            }
        }
    }

    // ---------------------------------------------------------------- vector group and phase shift
    const vgC = c('vector_group');
    const vg = vgC?.ok ? (vgC.vg || parseVectorGroup(vgC.value)) : null;
    if (vg) {
        if (is3 && vg.w3 == null) {
            add(G_FREQ, 'error', `Vector group ${vg.raw} has two windings`, 'A three-winding transformer needs a three-winding symbol such as YNyn0d5. Is this the right datasheet?');
        } else if (!is3 && vg.w3 != null) {
            add(G_FREQ, 'error', `Vector group ${vg.raw} has three windings`, 'Use the Three Winding Transformer element for this datasheet.');
        } else if (is3) {
            values.vector_group = vg.letters;
            values.shift_mv_degree = vg.shift2;
            values.shift_lv_degree = vg.shift3;
            derivations.vector_group = `${vg.raw} without clock numbers (${src(vgC)}).`;
            derivations.shift_mv_degree = `Clock ${vg.clock2} × 30°.`;
            derivations.shift_lv_degree = `Clock ${vg.clock3} × 30°.`;
            add(G_FREQ, 'pass', `Vector group ${vg.raw}`, `vector_group ${vg.letters}, MV shift ${vg.shift2}°, LV shift ${vg.shift3}° (clock number × 30°).`);
        } else {
            values.vector_group = vg.letters;
            values.shift_degree = vg.shift2;
            derivations.vector_group = `${vg.raw} without the clock number (${src(vgC)}).`;
            derivations.shift_degree = `Clock ${vg.clock2} × 30° (LV lags HV).`;
            add(G_FREQ, 'pass', `Vector group ${vg.raw}`, `vector_group ${vg.letters} and shift_degree ${vg.shift2}° (clock number ${vg.clock2} × 30°).`);
        }
        if (!/n/i.test(vg.letters.slice(1))) add(G_FREQ, 'info', `No earthed neutral on the lower-voltage side of ${vg.raw}`, 'Single-phase faults on that side see no zero-sequence source through this transformer.');
    } else {
        if (ex.vector_group) { values.vector_group = ex.vector_group; derivations.vector_group = 'Kept from the dialog (not in the datasheet).'; }
        add(G_MISS, 'missing', 'Vector group not found', `${vgC && !vgC.ok ? `"${vgC.rawText}" is not a vector group. ` : ''}Kept ${ex.vector_group || 'the dialog\'s value'}${is3 ? '' : ' and its angle shift'}. The phase shift matters for parallel and meshed networks.`);
    }

    // ---------------------------------------------------------------- zero sequence
    const uk0 = !is3 ? n('uk0') : null;
    if (uk0 != null) {
        values.vk0_percent = sig(uk0, 4);
        derivations.vk0_percent = `Zero-sequence impedance ${src(c('uk0'))}.`;
        if (values.vkr_percent != null) { values.vkr0_percent = values.vkr_percent; derivations.vkr0_percent = 'Set to vkr_percent (not printed).'; }
        add(G_MISS, 'pass', 'Zero-sequence impedance printed', '');
    } else if (p.zeroSequence === 'equal') {
        if (is3) {
            PAIRS.forEach(pr => {
                if (values[pr.vk] != null) { values[pr.vk0] = values[pr.vk]; derivations[pr.vk0] = `Estimate: = vk ${pr.name}.`; }
                if (values[pr.vkr] != null) { values[pr.vkr0] = values[pr.vkr]; derivations[pr.vkr0] = `Estimate: = vkr ${pr.name}.`; }
            });
        } else {
            if (values.vk_percent != null) { values.vk0_percent = values.vk_percent; derivations.vk0_percent = 'Estimate: = vk_percent.'; }
            if (values.vkr_percent != null) { values.vkr0_percent = values.vkr_percent; derivations.vkr0_percent = 'Estimate: = vkr_percent.'; }
        }
        add(G_MISS, 'warn', 'Zero-sequence impedance estimated (= positive sequence)', 'Typical for core-type transformers with a delta winding (Z0 ≈ 0.8–1.0 × Z1). Ask the manufacturer before an earth-fault or single-phase short-circuit study.');
    } else {
        add(G_MISS, 'missing', 'No zero-sequence impedance in the datasheet', 'Kept the zero-sequence values of the dialog. They matter only for single-phase short circuits and earth-fault protection, not for load flow.');
    }

    // ---------------------------------------------------------------- tap changer
    const trC = c('tap_range');
    const tr = trC?.ok ? (trC.tap || parseTapRange(trC.value)) : null;
    const kind = String(c('tap_changer')?.value || '');
    if (tr?.ok) {
        values.tap_neutral = 0;
        values.tap_min = tr.tapMin;
        values.tap_max = tr.tapMax;
        values.tap_step_percent = sig(tr.stepPercent, 4);
        values.tap_side = p.tapSide || 'hv';
        const pos = Number(ex.tap_pos);
        values.tap_pos = Number.isFinite(pos) && pos >= tr.tapMin && pos <= tr.tapMax ? pos : 0;
        derivations.tap_min = derivations.tap_max = derivations.tap_step_percent = `Tapping range "${tr.raw}" (${src(trC)}).`;
        derivations.tap_neutral = 'Principal tap = position 0.';
        derivations.tap_side = p.tapSide ? 'Chosen by you.' : 'Taps are on the HV winding in most transformers; change it in step 3 if the datasheet says otherwise.';
        derivations.tap_pos = values.tap_pos === pos ? 'Kept from the dialog.' : 'Principal tap.';
        add(G_FREQ, 'pass', `Tapping range ${tr.raw}`, `tap_min ${tr.tapMin}, tap_max ${tr.tapMax}, ${fmt(tr.stepPercent)} % per step on the ${values.tap_side.toUpperCase()} side${kind ? ` (${kind} tap changer)` : ''}.`);
        if (/off-circuit/.test(kind) && (ex.discrete_tap_control === true || ex.discrete_tap_control === 'true')) {
            add(G_FREQ, 'warn', 'Off-circuit tap changer with Discrete Tap Control on', 'An off-circuit tap changer cannot regulate under load: switch Discrete Tap Control off, or set a fixed tap position.');
        }
    } else {
        add(G_MISS, 'info', 'Tapping range not found', `${trC && !trC.ok ? `"${trC.rawText}": ${trC.reason}. ` : ''}Kept the tap settings of the dialog.`);
    }

    // ---------------------------------------------------------------- ratio against the network (2W)
    // An off-nominal winding matters through the ratio: 22/0.4 kV on a 20/0.4 kV network leaves the LV side 9 % low
    // at no load, 21/0.42 kV on the same network fits, 20/0.42 kV is the usual +5 % for the voltage drop under load.
    if (ratioSlot >= 0 && !voltErr) {
        const tapSide = values.tap_side || p.tapSide || 'hv';
        const lv0 = (pct) => (bus.hv * U.lv / U.hv) * (tapSide === 'lv' ? 1 + pct / 100 : 1 / (1 + pct / 100));
        const u0 = lv0(0);
        const dl = u0 / bus.lv - 1;
        const pc = (x) => `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x * 100).toFixed(1)} %`;
        const ratio = `${fmt(U.hv)}/${fmt(U.lv)} kV`;
        const net = `${fmt(bus.hv)}/${fmt(bus.lv)} kV`;
        const base = `LV no-load voltage ${fmt(u0, 3)} kV (${pc(dl)}) at the principal tap with ${fmt(bus.hv)} kV on the HV bus.`;
        let ch;
        if (Math.abs(dl) <= 0.02) ch = { status: 'pass', title: `Ratio ${ratio} fits the ${net} network`, detail: base };
        else if (dl > 0 && dl <= 0.08) ch = { status: 'info', title: `Ratio ${ratio} on a ${net} network: LV ${pc(dl)} at no load`, detail: `${base} Usual: the secondary is rated above the network voltage to make up for the voltage drop under load.` };
        else {
            let reach = '';
            if (tr?.ok) {
                const a = lv0(tr.tapMin * tr.stepPercent);
                const b = lv0(tr.tapMax * tr.stepPercent);
                reach = ` The taps reach ${fmt(Math.min(a, b), 3)}–${fmt(Math.max(a, b), 3)} kV.`;
            }
            ch = { status: 'warn', title: `Ratio ${ratio} on a ${net} network: LV ${pc(dl)} at no load`, detail: `${base}${reach} Is this the transformer on site? If not, use the datasheet for the network voltage.` };
        }
        checks.splice(ratioSlot, 0, { group: G_FREQ, ...ch });
    }

    // ---------------------------------------------------------------- conflicting values
    for (const key of Object.keys(TRAFO_PARAMETERS)) {
        const list = (extracted?.params?.[key] || []).filter(x => x.ok && Number.isFinite(x.value));
        if (list.length < 2 || sel[key] != null) continue;
        const distinct = list.filter(x => !x.conditions?.tap && !x.conditions?.cooling && !x.conditions?.voltagePercent && !x.conditions?.refPowerMva && !(x.columns > 1));
        const vals = [...new Set(distinct.map(x => sig(x.value, 4)))];
        if (vals.length >= 2) {
            const used = c(key);
            add(G_MISS, 'warn', `${TRAFO_PARAMETERS[key].label}: ${vals.length} different values printed`, `${vals.join(', ')} ${CANONICAL_UNIT[TRAFO_PARAMETERS[key].quantity]}. Using ${fmt(used?.value)} (p. ${used?.page ?? '?'}); pick another one in the table if needed.`);
        }
    }

    // ---------------------------------------------------------------- plausibility
    const checkPair = (name, vk, vkr, Sref) => {
        if (vk == null) return;
        if (vkr != null && vkr >= vk) {
            add(G_PLAUS, 'error', `${name}: vkr ${fmt(vkr)} % is not below vk ${fmt(vk)} %`, 'The resistive part cannot exceed the impedance: check the load-loss unit (W or kW) and the rated power (kVA or MVA).');
            return;
        }
        if (vkr != null && vkr > 0) {
            const xr = Math.sqrt(vk * vk - vkr * vkr) / vkr;
            const [lo, hi] = Sref < 1 ? [1.2, 10] : Sref < 10 ? [3, 20] : [8, 80];
            if (xr < lo || xr > hi) add(G_PLAUS, 'warn', `${name}: X/R = ${fmt(xr, 3)} is unusual for ${kva(Sref)}`, `Usually ${lo}–${hi}. Check the load losses and their unit.`);
            else add(G_PLAUS, 'pass', `${name}: X/R = ${fmt(xr, 3)}`, `In the usual range for ${kva(Sref)} (${lo}–${hi}).`);
        }
    };
    if (!is3) {
        const Sn = S.t;
        checkPair('Impedance', values.vk_percent, values.vkr_percent, Sn || 1);
        if (values.vk_percent != null && Sn > 0) {
            const minUk = IEC60076_5_MIN_UK.find(([s]) => Sn <= s + 1e-9)[1];
            if (values.vk_percent < minUk * 0.85) add(G_PLAUS, 'warn', `uk ${fmt(values.vk_percent)} % is low for ${kva(Sn)}`, `IEC 60076-5 Table 1 lists ${minUk} % as the usual minimum for this rating; a low uk raises the short-circuit currents downstream.`);
            else if (values.vk_percent > 25) add(G_PLAUS, 'warn', `uk ${fmt(values.vk_percent)} % is very high`, 'Check the value and its reference power.');
            else add(G_PLAUS, 'pass', `uk ${fmt(values.vk_percent)} % is plausible for ${kva(Sn)}`, `IEC 60076-5 Table 1 usual minimum: ${minUk} %.`);
        }
        if (Sn > 0 && values.pfe_kw > 0) {
            const pct = values.pfe_kw / (Sn * 1000) * 100;
            if (pct < 0.02 || pct > 0.6) add(G_PLAUS, 'warn', `No-load losses are ${fmt(pct, 2)} % of the rating`, 'Usually 0.05–0.4 %. Check the unit (W or kW) and the rated power.');
        }
        if (Sn > 0 && n('pk') != null) {
            const pct = n('pk') / (Sn * 1000) * 100;
            if (pct < 0.15 || pct > 3) add(G_PLAUS, 'warn', `Load losses are ${fmt(pct, 2)} % of the rating`, 'Usually 0.3–2 %. Check the unit (W or kW) and the rated power.');
        }
        // EU Ecodesign Tier 2 (distribution transformers up to 3150 kVA)
        if (Sn > 0 && Sn <= 3.15 && U.hv > 0 && U.hv <= 24 && U.lv > 0 && U.lv <= 1.1 && (medium === 'oil' || medium === 'dry') && (values.pfe_kw > 0 || n('pk') != null)) {
            const lim = ecodesignTier2(Sn * 1000, medium);
            if (lim) {
                const p0W = values.pfe_kw > 0 ? values.pfe_kw * 1000 : null;
                const pkW = n('pk') != null ? n('pk') * 1000 : null;
                const over = [];
                if (p0W != null && p0W > lim.p0W * 1.005) over.push(`P0 ${fmt(p0W, 5)} W > ${fmt(lim.p0W, 5)} W`);
                if (pkW != null && pkW > lim.pkW * 1.005) over.push(`Pk ${fmt(pkW, 5)} W > ${fmt(lim.pkW, 5)} W`);
                const ref = `EU Regulation 548/2014 Tier 2, ${medium === 'oil' ? 'liquid-immersed' : 'dry-type'}, ${kva(Sn)}`;
                if (over.length) add(G_PLAUS, 'info', 'Losses above the EU Ecodesign Tier 2 limits', `${over.join('; ')} (${ref}). Such a unit cannot be placed on the EU market since July 2021; existing units are not affected. Not a modelling error.`);
                else add(G_PLAUS, 'pass', 'Losses within the EU Ecodesign Tier 2 limits', `${p0W != null ? `P0 ≤ ${fmt(lim.p0W, 5)} W` : ''}${p0W != null && pkW != null ? ', ' : ''}${pkW != null ? `Pk ≤ ${fmt(lim.pkW, 5)} W` : ''} (${ref}).`);
            }
        }
    } else {
        PAIRS.forEach(pr => checkPair(`${pr.name}`, values[pr.vk], values[pr.vkr], Math.min(S[pr.a] || Infinity, S[pr.b] || Infinity)));
        // Star equivalent (pandapower trafo3w model): no branch may be zero.
        if (PAIRS.every(pr => values[pr.vk] > 0) && S.hv > 0 && S.mv > 0 && S.lv > 0) {
            const ref = (pr) => values[pr.vk] * S.hv / Math.min(S[pr.a], S[pr.b]);
            const [hm, ml, hl] = PAIRS.map(ref);
            const star = { HV: (hm + hl - ml) / 2, MV: (hm + ml - hl) / 2, LV: (ml + hl - hm) / 2 };
            const zero = Object.entries(star).filter(([, v]) => Math.abs(v) < 1e-3);
            const neg = Object.entries(star).filter(([, v]) => v < -1e-3);
            if (zero.length) add(G_PLAUS, 'error', `Star equivalent with a zero branch (${zero.map(([k]) => k).join(', ')})`, 'pandapower cannot model a three-winding transformer whose equivalent winding impedance is zero: check the three impedances and their reference powers.');
            else if (neg.length) add(G_PLAUS, 'info', `Star equivalent: ${neg.map(([k, v]) => `${k} ${fmt(v, 3)} %`).join(', ')} (negative)`, 'Common for the winding placed between the other two; pandapower handles it. On the HV rating base.');
            else add(G_PLAUS, 'pass', 'Star equivalent of the three impedances is consistent', Object.entries(star).map(([k, v]) => `${k} ${fmt(v, 3)} %`).join(', ') + ` (on ${kva(S.hv)}).`);
        }
        if (S.hv > 0 && (S.mv > S.hv * 1.001 || S.lv > S.hv * 1.001)) add(G_PLAUS, 'info', 'A secondary winding is rated above the HV winding', 'Check the order of the ratings (HV / MV / LV).');
    }
    if (values.i0_percent != null && values.pfe_kw != null && Sbase > 0) {
        const g = values.pfe_kw / (Sbase * 1000) * 100;
        if (values.i0_percent < g) add(G_PLAUS, 'error', `I0 ${fmt(values.i0_percent)} % is below P0 / Sn = ${fmt(g, 3)} %`, 'The no-load current must be at least its active part: check the units of P0 and I0. pandapower cannot build the magnetising branch otherwise.');
        else if (values.i0_percent > 5) add(G_PLAUS, 'warn', `No-load current ${fmt(values.i0_percent)} % is high`, 'Usually 0.1–3 % of the rated current.');
        else add(G_PLAUS, 'pass', 'No-load current and losses are consistent', `I0 ${fmt(values.i0_percent)} % ≥ P0 / Sn ${fmt(g, 3)} %.`);
    }

    // ---------------------------------------------------------------- name
    if (p.useTypeName) {
        const type = String(extracted?.meta?.type || c('type_designation')?.value || '').replace(/\s+/g, ' ').trim();
        const rating = is3 ? (S.hv ? `${kva(S.hv)}` : '') : (S.t ? kva(S.t) : '');
        const volt = is3 ? [U.hv, U.mv, U.lv].every(Boolean) ? `${fmt(U.hv)}/${fmt(U.mv)}/${fmt(U.lv)} kV` : '' : (U.hv && U.lv ? `${fmt(U.hv)}/${fmt(U.lv)} kV` : '');
        const parts = [type.slice(0, 48)];
        if (rating && !type.includes(rating.split(' ')[0])) parts.push(rating);
        if (volt && !type.includes(volt.split(' ')[0])) parts.push(volt);
        const name = parts.filter(Boolean).join(' ').trim();
        if (name) { values.name = name; derivations.name = 'Type, rating and voltages from the datasheet.'; }
    }

    const counts = { pass: 0, info: 0, warn: 0, error: 0, missing: 0 };
    checks.forEach(ch => { counts[ch.status] = (counts[ch.status] || 0) + 1; });
    const blocking = counts.error > 0;
    const summary = blocking
        ? `${counts.error} error${counts.error > 1 ? 's' : ''} to resolve`
        : counts.warn ? `Required checks passed, ${counts.warn} warning${counts.warn > 1 ? 's' : ''} to review` : 'Required checks passed';
    return { values, derivations, checks, counts, blocking, summary, selection: sel };
}

/** Plain-text report of a check, for the clipboard. */
export function formatTrafoReport({ fileName, extracted, project, result, selection = {} }) {
    const sel = { ...defaultSelection(extracted), ...selection };
    const lines = [];
    lines.push(`Transformer datasheet check (${project.mode === '3w' ? 'three-winding' : 'two-winding'}) - Electrisim`);
    lines.push(`Datasheet: ${fileName || '(unnamed)'}${extracted?.meta?.type ? ` - ${extracted.meta.type}` : ''}`);
    lines.push(`Project: ${project.frequencyHz} Hz${project.busVoltagesKv ? `, buses ${Object.entries(project.busVoltagesKv).map(([w, v]) => `${w.toUpperCase()} ${v ?? '?'} kV`).join(', ')}` : ''}`);
    lines.push(`Result: ${result.summary}`);
    lines.push('');
    lines.push('Transformer values:');
    Object.entries(result.values).forEach(([k, val]) => lines.push(`  ${k} = ${val}    ${result.derivations[k] || ''}`));
    lines.push('');
    lines.push('Checks:');
    [...new Set(result.checks.map(ch => ch.group))].forEach(g => {
        lines.push(`  ${g}`);
        result.checks.filter(ch => ch.group === g).forEach(ch => lines.push(`    [${ch.status.toUpperCase()}] ${ch.title}${ch.detail ? ' - ' + ch.detail : ''}`));
    });
    lines.push('');
    lines.push('Values read from the datasheet:');
    Object.keys(TRAFO_PARAMETERS).forEach(k => {
        const cand = chosen(extracted, k, sel);
        if (!cand) return;
        const cond = describeTrafoConditions(cand.conditions);
        lines.push(`  ${TRAFO_PARAMETERS[k].label}: ${cand.value}${cand.unit ? ' ' + cand.unit : ''} (p. ${cand.page ?? '?'} "${cand.rawText}"${cond ? ', ' + cond : ''})`);
    });
    lines.push('');
    lines.push('The checks support an engineering review; passing them does not prove the transformer is represented correctly.');
    return lines.join('\n');
}
