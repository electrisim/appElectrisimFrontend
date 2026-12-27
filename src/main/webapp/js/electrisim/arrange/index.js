/**
 * The command that arranges the network as a single-line diagram: in the menu Arrange, on the right mouse button of the
 * page and in the network panel. The work is in arrange.js, which is loaded when it is needed.
 */
import { showToast } from '../connectionLock.js?v=e877c8ca31';

export function installArrange(ui) {
    const { actions, editor: { graph } } = ui;
    if (actions.get('arrangeNetwork')) return;
    actions.put('arrangeNetwork', new Action('Arrange as Single-Line Diagram', async () => {
        if (!graph.isEnabled()) return;
        const { arrangeNetwork } = await import('./arrange.js?v=f3f456152f');
        const { done, text, isLarge } = arrangeNetwork(graph);
        // Too large for a diagram on one sheet: rows of busbars from the grid downwards (networkLayout.js)
        if (isLarge && window.electrisimTidyUpNetwork) return window.electrisimTidyUpNetwork(ui);
        showToast(text);
        if (!done) return;
        graph.clearSelection();
        actions.get('fitWindow').funct();
    }));
}
