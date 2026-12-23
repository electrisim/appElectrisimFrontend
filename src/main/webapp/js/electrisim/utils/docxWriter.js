// docxWriter.js - writes .docx documents (Office Open XML) without a library: headings with numbers, a table of contents,
// paragraphs, lists, tables with repeated head rows, pictures, captions with numbers, sections in portrait and landscape, header and
// footer with page numbers. No DOM access. The parts are zipped by utils/xlsxWriter.js.
import { xmlText, zipFiles } from './xlsxWriter.js?v=45b2f93b1b';

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n';
const OD = 'application/vnd.openxmlformats-officedocument.wordprocessingml';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
    'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
export const DOCX_MIME = `${OD}.document`;

const TWIP = 1440 / 25.4;           // per mm
const EMU = 36000;                  // per mm
const PAGES = { portrait: [210, 297], landscape: [297, 210], a3: [420, 297] };
const MARGIN = { top: 25, bottom: 20, left: 25, right: 20 };
const DARK = '17375E';

const attr = (s) => xmlText(s).replace(/"/g, '&quot;');
const run = (text, { bold, italic, color, size, style } = {}) => `<w:r>${bold || italic || color || size || style ? `<w:rPr>${style ? `<w:rStyle w:val="${style}"/>` : ''}${bold ? '<w:b/>' : ''}${italic ? '<w:i/>' : ''}` +
    `${color ? `<w:color w:val="${color}"/>` : ''}${size ? `<w:sz w:val="${Math.round(size * 2)}"/>` : ''}</w:rPr>` : ''}<w:t xml:space="preserve">${xmlText(text)}</w:t></w:r>`;
/** Text, or a list of texts and [text, { bold, italic, color, size }]. */
const runs = (content, more) => (Array.isArray(content) ? content : [content]).map((c) => (Array.isArray(c) ? run(c[0], { ...more, ...c[1] }) : run(c ?? '', more))).join('');
const field = (code, shown) => `<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> ${code} </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r>${run(shown)}<w:r><w:fldChar w:fldCharType="end"/></w:r>`;
const paragraph = (inner, style, props = '') => `<w:p>${style || props ? `<w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ''}${props}</w:pPr>` : ''}${inner}</w:p>`;

export class DocxDocument {
    constructor({ title = '', author = '', subject = '', header = '', date = new Date() } = {}) {
        Object.assign(this, { title, author, subject, headerText: header, date });
        this.body = [];
        this.headings = [];
        this.images = [];
        this.counts = { Table: 0, Figure: 0 };
        this.page = 'portrait';
        this.numbers = [0, 0, 0];
        this.appendix = 0;
    }

    /** Width between the margins in mm. */
    get width() {
        return PAGES[this.page][0] - MARGIN.left - MARGIN.right;
    }

    get height() {
        return PAGES[this.page][1] - MARGIN.top - MARGIN.bottom;
    }

    heading(level, text) {
        const id = `_Toc${1000 + this.headings.length}`;
        this.numbers = this.numbers.map((n, i) => (i === level - 1 ? n + 1 : i >= level ? 0 : n));
        this.headings.push({ level, text, id, number: this.numbers.slice(0, level).join('.') });
        this.body.push(paragraph(`<w:bookmarkStart w:id="${this.headings.length}" w:name="${id}"/>${run(text)}<w:bookmarkEnd w:id="${this.headings.length}"/>`, `Heading${level}`));
        return this;
    }

    /** Heading of an appendix: A, B, ... on a new page when wanted. */
    appendixHeading(text) {
        const letter = String.fromCharCode(65 + this.appendix++);
        const id = `_Toc${1000 + this.headings.length}`;
        this.headings.push({ level: 1, text: `Appendix ${letter}: ${text}`, id, number: '' });
        this.body.push(paragraph(`<w:bookmarkStart w:id="${this.headings.length}" w:name="${id}"/>${run(`Appendix ${letter}: ${text}`)}<w:bookmarkEnd w:id="${this.headings.length}"/>`, 'Appendix'));
        return this;
    }

    text(content, style = '') {
        this.body.push(paragraph(runs(content), style));
        return this;
    }

    /** A remark that stands out: a title in bold and its text. */
    remark(title, content) {
        String(content).split(/\n+/).filter((t) => t.trim()).forEach((t, i) => this.body.push(paragraph((i ? '' : run(`${title}: `, { bold: true })) + run(t.trim()), 'Remark')));
        return this;
    }

    bullets(items) {
        items.forEach((t) => this.body.push(paragraph(runs(t), 'ListBullet')));
        return this;
    }

    contents(title = 'Contents') {
        this.body.push(paragraph(run(title), 'ContentsTitle'), { contents: true });
        return this;
    }

    pageBreak() {
        this.body.push('<w:p><w:r><w:br w:type="page"/></w:r></w:p>');
        return this;
    }

    /** The following content stands on pages of another shape: portrait, landscape or a3 (landscape). */
    section(page) {
        if (page !== this.page) this.body.push({ section: this.page });
        this.page = page;
        return this;
    }

    caption(kind, text) {
        const n = ++this.counts[kind];
        this.body.push(paragraph(`${run(`${kind} `)}${field(`SEQ ${kind} \\* ARABIC`, String(n))}${run(`: ${text}`)}`, 'Caption', kind === 'Table' ? '<w:keepNext/>' : ''));
        return this;
    }

    /**
     * @param {string[]} head
     * @param {Array<Array<string|number|null>>} rows already formatted texts, or { text, bold, color, fill }
     * @param {object} options align: 'left'|'right' per column, widths: relative widths, size: points, caption
     */
    table(head, rows, { align = [], widths = null, size = 8.5, caption = '' } = {}) {
        if (caption) this.caption('Table', caption);
        const text = (c) => String((c && typeof c === 'object' ? c.text : c) ?? '–');
        // the longest word must fit, long texts may wrap
        const need = widths || head.map((h, i) => {
            const all = [h, ...rows.map((r) => text(r[i]))];
            // bold letters of the head are wider
            const words = (s, k) => Math.max(...String(s).split(/\s+/).map((x) => x.length * k));
            const word = Math.max(words(h, 1.25), ...all.slice(1).map((t) => words(t, 1)));
            const longest = Math.max(...rows.map((r) => text(r[i]).length), 1);
            return Math.max(word * 1.15 + 2, Math.min(longest, 34) * 0.9, 4);
        });
        const total = need.reduce((a, b) => a + b, 0);
        const grid = need.map((n) => Math.round(n / total * this.width * TWIP));
        const cell = (c, i, first) => {
            const o = c && typeof c === 'object' ? c : {};
            const fill = first ? DARK : o.fill;
            return `<w:tc><w:tcPr><w:tcW w:w="${grid[i]}" w:type="dxa"/>${fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>` : ''}<w:vAlign w:val="${first ? 'bottom' : 'top'}"/></w:tcPr>` +
                paragraph(run(text(c), { size, bold: first || o.bold, color: first ? 'FFFFFF' : o.color }), 'TableText', align[i] === 'right' ? '<w:jc w:val="right"/>' : '') + '</w:tc>';
        };
        const row = (cells, first) => `<w:tr><w:trPr><w:cantSplit/>${first ? '<w:tblHeader/>' : ''}</w:trPr>${cells.map((c, i) => cell(c, i, first)).join('')}</w:tr>`;
        this.body.push(`<w:tbl><w:tblPr><w:tblStyle w:val="ReportTable"/><w:tblW w:w="${grid.reduce((a, b) => a + b, 0)}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblLook w:val="0420" w:firstRow="1" w:lastRow="0" w:firstColumn="0" w:lastColumn="0" w:noHBand="0" w:noVBand="1"/></w:tblPr>` +
            `<w:tblGrid>${grid.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>${head.some(Boolean) ? row(head, true) : ''}${rows.map((r) => row(r, false)).join('')}</w:tbl>`, paragraph('', 'AfterTable'));
        return this;
    }

    /** picture: { data: PNG bytes, width, height } in any unit; it fills the width, or w mm, but never more than the page. */
    picture({ data, width, height }, { w = this.width, caption = '', alt = '', reserve = 14 } = {}) {
        let mm = Math.min(w, this.width);
        if (mm * height / width > this.height - reserve) mm = (this.height - reserve) * width / height;
        const n = this.images.push(data);
        const [cx, cy] = [Math.round(mm * EMU), Math.round(mm * height / width * EMU)];
        this.body.push(paragraph(`<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${n}" name="Picture ${n}" descr="${attr(alt || caption)}"/>` +
            `<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${n}" name="image${n}.png"/><pic:cNvPicPr/></pic:nvPicPr>` +
            `<pic:blipFill><a:blip r:embed="rIdImage${n}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`,
        'Picture', caption ? '<w:keepNext/>' : ''));
        if (caption) this.caption('Figure', caption);
        return this;
    }

    _contentsXml() {
        const list = this.headings.filter((h) => h.level <= 2);
        const lines = list.map((h, i) => {
            const link = `<w:hyperlink w:anchor="${h.id}" w:history="1">${run(`${h.number ? `${h.number}  ` : ''}${h.text}`)}</w:hyperlink>`;
            const start = i ? '' : '<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> TOC \\o "1-2" \\h \\z \\t "Appendix,1" </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r>';
            const end = i === list.length - 1 ? '<w:r><w:fldChar w:fldCharType="end"/></w:r>' : '';
            return paragraph(start + link + end, `TOC${h.level}`);
        });
        return lines.join('');
    }

    _sectionXml(page) {
        const [w, h] = PAGES[page].map((v) => Math.round(v * TWIP));
        const m = Object.fromEntries(Object.entries(MARGIN).map(([k, v]) => [k, Math.round(v * TWIP)]));
        return `<w:sectPr><w:headerReference w:type="default" r:id="rIdHeader"/><w:footerReference w:type="default" r:id="rIdFooter"/><w:pgSz w:w="${w}" w:h="${h}"${page === 'portrait' ? '' : ' w:orient="landscape"'}/>` +
            `<w:pgMar w:top="${m.top}" w:right="${m.right}" w:bottom="${m.bottom}" w:left="${m.left}" w:header="600" w:footer="500" w:gutter="0"/><w:titlePg w:val="0"/></w:sectPr>`;
    }

    files() {
        const body = this.body.map((b) => (typeof b === 'string' ? b : b.contents ? this._contentsXml() : `<w:p><w:pPr>${this._sectionXml(b.section)}</w:pPr></w:p>`)).join('');
        const style = (id, name, { based = 'Normal', next = '', p = '', r = '', q = true, ui = '' } = {}) => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/>${id === 'Normal' ? '' : `<w:basedOn w:val="${based}"/>`}` +
            `${next ? `<w:next w:val="${next}"/>` : ''}${ui ? `<w:uiPriority w:val="${ui}"/>` : ''}${q ? '<w:qFormat/>' : ''}<w:pPr>${p}</w:pPr><w:rPr>${r}</w:rPr></w:style>`;
        const head = (n, size, before, after) => style(`Heading${n}`, `heading ${n}`, { next: 'Normal', p: `<w:keepNext/><w:keepLines/><w:numPr><w:ilvl w:val="${n - 1}"/><w:numId w:val="1"/></w:numPr><w:spacing w:before="${before}" w:after="${after}"/><w:outlineLvl w:val="${n - 1}"/>`,
            r: `<w:b/><w:color w:val="${DARK}"/><w:sz w:val="${size}"/>` });
        const border = (c, sz = 4) => ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((s) => `<w:${s} w:val="single" w:sz="${sz}" w:space="0" w:color="${c}"/>`).join('');
        const styles = `${XML}<w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri" w:eastAsia="Calibri"/><w:sz w:val="21"/><w:szCs w:val="21"/><w:lang w:val="en-GB"/></w:rPr></w:rPrDefault>` +
            '<w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
            style('Normal', 'Normal').replace('w:type="paragraph"', 'w:type="paragraph" w:default="1"') + head(1, 32, 360, 140) + head(2, 26, 260, 100) + head(3, 22, 200, 80) +
            style('Appendix', 'Appendix', { next: 'Normal', p: '<w:keepNext/><w:keepLines/><w:spacing w:before="240" w:after="140"/><w:outlineLvl w:val="0"/>', r: `<w:b/><w:color w:val="${DARK}"/><w:sz w:val="32"/>` }) +
            style('Title', 'Title', { p: '<w:spacing w:before="2800" w:after="160" w:line="240" w:lineRule="auto"/>', r: `<w:b/><w:color w:val="${DARK}"/><w:sz w:val="60"/>` }) +
            style('Subtitle', 'Subtitle', { p: '<w:spacing w:after="900"/>', r: '<w:color w:val="595959"/><w:sz w:val="30"/>' }) +
            style('ContentsTitle', 'Contents Title', { p: '<w:spacing w:before="0" w:after="200"/>', r: `<w:b/><w:color w:val="${DARK}"/><w:sz w:val="32"/>` }) +
            style('TOC1', 'toc 1', { p: `<w:tabs><w:tab w:val="right" w:leader="dot" w:pos="${Math.round(165 * TWIP)}"/></w:tabs><w:spacing w:before="80" w:after="20"/>`, r: '<w:b/>', q: false, ui: 39 }) +
            style('TOC2', 'toc 2', { p: `<w:tabs><w:tab w:val="right" w:leader="dot" w:pos="${Math.round(165 * TWIP)}"/></w:tabs><w:spacing w:after="10"/><w:ind w:left="240"/>`, q: false, ui: 39 }) +
            style('Caption', 'caption', { p: '<w:keepLines/><w:spacing w:before="120" w:after="80"/>', r: `<w:b/><w:color w:val="${DARK}"/><w:sz w:val="18"/>` }) +
            style('TableText', 'Table Text', { p: '<w:spacing w:before="20" w:after="20" w:line="240" w:lineRule="auto"/>', r: '<w:sz w:val="17"/>' }) +
            style('AfterTable', 'After Table', { p: '<w:spacing w:after="80" w:line="160" w:lineRule="exact"/>', q: false }) +
            style('Picture', 'Picture', { p: '<w:spacing w:before="80" w:after="40" w:line="240" w:lineRule="auto"/>' }) +
            style('ListBullet', 'List Bullet', { p: '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="2"/></w:numPr><w:spacing w:after="60"/>' }) +
            style('Remark', 'Remark', { p: '<w:pBdr><w:left w:val="single" w:sz="24" w:space="8" w:color="2E75B6"/></w:pBdr><w:shd w:val="clear" w:color="auto" w:fill="EEF4FA"/><w:spacing w:before="60" w:after="60"/><w:ind w:left="200"/>' }) +
            style('Header', 'header', { p: '<w:spacing w:after="0"/>', r: '<w:color w:val="7F7F7F"/><w:sz w:val="17"/>', q: false }) + style('Footer', 'footer', { p: `<w:tabs><w:tab w:val="right" w:pos="${Math.round(165 * TWIP)}"/></w:tabs><w:spacing w:after="0"/>`, r: '<w:color w:val="7F7F7F"/><w:sz w:val="17"/>', q: false }) +
            '<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:uiPriority w:val="99"/><w:semiHidden/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="70" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="70" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>' +
            `<w:style w:type="table" w:customStyle="1" w:styleId="ReportTable"><w:name w:val="Report Table"/><w:basedOn w:val="TableNormal"/><w:tblPr><w:tblStyleRowBandSize w:val="1"/><w:tblBorders>${border('BFC9D4')}</w:tblBorders></w:tblPr>` +
            '<w:tblStylePr w:type="band2Horz"><w:tcPr><w:shd w:val="clear" w:color="auto" w:fill="F5F8FB"/></w:tcPr></w:tblStylePr></w:style></w:styles>';
        const level = (i, fmt, text, left, hang, more = '') => `<w:lvl w:ilvl="${i}"><w:start w:val="1"/><w:numFmt w:val="${fmt}"/>${more}<w:lvlText w:val="${text}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${left}" w:hanging="${hang}"/></w:pPr>${fmt === 'bullet' ? '<w:rPr><w:rFonts w:ascii="Symbol" w:hAnsi="Symbol" w:hint="default"/></w:rPr>' : ''}</w:lvl>`;
        const numbering = `${XML}<w:numbering ${NS}><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="multilevel"/>${[1, 2, 3].map((n) => level(n - 1, 'decimal', Array.from({ length: n }, (_, k) => `%${k + 1}`).join('.'), 600 + (n > 2 ? 150 : 0), 600 + (n > 2 ? 150 : 0), `<w:pStyle w:val="Heading${n}"/>`)).join('')}</w:abstractNum>` +
            `<w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="hybridMultilevel"/>${level(0, 'bullet', '\uF0B7', 360, 260)}</w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num><w:num w:numId="2"><w:abstractNumId w:val="1"/></w:num></w:numbering>`;
        const rel = (id, type, target) => `<Relationship Id="${id}" Type="${REL}/${type}" Target="${target}"/>`;
        const part = (name, inner) => `${XML}<w:${name} ${NS}>${inner}</w:${name}>`;
        const stamp = this.date.toISOString().replace(/\.\d+Z/, 'Z');
        return [
            { name: '[Content_Types].xml', data: `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>` +
                `${[['document', 'document.main'], ['styles', 'styles'], ['numbering', 'numbering'], ['settings', 'settings'], ['header1', 'header'], ['footer1', 'footer']].map(([f, t]) => `<Override PartName="/word/${f}.xml" ContentType="${OD}.${t}+xml"/>`).join('')}` +
                '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>' },
            { name: '_rels/.rels', data: `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rel('rId1', 'officeDocument', 'word/document.xml')}<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>` },
            { name: 'docProps/core.xml', data: `${XML}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">` +
                `<dc:title>${xmlText(this.title)}</dc:title><dc:subject>${xmlText(this.subject)}</dc:subject><dc:creator>${xmlText(this.author || 'Electrisim')}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${stamp}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${stamp}</dcterms:modified></cp:coreProperties>` },
            { name: 'word/_rels/document.xml.rels', data: `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rel('rIdStyles', 'styles', 'styles.xml')}${rel('rIdNumbering', 'numbering', 'numbering.xml')}${rel('rIdSettings', 'settings', 'settings.xml')}` +
                `${rel('rIdHeader', 'header', 'header1.xml')}${rel('rIdFooter', 'footer', 'footer1.xml')}${this.images.map((_, i) => rel(`rIdImage${i + 1}`, 'image', `media/image${i + 1}.png`)).join('')}</Relationships>` },
            { name: 'word/document.xml', data: `${XML}<w:document ${NS}><w:body>${body}${this._sectionXml(this.page)}</w:body></w:document>` },
            { name: 'word/styles.xml', data: styles },
            { name: 'word/numbering.xml', data: numbering },
            { name: 'word/settings.xml', data: `${XML}<w:settings ${NS}><w:zoom w:percent="100"/><w:defaultTabStop w:val="708"/><w:characterSpacingControl w:val="doNotCompress"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>` },
            { name: 'word/header1.xml', data: part('hdr', paragraph(run(this.headerText), 'Header')) },
            { name: 'word/footer1.xml', data: part('ftr', paragraph(`${run(this.title)}<w:r><w:tab/></w:r>${run('Page ')}${field('PAGE', '1')}${run(' of ')}${field('NUMPAGES', '1')}`, 'Footer')) },
            ...this.images.map((data, i) => ({ name: `word/media/image${i + 1}.png`, data }))
        ];
    }

    /** The .docx file as bytes. */
    async bytes(options = {}) {
        return zipFiles(this.files(), options);
    }
}
