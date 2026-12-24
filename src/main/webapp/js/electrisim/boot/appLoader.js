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
                            import('../connectionLock.js?v=47a9237d75')
                                .then(function (m) { m.installConnectionLock(app); })
                                .catch(function (e) { console.warn('Connection Lock not installed:', e); });
                            // Results belong to the diagram they were calculated for: close them when another opens
                            import('../results/closeResultPanels.js?v=9908aefdb0')
                                .then(function (m) { m.closeResultPanelsOnDiagramChange(app); })
                                .catch(function (e) { console.warn('Result panels stay open on a page change:', e); });
                            // New symbols are called "Bus 1", "Bus 2", ...
                            import('../utils/elementNames.js?v=87cea3f800').catch(function (e) { console.warn('Element names:', e); });
                            // How to begin, on an empty sheet
                            import('../emptySheetHint.js?v=737a1b713e').then(function (m) { m.installEmptySheetHint(app); }).catch(function (e) { console.warn('Hint on the empty sheet:', e); });
                            // Tabs of the dialogs: reachable with the keyboard
                            import('../utils/tabKeyboard.js?v=96e7c9d84e').then(function (m) { m.installTabKeyboard(); }).catch(function (e) { console.warn('Tab keyboard:', e); });
                            // A study that has nothing to work on says so before its dialog opens
                            import('../studyNeeds.js?v=c6e2b3785d')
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
					'js/electrisim/menuSearch.js?v=dcfa615d7d',
					'js/electrisim/importLayoutDialog.js?v=645214e7fb',
					'js/electrisim/networkLayout.js?v=f7df802334',
					'js/electrisim/singlePhaseImport.js?v=25bc1ec721',
					'js/electrisim/modelFiles.js?v=85bbb1eabf',
					'js/electrisim/startDialog.js?v=eaed0aba42',
					'js/electrisim/navigatorMap.js?v=b97e478354',
					'js/electrisim/lazy-loader.js?v=397e53a590',
					// Then load performance utilities
					'js/electrisim/utils/domCache.js?v=4f00b64461',
					'js/electrisim/utils/batchDOM.js?v=2a6b81210e',
					'js/electrisim/utils/performanceTracker.js?v=a0878deb89',
					'js/electrisim/utils/performanceUtils.js?v=bb1336c2fa',
					'js/electrisim/utils/pageVisibilityManager.js?v=dcde982567',
					'js/electrisim/utils/performanceMonitor.js?v=e40e4d3839',
					'js/electrisim/utils/autoInitOptimizers.js?v=675eaccc9a',
					// Then load other utilities and dialogs
					'js/electrisim/dialogs/EditDataDialog.js?v=c95ad5f068',
					'js/electrisim/results/resultBoxes.js?v=63e4105930',
					'js/electrisim/results/flowDirectionVisualization.js?v=520b9ca52a',
					'js/electrisim/results/loadFlowAnimation.js?v=cf6a5bf8d5',
					'js/electrisim/results/loadFlowColouring.js?v=16dc6170ed',
					'js/electrisim/results/timeSeriesPlayback.js?v=c63b44749d',
					'js/electrisim/results/faultCurrentWaveform.js?v=fa052e6cea',
					'js/electrisim/results/networkHealthDashboard.js?v=7584dcffb5',
					'js/electrisim/utils/snapshotStore.js?v=3451b31487',
					'js/electrisim/results/scenarioCompare.js?v=8928eade7d',
					'js/electrisim/results/lineCurrentCharacteristic.js?v=82b572f191',
					'js/electrisim/results/engineeringReport.js?v=4202535c89',
					'js/electrisim/dialogs/ComponentsDataDialog.js?v=4d10551460',
					'js/electrisim/utils/cellUtils.js?v=d7433109b7',
					'js/electrisim/utils/networkPreparation.js?v=35fd2bb5b5',
					'js/electrisim/ensureSubscriptionFunctions.js?v=99777c1f1a',
					'js/electrisim/dialogs/dialogInitializer.js?v=200ed68e44',
					'js/electrisim/dialogs/BessSizingDialog.js?v=a80f74b0c6',
					'js/electrisim/dialogs/RPCDialog.js?v=95d03d948a',
					'js/electrisim/dialogs/RPCResultsDialog.js?v=4a9a135837',
					'js/electrisim/dialogs/GridCodePqDialog.js?v=0d20146b1d',
					'js/electrisim/dialogs/GridCodePqResultsDialog.js?v=c2238c4bad',
					'js/electrisim/dialogs/GridCodeVqDialog.js?v=4e306c1723',
					'js/electrisim/dialogs/GridCodeVqResultsDialog.js?v=60095bf916',
					'js/electrisim/dialogs/DiagnosticReportDialog.js?v=f440f2ca40',
					'js/electrisim/dialogs/OptimalPowerFlowDialog.js?v=b6a62fd6ba',
					'js/electrisim/dialogs/OptimalPowerFlowResultsDialog.js?v=a54260b452',
					'js/electrisim/dialogs/TimeSeriesSimulationDialog.js?v=70a9394ad8',
					'js/electrisim/dialogs/TimeSeriesSimulationResultsDialog.js?v=9f7ae1a64f',
					'js/electrisim/dialogs/TransientStabilityDialog.js?v=76c5552eb7',
					'js/electrisim/dialogs/TransientStabilityResultsDialog.js?v=a5fa8e6431',
					'js/electrisim/dialogs/EigenvalueAnalysisDialog.js?v=da8b7c9f0c',
					'js/electrisim/dialogs/EigenvalueResultsDialog.js?v=8ad9efb8db',
					'js/electrisim/dialogs/ContingencyDialog.js?v=0d8974eb58',
					'js/electrisim/dialogs/ShortCircuitDialog.js?v=53ed2f37a6',
					'js/electrisim/lineBaseDialog.js?v=959e729f57',
					'js/electrisim/LibraryDialogManager.js?v=e2a902446b',
					'js/electrisim/lineLibraryDialog.js?v=d739e1cd00',
					'js/electrisim/externalGridDialog.js?v=845a13a129',
					'js/electrisim/generatorDialog.js?v=55fc3cf37c',
					'js/electrisim/staticGeneratorDialog.js?v=567123185d',
					'js/electrisim/windTurbineDialog.js?v=1822f7d4ee',
					'js/electrisim/asymmetricStaticGeneratorDialog.js?v=8c967a49ed',
					'js/electrisim/busDialog.js?v=7fd3e29164',
					'js/electrisim/transformerBaseDialog.js?v=17fcb15d9f',
					'js/electrisim/transformerLibraryDialog.js?v=0177a198d9',
					'js/electrisim/threeWindingTransformerBaseDialog.js?v=b6b5d792be',
					'js/electrisim/threeWindingTransformerLibraryDialog.js?v=d0283606d3',
					'js/electrisim/shuntReactorDialog.js?v=16471b7568',
					'js/electrisim/capacitorDialog.js?v=4165d344f0',
					'js/electrisim/loadDialog.js?v=1752b2af44',
					'js/electrisim/asymmetricLoadDialog.js?v=420eb3d826',
					'js/electrisim/shortCircuit.js?v=75d467af95',
					'js/electrisim/impedanceDialog.js?v=b676818a7e',
					'js/electrisim/wardDialog.js?v=1f7b3c4567',
					'js/electrisim/extendedWardDialog.js?v=86ac12a569',
					'js/electrisim/motorDialog.js?v=5c95662a39',
					'js/electrisim/storageDialog.js?v=b4eb6b3166',
					'js/electrisim/OpenDss1phDialogs.js?v=32c650d188',
					'js/electrisim/dialogs/RegControlDialog.js?v=dda4e44da8',
					'js/electrisim/dialogs/CapControlDialog.js?v=9b5fb48b9d',
					'js/electrisim/dialogs/StorageControllerDialog.js?v=3db8d22119',
					'js/electrisim/dialogs/WindTurbineControllerDialog.js?v=9af37a6e49',
					'js/electrisim/dialogs/WindTurbineDynamicControllerDialog.js?v=fc52be2409',
					'js/electrisim/dialogs/ParkControllerDialog.js?v=4ace1ff4a8',
					'js/electrisim/dialogs/PlantSupervisoryControllerDialog.js?v=b72103d28d',
					'js/electrisim/SSCDialog.js?v=8f91aec9ca',
					'js/electrisim/SVCDialog.js?v=b68b2febf9',
					'js/electrisim/TCSCDialog.js?v=78bcd63ce5',
					'js/electrisim/dcLineDialog.js?v=f49c0f0bbc',
					'js/electrisim/configureAttributes.js?v=803a42cda1',
					// MapEditorDialog.js is pulled in by mapInitializer.js's static import
					'js/electrisim/map/mapInitializer.js?v=1a2054004c',
					'js/electrisim/supportingFunctions.js?v=e22d58904a',
					'js/electrisim/loadFlow.js?v=764ef70714',
					'js/electrisim/loadflowOpenDss.js?v=fc3b2a523c',
					'js/electrisim/optimalPowerFlow.js?v=8b39c91c19',
					'js/electrisim/timeSeriesSimulation.js?v=eac85e5951',
					'js/electrisim/contingencyAnalysis.js?v=17ef3ac86b',
					'js/electrisim/dataCenterSiteScreening.js?v=487227888b'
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
					'js/electrisim/arcFlash.js?v=d9798afae4',
					'js/electrisim/motorStarting.js?v=805e5019e1',
					'js/electrisim/transientStability.js?v=6f1fe453c3',
					'js/electrisim/eigenvalueAnalysis.js?v=f378a03091',
					'js/electrisim/protectionCoordination.js?v=d65f4b9c9b',
					'js/electrisim/dgInterconnection.js?v=e3ee6a4b54',
					'js/electrisim/bessDispatchReversal.js?v=816e9ea9f5'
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
						addScript('js/app.min.js?v=d42a7a74c2', false, function(ok)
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
