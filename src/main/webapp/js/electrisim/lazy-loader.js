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
        'Dialog': 'bbd191720b',
        'LibraryDialogManager': 'f6d0b5ae29',
        'OpenDss1phDialogs': '9d01eaa80a',
        'PVSystemDialog': 'c4c89029eb',
        'SSCDialog': 'a042731c46',
        'SVCDialog': 'e6e07b8fa5',
        'TCSCDialog': '616f80d21c',
        'aiAgent/agentLoop': '1dd39e55d6',
        'aiAgent/agentTools': '3cd02448d6',
        'aiAgent/aiAgentPanel': '556b28e8a4',
        'aiAgent/elementCatalog': '838f97119e',
        'aiAgent/graphEditor': '19ae6d67cf',
        'aiAgent/openaiClient': '68db1d2a89',
        'applyElectrisimImportSidecar': '305ab0fd14',
        'arcFlash': '243ac33bb1',
        'asymmetricLoadDialog': '0f18a11a58',
        'asymmetricStaticGeneratorDialog': '9cb7460dc4',
        'auth-globals': '4c15c9ad41',
        'autoInitEdgeOverlays': 'ed7cc0c35d',
        'b2bVscDialog': '5d4edde0fb',
        'bessDispatchReversal': '35638ef440',
        'bessPlantBuilder': '4fe4dd76f9',
        'bessPreliminaryDesign': 'f56e4e0e1e',
        'bessSizing': '6c6a7d0cad',
        'boot/appLoader': 'a47f988150',
        'boot/headScripts': 'fa6cd01029',
        'busDialog': '9f83065d76',
        'cableAmpacity': '5b34fd1fc1',
        'cableConstructionEditor': 'a74f70c3fb',
        'cableLibrary': 'b9738fe52c',
        'capacitorDialog': 'f52d470fee',
        'config/environment': '99cfb3065e',
        'configureAttributes': 'a08068fe8d',
        'connectionHandler': 'af91d4a1ce',
        'connectionLock': 'b124a1fd18',
        'contingencyAnalysis': 'c3f8603962',
        'core': '62051e7aa5',
        'core-readable': '2da4a3aef9',
        'core.min': 'c54b965c0c',
        'dataCenterSiteScreening': 'e72b9fdfe0',
        'dcBusDialog': 'df0e4e21e7',
        'dcLineDialog': '0370cb4122',
        'dgInterconnection': '301171e216',
        'dialogs/AnsiShortCircuitResultsDialog': 'c1e3f63b05',
        'dialogs/ArcFlashDialog': '15e96e4381',
        'dialogs/ArcFlashResultsDialog': '6b3486a3a5',
        'dialogs/BessDispatchReversalDialog': '88b0c03df4',
        'dialogs/BessDispatchReversalResultsDialog': 'f505fc4666',
        'dialogs/BessPreliminaryDesignDialog': 'e14355320c',
        'dialogs/BessPreliminaryDesignResultsDialog': '7d6caf4070',
        'dialogs/BessSizingDialog': '870c7b2c6b',
        'dialogs/CableAmpacityDialog': '60d73fa11f',
        'dialogs/CableAmpacityResultsDialog': '07d4e6103a',
        'dialogs/CableDatasheetImportDialog': '702ea43d8b',
        'dialogs/CapControlDialog': '579ac57e46',
        'dialogs/ComponentsDataDialog': '7c6a3483fb',
        'dialogs/ContingencyDialog': '59d079de45',
        'dialogs/ContingencyResultsDialog': '4ad8d6c735',
        'dialogs/DataCenterSiteScreeningDialog': '78d61e65c5',
        'dialogs/DataCenterSiteScreeningResultsDialog': '2ef362c3b6',
        'dialogs/DgInterconnectionDialog': 'eee6deecb5',
        'dialogs/DgInterconnectionResultsDialog': '6e1a3531cd',
        'dialogs/DiagnosticReportDialog': 'ae9e5b4ce9',
        'dialogs/EconomicAnalysisDialog': '32b5b4f6d9',
        'dialogs/EconomicAnalysisResultsDialog': 'ff6edcfdea',
        'dialogs/EditDataDialog': '6f6d28d192',
        'dialogs/EigenvalueAnalysisDialog': 'd47a928a21',
        'dialogs/EigenvalueResultsDialog': 'e5256a3d88',
        'dialogs/ExportAvailabilityDialog': 'fc1e36a80f',
        'dialogs/ExportAvailabilityResultsDialog': '6290cfcfb8',
        'dialogs/GridCodePqDialog': '5b13a54c0d',
        'dialogs/GridCodePqResultsDialog': '539a0c9b5e',
        'dialogs/GridCodeVqDialog': '37140e7f7b',
        'dialogs/GridCodeVqResultsDialog': '375befa320',
        'dialogs/GridFormingEmtDialog': 'b5175a323e',
        'dialogs/GridFormingEmtResultsDialog': '98f31b4fa5',
        'dialogs/GridFormingStatcomDialog': '8ae678a482',
        'dialogs/GridFormingStatcomResultsDialog': '0382cec984',
        'dialogs/HarmonicAnalysisDialog': 'bd995d2f5d',
        'dialogs/HarmonicAnalysisResultsDialog': '7205365386',
        'dialogs/HarmonicAssessmentDialog': 'f448f7fb8e',
        'dialogs/HarmonicAssessmentResultsDialog': 'eaf36d4bce',
        'dialogs/LoadFlowDialog': 'bb1e048963',
        'dialogs/MapEditorDialog': 'ab06e9ff97',
        'dialogs/MonteCarloResultsDialog': '4de2277435',
        'dialogs/MotorStartingDialog': 'c058f83a58',
        'dialogs/MotorStartingResultsDialog': 'b8136eff00',
        'dialogs/OffshoreWindDesignDialog': '427283f4e3',
        'dialogs/OpenDSSLoadFlowDialog': '41faad57af',
        'dialogs/OptimalPowerFlowDialog': '16bf1a9a6c',
        'dialogs/OptimalPowerFlowResultsDialog': '0e745636f6',
        'dialogs/ParkControllerDialog': '62ad0523d8',
        'dialogs/PlantSupervisoryControllerDialog': '67bf1aa8a6',
        'dialogs/PoiFaultStudyResultsDialog': '3562a41e7f',
        'dialogs/PowerFactoryExportDialog': '4872b67c5d',
        'dialogs/ProtectionCoordinationDialog': '0b234fccfc',
        'dialogs/ProtectionCoordinationResultsDialog': '1dc875b8c4',
        'dialogs/RPCDialog': '2f6c124b9a',
        'dialogs/RPCResultsDialog': 'd82391fe14',
        'dialogs/RegControlDialog': '8b252b264f',
        'dialogs/ShortCircuitDialog': '89435ca23c',
        'dialogs/StorageControllerDialog': '564da0708b',
        'dialogs/TimeSeriesSimulationDialog': '1dafc419cb',
        'dialogs/TimeSeriesSimulationResultsDialog': '3077ed7f8e',
        'dialogs/TransformerDatasheetImportDialog': 'f699425203',
        'dialogs/TransientStabilityDialog': '8a22667fc4',
        'dialogs/TransientStabilityResultsDialog': 'd23b4b19f3',
        'dialogs/VoltageStabilityDialog': '010e30aff2',
        'dialogs/VoltageStabilityRankingDialog': '047bab9bed',
        'dialogs/VoltageStabilityResultsDialog': '1b51688414',
        'dialogs/WeakGridConnectionDialog': '1421242887',
        'dialogs/WeakGridConnectionResultsDialog': '936fa69b16',
        'dialogs/WindTurbineControllerDialog': '6b11cd28c1',
        'dialogs/WindTurbineDynamicControllerDialog': 'ed818358e5',
        'dialogs/dialogInitializer': '12ba03d49f',
        'economicAnalysis': 'd2f87bcc1b',
        'editorExtensions': '4491f781dc',
        'eigenvalueAnalysis': '95ac80e273',
        'electricalSymbols': '2595d03485',
        'ensureSubscriptionFunctions': '7aba60afee',
        'exportAvailability': '682b222e52',
        'exportAvailabilityMath': 'ecedfe65c9',
        'exportAvailabilityWorkbook': '5375d77282',
        'extendedWardDialog': 'f3bb296d20',
        'externalGridDialog': '530d7d91a3',
        'generatorDialog': '5a2a56c517',
        'gridCodePqAnalysis': '50395e293d',
        'gridCodeVqAnalysis': '4547a74f83',
        'gridFormingEmt': 'ed82633c1a',
        'gridFormingStatcom': '988fb2a703',
        'harmonicAssessment': '1eee06b375',
        'impedanceDialog': '1502c1f007',
        'importRadialLayout': 'feb18b9e8d',
        'index': '5be2fa60f3',
        'lineBaseDialog': '5ff99435a4',
        'lineDcDialog': '2ebd6977a2',
        'lineLibraryDialog': '5adfa03d7e',
        'loadDcDialog': 'ccdb36e9bc',
        'loadDialog': '6e0b8fa0b7',
        'loadFlow': 'aa843e1647',
        'loadflowOpenDss': '20a86e6982',
        'loginsubscription/auth-handler': '81d9557f42',
        'loginsubscription/freeTier': '168d5e94f6',
        'loginsubscription/maintenance-mode': '9715c7b2c3',
        'loginsubscription/stripe': 'cfb5ee2f27',
        'loginsubscription/stripe-subscription': 'c10ef751c8',
        'map/ArrayCablePanel': '5555e64ef1',
        'map/MapEditor': '8e37336256',
        'map/arrayCables': 'f816c635ca',
        'map/farmLayout': '99e2dc75ca',
        'map/mapDom': '7fcf2447d5',
        'map/mapInitializer': 'c00f68a1ab',
        'map/mapToElectricalModel': '0e59fcad94',
        'map/mapUtils': '7cb8671de2',
        'map/placeSearch': '59580b2a89',
        'map/selectionPanel': '6192d2bc6c',
        'map/sidebarResize': 'f619b89080',
        'measurementDialog': '3cdce865aa',
        'mobileNotice': '52f0ea4a4e',
        'motorDialog': '063f93eb05',
        'motorStarting': '3bc53c43a8',
        'navigatorMap': '330b3ba57a',
        'offshoreWindDesign': 'd99b75ec93',
        'optimalPowerFlow': '86213fc00b',
        'owfDesign/CableLoadingPanel': '5135cb1bc1',
        'owfDesign/DesignProgress': '9d5a429eff',
        'owfDesign/ExportCableCount': '7ec7de65f6',
        'owfDesign/HarmonicDataPanel': '41c40e0cc8',
        'owfDesign/PublicAreasPanel': '1d3fae1277',
        'owfDesign/RecalculatePanel': 'b6a6c6f24f',
        'owfDesign/ReportPanel': '6ed4cf8271',
        'owfDesign/ResultsPage': '6a4822d150',
        'owfDesign/SingleLinePanel': '2887845cde',
        'owfDesign/designCharts': '6e9ad20f71',
        'owfDesign/designLayout': '941ad1ab2a',
        'owfDesign/designModel': 'c921bdccdc',
        'owfDesign/designReport': '622a4c950a',
        'owfDesign/designToModel': 'b40f86475e',
        'owfDesign/geoImport': 'c2ee1f4556',
        'owfDesign/publicAreas': '677c6cb384',
        'owfDesign/publicAreasData': 'b39c13f9bf',
        'owfDesign/singleLine': 'efb954abe5',
        'owfDesign/siteGuide': '7a8da23b9e',
        'owfDesign/turbineCapability': '4f1c326caa',
        'owfDesign/wordReport': '017823bdd4',
        'pages/auth-callback': '83b8382843',
        'pages/cancel': '4ad7974f82',
        'pages/forgot-password': '69bd0c7372',
        'pages/login': '1326859dad',
        'pages/reset-password': '1add8bab29',
        'pages/subscription': 'bbf222d577',
        'pages/success': '7549e49b03',
        'performance-metrics': '32588de2e5',
        'performance-optimizer': '7d3fa36b9d',
        'powerFactoryExport': '1beab5be1e',
        'protectionCoordination': 'e94102b3b1',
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
        'rpcAnalysis': 'd83c7eea7b',
        'safe-performance-optimizer': 'f01df738e9',
        'shortCircuit': 'db93700f6e',
        'shuntReactorDialog': '67e4471c11',
        'simulateOtherFeatureRequest': 'f7797d241e',
        'sourceDcDialog': 'bc9efdc6e6',
        'staticGeneratorDialog': 'c1ed54ac6e',
        'storageDialog': '511e92883f',
        'supportingFunctions': 'caedffe7a3',
        'sw-register': 'e9372689b5',
        'switchDialog': '0c953f1047',
        'templateGallery': '4910d93b47',
        'third-party-optimizer': 'e95feda27a',
        'threeWindingTransformerBaseDialog': 'ade8e33606',
        'threeWindingTransformerLibraryDialog': '9365eb67f9',
        'timeSeriesSimulation': 'e90023190e',
        'transformerBaseDialog': '07139d9aa3',
        'transformerLibraryDialog': 'f47aaf90ee',
        'transientStability': '6d9db5e6c6',
        'utils/applyLoadFlowResults': 'd5198897ac',
        'utils/attributeUtils': 'c73a52d30d',
        'utils/autoInitOptimizers': '648561288e',
        'utils/batchDOM': '1c60258e5d',
        'utils/bessPreliminarySldResults': '68e403831d',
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
        'utils/docxWriter': '3259cb1f7c',
        'utils/domCache': '8473986efb',
        'utils/drawioGlobalsBridge': '2254e6279a',
        'utils/economicTabHelper': 'f94554c6e5',
        'utils/engineCompatibility': 'c819918f8a',
        'utils/faultLocationMarkers': '9c40c81363',
        'utils/gridInitializer': '179b67e28d',
        'utils/gridUtils': '13f523fa58',
        'utils/harmonicAssessmentCharts': '343b00a24d',
        'utils/harmonicLimits': '4146f7fba0',
        'utils/harmonicOperatingPoint': '964f1b5bb4',
        'utils/harmonicSpectrumChart': '10d8a59c0f',
        'utils/harmonicSpectrumToggleUi': '12c4712787',
        'utils/htmlEscape': '6ff35c4836',
        'utils/inServiceCellStyle': '4704527156',
        'utils/loadHarmonicSpectrumTriStateUi': 'ddb5c56731',
        'utils/machineQCapabilityPreview': 'ed442822fc',
        'utils/mxSvgCanvasEmptyImageFix': 'cd7cc7b3b2',
        'utils/networkDataPreparation': '6eb655c58d',
        'utils/networkPreparation': '2eee45f63b',
        'utils/opfCostCurrency': 'b4085af7a6',
        'utils/pageVisibilityManager': '2752a39221',
        'utils/pandapowerLineIndex': 'fce524fec1',
        'utils/parkControllerCollect': '135862edeb',
        'utils/performanceMonitor': 'd25c00b5e4',
        'utils/performanceTracker': 'ecdf26b277',
        'utils/performanceUtils': 'a20d63139d',
        'utils/pqLineCurrent': '535fc7350c',
        'utils/pqOverloadCheck': '632179335b',
        'utils/qCapabilityVoltageDependent': 'b8ffa5a529',
        'utils/scFaultBuses': '6728d19084',
        'utils/shortCircuitDiagramColour': '8adc505dfb',
        'utils/simulationProgressOverlay': '15351947af',
        'utils/singlePhasePandapowerGuard': '5736d65012',
        'utils/snapshotStore': 'f799ae0621',
        'utils/stencilScriptLoader': 'e53ce70c30',
        'utils/storageQCapability': '21d5f9656f',
        'utils/studySettingsMemory': '9cbd127d2f',
        'utils/styledAlert': '15940c6f31',
        'utils/timeSeriesProfiles': 'c0eee439a1',
        'utils/transformerDatasheetChecker': 'c1f78cd949',
        'utils/transformerDatasheetParser': 'fe210197e5',
        'utils/transformerTerminalLabels': 'b32081fe3e',
        'utils/transformerVectorGroupSymbol': 'd00476f390',
        'utils/vectorDrawing': '344240f4b7',
        'utils/voltageLevelsInput': 'b0f2a47dee',
        'utils/warmLoadFlow': 'e38bee85e3',
        'utils/windTurbineControllerApply': '1d31089703',
        'utils/xlsxWriter': '45b2f93b1b',
        'voltageStability': '24062a2073',
        'vscDialog': '91b3258bfb',
        'wardDialog': '42caa22c22',
        'weakGridConnection': 'b7ceb28c8c',
        'windTurbineDialog': '78f112d2d4',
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

