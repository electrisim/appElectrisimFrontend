/**
 * Animated power-flow arrows on two-winding transformers point the way the power flows.
 *
 * A transformer is a vertex with one edge per winding, so each edge runs between the
 * transformer symbol and a busbar, not between the HV and LV busbars. The animation used
 * the first edge with p_hv as "from" and p_lv as "to", so on an edge drawn from the
 * transformer to the HV busbar a generator exporting through its step-up transformer was
 * animated as active power flowing from the grid into the generator (user model ESM004).
 * Run: node scripts/loadflow-animation-trafo.test.js
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

let failed = 0;
function assert(cond, msg) {
    if (!cond) {
        failed++;
        console.error('FAIL:', msg);
    }
}

const dir = path.join(__dirname, '../src/main/webapp/js/electrisim/results');
const sandbox = { console, Math, Number, String, Object, Array, isFinite, parseFloat, NaN };
sandbox.window = sandbox;
sandbox.document = {
    getElementById: () => null,
    createElement: () => ({ style: {}, setAttribute() {}, appendChild() {} }),
    createElementNS: () => ({ style: {}, setAttribute() {}, appendChild() {} }),
    head: { appendChild() {} },
    body: { appendChild() {} }
};
sandbox.localStorage = { getItem: () => null, setItem() {} };
vm.createContext(sandbox);
for (const f of ['flowDirectionVisualization.js', 'loadFlowAnimation.js']) {
    vm.runInContext(fs.readFileSync(path.join(dir, f), 'utf8'), sandbox, { filename: f });
}
const internals = sandbox.__electrisimLoadFlowAnimationInternals;
assert(internals && typeof internals.collectBranchSpecs === 'function', 'animation internals exposed');

// --- Minimal mxGraph-like model: Bus 380 kV (top) - TR01 - Bus 18 kV (bottom) ---
let nextId = 1;
function attrs(map) {
    return {
        getAttribute: (k) => (k in map ? String(map[k]) : null),
        attributes: Object.keys(map).map((k) => ({ nodeName: k, nodeValue: String(map[k]) }))
    };
}
function vertex(style, values, x, y) {
    const id = nextId++;
    return { id: String(id), mxObjectId: 'mxCell#' + id, style, value: attrs(values), edges: [], x, y, children: [] };
}
function edge(source, target) {
    const e = vertex('edgeStyle=orthogonalEdgeStyle', {}, 0, 0);
    e.edge = true;
    e.source = source;
    e.target = target;
    source.edges.push(e);
    target.edges.push(e);
    return e;
}
function buildGraph(edgesFirstToHv, hvOnTarget) {
    nextId = 1;
    const bus380 = vertex('shapeELXXX=Bus', { name: 'Bus 380 kV', vn_kv: 380 }, 0, -100);
    const bus18 = vertex('shapeELXXX=Bus', { name: 'Bus 18 kV', vn_kv: 18 }, 0, 100);
    const tr = vertex('shapeELXXX=Transformer', { name: 'TR01' }, 0, 0);
    const toHv = hvOnTarget ? edge(tr, bus380) : edge(bus380, tr);
    const toLv = edge(tr, bus18);
    if (!edgesFirstToHv) tr.edges.reverse();
    const all = [bus380, bus18, tr, toHv, toLv];
    const root = { children: all };
    const model = {
        cells: Object.fromEntries(all.map((c) => [c.id, c])),
        getRoot: () => root,
        getChildAt: (cell, i) => cell.children[i]
    };
    root.getChildCount = () => all.length;
    all.forEach((c) => { c.getChildCount = () => 0; });
    const graph = {
        getModel: () => model,
        getEdges: (cell) => cell.edges.slice(),
        view: {
            getState: (cell) => {
                if (cell.edge) {
                    return { absolutePoints: [{ x: cell.source.x, y: cell.source.y }, { x: cell.target.x, y: cell.target.y }] };
                }
                return { x: cell.x - 5, y: cell.y - 5, width: 10, height: 10 };
            }
        }
    };
    sandbox.buildGraphCellLookupMap = () => ({});
    sandbox.resolveGraphCellForResult = (map, row) => (row.name === 'TR01' ? tr : null);
    sandbox.__electrisimLfAnimLookup = null;
    return { graph, bus380, bus18, tr, toHv, toLv };
}

/** Where the animated markers start on an edge (the busbar / transformer the power comes from). */
function flowStart(spec, dirKey) {
    const dirInfo = spec[dirKey];
    const pts = dirInfo && dirInfo.reversed ? spec.pathFwd.slice().reverse() : spec.pathFwd;
    return pts[0];
}
function at(cell) {
    return (p) => p && p.x === cell.x && p.y === cell.y;
}

// ESM004 result: 120 MW generator exports through TR01 to the 380 kV grid.
const exportRow = {
    name: 'TR01', p_hv_mw: -120, p_lv_mw: 120.0, q_hv_mvar: -20, q_lv_mvar: 26
};

for (const edgesFirstToHv of [true, false]) {
    for (const hvOnTarget of [true, false]) {
        const tag = `(HV edge ${hvOnTarget ? 'TR01→Bus380' : 'Bus380→TR01'}, ${edgesFirstToHv ? 'HV' : 'LV'} edge first)`;
        const g = buildGraph(edgesFirstToHv, hvOnTarget);
        const sides = internals.trafoBusEdges(g.graph, g.tr);
        assert(sides.length === 2, `both windings found ${tag}`);
        const hvSide = sides.find((s) => s.isHv);
        assert(hvSide && hvSide.bus === g.bus380, `HV side is the 380 kV busbar ${tag}`);

        const specs = internals.collectBranchSpecs(g.graph, { transformers: [exportRow] });
        assert(specs.length === 2, `one animated spec per transformer edge ${tag} (got ${specs.length})`);
        const hvSpec = specs.find((s) => s.branchCell === g.toHv);
        const lvSpec = specs.find((s) => s.branchCell === g.toLv);
        assert(hvSpec && lvSpec, `specs drawn on both edges ${tag}`);
        if (!hvSpec || !lvSpec) continue;

        // Active power: Bus 18 kV → TR01 → Bus 380 kV.
        assert(at(g.tr)(flowStart(hvSpec, 'pDir')), `P on the HV edge flows from TR01 to the grid ${tag}`);
        assert(at(g.bus18)(flowStart(lvSpec, 'pDir')), `P on the LV edge flows from the generator bus into TR01 ${tag}`);
        // Reactive power: generator supplies 26 Mvar, 20 Mvar reach the grid → also towards the grid.
        assert(at(g.tr)(flowStart(hvSpec, 'qDir')), `Q on the HV edge flows from TR01 to the grid ${tag}`);
        assert(at(g.bus18)(flowStart(lvSpec, 'qDir')), `Q on the LV edge flows from the generator bus into TR01 ${tag}`);
        assert(hvSpec.qKind === 'inductive' && lvSpec.qKind === 'inductive', `transformer absorbs Q → inductive ${tag}`);
    }
}

// Import case: grid feeds a load through TR01, generator absorbing Q from the grid.
{
    const g = buildGraph(true, true);
    const importRow = { name: 'TR01', p_hv_mw: 50, p_lv_mw: -49.8, q_hv_mvar: 30, q_lv_mvar: -27 };
    const specs = internals.collectBranchSpecs(g.graph, { transformers: [importRow] });
    const hvSpec = specs.find((s) => s.branchCell === g.toHv);
    const lvSpec = specs.find((s) => s.branchCell === g.toLv);
    assert(hvSpec && at(g.bus380)(flowStart(hvSpec, 'pDir')), 'import: P on the HV edge flows from the grid into TR01');
    assert(lvSpec && at(g.tr)(flowStart(lvSpec, 'pDir')), 'import: P on the LV edge flows from TR01 to the LV bus');
    assert(hvSpec && at(g.bus380)(flowStart(hvSpec, 'qDir')), 'import: Q on the HV edge flows from the grid into TR01');
    assert(lvSpec && at(g.tr)(flowStart(lvSpec, 'qDir')), 'import: Q on the LV edge flows from TR01 to the LV bus');
}

if (failed) {
    console.error(`loadflow-animation-trafo: ${failed} check(s) failed`);
    process.exit(1);
}
console.log('loadflow-animation-trafo: all checks passed');
