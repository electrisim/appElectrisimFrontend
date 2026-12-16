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
        'Dialog': '6156fb94f3',
        'LibraryDialogManager': 'f6d0b5ae29',
        'OpenDss1phDialogs': '2c0a8cd3e4',
        'PVSystemDialog': 'a8cbba5e82',
        'SSCDialog': '962d306233',
        'SVCDialog': 'fabd22f5d2',
        'TCSCDialog': '132684c37f',
        'aiAgent/agentLoop': '1dd39e55d6',
        'aiAgent/agentTools': '3cd02448d6',
        'aiAgent/aiAgentPanel': '4f62aae7a4',
        'aiAgent/elementCatalog': '838f97119e',
        'aiAgent/graphEditor': 'ce15127d11',
        'aiAgent/openaiClient': '68db1d2a89',
        'applyElectrisimImportSidecar': 'a91b2ebefa',
        'arcFlash': '6c01378416',
        'asymmetricLoadDialog': '3dd481b12f',
        'asymmetricStaticGeneratorDialog': '1a0a856d24',
        'auth-globals': '4c15c9ad41',
        'autoInitEdgeOverlays': 'ed7cc0c35d',
        'b2bVscDialog': '9f77785184',
        'bessDispatchReversal': 'aabc5ba3f6',
        'bessPlantBuilder': 'aea876d97b',
        'bessPreliminaryDesign': '568dcc0fd4',
        'bessSizing': '9fd41648f4',
        'boot/appLoader': 'a0ef3bc912',
        'boot/headScripts': '6bb577e75a',
        'busDialog': '97ed621ce0',
        'capacitorDialog': '546714f522',
        'config/environment': '99cfb3065e',
        'configureAttributes': '509cd60d4a',
        'connectionHandler': 'af91d4a1ce',
        'connectionLock': 'b124a1fd18',
        'contingencyAnalysis': 'c18e204bd4',
        'core': '62051e7aa5',
        'core-readable': '2da4a3aef9',
        'core.min': 'c54b965c0c',
        'dataCenterSiteScreening': '9b263be5d2',
        'dcBusDialog': '0b5d84c4a2',
        'dcLineDialog': 'e1330b8f95',
        'dgInterconnection': '0c3cea02d8',
        'dialogs/AnsiShortCircuitResultsDialog': 'c1e3f63b05',
        'dialogs/ArcFlashDialog': '46795d0b71',
        'dialogs/ArcFlashResultsDialog': '6b3486a3a5',
        'dialogs/BessDispatchReversalDialog': '93697fa3e1',
        'dialogs/BessDispatchReversalResultsDialog': 'f505fc4666',
        'dialogs/BessPreliminaryDesignDialog': '404fbbdbfb',
        'dialogs/BessPreliminaryDesignResultsDialog': 'e1cecf1eda',
        'dialogs/BessSizingDialog': '46e3840c52',
        'dialogs/CableDatasheetImportDialog': '702ea43d8b',
        'dialogs/CapControlDialog': '88d5fedd12',
        'dialogs/ComponentsDataDialog': '0b24a29456',
        'dialogs/ContingencyDialog': '88dc858090',
        'dialogs/ContingencyResultsDialog': '4ad8d6c735',
        'dialogs/DataCenterSiteScreeningDialog': 'e6fb0b60c9',
        'dialogs/DataCenterSiteScreeningResultsDialog': '2ef362c3b6',
        'dialogs/DgInterconnectionDialog': 'b981d47b86',
        'dialogs/DgInterconnectionResultsDialog': '6e1a3531cd',
        'dialogs/DiagnosticReportDialog': 'ae9e5b4ce9',
        'dialogs/EconomicAnalysisDialog': '063126ce1d',
        'dialogs/EconomicAnalysisResultsDialog': 'bb79aac78f',
        'dialogs/EditDataDialog': 'af704efa97',
        'dialogs/EigenvalueAnalysisDialog': 'e4e6b02b11',
        'dialogs/EigenvalueResultsDialog': 'e5256a3d88',
        'dialogs/ExportAvailabilityDialog': '17aba43fa3',
        'dialogs/ExportAvailabilityResultsDialog': '6290cfcfb8',
        'dialogs/GridCodePqDialog': '7324bf8600',
        'dialogs/GridCodePqResultsDialog': '9ea76e1dbf',
        'dialogs/GridCodeVqDialog': 'f8521bbf91',
        'dialogs/GridCodeVqResultsDialog': '1bc91b61a6',
        'dialogs/GridFormingEmtDialog': 'a7c102e25a',
        'dialogs/GridFormingEmtResultsDialog': '98f31b4fa5',
        'dialogs/GridFormingStatcomDialog': '812e1f0a6f',
        'dialogs/GridFormingStatcomResultsDialog': '0382cec984',
        'dialogs/HarmonicAnalysisDialog': 'd914f313b8',
        'dialogs/HarmonicAnalysisResultsDialog': '7205365386',
        'dialogs/HarmonicAssessmentDialog': 'c1bb502d28',
        'dialogs/HarmonicAssessmentResultsDialog': 'eaf36d4bce',
        'dialogs/LoadFlowDialog': '9c4944b1c8',
        'dialogs/MapEditorDialog': '4689d6bd0a',
        'dialogs/MonteCarloResultsDialog': '4de2277435',
        'dialogs/MotorStartingDialog': '5c42c2322f',
        'dialogs/MotorStartingResultsDialog': 'b8136eff00',
        'dialogs/OpenDSSLoadFlowDialog': '37e330dc34',
        'dialogs/OptimalPowerFlowDialog': '16bf1a9a6c',
        'dialogs/OptimalPowerFlowResultsDialog': '0e745636f6',
        'dialogs/ParkControllerDialog': 'e99b91d69a',
        'dialogs/PlantSupervisoryControllerDialog': '9ddea3934c',
        'dialogs/PoiFaultStudyResultsDialog': '3562a41e7f',
        'dialogs/ProtectionCoordinationDialog': 'ed7019e388',
        'dialogs/ProtectionCoordinationResultsDialog': '81d5665d88',
        'dialogs/RPCDialog': '2ebae45062',
        'dialogs/RPCResultsDialog': '36b534b082',
        'dialogs/RegControlDialog': 'cb166243bb',
        'dialogs/ShortCircuitDialog': '59cf63a2ce',
        'dialogs/StorageControllerDialog': '512981130a',
        'dialogs/TimeSeriesSimulationDialog': '1dafc419cb',
        'dialogs/TimeSeriesSimulationResultsDialog': '3077ed7f8e',
        'dialogs/TransformerDatasheetImportDialog': 'f699425203',
        'dialogs/TransientStabilityDialog': 'e6582f768e',
        'dialogs/TransientStabilityResultsDialog': 'd23b4b19f3',
        'dialogs/VoltageStabilityDialog': '7a6354ba17',
        'dialogs/VoltageStabilityRankingDialog': '047bab9bed',
        'dialogs/VoltageStabilityResultsDialog': '1b51688414',
        'dialogs/WeakGridConnectionDialog': 'c59f9aa922',
        'dialogs/WeakGridConnectionResultsDialog': '936fa69b16',
        'dialogs/WindTurbineControllerDialog': '555c73b0a9',
        'dialogs/WindTurbineDynamicControllerDialog': '51bb305c8d',
        'dialogs/dialogInitializer': '0aa38ac442',
        'economicAnalysis': '73bb0cdeff',
        'editorExtensions': '3583243ff1',
        'eigenvalueAnalysis': '3cd9ed815d',
        'electricalSymbols': '2595d03485',
        'ensureSubscriptionFunctions': '7aba60afee',
        'exportAvailability': '0925f0a1cc',
        'exportAvailabilityMath': 'ecedfe65c9',
        'exportAvailabilityWorkbook': '5375d77282',
        'extendedWardDialog': 'bf954fd9df',
        'externalGridDialog': 'eb2e96c345',
        'generatorDialog': '26a3356131',
        'gridCodePqAnalysis': '34ef8892f2',
        'gridCodeVqAnalysis': '508900afb4',
        'gridFormingEmt': '1626f5165b',
        'gridFormingStatcom': '04385ebd4b',
        'harmonicAssessment': '1a979ba2a0',
        'impedanceDialog': 'dbd1be17fa',
        'importRadialLayout': 'feb18b9e8d',
        'index': '5be2fa60f3',
        'lineBaseDialog': 'f5d810a80b',
        'lineDcDialog': '8db0349185',
        'lineLibraryDialog': '5adfa03d7e',
        'loadDcDialog': '7755683b1c',
        'loadDialog': '835838410f',
        'loadFlow': '945f494698',
        'loadflowOpenDss': '7c1ced1413',
        'loginsubscription/auth-handler': '81d9557f42',
        'loginsubscription/freeTier': 'bb11cae530',
        'loginsubscription/maintenance-mode': '9715c7b2c3',
        'loginsubscription/stripe': 'cfb5ee2f27',
        'loginsubscription/stripe-subscription': '3e50c9e4e3',
        'map/MapEditor': '400bd6df5b',
        'map/mapInitializer': '2bba2c5a19',
        'map/mapToElectricalModel': '9a841aa744',
        'map/mapUtils': 'c993c1fba4',
        'measurementDialog': '35ea9bc6df',
        'mobileNotice': '52f0ea4a4e',
        'motorDialog': '08c72da763',
        'motorStarting': '3bf4ba998c',
        'navigatorMap': '330b3ba57a',
        'optimalPowerFlow': '553a1284c8',
        'pages/auth-callback': '83b8382843',
        'pages/cancel': '4ad7974f82',
        'pages/forgot-password': '69bd0c7372',
        'pages/login': '1bffe07e51',
        'pages/reset-password': '1add8bab29',
        'pages/subscription': '6c1f3a5728',
        'pages/success': '7549e49b03',
        'performance-metrics': '32588de2e5',
        'performance-optimizer': '7d3fa36b9d',
        'protectionCoordination': 'd991a94788',
        'resizableDialogs': '9e1495eac9',
        'results/engineeringReport': '7f52d05769',
        'results/faultCurrentWaveform': '4889b10f85',
        'results/flowDirectionVisualization': '01cd66b48d',
        'results/lineCurrentCharacteristic': '7cb65af46a',
        'results/loadFlowAnimation': '344c08e031',
        'results/loadFlowColouring': 'e80345933c',
        'results/networkHealthDashboard': 'f25a1e1bf6',
        'results/resultBoxes': 'e248e6b78f',
        'results/scenarioCompare': '27f519ffcf',
        'results/timeSeriesPlayback': '0d4e6b7cdb',
        'rpcAnalysis': '03ff1882de',
        'safe-performance-optimizer': 'f01df738e9',
        'shortCircuit': '3356b4f651',
        'shuntReactorDialog': '624db2ad52',
        'simulateOtherFeatureRequest': 'f7797d241e',
        'sourceDcDialog': 'd946aeae8f',
        'staticGeneratorDialog': '3479c1ac22',
        'storageDialog': '054a4ee64d',
        'supportingFunctions': 'a7ee3c82b0',
        'sw-register': 'e9372689b5',
        'switchDialog': '5887f5101f',
        'templateGallery': '6754e30215',
        'third-party-optimizer': 'e95feda27a',
        'threeWindingTransformerBaseDialog': '6468325bbe',
        'threeWindingTransformerLibraryDialog': '9365eb67f9',
        'timeSeriesSimulation': '414ed06402',
        'transformerBaseDialog': '561200f477',
        'transformerLibraryDialog': 'f47aaf90ee',
        'transientStability': '6eeaf68165',
        'utils/applyLoadFlowResults': 'd5198897ac',
        'utils/attributeUtils': 'c73a52d30d',
        'utils/autoInitOptimizers': '648561288e',
        'utils/batchDOM': '1c60258e5d',
        'utils/bessPreliminarySldResults': 'a3305ceae8',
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
        'utils/gridInitializer': 'dea4abf2e9',
        'utils/gridUtils': '13f523fa58',
        'utils/harmonicAssessmentCharts': '343b00a24d',
        'utils/harmonicLimits': '4146f7fba0',
        'utils/harmonicOperatingPoint': 'becaf35bd9',
        'utils/harmonicSpectrumChart': '10d8a59c0f',
        'utils/harmonicSpectrumToggleUi': '12c4712787',
        'utils/htmlEscape': '6ff35c4836',
        'utils/inServiceCellStyle': '4704527156',
        'utils/loadHarmonicSpectrumTriStateUi': 'ddb5c56731',
        'utils/machineQCapabilityPreview': 'b6ca938106',
        'utils/mxSvgCanvasEmptyImageFix': 'cd7cc7b3b2',
        'utils/networkDataPreparation': '4b43dc3512',
        'utils/networkPreparation': '2eee45f63b',
        'utils/opfCostCurrency': 'b4085af7a6',
        'utils/pageVisibilityManager': '2752a39221',
        'utils/pandapowerLineIndex': 'a3f0eec058',
        'utils/parkControllerCollect': '135862edeb',
        'utils/performanceMonitor': 'd25c00b5e4',
        'utils/performanceTracker': 'ecdf26b277',
        'utils/performanceUtils': 'a20d63139d',
        'utils/pqLineCurrent': '535fc7350c',
        'utils/pqOverloadCheck': '632179335b',
        'utils/qCapabilityVoltageDependent': 'b8ffa5a529',
        'utils/scFaultBuses': 'a1add54aec',
        'utils/shortCircuitDiagramColour': '8adc505dfb',
        'utils/simulationProgressOverlay': 'faa02ecbaa',
        'utils/singlePhasePandapowerGuard': '5736d65012',
        'utils/snapshotStore': 'f799ae0621',
        'utils/stencilScriptLoader': 'e53ce70c30',
        'utils/storageQCapability': 'a9df4dc0e7',
        'utils/studySettingsMemory': 'a25373010e',
        'utils/styledAlert': '15940c6f31',
        'utils/timeSeriesProfiles': 'c0eee439a1',
        'utils/transformerDatasheetChecker': 'c1f78cd949',
        'utils/transformerDatasheetParser': 'fe210197e5',
        'utils/transformerTerminalLabels': 'b32081fe3e',
        'utils/transformerVectorGroupSymbol': 'd00476f390',
        'utils/voltageLevelsInput': 'b0f2a47dee',
        'utils/warmLoadFlow': 'e38bee85e3',
        'utils/windTurbineControllerApply': 'c9b197f8ba',
        'utils/xlsxWriter': '45b2f93b1b',
        'voltageStability': 'c1eab56fa6',
        'vscDialog': 'd14e314a7f',
        'wardDialog': '0dd8d54d63',
        'weakGridConnection': 'bbbec34ab0',
        'windTurbineDialog': '811d2f9bc0',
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
            'dataCenterSiteScreening',
            'voltageStability',
            'gridFormingStatcom',
            'gridFormingEmt',
            'weakGridConnection',
            'harmonicAssessment',
            'exportAvailability',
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

