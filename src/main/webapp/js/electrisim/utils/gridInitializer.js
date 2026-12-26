// gridInitializer.js - Initializes all grid options and makes them globally available

// Import all grid options
import { gridOptionsAsymmetricLoad } from '../asymmetricLoadDialog.js?v=5140811724';
import { gridOptionsAsymmetricStaticGenerator } from '../asymmetricStaticGeneratorDialog.js?v=6d34096d6e';
import { gridOptionsBus } from '../busDialog.js?v=33b0f82d87';
import { gridOptionsCapacitor } from '../capacitorDialog.js?v=37266d0b74';
import { gridOptionsDCLine } from '../dcLineDialog.js?v=cb52fe3a2c';
import { gridOptionsExtendedWard } from '../extendedWardDialog.js?v=283b216edc';
import { gridOptionsGenerator } from '../generatorDialog.js?v=98719e7117';
import { gridOptionsImpedance } from '../impedanceDialog.js?v=f995d3fe19';
import { gridOptionsLineBaseDialog } from '../lineBaseDialog.js?v=152cabde64';
import { gridOptionsLineLibrary } from '../lineLibraryDialog.js?v=d739e1cd00';
import { gridOptionsLoad } from '../loadDialog.js?v=7db388ea29';
import { gridOptionsMotor } from '../motorDialog.js?v=04265df7f4';
import { gridOptionsShuntReactor } from '../shuntReactorDialog.js?v=94b7ae83ab';
import { gridOptionsSSC } from '../SSCDialog.js?v=8282b1ab0d';
import { gridOptionsStaticGenerator } from '../staticGeneratorDialog.js?v=81c0ba3b97';
import { gridOptionsStorage } from '../storageDialog.js?v=277f8c7fde';
import { gridOptionsSVC } from '../SVCDialog.js?v=4ac3a76fa0';
import { gridOptionsTCSC } from '../TCSCDialog.js?v=2628fafffd';
import { gridOptionsThreeWindingTransformerBase } from '../threeWindingTransformerBaseDialog.js?v=398edf4f26';
import { gridOptionsThreeWindingTransformerLibrary } from '../threeWindingTransformerLibraryDialog.js?v=d0283606d3';
import { gridOptionsTransformerBase } from '../transformerBaseDialog.js?v=77226cd0b9';
import { gridOptionsTransformerLibrary } from '../transformerLibraryDialog.js?v=0177a198d9';
import { gridOptionsWard } from '../wardDialog.js?v=7f54990c3a';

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