// gridInitializer.js - Initializes all grid options and makes them globally available

// Import all grid options
import { gridOptionsAsymmetricLoad } from '../asymmetricLoadDialog.js?v=58410dd8ff';
import { gridOptionsAsymmetricStaticGenerator } from '../asymmetricStaticGeneratorDialog.js?v=b83ff83d93';
import { gridOptionsBus } from '../busDialog.js?v=3cd47c0773';
import { gridOptionsCapacitor } from '../capacitorDialog.js?v=13cc4adfac';
import { gridOptionsDCLine } from '../dcLineDialog.js?v=a8934d82c4';
import { gridOptionsExtendedWard } from '../extendedWardDialog.js?v=75814cc9d6';
import { gridOptionsGenerator } from '../generatorDialog.js?v=52cd184ab0';
import { gridOptionsImpedance } from '../impedanceDialog.js?v=c6719b7efa';
import { gridOptionsLineBaseDialog } from '../lineBaseDialog.js?v=32c3ad1737';
import { gridOptionsLineLibrary } from '../lineLibraryDialog.js?v=5adfa03d7e';
import { gridOptionsLoad } from '../loadDialog.js?v=0f8208ef43';
import { gridOptionsMotor } from '../motorDialog.js?v=55dd75f2e7';
import { gridOptionsShuntReactor } from '../shuntReactorDialog.js?v=584af64fd7';
import { gridOptionsSSC } from '../SSCDialog.js?v=be9c0d7a8a';
import { gridOptionsStaticGenerator } from '../staticGeneratorDialog.js?v=c72e473dd6';
import { gridOptionsStorage } from '../storageDialog.js?v=02938162eb';
import { gridOptionsSVC } from '../SVCDialog.js?v=0e09a2e3b7';
import { gridOptionsTCSC } from '../TCSCDialog.js?v=2d9b7d79f3';
import { gridOptionsThreeWindingTransformerBase } from '../threeWindingTransformerBaseDialog.js?v=5c7b1d94cf';
import { gridOptionsThreeWindingTransformerLibrary } from '../threeWindingTransformerLibraryDialog.js?v=9365eb67f9';
import { gridOptionsTransformerBase } from '../transformerBaseDialog.js?v=621b236005';
import { gridOptionsTransformerLibrary } from '../transformerLibraryDialog.js?v=f47aaf90ee';
import { gridOptionsWard } from '../wardDialog.js?v=12e29a5fea';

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