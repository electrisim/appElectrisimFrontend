/** The entries of the right-click menu for what is selected. No DOM: tested in Node. */

/** What hangs from a busbar, by its names in the palette. */
const AT_BUSBAR = ['Load', 'Motor', 'Generator', 'Static generator', 'Storage', 'External grid', 'Capacitor', 'Shunt reactor', '-', 'Line', 'Transformer', '3-winding transformer'];
const ON_PAGE = ['Bus', '-', 'External grid', 'Transformer', '3-winding transformer', '-', 'Load', 'Motor', 'Generator', 'Static generator', 'Storage', 'Capacitor'];

const EDIT = ['-', 'cut', 'copy', 'duplicate', '-', 'delete'];
const PLURALS = { Bus: 'Busbars', 'DC Bus': 'DC Busbars', Switch: 'Switches', Storage: 'Storage Units', 'Load DC': 'DC Loads', 'Source DC': 'DC Sources', PVSystem: 'PV Systems' };

export const pluralOf = (type) => PLURALS[type] || `${type}s`;

/**
 * @param {object} what is selected:
 *   kind: 'busbar', 'element', 'switch', 'line', 'wire' (a connection without data), 'several' or 'page';
 *   type: shapeELXXX, '' for several of different types; count: how many; level: the voltage of a busbar, '20 kV';
 *   closed: a switch, or all of several; inService: null when it cannot be out of service; openEnd: an end without a busbar
 * @returns {Array<string|{ id, label, tick, names }>} '-' between groups; a string is an action of the editor;
 *   names: a submenu with elements of the palette
 */
export function entriesOf({ kind, type = '', count = 1, level = '', closed = null, inService = null, openEnd = false }) {
    const service = inService === null ? [] : [{ id: 'service', label: 'In Service', tick: inService }];
    const position = closed === null ? [] : [{ id: 'position', label: `${closed ? 'Open' : 'Close'} ${count > 1 ? 'Switches' : 'Switch'}` }];
    const likewise = type && kind !== 'several' ? ['-', { id: 'type', label: `Select All ${pluralOf(type)}` }] : [];
    const busbar = openEnd ? [{ id: 'busbar', label: 'Add Busbar at the Open End' }] : [];
    switch (kind) {
        case 'busbar':
            return ['editData', ...service, '-', { id: 'add', label: 'Add', names: AT_BUSBAR }, ...(type === 'Bus' ? [{ id: 'fault', label: 'Short Circuit Here...' }] : []), ...EDIT,
                ...likewise, ...(level ? [{ id: 'level', label: `Select Everything at ${level}` }] : [])];
        case 'element':
            return ['editData', ...service, '-', ...busbar, { id: 'turn', label: 'Turn by 90°' }, ...EDIT, ...likewise];
        case 'switch':
            return ['editData', ...position, '-', { id: 'turn', label: 'Turn by 90°' }, ...EDIT, ...likewise];
        case 'line':
            return ['editData', ...service, '-', ...busbar, { id: 'divide', label: 'Divide with a Busbar Here' }, { id: 'insert', label: 'Insert Switch Here' }, ...EDIT, ...likewise];
        case 'wire':
            return [{ id: 'insert', label: 'Insert Switch Here' }, { id: 'straighten', label: 'Straighten' }, '-', 'delete'];
        case 'several':
            return [...service, ...position, ...EDIT];
        default:
            return [{ id: 'addHere', label: 'Add Here', names: ON_PAGE }, 'pasteHere', '-', 'selectAll', { id: 'fitWindow', label: 'Show Whole Diagram' }, 'arrangeNetwork', '-',
                { id: 'loadFlowCalculationPandaPower', label: 'Load Flow...' }, { id: 'shortCircuitCalculation', label: 'Short Circuit...' }, { id: 'checkConnections', label: 'Check Connections...' }];
    }
}
