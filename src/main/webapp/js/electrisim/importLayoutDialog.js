/**
 * "How should the diagram be drawn?" - asked when an imported file does not bring a drawing of its own.
 * supportingFunctions.js calls it and takes the answer: 'rows', 'vertical' (coordinates), 'radial' or null (cancelled).
 */
import { escapeHtml } from './utils/htmlEscape.js?v=82651b2fd5';

/** The choices for a network, the most suitable one first. */
export function layoutChoices({ busbars, coordinates, computed }) {
    const rows = { value: 'rows', name: 'Rows from the grid downwards', text: 'A single line diagram: sources above their busbar, loads below it, no lines on top of each other.' };
    const radial = { value: 'radial', name: 'Feeders in columns', text: 'For radial networks such as wind farms: one busbar below the other along every feeder. Long and narrow.' };
    const map = computed
        ? { value: 'vertical', name: 'Like a map', text: `Neighbouring busbars close together. For large networks: ${busbars} busbars in rows get very wide.` }
        : { value: 'vertical', name: 'Coordinates of the file', text: 'Every busbar where the file has it, for example a schematic or a map.' };
    const all = [rows, radial];
    if (coordinates) all.splice(computed || busbars > 250 ? 0 : 1, 0, map);
    return all;
}

const STYLE = `
.esim-layout{border:0;border-radius:14px;padding:22px 24px;width:480px;max-width:calc(100vw - 32px);box-sizing:border-box;box-shadow:0 20px 60px rgba(15,23,42,.35);color:#1e293b;font:14px/1.45 system-ui,-apple-system,Segoe UI,sans-serif}
.esim-layout::backdrop{background:rgba(15,23,42,.4)}
.esim-layout h2{margin:0 0 14px;font-size:18px}
.esim-layout button[data-layout]:not(.cancel){display:block;width:100%;text-align:left;margin:0 0 10px;padding:12px 14px;border:1px solid #cbd5e1;border-radius:10px;background:#fff;color:inherit;font:inherit;cursor:pointer}
.esim-layout button[data-layout]:not(.cancel):hover,.esim-layout button[data-layout]:not(.cancel):focus-visible{border-color:#2563eb;background:#f8fafc;outline:none;box-shadow:0 0 0 2px rgba(37,99,235,.25)}
.esim-layout b{display:block}
.esim-layout .fits{float:right;font-size:12px;color:#166534;background:#dcfce7;border-radius:999px;padding:1px 9px}
.esim-layout small{display:block;font-size:13px;color:#475569}
.esim-layout footer{display:flex;justify-content:space-between;align-items:center;gap:12px;color:#475569;font-size:13px}
.esim-layout .cancel{padding:7px 14px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;color:inherit;font:inherit;cursor:pointer}
`;

/** @returns {Promise<string|null>} */
export function askLayout(network) {
    if (!document.getElementById('esim-layout-style')) {
        document.head.append(Object.assign(document.createElement('style'), { id: 'esim-layout-style', textContent: STYLE }));
    }
    const dialog = Object.assign(document.createElement('dialog'), { className: 'esim-layout' });
    dialog.setAttribute('aria-labelledby', 'esim-layout-title');
    dialog.innerHTML = `<h2 id="esim-layout-title">How should the diagram be drawn?</h2>
${layoutChoices(network).map((c, i) => `<button type="button" data-layout="${c.value}"${i ? '' : ' autofocus'}>${i ? '' : '<span class="fits">fits this network</span>'}<b>${escapeHtml(c.name)}</b><small>${escapeHtml(c.text)}</small></button>`).join('\n')}
<footer><span>Arrange &gt; Tidy up network makes rows of it later, too.</span><button type="button" class="cancel" data-layout="cancel">Cancel</button></footer>`;
    document.body.append(dialog);
    return new Promise((resolve) => {
        let answer = null;
        dialog.addEventListener('click', (event) => {
            const value = event.target.closest('[data-layout]')?.dataset.layout;
            if (!value) return;
            answer = value === 'cancel' ? null : value;
            dialog.close();
        });
        // Escape closes it, too: cancelled. Keys must not reach the diagram
        dialog.addEventListener('keydown', (event) => event.stopPropagation());
        dialog.addEventListener('close', () => { dialog.remove(); resolve(answer); });
        dialog.showModal();
    });
}

if (typeof window !== 'undefined') window.electrisimAskLayout = askLayout;
