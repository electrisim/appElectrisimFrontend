/** Side panel of the map windows for several selected elements, and the ways to select them. Shared by both map windows. */
import { el } from './mapDom.js?v=7fcf2447d5';

/**
 * @param {object} map MapEditor
 * @param {object} options onDelete(): delete the selected elements; extra: nodes between the list and the delete button
 */
export function selectionPanel(map, { onDelete, extra = [] } = {}) {
    const n = map.selection.size;
    const kinds = map.kinds(n ? [...map.selection] : undefined);
    const total = map.kinds().reduce((a, k) => a + k.ids.length, 0);
    const button = (text, onclick, attrs = {}) => el('button', { type: 'button', class: 'emap-wide', text, onclick, ...attrs });
    const list = kinds.map(({ name, ids }) => button(`${name}: ${ids.length}`, () => map.selectMany(ids), { style: 'text-align:left', title: n ? `Keep only these selected` : `Select all of these` }));
    if (!n) {
        return [
            el('p', { class: 'emap-note', text: 'Click an element, an area or a corridor on the map to see and change its data.' }),
            total ? el('h4', { text: 'Select several' }) : null,
            total ? el('p', { class: 'emap-note', text: 'All of one kind, or everything. On the map: "Select in a box", or hold Shift and drag. Ctrl or Shift and click adds or removes one element.' }) : null,
            ...(total ? list : []), total ? button(`Select all: ${total}`, () => map.selectAll(), { title: 'Ctrl+A' }) : null
        ].filter(Boolean);
    }
    return [
        el('h3', { text: `${n} elements selected` }),
        kinds.length > 1 ? el('p', { class: 'emap-note', text: 'Click a kind to keep only that one selected.' }) : null, ...(kinds.length > 1 ? list : [el('p', { text: `${kinds[0].name}: ${n}` })]),
        ...extra,
        button(`Delete these ${n} elements`, onDelete, { class: 'emap-wide emap-danger', title: 'Del. Undo brings them back.' }),
        n < total ? button(`Select all: ${total}`, () => map.selectAll(), { title: 'Ctrl+A' }) : null,
        button('Clear the selection', () => map.clearSelection(), { title: 'Esc' })
    ].filter(Boolean);
}
