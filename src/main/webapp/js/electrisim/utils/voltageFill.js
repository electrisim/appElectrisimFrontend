/**
 * Voltages that follow from the diagram: the busbar at the 20 kV side of a transformer has 20 kV, a line has the same
 * voltage at both ends, a capacitor is rated for that of its busbar. They are filled in where none is entered yet; what
 * was entered stays.
 */
import { attribute, isBar, otherEnd, setData, terminalOf, terminalsIn, typeOf, wiresOf } from './networkCells.js?v=d57058b8cb';

/** The voltages in the data of an element, in the order of its terminals. */
export const RATED = {
    Bus: ['vn_kv'],
    'DC Bus': ['vn_kv'],
    Transformer: ['vn_hv_kv', 'vn_lv_kv'],
    'Three Winding Transformer': ['vn_hv_kv', 'vn_mv_kv', 'vn_lv_kv'],
    'Shunt Reactor': ['vn_kv'],
    Capacitor: ['vn_kv'],
    Motor: ['vn_kv']
};

/** These have the same voltage on both sides. */
const THROUGH = /^(?:Switch|Impedance|TCSC)$/;

const kvOf = (cell, name) => Math.max(0, Number(attribute(cell, name)) || 0);
const isEmpty = (cell, name) => attribute(cell, name) !== null && kvOf(cell, name) === 0;

/** The busbars that have the same voltage as this one, over lines, switches and impedances. */
function levelWith(model, bar) {
    return wiresOf(model, bar).map((edge) => otherEnd(edge, bar)).flatMap((cell) => (
        THROUGH.test(typeOf(cell)) ? wiresOf(model, cell).map((edge) => otherEnd(edge, cell)) : [cell]
    )).filter((cell) => cell !== bar && isBar(cell) && typeOf(cell) === typeOf(bar));
}

/** The windings and shunts at a busbar: the element and the name of its voltage. */
function ratedAt(model, bar) {
    return wiresOf(model, bar).flatMap((edge) => {
        const cell = otherEnd(edge, bar);
        const names = !isBar(cell) && RATED[typeOf(cell)];
        const terminals = names && terminalsIn(cell);
        return terminals ? [{ cell, name: names[names.length > 1 ? terminalOf(edge, cell, terminals) : 0] }] : [];
    });
}

/** The voltage of a busbar enters a winding or shunt; the high voltage side of a transformer stays the higher one. */
function rate(model, cell, name, kv) {
    const names = RATED[typeOf(cell)];
    const at = names.indexOf(name);
    if (names.slice(0, at).every((n) => !kvOf(cell, n) || kvOf(cell, n) >= kv) && names.slice(at + 1).every((n) => kvOf(cell, n) <= kv)) {
        setData(model, cell, { [name]: kv });
    } else if (names.length === 2) {
        // It stands upside down between its busbars: the studies take the higher one as its high voltage side.
        const other = kvOf(cell, names[1 - at]);
        setData(model, cell, { [names[0]]: Math.max(kv, other), [names[1]]: Math.min(kv, other) });
    }
}

/**
 * Fills in what follows from some cells and goes on from there.
 * @param cells busbars, elements, switches, and lines or connections
 */
export function spreadVoltages(model, cells) {
    const todo = [...cells].flatMap((cell) => (cell.edge ? [cell.source, cell.target] : [cell])).flatMap((cell) => (
        isBar(cell) || !cell ? [cell] : wiresOf(model, cell).map((edge) => otherEnd(edge, cell))
    ));
    const done = new Set();
    while (todo.length) {
        const bar = todo.pop();
        if (!isBar(bar) || done.has(bar)) continue;
        const [near, rated] = [levelWith(model, bar), ratedAt(model, bar)];
        if (isEmpty(bar, 'vn_kv')) {
            const from = [...near.map((cell) => ({ cell, name: 'vn_kv' })), ...rated].find(({ cell, name }) => kvOf(cell, name) > 0);
            if (!from) continue;
            setData(model, bar, { vn_kv: kvOf(from.cell, from.name) });
        }
        const kv = kvOf(bar, 'vn_kv');
        if (!kv) continue;
        done.add(bar);
        rated.filter(({ cell, name }) => isEmpty(cell, name)).forEach(({ cell, name }) => rate(model, cell, name, kv));
        todo.push(...near.filter((cell) => isEmpty(cell, 'vn_kv')));
    }
}

/** Whether a change of the data of a cell says a voltage that was not known. */
export function enteredVoltage(cell, previous) {
    const before = { value: previous };
    return (RATED[typeOf(cell)] || []).some((name) => kvOf(cell, name) > 0 && !kvOf(before, name));
}
