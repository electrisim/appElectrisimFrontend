// powerFactoryExport.js - the diagram as a model for DIgSILENT PowerFactory, PSS/E or MATPOWER (File > Export as)
import { PowerFactoryExportDialog, TARGETS } from './dialogs/PowerFactoryExportDialog.js?v=d12f18ceeb';
import { prepareNetworkData } from './utils/networkDataPreparation.js?v=6ac3a8613d';
import { showConfirmDialog } from './utils/confirmDialog.js?v=29fca9f564';

/** The elements of the diagram as the studies send them, without the row of the study. */
export function diagramElements(graph) {
    const data = prepareNetworkData(graph, { typ: 'PowerFactoryExport' }, { removeResultCells: false });
    return Object.fromEntries(Object.entries(data).filter(([, item]) => item?.typ && item.typ !== 'PowerFactoryExport'));
}

/** Kinds of cells that are no equipment: result boxes, markers, drawing aids; and controllers, which the server mentions. */
const NO_EQUIPMENT = /result|placeholder|marker|arrow|note|label|legend|NotEditableLine|Controller/i;

/** Equipment in the diagram that the studies, and so the file, do not have: { kind: number }. */
export function leftOut(graph, elements) {
    const known = new Set(Object.values(elements).map((e) => String(e.id)));
    const kinds = {};
    Object.values(graph.getModel().cells || {}).forEach((cell) => {
        const kind = /(?:^|;)shapeELXXX=([^;]+)/.exec(String(cell.style || ''))?.[1];
        if (!kind || NO_EQUIPMENT.test(kind) || known.has(String(cell.id))) return;
        kinds[kind] = (kinds[kind] || 0) + 1;
    });
    return kinds;
}

/** Opens the export for the diagram. a: editor UI, b: graph, target: a key of TARGETS. */
function powerFactoryExport(a, b, target = 'powerfactory') {
    const graph = a?.editor?.graph || b;
    const elements = diagramElements(graph);
    const buses = Object.values(elements).filter((x) => /^Bus/.test(x.typ)).length;
    if (!buses) {
        showConfirmDialog({ title: 'Nothing to export yet', message: 'The diagram has no busbars. Draw a network first, then export it to ' + TARGETS[target].program + '.', variant: 'info', confirmLabel: 'OK', cancelLabel: 'Close' });
        return;
    }
    const title = String(a?.getCurrentFile?.()?.getTitle?.() || '').replace(/\.(drawio|xml|html|png|svg)$/i, '');
    new PowerFactoryExportDialog({ target, project: (title || 'Electrisim').slice(0, 40), buses, elements: () => elements, leftOut: leftOut(graph, elements) }).show();
}

globalThis.powerFactoryExport = powerFactoryExport;
export { powerFactoryExport };
export default powerFactoryExport;
