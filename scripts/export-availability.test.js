/**
 * Offshore Wind Export Availability: the results dialog recalculates the TSO matrix in the browser when a
 * count, FR, MTTR or CDF is edited. Its formulas must give the same numbers as the backend
 * (export_availability_electrisim.py): AOD and FCU of the TSO procedure and the expected Dp of section 21.
 * The reference values below come from the backend functions aod_hours, fcu_percent and energy_availability.
 * The study must also be on the Simulate menu, in the Grid Connection group. The Excel workbook of the results window
 * must give the same numbers by its own formulas, carry the names the sheets rely on and be a valid .xlsx package.
 * Run: node scripts/export-availability.test.js
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { pathToFileURL } = require('url');

const webapp = path.join(__dirname, '../src/main/webapp');
let failed = 0;
function assert(cond, msg) {
    if (!cond) {
        failed++;
        console.error('FAIL:', msg);
    }
}
const close = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol;

/** The entries of a zip archive, checked against their CRC-32 and sizes. */
const CRC = new Uint32Array(256).map((_, k) => {
    let c = k;
    for (let i = 0; i < 8; i++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
});
const crc32 = (b) => {
    let c = 0xFFFFFFFF;
    for (const x of b) c = CRC[(c ^ x) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
};
function unzip(bytes) {
    const buf = Buffer.from(bytes);
    let e = buf.length - 22;
    while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--;
    assert(e >= 0, 'zip: end of central directory');
    const files = {};
    let p = buf.readUInt32LE(e + 16);
    for (let i = 0, count = buf.readUInt16LE(e + 10); i < count; i++) {
        assert(buf.readUInt32LE(p) === 0x02014b50, `zip: central directory entry ${i}`);
        const method = buf.readUInt16LE(p + 10);
        const crc = buf.readUInt32LE(p + 16);
        const csize = buf.readUInt32LE(p + 20);
        const usize = buf.readUInt32LE(p + 24);
        const nlen = buf.readUInt16LE(p + 28);
        const skip = nlen + buf.readUInt16LE(p + 30) + buf.readUInt16LE(p + 32);
        const off = buf.readUInt32LE(p + 42);
        const name = buf.toString('utf8', p + 46, p + 46 + nlen);
        assert(buf.readUInt32LE(off) === 0x04034b50, `zip: local header of ${name}`);
        const start = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28);
        const raw = buf.subarray(start, start + csize);
        const data = method === 8 ? zlib.inflateRawSync(raw) : Buffer.from(raw);
        assert(method === 0 || method === 8, `zip: ${name} stored or deflated`);
        assert(data.length === usize && crc32(data) === crc, `zip: size and CRC-32 of ${name}`);
        files[name] = data.toString('utf8');
        p += 46 + skip;
    }
    return files;
}

/** Elements open and close in order (the parts are written as text, so a slip in escaping would show here). */
function wellFormed(xml) {
    const stack = [];
    const re = /<(\/?)([A-Za-z_][\w:.-]*)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/g;
    const body = xml.replace(/^<\?xml[^>]*\?>/, '');
    if (/<(?![A-Za-z_/])/.test(body)) return false;
    let m;
    while ((m = re.exec(body))) {
        if (m[4]) continue;
        if (!m[1]) stack.push(m[2]);
        else if (stack.pop() !== m[2]) return false;
    }
    return stack.length === 0;
}

const unxml = (s) => (s == null ? s : s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&'));
const sheetNames = (files) => [...files['xl/workbook.xml'].matchAll(/<sheet name="([^"]+)"/g)].map((x) => unxml(x[1]));

/** A cell of a sheet: its formula and its value (cached for a formula). */
function cell(files, sheet, ref) {
    const xml = files[`xl/worksheets/sheet${sheetNames(files).indexOf(sheet) + 1}.xml`] || '';
    const c = xml.match(new RegExp(`<c r="${ref}"[^>]*?(?:/>|>(.*?)</c>)`));
    if (!c) return null;
    const inner = c[1] || '';
    const f = inner.match(/<f>([^<]*)<\/f>/);
    const v = inner.match(/<v>([^<]*)<\/v>/) || inner.match(/<t[^>]*>([^<]*)<\/t>/);
    return { formula: f ? unxml(f[1]) : null, value: v ? unxml(v[1]) : null };
}

/** The cell a defined name points at. */
function namedCell(files, name) {
    const def = files['xl/workbook.xml'].match(new RegExp(`<definedName name="${name}">([^<]+)</definedName>`));
    if (!def) return null;
    const [, sheet, col, row] = unxml(def[1]).match(/^'?(.+?)'?!\$([A-Z]+)\$(\d+)$/) || [];
    return { sheet, ref: `${col}${row}`, ...cell(files, sheet, `${col}${row}`) };
}

(async () => {
    // the modules in a temporary folder, the dialog without its DOM helpers, so the formulas load in node
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'elx-avail-'));
    fs.writeFileSync(path.join(tmp, 'package.json'), '{"type":"module"}');
    const copy = (rel, edit = (s) => s) => {
        const dest = path.join(tmp, rel);
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(dest, edit(fs.readFileSync(path.join(webapp, 'js/electrisim', rel), 'utf8')));
        return pathToFileURL(dest).href;
    };
    copy('exportAvailabilityMath.js');
    const writerUrl = copy('utils/xlsxWriter.js');
    const workbookUrl = copy('exportAvailabilityWorkbook.js');
    const dialogUrl = copy('dialogs/ExportAvailabilityResultsDialog.js', (s) => s
        .replace(/^import .*dialogStyles\.js(?:\?v=[^']*)?';\r?$/m, 'const attachBackdropCloseHandler = () => {}; const parkOverlayForCanvas = () => ({});')
        .replace(/globalThis\.ExportAvailabilityResultsDialog = .*$/m, ''));
    const m = await import(dialogUrl);
    const W = await import(workbookUrl);
    const XW = await import(writerUrl);

    // 1. AOD = (1 - MTBF*8760 / (MTBF*8760 + MTTR*24)) * 8760 and FCU = count * AOD * CDF / 8760 * 100
    const ref = [
        [0.000377, 65.0, 0.5880805180466586, 0.2984105834211418],   // offshore cable, per km
        [0.0046, 42.6, 4.700516402207358, 2.3851901209420006],      // 400 kV switchgear
        [0.0036, 46.5, 4.015758252242492, 2.0377222610779797],      // 275 kV switchgear
        [0.0055, 93.2, 12.28514694158326, 6.233870624432847],       // shunt reactor
        [0.00113, 26.5, 0.7186210435425133, 0.3646509589784048]     // 400 kV joint
    ];
    ref.forEach(([fr, mttr, aod, fcu]) => {
        assert(close(m.aodHours(fr, mttr), aod), `AOD of FR ${fr}, MTTR ${mttr}: ${m.aodHours(fr, mttr)} instead of ${aod}`);
        assert(close(m.fcuPercent(90, fr, mttr, 0.4939), fcu), `FCU of FR ${fr}, MTTR ${mttr}: ${m.fcuPercent(90, fr, mttr, 0.4939)} instead of ${fcu}`);
    });
    assert(m.aodHours(0, 65) === 0 && m.aodHours(0.001, 0) === 0, 'no failures or no repair time: no outage');
    assert(close(m.mtbfYears(0.000377), 1 / 0.000377) && m.mtbfYears(0) === null, 'MTBF = 1 / FR');

    // 2. Expected Dp over a Weibull wind distribution (section 21.1.2)
    const rows = [
        { count: 90, fr: 0.000377, mttr: 65.0, cdf: 0.4939 },
        { count: 1, fr: 0.0046, mttr: 42.6, cdf: 1.0 },
        { count: 2, fr: 0.0055, mttr: 93.2, cdf: 0.06 }
    ];
    const dp1 = m.expectedDp(rows, { mean_ms: 9.5, k: 2.2, cut_in_ms: 3, rated_ms: 11, cut_out_ms: 25 });
    const dp2 = m.expectedDp(rows, { mean_ms: 7.0, k: 1.8, cut_in_ms: 3.5, rated_ms: 12, cut_out_ms: 25 });
    assert(close(dp1, 99.81105044889313, 1e-6), `expected Dp at 9.5 m/s: ${dp1} instead of 99.81105044889313`);
    assert(close(dp2, 99.90135705301543, 1e-6), `expected Dp at 7 m/s: ${dp2} instead of 99.90135705301543`);
    assert(m.expectedDp(rows, null) === null, 'no wind data: no Dp');

    // 3. The study is on the Simulate menu, in the Grid Connection group, and loads its module
    const app = fs.readFileSync(path.join(webapp, 'js/app.min.js'), 'utf8');
    assert(/this\.put\("offshoreExportAvailability"/.test(app), 'the action offshoreExportAvailability exists');
    assert(/weakGridConnectionTB671 offshoreExportAvailability harmonicAnanalysis/.test(app), 'the menu lists it after Weak Grid Connection');
    assert(/import\('\.\/electrisim\/exportAvailability\.js(\?v=[^']*)?'\)/.test(app), 'the action loads exportAvailability.js');
    // index.html preloads app.min.js; the boot loader (CSP build) loads it.
    const index = fs.readFileSync(path.join(webapp, 'index.html'), 'utf8') +
        fs.readFileSync(path.join(webapp, 'js/electrisim/boot/appLoader.js'), 'utf8');
    const tags = index.match(/js\/app\.min\.js\?v=[^'"]+/g) || [];
    assert(tags.length === 2 && new Set(tags).size === 1, `one cache tag for app.min.js in index.html and appLoader.js: ${tags.join(', ')}`);

    // 4. The runner sends the study type the backend routes on, and never names the TSO otherwise
    const runner = fs.readFileSync(path.join(webapp, 'js/electrisim/exportAvailability.js'), 'utf8');
    assert(runner.includes("typ: 'OffshoreExportAvailability Parameters'"), 'study type of the backend route');
    ['js/electrisim/exportAvailability.js', 'js/electrisim/dialogs/ExportAvailabilityDialog.js',
        'js/electrisim/dialogs/ExportAvailabilityResultsDialog.js', 'js/electrisim/exportAvailabilityWorkbook.js',
        'js/electrisim/exportAvailabilityMath.js', 'js/electrisim/utils/xlsxWriter.js'].forEach((f) => {
        assert(!/\bPSE\b/.test(fs.readFileSync(path.join(webapp, f), 'utf8')), `${f} says "TSO"`);
    });

    // 4b. The dialog: the export voltage is found automatically, lines and transformers have their own loading limits,
    // the TSO's bays are never counted, a third data set and the choice of the CDF reference
    const dlg = fs.readFileSync(path.join(webapp, 'js/electrisim/dialogs/ExportAvailabilityDialog.js'), 'utf8');
    assert(/id: 'export_kv'[^}]*value: ''/.test(dlg) && !dlg.includes("'zu_min_kv'"), 'the lowest export voltage is automatic by default');
    assert(/id: 'max_loading_lines'[^}]*value: '100'/.test(dlg) && /id: 'max_loading_trafos'[^}]*value: '130'/.test(dlg) &&
        !dlg.includes("'max_loading_percent'"), 'loading limits: 100 % for lines, 130 % for transformers');
    assert(!dlg.includes('include_poc_bays'), 'no option to count the TSO bays at the connection point');
    assert(/value: 'lowest'/.test(dlg) && /id: 'cdf_basis'/.test(dlg) && /value: 'connection'/.test(dlg), 'lowest-FR data set and CDF reference');

    // 5. Excel workbook of the results window
    const dialogSrc = fs.readFileSync(path.join(webapp, 'js/electrisim/dialogs/ExportAvailabilityResultsDialog.js'), 'utf8');
    assert(dialogSrc.includes("'Download Excel'") && /import\('\.\.\/exportAvailabilityWorkbook\.js(\?v=[^']*)?'\)/.test(dialogSrc),
        'the results window has a Download Excel button that loads the workbook module');
    assert(XW.crc32(Buffer.from('123456789')) === 0xCBF43926, 'CRC-32 of the zip writer');
    assert(XW.colName(1) === 'A' && XW.colName(26) === 'Z' && XW.colName(27) === 'AA' && XW.colName(703) === 'AAA', 'column names');
    const day = new Date(2026, 11, 11, 9, 30);
    assert(W.workbookFileName('Offshore wind farm 900 MW.drawio', day) === 'export-system-availability-Offshore-wind-farm-900-MW-2026-12-11.xlsx',
        `file name: ${W.workbookFileName('Offshore wind farm 900 MW.drawio', day)}`);
    assert(W.workbookFileName('', day) === 'export-system-availability-2026-12-11.xlsx', 'file name without a diagram');

    // a small export system: 2 export cables, the cable halves the export, a busbar takes it all, a reactor a little
    const study = () => ({
        summary: {
            poc: 'Bus 400 kV TSO', connection_mw: 900, installed_mw: 900, p_intact_mw: 800, export_cables: 2, data_set: 'tso',
            intact_status: 'limited', intact_detail: 'at higher output: export cable loaded 100.4 %', load_flows: 12,
            newton_raphson_runs: 40, seconds: 1.2, critical: [{ device: 'Switchgear 400 kV', count: 1, mtbf: 217.4, mttr: 42.6, cdf: 1 }]
        },
        sections: { pp_sl: 'Connection point (PP) to onshore substation (SL)', sl: 'Onshore substation (SL)', zu_sea: 'Export cable SL–SM, offshore section' },
        devices: [
            { key: 'cable_sea', section: 'zu_sea', device: 'Cable 275 kV, offshore', kv: 275, unit: 'km', count: 90, fr: 0.000377, mttr: 65, cdf: 0.5,
                export_cable: true, outages: ['c1', 'c2'], outage_counts: { c1: 90, c2: 90 }, fr_source: 'CIGRE TB 815', mttr_source: 'OFGEM' },
            { key: 'sw_400', section: 'sl', device: 'Switchgear 400 kV', kv: 400, unit: 'pcs', count: 1, fr: 0.0046, mttr: 42.6, cdf: 1,
                export_cable: false, outages: ['b1'], outage_counts: { b1: 1 } },
            { key: 'reactor', section: 'sl', device: 'Shunt reactor 275 kV', kv: 275, unit: 'pcs', count: 2, fr: 0.0055, mttr: 93.2, cdf: 0.04,
                export_cable: false, outages: ['r1'], outage_counts: { r1: 1 } },
            { key: 'statcom', section: 'other', section_label: 'Other devices (not on the TSO list)', device: 'STATCOM 275 kV', kv: 275, unit: 'pcs',
                count: 1, fr: null, mttr: null, cdf: 0.003, export_cable: false }
        ],
        cases: [
            { id: 'c1', label: 'Export cable 1', kind: 'circuit', status: 'curtailed', p_max_mw: 400, in_zu: true, max_loading_percent: 100 },
            { id: 'c2', label: 'Export cable 2', kind: 'circuit', status: 'curtailed', p_max_mw: 400, in_zu: true },
            { id: 'b1', label: 'Busbar 400 kV', kind: 'bus', status: 'lost', p_max_mw: 0, in_zu: true },
            { id: 'r1', label: 'Shunt reactor 1', kind: 'shunt', status: 'curtailed', p_max_mw: 768, in_zu: true },
            { id: 'poc', label: 'Busbar Bus 400 kV TSO', kind: 'bus', status: 'lost', p_max_mw: 0, in_zu: false }
        ],
        energy: { mean_ms: 9.5, k: 2.2, cut_in_ms: 3, rated_ms: 11, cut_out_ms: 25 },
        data_sets: {
            cable_sea: { label: 'Cable 275 kV, offshore', section: 'zu_sea', unit: 'km', export_cable: true, in_matrix: true,
                tso: [0.000377, 65, 'CIGRE TB 815', 'OFGEM'], cigre: [0.00103, 105, 'CIGRE TB 815', 'CIGRE TB 815'] },
            sw_400: { label: 'Switchgear 400 kV', section: 'sl', unit: 'pcs', export_cable: false, in_matrix: true,
                tso: [0.0046, 42.6, 'DNV', 'TSO'], cigre: [0.004413, 42.6, 'CIGRE TB 947', 'TSO'] },
            reactor: { label: 'Shunt reactor 275 kV', section: 'sl', unit: 'pcs', export_cable: false, in_matrix: true,
                tso: [0.0055, 93.2, 'DNV', 'TSO'], cigre: [0.0004, 93.2, 'CIGRE TB 939', 'TSO'] }
        },
        inputs: [{ key: 'connection_mw', group: 'Export system', name: 'Connection capacity', value: 900, unit: 'MW', note: '' },
            { key: 'wind_mean_ms', group: 'Energy estimate', name: 'Mean wind speed at hub height', value: 9.5, unit: 'm/s', note: '' },
            { key: 'weibull_k', group: 'Energy estimate', name: 'Weibull shape factor k', value: 2.2, unit: '', note: '' },
            { key: 'cut_in_ms', group: 'Energy estimate', name: 'Cut-in wind speed', value: 3, unit: 'm/s', note: '' },
            { key: 'rated_ms', group: 'Energy estimate', name: 'Rated wind speed', value: 11, unit: 'm/s', note: '' },
            { key: 'cut_out_ms', group: 'Energy estimate', name: 'Cut-out wind speed', value: 25, unit: 'm/s', note: '' }],
        elements: [{ type: 'Export cable', name: 'Offshore 275kV <3x1600> & "Cu"', connection: 'Export cable 1', between: 'Bus A – Bus B', kv: 275,
            length_km: 90, parallel: 1, rating_mva: 450.2, max_i_ka: 0.945 }],
        chains: [{ label: 'Export cable 1', kind: 'export', span: 'Bus A – Bus B', km: 90, parallel: 1, lines: [{ name: 'Offshore', km: 90, site: 'sea', max_i_ka: 0.945 }] }],
        substations: [{ bus: 'Bus A', role: 'sm', systems: 1, bays: ['Export cable 1'], kv: 275, counted: true }],
        assumptions: ['Busbars: single.'],
        warnings: ['With all devices in service the export system carries 800.0 MW of 900.0 MW.']
    });
    const fcuSum = (rows) => rows.reduce((a, r) => a + m.fcuPercent(r.count, r.fr, r.mttr, r.cdf), 0);
    const cableSum = (rows) => rows.filter((r) => r.export_cable).reduce((a, r) => a + m.fcuPercent(r.count, r.fr, r.mttr, r.cdf), 0);
    const num = (c) => Number(c && c.value);

    // 5a. as calculated: both criteria pass, the busbar outage breaks the limit of section 24
    const A = study();
    const builtA = W.buildExportAvailabilityWorkbook(A, { dataSet: 'calc', fileName: 'test.drawio', date: day });
    const vA = builtA.values;
    const fA = unzip(await builtA.workbook.bytes());
    assert(close(vA.fcuTotal, fcuSum(A.devices), 1e-12) && close(vA.availability, 100 - fcuSum(A.devices), 1e-12),
        `workbook availability ${vA.availability} = the dialog's ${100 - fcuSum(A.devices)}`);
    assert(close(vA.partialAvailability, 100 - fcuSum(A.devices) + cableSum(A.devices), 1e-12), 'criterion 2 availability');
    assert(vA.criterion1 === 98.84 && vA.criterion2 === 99 && vA.limit24Mw === 600, 'limits with more than one export cable');
    assert(vA.criterion1Pass && vA.criterion2Pass && vA.worstLossMw === 800 && !vA.section24Pass && !vA.requirementsMet,
        'criteria pass, section 24 fails on the busbar (the connection point bus is not counted)');
    assert(close(vA.dpExpected, m.expectedDp(A.devices, A.energy), 1e-9), `expected Dp ${vA.dpExpected} = the dialog's ${m.expectedDp(A.devices, A.energy)}`);
    assert(vA.edits === 0, 'nothing edited');

    const parts = ['[Content_Types].xml', '_rels/.rels', 'docProps/app.xml', 'docProps/core.xml', 'xl/workbook.xml',
        'xl/_rels/workbook.xml.rels', 'xl/styles.xml', ...[1, 2, 3, 4, 5, 6, 7, 8].map((i) => `xl/worksheets/sheet${i}.xml`)];
    assert(parts.every((p) => p in fA) && Object.keys(fA).length === parts.length, `package parts: ${Object.keys(fA).join(', ')}`);
    Object.entries(fA).forEach(([name, xml]) => {
        assert(xml.startsWith('<?xml') && wellFormed(xml), `${name} is well-formed XML`);
        assert(!/\bPSE\b/.test(xml), `${name} says "TSO"`);
    });
    parts.filter((p) => p.startsWith('xl/worksheets/')).forEach((p) => {
        assert(fA['[Content_Types].xml'].includes(`PartName="/${p}"`), `${p} has a content type`);
    });
    assert(sheetNames(fA).join('|') === 'Summary|Inputs|TSO matrix|Outage cases|Failure data|Energy Dp|Export system|Assumptions',
        `sheets: ${sheetNames(fA).join(', ')}`);
    assert(/<calcPr [^>]*fullCalcOnLoad="1"/.test(fA['xl/workbook.xml']), 'Excel recalculates the workbook on opening');
    assert(fA['xl/worksheets/sheet7.xml'].includes('Offshore 275kV &lt;3x1600&gt; &amp; "Cu"'), 'names with < > & are escaped');

    const nm = (k) => namedCell(fA, k);
    ['Pconn', 'Pinstalled', 'Pref', 'Pintact', 'CDFBasis', 'Pcdf', 'ExportCables', 'Life', 'DpBase', 'DpLow', 'LowYears', 'Crit1Limit', 'Crit2Limit',
        'LossShare', 'IncidentMW', 'Limit24', 'WindMean', 'WeibullK', 'CutIn', 'Rated', 'CutOut', 'FCUtotal', 'FCUcable',
        'Availability', 'Crit1Result', 'PartialAvailability', 'Crit2Result', 'WorstLoss24', 'Section24Result', 'WeibullC',
        'WindStep', 'WSum', 'DpExpected'].forEach((k) => assert(nm(k) && nm(k).value != null, `defined name ${k} with a value`));
    assert(nm('Crit1Limit').formula === '((Life-LowYears)*DpBase+LowYears*DpLow)/Life' && close(num(nm('Crit1Limit')), 98.84, 1e-12),
        'criterion 1 limit from the named inputs');
    assert(nm('Limit24').formula === 'IF(ExportCables>1,MIN(LossShare*Pconn,IncidentMW),IncidentMW)' && num(nm('Limit24')) === 600,
        'section 24 limit from the named inputs');
    assert(nm('FCUtotal').formula === 'SUM($L$5:$L$8)' || nm('FCUtotal').formula === 'SUM(L5:L8)', `ΣFCU over the matrix: ${nm('FCUtotal').formula}`);
    assert(close(num(nm('Availability')), vA.availability, 1e-12) && nm('Availability').formula === '100-FCUtotal', 'cached availability');
    assert(close(num(nm('PartialAvailability')), vA.partialAvailability, 1e-12), 'cached criterion 2 availability');
    assert(nm('Crit1Result').value === 'PASS' && nm('Crit2Result').value === 'PASS' && nm('Section24Result').value === 'FAIL', 'cached results');
    assert(num(nm('WorstLoss24')) === 800 && close(num(nm('DpExpected')), vA.dpExpected, 1e-12), 'cached loss and Dp');
    assert(Math.abs(num(nm('WSum')) - 1) < 1e-5, `Weibull weights sum to 1: ${nm('WSum').value}`);

    const mxCell = (ref) => cell(fA, 'TSO matrix', ref);
    assert(mxCell('L5').formula === 'E5*K5/8760*100' && mxCell('K5').formula === 'I5*J5', 'FCU = count · EOD / 8760 · 100, EOD = AOD · CDF');
    assert(mxCell('I5').formula === 'IF(AND(F5>0,H5>0),(1-G5*8760/(G5*8760+H5*24))*8760,0)' && close(num(mxCell('I5')), m.aodHours(0.000377, 65), 1e-12),
        'AOD formula of the TSO procedure');
    assert(mxCell('J5').formula === "'Outage cases'!$G$5" && mxCell('J7').formula === "'Outage cases'!$G$8", 'CDF linked to its outage case');
    assert(mxCell('J8').formula === null && num(mxCell('J8')) === 0.003, 'a CDF without an outage case is a value');
    assert(cell(fA, 'Outage cases', 'G5').formula === 'IF(Pcdf>0,MIN(1,MAX(0,1-D5/Pcdf)),1)' && num(cell(fA, 'Outage cases', 'G5')) === 0.5,
        'CDF = 1 − P with the device out / P with all devices in service');
    assert(nm('CDFBasis').value === 'capability' && nm('Pcdf').formula === 'IF(CDFBasis="connection capacity",Pref,Pintact)' &&
        num(nm('Pcdf')) === 800, 'the CDF against the capability with all devices in service');
    assert(cell(fA, 'Outage cases', 'I9').formula === 'IF(H9="yes",F9,0)' && num(cell(fA, 'Outage cases', 'I9')) === 0,
        'the connection point bus is left out of section 24');
    const enXml = fA['xl/worksheets/sheet6.xml'];
    assert(enXml.includes('EXP(-((A') && !/EXP\(-\(A/.test(enXml), 'Weibull weight: the minus applies after the power (Excel binds -x^k as (-x)^k)');
    const verdictA = cell(fA, 'Summary', 'A5');
    assert(verdictA.formula === 'IF(AND(G9="PASS",G10="PASS",G11="PASS"),"REQUIREMENTS MET","REQUIREMENTS NOT MET")' &&
        verdictA.value === 'REQUIREMENTS NOT MET', `summary verdict: ${verdictA.value}`);
    assert(cell(fA, 'Summary', 'G9').value === 'PASS' && cell(fA, 'Summary', 'G10').value === 'PASS' &&
        cell(fA, 'Summary', 'G11').value === 'FAIL' && cell(fA, 'Summary', 'G12').value === 'PASS', 'summary results of the requirements');
    assert(cell(fA, 'Summary', 'E17').value === '1' && cell(fA, 'Summary', 'G17').value === 'listed', 'one device stops the whole export');

    // 5b. the busbar outage left out of section 24: every requirement met
    const B = study();
    B.cases[2].in_zu = false;
    const builtB = W.buildExportAvailabilityWorkbook(B, { date: day });
    const fB = unzip(await builtB.workbook.bytes({ compress: false }));
    assert(builtB.values.requirementsMet && builtB.values.worstLossMw === 400, 'requirements met with the largest loss 400 MW');
    assert(cell(fB, 'Summary', 'A5').value === 'REQUIREMENTS MET', 'summary verdict: requirements met');

    // 5c. values edited in the results window: the workbook follows them and marks them
    const C = study();
    const rowsC = C.devices.map((d) => ({ ...d }));
    rowsC[0].fr = 0.001;
    rowsC[2].cdf = 0.2;
    const builtC = W.buildExportAvailabilityWorkbook(C, { rows: rowsC, dataSet: 'calc', date: day });
    const fC = unzip(await builtC.workbook.bytes());
    assert(builtC.values.edits === 2 && close(builtC.values.availability, 100 - fcuSum(rowsC), 1e-12), 'edited FR and CDF counted');
    assert(!builtC.values.criterion1Pass === (100 - fcuSum(rowsC) < 98.84), 'criterion 1 on the edited values');
    assert(cell(fC, 'TSO matrix', 'R5').value === 'FR 0.000377 → 0.001' && cell(fC, 'TSO matrix', 'J7').formula === null &&
        num(cell(fC, 'TSO matrix', 'J7')) === 0.2, 'edits listed; an edited CDF is no longer linked');

    // 5d. CIGRE data chosen in the results window: the CIGRE values are no edits
    const D = study();
    const rowsD = D.devices.map((d) => {
        const ds = D.data_sets[d.key];
        return ds ? { ...d, fr: ds.cigre[0], mttr: ds.cigre[1] } : { ...d };
    });
    const builtD = W.buildExportAvailabilityWorkbook(D, { rows: rowsD, dataSet: 'cigre', date: day });
    assert(builtD.values.edits === 0 && close(builtD.values.availability, 100 - fcuSum(rowsD), 1e-12), 'CIGRE data set');

    // 5e. one export cable and no wind data: the limits of one export cable, no Energy Dp sheet
    const E = study();
    E.summary.export_cables = 1;
    delete E.energy;
    E.inputs = E.inputs.slice(0, 1);
    const builtE = W.buildExportAvailabilityWorkbook(E, { date: day });
    const fE = unzip(await builtE.workbook.bytes());
    assert(builtE.values.criterion1 === 96.8 && builtE.values.criterion2 === 98 && builtE.values.limit24Mw === 1100 &&
        builtE.values.dpExpected === null, 'limits with one export cable');
    assert(!sheetNames(fE).includes('Energy Dp') && sheetNames(fE).length === 7 && namedCell(fE, 'DpExpected') === null,
        'no Energy Dp sheet without wind data');
    assert(close(num(namedCell(fE, 'Crit1Limit')), 96.8, 1e-12) && cell(fE, 'Summary', 'G15').value === 'n/a', 'one export cable in the sheets');

    // 5f. the CDF against the connection capacity (TSO procedure): 900 MW, the intact system carries 800 MW
    const F = study();
    F.summary.cdf_basis = 'connection';
    F.summary.p_ref_mw = 900;
    F.devices[0].cdf = 1 - 400 / 900;
    F.devices[2].cdf = 1 - 768 / 900;
    F.devices.push({ key: 'sw_400', section: 'sl', device: 'Switchgear 400 kV', kv: 400, unit: 'pcs', count: 2, fr: 0.0046, mttr: 42.6,
        cdf: 1 - 800 / 900, export_cable: false, outages: [], comment: 'double busbar' });
    const builtF = W.buildExportAvailabilityWorkbook(F, { date: day });
    const fF = unzip(await builtF.workbook.bytes());
    assert(close(builtF.values.availability, 100 - fcuSum(F.devices), 1e-12), `connection capacity: availability ${builtF.values.availability}`);
    assert(namedCell(fF, 'CDFBasis').value === 'connection capacity' && num(namedCell(fF, 'Pcdf')) === 900, 'Pcdf is the connection capacity');
    assert(close(num(cell(fF, 'Outage cases', 'G5')), 1 - 400 / 900, 1e-12) && cell(fF, 'TSO matrix', 'J5').formula === "'Outage cases'!$G$5",
        'the cable CDF against the connection capacity, still linked to its case');
    assert(cell(fF, 'TSO matrix', 'J9').formula === 'IF(Pcdf>0,MIN(1,MAX(0,1-Pintact/Pcdf)),0)' && close(num(cell(fF, 'TSO matrix', 'J9')), 1 / 9, 1e-12),
        'a device without an outage case carries the shortfall of the intact system');

    // 5g. the lowest failure rate of the two sets chosen in the results window: no edits
    const G = study();
    Object.values(G.data_sets).forEach((d) => {
        d.lowest = d.cigre[0] < d.tso[0] ? d.cigre : d.tso;
    });
    const rowsG = G.devices.map((d) => {
        const ds = G.data_sets[d.key];
        return ds ? { ...d, fr: ds.lowest[0], mttr: ds.lowest[1] } : { ...d };
    });
    const builtG = W.buildExportAvailabilityWorkbook(G, { rows: rowsG, dataSet: 'lowest', date: day });
    const fG = unzip(await builtG.workbook.bytes());
    assert(builtG.values.edits === 0 && close(builtG.values.availability, 100 - fcuSum(rowsG), 1e-12), 'lowest-FR data set');
    assert(cell(fG, 'Failure data', 'S4').value === 'Lowest FR: set and source' && num(cell(fG, 'Failure data', 'P7')) === 0.0004,
        'the Failure data sheet lists the lowest-FR set');
    assert(/Lowest failure rate/.test(cell(fG, 'Inputs', 'B' + [...Array(80).keys()].find((k) => (cell(fG, 'Inputs', `A${k}`) || {}).value === 'Failure data in the TSO matrix'))?.value || ''),
        'the Inputs sheet names the lowest-FR set');

    fs.rmSync(tmp, { recursive: true, force: true });
    if (failed) {
        console.error(`${failed} check(s) failed`);
        process.exit(1);
    }
    console.log('export-availability: all checks passed');
})();
