// openDssElements.js - Elements of the diagram that the OpenDSS data collection does not know or
// reads with the wrong field names, taken from the builder every pandapower study uses.
import { prepareNetworkData } from './networkDataPreparation.js?v=7ebbc2da1c';
import { buildHarmonicOperatingPointNetwork } from './harmonicOperatingPoint.js?v=ab90b89031';

/** An impedance needs its two buses, an extended ward its voltage, a motor its mechanical power,
 * a STATCOM the voltage it holds. */
const FROM_SHARED_BUILDER = new Set(['Asymmetric Load', 'Ward', 'Extended Ward', 'Impedance', 'Motor', 'SSC',
    // OpenDSS has no DC side: sent so that the results name what is missing
    'VSC', 'B2B VSC', 'DC Bus', 'Load DC', 'Source DC']);

/** Single values the collection leaves out or replaces with a default of its own. */
const MISSING_FIELDS = {
    Generator: ['slack'], // the reference of an island
    Transformer: ['parallel'],
    Load: ['const_z_percent', 'const_i_percent'],
};

/** Controllers of pandapower that OpenDSS has no model for: sent so that the results say so. */
const CONTROLLERS = new Set(['ParkController', 'PlantSupervisoryController']);

const typeOf = (element) => String(element?.typ || '').replace(/\d+$/, '').trim();

function sharedElements(graph) {
    try {
        const data = prepareNetworkData(graph, { typ: 'PowerFlowOpenDss Parameters' }, { removeResultCells: false });
        return Object.values(data || {}).filter((element) => element && typeof element === 'object');
    } catch (error) {
        console.warn('OpenDSS: the shared network data could not be read:', error);
        return [];
    }
}

/**
 * @param {object[]} elements - what the OpenDSS data collection found
 * @param {object} graph - mxGraph
 * @returns {object[]} the same list, with the elements above replaced or added
 */
export function completeOpenDssElements(elements, graph) {
    if (!Array.isArray(elements)) return elements;
    const position = new Map(elements.map((element, i) => [element?.name, i]));
    for (const element of sharedElements(graph)) {
        const typ = typeOf(element);
        const fields = MISSING_FIELDS[typ];
        if (fields && position.has(element.name)) {
            const known = elements[position.get(element.name)];
            fields.forEach((field) => { if (element[field] !== undefined) known[field] = element[field]; });
        }
        if (!FROM_SHARED_BUILDER.has(typ)) continue;
        const complete = { ...element, typ };
        if (position.has(element.name)) elements[position.get(element.name)] = complete;
        else elements.push(complete);
    }
    return elements;
}

/**
 * Adds the controllers of the diagram to a load flow request, by name, together with the pandapower
 * load flow whose set points stand in for them.
 * @param {object} parameters - the parameters element of the request
 * @param {object} graph - mxGraph
 * @returns {object[]} the controllers
 */
export function addOpenDssControllers(parameters, graph) {
    const controllers = sharedElements(graph)
        .filter((element) => CONTROLLERS.has(typeOf(element)) && element.in_service !== 'false' && element.in_service !== false)
        .map(({ typ, name, id, userFriendlyName, in_service }) => ({ typ, name, id, userFriendlyName, in_service }));
    if (controllers.length) {
        const network = buildHarmonicOperatingPointNetwork(graph, parameters.frequency, parameters.user_email, false);
        if (network) parameters.operatingPointNetwork = network;
    }
    return controllers;
}
