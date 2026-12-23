// gridInitializer.js - Initializes all grid options and makes them globally available

// Import all grid options
import { gridOptionsAsymmetricLoad } from '../asymmetricLoadDialog.js?v=1e1853ed5f';
import { gridOptionsAsymmetricStaticGenerator } from '../asymmetricStaticGeneratorDialog.js?v=0d721d343e';
import { gridOptionsBus } from '../busDialog.js?v=15b7a331a5';
import { gridOptionsCapacitor } from '../capacitorDialog.js?v=ac47fd023c';
import { gridOptionsDCLine } from '../dcLineDialog.js?v=a31db12794';
import { gridOptionsExtendedWard } from '../extendedWardDialog.js?v=20b0b9b545';
import { gridOptionsGenerator } from '../generatorDialog.js?v=fc34cd0331';
import { gridOptionsImpedance } from '../impedanceDialog.js?v=f8580f7c6d';
import { gridOptionsLineBaseDialog } from '../lineBaseDialog.js?v=725c587997';
import { gridOptionsLineLibrary } from '../lineLibraryDialog.js?v=d739e1cd00';
import { gridOptionsLoad } from '../loadDialog.js?v=2af3eeb304';
import { gridOptionsMotor } from '../motorDialog.js?v=e4054e0521';
import { gridOptionsShuntReactor } from '../shuntReactorDialog.js?v=bf6a83e25f';
import { gridOptionsSSC } from '../SSCDialog.js?v=b66120695f';
import { gridOptionsStaticGenerator } from '../staticGeneratorDialog.js?v=25e69e6861';
import { gridOptionsStorage } from '../storageDialog.js?v=5f64aa4428';
import { gridOptionsSVC } from '../SVCDialog.js?v=8a290dee04';
import { gridOptionsTCSC } from '../TCSCDialog.js?v=85af13d24d';
import { gridOptionsThreeWindingTransformerBase } from '../threeWindingTransformerBaseDialog.js?v=368355ce95';
import { gridOptionsThreeWindingTransformerLibrary } from '../threeWindingTransformerLibraryDialog.js?v=d0283606d3';
import { gridOptionsTransformerBase } from '../transformerBaseDialog.js?v=d9f7ceb659';
import { gridOptionsTransformerLibrary } from '../transformerLibraryDialog.js?v=0177a198d9';
import { gridOptionsWard } from '../wardDialog.js?v=4dabda079b';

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