/**
 * View > Drawing Frame: a frame around the network with a title block and a legend, as on the sheets of PowerFactory.
 *
 * They are ordinary cells of the page, so they are saved, exported and printed with it. The fields of the title block are
 * those of ISO 7200; a double-click edits them. The legend shows what the colours mean at the moment: the voltage levels
 * of this page or, after a study, its limits.
 */
import { diagramLegend } from './diagramColours.js?v=e677a6dfc1';

const MARK = 'electrisimFrame';
const MARGIN = 30;
const BLOCK = { w: 440, h: 76 };
const TEXT = `html=1;fontSize=9;rounded=0;connectable=0;${MARK}=`;

const partOf = (cell) => (new RegExp(`(?:^|;)${MARK}=(\\w+)`).exec((cell && cell.style) || '') || [])[1] || '';
export const isFramePart = (cell) => !!partOf(cell);

/** The frame of the page: its cells that lie on a layer. */
export function framesOf(graph) {
    return Object.values(graph.model.cells || {}).filter((cell) => isFramePart(cell) && !isFramePart(cell.parent));
}

const escapeHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Fields of the title block: [x, y, width, height, caption, text]. */
function fields({ title, date }) {
    return [
        [0, 0, 120, 44, '', '<b style="font-size: 13px">Electrisim</b><br>app.electrisim.com'],
        [120, 0, 200, 44, 'Title', `<b style="font-size: 12px">${escapeHtml(title)}</b><br>Single-line diagram`],
        [320, 0, 120, 44, 'Drawing no.', ''],
        [0, 44, 60, 32, 'Drawn by', ''],
        [60, 44, 60, 32, 'Approved by', ''],
        [120, 44, 200, 32, 'Project', ''],
        [320, 44, 70, 32, 'Date', date],
        [390, 44, 50, 32, 'Sheet', '%pagenumber% / %pagecount%']
    ];
}

/** The rectangle of everything on the page except the frame, in model coordinates; null on an empty page. */
export function contentBounds(graph) {
    const { view } = graph;
    const box = { x1: Infinity, y1: Infinity, x2: -Infinity, y2: -Infinity };
    const grow = (r) => {
        if (!r || !(r.width >= 0) || !(r.height >= 0)) return;
        box.x1 = Math.min(box.x1, r.x);
        box.y1 = Math.min(box.y1, r.y);
        box.x2 = Math.max(box.x2, r.x + r.width);
        box.y2 = Math.max(box.y2, r.y + r.height);
    };
    for (const cell of Object.values(graph.model.cells || {})) {
        const state = view.getState(cell);
        if (!state || (!cell.vertex && !cell.edge) || isFramePart(cell)) continue;
        if (cell.vertex) grow(state);
        else if (state.shape) grow(state.shape.boundingBox);
        if (state.text) grow(state.text.boundingBox);
    }
    if (!(box.x2 >= box.x1)) return null;
    const { scale, translate } = view;
    return { x: box.x1 / scale - translate.x, y: box.y1 / scale - translate.y, w: (box.x2 - box.x1) / scale, h: (box.y2 - box.y1) / scale };
}

/** Rows of a legend and the room they take. */
export function legendHtml(legend) {
    if (!legend) return '';
    return `<b>${legend.title}</b>` + legend.rows.map(({ colour, label, area }) =>
        `<br><font color="${colour}"><b>${area ? '&#9632;' : '&#9473;&#9473;'}</b></font>&nbsp;&nbsp;${escapeHtml(label)}`).join('');
}

/** Puts the frame around what is on the page; title and date as given, the rest to fill in. Returns its cells. */
export function addFrame(graph, { title, date }) {
    const { model } = graph;
    const content = contentBounds(graph) || { x: 0, y: 0, w: 2 * BLOCK.w, h: 200 };
    const rows = (diagramLegend(graph) || { rows: [] }).rows.length;
    const strip = Math.max(BLOCK.h, 12 * (rows + 1) + 20);
    const w = Math.max(content.w + 2 * MARGIN, BLOCK.w + 260);
    const h = content.h + 2 * MARGIN + strip;
    const x = content.x + (content.w - w) / 2;
    const y = content.y - MARGIN;
    const layer = graph.getDefaultParent();
    const parts = [];
    model.beginUpdate();
    try {
        const frame = graph.insertVertex(layer, null, '', x, y, w, h, `${TEXT}frame;fillColor=none;pointerEvents=0;`);
        // Behind everything, so that it is never in the way.
        model.add(layer, frame, 0);
        const block = graph.insertVertex(layer, null, '', x + w - BLOCK.w, y + h - BLOCK.h, BLOCK.w, BLOCK.h, `group;${TEXT}block;`);
        fields({ title, date }).forEach(([fx, fy, fw, fh, caption, text]) => {
            let value = text;
            if (/%\w+%/.test(text)) {
                value = mxUtils.createXmlDocument().createElement('object');
                value.setAttribute('label', text);
                value.setAttribute('placeholders', '1');
            }
            const field = graph.insertVertex(block, null, value, fx, fy, fw, fh, `${TEXT}field;whiteSpace=wrap;fillColor=none;align=left;verticalAlign=${caption ? 'bottom' : 'middle'};spacingLeft=3;overflow=hidden;`);
            // The caption is a text of its own, out of reach of the mouse: editing a field does not touch it.
            if (caption) graph.insertVertex(field, null, caption, 4, 2, fw - 8, 9, `text;${TEXT}caption;align=left;verticalAlign=top;spacing=0;fillColor=none;strokeColor=none;editable=0;pointerEvents=0;fontSize=7;fontColor=#808080;`);
        });
        const legend = graph.insertVertex(layer, null, '', x + 10, y + h - strip + 8, 220, strip - 16,
            `text;${TEXT}legend;align=left;verticalAlign=top;fillColor=none;strokeColor=none;editable=0;`);
        parts.push(frame, block, legend);
    } finally {
        model.endUpdate();
    }
    return parts;
}

/** The legend is written by the view, so that it is always that of the diagram as it is drawn. */
export function installLegend(Graph) {
    const proto = Graph && Graph.prototype;
    if (!proto || proto.electrisimLegend) return;
    proto.electrisimLegend = true;
    const getLabel = proto.getLabel;
    proto.getLabel = function (cell) {
        return partOf(cell) === 'legend' ? legendHtml(diagramLegend(this)) : getLabel.apply(this, arguments);
    };
}

/** After a change of the diagram: writes the legend again when it says something else now. */
export function refreshLegend(state) {
    if (state && state.cell && state.cell.vertex && partOf(state.cell) === 'legend') state.view.graph.cellRenderer.redrawLabel(state);
}

export function installFrameAction(ui) {
    if (!ui || !ui.actions || ui.actions.get('drawingFrame')) return;
    const { graph } = ui.editor;
    const action = ui.actions.addAction('drawingFrame', () => {
        const old = framesOf(graph);
        if (old.length) {
            graph.removeCells(old);
            return;
        }
        const file = ui.getCurrentFile && ui.getCurrentFile();
        const title = String((file && file.getTitle && file.getTitle()) || '').replace(/\.(?:drawio|xml)$/i, '') || 'Diagram';
        const now = new Date();
        const date = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
        addFrame(graph, { title, date });
    });
    action.label = 'Drawing Frame';
    action.setToggleAction(true);
    action.setSelectedCallback(() => framesOf(graph).length > 0);
}
