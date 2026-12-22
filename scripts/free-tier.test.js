/**
 * Free plan: every study runs without an account or subscription on a network of up to 10 buses
 * (js/electrisim/loginsubscription/freeTier.js), and the subscribe window says why a larger run
 * needs a subscription (loginsubscription/stripe-subscription.js).
 * Run: node scripts/free-tier.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');

const js = (p) => fs.readFileSync(path.join(__dirname, '../src/main/webapp/js/electrisim', p), 'utf8');
let failed = 0;
function check(name, actual, expected) {
    if (JSON.stringify(actual) !== JSON.stringify(expected)) {
        failed++;
        console.error('FAIL ' + name + ': expected ' + JSON.stringify(expected) + ', got ' + JSON.stringify(actual));
    }
}

// freeTier.js is an ES module without imports: drop "export" and run it as a function body.
const freeTierSrc = js('loginsubscription/freeTier.js');
const tier = new Function(freeTierSrc.replace(/^export /gm, '') +
    '\nreturn { FREE_TIER_MAX_BUSES, busShapeOf, countBuses, freeTierDecision, countDiagramBuses, checkFreeTier };')();

check('limit', tier.FREE_TIER_MAX_BUSES, 10);

check('busShapeOf: bus', tier.busShapeOf('shapeELXXX=Bus;points=[]'), 'Bus');
check('busShapeOf: style that does not start with it', tier.busShapeOf('verticalLabelPosition=bottom;shapeELXXX=DC Bus'), 'DC Bus');
check('busShapeOf: no type', tier.busShapeOf('ellipse;whiteSpace=wrap'), '');
check('busShapeOf: empty', tier.busShapeOf(undefined), '');

const vertex = (style) => ({ vertex: true, style });
const cells = {
    0: { id: '0' },                                   // root
    1: { id: '1', parent: '0' },                      // default layer
    a: vertex('shapeELXXX=Bus'),
    b: vertex('shapeELXXX=Busbar;strokeWidth=4'),
    c: vertex('image;shapeELXXX=DC Bus'),
    d: vertex('shapeELXXX=ResultBus'),                // result box, not a bus
    e: vertex('shapeELXXX=Transformer'),
    f: { edge: true, style: 'shapeELXXX=Bus' },       // edges never count
    g: { vertex: true, getStyle: () => 'shapeELXXX=Bus' }
};
check('countBuses: AC, busbar and DC buses, not result boxes, other elements or edges', tier.countBuses(cells), 4);
check('countBuses: array of cells', tier.countBuses([vertex('shapeELXXX=Bus'), vertex('shapeELXXX=Load')]), 1);
check('countBuses: no cells', tier.countBuses(null), 0);

const graphOf = (map) => ({ getModel: () => ({ cells: map }) });
check('countDiagramBuses: graph', tier.countDiagramBuses(graphOf(cells)), 4);
check('countDiagramBuses: no editor yet', tier.countDiagramBuses(null), null);

const decide = (n, o) => {
    const d = tier.freeTierDecision(n, o);
    return [d.free, d.reason];
};
check('empty diagram is free', decide(0), [true, 'free']);
check('IEEE 9 bus is free', decide(9), [true, 'free']);
check('10 buses is free', decide(10), [true, 'free']);
check('11 buses needs a subscription', decide(11), [false, 'network-size']);
check('diagram not readable needs a subscription', decide(null), [false, 'unknown']);
check('study that builds its own network needs a subscription', decide(3, { freeTier: false }), [false, 'study']);
check('decision carries the count and limit', tier.freeTierDecision(23).busCount + '/' + tier.freeTierDecision(23).maxBuses, '23/10');

check('a study off the diagram brings its own count', [5, 40].map((n) => tier.checkFreeTier({ busCount: n }).reason), ['free', 'network-size']);

// stripe-subscription.js: every check tries the free plan first, and the window explains it.
const sub = js('loginsubscription/stripe-subscription.js');
check('imports the free plan', /import \{ FREE_TIER_MAX_BUSES, checkFreeTier \} from '\.\/freeTier\.js(\?v=[\w.-]+)?';/.test(sub), true);
check('module checkSubscriptionStatus tries the free plan first',
    /async function checkSubscriptionStatus\(options\) \{\s*if \(runIsFree\(options\)\) return true;/.test(sub), true);
check('SubscriptionManager.checkSubscriptionStatus tries the free plan first',
    /async checkSubscriptionStatus\(options\) \{\s*if \(runIsFree\(options\)\) return true;/.test(sub), true);
check('window.checkSubscriptionStatus tries the free plan first',
    /window\.checkSubscriptionStatus = async function\(options\) \{\s*if \(runIsFree\(options\)\) return true;/.test(sub), true);
check('one subscribe window', (sub.match(/Object\.assign\(modal\.style, DIALOG_STYLES\.container\)/g) || []).length, 1);

const textSrc = sub.match(/function subscribeWindowText\(run\) \{[\s\S]*?\r?\n\}/)[0];
const text = new Function('FREE_TIER_MAX_BUSES', textSrc + '\nreturn subscribeWindowText;')(10);
check('window title for a large network', text({ reason: 'network-size', busCount: 23 }).title, 'Your network has 23 buses');
check('window line for a large network names the limit', /up to 10 buses/.test(text({ reason: 'network-size', busCount: 23 }).notice), true);
check('window line for a study that builds its network', /builds its own plant network/.test(text({ reason: 'study' }).notice), true);
check('window opened without a check still names the free plan', /Free plan: every study on networks of up to 10 buses/.test(text(null).notice), true);

// BESS Preliminary Design builds the plant before it runs, so it opts out of the free plan.
check('BESS Preliminary Design always needs a subscription',
    js('dialogs/BessPreliminaryDesignDialog.js').includes('window.checkSubscriptionStatus({ freeTier: false })'), true);

if (failed) {
    console.error(failed + ' free plan check(s) failed');
    process.exit(1);
}
console.log('free-tier: all checks passed');
