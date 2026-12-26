// gridInitializer.js - Initializes all grid options and makes them globally available

// Import all grid options
import { gridOptionsAsymmetricLoad } from '../asymmetricLoadDialog.js?v=8eab5fef48';
import { gridOptionsAsymmetricStaticGenerator } from '../asymmetricStaticGeneratorDialog.js?v=9915b609e4';
import { gridOptionsBus } from '../busDialog.js?v=bb5a0edd10';
import { gridOptionsCapacitor } from '../capacitorDialog.js?v=cd0376f581';
import { gridOptionsDCLine } from '../dcLineDialog.js?v=c3d528ce21';
import { gridOptionsExtendedWard } from '../extendedWardDialog.js?v=e54188b0ed';
import { gridOptionsGenerator } from '../generatorDialog.js?v=9b6748b58b';
import { gridOptionsImpedance } from '../impedanceDialog.js?v=67bf2bd09c';
import { gridOptionsLineBaseDialog } from '../lineBaseDialog.js?v=4de8e078fb';
import { gridOptionsLineLibrary } from '../lineLibraryDialog.js?v=d739e1cd00';
import { gridOptionsLoad } from '../loadDialog.js?v=301511a221';
import { gridOptionsMotor } from '../motorDialog.js?v=4049e6221a';
import { gridOptionsShuntReactor } from '../shuntReactorDialog.js?v=795cf5352b';
import { gridOptionsSSC } from '../SSCDialog.js?v=56f8d1bac8';
import { gridOptionsStaticGenerator } from '../staticGeneratorDialog.js?v=c68107732e';
import { gridOptionsStorage } from '../storageDialog.js?v=d41ee7d349';
import { gridOptionsSVC } from '../SVCDialog.js?v=ddadaaace2';
import { gridOptionsTCSC } from '../TCSCDialog.js?v=30c86b299a';
import { gridOptionsThreeWindingTransformerBase } from '../threeWindingTransformerBaseDialog.js?v=3b9695884e';
import { gridOptionsThreeWindingTransformerLibrary } from '../threeWindingTransformerLibraryDialog.js?v=d0283606d3';
import { gridOptionsTransformerBase } from '../transformerBaseDialog.js?v=7382c3b628';
import { gridOptionsTransformerLibrary } from '../transformerLibraryDialog.js?v=0177a198d9';
import { gridOptionsWard } from '../wardDialog.js?v=33f6181495';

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