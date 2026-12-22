// CableAmpacityResultsDialog.js - cable current rating after IEC 60287 and its check against CIGRE TB 880
import { attachBackdropCloseHandler } from '../utils/dialogStyles.js?v=32279381c1';
import { currentCableLibrary } from '../cableLibrary.js?v=4d76f68cd0';

const GREEN = '#198754';
const RED = '#c92a2a';

function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function num(v, digits = 1) {
    if (v == null || !Number.isFinite(Number(v))) return '—';
    return Number(v).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/** Short scientific notation for small deviations. */
function sci(v, digits = 1) {
    if (v == null || !Number.isFinite(Number(v))) return '—';
    const x = Number(v);
    if (x === 0) return '0';
    return x.toExponential(digits);
}

function badge(text, colour) {
    return `<span style="display:inline-block;padding:2px 8px;border-radius:10px;background:${colour};color:#fff;font-size:11px;font-weight:600;white-space:nowrap;">${esc(text)}</span>`;
}

const QUANTITY = {
    R_ac: ['R ac', 'µΩ/m', 1e6, 4],
    Wd: ['Wd', 'W/m', 1, 4],
    T1: ['T1', 'K·m/W', 1, 5],
    T2: ['T2', 'K·m/W', 1, 5],
    T3: ['T3', 'K·m/W', 1, 5],
    T4_effective: ['T4 (effective)', 'K·m/W', 1, 5],
    lambda1: ['λ1', '', 1, 5],
    lambda2: ['λ2', '', 1, 5],
    theta_conductor: ['θ conductor', '°C', 1, 3]
};

/** Colour of a layer of the cross-section. */
function layerColour(layer, conductorMaterial) {
    const t = layer.type || 'thermal';
    if (t === 'thermal') {
        if (layer.insulation) return '#f3ecd2';
        const rho = Number(layer.rho);
        if (rho && rho <= 2.6) return '#3d3d3d';
        if (rho && rho >= 10) return '#c9d6e3';
        if (/sheath|serving|oversheath|coating/i.test(layer.name || '')) return '#1f2328';
        return '#9aa5b1';
    }
    const m = String(layer.material || '');
    if (m === 'lead') return '#6b7280';
    if (m === 'copper' || t === 'wire_screen') return '#c47a3d';
    if (m === 'aluminium') return '#c0c4c8';
    if (/steel/.test(m) || t.startsWith('armour') || t === 'pipe') return '#5b6770';
    return conductorMaterial === 'aluminium' ? '#c0c4c8' : '#b87333';
}

export class CableAmpacityResultsDialog {
    constructor(results, editorUi, mode) {
        this.raw = results || {};
        this.ui = editorUi || window.App?.main?.editor?.editorUi;
        this.mode = mode || (this.raw.cases ? 'tb880_verification' : (this.raw.verification ? 'tb880_case' : 'rate'));
        this.result = this.mode === 'tb880_case' ? (this.raw.result || {}) : this.raw;
        this.study = this.raw.study || null;
    }

    show() {
        const overlay = document.createElement('div');
        overlay.className = 'cable-ampacity-results-overlay';
        overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.55);z-index:10000;display:flex;align-items:center;justify-content:center;padding:16px;';
        const box = document.createElement('div');
        box.style.cssText = "background:#fff;border-radius:10px;box-shadow:0 8px 32px rgba(0,0,0,0.28);max-width:1100px;width:100%;max-height:94vh;display:flex;flex-direction:column;overflow:hidden;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;color:#212529;";

        const header = document.createElement('div');
        header.style.cssText = 'padding:16px 24px;border-bottom:1px solid #e9ecef;display:flex;align-items:center;justify-content:space-between;flex-shrink:0;';
        const h = document.createElement('h2');
        h.textContent = this.mode === 'tb880_verification'
            ? 'Cable Current Rating: verification against CIGRE TB 880'
            : 'Cable Current Rating (IEC 60287)';
        h.style.cssText = 'margin:0;font-size:18px;font-weight:700;';
        const close = document.createElement('button');
        close.textContent = '×';
        close.title = 'Close';
        close.style.cssText = 'border:none;background:transparent;font-size:24px;line-height:1;cursor:pointer;color:#6c757d;padding:0 4px;';
        const closeAll = () => overlay.remove();
        close.onclick = closeAll;
        header.appendChild(h);
        header.appendChild(close);
        box.appendChild(header);

        const body = document.createElement('div');
        body.style.cssText = 'flex:1;overflow-y:auto;padding:18px 24px;font-size:13px;';
        body.innerHTML = this.mode === 'tb880_verification' ? this._verificationHtml() : this._ratingHtml();
        box.appendChild(body);

        const footer = document.createElement('div');
        footer.style.cssText = 'padding:12px 24px;border-top:1px solid #e9ecef;display:flex;justify-content:flex-end;gap:8px;flex-shrink:0;background:#fafbfc;';
        if (this.study && typeof globalThis.openCableAmpacityEditor === 'function') {
            const editBtn = this._button('Edit construction', '#0d6efd');
            editBtn.title = 'Change the cable, its layers or its installation and rate it again';
            editBtn.onclick = () => {
                closeAll();
                globalThis.openCableAmpacityEditor(this.ui, this.study);
            };
            footer.appendChild(editBtn);
        }
        if (this.study) {
            const saveBtn = this._button('Save to library', '#198754');
            saveBtn.title = 'Keep this cable and its installation in your cable library';
            saveBtn.onclick = () => this._saveToLibrary(saveBtn);
            footer.appendChild(saveBtn);
            const copyBtn = this._button('Copy model (JSON)', '#6c757d');
            copyBtn.onclick = () => this._copyStudy(copyBtn);
            footer.appendChild(copyBtn);
        }
        const csvBtn = this._button('Download CSV', '#6c757d');
        csvBtn.onclick = () => this._downloadCsv();
        const closeBtn = this._button('Close', '#007bff');
        closeBtn.onclick = closeAll;
        footer.appendChild(csvBtn);
        footer.appendChild(closeBtn);
        box.appendChild(footer);

        overlay.appendChild(box);
        attachBackdropCloseHandler(overlay, box, closeAll);
        document.body.appendChild(overlay);
    }

    async _saveToLibrary(btn) {
        const lib = currentCableLibrary();
        const where = lib.where === 'account' ? 'your account' : 'this browser (log in to keep it in your account)';
        const name = prompt(`Save the cable in the cable library of ${where} as`, this.study?.cable?.name || 'My cable');
        if (name === null) return;
        const label = btn.textContent;
        btn.disabled = true;
        btn.textContent = 'Saving…';
        try {
            let r = await lib.save(name, this.study);
            if (r.exists) {
                if (!confirm(`A cable named "${r.entry.name}" is already in the library. Replace it?`)) {
                    btn.disabled = false;
                    btn.textContent = label;
                    return;
                }
                r = await lib.save(name, this.study, { overwrite: true });
            }
            btn.textContent = 'Saved ✓';
            btn.title = `Saved as "${r.entry.name}" in ${lib.where === 'account' ? 'your account' : 'this browser'}`;
        } catch (e) {
            btn.disabled = false;
            btn.textContent = label;
            alert(e.message || String(e));
        }
    }

    // ------------------------------------------------------------------ building blocks
    _button(text, colour) {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = text;
        b.style.cssText = `padding:7px 14px;border:none;border-radius:6px;background:${colour};color:#fff;font-size:13px;font-weight:600;cursor:pointer;`;
        return b;
    }

    _section(title, subtitle) {
        return `<h3 style="margin:22px 0 4px;font-size:15px;font-weight:700;">${esc(title)}</h3>` +
            (subtitle ? `<div style="font-size:12px;color:#6c757d;margin-bottom:8px;line-height:1.5;">${subtitle}</div>` : '');
    }

    _table(head, rows, align) {
        const th = head.map((t, i) => `<th style="text-align:${(align && align[i]) || (i === 0 ? 'left' : 'right')};padding:6px 8px;border-bottom:2px solid #dee2e6;font-weight:600;color:#495057;white-space:nowrap;background:#f8f9fa;">${t}</th>`).join('');
        return '<div style="overflow-x:auto;border:1px solid #e9ecef;border-radius:8px;margin-bottom:8px;">' +
            `<table style="width:100%;border-collapse:collapse;font-size:12px;"><thead><tr>${th}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
    }

    _td(v, left = false, extra = '') {
        return `<td style="padding:5px 8px;border-bottom:1px solid #f1f3f5;text-align:${left ? 'left' : 'right'};${extra}">${v}</td>`;
    }

    _tile(label, value, sub, colour = '#212529') {
        return `<div style="flex:1 1 160px;border:1px solid #e9ecef;border-radius:8px;padding:10px 12px;">` +
            `<div style="font-size:11px;color:#6c757d;text-transform:uppercase;letter-spacing:0.03em;">${esc(label)}</div>` +
            `<div style="font-size:22px;font-weight:700;color:${colour};">${value}</div>` +
            (sub ? `<div style="font-size:11px;color:#6c757d;">${sub}</div>` : '') + '</div>';
    }

    // ------------------------------------------------------------------ one rating
    _ratingHtml() {
        const r = this.result;
        const cables = r.cables || [];
        const hot = cables.find((c) => c.label === r.hottest_cable) || cables[0] || {};
        let html = '';
        const v = this.mode === 'tb880_case' ? this.raw.verification : null;
        if (v) html += this._caseCheckHtml(v);

        html += '<div style="display:flex;flex-wrap:wrap;gap:10px;margin-bottom:12px;">' +
            this._tile(r.circuits > 1 ? 'Rating of each circuit' : 'Continuous rating', `${num(r.current_A, 1)} A`,
                `Rounded (TB 880 GP2): ${num(r.current_rounded_A, 0)} A` + (r.circuits > 1 ? '' : this._capacityText(r.capacity_MVA, r.capacity_MW)), '#0b5ed7') +
            (r.circuits > 1
                ? this._tile('Parallel circuits', `${num(r.current_per_phase_total_A, 0)} A`,
                    `${r.circuits} × ${num(r.current_A, 1)} A per phase${this._capacityText(r.capacity_MVA, r.capacity_MW)}; ` +
                    (r.group_factor ? `group factor ${num(r.group_factor, 2)} (entered) on ${num(r.current_single_circuit_A, 1)} A of one circuit alone`
                        : `axes ${num(r.circuit_spacing_mm, 0)} mm apart`), '#0b5ed7')
                : '') +
            this._tile('Limited by', esc(r.limited_by || ''), `Hottest: ${esc(r.hottest_cable || '')}`) +
            this._tile('Conductor temperature', `${num(hot.theta_conductor, 1)} °C`, `Maximum ${num(r.theta_max, 0)} °C, ambient ${num(r.theta_ambient, 0)} °C`) +
            this._tile('Losses of the hottest cable', `${num(hot.W_total_cable, 1)} W/m`, `Conductor ${num(hot.Wc, 1)}, dielectric ${num(hot.Wd, 2)}, screen ${num(hot.W_sheath, 1)}, armour ${num(hot.W_armour, 1)}`) +
            '</div>';
        (r.limits || []).length > 1 && (html += `<div style="font-size:12px;color:#495057;margin-bottom:8px;">${r.limits.map((l) => `${esc(l.criterion)}: ${num(l.current_A, 1)} A`).join(' · ')}</div>`);

        const drawings = this._crossSectionSvg() + this._layoutSvg();
        if (drawings) html += `<div style="display:flex;flex-wrap:wrap;gap:16px;align-items:flex-start;margin:8px 0;">${drawings}</div>`;

        html += this._section('Cables', r.group_factor
            ? `One circuit alone at its own rating (${num(r.current_single_circuit_A, 1)} A). The group reduction factor you entered (${num(r.group_factor, 2)}) gives the rating of each circuit of the group; the temperatures below are those of the circuit alone.`
            : 'Every cable at the rated current. T4 is the effective external thermal resistance (temperature rise of the surface over all losses of the cable), mutual heating included.');
        html += this._table(
            ['Cable', 'θ conductor [°C]', 'θ surface [°C]', 'R ac [µΩ/m]', 'ys', 'yp', 'Wc [W/m]', 'Wd [W/m]', 'λ1', 'λ2', 'T1', 'T2', 'T3', 'T4 eff.', 'Δθ insulation [K]'],
            cables.map((c) => '<tr>' + [
                this._td(esc(c.label) + (c.label === r.hottest_cable ? ' ' + badge('hottest', '#b45309') : ''), true),
                this._td(num(c.theta_conductor, 2)), this._td(num(c.theta_surface, 2)), this._td(num((c.R_ac || 0) * 1e6, 3)),
                this._td(num(c.ys, 4)), this._td(num(c.yp, 4)), this._td(num(c.Wc, 2)), this._td(num(c.Wd, 3)),
                this._td(num(c.lambda1, 4)), this._td(num(c.lambda2, 4)), this._td(num(c.T1, 4)), this._td(num(c.T2, 4)),
                this._td(num(c.T3, 4)), this._td(num(c.T4_effective, 4)), this._td(num(c.delta_theta_insulation, 2))
            ].join('') + '</tr>')
        );

        html += this._section(`Layers of the hottest cable (${esc(hot.label || 'cable')})`, 'Thermal resistance of each thermal layer [K·m/W], temperature and loss factor of each metallic layer.');
        html += this._table(['Layer', 'Kind', 'T [K·m/W]', 'Temperature [°C]', 'Loss factor λ', 'Loss [W/m]'],
            (hot.layers || []).map((l) => '<tr>' + [
                this._td(esc(l.name || l.type), true), this._td(esc(l.type === 'thermal' ? `thermal (${l.per_core ? 'per core' : 'common'})` : `${l.type}, ${l.role}`), true),
                this._td(l.type === 'thermal' ? num(l.T, 5) : ''), this._td(l.type === 'thermal' ? '' : num(l.temperature, 2)),
                this._td(l.type === 'thermal' ? '' : num(l.lambda, 5)), this._td(l.type === 'thermal' ? '' : num(l.loss_W_per_m, 2))
            ].join('') + '</tr>'), ['left', 'left']);

        const notes = [...(r.auto_factors || []).map((a) => `Applied: ${a}.`), ...(r.notes || [])];
        if (r.wire_screen_cover != null) notes.push(`Wire screen cover ${num(r.wire_screen_cover * 100, 1)} %.`);
        notes.push('Standards: IEC 60287-1-1:2006+A1:2014, IEC 60287-2-1:2015 and the guidance points (GP) of CIGRE TB 880 (2022). Continuous (100 % load factor) rating unless the model gives a load factor.');
        html += `<div style="font-size:12px;color:#6c757d;line-height:1.55;margin-top:10px;">${notes.map((n) => `<div>• ${esc(n)}</div>`).join('')}</div>`;
        return html;
    }

    _capacityText(mva, mw) {
        if (Number.isFinite(Number(mva))) return ` · ${num(mva, 1)} MVA`;
        if (Number.isFinite(Number(mw))) return ` · ${num(mw, 1)} MW`;
        return '';
    }

    _caseCheckHtml(v) {
        const ok = Math.abs(v.rel_deviation) <= 1e-5 && (v.checks || []).every((c) => Math.abs(c.rel_deviation) <= 1e-4);
        let html = `<div style="padding:10px 14px;margin-bottom:12px;border-radius:8px;border:1px solid ${ok ? '#badbcc' : '#f5c2c7'};background:${ok ? '#e8f5ee' : '#fdecec'};">` +
            `<div style="font-weight:700;margin-bottom:4px;">${badge(ok ? 'Matches the brochure' : 'Differs from the brochure', ok ? GREEN : RED)} ` +
            `TB 880 ${esc(v.id)}: ${esc(v.title)}</div>` +
            `<div style="font-size:12px;">${esc(v.cable)} (${esc(v.reference)}). Brochure ${num(v.current_brochure_A, 4)} A, Electrisim ${num(v.current_electrisim_A, 4)} A, ` +
            `deviation ${sci(v.deviation_A, 2)} A (${sci(v.rel_deviation, 1)}).</div></div>`;
        if ((v.checks || []).length) {
            html += this._table(['Quantity (hottest cable)', 'Brochure', 'Electrisim', 'Relative deviation'],
                v.checks.map((c) => {
                    const q = QUANTITY[c.quantity] || [c.quantity, '', 1, 5];
                    const unit = q[1] ? ` [${q[1]}]` : '';
                    return '<tr>' + this._td(esc(q[0] + unit), true) + this._td(num(c.brochure * q[2], q[3] + 2)) +
                        this._td(num(c.electrisim * q[2], q[3] + 2)) + this._td(sci(c.rel_deviation, 1), false,
                            Math.abs(c.rel_deviation) > 1e-4 ? `color:${RED};font-weight:600;` : '') + '</tr>';
                }));
        }
        return html;
    }

    /** Cross-section of a single-core cable, to scale, from the layers of the model. */
    _crossSectionSvg() {
        const cab = this.study?.cable;
        if (!cab || Number(cab.cores || 1) !== 1 || !Array.isArray(cab.layers)) return '';
        const rings = [];
        const dc = Number(cab.conductor?.d_mm) || 0;
        cab.layers.forEach((l) => { if (Number(l.d_out) > 0) rings.push({ d: Number(l.d_out), colour: layerColour(l, cab.conductor?.material), name: l.name || l.type }); });
        if (!rings.length || !dc) return '';
        const D = Math.max(...rings.map((r) => r.d));
        const size = 220;
        const k = (size - 10) / D;
        const c = size / 2;
        let svg = `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="Cable cross-section">`;
        rings.slice().sort((a, b) => b.d - a.d).forEach((r) => {
            svg += `<circle cx="${c}" cy="${c}" r="${(r.d * k / 2).toFixed(2)}" fill="${r.colour}" stroke="#ffffff" stroke-width="0.4"><title>${esc(r.name)}: Ø ${num(r.d, 1)} mm</title></circle>`;
        });
        svg += `<circle cx="${c}" cy="${c}" r="${(dc * k / 2).toFixed(2)}" fill="${cab.conductor?.material === 'aluminium' ? '#c0c4c8' : '#b87333'}"><title>Conductor Ø ${num(dc, 1)} mm</title></circle>`;
        svg += '</svg>';
        return `<div style="text-align:center;font-size:11px;color:#6c757d;">${svg}<div>${esc(cab.name || 'Cable')}, Ø ${num(D, 1)} mm</div></div>`;
    }

    /** Positions of the cables of the circuit. */
    _layoutSvg() {
        const cables = this.result.cables || [];
        if (cables.length < 2) return '';
        const De = Number(this.result.De_mm) / 1000 || 0.05;
        const xs = cables.map((c) => c.x_m);
        const ys = cables.map((c) => c.y_m);
        // extents of the cables themselves (centres ± De/2), so touching cables are not clipped
        const xspan = Math.max(...xs) - Math.min(...xs) + De;
        const yspan = Math.max(...ys) - Math.min(...ys) + De;
        // one scale for both axes, so a trench keeps its shape and a landfall (bores metres apart) its width
        const W = 380;
        const side = 30;
        const top = 10;
        const bottom = 22;
        const k = Math.min((W - 2 * side) / xspan, 110 / yspan);
        const H = Math.max(70, yspan * k + top + bottom);
        const cx = (Math.max(...xs) + Math.min(...xs)) / 2;
        const ymax = Math.max(...ys);
        const X = (x) => W / 2 + (x - cx) * k;
        const Y = (y) => top + (H - top - bottom - yspan * k) / 2 + (ymax + De / 2 - y) * k;
        const rr = Math.max(3, De * k / 2);
        let minPx = Infinity;
        cables.forEach((p, i) => cables.slice(i + 1).forEach((q) => {
            minPx = Math.min(minPx, Math.hypot(X(p.x_m) - X(q.x_m), Y(p.y_m) - Y(q.y_m)));
        }));
        const labels = minPx > 2 * rr + 40;
        const hot = this.result.hottest_cable;
        let svg = `<svg width="${W}" height="${H.toFixed(0)}" viewBox="0 0 ${W} ${H.toFixed(0)}" role="img" aria-label="Cable positions">`;
        cables.forEach((c) => {
            svg += `<circle cx="${X(c.x_m).toFixed(1)}" cy="${Y(c.y_m).toFixed(1)}" r="${rr.toFixed(1)}" fill="${c.label === hot ? '#e8590c' : '#495057'}"><title>${esc(c.label)}: ${num(c.theta_conductor, 1)} °C</title></circle>`;
            if (labels) svg += `<text x="${X(c.x_m).toFixed(1)}" y="${(Y(c.y_m) + rr + 12).toFixed(1)}" font-size="10" text-anchor="middle" fill="#495057">${num(c.theta_conductor, 1)} °C</text>`;
        });
        svg += '</svg>';
        const depth = -Math.max(...ys);
        const width = Math.max(...xs) - Math.min(...xs);
        return `<div style="text-align:center;font-size:11px;color:#6c757d;">${svg}<div>${esc(cables.length)} cables over ${num(width, width < 2 ? 2 : 1)} m, ` +
            `${labels ? 'conductor temperatures' : 'hottest in orange'}${depth > 0 ? `, ${num(depth, 2)} m deep (shallowest)` : ''}</div></div>`;
    }

    // ------------------------------------------------------------------ all TB 880 examples
    _verificationHtml() {
        const v = this.raw;
        const all = v.n_pass === v.n_cases;
        let html = `<div style="padding:12px 16px;margin-bottom:12px;border-radius:8px;border:1px solid ${all ? '#badbcc' : '#f5c2c7'};background:${all ? '#e8f5ee' : '#fdecec'};">` +
            `<div style="font-size:16px;font-weight:700;">${badge(all ? 'Verified' : 'Deviations found', all ? GREEN : RED)} ${v.n_pass} of ${v.n_cases} worked examples reproduced</div>` +
            `<div style="font-size:12px;margin-top:4px;">${esc(v.standard)}. A case passes when the rating is within ${sci(v.tolerance_rel, 0)} of the brochure ` +
            `and every intermediate value printed in the brochure (R, Wd, T1 to T4, λ1, λ2) within 1e-4. Largest deviation of a rating: ${sci(v.max_abs_deviation_A, 1)} A.</div></div>`;
        html += this._table(['Case', 'Description', 'Brochure [A]', 'Electrisim [A]', 'Deviation [A]', 'Relative', 'Intermediate values', 'Limited by', ''],
            (v.cases || []).map((c) => {
                const worst = Math.max(0, ...(c.checks || []).map((k) => Math.abs(k.rel_deviation)));
                return '<tr>' + [
                    this._td(`<strong>${esc(c.id)}</strong>`, true),
                    this._td(`${esc(c.title)}<div style="color:#6c757d;font-size:11px;">${esc(c.cable)} · ${esc(c.reference)}</div>`, true),
                    this._td(num(c.current_brochure_A, 4)), this._td(num(c.current_electrisim_A, 4)),
                    this._td(sci(c.deviation_A, 2)), this._td(sci(c.rel_deviation, 1)),
                    this._td((c.checks || []).length ? `${c.checks.length} checked, worst ${sci(worst, 1)}` : '—'),
                    this._td(esc(c.limited_by), true),
                    this._td(badge(c.pass ? 'Pass' : 'Fail', c.pass ? GREEN : RED))
                ].join('') + '</tr>';
            }), ['left', 'left', 'right', 'right', 'right', 'right', 'right', 'left', 'center']);
        html += '<div style="font-size:12px;color:#6c757d;line-height:1.55;margin-top:10px;">' +
            '<div>• Choose "A CIGRE TB 880 worked example" in the study settings to see every value of one case next to the brochure.</div>' +
            '<div>• Where the brochure is not consistent, the value it uses in its final result is followed: case 3 is buried at 47 in (1193.8 mm), ' +
            'case 9 uses the exact T4 of the pipe in the ground, case 6 lumps the screen and sheath losses as the brochure does.</div></div>';
        return html;
    }

    // ------------------------------------------------------------------ export
    _fileStem() {
        return 'electrisim_cable_ampacity_' + new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5);
    }

    async _copyStudy(btn) {
        const text = JSON.stringify(this.study, null, 2);
        try {
            await navigator.clipboard.writeText(text);
            const old = btn.textContent;
            btn.textContent = 'Copied';
            setTimeout(() => { btn.textContent = old; }, 1500);
        } catch (e) {
            const blob = new Blob([text], { type: 'application/json' });
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = this._fileStem() + '_model.json';
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 1000);
        }
    }

    _downloadCsv() {
        const q = (v) => {
            const s = v == null ? '' : String(v);
            return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
        };
        const lines = [];
        if (this.mode === 'tb880_verification') {
            const v = this.raw;
            lines.push(['Cable current rating: verification against CIGRE TB 880', `${v.n_pass}/${v.n_cases} pass`].map(q).join(','));
            lines.push(['Case', 'Title', 'Reference', 'Cable', 'Brochure [A]', 'Electrisim [A]', 'Deviation [A]', 'Relative deviation', 'Limited by', 'Pass'].join(','));
            (v.cases || []).forEach((c) => lines.push([c.id, c.title, c.reference, c.cable, c.current_brochure_A, c.current_electrisim_A, c.deviation_A, c.rel_deviation, c.limited_by, c.pass].map(q).join(',')));
            lines.push('');
            lines.push(['Case', 'Quantity', 'Brochure', 'Electrisim', 'Relative deviation'].join(','));
            (v.cases || []).forEach((c) => (c.checks || []).forEach((k) => lines.push([c.id, k.quantity, k.brochure, k.electrisim, k.rel_deviation].map(q).join(','))));
        } else {
            const r = this.result;
            lines.push('Cable current rating (IEC 60287)');
            lines.push(['Rating [A]', r.current_A, 'Rounded [A]', r.current_rounded_A, 'Limited by', r.limited_by, 'Hottest cable', r.hottest_cable].map(q).join(','));
            lines.push(['Parallel circuits', r.circuits || 1, 'Distance between circuits [mm]', r.circuit_spacing_mm, 'Current per phase [A]', r.current_per_phase_total_A, 'Capacity [MVA]', r.capacity_MVA].map(q).join(','));
            const vv = this.raw.verification;
            if (vv) lines.push(['TB 880 case', vv.id, 'Brochure [A]', vv.current_brochure_A, 'Deviation [A]', vv.deviation_A].map(q).join(','));
            lines.push('');
            lines.push(['Cable', 'Circuit', 'x [m]', 'y [m]', 'theta conductor [degC]', 'theta surface [degC]', 'R ac [ohm/m]', 'ys', 'yp', 'Wc [W/m]', 'Wd [W/m]', 'lambda1', 'lambda2', 'T1', 'T2', 'T3', 'T4 effective', 'delta theta insulation [K]'].join(','));
            (r.cables || []).forEach((c) => lines.push([c.label, c.circuit, c.x_m, c.y_m, c.theta_conductor, c.theta_surface, c.R_ac, c.ys, c.yp, c.Wc, c.Wd, c.lambda1, c.lambda2, c.T1, c.T2, c.T3, c.T4_effective, c.delta_theta_insulation].map(q).join(',')));
            const hot = (r.cables || []).find((c) => c.label === r.hottest_cable);
            if (hot) {
                lines.push('');
                lines.push(['Layer', 'Type', 'T [K.m/W]', 'Temperature [degC]', 'Loss factor', 'Loss [W/m]'].join(','));
                (hot.layers || []).forEach((l) => lines.push([l.name, l.type, l.T, l.temperature, l.lambda, l.loss_W_per_m].map(q).join(',')));
            }
        }
        const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = this._fileStem() + '.csv';
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }
}

globalThis.CableAmpacityResultsDialog = CableAmpacityResultsDialog;
