/**
 * What a study wrote about an element, as rows for the panel: "P_HV[MW]: 6.905" is the active power at the HV side, and
 * what is said about a figure is its note. What is not known stays as it is written. No DOM: tested in Node.
 */

const NAMES = {
    p: 'Active power', q: 'Reactive power', i: 'Current', u: 'Voltage', um: 'Voltage', v: 'Voltage', vm: 'Voltage', va: 'Voltage angle',
    pl: 'Active losses', ql: 'Reactive losses', loading: 'Loading', pf: 'Power factor', x: 'Reactance',
    ikss: 'Fault current Ikss', ip: 'Peak current ip', ith: 'Thermal current Ith', rk: 'Fault resistance Rk', xk: 'Fault reactance Xk'
};
const UNITS = { mw: 'MW', mvar: 'Mvar', kvar: 'kvar', pu: 'p.u.', deg: '°', degree: '°', ohm: 'Ω', '-': '' };
const PARTS = { hv: 'HV side', mv: 'MV side', lv: 'LV side', from: 'From bus', to: 'To bus', a: 'Phase A', b: 'Phase B', c: 'Phase C' };

/** "0.141 kA", "-2.23 MVar into bus (capacitive supply)", "1.000 (inductive, consumed)" */
const FIGURE = /^((?:≈ )?-?[\d.]+(?:e[+-]?\d+)?)(?:\s+(MW|kW|MVar|kVar|kA|A|kV|%|s|ms|km|Hz|°))?(?:\s*((?:out of|into) bus\b.*|\(.*\)))?$/i;

const known = (names, key) => (Object.prototype.hasOwnProperty.call(names, key) ? names[key] : null);
const same = (a, b) => a.replace(/_/g, ' ') === b.replace(/_/g, ' ');

/** One figure or sentence: { at, label, value, unit, note, figure }. */
function rowOf(label, unit, text, at) {
    const [, base = '', part = ''] = /^([a-z]+?)(?:[ _](hv|mv|lv|from|to|a|b|c|l))?$/i.exec(label) || [];
    const key = base.toLowerCase() + (/^l$/i.test(part) ? 'l' : '');
    const name = known(NAMES, key === 'u' && /^deg/i.test(unit) ? 'va' : key);
    const [, value, own, note = ''] = FIGURE.exec(text) || [];
    const written = unit || own || '';
    const plainUnit = known(UNITS, written.toLowerCase());
    return {
        at: at || (name && known(PARTS, part.toLowerCase())) || '', label: name || label, value: value || text,
        unit: plainUnit === null ? written : plainUnit, note: note.replace(/^\((.*)\)$/, '$1'), figure: !!value
    };
}

/**
 * @param {string} text as a study wrote it, a line for each value
 * @param {string} name of the element, which many studies write into the first line
 * @returns {Array<{ at, label, value, unit, note, figure }>} those of the element first, then those of each side
 */
export function resultRows(text, name = '') {
    const lines = String(text || '').split('\n').map((line) => line.trim().replace(/\bQ\s*≈\s*0/, 'Q=≈ 0 MVar')).filter(Boolean);
    if (lines.length && (same(lines[0], name) || !/^[^:=]*[:=]\s*\S/.test(lines[0]))) lines.shift();
    const powerOfSides = lines.some((line) => /^P_|^@.*\bP\s*=/.test(line));
    let terminal = ''; // "i=0.141 kA" belongs to the terminal in the line above
    const rows = lines.flatMap((line) => {
        const [, way, power] = /^P flow: (.*?)\s*\((-?[\d.]+) MW\)$/.exec(line) || [];
        if (way) return [rowOf('Power flow', '', way, ''), ...(powerOfSides ? [] : [rowOf('P', 'MW', power, '')])];
        const [, busbar, values] = /^@(.*?):?\s+(?=[PQ]\s*=)(.*)$/.exec(line) || [];
        if (values) {
            terminal = known(PARTS, busbar.toLowerCase()) || `At ${busbar}`;
            return values.split(/,\s*(?=Q\s*=)/).map((part) => {
                const [label, value] = part.split(/\s*=\s*/);
                return rowOf(label, label === 'P' ? 'MW' : '', value, terminal);
            });
        }
        if (/^closed: /.test(line)) return { at: '', label: 'Position', value: /true/.test(line) ? 'closed' : 'open', unit: '', note: '', figure: true };
        const [, label, unit, value] = /^(.*?)\s*(?:\[([^\]]*)\])?\s*[:=]\s*(.*)$/.exec(line) || [null, '', '', line];
        return rowOf(label === 'P flow' ? 'Power flow' : label, unit, value, /^i=/.test(line) ? terminal : '');
    });
    const order = [...new Set(['', ...rows.map((row) => row.at)])];
    return order.flatMap((at) => rows.filter((row) => row.at === at));
}
