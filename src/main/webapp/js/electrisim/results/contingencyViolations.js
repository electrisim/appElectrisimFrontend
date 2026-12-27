/**
 * The limit violations of an outage in a contingency result.
 *
 * A network that breaks 400 limits with nothing switched out breaks them in every outage too. The server sends
 * those once, in summary.base_case_violations, and for each outage only
 *   violations       what the outage causes
 *   violation_count  how many there are with the ones of the intact network
 *   base             [changed, gone]: [position, new value, 1 when severe] of the ones that changed, and the
 *                    positions of those the outage removes
 * violationsOf() puts the full list together, for one case at a time. Results without `base` have the list in full.
 *
 * No DOM access: checked by scripts/contingency-violations.test.js.
 */

/** Number of violations of a case, without building the list. */
export function violationCount(contingency) {
    return contingency?.violation_count ?? (contingency?.violations || []).length;
}

/** The new value in the text of a base case violation: "Voltage violation: 0.931 p.u. (base case: 0.934 p.u.)". */
function describe(base, value) {
    const voltage = base.type === 'voltage';
    const before = `${base.value.toFixed(voltage ? 3 : 1)}${voltage ? ' p.u.' : '%'}`;
    const now = `${value.toFixed(voltage ? 3 : 1)}${voltage ? ' p.u.' : '%'}`;
    const label = base.description.slice(0, base.description.lastIndexOf(':'));
    return `${label}: ${now} (base case: ${before})`;
}

/** Every violation of a case: first what the outage causes, then what the intact network has as well. */
export function violationsOf(contingency, summary) {
    const own = contingency?.violations || [];
    if (!contingency?.base) return own;
    const [changed, gone] = contingency.base;
    const values = new Map(changed.map(([position, value, severe]) => [position, { value, severe }]));
    const removed = new Set(gone);
    const all = own.slice();
    (summary?.base_case_violations || []).forEach((base, position) => {
        if (removed.has(position)) return;
        const change = values.get(position);
        const value = change ? change.value : base.value;
        all.push({
            ...base,
            value,
            severity: change ? (change.severe ? 'high' : 'medium') : base.severity,
            description: describe(base, value),
            pre_existing: true,
            base_value: base.value
        });
    });
    return all;
}

/** "12 voltage, 3 thermal" without building the list. */
export function countByType(contingency, summary) {
    const counts = { voltage: 0, thermal: 0, other: 0 };
    const add = (violation, n) => {
        const type = String(violation.type || 'other').toLowerCase();
        counts[type in counts ? type : 'other'] += n;
    };
    let preExisting = 0;
    (contingency?.violations || []).forEach((v) => {
        add(v, 1);
        if (v.pre_existing) preExisting += 1;
    });
    if (contingency?.base) {
        const base = summary?.base_case_violations || [];
        base.forEach((v) => add(v, 1));
        contingency.base[1].forEach((position) => add(base[position], -1));
        preExisting = base.length - contingency.base[1].length;
    }
    return { counts, preExisting };
}
