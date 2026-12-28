// Script of forgot-password.html, moved out of an inline <script> so the web build's Content-Security-Policy
// (src/main/webapp/_headers) can run without 'unsafe-inline' for scripts. Loaded as a module; imports are relative to this file.
        import config from '../config/environment.js?v=d8318d17a9';

        document.getElementById('forgotPasswordForm').addEventListener('submit', async (e) => {
            e.preventDefault();
            
            const email = document.getElementById('email').value;
            const messageDiv = document.getElementById('message');
            const errorDiv = document.getElementById('error');
            const submitButton = e.target.querySelector('button');
            
            // Clear previous messages
            messageDiv.style.display = 'none';
            errorDiv.style.display = 'none';
            
            // Disable button and show loading state
            submitButton.disabled = true;
            submitButton.textContent = 'Sending...';
            
            try {
                const response = await fetch(`${config.apiBaseUrl}/password-reset/forgot-password`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({ email })
                });
                
                const data = await response.json();
                
                if (response.ok) {
                    messageDiv.textContent = data.message || 'Password reset link has been sent to your email.';
                    messageDiv.style.display = 'block';
                    e.target.reset();
                } else {
                    throw new Error(data.error || 'Failed to send reset link');
                }
            } catch (error) {
                errorDiv.textContent = error.message;
                errorDiv.style.display = 'block';
            } finally {
                submitButton.disabled = false;
                submitButton.textContent = 'Send Reset Link';
            }
        });
