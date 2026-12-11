// exportAvailabilityMath.js - the formulas of the TSO procedure for the design availability of an offshore wind
// export system (MTBF, AOD, EOD, FCU) and the expected operational availability Dp of section 21 of
// Dz.U. 2022 poz. 1257. They match export_availability_electrisim.py on the backend; the results window and the
// Excel report both use them.

export const HOURS = 8760;
export const WIND_STEP_MS = 0.05;
export const WIND_MAX_MS = 40;

export function mtbfYears(fr) {
    return fr > 0 ? 1 / fr : null;
}

/** Average outage duration per device and year [h]: (1 - MTBF*8760 / (MTBF*8760 + MTTR*24)) * 8760. */
export function aodHours(fr, mttrDays) {
    if (!(fr > 0) || !(mttrDays > 0)) return 0;
    const up = HOURS / fr;
    const down = mttrDays * 24;
    return (1 - up / (up + down)) * HOURS;
}

export function fcuPercent(count, fr, mttrDays, cdf) {
    return (Number(count) || 0) * aodHours(fr, mttrDays) * (Number(cdf) || 0) / HOURS * 100;
}

export function gammaFn(z) {
    // Lanczos approximation
    const p = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313,
        -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
    if (z < 0.5) return Math.PI / (Math.sin(Math.PI * z) * gammaFn(1 - z));
    const zz = z - 1;
    let x = p[0];
    for (let i = 1; i < p.length; i++) x += p[i] / (zz + i);
    const t = zz + 7.5;
    return Math.sqrt(2 * Math.PI) * Math.pow(t, zz + 0.5) * Math.exp(-t) * x;
}

/** Wind speed bins of a Weibull distribution and the plant output in each (generic power curve, cubic from
 * cut-in to rated, no wake losses): speeds v, raw weights, normalised weights ws and outputs xs [p.u.]. */
export function windBins(mean, k, cutIn, rated, cutOut, step = WIND_STEP_MS) {
    const m = Math.max(0.5, Number(mean) || 9.5);
    const kk = Math.max(1, Number(k) || 2.2);
    const c = m / gammaFn(1 + 1 / kk);
    const vs = [];
    const raw = [];
    const xs = [];
    let sum = 0;
    const n = Math.round((WIND_MAX_MS - step / 2) / step);
    for (let i = 0; i < n; i++) {
        const v = step / 2 + i * step;
        const w = (kk / c) * Math.pow(v / c, kk - 1) * Math.exp(-Math.pow(v / c, kk)) * step;
        let x = 0;
        if (v >= cutIn && v < rated) x = (v ** 3 - cutIn ** 3) / Math.max(1e-9, rated ** 3 - cutIn ** 3);
        else if (v >= rated && v <= cutOut) x = 1;
        vs.push(v);
        raw.push(w);
        xs.push(Math.min(1, Math.max(0, x)));
        sum += w;
    }
    return { c, vs, raw, sum, ws: raw.map((w) => w / sum), xs };
}

/** Share of the energy lost while a device with this CDF is out: the export is capped at (1 - CDF). */
export function energyShareLost(cdf, bins) {
    const cap = 1 - (Number(cdf) || 0);
    let s = 0;
    for (let i = 0; i < bins.xs.length; i++) {
        if (bins.xs[i] > 1e-9) s += Math.max(0, bins.xs[i] - cap) / bins.xs[i] * bins.ws[i];
    }
    return s;
}

/** Expected Dp of section 21.1.2: a device that is out caps the export at (1 - CDF) of the connection capacity. */
export function expectedDp(rows, energy) {
    if (!energy) return null;
    const bins = windBins(energy.mean_ms, energy.k, energy.cut_in_ms, energy.rated_ms, energy.cut_out_ms);
    let loss = 0;
    rows.forEach((r) => {
        const q = (Number(r.count) || 0) * aodHours(r.fr, r.mttr) / HOURS;
        const cdf = Number(r.cdf) || 0;
        if (q <= 0 || cdf <= 0) return;
        loss += q * energyShareLost(cdf, bins);
    });
    return 100 - 100 * loss;
}
