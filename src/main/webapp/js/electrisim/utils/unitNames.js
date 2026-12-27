/**
 * Units of the data of elements: from the name of a field ("vn_kv" is in kV) and from what a label says in brackets, in one
 * spelling (Mvar, p.u., degrees as a sign). No DOM: tested in Node (scripts/compact-forms.test.js, scripts/column-titles.test.js).
 */

/** By the end of a field name; the longest first. */
export const UNIT_ENDINGS = [
    ['ohm_per_km', '\u03a9/km'], ['nf_per_km', 'nF/km'], ['us_per_km', '\u00b5S/km'],
    ['percent', '%'], ['degree', '\u00b0'], ['mvar', 'Mvar'], ['kvar', 'kvar'], ['mva', 'MVA'], ['kva', 'kVA'], ['mwh', 'MWh'], ['ohm', '\u03a9'], ['mw', 'MW'], ['kw', 'kW'],
    ['kv', 'kV'], ['ka', 'kA'], ['pu', 'p.u.'], ['km', 'km'], ['ms', 'ms'], ['s', 's']
];
const OTHERWISE = { endtemp_degree: '\u00b0C', wind_speed_ms: 'm/s', Xdpp: 'p.u.' };

const SPELLING = {
    MVar: 'Mvar', MVAr: 'Mvar', kVar: 'kvar', kVAr: 'kvar', pu: 'p.u.', degrees: '\u00b0', degree: '\u00b0', deg: '\u00b0', ohm: '\u03a9', Ohm: '\u03a9', '\u2126': '\u03a9', hours: 'h'
};
const UNITS = new Set([...UNIT_ENDINGS.map(([, unit]) => unit), ...Object.values(OTHERWISE), 'kWh', 'h', 'Hz', '1/s']);

/** The unit of a field, '' when its name does not tell one: a price per MWh is not in MWh. */
export function unitOfField(name) {
    if (OTHERWISE[name]) return OTHERWISE[name];
    const [end, unit] = UNIT_ENDINGS.find(([ending]) => name.endsWith(`_${ending}`)) || ['', ''];
    return /_per$/.test(name.slice(0, -end.length - 1)) ? '' : unit;
}

/** A unit in the one spelling; other texts stay as they are. */
export const spelled = (unit) => SPELLING[unit] || unit;

/** Is it a unit, as "MW" in "Active Power (MW)" and unlike "OPF" in "Maximum loading (OPF)"? */
export const isUnit = (text) => UNITS.has(spelled(text));
