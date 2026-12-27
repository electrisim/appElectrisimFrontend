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
        'Dialog': '2b8057333f',
        'LibraryDialogManager': 'e2a902446b',
        'OpenDss1phDialogs': '7e3a81ad6b',
        'PVSystemDialog': '5344f0902c',
        'SSCDialog': 'd0ea045dcb',
        'SVCDialog': 'e2af8b36d9',
        'TCSCDialog': '860d4d6f9e',
        'aiAgent/agentLoop': '79755df349',
        'aiAgent/agentTools': '84f6b0be07',
        'aiAgent/aiAgentPanel': '5beaaa7b40',
        'aiAgent/elementCatalog': 'c87bd080ad',
        'aiAgent/graphEditor': 'f0271fa30c',
        'aiAgent/openaiClient': 'c63cfaf845',
        'applyElectrisimImportSidecar': 'f16746b6da',
        'arcFlash': '0c7571db0e',
        'asymmetricLoadDialog': '70d6333d30',
        'asymmetricStaticGeneratorDialog': '5db93ba3ce',
        'auth-globals': 'e62233e486',
        'autoInitEdgeOverlays': '85b44a882d',
        'b2bVscDialog': 'c8a7da213b',
        'bessDispatchReversal': '73f065643b',
        'bessPlantBuilder': 'e607e08c43',
        'bessPreliminaryDesign': '13676b92a9',
        'bessSizing': '45beb76747',
        'boot/appLoader': '8e85f2a36f',
        'boot/headScripts': '39e4504a14',
        'browserFiles': 'fb20c5e21a',
        'busDialog': 'deee828eba',
        'cableAmpacity': '97d5da9b9c',
        'cableConstructionEditor': 'beb6cb0ecf',
        'cableLibrary': '4d76f68cd0',
        'capacitorDialog': 'b4c22593f5',
        'config/environment': 'd8318d17a9',
        'configureAttributes': '363106b14f',
        'connectionHandler': '3e84da0f4b',
        'connectionLock': '86703fd2c2',
        'contingencyAnalysis': '048e5c8b95',
        'core': '4c2bee1c4f',
        'core-readable': '280b123b23',
        'core.min': '8d1ec7fe1b',
        'dataCenterLoadLoss': 'f1ba073414',
        'dataCenterSiteScreening': '3ce6553e95',
        'dcBusDialog': '8c4d21a82c',
        'dcLineDialog': '45f9140d19',
        'dgInterconnection': '8167cf3bde',
        'dialogs/AnsiShortCircuitResultsDialog': '49e90313e5',
        'dialogs/ArcFlashDialog': 'ab073c93b2',
        'dialogs/ArcFlashResultsDialog': 'e6bb22f9b9',
        'dialogs/BessDispatchReversalDialog': '84b2f2df1a',
        'dialogs/BessDispatchReversalResultsDialog': '5a20be7978',
        'dialogs/BessPreliminaryDesignDialog': '25f7db3b8b',
        'dialogs/BessPreliminaryDesignResultsDialog': '0bd0539979',
        'dialogs/BessSizingDialog': '7d5806a3dd',
        'dialogs/CableAmpacityDialog': '7da9e1d780',
        'dialogs/CableAmpacityResultsDialog': 'd7c0ef2b33',
        'dialogs/CableDatasheetImportDialog': 'd0a09affe8',
        'dialogs/CapControlDialog': 'b905d1121c',
        'dialogs/ComponentsDataDialog': '2ac17bb054',
        'dialogs/ContingencyDialog': '0cb4bc54c1',
        'dialogs/ContingencyResultsDialog': '13e285f973',
        'dialogs/DataCenterLoadLossDialog': '4aa90e8545',
        'dialogs/DataCenterLoadLossResultsDialog': '62e33d3d14',
        'dialogs/DataCenterSiteScreeningDialog': 'cbf16db5ea',
        'dialogs/DataCenterSiteScreeningResultsDialog': '9b94c6eeac',
        'dialogs/DgInterconnectionDialog': 'b502b565f2',
        'dialogs/DgInterconnectionResultsDialog': '11b3148690',
        'dialogs/DiagnosticReportDialog': 'f440f2ca40',
        'dialogs/EconomicAnalysisDialog': '0a28c547b5',
        'dialogs/EconomicAnalysisResultsDialog': '135f5defe2',
        'dialogs/EditDataDialog': '6848e44538',
        'dialogs/EigenvalueAnalysisDialog': '63af8b7302',
        'dialogs/EigenvalueResultsDialog': '8ad9efb8db',
        'dialogs/ExportAvailabilityDialog': 'd4daeb7fbc',
        'dialogs/ExportAvailabilityResultsDialog': '0e1643d65a',
        'dialogs/GridCodePqDialog': 'f79ea684f5',
        'dialogs/GridCodePqResultsDialog': '25900d060d',
        'dialogs/GridCodeVqDialog': '44672678d7',
        'dialogs/GridCodeVqResultsDialog': '5d71792af4',
        'dialogs/GridFormingEmtDialog': '5833e77f1c',
        'dialogs/GridFormingEmtResultsDialog': '742f76d148',
        'dialogs/GridFormingStatcomDialog': 'ac8d05474e',
        'dialogs/GridFormingStatcomResultsDialog': '05f2c71f2d',
        'dialogs/HarmonicAnalysisDialog': '53d82557ac',
        'dialogs/HarmonicAnalysisResultsDialog': '6240bee38c',
        'dialogs/HarmonicAssessmentDialog': 'ab5971d95b',
        'dialogs/HarmonicAssessmentResultsDialog': '0d8084af2f',
        'dialogs/LoadFlowDialog': '92572e0628',
        'dialogs/MapEditorDialog': '02d89b3b4f',
        'dialogs/MonteCarloResultsDialog': '0389271f95',
        'dialogs/MotorStartingDialog': '8f27aabcf3',
        'dialogs/MotorStartingResultsDialog': '21b5cef6f3',
        'dialogs/OffshoreWindDesignDialog': '98ce5adae4',
        'dialogs/OpenDSSLoadFlowDialog': '8bc252b6d0',
        'dialogs/OptimalPowerFlowDialog': 'bcc2199516',
        'dialogs/OptimalPowerFlowResultsDialog': 'da516e798a',
        'dialogs/OvervoltageCascadeDialog': 'b1cc46f3e7',
        'dialogs/OvervoltageCascadeResultsDialog': '8b9c940f64',
        'dialogs/ParkControllerDialog': '79bf20c754',
        'dialogs/PlantSupervisoryControllerDialog': 'f1830e19b4',
        'dialogs/PoiFaultStudyResultsDialog': 'beba4b26e8',
        'dialogs/PowerFactoryExportDialog': '429e86dad1',
        'dialogs/ProtectionCoordinationDialog': '52a4c362c6',
        'dialogs/ProtectionCoordinationResultsDialog': 'adfdeb9f35',
        'dialogs/RPCDialog': '631294d220',
        'dialogs/RPCResultsDialog': '856258f0e7',
        'dialogs/RegControlDialog': '81380529dd',
        'dialogs/ShortCircuitDialog': 'ff63af1665',
        'dialogs/StorageControllerDialog': '71b5210712',
        'dialogs/TimeSeriesSimulationDialog': '4219439595',
        'dialogs/TimeSeriesSimulationResultsDialog': '9f7ae1a64f',
        'dialogs/TransformerDatasheetImportDialog': '68b087bcd1',
        'dialogs/TransientStabilityDialog': '0518eb1053',
        'dialogs/TransientStabilityResultsDialog': 'a5fa8e6431',
        'dialogs/VoltageStabilityDialog': 'b2b011bc94',
        'dialogs/VoltageStabilityRankingDialog': 'fb443d98df',
        'dialogs/VoltageStabilityResultsDialog': '240e6996bb',
        'dialogs/WeakGridConnectionDialog': '1bf49fe74c',
        'dialogs/WeakGridConnectionResultsDialog': 'b0543159d8',
        'dialogs/WindTurbineControllerDialog': '875dc73777',
        'dialogs/WindTurbineDynamicControllerDialog': 'f63a1c46a9',
        'dialogs/dialogInitializer': '631a1af3bc',
        'dialogs/openDssControlDialog': '235ed912e7',
        'economicAnalysis': '609aa05d1f',
        'editorExtensions': '8bc67bb551',
        'eigenvalueAnalysis': '4f62451ee9',
        'electricalSymbols': '929da86033',
        'elementDocking': '25100b661e',
        'emptySheetHint': '047f375ed2',
        'ensureSubscriptionFunctions': '99777c1f1a',
        'exportAvailability': '1fb5d5dde4',
        'exportAvailabilityMath': '00193793ea',
        'exportAvailabilityWorkbook': 'ac89daf03f',
        'extendedWardDialog': '6000f7dde1',
        'externalGridDialog': '164ba0de63',
        'generatorDialog': '7d5a1d2a50',
        'gridCodePqAnalysis': '5a077f3ca0',
        'gridCodeVqAnalysis': 'f534f28e57',
        'gridFormingEmt': '27d40692a4',
        'gridFormingStatcom': 'c277115deb',
        'harmonicAssessment': 'ce396d812f',
        'impedanceDialog': '5867a52426',
        'importLayoutDialog': '645214e7fb',
        'importRadialLayout': 'e98337c678',
        'index': '732a0618b9',
        'lineBaseDialog': 'f0b200cf37',
        'lineDcDialog': '78bc15d735',
        'lineLibraryDialog': 'd739e1cd00',
        'loadDcDialog': '30a7aabb76',
        'loadDialog': 'a695760034',
        'loadFlow': '4cf3d04319',
        'loadflowOpenDss': '7d42c50727',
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
        'map/mapInitializer': '73612418af',
        'map/mapToElectricalModel': '99dee76922',
        'map/mapUtils': 'e206492a5f',
        'map/placeSearch': '462a49c076',
        'map/selectionPanel': '748d566c86',
        'map/sidebarResize': '56fec4072b',
        'measurementDialog': '58a4b44313',
        'menuSearch': '5f4ba2b75a',
        'missingValuesDialog': 'abab1407de',
        'mobileNotice': '9b53772fbc',
        'modelFiles': '85bbb1eabf',
        'motorDialog': '4fe3a1168e',
        'motorStarting': '37b7d0b85d',
        'navigatorMap': 'b97e478354',
        'networkLayout': 'c78d12497c',
        'offshoreWindDesign': '3274d2597c',
        'optimalPowerFlow': 'c9b5152d4a',
        'overvoltageCascade': '5691a00c88',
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
        'owfDesign/designToModel': 'daf11041f5',
        'owfDesign/geoImport': 'e398bf17db',
        'owfDesign/publicAreas': '4da136a534',
        'owfDesign/publicAreasData': '63caee3f5c',
        'owfDesign/singleLine': '84291bbafb',
        'owfDesign/siteGuide': '11f9b754da',
        'owfDesign/turbineCapability': '7ffc208217',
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
        'powerFactoryExport': '5945f5b18e',
        'protectionCoordination': '3d0de055d2',
        'resizableDialogs': '32679fc7a9',
        'results/closeResultPanels': '9908aefdb0',
        'results/contingencyViolations': '2aa433824b',
        'results/engineeringReport': '58658016d7',
        'results/faultCurrentWaveform': 'fa052e6cea',
        'results/flowDirectionVisualization': 'eec1a5cf58',
        'results/lineCurrentCharacteristic': 'beb9292ab3',
        'results/loadFlowAnimation': 'cf6a5bf8d5',
        'results/loadFlowColouring': '16dc6170ed',
        'results/networkHealthDashboard': 'f0ecab5a85',
        'results/resultBoxes': '3eff38944a',
        'results/scenarioCompare': '8928eade7d',
        'results/timeSeriesPlayback': 'c63b44749d',
        'rpcAnalysis': 'cb86ed9358',
        'safe-performance-optimizer': 'ededd5aa02',
        'shortCircuit': '2445e440ef',
        'shuntReactorDialog': 'a05e7d0dcd',
        'sidebarInsert': '181a60f39d',
        'simulateOtherFeatureRequest': 'ce60705444',
        'singlePhaseImport': 'e83d12f31f',
        'sourceDcDialog': '8729170ea5',
        'startDialog': 'eaed0aba42',
        'staticGeneratorDialog': 'a7f169d81d',
        'storageDialog': '3a8b987566',
        'studyNeeds': '92a9328bf5',
        'supportingFunctions': '088b9db914',
        'sw-register': '71898d9f04',
        'switchDialog': '5b8576d56a',
        'templateGallery': '9ea758563c',
        'third-party-optimizer': '5931c7a3a2',
        'threeWindingTransformerBaseDialog': '15b6cef686',
        'threeWindingTransformerLibraryDialog': 'd0283606d3',
        'timeSeriesSimulation': '7869b78657',
        'transformerBaseDialog': '687a3ef7fe',
        'transformerLibraryDialog': '0177a198d9',
        'transientStability': 'ac5fe4f262',
        'utils/applyLoadFlowResults': '73cdefe7b8',
        'utils/attributeUtils': '7e12db0907',
        'utils/autoInitOptimizers': '675eaccc9a',
        'utils/batchDOM': '2a6b81210e',
        'utils/bessPreliminarySldResults': 'e2ac5345fc',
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
        'utils/gridInitializer': '2359cd75d6',
        'utils/gridUtils': '6c3ab719e9',
        'utils/harmonicAssessmentCharts': '19cebd127f',
        'utils/harmonicLimits': 'b082b410ea',
        'utils/harmonicOperatingPoint': '7e6cd334c1',
        'utils/harmonicSpectrumChart': 'e8c368e7bd',
        'utils/harmonicSpectrumToggleUi': '47862226c8',
        'utils/htmlEscape': '82651b2fd5',
        'utils/inServiceCellStyle': '594274239c',
        'utils/lazyLabelBounds': '80fbd35aec',
        'utils/loadHarmonicSpectrumTriStateUi': '42f48fb46e',
        'utils/machineQCapabilityPreview': 'cc3f9adad6',
        'utils/missingValues': 'd1ec5cfa27',
        'utils/mxSvgCanvasEmptyImageFix': 'a29952b6ef',
        'utils/networkDataPreparation': '6ae1633ef5',
        'utils/networkPreparation': '35fd2bb5b5',
        'utils/openDssElements': '1ae8bfc7d3',
        'utils/openDssOnly': '6f166bbb68',
        'utils/opfCostCurrency': '4b987f56a3',
        'utils/pageVisibilityManager': 'dcde982567',
        'utils/pandapowerLineIndex': 'ab96a31294',
        'utils/parkControllerCollect': '7d88c08193',
        'utils/performanceMonitor': 'e40e4d3839',
        'utils/performanceTracker': 'a0878deb89',
        'utils/performanceUtils': 'bb1336c2fa',
        'utils/pqLineCurrent': '523f7c3517',
        'utils/pqOverloadCheck': 'd863f5c44c',
        'utils/qCapabilityVoltageDependent': '012c8ab2db',
        'utils/scFaultBuses': '7677b8ef3c',
        'utils/shortCircuitDiagramColour': 'cecddcfae0',
        'utils/simulationProgressOverlay': '0dd7d29706',
        'utils/singlePhasePandapowerGuard': '396900749b',
        'utils/snapshotStore': '3451b31487',
        'utils/stencilScriptLoader': '7c990cf23e',
        'utils/storageQCapability': '4abc65a24f',
        'utils/studySettingsMemory': '57103737b9',
        'utils/styledAlert': 'e68663084e',
        'utils/tabKeyboard': '96e7c9d84e',
        'utils/timeSeriesProfiles': '27917e95cc',
        'utils/transformerDatasheetChecker': '17e4ae2e85',
        'utils/transformerDatasheetParser': '0ebf7f0011',
        'utils/transformerTerminalLabels': 'd56dd34130',
        'utils/transformerVectorGroupSymbol': 'a46267a7c6',
        'utils/twoTerminals': '8f1994c54d',
        'utils/vectorDrawing': 'ecaa69fcf6',
        'utils/voltageLevelsInput': '9f42f4e965',
        'utils/warmLoadFlow': '43baaa0f12',
        'utils/windTurbineControllerApply': 'de28542a0c',
        'utils/xlsxWriter': 'ef7f379497',
        'voltageStability': '4f628bbc3d',
        'vscDialog': 'c8622884d2',
        'wardDialog': '5cbbaa8566',
        'weakGridConnection': '2965ee4f2e',
        'windTurbineDialog': '959a033561',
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

