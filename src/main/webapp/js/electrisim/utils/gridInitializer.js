// gridInitializer.js - Initializes all grid options and makes them globally available

// Import all grid options
import { gridOptionsAsymmetricLoad } from '../asymmetricLoadDialog.js?v=a27c6a5f36';
import { gridOptionsAsymmetricStaticGenerator } from '../asymmetricStaticGeneratorDialog.js?v=7edeea9d12';
import { gridOptionsBus } from '../busDialog.js?v=63cc39e130';
import { gridOptionsCapacitor } from '../capacitorDialog.js?v=7e832bfc9d';
import { gridOptionsDCLine } from '../dcLineDialog.js?v=b00b7456f0';
import { gridOptionsExtendedWard } from '../extendedWardDialog.js?v=b070277b8c';
import { gridOptionsGenerator } from '../generatorDialog.js?v=ea833ba1ff';
import { gridOptionsImpedance } from '../impedanceDialog.js?v=6a7b42bd32';
import { gridOptionsLineBaseDialog } from '../lineBaseDialog.js?v=6f47c37fe3';
import { gridOptionsLineLibrary } from '../lineLibraryDialog.js?v=d739e1cd00';
import { gridOptionsLoad } from '../loadDialog.js?v=78c33811a7';
import { gridOptionsMotor } from '../motorDialog.js?v=680c61eea5';
import { gridOptionsShuntReactor } from '../shuntReactorDialog.js?v=99501abe76';
import { gridOptionsSSC } from '../SSCDialog.js?v=fdf889aa36';
import { gridOptionsStaticGenerator } from '../staticGeneratorDialog.js?v=958c8305ab';
import { gridOptionsStorage } from '../storageDialog.js?v=4378197d98';
import { gridOptionsSVC } from '../SVCDialog.js?v=cc2ee0ef05';
import { gridOptionsTCSC } from '../TCSCDialog.js?v=7fb63f2dbd';
import { gridOptionsThreeWindingTransformerBase } from '../threeWindingTransformerBaseDialog.js?v=cda3596501';
import { gridOptionsThreeWindingTransformerLibrary } from '../threeWindingTransformerLibraryDialog.js?v=d0283606d3';
import { gridOptionsTransformerBase } from '../transformerBaseDialog.js?v=6d51ab6668';
import { gridOptionsTransformerLibrary } from '../transformerLibraryDialog.js?v=0177a198d9';
import { gridOptionsWard } from '../wardDialog.js?v=341b2f0021';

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