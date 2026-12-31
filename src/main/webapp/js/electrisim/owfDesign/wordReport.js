/**
 * Offshore Wind Farm Design: the report as a Word document: basis and assumptions, design, options, results, comments and
 * recommendations. No DOM access: pictures come as PNG bytes (ReportPanel.js). Checked by scripts/owf-word-report.test.js.
 */
import { describeLoad } from './loadProfile.js?v=4101333f79';
import { DocxDocument } from '../utils/docxWriter.js?v=3de1258aba';
import { countFacts } from './ExportCableCount.js?v=e4b005343d';
import { levelTable, pointTable, reported } from './furtherStudies.js?v=e587824ca9';
import { CHECK_NAMES, COST_NAMES, COVERS, CURRENT_PLACES, STATUS, investment, optionName, resultTables } from './designReport.js?v=3514d63861';

/** Fields of the comments a user can add: [key, label, hint]. */
export const COMMENT_FIELDS = [
    ['summary', 'Summary', 'Stands in the summary, after the key figures'],
    ['assumptions', 'Basis and assumptions', 'e.g. where the input data come from, what is agreed with the grid operator'],
    ['design', 'Design', 'e.g. why this option was taken'],
    ['results', 'Results', 'e.g. remarks on studies that need attention'],
    ['recommendations', 'Conclusions and recommendations', 'One recommendation per line']
];

const num = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }) : '–');
const million = (kEur) => `${num(kEur / 1000, 1)} M€`;
const list = (items) => (items.length > 1 ? `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}` : items[0] || '');
const lower = (s) => (/^[A-Z][a-z]/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);          // STATCOMs and P-Q stay as they are
const FILL = { pass: 'E3F4E5', review: 'FFF1CF', fail: 'FDE4E4' };

/** The busbars of the design in one sentence. */
function busbarSentence(d, s) {
    const b = d.busbars;
    const kind = { block: 'one single busbar per export circuit', single: 'single busbar', double: 'double busbar' };
    const place = (rows) => rows.filter(([k]) => k).map(([k, kv]) => `${kind[k]} at ${num(kv)} kV`).join(', ');
    const shared = [b.offshore_export, b.onshore_export].some((k) => k && k !== 'block') && d.n_circuits > 1;
    return `Busbars offshore: ${place([[b.offshore, d.array_kv], [b.offshore_export, d.export_kv]])}. Onshore: ${place([[b.onshore_export, d.export_kv], [b.onshore, s.grid_kv]])}.` +
        (shared ? ' Where the export circuits share a busbar they all feed a fault on it, which raises the breaking current of its switchgear.' : '');
}

/** What an engineer would remark on these results. Every sentence comes from numbers of the result. */
export function commentary(result) {
    const { design: d, summary: s, checks: c, energy: e, interlink: link, cable_loading: loads } = result;
    const out = { design: [], options: [], cables: [], reactive: [], recommendations: [] };
    const n = d.n_circuits;

    // options
    const rows = result.alternatives.filter((a) => !a.own);
    const chosen = result.alternatives.find((a) => a.chosen);
    const next = rows.filter((a) => !a.chosen).sort((a, b) => a.lcc - b.lcc)[0];
    if (chosen && next) {
        const diff = next.lcc - chosen.lcc;
        const pct = 100 * diff / chosen.lcc;
        out.options.push(diff >= 0 ? `The design (${optionName(chosen)}) has the lowest lifetime cost in the comparison, ${million(chosen.lcc)}. The next option, ${optionName(next)}, costs ${million(diff)} or ${num(pct, 1)} % more.`
            : `The option ${optionName(next)} has a lifetime cost ${million(-diff)} below that of the design (${optionName(chosen)}). It was not taken because the design is your own version, or the cheaper one did not meet every requirement; see the notes.`);
        if (Math.abs(pct) < 3) out.options.push('The difference is smaller than the uncertainty of the unit costs. Both options should be kept until quotations are available.');
    }
    const table = (result.circuits || []).find((r) => r.kv === d.export_kv && r.stations === d.stations);
    if (table?.needed) {
        out.options.push(`${table.needed} export cable${table.needed > 1 ? 's are' : ' is'} the smallest number at ${num(d.export_kv)} kV: one cable carries ${num(Math.min(table.capacity_mw, table.max_circuit_mw))} MW, limited by the ${table.limit}` +
            `${n > table.needed ? `. The design has ${n}, which costs less over the lifetime because fewer losses and shorter outages outweigh the investment` : ''}.`);
    }

    // cables
    if (loads) {
        const top = loads.rows.reduce((a, b) => (b.worst_pct > a.worst_pct ? b : a));
        const over = loads.rows.filter((r) => r.worst_pct > 100);
        const low = loads.rows.filter((r) => r.worst_pct < 40);
        const array = loads.rows.filter((r) => r.group === 'Array cables');
        out.cables.push(over.length ? `${over.length} cable${over.length > 1 ? 's exceed' : ' exceeds'} max_i_ka at a corner of the grid code: ${list(over.slice(0, 5).map((r) => r.label))}. They need a larger section or less reactive power from the turbines.`
            : `No cable exceeds its max_i_ka. The highest loading is ${num(top.worst_pct)} %, on ${lower(top.label)}, at a corner of the reactive power requirement; at full power and Q = 0 it is ${num(top.loading_pct)} %.`);
        if (array.length) {
            const mean = array.reduce((a, r) => a + r.loading_pct * r.km, 0) / array.reduce((a, r) => a + r.km, 0);
            out.cables.push(`The array cables run at ${num(mean)} % of max_i_ka on average at full power, weighted by length. ${low.length ? `${low.length} sections stay below 40 % in every case: they are the ends of the strings, where the number of cable types sets the section, not the current.` : ''}`.trim());
        }
        const p = loads.profiles[0];
        const [shore, sea] = [p.idle_ka[0] * 1000, p.idle_ka[p.idle_ka.length - 1] * 1000];
        out.cables.push(`Without wind the export cable still carries ${num(Math.max(shore, sea))} A of charging current at its ${shore >= sea ? 'onshore' : 'offshore'} end. This part of the rating is not available for active power.`);
    }

    // reactive power
    if (d.hvdc) out.reactive.push(`The converters on land give the reactive power: ${n} × ${num(d.hvdc.converter_mva)} MVA. They need no STATCOM, and DC cables have no charging current to compensate.`);
    else out.reactive.push(d.statcom_mvar ? `The turbines use up to ${num(d.q_share_pct)} % of their reactive capability. The rest comes from ${n} STATCOM${n > 1 ? 's' : ''} of ±${num(d.statcom_mvar)} Mvar, and shunt reactors take up ${num(d.compensation_pct)} % of the cable charging.`
        : d.q_share_pct < 0.5 ? `The reactive power requirement is met without the turbines and without a STATCOM. Shunt reactors take up ${num(d.compensation_pct)} % of the cable charging.`
        : `The turbines meet the reactive power requirement by themselves with up to ${num(d.q_share_pct)} % of their capability; no STATCOM is needed. Shunt reactors take up ${num(d.compensation_pct)} % of the cable charging.`);
    if (!d.hvdc && d.turbine_q === 'compensate') out.reactive.push('In normal operation the turbines also compensate the export cables, as chosen in the input data: they take up as much of the charging as they can, and the STATCOMs keep their range for changes. This needs the converters of the turbines in service without wind as well.');
    if (!d.hvdc && d.turbine_q === 'none') out.reactive.push('The turbines run at power factor 1, as chosen in the input data.');
    const margin = Math.min(...['pq', 'uq'].flatMap((k) => (c[k] && Number.isFinite(c[k].margin_max_mvar) ? [c[k].margin_max_mvar, c[k].margin_min_mvar] : [])));
    if (Number.isFinite(margin)) {
        out.reactive.push(margin < 0 ? `The requirement is missed by ${num(-margin)} Mvar at the worst point.` : `The smallest reserve against the requirement is ${num(margin)} Mvar${margin < 0.02 * s.installed_mw ? ', which is little: tolerances of the reactors and the transformer taps can use it up' : ''}.`);
    }

    // design
    const cost = investment(result);
    const biggest = Object.entries(result.capex).filter(([k]) => k !== 'offshore_platforms').sort((a, b) => b[1] - a[1]).slice(0, 2);
    out.design.push(`The electrical system costs ${million(cost.system)} with the unit costs of this study, without the offshore platforms (${million(cost.platforms)}). ${num(100 * biggest[0][1] / cost.system)} % of it are ${lower(COST_NAMES[biggest[0][0]] || biggest[0][0])} and ${num(100 * biggest[1][1] / cost.system)} % ${lower(COST_NAMES[biggest[1][0]] || biggest[1][0])}.`);
    if (d.hvdc) out.design.push(`Export by HVDC: ${num(d.hvdc.links)} link${d.hvdc.links > 1 ? 's' : ''}, ${d.hvdc.link}. The turbines are connected to the converter platform at ${num(d.array_kv)} kV. One outage of a converter or a cable loses ${num(d.hvdc.converter_mw)} MW${d.hvdc.poles > 1 ? ', the other pole goes on' : ''}.`);
    else if (d.stations === 1 && d.circuits_per_station === 1) out.design.push('There is one export circuit: after a failure of the export cable the whole wind farm is out of service until the repair, typically for weeks to months.');
    if (link?.chosen) out.design.push('The interlink between the offshore substations is open in normal operation. The switching sequence, the protection and the transfer capacity after a failure have to be agreed with the operator.');
    if (d.busbars) out.design.push(`${busbarSentence(d, s)} ${d.busbars.offshore === 'single' ? 'Work on an offshore busbar takes its transformer and strings out of service.' : 'With the double busbar offshore a busbar can be maintained without losing strings, for a larger and heavier switchgear room.'}`);

    // recommendations: every finding that is not simply met, and what a study of this kind cannot answer
    const r = out.recommendations;
    s.failed.forEach((k) => r.push(`${CHECK_NAMES[k]}: the requirement is not met. Change the design before going on.`));
    if (c.energisation?.status === 'review') r.push('Energising the export cable: check the delayed current zeros, and the closing sequence or pre-insertion resistors, in an EMT study.');
    if (c.rvc?.controlled_switching?.length) r.push('Rapid voltage change: specify circuit breakers with controlled switching for the transformers named in this check, and repeat the inrush calculation with the saturation curves of the manufacturer in an EMT study.');
    if (c.rvc?.status === 'review') r.push('Rapid voltage change: agree the outages or switching operations above the limit with the TSO.');
    if (c.harmonics && (c.harmonics.status === 'review' || d.filter_mvar)) r.push(`Harmonics: repeat the study with the background distortion and the impedance loci of the TSO and the emission of the turbine manufacturer${d.filter_mvar ? `, and confirm the ${num(d.filter_mvar)} Mvar filter with them` : ''}.`);
    if (d.hvdc) r.push('HVDC: agree the largest permitted loss of power with the TSO, and obtain the losses, the capability and the prices of the converters from the manufacturers; they decide the comparison with AC.');
    if (c.grid_strength?.status === 'review') r.push(`Grid strength: the short-circuit ratio is ${num(c.grid_strength.scr, 1)}. Check the stability of the converter controls with the Weak Grid Connection study and the models of the manufacturers.`);
    if (c.stability) r.push('Fault ride-through: repeat the simulation with validated models of the turbine and STATCOM manufacturers; the first cycles after a fault need an EMT model.');
    if (c.availability?.status === 'review') r.push('Reliability: a limit is not met. Compare more export circuits, spare capacity, an interlink or shorter repair times.');
    if (!c.availability) r.push('Reliability: run the reliability study if the TSO or the investor asks for an availability of the export system.');
    if (!c.short_circuit) r.push('Short circuit: the study was not run, so the switchgear has no breaking current yet.');
    r.push('Cables: replace the typical cable data by those of the manufacturer, and measure the thermal resistivity of the soil along the route. J-tubes, crossings and the landfall need their own rating.');
    r.push('Costs: the unit costs are planning values from public sources. Replace them by quotations and repeat the comparison of the options.');
    r.push('Protection, insulation coordination and the control of the reactive power were not part of this study.');
    out.energy = `Of ${num(e.gross_mwh / 1000)} GWh per year the electrical system loses ${num(e.losses_pct, 2)} %, and ${num(e.not_exported_pct, 2)} % is not exported because of failures of the export system. ${num(e.net_mwh / 1000)} GWh per year reach the connection point.`;
    return out;
}

/** A table of resultTables() with its numbers as texts; columns: which ones, in this order. */
function addTable(doc, tab, { columns = null, rows = null, caption = null, size = 8.5, head = null } = {}) {
    if (!tab) return;
    const use = columns || tab.head.map((_, i) => i);
    const digits = (i) => tab.digits[i];
    const cell = (v, i) => (typeof v === 'number' ? num(v, digits(i) === 'auto' ? (Number.isInteger(v) ? 0 : 1) : digits(i) ?? 0) : v === null || v === undefined || v === '' ? '–' : String(v));
    doc.table(head || use.map((i) => tab.head[i]), (rows || tab.rows).map((r) => use.map((i) => cell(r[i], i))), {
        align: use.map((i) => (digits(i) === null || digits(i) === undefined ? 'left' : 'right')), size, caption: caption ?? tab.title
    });
}

/**
 * The report. pictures: { drawings: [{ picture, title }], options, loading, levels, profile: { picture, title }, temperature: { picture, title }, pq, uq, stability, harmonics, losses, capex, interlinks },
 * each a PNG { data, width, height } or missing. inputs: [[step, field, value, unit]].
 */
export function buildWordReport({ result, request, inputs = [], meta = {}, comments = {}, pictures = {}, station = null, date = new Date() }) {
    const { design: d, summary: s, checks: c, energy: e, layout, interlink: link, cable_loading: loads } = result;
    const t = resultTables(result);
    const say = commentary(result);
    const project = meta.project || 'Offshore wind farm';
    const title = `${project}: electrical system`;
    const doc = new DocxDocument({ title, author: meta.drawn, subject: 'Design of the electrical system of an offshore wind farm', header: [project, meta.number, meta.revision ? `Revision ${meta.revision}` : ''].filter(Boolean).join('  |  '), date });
    const table = (result.circuits || []).find((r) => r.kv === d.export_kv && r.stations === d.stations);
    const own = (key, name = 'Comment') => { if (comments[key]?.trim()) doc.remark(name, comments[key]); };
    const picture = (p, caption, more = {}) => { if (p) doc.picture(p, { caption, ...more }); };
    const n = d.n_circuits;

    // ---- title page
    doc.text(project, 'Title').text('Design of the electrical system, from the wind turbines to the connection to the TSO grid', 'Subtitle');
    const facts = [['Client', meta.client], ['Document number', meta.number], ['Revision', meta.revision], ['Status', meta.status || 'Preliminary design'], ['Date', meta.date || date.toISOString().slice(0, 10)], ['Prepared', meta.drawn],
        ['Checked', meta.checked], ['Approved', meta.approved]].filter(([, v]) => v);
    doc.table(['', ''], facts.map(([a, b]) => [{ text: a, bold: true }, b]), { widths: [1, 3], size: 10 });
    doc.pageBreak().contents().pageBreak();

    // ---- 1 summary
    doc.heading(1, 'Summary');
    doc.text(`This report describes the electrical system of an offshore wind farm with ${s.turbines} turbines and ${num(s.installed_mw)} MW, connected to the ${num(s.grid_kv)} kV grid. The turbines feed ${d.stations === 1 ? 'one offshore substation' : `${d.stations} offshore substations`} ` +
        `through ${num(layout.totals.length_km)} km of ${num(d.array_kv)} kV array cables. ${d.hvdc ? `${d.hvdc.links === 1 ? 'One HVDC link' : `${num(d.hvdc.links)} HVDC links`} (${d.hvdc.link}) lead${d.hvdc.links === 1 ? 's' : ''} to the shore.` : `${n === 1 ? 'One export circuit' : `${n} export circuits`} at ${num(d.export_kv)} kV lead${n === 1 ? 's' : ''} to the shore.`}`);
    doc.text(s.status === 'fail' ? [['The design does not meet every requirement: ', { bold: true }], `${list(s.failed.map((k) => CHECK_NAMES[k]))}.`] : s.status === 'review'
        ? [['Every calculated requirement is met. ', { bold: true }], `Points that need attention: ${list(s.review.map((k) => lower(CHECK_NAMES[k])))}.`] : [['The design meets every requirement that was checked.', { bold: true }]]);
    doc.table(['Quantity', 'Value'], [
        ['Installed power', `${num(s.installed_mw)} MW, ${s.turbines} turbines`], ['Array cables', `${num(d.array_kv)} kV, ${layout.totals.strings} strings, ${num(layout.totals.length_km)} km`],
        [d.hvdc ? 'Converter platforms' : 'Offshore substations', `${d.stations}, with ${n * d.transformers_per_circuit} transformers of ${num(d.trafo_off.sn_mva)} MVA`], [d.hvdc ? 'HVDC links' : 'Export circuits', d.hvdc ? `${num(d.hvdc.links)} × ${d.hvdc.link}, ${d.hvdc.cables} × ${d.cables.sea.name}` : `${n} × ${d.cables.sea.name}`], ...(d.hvdc ? [['Converters on land', `${n} × ${num(d.hvdc.converter_mva)} MVA`]] : []),
        ['Grid transformers', d.trafo_on ? `${n} × ${num(d.trafo_on.sn_mva)} MVA, ${num(d.trafo_on.vn_hv_kv)}/${num(d.trafo_on.vn_lv_kv)} kV` : 'none, export at the grid voltage'],
        ['Shunt reactors', `${num(n * (d.reactor_off_mvar + d.reactor_on_mvar) + (d.filter_reactor_mvar || 0))} Mvar`], ['STATCOMs', d.statcom_mvar ? `${n} × ±${num(d.statcom_mvar)} Mvar` : 'not needed'], ['Harmonic filter', d.filter_mvar ? `${num(d.filter_mvar)} Mvar${d.filter_reactor_mvar ? `, with a shunt reactor of ${num(d.filter_reactor_mvar)} Mvar` : ''}` : 'none'],
        ...(link ? [['Interlink between the substations', link.chosen ? `${num(link.rows.find((r) => r.kind === link.chosen).kv)} kV` : 'none']] : []),
        ...(loads ? [['Highest cable loading', loads.text.replace('Highest loading ', '').replace(/\.$/, '')]] : []),
        ['Electrical losses', `${num(e.losses_pct, 2)} % of the generation`], ['Energy at the connection point', `${num(e.net_mwh / 1000)} GWh per year`], ['Investment, electrical system', million(investment(result).system)], ['Offshore platforms, not included', million(investment(result).platforms)], ['Lifetime cost', `${million(s.lcc)}, present value over ${num(result.economics.years)} years`]
    ], { widths: [2, 4], caption: 'Key figures', size: 9.5 });
    own('summary');
    const checks = Object.keys(CHECK_NAMES).filter((k) => c[k]);
    doc.table(['Study', 'Result', 'Finding'], checks.map((k) => [CHECK_NAMES[k], { text: STATUS[c[k].status], bold: true, fill: FILL[c[k].status] }, c[k].text]), { widths: [2.4, 1.1, 8], caption: 'Results of the studies' });

    // ---- 2 basis
    doc.heading(1, 'Basis and assumptions');
    doc.heading(2, 'Site and cable routes');
    const lengths = [['Submarine cables', d.circuits.map((x) => `${num(x.sea_km, 1)} km`)], ['Landfall', d.circuits.map((x) => `${num(x.landfall_km, 1)} km`)], [d.cables.land?.material === 'overhead' ? 'Overhead line' : 'Land cables', d.circuits.map((x) => `${num(x.land_km, 1)} km`)]];
    doc.text(`The routes were found on the map around the exclusion zones and inside the corridors that were given. ${lengths.map(([a, b]) => `${a}: ${list([...new Set(b)])} per circuit`).join('. ')}${d.grid_km ? `. Grid connection: ${num(d.grid_km, 1)} km` : ''}.`);
    inputs.filter(([, f]) => f === 'Plot of the onshore substation').forEach(([, , v]) => doc.text(`The onshore substation stands on the plot ${v}.`));
    inputs.filter(([step]) => step === 'Routes on land').forEach(([, name, text]) => doc.text(`${name}: ${text}. The plots are listed in the input data at the end.`));
    const outlines = inputs.filter(([, f]) => String(f).startsWith('Outline of '));
    if (outlines.length) doc.text(`Sources of the outlines: ${outlines.map(([, f, v]) => `${f.replace('Outline of ', '')}: ${v}`).join('; ')}.`);
    doc.heading(2, 'Grid and grid code');
    const grid = Object.values(result.network?.elements || {}).find((x) => /^External Grid/.test(x.typ)) || {};
    doc.text(`Grid voltage ${num(s.grid_kv)} kV, ${num(result.network?.frequency || 50)} Hz. Short-circuit power at the connection point ${num(Number(grid.s_sc_max_mva))} MVA maximum and ${num(Number(grid.s_sc_min_mva))} MVA minimum. Requirements: ${s.code}.`);
    const code = request?.grid_code;
    [['pq', 'p_pu', 'P in pu of the installed power', 'P-Q requirement'], ['uq', 'u_pu', 'U in pu', 'U-Q requirement at full power']].forEach(([k, x, name, caption]) => {
        if (code?.[k]?.[x]?.length) doc.table([name, 'Q min, pu', 'Q max, pu'], code[k][x].map((v, i) => [num(v, 3), num(code[k].q_min_pu[i], 3), num(code[k].q_max_pu[i], 3)]), { align: ['right', 'right', 'right'], caption, widths: [1, 1, 1] });
    });
    doc.heading(2, 'Cables, soil and load over time');
    const env = request?.environment;
    if (env) {
        doc.table(['Place', 'Depth m', 'Thermal resistivity K·m/W', 'Temperature °C', 'Distance between circuits m'], [
            ['Seabed', num(env.sea_depth_m, 1), num(env.sea_rho, 2), num(env.sea_temp_c), 'laid apart'], ['Landfall', num(env.landfall_depth_m, 1), num(env.landfall_rho, 2), num(env.landfall_temp_c), num(env.landfall_spacing_m, 1)],
            ['Land', num(env.land_depth_m, 1), num(env.land_rho, 2), num(env.land_temp_c), num(env.land_circuit_spacing_m, 1)]], { align: ['left', 'right', 'right', 'right', 'right'], caption: 'Laying conditions' });
    }
    doc.text(`Load of the cables over time: ${result.cable_load}.`);
    if (result.cable_load_profile?.events.length) doc.text(`Load in per unit of full wind power: ${describeLoad(result.cable_load_profile.events)}.`);
    picture(pictures.load, 'Load of the cables over time', { w: 135 });
    if (d.cross_sections) {
        doc.text(`Different cross-sections: ${num(d.cross_sections.array)} for the array cables (at most ${num(d.cross_sections.array_max)} allowed) and ${num(d.cross_sections.export)} for the export cables (at most ${num(d.cross_sections.export_max)}).`);
    }
    doc.heading(2, 'Methods and standards');
    doc.bullets([
        'Load flow: Newton-Raphson on the full network with every turbine, transformer and array cable.',
        'Cable ratings: IEC 60287, raised for the load over time with the transient method of IEC 60853-2 and the wind load event of CIGRE TB 610.',
        ...(c.short_circuit ? ['Short circuit: IEC 60909, maximum currents.'] : []), ...(c.stability ? ['Fault ride-through: time-domain simulation with generic converter models (REGCA1, REECA1).'] : []),
        ...(c.harmonics ? ['Harmonics: propagation of the emission of all turbines, and amplification of the background distortion.'] : []),
        ...(c.availability ? ['Reliability: failure rates and repair times of every device, with a load flow for every outage.'] : []),
        ...Object.keys(CHECK_NAMES).filter((k) => c[k]?.engine).map((k) => `${CHECK_NAMES[k]}, calculated with: ${c[k].engine}.`),
        'Economy: investment, and the present value of losses, of energy not exported and of operation.', 'Array cables: layout with the optimiser OptiWindNet of DTU.'
    ]);
    doc.heading(2, 'Assumptions and limits');
    doc.bullets(result.assumptions || []);
    own('assumptions');

    // ---- 3 design
    doc.heading(1, 'Proposed design');
    say.design.forEach((x) => doc.text(x));
    own('design');
    addTable(doc, t.equipment, { caption: 'Equipment' });
    if (d.aux) {
        const a = d.aux.trafo;
        doc.heading(2, 'Earthing and auxiliary supply offshore');
        doc.text(`The main transformers have a delta winding on the array side, so the array busbars have no neutral of their own. Every array busbar therefore has an earthing transformer (${num(a.sn_mva, a.sn_mva < 1 ? 2 : 1)} MVA, ${num(a.vn_hv_kv)}/${num(a.vn_lv_kv, 1)} kV, ${a.connection}). ` +
            `Its zero-sequence impedance gives an earth-fault current of ${num(a.earth_fault_ka, 1)} kA, which the protection can detect. The second winding supplies the platform: ${num(d.aux.load_mw, 2)} MW per substation, and every transformer can supply all of it.`);
    }
    if (pictures.drawings?.length) {
        doc.section('a3');
        doc.heading(2, 'Drawings');
        pictures.drawings.forEach((x) => picture(x.picture, x.title, { reserve: 30 }));
        doc.section('portrait');
    }

    // ---- 4 options
    doc.heading(1, 'Comparison of options');
    doc.text(`${num(result.options_compared)} combinations of voltage, number of circuits, transformers and cables were compared by lifetime cost. The best ones were sized with load flows at every corner of the reactive power requirement.`);
    say.options.forEach((x) => doc.text(x));
    const compared = result.alternatives.find((a) => a.chosen);
    if (compared && Math.abs(compared.lcc - s.lcc) > 0.002 * s.lcc) {
        doc.text(`The comparison is made before the harmonic filter is added and with simplified losses. With both, the lifetime cost of the design is ${million(s.lcc)}, as in the summary; the same corrections would apply to the other options.`);
    }
    addTable(doc, t.options, { columns: [0, 1, 4, 5, 6, 8, 9, 10, 12], caption: 'Options, cheapest first' });
    picture(pictures.options, 'Lifetime cost of the options');
    if (result.technology) {
        doc.text(result.technology.text);
        addTable(doc, t.technology);
        picture(pictures.technology, 'Lifetime cost of AC and HVDC over the length of the submarine cable', { w: 135 });
    }
    if (d.hvdc && c.dc_link) doc.text(c.dc_link.text);
    addTable(doc, t.circuits, { columns: [0, 1, 2, 3, 5, 6, 7], caption: 'Number of export cables' });
    if (table?.kms) doc.table(['Number of export cables', `At ${num(d.export_kv)} kV`], countFacts(table), { widths: [1.4, 4], caption: `How the number was found at ${num(d.export_kv)} kV` });
    if (t.conductors) addTable(doc, t.conductors);
    if (link) {
        doc.heading(2, 'Interlink between the offshore substations');
        doc.text(link.text);
        picture(pictures.interlinks, 'Interlinks: value of the energy saved against cost');
        addTable(doc, t.interlinks, { columns: [0, 1, 2, 3, 4, 7, 8, 9, 10], caption: 'Interlinks compared' });
    }

    // ---- the onshore substation: text, checks and tables of stationReport(), with its drawings and pictures
    if (station) {
        doc.heading(1, 'Onshore substation');
        const own3 = pictures.substation || {};
        station.text.forEach((x) => doc.text(x));
        if (own3.views?.[0]) picture(own3.views[0].picture, own3.views[0].title);
        doc.table(['Check', 'Result', 'Finding'], station.checks.map((x) => [x.title, { text: { pass: 'fits', review: 'look at this', fail: 'does not fit' }[x.status], bold: true, fill: FILL[x.status] }, x.text]), { widths: [2, 1.2, 8], caption: 'Checks of the layout' });
        if (own3.views?.[1]) picture(own3.views[1].picture, own3.views[1].title);
        station.tables.forEach((x) => addTable(doc, x));
        if (own3.drawings?.length) {
            doc.section('a3');
            doc.heading(2, 'Drawings of the onshore substation');
            own3.drawings.forEach((x) => picture(x.picture, x.title, { reserve: 30 }));
            doc.section('portrait');
        }
    }

    // ---- 5 results
    doc.heading(1, 'Results of the studies');
    own('results');
    doc.heading(2, 'Load flow and cable loading');
    if (c.load_flow) doc.text(c.load_flow.text);
    say.cables.forEach((x) => doc.text(x));
    picture(pictures.loading, 'Loading of every cable, in % of its max_i_ka');
    if (loads) {
        const top = [...loads.rows].sort((a, b) => b.worst_pct - a.worst_pct).slice(0, 12);
        doc.table(['Cable', 'max_i_ka A', 'Full power A', 'Full power %', 'Grid code A', 'Grid code %'], top.map((r) => [r.label, num(1000 * r.max_i_ka), num(1000 * r.i_ka), num(r.loading_pct, 1), num(1000 * r.worst_i_ka), { text: num(r.worst_pct, 1), bold: r.worst_pct > 100, fill: r.worst_pct > 100 ? FILL.fail : undefined }]),
            { align: ['left', 'right', 'right', 'right', 'right', 'right'], widths: [4.4, 1.1, 1.1, 1.1, 1.1, 1.1], caption: 'The most loaded cables; all of them are in the appendix' });
    }
    picture(pictures.levels, 'Loading over the output of the wind farm', { w: 135 });
    if (pictures.profile) picture(pictures.profile.picture, pictures.profile.title, { w: 135 });
    doc.heading(2, 'Cable ratings in the soil');
    if (c.ampacity) doc.text(c.ampacity.text);
    addTable(doc, t.ampacity, { columns: [0, 1, 3, 4, 5, 6, 7, 8, 9], caption: 'Cable ratings' });
    if (pictures.temperature) picture(pictures.temperature.picture, pictures.temperature.title, { w: 135 });
    if (c.pq || c.uq) {
        doc.heading(2, 'Reactive power capability');
        ['pq', 'uq'].filter((k) => c[k]).forEach((k) => doc.text(c[k].text));
        say.reactive.forEach((x) => doc.text(x));
        picture(pictures.pq, 'P-Q capability at the connection point', { w: 135 });
        picture(pictures.uq, 'U-Q capability at full power', { w: 135 });
        addTable(doc, t.pq);
        addTable(doc, t.uq);
        if (t.currents) {
            doc.heading(2, 'Highest current of the export cables in the capability studies');
            doc.text('The P-Q and U-Q studies look for the most reactive power the design can give or take. That is more than the grid code asks for, so the currents are higher than at the corners of the requirement, for which the cables are chosen.');
            const all = ['pq', 'uq'].flatMap((k) => Object.entries(c[k]?.currents?.highest || {}));
            const [place] = all.reduce((a, b) => (b[1].loading_pct > a[1].loading_pct ? b : a));
            picture(pictures.current_pq, `Current ${CURRENT_PLACES[place]} in the P-Q study, the cable with the highest loading`, { w: 135 });
            picture(pictures.current_uq, `Current ${CURRENT_PLACES[place]} in the U-Q study`, { w: 135 });
            addTable(doc, t.currents, { columns: [0, 1, 2, 3, 4, 5, 6, 8, 9], caption: 'Highest currents' });
        }
    }
    if (t.reactive_levels) {
        doc.heading(2, 'Reactive power in normal operation');
        if (t.turbine_q) {
            doc.text('The work can be shared between the turbines, shunt reactors and STATCOMs. Each share of the turbines was sized with the first choice of cables, before the harmonic filter.');
            addTable(doc, t.turbine_q);
        }
        addTable(doc, t.reactive_levels);
    }
    if (c.control) {
        doc.heading(2, 'Plant control');
        doc.text(c.control.text);
        addTable(doc, t.controllers);
        addTable(doc, t.control, { columns: [0, 1, 2, 3, 4, 5, 6, 9], caption: 'Load flows with the controllers' });
    }
    if (c.short_circuit) {
        doc.heading(2, 'Short circuit');
        doc.text(c.short_circuit.text);
        addTable(doc, t.short_circuit);
    }
    doc.heading(2, 'Energising an export circuit');
    if (c.energisation) doc.text(c.energisation.text);
    if (c.rvc) {
        doc.heading(2, 'Rapid voltage change');
        doc.text(c.rvc.text);
        addTable(doc, t.rvc);
        picture(pictures.inrush, 'Voltage while a transformer is energised, with and without controlled switching', { w: 135 });
        (c.rvc.assumptions || []).forEach((x) => doc.text(x));
    }
    doc.heading(2, 'Grid strength and fault ride-through');
    ['grid_strength', 'stability'].filter((k) => c[k]).forEach((k) => doc.text(c[k].text));
    picture(pictures.stability, 'Voltages during and after the fault', { w: 135 });
    if (c.harmonics) {
        doc.heading(2, 'Harmonics');
        doc.text(c.harmonics.text);
        addTable(doc, t.harmonic_data);
        picture(pictures.background, 'Background of the grid, alone and with the wind farm connected, without a filter', { w: 135 });
        picture(pictures.filtered, 'The same with the filter', { w: 135 });
        picture(pictures.harmonics, 'Harmonic voltages caused by the wind farm', { w: 135 });
    }
    if (c.availability) {
        doc.heading(2, 'Reliability of the export system');
        doc.text(c.availability.text);
        addTable(doc, t.availability);
        addTable(doc, t.availability_devices);
    }

    const further = reported(result);
    if (further.length) {
        doc.heading(1, 'Further analyses');
        doc.text('Studies that were set up on the finished design, on its network and with their own settings.');
        further.forEach((x) => {
            doc.heading(2, x.name);
            doc.text(x.summary.text);
            doc.table(['Setting', 'Value'], x.settings, { widths: [1.2, 3], caption: `${x.name}: settings` });
            addTable(doc, levelTable(x));
            const shown = pictures.further?.[x.id];
            if (shown) picture(shown.picture, shown.title, { w: 135 });
            addTable(doc, pointTable(x));
        });
    }

    // ---- 6 losses and cost
    doc.heading(1, 'Losses, energy and cost');
    doc.text(say.energy);
    picture(pictures.losses, 'Energy losses per year', { w: 135 });
    addTable(doc, t.losses);
    doc.text(COVERS);
    picture(pictures.capex, 'Investment in the electrical system', { w: 135 });
    addTable(doc, t.capex);
    addTable(doc, t.economics);

    // ---- 7 conclusions
    doc.heading(1, 'Conclusions and recommendations');
    doc.text(s.status === 'fail' ? 'The design needs changes before it can be used.' : `The proposed electrical system meets the requirements that were calculated${s.review.length ? ', with the points below to be settled' : ''}. It is a preliminary design: it fixes the concept and the main ratings, not the final equipment.`);
    if (comments.recommendations?.trim()) doc.bullets(comments.recommendations.split(/\n+/).map((x) => x.trim()).filter(Boolean));
    doc.bullets(say.recommendations);
    if (result.notes?.length) {
        doc.heading(2, 'Notes of the calculation');
        doc.bullets(result.notes);
    }

    // ---- appendices
    doc.section('landscape');
    if (inputs.length) {
        doc.appendixHeading('Input data');
        doc.table(['Step', 'Input', 'Value', 'Unit'], inputs.map((r) => r.map((v) => (v === '' || v === null ? '' : typeof v === 'number' ? String(v) : v))), { widths: [2, 4, 3, 1.4] });
    }
    if (t.cable_loading) {
        doc.appendixHeading('Loading of every cable');
        addTable(doc, t.cable_loading, { size: 8 });
        addTable(doc, t.cable_levels, { size: 8 });
    }
    doc.appendixHeading('Array cable strings and quantities');
    addTable(doc, t.strings);
    addTable(doc, t.quantities);
    if (t.harmonics) {
        doc.appendixHeading('Harmonic voltages');
        addTable(doc, t.harmonics);
    }
    return doc;
}
