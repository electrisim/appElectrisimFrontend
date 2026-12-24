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
        'Dialog': 'afb8216304',
        'LibraryDialogManager': 'e2a902446b',
        'OpenDss1phDialogs': '427dd3502d',
        'PVSystemDialog': 'f4b15110bf',
        'SSCDialog': '740757afb3',
        'SVCDialog': '0494bdb419',
        'TCSCDialog': '819e7f9fa1',
        'aiAgent/agentLoop': 'e82e3e6a06',
        'aiAgent/agentTools': '2da5cf6b89',
        'aiAgent/aiAgentPanel': '1978e4fd6e',
        'aiAgent/elementCatalog': 'c8aec95e9e',
        'aiAgent/graphEditor': 'bb0e80a5bf',
        'aiAgent/openaiClient': 'c63cfaf845',
        'applyElectrisimImportSidecar': '76871159af',
        'arcFlash': '24043783b6',
        'asymmetricLoadDialog': '6c35aaff00',
        'asymmetricStaticGeneratorDialog': '09b64d156a',
        'auth-globals': 'e62233e486',
        'autoInitEdgeOverlays': '85b44a882d',
        'b2bVscDialog': '80a2f45345',
        'bessDispatchReversal': '26cba1f935',
        'bessPlantBuilder': 'fd5d719dc9',
        'bessPreliminaryDesign': '6d6e152838',
        'bessSizing': '3cdb35e27a',
        'boot/appLoader': '915c1a2ede',
        'boot/headScripts': '1df755661b',
        'busDialog': 'd0d2c0b232',
        'cableAmpacity': '9ae58c1abc',
        'cableConstructionEditor': 'beb6cb0ecf',
        'cableLibrary': '4d76f68cd0',
        'capacitorDialog': 'eeeafd09da',
        'config/environment': 'd8318d17a9',
        'configureAttributes': 'cc44106a5f',
        'connectionHandler': '3e84da0f4b',
        'connectionLock': '47a9237d75',
        'contingencyAnalysis': '8c8e69ccfe',
        'core': '4c2bee1c4f',
        'core-readable': '280b123b23',
        'core.min': '8d1ec7fe1b',
        'dataCenterLoadLoss': '586602ab52',
        'dataCenterSiteScreening': '751ed3a480',
        'dcBusDialog': '6e2f9aadf4',
        'dcLineDialog': '1312cc7f54',
        'dgInterconnection': '0a477eb980',
        'dialogs/AnsiShortCircuitResultsDialog': '49e90313e5',
        'dialogs/ArcFlashDialog': '67629781a5',
        'dialogs/ArcFlashResultsDialog': 'e6bb22f9b9',
        'dialogs/BessDispatchReversalDialog': 'bfbba57feb',
        'dialogs/BessDispatchReversalResultsDialog': '5a20be7978',
        'dialogs/BessPreliminaryDesignDialog': 'a0430ed707',
        'dialogs/BessPreliminaryDesignResultsDialog': '0a4dbc0c4d',
        'dialogs/BessSizingDialog': 'd99b6745bb',
        'dialogs/CableAmpacityDialog': '8a1dd77255',
        'dialogs/CableAmpacityResultsDialog': 'd7c0ef2b33',
        'dialogs/CableDatasheetImportDialog': 'd0a09affe8',
        'dialogs/CapControlDialog': '340b5a8e3f',
        'dialogs/ComponentsDataDialog': '70d7ea74d6',
        'dialogs/ContingencyDialog': 'b72a16b43c',
        'dialogs/ContingencyResultsDialog': '13e285f973',
        'dialogs/DataCenterLoadLossDialog': '415598e671',
        'dialogs/DataCenterLoadLossResultsDialog': '62e33d3d14',
        'dialogs/DataCenterSiteScreeningDialog': '4105a41a0d',
        'dialogs/DataCenterSiteScreeningResultsDialog': '9b94c6eeac',
        'dialogs/DgInterconnectionDialog': '0f18bfe25e',
        'dialogs/DgInterconnectionResultsDialog': '11b3148690',
        'dialogs/DiagnosticReportDialog': 'f440f2ca40',
        'dialogs/EconomicAnalysisDialog': '4de9cff877',
        'dialogs/EconomicAnalysisResultsDialog': 'e2f2006899',
        'dialogs/EditDataDialog': 'b1fd9d8ea1',
        'dialogs/EigenvalueAnalysisDialog': '32a1911f74',
        'dialogs/EigenvalueResultsDialog': '8ad9efb8db',
        'dialogs/ExportAvailabilityDialog': 'ddbed8ed64',
        'dialogs/ExportAvailabilityResultsDialog': '0e1643d65a',
        'dialogs/GridCodePqDialog': 'c1faf84334',
        'dialogs/GridCodePqResultsDialog': '953f6fc800',
        'dialogs/GridCodeVqDialog': '6069ee0826',
        'dialogs/GridCodeVqResultsDialog': '321e141b65',
        'dialogs/GridFormingEmtDialog': '2ed19b6f6c',
        'dialogs/GridFormingEmtResultsDialog': '742f76d148',
        'dialogs/GridFormingStatcomDialog': '518b82da8e',
        'dialogs/GridFormingStatcomResultsDialog': '05f2c71f2d',
        'dialogs/HarmonicAnalysisDialog': 'bad1fdbc60',
        'dialogs/HarmonicAnalysisResultsDialog': '6240bee38c',
        'dialogs/HarmonicAssessmentDialog': 'a9298b3786',
        'dialogs/HarmonicAssessmentResultsDialog': '0d8084af2f',
        'dialogs/LoadFlowDialog': '341b018a05',
        'dialogs/MapEditorDialog': '72b9058eba',
        'dialogs/MonteCarloResultsDialog': '0389271f95',
        'dialogs/MotorStartingDialog': 'f14c6f11a8',
        'dialogs/MotorStartingResultsDialog': '21b5cef6f3',
        'dialogs/OffshoreWindDesignDialog': '76178dbafb',
        'dialogs/OpenDSSLoadFlowDialog': 'd60a2bbe04',
        'dialogs/OptimalPowerFlowDialog': 'b6a62fd6ba',
        'dialogs/OptimalPowerFlowResultsDialog': 'a54260b452',
        'dialogs/ParkControllerDialog': '00624b4786',
        'dialogs/PlantSupervisoryControllerDialog': '4db2fbd3fa',
        'dialogs/PoiFaultStudyResultsDialog': 'beba4b26e8',
        'dialogs/PowerFactoryExportDialog': '58d531eebe',
        'dialogs/ProtectionCoordinationDialog': 'bc7be89af5',
        'dialogs/ProtectionCoordinationResultsDialog': 'adfdeb9f35',
        'dialogs/RPCDialog': 'af1f93013a',
        'dialogs/RPCResultsDialog': '9b5cfc62a7',
        'dialogs/RegControlDialog': 'b5a426b1d2',
        'dialogs/ShortCircuitDialog': 'b7b5bf41f6',
        'dialogs/StorageControllerDialog': 'fcd1be5618',
        'dialogs/TimeSeriesSimulationDialog': '919b3d0f97',
        'dialogs/TimeSeriesSimulationResultsDialog': '9f7ae1a64f',
        'dialogs/TransformerDatasheetImportDialog': '68b087bcd1',
        'dialogs/TransientStabilityDialog': '443e89323f',
        'dialogs/TransientStabilityResultsDialog': 'a5fa8e6431',
        'dialogs/VoltageStabilityDialog': '576dc29fd6',
        'dialogs/VoltageStabilityRankingDialog': 'fb443d98df',
        'dialogs/VoltageStabilityResultsDialog': '240e6996bb',
        'dialogs/WeakGridConnectionDialog': '2250447e4d',
        'dialogs/WeakGridConnectionResultsDialog': 'fe260d5063',
        'dialogs/WindTurbineControllerDialog': '28bedfa2ca',
        'dialogs/WindTurbineDynamicControllerDialog': '294279848d',
        'dialogs/dialogInitializer': 'f817a21b71',
        'dialogs/openDssControlDialog': '5f0ea92e66',
        'economicAnalysis': '6f1633e2e5',
        'editorExtensions': '0494b1f4a0',
        'eigenvalueAnalysis': '6c1df478e3',
        'electricalSymbols': '929da86033',
        'elementDocking': '3061348c8e',
        'emptySheetHint': '737a1b713e',
        'ensureSubscriptionFunctions': '99777c1f1a',
        'exportAvailability': '9b3afafd95',
        'exportAvailabilityMath': '00193793ea',
        'exportAvailabilityWorkbook': 'ac89daf03f',
        'extendedWardDialog': '99ae1080cb',
        'externalGridDialog': '0618c3a04f',
        'generatorDialog': 'a378c402c2',
        'gridCodePqAnalysis': '480480ff09',
        'gridCodeVqAnalysis': '32e85eb283',
        'gridFormingEmt': 'cda642c2da',
        'gridFormingStatcom': 'f4dfdc9e27',
        'harmonicAssessment': '4ebb3bd234',
        'impedanceDialog': '1a11398595',
        'importRadialLayout': 'd81dba0bff',
        'index': '732a0618b9',
        'lineBaseDialog': '63e01e4544',
        'lineDcDialog': 'e849d1c1fe',
        'lineLibraryDialog': 'd739e1cd00',
        'loadDcDialog': '251196ce50',
        'loadDialog': '5591cb2e5e',
        'loadFlow': '2ef8020191',
        'loadflowOpenDss': '0fd1b1a86b',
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
        'map/mapInitializer': '8eeefbd2ad',
        'map/mapToElectricalModel': '6ce1f778ab',
        'map/mapUtils': 'e206492a5f',
        'map/placeSearch': '462a49c076',
        'map/selectionPanel': '748d566c86',
        'map/sidebarResize': '56fec4072b',
        'measurementDialog': '7aaa1fce6f',
        'menuSearch': 'dcfa615d7d',
        'missingValuesDialog': 'e24466ee68',
        'mobileNotice': '9b53772fbc',
        'motorDialog': 'd37a2ab420',
        'motorStarting': '477643d5e1',
        'navigatorMap': 'b97e478354',
        'offshoreWindDesign': '414a5db199',
        'optimalPowerFlow': '53e0e0b013',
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
        'owfDesign/designToModel': '1d56a4faf5',
        'owfDesign/geoImport': 'e398bf17db',
        'owfDesign/publicAreas': '4da136a534',
        'owfDesign/publicAreasData': '63caee3f5c',
        'owfDesign/singleLine': '84291bbafb',
        'owfDesign/siteGuide': '11f9b754da',
        'owfDesign/turbineCapability': 'e2453f2b60',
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
        'powerFactoryExport': 'b7ad5ceedb',
        'protectionCoordination': '0aae58c659',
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
        'results/resultBoxes': '226fe52c18',
        'results/scenarioCompare': '8928eade7d',
        'results/timeSeriesPlayback': 'c63b44749d',
        'rpcAnalysis': 'bf1842cf30',
        'safe-performance-optimizer': 'ededd5aa02',
        'shortCircuit': 'fdcfad177f',
        'shuntReactorDialog': '3561daccbd',
        'simulateOtherFeatureRequest': 'ce60705444',
        'sourceDcDialog': 'eefa2637be',
        'startDialog': '2d4d0a9325',
        'staticGeneratorDialog': 'd67430b719',
        'storageDialog': '577652b735',
        'studyNeeds': '66e562b375',
        'supportingFunctions': '8014742225',
        'sw-register': '71898d9f04',
        'switchDialog': 'f4cf63f94c',
        'templateGallery': '9ea758563c',
        'third-party-optimizer': '5931c7a3a2',
        'threeWindingTransformerBaseDialog': '3d76386e4d',
        'threeWindingTransformerLibraryDialog': 'd0283606d3',
        'timeSeriesSimulation': 'aa8c800779',
        'transformerBaseDialog': 'fef4359ad7',
        'transformerLibraryDialog': '0177a198d9',
        'transientStability': 'a5841109b3',
        'utils/applyLoadFlowResults': '775692285a',
        'utils/attributeUtils': '7e12db0907',
        'utils/autoInitOptimizers': '675eaccc9a',
        'utils/batchDOM': '2a6b81210e',
        'utils/bessPreliminarySldResults': '1d5ecb86f2',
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
        'utils/gridInitializer': '9f3fd38dac',
        'utils/gridUtils': '6c3ab719e9',
        'utils/harmonicAssessmentCharts': '19cebd127f',
        'utils/harmonicLimits': 'b082b410ea',
        'utils/harmonicOperatingPoint': 'cba5bc6026',
        'utils/harmonicSpectrumChart': 'e8c368e7bd',
        'utils/harmonicSpectrumToggleUi': '47862226c8',
        'utils/htmlEscape': '82651b2fd5',
        'utils/inServiceCellStyle': '594274239c',
        'utils/lazyLabelBounds': '80fbd35aec',
        'utils/loadHarmonicSpectrumTriStateUi': '42f48fb46e',
        'utils/machineQCapabilityPreview': 'caaea66989',
        'utils/missingValues': '985e74142e',
        'utils/mxSvgCanvasEmptyImageFix': 'a29952b6ef',
        'utils/networkDataPreparation': 'f29374a93b',
        'utils/networkPreparation': '35fd2bb5b5',
        'utils/openDssElements': '2c3b1c6115',
        'utils/openDssOnly': '6f166bbb68',
        'utils/opfCostCurrency': '4b987f56a3',
        'utils/pageVisibilityManager': 'dcde982567',
        'utils/pandapowerLineIndex': '8fa7c261c0',
        'utils/parkControllerCollect': '7d88c08193',
        'utils/performanceMonitor': 'e40e4d3839',
        'utils/performanceTracker': 'a0878deb89',
        'utils/performanceUtils': 'bb1336c2fa',
        'utils/pqLineCurrent': '523f7c3517',
        'utils/pqOverloadCheck': 'd863f5c44c',
        'utils/qCapabilityVoltageDependent': '012c8ab2db',
        'utils/scFaultBuses': '0b28f0df66',
        'utils/shortCircuitDiagramColour': 'cecddcfae0',
        'utils/simulationProgressOverlay': '0dd7d29706',
        'utils/singlePhasePandapowerGuard': '396900749b',
        'utils/snapshotStore': '3451b31487',
        'utils/stencilScriptLoader': '7c990cf23e',
        'utils/storageQCapability': '334d61e42c',
        'utils/studySettingsMemory': '2b8f1fc633',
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
        'utils/windTurbineControllerApply': '5e79219158',
        'utils/xlsxWriter': 'ef7f379497',
        'voltageStability': 'd5170de137',
        'vscDialog': 'fb9eadc980',
        'wardDialog': '2c015d1220',
        'weakGridConnection': 'e381d673c0',
        'windTurbineDialog': '145b8e9239',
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

