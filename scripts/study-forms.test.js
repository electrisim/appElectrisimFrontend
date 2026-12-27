/**
 * The settings of the study dialogs (js/electrisim/utils/studyForms.js): names and units, when choices are buttons, what
 * the files are called, and that every study dialog has the frame that they need.
 * Run: node scripts/study-forms.test.js
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const js = path.join(__dirname, '..', 'src', 'main', 'webapp', 'js', 'electrisim');

(async () => {
    const { fileLabel, fitsAsButtons, nameAndUnit, saysTheSame } = await import(`data:text/javascript,${encodeURIComponent(fs.readFileSync(path.join(js, 'utils', 'studyForms.js'), 'utf8'))}`);

    const unit = (text) => { const { name, unit: u } = nameAndUnit(text); return `${name}|${u}`; };
    assert.deepStrictEqual(['Working Distance (mm)', 'Minimum Voltage (p.u.)', 'Rated voltage U (phase to phase) [kV]', 'Cross-section [mm²]', 'Maximum Loading (%)', 'Prefault voltage (pu)', 'Lifetime (years)'].map(unit),
        ['Working Distance|mm', 'Minimum Voltage|p.u.', 'Rated voltage U (phase to phase)|kV', 'Cross-section|mm²', 'Maximum Loading|%', 'Prefault voltage|p.u.', 'Lifetime|years']);
    // What is in brackets and no unit belongs to the name.
    ['Time Step Hint (s, 0 = auto)', 'Proportional Gain (P)', 'Soft-start Current Limit (p.u. of In)', 'Select POC Busbar (Point of Coupling)', 'Fault location along the line (0-1, mid-line = 0.5)'].forEach((text) => assert.strictEqual(unit(text), `${text}|`));

    assert.ok(fitsAsButtons(['Three Phase', 'Two Phase', 'Single Phase']));
    assert.ok(fitsAsButtons(['50 Hz', '60 Hz', '75 Hz']));
    assert.ok(!fitsAsButtons(['Newton-Raphson', 'Iwamoto', 'Backward Forward Sweep', 'Gauss-Seidel', 'FDBX', 'FDXB']), 'many');
    assert.ok(!fitsAsButtons(['Ideal source: busbar held at the grid voltage', 'Voltage behind an impedance']), 'long ones');

    assert.strictEqual(fileLabel('Export Pandapower Python Code (download .py file)'), 'Pandapower Python Code (.py)');
    assert.strictEqual(fileLabel('Export PDF Engineering Report (multi-page, client-ready)'), 'PDF Engineering Report (multi-page, client-ready)');
    assert.strictEqual(fileLabel('Export CSV'), 'CSV');
    assert.ok(saysTheSame('Enforce Q Limits', 'Enforce Q Limits') && saysTheSame('Frequency scan', 'Frequency scan: impedance at a bus'));
    assert.ok(!saysTheSame('Shunt reactor tap changer', 'DiscreteShuntController (voltage/target step)') && !saysTheSame('', 'Enable'));

    // One frame for all of them: none of the study dialogs opens in that of the drawing editor.
    const studies = ['LoadFlow', 'ShortCircuit', 'Contingency', 'OptimalPowerFlow', 'MotorStarting', 'ArcFlash', 'ProtectionCoordination', 'VoltageStability', 'HarmonicAnalysis', 'TransientAnalysis', 'OvervoltageCascade', 'EigenvalueAnalysis', 'BessSizing', 'EconomicAnalysis'];
    for (const study of studies) {
        const source = fs.readFileSync(path.join(js, 'dialogs', `${study}Dialog.js`), 'utf8');
        assert.ok(!/ui\.showDialog\(/.test(source), `${study} does not open in a dialog of the editor`);
    }
    console.log(`study-forms: names, units and choices are right, one frame for ${studies.length} studies`);
})().catch((error) => {
    console.error(error);
    process.exit(1);
});
