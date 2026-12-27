/**
 * Keyboard in the parameter and study dialogs: the first field has the focus when a dialog opens (it stayed on the
 * diagram, and what was typed went nowhere), and Ctrl+Enter is the OK button. Enter alone does nothing on purpose, see
 * preventAccidentalFormSubmit in dialogStyles.js. Escape closes the dialogs (closeOnEscape there).
 *
 * Dialog.js calls it for everything it shows and for the dialogs of the elements, which draw.io shows (showDialog).
 */

const TEXT = 'input:not([type]), input[type=text], input[type=number], input[type=email], input[type=password], input[type=url]';
/** Texts of the button that takes the values or starts the study. draw.io's own dialogs (.geBtn) handle their keys. */
const OK = /^(ok|apply|save|calculate|compute|simulate|analy[sz]e|(run|start|find|design|size)\b.*)$/i;

const visible = (el) => el.getClientRects().length > 0;

/** The last such button of the dialog: the one at the bottom. */
export function okButton(buttons) {
    return buttons.filter((b) => !b.disabled && !b.classList.contains('geBtn') && OK.test(b.textContent.replace(/^[^\p{L}]+/u, '').trim())).pop() || null;
}

/** @param {HTMLElement} content the dialog, or what is shown in it */
export function useDialogKeys(content) {
    const dialog = content?.closest?.('.geDialog') || content;
    if (!dialog || dialog.dataset.electrisimKeys) return;
    const ok = () => okButton([...dialog.querySelectorAll('button')].filter(visible));
    const button = ok();
    if (!button) return;
    dialog.dataset.electrisimKeys = '1';
    button.title ||= 'Ctrl+Enter';
    dialog.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter' || !(event.ctrlKey || event.metaKey)) return;
        const target = ok();
        if (!target) return;
        event.preventDefault();
        event.stopPropagation();
        // "change" of the field before the values are read
        event.target.blur?.();
        target.click();
    });
    // Not on phones and tablets: the keyboard on the screen would cover the dialog
    if (dialog.contains(document.activeElement) || window.matchMedia?.('(pointer: coarse)').matches) return;
    const field = [...dialog.querySelectorAll(TEXT)].find((el) => visible(el) && !el.disabled && !el.readOnly && !el.closest('.ag-root-wrapper'));
    if (!field) return;
    field.focus({ preventScroll: true });
    field.select?.();
}
