// tabKeyboard.js - The tabs of the element and study dialogs are plain <div>s. This makes them
// reachable with the keyboard (Tab, arrow keys, Enter, Space) and known to screen readers as tabs.

const TABS = 'div[data-tab], span[data-tab], div[data-tab-id], span[data-tab-id]';

/** Select a tab and say so. The dialogs show the selection with colours only. */
function markSelected(tab) {
    [...(tab.parentElement?.children || [])].forEach((other) => {
        if (other.getAttribute('role') === 'tab') other.setAttribute('aria-selected', String(other === tab));
    });
}

export function makeTabsReachable(root) {
    root.querySelectorAll(TABS).forEach((tab) => {
        // Panels carry data-tab as well; a tab is what can be clicked and has no controls inside
        if (tab.hasAttribute('role') || getComputedStyle(tab).cursor !== 'pointer' || tab.querySelector('input, select, button')) return;
        tab.setAttribute('role', 'tab');
        tab.setAttribute('tabindex', '0');
        tab.parentElement?.setAttribute('role', 'tablist');
        const weight = parseInt(getComputedStyle(tab).fontWeight, 10) || 400;
        tab.setAttribute('aria-selected', String(weight >= 600));
        tab.addEventListener('click', () => markSelected(tab));
        tab.addEventListener('keydown', (event) => {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                event.stopPropagation();
                tab.click();
                return;
            }
            const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
            if (!step) return;
            const all = [...tab.parentElement.children].filter((t) => t.getAttribute('role') === 'tab' && t.offsetParent);
            event.preventDefault();
            event.stopPropagation();
            all[(all.indexOf(tab) + step + all.length) % all.length]?.focus();
        });
    });
}

/** Watches for dialogs: they are added to the body as a whole. */
export function installTabKeyboard() {
    if (window.__electrisimTabKeyboard) return;
    window.__electrisimTabKeyboard = new MutationObserver((records) => {
        for (const record of records) {
            for (const node of record.addedNodes) {
                if (node.nodeType !== 1 || node.tagName === 'SCRIPT') continue;
                // after the dialog has finished building itself
                setTimeout(() => { if (node.isConnected) makeTabsReachable(node); }, 60);
            }
        }
    });
    window.__electrisimTabKeyboard.observe(document.body, { childList: true });
}
