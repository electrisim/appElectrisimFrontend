/**
 * Offshore Wind Farm Design: the drawing set for a report. Sheets: overall single line diagram with switchgear and ratings,
 * array cable system with every turbine, and the equipment schedule. Symbols after IEC 60617.
 * No DOM access; checked by scripts/owf-single-line.test.js.
 */
import { Sheet, textWidth } from '../utils/vectorDrawing.js?v=ecaa69fcf6';

export const PAPER = { A3: [420, 297], A2: [594, 420], A1: [841, 594], A0: [1189, 841] };
const MARGIN = { left: 20, other: 10 };             // ISO 5457: room for binding on the left
const STRIP = 88;                                   // symbols, notes and title block on the right
const SMALLEST = 0.77;                              // the smallest scale of the drawing that stays readable
export const [THIN, WIRE, BUS] = [0.25, 0.35, 1.1];
export const [S, M, L] = [2.1, 2.35, 2.9];                // text sizes in mm

const g = (v, d = 4) => String(Number(Number(v).toPrecision(d)));
const fix = (v, d) => (Number.isFinite(v) ? v.toFixed(d) : '–');

// ---- ratings of the switchgear -----------------------------------------------------------------------------------------

const UM = [12, 24, 36, 52, 72.5, 100, 123, 145, 170, 245, 300, 362, 420, 550, 800];
const R10 = [630, 800, 1250, 1600, 2000, 2500, 3150, 4000, 5000, 6300, 8000, 10000];
/** Rated voltage of the switchgear (IEC 62271-1) for a nominal voltage. */
export const ratedVoltage = (kv) => UM.find((u) => u >= kv * 1.04) || Math.ceil(kv * 1.1);
/** Rated normal current: the next standard value, at least 1250 A above 50 kV. */
export const ratedCurrent = (amps, kv) => R10.find((i) => i >= amps && (kv < 50 || i >= 1250)) || Math.ceil(amps / 1000) * 1000;

/** What the drawings need, collected from the result of the study and the request it was made for. */
export function drawingData(result, request) {
    const { design: d, layout, checks } = result;
    const amps = (mva, kv) => 1000 * mva / (Math.sqrt(3) * kv);
    const fault = Object.fromEntries((checks.short_circuit?.rows || []).map((r) => [r.where, r]));
    const f = result.network?.frequency || request?.frequency || 50;
    const grid = Object.values(result.network?.elements || {}).find((e) => /^External Grid/.test(e.typ)) || request?.grid || {};
    const kvg = result.summary.grid_kv;
    const cable = (c) => 1000 * c.max_i_ka;
    const bay = (kv, current, where) => {
        const ik = fault[where]?.breaker_ka ?? null;
        return { kv, um: ratedVoltage(kv), ir: ratedCurrent(current, kv), ik, ip: ik ? ik * (f > 55 ? 2.6 : 2.5) : null };
    };
    const main = d.direct || !fault['Onshore substation, grid side'] ? 'Connection point' : 'Onshore substation, grid side';
    const farm = 1.1 * amps(result.summary.installed_mw / 0.95, kvg);
    const onshore = d.hvdc ? 'Onshore converter, AC side' : 'Onshore substation, export side';
    const offshore = d.hvdc ? 'Converter platform, AC side' : 'Offshore substation, export side';
    const array = d.hvdc ? 'Converter platform, array busbar' : 'Offshore substation, array busbar';
    const shore = d.direct ? [kvg, main] : [d.export_kv, onshore];
    const filter = checks.harmonics?.filter;
    return {
        f, kvg, kve: d.export_kv, kva: d.array_kv, kvt: d.trafo_wt.vn_lv_kv, d, layout, summary: result.summary, fault,
        sMax: Number(grid.s_sc_max_mva) || null, sMin: Number(grid.s_sc_min_mva) || null, code: result.summary.code, load: result.cable_load,
        doubleBusbar: d.busbars ? d.busbars.onshore === 'double' : request?.reliability?.sl_busbar !== 'single',
        doubleArray: d.busbars?.offshore === 'double',
        // busbars at the export voltage for all circuits of a substation: 'single' or 'double'; false: every circuit has its own
        exportOn: !d.direct && d.busbars?.onshore_export !== 'block' && d.busbars?.onshore_export || false,
        exportOff: d.busbars?.offshore_export !== 'block' && d.busbars?.offshore_export || false,
        link: (result.interlink?.chosen && { ...result.interlink.rows.find((r) => r.kind === result.interlink.chosen), links: result.interlink.links }) || null,
        turbine: { mw: result.summary.installed_mw / result.summary.turbines, mva: request?.turbine?.sn_mva, ik: request?.turbine?.ik_pu },
        ratings: checks.ampacity?.rows || [],
        filterParts: d.filter_mvar && filter?.parts ? filter.parts : [],
        bays: {
            poc: bay(kvg, d.cables.grid ? cable(d.cables.grid) : farm, 'Connection point'),
            main: bay(kvg, farm, main),
            grid: bay(kvg, d.cables.grid ? cable(d.cables.grid) : farm, main),
            trafoOn: d.trafo_on ? bay(kvg, amps(d.trafo_on.sn_mva, kvg), main) : null,
            trafoLow: d.trafo_on ? bay(d.export_kv, amps(d.trafo_on.sn_mva, d.export_kv), onshore) : null,
            busOn: bay(d.export_kv, 1.1 * amps(result.summary.installed_mw / 0.95, d.export_kv), onshore),
            busOff: bay(d.export_kv, 1.1 * amps(Math.max(...layout.stations.map((s) => s.mw)) / 0.95, d.export_kv), offshore),
            filter: bay(kvg, 1.3 * amps(d.filter_mvar || 1, kvg), main),
            filterReactor: bay(kvg, 1.1 * amps(d.filter_reactor_mvar || 1, kvg), main),
            cableOn: bay(shore[0], cable(d.cables.land || d.cables.landfall || d.cables.sea), shore[1]),
            reactorOn: bay(shore[0], 1.1 * amps(d.reactor_on_mvar || 1, shore[0]), shore[1]),
            statcom: bay(shore[0], 1.1 * amps(d.statcom_mvar || 1, shore[0]), shore[1]),
            cableOff: bay(d.export_kv, cable(d.cables.sea), offshore),
            reactorOff: bay(d.export_kv, 1.1 * amps(d.reactor_off_mvar || 1, d.export_kv), offshore),
            trafoOff: bay(d.export_kv, amps(d.trafo_off.sn_mva, d.export_kv), offshore),
            arrayIn: bay(d.array_kv, amps(d.trafo_off.sn_mva, d.array_kv), array),
            feeder: bay(d.array_kv, Math.max(...d.array_cables.map(cable)), array),
            aux: d.aux ? bay(d.array_kv, amps(d.aux.trafo.sn_mva, d.array_kv), array) : null
        }
    };
}

/** The cables of a string that end at the substation: one, or both ends of a ring. */
export function feedersOf(layout, number, stationId) {
    const own = layout.sections.filter((s) => s.string === number && !s.normally_open);
    const children = new Map();
    own.forEach((s) => children.set(s.to, [...(children.get(s.to) || []), s]));
    const roots = children.get(stationId) || [];
    return roots.map((root, i) => {
        const sections = [];
        const collect = (x) => { sections.push(x); (children.get(x.from) || []).forEach(collect); };
        collect(root);
        return { string: number, name: roots.length > 1 ? `Ring ${number}, end ${'AB'[i] || i + 1}` : `String ${number}`, root, sections, n: sections.length, mw: root.load_mw,
            km: sections.reduce((a, x) => a + x.length_km, 0) };
    });
}

// ---- symbols -------------------------------------------------------------------------------------------------------------

/** Draws along a direction: a counts along it, c across it (to the right of a pen that moves down or up, below one that moves right). */
export class Pen {
    constructor(sheet, x, y, direction, color) {
        Object.assign(this, { sheet, x, y, color, count: null });
        [this.d, this.n] = { down: [[0, 1], [1, 0]], up: [[0, -1], [1, 0]], right: [[1, 0], [0, 1]] }[direction];
    }

    at(a, c = 0) {
        return [this.x + a * this.d[0] + c * this.n[0], this.y + a * this.d[1] + c * this.n[1]];
    }

    draw(points, width = WIRE, more = {}) {
        this.sheet.poly(points.map(([a, c]) => this.at(a, c)), { width, stroke: this.color, ...more });
        return this;
    }

    go(a) {
        [this.x, this.y] = this.at(a);
        return this;
    }

    wire(a) {
        return this.draw([[0, 0], [a, 0]]).go(a);
    }

    dot(r = 0.55) {
        this.sheet.circle(this.x, this.y, r, { width: 0.1, stroke: this.color, fill: this.color });
        return this;
    }

    /** Switch blade between a fixed contact at 1.2 and a hinge at 4.2. */
    _contact() {
        return this.draw([[0, 0], [1.2, 0]]).draw([[1.3, -1.6], [4.2, 0], [5, 0]]);
    }

    disconnector() {
        return this.draw([[1.2, -0.9], [1.2, 0.9]])._contact().go(5);
    }

    breaker(tag) {
        this.draw([[0.55, -0.65], [1.85, 0.65]]).draw([[0.55, 0.65], [1.85, -0.65]])._contact();
        this.sheet.breakers = (this.sheet.breakers || []).concat(tag || 'bay');
        return this.go(5);
    }

    ct() {
        const [x, y] = this.at(1.5);
        this.sheet.circle(x, y, 1, { width: THIN, stroke: this.color });
        return this.draw([[1.5, 1], [1.5, 2.6]], THIN).draw([[1.1, 1.6], [1.9, 2.1]], THIN).wire(3);
    }

    _earth(a, c, side) {
        [[0, 1.1], [0.6, 0.75], [1.2, 0.4]].forEach(([o, h]) => this.draw([[a - h, c + side * o], [a + h, c + side * o]], THIN));
    }

    earthingSwitch(side = -1) {
        this.draw([[0, 0], [0, side * 1.5]], THIN).draw([[-0.6, side * 1.5], [0.6, side * 1.5]], THIN).draw([[-1.2, side * 1.7], [0, side * 4], [0, side * 5]], THIN);
        this._earth(0, side * 5, side);
        return this;
    }

    arrester(side = -1) {
        this.draw([[0, 0], [0, side * 1.4]], THIN).draw([[-0.7, side * 1.4], [0.7, side * 1.4], [0.7, side * 3.9], [-0.7, side * 3.9]], THIN, {}).draw([[-0.7, side * 3.9], [-0.7, side * 1.4]], THIN)
            .draw([[0, side * 1.4], [0, side * 3]], THIN).draw([[-0.4, side * 2.3], [0, side * 3], [0.4, side * 2.3]], THIN).draw([[0, side * 3.9], [0, side * 5]], THIN);
        this._earth(0, side * 5, side);
        return this;
    }

    sealingEnd() {
        this.sheet.poly([[0, -1.2], [2.2, 0], [0, 1.2]].map(([a, c]) => this.at(a, c)), { width: THIN, stroke: this.color, fill: '#ffffff' }, true);
        return this.go(2.2);
    }

    /** The other end of a cable, seen from the cable. */
    sealingStart() {
        this.sheet.poly([[0, 0], [2.2, -1.2], [2.2, 1.2]].map(([a, c]) => this.at(a, c)), { width: THIN, stroke: this.color, fill: '#ffffff' }, true);
        return this.go(2.2);
    }

    /** Two windings; vectors: e.g. ['YN', 'D'], colours of the sides, regulated: tap changer on the first side. Length 13. */
    transformer(vectors, colors, regulated, r = 4) {
        const { sheet } = this;
        const centres = [r, 2.5 * r];
        centres.forEach((a, i) => {
            const [x, y] = this.at(a);
            sheet.circle(x, y, r, { width: WIRE, stroke: colors[i] });
            const k = r / 4;
            const o = (i ? 0.45 : -0.45) * r * (this.d[1] || this.d[0]);
            const [mx, my] = [x + (this.d[0] ? o : 0), y + (this.d[1] ? o : 0)];
            const v = vectors[i] || '';
            const pen = { width: THIN, stroke: colors[i] };
            if (/^Z/i.test(v)) sheet.poly([[mx - 0.9 * k, my - 1.1 * k], [mx + 0.9 * k, my - 1.1 * k], [mx - 0.9 * k, my + 1.1 * k], [mx + 0.9 * k, my + 1.1 * k]], pen);
            else if (/^D/i.test(v)) sheet.poly([[mx, my - 1.2 * k], [mx + 1.2 * k, my + 0.85 * k], [mx - 1.2 * k, my + 0.85 * k]], pen, true);
            else {
                [[-1.05, -0.9], [1.05, -0.9], [0, 1.35]].forEach(([a1, b1]) => sheet.line(mx, my, mx + a1 * k, my + b1 * k, pen));
                if (/N/i.test(v)) {
                    // earthed neutral to the left of the winding
                    const ex = x - 1.55 * r;
                    sheet.poly([[mx, my], [ex, my], [ex, my + 1.4 * k]], pen);
                    [[0, 1], [0.55, 0.65], [1.1, 0.3]].forEach(([oy, h]) => sheet.line(ex - h * k, my + (1.4 + oy) * k, ex + h * k, my + (1.4 + oy) * k, pen));
                }
            }
        });
        if (regulated) {
            const [x, y] = this.at(centres[0]);
            const [a, b] = [[x - 0.95 * r, y + 0.95 * r], [x + 1.15 * r, y - 1.15 * r]];
            sheet.line(...a, ...b, { width: THIN, stroke: colors[0] });
            sheet.poly([[b[0] - 1.5, b[1] + 0.5], b, [b[0] - 0.5, b[1] + 1.5]], { width: THIN, stroke: colors[0] });
        }
        this.color = colors[1];
        return this.go(3.5 * r);
    }

    reactor() {
        for (let i = 0; i < 4; i++) {
            const [x, y] = this.at(1.2 + 2 * i);
            this.sheet.arc(x, y, 1, -90, 90, { width: WIRE, stroke: this.color });
        }
        this.draw([[0, 0], [0.2, 0]]).go(8.2).wire(1.2);
        return this.ground();
    }

    ground() {
        [[0, 1.6], [0.7, 1.05], [1.4, 0.5]].forEach(([o, h]) => this.draw([[o, -h], [o, h]], THIN));
        return this.go(1.4);
    }

    capacitor() {
        return this.draw([[0, 0], [1, 0]]).draw([[1, -1.8], [1, 1.8]]).draw([[1.9, -1.8], [1.9, 1.8]]).draw([[1.9, 0], [2.9, 0]]).go(2.9);
    }

    /** Converter: a square with AC and DC on both sides of the diagonal. */
    converter(size = 8) {
        const [x, y] = this.at(size / 2);
        const h = size / 2;
        const pen = { width: THIN, stroke: this.color };
        this.sheet.rect(x - h, y - h, size, size, { width: WIRE, stroke: this.color, fill: '#ffffff' }).line(x - h, y + h, x + h, y - h, pen);
        this.sheet.arc(x - 0.62 * h, y - 0.4 * h, 0.16 * size, 180, 360, pen).arc(x - 0.62 * h + 0.32 * size, y - 0.4 * h, 0.16 * size, 180, 0, pen);
        this.sheet.line(x + 0.1 * h, y + 0.4 * h, x + 0.7 * h, y + 0.4 * h, pen).line(x + 0.1 * h, y + 0.62 * h, x + 0.7 * h, y + 0.62 * h, pen);
        return this.go(size);
    }

    windTurbine(r = 3) {
        const [x, y] = this.at(r);
        const pen = { width: THIN, stroke: this.color };
        this.sheet.circle(x, y, r, { width: WIRE, stroke: this.color, fill: '#ffffff' });
        [-90, 30, 150].forEach((t) => {
            const [c, s] = [Math.cos(t * Math.PI / 180), Math.sin(t * Math.PI / 180)];
            const k = 0.82 * r;
            this.sheet.poly([[x, y], [x + 0.45 * k * c - 0.16 * k * s, y + 0.45 * k * s + 0.16 * k * c], [x + k * c, y + k * s]], { ...pen, fill: this.color }, true);
        });
        return this.go(2 * r);
    }
}

// ---- sheets: frame, title block, tables -------------------------------------------------------------------------------------

/** The smallest paper on which a drawing of w x h mm stays readable, and its scale there. */
export function choosePaper(w, h, wanted = 'auto') {
    const room = (name) => [PAPER[name][0] - MARGIN.left - MARGIN.other - STRIP - 6, PAPER[name][1] - 2 * MARGIN.other - 6];
    const scale = (name) => Math.min(1.12, room(name)[0] / w, room(name)[1] / h);
    const name = PAPER[wanted] ? wanted : Object.keys(PAPER).find((k) => scale(k) >= SMALLEST) || 'A0';
    return { name, k: scale(name), room: room(name) };
}

function cell(sheet, x, y, w, h, label, value, { size = M, bold = false } = {}) {
    sheet.rect(x, y, w, h, { width: THIN });
    sheet.text(x + 1.2, y + 2.4, label, { size: 1.6, color: '#555555' });
    let fit = size;
    while (value && textWidth(value, fit, bold) > w - 2.4 && fit > 1.4) fit -= 0.1;
    sheet.text(x + 1.2, y + h - 1.6, value, { size: fit, bold });
}

/** Words of a text in lines of at most w mm. */
export function wrap(text, w, size, bold = false) {
    const out = [''];
    String(text).split(/\s+/).forEach((word) => {
        const next = out[out.length - 1] ? `${out[out.length - 1]} ${word}` : word;
        if (textWidth(next, size, bold) <= w || !out[out.length - 1]) out[out.length - 1] = next;
        else out.push(word);
    });
    return out;
}

/** An empty sheet with frame, title block and the strip for symbols and notes. */
export function newSheet(paper, title, meta) {
    const [W, H] = PAPER[paper];
    const sheet = new Sheet(W, H, title);
    sheet.paper = paper;
    sheet.rect(MARGIN.left, MARGIN.other, W - MARGIN.left - MARGIN.other, H - 2 * MARGIN.other, { width: 0.7 });
    const x = W - MARGIN.other - STRIP;
    sheet.line(x, MARGIN.other, x, H - MARGIN.other, { width: 0.35 });
    const top = H - MARGIN.other - 74;
    const row = (y, h, cells) => {
        let at = x;
        cells.forEach(([w, label, value, style]) => { cell(sheet, at, y, w * STRIP, h, label, value, style); at += w * STRIP; });
    };
    row(top, 11, [[1, 'Project', meta.project || 'Offshore wind farm', { size: 3.4, bold: true }]]);
    row(top + 11, 11, [[1, 'Title', title, { size: 3.1, bold: true }]]);
    row(top + 22, 9, [[1, 'Client', meta.client || '']]);
    row(top + 31, 9, [[1 / 3, 'Drawn', meta.drawn || ''], [1 / 3, 'Checked', meta.checked || ''], [1 / 3, 'Approved', meta.approved || '']]);
    row(top + 40, 9, [[1 / 3, 'Date', meta.date || ''], [1 / 3, 'Status', meta.status || 'Preliminary design'], [1 / 3, 'Scale', meta.scale || 'not to scale']]);
    row(top + 49, 11, [[0.62, 'Drawing number', meta.number || '', { size: 3, bold: true }], [0.38, 'Revision', meta.revision || '0', { size: 3, bold: true }]]);
    sheet.number = () => {                          // when the number of sheets is known
        row(top + 60, 9, [[0.62, 'Sheet', `${sheet.index} of ${sheet.total}`, { bold: true }], [0.38, 'Format', paper]]);
        sheet.text(x + 1.2, H - MARGIN.other - 1.5, `Created with Electrisim, ${meta.study || 'Offshore Wind Farm Design'}`, { size: 1.7, color: '#555555' });
    };
    sheet.strip = { x: x + 3, y: MARGIN.other + 5, bottom: top - 3, w: STRIP - 6 };
    sheet.area = { x: MARGIN.left + 3, y: MARGIN.other + 3, w: x - MARGIN.left - 6, h: H - 2 * MARGIN.other - 6 };
    return sheet;
}

export function heading(sheet, text) {
    const { strip } = sheet;
    sheet.text(strip.x, strip.y, text, { size: L, bold: true });
    strip.y += 4.6;
}

export function notes(sheet, title, rows, size = S) {
    if (!rows.length) return;
    const { strip } = sheet;
    heading(sheet, title);
    rows.filter(Boolean).forEach((row, i) => {
        sheet.text(strip.x, strip.y, `${i + 1}.`, { size });
        wrap(row, strip.w - 4, size).forEach((line) => { sheet.text(strip.x + 4, strip.y, line, { size }); strip.y += size * 1.35; });
        strip.y += 0.5;
    });
    strip.y += 3;
}

/** A table; columns: [heading, align]; returns the y below it. */
function table(sheet, x, y, title, columns, rows, size = M) {
    const pad = 1.6;
    const lines = columns.map(([h]) => String(h).split('\n'));
    const widths = columns.map((c, i) => Math.max(...lines[i].map((t) => textWidth(t, size, true)), ...rows.map((r) => textWidth(r[i] ?? '–', size))) + 2 * pad);
    const [head, line] = [Math.max(...lines.map((l) => l.length)) * size * 1.25 + 2, size * 1.25 + 1.7];
    const w = widths.reduce((a, b) => a + b, 0);
    sheet.text(x, y, title, { size: L, bold: true });
    y += 2;
    sheet.rect(x, y, w, head, { width: THIN, stroke: '#000000', fill: '#e8edf2' });
    const put = (value, i, at, base, style) => {
        const align = columns[i][1] || 'left';
        sheet.text(align === 'right' ? at + widths[i] - pad : at + pad, base, value, { size, align, ...style });
    };
    let at = x;
    columns.forEach((c, i) => { lines[i].forEach((t, k) => put(t, i, at, y + 1 + (k + 0.85) * size * 1.25, { bold: true })); at += widths[i]; });
    rows.forEach((r, k) => {
        const top = y + head + k * line;
        at = x;
        r.forEach((v, i) => { put(v ?? '–', i, at, top + line - 1.7, {}); at += widths[i]; });
        sheet.line(x, top + line, x + w, top + line, { width: 0.13, stroke: '#8a949e' });
    });
    const bottom = y + head + rows.length * line;
    at = x;
    columns.forEach((c, i) => { if (i) sheet.line(at, y, at, bottom, { width: 0.13, stroke: '#8a949e' }); at += widths[i]; });
    sheet.rect(x, y, w, bottom - y, { width: 0.35 });
    return { y: bottom + 9, w };
}

export const LEGEND = [
    ['Circuit breaker', 7, (p) => p.wire(1).breaker().wire(1)], ['Disconnector', 7, (p) => p.wire(1).disconnector().wire(1)],
    ['Earthing switch', 7, (p) => p.wire(4).earthingSwitch().wire(3)], ['Current transformer', 7, (p) => p.wire(2).ct().wire(2)],
    ['Surge arrester', 7, (p) => p.wire(3.5).arrester().wire(3.5)], ['Cable sealing end', 7, (p) => p.wire(2.4).sealingEnd().wire(2.4)],
    ['Transformer with on-load tap changer', 12, (p) => p.transformer(['YN', 'D'], ['#000000', '#000000'], true, 2.6)],
    ['Shunt reactor', 11, (p) => p.reactor()], ['STATCOM converter', 7, (p) => p.converter(7)], ['HVDC converter', 7, (p) => p.converter(7)], ['Wind turbine', 7, (p) => p.windTurbine(3)]
];

export function legend(sheet, names, colors, detailed, list = LEGEND) {
    heading(sheet, 'Symbols (IEC 60617)');
    const { strip } = sheet;
    const rows = list.filter(([name]) => names.includes(name) && (detailed || !/Earthing|Current|Surge/.test(name)));
    rows.forEach(([name, h, draw], i) => {
        const col = i % 2;
        const x = strip.x + col * strip.w / 2;
        const count = sheet.breakers;
        draw(new Pen(sheet, x + 7, strip.y, 'down', '#000000'));
        sheet.breakers = count;                             // those of the legend do not count
        wrap(name, strip.w / 2 - 15, S).forEach((line, k) => sheet.text(x + 13, strip.y + h / 2 + k * 2.7, line, { size: S }));
        const pair = rows.slice(i - col, i - col + 2);
        if (col || i === rows.length - 1) strip.y += Math.max(...pair.map((r) => r[1])) + 3.5;
    });
    if (colors.length > 1) {
        colors.forEach(([kv, color], i) => {
            const x = strip.x + (i % 4) * strip.w / 4;
            sheet.line(x, strip.y + 1, x + 6, strip.y + 1, { width: BUS, stroke: color });
            sheet.text(x + 7.5, strip.y + 1.8, kv === 'DC' ? kv : `${g(kv)} kV`, { size: S });
        });
        strip.y += 6;
    }
    strip.y += 3;
}

// ---- overall single line diagram ----------------------------------------------------------------------------------------------

const FEEDER = 11;
const AUX = 17;             // earthing and auxiliary transformer
const COUPLER = 15;         // coupler of a double busbar offshore
const PIECE = 12.5;

function overall(data, options) {
    const { d, bays, layout } = data;
    const { detailed } = options;
    const color = options.colors;
    const [cg, ce, ca] = [color(data.kvg), color(data.kve), color(data.kva)];
    const shoreColor = d.direct ? cg : ce;
    const dc = d.hvdc;
    const cd = dc ? color('dc') : ce;
    const nameOf = (c) => (dc ? `${c.link}${dc.poles > 1 ? `, pole ${c.pole}` : ''}` : String(c.no));
    const breakers = [];

    // columns
    const gap = 5;
    let x = 0;
    const circuits = d.circuits.map((c, i) => {
        const feeders = c.sections.map((s) => s.strings.flatMap((no) => feedersOf(layout, no, layout.stations[c.oss].id)));
        // to the right of the array cables: interlink, earthing transformer and bus coupler
        const firstOf = d.circuits.findIndex((x) => x.oss === c.oss) === i;
        const linked = data.link && firstOf && data.link.links.some((p) => p.a === c.oss || p.b === c.oss);
        const extra = feeders.map((_, k) => (linked && data.link.kind === 'array' && !k ? FEEDER : 0) + (d.aux ? AUX : 0) + (data.doubleArray ? COUPLER : 0));
        const widths = feeders.map((list, k) => Math.max(48, list.length * FEEDER + 8) + extra[k]);
        const left = (d.reactor_off_mvar ? 42 : 0) + (linked && data.link.kind === 'export' ? 14 : 0);
        const block = left + widths.reduce((a, b) => a + b, 0);
        const width = Math.max(112, block);
        const cx = x + width / 2;
        let at = cx - block / 2 + left;
        const sections = c.sections.map((s, k) => {
            const own = widths[k] - extra[k];
            const out = { ...s, feeders: feeders[k], x: at + own / 2, from: at + 2, to: at + widths[k] - 2, end: at + own - 2, link: linked && data.link.kind === 'array' && !k, tag: `${i + 1}${'abcdef'[k]}` };
            at += widths[k];
            return out;
        });
        const exportLink = linked && data.link.kind === 'export';
        const out = { ...c, no: i + 1, cx, from: x, to: x + width, sections, linkX: exportLink ? cx - block / 2 + 5 : null, reactorX: cx - block / 2 + 8 + (exportLink ? 14 : 0) };
        x += width + gap;
        return out;
    });
    const right = circuits[circuits.length - 1].to;
    const filterX = right + 12;
    const parts = d.filter_mvar ? Math.max(1, data.filterParts.length) : 0;
    const filterReactorX = d.filter_reactor_mvar ? filterX + Math.max(parts * 13, 24) + 6 : null;
    const width = filterReactorX ? filterReactorX + 26 : d.filter_mvar ? filterX + 26 + parts * 13 : right + 8;

    // heights
    const own = !d.direct && !!d.cables.grid;       // the onshore substation stands apart from the connection point
    const bay = detailed ? 14.5 : 12;
    const cableBay = detailed ? 30 : 19;
    const shoreBay = d.statcom_mvar ? Math.max(cableBay, detailed ? 37 : 35) : cableBay;     // the STATCOM stands beside it
    const double = data.doubleBusbar;
    const pick = double ? 8 : 1;                    // from the busbar to where the bay starts
    const upBay = (double ? 7.5 : 6) + (detailed ? 24 : 13);
    const pocY = own ? 22 : 38;
    const mainY = own ? pocY + cableBay + 12 + upBay : pocY;
    const busB = double ? mainY + 4 : mainY;
    // a busbar for all export circuits: the grid transformers get a circuit breaker there
    const [pairOn, pairOff] = [data.exportOn === 'double', data.exportOff === 'double'];
    const lift = data.exportOn ? bay + (pairOn ? 8 : 1) + 1 : 0;
    const nodeY = d.direct ? busB : busB + pick + bay + 14 + 4 + lift;
    const nodeB = pairOn ? nodeY + 4 : nodeY;
    const cableY = nodeB + (d.direct ? pick : pairOn ? 3 : 1) + shoreBay;
    const pieces = [['land', d.cables.land?.material === 'overhead' ? 'Overhead line' : 'Land cable', 'land_km'], ['landfall', 'Landfall cable', 'landfall_km'], ['sea', 'Submarine cable', 'sea_km']].filter(([k]) => d.cables[k]);
    const seaY = cableY + pieces.length * PIECE;
    const offY = seaY + cableBay + (pairOff ? 2 : 0);
    const offB = pairOff ? offY + 4 : offY;
    const pair = data.doubleArray;
    const lowY = offB + (pairOff ? 3 : 1) + bay + 14 + bay + (pair ? 4 : 2);
    const lowB = pair ? lowY + 4 : lowY;
    const linkY = lowB + (detailed ? 20.5 : 16) + 46;               // the interlink runs below the texts of the array cables
    const height = data.link ? linkY + 5 : lowB + (detailed ? 20.5 : 16) + (d.aux ? 42 : 34);

    const draw = (sheet) => {
        const pen = (px, py, direction, c) => new Pen(sheet, px, py, direction, c);
        const bus = (x1, x2, y, c) => sheet.line(x1, y, x2, y, { width: BUS, stroke: c });
        const device = (b) => [`${g(b.um)} kV, ${b.ir} A`, b.ik ? `${g(b.ik)} kA` : null];
        const breaker = (p, b, tag, side = 3.2) => {
            const [lx, ly] = p.at(2.2, side);
            sheet.lines(lx, ly, device(b), { size: S });
            p.breaker(tag);
            breakers.push({ ...b, tag });
            return p;
        };
        /** From a busbar to the first point behind its disconnectors: one or, with two busbars, one to each. */
        const fromBus = (px, direction, c, near, far, two = double) => {
            if (!two) return pen(px, near, direction, c).dot().wire(1).disconnector();
            const s = direction === 'down' ? 1 : -1;
            const reach = Math.abs(far - near);
            const a = pen(px - 2.4, far, direction, c).dot().wire(reach + 1.5).disconnector();
            const b = pen(px + 2.4, near, direction, c).dot().wire(1.5).disconnector();
            sheet.line(a.x, a.y, b.x, b.y, { width: WIRE, stroke: c });
            return pen(px, near + s * 6.5, direction, c).dot(0.4).wire(1);
        };
        const simple = (p) => p.wire(1).disconnector();
        /** Bus coupler above the right end of a double busbar. */
        const coupling = (r, y1, y2, c) => {
            const [l, y] = [r - 10.5, y1 - 6];
            pen(l, y1, 'up', c).dot().wire(6);
            pen(r, y2, 'up', c).dot().wire(y2 - y);
            const k = pen(l, y, 'right', c).wire(2.75);
            sheet.text((l + r) / 2, y - 3.2, 'Coupler', { size: S, align: 'center' });
            k.breaker('coupler').wire(2.75);
        };
        /** Bay of a cable: breaker, current transformers, line disconnector with earthing switch, arrester, sealing end. */
        const lineBay = (p, b, tag, length) => {
            const end = p.at(length);
            breaker(p, b, tag);
            if (detailed) p.ct();
            p.disconnector();
            if (detailed) {
                const left = Math.hypot(end[0] - p.x, end[1] - p.y) - 2.2;
                p.wire(Math.max(0, left * 0.25)).earthingSwitch().wire(Math.max(0, left * 0.5)).arrester();
            }
            p.wire(Math.max(0, Math.hypot(end[0] - p.x, end[1] - p.y) - 2.2));
            return p.sealingEnd();
        };
        const plainBay = (p, b, tag) => { breaker(p, b, tag); return detailed ? p.ct() : p; };
        /** Name and ratings of a busbar: left of it, or above it where there is no room. */
        const busText = (px, y1, y2, rows, b, beside) => {
            const text = [[rows[0], { bold: true, size: M }], ...rows.slice(1).filter(Boolean), `${g(b.um)} kV, ${b.ir} A`, b.ik ? `${g(b.ik)} kA, ip ${g(b.ip)} kA` : null].filter(Boolean);
            const step = S * 1.28;
            if (beside) sheet.lines(px - 2, (y1 + y2) / 2 + 0.8 - (text.length - 1) * step / 2, text, { size: S, align: 'right' });
            else sheet.lines(px, y1 - 2.4 - (text.length - 1) * step, text, { size: S });
        };

        // grid and connection point
        const gx = own ? circuits[0].cx + (circuits[circuits.length - 1].cx - circuits[0].cx) / 2 : circuits[0].cx + 28;
        sheet.rect(gx - 4.5, 4, 9, 9, { width: WIRE, stroke: cg });
        for (let i = -1; i <= 1; i++) {
            sheet.line(gx + i * 3 - 1.5, 13, gx + i * 3 + 1.5, 4, { width: 0.15, stroke: cg });
            sheet.line(gx + i * 3 + 1.5, 13, gx + i * 3 - 1.5, 4, { width: 0.15, stroke: cg });
        }
        pen(gx, 13, 'down', cg).wire(own || !double ? pocY - 13 : busB - 13).dot();
        if (!own && double) pen(gx, pocY, 'down', cg).dot();
        sheet.lines(gx + 7, 6.6, [['TSO grid', { bold: true, size: L }], `${g(data.kvg)} kV, ${g(data.f)} Hz`,
            data.sMax || data.sMin ? `S"k ${data.sMax ? `max. ${g(data.sMax / 1000, 3)} GVA` : ''}${data.sMax && data.sMin ? ', ' : ''}${data.sMin ? `min. ${g(data.sMin / 1000, 3)} GVA` : ''}` : null], { size: M });
        if (own) {
            const lines = Array.from({ length: d.n_grid }, (_, i) => gx + (i - (d.n_grid - 1) / 2) * 34);
            const reach = Math.max(24, (d.n_grid - 1) * 17 + 12);
            bus(gx - reach, gx + reach, pocY, cg);
            busText(gx - reach, pocY, pocY, ['Connection point', `${g(data.kvg)} kV`], bays.poc, true);
            lines.forEach((lx, i) => {
                const p = simple(pen(lx, pocY, 'down', cg).dot());
                lineBay(p, bays.poc, 'main', cableBay - 6);
                p.wire(12);
                sheet.lines(lx + 3, p.y - 8, [[`${d.cables.grid.material === 'overhead' ? 'Overhead line' : 'Grid cable'} ${d.n_grid > 1 ? i + 1 : ''}`.trim(), { bold: true }], `${fix(d.grid_km, 2)} km, ${d.cables.grid.name.replace(/^\S+ kV (overhead line )?/, '')}`, `${Math.round(1000 * d.cables.grid.max_i_ka)} A`], { size: S });
                const up = fromBus(lx, 'up', cg, mainY, busB);
                lineBay(up, bays.grid, 'main', up.y - p.y);
            });
        }
        const mainFrom = Math.min(circuits[0].cx - (d.direct ? 46 : 12), own ? gx - 24 : gx - 12);
        const mainTo = filterReactorX ? filterReactorX + 6 : d.filter_mvar ? filterX + 8 : circuits[circuits.length - 1].cx + (d.direct ? 46 : 30);
        const couplerX = mainTo + 7;
        bus(mainFrom, double ? couplerX + 4 : mainTo, mainY, cg);
        if (double) {
            bus(mainFrom, couplerX + 4, busB, cg);
            // bus coupler above the busbars
            const [l, r, y] = [couplerX - 10, couplerX + 1, mainY - 6];
            pen(l, mainY, 'up', cg).dot().wire(6);
            pen(r, busB, 'up', cg).dot().wire(busB - y);
            const p = pen(l, y, 'right', cg).wire(3);
            sheet.text((l + r) / 2, y - 3.2, 'Bus coupler', { size: S, align: 'center' });
            p.breaker('coupler').wire(3);
        }
        busText(mainFrom, mainY, busB, [`${g(data.kvg)} kV ${double ? 'double busbar' : 'busbar'}`, own ? null : 'Connection point'], bays.main, !d.direct);

        // harmonic filter
        if (d.filter_mvar) {
            const p = plainBay(fromBus(filterX, 'down', cg, busB, mainY), bays.filter, 'main').wire(2);
            const list = data.filterParts.length ? data.filterParts : [{ type: 'filter', mvar_50hz: d.filter_mvar }];
            const at = list.map((_, i) => filterX + i * 13);
            sheet.line(filterX, p.y, at[at.length - 1], p.y, { width: WIRE, stroke: cg });
            list.forEach((_, i) => {
                const q = pen(at[i], p.y, 'down', cg).wire(1).capacitor().wire(1);
                const top = q.y;
                q.sheet.rect(at[i] + 2.6, top + 1.7, 1.8, 5, { width: THIN, stroke: cg });           // damping resistor beside the reactor
                sheet.poly([[at[i], top], [at[i] + 3.5, top], [at[i] + 3.5, top + 1.7]], { width: THIN, stroke: cg });
                sheet.poly([[at[i], top + 9.4], [at[i] + 3.5, top + 9.4], [at[i] + 3.5, top + 6.7]], { width: THIN, stroke: cg });
                q.reactor();
            });
            sheet.lines(filterX - 3, p.y + 21, [['Harmonic filter', { bold: true }], `${g(d.filter_mvar)} Mvar, ${g(data.kvg)} kV`,
                ...data.filterParts.map((f) => `${g(f.mvar_50hz)} Mvar ${f.type === 'C-type' ? 'C-type' : 'high-pass'}, order ${g(f.tuning_order, 3)}`)], { size: S });
        }

        if (filterReactorX) {
            const p = plainBay(fromBus(filterReactorX, 'down', cg, busB, mainY), bays.filterReactor, 'main').wire(2);
            sheet.lines(p.x + 4, p.y + 3, [['Shunt reactor', { bold: true }], ['of the filter', { bold: true }], `${g(d.filter_reactor_mvar)} Mvar`, 'switched with it'], { size: S });
            p.reactor();
        }

        // the busbar all export circuits share on land
        if (data.exportOn) {
            const from = circuits[0].cx - (d.reactor_on_mvar ? 42 : 8);
            const to = circuits[circuits.length - 1].cx + (d.statcom_mvar ? 38 : 8) + (pairOn ? (d.statcom_mvar ? 14 : 28) : 0);
            bus(from, to, nodeY, ce);
            if (pairOn) {
                bus(from, to, nodeB, ce);
                coupling(to - 1.5, nodeY, nodeB, ce);
            }
            busText(from, nodeY, nodeB, [`${g(data.kve)} kV ${pairOn ? 'double busbar' : 'busbar'}`], bays.busOn, false);
        }

        const ends = {};                // of the interlinks, by substation
        circuits.forEach((c) => {
            const { cx, no } = c;
            // onshore: grid transformer, reactor, STATCOM, cable bay
            if (!d.direct) {
                const p = plainBay(fromBus(cx, 'down', cg, busB, mainY), bays.trafoOn, 'main');
                p.wire(Math.max(0, nodeY - 17 - lift - p.y));
                const y = p.y;
                p.transformer([d.trafo_on.vector_group.match(/^YN|^Y|^D/i)[0], d.trafo_on.vector_group.replace(/^(YN|Y|D)/i, '')], [cg, ce], true);
                if (data.exportOn) {
                    const up = plainBay(fromBus(cx, 'up', ce, nodeY, nodeB, pairOn), bays.trafoLow, 'export');
                    up.wire(up.y - p.y);
                } else p.wire(nodeY - p.y);
                sheet.lines(cx + 7.5, y + 3.4, [[`${dc ? 'Converter' : 'Grid'} transformer ${dc ? nameOf(c) : no}`, { bold: true, size: M }], `${g(d.trafo_on.sn_mva)} MVA, ${g(data.kvg)}/${g(data.kve)} kV`,
                    `${d.trafo_on.vector_group}, uk ${g(d.trafo_on.vk_percent)} %`, `OLTC ±${d.trafo_on.tap_range} × ${g(d.trafo_on.tap_step_percent)} %`], { size: S });
                if (!data.exportOn) bus(cx - (d.reactor_on_mvar ? 42 : 8), cx + (d.statcom_mvar ? 38 : 8), nodeY, ce);
                const node = `${g(data.kve)} kV${bays.cableOn.ik ? `, ${g(bays.cableOn.ik)} kA` : ''}`;
                // a common busbar is named once, for all circuits
                if (d.reactor_on_mvar && !data.exportOn) sheet.text(cx - 42, nodeY - 1.8, node, { size: M, bold: true });
                else if (!data.exportOn) sheet.text(cx - 9.5, nodeY + 0.8, node, { size: M, bold: true, align: 'right' });    // a short busbar: beside it, clear of the transformer
            }
            /** Converter between AC and DC with its text; the pen goes on with the colour of the other side. */
            const converter = (p, name, rows, to) => {
                p.wire(2);
                const y = p.y + (p.d[1] < 0 ? -8 : 0);
                p.converter(8);
                sheet.lines(cx + 6.5, y + 2.6, [[name, { bold: true, size: M }], ...rows], { size: S });
                p.color = to;
                return p;
            };
            const start = (px) => (d.direct ? fromBus(px, 'down', cg, busB, mainY) : data.exportOn ? fromBus(px, 'down', ce, nodeB, nodeY, pairOn) : simple(pen(px, nodeY, 'down', ce).dot()));
            if (d.reactor_on_mvar) {
                const p = plainBay(start(cx - 38), bays.reactorOn, d.direct ? 'main' : 'export').wire(2);
                sheet.lines(p.x + 4, p.y + 3, [['Shunt reactor', { bold: true, size: M }], [`onshore ${no}`, { bold: true, size: M }], `${g(d.reactor_on_mvar)} Mvar`], { size: S });
                p.reactor();
            }
            if (d.statcom_mvar) {
                const p = plainBay(start(cx + 34), bays.statcom, d.direct ? 'main' : 'export').wire(2);
                sheet.lines(p.x + 5.5, p.y + 6, [[`STATCOM ${no}`, { bold: true, size: M }], `±${g(d.statcom_mvar)} Mvar`, 'with coupling', 'transformer'], { size: S });
                p.transformer(['YN', 'D'], [shoreColor, color(33)], false, 2.8).wire(1.5).converter(7);
            }
            const p = start(cx);
            if (dc) converter(p, `Onshore converter ${nameOf(c)}`, [`${g(dc.converter_mva)} MVA, ±${g(dc.dc_kv)} kV DC`, 'with DC chopper'], cd).wire(cableY - p.y - 2.2).sealingEnd();
            else lineBay(p, bays.cableOn, d.direct ? 'main' : 'export', cableY - p.y);
            // export cable with its joints
            pieces.forEach(([key, name, km], i) => {
                const cable = d.cables[key];
                const y = p.y;
                p.color = cd;
                p.wire(PIECE);
                if (i < pieces.length - 1) sheet.rect(cx - 0.8, p.y - 1.2, 1.6, 2.4, { width: THIN, stroke: cd, fill: cd });
                sheet.lines(cx + 3, y + 4, [[`${name}${dc ? 's' : ''} ${dc ? nameOf(c) : no}`, { bold: true }], `${fix(c[km], 2)} km, ${dc ? `${dc.poles > 1 ? 1 : dc.cables} × ` : ''}${cable.name.replace(/^\S+ kV (overhead line )?/, '')}`,
                    `${Math.round(1000 * cable.max_i_ka)} A${cable.steady_i_ka && cable.steady_i_ka !== cable.max_i_ka ? ` (${Math.round(1000 * cable.steady_i_ka)} A continuous)` : ''}`], { size: S });
            });
            // offshore substation
            const up = data.exportOff ? fromBus(cx, 'up', ce, offY, offB, pairOff) : simple(pen(cx, offY, 'up', ce).dot());
            const under = (px) => (data.exportOff ? fromBus(px, 'down', ce, offB, offY, pairOff) : simple(pen(px, offY, 'down', ce).dot()));
            if (dc) {
                converter(up, `Offshore converter ${nameOf(c)}`, [`${g(dc.converter_mw)} MW, ±${g(dc.dc_kv)} kV DC`, 'forms the offshore grid'], cd).wire(up.y - p.y - 2.2).sealingEnd();
            } else lineBay(up, bays.cableOff, 'export', up.y - p.y);
            const xs = [cx, ...c.sections.map((s) => s.x), ...(d.reactor_off_mvar ? [c.reactorX] : [])];
            const busFrom = Math.min(Math.min(...xs) - 4, cx - 23);
            const own = circuits.filter((q) => q.oss === c.oss);
            if (!data.exportOff) {
                bus(busFrom, Math.max(...xs) + 4, offY, ce);
                sheet.text(busFrom, offY - 1.8, `${g(data.kve)} kV${bays.cableOff.ik ? `, ${g(bays.cableOff.ik)} kA` : ''}`, { size: M, bold: true });
            } else if (own[0] === c) {                               // one busbar, from the first to the last circuit of the substation
                const last = own[own.length - 1];
                const to = Math.max(last.cx + (pairOff ? 14 : 0), ...last.sections.map((q) => q.x)) + 4 + (pairOff ? 14 : 0);
                bus(busFrom, to, offY, ce);
                if (pairOff) {
                    bus(busFrom, to, offB, ce);
                    coupling(to - 1.5, offY, offB, ce);
                }
                busText(busFrom, offY, offB, [`${g(data.kve)} kV ${pairOff ? 'double busbar' : 'busbar'}`], bays.busOff, false);
            }
            if (d.reactor_off_mvar) {
                const q = plainBay(under(c.reactorX), bays.reactorOff, 'export').wire(2);
                sheet.lines(q.x + 4, q.y + 3, [['Shunt reactor', { bold: true, size: M }], [`offshore ${no}`, { bold: true, size: M }], `${g(d.reactor_off_mvar)} Mvar`], { size: S });
                q.reactor();
            }
            if (c.linkX !== null) {
                bus(c.linkX - 3, busFrom, offY, ce);
                if (pairOff) bus(c.linkX - 3, busFrom, offB, ce);
                ends[c.oss] = plainBay(under(c.linkX), bays.cableOff, 'export');
            }
            c.sections.forEach((s) => {
                const q = plainBay(under(s.x), bays.trafoOff, 'export').wire(1);
                const y = q.y;
                q.transformer(['YN', d.trafo_off.vector_group.replace(/^(YN|Y|D)/i, '')], [ce, ca], true);
                sheet.lines(s.x + 7.5, y + 3.4, [[`${dc ? 'Converter' : 'Offshore'} transformer ${s.tag}`, { bold: true, size: M }], `${g(d.trafo_off.sn_mva)} MVA, ${g(data.kve)}/${g(data.kva)} kV`,
                    `${d.trafo_off.vector_group}, uk ${g(d.trafo_off.vk_percent)} %`, `OLTC ±${d.trafo_off.tap_range} × ${g(d.trafo_off.tap_step_percent)} %`], { size: S });
                const low = fromBus(s.x, 'up', ca, lowY, lowB, pair);
                breaker(low, bays.arrayIn, 'array');
                if (detailed) low.ct();
                low.wire(low.y - q.y);
                bus(s.from, s.to, lowY, ca);
                if (pair) {
                    bus(s.from, s.to, lowB, ca);
                    const [l, r, y2] = [s.to - 12, s.to - 1.5, lowY - 6];
                    pen(l, lowY, 'up', ca).dot().wire(6);
                    pen(r, lowB, 'up', ca).dot().wire(lowB - y2);
                    const k = pen(l, y2, 'right', ca).wire(2.75);
                    sheet.text((l + r) / 2, y2 - 3.2, 'Coupler', { size: S, align: 'center' });
                    k.breaker('coupler').wire(2.75);
                }
                const below = (px, tag, b) => {
                    const f = fromBus(px, 'down', ca, lowB, lowY, pair);
                    f.breaker(tag);
                    breakers.push({ ...b, tag });
                    return f;
                };
                const upright = (f, rows) => rows.forEach(([t, bold], k) => sheet.text(f.x + (k ? 2.6 : -0.3), f.y + 3.4, t, { size: S, bold, angle: -90, align: 'right' }));
                if (d.aux) {
                    const t = d.aux.trafo;
                    const f = below(s.end + (s.link ? FEEDER : 0) + AUX / 2, 'array', bays.aux).wire(1.5);
                    f.transformer([t.connection.match(/^ZN|^YN/i)[0], 'yn'], [ca, color(data.kvt)], false, 2.3).wire(1.5);
                    f.draw([[0, -1.1], [2.2, 0], [0, 1.1]], THIN, {}).draw([[0, -1.1], [0, 1.1]], THIN).go(2.2);
                    upright(f, [[`Earthing, auxiliary transf. ${s.tag}`, true], [`${g(t.sn_mva)} MVA, ${g(t.vn_hv_kv)}/${g(t.vn_lv_kv)} kV, ${t.connection}, ${g(t.earth_fault_ka)} kA`, false]]);
                }
                if (s.link) ends[c.oss] = below(s.end + FEEDER / 2, 'array', bays.feeder);
                sheet.text(s.from, lowY - 1.8, `${s.tag}  ${g(data.kva)} kV${bays.arrayIn.ik ? `, ${g(bays.arrayIn.ik)} kA` : ''}`, { size: M, bold: true });
                const first = s.x - (s.feeders.length - 1) / 2 * FEEDER;
                s.feeders.forEach((feeder, i) => {
                    const f = fromBus(first + i * FEEDER, 'down', ca, lowB, lowY, pair);
                    f.breaker('array');
                    breakers.push({ ...bays.feeder, tag: 'array' });
                    if (detailed) f.earthingSwitch(-1);
                    f.wire(detailed ? 5 : 3).sealingEnd().wire(2.5);
                    f.draw([[0, -0.9], [2, 0], [0, 0.9]], WIRE, { fill: ca });
                    const cable = layout.cables[feeder.root.cable] || '';
                    [[`${feeder.name}: ${feeder.n} × ${g(data.turbine.mw)} MW`, true], [`${fix(feeder.km, 1)} km, ${cable.replace(/^\S+ kV /, '')}`, false]].forEach(([t, bold], k) =>
                        sheet.text(f.x + (k ? 2.6 : -0.3), f.y + 3.4, t, { size: S, bold, angle: -90, align: 'right' }));
                });
            });
        });
        // interlinks between the substations, open in normal operation
        (data.link?.links || []).forEach((p, i) => {
            const pens = [ends[p.a], ends[p.b]];
            if (!pens[0] || !pens[1]) return;
            const c = data.link.kind === 'array' ? ca : ce;
            pens.forEach((q) => { if (!q.done) { q.sealingEnd(); q.done = true; } });
            const y = linkY - 3 * i;
            sheet.poly([[pens[0].x, pens[0].y], [pens[0].x, y], [pens[1].x, y], [pens[1].x, pens[1].y]], { width: 0.5, stroke: c, dash: [2, 1.2] });
            sheet.text((pens[0].x + pens[1].x) / 2, y - 1.4, `Interlink ${data.link.parallel} × ${data.link.cable}, ${fix(p.km, 1)} km, normally open`, { size: M, bold: true, align: 'center' });
        });
        // outlines of the substations
        const box = (x1, y1, x2, y2, name) => {
            sheet.rect(x1, y1, x2 - x1, y2 - y1, { width: 0.2, stroke: '#6b7785', dash: [3, 1.4] });
            sheet.text(x1, y1 - 1.6, name, { size: L, bold: true, color: '#3c4854' });
        };
        const shoreTo = d.filter_mvar ? width : circuits[circuits.length - 1].cx + 64;
        box(-3, own ? pocY + cableBay + 10.8 : mainY - 14.5, Math.max(shoreTo, couplerX + 7), cableY + 1.2, 'Onshore substation');
        const stations = [...new Set(d.circuits.map((c) => c.oss))];
        stations.forEach((k) => {
            const own2 = circuits.filter((c) => c.oss === k);
            box(Math.min(own2[0].from - 1.5, ...own2.map((c) => c.cx - 25)), seaY - 1.2, Math.max(own2[own2.length - 1].to + 1.5, ...own2.flatMap((c) => c.sections.map((x2) => x2.x + 41))), lowB + (detailed ? 21.5 : 17) + (pair ? 1.5 : 0), dc ? (/platform/i.test(layout.stations[k]?.name || '') ? layout.stations[k].name : `Converter platform ${layout.stations[k]?.name || k + 1}`) : `Offshore substation ${layout.stations[k]?.name || k + 1}`);
        });
    };
    return { width: width + 6, height, draw, breakers, offset: 4 };
}

// ---- array cable system ------------------------------------------------------------------------------------------------------------

/** Places of the turbines behind a feeder on a grid: column = distance from the substation, own row for every branch. */
export function feederTree(feeder) {
    const children = new Map();
    feeder.sections.forEach((s) => children.set(s.to, [...(children.get(s.to) || []), s]));
    const nodes = [];
    let rows = 1;
    const visit = (section, column, row, parent) => {
        const node = { id: section.from, column, row, parent, section };
        nodes.push(node);
        [...(children.get(section.from) || [])].sort((a, b) => b.load_mw - a.load_mw).forEach((next, i) => visit(next, column + 1, i ? rows++ : row, node));
    };
    visit(feeder.root, 0, 0, null);
    return { nodes, rows, columns: Math.max(...nodes.map((n) => n.column)) + 1 };
}

function arraySheets(data, options, meta) {
    const { d, layout, bays } = data;
    const color = options.colors(data.kva);
    const [PITCH, ROW, LEFT] = [25, 24, 52];
    const letters = 'ABCDEF';
    const names = new Map(layout.strings.flatMap((s) => s.turbines).map((id) => [id, id]));
    (options.turbines || []).forEach((t) => names.set(t.id, t.name));
    const open = layout.sections.filter((s) => s.normally_open);
    const groups = [];
    d.circuits.forEach((c, ci) => c.sections.forEach((s, si) => {
        const station = layout.stations[c.oss];
        const list = s.strings.flatMap((no) => feedersOf(layout, no, station.id)).map((f) => ({ ...f, tree: feederTree(f) }));
        groups.push({ tag: `${ci + 1}${'abcdef'[si]}`, station, mw: s.mw, strings: list });
    }));
    const columns = Math.max(...groups.flatMap((q) => q.strings.map((s) => s.tree.columns)));
    const width = LEFT + columns * PITCH + 14;
    const paper = choosePaper(width, 200, options.paper);
    const perSheet = Math.max(3, Math.floor((paper.room[1] / paper.k - 14) / ROW));
    // rows of whole strings on sheets; a busbar that goes on is marked
    const pages = [];
    let page = null;
    groups.forEach((q) => {
        let part = null;
        q.strings.forEach((s) => {
            // both ends of a ring stay on one sheet
            const pair = q.strings.filter((x) => x.string === s.string);
            const need = Math.min(perSheet, pair[0] === s ? pair.reduce((a, x) => a + x.tree.rows, 0) : s.tree.rows);
            if (!page || page.rows + need + (part ? 0 : 0.5) > perSheet) { pages.push(page = { rows: 0, parts: [] }); part = null; }
            if (!part) { page.parts.push(part = { q, strings: [], more: q.strings.indexOf(s) > 0 }); page.rows += 0.5; }
            part.strings.push(s);
            page.rows += s.tree.rows;
        });
    });
    return pages.map((p, index) => {
        const title = `Array cable system${pages.length > 1 ? `, part ${index + 1}` : ''}`;
        const sheet = newSheet(paper.name, title, meta);
        const { area } = sheet;
        sheet.within(area.x + Math.max(0, (area.w - width * paper.k) / 2), area.y + 5, paper.k, () => {
            let y = 4;
            p.parts.forEach(({ q, strings, more }) => {
                const top = y + 6;
                const at = new Map();
                let row = 0;
                strings.forEach((s) => {
                    const y0 = top + (row + 0.35) * ROW;
                    const pen = new Pen(sheet, 26, y0, 'right', color).dot().wire(1).disconnector().breaker();
                    if (options.detailed) pen.earthingSwitch(1);
                    pen.wire(2).sealingEnd();
                    sheet.lines(28, y0 - 6.2, [[s.name, { bold: true, size: M }]], { size: S });
                    sheet.text(28, y0 + 9.5, `${s.n} × ${g(data.turbine.mw)} MW, ${fix(s.km, 1)} km`, { size: S });
                    s.tree.nodes.forEach((n) => {
                        const x = LEFT + n.column * PITCH;
                        const ny = y0 + n.row * ROW;
                        at.set(n.id, [x, ny]);
                        const from = n.parent ? at.get(n.parent.id) : [pen.x, y0];
                        const w = [0.3, 0.45, 0.65][n.section.cable] || 0.45;
                        if (from[1] === ny) sheet.line(...from, x, ny, { width: w, stroke: color });
                        else sheet.poly([[from[0] + 8.5, from[1]], [from[0] + 8.5, ny], [x, ny]], { width: w, stroke: color });
                        sheet.text(x - 2, ny - 1.4, `${letters[n.section.cable]}  ${fix(n.section.length_km, 2)}`, { size: S, align: 'right' });
                        const t = new Pen(sheet, x, ny, 'down', color).dot().wire(0.6);
                        const count = sheet.breakers;
                        t.breaker();
                        sheet.breakers = count;
                        t.transformer(['D', 'YN'], [color, options.colors(data.kvt)], false, 1.7).wire(0.6).windTurbine(2.4);
                        sheet.text(x + 3.4, t.y - 1.4, names.get(n.id), { size: S, bold: true });
                    });
                    row += s.tree.rows;
                });
                // open links of rings
                open.forEach((s) => {
                    const [a, b] = [at.get(s.from), at.get(s.to)];
                    if (!a || !b) return;
                    const x = Math.max(a[0], b[0]) + 9;
                    sheet.poly([a, [x, a[1]], [x, b[1]], b], { width: 0.35, stroke: color, dash: [1.6, 1.1] });
                    sheet.text(x + 2.6, (a[1] + b[1]) / 2, `${letters[s.cable]} ${fix(s.length_km, 2)}, normally open`, { size: S, angle: -90, align: 'center' });
                });
                const bottom = top + (row - 0.25) * ROW;
                sheet.line(26, top, 26, bottom, { width: BUS, stroke: color });
                sheet.lines(0, top + 1, [[`Busbar ${q.tag}${more ? ' (cont.)' : ''}`, { bold: true, size: L }], q.station.name, `${g(data.kva)} kV, ${g(q.mw)} MW`,
                    `${g(bays.feeder.um)} kV, ${bays.arrayIn.ir} A`, bays.feeder.ik ? `${g(bays.feeder.ik)} kA` : null], { size: S });
                y = top + row * ROW + 2;
            });
        });
        legend(sheet, ['Circuit breaker', 'Disconnector', 'Earthing switch', 'Cable sealing end', 'Wind turbine'], options.levels([data.kva, data.kvt]), options.detailed);
        heading(sheet, 'Array cables');
        const { strip } = sheet;
        const used = layout.cable_totals.map((r) => r.cable).sort((a, b) => a - b);
        const t = table(sheet, strip.x, strip.y - 3, '', [['Type'], ['Cable'], ['Rating\nA', 'right'], ['Length\nkm', 'right']], used.map((k) => [letters[k], layout.cables[k], String(Math.round(1000 * d.array_cables[k].max_i_ka)),
            fix(layout.cable_totals.find((r) => r.cable === k).length_km, 1)]), S);
        strip.y = t.y;
        notes(sheet, 'Notes', [
            'Numbers at the cables: type and length in km.',
            `Turbines: ${g(data.turbine.mw)} MW${data.turbine.mva ? `, ${g(data.turbine.mva)} MVA` : ''}, ${g(data.kvt)} kV; transformer ${g(d.trafo_wt.sn_mva)} MVA, ${g(data.kva)}/${g(data.kvt)} kV, ${d.trafo_wt.vector_group}, uk ${g(d.trafo_wt.vk_percent)} %.`,
            `Feeder bays: ${g(bays.feeder.um)} kV, ${bays.feeder.ir} A${bays.feeder.ik ? `, ${g(bays.feeder.ik)} kA` : ''}.`,
            open.length ? 'Dashed links are open in normal operation.' : null,
            'Switches are drawn open, as IEC 60617 shows them.'
        ]);
        return sheet;
    });
}

// ---- equipment schedule ----------------------------------------------------------------------------------------------------------------

/** Tables on as many sheets as they need. blocks: [title, columns, rows] as of table() */
export function tableSheets(blocks, options, meta) {
    // measured first, then set in columns on as many sheets as needed
    const size = M;
    const measured = blocks.map((b) => ({ b, ...table(new Sheet(10, 10), 0, 0, ...b, size) }));
    const paper = PAPER[options.paper] ? options.paper : 'A3';
    const sheets = [];
    let sheet;
    let at;
    const next = () => {
        sheet = newSheet(paper, 'Equipment schedule', meta);
        sheets.push(sheet);
        at = { x: sheet.area.x + 2, y: sheet.area.y + 6, column: 0 };
    };
    next();
    // two columns of about the same height where they fit side by side
    const splits = measured.map((_, i) => {
        const [a, c] = [measured.slice(0, i), measured.slice(i)];
        const size2 = (list) => [Math.max(0, ...list.map((m) => m.w)), list.reduce((t, m) => t + m.y, 0)];
        const [[w1, h1], [w2, h2]] = [size2(a), size2(c)];
        return { i, fits: w1 + w2 + 12 <= sheet.area.w && Math.max(h1, h2) + 6 <= sheet.area.h, height: Math.max(h1, h2) };
    }).filter((s) => s.i && s.fits).sort((a, b) => a.height - b.height);
    measured.forEach(({ b, y, w }, i) => {
        const { area } = sheet;
        if (splits.length ? i === splits[0].i : at.y + y > area.y + area.h) {
            const x = at.x + at.column + 8;
            if (x + w <= area.x + area.w) at = { x, y: area.y + 6, column: 0 };
            else next();
        }
        table(sheet, at.x, at.y, ...b, size);
        at.y += y;
        at.column = Math.max(at.column, w);
    });
    return sheets;
}

function schedule(data, options, meta, breakers) {
    const { d, layout, bays } = data;
    const n = d.n_circuits;
    const trafo = (name, count, t) => [name, String(count), g(t.sn_mva), `${g(t.vn_hv_kv)}/${g(t.vn_lv_kv)}`, t.vector_group, g(t.vk_percent), g(t.vkr_percent), `±${t.tap_range} × ${g(t.tap_step_percent)}`, String(Math.round(t.pfe_kw))];
    const place = d.hvdc ? { array: 'Array cable', sea: 'Seabed, DC cables', landfall: 'Landfall, DC cables', land: 'Land, DC cables', grid: 'Land, grid connection' }
        : { array: 'Array cable', sea: 'Seabed', landfall: 'Landfall', land: 'Land, export circuits', grid: 'Land, grid connection' };
    const loaded = (key, name) => data.ratings.find((r) => (r.where === place[key] || (r.overhead && r.where === { land: 'Overhead line, export circuits', grid: 'Overhead line, grid connection' }[key])) && r.cable === name);
    const total = (key) => d.circuits.reduce((a, c) => a + c[key], 0);
    const dcLinks = d.hvdc;
    const cable = (name, c, key, circuits, km) => {
        const r = loaded(key, c.name);
        return [name, c.name, circuits, fix(km, 1), r?.depth_m ? g(r.depth_m) : null, r?.rho ? g(r.rho) : null, c.steady_i_ka ? String(Math.round(1000 * c.steady_i_ka)) : null, String(Math.round(1000 * c.max_i_ka)),
            r ? String(Math.round(r.current_a)) : null, r ? fix(r.loading_pct, 0) : null];
    };
    const kinds = new Map();
    breakers.forEach((b) => {
        const where = b.tag === 'array' ? 'Offshore substation, array side' : b.tag === 'main' ? (d.direct ? 'Connection point' : 'Grid side, onshore') : 'Export voltage, on- and offshore';
        const key = [where, b.um, b.ir, b.ik].join();
        kinds.set(key, { where, b, count: (kinds.get(key)?.count || 0) + 1 });
    });
    const blocks = [
        ['Transformers', [['Equipment'], ['Number', 'right'], ['Rating\nMVA', 'right'], ['Voltage\nkV', 'right'], ['Vector\ngroup'], ['uk\n%', 'right'], ['uR\n%', 'right'], ['Taps\n%', 'right'], ['No-load\nlosses kW', 'right']],
            [...(d.trafo_on ? [trafo(d.hvdc ? 'Converter transformer on land' : 'Grid transformer', n, d.trafo_on)] : []), trafo(d.hvdc ? 'Converter transformer at sea' : 'Offshore transformer', n * d.transformers_per_circuit, d.trafo_off),
                ...(d.aux ? [trafo('Earthing and auxiliary transformer', n * d.transformers_per_circuit, { ...d.aux.trafo, vector_group: d.aux.trafo.connection })] : []), trafo('Turbine transformer', data.summary.turbines, d.trafo_wt)]],
        ['Cables', [['Section'], ['Type'], ['Circuits', 'right'], ['Length\nkm', 'right'], ['Depth\nm', 'right'], ['Soil\nK·m/W', 'right'], ['Continuous\nrating A', 'right'], ['Rating with\nwind load A', 'right'], ['Highest\ncurrent A', 'right'], ['Loading\n%', 'right']],
            [...layout.cable_totals.map((r) => cable('Array cable', d.array_cables[r.cable], 'array', '–', r.length_km)),
                cable('Submarine cable', d.cables.sea, 'sea', String(n), total('sea_km') * (dcLinks ? dcLinks.cables / dcLinks.poles : 1)), ...(d.cables.landfall ? [cable('Landfall cable', d.cables.landfall, 'landfall', String(n), total('landfall_km'))] : []),
                ...(d.cables.land ? [cable(d.cables.land.material === 'overhead' ? 'Overhead line' : 'Land cable', d.cables.land, 'land', String(n), total('land_km'))] : []),
                ...(d.cables.grid && !d.direct ? [cable(d.cables.grid.material === 'overhead' ? 'Overhead line to the grid' : 'Grid cable', d.cables.grid, 'grid', String(d.n_grid), d.n_grid * d.grid_km)] : []),
                ...(data.link ? [['Interlink', data.link.cable, String(data.link.parallel), fix(data.link.parallel * data.link.links.reduce((a, p) => a + p.km, 0), 1), ...Array(6).fill(null)]] : [])]],
        ['Reactive power compensation', [['Equipment'], ['Number', 'right'], ['Rating\nMvar', 'right'], ['Voltage\nkV', 'right'], ['Remarks']],
            [...(d.reactor_on_mvar ? [['Shunt reactor onshore', String(n), g(d.reactor_on_mvar), g(d.direct ? data.kvg : data.kve), 'one per export circuit']] : []),
                ...(d.reactor_off_mvar ? [['Shunt reactor offshore', String(n), g(d.reactor_off_mvar), g(data.kve), 'one per export circuit']] : []),
                ...(dcLinks ? [['Converter on land', String(n), `±${g(0.5 * dcLinks.converter_mva)}`, g(data.kve), `${g(dcLinks.converter_mva)} MVA, reactive power within its rating`]] : []),
                ...(d.statcom_mvar ? [['STATCOM', String(n), `±${g(d.statcom_mvar)}`, g(d.direct ? data.kvg : data.kve), 'one per export circuit']] : []),
                ...(d.filter_mvar ? (data.filterParts.length ? data.filterParts.map((f) => [`Filter, ${f.type}`, '1', g(f.mvar_50hz), g(data.kvg), `tuned to order ${g(f.tuning_order, 3)}, quality ${g(f.quality, 3)}`])
                    : [['Harmonic filter', '1', g(d.filter_mvar), g(data.kvg), '']]) : []),
                ...(d.filter_reactor_mvar ? [['Shunt reactor of the filter', '1', g(d.filter_reactor_mvar), g(data.kvg), 'switched together with the filter']] : [])]],
        ['Switchgear: circuit breaker bays', [['Place'], ['Number', 'right'], ['Rated\nvoltage kV', 'right'], ['Rated\ncurrent A', 'right'], ['Breaking\ncurrent kA', 'right'], ['Making\ncurrent kA', 'right']],
            [...kinds.values()].sort((a, b) => b.b.um - a.b.um || a.where.localeCompare(b.where) || b.b.ir - a.b.ir).map(({ where, b, count }) => [where, String(count), g(b.um), String(b.ir), b.ik ? g(b.ik) : null, b.ip ? g(b.ip) : null])],
        ['Short-circuit currents (IEC 60909, maximum)', [['Place'], ['kV', 'right'], ['I"k3\nkA', 'right'], ['I"k1\nkA', 'right'], ['ip\nkA', 'right'], ['Ith (1 s)\nkA', 'right'], ['Breaking\ncurrent kA', 'right']],
            Object.values(data.fault).map((r) => [r.where, g(r.kv), fix(r.ik3_ka, 1), fix(r.ik1_ka, 1), fix(r.ip_ka, 1), fix(r.ith_ka, 1), r.breaker_ka ? g(r.breaker_ka) : null])],
        ['Wind turbines', [['Quantity'], ['Value', 'right'], ['Unit']], [['Number', String(data.summary.turbines), ''], ['Rated power', g(data.turbine.mw), 'MW'],
            ...(data.turbine.mva ? [['Converter rating', g(data.turbine.mva), 'MVA']] : []), ['Generator voltage', g(data.kvt), 'kV'], ['Installed power', g(data.summary.installed_mw), 'MW']]]
    ].filter(([, , rows]) => rows.length);
    const sheets = tableSheets(blocks, options, meta);
    notes(sheets[0], 'Basis', [
        `Load flow at full power and Q = 0 and at every corner of the grid code (${data.code}).`,
        data.load ? `Cable ratings: IEC 60287 in the soil given in the table; the rating with wind load is for ${data.load}.` : null,
        'Highest current: at a corner of the reactive power requirement.',
        Object.keys(data.fault).length ? 'Breaking currents: the next standard value above the highest calculated short-circuit current.' : 'Short-circuit currents were not calculated; the switchgear has no breaking current.',
        'Rated voltages: IEC 62271-1. Rated currents: the next standard value for the equipment of the bay.',
        data.doubleBusbar || data.doubleArray || data.exportOn === 'double' || data.exportOff === 'double' ? 'The bus couplers are not in the list; each has the ratings of its busbar.' : null,
        'Preliminary design: replace typical data with those of the manufacturers.'
    ]);
    return sheets;
}

// ---- the set ---------------------------------------------------------------------------------------------------------------------------------

/**
 * The drawing set of a design.
 * @param {object} result of the study
 * @param {object} request it was calculated for
 * @param {object} options { meta: title block, detailed, coloured, paper: 'auto' or a key of PAPER, turbines: [{ id, name }] }
 */
export function singleLineSheets(result, request, { meta = {}, detailed = true, coloured = true, paper = 'auto', turbines = [] } = {}) {
    const data = drawingData(result, request);
    const palette = new Map([[data.kvg, '#a81c1c'], [data.kve, data.kve === data.kvg ? '#a81c1c' : '#0d4a9b'], [data.kva, '#1a6b2f'], [data.kvt, '#5b4a8a'], [33, '#8a5a00'], ['dc', '#c2410c']].reverse());
    const colors = (kv) => (coloured ? palette.get(kv) || '#000000' : '#000000');
    const levels = (list) => (coloured ? [...new Set(list)].map((kv) => [kv, colors(kv)]) : []);
    const options = { detailed, colors, levels, paper, turbines };
    const drawing = overall(data, options);
    const fit = choosePaper(drawing.width, drawing.height, paper);
    const sheet = newSheet(fit.name, 'Overall single line diagram', meta);
    const { area } = sheet;
    sheet.within(area.x + (area.w - drawing.width * fit.k) / 2 + drawing.offset * fit.k, area.y + Math.max(0, (area.h - drawing.height * fit.k) / 2), fit.k, () => drawing.draw(sheet));
    legend(sheet, LEGEND.map((l) => l[0]).filter((name) => name !== 'Wind turbine' && (name !== 'Shunt reactor' || data.d.reactor_on_mvar || data.d.reactor_off_mvar) && (name !== 'STATCOM converter' || data.d.statcom_mvar) && (name !== 'HVDC converter' || data.d.hvdc)),
        [...levels([data.kvg, data.kve, data.kva]), ...(data.d.hvdc && coloured ? [['DC', colors('dc')]] : [])], detailed);
    const { bays } = data;
    const doubles = [[data.doubleBusbar, data.kvg, 'onshore'], [data.exportOn === 'double', data.kve, 'onshore'], [data.exportOff === 'double', data.kve, 'offshore'], [data.doubleArray, data.kva, 'offshore']]
        .filter(([on]) => on).map(([, kv, place]) => `${place} at ${g(kv)} kV`);
    notes(sheet, 'Notes', [
        `${g(data.summary.installed_mw)} MW, ${data.summary.turbines} turbines of ${g(data.turbine.mw)} MW. Array cables: see the next sheet.`,
        `Array feeder bays: ${g(bays.feeder.um)} kV, ${bays.feeder.ir} A${bays.feeder.ik ? `, ${g(bays.feeder.ik)} kA` : ''}.`,
        `Switchgear: rated voltage, rated current${bays.main.ik ? ', breaking current. Proposed standard values (IEC 62271) from the load flow and the short-circuit study.' : '. Proposed standard values (IEC 62271); the breaking current needs the short-circuit study.'}`,
        detailed ? 'Disconnectors, earthing switches, current transformers and arresters: typical arrangement of a bay, not sized by the study.' : 'Disconnectors: typical arrangement of a bay.',
        doubles.length ? `Double busbar ${doubles.join(' and ')}: every bay has a disconnector to each busbar.` : null,
        data.exportOn || data.exportOff ? `The export circuits share the ${g(data.kve)} kV busbar ${[data.exportOff ? 'offshore' : '', data.exportOn ? 'onshore' : ''].filter(Boolean).join(' and ')}.` : null,
        data.d.aux ? `Every array busbar has an earthing transformer with an auxiliary winding: ${g(data.d.aux.trafo.earth_fault_ka)} kA earth-fault current, ${g(data.d.aux.load_mw)} MW auxiliaries per substation.` : null,
        data.d.hvdc ? `HVDC: ${data.d.hvdc.link}${data.d.hvdc.poles > 1 ? '; the metallic return cable beside the two pole cables is not drawn' : '; both cables are drawn as one line'}. The DC switchgear, the converter reactors and the starting equipment are not drawn.` : null,
        `Switches are drawn open, as IEC 60617 shows them. In normal operation every ${data.d.hvdc ? 'link' : 'export circuit'} is in service.`
    ]);
    const sheets = [sheet, ...arraySheets(data, options, meta), ...schedule(data, options, meta, drawing.breakers)];
    sheets.forEach((s, i) => { s.index = i + 1; s.total = sheets.length; s.number(); });
    sheets.breakers = drawing.breakers;
    return sheets;
}
