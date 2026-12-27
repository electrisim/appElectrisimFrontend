/**
 * Keeps "I want to subscribe" (and the chosen plan) alive on the way from a Subscribe button to
 * the Stripe checkout: through the login page, the registration form and the round trip to Google,
 * LinkedIn or Microsoft.
 *
 * The intent travels as ?redirect=subscribe&plan=... in the login page's URL. For a social sign-in
 * it goes to the backend as ?redirect=subscribe, which hands it back to auth-callback.html, and is
 * also kept in sessionStorage (this tab only) in case the provider drops it.
 *
 * No imports and no DOM access: checked by scripts/subscribe-flow.test.js.
 */

export const INTENT_KEY = 'electrisim_subscribe_intent';
export const NEWSLETTER_KEY = 'electrisim_newsletter_opt_in';

const PLANS = {
    personal: { name: 'Personal', price: '$10 per month' },
    company: { name: 'Company', price: '$40 per user per month' },
    academic: { name: 'Academic', price: '$40 per institution per month' }
};

/** 'personal', 'company' or 'academic' ('university' is the old name of the Academic license). */
export function normalizePlan(plan) {
    const p = String(plan || '').toLowerCase();
    if (p === 'university') return 'academic';
    return PLANS[p] ? p : 'personal';
}

/** { name, price } of a plan, for the text on the registration form. */
export function planLabel(plan) {
    return PLANS[normalizePlan(plan)];
}

/** Whether a page's query string (window.location.search) carries the intent to subscribe. */
export function hasSubscribeIntent(search) {
    return new URLSearchParams(search || '').get('redirect') === 'subscribe';
}

/** The login page, which continues to the checkout of this plan once the visitor is signed in. */
export function subscribeLoginUrl(plan, loginPage = 'login.html') {
    return `${loginPage}?redirect=subscribe&plan=${normalizePlan(plan)}`;
}

/** The backend address that starts a social sign-in; provider: 'google', 'linkedin' or 'microsoft'. */
export function oauthStartUrl(backendUrl, provider, subscribe) {
    return `${backendUrl}/api/auth/${provider}${subscribe ? '?redirect=subscribe' : ''}`;
}
