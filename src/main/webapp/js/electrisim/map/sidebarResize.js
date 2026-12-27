/** Bar between the map and the side panel of the map windows: drag it, or use the arrow keys, to make the panel wider or narrower. */
import { el } from './mapDom.js?v=f81fa3089c';

const KEY = 'electrisim-map-side-width';
const [LEAST, MAP_LEAST] = [320, 280];

export const RESIZE_CSS = `
.emap-grip{flex:0 0 9px;cursor:col-resize;background:#f1f4f7;border-left:1px solid #dde3e8;display:flex;align-items:center;justify-content:center;touch-action:none;user-select:none}
.emap-grip::after{content:'';width:3px;height:36px;border-radius:2px;background:#9fb0bf}
.emap-grip:hover,.emap-grip.on,.emap .emap-grip:focus-visible{background:#d6e6f7}
.emap-grip:hover::after,.emap-grip.on::after{background:#1565c0}
@media (max-width:900px){.emap-grip{display:none}}
`;

/** Returns the bar, to be put between the map and `side`. onChange: the map has a new size. */
export function sidebarGrip(side, onChange) {
    const room = () => Math.max(LEAST, (side.parentElement?.clientWidth || window.innerWidth) - MAP_LEAST);
    let width = null;
    const grip = el('div', { class: 'emap-grip', role: 'separator', tabindex: '0', 'aria-orientation': 'vertical', 'aria-label': 'Width of the side panel', title: 'Drag to change the width of the panel. Double-click sets it back.' });
    const set = (px, keep = true) => {
        width = px === null ? null : Math.round(Math.max(LEAST, Math.min(room(), px)));
        side.style.width = width === null || window.innerWidth <= 900 ? '' : `${width}px`;
        if (width !== null) grip.setAttribute('aria-valuenow', String(width));
        if (keep) {
            try { if (width === null) localStorage.removeItem(KEY); else localStorage.setItem(KEY, String(width)); } catch (e) { /* storage blocked */ }
        }
        onChange?.();
    };
    grip.addEventListener('pointerdown', (e) => {
        if (e.button) return;
        e.preventDefault();
        grip.setPointerCapture(e.pointerId);
        grip.classList.add('on');
        const [x, start] = [e.clientX, side.getBoundingClientRect().width];
        const move = (m) => set(start + x - m.clientX, false);
        const end = () => {
            grip.classList.remove('on');
            grip.removeEventListener('pointermove', move);
            if (width !== null) set(width);
        };
        grip.addEventListener('pointermove', move);
        grip.addEventListener('pointerup', end, { once: true });
        grip.addEventListener('pointercancel', end, { once: true });
    });
    grip.addEventListener('dblclick', () => set(null));
    grip.addEventListener('keydown', (e) => {
        const by = { ArrowLeft: 40, ArrowRight: -40 }[e.key];
        if (!by) return;
        e.preventDefault();
        e.stopPropagation();
        set(side.getBoundingClientRect().width + by);
    });
    requestAnimationFrame(() => {
        let kept = null;
        try { kept = Number(localStorage.getItem(KEY)) || null; } catch (e) { /* storage blocked */ }
        if (kept) set(kept, false);
    });
    return grip;
}
