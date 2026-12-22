/** Draws the network of a calculated offshore wind farm design as an Electrisim diagram, with the same data the studies used. */
import { ELECTRICAL_SYMBOLS } from '../electricalSymbols.js?v=2595d03485';
import {
    BUS_STYLE, EXTERNAL_GRID_STYLE, STATIC_GEN_STYLE, TRANSFORMER_V_STYLE, SHUNT_REACTOR_STYLE, CAPACITOR_STYLE, SSC_STYLE,
    LINE_STYLE_BASE, LEAD_UP, LEAD_DOWN
} from '../map/mapToElectricalModel.js?v=9e161e3b8b';
import {
    configureBusAttributes, configureExternalGridAttributes, configureStaticGeneratorAttributes, configureTransformerAttributes,
    configureShuntReactorAttributes, configureCapacitorAttributes, configureSSCAttributes, configureLineAttributes
} from '../configureAttributes.js?v=c46dd5e04e';
import { layoutDesign } from './designLayout.js?v=3ec328c213';

const TYPES = {
    'Bus': [BUS_STYLE, configureBusAttributes],
    'External Grid': [EXTERNAL_GRID_STYLE, configureExternalGridAttributes],
    'Static Generator': [STATIC_GEN_STYLE, configureStaticGeneratorAttributes],
    'Transformer': [TRANSFORMER_V_STYLE, configureTransformerAttributes],
    'Shunt Reactor': [SHUNT_REACTOR_STYLE, configureShuntReactorAttributes],
    'Capacitor': [CAPACITOR_STYLE, configureCapacitorAttributes],
    'SSC': [SSC_STYLE, configureSSCAttributes],
    'Line': [LINE_STYLE_BASE, configureLineAttributes]
};
/** What the network data hold about the wiring; the diagram has it from its connections. */
const WIRING = new Set(['typ', 'id', 'name', 'userFriendlyName', 'bus', 'busFrom', 'busTo', 'hv_bus', 'lv_bus']);
const size = (key) => [ELECTRICAL_SYMBOLS[key].w, ELECTRICAL_SYMBOLS[key].h];

/** Writes every value of the element, also those that the defaults of its dialog do not know. */
function setData(graph, cell, element) {
    const configure = TYPES[element.typ.replace(/\d+$/, '')][1];
    const data = Object.fromEntries(Object.entries(element).filter(([k]) => !WIRING.has(k)));
    configure(graph, cell, { ...data, name: element.userFriendlyName });
    cell.value.setAttribute('name', element.userFriendlyName);
    Object.entries(data).forEach(([key, value]) => cell.value.setAttribute(key, String(value)));
}

/**
 * @param {object} network elements and hints of the design result
 * @returns {{ vertices: number, lines: number }} number of elements drawn
 */
export function drawDesign(graph, network, origin = { x: 100, y: 100 }) {
    const plan = layoutDesign(network, {
        trafo: size('sym-transformer-v'), grid: size('sym-ext-grid'), gen: size('sym-static-gen'),
        reactor: [28, 56], capacitor: size('sym-capacitor'), statcom: size('sym-ssc')
    });
    const dx = origin.x - Math.min(...plan.vertices.map((v) => v.x));
    const dy = origin.y - Math.min(...plan.vertices.map((v) => v.y));
    const elements = new Map(Object.values(network.elements).map((e) => [e.name, e]));
    const model = graph.getModel();
    const parent = graph.getDefaultParent();
    const cells = new Map();
    const buses = [];
    const point = ([x, y]) => new mxPoint(x + dx, y + dy);
    const route = (edge, points) => {
        if (!points.length) return;
        const geo = model.getGeometry(edge).clone();
        geo.points = points.map(point);
        model.setGeometry(edge, geo);
    };
    model.beginUpdate();
    try {
        plan.vertices.forEach((v) => {
            const e = elements.get(v.name);
            const type = e.typ.replace(/\d+$/, '');
            const cell = graph.insertVertex(parent, null, '', v.x + dx, v.y + dy, v.w, v.h, TYPES[type][0] + (v.turned ? ';rotation=180' : ''));
            setData(graph, cell, e);
            cells.set(v.name, cell);
            if (type === 'Bus') buses.push(cell);
        });
        plan.leads.forEach((l) => {
            const style = (l.top ? LEAD_UP : LEAD_DOWN).replace(/entryX=[\d.]+/, `entryX=${Number(l.entryX.toFixed(5))}`);
            route(graph.insertEdge(parent, null, '', cells.get(l.from), cells.get(l.to), style), l.points);
        });
        plan.lines.forEach((l) => {
            const style = LINE_STYLE_BASE + `;exitX=${l.exit[0]};exitY=${l.exit[1]};entryX=${l.entry[0]};entryY=${l.entry[1]};` +
                'exitDx=0;exitDy=0;entryDx=0;entryDy=0;exitPerimeter=0;entryPerimeter=0' + (l.open ? ';dashed=1' : '');
            const edge = graph.insertEdge(parent, null, '', cells.get(l.from), cells.get(l.to), style);
            route(edge, l.points);
            setData(graph, edge, elements.get(l.name));
            edge.value.setAttribute('from_bus', elements.get(l.from).userFriendlyName);
            edge.value.setAttribute('to_bus', elements.get(l.to).userFriendlyName);
        });
        buses.forEach((bus) => window.createBusResultPlaceholder?.(graph, bus));
    } finally {
        model.endUpdate();
        try { window.repositionAllResultBoxes?.(graph); } catch (e) { console.warn('Result boxes could not be placed', e); }
    }
    return { vertices: plan.vertices.length, lines: plan.lines.length };
}
