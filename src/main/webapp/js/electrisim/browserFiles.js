/**
 * The diagrams and libraries kept in the browser ("Save as" > Browser), to open or delete them.
 *
 * It takes the place of open.html, which draw.io shows in a frame: X-Frame-Options forbids frames of this site (_headers),
 * so "Open from > Browser..." was an empty window and files saved in the browser seemed lost.
 * App.prototype.pickFile and pickLibrary set the functions used here (listBrowserFiles, openBrowserFile, ...).
 */
import { escapeHtml } from './utils/htmlEscape.js?v=82651b2fd5';

const STYLE = `
.esim-files{box-sizing:border-box;height:100%;display:flex;flex-direction:column;gap:12px;padding:4px 2px;color:#1e293b;font:14px/1.45 system-ui,-apple-system,Segoe UI,sans-serif;text-align:left}
.esim-files h2{margin:0;font-size:18px}
.esim-files input{padding:8px 10px;border:1px solid #cbd5e1;border-radius:8px;font:inherit}
.esim-files ul{flex:1;min-height:0;overflow:auto;margin:0;padding:0;list-style:none;border:1px solid #e2e8f0;border-radius:10px}
.esim-files li{display:flex;align-items:stretch;border-bottom:1px solid #e2e8f0}
.esim-files li button{border:0;background:none;font:inherit;color:inherit;cursor:pointer}
.esim-files .open{flex:1;min-width:0;display:flex;gap:12px;align-items:baseline;text-align:left;padding:10px 12px}
.esim-files .open b{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.esim-files .open small{color:#64748b;white-space:nowrap}
.esim-files li button:hover,.esim-files li button:focus-visible{background:#eff6ff;outline:none}
.esim-files .delete{padding:0 14px;color:#b91c1c;font-size:13px}
.esim-files p{margin:0;color:#475569;font-size:13px}
.esim-files .none{padding:24px 14px}
.esim-files footer{display:flex;justify-content:space-between;align-items:center;gap:12px}
`;

/** Newest first; names that contain the search text. */
export function filesToShow(files, search = '') {
    const text = search.trim().toLowerCase();
    return files.filter((f) => f.title && f.title.toLowerCase().includes(text)).sort((a, b) => (b.lastModified || 0) - (a.lastModified || 0));
}

/** The contents of the dialog. */
export function browserFileList() {
    if (!document.getElementById('esim-files-style')) {
        document.head.append(Object.assign(document.createElement('style'), { id: 'esim-files-style', textContent: STYLE }));
    }
    const box = Object.assign(document.createElement('div'), { className: 'esim-files' });
    box.innerHTML = `<h2>Files in this browser</h2><input type="search" placeholder="Search" aria-label="Search files" hidden><ul></ul>
<footer><p>They are only on this computer and go when you clear the data of this site. Use File &gt; Save as &gt; Device to keep a copy.</p><button type="button" class="geBtn close">Close</button></footer>`;
    const list = box.querySelector('ul');
    const search = box.querySelector('input');
    const ui = window.EditorUi.prototype;
    let files = [];

    const show = () => {
        const shown = filesToShow(files, search.value);
        search.hidden = files.length < 8;
        list.innerHTML = shown.map((f, i) => {
            const since = f.lastModified ? ui.timeSince(new Date(f.lastModified)) : '';
            const when = since == null ? 'just now' : since && `${since} ago`;
            return `<li><button type="button" class="open" data-file="${i}"><b title="${escapeHtml(f.title)}">${escapeHtml(f.title)}</b><small>${escapeHtml(when)}</small><small>${escapeHtml(f.size ? ui.formatFileSize(f.size) : '')}</small></button><button type="button" class="delete" data-delete="${i}" aria-label="Delete ${escapeHtml(f.title)}">Delete</button></li>`;
        }).join('') || `<li><p class="none">${files.length ? 'No file has this name.' : 'Nothing is saved here yet. File &gt; Save as &gt; Browser puts a diagram here.'}</p></li>`;
        list.shown = shown;
    };
    const load = () => window.listBrowserFiles((found) => { files = found; show(); }, () => { files = []; show(); });

    const open = (name) => {
        const target = window.openFile;
        const failed = () => target.error(`"${name}" could not be read.`);
        const here = () => window.openBrowserFile(name, (data) => (data == null ? failed() : target.setData(data, name)), failed);
        // Beside a diagram that is not empty, the file opens in a window of its own, which reads it by its address (#L...)
        if (window.openNew && window.baseUrl) window.openWindow(`${window.baseUrl}#L${encodeURIComponent(name)}`, () => target.cancel(false), here);
        else here();
    };

    list.addEventListener('click', (event) => {
        const button = event.target.closest('button');
        if (!button) return;
        const file = list.shown[button.dataset.file ?? button.dataset.delete];
        if (button.dataset.file !== undefined) open(file.title);
        else if (window.confirm(`Delete "${file.title}" from this browser? This cannot be undone.`)) window.deleteBrowserFile(file.title, load, load);
    });
    search.addEventListener('input', show);
    // Keys must not reach the diagram; Escape closes the dialog
    box.addEventListener('keydown', (event) => { if (event.key !== 'Escape') event.stopPropagation(); });
    box.querySelector('.close').addEventListener('click', () => window.openFile.cancel(true));
    load();
    return box;
}

if (typeof window !== 'undefined') window.electrisimBrowserFileList = browserFileList;
