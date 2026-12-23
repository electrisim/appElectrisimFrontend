// Script of auth-callback.html, moved out of an inline <script> so the web build's Content-Security-Policy
// (src/main/webapp/_headers) can run without 'unsafe-inline' for scripts. Loaded as a classic script.
        // Handle authentication callback
        (function() {
            const urlParams = new URLSearchParams(window.location.search);
            const token = urlParams.get('token');
            const error = urlParams.get('error');
            const statusElement = document.getElementById('status');
            const messageElement = document.getElementById('message');

            if (error) {
                statusElement.textContent = 'Authentication failed';
                messageElement.innerHTML = '<div class="error">Authentication failed. Please try again.</div>';
                setTimeout(() => {
                    const isDevelopment = window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost';
                    const loginUrl = isDevelopment 
                        ? '/src/main/webapp/login.html'  // Development path
                        : '/login.html';                 // Production path
                    window.location.href = loginUrl;
                }, 3000);
                return;
            }

            // Kept by auth-handler.js before the trip to Google, LinkedIn or Microsoft; read once.
            function takeFlag(key) {
                try {
                    const on = sessionStorage.getItem(key) === '1';
                    sessionStorage.removeItem(key);
                    return on;
                } catch (e) {
                    return false;
                }
            }
            const subscribing = takeFlag('electrisim_subscribe_intent') || urlParams.get('redirect') === 'subscribe';
            const newsletter = takeFlag('electrisim_newsletter_opt_in');

            if (token) {
                try {
                    // Store the token
                    localStorage.setItem('token', token);
                    
                    // Decode token to get user info (basic decode, not verification)
                    const payload = JSON.parse(atob(token.split('.')[1]));
                    
                    if (payload.email) {
                        localStorage.setItem('user', JSON.stringify({
                            id: payload.id,
                            email: payload.email,
                            stripeCustomerId: payload.stripeCustomerId
                        }));
                    }

                    if (newsletter && payload.email) {
                        import('../loginsubscription/newsletter.js?v=1627cf4310')
                            .then((m) => m.subscribeToNewsletter(payload.email))
                            .catch(() => {});
                    }

                    statusElement.textContent = 'Authentication successful!';
                    messageElement.innerHTML = subscribing
                        ? '<div class="success">Opening checkout...</div>'
                        : '<div class="success">Redirecting to application...</div>';
                    
                    // Dispatch login event
                    document.dispatchEvent(new CustomEvent('userLoggedIn', { 
                        detail: { 
                            user: {
                                id: payload.id,
                                email: payload.email,
                                stripeCustomerId: payload.stripeCustomerId
                            }
                        } 
                    }));

                    // Redirect to main application
                    setTimeout(() => {
                        // Use correct path based on environment
                        const isDevelopment = window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost';
                        const indexUrl = isDevelopment 
                            ? '/src/main/webapp/index.html'  // Development path
                            : '/index.html';                 // Production path
                        // Signed in on the way to a subscription: the login page opens the checkout
                        let plan = null;
                        try { plan = localStorage.getItem('selectedPlan'); } catch (e) { /* ignore */ }
                        window.location.href = subscribing
                            ? indexUrl.replace('index.html', 'login.html') + '?redirect=subscribe&plan=' + encodeURIComponent(plan || 'personal')
                            : indexUrl;
                    }, subscribing ? 800 : 2000);

                } catch (error) {
                    console.error('Error processing token:', error);
                    statusElement.textContent = 'Authentication failed';
                    messageElement.innerHTML = '<div class="error">Invalid authentication token. Please try again.</div>';
                    setTimeout(() => {
                        const isDevelopment = window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost';
                        const loginUrl = isDevelopment 
                            ? '/src/main/webapp/login.html'  // Development path
                            : '/login.html';                 // Production path
                        window.location.href = loginUrl;
                    }, 3000);
                }
            } else {
                statusElement.textContent = 'No authentication token received';
                messageElement.innerHTML = '<div class="error">No authentication token received. Please try again.</div>';
                setTimeout(() => {
                    const isDevelopment = window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost';
                    const loginUrl = isDevelopment 
                        ? '/src/main/webapp/login.html'  // Development path
                        : '/login.html';                 // Production path
                    window.location.href = loginUrl;
                }, 3000);
            }
        })();
