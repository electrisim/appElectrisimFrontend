/**
 * Offshore Wind Farm Design: the result as tables, for the results page and for the Excel report.
 * No DOM access; checked by scripts/owf-design.test.js.
 */
import { loadRows } from './loadProfile.js?v=4101333f79';
import { XlsxWorkbook } from '../utils/xlsxWriter.js?v=ef7f379497';
import { levelTable, pointTable, reported } from './furtherStudies.js?v=e587824ca9';

export const STATUS = { pass: 'Met', review: 'Check', fail: 'Not met' };

export const CHECK_NAMES = {
    pq: 'P-Q capability', uq: 'U-Q capability', load_flow: 'Load flow', ampacity: 'Cable and transformer loading', short_circuit: 'Short circuit',
    control: 'Plant control', energisation: 'Energising an export circuit', rvc: 'Rapid voltage change', grid_strength: 'Grid strength', stability: 'Fault ride-through', harmonics: 'Harmonics',
    dc_link: 'HVDC link', availability: 'Reliability of the export system'
};
/** The cables of the export system in the results of the P-Q and U-Q studies. */
export const CURRENT_PLACES = { land: 'on land', landfall: 'at the landfall', sea: 'at sea', grid: 'from the onshore substation to the grid' };
export const COST_NAMES = {
    array_cables: 'Array cables', submarine_cables: 'Submarine export cables', landfall: 'Landfalls', land_cables: 'Land export cables', land_line: 'Overhead lines of the export circuits', grid_line: 'Overhead line to the grid',
    grid_cables: 'Grid connection cables', offshore_transformers: 'Offshore transformers', onshore_transformers: 'Onshore transformers',
    shunt_reactors: 'Shunt reactors', statcoms: 'STATCOMs', harmonic_filter: 'Harmonic filter', filter_reactor: 'Shunt reactor of the filter', switchgear: 'Switchgear',
    converters_offshore: 'HVDC converters at sea', converters_onshore: 'HVDC converters on land', auxiliary_transformers: 'Earthing and auxiliary transformers', interlinks: 'Interlinks', offshore_platforms: 'Offshore platforms', onshore_substation: 'Onshore substation'
};
export const LOSS_NAMES = {
    wt: 'Turbines', trafo_wt: 'Turbine transformers', array: 'Array cables', trafo_off: 'Offshore transformers', sea: 'Submarine cables',
    landfall: 'Landfalls', land: 'Land cables or overhead lines', trafo_on: 'Onshore transformers', grid: 'Grid connection',
    converter_off: 'HVDC converters at sea', converter_on: 'HVDC converters on land', shunts: 'Shunt reactors and filter', statcoms: 'STATCOMs', aux: 'Auxiliary transformers', auxiliary: 'Auxiliary supply offshore'
};
/** Course of the voltage while a transformer is energised, for timeChart(): the case with the largest dip. */
export function inrushChart(rvc) {
    if (!rvc?.curves?.length) return null;
    const worst = (c) => Math.min(...c.uncontrolled_pct);
    const c = rvc.curves.reduce((a, b) => (worst(b) < worst(a) ? b : a));
    const { dip, steady } = rvc.limits;
    const allowed = (t) => -Math.max(steady, (dip.find(([until]) => t <= until + 1e-9) || [0, steady])[1]);
    return {
        title: `Voltage change at the connection point: ${c.name[0].toLowerCase()}${c.name.slice(1)}`, time: c.t, xLabel: 'Time (s)', yLabel: 'Change (%)', digits: 2, xDigits: 2,
        series: [{ name: 'Controlled switching', values: c.controlled_pct }, { name: 'Without controlled switching', values: c.uncontrolled_pct }, { name: 'Permitted dip', values: c.t.map(allowed) }]
    };
}

/** Parts of the lifetime cost, in the order of the chart. */
/** The investment in thousand EUR: the electrical system, and the platforms at sea that carry its substations. */
export function investment(result) {
    const platforms = result.capex.offshore_platforms || 0;
    return { system: result.capex_total - platforms, platforms };
}
export const COVERS = 'The investment covers the electrical system: array, export and grid cables with their laying, landfall, transformers, reactors, STATCOMs, filter, switchgear and the onshore substation. ' +
    'It does not cover the wind turbines and their foundations, nor the offshore substation platforms with their foundations. The platforms are listed separately, because the comparison of the options and the lifetime cost need them.';
export const LCC_PARTS = [['capex', 'Investment with platforms'], ['pv_losses', 'Losses'], ['pv_ens', 'Energy not exported'], ['pv_opex', 'Operation and maintenance']];

const MATERIAL = { copper: 'copper', aluminium: 'aluminium', overhead: 'aluminium with steel core' };
/** Name of a cable on land, or of the overhead line in its place. */
const onLand = (c) => (c.material === 'overhead' ? `Overhead line ${c.name.replace('overhead line ', '')}` : `Land cable ${c.name}`);
const g = (v) => String(Number(Number(v).toPrecision(6)));
const sum = (list, f) => list.reduce((a, b) => a + (f(b) || 0), 0);

export const optionName = (a) => (a.technology === 'hvdc' ? `HVDC ${a.links} × ±${g(a.dc_kv)} kV, ${g(a.array_kv)} kV array, ${a.stations} platform${a.stations > 1 ? 's' : ''}` : `${g(a.circuits)} × ${g(a.export_kv)} kV, ${g(a.array_kv)} kV array, ${a.stations} substation${a.stations > 1 ? 's' : ''}`);

/** The equipment of a design with HVDC, after the array cables and the turbine transformers. */
function hvdcRows(result, rows, { trafo }) {
    const d = result.design;
    const h = d.hvdc;
    const n = d.n_circuits;
    const first = d.circuits.filter((c) => c.pole === 1);
    const pole = h.poles > 1 ? 'one per pole' : 'one per link';
    rows.push(['Converter platform', 'Platform with converter station', String(d.stations), `${g(result.summary.installed_mw / d.stations)} MW each`, `the array cables end here at ${g(d.array_kv)} kV`]);
    rows.push(['Converter platform', 'Converter transformer', String(n * d.transformers_per_circuit), `${g(d.trafo_off.sn_mva)} MVA ${g(d.trafo_off.vn_hv_kv)}/${g(d.trafo_off.vn_lv_kv)} kV`, trafo(d.trafo_off)]);
    rows.push(['Converter platform', 'HVDC converter', String(n), `${Math.round(h.converter_mw)} MW`, `modular multilevel converter, ${pole}; forms the grid of the wind farm`]);
    if (d.aux) {
        const t = d.aux.trafo;
        rows.push(['Converter platform', 'Earthing and auxiliary transformer', String(n * d.transformers_per_circuit), `${g(t.sn_mva)} MVA ${g(t.vn_hv_kv)}/${g(t.vn_lv_kv)} kV`, `${t.connection}, ${g(t.earth_fault_ka)} kA earth-fault current`]);
    }
    if (d.busbars) rows.push(['Converter platform', `Busbars ${g(d.array_kv)} kV`, String(n * d.transformers_per_circuit), d.busbars.offshore === 'double' ? 'double busbar' : 'single busbar', 'one section per transformer']);
    [['sea', 'Submarine'], ['landfall', 'Landfall'], ['land', 'Land']].filter(([k]) => d.cables[k]).forEach(([k, name]) => {
        const c = d.cables[k];
        const length = sum(first, (x) => x[`${k}_km`]);
        rows.push(['HVDC link', `${name} cable ${c.name}`, `${h.links} × ${h.cables}`, `${MATERIAL[c.material]}, ${g(c.area_mm2)} mm², ${Math.round(1000 * c.max_i_ka)} A continuously`, `${(h.cables * length).toFixed(1)} km of cable in total`]);
        if (h.returns) rows.push(['HVDC link', `${name} cable, metallic return`, `${h.links} × ${h.returns}`, 'no current in normal operation', `${(h.returns * length).toFixed(1)} km in total`]);
    });
    rows.push(['Onshore substation', 'HVDC converter', String(n), `${g(h.converter_mva)} MVA`, `modular multilevel converter with DC chopper, ${pole}; gives the reactive power at the connection point`]);
    rows.push(['Onshore substation', 'Converter transformer', String(n), `${g(d.trafo_on.sn_mva)} MVA ${g(d.trafo_on.vn_hv_kv)}/${g(d.trafo_on.vn_lv_kv)} kV`, trafo(d.trafo_on)]);
    if (d.busbars) rows.push(['Onshore substation', `Busbars ${g(result.summary.grid_kv)} kV`, '1', d.busbars.onshore === 'double' ? 'double busbar' : 'single busbar', d.busbars.onshore === 'double' ? 'with bus coupler' : '']);
    if (d.filter_mvar) rows.push(['Onshore substation', 'Harmonic filter', '1', `${g(d.filter_mvar)} Mvar`, result.checks.harmonics?.filter?.summary || '']);
    if (d.filter_reactor_mvar) rows.push(['Onshore substation', 'Shunt reactor of the harmonic filter', '1', `${g(d.filter_reactor_mvar)} Mvar ${g(result.summary.grid_kv)} kV`, 'takes up the reactive power of the filter, switched together with it']);
    if (d.cables.grid && d.grid_km) rows.push(['Grid connection', onLand(d.cables.grid), String(d.n_grid), `${MATERIAL[d.cables.grid.material]}, ${g(d.cables.grid.area_mm2)} mm², ${Math.round(1000 * d.cables.grid.max_i_ka)} A in this installation`, `${(d.n_grid * d.grid_km).toFixed(1)} km in total`]);
    return rows;
}

/** AC against HVDC over the length at sea, for timeChart(). */
export function technologyChart(t) {
    const points = (t?.curve || []).filter((p) => p.ac !== null && p.hvdc !== null);
    if (points.length < 2) return null;
    return { title: 'Lifetime cost of AC and HVDC over the length of the submarine cable', time: points.map((p) => p.km), xLabel: 'Length at sea (km)', yLabel: 'Lifetime cost (M€)', digits: 0, xDigits: 0,
        series: [{ name: 'AC', values: points.map((p) => p.ac / 1000) }, { name: 'HVDC', values: points.map((p) => p.hvdc / 1000) }] };
}

const busbarText = (kind) => ({ double: 'double busbar', block: 'one single busbar per export circuit' }[kind] || 'single busbar');

/** Rows for the busbars at the export voltage, offshore and onshore. */
function exportBusbars(d, place) {
    const kind = d.busbars?.[`${place}_export`];
    if (!kind) return [];
    const stations = place === 'offshore' ? d.stations : 1;
    return [[`${place === 'offshore' ? 'Offshore' : 'Onshore'} substation`, `Busbars ${g(d.export_kv)} kV`, String(kind === 'block' ? d.n_circuits : stations), busbarText(kind),
        kind === 'block' ? 'the circuits are not connected here' : `all export circuits of the substation are connected${kind === 'double' ? ', with bus coupler' : ''}`]];
}

/** The equipment of the design: [group, equipment, number, rating, data]. */
export function equipmentRows(result) {
    const d = result.design;
    const n = d.n_circuits;
    const rows = [];
    const trafo = (t) => `vk ${g(t.vk_percent)} %, ${t.vector_group}, taps ±${t.tap_range} × ${g(t.tap_step_percent)} %, no-load losses ${Math.round(t.pfe_kw)} kW`;
    const cable = (c) => `${MATERIAL[c.material]}, ${g(c.area_mm2)} mm², ${Math.round(1000 * c.max_i_ka)} A in this installation` +
        (c.steady_i_ka && c.steady_i_ka !== c.max_i_ka ? ` (${Math.round(1000 * c.steady_i_ka)} A continuously)` : '') + (c.armour ? `, ${c.armour === 'steel' ? 'galvanised' : 'stainless'} steel armour` : '') + (c.ducts > 1 ? ', single-core cables, each in its own duct' : '');
    const km = (list, key) => `${sum(list, (c) => c[key]).toFixed(1)} km in total`;
    result.layout.cable_totals.forEach((c) => rows.push(['Wind farm', `Array cable ${c.name}`, `${c.length_km.toFixed(1)} km`, cable(d.array_cables[c.cable]),
        `${c.sections} sections`]));
    rows.push(['Wind farm', 'Turbine transformer', String(result.summary.turbines), `${g(d.trafo_wt.sn_mva)} MVA ${g(d.trafo_wt.vn_hv_kv)}/${g(d.trafo_wt.vn_lv_kv)} kV`, trafo(d.trafo_wt)]);
    if (d.hvdc) return hvdcRows(result, rows, { trafo, km });
    rows.push(['Offshore substation', 'Platform', String(d.stations), `${g(result.summary.installed_mw / d.stations)} MW each`, `${d.circuits_per_station} export circuit(s) each`]);
    rows.push(['Offshore substation', 'Transformer', String(n * d.transformers_per_circuit), `${g(d.trafo_off.sn_mva)} MVA ${g(d.trafo_off.vn_hv_kv)}/${g(d.trafo_off.vn_lv_kv)} kV`, trafo(d.trafo_off)]);
    if (d.aux) {
        const t = d.aux.trafo;
        rows.push(['Offshore substation', 'Earthing and auxiliary transformer', String(n * d.transformers_per_circuit), `${g(t.sn_mva)} MVA ${g(t.vn_hv_kv)}/${g(t.vn_lv_kv)} kV`,
            `${t.connection}, ${g(t.earth_fault_ka)} kA earth-fault current, for ${g(d.aux.load_mw)} MW of auxiliaries per substation`]);
    }
    if (d.busbars) rows.push(['Offshore substation', `Busbars ${g(d.array_kv)} kV`, String(n * d.transformers_per_circuit), d.busbars.offshore === 'double' ? 'double busbar' : 'single busbar', d.busbars.offshore === 'double' ? 'with bus coupler, one section per transformer' : 'one section per transformer']);
    rows.push(...exportBusbars(d, 'offshore'));
    const link = result.interlink?.rows.find((r) => r.kind === result.interlink.chosen);
    if (link) rows.push(['Offshore substation', `Interlink cable ${link.cable}`, String(link.parallel), `${Math.round(link.transfer_mw)} MW`, `${result.interlink.links.map((p) => `${p.km.toFixed(1)} km`).join(', ')}, open in normal operation`]);
    if (d.reactor_off_mvar) rows.push(['Offshore substation', 'Shunt reactor', String(n), `${g(d.reactor_off_mvar)} Mvar ${g(d.export_kv)} kV`, 'one per export circuit']);
    rows.push(['Export', `Submarine cable ${d.cables.sea.name}`, String(n), cable(d.cables.sea), km(d.circuits, 'sea_km')]);
    if (d.cables.landfall) rows.push(['Export', `Landfall cable ${d.cables.landfall.name}`, String(n), cable(d.cables.landfall), km(d.circuits, 'landfall_km')]);
    if (d.cables.land) rows.push(['Export', onLand(d.cables.land), String(n), cable(d.cables.land), km(d.circuits, 'land_km')]);
    if (d.trafo_on) rows.push(['Onshore substation', 'Transformer', String(n), `${g(d.trafo_on.sn_mva)} MVA ${g(d.trafo_on.vn_hv_kv)}/${g(d.trafo_on.vn_lv_kv)} kV`, trafo(d.trafo_on)]);
    else rows.push(['Onshore substation', 'Transformer', '0', 'none', 'the export voltage is the grid voltage']);
    if (d.busbars) rows.push(['Onshore substation', `Busbars ${g(result.summary.grid_kv)} kV`, '1', d.busbars.onshore === 'double' ? 'double busbar' : 'single busbar', d.busbars.onshore === 'double' ? 'with bus coupler' : '']);
    rows.push(...exportBusbars(d, 'onshore'));
    if (d.reactor_on_mvar) {
        rows.push(['Onshore substation', 'Shunt reactor', String(n), `${g(d.reactor_on_mvar)} Mvar ${g(d.export_kv)} kV`,
            `all reactors take up ${Math.round(d.compensation_pct)} % of the cable charging${d.filter_mvar && !d.filter_reactor_mvar ? ' and the filter' : ''}`]);
    }
    rows.push(d.statcom_mvar ? ['Onshore substation', 'STATCOM', String(n), `±${g(d.statcom_mvar)} Mvar`,
        `with up to ${Math.round(d.q_share_pct)} % of the turbines' reactive power`]
        : ['Onshore substation', 'STATCOM', '0', 'not needed', `the turbines give up to ${Math.round(d.q_share_pct)} % of their reactive power`]);
    const filter = result.checks.harmonics?.filter;
    if (d.filter_mvar) rows.push(['Onshore substation', 'Harmonic filter', '1', `${g(d.filter_mvar)} Mvar`, filter?.summary || '']);
    if (d.filter_reactor_mvar) rows.push(['Onshore substation', 'Shunt reactor of the harmonic filter', '1', `${g(d.filter_reactor_mvar)} Mvar ${g(result.summary.grid_kv)} kV`, 'takes up the reactive power of the filter, switched together with it']);
    if (d.cables.grid && d.grid_km) rows.push(['Grid connection', onLand(d.cables.grid), String(d.n_grid), cable(d.cables.grid), `${(d.n_grid * d.grid_km).toFixed(1)} km in total`]);
    return rows;
}

/** All tables of the result: key -> { title, head, rows, digits: decimals per column (null = text) }. */
export function resultTables(result) {
    const c = result.checks;
    const t = {};
    const add = (key, title, head, rows, digits) => { if (rows && rows.length) t[key] = { title, head, rows, digits }; };
    add('equipment', 'Equipment', ['Place', 'Equipment', 'Number', 'Rating', 'Data'], equipmentRows(result), [null, null, null, null, null]);
    add('options', 'Options compared', ['Option', 'Submarine cable', 'Landfall cable', 'Land cable', 'Transformers offshore', 'Loading %', 'STATCOM Mvar', 'Reactors Mvar',
        'Investment with platforms M€', 'Losses M€', 'Not exported M€', 'O&M M€', 'Lifetime cost M€', 'Remarks'],
    result.alternatives.map((a) => [optionName(a) + (a.own ? ' (your version)' : a.chosen ? ' (chosen)' : ''), a.sea, a.landfall || '–', a.land || '–', a.transformers, a.loading_pct, a.sized ? a.statcom_mvar : null,
        a.sized ? a.reactors_mvar : null, a.capex / 1000, a.pv_losses / 1000, a.pv_ens / 1000, a.pv_opex / 1000, a.lcc / 1000,
        [...(a.sized ? [] : ['not sized in detail']), ...(a.notes || [])].join(' ')]),
    [null, null, null, null, null, 1, 0, 0, 1, 1, 1, 1, 1, null]);
    add('technology', 'AC and HVDC compared, before the harmonic filter', ['Technology', 'Investment with platforms M€', 'Losses M€', 'Not exported M€', 'O&M M€', 'Lifetime cost M€', 'Losses GWh per year', 'Not exported GWh per year', 'Lost with one outage MW'],
        (result.technology?.rows || []).map((r) => [r.name, r.capex_total / 1000, r.pv_losses / 1000, r.pv_ens / 1000, r.pv_opex / 1000, r.lcc / 1000, r.losses_mwh / 1000, r.ens_mwh / 1000, r.outage_mw]), [null, 1, 1, 1, 1, 1, 0, 1, 0]);
    add('rejected', 'Options that are not possible', ['Reason', 'Options'], Object.entries(result.rejected || {}), [null, 0]);
    const engines = Object.values(c).some((x) => x?.engine);            // a result of an earlier version does not say what calculated it
    add('checks', 'Checks', ['Check', 'Result', 'Finding', ...(engines ? ['Calculated with'] : [])],
        Object.keys(CHECK_NAMES).filter((k) => c[k]).map((k) => [CHECK_NAMES[k], STATUS[c[k].status] || c[k].status, c[k].text, ...(engines ? [c[k].engine || '–'] : [])]), [null, null, null, null]);
    const own = result.design.turbine_q_table || [];
    if (own.length > 1) {
        add('turbine_q', 'Reactive power from the wind turbines: what each share would mean', ['Share of their capability', 'Shunt reactors Mvar', 'STATCOMs Mvar', 'Submarine cable', 'Highest loading %', 'Investment M€', 'Lifetime cost M€'],
            own.map((r) => [`${g(r.share_pct)} %${Math.abs(r.share_pct - result.design.q_share_pct) < 0.5 ? ' (chosen)' : r.fits ? '' : ', does not fit'}`, r.reactors_mvar, r.statcom_mvar, r.cable, r.loading_pct, r.capex / 1000, r.lcc / 1000]), [null, 0, 0, null, 0, 1, 1]);
    }
    const flows = (result.energy.levels || []).filter((r) => Number.isFinite(r.q_turbines_mvar));
    if (!result.design.hvdc && flows.length) {
        add('reactive_levels', 'Normal operation without reactive power at the connection point', ['Output of the wind farm %', 'Wind turbines Mvar', 'STATCOMs Mvar'], flows.map((r) => [100 * r.output, r.q_turbines_mvar, r.q_statcoms_mvar]), [0, 1, 1]);
    }
    add('circuits', 'Number of export cables', ['Export voltage kV', 'Offshore substations', 'Power of a substation MW', 'One cable carries MW', 'Same at continuous load MW', 'Limited by',
        'Cables needed', 'Cables calculated', 'Loading in the load flow, cables: %'],
    (result.circuits || []).map((r) => [r.kv, r.stations, r.station_mw, Math.min(r.capacity_mw, r.max_circuit_mw), Math.min(r.steady_mw, r.max_circuit_mw),
        r.capacity_mw > r.max_circuit_mw ? `the ${g(r.max_circuit_mw)} MW taken as the most for one cable` : `${r.limit}, ${r.cable}`,
        r.needed ?? 'more than 8 per substation', r.compare.map((k) => k * r.stations).join(', ') + (r.given ? ' (entered)' : ''),
        r.load_flow.map((x) => `${x.circuits}: ${x.loading_pct.toFixed(0)}`).join(', ') || '–']), [0, 0, 0, 0, 0, null, 0, null, null]);
    const conductors = (result.conductors || []).flatMap((p) => p.rows.map((r) => [p.name, MATERIAL[r.material], r.cable, r.cost / 1000,
        [r.chosen ? 'cheaper over the lifetime' : '', p.final && p.final_material === r.material ? (p.final === r.cable ? 'in the design' : `in the design as ${p.final}`) : !p.final && r.chosen ? 'in the design' : ''].filter(Boolean).join(', ') || '–']));
    add('conductors', 'Copper or aluminium', ['Cable', 'Conductor', 'Section that carries the current', 'Lifetime cost above the cheaper one M€', 'Remarks'], conductors, [null, null, null, 1, null]);
    add('ampacity', 'Cable ratings and loading at the worst corner of the reactive power requirement', ['Place', 'Cable', 'Depth m', 'Soil K·m/W', 'Soil °C', 'Continuous rating A',
        'Rating with the load over time A', 'Current A', 'Loading %', 'Conductor °C', 'Length km'],
    (c.ampacity?.rows || []).map((r) => [r.where, r.cable, r.depth_m ?? null, r.rho ?? null, r.ambient_c ?? null, r.steady_a ?? null, r.rating_a, r.current_a, r.loading_pct, r.conductor_c ?? null, r.km]),
    [null, null, 1, 2, 0, 0, 0, 0, 1, 0, 1]);
    add('cable_load', `Load of the cables over time: ${result.cable_load}`, ['Load', 'Part', 'Load pu of full wind power', 'Duration h'], loadRows(result.cable_load_profile?.events || []), [null, null, 3, 1]);
    const loads = result.cable_loading;
    add('cable_loading', 'Current of every cable against its max_i_ka', ['Cable', 'From', 'To', 'Length km', 'max_i_ka kA', 'Current at full power kA', 'Loading at full power %', 'Highest current, grid code kA', 'Highest loading, grid code %'],
        (loads?.rows || []).map((r) => [r.label, r.from, r.to, r.km, r.max_i_ka, r.i_ka, r.loading_pct, r.worst_i_ka, r.worst_pct]), [null, null, null, 2, 3, 3, 1, 3, 1]);
    if (loads) {
        add('cable_levels', 'Loading of every cable at the output of the wind farm, % of max_i_ka', ['Cable', ...loads.output.map((x) => `${Math.round(100 * x)} %`)], loads.rows.map((r) => [r.label, ...r.levels_pct]), [null, ...loads.output.map(() => 1)]);
    }
    add('interlinks', 'Interlink between the offshore substations', ['Interlink', 'Voltage kV', 'Cables', 'Transfer MW', 'Voltage drop %', 'Charging Mvar', 'Investment M€', 'Cost with operation M€', 'Energy saved GWh per year', 'Its value M€', 'Benefit M€', 'Remarks'],
        (result.interlink?.rows || []).map((r) => (r.reason ? [r.kind === 'array' ? 'Array voltage' : 'Export voltage', r.kv, '–', ...Array(8).fill(null), `Not possible: ${r.reason}`]
            : [r.kind === 'array' ? 'Array voltage' : 'Export voltage', r.kv, `${r.parallel} × ${r.cable}`, r.transfer_mw, r.drop_pct, r.charging_mvar, r.capex / 1000, r.pv_cost / 1000, r.saved_mwh / 1000, r.pv_saved / 1000, r.net / 1000,
                [r.kind === result.interlink.better ? 'better one' : '', r.kind === result.interlink.chosen ? 'in the design' : ''].filter(Boolean).join(', ') || '–'])),
        [null, 0, null, 0, 1, 1, 1, 1, 1, 1, 1, null]);
    const rel = c.availability;
    add('availability', 'Reliability of the export system', ['Quantity', 'Result', 'Limit', 'Unit'], rel?.criterion1 ? [
        ['Design availability', rel.availability_pct, rel.criterion1.limit, '%'], ['Without the export cable failures', rel.partial_pct, rel.criterion2.limit, '%'],
        ['Yearly energy that can be exported', rel.energy_pct, null, '%'], [`Largest loss after one outage: ${rel.largest_loss.worst_case}`, rel.largest_loss.worst_mw, rel.largest_loss.limit_mw, 'MW']
    ] : [], [null, 2, 2, null]);
    add('availability_devices', 'Devices that cost most availability', ['Device', 'Number or km', 'Failures per year', 'Repair days', 'Share of the export lost', 'Unavailability %'],
        (rel?.devices || []).map((r) => [r.device, r.count, r.fr, r.mttr, r.cdf, r.fcu]), [null, 1, 4, 1, 2, 3]);
    add('short_circuit', 'Short-circuit currents, maximum case', ['Place', 'kV', "Ik'' 3-phase kA", "Ik'' 1-phase kA", 'ip kA', 'Ith kA', 'Breaking capacity kA'],
        (c.short_circuit?.rows || []).map((r) => [r.where, r.kv, r.ik3_ka, r.ik1_ka, r.ip_ka, r.ith_ka, r.breaker_ka]), [null, 1, 2, 2, 2, 2, 1]);
    const v = c.rvc;
    add('rvc', `Rapid voltage changes at the connection point, minimum short-circuit power${v?.limits ? `; limits: ${v.limits.name}, steady state ${g(v.limits.steady)} %` : ''}`,
        ['Event', 'Kind', 'Largest change %', 'Limit at that time %', 'Used of the limit %', 'Change at the end %', 'Reactive power Mvar', 'Result', 'Remarks'],
        (v?.rows || []).map((r) => [r.event, r.kind === 'switching' ? 'switching' : 'outage', r.max_pct, r.limit_pct, 100 * r.used, r.steady_pct, r.delta_q_mvar ?? null, STATUS[r.status],
            r.method !== 'inrush' ? 'load flow before and after' : `inrush current; ${r.controlled ? `with controlled switching, without it ${r.uncontrolled_pct.toFixed(1)} %` : 'without controlled switching'}`]),
        [null, null, 2, 1, 0, 2, 0, null, null]);
    const curve = (k, x, name, factor = 1) => {
        const [a, b] = [c[k]?.curve, c[k]?.requirement];
        if (!a || !b) return;
        const at = (list, v) => list.findIndex((q) => Math.abs(q - v) < 1e-6);
        add(k, `${CHECK_NAMES[k]} at the connection point`, [name, 'Required Q min Mvar', 'Required Q max Mvar', 'Available Q min Mvar', 'Available Q max Mvar'],
            b[x].map((v, i) => {
                const j = k === 'uq' ? at(a.u_pu, v) : i;
                return [v * factor, b.q_min_mvar[i], b.q_max_mvar[i], (k === 'uq' ? a.q_min_mvar : [])[j] ?? null, (k === 'uq' ? a.q_max_mvar : [])[j] ?? null];
            }), [k === 'uq' ? 3 : 1, 1, 1, 1, 1]);
    };
    curve('pq', 'p_mw', 'P MW');
    curve('uq', 'u_pu', 'U pu');
    if (t.pq) {
        // the capability is calculated at its own powers: straight lines between them
        const { curve: a } = c.pq;
        const between = (xs, ys, x) => {
            const pts = xs.map((v, i) => [v, ys[i]]).sort((p, q) => p[0] - q[0]);
            const i = pts.findIndex((p) => p[0] >= x - 1e-6);
            if (i < 0) return pts[pts.length - 1]?.[1] ?? null;
            if (!i || Math.abs(pts[i][0] - x) < 1e-6) return pts[i][1];
            const [p, q] = [pts[i - 1], pts[i]];
            return p[1] + (q[1] - p[1]) * (x - p[0]) / (q[0] - p[0]);
        };
        t.pq.rows.forEach((r) => { r[3] = between(a.p_min_mw, a.q_min_mvar, r[0]); r[4] = between(a.p_max_mw, a.q_max_mvar, r[0]); });
    }
    const top = (k, place) => c[k]?.currents?.highest[place];
    const corner = (place) => (loads?.rows || []).filter((r) => r.name?.startsWith(`owf_${place}_`)).reduce((a, r) => (!a || r.worst_i_ka > a.worst_i_ka ? r : a), null);
    add('currents', 'Highest current of the export cables in the load flows', ['Cable', 'Type', 'It may carry A', 'Corners of the grid code A', 'Loading %', 'P-Q study A', 'Loading %', 'at', 'U-Q study A', 'Loading %', 'at'],
        Object.keys(CURRENT_PLACES).filter((p) => top('pq', p) || top('uq', p)).map((p) => {
            const [a, b, k] = [top('pq', p), top('uq', p), corner(p)];
            const where = (x, u) => (x ? `${u ? `${g(x.u_pu)} pu, ` : ''}${Math.round(x.p_mw)} MW, ${Math.round(x.q_mvar)} Mvar`.replace('-', '−') : '–');
            return [CURRENT_PLACES[p].replace(/^./, (x) => x.toUpperCase()), (a || b).cable, 1000 * (a || b).max_i_ka, k ? 1000 * k.worst_i_ka : null, k ? k.worst_pct : null, a ? 1000 * a.i_ka : null, a ? a.loading_pct : null, where(a, false), b ? 1000 * b.i_ka : null, b ? b.loading_pct : null, where(b, true)];
        }), [null, null, 0, 0, 1, 0, 1, null, 0, 1, null]);
    const ctl = c.control;
    add('controllers', 'Controllers in the network diagram', ['Controller', 'What it does'], (ctl?.controllers || []).map((r) => [r.name, r.text]), [null, null]);
    add('control', 'Load flows of the full network with the controllers', ['Output %', 'Grid voltage pu', 'Active power MW', 'Reactive power Mvar', 'Target Mvar', 'STATCOMs Mvar', 'Turbines Mvar', 'Lowest voltage pu', 'Highest voltage pu', 'Remarks'],
        (ctl?.rows || []).map((r) => (r.error ? [100 * r.output, r.u_pu, ...Array(7).fill(null), 'no load flow solution'] : [100 * r.output, r.u_pu, r.p_mw, r.q_mvar, r.target_mvar, r.statcom_mvar, r.turbines_mvar, r.vm_min, r.vm_max,
            r.at_limit ? 'STATCOMs at their rating' : r.turbines_at_limit ? 'turbines at their limits' : r.met ? '' : 'target not reached'])), [0, 2, 1, 1, 1, 1, 1, 3, 3, null]);
    const filtered = !!c.harmonics?.filter;
    add('harmonic_data', 'Data of the harmonic study', ['What', 'Used'], c.harmonics?.data || [], [null, null]);
    const room = (c.harmonics?.orders || []).some((r) => Number.isFinite(r.background_max_pct));
    add('harmonics', 'Harmonic voltages at the connection point', ['Order', 'Farm %', 'Farm limit %', 'Background alone %', 'Amplified by the network, times', 'Farm and background %', 'Planning level %',
        ...(room ? ['Background that would need no filter, up to %'] : []), ...(filtered ? ['Farm with filter %', 'Farm and background with filter %'] : [])],
    (c.harmonics?.orders || []).map((r) => [r.order, r.owf_pct, r.limit_pct, r.background_pct ?? null, r.k_max ?? null, r.combined_pct, r.planning_pct, ...(room ? [r.background_max_pct] : []), ...(filtered ? [r.filter_owf_pct, r.filter_combined_pct] : [])]),
    [0, 3, 3, 3, 2, 3, 3, ...(room ? [3] : []), 3, 3]);
    const losses = Object.entries(result.energy.losses_mwh).filter(([, v]) => v > 0);
    add('losses', 'Energy losses per year', ['Part', 'Losses MWh', 'Share of the generation %'],
        [...losses.map(([k, v]) => [LOSS_NAMES[k] || k, v, 100 * v / result.energy.gross_mwh]), ['Total', result.energy.losses_total_mwh, result.energy.losses_pct]], [null, 0, 3]);
    const cost = investment(result);
    add('capex', 'Investment in the electrical system', ['Part', 'M€', 'Share %'],
        [...Object.entries(result.capex).filter(([k, v]) => v > 0 && k !== 'offshore_platforms').map(([k, v]) => [COST_NAMES[k] || k, v / 1000, 100 * v / cost.system]), ['Total', cost.system / 1000, 100],
            ...(cost.platforms ? [['Not included: offshore platforms with their foundations', cost.platforms / 1000, null]] : [])], [null, 1, 1]);
    const e = result.economics;
    add('economics', `Lifetime cost, ${g(e.years)} years, present value`, ['Part', 'M€'], [['Investment, electrical system', cost.system / 1000], ...(cost.platforms ? [['Offshore platforms', cost.platforms / 1000]] : []), ['Losses', e.pv_losses / 1000], ['Energy not exported', e.pv_ens / 1000],
        ['Operation and maintenance', e.pv_opex / 1000], ['Total', e.lcc / 1000]], [null, 1]);
    add('strings', 'Array cable strings', ['String', 'Substation', 'Turbines', 'MW', 'Length km', 'Highest loading %'], result.layout.strings.map((s) => [s.string,
        (result.layout.stations.find((x) => x.id === s.substation) || {}).name || s.substation, s.n, s.mw, s.length_km, s.max_loading_pct]), [0, null, 0, 1, 2, 1]);
    add('quantities', 'Quantities', ['Group', 'Item', 'Quantity', 'Unit'], result.quantities, [null, null, 'auto', null]);
    return t;
}

const SHEETS = [
    ['Equipment', ['equipment', 'quantities']], ['Options', ['options', 'technology', 'rejected']], ['Checks', ['checks', 'pq', 'uq', 'currents']], ['Reactive power', ['turbine_q', 'reactive_levels']], ['Plant control', ['controllers', 'control']],
    ['Circuits and cables', ['circuits', 'conductors', 'cable_load', 'ampacity', 'interlinks']], ['Cable loading', ['cable_loading']], ['Loading over output', ['cable_levels']], ['Short circuit', ['short_circuit']], ['Rapid voltage change', ['rvc']], ['Reliability', ['availability', 'availability_devices']], ['Harmonics', ['harmonic_data', 'harmonics']], ['Losses and cost', ['losses', 'capex', 'economics']], ['Strings', ['strings']]
];

/** Excel report: a summary, the tables, the input data and the assumptions. `inputs`: [[step, field, value, unit]]. */
export function buildDesignWorkbook(result, inputs = [], date = new Date(), station = null) {
    const book = new XlsxWorkbook({ title: 'Offshore wind farm design', creator: 'Electrisim' });
    const tables = resultTables(result);
    const s = result.summary;
    const [title, h2, head, text, wrap] = [{ font: { bold: true, size: 15 } }, { font: { bold: true, size: 12 } }, { font: { bold: true, color: 'FFFFFF' }, fill: '1565C0', border: 'thin', wrap: true, valign: 'top' },
        { border: 'thin', valign: 'top' }, { border: 'thin', wrap: true, valign: 'top' }];
    const table = (sheet, row, tab) => {
        sheet.set(row, 1, tab.title, h2);
        tab.head.forEach((h, i) => sheet.set(row + 1, i + 1, h, head));
        tab.rows.forEach((r, k) => r.forEach((v, i) => {
            const d = tab.digits[i];
            const number = typeof v === 'number' && Number.isFinite(v);
            sheet.set(row + 2 + k, i + 1, v === undefined ? null : v, number ? { ...text, numFmt: d === 'auto' ? 'General' : d ? `#,##0.${'0'.repeat(d)}` : '#,##0' } : wrap);
        }));
        return row + tab.rows.length + 4;
    };
    const first = book.sheet('Summary');
    first.width(1, 34);
    first.width(2, 90);
    first.set(1, 1, 'Offshore wind farm design', title);
    const facts = [['Date', date.toISOString().slice(0, 10)], ['Installed power', `${g(s.installed_mw)} MW, ${s.turbines} turbines`], ['Grid voltage', `${g(s.grid_kv)} kV`],
        ['Grid code', s.code], ['Result', s.status === 'pass' ? 'All checks are met.' : [
            s.failed.length ? `Not met: ${s.failed.map((k) => CHECK_NAMES[k] || k).join(', ')}.` : '',
            s.review.length ? `To check: ${s.review.map((k) => CHECK_NAMES[k] || k).join(', ')}.` : ''].filter(Boolean).join(' ')],
        ['Electrical losses', `${s.losses_pct.toFixed(2)} % of the generation`], ['Energy at the connection point', `${(s.net_mwh / 1000).toFixed(0)} GWh per year`],
        ['Investment', `${(investment(result).system / 1000).toFixed(1)} M€ for the electrical system with the unit costs of this study, and ${(investment(result).platforms / 1000).toFixed(1)} M€ for the offshore platforms. ${COVERS}`], ['Lifetime cost', `${(s.lcc / 1000).toFixed(1)} M€, present value`]];
    facts.forEach(([a, b], i) => { first.set(3 + i, 1, a, { ...text, font: { bold: true } }); first.set(3 + i, 2, b, wrap); });
    let row = 4 + facts.length;
    [['Notes', result.notes || []], ['Assumptions and limits', result.assumptions || []]].forEach(([name, list]) => {
        if (!list.length) return;
        first.set(row++, 1, name, h2);
        list.forEach((x) => { first.merge(row, 1, row, 2); first.set(row, 1, x, { wrap: true, valign: 'top' }); first.height(row++, 32); });
        row++;
    });
    SHEETS.forEach(([name, keys]) => {
        const own = keys.map((k) => tables[k]).filter(Boolean);
        if (!own.length) return;
        const sheet = book.sheet(name);
        const longest = [];
        own.forEach((tab) => tab.rows.concat([tab.head]).forEach((r) => r.forEach((v, i) => { longest[i] = Math.max(longest[i] || 9, typeof v === 'string' ? v.length : 9); })));
        longest.forEach((n, i) => sheet.width(i + 1, Math.min(60, n + 2)));
        own.reduce((at, tab) => table(sheet, at, tab), 1);
    });
    if (station) {                              // stationReport()
        const sheet = book.sheet('Onshore substation');
        [34, 62, 14, 14, 14, 14, 14].forEach((w, i) => sheet.width(i + 1, w));
        const checks = { title: 'Checks of the layout', head: ['Check', 'Finding', 'Result'], digits: [null, null, null], rows: station.checks.map((x) => [x.title, x.text, { pass: 'fits', review: 'look at this', fail: 'does not fit' }[x.status]]) };
        [...station.tables, checks].reduce((at, tab) => table(sheet, at, tab), 1);
    }
    const further = reported(result);
    if (further.length) {
        const sheet = book.sheet('Further analyses');
        [34, 24, 18, 18, 18, 18].forEach((w, i) => sheet.width(i + 1, w));
        let at = 1;
        further.forEach((x) => {
            sheet.set(at, 1, x.name, h2);
            sheet.merge(at + 1, 1, at + 1, 6);
            sheet.set(at + 1, 1, x.summary.text, { wrap: true, valign: 'top' });
            sheet.height(at + 1, 32);
            at = table(sheet, at + 3, { title: 'Settings', head: ['Setting', 'Value'], rows: x.settings, digits: [null, null] });
            at = table(sheet, at, levelTable(x));
            at = table(sheet, at, pointTable(x)) + 1;
        });
    }
    if (inputs.length) {
        const sheet = book.sheet('Input data');
        [30, 48, 40, 16].forEach((w, i) => sheet.width(i + 1, w));
        table(sheet, 1, { title: 'Input data', head: ['Step', 'Input', 'Value', 'Unit'], rows: inputs, digits: [null, null, 'auto', null] });
    }
    return book;
}
