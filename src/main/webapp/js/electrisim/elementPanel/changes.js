/** Changes of the data of elements with what the diagram has to show of them: for the panel and the right-click menu. */
import { syncInServiceCellStyle } from '../utils/inServiceCellStyle.js?v=594274239c';
import { attribute, setData } from '../utils/networkCells.js?v=2283694c7e';
import { renameLabel } from '../utils/nameplates.js?v=36ea8937c1';
import { isTrue } from './fields.js?v=8dc6c71a59';

/**
 * Changes a value of one or more elements, as one step to undo.
 * @param {string|((before: string) => string)} text what the value becomes
 */
export function changeData(graph, cells, name, text) {
    const { model } = graph;
    model.beginUpdate();
    try {
        for (const cell of cells) {
            const before = attribute(cell, name);
            const value = typeof text === 'function' ? text(before) : text;
            if (before === value) continue;
            setData(model, cell, { [name]: value });
            if (name === 'name') renameLabel(graph, cell, before, value);
            if (name === 'closed' && window.updateSwitchCellStyle) window.updateSwitchCellStyle(graph, cell, isTrue(value));
            if (name === 'in_service') syncInServiceCellStyle(graph, cell);
        }
    } finally {
        model.endUpdate();
    }
}
