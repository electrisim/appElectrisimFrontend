/** Offshore Wind Farm Design: the onshore substation in the results. Its plan on the plot, to move and turn, the 3D view, the options, checks and files. */
import { checkField, el, numberField, selectField } from '../../map/mapDom.js?v=f81fa3089c';
import { SolidView } from '../../utils/solidView.js?v=0fe9951825';
import { STATION_DEFAULTS } from '../designModel.js?v=eefacab19e';
import { ARRANGEMENTS, buildStation, compareSwitchgear, placeKey, soundLine, stationFacts, yardName } from './station.js?v=fbee40e647';
import { BAY_NAMES } from './compose.js?v=55e7b014cd';
import { inLayout, onSite, shareOutside, toSite, touches } from './place.js?v=4950881f96';
import { planLabels, planShapes, poseTransform, shapesToSvg } from './plan.js?v=45fa2b2b5e';
import { PICTURE_CREDIT, pictureBox } from './groundPicture.js?v=2a30ffb828';
import { cameraOf, groundFor, northTurn, putGround, sceneOf, sunOf } from './scene.js?v=c58acce5c9';

export const STATION_CSS = `
.owf-st-bar{display:flex;flex-wrap:wrap;gap:6px 8px;align-items:center;margin:0 0 8px}
.owf-st-bar .owf-st-bar{display:contents}
.owf-st-bar .emap-check{margin:0 4px 0 0}
.owf-st-bar .emap-field{margin:0;flex:none;flex-direction:row;display:flex;align-items:center;gap:6px}
.owf-st-bar .emap-field select{width:auto}
.owf-st-bar .emap-field input[type=range]{width:90px;flex:none;margin:0 6px 0 0}
.owf-st-bar .emap-field span{margin:0;white-space:nowrap}
.emap .owf-st-bar button[aria-pressed=true]{background:#1565c0;border-color:#1565c0;color:#fff}
.owf-st-tabs{display:inline-flex;border:1px solid #1565c0;border-radius:6px;overflow:hidden}
.emap .owf-st-tabs button{border:0;border-radius:0;color:#1565c0;padding:7px 18px;font-weight:600}
.emap .owf-st-tabs button[aria-selected=true]{background:#1565c0;color:#fff}
.owf-st{display:flex;gap:14px;align-items:stretch}
.owf-st-view{position:relative;flex:1;min-width:0;height:calc(100vh - 342px);min-height:430px;border:1px solid #c5ced6;border-radius:6px;overflow:hidden;background:#e9eee3}
.owf-st-view:fullscreen{height:100vh;border:0;border-radius:0}
.owf-st-view svg,.owf-st-view canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;outline:none}
.owf-st-view svg:focus-visible,.owf-st-view canvas:focus-visible{box-shadow:inset 0 0 0 2px #1565c0}
.owf-st-view svg path,.owf-st-view svg circle,.owf-st-view svg line{vector-effect:non-scaling-stroke}
.owf-st-view svg g[data-id]:not([data-id=site]){cursor:pointer}
.owf-st-view svg .owf-st-on{filter:drop-shadow(0 0 3px #ef6c00) drop-shadow(0 0 2px #ef6c00)}
.owf-st-view svg text{font-family:Arial,sans-serif;paint-order:stroke;stroke:#fff;stroke-linejoin:round;pointer-events:none;fill:#1f2d3a}
.owf-st-names{position:absolute;inset:0;pointer-events:none;overflow:hidden}
.owf-st-names span{position:absolute;left:0;top:0;transform-origin:0 0;background:rgba(255,255,255,.9);border:1px solid #9fb0bf;border-radius:4px;padding:1px 6px;font-size:12px;line-height:1.35;white-space:nowrap;color:#1f2d3a}
.owf-st-names span small{display:block;color:#52606d;font-size:11px}
.owf-st-corner{position:absolute;left:10px;bottom:8px;font-size:11px;color:#1f2d3a;background:rgba(255,255,255,.86);border-radius:4px;padding:4px 8px;pointer-events:none;max-width:70%}
.owf-st-corner i{display:block;height:5px;border:1px solid #1f2d3a;border-top:0;margin-bottom:2px}
.owf-st-north{position:absolute;right:12px;top:12px;width:42px;height:42px;pointer-events:none}
.owf-st-say{position:absolute;left:10px;top:10px;max-width:calc(100% - 90px);background:rgba(255,255,255,.93);border:1px solid #9fb0bf;border-radius:4px;padding:4px 10px;font-size:12.5px;color:#1f2d3a;pointer-events:none;z-index:2}
.owf-st-say:empty{display:none}
.owf-st-tip{position:absolute;pointer-events:none;background:rgba(31,45,58,.93);color:#fff;font-size:12px;line-height:1.4;border-radius:4px;padding:5px 9px;max-width:300px;z-index:3}
.owf-st-side{flex:0 0 304px;max-height:calc(100vh - 342px);min-height:430px;overflow:auto;font-size:13px;padding-right:4px}
.owf-st-side h4{margin:14px 0 4px;font-size:13px}
.owf-st-side h4:first-child{margin-top:0}
.owf-st-side ul{list-style:none;margin:0;padding:0}
.owf-st-side li{display:flex;gap:8px;margin:0 0 7px;line-height:1.38}
.owf-st-side li i{font:700 12px/18px sans-serif;width:18px;height:18px;border-radius:50%;text-align:center;flex:none}
.owf-st-side .emap-table td,.owf-st-side .emap-table th{padding:3px 5px}
.owf-st-chips{display:flex;flex-wrap:wrap;gap:4px;margin:4px 0 10px}
.emap .owf-st-chips button{border:0;border-radius:10px;padding:2px 9px;font-size:12px;font-weight:600}
.emap .owf-st-chips .owf-pass{background:#e3f4e5;color:#14591c}
.emap .owf-st-chips .owf-review{background:#fff1cf;color:#6b4700}
.emap .owf-st-chips .owf-fail{background:#fde4e4;color:#8f1414}
.owf-st-card{border:1px solid #f0b27a;background:#fff8f0;border-radius:6px;padding:8px 10px;margin-bottom:8px}
.owf-st-card b{display:block}
.owf-st-size{font-size:15px;margin:0 0 2px}
@media (max-width:1180px){.owf-st{flex-direction:column}.owf-st-side{flex:none;max-height:none;min-height:0}.owf-st-view{height:62vh}}
`;

const DOCS = 'https://electrisim.com/docs-offshore-wind-design#offshore-wind-design-substation-layout';
const SIGN = { pass: '✓', review: '!', fail: '✕' };
const fmt = (v, d = 0) => (Number.isFinite(v) ? v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }) : '–');
const COMPASS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
const DEVICES = { post: 'Post insulator', high: 'Post insulator, high connection', busSupport: 'Support of the busbar', breaker: 'Circuit breaker', ct: 'Current transformer', vt: 'Voltage transformer', arrester: 'Surge arrester', cableEnd: 'Cable sealing end', disconnector: 'Disconnector with earthing switches', earthing: 'Earthing switch', pantograph: 'Busbar disconnector (pantograph)', gantry: 'Gantry of the overhead line', tower: 'First tower of the overhead line' };
const PARTS = { tank: 'tank', cooler: 'cooler', pit: 'oil pit', building: 'building', fans: 'coolers', coil: 'air-core reactor', capacitor: 'capacitors', resistor: 'damping resistor', hall: 'hall', converter: 'converter building', statcom: 'building with valves and control', control: 'control building', store: 'workshop', diesel: 'diesel generator', aux: 'auxiliary transformer' };
const DAYS = [[172, '21 June'], [80, '21 March'], [355, '21 December']];

export class StationPanel {
    /**
     * actions: request(), station() -> its settings, setStation(settings), stationPlace() -> see buildStation, with routes; homes() -> a function that loads the houses, or null where there is no register;
     * status(text), stationFile(kind, station), go(step, tab). state: kept while the window is open. shown(mode): called when the plan or the 3D view opens.
     */
    constructor(result, actions, state, tableElement, shown = null) {
        this.shown = shown;
        this.result = result;
        this.actions = actions;
        this.state = state;
        this.tableElement = tableElement;
        Object.assign(state, { mode: state.mode || 'plan', names: state.names ?? true, picture: state.picture ?? true, sound: state.sound ?? false, day: state.day || 172, hour: state.hour || 10, undo: state.undo || [], redo: state.redo || [] });
        this.selected = null;
        this.tool = 'select';
    }

    get settings() { return { ...STATION_DEFAULTS, ...this.actions.station() }; }

    build() {
        this.place = this.actions.stationPlace();
        if (!this.place) return null;
        this.station = buildStation(this.result, this.actions.request(), this.place, this.settings);
        // another site or plot: the steps to undo and the parts on show belong to the one before
        const site = `${placeKey(this.place)}|${this.place.plot?.id || this.place.plot?.number || ''}|${this.station.need.circuits}|${this.station.need.mw}`;
        if (this.state.site !== site) Object.assign(this.state, { site, undo: [], redo: [], plan: null, camera: null });
        return this.station;
    }

    render(mode = null) {
        if (mode) this.state.mode = mode;
        try {
            if (!this.build()) return [el('p', { class: 'emap-warning', style: 'max-width:900px', text: 'The onshore substation is not on the map. Place it in the step "Site", or choose its plot in the step "Cable routes".' })];
        } catch (err) {
            console.error('Onshore substation', err);
            return [el('p', { class: 'emap-warning', style: 'max-width:900px', text: `The layout could not be made: ${err.message}` })];
        }
        const tab = (key, text) => el('button', { type: 'button', role: 'tab', text, 'aria-selected': String(this.state.mode === key), onclick: () => this._mode(key) });
        this.tabs = { plan: tab('plan', 'Plan'), solid: tab('solid', '3D view') };
        this.bar = el('div', { class: 'owf-st-bar' });
        this.view = el('div', { class: 'owf-st-view owf-keys' });
        this.side = el('div', { class: 'owf-st-side' });
        this.below = el('div');
        this.message = el('div', { class: 'owf-st-say', role: 'status' });
        const file = (kind, text, title) => el('button', { type: 'button', text, title, onclick: () => this._file(kind) });
        this.files = el('div', { class: 'owf-st-bar', style: 'margin-top:10px' }, [el('b', { text: 'Save:' }), file('drawing', 'Drawing (PDF)', 'General arrangement, sections and equipment list with title block, to scale'), file('dxf', 'CAD file (DXF)', 'The plan in layers with real coordinates, for AutoCAD, QGIS and others'),
            file('glb', '3D model (GLB)', 'For Blender, Windows 3D Viewer, BIM and GIS programs'), file('picture', 'Picture (PNG)', 'What the view shows now')]);
        this._later = requestAnimationFrame(() => { this._mode(this.state.mode); });
        return [
            el('p', { class: 'emap-note' }, ['The equipment of the design on the plot, to scale: a proposal for the plot and the permit. Bays and distances follow published substations, sizes of the machines are planning values. The costs do not change with it. ',
                el('a', { href: DOCS, target: '_blank', rel: 'noopener', text: 'How it is made' })]),
            el('div', { class: 'owf-st-bar' }, [el('span', { class: 'owf-st-tabs', role: 'tablist', 'aria-label': 'Plan or 3D view' }, Object.values(this.tabs)), this.bar]),
            el('div', { class: 'owf-st' }, [this.view, this.side]), this.files, this.below
        ];
    }

    /** Frees what the browser holds for the views. */
    end() {
        cancelAnimationFrame(this._later);
        this.watch?.disconnect();
        this.watch = null;
        if (this.solid) { this.state.camera = this.solid.camera; this.solid.end(); this.solid = null; }
        if (this.pictureUrl) URL.revokeObjectURL(this.pictureUrl);
        this.pictureUrl = null;
        this.ended = true;
    }

    _mode(mode) {
        if (this.ended) return;
        this.state.mode = mode;
        this.shown?.(mode);
        Object.entries(this.tabs).forEach(([k, b]) => b.setAttribute('aria-selected', String(k === mode)));
        this.watch?.disconnect();
        if (this.solid) { this.state.camera = JSON.parse(JSON.stringify(this.solid.camera)); this.solid.end(); this.solid = null; }
        this.view.replaceChildren();
        this._say('');
        this.tool = 'select';
        if (mode === 'plan') this._planView(); else this._solidView();
        this._drawSide();
        this._drawBelow();
    }

    /** New settings: build again and draw what is on show. */
    _change(patch, { keepUndo = true, side = true } = {}) {
        const before = JSON.stringify(this.settings);
        const next = { ...this.settings, ...patch };
        if (JSON.stringify(next) === before) return;
        if (keepUndo) { this.state.undo.push(before); if (this.state.undo.length > 60) this.state.undo.shift(); this.state.redo.length = 0; }
        this.actions.setStation(next);
        this._again(side, !patch.place);
    }

    /** Something around the substation became known, such as power lines: the layout is made again. */
    placeChanged() { if (!this.ended && this.station) this._again(); }

    /** follow: when the station now stands elsewhere and is not in full view, the plan goes there; a 3D view nobody has turned is taken anew. */
    _again(side = true, follow = true) {
        const where = () => { const { pose, size } = this.station; return `${pose.x}|${pose.y}|${pose.angle}|${size.w.toFixed(1)}|${size.h.toFixed(1)}`; };
        const before = where();
        try { this.build(); } catch (err) { console.error('Onshore substation', err); this._say(`The layout could not be made: ${err.message}`); return; }
        const other = follow && where() !== before;
        if (this.state.mode === 'plan') this._drawPlan(other && !this._inView());
        else {
            const still = this.solid && this.seen && ['yaw', 'pitch', 'dist'].every((k) => Math.abs((this.solid.camera[k] ?? 0) - (this.seen.to[k] ?? 0)) < 1e-6);
            this._loadSolids();
            if (other && still) this._look(this.seen.view, 0);
        }
        if (side) this._drawSide(); else this._drawChecks();
        this._drawBelow();
    }

    _back(from, to) {
        const last = this.state[from].pop();
        if (!last) return;
        this.state[to].push(JSON.stringify(this.settings));
        this.actions.setStation(JSON.parse(last));
        this._again();
    }

    _say(text) { this.message.textContent = text; }

    // ---- plan ------------------------------------------------------------------------------------------------------------------------------------

    _planView() {
        const svg = this.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('tabindex', '0');
        svg.setAttribute('role', 'application');
        svg.setAttribute('aria-label', 'Plan of the onshore substation. Arrow keys move the selected equipment.');
        this.corner = el('div', { class: 'owf-st-corner' });
        this.tip = el('div', { class: 'owf-st-tip', style: 'display:none' });
        this.view.append(svg, this.corner, this._north(0), this.message, this.tip);
        const button = (text, onclick, attrs = {}) => el('button', { type: 'button', text, onclick, ...attrs });
        const tool = (key, text, title) => { const b = button(text, () => this._setTool(this.tool === key ? 'select' : key), { title, 'aria-pressed': 'false' }); this.toolButtons[key] = b; return b; };
        this.toolButtons = {};
        this.undoButton = button('Undo', () => this._back('undo', 'redo'), { title: 'Undo (Ctrl+Z)' });
        this.redoButton = button('Redo', () => this._back('redo', 'undo'), { title: 'Redo (Ctrl+Y)' });
        this.bar.replaceChildren(tool('station', 'Move and turn the station', 'Drag the whole station on the plot, or turn it at the round handle'), tool('measure', 'Measure', 'Click two points'), this.undoButton, this.redoButton,
            button('+', () => this._zoomPlan(1 / 1.35), { title: 'Closer' }), button('−', () => this._zoomPlan(1.35), { title: 'Farther' }), button('Station', () => this._fit(), { title: 'The station in the whole view' }), button('Plot', () => this._fit(true), { title: 'The plot in the whole view' }),
            checkField('Satellite', this.state.picture, (v) => { this.state.picture = v; this._drawPlan(); }), checkField('Names', this.state.names, (v) => { this.state.names = v; this._drawPlan(); }),
            checkField('Sound', this.state.sound, (v) => { this.state.sound = v; this._drawPlan(); }, 'The line where the sound of the station has fallen to the limit'));
        this._planEvents();
        this.watch = new ResizeObserver(() => this._frame());
        this.watch.observe(this.view);
        this._drawPlan(true);
    }

    _north(angle) {
        const n = el('div', { class: 'owf-st-north', 'aria-hidden': 'true' });
        n.innerHTML = '';
        const svg = new DOMParser().parseFromString('<svg xmlns="http://www.w3.org/2000/svg" viewBox="-21 -21 42 42" style="position:static"><circle r="20" fill="#fff" fill-opacity=".86" stroke="#9fb0bf"/><g class="n"><path d="M0 -15L5 4L0 1L-5 4Z" fill="#1f2d3a"/><text y="15" text-anchor="middle" font-size="10" font-weight="700" font-family="Arial" fill="#1f2d3a">N</text></g></svg>', 'image/svg+xml').documentElement;
        n.append(document.importNode(svg, true));
        this.needle = n.querySelector('.n');
        this.needle.setAttribute('transform', `rotate(${angle})`);
        return n;
    }

    _setTool(key) {
        this.tool = key;
        this.measured = [];
        Object.entries(this.toolButtons).forEach(([k, b]) => b.setAttribute('aria-pressed', String(k === key)));
        if (key === 'station') this.selected = null;
        this._drawPlan();
        this._drawSide();
        this._say({ station: 'Drag the station to move it, the round handle to turn it (Shift: in steps of 15°).', measure: 'Click the first point, then the second.', select: '' }[key]);
    }

    _drawPlan(fit = false) {
        const st = this.station;
        const { state } = this;
        const ring = st.ring;
        const path = (pts) => `M${pts.map((p) => `${p[0].toFixed(2)} ${(-p[1]).toFixed(2)}`).join('L')}`;
        const routes = (this.place.routes || []).map((r) => `<path d="${path(r.coords.map((c) => toSite(c, st.origin)))}" fill="none" stroke="${r.use === 'grid' ? '#a81c1c' : '#0d4a9b'}" stroke-width="3" stroke-dasharray="7 5" opacity=".75"/>`).join('');
        const lanes = st.power.map((l) => `<path d="${path(l.pts)}" fill="none" stroke="#c2185b" stroke-opacity=".16" stroke-width="${2 * l.half}" style="vector-effect:none"/><path d="${path(l.pts)}" fill="none" stroke="#c2185b" stroke-width="2"${l.planned ? ' stroke-dasharray="8 5"' : ''}/>`).join('');
        const houses = st.houses.map((h, i) => { const l = st.levels.find((x) => x.i === i); return `<path d="${path(h)}Z" fill="${l && l.level > st.limit ? '#e57373' : '#bcaaa4'}" stroke="#4e342e" stroke-width="1"/>`; }).join('');
        const line = state.sound ? soundLine(st.sources, st.limit) : null;
        const labels = state.names ? this._labels() : '';
        const f = st.details.fence;
        const handle = this.tool === 'station' ? (() => {
            const [a, b] = [onSite([(f[0] + f[2]) / 2, f[3]], st.pose), onSite([(f[0] + f[2]) / 2, f[3] + 22], st.pose)];
            return `<g data-handle="1" style="cursor:grab"><path d="${path([a, b])}" stroke="#ef6c00" stroke-width="2"/><circle cx="${b[0]}" cy="${-b[1]}" r="5" fill="#ef6c00" stroke="#fff" stroke-width="2"/></g>`;
        })() : '';
        const markup = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><g class="pic"></g>${ring ? `<path d="${path(ring)}Z" fill="#6a1b9a" fill-opacity="${state.picture ? 0.1 : 0.05}" stroke="#6a1b9a" stroke-width="2.4" stroke-dasharray="9 5"/>` : ''}${lanes}${routes}${houses}` +
            `${line ? `<path d="${path(line)}Z" fill="none" stroke="#00897b" stroke-width="2" stroke-dasharray="3 4"/>` : ''}<g class="st" transform="${poseTransform(st.pose)}">${shapesToSvg(planShapes(st))}</g><g class="names">${labels}</g>${handle}<g class="measure"></g></svg>`;
        const next = new DOMParser().parseFromString(markup, 'image/svg+xml').documentElement;
        this.svg.replaceChildren(...[...next.childNodes].map((n) => document.importNode(n, true)));
        this.stationGroup = this.svg.querySelector('.st');
        this._mark();
        if (fit || !state.plan) this._fit(); else this._frame();
        this._drawMeasure();
        this._planPicture();
        if (this.undoButton) { this.undoButton.disabled = !state.undo.length; this.redoButton.disabled = !state.redo.length; }
    }

    _labels() {
        const st = this.station;
        return planLabels(st).sort((a, b) => (b.big ? 1 : 0) - (a.big ? 1 : 0)).map((l) => {
            const [x, y] = onSite(l.at, st.pose);
            const lines = [l.text, l.sub].filter(Boolean);
            return `<g class="${l.bay ? 'bay' : 'main'}" data-room="${l.room.toFixed(1)}" data-x="${x.toFixed(2)}" data-y="${(-y).toFixed(2)}" transform="translate(${x.toFixed(2)} ${(-y).toFixed(2)})"><text text-anchor="middle" stroke-width=".28em" font-weight="${l.bay ? 400 : 700}">${lines.map((t, i) => `<tspan x="0" dy="${i ? '1.15em' : `${0.35 - (lines.length - 1) * 0.57}em`}"${i ? ' font-weight="400"' : ''}>${t.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</tspan>`).join('')}</text></g>`;
        }).join('');
    }

    async _planPicture() {
        const holder = this.svg.querySelector('.pic');
        if (!this.state.picture) return;
        const st = this.station;
        const { svg } = this;
        const got = await groundFor(st);
        if (this.svg !== svg || !holder.isConnected) return;
        if (!got) { this._say('The satellite pictures could not be loaded.'); return; }
        if (!got.url) got.url = URL.createObjectURL(await new Promise((resolve) => { got.near.canvas.toBlob(resolve, 'image/jpeg', 0.86); }));
        if (!holder.isConnected) return;
        const [l, b, r, t] = pictureBox(got.near, st.origin);
        const image = document.createElementNS('http://www.w3.org/2000/svg', 'image');
        Object.entries({ href: got.url, x: l, y: -t, width: r - l, height: t - b, preserveAspectRatio: 'none', opacity: 0.86 }).forEach(([k, v]) => image.setAttribute(k, v));
        holder.replaceChildren(image);
        this._corner();
    }

    /** Shows the station or the whole plot. */
    _fit(plot = false) {
        const st = this.station;
        const f = st.details.fence;
        const pts = plot && st.ring ? st.ring : [[f[0], f[1]], [f[2], f[1]], [f[2], f[3]], [f[0], f[3]]].map((p) => onSite(p, st.pose));
        const [xs, ys] = [0, 1].map((k) => pts.map((p) => p[k]));
        const [w, h] = [this.view.clientWidth || 800, this.view.clientHeight || 500];
        this.state.plan = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2, mpp: Math.max((Math.max(...xs) - Math.min(...xs)) / (w - 50), (Math.max(...ys) - Math.min(...ys)) / (h - 50)) };
        this._frame();
    }

    /** Is the whole station on show? */
    _inView() {
        const p = this.state.plan;
        const f = this.station.details.fence;
        const [w, h] = [this.view.clientWidth, this.view.clientHeight];
        return !!p && [[f[0], f[1]], [f[2], f[1]], [f[2], f[3]], [f[0], f[3]]].map((c) => onSite(c, this.station.pose)).every(([x, y]) => Math.abs(x - p.x) < w * p.mpp / 2 && Math.abs(y - p.y) < h * p.mpp / 2);
    }

    /** Puts the part on show into the frame; texts keep their size. */
    _frame() {
        const p = this.state.plan;
        if (!p || !this.svg?.isConnected) return;
        const [w, h] = [this.view.clientWidth, this.view.clientHeight];
        if (!w || !h) return;
        this.svg.setAttribute('viewBox', `${p.x - w * p.mpp / 2} ${-p.y - h * p.mpp / 2} ${w * p.mpp} ${h * p.mpp}`);
        this.svg.querySelector('.names')?.setAttribute('font-size', 12 * p.mpp);
        // a name that would cover another one stays away until there is room
        const taken = [];
        [...this.svg.querySelectorAll('.names .main'), ...this.svg.querySelectorAll('.names .bay')].forEach((g) => {
            const lines = [...g.querySelectorAll('tspan')].map((t) => t.textContent.length);
            const [w2, h2] = [6.7 * Math.max(...lines) + 4, 14 * lines.length + 2];
            const [x, y] = [Number(g.dataset.x) / p.mpp, Number(g.dataset.y) / p.mpp];
            const ok = (!g.classList.contains('bay') || Number(g.dataset.room) / p.mpp > 46) && taken.every((q) => Math.abs(q[0] - x) > (q[2] + w2) / 2 || Math.abs(q[1] - y) > (q[3] + h2) / 2);
            g.style.display = ok ? '' : 'none';
            if (ok) taken.push([x, y, w2, h2]);
        });
        this.svg.querySelector('[data-handle] circle')?.setAttribute('r', 8 * p.mpp);
        this._corner();
    }

    _corner() {
        const { mpp } = this.state.plan;
        const nice = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].find((v) => v / mpp > 70) || 1000;
        this.corner.replaceChildren(el('i', { style: `width:${(nice / mpp).toFixed(0)}px` }), `${nice} m`, ...(this.svg.querySelector('.pic image') ? [el('div', { style: 'color:#52606d', text: PICTURE_CREDIT })] : []));
    }

    _zoomPlan(factor, at = null) {
        const p = this.state.plan;
        const [w, h] = [this.view.clientWidth, this.view.clientHeight];
        const next = Math.min(4, Math.max(0.01, p.mpp * factor));
        if (at) { p.x += (at[0] - w / 2) * (p.mpp - next); p.y -= (at[1] - h / 2) * (p.mpp - next); }
        p.mpp = next;
        this._frame();
    }

    /** From the screen to the site, in metres. */
    _siteAt(e) {
        const r = this.view.getBoundingClientRect();
        const p = this.state.plan;
        return [p.x + (e.clientX - r.left - r.width / 2) * p.mpp, p.y - (e.clientY - r.top - r.height / 2) * p.mpp];
    }

    /** What moves when an element of the plan is dragged: a block, or the yard of a bay. */
    _movable(id) {
        const { layout } = this.station;
        if (layout.blocks.some((b) => b.id === id) || layout.yards.some((y) => y.id === id)) return id;
        return layout.yards.find((y) => y.bays.some((b) => b.id === id))?.id || null;
    }

    _mark() {
        this.svg?.querySelectorAll('.owf-st-on').forEach((g) => g.classList.remove('owf-st-on'));
        if (!this.selected) return;
        const whole = this.station.layout.yards.some((y) => y.id === this.selected);
        this.stationGroup?.querySelectorAll('g[data-id]').forEach((g) => { if (g.dataset.id === this.selected || (whole && g.dataset.id.startsWith(`${this.selected}-`))) g.classList.add('owf-st-on'); });
    }

    _planEvents() {
        const { svg } = this;
        let drag = null;
        const start = (e) => {
            if (e.button > 1) return;
            svg.focus({ preventScroll: true });
            svg.setPointerCapture(e.pointerId);
            const at = this._siteAt(e);
            const handle = e.target.closest?.('[data-handle]');
            const id = e.target.closest?.('g[data-id]')?.dataset.id;
            const movable = id && id !== 'site' ? this._movable(id) : null;
            drag = { from: at, screen: [e.clientX, e.clientY], plan: { ...this.state.plan }, id, kind: 'pan', moved: false };
            if (e.button === 1) return;
            if (this.tool === 'station') drag.kind = handle ? 'turn' : e.target.closest?.('.st') ? 'station' : 'pan';
            else if (this.tool === 'select' && movable && this.selected && movable === this._movable(this.selected)) { drag.kind = 'block'; drag.move = movable; }
            drag.pose = { ...this.station.pose };
        };
        const move = (e) => {
            if (!drag) { this._planTip(e); return; }
            if (!drag.moved && Math.hypot(e.clientX - drag.screen[0], e.clientY - drag.screen[1]) < 4) return;
            drag.moved = true;
            this.tip.style.display = 'none';
            const at = this._siteAt(e);
            if (drag.kind === 'pan') {
                const p = this.state.plan;
                p.x = drag.plan.x - (e.clientX - drag.screen[0]) * p.mpp;
                p.y = drag.plan.y + (e.clientY - drag.screen[1]) * p.mpp;
                this._frame();
            } else if (drag.kind === 'block') {
                const [a, b] = [inLayout(drag.from, drag.pose), inLayout(at, drag.pose)];
                drag.d = [Math.round(b[0] - a[0]), Math.round(b[1] - a[1])];
                this.stationGroup.querySelectorAll('g[data-id]').forEach((g) => { if (g.dataset.id === drag.move || g.dataset.id.startsWith(`${drag.move}-`)) g.setAttribute('transform', `translate(${drag.d[0]} ${drag.d[1]})`); });
                this._say(`${drag.d[0]} m along the busbars, ${drag.d[1]} m across.`);
            } else {
                const pose = { ...drag.pose };
                if (drag.kind === 'station') { pose.x = Math.round(drag.pose.x + at[0] - drag.from[0]); pose.y = Math.round(drag.pose.y + at[1] - drag.from[1]); } else {
                    const angle = Math.atan2(at[1] - pose.y, at[0] - pose.x) * 180 / Math.PI - 90;
                    const step = e.shiftKey ? 15 : 1;
                    pose.angle = Math.round(angle / step) * step;
                }
                drag.next = pose;
                this.stationGroup.setAttribute('transform', poseTransform(pose));
                this.svg.querySelector('.names').style.display = 'none';
                const h = this.svg.querySelector('[data-handle]');
                if (h) h.style.display = 'none';
                const f = this.station.details.fence;
                const s = this.station.setback;
                const out = shareOutside([f[0] - s, f[1] - s, f[2] + s, f[3] + s], pose, this.station.ring);
                const line = this.station.power.find((l) => touches(f, { ...l, pts: l.pts.map((p) => inLayout(p, pose)) }));
                this.stationGroup.style.filter = out || line ? 'drop-shadow(0 0 5px #d50000)' : '';
                this._say(out ? `${fmt(out * this.station.size.ha, 2)} ha lie outside of the plot.` : line ? `In the lane of the ${fmt(line.kv)} kV ${line.cable ? 'cable' : 'line'}.` : this.station.ring ? 'Fits on the plot.' : '');
            }
        };
        const stop = (e) => {
            if (!drag) return;
            const d = drag;
            drag = null;
            if (!d.moved) {
                if (this.tool === 'measure') { this.measured = [...(this.measured?.length === 2 ? [] : this.measured || []), d.from]; this._drawMeasure(); return; }
                if (this.tool === 'station') return;
                this.selected = d.id && d.id !== 'site' ? d.id : null;
                this._mark();
                this._drawSide();
                return;
            }
            if (d.kind === 'block' && d.d && (d.d[0] || d.d[1])) this._nudge(d.move, ...d.d);
            else if (d.next) this._change({ place: { x: d.next.x, y: d.next.y, angle: d.next.angle, key: placeKey(this.place) } });
            void e;
        };
        svg.addEventListener('pointerdown', start);
        svg.addEventListener('pointermove', move);
        svg.addEventListener('pointerup', stop);
        svg.addEventListener('pointercancel', () => { drag = null; this._drawPlan(); });
        svg.addEventListener('pointerleave', () => { this.tip.style.display = 'none'; });
        svg.addEventListener('wheel', (e) => { e.preventDefault(); const r = this.view.getBoundingClientRect(); this._zoomPlan(Math.exp(Math.max(-0.5, Math.min(0.5, e.deltaY * (e.deltaMode ? 0.05 : 0.0014)))), [e.clientX - r.left, e.clientY - r.top]); }, { passive: false });
        svg.addEventListener('keydown', (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') return;
            e.stopPropagation();
            const k = e.key.toLowerCase();
            if (e.ctrlKey || e.metaKey) { if (k === 'z' && !e.shiftKey) { e.preventDefault(); this._back('undo', 'redo'); } else if (k === 'y' || k === 'z') { e.preventDefault(); this._back('redo', 'undo'); } return; }
            const step = e.shiftKey ? 5 : 1;
            const d = { arrowleft: [-step, 0], arrowright: [step, 0], arrowup: [0, step], arrowdown: [0, -step] }[k];
            if (d) {
                e.preventDefault();
                const id = this.selected && this._movable(this.selected);
                if (id && this.tool === 'select') { const [a, b] = [inLayout([0, 0], this.station.pose), inLayout(d, this.station.pose)]; const m = [b[0] - a[0], b[1] - a[1]]; this._nudge(id, ...(Math.abs(m[0]) > Math.abs(m[1]) ? [Math.sign(m[0]) * step, 0] : [0, Math.sign(m[1]) * step])); } else if (this.tool === 'station') this._change({ place: { ...this.station.pose, x: this.station.pose.x + d[0], y: this.station.pose.y + d[1], key: placeKey(this.place) } });
                else { const p = this.state.plan; p.x += d[0] * 40 * p.mpp; p.y += d[1] * 40 * p.mpp; this._frame(); }
            } else if (k === 'r' && this.selected) this._turn(this._movable(this.selected));
            else if (k === 'escape') { if (this.tool !== 'select') this._setTool('select'); else { this.selected = null; this._mark(); this._drawSide(); } } else if (k === '+' || k === '=') this._zoomPlan(1 / 1.25);
            else if (k === '-') this._zoomPlan(1.25);
        });
    }

    _planTip(e) {
        const id = e.target.closest?.('.st g[data-id]')?.dataset.id;
        const text = id && id !== 'site' ? this._title(id) : null;
        this.tip.style.display = text ? '' : 'none';
        if (!text) return;
        this.tip.textContent = text;
        const r = this.view.getBoundingClientRect();
        this.tip.style.left = `${Math.min(e.clientX - r.left + 14, r.width - this.tip.offsetWidth - 8)}px`;
        this.tip.style.top = `${Math.min(e.clientY - r.top + 14, r.height - this.tip.offsetHeight - 8)}px`;
    }

    _drawMeasure() {
        const g = this.svg?.querySelector('.measure');
        if (!g) return;
        const m = this.measured || [];
        const mpp = this.state.plan?.mpp || 1;
        const dot = (p) => `<circle cx="${p[0]}" cy="${-p[1]}" r="${4 * mpp}" fill="#ef6c00" stroke="#fff" stroke-width="1.5"/>`;
        const markup = `<svg xmlns="http://www.w3.org/2000/svg">${m.length === 2 ? `<path d="M${m[0][0]} ${-m[0][1]}L${m[1][0]} ${-m[1][1]}" stroke="#ef6c00" stroke-width="2.4"/>` : ''}${m.map(dot).join('')}</svg>`;
        g.replaceChildren(...[...new DOMParser().parseFromString(markup, 'image/svg+xml').documentElement.childNodes].map((x) => document.importNode(x, true)));
        if (m.length === 2) this._say(`Distance ${fmt(Math.hypot(m[1][0] - m[0][0], m[1][1] - m[0][1]), 1)} m. Click for a new one.`);
    }

    _nudge(id, du, dv) {
        const moves = { ...this.settings.moves };
        const m = moves[id] || { du: 0, dv: 0, turn: 0 };
        moves[id] = { ...m, du: m.du + du, dv: m.dv + dv };
        if (!moves[id].du && !moves[id].dv && !moves[id].turn) delete moves[id];
        this._change({ moves });
    }

    _turn(id) {
        const b = this.station.layout.blocks.find((x) => x.id === id);
        if (!b) return;
        const moves = { ...this.settings.moves };
        const m = moves[id] || { du: 0, dv: 0, turn: 0 };
        moves[id] = { ...m, turn: ((m.turn || 0) + 90) % 360 };
        this._change({ moves });
    }

    // ---- 3D ------------------------------------------------------------------------------------------------------------------------------------------

    _solidView() {
        this.canvas = el('canvas', { tabindex: '0', 'aria-label': '3D view of the onshore substation. Drag to turn, right-drag or Shift to move, wheel to zoom, arrow keys to go.' });
        this.names = el('div', { class: 'owf-st-names', 'aria-hidden': 'true' });
        this.corner = el('div', { class: 'owf-st-corner' });
        this.tip = el('div', { class: 'owf-st-tip', style: 'display:none' });
        this.view.append(this.canvas, this.names, this.corner, this._north(0), this.message, this.tip);
        try {
            this.solid = new SolidView(this.canvas, { hover: (h, p) => this._solidTip(h, p), pick: (h) => { this.selected = h?.id || null; this._drawSide(); }, view: () => this._drawNames() });
        } catch (err) {
            console.warn('3D view', err);
            this.view.replaceChildren(el('p', { class: 'emap-warning', style: 'margin:14px', text: `The 3D view cannot be shown: ${err.message}. The plan and the drawings work without it.` }));
            this.bar.replaceChildren();
            return;
        }
        this.canvas.addEventListener('keydown', (e) => { if (!((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's')) e.stopPropagation(); });
        const button = (text, onclick, title) => el('button', { type: 'button', text, onclick, title });
        const views = [['overview', 'Overview', 'The whole station from the side of the gate'], ['above', 'From above', 'Straight down, north up'], ['gate', 'Gate', 'From the entrance'], ['bays', 'Bays', 'Along the bays of the switchyard'], ['machines', 'Transformers', 'The transformers and what stands around them'], ['walk', 'Walk', 'At eye level: drag to look around, W A S D or the arrow keys to walk']]
            .filter(([k]) => k !== 'bays' || this.station.layout.yards.length);
        const sun = () => { this._sun(); };
        this.bar.replaceChildren(...views.map(([k, text, title]) => button(text, () => this._look(k), title)),
            selectField('Sun', DAYS.map(([d, t]) => [String(d), t]), String(this.state.day), (v) => { this.state.day = Number(v); sun(); }),
            el('label', { class: 'emap-field', title: 'Solar time' }, [el('span', { text: 'Hour' }), el('input', { type: 'range', min: 5, max: 20, step: 0.5, value: this.state.hour, oninput: (e) => { this.state.hour = Number(e.target.value); sun(); } })]),
            checkField('Satellite', this.state.picture, (v) => { this.state.picture = v; this._solidPicture(); }), checkField('Names', this.state.names, (v) => { this.state.names = v; this._drawNames(); }),
            button('Full screen', () => this.view.requestFullscreen?.(), 'Esc goes back'));
        this.watch = new ResizeObserver(() => this.solid?.draw());
        this.watch.observe(this.view);
        const first = !this.state.camera;
        this._loadSolids();
        if (first) this._look('overview', 0); else { this.solid.camera = this.state.camera; this.solid.draw(); }
    }

    _loadSolids() {
        if (!this.solid) return;
        this.solid.setModel(sceneOf(this.station));
        this.solid.mark(this.selected);
        this._sun();
        this._nameList();
        this._solidPicture();
    }

    _sun() {
        const { low, direction } = sunOf(this.station, this.state.day, this.state.hour);
        this.solid?.setSun(direction);
        this._say(low ? 'The sun is below the horizon at this hour; it is drawn just above it.' : '');
    }

    async _solidPicture() {
        const { solid } = this;
        if (!solid) return;
        this._solidCorner(false);
        if (!this.state.picture) { solid.setPicture('near', null); solid.setPicture('far', null); return; }
        const got = await groundFor(this.station);
        if (this.solid !== solid || solid.ended || !this.state.picture) return;
        putGround(solid, got, this.station);
        this._solidCorner(!!got);
    }

    _solidCorner(picture) { this.corner.textContent = picture ? PICTURE_CREDIT : 'Drag: turn. Right button or Shift: move. Wheel: zoom.'; }

    _look(view, time = 700) {
        const to = cameraOf(this.station, view, this.view.clientWidth / Math.max(1, this.view.clientHeight));
        this.seen = { view, to };
        this.solid.look(to, view === 'walk' ? 0 : time);
        if (view !== 'walk') return;
        this.canvas.focus({ preventScroll: true });
        this._say('Drag to look around, W A S D or the arrow keys to walk. "Overview" goes back.');
    }

    _nameList() {
        const st = this.station;
        this.tags = planLabels(st).filter((l) => !l.bay).map((l) => {
            const b = st.layout.blocks.find((x) => x.id === l.id);
            const y = st.layout.yards.find((x) => x.id === l.id);
            const at = b ? [b.u, b.v, (b.kind === 'service' ? b.size.control.z : b.kind === 'statcom' ? b.size.building.z : b.z || 6) + 2] : [(y.left + y.right) / 2, y.v + y.span / 2, y.a.bus + 2.5];
            return { at, node: el('span', {}, [b ? b.name : yardName(y, st.need), l.sub ? el('small', { text: l.sub }) : null]) };
        });
        this.names.replaceChildren(...this.tags.map((t) => t.node));
    }

    /** Puts the names over the picture, the near ones first; one that would cover another stays away. */
    _drawNames() {
        const { solid } = this;
        if (!solid || !this.tags) return;
        this.needle?.setAttribute('transform', `rotate(${northTurn(solid.camera.yaw, this.station.pose)})`);
        const on = this.state.names;
        const taken = [];
        const [w, h] = [this.view.clientWidth, this.view.clientHeight];
        const far = solid.camera.walk ? 95 : 1600;               // on foot only what is near
        this.tags.map((t) => ({ t, p: on ? solid.project(t.at) : null })).sort((a, b) => (a.p ? a.p[2] : 1e9) - (b.p ? b.p[2] : 1e9)).forEach(({ t, p }) => {
            t.w ||= t.node.offsetWidth || 90;
            t.h ||= t.node.offsetHeight || 20;
            const [x, y] = p ? [p[0] - t.w / 2, p[1] - t.h] : [0, 0];
            const ok = p && x > -t.w && y > -t.h && x < w && y < h && p[2] < far && taken.every((q) => x > q[0] + q[2] + 3 || q[0] > x + t.w + 3 || y > q[1] + q[3] + 2 || q[1] > y + t.h + 2);
            t.node.style.visibility = ok ? 'visible' : 'hidden';
            if (!ok) return;
            taken.push([x, y, t.w, t.h]);
            t.node.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
        });
    }

    _solidTip(h, p) {
        this.canvas.style.cursor = h ? 'pointer' : 'grab';
        this.tip.style.display = h ? '' : 'none';
        if (!h) return;
        const what = h.device ? DEVICES[h.device] : PARTS[h.part];
        this.tip.replaceChildren(el('b', { text: this._title(h.id) }), what ? el('div', { text: `${what.replace(/^./, (c) => c.toUpperCase())}${h.kv ? `, ${fmt(h.kv)} kV` : ''}` }) : '');
        this.tip.style.left = `${Math.min(p[0] + 14, this.view.clientWidth - this.tip.offsetWidth - 8)}px`;
        this.tip.style.top = `${Math.min(p[1] + 14, this.view.clientHeight - this.tip.offsetHeight - 8)}px`;
    }

    // ---- options, checks, equipment -------------------------------------------------------------------------------------------------------------------------

    _title(id) {
        const { layout, need } = this.station;
        const b = layout.blocks.find((x) => x.id === id);
        if (b) return b.name;
        const y = layout.yards.find((x) => x.id === id);
        if (y) return yardName(y, need);
        for (const o of [...layout.yards, ...layout.blocks.filter((x) => x.bays)]) { const bay = o.bays.find((x) => x.id === id); if (bay) return `Bay ${o.kv} kV: ${BAY_NAMES[bay.kind].replace(/^./, (c) => c.toLowerCase()).replace('sTATCOM', 'STATCOM')}${bay.kind !== 'coupler' && need.circuits > 1 && ['trafo', 'cable', 'reactor', 'statcom', 'grid'].includes(bay.kind) ? ` ${bay.no + 1}` : ''}`; }
        return { walls: 'Fire wall', masts: 'Lightning mast', fence: 'Fence', scale: 'Lorry, 9 m long, for scale', cars: 'Car park', trees: 'Planting', houses: 'House' }[id] || '';
    }

    _drawSide() {
        const s = this.settings;
        const st = this.station;
        const { need } = st;
        const f = stationFacts(st);
        const twice = !need.direct && !need.hvdc;
        const words = { air: 'air-insulated', gas: 'gas-insulated' };
        const kinds = (key) => [['auto', `Automatic${s[key] === 'auto' ? `, now ${words[st.kinds[key]]}` : ': open air where it fits'}`], ['air', 'Air-insulated, outdoors'], ['gas', 'Gas-insulated, in a hall']];
        const facing = (side) => { const a = { top: 90, bottom: -90, right: 0, left: 180 }[side] + st.pose.angle; return COMPASS[((Math.round((90 - a) / 45) % 8) + 8) % 8]; };
        const usual = (kv) => { const y = st.layout.yards.find((x) => x.kv === kv); return y ? y.a.usualBay : ''; };
        const width = (key, kv) => (st.layout.yards.some((y) => y.kv === kv) ? numberField(`Width of the ${kv} kV bays`, s[key], 'm', { min: 3, max: 40, placeholder: `typical: ${usual(kv)}`, title: 'Typical: the greatest width in the guide of the Polish transmission system operator (22 m at 400 kV, 15 m at 220 kV, 8 m at 110 kV). A German 380 kV substation has 18.5 m' }, (v) => this._change({ [key]: v })) : null);
        const compare = el('div');
        this.checkList = el('ul');
        this.chips = el('div', { class: 'owf-st-chips' });
        const changed = st.changes || st.own;
        this.side.replaceChildren(...[
            this._card(),
            el('p', { class: 'owf-st-size' }, [el('b', { text: `${fmt(f.w)} × ${fmt(f.h)} m, ${fmt(f.ha, 1)} ha` })]), el('p', { class: 'emap-note', text: `${f.switchgear}. ${fmt(f.haPerGw, 1)} ha per 1000 MW. Highest equipment ${fmt(f.highest, 1)} m, lightning masts ${fmt(f.mastZ)} m.` }),
            this.chips,
            this.actions.homes() && !this.place.homes ? el('button', { type: 'button', class: 'emap-wide', text: 'Load the houses around', title: 'From the land register, for the sound at the houses and the 3D view', onclick: (e) => this._homes(e.target) }) : null,
            el('h4', { text: 'Design' }),
            selectField(`Switchgear at ${fmt(need.kvGrid)} kV`, kinds('main'), s.main, (v) => this._change({ main: v, moves: {} })),
            twice ? selectField(`Switchgear at ${fmt(need.kvExport)} kV`, kinds('export'), s.export, (v) => this._change({ export: v, moves: {} })) : null,
            el('button', { type: 'button', class: 'emap-wide', text: 'Compare the kinds of switchgear', onclick: (e) => { e.target.disabled = true; e.target.textContent = 'Comparing…'; setTimeout(() => { this._compare(compare); e.target.remove(); }, 30); } }), compare,
            selectField('Arrangement', Object.entries(ARRANGEMENTS), s.arrangement, (v) => this._change({ arrangement: v, moves: {}, place: null })),
            s.arrangement === 'auto' ? el('p', { class: 'emap-note', text: `Chosen: ${ARRANGEMENTS[st.arrangement].replace(/^./, (c) => c.toLowerCase())}. One side: the grid bays stand beside those of the transformers. Both sides: across the busbars.` }) : null,
            el('div', { class: 'emap-row' }, [width('bay_main', need.kvGrid), twice ? width('bay_export', need.kvExport) : null].filter(Boolean)),
            selectField('Gate', [['auto', `Nearest to the control building (${facing(st.details.gate.side)})`], ...['top', 'right', 'bottom', 'left'].map((x) => [x, `${facing(x).replace(/^./, (c) => c.toUpperCase())} side`])], s.access, (v) => this._change({ access: v })),
            numberField('Fence to the border of the plot, at least', s.setback, 'm', { min: 0, max: 100 }, (v) => this._change({ setback: v })),
            checkField('Road around the equipment', s.ring_road, (v) => this._change({ ring_road: v })),
            checkField('Planting around the fence', s.planting, (v) => this._change({ planting: v })),
            checkField('Low-noise equipment', s.quiet, (v) => this._change({ quiet: v }), 'Transformers and reactors in noise enclosures, quiet coolers for the STATCOMs'),
            numberField('Sound limit at the houses', s.noise_limit, 'dB(A)', { min: 20, max: 80, title: 'In Poland 40 dB(A) at night for single-family houses, 45 dB(A) for farmsteads' }, (v) => this._change({ noise_limit: v })),
            numberField('Turned by', Math.round(st.pose.angle * 10) / 10, '°', { min: -360, max: 360, title: 'Counterclockwise; at 0 the busbars run from west to east' }, (v) => this._change({ place: { ...st.pose, angle: v, key: placeKey(this.place) } })),
            changed ? el('button', { type: 'button', class: 'emap-wide', text: 'Back to the proposed layout', onclick: () => { this.selected = null; this._change({ moves: {}, place: null }); } }) : null,
            el('h4', { text: 'Checks' }), this.checkList
        ].filter(Boolean));
        this._drawChecks();
    }

    _drawChecks() {
        this.chips.replaceChildren(...this.station.checks.map((c, i) => el('button', { type: 'button', class: `owf-${c.status}`, title: c.text, text: `${SIGN[c.status]} ${c.title}`, onclick: () => this.checkList.children[i]?.scrollIntoView({ block: 'center', behavior: 'smooth' }) })));
        this.checkList.replaceChildren(...this.station.checks.map((c) => el('li', {}, [el('i', { class: `owf-${c.status}`, text: SIGN[c.status], 'aria-label': { pass: 'fits', review: 'look at this', fail: 'does not fit' }[c.status] }), el('span', {}, [el('b', { text: `${c.title}. ` }), c.text])])));
    }

    /** What is known about the selected element. */
    _card() {
        const id = this.selected;
        if (!id || !this._title(id)) return el('p', { class: 'emap-note', text: this.tool === 'station' ? 'Drag the station, or turn it at the round handle. The arrow keys move it by 1 m, with Shift by 5 m.' : this.state.mode === 'plan' ? 'Click equipment to select it, then drag it to another place. Arrow keys move it by 1 m, with Shift by 5 m.' : 'Click equipment to see what it is.' });
        const main = this._movable(id);
        const row = this.station.equipment.find((e) => e.id === id) || this.station.equipment.find((e) => e.id === main);
        const b = this.station.layout.blocks.find((x) => x.id === main);
        const lines = [];
        if (row) {
            lines.push(el('div', { text: row.rating }), el('div', { text: `${row.id === id ? '' : `In: ${row.name}. `}${fmt(row.w, 1)} × ${fmt(row.h, 1)} m${row.z ? `, up to ${fmt(row.z, 1)} m high` : ''}` }), el('div', { class: 'emap-note', text: `${row.lat.toFixed(6)}°, ${row.lng.toFixed(6)}°${row.moved ? '. Moved by you.' : ''}` }));
            if (this.state.mode === 'plan') lines.push(el('div', { class: 'emap-row' }, [b ? el('button', { type: 'button', text: 'Turn by 90°', title: 'R', onclick: () => this._turn(main) }) : null, row.moved ? el('button', { type: 'button', text: 'Back to its place', onclick: () => { const moves = { ...this.settings.moves }; delete moves[main]; this._change({ moves }); } }) : null].filter(Boolean)));
        }
        return el('div', { class: 'owf-st-card' }, [el('b', { text: this._title(id) }), ...lines]);
    }

    _compare(host) {
        const rows = compareSwitchgear(this.result, this.actions.request(), this.place, this.settings);
        host.replaceChildren(el('table', { class: 'emap-table' }, [el('thead', {}, [el('tr', {}, ['Switchgear', 'ha', 'Fits', ''].map((text) => el('th', { text })))]), el('tbody', {}, rows.map((r) => el('tr', { class: r.chosen ? 'emap-chosen' : null }, [
            el('td', { text: r.name }), el('td', { class: 'emap-num', text: fmt(r.ha, 1) }), el('td', { text: !this.station.ring ? '–' : !r.fits ? 'no' : r.clear ? 'yes' : 'no, power line' }), el('td', {}, [r.chosen ? '' : el('button', { type: 'button', text: 'Use', 'aria-label': `Use ${r.name}`, onclick: () => this._change({ main: r.main, export: r.export, moves: {} }) })])])))]),
        el('p', { class: 'emap-note', text: 'Gas-insulated switchgear needs less ground and costs more per bay. The study\'s costs are those of the unit prices in the step "Soil and costs".' }));
    }

    async _homes(button) {
        button.disabled = true;
        button.textContent = 'Reading the land register…';
        try {
            const n = await this.actions.homes()();
            if (this.ended) return;
            this._again();
            this._say(n ? `${n} houses within 1.2 km.` : 'The land register has no houses within 1.2 km.');
        } catch (err) {
            console.error('Houses around the substation', err);
            button.disabled = false;
            button.textContent = 'Load the houses around';
            this._say('The land register did not answer. Try again later.');
        }
    }

    _drawBelow() {
        const rows = this.station.equipment;
        this.below.replaceChildren(el('h4', { text: 'Equipment and ground' }), this.tableElement({ head: ['Equipment', 'Data', 'Length (m)', 'Width (m)', 'Height (m)', 'Latitude', 'Longitude'], digits: [null, null, 1, 1, 1, null, null], rows: rows.map((r) => [r.name, r.rating, r.w, r.h, r.z || '–', r.lat.toFixed(6), r.lng.toFixed(6)]) }),
            el('p', { class: 'emap-note', text: 'Not part of the layout: levelling of the ground, drainage, the earthing grid and the zone the lightning masts protect. For the earthing grid, the lightning risk and the station battery see Simulate > Planning & Sizing > Substation & Equipment Design.' }));
    }

    async _file(kind) {
        this._say('Writing…');
        await new Promise((resolve) => { setTimeout(resolve, 20); });
        try {
            if (kind === 'picture') {
                const canvas = this.solid ? this.solid.picture(2400, Math.round(2400 * this.view.clientHeight / this.view.clientWidth)) : await this._planCanvas();
                const blob = await new Promise((resolve) => { canvas.toBlob(resolve, 'image/png'); });
                save(`onshore-substation-${this.solid ? '3d' : 'plan'}.png`, blob);
            } else await this.actions.stationFile(kind, this.station, save);
            this._say('Saved to your downloads.');
        } catch (err) {
            console.error('Onshore substation: file', err);
            this._say(`The file could not be written: ${err.message}`);
        }
    }

    /** The plan as it is on the screen, as a picture. */
    async _planCanvas() {
        const [w, h] = [this.view.clientWidth, this.view.clientHeight];
        const copy = this.svg.cloneNode(true);
        copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
        copy.setAttribute('width', w * 2);
        copy.setAttribute('height', h * 2);
        const style = document.createElementNS('http://www.w3.org/2000/svg', 'style');
        style.textContent = 'path,circle,line{vector-effect:non-scaling-stroke}text{font-family:Arial,sans-serif;paint-order:stroke;stroke:#fff;stroke-linejoin:round;fill:#1f2d3a}';
        copy.prepend(style);
        const picture = copy.querySelector('.pic image');
        if (picture) picture.remove();
        const canvas = el('canvas', { width: w * 2, height: h * 2 });
        const c = canvas.getContext('2d');
        c.fillStyle = '#eef2e8';
        c.fillRect(0, 0, canvas.width, canvas.height);
        const p = this.state.plan;
        if (picture) {
            const { near } = await groundFor(this.station) || {};
            if (near) { const [l, b, r, t] = pictureBox(near, this.station.origin); c.globalAlpha = 0.86; c.drawImage(near.canvas, ((l - p.x) / p.mpp + w / 2) * 2, ((p.y - t) / p.mpp + h / 2) * 2, (r - l) / p.mpp * 2, (t - b) / p.mpp * 2); c.globalAlpha = 1; }
        }
        const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)], { type: 'image/svg+xml' }));
        try {
            const i = new Image();
            await new Promise((resolve, reject) => { i.onload = resolve; i.onerror = () => reject(new Error('the plan could not be drawn')); i.src = url; });
            c.drawImage(i, 0, 0, canvas.width, canvas.height);
        } finally { URL.revokeObjectURL(url); }
        if (picture) { c.font = '18px Arial'; c.fillStyle = 'rgba(255,255,255,.8)'; c.fillRect(0, canvas.height - 28, c.measureText(PICTURE_CREDIT).width + 20, 28); c.fillStyle = '#1f2d3a'; c.fillText(PICTURE_CREDIT, 10, canvas.height - 9); }
        return canvas;
    }
}

/** Saves a file from the browser. */
export function save(name, data, type) {
    const a = el('a', { href: URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type })), download: name });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
