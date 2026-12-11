// App loader of index.html (URL parameters, mxscript/mxmeta, the script load chain, App.main),
// moved out of an inline <script> block so the web build's Content-Security-Policy
// (src/main/webapp/_headers) can run without 'unsafe-inline' for scripts. It is a classic script
// loaded in <head> where the inline block used to be; its top-level names stay global.
// When you change this file, bump its ?v= in index.html.
        // URL Parameters handling
        var urlParams = (function() {
            var result = new Object();
            var params = window.location.search.slice(1).split('&');
            for (var i = 0; i < params.length; i++) {
                idx = params[i].indexOf('=');
                if (idx > 0) {
                    result[params[i].substring(0, idx)] = params[i].substring(idx + 1);
                }
            }
            return result;
        })();

        // Forces CDN caches by passing URL parameters via URL hash
        if (window.location.hash != null && window.location.hash.substring(0, 2) == '#P') {
            try {
                urlParams = JSON.parse(decodeURIComponent(window.location.hash.substring(2)));
                if (urlParams.hash != null) {
                    window.location.hash = urlParams.hash;
                }
            } catch (e) {
                // ignore
            }
        }

        // Global variables
        var mxIsElectron = window && window.process && window.process.type;

		// Redirects page if required
		if (urlParams['dev'] != '1')
		{
			(function()
			{
				var proto = window.location.protocol;
				
				if (!mxIsElectron)
				{
					var host = window.location.host;
		
					// Redirects apex, drive and rt to www
					if (host === 'draw.io' || host === 'rt.draw.io' || host === 'drive.draw.io')
					{
						host = 'www.draw.io';
					}
					
					var href = proto + '//' + host + window.location.href.substring(
							window.location.protocol.length +
							window.location.host.length + 2);
		
					// Redirects if href changes
					if (href != window.location.href)
					{
						window.location.href = href;
					}
				}
			})();
		}


		/**
		 * Adds meta tag to the page.
		 */
		 function mxmeta(name, content, httpEquiv)
		{
			try
			{
				var s = document.createElement('meta');
				
				if (name != null) 
				{
					s.setAttribute('name', name);
				}

				s.setAttribute('content', content);
				
				if (httpEquiv != null) 
				{
					s.setAttribute('http-equiv', httpEquiv);
				}

			  	var t = document.getElementsByTagName('meta')[0];
			  	t.parentNode.insertBefore(s, t);
			}
			catch (e)
			{
				// ignore
			}
		};      

        // Define mxGraph core dependencies
        const mxGraphDeps = [
            { src: 'mxgraph/mxClient.js' }
        ];

        // Define initialization scripts
        const initScripts = [
            { src: 'js/PreConfig.js' },
            { src: 'js/diagramly/Init.js' }
        ];

        // Define core scripts
        const coreScripts = [
            { src: 'js/json/json2.min.js' },
            { src: 'js/jscolor/jscolor.js' },
            { src: 'js/sanitizer/sanitizer.min.js' }
        ];

        // Define utility scripts
        const utilScripts = [
            { src: 'https://unpkg.com/ag-grid-community@31.3.2/dist/ag-grid-community.min.js' }
        ];

        // Define auth and subscription scripts (ES modules)
        const authScripts = [
            { src: 'https://js.stripe.com/v3/' },
            { src: 'js/electrisim/loginsubscription/stripe.js', type: 'module', async: true },
            { src: 'js/electrisim/loginsubscription/auth-handler.js', type: 'module', async: true },
            { src: 'js/electrisim/loginsubscription/stripe-subscription.js', type: 'module', async: true }
        ];

        // Add auth fallback functions for app.min.js compatibility
        window.isAuthenticated = window.isAuthenticated || function() {
            return !!localStorage.getItem('token');
        };
        
        window.getCurrentUser = window.getCurrentUser || function() {
            const userStr = localStorage.getItem('user');
            return userStr ? JSON.parse(userStr) : null;
        };

        // Define mxGraph scripts (dependent on mxClient)
        const mxGraphScripts = [
        //    { src: 'js/mxgraph/Init.js' }
        //    { src: 'js/mxgraph/Editor.js' },
         //   { src: 'js/mxgraph/Graph.js' },
        //    { src: 'js/mxgraph/Shapes.js' },
        //    { src: 'js/mxgraph/EditorUi.js' },
        //    { src: 'js/mxgraph/Actions.js' },
        //    { src: 'js/mxgraph/Toolbar.js' },
        //    { src: 'js/mxgraph/Menus.js' },
        //    { src: 'js/mxgraph/Format.js' },
        //    { src: 'js/mxgraph/Sidebar.js' },
        //    { src: 'js/mxgraph/Dialogs.js' }
        ];

        // Define application scripts (ES modules)
        const appScripts = [
            { src: 'js/electrisim/auth-globals.js' },
            { src: 'js/app.min.js?v=export-avail1' },
           // { src: 'js/extensions.min.js' },
           // { src: 'js/shapes.min.js' },
            { src: 'js/electrisim/dialogs/EditDataDialog.js', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/ComponentsDataDialog.js', type: 'module', async: true },
            { src: 'js/electrisim/utils/cellUtils.js', type: 'module', async: true },
            { src: 'js/electrisim/ensureSubscriptionFunctions.js', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/LoadFlowDialog.js?v=1.0', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/BessSizingDialog.js', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/RPCDialog.js', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/RPCResultsDialog.js', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/OptimalPowerFlowDialog.js', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/ContingencyDialog.js?v=2', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/ShortCircuitDialog.js', type: 'module', async: true },
            { src: 'js/electrisim/lineBaseDialog.js', type: 'module', async: true },
            { src: 'js/electrisim/LibraryDialogManager.js', type: 'module', async: true },
            { src: 'js/electrisim/lineLibraryDialog.js', type: 'module', async: true },
            { src: 'js/electrisim/externalGridDialog.js', type: 'module', async: true },
            { src: 'js/electrisim/generatorDialog.js', type: 'module', async: true },
            { src: 'js/electrisim/staticGeneratorDialog.js', type: 'module', async: true },
            { src: 'js/electrisim/windTurbineDialog.js?v=20261009sc', type: 'module', async: true },
            { src: 'js/electrisim/asymmetricStaticGeneratorDialog.js', type: 'module', async: true },
            { src: 'js/electrisim/busDialog.js', type: 'module', async: true },
            { src: 'js/electrisim/transformerBaseDialog.js', type: 'module', async: true },
            { src: 'js/electrisim/transformerLibraryDialog.js', type: 'module', async: true },
            { src: 'js/electrisim/threeWindingTransformerBaseDialog.js', type: 'module', async: true },
            { src: 'js/electrisim/threeWindingTransformerLibraryDialog.js', type: 'module', async: true },
            { src: 'js/electrisim/shuntReactorDialog.js', type: 'module', async: true },
            { src: 'js/electrisim/capacitorDialog.js', type: 'module', async: true },
            { src: 'js/electrisim/loadDialog.js', type: 'module', async: true },
            { src: 'js/electrisim/asymmetricLoadDialog.js', type: 'module', async: true },
            { src: 'js/electrisim/shortCircuit.js?v=9', type: 'module', async: true },
            { src: 'js/electrisim/arcFlash.js', type: 'module', async: true },
            { src: 'js/electrisim/motorStarting.js', type: 'module', async: true },
            { src: 'js/electrisim/transientStability.js', type: 'module', async: true },
            { src: 'js/electrisim/eigenvalueAnalysis.js', type: 'module', async: true },
            { src: 'js/electrisim/impedanceDialog.js', type: 'module', async: true },
            { src: 'js/electrisim/wardDialog.js', type: 'module', async: true },
            { src: 'js/electrisim/extendedWardDialog.js', type: 'module', async: true },
            { src: 'js/electrisim/motorDialog.js', type: 'module', async: true },
            { src: 'js/electrisim/storageDialog.js', type: 'module', async: true },
            { src: 'js/electrisim/OpenDss1phDialogs.js', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/RegControlDialog.js', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/CapControlDialog.js', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/StorageControllerDialog.js', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/WindTurbineControllerDialog.js?v=20260818c', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/WindTurbineDynamicControllerDialog.js', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/ParkControllerDialog.js?v=20261019c', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/PlantSupervisoryControllerDialog.js', type: 'module', async: true },
            { src: 'js/electrisim/SSCDialog.js', type: 'module', async: true },
            { src: 'js/electrisim/SVCDialog.js', type: 'module', async: true },
            { src: 'js/electrisim/TCSCDialog.js', type: 'module', async: true },
            { src: 'js/electrisim/dcLineDialog.js', type: 'module', async: true },
            { src: 'js/electrisim/configureAttributes.js', type: 'module', async: true },
            { src: 'js/electrisim/supportingFunctions.js?v=cap-loss1', type: 'module', async: true },
            { src: 'js/electrisim/loadFlow.js?v=14', type: 'module', async: true },
            { src: 'js/electrisim/loadflowOpenDss.js?v=6', type: 'module', async: true },
            { src: 'js/electrisim/bessSizing.js', type: 'module', async: true },
            { src: 'js/electrisim/gridCodePqAnalysis.js?v=pq20261109a', type: 'module', async: true },
            { src: 'js/electrisim/gridCodeVqAnalysis.js?v=vq20261109a', type: 'module', async: true },
            { src: 'js/electrisim/optimalPowerFlow.js', type: 'module', async: true },
            { src: 'js/electrisim/shortCircuit.js?v=9', type: 'module', async: true },
            { src: 'js/electrisim/contingencyAnalysis.js?v=3', type: 'module', async: true },
            { src: 'js/electrisim/dataCenterSiteScreening.js', type: 'module', async: true },
            { src: 'js/electrisim/protectionCoordination.js', type: 'module', async: true },
            { src: 'js/electrisim/dgInterconnection.js', type: 'module', async: true }
        ];

        function checkAllLoaded() {
            if (mxScriptsLoaded && mxWinLoaded) {
                try {
                    // Remove loading screen first
                    var geInfo = document.getElementById('geInfo');
                    if (geInfo != null) {
                        geInfo.parentNode.removeChild(geInfo);
                    }
                    
                    if (typeof App !== 'undefined' && App.main) {
                        App.main(function(app) {
                            window.App._instance = app;
                            window.App._editorUi = app;
                            if (app && app.editor) {
                                window.App.main.editor = app.editor;
                            }
                            if (typeof window.initializePerformanceOptimizers === 'function' &&
                                app && app.editor && app.editor.graph) {
                                window.initializePerformanceOptimizers(app.editor.graph);
                            }
                            // Connection Lock: line ends snap to busbars and stay connected (Simulate > Connection Lock).
                            // import() resolves against this file (js/electrisim/boot/), not the page.
                            import('../connectionLock.js?v=1')
                                .then(function (m) { m.installConnectionLock(app); })
                                .catch(function (e) { console.warn('Connection Lock not installed:', e); });
                        });
                    }
                } catch (e) {
                    console.error('Error in checkAllLoaded:', e);
                }
            }
        }

        function mxscript(src, onLoad, id, dataAppKey, noWrite, type) {
            type = type || 'text/javascript';
            var defer = onLoad == null && !noWrite;
            
            if ((urlParams['dev'] != '1' && typeof document.createElement('canvas').getContext === "function") ||
                onLoad != null || noWrite) {
                var s = document.createElement('script');
                s.setAttribute('type', type);
                s.setAttribute('src', src);
                if (defer) s.setAttribute('defer', 'true');
                if (id != null) s.setAttribute('id', id);
                if (dataAppKey != null) s.setAttribute('data-app-key', dataAppKey);
                
                if (onLoad != null) {
                    var r = false;
                    s.onload = s.onreadystatechange = function() {
                        if (!r && (!this.readyState || this.readyState == 'complete')) {
                            r = true;
                            onLoad();
                        }
                    };
                }
                
                var t = document.getElementsByTagName('script')[0];
                t.parentNode.insertBefore(s, t);
            } else {
                document.write('<script src="' + src + '"' + 
                    ((id != null) ? ' id="' + id +'" ' : '') +
                    ((dataAppKey != null) ? ' data-app-key="' + dataAppKey +'" ' : '') + 
                    '></scr' + 'ipt>');
            }
        }

		/**
		 * Asynchronously adds scripts to the page.
		 */
		 function mxinclude(src)
		{
			var g = document.createElement('script');
			g.type = 'text/javascript';
			g.async = true;
			g.src = src;
			
		    var s = document.getElementsByTagName('script')[0];
		    s.parentNode.insertBefore(g, s);
		};
        // Sequential script loading function
        function loadScriptSequence(scripts, onComplete) {
            let index = 0;
            function loadNext() {
                if (index < scripts.length) {
                    const script = scripts[index];
                    mxscript(script.src, function() {
                        index++;
                        loadNext();
                    }, null, null, false, script.type || 'text/javascript');
                } else if (onComplete) {
                    onComplete();
                }
            }
            loadNext();
        }

        // Custom loading system disabled to prevent conflicts with original draw.io loading
        // The original draw.io loading system below will handle all script loading
        /*
        // Start loading scripts
        (function() {
            // Load XLSX library first
            mxscript('https://unpkg.com/xlsx-style@0.8.13/dist/xlsx.full.min.js');

            // Load core dependencies
            loadScriptSequence(mxGraphDeps, function() {
                // Load initialization scripts
                loadScriptSequence(initScripts, function() {
                    // Load core scripts
                    loadScriptSequence(coreScripts, function() {
                        // Load utility scripts
                        loadScriptSequence(utilScripts, function() {
                            // Load auth scripts
                            loadScriptSequence(authScripts, function() {
                                // Load mxGraph scripts
                                loadScriptSequence(mxGraphScripts, function() {
                                    // Load application scripts
                                    loadScriptSequence(appScripts, function() {


                                        mxScriptsLoaded = true;
                                        checkAllLoaded();
                                    });
                                });
                            });
                        });
                    });
                });
            });

            var name = 'electrisim.com';
            mxmeta('apple-mobile-web-app-title', name);
            mxmeta('application-name', name);

            if (mxIsElectron) {
                mxmeta(null, 'default-src \'self\' \'unsafe-inline\'; connect-src \'self\' https://*.draw.io https://fonts.googleapis.com https://fonts.gstatic.com; img-src * data:; media-src *; font-src *; style-src-elem \'self\' \'unsafe-inline\' https://fonts.googleapis.com', 'Content-Security-Policy');
            }
        })();
        */
        
        // Meta tags for app
        var name = 'electrisim.com';
        mxmeta('apple-mobile-web-app-title', name);
        mxmeta('application-name', name);

        if (mxIsElectron) {
            mxmeta(null, 'default-src \'self\' \'unsafe-inline\'; connect-src \'self\' https://*.draw.io https://fonts.googleapis.com https://fonts.gstatic.com; img-src * data:; media-src *; font-src *; style-src-elem \'self\' \'unsafe-inline\' https://fonts.googleapis.com', 'Content-Security-Policy');
        }

		// Checks for local storage
		var isLocalStorage = false;
		
		try
		{
			isLocalStorage = urlParams['local'] != '1' && typeof(localStorage) != 'undefined';
		}
		catch (e)
		{
			// ignored
		}

		var mxScriptsLoaded = false, mxWinLoaded = false;
		
		window.onload = function() {
            mxWinLoaded = true;
            checkAllLoaded();
        };
		
		var t0 = new Date();

		// Changes paths for local development environment
		if (urlParams['dev'] == '1')
		{
			// Used to request grapheditor/mxgraph sources in dev mode
			var mxDevUrl = document.location.protocol + '//devhost.jgraph.com/mxgraph2';
			
			// Used to request draw.io sources in dev mode
			var drawDevUrl = document.location.protocol + '//devhost.jgraph.com/drawio/src/main/webapp/';
			
			if (document.location.protocol == 'file:')
			{
				mxDevUrl = '../../../../../mxgraph2';
				drawDevUrl = './';
				
				// Forces includes for dev environment in node.js
				mxForceIncludes = true;
			}
			

			var geBasePath = mxDevUrl + '/javascript/examples/grapheditor/www/js';
			var mxBasePath = mxDevUrl + '/javascript/src';
			
			mxscript(drawDevUrl + 'js/PreConfig.js');
			mxscript(drawDevUrl + 'js/diagramly/Init.js');
			mxscript(geBasePath + '/Init.js');
			mxscript(mxDevUrl + '/javascript/src/js/mxClient.js');
			
			// Adds all JS code that depends on mxClient. This indirection via Devel.js is
			// required in some browsers to make sure mxClient.js (and the files that it
			// loads asynchronously) are available when the code loaded in Devel.js runs.
			mxscript(drawDevUrl + 'js/diagramly/Devel.js');
			
			// Electron
			if (mxIsElectron)
			{
				mxscript('js/diagramly/DesktopLibrary.js');
				mxscript('js/diagramly/ElectronApp.js');
			}
			
			mxscript(drawDevUrl + 'js/PostConfig.js');
		}
		else
		{
			(function()
			{
				var hostName = window.location.hostname;
				
				// Supported domains are *.draw.io and the packaged version in Quip
				var supportedDomain = (hostName.substring(hostName.length - 8, hostName.length) === '.draw.io') ||
					(hostName.substring(hostName.length - 13, hostName.length) === '.diagrams.net');
					(hostName.substring(hostName.length - 17, hostName.length) === '.quipelements.com');

									
				function loadAppJS()				
				{
					// XLSX deferred - loaded on demand via requestIdleCallback (see end of loadElectrisimScripts)

					// Load AG Grid library before app.min.js
					mxscript('https://unpkg.com/ag-grid-community@31.3.2/dist/ag-grid-community.min.js', function()
					{
                        // Load auth-globals.js BEFORE app.min.js
                    mxscript('js/electrisim/auth-globals.js', function()
                    {
						// PERFORMANCE: Patches temporarily disabled due to rendering issues
						// TODO: Need safer, more conservative performance optimizations
						// mxscript('js/electrisim/core-performance-patch.js', function() {
						(function() {
							console.log('⚠️ Core performance patches disabled - using original rendering');
							
							// Use async loading for app.min.js to prevent blocking
							var appScript = document.createElement('script');
							appScript.src = 'js/app.min.js?v=export-avail1';
							appScript.async = false; // Maintain execution order but don't block parsing
							appScript.defer = true;
							appScript.onload = function() {
							// Use browser print dialog for PDF export (exp.draw.io is deprecated; no external server needed)
							if (typeof EditorUi !== 'undefined') {
								EditorUi.prototype.printPdfExport = true;
							}
							console.log('✅ app.min.js loaded, starting to load Electrisim scripts');
							
							function appendDrawioGlobalsBridge() {
							// Bridge mx* from classic global scope to window for ES modules (transformer terminal labels, etc.)
							var bridgeScript = document.createElement('script');
							bridgeScript.src = 'js/electrisim/utils/drawioGlobalsBridge.js';
							bridgeScript.async = false;
							bridgeScript.onload = function () {
								startElectrisimModules();
							};
							bridgeScript.onerror = function () {
								console.warn('drawioGlobalsBridge.js failed; ES modules may miss mxShape');
								startElectrisimModules();
							};
							document.head.appendChild(bridgeScript);
							}
							var emptyImageFix = document.createElement('script');
							emptyImageFix.src = 'js/electrisim/utils/mxSvgCanvasEmptyImageFix.js';
							emptyImageFix.async = false;
							// Shape packages as <script> elements instead of eval() (Content-Security-Policy without
							// 'unsafe-eval', see stencilScriptLoader.js); the electrical shapes load before the first diagram.
							function loadShapePackages() {
								var stencilLoader = document.createElement('script');
								stencilLoader.src = 'js/electrisim/utils/stencilScriptLoader.js?v=1';
								stencilLoader.async = false;
								stencilLoader.onload = function () {
									if (typeof window.electrisimLoadShapePackage === 'function') {
										window.electrisimLoadShapePackage(SHAPES_PATH + '/mxElectrical.js', appendDrawioGlobalsBridge);
									} else {
										appendDrawioGlobalsBridge();
									}
								};
								stencilLoader.onerror = function () {
									console.warn('stencilScriptLoader.js failed; shape packages load with eval()');
									appendDrawioGlobalsBridge();
								};
								document.head.appendChild(stencilLoader);
							}
							emptyImageFix.onload = loadShapePackages;
							emptyImageFix.onerror = function () {
								console.warn('mxSvgCanvasEmptyImageFix.js failed; empty SVG image hrefs may error');
								loadShapePackages();
							};
							document.head.appendChild(emptyImageFix);
							
							function startElectrisimModules() {
							
							// Terminal labels: hook draw.io redraw in classic scope (mxShape is a bare global here).
							// ES module assigns window.__electrisimPaintTrafoLabels when dialogInitializer loads.
							(function electrisimTrafoRedrawHook() {
								if (window.__electrisimTrafoRedrawHooked) {
									return;
								}
								var S = typeof mxShape !== 'undefined' ? mxShape : window.__drawio_mxShape;
								var R = typeof mxCellRenderer !== 'undefined' ? mxCellRenderer : window.__drawio_mxCellRenderer;
								if (!S || !S.prototype || !S.prototype.redraw) {
									console.warn('Electrisim: mxShape not found; transformer terminal labels hook skipped');
									return;
								}
								window.__electrisimTrafoRedrawHooked = true;
								var oShape = S.prototype.redraw;
								S.prototype.redraw = function () {
									oShape.apply(this, arguments);
									var fn = window.__electrisimPaintTrafoLabels;
									if (fn && this.state) {
										try {
											fn(this.state);
										} catch (err) {
											console.warn('Electrisim trafo labels (mxShape):', err);
										}
									}
								};
								if (R && R.prototype && R.prototype.redraw) {
									var oCell = R.prototype.redraw;
									R.prototype.redraw = function (state, force, rendering) {
										oCell.apply(this, arguments);
										var fn = window.__electrisimPaintTrafoLabels;
										if (fn && state) {
											try {
												fn(state);
											} catch (err2) {
												console.warn('Electrisim trafo labels (mxCellRenderer):', err2);
											}
										}
									};
								}
							})();
							
							// Load Electrisim custom scripts after app.min.js
							// PERFORMANCE: Load performance utils first, then other modules
                            // Load published .js paths only; keep readable source in git and use git checkout to undo local minify if needed.
                            var electrisimScripts = [
								// Load SAFE performance optimizer FIRST
								'js/electrisim/safe-performance-optimizer.js',
								'js/electrisim/resizableDialogs.js',
								'js/electrisim/templateGallery.js?v=1',
								'js/electrisim/navigatorMap.js?v=1',
								'js/electrisim/lazy-loader.js',
								// Then load performance utilities
								'js/electrisim/utils/domCache.js',
								'js/electrisim/utils/batchDOM.js',
								'js/electrisim/utils/performanceTracker.js',
								'js/electrisim/utils/performanceUtils.js',
								'js/electrisim/utils/pageVisibilityManager.js',
								'js/electrisim/utils/performanceMonitor.js',
								'js/electrisim/utils/autoInitOptimizers.js',
								// Then load other utilities and dialogs
								'js/electrisim/dialogs/EditDataDialog.js',
                                'js/electrisim/results/resultBoxes.js?v=40',
                                'js/electrisim/results/flowDirectionVisualization.js?v=15',
                                'js/electrisim/results/loadFlowAnimation.js?v=13',
                                'js/electrisim/results/loadFlowColouring.js?v=1',
                                'js/electrisim/results/timeSeriesPlayback.js?v=1',
                                'js/electrisim/results/faultCurrentWaveform.js?v=2',
                                'js/electrisim/results/networkHealthDashboard.js?v=7',
                                'js/electrisim/utils/snapshotStore.js?v=2',
                                'js/electrisim/results/scenarioCompare.js?v=2',
                                'js/electrisim/results/lineCurrentCharacteristic.js?v=5',
                                'js/electrisim/results/engineeringReport.js?v=8',
                                'js/electrisim/dialogs/ComponentsDataDialog.js',
								'js/electrisim/utils/cellUtils.js',
								'js/electrisim/utils/networkPreparation.js',
                                'js/electrisim/ensureSubscriptionFunctions.js',
                                'js/electrisim/dialogs/dialogInitializer.js?v=4',
								'js/electrisim/dialogs/BessSizingDialog.js',
								'js/electrisim/dialogs/RPCDialog.js',
								'js/electrisim/dialogs/RPCResultsDialog.js',
								'js/electrisim/dialogs/GridCodePqDialog.js?v=pq20261102',
								'js/electrisim/dialogs/GridCodePqResultsDialog.js?v=pq20261109a',
								'js/electrisim/dialogs/GridCodeVqDialog.js',
								'js/electrisim/dialogs/GridCodeVqResultsDialog.js?v=vq20261109a',
								'js/electrisim/dialogs/DiagnosticReportDialog.js',
								'js/electrisim/dialogs/OptimalPowerFlowDialog.js',
								'js/electrisim/dialogs/OptimalPowerFlowResultsDialog.js',
								'js/electrisim/dialogs/TimeSeriesSimulationDialog.js?v=3',
								'js/electrisim/dialogs/TimeSeriesSimulationResultsDialog.js?v=2',
								'js/electrisim/dialogs/TransientStabilityDialog.js',
								'js/electrisim/dialogs/TransientStabilityResultsDialog.js',
								'js/electrisim/dialogs/EigenvalueAnalysisDialog.js',
								'js/electrisim/dialogs/EigenvalueResultsDialog.js',
								'js/electrisim/dialogs/ContingencyDialog.js?v=2',
								'js/electrisim/dialogs/ShortCircuitDialog.js',
								'js/electrisim/lineBaseDialog.js',
								'js/electrisim/LibraryDialogManager.js',
								'js/electrisim/lineLibraryDialog.js',
								'js/electrisim/externalGridDialog.js',
								'js/electrisim/generatorDialog.js',
								'js/electrisim/staticGeneratorDialog.js',
								'js/electrisim/windTurbineDialog.js?v=20261009sc',
								'js/electrisim/asymmetricStaticGeneratorDialog.js',
								'js/electrisim/busDialog.js',
								'js/electrisim/transformerBaseDialog.js',
								'js/electrisim/transformerLibraryDialog.js',
								'js/electrisim/threeWindingTransformerBaseDialog.js',
								'js/electrisim/threeWindingTransformerLibraryDialog.js',
								'js/electrisim/shuntReactorDialog.js',
								'js/electrisim/capacitorDialog.js',
								'js/electrisim/loadDialog.js',
								'js/electrisim/asymmetricLoadDialog.js',
								'js/electrisim/shortCircuit.js?v=9',
								'js/electrisim/impedanceDialog.js',
								'js/electrisim/wardDialog.js',
								'js/electrisim/extendedWardDialog.js',
								'js/electrisim/motorDialog.js',
								'js/electrisim/storageDialog.js',
								'js/electrisim/OpenDss1phDialogs.js',
								'js/electrisim/dialogs/RegControlDialog.js',
								'js/electrisim/dialogs/CapControlDialog.js',
								'js/electrisim/dialogs/StorageControllerDialog.js',
								'js/electrisim/dialogs/WindTurbineControllerDialog.js?v=20260818c',
								'js/electrisim/dialogs/WindTurbineDynamicControllerDialog.js',
								'js/electrisim/dialogs/ParkControllerDialog.js?v=20261019c',
								'js/electrisim/dialogs/PlantSupervisoryControllerDialog.js',
								'js/electrisim/SSCDialog.js',
								'js/electrisim/SVCDialog.js',
								'js/electrisim/TCSCDialog.js',
								'js/electrisim/dcLineDialog.js',
								'js/electrisim/configureAttributes.js',
								// MapEditorDialog.js is pulled in by mapInitializer.js's static import
								'js/electrisim/map/mapInitializer.js?v=2',
								'js/electrisim/supportingFunctions.js?v=cap-loss1',
								'js/electrisim/loadFlow.js?v=14',
								'js/electrisim/loadflowOpenDss.js?v=6',
								'js/electrisim/optimalPowerFlow.js',
								'js/electrisim/timeSeriesSimulation.js',
								'js/electrisim/contingencyAnalysis.js?v=3',
								'js/electrisim/dataCenterSiteScreening.js'
                                // Loaded on demand by their menu actions in app.min.js, which
                                // fall back to import() when the global is not defined yet:
                                // arcFlash, motorStarting, transientStability, eigenvalueAnalysis,
                                // protectionCoordination, bessSizing, bessPreliminaryDesign, gridCodePqAnalysis, gridCodeVqAnalysis, dgInterconnection, bessDispatchReversal
                            ];
							
							// Auth scripts (Stripe, etc.) - deferred until after Electrisim scripts for faster initial load
							var authScripts = [
								'https://js.stripe.com/v3/',
								'js/electrisim/loginsubscription/stripe.js',
								'js/electrisim/loginsubscription/auth-handler.js',
								'js/electrisim/loginsubscription/stripe-subscription.js'
							];
							
							function loadAuthScripts(index) {
								if (index < authScripts.length) {
									var script = document.createElement('script');
									if (index > 0) script.type = 'module';
									script.src = authScripts[index];
									script.onload = function() {
										loadAuthScripts(index + 1);
									};
									script.onerror = function() {
										if (index === 0) {
											console.warn('Stripe SDK script failed to load (e.g. ad blocker or network). Subscription/checkout will use redirect flow.');
											window._stripeScriptFailed = true;
										}
										loadAuthScripts(index + 1);
									};
									document.head.appendChild(script);
								} else {
									// Defer XLSX - load during idle (Excel import/export)
									var loadXLSXDeferred = function() {
										if (window.XLSX) return;
										var s = document.createElement('script');
										s.src = 'https://unpkg.com/xlsx-style@0.8.13/dist/xlsx.full.min.js';
										s.async = true;
										document.head.appendChild(s);
									};
									if (typeof requestIdleCallback !== 'undefined') {
										requestIdleCallback(function() { loadXLSXDeferred(); }, { timeout: 3000 });
									} else {
										setTimeout(loadXLSXDeferred, 3000);
									}
								}
							}
							
							// Improved Electrisim script loading with better error handling and batching
							// Load scripts in parallel batches to prevent UI blocking.
							// Each script is retried up to 2× with backoff on transient load failures
							// (network hiccup / brief 5xx). ES modules cache fetch failures by URL,
							// so retries append a unique query string to force a fresh fetch.
							var ELECTRISIM_MAX_ATTEMPTS = 3; // 1 initial + 2 retries
							var ELECTRISIM_RETRY_DELAYS_MS = [300, 1000];
							function loadElectrisimScripts(index) {
								if (index < electrisimScripts.length) {
									// Load critical scripts first (performance utils, then others)
									const batchSize = index === 0 ? 1 : (index === 1 ? 2 : 5); // Load performanceUtils first, then visibility manager and monitor together
									const batch = electrisimScripts.slice(index, index + batchSize);
									let settled = 0;
									
									function onScriptSettled() {
										settled++;
										if (settled === batch.length) {
											// Use setTimeout to yield to UI thread between batches
											setTimeout(function() {
												loadElectrisimScripts(index + batch.length);
											}, 0);
										}
									}
									
									function loadOne(scriptSrc, attempt) {
										var script = document.createElement('script');
										script.type = 'module';
										script.async = true; // Allow parallel loading
										// First attempt: clean URL so HTTP cache and <link rel="modulepreload"> hits work.
										// Retries: cache-bust to bypass the module fetch-failure cache for that URL.
										if (attempt > 0) {
											var sep = scriptSrc.indexOf('?') === -1 ? '?' : '&';
											script.src = scriptSrc + sep + '_r=' + attempt + '_' + Date.now();
										} else {
											script.src = scriptSrc;
										}
										
										script.onload = function() {
											if (attempt > 0) {
												console.log('Script recovered after retry:', scriptSrc, 'attempt', attempt);
											}
											onScriptSettled();
										};
										
										script.onerror = function(e) {
											var nextAttempt = attempt + 1;
											if (nextAttempt < ELECTRISIM_MAX_ATTEMPTS) {
												var delay = ELECTRISIM_RETRY_DELAYS_MS[attempt] || 1000;
												console.warn('Script load failed, retrying (' + nextAttempt + '/' + (ELECTRISIM_MAX_ATTEMPTS - 1) + ') in ' + delay + 'ms:', scriptSrc);
												setTimeout(function() { loadOne(scriptSrc, nextAttempt); }, delay);
											} else {
												console.error('Script load failed after ' + ELECTRISIM_MAX_ATTEMPTS + ' attempts:', scriptSrc, e);
												onScriptSettled();
											}
										};
										
										document.head.appendChild(script);
									}
									
									batch.forEach(function(scriptSrc) {
										loadOne(scriptSrc, 0);
									});
								} else {
									// Electrisim scripts done - now load deferred auth (Stripe) for faster initial load
									loadAuthScripts(0);
									mxScriptsLoaded = true;
									checkAllLoaded();
								}
							}
							
							// Start loading Electrisim scripts first (Stripe deferred until after)
							loadElectrisimScripts(0);
							
							} // end startElectrisimModules
							
							}; // Close app.min.js onload function
							
							document.head.appendChild(appScript);
							console.log('🚀 app.min.js loading started');
							
						})(); // Close immediate function
					}); // Close auth-globals.js callback
					}); // Close ag-grid callback
							
					if (!supportedDomain)
					{
						mxscript('js/PostConfig.js');
					}
					
					// Electron
					if (mxIsElectron)
					{
						mxscript('js/diagramly/DesktopLibrary.js', function()
						{
							mxscript('js/diagramly/ElectronApp.js', function()
							{
								mxscript('js/extensions.min.js', function()
								{
									mxscript('js/stencils.min.js', function()
									{
										mxscript('js/shapes.min.js', function()
										{
											mxscript('js/PostConfig.js');
										});
									});
								});
							});
						});
					}
				};
				
				if (!supportedDomain || mxIsElectron)
				{
					mxscript('js/PreConfig.js', loadAppJS);
				}
				else
				{
					loadAppJS();
				}
			})();
		}

        // Basic error handling
        window.onerror = function() {
            var status = document.getElementById('geStatus');
            if (status != null) {
                status.innerHTML = 'Page is loading.';
            }
        };
