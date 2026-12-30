/**
 * Edit > Copy as Picture: the selected elements, or the whole diagram, as an image on the clipboard, large enough to be
 * sharp in a report. The colours are those of paper, also while the drawing area is dark.
 */
import { showToast } from '../connectionLock.js?v=7a0c18ace0';

const SCALE = 3;
const LONGEST = 8000; // px: browsers have limits for images, and so have word processors
const BORDER = 10;

function pictureOf(ui) {
    const { editor } = ui;
    const { graph } = editor;
    const all = graph.isSelectionEmpty();
    const box = all ? graph.getGraphBounds() : graph.getBoundingBox(graph.getSelectionCells());
    if (!box || !box.width) return Promise.reject(new Error('empty'));
    const scale = Math.min(SCALE, LONGEST * graph.view.scale / Math.max(box.width, box.height));
    return new Promise((ready, failed) => {
        editor.exportToCanvas((canvas) => canvas.toBlob((blob) => (blob ? ready(blob) : failed(new Error('too large'))), 'image/png'),
            null, null, '#ffffff', failed, false, all, scale, false, false, null, graph, BORDER);
    });
}

export function installCopyPicture(ui) {
    if (ui.actions.get('copyAsImage') || !navigator.clipboard || !navigator.clipboard.write || typeof ClipboardItem === 'undefined') return;
    const action = ui.actions.addAction('copyAsImage', () => {
        const what = ui.editor.graph.isSelectionEmpty() ? 'The diagram' : 'The selection';
        // The picture is made after the clipboard has been asked for: some browsers only allow it in the click itself.
        navigator.clipboard.write([new ClipboardItem({ 'image/png': pictureOf(ui) })])
            .then(() => showToast(`${what} is on the clipboard as a picture`), () => showToast('The picture could not be copied. File > Export as > PNG saves it as a file.'));
    });
    action.label = 'Copy as Picture';
}
