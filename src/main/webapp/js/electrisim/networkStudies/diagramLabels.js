// diagramLabels.js - short result texts next to the elements of a network study, and finding an element on the diagram
const MARK = 'studyLabel=1';
const COLOURS = { good: '#008a17', bad: '#dc3c3d', info: '#257de0' };

/** The diagram cell of a result row, from its id or internal name. */
export function findCell(graph, ref) {
    const model = graph?.getModel?.();
    if (!model || !ref) return null;
    const direct = ref.id ? model.getCell(ref.id) : null;
    if (direct) return direct;
    try {
        if (window.buildGraphCellLookupMap && window.resolveGraphCellForResult) {
            return window.resolveGraphCellForResult(window.buildGraphCellLookupMap(graph), { id: ref.id, name: ref.name }, graph) || null;
        }
    } catch (e) { /* fall through to the plain search */ }
    const wanted = String(ref.name || '').replace('_', '#');
    return Object.values(model.cells || {}).find((c) => c.mxObjectId === wanted) || null;
}

export function clearStudyLabels(graph) {
    const model = graph?.getModel?.();
    if (!model) return 0;
    const old = Object.values(model.cells || {}).filter((c) => String(c.style || '').includes(MARK));
    if (old.length) {
        model.beginUpdate();
        try { old.forEach((c) => model.remove(c)); } finally { model.endUpdate(); }
    }
    return old.length;
}

/** Write the labels next to their elements. The next load flow with results removes them like any result box. */
export function showStudyLabels(graph, items) {
    const model = graph?.getModel?.();
    if (!model) return 0;
    clearStudyLabels(graph);
    let count = 0;
    model.beginUpdate();
    try {
        (items || []).forEach((item) => {
            const cell = findCell(graph, item);
            const state = cell && graph.view.getState(cell);
            if (!state) return;
            const { scale, translate } = graph.view;
            const text = String(item.text || '');
            const rows = text.split('\n');
            const width = Math.max(40, Math.max(...rows.map((r) => r.length)) * 4.7 + 10), height = rows.length * 11 + 6;
            let x, y;
            if (model.isEdge(cell) && state.absolutePoints?.length > 1) {
                const points = state.absolutePoints.filter(Boolean), k = Math.floor((points.length - 1) / 2);
                x = (points[k].x + points[k + 1].x) / 2 / scale - translate.x + 6;
                y = (points[k].y + points[k + 1].y) / 2 / scale - translate.y - height / 2;
            } else {
                x = (state.x + state.width) / scale - translate.x + 6;
                y = state.y / scale - translate.y - height - 2;
            }
            const colour = COLOURS[item.tone] || COLOURS.info;
            graph.insertVertex(graph.getDefaultParent(), null, text, x, y, width, height,
                `shapeELXXX=ResultStudy;${MARK};html=0;rounded=1;arcSize=12;align=left;verticalAlign=middle;spacingLeft=4;fontSize=8;fontColor=#191919;fillColor=#ffffff;strokeColor=${colour};strokeWidth=1;connectable=0;editable=0;`);
            count++;
        });
    } finally { model.endUpdate(); }
    return count;
}
