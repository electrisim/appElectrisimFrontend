/**
 * The way from a Subscribe button to the Stripe checkout keeps the visitor's intent and plan:
 * through the login page, the registration form and Google, LinkedIn or Microsoft sign-in
 * (js/electrisim/loginsubscription/subscribeIntent.js and the pages that use it).
 * Run: node scripts/subscribe-flow.test.js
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

// subscribeIntent.js is an ES module without imports: drop "export" and run it as a function body.
const t = new Function(js('loginsubscription/subscribeIntent.js').replace(/^export /gm, '') +
    '\nreturn { INTENT_KEY, NEWSLETTER_KEY, normalizePlan, planLabel, hasSubscribeIntent, subscribeLoginUrl, oauthStartUrl };')();

check('plans', ['personal', 'Company', 'ACADEMIC', 'university', '', null, 'gold'].map(t.normalizePlan),
    ['personal', 'company', 'academic', 'academic', 'personal', 'personal', 'personal']);
check('label', t.planLabel('company'), { name: 'Company', price: '$40 per user per month' });
check('intent in the URL', ['?redirect=subscribe&plan=company', '?plan=company', '', undefined].map(t.hasSubscribeIntent),
    [true, false, false, false]);
check('login URL carries the plan', t.subscribeLoginUrl('company'), 'login.html?redirect=subscribe&plan=company');
check('login URL never carries an unknown plan', t.subscribeLoginUrl('x&y=1'), 'login.html?redirect=subscribe&plan=personal');
check('social sign-in on the way to a subscription', t.oauthStartUrl('https://api.electrisim.com', 'google', true),
    'https://api.electrisim.com/api/auth/google?redirect=subscribe');
check('plain social sign-in', t.oauthStartUrl('https://api.electrisim.com', 'linkedin', false),
    'https://api.electrisim.com/api/auth/linkedin');

// The pages use it.
const auth = js('loginsubscription/auth-handler.js');
check('no social sign-in address without the intent', /\/api\/auth\/(google|linkedin|microsoft)/.test(auth), false);
check('both forms start social sign-in through startOAuth', (auth.match(/\(\) => startOAuth\(provider/g) || []).length, 2);
check('newsletter box is not ticked in advance', /id="newsletter-opt-in"[^>]*checked/.test(auth), false);
const callback = js('pages/auth-callback.js'); // a classic script, so it repeats the two keys
check('callback reads the same keys', [t.INTENT_KEY, t.NEWSLETTER_KEY].map((k) => callback.includes("'" + k + "'")), [true, true]);
check('callback also takes the intent from the backend', callback.includes("urlParams.get('redirect') === 'subscribe'"), true);
const sub = js('loginsubscription/stripe-subscription.js');
const checkout = sub.slice(sub.indexOf('async function redirectToStripeCheckout('), sub.indexOf('// Function to redirect to Customer Portal'));
check('the checkout opens its tab before the first await', checkout.indexOf('openCheckoutTab()') > 0 &&
    checkout.indexOf('openCheckoutTab()') < checkout.indexOf('await '), true);
check('a failed checkout closes its empty tab', /if \(tab && !tab\.closed\) tab\.close\(\);/.test(checkout), true);
const win = sub.slice(sub.indexOf('const PLAN_CARDS'), sub.indexOf('// Listen for messages from the Stripe checkout'));
check('the window offers all three plans', (win.match(/plan: '(personal|company|academic)'/g) || []).length, 3);
check('the renewal terms stand under the plan buttons', /modal\.append\([^)]*plans, terms,/.test(win), true);
check('the checkout never sends anyone to a login page without the plan', /handleUnauthenticated\(\)/.test(checkout), false);
const login = js('pages/login.js');
check('a signed-in visitor goes on to the checkout', /localStorage\.getItem\('token'\)\) \{\s*continueToCheckout\(/.test(login), true);
check('an active subscription is checked before the checkout',
    login.indexOf('checkSubscriptionStatus({ freeTier: false })') < login.indexOf('await window.redirectToStripeCheckout(plan)'), true);

// The checks above read the files as text. Parse them too: one syntax error in these modules takes the
// subscribe window, the login page and every run behind the paywall down with it.
const os = require('os');
const { spawnSync } = require('child_process');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'subscribe-flow-'));
for (const [file, ext] of [['loginsubscription/stripe-subscription.js', 'mjs'], ['loginsubscription/auth-handler.js', 'mjs'],
    ['loginsubscription/subscribeIntent.js', 'mjs'], ['loginsubscription/newsletter.js', 'mjs'], ['loginsubscription/freeTier.js', 'mjs'],
    ['pages/login.js', 'mjs'], ['pages/auth-callback.js', 'cjs'], ['pages/success.js', 'cjs'], ['pages/cancel.js', 'cjs']]) {
    const copy = path.join(dir, path.basename(file, '.js') + '.' + ext);
    fs.writeFileSync(copy, js(file));
    const r = spawnSync(process.execPath, ['--check', copy], { encoding: 'utf8' });
    check(file + ' parses', r.status === 0 ? 'ok' : (r.stderr.match(/SyntaxError.*/) || [r.stderr])[0], 'ok');
}
fs.rmSync(dir, { recursive: true, force: true });

if (failed) {
    console.error(failed + ' subscribe flow check(s) failed');
    process.exit(1);
}
console.log('subscribe-flow: all checks passed');
