/**
 * Small, conservative speed-ups of the draw.io graph that do not change what is drawn.
 *
 * Kept deliberately short. Earlier versions also replaced mxGraphModel.beginUpdate/endUpdate, trimmed the
 * undo history and bound Ctrl+Shift+M; those were removed because they broke things:
 *   - one update counter was shared by all graph models, so a change made to a second model (a preview or an
 *     import) inside an update of the first never sent its change event, and that graph was not redrawn;
 *   - the undo history was cut from the front without moving the undo position, so after 50 edits an undo
 *     followed by a new edit left an undone step in the history, and redo brought it back.
 *     mxUndoManager already keeps the last 100 edits by itself;
 *   - Ctrl+Shift+M is draw.io's Edit Geometry.
 */
(function () {
    'use strict';

    /**
     * mxGraph recalculates the scroll area on every zoom step and drag event. Several calls in a row are
     * joined into one, separately for each graph: the page also holds the graphs of the outline window and
     * of previews, and with one shared timer a call for one of them cancelled the update of the diagram.
     */
    function joinSizeUpdates() {
        if (typeof mxGraph === 'undefined' || !mxGraph.prototype.sizeDidChange) return;
        const sizeDidChange = mxGraph.prototype.sizeDidChange;
        const timers = new WeakMap();
        mxGraph.prototype.sizeDidChange = function () {
            clearTimeout(timers.get(this));
            timers.set(this, setTimeout(() => {
                timers.delete(this);
                // The graph may have been destroyed in the meantime (a closed preview)
                if (this.container != null && this.view != null) sizeDidChange.call(this);
            }, 100));
        };
    }

    /** ?perfMonitor=1 logs slow redraws. Off otherwise: the wrappers cost time on every call. */
    function logSlowRedraws() {
        if (new URLSearchParams(window.location.search || '').get('perfMonitor') !== '1') return;
        if (typeof mxGraphView === 'undefined') return;
        const LOG_THRESHOLD_MS = 200;
        const stats = {};
        [[mxGraphView, 'validate'], [mxGraph, 'refresh']].forEach(([type, name]) => {
            const original = type.prototype[name];
            type.prototype[name] = function () {
                const start = performance.now();
                const result = original.apply(this, arguments);
                const ms = performance.now() - start;
                if (ms > LOG_THRESHOLD_MS) {
                    const s = stats[name] || (stats[name] = { calls: 0, totalMs: 0, maxMs: 0 });
                    s.calls++;
                    s.totalMs += ms;
                    s.maxMs = Math.max(s.maxMs, ms);
                    console.warn(`Slow ${name}: ${ms.toFixed(0)} ms`);
                }
                return result;
            };
        });
        window.showPerformanceStats = () => console.table(stats);
    }

    // As before, one second after the editor code is there: the first layout runs without joined updates
    function waitForEditor() {
        if (typeof mxGraph !== 'undefined' && typeof EditorUi !== 'undefined') {
            setTimeout(() => {
                joinSizeUpdates();
                logSlowRedraws();
            }, 1000);
        } else {
            setTimeout(waitForEditor, 100);
        }
    }
    waitForEditor();
})();
