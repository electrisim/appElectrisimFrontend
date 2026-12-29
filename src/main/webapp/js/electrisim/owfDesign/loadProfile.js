/**
 * Offshore Wind Farm Design: the load of the cables over time as a chart, for the input data, the results and the report.
 * The load events are those of the server (cable_dynamic_rating.py, owf_design_electrisim._load_over_time).
 */
import { timeChart } from './designCharts.js?v=1334011d20';

const EVENTS = {
    tb610_worst_case: [{ before_pu: 0.7, steps: [[0.83, 1000], [0.95, 120], [1, 80]] }],
    tb610_two_cases: [{ before_pu: 0.8, steps: [[1, 100]] }, { before_pu: 0.5, steps: [[1, 100]] }],
    continuous: [{ before_pu: 1, steps: [] }]
};

/** Gamma function for x from 1 to 2, which is all the Weibull distribution needs here (Abramowitz and Stegun 6.1.36). */
const gamma = (x) => [0.035868343, -0.193527818, 0.482199394, -0.756704078, 0.918206857, -0.897056937, 0.988205891, -0.577191652, 1].reduce((a, c) => a * (x - 1) + c, 0);

/** Root mean square output of the wind farm over a year (per unit), for the mean wind speed and the Weibull shape factor. */
export function rmsOutput(mean, k, cutIn = 3, rated = 11, cutOut = 25) {
    const c = mean / gamma(1 + 1 / k);
    let [sum, all] = [0, 0];
    for (let v = 0.025; v < 40; v += 0.05) {
        const w = (k / c) * (v / c) ** (k - 1) * Math.exp(-((v / c) ** k));
        const p = v < cutIn || v > cutOut ? 0 : v < rated ? (v ** 3 - cutIn ** 3) / (rated ** 3 - cutIn ** 3) : 1;
        sum += w * p * p;
        all += w;
    }
    return Math.sqrt(sum / all);
}

/** The load events of the form: [{ before_pu, steps: [[load_pu, hours]] }]; none for hourly values from a file. */
export function loadEvents(load, wind) {
    if (load.profile === 'custom') return [{ before_pu: load.preload_pu, steps: load.steps.filter(([p, h]) => Number.isFinite(p) && h > 0) }];
    const events = EVENTS[load.profile] || [];
    if (load.profile !== 'tb610_worst_case') return events;
    // the load before the event is that of a normal year at the site, at least the value of the example in TB 610
    const rms = Number(rmsOutput(Number(wind.mean_ms), Number(wind.k)).toFixed(3));
    return rms > events[0].before_pu ? [{ ...events[0], before_pu: Math.min(rms, 0.83) }] : events;
}

const hours = (h) => (h >= 48 ? `${Number((h / 24).toFixed(1))} days` : `${Number(h.toFixed(1))} h`);

/** What the event does, in one sentence. */
export function describeLoad(events) {
    return events.map(({ before_pu: before, steps }) => (steps.length
        ? `${Number(before.toFixed(3))} pu for a long time, then ${steps.map(([p, h]) => `${p} pu for ${h} h`).join(', ')} (${hours(steps.reduce((a, s) => a + s[1], 0))} in total)`
        : `${before} pu all the time`)).join('; or ');
}

/** Data for timeChart(): the load over time as steps. null without a load. */
export function loadChartData(events, series = [], title = 'Load of the cables over time') {
    const common = { title, yLabel: 'Load (pu of full wind power)', digits: 2, xDigits: 0 };
    if (series.length) {
        // at most 400 places: the average and the highest value between two of them
        const top = Math.max(...series.reduce((a, v, i) => { a[i % 400] = Math.max(a[i % 400] || 0, v); return a; }, []));
        if (!(top > 0)) return null;
        const size = Math.max(1, Math.ceil(series.length / 400));
        const bins = Array.from({ length: Math.ceil(series.length / size) }, (_, i) => series.slice(i * size, (i + 1) * size));
        const values = [{ name: size > 1 ? `Average of ${size} h` : 'Load', values: bins.map((b) => b.reduce((a, v) => a + v, 0) / b.length / top) }];
        if (size > 1) values.unshift({ name: `Highest hour in ${size} h`, values: bins.map((b) => Math.max(...b) / top), color: '#b9cfe8' });
        return { ...common, time: bins.map((_, i) => i * size), xLabel: 'Time (h)', series: values };
    }
    if (!events.length) return null;
    const length = Math.max(...events.map((e) => e.steps.reduce((a, s) => a + s[1], 0))) || 1000;
    const lead = 0.12 * length;                     // part of the long time before the event
    const at = (e, t) => {
        let end = 0;
        if (t <= 0) return e.before_pu;
        for (const [p, h] of e.steps) { end += h; if (t <= end + 1e-9) return p; }
        return e.steps.length ? null : e.before_pu;
    };
    // two points at every step, one on each side of it
    const steps = [...new Set(events.flatMap((e) => e.steps.reduce((a, s) => [...a, a[a.length - 1] + s[1]], [0])))].filter((t) => t < length);
    const time = [-lead, ...steps.flatMap((t) => [t, t + 1e-6 * length]), length];
    return { ...common, time: time.map((t) => t + lead), xLabel: 'Time (h)',
        series: events.map((e, i) => ({ name: events.length > 1 ? `Case ${i + 1}: before it ${e.before_pu} pu` : 'Load', values: time.map((t) => at(e, t)) })) };
}

/** The chart, or null. */
export const loadChart = (...args) => { const data = loadChartData(...args); return data && timeChart(data); };

/** Table of the report: case, part, load, duration. */
export function loadRows(events) {
    return events.flatMap((e, i) => [[events.length > 1 ? `Case ${i + 1}` : 'Load event', 'Before it, for a long time', e.before_pu, null],
        ...e.steps.map(([p, h], k) => [events.length > 1 ? `Case ${i + 1}` : 'Load event', `Step ${k + 1}`, p, h])]);
}
