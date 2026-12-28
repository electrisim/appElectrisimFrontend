// cimImport.js - File > Import CIM (CGMES): sends the chosen XML or ZIP files to the backend and builds the diagram
import ENV from './config/environment.js?v=d8318d17a9';
import { showImportReport } from './modelFiles.js?v=f714b612f3';

const LIMIT_MB = 60;

function base64Of(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
        reader.onerror = () => reject(new Error(`${file.name} cannot be read.`));
        reader.readAsDataURL(file);
    });
}

export async function readCimFiles(files, graph) {
    if (files.reduce((sum, f) => sum + f.size, 0) > LIMIT_MB * 1e6) throw new Error(`The files are larger than ${LIMIT_MB} MB together.`);
    const payload = { files: await Promise.all(files.map(async (f) => ({ name: f.name, data: await base64Of(f) }))) };
    const response = await fetch(`${ENV.backendUrl}/import-grid-file`, { method: 'POST', headers: { 'Content-Type': 'application/json;charset=UTF-8' }, body: JSON.stringify(payload) });
    const text = await response.text();
    let model = null;
    try { model = JSON.parse(text); } catch (e) { /* not JSON */ }
    if (!response.ok || !model || model.error) throw new Error(model?.error || 'The server did not accept the files.');
    const drawn = await window.buildDiagramFromModelJson(graph, model);
    if (drawn !== false) showImportReport(model._object?.electrisim_import_report);
    return drawn !== false;
}

export function importCim(editorUi, graph) {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.accept = '.zip,.xml';
    input.onchange = async () => {
        const files = [...input.files];
        if (!files.length) return;
        const spinning = editorUi?.spinner?.spin?.(document.body, 'Reading the CIM files');
        try {
            await readCimFiles(files, graph);
            if (spinning) editorUi.spinner.stop();
        } catch (e) {
            if (spinning) editorUi.spinner.stop();
            alert(`The CIM files could not be imported.\n\n${e.message || e}`);
        }
    };
    input.click();
}

globalThis.importCim = importCim;
