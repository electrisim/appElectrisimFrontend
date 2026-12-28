/** Charts of the Microgrid Design that the shared ones (owfDesign/designCharts.js) do not cover. */
import { BOX, H, SERIES, W, fmt, frame, legend, s, ticks, timeChart } from '../owfDesign/designCharts.js?v=0c9770cf65';

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const INK = '#191919';
const [LOCAL, GRID_BLUE, SOLD, LOST] = [SERIES[3], SERIES[0], SERIES[2], '#9aa5b1'];

/** What each month uses, up: from the commune and from the grid; what is left over, down: sold and curtailed. GWh */
export function monthRows(monthly) {
    return MONTHS.map((name, i) => {
        const demand = monthly.load[i] + monthly.heat[i];
        const grid = monthly.import[i];
        return { name, demand, grid, local: Math.max(0, demand - grid), sold: monthly.export[i], lost: monthly.curtailed[i] };
    });
}

export function monthChart(monthly) {
    const rows = monthRows(monthly);
    const y = ticks(-Math.max(...rows.map((r) => r.sold + r.lost), 0.01), Math.max(...rows.map((r) => r.demand)), 6);
    const c = frame('Demand and surplus of each month', { lo: 0, hi: 12, values: [] }, y, 'Month', 'Energy (GWh)');
    const slot = (W - BOX.left - BOX.right) / 12;
    const width = Math.min(26, slot - 8);
    rows.forEach((r, i) => {
        const x = BOX.left + slot * i + (slot - width) / 2;
        const block = (from, to, color) => {
            const [top, bottom] = [c.Y(Math.max(from, to)), c.Y(Math.min(from, to))];
            if (bottom - top > 0.3) c.svg.append(s('rect', { x, y: top + 0.5, width, height: Math.max(0.3, bottom - top - 1), fill: color, rx: 1.5 }));
        };
        block(0, r.local, LOCAL);
        block(r.local, r.demand, GRID_BLUE);
        block(0, -r.sold, SOLD);
        block(-r.sold, -r.sold - r.lost, LOST);
        c.svg.append(s('text', { x: x + width / 2, y: H - BOX.bottom + 15, 'text-anchor': 'middle', fill: '#666' }, r.name));
        const hit = s('rect', { x: BOX.left + slot * i, y: BOX.top, width: slot, height: H - BOX.top - BOX.bottom, fill: 'transparent' });
        hit.addEventListener('mousemove', (e) => c.show(e, `${r.name}\nDemand: ${fmt(r.demand, 1)} GWh\nfrom the commune: ${fmt(r.local, 1)} GWh\nfrom the grid: ${fmt(r.grid, 1)} GWh\nSold: ${fmt(r.sold, 1)} GWh\nCurtailed: ${fmt(r.lost, 1)} GWh`));
        hit.addEventListener('mouseleave', c.hide);
        c.svg.append(hit);
    });
    c.svg.append(s('line', { x1: BOX.left, x2: W - BOX.right, y1: c.Y(0), y2: c.Y(0), stroke: INK }));
    c.figure.append(legend([['Demand served by the commune', LOCAL], ['Demand served by the grid', GRID_BLUE], ['Surplus sold', SOLD], ['Curtailed', LOST]]), c.svg, c.tip);
    return c.figure;
}

/** One week hour by hour. week: { name, week, series } of the result */
export function weekChart(week) {
    const { series: q } = week;
    const hours = q.load.map((_, i) => i);
    const sum = (...keys) => hours.map((i) => keys.reduce((a, k) => a + q[k][i], 0));
    const from = new Date(Date.UTC(2025, 0, 1 + 7 * week.week));
    const day = from.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
    return timeChart({
        title: `${week.name}, from ${day}`, time: hours, xLabel: 'Hour of the week', yLabel: 'Power (MW)', digits: 1, xDigits: 0,
        series: [{ name: 'Demand', values: sum('load', 'heat'), color: INK }, { name: 'Local generation', values: sum('fixed', 'field', 'roof', 'wind', 'biogas').map((v, i) => v - q.curtailed[i]), color: LOCAL },
            { name: 'Battery, + gives', values: hours.map((i) => q.discharge[i] - q.charge[i]), color: SERIES[2] }, { name: 'Grid, + gives', values: hours.map((i) => q.import[i] - q.export[i]), color: GRID_BLUE }]
    });
}

/** Exchange with the grid, sorted by size, without and with the microgrid. */
export function durationChart({ before, after }, limit) {
    const time = before.map((_, i) => i / (before.length - 1) * 100);
    return timeChart({
        title: 'Exchange with the grid over the hours of a year', time, xLabel: 'Share of the hours (%)', yLabel: 'Import (+) and export (−) in MW', digits: 1, xDigits: 0, limits: [[limit, 'Connection power']], limitDigits: 0,
        series: [{ name: 'Without new plants', values: before, color: '#8a949e' }, { name: 'With the microgrid', values: after, color: GRID_BLUE }]
    });
}

/** Share of the outages that are bridged, over their length. */
export function outageChart({ curve, full, critical_pct: critical }) {
    const names = curve.map(([h]) => `${h} h`);
    const y = ticks(0, 100, 5);
    const c = frame('Outages the microgrid bridges on its own', { lo: 0, hi: names.length, values: [] }, y, 'Length of the outage', 'Share of all outages (%)');
    const slot = (W - BOX.left - BOX.right) / names.length;
    const width = Math.min(20, slot / 2 - 5);
    names.forEach((name, i) => {
        const x = BOX.left + slot * i + slot / 2;
        [[curve[i][1], SERIES[0], -width - 1], [full[i][1], SERIES[1], 1]].forEach(([v, color, dx]) => c.svg.append(s('rect', { x: x + dx, y: c.Y(v), width, height: Math.max(0, c.Y(0) - c.Y(v)), fill: color, rx: 2 })));
        c.svg.append(s('text', { x, y: H - BOX.bottom + 15, 'text-anchor': 'middle', fill: '#666' }, name));
        const hit = s('rect', { x: BOX.left + slot * i, y: BOX.top, width: slot, height: H - BOX.top - BOX.bottom, fill: 'transparent' });
        hit.addEventListener('mousemove', (e) => c.show(e, `Outage of ${name}\n${fmt(critical, 0)} % of the load: ${fmt(curve[i][1], 0)} %\nFull load: ${fmt(full[i][1], 0)} %`));
        hit.addEventListener('mouseleave', c.hide);
        c.svg.append(hit);
    });
    c.figure.append(legend([[`${fmt(critical, 0)} % of the load`, SERIES[0]], ['Full load', SERIES[1]]]), c.svg, c.tip);
    return c.figure;
}

export function cashChart(rows) {
    let total = 0;
    const values = rows.map((v) => { total += v / 1e6; return total; });
    return timeChart({ title: 'Cash flow, added up over the years', time: rows.map((_, i) => i), xLabel: 'Year', yLabel: 'Million PLN', digits: 0, xDigits: 0, series: [{ name: 'Added up', values }] });
}
