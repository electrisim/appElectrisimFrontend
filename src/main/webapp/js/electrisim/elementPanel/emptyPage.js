/**
 * What to do first: three steps in the middle of an empty page, gone as soon as something is drawn.
 */
const STYLE = `
.esim-start{position:fixed;z-index:1;width:360px;transform:translate(-50%,-50%);padding:20px 24px;border:1px solid #e2e8f0;border-radius:8px;background:rgba(255,255,255,.94);color:#334155;font:13px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif;pointer-events:none}
.esim-start[hidden]{display:none}
.esim-start h2{margin:0 0 10px;font-size:16px;font-weight:600;color:#0f172a}
.esim-start ol{margin:0;padding:0 0 0 20px}
.esim-start li{margin:0 0 7px;padding-left:4px}
.esim-start button{margin-top:9px;padding:6px 14px;border:1px solid #cbd5e1;border-radius:4px;background:#fff;color:#1e293b;font:inherit;cursor:pointer;pointer-events:auto}
.esim-start button:hover{background:#f1f5f9}
.esim-start.busy button{pointer-events:none}
`;

export function installEmptyPage(ui) {
    const { graph } = ui.editor;
    const { container, model } = graph;
    const hint = document.createElement('div');
    hint.className = 'esim-start';
    hint.innerHTML = `<style>${STYLE}</style><h2>Draw a network</h2><ol>
        <li>Click <b>Bus</b> in the palette at the left.</li>
        <li>Click what belongs to it: a grid, a transformer, a line, loads. Each goes to the selected busbar and is connected.</li>
        <li>Enter the data at the right, then <b>Load flow</b>.</li></ol>`;
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Start with a template…';
    button.addEventListener('click', () => ui.actions.get('insertTemplate').funct());
    hint.append(button);
    document.body.append(hint);

    const isEmpty = () => (model.getRoot().children || []).every((layer) => !(layer.children || []).length);
    const update = () => {
        const box = container.getBoundingClientRect();
        hint.hidden = !isEmpty() || !graph.isEnabled() || !ui.getCurrentFile || !ui.getCurrentFile() || box.width < 420 || box.height < 320;
        hint.style.left = `${box.left + box.width / 2}px`;
        hint.style.top = `${box.top + box.height * 0.42}px`;
    };
    model.addListener(mxEvent.CHANGE, update);
    graph.addListener(mxEvent.ROOT, update);
    ui.editor.addListener('fileLoaded', update);
    ui.addListener('pageSelected', update);
    new ResizeObserver(update).observe(container);
    window.addEventListener('resize', update);
    // Something that is dragged over the button can be dropped there.
    document.addEventListener('pointerdown', (e) => hint.classList.toggle('busy', !hint.contains(e.target)));
    document.addEventListener('pointerup', () => hint.classList.remove('busy'));
    update();
}
