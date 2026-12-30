/**
 * The bar at the bottom of the window. It says what the colours of the diagram mean now: the voltage levels, or after a
 * study its results with how many elements are normal, near a limit and over it. After a load flow it has the switches for
 * what can be shown on top of the diagram. So nothing of this covers the diagram itself.
 */
import { calculateAgain } from '../results/resultAge.js?v=38614554ee';
import { pointAt } from '../results/resultTables.js?v=f83683bddd';
import { diagramLegend, isOutdated, resultStates } from '../utils/diagramColours.js?v=840f47aab4';

const HEIGHT = 27;
const STYLE = `
.geFooterContainer.esim-status-container{background:#f8fafc;border-top:1px solid #e2e8f0;box-sizing:border-box;overflow:hidden}
.esim-status{display:flex;align-items:center;gap:16px;height:${HEIGHT - 1}px;padding:0 12px;box-sizing:border-box;color:#475569;font:12px/1 "Segoe UI",system-ui,-apple-system,Roboto,Arial,sans-serif;white-space:nowrap;user-select:none}
.esim-status .legend{display:flex;align-items:center;gap:14px;min-width:0;flex:1;overflow:hidden}
.esim-status .title{color:#0f172a;font-weight:600}
.esim-status .title.old{color:#92400e}
.esim-status .item{display:inline-flex;align-items:center;gap:6px;padding:0;border:0;background:none;color:inherit;font:inherit}
.esim-status .item i{width:16px;height:4px;border-radius:2px;flex:none}
.esim-status .item b{font-weight:600;color:#0f172a}
.esim-status button.item{cursor:pointer}
.esim-status button.item:hover{color:#0f172a;text-decoration:underline;text-underline-offset:3px}
.esim-status .again{padding:3px 9px;border:1px solid #d97706;border-radius:5px;background:#fff;color:#92400e;font:inherit;font-weight:600;cursor:pointer}
.esim-status .again:hover{background:#fef3c7}
.esim-status .views{display:flex;gap:14px;flex:none}
.esim-status label{display:inline-flex;align-items:center;gap:7px;cursor:pointer}
.esim-status label:hover{color:#0f172a}
.esim-status label input{position:absolute;opacity:0;width:0;height:0}
.esim-status label span{position:relative;width:26px;height:14px;border-radius:9px;background:#cbd5e1;transition:background .15s}
.esim-status label span:after{content:"";position:absolute;top:2px;left:2px;width:10px;height:10px;border-radius:50%;background:#fff;transition:transform .15s}
.esim-status label input:checked+span{background:#2563eb}
.esim-status label input:checked+span:after{transform:translateX(12px)}
.esim-status label input:focus-visible+span{outline:2px solid #93c5fd;outline-offset:1px}
.esim-status svg{height:12px;width:auto;flex:none}
`;

function make(tag, { text, title, className, on = {}, ...props } = {}, ...children) {
    const el = Object.assign(document.createElement(tag), props);
    if (className) el.className = className;
    if (title) el.title = title;
    if (text !== undefined) el.textContent = text;
    Object.entries(on).forEach(([name, f]) => el.addEventListener(name, f));
    el.append(...children.filter(Boolean));
    return el;
}

const swatch = (colour) => make('i', { style: `background:${colour}` });

/** A state of the results with the number of its elements; a click shows where they are. */
function stateItem(graph, { colour, short, label, state }, cells) {
    const many = state !== 'good' && cells.length > 0;
    return make(many ? 'button' : 'span', { className: 'item', title: `${label}${many ? '. Click to see them in the diagram.' : ''}`, ...(many ? { type: 'button', on: { click: () => pointAt(graph, ...cells) } } : {}) },
        swatch(colour), short, make('b', { text: String(cells.length) }));
}

function legendOf(graph) {
    const legend = diagramLegend(graph);
    if (!legend) return [];
    const states = legend.study === 'load flow' ? resultStates(graph) : {};
    return [
        make('span', { className: 'title', text: legend.short || legend.title }),
        ...legend.rows.map((row) => (row.state ? stateItem(graph, row, states[row.state]) : make('span', { className: 'item', title: row.label }, swatch(row.colour), row.short || row.label)))
    ];
}

/** What can be shown on top of the results of a load flow (results/loadFlowAnimation.js, loadFlowColouring.js). */
function viewsOf() {
    const view = window.loadFlowView;
    if (!view || !view.isThere()) return [];
    const toggle = (text, title, checked, change) => {
        const input = make('input', { type: 'checkbox', checked, on: { change: () => change(input.checked) } });
        return make('label', { title }, input, make('span'), text);
    };
    return [
        toggle('Voltage map', 'Colours the surroundings of each busbar by its voltage', view.isColoured(), view.colour),
        toggle('Flow animation', 'Arrows run along the branches in the direction of the active and the reactive power', view.isAnimated(), view.animate)
    ];
}

function arrowsOf() {
    const view = window.loadFlowView;
    if (!view || !view.isThere() || !view.isAnimated()) return [];
    return view.arrows().map(({ svg, text, title }) => {
        const item = make('span', { className: 'item', title });
        item.innerHTML = svg;
        item.append(text);
        return item;
    });
}

export function installStatusBar(ui) {
    const { editor, footerContainer } = ui;
    if (editor.chromeless || !footerContainer || footerContainer.querySelector('.esim-status')) return;
    const { graph } = editor;
    document.head.appendChild(make('style', { text: STYLE }));
    const legend = make('div', { className: 'legend' });
    const views = make('div', { className: 'views' });
    footerContainer.classList.add('esim-status-container');
    footerContainer.style.zIndex = 1; // under the shade behind an open window
    footerContainer.replaceChildren(make('div', { className: 'esim-status', role: 'status' }, legend, views));

    let timer = 0;
    const show = () => {
        timer = 0;
        const old = isOutdated(graph);
        legend.replaceChildren(
            ...(old ? [make('span', { className: 'title old', text: 'Results are out of date' }), make('button', { type: 'button', className: 'again', text: 'Calculate again', on: { click: () => calculateAgain(ui) } })] : []),
            ...legendOf(graph), ...(old ? [] : arrowsOf()));
        views.replaceChildren(...(old ? [] : viewsOf()));
    };
    /** Soon: a study changes thousands of cells, one after the other. */
    const soon = () => { timer = timer || window.setTimeout(show, 120); };
    graph.model.addListener(mxEvent.CHANGE, soon);
    ['diagramColoursChanged', 'electrisimResultsChanged', 'pageSelected', 'currentThemeChanged'].forEach((name) => ui.addListener(name, soon));
    window.addEventListener('electrisimLoadFlowView', soon);
    ui.footerHeight = HEIGHT;
    ui.refresh();
    show();
}
