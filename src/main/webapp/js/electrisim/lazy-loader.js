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
        'Dialog': 'c71ae0180e',
        'LibraryDialogManager': 'f6d0b5ae29',
        'OpenDss1phDialogs': '6de96fbdb8',
        'PVSystemDialog': 'f88141a11b',
        'SSCDialog': '5567b30ce3',
        'SVCDialog': '943aecff85',
        'TCSCDialog': '33d5ccdc6a',
        'aiAgent/agentLoop': '1dd39e55d6',
        'aiAgent/agentTools': '3cd02448d6',
        'aiAgent/aiAgentPanel': 'e913601139',
        'aiAgent/elementCatalog': '838f97119e',
        'aiAgent/graphEditor': 'a6bc7de7ba',
        'aiAgent/openaiClient': '68db1d2a89',
        'applyElectrisimImportSidecar': '305ab0fd14',
        'arcFlash': 'af192ec2af',
        'asymmetricLoadDialog': '58a5de1bab',
        'asymmetricStaticGeneratorDialog': '3939b3b0f9',
        'auth-globals': '4c15c9ad41',
        'autoInitEdgeOverlays': 'ed7cc0c35d',
        'b2bVscDialog': 'df53d226b9',
        'bessDispatchReversal': 'aa1789f237',
        'bessPlantBuilder': 'a381a0c2c1',
        'bessPreliminaryDesign': 'ea4e06b5a8',
        'bessSizing': '08026a0ce6',
        'boot/appLoader': '8e374a88ca',
        'boot/headScripts': '1fe0f376af',
        'busDialog': '436f22e5cc',
        'cableAmpacity': '540e0233e8',
        'cableConstructionEditor': 'a74f70c3fb',
        'cableLibrary': 'b9738fe52c',
        'capacitorDialog': '862dbbc34e',
        'config/environment': '99cfb3065e',
        'configureAttributes': 'cb2ddaac26',
        'connectionHandler': 'af91d4a1ce',
        'connectionLock': 'b124a1fd18',
        'contingencyAnalysis': '338a2d03b1',
        'core': '62051e7aa5',
        'core-readable': '2da4a3aef9',
        'core.min': 'c54b965c0c',
        'dataCenterLoadLoss': 'e8a70cccbd',
        'dataCenterSiteScreening': '6f7f6dc3d6',
        'dcBusDialog': '7a949a6336',
        'dcLineDialog': 'ea541b3ebb',
        'dgInterconnection': 'd7cb88a1f1',
        'dialogs/AnsiShortCircuitResultsDialog': 'c1e3f63b05',
        'dialogs/ArcFlashDialog': '3a7e46f96d',
        'dialogs/ArcFlashResultsDialog': '6b3486a3a5',
        'dialogs/BessDispatchReversalDialog': '487de2c32a',
        'dialogs/BessDispatchReversalResultsDialog': 'f505fc4666',
        'dialogs/BessPreliminaryDesignDialog': '24ec640bf3',
        'dialogs/BessPreliminaryDesignResultsDialog': 'cfba3b1512',
        'dialogs/BessSizingDialog': 'f8b22ab42c',
        'dialogs/CableAmpacityDialog': '47c659d5b5',
        'dialogs/CableAmpacityResultsDialog': '07d4e6103a',
        'dialogs/CableDatasheetImportDialog': '702ea43d8b',
        'dialogs/CapControlDialog': 'f10b65502f',
        'dialogs/ComponentsDataDialog': '819bc03adc',
        'dialogs/ContingencyDialog': 'f3551a31cb',
        'dialogs/ContingencyResultsDialog': '4ad8d6c735',
        'dialogs/DataCenterLoadLossDialog': '32881c01c1',
        'dialogs/DataCenterLoadLossResultsDialog': '187c4699d7',
        'dialogs/DataCenterSiteScreeningDialog': '6070bd3adc',
        'dialogs/DataCenterSiteScreeningResultsDialog': '2ef362c3b6',
        'dialogs/DgInterconnectionDialog': 'a0cfde9c77',
        'dialogs/DgInterconnectionResultsDialog': '6e1a3531cd',
        'dialogs/DiagnosticReportDialog': 'ae9e5b4ce9',
        'dialogs/EconomicAnalysisDialog': 'a1d8d2be28',
        'dialogs/EconomicAnalysisResultsDialog': '761fea9ac3',
        'dialogs/EditDataDialog': '866bd3b6e6',
        'dialogs/EigenvalueAnalysisDialog': 'a602101e7d',
        'dialogs/EigenvalueResultsDialog': 'e5256a3d88',
        'dialogs/ExportAvailabilityDialog': 'e4375aab0e',
        'dialogs/ExportAvailabilityResultsDialog': '6290cfcfb8',
        'dialogs/GridCodePqDialog': '2ff341933f',
        'dialogs/GridCodePqResultsDialog': 'a73575527d',
        'dialogs/GridCodeVqDialog': '740b314605',
        'dialogs/GridCodeVqResultsDialog': '4422e4dc04',
        'dialogs/GridFormingEmtDialog': '5f8e67a61c',
        'dialogs/GridFormingEmtResultsDialog': '98f31b4fa5',
        'dialogs/GridFormingStatcomDialog': 'bef9987ba8',
        'dialogs/GridFormingStatcomResultsDialog': '0382cec984',
        'dialogs/HarmonicAnalysisDialog': '0a4852889b',
        'dialogs/HarmonicAnalysisResultsDialog': '7205365386',
        'dialogs/HarmonicAssessmentDialog': '480ca3b193',
        'dialogs/HarmonicAssessmentResultsDialog': 'eaf36d4bce',
        'dialogs/LoadFlowDialog': '4cce7c1cb0',
        'dialogs/MapEditorDialog': 'efb9366cde',
        'dialogs/MonteCarloResultsDialog': '4de2277435',
        'dialogs/MotorStartingDialog': '1ea158e92a',
        'dialogs/MotorStartingResultsDialog': 'b8136eff00',
        'dialogs/OffshoreWindDesignDialog': 'e7ef896378',
        'dialogs/OpenDSSLoadFlowDialog': '054337cf7b',
        'dialogs/OptimalPowerFlowDialog': '16bf1a9a6c',
        'dialogs/OptimalPowerFlowResultsDialog': '0e745636f6',
        'dialogs/ParkControllerDialog': 'def3792c34',
        'dialogs/PlantSupervisoryControllerDialog': '55e0b19550',
        'dialogs/PoiFaultStudyResultsDialog': '3562a41e7f',
        'dialogs/ProtectionCoordinationDialog': 'ca40699adf',
        'dialogs/ProtectionCoordinationResultsDialog': '1dc875b8c4',
        'dialogs/RPCDialog': 'b23f5eebed',
        'dialogs/RPCResultsDialog': 'c6ac30957d',
        'dialogs/RegControlDialog': '43272cbaaa',
        'dialogs/ShortCircuitDialog': '71209a80a0',
        'dialogs/StorageControllerDialog': '7720d5f8b2',
        'dialogs/TimeSeriesSimulationDialog': '1dafc419cb',
        'dialogs/TimeSeriesSimulationResultsDialog': '3077ed7f8e',
        'dialogs/TransformerDatasheetImportDialog': 'f699425203',
        'dialogs/TransientStabilityDialog': '25d20a633b',
        'dialogs/TransientStabilityResultsDialog': 'd23b4b19f3',
        'dialogs/VoltageStabilityDialog': '1ba193e6a9',
        'dialogs/VoltageStabilityRankingDialog': '047bab9bed',
        'dialogs/VoltageStabilityResultsDialog': '1b51688414',
        'dialogs/WeakGridConnectionDialog': '20c2086555',
        'dialogs/WeakGridConnectionResultsDialog': '936fa69b16',
        'dialogs/WindTurbineControllerDialog': 'f79ec84ee0',
        'dialogs/WindTurbineDynamicControllerDialog': '6b5ffbe76f',
        'dialogs/dialogInitializer': '05a13af3ec',
        'economicAnalysis': '20af4eecf4',
        'editorExtensions': '354024959f',
        'eigenvalueAnalysis': '84c5dd7581',
        'electricalSymbols': '2595d03485',
        'ensureSubscriptionFunctions': '7aba60afee',
        'exportAvailability': '79821837d9',
        'exportAvailabilityMath': 'ecedfe65c9',
        'exportAvailabilityWorkbook': '5375d77282',
        'extendedWardDialog': 'bdf6daf59f',
        'externalGridDialog': 'fe4576423c',
        'generatorDialog': '4b4b631473',
        'gridCodePqAnalysis': '3fce0aca7e',
        'gridCodeVqAnalysis': '4b7e2ad8ce',
        'gridFormingEmt': '6ea94d6a00',
        'gridFormingStatcom': '83ec97d168',
        'harmonicAssessment': 'fefd8cab26',
        'impedanceDialog': 'da52c06c85',
        'importRadialLayout': 'feb18b9e8d',
        'index': '5be2fa60f3',
        'lineBaseDialog': 'ace991439e',
        'lineDcDialog': 'fbe2d85da9',
        'lineLibraryDialog': '5adfa03d7e',
        'loadDcDialog': '20466fa082',
        'loadDialog': 'a4996b8ec2',
        'loadFlow': '05713b711a',
        'loadflowOpenDss': '8619f7e946',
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
        'map/mapInitializer': '576700965a',
        'map/mapToElectricalModel': 'c102f86e4d',
        'map/mapUtils': '7cb8671de2',
        'measurementDialog': 'ba59a70b8e',
        'mobileNotice': '52f0ea4a4e',
        'motorDialog': '1f057adac6',
        'motorStarting': '3474c61570',
        'navigatorMap': 'ea51474174',
        'offshoreWindDesign': '518095fb44',
        'optimalPowerFlow': '0a10a1d5c5',
        'owfDesign/ResultsPage': '67b8abfd9d',
        'owfDesign/designCharts': '327ee8420b',
        'owfDesign/designLayout': '3ec328c213',
        'owfDesign/designModel': '64d83db997',
        'owfDesign/designReport': 'b90ed6363f',
        'owfDesign/designToModel': 'a1b3053b56',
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
        'protectionCoordination': 'a0cb2d6dc2',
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
        'rpcAnalysis': '77d8cbc84c',
        'safe-performance-optimizer': 'f01df738e9',
        'shortCircuit': '1e586c626c',
        'shuntReactorDialog': '35bfafd6c4',
        'simulateOtherFeatureRequest': 'f7797d241e',
        'sourceDcDialog': 'd0c382ab17',
        'staticGeneratorDialog': '9e132c5661',
        'storageDialog': '13d94219e8',
        'supportingFunctions': 'caedffe7a3',
        'sw-register': 'e9372689b5',
        'switchDialog': '39b6be3ab2',
        'templateGallery': '4910d93b47',
        'third-party-optimizer': 'e95feda27a',
        'threeWindingTransformerBaseDialog': 'cca6b2d393',
        'threeWindingTransformerLibraryDialog': '9365eb67f9',
        'timeSeriesSimulation': 'd944810e94',
        'transformerBaseDialog': 'e8f22aed5b',
        'transformerLibraryDialog': 'f47aaf90ee',
        'transientStability': '8d4c90b33c',
        'utils/applyLoadFlowResults': 'd5198897ac',
        'utils/attributeUtils': 'c73a52d30d',
        'utils/autoInitOptimizers': '648561288e',
        'utils/batchDOM': '1c60258e5d',
        'utils/bessPreliminarySldResults': 'a80cc6da42',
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
        'utils/gridInitializer': '45868cb60e',
        'utils/gridUtils': '13f523fa58',
        'utils/harmonicAssessmentCharts': '343b00a24d',
        'utils/harmonicLimits': '4146f7fba0',
        'utils/harmonicOperatingPoint': '08fb91987d',
        'utils/harmonicSpectrumChart': '10d8a59c0f',
        'utils/harmonicSpectrumToggleUi': '12c4712787',
        'utils/htmlEscape': '6ff35c4836',
        'utils/inServiceCellStyle': '4704527156',
        'utils/loadHarmonicSpectrumTriStateUi': 'ddb5c56731',
        'utils/machineQCapabilityPreview': '5d3f9caa10',
        'utils/mxSvgCanvasEmptyImageFix': 'cd7cc7b3b2',
        'utils/networkDataPreparation': '0ca4e1d245',
        'utils/networkPreparation': '2eee45f63b',
        'utils/opfCostCurrency': 'b4085af7a6',
        'utils/pageVisibilityManager': '2752a39221',
        'utils/pandapowerLineIndex': '6603b565bd',
        'utils/parkControllerCollect': '135862edeb',
        'utils/performanceMonitor': 'd25c00b5e4',
        'utils/performanceTracker': 'ecdf26b277',
        'utils/performanceUtils': 'a20d63139d',
        'utils/pqLineCurrent': '535fc7350c',
        'utils/pqOverloadCheck': '632179335b',
        'utils/qCapabilityVoltageDependent': 'b8ffa5a529',
        'utils/scFaultBuses': 'a6bcff7b36',
        'utils/shortCircuitDiagramColour': '8adc505dfb',
        'utils/simulationProgressOverlay': '520bed893f',
        'utils/singlePhasePandapowerGuard': '5736d65012',
        'utils/snapshotStore': 'f799ae0621',
        'utils/stencilScriptLoader': 'e53ce70c30',
        'utils/storageQCapability': 'ab4f037473',
        'utils/studySettingsMemory': '529108cd8a',
        'utils/styledAlert': '15940c6f31',
        'utils/timeSeriesProfiles': 'c0eee439a1',
        'utils/transformerDatasheetChecker': 'c1f78cd949',
        'utils/transformerDatasheetParser': 'fe210197e5',
        'utils/transformerTerminalLabels': 'b32081fe3e',
        'utils/transformerVectorGroupSymbol': 'd00476f390',
        'utils/voltageLevelsInput': 'b0f2a47dee',
        'utils/warmLoadFlow': 'e38bee85e3',
        'utils/windTurbineControllerApply': 'ea1f19f0fc',
        'utils/xlsxWriter': '45b2f93b1b',
        'voltageStability': '25943ad149',
        'vscDialog': '718891bbb8',
        'wardDialog': 'f96693c364',
        'weakGridConnection': '0528de018e',
        'windTurbineDialog': 'e78caade8a',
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

