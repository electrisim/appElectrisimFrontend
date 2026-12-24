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
        'Dialog': '07a59f78d0',
        'LibraryDialogManager': 'e2a902446b',
        'OpenDss1phDialogs': '32c650d188',
        'PVSystemDialog': '2f2a15f512',
        'SSCDialog': '8f91aec9ca',
        'SVCDialog': 'b68b2febf9',
        'TCSCDialog': '78bcd63ce5',
        'aiAgent/agentLoop': 'b1e41ef7d9',
        'aiAgent/agentTools': 'd5c7d9d624',
        'aiAgent/aiAgentPanel': 'cb45659391',
        'aiAgent/elementCatalog': 'c8aec95e9e',
        'aiAgent/graphEditor': '1aaa154695',
        'aiAgent/openaiClient': 'c63cfaf845',
        'applyElectrisimImportSidecar': '1a375fe6e1',
        'arcFlash': '3030f3084c',
        'asymmetricLoadDialog': '420eb3d826',
        'asymmetricStaticGeneratorDialog': '8c967a49ed',
        'auth-globals': 'e62233e486',
        'autoInitEdgeOverlays': '85b44a882d',
        'b2bVscDialog': '0335883414',
        'bessDispatchReversal': '831361dbc6',
        'bessPlantBuilder': '68233215b9',
        'bessPreliminaryDesign': 'f7e32add2d',
        'bessSizing': '039562f1e7',
        'boot/appLoader': '2159bac384',
        'boot/headScripts': '9ccc9bdf9e',
        'busDialog': '7fd3e29164',
        'cableAmpacity': '13d393220a',
        'cableConstructionEditor': 'beb6cb0ecf',
        'cableLibrary': '4d76f68cd0',
        'capacitorDialog': '4165d344f0',
        'config/environment': 'd8318d17a9',
        'configureAttributes': '803a42cda1',
        'connectionHandler': '3e84da0f4b',
        'connectionLock': '47a9237d75',
        'contingencyAnalysis': '0ff33f362c',
        'core': '4c2bee1c4f',
        'core-readable': '280b123b23',
        'core.min': '8d1ec7fe1b',
        'dataCenterLoadLoss': '57cd3fce27',
        'dataCenterSiteScreening': '436bc88004',
        'dcBusDialog': 'e1a62c4c62',
        'dcLineDialog': 'f49c0f0bbc',
        'dgInterconnection': '36996f7f82',
        'dialogs/AnsiShortCircuitResultsDialog': '49e90313e5',
        'dialogs/ArcFlashDialog': '8828df6256',
        'dialogs/ArcFlashResultsDialog': 'e6bb22f9b9',
        'dialogs/BessDispatchReversalDialog': '28a1e8ef77',
        'dialogs/BessDispatchReversalResultsDialog': '5a20be7978',
        'dialogs/BessPreliminaryDesignDialog': 'f3b9cb3537',
        'dialogs/BessPreliminaryDesignResultsDialog': 'c2aab50d94',
        'dialogs/BessSizingDialog': 'a80f74b0c6',
        'dialogs/CableAmpacityDialog': '8a4b74f162',
        'dialogs/CableAmpacityResultsDialog': 'd7c0ef2b33',
        'dialogs/CableDatasheetImportDialog': 'd0a09affe8',
        'dialogs/CapControlDialog': '9b5fb48b9d',
        'dialogs/ComponentsDataDialog': '9280457967',
        'dialogs/ContingencyDialog': '0d8974eb58',
        'dialogs/ContingencyResultsDialog': '13e285f973',
        'dialogs/DataCenterLoadLossDialog': '665e06b9c3',
        'dialogs/DataCenterLoadLossResultsDialog': '62e33d3d14',
        'dialogs/DataCenterSiteScreeningDialog': 'ec5b0ca47d',
        'dialogs/DataCenterSiteScreeningResultsDialog': '9b94c6eeac',
        'dialogs/DgInterconnectionDialog': '94a0352457',
        'dialogs/DgInterconnectionResultsDialog': '11b3148690',
        'dialogs/DiagnosticReportDialog': 'f440f2ca40',
        'dialogs/EconomicAnalysisDialog': '95d33da50f',
        'dialogs/EconomicAnalysisResultsDialog': '6aebd43dde',
        'dialogs/EditDataDialog': 'c95ad5f068',
        'dialogs/EigenvalueAnalysisDialog': 'da8b7c9f0c',
        'dialogs/EigenvalueResultsDialog': '8ad9efb8db',
        'dialogs/ExportAvailabilityDialog': 'e0c39d79b8',
        'dialogs/ExportAvailabilityResultsDialog': '0e1643d65a',
        'dialogs/GridCodePqDialog': '0d20146b1d',
        'dialogs/GridCodePqResultsDialog': 'c2238c4bad',
        'dialogs/GridCodeVqDialog': '4e306c1723',
        'dialogs/GridCodeVqResultsDialog': '60095bf916',
        'dialogs/GridFormingEmtDialog': 'df72241dc7',
        'dialogs/GridFormingEmtResultsDialog': '742f76d148',
        'dialogs/GridFormingStatcomDialog': '552894f8f7',
        'dialogs/GridFormingStatcomResultsDialog': '05f2c71f2d',
        'dialogs/HarmonicAnalysisDialog': '5f651c6247',
        'dialogs/HarmonicAnalysisResultsDialog': '6240bee38c',
        'dialogs/HarmonicAssessmentDialog': '90169d6110',
        'dialogs/HarmonicAssessmentResultsDialog': '0d8084af2f',
        'dialogs/LoadFlowDialog': 'a83c795bd5',
        'dialogs/MapEditorDialog': 'd5b8c7ecce',
        'dialogs/MonteCarloResultsDialog': '0389271f95',
        'dialogs/MotorStartingDialog': 'c4daa16da8',
        'dialogs/MotorStartingResultsDialog': '21b5cef6f3',
        'dialogs/OffshoreWindDesignDialog': 'c9db89d3dc',
        'dialogs/OpenDSSLoadFlowDialog': '0ca44d5336',
        'dialogs/OptimalPowerFlowDialog': 'b6a62fd6ba',
        'dialogs/OptimalPowerFlowResultsDialog': 'a54260b452',
        'dialogs/ParkControllerDialog': '4ace1ff4a8',
        'dialogs/PlantSupervisoryControllerDialog': 'b72103d28d',
        'dialogs/PoiFaultStudyResultsDialog': 'beba4b26e8',
        'dialogs/PowerFactoryExportDialog': 'b74302d23d',
        'dialogs/ProtectionCoordinationDialog': 'ed55d60d29',
        'dialogs/ProtectionCoordinationResultsDialog': 'adfdeb9f35',
        'dialogs/RPCDialog': '95d03d948a',
        'dialogs/RPCResultsDialog': '4a9a135837',
        'dialogs/RegControlDialog': 'dda4e44da8',
        'dialogs/ShortCircuitDialog': 'd33e5bd2b6',
        'dialogs/StorageControllerDialog': '3db8d22119',
        'dialogs/TimeSeriesSimulationDialog': '70a9394ad8',
        'dialogs/TimeSeriesSimulationResultsDialog': '9f7ae1a64f',
        'dialogs/TransformerDatasheetImportDialog': '68b087bcd1',
        'dialogs/TransientStabilityDialog': '76c5552eb7',
        'dialogs/TransientStabilityResultsDialog': 'a5fa8e6431',
        'dialogs/VoltageStabilityDialog': '627f610d38',
        'dialogs/VoltageStabilityRankingDialog': 'fb443d98df',
        'dialogs/VoltageStabilityResultsDialog': '240e6996bb',
        'dialogs/WeakGridConnectionDialog': 'ec606ada56',
        'dialogs/WeakGridConnectionResultsDialog': 'fe260d5063',
        'dialogs/WindTurbineControllerDialog': '9af37a6e49',
        'dialogs/WindTurbineDynamicControllerDialog': 'fc52be2409',
        'dialogs/dialogInitializer': '062f2af110',
        'dialogs/openDssControlDialog': 'bcb61c1b74',
        'economicAnalysis': '694ac305da',
        'editorExtensions': '718f1fe590',
        'eigenvalueAnalysis': 'faa5d796ef',
        'electricalSymbols': '929da86033',
        'elementDocking': '3061348c8e',
        'emptySheetHint': '737a1b713e',
        'ensureSubscriptionFunctions': '99777c1f1a',
        'exportAvailability': '08c3479390',
        'exportAvailabilityMath': '00193793ea',
        'exportAvailabilityWorkbook': 'ac89daf03f',
        'extendedWardDialog': '86ac12a569',
        'externalGridDialog': '845a13a129',
        'generatorDialog': '55fc3cf37c',
        'gridCodePqAnalysis': '2da48fac11',
        'gridCodeVqAnalysis': 'f590391fba',
        'gridFormingEmt': '0a71e90866',
        'gridFormingStatcom': 'e3c62e13bc',
        'harmonicAssessment': 'bf2407e6a9',
        'impedanceDialog': 'b676818a7e',
        'importLayoutDialog': '645214e7fb',
        'importRadialLayout': 'e98337c678',
        'index': '732a0618b9',
        'lineBaseDialog': '959e729f57',
        'lineDcDialog': 'a8f6dfb435',
        'lineLibraryDialog': 'd739e1cd00',
        'loadDcDialog': 'f3c40fefae',
        'loadDialog': '1752b2af44',
        'loadFlow': '66062939c7',
        'loadflowOpenDss': '7e67f61ed5',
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
        'map/mapInitializer': '1a2054004c',
        'map/mapToElectricalModel': '1b6c545f99',
        'map/mapUtils': 'e206492a5f',
        'map/placeSearch': '462a49c076',
        'map/selectionPanel': '748d566c86',
        'map/sidebarResize': '56fec4072b',
        'measurementDialog': 'f6b22b353e',
        'menuSearch': 'dcfa615d7d',
        'missingValuesDialog': '56468765ce',
        'mobileNotice': '9b53772fbc',
        'modelFiles': '85bbb1eabf',
        'motorDialog': '5c95662a39',
        'motorStarting': '14874fdfac',
        'navigatorMap': 'b97e478354',
        'networkLayout': 'c78d12497c',
        'offshoreWindDesign': 'a0ff66c734',
        'optimalPowerFlow': 'cffa8a3e9d',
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
        'owfDesign/designToModel': '6dba15e6f1',
        'owfDesign/geoImport': 'e398bf17db',
        'owfDesign/publicAreas': '4da136a534',
        'owfDesign/publicAreasData': '63caee3f5c',
        'owfDesign/singleLine': '84291bbafb',
        'owfDesign/siteGuide': '11f9b754da',
        'owfDesign/turbineCapability': '9288248964',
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
        'powerFactoryExport': '40679b66f2',
        'protectionCoordination': 'f063cda1c9',
        'resizableDialogs': '32679fc7a9',
        'results/closeResultPanels': '9908aefdb0',
        'results/contingencyViolations': '2aa433824b',
        'results/engineeringReport': '4202535c89',
        'results/faultCurrentWaveform': 'fa052e6cea',
        'results/flowDirectionVisualization': '520b9ca52a',
        'results/lineCurrentCharacteristic': '82b572f191',
        'results/loadFlowAnimation': 'cf6a5bf8d5',
        'results/loadFlowColouring': '16dc6170ed',
        'results/networkHealthDashboard': '7584dcffb5',
        'results/resultBoxes': '995befd68d',
        'results/scenarioCompare': '8928eade7d',
        'results/timeSeriesPlayback': 'c63b44749d',
        'rpcAnalysis': 'd1d4db8eb1',
        'safe-performance-optimizer': 'ededd5aa02',
        'shortCircuit': 'a4974836b6',
        'shuntReactorDialog': '16471b7568',
        'simulateOtherFeatureRequest': 'ce60705444',
        'singlePhaseImport': 'e154a97be2',
        'sourceDcDialog': 'd22f228d39',
        'startDialog': 'eaed0aba42',
        'staticGeneratorDialog': '567123185d',
        'storageDialog': 'b4eb6b3166',
        'studyNeeds': 'c6e2b3785d',
        'supportingFunctions': 'e22d58904a',
        'sw-register': '71898d9f04',
        'switchDialog': 'cad0e7fd27',
        'templateGallery': '9ea758563c',
        'third-party-optimizer': '5931c7a3a2',
        'threeWindingTransformerBaseDialog': 'b6b5d792be',
        'threeWindingTransformerLibraryDialog': 'd0283606d3',
        'timeSeriesSimulation': '0f3a28cf1b',
        'transformerBaseDialog': '17fcb15d9f',
        'transformerLibraryDialog': '0177a198d9',
        'transientStability': '6f8fbacb92',
        'utils/applyLoadFlowResults': 'dde5a95057',
        'utils/attributeUtils': '7e12db0907',
        'utils/autoInitOptimizers': '675eaccc9a',
        'utils/batchDOM': '2a6b81210e',
        'utils/bessPreliminarySldResults': 'b03212cc3f',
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
        'utils/dialogStyles': 'bf7e8bca51',
        'utils/docxWriter': '3de1258aba',
        'utils/domCache': '4f00b64461',
        'utils/drawioGlobalsBridge': '27aa0a13a0',
        'utils/economicTabHelper': 'a1fd8841d0',
        'utils/elementNames': '87cea3f800',
        'utils/engineCompatibility': 'a04164bb2b',
        'utils/faultLocationMarkers': '621bd34936',
        'utils/gridInitializer': '3af38f7648',
        'utils/gridUtils': '6c3ab719e9',
        'utils/harmonicAssessmentCharts': '19cebd127f',
        'utils/harmonicLimits': 'b082b410ea',
        'utils/harmonicOperatingPoint': 'c945ea7ae2',
        'utils/harmonicSpectrumChart': 'e8c368e7bd',
        'utils/harmonicSpectrumToggleUi': '47862226c8',
        'utils/htmlEscape': '82651b2fd5',
        'utils/inServiceCellStyle': '594274239c',
        'utils/lazyLabelBounds': '80fbd35aec',
        'utils/loadHarmonicSpectrumTriStateUi': '42f48fb46e',
        'utils/machineQCapabilityPreview': 'c023b80419',
        'utils/missingValues': '985e74142e',
        'utils/mxSvgCanvasEmptyImageFix': 'a29952b6ef',
        'utils/networkDataPreparation': '3a81dcaadc',
        'utils/networkPreparation': '35fd2bb5b5',
        'utils/openDssElements': 'a7d24423d9',
        'utils/openDssOnly': '6f166bbb68',
        'utils/opfCostCurrency': '4b987f56a3',
        'utils/pageVisibilityManager': 'dcde982567',
        'utils/pandapowerLineIndex': 'ab97fd0441',
        'utils/parkControllerCollect': '7d88c08193',
        'utils/performanceMonitor': 'e40e4d3839',
        'utils/performanceTracker': 'a0878deb89',
        'utils/performanceUtils': 'bb1336c2fa',
        'utils/pqLineCurrent': '523f7c3517',
        'utils/pqOverloadCheck': 'd863f5c44c',
        'utils/qCapabilityVoltageDependent': '012c8ab2db',
        'utils/scFaultBuses': 'a292397a72',
        'utils/shortCircuitDiagramColour': 'cecddcfae0',
        'utils/simulationProgressOverlay': '0dd7d29706',
        'utils/singlePhasePandapowerGuard': '396900749b',
        'utils/snapshotStore': '3451b31487',
        'utils/stencilScriptLoader': '7c990cf23e',
        'utils/storageQCapability': '8b2e270b19',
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
        'utils/windTurbineControllerApply': '5192f89b67',
        'utils/xlsxWriter': 'ef7f379497',
        'voltageStability': '93fbd3a485',
        'vscDialog': 'e313861c6e',
        'wardDialog': '1f7b3c4567',
        'weakGridConnection': '4a740be819',
        'windTurbineDialog': '1822f7d4ee',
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

