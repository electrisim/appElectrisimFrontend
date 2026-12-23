// gridInitializer.js - Initializes all grid options and makes them globally available

// Import all grid options
import { gridOptionsAsymmetricLoad } from '../asymmetricLoadDialog.js?v=bdc277ce60';
import { gridOptionsAsymmetricStaticGenerator } from '../asymmetricStaticGeneratorDialog.js?v=d72438086d';
import { gridOptionsBus } from '../busDialog.js?v=edbca751e4';
import { gridOptionsCapacitor } from '../capacitorDialog.js?v=9323f9432a';
import { gridOptionsDCLine } from '../dcLineDialog.js?v=dca2cb2f36';
import { gridOptionsExtendedWard } from '../extendedWardDialog.js?v=c449739d21';
import { gridOptionsGenerator } from '../generatorDialog.js?v=26104c1cb7';
import { gridOptionsImpedance } from '../impedanceDialog.js?v=308fec6578';
import { gridOptionsLineBaseDialog } from '../lineBaseDialog.js?v=c7c0997ff7';
import { gridOptionsLineLibrary } from '../lineLibraryDialog.js?v=d739e1cd00';
import { gridOptionsLoad } from '../loadDialog.js?v=e944b6d9f3';
import { gridOptionsMotor } from '../motorDialog.js?v=81bee40f1a';
import { gridOptionsShuntReactor } from '../shuntReactorDialog.js?v=42406e4e30';
import { gridOptionsSSC } from '../SSCDialog.js?v=beea4ec9b3';
import { gridOptionsStaticGenerator } from '../staticGeneratorDialog.js?v=4d7eebdc7a';
import { gridOptionsStorage } from '../storageDialog.js?v=663fbf344c';
import { gridOptionsSVC } from '../SVCDialog.js?v=bfe4a2329b';
import { gridOptionsTCSC } from '../TCSCDialog.js?v=854f29b226';
import { gridOptionsThreeWindingTransformerBase } from '../threeWindingTransformerBaseDialog.js?v=23914e5f51';
import { gridOptionsThreeWindingTransformerLibrary } from '../threeWindingTransformerLibraryDialog.js?v=d0283606d3';
import { gridOptionsTransformerBase } from '../transformerBaseDialog.js?v=72e8700ee4';
import { gridOptionsTransformerLibrary } from '../transformerLibraryDialog.js?v=0177a198d9';
import { gridOptionsWard } from '../wardDialog.js?v=64e41f85eb';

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