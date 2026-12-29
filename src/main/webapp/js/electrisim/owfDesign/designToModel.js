/** Draws the network of a calculated design (offshore wind farm, microgrid) as an Electrisim diagram, with the same data the studies used. */
import { ELECTRICAL_SYMBOLS, vertexStyleImportedBusbar } from '../electricalSymbols.js?v=9ee781dfca';
import {
    BUS_STYLE, EXTERNAL_GRID_STYLE, WIND_TURBINE_STYLE, LOAD_STYLE, STATIC_GEN_STYLE, STORAGE_STYLE, SWITCH_STYLE, TRANSFORMER_V_STYLE, SHUNT_REACTOR_STYLE, CAPACITOR_STYLE, SSC_STYLE, VSC_STYLE,
    LINE_STYLE_BASE, LEAD_UP, LEAD_DOWN
} from '../map/mapToElectricalModel.js?v=5c87535250';
import {
    configureBusAttributes, configureExternalGridAttributes, configureWindTurbineAttributes, configureTransformerAttributes, configureLoadAttributes, configureStaticGeneratorAttributes, configureStorageAttributes, configureSwitchAttributes,
    configureShuntReactorAttributes, configureCapacitorAttributes, configureSSCAttributes, configureLineAttributes, configureDcBusAttributes, configureVscAttributes,
    configureParkControllerAttributes, configurePlantSupervisoryControllerAttributes
} from '../configureAttributes.js?v=412f6d6634';
import { nameShortBar } from '../utils/nameplates.js?v=36ea8937c1';
import { levelColour } from '../utils/voltageLevels.js?v=a25dcbf8f5';
import { layoutDesign } from './designLayout.js?v=6960236b35';

const DC_COLOUR = '#c2410c';           // as the DC busbar of the palette
/** As in the palette (app.min.js). */
const CONTROLLER_STYLE = (fill, stroke, shape) => `rounded=1;whiteSpace=wrap;html=1;align=center;verticalAlign=middle;fillColor=${fill};strokeColor=${stroke};fontSize=12;shapeELXXX=${shape}`;
const TYPES = {
    'Bus': [BUS_STYLE, configureBusAttributes],
    'DC Bus': [`${vertexStyleImportedBusbar('DC Bus')};strokeColor=${DC_COLOUR}`, configureDcBusAttributes],
    'VSC': [VSC_STYLE, configureVscAttributes],
    'External Grid': [EXTERNAL_GRID_STYLE, configureExternalGridAttributes],
    'Wind Turbine': [WIND_TURBINE_STYLE, configureWindTurbineAttributes],
    'Load': [LOAD_STYLE, configureLoadAttributes],
    'Static Generator': [STATIC_GEN_STYLE, configureStaticGeneratorAttributes],
    'Storage': [STORAGE_STYLE, configureStorageAttributes],
    'Switch': [SWITCH_STYLE, configureSwitchAttributes],
    'Transformer': [TRANSFORMER_V_STYLE, configureTransformerAttributes],
    'Shunt Reactor': [SHUNT_REACTOR_STYLE, configureShuntReactorAttributes],
    'Capacitor': [CAPACITOR_STYLE, configureCapacitorAttributes],
    'SSC': [SSC_STYLE, configureSSCAttributes],
    'ParkController': [CONTROLLER_STYLE('#f3e5f5', '#6a1b9a', 'ParkController'), configureParkControllerAttributes],
    'PlantSupervisoryController': [CONTROLLER_STYLE('#e8f5e9', '#2e7d32', 'PlantSupervisoryController'), configurePlantSupervisoryControllerAttributes],
    'Line': [LINE_STYLE_BASE, configureLineAttributes]
};
/** What the network data hold about the wiring; the diagram has it from its connections. */
const WIRING = new Set(['typ', 'id', 'name', 'userFriendlyName', 'bus', 'busFrom', 'busTo', 'hv_bus', 'lv_bus', 'element', 'bus_dc']);
export const size = (key) => [ELECTRICAL_SYMBOLS[key].w, ELECTRICAL_SYMBOLS[key].h];

const MARK = 'owf_design';

/** Cables in the colour of their voltage, thicker than leads and with a dot at both ends, so they do not look like busbars. */
export const cableStyle = (kv) => `strokeWidth=3;strokeColor=${levelColour(kv)};startArrow=oval;endArrow=oval;startFill=1;endFill=1;startSize=5;endSize=5;` +
    'fontSize=11;verticalAlign=top;labelBackgroundColor=none;fontColor=#333333';
/** Short text on a cable: type and length. */
const cableLabel = (e) => {
    const type = /(\d+\s*x\s*)?\d+x(?:1x)?[\d.]+\s*mm²\s*\w+/.exec(e.userFriendlyName)?.[0] || '';
    return `${type}${type ? ', ' : ''}${Number(Number(e.length_km).toFixed(2))} km`;
};

/** The elements a design drew into this diagram earlier, with their leads. mark: attribute of the elements of this kind of design */
export function drawnCells(graph, mark = MARK) {
    const model = graph.getModel();
    const own = model.getChildren(graph.getDefaultParent())?.filter((c) => c.value?.getAttribute?.(mark)) || [];
    const all = new Set(own);
    own.forEach((c) => (model.getEdges(c) || []).forEach((e) => all.add(e)));
    return [...all];
}

/** Writes every value of the element, also those that the defaults of its dialog do not know. */
function setData(graph, cell, element, mark) {
    const configure = TYPES[element.typ.replace(/\d+$/, '')][1];
    const data = Object.fromEntries(Object.entries(element).filter(([k]) => !WIRING.has(k)));
    configure(graph, cell, { ...data, name: element.userFriendlyName });
    cell.value.setAttribute('name', element.userFriendlyName);
    cell.value.setAttribute(mark, element.name);
    Object.entries(data).forEach(([key, value]) => cell.value.setAttribute(key, String(value)));
}

/**
 * @param {object} network elements and hints of the design result
 * @returns {{ vertices: number, lines: number }} number of elements drawn
 */
export function drawDesign(graph, network, origin) {
    return drawPlan(graph, network, layoutDesign(network, {
        trafo: size('sym-transformer-v'), grid: size('sym-ext-grid'), gen: size('sym-wind-turbine'), load: size('sym-load'), coupler: size('sym-switch'),
        reactor: [28, 56], capacitor: size('sym-capacitor'), statcom: size('sym-ssc'), vsc: size('sym-vsc')
    }), origin, MARK);
}

/** Draws the elements at the places of the plan: { vertices, leads, lines } as of layoutDesign(). mark: see drawnCells() */
export function drawPlan(graph, network, plan, origin = { x: 100, y: 100 }, mark = MARK) {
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
    /** Puts the text of a cable with bends below its first horizontal piece at a turbine, away from the cables that run upwards. */
    const labelAt = (edge, l, all) => {
        const end = (name, [fx, fy]) => { const g = model.getGeometry(all.get(name)); return [g.x + g.width * fx, g.y + g.height * fy]; };
        const path = [end(l.from, l.exit), ...l.points.map(([x, y]) => [x + dx, y + dy]), end(l.to, l.entry)];
        const long = path.slice(1).map((p, i) => Math.abs(p[0] - path[i][0]) + Math.abs(p[1] - path[i][1]));
        const total = long.reduce((a, b) => a + b, 0);
        const flat = (i) => Math.abs(path[i + 1][1] - path[i][1]) < 1 && long[i] > 60;
        const pieces = long.map((_, i) => i).filter(flat);
        if (!pieces.length || !total) return;
        const i = pieces.reduce((a, b) => (long[b] > long[a] + 1 ? b : a));
        const middle = long.slice(0, i).reduce((a, b) => a + b, 0) + long[i] / 2;
        const geo = model.getGeometry(edge).clone();
        geo.x = 2 * middle / total - 1;
        geo.y = 0;
        model.setGeometry(edge, geo);
    };
    model.beginUpdate();
    try {
        plan.vertices.forEach((v) => {
            const e = elements.get(v.name);
            const type = e.typ.replace(/\d+$/, '');
            const cell = graph.insertVertex(parent, null, '', v.x + dx, v.y + dy, v.w, v.h, TYPES[type][0] + (/Bus$/.test(type) ? ';strokeWidth=5' : '') + (v.turned ? `;rotation=${v.turned === true ? 180 : v.turned}` : ''));
            setData(graph, cell, e, mark);
            cells.set(v.name, cell);
            if (type === 'Bus') buses.push(cell);
        });
        // a controller finds its machines, STATCOMs and reactors by the cell, and by the name in results that are read elsewhere
        const cellOf = new Map([...cells].map(([name, cell]) => [elements.get(name).userFriendlyName, cell.id]));
        plan.vertices.filter((v) => /Controller$/.test(elements.get(v.name).typ)).forEach((v) => {
            const { value } = cells.get(v.name);
            ['machines_json', 'statcoms_json'].filter((k) => elements.get(v.name)[k]).forEach((k) =>
                value.setAttribute(k, JSON.stringify(JSON.parse(elements.get(v.name)[k]).map((m) => ({ ...m, id: cellOf.get(m.name) || '' })))));
        });
        plan.leads.forEach((l) => {
            let style = (l.top ? LEAD_UP : LEAD_DOWN).replace(/entryX=[\d.]+/, `entryX=${Number(l.entryX.toFixed(5))}`);
            if (l.exit) style = style.replace(/exitX=[\d.]+;exitY=[\d.]+/, `exitX=${l.exit[0]};exitY=${l.exit[1]}`);
            route(graph.insertEdge(parent, null, '', cells.get(l.from), cells.get(l.to), style), l.points);
        });
        plan.lines.forEach((l) => {
            const e = elements.get(l.name);
            const dc = /^DC Bus/.test(elements.get(l.from).typ);
            const style = LINE_STYLE_BASE + ';' + (dc ? cableStyle(1).replace(/strokeColor=[^;]+/, `strokeColor=${DC_COLOUR}`) : cableStyle(Number(elements.get(l.from).vn_kv))) + `;exitX=${l.exit[0]};exitY=${l.exit[1]};entryX=${l.entry[0]};entryY=${l.entry[1]};` +
                'exitDx=0;exitDy=0;entryDx=0;entryDy=0;exitPerimeter=0;entryPerimeter=0' + (l.open ? ';dashed=1' : '');
            const edge = graph.insertEdge(parent, null, '', cells.get(l.from), cells.get(l.to), style);
            route(edge, l.points);
            labelAt(edge, l, cells);
            if (l.labelAt !== undefined) {          // away from the middle, where the results of a cable are written
                const geo = model.getGeometry(edge).clone();
                geo.x = l.labelAt;
                model.setGeometry(edge, geo);
            }
            setData(graph, edge, elements.get(l.name), mark);
            edge.value.setAttribute('label', cableLabel(e) + (l.open ? ', normally open' : ''));
            edge.value.setAttribute('from_bus', elements.get(l.from).userFriendlyName);
            edge.value.setAttribute('to_bus', elements.get(l.to).userFriendlyName);
        });
        // The name of a short bar goes left of it where no cable leaves.
        const cableAtLeft = new Set(plan.lines.flatMap((l) => [l.exit[0] < 0.05 && l.from, l.entry[0] < 0.05 && l.to]));
        plan.vertices.filter((v) => buses.includes(cells.get(v.name)) && !cableAtLeft.has(v.name)).forEach((v) => nameShortBar(graph, cells.get(v.name)));
        buses.forEach((bus) => window.createBusResultPlaceholder?.(graph, bus));
    } finally {
        model.endUpdate();
        try { window.repositionAllResultBoxes?.(graph); } catch (e) { console.warn('Result boxes could not be placed', e); }
    }
    return { vertices: plan.vertices.length, lines: plan.lines.length };
}
