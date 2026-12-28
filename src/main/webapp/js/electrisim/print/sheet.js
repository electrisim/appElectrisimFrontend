/**
 * A drawing sheet: where frame, title block, legend and diagram stand, in mm, and the frame as SVG. The frame with its
 * grid references is that of ISO 5457, the title block has the fields of ISO 7200. No DOM: tested in Node
 * (scripts/print-sheet.test.js); printWindow.js puts the diagram in.
 */

/** Width and height upright, in mm. */
export const PAPERS = {
    A4: [210, 297], A3: [297, 420], A2: [420, 594], A1: [594, 841], A0: [841, 1189], Letter: [215.9, 279.4], Tabloid: [279.4, 431.8]
};

const BORDER = 10; // from the edge of the sheet to the frame
const FILING = 20; // the same on the left, where it is filed
const PLAIN = 8; // the margin of a sheet without a frame
const BLOCK = { w: 180, h: 26 };
const GAP = 4;
const LARGEST = 0.36; // mm for a pixel: a small network is not blown up to fill the sheet
const LEGEND = { size: 2.5, line: 4.4, swatch: 7 };

/** About as wide as a text is in Helvetica, in the unit of its size. */
export const textWidth = (text, size) => [...String(text)].reduce((sum, c) => sum + (/[A-Z@%mwMW]/.test(c) ? 0.72 : /[ilj.,:;|'! ]/.test(c) ? 0.28 : 0.54), 0) * size;

const entryWidth = ({ label }) => LEGEND.swatch + 1.5 + textWidth(label, LEGEND.size);

/** The entries of a legend one after the other, in as many lines as they need. */
function flow(legend, width) {
    if (!legend || !legend.rows.length) return { items: [], height: 0 };
    const items = [{ text: legend.title, bold: true, x: 0, line: 0 }];
    let [x, line] = [textWidth(legend.title, LEGEND.size) * 1.08 + 4, 0];
    legend.rows.forEach((row) => {
        const { colour, label } = row;
        const w = entryWidth(row);
        if (x > 0 && x + w > width) [x, line] = [0, line + 1];
        items.push({ text: label, colour, x, line });
        x += w + 5;
    });
    return { items, height: (line + 1) * LEGEND.line };
}

function place({ paper, landscape, frame, legend, content, across, down }) {
    const [short, long] = PAPERS[paper];
    const [w, h] = landscape ? [long, short] : [short, long];
    const margin = frame ? BORDER : PLAIN;
    const left = frame ? FILING : PLAIN;
    const inner = { x: left, y: margin, w: w - left - margin, h: h - 2 * margin };
    const pad = frame ? GAP : 0;
    // The legend stands left of the title block when there is room, else above it.
    const beside = frame && inner.w - BLOCK.w - 2 * pad >= Math.max(40, ...(legend ? legend.rows.map(entryWidth) : []));
    const room = inner.w - 2 * pad - (beside ? BLOCK.w : 0);
    const key = flow(legend, room);
    const under = frame ? BLOCK.h + (beside ? Math.max(0, key.height + 2 * pad - BLOCK.h) : key.height + (key.height ? pad : 0)) : key.height + (key.height ? GAP : 0);
    const area = { x: inner.x + pad, y: inner.y + pad, w: inner.w - 2 * pad, h: inner.h - 2 * pad - under };
    const bottom = inner.y + inner.h;
    const legendY = beside ? bottom - pad - key.height : bottom - (frame ? BLOCK.h : 0) - key.height;
    const scale = Math.min(LARGEST, area.w * across / Math.max(1, content.width), area.h * down / Math.max(1, content.height));
    return { paper, landscape, w, h, frame, inner, area, scale, across, down, legend: { ...key, x: inner.x + pad, y: legendY }, block: frame ? { x: inner.x + inner.w - BLOCK.w, y: bottom - BLOCK.h, ...BLOCK } : null };
}

/**
 * @param {object} wanted
 *   paper: a key of PAPERS; orientation: 'auto', 'portrait' or 'landscape'; frame: with frame and title block;
 *   legend: { title, rows: [{ colour, label }] } or null; content: { width, height } of the diagram in px;
 *   across, down: over how many sheets it is spread
 * @returns the places of everything in mm; scale: mm for a pixel of the diagram
 */
export function layoutOf({ orientation = 'auto', across = 1, down = 1, ...wanted }) {
    const at = (landscape) => place({ ...wanted, across, down, landscape });
    if (orientation !== 'auto') return at(orientation === 'landscape');
    const [upright, lying] = [at(false), at(true)];
    return upright.scale > lying.scale * 1.02 ? upright : lying;
}

/** The part of the diagram on each sheet: [{ view: { x, y, w, h } in px, at: { x, y, w, h } in mm }], by rows. */
export function tilesOf({ area, scale, across, down }, { width, height }) {
    if (across * down === 1) {
        const [w, h] = [width * scale, height * scale];
        return [{ view: { x: 0, y: 0, w: width, h: height }, at: { x: area.x + (area.w - w) / 2, y: area.y + (area.h - h) / 2, w, h } }];
    }
    const [tw, th] = [area.w / scale, area.h / scale];
    const [x0, y0] = [(width - tw * across) / 2, (height - th * down) / 2];
    return Array.from({ length: across * down }, (_, i) => ({ view: { x: x0 + (i % across) * tw, y: y0 + Math.floor(i / across) * th, w: tw, h: th }, at: area }));
}

/** Lines keep a width that can be seen on paper (ISO 128), however much the diagram is made smaller; busbars stay wider than wires. */
export const lineWidth = (px, scale) => Math.max(px, (px >= 2.5 ? 0.3 : 0.15) / scale);

/** The smallest paper on which texts are at least so high; the largest one when none is enough. */
export function paperFor(wanted, textPx, mm) {
    const series = /^(?:Letter|Tabloid)$/.test(wanted.paper) ? ['Letter', 'Tabloid'] : ['A4', 'A3', 'A2', 'A1', 'A0'];
    return series.find((paper) => layoutOf({ ...wanted, paper }).scale * textPx >= mm) || series[series.length - 1];
}

const escape = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const mm = (v) => Number(v.toFixed(3));
const line = (x1, y1, x2, y2, width) => `<path d="M${mm(x1)} ${mm(y1)}L${mm(x2)} ${mm(y2)}" stroke-width="${width}"/>`;
const rect = ({ x, y, w, h }, width) => `<rect x="${mm(x)}" y="${mm(y)}" width="${mm(w)}" height="${mm(h)}" stroke-width="${width}"/>`;

function text(value, x, y, size, { bold, anchor, room } = {}) {
    const shown = room ? Math.min(size, size * room / Math.max(room, textWidth(value, size) * (bold ? 1.08 : 1))) : size;
    return value ? `<text x="${mm(x)}" y="${mm(y)}" font-size="${mm(shown)}"${bold ? ' font-weight="700"' : ''}${anchor ? ` text-anchor="${anchor}"` : ''}>${escape(value)}</text>` : '';
}

/** The fields of grid references along a side: 50 mm each from its middle, an even number; those at the corners take the rest. */
export function fieldsAlong(length) {
    const count = 2 * Math.round(length / 100);
    return Array.from({ length: count - 1 }, (_, i) => length / 2 + (i + 1 - count / 2) * 50);
}

/** Frame and grid references of ISO 5457; sheets of A4 are too small for the latter. */
function frameSvg({ paper, w, h, inner }) {
    const lines = [rect(inner, 0.7)];
    const texts = [];
    if (paper !== 'A4' && paper !== 'Letter') {
        const outer = { x: inner.x - 5, y: inner.y - 5, w: inner.w + 10, h: inner.h + 10 };
        lines.push(rect(outer, 0.35));
        const [right, bottom] = [inner.x + inner.w, inner.y + inner.h];
        const between = (cuts, from, to) => [from, ...cuts, to].slice(1).map((end, i, all) => ((i ? all[i - 1] : from) + end) / 2);
        const [columns, rows] = [fieldsAlong(w).filter((x) => x > inner.x + 5 && x < right - 5), fieldsAlong(h).filter((y) => y > inner.y + 5 && y < bottom - 5)];
        columns.forEach((x) => lines.push(line(x, outer.y, x, inner.y, 0.35), line(x, bottom, x, bottom + 5, 0.35)));
        rows.forEach((y) => lines.push(line(outer.x, y, inner.x, y, 0.35), line(right, y, right + 5, y, 0.35)));
        between(columns, inner.x, right).forEach((x, i) => texts.push(...[inner.y - 1.3, bottom + 3.7].map((y) => text(String(i + 1), x, y, 3, { anchor: 'middle' }))));
        between(rows, inner.y, bottom).forEach((y, i) => texts.push(...[inner.x - 2.5, right + 2.5].map((x) => text('ABCDEFGHJKLMNPQRSTUVWXYZ'[i], x, y + 1.1, 3, { anchor: 'middle' }))));
    }
    return `<g fill="none" stroke="#000">${lines.join('')}</g>${texts.join('')}`;
}

/** The title block: caption and text of each field. */
function blockSvg({ paper, block: { x, y } }, { company, title, subtitle, number, drawn, approved, project, date, sheet }) {
    const cells = [
        [0, 0, 48, 16, '', ''], [48, 0, 92, 16, 'Title', ''], [140, 0, 40, 16, 'Drawing no.', number, 3.5],
        [0, 16, 26, 10, 'Drawn by', drawn, 2.8], [26, 16, 26, 10, 'Approved by', approved, 2.8], [52, 16, 62, 10, 'Project', project, 2.8],
        [114, 16, 14, 10, 'Size', paper, 2.8], [128, 16, 30, 10, 'Date', date, 2.8], [158, 16, 22, 10, 'Sheet', sheet, 2.8]
    ];
    const lines = [rect({ x, y, w: BLOCK.w, h: BLOCK.h }, 0.7), ...cells.map(([cx, cy, w, h]) => rect({ x: x + cx, y: y + cy, w, h }, 0.25))];
    const texts = cells.map(([cx, cy, w, h, caption, value, size]) => (caption ? `<g fill="#555">${text(caption, x + cx + 1.2, y + cy + 2.8, 1.9)}</g>` : '') + text(value, x + cx + 1.2, y + cy + h - 2.4, size || 3, { room: w - 2.4 }));
    texts.push(text(company || 'Electrisim', x + 2, y + (company ? 9.6 : 7.8), 4.6, { bold: true, room: 44 }), company ? '' : `<g fill="#555">${text('app.electrisim.com', x + 2, y + 12, 2.4)}</g>`);
    texts.push(text(title, x + 49.2, y + 9, 4.4, { bold: true, room: 89.6 }), text(subtitle, x + 49.2, y + 13.6, 2.8, { room: 89.6 }));
    return `<g fill="none" stroke="#000">${lines.join('')}</g>${texts.join('')}`;
}

function legendSvg({ x, y, items }) {
    return items.map((item) => {
        const base = y + item.line * LEGEND.line + 3.1;
        const swatch = item.colour ? `<path d="M${mm(x + item.x)} ${mm(base - 0.9)}h${LEGEND.swatch}" stroke="${escape(item.colour)}" stroke-width="0.9"/>` : '';
        return swatch + text(item.text, x + item.x + (item.colour ? LEGEND.swatch + 1.5 : 0), base, LEGEND.size, { bold: item.bold });
    }).join('');
}

/**
 * A sheet as SVG text, in mm. The diagram goes into the empty svg element with the class "drawing".
 * @param layout from layoutOf; tile from tilesOf; block: the texts of the title block
 */
export function sheetSvg(layout, tile, block) {
    const { view, at } = tile;
    return `<svg xmlns="http://www.w3.org/2000/svg" class="sheet" width="${layout.w}mm" height="${layout.h}mm" viewBox="0 0 ${layout.w} ${layout.h}" font-family="Helvetica, Arial, sans-serif" fill="#000">`
        + `<rect width="${layout.w}" height="${layout.h}" fill="#fff"/>`
        + (layout.frame ? frameSvg(layout) + blockSvg(layout, block) : '') + legendSvg(layout.legend)
        + `<svg class="drawing" x="${mm(at.x)}" y="${mm(at.y)}" width="${mm(at.w)}" height="${mm(at.h)}" viewBox="${[view.x, view.y, view.w, view.h].map(mm).join(' ')}" overflow="hidden"></svg></svg>`;
}
