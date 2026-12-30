// studyReport.js - collects study results and diagram pictures for one printable report
import { attachBackdropCloseHandler } from './utils/dialogStyles.js?v=c6070de861';
import { formatNumber, studyChart } from './networkStudies/charts.js?v=a61de9ca01';

const items = [];
const ROWS = 200;
const escapeHtml = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function addStudyToReport(result) {
    items.push({ kind: 'study', title: result.title, time: new Date(), result: JSON.parse(JSON.stringify(result)), comment: '' });
    return items.length;
}

function pictureOf(graph) {
    const svg = graph.getSvg('#ffffff', 1, 10, false, null, true);
    // As a picture the drawing cannot run anything it may contain.
    return `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(new XMLSerializer().serializeToString(svg))))}`;
}

function studyHtml(r, chartHtml) {
    const parts = [];
    if (r.verdict) parts.push(`<p class="verdict ${escapeHtml(r.verdict.tone)}"><strong>${escapeHtml(r.verdict.text)}</strong>${r.verdict.detail ? `<br>${escapeHtml(r.verdict.detail)}` : ''}</p>`);
    if (r.tiles?.length) parts.push(`<div class="tiles">${r.tiles.map((t) => `<div><b>${escapeHtml(t.value)}</b><span>${escapeHtml(t.label)}</span></div>`).join('')}</div>`);
    (r.charts || []).forEach((c) => parts.push(`<figure><figcaption>${escapeHtml(c.title)}${c.note ? `<small>${escapeHtml(c.note)}</small>` : ''}</figcaption>${chartHtml(c)}</figure>`));
    (r.tables || []).filter((t) => t.rows.length).forEach((t) => {
        const numeric = (c) => t.rows.some((row) => typeof row[c.key] === 'number');
        const cell = (row, c) => { const v = row[c.key]; return `<td${numeric(c) ? ' class="n"' : ''}>${v === null || v === undefined || v === '' ? (numeric(c) ? '—' : '') : escapeHtml(typeof v === 'number' ? formatNumber(v, c.digits ?? undefined) : v)}</td>`; };
        parts.push(`<h3>${escapeHtml(t.title)}</h3><table><thead><tr>${t.columns.map((c) => `<th${numeric(c) ? ' class="n"' : ''}>${escapeHtml(c.label)}</th>`).join('')}</tr></thead><tbody>${t.rows.slice(0, ROWS).map((row) => `<tr${row._tone === 'bad' ? ' class="bad"' : ''}>${t.columns.map((c) => cell(row, c)).join('')}</tr>`).join('')}</tbody></table>`);
        if (t.rows.length > ROWS) parts.push(`<p class="note">The first ${ROWS} of ${t.rows.length} rows. The CSV download of the study has all of them.</p>`);
    });
    if (r.notes?.length) parts.push(`<ul class="note">${r.notes.map((n) => `<li>${escapeHtml(n)}</li>`).join('')}</ul>`);
    return parts.join('\n');
}

/** The whole report as one HTML page without scripts. */
export function reportHtml(entries, meta, chartHtml = (c) => studyChart(c).outerHTML) {
    const heading = (e, i) => `<h2 id="s${i + 1}">${i + 1}&ensp;${escapeHtml(e.title)}</h2>`;
    const body = entries.map((e, i) => `<section>${heading(e, i)}${e.comment ? `<p>${escapeHtml(e.comment).replace(/\n/g, '<br>')}</p>` : ''}${e.kind === 'picture' ? `<img src="${escapeHtml(e.source)}" alt="${escapeHtml(e.title)}">` : studyHtml(e.result, chartHtml)}</section>`).join('\n');
    return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:"><title>${escapeHtml(meta.title)}</title><style>
body{font:11pt/1.5 -apple-system,"Segoe UI",Roboto,sans-serif;color:#191919;max-width:1000px;margin:32px auto;padding:0 24px}h1{font-size:22pt;margin:0 0 4px}h2{font-size:15pt;margin:32px 0 10px;border-bottom:1px solid #d0d4d8;padding-bottom:4px}h3{font-size:11pt;margin:18px 0 6px}
table{border-collapse:collapse;width:100%;font-size:9pt}th,td{padding:4px 8px;border-bottom:1px solid #e6e8ea;text-align:left;vertical-align:top}th{background:#f6f7f8}.n{text-align:right;font-variant-numeric:tabular-nums}tr.bad{background:#fdf1f1}thead{display:table-header-group}tr{break-inside:avoid}
.verdict{border-left:4px solid #257de0;padding:8px 14px;background:#f6f9fd}.verdict.good{border-color:#008a17;background:#f1faf2}.verdict.bad{border-color:#dc3c3d;background:#fdf3f3}.tiles{display:flex;flex-wrap:wrap;gap:10px;margin:10px 0}.tiles div{border:1px solid #dfe3e6;border-radius:6px;padding:6px 12px}.tiles b{display:block;font-size:13pt}.tiles span,.note,small{font-size:9pt;color:#555}
figure{margin:14px 0;break-inside:avoid}figcaption{font-weight:600;margin-bottom:6px}small{display:block;font-weight:400}img,svg{max-width:100%;height:auto}.meta{color:#555;white-space:pre-line}ol{line-height:1.7}a{color:inherit}@page{margin:16mm}@media print{body{margin:0;padding:0;max-width:none}h2{break-after:avoid}}
</style></head><body><h1>${escapeHtml(meta.title)}</h1><p class="meta">${escapeHtml([meta.project, meta.author, meta.date].filter(Boolean).join('\n'))}</p>${meta.summary ? `<p>${escapeHtml(meta.summary).replace(/\n/g, '<br>')}</p>` : ''}
<ol>${entries.map((e, i) => `<li><a href="#s${i + 1}">${escapeHtml(e.title)}</a></li>`).join('')}</ol>${body}</body></html>`;
}

function el(tag, style, text) {
    const node = document.createElement(tag);
    if (style) node.style.cssText = style;
    if (text != null) node.textContent = text;
    return node;
}

const meta = { title: 'Network Study', project: '', author: '', summary: '' };

export function openStudyReport(_editorUi, graph) {
    const overlay = el('div', 'position:fixed;inset:0;background:rgba(0,0,0,0.55);z-index:10000;display:flex;align-items:center;justify-content:center;padding:16px;');
    const box = el('div', 'background:#fff;border-radius:10px;box-shadow:0 8px 32px rgba(0,0,0,0.28);max-width:820px;width:100%;max-height:92vh;display:flex;flex-direction:column;overflow:hidden;font-family:-apple-system,Segoe UI,Roboto,sans-serif;color:#191919;');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'Study Report');
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    const close = () => { document.removeEventListener('keydown', onKey); overlay.remove(); };
    document.addEventListener('keydown', onKey);
    const INPUT = 'width:100%;box-sizing:border-box;border:1px solid #ced4da;border-radius:4px;padding:7px 9px;font:13px inherit;background:#fff;color:#191919;';
    const button = (text, onclick, primary) => {
        const b = el('button', `padding:7px 14px;border-radius:6px;font-size:13px;font-weight:600;cursor:pointer;border:1px solid ${primary ? '#0b5ed7' : '#ced4da'};background:${primary ? '#0b5ed7' : '#fff'};color:${primary ? '#fff' : '#191919'};`, text);
        b.type = 'button';
        b.onclick = onclick;
        return b;
    };
    const header = el('div', 'padding:16px 24px;border-bottom:1px solid #e9ecef;');
    header.append(el('h2', 'margin:0 0 4px;font-size:18px;', 'Study Report'), el('div', 'font-size:13px;color:#666;line-height:1.5;', 'Collects results in one document to print or save as PDF. Add results with "Add to the report" in a results window, and pictures of the diagram with its result boxes here. The list is kept until you close or reload the page.'));
    const body = el('div', 'flex:1;overflow-y:auto;padding:16px 24px;');
    const field = (key, label, rows) => {
        const wrap = el('label', 'display:block;font-size:13px;font-weight:600;color:#495057;margin-bottom:10px;', label);
        const input = el(rows ? 'textarea' : 'input', `${INPUT}margin-top:3px;font-weight:400;`);
        if (rows) input.rows = rows;
        input.value = meta[key];
        input.oninput = () => { meta[key] = input.value; };
        wrap.appendChild(input);
        return wrap;
    };
    const list = el('div');
    const draw = () => {
        list.replaceChildren(el('div', 'font-size:13px;font-weight:600;color:#495057;margin:6px 0;', `Contents (${items.length})`));
        if (!items.length) list.appendChild(el('div', 'font-size:13px;color:#666;padding:6px 0 12px;', 'Nothing collected yet.'));
        items.forEach((item, i) => {
            const row = el('div', 'border:1px solid #e3e6e9;border-radius:8px;padding:10px 12px;margin-bottom:8px;');
            const top = el('div', 'display:flex;gap:6px;align-items:center;margin-bottom:6px;');
            const title = el('input', `${INPUT}flex:1;`);
            title.value = item.title;
            title.setAttribute('aria-label', 'Heading');
            title.oninput = () => { item.title = title.value; };
            const move = (by) => { const [x] = items.splice(i, 1); items.splice(i + by, 0, x); draw(); };
            const up = button('↑', () => move(-1)), down = button('↓', () => move(1));
            up.disabled = i === 0;
            down.disabled = i === items.length - 1;
            up.setAttribute('aria-label', 'Move up');
            down.setAttribute('aria-label', 'Move down');
            top.append(title, up, down, button('Remove', () => { items.splice(i, 1); draw(); }));
            const comment = el('textarea', INPUT);
            comment.rows = 2;
            comment.placeholder = 'Your comment';
            comment.value = item.comment;
            comment.setAttribute('aria-label', 'Comment');
            comment.oninput = () => { item.comment = comment.value; };
            row.append(top, comment);
            list.appendChild(row);
        });
    };
    draw();
    body.append(field('title', 'Title'), field('project', 'Project'), field('author', 'Author'), field('summary', 'Summary', 3), list, button('Add the diagram as it looks now', () => {
        try {
            items.push({ kind: 'picture', title: 'Network diagram', time: new Date(), source: pictureOf(graph), comment: '' });
            draw();
        } catch (e) { alert(`The diagram could not be added: ${e.message || e}`); }
    }));
    const page = () => {
        if (!items.length) { alert('Add a result or the diagram first.'); return null; }
        return reportHtml(items, { ...meta, date: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) });
    };
    const footer = el('div', 'padding:12px 24px;border-top:1px solid #e9ecef;display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end;background:#fafbfc;');
    footer.append(button('Download HTML', () => {
        const html = page();
        if (!html) return;
        const url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
        const a = el('a');
        a.href = url;
        a.download = 'network-study-report.html';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }), button('Print or save as PDF', () => {
        const html = page();
        if (!html) return;
        const frame = el('iframe', 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;');
        frame.onload = () => {
            frame.contentWindow.focus();
            frame.contentWindow.print();
            setTimeout(() => frame.remove(), 60000);
        };
        frame.srcdoc = html;
        document.body.appendChild(frame);
    }, true), button('Close', close));
    box.append(header, body, footer);
    overlay.appendChild(box);
    attachBackdropCloseHandler(overlay, box, close);
    document.body.appendChild(overlay);
}

export const reportItems = items;
globalThis.openStudyReport = openStudyReport;
