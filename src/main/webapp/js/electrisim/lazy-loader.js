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
        'Dialog': 'cec67044bb',
        'LibraryDialogManager': '29ecab4294',
        'OpenDss1phDialogs': '5b3e5601de',
        'PVSystemDialog': 'daeff80ea9',
        'SSCDialog': '3c245bd6da',
        'SVCDialog': 'ad33f65dea',
        'TCSCDialog': '3cf982b212',
        'aiAgent/agentLoop': 'e82e3e6a06',
        'aiAgent/agentTools': '2da5cf6b89',
        'aiAgent/aiAgentPanel': 'b0187fb57a',
        'aiAgent/elementCatalog': 'c8aec95e9e',
        'aiAgent/graphEditor': '5c0963dc09',
        'aiAgent/openaiClient': 'c63cfaf845',
        'applyElectrisimImportSidecar': '699b83ce36',
        'arcFlash': '74a92578a9',
        'asymmetricLoadDialog': 'b9271c9859',
        'asymmetricStaticGeneratorDialog': '4cb785f9dc',
        'auth-globals': 'e62233e486',
        'autoInitEdgeOverlays': '85b44a882d',
        'b2bVscDialog': '0b65176335',
        'bessDispatchReversal': 'd65b8ecd3c',
        'bessPlantBuilder': '1712a598ee',
        'bessPreliminaryDesign': '88fab519cb',
        'bessSizing': '0f8767f7b2',
        'boot/appLoader': 'd70831c79b',
        'boot/headScripts': 'ba68659311',
        'busDialog': '723a0e880f',
        'cableAmpacity': '383f44bb45',
        'cableConstructionEditor': 'beb6cb0ecf',
        'cableLibrary': '4d76f68cd0',
        'capacitorDialog': '0dee2c2f08',
        'config/environment': 'd8318d17a9',
        'configureAttributes': '5bd2618763',
        'connectionHandler': '3e84da0f4b',
        'connectionLock': '94c9c50e9c',
        'contingencyAnalysis': '18f0205fc8',
        'core': '4c2bee1c4f',
        'core-readable': '280b123b23',
        'core.min': '8d1ec7fe1b',
        'dataCenterSiteScreening': 'a9d20833c5',
        'dcBusDialog': 'd6c5b31da0',
        'dcLineDialog': 'ef2d8b2880',
        'dgInterconnection': '8be03dc873',
        'dialogs/AnsiShortCircuitResultsDialog': '8e508a5301',
        'dialogs/ArcFlashDialog': '03bc552448',
        'dialogs/ArcFlashResultsDialog': '5431069c5b',
        'dialogs/BessDispatchReversalDialog': '54ba4e4a88',
        'dialogs/BessDispatchReversalResultsDialog': '41ba7ec58e',
        'dialogs/BessPreliminaryDesignDialog': 'b3e8a5b821',
        'dialogs/BessPreliminaryDesignResultsDialog': 'c814e05545',
        'dialogs/BessSizingDialog': '7607eec8e4',
        'dialogs/CableAmpacityDialog': 'f488e44fdf',
        'dialogs/CableAmpacityResultsDialog': '1c3c7eaa0c',
        'dialogs/CableDatasheetImportDialog': 'af1198758d',
        'dialogs/CapControlDialog': '7de1bb05c9',
        'dialogs/ComponentsDataDialog': '3d013f96b8',
        'dialogs/ContingencyDialog': 'feb4ce1259',
        'dialogs/ContingencyResultsDialog': 'a578fd920c',
        'dialogs/DataCenterSiteScreeningDialog': 'a883a45485',
        'dialogs/DataCenterSiteScreeningResultsDialog': '752fd0f083',
        'dialogs/DgInterconnectionDialog': '0c47ec311d',
        'dialogs/DgInterconnectionResultsDialog': '177d5d127c',
        'dialogs/DiagnosticReportDialog': 'ece7351adc',
        'dialogs/EconomicAnalysisDialog': 'e7c401cbdb',
        'dialogs/EconomicAnalysisResultsDialog': '168278d4f0',
        'dialogs/EditDataDialog': '8af4256c18',
        'dialogs/EigenvalueAnalysisDialog': '0ea61bd119',
        'dialogs/EigenvalueResultsDialog': '55e03d6b65',
        'dialogs/ExportAvailabilityDialog': '1262c47603',
        'dialogs/ExportAvailabilityResultsDialog': 'cc52dd6a06',
        'dialogs/GridCodePqDialog': '781d8ff36c',
        'dialogs/GridCodePqResultsDialog': 'f3e68ed0ea',
        'dialogs/GridCodeVqDialog': 'c0a07a2bf8',
        'dialogs/GridCodeVqResultsDialog': '91c1f6270e',
        'dialogs/GridFormingEmtDialog': '963e4da617',
        'dialogs/GridFormingEmtResultsDialog': 'b15b3c07ed',
        'dialogs/GridFormingStatcomDialog': '22d33119ea',
        'dialogs/GridFormingStatcomResultsDialog': 'fde4b933b9',
        'dialogs/HarmonicAnalysisDialog': 'b6a7c67015',
        'dialogs/HarmonicAnalysisResultsDialog': '3621014131',
        'dialogs/HarmonicAssessmentDialog': '2eec5d3ee4',
        'dialogs/HarmonicAssessmentResultsDialog': '54a8690ec2',
        'dialogs/LoadFlowDialog': '308eb64759',
        'dialogs/MapEditorDialog': 'ae9a9e4082',
        'dialogs/MonteCarloResultsDialog': '69e7c454d1',
        'dialogs/MotorStartingDialog': '46abeb4158',
        'dialogs/MotorStartingResultsDialog': '44f1349af5',
        'dialogs/OpenDSSLoadFlowDialog': '946e02a7f6',
        'dialogs/OptimalPowerFlowDialog': '61562ab81d',
        'dialogs/OptimalPowerFlowResultsDialog': 'bd746dff3f',
        'dialogs/ParkControllerDialog': '891fde0ec3',
        'dialogs/PlantSupervisoryControllerDialog': '1a08a8a913',
        'dialogs/PoiFaultStudyResultsDialog': 'b3063d667e',
        'dialogs/ProtectionCoordinationDialog': 'e5dd6a073e',
        'dialogs/ProtectionCoordinationResultsDialog': 'a6d49f9dfc',
        'dialogs/RPCDialog': 'f4f4f87b7b',
        'dialogs/RPCResultsDialog': 'e8b2425c9c',
        'dialogs/RegControlDialog': '055fc9a9b8',
        'dialogs/ShortCircuitDialog': 'd830f9df02',
        'dialogs/StorageControllerDialog': '165c76e61e',
        'dialogs/TimeSeriesSimulationDialog': '97142e27f4',
        'dialogs/TimeSeriesSimulationResultsDialog': 'ff457f8f02',
        'dialogs/TransformerDatasheetImportDialog': 'd93d050b54',
        'dialogs/TransientStabilityDialog': '99f98592db',
        'dialogs/TransientStabilityResultsDialog': '7b77c951d6',
        'dialogs/VoltageStabilityDialog': '37f0a0511a',
        'dialogs/VoltageStabilityRankingDialog': 'ddd46681ec',
        'dialogs/VoltageStabilityResultsDialog': 'd573349bea',
        'dialogs/WeakGridConnectionDialog': '8bcce7114c',
        'dialogs/WeakGridConnectionResultsDialog': '53e0dfcf63',
        'dialogs/WindTurbineControllerDialog': '83bc149d9b',
        'dialogs/WindTurbineDynamicControllerDialog': '9f2bb5e250',
        'dialogs/dialogInitializer': 'b13fcee4f3',
        'economicAnalysis': 'd037a914c4',
        'editorExtensions': 'f6098bb29e',
        'eigenvalueAnalysis': '85cf7f0380',
        'electricalSymbols': '929da86033',
        'ensureSubscriptionFunctions': '99777c1f1a',
        'exportAvailability': '6c02fc6756',
        'exportAvailabilityMath': '00193793ea',
        'exportAvailabilityWorkbook': 'ac89daf03f',
        'extendedWardDialog': '45663aa09b',
        'externalGridDialog': '121dff8bbd',
        'generatorDialog': '3a93d92a39',
        'gridCodePqAnalysis': '355d882516',
        'gridCodeVqAnalysis': '643f49e2a2',
        'gridFormingEmt': 'de1645b6c9',
        'gridFormingStatcom': 'cc36f7a019',
        'harmonicAssessment': '82c43fe67e',
        'impedanceDialog': '14adf60f7b',
        'importRadialLayout': 'd81dba0bff',
        'index': '732a0618b9',
        'lineBaseDialog': '1fe4889739',
        'lineDcDialog': '7c3f9691cc',
        'lineLibraryDialog': 'd739e1cd00',
        'loadDcDialog': '9f3a37a2b6',
        'loadDialog': '6d66f0e01a',
        'loadFlow': 'ccaea72fc7',
        'loadflowOpenDss': '2cf632c3c6',
        'loginsubscription/auth-handler': '714b537f0f',
        'loginsubscription/freeTier': '7a37e9b70c',
        'loginsubscription/maintenance-mode': '7aa1f890aa',
        'loginsubscription/stripe': '87b9a28054',
        'loginsubscription/stripe-subscription': '9d9564ac0d',
        'map/MapEditor': 'df7bbf4dd2',
        'map/mapInitializer': '1497bce69c',
        'map/mapToElectricalModel': '4aa1a4cdf7',
        'map/mapUtils': '67f26bdeaf',
        'measurementDialog': 'a64e12407a',
        'mobileNotice': '9b53772fbc',
        'motorDialog': '5ef34d97e2',
        'motorStarting': '1c1e4e5e13',
        'navigatorMap': '874634d507',
        'optimalPowerFlow': 'd99d9522cf',
        'pages/auth-callback': 'afbfae5b4b',
        'pages/cancel': '00c47722e9',
        'pages/forgot-password': '22f816bafe',
        'pages/login': '884488d84d',
        'pages/reset-password': 'e0c826afe6',
        'pages/subscription': 'b3e8779508',
        'pages/success': 'e5a13d24fe',
        'performance-metrics': '29e06c0fbd',
        'performance-optimizer': 'dd11c1beed',
        'protectionCoordination': 'de946c31fa',
        'resizableDialogs': '32679fc7a9',
        'results/engineeringReport': '6cc45a7df6',
        'results/faultCurrentWaveform': 'defa0dd2cf',
        'results/flowDirectionVisualization': 'efb56818d2',
        'results/lineCurrentCharacteristic': '82b572f191',
        'results/loadFlowAnimation': 'a12cd03db2',
        'results/loadFlowColouring': '8007ab2e0b',
        'results/networkHealthDashboard': 'e9a0e5c274',
        'results/resultBoxes': 'fb75e1d3fe',
        'results/scenarioCompare': '108c2e0314',
        'results/timeSeriesPlayback': '278177d205',
        'rpcAnalysis': '7194979194',
        'safe-performance-optimizer': 'fe0bcd0e49',
        'shortCircuit': '1317ece1f8',
        'shuntReactorDialog': 'c7446fc864',
        'simulateOtherFeatureRequest': '718f13c7c9',
        'sourceDcDialog': '748e7ad0de',
        'staticGeneratorDialog': 'da16c1048c',
        'storageDialog': 'af55cb418e',
        'supportingFunctions': 'efb7a5bc70',
        'sw-register': '41b67bdc1e',
        'switchDialog': 'e9861d84f6',
        'templateGallery': '4246cf948d',
        'third-party-optimizer': '5931c7a3a2',
        'threeWindingTransformerBaseDialog': '6edc968384',
        'threeWindingTransformerLibraryDialog': 'd0283606d3',
        'timeSeriesSimulation': 'a6b398cf0c',
        'transformerBaseDialog': 'b2c46ae07e',
        'transformerLibraryDialog': '0177a198d9',
        'transientStability': 'd61f793c6a',
        'utils/applyLoadFlowResults': '1f37fd0d3f',
        'utils/attributeUtils': '7e12db0907',
        'utils/autoInitOptimizers': '675eaccc9a',
        'utils/batchDOM': '2a6b81210e',
        'utils/bessPreliminarySldResults': '3b40f7c069',
        'utils/cableDatasheetChecker': '6538356454',
        'utils/cableDatasheetParser': '7b2e684583',
        'utils/calculationErrorHighlight': '8629336e0c',
        'utils/cellUtils': 'd7433109b7',
        'utils/claudeApi': '622dc66dd0',
        'utils/componentTypes': 'bc540b18b0',
        'utils/componentsDataColumnEditors': '36b9629ff0',
        'utils/confirmDialog': 'b3c99a192b',
        'utils/connectionRules': '04e3300b55',
        'utils/devLog': 'd72973e05e',
        'utils/diagnosticElementResolve': 'fd2fb03cd0',
        'utils/dialogBracketGroup': '6393ad5de0',
        'utils/dialogHelper': '282d5a1dc5',
        'utils/dialogStyles': '32279381c1',
        'utils/domCache': '4f00b64461',
        'utils/drawioGlobalsBridge': '27aa0a13a0',
        'utils/economicTabHelper': 'a1fd8841d0',
        'utils/engineCompatibility': 'a04164bb2b',
        'utils/faultLocationMarkers': '621bd34936',
        'utils/gridInitializer': '8f3cc770dc',
        'utils/gridUtils': '6c3ab719e9',
        'utils/harmonicAssessmentCharts': '19cebd127f',
        'utils/harmonicLimits': 'b082b410ea',
        'utils/harmonicOperatingPoint': '2f4a74c05c',
        'utils/harmonicSpectrumChart': 'e8c368e7bd',
        'utils/harmonicSpectrumToggleUi': '47862226c8',
        'utils/htmlEscape': '82651b2fd5',
        'utils/inServiceCellStyle': '594274239c',
        'utils/loadHarmonicSpectrumTriStateUi': '42f48fb46e',
        'utils/machineQCapabilityPreview': '6dcb7fede9',
        'utils/mxSvgCanvasEmptyImageFix': 'a29952b6ef',
        'utils/networkDataPreparation': '1b6d541803',
        'utils/networkPreparation': '35fd2bb5b5',
        'utils/opfCostCurrency': '4b987f56a3',
        'utils/pageVisibilityManager': 'dcde982567',
        'utils/pandapowerLineIndex': '8d759f8dd1',
        'utils/parkControllerCollect': '7d88c08193',
        'utils/performanceMonitor': 'e40e4d3839',
        'utils/performanceTracker': 'a0878deb89',
        'utils/performanceUtils': 'bb1336c2fa',
        'utils/pqLineCurrent': '523f7c3517',
        'utils/pqOverloadCheck': 'd863f5c44c',
        'utils/qCapabilityVoltageDependent': '012c8ab2db',
        'utils/scFaultBuses': 'e48c084163',
        'utils/shortCircuitDiagramColour': 'cecddcfae0',
        'utils/simulationProgressOverlay': 'c78285574e',
        'utils/singlePhasePandapowerGuard': '43f9a7a4f3',
        'utils/snapshotStore': '3451b31487',
        'utils/stencilScriptLoader': '7c990cf23e',
        'utils/storageQCapability': '5033486c18',
        'utils/studySettingsMemory': '18fc4187b5',
        'utils/styledAlert': 'd57fcb94dd',
        'utils/timeSeriesProfiles': 'f87150760c',
        'utils/transformerDatasheetChecker': '17e4ae2e85',
        'utils/transformerDatasheetParser': '0ebf7f0011',
        'utils/transformerTerminalLabels': 'd56dd34130',
        'utils/transformerVectorGroupSymbol': 'a46267a7c6',
        'utils/voltageLevelsInput': '9f42f4e965',
        'utils/warmLoadFlow': '43baaa0f12',
        'utils/windTurbineControllerApply': '3496cc4979',
        'utils/xlsxWriter': 'ef7f379497',
        'voltageStability': '48f9c37a71',
        'vscDialog': '17f8042299',
        'wardDialog': 'fef1956dd8',
        'weakGridConnection': '3a15db99b2',
        'windTurbineDialog': 'd4d1200b49',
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

