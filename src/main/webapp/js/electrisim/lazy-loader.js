/**
 * Lazy Loader Module for Electrisim
 * Loads scripts and modules on-demand to improve initial page load performance
 * This reduces Total Blocking Time and improves Speed Index
 */

(function() {
    'use strict';
    
    // Version stamp of each module, written by scripts/stamp-module-imports.js (npm run stamp-modules):
    // the same ?v= its imports and script tags carry elsewhere, so a module loaded here is the same
    // instance, and after a deploy a changed module is fetched fresh rather than from the cache.
    // @module-stamps-begin
    const MODULE_STAMPS = {
        'Dialog': 'cfd6f5eee1',
        'LibraryDialogManager': 'f6d0b5ae29',
        'OpenDss1phDialogs': '8451c65022',
        'PVSystemDialog': 'd6b97458b8',
        'SSCDialog': '8327bf076f',
        'SVCDialog': '0148487790',
        'TCSCDialog': 'e77082959a',
        'aiAgent/agentLoop': '1dd39e55d6',
        'aiAgent/agentTools': '3cd02448d6',
        'aiAgent/aiAgentPanel': '1f02ee3d3b',
        'aiAgent/elementCatalog': '838f97119e',
        'aiAgent/graphEditor': '1330c69ab2',
        'aiAgent/openaiClient': '68db1d2a89',
        'applyElectrisimImportSidecar': '305ab0fd14',
        'arcFlash': '6ec5e87c2a',
        'asymmetricLoadDialog': '4bc91b2039',
        'asymmetricStaticGeneratorDialog': 'c481b41be5',
        'auth-globals': '4c15c9ad41',
        'autoInitEdgeOverlays': 'ed7cc0c35d',
        'b2bVscDialog': 'c6fe0cd4c2',
        'bessDispatchReversal': '8725649665',
        'bessPlantBuilder': 'a71d45e102',
        'bessPreliminaryDesign': 'e34c0b2e95',
        'bessSizing': '3c50b5cc50',
        'boot/appLoader': '6cb0850b35',
        'boot/headScripts': '4ca84e9a63',
        'busDialog': '947f377048',
        'cableAmpacity': '1a8d6eda52',
        'cableConstructionEditor': 'a74f70c3fb',
        'cableLibrary': 'b9738fe52c',
        'capacitorDialog': 'daf7740a6d',
        'config/environment': '99cfb3065e',
        'configureAttributes': '29f1589127',
        'connectionHandler': 'af91d4a1ce',
        'connectionLock': 'b124a1fd18',
        'contingencyAnalysis': 'c45e65f107',
        'core': '62051e7aa5',
        'core-readable': '2da4a3aef9',
        'core.min': 'c54b965c0c',
        'dataCenterLoadLoss': '6baf5fa869',
        'dataCenterSiteScreening': 'e96f80fd6f',
        'dcBusDialog': 'e938603906',
        'dcLineDialog': 'd419480954',
        'dgInterconnection': 'b35fb16154',
        'dialogs/AnsiShortCircuitResultsDialog': 'c1e3f63b05',
        'dialogs/ArcFlashDialog': 'e9efa9f726',
        'dialogs/ArcFlashResultsDialog': '6b3486a3a5',
        'dialogs/BessDispatchReversalDialog': 'f64ee32db8',
        'dialogs/BessDispatchReversalResultsDialog': 'f505fc4666',
        'dialogs/BessPreliminaryDesignDialog': '16684ca53a',
        'dialogs/BessPreliminaryDesignResultsDialog': '9cd99a7a5a',
        'dialogs/BessSizingDialog': '8336c75a4b',
        'dialogs/CableAmpacityDialog': '8b0a672584',
        'dialogs/CableAmpacityResultsDialog': '07d4e6103a',
        'dialogs/CableDatasheetImportDialog': '702ea43d8b',
        'dialogs/CapControlDialog': '88326ab0cb',
        'dialogs/ComponentsDataDialog': '62f91ff62e',
        'dialogs/ContingencyDialog': 'b0e17ddde4',
        'dialogs/ContingencyResultsDialog': '4ad8d6c735',
        'dialogs/DataCenterLoadLossDialog': '5f651731f9',
        'dialogs/DataCenterLoadLossResultsDialog': 'eb11b37717',
        'dialogs/DataCenterSiteScreeningDialog': '1de2b895d8',
        'dialogs/DataCenterSiteScreeningResultsDialog': '2ef362c3b6',
        'dialogs/DgInterconnectionDialog': 'de0eb351ac',
        'dialogs/DgInterconnectionResultsDialog': '6e1a3531cd',
        'dialogs/DiagnosticReportDialog': 'ae9e5b4ce9',
        'dialogs/EconomicAnalysisDialog': 'f2bdf8c316',
        'dialogs/EconomicAnalysisResultsDialog': 'c59390b120',
        'dialogs/EditDataDialog': '5e6eba321f',
        'dialogs/EigenvalueAnalysisDialog': 'c4f39180d0',
        'dialogs/EigenvalueResultsDialog': 'e5256a3d88',
        'dialogs/ExportAvailabilityDialog': '930f268a4e',
        'dialogs/ExportAvailabilityResultsDialog': '6290cfcfb8',
        'dialogs/GridCodePqDialog': 'cc5df6807a',
        'dialogs/GridCodePqResultsDialog': 'a807e0fe72',
        'dialogs/GridCodeVqDialog': 'c4a2deb333',
        'dialogs/GridCodeVqResultsDialog': '7841165425',
        'dialogs/GridFormingEmtDialog': '3cc5c1378b',
        'dialogs/GridFormingEmtResultsDialog': '98f31b4fa5',
        'dialogs/GridFormingStatcomDialog': '341b552dc0',
        'dialogs/GridFormingStatcomResultsDialog': '0382cec984',
        'dialogs/HarmonicAnalysisDialog': 'e4d5489f85',
        'dialogs/HarmonicAnalysisResultsDialog': '7205365386',
        'dialogs/HarmonicAssessmentDialog': '8ba5022cf6',
        'dialogs/HarmonicAssessmentResultsDialog': 'eaf36d4bce',
        'dialogs/LoadFlowDialog': 'f742cf5a72',
        'dialogs/MapEditorDialog': 'bdeadb8a83',
        'dialogs/MonteCarloResultsDialog': '4de2277435',
        'dialogs/MotorStartingDialog': '4c0af915ae',
        'dialogs/MotorStartingResultsDialog': 'b8136eff00',
        'dialogs/OffshoreWindDesignDialog': '8ef3bc9900',
        'dialogs/OpenDSSLoadFlowDialog': 'aacc2f9be1',
        'dialogs/OptimalPowerFlowDialog': '16bf1a9a6c',
        'dialogs/OptimalPowerFlowResultsDialog': '0e745636f6',
        'dialogs/OvervoltageCascadeDialog': '54cbe46162',
        'dialogs/OvervoltageCascadeResultsDialog': '8ee2078179',
        'dialogs/ParkControllerDialog': '06808aa770',
        'dialogs/PlantSupervisoryControllerDialog': '22a8e5196b',
        'dialogs/PoiFaultStudyResultsDialog': '3562a41e7f',
        'dialogs/ProtectionCoordinationDialog': '95a1baa6f6',
        'dialogs/ProtectionCoordinationResultsDialog': '1dc875b8c4',
        'dialogs/RPCDialog': 'ead739083b',
        'dialogs/RPCResultsDialog': '54b9526834',
        'dialogs/RegControlDialog': 'd805eb7c69',
        'dialogs/ShortCircuitDialog': '5713b159d7',
        'dialogs/StorageControllerDialog': '2bfabc6def',
        'dialogs/TimeSeriesSimulationDialog': '1dafc419cb',
        'dialogs/TimeSeriesSimulationResultsDialog': '3077ed7f8e',
        'dialogs/TransformerDatasheetImportDialog': 'f699425203',
        'dialogs/TransientStabilityDialog': '5f76d62df6',
        'dialogs/TransientStabilityResultsDialog': 'd23b4b19f3',
        'dialogs/VoltageStabilityDialog': '7003d1d592',
        'dialogs/VoltageStabilityRankingDialog': '047bab9bed',
        'dialogs/VoltageStabilityResultsDialog': '1b51688414',
        'dialogs/WeakGridConnectionDialog': 'ecfe942b4a',
        'dialogs/WeakGridConnectionResultsDialog': '936fa69b16',
        'dialogs/WindTurbineControllerDialog': '3691291c22',
        'dialogs/WindTurbineDynamicControllerDialog': '4d94c78bff',
        'dialogs/dialogInitializer': 'f1f0d59f17',
        'economicAnalysis': '837ad4f1cb',
        'editorExtensions': '079f8b4a40',
        'eigenvalueAnalysis': 'ff1a1411cf',
        'electricalSymbols': '2595d03485',
        'ensureSubscriptionFunctions': '7aba60afee',
        'exportAvailability': '51707f7b55',
        'exportAvailabilityMath': 'ecedfe65c9',
        'exportAvailabilityWorkbook': '5375d77282',
        'extendedWardDialog': 'aa8b7f8e4a',
        'externalGridDialog': '7ad6142407',
        'generatorDialog': '342896d02b',
        'gridCodePqAnalysis': 'dd778e2bf5',
        'gridCodeVqAnalysis': 'cfdd89ad6d',
        'gridFormingEmt': '680d21cf7b',
        'gridFormingStatcom': '584cbaedf7',
        'harmonicAssessment': '88c33147de',
        'impedanceDialog': '39c2051820',
        'importRadialLayout': 'feb18b9e8d',
        'index': '5be2fa60f3',
        'lineBaseDialog': '19f430e2c3',
        'lineDcDialog': 'fd8cf794e1',
        'lineLibraryDialog': '5adfa03d7e',
        'loadDcDialog': '2d955e0f37',
        'loadDialog': '3123ece608',
        'loadFlow': '1c533c5ed3',
        'loadflowOpenDss': '946cb1b578',
        'loginsubscription/auth-handler': '81d9557f42',
        'loginsubscription/freeTier': '168d5e94f6',
        'loginsubscription/maintenance-mode': '9715c7b2c3',
        'loginsubscription/stripe': 'cfb5ee2f27',
        'loginsubscription/stripe-subscription': 'c10ef751c8',
        'map/ArrayCablePanel': '4985177115',
        'map/MapEditor': '972af835ca',
        'map/arrayCables': 'f816c635ca',
        'map/farmLayout': 'dfa2c377e5',
        'map/mapDom': '7fcf2447d5',
        'map/mapInitializer': '568ddae643',
        'map/mapToElectricalModel': '16aae247cd',
        'map/mapUtils': '7cb8671de2',
        'measurementDialog': 'f84ccb070a',
        'mobileNotice': '52f0ea4a4e',
        'motorDialog': 'd64da48b58',
        'motorStarting': '003e608082',
        'navigatorMap': 'ea51474174',
        'offshoreWindDesign': '240985773a',
        'optimalPowerFlow': '0635afd586',
        'overvoltageCascade': 'b3f67adbf1',
        'owfDesign/ResultsPage': '67b8abfd9d',
        'owfDesign/designCharts': '327ee8420b',
        'owfDesign/designLayout': '3ec328c213',
        'owfDesign/designModel': '64d83db997',
        'owfDesign/designReport': 'b90ed6363f',
        'owfDesign/designToModel': '76528f2d82',
        'owfDesign/geoImport': '9db545b842',
        'pages/auth-callback': '83b8382843',
        'pages/cancel': '4ad7974f82',
        'pages/forgot-password': '69bd0c7372',
        'pages/login': '1326859dad',
        'pages/reset-password': '1add8bab29',
        'pages/subscription': 'bbf222d577',
        'pages/success': '7549e49b03',
        'performance-metrics': '32588de2e5',
        'performance-optimizer': '7d3fa36b9d',
        'protectionCoordination': '4670c53dcb',
        'resizableDialogs': '9e1495eac9',
        'results/engineeringReport': '7f52d05769',
        'results/faultCurrentWaveform': '4889b10f85',
        'results/flowDirectionVisualization': '01cd66b48d',
        'results/lineCurrentCharacteristic': '7cb65af46a',
        'results/loadFlowAnimation': '344c08e031',
        'results/loadFlowColouring': 'e80345933c',
        'results/networkHealthDashboard': 'f25a1e1bf6',
        'results/resultBoxes': '591444132c',
        'results/scenarioCompare': '27f519ffcf',
        'results/timeSeriesPlayback': '0d4e6b7cdb',
        'rpcAnalysis': '7d34922ed4',
        'safe-performance-optimizer': 'f01df738e9',
        'shortCircuit': 'a024681392',
        'shuntReactorDialog': '669d406dc7',
        'simulateOtherFeatureRequest': 'f7797d241e',
        'sourceDcDialog': '497e3f1bdb',
        'staticGeneratorDialog': 'ccb4bacebd',
        'storageDialog': '747c78c964',
        'supportingFunctions': 'caedffe7a3',
        'sw-register': 'e9372689b5',
        'switchDialog': '81a00f9acf',
        'templateGallery': '4910d93b47',
        'third-party-optimizer': 'e95feda27a',
        'threeWindingTransformerBaseDialog': '47facacc2b',
        'threeWindingTransformerLibraryDialog': '9365eb67f9',
        'timeSeriesSimulation': '69ffbcdf6b',
        'transformerBaseDialog': '8e379e5588',
        'transformerLibraryDialog': 'f47aaf90ee',
        'transientStability': '94500471fd',
        'utils/applyLoadFlowResults': 'd5198897ac',
        'utils/attributeUtils': 'c73a52d30d',
        'utils/autoInitOptimizers': '648561288e',
        'utils/batchDOM': '1c60258e5d',
        'utils/bessPreliminarySldResults': '807ed337c1',
        'utils/cableDatasheetChecker': 'f694e12ac8',
        'utils/cableDatasheetParser': '81179a97fb',
        'utils/calculationErrorHighlight': 'cd87f28e77',
        'utils/cellUtils': 'e1ada76491',
        'utils/claudeApi': '17424b8267',
        'utils/componentTypes': 'a08e416b76',
        'utils/componentsDataColumnEditors': 'e0f92e254e',
        'utils/confirmDialog': '1def426cc4',
        'utils/connectionRules': '8698baef58',
        'utils/devLog': 'ed0c28fbe4',
        'utils/diagnosticElementResolve': '94c5a4c114',
        'utils/dialogBracketGroup': '08d9e786dc',
        'utils/dialogHelper': 'c4fd4c782d',
        'utils/dialogStyles': '4b97fab69e',
        'utils/domCache': '8473986efb',
        'utils/drawioGlobalsBridge': '2254e6279a',
        'utils/economicTabHelper': 'f94554c6e5',
        'utils/engineCompatibility': 'c819918f8a',
        'utils/faultLocationMarkers': '9c40c81363',
        'utils/gridInitializer': '3c0a38a751',
        'utils/gridUtils': '13f523fa58',
        'utils/harmonicAssessmentCharts': '343b00a24d',
        'utils/harmonicLimits': '4146f7fba0',
        'utils/harmonicOperatingPoint': '4fe8615b82',
        'utils/harmonicSpectrumChart': '10d8a59c0f',
        'utils/harmonicSpectrumToggleUi': '12c4712787',
        'utils/htmlEscape': '6ff35c4836',
        'utils/inServiceCellStyle': '4704527156',
        'utils/loadHarmonicSpectrumTriStateUi': 'ddb5c56731',
        'utils/machineQCapabilityPreview': '051821cef7',
        'utils/mxSvgCanvasEmptyImageFix': 'cd7cc7b3b2',
        'utils/networkDataPreparation': 'c9753cf2ad',
        'utils/networkPreparation': '2eee45f63b',
        'utils/opfCostCurrency': 'b4085af7a6',
        'utils/pageVisibilityManager': '2752a39221',
        'utils/pandapowerLineIndex': '11022bac8e',
        'utils/parkControllerCollect': '135862edeb',
        'utils/performanceMonitor': 'd25c00b5e4',
        'utils/performanceTracker': 'ecdf26b277',
        'utils/performanceUtils': 'a20d63139d',
        'utils/pqLineCurrent': '535fc7350c',
        'utils/pqOverloadCheck': '632179335b',
        'utils/qCapabilityVoltageDependent': 'b8ffa5a529',
        'utils/scFaultBuses': '760696ceb6',
        'utils/shortCircuitDiagramColour': '8adc505dfb',
        'utils/simulationProgressOverlay': '520bed893f',
        'utils/singlePhasePandapowerGuard': '5736d65012',
        'utils/snapshotStore': 'f799ae0621',
        'utils/stencilScriptLoader': 'e53ce70c30',
        'utils/storageQCapability': '792583acc3',
        'utils/studySettingsMemory': '4576346b52',
        'utils/styledAlert': '15940c6f31',
        'utils/timeSeriesProfiles': 'c0eee439a1',
        'utils/transformerDatasheetChecker': 'c1f78cd949',
        'utils/transformerDatasheetParser': 'fe210197e5',
        'utils/transformerTerminalLabels': 'b32081fe3e',
        'utils/transformerVectorGroupSymbol': 'd00476f390',
        'utils/voltageLevelsInput': 'b0f2a47dee',
        'utils/warmLoadFlow': 'e38bee85e3',
        'utils/windTurbineControllerApply': '96fa4fd24a',
        'utils/xlsxWriter': '45b2f93b1b',
        'voltageStability': '957f79efc7',
        'vscDialog': 'b81f505529',
        'wardDialog': '110794a04a',
        'weakGridConnection': '59bf81906b',
        'windTurbineDialog': '75d9f240c2',
    };
    // @module-stamps-end

    // Track loaded modules
    const loadedModules = new Map();
    const loadingPromises = new Map();
    
    // Module dependencies and categories
    const MODULE_CATEGORIES = {
        // Core utilities - loaded on demand
        utils: [
            'utils/cellUtils',
            'utils/inServiceCellStyle',
            'utils/pageVisibilityManager',
            'utils/performanceMonitor',
            'utils/autoInitOptimizers'
        ],
        
        // Analysis dialogs - loaded when user accesses analysis menu
        analysis: [
            'dialogs/LoadFlowDialog',
            'dialogs/OptimalPowerFlowDialog',
            'dialogs/OptimalPowerFlowResultsDialog',
            'dialogs/ContingencyDialog',
            'dialogs/ContingencyResultsDialog',
            'dialogs/ShortCircuitDialog',
            'dialogs/ArcFlashDialog',
            'dialogs/MotorStartingDialog',
            'dialogs/MotorStartingResultsDialog',
            'dialogs/TransientStabilityDialog',
            'dialogs/TransientStabilityResultsDialog',
            'dialogs/EigenvalueAnalysisDialog',
            'dialogs/EigenvalueResultsDialog',
            'dialogs/DiagnosticReportDialog'
        ],
        
        // Simulation dialogs - loaded when user accesses simulation menu
        simulation: [
            'dialogs/TimeSeriesSimulationDialog',
            'dialogs/TimeSeriesSimulationResultsDialog'
        ],
        
        // Component dialogs - loaded when user edits a component
        components: [
            'dialogs/EditDataDialog',
            'dialogs/ComponentsDataDialog',
            'lineBaseDialog',
            'lineLibraryDialog',
            'externalGridDialog',
            'generatorDialog',
            'staticGeneratorDialog',
            'windTurbineDialog',
            'asymmetricStaticGeneratorDialog',
            'busDialog',
            'transformerBaseDialog',
            'transformerLibraryDialog',
            'threeWindingTransformerBaseDialog',
            'threeWindingTransformerLibraryDialog',
            'shuntReactorDialog',
            'capacitorDialog',
            'loadDialog',
            'asymmetricLoadDialog',
            'impedanceDialog',
            'wardDialog',
            'extendedWardDialog',
            'motorDialog',
            'storageDialog',
            'SSCDialog',
            'SVCDialog',
            'TCSCDialog',
            'dcLineDialog'
        ],
        
        // Analysis engines - loaded when analysis is run
        engines: [
            'loadFlow',
            'loadflowOpenDss',
            'optimalPowerFlow',
            'shortCircuit',
            'arcFlash',
            'motorStarting',
            'transientStability',
            'eigenvalueAnalysis',
            'contingencyAnalysis',
            'overvoltageCascade',
            'dataCenterLoadLoss',
            'dataCenterSiteScreening',
            'voltageStability',
            'gridFormingStatcom',
            'gridFormingEmt',
            'weakGridConnection',
            'cableAmpacity',
            'harmonicAssessment',
            'exportAvailability',
            'offshoreWindDesign',
            'timeSeriesSimulation'
        ],
        
        // Supporting functions - loaded with first component dialog
        supporting: [
            'supportingFunctions',
            'configureAttributes',
            'LibraryDialogManager'
        ],
        
        // Subscription and auth - loaded when needed
        subscription: [
            'ensureSubscriptionFunctions',
            'loginsubscription/auth-handler',
            'loginsubscription/stripe',
            'loginsubscription/stripe-subscription'
        ]
    };
    
    /**
     * Load a single module
     * @param {string} modulePath - Path to the module (relative to js/electrisim/)
     * @returns {Promise} - Resolves when module is loaded
     */
    function loadModule(modulePath) {
        // Check if already loaded
        if (loadedModules.has(modulePath)) {
            return Promise.resolve(loadedModules.get(modulePath));
        }
        
        // Check if currently loading
        if (loadingPromises.has(modulePath)) {
            return loadingPromises.get(modulePath);
        }
        
        // Create loading promise
        const promise = new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.type = 'module';
            script.async = true;
            
            // Same URL as the module's imports elsewhere (one instance); unknown modules load unstamped
            const stamp = MODULE_STAMPS[modulePath];
            script.src = `js/electrisim/${modulePath}.js${stamp ? `?v=${stamp}` : ''}`;
            
            script.onload = () => {
                console.log(`✅ Lazy loaded: ${modulePath}`);
                loadedModules.set(modulePath, true);
                loadingPromises.delete(modulePath);
                resolve(true);
            };
            
            script.onerror = (error) => {
                console.error(`❌ Failed to lazy load: ${modulePath}`, error);
                loadingPromises.delete(modulePath);
                reject(new Error(`Failed to load module: ${modulePath}`));
            };
            
            document.head.appendChild(script);
        });
        
        loadingPromises.set(modulePath, promise);
        return promise;
    }
    
    /**
     * Load multiple modules in parallel
     * @param {string[]} modulePaths - Array of module paths
     * @returns {Promise} - Resolves when all modules are loaded
     */
    function loadModules(modulePaths) {
        const promises = modulePaths.map(path => loadModule(path));
        return Promise.all(promises);
    }
    
    /**
     * Load a category of modules
     * @param {string} category - Category name from MODULE_CATEGORIES
     * @returns {Promise} - Resolves when all modules in category are loaded
     */
    function loadCategory(category) {
        const modules = MODULE_CATEGORIES[category];
        if (!modules) {
            console.warn(`Unknown module category: ${category}`);
            return Promise.resolve();
        }
        
        console.log(`📦 Loading category: ${category} (${modules.length} modules)`);
        return loadModules(modules);
    }
    
    /**
     * Preload modules during idle time
     * @param {string[]} modulePaths - Array of module paths to preload
     */
    function preloadModules(modulePaths) {
        if ('requestIdleCallback' in window) {
            requestIdleCallback(() => {
                modulePaths.forEach(path => {
                    if (!loadedModules.has(path) && !loadingPromises.has(path)) {
                        loadModule(path).catch(() => {
                            // Ignore errors during preload
                        });
                    }
                });
            }, { timeout: 5000 });
        } else {
            setTimeout(() => {
                modulePaths.forEach(path => {
                    if (!loadedModules.has(path) && !loadingPromises.has(path)) {
                        loadModule(path).catch(() => {});
                    }
                });
            }, 3000);
        }
    }
    
    /**
     * Load third-party library (XLSX) on demand
     */
    function loadXLSX() {
        if (window.XLSX) {
            return Promise.resolve(window.XLSX);
        }
        
        if (window._xlsxLoading) {
            return window._xlsxLoading;
        }
        
        window._xlsxLoading = new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = 'https://unpkg.com/xlsx-style@0.8.13/dist/xlsx.full.min.js';
            script.async = true;
            script.onload = () => {
                console.log('✅ XLSX library loaded');
                delete window._xlsxLoading;
                resolve(window.XLSX);
            };
            script.onerror = () => {
                console.error('❌ Failed to load XLSX library');
                delete window._xlsxLoading;
                reject(new Error('Failed to load XLSX'));
            };
            document.head.appendChild(script);
        });
        
        return window._xlsxLoading;
    }
    
    /**
     * Load Stripe SDK on demand
     */
    function loadStripe() {
        if (window.Stripe) {
            return Promise.resolve(window.Stripe);
        }
        
        if (window._stripeLoading) {
            return window._stripeLoading;
        }
        
        window._stripeLoading = new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = 'https://js.stripe.com/v3/';
            script.async = true;
            script.onload = () => {
                console.log('✅ Stripe SDK loaded');
                // Also load Stripe integration modules
                loadCategory('subscription').then(() => {
                    delete window._stripeLoading;
                    resolve(window.Stripe);
                }).catch(reject);
            };
            script.onerror = () => {
                console.error('❌ Failed to load Stripe SDK');
                delete window._stripeLoading;
                reject(new Error('Failed to load Stripe'));
            };
            document.head.appendChild(script);
        });
        
        return window._stripeLoading;
    }
    
    /**
     * Get loading statistics
     */
    function getStats() {
        return {
            loaded: loadedModules.size,
            loading: loadingPromises.size,
            categories: Object.keys(MODULE_CATEGORIES).map(cat => ({
                name: cat,
                total: MODULE_CATEGORIES[cat].length,
                loaded: MODULE_CATEGORIES[cat].filter(m => loadedModules.has(m)).length
            }))
        };
    }
    
    // Export API
    window.ElectrisimLazyLoader = {
        loadModule,
        loadModules,
        loadCategory,
        preloadModules,
        loadXLSX,
        loadStripe,
        getStats,
        
        // Convenience methods
        loadAnalysisDialogs: () => loadCategory('analysis'),
        loadSimulationDialogs: () => loadCategory('simulation'),
        loadComponentDialogs: () => loadCategory('components'),
        loadEngines: () => loadCategory('engines'),
        loadSupporting: () => loadCategory('supporting'),
        
        // Check if module is loaded
        isLoaded: (modulePath) => loadedModules.has(modulePath)
    };
    
    // Log initialization
    console.log('📦 Lazy Loader initialized');
    
    // Preload commonly used modules after page is interactive
    if (document.readyState === 'complete') {
        preloadModules(['utils/cellUtils', 'dialogs/EditDataDialog']);
    } else {
        window.addEventListener('load', () => {
            setTimeout(() => {
                preloadModules(['utils/cellUtils', 'dialogs/EditDataDialog']);
            }, 2000);
        });
    }
})();

