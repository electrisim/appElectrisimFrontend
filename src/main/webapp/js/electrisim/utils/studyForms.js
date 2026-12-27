/**
 * The input dialogs of the studies, one line for each setting: its name at the left, the choice or the figure with its
 * unit at the right. The dialogs build every setting the same way, a label with radio buttons, a tick or an input below
 * it, and read these inputs when the study starts; so the inputs stay, only their look is another one. Settings of the
 * solver are folded together, with what is chosen beside the heading, and so are the files a study can write.
 */
const STYLE_ID = 'esim-study-forms';

const STYLE = `
.es-tidy{row-gap:0!important}
.es-tidy .es-row:not([style*="display: none"]){display:grid!important;grid-template-columns:minmax(0,1fr) fit-content(58%);column-gap:18px;align-items:center;min-height:37px;margin:0!important;padding:4px 0!important;box-sizing:border-box;border:0!important;border-bottom:1px solid #eef2f6!important;background:none!important}
.es-tidy.es-units .es-row:not([style*="display: none"]){grid-template-columns:minmax(0,1fr) fit-content(58%) 34px}
.es-tidy .es-row>label:first-child{grid-column:1;margin:0!important;font-size:13px!important;font-weight:500!important;line-height:1.35!important;color:#1e293b!important}
.es-tidy .es-row>.es-hint{grid-column:1;margin:1px 0 0!important;font-size:12px!important;font-style:normal!important;line-height:1.35!important;color:#64748b!important}
.es-tidy .es-row>.es-control{grid-column:2;grid-row:1;justify-self:end;min-width:0;max-width:100%!important;margin:0!important}
.es-tidy .es-row.es-hinted>.es-control,.es-tidy .es-row.es-hinted.es-unit::after,.es-tidy .es-row.es-hinted.es-tick input[type=checkbox]{grid-row:1/span 3}
.es-tidy .es-row>input.es-control,.es-tidy .es-row>select.es-control,.es-tidy .es-choice{height:30px;box-sizing:border-box;padding:3px 8px!important;border:1px solid #cbd5e1!important;border-radius:6px!important;background-color:#fff!important;color:#1e293b!important;font:13px/1.3 inherit;font-family:inherit!important}
.es-tidy .es-row>input.es-control{width:130px!important;text-align:right}
.es-tidy .es-row>input[type=text].es-control{width:220px!important;text-align:left}
.es-tidy .es-row>select.es-control{width:auto!important;min-width:150px}
.es-tidy .es-row.es-unit::after{content:attr(data-unit);grid-column:3;grid-row:1;margin-left:-10px;font-size:12px;color:#64748b;white-space:nowrap}
.es-tidy .es-seg{display:inline-flex!important;flex-direction:row!important;gap:0!important;padding:0!important;border:1px solid #cbd5e1!important;border-radius:6px!important;background:#fff!important;overflow:hidden}
.es-tidy .es-seg>*{display:block!important;margin:0!important;padding:0!important}
.es-tidy .es-seg>*+*{border-left:1px solid #cbd5e1}
.es-tidy .es-seg input{position:absolute!important;width:1px!important;height:1px!important;margin:0!important;opacity:0;pointer-events:none}
.es-tidy .es-seg label{display:block!important;margin:0!important;padding:5px 12px!important;font-size:13px!important;font-weight:400!important;line-height:18px!important;color:#334155!important;white-space:nowrap;cursor:pointer}
.es-tidy .es-seg label:hover{background:#f1f5f9}
.es-tidy .es-seg input:checked+label{background:#2563eb;color:#fff!important}
.es-tidy .es-seg input:focus-visible+label{box-shadow:inset 0 0 0 2px #93c5fd}
.es-tidy .es-listed{display:none!important}
.es-tidy .es-tick>.es-control{display:contents!important}
.es-tidy .es-tick input[type=checkbox]{grid-column:2;grid-row:1;justify-self:end;width:17px!important;height:17px!important;margin:0 4px 0 0!important}
.es-tidy .es-tick .es-control>:not(input){grid-column:1;margin:0!important;font-size:12px!important;font-weight:400!important;line-height:1.35!important;color:#64748b!important}
.es-tidy .es-tick.es-same>label:first-child{display:none!important}
.es-tidy .es-tick.es-same .es-control>:not(input){font-size:13px!important;font-weight:500!important;color:#1e293b!important}
.es-tidy .es-ticks{display:flex!important;flex-flow:row wrap!important;gap:4px 18px!important}
.es-tidy .es-head,.es-tidy [data-include-controller-group]>:first-child{margin:14px 0 2px!important;padding:0!important;border:0!important;font-size:12px!important;font-weight:600!important;letter-spacing:.02em;color:#64748b!important}
.es-tidy [data-include-controller-group]{gap:0!important;margin:0!important;padding:0!important;border:0!important;background:none!important}
.es-tidy .es-files .es-row{min-height:30px;border:0;padding:2px 0}
.es-tidy details.es-solver{margin:12px 0 4px!important;border:1px solid #e2e8f0;border-radius:8px;background:#f8fafc}
.es-tidy details.es-solver>summary{display:flex;align-items:center;gap:10px;padding:8px 12px;font-size:13px;font-weight:600;color:#334155;cursor:pointer;list-style:none}
.es-tidy details.es-solver>summary::-webkit-details-marker{display:none}
.es-tidy details.es-solver>summary::before{content:"";flex:none;width:6px;height:6px;border:solid #64748b;border-width:0 1.6px 1.6px 0;transform:rotate(-45deg);transition:transform .12s}
.es-tidy details.es-solver[open]>summary::before{transform:rotate(45deg)}
.es-tidy details.es-solver>summary span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:right;font-weight:400;color:#64748b}
.es-tidy details.es-solver>div{padding:0 12px 6px}
.es-tidy details.es-solver .es-row:last-child{border-bottom:0}
.es-intro{margin-bottom:12px!important;padding:0!important;border:0!important;background:none!important;color:#475569!important;font-size:12.5px!important}
.es-intro a{color:#2563eb}
.es-intro .es-title{display:block;margin-bottom:2px;font-size:15px;font-weight:600;color:#1e293b}
.es-intro .es-title+br{display:none}
button.es-cancel{background:#fff!important;color:#334155!important;border:1px solid #cbd5e1!important}
button.es-cancel:hover{background:#f1f5f9!important}
button.es-primary{background:#2563eb!important;border:1px solid #2563eb!important;color:#fff!important}
button.es-primary:hover{background:#1d4ed8!important}
`;

/** Settings of the solver, by the names of their inputs in all dialogs. */
const SOLVER = new Set(['algorithm', 'calculate_voltage_angles', 'initialization', 'init', 'maxIterations', 'tolerance', 'loadmodel', 'controlmode', 'topology', 'inverse_y',
    'numba', 'suppress_warnings', 'delta', 'trafo_loading', 'trafo_model']);
/** Some dialogs give their inputs no names. */
const SOLVER_LABEL = /^(?:max iterations|convergence tolerance|proportional gain)/i;

const UNITS = 'p\\.?u\\.?|pu|%|mm²|mm2|mm|cm|m|km|s|ms|h|hours|years|cycles|kV|V|kA|A|W|kW|MW|kvar|Mvar|MVAr|kVA|MVA|MWh|Hz|°C|°|Ω|Ohm|K·m/W';
const WITH_UNIT = new RegExp(`^(.*\\S)\\s*[([]\\s*(${UNITS})\\s*[)\\]]$`);

/** "Working Distance (mm)" is a name and its unit. */
export function nameAndUnit(text) {
    const [, name, unit] = WITH_UNIT.exec(String(text).trim()) || [null, String(text).trim(), ''];
    return { name, unit: /^p\.?u\.?$/.test(unit) ? 'p.u.' : unit === 'Ohm' ? 'Ω' : unit };
}

/** Choices that stand side by side as buttons: few and short ones. */
export const fitsAsButtons = (texts) => texts.length < 5 && texts.join('').length <= 32;

/** "Export Pandapower Python Code (download .py file)" is "Pandapower Python Code (.py)". */
export function fileLabel(text) {
    const short = String(text).trim().replace(/^Export\s+/i, '').replace(/\(download (\.\w+) file\)/i, '($1)');
    return short[0].toUpperCase() + short.slice(1);
}

/** What is said twice is said once. */
export function saysTheSame(a, b) {
    const [x, y] = [a, b].map((text) => String(text).toLowerCase().replace(/[^a-z0-9]/g, ''));
    return !!x && !!y && (x.includes(y) || y.includes(x));
}

function ensureStyle() {
    if (!document.getElementById(STYLE_ID)) document.head.appendChild(Object.assign(document.createElement('style'), { id: STYLE_ID, textContent: STYLE }));
}

const isShown = (el) => el.style.display !== 'none';
const textOf = (el) => el.textContent.replace(/\s+/g, ' ').trim();
const optionText = (input) => textOf((input.nextElementSibling && input.nextElementSibling.tagName === 'LABEL' && input.nextElementSibling) || input.closest('label') || input.parentElement);

/** Long choices as a list beside the radio buttons, which are hidden and go with it. */
function listOf(radios) {
    const list = document.createElement('select');
    list.className = 'es-control es-choice';
    radios.forEach((radio, i) => list.add(Object.assign(document.createElement('option'), { value: String(i), textContent: optionText(radio), disabled: radio.disabled })));
    const follow = () => { list.selectedIndex = radios.findIndex((radio) => radio.checked); };
    follow();
    list.addEventListener('change', () => radios[Number(list.value)].click());
    radios.forEach((radio) => radio.addEventListener('change', follow));
    return list;
}

/** The parts of a setting: { row, label, control, hints } when the label heads one, else null. */
function partsOf(label) {
    const row = label.parentElement;
    if (!row || row.tagName !== 'DIV' || row.firstElementChild !== label || row.children.length < 2) return null;
    const rest = [...row.children].slice(1);
    const withInput = rest.filter((el) => el.matches('input,select') || el.querySelector('input,select,textarea,button,table'));
    return withInput.length ? { row, label, controls: withInput, hints: rest.filter((el) => !withInput.includes(el)) } : null;
}

/** Whether settings stand side by side in an element: such a group keeps its look. */
function isBeside(el) {
    const { display, flexDirection } = getComputedStyle(el);
    return display === 'grid' || (display === 'flex' && !flexDirection.startsWith('column'));
}

function tidyRow(label) {
    const parts = partsOf(label);
    if (!parts || parts.row.classList.contains('es-row') || parts.row.dataset.esKept || isBeside(parts.row.parentElement)) return;
    const { row, controls, hints } = parts;
    const inputs = controls.flatMap((el) => (el.matches('input,select') ? [el] : [...el.querySelectorAll('input,select,textarea,button,table')]));
    const radios = inputs.filter((el) => el.type === 'radio');
    const ticks = inputs.filter((el) => el.type === 'checkbox');
    let [control] = controls;
    if (radios.length > 1 && radios.length === inputs.length && new Set(radios.map((r) => r.name)).size === 1) {
        if (controls.length > 1) {
            control = document.createElement('div');
            controls[0].before(control);
            control.append(...controls);
        }
        const plain = radios.every((radio) => radio.nextElementSibling && radio.nextElementSibling.tagName === 'LABEL' && radio.parentElement.children.length === 2 && radio.parentElement.parentElement === control);
        if (plain && fitsAsButtons(radios.map(optionText))) control.classList.add('es-seg');
        else {
            control.classList.add('es-listed');
            control.after(control = listOf(radios));
        }
    } else if (ticks.length === 1 && inputs.length === 1 && controls.length === 1 && control.tagName === 'DIV') {
        row.classList.add('es-tick');
        const text = textOf(control);
        if (saysTheSame(text, textOf(label))) row.classList.add('es-same');
        else if (text) row.classList.add('es-hinted');
    } else if (ticks.length > 1 && ticks.length === inputs.length && ticks.length < 5) {
        control.classList.add('es-ticks');
        row.dataset.esKept = '1';
        return;
    } else if (inputs.length !== 1 || !control.matches('input,select') || control.multiple || control.type === 'range') {
        row.dataset.esKept = '1'; // tables, texts, several inputs: they keep their room
        return;
    } else if (control.type === 'number' && !label.children.length) {
        const { name, unit } = nameAndUnit(textOf(label));
        if (unit) {
            label.title = textOf(label);
            label.textContent = name;
            row.dataset.unit = unit;
            row.classList.add('es-unit');
        }
    }
    row.classList.add('es-row');
    control.classList.add('es-control');
    hints.forEach((hint) => hint.classList.add('es-hint'));
    if (hints.length) row.classList.add('es-hinted');
}

const nameOfRow = (row) => {
    const input = row.querySelector('input,select');
    return input ? (input.type === 'radio' ? input.name : input.id || input.name) : '';
};

/** What is chosen in a folded row: "Newton-Raphson", "100 iterations". */
function chosen(row) {
    const choice = row.querySelector('input[type=radio]:checked');
    if (choice) return optionText(choice).replace(/\s*\(.*\)$/, '');
    const input = row.querySelector('input:not([type=radio]),select');
    if (!input || input.type === 'checkbox') return '';
    const value = input.tagName === 'SELECT' ? input.selectedOptions[0] && input.selectedOptions[0].textContent : input.value;
    const label = textOf(row.querySelector('label'));
    if (input.tagName === 'SELECT') return value;
    return /iteration/i.test(label) ? `${value} iterations` : /toleran/i.test(label) ? `tolerance ${value}` : `${label[0].toLowerCase()}${label.slice(1)} ${value}`;
}

/** Folds the settings of the solver, and puts the files that can be written together. */
function group(host) {
    const rows = [...host.children].filter((row) => row.classList.contains('es-row'));
    const solver = rows.filter((row) => SOLVER.has(nameOfRow(row)) || SOLVER_LABEL.test(textOf(row.firstElementChild)));
    if (solver.length > 1 && solver.length < rows.length) {
        const fold = Object.assign(document.createElement('details'), { className: 'es-solver' });
        const now = document.createElement('span');
        const summary = document.createElement('summary');
        const body = document.createElement('div');
        summary.append('Solver settings', now);
        body.append(...solver);
        fold.append(summary, body);
        const tell = () => { now.textContent = [...new Set(solver.filter(isShown).map(chosen).filter((text) => text && !/^(?:Auto|True|False)$/.test(text)))].join(', '); };
        tell();
        fold.addEventListener('change', tell);
        host.append(fold);
    }
    const files = rows.filter((row) => row.classList.contains('es-tick') && /^export/i.test(nameOfRow(row)));
    if (files.length > 1) {
        const box = Object.assign(document.createElement('div'), { className: 'es-files' });
        box.append(Object.assign(document.createElement('div'), { className: 'es-head', textContent: 'Save as files' }), ...files);
        files.forEach((row) => {
            const text = row.querySelector('.es-control>:not(input)');
            if (text && !text.children.length) text.textContent = fileLabel(textOf(text));
        });
        host.append(box);
    }
}

/**
 * Makes the settings in a study dialog compact.
 * @param {HTMLElement} host the element whose children are the settings
 * @returns {number} how many there are
 */
export function tidyStudyForm(host) {
    if (!host || !host.querySelectorAll) return 0;
    ensureStyle();
    host.querySelectorAll('label').forEach(tidyRow);
    const rows = host.querySelectorAll('.es-row').length;
    if (!rows) return 0;
    host.classList.add('es-tidy');
    if (host.querySelector('.es-unit')) host.classList.add('es-units');
    group(host);
    return rows;
}

/**
 * The frame around settings or data: a quiet introduction and one button that stands out.
 * @param {string|null} [heading] what a dialog without a title bar is about; it takes the place of "Configure … Parameters"
 */
export function tidyStudyFrame(box, heading = null) {
    ensureStyle();
    box.querySelectorAll('div').forEach((el) => {
        if (!/^rgb\((?:232, 244, 252|227, 242, 253|231, 243, 255)\)$/.test(el.style.backgroundColor) || el.closest('form')) return;
        el.classList.add('es-intro');
        // "Configure load flow calculation parameters": the title says that already.
        const head = el.firstElementChild;
        if (!head || head.tagName !== 'STRONG' || !/^Configure\b/.test(head.textContent)) return;
        if (heading !== null) {
            head.classList.add('es-title');
            if (heading) head.textContent = heading;
        } else {
            if (head.nextElementSibling && head.nextElementSibling.tagName === 'BR') head.nextElementSibling.remove();
            head.remove();
        }
    });
    box.querySelectorAll('button').forEach((button) => {
        if (textOf(button) !== 'Cancel') return;
        let bar = button.parentElement;
        while (bar !== box && bar.parentElement && !bar.parentElement.querySelector('input,select,textarea,form,table')) bar = bar.parentElement;
        // "Library, Import, Cancel, Apply": the last one does what the dialog is for.
        const all = [...bar.querySelectorAll('button')];
        all.forEach((other, i) => other.classList.add(i === all.length - 1 && other !== button ? 'es-primary' : 'es-cancel'));
    });
}
