/**
 * "Find a study" field at the top of the Simulate menu.
 *
 * The menu lists more than 30 entries and is taller than a laptop screen. Typing filters it by name and by
 * what people call the study: "fault" finds Short Circuit, "n-1" Contingency Analysis, "ampacity" Cable
 * Current Rating. Up and Down move through the matches, Enter opens one, Escape clears the field and then
 * closes the menu.
 *
 * app.min.js calls window.electrisimAddMenuSearch(menu) when it builds the menu.
 * matchesStudy() has no DOM access and is checked by scripts/menu-search.test.js.
 */

/** Other words for the entries, by label. All lower case. */
export const STUDY_WORDS = {
    'Check Connections...': 'validate errors unconnected model check problems',
    'Connection Lock (auto-connect)': 'snap wires',
    'Load Flow': 'power flow lf newton raphson voltage losses loading pandapower opendss steady state',
    'Contingency Analysis': 'n-1 n1 outage security',
    'Time Series Simulation': 'quasi-dynamic qsts profile daily yearly load curve',
    'Optimal Power Flow': 'opf dispatch cost economic dispatch',
    'Short Circuit': 'fault iec 60909 ansi c37 ikss breaker current sc',
    'Protection Coordination': 'relay fuse tcc selectivity overcurrent idmt grading',
    'Arc Flash (IEEE 1584)': 'incident energy ppe boundary safety',
    'Voltage Stability Margin (P-V Curves)': 'pv curve nose collapse loadability q-v',
    'Data Center Load Loss': 'datacenter ride-through ups fault voltage dip',
    'Motor Starting': 'inrush voltage dip locked rotor acceleration',
    'Overvoltage Cascade': 'overvoltage trip chain reactive power reactor load rejection',
    'Transient Stability (ANDES) & EMT Waveforms': 'rms dynamic rotor angle critical clearing time swing electromagnetic transients emtp atp overvoltage lightning surge arrester',
    'Eigenvalue Analysis (ANDES)': 'small signal modes damping oscillation',
    'Grid-Forming STATCOM EMT Test': 'electromagnetic transient gfm supercapacitor',
    'Grid Code Compliance (P-Q)': 'reactive power capability rfg entso-e pq',
    'Grid Code Compliance (V-Q)': 'u-q voltage reactive power capability rfg vq',
    'Weak Grid Connection (CIGRE TB 671)': 'scr short circuit ratio wind',
    'Offshore Wind Export Availability': 'reliability energy not supplied outage',
    'Harmonic Analysis': 'thd ieee 519 distortion resonance filter power quality',
    'Harmonic Assessment (CIGRE TB 766 / TB 928)': 'thd iec 61000 emission converter stability filter',
    'BESS Preliminary Design': 'battery storage sizing',
    'BESS Sizing for Busbar Requirements': 'battery storage',
    'BESS Dispatch Reversal (OpenDER)': 'battery storage charge discharge',
    'Microgrid Design (Beta)': 'commune gmina community energy cooperative cluster solar pv photovoltaic battery storage heat pump tariff price self-sufficiency island',
    'Offshore Wind Farm Design': 'export cable substation array',
    'Cable Current Rating (IEC 60287)': 'ampacity ampere capacity temperature sizing',
    'Grid-Forming STATCOM Sizing (Supercapacitors)': 'supercapacitor inertia gfm',
    'Data Center Site Screening (Beta)': 'datacenter hosting capacity headroom interconnection',
    'Economic Analysis': 'cost capex opex losses npv',
    'Other...': 'request missing study feature'
};

const plain = (text) => String(text || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/** True when every word typed is found in the label, its group or its other names. */
export function matchesStudy(query, label, group = '') {
    const words = plain(query).split(/\s+/).filter(Boolean);
    if (!words.length) return true;
    const text = plain(`${label} ${group} ${STUDY_WORDS[label] || ''}`);
    // "p-q" also finds "PQ", and the other way round
    const joined = text.replace(/[-.]/g, '');
    return words.every((w) => text.includes(w) || (w.length > 1 && joined.includes(w.replace(/[-.]/g, ''))));
}

const isHeading = (row) => row.classList.contains('geMenuSectionHeader');
const isItem = (row) => /\bmxPopupMenuItem/.test(row.className);

/** Runs an entry the way a click does: mxPopupMenu listens for a press and a release on its row. */
function choose(row) {
    const events = window.PointerEvent ? ['pointerdown', 'pointerup'] : ['mousedown', 'mouseup'];
    const Type = window.PointerEvent || window.MouseEvent;
    const { left, top } = row.getBoundingClientRect();
    events.forEach((name) => row.dispatchEvent(new Type(name, {
        bubbles: true, cancelable: true, button: 0, pointerType: 'mouse', isPrimary: true, clientX: left + 20, clientY: top + 8
    })));
}

export function addMenuSearch(menu) {
    if (!menu || !menu.div || !menu.tbody || menu.div.querySelector('.geMenuSearch')) return null;

    const box = document.createElement('div');
    box.className = 'geMenuSearch';
    const input = document.createElement('input');
    input.type = 'search';
    input.placeholder = 'Find a study, e.g. fault, n-1, ampacity';
    input.setAttribute('aria-label', 'Find a study');
    input.autocomplete = 'off';
    input.spellcheck = false;
    const none = document.createElement('div');
    none.className = 'geMenuSearchNone';
    none.setAttribute('role', 'status');
    none.hidden = true;
    box.append(input);
    menu.div.insertBefore(box, menu.table);
    menu.div.append(none);

    let active = null;
    // Every group has a table body of its own when they stand side by side (Menus.arrangeInColumns)
    const bodies = () => [...menu.table.children].filter((body) => body.tagName === 'TBODY');
    const rows = () => bodies().flatMap((body) => [...body.children]);
    const visibleItems = () => rows().filter((r) => isItem(r) && r.style.display !== 'none');

    function setActive(row) {
        // An attribute, because mxPopupMenu overwrites the class of a row when the pointer leaves it
        if (active) active.removeAttribute('data-search-active');
        active = row || null;
        if (!active) return;
        active.setAttribute('data-search-active', '');
        active.scrollIntoView({ block: 'nearest' });
    }

    function filter() {
        const query = input.value;
        const searching = query.trim() !== '';
        let heading = null;
        rows().forEach((row) => {
            if (isHeading(row)) {
                heading = row;
                row.style.display = searching ? 'none' : '';
            } else if (isItem(row)) {
                const show = matchesStudy(query, row.innerText.trim(), heading ? heading.innerText.trim() : '');
                row.style.display = show ? '' : 'none';
                if (show && heading) heading.style.display = '';
            } else {
                row.style.display = searching ? 'none' : ''; // separators
            }
        });
        bodies().forEach((body) => { body.style.display = [...body.children].some((row) => row.style.display !== 'none') ? '' : 'none'; });
        const items = visibleItems();
        none.hidden = items.length > 0;
        none.textContent = items.length ? '' : `No study matches "${query.trim()}". Try another word.`;
        setActive(searching ? items[0] : null);
    }

    input.addEventListener('input', filter);
    input.addEventListener('keydown', (e) => {
        e.stopPropagation(); // the editor's shortcuts
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            const items = visibleItems();
            if (!items.length) return;
            const step = e.key === 'ArrowDown' ? 1 : -1;
            const at = items.indexOf(active);
            setActive(items[at < 0 ? (step > 0 ? 0 : items.length - 1) : (at + step + items.length) % items.length]);
            e.preventDefault();
        } else if (e.key === 'Enter') {
            if (active) choose(active);
            e.preventDefault();
        } else if (e.key === 'Escape') {
            if (input.value) {
                input.value = '';
                filter();
            } else {
                menu.hideMenu();
            }
            e.preventDefault();
        }
    });
    // A press on the field must not reach the menu, which would take it for a click on an entry or outside
    ['pointerdown', 'mousedown', 'touchstart', 'pointerup', 'mouseup', 'click'].forEach((name) =>
        box.addEventListener(name, (e) => e.stopPropagation()));

    // The menu is put on the page after it has been built. No focus on touch screens: the keyboard would cover it.
    setTimeout(() => {
        if (input.isConnected && window.matchMedia('(hover: hover)').matches) input.focus({ preventScroll: true });
    }, 0);
    return input;
}

if (typeof window !== 'undefined') window.electrisimAddMenuSearch = addMenuSearch;
