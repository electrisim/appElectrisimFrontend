/**
 * Microgrid Design: the drawing set for a report. Sheets: single line diagram with switchgear, cables and ratings, and the
 * equipment schedule. Frame, title block and symbols are those of the offshore wind farm design (IEC 60617).
 * No DOM access; checked by scripts/microgrid-design.test.js.
 */
import { textWidth } from '../utils/vectorDrawing.js?v=ecaa69fcf6';
import { BUS, LEGEND, M, Pen, S, THIN, WIRE, choosePaper, legend, newSheet, notes, ratedCurrent, ratedVoltage, tableSheets } from '../owfDesign/singleLine.js?v=c6bcec7ae4';

const BREAKING_KA = [16, 20, 25, 31.5, 40, 50, 63];
const [FEEDER, PLANT, BATTERY, BETWEEN] = [44, 28, 28, 27];     // width of the bays, and from one busbar section to the next
const [HV_BAR, MV_BAR] = [30, 86];                              // heights of the busbars
const [FIRST, STEP] = [54, 60];                                 // from the busbar to the first place, and on to the next
const g = (v, d = 3) => String(Number(Number(v).toPrecision(d)));
const one = (v) => Number(v).toFixed(1);

/** The network of the result by busbar section, with the ratings of its switchgear. */
export function microgridData(result) {
    const elements = Object.values(result.network.elements);
    const hint = (e) => result.network.hints[e.name] || {};
    const of = (role, more = {}) => elements.filter((e) => hint(e).role === role && Object.entries(more).every(([k, v]) => hint(e)[k] === v));
    const { plan, checks } = result;
    const [kvh, kvm] = [plan.pcc.kv, plan.kv];
    const [grid] = of('grid');
    const amps = (mva, kv) => 1000 * mva / (Math.sqrt(3) * kv);
    const breaking = (ik) => (ik ? BREAKING_KA.find((x) => x >= ik) || Math.ceil(ik) : null);
    const ik = { hv: amps(Number(grid.s_sc_max_mva), kvh) / 1000, mv: checks.ik_ka };
    const bay = (kv, current) => ({ kv, um: ratedVoltage(kv), ir: ratedCurrent(current, kv), ik: breaking(kv === kvh ? ik.hv : ik.mv) });
    const cable = (e) => ({ n: Number(e.parallel), mm2: Number(/3x([\d.]+) mm²/.exec(e.userFriendlyName)[1]), km: Number(e.length_km), amps: 1000 * Number(e.max_i_ka) * Number(e.parallel) });
    const powers = new Map(plan.sites.map((s) => [s.name, s.mwp]));
    const bare = (e, kv) => e.userFriendlyName.replace(new RegExp(` ${kv} kV$`), '');
    const sections = of('bar').sort((a, b) => hint(a).section - hint(b).section).map((bar) => {
        const at = { section: hint(bar).section };
        const [trafo] = of('trafo', at);
        const feeders = [...new Set(of('place', at).map((p) => hint(p).feeder))].sort((a, b) => a - b).map((feeder) => {
            const places = of('place', { ...at, feeder }).sort((a, b) => hint(a).order - hint(b).order).map((bus) => {
                const roof = of('roof').find((e) => e.bus === bus.name);
                return { name: bare(bus, kvm), cable: cable(of('feeder').find((e) => e.busTo === bus.name)), mw: Number(of('load').find((e) => e.bus === bus.name).sn_mva) / 1.05, roof: roof ? Number(roof.sn_mva) : 0 };
            });
            return { places, bay: bay(kvm, places[0].cable.amps) };
        });
        const plants = of('plant', at).sort((a, b) => hint(a).plant - hint(b).plant).map((bus) => {
            const name = bare(bus, kvm);
            const c = cable(of('plant_line').find((e) => e.busTo === bus.name));
            const source = [...of('solar'), ...of('gen')].find((e) => e.bus === bus.name);
            return { name, cable: c, bay: bay(kvm, c.amps), mw: Number(source.sn_mva) / 1.05, mwp: powers.get(name) || null, kind: plan.plants.find((p) => p.name === name)?.kind || 'solar' };
        });
        const [battery] = of('battery', at);
        return {
            number: at.section + 1, feeders, plants, trafo: { mva: Number(trafo.sn_mva), group: trafo.vector_group, vk: Number(trafo.vk_percent) },
            battery: battery ? { mw: Number(battery.max_p_mw), mwh: Number(battery.max_e_mwh), mva: Number(battery.sn_mva), bay: bay(kvm, amps(Number(battery.sn_mva), kvm)) } : null,
            hv: bay(kvh, amps(Number(trafo.sn_mva), kvh)), mv: bay(kvm, amps(1.2 * Number(trafo.sn_mva), kvm))
        };
    });
    const incoming = bay(kvh, amps(sections.reduce((a, s) => a + s.trafo.mva, 0), kvh));
    return { kvh, kvm, sections, incoming, ik, name: plan.pcc.name, sk: Number(grid.s_sc_max_mva), limit: result.goal.limit };
}

// ---- symbols of this drawing -------------------------------------------------------------------------------------------------

const drawBattery = (p) => {
    p.draw([[0, 0], [1, 0]]).draw([[1, -2.4], [1, 2.4]]).draw([[2, -1.2], [2, 1.2]], 0.7).draw([[3, -2.4], [3, 2.4]]).draw([[4, -1.2], [4, 1.2]], 0.7);
    return p.go(4);
};
const drawLoad = (p) => {
    const tip = [[3.4, -1.3], [6.4, 0], [3.4, 1.3]].map(([a, c]) => p.at(a, c));
    p.draw([[0, 0], [3.4, 0]]).sheet.poly(tip, { width: THIN, stroke: p.color, fill: p.color }, true);
    return p.go(6.4);
};
/** Solar panels: a rectangle with the triangle of the light side. */
const drawPanels = (p, h = 5) => {
    const [x, y] = p.at(h / 2);
    p.sheet.rect(x - 3.4, y - h / 2, 6.8, h, { width: WIRE, stroke: p.color, fill: '#ffffff' });
    p.sheet.poly([[x - 3.4, y - h / 2], [x, y + 0.4], [x + 3.4, y - h / 2]], { width: THIN, stroke: p.color });
    return p.go(h);
};
const NEW_SYMBOLS = [['Solar panels', 7, (p) => drawPanels(p)], ['Converter', 7, (p) => p.converter(7)], ['Battery', 7, (p) => drawBattery(p.wire(1)).wire(1)], ['Load of a place', 7, (p) => drawLoad(p)]];

const fitted = (text, room, size) => { let s = size; while (textWidth(text, s) > room && s > 1.3) s -= 0.05; return s; };
const cableText = (c) => `${c.n} × 3 × ${g(c.mm2, 4)} mm² Al, ${one(c.km)} km`;

/** { width, height, draw(sheet) } of the diagram in mm. */
export function overall(data, { detailed, colors }) {
    const [hv, mv] = [colors(data.kvh), colors(data.kvm)];
    const width = (s) => (s.battery ? BATTERY : 0) + s.feeders.length * FEEDER + s.plants.length * PLANT;
    let at = 0;
    const columns = data.sections.map((s) => {
        const w = Math.max(width(s), 56);
        const c = { s, x: at, w };
        at += w + BETWEEN;
        return c;
    });
    const total = at - BETWEEN;
    const deepest = Math.max(1, ...data.sections.flatMap((s) => s.feeders.map((f) => f.places.length)));
    const height = MV_BAR + FIRST + (deepest - 1) * STEP + 24;
    const amps = (b) => `${b.ir} A`;

    const draw = (sheet) => {
        const text = (x, y, value, style = {}) => sheet.text(x, y, value, { size: S, ...style });
        // ---- connection to the operator
        const cx = columns[0].x + columns[0].w / 2;
        sheet.rect(cx - 6, 0, 12, 8, { width: WIRE, stroke: hv });
        [[-6, 0, 6, 8], [-6, 8, 6, 0], [0, 0, 0, 8], [-6, 4, 6, 4]].forEach(([a, b, c, d]) => sheet.line(cx + a, b, cx + c, d, { width: THIN, stroke: hv }));
        const room = Math.max(60, total - cx - 12);
        text(cx + 9, 2.6, 'Network of the distribution operator', { bold: true, size: M });
        text(cx + 9, 5.8, data.name, { size: fitted(data.name, room, S) });
        text(cx + 9, 8.8, `${g(data.kvh)} kV, S"k max ${g(data.sk, 5)} MVA`);
        const p = new Pen(sheet, cx, 8, 'down', hv).wire(2).disconnector().breaker('pcc');
        text(cx + 4, 16.5, `Connection point: ${g(data.incoming.um)} kV, ${amps(data.incoming)}${data.incoming.ik ? `, ${g(data.incoming.ik)} kA` : ''}; exchange up to ${g(data.limit)} MW`);
        if (detailed) p.ct();
        p.wire(HV_BAR - p.y).dot();
        const first = columns[0].x + columns[0].w / 2 - 14;
        const last = columns[columns.length - 1].x + columns[columns.length - 1].w / 2 + 14;
        sheet.line(first, HV_BAR, last, HV_BAR, { width: BUS, stroke: hv });
        text(first, HV_BAR - 1.8, `${g(data.kvh)} kV`, { size: M, bold: true });

        /** Switchgear of a bay at the medium-voltage busbar; returns the pen below it. */
        const bay = (x, b, tag) => {
            const q = new Pen(sheet, x, MV_BAR, 'down', mv).dot().disconnector().breaker(tag);
            text(x + 3, MV_BAR + 8.6, amps(b));
            if (detailed) q.ct();
            if (detailed) q.wire(0.8).earthingSwitch(-1);
            return q;
        };
        const cable = (q, to, c) => {
            const from = q.y;
            q.sealingEnd();
            q.wire(to - q.y);
            text(q.x + 2.9, to - 5.5, cableText(c), { angle: -90, size: fitted(cableText(c), to - from - 8, S) });
        };

        columns.forEach(({ s, x, w }, i) => {
            const tx = x + w / 2;
            const t = new Pen(sheet, tx, HV_BAR, 'down', hv).dot().disconnector().breaker('trafo-hv');
            text(tx + 4, HV_BAR + 8.6, `${amps(s.hv)}`);
            if (detailed) t.ct().wire(0.6).arrester(-1);
            t.wire(2);
            const ty = t.y;
            t.transformer(['YN', 'D'], [hv, mv], true);
            [[`Transformer ${s.number}`, true], [`${g(s.trafo.mva)} MVA`], [`${g(data.kvh)}/${g(data.kvm)} kV`], [`${s.trafo.group}, uk ${g(s.trafo.vk)} %`]].forEach(([line, bold], k) => text(tx + 7, ty + 3.4 + 3 * k, line, { bold }));
            if (detailed) t.ct();
            t.wire(1).breaker('trafo-mv');
            text(tx + 4, t.y - 1.4, amps(s.mv));
            t.disconnector().wire(MV_BAR - t.y).dot();
            sheet.line(x, MV_BAR, x + w, MV_BAR, { width: BUS, stroke: mv });
            text(x, MV_BAR - 1.8, `Busbar ${s.number}, ${g(data.kvm)} kV`, { size: M, bold: true });

            if (i < columns.length - 1) {
                const c = new Pen(sheet, x + w, MV_BAR, 'right', mv).wire(6).disconnector().breaker('coupler').disconnector();
                c.wire(x + w + BETWEEN - c.x);
                text(x + w + BETWEEN / 2, MV_BAR + 6, 'normally open', { align: 'center' });
            }

            let left = x;
            if (s.battery) {
                const bx = left + BATTERY / 2;
                left += BATTERY;
                const q = bay(bx, s.battery.bay, 'battery').wire(3);
                q.transformer(['D', 'y'], [mv, '#000000'], false, 2.4);
                q.wire(1.5).converter(7).wire(1.5);
                drawBattery(q);
                text(bx, q.y + 4.5, `Battery ${s.number}`, { align: 'center', bold: true });
                text(bx, q.y + 7.6, `${g(s.battery.mw)} MW / ${g(s.battery.mwh, 4)} MWh`, { align: 'center', size: fitted(`${g(s.battery.mw)} MW / ${g(s.battery.mwh, 4)} MWh`, BATTERY - 2, S) });
            }
            s.feeders.forEach((f) => {
                const fx = left + 9;
                left += FEEDER;
                let q = bay(fx, f.bay, 'feeder');
                f.places.forEach((place, k) => {
                    const y = MV_BAR + FIRST + k * STEP;
                    cable(q, y, place.cable);
                    sheet.line(fx - 5, y, fx + 32, y, { width: BUS * 0.7, stroke: mv });
                    q.dot();
                    text(fx + 5, y - 2, place.name, { bold: true, size: fitted(place.name, 25, M) });
                    const load = new Pen(sheet, fx + 11, y, 'down', mv).dot(0.4);
                    drawLoad(load);
                    text(load.x, load.y + 3, `${g(place.mw, 2)} MW`, { align: 'center' });
                    if (place.roof > 0.005) {
                        const roof = new Pen(sheet, fx + 25, y, 'down', mv).dot(0.4).wire(1.6).converter(5).wire(1);
                        drawPanels(roof, 4);
                        text(roof.x, roof.y + 3, `${g(place.roof, 2)} MWp`, { align: 'center' });
                    }
                    if (k < f.places.length - 1) q = new Pen(sheet, fx, y, 'down', mv).wire(3);
                });
            });
            s.plants.forEach((plant) => {
                const px = left + PLANT / 2;
                left += PLANT;
                const y = MV_BAR + FIRST;
                const q = bay(px, plant.bay, 'plant');
                cable(q, y, plant.cable);
                sheet.line(px - 6, y, px + 6, y, { width: BUS * 0.7, stroke: mv });
                q.dot().wire(2).transformer(['D', 'y'], [mv, '#000000'], false, 2.4);
                q.wire(1);
                if (plant.kind === 'wind') q.windTurbine(3);
                else if (plant.kind === 'biogas') { sheet.circle(q.x, q.y + 3, 3, { width: WIRE, stroke: q.color }); text(q.x, q.y + 3.9, 'G', { align: 'center', size: 2.6 }); q.go(6); } else { q.converter(6).wire(1); drawPanels(q); }
                text(px, q.y + 3.6, plant.name, { align: 'center', bold: true, size: fitted(plant.name, PLANT - 3, S) });
                text(px, q.y + 6.6, plant.mwp ? `${g(plant.mwp)} MWp / ${g(plant.mw)} MW` : `${g(plant.mw)} MW`, { align: 'center' });
            });
        });
    };
    return { width: total, height, draw };
}

function schedule(data, options, meta) {
    const { sections: list } = data;
    const cables = new Map();
    const add = (use, c) => { const key = `${use}|${c.mm2}`; const old = cables.get(key) || { use, mm2: c.mm2, runs: 0, km: 0 }; old.runs += c.n; old.km += c.n * c.km; cables.set(key, old); };
    list.forEach((s) => { s.feeders.forEach((f) => f.places.forEach((p) => add('Feeders to the places', p.cable))); s.plants.forEach((p) => add('Cables of the plants', p.cable)); });
    const bays = new Map();
    const count = (where, b) => { const key = `${where}|${b.ir}`; const old = bays.get(key) || { where, b, n: 0 }; old.n++; bays.set(key, old); };
    count(`Connection point, ${g(data.kvh)} kV`, data.incoming);
    list.forEach((s, i) => {
        count(`Transformers, ${g(data.kvh)} kV side`, s.hv);
        count(`Transformers, ${g(data.kvm)} kV side`, s.mv);
        s.feeders.forEach((f) => count('Feeders', f.bay));
        s.plants.forEach((p) => count('Solar farms and other plants', p.bay));
        if (s.battery) count('Batteries', s.battery.bay);
        if (i) count('Bus couplers', s.mv);
    });
    const order = [...new Set([...bays.values()].map((x) => x.where))];
    const rowsOfBays = [...bays.values()].sort((a, b) => order.indexOf(a.where) - order.indexOf(b.where) || a.b.ir - b.b.ir);
    const right = 'right';
    const blocks = [
        ['Transformers', [['Name'], ['Rating\nMVA', right], ['Voltages\nkV', right], ['Vector\ngroup'], ['uk\n%', right]], list.map((s) => [`Transformer ${s.number}`, g(s.trafo.mva), `${g(data.kvh)}/${g(data.kvm)}`, s.trafo.group, g(s.trafo.vk)])],
        ['Battery storage', [['Name'], ['Power\nMW', right], ['Energy\nMWh', right], ['Converter\nMVA', right]], list.filter((s) => s.battery).map((s) => [`Battery ${s.number}`, one(s.battery.mw), one(s.battery.mwh), one(s.battery.mva)])],
        ['Solar farms and other plants', [['Name'], ['Busbar', right], ['Panels\nMWp', right], ['Power\nMW', right], ['Cable\nkm', right]], list.flatMap((s) => s.plants.map((p) => [p.name, String(s.number), p.mwp ? one(p.mwp) : null, one(p.mw), one(p.cable.km)]))],
        ['Places', [['Name'], ['Busbar', right], ['Highest\nload MW', right], ['Solar on\nroofs MWp', right]], list.flatMap((s) => s.feeders.flatMap((f) => f.places.map((p) => [p.name, String(s.number), one(p.mw), one(p.roof)])))],
        [`Cables, ${g(data.kvm)} kV, single-core XLPE aluminium`, [['Use'], ['Section\nmm²', right], ['Three-phase\ncircuits', right], ['Length\nkm', right]], [...cables.values()].sort((a, b) => a.use.localeCompare(b.use) || a.mm2 - b.mm2).map((c) => [c.use, g(c.mm2, 4), String(c.runs), one(c.km)])],
        ['Switchgear: circuit breaker bays', [['Place'], ['Number', right], ['Rated\nvoltage kV', right], ['Rated\ncurrent A', right], ['Breaking\ncurrent kA', right]], rowsOfBays.map(({ where, b, n }) => [where, String(n), g(b.um), String(b.ir), b.ik ? g(b.ik) : null])],
        ['Short-circuit currents (IEC 60909, maximum)', [['Place'], ['kV', right], ['I"k3\nkA', right]], [['Connection point, from the operator', g(data.kvh), one(data.ik.hv)], ...(data.ik.mv ? [['Busbars', g(data.kvm), one(data.ik.mv)]] : [])]]
    ].filter(([, , rows]) => rows.length);
    const sheets = tableSheets(blocks, options, meta);
    notes(sheets[0], 'Basis', ['Cables: sized for current and voltage in the load flows of the study.', 'Rated voltages: IEC 62271-1. Rated currents and breaking currents: the next standard value.', 'Preliminary design: replace typical data with those of the manufacturers.']);
    return sheets;
}

/** The drawing set of a design. options: { meta: title block, detailed, coloured, paper: 'auto' or A3 to A0 } */
export function microgridSheets(result, { meta: given = {}, detailed = true, coloured = true, paper = 'auto' } = {}) {
    const meta = { ...given, project: given.project || `Microgrid ${result.commune.name}`, study: 'Microgrid Design (Beta)' };
    const data = microgridData(result);
    const colors = (kv) => (coloured ? (kv === data.kvh ? '#a81c1c' : '#1a6b2f') : '#000000');
    const options = { detailed, colors, paper };
    const drawing = overall(data, options);
    const fit = choosePaper(drawing.width, drawing.height, paper);
    const sheet = newSheet(fit.name, 'Single line diagram', meta);
    const { area } = sheet;
    sheet.within(area.x + (area.w - drawing.width * fit.k) / 2, area.y + 2 + Math.max(0, (area.h - drawing.height * fit.k) / 3), fit.k, () => drawing.draw(sheet));
    const { breakers } = sheet;
    const kinds = new Set(data.sections.flatMap((s) => s.plants.map((p) => p.kind)));
    const names = ['Circuit breaker', 'Disconnector', 'Earthing switch', 'Current transformer', 'Surge arrester', 'Cable sealing end', 'Transformer with on-load tap changer', 'Converter', 'Solar panels', 'Load of a place',
        ...(data.sections.some((s) => s.battery) ? ['Battery'] : []), ...(kinds.has('wind') ? ['Wind turbine'] : [])];
    legend(sheet, names, coloured ? [[data.kvh, colors(data.kvh)], [data.kvm, colors(data.kvm)]] : [], detailed, [...LEGEND, ...NEW_SYMBOLS]);
    const feeder = data.sections[0].mv;
    notes(sheet, 'Notes', [
        `Medium-voltage switchgear: ${g(feeder.um)} kV${feeder.ik ? `, ${g(feeder.ik)} kA breaking current` : ''}; rated currents at the breakers. Proposed standard values (IEC 62271).`,
        'The bus couplers are open. When a transformer fails, a coupler closes and the neighbour supplies both busbars.',
        'Loads: highest demand of the place with its low-voltage network. Solar on roofs: all installations of the place together.',
        'Substations of the solar farms and 0.4 kV networks are drawn as one unit each.',
        detailed ? 'Disconnectors, earthing switches, current transformers and arresters: typical arrangement of a bay, not sized by the study.' : 'Disconnectors: typical arrangement of a bay.',
        'Switches are drawn open, as IEC 60617 shows them.', 'Beta: preliminary design, not for construction.'
    ]);
    const sheets = [sheet, ...schedule(data, options, meta)];
    sheets.forEach((s, i) => { s.index = i + 1; s.total = sheets.length; s.number(); });
    sheets.breakers = breakers;
    return sheets;
}
