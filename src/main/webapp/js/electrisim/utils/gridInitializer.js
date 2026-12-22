// gridInitializer.js - Initializes all grid options and makes them globally available

// Import all grid options
import { gridOptionsAsymmetricLoad } from '../asymmetricLoadDialog.js?v=b9271c9859';
import { gridOptionsAsymmetricStaticGenerator } from '../asymmetricStaticGeneratorDialog.js?v=4cb785f9dc';
import { gridOptionsBus } from '../busDialog.js?v=723a0e880f';
import { gridOptionsCapacitor } from '../capacitorDialog.js?v=0dee2c2f08';
import { gridOptionsDCLine } from '../dcLineDialog.js?v=ef2d8b2880';
import { gridOptionsExtendedWard } from '../extendedWardDialog.js?v=45663aa09b';
import { gridOptionsGenerator } from '../generatorDialog.js?v=3a93d92a39';
import { gridOptionsImpedance } from '../impedanceDialog.js?v=14adf60f7b';
import { gridOptionsLineBaseDialog } from '../lineBaseDialog.js?v=1fe4889739';
import { gridOptionsLineLibrary } from '../lineLibraryDialog.js?v=d739e1cd00';
import { gridOptionsLoad } from '../loadDialog.js?v=6d66f0e01a';
import { gridOptionsMotor } from '../motorDialog.js?v=5ef34d97e2';
import { gridOptionsShuntReactor } from '../shuntReactorDialog.js?v=c7446fc864';
import { gridOptionsSSC } from '../SSCDialog.js?v=3c245bd6da';
import { gridOptionsStaticGenerator } from '../staticGeneratorDialog.js?v=da16c1048c';
import { gridOptionsStorage } from '../storageDialog.js?v=af55cb418e';
import { gridOptionsSVC } from '../SVCDialog.js?v=ad33f65dea';
import { gridOptionsTCSC } from '../TCSCDialog.js?v=3cf982b212';
import { gridOptionsThreeWindingTransformerBase } from '../threeWindingTransformerBaseDialog.js?v=6edc968384';
import { gridOptionsThreeWindingTransformerLibrary } from '../threeWindingTransformerLibraryDialog.js?v=d0283606d3';
import { gridOptionsTransformerBase } from '../transformerBaseDialog.js?v=b2c46ae07e';
import { gridOptionsTransformerLibrary } from '../transformerLibraryDialog.js?v=0177a198d9';
import { gridOptionsWard } from '../wardDialog.js?v=fef1956dd8';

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