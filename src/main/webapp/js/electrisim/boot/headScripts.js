// Early head scripts of index.html, moved out of inline <script> blocks so the web build's
// Content-Security-Policy (src/main/webapp/_headers) can run without 'unsafe-inline' for scripts.
// Loaded as a classic script in <head>, where the inline blocks used to be, in the same order.

// ---- Leaflet for Map Editor - loaded on demand when Map Editor opens (see showMapEditorDialog) ----
        // Served from this site: company networks often block the CDNs, and the map did not open without them.
        window.loadLeafletForMapEditor = function() {
            if (window._leafletLoaded) return Promise.resolve();
            if (window._leafletLoading) return window._leafletLoading;
            var vendor = 'js/vendor/';
            function add(tag, props) {
                return new Promise(function(resolve, reject) {
                    var element = document.createElement(tag);
                    Object.keys(props).forEach(function(key) { element[key] = props[key]; });
                    element.onload = resolve;
                    element.onerror = function() { reject(new Error('Not loaded: ' + (props.src || props.href))); };
                    document.head.appendChild(element);
                });
            }
            window._leafletLoading = Promise.all([
                add('link', { rel: 'stylesheet', href: vendor + 'leaflet-1.9.4/leaflet.css' }),
                add('script', { src: vendor + 'leaflet-1.9.4/leaflet.js' })
            ]).then(function() {
                // The ruler is an extra: the map works without it
                return Promise.all([
                    add('link', { rel: 'stylesheet', href: vendor + 'leaflet-polylinemeasure-3.0.0/Leaflet.PolylineMeasure.css' }),
                    add('script', { src: vendor + 'leaflet-polylinemeasure-3.0.0/Leaflet.PolylineMeasure.js' })
                ]).catch(function(e) { console.warn('Map without the measuring tool:', e); });
            }).then(function() {
                window._leafletLoaded = true;
            }, function(e) {
                window._leafletLoading = null; // so that the next attempt loads it again
                throw e;
            });
            return window._leafletLoading;
        };
        window.showMapEditorDialog = window.showMapEditorDialog || function(retryCount) {
            retryCount = retryCount || 0;
            var ui = (window.App && (window.App._editorUi || window.App._instance)) ||
                (window.App && window.App._instance && window.App._instance.editor && window.App._instance.editor.editorUi) ||
                (window.App && window.App.main && typeof window.App.main === 'object' && window.App.main.editor && window.App.main.editor.editorUi);
            if (!ui) {
                if (retryCount < 3) {
                    setTimeout(function() { window.showMapEditorDialog(retryCount + 1); }, 500);
                    return;
                }
                alert('Please wait for the diagram to load, then try again.');
                return;
            }
            window.loadLeafletForMapEditor().then(function() {
                // import() resolves against this file (js/electrisim/boot/), not the page.
                return import('../dialogs/MapEditorDialog.js?v=2410318cb7');
            }).then(function(m) {
                new m.MapEditorDialog(ui).show();
            }).catch(function(e) {
                console.error('Map Editor load error:', e);
                alert('Map Editor failed to load. Check the browser console for details.');
            });
        };

// ---- mxGraph base path ----
        window.mxBasePath = 'mxgraph';
        window.mxClient = { basePath: 'mxgraph' };

// ---- INP diagnostics - opt-in only (?inpLog=1 or ?perfMonitor=1). ----
// Reports which interaction phase dominates so INP regressions can be attributed
// to input delay, handler work, or presentation instead of guessed at.
        (function() {
            var q = new URLSearchParams(window.location.search || '');
            if (q.get('inpLog') !== '1' && q.get('perfMonitor') !== '1') return;

            window.__electrisimInpLog = [];

            function report(metric) {
                var att = metric.attribution || {};
                var entry = {
                    inp: Math.round(metric.value),
                    rating: metric.rating,
                    target: att.interactionTarget || '(unknown)',
                    type: att.interactionType,
                    inputDelay: Math.round(att.inputDelay || 0),
                    processing: Math.round(att.processingDuration || 0),
                    presentation: Math.round(att.presentationDelay || 0)
                };
                window.__electrisimInpLog.push(entry);
                console.log(
                    '[INP] ' + entry.inp + 'ms (' + entry.rating + ') on ' + entry.target +
                    ' | input delay ' + entry.inputDelay +
                    'ms + processing ' + entry.processing +
                    'ms + presentation ' + entry.presentation + 'ms'
                );
            }

            window.dumpInpLog = function() {
                console.table(window.__electrisimInpLog);
                return window.__electrisimInpLog;
            };

            window.__electrisimReportInp = report;
            // Attribution build (not the base bundle) is what exposes inputDelay /
            // processingDuration / presentationDelay. Loaded with import() rather than an
            // inline module script, so the Content-Security-Policy needs no 'unsafe-inline'.
            import('https://unpkg.com/web-vitals@4.2.4/dist/web-vitals.attribution.js').then(function (m) {
                m.onINP(function (metric) { window.__electrisimReportInp(metric); }, { reportAllChanges: true });
            }).catch(function (e) { console.warn('[INP] web-vitals failed to load:', e); });
            console.log('[INP] diagnostics active - call dumpInpLog() for the full table');
        })();

// ---- MetaMask extension noise ----
        // Suppress MetaMask extension errors (extension injects into every page; failures are not from our app)
        window.addEventListener('unhandledrejection', function(e) {
            var msg = (e.reason && (e.reason.message || String(e.reason))) || '';
            if (/MetaMask|metamask|Failed to connect to MetaMask/i.test(msg)) {
                e.preventDefault();
                e.stopPropagation();
            }
        });
