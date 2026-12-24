// gridInitializer.js - Initializes all grid options and makes them globally available

// Import all grid options
import { gridOptionsAsymmetricLoad } from '../asymmetricLoadDialog.js?v=420eb3d826';
import { gridOptionsAsymmetricStaticGenerator } from '../asymmetricStaticGeneratorDialog.js?v=8c967a49ed';
import { gridOptionsBus } from '../busDialog.js?v=7fd3e29164';
import { gridOptionsCapacitor } from '../capacitorDialog.js?v=4165d344f0';
import { gridOptionsDCLine } from '../dcLineDialog.js?v=f49c0f0bbc';
import { gridOptionsExtendedWard } from '../extendedWardDialog.js?v=86ac12a569';
import { gridOptionsGenerator } from '../generatorDialog.js?v=55fc3cf37c';
import { gridOptionsImpedance } from '../impedanceDialog.js?v=b676818a7e';
import { gridOptionsLineBaseDialog } from '../lineBaseDialog.js?v=959e729f57';
import { gridOptionsLineLibrary } from '../lineLibraryDialog.js?v=d739e1cd00';
import { gridOptionsLoad } from '../loadDialog.js?v=1752b2af44';
import { gridOptionsMotor } from '../motorDialog.js?v=5c95662a39';
import { gridOptionsShuntReactor } from '../shuntReactorDialog.js?v=16471b7568';
import { gridOptionsSSC } from '../SSCDialog.js?v=8f91aec9ca';
import { gridOptionsStaticGenerator } from '../staticGeneratorDialog.js?v=567123185d';
import { gridOptionsStorage } from '../storageDialog.js?v=b4eb6b3166';
import { gridOptionsSVC } from '../SVCDialog.js?v=b68b2febf9';
import { gridOptionsTCSC } from '../TCSCDialog.js?v=78bcd63ce5';
import { gridOptionsThreeWindingTransformerBase } from '../threeWindingTransformerBaseDialog.js?v=b6b5d792be';
import { gridOptionsThreeWindingTransformerLibrary } from '../threeWindingTransformerLibraryDialog.js?v=d0283606d3';
import { gridOptionsTransformerBase } from '../transformerBaseDialog.js?v=17fcb15d9f';
import { gridOptionsTransformerLibrary } from '../transformerLibraryDialog.js?v=0177a198d9';
import { gridOptionsWard } from '../wardDialog.js?v=1f7b3c4567';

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