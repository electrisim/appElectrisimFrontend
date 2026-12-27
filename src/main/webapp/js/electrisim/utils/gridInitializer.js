// gridInitializer.js - Initializes all grid options and makes them globally available

// Import all grid options
import { gridOptionsAsymmetricLoad } from '../asymmetricLoadDialog.js?v=94ecacdafa';
import { gridOptionsAsymmetricStaticGenerator } from '../asymmetricStaticGeneratorDialog.js?v=72b417a82c';
import { gridOptionsBus } from '../busDialog.js?v=c44dd841b5';
import { gridOptionsCapacitor } from '../capacitorDialog.js?v=ba894c770b';
import { gridOptionsDCLine } from '../dcLineDialog.js?v=75e17bf640';
import { gridOptionsExtendedWard } from '../extendedWardDialog.js?v=0347d68b05';
import { gridOptionsGenerator } from '../generatorDialog.js?v=8d3982a5dd';
import { gridOptionsImpedance } from '../impedanceDialog.js?v=f695695da4';
import { gridOptionsLineBaseDialog } from '../lineBaseDialog.js?v=05d8ee00ad';
import { gridOptionsLineLibrary } from '../lineLibraryDialog.js?v=d739e1cd00';
import { gridOptionsLoad } from '../loadDialog.js?v=1e02b6eb8b';
import { gridOptionsMotor } from '../motorDialog.js?v=a4c99d2712';
import { gridOptionsShuntReactor } from '../shuntReactorDialog.js?v=adc5a8c408';
import { gridOptionsSSC } from '../SSCDialog.js?v=ecc78f2c0a';
import { gridOptionsStaticGenerator } from '../staticGeneratorDialog.js?v=07e7fef414';
import { gridOptionsStorage } from '../storageDialog.js?v=c7e072af45';
import { gridOptionsSVC } from '../SVCDialog.js?v=15669d6874';
import { gridOptionsTCSC } from '../TCSCDialog.js?v=789c95240c';
import { gridOptionsThreeWindingTransformerBase } from '../threeWindingTransformerBaseDialog.js?v=a1ff1303a5';
import { gridOptionsThreeWindingTransformerLibrary } from '../threeWindingTransformerLibraryDialog.js?v=d0283606d3';
import { gridOptionsTransformerBase } from '../transformerBaseDialog.js?v=cf39f79167';
import { gridOptionsTransformerLibrary } from '../transformerLibraryDialog.js?v=0177a198d9';
import { gridOptionsWard } from '../wardDialog.js?v=8eb3ac15bf';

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