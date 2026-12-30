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
        'Dialog': '62521e0fc5',
        'LibraryDialogManager': 'f5dc2bd4fb',
        'OpenDss1phDialogs': 'eccac78b42',
        'PVSystemDialog': 'd95d8d2aff',
        'SSCDialog': '5c253aaad8',
        'SVCDialog': '394a32d5b8',
        'TCSCDialog': '5760cf6e76',
        'aiAgent/agentLoop': '1952ff37d0',
        'aiAgent/agentTools': 'fa7d3583ce',
        'aiAgent/aiAgentPanel': '2c0c56d5d3',
        'aiAgent/elementCatalog': '0c68905214',
        'aiAgent/graphEditor': '9981e395a6',
        'aiAgent/openaiClient': 'c63cfaf845',
        'applyElectrisimImportSidecar': 'c0ff9b67fd',
        'arcFlash': 'e55cbc79e0',
        'arcFlashLabels': '5a62e2d75d',
        'arrange/arrange': 'f3f456152f',
        'arrange/groups': 'f4d5ef9022',
        'arrange/index': 'a84960a3f3',
        'arrange/notes': '9e638068fa',
        'arrange/readNetwork': '096da4ec45',
        'asymmetricLoadDialog': '51d319a677',
        'asymmetricStaticGeneratorDialog': '45cfd89fdd',
        'auth-globals': 'e62233e486',
        'autoConnect/clickToAdd': '9ee03d673b',
        'autoConnect/copies': 'a3e7dc6352',
        'autoConnect/index': '258f1c5816',
        'autoConnect/plans': '56cf8a9dc6',
        'autoConnect/rules': '181acf5847',
        'autoConnect/scene': 'aa51de7e15',
        'autoConnect/straightWires': 'cb3f84c3ff',
        'autoInitEdgeOverlays': '85b44a882d',
        'b2bVscDialog': '06c47a6d64',
        'bessDispatchReversal': '54000e7166',
        'bessPlantBuilder': 'cb629fdf37',
        'bessPreliminaryDesign': '043bd721cf',
        'bessSizing': '0396195024',
        'boot/appLoader': 'f3af963074',
        'boot/headScripts': 'bbbdd2d2cc',
        'browserFiles': 'fb20c5e21a',
        'busDialog': '5014d73bf9',
        'cableAmpacity': '7fb8570929',
        'cableConstructionEditor': 'beb6cb0ecf',
        'cableLibrary': '4d76f68cd0',
        'capacitorDialog': '8c0b5d2a7e',
        'cimImport': 'f8f26b3370',
        'config/environment': 'd8318d17a9',
        'configureAttributes': '05efa265d8',
        'connectionHandler': '3e84da0f4b',
        'connectionLock': 'e877c8ca31',
        'contingencyAnalysis': 'f25ce83d5f',
        'core': '4c2bee1c4f',
        'core-readable': '280b123b23',
        'core.min': '8d1ec7fe1b',
        'dataCenterLoadLoss': '7ee5fef11f',
        'dataCenterSiteScreening': 'c83eeb39ef',
        'dcBusDialog': '67dcf99200',
        'dcLineDialog': '59bd89ff2e',
        'dgInterconnection': '0f0a76b815',
        'dialogs/AnsiShortCircuitResultsDialog': '894f6179b5',
        'dialogs/ArcFlashDialog': 'b4ce3b170d',
        'dialogs/ArcFlashResultsDialog': '94f0271171',
        'dialogs/BessDispatchReversalDialog': 'a35d9e453d',
        'dialogs/BessDispatchReversalResultsDialog': '18f3e082fe',
        'dialogs/BessPreliminaryDesignDialog': '645e174692',
        'dialogs/BessPreliminaryDesignResultsDialog': '2934bd408b',
        'dialogs/BessSizingDialog': '80a140b0d7',
        'dialogs/CableAmpacityDialog': '78cf9dd912',
        'dialogs/CableAmpacityResultsDialog': '5384e19203',
        'dialogs/CableDatasheetImportDialog': 'd0a09affe8',
        'dialogs/CapControlDialog': '1fbea21a8e',
        'dialogs/ComponentsDataDialog': '1c33d2058c',
        'dialogs/ContingencyDialog': '3b1e21fb5c',
        'dialogs/ContingencyResultsDialog': 'a5aa702c03',
        'dialogs/DataCenterLoadLossDialog': '5fe950e990',
        'dialogs/DataCenterLoadLossResultsDialog': 'e86ef14ce8',
        'dialogs/DataCenterSiteScreeningDialog': '433fa7f268',
        'dialogs/DataCenterSiteScreeningResultsDialog': '1e758451fe',
        'dialogs/DgInterconnectionDialog': '404accb211',
        'dialogs/DgInterconnectionResultsDialog': 'c337b54d46',
        'dialogs/DiagnosticReportDialog': 'f5b7f9d5e2',
        'dialogs/EconomicAnalysisDialog': 'f63b76ec65',
        'dialogs/EconomicAnalysisResultsDialog': '4973289043',
        'dialogs/EditDataDialog': '4dcc256925',
        'dialogs/EigenvalueAnalysisDialog': '44bbebf667',
        'dialogs/EigenvalueResultsDialog': '208c135a11',
        'dialogs/ExportAvailabilityDialog': 'b63d73f059',
        'dialogs/ExportAvailabilityResultsDialog': '6b512c64dc',
        'dialogs/GridCodePqDialog': '6e1c280aea',
        'dialogs/GridCodePqResultsDialog': '2f97bf07fe',
        'dialogs/GridCodeVqDialog': 'b176e10f00',
        'dialogs/GridCodeVqResultsDialog': 'a978096baf',
        'dialogs/GridFormingEmtDialog': '8d377d3f15',
        'dialogs/GridFormingEmtResultsDialog': 'c9e9bee306',
        'dialogs/GridFormingStatcomDialog': 'fbc849c24a',
        'dialogs/GridFormingStatcomResultsDialog': '3bd3fee970',
        'dialogs/HarmonicAnalysisDialog': 'fffc1ee028',
        'dialogs/HarmonicAnalysisResultsDialog': '0d72a32d50',
        'dialogs/HarmonicAssessmentDialog': '187c508022',
        'dialogs/HarmonicAssessmentResultsDialog': '5f4f5633eb',
        'dialogs/LoadFlowDialog': '25efd1e639',
        'dialogs/MapEditorDialog': '70755b5e33',
        'dialogs/MicrogridDesignDialog': '50f50a48ae',
        'dialogs/MonteCarloResultsDialog': 'b8f3d0841e',
        'dialogs/MotorStartingDialog': '38b88829b8',
        'dialogs/MotorStartingResultsDialog': '9980d93c36',
        'dialogs/NetworkStudyDialog': '6eafd3a399',
        'dialogs/NetworkStudyResultsDialog': '2bd0d95ef8',
        'dialogs/OffshoreWindDesignDialog': 'b411853d6e',
        'dialogs/OpenDSSLoadFlowDialog': '526a3019d3',
        'dialogs/OptimalPowerFlowDialog': '2b696711aa',
        'dialogs/OptimalPowerFlowResultsDialog': '4337e111b7',
        'dialogs/OvervoltageCascadeDialog': 'a345e2b83c',
        'dialogs/OvervoltageCascadeResultsDialog': 'fd14569b8c',
        'dialogs/ParkControllerDialog': 'a03ea85325',
        'dialogs/PlantSupervisoryControllerDialog': '08ab7bd8a6',
        'dialogs/PoiFaultStudyResultsDialog': '2bddf3d5d3',
        'dialogs/PowerFactoryExportDialog': 'b5664493c0',
        'dialogs/ProtectionCoordinationDialog': '0cbde8f314',
        'dialogs/ProtectionCoordinationResultsDialog': '8d65a902f7',
        'dialogs/RPCDialog': '4991290e7a',
        'dialogs/RPCResultsDialog': 'ab9364f574',
        'dialogs/RegControlDialog': 'a36ccf1b3a',
        'dialogs/ShortCircuitDialog': 'f792cb76f7',
        'dialogs/StorageControllerDialog': '6ed1d6429d',
        'dialogs/TimeSeriesSimulationDialog': '00d79f9dc8',
        'dialogs/TimeSeriesSimulationResultsDialog': '18c18dc811',
        'dialogs/TransformerDatasheetImportDialog': '68b087bcd1',
        'dialogs/TransientAnalysisDialog': '21d63a200f',
        'dialogs/TransientAnalysisResultsDialog': 'c51dc1fd06',
        'dialogs/TransientStabilityResultsDialog': '30e7678af4',
        'dialogs/VoltageStabilityDialog': '8196ceca23',
        'dialogs/VoltageStabilityRankingDialog': '15ce2fde31',
        'dialogs/VoltageStabilityResultsDialog': '1409267e59',
        'dialogs/WeakGridConnectionDialog': '189ea6d722',
        'dialogs/WeakGridConnectionResultsDialog': 'ef1e0a6690',
        'dialogs/WindTurbineControllerDialog': '1af3700096',
        'dialogs/WindTurbineDynamicControllerDialog': 'fc2bd12c6b',
        'dialogs/dialogInitializer': '460319d611',
        'dialogs/openDssControlDialog': '3542d1908f',
        'economicAnalysis': '0390e741f7',
        'editorExtensions': 'cf1976347c',
        'eigenvalueAnalysis': '4614c0ce02',
        'electricalSymbols': '9ee781dfca',
        'elementMenu/elementMenu': 'cd1e132c92',
        'elementMenu/entries': '389e7be7c7',
        'elementPanel/changes': '9db7dba90a',
        'elementPanel/columnTitles': '2648f44189',
        'elementPanel/dashboardDock': '83d53c17d1',
        'elementPanel/elementPanel': 'f936678ee8',
        'elementPanel/emptyPage': '03d8e9ea0a',
        'elementPanel/fields': '8dc6c71a59',
        'elementPanel/find': '6fc445f212',
        'elementPanel/missing': '998160f329',
        'elementPanel/obstacles': 'f654a16602',
        'elementPanel/resultRows': '11ac6f419b',
        'elementPanel/summary': '8b080c6330',
        'elementSpreadsheet': '78399b95d1',
        'ensureSubscriptionFunctions': '99777c1f1a',
        'exportAvailability': '868f0577b0',
        'exportAvailabilityMath': '00193793ea',
        'exportAvailabilityWorkbook': 'ac89daf03f',
        'extendedWardDialog': 'f3ea799a3d',
        'externalGridDialog': '947cc812f1',
        'generatorDialog': 'cac4c21a1a',
        'gridCodePqAnalysis': '7619b189d0',
        'gridCodeVqAnalysis': 'd2512e2af1',
        'gridFormingEmt': '239c8ed8ba',
        'gridFormingStatcom': 'fce25a9768',
        'harmonicAssessment': '9597607074',
        'impedanceDialog': 'da54b3ca8e',
        'importFeederLayout': '337701ebb3',
        'importLayoutDialog': '645214e7fb',
        'importRadialLayout': '812ccab2e0',
        'index': '732a0618b9',
        'lineBaseDialog': '5c12745262',
        'lineDcDialog': 'd1f01e8ff6',
        'lineLibraryDialog': 'd739e1cd00',
        'loadDcDialog': '3d3efb82de',
        'loadDialog': 'bcce12655b',
        'loadFlow': '159d86db52',
        'loadflowOpenDss': '684cfa65ee',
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
        'map/mapInitializer': '8322887964',
        'map/mapToElectricalModel': 'af0b3eea8b',
        'map/mapUtils': 'e206492a5f',
        'map/placeSearch': '462a49c076',
        'map/selectionPanel': '748d566c86',
        'map/sidebarResize': '56fec4072b',
        'measurementDialog': '20a085e61f',
        'menuSearch': 'b47b0fd8d8',
        'microgrid/CommunePicker': 'b1ea939c3f',
        'microgrid/MicrogridMap': '9e20479e19',
        'microgrid/ResultsPage': 'f0ce341504',
        'microgrid/charts': '9e901fea05',
        'microgrid/communeData': '0e0777cfba',
        'microgrid/designModel': '0e0d2b76e5',
        'microgrid/designReport': '9e404d3441',
        'microgrid/networkLayout': 'eec9969d15',
        'microgrid/singleLine': '569bf5a7b7',
        'microgridDesign': '2a183a8d52',
        'missingValuesDialog': 'abab1407de',
        'mobileNotice': '9b53772fbc',
        'modelFiles': 'f714b612f3',
        'motorDialog': '1192dccaee',
        'motorStarting': '3834eea232',
        'navigatorMap': '476f482064',
        'networkLayout': '694e2963e5',
        'networkStudies/charts': '9496f6a6da',
        'networkStudies/definitions': 'b4ccb1d889',
        'networkStudies/diagramLabels': '4e06e13442',
        'networkStudy': '9996057d57',
        'networkVariants': 'a0df506608',
        'offshoreWindDesign': 'b403948bff',
        'optimalPowerFlow': '080b250664',
        'overvoltageCascade': '62efcce5de',
        'owfDesign/CableLoadingPanel': '0c385b60eb',
        'owfDesign/CableRoutesPanel': '13c8e3dc1e',
        'owfDesign/DesignProgress': 'c059db5e33',
        'owfDesign/ExportCableCount': 'd92d61f8f9',
        'owfDesign/HarmonicDataPanel': '7236146df5',
        'owfDesign/PublicAreasPanel': 'd20c4b50a3',
        'owfDesign/RecalculatePanel': 'ff659583cc',
        'owfDesign/ReportPanel': '084ada55ed',
        'owfDesign/ResultsPage': '51e21fd836',
        'owfDesign/SingleLinePanel': '30ebe485dc',
        'owfDesign/cableRouteData': '4475cbd048',
        'owfDesign/cableRouting': '14f7eb328c',
        'owfDesign/designCharts': '0c9770cf65',
        'owfDesign/designLayout': '60d581a50e',
        'owfDesign/designModel': '8ee7edbd6c',
        'owfDesign/designReport': '03b9adee51',
        'owfDesign/designToModel': '382aee380d',
        'owfDesign/geoImport': 'e398bf17db',
        'owfDesign/publicAreas': '4da136a534',
        'owfDesign/publicAreasData': '63caee3f5c',
        'owfDesign/singleLine': '89ac8b6344',
        'owfDesign/siteGuide': '97a781cf30',
        'owfDesign/turbineCapability': 'fc5070dca4',
        'owfDesign/wordReport': '8ef02e18d0',
        'pages/auth-callback': '57280e775a',
        'pages/cancel': '00c47722e9',
        'pages/forgot-password': '22f816bafe',
        'pages/login': 'fa1b945b36',
        'pages/reset-password': 'e0c826afe6',
        'pages/subscription': '9ccf9e80e9',
        'pages/success': 'e5a13d24fe',
        'performance-metrics': '29e06c0fbd',
        'performance-optimizer': 'dd11c1beed',
        'powerFactoryExport': 'c8dce4b7e9',
        'print/drawings': '705116e320',
        'print/picture': '1c7f32793b',
        'print/printWindow': 'e279b90166',
        'print/sheet': 'f422c79d42',
        'protectionCoordination': 'be966abf2f',
        'resizableDialogs': '8b800ebb4d',
        'results/closeResultPanels': '9908aefdb0',
        'results/contingencyViolations': '2aa433824b',
        'results/engineeringReport': '540893fa32',
        'results/faultCurrentWaveform': '49e5020f91',
        'results/flowArrows': '63eb29b866',
        'results/flowDirectionVisualization': 'e3773d939e',
        'results/lineCurrentCharacteristic': 'beb9292ab3',
        'results/loadFlowAnimation': 'b67d1cd547',
        'results/loadFlowColouring': 'd0d8d4ea88',
        'results/networkHealthDashboard': 'e8007a3f09',
        'results/resultAge': 'd7cf76715a',
        'results/resultBoxes': 'f242cc0814',
        'results/resultFigures': '6e869c75a9',
        'results/resultLayout': '9ded2cd127',
        'results/resultTableData': '643be3b251',
        'results/resultTables': 'f83683bddd',
        'results/resultUndo': '383a392726',
        'results/scenarioCompare': '830889bef6',
        'results/timeSeriesPlayback': '4d7704d80b',
        'rpcAnalysis': '257ba203d5',
        'safe-performance-optimizer': 'ededd5aa02',
        'shortCircuit': 'b038cfc7f7',
        'shuntReactorDialog': '48f10d873b',
        'sidebarInsert': '1a96dd2bda',
        'simulateOtherFeatureRequest': '0f8c73729a',
        'singlePhaseImport': 'eb41983ce4',
        'sourceDcDialog': '824d872cda',
        'startWindow/startWindow': '837ed54c2d',
        'staticGeneratorDialog': '3fd4337884',
        'statusBar/statusBar': '9b1a819d7b',
        'storageDialog': 'e7bee51f1c',
        'studyNeeds': 'cf9d0a27f5',
        'studyReport': '226c6e256d',
        'supportingFunctions': '3ed80b672a',
        'sw-register': 'ed9fb9e8e4',
        'switchDialog': '284c6797aa',
        'templateGallery': 'c47cb9e114',
        'third-party-optimizer': '5931c7a3a2',
        'threeWindingTransformerBaseDialog': '6a8d096839',
        'threeWindingTransformerLibraryDialog': 'd0283606d3',
        'timeSeriesSimulation': '1a5cc2dee3',
        'transformerBaseDialog': 'ddb4aecc87',
        'transformerLibraryDialog': '0177a198d9',
        'transientStability': '6b4cf09e98',
        'utils/applyLoadFlowResults': '4048cbdbe1',
        'utils/attributeUtils': '7e12db0907',
        'utils/autoInitOptimizers': '675eaccc9a',
        'utils/batchDOM': '2a6b81210e',
        'utils/bessPreliminarySldResults': '4dae4b6ec5',
        'utils/busbarLeads': '52148de930',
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
        'utils/connectionRules': '1e1bc3e602',
        'utils/darkDiagram': '0b18a19982',
        'utils/devLog': 'd72973e05e',
        'utils/diagnosticElementResolve': 'fd2fb03cd0',
        'utils/diagramColours': 'a9c30be429',
        'utils/dialogBracketGroup': '6393ad5de0',
        'utils/dialogHelper': '59e734e628',
        'utils/dialogKeyboard': 'e5f8591b2a',
        'utils/dialogStyles': 'c6070de861',
        'utils/docxWriter': '3de1258aba',
        'utils/domCache': '4f00b64461',
        'utils/drawingFrame': '17c684fb8b',
        'utils/drawioGlobalsBridge': '27aa0a13a0',
        'utils/economicTabHelper': 'a1fd8841d0',
        'utils/elementNames': '559f677298',
        'utils/elementTooltip': '95fd155892',
        'utils/engineCompatibility': 'a04164bb2b',
        'utils/faultLocationMarkers': '54b6cb7877',
        'utils/gridInitializer': '4cbfc23ba9',
        'utils/gridUtils': '6c3ab719e9',
        'utils/harmonicAssessmentCharts': '19cebd127f',
        'utils/harmonicLimits': 'b082b410ea',
        'utils/harmonicOperatingPoint': '586f6d0093',
        'utils/harmonicSpectrumChart': 'e8c368e7bd',
        'utils/harmonicSpectrumToggleUi': '47862226c8',
        'utils/htmlEscape': '82651b2fd5',
        'utils/inServiceCellStyle': '594274239c',
        'utils/labelSizes': 'cc58b53a16',
        'utils/largeDiagrams': '9411d404e6',
        'utils/lazyLabelBounds': '1d3dc124eb',
        'utils/loadHarmonicSpectrumTriStateUi': '42f48fb46e',
        'utils/machineQCapabilityPreview': '607b420675',
        'utils/missingValues': 'd1ec5cfa27',
        'utils/mxSvgCanvasEmptyImageFix': 'a29952b6ef',
        'utils/nameplates': '36ea8937c1',
        'utils/networkCells': '26063fe5fe',
        'utils/networkDataPreparation': 'df4934a44a',
        'utils/networkPreparation': '35fd2bb5b5',
        'utils/openDssElements': '1dc313aba6',
        'utils/openDssOnly': '6f166bbb68',
        'utils/opfCostCurrency': '4b987f56a3',
        'utils/overviewPicture': '3c39884434',
        'utils/pageVisibilityManager': 'dcde982567',
        'utils/pandapowerLineIndex': 'c4dd80883e',
        'utils/parkControllerCollect': '7d88c08193',
        'utils/performanceMonitor': 'e40e4d3839',
        'utils/performanceTracker': 'a0878deb89',
        'utils/performanceUtils': 'bb1336c2fa',
        'utils/pqLineCurrent': '523f7c3517',
        'utils/pqOverloadCheck': 'd863f5c44c',
        'utils/qCapabilityVoltageDependent': '012c8ab2db',
        'utils/readableInk': '8577853697',
        'utils/scFaultBuses': 'b77e030b03',
        'utils/selectionLook': '8cf28bae75',
        'utils/shortCircuitDiagramColour': 'c3565ee70a',
        'utils/simulationProgressOverlay': 'da74fa9ffa',
        'utils/singlePhasePandapowerGuard': 'e00281c1f5',
        'utils/snapshotStore': '3451b31487',
        'utils/stencilScriptLoader': '7c990cf23e',
        'utils/storageQCapability': '157c5a644c',
        'utils/studyCheck': 'b0518ff429',
        'utils/studyColours': '8c748c23c0',
        'utils/studyForms': '79e5ac4282',
        'utils/studySettingsMemory': '1ec3e23719',
        'utils/styledAlert': 'e68663084e',
        'utils/supply': '160f2b9d6e',
        'utils/symbolImage': '9e718c9c3c',
        'utils/tabKeyboard': '96e7c9d84e',
        'utils/timeSeriesProfiles': '27917e95cc',
        'utils/transformerDatasheetChecker': '17e4ae2e85',
        'utils/transformerDatasheetParser': '0ebf7f0011',
        'utils/transformerTerminalLabels': '6385805064',
        'utils/transformerVectorGroupSymbol': '17cc49f433',
        'utils/twoTerminals': '8f1994c54d',
        'utils/unitNames': '88e16ee453',
        'utils/vectorDrawing': 'ecaa69fcf6',
        'utils/voltageFill': '69b77d3462',
        'utils/voltageLevels': 'a25dcbf8f5',
        'utils/voltageLevelsInput': '9f42f4e965',
        'utils/warmLoadFlow': '43baaa0f12',
        'utils/windTurbineControllerApply': '7cf5b58980',
        'utils/xlsxReader': 'a34e5ae354',
        'utils/xlsxWriter': 'ef7f379497',
        'variantModel': 'd684491bde',
        'voltageStability': '7e920f1482',
        'vscDialog': 'db274bcb03',
        'wardDialog': 'a231ecb0db',
        'weakGridConnection': 'a86e6e374c',
        'windTurbineDialog': '383e0b37b4',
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
            'networkStudy',
            'networkVariants',
            'elementSpreadsheet',
            'studyReport',
            'cimImport',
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

