/**
 * Names and ratings beside the elements (js/electrisim/utils/nameplates.js) and the label sizes that are measured once
 * (utils/labelSizes.js).
 * Run: node scripts/nameplates.test.js
 */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');

const SRC = path.join(__dirname, '../src/main/webapp/js/electrisim/utils');
const storage = {};
global.localStorage = { getItem: (k) => (k in storage ? storage[k] : null), setItem: (k, v) => { storage[k] = String(v); } };

/** An element node, enough of it. */
function node(attributes) {
    const a = { ...attributes };
    return { getAttribute: (k) => (k in a ? a[k] : null), setAttribute: (k, v) => { a[k] = String(v); }, cloneNode: () => node(a) };
}
global.mxUtils = { createXmlDocument: () => ({ createElement: () => node({}) }) };
global.mxRectangle = class { constructor(x, y, width, height) { Object.assign(this, { x, y, width, height }); } };

class Graph {
    constructor() {
        const set = (key) => (cell, value) => { cell[key] = value; this.processChange({ cell }); };
        this.model = { setValue: set('value'), setStyle: set('style'), setGeometry: set('geometry') };
        this.view = { invalid: [], states: new Map(), invalidate: (cell) => this.view.invalid.push(cell), getState: (cell) => this.view.states.get(cell) };
    }
    insertVertex(parent, id, value, x, y, width, height, style, relative) {
        const cell = { vertex: true, value, style, geometry: { x, y, width, height, relative }, children: [], parent };
        if (parent) parent.children.push(cell);
        this.processChange({ child: cell });
        return cell;
    }
    getLabel(cell) { return this.getCellStyle(cell).noLabel === '1' ? '' : typeof cell.value === 'string' ? cell.value : cell.value.getAttribute('label'); }
    getCellStyle(cell) { return Object.fromEntries(String(cell.style || '').split(';').filter(Boolean).map((p) => p.split('='))); }
    processChange() {}
}

(async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'el-plates-'));
    let N;
    let L;
    try {
        fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}');
        ['nameplates.js', 'labelSizes.js'].forEach((f) => fs.writeFileSync(path.join(dir, f), fs.readFileSync(path.join(SRC, f), 'utf8').replace(/\?v=\w+/g, '')));
        N = await import(pathToFileURL(path.join(dir, 'nameplates.js')).href);
        L = await import(pathToFileURL(path.join(dir, 'labelSizes.js')).href);
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }

    // ----- ratings
    const rating = (type, data) => N.ratingOf(type, (k) => (k in data ? data[k] : null));
    assert.deepStrictEqual(rating('Transformer', { sn_mva: '16', vn_hv_kv: '110', vn_lv_kv: '6.3', vector_group: 'YNd', shift_degree: '150', vk_percent: '10' }), ['16 MVA', '110/6.3 kV', 'YNd5, uk 10 %']);
    assert.deepStrictEqual(rating('Transformer', { sn_mva: '0.63', vn_hv_kv: '20', vn_lv_kv: '0.4', vector_group: 'Dyn', shift_degree: '-30', vk_percent: '6', parallel: '2' }), ['2 × 630 kVA', '20/0.4 kV', 'Dyn11, uk 6 %']);
    assert.deepStrictEqual(rating('Transformer', { sn_mva: '25', vector_group: 'Dyn11' }), ['25 MVA', 'Dyn11'], 'a group with its hour stays, what is missing is left out');
    [['Dyn', '0', 'Dyn'], ['Dyn', '30', 'Dyn1'], ['YNyn', '0', 'YNyn0'], ['YNyn', '180', 'YNyn6'], ['YNyn', '150', 'YNyn'], ['Dd', '0', 'Dd0'], ['Yzn', '330', 'Yzn11'], ['Dzn', '0', 'Dzn0'], ['YNyn0d5', '0', 'YNyn0d5'], ['', '30', undefined]]
        .forEach(([vector_group, shift_degree, shown]) => assert.strictEqual(rating('Transformer', { sn_mva: '25', vector_group, shift_degree })[1], shown, `${vector_group} at ${shift_degree} degrees`));
    assert.deepStrictEqual(rating('Transformer', { sn_mva: '0', vn_hv_kv: '0', vector_group: 'Dyn', vk_percent: '10' }), [], 'a new transformer has no data yet');
    assert.deepStrictEqual(rating('Transformer', { sn_mva: '9900', vn_hv_kv: '135', vn_lv_kv: '14', vk_percent: '2070.288' }), [], 'a converted network without sizes');
    assert.deepStrictEqual(rating('Three Winding Transformer', { sn_hv_mva: '160', sn_mv_mva: '160', sn_lv_mva: '50', vn_hv_kv: '220', vn_mv_kv: '110', vn_lv_kv: '10', vector_group: 'YNyn0d5' }), ['160/160/50 MVA', '220/110/10 kV', 'YNyn0d5']);
    assert.deepStrictEqual(rating('Transformer 1ph', { sn_kva: '25', vn_hv_kv: '7.2', vn_lv_kv: '0.12', vk_percent: '2' }), ['25 kVA', '7.2/0.12 kV', 'uk 2 %']);
    assert.deepStrictEqual(rating('Load', { p_mw: '4', q_mvar: '3' }), ['4 MW, cos φ 0.80']);
    assert.deepStrictEqual(rating('Load', { p_mw: '0.1', q_mvar: '0' }), ['100 kW']);
    assert.deepStrictEqual(rating('Load', { p_mw: '0', q_mvar: '1.5' }), ['1.5 Mvar']);
    assert.deepStrictEqual(rating('Generator', { sn_mva: '3', p_mw: '2' }), ['3 MVA, 2 MW']);
    assert.deepStrictEqual(rating('Static Generator', { sn_mva: 'NaN', p_mw: '-6.371' }), ['6.371 MW']);
    assert.deepStrictEqual(rating('Motor', { pn_mech_mw: '0.075', vn_kv: '0.4' }), ['75 kW, 0.4 kV']);
    assert.deepStrictEqual(rating('Storage', { p_mw: '5', max_e_mwh: '20' }), ['5 MW / 20 MWh']);
    assert.deepStrictEqual(rating('Storage', { p_mw: '-1', sn_mva: '6', max_e_mwh: '20' }), ['6 MVA / 20 MWh'], 'its size, not what it does at the moment');
    assert.deepStrictEqual(rating('Capacitor', { q_mvar: '-1.2', max_step: '3' }), ['3.6 Mvar']);
    assert.deepStrictEqual(rating('PVSystem', { pmpp: '100' }), ['100 kWp']);
    assert.deepStrictEqual(rating('External Grid', { s_sc_max_mva: '5000' }), ['S″k 5000 MVA']);
    assert.deepStrictEqual(rating('External Grid', { s_sc_max_mva: '1000000.0' }), [], 'an unlimited grid');
    assert.deepStrictEqual(rating('SVC', {}), []);
    const plate160 = { sn_mva: '160', vn_hv_kv: '220', vn_lv_kv: '66', vector_group: 'YNd11', vk_percent: '12' };
    assert.deepStrictEqual(rating('Transformer', { name: 'Offshore 1a 160 MVA 220/66 kV', ...plate160 }), ['YNd11, uk 12 %'], 'what the name says is not repeated');
    assert.deepStrictEqual(rating('Transformer', { name: 'T_160MVA', ...plate160 }), ['220/66 kV', 'YNd11, uk 12 %']);
    assert.deepStrictEqual(rating('Transformer', { name: 'T1 1160 MVA', ...plate160 })[0], '160 MVA');
    assert.deepStrictEqual(rating('Load', { name: 'Chiller 250 kW', p_mw: '0.25', q_mvar: '0.1' }), ['cos φ 0.93']);
    assert.deepStrictEqual(rating('Load', { name: 'Chiller 1250 kW', p_mw: '0.25' }), ['250 kW']);

    // ----- the text follows the data
    N.installNameplates(Graph);
    N.installNameplates(Graph);
    const graph = new Graph();
    const element = (type, data, style = '') => ({ vertex: true, value: node(data), style: `shapeELXXX=${type};${style}`, geometry: {}, children: [] });
    const load = element('Load', { name: 'Pumps <2>', p_mw: '0.1' });
    const plate = N.addNameplate(graph, load, N.below());
    const text = (cell) => graph.getLabel(cell).replace(/<br>/g, ' | ').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
    assert.strictEqual(graph.getLabel(plate), 'Pumps &lt;2&gt;<br><font style="font-size: 75%">100 kW</font>', 'a name is text, not markup');
    assert(N.isNameplate(plate) && !N.isNameplate(load) && !N.isNameplate({ vertex: true, value: 'x' }));
    assert(/connectable=0/.test(plate.style) && /editable=0/.test(plate.style));
    const state = {};
    graph.view.states.set(plate, state);
    graph.view.invalid = [];
    graph.model.setValue(load, node({ name: 'Fans', p_mw: '2', q_mvar: '1' }));
    assert.strictEqual(text(plate), 'Fans | 2 MW, cos φ 0.89');
    assert(graph.view.invalid.includes(plate) && state.invalidStyle, 'and is drawn again');
    assert.strictEqual(plate.value.getAttribute('label'), graph.getLabel(plate), 'other programs find it as the label');
    assert.strictEqual(graph.getLabel({ ...plate, style: plate.style + 'noLabel=1;' }), '', 'a hidden label stays hidden');

    const named = (type, data, place = N.below()) => text(N.addNameplate(graph, element(type, data), place));
    assert.strictEqual(named('Transformer', { name: '-' }), 'Transformer', 'without a name the type');
    assert.strictEqual(named('Bus', { name: 'MV 1', vn_kv: '20' }), 'MV 1  20 kV');
    ['MV 20 kV', 'SS_20kV', '20kV-A', 'Bus 20000 V'].forEach((name) => assert.strictEqual(named('Bus', { name, vn_kv: '20' }), name, 'the name says the voltage'));
    assert.strictEqual(named('Bus', { name: 'TS_1_800V', vn_kv: '0.8' }), 'TS_1_800V');
    assert.strictEqual(named('Bus', { name: 'SS 120 kV', vn_kv: '20' }), 'SS 120 kV  20 kV');
    assert.strictEqual(named('Load', { name: 'Earthing and auxiliary transformer 1a 66/0.4 kV' }), 'Earthing and auxiliary | transformer 1a 66/0.4 kV', 'a long name in lines');
    assert.strictEqual(named('Load', { name: 'Grid transformer 1 290 MVA 400/220 kV' }), 'Grid transformer 1 | 290 MVA 400/220 kV', 'a number stays with its unit');
    assert.strictEqual(named('Load', { name: 'Supermarket_refrigeration_compressors 2' }), 'Supermarket_refrigeration_compressors | 2');
    assert.strictEqual(named('Bus', { name: 'Auxiliary busbar of the offshore substation', vn_kv: '0.4' }), 'Auxiliary busbar of the offshore substation  0.4 kV', 'but not along a busbar');
    assert.strictEqual(named('Bus', { name: 'Auxiliary busbar 1a', vn_kv: '0.4' }, N.left), 'Auxiliary busbar 1a  0.4 kV');
    const bar = (width) => {
        const bus = { ...element('Bus', { name: 'Auxiliary busbar 1a 0.4 kV', vn_kv: '0.4' }), geometry: { width } };
        const cell = N.addNameplate(graph, bus, [0, -0.5, 'align=left;']);
        cell.geometry.clone = () => ({ ...cell.geometry });
        N.nameShortBar(graph, bus);
        return `${cell.geometry.x}/${cell.geometry.y} ${text(cell)}`;
    };
    assert.strictEqual(bar(400), '0/-0.5 Auxiliary busbar 1a 0.4 kV', 'over a long bar');
    assert.strictEqual(bar(120), '0/0.5 Auxiliary busbar 1a | 0.4 kV', 'left of a short one, and there in lines');
    assert.strictEqual(N.busText('MV 1', 20), 'MV 1  20 kV');
    assert.strictEqual(N.busText('MV 1', 0), 'MV 1');

    // ----- level, and away from the element however it is turned
    const run = (place, rotation) => {
        const cell = N.addNameplate(graph, element('Switch', {}, `rotation=${rotation};`), place);
        const { align, verticalAlign, rotation: turn } = graph.getCellStyle(cell);
        return `${align}/${verticalAlign}/${Number(turn) || 0}`;
    };
    assert.strictEqual(run(N.above(), 0), 'center/bottom/0');
    assert.strictEqual(run(N.above(), 90), 'left/middle/0', 'beside an upright switch');
    assert.strictEqual(run(N.above(), 270), 'right/middle/0');
    assert.strictEqual(run(N.above(), 180), 'center/top/0');
    assert.strictEqual(run(N.above(), 40), 'left/bottom/0', 'beside a slanted one');
    assert.strictEqual(run(N.below(), 90), 'right/middle/0');
    assert.strictEqual(run(N.left, 180), 'left/middle/0');
    plate.style += 'rotation=90;';
    assert.strictEqual(Number(graph.getCellStyle(plate).rotation) || 0, 0, 'a name that was turned with its element stays level');

    // ----- labels of older diagrams
    const old = (value, more = {}) => {
        const cell = element('Static Generator', { name: 'PV 1', ...more });
        const label = graph.insertVertex(cell, null, value, 0.5, 1.1, 0, 0, null, true);
        N.renameLabel(graph, cell, 'PV 1', 'PV 2');
        return label.value;
    };
    assert.strictEqual(old('PV 1'), 'PV 2');
    assert.strictEqual(old('Static Generator'), 'PV 2', 'the type gives way to the name');
    assert.strictEqual(old('Roof, 80 kWp'), 'Roof, 80 kWp', 'what somebody wrote stays');
    const own = element('Load', { name: 'A', label: 'A' });
    N.renameLabel(graph, own, 'A', 'B');
    assert.strictEqual(own.value.getAttribute('label'), 'B', 'the label can be in the element itself');
    const bare = element('Load', { name: 'A' });
    N.renameLabel(graph, bare, 'A', 'B');
    assert.strictEqual(bare.children.length, 0, 'an element without a label gets none');

    // ----- View > Element Ratings
    const actions = {};
    let refreshed = 0;
    const ui = { editor: { graph: { refresh: () => { refreshed++; } } }, actions: { get: (k) => actions[k], addAction: (k, run) => (actions[k] = { run, setToggleAction() {}, setSelectedCallback(f) { this.on = f; } }) } };
    N.installRatingsAction(ui);
    assert(actions.elementRatings.on());
    actions.elementRatings.run();
    assert(!actions.elementRatings.on() && storage.electrisimElementRatings === 'off' && refreshed === 1);
    assert.strictEqual(text(plate), 'Fans', 'only the name');
    assert.strictEqual(named('Bus', { name: 'MV 1', vn_kv: '20' }), 'MV 1');
    actions.elementRatings.run();
    assert.strictEqual(text(plate), 'Fans | 2 MW, cos φ 0.89');

    // ----- a label is measured once for every text and font (those that are drawn as SVG: label-sizes.test.js)
    let measured = 0;
    const html = { ownerSVGElement: {}, firstChild: { firstChild: { nodeName: 'foreignObject' } } };
    class Text {
        constructor(cell, value, scale, more) {
            Object.assign(this, { state: { cell }, style: {}, node: html, value, scale, family: 'Arial', size: 12, bounds: new mxRectangle(10, 20, 0, 0), margin: { x: -0.5, y: 0 }, overflow: 'visible', ...more });
            this.updateBoundingBox();
        }
        getTextRotation() { return 0; }
        updateBoundingBox() {
            measured++;
            const [w, h] = [80 * this.scale, 26 * this.scale];
            this.boundingBox = new mxRectangle(this.bounds.x + this.margin.x * w, this.bounds.y + this.margin.y * h, w, h);
        }
    }
    L.installLabelSizes(Text);
    const first = new Text(plate, 'Fans', 1);
    const larger = new Text(plate, 'Fans', 2);
    assert.strictEqual(measured, 1);
    assert.deepStrictEqual({ ...first.boundingBox }, { x: -30, y: 20, width: 80, height: 26 });
    assert.deepStrictEqual({ ...larger.boundingBox }, { x: -70, y: 20, width: 160, height: 52 }, 'at any zoom');
    [new Text(plate, 'Fans 2', 1), new Text(plate, 'Fans', 1, { size: 20 }), new Text({ vertex: true, value: 'x', style: '' }, 'Fans', 1), new Text(plate, 'Fans', 1, { wrap: true })].forEach((t) => assert(t.boundingBox));
    assert.strictEqual(measured, 5, 'another text, another font, other labels and wrapped ones are measured');
    console.log('nameplates: ok');
})().catch((e) => {
    console.error(e);
    process.exit(1);
});
