/**
 * The short form of a contingency result (src/main/webapp/js/electrisim/results/contingencyViolations.js) gives
 * the same list of violations as the full form. The server side of it is checked by
 * samples/test_study_robustness_templates.py in the backend.
 * Run: node scripts/contingency-violations.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');

(async () => {
    const file = path.join(__dirname, '../src/main/webapp/js/electrisim/results/contingencyViolations.js');
    const { violationsOf, violationCount, countByType } =
        await import('data:text/javascript;base64,' + Buffer.from(fs.readFileSync(file, 'utf8')).toString('base64'));

    const summary = {
        base_case_violations: [
            { type: 'voltage', element: 'Bus_A', description: 'Voltage violation: 0.934 p.u.', severity: 'medium', value: 0.93412 },
            { type: 'voltage', element: 'Bus_B', description: 'Voltage violation: 1.061 p.u.', severity: 'medium', value: 1.0608 },
            { type: 'thermal', element: 'Line_L: 2', description: 'Line overload: 104.2%', severity: 'medium', value: 104.24 }
        ]
    };
    const own = { type: 'thermal', element: 'Trafo_T', description: 'Transformer overload: 130.0%', severity: 'high', value: 130 };
    const short = { converged: true, violations: [own], violation_count: 3, new_violations: 1, base: [[[0, 0.899, 1]], [1]] };

    const list = violationsOf(short, summary);
    assert.strictEqual(violationCount(short), 3);
    assert.strictEqual(list.length, 3);
    assert.strictEqual(list[0], own, 'what the outage causes comes first');
    assert.deepStrictEqual(list.slice(1).map((v) => [v.element, v.description, v.severity, v.pre_existing]), [
        ['Bus_A', 'Voltage violation: 0.899 p.u. (base case: 0.934 p.u.)', 'high', true],
        ['Line_L: 2', 'Line overload: 104.2% (base case: 104.2%)', 'medium', true]
    ]);
    assert.deepStrictEqual(countByType(short, summary), { counts: { voltage: 1, thermal: 2, other: 0 }, preExisting: 2 });

    // The full form, a case that did not converge, nothing at all
    const full = { violations: list };
    assert.strictEqual(violationsOf(full, summary), list);
    assert.strictEqual(violationCount(full), 3);
    assert.deepStrictEqual(countByType(full, summary), { counts: { voltage: 1, thermal: 2, other: 0 }, preExisting: 2 });
    assert.deepStrictEqual(violationsOf({ converged: false, violations: [own] }, summary), [own]);
    assert.strictEqual(violationCount(undefined), 0);
    console.log('contingency-violations: all checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
