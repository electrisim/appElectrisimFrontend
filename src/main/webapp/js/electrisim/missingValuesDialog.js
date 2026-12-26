/**
 * "A few values are missing": asks for the values a study cannot do without, before the study opens.
 * The rules and the proposals are in utils/missingValues.js.
 */
import { REQUIRED_VALUES, USEFUL_VALUES, findMissingValues, findUsefulValues, proposeVoltages, fittingTransformers, numberOf } from './utils/missingValues.js?v=d1ec5cfa27';

const BUS = /^(DC )?Bus$/;
/** Values of a library type that go into the element besides the fields shown. */
const TYPE_ATTRS = {
    'Transformer': ['sn_mva', 'vn_hv_kv', 'vn_lv_kv', 'vkr_percent', 'vk_percent', 'pfe_kw', 'i0_percent', 'shift_degree', 'vector_group',
        'vk0_percent', 'vkr0_percent', 'mag0_percent', 'si0_hv_partial', 'tap_max', 'tap_min', 'tap_step_percent'],
    'Line': ['r_ohm_per_km', 'x_ohm_per_km', 'c_nf_per_km', 'g_us_per_km', 'max_i_ka', 'type', 'r0_ohm_per_km', 'x0_ohm_per_km',
        'c0_nf_per_km', 'endtemp_degree']
};
const shapeOf = (cell) => /(?:^|;)shapeELXXX=([^;]+)/.exec(cell?.style || '')?.[1]?.trim() || '';

/** Only what the rules look at: all attributes of 6000 elements took 0.14 s before every study. */
const LOOKED_AT = Object.fromEntries([...Object.keys(REQUIRED_VALUES), ...Object.keys(USEFUL_VALUES), 'Switch'].map((shape) => [shape,
    ['name', 'in_service', ...(REQUIRED_VALUES[shape] || []).map((f) => f.attr), ...(USEFUL_VALUES[shape] || []).map((f) => f.attr)]]));

function attributesOf(cell, shape) {
    const out = {};
    const value = cell?.value;
    if (typeof value?.getAttribute !== 'function') return out;
    for (const name of LOOKED_AT[shape]) {
        const text = value.getAttribute(name);
        if (text !== null && text !== undefined) out[name] = text;
    }
    return out;
}

/** The pin [x, y] of `cell` that an edge is attached to. */
function pinOf(edge, cell) {
    const end = edge.source === cell ? 'exit' : 'entry';
    const at = (axis) => Number(new RegExp(`(?:^|;)${end}${axis}=([-0-9.]+)`).exec(edge.style || '')?.[1] ?? NaN);
    return [at('X'), at('Y')];
}

function endsOf(cell, shape) {
    if (cell.edge) return { a: cell.source?.id, b: cell.target?.id };
    const links = (cell.edges || []).map((e) => ({ bus: e.source === cell ? e.target : e.source, pin: pinOf(e, cell) }))
        .filter((l) => BUS.test(shapeOf(l.bus)));
    if (shape === 'Transformer') {
        const top = links.find((l) => l.pin[1] < 0.5) || links.find((l) => !(l.pin[1] >= 0.5));
        const bottom = links.find((l) => l !== top);
        return { hv: top?.bus.id, lv: bottom?.bus.id };
    }
    if (shape === 'Three Winding Transformer') {
        const side = (test) => links.find((l) => test(l.pin))?.bus.id;
        return { hv: side((p) => p[1] < 0.7 && p[0] < 0.5), mv: side((p) => p[1] < 0.7 && p[0] >= 0.5), lv: side((p) => p[1] >= 0.7) };
    }
    if (shape === 'Switch' || shape === 'Impedance') return { a: links[0]?.bus.id, b: links[1]?.bus.id };
    return { bus: links[0]?.bus.id };
}

/** The diagram as the light list utils/missingValues.js works on. */
export function readElements(graph) {
    const out = [];
    for (const cell of Object.values(graph.getModel().cells || {})) {
        const shape = shapeOf(cell);
        if (!REQUIRED_VALUES[shape] && !USEFUL_VALUES[shape] && shape !== 'Switch') continue;
        const attrs = attributesOf(cell, shape);
        const name = String(attrs.name || '').trim();
        out.push({ id: cell.id, shape, name: name && name !== '-' ? name : shape, attrs, ends: endsOf(cell, shape) });
    }
    return out;
}

/** True when the study can start as it is. */
export function valuesComplete(graph) {
    return !findMissingValues(readElements(graph)).length;
}

const CSS = `
.esim-mv{position:fixed;top:112px;right:16px;bottom:16px;width:430px;max-width:calc(100vw - 32px);z-index:10002;display:flex;flex-direction:column;
 background:#fff;border:1px solid #cbd5e1;border-radius:12px;box-shadow:0 18px 50px rgba(15,23,42,.28);font:13px/1.45 system-ui,-apple-system,Segoe UI,sans-serif;color:#1e293b}
.esim-mv-shade{position:fixed;inset:0;z-index:10001;background:rgba(15,23,42,.10)}
.esim-mv h2{font-size:16px;margin:0 0 2px}
.esim-mv header{padding:14px 16px 10px;border-bottom:1px solid #e2e8f0}
.esim-mv header p{margin:0;color:#475569}
.esim-mv form{display:flex;flex-direction:column;min-height:0;flex:1;margin:0}
.esim-mv .rows{overflow:auto;flex:1;padding:4px 16px}
.esim-mv fieldset{border:0;border-bottom:1px solid #f1f5f9;margin:0;padding:10px 0}
.esim-mv legend{float:left;width:100%;font-weight:600;padding:0;margin:0 0 6px}
.esim-mv legend small{font-weight:400;color:#64748b;margin-left:6px}
.esim-mv .fields{clear:both;display:grid;grid-template-columns:repeat(auto-fill,minmax(118px,1fr));gap:8px 10px}
.esim-mv label{display:block;font-size:12px;color:#475569}
.esim-mv label.wide{grid-column:1/-1}
.esim-mv .in{display:flex;align-items:center;gap:5px;margin-top:2px}
.esim-mv input,.esim-mv select{width:100%;min-width:0;box-sizing:border-box;font:inherit;color:#0f172a;padding:5px 7px;border:1px solid #cbd5e1;border-radius:6px;background:#fff}
.esim-mv input:focus,.esim-mv select:focus{outline:2px solid #2563eb;outline-offset:0;border-color:#2563eb}
.esim-mv input.proposed{background:#eff6ff}
.esim-mv input.bad{border-color:#dc2626;background:#fef2f2}
.esim-mv .hint{font-size:11px;color:#2563eb;min-height:0}
.esim-mv footer{display:flex;gap:8px;justify-content:flex-end;align-items:center;padding:12px 16px;border-top:1px solid #e2e8f0}
.esim-mv footer .err{margin-right:auto;color:#b91c1c;font-size:12px}
.esim-mv button{font:inherit;border-radius:6px;padding:7px 14px;border:1px solid #cbd5e1;background:#fff;color:#1e293b;cursor:pointer}
.esim-mv button.primary{background:#2563eb;border-color:#2563eb;color:#fff;font-weight:600}
.esim-mv button:hover{filter:brightness(.96)}
`;

const el = (tag, props = {}, ...children) => {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children.filter((c) => c != null));
    return node;
};
/** 110 not 110.00000001 */
const show = (n) => String(Number(Number(n).toPrecision(6)));

/**
 * Ask for the missing values, write them into the diagram as one undo step, then call `proceed`.
 * @param {object} editorUi
 * @param {string} study name of the study, for the text
 * @param {function} proceed
 */
export async function askMissingValues(editorUi, study, proceed) {
    const graph = editorUi.editor.graph;
    const elements = readElements(graph);
    const missing = findMissingValues(elements);
    if (!missing.length) { proceed(); return; }
    const [lines, transformers] = await Promise.all([
        missing.some((m) => m.shape === 'Line') ? import('./lineLibraryDialog.js?v=d739e1cd00').then((m) => m.rowDefsLineLibrary) : [],
        missing.some((m) => m.shape === 'Transformer') ? import('./transformerLibraryDialog.js?v=0177a198d9').then((m) => m.rowDefsTransformerLibrary) : []
    ].map((p) => Promise.resolve(p).catch(() => [])));

    if (!document.getElementById('esim-mv-style')) document.head.append(el('style', { id: 'esim-mv-style', textContent: CSS }));
    const previousFocus = document.activeElement;
    const typed = {};              // { id: { attr: text } }: what the user entered or a type brought
    const extras = {};             // { id: { attr: value } }: the other values of the chosen type
    const inputs = [];             // { id, attr, field, input, hint }
    const count = missing.reduce((n, m) => n + m.fields.length, 0);
    missing.push(...findUsefulValues(elements));
    let highlight = null;

    const rows = el('div', { className: 'rows' });
    const error = el('span', { className: 'err' });
    error.setAttribute('role', 'alert');
    const form = el('form', { noValidate: true }, rows, el('footer', {}, error,
        el('button', { type: 'button', textContent: 'Cancel', onclick: () => close() }),
        el('button', { type: 'button', textContent: 'Continue without', title: 'Start the study with the values as they are', onclick: () => { close(); proceed(); } }),
        el('button', { type: 'submit', className: 'primary', textContent: 'Save and continue' })));
    const panel = el('div', { className: 'esim-mv' }, el('header', {},
        el('h2', { id: 'esim-mv-title', textContent: count === 1 ? 'One value is missing' : `${count} values are missing` }),
        el('p', { textContent: `${study} cannot calculate with 0 here. The values are saved in the diagram.` })), form);
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-labelledby', 'esim-mv-title');
    const shade = el('div', { className: 'esim-mv-shade' });

    function close() {
        highlight?.destroy();
        shade.remove();
        panel.remove();
        document.removeEventListener('keydown', onKey, true);
        previousFocus?.focus?.();
    }
    function onKey(event) {
        if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); return; }
        if (event.key !== 'Tab') return;
        const all = [...panel.querySelectorAll('input, select, button')];
        const at = all.indexOf(document.activeElement);
        if (at < 0 || (event.shiftKey ? at === 0 : at === all.length - 1)) {
            event.preventDefault();
            all[event.shiftKey ? all.length - 1 : 0].focus();
        }
    }
    function mark(id) {
        try {
            const cell = graph.getModel().getCell(id);
            highlight ||= new mxCellHighlight(graph, '#2563eb', 4);
            graph.scrollCellToVisible(cell);
            highlight.highlight(graph.view.getState(cell));
        } catch (e) { /* only a help for the eye */ }
    }

    /** Fill the proposals in, and the transformer types that fit the voltages. */
    function refresh() {
        const proposals = proposeVoltages(elements, typed);
        for (const { id, attr, input, hint, field } of inputs) {
            if (field.optional || typed[id]?.[attr] !== undefined) continue;
            const p = proposals[id]?.[attr];
            input.value = p ? show(p.value) : '';
            input.classList.toggle('proposed', !!p);
            hint.textContent = !p ? '' : p.from === 'usual' ? 'usual value' : `as ${p.from}`;
        }
        for (const s of rows.querySelectorAll('select[data-transformer]')) {
            const id = s.dataset.transformer;
            const e = elements.find((x) => x.id === id);
            const volt = (attr) => numberOf(typed[id]?.[attr]) || proposals[id]?.[attr]?.value || numberOf(e.attrs[attr]);
            const chosen = s.value;
            const fit = fittingTransformers(transformers, volt('vn_hv_kv'), volt('vn_lv_kv'));
            if (chosen && !fit.some((t) => t.name === chosen)) fit.unshift(transformers.find((t) => t.name === chosen));
            s.replaceChildren(el('option', { value: '', textContent: 'Choose a type or enter the values' }), ...fit.map((t) => el('option', { value: t.name, textContent: t.name })));
            s.value = chosen;
        }
    }

    function typeSelect(m, types) {
        const select = el('select', {
            onchange: () => {
                const type = types.find((t) => t.name === select.value);
                delete extras[m.id];
                if (!type) return;
                extras[m.id] = Object.fromEntries(TYPE_ATTRS[m.shape].filter((a) => type[a] !== undefined && type[a] !== null).map((a) => [a, type[a]]));
                for (const i of inputs.filter((x) => x.id === m.id && type[x.attr] !== undefined)) {
                    (typed[m.id] ||= {})[i.attr] = show(type[i.attr]);
                    i.input.value = show(type[i.attr]);
                    i.input.classList.remove('proposed', 'bad');
                    i.hint.textContent = '';
                }
                refresh();
            }
        });
        if (m.shape === 'Transformer') select.dataset.transformer = m.id;
        else select.append(el('option', { value: '', textContent: 'Choose a type or enter the values' }), ...types.map((t) => el('option', { value: t.name, textContent: t.name })));
        return el('label', { className: 'wide' }, 'Type from the library', el('div', { className: 'in' }, select));
    }

    const same = {};
    for (const m of missing) same[m.name] = (same[m.name] || 0) + 1;
    for (const m of missing) {
        const fields = el('div', { className: 'fields' });
        const types = m.shape === 'Line' ? lines : m.shape === 'Transformer' ? transformers : [];
        if (types.length && m.fields.some((f) => f.attr !== 'length_km')) fields.append(typeSelect(m, types));
        for (const f of m.fields) {
            const input = el('input', { type: 'text', inputMode: 'decimal', autocomplete: 'off', placeholder: f.optional ? '0' : '' });
            const hint = el('span', { className: 'hint' });
            input.addEventListener('input', () => {
                input.classList.remove('proposed', 'bad');
                hint.textContent = '';
                error.textContent = '';
                if (input.value.trim()) (typed[m.id] ||= {})[f.attr] = input.value;
                else if (typed[m.id]) delete typed[m.id][f.attr];
                if (input.value.trim() || document.activeElement !== input) refresh();
            });
            inputs.push({ id: m.id, attr: f.attr, field: f, input, hint });
            fields.append(el('label', {}, f.label, el('div', { className: 'in' }, input, el('span', { textContent: f.unit })), hint));
        }
        const row = el('fieldset', { onfocusin: undefined }, el('legend', {}, m.name,
            m.name !== m.shape || same[m.name] > 1 ? el('small', { textContent: m.shape }) : null), fields);
        row.addEventListener('focusin', () => mark(m.id));
        rows.append(row);
    }

    form.addEventListener('submit', (event) => {
        event.preventDefault();
        let first = null;
        for (const i of inputs.filter((x) => !x.field.optional)) {
            const pair = i.field.either ? inputs.filter((x) => x.id === i.id && x.field.either === i.field.either) : [i];
            const bad = !pair.some((x) => numberOf(x.input.value) !== 0);
            i.input.classList.toggle('bad', bad);
            if (bad) first ||= i.input;
        }
        if (first) {
            error.textContent = '0 is not possible here.';
            first.focus();
            return;
        }
        const model = graph.getModel();
        model.beginUpdate();
        try {
            for (const m of missing) {
                const cell = model.getCell(m.id);
                const value = cell.value.cloneNode(true);
                Object.entries(extras[m.id] || {}).forEach(([a, v]) => value.setAttribute(a, String(v)));
                inputs.filter((i) => i.id === m.id && i.input.value.trim()).forEach((i) => {
                    const n = numberOf(i.input.value);
                    value.setAttribute(i.attr, show(i.field.negative ? -Math.abs(n) : n));
                });
                model.setValue(cell, value);
            }
        } finally {
            model.endUpdate();
        }
        close();
        proceed();
    });

    document.body.append(shade, panel);
    document.addEventListener('keydown', onKey, true);
    refresh();
    (inputs.find((i) => !i.input.value && !i.field.optional)?.input || inputs[0].input).focus();
}
