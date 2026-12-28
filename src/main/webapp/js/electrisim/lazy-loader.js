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
        'Dialog': 'eb24413858',
        'LibraryDialogManager': 'f5dc2bd4fb',
        'OpenDss1phDialogs': 'fe91acf01f',
        'PVSystemDialog': 'c39a05243c',
        'SSCDialog': '8267618e20',
        'SVCDialog': 'a4f34f75d1',
        'TCSCDialog': '1d21f2c890',
        'aiAgent/agentLoop': '1952ff37d0',
        'aiAgent/agentTools': 'fa7d3583ce',
        'aiAgent/aiAgentPanel': 'b2ebcee256',
        'aiAgent/elementCatalog': '0c68905214',
        'aiAgent/graphEditor': '521a70cebc',
        'aiAgent/openaiClient': 'c63cfaf845',
        'applyElectrisimImportSidecar': 'dbadb9bf95',
        'arcFlash': 'abfea2c3dc',
        'arrange/arrange': 'fcf24edde8',
        'arrange/groups': '56693a3bde',
        'arrange/index': '35ceefeb90',
        'arrange/notes': '99842d8911',
        'arrange/readNetwork': '1137a5b438',
        'asymmetricLoadDialog': 'f2fb22ca9f',
        'asymmetricStaticGeneratorDialog': '1e309e22b2',
        'auth-globals': 'e62233e486',
        'autoConnect/clickToAdd': '8217359b7e',
        'autoConnect/copies': '88755897f9',
        'autoConnect/index': '7bac0c62cc',
        'autoConnect/plans': '9189c7bf5d',
        'autoConnect/rules': '181acf5847',
        'autoConnect/scene': '7cfd68fb99',
        'autoConnect/straightWires': 'd9c5272298',
        'autoInitEdgeOverlays': '85b44a882d',
        'b2bVscDialog': '3b2de1c7c5',
        'bessDispatchReversal': 'fb580a20ab',
        'bessPlantBuilder': '3a53791e09',
        'bessPreliminaryDesign': '678d27037c',
        'bessSizing': 'd1f10b7fb8',
        'boot/appLoader': '20415ecafc',
        'boot/headScripts': 'a40951fbb2',
        'browserFiles': 'fb20c5e21a',
        'busDialog': '1cff9c1e2f',
        'cableAmpacity': 'c91a5b385f',
        'cableConstructionEditor': 'beb6cb0ecf',
        'cableLibrary': '4d76f68cd0',
        'capacitorDialog': '228552e999',
        'config/environment': 'd8318d17a9',
        'configureAttributes': '7543cfbf82',
        'connectionHandler': '3e84da0f4b',
        'connectionLock': '7a0c18ace0',
        'contingencyAnalysis': 'f644fa4a3f',
        'core': '4c2bee1c4f',
        'core-readable': '280b123b23',
        'core.min': '8d1ec7fe1b',
        'dataCenterLoadLoss': 'c45653d0fa',
        'dataCenterSiteScreening': '3c56b9c7d0',
        'dcBusDialog': '91ed27ea40',
        'dcLineDialog': 'd460d00dfe',
        'dgInterconnection': '67cd142830',
        'dialogs/AnsiShortCircuitResultsDialog': '894f6179b5',
        'dialogs/ArcFlashDialog': '757fb5d887',
        'dialogs/ArcFlashResultsDialog': '820cde7188',
        'dialogs/BessDispatchReversalDialog': '26005508e3',
        'dialogs/BessDispatchReversalResultsDialog': '18f3e082fe',
        'dialogs/BessPreliminaryDesignDialog': '9fbc5ffb5c',
        'dialogs/BessPreliminaryDesignResultsDialog': 'f4c385138f',
        'dialogs/BessSizingDialog': 'c97f9f04fa',
        'dialogs/CableAmpacityDialog': 'b003789620',
        'dialogs/CableAmpacityResultsDialog': '5384e19203',
        'dialogs/CableDatasheetImportDialog': 'd0a09affe8',
        'dialogs/CapControlDialog': 'c5f4b15bdc',
        'dialogs/ComponentsDataDialog': '332762cbce',
        'dialogs/ContingencyDialog': 'ee4f3e4aa2',
        'dialogs/ContingencyResultsDialog': 'a5aa702c03',
        'dialogs/DataCenterLoadLossDialog': '5327722abe',
        'dialogs/DataCenterLoadLossResultsDialog': 'e86ef14ce8',
        'dialogs/DataCenterSiteScreeningDialog': 'a0090e0d66',
        'dialogs/DataCenterSiteScreeningResultsDialog': '1e758451fe',
        'dialogs/DgInterconnectionDialog': '869a14b53c',
        'dialogs/DgInterconnectionResultsDialog': 'c337b54d46',
        'dialogs/DiagnosticReportDialog': 'f5b7f9d5e2',
        'dialogs/EconomicAnalysisDialog': '1aba9d38e3',
        'dialogs/EconomicAnalysisResultsDialog': 'dceb19da29',
        'dialogs/EditDataDialog': 'acc0e01a5e',
        'dialogs/EigenvalueAnalysisDialog': '018bf75582',
        'dialogs/EigenvalueResultsDialog': '208c135a11',
        'dialogs/ExportAvailabilityDialog': 'afc3d93f4a',
        'dialogs/ExportAvailabilityResultsDialog': '6b512c64dc',
        'dialogs/GridCodePqDialog': 'b22492e8f7',
        'dialogs/GridCodePqResultsDialog': '8ccfd8fcb9',
        'dialogs/GridCodeVqDialog': 'e1379e7f56',
        'dialogs/GridCodeVqResultsDialog': '8371c5fbed',
        'dialogs/GridFormingEmtDialog': 'b571b4a0a7',
        'dialogs/GridFormingEmtResultsDialog': 'c9e9bee306',
        'dialogs/GridFormingStatcomDialog': '9f3bcd53d3',
        'dialogs/GridFormingStatcomResultsDialog': '3bd3fee970',
        'dialogs/HarmonicAnalysisDialog': 'd7586c6b4c',
        'dialogs/HarmonicAnalysisResultsDialog': '0d72a32d50',
        'dialogs/HarmonicAssessmentDialog': '9255a8b372',
        'dialogs/HarmonicAssessmentResultsDialog': '5f4f5633eb',
        'dialogs/LoadFlowDialog': '269822ce18',
        'dialogs/MapEditorDialog': 'bf3ae5e13b',
        'dialogs/MicrogridDesignDialog': '8b90486104',
        'dialogs/MonteCarloResultsDialog': 'b8f3d0841e',
        'dialogs/MotorStartingDialog': '47693030f5',
        'dialogs/MotorStartingResultsDialog': '9980d93c36',
        'dialogs/OffshoreWindDesignDialog': 'c16f69be87',
        'dialogs/OpenDSSLoadFlowDialog': '1965782de2',
        'dialogs/OptimalPowerFlowDialog': '8116cb6c2a',
        'dialogs/OptimalPowerFlowResultsDialog': '4337e111b7',
        'dialogs/OvervoltageCascadeDialog': 'c825d81f4a',
        'dialogs/OvervoltageCascadeResultsDialog': 'fd14569b8c',
        'dialogs/ParkControllerDialog': '5be027f9d1',
        'dialogs/PlantSupervisoryControllerDialog': 'aa9c47fa70',
        'dialogs/PoiFaultStudyResultsDialog': '2bddf3d5d3',
        'dialogs/PowerFactoryExportDialog': '714a9930c0',
        'dialogs/ProtectionCoordinationDialog': '9347f4bbfe',
        'dialogs/ProtectionCoordinationResultsDialog': '8d65a902f7',
        'dialogs/RPCDialog': 'f8b583f9aa',
        'dialogs/RPCResultsDialog': 'c5b8b75953',
        'dialogs/RegControlDialog': '68d71a76ce',
        'dialogs/ShortCircuitDialog': '00d8e2cf2e',
        'dialogs/StorageControllerDialog': 'f93065d8e2',
        'dialogs/TimeSeriesSimulationDialog': 'b981b8fc90',
        'dialogs/TimeSeriesSimulationResultsDialog': '18c18dc811',
        'dialogs/TransformerDatasheetImportDialog': '68b087bcd1',
        'dialogs/TransientAnalysisDialog': 'a30ef78748',
        'dialogs/TransientAnalysisResultsDialog': 'c51dc1fd06',
        'dialogs/TransientStabilityResultsDialog': '30e7678af4',
        'dialogs/VoltageStabilityDialog': 'bc25446004',
        'dialogs/VoltageStabilityRankingDialog': '15ce2fde31',
        'dialogs/VoltageStabilityResultsDialog': '1409267e59',
        'dialogs/WeakGridConnectionDialog': 'e281931f55',
        'dialogs/WeakGridConnectionResultsDialog': 'ef1e0a6690',
        'dialogs/WindTurbineControllerDialog': '2d00f768e9',
        'dialogs/WindTurbineDynamicControllerDialog': '80ec22a76f',
        'dialogs/dialogInitializer': 'ca9d8570b6',
        'dialogs/openDssControlDialog': '51269ebaff',
        'economicAnalysis': '01713bdc8b',
        'editorExtensions': '95825076ee',
        'eigenvalueAnalysis': '5d4a3d3dcf',
        'electricalSymbols': '9ee781dfca',
        'elementMenu/elementMenu': 'd94ab6c415',
        'elementMenu/entries': '389e7be7c7',
        'elementPanel/changes': '80197b62a9',
        'elementPanel/columnTitles': '2648f44189',
        'elementPanel/dashboardDock': '83d53c17d1',
        'elementPanel/elementPanel': 'e262514764',
        'elementPanel/emptyPage': '03d8e9ea0a',
        'elementPanel/fields': '8dc6c71a59',
        'elementPanel/find': '6fc445f212',
        'elementPanel/missing': '998160f329',
        'elementPanel/obstacles': 'f654a16602',
        'elementPanel/resultRows': '11ac6f419b',
        'elementPanel/summary': '8b080c6330',
        'ensureSubscriptionFunctions': '99777c1f1a',
        'exportAvailability': '798988cda8',
        'exportAvailabilityMath': '00193793ea',
        'exportAvailabilityWorkbook': 'ac89daf03f',
        'extendedWardDialog': 'a2f6b49b21',
        'externalGridDialog': '8e29d0959f',
        'generatorDialog': 'e169f8e4c5',
        'gridCodePqAnalysis': '38ff0c4249',
        'gridCodeVqAnalysis': '2a7e2e5b48',
        'gridFormingEmt': '111e05b9ae',
        'gridFormingStatcom': '9a392756bf',
        'harmonicAssessment': '8f07eb3a8a',
        'impedanceDialog': 'f87f470d0e',
        'importFeederLayout': '337701ebb3',
        'importLayoutDialog': '645214e7fb',
        'importRadialLayout': '812ccab2e0',
        'index': '732a0618b9',
        'lineBaseDialog': '30c381c2bf',
        'lineDcDialog': 'b10ac58d7c',
        'lineLibraryDialog': 'd739e1cd00',
        'loadDcDialog': '5696a72196',
        'loadDialog': '58a3b8a95f',
        'loadFlow': '3a3bea78dd',
        'loadflowOpenDss': 'e6e4f8234b',
        'loginsubscription/auth-handler': '1e4f156b63',
        'loginsubscription/freeTier': 'd67732fb0e',
        'loginsubscription/maintenance-mode': '7aa1f890aa',
        'loginsubscription/newsletter': '457ea03e0f',
        'loginsubscription/stripe': '87b9a28054',
        'loginsubscription/stripe-subscription': '9e975e0155',
        'loginsubscription/subscribeIntent': '60517b19b1',
        'map/ArrayCablePanel': '234b669e40',
        'map/MapEditor': '86f9a1d124',
        'map/arrayCables': '7768f04b10',
        'map/farmLayout': '7d09e2e87d',
        'map/mapDom': 'f81fa3089c',
        'map/mapInitializer': 'c24dcefab1',
        'map/mapToElectricalModel': 'e5d882e269',
        'map/mapUtils': 'e206492a5f',
        'map/placeSearch': '462a49c076',
        'map/selectionPanel': '748d566c86',
        'map/sidebarResize': '56fec4072b',
        'measurementDialog': '828b2528df',
        'menuSearch': 'b47b0fd8d8',
        'microgrid/CommunePicker': 'b1ea939c3f',
        'microgrid/MicrogridMap': '9e20479e19',
        'microgrid/ResultsPage': '232cdf9c41',
        'microgrid/charts': '9e901fea05',
        'microgrid/communeData': '0e0777cfba',
        'microgrid/designModel': '0e0d2b76e5',
        'microgrid/designReport': '9e404d3441',
        'microgrid/networkLayout': 'eec9969d15',
        'microgridDesign': 'ebe63c6b21',
        'missingValuesDialog': 'abab1407de',
        'mobileNotice': '9b53772fbc',
        'modelFiles': '85bbb1eabf',
        'motorDialog': 'c340216ca1',
        'motorStarting': '2892c2e4a1',
        'navigatorMap': '476f482064',
        'networkLayout': '694e2963e5',
        'offshoreWindDesign': '089c9f857f',
        'optimalPowerFlow': 'e57e830980',
        'overvoltageCascade': '7ff68997eb',
        'owfDesign/CableLoadingPanel': 'd798c9da44',
        'owfDesign/CableRoutesPanel': '13c8e3dc1e',
        'owfDesign/DesignProgress': 'c059db5e33',
        'owfDesign/ExportCableCount': '3d5c3d4312',
        'owfDesign/HarmonicDataPanel': '01231659fb',
        'owfDesign/PublicAreasPanel': 'd20c4b50a3',
        'owfDesign/RecalculatePanel': 'af5e61418d',
        'owfDesign/ReportPanel': '131e4013b1',
        'owfDesign/ResultsPage': '501e102168',
        'owfDesign/SingleLinePanel': 'd08d7f57fc',
        'owfDesign/cableRouteData': '4475cbd048',
        'owfDesign/cableRouting': '14f7eb328c',
        'owfDesign/designCharts': '0c9770cf65',
        'owfDesign/designLayout': '922d5463ca',
        'owfDesign/designModel': '69c8ae0c0d',
        'owfDesign/designReport': '6c926e27c4',
        'owfDesign/designToModel': '4bd17c62ea',
        'owfDesign/geoImport': 'e398bf17db',
        'owfDesign/publicAreas': '4da136a534',
        'owfDesign/publicAreasData': '63caee3f5c',
        'owfDesign/singleLine': '137b7ab467',
        'owfDesign/siteGuide': '1bc9b295d5',
        'owfDesign/turbineCapability': 'bae71655a1',
        'owfDesign/wordReport': '4df7e8f8e7',
        'pages/auth-callback': '57280e775a',
        'pages/cancel': '00c47722e9',
        'pages/forgot-password': '22f816bafe',
        'pages/login': 'fa1b945b36',
        'pages/reset-password': 'e0c826afe6',
        'pages/subscription': '9ccf9e80e9',
        'pages/success': 'e5a13d24fe',
        'performance-metrics': '29e06c0fbd',
        'performance-optimizer': 'dd11c1beed',
        'powerFactoryExport': '20d5835e80',
        'print/drawings': 'c5a4057853',
        'print/picture': 'e1c72ad570',
        'print/printWindow': '6eba1a1c6f',
        'print/sheet': 'f422c79d42',
        'protectionCoordination': 'd2ce51ee71',
        'resizableDialogs': '8b800ebb4d',
        'results/closeResultPanels': '9908aefdb0',
        'results/contingencyViolations': '2aa433824b',
        'results/engineeringReport': '540893fa32',
        'results/faultCurrentWaveform': '49e5020f91',
        'results/flowArrows': '63eb29b866',
        'results/flowDirectionVisualization': 'e3773d939e',
        'results/lineCurrentCharacteristic': 'beb9292ab3',
        'results/loadFlowAnimation': '72a0c66d89',
        'results/loadFlowColouring': 'fd7e23050c',
        'results/networkHealthDashboard': 'e8007a3f09',
        'results/resultAge': '38614554ee',
        'results/resultBoxes': 'f242cc0814',
        'results/resultFigures': '6e869c75a9',
        'results/resultLayout': '9ded2cd127',
        'results/resultTableData': '643be3b251',
        'results/resultTables': 'f83683bddd',
        'results/resultUndo': '383a392726',
        'results/scenarioCompare': '830889bef6',
        'results/timeSeriesPlayback': '4d7704d80b',
        'rpcAnalysis': 'd74b93366a',
        'safe-performance-optimizer': 'ededd5aa02',
        'shortCircuit': 'b9fe002ed9',
        'shuntReactorDialog': '97ec58ff72',
        'sidebarInsert': '1a96dd2bda',
        'simulateOtherFeatureRequest': '0f8c73729a',
        'singlePhaseImport': '2c26bd1966',
        'sourceDcDialog': 'c91fb7906d',
        'startWindow/startWindow': '837ed54c2d',
        'staticGeneratorDialog': 'b5fb8be7ba',
        'statusBar/statusBar': '3ec607fa8d',
        'storageDialog': 'd0d2d95466',
        'studyNeeds': 'cf9d0a27f5',
        'supportingFunctions': '15fcd6754b',
        'sw-register': 'ed9fb9e8e4',
        'switchDialog': '29264916a7',
        'templateGallery': 'c47cb9e114',
        'third-party-optimizer': '5931c7a3a2',
        'threeWindingTransformerBaseDialog': '5c18fbb4fc',
        'threeWindingTransformerLibraryDialog': 'd0283606d3',
        'timeSeriesSimulation': '535e3fee3c',
        'transformerBaseDialog': 'ea293bdf6f',
        'transformerLibraryDialog': '0177a198d9',
        'transientStability': 'f313445580',
        'utils/applyLoadFlowResults': '4048cbdbe1',
        'utils/attributeUtils': '7e12db0907',
        'utils/autoInitOptimizers': '675eaccc9a',
        'utils/batchDOM': '2a6b81210e',
        'utils/bessPreliminarySldResults': '2e1c2826b5',
        'utils/busbarLeads': 'fdb5eb2ce8',
        'utils/cableDatasheetChecker': '6538356454',
        'utils/cableDatasheetParser': '7b2e684583',
        'utils/calculationErrorHighlight': '8629336e0c',
        'utils/cellUtils': 'd7433109b7',
        'utils/claudeApi': '622dc66dd0',
        'utils/compactForms': '4c35e01bfd',
        'utils/componentTypes': 'bc540b18b0',
        'utils/componentsDataColumnEditors': '36b9629ff0',
        'utils/compressedRequests': 'b26ea10d17',
        'utils/confirmDialog': 'f83f7cac6d',
        'utils/connectionRules': '764d67059d',
        'utils/darkDiagram': '18ca7dc0f1',
        'utils/devLog': 'd72973e05e',
        'utils/diagnosticElementResolve': 'fd2fb03cd0',
        'utils/diagramColours': '840f47aab4',
        'utils/dialogBracketGroup': '6393ad5de0',
        'utils/dialogHelper': '59e734e628',
        'utils/dialogKeyboard': 'e5f8591b2a',
        'utils/dialogStyles': 'c6070de861',
        'utils/docxWriter': '3de1258aba',
        'utils/domCache': '4f00b64461',
        'utils/drawingFrame': 'f9bb753307',
        'utils/drawioGlobalsBridge': '27aa0a13a0',
        'utils/economicTabHelper': 'a1fd8841d0',
        'utils/elementNames': '559f677298',
        'utils/elementTooltip': '0871ecf2a7',
        'utils/engineCompatibility': 'a04164bb2b',
        'utils/faultLocationMarkers': '54b6cb7877',
        'utils/gridInitializer': 'dccedc7890',
        'utils/gridUtils': '6c3ab719e9',
        'utils/harmonicAssessmentCharts': '19cebd127f',
        'utils/harmonicLimits': 'b082b410ea',
        'utils/harmonicOperatingPoint': 'b920e41f6b',
        'utils/harmonicSpectrumChart': 'e8c368e7bd',
        'utils/harmonicSpectrumToggleUi': '47862226c8',
        'utils/htmlEscape': '82651b2fd5',
        'utils/inServiceCellStyle': '594274239c',
        'utils/labelSizes': 'cc58b53a16',
        'utils/lazyLabelBounds': '1d3dc124eb',
        'utils/loadHarmonicSpectrumTriStateUi': '42f48fb46e',
        'utils/machineQCapabilityPreview': '9169eaa7bd',
        'utils/missingValues': 'd1ec5cfa27',
        'utils/mxSvgCanvasEmptyImageFix': 'a29952b6ef',
        'utils/nameplates': '36ea8937c1',
        'utils/networkCells': '2283694c7e',
        'utils/networkDataPreparation': '92ea0d114c',
        'utils/networkPreparation': '35fd2bb5b5',
        'utils/openDssElements': '09a0bfc5ee',
        'utils/openDssOnly': '6f166bbb68',
        'utils/opfCostCurrency': '4b987f56a3',
        'utils/pageVisibilityManager': 'dcde982567',
        'utils/pandapowerLineIndex': '125bb08fe8',
        'utils/parkControllerCollect': '7d88c08193',
        'utils/performanceMonitor': 'e40e4d3839',
        'utils/performanceTracker': 'a0878deb89',
        'utils/performanceUtils': 'bb1336c2fa',
        'utils/pqLineCurrent': '523f7c3517',
        'utils/pqOverloadCheck': 'd863f5c44c',
        'utils/qCapabilityVoltageDependent': '012c8ab2db',
        'utils/readableInk': '8577853697',
        'utils/scFaultBuses': '3dc2ed8d92',
        'utils/selectionLook': 'fc21c6c091',
        'utils/shortCircuitDiagramColour': 'c3565ee70a',
        'utils/simulationProgressOverlay': 'da74fa9ffa',
        'utils/singlePhasePandapowerGuard': 'e00281c1f5',
        'utils/snapshotStore': '3451b31487',
        'utils/stencilScriptLoader': '7c990cf23e',
        'utils/storageQCapability': 'db8465f42b',
        'utils/studyCheck': '6c5d395087',
        'utils/studyColours': '8c748c23c0',
        'utils/studyForms': '79e5ac4282',
        'utils/studySettingsMemory': 'ddb39f7d0b',
        'utils/styledAlert': 'e68663084e',
        'utils/supply': 'eec2abc464',
        'utils/symbolImage': '9e718c9c3c',
        'utils/tabKeyboard': '96e7c9d84e',
        'utils/timeSeriesProfiles': '27917e95cc',
        'utils/transformerDatasheetChecker': '17e4ae2e85',
        'utils/transformerDatasheetParser': '0ebf7f0011',
        'utils/transformerTerminalLabels': 'a9e53078a7',
        'utils/transformerVectorGroupSymbol': '17cc49f433',
        'utils/twoTerminals': '8f1994c54d',
        'utils/unitNames': '88e16ee453',
        'utils/vectorDrawing': 'ecaa69fcf6',
        'utils/voltageFill': '0336d1d902',
        'utils/voltageLevels': 'a25dcbf8f5',
        'utils/voltageLevelsInput': '9f42f4e965',
        'utils/warmLoadFlow': '43baaa0f12',
        'utils/windTurbineControllerApply': '6b1abdf1e9',
        'utils/xlsxWriter': 'ef7f379497',
        'voltageStability': '3d197f9f52',
        'vscDialog': '354952933f',
        'wardDialog': '3625bd06aa',
        'weakGridConnection': '64f0268dd7',
        'windTurbineDialog': '2751fec5bb',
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
            'dialogs/TransientAnalysisDialog',
            'dialogs/TransientAnalysisResultsDialog',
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
            'microgridDesign',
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

