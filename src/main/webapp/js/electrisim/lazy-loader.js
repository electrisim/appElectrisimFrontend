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
        'Dialog': '08e4ecc951',
        'LibraryDialogManager': '1900bff369',
        'OpenDss1phDialogs': 'c58fd5e081',
        'PVSystemDialog': '8df9895e3c',
        'SSCDialog': '9ccaaaf953',
        'SVCDialog': '808ce1a428',
        'TCSCDialog': '5f08622f20',
        'aiAgent/agentLoop': '32eb1a89b2',
        'aiAgent/agentTools': '5567a0934b',
        'aiAgent/aiAgentPanel': '4a49dc0b08',
        'aiAgent/elementCatalog': 'a0d347d8a5',
        'aiAgent/graphEditor': 'dfdab7d95d',
        'aiAgent/openaiClient': 'c63cfaf845',
        'applyElectrisimImportSidecar': '699b83ce36',
        'arcFlash': '27d7ea13f6',
        'arrange/arrange': '97467d4dbd',
        'arrange/groups': 'f4d5ef9022',
        'arrange/index': '2e775f5045',
        'arrange/notes': '9e638068fa',
        'arrange/readNetwork': '096da4ec45',
        'asymmetricLoadDialog': '9947602649',
        'asymmetricStaticGeneratorDialog': '9f42fcf3a3',
        'auth-globals': 'e62233e486',
        'autoConnect/clickToAdd': '9ee03d673b',
        'autoConnect/copies': 'a3e7dc6352',
        'autoConnect/index': 'f210b55d16',
        'autoConnect/plans': '56cf8a9dc6',
        'autoConnect/rules': '181acf5847',
        'autoConnect/scene': 'aa51de7e15',
        'autoConnect/straightWires': 'cb3f84c3ff',
        'autoInitEdgeOverlays': '85b44a882d',
        'b2bVscDialog': 'c98a756792',
        'bessDispatchReversal': 'b7bd8ffed6',
        'bessPlantBuilder': 'ab00cf09c7',
        'bessPreliminaryDesign': '29a486c957',
        'bessSizing': 'f194afe9f7',
        'boot/appLoader': 'f759293ca3',
        'boot/headScripts': '21d29fc10b',
        'busDialog': 'd9c7825365',
        'cableAmpacity': 'e8bfbfb6e6',
        'cableConstructionEditor': 'beb6cb0ecf',
        'cableLibrary': '4d76f68cd0',
        'capacitorDialog': '02aff03c27',
        'config/environment': 'd8318d17a9',
        'configureAttributes': '677349695c',
        'connectionHandler': '3e84da0f4b',
        'connectionLock': '8e4a4b0076',
        'contingencyAnalysis': '967eb0b3b8',
        'core': '4c2bee1c4f',
        'core-readable': '280b123b23',
        'core.min': '8d1ec7fe1b',
        'dataCenterLoadLoss': '273d45a916',
        'dataCenterSiteScreening': '19a1065b3e',
        'dcBusDialog': '6cd7dcf928',
        'dcLineDialog': '1a2f42cc22',
        'dgInterconnection': '4c1dd866be',
        'dialogs/AnsiShortCircuitResultsDialog': '17ad04ae31',
        'dialogs/ArcFlashDialog': '2c300cfb97',
        'dialogs/ArcFlashResultsDialog': 'e39b2ba757',
        'dialogs/BessDispatchReversalDialog': '4029f89a72',
        'dialogs/BessDispatchReversalResultsDialog': '41ba7ec58e',
        'dialogs/BessPreliminaryDesignDialog': '14d65a5462',
        'dialogs/BessPreliminaryDesignResultsDialog': '471452948b',
        'dialogs/BessSizingDialog': '80aac99729',
        'dialogs/CableAmpacityDialog': '95e7e9d3f3',
        'dialogs/CableAmpacityResultsDialog': '582877fd6f',
        'dialogs/CableDatasheetImportDialog': 'af1198758d',
        'dialogs/CapControlDialog': 'a9479956f0',
        'dialogs/ComponentsDataDialog': '8546f67071',
        'dialogs/ContingencyDialog': 'cbc758aea7',
        'dialogs/ContingencyResultsDialog': 'a060d81038',
        'dialogs/DataCenterLoadLossDialog': 'f6c4e215ca',
        'dialogs/DataCenterLoadLossResultsDialog': '48b9ce1ba2',
        'dialogs/DataCenterSiteScreeningDialog': 'd7670a4ebb',
        'dialogs/DataCenterSiteScreeningResultsDialog': 'f8e478e5ce',
        'dialogs/DgInterconnectionDialog': '6c6a6d0a5c',
        'dialogs/DgInterconnectionResultsDialog': '177d5d127c',
        'dialogs/DiagnosticReportDialog': '458dfc8fd0',
        'dialogs/EconomicAnalysisDialog': '9b40e4fa26',
        'dialogs/EconomicAnalysisResultsDialog': 'dd2e26c400',
        'dialogs/EditDataDialog': 'a5e10edace',
        'dialogs/EigenvalueAnalysisDialog': '8159a09e35',
        'dialogs/EigenvalueResultsDialog': '9481489f92',
        'dialogs/ExportAvailabilityDialog': '5af7b9a332',
        'dialogs/ExportAvailabilityResultsDialog': 'a25753e76c',
        'dialogs/GridCodePqDialog': '457d81f281',
        'dialogs/GridCodePqResultsDialog': '87de2ae835',
        'dialogs/GridCodeVqDialog': '12556a4cc5',
        'dialogs/GridCodeVqResultsDialog': '826d0d7df8',
        'dialogs/GridFormingEmtDialog': '4095184a85',
        'dialogs/GridFormingEmtResultsDialog': '21363f4024',
        'dialogs/GridFormingStatcomDialog': '8b81080876',
        'dialogs/GridFormingStatcomResultsDialog': '74237d759f',
        'dialogs/HarmonicAnalysisDialog': 'bec2130cd7',
        'dialogs/HarmonicAnalysisResultsDialog': '2b09320ff3',
        'dialogs/HarmonicAssessmentDialog': '5b4ab88757',
        'dialogs/HarmonicAssessmentResultsDialog': '57b1b1ad38',
        'dialogs/LoadFlowDialog': '362031369f',
        'dialogs/MapEditorDialog': '4d1c108de5',
        'dialogs/MonteCarloResultsDialog': 'ca6dc38566',
        'dialogs/MotorStartingDialog': '3f6cc44da8',
        'dialogs/MotorStartingResultsDialog': '44f1349af5',
        'dialogs/OffshoreWindDesignDialog': '6d08952504',
        'dialogs/OpenDSSLoadFlowDialog': '0f730e3a6a',
        'dialogs/OptimalPowerFlowDialog': 'ae41cfb566',
        'dialogs/OptimalPowerFlowResultsDialog': '4f314b8b4c',
        'dialogs/ParkControllerDialog': '4602b1eedd',
        'dialogs/PlantSupervisoryControllerDialog': '5a9b516f95',
        'dialogs/PoiFaultStudyResultsDialog': 'f2d60421b1',
        'dialogs/PowerFactoryExportDialog': '35d6c3fdca',
        'dialogs/ProtectionCoordinationDialog': '851d8b4ec5',
        'dialogs/ProtectionCoordinationResultsDialog': '248f5072d4',
        'dialogs/RPCDialog': 'c8f00a194b',
        'dialogs/RPCResultsDialog': '43480dc52b',
        'dialogs/RegControlDialog': '15c425a690',
        'dialogs/ShortCircuitDialog': '2093b2f4d5',
        'dialogs/StorageControllerDialog': 'b5f11ccba1',
        'dialogs/TimeSeriesSimulationDialog': '6f9ddde6a3',
        'dialogs/TimeSeriesSimulationResultsDialog': 'b384a5ec20',
        'dialogs/TransformerDatasheetImportDialog': 'd93d050b54',
        'dialogs/TransientStabilityDialog': '27569b27ab',
        'dialogs/TransientStabilityResultsDialog': '9e05670ab2',
        'dialogs/VoltageStabilityDialog': 'cc9219f25e',
        'dialogs/VoltageStabilityRankingDialog': 'a9ac47f10e',
        'dialogs/VoltageStabilityResultsDialog': 'ec9989df1e',
        'dialogs/WeakGridConnectionDialog': '80dad17ca8',
        'dialogs/WeakGridConnectionResultsDialog': 'c909db0c86',
        'dialogs/WindTurbineControllerDialog': 'c0daa1284a',
        'dialogs/WindTurbineDynamicControllerDialog': '2b7a886eff',
        'dialogs/dialogInitializer': '383cf1113e',
        'economicAnalysis': 'd5cbc65280',
        'editorExtensions': '48134b1544',
        'eigenvalueAnalysis': 'ff62cc11e2',
        'electricalSymbols': '9ee781dfca',
        'elementMenu/elementMenu': 'ae6aca487c',
        'elementMenu/entries': '389e7be7c7',
        'elementPanel/changes': '9db7dba90a',
        'elementPanel/columnTitles': 'b7aafcd760',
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
        'exportAvailability': '22354f792f',
        'exportAvailabilityMath': '00193793ea',
        'exportAvailabilityWorkbook': 'ac89daf03f',
        'extendedWardDialog': '50c2d5887b',
        'externalGridDialog': '240e2fbf2d',
        'generatorDialog': '15680da116',
        'gridCodePqAnalysis': '90c7ea6f35',
        'gridCodeVqAnalysis': '2fbe6e8fb5',
        'gridFormingEmt': 'dda5bead79',
        'gridFormingStatcom': 'e8f0955fdf',
        'harmonicAssessment': '2f2a970163',
        'impedanceDialog': '614ca9bcaa',
        'importFeederLayout': 'a731e5503d',
        'importRadialLayout': '151dfb5011',
        'index': '732a0618b9',
        'lineBaseDialog': '296e321750',
        'lineDcDialog': 'dad0337016',
        'lineLibraryDialog': 'd739e1cd00',
        'loadDcDialog': 'c0e55d3e2d',
        'loadDialog': '9c234cfd19',
        'loadFlow': '56999912ca',
        'loadflowOpenDss': '9f8b96198c',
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
        'map/mapInitializer': 'bb2ab9771b',
        'map/mapToElectricalModel': 'cf67d3c205',
        'map/mapUtils': 'e206492a5f',
        'map/placeSearch': '462a49c076',
        'map/selectionPanel': '748d566c86',
        'map/sidebarResize': '56fec4072b',
        'measurementDialog': '3ce3159857',
        'mobileNotice': '9b53772fbc',
        'motorDialog': '2f7bd38b1a',
        'motorStarting': '71f2b1ac6f',
        'navigatorMap': '23abb7a239',
        'offshoreWindDesign': 'dd2bd68606',
        'optimalPowerFlow': '08512b1806',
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
        'owfDesign/designToModel': 'a34336deb7',
        'owfDesign/geoImport': 'e398bf17db',
        'owfDesign/publicAreas': '4da136a534',
        'owfDesign/publicAreasData': '63caee3f5c',
        'owfDesign/singleLine': '84291bbafb',
        'owfDesign/siteGuide': '11f9b754da',
        'owfDesign/turbineCapability': 'c79725fbd7',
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
        'powerFactoryExport': 'b0396b8a9e',
        'print/drawings': '705116e320',
        'print/picture': '3fae96efb5',
        'print/printWindow': '188d388558',
        'print/sheet': 'f422c79d42',
        'protectionCoordination': 'f592b4712c',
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
        'rpcAnalysis': 'ec0ffddee4',
        'safe-performance-optimizer': 'fe0bcd0e49',
        'shortCircuit': 'bbb8c85b77',
        'shuntReactorDialog': 'cb17f16d1e',
        'simulateOtherFeatureRequest': 'bef41b5e4e',
        'sourceDcDialog': '87bbdb2069',
        'startWindow/startWindow': '0e56f71943',
        'staticGeneratorDialog': '43eb7e86f8',
        'statusBar/statusBar': '543bb42989',
        'storageDialog': '762bc94d93',
        'supportingFunctions': '66dd7a6b13',
        'sw-register': 'd8708f1e23',
        'switchDialog': '6d1825d180',
        'templateGallery': 'e8ee94efca',
        'third-party-optimizer': '5931c7a3a2',
        'threeWindingTransformerBaseDialog': 'a4db7c36b0',
        'threeWindingTransformerLibraryDialog': 'd0283606d3',
        'timeSeriesSimulation': '7d1648cbf0',
        'transformerBaseDialog': 'b44d0e2461',
        'transformerLibraryDialog': '0177a198d9',
        'transientStability': 'b8585cf051',
        'utils/applyLoadFlowResults': 'da1473a6a3',
        'utils/attributeUtils': '7e12db0907',
        'utils/autoInitOptimizers': '675eaccc9a',
        'utils/batchDOM': '2a6b81210e',
        'utils/bessPreliminarySldResults': '017c214ca9',
        'utils/cableDatasheetChecker': '6538356454',
        'utils/cableDatasheetParser': '7b2e684583',
        'utils/calculationErrorHighlight': '8629336e0c',
        'utils/cellUtils': 'd7433109b7',
        'utils/claudeApi': '622dc66dd0',
        'utils/compactForms': '6f2096a74c',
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
        'utils/gridInitializer': '16161de4ed',
        'utils/gridUtils': '6c3ab719e9',
        'utils/harmonicAssessmentCharts': '19cebd127f',
        'utils/harmonicLimits': 'b082b410ea',
        'utils/harmonicOperatingPoint': '2573023223',
        'utils/harmonicSpectrumChart': 'e8c368e7bd',
        'utils/harmonicSpectrumToggleUi': '47862226c8',
        'utils/htmlEscape': '82651b2fd5',
        'utils/inServiceCellStyle': '594274239c',
        'utils/labelSizes': '5fb10b1b2e',
        'utils/loadHarmonicSpectrumTriStateUi': '42f48fb46e',
        'utils/machineQCapabilityPreview': 'b019884b05',
        'utils/mxSvgCanvasEmptyImageFix': 'a29952b6ef',
        'utils/nameplates': '36ea8937c1',
        'utils/networkCells': '26063fe5fe',
        'utils/networkDataPreparation': '8d4788634c',
        'utils/networkPreparation': '35fd2bb5b5',
        'utils/opfCostCurrency': '4b987f56a3',
        'utils/pageVisibilityManager': 'dcde982567',
        'utils/pandapowerLineIndex': '2b09e93019',
        'utils/parkControllerCollect': '7d88c08193',
        'utils/performanceMonitor': 'e40e4d3839',
        'utils/performanceTracker': 'a0878deb89',
        'utils/performanceUtils': 'bb1336c2fa',
        'utils/pqLineCurrent': '523f7c3517',
        'utils/pqOverloadCheck': 'd863f5c44c',
        'utils/qCapabilityVoltageDependent': '012c8ab2db',
        'utils/readableInk': '8577853697',
        'utils/scFaultBuses': 'db9bc3d8ee',
        'utils/selectionLook': '8cf28bae75',
        'utils/shortCircuitDiagramColour': 'c3565ee70a',
        'utils/simulationProgressOverlay': 'c920c74a72',
        'utils/singlePhasePandapowerGuard': 'c8d2e8f382',
        'utils/snapshotStore': '3451b31487',
        'utils/stencilScriptLoader': '7c990cf23e',
        'utils/storageQCapability': 'd0a47c99ad',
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
        'utils/transformerTerminalLabels': 'de493d67c2',
        'utils/transformerVectorGroupSymbol': '17cc49f433',
        'utils/vectorDrawing': 'ecaa69fcf6',
        'utils/voltageFill': '69b77d3462',
        'utils/voltageLevels': 'a25dcbf8f5',
        'utils/voltageLevelsInput': '9f42f4e965',
        'utils/warmLoadFlow': '43baaa0f12',
        'utils/windTurbineControllerApply': '55f4a16444',
        'utils/xlsxWriter': 'ef7f379497',
        'voltageStability': 'c922617333',
        'vscDialog': 'f6456cbe7d',
        'wardDialog': '81c9348468',
        'weakGridConnection': 'f7394be633',
        'windTurbineDialog': '221591224c',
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

