// microgridDesign.js - Microgrid Design: a commune of Poland that supplies itself with solar farms, batteries and heat pumps
import { MicrogridDesignDialog } from './dialogs/MicrogridDesignDialog.js?v=a294515519';

/** Opens the window. a: editor UI, b: graph. */
async function microgridDesign(a, b) {
    const graph = a?.editor?.graph || b;
    if (!graph?.isEnabled() || graph.isCellLocked(graph.getDefaultParent())) return;
    await (window.loadLeafletForMapEditor ? window.loadLeafletForMapEditor() : Promise.resolve());
    MicrogridDesignDialog.open(a, graph);
}

globalThis.microgridDesign = microgridDesign;
export { microgridDesign };
export default microgridDesign;
