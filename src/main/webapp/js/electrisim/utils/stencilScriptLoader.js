// Shape packages without eval().
//
// draw.io loads its JavaScript shape packages (shapes/mx*.js, e.g. mxElectrical.js) on first use with a
// synchronous request and eval(), which the web build's Content-Security-Policy (src/main/webapp/_headers)
// does not allow: it has no 'unsafe-eval'. This classic script, loaded right after app.min.js, turns that
// off (mxStencilRegistry.allowEval = false; the XML stencil sets still load as before) and loads the
// packages as ordinary <script> elements instead:
//   * window.electrisimLoadShapePackage(url, done) loads one package once. The app loader uses it for
//     shapes/mxElectrical.js, the electrical shapes Electrisim diagrams use, before the first diagram;
//   * any other package a diagram asks for (a shape from another draw.io library) is loaded on first use,
//     and the diagram is redrawn when it arrives.
(function () {
    if (typeof mxStencilRegistry === 'undefined') return;

    var state = {};    // url -> 'loading' | 'loaded' | 'failed'
    var waiting = {};  // url -> callbacks to run once the package has loaded (or failed)

    function loadShapePackage(url, done) {
        if (state[url] === 'loaded' || state[url] === 'failed') {
            if (done) done();
            return;
        }
        (waiting[url] = waiting[url] || []).push(done || null);
        if (state[url] === 'loading') return;
        state[url] = 'loading';
        var script = document.createElement('script');
        script.src = url;
        script.async = false;
        script.onload = script.onerror = function (e) {
            state[url] = e.type === 'load' ? 'loaded' : 'failed';
            if (e.type !== 'load') console.warn('Shape package failed to load:', url);
            var callbacks = waiting[url] || [];
            delete waiting[url];
            callbacks.forEach(function (cb) { if (cb) cb(); });
        };
        document.head.appendChild(script);
    }

    function redrawDiagram() {
        var ui = window.App && (window.App._editorUi || window.App._instance);
        var graph = ui && ui.editor && ui.editor.graph;
        if (graph && typeof graph.refresh === 'function') graph.refresh();
    }

    mxStencilRegistry.allowEval = false;

    var getStencil = mxStencilRegistry.getStencil;
    mxStencilRegistry.getStencil = function (name) {
        var stencil = getStencil.apply(this, arguments);
        if (stencil == null && mxStencilRegistry.dynamicLoading && mxCellRenderer.defaultShapes[name] == null) {
            var base = mxStencilRegistry.getBasenameForStencil(name);
            var files = base != null ? mxStencilRegistry.libraries[base] : null;
            if (files != null) {
                files.forEach(function (file) {
                    if (/\.js$/i.test(file) && state[file] == null) loadShapePackage(file, redrawDiagram);
                });
            }
        }
        return stencil;
    };

    window.electrisimLoadShapePackage = loadShapePackage;
})();
