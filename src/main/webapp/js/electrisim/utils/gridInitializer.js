// gridInitializer.js - Initializes all grid options and makes them globally available

// Import all grid options
import { gridOptionsAsymmetricLoad } from '../asymmetricLoadDialog.js?v=e20166f636';
import { gridOptionsAsymmetricStaticGenerator } from '../asymmetricStaticGeneratorDialog.js?v=fce1c70509';
import { gridOptionsBus } from '../busDialog.js?v=87e38854d9';
import { gridOptionsCapacitor } from '../capacitorDialog.js?v=e5c2e13d80';
import { gridOptionsDCLine } from '../dcLineDialog.js?v=0d10db436e';
import { gridOptionsExtendedWard } from '../extendedWardDialog.js?v=29c117dcb2';
import { gridOptionsGenerator } from '../generatorDialog.js?v=4c99c2acf4';
import { gridOptionsImpedance } from '../impedanceDialog.js?v=d9fe9fe128';
import { gridOptionsLineBaseDialog } from '../lineBaseDialog.js?v=2a8ca5ffee';
import { gridOptionsLineLibrary } from '../lineLibraryDialog.js?v=5adfa03d7e';
import { gridOptionsLoad } from '../loadDialog.js?v=5268549fb6';
import { gridOptionsMotor } from '../motorDialog.js?v=0560369278';
import { gridOptionsShuntReactor } from '../shuntReactorDialog.js?v=b7833a8f0d';
import { gridOptionsSSC } from '../SSCDialog.js?v=5f4ecc8969';
import { gridOptionsStaticGenerator } from '../staticGeneratorDialog.js?v=2106b8ffc8';
import { gridOptionsStorage } from '../storageDialog.js?v=3b00b78302';
import { gridOptionsSVC } from '../SVCDialog.js?v=0a64f4a5d9';
import { gridOptionsTCSC } from '../TCSCDialog.js?v=30882e4f5d';
import { gridOptionsThreeWindingTransformerBase } from '../threeWindingTransformerBaseDialog.js?v=6dd596e0ae';
import { gridOptionsThreeWindingTransformerLibrary } from '../threeWindingTransformerLibraryDialog.js?v=9365eb67f9';
import { gridOptionsTransformerBase } from '../transformerBaseDialog.js?v=604d156cc3';
import { gridOptionsTransformerLibrary } from '../transformerLibraryDialog.js?v=f47aaf90ee';
import { gridOptionsWard } from '../wardDialog.js?v=43a6966ad2';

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