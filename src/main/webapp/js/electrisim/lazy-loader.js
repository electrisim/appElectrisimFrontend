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
        'Dialog': '2f2514cc9c',
        'LibraryDialogManager': '29ecab4294',
        'OpenDss1phDialogs': '5d38f302d8',
        'PVSystemDialog': '79858118e2',
        'SSCDialog': '8282b1ab0d',
        'SVCDialog': '4ac3a76fa0',
        'TCSCDialog': '2628fafffd',
        'aiAgent/agentLoop': '32eb1a89b2',
        'aiAgent/agentTools': '5567a0934b',
        'aiAgent/aiAgentPanel': '8b43a156d6',
        'aiAgent/elementCatalog': 'a0d347d8a5',
        'aiAgent/graphEditor': 'f958a5919b',
        'aiAgent/openaiClient': 'c63cfaf845',
        'applyElectrisimImportSidecar': '699b83ce36',
        'arcFlash': '247b36da6a',
        'asymmetricLoadDialog': '5140811724',
        'asymmetricStaticGeneratorDialog': '6d34096d6e',
        'auth-globals': 'e62233e486',
        'autoConnect/clickToAdd': '9ee03d673b',
        'autoConnect/copies': 'a3e7dc6352',
        'autoConnect/index': 'f210b55d16',
        'autoConnect/plans': '56cf8a9dc6',
        'autoConnect/rules': '181acf5847',
        'autoConnect/scene': 'aa51de7e15',
        'autoConnect/straightWires': 'cb3f84c3ff',
        'autoInitEdgeOverlays': '85b44a882d',
        'b2bVscDialog': 'ceef1f2973',
        'bessDispatchReversal': '7eccee1af3',
        'bessPlantBuilder': 'b09ddb682d',
        'bessPreliminaryDesign': 'c7e8fb25ea',
        'bessSizing': 'f4d2713c92',
        'boot/appLoader': '9854d69ca5',
        'boot/headScripts': '597d70d1de',
        'busDialog': '33b0f82d87',
        'cableAmpacity': '06d8152f62',
        'cableConstructionEditor': 'beb6cb0ecf',
        'cableLibrary': '4d76f68cd0',
        'capacitorDialog': '37266d0b74',
        'config/environment': 'd8318d17a9',
        'configureAttributes': '239aa91a51',
        'connectionHandler': '3e84da0f4b',
        'connectionLock': '463a88f9e8',
        'contingencyAnalysis': 'fb66e9cb90',
        'core': '4c2bee1c4f',
        'core-readable': '280b123b23',
        'core.min': '8d1ec7fe1b',
        'dataCenterLoadLoss': '2748fdefc9',
        'dataCenterSiteScreening': 'abfc170248',
        'dcBusDialog': '8ec5f4acf7',
        'dcLineDialog': 'cb52fe3a2c',
        'dgInterconnection': '9fb011551e',
        'dialogs/AnsiShortCircuitResultsDialog': '8e508a5301',
        'dialogs/ArcFlashDialog': '567e6458f1',
        'dialogs/ArcFlashResultsDialog': '5431069c5b',
        'dialogs/BessDispatchReversalDialog': '84880d91d5',
        'dialogs/BessDispatchReversalResultsDialog': '41ba7ec58e',
        'dialogs/BessPreliminaryDesignDialog': 'a4970a379a',
        'dialogs/BessPreliminaryDesignResultsDialog': '4162745cba',
        'dialogs/BessSizingDialog': 'e23a5f35cb',
        'dialogs/CableAmpacityDialog': 'a20a864ca2',
        'dialogs/CableAmpacityResultsDialog': '1c3c7eaa0c',
        'dialogs/CableDatasheetImportDialog': 'af1198758d',
        'dialogs/CapControlDialog': 'a0c0eccbeb',
        'dialogs/ComponentsDataDialog': '348047a86c',
        'dialogs/ContingencyDialog': '92470d09d9',
        'dialogs/ContingencyResultsDialog': 'a578fd920c',
        'dialogs/DataCenterLoadLossDialog': 'a4969b688d',
        'dialogs/DataCenterLoadLossResultsDialog': '75739de2f7',
        'dialogs/DataCenterSiteScreeningDialog': 'c70b4def74',
        'dialogs/DataCenterSiteScreeningResultsDialog': '752fd0f083',
        'dialogs/DgInterconnectionDialog': 'e044519e6f',
        'dialogs/DgInterconnectionResultsDialog': '177d5d127c',
        'dialogs/DiagnosticReportDialog': 'ece7351adc',
        'dialogs/EconomicAnalysisDialog': '45c1af220a',
        'dialogs/EconomicAnalysisResultsDialog': '7becf47cba',
        'dialogs/EditDataDialog': '5d91bbfd05',
        'dialogs/EigenvalueAnalysisDialog': '8e46a949e2',
        'dialogs/EigenvalueResultsDialog': '55e03d6b65',
        'dialogs/ExportAvailabilityDialog': 'c652413101',
        'dialogs/ExportAvailabilityResultsDialog': 'cc52dd6a06',
        'dialogs/GridCodePqDialog': 'de0a3833fe',
        'dialogs/GridCodePqResultsDialog': '26d4132336',
        'dialogs/GridCodeVqDialog': 'd0febcc614',
        'dialogs/GridCodeVqResultsDialog': '93db6fb6d8',
        'dialogs/GridFormingEmtDialog': 'f2c5d86113',
        'dialogs/GridFormingEmtResultsDialog': 'b15b3c07ed',
        'dialogs/GridFormingStatcomDialog': 'a33a03fea4',
        'dialogs/GridFormingStatcomResultsDialog': 'fde4b933b9',
        'dialogs/HarmonicAnalysisDialog': '6b3e365512',
        'dialogs/HarmonicAnalysisResultsDialog': '3621014131',
        'dialogs/HarmonicAssessmentDialog': 'a5bc234bbe',
        'dialogs/HarmonicAssessmentResultsDialog': '54a8690ec2',
        'dialogs/LoadFlowDialog': '896264b8dc',
        'dialogs/MapEditorDialog': '839a816e3e',
        'dialogs/MonteCarloResultsDialog': '69e7c454d1',
        'dialogs/MotorStartingDialog': '520b99a3c5',
        'dialogs/MotorStartingResultsDialog': '44f1349af5',
        'dialogs/OffshoreWindDesignDialog': '6dd5bf0466',
        'dialogs/OpenDSSLoadFlowDialog': 'cc436845a2',
        'dialogs/OptimalPowerFlowDialog': '61562ab81d',
        'dialogs/OptimalPowerFlowResultsDialog': 'bd746dff3f',
        'dialogs/ParkControllerDialog': '9aa3ee93f8',
        'dialogs/PlantSupervisoryControllerDialog': 'eac7ad5a1c',
        'dialogs/PoiFaultStudyResultsDialog': 'b3063d667e',
        'dialogs/PowerFactoryExportDialog': 'f65d6c6615',
        'dialogs/ProtectionCoordinationDialog': 'a481b831ae',
        'dialogs/ProtectionCoordinationResultsDialog': 'a6d49f9dfc',
        'dialogs/RPCDialog': '16181dcc60',
        'dialogs/RPCResultsDialog': 'f2b18997ab',
        'dialogs/RegControlDialog': '9451c8f555',
        'dialogs/ShortCircuitDialog': 'b14dcf1397',
        'dialogs/StorageControllerDialog': 'a2882fc274',
        'dialogs/TimeSeriesSimulationDialog': '97142e27f4',
        'dialogs/TimeSeriesSimulationResultsDialog': 'ff457f8f02',
        'dialogs/TransformerDatasheetImportDialog': 'd93d050b54',
        'dialogs/TransientStabilityDialog': '3182db139a',
        'dialogs/TransientStabilityResultsDialog': '7b77c951d6',
        'dialogs/VoltageStabilityDialog': 'b1979cedbf',
        'dialogs/VoltageStabilityRankingDialog': 'ddd46681ec',
        'dialogs/VoltageStabilityResultsDialog': 'd573349bea',
        'dialogs/WeakGridConnectionDialog': '197af6015f',
        'dialogs/WeakGridConnectionResultsDialog': '53e0dfcf63',
        'dialogs/WindTurbineControllerDialog': '26d1f5e1a1',
        'dialogs/WindTurbineDynamicControllerDialog': '8b8b4026e9',
        'dialogs/dialogInitializer': 'd110b87745',
        'economicAnalysis': 'bc8c9e8946',
        'editorExtensions': 'bcdcbd5ed5',
        'eigenvalueAnalysis': 'e4e32cbf14',
        'electricalSymbols': '9ee781dfca',
        'elementMenu/elementMenu': 'dd97b15a35',
        'elementMenu/entries': 'cfe51c4aa7',
        'elementPanel/changes': '9db7dba90a',
        'elementPanel/dashboardDock': '83d53c17d1',
        'elementPanel/elementPanel': '3f9a1d5f3d',
        'elementPanel/emptyPage': '03d8e9ea0a',
        'elementPanel/fields': '8dc6c71a59',
        'elementPanel/missing': '998160f329',
        'elementPanel/resultRows': '11ac6f419b',
        'elementPanel/summary': '8b080c6330',
        'ensureSubscriptionFunctions': '99777c1f1a',
        'exportAvailability': '8b446a4837',
        'exportAvailabilityMath': '00193793ea',
        'exportAvailabilityWorkbook': 'ac89daf03f',
        'extendedWardDialog': '283b216edc',
        'externalGridDialog': 'cf45793a18',
        'generatorDialog': '98719e7117',
        'gridCodePqAnalysis': '7490b3ed38',
        'gridCodeVqAnalysis': '9aa0b38ef6',
        'gridFormingEmt': 'ce1453ab93',
        'gridFormingStatcom': 'e2c7fa0cd4',
        'harmonicAssessment': 'ce114ce2a7',
        'impedanceDialog': 'f995d3fe19',
        'importFeederLayout': 'f84c374d54',
        'importRadialLayout': '151dfb5011',
        'index': '732a0618b9',
        'lineBaseDialog': '152cabde64',
        'lineDcDialog': 'c82700777f',
        'lineLibraryDialog': 'd739e1cd00',
        'loadDcDialog': '2c07fd2af4',
        'loadDialog': '7db388ea29',
        'loadFlow': '94f9ed9bb3',
        'loadflowOpenDss': '167a157fb9',
        'loginsubscription/auth-handler': '1e4f156b63',
        'loginsubscription/freeTier': 'd67732fb0e',
        'loginsubscription/maintenance-mode': '7aa1f890aa',
        'loginsubscription/newsletter': '457ea03e0f',
        'loginsubscription/stripe': '87b9a28054',
        'loginsubscription/stripe-subscription': '66a772409a',
        'loginsubscription/subscribeIntent': '60517b19b1',
        'map/ArrayCablePanel': '48fade67e4',
        'map/MapEditor': '4eb641c2a5',
        'map/arrayCables': '7768f04b10',
        'map/farmLayout': '7d09e2e87d',
        'map/mapDom': 'f81fa3089c',
        'map/mapInitializer': 'cf011a2c41',
        'map/mapToElectricalModel': '83b78844ef',
        'map/mapUtils': 'e206492a5f',
        'map/placeSearch': '462a49c076',
        'map/selectionPanel': '748d566c86',
        'map/sidebarResize': '56fec4072b',
        'measurementDialog': 'aa701e2111',
        'mobileNotice': '9b53772fbc',
        'motorDialog': '04265df7f4',
        'motorStarting': '756dd32e06',
        'navigatorMap': '6bb587843d',
        'offshoreWindDesign': '4587da35d4',
        'optimalPowerFlow': '8b4cf60dc0',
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
        'owfDesign/designToModel': '875621f4c4',
        'owfDesign/geoImport': 'e398bf17db',
        'owfDesign/publicAreas': '4da136a534',
        'owfDesign/publicAreasData': '63caee3f5c',
        'owfDesign/singleLine': '84291bbafb',
        'owfDesign/siteGuide': '11f9b754da',
        'owfDesign/turbineCapability': 'eb91032ca9',
        'owfDesign/wordReport': '9dd1230cce',
        'pages/auth-callback': '57280e775a',
        'pages/cancel': '00c47722e9',
        'pages/forgot-password': '22f816bafe',
        'pages/login': '907ce5bb2c',
        'pages/reset-password': 'e0c826afe6',
        'pages/subscription': '8c17276607',
        'pages/success': 'e5a13d24fe',
        'performance-metrics': '29e06c0fbd',
        'performance-optimizer': 'dd11c1beed',
        'powerFactoryExport': '77cd86dca9',
        'protectionCoordination': 'a50abef57a',
        'resizableDialogs': '32679fc7a9',
        'results/engineeringReport': '6cc45a7df6',
        'results/faultCurrentWaveform': 'defa0dd2cf',
        'results/flowDirectionVisualization': '31219654ab',
        'results/lineCurrentCharacteristic': '82b572f191',
        'results/loadFlowAnimation': '6ac1497a86',
        'results/loadFlowColouring': '8007ab2e0b',
        'results/networkHealthDashboard': '3d11a74548',
        'results/resultAge': '69806b3bec',
        'results/resultBoxes': 'c02142609c',
        'results/resultFigures': 'a4a110ce95',
        'results/resultLayout': '9ded2cd127',
        'results/scenarioCompare': '108c2e0314',
        'results/timeSeriesPlayback': '278177d205',
        'rpcAnalysis': '5cdfe62008',
        'safe-performance-optimizer': 'fe0bcd0e49',
        'shortCircuit': '2c7462157a',
        'shuntReactorDialog': '94b7ae83ab',
        'simulateOtherFeatureRequest': '718f13c7c9',
        'sourceDcDialog': '9e027f1b5d',
        'staticGeneratorDialog': '81c0ba3b97',
        'storageDialog': '277f8c7fde',
        'supportingFunctions': 'dc6e23297d',
        'sw-register': '41b67bdc1e',
        'switchDialog': 'dbdc8c4392',
        'templateGallery': '1b671cfb60',
        'third-party-optimizer': '5931c7a3a2',
        'threeWindingTransformerBaseDialog': '025bf04289',
        'threeWindingTransformerLibraryDialog': 'd0283606d3',
        'timeSeriesSimulation': 'ae588ba109',
        'transformerBaseDialog': 'bb91d90258',
        'transformerLibraryDialog': '0177a198d9',
        'transientStability': '155a04f870',
        'utils/applyLoadFlowResults': '1f37fd0d3f',
        'utils/attributeUtils': '7e12db0907',
        'utils/autoInitOptimizers': '675eaccc9a',
        'utils/batchDOM': '2a6b81210e',
        'utils/bessPreliminarySldResults': '2fe1e5c5cf',
        'utils/cableDatasheetChecker': '6538356454',
        'utils/cableDatasheetParser': '7b2e684583',
        'utils/calculationErrorHighlight': '8629336e0c',
        'utils/cellUtils': 'd7433109b7',
        'utils/claudeApi': '622dc66dd0',
        'utils/compactForms': '6f2096a74c',
        'utils/componentTypes': 'bc540b18b0',
        'utils/componentsDataColumnEditors': '36b9629ff0',
        'utils/confirmDialog': 'b3c99a192b',
        'utils/connectionRules': '1e1bc3e602',
        'utils/devLog': 'd72973e05e',
        'utils/diagnosticElementResolve': 'fd2fb03cd0',
        'utils/diagramColours': 'a7fec07327',
        'utils/dialogBracketGroup': '6393ad5de0',
        'utils/dialogHelper': '282d5a1dc5',
        'utils/dialogStyles': '32279381c1',
        'utils/docxWriter': '3de1258aba',
        'utils/domCache': '4f00b64461',
        'utils/drawingFrame': 'f75265a2b8',
        'utils/drawioGlobalsBridge': '27aa0a13a0',
        'utils/economicTabHelper': 'a1fd8841d0',
        'utils/elementTooltip': 'e21821b799',
        'utils/engineCompatibility': 'a04164bb2b',
        'utils/faultLocationMarkers': '621bd34936',
        'utils/gridInitializer': '2c349e24f1',
        'utils/gridUtils': '6c3ab719e9',
        'utils/harmonicAssessmentCharts': '19cebd127f',
        'utils/harmonicLimits': 'b082b410ea',
        'utils/harmonicOperatingPoint': '9c169b00df',
        'utils/harmonicSpectrumChart': 'e8c368e7bd',
        'utils/harmonicSpectrumToggleUi': '47862226c8',
        'utils/htmlEscape': '82651b2fd5',
        'utils/inServiceCellStyle': '594274239c',
        'utils/labelSizes': '5fb10b1b2e',
        'utils/loadHarmonicSpectrumTriStateUi': '42f48fb46e',
        'utils/machineQCapabilityPreview': '526e2861e9',
        'utils/mxSvgCanvasEmptyImageFix': 'a29952b6ef',
        'utils/nameplates': '36ea8937c1',
        'utils/networkCells': '26063fe5fe',
        'utils/networkDataPreparation': 'e98289cfe5',
        'utils/networkPreparation': '35fd2bb5b5',
        'utils/opfCostCurrency': '4b987f56a3',
        'utils/pageVisibilityManager': 'dcde982567',
        'utils/pandapowerLineIndex': 'db01e35fb2',
        'utils/parkControllerCollect': '7d88c08193',
        'utils/performanceMonitor': 'e40e4d3839',
        'utils/performanceTracker': 'a0878deb89',
        'utils/performanceUtils': 'bb1336c2fa',
        'utils/pqLineCurrent': '523f7c3517',
        'utils/pqOverloadCheck': 'd863f5c44c',
        'utils/qCapabilityVoltageDependent': '012c8ab2db',
        'utils/scFaultBuses': '66e4931bba',
        'utils/selectionLook': '8cf28bae75',
        'utils/shortCircuitDiagramColour': 'b3e149a154',
        'utils/simulationProgressOverlay': '1620d31d2c',
        'utils/singlePhasePandapowerGuard': '43f9a7a4f3',
        'utils/snapshotStore': '3451b31487',
        'utils/stencilScriptLoader': '7c990cf23e',
        'utils/storageQCapability': '767d7eaf8c',
        'utils/studyColours': '4643376743',
        'utils/studySettingsMemory': 'e7fc0836a3',
        'utils/styledAlert': 'd57fcb94dd',
        'utils/supply': '160f2b9d6e',
        'utils/symbolImage': '9e718c9c3c',
        'utils/timeSeriesProfiles': 'f87150760c',
        'utils/transformerDatasheetChecker': '17e4ae2e85',
        'utils/transformerDatasheetParser': '0ebf7f0011',
        'utils/transformerTerminalLabels': '663867eab4',
        'utils/transformerVectorGroupSymbol': '17cc49f433',
        'utils/vectorDrawing': 'ecaa69fcf6',
        'utils/voltageFill': '69b77d3462',
        'utils/voltageLevels': 'a25dcbf8f5',
        'utils/voltageLevelsInput': '9f42f4e965',
        'utils/warmLoadFlow': '43baaa0f12',
        'utils/windTurbineControllerApply': 'c32c7baa3c',
        'utils/xlsxWriter': 'ef7f379497',
        'voltageStability': '862c390090',
        'vscDialog': '778419359a',
        'wardDialog': '7f54990c3a',
        'weakGridConnection': '06203fe092',
        'windTurbineDialog': '21ba4d9c7e',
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

