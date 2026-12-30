/** Tables of a microgrid design, for the results page and the Excel report. No DOM access. */
import { XlsxWorkbook } from '../utils/xlsxWriter.js?v=ef7f379497';
import { monthRows } from './charts.js?v=6a2365f5cd';

export const FORMS = ['cluster', 'cooperative', 'own'];
export const PART_NAMES = { solar: 'New solar plants', battery: 'Battery', other: 'Wind and biogas', works: 'Grid works, control, design', existing: 'Energy of existing plants', grid: 'Energy bought from the grid', surplus: 'Surplus sold' };
const M = 1e6;
const g = (v, d = 1) => (Number.isFinite(Number(v)) ? String(Number(Number(v).toFixed(d))) : '–');

/** { key: { title, head, rows, digits } }; digits: null = text, number = decimals. */
export function resultTables(r) {
    const out = {};
    const add = (key, title, head, rows, digits) => { if (rows.length) out[key] = { title, head, rows, digits }; };
    const { energy: e, prices, sizes } = r;
    const names = FORMS.map((k) => prices[k].name);
    add('sizes', 'New plants', ['Plant', 'Size', 'Unit'], [['Solar farms', sizes.field, 'MWp'], ['Solar panels on large roofs', sizes.roof, 'MWp'], ['Battery, power', sizes.battery_mw, 'MW'], ['Battery, energy', sizes.battery_mwh, 'MWh'],
        ['Wind turbines', sizes.wind, 'MW'], ['Biogas plant', sizes.biogas, 'MW']].filter((x) => x[1] > 0), [null, 1, null]);
    add('energy', 'Energy of a year', ['Quantity', 'Value', 'Unit'], [
        ['Demand with network losses', e.demand_gwh, 'GWh'], ['of it heat pumps', r.heat.electricity_gwh, 'GWh'], ['Local generation', e.generation_gwh, 'GWh'], ['Bought from the grid', e.import_gwh, 'GWh'], ['Sold to the grid', e.export_gwh, 'GWh'],
        ['Curtailed', e.curtailed_gwh, 'GWh'], ['From the battery', e.discharged_gwh, 'GWh'], ['Own supply: demand served without the grid', e.own_supply_pct, '%'], ['Own use: generation used in the commune', e.own_use_pct, '%'],
        ['Hours without import', e.hours_alone_pct, '%'], ['Highest import', e.import_max_mw, 'MW'], ['Highest export', e.export_max_mw, 'MW'], ['Import today', r.today.import_gwh, 'GWh'], ['Highest import today', r.today.import_max_mw, 'MW']], [null, 1, null]);
    add('months', 'Energy of each month (GWh)', ['Month', 'Demand', 'Served by the commune', 'Served by the grid', 'Surplus sold', 'Curtailed'], monthRows(r.monthly).map((m) => [m.name, m.demand, m.local, m.grid, m.sold, m.lost]), [null, 1, 1, 1, 1, 1]);
    add('homes', 'What customers pay in a year', ['Customer', 'Use kWh', 'Today PLN', ...names.map((n) => `${n} PLN`)], [
        ...r.homes.map((h) => [`${h.name}, with VAT`, h.kwh, h.today.total, ...FORMS.map((k) => h[k].total)]),
        [r.business.name, r.business.kwh, r.business.today.total, ...FORMS.map((k) => r.business[k].total)]], [null, 0, 0, 0, 0, 0]);
    add('per_kwh', 'Price of one kWh with all fees (PLN)', ['Customer', 'Today', ...names], [
        ...r.homes.map((h) => [`${h.name}, with VAT`, h.today.per_kwh, ...FORMS.map((k) => h[k].per_kwh)]), [r.business.name, r.business.today.per_kwh, ...FORMS.map((k) => r.business[k].per_kwh)]], [null, 2, 2, 2, 2]);
    add('parts', 'What the energy costs in the microgrid (PLN/MWh, without VAT, network and fees)', ['Part', ...names], [
        ...Object.entries(PART_NAMES).filter(([k]) => FORMS.some((f) => Math.abs(prices[f].parts[k]) > 0.5)).map(([k, name]) => [name, ...FORMS.map((f) => prices[f].parts[k])]), ['Total', ...FORMS.map((f) => prices[f].energy_mwh)]], [null, 0, 0, 0]);
    add('investment', `Investment: ${prices[r.settlement].name}`, ['Item', 'Investment million PLN', 'Operation million PLN/a', 'Cost of a year million PLN', 'Life years'], [
        ...r.investment.map((i) => [i.name, i.capex / M, i.opex / M, i.yearly / M, i.life]), ['Total', r.investment.reduce((a, i) => a + i.capex, 0) / M, r.investment.reduce((a, i) => a + i.opex, 0) / M, r.investment.reduce((a, i) => a + i.yearly, 0) / M, '']], [null, 1, 2, 1, 0]);
    add('lcoe', 'Electricity from a new source', ['Source', 'Full-load hours', 'Cost PLN/MWh'], r.lcoe.map((x) => [x.name, x.hours, x.mwh]), [null, 0, 0]);
    add('variants', 'Goals compared', ['Goal', 'Solar MWp', 'Battery MW', 'Battery MWh', 'Wind, biogas MW', 'Own supply %', 'Import GWh', 'Export GWh', 'Investment million PLN', 'Household PLN/kWh'], r.variants.map((v) => (v.possible
        ? [v.name, v.sizes.field + v.sizes.roof, v.sizes.battery_mw, v.sizes.battery_mwh, v.sizes.wind + v.sizes.biogas, v.energy.own_supply_pct, v.energy.import_gwh, v.energy.export_gwh, v.capex[r.settlement] / M, v.per_kwh[r.settlement]]
        : [v.name, 'not possible', ...Array(8).fill('')])), [null, 1, 1, 1, 1, 0, 0, 0, 0, 2]);
    add('load_flow', 'Load flows', ['Case', 'Exchange MW', 'Lowest voltage pu', 'at', 'Highest voltage pu', 'at', 'Highest cable loading %', 'Cable', 'Highest transformer loading %', 'Losses MW'], r.checks.cases.map(({ name, result: x }) => [name, x.p_mw, x.u_min, x.u_min_at, x.u_max, x.u_max_at, x.cable_pct, x.cable_at, x.trafo_pct, x.losses_mw]),
        [null, 1, 3, null, 3, null, 0, null, 0, 2]);
    add('cables', 'Medium-voltage cables', ['Busbar', 'Cable to', 'Use', 'Length km', 'Cables', 'Highest power MW'], r.plan.lines.map((l) => [l.section, l.name, l.kind === 'feeder' ? 'feeder' : 'new plant', l.km, `${l.n} × 3 × ${l.mm2} mm² Al`, l.mw]), [0, null, null, 1, null, 1]);
    add('sites', 'Solar farms', ['Site', 'Power MWp', 'Area ha', 'Latitude', 'Longitude'], r.plan.sites.map((x) => [x.name, x.mwp, x.ha, x.lat, x.lng]), [null, 1, 1, 4, 4]);
    add('outage', 'Supply without the grid', ['Length of the outage h', `${g(r.outage.critical_pct, 0)} % of the load: bridged %`, 'Full load: bridged %'], r.outage.curve.map(([h, v], i) => [h, v, r.outage.full[i][1]]), [0, 0, 0]);
    add('cash', 'Cash flow (million PLN)', ['Year', 'Amount', 'Added up'], r.cash.rows.map((v, y) => [y, v / M, r.cash.rows.slice(0, y + 1).reduce((a, b) => a + b, 0) / M]), [0, 1, 1]);
    return out;
}

const SHEETS = [['Plants and cost', ['sizes', 'investment', 'lcoe']], ['Prices', ['homes', 'per_kwh', 'parts']], ['Energy', ['energy', 'months']], ['Goals', ['variants']], ['Network', ['load_flow', 'cables', 'sites']], ['Outages', ['outage']], ['Cash flow', ['cash']]];

/** The facts of the first page. */
export function facts(r) {
    const s = r.summary;
    const p = r.prices[r.settlement];
    return [
        ['Goal', r.goal.name], ['New plants', resultTables(r).sizes.rows.map(([name, v, unit]) => `${name} ${g(v)} ${unit}`).join('; ')], ['Own supply', `${g(r.energy.own_supply_pct, 0)} % of ${g(r.energy.demand_gwh, 0)} GWh a year`],
        ['Exchange with the grid', `up to ${g(r.energy.import_max_mw)} MW from it and ${g(r.energy.export_max_mw)} MW to it`], ['Legal form', p.name], ['Investment', `${g(s.capex / M, 0)} million PLN without VAT`],
        ['Household', `${g(p.bill.per_kwh, 2)} PLN/kWh with all fees and VAT, today ${g(s.today_per_kwh, 2)} PLN/kWh`], ['Return on the investment', r.cash.irr_pct === null ? 'none' : `${g(r.cash.irr_pct)} % a year, paid back in ${r.cash.payback_years ?? 'more than ' + (r.cash.rows.length - 1)} years`],
        ['CO₂ avoided', `${g(s.co2_t / 1000, 0)} thousand tonnes a year`]
    ];
}

/** Excel report: a summary, the tables, the input data. inputs: [[group, field, value, unit]] */
export function buildWorkbook(r, inputs = [], date = new Date()) {
    const book = new XlsxWorkbook({ title: `Microgrid ${r.commune.name}`, creator: 'Electrisim' });
    const tables = resultTables(r);
    const [title, h2, head, text, wrap] = [{ font: { bold: true, size: 15 } }, { font: { bold: true, size: 12 } }, { font: { bold: true, color: 'FFFFFF' }, fill: '1565C0', border: 'thin', wrap: true, valign: 'top' },
        { border: 'thin', valign: 'top' }, { border: 'thin', wrap: true, valign: 'top' }];
    const table = (sheet, row, tab) => {
        sheet.set(row, 1, tab.title, h2);
        tab.head.forEach((h, i) => sheet.set(row + 1, i + 1, h, head));
        tab.rows.forEach((line, k) => line.forEach((v, i) => {
            const d = tab.digits[i];
            sheet.set(row + 2 + k, i + 1, v ?? null, typeof v === 'number' ? { ...text, numFmt: d === 'auto' ? 'General' : d ? `#,##0.${'0'.repeat(d)}` : '#,##0' } : wrap);
        }));
        return row + tab.rows.length + 4;
    };
    const first = book.sheet('Summary');
    first.width(1, 30);
    first.width(2, 95);
    first.set(1, 1, `Microgrid of the commune ${r.commune.name} (Beta)`, title);
    [['Date', date.toISOString().slice(0, 10)], ['Status', 'Microgrid Design is in Beta. The results are a first estimate.'], ...facts(r)].forEach(([a, b], i) => { first.set(3 + i, 1, a, { ...text, font: { bold: true } }); first.set(3 + i, 2, b, wrap); });
    let row = 6 + facts(r).length;
    [['Notes', [...r.checks.problems, ...r.notes]], ['Assumptions and limits', r.assumptions]].forEach(([name, list]) => {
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
        own.forEach((tab) => tab.rows.concat([tab.head]).forEach((line) => line.forEach((v, i) => { longest[i] = Math.max(longest[i] || 10, typeof v === 'string' ? Math.min(v.length, 44) : 10); })));
        longest.forEach((n, i) => sheet.width(i + 1, n + 2));
        own.reduce((at, tab) => table(sheet, at, tab), 1);
    });
    if (inputs.length) {
        const sheet = book.sheet('Input data');
        [28, 46, 44, 16].forEach((w, i) => sheet.width(i + 1, w));
        table(sheet, 1, { title: 'Input data', head: ['Group', 'Input', 'Value', 'Unit'], rows: inputs, digits: [null, null, 'auto', null] });
    }
    return book;
}
