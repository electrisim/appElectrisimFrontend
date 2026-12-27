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
            { src: 'js/electrisim/loginsubscription/auth-handler.js?v=1e4f156b63', type: 'module', async: true },
            { src: 'js/electrisim/loginsubscription/stripe-subscription.js?v=10e0bea7f9', type: 'module', async: true }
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
            { src: 'js/app.min.js?v=9cd7471e81' },
           // { src: 'js/extensions.min.js' },
           // { src: 'js/shapes.min.js' },
            { src: 'js/electrisim/dialogs/EditDataDialog.js?v=3467b56010', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/ComponentsDataDialog.js?v=2162ea79cc', type: 'module', async: true },
            { src: 'js/electrisim/utils/cellUtils.js?v=d7433109b7', type: 'module', async: true },
            { src: 'js/electrisim/ensureSubscriptionFunctions.js?v=99777c1f1a', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/LoadFlowDialog.js?v=c796f5e691', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/BessSizingDialog.js?v=1d51d5a14e', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/RPCDialog.js?v=c91b124ecb', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/RPCResultsDialog.js?v=29d5c52ee1', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/OptimalPowerFlowDialog.js?v=ae41cfb566', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/ContingencyDialog.js?v=67c9914369', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/ShortCircuitDialog.js?v=f292971bcf', type: 'module', async: true },
            { src: 'js/electrisim/lineBaseDialog.js?v=75712569bb', type: 'module', async: true },
            { src: 'js/electrisim/LibraryDialogManager.js?v=1900bff369', type: 'module', async: true },
            { src: 'js/electrisim/lineLibraryDialog.js?v=d739e1cd00', type: 'module', async: true },
            { src: 'js/electrisim/externalGridDialog.js?v=348ea2bac0', type: 'module', async: true },
            { src: 'js/electrisim/generatorDialog.js?v=e092c8201c', type: 'module', async: true },
            { src: 'js/electrisim/staticGeneratorDialog.js?v=e088e86ae9', type: 'module', async: true },
            { src: 'js/electrisim/windTurbineDialog.js?v=36e41cbdd2', type: 'module', async: true },
            { src: 'js/electrisim/asymmetricStaticGeneratorDialog.js?v=7b1332bbc9', type: 'module', async: true },
            { src: 'js/electrisim/busDialog.js?v=b3c04c88fc', type: 'module', async: true },
            { src: 'js/electrisim/transformerBaseDialog.js?v=0650714229', type: 'module', async: true },
            { src: 'js/electrisim/transformerLibraryDialog.js?v=0177a198d9', type: 'module', async: true },
            { src: 'js/electrisim/threeWindingTransformerBaseDialog.js?v=bb81053e51', type: 'module', async: true },
            { src: 'js/electrisim/threeWindingTransformerLibraryDialog.js?v=d0283606d3', type: 'module', async: true },
            { src: 'js/electrisim/shuntReactorDialog.js?v=0ae4ac776c', type: 'module', async: true },
            { src: 'js/electrisim/capacitorDialog.js?v=945e1e68aa', type: 'module', async: true },
            { src: 'js/electrisim/loadDialog.js?v=e790770ecb', type: 'module', async: true },
            { src: 'js/electrisim/asymmetricLoadDialog.js?v=3284fd4df3', type: 'module', async: true },
            { src: 'js/electrisim/shortCircuit.js?v=3687fdfd43', type: 'module', async: true },
            { src: 'js/electrisim/arcFlash.js?v=48fb5eaf42', type: 'module', async: true },
            { src: 'js/electrisim/motorStarting.js?v=b0a90c3883', type: 'module', async: true },
            { src: 'js/electrisim/transientStability.js?v=ae6eeb64d0', type: 'module', async: true },
            { src: 'js/electrisim/eigenvalueAnalysis.js?v=43e4512553', type: 'module', async: true },
            { src: 'js/electrisim/impedanceDialog.js?v=ed862d9ce3', type: 'module', async: true },
            { src: 'js/electrisim/wardDialog.js?v=182e5884a4', type: 'module', async: true },
            { src: 'js/electrisim/extendedWardDialog.js?v=39f124d963', type: 'module', async: true },
            { src: 'js/electrisim/motorDialog.js?v=dc8a27be40', type: 'module', async: true },
            { src: 'js/electrisim/storageDialog.js?v=546377381c', type: 'module', async: true },
            { src: 'js/electrisim/OpenDss1phDialogs.js?v=fd20abdd7e', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/RegControlDialog.js?v=547e7e9eac', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/CapControlDialog.js?v=1d63e358b1', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/StorageControllerDialog.js?v=f0b96b61b6', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/WindTurbineControllerDialog.js?v=a1742e789d', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/WindTurbineDynamicControllerDialog.js?v=e49d7fda0f', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/ParkControllerDialog.js?v=6d234359a1', type: 'module', async: true },
            { src: 'js/electrisim/dialogs/PlantSupervisoryControllerDialog.js?v=0b9b7f6a3a', type: 'module', async: true },
            { src: 'js/electrisim/SSCDialog.js?v=8a8b7fc775', type: 'module', async: true },
            { src: 'js/electrisim/SVCDialog.js?v=2321f4152a', type: 'module', async: true },
            { src: 'js/electrisim/TCSCDialog.js?v=6e699f35b7', type: 'module', async: true },
            { src: 'js/electrisim/dcLineDialog.js?v=8f7d5e115c', type: 'module', async: true },
            { src: 'js/electrisim/configureAttributes.js?v=58bda1baae', type: 'module', async: true },
            { src: 'js/electrisim/supportingFunctions.js?v=66dd7a6b13', type: 'module', async: true },
            { src: 'js/electrisim/loadFlow.js?v=c76a83f2c7', type: 'module', async: true },
            { src: 'js/electrisim/loadflowOpenDss.js?v=4c4879c4db', type: 'module', async: true },
            { src: 'js/electrisim/bessSizing.js?v=15a9521044', type: 'module', async: true },
            { src: 'js/electrisim/gridCodePqAnalysis.js?v=73184df5a2', type: 'module', async: true },
            { src: 'js/electrisim/gridCodeVqAnalysis.js?v=55c71dfbdf', type: 'module', async: true },
            { src: 'js/electrisim/optimalPowerFlow.js?v=5421f0c457', type: 'module', async: true },
            { src: 'js/electrisim/shortCircuit.js?v=3687fdfd43', type: 'module', async: true },
            { src: 'js/electrisim/contingencyAnalysis.js?v=b80c193aa7', type: 'module', async: true },
            { src: 'js/electrisim/dataCenterSiteScreening.js?v=f1beb828c8', type: 'module', async: true },
            { src: 'js/electrisim/protectionCoordination.js?v=aa3419411f', type: 'module', async: true },
            { src: 'js/electrisim/dgInterconnection.js?v=b4eef27e97', type: 'module', async: true }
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
                            import('../connectionLock.js?v=8e4a4b0076')
                                .then(function (m) { m.installConnectionLock(app); })
                                .catch(function (e) { console.warn('Connection Lock not installed:', e); });
                            // Data, connections and results of the selected element in the panel at the right.
                            import('../elementPanel/elementPanel.js?v=86f63e99fd')
                                .then(function (m) { m.installElementPanel(app); })
                                .catch(function (e) { console.warn('Element panel not installed:', e); });
                            // Results that no longer fit the network turn pale.
                            import('../results/resultAge.js?v=06b8c6e2bc')
                                .then(function (m) { m.installResultAge(app); })
                                .catch(function (e) { console.warn('Age of results not installed:', e); });
                            // Before a study: what is still open in the network.
                            import('../utils/studyCheck.js?v=91c9a4a08e')
                                .then(function (m) { m.installStudyCheck(app); })
                                .catch(function (e) { console.warn('Study check not installed:', e); });
                            // The network arranged as a single-line diagram.
                            import('../arrange/index.js?v=2e775f5045')
                                .then(function (m) { m.installArrange(app); })
                                .catch(function (e) { console.warn('Arrange command not installed:', e); });
                            // What the colours mean, at the bottom of the window.
                            import('../statusBar/statusBar.js?v=543bb42989')
                                .then(function (m) { m.installStatusBar(app); })
                                .catch(function (e) { console.warn('Status bar not installed:', e); });
                            // Print and PDF: the diagram on a drawing sheet.
                            import('../print/printWindow.js?v=188d388558')
                                .then(function (m) { m.installPrint(app); })
                                .catch(function (e) { console.warn('Print window not installed:', e); });
                            // View > Dark Drawing Area.
                            import('../utils/darkDiagram.js?v=0b18a19982')
                                .then(function (m) { m.installDarkDiagram(app); })
                                .catch(function (e) { console.warn('Dark drawing area not installed:', e); });
                            // What an engineer does with an element, on the right mouse button.
                            import('../elementMenu/elementMenu.js?v=ae6aca487c')
                                .then(function (m) { m.installElementMenu(app); })
                                .catch(function (e) { console.warn('Element menu not installed:', e); });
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
							appScript.src = 'js/app.min.js?v=9cd7471e81';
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
								'js/electrisim/resizableDialogs.js?v=8b800ebb4d',
								'js/electrisim/templateGallery.js?v=b62c2ba412',
								'js/electrisim/startWindow/startWindow.js?v=518d568fe7',
								'js/electrisim/navigatorMap.js?v=23abb7a239',
								'js/electrisim/lazy-loader.js?v=1d9b9343c3',
								// Then load performance utilities
								'js/electrisim/utils/domCache.js?v=4f00b64461',
								'js/electrisim/utils/batchDOM.js?v=2a6b81210e',
								'js/electrisim/utils/performanceTracker.js?v=a0878deb89',
								'js/electrisim/utils/performanceUtils.js?v=bb1336c2fa',
								'js/electrisim/utils/pageVisibilityManager.js?v=dcde982567',
								'js/electrisim/utils/performanceMonitor.js?v=e40e4d3839',
								'js/electrisim/utils/autoInitOptimizers.js?v=675eaccc9a',
								// Then load other utilities and dialogs
								'js/electrisim/dialogs/EditDataDialog.js?v=3467b56010',
                                'js/electrisim/results/resultBoxes.js?v=41bc5d11d1',
                                'js/electrisim/results/flowDirectionVisualization.js?v=3768339ff4',
                                'js/electrisim/results/loadFlowAnimation.js?v=c0a81477e6',
                                'js/electrisim/results/loadFlowColouring.js?v=3773e46e00',
                                'js/electrisim/results/timeSeriesPlayback.js?v=7af49811cf',
                                'js/electrisim/results/faultCurrentWaveform.js?v=defa0dd2cf',
                                'js/electrisim/results/networkHealthDashboard.js?v=5b52863a14',
                                'js/electrisim/utils/snapshotStore.js?v=3451b31487',
                                'js/electrisim/results/scenarioCompare.js?v=b8939dbecc',
                                'js/electrisim/results/lineCurrentCharacteristic.js?v=82b572f191',
                                'js/electrisim/results/engineeringReport.js?v=17e8be5b31',
                                'js/electrisim/dialogs/ComponentsDataDialog.js?v=2162ea79cc',
								'js/electrisim/utils/cellUtils.js?v=d7433109b7',
								'js/electrisim/utils/networkPreparation.js?v=35fd2bb5b5',
                                'js/electrisim/ensureSubscriptionFunctions.js?v=99777c1f1a',
                                'js/electrisim/dialogs/dialogInitializer.js?v=0f71a4edb4',
								'js/electrisim/dialogs/BessSizingDialog.js?v=1d51d5a14e',
								'js/electrisim/dialogs/RPCDialog.js?v=c91b124ecb',
								'js/electrisim/dialogs/RPCResultsDialog.js?v=29d5c52ee1',
								'js/electrisim/dialogs/GridCodePqDialog.js?v=86a0848c69',
								'js/electrisim/dialogs/GridCodePqResultsDialog.js?v=72d096e4eb',
								'js/electrisim/dialogs/GridCodeVqDialog.js?v=b265f8119a',
								'js/electrisim/dialogs/GridCodeVqResultsDialog.js?v=5a3b9a831e',
								'js/electrisim/dialogs/DiagnosticReportDialog.js?v=458dfc8fd0',
								'js/electrisim/dialogs/OptimalPowerFlowDialog.js?v=ae41cfb566',
								'js/electrisim/dialogs/OptimalPowerFlowResultsDialog.js?v=4f314b8b4c',
								'js/electrisim/dialogs/TimeSeriesSimulationDialog.js?v=6f9ddde6a3',
								'js/electrisim/dialogs/TimeSeriesSimulationResultsDialog.js?v=b384a5ec20',
								'js/electrisim/dialogs/TransientStabilityDialog.js?v=5001802c65',
								'js/electrisim/dialogs/TransientStabilityResultsDialog.js?v=9e05670ab2',
								'js/electrisim/dialogs/EigenvalueAnalysisDialog.js?v=814f9165ce',
								'js/electrisim/dialogs/EigenvalueResultsDialog.js?v=9481489f92',
								'js/electrisim/dialogs/ContingencyDialog.js?v=67c9914369',
								'js/electrisim/dialogs/ShortCircuitDialog.js?v=f292971bcf',
								'js/electrisim/lineBaseDialog.js?v=75712569bb',
								'js/electrisim/LibraryDialogManager.js?v=1900bff369',
								'js/electrisim/lineLibraryDialog.js?v=d739e1cd00',
								'js/electrisim/externalGridDialog.js?v=348ea2bac0',
								'js/electrisim/generatorDialog.js?v=e092c8201c',
								'js/electrisim/staticGeneratorDialog.js?v=e088e86ae9',
								'js/electrisim/windTurbineDialog.js?v=36e41cbdd2',
								'js/electrisim/asymmetricStaticGeneratorDialog.js?v=7b1332bbc9',
								'js/electrisim/busDialog.js?v=b3c04c88fc',
								'js/electrisim/transformerBaseDialog.js?v=0650714229',
								'js/electrisim/transformerLibraryDialog.js?v=0177a198d9',
								'js/electrisim/threeWindingTransformerBaseDialog.js?v=bb81053e51',
								'js/electrisim/threeWindingTransformerLibraryDialog.js?v=d0283606d3',
								'js/electrisim/shuntReactorDialog.js?v=0ae4ac776c',
								'js/electrisim/capacitorDialog.js?v=945e1e68aa',
								'js/electrisim/loadDialog.js?v=e790770ecb',
								'js/electrisim/asymmetricLoadDialog.js?v=3284fd4df3',
								'js/electrisim/shortCircuit.js?v=3687fdfd43',
								'js/electrisim/impedanceDialog.js?v=ed862d9ce3',
								'js/electrisim/wardDialog.js?v=182e5884a4',
								'js/electrisim/extendedWardDialog.js?v=39f124d963',
								'js/electrisim/motorDialog.js?v=dc8a27be40',
								'js/electrisim/storageDialog.js?v=546377381c',
								'js/electrisim/OpenDss1phDialogs.js?v=fd20abdd7e',
								'js/electrisim/dialogs/RegControlDialog.js?v=547e7e9eac',
								'js/electrisim/dialogs/CapControlDialog.js?v=1d63e358b1',
								'js/electrisim/dialogs/StorageControllerDialog.js?v=f0b96b61b6',
								'js/electrisim/dialogs/WindTurbineControllerDialog.js?v=a1742e789d',
								'js/electrisim/dialogs/WindTurbineDynamicControllerDialog.js?v=e49d7fda0f',
								'js/electrisim/dialogs/ParkControllerDialog.js?v=6d234359a1',
								'js/electrisim/dialogs/PlantSupervisoryControllerDialog.js?v=0b9b7f6a3a',
								'js/electrisim/SSCDialog.js?v=8a8b7fc775',
								'js/electrisim/SVCDialog.js?v=2321f4152a',
								'js/electrisim/TCSCDialog.js?v=6e699f35b7',
								'js/electrisim/dcLineDialog.js?v=8f7d5e115c',
								'js/electrisim/configureAttributes.js?v=58bda1baae',
								// MapEditorDialog.js is pulled in by mapInitializer.js's static import
								'js/electrisim/map/mapInitializer.js?v=1e75c20059',
								'js/electrisim/supportingFunctions.js?v=66dd7a6b13',
								'js/electrisim/loadFlow.js?v=c76a83f2c7',
								'js/electrisim/loadflowOpenDss.js?v=4c4879c4db',
								'js/electrisim/optimalPowerFlow.js?v=5421f0c457',
								'js/electrisim/timeSeriesSimulation.js?v=6ae64f0e44',
								'js/electrisim/contingencyAnalysis.js?v=b80c193aa7',
								'js/electrisim/dataCenterSiteScreening.js?v=f1beb828c8'
                                // Loaded on demand by their menu actions in app.min.js, which
                                // fall back to import() when the global is not defined yet:
                                // arcFlash, motorStarting, transientStability, eigenvalueAnalysis,
                                // protectionCoordination, bessSizing, bessPreliminaryDesign, gridCodePqAnalysis, gridCodeVqAnalysis, dgInterconnection, bessDispatchReversal
                            ];
							
							// Auth scripts (Stripe, etc.) - deferred until after Electrisim scripts for faster initial load
							var authScripts = [
								'https://js.stripe.com/v3/',
								'js/electrisim/loginsubscription/stripe.js?v=87b9a28054',
								'js/electrisim/loginsubscription/auth-handler.js?v=1e4f156b63',
								'js/electrisim/loginsubscription/stripe-subscription.js?v=10e0bea7f9'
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
