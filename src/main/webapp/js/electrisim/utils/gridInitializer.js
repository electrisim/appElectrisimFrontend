// gridInitializer.js - Initializes all grid options and makes them globally available

// Import all grid options
import { gridOptionsAsymmetricLoad } from '../asymmetricLoadDialog.js?v=58a5de1bab';
import { gridOptionsAsymmetricStaticGenerator } from '../asymmetricStaticGeneratorDialog.js?v=3939b3b0f9';
import { gridOptionsBus } from '../busDialog.js?v=b3ddc141d7';
import { gridOptionsCapacitor } from '../capacitorDialog.js?v=9d19b0fed9';
import { gridOptionsDCLine } from '../dcLineDialog.js?v=ea541b3ebb';
import { gridOptionsExtendedWard } from '../extendedWardDialog.js?v=bdf6daf59f';
import { gridOptionsGenerator } from '../generatorDialog.js?v=0321072885';
import { gridOptionsImpedance } from '../impedanceDialog.js?v=da52c06c85';
import { gridOptionsLineBaseDialog } from '../lineBaseDialog.js?v=01b79c9fe9';
import { gridOptionsLineLibrary } from '../lineLibraryDialog.js?v=5adfa03d7e';
import { gridOptionsLoad } from '../loadDialog.js?v=c275068267';
import { gridOptionsMotor } from '../motorDialog.js?v=1f057adac6';
import { gridOptionsShuntReactor } from '../shuntReactorDialog.js?v=48e868d9b1';
import { gridOptionsSSC } from '../SSCDialog.js?v=5567b30ce3';
import { gridOptionsStaticGenerator } from '../staticGeneratorDialog.js?v=509fa14ad8';
import { gridOptionsStorage } from '../storageDialog.js?v=7348b211f8';
import { gridOptionsSVC } from '../SVCDialog.js?v=943aecff85';
import { gridOptionsTCSC } from '../TCSCDialog.js?v=33d5ccdc6a';
import { gridOptionsThreeWindingTransformerBase } from '../threeWindingTransformerBaseDialog.js?v=cca6b2d393';
import { gridOptionsThreeWindingTransformerLibrary } from '../threeWindingTransformerLibraryDialog.js?v=9365eb67f9';
import { gridOptionsTransformerBase } from '../transformerBaseDialog.js?v=84e63399ac';
import { gridOptionsTransformerLibrary } from '../transformerLibraryDialog.js?v=f47aaf90ee';
import { gridOptionsWard } from '../wardDialog.js?v=f96693c364';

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