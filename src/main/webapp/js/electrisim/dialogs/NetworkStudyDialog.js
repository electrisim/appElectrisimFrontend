// NetworkStudyDialog.js - settings window of the network studies, built from networkStudies/definitions.js
import { Dialog, createTextArea } from '../Dialog.js?v=62521e0fc5';
import { listDiagramBusbars, getSelectedDiagramBusbars } from '../utils/scFaultBuses.js?v=ac1072d7bc';
import { STUDIES } from '../networkStudies/definitions.js?v=bf9ff72a4e';

/** Lines (or other elements) of the diagram with the name the user gave them. */
export function listDiagramElements(graph, shapes) {
    const cells = Object.values(graph?.getModel?.().cells || {});
    return cells.filter((c) => {
        const m = /(?:^|;)shapeELXXX=([^;]*)/.exec(String(c?.style || ''));
        return m && shapes.includes(m[1]);
    }).map((c) => ({ id: String(c.id), label: c.value?.getAttribute?.('name') || String(c.id), cell: c }))
        .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));
}

const BOX = 'width:100%;box-sizing:border-box;border:1px solid #ced4da;border-radius:4px;background:#fff;';

export class NetworkStudyDialog extends Dialog {
    constructor(editorUi, key) {
        const study = STUDIES[key];
        super(study.title, study.button || 'Calculate');
        this.study = study;
        this.studySettingsKey = `networkStudy_${key}`;
        this.useStudyModalShell = true;
        this.requiresSubscription = true;
        this.subscriptionFeatureName = study.title;
        this.ui = editorUi || window.App?.main?.editor?.editorUi;
        this.graph = this.ui?.editor?.graph;
        const buses = listDiagramBusbars(this.graph);
        const selected = getSelectedDiagramBusbars(this.graph).map((b) => b.id);
        this._buses = buses;
        this._selected = selected;
        const pick = (list, empty, chosen) => [...(empty ? [{ value: '', label: empty }] : []), ...list.map((e) => ({ value: e.id, label: e.label, default: e.id === chosen }))];
        this.parameters = study.parameters.map((p) => {
            const param = { ...p, value: typeof p.value === 'function' ? p.value({ graph: this.graph, listDiagramElements }) : p.value };
            if (p.options) param.options = p.options.map((o) => ({ ...o }));
            if (p.type === 'bus') return { ...param, type: 'select', options: pick(buses, p.empty, selected[0]), kind: 'bus' };
            if (p.type === 'line') {
                const lines = listDiagramElements(this.graph, ['Line']);
                const chosen = lines.find((l) => this.graph?.isCellSelected?.(l.cell));
                return { ...param, type: 'select', options: pick(lines, p.empty, chosen?.id), kind: 'line' };
            }
            if (p.type === 'element') {
                const elements = listDiagramElements(this.graph, p.shapes);
                const chosen = elements.find((l) => this.graph?.isCellSelected?.(l.cell));
                return { ...param, type: 'select', options: pick(elements, p.empty, chosen?.id), kind: 'element' };
            }
            if (p.type === 'buses' || p.type === 'lines' || p.type === 'textarea') return { ...param, type: 'custom', kind: p.type, remember: !p.file || p.keep };
            return param;
        });
    }

    getDescription() {
        return this.study.description;
    }

    show(callback) {
        // What is selected on the diagram now counts more than the buses of the last run.
        super.show((values) => {
            const problem = this.study.validate?.(values);
            if (problem) {
                alert(problem);
                return;
            }
            callback?.(values);
        });
    }

    createCustomParameter(param) {
        if (param.kind === 'buses') return this._checkList(param, this._buses, this._selected, 'bus');
        if (param.kind === 'lines') {
            const lines = listDiagramElements(this.graph, ['Line']);
            return this._checkList(param, lines, lines.filter((l) => this.graph?.isCellSelected?.(l.cell)).map((l) => l.id), 'line');
        }
        const area = createTextArea(param);
        this.inputs.set(param.id, area);
        if (!param.file) return area;
        const wrap = document.createElement('div');
        const pick = document.createElement('input');
        pick.type = 'file';
        pick.accept = param.file;
        pick.setAttribute('aria-label', `File for: ${param.label}`);
        pick.style.cssText = 'display:block;margin-bottom:6px;font-size:12px;';
        pick.onchange = async () => { if (pick.files[0]) area.value = await pick.files[0].text(); };
        wrap.append(pick, area);
        return wrap;
    }

    /** Check list of the buses or lines, with a filter. Its hidden input holds the ids separated by commas. */
    _checkList(param, items, selected, word) {
        const wrap = document.createElement('div');
        const value = document.createElement('input');
        value.type = 'hidden';
        value.id = param.id;
        const known = new Set(items.map((b) => b.id));
        const saved = String(param.value || '').split(',').filter((id) => known.has(id));
        const chosen = new Set(param.useSelection !== false && selected.length ? selected : saved);
        const bar = document.createElement('div');
        bar.style.cssText = 'display:flex;gap:8px;align-items:center;margin-bottom:4px;';
        const filter = document.createElement('input');
        filter.type = 'text';
        filter.placeholder = `Find a ${word}`;
        filter.setAttribute('aria-label', `Find a ${word}`);
        filter.style.cssText = `${BOX}flex:1;padding:5px 8px;font-size:12px;`;
        const count = document.createElement('span');
        count.style.cssText = 'font-size:12px;color:#6c757d;white-space:nowrap;';
        const none = document.createElement('button');
        none.type = 'button';
        none.textContent = 'Clear';
        none.style.cssText = 'border:1px solid #ced4da;background:#fff;border-radius:4px;padding:4px 10px;font-size:12px;cursor:pointer;';
        const list = document.createElement('div');
        list.style.cssText = `${BOX}max-height:130px;overflow-y:auto;padding:4px 8px;font-size:12px;`;
        const update = () => {
            value.value = [...chosen].join(',');
            count.textContent = chosen.size ? `${chosen.size} of ${items.length} chosen` : (param.empty || 'none chosen');
        };
        const draw = () => {
            const wanted = filter.value.trim().toLowerCase();
            list.replaceChildren();
            items.filter((b) => !wanted || String(b.label).toLowerCase().includes(wanted)).forEach((b) => {
                const row = document.createElement('label');
                row.style.cssText = 'display:flex;gap:8px;align-items:center;padding:2px 0;cursor:pointer;';
                const box = document.createElement('input');
                box.type = 'checkbox';
                box.checked = chosen.has(b.id);
                box.onchange = () => { chosen[box.checked ? 'add' : 'delete'](b.id); update(); };
                const name = document.createElement('span');
                name.textContent = b.label;
                row.append(box, name);
                list.appendChild(row);
            });
            if (!list.childElementCount) list.textContent = items.length ? `No ${word} with this name.` : `No ${word} on this diagram.`;
        };
        filter.oninput = draw;
        none.onclick = () => { chosen.clear(); update(); draw(); };
        bar.append(filter, count, none);
        wrap.append(bar, list, value);
        this.inputs.set(param.id, value);
        update();
        draw();
        return wrap;
    }
}

globalThis.NetworkStudyDialog = NetworkStudyDialog;
