// gridInitializer.js - Initializes all grid options and makes them globally available

// Import all grid options
import { gridOptionsAsymmetricLoad } from '../asymmetricLoadDialog.js?v=9947602649';
import { gridOptionsAsymmetricStaticGenerator } from '../asymmetricStaticGeneratorDialog.js?v=9f42fcf3a3';
import { gridOptionsBus } from '../busDialog.js?v=d9c7825365';
import { gridOptionsCapacitor } from '../capacitorDialog.js?v=02aff03c27';
import { gridOptionsDCLine } from '../dcLineDialog.js?v=1a2f42cc22';
import { gridOptionsExtendedWard } from '../extendedWardDialog.js?v=50c2d5887b';
import { gridOptionsGenerator } from '../generatorDialog.js?v=15680da116';
import { gridOptionsImpedance } from '../impedanceDialog.js?v=614ca9bcaa';
import { gridOptionsLineBaseDialog } from '../lineBaseDialog.js?v=296e321750';
import { gridOptionsLineLibrary } from '../lineLibraryDialog.js?v=d739e1cd00';
import { gridOptionsLoad } from '../loadDialog.js?v=9c234cfd19';
import { gridOptionsMotor } from '../motorDialog.js?v=2f7bd38b1a';
import { gridOptionsShuntReactor } from '../shuntReactorDialog.js?v=cb17f16d1e';
import { gridOptionsSSC } from '../SSCDialog.js?v=9ccaaaf953';
import { gridOptionsStaticGenerator } from '../staticGeneratorDialog.js?v=43eb7e86f8';
import { gridOptionsStorage } from '../storageDialog.js?v=762bc94d93';
import { gridOptionsSVC } from '../SVCDialog.js?v=808ce1a428';
import { gridOptionsTCSC } from '../TCSCDialog.js?v=5f08622f20';
import { gridOptionsThreeWindingTransformerBase } from '../threeWindingTransformerBaseDialog.js?v=f5afa02a64';
import { gridOptionsThreeWindingTransformerLibrary } from '../threeWindingTransformerLibraryDialog.js?v=d0283606d3';
import { gridOptionsTransformerBase } from '../transformerBaseDialog.js?v=d3b8e57a63';
import { gridOptionsTransformerLibrary } from '../transformerLibraryDialog.js?v=0177a198d9';
import { gridOptionsWard } from '../wardDialog.js?v=81c9348468';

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