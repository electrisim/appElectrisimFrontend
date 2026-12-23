import { devLog } from '../utils/devLog.js?v=d72973e05e';
// OpenDSSLoadFlowDialog.js - Dialog specifically for OpenDSS Load Flow parameters
import { Dialog } from '../Dialog.js?v=9e1ed5877d';
import { ensureSubscriptionFunctions } from '../ensureSubscriptionFunctions.js?v=99777c1f1a';

export class OpenDSSLoadFlowDialog extends Dialog {
    constructor(editorUi) {
        super('OpenDSS Load Flow Parameters', 'Calculate');
        
        // Use global App if editorUi is not valid
        this.ui = editorUi || window.App?.main?.editor?.editorUi;
        this.graph = this.ui?.editor?.graph;
        
        // OpenDSS specific parameters based on OpenDSS documentation
        // Reference: https://opendss.epri.com/PowerFlow.html
        this.parameters = [
            {
                id: 'frequency',
                label: 'Base Frequency',
                type: 'radio',
                options: [
                    { value: '50', label: '50 Hz', default: true },
                    { value: '60', label: '60 Hz' },
                    { value: '75', label: '75 Hz' }
                ]
            },
            {
                id: 'mode',
                label: 'Solution Mode',
                type: 'radio',
                options: [
                    { value: 'Snapshot', label: 'Snapshot (Single Solution)', default: true },
                    { value: 'Daily', label: 'Daily (24-hour simulation)' },
                    { value: 'Dutycycle', label: 'Dutycycle (Time-varying)' },
                    { value: 'Yearly', label: 'Yearly' },
                    { value: 'M1', label: 'M1 (Monte Carlo load variation)' },
                    { value: 'M2', label: 'M2 (Monte Carlo load variation)' },
                    { value: 'M3', label: 'M3 (Monte Carlo at a specified hour)' }
                ]
            },
            { id: 'monteCarloNumber', label: 'Monte Carlo Samples', type: 'number', value: '100' },
            {
                id: 'monteCarloRandom', label: 'Random Distribution', type: 'radio',
                options: [{ value: 'Uniform', label: 'Uniform', default: true }, { value: 'Gaussian', label: 'Gaussian' }]
            },
            { id: 'monteCarloHour', label: 'Hour (M3 only)', type: 'number', value: '0' },
            {
                id: 'algorithm',
                label: 'Solution Algorithm',
                type: 'radio',
                options: [
                    { value: 'Normal', label: 'Normal (Fast current injection)', default: true },
                    { value: 'Newton', label: 'Newton (Robust for difficult circuits)' }
                ]
            },
            {
                id: 'loadmodel',
                label: 'Load Model',
                type: 'radio',
                options: [
                    { value: 'Powerflow', label: 'Powerflow (Iterative with power injections)', default: true },
                    { value: 'Admittance', label: 'Admittance (Direct solution)' }
                ]
            },
            {
                id: 'maxIterations',
                label: 'Max Iterations',
                type: 'number',
                value: '100'
            },
            {
                id: 'tolerance',
                label: 'Convergence Tolerance',
                type: 'number',
                value: '0.0001'
            },
            {
                id: 'controlmode',
                label: 'Control Mode',
                type: 'radio',
                options: [
                    { value: 'Static', label: 'Static (No control actions)', default: true },
                    { value: 'Event', label: 'Event (Time-based controls)' },
                    { value: 'Time', label: 'Time (Continuous controls)' }
                ]
            },
            {
                id: 'exportCommands',
                label: 'Export OpenDSS Commands (download .txt file)',
                type: 'checkbox',
                value: false
            }
        ];
    }

    getDescription() {
        return '<strong>Configure OpenDSS load flow calculation parameters</strong><br>OpenDSS provides robust power flow analysis with advanced control capabilities. ' +
            'For <strong>InvControl</strong> (Volt-VAR, Volt-Watt, Watt-PF, Watt-VAR) on Storage or PVSystem, set the element → Inverter Control tab and use <strong>Control Mode = Time</strong> (auto-enabled when InvControl is detected). ' +
            'See the <a href="https://electrisim.com/documentation.html#load-flow" target="_blank" rel="noopener noreferrer">Electrisim documentation</a>.';
    }

    show(callback) {
        devLog('OpenDSSLoadFlowDialog.show() called');
        super.show(async (values) => {
            devLog('OpenDSSLoadFlowDialog Calculate button clicked, values:', values);
            
            // Check subscription status before proceeding
            try {
                devLog('OpenDSSLoadFlowDialog: Starting subscription check...');
                const hasSubscription = await this.checkSubscriptionStatus();
                devLog('OpenDSSLoadFlowDialog: Subscription check result:', hasSubscription);
                
                if (!hasSubscription) {
                    devLog('OpenDSSLoadFlowDialog: No subscription, showing modal...');
                    // Close the dialog first
                    if (this.modalOverlay && this.modalOverlay.parentNode) {
                        document.body.removeChild(this.modalOverlay);
                    }
                    
                    // Show subscription modal if no active subscription
                    if (window.showSubscriptionModal) {
                        devLog('OpenDSSLoadFlowDialog: Calling showSubscriptionModal');
                        window.showSubscriptionModal();
                    } else {
                        console.error('OpenDSSLoadFlowDialog: Subscription modal not available');
                        alert('A subscription is required to use the OpenDSS Load Flow calculation feature.');
                    }
                    return;
                }
                
                devLog('OpenDSSLoadFlowDialog: Subscription check passed, proceeding with calculation...');
                
                // Convert object to array format expected by loadflowOpenDss.js
                // The callback accepts the legacy fields followed by Monte Carlo settings.
                const valuesArray = [
                    values.frequency || '50',
                    values.mode || 'Snapshot',
                    values.algorithm || 'Normal',
                    values.loadmodel || 'Powerflow',
                    values.maxIterations || '100',
                    values.tolerance || '0.0001',
                    values.controlmode || 'Static',
                    values.exportCommands || false,
                    values.monteCarloNumber || '100',
                    values.monteCarloRandom || 'Uniform',
                    values.monteCarloHour || '0'
                ];
                
                devLog('OpenDSSLoadFlowDialog: Calling callback with values array:', valuesArray);
                
                if (callback) {
                    callback(valuesArray);
                }
            } catch (error) {
                console.error('OpenDSSLoadFlowDialog: Error checking subscription status:', {
                    message: error.message,
                    stack: error.stack,
                    timestamp: new Date().toISOString()
                });

                // Provide more helpful error messages based on error type
                if (error.message && error.message.includes('Token expired')) {
                    alert('Your session has expired. Please log in again.');
                    // Redirect to login if possible
                    if (window.location.href.includes('app.electrisim.com')) {
                        window.location.href = '/login.html';
                    }
                } else if (error.message && error.message.includes('NetworkError')) {
                    alert('Network connection error. Please check your internet connection and try again.');
                } else if (error.message && error.message.includes('Failed to fetch')) {
                    alert('Unable to connect to the server. Please check your internet connection and try again.');
                } else {
                    alert('Unable to verify subscription status. Please try again. If the issue persists, contact support.');
                }
            }
        });
        this._updateMonteCarloVisibility();
        ['M1', 'M2', 'M3', 'Snapshot', 'Daily', 'Dutycycle', 'Yearly'].forEach(mode => {
            this.inputs.get(`mode_${mode}`)?.addEventListener('change', () => this._updateMonteCarloVisibility());
        });
    }

    _updateMonteCarloVisibility() {
        const mode = this.parameters.find(param => param.id === 'mode')?.options
            .find(option => this.inputs.get(`mode_${option.value}`)?.checked)?.value;
        const isMonteCarlo = ['M1', 'M2', 'M3'].includes(mode);
        ['monteCarloNumber', 'monteCarloRandom'].forEach(id => {
            const input = this.inputs.get(id) || this.inputs.get(`${id}_Uniform`);
            const group = input?.closest('div')?.parentElement;
            if (group) group.style.display = isMonteCarlo ? '' : 'none';
        });
        const hourGroup = this.inputs.get('monteCarloHour')?.closest('div')?.parentElement;
        if (hourGroup) hourGroup.style.display = mode === 'M3' ? '' : 'none';
    }

    // Function to check subscription status
    async checkSubscriptionStatus() {
        devLog('OpenDSSLoadFlowDialog.checkSubscriptionStatus() called');
        try {
            // First ensure subscription functions are available
            devLog('OpenDSSLoadFlowDialog: Ensuring subscription functions are available...');
            const functionsStatus = await ensureSubscriptionFunctions();
            devLog('OpenDSSLoadFlowDialog: Functions status:', functionsStatus);
            
            // Use the global subscription check function
            if (window.checkSubscriptionStatus) {
                devLog('OpenDSSLoadFlowDialog: Using window.checkSubscriptionStatus');
                const result = await window.checkSubscriptionStatus();
                devLog('OpenDSSLoadFlowDialog: window.checkSubscriptionStatus result:', result);
                return result;
            }
            
            // Fallback: check if subscription manager exists
            if (window.SubscriptionManager && window.SubscriptionManager.checkSubscriptionStatus) {
                devLog('OpenDSSLoadFlowDialog: Using SubscriptionManager.checkSubscriptionStatus');
                const result = await window.SubscriptionManager.checkSubscriptionStatus();
                devLog('OpenDSSLoadFlowDialog: SubscriptionManager result:', result);
                return result;
            }
            
            console.warn('OpenDSSLoadFlowDialog: No subscription check function available');
            return false;
        } catch (error) {
            console.error('OpenDSSLoadFlowDialog: Error in checkSubscriptionStatus:', error);
            // Re-throw so the show() catch block can handle it with specific error messages
            throw error;
        }
    }
}
