/**
 * Offshore Wind Farm Design: further P-Q and U-Q studies the user set up on a finished design, as entries of the result: what they found,
 * with which settings, and their tables for the results page and the reports. No DOM access; checked by scripts/owf-further-studies.test.js.
 */

export const STUDY = { pq: 'P-Q capability', uq: 'U-Q capability' };
const SIDE = { q_max: 'supplying', q_min: 'absorbing' };

const num = (v, d = 0) => (Number.isFinite(v) ? v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }) : '–');
const yes = (v) => (v ? 'yes' : 'no');

/**
 * The network with the turbines limited to what the design uses of them (as in owf_sizing.py): at part load no more reactive power than at full power,
 * and of that the given share. The drawn turbines have their whole capability.
 */
export function limitTurbines(elements, share) {
    return Object.fromEntries(Object.entries(elements).map(([key, e]) => {
        if (e.typ !== 'Wind Turbine') return [key, e];
        const curve = JSON.parse(e.q_capability_curve_json);
        const p = Math.max(...curve.map((r) => r.p_mw));
        const last = curve.reduce((a, b) => (b.p_mw >= a.p_mw ? b : a));
        const [lo, hi] = [Math.min(-0.33 * p, last.q_min_mvar), Math.max(0.33 * p, last.q_max_mvar)];
        const rows = curve.map((r) => ({ p_mw: r.p_mw, q_min_mvar: share * Math.max(r.q_min_mvar, lo), q_max_mvar: share * Math.min(r.q_max_mvar, hi) }));
        const n = JSON.parse(e.q_cap_u_json).length;
        const table = (k) => JSON.stringify(Array(n).fill(rows.map((r) => Number((r[k] / Number(e.sn_mva)).toFixed(9)))));
        return [key, { ...e, q_capability_curve_json: JSON.stringify(rows), q_cap_qmin_json: table('q_min_mvar'), q_cap_qmax_json: table('q_max_mvar') }];
    }));
}

/** Changes with the network of a design: a study belongs to the network it was made for. */
export function networkKey(result) {
    const text = JSON.stringify(result.network?.elements || {});
    let h = 5381;
    for (let i = 0; i < text.length; i++) h = (h * 33 + text.charCodeAt(i)) | 0;
    return `${text.length}-${(h >>> 0).toString(36)}`;
}

/** Value of the line through the points [x, y] at x; null outside of them. */
function at(xs, ys, x) {
    const points = xs.map((v, i) => [v, ys[i]]).filter((p) => p.every(Number.isFinite)).sort((a, b) => a[0] - b[0]);
    if (!points.length || x < points[0][0] - 1e-6 || x > points[points.length - 1][0] + 1e-6) return null;
    const k = points.findIndex((p) => p[0] >= x);
    if (k <= 0) return points[k < 0 ? points.length - 1 : 0][1];
    const [[a, b], [c, d]] = [points[k - 1], points[k]];
    return c === a ? d : b + (d - b) * (x - a) / (c - a);
}

/** The points of a study, [[x, Q min, Q max, required Q min, required Q max]], its requirement, [[x, Q min, Q max]], and the smallest reserves against it. */
function compare(curve, need) {
    const [low, high, q_min_mvar, q_max_mvar] = curve;
    const within = (x, xs) => Math.min(Math.max(x, Math.min(...xs)), Math.max(...xs));
    // both edges of the capability end at slightly different powers, and the requirement at the power of one of them
    const near = (x) => { const k = within(x, need.x); return Math.abs(k - x) <= 0.01 * Math.max(...need.x.map(Math.abs)) ? k : x; };
    const rows = high.map((x, i) => [x, at(low, q_min_mvar, within(x, low)), q_max_mvar[i], need ? at(need.x, need.lo, near(x)) : null, need ? at(need.x, need.hi, near(x)) : null]);
    let [over, under] = [null, null];
    if (need) {
        const least = (a, b) => (a === null ? b : Math.min(a, b));
        [...need.x, ...rows.map((r) => r[0])].forEach((x) => {
            const [lo, hi, a, b] = [at(need.x, need.lo, near(x)), at(need.x, need.hi, near(x)), at(low, q_min_mvar, within(x, low)), at(high, q_max_mvar, within(x, high))];
            if (hi !== null && b !== null) over = least(over, b - hi);
            if (lo !== null && a !== null) under = least(under, lo - a);
        });
    }
    return { rows, need: need ? need.x.map((x, i) => [x, need.lo[i], need.hi[i]]) : [], reserve_max: over, reserve_min: under };
}

/** The highest loading of a cable, line or transformer in the load flows the study kept. */
function hardest(flows) {
    let top = null;
    Object.entries(flows || {}).forEach(([u, sides]) => Object.entries(sides).forEach(([side, points]) => Object.values(points).forEach((snap) => {
        [...(snap.lines || []), ...(snap.transformers || [])].forEach((x) => {
            const pct = Number(x.loading_percent);
            if (Number.isFinite(pct) && (!top || pct > top.loading_pct)) top = { name: x.name, loading_pct: pct, u_pu: Number(u), side };
        });
    })));
    return top;
}

/** What a study found: { met: true | false | null, levels: [{ name, u, rows, reserve_max, reserve_min, met }], hardest, text, warnings }. */
export function summarise(kind, data) {
    const r = data?.[kind === 'pq' ? 'grid_code_pq_results' : 'grid_code_vq_results'] || data?.rpc_results || {};
    const levels = [];
    if (kind === 'pq') {
        Object.entries(r.curves || {}).sort((a, b) => Number(a[0]) - Number(b[0])).forEach(([u, c]) => {
            const q = r.requirements?.[u];
            levels.push({ name: `${Number(u)} pu`, u: Number(u), met: r.compliance?.[u] ?? null,
                ...compare([c.p_min_mw, c.p_max_mw, c.q_min_mvar, c.q_max_mvar], q && { x: q.p_mw, lo: q.q_req_min_mvar, hi: q.q_req_max_mvar }) });
        });
    } else if (r.uq_curve) {
        const { uq_curve: c, uq_requirements: q } = r;
        levels.push({ name: `${num(r.p_pcc_mw ?? c.p_mw, 0)} MW`, u: null, met: r.uq_compliance ?? null, ...compare([c.u_pu, c.u_pu, c.q_min_mvar, c.q_max_mvar], q && { x: q.u_pu, lo: q.q_req_min_mvar, hi: q.q_req_max_mvar }) });
    }
    const judged = levels.filter((l) => l.met !== null);
    const met = judged.length ? judged.every((l) => l.met) : null;
    const reserve = Math.min(...levels.flatMap((l) => [l.reserve_max, l.reserve_min]).filter(Number.isFinite));
    const top = hardest(r.point_loadflows);
    const text = `${met === null ? 'No grid code requirement was given.' : met ? 'The requirement is met' + (kind === 'pq' && judged.length > 1 ? ' at every voltage' : '') + '.'
        : `The requirement is not met${kind === 'pq' ? ` at ${judged.filter((l) => !l.met).map((l) => l.name).join(', ')}` : ''}.`}` +
        (Number.isFinite(reserve) ? ` Smallest reserve ${num(reserve)} Mvar.` : '') +
        (top ? ` Highest loading ${num(top.loading_pct)} %, where the range of reactive power ends: ${top.name}, at ${num(top.u_pu, 2)} pu, ${SIDE[top.side] || top.side}.` : '');
    return { met, levels, hardest: top, text, warnings: (r.warnings || []).slice(0, 20) };
}

/** The settings of a study as rows for the reports. share: part of the turbines' capability (%), null for the whole of it. */
export function settingRows(kind, p, share = null) {
    const dispatch = { local: 'every turbine and STATCOM on its own', park: 'Park Controller, constant reactive power at the connection point', park_configured: 'Park Controller as in the design' };
    return [
        ['Grid code', (kind === 'pq' ? p.grid_code_template_name : p.uq_grid_code_template_name) || 'none'],
        ['Voltages at the connection point', (p.voltage_levels || []).map((v) => `${Number(v)}`).join(', ') + ' pu'],
        kind === 'pq' ? ['Output', `${num(p.p_start_pct)} to ${num(p.p_end_pct)} % in steps of ${num(p.p_step_pct)} %`] : ['Output', `${num(p.p_max_pct)} %`],
        ['Reactive power', dispatch[p.q_dispatch_mode] || p.q_dispatch_mode], ['Reactive capability of the turbines', share === null ? 'the whole of it' : share < 0.5 ? 'not used, as in the design' : `up to ${num(share)} % of it, as in the design`], ['Tap changers move', yes(p.i_trf_ctrl)],
        ['Reactive power held back at overloads', p.limit_overloads ? `yes, above ${num(p.max_loading_percent)} %` : 'no']
    ];
}

/** An entry of result.further. share: see settingRows(); values: what was entered in the window, to set it up again. */
export function furtherEntry(kind, data, params, values, result, share = null, now = new Date()) {
    const others = (result.further || []).filter((x) => x.kind === kind).length;
    return { id: now.getTime().toString(36), kind, name: `${STUDY[kind]}, analysis ${others + 1}`, at: now.toISOString(), key: networkKey(result), inReport: true, share, settings: settingRows(kind, params, share), values, summary: summarise(kind, data), report: data };
}

/** Is the entry made for the network of this result? */
export const stillValid = (entry, result) => entry.key === networkKey(result);

/** The entries that go into the reports. */
export const reported = (result) => (result.further || []).filter((x) => x.inReport && stillValid(x, result));

/** The points of a study as a table: { title, head, rows, digits }. */
export function pointTable(entry) {
    const many = entry.summary.levels.length > 1;
    const x = entry.kind === 'pq' ? 'P MW' : 'U pu';
    return {
        title: `${entry.name}: reactive power at the connection point`, head: [...(many ? ['Voltage'] : []), x, 'Q min Mvar', 'Q max Mvar', 'Required Q min', 'Required Q max'],
        rows: entry.summary.levels.flatMap((l) => l.rows.map((r) => [...(many ? [l.name] : []), ...r])), digits: [...(many ? [null] : []), entry.kind === 'pq' ? 1 : 3, 1, 1, 1, 1]
    };
}

/** One row for every voltage: is the requirement met, and with which reserve. */
export function levelTable(entry) {
    return {
        title: `${entry.name}: result`, head: [entry.kind === 'pq' ? 'Voltage' : 'Output', 'Requirement', 'Reserve supplying Mvar', 'Reserve absorbing Mvar'],
        rows: entry.summary.levels.map((l) => [l.name, l.met === null ? 'not given' : l.met ? 'met' : 'not met', l.reserve_max, l.reserve_min]), digits: [null, null, 1, 1]
    };
}
