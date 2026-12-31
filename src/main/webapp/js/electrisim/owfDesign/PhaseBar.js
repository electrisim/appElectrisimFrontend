/** The steps of the wind farm design at the top of the window, in the order of the work. Every step can be opened at any time; results only after a design. */
import { el } from '../map/mapDom.js?v=f81fa3089c';
import { PHASES } from './designModel.js?v=eefacab19e';

export const PHASE_CSS = `
.owf-phases{border-bottom:1px solid #dde3e8;background:#fff;flex-shrink:0;padding:0 8px;overflow-x:auto}
.owf-phases ol{display:flex;list-style:none;margin:0;padding:0;min-width:max-content}
.owf-phases li{flex:1 1 auto;display:flex}
.emap .owf-phases button{flex:1;display:flex;gap:8px;align-items:center;justify-content:center;border:0;border-bottom:3px solid transparent;border-radius:0;background:none;padding:9px 10px;white-space:nowrap;color:#3e4c59}
.emap .owf-phases button:hover:not(:disabled){background:#f1f5f9}
.emap .owf-phases button:disabled{color:#9aa5b1}
.owf-phases i{font:600 12px/22px sans-serif;width:22px;height:22px;border-radius:50%;background:#e3e8ed;color:#3e4c59;text-align:center;flex:none}
.owf-phases .done i{background:#2e7d32;color:#fff}
.owf-phases .bad i{background:#b45309;color:#fff}
.emap .owf-phases .now button{border-bottom-color:#1565c0;color:#0b2f57;font-weight:600}
.owf-phases .now i{background:#1565c0;color:#fff}
`;

const SIGN = { done: '✓', bad: '!' };

export class PhaseBar {
    /** go(id): opens a step */
    constructor(go) {
        this.go = go;
        this.root = el('nav', { class: 'owf-phases', 'aria-label': 'Steps of the design' });
    }

    /** states: { id: { state: 'done' | 'bad' | '', off, note } }; now: id of the open step */
    draw(states, now) {
        const key = JSON.stringify([states, now]);
        if (key === this.key) return;
        this.key = key;
        const used = this.root.contains(document.activeElement) ? document.activeElement.dataset.phase : null;
        this.root.replaceChildren(el('ol', {}, PHASES.map((p, i) => {
            const { state = '', off = false, note = '' } = states[p.id] || {};
            const open = p.id === now;
            return el('li', { class: [open ? 'now' : '', state].filter(Boolean).join(' ') || null }, [el('button', {
                type: 'button', 'data-phase': p.id, 'aria-current': open ? 'step' : null, disabled: off, title: [p.title, note].filter(Boolean).join('. '), onclick: () => this.go(p.id)
            }, [el('i', { 'aria-hidden': 'true', text: open ? String(i + 1) : SIGN[state] || String(i + 1) }), p.name])]);
        })));
        if (used) this.root.querySelector(`[data-phase="${used}"]`)?.focus();
    }
}
