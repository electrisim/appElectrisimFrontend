/**
 * The window at the start: a new network, an existing file, the files used last, and examples with a picture that open with
 * one click. It takes the place of SplashDialog of the editor and is loaded before the editor starts. The examples are those
 * of "Start here" in the template gallery (templateGallery.js, templates/index.xml).
 */
const MARK = 'data-esim-welcome';
const EXAMPLES = 6;
const NARROW = 860; // a browser window up to here has no room for the examples
const HELP = [['Quick start video', 'https://www.youtube.com/watch?v=Z0D96ZikMkc'], ['Documentation', 'https://electrisim.com/documentation']];

const STYLE = `
.esim-welcome{display:flex;gap:30px;height:100%;padding-bottom:18px;box-sizing:border-box;color:#1e293b;font:13.5px/1.45 "Segoe UI",system-ui,-apple-system,Roboto,Arial,sans-serif;text-align:left}
.esim-welcome .own{width:262px;flex:1 0 auto;display:flex;flex-direction:column;min-height:0}
.esim-welcome .brand{display:flex;align-items:center;gap:12px;margin:0 0 22px}
.esim-welcome .brand img{width:46px;height:auto}
.esim-welcome .brand b{display:block;font-size:22px;line-height:1.15;color:#0f172a}
.esim-welcome .brand span{color:#64748b;font-size:12.5px}
.esim-welcome .big{display:flex;align-items:center;gap:11px;width:100%;height:44px;margin:0 0 9px;padding:0 14px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;color:#1e293b;font:inherit;font-size:14.5px;font-weight:600;white-space:nowrap;cursor:pointer}
.esim-welcome .big small{margin-left:auto;color:#64748b;font-size:12.5px;font-weight:400}
.esim-welcome .big:hover{background:#f1f5f9}
.esim-welcome button.big.main{border-color:#2563eb;background:#2563eb;color:#fff}
.esim-welcome button.big.main:hover{border-color:#1d4ed8;background:#1d4ed8}
.esim-welcome svg{width:19px;height:19px;flex:none;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.esim-welcome h2{display:flex;align-items:baseline;justify-content:space-between;margin:0 0 10px;font-size:14.5px;font-weight:600;color:#0f172a}
.esim-welcome .own h2{margin:16px 0 4px;font-size:13px}
.esim-welcome .recent{flex:1;min-height:0;overflow-y:auto;margin:0 -8px}
.esim-welcome .recent button{display:flex;justify-content:space-between;gap:10px;width:100%;padding:6px 8px;border:0;border-radius:6px;background:none;color:#1e293b;font:inherit;font-size:13px;text-align:left;cursor:pointer}
.esim-welcome .recent button:hover{background:#f1f5f9}
.esim-welcome .recent span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.esim-welcome .recent small{flex:none;color:#64748b}
.esim-welcome .help{display:flex;flex-wrap:wrap;gap:4px 18px;margin-top:auto;padding-top:14px}
.esim-welcome a,.esim-welcome .link{padding:0;border:0;background:none;color:#2563eb;font:inherit;font-size:12.5px;font-weight:500;text-decoration:none;cursor:pointer}
.esim-welcome a:hover,.esim-welcome .link:hover{text-decoration:underline}
.esim-welcome .examples{flex:1 1 100%;min-width:0;display:flex;flex-direction:column}
.esim-welcome .grid{flex:1;min-height:0;display:grid;grid-template-columns:repeat(3,1fr);grid-auto-rows:1fr;gap:12px}
.esim-welcome .card{display:flex;flex-direction:column;min-width:0;min-height:0;padding:0;border:1px solid #dbe2ea;border-radius:9px;background:#fff;color:inherit;font:inherit;text-align:left;overflow:hidden;cursor:pointer}
.esim-welcome .card:hover,.esim-welcome .card:focus-visible{border-color:#2563eb;box-shadow:0 0 0 1px #2563eb;outline:none}
.esim-welcome .card .picture{flex:1;min-height:0;display:flex;align-items:center;justify-content:center;padding:8px}
.esim-welcome .card img{max-width:100%;max-height:100%;object-fit:contain}
.esim-welcome .card .text{padding:8px 11px 9px;border-top:1px solid #eef2f6;background:#fbfcfd}
.esim-welcome .card b{display:block;overflow:hidden;font-size:13px;font-weight:600;text-overflow:ellipsis;white-space:nowrap}
.esim-welcome .card small{color:#64748b;font-size:12px}
.esim-welcome .big:focus-visible,.esim-welcome .link:focus-visible,.esim-welcome a:focus-visible,.esim-welcome .recent button:focus-visible{outline:2px solid #93c5fd;outline-offset:1px}
`;

const ICONS = {
    plus: 'M12 5v14M5 12h14',
    open: 'M3 18V6.5A1.5 1.5 0 0 1 4.5 5h4.2l2 2.2h8.8A1.5 1.5 0 0 1 21 8.7V11M3 18l2.7-6a1.5 1.5 0 0 1 1.4-1h14.4l-2.8 7.1a1.5 1.5 0 0 1-1.4.9H4.5A1.5 1.5 0 0 1 3 18z',
    grid: 'M4 4h6.5v6.5H4zM13.5 4H20v6.5h-6.5zM4 13.5h6.5V20H4zM13.5 13.5H20V20h-6.5z',
    into: 'M12 3.5V15M7.5 10.5L12 15l4.5-4.5M4 15.5V19a1.5 1.5 0 0 0 1.5 1.5h13A1.5 1.5 0 0 0 20 19v-3.5'
};

function make(tag, { text, className, on = {}, ...props } = {}, ...children) {
    const el = Object.assign(document.createElement(tag), props);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    Object.entries(on).forEach(([name, f]) => el.addEventListener(name, f));
    el.append(...children.filter(Boolean));
    return el;
}

function icon(name) {
    const holder = make('span', { style: 'display:contents' });
    holder.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[name]}"/></svg>`;
    return holder;
}

const isNarrow = () => window.innerWidth <= NARROW;

/** An empty diagram; where to save it and its name are asked when it is saved. */
function newNetwork(ui, then) {
    ui.hideDialog();
    ui.createFile(ui.defaultFilename, null, null, null, then, null, null, true);
}

/** The files used last that the editor can open by itself: files of the computer are not among them. */
function recentFiles(ui) {
    const list = ui.getRecent && ui.getRecent();
    return (Array.isArray(list) ? list : []).filter((file) => file && file.id && file.title).slice(0, 6);
}

function allExamples(ui) {
    ui.hideDialog();
    ui.actions.get('new').funct();
}

function examplesOf(ui, gallery) {
    const grid = make('div', { className: 'grid' });
    const all = make('button', { type: 'button', className: 'link', text: 'All examples\u2026', on: { click: () => allExamples(ui) } });
    const part = make('div', { className: 'examples' }, make('h2', {}, 'Start with an example', all), grid);
    gallery.catalogue(ui).then((list) => {
        all.textContent = `All ${list.length} examples\u2026`;
        grid.append(...list.filter((t) => t.featured && t.previewUrl).slice(0, EXAMPLES).map((t) => {
            const open = () => {
                card.disabled = true;
                gallery.open(ui, t).then(() => ui.hideDialog(), (error) => {
                    card.disabled = false;
                    ui.handleError(error);
                });
            };
            const card = make('button', { type: 'button', className: 'card', title: t.description, on: { click: open } },
                make('span', { className: 'picture' }, make('img', { src: t.previewUrl, alt: '', loading: 'eager' })),
                make('span', { className: 'text' }, make('b', { text: t.title }), make('small', { text: gallery.facts(t) })));
            return card;
        }));
    }, () => part.remove());
    return part;
}

function startWindow(ui) {
    if (!document.getElementById('esim-welcome-style')) document.head.append(make('style', { id: 'esim-welcome-style', textContent: STYLE }));
    const big = (name, text, { main, more, title = '' }, click) => make('button', { type: 'button', title, className: `big${main ? ' main' : ''}`, on: { click } }, icon(name), text, more && make('small', { text: more }));
    const recent = recentFiles(ui);
    const narrow = isNarrow();
    const own = make('div', { className: 'own' },
        make('div', { className: 'brand' }, make('img', { src: 'images/logo_Electrisim_removebg-preview.png', alt: '' }),
            make('div', {}, make('b', { text: 'Electrisim' }), make('span', { text: 'Draw a power network and calculate it' }))),
        big('plus', 'New network', { main: true }, () => newNetwork(ui)),
        narrow && big('grid', 'Start with an example\u2026', {}, () => allExamples(ui)),
        big('open', 'Open a file\u2026', {}, () => ui.actions.get('open').funct()),
        big('into', 'Import a model\u2026', { more: '.py, .dss, .raw\u2026', title: 'A network from pandapower (.py, .json), OpenDSS (.dss), PowerFactory (.dgs), PSS/E (.raw) or MATPOWER (.m)' }, () => newNetwork(ui, () => ui.importLocalFile(true))),
        recent.length && make('h2', { text: 'Recent' }),
        recent.length && make('div', { className: 'recent' }, ...recent.map((file) => make('button', { type: 'button', title: file.title, on: { click: () => { ui.hideDialog(); ui.loadFile(file.id); } } },
            make('span', { text: file.title }), make('small', { text: mxResources.get({ google: 'googleDrive', onedrive: 'oneDrive' }[file.mode] || file.mode) || '' })))),
        make('div', { className: 'help' }, ...HELP.map(([text, href]) => make('a', { text, href, target: '_blank', rel: 'noopener' }))));
    const gallery = window.ElectrisimTemplateGallery;
    const box = make('div', { className: 'esim-welcome' }, own, !narrow && gallery && gallery.catalogue && examplesOf(ui, gallery));
    box.setAttribute(MARK, narrow ? 'narrow' : 'wide');
    return box;
}

/** Instead of the start window of the editor, and in the size that it needs. */
function install() {
    if (typeof window.SplashDialog !== 'function' || !window.EditorUi) return false;
    window.SplashDialog = function (ui) {
        this.container = startWindow(ui);
    };
    const { hideDialog, showDialog } = window.EditorUi.prototype;
    window.EditorUi.prototype.showDialog = function (content, w, h, ...rest) {
        const kind = content && content.getAttribute && content.getAttribute(MARK);
        if (!kind) return showDialog.call(this, content, w, h, ...rest);
        const [width, height] = kind === 'wide' ? [Math.min(980, window.innerWidth - 140), Math.min(500, window.innerHeight - 110)] : [300, Math.min(430, window.innerHeight - 110)];
        return showDialog.call(this, content, width, height, ...rest);
    };
    // Who closes the gallery without a file is back here, not in front of an editor in which nothing can be done.
    window.EditorUi.prototype.hideDialog = function () {
        const wasGallery = !!this.dialog && !!this.dialog.container && !!this.dialog.container.querySelector('[data-electrisim-template-gallery]');
        const result = hideDialog.apply(this, arguments);
        const hasNothing = () => !this.dialog && !this.getCurrentFile() && !this.editor.chromeless;
        if (wasGallery && hasNothing()) window.setTimeout(() => hasNothing() && this.showSplash(), 60);
        return result;
    };
    return true;
}

if (typeof window !== 'undefined' && !install()) console.warn('Start window not installed: the editor is not there');
