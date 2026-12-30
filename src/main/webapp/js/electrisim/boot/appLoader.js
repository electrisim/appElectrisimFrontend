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

        // Add auth fallback functions for app.min.js compatibility
        window.isAuthenticated = window.isAuthenticated || function() {
            return !!localStorage.getItem('token');
        };
        
        window.getCurrentUser = window.getCurrentUser || function() {
            const userStr = localStorage.getItem('user');
            return userStr ? JSON.parse(userStr) : null;
        };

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
                            import('../connectionLock.js?v=e877c8ca31')
                                .then(function (m) { m.installConnectionLock(app); })
                                .catch(function (e) { console.warn('Connection Lock not installed:', e); });
                            // Results belong to the diagram they were calculated for: close them when another opens
                            import('../results/closeResultPanels.js?v=9908aefdb0')
                                .then(function (m) { m.closeResultPanelsOnDiagramChange(app); })
                                .catch(function (e) { console.warn('Result panels stay open on a page change:', e); });
                            // New symbols are called "Bus 1", "Bus 2", ...
                            import('../utils/elementNames.js?v=559f677298').catch(function (e) { console.warn('Element names:', e); });
                            // Tabs of the dialogs: reachable with the keyboard
                            import('../utils/tabKeyboard.js?v=96e7c9d84e').then(function (m) { m.installTabKeyboard(); }).catch(function (e) { console.warn('Tab keyboard:', e); });
                            // Data, connections and results of the selected element in the panel at the right.
                            import('../elementPanel/elementPanel.js?v=f936678ee8')
                                .then(function (m) { m.installElementPanel(app); })
                                .catch(function (e) { console.warn('Element panel not installed:', e); });
                            // Results that no longer fit the network turn pale.
                            import('../results/resultAge.js?v=d7cf76715a')
                                .then(function (m) { m.installResultAge(app); })
                                .catch(function (e) { console.warn('Age of results not installed:', e); });
                            // Before a study: first whether the diagram has what it needs, with the missing values asked for
                            // (studyNeeds.js), then what is still open in the network (studyCheck.js). The one installed last asks first.
                            import('../utils/studyCheck.js?v=b0518ff429')
                                .then(function (m) { m.installStudyCheck(app); })
                                .catch(function (e) { console.warn('Study check not installed:', e); })
                                .then(function () { return import('../studyNeeds.js?v=cf9d0a27f5'); })
                                .then(function (m) { m.installStudyNeeds(app); })
                                .catch(function (e) { console.warn('Studies check the diagram themselves:', e); });
                            // The network arranged as a single-line diagram.
                            import('../arrange/index.js?v=a84960a3f3')
                                .then(function (m) { m.installArrange(app); })
                                .catch(function (e) { console.warn('Arrange command not installed:', e); });
                            // What the colours mean, at the bottom of the window.
                            import('../statusBar/statusBar.js?v=9b1a819d7b')
                                .then(function (m) { m.installStatusBar(app); })
                                .catch(function (e) { console.warn('Status bar not installed:', e); });
                            // Print and PDF: the diagram on a drawing sheet.
                            import('../print/printWindow.js?v=e279b90166')
                                .then(function (m) { m.installPrint(app); })
                                .catch(function (e) { console.warn('Print window not installed:', e); });
                            // View > Dark Drawing Area.
                            import('../utils/darkDiagram.js?v=0b18a19982')
                                .then(function (m) { m.installDarkDiagram(app); })
                                .catch(function (e) { console.warn('Dark drawing area not installed:', e); });
                            // What an engineer does with an element, on the right mouse button.
                            import('../elementMenu/elementMenu.js?v=cd1e132c92')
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

									
				// Scripts of the editor. index.html preloads every one of them (and every module they import), so
				// they all download at once; the lists below only say in which order they run. The preload links
				// are written by scripts/stamp-module-imports.js: run "npm run stamp-modules" after changing a list.
				var MAX_ATTEMPTS = 3; // 1 initial + 2 retries
				var RETRY_DELAYS_MS = [300, 1000];

				// Adds one script and retries it on a load failure (network hiccup / brief 5xx). Browsers remember a
				// failed module by its URL, so a retry adds a query parameter to force a fresh request.
				function addScript(src, isModule, onDone, attempt)
				{
					attempt = attempt || 0;
					var script = document.createElement('script');
					if (isModule) script.type = 'module';
					// async = false: scripts added this way run in the order they were added, whichever arrives first
					script.async = false;
					// The first attempt keeps the plain URL, so the preload and the browser cache are used
					script.src = attempt === 0 ? src :
						src + (src.indexOf('?') === -1 ? '?' : '&') + '_r=' + attempt + '_' + Date.now();
					script.onload = function()
					{
						if (attempt > 0) console.log('Script recovered after retry:', src, 'attempt', attempt);
						onDone(true);
					};
					script.onerror = function()
					{
						if (attempt + 1 < MAX_ATTEMPTS)
						{
							console.warn('Script load failed, retrying (' + (attempt + 1) + '/' + (MAX_ATTEMPTS - 1) + '):', src);
							setTimeout(function() { addScript(src, isModule, onDone, attempt + 1); }, RETRY_DELAYS_MS[attempt]);
						}
						else
						{
							console.error('Script load failed after ' + MAX_ATTEMPTS + ' attempts:', src);
							onDone(false);
						}
					};
					document.head.appendChild(script);
				}

				// Adds a list of modules at once; they run in list order. onDone runs when each has run or given up.
				function addModules(list, onDone)
				{
					var pending = list.length;
					list.forEach(function(src)
					{
						addScript(src, true, function()
						{
							if (--pending === 0 && onDone) onDone();
						});
					});
				}

				// Classic scripts that depend on each other: each is added when the one before has run
				function addClassicScripts(list, onDone)
				{
					if (list.length === 0) return onDone();
					addScript(list[0], false, function() { addClassicScripts(list.slice(1), onDone); });
				}

				var electrisimScripts = [
					// Before the first study
					'js/electrisim/utils/compressedRequests.js?v=b26ea10d17',
					// Before the first diagram is drawn
					'js/electrisim/utils/lazyLabelBounds.js?v=1d3dc124eb',
					'js/electrisim/utils/largeDiagrams.js?v=9411d404e6',
					// Load SAFE performance optimizer FIRST
					'js/electrisim/safe-performance-optimizer.js?v=ededd5aa02',
					'js/electrisim/resizableDialogs.js?v=8b800ebb4d',
					'js/electrisim/templateGallery.js?v=c47cb9e114',
					'js/electrisim/menuSearch.js?v=b47b0fd8d8',
					'js/electrisim/importLayoutDialog.js?v=645214e7fb',
					'js/electrisim/networkLayout.js?v=694e2963e5',
					'js/electrisim/singlePhaseImport.js?v=eb41983ce4',
					'js/electrisim/modelFiles.js?v=f714b612f3',
					'js/electrisim/browserFiles.js?v=fb20c5e21a',
					'js/electrisim/sidebarInsert.js?v=1a96dd2bda',
					'js/electrisim/startWindow/startWindow.js?v=837ed54c2d',
					'js/electrisim/navigatorMap.js?v=476f482064',
					'js/electrisim/lazy-loader.js?v=4d46280138',
					// Then load performance utilities
					'js/electrisim/utils/domCache.js?v=4f00b64461',
					'js/electrisim/utils/batchDOM.js?v=2a6b81210e',
					'js/electrisim/utils/performanceTracker.js?v=a0878deb89',
					'js/electrisim/utils/performanceUtils.js?v=bb1336c2fa',
					'js/electrisim/utils/pageVisibilityManager.js?v=dcde982567',
					'js/electrisim/utils/performanceMonitor.js?v=e40e4d3839',
					'js/electrisim/utils/autoInitOptimizers.js?v=675eaccc9a',
					// Then load other utilities and dialogs
					'js/electrisim/dialogs/EditDataDialog.js?v=4dcc256925',
					'js/electrisim/results/resultBoxes.js?v=f242cc0814',
					'js/electrisim/results/flowDirectionVisualization.js?v=e3773d939e',
					'js/electrisim/results/loadFlowAnimation.js?v=b67d1cd547',
					'js/electrisim/results/loadFlowColouring.js?v=d0d8d4ea88',
					'js/electrisim/results/timeSeriesPlayback.js?v=4d7704d80b',
					'js/electrisim/results/faultCurrentWaveform.js?v=49e5020f91',
					'js/electrisim/results/networkHealthDashboard.js?v=e8007a3f09',
					'js/electrisim/utils/snapshotStore.js?v=3451b31487',
					'js/electrisim/results/scenarioCompare.js?v=830889bef6',
					'js/electrisim/results/lineCurrentCharacteristic.js?v=beb9292ab3',
					'js/electrisim/results/engineeringReport.js?v=540893fa32',
					'js/electrisim/dialogs/ComponentsDataDialog.js?v=1c33d2058c',
					'js/electrisim/utils/cellUtils.js?v=d7433109b7',
					'js/electrisim/utils/networkPreparation.js?v=35fd2bb5b5',
					'js/electrisim/ensureSubscriptionFunctions.js?v=99777c1f1a',
					'js/electrisim/dialogs/dialogInitializer.js?v=460319d611',
					'js/electrisim/dialogs/BessSizingDialog.js?v=80a140b0d7',
					'js/electrisim/dialogs/RPCDialog.js?v=4991290e7a',
					'js/electrisim/dialogs/RPCResultsDialog.js?v=ab9364f574',
					'js/electrisim/dialogs/GridCodePqDialog.js?v=6e1c280aea',
					'js/electrisim/dialogs/GridCodePqResultsDialog.js?v=2f97bf07fe',
					'js/electrisim/dialogs/GridCodeVqDialog.js?v=b176e10f00',
					'js/electrisim/dialogs/GridCodeVqResultsDialog.js?v=a978096baf',
					'js/electrisim/dialogs/DiagnosticReportDialog.js?v=f5b7f9d5e2',
					'js/electrisim/dialogs/OptimalPowerFlowDialog.js?v=2b696711aa',
					'js/electrisim/dialogs/OptimalPowerFlowResultsDialog.js?v=4337e111b7',
					'js/electrisim/dialogs/TimeSeriesSimulationDialog.js?v=00d79f9dc8',
					'js/electrisim/dialogs/TimeSeriesSimulationResultsDialog.js?v=18c18dc811',
					'js/electrisim/dialogs/TransientAnalysisDialog.js?v=21d63a200f',
					'js/electrisim/dialogs/TransientStabilityResultsDialog.js?v=30e7678af4',
					'js/electrisim/dialogs/EigenvalueAnalysisDialog.js?v=44bbebf667',
					'js/electrisim/dialogs/EigenvalueResultsDialog.js?v=208c135a11',
					'js/electrisim/dialogs/ContingencyDialog.js?v=3b1e21fb5c',
					'js/electrisim/dialogs/ShortCircuitDialog.js?v=f792cb76f7',
					'js/electrisim/lineBaseDialog.js?v=5c12745262',
					'js/electrisim/LibraryDialogManager.js?v=f5dc2bd4fb',
					'js/electrisim/lineLibraryDialog.js?v=d739e1cd00',
					'js/electrisim/externalGridDialog.js?v=947cc812f1',
					'js/electrisim/generatorDialog.js?v=cac4c21a1a',
					'js/electrisim/staticGeneratorDialog.js?v=3fd4337884',
					'js/electrisim/windTurbineDialog.js?v=383e0b37b4',
					'js/electrisim/asymmetricStaticGeneratorDialog.js?v=45cfd89fdd',
					'js/electrisim/busDialog.js?v=5014d73bf9',
					'js/electrisim/transformerBaseDialog.js?v=ddb4aecc87',
					'js/electrisim/transformerLibraryDialog.js?v=0177a198d9',
					'js/electrisim/threeWindingTransformerBaseDialog.js?v=6a8d096839',
					'js/electrisim/threeWindingTransformerLibraryDialog.js?v=d0283606d3',
					'js/electrisim/shuntReactorDialog.js?v=48f10d873b',
					'js/electrisim/capacitorDialog.js?v=8c0b5d2a7e',
					'js/electrisim/loadDialog.js?v=bcce12655b',
					'js/electrisim/asymmetricLoadDialog.js?v=51d319a677',
					'js/electrisim/shortCircuit.js?v=6c95e98547',
					'js/electrisim/impedanceDialog.js?v=da54b3ca8e',
					'js/electrisim/wardDialog.js?v=a231ecb0db',
					'js/electrisim/extendedWardDialog.js?v=f3ea799a3d',
					'js/electrisim/motorDialog.js?v=1192dccaee',
					'js/electrisim/storageDialog.js?v=e7bee51f1c',
					'js/electrisim/OpenDss1phDialogs.js?v=eccac78b42',
					'js/electrisim/dialogs/RegControlDialog.js?v=a36ccf1b3a',
					'js/electrisim/dialogs/CapControlDialog.js?v=1fbea21a8e',
					'js/electrisim/dialogs/StorageControllerDialog.js?v=6ed1d6429d',
					'js/electrisim/dialogs/WindTurbineControllerDialog.js?v=1af3700096',
					'js/electrisim/dialogs/WindTurbineDynamicControllerDialog.js?v=fc2bd12c6b',
					'js/electrisim/dialogs/ParkControllerDialog.js?v=a03ea85325',
					'js/electrisim/dialogs/PlantSupervisoryControllerDialog.js?v=08ab7bd8a6',
					'js/electrisim/SSCDialog.js?v=5c253aaad8',
					'js/electrisim/SVCDialog.js?v=394a32d5b8',
					'js/electrisim/TCSCDialog.js?v=5760cf6e76',
					'js/electrisim/dcLineDialog.js?v=59bd89ff2e',
					'js/electrisim/configureAttributes.js?v=05efa265d8',
					// MapEditorDialog.js is pulled in by mapInitializer.js's static import
					'js/electrisim/map/mapInitializer.js?v=8322887964',
					'js/electrisim/supportingFunctions.js?v=3ed80b672a',
					'js/electrisim/loadFlow.js?v=159d86db52',
					'js/electrisim/loadflowOpenDss.js?v=979891df5f',
					'js/electrisim/optimalPowerFlow.js?v=7cc539a4e9',
					'js/electrisim/timeSeriesSimulation.js?v=97a8bc6d4e',
					'js/electrisim/contingencyAnalysis.js?v=ed61cc8870',
					'js/electrisim/dataCenterSiteScreening.js?v=284cdeb04b'
					// Loaded on demand by their menu actions in app.min.js, which
					// fall back to import() when the global is not defined yet:
					// arcFlash, motorStarting, transientStability, eigenvalueAnalysis,
					// protectionCoordination, bessSizing, bessPreliminaryDesign, gridCodePqAnalysis, gridCodeVqAnalysis, dgInterconnection, bessDispatchReversal
				];

				// Sign-in and subscription, run right after the editor has started. Checkout is a redirect to a page the
				// server creates, so the Stripe SDK is not loaded here.
				var authScripts = [
					'js/electrisim/loginsubscription/auth-handler.js?v=1e4f156b63',
					'js/electrisim/loginsubscription/stripe-subscription.js?v=9e975e0155'
				];

				// Tables of the dialogs and type libraries. Served from this site: with a CDN, a network that blocks it
				// (company firewalls do) left the editor on the loading screen.
				var AG_GRID = 'js/vendor/ag-grid-community-31.3.2.min.js';

				// Studies loaded by their menu actions: fetched (not run) once the browser is idle, so they open at once
				var idleModules = [
					'js/electrisim/arcFlash.js?v=a82ac0410d',
					'js/electrisim/motorStarting.js?v=5c041b6826',
					'js/electrisim/transientStability.js?v=9bc15fdb3f',
					'js/electrisim/eigenvalueAnalysis.js?v=dac8921e1d',
					'js/electrisim/protectionCoordination.js?v=a8bf7d8510',
					'js/electrisim/dgInterconnection.js?v=508f493171',
					'js/electrisim/bessDispatchReversal.js?v=2256ccb98d'
				];

				function fetchIdleModules()
				{
					var idle = window.requestIdleCallback || function(fn) { setTimeout(fn, 3000); };
					idle(function()
					{
						idleModules.forEach(function(src)
						{
							var link = document.createElement('link');
							link.rel = 'modulepreload';
							link.fetchPriority = 'low';
							link.href = src;
							document.head.appendChild(link);
						});
					});
				}

				// Terminal labels: hook draw.io redraw in classic scope (mxShape is a bare global here).
				// ES module assigns window.__electrisimPaintTrafoLabels when dialogInitializer loads.
				function installTrafoRedrawHook()
				{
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
				}

				// Shown instead of an endless "Loading..." when the editor itself cannot be fetched
				function showLoadFailure()
				{
					var status = document.getElementById('geStatus');
					if (status == null) return;
					window.onerror = null;
					status.textContent = 'The editor could not be loaded. Check your internet connection and try again.';
					status.parentNode.classList.add('geLoadFailed');
					var retry = document.createElement('button');
					retry.type = 'button';
					retry.className = 'geLoadRetry';
					retry.textContent = 'Try again';
					retry.onclick = function() { window.location.reload(); };
					status.parentNode.insertBefore(retry, status.nextSibling);
				}

				function loadAppJS()
				{
					// auth-globals.js runs before app.min.js, which uses its functions
					addScript('js/electrisim/auth-globals.js?v=e62233e486', false, function()
					{
						addScript('js/app.min.js?v=8f734bb909', false, function(ok)
						{
							if (!ok || typeof EditorUi === 'undefined')
							{
								showLoadFailure();
								return;
							}

							// Use browser print dialog for PDF export (exp.draw.io is deprecated; no external server needed)
							EditorUi.prototype.printPdfExport = true;

							var bootScripts = [
								'js/electrisim/utils/mxSvgCanvasEmptyImageFix.js?v=a29952b6ef',
								// Shape packages as <script> elements instead of eval() (Content-Security-Policy without
								// 'unsafe-eval', see stencilScriptLoader.js)
								'js/electrisim/utils/stencilScriptLoader.js?v=7c990cf23e'
							];

							// Turns draw.io's external converters and icon search off, which app.min.js has just switched on
							if (!supportedDomain) bootScripts.unshift('js/PostConfig.js');

							addClassicScripts(bootScripts, function()
							{
								// The electrical shapes load before the first diagram
								if (typeof window.electrisimLoadShapePackage === 'function')
								{
									window.electrisimLoadShapePackage(SHAPES_PATH + '/mxElectrical.js', startElectrisim);
								}
								else
								{
									startElectrisim();
								}
							});
						});
					});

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
				}

				function startElectrisim()
				{
					// Bridge mx* from classic global scope to window for ES modules (transformer terminal labels, etc.)
					addScript('js/electrisim/utils/drawioGlobalsBridge.js?v=27aa0a13a0', false, function()
					{
						installTrafoRedrawHook();
						addModules(electrisimScripts, function()
						{
							mxScriptsLoaded = true;
							checkAllLoaded();
							addModules(authScripts);
							addScript(AG_GRID, false, function(ok)
							{
								if (!ok) console.error('AG Grid did not load: the tables of dialogs and libraries are unavailable.');
								fetchIdleModules();
							});
						});
					});
				}

				if (!supportedDomain || mxIsElectron)
				{
					addScript('js/PreConfig.js', false, loadAppJS);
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
                status.textContent = 'Still loading the editor…';
            }
        };
