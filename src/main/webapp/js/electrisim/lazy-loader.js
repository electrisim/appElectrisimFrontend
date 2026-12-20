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
        'Dialog': '76828dd4fd',
        'LibraryDialogManager': 'f6d0b5ae29',
        'OpenDss1phDialogs': 'a34dd72adc',
        'PVSystemDialog': 'f04bf7453f',
        'SSCDialog': '5f4ecc8969',
        'SVCDialog': '0a64f4a5d9',
        'TCSCDialog': '30882e4f5d',
        'aiAgent/agentLoop': '1dd39e55d6',
        'aiAgent/agentTools': '3cd02448d6',
        'aiAgent/aiAgentPanel': 'cd913e88f9',
        'aiAgent/elementCatalog': '838f97119e',
        'aiAgent/graphEditor': '00cc4f178e',
        'aiAgent/openaiClient': '68db1d2a89',
        'applyElectrisimImportSidecar': 'a91b2ebefa',
        'arcFlash': '2cc7668a06',
        'asymmetricLoadDialog': 'e20166f636',
        'asymmetricStaticGeneratorDialog': 'fce1c70509',
        'auth-globals': '4c15c9ad41',
        'autoInitEdgeOverlays': 'ed7cc0c35d',
        'b2bVscDialog': '163ebe16d5',
        'bessDispatchReversal': 'b934ed1ba5',
        'bessPlantBuilder': '67154b5b6f',
        'bessPreliminaryDesign': 'd15182b72c',
        'bessSizing': 'e85b0c3083',
        'boot/appLoader': 'cc30b8c77a',
        'boot/headScripts': '1f1fbdfc34',
        'busDialog': '87e38854d9',
        'capacitorDialog': 'e5c2e13d80',
        'config/environment': '99cfb3065e',
        'configureAttributes': '61650ab49b',
        'connectionHandler': 'af91d4a1ce',
        'connectionLock': 'b124a1fd18',
        'contingencyAnalysis': 'f926c5c03a',
        'core': '62051e7aa5',
        'core-readable': '2da4a3aef9',
        'core.min': 'c54b965c0c',
        'dataCenterSiteScreening': '985801ca13',
        'dcBusDialog': 'a2c56dd175',
        'dcLineDialog': '0d10db436e',
        'dgInterconnection': '0a92f51359',
        'dialogs/AnsiShortCircuitResultsDialog': 'c1e3f63b05',
        'dialogs/ArcFlashDialog': '6addcb4549',
        'dialogs/ArcFlashResultsDialog': '6b3486a3a5',
        'dialogs/BessDispatchReversalDialog': 'de12b31d91',
        'dialogs/BessDispatchReversalResultsDialog': 'f505fc4666',
        'dialogs/BessPreliminaryDesignDialog': '1d22fcdb31',
        'dialogs/BessPreliminaryDesignResultsDialog': 'a5cf2ac9f0',
        'dialogs/BessSizingDialog': '97b6f4b63e',
        'dialogs/CableDatasheetImportDialog': '702ea43d8b',
        'dialogs/CapControlDialog': 'b7db97225b',
        'dialogs/ComponentsDataDialog': '08346d82c7',
        'dialogs/ContingencyDialog': '494ed560ca',
        'dialogs/ContingencyResultsDialog': '4ad8d6c735',
        'dialogs/DataCenterSiteScreeningDialog': '48f20a6957',
        'dialogs/DataCenterSiteScreeningResultsDialog': '2ef362c3b6',
        'dialogs/DgInterconnectionDialog': '6239b4fa7a',
        'dialogs/DgInterconnectionResultsDialog': '6e1a3531cd',
        'dialogs/DiagnosticReportDialog': 'ae9e5b4ce9',
        'dialogs/EconomicAnalysisDialog': '79430039ad',
        'dialogs/EconomicAnalysisResultsDialog': '48401cf56e',
        'dialogs/EditDataDialog': 'f1bbab707c',
        'dialogs/EigenvalueAnalysisDialog': '25a6fac97a',
        'dialogs/EigenvalueResultsDialog': 'e5256a3d88',
        'dialogs/ExportAvailabilityDialog': '286b39e709',
        'dialogs/ExportAvailabilityResultsDialog': '6290cfcfb8',
        'dialogs/GridCodePqDialog': '4085da24b6',
        'dialogs/GridCodePqResultsDialog': '9509ad910f',
        'dialogs/GridCodeVqDialog': 'c08aa1dc5e',
        'dialogs/GridCodeVqResultsDialog': '5854d20670',
        'dialogs/GridFormingEmtDialog': '3e7ed92c5c',
        'dialogs/GridFormingEmtResultsDialog': '98f31b4fa5',
        'dialogs/GridFormingStatcomDialog': '5513b3e57e',
        'dialogs/GridFormingStatcomResultsDialog': '0382cec984',
        'dialogs/HarmonicAnalysisDialog': 'faf5ed6b17',
        'dialogs/HarmonicAnalysisResultsDialog': '7205365386',
        'dialogs/HarmonicAssessmentDialog': '3c74260687',
        'dialogs/HarmonicAssessmentResultsDialog': 'eaf36d4bce',
        'dialogs/LoadFlowDialog': '25eba8c002',
        'dialogs/MapEditorDialog': '6d07689a23',
        'dialogs/MonteCarloResultsDialog': '4de2277435',
        'dialogs/MotorStartingDialog': 'eb90765a19',
        'dialogs/MotorStartingResultsDialog': 'b8136eff00',
        'dialogs/OpenDSSLoadFlowDialog': '909fc2672e',
        'dialogs/OptimalPowerFlowDialog': '16bf1a9a6c',
        'dialogs/OptimalPowerFlowResultsDialog': '0e745636f6',
        'dialogs/ParkControllerDialog': 'bd87e49a8c',
        'dialogs/PlantSupervisoryControllerDialog': '587b82cf98',
        'dialogs/PoiFaultStudyResultsDialog': '3562a41e7f',
        'dialogs/ProtectionCoordinationDialog': '0e1011d18f',
        'dialogs/ProtectionCoordinationResultsDialog': '81d5665d88',
        'dialogs/RPCDialog': 'a3d62607bf',
        'dialogs/RPCResultsDialog': 'ddebf02402',
        'dialogs/RegControlDialog': 'b9850075cb',
        'dialogs/ShortCircuitDialog': '23b17919ea',
        'dialogs/StorageControllerDialog': '8196f71d80',
        'dialogs/TimeSeriesSimulationDialog': '1dafc419cb',
        'dialogs/TimeSeriesSimulationResultsDialog': '3077ed7f8e',
        'dialogs/TransformerDatasheetImportDialog': 'f699425203',
        'dialogs/TransientStabilityDialog': '54b5186fcc',
        'dialogs/TransientStabilityResultsDialog': 'd23b4b19f3',
        'dialogs/VoltageStabilityDialog': 'e4b756cefb',
        'dialogs/VoltageStabilityRankingDialog': '047bab9bed',
        'dialogs/VoltageStabilityResultsDialog': '1b51688414',
        'dialogs/WeakGridConnectionDialog': '8729e844b3',
        'dialogs/WeakGridConnectionResultsDialog': '936fa69b16',
        'dialogs/WindTurbineControllerDialog': 'cc05663e02',
        'dialogs/WindTurbineDynamicControllerDialog': '74e2d4b1fc',
        'dialogs/dialogInitializer': '0585f05f35',
        'economicAnalysis': 'da5ddffaa8',
        'editorExtensions': 'e80815f1a5',
        'eigenvalueAnalysis': 'a98c0e5511',
        'electricalSymbols': '2595d03485',
        'ensureSubscriptionFunctions': '7aba60afee',
        'exportAvailability': 'a49a8face3',
        'exportAvailabilityMath': 'ecedfe65c9',
        'exportAvailabilityWorkbook': '5375d77282',
        'extendedWardDialog': '29c117dcb2',
        'externalGridDialog': '22828ce51d',
        'generatorDialog': '4c99c2acf4',
        'gridCodePqAnalysis': '53f6defc7a',
        'gridCodeVqAnalysis': 'edeb67f050',
        'gridFormingEmt': '81b6ed4ba3',
        'gridFormingStatcom': '84ab5b89f1',
        'harmonicAssessment': '10c583bae0',
        'impedanceDialog': 'd9fe9fe128',
        'importRadialLayout': 'feb18b9e8d',
        'index': '5be2fa60f3',
        'lineBaseDialog': '2a8ca5ffee',
        'lineDcDialog': 'cf6c6c5bba',
        'lineLibraryDialog': '5adfa03d7e',
        'loadDcDialog': '4c7e73201a',
        'loadDialog': '5268549fb6',
        'loadFlow': 'b35c1a07e3',
        'loadflowOpenDss': '03ecaaeae5',
        'loginsubscription/auth-handler': '81d9557f42',
        'loginsubscription/freeTier': 'bb11cae530',
        'loginsubscription/maintenance-mode': '9715c7b2c3',
        'loginsubscription/stripe': 'cfb5ee2f27',
        'loginsubscription/stripe-subscription': '3e50c9e4e3',
        'map/MapEditor': '400bd6df5b',
        'map/mapInitializer': '6c6a1c2d3d',
        'map/mapToElectricalModel': '725fcd4538',
        'map/mapUtils': 'c993c1fba4',
        'measurementDialog': 'b33955f102',
        'mobileNotice': '52f0ea4a4e',
        'motorDialog': '0560369278',
        'motorStarting': '1fbe18f8d0',
        'navigatorMap': '330b3ba57a',
        'optimalPowerFlow': 'b405f51809',
        'pages/auth-callback': '83b8382843',
        'pages/cancel': '4ad7974f82',
        'pages/forgot-password': '69bd0c7372',
        'pages/login': '1bffe07e51',
        'pages/reset-password': '1add8bab29',
        'pages/subscription': '6c1f3a5728',
        'pages/success': '7549e49b03',
        'performance-metrics': '32588de2e5',
        'performance-optimizer': '7d3fa36b9d',
        'protectionCoordination': '16942c5d1c',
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
        'rpcAnalysis': 'dc715d0afd',
        'safe-performance-optimizer': 'f01df738e9',
        'shortCircuit': 'e404db564b',
        'shuntReactorDialog': 'b7833a8f0d',
        'simulateOtherFeatureRequest': 'f7797d241e',
        'sourceDcDialog': '0a3bda09dd',
        'staticGeneratorDialog': '2106b8ffc8',
        'storageDialog': '3b00b78302',
        'supportingFunctions': 'a7ee3c82b0',
        'sw-register': 'e9372689b5',
        'switchDialog': '702411cc6d',
        'templateGallery': '6754e30215',
        'third-party-optimizer': 'e95feda27a',
        'threeWindingTransformerBaseDialog': '6dd596e0ae',
        'threeWindingTransformerLibraryDialog': '9365eb67f9',
        'timeSeriesSimulation': '52f663a60f',
        'transformerBaseDialog': '604d156cc3',
        'transformerLibraryDialog': 'f47aaf90ee',
        'transientStability': '34e0aa87b0',
        'utils/applyLoadFlowResults': 'd5198897ac',
        'utils/attributeUtils': 'c73a52d30d',
        'utils/autoInitOptimizers': '648561288e',
        'utils/batchDOM': '1c60258e5d',
        'utils/bessPreliminarySldResults': 'ba97ba6535',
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
        'utils/gridInitializer': '3c92120715',
        'utils/gridUtils': '13f523fa58',
        'utils/harmonicAssessmentCharts': '343b00a24d',
        'utils/harmonicLimits': '4146f7fba0',
        'utils/harmonicOperatingPoint': '9777a4c272',
        'utils/harmonicSpectrumChart': '10d8a59c0f',
        'utils/harmonicSpectrumToggleUi': '12c4712787',
        'utils/htmlEscape': '6ff35c4836',
        'utils/inServiceCellStyle': '4704527156',
        'utils/loadHarmonicSpectrumTriStateUi': 'ddb5c56731',
        'utils/machineQCapabilityPreview': '44eead72af',
        'utils/mxSvgCanvasEmptyImageFix': 'cd7cc7b3b2',
        'utils/networkDataPreparation': '1ab9f1bbaa',
        'utils/networkPreparation': '2eee45f63b',
        'utils/opfCostCurrency': 'b4085af7a6',
        'utils/pageVisibilityManager': '2752a39221',
        'utils/pandapowerLineIndex': '0c6c5c037d',
        'utils/parkControllerCollect': '135862edeb',
        'utils/performanceMonitor': 'd25c00b5e4',
        'utils/performanceTracker': 'ecdf26b277',
        'utils/performanceUtils': 'a20d63139d',
        'utils/pqLineCurrent': '535fc7350c',
        'utils/pqOverloadCheck': '632179335b',
        'utils/qCapabilityVoltageDependent': 'b8ffa5a529',
        'utils/scFaultBuses': '7cc884048e',
        'utils/shortCircuitDiagramColour': '8adc505dfb',
        'utils/simulationProgressOverlay': 'faa02ecbaa',
        'utils/singlePhasePandapowerGuard': '5736d65012',
        'utils/snapshotStore': 'f799ae0621',
        'utils/stencilScriptLoader': 'e53ce70c30',
        'utils/storageQCapability': '13872f7743',
        'utils/studySettingsMemory': '9cb8870ed8',
        'utils/styledAlert': '15940c6f31',
        'utils/timeSeriesProfiles': 'c0eee439a1',
        'utils/transformerDatasheetChecker': 'c1f78cd949',
        'utils/transformerDatasheetParser': 'fe210197e5',
        'utils/transformerTerminalLabels': 'b32081fe3e',
        'utils/transformerVectorGroupSymbol': 'd00476f390',
        'utils/voltageLevelsInput': 'b0f2a47dee',
        'utils/warmLoadFlow': 'e38bee85e3',
        'utils/windTurbineControllerApply': '4f2ef74ef0',
        'utils/xlsxWriter': '45b2f93b1b',
        'voltageStability': '23c5e44cc6',
        'vscDialog': '23564ea651',
        'wardDialog': '43a6966ad2',
        'weakGridConnection': '0d8c0e9ed8',
        'windTurbineDialog': '6a65022d2d',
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
            'cableAmpacity',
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

