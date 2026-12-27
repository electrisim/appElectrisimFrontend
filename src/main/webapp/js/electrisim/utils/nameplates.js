/**
 * Names and ratings beside the elements, as in ETAP: "TR-1 / 16 MVA / 110/6.3 kV / YNd5, uk 10 %".
 *
 * A nameplate is a child cell without size. Its text comes from the data of its element whenever it is drawn, so what a
 * dialog, a table or an undo changes shows at once; values that are not entered yet are left out. The text is level and
 * runs away from the element however that is turned. The cell keeps the text as its label for programs that do not know
 * nameplates. View > Element Ratings switches the ratings off, the names stay.
 */
const MARK = 'nameplate';
const STORAGE_KEY = 'electrisimElementRatings';

let ratings = true;
try {
    ratings = localStorage.getItem(STORAGE_KEY) !== 'off';
} catch (e) { /* storage may be blocked */ }

const number = (v) => (v == null || String(v).trim() === '' ? NaN : Number(v));
/** At most four digits that count: 16, 0.63, 6.3, 160. */
const short = (n) => String(Number(n.toPrecision(4)));

/** 16 MVA, 630 kVA; '' without a value. */
function power(mega, unit) {
    const n = Math.abs(number(mega));
    if (!(n > 0)) return '';
    return n < 1 ? `${short(n * 1000)} k${unit}` : `${short(n)} M${unit}`;
}

/** 160/160/50 MVA, 110/20 kV; '' unless all are there. */
const several = (values, unit) => (values.every((v) => number(v) > 0) ? `${values.map((v) => short(number(v))).join('/')} ${unit}` : '');

/**
 * The vector group with the clock hour of the phase shift: YNd5. Between a star and a delta or zigzag winding, and between
 * a delta and a star, the hour is odd, else even: data without a phase shift do not make a Dyn0.
 */
function vectorGroup(group, shift) {
    const windings = /^(Y|D|Z)N?(y|d|z)/.exec(group || '');
    if (!windings || /\d/.test(group)) return group || '';
    const hour = ((Math.round(number(shift) / 30) || 0) % 12 + 12) % 12;
    const odd = (windings[1] === 'Y') !== (windings[2] === 'y');
    return (hour % 2 === 1) === odd ? group + hour : group;
}

/** Whether a name says a value already, however it is spaced: "T1 160 MVA 220/66 kV" says 160 MVA, not 60 MVA. */
function says(name, value) {
    const pattern = value.replace(/\s/g, '').replace(/[^\w]/g, '\\$&');
    return new RegExp(`(?:^|[^\\d.])${pattern}`, 'i').test(String(name || '').replace(/[\s_]/g, ' ').replace(/(\d) (?=[a-z])/gi, '$1'));
}

/**
 * The lines under the name of an element: what the name does not say.
 * @param {string} type shapeELXXX
 * @param {(name: string) => string|null} get its data
 */
export function ratingOf(type, get) {
    const lines = (...rows) => rows.map((row) => [].concat(row).filter((part) => part && !says(get('name'), part)).join(', ')).filter(Boolean);
    const thousandth = (name) => number(get(name)) / 1000;
    const uk = number(get('vk_percent')) > 0 ? `uk ${short(number(get('vk_percent')))} %` : '';
    switch (type) {
        case 'Transformer': {
            // Converted networks say 9900 MVA when they know no size.
            const size = number(get('sn_mva')) < 5000 ? power(get('sn_mva'), 'VA') : '';
            const n = number(get('parallel'));
            const shown = n > 1 ? `${short(n)} × ${size}` : size;
            // Without its size nothing was entered yet: the voltages are defaults.
            return size ? lines(shown, several([get('vn_hv_kv'), get('vn_lv_kv')], 'kV'), [vectorGroup(get('vector_group'), get('shift_degree')), uk]) : [];
        }
        case 'Transformer 1ph':
            return lines(power(thousandth('sn_kva'), 'VA'), several([get('vn_hv_kv'), get('vn_lv_kv')], 'kV'), uk);
        case 'Three Winding Transformer': {
            const size = several([get('sn_hv_mva'), get('sn_mv_mva'), get('sn_lv_mva')], 'MVA');
            return size ? lines(size, several([get('vn_hv_kv'), get('vn_mv_kv'), get('vn_lv_kv')], 'kV'), get('vector_group')) : [];
        }
        case 'Load': {
            const [p, q] = [number(get('p_mw')) || 0, number(get('q_mvar')) || 0];
            return lines(p ? [power(p, 'W'), q ? `cos φ ${(Math.abs(p) / Math.hypot(p, q)).toFixed(2)}` : ''] : power(q, 'var'));
        }
        case 'Generator':
        case 'Static Generator':
            return lines([power(get('sn_mva'), 'VA'), power(get('p_mw'), 'W')]);
        case 'Wind Turbine':
        case 'Load DC':
            return lines(power(get('p_mw'), 'W'));
        case 'PVSystem':
            return lines(power(thousandth('pmpp'), 'Wp'));
        case 'Load 1ph':
        case 'Generator 1ph':
            return lines(power(thousandth('p_kw'), 'W'));
        case 'External Grid':
            // The palette starts with an unlimited grid.
            return number(get('s_sc_max_mva')) < 1e5 ? lines(`S″k ${short(number(get('s_sc_max_mva')))} MVA`) : [];
        case 'Motor':
            return lines([power(get('pn_mech_mw'), 'W'), several([get('vn_kv')], 'kV')]);
        case 'Storage':
            // The power is what it gives or takes at the moment, so its size comes first.
            return lines([power(get('sn_mva'), 'VA') || power(get('p_mw'), 'W'), power(get('max_e_mwh'), 'Wh')].filter(Boolean).join(' / '));
        case 'Capacitor':
        case 'Shunt Reactor':
            return lines(power(number(get('q_mvar')) * (number(get('max_step')) || 1), 'var'));
        default:
            return [];
    }
}

const typeOf = (cell) => (/(?:^|;)shapeELXXX=([^;]+)/.exec((cell && cell.style) || '') || [])[1] || '';
const dataOf = (cell) => (name) => (cell && cell.value && cell.value.getAttribute ? cell.value.getAttribute(name) : null);
const escapeHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The voltage that stands beside the name of a busbar: 20 kV; '' when the name says it. */
function levelBeside(name, vnKv) {
    const kv = number(vnKv);
    if (!(kv > 0)) return '';
    const level = `${short(kv)} kV`;
    return says(name, level) || says(name, `${Math.round(kv * 1000)} V`) ? '' : level;
}

/** The nameplate of a busbar as plain text. */
export const busText = (name, vnKv) => [name, levelBeside(name, vnKv)].filter(Boolean).join('  ');

/** The longest line of a name that does not stand at a busbar. */
export const NAME_LENGTH = 24;

/** A long name in several lines, broken between words but not between a number and its unit. */
const inLines = (name) => name.split(/\s+(?!(?:[kMG]?(?:W|Wh|Wp|VA|var|V|A)|km|%)(?:[\s,]|$))/).reduce((lines, word) => {
    const last = lines.length - 1;
    if (last >= 0 && lines[last].length + 1 + word.length <= NAME_LENGTH) lines[last] += ` ${word}`;
    else lines.push(word);
    return lines;
}, []);

const isOut = (cell) => /^(?:false|0|no)$/i.test(String(dataOf(cell)('in_service') || '').trim());

/** The text of the nameplate of an element. beside: it stands left of a busbar, not over it. */
export function nameplateHtml(cell, beside = false) {
    const get = dataOf(cell);
    const type = typeOf(cell);
    const given = (get('name') || '').trim();
    // "-" is the name a new transformer gets.
    const name = given && given !== '-' ? given : type;
    const isBar = /^(?:DC )?Bus$/.test(type);
    const title = isBar && !beside ? escapeHtml(name) : inLines(name).map(escapeHtml).join('<br>');
    const out = isOut(cell) ? `${isBar && !beside ? '&nbsp;&nbsp;' : '<br>'}<font color="#b45309" style="font-size: 75%">out of service</font>` : '';
    if (!ratings) return title + out;
    const level = isBar ? levelBeside(name, get('vn_kv')) : '';
    return title + (level && `&nbsp;&nbsp;${level}`) + ratingOf(type, get).map((line) => `<br><font style="font-size: 75%">${escapeHtml(line)}</font>`).join('') + out;
}

export const isNameplate = (cell) => !!(cell && cell.vertex && cell.value && cell.value.getAttribute && cell.value.getAttribute(MARK) === '1');

/** Where names stand: under or over what the picture of the element shows (y as a part of its height), or left of it. */
export const below = (y = 1) => [0.5, y, 'align=center;verticalAlign=top;spacingTop=-4;'];
export const above = (y = 0) => [0.5, y, 'align=center;verticalAlign=bottom;spacingBottom=4;'];
export const left = [0, 0.5, 'align=right;verticalAlign=middle;spacingRight=4;'];

const styleAt = (place) => `html=1;connectable=0;editable=0;${place[2]}`;

/** Gives an element its nameplate, once. */
export function addNameplate(graph, vertex, place) {
    const plate = (vertex.children || []).find(isNameplate);
    if (plate) return plate;
    const value = mxUtils.createXmlDocument().createElement('object');
    value.setAttribute('label', nameplateHtml(vertex));
    value.setAttribute(MARK, '1');
    return graph.insertVertex(vertex, null, value, place[0], place[1], 0, 0, styleAt(place), true);
}

/** Puts the nameplate of an element somewhere else. */
export function placeNameplate(graph, vertex, place) {
    const plate = (vertex.children || []).find(isNameplate);
    if (!plate) return;
    const { model } = graph;
    const geometry = plate.geometry.clone();
    geometry.offset = null;
    [geometry.x, geometry.y] = place;
    model.setGeometry(plate, geometry);
    model.setStyle(plate, styleAt(place));
}

/** The name of a short busbar stands left of it: over the bar it would lie on the wire from above. */
export function nameShortBar(graph, bus) {
    const text = busText(bus.value.getAttribute('name'), bus.value.getAttribute('vn_kv'));
    if (bus.geometry.width < 2 * (text.length * 6.4 + 10)) placeNameplate(graph, bus, left);
}

/** The view turns the place of a child with its element; the text stays level and still runs away from the element. */
function levelStyle(style, cell) {
    const turn = Number((/(?:^|;)rotation=(-?[\d.]+)/.exec(cell.parent.style || '') || [])[1]) || 0;
    if (!turn && !style.rotation) return style;
    const [sin, cos] = [Math.sin(turn * Math.PI / 180), Math.cos(turn * Math.PI / 180)];
    // The side of the element where the name stands, turned with it.
    const [x, y] = style.verticalAlign === 'top' ? [0, 1] : style.align === 'right' ? [-1, 0] : [0, -1];
    const [dx, dy] = [x * cos - y * sin, x * sin + y * cos];
    return {
        ...style,
        rotation: 0,
        align: dx > 0.3 ? 'left' : dx < -0.3 ? 'right' : 'center',
        verticalAlign: dy > 0.3 ? 'top' : dy < -0.3 ? 'bottom' : 'middle'
    };
}

/**
 * After the name of an element was changed: a label of an older diagram that says the old name, or the type of the
 * element, says the new name. A label that somebody wrote something else into stays.
 */
export function renameLabel(graph, cell, oldName, newName) {
    if (newName == null || (cell.children || []).some(isNameplate)) return;
    const { model } = graph;
    const says = (text) => [oldName, typeOf(cell)].some((t) => t && String(text).replace(/\s/g, '') === String(t).replace(/\s/g, ''));
    const label = (cell.children || []).find((child) => child.vertex && child.geometry && child.geometry.relative &&
        !/shapeELXXX=/.test(child.style || '') && typeof child.value === 'string' && child.value.trim());
    if (label) {
        if (says(label.value) && label.value !== newName) model.setValue(label, String(newName));
        return;
    }
    const own = dataOf(cell)('label');
    if (own && says(own) && own !== newName) {
        const value = cell.value.cloneNode(true);
        value.setAttribute('label', String(newName));
        model.setValue(cell, value);
    }
}

/** The view writes the nameplates, and again when anything about their element changes. */
export function installNameplates(Graph) {
    const proto = Graph && Graph.prototype;
    if (!proto || proto.electrisimNameplates) return;
    proto.electrisimNameplates = true;
    const { getLabel, getCellStyle, processChange } = proto;
    proto.getLabel = function (cell) {
        // What is saved follows what is shown; it is no change of its own.
        if (isNameplate(cell) && cell.parent) cell.value.setAttribute('label', nameplateHtml(cell.parent, /align=right/.test(cell.style)));
        return getLabel.apply(this, arguments);
    };
    proto.getCellStyle = function (cell) {
        const style = getCellStyle.apply(this, arguments);
        return isNameplate(cell) && cell.parent ? levelStyle(style, cell) : style;
    };
    proto.processChange = function (change) {
        processChange.apply(this, arguments);
        const cells = change.child ? [change.child] : (change.cell && change.cell.children) || [];
        cells.filter((cell) => cell.parent && isNameplate(cell)).forEach((cell) => {
            this.view.invalidate(cell, false, false);
            const state = this.view.getState(cell);
            if (state) state.invalidStyle = true;
        });
    };
}

/** View > Element Ratings */
export function installRatingsAction(ui) {
    if (!ui || !ui.actions || ui.actions.get('elementRatings')) return;
    const action = ui.actions.addAction('elementRatings', () => {
        ratings = !ratings;
        try {
            localStorage.setItem(STORAGE_KEY, ratings ? 'on' : 'off');
        } catch (e) { /* storage may be blocked */ }
        ui.editor.graph.refresh();
    });
    action.label = 'Element Ratings';
    action.setToggleAction(true);
    action.setSelectedCallback(() => ratings);
}
