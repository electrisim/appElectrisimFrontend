// gridInitializer.js - Initializes all grid options and makes them globally available

// Import all grid options
import { gridOptionsAsymmetricLoad } from '../asymmetricLoadDialog.js?v=3dd481b12f';
import { gridOptionsAsymmetricStaticGenerator } from '../asymmetricStaticGeneratorDialog.js?v=1a0a856d24';
import { gridOptionsBus } from '../busDialog.js?v=97ed621ce0';
import { gridOptionsCapacitor } from '../capacitorDialog.js?v=546714f522';
import { gridOptionsDCLine } from '../dcLineDialog.js?v=e1330b8f95';
import { gridOptionsExtendedWard } from '../extendedWardDialog.js?v=bf954fd9df';
import { gridOptionsGenerator } from '../generatorDialog.js?v=26a3356131';
import { gridOptionsImpedance } from '../impedanceDialog.js?v=dbd1be17fa';
import { gridOptionsLineBaseDialog } from '../lineBaseDialog.js?v=6211e12728';
import { gridOptionsLineLibrary } from '../lineLibraryDialog.js?v=5adfa03d7e';
import { gridOptionsLoad } from '../loadDialog.js?v=835838410f';
import { gridOptionsMotor } from '../motorDialog.js?v=08c72da763';
import { gridOptionsShuntReactor } from '../shuntReactorDialog.js?v=624db2ad52';
import { gridOptionsSSC } from '../SSCDialog.js?v=962d306233';
import { gridOptionsStaticGenerator } from '../staticGeneratorDialog.js?v=3479c1ac22';
import { gridOptionsStorage } from '../storageDialog.js?v=054a4ee64d';
import { gridOptionsSVC } from '../SVCDialog.js?v=fabd22f5d2';
import { gridOptionsTCSC } from '../TCSCDialog.js?v=132684c37f';
import { gridOptionsThreeWindingTransformerBase } from '../threeWindingTransformerBaseDialog.js?v=a357c19023';
import { gridOptionsThreeWindingTransformerLibrary } from '../threeWindingTransformerLibraryDialog.js?v=9365eb67f9';
import { gridOptionsTransformerBase } from '../transformerBaseDialog.js?v=365dd59112';
import { gridOptionsTransformerLibrary } from '../transformerLibraryDialog.js?v=f47aaf90ee';
import { gridOptionsWard } from '../wardDialog.js?v=0dd8d54d63';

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