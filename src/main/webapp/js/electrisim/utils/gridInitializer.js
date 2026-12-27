// gridInitializer.js - Initializes all grid options and makes them globally available

// Import all grid options
import { gridOptionsAsymmetricLoad } from '../asymmetricLoadDialog.js?v=3284fd4df3';
import { gridOptionsAsymmetricStaticGenerator } from '../asymmetricStaticGeneratorDialog.js?v=7b1332bbc9';
import { gridOptionsBus } from '../busDialog.js?v=b3c04c88fc';
import { gridOptionsCapacitor } from '../capacitorDialog.js?v=945e1e68aa';
import { gridOptionsDCLine } from '../dcLineDialog.js?v=8f7d5e115c';
import { gridOptionsExtendedWard } from '../extendedWardDialog.js?v=39f124d963';
import { gridOptionsGenerator } from '../generatorDialog.js?v=e092c8201c';
import { gridOptionsImpedance } from '../impedanceDialog.js?v=ed862d9ce3';
import { gridOptionsLineBaseDialog } from '../lineBaseDialog.js?v=75712569bb';
import { gridOptionsLineLibrary } from '../lineLibraryDialog.js?v=d739e1cd00';
import { gridOptionsLoad } from '../loadDialog.js?v=e790770ecb';
import { gridOptionsMotor } from '../motorDialog.js?v=dc8a27be40';
import { gridOptionsShuntReactor } from '../shuntReactorDialog.js?v=0ae4ac776c';
import { gridOptionsSSC } from '../SSCDialog.js?v=8a8b7fc775';
import { gridOptionsStaticGenerator } from '../staticGeneratorDialog.js?v=e088e86ae9';
import { gridOptionsStorage } from '../storageDialog.js?v=546377381c';
import { gridOptionsSVC } from '../SVCDialog.js?v=2321f4152a';
import { gridOptionsTCSC } from '../TCSCDialog.js?v=6e699f35b7';
import { gridOptionsThreeWindingTransformerBase } from '../threeWindingTransformerBaseDialog.js?v=bb81053e51';
import { gridOptionsThreeWindingTransformerLibrary } from '../threeWindingTransformerLibraryDialog.js?v=d0283606d3';
import { gridOptionsTransformerBase } from '../transformerBaseDialog.js?v=0650714229';
import { gridOptionsTransformerLibrary } from '../transformerLibraryDialog.js?v=0177a198d9';
import { gridOptionsWard } from '../wardDialog.js?v=182e5884a4';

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