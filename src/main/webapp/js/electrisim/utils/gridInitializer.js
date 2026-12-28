// gridInitializer.js - Initializes all grid options and makes them globally available

// Import all grid options
import { gridOptionsAsymmetricLoad } from '../asymmetricLoadDialog.js?v=f2fb22ca9f';
import { gridOptionsAsymmetricStaticGenerator } from '../asymmetricStaticGeneratorDialog.js?v=1e309e22b2';
import { gridOptionsBus } from '../busDialog.js?v=1cff9c1e2f';
import { gridOptionsCapacitor } from '../capacitorDialog.js?v=228552e999';
import { gridOptionsDCLine } from '../dcLineDialog.js?v=d460d00dfe';
import { gridOptionsExtendedWard } from '../extendedWardDialog.js?v=a2f6b49b21';
import { gridOptionsGenerator } from '../generatorDialog.js?v=e169f8e4c5';
import { gridOptionsImpedance } from '../impedanceDialog.js?v=f87f470d0e';
import { gridOptionsLineBaseDialog } from '../lineBaseDialog.js?v=30c381c2bf';
import { gridOptionsLineLibrary } from '../lineLibraryDialog.js?v=d739e1cd00';
import { gridOptionsLoad } from '../loadDialog.js?v=58a3b8a95f';
import { gridOptionsMotor } from '../motorDialog.js?v=c340216ca1';
import { gridOptionsShuntReactor } from '../shuntReactorDialog.js?v=97ec58ff72';
import { gridOptionsSSC } from '../SSCDialog.js?v=8267618e20';
import { gridOptionsStaticGenerator } from '../staticGeneratorDialog.js?v=b5fb8be7ba';
import { gridOptionsStorage } from '../storageDialog.js?v=d0d2d95466';
import { gridOptionsSVC } from '../SVCDialog.js?v=a4f34f75d1';
import { gridOptionsTCSC } from '../TCSCDialog.js?v=1d21f2c890';
import { gridOptionsThreeWindingTransformerBase } from '../threeWindingTransformerBaseDialog.js?v=5c18fbb4fc';
import { gridOptionsThreeWindingTransformerLibrary } from '../threeWindingTransformerLibraryDialog.js?v=d0283606d3';
import { gridOptionsTransformerBase } from '../transformerBaseDialog.js?v=ea293bdf6f';
import { gridOptionsTransformerLibrary } from '../transformerLibraryDialog.js?v=0177a198d9';
import { gridOptionsWard } from '../wardDialog.js?v=3625bd06aa';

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