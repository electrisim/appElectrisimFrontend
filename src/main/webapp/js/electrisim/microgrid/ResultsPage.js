/** Results of the Microgrid Design: one page with tabs, next to the map. */
import { el } from '../map/mapDom.js?v=f81fa3089c';
import { bars, fmt } from '../owfDesign/designCharts.js?v=1334011d20';
import { tableElement } from '../owfDesign/ResultsPage.js?v=84e9c48043';
import { SINGLE_LINE_CSS, SingleLinePanel } from '../owfDesign/SingleLinePanel.js?v=75b7e2dbca';
import { microgridSheets } from './singleLine.js?v=91efec5aa2';
import { FORMS, resultTables } from './designReport.js?v=1dc12a668a';
import { cashChart, durationChart, monthChart, outageChart, weekChart } from './charts.js?v=6a2365f5cd';

export const MG_RESULTS_CSS = `${SINGLE_LINE_CSS}
.mg .owf-page .owf-chart{margin-top:16px}
.mg-legal{list-style:none;margin:4px 0 0;padding:0;font-size:12px}
.mg-legal li{padding:2px 0 2px 20px;position:relative}
.mg-legal li::before{position:absolute;left:0;font-weight:700}
.mg-legal .mg-yes::before{content:'✓';color:#14591c}
.mg-legal .mg-no::before{content:'!';color:#8f1414;left:5px}
.mg-forms{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:12px;max-width:1080px}
.mg-form{border:1px solid #dde3e8;border-radius:6px;padding:10px 12px}
.mg-form.mg-on{border-color:#1565c0;box-shadow:0 0 0 1px #1565c0}
.mg-form b{font-size:20px;display:block;margin:4px 0}
.mg-form small{color:#52606d}
.mg-change{font-weight:600}
.mg-weeks{display:flex;gap:6px;flex-wrap:wrap;margin:14px 0 4px}
`;

const M = 1e6;
const million = (v) => `${fmt(v / M, v >= 1e8 ? 0 : 1)} million PLN`;
const STATUS = { pass: 'The network keeps voltages and loadings within the limits in every case that was checked.' };

export class MicrogridResults {
    /** actions: { draw, excel, map, settle(form) } */
    constructor(host, actions) {
        this.host = host;
        this.actions = actions;
        this.tab = 'overview';
        this.week = 0;
    }

    show(result, stale, tab = null) {
        if (tab) this.tab = tab;
        this.result = result;
        this.tables = resultTables(result);
        const { summary: s, checks } = result;
        const tabs = [['overview', 'Overview', () => this._overview()], ['price', 'Price for customers', () => this._price()], ['energy', 'Energy', () => this._energy()], ['heat', 'Heat pumps', () => this._heat()], ['variants', 'Goals compared', () => this._variants()],
            ['cost', 'Investment', () => this._cost()], ['network', 'Network', () => this._network()], ['drawing', 'Single line diagram', () => this._drawing()], ['outage', 'Without the grid', () => this._outage()], ['notes', 'Assumptions', () => this._assumptions()]].filter(([k]) => k !== 'heat' || result.heat.pumps > 0);
        const body = el('div');
        const buttons = tabs.map(([key, label, render]) => {
            const b = el('button', { type: 'button', role: 'tab', text: label, onclick: () => open(key) });
            b.dataset.key = key;
            b.render = render;
            return b;
        });
        const open = (key) => {
            this.tab = key;
            buttons.forEach((b) => b.setAttribute('aria-selected', String(b.dataset.key === key)));
            body.replaceChildren(...buttons.find((b) => b.dataset.key === key).render().filter(Boolean));
        };
        this.host.replaceChildren(
            el('h3', { text: `Microgrid of the commune ${result.commune.name}: ${result.goal.name.toLowerCase()}` }),
            ...(stale ? [el('div', { class: 'emap-warning', style: 'max-width:1080px;margin-bottom:8px', text: 'The input data have changed since this design was calculated. Click "Design again".' })] : []),
            el('p', { class: 'emap-note', style: 'max-width:1080px;margin:0 0 8px', text: 'This study is in Beta. The results are a first estimate: check the input data, prices and legal conditions before you use them for a decision.' }),
            el('div', { class: `owf-banner owf-${s.status}`, role: 'status', text: STATUS[s.status] || `Points to look at in the network: ${checks.problems.join(' ')}` }),
            el('div', { class: 'owf-actions' }, [el('button', { type: 'button', class: 'emap-primary', text: 'Draw the network diagram', title: 'Draws the medium-voltage network for every Electrisim study', onclick: this.actions.draw }),
                el('button', { type: 'button', text: 'Single line diagram', title: 'Drawing with switchgear and ratings, as PDF, SVG or PNG', onclick: () => open('drawing') }), el('button', { type: 'button', text: 'Excel report', onclick: this.actions.excel }), el('button', { type: 'button', text: 'Show on the map', onclick: this.actions.map })]),
            el('div', { class: 'owf-subtabs', role: 'tablist' }, buttons), body
        );
        open(tabs.some(([key]) => key === this.tab) ? this.tab : 'overview');
        this.host.scrollTop = 0;
    }

    _table(key) {
        const tab = this.tables[key];
        return tab ? [el('h4', { text: tab.title }), tableElement(tab)] : [];
    }

    _tiles(list) {
        return el('div', { class: 'emap-tiles' }, list.filter(Boolean).map(([label, value, sub]) => el('div', { class: 'emap-tile' }, [el('span', { text: label }), el('b', { text: value }), sub ? el('small', { text: sub }) : null])));
    }

    _overview() {
        const { sizes: z, energy: e, summary: s, prices, settlement, today, cash, plan } = this.result;
        const p = prices[settlement];
        const other = z.wind + z.biogas;
        return [
            this._tiles([
                ['New solar farms', `${fmt(z.field, 1)} MWp`, `${plan.sites.length} sites${z.roof ? `, and ${fmt(z.roof, 1)} MWp on large roofs` : ''}`],
                ['Battery storage', z.battery_mw ? `${fmt(z.battery_mw, 1)} MW / ${fmt(z.battery_mwh, 0)} MWh` : 'none', z.battery_mw ? `${fmt(z.battery_mwh / z.battery_mw, 1)} hours at full power` : null],
                other ? ['Wind and biogas', `${fmt(other, 1)} MW`, `${fmt(z.wind, 1)} MW wind, ${fmt(z.biogas, 1)} MW biogas`] : null,
                ['Generation that exists', `${fmt(s.existing_mw, 1)} MW`, 'on roofs and in the field'],
                ['Own supply', `${fmt(e.own_supply_pct, 0)} %`, `of ${fmt(e.demand_gwh, 0)} GWh a year`],
                ['Exchange with the grid', `${fmt(e.import_gwh, 0)} GWh in, ${fmt(e.export_gwh, 0)} GWh out`, `today ${fmt(today.import_gwh, 0)} GWh in; at most ${fmt(e.import_max_mw, 1)} MW`],
                ['Investment', million(p.capex), 'without VAT and heat pumps'],
                ['Household pays', `${fmt(p.bill.per_kwh, 2)} PLN/kWh`, `with all fees and VAT; today ${fmt(s.today_per_kwh, 2)}`],
                ['Return', cash.irr_pct === null ? 'none' : `${fmt(cash.irr_pct, 1)} % a year`, cash.payback_years ? `paid back in ${cash.payback_years} years` : 'not paid back in this time'],
                ['CO₂ avoided', `${fmt(s.co2_t / 1000, 0)} thousand t/a`, 'electricity and gas']
            ]),
            ...this._notes(),
            el('div', { class: 'owf-row' }, [monthChart(this.result.monthly), this._weeks()]),
            ...this._table('sizes')
        ];
    }

    _notes() {
        const rows = this.result.notes;
        return rows.length ? [el('h4', { text: 'Good to know' }), el('ul', { style: 'max-width:1000px;padding-left:20px;margin:0' }, rows.map((r) => el('li', { text: r })))] : [];
    }

    /** One of three weeks, chosen with buttons. */
    _weeks() {
        const { weeks } = this.result;
        const box = el('div');
        const buttons = weeks.map((w, i) => el('button', { type: 'button', text: w.name, onclick: () => draw(i) }));
        const holder = el('div');
        const draw = (i) => {
            this.week = i;
            buttons.forEach((b, k) => b.setAttribute('aria-pressed', String(k === i)));
            holder.replaceChildren(weekChart(weeks[i]));
        };
        draw(Math.min(this.week, weeks.length - 1));
        box.append(holder, el('div', { class: 'mg-weeks', role: 'group', 'aria-label': 'Week shown' }, buttons));
        return box;
    }

    _price() {
        const { prices, homes, settlement } = this.result;
        const [home] = homes;
        const change = (v) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${fmt(Math.abs(v), 0)} %`;
        const parts = (b) => [b.parts.energy, b.parts.network, b.parts.fees, b.parts.vat];
        return [
            el('p', { style: 'max-width:1000px', text: `The household uses ${fmt(home.kwh, 0)} kWh a year and pays ${fmt(home.today.total, 0)} PLN today with the regulated tariff G11. In the microgrid the price depends on the legal form, because it decides which network charges and fees are due.` }),
            el('div', { class: 'mg-forms' }, FORMS.map((k) => {
                const p = prices[k];
                return el('div', { class: `mg-form${k === settlement ? ' mg-on' : ''}` }, [el('span', { text: p.name }), el('b', { text: `${fmt(p.bill.per_kwh, 2)} PLN/kWh` }),
                    el('small', {}, [`${fmt(p.bill.total, 0)} PLN a year, `, el('span', { class: 'mg-change', text: change(100 * (p.bill.total / home.today.total - 1)) }), ' against today']),
                    el('ul', { class: 'mg-legal' }, p.legal.map((c) => el('li', { class: c.ok ? 'mg-yes' : 'mg-no', text: `${c.text}: ${c.value}` })))]);
            })),
            bars({ title: 'What the household pays in a year (PLN)', names: ['Energy', 'Network and subscription', 'Fees', 'VAT'], unit: 'PLN', digits: 0,
                rows: [{ label: 'Today, tariff G11', parts: parts(home.today) }, ...FORMS.map((k) => ({ label: prices[k].name, parts: parts(home[k]), best: k === settlement }))] }),
            ...this._table('homes'), ...this._table('per_kwh'), ...this._table('parts'),
            el('p', { class: 'emap-note', style: 'max-width:1000px', text: 'The regulated tariff for households is below the market price for 2027, so a household gains less than a business, which buys at the market price. All customers of the microgrid pay the same for energy here. "Energy" covers the plants, the battery, the grid works and what is bought from the grid.' })
        ];
    }

    _energy() {
        const { duration, goal, energy: e } = this.result;
        return [
            el('div', { class: 'owf-row' }, [this._weeks(), durationChart(duration, goal.limit)]), monthChart(this.result.monthly), ...this._table('energy'), ...this._table('months'),
            el('p', { class: 'emap-note', style: 'max-width:1000px', text: `The operation is optimised for the lowest cost: the battery waits for the hours in which electricity is dear. A simple controller that stores every surplus at once would reach ${fmt(e.simple_control_pct, 0)} % own supply with the same plants.` })
        ];
    }

    _heat() {
        const { heat: h, homes, prices } = this.result;
        const rows = [{ label: 'Gas boiler', parts: [h.gas_bill] }, { label: 'Heat pump, tariff today', parts: [h.bill.today] }, ...FORMS.map((k) => ({ label: `Heat pump, ${prices[k].name.toLowerCase()}`, parts: [h.bill[k]], best: k === this.result.settlement }))];
        return [
            this._tiles([['New heat pumps', fmt(h.pumps, 0), 'in single-family houses'], ['Electricity for them', `${fmt(h.electricity_gwh, 1)} GWh/a`, `for ${fmt(h.gwh, 0)} GWh of heat`], ['Seasonal performance', fmt(h.spf, 1), 'heat per kWh of electricity'],
                ['Cost for the owners', million(h.pumps * h.capex_house), `${fmt(h.capex_house, 0)} PLN a house`], ['CO₂ against gas', `${fmt(-h.co2_t, 0)} t/a`, 'with the electricity they take from the grid']]),
            bars({ title: `Heating a house with ${fmt(h.kwh, 0)} kWh of heat a year (PLN, with VAT)`, rows, unit: 'PLN', digits: 0 }),
            el('p', { class: 'emap-note', style: 'max-width:1000px', text: `A house with a heat pump uses ${fmt(homes[1].kwh, 0)} kWh of electricity a year. The heat pumps may shift ${fmt(h.buffer_h, 0)} hours of their load: compare "Heat pumps without heat storage" under "Goals compared".` }),
            ...this._table('homes')
        ];
    }

    _variants() {
        const ok = this.result.variants.filter((v) => v.possible);
        const { settlement } = this.result;
        return [
            el('p', { class: 'emap-note', style: 'max-width:1000px', text: 'The same commune with other goals. More own supply needs more storage for ever fewer hours, so the price rises steeply near the end. With a goal of own supply the commune sells at most as much as it buys. These rows are calculated in steps of three hours and differ slightly from the design.' }),
            ...this._table('variants'),
            bars({ title: 'Investment (million PLN)', rows: ok.map((v) => ({ label: v.name, parts: [v.capex[settlement] / M] })), unit: '', digits: 0 }),
            bars({ title: 'What a household pays (PLN/kWh, all fees and VAT)', rows: ok.map((v) => ({ label: v.name, parts: [v.per_kwh[settlement]] })), unit: '', digits: 2 })
        ];
    }

    _cost() {
        const { cash, summary: s, grid_price: q } = this.result;
        return [
            this._tiles([['Investment', million(cash.capex), 'after the grant'], ['Saved in a year', million(cash.saving), 'against buying the energy at the market'], ['Net present value', million(cash.npv), 'over the years of the cash flow'],
                ['Return', cash.irr_pct === null ? 'none' : `${fmt(cash.irr_pct, 1)} % a year`, cash.payback_years ? `paid back in ${cash.payback_years} years` : 'not paid back in this time'], s.heat_pump_capex ? ['Heat pumps', million(s.heat_pump_capex), 'paid by the owners of the houses'] : null]),
            ...this._table('investment'),
            el('div', { class: 'owf-row' }, [cashChart(cash.rows), el('div', {}, [...this._table('lcoe'), el('p', { class: 'emap-note', text: `Market price of electricity: ${fmt(q.mean, 0)} PLN/MWh on average, ${fmt(q.solar, 0)} PLN/MWh in the hours of solar generation.` })])])
        ];
    }

    _network() {
        const { plan, checks } = this.result;
        return [
            this._tiles([['Connection point', `${fmt(plan.pcc.kv, 0)}/${fmt(plan.kv, plan.kv % 1 ? 1 : 0)} kV`, plan.pcc.name], ['Transformers', `${plan.sections} × ${fmt(plan.trafo_mva, plan.trafo_mva % 1 ? 1 : 0)} MVA`, 'each with its own busbar'], ['Feeders to the places', `${fmt(plan.cable_km.feeder, 0)} km`, 'length of cable'],
                ['Cables of the plants', `${fmt(plan.cable_km.plant, 0)} km`, null], checks.ik_ka ? ['Short circuit', `${fmt(checks.ik_ka, 1)} kA`, 'highest at a busbar, IEC 60909'] : null]),
            ...(checks.problems.length ? [el('ul', { style: 'max-width:1000px;padding-left:20px' }, checks.problems.map((x) => el('li', { text: x })))] : []),
            ...this._table('load_flow'), ...this._table('sites'), ...this._table('cables')
        ];
    }

    _drawing() {
        const { result } = this;
        return new SingleLinePanel(result, null, {
            store: 'electrisim-microgrid-drawing', title: 'Microgrid', project: `Microgrid ${result.commune.name}`,
            note: 'Drawing set for a report: the single line diagram with switchgear, cables and ratings of every feeder, solar farm and battery, and an equipment schedule. The PDF and SVG are vector drawings; SVG and PNG can be placed in Word.',
            warning: result.checks.ik_ka ? null : 'The short-circuit current could not be calculated, so the circuit breakers have no breaking current.',
            sheets: (options) => microgridSheets(result, options)
        }).render();
    }

    _outage() {
        const { outage: o } = this.result;
        return [
            el('p', { style: 'max-width:1000px', text: `If the grid fails, half of all outages can be bridged for ${fmt(o.curve_median_h, 0)} hours with ${fmt(o.critical_pct, 0)} % of the load, and for ${fmt(o.full_median_h, 0)} hours with the full load. The outage was started in every hour of the year, with the energy the battery holds then.` }),
            outageChart(o), ...this._table('outage'),
            el('p', { class: 'emap-note', style: 'max-width:1000px', text: 'This needs grid-forming battery inverters, a switch at the connection point, and loads that can be switched off. Protection has to work with the low fault current of inverters: check it with Short Circuit and Protection Coordination.' })
        ];
    }

    _assumptions() {
        return [el('h4', { text: 'Assumptions and limits' }), el('ul', { style: 'max-width:1000px;padding-left:20px;margin:0' }, this.result.assumptions.map((r) => el('li', { text: r })))];
    }
}

