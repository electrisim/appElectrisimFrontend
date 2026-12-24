/**
 * Draws a single-phase OpenDSS network (opendss_single_phase.py in the backend): elements of the kind "... 1ph", in rows
 * from the source downwards. supportingFunctions.js calls it inside the transaction of an import.
 */
import {
    configureBusAttributes, configureGenerator1phAttributes, configureLine1phAttributes, configureLoad1phAttributes, configureSource1phAttributes,
    configureTransformer1phAttributes
} from './configureAttributes.js?v=803a42cda1';
import { vertexStyleFromElectrisimSymbol, vertexStyleImportedBusbar } from './electricalSymbols.js?v=929da86033';
import { arrangeNetwork } from './networkLayout.js?v=c78d12497c';

const WIRE = 'edgeStyle=orthogonalEdgeStyle;rounded=0;html=1;endArrow=none;jettySize=0;';

/** @returns {number} busbars drawn */
export function drawSinglePhaseNetwork(graph, parent, network) {
    const cells = [];
    const vertex = (w, h, style) => { const cell = graph.insertVertex(parent, null, '', 0, 0, w, h, style); cells.push(cell); return cell; };
    const wire = (a, b, style = '') => { const cell = graph.insertEdge(parent, null, '', a, b, `${WIRE}${style}shapeELXXX=NotEditableLine`); cells.push(cell); return cell; };
    const buses = new Map();
    network.buses.forEach((b) => {
        const cell = vertex(160, 10, vertexStyleImportedBusbar());
        configureBusAttributes(graph, cell, { name: b.name, vn_kv: String(b.vn_kv) });
        buses.set(b.name, cell);
    });
    network.lines.forEach((l) => {
        const [a, b] = [buses.get(l.from), buses.get(l.to)];
        if (!a || !b || a === b) return;
        const cell = graph.insertEdge(parent, null, '', a, b, `${WIRE}shapeELXXX=Line 1ph`);
        cells.push(cell);
        configureLine1phAttributes(graph, cell, { name: l.name, length_km: l.length_km, r_ohm_per_km: l.r, x_ohm_per_km: l.x, c_nf_per_km: l.c, rm_ohm_per_km: l.rm, xm_ohm_per_km: l.xm,
            max_i_ka: l.max_i_ka, phase: l.phase, in_service: l.in_service });
    });
    network.transformers.forEach((t) => {
        const [hv, lv] = [buses.get(t.hv), buses.get(t.lv)];
        if (!hv || !lv) return;
        const symbol = vertexStyleFromElectrisimSymbol('sym-transformer', 'Transformer 1ph');
        const cell = vertex(56, 37, t.center_tap ? `${symbol.replace('sym-transformer.svg', 'sym-transformer-ct.svg')};centerTap=1` : symbol);
        configureTransformer1phAttributes(graph, cell, t);
        // HV at the left of the lying symbol
        wire(hv, cell, 'entryX=0;entryY=0.5;entryDx=0;entryDy=0;entryPerimeter=0;');
        wire(cell, lv, 'exitX=1;exitY=0.5;exitDx=0;exitDy=0;exitPerimeter=0;');
    });
    const attach = (list, symbol, kind, [w, h], configure, sourceFirst) => (list || []).forEach((e) => {
        const bus = buses.get(e.bus);
        if (!bus) return;
        const cell = vertex(w, h, vertexStyleFromElectrisimSymbol(symbol, kind));
        configure(graph, cell, e);
        if (sourceFirst) wire(cell, bus); else wire(bus, cell);
    });
    attach(network.sources, 'sym-ext-grid', 'Source 1ph', [56, 56], configureSource1phAttributes, true);
    attach(network.loads, 'sym-load', 'Load 1ph', [44, 56], configureLoad1phAttributes);
    attach(network.generators, 'sym-generator', 'Generator 1ph', [45, 45], configureGenerator1phAttributes, true);
    return arrangeNetwork(graph, cells);
}

if (typeof window !== 'undefined') window.electrisimDrawSinglePhase = drawSinglePhaseNetwork;
