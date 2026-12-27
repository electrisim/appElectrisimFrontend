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
        'Dialog': '5d7f929e81',
        'LibraryDialogManager': '1900bff369',
        'OpenDss1phDialogs': 'fd20abdd7e',
        'PVSystemDialog': '96c23d75a1',
        'SSCDialog': '8a8b7fc775',
        'SVCDialog': '2321f4152a',
        'TCSCDialog': '6e699f35b7',
        'aiAgent/agentLoop': '32eb1a89b2',
        'aiAgent/agentTools': '5567a0934b',
        'aiAgent/aiAgentPanel': 'adffe5bfc7',
        'aiAgent/elementCatalog': 'a0d347d8a5',
        'aiAgent/graphEditor': '64b90aa576',
        'aiAgent/openaiClient': 'c63cfaf845',
        'applyElectrisimImportSidecar': '699b83ce36',
        'arcFlash': '48fb5eaf42',
        'arrange/arrange': '97467d4dbd',
        'arrange/groups': 'f4d5ef9022',
        'arrange/index': '2e775f5045',
        'arrange/notes': '9e638068fa',
        'arrange/readNetwork': '096da4ec45',
        'asymmetricLoadDialog': '3284fd4df3',
        'asymmetricStaticGeneratorDialog': '7b1332bbc9',
        'auth-globals': 'e62233e486',
        'autoConnect/clickToAdd': '9ee03d673b',
        'autoConnect/copies': 'a3e7dc6352',
        'autoConnect/index': 'f210b55d16',
        'autoConnect/plans': '56cf8a9dc6',
        'autoConnect/rules': '181acf5847',
        'autoConnect/scene': 'aa51de7e15',
        'autoConnect/straightWires': 'cb3f84c3ff',
        'autoInitEdgeOverlays': '85b44a882d',
        'b2bVscDialog': '81307f5b7a',
        'bessDispatchReversal': '458a1a8f08',
        'bessPlantBuilder': '2de7a4adea',
        'bessPreliminaryDesign': '0450d5fac2',
        'bessSizing': '15a9521044',
        'boot/appLoader': '57b2bd9608',
        'boot/headScripts': 'a89ab4f1f4',
        'busDialog': 'b3c04c88fc',
        'cableAmpacity': 'ceff465625',
        'cableConstructionEditor': 'beb6cb0ecf',
        'cableLibrary': '4d76f68cd0',
        'capacitorDialog': '945e1e68aa',
        'config/environment': 'd8318d17a9',
        'configureAttributes': '58bda1baae',
        'connectionHandler': '3e84da0f4b',
        'connectionLock': '8e4a4b0076',
        'contingencyAnalysis': 'b80c193aa7',
        'core': '4c2bee1c4f',
        'core-readable': '280b123b23',
        'core.min': '8d1ec7fe1b',
        'dataCenterLoadLoss': '21ffd80c5d',
        'dataCenterSiteScreening': 'f1beb828c8',
        'dcBusDialog': '46668827ff',
        'dcLineDialog': '8f7d5e115c',
        'dgInterconnection': 'b4eef27e97',
        'dialogs/AnsiShortCircuitResultsDialog': '17ad04ae31',
        'dialogs/ArcFlashDialog': '18b25ca366',
        'dialogs/ArcFlashResultsDialog': 'e39b2ba757',
        'dialogs/BessDispatchReversalDialog': '48fa34c2ac',
        'dialogs/BessDispatchReversalResultsDialog': '41ba7ec58e',
        'dialogs/BessPreliminaryDesignDialog': '78690b96a3',
        'dialogs/BessPreliminaryDesignResultsDialog': 'a8ca0c210c',
        'dialogs/BessSizingDialog': '1d51d5a14e',
        'dialogs/CableAmpacityDialog': '8e3ab935d5',
        'dialogs/CableAmpacityResultsDialog': '582877fd6f',
        'dialogs/CableDatasheetImportDialog': 'af1198758d',
        'dialogs/CapControlDialog': '1d63e358b1',
        'dialogs/ComponentsDataDialog': '2162ea79cc',
        'dialogs/ContingencyDialog': '67c9914369',
        'dialogs/ContingencyResultsDialog': 'a060d81038',
        'dialogs/DataCenterLoadLossDialog': '4c67750bb8',
        'dialogs/DataCenterLoadLossResultsDialog': '48b9ce1ba2',
        'dialogs/DataCenterSiteScreeningDialog': 'b74bd449b5',
        'dialogs/DataCenterSiteScreeningResultsDialog': 'f8e478e5ce',
        'dialogs/DgInterconnectionDialog': '56d1fe2b6d',
        'dialogs/DgInterconnectionResultsDialog': '177d5d127c',
        'dialogs/DiagnosticReportDialog': '458dfc8fd0',
        'dialogs/EconomicAnalysisDialog': '598d59b8f6',
        'dialogs/EconomicAnalysisResultsDialog': 'a8634ba0b5',
        'dialogs/EditDataDialog': 'f08f799b10',
        'dialogs/EigenvalueAnalysisDialog': '814f9165ce',
        'dialogs/EigenvalueResultsDialog': '9481489f92',
        'dialogs/ExportAvailabilityDialog': '804f9be3b1',
        'dialogs/ExportAvailabilityResultsDialog': 'a25753e76c',
        'dialogs/GridCodePqDialog': '86a0848c69',
        'dialogs/GridCodePqResultsDialog': '72d096e4eb',
        'dialogs/GridCodeVqDialog': 'b265f8119a',
        'dialogs/GridCodeVqResultsDialog': '5a3b9a831e',
        'dialogs/GridFormingEmtDialog': 'd0879f63d7',
        'dialogs/GridFormingEmtResultsDialog': '21363f4024',
        'dialogs/GridFormingStatcomDialog': '8162acb951',
        'dialogs/GridFormingStatcomResultsDialog': '74237d759f',
        'dialogs/HarmonicAnalysisDialog': '1b0a1aa317',
        'dialogs/HarmonicAnalysisResultsDialog': '2b09320ff3',
        'dialogs/HarmonicAssessmentDialog': '06925d8be9',
        'dialogs/HarmonicAssessmentResultsDialog': '57b1b1ad38',
        'dialogs/LoadFlowDialog': 'c796f5e691',
        'dialogs/MapEditorDialog': 'f5b47e9935',
        'dialogs/MonteCarloResultsDialog': 'ca6dc38566',
        'dialogs/MotorStartingDialog': '1f6001a2e2',
        'dialogs/MotorStartingResultsDialog': '44f1349af5',
        'dialogs/OffshoreWindDesignDialog': 'b4c1b34e1a',
        'dialogs/OpenDSSLoadFlowDialog': 'da2fb69cf0',
        'dialogs/OptimalPowerFlowDialog': 'ae41cfb566',
        'dialogs/OptimalPowerFlowResultsDialog': '4f314b8b4c',
        'dialogs/ParkControllerDialog': '6d234359a1',
        'dialogs/PlantSupervisoryControllerDialog': '0b9b7f6a3a',
        'dialogs/PoiFaultStudyResultsDialog': 'f2d60421b1',
        'dialogs/PowerFactoryExportDialog': 'ad0cfc4b38',
        'dialogs/ProtectionCoordinationDialog': 'c53d28b1d1',
        'dialogs/ProtectionCoordinationResultsDialog': '248f5072d4',
        'dialogs/RPCDialog': 'c91b124ecb',
        'dialogs/RPCResultsDialog': '29d5c52ee1',
        'dialogs/RegControlDialog': '547e7e9eac',
        'dialogs/ShortCircuitDialog': 'f292971bcf',
        'dialogs/StorageControllerDialog': 'f0b96b61b6',
        'dialogs/TimeSeriesSimulationDialog': '6f9ddde6a3',
        'dialogs/TimeSeriesSimulationResultsDialog': 'b384a5ec20',
        'dialogs/TransformerDatasheetImportDialog': 'd93d050b54',
        'dialogs/TransientStabilityDialog': '5001802c65',
        'dialogs/TransientStabilityResultsDialog': '9e05670ab2',
        'dialogs/VoltageStabilityDialog': '6f6e018ebc',
        'dialogs/VoltageStabilityRankingDialog': 'a9ac47f10e',
        'dialogs/VoltageStabilityResultsDialog': 'ec9989df1e',
        'dialogs/WeakGridConnectionDialog': '060acbc0f2',
        'dialogs/WeakGridConnectionResultsDialog': 'c909db0c86',
        'dialogs/WindTurbineControllerDialog': 'a1742e789d',
        'dialogs/WindTurbineDynamicControllerDialog': 'e49d7fda0f',
        'dialogs/dialogInitializer': '7dc0cb9ccd',
        'economicAnalysis': '7bb89be140',
        'editorExtensions': 'cbda752bb8',
        'eigenvalueAnalysis': '43e4512553',
        'electricalSymbols': '9ee781dfca',
        'elementMenu/elementMenu': 'ae6aca487c',
        'elementMenu/entries': '389e7be7c7',
        'elementPanel/changes': '9db7dba90a',
        'elementPanel/columnTitles': '2648f44189',
        'elementPanel/dashboardDock': '83d53c17d1',
        'elementPanel/elementPanel': '86f63e99fd',
        'elementPanel/emptyPage': '03d8e9ea0a',
        'elementPanel/fields': '8dc6c71a59',
        'elementPanel/find': '6fc445f212',
        'elementPanel/missing': '998160f329',
        'elementPanel/obstacles': 'f654a16602',
        'elementPanel/resultRows': '11ac6f419b',
        'elementPanel/summary': '8b080c6330',
        'ensureSubscriptionFunctions': '99777c1f1a',
        'exportAvailability': 'db9749b5d0',
        'exportAvailabilityMath': '00193793ea',
        'exportAvailabilityWorkbook': 'ac89daf03f',
        'extendedWardDialog': '39f124d963',
        'externalGridDialog': '348ea2bac0',
        'generatorDialog': 'e092c8201c',
        'gridCodePqAnalysis': '73184df5a2',
        'gridCodeVqAnalysis': '55c71dfbdf',
        'gridFormingEmt': 'd0162d620d',
        'gridFormingStatcom': '9eb33f76bb',
        'harmonicAssessment': '3b2c94f9b0',
        'impedanceDialog': 'ed862d9ce3',
        'importFeederLayout': 'a731e5503d',
        'importRadialLayout': '151dfb5011',
        'index': '732a0618b9',
        'lineBaseDialog': '75712569bb',
        'lineDcDialog': 'f7b342724d',
        'lineLibraryDialog': 'd739e1cd00',
        'loadDcDialog': '8e8c40b1ac',
        'loadDialog': 'e790770ecb',
        'loadFlow': 'c76a83f2c7',
        'loadflowOpenDss': '4c4879c4db',
        'loginsubscription/auth-handler': '1e4f156b63',
        'loginsubscription/freeTier': 'd67732fb0e',
        'loginsubscription/maintenance-mode': '7aa1f890aa',
        'loginsubscription/newsletter': '457ea03e0f',
        'loginsubscription/stripe': '87b9a28054',
        'loginsubscription/stripe-subscription': '10e0bea7f9',
        'loginsubscription/subscribeIntent': '60517b19b1',
        'map/ArrayCablePanel': '898354cd52',
        'map/MapEditor': '4eb641c2a5',
        'map/arrayCables': '7768f04b10',
        'map/farmLayout': '7d09e2e87d',
        'map/mapDom': 'f81fa3089c',
        'map/mapInitializer': '1e75c20059',
        'map/mapToElectricalModel': '4df1d55e0b',
        'map/mapUtils': 'e206492a5f',
        'map/placeSearch': '462a49c076',
        'map/selectionPanel': '748d566c86',
        'map/sidebarResize': '56fec4072b',
        'measurementDialog': '1612ac3d49',
        'mobileNotice': '9b53772fbc',
        'motorDialog': 'dc8a27be40',
        'motorStarting': 'b0a90c3883',
        'navigatorMap': '23abb7a239',
        'offshoreWindDesign': 'c495fb15df',
        'optimalPowerFlow': '5421f0c457',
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
        'owfDesign/designToModel': 'e88226f623',
        'owfDesign/geoImport': 'e398bf17db',
        'owfDesign/publicAreas': '4da136a534',
        'owfDesign/publicAreasData': '63caee3f5c',
        'owfDesign/singleLine': '84291bbafb',
        'owfDesign/siteGuide': '11f9b754da',
        'owfDesign/turbineCapability': '2790d1793a',
        'owfDesign/wordReport': '9dd1230cce',
        'pages/auth-callback': '57280e775a',
        'pages/cancel': '00c47722e9',
        'pages/forgot-password': '22f816bafe',
        'pages/login': 'fd0e2aa624',
        'pages/reset-password': 'e0c826afe6',
        'pages/subscription': 'a8791e9caf',
        'pages/success': 'e5a13d24fe',
        'performance-metrics': '29e06c0fbd',
        'performance-optimizer': 'dd11c1beed',
        'powerFactoryExport': '7b4ceace38',
        'print/drawings': '705116e320',
        'print/picture': '3fae96efb5',
        'print/printWindow': '188d388558',
        'print/sheet': 'f422c79d42',
        'protectionCoordination': 'aa3419411f',
        'resizableDialogs': '8b800ebb4d',
        'results/engineeringReport': '17e8be5b31',
        'results/faultCurrentWaveform': 'defa0dd2cf',
        'results/flowArrows': '63eb29b866',
        'results/flowDirectionVisualization': '3768339ff4',
        'results/lineCurrentCharacteristic': '82b572f191',
        'results/loadFlowAnimation': 'c0a81477e6',
        'results/loadFlowColouring': '3773e46e00',
        'results/networkHealthDashboard': '5b52863a14',
        'results/resultAge': '06b8c6e2bc',
        'results/resultBoxes': '41bc5d11d1',
        'results/resultFigures': '6e869c75a9',
        'results/resultLayout': '9ded2cd127',
        'results/resultTableData': '643be3b251',
        'results/resultTables': 'f83683bddd',
        'results/resultUndo': '383a392726',
        'results/scenarioCompare': 'b8939dbecc',
        'results/timeSeriesPlayback': '7af49811cf',
        'rpcAnalysis': 'e3dff4cb74',
        'safe-performance-optimizer': 'fe0bcd0e49',
        'shortCircuit': '3687fdfd43',
        'shuntReactorDialog': '0ae4ac776c',
        'simulateOtherFeatureRequest': 'bef41b5e4e',
        'sourceDcDialog': 'c83945b80b',
        'startWindow/startWindow': '518d568fe7',
        'staticGeneratorDialog': 'e088e86ae9',
        'statusBar/statusBar': '543bb42989',
        'storageDialog': '546377381c',
        'supportingFunctions': '66dd7a6b13',
        'sw-register': 'd8708f1e23',
        'switchDialog': '62812f5a0c',
        'templateGallery': 'b62c2ba412',
        'third-party-optimizer': '5931c7a3a2',
        'threeWindingTransformerBaseDialog': '22f4ef5e48',
        'threeWindingTransformerLibraryDialog': 'd0283606d3',
        'timeSeriesSimulation': '6ae64f0e44',
        'transformerBaseDialog': '5676e1e63a',
        'transformerLibraryDialog': '0177a198d9',
        'transientStability': 'ae6eeb64d0',
        'utils/applyLoadFlowResults': 'da1473a6a3',
        'utils/attributeUtils': '7e12db0907',
        'utils/autoInitOptimizers': '675eaccc9a',
        'utils/batchDOM': '2a6b81210e',
        'utils/bessPreliminarySldResults': 'd278acdc50',
        'utils/cableDatasheetChecker': '6538356454',
        'utils/cableDatasheetParser': '7b2e684583',
        'utils/calculationErrorHighlight': '8629336e0c',
        'utils/cellUtils': 'd7433109b7',
        'utils/claudeApi': '622dc66dd0',
        'utils/compactForms': '4c35e01bfd',
        'utils/componentTypes': 'bc540b18b0',
        'utils/componentsDataColumnEditors': '36b9629ff0',
        'utils/confirmDialog': '97d90648d0',
        'utils/connectionRules': '1e1bc3e602',
        'utils/darkDiagram': '0b18a19982',
        'utils/devLog': 'd72973e05e',
        'utils/diagnosticElementResolve': 'fd2fb03cd0',
        'utils/diagramColours': 'a9c30be429',
        'utils/dialogBracketGroup': '6393ad5de0',
        'utils/dialogHelper': '16e884a399',
        'utils/dialogStyles': 'd9d56a8636',
        'utils/docxWriter': '3de1258aba',
        'utils/domCache': '4f00b64461',
        'utils/drawingFrame': '17c684fb8b',
        'utils/drawioGlobalsBridge': '27aa0a13a0',
        'utils/economicTabHelper': 'a1fd8841d0',
        'utils/elementTooltip': '95fd155892',
        'utils/engineCompatibility': 'a04164bb2b',
        'utils/faultLocationMarkers': '54b6cb7877',
        'utils/gridInitializer': '19dd6073db',
        'utils/gridUtils': '6c3ab719e9',
        'utils/harmonicAssessmentCharts': '19cebd127f',
        'utils/harmonicLimits': 'b082b410ea',
        'utils/harmonicOperatingPoint': 'a72499b942',
        'utils/harmonicSpectrumChart': 'e8c368e7bd',
        'utils/harmonicSpectrumToggleUi': '47862226c8',
        'utils/htmlEscape': '82651b2fd5',
        'utils/inServiceCellStyle': '594274239c',
        'utils/labelSizes': '3578c6e0aa',
        'utils/loadHarmonicSpectrumTriStateUi': '42f48fb46e',
        'utils/machineQCapabilityPreview': '5da7aaf812',
        'utils/mxSvgCanvasEmptyImageFix': 'a29952b6ef',
        'utils/nameplates': '36ea8937c1',
        'utils/networkCells': '26063fe5fe',
        'utils/networkDataPreparation': '80a0fe6106',
        'utils/networkPreparation': '35fd2bb5b5',
        'utils/opfCostCurrency': '4b987f56a3',
        'utils/pageVisibilityManager': 'dcde982567',
        'utils/pandapowerLineIndex': 'd84b81d667',
        'utils/parkControllerCollect': '7d88c08193',
        'utils/performanceMonitor': 'e40e4d3839',
        'utils/performanceTracker': 'a0878deb89',
        'utils/performanceUtils': 'bb1336c2fa',
        'utils/pqLineCurrent': '523f7c3517',
        'utils/pqOverloadCheck': 'd863f5c44c',
        'utils/qCapabilityVoltageDependent': '012c8ab2db',
        'utils/readableInk': '8577853697',
        'utils/scFaultBuses': '3622028bb2',
        'utils/selectionLook': '8cf28bae75',
        'utils/shortCircuitDiagramColour': 'c3565ee70a',
        'utils/simulationProgressOverlay': 'c920c74a72',
        'utils/singlePhasePandapowerGuard': 'c8d2e8f382',
        'utils/snapshotStore': '3451b31487',
        'utils/stencilScriptLoader': '7c990cf23e',
        'utils/storageQCapability': 'c9084a43ac',
        'utils/studyCheck': '91c9a4a08e',
        'utils/studyColours': '8c748c23c0',
        'utils/studyForms': '79e5ac4282',
        'utils/studySettingsMemory': 'e7fc0836a3',
        'utils/styledAlert': 'd57fcb94dd',
        'utils/supply': '160f2b9d6e',
        'utils/symbolImage': '9e718c9c3c',
        'utils/timeSeriesProfiles': 'f87150760c',
        'utils/transformerDatasheetChecker': '17e4ae2e85',
        'utils/transformerDatasheetParser': '0ebf7f0011',
        'utils/transformerTerminalLabels': '40ce01759f',
        'utils/transformerVectorGroupSymbol': '17cc49f433',
        'utils/unitNames': '88e16ee453',
        'utils/vectorDrawing': 'ecaa69fcf6',
        'utils/voltageFill': '69b77d3462',
        'utils/voltageLevels': 'a25dcbf8f5',
        'utils/voltageLevelsInput': '9f42f4e965',
        'utils/warmLoadFlow': '43baaa0f12',
        'utils/windTurbineControllerApply': '2020443548',
        'utils/xlsxWriter': 'ef7f379497',
        'voltageStability': 'caaf67d729',
        'vscDialog': '6417e11fa1',
        'wardDialog': '182e5884a4',
        'weakGridConnection': '63baf26199',
        'windTurbineDialog': '36e41cbdd2',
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

