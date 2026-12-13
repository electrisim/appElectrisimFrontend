// xlsxWriter.js - writes .xlsx workbooks (Office Open XML) without a library: values and formulas (with their
// cached results, so viewers that do not calculate still show numbers), cell styles, merged cells, frozen
// panes, column widths, conditional formatting, data validation, links between sheets, defined names and
// print settings. Excel recalculates every formula when the file opens. The parts are zipped here as well:
// deflated through CompressionStream where the browser has it, else stored.

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n';
const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const NS_R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const NS_PKG = 'http://schemas.openxmlformats.org/package/2006/relationships';
const OD = 'application/vnd.openxmlformats-officedocument';
export const XLSX_MIME = `${OD}.spreadsheetml.sheet`;

// ------------------------------------------------------------------ references and escaping
export function colName(c) {
    let s = '';
    let n = c;
    while (n > 0) {
        const m = (n - 1) % 26;
        s = String.fromCharCode(65 + m) + s;
        n = Math.floor((n - 1) / 26);
    }
    return s;
}

export function ref(r, c) {
    return `${colName(c)}${r}`;
}

export function absRef(r, c) {
    return `$${colName(c)}$${r}`;
}

export function rangeRef(r1, c1, r2, c2, abs = false) {
    return abs ? `${absRef(r1, c1)}:${absRef(r2, c2)}` : `${ref(r1, c1)}:${ref(r2, c2)}`;
}

/** A sheet name as formulas write it: quoted when it has spaces or other characters. */
export function quoteSheet(name) {
    const n = String(name);
    return /^[A-Za-z_][A-Za-z0-9_]*$/.test(n) ? n : `'${n.replace(/'/g, "''")}'`;
}

const BAD_XML = /[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g;

export function xmlText(s) {
    return String(s).replace(BAD_XML, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function xmlAttr(s) {
    return xmlText(s).replace(/"/g, '&quot;');
}

function numText(v) {
    // shortest exact text of a double; Excel reads exponents too
    return String(v);
}

// ------------------------------------------------------------------ styles
const BUILTIN_FMT = { General: 0, 0: 1, '0': 1, '0.00': 2, '#,##0': 3, '#,##0.00': 4, '0%': 9, '0.00%': 10, '@': 49 };
const DEFAULT_FONT = '<font><sz val="11"/><name val="Calibri"/><family val="2"/></font>';

class StyleBook {
    constructor() {
        this.fonts = [DEFAULT_FONT];
        this.fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'];
        this.borders = ['<border><left/><right/><top/><bottom/><diagonal/></border>'];
        this.numFmts = [];
        this.xfs = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'];
        this.dxfs = [];
        this.xfCache = new Map();
        this.dxfCache = new Map();
    }

    static _index(list, xml) {
        let i = list.indexOf(xml);
        if (i < 0) {
            list.push(xml);
            i = list.length - 1;
        }
        return i;
    }

    static _font(f) {
        if (!f) return DEFAULT_FONT;
        let x = '<font>';
        if (f.bold) x += '<b/>';
        if (f.italic) x += '<i/>';
        if (f.underline) x += '<u/>';
        x += `<sz val="${f.size || 11}"/>`;
        if (f.color) x += `<color rgb="FF${f.color}"/>`;
        x += `<name val="${xmlAttr(f.name || 'Calibri')}"/><family val="2"/></font>`;
        return x;
    }

    static _border(b) {
        const sides = typeof b === 'string' ? { left: b, right: b, top: b, bottom: b } : b;
        const colour = (typeof b === 'object' && b.color) || 'BFBFBF';
        const side = (n) => (sides[n] ? `<${n} style="${sides[n]}"><color rgb="FF${colour}"/></${n}>` : `<${n}/>`);
        return `<border>${side('left')}${side('right')}${side('top')}${side('bottom')}<diagonal/></border>`;
    }

    _numFmt(code) {
        if (code == null || code === '') return 0;
        if (Object.prototype.hasOwnProperty.call(BUILTIN_FMT, code)) return BUILTIN_FMT[code];
        let f = this.numFmts.find((x) => x.code === code);
        if (!f) {
            f = { id: 164 + this.numFmts.length, code };
            this.numFmts.push(f);
        }
        return f.id;
    }

    /**
     * Index of a cell format. spec: { font: { bold, italic, underline, size, color, name }, fill: 'RRGGBB',
     * border: 'thin' | { top, bottom, left, right, color }, numFmt, align, valign, wrap, indent }.
     */
    xf(spec) {
        if (!spec) return 0;
        const key = JSON.stringify(spec);
        if (this.xfCache.has(key)) return this.xfCache.get(key);
        const fontId = StyleBook._index(this.fonts, StyleBook._font(spec.font));
        const fillId = spec.fill
            ? StyleBook._index(this.fills, `<fill><patternFill patternType="solid"><fgColor rgb="FF${spec.fill}"/><bgColor indexed="64"/></patternFill></fill>`)
            : 0;
        const borderId = spec.border ? StyleBook._index(this.borders, StyleBook._border(spec.border)) : 0;
        const numFmtId = this._numFmt(spec.numFmt);
        const attrs = [`numFmtId="${numFmtId}"`, `fontId="${fontId}"`, `fillId="${fillId}"`, `borderId="${borderId}"`, 'xfId="0"'];
        if (numFmtId) attrs.push('applyNumberFormat="1"');
        if (fontId) attrs.push('applyFont="1"');
        if (fillId) attrs.push('applyFill="1"');
        if (borderId) attrs.push('applyBorder="1"');
        const al = [];
        if (spec.align) al.push(`horizontal="${spec.align}"`);
        if (spec.valign) al.push(`vertical="${spec.valign}"`);
        if (spec.wrap) al.push('wrapText="1"');
        if (spec.indent) al.push(`indent="${spec.indent}"`);
        let xml;
        if (al.length) {
            attrs.push('applyAlignment="1"');
            xml = `<xf ${attrs.join(' ')}><alignment ${al.join(' ')}/></xf>`;
        } else {
            xml = `<xf ${attrs.join(' ')}/>`;
        }
        this.xfs.push(xml);
        const id = this.xfs.length - 1;
        this.xfCache.set(key, id);
        return id;
    }

    /** Index of a differential format for conditional formatting: { font: { bold, color }, fill: 'RRGGBB' }. */
    dxf(spec) {
        const key = JSON.stringify(spec);
        if (this.dxfCache.has(key)) return this.dxfCache.get(key);
        let xml = '<dxf>';
        if (spec.font) xml += `<font>${spec.font.bold ? '<b/>' : ''}${spec.font.color ? `<color rgb="FF${spec.font.color}"/>` : ''}</font>`;
        if (spec.fill) xml += `<fill><patternFill patternType="solid"><fgColor rgb="FF${spec.fill}"/><bgColor rgb="FF${spec.fill}"/></patternFill></fill>`;
        xml += '</dxf>';
        this.dxfs.push(xml);
        const id = this.dxfs.length - 1;
        this.dxfCache.set(key, id);
        return id;
    }

    xml() {
        const nf = this.numFmts.length
            ? `<numFmts count="${this.numFmts.length}">${this.numFmts.map((f) => `<numFmt numFmtId="${f.id}" formatCode="${xmlAttr(f.code)}"/>`).join('')}</numFmts>`
            : '';
        return XML + `<styleSheet xmlns="${NS}">${nf}` +
            `<fonts count="${this.fonts.length}">${this.fonts.join('')}</fonts>` +
            `<fills count="${this.fills.length}">${this.fills.join('')}</fills>` +
            `<borders count="${this.borders.length}">${this.borders.join('')}</borders>` +
            '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
            `<cellXfs count="${this.xfs.length}">${this.xfs.join('')}</cellXfs>` +
            '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
            `<dxfs count="${this.dxfs.length}">${this.dxfs.join('')}</dxfs>` +
            '<tableStyles count="0" defaultTableStyle="TableStyleMedium2" defaultPivotStyle="PivotStyleLight16"/></styleSheet>';
    }
}

// ------------------------------------------------------------------ sheets
export class XlsxSheet {
    constructor(book, name) {
        this.book = book;
        this.name = String(name).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31);
        this.rows = new Map();
        this.widths = new Map();
        this.heights = new Map();
        this.merges = [];
        this.conds = [];
        this.validations = [];
        this.links = [];
        this.frozen = null;
        this.tabColor = null;
        this.gridLines = true;
        this.landscape = true;
        this.printTitleRows = null;
        this.printArea = null;
        this.maxRow = 0;
        this.maxCol = 0;
    }

    /** Set a cell. value: number, string, boolean, null, or { f: 'formula', v: cached result }. Returns its reference. */
    set(r, c, value, style) {
        if (!this.rows.has(r)) this.rows.set(r, new Map());
        const cell = value !== null && typeof value === 'object' ? { f: value.f, v: value.v } : { v: value };
        cell.s = style ? this.book.styles.xf(style) : 0;
        this.rows.get(r).set(c, cell);
        if (r > this.maxRow) this.maxRow = r;
        if (c > this.maxCol) this.maxCol = c;
        return ref(r, c);
    }

    formula(r, c, f, cached, style) {
        return this.set(r, c, { f, v: cached }, style);
    }

    width(c, w) {
        this.widths.set(c, w);
        return this;
    }

    height(r, h) {
        this.heights.set(r, h);
        return this;
    }

    merge(r1, c1, r2, c2) {
        if (r1 !== r2 || c1 !== c2) this.merges.push(rangeRef(r1, c1, r2, c2));
        return this;
    }

    freeze(rows, cols = 0) {
        this.frozen = { rows, cols };
        return this;
    }

    /** rules: [{ type: 'cellIs', operator: 'equal' | 'greaterThan' | ..., formula, style } | { type: 'expression', formula, style }] */
    conditional(range, rules) {
        this.conds.push({ range, rules: rules.map((r) => ({ ...r, dxf: this.book.styles.dxf(r.style) })) });
        return this;
    }

    /** rule: { type: 'decimal' | 'whole' | 'list', operator, f1, f2, title, error, prompt } */
    validate(range, rule) {
        this.validations.push({ range, ...rule });
        return this;
    }

    /** A link from a cell to a place in the workbook, such as "'TSO matrix'!A1". */
    link(r, c, location, tooltip) {
        this.links.push({ ref: ref(r, c), location, tooltip });
        return this;
    }

    _cellXml(r, c, cell) {
        const at = `r="${ref(r, c)}"${cell.s ? ` s="${cell.s}"` : ''}`;
        const v = cell.v;
        if (cell.f != null && cell.f !== '') {
            const f = `<f>${xmlText(String(cell.f).replace(/^=/, ''))}</f>`;
            if (typeof v === 'number' && Number.isFinite(v)) return `<c ${at}>${f}<v>${numText(v)}</v></c>`;
            if (typeof v === 'boolean') return `<c ${at} t="b">${f}<v>${v ? 1 : 0}</v></c>`;
            if (typeof v === 'string') return `<c ${at} t="str">${f}<v>${xmlText(v)}</v></c>`;
            return `<c ${at}>${f}</c>`;
        }
        if (v == null || v === '' || (typeof v === 'number' && !Number.isFinite(v))) return cell.s ? `<c ${at}/>` : '';
        if (typeof v === 'number') return `<c ${at}><v>${numText(v)}</v></c>`;
        if (typeof v === 'boolean') return `<c ${at} t="b"><v>${v ? 1 : 0}</v></c>`;
        return `<c ${at} t="inlineStr"><is><t xml:space="preserve">${xmlText(v)}</t></is></c>`;
    }

    xml(selected) {
        const parts = [XML, `<worksheet xmlns="${NS}" xmlns:r="${NS_R}">`];
        parts.push(`<sheetPr>${this.tabColor ? `<tabColor rgb="FF${this.tabColor}"/>` : ''}<pageSetUpPr fitToPage="1"/></sheetPr>`);
        parts.push(`<dimension ref="${this.maxRow ? rangeRef(1, 1, this.maxRow, Math.max(1, this.maxCol)) : 'A1'}"/>`);
        let pane = '';
        if (this.frozen && (this.frozen.rows || this.frozen.cols)) {
            const { rows, cols } = this.frozen;
            const tl = ref(rows + 1, cols + 1);
            const active = rows && cols ? 'bottomRight' : rows ? 'bottomLeft' : 'topRight';
            pane = `<pane${cols ? ` xSplit="${cols}"` : ''}${rows ? ` ySplit="${rows}"` : ''} topLeftCell="${tl}" activePane="${active}" state="frozen"/>` +
                `<selection pane="${active}" activeCell="${tl}" sqref="${tl}"/>`;
        }
        parts.push(`<sheetViews><sheetView workbookViewId="0"${selected ? ' tabSelected="1"' : ''}${this.gridLines ? '' : ' showGridLines="0"'}>${pane}</sheetView></sheetViews>`);
        parts.push('<sheetFormatPr defaultRowHeight="15"/>');
        if (this.widths.size) {
            parts.push('<cols>');
            [...this.widths.keys()].sort((a, b) => a - b).forEach((c) => {
                parts.push(`<col min="${c}" max="${c}" width="${this.widths.get(c)}" customWidth="1"/>`);
            });
            parts.push('</cols>');
        }
        parts.push('<sheetData>');
        const rowNums = new Set([...this.rows.keys(), ...this.heights.keys()]);
        [...rowNums].sort((a, b) => a - b).forEach((r) => {
            const cells = this.rows.get(r);
            const ht = this.heights.has(r) ? ` ht="${this.heights.get(r)}" customHeight="1"` : '';
            const inner = cells ? [...cells.keys()].sort((a, b) => a - b).map((c) => this._cellXml(r, c, cells.get(c))).join('') : '';
            parts.push(`<row r="${r}"${ht}>${inner}</row>`);
        });
        parts.push('</sheetData>');
        if (this.merges.length) {
            parts.push(`<mergeCells count="${this.merges.length}">${this.merges.map((m) => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>`);
        }
        let priority = 1;
        this.conds.forEach((cf) => {
            parts.push(`<conditionalFormatting sqref="${cf.range}">`);
            cf.rules.forEach((rule) => {
                const op = rule.type === 'cellIs' ? ` operator="${rule.operator || 'equal'}"` : '';
                parts.push(`<cfRule type="${rule.type}" dxfId="${rule.dxf}" priority="${priority++}"${op}><formula>${xmlText(rule.formula)}</formula></cfRule>`);
            });
            parts.push('</conditionalFormatting>');
        });
        if (this.validations.length) {
            parts.push(`<dataValidations count="${this.validations.length}">`);
            this.validations.forEach((d) => {
                const attrs = [`type="${d.type}"`];
                if (d.operator && d.type !== 'list') attrs.push(`operator="${d.operator}"`);
                attrs.push('allowBlank="1"', 'showInputMessage="1"', 'showErrorMessage="1"');
                if (d.title) attrs.push(`errorTitle="${xmlAttr(d.title)}"`, `promptTitle="${xmlAttr(d.title)}"`);
                if (d.error) attrs.push(`error="${xmlAttr(d.error)}"`);
                if (d.prompt) attrs.push(`prompt="${xmlAttr(d.prompt)}"`);
                attrs.push(`sqref="${d.range}"`);
                parts.push(`<dataValidation ${attrs.join(' ')}><formula1>${xmlText(d.f1)}</formula1>` +
                    `${d.f2 != null ? `<formula2>${xmlText(d.f2)}</formula2>` : ''}</dataValidation>`);
            });
            parts.push('</dataValidations>');
        }
        if (this.links.length) {
            parts.push(`<hyperlinks>${this.links.map((l) => `<hyperlink ref="${l.ref}" location="${xmlAttr(l.location)}"` +
                `${l.tooltip ? ` tooltip="${xmlAttr(l.tooltip)}"` : ''} display="${xmlAttr(l.tooltip || l.location)}"/>`).join('')}</hyperlinks>`);
        }
        parts.push('<pageMargins left="0.4" right="0.4" top="0.6" bottom="0.6" header="0.3" footer="0.3"/>');
        parts.push(`<pageSetup paperSize="9" orientation="${this.landscape ? 'landscape' : 'portrait'}" fitToWidth="1" fitToHeight="0"/>`);
        const footer = String(this.book.meta.footer || '').replace(/&/g, '&&');
        parts.push(`<headerFooter><oddFooter>${xmlText(`&L&8${footer}${footer ? ' - ' : ''}&A&R&8Page &P of &N`)}</oddFooter></headerFooter>`);
        parts.push('</worksheet>');
        return parts.join('');
    }
}

// ------------------------------------------------------------------ workbook
export class XlsxWorkbook {
    constructor(meta = {}) {
        this.meta = meta;
        this.styles = new StyleBook();
        this.sheets = [];
        this.names = [];
    }

    sheet(name) {
        const s = new XlsxSheet(this, name);
        this.sheets.push(s);
        return s;
    }

    /** A defined name for one cell or range of a sheet, for readable formulas such as =100-FCUtotal. */
    defineName(name, sheet, reference) {
        this.names.push({ name, ref: `${quoteSheet(sheet.name)}!${reference}` });
        return name;
    }

    files() {
        const sheetXml = this.sheets.map((s, i) => s.xml(i === 0));
        const n = this.sheets.length;
        const created = (this.meta.created || new Date()).toISOString().replace(/\.\d+Z$/, 'Z');
        const ct = XML + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
            '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
            '<Default Extension="xml" ContentType="application/xml"/>' +
            `<Override PartName="/xl/workbook.xml" ContentType="${OD}.spreadsheetml.sheet.main+xml"/>` +
            this.sheets.map((s, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${OD}.spreadsheetml.worksheet+xml"/>`).join('') +
            `<Override PartName="/xl/styles.xml" ContentType="${OD}.spreadsheetml.styles+xml"/>` +
            '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
            `<Override PartName="/docProps/app.xml" ContentType="${OD}.extended-properties+xml"/>` +
            '</Types>';
        const rels = XML + `<Relationships xmlns="${NS_PKG}">` +
            `<Relationship Id="rId1" Type="${NS_R}/officeDocument" Target="xl/workbook.xml"/>` +
            '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
            `<Relationship Id="rId3" Type="${NS_R}/extended-properties" Target="docProps/app.xml"/>` +
            '</Relationships>';
        const app = XML + `<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties">` +
            `<Application>${xmlText(this.meta.application || 'Electrisim')}</Application></Properties>`;
        const core = XML + '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" ' +
            'xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" ' +
            'xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
            `<dc:title>${xmlText(this.meta.title || '')}</dc:title>` +
            (this.meta.subject ? `<dc:subject>${xmlText(this.meta.subject)}</dc:subject>` : '') +
            `<dc:creator>${xmlText(this.meta.creator || 'Electrisim')}</dc:creator>` +
            `<dcterms:created xsi:type="dcterms:W3CDTF">${created}</dcterms:created>` +
            `<dcterms:modified xsi:type="dcterms:W3CDTF">${created}</dcterms:modified></cp:coreProperties>`;
        const titles = [];
        this.sheets.forEach((s, i) => {
            if (s.printArea) {
                titles.push(`<definedName name="_xlnm.Print_Area" localSheetId="${i}">${xmlText(`${quoteSheet(s.name)}!${s.printArea}`)}</definedName>`);
            }
            if (s.printTitleRows) {
                titles.push(`<definedName name="_xlnm.Print_Titles" localSheetId="${i}">${xmlText(`${quoteSheet(s.name)}!$${s.printTitleRows[0]}:$${s.printTitleRows[1]}`)}</definedName>`);
            }
        });
        const names = [...titles, ...this.names.map((d) => `<definedName name="${xmlAttr(d.name)}">${xmlText(d.ref)}</definedName>`)];
        const workbook = XML + `<workbook xmlns="${NS}" xmlns:r="${NS_R}"><workbookPr/>` +
            '<bookViews><workbookView xWindow="0" yWindow="0" windowWidth="28800" windowHeight="15600" activeTab="0"/></bookViews>' +
            `<sheets>${this.sheets.map((s, i) => `<sheet name="${xmlAttr(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>` +
            (names.length ? `<definedNames>${names.join('')}</definedNames>` : '') +
            '<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>';
        const wbRels = XML + `<Relationships xmlns="${NS_PKG}">` +
            this.sheets.map((s, i) => `<Relationship Id="rId${i + 1}" Type="${NS_R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('') +
            `<Relationship Id="rId${n + 1}" Type="${NS_R}/styles" Target="styles.xml"/></Relationships>`;
        return [
            { name: '[Content_Types].xml', data: ct },
            { name: '_rels/.rels', data: rels },
            { name: 'docProps/app.xml', data: app },
            { name: 'docProps/core.xml', data: core },
            { name: 'xl/workbook.xml', data: workbook },
            { name: 'xl/_rels/workbook.xml.rels', data: wbRels },
            { name: 'xl/styles.xml', data: this.styles.xml() },
            ...sheetXml.map((x, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: x }))
        ];
    }

    /** The .xlsx file as bytes. */
    async bytes(options = {}) {
        return zipFiles(this.files(), options);
    }
}

// ------------------------------------------------------------------ zip
const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
        t[n] = c >>> 0;
    }
    return t;
})();

export function crc32(bytes) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
}

async function deflateRaw(bytes) {
    if (typeof CompressionStream !== 'function' || typeof Response !== 'function' || typeof Blob !== 'function') return null;
    try {
        const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
        return new Uint8Array(await new Response(stream).arrayBuffer());
    } catch (e) {
        return null;
    }
}

function dosDateTime(d) {
    return {
        time: (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2),
        date: ((Math.max(1980, d.getFullYear()) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()
    };
}

/** Zip files ([{ name, data: string | Uint8Array }]) into one archive; deflated where the runtime can. */
export async function zipFiles(files, { compress = true, date = new Date() } = {}) {
    const enc = new TextEncoder();
    const { time, date: day } = dosDateTime(date);
    const chunks = [];
    const central = [];
    let offset = 0;
    for (const f of files) {
        const name = enc.encode(f.name);
        const raw = typeof f.data === 'string' ? enc.encode(f.data) : f.data;
        const crc = crc32(raw);
        let data = raw;
        let method = 0;
        if (compress) {
            const d = await deflateRaw(raw);
            if (d && d.length < raw.length) {
                data = d;
                method = 8;
            }
        }
        const local = new DataView(new ArrayBuffer(30));
        local.setUint32(0, 0x04034b50, true);
        local.setUint16(4, 20, true);
        local.setUint16(6, 0, true);
        local.setUint16(8, method, true);
        local.setUint16(10, time, true);
        local.setUint16(12, day, true);
        local.setUint32(14, crc, true);
        local.setUint32(18, data.length, true);
        local.setUint32(22, raw.length, true);
        local.setUint16(26, name.length, true);
        local.setUint16(28, 0, true);
        chunks.push(new Uint8Array(local.buffer), name, data);
        const cen = new DataView(new ArrayBuffer(46));
        cen.setUint32(0, 0x02014b50, true);
        cen.setUint16(4, 20, true);
        cen.setUint16(6, 20, true);
        cen.setUint16(8, 0, true);
        cen.setUint16(10, method, true);
        cen.setUint16(12, time, true);
        cen.setUint16(14, day, true);
        cen.setUint32(16, crc, true);
        cen.setUint32(20, data.length, true);
        cen.setUint32(24, raw.length, true);
        cen.setUint16(28, name.length, true);
        cen.setUint16(30, 0, true);
        cen.setUint16(32, 0, true);
        cen.setUint16(34, 0, true);
        cen.setUint16(36, 0, true);
        cen.setUint32(38, 0, true);
        cen.setUint32(42, offset, true);
        central.push(new Uint8Array(cen.buffer), name);
        offset += 30 + name.length + data.length;
    }
    const centralSize = central.reduce((a, c) => a + c.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(4, 0, true);
    end.setUint16(6, 0, true);
    end.setUint16(8, files.length, true);
    end.setUint16(10, files.length, true);
    end.setUint32(12, centralSize, true);
    end.setUint32(16, offset, true);
    end.setUint16(20, 0, true);
    const all = [...chunks, ...central, new Uint8Array(end.buffer)];
    const out = new Uint8Array(all.reduce((a, c) => a + c.length, 0));
    let pos = 0;
    all.forEach((c) => {
        out.set(c, pos);
        pos += c.length;
    });
    return out;
}
