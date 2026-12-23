import { devLog } from '../utils/devLog.js?v=ed0c28fbe4';
// stripe-subscription.js - Manages subscription-related functionality

import config from '../config/environment.js?v=99cfb3065e';
import { DIALOG_STYLES } from '../utils/dialogStyles.js?v=4b97fab69e';
import { FREE_TIER_MAX_BUSES, checkFreeTier } from './freeTier.js?v=168d5e94f6';
import { subscribeLoginUrl } from './subscribeIntent.js?v=80fd3f44a5';

const API_BASE_URL = config.apiBaseUrl;

// Why the last check asked for a subscription ({ reason, busCount, maxBuses, at }), so the
// subscribe window that follows can say it. Cleared once the window has used it.
let lastBlockedRun = null;

// Free plan (freeTier.js): a network of up to FREE_TIER_MAX_BUSES buses runs without an account
// or a subscription. True when this run is free; otherwise remembers why it is not.
// options.freeTier === false: the study builds its own network and always needs a subscription.
function runIsFree(options) {
    const decision = checkFreeTier(options);
    if (decision.free) {
        devLog(`Free plan: ${decision.busCount} of ${decision.maxBuses} buses, no subscription needed`);
        lastBlockedRun = null;
        return true;
    }
    lastBlockedRun = { ...decision, at: Date.now() };
    return false;
}

// The reason recorded by the check just before the subscribe window opened (within a minute).
function takeLastBlockedRun() {
    const run = lastBlockedRun;
    lastBlockedRun = null;
    if (!run || Date.now() - run.at > 60000) return null;
    return run;
}

// Auto-renewal terms shown directly under the Subscribe buttons: the recurring charge,
// how to cancel, and what happens on cancellation must be visible before the click
// (California ARL, FTC ROSCA, EU Consumer Rights Directive Art. 8(2)).
function createRenewalTerms() {
    const terms = document.createElement('p');
    terms.className = 'electrisim-renewal-terms';
    Object.assign(terms.style, {
        fontSize: '12px',
        lineHeight: '1.5',
        color: '#4b5563',
        margin: '10px 0 0 0',
        textAlign: 'center'
    });
    terms.innerHTML =
        '<strong>Renews automatically every month</strong> at the price shown ' +
        '(Company: per seat) and your card is charged each month until you cancel. ' +
        'Cancel anytime in the Stripe billing portal; you keep access until the end ' +
        'of the month you paid for. See the ' +
        '<a href="https://electrisim.com/terms#billing" target="_blank" rel="noopener" ' +
        'style="color:#2f5bea;text-decoration:underline">Terms of Service</a>.';
    return terms;
}

// Function to get auth token from various storage options
function getAuthToken() {
    // Try different storage mechanisms
    const localToken = localStorage.getItem('token');
    const localJwt = localStorage.getItem('jwt');
    const localAuthToken = localStorage.getItem('authToken');
    const sessionToken = sessionStorage.getItem('token');
    const sessionJwt = sessionStorage.getItem('jwt');
    
    // Use the first available token
    const token = localToken || localJwt || localAuthToken || sessionToken || sessionJwt;
    
    if (!token) {
        devLog('No authentication token found');
        return null;
    }
    
    return token;
}

// Whether this page is the editor (and not the login or subscription page).
function inEditor() {
    return !!(window.App && (window.App._editorUi || window.App._instance || window.App.main));
}

// From the editor, login and checkout open in a new tab, so the diagram stays open and the study can
// be run again right after paying. Call it directly in the click handler: browsers block a tab that
// is opened later. Returns null outside the editor or when the browser blocks it; leaveTo() then
// uses this tab.
function openCheckoutTab() {
    if (!inEditor()) return null;
    try {
        return window.open('about:blank', '_blank');
    } catch (e) {
        return null;
    }
}

function leaveTo(url, tab) {
    const target = new URL(url, window.location.href).href;
    if (tab && !tab.closed) {
        tab.location.href = target;
        return;
    }
    // Disable beforeunload handler to prevent "Leave page?" dialog when subscribing
    window.onbeforeunload = null;
    window.location.href = target;
}

// Function to handle unauthenticated users.
// plan: the plan the visitor chose, when they were on their way to the checkout. The login page then
// continues to that checkout. tab: the tab opened for it (openCheckoutTab), or null for this one.
function handleUnauthenticated(plan, tab) {
    devLog('User not authenticated. Showing login modal...');
    
    // Clear any existing tokens
    localStorage.removeItem('token');
    localStorage.removeItem('jwt');
    localStorage.removeItem('authToken');
    sessionStorage.removeItem('token');
    sessionStorage.removeItem('jwt');
    
    if (plan) {
        leaveTo(subscribeLoginUrl(plan), tab);
        return;
    }

    // Redirect to login page
    window.location.href = 'login.html';
}

// Function to check if user has an active subscription (or this run is on the free plan)
async function checkSubscriptionStatus(options) {
    if (runIsFree(options)) return true;
    try {
        const token = getAuthToken();
        if (!token) {
            return handleUnauthenticated();
        }
        
        const response = await fetch(`${API_BASE_URL}/stripe/check-subscription`, {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            }
        });

        if (response.status === 401) {
            devLog('Token expired or invalid');
            throw new Error('Token expired');
        }

        if (!response.ok) {
            let errorData;
            try {
                errorData = await response.json();
            } catch (e) {
                errorData = { error: `HTTP ${response.status}: ${response.statusText}` };
            }
            console.error('Subscription check failed:', response.status, errorData);
            throw new Error(errorData.error || errorData.details || `Subscription check failed: ${response.status}`);
        }
        
        const data = await response.json();
        return data.hasActiveSubscription;
    } catch (error) {
        console.error('Error checking subscription status:', error);
        throw error;
    }
}

// Function to redirect to Stripe Checkout.
// Accepts either an explicit Stripe price ID, or a plan name
// ('personal' | 'company' | 'academic').
// Academic license bills the same Stripe price as Company, locked to quantity 1.
// For the Company plan, an initial seat quantity can be supplied via options.quantity
// (the customer can still adjust the seat count on the Stripe Checkout page).
async function redirectToStripeCheckout(priceIdOrPlan, options = {}) {
    let checkoutPlan = 'personal';
    const tab = openCheckoutTab(); // before the first await
    try {
        // When no explicit plan/price is passed (e.g. the post-login redirect from
        // a marketing CTA), derive the plan from the URL (?plan=) or a stored
        // selection so a Company CTA still starts a Company checkout.
        if (!priceIdOrPlan) {
            let urlPlan = null;
            try {
                urlPlan = new URLSearchParams(window.location.search).get('plan');
            } catch (e) { /* ignore */ }
            let storedPlan = null;
            try {
                storedPlan = localStorage.getItem('selectedPlan');
            } catch (e) { /* ignore */ }
            priceIdOrPlan = (urlPlan || storedPlan || 'personal').toLowerCase();
        }

        checkoutPlan = priceIdOrPlan === config.companyPriceId ? 'company' : priceIdOrPlan;

        const token = getAuthToken();
        
        if (!token) {
            console.error('No authentication token found');
            return handleUnauthenticated(checkoutPlan, tab);
        }

        // Resolve the requested plan to a concrete Stripe price ID.
        let priceId = priceIdOrPlan;
        let planName = 'personal';
        let isCompany = false;
        const normalizedPlan = String(priceIdOrPlan || 'personal').toLowerCase();
        if (!priceIdOrPlan || normalizedPlan === 'personal') {
            priceId = config.personalPriceId;
            planName = 'personal';
        } else if (normalizedPlan === 'company') {
            priceId = config.companyPriceId;
            planName = 'company';
            isCompany = true;
        } else if (normalizedPlan === 'academic' || normalizedPlan === 'university') {
            priceId = config.academicPriceId || config.companyPriceId;
            planName = 'academic';
        } else if (priceIdOrPlan === config.companyPriceId) {
            planName = 'company';
            isCompany = true;
        }

        const requestBody = { priceId, plan: planName };
        if (isCompany) {
            const quantity = parseInt(options.quantity, 10);
            requestBody.quantity = Number.isInteger(quantity) && quantity >= 1 ? quantity : 1;
        }

        devLog('Creating checkout session:', {
            priceId,
            isCompany,
            quantity: requestBody.quantity,
            apiUrl: `${API_BASE_URL}/stripe/create-checkout-session`
        });
        
        const response = await fetch(`${API_BASE_URL}/stripe/create-checkout-session`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify(requestBody),
        });

        if (response.status === 401) {
            console.error('Authentication failed:', {
                status: response.status,
                statusText: response.statusText
            });
            return handleUnauthenticated(checkoutPlan, tab);
        }

        if (!response.ok) {
            const errorData = await response.json().catch(e => ({ error: 'Failed to parse error response' }));
            console.error('Checkout session creation failed:', {
                status: response.status,
                statusText: response.statusText,
                errorData,
                headers: Object.fromEntries(response.headers.entries())
            });
            throw new Error(errorData.error || `Failed to create checkout session: ${response.status}`);
        }

        const data = await response.json();
        
        // Check if token was updated due to customer ID fix
        if (data.tokenUpdated && data.newToken) {
            devLog('✅ Token updated automatically during checkout (customer ID fix)');
            localStorage.setItem('token', data.newToken);
            
            // Update user data if available
            try {
                const payload = JSON.parse(atob(data.newToken.split('.')[1]));
                if (payload.email) {
                    const userData = {
                        id: payload.id,
                        email: payload.email,
                        stripeCustomerId: payload.stripeCustomerId
                    };
                    localStorage.setItem('user', JSON.stringify(userData));
                    devLog('✅ User data updated with new customer ID');
                }
            } catch (e) {
                console.warn('Could not parse new token:', e);
            }
        }
        
        if (!data.url) {
            console.error('Invalid response data:', data);
            throw new Error('No checkout URL received');
        }

        devLog('Redirecting to checkout URL:', data.url);
        
        // Redirect to Stripe checkout
        leaveTo(data.url, tab);
        
    } catch (error) {
        console.error('Error in redirectToStripeCheckout:', {
            message: error.message,
            stack: error.stack,
            apiUrl: `${API_BASE_URL}/stripe/create-checkout-session`
        });
        if (error.message.includes('Token expired')) {
            return handleUnauthenticated(checkoutPlan, tab);
        }
        if (tab && !tab.closed) tab.close();
        // Show error to user
        alert('Failed to start checkout process. Please try again or contact support if the issue persists.');
        throw error;
    }
}

// Function to redirect to Customer Portal for managing subscription
async function redirectToCustomerPortal() {
    try {
        // Get the JWT token
        const token = getAuthToken();
        
        if (!token) {
            console.error('No authentication token found');
            return handleUnauthenticated();
        }
        
        const response = await fetch(`${API_BASE_URL}/stripe/create-customer-portal-session`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            }
            // Remove credentials: 'include'
        });

        if (!response.ok) {
            const errorData = await response.json();
            console.error('Server error:', errorData);
            alert('Server error: ' + (errorData.error || 'Unknown error'));
            return;
        }

        const { url } = await response.json();
        
        if (!url) {
            console.error('No portal URL received');
            alert('Error: No customer portal URL received');
            return;
        }
        
        // Redirect to Stripe Customer Portal
        window.open(url, '_blank');
    } catch (error) {
        console.error('Error opening customer portal:', error);
        alert('Error opening customer portal. Please try again.');
    }
}

// Title and free-plan line of the subscribe window, from why the run was not free.
// run: { reason, busCount, maxBuses } from the last check, or null when the window was opened
// without one (for example from a Subscribe link).
function subscribeWindowText(run) {
    const max = FREE_TIER_MAX_BUSES;
    if (run && run.reason === 'network-size') {
        return {
            title: `Your network has ${run.busCount} buses`,
            notice: `The free plan runs every study on networks of up to ${max} buses. ` +
                'Subscribe to run this one, and networks of any size.'
        };
    }
    if (run && run.reason === 'study') {
        return {
            title: 'Unlock Professional Simulations',
            notice: 'This study builds its own plant network, so it needs a subscription. ' +
                `Every other study runs free on networks of up to ${max} buses.`
        };
    }
    return {
        title: 'Unlock Professional Simulations',
        notice: `Free plan: every study on networks of up to ${max} buses. Subscribe to run larger networks.`
    };
}

// The plans in the subscribe window. The first one is highlighted.
const PLAN_CARDS = [
    { plan: 'personal', name: 'Personal', price: '$10', unit: 'per month', who: 'For individual engineers' },
    { plan: 'company', name: 'Company', price: '$40', unit: 'per user per month', who: 'Commercial-use license, seats for your team' },
    { plan: 'academic', name: 'Academic', price: '$40', unit: 'per institution per month', who: 'One license for students, teaching and research' }
];

const SUBSCRIBE_WINDOW_CSS = `
.electrisim-subscribe { box-sizing: border-box; width: min(760px, 94vw) !important; max-width: 94vw !important; max-height: calc(100vh - 32px); overflow-y: auto; margin: 0 !important; padding: 26px 28px 22px !important; border-radius: 12px !important; position: relative; color: #1f2937; }
.electrisim-subscribe h2 { margin: 0 32px 10px; font-size: 24px; font-weight: 700; text-align: center; color: #111827; }
.electrisim-subscribe__close { position: absolute; top: 12px; right: 12px; width: 36px; height: 36px; border: 0; border-radius: 8px; background: transparent; color: #4b5563; font-size: 24px; line-height: 1; cursor: pointer; }
.electrisim-subscribe__close:hover { background: #f3f4f6; }
.electrisim-subscribe__plans { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin: 16px 0 0; }
.electrisim-subscribe__plan { display: flex; flex-direction: column; padding: 16px 14px 14px; border: 1px solid #d1d5db; border-radius: 10px; text-align: center; background: #fff; }
.electrisim-subscribe__plan.is-first { border: 2px solid #2f7d00; }
.electrisim-subscribe__name { font-size: 16px; font-weight: 700; }
.electrisim-subscribe__price { margin: 6px 0 0; font-size: 28px; font-weight: 700; line-height: 1.1; color: #111827; }
.electrisim-subscribe__unit { font-size: 13px; color: #4b5563; }
.electrisim-subscribe__who { flex: 1; margin: 8px 0 12px; font-size: 13px; line-height: 1.45; color: #4b5563; }
.electrisim-subscribe__plan button { width: 100%; padding: 11px 10px; border: 1px solid #2f7d00; border-radius: 8px; background: #fff; color: #2f7d00; font-size: 14px; font-weight: 700; cursor: pointer; }
.electrisim-subscribe__plan button:hover { background: #f0fdf4; }
.electrisim-subscribe__plan.is-first button { background: #2f7d00; color: #fff; }
.electrisim-subscribe__plan.is-first button:hover { background: #256300; }
.electrisim-subscribe button:disabled { opacity: .65; cursor: default; }
.electrisim-subscribe button:focus-visible, .electrisim-subscribe a:focus-visible { outline: 3px solid #93c5fd; outline-offset: 2px; }
.electrisim-subscribe__list { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px 18px; margin: 16px 0 0; padding: 0; list-style: none; font-size: 14px; line-height: 1.45; }
.electrisim-subscribe__list li { padding-left: 22px; position: relative; }
.electrisim-subscribe__list li::before { content: "✓"; position: absolute; left: 0; color: #2f7d00; font-weight: 700; }
.electrisim-subscribe__foot { margin: 12px 0 0; font-size: 13px; text-align: center; color: #4b5563; }
.electrisim-subscribe__foot a { color: #2f5bea; }
@media (max-width: 640px) {
    .electrisim-subscribe { padding: 22px 16px 18px !important; }
    .electrisim-subscribe__plans, .electrisim-subscribe__list { grid-template-columns: 1fr; }
}`;

// Function to show subscription modal.
// options.run: why the run was not free (see subscribeWindowText); by default the reason
// recorded by the check that just ran.
function showSubscriptionModal(options = {}) {
    const text = subscribeWindowText(options.run || takeLastBlockedRun());
    const previousFocus = document.activeElement;

    if (!document.getElementById('electrisim-subscribe-css')) {
        const css = document.createElement('style');
        css.id = 'electrisim-subscribe-css';
        css.textContent = SUBSCRIBE_WINDOW_CSS;
        document.head.appendChild(css);
    }

    const overlay = document.createElement('div');
    Object.assign(overlay.style, DIALOG_STYLES.overlay);

    const modal = document.createElement('div');
    Object.assign(modal.style, DIALOG_STYLES.container);
    modal.className = 'electrisim-subscribe';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'electrisim-subscribe-title');

    const closeButton = document.createElement('button');
    closeButton.type = 'button';
    closeButton.className = 'electrisim-subscribe__close';
    closeButton.setAttribute('aria-label', 'Close');
    closeButton.textContent = '\u00d7';

    const header = document.createElement('h2');
    header.id = 'electrisim-subscribe-title';
    header.textContent = text.title;

    // What the free plan covers, and why this run needs a subscription. Also says what happens next
    // once the checkout is open in the other tab.
    const freePlanNotice = document.createElement('p');
    freePlanNotice.className = 'electrisim-free-plan-notice';
    freePlanNotice.setAttribute('role', 'status');
    Object.assign(freePlanNotice.style, {
        background: '#ecfdf5',
        border: '1px solid #a7f3d0',
        color: '#065f46',
        borderRadius: '8px',
        padding: '10px 14px',
        fontSize: '14px',
        lineHeight: '1.5',
        margin: '0',
        textAlign: 'center'
    });
    freePlanNotice.textContent = text.notice;

    let onFocus = null;
    function close() {
        document.removeEventListener('keydown', onKey, true);
        if (onFocus) window.removeEventListener('focus', onFocus);
        overlay.remove();
        if (previousFocus && previousFocus.focus) previousFocus.focus();
    }
    function onKey(e) {
        // The editor listens to the keyboard too: keep Escape and typing out of the diagram.
        if (e.key === 'Escape') {
            e.stopPropagation();
            close();
        }
    }

    // Back from the other tab: if the subscription is active now, say so.
    function watchForSubscription() {
        if (onFocus) return;
        onFocus = async () => {
            if (!getAuthToken()) return;
            try {
                if (await window.checkSubscriptionStatus({ freeTier: false })) {
                    header.textContent = 'You are subscribed';
                    freePlanNotice.textContent = 'Close this window and run the study again. Your diagram is as you left it.';
                    plans.remove();
                    terms.remove();
                }
            } catch (e) { /* not signed in yet, or offline: the plans stay */ }
        };
        window.addEventListener('focus', onFocus);
    }

    const plans = document.createElement('div');
    plans.className = 'electrisim-subscribe__plans';
    PLAN_CARDS.forEach((card, i) => {
        const el = document.createElement('div');
        el.className = 'electrisim-subscribe__plan' + (i === 0 ? ' is-first' : '');
        el.innerHTML = `
            <span class="electrisim-subscribe__name">${card.name}</span>
            <span class="electrisim-subscribe__price">${card.price}</span>
            <span class="electrisim-subscribe__unit">${card.unit}</span>
            <span class="electrisim-subscribe__who">${card.who}</span>`;
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.plan = card.plan;
        const label = `Choose ${card.name}`;
        button.textContent = label;
        button.addEventListener('click', async () => {
            const buttons = plans.querySelectorAll('button');
            buttons.forEach((b) => { b.disabled = true; });
            button.textContent = 'Opening checkout\u2026';
            try {
                await redirectToStripeCheckout(card.plan);
                if (inEditor()) {
                    freePlanNotice.textContent = 'Continue in the new tab. Your diagram stays open here: ' +
                        'come back when you are done and run the study again.';
                    watchForSubscription();
                }
            } catch (error) {
                console.error('Subscription error:', error);
                freePlanNotice.textContent = 'The checkout did not open and you have not been charged. Please try again, or write to electrisim@electrisim.com.';
            } finally {
                buttons.forEach((b) => { b.disabled = false; });
                button.textContent = label;
            }
        });
        el.appendChild(button);
        plans.appendChild(el);
    });

    const featuresList = document.createElement('ul');
    featuresList.className = 'electrisim-subscribe__list';
    [
        'Every study on networks of any size',
        'pandapower, OpenDSS and ANDES in one plan',
        'PDF engineering reports and result export',
        'Priority email support',
        'Cancel anytime, 30-day refund policy',
        'Your subscription funds the open-source project'
    ].forEach((feature) => {
        const li = document.createElement('li');
        li.textContent = feature;
        featuresList.appendChild(li);
    });

    const terms = createRenewalTerms();

    const foot = document.createElement('p');
    foot.className = 'electrisim-subscribe__foot';
    foot.innerHTML = 'Questions, or not sure which plan fits? ' +
        '<a href="mailto:electrisim@electrisim.com">electrisim@electrisim.com</a>';

    closeButton.addEventListener('click', close);
    document.addEventListener('keydown', onKey, true);

    modal.append(closeButton, header, freePlanNotice, plans, terms, featuresList, foot);
    overlay.appendChild(modal);
    document.body.appendChild(overlay);
    plans.querySelector('button').focus();
}

// Listen for messages from the Stripe checkout callback pages
window.addEventListener('message', function(event) {
    if (event.data && event.data.type) {
        switch(event.data.type) {
            case 'subscription_success':
                try {
                    // Show success message
                    alert('Your subscription has been successfully activated!');
                    
                    // Attempt to refresh with error handling
                    checkSubscriptionStatus()
                        .then(status => {
                            if (status) {
                                window.location.reload();
                            } else {
                                throw new Error('Unable to verify subscription status');
                            }
                        })
                        .catch(error => {
                            console.error('Error verifying subscription:', error);
                            if (error.message && error.message.includes('Token expired')) {
                                alert('Subscription activated! Your session has expired. Please log in again to continue.');
                                // Redirect to login
                                if (window.location.href.includes('app.electrisim.com')) {
                                    window.location.href = '/login.html';
                                }
                            } else {
                                alert('Subscription activated but unable to refresh status. Please try refreshing the page manually.');
                            }
                        });
                } catch (error) {
                    console.error('Error handling subscription success:', error);
                    alert('Subscription successful but encountered an error. Please refresh the page.');
                }
                break;
            case 'subscription_canceled':
                devLog('Subscription process was canceled');
                break;
        }
    }
});

const SubscriptionManager = {
    async checkSubscriptionStatus(options) {
        if (runIsFree(options)) return true;
        try {
            const token = getAuthToken();
            
            if (!token) {
                console.error('No authentication token found');
                throw new Error('No authentication token found');
            }
            
            const response = await fetch(`${API_BASE_URL}/stripe/check-subscription`, {
                method: 'GET',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                }
            });

            // Handle non-OK responses with better error details
            if (!response.ok) {
                let errorData;
                try {
                    errorData = await response.json();
                } catch (e) {
                    errorData = { error: `HTTP ${response.status}: ${response.statusText}` };
                }

                console.error('Subscription check failed:', {
                    status: response.status,
                    statusText: response.statusText,
                    error: errorData.error || errorData.message,
                    details: errorData.details,
                    apiUrl: `${API_BASE_URL}/stripe/check-subscription`
                });

                // Throw specific error for 401 (token expired)
                if (response.status === 401) {
                    throw new Error('Token expired');
                }

                // Throw error for other failures
                throw new Error(errorData.error || errorData.details || `Subscription check failed: ${response.status}`);
            }

            const data = await response.json();

            // Ensure we have the expected response structure
            if (typeof data.hasActiveSubscription !== 'boolean') {
                console.warn('Unexpected response format from subscription check:', data);
                throw new Error('Invalid response format from server');
            }

            return data.hasActiveSubscription;
        } catch (error) {
            console.error('Error checking subscription status:', {
                message: error.message,
                stack: error.stack,
                apiUrl: `${API_BASE_URL}/stripe/check-subscription`
            });
            // Re-throw so dialog catch blocks can handle it
            throw error;
        }
    },
    
    // The same window as showSubscriptionModal(), which says what the free plan covers.
    showSubscriptionModal(options) {
        return showSubscriptionModal(options);
    }
    // ... other functions ...
};

// Make it globally available
window.SubscriptionManager = SubscriptionManager;

// Make functions available globally
window.subscriptionHandler = {
    checkSubscriptionStatus,
    redirectToStripeCheckout,
    showSubscriptionModal,
    redirectToCustomerPortal
};

// Make function globally available. Every study dialog calls this before it runs.
window.checkSubscriptionStatus = async function(options) {
    if (runIsFree(options)) return true;
    try {
        const token = getAuthToken();

        if (!token) {
            devLog('No authentication token found');
            return false;
        }
        
        const response = await fetch(`${API_BASE_URL}/stripe/check-subscription`, {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            }
        });

        // Handle non-OK responses with better error details
        if (!response.ok) {
            let errorData;
            try {
                errorData = await response.json();
            } catch (e) {
                errorData = { error: `HTTP ${response.status}: ${response.statusText}` };
            }

            console.error('Subscription check failed:', {
                status: response.status,
                statusText: response.statusText,
                error: errorData.error || errorData.message,
                details: errorData.details,
                apiUrl: `${API_BASE_URL}/stripe/check-subscription`
            });

            // If it's a 401, the token might be expired
            if (response.status === 401) {
                devLog('Token expired or invalid, redirecting to login');
                // Throw error so dialog can show appropriate message before redirect
                throw new Error('Token expired');
            }

            // Throw error for other failures so dialog catch blocks can handle them
            throw new Error(errorData.error || errorData.details || `Subscription check failed: ${response.status}`);
        }

        const data = await response.json();

        // Check if token was updated due to customer ID fix
        if (data.tokenUpdated && data.newToken) {
            devLog('✅ Token updated automatically due to customer ID fix');
            localStorage.setItem('token', data.newToken);
            
            // Update user data if available
            try {
                const payload = JSON.parse(atob(data.newToken.split('.')[1]));
                if (payload.email) {
                    const userData = {
                        id: payload.id,
                        email: payload.email,
                        stripeCustomerId: payload.stripeCustomerId
                    };
                    localStorage.setItem('user', JSON.stringify(userData));
                    devLog('✅ User data updated with new customer ID');
                }
            } catch (e) {
                console.warn('Could not parse new token:', e);
            }
        }

        // Ensure we have the expected response structure
        if (typeof data.hasActiveSubscription !== 'boolean') {
            console.warn('Unexpected response format from subscription check:', data);
            throw new Error('Invalid response format from server');
        }

        return data.hasActiveSubscription;
    } catch (error) {
        console.error('Error checking subscription status:', {
            message: error.message,
            stack: error.stack,
            apiUrl: `${API_BASE_URL}/stripe/check-subscription`
        });
        // Re-throw the error so dialog catch blocks can handle it with specific messages
        throw error;
    }
};

// Function to fix customer ID mismatch
async function fixCustomerIdMismatch() {
    try {
        const token = getAuthToken();
        if (!token) {
            console.error('No authentication token found');
            alert('Please log in first');
            return false;
        }

        devLog('🔧 Fixing customer ID mismatch...');

        const response = await fetch(`${API_BASE_URL}/stripe/fix-customer-id`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.error || 'Failed to fix customer ID');
        }

        const data = await response.json();
        devLog('✅ Customer ID fixed:', data);

        // Update stored token with the new one
        if (data.newToken) {
            localStorage.setItem('token', data.newToken);
            devLog('🔄 Updated authentication token');
        }

        // Update stored user data
        if (data.user) {
            localStorage.setItem('user', JSON.stringify(data.user));
            devLog('🔄 Updated user data');
        }

        alert('Customer ID fixed! You can now use Stripe subscriptions.');
        return true;

    } catch (error) {
        console.error('Error fixing customer ID:', error);
        alert('Failed to fix customer ID: ' + error.message);
        return false;
    }
}

// Function to update customer ID to existing test mode customer
async function updateCustomerIdToTest(testCustomerId) {
    try {
        const token = getAuthToken();
        if (!token) {
            console.error('No authentication token found');
            alert('Please log in first');
            return false;
        }

        devLog('🔄 Updating customer ID to test mode customer:', testCustomerId);

        const response = await fetch(`${API_BASE_URL}/stripe/update-customer-id`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({
                newCustomerId: testCustomerId
            })
        });

        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.error || 'Failed to update customer ID');
        }

        const data = await response.json();
        devLog('✅ Customer ID updated:', data);

        // Update stored token with the new one
        if (data.newToken) {
            localStorage.setItem('token', data.newToken);
            devLog('🔄 Updated authentication token');
        }

        // Update stored user data
        if (data.user) {
            localStorage.setItem('user', JSON.stringify(data.user));
            devLog('🔄 Updated user data');
        }

        alert(`Customer ID updated successfully!\nOld: ${data.oldCustomerId}\nNew: ${data.newCustomerId}`);
        return true;

    } catch (error) {
        console.error('Error updating customer ID:', error);
        alert('Failed to update customer ID: ' + error.message);
        return false;
    }
}

// Make other necessary functions global
window.showSubscriptionModal = showSubscriptionModal;
window.redirectToStripeCheckout = redirectToStripeCheckout;
window.fixCustomerIdMismatch = fixCustomerIdMismatch;
window.updateCustomerIdToTest = updateCustomerIdToTest;