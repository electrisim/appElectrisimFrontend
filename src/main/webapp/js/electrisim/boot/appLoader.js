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
            { src: 'js/electrisim/loginsubscription/stripe.js?v=87b9a28054', type: 'module', async: true },
            { src: 'js/electrisim/loginsubscription/auth-handler.js?v=714b537f0f', type: 'module', async: true },
            { src: 'js/electrisim/loginsubscription/stripe-subscription.js?v=9d9564ac0d', type: 'module', async: true }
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
            { src: 'js/electrisim/auth-globals.js?v=e62233e486' },
            { src: 'js/app.min.js?v=export-avail1' },
           // { src: 'js/extensions.min.js' },
           // { src: 'js/shapes.min.js' },
            { src: 'js/electrisim/dialogs/EditDataDialog.js?v=8af4256c18', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/ComponentsDataDialog.js?v=3d013f96b8', type: 'module', async: true },
            { src: 'js/electrisim/utils/cellUtils.js?v=d7433109b7', type: 'module', async: true },
            { src: 'js/electrisim/ensureSubscriptionFunctions.js?v=99777c1f1a', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/LoadFlowDialog.js?v=308eb64759', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/BessSizingDialog.js?v=7607eec8e4', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/RPCDialog.js?v=f4f4f87b7b', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/RPCResultsDialog.js?v=e8b2425c9c', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/OptimalPowerFlowDialog.js?v=61562ab81d', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/ContingencyDialog.js?v=feb4ce1259', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/ShortCircuitDialog.js?v=d830f9df02', type: 'module', async: true },
            { src: 'js/electrisim/lineBaseDialog.js?v=1fe4889739', type: 'module', async: true },
            { src: 'js/electrisim/LibraryDialogManager.js?v=29ecab4294', type: 'module', async: true },
            { src: 'js/electrisim/lineLibraryDialog.js?v=d739e1cd00', type: 'module', async: true },
            { src: 'js/electrisim/externalGridDialog.js?v=121dff8bbd', type: 'module', async: true },
            { src: 'js/electrisim/generatorDialog.js?v=3a93d92a39', type: 'module', async: true },
            { src: 'js/electrisim/staticGeneratorDialog.js?v=da16c1048c', type: 'module', async: true },
            { src: 'js/electrisim/windTurbineDialog.js?v=d4d1200b49', type: 'module', async: true },
            { src: 'js/electrisim/asymmetricStaticGeneratorDialog.js?v=4cb785f9dc', type: 'module', async: true },
            { src: 'js/electrisim/busDialog.js?v=723a0e880f', type: 'module', async: true },
            { src: 'js/electrisim/transformerBaseDialog.js?v=b2c46ae07e', type: 'module', async: true },
            { src: 'js/electrisim/transformerLibraryDialog.js?v=0177a198d9', type: 'module', async: true },
            { src: 'js/electrisim/threeWindingTransformerBaseDialog.js?v=6edc968384', type: 'module', async: true },
            { src: 'js/electrisim/threeWindingTransformerLibraryDialog.js?v=d0283606d3', type: 'module', async: true },
            { src: 'js/electrisim/shuntReactorDialog.js?v=c7446fc864', type: 'module', async: true },
            { src: 'js/electrisim/capacitorDialog.js?v=0dee2c2f08', type: 'module', async: true },
            { src: 'js/electrisim/loadDialog.js?v=6d66f0e01a', type: 'module', async: true },
            { src: 'js/electrisim/asymmetricLoadDialog.js?v=b9271c9859', type: 'module', async: true },
            { src: 'js/electrisim/shortCircuit.js?v=1317ece1f8', type: 'module', async: true },
            { src: 'js/electrisim/arcFlash.js?v=74a92578a9', type: 'module', async: true },
            { src: 'js/electrisim/motorStarting.js?v=1c1e4e5e13', type: 'module', async: true },
            { src: 'js/electrisim/transientStability.js?v=d61f793c6a', type: 'module', async: true },
            { src: 'js/electrisim/eigenvalueAnalysis.js?v=85cf7f0380', type: 'module', async: true },
            { src: 'js/electrisim/impedanceDialog.js?v=14adf60f7b', type: 'module', async: true },
            { src: 'js/electrisim/wardDialog.js?v=fef1956dd8', type: 'module', async: true },
            { src: 'js/electrisim/extendedWardDialog.js?v=45663aa09b', type: 'module', async: true },
            { src: 'js/electrisim/motorDialog.js?v=5ef34d97e2', type: 'module', async: true },
            { src: 'js/electrisim/storageDialog.js?v=af55cb418e', type: 'module', async: true },
            { src: 'js/electrisim/OpenDss1phDialogs.js?v=5b3e5601de', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/RegControlDialog.js?v=055fc9a9b8', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/CapControlDialog.js?v=7de1bb05c9', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/StorageControllerDialog.js?v=165c76e61e', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/WindTurbineControllerDialog.js?v=83bc149d9b', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/WindTurbineDynamicControllerDialog.js?v=9f2bb5e250', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/ParkControllerDialog.js?v=891fde0ec3', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/PlantSupervisoryControllerDialog.js?v=1a08a8a913', type: 'module', async: true },
            { src: 'js/electrisim/SSCDialog.js?v=3c245bd6da', type: 'module', async: true },
            { src: 'js/electrisim/SVCDialog.js?v=ad33f65dea', type: 'module', async: true },
            { src: 'js/electrisim/TCSCDialog.js?v=3cf982b212', type: 'module', async: true },
            { src: 'js/electrisim/dcLineDialog.js?v=ef2d8b2880', type: 'module', async: true },
            { src: 'js/electrisim/configureAttributes.js?v=5bd2618763', type: 'module', async: true },
            { src: 'js/electrisim/supportingFunctions.js?v=efb7a5bc70', type: 'module', async: true },
            { src: 'js/electrisim/loadFlow.js?v=ccaea72fc7', type: 'module', async: true },
            { src: 'js/electrisim/loadflowOpenDss.js?v=2cf632c3c6', type: 'module', async: true },
            { src: 'js/electrisim/bessSizing.js?v=0f8767f7b2', type: 'module', async: true },
            { src: 'js/electrisim/gridCodePqAnalysis.js?v=355d882516', type: 'module', async: true },
            { src: 'js/electrisim/gridCodeVqAnalysis.js?v=643f49e2a2', type: 'module', async: true },
            { src: 'js/electrisim/optimalPowerFlow.js?v=d99d9522cf', type: 'module', async: true },
            { src: 'js/electrisim/shortCircuit.js?v=1317ece1f8', type: 'module', async: true },
            { src: 'js/electrisim/contingencyAnalysis.js?v=18f0205fc8', type: 'module', async: true },
            { src: 'js/electrisim/dataCenterSiteScreening.js?v=a9d20833c5', type: 'module', async: true },
            { src: 'js/electrisim/protectionCoordination.js?v=de946c31fa', type: 'module', async: true },
            { src: 'js/electrisim/dgInterconnection.js?v=8be03dc873', type: 'module', async: true }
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
                            import('../connectionLock.js?v=94c9c50e9c')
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
                    mxscript('js/electrisim/auth-globals.js?v=e62233e486', function()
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
							bridgeScript.src = 'js/electrisim/utils/drawioGlobalsBridge.js?v=27aa0a13a0';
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
							emptyImageFix.src = 'js/electrisim/utils/mxSvgCanvasEmptyImageFix.js?v=a29952b6ef';
							emptyImageFix.async = false;
							// Shape packages as <script> elements instead of eval() (Content-Security-Policy without
							// 'unsafe-eval', see stencilScriptLoader.js); the electrical shapes load before the first diagram.
							function loadShapePackages() {
								var stencilLoader = document.createElement('script');
								stencilLoader.src = 'js/electrisim/utils/stencilScriptLoader.js?v=7c990cf23e';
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
								'js/electrisim/safe-performance-optimizer.js?v=fe0bcd0e49',
								'js/electrisim/resizableDialogs.js?v=32679fc7a9',
								'js/electrisim/templateGallery.js?v=4246cf948d',
								'js/electrisim/navigatorMap.js?v=874634d507',
								'js/electrisim/lazy-loader.js?v=18ba68715e',
								// Then load performance utilities
								'js/electrisim/utils/domCache.js?v=4f00b64461',
								'js/electrisim/utils/batchDOM.js?v=2a6b81210e',
								'js/electrisim/utils/performanceTracker.js?v=a0878deb89',
								'js/electrisim/utils/performanceUtils.js?v=bb1336c2fa',
								'js/electrisim/utils/pageVisibilityManager.js?v=dcde982567',
								'js/electrisim/utils/performanceMonitor.js?v=e40e4d3839',
								'js/electrisim/utils/autoInitOptimizers.js?v=675eaccc9a',
								// Then load other utilities and dialogs
								'js/electrisim/dialogs/EditDataDialog.js?v=8af4256c18',
                                'js/electrisim/results/resultBoxes.js?v=fb75e1d3fe',
                                'js/electrisim/results/flowDirectionVisualization.js?v=efb56818d2',
                                'js/electrisim/results/loadFlowAnimation.js?v=a12cd03db2',
                                'js/electrisim/results/loadFlowColouring.js?v=8007ab2e0b',
                                'js/electrisim/results/timeSeriesPlayback.js?v=278177d205',
                                'js/electrisim/results/faultCurrentWaveform.js?v=defa0dd2cf',
                                'js/electrisim/results/networkHealthDashboard.js?v=e9a0e5c274',
                                'js/electrisim/utils/snapshotStore.js?v=3451b31487',
                                'js/electrisim/results/scenarioCompare.js?v=108c2e0314',
                                'js/electrisim/results/lineCurrentCharacteristic.js?v=82b572f191',
                                'js/electrisim/results/engineeringReport.js?v=6cc45a7df6',
                                'js/electrisim/dialogs/ComponentsDataDialog.js?v=3d013f96b8',
								'js/electrisim/utils/cellUtils.js?v=d7433109b7',
								'js/electrisim/utils/networkPreparation.js?v=35fd2bb5b5',
                                'js/electrisim/ensureSubscriptionFunctions.js?v=99777c1f1a',
                                'js/electrisim/dialogs/dialogInitializer.js?v=b13fcee4f3',
								'js/electrisim/dialogs/BessSizingDialog.js?v=7607eec8e4',
								'js/electrisim/dialogs/RPCDialog.js?v=f4f4f87b7b',
								'js/electrisim/dialogs/RPCResultsDialog.js?v=e8b2425c9c',
								'js/electrisim/dialogs/GridCodePqDialog.js?v=781d8ff36c',
								'js/electrisim/dialogs/GridCodePqResultsDialog.js?v=f3e68ed0ea',
								'js/electrisim/dialogs/GridCodeVqDialog.js?v=c0a07a2bf8',
								'js/electrisim/dialogs/GridCodeVqResultsDialog.js?v=91c1f6270e',
								'js/electrisim/dialogs/DiagnosticReportDialog.js?v=ece7351adc',
								'js/electrisim/dialogs/OptimalPowerFlowDialog.js?v=61562ab81d',
								'js/electrisim/dialogs/OptimalPowerFlowResultsDialog.js?v=bd746dff3f',
								'js/electrisim/dialogs/TimeSeriesSimulationDialog.js?v=97142e27f4',
								'js/electrisim/dialogs/TimeSeriesSimulationResultsDialog.js?v=ff457f8f02',
								'js/electrisim/dialogs/TransientStabilityDialog.js?v=99f98592db',
								'js/electrisim/dialogs/TransientStabilityResultsDialog.js?v=7b77c951d6',
								'js/electrisim/dialogs/EigenvalueAnalysisDialog.js?v=0ea61bd119',
								'js/electrisim/dialogs/EigenvalueResultsDialog.js?v=55e03d6b65',
								'js/electrisim/dialogs/ContingencyDialog.js?v=feb4ce1259',
								'js/electrisim/dialogs/ShortCircuitDialog.js?v=d830f9df02',
								'js/electrisim/lineBaseDialog.js?v=1fe4889739',
								'js/electrisim/LibraryDialogManager.js?v=29ecab4294',
								'js/electrisim/lineLibraryDialog.js?v=d739e1cd00',
								'js/electrisim/externalGridDialog.js?v=121dff8bbd',
								'js/electrisim/generatorDialog.js?v=3a93d92a39',
								'js/electrisim/staticGeneratorDialog.js?v=da16c1048c',
								'js/electrisim/windTurbineDialog.js?v=d4d1200b49',
								'js/electrisim/asymmetricStaticGeneratorDialog.js?v=4cb785f9dc',
								'js/electrisim/busDialog.js?v=723a0e880f',
								'js/electrisim/transformerBaseDialog.js?v=b2c46ae07e',
								'js/electrisim/transformerLibraryDialog.js?v=0177a198d9',
								'js/electrisim/threeWindingTransformerBaseDialog.js?v=6edc968384',
								'js/electrisim/threeWindingTransformerLibraryDialog.js?v=d0283606d3',
								'js/electrisim/shuntReactorDialog.js?v=c7446fc864',
								'js/electrisim/capacitorDialog.js?v=0dee2c2f08',
								'js/electrisim/loadDialog.js?v=6d66f0e01a',
								'js/electrisim/asymmetricLoadDialog.js?v=b9271c9859',
								'js/electrisim/shortCircuit.js?v=1317ece1f8',
								'js/electrisim/impedanceDialog.js?v=14adf60f7b',
								'js/electrisim/wardDialog.js?v=fef1956dd8',
								'js/electrisim/extendedWardDialog.js?v=45663aa09b',
								'js/electrisim/motorDialog.js?v=5ef34d97e2',
								'js/electrisim/storageDialog.js?v=af55cb418e',
								'js/electrisim/OpenDss1phDialogs.js?v=5b3e5601de',
								'js/electrisim/dialogs/RegControlDialog.js?v=055fc9a9b8',
								'js/electrisim/dialogs/CapControlDialog.js?v=7de1bb05c9',
								'js/electrisim/dialogs/StorageControllerDialog.js?v=165c76e61e',
								'js/electrisim/dialogs/WindTurbineControllerDialog.js?v=83bc149d9b',
								'js/electrisim/dialogs/WindTurbineDynamicControllerDialog.js?v=9f2bb5e250',
								'js/electrisim/dialogs/ParkControllerDialog.js?v=891fde0ec3',
								'js/electrisim/dialogs/PlantSupervisoryControllerDialog.js?v=1a08a8a913',
								'js/electrisim/SSCDialog.js?v=3c245bd6da',
								'js/electrisim/SVCDialog.js?v=ad33f65dea',
								'js/electrisim/TCSCDialog.js?v=3cf982b212',
								'js/electrisim/dcLineDialog.js?v=ef2d8b2880',
								'js/electrisim/configureAttributes.js?v=5bd2618763',
								// MapEditorDialog.js is pulled in by mapInitializer.js's static import
								'js/electrisim/map/mapInitializer.js?v=1497bce69c',
								'js/electrisim/supportingFunctions.js?v=efb7a5bc70',
								'js/electrisim/loadFlow.js?v=ccaea72fc7',
								'js/electrisim/loadflowOpenDss.js?v=2cf632c3c6',
								'js/electrisim/optimalPowerFlow.js?v=d99d9522cf',
								'js/electrisim/timeSeriesSimulation.js?v=a6b398cf0c',
								'js/electrisim/contingencyAnalysis.js?v=18f0205fc8',
								'js/electrisim/dataCenterSiteScreening.js?v=a9d20833c5'
                                // Loaded on demand by their menu actions in app.min.js, which
                                // fall back to import() when the global is not defined yet:
                                // arcFlash, motorStarting, transientStability, eigenvalueAnalysis,
                                // protectionCoordination, bessSizing, bessPreliminaryDesign, gridCodePqAnalysis, gridCodeVqAnalysis, dgInterconnection, bessDispatchReversal
                            ];
							
							// Auth scripts (Stripe, etc.) - deferred until after Electrisim scripts for faster initial load
							var authScripts = [
								'https://js.stripe.com/v3/',
								'js/electrisim/loginsubscription/stripe.js?v=87b9a28054',
								'js/electrisim/loginsubscription/auth-handler.js?v=714b537f0f',
								'js/electrisim/loginsubscription/stripe-subscription.js?v=9d9564ac0d'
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
