import { Dialog } from '../Dialog.js?v=5039510947';

/**
 * The window of the OpenDSS controllers (RegControl, CapControl, StorageController).
 *
 * What a controller acts on is chosen from the elements of the diagram; it had to be typed, and a misspelt name left
 * the controller out without a word. Fields that do not apply to the chosen type are hidden.
 *
 * A field: { id, label, type: 'text' | 'number' | 'select' | 'checkbox' | 'element' | 'elements', value, options, of, hint,
 * placeholder, when }. `of` lists the kinds of element to choose from, `when` and a function as label or hint get the values.
 */
export function elementsOf(graph, kinds) {
    const cells = Object.values(graph?.getModel?.().cells || {});
    const found = cells.flatMap((cell) => {
        const kind = /shapeELXXX=([^;]+)/.exec(cell?.style || '')?.[1];
        if (!kinds.includes(kind)) return [];
        const id = String(cell.mxObjectId || cell.id).replace('#', '_');
        return [{ cell, id, name: cell.value?.getAttribute?.('name') || id }];
    });
    const count = new Map();
    for (const { name } of found) count.set(name.toLowerCase(), (count.get(name.toLowerCase()) || 0) + 1);
    // the name is what older diagrams store and what a reader understands; the id where two have the same name
    return found
        .map((e) => (count.get(e.name.toLowerCase()) > 1 ? { ...e, value: e.id, label: `${e.name} (${e.id})` } : { ...e, value: e.name, label: e.name }))
        .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));
}

const same = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();

export class OpenDssControlDialog extends Dialog {
    constructor(title, editorUi, intro, fields) {
        super(title, 'Apply');
        this.ui = editorUi || window.App?.main?.editor?.editorUi;
        this.intro = intro;
        this.fields = fields;
    }

    populateDialog(cellData) {
        for (const attribute of cellData?.attributes || []) {
            const field = this.fields.find(({ id }) => id === attribute.name);
            if (field) field.value = field.type === 'checkbox' ? String(attribute.value) === 'true' : attribute.value;
        }
    }

    values() {
        const values = {};
        for (const [id, read] of this.readers) values[id] = read();
        return values;
    }

    /** Called when a value changes; a subclass can adjust others. */
    changed() {
        const values = this.values();
        for (const { field, row, label, hint } of this.rows) {
            row.style.display = !field.when || field.when(values) ? 'grid' : 'none';
            label.textContent = typeof field.label === 'function' ? field.label(values) : field.label;
            hint.textContent = (typeof field.hint === 'function' ? field.hint(values) : field.hint) || '';
            hint.style.display = hint.textContent ? 'block' : 'none';
        }
    }

    set(id, value) {
        const input = this.inputs2.get(id);
        if (input) input.value = value;
    }

    createChoice(field) {
        const graph = this.ui?.editor?.graph;
        const elements = elementsOf(graph, field.of);
        const select = document.createElement('select');
        const chosen = elements.find((e) => same(e.value, field.value) || same(e.id, field.value) || same(e.name, field.value));
        if (field.empty) select.add(new Option(field.empty, ''));
        else if (!chosen && elements.length !== 1) select.add(new Option(elements.length ? 'Choose …' : 'None on the diagram', ''));
        elements.forEach((e) => select.add(new Option(e.label, e.value)));
        if (chosen) select.value = chosen.value;
        else if (field.value) {
            select.add(new Option(`${field.value} (not on the diagram)`, field.value));
            select.value = field.value;
        }
        return select;
    }

    createChoices(field) {
        const elements = elementsOf(this.ui?.editor?.graph, field.of);
        const wanted = String(field.value || '').split(/[;,]/).map((v) => v.trim()).filter(Boolean);
        const box = document.createElement('div');
        box.style.cssText = 'display:flex;flex-direction:column;gap:4px;max-height:120px;overflow:auto';
        const checks = elements.map((e) => {
            const label = document.createElement('label');
            label.style.cssText = 'display:flex;gap:6px;align-items:center';
            const check = Object.assign(document.createElement('input'), { type: 'checkbox', value: e.value });
            check.checked = wanted.some((w) => same(w, e.value) || same(w, e.id) || same(w, e.name)) || (!wanted.length && elements.length === 1);
            label.append(check, e.label);
            box.append(label);
            return check;
        });
        if (!checks.length) box.textContent = 'None on the diagram';
        return { box, read: () => checks.filter((c) => c.checked).map((c) => c.value).join(',') };
    }

    show(callback) {
        const container = document.createElement('div');
        container.style.cssText = 'padding:12px;font:14px Arial;box-sizing:border-box;height:100%;display:flex;flex-direction:column';
        const intro = Object.assign(document.createElement('p'), { textContent: this.intro });
        intro.style.cssText = 'margin:0 0 8px;color:#444;line-height:1.4';
        const form = document.createElement('div');
        form.style.cssText = 'flex:1 1 auto;overflow:auto;min-height:0';
        container.append(intro, form);
        this.readers = new Map();
        this.inputs2 = new Map();
        this.rows = [];
        for (const field of this.fields) {
            const several = field.type === 'elements';
            const row = document.createElement(several ? 'div' : 'label');
            row.style.cssText = 'display:grid;grid-template-columns:minmax(0,1fr) 210px;gap:2px 12px;align-items:center;margin:9px 0';
            const label = document.createElement('span');
            const hint = document.createElement('small');
            hint.style.cssText = 'grid-column:1 / -1;color:#666;line-height:1.35';
            let input;
            if (several) {
                const { box, read } = this.createChoices(field);
                input = box;
                this.readers.set(field.id, read);
            } else {
                if (field.type === 'element') input = this.createChoice(field);
                else if (field.type === 'select') {
                    input = document.createElement('select');
                    field.options.forEach(([value, text]) => input.add(new Option(text, value, false, value === field.value)));
                } else {
                    input = Object.assign(document.createElement('input'), { type: field.type, step: 'any' });
                    if (field.type === 'checkbox') input.checked = Boolean(field.value);
                    else input.value = field.value;
                    if (field.placeholder) input.placeholder = field.placeholder;
                }
                this.readers.set(field.id, () => (field.type === 'checkbox' ? input.checked : input.value));
                this.inputs2.set(field.id, input);
            }
            if (field.type === 'checkbox') input.style.justifySelf = 'start';
            else if (!several) input.style.cssText += 'padding:6px;box-sizing:border-box;width:100%';
            input.addEventListener('change', () => this.changed(field.id));
            row.append(label, input, hint);
            form.append(row);
            this.rows.push({ field, row, label, hint });
        }
        this.changed();
        const buttons = document.createElement('div');
        buttons.style.cssText = 'display:flex;justify-content:flex-end;gap:8px;margin-top:12px';
        buttons.append(
            mxUtils.button('Cancel', () => this.closeDialog()),
            mxUtils.button('Apply', () => {
                callback?.(this.values());
                this.closeDialog();
            })
        );
        container.append(buttons);
        if (this.ui?.showDialog) this.ui.showDialog(container, 560, Math.min(560, 130 + 47 * this.fields.length), true, false);
        else this.showModalFallback(container);
    }
}
