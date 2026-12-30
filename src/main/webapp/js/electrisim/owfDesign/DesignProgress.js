/** The steps of a running design: all of them from the start, with a mark for the one in work and what was found so far. */
import { el } from '../map/mapDom.js?v=f81fa3089c';

export const PROGRESS_CSS = `
.owf-steps{list-style:none;margin:14px 0;padding:0;max-width:860px}
.owf-steps li{display:grid;grid-template-columns:30px 1fr auto;gap:2px 10px;padding:8px 10px;border-radius:6px;align-items:start}
.owf-steps li i{font-style:normal;width:24px;height:24px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;background:#e3e8ed;color:#3e4c59}
.owf-steps li b{font-weight:400;line-height:24px}
.owf-steps li span{grid-column:2;color:#52606d;font-size:12px}
.owf-steps li time{line-height:24px;color:#52606d;font-variant-numeric:tabular-nums;grid-column:3;grid-row:1}
.owf-steps li.waiting b{color:#52606d}
.owf-steps li.running{background:#e8f1fb}
.owf-steps li.running b{font-weight:600}
.owf-steps li.running i{background:#1565c0;color:#fff;animation:owf-beat 1.4s ease-in-out infinite}
.owf-steps li.done i{background:#2e7d32;color:#fff}
.owf-steps li.review i{background:#f9a825;color:#3d2b00}
.owf-steps li.fail i,.owf-steps li.stopped i{background:#b3261e;color:#fff}
.owf-meter{height:8px;border-radius:4px;background:#e3e8ed;overflow:hidden;max-width:860px;margin-top:10px}
.owf-meter i{display:block;height:100%;background:#1565c0;transition:width .4s}
@keyframes owf-beat{50%{box-shadow:0 0 0 5px rgba(21,101,192,.22)}}
@media (prefers-reduced-motion:reduce){.owf-steps li.running i{animation:none}.owf-meter i{transition:none}}
`;

const clock = (ms) => { const s = Math.round(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const WORDS = { waiting: 'waiting', running: 'in progress', done: 'done' };

export class DesignProgress {
    /** hint: how long it takes, shown while it runs */
    constructor(host, { stop, hint = 'A large wind farm takes a few minutes; the other steps stay open meanwhile.' }) {
        this.host = host;
        this.stop = stop;
        this.hint = hint;
        this.steps = [];
    }

    /** A new run. title: what is calculated. */
    begin(title) {
        Object.assign(this, { title, steps: [], started: Date.now(), ended: null, message: 'Sending the site…', outcome: null });
        clearInterval(this.timer);
        this.timer = setInterval(() => this._times(), 1000);
        this.draw();
    }

    /** All steps, as the server announces them: [{ id, name }]. */
    setSteps(list) {
        this.steps = list.map((s) => ({ ...s, state: 'waiting', text: '', ms: 0 }));
        this.draw();
    }

    /** One step changed: { id, state, text, status }. */
    update({ id, state, text, status }) {
        const s = this.steps.find((x) => x.id === id);
        if (!s) return;
        if (state === 'running' && s.state !== 'running') s.from = Date.now();
        if (state !== 'running' && s.from) { s.ms += Date.now() - s.from; s.from = null; }
        Object.assign(s, { state, status: status || (state === 'done' ? s.status : null) });
        if (text) s.text = text;
        this.draw();
    }

    say(message) {
        this.message = message;
        if (this.line) this.line.textContent = message;
    }

    /** The run is over: 'done', 'stopped' or 'failed'. */
    end(outcome, message) {
        clearInterval(this.timer);
        this.ended = Date.now();
        this.outcome = outcome;
        this.steps.forEach((s) => { if (s.from) { s.ms += Date.now() - s.from; s.from = null; } if (outcome !== 'done' && s.state === 'running') s.state = 'stopped'; });
        this.message = message;
        this.draw();
    }

    get count() {
        const done = this.steps.filter((s) => s.state === 'done').length;
        return { done, all: this.steps.length, now: this.steps.findIndex((s) => s.state === 'running') + 1 };
    }

    _times() {
        const now = Date.now();
        if (this.total) this.total.textContent = clock((this.ended || now) - this.started);
        this.steps.forEach((s) => { if (s.time) s.time.textContent = s.ms || s.from ? clock(s.ms + (s.from ? now - s.from : 0)) : ''; });
    }

    draw() {
        const { done, all, now } = this.count;
        const mark = (s, i) => (s.state === 'done' ? (s.status === 'fail' ? '✕' : s.status === 'review' ? '!' : '✓') : s.state === 'stopped' ? '✕' : String(i + 1));
        const scroll = this.host.scrollTop;
        this.total = el('b');
        this.line = el('p', { class: 'emap-note', role: 'status', style: 'font-size:13px;max-width:860px', text: this.message });
        this.host.replaceChildren(
            el('h3', { text: this.title }),
            el('p', { style: 'margin:0' }, [this.outcome === 'done' ? 'Finished in ' : this.outcome === 'stopped' ? 'Stopped after ' : this.outcome ? 'Ended after ' : all ? `Step ${now || Math.min(done + 1, all)} of ${all}, running for ` : 'Running for ', this.total,
                this.outcome ? '' : ` (minutes:seconds). ${this.hint}`]),
            el('div', { class: 'owf-meter', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(all || 1), 'aria-valuenow': String(done) }, [el('i', { style: `width:${all ? 100 * done / all : 0}%` })]),
            this.line,
            el('ol', { class: 'owf-steps' }, this.steps.map((s, i) => {
                s.time = el('time');
                return el('li', { class: `${s.state}${s.state === 'done' && s.status ? ` ${s.status}` : ''}`, 'aria-current': s.state === 'running' ? 'step' : null }, [
                    el('i', { text: mark(s, i), 'aria-label': WORDS[s.state] || s.state }), el('b', { text: s.name }), s.time, s.text ? el('span', { text: s.text }) : null]);
            })),
            this.outcome ? '' : el('button', { type: 'button', text: 'Stop', onclick: this.stop })
        );
        this.host.scrollTop = scroll;
        this._times();
    }
}
