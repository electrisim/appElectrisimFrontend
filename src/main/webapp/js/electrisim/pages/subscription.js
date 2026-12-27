// Script of subscription.html, moved out of an inline <script> so the web build's Content-Security-Policy
// (src/main/webapp/_headers) can run without 'unsafe-inline' for scripts. Loaded as a module; imports are relative to this file.
        import { authHandler } from '../loginsubscription/auth-handler.js?v=1e4f156b63';
        import { subscriptionHandler } from '../loginsubscription/stripe-subscription.js?v=5f8028106b';
        
        // Check if user is logged in
        document.addEventListener('DOMContentLoaded', async function() {
            if (!localStorage.getItem('token')) {
                window.location.href = 'login.html';
                return;
            }
            
            // Check subscription status
            await checkSubscriptionStatus();
        });
        
        // Button actions (wired to the buttons at the end of this file)
        window.logout = () => {
            authHandler.logout();
            window.location.href = 'login.html';
        };
        
        // Start checkout for the selected plan ('personal' | 'company').
        // The Company plan is billed per-seat; the customer chooses the seat
        // count on the Stripe Checkout page (adjustable quantity).
        window.handleSubscriptionClick = async (plan) => {
            try {
                console.log('Starting subscription process for plan:', plan);
                await subscriptionHandler.redirectToStripeCheckout(plan);
            } catch (error) {
                console.error('Error in subscription process:', error);
                alert('An error occurred during the subscription process. Please try again.');
            }
        };
        
        window.manageSubscription = async () => {
            try {
                await subscriptionHandler.redirectToCustomerPortal();
            } catch (error) {
                console.error('Error accessing customer portal:', error);
                alert('Failed to access subscription management. Please try again.');
            }
        };
        
        // Function to check subscription status
        async function checkSubscriptionStatus() {
            try {
                const status = await subscriptionHandler.checkSubscriptionStatus();
                if (status && status.hasActiveSubscription) {
                    // Show manage subscription button
                    document.getElementById('manage-subscription').style.display = 'block';
                    
                    // Update subscription buttons
                    document.querySelectorAll('.subscription-card button').forEach(button => {
                        button.textContent = 'Current Plan';
                        button.classList.remove('btn-primary');
                        button.classList.add('btn-success');
                        button.disabled = true;
                    });
                } else {
                    // Hide manage subscription button if no active subscription
                    document.getElementById('manage-subscription').style.display = 'none';
                }
            } catch (error) {
                console.error('Error checking subscription:', error);
            }
        }

        // Listeners instead of inline onclick handlers, which the Content-Security-Policy blocks.
        document.getElementById('manage-subscription').addEventListener('click', () => window.manageSubscription());
        document.getElementById('logout-button').addEventListener('click', () => window.logout());
        document.querySelectorAll('button[data-plan]').forEach((button) => {
            button.addEventListener('click', () => window.handleSubscriptionClick(button.dataset.plan));
        });
