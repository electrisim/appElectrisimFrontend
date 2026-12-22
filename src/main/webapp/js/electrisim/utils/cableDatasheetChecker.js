// cableDatasheetChecker.js - engineering checks between a cable datasheet and the Line model.
//
// Input: the parameters read from the datasheet (cableDatasheetParser.js) and the project
// information only the user knows (length, frequency, installation, derating, network voltage).
// Output: the Electrisim Line values with how each was derived, and a list of checks in four
// groups: units and reference conditions, frequency and connection basis, missing or
// conflicting values, and plausibility. An "error" blocks applying the values until the user
// confirms; "warn" asks for a look; "missing" says what the datasheet does not give.
//
// The checks support an engineering review. Passing them does not prove the real installation
// is represented correctly.
//
// Pure functions only (no DOM), so scripts/cable-datasheet.test.js runs them in Node.

import { CABLE_PARAMETERS, describeConditions } from './cableDatasheetParser.js?v=81179a97fb';

/** IEC 60228 class 2 (stranded) maximum DC resistance at 20 °C, Ω/km, plain conductors. */
export const IEC60228_CLASS2_MAX_R20 = {
    Cu: {
        0.5: 36.0, 0.75: 24.5, 1: 18.1, 1.5: 12.1, 2.5: 7.41, 4: 4.61, 6: 3.08, 10: 1.83, 16: 1.15,
        25: 0.727, 35: 0.524, 50: 0.387, 70: 0.268, 95: 0.193, 120: 0.153, 150: 0.124, 185: 0.0991,
        240: 0.0754, 300: 0.0601, 400: 0.0470, 500: 0.0366, 630: 0.0283, 800: 0.0221, 1000: 0.0176,
        1200: 0.0151, 1400: 0.0129, 1600: 0.0113,
    },
    Al: {
        10: 3.08, 16: 1.91, 25: 1.20, 35: 0.868, 50: 0.641, 70: 0.443, 95: 0.320, 120: 0.253,
        150: 0.206, 185: 0.164, 240: 0.125, 300: 0.100, 400: 0.0778, 500: 0.0605, 630: 0.0469,
        800: 0.0367, 1000: 0.0291,
    },
};

/** Temperature coefficient of resistance at 20 °C (IEC 60287-1-1), 1/K. */
const ALPHA20 = { Cu: 0.00393, Al: 0.00403 };
/** IEC 60949 adiabatic constants: K (A·√s/mm²) and β (K). */
const ADIABATIC = { Cu: { K: 226, beta: 234.5 }, Al: { K: 148, beta: 228 } };
/** Relative permittivity of the insulation (IEC 60287-1-1 Table 3). */
const EPS_R = { XLPE: 2.5, EPR: 3.0, PVC: 8.0, PE: 2.3, Paper: 4.0 };
/** Max. continuous conductor temperature by insulation (IEC 60502 / IEC 60364-5-52), °C. */
const MAX_OPERATING_TEMP = { XLPE: 90, EPR: 90, PVC: 70, PE: 70 };
/** Max. short-circuit conductor temperature by insulation (IEC 60502 / IEC 60949), °C. */
function shortCircuitLimit(insulation, crossSection) {
    if (insulation === 'XLPE' || insulation === 'EPR') return 250;
    if (insulation === 'PVC') return crossSection > 300 ? 140 : 160;
    return null;
}

const EPS0 = 8.8541878128e-12;

/** Round for display and for the Line dialog: 4 significant digits. */
export function sig(x, digits = 4) {
    if (!Number.isFinite(x)) return x;
    if (x === 0) return 0;
    return Number(x.toPrecision(digits));
}

const fmt = (x, d = 4) => (Number.isFinite(x) ? String(sig(x, d)) : '—');
const pct = (x) => `${x >= 0 ? '+' : ''}${(x * 100).toFixed(1)} %`;

/** Candidate chosen for a key: the user's choice (selection[key] = index) or the first readable one. */
export function chosen(extracted, key, selection = {}) {
    const list = extracted?.params?.[key] || [];
    if (!list.length) return null;
    const idx = selection[key];
    if (Number.isInteger(idx) && list[idx]) return list[idx];
    return list.find(c => c.ok) || list[0];
}

function num(extracted, key, selection) {
    const c = chosen(extracted, key, selection);
    return c && c.ok && Number.isFinite(c.value) ? c.value : null;
}

function src(c) {
    if (!c) return '';
    const page = c.page ? `p. ${c.page}` : '';
    const printed = c.rawValue != null && c.rawUnit != null ? `${c.rawValue} ${c.rawUnit}`.trim() : String(c.rawText || '');
    return [page, printed ? `"${printed}"` : ''].filter(Boolean).join(' ');
}

/** Datasheet frequency implied by X = 2πfL (L in mH/km): 50, 60, or the computed value. */
export function impliedFrequency(xOhmPerKm, lMhPerKm) {
    if (!(xOhmPerKm > 0) || !(lMhPerKm > 0)) return null;
    const f = xOhmPerKm / (2 * Math.PI * lMhPerKm / 1000);
    for (const nominal of [50, 60]) if (Math.abs(f - nominal) / nominal <= 0.03) return { f, nominal };
    return { f, nominal: null };
}

/** Coaxial capacitance per phase, nF/km, from conductor and insulation diameters (mm). */
export function geometricCapacitance(dConductorMm, dInsulationMm, epsR) {
    if (!(dConductorMm > 0) || !(dInsulationMm > dConductorMm) || !(epsR > 0)) return null;
    return 2 * Math.PI * EPS0 * epsR / Math.log(dInsulationMm / dConductorMm) * 1e12;
}

/** End temperature (°C) reached by an adiabatic short circuit (IEC 60949). */
export function adiabaticEndTemperature(currentA, durationS, crossSectionMm2, material, initialC) {
    const a = ADIABATIC[material];
    if (!a || !(currentA > 0) || !(durationS > 0) || !(crossSectionMm2 > 0)) return null;
    const k = currentA * Math.sqrt(durationS) / crossSectionMm2;
    return { k, endC: (initialC + a.beta) * Math.exp((k / a.K) ** 2) - a.beta };
}

/** Default project inputs. */
export function defaultProject(overrides = {}) {
    return {
        frequencyHz: 50,
        lengthKm: 1,
        installation: 'ground', // ground | air | duct | manual
        manualCurrentA: null,
        df: 1,
        parallel: 1,
        resistanceBasis: '20', // '20' (IEC 60909 / pandapower reference) | 'operating'
        zeroSequence: 'keep', // keep | estimate (datasheet values are always used when printed)
        useCableName: false,
        busVoltagesKv: null, // [from, to] nominal kV of the buses at the line ends, null if unknown
        existing: {}, // current Line dialog values
        ...overrides,
    };
}

/**
 * Evaluate the datasheet against the project.
 * Returns { values, derivations, checks, counts, blocking, summary }.
 */
export function evaluateCable(extracted, project, selection = {}) {
    const p = defaultProject(project);
    const checks = [];
    const derivations = {};
    const values = {};
    const add = (group, status, title, detail = '') => checks.push({ group, status, title, detail });
    const G_UNITS = 'Units and reference conditions';
    const G_FREQ = 'Frequency and connection basis';
    const G_MISS = 'Missing or conflicting values';
    const G_PLAUS = 'Plausibility';

    const c = (key) => chosen(extracted, key, selection);
    const v = (key) => num(extracted, key, selection);

    const material = (() => {
        const m = c('conductor_material')?.value;
        return m === 'Cu' || m === 'Al' ? m : null;
    })();
    const insulation = (() => {
        const m = c('insulation_material')?.value;
        return ['XLPE', 'EPR', 'PVC', 'PE', 'Paper'].includes(m) ? m : null;
    })();
    const S = v('cross_section');
    const nCores = v('n_cores');

    // ---------------------------------------------------------------- units
    const used = ['r_dc20', 'r_ac', 'screen_r_dc', 'reactance', 'inductance', 'capacitance', 'r0', 'x0', 'c0',
        'current_ground', 'current_air', 'current_duct', 'sc_current_conductor', 'max_conductor_temp', 'sc_temp',
        'u0', 'u', 'um', 'cross_section'];
    const unreadable = used.map(k => c(k)).filter(x => x && !x.ok);
    if (unreadable.length) {
        unreadable.forEach(x => add(G_UNITS, 'error', `${CABLE_PARAMETERS[x.key].label}: ${x.reason || 'value not readable'}`,
            `Printed as ${src(x)}. Correct the value or unit in the table.`));
    } else {
        const read = used.map(k => c(k)).filter(x => x && x.ok && x.rawUnit);
        const scaled = read.filter(x => Number.isFinite(x.factor) && x.factor !== 1);
        const examples = (scaled.length ? scaled : read).slice(0, 3).map(x => `${x.rawValue} ${x.rawUnit} → ${fmt(x.value)} ${x.unit}`);
        const anyAi = read.some(x => x.source === 'ai');
        add(G_UNITS, 'pass', 'All units recognised and converted',
            (examples.length ? `For example ${examples.join('; ')}.` : '') +
            (anyAi ? ' Units were converted by Electrisim, not by the AI model.' : ''));
    }

    // ---------------------------------------------------------------- resistance
    const rdc20 = v('r_dc20');
    const rac = v('r_ac');
    const racC = c('r_ac');
    const tMaxDs = v('max_conductor_temp');
    const tOp = tMaxDs ?? (insulation ? MAX_OPERATING_TEMP[insulation] : null);
    let racTemp = null;
    let racTempNote = '';
    if (racC) {
        if (racC.conditions?.temperatureC != null) { racTemp = racC.conditions.temperatureC; racTempNote = 'printed with the value'; }
        else if (tMaxDs != null) { racTemp = tMaxDs; racTempNote = racC.conditions?.atMaxOperatingTemp ? 'max. continuous conductor temperature from the datasheet' : 'assumed: max. conductor temperature from the datasheet'; }
        else if (tOp != null) { racTemp = tOp; racTempNote = `assumed: typical max. temperature for ${insulation}`; }
    }
    const alpha = ALPHA20[material || 'Cu'];
    let acdc = null; // skin + proximity factor at temperature
    if (rdc20 != null && rac != null && racTemp != null) {
        const rdcT = rdc20 * (1 + alpha * (racTemp - 20));
        acdc = rac / rdcT;
        const base = `R_DC(${racTemp} °C) = ${fmt(rdc20)} × (1 + ${alpha} × ${racTemp - 20}) = ${fmt(rdcT)} Ω/km; AC/DC ratio ${acdc.toFixed(3)}.`;
        if (acdc < 0.99) {
            add(G_UNITS, 'warn', `AC resistance is ${pct(acdc - 1).replace('-', '')} below the DC resistance at ${racTemp} °C`,
                `${base} The AC resistance at a temperature cannot be lower than the DC resistance at the same temperature. The two values are probably on different bases (e.g. IEC 60228 maximum vs. nominal) or rounded. Ask the manufacturer which applies; the difference changes losses and voltage drop by about ${Math.abs((acdc - 1) * 100).toFixed(0)} %.`);
        } else if (acdc > 1.6) {
            add(G_UNITS, 'warn', `AC/DC resistance ratio ${acdc.toFixed(2)} is unusually high`, `${base} Check the temperature basis of both values.`);
        } else {
            add(G_UNITS, 'pass', `AC and DC resistance are consistent (AC/DC ratio ${acdc.toFixed(3)} at ${racTemp} °C)`, base);
        }
        if (racTempNote.startsWith('assumed')) add(G_UNITS, 'warn', 'Temperature of the AC resistance is not printed', `Taken as ${racTemp} °C (${racTempNote}).`);
    }

    // IEC 60228 check of the DC resistance
    if (rdc20 != null && material && S) {
        const rmax = IEC60228_CLASS2_MAX_R20[material]?.[S];
        if (rmax) {
            const d = rdc20 / rmax - 1;
            if (d > 0.005) add(G_PLAUS, 'warn', `DC resistance is above the IEC 60228 maximum for ${S} mm² ${material}`, `${fmt(rdc20)} Ω/km vs. ${rmax} Ω/km (${pct(d)}). Check the size, the material or the value.`);
            else if (d < -0.15) add(G_PLAUS, 'warn', `DC resistance is far below the IEC 60228 maximum for ${S} mm² ${material}`, `${fmt(rdc20)} Ω/km vs. ${rmax} Ω/km (${pct(d)}). Check the size and the material.`);
            else add(G_PLAUS, 'pass', `DC resistance matches IEC 60228 for ${S} mm² ${material}`, `${fmt(rdc20)} Ω/km; class 2 maximum ${rmax} Ω/km at 20 °C.`);
        } else {
            add(G_PLAUS, 'info', `No IEC 60228 class 2 reference for ${S} mm² ${material}`, 'The DC resistance was not compared with the standard.');
        }
    }

    // r_ohm_per_km
    if (rdc20 == null && rac == null) {
        add(G_MISS, 'error', 'No conductor resistance in the datasheet', 'Load flow needs R′. Enter it in the table (Ω/km).');
    } else if (p.resistanceBasis === 'operating') {
        if (rac != null) {
            values.r_ohm_per_km = sig(rac);
            derivations.r_ohm_per_km = `AC resistance at ${racTemp ?? 'operating'} °C, ${src(racC)}.`;
        } else {
            const t = tOp ?? 90;
            values.r_ohm_per_km = sig(rdc20 * (1 + alpha * (t - 20)));
            derivations.r_ohm_per_km = `R_DC20 ${fmt(rdc20)} × (1 + ${alpha} × ${t - 20}) at ${t} °C; no AC resistance printed, skin effect ignored.`;
        }
        add(G_UNITS, 'info', 'Resistance at the operating temperature',
            'Gives the voltage drop and losses at full load. Electrisim (pandapower) treats r_ohm_per_km as the 20 °C value in short-circuit studies: the IEC 60909 minimum case raises it again to endtemp_degree, and the maximum short-circuit current comes out too low. Use the 20 °C basis for short-circuit studies.');
    } else {
        if (rdc20 != null) {
            const f = acdc != null && acdc > 1 ? acdc : 1;
            values.r_ohm_per_km = sig(rdc20 * f);
            derivations.r_ohm_per_km = f > 1
                ? `R_DC20 ${fmt(rdc20)} Ω/km × AC/DC ratio ${f.toFixed(3)} = R_AC at 20 °C (${src(c('r_dc20'))}).`
                : `R_DC20 ${fmt(rdc20)} Ω/km (${src(c('r_dc20'))}); skin effect not included${acdc != null && acdc < 1 ? ' (AC/DC ratio below 1, see the check)' : ''}.`;
        } else {
            const t = racTemp ?? tOp ?? 90;
            values.r_ohm_per_km = sig(rac / (1 + alpha * (t - 20)));
            derivations.r_ohm_per_km = `R_AC ${fmt(rac)} Ω/km at ${t} °C ÷ (1 + ${alpha} × ${t - 20}) = value at 20 °C.`;
        }
        add(G_UNITS, 'info', 'Resistance at 20 °C (reference)',
            'Matches pandapower standard types and IEC 60909: the minimum short-circuit case scales it to endtemp_degree. Load flow then shows the losses and voltage drop of a cool cable; choose "operating temperature" for a conservative voltage-drop or hosting-capacity check.');
    }

    // ---------------------------------------------------------------- reactance and frequency
    const X = v('reactance');
    const L = v('inductance');
    const fPrinted = v('frequency') ?? c('reactance')?.conditions?.frequencyHz ?? null;
    let fDs = fPrinted;
    const implied = impliedFrequency(X, L);
    if (implied) {
        if (implied.nominal) {
            add(G_FREQ, 'pass', `Reactance and inductance agree at ${implied.nominal} Hz`,
                `X′ = 2π·f·L′: ${fmt(X)} Ω/km ÷ (2π × ${fmt(L)} mH/km) = ${implied.f.toFixed(1)} Hz.`);
            if (fPrinted && fPrinted !== implied.nominal) add(G_FREQ, 'warn', `Datasheet says ${fPrinted} Hz but X′ and L′ imply ${implied.nominal} Hz`, 'Check which frequency the reactance was given for.');
            fDs = fDs ?? implied.nominal;
        } else {
            add(G_FREQ, 'error', 'Reactance and inductance disagree',
                `X′ = 2π·f·L′ gives f = ${implied.f.toFixed(1)} Hz, neither 50 nor 60 Hz. One of the two values is wrong; Electrisim uses the inductance.`);
        }
    }
    if (L != null) {
        values.x_ohm_per_km = sig(2 * Math.PI * p.frequencyHz * L / 1000);
        derivations.x_ohm_per_km = `X′ = 2π × ${p.frequencyHz} Hz × ${fmt(L)} mH/km (${src(c('inductance'))}).`;
    } else if (X != null) {
        const assumed = fDs == null;
        const fBase = fDs ?? 50;
        values.x_ohm_per_km = sig(X * p.frequencyHz / fBase);
        derivations.x_ohm_per_km = fBase === p.frequencyHz
            ? `Reactance ${fmt(X)} Ω/km (${src(c('reactance'))}).`
            : `Reactance ${fmt(X)} Ω/km at ${fBase} Hz × ${p.frequencyHz}/${fBase}.`;
        if (assumed) {
            add(G_FREQ, p.frequencyHz === 50 ? 'info' : 'warn', 'Datasheet frequency not stated; taken as 50 Hz',
                p.frequencyHz === 50 ? 'Matches the project frequency.' : `Reactance scaled to ${p.frequencyHz} Hz. If the datasheet is for ${p.frequencyHz} Hz already, the value is ${((p.frequencyHz / 50 - 1) * 100).toFixed(0)} % too high.`);
        }
    } else {
        add(G_MISS, 'error', 'No reactance or inductance in the datasheet', 'Load flow needs X′. Enter the reactance (Ω/km) or inductance (mH/km) in the table.');
    }
    if (values.x_ohm_per_km != null && p.frequencyHz !== (fDs ?? p.frequencyHz)) {
        add(G_FREQ, 'info', `Reactance converted from ${fDs} Hz to ${p.frequencyHz} Hz`, derivations.x_ohm_per_km);
    } else if (values.x_ohm_per_km != null && fDs) {
        add(G_FREQ, 'pass', `Project frequency ${p.frequencyHz} Hz matches the datasheet`, `x_ohm_per_km = ${fmt(values.x_ohm_per_km)} Ω/km.`);
    }

    // ---------------------------------------------------------------- capacitance
    const C = v('capacitance');
    if (C != null) {
        values.c_nf_per_km = sig(C);
        derivations.c_nf_per_km = `Operating capacitance per phase (${src(c('capacitance'))}); independent of frequency.`;
        const dc = v('conductor_diameter');
        const dIns = v('diameter_over_insulation') ?? (dc != null && v('insulation_thickness') != null ? dc + 2 * v('insulation_thickness') : null);
        const eps = insulation ? EPS_R[insulation] : null;
        const cGeo = geometricCapacitance(dc, dIns, eps);
        if (cGeo) {
            const d = C / cGeo - 1;
            const detail = `2π·ε0·εr / ln(D/d) with εr = ${eps} (${insulation}), d = ${fmt(dc)} mm, D = ${fmt(dIns)} mm → ${fmt(cGeo)} nF/km; datasheet ${fmt(C)} nF/km (${pct(d)}).`;
            if (Math.abs(d) <= 0.25) add(G_PLAUS, 'pass', 'Capacitance agrees with the insulation dimensions', detail);
            else add(G_PLAUS, 'warn', 'Capacitance does not agree with the insulation dimensions', `${detail} Check the unit (µF vs nF) and whether the value is per phase.`);
        }
        if (C < 20 || C > 2000) add(G_PLAUS, 'warn', `Capacitance ${fmt(C)} nF/km is outside the usual range for cables (20–2000 nF/km)`, 'Check µF/km vs nF/km.');
    } else {
        values.c_nf_per_km = 0;
        derivations.c_nf_per_km = 'Not in the datasheet: 0 (no charging current).';
        add(G_MISS, 'warn', 'No operating capacitance in the datasheet', 'c_nf_per_km = 0 ignores the charging current and reactive power of the cable. Acceptable for short LV cables; for MV/HV cables ask the manufacturer.');
    }
    values.g_us_per_km = 0;
    derivations.g_us_per_km = 'Dielectric losses neglected (not in the datasheet).';

    // ---------------------------------------------------------------- current rating
    const ratingKey = { ground: 'current_ground', air: 'current_air', duct: 'current_duct' }[p.installation];
    let rating = null;
    if (p.installation === 'manual') {
        rating = Number(p.manualCurrentA) > 0 ? Number(p.manualCurrentA) : null;
        if (rating) derivations.max_i_ka = `Entered by you: ${rating} A.`;
    } else if (ratingKey) {
        rating = v(ratingKey);
        if (rating) derivations.max_i_ka = `${CABLE_PARAMETERS[ratingKey].label}: ${fmt(rating)} A (${src(c(ratingKey))})${describeConditions(c(ratingKey)?.conditions) ? ', ' + describeConditions(c(ratingKey).conditions) : ''}.`;
    }
    if (rating) {
        values.max_i_ka = sig(rating / 1000, 5);
        const note = ratingKey && c(ratingKey)?.conditions?.note;
        const cond = c('rating_conditions')?.value;
        add(G_MISS, 'info', `Current rating for the installation: ${fmt(rating)} A`,
            `${note ? `Valid for ${note}. ` : cond ? `Valid at the reference conditions of ${cond}. ` : 'Valid at the reference conditions of the datasheet. '}For grouping, soil thermal resistivity, depth or ambient temperature that differ, set the derating factor df (now ${p.df}).`);
        if (S) {
            const J = rating / S;
            if (J < 0.3 || J > 15) add(G_PLAUS, 'warn', `Current density ${J.toFixed(2)} A/mm² is unusual`, 'Check A vs kA and the cross-section.');
            else add(G_PLAUS, 'pass', `Current density ${J.toFixed(2)} A/mm² is plausible`, `${fmt(rating)} A in ${S} mm².`);
        }
    } else {
        const available = ['current_ground', 'current_air', 'current_duct'].filter(k => v(k));
        add(G_MISS, 'error', p.installation === 'manual' ? 'Enter the current rating' : `No ${p.installation === 'ground' ? 'in-ground' : p.installation === 'air' ? 'in-air' : 'in-duct'} current rating in the datasheet`,
            available.length ? `The datasheet gives: ${available.map(k => CABLE_PARAMETERS[k].label.toLowerCase()).join(', ')}. Choose that installation or enter a rating.` : 'Enter a rating (installation: manual); loading results need it.');
    }
    const conflicts = ['current_ground', 'current_air', 'current_duct'].filter(k => {
        const vals = (extracted?.params?.[k] || []).filter(x => x.ok).map(x => x.value);
        return new Set(vals).size > 1;
    });
    conflicts.forEach(k => add(G_MISS, 'warn', `Several values for ${CABLE_PARAMETERS[k].label.toLowerCase()}`,
        (extracted.params[k] || []).map(x => `${fmt(x.value)} A (${describeConditions(x.conditions) || 'p. ' + x.page})`).join('; ') + '. Pick the one for your laying formation in the table.'));

    // ---------------------------------------------------------------- generic conflicts
    ['r_dc20', 'r_ac', 'reactance', 'inductance', 'capacitance', 'cross_section', 'u0', 'u'].forEach(k => {
        const list = (extracted?.params?.[k] || []).filter(x => x.ok && Number.isFinite(x.value));
        const distinct = [...new Set(list.map(x => sig(x.value)))];
        if (distinct.length > 1) {
            const sizeTable = list.some(x => x.columns > 1);
            add(G_MISS, 'warn', `Several values for ${CABLE_PARAMETERS[k].label.toLowerCase()}`,
                `${distinct.slice(0, 6).join(', ')} ${CABLE_PARAMETERS[k].quantity === 'text' ? '' : list[0].unit}. ${sizeTable ? 'The datasheet has a table for several sizes: pick the column of your cable in the table, or use the AI reader with the size.' : 'Pick the right one in the table.'}`);
        }
    });

    // ---------------------------------------------------------------- voltage and connection basis
    const U0 = v('u0');
    const U = v('u');
    const Um = v('um');
    const bus = Array.isArray(p.busVoltagesKv) ? p.busVoltagesKv.filter(x => Number.isFinite(x) && x > 0) : [];
    if (bus.length === 2 && Math.abs(bus[0] - bus[1]) / Math.max(bus[0], bus[1]) > 0.01) {
        add(G_FREQ, 'error', `The line joins buses at different voltages (${bus[0]} kV and ${bus[1]} kV)`,
            'A line cannot connect two voltage levels. Check the connections: a transformer may be missing, or a bus has the wrong nominal voltage.');
    }
    if (bus.length) {
        const vn = Math.max(...bus);
        if (U != null) {
            const limit = Um ?? U * 1.1;
            if (vn > limit + 1e-9) {
                add(G_FREQ, 'error', `Cable rated U = ${fmt(U)} kV is below the bus voltage ${vn} kV`, `The cable insulation is not rated for this network${Um ? ` (Um = ${fmt(Um)} kV)` : ''}. Choose a cable with a higher rated voltage or check the bus voltage.`);
            } else if (vn > U + 1e-9) {
                add(G_FREQ, 'warn', `Bus voltage ${vn} kV is above the rated U = ${fmt(U)} kV`, Um ? `Within Um = ${fmt(Um)} kV.` : 'Allowed only up to the highest voltage Um of the cable (not printed). Check the rating.');
            } else if (vn < 0.4 * U) {
                add(G_FREQ, 'warn', `Cable rated U = ${fmt(U)} kV is far above the bus voltage ${vn} kV`, 'Check the bus nominal voltage and the datasheet: the cable may be for another voltage level.');
            } else {
                add(G_FREQ, 'pass', `Rated voltage fits the network (U = ${fmt(U)} kV, bus ${vn} kV)`, U0 != null ? `U0/U = ${fmt(U0)}/${fmt(U)} kV.` : '');
            }
        } else {
            add(G_MISS, 'missing', 'Rated voltage U not found', `Bus voltage ${vn} kV could not be checked against the cable rating.`);
        }
    } else {
        add(G_FREQ, 'missing', 'Line ends not connected to buses', 'The rated voltage of the cable was not compared with the network. Connect both ends of the line to buses.');
    }
    if (U0 != null && U != null) {
        if (U0 < U / Math.sqrt(3) * 0.98) add(G_FREQ, 'warn', `U0 = ${fmt(U0)} kV is below U/√3 = ${fmt(U / Math.sqrt(3))} kV`, 'Check the rated voltages.');
        else if (U0 >= U * 0.98) add(G_FREQ, 'info', `U0 = U = ${fmt(U)} kV`, 'Insulation sized for full line voltage to earth: suitable for networks where an earth fault may persist (unearthed or resonant-earthed).');
    }

    if (nCores != null) {
        if (nCores === 1) {
            const formation = c('reactance')?.conditions?.formation || c('inductance')?.conditions?.formation;
            add(G_FREQ, 'info', formation ? `Single-core cables in ${formation} formation` : 'Single-core cable',
                `Three cables make one three-phase circuit; the values are per phase. ${formation
                    ? `The datasheet reactance is for ${formation} formation: ${formation === 'trefoil' ? 'cables laid flat or spaced apart have a higher X′; ask for the value of your formation.' : 'trefoil gives a lower X′.'}`
                    : 'The reactance depends on the laying formation (trefoil or flat) used in the datasheet.'}`);
        }
        else if (nCores === 2) add(G_FREQ, 'warn', 'Two-core cable: single-phase or DC circuit',
            'Electrisim\'s Line is a balanced three-phase element and the datasheet values are per conductor. For a two-wire single-phase circuit the voltage drop uses the loop impedance (2·R′ and 2·X′ for go and return). Use the single-phase OpenDSS line, or make sure a three-phase representation is intended.');
        else if (nCores === 3) add(G_FREQ, 'pass', 'Three-core cable: one three-phase circuit', 'Values per phase.');
        else if (nCores === 4 || nCores === 5) add(G_FREQ, 'pass', `${nCores}-core cable: three phases with neutral${nCores === 5 ? ' and PE' : ''}`, 'The neutral is not part of the balanced three-phase model.');
        else add(G_FREQ, 'warn', `${nCores} cores`, 'Control or multi-circuit cable: check that one Line represents one three-phase circuit.');
    } else {
        add(G_MISS, 'missing', 'Number of cores not found', 'Check that the cable forms one three-phase circuit.');
    }
    if (p.parallel > 1) add(G_FREQ, 'info', `${p.parallel} cables in parallel per phase`, 'Electrisim divides the impedance by the number of parallel systems and multiplies the current rating by it.');

    // ---------------------------------------------------------------- short circuit
    const scLimitPrinted = v('sc_temp');
    const scLimit = scLimitPrinted ?? shortCircuitLimit(insulation, S);
    if (scLimitPrinted != null) {
        values.endtemp_degree = sig(scLimitPrinted);
        derivations.endtemp_degree = `Max. short-circuit temperature (${src(c('sc_temp'))}).`;
    } else if (scLimit != null) {
        values.endtemp_degree = scLimit;
        derivations.endtemp_degree = `Short-circuit limit for ${insulation} insulation (IEC 60502 / IEC 60949): ${scLimit} °C.`;
    } else {
        values.endtemp_degree = p.existing.endtemp_degree ?? 250;
        derivations.endtemp_degree = `Not derivable (insulation ${insulation || 'unknown'}): kept ${values.endtemp_degree} °C.`;
        add(G_MISS, 'missing', 'Short-circuit end temperature not found', `Kept endtemp_degree = ${values.endtemp_degree} °C. It sets the cable resistance in the minimum short-circuit case.`);
    }
    const iScC = c('sc_current_conductor');
    const iSc = v('sc_current_conductor');
    if (iSc && S && material) {
        const dur = iScC?.conditions?.durationS ?? 1;
        const res = adiabaticEndTemperature(iSc, dur, S, material, tOp ?? 90);
        if (res) {
            const detail = `k = I·√t / S = ${fmt(iSc)} A × √${dur} s / ${S} mm² = ${res.k.toFixed(1)} A·√s/mm²; from ${tOp ?? 90} °C the conductor reaches ${res.endC.toFixed(0)} °C (IEC 60949, adiabatic)${scLimit ? `; limit ${scLimit} °C` : ''}.${iScC?.conditions?.durationS ? '' : ' Duration not printed: 1 s assumed.'}`;
            if (scLimit && res.endC > scLimit + 10) add(G_PLAUS, 'warn', 'Short-circuit withstand exceeds the insulation limit', detail);
            else add(G_PLAUS, 'pass', `Short-circuit withstand ${fmt(iSc / 1000)} kA for ${dur} s is consistent`, detail + ' This is the thermal withstand of the cable, not the fault current in your network.');
        }
    }

    // zero sequence
    const r0 = v('r0'); const x0 = v('x0'); const c0 = v('c0');
    if (r0 != null || x0 != null || c0 != null) {
        if (r0 != null) { values.r0_ohm_per_km = sig(r0); derivations.r0_ohm_per_km = `Datasheet (${src(c('r0'))}).`; }
        if (x0 != null) { values.x0_ohm_per_km = sig(x0 * (L == null && fDs ? p.frequencyHz / fDs : 1)); derivations.x0_ohm_per_km = `Datasheet (${src(c('x0'))}).`; }
        if (c0 != null) { values.c0_nf_per_km = sig(c0); derivations.c0_nf_per_km = `Datasheet (${src(c('c0'))}).`; }
        add(G_MISS, 'pass', 'Zero-sequence values from the datasheet', ['r0', 'x0', 'c0'].filter(k => v(k) != null).join(', ') + ' printed.');
    } else if (p.zeroSequence === 'estimate' && values.r_ohm_per_km != null) {
        const rs = v('screen_r_dc');
        if (rs != null) {
            values.r0_ohm_per_km = sig(values.r_ohm_per_km + 3 * rs);
            derivations.r0_ohm_per_km = `Rough: R′ + 3·R_screen = ${fmt(values.r_ohm_per_km)} + 3 × ${fmt(rs)}.`;
        }
        if (values.x_ohm_per_km != null) { values.x0_ohm_per_km = values.x_ohm_per_km; derivations.x0_ohm_per_km = 'Rough: X0 ≈ X′ (return through the screen only).'; }
        if (values.c_nf_per_km) { values.c0_nf_per_km = values.c_nf_per_km; derivations.c0_nf_per_km = 'Rough: C0 ≈ C′ (radial-field cable).'; }
        add(G_MISS, 'warn', 'Zero-sequence values are rough estimates',
            `${rs == null ? 'No screen resistance printed, so R0 was not estimated. ' : ''}Return current through the screen only; the real Z0 depends on bonding and the earth return path. Ask the manufacturer before an earth-fault or single-phase short-circuit study.`);
    } else {
        add(G_MISS, 'missing', 'No zero-sequence values in the datasheet',
            `Kept the current r0, x0, c0 of the line. They matter only for single-phase short-circuit and earth-fault protection studies, not for load flow.`);
    }

    // ---------------------------------------------------------------- plausibility of the reactance
    if (values.x_ohm_per_km != null) {
        const x50 = values.x_ohm_per_km * 50 / p.frequencyHz;
        if (x50 < 0.05 || x50 > 0.3) add(G_PLAUS, 'warn', `Reactance ${fmt(values.x_ohm_per_km)} Ω/km is unusual for a cable`, 'Cables are typically 0.07–0.2 Ω/km at 50 Hz (overhead lines 0.25–0.45 Ω/km). Check the unit and the frequency.');
        else add(G_PLAUS, 'pass', `Reactance ${fmt(values.x_ohm_per_km)} Ω/km is in the usual range for cables`, '0.05–0.3 Ω/km at 50 Hz.');
    }

    // ---------------------------------------------------------------- remaining line values
    values.type = 'cs';
    derivations.type = 'Cable system.';
    const len = Number(p.lengthKm);
    if (!(len > 0)) add(G_MISS, 'error', 'Enter the cable length', 'The route length in km (> 0).');
    else {
        values.length_km = len;
        derivations.length_km = 'Entered by you (route length).';
        if (len === 1 && p.existing.length_km == null) add(G_MISS, 'info', 'Length is 1 km', 'Enter the route length if it differs.');
    }
    values.parallel = Math.max(1, Math.round(Number(p.parallel) || 1));
    values.df = Math.min(1, Math.max(0, Number(p.df) || 1));
    derivations.parallel = 'Entered by you.';
    derivations.df = values.df < 1 ? 'Derating for installation conditions, entered by you.' : 'No derating.';
    for (const k of ['r0_ohm_per_km', 'x0_ohm_per_km', 'c0_nf_per_km']) {
        if (values[k] == null && p.existing[k] != null) { values[k] = p.existing[k]; derivations[k] = derivations[k] || 'Kept from the line (not in the datasheet).'; }
    }
    if (p.useCableName) {
        const type = String(extracted?.meta?.type || c('type_designation')?.value || '').trim();
        const size = nCores && S && !new RegExp(`${nCores}\\s*[x×]\\s*${S}`).test(type) ? ` ${nCores}x${S}` : '';
        if (type) { values.name = `${type}${size}`; derivations.name = 'Cable type from the datasheet.'; }
    }

    const counts = { pass: 0, info: 0, warn: 0, error: 0, missing: 0 };
    checks.forEach(ch => { counts[ch.status] = (counts[ch.status] || 0) + 1; });
    const blocking = counts.error > 0;
    const summary = blocking
        ? `${counts.error} error${counts.error > 1 ? 's' : ''} to resolve`
        : counts.warn ? `Required checks passed, ${counts.warn} warning${counts.warn > 1 ? 's' : ''} to review` : 'Required checks passed';
    return { values, derivations, checks, counts, blocking, summary };
}

/** Plain-text report of a check, for the clipboard (engineering review, project file). */
export function formatCheckReport({ fileName, extracted, project, result, selection = {} }) {
    const lines = [];
    lines.push(`Cable datasheet check - Electrisim`);
    lines.push(`Datasheet: ${fileName || '(unnamed)'}${extracted?.meta?.type ? ` - ${extracted.meta.type}` : ''}`);
    lines.push(`Project: ${project.frequencyHz} Hz, length ${project.lengthKm} km, installation ${project.installation}, df ${project.df}, parallel ${project.parallel}, resistance basis ${project.resistanceBasis === '20' ? '20 °C' : 'operating temperature'}`);
    lines.push(`Result: ${result.summary}`);
    lines.push('');
    lines.push('Line values:');
    Object.entries(result.values).forEach(([k, val]) => lines.push(`  ${k} = ${val}    ${result.derivations[k] || ''}`));
    lines.push('');
    lines.push('Checks:');
    const groups = [...new Set(result.checks.map(ch => ch.group))];
    groups.forEach(g => {
        lines.push(`  ${g}`);
        result.checks.filter(ch => ch.group === g).forEach(ch => lines.push(`    [${ch.status.toUpperCase()}] ${ch.title}${ch.detail ? ' - ' + ch.detail : ''}`));
    });
    lines.push('');
    lines.push('Values read from the datasheet:');
    Object.keys(CABLE_PARAMETERS).forEach(k => {
        const cand = chosen(extracted, k, selection);
        if (!cand) return;
        lines.push(`  ${CABLE_PARAMETERS[k].label}: ${cand.value}${cand.unit ? ' ' + cand.unit : ''} (${src(cand)}${describeConditions(cand.conditions) ? ', ' + describeConditions(cand.conditions) : ''})`);
    });
    lines.push('');
    lines.push('The checks support an engineering review; passing them does not prove the real installation is represented correctly.');
    return lines.join('\n');
}
