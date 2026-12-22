// gridInitializer.js - Initializes all grid options and makes them globally available

// Import all grid options
import { gridOptionsAsymmetricLoad } from '../asymmetricLoadDialog.js?v=35965aebdc';
import { gridOptionsAsymmetricStaticGenerator } from '../asymmetricStaticGeneratorDialog.js?v=27d0948192';
import { gridOptionsBus } from '../busDialog.js?v=610e39a07a';
import { gridOptionsCapacitor } from '../capacitorDialog.js?v=3f0fadc60f';
import { gridOptionsDCLine } from '../dcLineDialog.js?v=bdde1b0d8f';
import { gridOptionsExtendedWard } from '../extendedWardDialog.js?v=37ce8d3e31';
import { gridOptionsGenerator } from '../generatorDialog.js?v=703baf46cc';
import { gridOptionsImpedance } from '../impedanceDialog.js?v=5792511a69';
import { gridOptionsLineBaseDialog } from '../lineBaseDialog.js?v=087451435c';
import { gridOptionsLineLibrary } from '../lineLibraryDialog.js?v=d739e1cd00';
import { gridOptionsLoad } from '../loadDialog.js?v=2d7f3c66de';
import { gridOptionsMotor } from '../motorDialog.js?v=94a5da2671';
import { gridOptionsShuntReactor } from '../shuntReactorDialog.js?v=4b9b9b8ac9';
import { gridOptionsSSC } from '../SSCDialog.js?v=e2d93526aa';
import { gridOptionsStaticGenerator } from '../staticGeneratorDialog.js?v=06ac7c23bc';
import { gridOptionsStorage } from '../storageDialog.js?v=a8731764e8';
import { gridOptionsSVC } from '../SVCDialog.js?v=dcdae1e225';
import { gridOptionsTCSC } from '../TCSCDialog.js?v=aac4e2a098';
import { gridOptionsThreeWindingTransformerBase } from '../threeWindingTransformerBaseDialog.js?v=74368823b9';
import { gridOptionsThreeWindingTransformerLibrary } from '../threeWindingTransformerLibraryDialog.js?v=d0283606d3';
import { gridOptionsTransformerBase } from '../transformerBaseDialog.js?v=9010b485ca';
import { gridOptionsTransformerLibrary } from '../transformerLibraryDialog.js?v=0177a198d9';
import { gridOptionsWard } from '../wardDialog.js?v=ee654c845b';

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