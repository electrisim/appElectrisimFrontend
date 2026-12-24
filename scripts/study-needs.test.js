/**
 * The check before a study dialog opens (src/main/webapp/js/electrisim/studyNeeds.js): it speaks up only
 * when the diagram has nothing for the study, and every action it names exists in the menu.
 * Run: node scripts/study-needs.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const WEBAPP = path.join(__dirname, '../src/main/webapp');

(async () => {
    // The question for missing values has its own test (first-network.test.js)
    const dialog = 'data:text/javascript,export const valuesComplete = () => true; export const askMissingValues = async () => {};';
    const source = fs.readFileSync(path.join(WEBAPP, 'js/electrisim/studyNeeds.js'), 'utf8')
        .replace(/'\.\/missingValuesDialog\.js[^']*'/, `'${dialog}'`);
    const m = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
    const kinds = (...k) => new Set(k);

    assert.match(m.missingForStudy('loadFlowCalculationPandaPower', kinds()), /no buses yet/);
    assert.strictEqual(m.missingForStudy('loadFlowCalculationPandaPower', kinds('Bus')), null);
    assert.match(m.missingForStudy('motorStartingAnalysis', kinds('Bus', 'Load')), /^Motor Starting needs a Motor:\n\n/);
    assert.strictEqual(m.missingForStudy('motorStartingAnalysis', kinds('Bus', 'Motor')), null);
    assert.strictEqual(m.missingForStudy('gridCodePqCalculation', kinds('Bus', 'Wind Turbine')), null);
    assert.strictEqual(m.missingForStudy('someOtherAction', kinds()), null);

    const app = fs.readFileSync(path.join(WEBAPP, 'js/app.min.js'), 'utf8');
    Object.keys(m.STUDY_NEEDS).forEach((name) => {
        assert(new RegExp(`this\\.put\\("${name}",\\s*new Action\\(`).test(app), `${name} is an action of the editor`);
        // The message window takes the first line as its title when it is short enough (utils/styledAlert.js)
        [kinds(), kinds('Bus')].map((k) => m.missingForStudy(name, k)).filter(Boolean)
            .forEach((text) => assert(/^[^\n.]{3,70}:\n\n/.test(text), `title of "${text}"`));
    });

    // A diagram with the element starts the study, one without it shows the message instead.
    const cells = (list) => Object.fromEntries(list.map((k, i) => [i, { getStyle: () => `shape=x;shapeELXXX=${k};a=1` }]));
    let diagram = cells(['Bus']);
    const said = [];
    global.alert = (text) => said.push(text);
    let started = 0;
    const action = { funct() { started++; return 'started'; } };
    const ui = { actions: { get: (n) => (n === 'motorStartingAnalysis' ? action : null) }, editor: { graph: { getModel: () => ({ cells: diagram }) } } };
    m.installStudyNeeds(ui);
    m.installStudyNeeds(ui); // twice is once
    action.funct();
    assert.deepStrictEqual([started, said.length], [0, 1]);
    diagram = cells(['Bus', 'Motor']);
    assert.strictEqual(action.funct(), 'started');
    assert.deepStrictEqual([started, said.length], [1, 1]);

    console.log('study-needs: all checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
