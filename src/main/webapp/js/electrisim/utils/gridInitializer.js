// gridInitializer.js - Initializes all grid options and makes them globally available

// Import all grid options
import { gridOptionsAsymmetricLoad } from '../asymmetricLoadDialog.js?v=6c35aaff00';
import { gridOptionsAsymmetricStaticGenerator } from '../asymmetricStaticGeneratorDialog.js?v=09b64d156a';
import { gridOptionsBus } from '../busDialog.js?v=d0d2c0b232';
import { gridOptionsCapacitor } from '../capacitorDialog.js?v=eeeafd09da';
import { gridOptionsDCLine } from '../dcLineDialog.js?v=1312cc7f54';
import { gridOptionsExtendedWard } from '../extendedWardDialog.js?v=99ae1080cb';
import { gridOptionsGenerator } from '../generatorDialog.js?v=a378c402c2';
import { gridOptionsImpedance } from '../impedanceDialog.js?v=1a11398595';
import { gridOptionsLineBaseDialog } from '../lineBaseDialog.js?v=400b4f6df3';
import { gridOptionsLineLibrary } from '../lineLibraryDialog.js?v=d739e1cd00';
import { gridOptionsLoad } from '../loadDialog.js?v=5591cb2e5e';
import { gridOptionsMotor } from '../motorDialog.js?v=d37a2ab420';
import { gridOptionsShuntReactor } from '../shuntReactorDialog.js?v=3561daccbd';
import { gridOptionsSSC } from '../SSCDialog.js?v=740757afb3';
import { gridOptionsStaticGenerator } from '../staticGeneratorDialog.js?v=d67430b719';
import { gridOptionsStorage } from '../storageDialog.js?v=577652b735';
import { gridOptionsSVC } from '../SVCDialog.js?v=0494bdb419';
import { gridOptionsTCSC } from '../TCSCDialog.js?v=819e7f9fa1';
import { gridOptionsThreeWindingTransformerBase } from '../threeWindingTransformerBaseDialog.js?v=a5b0de4d91';
import { gridOptionsThreeWindingTransformerLibrary } from '../threeWindingTransformerLibraryDialog.js?v=d0283606d3';
import { gridOptionsTransformerBase } from '../transformerBaseDialog.js?v=41a7fe81cf';
import { gridOptionsTransformerLibrary } from '../transformerLibraryDialog.js?v=0177a198d9';
import { gridOptionsWard } from '../wardDialog.js?v=2c015d1220';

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