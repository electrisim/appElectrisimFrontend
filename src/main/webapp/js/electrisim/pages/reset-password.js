// Script of reset-password.html, moved out of an inline <script> so the web build's Content-Security-Policy
// (src/main/webapp/_headers) can run without 'unsafe-inline' for scripts. Loaded as a module; imports are relative to this file.
        import config from '../config/environment.js?v=99cfb3065e';

        document.getElementById('resetPasswordForm').addEventListener('submit', async (e) => {
            e.preventDefault();
            
            const password = document.getElementById('password').value;
            const confirmPassword = document.getElementById('confirmPassword').value;
            const messageDiv = document.getElementById('message');
            const errorDiv = document.getElementById('error');
            const submitButton = e.target.querySelector('button');
            
            // Clear previous messages
            messageDiv.style.display = 'none';
            errorDiv.style.display = 'none';
            
            // Validate passwords match
            if (password !== confirmPassword) {
                errorDiv.textContent = 'Passwords do not match';
                errorDiv.style.display = 'block';
                return;
            }
            
            // Get token from URL
            const urlParams = new URLSearchParams(window.location.search);
            const token = urlParams.get('token');
            
            if (!token) {
                errorDiv.textContent = 'Invalid or missing reset token';
                errorDiv.style.display = 'block';
                return;
            }
            
            // Disable button and show loading state
            submitButton.disabled = true;
            submitButton.textContent = 'Resetting...';
            
            try {
                const response = await fetch(`${config.apiBaseUrl}/password-reset/reset-password`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({ 
                        token,
                        newPassword: password
                    })
                });
                
                const data = await response.json();
                
                if (response.ok) {
                    messageDiv.textContent = data.message || 'Password has been reset successfully.';
                    messageDiv.style.display = 'block';
                    e.target.reset();
                    
                    // Redirect to login page after 3 seconds
                    setTimeout(() => {
                        window.location.href = 'login.html';
                    }, 3000);
                } else {
                    throw new Error(data.error || 'Failed to reset password');
                }
            } catch (error) {
                errorDiv.textContent = error.message;
                errorDiv.style.display = 'block';
            } finally {
                submitButton.disabled = false;
                submitButton.textContent = 'Reset Password';
            }
        });
