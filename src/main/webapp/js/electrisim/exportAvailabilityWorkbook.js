// exportAvailabilityWorkbook.js - the Excel report of the Offshore Wind Export Availability study. Sheets:
// Summary (each requirement with its required and achieved value and PASS / FAIL, by formula), Inputs (named
// values the formulas use), TSO matrix (count, FR, MTBF, MTTR, AOD, CDF, EOD, FCU as live formulas), Outage
// cases (the load flow behind each CDF and the loss of section 24), Failure data (TSO and CIGRE values with their
// sources, and the lower failure rate of the two), Energy Dp (expected operational availability of section 21), Export system and Assumptions.
// Requirements: chapter 3 of Dz.U. 2022 poz. 1257 and the TSO procedure for verifying the design availability.
import { XlsxWorkbook, XLSX_MIME, absRef, rangeRef, quoteSheet } from './utils/xlsxWriter.js?v=ef7f379497';
import { HOURS, WIND_STEP_MS, aodHours, windBins, energyShareLost } from './exportAvailabilityMath.js?v=00193793ea';

const SHEET = {
    summary: 'Summary',
    inputs: 'Inputs',
    matrix: 'TSO matrix',
    cases: 'Outage cases',
    data: 'Failure data',
    energy: 'Energy Dp',
    system: 'Export system',
    notes: 'Assumptions'
};

const DATA_SET_LABEL = {
    calc: 'As calculated', tso: 'TSO reference values', cigre: 'Latest CIGRE surveys',
    lowest: 'Lowest failure rate of the TSO and CIGRE sets'
};
const STATUS_TEXT = { full: 'Full output', curtailed: 'Curtailed', lost: 'No export', blocked: 'No export' };
const KIND_TEXT = {
    circuit: 'Cable connection', bus: 'Busbar', switch: 'Bus coupler', trafo: 'Transformer', trafo3w: 'Transformer',
    smtrafo: 'Offshore substation transformer', shunt: 'Shunt reactor', ssc: 'STATCOM', svc: 'SVC'
};
const ROLE_TEXT = {
    poc: 'Connection point (TSO)', sl_hv: 'Onshore substation, HV', sl_lv: 'Onshore substation, export cable side',
    sub: 'Intermediate substation', sm: 'Offshore substation', on: 'Onshore substation', off: 'Offshore substation'
};
const CHAIN_TEXT = {
    export: 'Export cable', circuit: 'Export cable', ppsl: 'Connection point to onshore substation',
    interlink: 'Interlink between offshore substations'
};
const SITE_TEXT = { land: 'onshore', ppsl: 'onshore', sea: 'offshore' };
const WIND_NAMES = { wind_mean_ms: 'WindMean', weibull_k: 'WeibullK', cut_in_ms: 'CutIn', rated_ms: 'Rated', cut_out_ms: 'CutOut' };

const COLOR = {
    title: '1F3864', grey: '595959', head: 'D9E1F2', headLine: '8EA9DB', band: 'E7ECF5', input: 'FFF2CC',
    flow: 'DDEBF7', edited: 'F8CBAD', passFill: 'C6EFCE', passFont: '006100', failFill: 'FFC7CE', failFont: '9C0006',
    link: '0563C1', line: '808080'
};
const FMT = {
    fr: '0.000000', mtbf: '0.0', mttr: '0.0', aod: '0.000', cdf: '0.0000', eod: '0.000', fcu: '0.0000', pct: '0.000',
    pct2: '0.00', mw: '0.0', pu: '0.0000', share: '0.0%', ms: '0.00', q: '0.00000000', w: '0.000000000', int: '0',
    atLeastPct: '"≥ "0.00', atMostMw: '"≤ "0.0', atLeastMw: '"≥ "0.0'
};

function S(extra = {}) {
    return { valign: 'top', ...extra, font: { size: 10, ...(extra.font || {}) } };
}

const ST = {
    title: { font: { bold: true, size: 16, color: COLOR.title }, valign: 'center' },
    subtitle: S({ font: { italic: true, color: COLOR.grey }, wrap: true }),
    head: S({ font: { bold: true }, fill: COLOR.head, wrap: true, valign: 'center', border: { bottom: 'thin', color: COLOR.headLine } }),
    band: S({ font: { bold: true, size: 11, color: COLOR.title }, fill: COLOR.band }),
    text: S(),
    bold: S({ font: { bold: true } }),
    wrap: S({ wrap: true }),
    note: S({ font: { size: 9, color: COLOR.grey }, wrap: true }),
    line: S({ font: { size: 9, color: COLOR.grey } }),
    center: S({ align: 'center' }),
    link: S({ font: { color: COLOR.link, underline: true } }),
    result: S({ font: { bold: true }, align: 'center', border: 'thin' }),
    verdict: { font: { bold: true, size: 18 }, align: 'center', valign: 'center', border: { top: 'medium', bottom: 'medium', left: 'medium', right: 'medium', color: COLOR.line } }
};

/** A number cell: calculated (white), input (yellow), from the load flows (blue), changed in the results window (orange). */
function numStyle(fmt, kind = 'calc', extra = {}) {
    const fill = { input: COLOR.input, flow: COLOR.flow, edited: COLOR.edited }[kind];
    return S({ numFmt: fmt, ...(fill ? { fill, border: 'thin' } : {}), ...extra });
}

function totalStyle(fmt) {
    return S({ font: { bold: true }, numFmt: fmt, border: { top: 'thin', color: COLOR.line } });
}

const PASS_FAIL = [
    { type: 'cellIs', operator: 'equal', formula: '"PASS"', style: { font: { bold: true, color: COLOR.passFont }, fill: COLOR.passFill } },
    { type: 'cellIs', operator: 'equal', formula: '"FAIL"', style: { font: { bold: true, color: COLOR.failFont }, fill: COLOR.failFill } }
];

function n(v) {
    if (v == null || v === '') return null;
    const x = Number(v);
    return Number.isFinite(x) ? x : null;
}

function pad(x) {
    return String(x).padStart(2, '0');
}

function stamp(d) {
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function workbookFileName(fileName, date = new Date()) {
    const base = String(fileName || '').replace(/\.(drawio|xml|json|xlsx)$/i, '')
        .replace(/[^A-Za-z0-9._ -]+/g, '').trim().replace(/\s+/g, '-').slice(0, 60);
    return `export-system-availability${base ? `-${base}` : ''}-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.xlsx`;
}

/**
 * Build the workbook. results: the study result. opts: { rows (the TSO matrix as shown, possibly edited),
 * dataSet ('calc' | 'tso' | 'cigre' | 'lowest', as chosen in the results window), fileName, date }.
 */
export function buildExportAvailabilityWorkbook(results, opts = {}) {
    const res = results || {};
    const s = res.summary || {};
    const original = res.devices || [];
    const rows = (opts.rows || original).map((r) => ({ ...r }));
    const dataSet = opts.dataSet || 'calc';
    const date = opts.date || new Date();
    const sections = res.sections || {};
    const cases = res.cases || [];
    const energy = res.energy || null;

    const conn = n(s.connection_mw) ?? 0;
    const installed = n(s.installed_mw) ?? n(s.p_ref_mw) ?? conn;
    const pref = Math.min(conn, installed);
    const pintact = n(s.p_intact_mw) ?? 0;
    // the CDF against the capability with all devices in service, or against the connection capacity (TSO procedure)
    const basisConn = s.cdf_basis === 'connection';
    const pcdf = basisConn ? pref : pintact;
    const nExp = n(s.export_cables) ?? 0;
    const multi = nExp > 1;
    const dpBase = multi ? 99 : 98;
    const dpLow = multi ? 97 : 83;
    const c1 = ((25 - 2) * dpBase + 2 * dpLow) / 25;
    const c2 = dpBase;
    const lim24 = multi ? Math.min((2 / 3) * conn, 1100) : 1100;
    const dataLabel = dataSet === 'calc'
        ? `${DATA_SET_LABEL[s.data_set] || s.data_set || ''} (as calculated)`
        : `${DATA_SET_LABEL[dataSet]} (chosen in the results window; the load flows do not depend on it)`;

    const wb = new XlsxWorkbook({
        title: 'Offshore wind export system availability',
        subject: 'Dz.U. 2022 poz. 1257, chapter 3, and the TSO procedure for verifying the design availability',
        creator: 'Electrisim',
        footer: 'Electrisim - Offshore wind export system availability',
        created: date
    });
    const keys = ['summary', 'inputs', 'matrix', 'cases', 'data', ...(energy ? ['energy'] : []), 'system', 'notes'];
    const sh = {};
    keys.forEach((k) => {
        sh[k] = wb.sheet(SHEET[k]);
    });
    sh.summary.tabColor = '1F3864';
    sh.inputs.tabColor = 'BF8F00';
    sh.matrix.tabColor = '2F75B5';
    const X = (k, r, c) => `${quoteSheet(SHEET[k])}!${absRef(r, c)}`;
    const XR = (k, r1, c1_, r2, c2_) => `${quoteSheet(SHEET[k])}!${rangeRef(r1, c1_, r2, c2_, true)}`;
    const linkTo = (k) => `${quoteSheet(SHEET[k])}!A1`;

    function header(ws, r, titles, height = 30) {
        titles.forEach((t, i) => ws.set(r, i + 1, t, ST.head));
        ws.height(r, height);
    }

    function band(ws, r, text, width) {
        ws.set(r, 1, text, ST.band);
        for (let c = 2; c <= width; c++) ws.set(r, c, '', ST.band);
    }

    // ------------------------------------------------------------------ which matrix values were changed
    const caseById = new Map(cases.map((c) => [c.id, c]));
    const CASE_R0 = 5;
    const caseRow = new Map(cases.map((c, k) => [c.id, CASE_R0 + k]));
    const caseCdf = (c) => {
        const p = n(c.p_max_mw);
        if (p == null) return null;
        return pcdf > 0 ? Math.min(1, Math.max(0, 1 - p / pcdf)) : 1;
    };
    // a device whose outage has no load flow of its own (a busbar of a double busbar, an auxiliary bay) costs
    // nothing against the capability, but the shortfall of the intact system against the connection capacity
    const noCaseCdf = basisConn && pref > 0 ? Math.min(1, Math.max(0, 1 - pintact / pref)) : 0;
    const reference = (i) => {
        const o = original[i] || rows[i];
        if (dataSet === 'calc') return o;
        const d = (res.data_sets || {})[rows[i].key]?.[dataSet];
        return d ? { ...o, fr: d[0], mttr: d[1] } : o;
    };
    const changed = (i, field) => Math.abs((Number(rows[i][field]) || 0) - (Number(reference(i)[field]) || 0)) > 1e-12;
    let editCount = 0;

    // ------------------------------------------------------------------ Inputs
    const inp = sh.inputs;
    inp.width(1, 58).width(2, 26).width(3, 8).width(4, 16).width(5, 100);
    inp.set(1, 1, 'Study inputs', ST.title);
    inp.height(1, 26);
    inp.set(2, 1, 'Values with a name are used by the formulas of the other sheets: change one here and the workbook follows. ' +
        'Yellow: inputs. Blue: results of the load flows of the study. White: calculated.', ST.subtitle);
    inp.merge(2, 1, 2, 5);
    inp.height(2, 28);
    let r = 4;
    header(inp, r++, ['Parameter', 'Value', 'Unit', 'Name in formulas', 'Source or note']);
    const named = {};
    const put = (name, label, value, unit, note, style, formula) => {
        inp.set(r, 1, label, ST.wrap);
        if (formula) inp.formula(r, 2, formula, value, style);
        else inp.set(r, 2, value, style);
        inp.set(r, 3, unit || '', ST.text);
        if (name) {
            inp.set(r, 4, name, ST.note);
            wb.defineName(name, inp, absRef(r, 2));
            named[name] = value;
        }
        inp.set(r, 5, note || '', ST.note);
        r++;
    };
    band(inp, r++, 'Connection and export capability', 5);
    put('Pconn', 'Connection capacity', conn, 'MW', s.connection_source || '', numStyle(FMT.mw, 'input'));
    put('Pinstalled', 'Installed power of the wind turbines', installed, 'MW', 'from the diagram', numStyle(FMT.mw, 'flow'));
    put('Pref', 'Reference output = MIN(connection capacity, installed power)', pref, 'MW',
        'the wind farm at 100 % of the connection capacity', numStyle(FMT.mw), 'MIN(Pconn,Pinstalled)');
    put('Pintact', 'Export capability with all devices in service', pintact, 'MW',
        s.intact_status === 'full' ? 'load flow: the full reference output' : `load flow: ${s.intact_detail || 'limited'}`,
        numStyle(FMT.mw, 'flow'));
    inp.validate(`B${r}`, { type: 'list', f1: '"connection capacity,capability"', title: 'CDF', error: 'Choose connection capacity or capability.' });
    put('CDFBasis', 'The CDF is measured against', basisConn ? 'connection capacity' : 'capability', '',
        'type "connection capacity" (the TSO procedure) or "capability" (the export capability with all devices in service)',
        numStyle('General', 'input'));
    put('Pcdf', 'Reference of the CDF', pcdf, 'MW', 'Pref for "connection capacity", Pintact for "capability"',
        numStyle(FMT.mw), 'IF(CDFBasis="connection capacity",Pref,Pintact)');
    put('ExportCables', 'Export cables between the onshore and the offshore substations', nExp, '',
        'parallel circuits counted; more than one sets the requirements for more than one export cable', numStyle(FMT.int, 'flow'));
    r++;
    band(inp, r++, 'Requirements of Dz.U. 2022 poz. 1257 (chapter 3) and the TSO procedure', 5);
    put('Life', 'Design life of the export system (section 16)', 25, 'years', '', numStyle(FMT.int, 'input'));
    put('DpBase', 'Minimum operational availability Dp in a year (section 20)', dpBase, '%',
        '99 % with more than one export cable, 98 % with one', numStyle(FMT.pct2), 'IF(ExportCables>1,99,98)');
    put('DpLow', 'Lower Dp allowed twice in the design life (section 20)', dpLow, '%',
        '97 % with more than one export cable, 83 % with one', numStyle(FMT.pct2), 'IF(ExportCables>1,97,83)');
    put('LowYears', 'Years allowed at the lower Dp (section 20)', 2, 'years', '', numStyle(FMT.int, 'input'));
    put('Crit1Limit', 'Criterion 1 of the TSO procedure: minimum design availability', c1, '%',
        'the 25-year average of the yearly minimum: ((life − 2) × Dp + 2 × lower Dp) / life', numStyle(FMT.pct2),
        '((Life-LowYears)*DpBase+LowYears*DpLow)/Life');
    put('Crit2Limit', 'Criterion 2 of the TSO procedure: minimum with the export cable line counted as available', c2, '%',
        'the yearly minimum Dp', numStyle(FMT.pct2), 'DpBase');
    put('LossShare', 'Largest share of the connection capacity one outage may take (section 24)', 2 / 3, '',
        'applies with more than one connection between the wind farm and the connection point', numStyle(FMT.pu, 'input'), '2/3');
    put('IncidentMW', 'Largest export one outage may take in any case (section 24)', 1100, 'MW', '', numStyle(FMT.mw, 'input'));
    put('Limit24', 'Limit on the export lost after a single outage (section 24)', lim24, 'MW',
        'more than one export cable: the smaller of 2/3 of the connection capacity and 1100 MW; one export cable: 1100 MW',
        numStyle(FMT.mw), 'IF(ExportCables>1,MIN(LossShare*Pconn,IncidentMW),IncidentMW)');
    r++;
    band(inp, r++, 'Study settings', 5);
    let settings = res.inputs;
    if (!Array.isArray(settings) || !settings.length) {
        settings = energy ? [
            { key: 'wind_mean_ms', group: 'Energy estimate', name: 'Mean wind speed at hub height', value: energy.mean_ms, unit: 'm/s' },
            { key: 'weibull_k', group: 'Energy estimate', name: 'Weibull shape factor k', value: energy.k, unit: '' },
            { key: 'cut_in_ms', group: 'Energy estimate', name: 'Cut-in wind speed', value: energy.cut_in_ms, unit: 'm/s' },
            { key: 'rated_ms', group: 'Energy estimate', name: 'Rated wind speed', value: energy.rated_ms, unit: 'm/s' },
            { key: 'cut_out_ms', group: 'Energy estimate', name: 'Cut-out wind speed', value: energy.cut_out_ms, unit: 'm/s' }
        ] : [];
    }
    let group = null;
    settings.forEach((it) => {
        if (it.group && it.group !== group) {
            group = it.group;
            inp.set(r++, 1, group, S({ font: { bold: true, italic: true, color: COLOR.grey } }));
        }
        const name = energy ? WIND_NAMES[it.key] : null;
        const isNum = typeof it.value === 'number';
        const style = name ? numStyle('General', 'input') : (isNum ? numStyle('General') : ST.wrap);
        put(name || null, it.name, it.value ?? '', it.unit || '', it.note || '', style);
    });
    r++;
    band(inp, r++, 'This report', 5);
    put(null, 'Exported', stamp(date), '', 'Electrisim, Offshore Wind Export Availability', ST.text);
    put(null, 'Diagram', opts.fileName || '', '', '', ST.text);
    put(null, 'Failure data in the TSO matrix', dataLabel, '', '', ST.wrap);
    const editRow = r;
    put(null, 'Values changed in the results window before the export', 'none', '', '', ST.text);
    put(null, 'Load flows of the study', n(s.load_flows) ?? '', '',
        `${n(s.newton_raphson_runs) ?? '—'} Newton-Raphson runs, ${n(s.seconds) ?? '—'} s`, numStyle(FMT.int));
    inp.freeze(4, 0);

    // ------------------------------------------------------------------ TSO matrix
    const mx = sh.matrix;
    [46, 46, 10, 6, 9, 11, 9, 9, 10, 9, 10, 10, 11, 40, 34, 40, 64, 34].forEach((w, i) => mx.width(i + 1, w));
    mx.set(1, 1, 'TSO matrix: forced capacity unavailability (FCU) of the export system devices', ST.title);
    mx.height(1, 26);
    mx.set(2, 1, 'MTBF = 1 / FR   ·   AOD = (1 − MTBF·8760 / (MTBF·8760 + MTTR·24)) · 8760 h   ·   EOD = AOD · CDF   ·   ' +
        'FCU = count · EOD / 8760 · 100 %   ·   design availability = 100 % − ΣFCU', ST.subtitle);
    mx.merge(2, 1, 2, 13);
    mx.set(3, 1, 'Yellow: inputs (count, FR, MTTR). Blue: CDF from the load flows (linked to the sheet Outage cases). ' +
        'Orange: changed in the results window before the export. Column M marks the export cable line (criterion 2).', ST.note);
    mx.merge(3, 1, 3, 13);
    header(mx, 4, ['Section', 'Device', 'kV', 'Unit', 'Count', 'FR [1/yr per unit]', 'MTBF [yr]', 'MTTR [days]', 'AOD [h/yr]',
        'CDF', 'EOD [h/yr]', 'FCU [%]', 'Export cable line (criterion 2)', 'Source of FR', 'Source of MTTR',
        'Outage cases giving the CDF', 'Where the devices are counted', 'Changed in the results window'], 44);
    const R0 = 5;
    const nRows = Math.max(1, rows.length);
    const RN = R0 + nRows - 1;
    const used = [];
    rows.forEach((row, i) => {
        const rr = R0 + i;
        const fr = n(row.fr);
        const mttr = n(row.mttr);
        const count = n(row.count) ?? 0;
        const edits = [];
        const kindOf = (field) => {
            if (!changed(i, field)) return null;
            edits.push(`${field.toUpperCase()} ${reference(i)[field] ?? '—'} → ${row[field] ?? '—'}`);
            return 'edited';
        };
        mx.set(rr, 1, sections[row.section] || row.section_label || row.section || '', ST.wrap);
        mx.set(rr, 2, row.device || '', S({ font: { bold: true }, wrap: true }));
        mx.set(rr, 3, row.kv ?? '', S({ align: 'right' }));
        mx.set(rr, 4, row.unit || '', ST.center);
        mx.set(rr, 5, count, numStyle('General', kindOf('count') || 'input'));
        mx.set(rr, 6, fr, numStyle(FMT.fr, kindOf('fr') || 'input'));
        mx.formula(rr, 7, `IF(F${rr}>0,1/F${rr},"")`, fr > 0 ? 1 / fr : '', numStyle(FMT.mtbf));
        mx.set(rr, 8, mttr, numStyle(FMT.mttr, kindOf('mttr') || 'input'));
        const aod = aodHours(fr, mttr);
        mx.formula(rr, 9, `IF(AND(F${rr}>0,H${rr}>0),(1-G${rr}*8760/(G${rr}*8760+H${rr}*24))*8760,0)`, aod, numStyle(FMT.aod));
        let cdf = n(row.cdf) ?? 0;
        const cdfEdited = kindOf('cdf');
        let caseLabels = (row.outages || []).map((id) => caseById.get(id)?.label).filter(Boolean);
        let linked = null;
        if (!cdfEdited) {
            const counts = row.outage_counts || {};
            const ids = [...(row.outages || [])].sort((a, b) => (counts[b] || 0) - (counts[a] || 0));
            for (const id of ids) {
                const c = caseById.get(id);
                const v = c ? caseCdf(c) : null;
                if (v != null && caseRow.has(id) && Math.abs(v - cdf) <= 1e-5) {
                    linked = { row: caseRow.get(id), value: v, label: c.label };
                    break;
                }
            }
        }
        if (linked) {
            cdf = linked.value;
            mx.formula(rr, 10, X('cases', linked.row, 7), cdf, numStyle(FMT.cdf, 'flow'));
            caseLabels = [linked.label, ...caseLabels.filter((l) => l !== linked.label)];
        } else if (!cdfEdited && !(row.outages || []).length && Math.abs(cdf - noCaseCdf) <= 1e-5) {
            cdf = noCaseCdf;
            mx.formula(rr, 10, 'IF(Pcdf>0,MIN(1,MAX(0,1-Pintact/Pcdf)),0)', cdf, numStyle(FMT.cdf, 'flow'));
        } else {
            mx.set(rr, 10, cdf, numStyle(FMT.cdf, cdfEdited || 'flow'));
        }
        mx.formula(rr, 11, `I${rr}*J${rr}`, aod * cdf, numStyle(FMT.eod));
        const fcu = count * aod * cdf / HOURS * 100;
        mx.formula(rr, 12, `E${rr}*K${rr}/8760*100`, fcu, numStyle(FMT.fcu, 'calc', { font: { bold: fcu > 0.05 } }));
        mx.set(rr, 13, row.export_cable ? 'yes' : 'no', ST.center);
        mx.set(rr, 14, row.fr_source || '', ST.line);
        mx.set(rr, 15, row.mttr_source || '', ST.line);
        mx.set(rr, 16, caseLabels.join('; '), ST.line);
        mx.set(rr, 17, row.comment || '', ST.line);
        mx.set(rr, 18, edits.join('; '), ST.line);
        editCount += edits.length;
        used.push({ row, count, fr, mttr, aod, cdf, fcu, rr });
    });
    if (editCount) inp.set(editRow, 2, `${editCount} value${editCount === 1 ? '' : 's'} (orange on the sheet TSO matrix)`, ST.text);
    const fcuTotal = used.reduce((a, u) => a + u.fcu, 0);
    const fcuCable = used.filter((u) => u.row.export_cable).reduce((a, u) => a + u.fcu, 0);
    const avail = 100 - fcuTotal;
    const partial = avail + fcuCable;
    const ok1 = avail >= c1 - 1e-9;
    const ok2 = partial >= c2 - 1e-9;
    let t = RN + 2;
    const totalLine = (label, formula, value, fmt, name) => {
        mx.set(t, 2, label, S({ font: { bold: true }, align: 'right' }));
        mx.merge(t, 2, t, 11);
        mx.formula(t, 12, formula, value, totalStyle(fmt));
        if (name) wb.defineName(name, mx, absRef(t, 12));
        return t++;
    };
    const L = (a) => rangeRef(R0, a, RN, a);
    totalLine('ΣFCU: sum of the forced capacity unavailability of all devices [%]', `SUM(${L(12)})`, fcuTotal, FMT.fcu, 'FCUtotal');
    totalLine('FCU of the export cable line (rows with "yes" in column M) [%]', `SUMIF(${L(13)},"yes",${L(12)})`, fcuCable, FMT.fcu, 'FCUcable');
    totalLine('Design availability = 100 % − ΣFCU [%]', '100-FCUtotal', avail, FMT.pct, 'Availability');
    const tC1 = totalLine('Criterion 1: the design availability must reach (Inputs, Crit1Limit) [%]', 'Crit1Limit', c1, FMT.atLeastPct);
    mx.formula(tC1, 13, 'IF(Availability>=Crit1Limit-1E-9,"PASS","FAIL")', ok1 ? 'PASS' : 'FAIL', ST.result);
    wb.defineName('Crit1Result', mx, absRef(tC1, 13));
    totalLine('Availability with the export cable line counted as available = availability + FCU of the export cable line [%]',
        'Availability+FCUcable', partial, FMT.pct, 'PartialAvailability');
    const tC2 = totalLine('Criterion 2: that availability must reach (Inputs, Crit2Limit) [%]', 'Crit2Limit', c2, FMT.atLeastPct);
    mx.formula(tC2, 13, 'IF(PartialAvailability>=Crit2Limit-1E-9,"PASS","FAIL")', ok2 ? 'PASS' : 'FAIL', ST.result);
    wb.defineName('Crit2Result', mx, absRef(tC2, 13));
    mx.set(t, 2, 'Assessment of the TSO procedure: positive only when both criteria pass', S({ font: { bold: true }, align: 'right' }));
    mx.merge(t, 2, t, 12);
    mx.formula(t, 13, 'IF(AND(Crit1Result="PASS",Crit2Result="PASS"),"POSITIVE","NEGATIVE")', ok1 && ok2 ? 'POSITIVE' : 'NEGATIVE', ST.result);
    const tAssess = t++;
    mx.conditional(`M${tC1} M${tC2}`, PASS_FAIL);
    mx.conditional(`M${tAssess}`, [
        { type: 'cellIs', operator: 'equal', formula: '"POSITIVE"', style: PASS_FAIL[0].style },
        { type: 'cellIs', operator: 'equal', formula: '"NEGATIVE"', style: PASS_FAIL[1].style }
    ]);
    t++;
    band(mx, t++, 'FCU by section', 4);
    header(mx, t++, ['Section', 'ΣFCU [%]', 'Share of ΣFCU', '']);
    const secOrder = [...Object.keys(sections), ...new Set(rows.map((x) => x.section).filter((k) => !(k in sections)))];
    secOrder.forEach((k) => {
        const label = sections[k] || k;
        if (!rows.some((x) => (sections[x.section] || x.section_label || x.section) === label)) return;
        const v = used.filter((u) => (sections[u.row.section] || u.row.section_label || u.row.section) === label).reduce((a, u) => a + u.fcu, 0);
        mx.set(t, 1, label, ST.wrap);
        mx.formula(t, 2, `SUMIF(${rangeRef(R0, 1, RN, 1, true)},A${t},${rangeRef(R0, 12, RN, 12, true)})`, v, numStyle(FMT.fcu));
        mx.formula(t, 3, `IF(FCUtotal>0,B${t}/FCUtotal,0)`, fcuTotal > 0 ? v / fcuTotal : 0, numStyle(FMT.share));
        t++;
    });
    mx.validate(rangeRef(R0, 5, RN, 5), { type: 'decimal', operator: 'greaterThanOrEqual', f1: '0', title: 'Count', error: 'The count cannot be negative.' });
    mx.validate(`${rangeRef(R0, 6, RN, 6)} ${rangeRef(R0, 8, RN, 8)}`, { type: 'decimal', operator: 'greaterThanOrEqual', f1: '0', title: 'Failure data', error: 'FR and MTTR cannot be negative.' });
    mx.validate(rangeRef(R0, 10, RN, 10), { type: 'decimal', operator: 'between', f1: '0', f2: '1', title: 'CDF', error: 'The CDF is a share between 0 and 1.' });
    mx.conditional(rangeRef(R0, 12, RN, 12), [
        { type: 'cellIs', operator: 'greaterThan', formula: '0.1', style: { font: { bold: true, color: COLOR.failFont } } }
    ]);
    mx.freeze(4, 2);
    mx.printTitleRows = [4, 4];
    mx.printArea = rangeRef(1, 1, t - 1, 13, true);

    // ------------------------------------------------------------------ Outage cases
    const oc = sh.cases;
    [50, 28, 12, 13, 13, 11, 10, 12, 13, 16, 10, 9, 9, 13, 50, 50, 50, 60].forEach((w, i) => oc.width(i + 1, w));
    oc.set(1, 1, 'Outage cases: export capability with each device out (load flows)', ST.title);
    oc.height(1, 26);
    oc.set(2, 1, 'The wind farm at 100 % of the connection capacity; for each outage the study searched the largest export that keeps ' +
        'the loading and voltage limits of the sheet Inputs and the reactive power at the connection point. ' +
        'CDF = (Pcdf − capability with the device out) / Pcdf, where Pcdf (sheet Inputs) is the capability with all devices in ' +
        'service or the connection capacity. Section 24 counts only outages of devices of the export system.', ST.subtitle);
    oc.merge(2, 1, 2, 14);
    oc.height(2, 42);
    header(oc, 4, ['Outage', 'Element', 'Status', 'Export with the device out [MW]', 'Capability, all devices in service [MW]',
        'Loss ΔP [MW]', 'CDF', 'In the export system (section 24)', 'Loss counted for section 24 [MW]', 'Section 24',
        'Max. loading [%]', 'Vmin [p.u.]', 'Vmax [p.u.]', 'Export at the connection point [MW]', 'Limited by',
        'Each export circuit', 'Devices of the TSO matrix', 'Route of the export'], 44);
    const CN = CASE_R0 + Math.max(1, cases.length) - 1;
    let worst = 0;
    cases.forEach((c, k) => {
        const rr = CASE_R0 + k;
        const p = n(c.p_max_mw);
        const loss = Math.max(0, pintact - (p ?? 0));
        const cdf = caseCdf(c) ?? 1;
        const inZu = c.in_zu !== false;
        if (inZu) worst = Math.max(worst, loss);
        oc.set(rr, 1, c.label || '', S({ font: { bold: true }, wrap: true }));
        oc.set(rr, 2, KIND_TEXT[c.kind] || c.kind || '', ST.text);
        oc.set(rr, 3, STATUS_TEXT[c.status] || c.status || '', ST.text);
        oc.set(rr, 4, p, numStyle(FMT.mw, 'flow'));
        oc.formula(rr, 5, 'Pintact', pintact, numStyle(FMT.mw));
        oc.formula(rr, 6, `MAX(0,E${rr}-D${rr})`, loss, numStyle(FMT.mw));
        oc.formula(rr, 7, `IF(Pcdf>0,MIN(1,MAX(0,1-D${rr}/Pcdf)),1)`, cdf, numStyle(FMT.cdf, 'calc', { font: { bold: true } }));
        oc.set(rr, 8, inZu ? 'yes' : 'no', ST.center);
        oc.formula(rr, 9, `IF(H${rr}="yes",F${rr},0)`, inZu ? loss : 0, numStyle(FMT.mw));
        oc.formula(rr, 10, `IF(H${rr}="yes",IF(F${rr}<=Limit24+1E-6,"within the limit","over the limit"),"not counted")`,
            inZu ? (loss <= lim24 + 1e-6 ? 'within the limit' : 'over the limit') : 'not counted', ST.center);
        oc.set(rr, 11, n(c.max_loading_percent), numStyle('0.0'));
        oc.set(rr, 12, n(c.vm_min_pu), numStyle(FMT.pu));
        oc.set(rr, 13, n(c.vm_max_pu), numStyle(FMT.pu));
        oc.set(rr, 14, n(c.p_poc_mw), numStyle(FMT.mw));
        oc.set(rr, 15, c.detail || '', ST.line);
        oc.set(rr, 16, (c.groups || []).map((g) => `${g.label}: ${n(g.max_mw)?.toFixed(1) ?? '—'} of ${n(g.connected_mw)?.toFixed(1) ?? '—'} MW` +
            (g.turbine_q_mvar != null ? `, turbines ${g.turbine_q_mvar > 0 ? '+' : ''}${Number(g.turbine_q_mvar).toFixed(1)} Mvar` : '')).join('; '), ST.line);
        oc.set(rr, 17, (c.devices || []).join('; '), ST.line);
        oc.set(rr, 18, [...new Set(c.path || [])].join(', '), ST.line);
    });
    t = CN + 2;
    const ocLine = (label, formula, value, style, name) => {
        oc.set(t, 1, label, S({ font: { bold: true }, align: 'right' }));
        oc.merge(t, 1, t, 8);
        oc.formula(t, 9, formula, value, style);
        if (name) wb.defineName(name, oc, absRef(t, 9));
        return t++;
    };
    ocLine('Largest export lost after a single outage of a device of the export system [MW]', `MAX(${rangeRef(CASE_R0, 9, CN, 9)})`,
        worst, totalStyle(FMT.mw), 'WorstLoss24');
    ocLine('Limit of section 24 (Inputs, Limit24) [MW]', 'Limit24', lim24, totalStyle(FMT.atMostMw));
    const t24 = ocLine('Section 24', 'IF(WorstLoss24<=Limit24+1E-6,"PASS","FAIL")', worst <= lim24 + 1e-6 ? 'PASS' : 'FAIL', ST.result, 'Section24Result');
    oc.conditional(`I${t24}`, PASS_FAIL);
    oc.conditional(rangeRef(CASE_R0, 10, CN, 10), [
        { type: 'cellIs', operator: 'equal', formula: '"over the limit"', style: { font: { bold: true, color: COLOR.failFont }, fill: COLOR.failFill } }
    ]);
    oc.freeze(4, 1);
    oc.printTitleRows = [4, 4];
    oc.printArea = rangeRef(1, 1, t - 1, 14, true);

    // ------------------------------------------------------------------ Failure data
    const fd = sh.data;
    [40, 26, 6, 9, 9, 10, 10, 10, 30, 26, 10, 10, 10, 36, 30, 10, 10, 10, 44].forEach((w, i) => fd.width(i + 1, w));
    fd.set(1, 1, 'Failure data (reliability coefficients)', ST.title);
    fd.height(1, 26);
    fd.set(2, 1, 'FR: failures per year, per km of cable or per piece. MTTR: mean time to repair in days. MTBF = 1 / FR in years. ' +
        'The TSO matrix uses the data set chosen in the study dialog or the results window; the others are here for comparison. ' +
        'The CIGRE values come from the latest surveys (TB 815 cables, TB 939 transformers and reactors, TB 947 switchgear and ' +
        'circuit breakers); where they give nothing newer the TSO value is kept and the source says so. The lowest-FR set takes, ' +
        'device by device, the lower failure rate of the two with the repair time of the same set. The STATCOM and its ' +
        'transformer have Electrisim defaults in every set: the TSO list gives no values for them.', ST.subtitle);
    fd.merge(2, 1, 2, 19);
    fd.height(2, 42);
    fd.set(3, 1, `Used in the TSO matrix: ${dataLabel}`, ST.bold);
    fd.merge(3, 1, 3, 19);
    header(fd, 4, ['Device type', 'Section', 'Unit', 'In this export system', 'Export cable line', 'TSO: FR [1/yr]',
        'TSO: MTTR [days]', 'TSO: MTBF [yr]', 'TSO: source of FR', 'TSO: source of MTTR', 'CIGRE: FR [1/yr]',
        'CIGRE: MTTR [days]', 'CIGRE: MTBF [yr]', 'CIGRE: source of FR', 'CIGRE: source of MTTR',
        'Lowest FR: FR [1/yr]', 'Lowest FR: MTTR [days]', 'Lowest FR: MTBF [yr]', 'Lowest FR: set and source'], 44);
    let fr0 = 5;
    Object.entries(res.data_sets || {}).forEach(([key, d]) => {
        const tso = d.tso || [];
        const cig = d.cigre || [];
        const inMatrix = d.in_matrix ?? rows.some((x) => x.key === key);
        const label = d.label || rows.find((x) => x.key === key)?.device || key;
        fd.set(fr0, 1, label, S({ font: { bold: inMatrix }, wrap: true }));
        fd.set(fr0, 2, sections[d.section] || d.section || '', ST.note);
        fd.set(fr0, 3, d.unit || '', ST.center);
        fd.set(fr0, 4, inMatrix ? 'yes' : 'no', ST.center);
        fd.set(fr0, 5, d.export_cable == null ? '' : (d.export_cable ? 'yes' : 'no'), ST.center);
        fd.set(fr0, 6, n(tso[0]), numStyle(FMT.fr));
        fd.set(fr0, 7, n(tso[1]), numStyle(FMT.mttr));
        fd.formula(fr0, 8, `IF(F${fr0}>0,1/F${fr0},"")`, n(tso[0]) > 0 ? 1 / tso[0] : '', numStyle(FMT.mtbf));
        fd.set(fr0, 9, tso[2] || '', ST.note);
        fd.set(fr0, 10, tso[3] || '', ST.note);
        fd.set(fr0, 11, n(cig[0]), numStyle(FMT.fr));
        fd.set(fr0, 12, n(cig[1]), numStyle(FMT.mttr));
        fd.formula(fr0, 13, `IF(K${fr0}>0,1/K${fr0},"")`, n(cig[0]) > 0 ? 1 / cig[0] : '', numStyle(FMT.mtbf));
        fd.set(fr0, 14, cig[2] || '', ST.note);
        fd.set(fr0, 15, cig[3] || '', ST.note);
        const low = d.lowest || [];
        fd.set(fr0, 16, n(low[0]), numStyle(FMT.fr));
        fd.set(fr0, 17, n(low[1]), numStyle(FMT.mttr));
        fd.formula(fr0, 18, `IF(P${fr0}>0,1/P${fr0},"")`, n(low[0]) > 0 ? 1 / low[0] : '', numStyle(FMT.mtbf));
        fd.set(fr0, 19, low[2] || '', ST.note);
        fr0++;
    });
    fd.freeze(4, 1);
    fd.printTitleRows = [4, 4];

    // ------------------------------------------------------------------ Energy Dp
    let dpExpected = null;
    if (energy) {
        const en = sh.energy;
        [62, 16, 16, 16, 18, 16].forEach((w, i) => en.width(i + 1, w));
        const bins = windBins(energy.mean_ms, energy.k, energy.cut_in_ms, energy.rated_ms, energy.cut_out_ms);
        const D0 = 25;
        const DN = D0 + Math.max(1, used.length) - 1;
        const B0 = DN + 4;
        const BN = B0 + bins.vs.length - 1;
        const binRange = (c) => rangeRef(B0, c, BN, c, true);
        en.set(1, 1, 'Expected operational availability Dp (section 21): energy-weighted estimate', ST.title);
        en.height(1, 26);
        en.set(2, 1, 'Dp is the energy that could be exported over the energy the wind farm would produce. While a device is out the ' +
            'export is capped at (1 − CDF) of the connection capacity, so at low wind an outage costs less than at full output. ' +
            'Weibull wind speed distribution, generic power curve (cubic from cut-in to rated), no wake losses. For information: ' +
            'the TSO verification uses the two criteria of the sheet TSO matrix.', ST.subtitle);
        en.merge(2, 1, 2, 6);
        en.height(2, 44);
        band(en, 4, 'Wind and power curve', 6);
        const eLine = (rr, label, formula, value, style, name, note) => {
            en.set(rr, 1, label, ST.wrap);
            if (formula) en.formula(rr, 2, formula, value, style);
            else en.set(rr, 2, value, style);
            if (name) wb.defineName(name, en, absRef(rr, 2));
            if (note) en.set(rr, 3, note, ST.note);
        };
        eLine(5, 'Mean wind speed at hub height [m/s] (Inputs)', 'WindMean', energy.mean_ms, numStyle(FMT.ms));
        eLine(6, 'Weibull shape factor k (Inputs)', 'WeibullK', energy.k, numStyle(FMT.ms));
        eLine(7, 'Weibull scale factor c = mean / Γ(1 + 1/k) [m/s]', 'WindMean/EXP(GAMMALN(1+1/WeibullK))', bins.c, numStyle('0.0000'), 'WeibullC');
        eLine(8, 'Cut-in wind speed [m/s] (Inputs)', 'CutIn', energy.cut_in_ms, numStyle(FMT.ms));
        eLine(9, 'Rated wind speed [m/s] (Inputs)', 'Rated', energy.rated_ms, numStyle(FMT.ms));
        eLine(10, 'Cut-out wind speed [m/s] (Inputs)', 'CutOut', energy.cut_out_ms, numStyle(FMT.ms));
        eLine(11, 'Width of a wind speed bin [m/s]', null, WIND_STEP_MS, numStyle(FMT.ms), 'WindStep');
        en.set(11, 3, `${bins.vs.length} bins from 0 to 40 m/s`, ST.line);
        eLine(12, 'Sum of the Weibull weights of the bins', `SUM(${binRange(2)})`, bins.sum, numStyle(FMT.w), 'WSum');
        band(en, 14, 'Results', 6);
        const share = used.map((u) => {
            const q = u.count * u.aod / HOURS;
            const sh_ = q > 0 && u.cdf > 0 ? energyShareLost(u.cdf, bins) : 0;
            return { q, share: sh_, loss: q * sh_ };
        });
        const lossTotal = share.reduce((a, x) => a + x.loss, 0);
        dpExpected = 100 - 100 * lossTotal;
        const cf = bins.ws.reduce((a, w, i) => a + w * bins.xs[i], 0);
        const full = bins.ws.reduce((a, w, i) => a + (bins.xs[i] >= 0.999 ? w : 0), 0);
        const none = bins.ws.reduce((a, w, i) => a + (bins.xs[i] <= 1e-9 ? w : 0), 0);
        eLine(15, 'Capacity factor [% of the connection capacity]', `SUMPRODUCT(${binRange(3)},${binRange(4)})*100`, cf * 100, numStyle(FMT.pct2));
        eLine(16, 'Time at full output [% of the year]', `SUMIF(${binRange(4)},">=0.999",${binRange(3)})*100`, full * 100, numStyle(FMT.pct2));
        eLine(17, 'Time without output [% of the year]', `SUMIF(${binRange(4)},"<=0.000000001",${binRange(3)})*100`, none * 100, numStyle(FMT.pct2));
        eLine(18, 'Energy lost to device outages [% of the energy the wind farm would produce]', `SUM(${rangeRef(D0, 6, DN, 6, true)})*100`, lossTotal * 100, numStyle(FMT.fcu));
        eLine(19, 'Expected operational availability Dp [%]', '100-B18', dpExpected, totalStyle(FMT.pct), 'DpExpected');
        eLine(20, 'Minimum Dp in a year (Inputs, DpBase) [%]', 'DpBase', dpBase, numStyle(FMT.atLeastPct));
        eLine(21, 'Result (for information)', 'IF(DpExpected>=DpBase-1E-9,"PASS","FAIL")', dpExpected >= dpBase - 1e-9 ? 'PASS' : 'FAIL', ST.result);
        en.conditional('B21', PASS_FAIL);
        band(en, 23, 'Energy lost while each device is out', 6);
        header(en, 24, ['Device (row of the TSO matrix)', 'CDF', 'Unavailability q = count × AOD / 8760',
            'Export cap while out = 1 − CDF [p.u.]', 'Share of the energy lost while out', 'Energy lost = q × share']);
        used.forEach((u, i) => {
            const rr = D0 + i;
            en.formula(rr, 1, `${X('matrix', u.rr, 2)}&" ("&${X('matrix', u.rr, 3)}&" kV)"`, `${u.row.device || ''} (${u.row.kv ?? ''} kV)`, ST.wrap);
            en.formula(rr, 2, X('matrix', u.rr, 10), u.cdf, numStyle(FMT.cdf));
            en.formula(rr, 3, `${X('matrix', u.rr, 5)}*${X('matrix', u.rr, 9)}/8760`, share[i].q, numStyle(FMT.q));
            en.formula(rr, 4, `1-B${rr}`, 1 - u.cdf, numStyle(FMT.cdf));
            en.formula(rr, 5, `IF(AND(C${rr}>0,B${rr}>0),SUMPRODUCT(${binRange(3)},(${binRange(4)}>1E-9)*((1-D${rr}*${binRange(5)})>0)*(1-D${rr}*${binRange(5)})),0)`,
                share[i].share, numStyle('0.000000'));
            en.formula(rr, 6, `C${rr}*E${rr}`, share[i].loss, numStyle(FMT.q));
        });
        band(en, DN + 2, 'Wind speed bins', 6);
        header(en, DN + 3, ['Wind speed v [m/s] (bin centre)', 'Weibull weight', 'Normalised weight', 'Plant output x(v) [p.u.]', '1 / x(v)', '']);
        bins.vs.forEach((v, i) => {
            const rr = B0 + i;
            en.set(rr, 1, v, numStyle('0.000'));
            en.formula(rr, 2, `(WeibullK/WeibullC)*(A${rr}/WeibullC)^(WeibullK-1)*EXP(-((A${rr}/WeibullC)^WeibullK))*WindStep`, bins.raw[i], numStyle(FMT.w));
            en.formula(rr, 3, `B${rr}/WSum`, bins.ws[i], numStyle(FMT.w));
            en.formula(rr, 4, `IF(A${rr}<CutIn,0,IF(A${rr}<Rated,MIN(1,MAX(0,(A${rr}^3-CutIn^3)/MAX(1E-9,Rated^3-CutIn^3))),IF(A${rr}<=CutOut,1,0)))`,
                bins.xs[i], numStyle('0.000000'));
            en.formula(rr, 5, `IF(D${rr}>1E-9,1/D${rr},0)`, bins.xs[i] > 1e-9 ? 1 / bins.xs[i] : 0, numStyle('0.000000'));
        });
        en.freeze(0, 1);
        en.printArea = rangeRef(1, 1, DN, 6, true);
    }

    // ------------------------------------------------------------------ Export system
    const ex = sh.system;
    [30, 40, 26, 56, 12, 11, 9, 12, 11, 11, 11, 10, 10, 10, 22].forEach((w, i) => ex.width(i + 1, w));
    ex.set(1, 1, 'Export system found in the diagram', ST.title);
    ex.height(1, 26);
    ex.set(2, 1, 'From the high-voltage side of the offshore substation transformers to the connection point. Ratings: lines √3 × U × Imax × ' +
        'parallel circuits; transformers Sn × parallel units. Shunt reactors: Q at 1 p.u. in the step set in the diagram.', ST.subtitle);
    ex.merge(2, 1, 2, 15);
    ex.height(2, 30);
    r = 4;
    band(ex, r++, 'Elements', 15);
    header(ex, r++, ['Element', 'Name', 'Connection', 'Between / at', 'Voltage [kV]', 'Length [km]', 'Parallel', 'Rating [MVA]',
        'R [Ω/km]', 'X [Ω/km]', 'C [nF/km]', 'Imax [kA]', 'vk [%]', 'Q [Mvar]', 'Standard type']);
    (res.elements || []).forEach((e) => {
        ex.set(r, 1, e.type || '', ST.text);
        ex.set(r, 2, e.name || '', S({ font: { bold: true }, wrap: true }));
        ex.set(r, 3, e.connection || '', ST.wrap);
        ex.set(r, 4, e.between || '', ST.wrap);
        ex.set(r, 5, e.kv ?? '', S({ align: 'right' }));
        ex.set(r, 6, n(e.length_km), numStyle('0.000'));
        ex.set(r, 7, n(e.parallel), numStyle(FMT.int));
        ex.set(r, 8, n(e.rating_mva), numStyle(FMT.mw));
        ex.set(r, 9, n(e.r_ohm_per_km), numStyle('0.00000'));
        ex.set(r, 10, n(e.x_ohm_per_km), numStyle('0.00000'));
        ex.set(r, 11, n(e.c_nf_per_km), numStyle('0.0'));
        ex.set(r, 12, n(e.max_i_ka), numStyle('0.000'));
        ex.set(r, 13, n(e.vk_percent), numStyle('0.00'));
        ex.set(r, 14, n(e.q_mvar), numStyle('0.0'));
        ex.set(r, 15, e.std_type || '', ST.note);
        r++;
    });
    r++;
    band(ex, r++, 'Connections', 15);
    header(ex, r++, ['Connection', 'Type', 'Between', 'Lines (length, site, Imax)', 'Length [km]', 'Parallel circuits', '', '', '', '', '', '', '', '', '']);
    const dsLabel = (k) => (res.data_sets || {})[k]?.label || k;
    (res.chains || []).forEach((ch) => {
        ex.set(r, 1, ch.label || '', ST.bold);
        ex.set(r, 2, CHAIN_TEXT[ch.kind] || ch.kind || '', ST.text);
        ex.set(r, 3, ch.span || '', ST.wrap);
        const lines = (ch.lines || []).map((l) => `${l.name} (${n(l.km) ?? '—'} km, ${SITE_TEXT[l.site] || l.site || ''}, ${n(l.max_i_ka) ?? '—'} kA)`).join('; ');
        const devs = Object.entries(ch.devices || {}).map(([k, v]) => `${dsLabel(k)}: ${v}`).join('; ');
        ex.set(r, 4, lines + (devs ? `. Counted: ${devs}` : ''), ST.note);
        ex.set(r, 5, n(ch.km), numStyle('0.000'));
        ex.set(r, 6, n(ch.parallel), numStyle(FMT.int));
        r++;
    });
    r++;
    band(ex, r++, 'Substations', 15);
    header(ex, r++, ['Busbar', 'Role', 'Busbars', 'Bays', 'Voltage [kV]', 'Counted in the TSO matrix', '', '', '', '', '', '', '', '', '']);
    (res.substations || []).forEach((b) => {
        ex.set(r, 1, b.bus || '', ST.bold);
        ex.set(r, 2, ROLE_TEXT[b.role] || b.role || '', ST.text);
        ex.set(r, 3, b.systems === 2 ? 'double' : 'single', ST.text);
        ex.set(r, 4, (b.bays || []).join('; '), ST.note);
        ex.set(r, 5, n(b.kv), numStyle(FMT.int));
        ex.set(r, 6, b.counted ? 'yes' : 'no (TSO)', ST.center);
        r++;
    });
    ex.freeze(0, 2);

    // ------------------------------------------------------------------ Assumptions
    const nt = sh.notes;
    nt.width(1, 4).width(2, 70).width(3, 12).width(4, 14).width(5, 14).width(6, 12);
    nt.landscape = false;
    nt.set(1, 1, 'Requirements, method and assumptions', ST.title);
    nt.height(1, 26);
    r = 3;
    const bullet = (text) => {
        nt.set(r, 1, '•', ST.text);
        nt.set(r, 2, text, ST.wrap);
        nt.merge(r, 2, r, 6);
        nt.height(r, Math.min(120, 15 * Math.max(1, Math.ceil(String(text).length / 120))));
        r++;
    };
    const ntBand = (text) => {
        r++;
        band(nt, r++, text, 6);
    };
    band(nt, r++, 'Requirements (Dz.U. 2022 poz. 1257, chapter 3, and the TSO procedure)', 6);
    [
        'Section 16: the export system is designed for a life of 25 years.',
        'Section 18: the availability of the export system is measured as the design availability and as the operational availabilities Dr and Dp.',
        'Section 20: the operational availability Dp must reach 99 % in each year with more than one export cable (98 % with one); twice in the design life it may be 97 % (83 % with one).',
        'Section 21: Dp is based on quarter-hours: the energy that could be exported over the energy the wind farm would produce. Events caused by third parties and force majeure do not count.',
        'Section 24: the export lost after a single outage may not exceed the smaller of 2/3 of the connection capacity and 1100 MW with more than one connection, and 1100 MW with one.',
        'TSO procedure, criterion 1: the design availability, 100 % − ΣFCU, must reach ((25 − 2) × 99 + 2 × 97) / 25 = 98.84 % with more than one export cable and ((25 − 2) × 98 + 2 × 83) / 25 = 96.80 % with one.',
        'TSO procedure, criterion 2: the design availability plus the FCU of the export cable line must reach 99 % (98 % with one export cable).',
        'TSO procedure: the assessment is positive only when both criteria pass. Failures that stop the whole export are listed with their MTBF and MTTR.'
    ].forEach(bullet);
    ntBand('Method (TSO procedure)');
    [
        'Every device of the export system is counted per km of cable or per piece, in the sections of the TSO matrix.',
        'MTBF = 1 / FR [years]; AOD = (1 − MTBF·8760 / (MTBF·8760 + MTTR·24)) · 8760 [hours per year].',
        'CDF: the share of the export capability lost while the device is out, from load flows of the export system with the wind farm at 100 % of the connection capacity.',
        'EOD = AOD · CDF; FCU = count · EOD / 8760 · 100 %; design availability = 100 % − ΣFCU.'
    ].forEach(bullet);
    ntBand('Assumptions of this study');
    (res.assumptions || []).forEach(bullet);
    if ((res.notes || []).length) {
        ntBand('Notes');
        res.notes.forEach(bullet);
    }
    if ((res.warnings || []).length) {
        ntBand('Warnings');
        res.warnings.forEach(bullet);
    }
    ntBand('Critical failures (CDF = 1): the whole export stops');
    const crit = s.critical || [];
    if (!crit.length) {
        bullet('No device of the export system takes out the whole export.');
    } else {
        ['', 'Device', 'Count', 'MTBF [yr]', 'MTTR [days]', 'CDF'].forEach((h, i) => { if (h) nt.set(r, i + 1, h, ST.head); });
        r++;
        crit.forEach((c) => {
            nt.set(r, 2, c.device || '', ST.wrap);
            nt.set(r, 3, n(c.count), numStyle('General'));
            nt.set(r, 4, n(c.mtbf), numStyle(FMT.mtbf));
            nt.set(r, 5, n(c.mttr), numStyle(FMT.mttr));
            nt.set(r, 6, n(c.cdf), numStyle(FMT.cdf));
            r++;
        });
    }

    // ------------------------------------------------------------------ Summary
    const sm = sh.summary;
    sm.gridLines = false;
    [5, 60, 44, 14, 14, 9, 13, 18].forEach((w, i) => sm.width(i + 1, w));
    sm.set(1, 1, 'Offshore wind export system availability', { font: { bold: true, size: 20, color: COLOR.title }, valign: 'center' });
    sm.height(1, 32);
    sm.set(2, 1, 'Compliance with chapter 3 of the regulation of the Minister of Climate and Environment of 25 May 2022 ' +
        '(Dz.U. 2022 poz. 1257) and the TSO procedure for verifying the design availability of the export system.', ST.subtitle);
    sm.merge(2, 1, 2, 8);
    sm.height(2, 30);
    const facts = [opts.fileName ? `Diagram: ${opts.fileName}` : '', `Connection point: ${s.poc || '—'}`,
        `connection capacity ${conn.toFixed(1)} MW`, `${nExp} export cable${nExp === 1 ? '' : 's'}`,
        `failure data: ${dataLabel}`, `exported ${stamp(date)}`].filter(Boolean).join(' · ');
    sm.set(3, 1, facts, ST.note);
    sm.merge(3, 1, 3, 8);
    sm.height(3, 28);
    const loss24ok = worst <= lim24 + 1e-6;
    const all = ok1 && ok2 && loss24ok;
    sm.formula(5, 1, 'IF(AND(G9="PASS",G10="PASS",G11="PASS"),"REQUIREMENTS MET","REQUIREMENTS NOT MET")',
        all ? 'REQUIREMENTS MET' : 'REQUIREMENTS NOT MET', ST.verdict);
    for (let c = 2; c <= 8; c++) sm.set(5, c, '', ST.verdict);
    sm.merge(5, 1, 5, 8);
    sm.height(5, 40);
    sm.conditional('A5', [
        { type: 'cellIs', operator: 'equal', formula: '"REQUIREMENTS MET"', style: { font: { bold: true, color: COLOR.passFont }, fill: COLOR.passFill } },
        { type: 'cellIs', operator: 'equal', formula: '"REQUIREMENTS NOT MET"', style: { font: { bold: true, color: COLOR.failFont }, fill: COLOR.failFill } }
    ]);
    const why = `${ok1 && ok2 ? 'The TSO procedure assesses the design availability positively' : 'The TSO procedure assesses the design availability negatively'}` +
        ` (criterion 1 ${ok1 ? 'PASS' : 'FAIL'}, criterion 2 ${ok2 ? 'PASS' : 'FAIL'}); the export lost after a single outage ` +
        `${loss24ok ? 'is within' : 'exceeds'} the limit of section 24.`;
    sm.formula(6, 1, 'IF(G12="PASS","The TSO procedure assesses the design availability positively","The TSO procedure assesses the design availability negatively")' +
        '&" (criterion 1 "&G9&", criterion 2 "&G10&"); the export lost after a single outage "&IF(G11="PASS","is within","exceeds")&" the limit of section 24."',
        why, S({ font: { size: 11 }, wrap: true, align: 'center', valign: 'center' }));
    sm.merge(6, 1, 6, 8);
    sm.height(6, 32);
    header(sm, 8, ['#', 'Requirement', 'Legal basis', 'Required', 'Achieved', 'Unit', 'Result', 'Calculated on']);
    const req = (rr, no, text, basis, reqFormula, reqValue, reqFmt, achFormula, achValue, achFmt, unit, resFormula, resValue, sheetKey) => {
        sm.set(rr, 1, no, ST.center);
        sm.set(rr, 2, text, S({ font: { bold: true }, wrap: true }));
        sm.set(rr, 3, basis, ST.note);
        if (reqFormula) sm.formula(rr, 4, reqFormula, reqValue, numStyle(reqFmt));
        else sm.set(rr, 4, reqValue, S({ align: 'center' }));
        if (achFormula) {
            sm.formula(rr, 5, achFormula, achValue, achFmt === 'center' ? S({ font: { bold: true }, align: 'center' }) : numStyle(achFmt, 'calc', { font: { bold: true } }));
        }
        else sm.set(rr, 5, achValue, S({ align: 'center' }));
        sm.set(rr, 6, unit, ST.center);
        sm.formula(rr, 7, resFormula, resValue, ST.result);
        if (sheetKey && sh[sheetKey]) {
            sm.set(rr, 8, SHEET[sheetKey], ST.link);
            sm.link(rr, 8, linkTo(sheetKey), SHEET[sheetKey]);
        }
        sm.height(rr, 30);
    };
    req(9, 1, 'Design availability (criterion 1)', 'TSO procedure, criterion 1; sections 16 and 20',
        'Crit1Limit', c1, FMT.atLeastPct, 'Availability', avail, FMT.pct, '%', 'IF(E9>=D9-1E-9,"PASS","FAIL")', ok1 ? 'PASS' : 'FAIL', 'matrix');
    req(10, 2, 'Design availability with the export cable line counted as available (criterion 2)', 'TSO procedure, criterion 2; section 20',
        'Crit2Limit', c2, FMT.atLeastPct, 'PartialAvailability', partial, FMT.pct, '%', 'IF(E10>=D10-1E-9,"PASS","FAIL")', ok2 ? 'PASS' : 'FAIL', 'matrix');
    req(11, 3, 'Export lost after a single outage of a device of the export system', 'Section 24',
        'Limit24', lim24, FMT.atMostMw, 'WorstLoss24', worst, FMT.mw, 'MW', 'IF(E11<=D11+1E-6,"PASS","FAIL")', loss24ok ? 'PASS' : 'FAIL', 'cases');
    req(12, 4, 'Assessment of the design availability by the TSO procedure', 'TSO procedure: positive only when criteria 1 and 2 pass',
        null, 'positive', null, 'IF(AND(G9="PASS",G10="PASS"),"positive","negative")', ok1 && ok2 ? 'positive' : 'negative', 'center', '',
        'IF(E12="positive","PASS","FAIL")', ok1 && ok2 ? 'PASS' : 'FAIL', 'matrix');
    band(sm, 14, 'For information (not part of the TSO verification)', 8);
    if (energy) {
        req(15, 5, 'Expected operational availability Dp in an average year', 'Sections 20 and 21 (energy-weighted estimate)',
            'DpBase', dpBase, FMT.atLeastPct, 'DpExpected', dpExpected, FMT.pct, '%', 'IF(E15>=D15-1E-9,"PASS","FAIL")',
            dpExpected >= dpBase - 1e-9 ? 'PASS' : 'FAIL', 'energy');
    } else {
        req(15, 5, 'Expected operational availability Dp in an average year', 'Sections 20 and 21', null, '', null, null, 'not estimated',
            null, '', '"n/a"', 'n/a', null);
    }
    const intactOk = pintact >= pref - Math.max(0.5, 0.005 * pref);
    req(16, 6, 'Export capability with all devices in service, against the reference output', basisConn
        ? 'Design check: the export system should carry the connection capacity; each CDF is measured against the connection capacity'
        : 'Design check: each CDF is measured against this capability',
        'Pref', pref, FMT.atLeastMw, 'Pintact', pintact, FMT.mw, 'MW', 'IF(E16>=D16-MAX(0.5,0.005*D16),"PASS","FAIL")', intactOk ? 'PASS' : 'FAIL', 'inputs');
    const critCount = used.filter((u) => u.cdf >= 0.99 && u.count > 0).length;
    req(17, 7, 'Device types whose failure stops the whole export (CDF = 1)', 'TSO procedure: to be listed with MTBF and MTTR',
        null, '', null, `COUNTIFS(${XR('matrix', R0, 10, RN, 10)},">=0.99",${XR('matrix', R0, 5, RN, 5)},">0")`, critCount, FMT.int, '',
        `IF(E17=0,"none","listed")`, critCount ? 'listed' : 'none', 'notes');
    sm.conditional('G9:G16', PASS_FAIL);
    band(sm, 19, 'Key results', 8);
    const top = used.reduce((a, u) => (!a || u.fcu > a.fcu ? u : a), null);
    const keyLine = (rr, label, formula, value, fmt, text) => {
        sm.set(rr, 2, label, ST.wrap);
        if (formula) sm.formula(rr, 5, formula, value, numStyle(fmt, 'calc', { font: { bold: true } }));
        if (text != null) sm.set(rr, 3, text.f ? { f: text.f, v: text.v } : text, ST.wrap);
    };
    keyLine(20, 'Sum of the forced capacity unavailability ΣFCU [%]', 'FCUtotal', fcuTotal, FMT.fcu);
    keyLine(21, 'of which the export cable line [%]', 'FCUcable', fcuCable, FMT.fcu);
    keyLine(22, 'Largest contributor (row of the TSO matrix) and its FCU [%]', `MAX(${XR('matrix', R0, 12, RN, 12)})`, top ? top.fcu : 0, FMT.fcu,
        { f: `INDEX(${XR('matrix', R0, 2, RN, 2)},MATCH(MAX(${XR('matrix', R0, 12, RN, 12)}),${XR('matrix', R0, 12, RN, 12)},0))`, v: top ? top.row.device || '' : '' });
    keyLine(23, 'Connection capacity [MW]', 'Pconn', conn, FMT.mw);
    keyLine(24, 'Export capability with all devices in service [MW]', 'Pintact', pintact, FMT.mw,
        s.intact_status === 'full' ? 'the full reference output' : (s.intact_detail || ''));
    keyLine(25, 'Failure data in the TSO matrix', null, null, null, dataLabel);
    keyLine(26, 'Values changed in the results window before the export', null, null, null,
        editCount ? `${editCount} (orange on the sheet TSO matrix)` : 'none');
    r = 28;
    if ((res.warnings || []).length) {
        band(sm, r++, 'Warnings of the study', 8);
        res.warnings.forEach((w) => {
            sm.set(r, 2, w, ST.wrap);
            sm.merge(r, 2, r, 8);
            sm.height(r, Math.min(90, 15 * Math.max(2, Math.ceil(String(w).length / 150))));
            r++;
        });
        r++;
    }
    band(sm, r++, 'Sheets of this workbook', 8);
    [
        ['inputs', 'Connection capacity, the requirements of the regulation as named values used by every formula, and the study settings'],
        ['matrix', 'Count, FR, MTBF, MTTR, AOD, CDF, EOD and FCU of every device; ΣFCU; both criteria of the TSO procedure'],
        ['cases', 'The load flow result of each outage, its CDF and the export lost (section 24)'],
        ['data', 'FR and MTTR of the TSO reference values and of the latest CIGRE surveys, with their sources'],
        ['energy', 'Expected operational availability Dp from a Weibull wind speed distribution (section 21)'],
        ['system', 'Lines, transformers, reactors and STATCOMs of the export system; connections; substations'],
        ['notes', 'Requirements, method, assumptions, warnings and the critical failures']
    ].forEach(([k, text]) => {
        if (!sh[k]) return;
        sm.set(r, 2, SHEET[k], ST.link);
        sm.link(r, 2, linkTo(k), SHEET[k]);
        sm.set(r, 3, text, ST.note);
        sm.merge(r, 3, r, 8);
        r++;
    });

    return {
        workbook: wb,
        values: {
            fcuTotal, fcuCable, availability: avail, partialAvailability: partial, criterion1: c1, criterion2: c2,
            criterion1Pass: ok1, criterion2Pass: ok2, worstLossMw: worst, limit24Mw: lim24, section24Pass: loss24ok,
            dpExpected, requirementsMet: all, edits: editCount
        }
    };
}

/** Build the workbook and download it. */
export async function downloadExportAvailabilityWorkbook(results, opts = {}) {
    const date = opts.date || new Date();
    const { workbook, values } = buildExportAvailabilityWorkbook(results, { ...opts, date });
    const bytes = await workbook.bytes();
    const name = workbookFileName(opts.fileName, date);
    const blob = new Blob([bytes], { type: XLSX_MIME });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    return { name, size: bytes.length, values };
}
