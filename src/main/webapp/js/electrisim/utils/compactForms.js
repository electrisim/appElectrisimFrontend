/**
 * Data dialogs with one line for each value: its name and explanation at the left, the input with its unit at the right.
 *
 * The dialogs of the elements build every value as a box of 130 px, so that only five of them are seen at once. They all
 * make it the same way: a grid with a label and its explanation in the first cell and the input in the second. Such rows
 * are recognised here and get their look from one style sheet; nothing else of the dialogs is touched.
 */
import { isUnit, spelled, unitOfField } from './unitNames.js?v=88e16ee453';

const ROW = 'esim-row';
const STYLE_ID = 'esim-compact-forms';
const FIGURES = 'table,canvas,svg,[class*="ag-"]';
// Of a value, of one with more than one input, of tables and charts, of anything else; of the introduction, the tabs and the buttons.
const [ROW_HEIGHT, WIDE_HEIGHT, FIGURE_HEIGHT, OTHER_HEIGHT, FRAME_HEIGHT] = [45, 150, 320, 90, 250];

const STYLE = `
.esim-form{gap:0!important}
.${ROW}{grid-template-columns:minmax(0,1fr) 244px!important;gap:0 18px!important;align-items:center!important;min-height:0!important;padding:5px 4px 5px 8px!important;background:none!important;border:0!important;border-bottom:1px solid #e8edf3!important;border-radius:0!important}
.${ROW}.wide{grid-template-columns:minmax(0,1fr) minmax(300px,1.2fr)!important}
.${ROW}:hover{background:#f8fafc!important}
.${ROW}>:first-child{display:block!important;min-height:0!important}
.${ROW}>:first-child label{display:inline!important;margin:0!important;font-size:13px!important;font-weight:600!important;line-height:1.35!important;color:#1e293b!important}
.${ROW}>:first-child label+div{margin:0!important;font-size:12px!important;font-style:normal!important;line-height:1.35!important;color:#64748b!important}
.${ROW} .esim-code{margin-left:6px;font:11.5px ui-monospace,Menlo,Consolas,monospace;font-weight:400;color:#94a3b8}
.${ROW} .esim-own-unit{display:none}
.${ROW}>:nth-child(2){min-height:0!important;padding:0!important}
.${ROW}:not(.wide)>:nth-child(2){display:flex!important;align-items:center!important;justify-content:flex-end!important;width:100%!important}
.${ROW}:not(.wide)>:nth-child(2)::after{content:attr(data-unit);flex:0 0 54px;padding-left:8px;box-sizing:border-box;font-size:12px;color:#64748b;white-space:nowrap}
.${ROW}:not(.wide) input:not([type=checkbox]):not([type=radio]),.${ROW}:not(.wide) select{flex:1 1 0!important;width:0!important;min-width:0!important;max-width:none!important;margin:0!important;height:28px!important;min-height:0!important;padding:2px 8px!important;border:1px solid #cbd5e1!important;border-radius:4px!important;font-size:13px!important;line-height:1.3!important}
.${ROW}:not(.wide) input:not([type=checkbox]):not([type=radio]):focus,.${ROW}:not(.wide) select:focus{border-color:#2563eb!important;box-shadow:0 0 0 2px rgba(37,99,235,.18)!important}
.${ROW} input[type=number]{text-align:right}
.${ROW} input[type=checkbox]{width:17px!important;height:17px!important;margin:5px 0!important}
@media (max-width:520px){
.${ROW},.${ROW}.wide{grid-template-columns:minmax(0,1fr)!important;gap:5px!important;padding:9px 4px 10px!important}
.${ROW}:not(.wide)>:nth-child(2){justify-content:flex-start!important}
.${ROW}:not(.wide) input:not([type=checkbox]):not([type=radio]),.${ROW}:not(.wide) select{height:34px!important;font-size:16px!important}
}
`;

/**
 * The name of a value, its name in the data and its unit. The dialogs write them in three ways: "Active Power (p_mw) [MW]",
 * "Active Power (MW)" and only "Rated Voltage (vn_kv)".
 */
export function labelParts(text, id) {
    const field = String(id || '').replace(/^esim-[a-z]+-/, '');
    let name = String(text).trim();
    const drop = (part) => { name = name.split(`(${part})`).join('').replace(/\s{2,}/g, ' ').trim(); };
    const inBrackets = [...name.matchAll(/\(([^()]*)\)/g)].map(([, inside]) => inside);
    const code = inBrackets.find((inside) => field && inside.toLowerCase() === field.toLowerCase()) || '';
    if (code) drop(code);
    const [, start, given = ''] = /^(.*?)\s*(?:\[([^\]]*)\])?$/.exec(name);
    name = start;
    const own = given ? '' : inBrackets.find((inside) => inside !== code && isUnit(inside)) || '';
    if (own) drop(own);
    const percent = /^% (.+)$/.exec(name);
    if (percent) [, name] = percent;
    return { name, code, unit: spelled(given || own || (percent ? '%' : '')) };
}

/** The row of a value: { row, text, control } when the label is in one, else null. */
function rowOf(label) {
    const text = label.parentElement;
    const row = text && text.parentElement;
    if (!row || row.children.length !== 2 || row.children[0] !== text || row.style.display !== 'grid' || !/^\d+px$/.test(row.style.minHeight)) return null;
    const control = row.children[1];
    return control.querySelector('input,select,textarea') ? { row, text, control } : null;
}

function compactRow(label) {
    const found = rowOf(label);
    if (!found) return;
    const { row, control } = found;
    if (!row.classList.contains(ROW)) {
        row.classList.add(ROW);
        if (row.parentElement.tagName === 'FORM') row.parentElement.classList.add('esim-form');
        // One input or a list of choices; tables, texts and pairs of inputs keep their room.
        const inputs = control.querySelectorAll('input:not([type=hidden]),select,textarea,button,table,canvas,svg');
        if (inputs.length !== 1 || inputs[0].tagName === 'TEXTAREA') row.classList.add('wide');
    }
    if (label.children.length) return; // done, until the dialog writes another text
    const wide = row.classList.contains('wide');
    const { name, code, unit: written } = labelParts(label.textContent, label.htmlFor);
    const unit = written || (!wide && control.querySelector('input[type=number]') ? unitOfField(code || label.htmlFor) : '');
    if (!code && !unit) return;
    const part = (className, text) => Object.assign(document.createElement('span'), { className, textContent: text });
    label.replaceChildren(name, ...(code ? [part('esim-code', code)] : []), ...(unit ? [part(wide ? 'esim-code' : 'esim-own-unit', ` ${unit}`)] : []));
    if (unit && !wide) control.dataset.unit = unit;
}

/**
 * Makes the rows of a dialog compact, also those that it adds later.
 * @param {HTMLElement} root the content of the dialog
 * @returns {number} how many rows there are now
 */
export function compactForms(root) {
    if (!root || !root.querySelectorAll) return 0;
    root.querySelectorAll('label').forEach(compactRow);
    const count = root.querySelectorAll(`.${ROW}`).length;
    if (count && !document.getElementById(STYLE_ID)) document.head.appendChild(Object.assign(document.createElement('style'), { id: STYLE_ID, textContent: STYLE }));
    if (count && !root.esimCompact) {
        root.esimCompact = true;
        new MutationObserver(() => root.querySelectorAll('label').forEach(compactRow)).observe(root, { childList: true, subtree: true });
    }
    return count;
}

/**
 * The size of a dialog with such rows: no wider than they need, as high as its fullest tab.
 * @returns {[number, number]}
 */
export function compactSize(root, width, height) {
    const forms = [...root.querySelectorAll('form')];
    if (!forms.length) return [width, height];
    const heightOf = (child) => {
        if (child.classList.contains(ROW)) return child.classList.contains('wide') ? WIDE_HEIGHT : ROW_HEIGHT;
        return child.matches(FIGURES) || child.querySelector(FIGURES) ? FIGURE_HEIGHT : OTHER_HEIGHT;
    };
    const most = Math.max(...forms.map((form) => [...form.children].reduce((sum, child) => sum + heightOf(child), 0)));
    const needed = root.querySelector(FIGURES) ? width : root.querySelector('.wide') ? 900 : 780;
    return [Math.min(width, needed), Math.min(height, Math.max(420, FRAME_HEIGHT + most))];
}
