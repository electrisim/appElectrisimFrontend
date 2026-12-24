/**
 * Reactive capability of one turbine for the Offshore Wind Farm Design: the curves of the Static Generator and Wind Turbine
 * dialogs, scaled to the rated power the user enters. No DOM access; checked by scripts/owf-design.test.js.
 */
import { qCapabilityCurve15MwOffshoreWt1UnChartPoints, qCapabilityCurve15MwOffshoreWtgPoints, scaleQCapabilityPointsForPlantRating } from '../staticGeneratorDialog.js?v=567123185d';
import { DEFAULT_QCAP_P_PU, DEFAULT_QCAP_QMAX_PU, DEFAULT_QCAP_QMIN_PU, DEFAULT_QCAP_U_PU } from '../utils/qCapabilityVoltageDependent.js?v=012c8ab2db';

export const OWN_CURVE = 'own';
const FRC_MVA_PER_MW = 1 / 0.9;            // the 2.5 MW class has a power factor of 0.9 at rated power

const nominal = DEFAULT_QCAP_U_PU.indexOf(1);
const frc = DEFAULT_QCAP_P_PU.map((p, i) => ({ p_mw: p * FRC_MVA_PER_MW, q_min_mvar: DEFAULT_QCAP_QMIN_PU[nominal][i] * FRC_MVA_PER_MW, q_max_mvar: DEFAULT_QCAP_QMAX_PU[nominal][i] * FRC_MVA_PER_MW }))
    .filter((r) => r.p_mw < 1.0001);

/** key -> { mw the points are for, points, mva per MW, where the curve is from } */
export const CAPABILITY_CURVES = {
    offshore_1un: { mw: 15, points: qCapabilityCurve15MwOffshoreWt1UnChartPoints, mva: 17.5 / 15, text: 'Offshore turbine of the 15 MW class at nominal voltage, read from a manufacturer-style chart. The same curve as in the Static Generator and Wind Turbine windows.' },
    pf095: { mw: 15, points: qCapabilityCurve15MwOffshoreWtgPoints, mva: 1.1, text: 'Power factor 0.95 at every output, so no reactive power without wind. The same curve as in the Static Generator and Wind Turbine windows.' },
    frc: { mw: 1, points: frc, mva: FRC_MVA_PER_MW, text: 'Fully rated converter of the 2.5 MW class at nominal voltage, from the P-U table of the Wind Turbine window.' }
};

const round = (v) => Math.round(v * 1000) / 1000;

/** The curve for a turbine of pMw: rows [P MW, Q min Mvar, Q max Mvar]. */
export function capabilityRows(key, pMw) {
    const c = CAPABILITY_CURVES[key];
    return c && pMw > 0 ? scaleQCapabilityPointsForPlantRating(c.points, pMw / c.mw).map((r) => [round(r.p_mw), round(r.q_min_mvar), round(r.q_max_mvar)]) : [];
}

/** The user's own table follows a new rated power. */
export const scaleRows = (rows, factor) => rows.map((r) => r.map((v) => (Number.isFinite(v) ? round(v * factor) : v)));

/** What is wrong with a table, or ''. */
export function capabilityProblem(rows, pMw) {
    if (rows.length < 2) return 'needs at least two rows';
    if (rows.some((r) => r.some((v) => !Number.isFinite(v)))) return 'has an empty cell';
    if (rows.some((r) => r[1] > r[2])) return 'has Q min above Q max';
    if (Math.max(...rows.map((r) => r[0])) < 0.98 * pMw) return `ends at ${Math.max(...rows.map((r) => r[0]))} MW, below the ${pMw} MW of the turbine`;
    return '';
}
