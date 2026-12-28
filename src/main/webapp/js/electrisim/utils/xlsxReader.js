// xlsxReader.js - reads the cell values of an .xlsx workbook without a library (the counterpart of xlsxWriter.js)
const MAX_BYTES = 80e6;

async function inflate(bytes) {
    const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
    const parts = [];
    let size = 0;
    for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > MAX_BYTES) throw new Error('The workbook is too large.');
        parts.push(value);
    }
    const out = new Uint8Array(size);
    let at = 0;
    parts.forEach((p) => { out.set(p, at); at += p.length; });
    return out;
}

/** The text files of a ZIP archive: name -> function that gives its text. */
export function openZip(buffer) {
    const bytes = new Uint8Array(buffer), view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), decoder = new TextDecoder();
    let end = bytes.length - 22;
    while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
    if (end < 0) throw new Error('This is not an .xlsx workbook.');
    const files = new Map();
    let at = view.getUint32(end + 16, true);
    for (let k = view.getUint16(end + 10, true); k > 0; k--) {
        if (view.getUint32(at, true) !== 0x02014b50) throw new Error('The workbook is damaged.');
        const method = view.getUint16(at + 10, true), packed = view.getUint32(at + 20, true), nameLength = view.getUint16(at + 28, true), start = view.getUint32(at + 42, true);
        const name = decoder.decode(bytes.subarray(at + 46, at + 46 + nameLength));
        files.set(name, async () => {
            const from = start + 30 + view.getUint16(start + 26, true) + view.getUint16(start + 28, true);
            const data = bytes.subarray(from, from + packed);
            return decoder.decode(method === 0 ? data : await inflate(data));
        });
        at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    }
    return files;
}

const unescapeXml = (t) => t.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (_m, e) => (e[0] === '#' ? String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[e]));
const texts = (xml) => [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => unescapeXml(m[1])).join('');
const attribute = (tag, name) => { const m = new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(tag); return m ? unescapeXml(m[1]) : null; };

/** Column number of a reference such as "AB12" (A = 1). */
export function columnOf(reference) {
    return [...reference.replace(/\d+/g, '')].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
}

/** [{ name, rows: [[value, ...], ...] }]: numbers, texts and booleans; formulas give their stored result. */
export async function readXlsx(buffer) {
    const files = openZip(buffer);
    const get = async (name) => (files.has(name) ? files.get(name)() : '');
    const book = await get('xl/workbook.xml');
    if (!book) throw new Error('This is not an .xlsx workbook.');
    const targets = Object.fromEntries([...(await get('xl/_rels/workbook.xml.rels')).matchAll(/<Relationship\s([^>]*)\/?>/g)].map((m) => [attribute(m[1], 'Id'), attribute(m[1], 'Target')]));
    const shared = [...(await get('xl/sharedStrings.xml')).matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => texts(m[1].replace(/<rPh[\s\S]*?<\/rPh>/g, '')));
    const sheets = [];
    for (const m of book.matchAll(/<sheet\s([^>]*)\/?>/g)) {
        const target = targets[attribute(m[1], 'r:id')] || '';
        const xml = await get(target.startsWith('/') ? target.slice(1) : `xl/${target}`);
        const rows = [];
        for (const r of xml.matchAll(/<row\s([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
            const row = [];
            for (const c of (r[2] || '').matchAll(/<c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
                const kind = attribute(c[1], 't'), raw = /<v>([\s\S]*?)<\/v>/.exec(c[2] || '')?.[1];
                let value = null;
                if (kind === 'inlineStr') value = texts(c[2] || '');
                else if (raw !== undefined) value = kind === 's' ? shared[Number(raw)] ?? '' : kind === 'b' ? raw === '1' : kind === 'str' || kind === 'e' ? unescapeXml(raw) : Number(raw);
                row[columnOf(attribute(c[1], 'r') || 'A1') - 1] = value;
            }
            rows[(Number(attribute(r[1], 'r')) || rows.length + 1) - 1] = row;
        }
        sheets.push({ name: attribute(m[1], 'name'), rows: Array.from(rows, (row) => Array.from(row || [], (v) => v ?? null)) });
    }
    return sheets;
}
