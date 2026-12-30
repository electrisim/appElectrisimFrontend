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
        'aiAgent/aiAgentPanel': 'f355905452',
        'aiAgent/elementCatalog': '0c68905214',
        'aiAgent/graphEditor': '0daedb2dd9',
        'aiAgent/openaiClient': 'c63cfaf845',
        'applyElectrisimImportSidecar': 'c0ff9b67fd',
        'arcFlash': 'ad98357b88',
        'arcFlashLabels': '5a62e2d75d',
        'arrange/arrange': 'fcf24edde8',
        'arrange/groups': '56693a3bde',
        'arrange/index': '35ceefeb90',
        'arrange/notes': '99842d8911',
        'arrange/readNetwork': '1137a5b438',
        'asymmetricLoadDialog': '51d319a677',
        'asymmetricStaticGeneratorDialog': '45cfd89fdd',
        'auth-globals': 'e62233e486',
        'autoConnect/clickToAdd': '8217359b7e',
        'autoConnect/copies': '88755897f9',
        'autoConnect/index': '7bac0c62cc',
        'autoConnect/plans': '9189c7bf5d',
        'autoConnect/rules': '181acf5847',
        'autoConnect/scene': '7cfd68fb99',
        'autoConnect/straightWires': 'd9c5272298',
        'autoInitEdgeOverlays': '85b44a882d',
        'b2bVscDialog': '06c47a6d64',
        'bessDispatchReversal': '1a7e98b9f2',
        'bessPlantBuilder': 'aaa8bb4a09',
        'bessPreliminaryDesign': '9f600cc67c',
        'bessSizing': '9255c95842',
        'boot/appLoader': '843c98efbb',
        'boot/headScripts': '8fee206b69',
        'browserFiles': 'fb20c5e21a',
        'busDialog': '5014d73bf9',
        'cableAmpacity': '7fb8570929',
        'cableConstructionEditor': 'beb6cb0ecf',
        'cableLibrary': '4d76f68cd0',
        'capacitorDialog': '8c0b5d2a7e',
        'cimImport': 'f8f26b3370',
        'config/environment': 'd8318d17a9',
        'configureAttributes': '412f6d6634',
        'connectionHandler': '3e84da0f4b',
        'connectionLock': '7a0c18ace0',
        'contingencyAnalysis': 'c223dff184',
        'core': '4c2bee1c4f',
        'core-readable': '280b123b23',
        'core.min': '8d1ec7fe1b',
        'dataCenterLoadLoss': 'a8bd74dc9d',
        'dataCenterSiteScreening': '0cda9b9b08',
        'dcBusDialog': '67dcf99200',
        'dcLineDialog': '59bd89ff2e',
        'dgInterconnection': '0076300dd2',
        'dialogs/AnsiShortCircuitResultsDialog': '894f6179b5',
        'dialogs/ArcFlashDialog': 'b4ce3b170d',
        'dialogs/ArcFlashResultsDialog': '94f0271171',
        'dialogs/BessDispatchReversalDialog': 'a35d9e453d',
        'dialogs/BessDispatchReversalResultsDialog': '18f3e082fe',
        'dialogs/BessPreliminaryDesignDialog': 'b35f040678',
        'dialogs/BessPreliminaryDesignResultsDialog': '5c91dc3334',
        'dialogs/BessSizingDialog': '80a140b0d7',
        'dialogs/CableAmpacityDialog': '78cf9dd912',
        'dialogs/CableAmpacityResultsDialog': '5384e19203',
        'dialogs/CableDatasheetImportDialog': 'd0a09affe8',
        'dialogs/CapControlDialog': '1fbea21a8e',
        'dialogs/ComponentsDataDialog': '4e3bf00a70',
        'dialogs/ContingencyDialog': '3b1e21fb5c',
        'dialogs/ContingencyResultsDialog': 'a5aa702c03',
        'dialogs/DataCenterLoadLossDialog': '5fe950e990',
        'dialogs/DataCenterLoadLossResultsDialog': 'e86ef14ce8',
        'dialogs/DataCenterSiteScreeningDialog': '433fa7f268',
        'dialogs/DataCenterSiteScreeningResultsDialog': '1e758451fe',
        'dialogs/DgInterconnectionDialog': '404accb211',
        'dialogs/DgInterconnectionResultsDialog': 'c337b54d46',
        'dialogs/DiagnosticReportDialog': 'f5b7f9d5e2',
        'dialogs/EconomicAnalysisDialog': '981b7059f9',
        'dialogs/EconomicAnalysisResultsDialog': '4973289043',
        'dialogs/EditDataDialog': '0187882e5c',
        'dialogs/EigenvalueAnalysisDialog': '44bbebf667',
        'dialogs/EigenvalueResultsDialog': '208c135a11',
        'dialogs/ExportAvailabilityDialog': '610e77c7a0',
        'dialogs/ExportAvailabilityResultsDialog': '6b512c64dc',
        'dialogs/GridCodePqDialog': '6e1c280aea',
        'dialogs/GridCodePqResultsDialog': '2f97bf07fe',
        'dialogs/GridCodeVqDialog': 'b176e10f00',
        'dialogs/GridCodeVqResultsDialog': 'a978096baf',
        'dialogs/GridFormingEmtDialog': '8d377d3f15',
        'dialogs/GridFormingEmtResultsDialog': 'c9e9bee306',
        'dialogs/GridFormingStatcomDialog': 'b335c36ca7',
        'dialogs/GridFormingStatcomResultsDialog': '3bd3fee970',
        'dialogs/HarmonicAnalysisDialog': 'fffc1ee028',
        'dialogs/HarmonicAnalysisResultsDialog': '0d72a32d50',
        'dialogs/HarmonicAssessmentDialog': '28d48258db',
        'dialogs/HarmonicAssessmentResultsDialog': '5f4f5633eb',
        'dialogs/LoadFlowDialog': '25efd1e639',
        'dialogs/MapEditorDialog': 'fef32d882d',
        'dialogs/MicrogridDesignDialog': 'ead20665db',
        'dialogs/MonteCarloResultsDialog': 'b8f3d0841e',
        'dialogs/MotorStartingDialog': '38b88829b8',
        'dialogs/MotorStartingResultsDialog': '9980d93c36',
        'dialogs/NetworkStudyDialog': '731bd2ac99',
        'dialogs/NetworkStudyResultsDialog': '2bd0d95ef8',
        'dialogs/OffshoreWindDesignDialog': '3ddd8ef979',
        'dialogs/OpenDSSLoadFlowDialog': '526a3019d3',
        'dialogs/OptimalPowerFlowDialog': '2b696711aa',
        'dialogs/OptimalPowerFlowResultsDialog': '4337e111b7',
        'dialogs/OvervoltageCascadeDialog': 'a345e2b83c',
        'dialogs/OvervoltageCascadeResultsDialog': 'fd14569b8c',
        'dialogs/ParkControllerDialog': 'a03ea85325',
        'dialogs/PlantSupervisoryControllerDialog': '08ab7bd8a6',
        'dialogs/PoiFaultStudyResultsDialog': '2bddf3d5d3',
        'dialogs/PowerFactoryExportDialog': '8272401b26',
        'dialogs/ProtectionCoordinationDialog': '13d5547612',
        'dialogs/ProtectionCoordinationResultsDialog': '8d65a902f7',
        'dialogs/RPCDialog': '4991290e7a',
        'dialogs/RPCResultsDialog': 'ab9364f574',
        'dialogs/RegControlDialog': 'a36ccf1b3a',
        'dialogs/ShortCircuitDialog': 'e372fedcbd',
        'dialogs/StorageControllerDialog': '6ed1d6429d',
        'dialogs/TimeSeriesSimulationDialog': '00d79f9dc8',
        'dialogs/TimeSeriesSimulationResultsDialog': '18c18dc811',
        'dialogs/TransformerDatasheetImportDialog': '68b087bcd1',
        'dialogs/TransientAnalysisDialog': '09b8a0e59d',
        'dialogs/TransientAnalysisResultsDialog': 'c51dc1fd06',
        'dialogs/TransientStabilityResultsDialog': '30e7678af4',
        'dialogs/VoltageStabilityDialog': '93aded402d',
        'dialogs/VoltageStabilityRankingDialog': '15ce2fde31',
        'dialogs/VoltageStabilityResultsDialog': '1409267e59',
        'dialogs/WeakGridConnectionDialog': '2999b0702d',
        'dialogs/WeakGridConnectionResultsDialog': 'ef1e0a6690',
        'dialogs/WindTurbineControllerDialog': '1af3700096',
        'dialogs/WindTurbineDynamicControllerDialog': 'fc2bd12c6b',
        'dialogs/dialogInitializer': '1c59f7870b',
        'dialogs/openDssControlDialog': '3542d1908f',
        'economicAnalysis': '0ca0d641a5',
        'editorExtensions': 'cf1976347c',
        'eigenvalueAnalysis': '77c3535767',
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
        'elementSpreadsheet': '78399b95d1',
        'ensureSubscriptionFunctions': '99777c1f1a',
        'exportAvailability': 'b746adbfd2',
        'exportAvailabilityMath': '00193793ea',
        'exportAvailabilityWorkbook': 'ac89daf03f',
        'extendedWardDialog': 'f3ea799a3d',
        'externalGridDialog': '947cc812f1',
        'generatorDialog': 'cac4c21a1a',
        'gridCodePqAnalysis': '1a81ac664b',
        'gridCodeVqAnalysis': 'aa10bf9b24',
        'gridFormingEmt': '069622f35e',
        'gridFormingStatcom': '1d23d9fd05',
        'harmonicAssessment': '8f338fe08d',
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
        'loadFlow': '875384bcf1',
        'loadflowOpenDss': 'f2e5a28538',
        'loginsubscription/auth-handler': '1e4f156b63',
        'loginsubscription/freeTier': 'd67732fb0e',
        'loginsubscription/maintenance-mode': '7aa1f890aa',
        'loginsubscription/newsletter': '457ea03e0f',
        'loginsubscription/stripe': '87b9a28054',
        'loginsubscription/stripe-subscription': '9e975e0155',
        'loginsubscription/subscribeIntent': '60517b19b1',
        'map/ArrayCablePanel': '234b669e40',
        'map/MapEditor': 'c36dd453a4',
        'map/arrayCables': '7768f04b10',
        'map/farmLayout': '7d09e2e87d',
        'map/mapDom': 'f81fa3089c',
        'map/mapInitializer': '246c476aa3',
        'map/mapToElectricalModel': '5c87535250',
        'map/mapUtils': 'e6b3bcc053',
        'map/placeSearch': '462a49c076',
        'map/powerInfrastructure': 'f7e0bbdcbe',
        'map/selectionPanel': '748d566c86',
        'map/sidebarResize': '56fec4072b',
        'measurementDialog': '20a085e61f',
        'menuSearch': 'b47b0fd8d8',
        'microgrid/CommunePicker': 'b1ea939c3f',
        'microgrid/MicrogridMap': '005978fb8c',
        'microgrid/ResultsPage': '53ef452512',
        'microgrid/charts': '6a2365f5cd',
        'microgrid/communeData': '0e0777cfba',
        'microgrid/designModel': '2a0fd9680d',
        'microgrid/designReport': '1dc12a668a',
        'microgrid/networkLayout': 'eec9969d15',
        'microgrid/singleLine': '91efec5aa2',
        'microgridDesign': 'cc02b4cc6f',
        'missingValuesDialog': 'abab1407de',
        'mobileNotice': '9b53772fbc',
        'modelFiles': 'f714b612f3',
        'motorDialog': '1192dccaee',
        'motorStarting': 'e6f7017af3',
        'navigatorMap': '476f482064',
        'networkLayout': '694e2963e5',
        'networkStudies/charts': '9496f6a6da',
        'networkStudies/definitions': 'b4ccb1d889',
        'networkStudies/diagramLabels': '4e06e13442',
        'networkStudy': 'ac12ea557e',
        'networkVariants': 'a5becb6c7a',
        'offshoreWindDesign': 'e7f690d3ca',
        'optimalPowerFlow': '6aefb84ae6',
        'overvoltageCascade': 'e89a8fc0f8',
        'owfDesign/CableLoadingPanel': 'b70c1a1c5b',
        'owfDesign/CableRoutesPanel': 'e77429c552',
        'owfDesign/CompliancePanel': 'a2b3e683fc',
        'owfDesign/DesignProgress': 'f7ff490ad1',
        'owfDesign/DrillingsPanel': 'e856ac3d98',
        'owfDesign/ExportCableCount': '9f6856769e',
        'owfDesign/FurtherPanel': '23baf4528b',
        'owfDesign/HarmonicDataPanel': 'f9cdf17db4',
        'owfDesign/PhaseBar': '0d03652cbd',
        'owfDesign/PlotRoutesPanel': 'a48f63aa73',
        'owfDesign/PublicAreasPanel': '74ab35bdae',
        'owfDesign/RecalculatePanel': '4578885ff5',
        'owfDesign/ReportPanel': '94a95bcd06',
        'owfDesign/ResultsPage': '0886809c48',
        'owfDesign/SingleLinePanel': '75b7e2dbca',
        'owfDesign/SubstationPlotPanel': '80776f64ab',
        'owfDesign/cableRouteData': 'e2c610719f',
        'owfDesign/cableRouting': '56df56efab',
        'owfDesign/designCharts': '1334011d20',
        'owfDesign/designLayout': '6960236b35',
        'owfDesign/designModel': '551919801f',
        'owfDesign/designReport': 'f4862e5ab8',
        'owfDesign/designStudies': '04df774450',
        'owfDesign/designToModel': '3ccc50fdff',
        'owfDesign/drillings': 'e0ec425eef',
        'owfDesign/furtherStudies': 'e587824ca9',
        'owfDesign/geoImport': '30bf79ac1f',
        'owfDesign/loadProfile': '4101333f79',
        'owfDesign/plotRouting': 'a053b9d3a5',
        'owfDesign/plotSites': '86a35368a4',
        'owfDesign/publicAreas': 'ebff0e1a66',
        'owfDesign/publicAreasData': 'acbdc97dc0',
        'owfDesign/singleLine': 'c6bcec7ae4',
        'owfDesign/siteGuide': '9cc483fdbc',
        'owfDesign/turbineCapability': 'fc5070dca4',
        'owfDesign/wordReport': 'f775312466',
        'pages/auth-callback': '57280e775a',
        'pages/cancel': '00c47722e9',
        'pages/forgot-password': '22f816bafe',
        'pages/login': 'fa1b945b36',
        'pages/reset-password': 'e0c826afe6',
        'pages/subscription': '9ccf9e80e9',
        'pages/success': 'e5a13d24fe',
        'performance-metrics': '29e06c0fbd',
        'performance-optimizer': 'dd11c1beed',
        'powerFactoryExport': 'c829e43eb3',
        'print/drawings': 'c5a4057853',
        'print/picture': 'e1c72ad570',
        'print/printWindow': '6eba1a1c6f',
        'print/sheet': 'f422c79d42',
        'protectionCoordination': '1e9d2b2f56',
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
        'results/resultAge': '38614554ee',
        'results/resultBoxes': 'f242cc0814',
        'results/resultFigures': '6e869c75a9',
        'results/resultLayout': '9ded2cd127',
        'results/resultTableData': '643be3b251',
        'results/resultTables': 'f83683bddd',
        'results/resultUndo': '383a392726',
        'results/scenarioCompare': '830889bef6',
        'results/timeSeriesPlayback': '4d7704d80b',
        'rpcAnalysis': 'e665260f36',
        'safe-performance-optimizer': 'ededd5aa02',
        'shortCircuit': '203ba7e92a',
        'shuntReactorDialog': '48f10d873b',
        'sidebarInsert': '1a96dd2bda',
        'simulateOtherFeatureRequest': '0f8c73729a',
        'singlePhaseImport': '1d9db5f882',
        'sourceDcDialog': '824d872cda',
        'startWindow/startWindow': '837ed54c2d',
        'staticGeneratorDialog': '3fd4337884',
        'statusBar/statusBar': '3ec607fa8d',
        'storageDialog': 'e7bee51f1c',
        'studyNeeds': 'cf9d0a27f5',
        'studyReport': '226c6e256d',
        'supportingFunctions': '3ed80b672a',
        'sw-register': 'ed9fb9e8e4',
        'switchDialog': '284c6797aa',
        'templateGallery': 'c47cb9e114',
        'third-party-optimizer': '5931c7a3a2',
        'threeWindingTransformerBaseDialog': 'b52cf4dfb0',
        'threeWindingTransformerLibraryDialog': 'd0283606d3',
        'timeSeriesSimulation': 'e440ef6524',
        'transformerBaseDialog': '55f6de1415',
        'transformerLibraryDialog': '0177a198d9',
        'transientStability': 'ee53063eea',
        'utils/applyLoadFlowResults': '4048cbdbe1',
        'utils/attributeUtils': '7e12db0907',
        'utils/autoInitOptimizers': '675eaccc9a',
        'utils/batchDOM': '2a6b81210e',
        'utils/bessPreliminarySldResults': '0ab04e435c',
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
        'utils/gridInitializer': 'b163ad3738',
        'utils/gridUtils': '6c3ab719e9',
        'utils/harmonicAssessmentCharts': '19cebd127f',
        'utils/harmonicLimits': 'b082b410ea',
        'utils/harmonicOperatingPoint': '194f163a20',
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
        'utils/networkCells': '2283694c7e',
        'utils/networkDataPreparation': 'd93197ff06',
        'utils/networkPreparation': '35fd2bb5b5',
        'utils/openDssElements': 'f1566221fa',
        'utils/openDssOnly': '6f166bbb68',
        'utils/opfCostCurrency': '4b987f56a3',
        'utils/overviewPicture': '3c39884434',
        'utils/pageVisibilityManager': 'dcde982567',
        'utils/pandapowerLineIndex': 'e3e3640ef9',
        'utils/parkControllerCollect': '7d88c08193',
        'utils/performanceMonitor': 'e40e4d3839',
        'utils/performanceTracker': 'a0878deb89',
        'utils/performanceUtils': 'bb1336c2fa',
        'utils/pqLineCurrent': '523f7c3517',
        'utils/pqOverloadCheck': 'd863f5c44c',
        'utils/qCapabilityVoltageDependent': '012c8ab2db',
        'utils/readableInk': '8577853697',
        'utils/scFaultBuses': 'ac1072d7bc',
        'utils/selectionLook': 'fc21c6c091',
        'utils/shortCircuitDiagramColour': 'c3565ee70a',
        'utils/simulationProgressOverlay': 'da74fa9ffa',
        'utils/singlePhasePandapowerGuard': 'e00281c1f5',
        'utils/snapshotStore': '3451b31487',
        'utils/stencilScriptLoader': '7c990cf23e',
        'utils/storageQCapability': '157c5a644c',
        'utils/studyCheck': '6c5d395087',
        'utils/studyColours': '8c748c23c0',
        'utils/studyForms': '79e5ac4282',
        'utils/studySettingsMemory': '1ec3e23719',
        'utils/styledAlert': 'e68663084e',
        'utils/supply': 'eec2abc464',
        'utils/symbolImage': '9e718c9c3c',
        'utils/tabKeyboard': '96e7c9d84e',
        'utils/timeSeriesProfiles': '27917e95cc',
        'utils/transformerDatasheetChecker': '17e4ae2e85',
        'utils/transformerDatasheetParser': '0ebf7f0011',
        'utils/transformerTerminalLabels': '0e43970e25',
        'utils/transformerVectorGroupSymbol': '17cc49f433',
        'utils/twoTerminals': '8f1994c54d',
        'utils/unitNames': '88e16ee453',
        'utils/vectorDrawing': 'ecaa69fcf6',
        'utils/voltageFill': '0336d1d902',
        'utils/voltageLevels': 'a25dcbf8f5',
        'utils/voltageLevelsInput': '9f42f4e965',
        'utils/warmLoadFlow': '43baaa0f12',
        'utils/windTurbineControllerApply': '7cf5b58980',
        'utils/xlsxReader': 'a34e5ae354',
        'utils/xlsxWriter': 'ef7f379497',
        'variantModel': 'd684491bde',
        'voltageStability': '6bde552767',
        'vscDialog': 'f77111910c',
        'wardDialog': 'a231ecb0db',
        'weakGridConnection': '92175302ee',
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

