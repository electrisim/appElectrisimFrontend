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
                            import('../connectionLock.js?v=86703fd2c2')
                                .then(function (m) { m.installConnectionLock(app); })
                                .catch(function (e) { console.warn('Connection Lock not installed:', e); });
                            // Results belong to the diagram they were calculated for: close them when another opens
                            import('../results/closeResultPanels.js?v=9908aefdb0')
                                .then(function (m) { m.closeResultPanelsOnDiagramChange(app); })
                                .catch(function (e) { console.warn('Result panels stay open on a page change:', e); });
                            // New symbols are called "Bus 1", "Bus 2", ...
                            import('../utils/elementNames.js?v=559f677298').catch(function (e) { console.warn('Element names:', e); });
                            // How to begin, on an empty sheet
                            import('../emptySheetHint.js?v=047f375ed2').then(function (m) { m.installEmptySheetHint(app); }).catch(function (e) { console.warn('Hint on the empty sheet:', e); });
                            // Tabs of the dialogs: reachable with the keyboard
                            import('../utils/tabKeyboard.js?v=96e7c9d84e').then(function (m) { m.installTabKeyboard(); }).catch(function (e) { console.warn('Tab keyboard:', e); });
                            // A study that has nothing to work on says so before its dialog opens
                            import('../studyNeeds.js?v=92a9328bf5')
                                .then(function (m) { m.installStudyNeeds(app); })
                                .catch(function (e) { console.warn('Studies check the diagram themselves:', e); });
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
					'js/electrisim/utils/lazyLabelBounds.js?v=80fbd35aec',
					// Load SAFE performance optimizer FIRST
					'js/electrisim/safe-performance-optimizer.js?v=ededd5aa02',
					'js/electrisim/resizableDialogs.js?v=32679fc7a9',
					'js/electrisim/templateGallery.js?v=9ea758563c',
					'js/electrisim/menuSearch.js?v=5f4ba2b75a',
					'js/electrisim/importLayoutDialog.js?v=645214e7fb',
					'js/electrisim/networkLayout.js?v=c78d12497c',
					'js/electrisim/singlePhaseImport.js?v=e83d12f31f',
					'js/electrisim/modelFiles.js?v=85bbb1eabf',
					'js/electrisim/browserFiles.js?v=fb20c5e21a',
					'js/electrisim/sidebarInsert.js?v=181a60f39d',
					'js/electrisim/startDialog.js?v=eaed0aba42',
					'js/electrisim/navigatorMap.js?v=b97e478354',
					'js/electrisim/lazy-loader.js?v=8e85f2a36f',
					// Then load performance utilities
					'js/electrisim/utils/domCache.js?v=4f00b64461',
					'js/electrisim/utils/batchDOM.js?v=2a6b81210e',
					'js/electrisim/utils/performanceTracker.js?v=a0878deb89',
					'js/electrisim/utils/performanceUtils.js?v=bb1336c2fa',
					'js/electrisim/utils/pageVisibilityManager.js?v=dcde982567',
					'js/electrisim/utils/performanceMonitor.js?v=e40e4d3839',
					'js/electrisim/utils/autoInitOptimizers.js?v=675eaccc9a',
					// Then load other utilities and dialogs
					'js/electrisim/dialogs/EditDataDialog.js?v=6848e44538',
					'js/electrisim/results/resultBoxes.js?v=3eff38944a',
					'js/electrisim/results/flowDirectionVisualization.js?v=eec1a5cf58',
					'js/electrisim/results/loadFlowAnimation.js?v=cf6a5bf8d5',
					'js/electrisim/results/loadFlowColouring.js?v=16dc6170ed',
					'js/electrisim/results/timeSeriesPlayback.js?v=c63b44749d',
					'js/electrisim/results/faultCurrentWaveform.js?v=fa052e6cea',
					'js/electrisim/results/networkHealthDashboard.js?v=f0ecab5a85',
					'js/electrisim/utils/snapshotStore.js?v=3451b31487',
					'js/electrisim/results/scenarioCompare.js?v=8928eade7d',
					'js/electrisim/results/lineCurrentCharacteristic.js?v=beb9292ab3',
					'js/electrisim/results/engineeringReport.js?v=58658016d7',
					'js/electrisim/dialogs/ComponentsDataDialog.js?v=2ac17bb054',
					'js/electrisim/utils/cellUtils.js?v=d7433109b7',
					'js/electrisim/utils/networkPreparation.js?v=35fd2bb5b5',
					'js/electrisim/ensureSubscriptionFunctions.js?v=99777c1f1a',
					'js/electrisim/dialogs/dialogInitializer.js?v=631a1af3bc',
					'js/electrisim/dialogs/BessSizingDialog.js?v=7d5806a3dd',
					'js/electrisim/dialogs/RPCDialog.js?v=631294d220',
					'js/electrisim/dialogs/RPCResultsDialog.js?v=856258f0e7',
					'js/electrisim/dialogs/GridCodePqDialog.js?v=f79ea684f5',
					'js/electrisim/dialogs/GridCodePqResultsDialog.js?v=25900d060d',
					'js/electrisim/dialogs/GridCodeVqDialog.js?v=44672678d7',
					'js/electrisim/dialogs/GridCodeVqResultsDialog.js?v=5d71792af4',
					'js/electrisim/dialogs/DiagnosticReportDialog.js?v=f440f2ca40',
					'js/electrisim/dialogs/OptimalPowerFlowDialog.js?v=bcc2199516',
					'js/electrisim/dialogs/OptimalPowerFlowResultsDialog.js?v=da516e798a',
					'js/electrisim/dialogs/TimeSeriesSimulationDialog.js?v=4219439595',
					'js/electrisim/dialogs/TimeSeriesSimulationResultsDialog.js?v=9f7ae1a64f',
					'js/electrisim/dialogs/TransientStabilityDialog.js?v=0518eb1053',
					'js/electrisim/dialogs/TransientStabilityResultsDialog.js?v=a5fa8e6431',
					'js/electrisim/dialogs/EigenvalueAnalysisDialog.js?v=63af8b7302',
					'js/electrisim/dialogs/EigenvalueResultsDialog.js?v=8ad9efb8db',
					'js/electrisim/dialogs/ContingencyDialog.js?v=0cb4bc54c1',
					'js/electrisim/dialogs/ShortCircuitDialog.js?v=ff63af1665',
					'js/electrisim/lineBaseDialog.js?v=f0b200cf37',
					'js/electrisim/LibraryDialogManager.js?v=e2a902446b',
					'js/electrisim/lineLibraryDialog.js?v=d739e1cd00',
					'js/electrisim/externalGridDialog.js?v=164ba0de63',
					'js/electrisim/generatorDialog.js?v=7d5a1d2a50',
					'js/electrisim/staticGeneratorDialog.js?v=a7f169d81d',
					'js/electrisim/windTurbineDialog.js?v=959a033561',
					'js/electrisim/asymmetricStaticGeneratorDialog.js?v=5db93ba3ce',
					'js/electrisim/busDialog.js?v=deee828eba',
					'js/electrisim/transformerBaseDialog.js?v=687a3ef7fe',
					'js/electrisim/transformerLibraryDialog.js?v=0177a198d9',
					'js/electrisim/threeWindingTransformerBaseDialog.js?v=15b6cef686',
					'js/electrisim/threeWindingTransformerLibraryDialog.js?v=d0283606d3',
					'js/electrisim/shuntReactorDialog.js?v=a05e7d0dcd',
					'js/electrisim/capacitorDialog.js?v=b4c22593f5',
					'js/electrisim/loadDialog.js?v=a695760034',
					'js/electrisim/asymmetricLoadDialog.js?v=70d6333d30',
					'js/electrisim/shortCircuit.js?v=2445e440ef',
					'js/electrisim/impedanceDialog.js?v=5867a52426',
					'js/electrisim/wardDialog.js?v=5cbbaa8566',
					'js/electrisim/extendedWardDialog.js?v=6000f7dde1',
					'js/electrisim/motorDialog.js?v=4fe3a1168e',
					'js/electrisim/storageDialog.js?v=3a8b987566',
					'js/electrisim/OpenDss1phDialogs.js?v=7e3a81ad6b',
					'js/electrisim/dialogs/RegControlDialog.js?v=81380529dd',
					'js/electrisim/dialogs/CapControlDialog.js?v=b905d1121c',
					'js/electrisim/dialogs/StorageControllerDialog.js?v=71b5210712',
					'js/electrisim/dialogs/WindTurbineControllerDialog.js?v=875dc73777',
					'js/electrisim/dialogs/WindTurbineDynamicControllerDialog.js?v=f63a1c46a9',
					'js/electrisim/dialogs/ParkControllerDialog.js?v=79bf20c754',
					'js/electrisim/dialogs/PlantSupervisoryControllerDialog.js?v=f1830e19b4',
					'js/electrisim/SSCDialog.js?v=d0ea045dcb',
					'js/electrisim/SVCDialog.js?v=e2af8b36d9',
					'js/electrisim/TCSCDialog.js?v=860d4d6f9e',
					'js/electrisim/dcLineDialog.js?v=45f9140d19',
					'js/electrisim/configureAttributes.js?v=363106b14f',
					// MapEditorDialog.js is pulled in by mapInitializer.js's static import
					'js/electrisim/map/mapInitializer.js?v=73612418af',
					'js/electrisim/supportingFunctions.js?v=088b9db914',
					'js/electrisim/loadFlow.js?v=4cf3d04319',
					'js/electrisim/loadflowOpenDss.js?v=7d42c50727',
					'js/electrisim/optimalPowerFlow.js?v=c9b5152d4a',
					'js/electrisim/timeSeriesSimulation.js?v=7869b78657',
					'js/electrisim/contingencyAnalysis.js?v=048e5c8b95',
					'js/electrisim/dataCenterSiteScreening.js?v=3ce6553e95'
					// Loaded on demand by their menu actions in app.min.js, which
					// fall back to import() when the global is not defined yet:
					// arcFlash, motorStarting, transientStability, eigenvalueAnalysis,
					// protectionCoordination, bessSizing, bessPreliminaryDesign, gridCodePqAnalysis, gridCodeVqAnalysis, dgInterconnection, bessDispatchReversal
				];

				// Sign-in and subscription, run right after the editor has started. Checkout is a redirect to a page the
				// server creates, so the Stripe SDK is not loaded here.
				var authScripts = [
					'js/electrisim/loginsubscription/auth-handler.js?v=1e4f156b63',
					'js/electrisim/loginsubscription/stripe-subscription.js?v=5f8028106b'
				];

				// Tables of the dialogs and type libraries. Served from this site: with a CDN, a network that blocks it
				// (company firewalls do) left the editor on the loading screen.
				var AG_GRID = 'js/vendor/ag-grid-community-31.3.2.min.js';

				// Studies loaded by their menu actions: fetched (not run) once the browser is idle, so they open at once
				var idleModules = [
					'js/electrisim/arcFlash.js?v=0c7571db0e',
					'js/electrisim/motorStarting.js?v=37b7d0b85d',
					'js/electrisim/transientStability.js?v=ac5fe4f262',
					'js/electrisim/eigenvalueAnalysis.js?v=4f62451ee9',
					'js/electrisim/protectionCoordination.js?v=3d0de055d2',
					'js/electrisim/dgInterconnection.js?v=8167cf3bde',
					'js/electrisim/bessDispatchReversal.js?v=73f065643b'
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
						addScript('js/app.min.js?v=e82704d24f', false, function(ok)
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
