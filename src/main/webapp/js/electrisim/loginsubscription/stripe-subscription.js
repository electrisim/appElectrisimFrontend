import { devLog } from '../utils/devLog.js?v=ed0c28fbe4';
// stripe-subscription.js - Manages subscription-related functionality

import config from '../config/environment.js?v=99cfb3065e';
import { DIALOG_STYLES } from '../utils/dialogStyles.js?v=4b97fab69e';

const API_BASE_URL = config.apiBaseUrl;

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

// Function to handle unauthenticated users
function handleUnauthenticated() {
    devLog('User not authenticated. Showing login modal...');
    
    // Clear any existing tokens
    localStorage.removeItem('token');
    localStorage.removeItem('jwt');
    localStorage.removeItem('authToken');
    sessionStorage.removeItem('token');
    sessionStorage.removeItem('jwt');
    
    // Redirect to login page
    window.location.href = 'login.html';
}

// Function to check if user has an active subscription
async function checkSubscriptionStatus() {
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
    try {
        const token = getAuthToken();
        
        if (!token) {
            console.error('No authentication token found');
            return handleUnauthenticated();
        }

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
            return handleUnauthenticated();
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
        
        // Disable beforeunload handler to prevent "Leave page?" dialog when subscribing
        window.onbeforeunload = null;
        
        // Redirect to Stripe checkout
        window.location.href = data.url;
        
    } catch (error) {
        console.error('Error in redirectToStripeCheckout:', {
            message: error.message,
            stack: error.stack,
            apiUrl: `${API_BASE_URL}/stripe/create-checkout-session`
        });
        if (error.message.includes('Token expired')) {
            return handleUnauthenticated();
        }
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

// Function to show subscription modal
function showSubscriptionModal() {
    // Create modal overlay
    const overlay = document.createElement('div');
    Object.assign(overlay.style, DIALOG_STYLES.overlay);

    // Create modal content
    const modal = document.createElement('div');
    Object.assign(modal.style, DIALOG_STYLES.container);

    // Modal header
    const header = document.createElement('h2');
    Object.assign(header.style, DIALOG_STYLES.header);
    header.style.fontSize = '28px';
    header.style.marginBottom = '10px';
    header.textContent = 'Unlock Professional Simulations';
    
    // Subheader - open source message
    const subheader = document.createElement('p');
    Object.assign(subheader.style, {
        color: '#666',
        fontSize: '14px',
        margin: '0 0 20px 0',
        fontStyle: 'italic',
        textAlign: 'center'
    });
    subheader.innerHTML = '✨ Support open-source development while powering your projects';
    
    // Modal message
    const message = document.createElement('p');
    Object.assign(message.style, DIALOG_STYLES.info);
    message.style.fontSize = '15px';
    message.style.lineHeight = '1.6';
    message.textContent = 'Join hundreds of engineers using advanced power system simulations trusted worldwide.';
    
    // Price display with value proposition
    const priceInfo = document.createElement('div');
    Object.assign(priceInfo.style, {
        ...DIALOG_STYLES.resultItem,
        background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
        color: 'white',
        padding: '20px',
        borderRadius: '10px',
        textAlign: 'center',
        margin: '20px 0',
        boxShadow: '0 4px 15px rgba(102, 126, 234, 0.4)'
    });
    priceInfo.innerHTML = `
        <div style="font-size: 32px; font-weight: bold; margin-bottom: 5px;">$10<span style="font-size: 16px; font-weight: normal;">/month</span></div>
        <div style="font-size: 13px; opacity: 0.9;">Personal plan &middot; cancel anytime</div>
        <div style="font-size: 13px; opacity: 0.9; margin-top: 6px;">Company: $40 / user / month</div>
    `;
    
    // Features list
    const featuresList = document.createElement('ul');
    Object.assign(featuresList.style, {
        listStyle: 'none',
        padding: '0',
        margin: '20px 0',
        textAlign: 'left'
    });
    
    const features = [
        { text: 'Unlimited simulations', icon: '🚀' },
        { text: 'Advanced electrical system calculations', icon: '⚡' },
        { text: 'Priority email support', icon: '💬' },
        { text: 'Export professional reports', icon: '📊' },
        { text: 'Access to all grid models', icon: '🔌' },
        { text: 'Regular feature updates', icon: '🔄' }
    ];
    
    features.forEach(feature => {
        const li = document.createElement('li');
        Object.assign(li.style, {
            marginBottom: '12px',
            display: 'flex',
            alignItems: 'center',
            fontSize: '14px'
        });
        li.innerHTML = `
            <span style="
                background: #48d800;
                color: white;
                width: 24px;
                height: 24px;
                border-radius: 50%;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                margin-right: 12px;
                font-size: 12px;
                flex-shrink: 0;
            ">✓</span>
            <span style="color: #333;"><strong>${feature.icon}</strong> ${feature.text}</span>
        `;
        featuresList.appendChild(li);
    });
    
    // Subscribe button (Personal plan)
    const subscribeButton = document.createElement('button');
    Object.assign(subscribeButton.style, DIALOG_STYLES.button);
    subscribeButton.textContent = 'Subscribe Personal — $10/mo';

    // Company plan button (per-seat, $40/user/month)
    const companyButton = document.createElement('button');
    Object.assign(companyButton.style, { ...DIALOG_STYLES.button, marginTop: '10px' });
    companyButton.textContent = 'Get Company plan — $40/user/mo';

    const academicButton = document.createElement('button');
    Object.assign(academicButton.style, { ...DIALOG_STYLES.button, marginTop: '10px' });
    academicButton.textContent = 'Get Academic license — $40/institution/mo';
    
    // Cancel button
    const cancelButton = document.createElement('button');
    Object.assign(cancelButton.style, {
        ...DIALOG_STYLES.button,
        ...DIALOG_STYLES.buttonSecondary,
        marginTop: '10px'
    });
    cancelButton.textContent = 'Cancel';
    
    // Add event listeners
    subscribeButton.addEventListener('click', async () => {
        try {
            subscribeButton.disabled = true;
            subscribeButton.textContent = 'Processing...';
            await redirectToStripeCheckout('personal');
        } catch (error) {
            console.error('Subscription error:', error);
            const errorMsg = document.createElement('div');
            Object.assign(errorMsg.style, DIALOG_STYLES.error);
            errorMsg.textContent = 'An error occurred. Please try again.';
            modal.appendChild(errorMsg);
        } finally {
            subscribeButton.disabled = false;
            subscribeButton.textContent = 'Subscribe Personal — $10/mo';
        }
    });

    companyButton.addEventListener('click', async () => {
        try {
            companyButton.disabled = true;
            companyButton.textContent = 'Processing...';
            await redirectToStripeCheckout('company');
        } catch (error) {
            console.error('Company subscription error:', error);
            const errorMsg = document.createElement('div');
            Object.assign(errorMsg.style, DIALOG_STYLES.error);
            errorMsg.textContent = 'An error occurred. Please try again.';
            modal.appendChild(errorMsg);
        } finally {
            companyButton.disabled = false;
            companyButton.textContent = 'Get Company plan — $40/user/mo';
        }
    });

    academicButton.addEventListener('click', async () => {
        try {
            academicButton.disabled = true;
            academicButton.textContent = 'Processing...';
            await redirectToStripeCheckout('academic');
        } catch (error) {
            console.error('Academic subscription error:', error);
            const errorMsg = document.createElement('div');
            Object.assign(errorMsg.style, DIALOG_STYLES.error);
            errorMsg.textContent = 'An error occurred. Please try again.';
            modal.appendChild(errorMsg);
        } finally {
            academicButton.disabled = false;
            academicButton.textContent = 'Get Academic license — $40/institution/mo';
        }
    });
    
    cancelButton.addEventListener('click', () => {
        document.body.removeChild(overlay);
    });
    
    // Add hover effects
    [subscribeButton, cancelButton].forEach(button => {
        button.addEventListener('mouseover', () => {
            if (button === subscribeButton) {
                Object.assign(button.style, DIALOG_STYLES.buttonHover);
            } else {
                button.style.backgroundColor = '#f8f9fa';
            }
        });
        
        button.addEventListener('mouseout', () => {
            if (button === subscribeButton) {
                button.style.backgroundColor = DIALOG_STYLES.button.backgroundColor;
            } else {
                button.style.backgroundColor = DIALOG_STYLES.buttonSecondary.backgroundColor;
            }
        });
    });
    
    // Assemble modal
    modal.appendChild(header);
    modal.appendChild(subheader);
    modal.appendChild(message);
    modal.appendChild(priceInfo);
    modal.appendChild(featuresList);
    modal.appendChild(subscribeButton);
    modal.appendChild(companyButton);
    modal.appendChild(academicButton);
    modal.appendChild(createRenewalTerms());
    modal.appendChild(cancelButton);
    
    overlay.appendChild(modal);
    document.body.appendChild(overlay);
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
    async checkSubscriptionStatus() {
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
    
    showSubscriptionModal() {
        // Create modal overlay
        const overlay = document.createElement('div');
        Object.assign(overlay.style, DIALOG_STYLES.overlay);

        // Create modal content
        const modal = document.createElement('div');
        Object.assign(modal.style, DIALOG_STYLES.container);

        // Modal header
        const header = document.createElement('h2');
        Object.assign(header.style, DIALOG_STYLES.header);
        header.style.fontSize = '28px';
        header.style.marginBottom = '10px';
        header.textContent = 'Unlock Professional Simulations';
        
        // Subheader - open source message
        const subheader = document.createElement('p');
        Object.assign(subheader.style, {
            color: '#666',
            fontSize: '14px',
            margin: '0 0 20px 0',
            fontStyle: 'italic',
            textAlign: 'center'
        });
        subheader.innerHTML = '✨ Support open-source development while powering your projects';
        
        // Modal message
        const message = document.createElement('p');
        Object.assign(message.style, DIALOG_STYLES.info);
        message.style.fontSize = '15px';
        message.style.lineHeight = '1.6';
        message.textContent = 'Join hundreds of engineers using advanced power system simulations trusted worldwide.';
        
        // Price display with value proposition
        const priceInfo = document.createElement('div');
        Object.assign(priceInfo.style, {
            ...DIALOG_STYLES.resultItem,
            background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
            color: 'white',
            padding: '20px',
            borderRadius: '10px',
            textAlign: 'center',
            margin: '20px 0',
            boxShadow: '0 4px 15px rgba(102, 126, 234, 0.4)'
        });
        priceInfo.innerHTML = `
            <div style="font-size: 32px; font-weight: bold; margin-bottom: 5px;">$10<span style="font-size: 16px; font-weight: normal;">/month</span></div>
            <div style="font-size: 13px; opacity: 0.9;">Personal plan &middot; cancel anytime</div>
            <div style="font-size: 13px; opacity: 0.9; margin-top: 6px;">Company: $40 / user / month</div>
        `;
        
        // Features list
        const featuresList = document.createElement('ul');
        Object.assign(featuresList.style, {
            listStyle: 'none',
            padding: '0',
            margin: '20px 0',
            textAlign: 'left'
        });
        
        const features = [
            { text: 'Unlimited simulations', icon: '🚀' },
            { text: 'Advanced power flow calculations', icon: '⚡' },
            { text: 'Priority email support', icon: '💬' },
            { text: 'Export professional reports', icon: '📊' },
            { text: 'Access to all grid models', icon: '🔌' },
            { text: 'Regular feature updates', icon: '🔄' }
        ];
        
        features.forEach(feature => {
            const li = document.createElement('li');
            Object.assign(li.style, {
                marginBottom: '12px',
                display: 'flex',
                alignItems: 'center',
                fontSize: '14px'
            });
            li.innerHTML = `
                <span style="
                    background: #48d800;
                    color: white;
                    width: 24px;
                    height: 24px;
                    border-radius: 50%;
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    margin-right: 12px;
                    font-size: 12px;
                    flex-shrink: 0;
                ">✓</span>
                <span style="color: #333;"><strong>${feature.icon}</strong> ${feature.text}</span>
            `;
            featuresList.appendChild(li);
        });
        
        // Subscribe button (Personal plan)
        const subscribeButton = document.createElement('button');
        Object.assign(subscribeButton.style, DIALOG_STYLES.button);
        subscribeButton.textContent = 'Subscribe Personal — $10/mo';

        // Company plan button (per-seat, $40/user/month)
        const companyButton = document.createElement('button');
        Object.assign(companyButton.style, { ...DIALOG_STYLES.button, marginTop: '10px' });
        companyButton.textContent = 'Get Company plan — $40/user/mo';

        const academicButton = document.createElement('button');
        Object.assign(academicButton.style, { ...DIALOG_STYLES.button, marginTop: '10px' });
        academicButton.textContent = 'Get Academic license — $40/institution/mo';
        
        // Cancel button
        const cancelButton = document.createElement('button');
        Object.assign(cancelButton.style, {
            ...DIALOG_STYLES.button,
            ...DIALOG_STYLES.buttonSecondary,
            marginTop: '10px'
        });
        cancelButton.textContent = 'Cancel';
        
        // Add event listeners
        subscribeButton.addEventListener('click', async () => {
            try {
                subscribeButton.disabled = true;
                subscribeButton.textContent = 'Processing...';
                await redirectToStripeCheckout('personal');
            } catch (error) {
                console.error('Subscription error:', error);
                const errorMsg = document.createElement('div');
                Object.assign(errorMsg.style, DIALOG_STYLES.error);
                errorMsg.textContent = 'An error occurred. Please try again.';
                modal.appendChild(errorMsg);
            } finally {
                subscribeButton.disabled = false;
                subscribeButton.textContent = 'Subscribe Personal — $10/mo';
            }
        });

        companyButton.addEventListener('click', async () => {
            try {
                companyButton.disabled = true;
                companyButton.textContent = 'Processing...';
                await redirectToStripeCheckout('company');
            } catch (error) {
                console.error('Company subscription error:', error);
                const errorMsg = document.createElement('div');
                Object.assign(errorMsg.style, DIALOG_STYLES.error);
                errorMsg.textContent = 'An error occurred. Please try again.';
                modal.appendChild(errorMsg);
            } finally {
                companyButton.disabled = false;
                companyButton.textContent = 'Get Company plan — $40/user/mo';
            }
        });

        academicButton.addEventListener('click', async () => {
            try {
                academicButton.disabled = true;
                academicButton.textContent = 'Processing...';
                await redirectToStripeCheckout('academic');
            } catch (error) {
                console.error('Academic subscription error:', error);
                const errorMsg = document.createElement('div');
                Object.assign(errorMsg.style, DIALOG_STYLES.error);
                errorMsg.textContent = 'An error occurred. Please try again.';
                modal.appendChild(errorMsg);
            } finally {
                academicButton.disabled = false;
                academicButton.textContent = 'Get Academic license — $40/institution/mo';
            }
        });
        
        cancelButton.addEventListener('click', () => {
            document.body.removeChild(overlay);
        });
        
        // Add hover effects
        [subscribeButton, cancelButton].forEach(button => {
            button.addEventListener('mouseover', () => {
                if (button === subscribeButton) {
                    Object.assign(button.style, DIALOG_STYLES.buttonHover);
                } else {
                    button.style.backgroundColor = '#f8f9fa';
                }
            });
            
            button.addEventListener('mouseout', () => {
                if (button === subscribeButton) {
                    button.style.backgroundColor = DIALOG_STYLES.button.backgroundColor;
                } else {
                    button.style.backgroundColor = DIALOG_STYLES.buttonSecondary.backgroundColor;
                }
            });
        });
        
        // Assemble modal
        modal.appendChild(header);
        modal.appendChild(subheader);
        modal.appendChild(message);
        modal.appendChild(priceInfo);
        modal.appendChild(featuresList);
        modal.appendChild(subscribeButton);
        modal.appendChild(companyButton);
        modal.appendChild(academicButton);
        modal.appendChild(createRenewalTerms());
        modal.appendChild(cancelButton);
        
        overlay.appendChild(modal);
        document.body.appendChild(overlay);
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

// Make function globally available
window.checkSubscriptionStatus = async function() {
    try {
        const token = getAuthToken();
        
        if (!token) {
            console.error('No authentication token found');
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