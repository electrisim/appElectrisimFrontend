// OvervoltageCascadeResultsDialog.js - results of the Overvoltage Cascade study
import { attachBackdropCloseHandler, parkOverlayForCanvas } from '../utils/dialogStyles.js?v=4b97fab69e';

const INK = '#191919';
const MUTED = '#666666';
const LINE = '#257de0';
const CRITICAL = '#dc3c3d';
const GOOD = '#0aac23';
const ROWS_SHOWN = 15;
const STEP_MS = 1600;

export function mw(value) {
    const n = Number(value);
    return Number.isFinite(n) ? `${n.toLocaleString('en-US', { maximumFractionDigits: n < 10 ? 1 : 0 })} MW` : '—';
}

export function seconds(value) {
    return `${Number(value).toLocaleString('en-US', { maximumFractionDigits: 2 })} s`;
}

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/** One sentence for the whole study. */
export function verdict(r) {
    const s = r.summary;
    const worst = r.events[0];
    if (!s.events_with_cascade) {
        return s.no_solution
            ? { tone: 'bad', text: 'No unit trips on overvoltage, but the network has no solution after some first events.',
                detail: `${plural(s.no_solution, 'first event leaves', 'first events leave')} the load flow without a solution. See the table.` }
            : { tone: 'good', text: `No cascade: after each of the ${s.events} first events every other unit stays connected.`,
                detail: `The highest voltage after an event is ${Math.max(...r.events.map((e) => e.vmax || 0)).toFixed(3)} p.u.` };
    }
    const all = worst.total_mw >= s.generation_mw - 0.5;
    const text = `${worst.text} (${mw(worst.first_mw)}) trips ${plural(worst.trips, 'more unit', 'more units')}: `
        + `${all ? `all ${mw(s.generation_mw)} are` : `${mw(worst.total_mw)} of ${mw(s.generation_mw)} is`} gone in ${seconds(worst.duration_s)}.`;
    let detail = `${s.events_with_cascade} of ${plural(s.events, 'first event', 'first events')} ${s.events_with_cascade === 1 ? 'starts' : 'start'} a cascade.`;
    if (!worst.solved) detail += ' The chain ends without a load-flow solution.';
    const collapsed = r.events.filter((e) => !e.solved && !e.trips);
    if (collapsed.length) {
        detail += ` ${collapsed.length === 1 ? collapsed[0].text : plural(collapsed.length, 'first event', 'first events')}`
            + `${collapsed.length === 1 ? ' trips no unit but leaves' : ' trip no unit but leave'} the load flow without a solution.`;
    }
    if (r.settings.limit_mw > 0) {
        detail += s.events_over_limit
            ? ` ${plural(s.events_over_limit, 'event exceeds', 'events exceed')} the limit of ${mw(r.settings.limit_mw)}.`
            : ` All of them stay within the limit of ${mw(r.settings.limit_mw)}.`;
        return { tone: s.events_over_limit ? 'bad' : 'good', text, detail };
    }
    return { tone: 'bad', text, detail };
}

/** MW lost in one step: the first event, trips and units that are cut off. */
const lostIn = (step) => step.actions.filter((a) => a.what !== 'reactor').reduce((sum, a) => sum + a.mw, 0);

/** What happens in one step, in words. */
export function stepText(step) {
    const parts = step.actions.map((a) => {
        if (a.what === 'trip') return `${a.name} trips, ${mw(a.mw)}`;
        if (a.what === 'reactor') return `${a.name} switches in, ${Math.round(a.mvar)} Mvar`;
        if (a.what === 'cut_off') return `${a.name} is cut off, ${mw(a.mw)}`;
        return a.mw > 0 ? `${a.name} is lost, ${mw(a.mw)}` : `${a.name} is lost`;
    });
    return parts.join('; ');
}

/**
 * The voltage of every unit against time as steps, ending where the unit trips.
 * Returns [{ name, mw, points: [[t, v]], trip: { t, v } | null }] for the units still connected after the first event.
 */
export function voltageTraces(event, units, tEnd) {
    const gone = new Map();
    event.steps.forEach((s) => s.actions.forEach((a) => {
        if (a.what === 'trip' || a.what === 'cut_off' || (a.what === 'event' && event.kind === 'unit')) gone.set(a.id, { t: s.t, what: a.what });
    }));
    return units.map((u, i) => {
        const end = gone.get(u.id);
        if (end && end.what !== 'trip') return null;
        const points = [];
        let last = null;
        for (const s of event.steps) {
            const v = s.v?.[i];
            if (v == null) break;
            if (last !== null) points.push([s.t, last]);
            if (end && s.t >= end.t) return { name: u.name, mw: u.p_mw, points, trip: { t: end.t, v: last } };
            points.push([s.t, v]);
            last = v;
        }
        if (last === null) return null;
        points.push([tEnd, last]);
        return { name: u.name, mw: u.p_mw, points, trip: null };
    }).filter(Boolean);
}

/**
 * Where the names at the line ends go: beside, above or below the end, wherever they cross the fewest lines and names.
 * ``ends``: [{ x, y, text }], ``segments``: [[x1, y1, x2, y2]], ``area``: { left, right, top, bottom }. Returns [{ x, y, text }] (baseline start).
 */
export function placeLabels(ends, segments, area, charWidth = 6.7, height = 12) {
    const placed = [];
    const overlap = (p, q) => p.x < q.x + q.w && q.x < p.x + p.w && p.y - height < q.y + 3 && q.y - height < p.y + 3;
    const crossed = (p) => segments.filter(([x1, y1, x2, y2]) => Math.max(x1, x2) > p.x && Math.min(x1, x2) < p.x + p.w
        && Math.max(y1, y2) > p.y - height && Math.min(y1, y2) < p.y + 3).length;
    [...ends].sort((a, b) => a.y - b.y).forEach((e) => {
        const w = e.text.length * charWidth;
        const spots = [];
        [4, -9, 20, 34, -23, 48].forEach((dy, i) => {        // the nearest free spot wins
            spots.push({ x: e.x + 10, y: e.y + dy, w, far: i }, { x: e.x - 10 - w, y: e.y + dy, w, far: i + 0.5 });
        });
        const cost = (p) => 10 * placed.filter((q) => overlap(p, q)).length + 3 * crossed(p) + 0.4 * p.far
            + (p.x < area.left || p.x + p.w > area.right || p.y - height < area.top - 10 || p.y > area.bottom ? 50 : 0)
            + 10 * ends.filter((o) => o !== e && o.x > p.x - 6 && o.x < p.x + w + 6 && o.y > p.y - height - 4 && o.y < p.y + 6).length;
        const best = spots.reduce((a, b) => (cost(b) < cost(a) ? b : a));
        placed.push({ ...best, text: e.text });
    });
    return placed;
}

export function resultsCsv(r) {
    const cell = (v) => {
        let t = v == null ? '' : String(v);
        if (typeof v === 'string' && /^[=+\-@\t\r]/.test(t)) t = `'${t}`;
        return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
    };
    const head = ['First event', 'Step', 'Time (s)', 'What happens', 'Lost so far (MW)', 'Highest voltage (p.u.)', ...r.units.map((u) => `${u.name} (p.u.)`)];
    const lines = r.events.flatMap((e) => {
        let sum = 0;
        return e.steps.map((s, i) => {
            sum += lostIn(s);
            return [e.text, i, s.t, stepText(s) + (s.v ? '' : ' (no load-flow solution)'), Math.round(sum * 1000) / 1000, s.vmax, ...(s.v || r.units.map(() => null))];
        });
    });
    return [head, ...lines].map((row) => row.map(cell).join(',')).join('\r\n');
}

function el(tag, style, text) {
    const node = document.createElement(tag);
    if (style) node.style.cssText = style;
    if (text != null) node.textContent = text;
    return node;
}

function svgEl(tag, attrs, text) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.entries(attrs || {}).forEach(([k, v]) => node.setAttribute(k, v));
    if (text != null) node.textContent = text;
    return node;
}

export class OvervoltageCascadeResultsDialog {
    constructor(results, graph) {
        this.results = results;
        this.graph = graph || null;
        this._event = results.events[0];
        this._all = false;
    }

    show() {
        const overlay = el('div', 'position:fixed;inset:0;background:rgba(0,0,0,0.55);z-index:10000;display:flex;align-items:center;justify-content:center;padding:16px;');
        overlay.className = 'overvoltage-cascade-results-overlay';
        this._overlay = overlay;
        const box = el('div', `background:#fff;border-radius:10px;box-shadow:0 8px 32px rgba(0,0,0,0.28);max-width:1180px;width:100%;max-height:94vh;display:flex;flex-direction:column;overflow:hidden;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;color:${INK};`);
        const close = () => { this._stopPlaying(); this._park?.dismiss?.(); overlay.remove(); };

        const header = el('div', 'padding:16px 24px;border-bottom:1px solid #e9ecef;display:flex;align-items:center;justify-content:space-between;flex-shrink:0;');
        header.appendChild(el('h2', 'margin:0;font-size:18px;font-weight:700;', 'Overvoltage Cascade'));
        const x = el('button', 'border:none;background:transparent;font-size:24px;line-height:1;cursor:pointer;color:#6c757d;padding:0 4px;', '×');
        x.title = 'Close';
        x.setAttribute('aria-label', 'Close');
        x.onclick = close;
        header.appendChild(x);

        const body = el('div', 'flex:1;overflow-y:auto;padding:18px 24px;');
        this._body = body;
        this._chain = el('div');
        body.append(this._verdict(), this._tiles(), this._chain, this._comparison(), this._events(), this._units(), this._notes());
        this._drawChain();

        const footer = el('div', 'padding:12px 24px;border-top:1px solid #e9ecef;display:flex;justify-content:flex-end;gap:8px;flex-shrink:0;background:#fafbfc;');
        const csv = this._button('Download CSV', false);
        csv.onclick = () => this._downloadCsv();
        const done = this._button('Close', true);
        done.onclick = close;
        footer.append(csv, done);
        box.append(header, body, footer);
        overlay.appendChild(box);
        attachBackdropCloseHandler(overlay, box, close);
        document.body.appendChild(overlay);
        return overlay;
    }

    _button(text, primary) {
        const b = el('button', `padding:8px 16px;border-radius:6px;font-size:13px;font-weight:600;cursor:pointer;border:1px solid ${primary ? '#0b5ed7' : '#ced4da'};background:${primary ? '#0b5ed7' : '#fff'};color:${primary ? '#fff' : '#343a40'};`, text);
        b.type = 'button';
        return b;
    }

    _heading(text, sub) {
        const wrap = el('div', 'margin:22px 0 10px;');
        wrap.appendChild(el('div', 'font-size:15px;font-weight:700;', text));
        if (sub) wrap.appendChild(el('div', `font-size:12px;color:${MUTED};margin-top:2px;line-height:1.5;`, sub));
        return wrap;
    }

    _verdict() {
        const v = verdict(this.results);
        const bad = v.tone === 'bad';
        const box = el('div', `padding:14px 16px;border-radius:8px;border:1px solid ${bad ? '#f1b5b6' : '#a9dfb1'};background:${bad ? '#fdf1f1' : '#eefaf0'};`);
        box.appendChild(el('div', 'font-size:17px;font-weight:700;line-height:1.4;', `${bad ? '✕' : '✓'}  ${v.text}`));
        box.appendChild(el('div', `font-size:13px;color:${MUTED};margin-top:4px;line-height:1.5;`, v.detail));
        return box;
    }

    _tiles() {
        const r = this.results;
        const s = r.summary;
        const row = el('div', 'display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin-top:12px;');
        const closest = r.units.filter((u) => u.can_trip).sort((a, b) => (a.trip_pu - a.v_before) - (b.trip_pu - b.v_before))[0];
        [
            [mw(s.max_total_mw), 'largest loss of generation'],
            [`${s.events_with_cascade} of ${s.events}`, 'first events that start a cascade'],
            [`${Math.max(...r.events.map((e) => e.vmax || 0)).toFixed(3)} p.u.`, 'highest voltage'],
            [closest ? `${(closest.trip_pu - closest.v_before).toFixed(3)} p.u.` : '—', closest ? `smallest margin before the event (${closest.name})` : 'smallest margin before the event']
        ].forEach(([value, label]) => {
            const tile = el('div', 'border:1px solid #e3e6e9;border-radius:8px;padding:10px 14px;');
            tile.append(el('div', 'font-size:22px;font-weight:700;', value), el('div', `font-size:12px;color:${MUTED};`, label));
            row.appendChild(tile);
        });
        return row;
    }

    // ------------------------------------------------------------------ the chain of one event
    _drawChain() {
        const e = this._event;
        this._chain.replaceChildren();
        const head = el('div', 'display:flex;align-items:flex-end;justify-content:space-between;gap:12px;');
        const sub = e.trips
            ? 'Voltage at each unit. A line ends where the unit trips. Dashed: overvoltage setting.'
            : e.solved ? 'Voltage at each unit after the event. No unit trips. Dashed: overvoltage setting.'
                : 'The load flow has no solution after this event: the network cannot carry the power at a stable voltage.';
        head.appendChild(this._heading(`The chain: ${e.text}`, sub));
        const play = this._button('▶ Play on the diagram', false);
        play.style.marginBottom = '10px';
        play.style.whiteSpace = 'nowrap';
        play.onclick = () => this._play();
        head.appendChild(play);
        this._chain.append(head, ...(e.steps[0].v ? [this._chart(e)] : []), this._stepList(e));
    }

    _chart(e) {
        const W = 1120, H = 330, L = 58, R = 190, T = 18, B = 42;
        const wrap = el('div', 'border:1px solid #e3e6e9;border-radius:8px;overflow:hidden;background:#fff;');
        const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, width: '100%', role: 'img', 'aria-label': `Voltage at each unit after: ${e.text}` });
        svg.style.display = 'block';
        const last = e.steps[e.steps.length - 1].t;
        const tEnd = last > 0 ? last * 1.12 : 1;
        const traces = voltageTraces(e, this.results.units, tEnd);
        const settings = [...new Set(this.results.units.filter((u) => u.can_trip).map((u) => u.trip_pu))];
        const before = this.results.units.map((u) => u.v_before);
        const values = [...traces.flatMap((t) => t.points.map((p) => p[1])), ...settings, ...before];
        let lo = Math.floor((Math.min(...values) - 0.005) * 50) / 50;
        const hi = Math.ceil((Math.max(...values) + 0.005) * 50) / 50;
        if (hi - lo < 0.04) lo = hi - 0.04;
        const lead = tEnd * 0.1;
        const X = (t) => L + (t + lead) / (tEnd + lead) * (W - L - R);
        const Y = (v) => T + (hi - v) / (hi - lo) * (H - T - B);
        const text = (x, y, s, o = {}) => svg.appendChild(svgEl('text', { x, y, 'font-size': 12, fill: MUTED, ...o }, s));
        const step = hi - lo > 0.12 ? 0.04 : 0.02;
        for (let v = lo; v <= hi + 1e-9; v += step) {
            svg.appendChild(svgEl('path', { d: `M${L} ${Y(v)}H${W - R}`, stroke: '#ececec' }));
            text(L - 8, Y(v) + 4, v.toFixed(2), { 'text-anchor': 'end' });
        }
        const nice = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200].find((n) => tEnd / n <= 9) || tEnd / 8;
        for (let t = 0; t <= tEnd + 1e-9; t += nice) {
            svg.appendChild(svgEl('path', { d: `M${X(t)} ${H - B}v5`, stroke: '#bbbbbb' }));
            text(X(t), H - B + 19, seconds(Math.round(t * 100) / 100), { 'text-anchor': 'middle' });
        }
        text(L, T - 5, 'Voltage, p.u.');
        text((L + W - R) / 2, H - 6, 'Time after the first event', { 'text-anchor': 'middle' });
        settings.slice(0, 4).forEach((v) => {
            svg.appendChild(svgEl('path', { d: `M${L} ${Y(v)}H${W - R}`, stroke: '#555555', 'stroke-width': 1.5, 'stroke-dasharray': '6 4' }));
            text(L + 6, Y(v) - 5, `setting ${v.toFixed(3).replace(/0$/, '')}`, { fill: '#444444' });
        });
        const segments = [];
        const ends = [];
        traces.forEach((t) => {
            const i = this.results.units.findIndex((u) => u.name === t.name);
            const pts = [[-lead, before[i]], [0, before[i]], ...t.points].map(([a, b]) => [X(a), Y(b)]);
            pts.slice(1).forEach((p, k) => segments.push([...pts[k], ...p]));
            const p = svgEl('path', { d: 'M' + pts.map(([a, b]) => `${a.toFixed(1)} ${b.toFixed(1)}`).join('L'), fill: 'none', stroke: LINE, 'stroke-width': 2, 'stroke-linejoin': 'round' });
            p.appendChild(svgEl('title', {}, `${t.name}: ${t.trip ? `trips after ${seconds(t.trip.t)} at ${t.trip.v.toFixed(3)} p.u.` : 'stays connected'}`));
            svg.appendChild(p);
            const [x, y] = pts[pts.length - 1];
            ends.push({ x, y, trip: !!t.trip, text: t.trip ? `${t.name}, ${mw(t.mw)}` : `${t.name} stays` });
        });
        const settingLines = settings.slice(0, 4).map((v) => [L, Y(v), W - R, Y(v)]);
        ends.filter((l) => l.trip).forEach((l) => {
            const d = `M${l.x - 5} ${l.y - 5}l10 10M${l.x + 5} ${l.y - 5}l-10 10`;
            const c = svgEl('g', { stroke: CRITICAL, 'stroke-width': 3, 'stroke-linecap': 'round' });
            c.append(svgEl('path', { d, stroke: '#ffffff', 'stroke-width': 7 }), svgEl('path', { d }));
            svg.appendChild(c);
        });
        placeLabels(ends, [...segments, ...settingLines], { left: L, right: W, top: T, bottom: H - B }).forEach((l) => {
            text(l.x, l.y, l.text, { fill: INK, 'font-weight': 600, stroke: '#ffffff', 'stroke-width': 3, 'paint-order': 'stroke' });
        });
        e.steps.filter((s) => s.actions.some((a) => a.what === 'reactor')).forEach((s) => {
            svg.appendChild(svgEl('path', { d: `M${X(s.t)} ${T}V${H - B}`, stroke: GOOD, 'stroke-width': 1.5 }));
            text(X(s.t) + 5, H - B - 8, 'reactors in', { fill: '#006c10' });
        });
        wrap.appendChild(svg);
        return wrap;
    }

    _stepList(e) {
        const table = el('table', 'border-collapse:collapse;width:100%;font-size:12px;margin-top:8px;');
        const td = 'padding:6px 10px;border-bottom:1px solid #f0f1f2;';
        let sum = 0;
        const head = el('tr');
        ['Time', 'What happens', 'Lost so far', 'Highest voltage then'].forEach((t) => head.appendChild(el('th', 'padding:6px 10px;text-align:left;font-weight:600;background:#f6f7f8;', t)));
        table.appendChild(head);
        e.steps.forEach((s) => {
            sum += lostIn(s);
            const tr = el('tr');
            [seconds(s.t), stepText(s), mw(sum), s.vmax == null ? 'no load-flow solution' : `${s.vmax.toFixed(3)} p.u.`].forEach((t, i) => tr.appendChild(el('td', td + (i === 0 ? 'white-space:nowrap;font-weight:600;' : ''), t)));
            table.appendChild(tr);
        });
        return table;
    }

    // ------------------------------------------------------------------ measures, events, units
    _comparison() {
        const r = this.results;
        const wrap = el('div');
        wrap.appendChild(this._heading('Same first events, one measure at a time', 'Largest further loss of generation after one first event.'));
        const max = Math.max(...r.comparison.map((c) => c.max_tripped_mw), 1);
        r.comparison.forEach((c, i) => {
            const row = el('div', 'display:grid;grid-template-columns:340px 1fr;gap:12px;align-items:center;padding:5px 0;');
            row.title = `${c.name}: ${mw(c.max_tripped_mw)} at most, ${c.events_with_cascade} of ${r.summary.events} first events start a cascade`;
            row.appendChild(el('div', `font-size:13px;${i === 0 ? 'font-weight:700;' : ''}`, c.name));
            const line = el('div', 'display:flex;align-items:center;gap:8px;height:18px;');
            line.appendChild(el('div', `height:16px;width:calc((100% - 260px) * ${c.max_tripped_mw / max});min-width:2px;background:${LINE};border-radius:0 4px 4px 0;`));
            line.appendChild(el('div', 'font-size:12px;font-weight:600;white-space:nowrap;', mw(c.max_tripped_mw)));
            line.appendChild(el('div', `font-size:12px;color:${MUTED};white-space:nowrap;`, `${c.events_with_cascade} of ${r.summary.events} events${c.no_solution ? `, ${c.no_solution} without a solution` : ''}`));
            row.appendChild(line);
            wrap.appendChild(row);
        });
        return wrap;
    }

    _table(columns, rows, onRow) {
        const holder = el('div', 'overflow-x:auto;border:1px solid #e3e6e9;border-radius:8px;');
        const table = el('table', 'border-collapse:collapse;width:100%;font-size:12px;');
        const head = el('tr');
        columns.forEach((t) => head.appendChild(el('th', 'padding:8px 10px;text-align:left;font-weight:600;background:#f6f7f8;border-bottom:1px solid #e3e6e9;white-space:nowrap;', t)));
        const thead = el('thead');
        thead.appendChild(head);
        const tbody = el('tbody');
        rows.forEach((cells, i) => {
            const tr = el('tr');
            cells.forEach((t) => tr.appendChild(el('td', 'padding:7px 10px;border-bottom:1px solid #f0f1f2;white-space:nowrap;', t)));
            onRow?.(tr, i);
            tbody.appendChild(tr);
        });
        table.append(thead, tbody);
        holder.appendChild(table);
        return holder;
    }

    _events() {
        const r = this.results;
        const wrap = el('div');
        wrap.appendChild(this._heading('First events, largest loss first', 'Click an event to see its chain above.'));
        const holder = el('div');
        const draw = () => {
            const events = this._all ? r.events : r.events.slice(0, ROWS_SHOWN);
            holder.replaceChildren(this._table(['First event', 'Lost first', 'Units that trip', 'Tripped', 'Total loss', 'Duration', 'Highest voltage'],
                events.map((e) => [e.text, mw(e.first_mw), String(e.trips), mw(e.tripped_mw), mw(e.total_mw), e.trips ? seconds(e.duration_s) : '—',
                    e.solved ? `${e.vmax.toFixed(3)} p.u.` : `${e.vmax == null ? '' : `${e.vmax.toFixed(3)} p.u., then `}no solution`]),
                (tr, i) => {
                    const e = events[i];
                    tr.style.cursor = 'pointer';
                    tr.tabIndex = 0;
                    if (e === this._event) tr.style.background = '#e7f0fd';
                    const pick = () => { this._event = e; this._drawChain(); draw(); this._chain.scrollIntoView({ block: 'start', behavior: 'smooth' }); };
                    tr.onclick = pick;
                    tr.onkeydown = (ev) => { if (ev.key === 'Enter') pick(); };
                }));
            if (r.events.length > ROWS_SHOWN) {
                const b = this._button(this._all ? `Show the first ${ROWS_SHOWN}` : `Show all ${r.events.length} events`, false);
                b.style.marginTop = '8px';
                b.onclick = () => { this._all = !this._all; draw(); };
                holder.appendChild(b);
            }
        };
        draw();
        wrap.appendChild(holder);
        return wrap;
    }

    _units() {
        const r = this.results;
        const wrap = el('div');
        wrap.appendChild(this._heading('Generating units'));
        wrap.appendChild(this._table(['Unit', 'Bus', 'P', 'Q', 'Voltage before', 'Trips above', 'Delay', 'Trips in'],
            r.units.map((u) => [u.name, `${u.bus} (${u.vn_kv} kV)`, mw(u.p_mw), `${Math.round(u.q_mvar)} Mvar${u.holds_v ? ', holds the voltage' : ''}`, `${u.v_before.toFixed(3)} p.u.`,
                u.can_trip ? `${u.trip_pu} p.u.` : 'does not trip', u.can_trip ? seconds(u.delay_s) : '—', `${u.trips_in} of ${r.summary.events} events`])));
        return wrap;
    }

    _notes() {
        const r = this.results;
        const s = r.settings;
        const wrap = el('div', `font-size:12px;color:${MUTED};line-height:1.6;margin-top:16px;`);
        [
            s.q_mode !== 'as_drawn'
                ? `${s.q_mode === 'chosen' ? 'The marked static generators' : 'Static generators'} hold their voltage from before the event with up to ± ${s.q_range_percent} % of P in reactive power.`
                : 'Static generators keep their reactive power as drawn until they trip. A negative Q absorbs reactive power and is lost with the unit.',
            'After each step the load flow is solved again. Transformer taps and shunts stay as they were, except automatic reactors: they need seconds to minutes.',
            'The study follows steady states. Oscillations, loss of synchronism, frequency and load shedding are not simulated, so a real event can go further. '
                + 'Use it to find the critical first events, then simulate those dynamically.',
            ...r.notes
        ].forEach((t) => wrap.appendChild(el('div', 'margin-bottom:4px;', `• ${t}`)));
        return wrap;
    }

    // ------------------------------------------------------------------ on the diagram
    _cellOf(id, name) {
        const model = this.graph?.getModel?.();
        const cell = model?.getCell?.(id);
        if (cell) return cell;
        try {
            if (typeof window.buildGraphCellLookupMap === 'function' && typeof window.resolveGraphCellForResult === 'function') {
                return window.resolveGraphCellForResult(window.buildGraphCellLookupMap(this.graph), { id, name }, this.graph);
            }
        } catch (e) { /* not found */ }
        return null;
    }

    _stopPlaying() {
        clearTimeout(this._timer);
        (this._marks || []).forEach((m) => m.destroy());
        this._marks = [];
        this._caption?.remove();
        this._caption = null;
    }

    _play() {
        if (!this.graph || typeof mxCellHighlight === 'undefined') return;
        this._stopPlaying();
        const e = this._event;
        this._park = parkOverlayForCanvas(this._overlay, { restoreLabel: 'Back to results', zIndex: 10002 });
        this._overlay._electrisimRestoreBtn?.addEventListener('click', () => this._stopPlaying());
        const caption = el('div', 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:10002;background:#191919;color:#fff;border-radius:10px;padding:12px 20px;font:600 16px/1.4 -apple-system,"Segoe UI",Arial,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.35);max-width:min(760px,70vw);text-align:center;');
        caption.className = 'overvoltage-cascade-caption';
        caption.setAttribute('role', 'status');
        document.body.appendChild(caption);
        this._caption = caption;
        let sum = 0;
        const step = (i) => {
            const s = e.steps[i];
            sum += lostIn(s);
            s.actions.forEach((a) => {
                const cell = this._cellOf(a.id, a.name);
                const state = cell && this.graph.view.getState(cell);
                if (!state) return;
                const mark = new mxCellHighlight(this.graph, a.what === 'reactor' ? GOOD : CRITICAL, 6, false);
                mark.opacity = 100;     // the default is a faint frame for dragging
                mark.highlight(state);
                this._marks.push(mark);
            });
            caption.replaceChildren(el('div', '', `${seconds(s.t)}: ${stepText(s)}`),
                el('div', 'font-weight:400;font-size:13px;color:#d0d0d0;', `${mw(sum)} lost · ${s.vmax == null ? 'no load-flow solution' : `highest voltage ${s.vmax.toFixed(3)} p.u.`}`));
            if (i + 1 < e.steps.length) this._timer = setTimeout(() => step(i + 1), STEP_MS);
        };
        step(0);
    }

    _downloadCsv() {
        const url = URL.createObjectURL(new Blob(['\ufeff' + resultsCsv(this.results)], { type: 'text/csv;charset=utf-8' }));
        const a = document.createElement('a');
        a.href = url;
        a.download = 'overvoltage_cascade.csv';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
}

globalThis.OvervoltageCascadeResultsDialog = OvervoltageCascadeResultsDialog;
