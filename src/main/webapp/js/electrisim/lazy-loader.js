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
        'Dialog': '5fa3f2c1a1',
        'LibraryDialogManager': '29ecab4294',
        'OpenDss1phDialogs': '6730ff9f2a',
        'PVSystemDialog': 'f9979e0832',
        'SSCDialog': 'b66120695f',
        'SVCDialog': '8a290dee04',
        'TCSCDialog': '85af13d24d',
        'aiAgent/agentLoop': '4737d05e0c',
        'aiAgent/agentTools': '60d91abe7a',
        'aiAgent/aiAgentPanel': '6b03ceb58a',
        'aiAgent/elementCatalog': '9098e6ee36',
        'aiAgent/graphEditor': 'ddc1400740',
        'aiAgent/openaiClient': 'c63cfaf845',
        'applyElectrisimImportSidecar': '699b83ce36',
        'arcFlash': 'b9f2732d0e',
        'asymmetricLoadDialog': '1e1853ed5f',
        'asymmetricStaticGeneratorDialog': '0d721d343e',
        'auth-globals': 'e62233e486',
        'autoInitEdgeOverlays': '85b44a882d',
        'b2bVscDialog': '3e3fadfb07',
        'bessDispatchReversal': 'ea0e5c8ec3',
        'bessPlantBuilder': 'e390347827',
        'bessPreliminaryDesign': '1826f84d8c',
        'bessSizing': '0e237f09db',
        'boot/appLoader': 'f3d3a14e1b',
        'boot/headScripts': 'bbc119f0a2',
        'busDialog': '15b7a331a5',
        'cableAmpacity': '0044ff4179',
        'cableConstructionEditor': 'beb6cb0ecf',
        'cableLibrary': '4d76f68cd0',
        'capacitorDialog': 'ac47fd023c',
        'config/environment': 'd8318d17a9',
        'configureAttributes': '8c403e8877',
        'connectionHandler': '3e84da0f4b',
        'connectionLock': '94c9c50e9c',
        'contingencyAnalysis': 'fc06705911',
        'core': '4c2bee1c4f',
        'core-readable': '280b123b23',
        'core.min': '8d1ec7fe1b',
        'dataCenterLoadLoss': '869b3eba3c',
        'dataCenterSiteScreening': 'e47783b654',
        'dcBusDialog': '97f1496d86',
        'dcLineDialog': 'a31db12794',
        'dgInterconnection': 'ddf44fc4bf',
        'dialogs/AnsiShortCircuitResultsDialog': '8e508a5301',
        'dialogs/ArcFlashDialog': '6ecd4c6ad8',
        'dialogs/ArcFlashResultsDialog': '5431069c5b',
        'dialogs/BessDispatchReversalDialog': '175a521d80',
        'dialogs/BessDispatchReversalResultsDialog': '41ba7ec58e',
        'dialogs/BessPreliminaryDesignDialog': 'e99333c97e',
        'dialogs/BessPreliminaryDesignResultsDialog': '7d7b848acc',
        'dialogs/BessSizingDialog': 'c07f81a91e',
        'dialogs/CableAmpacityDialog': 'f51022d239',
        'dialogs/CableAmpacityResultsDialog': '1c3c7eaa0c',
        'dialogs/CableDatasheetImportDialog': 'af1198758d',
        'dialogs/CapControlDialog': '0d0dc5b883',
        'dialogs/ComponentsDataDialog': '16b1af0afa',
        'dialogs/ContingencyDialog': '1846136d6d',
        'dialogs/ContingencyResultsDialog': 'a578fd920c',
        'dialogs/DataCenterLoadLossDialog': 'cd27ae3a37',
        'dialogs/DataCenterLoadLossResultsDialog': '75739de2f7',
        'dialogs/DataCenterSiteScreeningDialog': '9240a37e67',
        'dialogs/DataCenterSiteScreeningResultsDialog': '752fd0f083',
        'dialogs/DgInterconnectionDialog': '4d586d67ea',
        'dialogs/DgInterconnectionResultsDialog': '177d5d127c',
        'dialogs/DiagnosticReportDialog': 'ece7351adc',
        'dialogs/EconomicAnalysisDialog': '3f3256eca7',
        'dialogs/EconomicAnalysisResultsDialog': 'a3d068f8c4',
        'dialogs/EditDataDialog': '7bd67b28c4',
        'dialogs/EigenvalueAnalysisDialog': 'f229a6dbf2',
        'dialogs/EigenvalueResultsDialog': '55e03d6b65',
        'dialogs/ExportAvailabilityDialog': '382e1c4ab2',
        'dialogs/ExportAvailabilityResultsDialog': 'cc52dd6a06',
        'dialogs/GridCodePqDialog': 'a6e5409d31',
        'dialogs/GridCodePqResultsDialog': '6030f032f1',
        'dialogs/GridCodeVqDialog': '28369e9465',
        'dialogs/GridCodeVqResultsDialog': '0b530ab82a',
        'dialogs/GridFormingEmtDialog': 'bfaa0b3599',
        'dialogs/GridFormingEmtResultsDialog': 'b15b3c07ed',
        'dialogs/GridFormingStatcomDialog': '8b7c2f3de6',
        'dialogs/GridFormingStatcomResultsDialog': 'fde4b933b9',
        'dialogs/HarmonicAnalysisDialog': 'e7dc191843',
        'dialogs/HarmonicAnalysisResultsDialog': '3621014131',
        'dialogs/HarmonicAssessmentDialog': '76e4849ccb',
        'dialogs/HarmonicAssessmentResultsDialog': '54a8690ec2',
        'dialogs/LoadFlowDialog': '29ddfedd17',
        'dialogs/MapEditorDialog': 'fbf2cc5148',
        'dialogs/MonteCarloResultsDialog': '69e7c454d1',
        'dialogs/MotorStartingDialog': 'd84fcd8213',
        'dialogs/MotorStartingResultsDialog': '44f1349af5',
        'dialogs/OffshoreWindDesignDialog': '771f047cc6',
        'dialogs/OpenDSSLoadFlowDialog': '6e5560b2ad',
        'dialogs/OptimalPowerFlowDialog': '61562ab81d',
        'dialogs/OptimalPowerFlowResultsDialog': 'bd746dff3f',
        'dialogs/ParkControllerDialog': 'dd7ba77685',
        'dialogs/PlantSupervisoryControllerDialog': '5a6f187c21',
        'dialogs/PoiFaultStudyResultsDialog': 'b3063d667e',
        'dialogs/PowerFactoryExportDialog': '1ef7471b51',
        'dialogs/ProtectionCoordinationDialog': 'ffac4d3b80',
        'dialogs/ProtectionCoordinationResultsDialog': 'a6d49f9dfc',
        'dialogs/RPCDialog': 'e68f554b9e',
        'dialogs/RPCResultsDialog': 'fc11ea9485',
        'dialogs/RegControlDialog': '6da1ca1c63',
        'dialogs/ShortCircuitDialog': '983d130b7d',
        'dialogs/StorageControllerDialog': '6133390b6d',
        'dialogs/TimeSeriesSimulationDialog': '97142e27f4',
        'dialogs/TimeSeriesSimulationResultsDialog': 'ff457f8f02',
        'dialogs/TransformerDatasheetImportDialog': 'd93d050b54',
        'dialogs/TransientStabilityDialog': '8c0ded278e',
        'dialogs/TransientStabilityResultsDialog': '7b77c951d6',
        'dialogs/VoltageStabilityDialog': 'e8bbea888c',
        'dialogs/VoltageStabilityRankingDialog': 'ddd46681ec',
        'dialogs/VoltageStabilityResultsDialog': 'd573349bea',
        'dialogs/WeakGridConnectionDialog': '83bbd1691a',
        'dialogs/WeakGridConnectionResultsDialog': '53e0dfcf63',
        'dialogs/WindTurbineControllerDialog': '7ee56cfb32',
        'dialogs/WindTurbineDynamicControllerDialog': 'd3a8100130',
        'dialogs/dialogInitializer': '2e087d3357',
        'economicAnalysis': '9da0ed808a',
        'editorExtensions': '043a0d8bfe',
        'eigenvalueAnalysis': 'd2a2eae710',
        'electricalSymbols': '9ee781dfca',
        'ensureSubscriptionFunctions': '99777c1f1a',
        'exportAvailability': 'a6e19db677',
        'exportAvailabilityMath': '00193793ea',
        'exportAvailabilityWorkbook': 'ac89daf03f',
        'extendedWardDialog': '20b0b9b545',
        'externalGridDialog': '9b15b86e7b',
        'generatorDialog': 'fc34cd0331',
        'gridCodePqAnalysis': '15a9fb6ad7',
        'gridCodeVqAnalysis': 'e78b777f06',
        'gridFormingEmt': '53bcdfdc15',
        'gridFormingStatcom': '4c7e419dec',
        'harmonicAssessment': '43c4dfc2a0',
        'impedanceDialog': 'f8580f7c6d',
        'importFeederLayout': '2ff4de94f4',
        'importRadialLayout': '151dfb5011',
        'index': '732a0618b9',
        'lineBaseDialog': '725c587997',
        'lineDcDialog': '21483e2ece',
        'lineLibraryDialog': 'd739e1cd00',
        'loadDcDialog': 'b28a76b26b',
        'loadDialog': '2af3eeb304',
        'loadFlow': '9c1a1010de',
        'loadflowOpenDss': '31bc51e84e',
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
        'map/mapInitializer': '3f93c693ef',
        'map/mapToElectricalModel': 'fe28b2ce4f',
        'map/mapUtils': 'e206492a5f',
        'map/placeSearch': '462a49c076',
        'map/selectionPanel': '748d566c86',
        'map/sidebarResize': '56fec4072b',
        'measurementDialog': '7f3b33cb61',
        'mobileNotice': '9b53772fbc',
        'motorDialog': 'e4054e0521',
        'motorStarting': 'b7ad30f912',
        'navigatorMap': '6bb587843d',
        'offshoreWindDesign': '753ac7857e',
        'optimalPowerFlow': 'e712e90bc2',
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
        'owfDesign/designToModel': '65dfdd9b75',
        'owfDesign/geoImport': 'e398bf17db',
        'owfDesign/publicAreas': '4da136a534',
        'owfDesign/publicAreasData': '63caee3f5c',
        'owfDesign/singleLine': '84291bbafb',
        'owfDesign/siteGuide': '11f9b754da',
        'owfDesign/turbineCapability': '4d39e7deff',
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
        'powerFactoryExport': '1d28e2b79d',
        'protectionCoordination': '9c1afd239c',
        'resizableDialogs': '32679fc7a9',
        'results/engineeringReport': '6cc45a7df6',
        'results/faultCurrentWaveform': 'defa0dd2cf',
        'results/flowDirectionVisualization': 'efb56818d2',
        'results/lineCurrentCharacteristic': '82b572f191',
        'results/loadFlowAnimation': 'a12cd03db2',
        'results/loadFlowColouring': '8007ab2e0b',
        'results/networkHealthDashboard': 'e9a0e5c274',
        'results/resultBoxes': 'c02142609c',
        'results/resultFigures': 'a4a110ce95',
        'results/resultLayout': '9ded2cd127',
        'results/scenarioCompare': '108c2e0314',
        'results/timeSeriesPlayback': '278177d205',
        'rpcAnalysis': '1d0e9cd6bc',
        'safe-performance-optimizer': 'fe0bcd0e49',
        'shortCircuit': '6fe7c9fcf1',
        'shuntReactorDialog': 'bf6a83e25f',
        'simulateOtherFeatureRequest': '718f13c7c9',
        'sourceDcDialog': '8cfe8ee059',
        'staticGeneratorDialog': '25e69e6861',
        'storageDialog': '5f64aa4428',
        'supportingFunctions': '368bef0a55',
        'sw-register': '41b67bdc1e',
        'switchDialog': '863fcff5be',
        'templateGallery': 'd9b86af906',
        'third-party-optimizer': '5931c7a3a2',
        'threeWindingTransformerBaseDialog': '75381479ad',
        'threeWindingTransformerLibraryDialog': 'd0283606d3',
        'timeSeriesSimulation': 'cb25780c30',
        'transformerBaseDialog': 'dfb1b5c9cd',
        'transformerLibraryDialog': '0177a198d9',
        'transientStability': 'f04e1b9101',
        'utils/applyLoadFlowResults': '1f37fd0d3f',
        'utils/attributeUtils': '7e12db0907',
        'utils/autoInitOptimizers': '675eaccc9a',
        'utils/batchDOM': '2a6b81210e',
        'utils/bessPreliminarySldResults': 'cbd66893fb',
        'utils/cableDatasheetChecker': '6538356454',
        'utils/cableDatasheetParser': '7b2e684583',
        'utils/calculationErrorHighlight': '8629336e0c',
        'utils/cellUtils': 'd7433109b7',
        'utils/claudeApi': '622dc66dd0',
        'utils/componentTypes': 'bc540b18b0',
        'utils/componentsDataColumnEditors': '36b9629ff0',
        'utils/confirmDialog': 'b3c99a192b',
        'utils/connectionRules': '04e3300b55',
        'utils/devLog': 'd72973e05e',
        'utils/diagnosticElementResolve': 'fd2fb03cd0',
        'utils/diagramColours': 'ec5f45e060',
        'utils/dialogBracketGroup': '6393ad5de0',
        'utils/dialogHelper': '282d5a1dc5',
        'utils/dialogStyles': '32279381c1',
        'utils/docxWriter': '3de1258aba',
        'utils/domCache': '4f00b64461',
        'utils/drawingFrame': '61663e0eac',
        'utils/drawioGlobalsBridge': '27aa0a13a0',
        'utils/economicTabHelper': 'a1fd8841d0',
        'utils/engineCompatibility': 'a04164bb2b',
        'utils/faultLocationMarkers': '621bd34936',
        'utils/gridInitializer': '092cfa1bfa',
        'utils/gridUtils': '6c3ab719e9',
        'utils/harmonicAssessmentCharts': '19cebd127f',
        'utils/harmonicLimits': 'b082b410ea',
        'utils/harmonicOperatingPoint': 'd17be1ddf7',
        'utils/harmonicSpectrumChart': 'e8c368e7bd',
        'utils/harmonicSpectrumToggleUi': '47862226c8',
        'utils/htmlEscape': '82651b2fd5',
        'utils/inServiceCellStyle': '594274239c',
        'utils/labelSizes': 'bf7de7b250',
        'utils/loadHarmonicSpectrumTriStateUi': '42f48fb46e',
        'utils/machineQCapabilityPreview': 'dd69b60fbf',
        'utils/mxSvgCanvasEmptyImageFix': 'a29952b6ef',
        'utils/nameplates': 'aa616f4458',
        'utils/networkDataPreparation': '0d481e7e38',
        'utils/networkPreparation': '35fd2bb5b5',
        'utils/opfCostCurrency': '4b987f56a3',
        'utils/pageVisibilityManager': 'dcde982567',
        'utils/pandapowerLineIndex': '6179e4f610',
        'utils/parkControllerCollect': '7d88c08193',
        'utils/performanceMonitor': 'e40e4d3839',
        'utils/performanceTracker': 'a0878deb89',
        'utils/performanceUtils': 'bb1336c2fa',
        'utils/pqLineCurrent': '523f7c3517',
        'utils/pqOverloadCheck': 'd863f5c44c',
        'utils/qCapabilityVoltageDependent': '012c8ab2db',
        'utils/scFaultBuses': 'fe5a98f191',
        'utils/shortCircuitDiagramColour': 'b3e149a154',
        'utils/simulationProgressOverlay': '1620d31d2c',
        'utils/singlePhasePandapowerGuard': '43f9a7a4f3',
        'utils/snapshotStore': '3451b31487',
        'utils/stencilScriptLoader': '7c990cf23e',
        'utils/storageQCapability': 'bfcbc9d0a2',
        'utils/studyColours': '4643376743',
        'utils/studySettingsMemory': 'e7fc0836a3',
        'utils/styledAlert': 'd57fcb94dd',
        'utils/symbolImage': '9e718c9c3c',
        'utils/timeSeriesProfiles': 'f87150760c',
        'utils/transformerDatasheetChecker': '17e4ae2e85',
        'utils/transformerDatasheetParser': '0ebf7f0011',
        'utils/transformerTerminalLabels': '9de01ce007',
        'utils/transformerVectorGroupSymbol': '17cc49f433',
        'utils/vectorDrawing': 'ecaa69fcf6',
        'utils/voltageLevels': 'a25dcbf8f5',
        'utils/voltageLevelsInput': '9f42f4e965',
        'utils/warmLoadFlow': '43baaa0f12',
        'utils/windTurbineControllerApply': '2a5053b71e',
        'utils/xlsxWriter': 'ef7f379497',
        'voltageStability': '343d21da8d',
        'vscDialog': '5c6bfa3fd2',
        'wardDialog': '4dabda079b',
        'weakGridConnection': 'b9468f0077',
        'windTurbineDialog': 'a1b3d3c37c',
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

