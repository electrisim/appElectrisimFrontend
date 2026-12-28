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
        'Dialog': 'fc828cad8b',
        'LibraryDialogManager': 'f6d0b5ae29',
        'OpenDss1phDialogs': 'fcf5fdc2b3',
        'PVSystemDialog': '73d7c57a73',
        'SSCDialog': '08ba6cb0d0',
        'SVCDialog': 'd3ef5629d6',
        'TCSCDialog': '7bf7ecf04e',
        'aiAgent/agentLoop': '1dd39e55d6',
        'aiAgent/agentTools': '3cd02448d6',
        'aiAgent/aiAgentPanel': 'a068f962f9',
        'aiAgent/elementCatalog': '838f97119e',
        'aiAgent/graphEditor': '102d180f1d',
        'aiAgent/openaiClient': '68db1d2a89',
        'applyElectrisimImportSidecar': '305ab0fd14',
        'arcFlash': 'f4359317a9',
        'arcFlashLabels': 'd5b8c83574',
        'asymmetricLoadDialog': '724cf77410',
        'asymmetricStaticGeneratorDialog': '0fb507f87d',
        'auth-globals': '4c15c9ad41',
        'autoInitEdgeOverlays': 'ed7cc0c35d',
        'b2bVscDialog': '8b6f4cc928',
        'bessDispatchReversal': '7fd4032620',
        'bessPlantBuilder': '09331424b9',
        'bessPreliminaryDesign': 'c8f8131bed',
        'bessSizing': '1b32a6cfff',
        'boot/appLoader': '196cbd40b4',
        'boot/headScripts': 'b0bcf95a6a',
        'busDialog': '8b758d39d6',
        'cableAmpacity': '191da9f2ad',
        'cableConstructionEditor': 'a74f70c3fb',
        'cableLibrary': 'b9738fe52c',
        'capacitorDialog': '7e5a66f8f5',
        'cimImport': '75ebdd1918',
        'config/environment': '99cfb3065e',
        'configureAttributes': 'e4bf2349b4',
        'connectionHandler': 'af91d4a1ce',
        'connectionLock': 'b124a1fd18',
        'contingencyAnalysis': '24f0c943dd',
        'core': '62051e7aa5',
        'core-readable': '2da4a3aef9',
        'core.min': 'c54b965c0c',
        'dataCenterLoadLoss': '02ae62cb93',
        'dataCenterSiteScreening': '2992c561f7',
        'dcBusDialog': 'fb54816afe',
        'dcLineDialog': '2754e6042c',
        'dgInterconnection': '9615d9a383',
        'dialogs/AnsiShortCircuitResultsDialog': 'c1e3f63b05',
        'dialogs/ArcFlashDialog': 'e02d23a294',
        'dialogs/ArcFlashResultsDialog': 'd1f48dd73e',
        'dialogs/BessDispatchReversalDialog': '8f7314349e',
        'dialogs/BessDispatchReversalResultsDialog': 'f505fc4666',
        'dialogs/BessPreliminaryDesignDialog': '674a5c5301',
        'dialogs/BessPreliminaryDesignResultsDialog': '79e1efaca9',
        'dialogs/BessSizingDialog': 'e9ad6b30cc',
        'dialogs/CableAmpacityDialog': '23e46787f3',
        'dialogs/CableAmpacityResultsDialog': '07d4e6103a',
        'dialogs/CableDatasheetImportDialog': '702ea43d8b',
        'dialogs/CapControlDialog': '2f3616134b',
        'dialogs/ComponentsDataDialog': '52c19a9408',
        'dialogs/ContingencyDialog': 'b1e61e1e44',
        'dialogs/ContingencyResultsDialog': '4ad8d6c735',
        'dialogs/DataCenterLoadLossDialog': '774902bcaa',
        'dialogs/DataCenterLoadLossResultsDialog': '069c974d5f',
        'dialogs/DataCenterSiteScreeningDialog': '104a9f77aa',
        'dialogs/DataCenterSiteScreeningResultsDialog': '2ef362c3b6',
        'dialogs/DgInterconnectionDialog': '06cc940771',
        'dialogs/DgInterconnectionResultsDialog': '6e1a3531cd',
        'dialogs/DiagnosticReportDialog': 'ae9e5b4ce9',
        'dialogs/EconomicAnalysisDialog': '2f209d463d',
        'dialogs/EconomicAnalysisResultsDialog': '96e381bb93',
        'dialogs/EditDataDialog': '0b6bca6fc5',
        'dialogs/EigenvalueAnalysisDialog': '50777d9139',
        'dialogs/EigenvalueResultsDialog': 'e5256a3d88',
        'dialogs/ExportAvailabilityDialog': 'f220bc2820',
        'dialogs/ExportAvailabilityResultsDialog': '6290cfcfb8',
        'dialogs/GridCodePqDialog': '57c317e44c',
        'dialogs/GridCodePqResultsDialog': 'd85762f39c',
        'dialogs/GridCodeVqDialog': '312538aff6',
        'dialogs/GridCodeVqResultsDialog': '48e6c6fb74',
        'dialogs/GridFormingEmtDialog': '67e07c694e',
        'dialogs/GridFormingEmtResultsDialog': '98f31b4fa5',
        'dialogs/GridFormingStatcomDialog': 'e29f3ff62c',
        'dialogs/GridFormingStatcomResultsDialog': '0382cec984',
        'dialogs/HarmonicAnalysisDialog': 'ddc7fc8aa4',
        'dialogs/HarmonicAnalysisResultsDialog': '7205365386',
        'dialogs/HarmonicAssessmentDialog': '728cf2206c',
        'dialogs/HarmonicAssessmentResultsDialog': 'eaf36d4bce',
        'dialogs/LoadFlowDialog': 'e1d7c05ce6',
        'dialogs/MapEditorDialog': 'e1b3508c4d',
        'dialogs/MonteCarloResultsDialog': '4de2277435',
        'dialogs/MotorStartingDialog': '276a8f70af',
        'dialogs/MotorStartingResultsDialog': 'b8136eff00',
        'dialogs/NetworkStudyDialog': '4c31599fc8',
        'dialogs/NetworkStudyResultsDialog': 'f67529092b',
        'dialogs/OffshoreWindDesignDialog': 'b3d2235ca2',
        'dialogs/OpenDSSLoadFlowDialog': 'da210afdf6',
        'dialogs/OptimalPowerFlowDialog': 'bd2ce40e4c',
        'dialogs/OptimalPowerFlowResultsDialog': '0e745636f6',
        'dialogs/ParkControllerDialog': '2b7e6e7e09',
        'dialogs/PlantSupervisoryControllerDialog': '030d7c340b',
        'dialogs/PoiFaultStudyResultsDialog': '3562a41e7f',
        'dialogs/ProtectionCoordinationDialog': 'e843efcacc',
        'dialogs/ProtectionCoordinationResultsDialog': '1dc875b8c4',
        'dialogs/RPCDialog': '84a93008e7',
        'dialogs/RPCResultsDialog': 'ccd9e45b72',
        'dialogs/RegControlDialog': '30bb378cd1',
        'dialogs/ShortCircuitDialog': '53daa57582',
        'dialogs/StorageControllerDialog': '4c7ab49813',
        'dialogs/TimeSeriesSimulationDialog': '1dafc419cb',
        'dialogs/TimeSeriesSimulationResultsDialog': '3077ed7f8e',
        'dialogs/TransformerDatasheetImportDialog': 'f699425203',
        'dialogs/TransientStabilityDialog': '39e51f972e',
        'dialogs/TransientStabilityResultsDialog': 'd23b4b19f3',
        'dialogs/VoltageStabilityDialog': 'fa0e87fe02',
        'dialogs/VoltageStabilityRankingDialog': '047bab9bed',
        'dialogs/VoltageStabilityResultsDialog': '1b51688414',
        'dialogs/WeakGridConnectionDialog': '993239fe12',
        'dialogs/WeakGridConnectionResultsDialog': '936fa69b16',
        'dialogs/WindTurbineControllerDialog': '0ff5acdcd1',
        'dialogs/WindTurbineDynamicControllerDialog': '031fa8f3e8',
        'dialogs/dialogInitializer': '339a124895',
        'economicAnalysis': 'bddb2a64b9',
        'editorExtensions': 'ed57095ab4',
        'eigenvalueAnalysis': 'df12545561',
        'electricalSymbols': '2595d03485',
        'elementSpreadsheet': 'de37f94a07',
        'ensureSubscriptionFunctions': '7aba60afee',
        'exportAvailability': '46f3861674',
        'exportAvailabilityMath': 'ecedfe65c9',
        'exportAvailabilityWorkbook': '5375d77282',
        'extendedWardDialog': 'd5f4e75a9c',
        'externalGridDialog': '4d28b38442',
        'generatorDialog': '1d4d9cd063',
        'gridCodePqAnalysis': 'd1e6274246',
        'gridCodeVqAnalysis': 'a9dcbf7e40',
        'gridFormingEmt': '0eaaa0227f',
        'gridFormingStatcom': 'b6128c45ac',
        'harmonicAssessment': '6dddd35290',
        'impedanceDialog': 'd89b2fc5fb',
        'importRadialLayout': 'feb18b9e8d',
        'index': '5be2fa60f3',
        'lineBaseDialog': 'ec459d1294',
        'lineDcDialog': '3ca1116b0a',
        'lineLibraryDialog': '5adfa03d7e',
        'loadDcDialog': 'e1b99ac46b',
        'loadDialog': '1ae925c4c8',
        'loadFlow': '212dd37f39',
        'loadflowOpenDss': '7b421864ea',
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
        'map/mapInitializer': '063aa09ac0',
        'map/mapToElectricalModel': '84c1285f5a',
        'map/mapUtils': '7cb8671de2',
        'measurementDialog': 'e43c8f6d22',
        'mobileNotice': '52f0ea4a4e',
        'motorDialog': 'ac94f9c23e',
        'motorStarting': '91427cbd45',
        'navigatorMap': 'd5b79118d7',
        'networkStudies/charts': 'c0def13fa2',
        'networkStudies/definitions': 'c70428955a',
        'networkStudies/diagramLabels': '64f3e9fcb7',
        'networkStudy': '72dd58a4ff',
        'networkVariants': 'ebe4847270',
        'offshoreWindDesign': '98bc88b5a2',
        'optimalPowerFlow': 'fe98fc50c8',
        'owfDesign/ResultsPage': '67b8abfd9d',
        'owfDesign/designCharts': '327ee8420b',
        'owfDesign/designLayout': '3ec328c213',
        'owfDesign/designModel': '64d83db997',
        'owfDesign/designReport': 'b90ed6363f',
        'owfDesign/designToModel': '363f1031cf',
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
        'protectionCoordination': '98439146af',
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
        'rpcAnalysis': '2b2f28f301',
        'safe-performance-optimizer': 'f01df738e9',
        'shortCircuit': '244dd49279',
        'shuntReactorDialog': '35ce2f93cc',
        'simulateOtherFeatureRequest': 'f7797d241e',
        'sourceDcDialog': '6c9074fc7f',
        'staticGeneratorDialog': '043b844dd2',
        'storageDialog': '567d046015',
        'studyReport': '3069c4c31b',
        'supportingFunctions': 'caedffe7a3',
        'sw-register': 'e9372689b5',
        'switchDialog': 'a32b61d013',
        'templateGallery': '4910d93b47',
        'third-party-optimizer': 'e95feda27a',
        'threeWindingTransformerBaseDialog': 'b9def88c46',
        'threeWindingTransformerLibraryDialog': '9365eb67f9',
        'timeSeriesSimulation': 'af097f2cc1',
        'transformerBaseDialog': '5cbd63f30e',
        'transformerLibraryDialog': 'f47aaf90ee',
        'transientStability': '219468b848',
        'utils/applyLoadFlowResults': 'd5198897ac',
        'utils/attributeUtils': 'c73a52d30d',
        'utils/autoInitOptimizers': '648561288e',
        'utils/batchDOM': '1c60258e5d',
        'utils/bessPreliminarySldResults': '92b438f079',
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
        'utils/gridInitializer': 'a7f9665b56',
        'utils/gridUtils': '13f523fa58',
        'utils/harmonicAssessmentCharts': '343b00a24d',
        'utils/harmonicLimits': '4146f7fba0',
        'utils/harmonicOperatingPoint': '3620456433',
        'utils/harmonicSpectrumChart': '10d8a59c0f',
        'utils/harmonicSpectrumToggleUi': '12c4712787',
        'utils/htmlEscape': '6ff35c4836',
        'utils/inServiceCellStyle': '4704527156',
        'utils/loadHarmonicSpectrumTriStateUi': 'ddb5c56731',
        'utils/machineQCapabilityPreview': '8a93ee351a',
        'utils/mxSvgCanvasEmptyImageFix': 'cd7cc7b3b2',
        'utils/networkDataPreparation': '04944bcf11',
        'utils/networkPreparation': '2eee45f63b',
        'utils/opfCostCurrency': 'b4085af7a6',
        'utils/pageVisibilityManager': '2752a39221',
        'utils/pandapowerLineIndex': 'fe1c1b7517',
        'utils/parkControllerCollect': '135862edeb',
        'utils/performanceMonitor': 'd25c00b5e4',
        'utils/performanceTracker': 'ecdf26b277',
        'utils/performanceUtils': 'a20d63139d',
        'utils/pqLineCurrent': '535fc7350c',
        'utils/pqOverloadCheck': '632179335b',
        'utils/qCapabilityVoltageDependent': 'b8ffa5a529',
        'utils/scFaultBuses': '53405ac54f',
        'utils/shortCircuitDiagramColour': '8adc505dfb',
        'utils/simulationProgressOverlay': '520bed893f',
        'utils/singlePhasePandapowerGuard': '5736d65012',
        'utils/snapshotStore': 'f799ae0621',
        'utils/stencilScriptLoader': 'e53ce70c30',
        'utils/storageQCapability': '1241ca3032',
        'utils/studySettingsMemory': '8e3bfff85d',
        'utils/styledAlert': '15940c6f31',
        'utils/timeSeriesProfiles': 'c0eee439a1',
        'utils/transformerDatasheetChecker': 'c1f78cd949',
        'utils/transformerDatasheetParser': 'fe210197e5',
        'utils/transformerTerminalLabels': 'b32081fe3e',
        'utils/transformerVectorGroupSymbol': 'd00476f390',
        'utils/voltageLevelsInput': 'b0f2a47dee',
        'utils/warmLoadFlow': 'e38bee85e3',
        'utils/windTurbineControllerApply': 'e21b8f6c2d',
        'utils/xlsxReader': 'f47019f434',
        'utils/xlsxWriter': '45b2f93b1b',
        'variantModel': 'e9f2710d03',
        'voltageStability': '33e89fcad1',
        'vscDialog': 'bf826ac19a',
        'wardDialog': '8ddcfaae85',
        'weakGridConnection': 'c3c607af2a',
        'windTurbineDialog': 'a37d8cf783',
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
            'dataCenterLoadLoss',
            'dataCenterSiteScreening',
            'voltageStability',
            'networkStudy',
            'networkVariants',
            'elementSpreadsheet',
            'studyReport',
            'cimImport',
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

