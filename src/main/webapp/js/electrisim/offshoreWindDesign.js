// offshoreWindDesign.js - Offshore Wind Farm Design: the electrical system from the turbines to the grid connection
import { OffshoreWindDesignDialog } from './dialogs/OffshoreWindDesignDialog.js?v=31001d19a2';

/** Opens the window. a: editor UI, b: graph. */
async function offshoreWindDesign(a, b) {
    const graph = a?.editor?.graph || b;
    if (!graph?.isEnabled() || graph.isCellLocked(graph.getDefaultParent())) return;
    await (window.loadLeafletForMapEditor ? window.loadLeafletForMapEditor() : Promise.resolve());
    OffshoreWindDesignDialog.open(a, graph);
}

globalThis.offshoreWindDesign = offshoreWindDesign;
export { offshoreWindDesign };
export default offshoreWindDesign;
