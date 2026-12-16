// ProtectionCoordinationResultsDialog.js
import { attachBackdropCloseHandler } from '../utils/dialogStyles.js?v=4b97fab69e';
//
// Renders the backend response of the Protection Coordination study:
//   - Verdict (pass / warnings / fail) with counts
//   - Findings: errors and warnings of every fault, grading pair and device; settings
//     chosen by automatic grading
//   - Fault scenarios: who clears each fault, the backup and the margin between them
//   - Grading pairs: the smallest margin of every device over the device below it, over
//     the whole fault-current range they share, with suggested settings
//   - Equipment withstand: cables (IEC 60949) and transformers (IEC 60076-5)
//   - Protection device settings (+ CSV)
//   - Time-current curves (Chart.js, log-log) at a chosen reference voltage, with cable
//     and transformer damage curves, inrush points, trip points and grading failures
//   - Tripping tables per fault (collapsible)
//
// Loads Chart.js lazily from CDN, matching TimeSeriesSimulationResultsDialog.js.

// "line Line122 (index 14) at 50 %" for a line-fault scenario or miscoordination entry
// (older backends send no sc_line_name).
export function formatLineFaultLocation(sc) {
    const index = sc?.sc_line_id != null ? String(sc.sc_line_id) : '?';
    const name = sc?.sc_line_name != null && String(sc.sc_line_name) !== '' && String(sc.sc_line_name) !== index
        ? `${sc.sc_line_name} (index ${index})`
        : `index ${index}`;
    const fraction = Number(sc?.sc_fraction);
    const at = sc?.sc_fraction != null && isFinite(fraction) ? `${+(fraction * 100).toFixed(1)} %` : '?';
    return `line ${name} at ${at}`;
}

const SEVERITY_STYLE = {
    error: { fg: '#842029', bg: '#f8d7da', border: '#f5c2c7', label: 'Error' },
    warning: { fg: '#664d03', bg: '#fff3cd', border: '#ffecb5', label: 'Warning' },
    info: { fg: '#084298', bg: '#e7f1ff', border: '#cfe2ff', label: 'Info' },
    ok: { fg: '#0f5132', bg: '#d1e7dd', border: '#badbcc', label: 'OK' },
    neutral: { fg: '#41464b', bg: '#e2e3e5', border: '#d3d6d8', label: '' }
};

// Fault scenario status -> [label, severity]
const SCENARIO_STATUS = {
    ok: ['Selective', 'ok'],
    margin: ['Margin too small', 'error'],
    miscoordinated: ['Miscoordinated', 'error'],
    equipment: ['Equipment at risk', 'error'],
    not_cleared: ['Not cleared', 'error'],
    unprotected: ['Unprotected', 'error'],
    earth_fault_low: ['Earth fault below OC pickups', 'warning'],
    source: ['Source busbar', 'neutral'],
    not_supplied: ['Not supplied', 'neutral'],
    unknown: ['Not checked', 'neutral']
};

const PAIR_STATUS = {
    ok: ['OK', 'ok'],
    fail: ['Fails', 'error'],
    no_overlap: ['No backup', 'info'],
    unknown: ['Not checked', 'neutral']
};

const DEVICE_COLORS = [
    '#1565c0', '#ef6c00', '#2e7d32', '#c62828', '#6a1b9a',
    '#00838f', '#ad1457', '#5d4037', '#827717', '#455a64'
];

export class ProtectionCoordinationResultsDialog {
    constructor(results) {
        this.results = results || {};
        this.title = 'Protection Coordination Results';
        this._chart = null;
        this._chartState = null;
    }

    show() {
        const overlay = document.createElement('div');
        overlay.style.cssText = `
            position: fixed; top: 0; left: 0; right: 0; bottom: 0;
            background: rgba(0,0,0,0.55); z-index: 10000;
            display: flex; align-items: center; justify-content: center;
        `;
        overlay.className = 'protection-coordination-results-overlay';

        const dialog = document.createElement('div');
        dialog.style.cssText = `
            background: white; border-radius: 8px; box-shadow: 0 6px 28px rgba(0,0,0,0.35);
            max-width: 1280px; width: 95%; max-height: 90vh; overflow-y: auto; padding: 24px; margin: 20px;
            font-family: Arial, sans-serif; color: #222;
        `;
        this._dialog = dialog;

        const titleEl = document.createElement('h2');
        titleEl.textContent = this.title;
        titleEl.style.cssText = 'margin: 0 0 16px 0;';
        dialog.appendChild(titleEl);

        const output = this.results.output || {};
        if (this.results.error) {
            this._renderError(dialog);
        } else {
            this._renderVerdict(dialog);
            this._renderSummary(dialog);
            this._renderEngineNotes(dialog);
            if (output.show_miscoordination !== false) this._renderFindings(dialog);
            this._renderScenarioTable(dialog);
            if (output.show_miscoordination !== false) this._renderPairTable(dialog);
            this._renderEquipmentTable(dialog);
            this._renderSettingsTable(dialog);
            if (output.show_curves !== false) this._renderChartSection(dialog);
            if (output.show_table !== false) this._renderTrippingTable(dialog);
        }

        // Footer actions
        const closeRow = document.createElement('div');
        closeRow.style.cssText = 'display:flex; flex-wrap:wrap; justify-content:flex-end; gap:8px; margin-top:24px; padding-top:16px; border-top:1px solid #e9ecef;';
        if (!this.results.error) {
            const reportBtn = this._button('Download report (.txt)', '#28a745');
            reportBtn.onclick = () => {
                const fn = window.downloadProtectionCoordinationReport;
                if (typeof fn === 'function') {
                    fn(this.results);
                } else {
                    alert('Report export is not available. Reload the page and try again.');
                }
            };
            closeRow.appendChild(reportBtn);
        }
        const closeBtn = this._button('Close', '#007bff');
        closeBtn.onclick = () => this._close(overlay);
        closeRow.appendChild(closeBtn);
        dialog.appendChild(closeRow);

        overlay.appendChild(dialog);
        attachBackdropCloseHandler(overlay, dialog, () => this._close(overlay));

        document.body.appendChild(overlay);

        // Lazy-load Chart.js then draw the time-current chart.
        if (!this.results.error && output.show_curves !== false) {
            this._ensureChartJs().then(() => this._drawCharacteristicsChart()).catch(err => {
                console.warn('Chart.js load failed; skipping I-t plot:', err);
                const holder = dialog.querySelector('#protectionItCanvas')?.parentElement;
                if (holder) holder.innerHTML = '<div style="padding:24px;text-align:center;color:#6c757d;">The chart library could not be loaded, so the time-current curves are not shown.</div>';
            });
        }
    }

    _close(overlay) {
        try { this._chart?.destroy(); } catch (e) { /* ignore */ }
        this._chart = null;
        overlay.remove();
    }

    _button(text, color) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = text;
        btn.style.cssText = `padding: 8px 18px; background: ${color}; color: white; border: none; border-radius: 4px; cursor: pointer; font-size: 14px;`;
        return btn;
    }

    _smallButton(text) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = text;
        btn.style.cssText = 'padding:6px 10px;background:#6c757d;color:white;border:none;border-radius:4px;cursor:pointer;font-size:12px;';
        return btn;
    }

    _chip(text, severity) {
        const s = SEVERITY_STYLE[severity] || SEVERITY_STYLE.neutral;
        return `<span style="display:inline-block;padding:2px 8px;border-radius:10px;font-size:11px;font-weight:600;white-space:nowrap;color:${s.fg};background:${s.bg};border:1px solid ${s.border};">${this._escape(text)}</span>`;
    }

    _sectionTitle(text, extra = '') {
        const h = document.createElement('h3');
        h.style.cssText = 'margin:22px 0 10px 0;font-size:17px;';
        h.innerHTML = this._escape(text) + extra;
        return h;
    }

    _table(headers) {
        const table = document.createElement('table');
        table.style.cssText = 'border-collapse:collapse;width:100%;margin-bottom:8px;border:1px solid #ddd;font-size:12px;';
        const tr = document.createElement('tr');
        tr.style.background = '#f5f5f5';
        tr.innerHTML = headers.map(h => {
            const [label, align, title] = Array.isArray(h) ? h : [h, 'left'];
            return `<th style="border:1px solid #ddd;padding:6px;text-align:${align || 'left'};"${title ? ` title="${this._escape(title)}"` : ''}>${label}</th>`;
        }).join('');
        table.appendChild(tr);
        return table;
    }

    _td(html, align = 'left', extra = '') {
        return `<td style="border:1px solid #ddd;padding:6px;text-align:${align};${extra}">${html}</td>`;
    }

    _renderError(dialog) {
        const box = document.createElement('div');
        box.style.cssText = 'padding:16px; border:1px solid #f5c2c7; background:#f8d7da; color:#842029; border-radius:6px; line-height:1.5;';
        box.innerHTML = `<strong>Protection Coordination failed</strong><br>${this._escape(this.results.message || 'Unknown error')}`;
        if (this.results.traceback) {
            const det = document.createElement('details');
            det.style.marginTop = '8px';
            det.innerHTML = `<summary style="cursor:pointer;color:#495057;">Backend traceback</summary><pre style="white-space:pre-wrap;font-size:11px;color:#495057;background:#fff;padding:8px;border-radius:4px;border:1px solid #ced4da;">${this._escape(this.results.traceback)}</pre>`;
            box.appendChild(det);
        }
        if (this.results.attach_summaries && this.results.attach_summaries.length) {
            const det = document.createElement('details');
            det.style.marginTop = '8px';
            const rows = this.results.attach_summaries.map(s =>
                `<tr><td>${this._escape(s.user_friendly_name || s.switch_id)}</td><td>${this._escape(s.kind)}</td><td>${this._escape(s.attached ? 'yes' : 'no')}</td><td>${this._escape(s.reason || '')}</td></tr>`
            ).join('');
            det.innerHTML = `<summary style="cursor:pointer;color:#495057;">Attach summaries (${this.results.attach_summaries.length})</summary><table style="width:100%;border-collapse:collapse;font-size:12px;margin-top:6px;"><tr style="background:#f5f5f5;"><th style="border:1px solid #ddd;padding:6px;text-align:left;">Switch</th><th style="border:1px solid #ddd;padding:6px;text-align:left;">Kind</th><th style="border:1px solid #ddd;padding:6px;text-align:left;">Attached</th><th style="border:1px solid #ddd;padding:6px;text-align:left;">Reason</th></tr>${rows}</table>`;
            box.appendChild(det);
        }
        dialog.appendChild(box);
    }

    /** Verdict banner: pass / warnings / fail with the counts behind it. */
    _renderVerdict(dialog) {
        const v = this.results.coordination?.verdict;
        if (!v) return;
        const look = {
            pass: { icon: '✔', text: 'Coordinated', sev: 'ok' },
            warnings: { icon: '!', text: 'Coordinated, with warnings', sev: 'warning' },
            fail: { icon: '✖', text: 'Not coordinated', sev: 'error' }
        }[v.status] || { icon: '?', text: 'Not checked', sev: 'neutral' };
        const s = SEVERITY_STYLE[look.sev];
        const facts = [];
        if (v.n_faults != null) facts.push(`${v.n_cleared} of ${v.n_faults} faults cleared`);
        if (v.n_pairs) facts.push(`${v.n_pairs_ok} of ${v.n_pairs} grading pairs keep their margin`);
        facts.push(`${v.n_errors} error${v.n_errors === 1 ? '' : 's'}`);
        facts.push(`${v.n_warnings} warning${v.n_warnings === 1 ? '' : 's'}`);
        const box = document.createElement('div');
        box.setAttribute('data-protection-verdict', v.status);
        box.style.cssText = `display:flex;align-items:center;gap:16px;margin-bottom:14px;padding:14px 18px;border-radius:8px;background:${s.bg};border:1px solid ${s.border};color:${s.fg};`;
        box.innerHTML = `
            <div style="flex:0 0 auto;width:44px;height:44px;border-radius:50%;background:${s.fg};color:${s.bg};display:flex;align-items:center;justify-content:center;font-size:24px;font-weight:700;">${look.icon}</div>
            <div style="line-height:1.4;">
                <div style="font-size:19px;font-weight:700;">${look.text}</div>
                <div style="font-size:13px;">${this._escape(facts.join(' · '))}</div>
            </div>`;
        dialog.appendChild(box);
    }

    _renderSummary(dialog) {
        const section = document.createElement('div');
        section.style.cssText = 'margin-bottom:16px; padding:12px 14px; background:#f8f9fa; border:1px solid #dee2e6; border-radius:6px; font-size:13px; line-height:1.6;';
        const s = this.results.summary || {};
        const c = this.results.coordination || {};
        const faultTypes = { '3ph': 'three-phase', '2ph': 'two-phase', '1ph': 'single-phase' };
        section.innerHTML = `
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:4px 24px;">
                <div><b>Fault:</b> ${this._escape(faultTypes[s.fault_type] || s.fault_type || '-')}, ${this._escape(s.case === 'min' ? 'minimum' : 'maximum')} (IEC 60909)</div>
                <div><b>Fault location:</b> ${s.fault_location_mode === 'bus' ? 'busbar' : 'along the lines'} (${this._safe(s.n_scenarios)} fault${s.n_scenarios === 1 ? '' : 's'})</div>
                ${s.frequency_hz != null ? `<div><b>System frequency:</b> ${this._safe(s.frequency_hz)} Hz</div>` : ''}
                <div><b>Time grading:</b> ${s.grading_mode === 'auto' ? 'automatic' : 'as entered (manual)'}</div>
                <div><b>Margin between relays:</b> ${this._safe(c.margin_s ?? s.t_diff_s)} s</div>
                ${c.margin_fuse_s != null ? `<div><b>Margin over a fuse:</b> ${this._safe(c.margin_fuse_s)} s</div>` : ''}
                <div><b>Devices:</b> ${this._safe(s.n_attached)} of ${this._safe(s.n_devices)} evaluated</div>
                ${c.inrush_multiple != null ? `<div><b>Transformer inrush:</b> ${this._safe(c.inrush_multiple)} × I<sub>n</sub> for 0.1 s</div>` : ''}
            </div>
        `;
        if (s.scenario_warning) {
            const warn = document.createElement('div');
            warn.style.cssText = 'margin-top:10px;padding:10px 12px;background:#fff3cd;border:1px solid #ffecb5;border-radius:4px;color:#664d03;font-size:12px;line-height:1.5;';
            warn.textContent = s.scenario_warning;
            section.appendChild(warn);
        }
        dialog.appendChild(section);
    }

    /**
     * Notes for devices that were attached but evaluated by ElectriSim instead of
     * pandapower, so the engine shown per device is explained rather than surprising.
     */
    _renderEngineNotes(dialog) {
        const notes = (this.results.attach_summaries || []).filter(s => s.reason);
        if (!notes.length) return;
        const box = document.createElement('details');
        box.style.cssText = 'margin-bottom:12px;padding:8px 12px;background:#eef6ff;border:1px solid #cfe2ff;border-radius:6px;font-size:12px;line-height:1.5;color:#084298;';
        const rows = notes.map(s =>
            `<li><strong>${this._escape(s.user_friendly_name || s.switch_name || s.switch_id || '?')}</strong>${s.attached ? '' : ' (not evaluated)'} — ${this._escape(s.reason)}</li>`
        ).join('');
        box.innerHTML = `<summary style="cursor:pointer;font-weight:600;">Evaluation notes (${notes.length})</summary><ul style="margin:6px 0 0 18px;padding:0;">${rows}</ul>`;
        dialog.appendChild(box);
    }

    /** Every error and warning, most severe first; info and automatic settings below. */
    _collectFindings() {
        const items = [];
        const seen = new Set();
        const add = (severity, message, source) => {
            if (!message || seen.has(message)) return;
            seen.add(message);
            items.push({ severity, message, source });
        };
        const coordination = this.results.coordination || {};
        (coordination.pairs || []).forEach(p => {
            if (p.status !== 'fail') return;
            const atI = p.at_downstream_current_a != null ? ` at ${this._fmtA(p.at_downstream_current_a)} through ${p.downstream}` : '';
            let text;
            if (p.rule === 'fuse_ratio') {
                text = `${p.downstream} → ${p.upstream}: ${p.note || 'fuse ratio below 1.6 : 1'}`;
            } else if (p.min_margin_s != null && p.min_margin_s < 0) {
                text = `${p.upstream} trips ${this._fmt(-p.min_margin_s, 2)} s before ${p.downstream}${atI}.`;
            } else {
                text = `${p.upstream} trips only ${this._fmt(p.min_margin_s, 3)} s after ${p.downstream}${atI} (${this._fmt(p.required_margin_s, 2)} s needed).`;
            }
            if (p.suggestion) text += ` Suggested: ${p.suggestion}.`;
            add('error', text, 'pair');
        });
        (this.results.scenarios || []).forEach(sc => {
            (sc.assessment?.issues || []).forEach(i => add(i.severity || 'info', i.message, 'fault'));
        });
        (coordination.device_checks || []).forEach(i => add(i.severity || 'info', i.message, 'device'));
        const order = { error: 0, warning: 1, info: 2 };
        items.sort((a, b) => (order[a.severity] ?? 3) - (order[b.severity] ?? 3));
        return items;
    }

    _renderFindings(dialog) {
        const findings = this._collectFindings();
        const notes = this.results.coordination?.setting_notes || [];
        if (!findings.length && !notes.length) return;
        const section = document.createElement('div');
        section.appendChild(this._sectionTitle('Findings'));
        const main = findings.filter(f => f.severity !== 'info');
        const info = findings.filter(f => f.severity === 'info');
        const listHtml = list => list.map(f => {
            const s = SEVERITY_STYLE[f.severity] || SEVERITY_STYLE.info;
            return `<li style="display:flex;gap:10px;align-items:flex-start;padding:7px 10px;margin-bottom:5px;border-radius:5px;background:${s.bg};border:1px solid ${s.border};color:${s.fg};">${this._chip(s.label, f.severity)}<span style="line-height:1.45;">${this._escape(f.message)}</span></li>`;
        }).join('');
        if (main.length) {
            const ul = document.createElement('ul');
            ul.style.cssText = 'list-style:none;margin:0;padding:0;font-size:12.5px;';
            ul.innerHTML = listHtml(main);
            section.appendChild(ul);
        } else {
            const ok = document.createElement('div');
            ok.style.cssText = 'padding:8px 10px;border-radius:5px;background:#d1e7dd;border:1px solid #badbcc;color:#0f5132;font-size:12.5px;';
            ok.textContent = 'No errors or warnings: every fault is cleared by the device nearest to it, with the grading margin kept.';
            section.appendChild(ok);
        }
        if (notes.length) {
            const det = document.createElement('details');
            det.open = true;
            det.style.cssText = 'margin-top:8px;font-size:12.5px;color:#084298;';
            det.innerHTML = `<summary style="cursor:pointer;font-weight:600;">Settings chosen by the study (${notes.length})</summary><ul style="margin:6px 0 0 18px;padding:0;line-height:1.5;">${notes.map(n => `<li>${this._escape(n)}</li>`).join('')}</ul>`;
            section.appendChild(det);
        }
        if (info.length) {
            const det = document.createElement('details');
            det.style.cssText = 'margin-top:8px;font-size:12.5px;';
            det.innerHTML = `<summary style="cursor:pointer;font-weight:600;color:#084298;">Notes (${info.length})</summary>`;
            const ul = document.createElement('ul');
            ul.style.cssText = 'list-style:none;margin:6px 0 0 0;padding:0;';
            ul.innerHTML = listHtml(info);
            det.appendChild(ul);
            section.appendChild(det);
        }
        dialog.appendChild(section);
    }

    _scenarioLabel(sc, idx) {
        if (sc.assessment?.fault) return sc.assessment.fault;
        if (sc.fault_location_mode === 'bus') return `Busbar fault at ${sc.fault_bus ?? '?'}`;
        return `Fault on ${formatLineFaultLocation(sc)}`;
    }

    /** One row per fault: who clears it, the backup and the margin between them. */
    _renderScenarioTable(dialog) {
        const scenarios = this.results.scenarios || [];
        if (!scenarios.length || !scenarios.some(sc => sc.assessment)) return;
        const section = document.createElement('div');
        section.appendChild(this._sectionTitle('Fault scenarios', ' <span style="font-weight:400;font-size:12px;color:#6c757d;">(click a row to show its trip points on the chart)</span>'));
        const table = this._table([
            'Fault', ['I<sub>k</sub>" [kA]', 'right'], ['Nearest device', 'left', 'The device closest to the fault that operates: it should clear the fault'],
            ['t [s]', 'right'], ['Backup', 'left', 'The next device towards the source'], ['t<sub>backup</sub> [s]', 'right'],
            ['Margin [s]', 'right', 'Backup time minus the nearest device\'s time'], ['Status', 'center']
        ]);
        scenarios.forEach((sc, idx) => {
            const a = sc.assessment || {};
            const [label, sev] = SCENARIO_STATUS[a.status] || SCENARIO_STATUS.unknown;
            const tPrimary = a.t_primary_s ?? (a.pairs || [])[0]?.t_downstream_s ?? a.t_clear_s;
            const margin = a.t_backup_s != null && tPrimary != null ? a.t_backup_s - tPrimary : null;
            const marginNeeded = (a.pairs || [])[0]?.required_margin_s;
            const marginBad = margin != null && (margin < 0 || (marginNeeded != null && margin < marginNeeded - 1e-6));
            const ik = sc.short_circuit?.ikss_ka;
            const tr = document.createElement('tr');
            tr.style.cursor = 'pointer';
            tr.title = 'Show this fault on the time-current chart';
            tr.innerHTML =
                this._td(this._escape(this._scenarioLabel(sc, idx))) +
                this._td(ik != null ? this._fmt(ik, 2) : (a.fault_current_a != null ? this._fmt(a.fault_current_a / 1000, 3) : '-'), 'right') +
                this._td(this._escape(a.primary || '-')) +
                this._td(this._fmtT(tPrimary), 'right') +
                this._td(this._escape(a.backup || '-') + this._tripsFirstNote(a)) +
                this._td(this._fmtT(a.t_backup_s), 'right') +
                this._td(margin != null ? this._fmt(margin, 3) : '-', 'right', marginBad ? 'color:#b02a37;font-weight:600;' : '') +
                this._td(this._chip(label, sev), 'center');
            tr.onmouseenter = () => { tr.style.background = '#f1f5fb'; };
            tr.onmouseleave = () => { tr.style.background = ''; };
            tr.onclick = () => this._focusScenario(idx);
            table.appendChild(tr);
        });
        section.appendChild(table);
        dialog.appendChild(section);
    }

    /** Red note on the backup cell when a device other than the nearest one trips first. */
    _tripsFirstNote(a) {
        if (!a.cleared_by || !a.primary || a.cleared_by === a.primary) return '';
        const who = a.cleared_by === a.backup ? 'trips first' : `${this._escape(a.cleared_by)} trips first`;
        return ` <span style="color:#b02a37;font-weight:600;">(${who})</span>`;
    }

    _focusScenario(idx) {
        const select = this._dialog?.querySelector('#protectionScenarioSelect');
        if (!select) return;
        select.value = String(idx);
        select.dispatchEvent(new Event('change'));
        this._dialog.querySelector('#protection-it-chart-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    /** The smallest margin of every device over the device below it, over their shared current range. */
    _renderPairTable(dialog) {
        const pairs = this.results.coordination?.pairs || [];
        if (!pairs.length) return;
        const devByName = {};
        (this.results.devices || []).forEach(d => { devByName[d.user_friendly_name || d.switch_id] = d; });
        const section = document.createElement('div');
        section.appendChild(this._sectionTitle('Grading pairs'));
        const note = document.createElement('div');
        note.style.cssText = 'font-size:12px;color:#495057;margin:-4px 0 8px 0;line-height:1.5;';
        note.textContent = 'Each device against the device above it, checked over every fault current they both see (three-phase, from the pickup to the maximum fault at the lower device), not only at the studied faults. The worst point is shown.';
        section.appendChild(note);
        const table = this._table([
            'Device below', 'Device above', ['Worst margin [s]', 'right'], ['at current', 'right', 'Current through the device below at the worst point'],
            ['t below [s]', 'right'], ['t above [s]', 'right'], ['Needed [s]', 'right'], ['Status', 'center'], 'Suggestion'
        ]);
        pairs.forEach(p => {
            const [label, sev] = PAIR_STATUS[p.status] || PAIR_STATUS.unknown;
            const vn = devByName[p.downstream]?.vn_kv;
            const atText = p.at_downstream_current_a != null
                ? `${this._fmtA(p.at_downstream_current_a)}${vn ? ` <span style="color:#6c757d;">at ${this._fmtKv(vn)}</span>` : ''}` : '-';
            const marginCell = p.rule === 'fuse_ratio'
                ? `ratio ${p.ratio != null ? this._fmt(p.ratio, 2) : '?'} : 1`
                : (p.min_margin_s != null ? this._fmt(p.min_margin_s, 3) : '-');
            const needed = p.rule === 'fuse_ratio' ? '1.6 : 1' : this._fmt(p.required_margin_s, 2);
            const tr = document.createElement('tr');
            tr.innerHTML =
                this._td(this._escape(p.downstream)) +
                this._td(this._escape(p.upstream)) +
                this._td(marginCell, 'right', p.status === 'fail' ? 'color:#b02a37;font-weight:600;' : '') +
                this._td(atText, 'right') +
                this._td(this._fmtT(p.t_downstream_s), 'right') +
                this._td(this._fmtT(p.t_upstream_s), 'right') +
                this._td(needed, 'right') +
                this._td(this._chip(label, sev), 'center') +
                this._td(this._escape(p.suggestion || p.note || ''), 'left', 'color:#495057;');
            table.appendChild(tr);
        });
        section.appendChild(table);
        dialog.appendChild(section);
    }

    /** Cables and transformers: fault current, withstand time, clearing and backup time (worst fault). */
    _renderEquipmentTable(dialog) {
        const worst = new Map();
        (this.results.scenarios || []).forEach(sc => {
            const a = sc.assessment;
            (a?.equipment || []).forEach(e => {
                if (e.withstand_s == null) return;
                const row = { ...e, t_clear_s: a.t_clear_s, t_backup_s: a.t_backup_s, fault: a.fault };
                const prev = worst.get(e.name);
                const ratio = r => (r.t_backup_s ?? r.t_clear_s ?? 0) / r.withstand_s;
                if (!prev || (!e.ok && prev.ok) || (e.ok === prev.ok && ratio(row) > ratio(prev))) worst.set(e.name, row);
            });
        });
        if (!worst.size) return;
        const section = document.createElement('div');
        section.appendChild(this._sectionTitle('Equipment withstand'));
        const note = document.createElement('div');
        note.style.cssText = 'font-size:12px;color:#495057;margin:-4px 0 8px 0;line-height:1.5;';
        note.innerHTML = 'Cables: adiabatic short-circuit withstand I<sub>th,1s</sub> = k·S (IEC 60949) from the conductor resistance and insulation (end temperature). '
            + 'Transformers: I<sub>sc</sub> = I<sub>n</sub>·100/u<sub>k</sub> for 2 s (IEC 60076-5), I²t constant. The fault with the least time to spare is shown.';
        section.appendChild(note);
        const table = this._table([
            'Element', 'Type', ['Fault current [A]', 'right'], ['Withstands [s]', 'right'], ['Cleared in [s]', 'right'],
            ['Backup [s]', 'right'], 'Fault', ['Status', 'center']
        ]);
        [...worst.values()].forEach(e => {
            const sev = !e.ok ? 'error' : (!e.backup_ok ? 'warning' : 'ok');
            const label = !e.ok ? 'Damaged' : (!e.backup_ok ? 'Backup too slow' : 'OK');
            const tr = document.createElement('tr');
            tr.innerHTML =
                this._td(this._escape(e.name)) +
                this._td(e.kind === 'cable' ? 'Cable' : 'Transformer') +
                this._td(this._fmt(e.current_a, 0), 'right') +
                this._td(this._fmt(e.withstand_s, e.withstand_s >= 100 ? 0 : 2), 'right') +
                this._td(this._fmtT(e.t_clear_s), 'right') +
                this._td(this._fmtT(e.t_backup_s), 'right') +
                this._td(this._escape(e.fault || ''), 'left', 'color:#495057;') +
                this._td(this._chip(label, sev), 'center');
            table.appendChild(tr);
        });
        section.appendChild(table);
        dialog.appendChild(section);
    }

    _renderTrippingTable(dialog) {
        const scenarios = this.results.scenarios || [];
        const section = document.createElement('details');
        section.style.cssText = 'margin-top:18px;';
        section.open = scenarios.length <= 2;
        section.innerHTML = `<summary style="cursor:pointer;font-weight:700;font-size:17px;margin-bottom:8px;">Tripping tables (${scenarios.length} fault${scenarios.length === 1 ? '' : 's'})</summary>`;
        // Assumptions the backend made (e.g. typical data for a Generator left without short-circuit data).
        const notes = Array.isArray(this.results.warnings) ? this.results.warnings : [];
        if (notes.length) {
            const box = document.createElement('div');
            box.style.cssText = 'padding:10px 12px;border:1px solid #ffecb5;background:#fff3cd;color:#664d03;border-radius:6px;font-size:12px;line-height:1.5;margin-bottom:12px;';
            const title = document.createElement('strong');
            title.textContent = 'Assumptions';
            const list = document.createElement('ul');
            list.style.cssText = 'margin:4px 0 0 18px;padding:0;max-height:140px;overflow:auto;';
            notes.forEach(n => { const li = document.createElement('li'); li.textContent = String(n); list.appendChild(li); });
            box.appendChild(title);
            box.appendChild(list);
            section.appendChild(box);
        }
        if (scenarios.some(sc => (sc.trip || []).some(t => this._residualA(t) != null))) {
            const note = document.createElement('div');
            note.style.cssText = 'font-size:12px;color:#495057;line-height:1.5;margin:0 0 10px 0;';
            note.innerHTML = '3I<sub>0</sub>: residual current at the switch, which earth-fault relays compare with their pickup '
                + '(I<sub>kss</sub> is the phase current). A delta winding passes no 3I<sub>0</sub>, and two- and three-phase faults have none.';
            section.appendChild(note);
        }
        if (!scenarios.length) {
            const empty = document.createElement('div');
            empty.style.cssText = 'padding:12px;border:1px solid #ffecb5;background:#fff3cd;color:#664d03;border-radius:6px;font-size:13px;line-height:1.5;margin-bottom:12px;';
            empty.textContent = this.results.summary?.scenario_warning
                || this.results.warning
                || 'No fault scenarios were run, so there are no trip results. Use Fault location → "At selected busbar" if the model has no lines.';
            section.appendChild(empty);
            section.open = true;
            dialog.appendChild(section);
            return;
        }
        scenarios.forEach((sc, idx) => {
            const header = document.createElement('div');
            header.style.cssText = 'font-weight:600; margin:12px 0 4px 0; color:#343a40;';
            header.textContent = `${idx + 1}. ${this._scenarioLabel(sc, idx)}`;
            section.appendChild(header);

            if (sc.short_circuit && sc.short_circuit.ikss_ka != null) {
                const scBox = document.createElement('div');
                scBox.style.cssText = 'font-size:12px;color:#495057;margin:0 0 8px 0;padding:8px 10px;background:#eef6ff;border:1px solid #cfe2ff;border-radius:4px;';
                const scBus = sc.short_circuit;
                const parts = [`I<sub>kss</sub> = ${this._fmt(scBus.ikss_ka)} kA`];
                if (scBus.ip_ka != null) parts.push(`I<sub>p</sub> = ${this._fmt(scBus.ip_ka)} kA`);
                if (scBus.ith_ka != null) parts.push(`I<sub>th</sub> = ${this._fmt(scBus.ith_ka)} kA`);
                if (scBus.skss_mva != null) parts.push(`S<sub>kss</sub> = ${this._fmt(scBus.skss_mva)} MVA`);
                scBox.innerHTML = `<strong>Short-circuit at fault bus:</strong> ${parts.join(' · ')}`;
                section.appendChild(scBox);
            }
            if (sc.error || sc.warning) {
                const err = document.createElement('div');
                err.style.cssText = sc.error
                    ? 'padding:8px;border:1px solid #f5c2c7;background:#f8d7da;color:#842029;border-radius:4px;margin-bottom:8px;'
                    : 'padding:8px;border:1px solid #ffecb5;background:#fff3cd;color:#664d03;border-radius:4px;margin-bottom:8px;';
                err.textContent = sc.error || sc.warning;
                section.appendChild(err);
                if (sc.error && !(sc.trip && sc.trip.length)) {
                    return;
                }
            }
            const trips = sc.trip || [];
            // A residual current column only where earth-fault relays report one.
            const showResidual = trips.some(t => this._residualA(t) != null);
            const table = this._table([
                'Switch', 'Device', ['Voltage', 'right'], ['I<sub>kss</sub> [kA]', 'right'],
                ...(showResidual ? [['3I<sub>0</sub> [A]', 'right', 'Residual current at the switch, compared with the earth-fault pickup']] : []),
                ['t<sub>trip</sub> [s]', 'right'], ['Melting time [s]', 'right'], ['Tripped', 'center']
            ]);
            if (!trips.length) {
                const tr = document.createElement('tr');
                tr.innerHTML = `<td colspan="${showResidual ? 8 : 7}" style="border:1px solid #ddd;padding:8px;text-align:center;color:#6c757d;font-style:italic;">No protection devices tripped for this fault.</td>`;
                table.appendChild(tr);
            } else {
                trips.forEach(t => {
                    const tr = document.createElement('tr');
                    tr.style.background = t.tripped ? '#e8f5e9' : '';
                    const isFuse = t.is_fuse || (t.device && String(t.device).toLowerCase().startsWith('fuse'));
                    const tText = (v) => (t.beyond_curve ? '&lt; ' : '') + this._fmt(v);
                    const meltCell = isFuse ? tText(t.t_melt_s != null ? t.t_melt_s : t.t_trip_s) : '—';
                    const residualCell = showResidual ? this._td(this._residualCellHtml(t), 'right') : '';
                    tr.innerHTML =
                        this._td(this._escape(t.user_friendly_name || t.switch_name || t.switch_id || '?')) +
                        this._td(this._escape(t.device || '?')) +
                        this._td(t.vn_kv != null ? this._fmtKv(t.vn_kv) : '-', 'right') +
                        this._td(this._fmt(t.ikss_ka), 'right') +
                        residualCell +
                        this._td(t.t_trip_s != null && isFuse ? tText(t.t_trip_s) : this._fmt(t.t_trip_s), 'right') +
                        this._td(meltCell, 'right') +
                        this._td(t.tripped ? 'Yes' : 'No', 'center');
                    table.appendChild(tr);
                });
            }
            section.appendChild(table);
        });
        if (scenarios.some(sc => (sc.trip || []).some(t => t.beyond_curve))) {
            const note = document.createElement('div');
            note.style.cssText = 'font-size:12px;color:#495057;line-height:1.5;';
            note.textContent = '< t: the fault current is above the last point of the fuse curve; the fuse is current limiting and clears faster than the curve\'s shortest time.';
            section.appendChild(note);
        }
        dialog.appendChild(section);
    }

    _pickupText(d) {
        const s = d.settings || {};
        const amp = (a, ka) => {
            const v = a != null ? Number(a) : (ka != null ? Number(ka) * 1000 : null);
            if (v == null || !isFinite(v)) return null;
            return v <= 0 || v >= 1e8 ? 'off' : `${this._fmt(v, v < 100 ? 1 : 0)} A`;
        };
        const parts = [];
        const sub = String(d.subtype || '').toUpperCase();
        if (sub === 'IDMT' || sub === 'IDTOC') {
            const v = amp(s.I_s_a, s.I_s);
            if (v) parts.push(`I<sub>s</sub> ${v}`);
        }
        if (sub === 'DTOC' || sub === 'IDTOC') {
            const g = amp(s.I_g_a, s.I_g);
            const gg = amp(s.I_gg_a, s.I_gg);
            if (g) parts.push(`I&gt; ${g}`);
            if (gg) parts.push(`I&gt;&gt; ${gg}`);
        }
        if (!sub && s.pickup_current != null) parts.push(`I<sub>pickup</sub> ${this._fmt(s.pickup_current, 0)} A`);
        if (s.rated_i_a != null) parts.push(`I<sub>n</sub> ${this._fmt(s.rated_i_a, 0)} A`);
        return parts.join(', ') || '-';
    }

    _renderSettingsTable(dialog) {
        const devices = this.results.devices || [];
        if (!devices.length) return;
        const section = document.createElement('div');
        section.appendChild(this._sectionTitle('Protection device settings'));
        const table = this._table([
            'Switch', 'Type', ['Voltage', 'right'], 'Curve', ['TMS', 'right'], ['t&gt; [s]', 'right'], ['t&gt;&gt; [s]', 'right'],
            'Pickups', 'Device above'
        ]);
        devices.forEach(d => {
            const s = d.settings || {};
            const sub = String(d.subtype || '').toUpperCase();
            const type = d.type === 'Fuse' ? `Fuse ${this._escape(s.fuse_type || d.subtype || '')}` : `${this._escape(d.type || '?')}${d.subtype ? ' ' + this._escape(d.subtype) : ''}`;
            const engine = d.engine === 'electrisim'
                ? '<div style="color:#6c757d;font-size:11px;">ElectriSim evaluator</div>'
                : (d.engine === 'pandapower' ? '<div style="color:#6c757d;font-size:11px;">pandapower</div>' : '');
            const autoTag = d.pickups_auto ? ' <span style="color:#6c757d;font-size:11px;">(automatic)</span>' : '';
            const ggOff = s.I_gg_a != null && (Number(s.I_gg_a) <= 0 || Number(s.I_gg_a) >= 1e8);
            const tr = document.createElement('tr');
            tr.innerHTML =
                this._td(this._escape(d.user_friendly_name || d.switch_name || d.switch_id || '?')) +
                this._td(type + engine) +
                this._td(d.vn_kv != null ? this._fmtKv(d.vn_kv) : '-', 'right') +
                this._td(this._escape(sub === 'IDMT' || sub === 'IDTOC' ? this._curveName(d.curve_type) : '-')) +
                this._td(sub === 'IDMT' || sub === 'IDTOC' ? this._fmt(s.tms, 2) : '-', 'right') +
                this._td(sub === 'DTOC' || sub === 'IDTOC' ? this._fmt(s.t_g, 2) : '-', 'right') +
                this._td(sub === 'DTOC' || sub === 'IDTOC' ? (ggOff ? 'off' : this._fmt(s.t_gg, 2)) : '-', 'right') +
                this._td(this._pickupText(d) + autoTag) +
                this._td(this._escape(d.upstream || '-'));
            table.appendChild(tr);
        });
        section.appendChild(table);

        const csvBtn = this._smallButton('Export settings to CSV');
        csvBtn.onclick = () => this._downloadSettingsCsv(devices);
        section.appendChild(csvBtn);

        dialog.appendChild(section);
    }

    _curveName(curve) {
        const names = {
            standard_inverse: 'IEC standard inverse', very_inverse: 'IEC very inverse',
            extremely_inverse: 'IEC extremely inverse', long_inverse: 'IEC long-time inverse'
        };
        return names[curve] || String(curve || '-').replace(/_/g, ' ');
    }

    _voltageLevels() {
        const levels = new Set();
        (this.results.devices || []).forEach(d => { if (d.vn_kv > 0) levels.add(Number(d.vn_kv)); });
        return [...levels].sort((a, b) => b - a);
    }

    _renderChartSection(dialog) {
        const section = document.createElement('div');
        section.id = 'protection-it-chart-section';
        section.appendChild(this._sectionTitle('Time-current curves'));

        const levels = this._voltageLevels();
        this._chartState = {
            vref: levels.length ? levels[levels.length - 1] : 'own',
            scenario: 'all',
            equipment: true
        };

        const controls = document.createElement('div');
        controls.style.cssText = 'display:flex;flex-wrap:wrap;gap:10px 18px;align-items:center;margin-bottom:10px;font-size:12.5px;color:#343a40;';
        const selectStyle = 'padding:4px 8px;border:1px solid #ced4da;border-radius:4px;font-size:12.5px;background:#fff;';

        const vrefLabel = document.createElement('label');
        vrefLabel.innerHTML = '<b>Currents referred to</b> ';
        const vref = document.createElement('select');
        vref.style.cssText = selectStyle;
        levels.forEach(v => {
            const o = document.createElement('option');
            o.value = String(v);
            o.textContent = this._fmtKv(v);
            vref.appendChild(o);
        });
        const own = document.createElement('option');
        own.value = 'own';
        own.textContent = 'each device\'s own voltage';
        vref.appendChild(own);
        vref.value = String(this._chartState.vref);
        vref.onchange = () => {
            this._chartState.vref = vref.value === 'own' ? 'own' : Number(vref.value);
            this._drawCharacteristicsChart();
        };
        vrefLabel.appendChild(vref);
        controls.appendChild(vrefLabel);

        const scenLabel = document.createElement('label');
        scenLabel.innerHTML = '<b>Trip points</b> ';
        const scen = document.createElement('select');
        scen.id = 'protectionScenarioSelect';
        scen.style.cssText = selectStyle + 'max-width:340px;';
        const all = document.createElement('option');
        all.value = 'all';
        all.textContent = 'all faults';
        scen.appendChild(all);
        (this.results.scenarios || []).forEach((sc, idx) => {
            const o = document.createElement('option');
            o.value = String(idx);
            o.textContent = `${idx + 1}. ${this._scenarioLabel(sc, idx)}`;
            scen.appendChild(o);
        });
        scen.onchange = () => {
            this._chartState.scenario = scen.value === 'all' ? 'all' : Number(scen.value);
            this._drawCharacteristicsChart();
        };
        scenLabel.appendChild(scen);
        controls.appendChild(scenLabel);

        if ((this.results.equipment || []).length) {
            const eqLabel = document.createElement('label');
            eqLabel.style.cssText = 'display:flex;align-items:center;gap:6px;cursor:pointer;';
            const eq = document.createElement('input');
            eq.type = 'checkbox';
            eq.checked = true;
            eq.onchange = () => {
                this._chartState.equipment = eq.checked;
                this._drawCharacteristicsChart();
            };
            eqLabel.appendChild(eq);
            eqLabel.appendChild(document.createTextNode('Cable and transformer damage curves, inrush'));
            controls.appendChild(eqLabel);
        }

        const png = this._smallButton('Download chart (PNG)');
        png.onclick = () => this._downloadChartPng();
        controls.appendChild(png);
        section.appendChild(controls);

        const container = document.createElement('div');
        container.style.cssText =
            'padding:12px;border:1px solid #dee2e6;border-radius:6px;background:#fff;' +
            'min-height:600px;position:relative;';
        const canvas = document.createElement('canvas');
        canvas.id = 'protectionItCanvas';
        canvas.style.cssText = 'display:block;width:100%;height:580px;max-height:78vh;';
        container.appendChild(canvas);
        section.appendChild(container);
        dialog.appendChild(section);
    }

    _ensureChartJs() {
        if (typeof window.Chart === 'function') {
            return Promise.resolve();
        }
        return new Promise((resolve, reject) => {
            const existing = document.querySelector('script[data-chartjs-loader]');
            if (existing) {
                existing.addEventListener('load', () => resolve());
                existing.addEventListener('error', () => reject(new Error('Chart.js failed to load')));
                return;
            }
            const script = document.createElement('script');
            script.src = 'https://cdn.jsdelivr.net/npm/chart.js';
            script.setAttribute('data-chartjs-loader', 'true');
            script.onload = () => resolve();
            script.onerror = () => reject(new Error('Chart.js failed to load'));
            document.head.appendChild(script);
        });
    }

    /** Format tick values on the logarithmic current axis (A). */
    _fmtLogAxisAmpere(value) {
        const v = Number(value);
        if (!isFinite(v) || v <= 0) return '';
        const mant = v / Math.pow(10, Math.floor(Math.log10(v) + 1e-9));
        if (Math.abs(mant - 1) > 1e-6 && Math.abs(mant - 2) > 1e-6 && Math.abs(mant - 5) > 1e-6) return '';
        if (v >= 1e6) return `${Number((v / 1e6).toPrecision(2))} MA`;
        if (v >= 1000) return `${Number((v / 1000).toPrecision(2))} kA`;
        return `${Number(v.toPrecision(2))} A`;
    }

    /** Format tick values on the logarithmic time axis (s). */
    _fmtLogAxisSeconds(value) {
        const v = Number(value);
        if (!isFinite(v) || v <= 0) return '';
        const mant = v / Math.pow(10, Math.floor(Math.log10(v) + 1e-9));
        if (Math.abs(mant - 1) > 1e-6 && Math.abs(mant - 2) > 1e-6 && Math.abs(mant - 5) > 1e-6) return '';
        return `${Number(v.toPrecision(2))} s`;
    }

    /** Current [A] at a device's voltage, referred to the chart's reference voltage. */
    _refer(i, vn) {
        const vref = this._chartState?.vref;
        if (vref === 'own' || !vref || !(vn > 0)) return i;
        return i * vn / vref;
    }

    _buildChartDatasets() {
        const state = this._chartState || { vref: 'own', scenario: 'all', equipment: true };
        const devices = this.results.devices || [];
        const datasets = [];
        const keyX = [];   // currents that must be on the axis
        const keyY = [];
        const colorOf = {};
        devices.forEach((d, idx) => { colorOf[d.user_friendly_name || d.switch_id] = DEVICE_COLORS[idx % DEVICE_COLORS.length]; });

        devices.forEach((d, idx) => {
            const c = d.characteristic;
            if (!c || !Array.isArray(c.i_a) || !c.i_a.length) return;
            const color = DEVICE_COLORS[idx % DEVICE_COLORS.length];
            const pts = c.i_a.map((i, k) => {
                const t = c.t_s ? c.t_s[k] : null;
                if (t == null || !isFinite(t) || t <= 0 || !isFinite(i) || i <= 0) return null;
                return { x: this._refer(Number(i), d.vn_kv), y: Number(t) };
            }).filter(Boolean).sort((a, b) => a.x - b.x);
            if (!pts.length) return;
            keyX.push(pts[0].x);
            const s = d.settings || {};
            const what = d.type === 'Fuse' ? (s.fuse_type || 'fuse') : `${d.subtype || d.type}`;
            datasets.push({
                label: `${d.user_friendly_name || d.switch_id} (${what}, ${this._fmtKv(d.vn_kv)})`,
                data: pts, showLine: true, fill: false,
                borderColor: color, backgroundColor: color, borderWidth: 2.2,
                pointRadius: 0, pointHoverRadius: 4, tension: 0, parsing: false, spanGaps: false,
                stepped: false, deviceVn: d.vn_kv, order: 10 + idx
            });
        });

        if (state.equipment) {
            const inrush = [];
            (this.results.equipment || []).forEach(e => {
                const dmg = e.damage;
                if (dmg && Array.isArray(dmg.i_a)) {
                    const pts = dmg.i_a.map((i, k) => ({ x: this._refer(Number(i), e.vn_kv), y: Number(dmg.t_s[k]) }))
                        .filter(p => isFinite(p.x) && isFinite(p.y) && p.x > 0 && p.y > 0)
                        .sort((a, b) => a.x - b.x);
                    if (pts.length) {
                        const cable = e.kind === 'cable';
                        // Same colour as the device that protects the element, dashed (cable) or dotted (transformer).
                        const color = colorOf[e.device] || (cable ? '#795548' : '#455a64');
                        datasets.push({
                            label: cable ? `${e.name}: cable withstand (IEC 60949)` : `${e.name}: transformer withstand (IEC 60076-5)`,
                            data: pts, showLine: true, fill: false,
                            borderColor: this._withAlpha(color, 0.75),
                            backgroundColor: this._withAlpha(color, 0.75),
                            borderDash: cable ? [8, 5] : [2, 3], borderWidth: 1.6,
                            pointRadius: 0, pointHoverRadius: 3, tension: 0, parsing: false,
                            deviceVn: e.vn_kv, order: 50
                        });
                        if (!cable && e.isc_a) keyX.push(this._refer(e.isc_a, e.vn_kv));
                    }
                }
                if (e.inrush && e.inrush.i_a > 0) {
                    inrush.push({ x: this._refer(e.inrush.i_a, e.vn_kv), y: e.inrush.t_s, meta: `${e.name}: inrush ${this._fmt(e.inrush.multiple, 0)} × In at ${this._fmtKv(e.vn_kv)}`, vn: e.vn_kv });
                    keyX.push(this._refer(e.inrush.i_a, e.vn_kv));
                }
            });
            if (inrush.length) {
                datasets.push({
                    label: 'Transformer inrush (point)', type: 'scatter',
                    data: inrush.map(p => ({ x: p.x, y: p.y })), tripMeta: inrush.map(p => p.meta), pointVn: inrush.map(p => p.vn),
                    showLine: false, borderColor: '#6a1b9a', backgroundColor: 'rgba(106, 27, 154, 0.85)',
                    pointStyle: 'star', pointRadius: 9, pointHoverRadius: 12, borderWidth: 2, parsing: false, order: 5
                });
            }
        }

        const trips = [];
        const earthFaultTrips = [];
        (this.results.scenarios || []).forEach((sc, sci) => {
            if (state.scenario !== 'all' && state.scenario !== sci) return;
            const where = this._scenarioLabel(sc, sci);
            (sc.trip || []).forEach(t => {
                if (!t.tripped || t.t_trip_s == null || !isFinite(t.t_trip_s) || t.t_trip_s <= 0) return;
                const name = t.user_friendly_name || t.switch_name || t.switch_id || 'trip';
                const meta = `${name} · ${where}`;
                const residual = this._residualA(t);
                if (residual != null) {
                    if (residual > 0) earthFaultTrips.push({ x: this._refer(residual, t.vn_kv), y: t.t_trip_s, meta, vn: t.vn_kv });
                } else if (t.ikss_ka != null && isFinite(t.ikss_ka) && t.ikss_ka > 0) {
                    trips.push({ x: this._refer(t.ikss_ka * 1000.0, t.vn_kv), y: t.t_trip_s, meta, vn: t.vn_kv });
                }
            });
        });
        [...trips, ...earthFaultTrips].forEach(p => { keyX.push(p.x); keyY.push(p.y); });
        if (trips.length) {
            datasets.push({
                label: 'Trip points of the faults', type: 'scatter',
                data: trips.map(t => ({ x: t.x, y: t.y })), tripMeta: trips.map(t => t.meta), pointVn: trips.map(t => t.vn),
                showLine: false, borderColor: '#1a1a1a', backgroundColor: 'rgba(26,26,26,0.9)',
                pointStyle: 'rectRot', pointRadius: 6, pointHoverRadius: 9, borderWidth: 1, parsing: false, order: 1
            });
        }
        if (earthFaultTrips.length) {
            datasets.push({
                label: 'Earth-fault trip points (at 3I₀)', type: 'scatter',
                data: earthFaultTrips.map(t => ({ x: t.x, y: t.y })), tripMeta: earthFaultTrips.map(t => t.meta),
                pointVn: earthFaultTrips.map(t => t.vn), currentSymbol: '3I₀',
                showLine: false, borderColor: '#1a1a1a', backgroundColor: 'rgba(26,26,26,0.9)',
                pointStyle: 'triangle', pointRadius: 8, pointHoverRadius: 11, borderWidth: 1, parsing: false, order: 2
            });
        }

        // Worst point of every grading pair that fails.
        const devByName = {};
        devices.forEach(d => { devByName[d.user_friendly_name || d.switch_id] = d; });
        const fails = (this.results.coordination?.pairs || [])
            .filter(p => p.status === 'fail' && p.at_downstream_current_a > 0 && p.t_upstream_s > 0)
            .map(p => {
                const vn = devByName[p.downstream]?.vn_kv;
                const meta = p.min_margin_s < 0
                    ? `${p.upstream} trips ${this._fmt(-p.min_margin_s, 2)} s before ${p.downstream}`
                    : `${p.upstream} only ${this._fmt(p.min_margin_s, 3)} s after ${p.downstream}`;
                return { x: this._refer(p.at_downstream_current_a, vn), y: p.t_upstream_s, meta, vn };
            });
        fails.forEach(p => { keyX.push(p.x); keyY.push(p.y); });
        if (fails.length) {
            datasets.push({
                label: 'Grading failure (worst point)', type: 'scatter',
                data: fails.map(p => ({ x: p.x, y: p.y })), tripMeta: fails.map(p => p.meta), pointVn: fails.map(p => p.vn),
                showLine: false, borderColor: '#d00000', backgroundColor: 'rgba(208,0,0,0.15)',
                pointStyle: 'crossRot', pointRadius: 12, pointHoverRadius: 14, borderWidth: 3, parsing: false, order: 0
            });
        }
        return { datasets, keyX, keyY };
    }

    _axisLimits(keyX, keyY) {
        const xs = keyX.filter(v => v > 0 && isFinite(v));
        const ys = keyY.filter(v => v > 0 && isFinite(v));
        let xmin = xs.length ? Math.min(...xs) : 10;
        let xmax = xs.length ? Math.max(...xs) : 1e5;
        xmin = Math.pow(10, Math.floor(Math.log10(xmin * 0.6)));
        xmax = Math.pow(10, Math.ceil(Math.log10(xmax * 1.6)));
        if (xmax / xmin < 100) xmax = xmin * 100;
        const ymin = Math.pow(10, Math.floor(Math.log10(Math.min(0.01, ...(ys.length ? ys : [0.01])) * 0.9)));
        return { x: { min: xmin, max: xmax }, y: { min: ymin, max: 1000 } };
    }

    _drawCharacteristicsChart() {
        const dialog = this._dialog;
        const canvas = dialog?.querySelector('#protectionItCanvas');
        if (!canvas || typeof window.Chart !== 'function') return;
        try { this._chart?.destroy(); } catch (e) { /* ignore */ }
        this._chart = null;

        const { datasets, keyX, keyY } = this._buildChartDatasets();
        if (!datasets.length) {
            canvas.parentElement.innerHTML = '<div style="padding:24px;text-align:center;color:#6c757d;font-style:italic;">No protection device characteristics available.</div>';
            return;
        }
        const lim = this._axisLimits(keyX, keyY);
        const vref = this._chartState?.vref;
        const refText = vref === 'own' ? 'each device at its own voltage' : `referred to ${this._fmtKv(vref)}`;
        const whiteBackground = {
            id: 'protectionWhiteBackground',
            beforeDraw(chart) {
                const { ctx } = chart;
                ctx.save();
                ctx.globalCompositeOperation = 'destination-over';
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, chart.width, chart.height);
                ctx.restore();
            }
        };

        try {
            this._chart = new window.Chart(canvas, {
                type: 'line',
                data: { datasets },
                plugins: [whiteBackground],
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    animation: false,
                    interaction: { mode: 'nearest', intersect: false },
                    plugins: {
                        title: {
                            display: true,
                            text: `Time-current curves (currents ${refText})`,
                            font: { size: 14, weight: '600' },
                            padding: { bottom: 10 },
                            color: '#212529'
                        },
                        legend: {
                            position: 'bottom',
                            labels: { boxWidth: 14, padding: 12, font: { size: 11 }, usePointStyle: true }
                        },
                        tooltip: {
                            callbacks: {
                                title: () => '',
                                label: (ctx) => {
                                    const v = ctx.raw;
                                    if (!v) return ctx.dataset.label || '';
                                    const symbol = ctx.dataset.currentSymbol || 'I';
                                    const vn = ctx.dataset.pointVn ? ctx.dataset.pointVn[ctx.dataIndex] : ctx.dataset.deviceVn;
                                    let own = '';
                                    if (vref !== 'own' && vn > 0 && Math.abs(vn - vref) > 1e-9) {
                                        own = ` (${this._fmtA(v.x * vref / vn)} at ${this._fmtKv(vn)})`;
                                    }
                                    const head = ctx.dataset.tripMeta?.[ctx.dataIndex] || ctx.dataset.label;
                                    return `${head}: ${symbol} = ${this._fmtA(v.x)}${own}, t = ${Number(v.y).toPrecision(3)} s`;
                                }
                            }
                        }
                    },
                    scales: {
                        x: {
                            type: 'logarithmic', min: lim.x.min, max: lim.x.max,
                            title: { display: true, text: vref === 'own' ? 'Current [A]' : `Current [A] at ${this._fmtKv(vref)}`, font: { size: 13, weight: '600' } },
                            ticks: { color: '#37474f', autoSkip: false, maxRotation: 0, callback: (val) => this._fmtLogAxisAmpere(val) },
                            grid: { color: (ctx) => this._isDecade(ctx.tick?.value) ? 'rgba(55,71,79,0.22)' : 'rgba(55,71,79,0.07)' }
                        },
                        y: {
                            type: 'logarithmic', min: lim.y.min, max: lim.y.max,
                            title: { display: true, text: 'Time [s]', font: { size: 13, weight: '600' } },
                            ticks: { color: '#37474f', autoSkip: false, callback: (val) => this._fmtLogAxisSeconds(val) },
                            grid: { color: (ctx) => this._isDecade(ctx.tick?.value) ? 'rgba(55,71,79,0.22)' : 'rgba(55,71,79,0.07)' }
                        }
                    }
                }
            });
        } catch (e) {
            console.error('Failed to render Chart.js I-t plot:', e);
            canvas.parentElement.innerHTML = '<div style="padding:24px;text-align:center;color:#b02a37;">Failed to render the I-t plot: ' + this._escape(e?.message || String(e)) + '</div>';
        }
    }

    _withAlpha(hex, alpha) {
        const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
        if (!m) return hex;
        const n = parseInt(m[1], 16);
        return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
    }

    _isDecade(v) {
        const n = Number(v);
        if (!(n > 0)) return false;
        const l = Math.log10(n);
        return Math.abs(l - Math.round(l)) < 1e-6;
    }

    _downloadChartPng() {
        if (!this._chart) {
            alert('The chart is not ready yet.');
            return;
        }
        try {
            const url = this._chart.toBase64Image('image/png', 1);
            const a = document.createElement('a');
            a.href = url;
            a.download = `protection_tcc_${new Date().toISOString().replace(/[:.]/g, '-')}.png`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
        } catch (e) {
            console.error('Failed to export the chart:', e);
        }
    }

    _downloadSettingsCsv(devices) {
        try {
            const headers = ['switch', 'voltage_kv', 'type', 'subtype', 'curve_type', 'tms', 't_grade', 't_g', 't_gg', 'I_s_a', 'I_g_a', 'I_gg_a', 'rated_i_a', 'fuse_type', 'device_above'];
            const amp = (a, ka) => (a != null ? a : (ka != null ? Number(ka) * 1000 : ''));
            const rows = devices.map(d => {
                const s = d.settings || {};
                return [
                    JSON.stringify(d.user_friendly_name || d.switch_name || d.switch_id || ''),
                    d.vn_kv ?? '',
                    d.type || '',
                    d.subtype || '',
                    d.curve_type || '',
                    s.tms ?? '',
                    s.t_grade ?? '',
                    s.t_g ?? '',
                    s.t_gg ?? '',
                    amp(s.I_s_a, s.I_s),
                    amp(s.I_g_a, s.I_g),
                    amp(s.I_gg_a, s.I_gg),
                    s.rated_i_a ?? '',
                    JSON.stringify(s.fuse_type || ''),
                    JSON.stringify(d.upstream || '')
                ];
            });
            const csv = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
            const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `protection_settings_${new Date().toISOString().replace(/[:.]/g, '-')}.csv`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        } catch (e) {
            console.error('Failed to export protection settings CSV:', e);
        }
    }

    /**
     * Residual current 3I0 [A] that an earth-fault relay compared with its pickup, or null for
     * other devices and for responses without it. (Backends before 1.25.0 sent the phase
     * current here for a single-phase fault.)
     */
    _residualA(trip) {
        const v = trip?.evaluation?.residual_current_a;
        if (v == null) return null;
        const n = Number(v);
        return isFinite(n) ? n : null;
    }

    /** 3I0 cell of the tripping table: the residual current, with the relay's pickup below it. */
    _residualCellHtml(trip) {
        const residual = this._residualA(trip);
        if (residual == null) return '—';
        const pickup = Number(trip.evaluation.pickup_a);
        const pickupLine = trip.evaluation.pickup_a != null && isFinite(pickup)
            ? `<div style="color:#6c757d;font-size:11px;">pickup ${+pickup.toFixed(1)} A</div>`
            : '';
        return `${this._fmt(residual, 1)}${pickupLine}`;
    }

    _fmt(v, digits = 3) {
        if (v == null) return '-';
        const n = Number(v);
        if (!isFinite(n)) return '-';
        return n.toFixed(digits);
    }

    _fmtT(v) {
        if (v == null) return '-';
        const n = Number(v);
        if (!isFinite(n)) return '-';
        return n < 0.01 ? '&lt; 0.01' : n.toFixed(3);
    }

    _fmtA(v) {
        const n = Number(v);
        if (!isFinite(n)) return '-';
        if (n >= 10000) return `${(n / 1000).toFixed(1)} kA`;
        if (n >= 1000) return `${(n / 1000).toFixed(2)} kA`;
        return `${n.toFixed(n < 100 ? 1 : 0)} A`;
    }

    _fmtKv(v) {
        const n = Number(v);
        if (!isFinite(n)) return '-';
        return `${+n.toFixed(n < 1 ? 3 : 1)} kV`;
    }

    _safe(v) {
        if (v == null) return '-';
        return String(v);
    }

    _escape(text) {
        if (text == null) return '';
        return String(text)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }
}

if (typeof window !== 'undefined') {
    window.ProtectionCoordinationResultsDialog = ProtectionCoordinationResultsDialog;
}

export default ProtectionCoordinationResultsDialog;
