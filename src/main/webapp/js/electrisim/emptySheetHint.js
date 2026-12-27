/**
 * How to begin, written on an empty sheet: a new user faced a blank page and a panel of symbols without names.
 * It goes with the first symbol, never covers it (the sheet stays usable below it) and can be closed for good.
 */
const CLOSED = 'electrisim.emptySheetHint';
const STEPS = [
    ['Click a bus', 'in the panel on the left, or drag it onto the sheet.'],
    ['Click a source or a load', '(External Grid, Load, Transformer …) while the bus is selected, or drop it on the bus: it connects itself.'],
    ['Drag from bus to bus', 'to draw a line.'],
    ['Simulate > Load Flow', 'asks for the missing values and calculates.']
];
const CSS = `
.esim-hint{position:fixed;z-index:3;transform:translate(-50%,-50%);width:430px;max-width:calc(100% - 40px);box-sizing:border-box;padding:18px 22px;
 border:1px dashed #94a3b8;border-radius:12px;background:rgba(255,255,255,.94);color:#334155;font:14px/1.5 system-ui,-apple-system,Segoe UI,sans-serif;pointer-events:none}
.esim-hint h3{margin:0 0 8px;font-size:15px;color:#0f172a}
.esim-hint ol{margin:0;padding-left:20px}
.esim-hint li{margin:3px 0}
.esim-hint b{color:#0f172a;font-weight:600}
.esim-hint .row{display:flex;gap:14px;margin-top:12px}
.esim-hint button{pointer-events:auto;border:0;background:none;padding:2px 0;font:inherit;font-size:13px;color:#1d4ed8;cursor:pointer;text-decoration:underline}
.esim-hint button:focus-visible{outline:2px solid #1d4ed8;outline-offset:2px}
`;

export function installEmptySheetHint(ui) {
    const { editor, diagramContainer } = ui || {};
    if (!editor || !diagramContainer || ui.electrisimEmptyHint) return;
    ui.electrisimEmptyHint = true;
    const { graph } = editor;
    let box = null;

    const closed = () => { try { return localStorage.getItem(CLOSED) === 'closed'; } catch (e) { return false; } };
    const empty = () => {
        const model = graph.getModel();
        const root = model.getRoot();
        for (let i = 0; i < model.getChildCount(root); i++) if (model.getChildCount(model.getChildAt(root, i))) return false;
        return true;
    };
    const place = () => {
        if (!box) return;
        const r = diagramContainer.getBoundingClientRect();
        box.style.left = `${r.left + r.width / 2}px`;
        box.style.top = `${r.top + r.height / 2}px`;
    };
    const hide = () => { box?.remove(); box = null; };
    const button = (text, onclick) => Object.assign(document.createElement('button'), { type: 'button', textContent: text, onclick });

    function show() {
        if (!document.getElementById('esim-hint-style')) {
            document.head.append(Object.assign(document.createElement('style'), { id: 'esim-hint-style', textContent: CSS }));
        }
        box = Object.assign(document.createElement('div'), { className: 'esim-hint' });
        const title = Object.assign(document.createElement('h3'), { textContent: 'Draw a network' });
        const list = document.createElement('ol');
        for (const [what, how] of STEPS) {
            const item = document.createElement('li');
            item.append(Object.assign(document.createElement('b'), { textContent: what }), ` ${how}`);
            list.append(item);
        }
        const row = Object.assign(document.createElement('div'), { className: 'row' });
        row.append(button('Open an example instead', () => ui.actions.get('new')?.funct()),
            button('Do not show again', () => {
                try { localStorage.setItem(CLOSED, 'closed'); } catch (e) { /* private window: until the next start */ }
                hide();
            }));
        box.append(title, list, row);
        document.body.append(box);
        place();
    }

    function update() {
        const wanted = ui.getCurrentFile?.() && !ui.dialog && graph.isEnabled() && !closed() && empty();
        if (!wanted) hide();
        else if (!box) show();
    }
    let timer = null;
    const later = () => { clearTimeout(timer); timer = setTimeout(update, 120); };
    graph.getModel().addListener(mxEvent.CHANGE, () => { if (box) update(); else later(); });
    editor.addListener('fileLoaded', later);
    editor.addListener('pageSelected', later);
    new ResizeObserver(place).observe(diagramContainer);
    later();
}
