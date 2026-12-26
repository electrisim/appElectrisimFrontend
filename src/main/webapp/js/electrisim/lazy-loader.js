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
        'Dialog': 'b32b99e93b',
        'LibraryDialogManager': 'e2a902446b',
        'OpenDss1phDialogs': 'f7264c9b48',
        'PVSystemDialog': 'bec53a5a7d',
        'SSCDialog': '56f8d1bac8',
        'SVCDialog': 'ddadaaace2',
        'TCSCDialog': '30c86b299a',
        'aiAgent/agentLoop': 'b1e41ef7d9',
        'aiAgent/agentTools': 'd5c7d9d624',
        'aiAgent/aiAgentPanel': '9b76c57467',
        'aiAgent/elementCatalog': 'c8aec95e9e',
        'aiAgent/graphEditor': '2711bd59c2',
        'aiAgent/openaiClient': 'c63cfaf845',
        'applyElectrisimImportSidecar': '1a375fe6e1',
        'arcFlash': '5d68e12a0f',
        'asymmetricLoadDialog': '8eab5fef48',
        'asymmetricStaticGeneratorDialog': '9915b609e4',
        'auth-globals': 'e62233e486',
        'autoInitEdgeOverlays': '85b44a882d',
        'b2bVscDialog': 'c1c9dfe58f',
        'bessDispatchReversal': '61ceaba69e',
        'bessPlantBuilder': '39edfb6d97',
        'bessPreliminaryDesign': 'cfb24ba4f5',
        'bessSizing': 'c806fd8c9d',
        'boot/appLoader': 'e4cdca748e',
        'boot/headScripts': 'ebec1f3724',
        'browserFiles': 'fb20c5e21a',
        'busDialog': 'bb5a0edd10',
        'cableAmpacity': '2380e134e8',
        'cableConstructionEditor': 'beb6cb0ecf',
        'cableLibrary': '4d76f68cd0',
        'capacitorDialog': 'cd0376f581',
        'config/environment': 'd8318d17a9',
        'configureAttributes': 'a8820709f7',
        'connectionHandler': '3e84da0f4b',
        'connectionLock': '6662d3b64c',
        'contingencyAnalysis': 'ff36b483a5',
        'core': '4c2bee1c4f',
        'core-readable': '280b123b23',
        'core.min': '8d1ec7fe1b',
        'dataCenterLoadLoss': '617e53fcb3',
        'dataCenterSiteScreening': '2423ccb368',
        'dcBusDialog': '70cdafda9b',
        'dcLineDialog': 'c3d528ce21',
        'dgInterconnection': '0f1068d97f',
        'dialogs/AnsiShortCircuitResultsDialog': '49e90313e5',
        'dialogs/ArcFlashDialog': '4441292dca',
        'dialogs/ArcFlashResultsDialog': 'e6bb22f9b9',
        'dialogs/BessDispatchReversalDialog': '977cac0aae',
        'dialogs/BessDispatchReversalResultsDialog': '5a20be7978',
        'dialogs/BessPreliminaryDesignDialog': '3ed1ad19de',
        'dialogs/BessPreliminaryDesignResultsDialog': '7eba2c468c',
        'dialogs/BessSizingDialog': '6678f2c4ec',
        'dialogs/CableAmpacityDialog': 'e85ba0113b',
        'dialogs/CableAmpacityResultsDialog': 'd7c0ef2b33',
        'dialogs/CableDatasheetImportDialog': 'd0a09affe8',
        'dialogs/CapControlDialog': '00c2ea4b41',
        'dialogs/ComponentsDataDialog': '2f5875033c',
        'dialogs/ContingencyDialog': '181c3426f2',
        'dialogs/ContingencyResultsDialog': '13e285f973',
        'dialogs/DataCenterLoadLossDialog': '82de1ec7b7',
        'dialogs/DataCenterLoadLossResultsDialog': '62e33d3d14',
        'dialogs/DataCenterSiteScreeningDialog': '647f7c4f98',
        'dialogs/DataCenterSiteScreeningResultsDialog': '9b94c6eeac',
        'dialogs/DgInterconnectionDialog': 'c40b426f8a',
        'dialogs/DgInterconnectionResultsDialog': '11b3148690',
        'dialogs/DiagnosticReportDialog': 'f440f2ca40',
        'dialogs/EconomicAnalysisDialog': 'b0a8346407',
        'dialogs/EconomicAnalysisResultsDialog': '1aac909936',
        'dialogs/EditDataDialog': '842d6d6f1d',
        'dialogs/EigenvalueAnalysisDialog': '232f9f051f',
        'dialogs/EigenvalueResultsDialog': '8ad9efb8db',
        'dialogs/ExportAvailabilityDialog': 'f56f97f9c3',
        'dialogs/ExportAvailabilityResultsDialog': '0e1643d65a',
        'dialogs/GridCodePqDialog': '100b302685',
        'dialogs/GridCodePqResultsDialog': 'cc001d0a22',
        'dialogs/GridCodeVqDialog': '03b85ad26f',
        'dialogs/GridCodeVqResultsDialog': '2bc134c84f',
        'dialogs/GridFormingEmtDialog': '6efb6fe32b',
        'dialogs/GridFormingEmtResultsDialog': '742f76d148',
        'dialogs/GridFormingStatcomDialog': '0ff049aad2',
        'dialogs/GridFormingStatcomResultsDialog': '05f2c71f2d',
        'dialogs/HarmonicAnalysisDialog': '249122f064',
        'dialogs/HarmonicAnalysisResultsDialog': '6240bee38c',
        'dialogs/HarmonicAssessmentDialog': '7f9df16fe6',
        'dialogs/HarmonicAssessmentResultsDialog': '0d8084af2f',
        'dialogs/LoadFlowDialog': '08fd344afb',
        'dialogs/MapEditorDialog': '7226983196',
        'dialogs/MonteCarloResultsDialog': '0389271f95',
        'dialogs/MotorStartingDialog': '4ba1965e3a',
        'dialogs/MotorStartingResultsDialog': '21b5cef6f3',
        'dialogs/OffshoreWindDesignDialog': 'd92058aef6',
        'dialogs/OpenDSSLoadFlowDialog': '9836ec0c00',
        'dialogs/OptimalPowerFlowDialog': 'b6a62fd6ba',
        'dialogs/OptimalPowerFlowResultsDialog': 'a54260b452',
        'dialogs/ParkControllerDialog': 'f59b768501',
        'dialogs/PlantSupervisoryControllerDialog': '63d71d774c',
        'dialogs/PoiFaultStudyResultsDialog': 'beba4b26e8',
        'dialogs/PowerFactoryExportDialog': '0ef209a9ad',
        'dialogs/ProtectionCoordinationDialog': 'dd6807ccc7',
        'dialogs/ProtectionCoordinationResultsDialog': 'adfdeb9f35',
        'dialogs/RPCDialog': 'ff047a33e9',
        'dialogs/RPCResultsDialog': 'f1aec7e609',
        'dialogs/RegControlDialog': '3716c0f7fb',
        'dialogs/ShortCircuitDialog': 'bbf18e4ad5',
        'dialogs/StorageControllerDialog': '67ab5249db',
        'dialogs/TimeSeriesSimulationDialog': '70a9394ad8',
        'dialogs/TimeSeriesSimulationResultsDialog': '9f7ae1a64f',
        'dialogs/TransformerDatasheetImportDialog': '68b087bcd1',
        'dialogs/TransientStabilityDialog': 'b230012eed',
        'dialogs/TransientStabilityResultsDialog': 'a5fa8e6431',
        'dialogs/VoltageStabilityDialog': '6c5b7baeb9',
        'dialogs/VoltageStabilityRankingDialog': 'fb443d98df',
        'dialogs/VoltageStabilityResultsDialog': '240e6996bb',
        'dialogs/WeakGridConnectionDialog': '8cbe17e501',
        'dialogs/WeakGridConnectionResultsDialog': 'b0543159d8',
        'dialogs/WindTurbineControllerDialog': 'c0e43d66f7',
        'dialogs/WindTurbineDynamicControllerDialog': 'bf93ae14c5',
        'dialogs/dialogInitializer': 'e1503f456a',
        'dialogs/openDssControlDialog': '6d88ed0a69',
        'economicAnalysis': '3047b23ca7',
        'editorExtensions': 'ca71332595',
        'eigenvalueAnalysis': '66b1922bb5',
        'electricalSymbols': '929da86033',
        'elementDocking': '4717e7905c',
        'emptySheetHint': '047f375ed2',
        'ensureSubscriptionFunctions': '99777c1f1a',
        'exportAvailability': '54a4e90b4f',
        'exportAvailabilityMath': '00193793ea',
        'exportAvailabilityWorkbook': 'ac89daf03f',
        'extendedWardDialog': 'e54188b0ed',
        'externalGridDialog': '9f6f1ace0f',
        'generatorDialog': '9b6748b58b',
        'gridCodePqAnalysis': 'fe560881ed',
        'gridCodeVqAnalysis': '415715d075',
        'gridFormingEmt': '6f4cea13cc',
        'gridFormingStatcom': 'f83516b316',
        'harmonicAssessment': '7f207d2fa4',
        'impedanceDialog': '67bf2bd09c',
        'importLayoutDialog': '645214e7fb',
        'importRadialLayout': 'e98337c678',
        'index': '732a0618b9',
        'lineBaseDialog': '4de8e078fb',
        'lineDcDialog': '252642ceb5',
        'lineLibraryDialog': 'd739e1cd00',
        'loadDcDialog': '78131b5ef6',
        'loadDialog': '301511a221',
        'loadFlow': 'e4d88fd39c',
        'loadflowOpenDss': '754e943e99',
        'loginsubscription/auth-handler': '1e4f156b63',
        'loginsubscription/freeTier': 'd67732fb0e',
        'loginsubscription/maintenance-mode': '7aa1f890aa',
        'loginsubscription/newsletter': '457ea03e0f',
        'loginsubscription/stripe': '87b9a28054',
        'loginsubscription/stripe-subscription': '5f8028106b',
        'loginsubscription/subscribeIntent': '60517b19b1',
        'map/ArrayCablePanel': '315c0d02a3',
        'map/MapEditor': 'd2efb6f913',
        'map/arrayCables': '7768f04b10',
        'map/farmLayout': '7d09e2e87d',
        'map/mapDom': 'f81fa3089c',
        'map/mapInitializer': '121f023274',
        'map/mapToElectricalModel': '79e1788bd3',
        'map/mapUtils': 'e206492a5f',
        'map/placeSearch': '462a49c076',
        'map/selectionPanel': '748d566c86',
        'map/sidebarResize': '56fec4072b',
        'measurementDialog': '3a7d8f3085',
        'menuSearch': 'dcfa615d7d',
        'missingValuesDialog': '56468765ce',
        'mobileNotice': '9b53772fbc',
        'modelFiles': '85bbb1eabf',
        'motorDialog': '4049e6221a',
        'motorStarting': '73a137e8db',
        'navigatorMap': 'b97e478354',
        'networkLayout': 'c78d12497c',
        'offshoreWindDesign': '9130275610',
        'optimalPowerFlow': 'b00f70eb68',
        'owfDesign/CableLoadingPanel': '5745883887',
        'owfDesign/DesignProgress': 'fd74492eb7',
        'owfDesign/ExportCableCount': 'd22ec94e5d',
        'owfDesign/HarmonicDataPanel': 'f62130193f',
        'owfDesign/PublicAreasPanel': 'd20c4b50a3',
        'owfDesign/RecalculatePanel': '0eede38ca0',
        'owfDesign/ReportPanel': '371d9e151c',
        'owfDesign/ResultsPage': '8cbbf41e8b',
        'owfDesign/SingleLinePanel': 'fc0db3f980',
        'owfDesign/designCharts': '5ed2b294a2',
        'owfDesign/designLayout': '3916655bda',
        'owfDesign/designModel': '9ce5b509cd',
        'owfDesign/designReport': 'd060a1b168',
        'owfDesign/designToModel': '8849fa280a',
        'owfDesign/geoImport': 'e398bf17db',
        'owfDesign/publicAreas': '4da136a534',
        'owfDesign/publicAreasData': '63caee3f5c',
        'owfDesign/singleLine': '84291bbafb',
        'owfDesign/siteGuide': '11f9b754da',
        'owfDesign/turbineCapability': '6431164876',
        'owfDesign/wordReport': '9dd1230cce',
        'pages/auth-callback': '57280e775a',
        'pages/cancel': '00c47722e9',
        'pages/forgot-password': '22f816bafe',
        'pages/login': 'd549870c62',
        'pages/reset-password': 'e0c826afe6',
        'pages/subscription': '16b5f2fe64',
        'pages/success': 'e5a13d24fe',
        'performance-metrics': '29e06c0fbd',
        'performance-optimizer': 'dd11c1beed',
        'powerFactoryExport': 'f1e2a19fbe',
        'protectionCoordination': 'c4259fd0ba',
        'resizableDialogs': '32679fc7a9',
        'results/closeResultPanels': '9908aefdb0',
        'results/contingencyViolations': '2aa433824b',
        'results/engineeringReport': '4202535c89',
        'results/faultCurrentWaveform': 'fa052e6cea',
        'results/flowDirectionVisualization': '520b9ca52a',
        'results/lineCurrentCharacteristic': 'beb9292ab3',
        'results/loadFlowAnimation': 'cf6a5bf8d5',
        'results/loadFlowColouring': '16dc6170ed',
        'results/networkHealthDashboard': '7584dcffb5',
        'results/resultBoxes': '3eff38944a',
        'results/scenarioCompare': '8928eade7d',
        'results/timeSeriesPlayback': 'c63b44749d',
        'rpcAnalysis': '731c1c832c',
        'safe-performance-optimizer': 'ededd5aa02',
        'shortCircuit': 'e7f3390bd1',
        'shuntReactorDialog': '795cf5352b',
        'sidebarInsert': 'dbc585bd6e',
        'simulateOtherFeatureRequest': 'ce60705444',
        'singlePhaseImport': 'b4c4539769',
        'sourceDcDialog': '567321556c',
        'startDialog': 'eaed0aba42',
        'staticGeneratorDialog': 'c68107732e',
        'storageDialog': 'd41ee7d349',
        'studyNeeds': 'c6e2b3785d',
        'supportingFunctions': 'e22d58904a',
        'sw-register': '71898d9f04',
        'switchDialog': '8ccb88de35',
        'templateGallery': '9ea758563c',
        'third-party-optimizer': '5931c7a3a2',
        'threeWindingTransformerBaseDialog': '3b9695884e',
        'threeWindingTransformerLibraryDialog': 'd0283606d3',
        'timeSeriesSimulation': '7b25574365',
        'transformerBaseDialog': '7382c3b628',
        'transformerLibraryDialog': '0177a198d9',
        'transientStability': '5303210c35',
        'utils/applyLoadFlowResults': 'dde5a95057',
        'utils/attributeUtils': '7e12db0907',
        'utils/autoInitOptimizers': '675eaccc9a',
        'utils/batchDOM': '2a6b81210e',
        'utils/bessPreliminarySldResults': '3b3f1afbc4',
        'utils/cableDatasheetChecker': '6538356454',
        'utils/cableDatasheetParser': '7b2e684583',
        'utils/calculationErrorHighlight': '8629336e0c',
        'utils/cellUtils': 'd7433109b7',
        'utils/claudeApi': '622dc66dd0',
        'utils/componentTypes': 'bc540b18b0',
        'utils/componentsDataColumnEditors': '36b9629ff0',
        'utils/compressedRequests': 'b26ea10d17',
        'utils/confirmDialog': '29fca9f564',
        'utils/connectionRules': 'c4d8763e44',
        'utils/devLog': 'd72973e05e',
        'utils/diagnosticElementResolve': 'fd2fb03cd0',
        'utils/dialogBracketGroup': '6393ad5de0',
        'utils/dialogHelper': 'bfbb4be3cb',
        'utils/dialogKeyboard': 'e5f8591b2a',
        'utils/dialogStyles': 'bf7e8bca51',
        'utils/docxWriter': '3de1258aba',
        'utils/domCache': '4f00b64461',
        'utils/drawioGlobalsBridge': '27aa0a13a0',
        'utils/economicTabHelper': 'a1fd8841d0',
        'utils/elementNames': '559f677298',
        'utils/engineCompatibility': 'a04164bb2b',
        'utils/faultLocationMarkers': '621bd34936',
        'utils/gridInitializer': '59b6812632',
        'utils/gridUtils': '6c3ab719e9',
        'utils/harmonicAssessmentCharts': '19cebd127f',
        'utils/harmonicLimits': 'b082b410ea',
        'utils/harmonicOperatingPoint': 'd6485ec63f',
        'utils/harmonicSpectrumChart': 'e8c368e7bd',
        'utils/harmonicSpectrumToggleUi': '47862226c8',
        'utils/htmlEscape': '82651b2fd5',
        'utils/inServiceCellStyle': '594274239c',
        'utils/lazyLabelBounds': '80fbd35aec',
        'utils/loadHarmonicSpectrumTriStateUi': '42f48fb46e',
        'utils/machineQCapabilityPreview': '22e28bdca6',
        'utils/missingValues': '985e74142e',
        'utils/mxSvgCanvasEmptyImageFix': 'a29952b6ef',
        'utils/networkDataPreparation': '6ac3a8613d',
        'utils/networkPreparation': '35fd2bb5b5',
        'utils/openDssElements': '2749fc1181',
        'utils/openDssOnly': '6f166bbb68',
        'utils/opfCostCurrency': '4b987f56a3',
        'utils/pageVisibilityManager': 'dcde982567',
        'utils/pandapowerLineIndex': '1a7af40f9c',
        'utils/parkControllerCollect': '7d88c08193',
        'utils/performanceMonitor': 'e40e4d3839',
        'utils/performanceTracker': 'a0878deb89',
        'utils/performanceUtils': 'bb1336c2fa',
        'utils/pqLineCurrent': '523f7c3517',
        'utils/pqOverloadCheck': 'd863f5c44c',
        'utils/qCapabilityVoltageDependent': '012c8ab2db',
        'utils/scFaultBuses': '3c8f0e5b85',
        'utils/shortCircuitDiagramColour': 'cecddcfae0',
        'utils/simulationProgressOverlay': '0dd7d29706',
        'utils/singlePhasePandapowerGuard': '396900749b',
        'utils/snapshotStore': '3451b31487',
        'utils/stencilScriptLoader': '7c990cf23e',
        'utils/storageQCapability': 'd15257ac7b',
        'utils/studySettingsMemory': '4491328fa3',
        'utils/styledAlert': 'e68663084e',
        'utils/tabKeyboard': '96e7c9d84e',
        'utils/timeSeriesProfiles': '27917e95cc',
        'utils/transformerDatasheetChecker': '17e4ae2e85',
        'utils/transformerDatasheetParser': '0ebf7f0011',
        'utils/transformerTerminalLabels': 'd56dd34130',
        'utils/transformerVectorGroupSymbol': 'a46267a7c6',
        'utils/vectorDrawing': 'ecaa69fcf6',
        'utils/voltageLevelsInput': '9f42f4e965',
        'utils/warmLoadFlow': '43baaa0f12',
        'utils/windTurbineControllerApply': '34decd6a82',
        'utils/xlsxWriter': 'ef7f379497',
        'voltageStability': '5deeb04456',
        'vscDialog': 'caf8d545c4',
        'wardDialog': '33f6181495',
        'weakGridConnection': 'a756ff9c27',
        'windTurbineDialog': '957c2bb93e',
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

