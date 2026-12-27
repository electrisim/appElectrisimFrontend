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
        'Dialog': '5039510947',
        'LibraryDialogManager': 'e2a902446b',
        'OpenDss1phDialogs': '1cc0cba667',
        'PVSystemDialog': 'fd369936c1',
        'SSCDialog': 'fdf889aa36',
        'SVCDialog': 'cc2ee0ef05',
        'TCSCDialog': '7fb63f2dbd',
        'aiAgent/agentLoop': '79755df349',
        'aiAgent/agentTools': '84f6b0be07',
        'aiAgent/aiAgentPanel': 'f1cff99f15',
        'aiAgent/elementCatalog': 'c87bd080ad',
        'aiAgent/graphEditor': 'f64b1a18ca',
        'aiAgent/openaiClient': 'c63cfaf845',
        'applyElectrisimImportSidecar': '1a375fe6e1',
        'arcFlash': '70b8dd574c',
        'asymmetricLoadDialog': 'a27c6a5f36',
        'asymmetricStaticGeneratorDialog': '7edeea9d12',
        'auth-globals': 'e62233e486',
        'autoInitEdgeOverlays': '85b44a882d',
        'b2bVscDialog': 'bead12b117',
        'bessDispatchReversal': '00def0cae0',
        'bessPlantBuilder': '903156d8a9',
        'bessPreliminaryDesign': 'c6f992f868',
        'bessSizing': 'fee72aac3e',
        'boot/appLoader': '13131508bd',
        'boot/headScripts': '19f6ac3a60',
        'browserFiles': 'fb20c5e21a',
        'busDialog': '63cc39e130',
        'cableAmpacity': '5b0861b7c1',
        'cableConstructionEditor': 'beb6cb0ecf',
        'cableLibrary': '4d76f68cd0',
        'capacitorDialog': '7e832bfc9d',
        'config/environment': 'd8318d17a9',
        'configureAttributes': '084bbcda00',
        'connectionHandler': '3e84da0f4b',
        'connectionLock': '86703fd2c2',
        'contingencyAnalysis': 'a88df24165',
        'core': '4c2bee1c4f',
        'core-readable': '280b123b23',
        'core.min': '8d1ec7fe1b',
        'dataCenterLoadLoss': 'd2cc3c7e36',
        'dataCenterSiteScreening': '9b4dce1c78',
        'dcBusDialog': '35523c4ab5',
        'dcLineDialog': 'b00b7456f0',
        'dgInterconnection': '40d3a6df95',
        'dialogs/AnsiShortCircuitResultsDialog': '49e90313e5',
        'dialogs/ArcFlashDialog': '0f9eb63f5e',
        'dialogs/ArcFlashResultsDialog': 'e6bb22f9b9',
        'dialogs/BessDispatchReversalDialog': '4efa3a7be1',
        'dialogs/BessDispatchReversalResultsDialog': '5a20be7978',
        'dialogs/BessPreliminaryDesignDialog': 'c46b7b184b',
        'dialogs/BessPreliminaryDesignResultsDialog': '91f32f7210',
        'dialogs/BessSizingDialog': '6f02fef9af',
        'dialogs/CableAmpacityDialog': 'd78b63e8f1',
        'dialogs/CableAmpacityResultsDialog': 'd7c0ef2b33',
        'dialogs/CableDatasheetImportDialog': 'd0a09affe8',
        'dialogs/CapControlDialog': 'ff3e59a46c',
        'dialogs/ComponentsDataDialog': '30f8747de9',
        'dialogs/ContingencyDialog': '52e628feab',
        'dialogs/ContingencyResultsDialog': '13e285f973',
        'dialogs/DataCenterLoadLossDialog': '510b1eefa6',
        'dialogs/DataCenterLoadLossResultsDialog': '62e33d3d14',
        'dialogs/DataCenterSiteScreeningDialog': '400e2785e3',
        'dialogs/DataCenterSiteScreeningResultsDialog': '9b94c6eeac',
        'dialogs/DgInterconnectionDialog': '977e5c5146',
        'dialogs/DgInterconnectionResultsDialog': '11b3148690',
        'dialogs/DiagnosticReportDialog': 'f440f2ca40',
        'dialogs/EconomicAnalysisDialog': '43f113ca74',
        'dialogs/EconomicAnalysisResultsDialog': 'cc1b45b963',
        'dialogs/EditDataDialog': '95111d59e4',
        'dialogs/EigenvalueAnalysisDialog': '1737426005',
        'dialogs/EigenvalueResultsDialog': '8ad9efb8db',
        'dialogs/ExportAvailabilityDialog': '230eaa0943',
        'dialogs/ExportAvailabilityResultsDialog': '0e1643d65a',
        'dialogs/GridCodePqDialog': 'f7be8ffe93',
        'dialogs/GridCodePqResultsDialog': '60be2f9a06',
        'dialogs/GridCodeVqDialog': '723088da78',
        'dialogs/GridCodeVqResultsDialog': '5c24db2cb4',
        'dialogs/GridFormingEmtDialog': '916bcc3e77',
        'dialogs/GridFormingEmtResultsDialog': '742f76d148',
        'dialogs/GridFormingStatcomDialog': '521dbe9d65',
        'dialogs/GridFormingStatcomResultsDialog': '05f2c71f2d',
        'dialogs/HarmonicAnalysisDialog': '5c012ae8f0',
        'dialogs/HarmonicAnalysisResultsDialog': '6240bee38c',
        'dialogs/HarmonicAssessmentDialog': '73488793e9',
        'dialogs/HarmonicAssessmentResultsDialog': '0d8084af2f',
        'dialogs/LoadFlowDialog': '028521dd8d',
        'dialogs/MapEditorDialog': '7017f58cfc',
        'dialogs/MonteCarloResultsDialog': '0389271f95',
        'dialogs/MotorStartingDialog': '86875ae115',
        'dialogs/MotorStartingResultsDialog': '21b5cef6f3',
        'dialogs/OffshoreWindDesignDialog': '31001d19a2',
        'dialogs/OpenDSSLoadFlowDialog': 'a89b9b6688',
        'dialogs/OptimalPowerFlowDialog': 'bcc2199516',
        'dialogs/OptimalPowerFlowResultsDialog': 'da516e798a',
        'dialogs/ParkControllerDialog': 'a6d114c7a5',
        'dialogs/PlantSupervisoryControllerDialog': '5517227982',
        'dialogs/PoiFaultStudyResultsDialog': 'beba4b26e8',
        'dialogs/PowerFactoryExportDialog': 'fb5747b9d7',
        'dialogs/ProtectionCoordinationDialog': '3d4a1e5466',
        'dialogs/ProtectionCoordinationResultsDialog': 'adfdeb9f35',
        'dialogs/RPCDialog': 'e9938fe4d7',
        'dialogs/RPCResultsDialog': '3cc296b175',
        'dialogs/RegControlDialog': '168b3c7a2c',
        'dialogs/ShortCircuitDialog': '9af86f38aa',
        'dialogs/StorageControllerDialog': 'ad8cfbe1b6',
        'dialogs/TimeSeriesSimulationDialog': '70a9394ad8',
        'dialogs/TimeSeriesSimulationResultsDialog': '9f7ae1a64f',
        'dialogs/TransformerDatasheetImportDialog': '68b087bcd1',
        'dialogs/TransientStabilityDialog': 'b3fec4652b',
        'dialogs/TransientStabilityResultsDialog': 'a5fa8e6431',
        'dialogs/VoltageStabilityDialog': '32163f1ab7',
        'dialogs/VoltageStabilityRankingDialog': 'fb443d98df',
        'dialogs/VoltageStabilityResultsDialog': '240e6996bb',
        'dialogs/WeakGridConnectionDialog': 'b436e3d11d',
        'dialogs/WeakGridConnectionResultsDialog': 'b0543159d8',
        'dialogs/WindTurbineControllerDialog': 'df42531603',
        'dialogs/WindTurbineDynamicControllerDialog': '689bb6e62a',
        'dialogs/dialogInitializer': '6533f5a249',
        'dialogs/openDssControlDialog': '7f47914912',
        'economicAnalysis': '13d1d0c6c4',
        'editorExtensions': '726c9e10ac',
        'eigenvalueAnalysis': 'cef2f5acb0',
        'electricalSymbols': '929da86033',
        'elementDocking': '25100b661e',
        'emptySheetHint': '047f375ed2',
        'ensureSubscriptionFunctions': '99777c1f1a',
        'exportAvailability': 'fd4add0bb8',
        'exportAvailabilityMath': '00193793ea',
        'exportAvailabilityWorkbook': 'ac89daf03f',
        'extendedWardDialog': 'b070277b8c',
        'externalGridDialog': '8ab96bbe01',
        'generatorDialog': 'ea833ba1ff',
        'gridCodePqAnalysis': '96919d1c7e',
        'gridCodeVqAnalysis': '7d09517d9b',
        'gridFormingEmt': 'c415268815',
        'gridFormingStatcom': 'ce3d2b0be8',
        'harmonicAssessment': '37d93e5142',
        'impedanceDialog': '6a7b42bd32',
        'importLayoutDialog': '645214e7fb',
        'importRadialLayout': 'e98337c678',
        'index': '732a0618b9',
        'lineBaseDialog': '6f47c37fe3',
        'lineDcDialog': '66946ddff5',
        'lineLibraryDialog': 'd739e1cd00',
        'loadDcDialog': '1f4d610e09',
        'loadDialog': '78c33811a7',
        'loadFlow': '7b578ecc91',
        'loadflowOpenDss': '031302f7e2',
        'loginsubscription/auth-handler': '1e4f156b63',
        'loginsubscription/freeTier': 'd67732fb0e',
        'loginsubscription/maintenance-mode': '7aa1f890aa',
        'loginsubscription/newsletter': '457ea03e0f',
        'loginsubscription/stripe': '87b9a28054',
        'loginsubscription/stripe-subscription': '5f8028106b',
        'loginsubscription/subscribeIntent': '60517b19b1',
        'map/ArrayCablePanel': '315c0d02a3',
        'map/MapEditor': '86f9a1d124',
        'map/arrayCables': '7768f04b10',
        'map/farmLayout': '7d09e2e87d',
        'map/mapDom': 'f81fa3089c',
        'map/mapInitializer': 'd08768c0c6',
        'map/mapToElectricalModel': '95da1a1fb0',
        'map/mapUtils': 'e206492a5f',
        'map/placeSearch': '462a49c076',
        'map/selectionPanel': '748d566c86',
        'map/sidebarResize': '56fec4072b',
        'measurementDialog': 'fccbed2dbe',
        'menuSearch': 'dcfa615d7d',
        'missingValuesDialog': 'abab1407de',
        'mobileNotice': '9b53772fbc',
        'modelFiles': '85bbb1eabf',
        'motorDialog': '680c61eea5',
        'motorStarting': '7e4d6f8390',
        'navigatorMap': 'b97e478354',
        'networkLayout': 'c78d12497c',
        'offshoreWindDesign': '484e0dfac8',
        'optimalPowerFlow': '1291d7ee1f',
        'owfDesign/CableLoadingPanel': '685b3fb20a',
        'owfDesign/CableRoutesPanel': '13c8e3dc1e',
        'owfDesign/DesignProgress': 'fd74492eb7',
        'owfDesign/ExportCableCount': 'd22ec94e5d',
        'owfDesign/HarmonicDataPanel': '7236146df5',
        'owfDesign/PublicAreasPanel': 'd20c4b50a3',
        'owfDesign/RecalculatePanel': 'd3950a4569',
        'owfDesign/ReportPanel': '65c86ceb48',
        'owfDesign/ResultsPage': 'c66f3f78bd',
        'owfDesign/SingleLinePanel': 'c9cbe1a7e8',
        'owfDesign/cableRouteData': '4475cbd048',
        'owfDesign/cableRouting': '14f7eb328c',
        'owfDesign/designCharts': '5ed2b294a2',
        'owfDesign/designLayout': '60d581a50e',
        'owfDesign/designModel': '8ee7edbd6c',
        'owfDesign/designReport': '03b9adee51',
        'owfDesign/designToModel': '9d195a17ba',
        'owfDesign/geoImport': 'e398bf17db',
        'owfDesign/publicAreas': '4da136a534',
        'owfDesign/publicAreasData': '63caee3f5c',
        'owfDesign/singleLine': '3032469639',
        'owfDesign/siteGuide': '97a781cf30',
        'owfDesign/turbineCapability': 'be599c082a',
        'owfDesign/wordReport': '5d43d95d46',
        'pages/auth-callback': '57280e775a',
        'pages/cancel': '00c47722e9',
        'pages/forgot-password': '22f816bafe',
        'pages/login': 'd549870c62',
        'pages/reset-password': 'e0c826afe6',
        'pages/subscription': '16b5f2fe64',
        'pages/success': 'e5a13d24fe',
        'performance-metrics': '29e06c0fbd',
        'performance-optimizer': 'dd11c1beed',
        'powerFactoryExport': '478888e42f',
        'protectionCoordination': '421fb219e4',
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
        'rpcAnalysis': '239a5acd4f',
        'safe-performance-optimizer': 'ededd5aa02',
        'shortCircuit': '04e6c723e0',
        'shuntReactorDialog': '99501abe76',
        'sidebarInsert': '181a60f39d',
        'simulateOtherFeatureRequest': 'ce60705444',
        'singlePhaseImport': 'f59d0b174f',
        'sourceDcDialog': '46c45357a7',
        'startDialog': 'eaed0aba42',
        'staticGeneratorDialog': '958c8305ab',
        'storageDialog': '4378197d98',
        'studyNeeds': '08aadd48f1',
        'supportingFunctions': 'e22d58904a',
        'sw-register': '71898d9f04',
        'switchDialog': '62ec0ac8dc',
        'templateGallery': '9ea758563c',
        'third-party-optimizer': '5931c7a3a2',
        'threeWindingTransformerBaseDialog': 'cda3596501',
        'threeWindingTransformerLibraryDialog': 'd0283606d3',
        'timeSeriesSimulation': '9c71268a43',
        'transformerBaseDialog': '6d51ab6668',
        'transformerLibraryDialog': '0177a198d9',
        'transientStability': '8f3ff4dc16',
        'utils/applyLoadFlowResults': '73cdefe7b8',
        'utils/attributeUtils': '7e12db0907',
        'utils/autoInitOptimizers': '675eaccc9a',
        'utils/batchDOM': '2a6b81210e',
        'utils/bessPreliminarySldResults': '87a17fea9c',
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
        'utils/gridInitializer': '16c88eb9af',
        'utils/gridUtils': '6c3ab719e9',
        'utils/harmonicAssessmentCharts': '19cebd127f',
        'utils/harmonicLimits': 'b082b410ea',
        'utils/harmonicOperatingPoint': 'ab90b89031',
        'utils/harmonicSpectrumChart': 'e8c368e7bd',
        'utils/harmonicSpectrumToggleUi': '47862226c8',
        'utils/htmlEscape': '82651b2fd5',
        'utils/inServiceCellStyle': '594274239c',
        'utils/lazyLabelBounds': '80fbd35aec',
        'utils/loadHarmonicSpectrumTriStateUi': '42f48fb46e',
        'utils/machineQCapabilityPreview': 'b0d9f89346',
        'utils/missingValues': 'd1ec5cfa27',
        'utils/mxSvgCanvasEmptyImageFix': 'a29952b6ef',
        'utils/networkDataPreparation': '7ebbc2da1c',
        'utils/networkPreparation': '35fd2bb5b5',
        'utils/openDssElements': '15fdff7bbe',
        'utils/openDssOnly': '6f166bbb68',
        'utils/opfCostCurrency': '4b987f56a3',
        'utils/pageVisibilityManager': 'dcde982567',
        'utils/pandapowerLineIndex': 'c2ef78c47b',
        'utils/parkControllerCollect': '7d88c08193',
        'utils/performanceMonitor': 'e40e4d3839',
        'utils/performanceTracker': 'a0878deb89',
        'utils/performanceUtils': 'bb1336c2fa',
        'utils/pqLineCurrent': '523f7c3517',
        'utils/pqOverloadCheck': 'd863f5c44c',
        'utils/qCapabilityVoltageDependent': '012c8ab2db',
        'utils/scFaultBuses': 'd7e2f92c01',
        'utils/shortCircuitDiagramColour': 'cecddcfae0',
        'utils/simulationProgressOverlay': '0dd7d29706',
        'utils/singlePhasePandapowerGuard': '396900749b',
        'utils/snapshotStore': '3451b31487',
        'utils/stencilScriptLoader': '7c990cf23e',
        'utils/storageQCapability': 'fb6154cf79',
        'utils/studySettingsMemory': '4491328fa3',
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
        'utils/windTurbineControllerApply': 'd41471cc43',
        'utils/xlsxWriter': 'ef7f379497',
        'voltageStability': '81a3412a93',
        'vscDialog': '1729d891c1',
        'wardDialog': '341b2f0021',
        'weakGridConnection': '5706552882',
        'windTurbineDialog': 'ca53da882d',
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

