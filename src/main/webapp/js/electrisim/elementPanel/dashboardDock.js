/**
 * The dashboard of a study stands in the panel at the right instead of over the diagram. The panel gets wider for it and
 * as wide as before when it is closed. While an element is selected its data are shown there; without a selection the
 * dashboard is back. Pulled away by its title it floats as before (results/networkHealthDashboard.js). A diagram that was
 * in view as a whole stays so.
 */
const WIDTH = 340;
const CLASS = 'ehd-docked';

let current = null; // { panel, ui, width: that of the panel at the right before }

const style = (id) => `
#${id}.${CLASS}{right:auto;max-height:none;border-width:0 0 0 1px;border-radius:0;box-shadow:none;animation:none;z-index:3}
#${id}.${CLASS} .ehd-header{padding:9px 12px}
#${id}.${CLASS} .ehd-body{padding:12px}
#${id}.${CLASS} .ehd-kpi{padding:8px 9px}
#${id}.${CLASS} .ehd-collapse{display:none}
`;

function setWidth(ui, width) {
    if (ui.formatWidth === width) return;
    ui.formatWidth = width;
    ui.refresh();
}

/** The diagram that was in view as a whole before a change is so after it: moved, or smaller when it does not fit. */
function keepWhole(graph, change) {
    const { container } = graph;
    const isWhole = () => {
        const { x, y, width, height } = graph.getGraphBounds();
        const { scrollLeft, scrollTop, clientWidth, clientHeight } = container;
        return x >= scrollLeft && y >= scrollTop && x + width <= scrollLeft + clientWidth && y + height <= scrollTop + clientHeight;
    };
    const before = isWhole();
    change();
    if (!before || isWhole()) return;
    const { x, y, width, height } = graph.getGraphBounds();
    const { scale, translate } = graph.view;
    if (width + 20 > container.clientWidth) graph.fitWindow(new mxRectangle(x / scale - translate.x, y / scale - translate.y, width / scale, height / scale));
    else container.scrollLeft = x + width + 10 - container.clientWidth;
}

function place() {
    const { panel, ui } = current;
    const { left, top, width, height } = ui.formatContainer.getBoundingClientRect();
    Object.assign(panel.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px`, boxSizing: 'border-box' });
    panel.style.display = ui.editor.graph.isSelectionEmpty() ? '' : 'none';
}

function leave() {
    const { ui, width } = current;
    current = null;
    if (ui.formatWidth) setWidth(ui, width);
    ui.format.refresh();
}

/** Whether a dashboard waits for the selection to be cleared. */
export const isDocked = () => !!current && current.panel.isConnected;

export function dock(ui, panel) {
    if (!panel || !ui.format || !ui.formatWidth) return; // the panel at the right is closed: it floats
    const first = !current;
    current = { panel, ui, width: current ? current.width : ui.formatWidth };
    if (!document.getElementById('esim-dashboard-dock')) {
        document.head.appendChild(Object.assign(document.createElement('style'), { id: 'esim-dashboard-dock', textContent: style(panel.id) }));
    }
    panel.classList.add(CLASS);
    keepWhole(ui.editor.graph, () => setWidth(ui, Math.max(ui.formatWidth, WIDTH)));
    place();
    panel.querySelector('.ehd-header').addEventListener('mousemove', (e) => {
        if (e.buttons !== 1 || !current || current.panel !== panel) return;
        panel.classList.remove(CLASS);
        Object.assign(panel.style, { width: '', height: '', display: '' });
        leave();
    });
    ui.format.refresh();
    if (!first || dock.watching) return;
    dock.watching = true;
    ui.editor.graph.getSelectionModel().addListener(mxEvent.CHANGE, () => current && place());
    new ResizeObserver(() => current && place()).observe(ui.formatContainer);
    window.addEventListener('resize', () => current && place());
    // Closed, or shown again by another study.
    new MutationObserver(() => {
        if (current && !current.panel.isConnected) leave();
    }).observe(document.body, { childList: true });
}
