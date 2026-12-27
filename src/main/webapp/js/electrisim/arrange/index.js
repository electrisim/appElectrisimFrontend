/**
 * The command that arranges the network as a single-line diagram: in the menu Arrange, on the right mouse button of the
 * page and in the network panel. The work is in arrange.js, which is loaded when it is needed.
 */
import { showToast } from '../connectionLock.js?v=8e4a4b0076';

export function installArrange(ui) {
    const { actions, editor: { graph } } = ui;
    if (actions.get('arrangeNetwork')) return;
    actions.put('arrangeNetwork', new Action('Arrange as Single-Line Diagram', async () => {
        if (!graph.isEnabled()) return;
        const { arrangeNetwork } = await import('./arrange.js?v=97467d4dbd');
        const { done, text } = arrangeNetwork(graph);
        showToast(text);
        if (!done) return;
        graph.clearSelection();
        actions.get('fitWindow').funct();
    }));
}
