/**
 * Closes the result panels that float over the diagram (dashboard, power flow legend and animation,
 * colours, time series playback, the box with the results of the selected element) when another file or
 * page is opened. They show the results of one diagram; left open, they read as the results of the next.
 * The result boxes on the diagram are cells of it and stay with their page.
 */
const CLOSERS = [
    'hideNetworkHealthDashboard',
    'stopLoadFlowPowerAnimation',
    'stopLoadFlowDiagramColour',
    'stopTimeSeriesPlayback',
    'hideFlowConventionLegend',
    'hideLoadFlowSelectionPanel'
];

export function closeResultPanels() {
    CLOSERS.forEach((name) => {
        if (typeof window[name] !== 'function') return; // its module has not been loaded: nothing to close
        try {
            window[name]();
        } catch (e) {
            console.warn(`${name} failed:`, e);
        }
    });
}

export function closeResultPanelsOnDiagramChange(ui) {
    const editor = ui && ui.editor;
    if (!editor || editor.__electrisimClosesResultPanels) return;
    editor.__electrisimClosesResultPanels = true;
    editor.addListener('pageSelected', closeResultPanels);
    editor.addListener('fileLoaded', closeResultPanels);
}
