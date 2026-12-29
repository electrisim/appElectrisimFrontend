/**
 * Input data of the Microgrid Design: the fields of the form, the values a commune starts with, the request to the server
 * (microgrid_design_electrisim.py) and the checks before it. No DOM access.
 */
import { polygonAreaKm2 } from '../map/mapUtils.js?v=e6b3bcc053';

const round = (v, d = 0) => Number(Number(v).toFixed(d));
export const g = (v, d = 1) => (Number.isFinite(Number(v)) ? String(round(v, d)) : '–');

// Statistics Poland (GUS), 2025: 1609.5 kWh for a household customer in towns and 2277.1 kWh in the country; 16.8 million customers
const HOUSEHOLDS = { rural: 0.37, mixed: 0.42, urban: 0.5 };
const KWH_HOME = { rural: 2277, mixed: 1950, urban: 1610 };
// Estimates of Electrisim, kWh per m² of footprint and year
const KWH_M2 = { commerce: 120, industry: 60, farm: 10, unknown: 24 };
const LEAST_BUSINESS_KWH = 900;       // per resident, where few buildings have a use on the map
const PUBLIC_KWH = 90;                // per resident: schools, water supply, street lights
const LARGE_ROOF_KW_M2 = 0.35 * 0.2;  // a third of the roof with panels of 200 W/m²
const HOUSE_HEAT_KWH = 15000;
const HOUSES = { rural: 0.25, mixed: 0.2, urban: 0.07 };       // per resident, where the buildings have no use on the map

export const GOALS = [['balance', 'Balanced over the year: generates as much as it uses'], ['cost', 'Lowest cost'], ['own', 'Own supply of a chosen share'], ['sizes', 'My own sizes']];
export const SETTLEMENTS = [['cluster', 'Energy cluster, network of the operator'], ['cooperative', 'Energy cooperatives'], ['own', 'Own network operator of the commune']];

const n = (key, label, unit, attrs = {}) => ({ key, label, unit, attrs: { min: 0, ...attrs } });
const pick = (key, label, options) => ({ key, label, options });
const tick = (key, label, title) => ({ key, label, tick: true, title });
const optional = { placeholder: 'automatic' };

/** The form: groups of fields. `when` hides a field that does not apply. */
export const GROUPS = [
    {
        id: 'demand', title: 'Electricity demand', note: 'Estimated from residents and buildings. Replace the values with those of the distribution operator or of the energy plan of the commune.',
        fields: [n('share_pct', 'Share of the commune in the microgrid', '%', { min: 1, max: 100, title: 'Customers, solar panels and houses that take part' }), n('homes', 'Households', '', { step: 1 }), n('kwh_home', 'Use of a household', 'kWh/a', { min: 100, max: 50000 }),
            n('business_gwh', 'Shops, offices, services', 'GWh/a'), n('industry_gwh', 'Industry and warehouses', 'GWh/a'), n('public_gwh', 'Public buildings, water, street lights', 'GWh/a'), n('cars', 'Electric cars charged at home', '', { step: 1 }), n('kwh_car', 'Use of a car', 'kWh/a')]
    },
    {
        id: 'heat', title: 'Heat pumps', note: 'New heat pumps replace gas boilers. Their electricity follows the outdoor temperature of every hour.',
        fields: [n('houses', 'Single-family houses', '', { step: 1 }), n('pct', 'Houses that get a heat pump', '%', { max: 100 }), n('kwh_heat', 'Heat of a house with hot water', 'kWh/a', { min: 1000, max: 100000 }), pick('kind', 'Heat source', [['air', 'Outdoor air'], ['ground', 'Ground']]),
            pick('flow', 'Heating', [['mixed', 'Radiators and floor heating'], ['floor', 'Floor heating'], ['radiator', 'Radiators']]), n('buffer_h', 'Heat storage, lets the pumps wait', 'h', { max: 12, title: 'Buffer tank and heavy floors: hours of mean load that can be shifted' })]
    },
    { id: 'existing', title: 'Generation that exists', fields: [n('roof_mw', 'Solar panels on roofs', 'MWp')] },
    {
        id: 'goal', title: 'Goal',
        fields: [pick('mode', 'The microgrid shall be', GOALS), { ...n('own_pct', 'Own supply, at least', '%', { min: 5, max: 99 }), when: (s) => s.goal.mode === 'own' },
            ...[['field', 'Solar farms', 'MWp'], ['roof', 'Solar on large roofs', 'MWp'], ['battery_mw', 'Battery power', 'MW'], ['battery_mwh', 'Battery energy', 'MWh'], ['wind', 'Wind turbines', 'MW'], ['biogas', 'Biogas', 'MW']]
                .map(([k, label, unit]) => ({ ...n(`size_${k}`, label, unit), when: (s) => s.goal.mode === 'sizes' })),
            { ...n('limit_mw', 'Highest exchange with the grid', 'MW', { ...optional, min: 0.1, title: 'Connection power agreed with the operator. Empty: the highest demand of today and 5 %' }), empty: true },
            tick('trading', 'The battery may trade with the grid', 'Otherwise it stores local generation only and serves the commune only')]
    },
    {
        id: 'options', title: 'What may be built', note: 'Solar farms go on the green sites of the map. Click a site to leave it out, drag it, or add your own.',
        fields: [tick('field', 'Solar farms on the sites'), { ...n('field_max', 'Solar farms, at most', 'MWp', { placeholder: 'all sites' }), empty: true, when: (s) => s.options.field }, tick('roof', 'Solar panels on large roofs'), { ...n('roof_max', 'On large roofs, at most', 'MWp'), when: (s) => s.options.roof },
            tick('battery', 'Battery storage'), tick('wind', 'Wind turbines'), { ...n('wind_max', 'Wind, at most', 'MW'), when: (s) => s.options.wind }, tick('biogas', 'Biogas plant'), { ...n('biogas_max', 'Biogas, at most', 'MW'), when: (s) => s.options.biogas }]
    },
    {
        id: 'price', title: 'Prices and legal form', note: 'Tariff G11 of PGE for 2027 and market prices of December 2026, without VAT. Check the tariff of your operator.',
        fields: [pick('settlement', 'Legal form', SETTLEMENTS), n('price_mwh', 'Market price of electricity, mean', 'PLN/MWh'), n('margin_mwh', 'Seller’s margin on energy from the grid', 'PLN/MWh'), n('sell_discount_pct', 'Deduction from the price of the surplus', '%', { max: 100 }),
            n('existing_mwh', 'Paid to owners of existing panels', 'PLN/MWh'), n('discount_pct', 'Interest', '%', { max: 30 }), n('grant_pct', 'Grant on the investment', '%', { max: 95 }), n('years', 'Years of the cash flow', '', { min: 5, max: 40, step: 1 }),
            n('energy_mwh', 'Tariff today: energy', 'PLN/MWh'), n('network_mwh', 'Tariff today: network, variable', 'PLN/MWh'), n('quality_mwh', 'Tariff today: quality fee', 'PLN/MWh'), n('res_mwh', 'Renewable energy fee', 'PLN/MWh'), n('chp_mwh', 'Cogeneration fee', 'PLN/MWh'),
            n('network_month', 'Tariff today: network, fixed', 'PLN/month'), n('subscription_month', 'Tariff today: subscription', 'PLN/month'), n('own_network_mwh', 'Own operator: running the local network', 'PLN/MWh'), n('pcc_mw_month', 'Own operator: connection power', 'PLN/MW/month'),
            n('gas_kwh', 'Gas with network, gross', 'PLN/kWh'), n('vat_pct', 'VAT', '%', { max: 50 })]
    },
    {
        id: 'costs', title: 'Investment costs', note: 'Planning values of December 2026 without VAT. Replace them with quotations.',
        fields: [n('field_capex', 'Solar farm', 'PLN/MWp'), n('field_opex', 'Solar farm, operation', 'PLN/MWp/a'), n('roof_capex', 'Solar on large roofs', 'PLN/MWp'), n('roof_opex', 'Roofs, operation', 'PLN/MWp/a'), n('battery_mw_capex', 'Battery, power', 'PLN/MW'), n('battery_mwh_capex', 'Battery, energy', 'PLN/MWh'),
            n('wind_capex', 'Wind turbines', 'PLN/MW'), n('wind_opex', 'Wind, operation', 'PLN/MW/a'), n('biogas_capex', 'Biogas plant', 'PLN/MW'), n('biogas_opex', 'Biogas, operation', 'PLN/MW/a'), n('biogas_running', 'Biogas, substrate', 'PLN/MWh'), n('heat_pump', 'Heat pump of a house, installed', 'PLN')]
    },
    { id: 'outage', title: 'Supply without the grid', fields: [n('critical_pct', 'Load that must be served in an outage', '%', { min: 1, max: 100, title: 'Hospital, water supply, heating pumps, refrigerators, …' })] }
];

const DEFAULTS = {
    demand: { share_pct: 100, homes: 0, kwh_home: 2277, business_gwh: 0, industry_gwh: 0, public_gwh: 0, cars: 0, kwh_car: 2500, series: [], series_name: '' },
    heat: { houses: 0, pct: 20, kwh_heat: HOUSE_HEAT_KWH, kind: 'air', flow: 'mixed', buffer_h: 3 },
    existing: { roof_mw: 0, field: [], other: [] },
    goal: { mode: 'balance', own_pct: 70, limit_mw: '', trading: false, size_field: 50, size_roof: 0, size_battery_mw: 10, size_battery_mwh: 40, size_wind: 0, size_biogas: 0 },
    options: { field: true, field_max: '', roof: true, roof_max: 0, battery: true, wind: false, wind_max: 20, biogas: false, biogas_max: 2 },
    price: {
        settlement: 'cluster', price_mwh: 567, margin_mwh: 45, sell_discount_pct: 10, existing_mwh: 300, discount_pct: 6, grant_pct: 0, years: 25, energy_mwh: 498.2, network_mwh: 337.5, quality_mwh: 35.8, res_mwh: 6.4, chp_mwh: 3.41,
        network_month: 11.26, subscription_month: 4.5, own_network_mwh: 200, pcc_mw_month: 14840, gas_kwh: 0.341, vat_pct: 23
    },
    costs: { field_capex: 2.5e6, field_opex: 55000, roof_capex: 3.2e6, roof_opex: 45000, battery_mw_capex: 350000, battery_mwh_capex: 800000, wind_capex: 6.5e6, wind_opex: 220000, biogas_capex: 17e6, biogas_opex: 700000, biogas_running: 330, heat_pump: 45000 },
    outage: { critical_pct: 30 },
    commune: null, places: [], stations: [], sites: [], pcc: null
};
export const defaultSettings = () => structuredClone(DEFAULTS);

/** Settings of a file or draft over the defaults; unknown keys and wrong types are left out. */
export function mergeSettings(raw) {
    const out = defaultSettings();
    if (!raw || typeof raw !== 'object') return out;
    Object.entries(out).forEach(([key, value]) => {
        const given = raw[key];
        if (Array.isArray(value)) { if (Array.isArray(given)) out[key] = given.filter((x) => x && typeof x === 'object'); return; }
        if (value === null) { if (given && typeof given === 'object') out[key] = given; return; }
        Object.entries(value).forEach(([k, v]) => {
            const got = given?.[k];
            const fits = Array.isArray(v) ? Array.isArray(got) : typeof v === 'number' ? Number.isFinite(got) : v === '' ? got === '' || Number.isFinite(got) || (k === 'series_name' && typeof got === 'string') : typeof got === typeof v;
            if (fits) value[k] = got;
        });
    });
    return out;
}

export const distanceKm = (a, b) => Math.hypot((a.lat - b.lat) * 111.2, (a.lng - b.lng) * 111.32 * Math.cos(a.lat * Math.PI / 180));

/** The settings a commune starts with. commune: row of the list; data: its details; perResident: kWp of small solar per resident by kind. */
export function communeSettings(commune, data, perResident, before = null) {
    const s = before ? mergeSettings(before) : defaultSettings();
    const { residents, kind } = commune;
    const b = data.buildings;
    const business = (b.commerce_m2 * KWH_M2.commerce + b.unknown_m2 * KWH_M2.unknown) / 1e6;
    const industry = (b.industry_m2 * KWH_M2.industry + b.farm_m2 * KWH_M2.farm) / 1e6;
    Object.assign(s.demand, {
        share_pct: 100, homes: Math.round(residents * HOUSEHOLDS[kind]), kwh_home: KWH_HOME[kind], business_gwh: round(business + Math.max(0, residents * LEAST_BUSINESS_KWH / 1e6 - business - industry), 1),
        industry_gwh: round(industry, 1), public_gwh: round(residents * PUBLIC_KWH / 1e6, 1), cars: Math.round(residents * HOUSEHOLDS[kind] * 0.03), series: [], series_name: ''
    });
    const mapped = data.roof_pv.reduce((a, p) => a + p[2], 0) / 1000;
    s.heat.houses = Math.max(b.houses, Math.round(residents * HOUSES[kind]));
    const solar = residents * perResident[kind] / 1000;
    Object.assign(s.existing, {
        roof_mw: round(Math.max(solar, mapped), 1),
        field: data.field_pv.map(([lat, lng, kw], i) => ({ name: `Existing solar farm ${i + 1}`, lat, lng, mw: round(kw / 1000, 3) })),
        other: data.other.filter(([k]) => k !== 'battery').map(([k, lat, lng, kw, name], i) => ({ kind: k, name: name || `${k[0].toUpperCase()}${k.slice(1)} ${i + 1}`, lat, lng, mw: round(kw / 1000, 3) }))
    });
    s.options.roof_max = round((b.commerce_m2 + b.industry_m2 + b.public_m2 + 0.4 * b.unknown_m2) * LARGE_ROOF_KW_M2 / 1000, 1);
    s.commune = { ...commune };
    s.places = data.places.map(([name, lat, lng, home, work, houses]) => ({ name, lat, lng, home, work, houses }));
    s.stations = data.stations.map(([name, lat, lng, kv, mv_kv, operator, inside], i) => ({ name: name || `Substation ${i + 1}`, lat, lng, kv, mv_kv, operator, inside }));
    s.sites = data.sites.map(([lat, lng, ha], i) => ({ id: `s${i + 1}`, name: `Solar farm ${i + 1}`, lat, lng, ha, on: true }));
    s.pcc = bestStation(s) || null;
    return s;
}

/** The substation with the shortest way to the load. */
export function bestStation({ stations, places }) {
    const way = (st) => places.reduce((a, p) => a + distanceKm(st, p) * (p.home + p.work), 0) * (st.kv > 150 ? 1.5 : 1);
    return stations.length ? { ...stations.reduce((a, b) => (way(b) < way(a) ? b : a)) } : null;
}

/** Lesznowola near Warsaw: values of its own that are known. */
export const EXAMPLE_ID = 2415879;
export function exampleSettings(commune, data, perResident) {
    const s = communeSettings(commune, data, perResident);
    s.demand.homes = 17811;                                          // 429.6 dwellings per 1000 residents (GUS)
    return s;
}

export const usedSites = (s) => s.sites.filter((x) => x.on !== false);
export const siteHa = (site) => (site.coords ? round(100 * polygonAreaKm2(site.coords) * 0.9, 1) : site.ha);

const omit = (o, keys) => Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k)));
const ECONOMY = ['price_mwh', 'margin_mwh', 'sell_discount_pct', 'existing_mwh', 'discount_pct', 'grant_pct', 'years'];

/** What the server gets. */
export function buildRequest(s) {
    const { mode, own_pct, limit_mw, trading } = s.goal;
    const c = s.commune;
    return {
        typ: 'MicrogridDesign',
        commune: { id: c.id, name: c.name, kind: c.kind, lat: c.lat, lng: c.lng, residents: c.residents },
        demand: { ...omit(s.demand, ['series', 'series_name']), ...(s.demand.series.length ? { series: s.demand.series } : {}) },
        heat: { ...s.heat }, existing: structuredClone(s.existing),
        places: s.places.map((p) => ({ ...p })), sites: usedSites(s).map((x) => ({ name: x.name, lat: x.lat, lng: x.lng, ha: siteHa(x) })),
        pcc: s.pcc ? { name: s.pcc.name, lat: s.pcc.lat, lng: s.pcc.lng, kv: s.pcc.kv, mv_kv: s.pcc.mv_kv, ...(s.pcc.s_sc_mva ? { s_sc_mva: s.pcc.s_sc_mva } : {}) } : null,
        goal: { mode, own_pct, limit_mw, trading, ...(mode === 'sizes' ? { sizes: Object.fromEntries(['field', 'roof', 'battery_mw', 'battery_mwh', 'wind', 'biogas'].map((k) => [k, s.goal[`size_${k}`]])) } : {}) },
        options: { ...s.options }, settlement: s.price.settlement,
        economy: Object.fromEntries(ECONOMY.map((k) => [k, s.price[k]])), tariff: omit(s.price, [...ECONOMY, 'settlement']), costs: { ...s.costs }, outage: { ...s.outage }
    };
}

export const signature = (s) => (s.commune ? JSON.stringify(buildRequest(s)) : '');

/** Yearly demand in GWh without heat pumps. */
export const demandGwh = ({ demand: d }) => (d.homes * d.kwh_home / 1e6 + d.business_gwh + d.industry_gwh + d.public_gwh + d.cars * d.kwh_car / 1e6) * d.share_pct / 100;
/** Buses the network of the design will have, for the check of the plan: every place, every site, busbars and the connection point. */
export const busCount = (s) => s.places.length + usedSites(s).length + 3;

/** { errors, notes } to show before the run. */
export function checkInputs(s) {
    const errors = [];
    const notes = [];
    if (!s.commune) return { errors: ['Choose a commune.'], notes };
    if (!s.pcc) errors.push('Choose the connection point: click a substation on the map, or place one with "Connection point".');
    if (demandGwh(s) <= 0.05 && !s.demand.series.length) errors.push('Enter the electricity demand.');
    const land = usedSites(s).reduce((a, x) => a + siteHa(x), 0);
    if (s.goal.mode === 'sizes') {
        if (s.goal.size_field > land + 0.01) errors.push(`The sites have room for ${g(land, 0)} MWp of solar farms. Add sites or enter less.`);
        if ((s.goal.size_battery_mw > 0) !== (s.goal.size_battery_mwh > 0)) errors.push('A battery needs both power and energy.');
    } else if (s.options.field && !land) notes.push('There is no site for a solar farm. Draw one on the map, or allow other sources.');
    if (!['field', 'roof', 'wind', 'biogas', 'battery'].some((k) => s.options[k]) && s.goal.mode !== 'sizes') errors.push('Allow at least one thing to be built.');
    if (s.pcc) {
        const far = [...s.places, ...usedSites(s)].map((p) => [distanceKm(s.pcc, p), p.name]).sort((a, b) => b[0] - a[0])[0];
        if (far && far[0] > 45) errors.push(`${far[1]} is ${g(far[0], 0)} km from the connection point. Choose a closer substation.`);
        else if (far && far[0] > 15) notes.push(`${far[1]} is ${g(far[0], 0)} km from the connection point: a long way at ${g(s.pcc.mv_kv)} kV.`);
    }
    // the demand curve peaks at about 1.75 times its mean
    const peak = demandGwh(s) * 1000 / 8760 * 1.75;
    if (peak > 150) errors.push(`The commune needs about ${g(peak, 0)} MW. One microgrid serves up to 150 MW: lower the "Share of the commune in the microgrid" to about ${Math.max(1, Math.floor(s.demand.share_pct * 140 / peak))} %.`);
    return { errors, notes };
}

/** One value per hour: the last number of each line, for a load curve from a meter. */
export function readSeries(text) {
    return text.split(/\r?\n/).map((line) => {
        const cells = line.split(/[;\t]/).length > 1 ? line.split(/[;\t]/) : line.split(/,(?!\d{1,3}\s*$)|\s+/);
        const v = Number(String(cells.filter((c) => c.trim()).pop() || '').trim().replace(',', '.'));
        return line.trim() && Number.isFinite(v) ? v : null;
    }).filter((v) => v !== null);
}

/** [[group, field, value, unit]] for the report. */
export function inputRows(s) {
    const rows = [['Commune', 'Name', s.commune.name, ''], ['Commune', 'Residents', s.commune.residents, ''], ['Commune', 'Area', s.commune.area, 'km²'], ['Commune', 'Connection point', s.pcc?.name || '', ''], ['Commune', 'Medium voltage', s.pcc?.mv_kv ?? '', 'kV']];
    GROUPS.forEach((group) => group.fields.filter((f) => !f.when || f.when(s)).forEach((f) => {
        const v = s[group.id][f.key];
        rows.push([group.title, f.label, f.options ? f.options.find(([k]) => k === v)?.[1] ?? v : f.tick ? (v ? 'yes' : 'no') : v === '' ? 'automatic' : v, f.unit || '']);
    }));
    usedSites(s).forEach((x) => rows.push(['Sites', x.name, siteHa(x), 'ha']));
    if (s.demand.series.length) rows.push(['Electricity demand', 'Measured load', s.demand.series_name, `${s.demand.series.length} hours`]);
    return rows;
}
