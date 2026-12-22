// gridInitializer.js - Initializes all grid options and makes them globally available

// Import all grid options
import { gridOptionsAsymmetricLoad } from '../asymmetricLoadDialog.js?v=0f18a11a58';
import { gridOptionsAsymmetricStaticGenerator } from '../asymmetricStaticGeneratorDialog.js?v=9cb7460dc4';
import { gridOptionsBus } from '../busDialog.js?v=9f83065d76';
import { gridOptionsCapacitor } from '../capacitorDialog.js?v=f52d470fee';
import { gridOptionsDCLine } from '../dcLineDialog.js?v=0370cb4122';
import { gridOptionsExtendedWard } from '../extendedWardDialog.js?v=f3bb296d20';
import { gridOptionsGenerator } from '../generatorDialog.js?v=5a2a56c517';
import { gridOptionsImpedance } from '../impedanceDialog.js?v=1502c1f007';
import { gridOptionsLineBaseDialog } from '../lineBaseDialog.js?v=5ff99435a4';
import { gridOptionsLineLibrary } from '../lineLibraryDialog.js?v=5adfa03d7e';
import { gridOptionsLoad } from '../loadDialog.js?v=6e0b8fa0b7';
import { gridOptionsMotor } from '../motorDialog.js?v=063f93eb05';
import { gridOptionsShuntReactor } from '../shuntReactorDialog.js?v=67e4471c11';
import { gridOptionsSSC } from '../SSCDialog.js?v=a042731c46';
import { gridOptionsStaticGenerator } from '../staticGeneratorDialog.js?v=c1ed54ac6e';
import { gridOptionsStorage } from '../storageDialog.js?v=511e92883f';
import { gridOptionsSVC } from '../SVCDialog.js?v=e6e07b8fa5';
import { gridOptionsTCSC } from '../TCSCDialog.js?v=616f80d21c';
import { gridOptionsThreeWindingTransformerBase } from '../threeWindingTransformerBaseDialog.js?v=ade8e33606';
import { gridOptionsThreeWindingTransformerLibrary } from '../threeWindingTransformerLibraryDialog.js?v=9365eb67f9';
import { gridOptionsTransformerBase } from '../transformerBaseDialog.js?v=07139d9aa3';
import { gridOptionsTransformerLibrary } from '../transformerLibraryDialog.js?v=f47aaf90ee';
import { gridOptionsWard } from '../wardDialog.js?v=42caa22c22';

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