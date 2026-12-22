/** Small DOM helpers of the Map Editor panels. Text always goes in as text, never as HTML. */

export function el(tag, attrs = {}, children = []) {
    const node = document.createElement(tag);
    Object.entries(attrs).forEach(([key, value]) => {
        if (value === null || value === undefined) return;
        if (key === 'text') node.textContent = value;
        else if (key === 'class') node.className = value;
        else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
        else if (key === 'checked' || key === 'disabled' || key === 'value') node[key] = value;
        else node.setAttribute(key, value);
    });
    children.forEach((c) => { if (c !== null && c !== undefined) node.append(c); });
    return node;
}

/** Labelled number; onChange gets a number, or '' when the field is optional and empty. */
export function numberField(label, value, unit, attrs, onChange) {
    const { title, ...rest } = attrs || {};
    const input = el('input', { type: 'number', step: 'any', ...rest, value: value ?? '' });
    input.addEventListener('change', () => {
        const optional = 'placeholder' in rest;
        const n = Number(input.value);
        if (input.value === '') {
            if (optional) onChange('');
            else input.value = value;
            return;
        }
        if (!Number.isFinite(n) || (rest.min !== undefined && n < rest.min) || (rest.max !== undefined && n > rest.max)) {
            input.reportValidity();
            input.value = value ?? '';
            return;
        }
        value = n;
        onChange(n);
    });
    return el('label', { class: 'emap-field', title }, [el('span', { text: unit ? `${label} (${unit})` : label }), input]);
}

export function textField(label, value, onChange) {
    const input = el('input', { type: 'text', value: value ?? '', maxlength: 80 });
    input.addEventListener('change', () => onChange(input.value.trim()));
    return el('label', { class: 'emap-field' }, [el('span', { text: label }), input]);
}

export function selectField(label, options, value, onChange) {
    const select = el('select', {}, options.map(([v, text]) => el('option', { value: v, text })));
    select.value = value;
    select.addEventListener('change', () => onChange(select.value));
    return el('label', { class: 'emap-field' }, [el('span', { text: label }), select]);
}

export function checkField(label, checked, onChange, title) {
    const input = el('input', { type: 'checkbox', checked: !!checked });
    input.addEventListener('change', () => onChange(input.checked));
    return el('label', { class: 'emap-check', title }, [input, el('span', { text: label })]);
}

export function downloadText(name, text, type) {
    const a = el('a', { href: URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` })), download: name });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
