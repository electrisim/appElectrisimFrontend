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
        'Dialog': '9e1ed5877d',
        'LibraryDialogManager': 'e2a902446b',
        'OpenDss1phDialogs': 'dd74f8c421',
        'PVSystemDialog': 'd0bdcbf763',
        'SSCDialog': 'beea4ec9b3',
        'SVCDialog': 'bfe4a2329b',
        'TCSCDialog': '854f29b226',
        'aiAgent/agentLoop': 'e82e3e6a06',
        'aiAgent/agentTools': '2da5cf6b89',
        'aiAgent/aiAgentPanel': '33c96cc08f',
        'aiAgent/elementCatalog': 'c8aec95e9e',
        'aiAgent/graphEditor': '8bb202ff70',
        'aiAgent/openaiClient': 'c63cfaf845',
        'applyElectrisimImportSidecar': '699b83ce36',
        'arcFlash': '6d0225664b',
        'asymmetricLoadDialog': 'bdc277ce60',
        'asymmetricStaticGeneratorDialog': 'd72438086d',
        'auth-globals': 'e62233e486',
        'autoInitEdgeOverlays': '85b44a882d',
        'b2bVscDialog': 'cbebb09c63',
        'bessDispatchReversal': '4e178e1a43',
        'bessPlantBuilder': 'b04a8a359c',
        'bessPreliminaryDesign': '02fb9b3c31',
        'bessSizing': '763886f5dd',
        'boot/appLoader': '9cacfd1615',
        'boot/headScripts': 'fc8c7972ad',
        'busDialog': 'edbca751e4',
        'cableAmpacity': 'c29b1d01f3',
        'cableConstructionEditor': 'beb6cb0ecf',
        'cableLibrary': '4d76f68cd0',
        'capacitorDialog': '9323f9432a',
        'config/environment': 'd8318d17a9',
        'configureAttributes': '426f6d59ac',
        'connectionHandler': '3e84da0f4b',
        'connectionLock': '94c9c50e9c',
        'contingencyAnalysis': 'b37e39eb72',
        'core': '4c2bee1c4f',
        'core-readable': '280b123b23',
        'core.min': '8d1ec7fe1b',
        'dataCenterLoadLoss': '058a7a3146',
        'dataCenterSiteScreening': '5f355a52de',
        'dcBusDialog': '38eac1a1e9',
        'dcLineDialog': 'dca2cb2f36',
        'dgInterconnection': '9e42934cf0',
        'dialogs/AnsiShortCircuitResultsDialog': '49e90313e5',
        'dialogs/ArcFlashDialog': 'a99bbe881b',
        'dialogs/ArcFlashResultsDialog': 'e6bb22f9b9',
        'dialogs/BessDispatchReversalDialog': '72855308e4',
        'dialogs/BessDispatchReversalResultsDialog': '5a20be7978',
        'dialogs/BessPreliminaryDesignDialog': '2d9c2f7ef6',
        'dialogs/BessPreliminaryDesignResultsDialog': '90ea652ea5',
        'dialogs/BessSizingDialog': '3c7f268252',
        'dialogs/CableAmpacityDialog': '8ce36037cd',
        'dialogs/CableAmpacityResultsDialog': 'd7c0ef2b33',
        'dialogs/CableDatasheetImportDialog': 'af1198758d',
        'dialogs/CapControlDialog': 'bbe449a7ef',
        'dialogs/ComponentsDataDialog': '1b9d4c9aad',
        'dialogs/ContingencyDialog': '80dfcd7be4',
        'dialogs/ContingencyResultsDialog': 'a0ac2888bf',
        'dialogs/DataCenterLoadLossDialog': 'ba32237eb7',
        'dialogs/DataCenterLoadLossResultsDialog': '62e33d3d14',
        'dialogs/DataCenterSiteScreeningDialog': '4b83bc7c9c',
        'dialogs/DataCenterSiteScreeningResultsDialog': '9b94c6eeac',
        'dialogs/DgInterconnectionDialog': 'd979a61888',
        'dialogs/DgInterconnectionResultsDialog': '11b3148690',
        'dialogs/DiagnosticReportDialog': '61e1dd6bff',
        'dialogs/EconomicAnalysisDialog': 'c7aeb8b8b4',
        'dialogs/EconomicAnalysisResultsDialog': '5769b586c5',
        'dialogs/EditDataDialog': '3b4da4e902',
        'dialogs/EigenvalueAnalysisDialog': '3b1a17fe14',
        'dialogs/EigenvalueResultsDialog': '8ad9efb8db',
        'dialogs/ExportAvailabilityDialog': '0ac23fcef0',
        'dialogs/ExportAvailabilityResultsDialog': '0e1643d65a',
        'dialogs/GridCodePqDialog': '64336a70f7',
        'dialogs/GridCodePqResultsDialog': '7aac7e7658',
        'dialogs/GridCodeVqDialog': 'e62ad98c99',
        'dialogs/GridCodeVqResultsDialog': '188e213f30',
        'dialogs/GridFormingEmtDialog': '327b609689',
        'dialogs/GridFormingEmtResultsDialog': '742f76d148',
        'dialogs/GridFormingStatcomDialog': '58baeef1a0',
        'dialogs/GridFormingStatcomResultsDialog': '05f2c71f2d',
        'dialogs/HarmonicAnalysisDialog': '378897ab9c',
        'dialogs/HarmonicAnalysisResultsDialog': '6240bee38c',
        'dialogs/HarmonicAssessmentDialog': '09df71e14a',
        'dialogs/HarmonicAssessmentResultsDialog': '0d8084af2f',
        'dialogs/LoadFlowDialog': '9e23886a1a',
        'dialogs/MapEditorDialog': '1344a5c0bb',
        'dialogs/MonteCarloResultsDialog': '20b95ac389',
        'dialogs/MotorStartingDialog': '68f0ffb377',
        'dialogs/MotorStartingResultsDialog': '21b5cef6f3',
        'dialogs/OffshoreWindDesignDialog': 'a202a7788f',
        'dialogs/OpenDSSLoadFlowDialog': '393e90b802',
        'dialogs/OptimalPowerFlowDialog': 'ad0762497a',
        'dialogs/OptimalPowerFlowResultsDialog': 'a54260b452',
        'dialogs/ParkControllerDialog': '66fbb51992',
        'dialogs/PlantSupervisoryControllerDialog': 'de91ed81d6',
        'dialogs/PoiFaultStudyResultsDialog': 'beba4b26e8',
        'dialogs/PowerFactoryExportDialog': 'd5f282cabf',
        'dialogs/ProtectionCoordinationDialog': '46105dcc42',
        'dialogs/ProtectionCoordinationResultsDialog': 'adfdeb9f35',
        'dialogs/RPCDialog': '7db2a34603',
        'dialogs/RPCResultsDialog': 'eda20ab4b0',
        'dialogs/RegControlDialog': '9ea17b822f',
        'dialogs/ShortCircuitDialog': 'fb949cc690',
        'dialogs/StorageControllerDialog': '065d115a29',
        'dialogs/TimeSeriesSimulationDialog': '2da1a80681',
        'dialogs/TimeSeriesSimulationResultsDialog': 'eda89a21b2',
        'dialogs/TransformerDatasheetImportDialog': 'e9510e1e20',
        'dialogs/TransientStabilityDialog': '9b069957b9',
        'dialogs/TransientStabilityResultsDialog': 'a5fa8e6431',
        'dialogs/VoltageStabilityDialog': '85ce3c5c26',
        'dialogs/VoltageStabilityRankingDialog': 'fb443d98df',
        'dialogs/VoltageStabilityResultsDialog': '240e6996bb',
        'dialogs/WeakGridConnectionDialog': '19c2f9bcb4',
        'dialogs/WeakGridConnectionResultsDialog': 'fe260d5063',
        'dialogs/WindTurbineControllerDialog': '2e279deae8',
        'dialogs/WindTurbineDynamicControllerDialog': '6450c4e314',
        'dialogs/dialogInitializer': '7490e9ce0a',
        'economicAnalysis': '56d09ea176',
        'editorExtensions': 'eb4f5dcb46',
        'eigenvalueAnalysis': '9123b7fbc3',
        'electricalSymbols': '929da86033',
        'ensureSubscriptionFunctions': '99777c1f1a',
        'exportAvailability': '6916bd6ec1',
        'exportAvailabilityMath': '00193793ea',
        'exportAvailabilityWorkbook': 'ac89daf03f',
        'extendedWardDialog': 'c449739d21',
        'externalGridDialog': 'd295993f2e',
        'generatorDialog': '26104c1cb7',
        'gridCodePqAnalysis': 'e2b0c22c7d',
        'gridCodeVqAnalysis': '7d8997e83a',
        'gridFormingEmt': '86cf01625f',
        'gridFormingStatcom': '2b55c64d4d',
        'harmonicAssessment': 'a00e0d6dd2',
        'impedanceDialog': '308fec6578',
        'importRadialLayout': 'd81dba0bff',
        'index': '732a0618b9',
        'lineBaseDialog': 'c7c0997ff7',
        'lineDcDialog': '567ed0d90c',
        'lineLibraryDialog': 'd739e1cd00',
        'loadDcDialog': '9e19a709af',
        'loadDialog': 'e944b6d9f3',
        'loadFlow': '6926a7f0e4',
        'loadflowOpenDss': 'f490725a91',
        'loginsubscription/auth-handler': '1e4f156b63',
        'loginsubscription/freeTier': 'd67732fb0e',
        'loginsubscription/maintenance-mode': '7aa1f890aa',
        'loginsubscription/newsletter': '457ea03e0f',
        'loginsubscription/stripe': '87b9a28054',
        'loginsubscription/stripe-subscription': '5f8028106b',
        'loginsubscription/subscribeIntent': '60517b19b1',
        'map/ArrayCablePanel': '48fade67e4',
        'map/MapEditor': 'd2efb6f913',
        'map/arrayCables': '7768f04b10',
        'map/farmLayout': '7d09e2e87d',
        'map/mapDom': 'f81fa3089c',
        'map/mapInitializer': '4dab602e41',
        'map/mapToElectricalModel': '3ad696a07d',
        'map/mapUtils': 'e206492a5f',
        'map/placeSearch': '462a49c076',
        'map/selectionPanel': '748d566c86',
        'map/sidebarResize': '56fec4072b',
        'measurementDialog': '3b68194916',
        'menuSearch': 'dcfa615d7d',
        'mobileNotice': '9b53772fbc',
        'motorDialog': '81bee40f1a',
        'motorStarting': 'e1fa2acf68',
        'navigatorMap': 'b97e478354',
        'offshoreWindDesign': '861f657c39',
        'optimalPowerFlow': 'c56201ceae',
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
        'owfDesign/designToModel': '2b30857d77',
        'owfDesign/geoImport': 'e398bf17db',
        'owfDesign/publicAreas': '4da136a534',
        'owfDesign/publicAreasData': '63caee3f5c',
        'owfDesign/singleLine': '84291bbafb',
        'owfDesign/siteGuide': '11f9b754da',
        'owfDesign/turbineCapability': '18161d8563',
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
        'powerFactoryExport': '00fab2f8c2',
        'protectionCoordination': '5d6a7df26a',
        'resizableDialogs': '32679fc7a9',
        'results/closeResultPanels': '9908aefdb0',
        'results/engineeringReport': 'ad4fdbbf3d',
        'results/faultCurrentWaveform': 'fa052e6cea',
        'results/flowDirectionVisualization': '520b9ca52a',
        'results/lineCurrentCharacteristic': '82b572f191',
        'results/loadFlowAnimation': 'cf6a5bf8d5',
        'results/loadFlowColouring': '16dc6170ed',
        'results/networkHealthDashboard': 'f908b8c7cd',
        'results/resultBoxes': 'd32a33dcf6',
        'results/scenarioCompare': '90973c9eaa',
        'results/timeSeriesPlayback': 'c63b44749d',
        'rpcAnalysis': '78477d9925',
        'safe-performance-optimizer': 'ededd5aa02',
        'shortCircuit': '7101eff50f',
        'shuntReactorDialog': '42406e4e30',
        'simulateOtherFeatureRequest': 'ce60705444',
        'sourceDcDialog': 'fe13d8e89b',
        'startDialog': '2d4d0a9325',
        'staticGeneratorDialog': '4d7eebdc7a',
        'storageDialog': '663fbf344c',
        'supportingFunctions': 'efb7a5bc70',
        'sw-register': '71898d9f04',
        'switchDialog': 'b6d43ae217',
        'templateGallery': '4246cf948d',
        'third-party-optimizer': '5931c7a3a2',
        'threeWindingTransformerBaseDialog': '65538cbedd',
        'threeWindingTransformerLibraryDialog': 'd0283606d3',
        'timeSeriesSimulation': 'b2f386383a',
        'transformerBaseDialog': '5b201d13c6',
        'transformerLibraryDialog': '0177a198d9',
        'transientStability': '33f236667b',
        'utils/applyLoadFlowResults': '775692285a',
        'utils/attributeUtils': '7e12db0907',
        'utils/autoInitOptimizers': '675eaccc9a',
        'utils/batchDOM': '2a6b81210e',
        'utils/bessPreliminarySldResults': '185b910e28',
        'utils/cableDatasheetChecker': '6538356454',
        'utils/cableDatasheetParser': '7b2e684583',
        'utils/calculationErrorHighlight': '8629336e0c',
        'utils/cellUtils': 'd7433109b7',
        'utils/claudeApi': '622dc66dd0',
        'utils/componentTypes': 'bc540b18b0',
        'utils/componentsDataColumnEditors': '36b9629ff0',
        'utils/compressedRequests': '9fe0833f5c',
        'utils/confirmDialog': '29fca9f564',
        'utils/connectionRules': '04e3300b55',
        'utils/devLog': 'd72973e05e',
        'utils/diagnosticElementResolve': 'fd2fb03cd0',
        'utils/dialogBracketGroup': '6393ad5de0',
        'utils/dialogHelper': 'bfbb4be3cb',
        'utils/dialogStyles': 'bf7e8bca51',
        'utils/docxWriter': '3de1258aba',
        'utils/domCache': '4f00b64461',
        'utils/drawioGlobalsBridge': '27aa0a13a0',
        'utils/economicTabHelper': 'a1fd8841d0',
        'utils/engineCompatibility': 'a04164bb2b',
        'utils/faultLocationMarkers': '621bd34936',
        'utils/gridInitializer': 'bc712fcdc1',
        'utils/gridUtils': '6c3ab719e9',
        'utils/harmonicAssessmentCharts': '19cebd127f',
        'utils/harmonicLimits': 'b082b410ea',
        'utils/harmonicOperatingPoint': 'cac362d750',
        'utils/harmonicSpectrumChart': 'e8c368e7bd',
        'utils/harmonicSpectrumToggleUi': '47862226c8',
        'utils/htmlEscape': '82651b2fd5',
        'utils/inServiceCellStyle': '594274239c',
        'utils/lazyLabelBounds': '80fbd35aec',
        'utils/loadHarmonicSpectrumTriStateUi': '42f48fb46e',
        'utils/machineQCapabilityPreview': '450ba65baf',
        'utils/mxSvgCanvasEmptyImageFix': 'a29952b6ef',
        'utils/networkDataPreparation': '737de3b564',
        'utils/networkPreparation': '35fd2bb5b5',
        'utils/opfCostCurrency': '4b987f56a3',
        'utils/pageVisibilityManager': 'dcde982567',
        'utils/pandapowerLineIndex': 'e26e7c4ea8',
        'utils/parkControllerCollect': '7d88c08193',
        'utils/performanceMonitor': 'e40e4d3839',
        'utils/performanceTracker': 'a0878deb89',
        'utils/performanceUtils': 'bb1336c2fa',
        'utils/pqLineCurrent': '523f7c3517',
        'utils/pqOverloadCheck': 'd863f5c44c',
        'utils/qCapabilityVoltageDependent': '012c8ab2db',
        'utils/scFaultBuses': '1cde2860dc',
        'utils/shortCircuitDiagramColour': 'cecddcfae0',
        'utils/simulationProgressOverlay': '1620d31d2c',
        'utils/singlePhasePandapowerGuard': '396900749b',
        'utils/snapshotStore': '3451b31487',
        'utils/stencilScriptLoader': '7c990cf23e',
        'utils/storageQCapability': '69cac29522',
        'utils/studySettingsMemory': 'e7fc0836a3',
        'utils/styledAlert': 'd57fcb94dd',
        'utils/timeSeriesProfiles': 'f87150760c',
        'utils/transformerDatasheetChecker': '17e4ae2e85',
        'utils/transformerDatasheetParser': '0ebf7f0011',
        'utils/transformerTerminalLabels': 'd56dd34130',
        'utils/transformerVectorGroupSymbol': 'a46267a7c6',
        'utils/vectorDrawing': 'ecaa69fcf6',
        'utils/voltageLevelsInput': '9f42f4e965',
        'utils/warmLoadFlow': '43baaa0f12',
        'utils/windTurbineControllerApply': '01cd785eda',
        'utils/xlsxWriter': 'ef7f379497',
        'voltageStability': 'b18cf9ffce',
        'vscDialog': 'f4c008368b',
        'wardDialog': '64e41f85eb',
        'weakGridConnection': '16f881f9d4',
        'windTurbineDialog': '09298f8ed0',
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

