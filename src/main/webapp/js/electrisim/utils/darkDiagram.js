/**
 * View > Dark Drawing Area: the diagram on a dark ground, at once and without a restart. It uses the dark stylesheet of the
 * editor: wires, symbols and colours have a light version (diagramColours.js), and every text is as light or dark as it
 * takes to read it where it stands. Only the view changes: files, exports and print stay as they are.
 */
import { canvasInk } from './diagramColours.js?v=a9c30be429';
import { htmlOn, inkOn } from './readableInk.js?v=8577853697';

const KEY = 'electrisimDarkDiagram';
const GROUND = '#2a2a2a';
const GRID = '#444444'; // that of the editor is as strong as a wire

function wanted() {
    try {
        return localStorage.getItem(KEY) === '1';
    } catch (e) {
        return false;
    }
}

const isColour = (value) => !!value && !/^(?:none|default|auto|inherit|transparent)$/i.test(value);

/** What is behind the text of a cell: its own background, the shape around it, or the drawing area. */
function groundOf(state) {
    const { style, view } = state;
    if (isColour(style.labelBackgroundColor)) return style.labelBackgroundColor;
    const inside = (style.labelPosition || 'center') === 'center' && (style.verticalLabelPosition || 'middle') === 'middle';
    for (let at = inside ? state : view.getState(state.cell.parent); at && at.cell.vertex; at = view.getState(at.cell.parent)) {
        if (isColour(at.style.fillColor) && !/^(?:image|text)$/.test(at.style.shape || '')) return at.style.fillColor;
    }
    return GROUND;
}

/** Every text in an ink that can be read on its ground, while the drawing area is dark. */
export function installReadableTexts(mxText) {
    const proto = mxText && mxText.prototype;
    if (!proto || proto.electrisimReadable) return;
    proto.electrisimReadable = true;
    const { paint } = proto;
    proto.paint = function () {
        const { state, color, value } = this;
        const graph = state && state.view && state.view.graph;
        if (!graph || !state.cell || !canvasInk(graph)) return paint.apply(this, arguments);
        const ground = groundOf(state);
        this.color = inkOn(isColour(color) ? color : '#f0f0f0', ground);
        if (typeof value === 'string' && value.includes('olor')) this.value = htmlOn(value, ground);
        try {
            return paint.apply(this, arguments);
        } finally {
            Object.assign(this, { color, value });
        }
    };
}

/** The stylesheet of a theme of the editor. */
function sheetOf(graph, name) {
    const node = graph.themes[name];
    const sheet = new mxStylesheet();
    new mxCodec(node.ownerDocument).decode(node, sheet);
    return sheet;
}

function show(ui, dark) {
    const { graph } = ui.editor;
    const { view } = graph;
    graph.defaultThemeName = dark ? 'darkTheme' : 'default-style2'; // new pages and files take it from here
    graph.stylesheet = sheetOf(graph, graph.defaultThemeName);
    graph.defaultPageBackgroundColor = dark ? GROUND : '#ffffff';
    graph.defaultPageBorderColor = dark ? '#505759' : '#ffffff';
    const { defaultDarkGridColor, defaultGridColor } = mxGraphView.prototype;
    const chosen = mxSettings.getGridColor(dark);
    view.defaultGridColor = dark ? GRID : defaultGridColor;
    view.gridColor = !chosen || chosen === defaultDarkGridColor ? view.defaultGridColor : chosen;
    if (graph.graphHandler) graph.graphHandler.previewColor = dark ? '#cccccc' : mxGraphHandler.prototype.previewColor;
    document.body.classList.toggle('esimDarkDiagram', dark);
    graph.refresh();
    view.validateBackground();
    ui.fireEvent(new mxEventObject('diagramColoursChanged'));
}

export function installDarkDiagram(ui) {
    const { graph } = ui.editor;
    if (ui.editor.chromeless || !graph.themes || !graph.themes.darkTheme || window.uiTheme === 'dark') return;
    installReadableTexts(window.mxText);
    document.head.appendChild(Object.assign(document.createElement('style'), { textContent: '.esimDarkDiagram .geDiagramContainer{background-color:#1c1d1f!important}' }));
    let dark = wanted();
    const action = ui.actions.addAction('darkDiagram', () => {
        dark = !dark;
        try { localStorage.setItem(KEY, dark ? '1' : '0'); } catch (e) { /* no storage */ }
        show(ui, dark);
    });
    action.label = 'Dark Drawing Area';
    action.setToggleAction(true);
    action.setSelectedCallback(() => dark);
    if (dark) show(ui, true);
}
