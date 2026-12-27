/** What keeps a network from being calculated, in plain words. No DOM: tested in Node. */
import { isSupplied, labelsOf, missingIn } from './missing.js?v=998160f329';

/** With these at zero an element does nothing, but the network can be calculated. */
const MAY_BE_ZERO = { Load: /./, Motor: /^pn_mech_mw$/, Capacitor: /^q_mvar$/, 'Shunt Reactor': /^[pq]_mvar$|^p_mw$/, 'Load DC': /./ };

/** What checkConnections() finds and no study can take. With other errors, as different voltages at a line, one can calculate. */
const STOPS = /^(?:open-end|unconnected|not-network|line-on-element|element-to-element)$/;

/**
 * @param {Array<{ severity, code, cellId, title, detail }>} issues what checkConnections() has found
 * @param {Array<{ id, type, name, get }>} elements everything that has data
 * @returns {Array<{ id: string|null, text: string, hint: string }>} id: the element to look at
 */
export function obstaclesIn(issues, elements) {
    const errors = issues.filter(({ severity, code }) => severity === 'error' && STOPS.test(code)).map(({ cellId, title, detail }) => ({ id: cellId, text: title, hint: detail }));
    const open = elements.flatMap(({ id, type, name, get }) => {
        const names = missingIn(type, get).filter((field) => !(MAY_BE_ZERO[type] && MAY_BE_ZERO[type].test(field)));
        return names.length ? [{ id, text: `${type === 'Bus' ? 'Busbar' : type} "${name}": ${labelsOf(type, names)} missing`, hint: 'Enter it in the panel at the right.' }] : [];
    });
    const isNetwork = elements.some(({ type }) => type === 'Bus');
    const supply = isNetwork && !isSupplied(elements) ? [{ id: null, text: 'No external grid supplies the network', hint: 'Add an external grid at a busbar, or make a generator the slack.' }] : [];
    return [...errors, ...open, ...supply];
}

/** Errors with which a study refuses the network while it reads the diagram. */
export const REFUSED = /\bmust (?:be connected|connect)\b|not (?:properly )?connected|could not resolve/i;

/** Such an error for people: names in place of the ids in the diagram, without remarks for programmers. */
export const refusal = (message, nameById) => String(message).replace(/\s*\([^()]*\bpp_[^()]*\)\.?/g, '').replace(/"([^"]+)"/g, (all, id) => (nameById(id) ? `"${nameById(id)}"` : all)).trim();
