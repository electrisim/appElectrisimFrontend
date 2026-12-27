// gridInitializer.js - Initializes all grid options and makes them globally available

// Import all grid options
import { gridOptionsAsymmetricLoad } from '../asymmetricLoadDialog.js?v=70d6333d30';
import { gridOptionsAsymmetricStaticGenerator } from '../asymmetricStaticGeneratorDialog.js?v=5db93ba3ce';
import { gridOptionsBus } from '../busDialog.js?v=deee828eba';
import { gridOptionsCapacitor } from '../capacitorDialog.js?v=b4c22593f5';
import { gridOptionsDCLine } from '../dcLineDialog.js?v=45f9140d19';
import { gridOptionsExtendedWard } from '../extendedWardDialog.js?v=6000f7dde1';
import { gridOptionsGenerator } from '../generatorDialog.js?v=7d5a1d2a50';
import { gridOptionsImpedance } from '../impedanceDialog.js?v=5867a52426';
import { gridOptionsLineBaseDialog } from '../lineBaseDialog.js?v=f0b200cf37';
import { gridOptionsLineLibrary } from '../lineLibraryDialog.js?v=d739e1cd00';
import { gridOptionsLoad } from '../loadDialog.js?v=a695760034';
import { gridOptionsMotor } from '../motorDialog.js?v=4fe3a1168e';
import { gridOptionsShuntReactor } from '../shuntReactorDialog.js?v=a05e7d0dcd';
import { gridOptionsSSC } from '../SSCDialog.js?v=d0ea045dcb';
import { gridOptionsStaticGenerator } from '../staticGeneratorDialog.js?v=a7f169d81d';
import { gridOptionsStorage } from '../storageDialog.js?v=3a8b987566';
import { gridOptionsSVC } from '../SVCDialog.js?v=e2af8b36d9';
import { gridOptionsTCSC } from '../TCSCDialog.js?v=860d4d6f9e';
import { gridOptionsThreeWindingTransformerBase } from '../threeWindingTransformerBaseDialog.js?v=15b6cef686';
import { gridOptionsThreeWindingTransformerLibrary } from '../threeWindingTransformerLibraryDialog.js?v=d0283606d3';
import { gridOptionsTransformerBase } from '../transformerBaseDialog.js?v=687a3ef7fe';
import { gridOptionsTransformerLibrary } from '../transformerLibraryDialog.js?v=0177a198d9';
import { gridOptionsWard } from '../wardDialog.js?v=5cbbaa8566';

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