/**
 * Technical drawings in millimetres: lines, circles, paths and Helvetica text on a sheet, written as SVG or as a vector PDF.
 * No DOM access and no library; checked by scripts/owf-single-line.test.js.
 */

// widths of the characters 32 to 126 in thousandths of the font size (Adobe metrics of Helvetica; Arial has the same)
const REGULAR = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015,
    667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333,
    556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
const BOLD = [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975,
    722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333,
    556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584];
const OTHER = { '²': 333, '³': 333, '°': 400, '±': 584, '×': 584, '·': 278, '–': 556, '−': 584, 'µ': 556, 'ł': 222, 'Ł': 556 };

/** Width of a text in units of its size. */
export function textWidth(text, size, bold = false) {
    const table = bold ? BOLD : REGULAR;
    let w = 0;
    for (const ch of String(text)) {
        const base = ch.normalize('NFD')[0];
        w += OTHER[ch] ?? table[base.charCodeAt(0) - 32] ?? 600;
    }
    return w * size / 1000;
}

/** One sheet. Every primitive is kept as data: { kind, ... } in the order of drawing. */
export class Sheet {
    constructor(width, height, title = '') {
        Object.assign(this, { width, height, title, items: [] });
        this.matrix = [1, 0, 0, 1, 0, 0];
    }

    /** Draws with the origin at (x, y), scaled by k. */
    within(x, y, k, draw) {
        const old = this.matrix;
        const [a, , , , e, f] = old;
        this.matrix = [a * k, 0, 0, a * k, e + a * x, f + a * y];
        this.scale = this.matrix[0];
        draw();
        this.matrix = old;
        this.scale = old[0];
    }

    _p([x, y]) {
        const [a, , , , e, f] = this.matrix;
        return [a * x + e, a * y + f];
    }

    /** commands: ['M', x, y], ['L', x, y], ['C', x1, y1, x2, y2, x, y], ['Z']. style: { width, stroke, fill, dash } */
    path(commands, style = {}) {
        const k = this.matrix[0];
        const d = commands.map(([c, ...v]) => {
            const out = [c];
            for (let i = 0; i < v.length; i += 2) out.push(...this._p([v[i], v[i + 1]]));
            return out;
        });
        this.items.push({ kind: 'path', d, stroke: '#000000', ...style, width: (style.width ?? 0.25) * k, dash: style.dash?.map((v) => v * k) });
        return this;
    }

    line(x1, y1, x2, y2, style) {
        return this.path([['M', x1, y1], ['L', x2, y2]], style);
    }

    poly(points, style, closed = false) {
        return this.path([...points.map((p, i) => [i ? 'L' : 'M', ...p]), ...(closed ? [['Z']] : [])], style);
    }

    rect(x, y, w, h, style) {
        return this.poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], style, true);
    }

    /** Arc of a circle, angles in degrees, clockwise on the sheet from the right. */
    arc(cx, cy, r, from, to, style) {
        const n = Math.max(1, Math.ceil(Math.abs(to - from) / 90));
        const step = (to - from) / n * Math.PI / 180;
        const h = 4 / 3 * Math.tan(step / 4) * r;
        const commands = [];
        for (let i = 0; i <= n; i++) {
            const t = from * Math.PI / 180 + i * step;
            const [c, s] = [Math.cos(t), Math.sin(t)];
            if (!i) commands.push(['M', cx + r * c, cy + r * s]);
            else {
                const p = t - step;
                const [c0, s0] = [Math.cos(p), Math.sin(p)];
                commands.push(['C', cx + r * c0 - h * s0, cy + r * s0 + h * c0, cx + r * c + h * s, cy + r * s - h * c, cx + r * c, cy + r * s]);
            }
        }
        if (Math.abs(to - from) >= 360) commands.push(['Z']);
        return this.path(commands, style);
    }

    circle(cx, cy, r, style) {
        return this.arc(cx, cy, r, 0, 360, style);
    }

    /** align: left, center or right of (x, y), which lies on the baseline; angle: 0 or -90 (reads upwards). */
    text(x, y, text, { size = 2.5, bold = false, align = 'left', angle = 0, color = '#000000' } = {}) {
        if (text === null || text === undefined || text === '') return this;
        const [px, py] = this._p([x, y]);
        this.items.push({ kind: 'text', x: px, y: py, text: String(text), size: size * this.matrix[0], bold, align, angle, color });
        return this;
    }

    /** Lines of text below each other; returns the next baseline. */
    lines(x, y, rows, { size = 2.5, leading = 1.28, ...style } = {}) {
        rows.filter(Boolean).forEach((row) => {
            const [text, own] = Array.isArray(row) ? row : [row, {}];
            this.text(x, y, text, { size, ...style, ...own });
            y += size * leading;
        });
        return y;
    }
}

/** Boxes [x, y, w, h] of the texts of a sheet, to look for collisions. */
export function textBoxes(sheet) {
    return sheet.items.filter((i) => i.kind === 'text').map((t) => {
        const w = textWidth(t.text, t.size, t.bold);
        const shift = { left: 0, center: w / 2, right: w }[t.align];
        const box = t.angle ? [t.x - 0.72 * t.size, t.y - w + shift, 0.9 * t.size, w] : [t.x - shift, t.y - 0.72 * t.size, w, 0.9 * t.size];
        return { text: t.text, box };
    });
}

const n = (v) => String(Number(v.toFixed(3)));
const xml = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function sheetToSvg(sheet) {
    const body = sheet.items.map((i) => {
        if (i.kind === 'text') {
            const anchor = { left: 'start', center: 'middle', right: 'end' }[i.align];
            return `<text x="${n(i.x)}" y="${n(i.y)}" font-size="${n(i.size)}"${i.bold ? ' font-weight="700"' : ''}${anchor === 'start' ? '' : ` text-anchor="${anchor}"`}` +
                `${i.angle ? ` transform="rotate(${i.angle} ${n(i.x)} ${n(i.y)})"` : ''}${i.color === '#000000' ? '' : ` fill="${i.color}"`}>${xml(i.text)}</text>`;
        }
        return `<path d="${i.d.map(([c, ...v]) => c + v.map(n).join(' ')).join('')}" fill="${i.fill || 'none'}" stroke="${i.stroke || 'none'}" stroke-width="${n(i.width)}"` +
            `${i.dash ? ` stroke-dasharray="${i.dash.map(n).join(' ')}"` : ''}/>`;
    });
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${sheet.width}mm" height="${sheet.height}mm" viewBox="0 0 ${sheet.width} ${sheet.height}" ` +
        `font-family="Arial, Helvetica, sans-serif" stroke-linejoin="round"><title>${xml(sheet.title)}</title><rect width="100%" height="100%" fill="#ffffff"/>${body.join('')}</svg>`;
}

// ---- PDF -------------------------------------------------------------------------------------------------------------

const CP1252 = '€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ';
/** Letters outside of the Windows encoding that every Helvetica of a PDF reader has, by their glyph name. */
const GLYPHS = Object.fromEntries(('ąaogonek ĄAogonek ćcacute ĆCacute ęeogonek ĘEogonek łlslash ŁLslash ńnacute ŃNacute śsacute ŚSacute źzacute ŹZacute żzdotaccent ŻZdotaccent ' +
    'čccaron ČCcaron ďdcaron ĎDcaron ěecaron ĚEcaron ňncaron ŇNcaron řrcaron ŘRcaron ťtcaron ŤTcaron ůuring ŮUring őohungarumlaut ŐOhungarumlaut űuhungarumlaut ŰUhungarumlaut ' +
    'ăabreve ĂAbreve āamacron ĀAmacron ēemacron ĒEmacron īimacron ĪImacron ūumacron ŪUmacron ğgbreve ĞGbreve ıdotlessi ≥greaterequal ≤lessequal −minus ΔDelta')
    .split(' ').map((s) => [s[0], s.slice(1)]).filter(([, name]) => /^[A-Za-z]+$/.test(name)));
const FREE = [0x81, 0x8d, 0x8f, 0x90, 0x9d, ...Array.from({ length: 30 }, (_, i) => i + 1)];

/** Codes of one font: Windows encoding, other letters on unused places. */
class Encoding {
    constructor() {
        this.extra = new Map();
    }

    hex(text) {
        return [...text].map((ch) => {
            const c = ch.codePointAt(0);
            const w = CP1252.indexOf(ch);
            let code = (c >= 32 && c < 127) || (c >= 160 && c < 256) ? c : w >= 0 && c > 159 ? 128 + w : this.extra.get(ch);
            if (code === undefined && GLYPHS[ch] && this.extra.size < FREE.length) this.extra.set(ch, code = FREE[this.extra.size]);
            return (code ?? 63).toString(16).padStart(2, '0');
        }).join('');
    }

    toString() {
        const differences = [...this.extra].map(([ch, code]) => `${code} /${GLYPHS[ch]}`).join(' ');
        return `<< /Type /Encoding /BaseEncoding /WinAnsiEncoding${differences ? ` /Differences [${differences}]` : ''} >>`;
    }
}

async function deflate(bytes) {
    const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
}

const rgb = (hex) => [1, 3, 5].map((i) => n(parseInt(hex.slice(i, i + 2), 16) / 255)).join(' ');

/** A PDF with one page per sheet. info: { title, author }. Returns the bytes. */
export async function sheetsToPdf(sheets, info = {}) {
    const K = 72 / 25.4;
    const fonts = [new Encoding(), new Encoding()];
    const pages = sheets.map((sheet) => {
        const at = (x, y) => `${n(x * K)} ${n((sheet.height - y) * K)}`;
        const out = ['1 j'];
        sheet.items.forEach((i) => {
            if (i.kind === 'text') {
                const w = textWidth(i.text, i.size, i.bold);
                const back = { left: 0, center: w / 2, right: w }[i.align];
                const [x, y] = i.angle ? [i.x, i.y + back] : [i.x - back, i.y];
                out.push(`BT /F${i.bold ? 2 : 1} ${n(i.size * K)} Tf ${rgb(i.color)} rg ${i.angle ? '0 1 -1 0' : '1 0 0 1'} ${at(x, y)} Tm <${fonts[i.bold ? 1 : 0].hex(i.text)}> Tj ET`);
                return;
            }
            const paint = i.fill && i.stroke ? 'B' : i.fill ? 'f' : 'S';
            if (i.fill) out.push(`${rgb(i.fill)} rg`);
            if (i.stroke) out.push(`${rgb(i.stroke)} RG ${n(i.width * K)} w [${(i.dash || []).map((v) => n(v * K)).join(' ')}] 0 d`);
            out.push(i.d.map(([c, ...v]) => {
                const points = [];
                for (let k = 0; k < v.length; k += 2) points.push(at(v[k], v[k + 1]));
                return `${points.join(' ')} ${{ M: 'm', L: 'l', C: 'c', Z: 'h' }[c]}`;
            }).join(' ') + ` ${paint}`);
        });
        return out.join('\n');
    });
    const latin = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0) & 255);
    const unicode = (s) => `<FEFF${[...String(s || '')].flatMap((c) => (c.length > 1 ? [c.charCodeAt(0), c.charCodeAt(1)] : [c.charCodeAt(0)])).map((c) => c.toString(16).padStart(4, '0')).join('')}>`;
    const first = 7;
    const objects = [
        '<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /DisplayDocTitle true >> >>',
        `<< /Type /Pages /Count ${sheets.length} /Kids [${sheets.map((_, i) => `${first + 2 * i} 0 R`).join(' ')}] >>`,
        '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding 5 0 R >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding 6 0 R >>',
        String(fonts[0]), String(fonts[1])
    ];
    for (let i = 0; i < sheets.length; i++) {
        objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(sheets[i].width * K)} ${n(sheets[i].height * K)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${first + 2 * i + 1} 0 R >>`);
        objects.push(await deflate(latin(pages[i])));
    }
    objects.push(`<< /Title ${unicode(info.title)} /Author ${unicode(info.author)} /Creator (Electrisim) /Producer (Electrisim) >>`);
    const chunks = [latin('%PDF-1.5\n%\xe2\xe3\xcf\xd3\n')];
    let size = chunks[0].length;
    const offsets = [];
    const push = (bytes) => { chunks.push(bytes); size += bytes.length; };
    objects.forEach((o, i) => {
        offsets.push(size);
        if (typeof o === 'string') push(latin(`${i + 1} 0 obj\n${o}\nendobj\n`));
        else {
            push(latin(`${i + 1} 0 obj\n<< /Length ${o.length} /Filter /FlateDecode >>\nstream\n`));
            push(o);
            push(latin('\nendstream\nendobj\n'));
        }
    });
    const start = size;
    push(latin(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((v) => `${String(v).padStart(10, '0')} 00000 n \n`).join('')}` +
        `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info ${objects.length} 0 R >>\nstartxref\n${start}\n%%EOF\n`));
    const bytes = new Uint8Array(size);
    let at = 0;
    chunks.forEach((c) => { bytes.set(c, at); at += c.length; });
    return bytes;
}
