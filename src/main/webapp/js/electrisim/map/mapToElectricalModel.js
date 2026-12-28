/**
 * Converts map editor data to mxGraph electrical model
 * Creates buses, components from palette, and lines with length_km from map coordinates
 */

import { NODE_TYPES } from './MapEditor.js?v=86f9a1d124';
import { OFFSHORE_66KV_AL_CABLES } from '../lineLibraryDialog.js?v=d739e1cd00';
import { defaultCables } from './arrayCables.js?v=7768f04b10';
import { layoutFarm, arrayVoltage, exportVoltage, usesExportSide } from './farmLayout.js?v=7d09e2e87d';
import { ELECTRICAL_SYMBOLS, vertexStyleImportedBusbar } from '../electricalSymbols.js?v=9ee781dfca';

function symWh(symbolKey) {
    const o = ELECTRICAL_SYMBOLS[symbolKey];
    return [o.w, o.h];
}
import {
    configureBusAttributes,
    configureExternalGridAttributes,
    configureGeneratorAttributes,
    configureStaticGeneratorAttributes,
    configureTransformerAttributes,
    configureThreeWindingTransformerAttributes,
    configureShuntReactorAttributes,
    configureCapacitorAttributes,
    configureLoadAttributes,
    configureAsymmetricLoadAttributes,
    configureImpedanceAttributes,
    configureWardAttributes,
    configureExtendedWardAttributes,
    configureMotorAttributes,
    configureStorageAttributes,
    configureSVCAttributes,
    configureSSCAttributes,
    configureDcBusAttributes,
    configureLoadDcAttributes,
    configureSourceDcAttributes,
    configureVscAttributes,
    configureB2bVscAttributes,
    configureLineAttributes
} from '../configureAttributes.js?v=7543cfbf82';

// ── Styles using electrical_symbols.svg from website ────────────────────────

const IMG_BASE = 'pointerEvents=1;verticalLabelPosition=bottom;shadow=0;dashed=0;align=center;html=1;verticalAlign=top;aspect=fixed;imageAspect=1;fillColor=none;strokeColor=none;';

export const BUS_STYLE    = vertexStyleImportedBusbar('Bus');
export const DC_BUS_STYLE = IMG_BASE + 'shape=image;image=' + ELECTRICAL_SYMBOLS['sym-dc-bus'].url + ';shapeELXXX=DC Bus';

export const EXTERNAL_GRID_STYLE = IMG_BASE + 'shape=image;image=' + ELECTRICAL_SYMBOLS['sym-ext-grid'].url + ';shapeELXXX=External Grid';
const GENERATOR_STYLE     = IMG_BASE + 'shape=image;image=' + ELECTRICAL_SYMBOLS['sym-generator'].url + ';shapeELXXX=Generator';
export const STATIC_GEN_STYLE    = IMG_BASE + 'shape=image;image=' + ELECTRICAL_SYMBOLS['sym-static-gen'].url + ';shapeELXXX=Static Generator';
export const WIND_TURBINE_STYLE  = IMG_BASE + 'shape=image;image=' + ELECTRICAL_SYMBOLS['sym-wind-turbine'].url + ';shapeELXXX=Wind Turbine';
const SOURCE_DC_STYLE     = IMG_BASE + 'shape=image;image=' + ELECTRICAL_SYMBOLS['sym-source-dc'].url + ';shapeELXXX=Source DC';

const TRANSFORMER_STYLE    = IMG_BASE + 'shape=image;image=' + ELECTRICAL_SYMBOLS['sym-transformer'].url + ';shapeELXXX=Transformer';
/** Vertical windings (HV top / LV bottom) for stacked bus compounds (offshore WT / substation). */
export const TRANSFORMER_V_STYLE  = IMG_BASE + 'shape=image;image=' + ELECTRICAL_SYMBOLS['sym-transformer-v'].url + ';shapeELXXX=Transformer';
const TRANSFORMER_3W_STYLE = IMG_BASE + 'shape=image;image=' + ELECTRICAL_SYMBOLS['sym-3w-transformer'].url + ';shapeELXXX=Three Winding Transformer';

export const SHUNT_REACTOR_STYLE = 'pointerEvents=1;verticalLabelPosition=bottom;shadow=0;dashed=0;align=center;html=1;verticalAlign=top;shape=mxgraph.electrical.inductors.choke;shapeELXXX=Shunt Reactor';
export const CAPACITOR_STYLE     = IMG_BASE + 'shape=image;image=' + ELECTRICAL_SYMBOLS['sym-capacitor'].url + ';shapeELXXX=Capacitor';
const GROUND_STYLE        = IMG_BASE + 'shape=image;image=' + ELECTRICAL_SYMBOLS['sym-load'].url + ';shapeELXXX=Ground';

export const LOAD_STYLE  = IMG_BASE + 'shape=image;image=' + ELECTRICAL_SYMBOLS['sym-load'].url + ';shapeELXXX=Load';
const ALOAD_STYLE = IMG_BASE + 'shape=image;image=' + ELECTRICAL_SYMBOLS['sym-asym-load'].url + ';shapeELXXX=Asymmetric Load';
const IMPEDANCE_STYLE = IMG_BASE + 'shape=image;image=' + ELECTRICAL_SYMBOLS['sym-impedance'].url + ';shapeELXXX=Impedance';
const WARD_STYLE   = IMG_BASE + 'shape=image;image=' + ELECTRICAL_SYMBOLS['sym-ward'].url + ';shapeELXXX=Ward';
const EXWARD_STYLE = IMG_BASE + 'shape=image;image=' + ELECTRICAL_SYMBOLS['sym-ext-ward'].url + ';shapeELXXX=Extended Ward';

const MOTOR_STYLE   = IMG_BASE + 'shape=image;image=' + ELECTRICAL_SYMBOLS['sym-motor'].url + ';shapeELXXX=Motor';
export const STORAGE_STYLE = IMG_BASE + 'shape=image;image=' + ELECTRICAL_SYMBOLS['sym-storage'].url + ';shapeELXXX=Storage';

const SVC_STYLE  = IMG_BASE + 'shape=image;image=' + ELECTRICAL_SYMBOLS['sym-svc'].url + ';shapeELXXX=SVC';
const TCSC_STYLE = IMG_BASE + 'shape=image;image=' + ELECTRICAL_SYMBOLS['sym-tcsc'].url + ';shapeELXXX=TCSC';
export const SSC_STYLE  = IMG_BASE + 'shape=image;image=' + ELECTRICAL_SYMBOLS['sym-ssc'].url + ';shapeELXXX=SSC';

const LOAD_DC_STYLE  = IMG_BASE + 'shape=image;image=' + ELECTRICAL_SYMBOLS['sym-load-dc'].url + ';shapeELXXX=Load DC';
export const SWITCH_STYLE   = IMG_BASE + 'shape=image;image=' + ELECTRICAL_SYMBOLS['sym-switch'].url + ';shapeELXXX=Switch';
export const VSC_STYLE =  IMG_BASE + 'shape=image;image=' + ELECTRICAL_SYMBOLS['sym-vsc'].url + ';shapeELXXX=VSC';
const B2B_VSC_STYLE  = IMG_BASE + 'shape=image;image=' + ELECTRICAL_SYMBOLS['sym-b2b-vsc'].url + ';shapeELXXX=B2B VSC';
const PVSYSTEM_STYLE = IMG_BASE + 'shape=image;image=' + ELECTRICAL_SYMBOLS['sym-pv'].url + ';shapeELXXX=PVSystem';

export const LINE_STYLE_BASE = 'edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=0;html=1;shapeELXXX=Line';
/** Straight vertical leads from a symbol to its bus: from the bottom of the symbol, and from its top. */
export const LEAD_DOWN = 'edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;exitX=0.5;exitY=1;exitDx=0;exitDy=0;exitPerimeter=0;entryX=0.5;entryY=0.5;entryDx=0;entryDy=0;entryPerimeter=0;shapeELXXX=NotEditableLine';
export const LEAD_UP   = 'edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;exitX=0.5;exitY=0;exitDx=0;exitDy=0;exitPerimeter=0;entryX=0.5;entryY=0.5;entryDx=0;entryDy=0;entryPerimeter=0;shapeELXXX=NotEditableLine';

// ── Layout constants ───────────────────────────────────────────────────────

const BUS_W = 260;
const BUS_H = 12;
const COL_SPACING = 480;
const ROW_SPACING = 420;
const MAX_COLS = 4;
const COMP_GAP = 45;
const CABLE_DROP = 60;
const CABLE_LANE_SPACING = 35;
const SUBSTATION_BLOCK_GAP = 120;

const ABOVE_BUS_TYPES = new Set([
    NODE_TYPES.ONSHORE_GRID, NODE_TYPES.WIND_TURBINE,
    NODE_TYPES.STATIC_GENERATOR, NODE_TYPES.SOURCE_DC
]);

/** Offshore wind turbine: voltage of its generator. The array and export voltages come from the map. */
const WIND_TURBINE_VN_LV_KV = '0.69';

/** Default turbine power (MW) for load-based cable sizing */
const DEFAULT_TURBINE_P_MW = 15;
/**
 * Compute the MW of the turbines feeding through each cable (to size hand-drawn array cables).
 * Removes cable, gets component without substation; sum of the turbines in that component.
 */
function computeMwPerCable(nodes, cables) {
    const nodeById = new Map(nodes.map(n => [n.id, n]));
    const isTurbine = (id) => nodeById.get(id)?.type === NODE_TYPES.OFFSHORE_WIND_TURBINE;
    const isSubstation = (id) => nodeById.get(id)?.type === NODE_TYPES.OFFSHORE_SUBSTATION;
    const adj = (excludeFrom, excludeTo) => {
        const m = new Map();
        for (const c of cables) {
            if ((c.from === excludeFrom && c.to === excludeTo) || (c.from === excludeTo && c.to === excludeFrom)) continue;
            if (!m.has(c.from)) m.set(c.from, []);
            m.get(c.from).push(c.to);
            if (!m.has(c.to)) m.set(c.to, []);
            m.get(c.to).push(c.from);
        }
        return m;
    };
    const sumMw = (start, excludeFrom, excludeTo) => {
        const a = adj(excludeFrom, excludeTo);
        const visited = new Set();
        const q = [start];
        visited.add(start);
        let mw = 0;
        while (q.length > 0) {
            const cur = q.shift();
            if (isTurbine(cur)) mw += Number(nodeById.get(cur).p_mw) || DEFAULT_TURBINE_P_MW;
            for (const nb of (a.get(cur) || [])) {
                if (!visited.has(nb)) { visited.add(nb); q.push(nb); }
            }
        }
        return mw;
    };
    const hasSubstation = (start, excludeFrom, excludeTo) => {
        const a = adj(excludeFrom, excludeTo);
        const visited = new Set();
        const q = [start];
        visited.add(start);
        while (q.length > 0) {
            const cur = q.shift();
            if (isSubstation(cur)) return true;
            for (const nb of (a.get(cur) || [])) {
                if (!visited.has(nb)) { visited.add(nb); q.push(nb); }
            }
        }
        return false;
    };
    const map = new Map();
    for (const c of cables) {
        const fromHasSub = hasSubstation(c.from, c.from, c.to);
        const toHasSub = hasSubstation(c.to, c.from, c.to);
        const sourceStart = fromHasSub ? c.to : c.from;
        const mw = sumMw(sourceStart, c.from, c.to);
        map.set(`${c.from}-${c.to}`, mw);
        map.set(`${c.to}-${c.from}`, mw);
    }
    return map;
}

/**
 * Smallest cable for a hand-drawn array cable without a type: the current at 0.95 power factor.
 * Returns a cable of the Line Library, or null when it has no default types for the voltage.
 */
function selectArrayCable(mw, arrayKv) {
    const types = arrayKv === 66 ? OFFSHORE_66KV_AL_CABLES : defaultCables(arrayKv);
    const iKa = mw / (Math.sqrt(3) * arrayKv * 0.95);
    return types.find(c => (c.max_i_ka || 0) >= iKa) || types[types.length - 1] || null;
}

/**
 * Order nodes by map position (left-to-right = increasing lng) then lay them out in a grid.
 * Offshore substations are placed last to avoid overlap with wind turbine compounds.
 * Returns [{ x, y }] indexed by node index.
 */
function computeGridPositions(nodes) {
    const n = nodes.length;
    if (n === 0) return [];

    const hasMapCoords = nodes.some(nd => typeof nd.lng === 'number' && typeof nd.lat === 'number');
    const sortByMap = (indices) => indices.sort((i, j) => {
        const a = nodes[i], b = nodes[j];
        const lngA = typeof a.lng === 'number' ? a.lng : 0;
        const lngB = typeof b.lng === 'number' ? b.lng : 0;
        if (lngA !== lngB) return lngA - lngB;
        const latA = typeof a.lat === 'number' ? a.lat : 0;
        const latB = typeof b.lat === 'number' ? b.lat : 0;
        return latB - latA;
    });

    const turbinesAndOthers = [...Array(n).keys()].filter(i => nodes[i].type !== NODE_TYPES.OFFSHORE_SUBSTATION);
    const substations = [...Array(n).keys()].filter(i => nodes[i].type === NODE_TYPES.OFFSHORE_SUBSTATION);
    const order = hasMapCoords
        ? [...sortByMap(turbinesAndOthers), ...sortByMap(substations)]
        : [...turbinesAndOthers, ...substations];

    const numTurbines = turbinesAndOthers.length;
    const numSubstations = substations.length;
    const positions = new Array(n);
    const substationStartRow = Math.floor(numTurbines / MAX_COLS);
    order.forEach((idx, seqPos) => {
        const col = seqPos % MAX_COLS;
        const row = Math.floor(seqPos / MAX_COLS);
        const isInSubstationBlock = row >= substationStartRow && numSubstations > 0;
        positions[idx] = {
            x: col * COL_SPACING,
            y: row * ROW_SPACING + (isInSubstationBlock ? SUBSTATION_BLOCK_GAP : 0)
        };
    });
    return positions;
}

/** MW of the turbines connected to each offshore substation; a turbine with two ways counts for the first. */
function farmMwPerSubstation(nodes, cables) {
    const owner = new Map();
    const queue = nodes.filter(n => n.type === NODE_TYPES.OFFSHORE_SUBSTATION).map(n => n.id);
    queue.forEach(id => owner.set(id, id));
    const turbines = new Map(nodes.filter(n => n.type === NODE_TYPES.OFFSHORE_WIND_TURBINE).map(n => [n.id, n]));
    const total = new Map();
    for (let i = 0; i < queue.length; i++) {
        const id = queue[i];
        cables.forEach(c => {
            const other = c.from === id ? c.to : c.to === id ? c.from : null;
            if (c.normally_open || !turbines.has(other) || owner.has(other)) return;
            owner.set(other, owner.get(id));
            total.set(owner.get(id), (total.get(owner.get(id)) || 0) + (Number(turbines.get(other).p_mw) || DEFAULT_TURBINE_P_MW));
            queue.push(other);
        });
    }
    return total;
}

/**
 * Convert map data to mxGraph diagram
 */
export function mapToElectricalModel(graph, mapData, point = { x: 100, y: 100 }) {
    if (!graph || !mapData || !mapData.nodes || mapData.nodes.length === 0) {
        throw new Error('Invalid map data: need at least one node');
    }

    const parent = graph.getDefaultParent();
    const scale = graph.view.scale;
    const tr = graph.view.translate;
    const baseX = (point.x || 100) / scale - tr.x;
    const baseY = (point.y || 100) / scale - tr.y;

    const nodes = mapData.nodes;
    const cables = mapData.cables || [];
    const arrayKv = arrayVoltage(mapData);
    const stationDrop = BUS_H + 2 * COMP_GAP + symWh('sym-transformer-v')[1];
    const farm = layoutFarm(nodes, cables, { stationDrop, busW: BUS_W, busH: BUS_H, arrayKv });
    const positions = farm ? nodes.map(n => farm.positions.get(n.id)) : computeGridPositions(nodes);
    const connectedMw = farm ? farmMwPerSubstation(nodes, cables) : new Map();

    const nodeToVertex = new Map();
    const busesForResultBoxes = [];

    graph.getModel().beginUpdate();
    try {
        // 1. Create buses
        nodes.forEach((node, i) => {
            const bx = baseX + positions[i].x;
            const by = baseY + positions[i].y;
            const isDc = node.type === NODE_TYPES.DC_BUS;
            const isOffshoreWT = node.type === NODE_TYPES.OFFSHORE_WIND_TURBINE;
            const isOffshoreSub = node.type === NODE_TYPES.OFFSHORE_SUBSTATION;
            const vnKv = isOffshoreWT ? String(arrayKv)
                : isOffshoreSub ? String(exportVoltage(node))
                : String(node.vn_kv || 110);
            const busVertex = graph.insertVertex(
                parent, null, '',
                bx, by, BUS_W, BUS_H,
                isDc ? DC_BUS_STYLE : BUS_STYLE
            );
            const cfgFn = isDc ? configureDcBusAttributes : configureBusAttributes;
            const busName = isOffshoreSub ? `${node.name || node.id}_${vnKv}` : (node.name || node.id);
            cfgFn(graph, busVertex, {
                name: busName,
                vn_kv: vnKv
            });
            const entry = { bus: busVertex, node };
            if (isOffshoreSub) entry.exportBus = busVertex;
            nodeToVertex.set(node.id, entry);
            busesForResultBoxes.push(busVertex);
        });

        // 2. Create components and connect to buses
        nodes.forEach((node) => {
            const { bus } = nodeToVertex.get(node.id);
            if (!bus) return;

            const geo = graph.getCellGeometry(bus);
            const bx = geo.x;
            const by = geo.y;
            const bw = geo.width;
            const vn = String(node.vn_kv || 110);
            const above = ABOVE_BUS_TYPES.has(node.type);

            const insertComp = (style, w, h, cfgFn, opts = {}) => {
                const cx = bx + bw / 2 - w / 2;
                const cy = above ? by - h - COMP_GAP : by + BUS_H + COMP_GAP;
                const v = graph.insertVertex(parent, null, '', cx, cy, w, h, style);
                if (cfgFn) cfgFn(graph, v, opts);
                graph.insertEdge(parent, null, '', v, bus, above ? LEAD_DOWN : LEAD_UP);
            };

            switch (node.type) {
                // ── Offshore Wind Turbine: Static Gen + LV Bus (0.69 kV) + Transformer + HV Bus (array voltage) ──
                case NODE_TYPES.OFFSHORE_WIND_TURBINE: {
                    const hvBus = bus;
                    const centerX = bx + bw / 2;

                    // LV bus (0.69 kV) above HV bus (array voltage)
                    const lvBusY = by - 170;
                    const lvBus = graph.insertVertex(parent, null, '', bx, lvBusY, BUS_W, BUS_H, BUS_STYLE);
                    configureBusAttributes(graph, lvBus, {
                        name: (node.name || node.id) + '_LV',
                        vn_kv: WIND_TURBINE_VN_LV_KV
                    });
                    busesForResultBoxes.push(lvBus);

                    // Static gen above LV bus, rotated 180° so output faces down
                    const pMw = String(node.p_mw || 15);
                    const [sgenW, sgenH] = symWh('sym-static-gen');
                    const sgenX = centerX - sgenW / 2;
                    const sgenY = lvBusY - 70 - sgenH;
                    const sgenStyle = STATIC_GEN_STYLE + ';rotation=180';
                    const staticGen = graph.insertVertex(parent, null, '', sgenX, sgenY, sgenW, sgenH, sgenStyle);
                    configureStaticGeneratorAttributes(graph, staticGen, { p_mw: pMw, q_mvar: '0', sn_mva: String(Number(pMw) * 1.2) });
                    // The symbol is turned by 180 degrees and mxGraph turns the exit point with it: its top faces the LV bus.
                    graph.insertEdge(parent, null, '', staticGen, lvBus, LEAD_UP);

                    // Vertical trafo: LV bus above, HV bus below → rotate 180° so LV winding faces up.
                    const [trafoW, trafoH] = symWh('sym-transformer-v');
                    const trafoX = centerX - trafoW / 2;
                    const trafoY = lvBusY + BUS_H + (by - lvBusY - BUS_H - trafoH) / 2;
                    const trafoStyleRotated = TRANSFORMER_V_STYLE + ';rotation=180;';
                    const trafo = graph.insertVertex(parent, null, '', trafoX, trafoY, trafoW, trafoH, trafoStyleRotated);
                    configureTransformerAttributes(graph, trafo, {
                        name: (node.name || node.id) + '_trafo',
                        vn_hv_kv: String(arrayKv),
                        vn_lv_kv: WIND_TURBINE_VN_LV_KV,
                        sn_mva: String(Number(pMw) * 1.2)
                    });
                    // Local bottom (LV in SVG) faces up after 180° → LV bus; local top (HV) faces down → HV bus.
                    // The exit points turn with the symbol, so each lead leaves on the side of its bus and stays vertical.
                    graph.insertEdge(parent, null, '', trafo, lvBus, LEAD_DOWN);
                    graph.insertEdge(parent, null, '', trafo, hvBus, LEAD_UP);
                    break;
                }

                // ── Sources (above bus) ──
                case NODE_TYPES.ONSHORE_GRID:
                    insertComp(EXTERNAL_GRID_STYLE, ...symWh('sym-ext-grid'), configureExternalGridAttributes, { vm_pu: '1', va_degree: '0' });
                    break;
                case NODE_TYPES.WIND_TURBINE:
                    insertComp(GENERATOR_STYLE, ...symWh('sym-generator'), configureGeneratorAttributes, {
                        p_mw: String(node.p_mw || 15), vm_pu: '1', sn_mva: String((node.p_mw || 15) * 1.2)
                    });
                    break;
                case NODE_TYPES.STATIC_GENERATOR:
                    insertComp(STATIC_GEN_STYLE, ...symWh('sym-static-gen'), configureStaticGeneratorAttributes, {
                        p_mw: String(node.p_mw || 0), q_mvar: '0', sn_mva: '0'
                    });
                    break;
                case NODE_TYPES.SOURCE_DC:
                    insertComp(SOURCE_DC_STYLE, ...symWh('sym-source-dc'), configureSourceDcAttributes, { vm_pu: '1.0' });
                    break;

                // ── Offshore Substation: export bus (top) + Transformer + array bus (bottom) ──
                case NODE_TYPES.OFFSHORE_SUBSTATION: {
                    const centerX = bx + bw / 2;

                    // Vertical trafo between the export bus (above) and the array bus (below): HV top / LV bottom.
                    const [trafoW, trafoH] = symWh('sym-transformer-v');
                    const trafoY = by + BUS_H + COMP_GAP;
                    const trafo = graph.insertVertex(parent, null, '', centerX - trafoW / 2, trafoY, trafoW, trafoH, TRANSFORMER_V_STYLE);
                    // Without a rating on the map: the connected turbines at 0.9 power factor, in steps of 10 MVA.
                    const mw = connectedMw.get(node.id) || 0;
                    configureTransformerAttributes(graph, trafo, {
                        name: (node.name || node.id) + '_trafo',
                        vn_hv_kv: String(exportVoltage(node)),
                        vn_lv_kv: String(arrayKv),
                        sn_mva: String(node.sn_mva || (mw ? Math.ceil(mw / 0.9 / 10) * 10 : 100))
                    });
                    graph.insertEdge(parent, null, '', trafo, bus, LEAD_UP);

                    const arrayGeo = farm ? farm.stations.get(node.id) : null;
                    const arrayW = arrayGeo ? arrayGeo.width : BUS_W;
                    const arrayBus = graph.insertVertex(parent, null, '', centerX - arrayW / 2, by + stationDrop, arrayW, BUS_H, BUS_STYLE);
                    configureBusAttributes(graph, arrayBus, {
                        name: `${node.name || node.id}_${arrayKv}`,
                        vn_kv: String(arrayKv)
                    });
                    busesForResultBoxes.push(arrayBus);
                    graph.insertEdge(parent, null, '', trafo, arrayBus, LEAD_DOWN);
                    nodeToVertex.get(node.id).arrayBus = arrayBus;
                    break;
                }

                // ── Transformers (below bus) ──
                case NODE_TYPES.TRANSFORMER_3W:
                    insertComp(TRANSFORMER_3W_STYLE, ...symWh('sym-3w-transformer'), configureThreeWindingTransformerAttributes);
                    break;

                // ── Compensation (below bus) ──
                case NODE_TYPES.SHUNT_REACTOR:
                    insertComp(SHUNT_REACTOR_STYLE, 28, 56, configureShuntReactorAttributes, { q_mvar: String(node.q_mvar || 0), vn_kv: vn });
                    break;
                case NODE_TYPES.CAPACITOR:
                    insertComp(CAPACITOR_STYLE, ...symWh('sym-capacitor'), configureCapacitorAttributes, { q_mvar: String(node.q_mvar || 0), vn_kv: vn });
                    break;
                case NODE_TYPES.GROUND:
                    insertComp(GROUND_STYLE, ...symWh('sym-load'), null);
                    break;

                // ── Load / Impedance / Ward (below bus) ──
                case NODE_TYPES.LOAD:
                    insertComp(LOAD_STYLE, ...symWh('sym-load'), configureLoadAttributes, { p_mw: String(node.p_mw || 0), q_mvar: '0', sn_mva: '0' });
                    break;
                case NODE_TYPES.LOAD_ASYMMETRIC:
                    insertComp(ALOAD_STYLE, ...symWh('sym-asym-load'), configureAsymmetricLoadAttributes);
                    break;
                case NODE_TYPES.IMPEDANCE:
                    insertComp(IMPEDANCE_STYLE, ...symWh('sym-impedance'), configureImpedanceAttributes);
                    break;
                case NODE_TYPES.WARD:
                    insertComp(WARD_STYLE, ...symWh('sym-ward'), configureWardAttributes);
                    break;
                case NODE_TYPES.EXTENDED_WARD:
                    insertComp(EXWARD_STYLE, ...symWh('sym-ext-ward'), configureExtendedWardAttributes);
                    break;

                // ── Rotating (below bus) ──
                case NODE_TYPES.MOTOR:
                    insertComp(MOTOR_STYLE, ...symWh('sym-motor'), configureMotorAttributes, { pn_mech_mw: String(node.p_mw || 0), vn_kv: vn });
                    break;

                // ── Storage (below bus) ──
                case NODE_TYPES.STORAGE:
                    insertComp(STORAGE_STYLE, ...symWh('sym-storage'), configureStorageAttributes, { p_mw: String(node.p_mw || 0) });
                    break;

                // ── Pandapower-only (below bus) ──
                case NODE_TYPES.SVC:
                    insertComp(SVC_STYLE, ...symWh('sym-svc'), configureSVCAttributes);
                    break;
                case NODE_TYPES.SSC:
                    insertComp(SSC_STYLE, ...symWh('sym-ssc'), configureSSCAttributes);
                    break;
                case NODE_TYPES.TCSC:
                    insertComp(TCSC_STYLE, ...symWh('sym-tcsc'), null);
                    break;
                case NODE_TYPES.SWITCH:
                    insertComp(SWITCH_STYLE, ...symWh('sym-switch'), null);
                    break;
                case NODE_TYPES.DC_LINE:
                    break;
                case NODE_TYPES.LOAD_DC:
                    insertComp(LOAD_DC_STYLE, ...symWh('sym-load-dc'), configureLoadDcAttributes, { p_mw: String(node.p_mw || 0) });
                    break;
                case NODE_TYPES.VSC:
                    insertComp(VSC_STYLE, ...symWh('sym-vsc'), configureVscAttributes);
                    break;
                case NODE_TYPES.B2B_VSC:
                    insertComp(B2B_VSC_STYLE, ...symWh('sym-b2b-vsc'), configureB2bVscAttributes);
                    break;

                // ── OpenDSS (below bus) ──
                case NODE_TYPES.PVSYSTEM:
                    insertComp(PVSYSTEM_STYLE, ...symWh('sym-pv'), null);
                    break;

                // ── Bus-only types ──
                case NODE_TYPES.BUS:
                case NODE_TYPES.DC_BUS:
                default:
                    break;
            }
        });

        // 3. Create lines between buses
        const getBusForCable = (entry, otherEntry) => {
            if (!entry.arrayBus) return entry.bus;
            return usesExportSide(entry.node, otherEntry.node, arrayKv) ? entry.exportBus : entry.arrayBus;
        };

        let globalMinBusY = Infinity;
        cables.forEach((cable) => {
            const fromEntry = nodeToVertex.get(cable.from);
            const toEntry = nodeToVertex.get(cable.to);
            if (!fromEntry || !toEntry) return;
            const fromBus = getBusForCable(fromEntry, toEntry);
            const toBus = getBusForCable(toEntry, fromEntry);
            const fromGeo = graph.getCellGeometry(fromBus);
            const toGeo = graph.getCellGeometry(toBus);
            globalMinBusY = Math.min(globalMinBusY, fromGeo.y, toGeo.y);
        });
        const globalBaseAboveY = (globalMinBusY === Infinity ? 0 : globalMinBusY) - CABLE_DROP;

        const isSubCable = (c) => {
            const fe = nodeToVertex.get(c.from), te = nodeToVertex.get(c.to);
            return fe?.node?.type === NODE_TYPES.OFFSHORE_SUBSTATION || te?.node?.type === NODE_TYPES.OFFSHORE_SUBSTATION;
        };
        const substationCables = cables.filter(c => isSubCable(c));
        const nonSubstationCables = cables.filter(c => !isSubCable(c));

        const isArrayCable = (c) => {
            const types = [c.from, c.to].map(id => nodeToVertex.get(id)?.node?.type);
            return types.includes(NODE_TYPES.OFFSHORE_WIND_TURBINE) &&
                types.every(t => t === NODE_TYPES.OFFSHORE_WIND_TURBINE || t === NODE_TYPES.OFFSHORE_SUBSTATION);
        };
        const needsSizing = cables.some(c => !c.cable_type && isArrayCable(c));
        const mwPerCable = needsSizing ? computeMwPerCable(nodes, cables) : new Map();
        const lineNames = new Set();

        substationCables.sort((a, b) => {
            const getTurbineY = (c) => {
                const fe = nodeToVertex.get(c.from), te = nodeToVertex.get(c.to);
                const turbineEntry = fe?.node?.type === NODE_TYPES.OFFSHORE_SUBSTATION ? te : fe;
                if (!turbineEntry) return 0;
                const bus = turbineEntry.bus;
                return graph.getCellGeometry(bus)?.y || 0;
            };
            return getTurbineY(a) - getTurbineY(b);
        });
        const sortedCables = [...nonSubstationCables, ...substationCables];

        sortedCables.forEach((cable, cableIndex) => {
            const fromEntry = nodeToVertex.get(cable.from);
            const toEntry = nodeToVertex.get(cable.to);
            if (!fromEntry || !toEntry) return;

            const fromBus = getBusForCable(fromEntry, toEntry);
            const toBus = getBusForCable(toEntry, fromEntry);

            const fromGeo = graph.getCellGeometry(fromBus);
            const toGeo = graph.getCellGeometry(toBus);
            const fromCenterX = fromGeo.x + fromGeo.width / 2;
            const toCenterX = toGeo.x + toGeo.width / 2;
            const sameColumn = Math.abs(fromCenterX - toCenterX) < 50;
            const sameRow = Math.abs(fromGeo.y - toGeo.y) < 50;
            const fromIsSubstation = fromEntry?.node?.type === NODE_TYPES.OFFSHORE_SUBSTATION;
            const toIsSubstation = toEntry?.node?.type === NODE_TYPES.OFFSHORE_SUBSTATION;
            const hasSubstation = fromIsSubstation || toIsSubstation;
            let points;
            let lineStyle;
            const route = farm && farm.routes.get(cable);
            if (route) {
                points = route.points.map(([x, y]) => new mxPoint(baseX + x, baseY + y));
                lineStyle = LINE_STYLE_BASE + `;exitX=${route.exit[0]};exitY=${route.exit[1]};entryX=${route.entry[0]};entryY=${route.entry[1]};` +
                    'exitDx=0;exitDy=0;entryDx=0;entryDy=0;exitPerimeter=0;entryPerimeter=0';
            } else if (sameColumn) {
                const midY = (fromGeo.y + toGeo.y) / 2;
                points = [new mxPoint(fromCenterX, midY)];
                const sourceAbove = fromGeo.y < toGeo.y;
                const exitY = sourceAbove ? '1' : '0';
                const entryY = sourceAbove ? '0' : '1';
                lineStyle = LINE_STYLE_BASE + `;exitX=0.5;exitY=${exitY};entryX=0.5;entryY=${entryY};exitDx=0;exitDy=0;entryDx=0;entryDy=0;exitPerimeter=0;entryPerimeter=0`;
            } else if (sameRow && !hasSubstation) {
                const midX = (fromCenterX + toCenterX) / 2;
                points = [new mxPoint(midX, fromGeo.y)];
                const sourceLeft = fromGeo.x < toGeo.x;
                const exitX = sourceLeft ? '1' : '0';
                const entryX = sourceLeft ? '0' : '1';
                lineStyle = LINE_STYLE_BASE + `;exitX=${exitX};exitY=0.5;entryX=${entryX};entryY=0.5;exitDx=0;exitDy=0;entryDx=0;entryDy=0;exitPerimeter=0;entryPerimeter=0`;
            } else if (hasSubstation) {
                const turbineGeo = fromIsSubstation ? toGeo : fromGeo;
                const subGeo = fromIsSubstation ? fromGeo : toGeo;
                const turnX = subGeo.x - 20 - cableIndex * CABLE_LANE_SPACING;
                const turbineY = turbineGeo.y + turbineGeo.height / 2;
                const subY = subGeo.y + subGeo.height / 2;
                points = [
                    new mxPoint(turnX, turbineY),
                    new mxPoint(turnX, subY)
                ];
                lineStyle = LINE_STYLE_BASE + `;exitX=1;exitY=0.5;exitDx=0;exitDy=0;exitPerimeter=0;entryX=0;entryY=0.5;entryDx=0;entryDy=0;entryPerimeter=0`;
            } else {
                const sourceLeftOfTarget = fromGeo.x < toGeo.x;
                const exitX = sourceLeftOfTarget ? '1' : '0';
                const entryX = sourceLeftOfTarget ? '0' : '1';
                const fromAbsX = sourceLeftOfTarget ? fromGeo.x + fromGeo.width : fromGeo.x;
                const toAbsX = sourceLeftOfTarget ? toGeo.x : toGeo.x + toGeo.width;
                const aboveY = globalBaseAboveY - cableIndex * CABLE_LANE_SPACING;
                points = [new mxPoint(fromAbsX, aboveY), new mxPoint(toAbsX, aboveY)];
                lineStyle = LINE_STYLE_BASE + `;exitX=${exitX};exitY=0.5;exitDx=0;exitDy=0;exitPerimeter=0;entryX=${entryX};entryY=0.5;entryDx=0;entryDy=0;entryPerimeter=0`;
            }

            if (cable.normally_open) lineStyle += ';dashed=1';
            const edge = graph.insertEdge(parent, null, cable.id || cable.name, fromBus, toBus, lineStyle);

            let edgeGeo = graph.getCellGeometry(edge);
            if (edgeGeo && points.length > 0) {
                edgeGeo = edgeGeo.clone();
                edgeGeo.points = points;
                graph.getModel().setGeometry(edge, edgeGeo);
            }
            const busName = (bus) => bus.value?.getAttribute?.('name') || '';
            const ends = `${fromEntry.node.name || fromEntry.node.id}-${toEntry.node.name || toEntry.node.id}`;
            let name = ends;
            for (let n = 2; lineNames.has(name); n++) name = `${ends} ${n}`;
            lineNames.add(name);

            const mw = mwPerCable.get(`${cable.from}-${cable.to}`);
            const sized = !cable.cable_type && isArrayCable(cable) ? selectArrayCable(mw, arrayKv) : null;
            const type = sized || cable;
            const typeName = sized ? sized.name : cable.cable_type;
            const text = (v) => (v === undefined || v === null || v === '' ? undefined : String(v));
            const lineAttrs = {
                name: typeName ? `${name} (${typeName})` : name,
                from_bus: busName(fromBus),
                to_bus: busName(toBus),
                length_km: String(cable.length_km || 1),
                parallel: String(cable.parallel || 1),
                r_ohm_per_km: String(type.r_ohm_per_km ?? 0.122),
                x_ohm_per_km: String(type.x_ohm_per_km ?? 0.112)
            };
            if (typeName) {
                ['c_nf_per_km', 'g_us_per_km', 'max_i_ka', 'type', 'endtemp_degree'].forEach(key => { lineAttrs[key] = text(type[key]); });
                // zero in the Line Library means that the zero-sequence data are not known: keep the defaults of a line
                ['r0_ohm_per_km', 'x0_ohm_per_km', 'c0_nf_per_km'].forEach(key => { if (Number(type[key]) > 0) lineAttrs[key] = text(type[key]); });
            }
            configureLineAttributes(graph, edge, lineAttrs);
            // the open link of a ring stays on the drawing, out of service
            if (cable.normally_open) edge.value.setAttribute('in_service', 'false');
        });

        // 4. Add result placeholders to all generated buses (resultBoxes.js)
        if (typeof window.createBusResultPlaceholder === 'function') {
            busesForResultBoxes.forEach((busCell) => {
                try {
                    window.createBusResultPlaceholder(graph, busCell);
                } catch (e) {
                    console.warn('mapToElectricalModel: createBusResultPlaceholder failed for bus', e);
                }
            });
        }

        return { nodeToVertex, nodeCount: nodes.length, cableCount: cables.length };
    } finally {
        graph.getModel().endUpdate();
        if (typeof window !== 'undefined' && typeof window.repositionAllResultBoxes === 'function') {
            try { window.repositionAllResultBoxes(graph); } catch (e) { /* ignore */ }
        }
    }
}
