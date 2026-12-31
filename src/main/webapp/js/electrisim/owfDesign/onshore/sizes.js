/**
 * Onshore substation of the Offshore Wind Farm Design: sizes of the equipment and distances, for its layout on the plot. All in metres.
 * Where a value comes from:
 *  [1] guide of the Polish transmission system operator to 400, 220 and 110 kV substations: greatest bay widths, heights of busbars, clearances, fire distances, roads, oil pits
 *  [2] permit drawings of the 380 kV substation Ganderkesee, Germany: order and distances of the devices in a bay, a 300 MVA transformer, a 120 Mvar reactor, sound power
 *  [3] planning drawing of the STATCOM building of the Dublin Array wind farm
 *  [4] National Grid, comparison of substations and converter stations (Sea Link, appendix E): halls of gas-insulated switchgear, converter halls
 *  [5] Equinor, onshore substation of the Sheringham Shoal and Dudgeon extensions: control building, lightning masts
 *  [6] SSEN, converter station Fanellan, 2 GW   [8] Arklow Bank wind park, noise of the onshore substation
 *  [7] Electricity Ten Year Statement of National Grid, appendix E, converter of 1000 MW: only seen quoted, the document is no longer online
 * Everything else is a planning value of Electrisim. No DOM access; scripts/owf-onshore-station.test.js.
 */

/** [nominal kV, bay width [1], phase spacing, height of the busbar, insulator, clearance to earth N [1], conductors above the bays] */
const OPEN_AIR = [
    [66, 6, 1.5, 5.4, 0.8, 0.63, 8],
    [110, 8, 2, 7, 1.25, 0.9, 10],
    [220, 15, 3.5, 9.6, 2.3, 1.9, 15],
    [400, 22, 5, 12.2, 3.7, 2.9, 22],
    [500, 28, 6.5, 14.5, 4.6, 3.9, 26]
];
/** Gas-insulated: [up to kV, width of a bay, depth of the hall, its height, room at both ends together]; 400 kV after [4], where 57.8 x 24.25 x 13.1 m hold about 13 bays. */
const ENCLOSED = [[170, 1.6, 12, 8.5, 8], [300, 2.4, 16, 10.5, 10], [Infinity, 3.6, 24.25, 13.1, 12]];

const between = (kv, i) => {
    const rows = OPEN_AIR;
    if (kv <= rows[0][0]) return rows[0][i];
    const k = rows.findIndex((r) => r[0] >= kv);
    if (k < 0) return rows[rows.length - 1][i];
    const [a, b] = [rows[k - 1], rows[k]];
    return a[i] + (b[i] - a[i]) * (kv - a[0]) / (b[0] - a[0]);
};
const cm = (v) => Math.round(v * 100) / 100;

/** Open-air switchgear of a voltage. wanted: a bay width of the user. scale: distances along the bay against those of 400 kV. */
export function openAir(kv, wanted = '') {
    const [bay, phase, bus, ins, clear, top] = [1, 2, 3, 4, 5, 6].map((i) => cm(between(kv, i)));
    const width = Number(wanted) > 0 ? Math.max(Number(wanted), 2 * phase + 2 * clear) : bay;
    return { kv, bay: width, phase, bus, ins, clear, top, scale: phase / 5, stand: 2.3, low: cm(2.65 + ins + 0.1), overRoad: cm(TRUCK + 0.7 + clear), usualBay: bay };
}

/** Hall of gas-insulated switchgear for a number of bays. */
export function enclosed(kv, bays) {
    const [, pitch, depth, height, ends] = ENCLOSED.find((r) => kv <= r[0]);
    return { kv, pitch, w: cm(Math.max(bays, 3) * pitch + ends), h: depth, z: height };
}

/** Distance along a bay, from the last phase of the busbar: x as in [2] at 400 kV. The service road under the connections stays 3 m wide at every voltage. */
export const along = (x, scale) => cm(x <= 11.5 ? x * scale : x <= 14.5 ? 11.5 * scale + x - 11.5 : 11.5 * scale + 3 + (x - 14.5) * scale);

/** Devices of a bay with their place along it [2]; the last entry is where the bay ends. */
export const BAYS = {
    cable: [['post', 10], ['post', 17.5], ['breaker', 24], ['ct', 30.5], ['disconnector', 37.5], ['vt', 44], ['arrester', 48], ['cableEnd', 53], ['end', 55]],
    line: [['post', 10], ['post', 17.5], ['breaker', 24], ['ct', 30.5], ['disconnector', 37.5], ['vt', 43], ['arrester', 47], ['gantry', 53], ['end', 55]],
    unit: [['post', 10], ['post', 17.5], ['breaker', 24], ['ct', 30.5], ['earthing', 36], ['arrester', 41], ['high', 46], ['end', 48]],
    coupler: [['post', 10], ['post', 17.5], ['breaker', 24], ['ct', 30.5], ['end', 46]]
};
export const ROAD_UNDER = [11.5, 14.5];         // the service road under the connections [2]
export const TRUCK = 4;                         // height of a lorry on it [2]
export const TRENCH = 20;                       // cable trench along the bays [2]
export const KIOSK = { w: 5.1, h: 3.1, z: 3, at: 16.4 };    // relay kiosk of a bay [2]

/** Distance to the next oil-filled unit or a building that does not burn, by litres of oil [1]; a fire wall may take its place. */
export const fireDistance = (m3) => (m3 >= 45 ? 15.2 : m3 >= 20 ? 10 : m3 >= 2 ? 5 : 3);

/** Roads [1]: on the way of the transformers, and wider in front of their stands. */
export const roadWidth = (kv) => (kv > 230 ? { way: 7, stand: 10 } : { way: 6, stand: 9 });
/** From the equipment to the ring road, and from the road to the fence [2]. */
export const RING = { gap: 5, fence: 5 };
export const FENCE = 2.5;

/**
 * Transformer: tank, coolers at both ends and the oil pit around them. After [2]: 300 MVA stand in a pit of 25.4 x 8.6 m.
 * Above 850 MVA there are three single-phase units, for the transport.
 */
export function transformerSize(mva, kv) {
    const units = mva > 850 ? 3 : 1;
    const one = mva / units;
    const len = cm(units > 1 ? 5 + 0.006 * one : one < 60 ? 4.2 + 0.03 * one : 5.7 + 0.0095 * Math.min(one, 300) + 0.0055 * Math.max(0, one - 300));
    const [wid, high] = [cm(3 + 0.0016 * Math.min(one, 700)), cm(3.4 + 0.0022 * Math.min(one, 500))];
    const cooler = cm(1.8 + 0.0055 * Math.min(one, 320));
    const oil = Math.round(12 + 0.2 * one + 0.012 * kv * (one > 60 ? 1 : 0.4));
    const pit = { w: cm(len + (units > 1 ? cooler + 1.4 : 2 * (cooler + 1.4)) + 4.4), h: cm(wid + 5.2) };
    return { units, mva: one, len, wid, high, cooler, oil, pit, w: cm(units * pit.w + (units - 1) * 1.2), h: pit.h, z: cm(high + 2.4 + between(kv, 4) * 1.05) };
}

/** Shunt reactor. After [2]: 120 Mvar with 58 to 64 m3 of oil stand in a pit of 18.5 x 7.8 m. */
export function reactorSize(mvar, kv) {
    const len = cm(mvar < 60 ? 3.5 + 0.0453 * mvar : 5.5 + 0.012 * mvar);
    const [wid, high] = [cm(2.6 + 0.0058 * Math.min(mvar, 120)), cm(3.2 + 0.009 * Math.min(mvar, 120))];
    const cooler = cm(1.4 + 0.01 * Math.min(mvar, 120));
    return { len, wid, high, cooler, oil: Math.max(4, Math.round(0.5 * mvar)), w: cm(len + 2 * (cooler + 1.2) + 4), h: cm(wid + 4.5), z: cm(high + 2 + between(kv, 4)) };
}

/** STATCOM: coupling transformer, phase reactors in the open, building with valves and control, and coolers behind it. The building of [3], 23 x 20.25 m, is taken for 150 Mvar. */
export function statcomSize(mvar, kv) {
    const f = Math.min(1.6, Math.max(0.55, Math.sqrt(mvar / 150)));
    const trafo = transformerSize(1.1 * mvar, kv);
    const building = { w: cm(23 * f), h: cm(20.25 * f), z: f > 1.1 ? 8.5 : 7.25 };
    const coils = cm(Math.max(8, 11.5 * Math.min(f, 1.25)));
    const coolers = cm(Math.max(3, 5 * f));
    const w = cm(Math.max(building.w, trafo.w) + 6);
    return { trafo, building, coils, coolers, w, h: cm(2 + trafo.h + 3 + coils + building.h + 2 + coolers + 3), z: Math.max(building.z, trafo.z) };
}

/** Harmonic filter: for every part capacitors, reactors and resistors of three phases in a fence. */
export function filterSize(parts, kv) {
    const k = openAir(kv).scale;
    const [phase, depth] = [cm(Math.max(4, 8.5 * k)), cm(Math.max(10, 21 * k))];
    return { phase, depth, n: parts, w: cm(3 * phase + 5), h: cm(parts * depth + 5), z: cm(2.5 + 7.5 * k) };
}

/** Converter building of an HVDC link [6][7]: valves, reactors and DC equipment under one roof, with the coolers beside it. */
export function converterSize(mw) {
    const small = Math.min(1, Math.sqrt(mw / 1000));
    const more = Math.max(0, (mw - 1000) / 1000);
    const [long, wide, coolers] = [cm(90 * small + 70 * more), cm(54 * small + 26 * more), cm(5 + 3 * small)];
    return { long, wide, coolers, z: cm(24 * Math.max(0.65, Math.sqrt(small)) + 3.5 * Math.min(more, 1.2)), w: long, h: cm(wide + 2 + coolers) };
}

/** Control building [5], workshop, diesel generator, auxiliary transformers and car park. */
export function serviceSize(mw) {
    const small = mw < 300;
    const control = small ? { w: 20, h: 10, z: 5 } : { w: 30, h: 14, z: 6 };
    const store = small ? { w: 10, h: 8, z: 5 } : { w: 16, h: 12, z: 6 };
    return { control, store, diesel: { w: 7, h: 3, z: 3.2 }, aux: { w: 5, h: 4, z: 2.6 }, parking: { w: control.w, h: 5.5 }, w: control.w + 4, h: control.h + 3 + store.h + 3 + 5.5 + 2 };
}

/** Lightning masts: up to 30 m at 400 kV [5]. */
export const mastHeight = (a) => Math.round(2.2 * a.bus + 3);

/** Sound power in dB(A) of the equipment [2][8]; quiet: with a noise enclosure or low-noise coolers. */
export const sound = {
    trafo: (mva, quiet) => (quiet ? 85 : 93) + 10 * Math.log10(Math.max(mva, 20) / 300),
    reactor: (mvar, quiet) => (quiet ? 80 : 92) + 10 * Math.log10(Math.max(mvar, 10) / 120),
    statcom: (quiet) => (quiet ? 93 : 103.5),
    filter: (quiet) => (quiet ? 93 : 98),
    converter: (quiet) => (quiet ? 98 : 106)
};
