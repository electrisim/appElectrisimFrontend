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
        'Dialog': '1c87154add',
        'LibraryDialogManager': '29ecab4294',
        'OpenDss1phDialogs': 'fae75d760a',
        'PVSystemDialog': '4ce68d61ac',
        'SSCDialog': '71efc387cb',
        'SVCDialog': '9d48955fef',
        'TCSCDialog': 'bd5554dac1',
        'aiAgent/agentLoop': 'e82e3e6a06',
        'aiAgent/agentTools': '2da5cf6b89',
        'aiAgent/aiAgentPanel': '06718e20a1',
        'aiAgent/elementCatalog': 'c8aec95e9e',
        'aiAgent/graphEditor': '2e9866012d',
        'aiAgent/openaiClient': 'c63cfaf845',
        'applyElectrisimImportSidecar': '699b83ce36',
        'arcFlash': '16e19e04fb',
        'asymmetricLoadDialog': '54b00b985a',
        'asymmetricStaticGeneratorDialog': 'e250c242e3',
        'auth-globals': 'e62233e486',
        'autoInitEdgeOverlays': '85b44a882d',
        'b2bVscDialog': 'ff8e3a8fae',
        'bessDispatchReversal': '265d209851',
        'bessPlantBuilder': '31d0a25284',
        'bessPreliminaryDesign': '92d0c9e064',
        'bessSizing': '4ab2f2ff2b',
        'boot/appLoader': 'f3f816898c',
        'boot/headScripts': 'dd52fa11ea',
        'busDialog': '86999b7fbc',
        'capacitorDialog': '11481e6abd',
        'config/environment': 'd8318d17a9',
        'configureAttributes': '71219a61bc',
        'connectionHandler': '3e84da0f4b',
        'connectionLock': '94c9c50e9c',
        'contingencyAnalysis': 'af7299d79a',
        'core': '4c2bee1c4f',
        'core-readable': '280b123b23',
        'core.min': '8d1ec7fe1b',
        'dataCenterSiteScreening': '232d3f100d',
        'dcBusDialog': 'b2a434f5c6',
        'dcLineDialog': '534ba0cbab',
        'dgInterconnection': 'b1d2fe19d8',
        'dialogs/AnsiShortCircuitResultsDialog': '8e508a5301',
        'dialogs/ArcFlashDialog': '93a86c15ae',
        'dialogs/ArcFlashResultsDialog': '5431069c5b',
        'dialogs/BessDispatchReversalDialog': '7685a35ba8',
        'dialogs/BessDispatchReversalResultsDialog': '41ba7ec58e',
        'dialogs/BessPreliminaryDesignDialog': '04c4a56bc2',
        'dialogs/BessPreliminaryDesignResultsDialog': '65f6015b7e',
        'dialogs/BessSizingDialog': '76fa3c0276',
        'dialogs/CableDatasheetImportDialog': 'af1198758d',
        'dialogs/CapControlDialog': 'd3b47cca94',
        'dialogs/ComponentsDataDialog': '7fbd5689ae',
        'dialogs/ContingencyDialog': '71d3e25e0e',
        'dialogs/ContingencyResultsDialog': 'a578fd920c',
        'dialogs/DataCenterSiteScreeningDialog': '339ea7f110',
        'dialogs/DataCenterSiteScreeningResultsDialog': '752fd0f083',
        'dialogs/DgInterconnectionDialog': '27784f0ad0',
        'dialogs/DgInterconnectionResultsDialog': '177d5d127c',
        'dialogs/DiagnosticReportDialog': 'ece7351adc',
        'dialogs/EconomicAnalysisDialog': 'edfc131f74',
        'dialogs/EconomicAnalysisResultsDialog': 'bb60d130b5',
        'dialogs/EditDataDialog': 'f1b9a39462',
        'dialogs/EigenvalueAnalysisDialog': 'f97df52043',
        'dialogs/EigenvalueResultsDialog': '55e03d6b65',
        'dialogs/ExportAvailabilityDialog': '905ea08e3b',
        'dialogs/ExportAvailabilityResultsDialog': 'cc52dd6a06',
        'dialogs/GridCodePqDialog': '9d612cb910',
        'dialogs/GridCodePqResultsDialog': '1f5a08fb8c',
        'dialogs/GridCodeVqDialog': '4c333f2b5b',
        'dialogs/GridCodeVqResultsDialog': 'e37f622b1d',
        'dialogs/GridFormingEmtDialog': 'd308efe7d6',
        'dialogs/GridFormingEmtResultsDialog': 'b15b3c07ed',
        'dialogs/GridFormingStatcomDialog': 'b265490da6',
        'dialogs/GridFormingStatcomResultsDialog': 'fde4b933b9',
        'dialogs/HarmonicAnalysisDialog': '7b21739054',
        'dialogs/HarmonicAnalysisResultsDialog': '3621014131',
        'dialogs/HarmonicAssessmentDialog': '202e0807a4',
        'dialogs/HarmonicAssessmentResultsDialog': '54a8690ec2',
        'dialogs/LoadFlowDialog': 'ab367b5336',
        'dialogs/MapEditorDialog': 'b9d2c2f1b0',
        'dialogs/MonteCarloResultsDialog': '69e7c454d1',
        'dialogs/MotorStartingDialog': '721a81dacc',
        'dialogs/MotorStartingResultsDialog': '44f1349af5',
        'dialogs/OpenDSSLoadFlowDialog': '87bb9b60c1',
        'dialogs/OptimalPowerFlowDialog': '61562ab81d',
        'dialogs/OptimalPowerFlowResultsDialog': 'bd746dff3f',
        'dialogs/ParkControllerDialog': '99814d90eb',
        'dialogs/PlantSupervisoryControllerDialog': '68f8e0be05',
        'dialogs/PoiFaultStudyResultsDialog': 'b3063d667e',
        'dialogs/ProtectionCoordinationDialog': '60a3d1ba6c',
        'dialogs/ProtectionCoordinationResultsDialog': 'a6d49f9dfc',
        'dialogs/RPCDialog': '25bec781ee',
        'dialogs/RPCResultsDialog': '30dbcdb033',
        'dialogs/RegControlDialog': '2f75968cf1',
        'dialogs/ShortCircuitDialog': '030fd2e62f',
        'dialogs/StorageControllerDialog': '787c17d3dc',
        'dialogs/TimeSeriesSimulationDialog': '97142e27f4',
        'dialogs/TimeSeriesSimulationResultsDialog': 'ff457f8f02',
        'dialogs/TransformerDatasheetImportDialog': 'd93d050b54',
        'dialogs/TransientStabilityDialog': 'caf7dd2909',
        'dialogs/TransientStabilityResultsDialog': '7b77c951d6',
        'dialogs/VoltageStabilityDialog': '0371a6d453',
        'dialogs/VoltageStabilityRankingDialog': 'ddd46681ec',
        'dialogs/VoltageStabilityResultsDialog': 'd573349bea',
        'dialogs/WeakGridConnectionDialog': '4546ca6ae0',
        'dialogs/WeakGridConnectionResultsDialog': '53e0dfcf63',
        'dialogs/WindTurbineControllerDialog': '0c25e8aadc',
        'dialogs/WindTurbineDynamicControllerDialog': '8b69a75c37',
        'dialogs/dialogInitializer': '6716bcf11c',
        'economicAnalysis': '59ab4852a1',
        'editorExtensions': '27ad8a851e',
        'eigenvalueAnalysis': 'ed34a33a70',
        'electricalSymbols': '929da86033',
        'ensureSubscriptionFunctions': '99777c1f1a',
        'exportAvailability': '94ef315120',
        'exportAvailabilityMath': '00193793ea',
        'exportAvailabilityWorkbook': 'ac89daf03f',
        'extendedWardDialog': 'ac369c9697',
        'externalGridDialog': 'dc4be0ac09',
        'generatorDialog': 'b80a848802',
        'gridCodePqAnalysis': 'e9ddaa88c7',
        'gridCodeVqAnalysis': '4f7575ace9',
        'gridFormingEmt': 'd460d247e5',
        'gridFormingStatcom': 'ad55466fcb',
        'harmonicAssessment': '6a53b53999',
        'impedanceDialog': 'a692f5af4e',
        'importRadialLayout': 'd81dba0bff',
        'index': '732a0618b9',
        'lineBaseDialog': '12b7ce5956',
        'lineDcDialog': '60304a874e',
        'lineLibraryDialog': 'd739e1cd00',
        'loadDcDialog': '27c82b5651',
        'loadDialog': 'c189eaac3c',
        'loadFlow': '2a343a04a7',
        'loadflowOpenDss': '3b42e50323',
        'loginsubscription/auth-handler': '714b537f0f',
        'loginsubscription/freeTier': '7a37e9b70c',
        'loginsubscription/maintenance-mode': '7aa1f890aa',
        'loginsubscription/stripe': '87b9a28054',
        'loginsubscription/stripe-subscription': '9d9564ac0d',
        'map/MapEditor': 'df7bbf4dd2',
        'map/mapInitializer': 'ce019322d4',
        'map/mapToElectricalModel': 'bff7c0ff83',
        'map/mapUtils': '67f26bdeaf',
        'measurementDialog': '81d04202d4',
        'mobileNotice': '9b53772fbc',
        'motorDialog': '68538638ce',
        'motorStarting': 'cfb50a5e9d',
        'navigatorMap': '874634d507',
        'optimalPowerFlow': 'e66d70adc3',
        'pages/auth-callback': 'afbfae5b4b',
        'pages/cancel': '00c47722e9',
        'pages/forgot-password': '22f816bafe',
        'pages/login': '884488d84d',
        'pages/reset-password': 'e0c826afe6',
        'pages/subscription': 'b3e8779508',
        'pages/success': 'e5a13d24fe',
        'performance-metrics': '29e06c0fbd',
        'performance-optimizer': 'dd11c1beed',
        'protectionCoordination': '3fd11e9ac6',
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
        'rpcAnalysis': 'e53e266848',
        'safe-performance-optimizer': 'fe0bcd0e49',
        'shortCircuit': '0d63481eb1',
        'shuntReactorDialog': '3bed4d9f65',
        'simulateOtherFeatureRequest': '718f13c7c9',
        'sourceDcDialog': '3791527ffb',
        'staticGeneratorDialog': 'aba9f2a96b',
        'storageDialog': 'c65a596777',
        'supportingFunctions': 'efb7a5bc70',
        'sw-register': '41b67bdc1e',
        'switchDialog': '1b3ab4bda4',
        'templateGallery': '4246cf948d',
        'third-party-optimizer': '5931c7a3a2',
        'threeWindingTransformerBaseDialog': '6adfa76562',
        'threeWindingTransformerLibraryDialog': 'd0283606d3',
        'timeSeriesSimulation': 'c0ab127bc1',
        'transformerBaseDialog': '61a650f6a7',
        'transformerLibraryDialog': '0177a198d9',
        'transientStability': '4462887ac5',
        'utils/applyLoadFlowResults': '1f37fd0d3f',
        'utils/attributeUtils': '7e12db0907',
        'utils/autoInitOptimizers': '675eaccc9a',
        'utils/batchDOM': '2a6b81210e',
        'utils/bessPreliminarySldResults': '3e741e5281',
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
        'utils/gridInitializer': '5bacb6c742',
        'utils/gridUtils': '6c3ab719e9',
        'utils/harmonicAssessmentCharts': '19cebd127f',
        'utils/harmonicLimits': 'b082b410ea',
        'utils/harmonicOperatingPoint': 'b7a7a37af0',
        'utils/harmonicSpectrumChart': 'e8c368e7bd',
        'utils/harmonicSpectrumToggleUi': '47862226c8',
        'utils/htmlEscape': '82651b2fd5',
        'utils/inServiceCellStyle': '594274239c',
        'utils/loadHarmonicSpectrumTriStateUi': '42f48fb46e',
        'utils/machineQCapabilityPreview': '562644fea5',
        'utils/mxSvgCanvasEmptyImageFix': 'a29952b6ef',
        'utils/networkDataPreparation': 'a5f5d7d9a2',
        'utils/networkPreparation': '35fd2bb5b5',
        'utils/opfCostCurrency': '4b987f56a3',
        'utils/pageVisibilityManager': 'dcde982567',
        'utils/pandapowerLineIndex': '08876ca41b',
        'utils/parkControllerCollect': '7d88c08193',
        'utils/performanceMonitor': 'e40e4d3839',
        'utils/performanceTracker': 'a0878deb89',
        'utils/performanceUtils': 'bb1336c2fa',
        'utils/pqLineCurrent': '523f7c3517',
        'utils/pqOverloadCheck': 'd863f5c44c',
        'utils/qCapabilityVoltageDependent': '012c8ab2db',
        'utils/scFaultBuses': '46ec39da69',
        'utils/shortCircuitDiagramColour': 'cecddcfae0',
        'utils/simulationProgressOverlay': 'c78285574e',
        'utils/singlePhasePandapowerGuard': '43f9a7a4f3',
        'utils/snapshotStore': '3451b31487',
        'utils/stencilScriptLoader': '7c990cf23e',
        'utils/storageQCapability': '58f0dcf829',
        'utils/studySettingsMemory': 'e896fa0455',
        'utils/styledAlert': 'd57fcb94dd',
        'utils/timeSeriesProfiles': 'f87150760c',
        'utils/transformerDatasheetChecker': '17e4ae2e85',
        'utils/transformerDatasheetParser': '0ebf7f0011',
        'utils/transformerTerminalLabels': 'd56dd34130',
        'utils/transformerVectorGroupSymbol': 'a46267a7c6',
        'utils/voltageLevelsInput': '9f42f4e965',
        'utils/warmLoadFlow': '43baaa0f12',
        'utils/windTurbineControllerApply': 'db29ec0e00',
        'utils/xlsxWriter': 'ef7f379497',
        'voltageStability': '06cab03597',
        'vscDialog': '4367f22a73',
        'wardDialog': '50a5ebf327',
        'weakGridConnection': 'a084bb3866',
        'windTurbineDialog': '3438d5b7a5',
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

