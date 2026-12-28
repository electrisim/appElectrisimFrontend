// gridInitializer.js - Initializes all grid options and makes them globally available

// Import all grid options
import { gridOptionsAsymmetricLoad } from '../asymmetricLoadDialog.js?v=724cf77410';
import { gridOptionsAsymmetricStaticGenerator } from '../asymmetricStaticGeneratorDialog.js?v=0fb507f87d';
import { gridOptionsBus } from '../busDialog.js?v=8b758d39d6';
import { gridOptionsCapacitor } from '../capacitorDialog.js?v=7e5a66f8f5';
import { gridOptionsDCLine } from '../dcLineDialog.js?v=2754e6042c';
import { gridOptionsExtendedWard } from '../extendedWardDialog.js?v=d5f4e75a9c';
import { gridOptionsGenerator } from '../generatorDialog.js?v=1d4d9cd063';
import { gridOptionsImpedance } from '../impedanceDialog.js?v=d89b2fc5fb';
import { gridOptionsLineBaseDialog } from '../lineBaseDialog.js?v=ec459d1294';
import { gridOptionsLineLibrary } from '../lineLibraryDialog.js?v=5adfa03d7e';
import { gridOptionsLoad } from '../loadDialog.js?v=1ae925c4c8';
import { gridOptionsMotor } from '../motorDialog.js?v=ac94f9c23e';
import { gridOptionsShuntReactor } from '../shuntReactorDialog.js?v=35ce2f93cc';
import { gridOptionsSSC } from '../SSCDialog.js?v=08ba6cb0d0';
import { gridOptionsStaticGenerator } from '../staticGeneratorDialog.js?v=043b844dd2';
import { gridOptionsStorage } from '../storageDialog.js?v=567d046015';
import { gridOptionsSVC } from '../SVCDialog.js?v=d3ef5629d6';
import { gridOptionsTCSC } from '../TCSCDialog.js?v=7bf7ecf04e';
import { gridOptionsThreeWindingTransformerBase } from '../threeWindingTransformerBaseDialog.js?v=b9def88c46';
import { gridOptionsThreeWindingTransformerLibrary } from '../threeWindingTransformerLibraryDialog.js?v=9365eb67f9';
import { gridOptionsTransformerBase } from '../transformerBaseDialog.js?v=5cbd63f30e';
import { gridOptionsTransformerLibrary } from '../transformerLibraryDialog.js?v=f47aaf90ee';
import { gridOptionsWard } from '../wardDialog.js?v=8ddcfaae85';

// Function to initialize all grid options
export function initializeGridOptions() {
    // Make all grid options globally available
    window.gridOptionsAsymmetricLoad = gridOptionsAsymmetricLoad;
    window.gridOptionsAsymmetricStaticGenerator = gridOptionsAsymmetricStaticGenerator;
    window.gridOptionsBus = gridOptionsBus;
    window.gridOptionsCapacitor = gridOptionsCapacitor;
    window.gridOptionsDCLine = gridOptionsDCLine;
    window.gridOptionsExtendedWard = gridOptionsExtendedWard;
    window.gridOptionsGenerator = gridOptionsGenerator;
    window.gridOptionsImpedance = gridOptionsImpedance;
    window.gridOptionsLineBaseDialog = gridOptionsLineBaseDialog;
    window.gridOptionsLineDialog = gridOptionsLineLibrary;
    window.gridOptionsLoad = gridOptionsLoad;
    window.gridOptionsMotor = gridOptionsMotor;
    window.gridOptionsShuntReactor = gridOptionsShuntReactor;
    window.gridOptionsSSC = gridOptionsSSC;
    window.gridOptionsStaticGenerator = gridOptionsStaticGenerator;
    window.gridOptionsStorage = gridOptionsStorage;
    window.gridOptionsSVC = gridOptionsSVC;
    window.gridOptionsTCSC = gridOptionsTCSC;
    window.gridOptionsThreeWindingTransformerBase = gridOptionsThreeWindingTransformerBase;
    window.gridOptionsThreeWindingTransformerLibrary = gridOptionsThreeWindingTransformerLibrary;
    window.gridOptionsTransformerBase = gridOptionsTransformerBase;
    window.gridOptionsTransformerLibrary = gridOptionsTransformerLibrary;
    window.gridOptionsWard = gridOptionsWard;
}

// Initialize grid options when the module loads
initializeGridOptions(); 