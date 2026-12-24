import { devLog } from './utils/devLog.js?v=d72973e05e';
// editorExtensions.js - Extends EditorUi with modern dialog implementations
import { LoadFlowDialog } from './dialogs/LoadFlowDialog.js?v=341b018a05';

// Wait for EditorUi to be ready
function waitForEditor(callback) {
    const hasEditor = (window.App && window.App.main && window.App.main.editor) ||
        (window.App && window.App._instance && window.App._instance.editor);
    if (typeof EditorUi === 'undefined' || !window.App || !hasEditor) {
        setTimeout(() => waitForEditor(callback), 100);
        return;
    }
    callback();
}

// Initialize our extensions
function initializeEditorExtensions() {
    try {
        // Override the showLoadFlowDialogPandaPower method with modern implementation
        EditorUi.prototype.showLoadFlowDialogPandaPower = function(title, okButtonText, callback) {
            // Check subscription status
            const hasSubscription = window.subscriptionHandler?.checkSubscriptionStatus();
            
            if (!hasSubscription) {
                // Show subscription modal if no active subscription
                window.subscriptionHandler?.showSubscriptionModal();
                return;
            }
            
            // Create and show the modern dialog
            const dialog = new LoadFlowDialog();
            dialog.show(callback);
        };

        devLog('Modern dialog extensions initialized successfully');
    } catch (error) {
        console.error('Error initializing editor extensions:', error);
    }
}

// Initialize when everything is ready
waitForEditor(initializeEditorExtensions); 