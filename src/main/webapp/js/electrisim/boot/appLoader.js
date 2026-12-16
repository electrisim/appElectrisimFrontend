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
            { src: 'js/electrisim/loginsubscription/stripe.js?v=cfb5ee2f27', type: 'module', async: true },
            { src: 'js/electrisim/loginsubscription/auth-handler.js?v=81d9557f42', type: 'module', async: true },
            { src: 'js/electrisim/loginsubscription/stripe-subscription.js?v=3e50c9e4e3', type: 'module', async: true }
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
            { src: 'js/electrisim/auth-globals.js?v=4c15c9ad41' },
            { src: 'js/app.min.js?v=export-avail1' },
           // { src: 'js/extensions.min.js' },
           // { src: 'js/shapes.min.js' },
            { src: 'js/electrisim/dialogs/EditDataDialog.js?v=f1bbab707c', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/ComponentsDataDialog.js?v=08346d82c7', type: 'module', async: true },
            { src: 'js/electrisim/utils/cellUtils.js?v=e1ada76491', type: 'module', async: true },
            { src: 'js/electrisim/ensureSubscriptionFunctions.js?v=7aba60afee', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/LoadFlowDialog.js?v=25eba8c002', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/BessSizingDialog.js?v=97b6f4b63e', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/RPCDialog.js?v=a3d62607bf', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/RPCResultsDialog.js?v=ddebf02402', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/OptimalPowerFlowDialog.js?v=16bf1a9a6c', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/ContingencyDialog.js?v=494ed560ca', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/ShortCircuitDialog.js?v=23b17919ea', type: 'module', async: true },
            { src: 'js/electrisim/lineBaseDialog.js?v=2a8ca5ffee', type: 'module', async: true },
            { src: 'js/electrisim/LibraryDialogManager.js?v=f6d0b5ae29', type: 'module', async: true },
            { src: 'js/electrisim/lineLibraryDialog.js?v=5adfa03d7e', type: 'module', async: true },
            { src: 'js/electrisim/externalGridDialog.js?v=22828ce51d', type: 'module', async: true },
            { src: 'js/electrisim/generatorDialog.js?v=4c99c2acf4', type: 'module', async: true },
            { src: 'js/electrisim/staticGeneratorDialog.js?v=2106b8ffc8', type: 'module', async: true },
            { src: 'js/electrisim/windTurbineDialog.js?v=6a65022d2d', type: 'module', async: true },
            { src: 'js/electrisim/asymmetricStaticGeneratorDialog.js?v=fce1c70509', type: 'module', async: true },
            { src: 'js/electrisim/busDialog.js?v=87e38854d9', type: 'module', async: true },
            { src: 'js/electrisim/transformerBaseDialog.js?v=604d156cc3', type: 'module', async: true },
            { src: 'js/electrisim/transformerLibraryDialog.js?v=f47aaf90ee', type: 'module', async: true },
            { src: 'js/electrisim/threeWindingTransformerBaseDialog.js?v=6dd596e0ae', type: 'module', async: true },
            { src: 'js/electrisim/threeWindingTransformerLibraryDialog.js?v=9365eb67f9', type: 'module', async: true },
            { src: 'js/electrisim/shuntReactorDialog.js?v=b7833a8f0d', type: 'module', async: true },
            { src: 'js/electrisim/capacitorDialog.js?v=e5c2e13d80', type: 'module', async: true },
            { src: 'js/electrisim/loadDialog.js?v=5268549fb6', type: 'module', async: true },
            { src: 'js/electrisim/asymmetricLoadDialog.js?v=e20166f636', type: 'module', async: true },
            { src: 'js/electrisim/shortCircuit.js?v=e404db564b', type: 'module', async: true },
            { src: 'js/electrisim/arcFlash.js?v=2cc7668a06', type: 'module', async: true },
            { src: 'js/electrisim/motorStarting.js?v=1fbe18f8d0', type: 'module', async: true },
            { src: 'js/electrisim/transientStability.js?v=34e0aa87b0', type: 'module', async: true },
            { src: 'js/electrisim/eigenvalueAnalysis.js?v=a98c0e5511', type: 'module', async: true },
            { src: 'js/electrisim/impedanceDialog.js?v=d9fe9fe128', type: 'module', async: true },
            { src: 'js/electrisim/wardDialog.js?v=43a6966ad2', type: 'module', async: true },
            { src: 'js/electrisim/extendedWardDialog.js?v=29c117dcb2', type: 'module', async: true },
            { src: 'js/electrisim/motorDialog.js?v=0560369278', type: 'module', async: true },
            { src: 'js/electrisim/storageDialog.js?v=3b00b78302', type: 'module', async: true },
            { src: 'js/electrisim/OpenDss1phDialogs.js?v=a34dd72adc', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/RegControlDialog.js?v=b9850075cb', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/CapControlDialog.js?v=b7db97225b', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/StorageControllerDialog.js?v=8196f71d80', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/WindTurbineControllerDialog.js?v=cc05663e02', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/WindTurbineDynamicControllerDialog.js?v=74e2d4b1fc', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/ParkControllerDialog.js?v=bd87e49a8c', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/PlantSupervisoryControllerDialog.js?v=587b82cf98', type: 'module', async: true },
            { src: 'js/electrisim/SSCDialog.js?v=5f4ecc8969', type: 'module', async: true },
            { src: 'js/electrisim/SVCDialog.js?v=0a64f4a5d9', type: 'module', async: true },
            { src: 'js/electrisim/TCSCDialog.js?v=30882e4f5d', type: 'module', async: true },
            { src: 'js/electrisim/dcLineDialog.js?v=0d10db436e', type: 'module', async: true },
            { src: 'js/electrisim/configureAttributes.js?v=61650ab49b', type: 'module', async: true },
            { src: 'js/electrisim/supportingFunctions.js?v=a7ee3c82b0', type: 'module', async: true },
            { src: 'js/electrisim/loadFlow.js?v=b35c1a07e3', type: 'module', async: true },
            { src: 'js/electrisim/loadflowOpenDss.js?v=03ecaaeae5', type: 'module', async: true },
            { src: 'js/electrisim/bessSizing.js?v=e85b0c3083', type: 'module', async: true },
            { src: 'js/electrisim/gridCodePqAnalysis.js?v=53f6defc7a', type: 'module', async: true },
            { src: 'js/electrisim/gridCodeVqAnalysis.js?v=edeb67f050', type: 'module', async: true },
            { src: 'js/electrisim/optimalPowerFlow.js?v=b405f51809', type: 'module', async: true },
            { src: 'js/electrisim/shortCircuit.js?v=e404db564b', type: 'module', async: true },
            { src: 'js/electrisim/contingencyAnalysis.js?v=f926c5c03a', type: 'module', async: true },
            { src: 'js/electrisim/dataCenterSiteScreening.js?v=985801ca13', type: 'module', async: true },
            { src: 'js/electrisim/protectionCoordination.js?v=16942c5d1c', type: 'module', async: true },
            { src: 'js/electrisim/dgInterconnection.js?v=0a92f51359', type: 'module', async: true }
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
                            import('../connectionLock.js?v=b124a1fd18')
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
                    mxscript('js/electrisim/auth-globals.js?v=4c15c9ad41', function()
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
							bridgeScript.src = 'js/electrisim/utils/drawioGlobalsBridge.js?v=2254e6279a';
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
							emptyImageFix.src = 'js/electrisim/utils/mxSvgCanvasEmptyImageFix.js?v=cd7cc7b3b2';
							emptyImageFix.async = false;
							// Shape packages as <script> elements instead of eval() (Content-Security-Policy without
							// 'unsafe-eval', see stencilScriptLoader.js); the electrical shapes load before the first diagram.
							function loadShapePackages() {
								var stencilLoader = document.createElement('script');
								stencilLoader.src = 'js/electrisim/utils/stencilScriptLoader.js?v=e53ce70c30';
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
								'js/electrisim/safe-performance-optimizer.js?v=f01df738e9',
								'js/electrisim/resizableDialogs.js?v=9e1495eac9',
								'js/electrisim/templateGallery.js?v=6754e30215',
								'js/electrisim/navigatorMap.js?v=330b3ba57a',
								'js/electrisim/lazy-loader.js?v=cc30b8c77a',
								// Then load performance utilities
								'js/electrisim/utils/domCache.js?v=8473986efb',
								'js/electrisim/utils/batchDOM.js?v=1c60258e5d',
								'js/electrisim/utils/performanceTracker.js?v=ecdf26b277',
								'js/electrisim/utils/performanceUtils.js?v=a20d63139d',
								'js/electrisim/utils/pageVisibilityManager.js?v=2752a39221',
								'js/electrisim/utils/performanceMonitor.js?v=d25c00b5e4',
								'js/electrisim/utils/autoInitOptimizers.js?v=648561288e',
								// Then load other utilities and dialogs
								'js/electrisim/dialogs/EditDataDialog.js?v=f1bbab707c',
                                'js/electrisim/results/resultBoxes.js?v=e248e6b78f',
                                'js/electrisim/results/flowDirectionVisualization.js?v=01cd66b48d',
                                'js/electrisim/results/loadFlowAnimation.js?v=344c08e031',
                                'js/electrisim/results/loadFlowColouring.js?v=e80345933c',
                                'js/electrisim/results/timeSeriesPlayback.js?v=0d4e6b7cdb',
                                'js/electrisim/results/faultCurrentWaveform.js?v=4889b10f85',
                                'js/electrisim/results/networkHealthDashboard.js?v=f25a1e1bf6',
                                'js/electrisim/utils/snapshotStore.js?v=f799ae0621',
                                'js/electrisim/results/scenarioCompare.js?v=27f519ffcf',
                                'js/electrisim/results/lineCurrentCharacteristic.js?v=7cb65af46a',
                                'js/electrisim/results/engineeringReport.js?v=7f52d05769',
                                'js/electrisim/dialogs/ComponentsDataDialog.js?v=08346d82c7',
								'js/electrisim/utils/cellUtils.js?v=e1ada76491',
								'js/electrisim/utils/networkPreparation.js?v=2eee45f63b',
                                'js/electrisim/ensureSubscriptionFunctions.js?v=7aba60afee',
                                'js/electrisim/dialogs/dialogInitializer.js?v=0585f05f35',
								'js/electrisim/dialogs/BessSizingDialog.js?v=97b6f4b63e',
								'js/electrisim/dialogs/RPCDialog.js?v=a3d62607bf',
								'js/electrisim/dialogs/RPCResultsDialog.js?v=ddebf02402',
								'js/electrisim/dialogs/GridCodePqDialog.js?v=4085da24b6',
								'js/electrisim/dialogs/GridCodePqResultsDialog.js?v=9509ad910f',
								'js/electrisim/dialogs/GridCodeVqDialog.js?v=c08aa1dc5e',
								'js/electrisim/dialogs/GridCodeVqResultsDialog.js?v=5854d20670',
								'js/electrisim/dialogs/DiagnosticReportDialog.js?v=ae9e5b4ce9',
								'js/electrisim/dialogs/OptimalPowerFlowDialog.js?v=16bf1a9a6c',
								'js/electrisim/dialogs/OptimalPowerFlowResultsDialog.js?v=0e745636f6',
								'js/electrisim/dialogs/TimeSeriesSimulationDialog.js?v=1dafc419cb',
								'js/electrisim/dialogs/TimeSeriesSimulationResultsDialog.js?v=3077ed7f8e',
								'js/electrisim/dialogs/TransientStabilityDialog.js?v=54b5186fcc',
								'js/electrisim/dialogs/TransientStabilityResultsDialog.js?v=d23b4b19f3',
								'js/electrisim/dialogs/EigenvalueAnalysisDialog.js?v=25a6fac97a',
								'js/electrisim/dialogs/EigenvalueResultsDialog.js?v=e5256a3d88',
								'js/electrisim/dialogs/ContingencyDialog.js?v=494ed560ca',
								'js/electrisim/dialogs/ShortCircuitDialog.js?v=23b17919ea',
								'js/electrisim/lineBaseDialog.js?v=2a8ca5ffee',
								'js/electrisim/LibraryDialogManager.js?v=f6d0b5ae29',
								'js/electrisim/lineLibraryDialog.js?v=5adfa03d7e',
								'js/electrisim/externalGridDialog.js?v=22828ce51d',
								'js/electrisim/generatorDialog.js?v=4c99c2acf4',
								'js/electrisim/staticGeneratorDialog.js?v=2106b8ffc8',
								'js/electrisim/windTurbineDialog.js?v=6a65022d2d',
								'js/electrisim/asymmetricStaticGeneratorDialog.js?v=fce1c70509',
								'js/electrisim/busDialog.js?v=87e38854d9',
								'js/electrisim/transformerBaseDialog.js?v=604d156cc3',
								'js/electrisim/transformerLibraryDialog.js?v=f47aaf90ee',
								'js/electrisim/threeWindingTransformerBaseDialog.js?v=6dd596e0ae',
								'js/electrisim/threeWindingTransformerLibraryDialog.js?v=9365eb67f9',
								'js/electrisim/shuntReactorDialog.js?v=b7833a8f0d',
								'js/electrisim/capacitorDialog.js?v=e5c2e13d80',
								'js/electrisim/loadDialog.js?v=5268549fb6',
								'js/electrisim/asymmetricLoadDialog.js?v=e20166f636',
								'js/electrisim/shortCircuit.js?v=e404db564b',
								'js/electrisim/impedanceDialog.js?v=d9fe9fe128',
								'js/electrisim/wardDialog.js?v=43a6966ad2',
								'js/electrisim/extendedWardDialog.js?v=29c117dcb2',
								'js/electrisim/motorDialog.js?v=0560369278',
								'js/electrisim/storageDialog.js?v=3b00b78302',
								'js/electrisim/OpenDss1phDialogs.js?v=a34dd72adc',
								'js/electrisim/dialogs/RegControlDialog.js?v=b9850075cb',
								'js/electrisim/dialogs/CapControlDialog.js?v=b7db97225b',
								'js/electrisim/dialogs/StorageControllerDialog.js?v=8196f71d80',
								'js/electrisim/dialogs/WindTurbineControllerDialog.js?v=cc05663e02',
								'js/electrisim/dialogs/WindTurbineDynamicControllerDialog.js?v=74e2d4b1fc',
								'js/electrisim/dialogs/ParkControllerDialog.js?v=bd87e49a8c',
								'js/electrisim/dialogs/PlantSupervisoryControllerDialog.js?v=587b82cf98',
								'js/electrisim/SSCDialog.js?v=5f4ecc8969',
								'js/electrisim/SVCDialog.js?v=0a64f4a5d9',
								'js/electrisim/TCSCDialog.js?v=30882e4f5d',
								'js/electrisim/dcLineDialog.js?v=0d10db436e',
								'js/electrisim/configureAttributes.js?v=61650ab49b',
								// MapEditorDialog.js is pulled in by mapInitializer.js's static import
								'js/electrisim/map/mapInitializer.js?v=6c6a1c2d3d',
								'js/electrisim/supportingFunctions.js?v=a7ee3c82b0',
								'js/electrisim/loadFlow.js?v=b35c1a07e3',
								'js/electrisim/loadflowOpenDss.js?v=03ecaaeae5',
								'js/electrisim/optimalPowerFlow.js?v=b405f51809',
								'js/electrisim/timeSeriesSimulation.js?v=52f663a60f',
								'js/electrisim/contingencyAnalysis.js?v=f926c5c03a',
								'js/electrisim/dataCenterSiteScreening.js?v=985801ca13'
                                // Loaded on demand by their menu actions in app.min.js, which
                                // fall back to import() when the global is not defined yet:
                                // arcFlash, motorStarting, transientStability, eigenvalueAnalysis,
                                // protectionCoordination, bessSizing, bessPreliminaryDesign, gridCodePqAnalysis, gridCodeVqAnalysis, dgInterconnection, bessDispatchReversal
                            ];
							
							// Auth scripts (Stripe, etc.) - deferred until after Electrisim scripts for faster initial load
							var authScripts = [
								'https://js.stripe.com/v3/',
								'js/electrisim/loginsubscription/stripe.js?v=cfb5ee2f27',
								'js/electrisim/loginsubscription/auth-handler.js?v=81d9557f42',
								'js/electrisim/loginsubscription/stripe-subscription.js?v=3e50c9e4e3'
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
