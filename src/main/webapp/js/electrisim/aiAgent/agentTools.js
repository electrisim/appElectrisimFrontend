// agentTools.js - the tools the Electrisim AI agent can call, their JSON schemas and the input
// checks run before a tool touches the diagram. No DOM, no mxGraph: unit-tested in Node.
//
// The tool list and its order never change during a conversation (the API caches the prefix
// and binds thinking blocks to it), so it is built once from constants.

import { ELEMENT_TYPES, PLACEABLE_TYPES } from './elementCatalog.js?v=c87bd080ad';

const ELEMENT_REF = {
    type: 'string',
    description: 'Element id (from get_network) or its exact name.',
};
const PARAM_VALUE = { type: ['number', 'string', 'boolean'] };
const PARAMETERS = {
    type: 'object',
    description: 'Parameter name -> value, using the attribute names from describe_element_type / get_elements (pandapower names and units, e.g. p_mw, q_mvar, vn_kv, sn_mva, vk_percent).',
    additionalProperties: PARAM_VALUE,
};
const XY = {
    x: { type: 'number', description: 'Left edge in diagram pixels (x grows to the right). Omit to place automatically.' },
    y: { type: 'number', description: 'Top edge in diagram pixels (y grows downwards). Omit to place automatically.' },
};

export const TOOL_DEFINITIONS = [
    {
        name: 'get_network',
        description: 'Read the diagram: busbars, lines and elements with ids, names, connections, main parameters and positions. ' +
            'Call this first in a conversation, and again after the user says they changed the diagram. ' +
            'Filters narrow the list on big models.',
        input_schema: {
            type: 'object',
            properties: {
                type: { type: 'string', description: 'Only this element type, e.g. "Load", "Bus", "Line", "Transformer".' },
                name_contains: { type: 'string', description: 'Only elements whose name contains this text (case-insensitive).' },
                vn_kv: { type: 'number', description: 'Only busbars of this nominal voltage, and lines/elements connected to them.' },
                limit: { type: 'integer', description: 'Maximum items per list (default 150).' },
            },
            additionalProperties: false,
        },
    },
    {
        name: 'get_elements',
        description: 'All parameters of the given elements (grouped as in their edit dialogs), their connections and positions. ' +
            'Call before changing parameters you have not seen yet.',
        input_schema: {
            type: 'object',
            properties: {
                elements: { type: 'array', items: ELEMENT_REF, description: 'Ids or names (max 20).' },
            },
            required: ['elements'],
            additionalProperties: false,
        },
    },
    {
        name: 'describe_element_type',
        description: 'Every parameter of an element type with its default value, and the terminals it connects with. ' +
            'Call before adding a type whose parameters you are not sure of.',
        input_schema: {
            type: 'object',
            properties: {
                type: { type: 'string', enum: ['Bus', 'DC Bus', 'Line', ...PLACEABLE_TYPES] },
            },
            required: ['type'],
            additionalProperties: false,
        },
    },
    {
        name: 'search_library',
        description: 'Search the Electrisim libraries of standard cables/overhead lines and transformers (pandapower standard types and the user\'s saved types). ' +
            'Use the name found here as library_type in add_line / add_element to take its data.',
        input_schema: {
            type: 'object',
            properties: {
                library: { type: 'string', enum: ['line', 'transformer', 'three_winding_transformer'] },
                query: { type: 'string', description: 'Words to match in the type name, e.g. "NA2XS2Y 240 20 kV", "Al/St 243", "40 MVA 110/20". Empty lists all.' },
                limit: { type: 'integer', description: 'Maximum rows (default 25).' },
            },
            required: ['library'],
            additionalProperties: false,
        },
    },
    {
        name: 'add_bus',
        description: 'Add a busbar (AC "Bus", or "DC Bus"). Give x/y when laying out several voltage levels; otherwise it goes below the existing diagram.',
        input_schema: {
            type: 'object',
            properties: {
                name: { type: 'string' },
                vn_kv: { type: 'number', description: 'Nominal voltage in kV.' },
                dc: { type: 'boolean', description: 'true for a DC Bus.' },
                width: { type: 'number', description: 'Bar length in pixels (default 240; longer for many connections).' },
                ...XY,
                parameters: PARAMETERS,
            },
            required: ['name', 'vn_kv'],
            additionalProperties: false,
        },
    },
    {
        name: 'add_element',
        description: 'Add an element and connect it to busbars. One-terminal elements (loads, generators, External Grid, storage, shunts...) use bus. ' +
            'Transformer: hv_bus + lv_bus. Three Winding Transformer: hv_bus + mv_bus + lv_bus. Impedance, TCSC, Switch, VSC, B2B VSC, DC Line: from_bus + to_bus ' +
            '(VSC: from_bus AC, to_bus DC; Switch on a line end: from_bus only). Omit x/y to place it next to its busbar(s).',
        input_schema: {
            type: 'object',
            properties: {
                type: { type: 'string', enum: PLACEABLE_TYPES },
                name: { type: 'string' },
                bus: ELEMENT_REF,
                hv_bus: ELEMENT_REF,
                mv_bus: ELEMENT_REF,
                lv_bus: ELEMENT_REF,
                from_bus: ELEMENT_REF,
                to_bus: ELEMENT_REF,
                library_type: { type: 'string', description: 'Transformer types only: exact name from search_library; its data is copied first, parameters override it.' },
                parameters: PARAMETERS,
                ...XY,
            },
            required: ['type'],
            additionalProperties: false,
        },
    },
    {
        name: 'add_line',
        description: 'Add a line or cable between two busbars of the same voltage (or between two Switches placed on busbars). ' +
            'Give length_km and either library_type (from search_library) or r/x/c/max_i_ka in parameters.',
        input_schema: {
            type: 'object',
            properties: {
                from_bus: ELEMENT_REF,
                to_bus: ELEMENT_REF,
                name: { type: 'string' },
                length_km: { type: 'number' },
                library_type: { type: 'string', description: 'Exact cable/line type name from search_library.' },
                parameters: PARAMETERS,
            },
            required: ['from_bus', 'to_bus', 'length_km'],
            additionalProperties: false,
        },
    },
    {
        name: 'connect',
        description: 'Connect a terminal of an existing element to a busbar (replaces what that terminal was connected to). ' +
            'Terminal names: bus (one-terminal elements), hv_bus/lv_bus (Transformer), hv_bus/mv_bus/lv_bus, from_bus/to_bus. ' +
            'To move a line end, use terminal from_bus or to_bus on the line.',
        input_schema: {
            type: 'object',
            properties: {
                element: ELEMENT_REF,
                terminal: { type: 'string', enum: ['bus', 'hv_bus', 'mv_bus', 'lv_bus', 'from_bus', 'to_bus'] },
                bus: ELEMENT_REF,
            },
            required: ['element', 'terminal', 'bus'],
            additionalProperties: false,
        },
    },
    {
        name: 'set_parameters',
        description: 'Change parameters of one or more elements (the same values on each). Includes "name" to rename, ' +
            '"in_service" (true/false) and, for Switch, "closed" (true/false). Unknown parameter names are rejected.',
        input_schema: {
            type: 'object',
            properties: {
                elements: { type: 'array', items: ELEMENT_REF, description: 'Ids or names.' },
                parameters: PARAMETERS,
                library_type: { type: 'string', description: 'Lines and transformers: copy the data of this library type first.' },
            },
            required: ['elements'],
            additionalProperties: false,
        },
    },
    {
        name: 'delete_elements',
        description: 'Delete elements, busbars or lines with their connections. The user may be asked to approve; if they decline, do not try again.',
        input_schema: {
            type: 'object',
            properties: {
                elements: { type: 'array', items: ELEMENT_REF },
                reason: { type: 'string', description: 'One line for the user: why these are deleted.' },
            },
            required: ['elements'],
            additionalProperties: false,
        },
    },
    {
        name: 'move_elements',
        description: 'Move (and for busbars resize) elements on the diagram, to tidy the layout. Connections follow; a moved busbar takes the one-terminal elements hanging on it along.',
        input_schema: {
            type: 'object',
            properties: {
                moves: {
                    type: 'array',
                    items: {
                        type: 'object',
                        properties: {
                            element: ELEMENT_REF,
                            x: { type: 'number' },
                            y: { type: 'number' },
                            width: { type: 'number', description: 'Busbars only.' },
                        },
                        required: ['element'],
                        additionalProperties: false,
                    },
                },
            },
            required: ['moves'],
            additionalProperties: false,
        },
    },
    {
        name: 'tidy_network',
        description: 'Arrange the whole page as a single-line diagram: busbars in rows from the grid downwards, sources above and loads below their busbar, no lines on top of each other. ' +
            'Call it once after building a new network, or when the user asks to tidy up. It moves every element, so do not call it after a small change to a diagram the user has arranged.',
        input_schema: { type: 'object', properties: {}, additionalProperties: false },
    },
    {
        name: 'check_network',
        description: 'Check the diagram for modelling problems: free line ends, unconnected elements, voltage mismatches between lines/transformers and busbars, ' +
            'busbars without a voltage, islands without an External Grid or slack generator. Call after building or reconnecting.',
        input_schema: { type: 'object', properties: {}, additionalProperties: false },
    },
    {
        name: 'focus_elements',
        description: 'Select elements on the diagram and scroll them into view, to show the user what you mean or what changed.',
        input_schema: {
            type: 'object',
            properties: { elements: { type: 'array', items: ELEMENT_REF } },
            required: ['elements'],
            additionalProperties: false,
        },
    },
];

/** Tools that change the diagram (one undoable edit each). */
export const MUTATING_TOOLS = new Set(['add_bus', 'add_element', 'add_line', 'connect', 'set_parameters', 'delete_elements', 'move_elements', 'tidy_network']);

/** Request-ready tool list: eager input streaming on (inputs are validated here before running). */
export function apiTools() {
    return TOOL_DEFINITIONS.map(t => ({ ...t, eager_input_streaming: true }));
}

function typeOk(value, type) {
    const types = Array.isArray(type) ? type : [type];
    return types.some((t) => {
        if (t === 'string') return typeof value === 'string';
        if (t === 'number') return typeof value === 'number' && Number.isFinite(value);
        if (t === 'integer') return Number.isInteger(value);
        if (t === 'boolean') return typeof value === 'boolean';
        if (t === 'array') return Array.isArray(value);
        if (t === 'object') return value != null && typeof value === 'object' && !Array.isArray(value);
        return false;
    });
}

/**
 * Check a value against the subset of JSON Schema used above. Returns a list of problems
 * ("moves[0].element: required") - empty when the input is valid.
 */
export function validateAgainstSchema(value, schema, path = 'input') {
    const errors = [];
    if (!schema) return errors;
    if (schema.type && !typeOk(value, schema.type)) {
        errors.push(`${path}: expected ${[].concat(schema.type).join(' or ')}, got ${Array.isArray(value) ? 'array' : value === null ? 'null' : typeof value}`);
        return errors;
    }
    if (schema.enum && !schema.enum.includes(value)) {
        errors.push(`${path}: must be one of ${schema.enum.map(v => JSON.stringify(v)).join(', ')}`);
    }
    if (Array.isArray(value) && schema.items) {
        value.forEach((v, i) => errors.push(...validateAgainstSchema(v, schema.items, `${path}[${i}]`)));
    }
    if (typeOk(value, 'object') && (schema.properties || schema.additionalProperties !== undefined || schema.required)) {
        const props = schema.properties || {};
        for (const key of schema.required || []) {
            if (value[key] === undefined) errors.push(`${path}.${key}: required`);
        }
        for (const [key, v] of Object.entries(value)) {
            if (props[key]) {
                errors.push(...validateAgainstSchema(v, props[key], `${path}.${key}`));
            } else if (schema.additionalProperties === false) {
                errors.push(`${path}.${key}: unknown field`);
            } else if (schema.additionalProperties && typeof schema.additionalProperties === 'object') {
                errors.push(...validateAgainstSchema(v, schema.additionalProperties, `${path}.${key}`));
            }
        }
    }
    return errors;
}

/** Validate a tool call; returns { ok, errors, definition }. */
export function validateToolInput(name, input) {
    const definition = TOOL_DEFINITIONS.find(t => t.name === name);
    if (!definition) return { ok: false, errors: [`unknown tool "${name}"`], definition: null };
    const errors = validateAgainstSchema(input, definition.input_schema);
    if (!errors.length && input && typeof input === 'object' && 'name' in input) {
        const problem = textProblem(input.name);
        if (problem) errors.push(`name: ${problem}`);
    }
    return { ok: errors.length === 0, errors, definition };
}

/* ------------------------------------------------------------------ what the agent may write
 * Diagrams are shared as files, so text the agent reads can carry instructions planted by
 * someone else. Whatever the model is talked into, it can only write plain engineering values:
 * no markup in names or text parameters, and no draw.io attribute with a meaning of its own
 * (links, tooltips, placeholders, styles). */

export const MAX_TEXT_LENGTH = 200;

/** draw.io / mxGraph attributes that act on the page rather than describe the element. */
const RESERVED_ATTRIBUTES = new Set(['label', 'link', 'linktarget', 'tooltip', 'placeholders', 'tags', 'id', 'style', 'class', 'href', 'src', 'value']);

export function isReservedAttribute(name) {
    const n = String(name);
    return !/^[A-Za-z][A-Za-z0-9_]*$/.test(n) || RESERVED_ATTRIBUTES.has(n.toLowerCase()) || /^(mx|xml)/i.test(n) || /^on[a-z]+$/i.test(n);
}

/** Why a text value may not go on the diagram, or null when it may. */
export function textProblem(value) {
    const s = String(value ?? '');
    if (s.length > MAX_TEXT_LENGTH) return `at most ${MAX_TEXT_LENGTH} characters (got ${s.length}).`;
    if (/[<>]/.test(s)) return 'no < or > (plain text only).';
    // eslint-disable-next-line no-control-regex
    if (/[\u0000-\u001f\u007f]/.test(s)) return 'no line breaks or control characters.';
    if (/^\s*(javascript|data|vbscript):/i.test(s)) return 'not a script or data URL.';
    return null;
}

/** Edit distance, for "did you mean" hints on parameter and element names. */
export function editDistance(a, b) {
    a = String(a).toLowerCase();
    b = String(b).toLowerCase();
    const dp = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) dp[0][j] = j;
    for (let i = 1; i <= a.length; i++) {
        for (let j = 1; j <= b.length; j++) {
            dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        }
    }
    return dp[a.length][b.length];
}

/** Up to `n` candidates closest to `word` (substring matches first). */
export function closest(word, candidates, n = 3) {
    const w = String(word).toLowerCase();
    return [...new Set(candidates)]
        .map(c => ({ c, d: String(c).toLowerCase().includes(w) || w.includes(String(c).toLowerCase()) ? 0 : editDistance(w, c) }))
        .filter(x => x.d <= Math.max(2, Math.ceil(w.length / 3)))
        .sort((a, b) => a.d - b.d)
        .slice(0, n)
        .map(x => x.c);
}

/**
 * Check new parameter values against the parameters an element has (name -> current value).
 * Numbers must stay numbers and true/false flags booleans. Returns { values, errors } where
 * values are the strings to store.
 */
export function coerceParameters(params, known, { internal = new Set() } = {}) {
    const values = {};
    const errors = [];
    for (const [name, raw] of Object.entries(params || {})) {
        if (raw === undefined) continue;
        if (raw === null) {
            errors.push(`"${name}": give a value (null is not one).`);
            continue;
        }
        if (internal.has(name) || isReservedAttribute(name)) {
            errors.push(`"${name}" is managed by Electrisim and cannot be set.`);
            continue;
        }
        if (/_parameters$/i.test(name)) {
            errors.push(`"${name}" is a section heading, not a parameter.`);
            continue;
        }
        if (!Object.prototype.hasOwnProperty.call(known, name)) {
            const hint = closest(name, Object.keys(known).filter(k => !/_parameters$/i.test(k) && !internal.has(k)));
            errors.push(`Unknown parameter "${name}"${hint.length ? ` - did you mean ${hint.map(h => `"${h}"`).join(', ')}?` : '.'} Use describe_element_type or get_elements for the names.`);
            continue;
        }
        const current = known[name] == null ? '' : String(known[name]);
        const isBoolNow = /^(true|false)$/i.test(current);
        const isNumNow = current !== '' && Number.isFinite(Number(current)) && !isBoolNow;
        if (typeof raw === 'boolean' || /^(true|false)$/i.test(String(raw))) {
            if (isNumNow) {
                errors.push(`"${name}" takes a number (now ${current}), not ${raw}.`);
                continue;
            }
            values[name] = String(raw).toLowerCase() === 'true' ? 'true' : 'false';
            continue;
        }
        if (isNumNow) {
            const n = typeof raw === 'number' ? raw : Number(String(raw).trim().replace(',', '.'));
            if (!Number.isFinite(n)) {
                errors.push(`"${name}" takes a number (now ${current}), got ${JSON.stringify(raw)}.`);
                continue;
            }
            values[name] = String(n);
            continue;
        }
        if (isBoolNow) {
            errors.push(`"${name}" takes true or false (now ${current}), got ${JSON.stringify(raw)}.`);
            continue;
        }
        const problem = textProblem(raw);
        if (problem) {
            errors.push(`"${name}": ${problem}`);
            continue;
        }
        values[name] = String(raw);
    }
    return { values, errors };
}

/** Rows of a library matching all words of the query (case-insensitive), best first. */
export function searchRows(rows, query, limit = 25) {
    const words = String(query || '').toLowerCase().split(/[\s,;]+/).filter(Boolean);
    const scored = [];
    for (const row of rows || []) {
        const name = String(row?.name ?? '');
        const hay = name.toLowerCase();
        if (!words.every(w => hay.includes(w))) continue;
        scored.push({ row, score: hay.length });
    }
    scored.sort((a, b) => a.score - b.score);
    return scored.slice(0, Math.max(1, limit)).map(s => s.row);
}

/** A tool result as the API expects it: JSON text, flagged as an error when it failed. */
export function toolResultBlock(toolUseId, result) {
    const isError = !!(result && result.error);
    return {
        type: 'tool_result',
        tool_use_id: toolUseId,
        content: JSON.stringify(result ?? { ok: true }),
        ...(isError ? { is_error: true } : {}),
    };
}

export { ELEMENT_TYPES };
