// Script of login.html, moved out of an inline <script> so the web build's Content-Security-Policy
// (src/main/webapp/_headers) can run without 'unsafe-inline' for scripts. Loaded as a module; imports are relative to this file.
        // Add these scripts in order with type="module"
        import { authHandler } from '../loginsubscription/auth-handler.js?v=368b1207b3';
        import maintenanceMode from '../loginsubscription/maintenance-mode.js?v=9715c7b2c3';
        import config from '../config/environment.js?v=99cfb3065e';
        import { hasSubscribeIntent, normalizePlan, planLabel } from '../loginsubscription/subscribeIntent.js?v=0a7436e81e';
        
        // Create fallback redirectToStripeCheckout FIRST (before trying to load stripe-subscription)
        // This ensures the function is always available even if the module fails to load
        if (typeof window.redirectToStripeCheckout !== 'function') {
            console.log('Setting up fallback redirectToStripeCheckout function');
            window.redirectToStripeCheckout = async function() {
                const token = localStorage.getItem('token');
                if (!token) {
                    console.error('No token for checkout');
                    alert('Please log in to continue.');
                    return;
                }
                
                const apiUrl = config.apiBaseUrl;

                // Select plan from the URL (?plan=personal|company|academic), falling back to
                // a stored selection (set on page load) so it survives OAuth round-trips.
                let storedPlan = null;
                try { storedPlan = localStorage.getItem('selectedPlan'); } catch (e) { /* ignore */ }
                const plan = (new URLSearchParams(window.location.search).get('plan') || storedPlan || 'personal').toLowerCase();
                const isCompany = plan === 'company';
                const isAcademic = plan === 'academic' || plan === 'university';
                const priceId = (isCompany || isAcademic)
                    ? (isAcademic ? (config.academicPriceId || config.companyPriceId) : config.companyPriceId)
                    : config.personalPriceId;

                const checkoutBody = { priceId, plan: isAcademic ? 'academic' : (isCompany ? 'company' : 'personal') };
                if (isCompany) {
                    checkoutBody.quantity = 1;
                }

                console.log('Fallback checkout: Creating session...', { apiUrl, priceId, plan });
                
                try {
                    const response = await fetch(`${apiUrl}/stripe/create-checkout-session`, {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            'Authorization': `Bearer ${token}`
                        },
                        body: JSON.stringify(checkoutBody)
                    });
                    
                    if (!response.ok) {
                        const errorText = await response.text();
                        console.error('Checkout API error:', response.status, errorText);
                        throw new Error(`Checkout failed: ${response.status}`);
                    }
                    
                    const data = await response.json();
                    console.log('Checkout session created:', data);
                    
                    if (data.url) {
                        window.location.href = data.url;
                    } else {
                        throw new Error('No checkout URL received');
                    }
                } catch (error) {
                    console.error('Fallback checkout error:', error);
                    alert('Failed to start checkout. Please try again or contact support.');
                }
            };
        }
        
        // Try to load stripe-subscription module (it may override our fallback with a better version)
        import('../loginsubscription/stripe-subscription.js?v=c15e297d0f')
            .then(() => console.log('stripe-subscription.js loaded'))
            .catch(e => console.warn('stripe-subscription.js failed to load, using fallback:', e.message));
        
        // Signed in and here to subscribe (from a Subscribe button, after logging in, or back from
        // Google, LinkedIn or Microsoft): go straight on to the checkout. Someone who already has a
        // subscription goes to the editor instead of paying twice.
        async function continueToCheckout(container, plan) {
            const editorUrl = config.isDevelopment ? '/src/main/webapp/index.html' : '/index.html';
            const label = planLabel(plan);
            container.innerHTML = `
                <h2>Opening checkout</h2>
                <p class="plan-note"><strong>${label.name} plan, ${label.price}.</strong> Taking you to the secure Stripe checkout&hellip;</p>`;
            try {
                await import('../loginsubscription/stripe-subscription.js?v=c15e297d0f');
            } catch (e) { /* the fallback above still opens the checkout */ }
            try {
                if (window.checkSubscriptionStatus && await window.checkSubscriptionStatus({ freeTier: false })) {
                    container.innerHTML = '<h2>You are subscribed</h2><p class="plan-note">Your subscription is active. Opening the editor&hellip;</p>';
                    setTimeout(() => { window.location.href = editorUrl; }, 1500);
                    return;
                }
            } catch (e) {
                if (String(e && e.message).includes('Token expired')) {
                    localStorage.removeItem('token');
                    authHandler.createLoginForm(container);
                    return;
                }
                console.warn('Subscription check failed, continuing to checkout:', e);
            }
            try {
                await window.redirectToStripeCheckout(plan);
            } catch (e) {
                container.innerHTML = `
                    <h2>Checkout did not open</h2>
                    <p class="plan-note">You have not been charged. Check your connection and
                    <a href="${window.location.pathname}${window.location.search}">try again</a>,
                    <a href="${editorUrl}">open the editor</a>, or write to
                    <a href="mailto:electrisim@electrisim.com">electrisim@electrisim.com</a>.</p>`;
            }
        }

        document.addEventListener('DOMContentLoaded', () => {
            console.log('=== login.html DOMContentLoaded ===');
            console.log('login.html version: 2025-01-31-v2'); // Version for cache debugging
            
            const authContainer = document.getElementById('auth-container');
            const params = new URLSearchParams(window.location.search);
            const redirect = params.get('redirect');
            const registered = params.get('registered');

            // Persist the chosen plan so it survives the OAuth redirect round-trip
            // (the provider callback won't carry our ?plan= param back).
            const planParam = params.get('plan');
            if (planParam) {
                try { localStorage.setItem('selectedPlan', planParam.toLowerCase()); } catch (e) { /* ignore */ }
            }
            
            console.log('URL params - redirect:', redirect, 'registered:', registered);
            
            if (hasSubscribeIntent(window.location.search) && localStorage.getItem('token')) {
                continueToCheckout(authContainer, normalizePlan(planParam));
                return;
            }

            // When coming from Subscribe CTA, show Register form so new users can sign up
            if (redirect === 'subscribe') {
                console.log('Showing Register form (redirect=subscribe)');
                authHandler.createRegisterForm(authContainer);
            } else {
                console.log('Showing Login form');
                authHandler.createLoginForm(authContainer);
            }
            
            // Show success message when user was just registered and redirected to login
            if (registered === '1' || registered === 'true') {
                const successMsg = document.createElement('div');
                successMsg.className = 'success-message';
                successMsg.style.marginBottom = '15px';
                // If user already has token (auto-logged in from registration), redirect to app
                if (localStorage.getItem('token')) {
                    successMsg.textContent = 'You have successfully registered! Redirecting...';
                    setTimeout(() => {
                        const baseUrl = config.isDevelopment
                            ? '/src/main/webapp/index.html'
                            : '/index.html';
                        window.location.href = baseUrl;
                    }, 1500);
                } else {
                    successMsg.textContent = 'You have successfully registered. You can now log in.';
                }
                authContainer.insertBefore(successMsg, authContainer.firstChild);
            }
            
            // If login successful, redirect to previous page or home
            document.addEventListener('userLoggedIn', async (e) => {
                // Show success message
                const successMsg = document.createElement('div');
                successMsg.className = 'success-message';
                authContainer.appendChild(successMsg);
                
                // Get redirect intent from query parameters
                const params = new URLSearchParams(window.location.search);
                const redirectIntent = params.get('redirect');
                
                // Handle special 'subscribe' intent - redirect to Stripe checkout
                if (redirectIntent === 'subscribe') {
                    successMsg.textContent = 'Login successful! Redirecting to checkout...';
                    setTimeout(async () => {
                        if (typeof window.redirectToStripeCheckout === 'function') {
                            await window.redirectToStripeCheckout();
                        } else {
                            // Fallback: redirect to index
                            console.warn('redirectToStripeCheckout not available');
                            const baseUrl = config.isDevelopment 
                                ? '/src/main/webapp/index.html' 
                                : '/index.html';
                            window.location.href = baseUrl;
                        }
                    }, 1000);
                    return;
                }
                
                // Normal redirect - use the redirect parameter as URL or default to index
                successMsg.textContent = 'Login successful! Redirecting...';
                const defaultRedirect = config.isDevelopment 
                    ? '/src/main/webapp/index.html' 
                    : '/index.html';
                const redirectUrl = redirectIntent || defaultRedirect;
                
                // Redirect after a short delay
                setTimeout(() => {
                    window.location.href = decodeURIComponent(redirectUrl);
                }, 1500);
            });

            // Handle error parameter
            const error = params.get('error');
            if (error) {
                const errorMsg = document.createElement('div');
                errorMsg.className = 'error-message';
                errorMsg.textContent = error === 'auth_failed' 
                    ? 'Authentication failed. Please try again.' 
                    : 'An error occurred. Please try again.';
                authContainer.appendChild(errorMsg);
            }
        });
