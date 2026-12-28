/**
 * Network models of other programs: pandapower scripts and networks (.py, .json), OpenDSS circuits (.dss), PowerFactory
 * exchange files (.dgs), PSS/E cases (.raw, .rawx) and MATPOWER cases (.m). The backend converts them, supportingFunctions.js draws them.
 *
 * app.min.js calls this wherever a file comes in: File > Import, Open a file, and a file dropped on the page.
 */
import { escapeHtml } from './utils/htmlEscape.js?v=82651b2fd5';

const KINDS = {
    py: { route: '/import-pandapower', name: 'pandapower' },
    dss: { route: '/import-opendss', name: 'OpenDSS' },
    dgs: { route: '/import-network', name: 'PowerFactory', format: 'powerfactory' },
    raw: { route: '/import-network', name: 'PSS/E', format: 'psse' },
    rawx: { route: '/import-network', name: 'PSS/E', format: 'psse' },
    m: { route: '/import-network', name: 'MATPOWER', format: 'matpower' },
    uct: { route: '/import-grid-file', name: 'UCTE' },
    ucte: { route: '/import-grid-file', name: 'UCTE' },
    json: { route: '/import-network', name: 'pandapower', format: 'pandapower-json' }
};
/** Files people try that cannot be read, and what to do instead. */
const ADVICE = {
    pfd: 'A PowerFactory project (.pfd) can only be read by PowerFactory itself.\n\nIn PowerFactory, choose File > Export > DGS Format, '
        + 'file type "ASCII File (*.dgs)", and import that file here.',
    sav: 'A PSS/E saved case (.sav) can only be read by PSS/E itself.\n\nIn PSS/E, save the case as "Power Flow Raw Data" (.raw or .rawx), and import that file here.',
    mat: 'A MATLAB data file (.mat) cannot be read.\n\nSave the case in MATPOWER with savecase(\'case.m\', mpc), and import that file here.'
};

const extensionOf = (name) => (/\.([a-z0-9]+)$/i.exec(String(name || '').trim())?.[1] || '').toLowerCase();

/** True for a file this module takes care of. Many things are called .json: `content` has to say that it is a network. */
export function isModelFile(name, content) {
    const extension = extensionOf(name);
    if (extension === 'json') return typeof content === 'string' && content.slice(0, 4000).includes('"pandapowerNet"');
    return extension in KINDS || extension in ADVICE;
}

/** Text of a file. PowerFactory writes the code page of the computer, not always UTF-8: "Gdańsk" had question marks. */
export function decodeText(bytes) {
    try {
        return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch (e) {
        return new TextDecoder('windows-1252').decode(bytes);
    }
}

async function readText(content, file) {
    if (file && typeof file.arrayBuffer === 'function') {
        try {
            return decodeText(new Uint8Array(await file.arrayBuffer()));
        } catch (e) { /* the text read before will do */ }
    }
    return content;
}

const STYLE = `
.esim-import{position:fixed;top:112px;right:16px;width:400px;max-width:calc(100vw - 32px);max-height:calc(100vh - 140px);z-index:10001;display:flex;flex-direction:column;
 background:#fff;color:#1e293b;border:1px solid #cbd5e1;border-radius:12px;box-shadow:0 14px 40px rgba(15,23,42,.24);font:13px/1.45 system-ui,-apple-system,Segoe UI,sans-serif}
.esim-import header{display:flex;gap:8px;align-items:start;padding:12px 14px 8px}
.esim-import h2{flex:1;margin:0;font-size:15px;overflow-wrap:anywhere}
.esim-import .close{border:0;background:none;font-size:18px;line-height:1;cursor:pointer;color:#475569;padding:2px 6px}
.esim-import .body{overflow:auto;padding:0 14px 14px}
.esim-import p{margin:0 0 8px}
.esim-import .check{padding:8px 10px;border-radius:8px;background:#ecfdf5;color:#065f46}
.esim-import .check.differs{background:#fffbeb;color:#92400e}
.esim-import ul{margin:0;padding-left:18px}
.esim-import li{margin:5px 0;overflow-wrap:anywhere}
.esim-import li.important{color:#b91c1c;font-weight:600}
`;

/** What was imported, what was simplified and what has to be entered. */
export function showImportReport(report) {
    document.querySelector('.esim-import')?.remove();
    if (!report) return null;
    if (!document.getElementById('esim-import-style')) {
        document.head.append(Object.assign(document.createElement('style'), { id: 'esim-import-style', textContent: STYLE }));
    }
    const box = Object.assign(document.createElement('div'), { className: 'esim-import' });
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'Import report');
    const notes = report.notes || [];
    box.innerHTML = `<header><h2>${escapeHtml(report.title || 'Import')}</h2><button type="button" class="close" aria-label="Close">×</button></header>
<div class="body"><p>${escapeHtml((report.counts || []).join(', '))}</p>
${report.check ? `<p class="check${report.check.ok ? '' : ' differs'}">${escapeHtml(report.check.text)}</p>` : ''}
${notes.length ? `<ul>${notes.map((n) => `<li${/^(NOT IMPORTED|ENTER|WITHOUT VOLTAGE)/.test(n) ? ' class="important"' : ''}>${escapeHtml(n)}</li>`).join('')}</ul>` : ''}</div>`;
    box.querySelector('.close').onclick = () => box.remove();
    document.body.append(box);
    return box;
}

/**
 * Convert a model file and draw it on the open page.
 * @param {object} ui the editor
 * @param {string} name file name, whose extension says what it is
 * @param {string} content its text, or null when `file` is given
 * @param {File} [file] the file itself: read again in its own code page
 * @returns {Promise<boolean>} true when the network was drawn
 */
export async function importModelFile(ui, name, content, file) {
    const extension = extensionOf(name);
    const say = (text) => (window.mxUtils ? mxUtils.alert(text) : alert(text));
    if (ADVICE[extension]) {
        say(ADVICE[extension]);
        return false;
    }
    const kind = KINDS[extension];
    const spinning = ui.spinner?.spin?.(document.body, `Reading the ${kind.name} model`);
    try {
        const response = await fetch((window.ENV?.backendUrl || 'http://localhost:5000') + kind.route, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json;charset=UTF-8' },
            body: JSON.stringify({ content: await readText(content, file), format: kind.format || kind.name.toLowerCase(), ...(kind.name === 'UCTE' ? { fileName: name } : {}) })
        });
        const text = await response.text();
        if (!response.ok) {
            let reason = `${response.status} ${response.statusText}`;
            try { reason = JSON.parse(text).error || reason; } catch (e) { /* no JSON: the status says it */ }
            throw new Error(reason);
        }
        if (!window.buildDiagramFromModelJson) throw new Error('the editor is still loading; try again in a moment');
        const model = JSON.parse(text);
        ui.spinner?.stop?.();
        // asks for the layout first, unless the file brings its own diagram; false: cancelled
        const drawn = await window.buildDiagramFromModelJson(ui.editor.graph, model);
        if (drawn !== false) {
            ui.editor.graph.clearSelection?.();
            window.electrisimShowWholeNetwork?.(ui);
            showImportReport(model?._object?.electrisim_import_report);
        }
        return drawn !== false;
    } catch (error) {
        say(`${name} was not imported.\n\n${/failed to fetch|networkerror|load failed/i.test(error.message) ? 'The server cannot be reached. Check the internet connection and try again.' : error.message}`);
        return false;
    } finally {
        if (spinning !== false) ui.spinner?.stop?.();
    }
}

/** "Open a file": as a diagram of its own, or as a new page when one is open already. */
export async function openModelFile(ui, name, content, file) {
    if (!ADVICE[extensionOf(name)]) {
        const title = String(name).replace(/\.[^.]*$/, '');
        if (!ui.getCurrentFile() || ui.isDiagramEmpty?.()) {
            ui.fileLoaded(new LocalFile(ui, ui.emptyDiagramXml, `${title}.drawio`, true));
        } else {
            ui.insertPage?.();
            if (ui.currentPage && window.RenamePage) ui.editor.graph.model.execute(new RenamePage(ui, ui.currentPage, title));
        }
    }
    return importModelFile(ui, name, content, file);
}

if (typeof window !== 'undefined') {
    window.electrisimModelFiles = { isModelFile, importModelFile, openModelFile };
}
