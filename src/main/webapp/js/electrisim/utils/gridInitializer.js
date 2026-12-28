// gridInitializer.js - Initializes all grid options and makes them globally available

// Import all grid options
import { gridOptionsAsymmetricLoad } from '../asymmetricLoadDialog.js?v=51d319a677';
import { gridOptionsAsymmetricStaticGenerator } from '../asymmetricStaticGeneratorDialog.js?v=45cfd89fdd';
import { gridOptionsBus } from '../busDialog.js?v=5014d73bf9';
import { gridOptionsCapacitor } from '../capacitorDialog.js?v=8c0b5d2a7e';
import { gridOptionsDCLine } from '../dcLineDialog.js?v=59bd89ff2e';
import { gridOptionsExtendedWard } from '../extendedWardDialog.js?v=f3ea799a3d';
import { gridOptionsGenerator } from '../generatorDialog.js?v=cac4c21a1a';
import { gridOptionsImpedance } from '../impedanceDialog.js?v=da54b3ca8e';
import { gridOptionsLineBaseDialog } from '../lineBaseDialog.js?v=5c12745262';
import { gridOptionsLineLibrary } from '../lineLibraryDialog.js?v=d739e1cd00';
import { gridOptionsLoad } from '../loadDialog.js?v=bcce12655b';
import { gridOptionsMotor } from '../motorDialog.js?v=1192dccaee';
import { gridOptionsShuntReactor } from '../shuntReactorDialog.js?v=48f10d873b';
import { gridOptionsSSC } from '../SSCDialog.js?v=5c253aaad8';
import { gridOptionsStaticGenerator } from '../staticGeneratorDialog.js?v=3fd4337884';
import { gridOptionsStorage } from '../storageDialog.js?v=e7bee51f1c';
import { gridOptionsSVC } from '../SVCDialog.js?v=394a32d5b8';
import { gridOptionsTCSC } from '../TCSCDialog.js?v=5760cf6e76';
import { gridOptionsThreeWindingTransformerBase } from '../threeWindingTransformerBaseDialog.js?v=1f6b3b122c';
import { gridOptionsThreeWindingTransformerLibrary } from '../threeWindingTransformerLibraryDialog.js?v=d0283606d3';
import { gridOptionsTransformerBase } from '../transformerBaseDialog.js?v=b57fc9623d';
import { gridOptionsTransformerLibrary } from '../transformerLibraryDialog.js?v=0177a198d9';
import { gridOptionsWard } from '../wardDialog.js?v=a231ecb0db';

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