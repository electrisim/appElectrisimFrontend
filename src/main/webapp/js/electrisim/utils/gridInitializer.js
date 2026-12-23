// gridInitializer.js - Initializes all grid options and makes them globally available

// Import all grid options
import { gridOptionsAsymmetricLoad } from '../asymmetricLoadDialog.js?v=4bc91b2039';
import { gridOptionsAsymmetricStaticGenerator } from '../asymmetricStaticGeneratorDialog.js?v=c481b41be5';
import { gridOptionsBus } from '../busDialog.js?v=947f377048';
import { gridOptionsCapacitor } from '../capacitorDialog.js?v=daf7740a6d';
import { gridOptionsDCLine } from '../dcLineDialog.js?v=d419480954';
import { gridOptionsExtendedWard } from '../extendedWardDialog.js?v=aa8b7f8e4a';
import { gridOptionsGenerator } from '../generatorDialog.js?v=342896d02b';
import { gridOptionsImpedance } from '../impedanceDialog.js?v=39c2051820';
import { gridOptionsLineBaseDialog } from '../lineBaseDialog.js?v=19f430e2c3';
import { gridOptionsLineLibrary } from '../lineLibraryDialog.js?v=5adfa03d7e';
import { gridOptionsLoad } from '../loadDialog.js?v=3123ece608';
import { gridOptionsMotor } from '../motorDialog.js?v=d64da48b58';
import { gridOptionsShuntReactor } from '../shuntReactorDialog.js?v=669d406dc7';
import { gridOptionsSSC } from '../SSCDialog.js?v=8327bf076f';
import { gridOptionsStaticGenerator } from '../staticGeneratorDialog.js?v=ccb4bacebd';
import { gridOptionsStorage } from '../storageDialog.js?v=747c78c964';
import { gridOptionsSVC } from '../SVCDialog.js?v=0148487790';
import { gridOptionsTCSC } from '../TCSCDialog.js?v=e77082959a';
import { gridOptionsThreeWindingTransformerBase } from '../threeWindingTransformerBaseDialog.js?v=47facacc2b';
import { gridOptionsThreeWindingTransformerLibrary } from '../threeWindingTransformerLibraryDialog.js?v=9365eb67f9';
import { gridOptionsTransformerBase } from '../transformerBaseDialog.js?v=8e379e5588';
import { gridOptionsTransformerLibrary } from '../transformerLibraryDialog.js?v=f47aaf90ee';
import { gridOptionsWard } from '../wardDialog.js?v=110794a04a';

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