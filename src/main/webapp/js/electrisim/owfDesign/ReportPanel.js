/** Offshore Wind Farm Design: tab "Word report". Title data, comments, and the document with drawings and charts as pictures. */
import { checkField, el, textField } from '../map/mapDom.js?v=f81fa3089c';
import { DOCX_MIME } from '../utils/docxWriter.js?v=3de1258aba';
import { barsChart, cableChart, harmonicChart, timeChart } from './designCharts.js?v=1334011d20';
import { COST_NAMES, LCC_PARTS, LOSS_NAMES, inrushChart, optionName, technologyChart } from './designReport.js?v=3514d63861';
import { capability, currentChart, hardestPlace } from './CompliancePanel.js?v=ecc19642a0';
import { furtherChart, hardestLevel } from './FurtherPanel.js?v=23baf4528b';
import { reported } from './furtherStudies.js?v=e587824ca9';
import { loadChart } from './loadProfile.js?v=4101333f79';
import { characteristic, profileChart, topOfGroups } from './CableLoadingPanel.js?v=6aa2d2fdae';
import { DRAWING_STORE, sheetToPng } from './SingleLinePanel.js?v=9c4e78be50';
import { singleLineSheets } from './singleLine.js?v=850c91fe65';
import { buildStation, stationReport } from './onshore/station.js?v=fbee40e647';
import { stationSheets } from './onshore/drawing.js?v=3ac97c088a';
import { stationPictures } from './onshore/scene.js?v=c58acce5c9';
import { PICTURE_CREDIT } from './onshore/groundPicture.js?v=2a30ffb828';
import { COMMENT_FIELDS, buildWordReport, commentary } from './wordReport.js?v=8865811889';

const STORE = 'electrisim-owf-report';
const FIELDS = [['project', 'Project'], ['client', 'Client'], ['number', 'Document number'], ['revision', 'Revision'], ['status', 'Status'], ['drawn', 'Prepared by'], ['checked', 'Checked by'], ['approved', 'Approved by'], ['date', 'Date']];
const CHART_SCALE = 3;          // pixels per unit of the chart

const read = (key) => { try { return JSON.parse(localStorage.getItem(key) || 'null') || {}; } catch (e) { return {}; } };

/** The drawing of a chart as a PNG. */
async function chartPicture(figure) {
    const svg = figure?.querySelector('svg');
    if (!svg) return null;
    const [, , width, height] = svg.getAttribute('viewBox').split(/\s+/).map(Number);
    // the legend is HTML: it is drawn above the chart
    const items = [...figure.querySelectorAll('.owf-legend > span')].map((s) => ({ text: s.textContent, line: s.firstChild.className, color: s.firstChild.style.borderColor || s.firstChild.style.background }));
    const node = (tag, attrs, text) => { const n = document.createElementNS('http://www.w3.org/2000/svg', tag); Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, v)); if (text) n.textContent = text; return n; };
    const top = items.length ? 24 : 0;
    const out = node('svg', { xmlns: 'http://www.w3.org/2000/svg', width: width * CHART_SCALE, height: (height + top) * CHART_SCALE, viewBox: `0 0 ${width} ${height + top}`, 'font-family': 'Arial, sans-serif', 'font-size': 12 });
    out.append(node('rect', { width, height: height + top, fill: '#ffffff' }));
    let x = 58;
    items.forEach((i) => {
        if (i.line) out.append(node('line', { x1: x, x2: x + 18, y1: 11, y2: 11, stroke: i.color, 'stroke-width': 2, ...(i.line.includes('dash') ? { 'stroke-dasharray': '5 3' } : {}) }));
        else out.append(node('rect', { x, y: 6, width: 14, height: 10, fill: i.color }));
        out.append(node('text', { x: x + 23, y: 15, fill: '#333333' }, i.text));
        x += 23 + 6.4 * i.text.length + 18;
    });
    const g = node('g', { transform: `translate(0 ${top})` });
    [...svg.childNodes].forEach((c) => g.append(c.cloneNode(true)));
    out.append(g);
    const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(out)], { type: 'image/svg+xml' }));
    try {
        const image = new Image();
        await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = () => reject(new Error('a chart could not be drawn')); image.src = url; });
        const canvas = el('canvas', { width: width * CHART_SCALE, height: (height + top) * CHART_SCALE });
        canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise((resolve) => { canvas.toBlob(resolve, 'image/png'); });
        return { data: new Uint8Array(await blob.arrayBuffer()), width: canvas.width, height: canvas.height };
    } finally {
        URL.revokeObjectURL(url);
    }
}

/** Every picture of the report. */
export async function reportPictures(result, request, { meta = {}, drawings = true } = {}) {
    const { checks: c, energy: e, cable_loading: loads, interlink: link } = result;
    const single = (source, names, factor) => Object.entries(source).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ label: names[k] || k, parts: [v * factor] }));
    const out = {};
    const chart = async (key, make) => { try { out[key] = await chartPicture(make()); } catch (err) { console.warn(`Report: chart ${key}`, err); } };
    if (drawings) {
        const sheets = singleLineSheets(result, request, { meta, turbines: request?.site?.turbines || [] }).filter((s) => !/schedule/i.test(s.title));
        out.drawings = [];
        for (const s of sheets) {
            const blob = await sheetToPng(s, 3600 / (s.width / 25.4));
            out.drawings.push({ title: s.title, picture: { data: new Uint8Array(await blob.arrayBuffer()), width: s.width, height: s.height } });
        }
    }
    await chart('options', () => barsChart({ title: '', rows: result.alternatives.slice(0, 10).map((a) => ({ label: optionName(a), best: a.chosen, parts: LCC_PARTS.map(([k]) => a[k] / 1000) })), names: LCC_PARTS.map((p) => p[1]), unit: 'M€' }));
    if (link?.rows.some((r) => !r.reason)) {
        await chart('interlinks', () => barsChart({ title: '', unit: 'M€', digits: 1, names: ['Value of the energy saved', 'Cost with operation'], rows: link.rows.filter((r) => !r.reason).flatMap((r) => [
            { label: `${r.kv} kV: energy saved`, parts: [r.pv_saved / 1000] }, { label: `${r.kv} kV: cost`, parts: [0, r.pv_cost / 1000] }]) }));
    }
    if (loads) {
        await chart('loading', () => cableChart({ title: '', rows: loads.rows }));
        await chart('levels', () => characteristic(loads, topOfGroups(loads.rows).slice(0, 4)));
        const top = loads.profiles.reduce((a, b) => (Math.max(...b.full_ka) > Math.max(...a.full_ka) ? b : a));
        out.profile = { title: `Export circuit ${top.circuit}, the one with the highest current: current along the cable from the shore to the sea`, picture: await chartPicture(profileChart(top)) };
    }
    const load = result.cable_load_profile;
    if (load) await chart('load', () => loadChart(load.events, load.series_hours ? request?.cable_load?.series || [] : [], ''));
    const place = hardestPlace(c);
    for (const kind of ['pq', 'uq']) {
        if (c[kind]?.curve) await chart(kind, () => capability(c[kind], kind, ''));
        if (place && c[kind]?.currents?.highest[place]) await chart(`current_${kind}`, () => currentChart(c[kind], kind, place, ''));
    }
    if (c.ampacity?.curves?.length) {
        const x = c.ampacity.curves.reduce((a, b) => (Math.max(...b.conductor_c) > Math.max(...a.conductor_c) ? b : a));
        out.temperature = { title: `${x.where}, the warmest place: conductor temperature during the load event`, picture: await chartPicture(timeChart({ title: '', time: x.hours, xLabel: 'Time (h)', yLabel: 'Conductor (°C)', digits: 0, series: [{ name: 'Conductor', values: x.conductor_c }], limits: [[90, 'Limit in °C:']] })) };
    }
    const technology = technologyChart(result.technology);
    if (technology) await chart('technology', () => timeChart({ ...technology, title: '' }));
    const inrush = inrushChart(c.rvc);
    if (inrush) await chart('inrush', () => timeChart({ ...inrush, title: '' }));
    if (c.stability?.series?.length) await chart('stability', () => timeChart({ title: '', time: c.stability.time, series: c.stability.series, xLabel: 'Time (s)', yLabel: 'Voltage (pu)' }));
    if (c.harmonics?.orders?.length) {
        const filter = !!c.harmonics.filter;
        const alone = (key) => harmonicChart({ title: '', yLabel: 'Voltage (% of nominal)', valueName: key === 'combined_pct' ? 'With the wind farm, without a filter' : 'With the wind farm and the filter', beforeName: 'Background alone', limitName: 'Planning level',
            rows: c.harmonics.orders.map((r) => ({ order: r.order, value: r[key], before: r.background_pct, limit: r.planning_pct })) });
        await chart('background', () => alone('combined_pct'));
        if (filter) await chart('filtered', () => alone('filter_combined_pct'));
        await chart('harmonics', () => harmonicChart({ title: '', yLabel: 'Voltage (% of nominal)', valueName: filter ? 'Farm with filter' : 'Farm', limitName: 'Limit for the farm', rows: c.harmonics.orders.map((r) => ({ order: r.order, value: filter ? r.filter_owf_pct : r.owf_pct, limit: r.limit_pct })) }));
    }
    out.further = {};
    for (const x of reported(result)) {
        const level = hardestLevel(x);
        const drawn = furtherChart(x, level, '');
        if (drawn) out.further[x.id] = { title: `${x.name}: ${x.kind === 'pq' ? `at ${level.name}, the voltage with the smallest reserve` : `at ${level.name}`}`, picture: await chartPicture(drawn) };
    }
    await chart('losses', () => barsChart({ title: '', rows: single(e.losses_mwh, LOSS_NAMES, 0.001), unit: 'GWh', digits: 1 }));
    await chart('capex', () => barsChart({ title: '', rows: single({ ...result.capex, offshore_platforms: 0 }, COST_NAMES, 0.001), unit: 'M€', digits: 1 }));
    return out;
}

const asPicture = async (canvas) => ({ data: new Uint8Array(await (await new Promise((resolve) => { canvas.toBlob(resolve, 'image/png'); })).arrayBuffer()), width: canvas.width, height: canvas.height });

/** Drawings and 3D pictures of the onshore substation; a browser without WebGL gives the drawings only. */
export async function substationPictures(station, meta, poland) {
    const sheets = stationSheets(station, { meta, paper: 'A3', poland }).filter((s) => !/schedule/i.test(s.title));
    const out = { drawings: [], views: [] };
    for (const s of sheets) {
        const blob = await sheetToPng(s, 3600 / (s.width / 25.4));
        out.drawings.push({ title: s.title, picture: { data: new Uint8Array(await blob.arrayBuffer()), width: s.width, height: s.height } });
    }
    try {
        const list = [['overview', 'The onshore substation on its plot'], ['machines', 'Transformers and switchgear of the onshore substation']];
        const views = await stationPictures(station, list.map(([k]) => k), { width: 1800, height: 1000 });
        for (const [i, canvas] of views.entries()) out.views.push({ title: `${list[i][1]}${views.satellite ? `. ${PICTURE_CREDIT}` : ''}`, picture: await asPicture(canvas) });
    } catch (err) { console.warn('Report: 3D pictures of the onshore substation', err); }
    return out;
}

export class ReportPanel {
    constructor(result, actions) {
        this.result = result;
        this.actions = actions;
        const saved = read(STORE);
        this.meta = { revision: '0', status: 'Preliminary design', ...(read(DRAWING_STORE).meta || {}), ...saved.meta, date: new Date().toISOString().slice(0, 10) };
        this.comments = { ...saved.comments };
        this.drawings = true;
        this.substation = true;
    }

    render() {
        const area = ([key, label, hint]) => el('label', { class: 'emap-field' }, [el('span', { text: label }), el('textarea', { rows: 3, placeholder: hint, style: 'width:100%;font:inherit;padding:6px;border:1px solid #c5ced6;border-radius:4px;resize:vertical',
            text: this.comments[key] || '', oninput: (e) => { this.comments[key] = e.target.value; this._keep(); } })]);
        const auto = commentary(this.result);
        this.button = el('button', { type: 'button', class: 'emap-primary', text: 'Write the Word report', onclick: () => this._write() });
        this.message = el('span', { class: 'emap-note', role: 'status', style: 'margin:0;align-self:center' });
        return [
            el('p', { class: 'emap-note', style: 'max-width:1080px', text: 'A Word document (.docx) with the assumptions, the design with its drawings, the options, the results of every study with charts and tables, comments and recommendations, and the input data in the appendix. You can edit it in Word.' }),
            el('div', { class: 'owf-sld-form' }, FIELDS.map(([key, label]) => textField(label, this.meta[key], (v) => { this.meta[key] = v; this._keep(); }))),
            el('h4', { text: 'Your comments' }), el('p', { class: 'emap-note', text: 'Optional. They stand in the chapter of the same name, marked as comments.' }),
            el('div', { style: 'max-width:1080px' }, COMMENT_FIELDS.map(area)),
            checkField('With the single line diagram and the array cable drawings, on A3 pages', this.drawings, (v) => { this.drawings = v; }),
            this.actions.stationPlace() ? checkField('With the onshore substation: layout, sections, equipment and 3D pictures', this.substation, (v) => { this.substation = v; }) : null,
            el('div', { class: 'owf-actions' }, [this.button, this.message]),
            el('h4', { text: 'Comments the report adds from the results' }),
            ...[['Design', auto.design], ['Options', auto.options], ['Cables', auto.cables], ['Reactive power', auto.reactive], ['Recommendations', auto.recommendations]].filter(([, x]) => x.length)
                .flatMap(([title, rows]) => [el('b', { text: title }), el('ul', { style: 'max-width:1000px;padding-left:20px;margin:2px 0 10px' }, rows.map((r) => el('li', { text: r })))])
        ].filter(Boolean);
    }

    _keep() {
        const { date, ...meta } = this.meta;
        void date;
        try { localStorage.setItem(STORE, JSON.stringify({ meta, comments: this.comments })); } catch (e) { /* the report works without it */ }
    }

    async _write() {
        this.button.disabled = true;
        this.message.textContent = 'Drawing the pictures and writing the document…';
        await new Promise((resolve) => { setTimeout(resolve, 30); });            // the message first
        try {
            const request = this.actions.request();
            const pictures = await reportPictures(this.result, request, { meta: this.meta, drawings: this.drawings });
            if (this.substation) await this.actions.stationReady();
            const place = this.substation ? this.actions.stationPlace() : null;
            const built = place ? buildStation(this.result, request, place, this.actions.station()) : null;
            if (built) pictures.substation = await substationPictures(built, this.meta, this.actions.poland());
            const doc = buildWordReport({ result: this.result, request, inputs: this.actions.inputs(), meta: this.meta, comments: this.comments, pictures, station: built ? stationReport(built) : null });
            const name = [this.meta.number || 'offshore-wind-farm-design-report', this.meta.revision ? `rev-${this.meta.revision}` : ''].filter(Boolean).join('-').replace(/[^\w.-]+/g, '-');
            const a = el('a', { href: URL.createObjectURL(new Blob([await doc.bytes()], { type: DOCX_MIME })), download: `${name}.docx` });
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 5000);
            this.message.textContent = 'Saved to your downloads. In Word, right-click the table of contents and choose "Update Field" for the page numbers.';
        } catch (err) {
            console.error('Offshore Wind Farm Design: Word report', err);
            this.message.textContent = `The report could not be written: ${err.message}`;
        } finally {
            this.button.disabled = false;
        }
    }
}
