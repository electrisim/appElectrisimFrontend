// arcFlashLabels.js - warning labels for the equipment, one per bus of an arc flash study, printed four to a page
const escapeHtml = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const text = (v, digits, unit) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? `${Number(v).toFixed(digits)} ${unit}` : 'not calculated');

/** The page with all labels. It has no scripts, so names from the diagram stay plain text. */
export function arcFlashLabelsHtml(all, parameters, date = new Date()) {
    const buses = (all || []).filter((b) => Number(b.incident_energy_cal_cm2) > 0);
    const distance = parameters?.working_distance_mm;
    const day = date.toISOString().slice(0, 10);
    const label = (b) => {
        const energy = Number(b.incident_energy_cal_cm2), danger = String(b.ppe_category) === 'Dangerous' || energy >= 40;
        const rows = [['Incident energy', text(energy, 1, 'cal/cm²')], ['Working distance', distance ? `${distance} mm` : 'see the study'], ['Arc flash boundary', text(b.arc_flash_boundary_mm, 0, 'mm')],
            ['Protective clothing', danger ? 'none is enough: work only de-energised' : `PPE category ${b.ppe_category}, at least ${Math.ceil(energy)} cal/cm²`], ['Voltage', text(b.vn_kv, 2, 'kV')], ['Short-circuit current', text(b.ikss_ka, 2, 'kA')]];
        return `<div class="label"><div class="head ${danger ? 'danger' : 'warning'}">${danger ? 'DANGER' : 'WARNING'}</div><div class="sub">Arc flash and shock hazard</div><table>${rows.map(([k, v]) => `<tr><th>${escapeHtml(k)}</th><td>${escapeHtml(v)}</td></tr>`).join('')}</table><div class="foot"><b>${escapeHtml(b.name)}</b><span>${escapeHtml(b.method || 'IEEE 1584-2018')} · ${day}</span></div></div>`;
    };
    return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><title>Arc flash labels</title><style>
@page{size:A4;margin:10mm}body{margin:0;font-family:Arial,Helvetica,sans-serif;color:#000;-webkit-print-color-adjust:exact;print-color-adjust:exact}main{display:grid;grid-template-columns:1fr 1fr;gap:8mm}
.label{border:2px solid #000;border-radius:3mm;overflow:hidden;break-inside:avoid;height:118mm;display:flex;flex-direction:column}.head{font-size:26pt;font-weight:bold;text-align:center;padding:3mm}.warning{background:#f58220}.danger{background:#d50032;color:#fff}
.sub{text-align:center;font-weight:bold;font-size:13pt;padding:2.5mm;border-bottom:1px solid #000}table{width:100%;border-collapse:collapse;font-size:10.5pt;flex:1}th,td{text-align:left;padding:1.4mm 3mm;border-bottom:1px solid #ccc;vertical-align:middle}th{font-weight:normal;width:43%}td{font-weight:bold}.foot{display:flex;justify-content:space-between;gap:4mm;padding:2.5mm 3mm;font-size:9pt}
</style></head><body><main>${buses.map(label).join('')}</main></body></html>`;
}

export function printArcFlashLabels(buses, parameters) {
    const html = arcFlashLabelsHtml(buses, parameters);
    if (!html.includes('class="label"')) {
        alert('There is no bus with an incident energy to print a label for.');
        return;
    }
    const frame = document.createElement('iframe');
    frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
    frame.onload = () => {
        frame.contentWindow.focus();
        frame.contentWindow.print();
        setTimeout(() => frame.remove(), 60000);
    };
    frame.srcdoc = html;
    document.body.appendChild(frame);
}
