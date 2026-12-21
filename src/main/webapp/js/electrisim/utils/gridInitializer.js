// gridInitializer.js - Initializes all grid options and makes them globally available

// Import all grid options
import { gridOptionsAsymmetricLoad } from '../asymmetricLoadDialog.js?v=54b00b985a';
import { gridOptionsAsymmetricStaticGenerator } from '../asymmetricStaticGeneratorDialog.js?v=e250c242e3';
import { gridOptionsBus } from '../busDialog.js?v=86999b7fbc';
import { gridOptionsCapacitor } from '../capacitorDialog.js?v=11481e6abd';
import { gridOptionsDCLine } from '../dcLineDialog.js?v=534ba0cbab';
import { gridOptionsExtendedWard } from '../extendedWardDialog.js?v=ac369c9697';
import { gridOptionsGenerator } from '../generatorDialog.js?v=b80a848802';
import { gridOptionsImpedance } from '../impedanceDialog.js?v=a692f5af4e';
import { gridOptionsLineBaseDialog } from '../lineBaseDialog.js?v=12b7ce5956';
import { gridOptionsLineLibrary } from '../lineLibraryDialog.js?v=d739e1cd00';
import { gridOptionsLoad } from '../loadDialog.js?v=c189eaac3c';
import { gridOptionsMotor } from '../motorDialog.js?v=68538638ce';
import { gridOptionsShuntReactor } from '../shuntReactorDialog.js?v=3bed4d9f65';
import { gridOptionsSSC } from '../SSCDialog.js?v=71efc387cb';
import { gridOptionsStaticGenerator } from '../staticGeneratorDialog.js?v=aba9f2a96b';
import { gridOptionsStorage } from '../storageDialog.js?v=c65a596777';
import { gridOptionsSVC } from '../SVCDialog.js?v=9d48955fef';
import { gridOptionsTCSC } from '../TCSCDialog.js?v=bd5554dac1';
import { gridOptionsThreeWindingTransformerBase } from '../threeWindingTransformerBaseDialog.js?v=6adfa76562';
import { gridOptionsThreeWindingTransformerLibrary } from '../threeWindingTransformerLibraryDialog.js?v=d0283606d3';
import { gridOptionsTransformerBase } from '../transformerBaseDialog.js?v=61a650f6a7';
import { gridOptionsTransformerLibrary } from '../transformerLibraryDialog.js?v=0177a198d9';
import { gridOptionsWard } from '../wardDialog.js?v=50a5ebf327';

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