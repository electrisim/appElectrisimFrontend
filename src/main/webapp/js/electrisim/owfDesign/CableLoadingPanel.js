/** Offshore Wind Farm Design: every cable against its max_i_ka. A chart of all cables, the characteristic of one of them and the table. */
import { el, selectField } from '../map/mapDom.js?v=f81fa3089c';
import { cableChart, timeChart } from './designCharts.js?v=5ed2b294a2';
import { resultTables } from './designReport.js?v=d060a1b168';

/** The cable with the highest loading of every group. */
export const topOfGroups = (rows) => Object.values(rows.reduce((out, r) => {
    if (!out[r.group] || r.worst_pct > out[r.group].worst_pct) out[r.group] = r;
    return out;
}, {}));

/** Loading of a cable over the output of the wind farm. */
export function characteristic(loads, rows) {
    return timeChart({
        title: rows.length === 1 ? `${rows[0].label}: loading over the output of the wind farm` : 'Loading over the output of the wind farm: the most loaded cable of every section',
        time: loads.output.map((x) => 100 * x), xLabel: 'Output of the wind farm (%)', yLabel: 'Loading (% of max_i_ka)', digits: 1, xDigits: 0,
        series: rows.map((r) => ({ name: rows.length === 1 ? r.label : r.group, values: r.levels_pct })), limits: [[100, 'max_i_ka:']], limitDigits: 0
    });
}

/** Current along an export cable from the shore to the offshore substation, against the max_i_ka of its pieces. */
export function profileChart(profile) {
    const names = { land: 'land cable', landfall: 'landfall', sea: 'submarine cable' };
    let at = 0;
    const ends = profile.pieces.map((p) => { at += p.km; return at; });
    // at a joint the profile has two points: the end of one piece and the start of the next
    const limit = (km, i) => {
        const k = ends.findIndex((e) => km <= e + 0.002);
        const next = k < ends.length - 1 && Math.abs(profile.km[i] - ends[k]) < 0.002 && Math.abs(profile.km[i - 1] - ends[k]) < 0.002;
        return 1000 * profile.pieces[k < 0 ? ends.length - 1 : k + (next ? 1 : 0)].max_i_ka;
    };
    return timeChart({
        title: `Export circuit ${profile.circuit}: current along the cable (${profile.pieces.map((p) => names[p.kind] || p.kind).join(', ')})`,
        time: profile.km, xLabel: 'Distance from the onshore end (km)', yLabel: 'Current (A)', digits: 0, xDigits: 1,
        series: [{ name: 'Full power', values: profile.full_ka.map((v) => 1000 * v) }, { name: 'No wind: charging current', values: profile.idle_ka.map((v) => 1000 * v) },
            { name: 'max_i_ka', values: profile.km.map(limit) }]
    });
}

export class CableLoadingPanel {
    constructor(result) {
        this.result = result;
        this.loads = result.cable_loading;
        this.chosen = null;                 // null: the most loaded cable of every section
        this.group = '';
        this.circuit = 0;
    }

    render(tableElement) {
        const { loads } = this;
        this.tableElement = tableElement;
        const groups = [...new Set(loads.rows.map((r) => r.group))];
        this.charts = el('div', { class: 'owf-row' });
        this.all = el('div');
        this.table = el('div');
        const circuits = loads.profiles.map((p, i) => [String(i), `Export circuit ${p.circuit}`]);
        const out = [
            el('p', { style: 'max-width:1000px' }, [el('b', { text: loads.text })]),
            el('p', { class: 'emap-note', text: 'max_i_ka is the rating of the cable in the soil and for the load over time you entered; it is the value of the line in the diagram, so a load flow there gives the same loading. ' +
                'Full power: Q = 0 at the connection point. Grid code: the highest current at the corners of the P-Q and U-Q requirement.' }),
            el('div', { class: 'emap-row', style: 'max-width:640px' }, [
                selectField('Cables', [['', 'All sections'], ...groups.map((g) => [g, g])], '', (v) => { this.group = v; this.chosen = null; this._draw(); }),
                circuits.length > 1 ? selectField('Current along the cable', circuits, '0', (v) => { this.circuit = Number(v); this._draw(); }) : null].filter(Boolean)),
            this.all, this.charts, this.table
        ];
        this._draw();
        return out;
    }

    _draw() {
        const { loads } = this;
        const rows = loads.rows.filter((r) => !this.group || r.group === this.group);
        const pick = (r) => { this.chosen = this.chosen === r ? null : r; this._draw(); };
        this.all.replaceChildren(cableChart({ title: 'Loading of every cable', rows, chosen: this.chosen, onPick: pick }));
        this.charts.replaceChildren(characteristic(loads, this.chosen ? [this.chosen] : this.group ? [rows.reduce((a, b) => (b.worst_pct > a.worst_pct ? b : a))] : topOfGroups(rows).slice(0, 4)),
            profileChart(loads.profiles[this.circuit]));
        const tab = resultTables(this.result).cable_loading;
        const node = this.tableElement({ ...tab, rows: tab.rows.filter((_, i) => rows.includes(loads.rows[i])) });
        [...node.querySelectorAll('tbody tr')].forEach((tr, i) => {
            const r = rows[i];
            tr.style.cursor = 'pointer';
            if (r === this.chosen) tr.className = 'emap-chosen';
            if (r.worst_pct > 100) tr.lastChild.classList.add('owf-fail');
            tr.title = 'Click for the characteristic of this cable';
            tr.addEventListener('click', () => pick(r));
        });
        this.table.replaceChildren(el('h4', { text: tab.title }), el('p', { class: 'emap-note', text: 'Click a cable for its characteristic.' }), node);
    }
}
