// cableConstructionEditor.js - form editor of the layered cable model of the IEC 60287 rating (cable_ampacity_iec60287.py)
//
// The model is the JSON study the backend rates: system values, the cable (conductor, dielectric, an ordered list of
// layers from the conductor outwards) and its installation. The editor changes the keys it knows and keeps every other
// key of the model as it is, so a TB 880 example (backfill, duct bank, pipe-type cable...) survives a round trip.

const MATERIAL_OPTIONS = [
    ['aluminium', 'Aluminium'], ['copper', 'Copper'], ['lead', 'Lead'], ['steel', 'Steel'],
    ['stainless_steel', 'Stainless steel'], ['bronze', 'Bronze']
];

/** Layer types of the model, with the inputs of each (key, label, unit, kind, options, required). */
export const LAYER_TYPES = {
    thermal: {
        label: 'Insulating layer (screen, insulation, tape, bedding, oversheath)',
        fields: [
            { key: 'd_out', label: 'Outer diameter', unit: 'mm', required: true },
            { key: 'rho', label: 'Thermal resistivity', unit: 'K·m/W' },
            { key: 'T', label: 'or its thermal resistance', unit: 'K·m/W', hint: 'instead of the resistivity' },
            { key: 'insulation', label: 'Main insulation (dielectric)', kind: 'bool' }
        ],
        make: (d) => ({ type: 'thermal', name: 'insulating layer', d_out: round(d + 4), rho: 3.5 })
    },
    sheath: {
        label: 'Smooth metallic sheath or tube',
        fields: [
            { key: 'material', label: 'Material', kind: 'select', options: MATERIAL_OPTIONS, fallback: 'aluminium' },
            { key: 't', label: 'Thickness', unit: 'mm', required: true },
            { key: 'd_out', label: 'Outer diameter', unit: 'mm', required: true },
            { key: 'overlap_factor', label: 'Overlap factor', unit: '', hint: '1 for a tube' }
        ],
        make: (d) => ({ type: 'sheath', name: 'metallic sheath', material: 'aluminium', t: 0.8, d_out: round(d + 1.6) })
    },
    tube_sheath: {
        label: 'Lead sheath',
        fields: [
            { key: 'material', label: 'Material', kind: 'select', options: MATERIAL_OPTIONS, fallback: 'lead' },
            { key: 't', label: 'Thickness', unit: 'mm', required: true },
            { key: 'd_out', label: 'Outer diameter', unit: 'mm', required: true }
        ],
        make: (d) => ({ type: 'tube_sheath', name: 'lead sheath', material: 'lead', t: 2.5, d_out: round(d + 5) })
    },
    corrugated_sheath: {
        label: 'Corrugated sheath',
        fields: [
            { key: 'material', label: 'Material', kind: 'select', options: MATERIAL_OPTIONS, fallback: 'aluminium' },
            { key: 't', label: 'Thickness', unit: 'mm', required: true },
            { key: 'Dit', label: 'Inner diameter at the troughs', unit: 'mm', required: true },
            { key: 'Doc', label: 'Outer diameter at the crests', unit: 'mm', required: true },
            { key: 'wave_height', label: 'Corrugation height', unit: 'mm' },
            { key: 'pitch', label: 'Corrugation pitch', unit: 'mm' }
        ],
        make: (d) => ({ type: 'corrugated_sheath', name: 'corrugated Al sheath', material: 'aluminium', t: 2.0, Dit: round(d + 1), Doc: round(d + 11) })
    },
    wire_screen: {
        label: 'Wire screen',
        fields: [
            { key: 'material', label: 'Material', kind: 'select', options: MATERIAL_OPTIONS, fallback: 'copper' },
            { key: 'n', label: 'Number of wires', unit: '', required: true },
            { key: 'd_wire', label: 'Wire diameter', unit: 'mm', required: true },
            { key: 'lay_length', label: 'Lay length', unit: 'mm' },
            { key: 'd_out', label: 'Outer diameter', unit: 'mm', hint: 'empty: under + 2 wires' }
        ],
        make: () => ({ type: 'wire_screen', name: 'copper wire screen', material: 'copper', n: 50, d_wire: 1.5, lay_length: 500 })
    },
    foil: {
        label: 'Laminated metal foil',
        fields: [
            { key: 'material', label: 'Material', kind: 'select', options: MATERIAL_OPTIONS, fallback: 'aluminium' },
            { key: 't', label: 'Thickness', unit: 'mm', required: true },
            { key: 'd_out', label: 'Outer diameter', unit: 'mm', required: true },
            { key: 'overlap_factor', label: 'Overlap factor', unit: '' }
        ],
        make: (d) => ({ type: 'foil', name: 'Al foil', material: 'aluminium', t: 0.2, d_out: round(d + 0.4) })
    },
    helical: {
        label: 'Tapes or skid wires (long lay, no eddy losses)',
        fields: [
            { key: 'material', label: 'Material', kind: 'select', options: MATERIAL_OPTIONS, fallback: 'stainless_steel' },
            { key: 'n', label: 'Number', unit: '' },
            { key: 'thickness', label: 'Thickness', unit: 'mm' },
            { key: 'width', label: 'Width', unit: 'mm' },
            { key: 'area_mm2', label: 'or the area of one', unit: 'mm²' },
            { key: 'lay_length', label: 'Lay length', unit: 'mm' },
            { key: 'D_lay', label: 'Lay diameter', unit: 'mm' },
            { key: 'd_out', label: 'Outer diameter', unit: 'mm' }
        ],
        make: () => ({ type: 'helical', name: 'tapes', material: 'stainless_steel', n: 1, thickness: 0.2, width: 30 })
    },
    armour_wires: {
        label: 'Armour wires',
        fields: [
            { key: 'material', label: 'Material', kind: 'select', options: MATERIAL_OPTIONS, fallback: 'steel' },
            { key: 'n', label: 'Number of wires', unit: '', required: true },
            { key: 'wire_shape', label: 'Wire shape', kind: 'select', options: [['round', 'Round'], ['flat', 'Flat']], fallback: 'round' },
            { key: 'd_wire', label: 'Wire diameter', unit: 'mm', show: (L) => L.wire_shape !== 'flat' },
            { key: 'thickness', label: 'Wire thickness', unit: 'mm', show: (L) => L.wire_shape === 'flat' },
            { key: 'width', label: 'Wire width', unit: 'mm', show: (L) => L.wire_shape === 'flat' },
            { key: 'lay_length', label: 'Lay length', unit: 'mm' },
            { key: 'd_out', label: 'Outer diameter', unit: 'mm', hint: 'empty: under + 2 wires' },
            { key: 'magnetic', label: 'Magnetic', kind: 'select', options: [['', 'from the material'], ['true', 'Yes'], ['false', 'No']] },
            { key: 'c_mm', label: 'Conductor axis to cable centre', unit: 'mm', hint: 'three-core, magnetic armour',
                show: (L) => L.magnetic === true || (L.magnetic === undefined && /steel/.test(String(L.material || 'steel')) && L.material !== 'stainless_steel') }
        ],
        make: () => ({ type: 'armour_wires', name: 'steel wire armour', material: 'steel', n: 100, d_wire: 5, lay_length: 2000 })
    },
    armour_tape: {
        label: 'Steel tape armour',
        fields: [
            { key: 'material', label: 'Material', kind: 'select', options: MATERIAL_OPTIONS, fallback: 'steel' },
            { key: 'n_tapes', label: 'Number of tapes', unit: '' },
            { key: 'thickness', label: 'Tape thickness', unit: 'mm', required: true },
            { key: 'width', label: 'Tape width', unit: 'mm', required: true },
            { key: 'gap', label: 'Gap between turns', unit: 'mm' },
            { key: 'd_out', label: 'Outer diameter', unit: 'mm' },
            { key: 'mu', label: 'Relative permeability', unit: '' }
        ],
        make: () => ({ type: 'armour_tape', name: 'steel tape armour', material: 'steel', n_tapes: 2, thickness: 0.5, width: 30 })
    },
    core_assembly: {
        label: 'Three cores laid up (layers below are per core)',
        fields: [{ key: 'd_out', label: 'Diameter over the laid-up cores', unit: 'mm', hint: 'empty: from the cores' }],
        make: (d) => ({ type: 'core_assembly', name: 'laid-up cores', d_out: round(2.155 * d) })
    },
    sl_filler: {
        label: 'Filler between laid-up cores and armour',
        fields: [
            { key: 'rho', label: 'Thermal resistivity', unit: 'K·m/W' },
            { key: 'D_assembly', label: 'Diameter over the cores', unit: 'mm', required: true },
            { key: 'D_under_armour', label: 'Diameter under the armour', unit: 'mm', required: true },
            { key: 'D_core', label: 'Diameter of one core', unit: 'mm' }
        ],
        make: (d) => ({ type: 'sl_filler', name: 'filler', rho: 6, D_assembly: round(d), D_under_armour: round(d + 6) })
    },
    belted_insulation: {
        label: 'Belted insulation (sector conductors)',
        fields: [
            { key: 'rho', label: 'Thermal resistivity', unit: 'K·m/W' },
            { key: 't_between', label: 'Insulation between conductors', unit: 'mm', required: true },
            { key: 'da', label: 'Diameter over the belt', unit: 'mm', required: true },
            { key: 'r1', label: 'Radius of the circle round the sectors', unit: 'mm', required: true }
        ],
        make: (d) => ({ type: 'belted_insulation', name: 'belt insulation', rho: 6, t_between: 5, da: round(d * 2.5), r1: round(d) })
    },
    pipe: {
        label: 'Steel pipe (pipe-type cable)',
        fields: [
            { key: 'D_inner', label: 'Inner diameter', unit: 'mm', required: true },
            { key: 'd_out', label: 'Outer diameter', unit: 'mm', required: true },
            { key: 'D_core', label: 'Diameter of one core', unit: 'mm', required: true }
        ],
        make: (d) => ({ type: 'pipe', name: 'steel pipe', D_inner: round(d * 2.5), d_out: round(d * 2.5 + 15), D_core: round(d) })
    },
    pipe_space: {
        label: 'Space between cores and pipe (U, V, Y)',
        fields: [
            { key: 'U', label: 'U', unit: '', required: true },
            { key: 'V', label: 'V', unit: '' },
            { key: 'Y', label: 'Y', unit: '' },
            { key: 'De_mm', label: 'Equivalent diameter of the cores', unit: 'mm', required: true },
            { key: 'd_out', label: 'Outer diameter', unit: 'mm' }
        ],
        make: (d) => ({ type: 'pipe_space', name: 'space in the pipe', U: 0.84, V: 0.006, Y: 0.0, De_mm: round(d), d_out: round(d * 2.5) })
    }
};
LAYER_TYPES.tube = LAYER_TYPES.sheath;
LAYER_TYPES.armour = LAYER_TYPES.armour_wires;

const ADDABLE = ['thermal', 'sheath', 'tube_sheath', 'corrugated_sheath', 'wire_screen', 'foil', 'helical', 'armour_wires',
    'armour_tape', 'core_assembly', 'sl_filler', 'belted_insulation', 'pipe', 'pipe_space'];

// IEC 60287-2-1 Table 4: U, V, Y and the thermal resistivity of the duct wall
export const DUCT_PRESETS = {
    pe: { label: 'PE (HDPE)', U: 1.87, V: 0.312, Y: 0.0037, rho_duct: 3.5 },
    pvc: { label: 'PVC', U: 1.87, V: 0.312, Y: 0.0037, rho_duct: 6.0 },
    earthenware: { label: 'Earthenware', U: 1.87, V: 0.28, Y: 0.0036, rho_duct: 1.2 },
    metallic: { label: 'Metallic', U: 5.2, V: 1.4, Y: 0.011, rho_duct: 0 }
};

function round(x) {
    return Math.round(Number(x) * 10) / 10;
}

function num(v) {
    if (v === null || v === undefined || v === '') return null;
    const x = Number(v);
    return Number.isFinite(x) ? x : null;
}

export function layerType(L) {
    const t = String((L && L.type) || 'thermal').toLowerCase();
    return t === 'layer' ? 'thermal' : t;
}

/**
 * The radial build-up of the cable: each layer with the diameters it spans, as the backend reads them
 * (cable_ampacity_iec60287._parse_layers), and what looks wrong.
 */
export function layerChain(study) {
    const cab = (study && study.cable) || {};
    const cond = cab.conductor || {};
    let cur = num(cond.d_mm) || 0;
    const rows = [];
    const warnings = [];
    let perCore = true;
    let coreD = null;
    (cab.layers || []).forEach((L, i) => {
        const t = layerType(L);
        const name = (L && L.name) || t;
        const d_in = cur;
        let d_out = null;
        const nxt = (cab.layers || [])[i + 1];
        switch (t) {
        case 'thermal':
            d_out = num(L.d_out);
            if (nxt && layerType(nxt) === 'corrugated_sheath' && L.auto_corrugation !== false
                && num(nxt.Dit) && num(nxt.Doc) && num(nxt.t)) {
                d_out = (num(nxt.Dit) + num(nxt.Doc)) / 2 - num(nxt.t);
            }
            if (num(L.rho) === null && num(L.T) === null) warnings.push(`Layer ${i + 1} (${name}): give its thermal resistivity.`);
            break;
        case 'core_assembly':
            coreD = cur;
            perCore = false;
            d_out = num(L.d_out) || cur; // without a diameter the layers outside start where the cores end (backend)
            break;
        case 'sl_filler':
            d_out = num(L.D_under_armour);
            break;
        case 'belted_insulation':
            d_out = num(L.da);
            break;
        case 'corrugated_sheath':
            d_out = num(L.Dit) !== null && num(L.Doc) !== null ? (num(L.Dit) + num(L.Doc)) / 2 + (num(L.t) || 0) : null;
            break;
        case 'wire_screen':
            d_out = num(L.d_out) || (num(L.d_wire) ? cur + 2 * num(L.d_wire) : null);
            break;
        case 'armour_wires':
        case 'armour': {
            const radial = L.wire_shape === 'flat' ? num(L.thickness) : num(L.d_wire);
            d_out = num(L.d_out) || (radial ? cur + 2 * radial : null);
            break;
        }
        case 'armour_tape':
            d_out = num(L.d_out) || (num(L.thickness) ? (num(L.D_under) || cur) + 2 * (num(L.n_tapes) || 2) * num(L.thickness) : null);
            break;
        case 'helical':
        case 'pipe_space':
            d_out = num(L.d_out) || cur;
            break;
        default:
            d_out = num(L.d_out);
        }
        if (!(t in LAYER_TYPES)) warnings.push(`Layer ${i + 1} (${name}): unknown type "${t}".`);
        (LAYER_TYPES[t]?.fields || []).forEach((f) => {
            if (f.required && (!f.show || f.show(L)) && (L[f.key] === undefined || L[f.key] === null || L[f.key] === '')) {
                warnings.push(`Layer ${i + 1} (${name}): ${f.label.toLowerCase()} is missing.`);
            }
        });
        if (d_out === null) d_out = cur;
        if (d_out < d_in - 1e-6 && t !== 'pipe_space') {
            warnings.push(`Layer ${i + 1} (${name}): outer diameter ${round(d_out)} mm is smaller than the layer below (${round(d_in)} mm).`);
        }
        rows.push({ index: i, type: t, name, d_in, d_out, perCore, metal: !['thermal', 'core_assembly', 'sl_filler', 'belted_insulation', 'pipe_space'].includes(t) });
        cur = d_out;
    });
    const cores = Number(cab.cores || 1);
    if (!num(cond.d_mm)) warnings.push('Give the conductor diameter.');
    if (num(cond.R0) === null && num(cond.area_mm2) === null) warnings.push('Give the conductor DC resistance or its cross-section.');
    if (!(cab.layers || []).length) warnings.push('The cable has no layers.');
    if (cores === 3 && !(cab.layers || []).some((L) => layerType(L) === 'core_assembly')) {
        warnings.push('A three-core cable needs a "three cores laid up" layer after the layers of one core.');
    }
    if (cores === 1 && (cab.layers || []).some((L) => layerType(L) === 'core_assembly')) {
        warnings.push('A single-core cable has no "three cores laid up" layer: set 3 cores or remove it.');
    }
    if (!(cab.layers || []).some((L) => layerType(L) === 'thermal' && L.insulation) && cab.dielectric?.formula !== 'belted_sector'
        && !(cab.layers || []).some((L) => layerType(L) === 'belted_insulation')) {
        warnings.push('No layer is marked as the main insulation: the dielectric losses need its diameter.');
    }
    return { rows, De: cur, coreD, warnings, cores };
}

function layerColour(row, L, cond) {
    if (row.type === 'thermal') {
        const rho = num(L.rho);
        if (L.insulation) return '#f3e9d2';
        if (rho !== null && rho <= 2.6) return '#4a4a4a';
        if (rho !== null && rho >= 6) return '#cbbf9a';
        return '#2f3640';
    }
    if (row.type === 'core_assembly' || row.type === 'sl_filler' || row.type === 'pipe_space') return '#e9ecef';
    if (row.type === 'belted_insulation') return '#efe2c4';
    const mat = String(L.material || '').toLowerCase();
    if (row.type === 'wire_screen' || mat === 'copper') return '#c8834a';
    if (row.type.startsWith('armour') || row.type === 'pipe' || mat.includes('steel')) return '#6c757d';
    if (mat === 'lead') return '#8d99a6';
    return '#c0c5cc';
}

function esc(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** Cross-section of the cable to scale (three cores laid up for a three-core cable). */
export function crossSectionSvg(study, size = 200) {
    const chain = layerChain(study);
    const cab = study?.cable || {};
    const cond = cab.conductor || {};
    const layers = cab.layers || [];
    const De = chain.De || num(cond.d_mm) || 1;
    const k = (size - 8) / De;
    const c = size / 2;
    const condCol = String(cond.material || '').startsWith('alu') ? '#a8a9ad' : '#b87333';
    const ring = (x, y, d, fill, title) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${Math.max(0.5, d * k / 2).toFixed(1)}" fill="${fill}" stroke="#212529" stroke-width="0.4"><title>${esc(title)}</title></circle>`;
    const coreSvg = (x, y) => {
        let s = '';
        const per = chain.rows.filter((r) => r.perCore);
        for (let i = per.length - 1; i >= 0; i--) {
            const r = per[i];
            s += ring(x, y, r.d_out, layerColour(r, layers[r.index], cond), `${r.name}: ${round(r.d_out)} mm`);
        }
        s += ring(x, y, num(cond.d_mm) || 0, condCol, `conductor: ${round(num(cond.d_mm) || 0)} mm`);
        return s;
    };
    let svg = `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="Cross-section of the cable">`;
    const outer = chain.rows.filter((r) => !r.perCore);
    for (let i = outer.length - 1; i >= 0; i--) {
        const r = outer[i];
        svg += ring(c, c, r.d_out, layerColour(r, layers[r.index], cond), `${r.name}: ${round(r.d_out)} mm`);
    }
    const belt = layers.find((L) => layerType(L) === 'belted_insulation');
    if (chain.cores === 3 && belt && num(belt.da)) {
        // belted cable: one belt round the three (sector) conductors
        svg += ring(c, c, num(belt.da), layerColour({ type: 'belted_insulation' }, belt, cond), `${belt.name || 'belt'}: ${round(num(belt.da))} mm`);
        const dx = num(cond.dx_mm) || num(cond.d_mm) || 0;
        const rp = Math.max(0, (num(belt.r1) || dx) - dx / 2) * k;
        [-90, 30, 150].forEach((a) => {
            const t = a * Math.PI / 180;
            svg += ring(c + rp * Math.cos(t), c + rp * Math.sin(t), dx, condCol, `conductor: ${round(dx)} mm`);
        });
    } else if (chain.cores === 3 && chain.coreD) {
        const rp = chain.coreD / Math.sqrt(3) * k;
        [-90, 30, 150].forEach((a) => {
            const t = a * Math.PI / 180;
            svg += coreSvg(c + rp * Math.cos(t), c + rp * Math.sin(t));
        });
    } else {
        svg += coreSvg(c, c);
    }
    return svg + '</svg>';
}

// ------------------------------------------------------------------------------------------- paths
function getPath(obj, path) {
    return path.split('.').reduce((o, p) => (o && typeof o === 'object' ? o[p] : undefined), obj);
}

function setPath(obj, path, value) {
    const parts = path.split('.');
    let o = obj;
    parts.slice(0, -1).forEach((p) => {
        if (!o[p] || typeof o[p] !== 'object') o[p] = {};
        o = o[p];
    });
    const last = parts[parts.length - 1];
    if (value === undefined) delete o[last];
    else o[last] = value;
}

const inst = (s) => s.installation || {};
const itype = (s) => String(inst(s).type || 'buried');
const three = (s) => Number(s.cable?.cores || 1) === 3;
const several = (s) => !three(s) && String(inst(s).formation || 'trefoil') !== 'single';

/** The system, conductor, dielectric and installation inputs of the editor. */
export const MODEL_FIELDS = [
    { section: 'System' },
    { path: 'voltage_kv', label: 'Rated voltage U (phase to phase)', unit: 'kV' },
    { path: 'u0_kv', label: 'U0 (phase to earth or pole to earth)', unit: 'kV', hint: 'empty: U/√3' },
    { path: 'frequency_hz', label: 'Frequency', unit: 'Hz', show: (s) => !s.dc },
    { path: 'theta_max', label: 'Maximum conductor temperature', unit: '°C' },
    { path: 'dc', label: 'HVDC cable', kind: 'bool' },
    { path: 'delta_theta_ins_max', label: 'Maximum temperature drop across the insulation', unit: 'K', show: (s) => !!s.dc },
    { section: 'Cable' },
    { path: 'cable.name', label: 'Name', kind: 'text' },
    { path: 'cable.cores', label: 'Cores', kind: 'select', options: [['1', 'Single-core'], ['3', 'Three-core']], fallback: '1', number: true },
    { section: 'Conductor' },
    { path: 'cable.conductor.material', label: 'Material', kind: 'select', options: [['copper', 'Copper'], ['aluminium', 'Aluminium']], fallback: 'copper' },
    { path: 'cable.conductor.area_mm2', label: 'Cross-section', unit: 'mm²', hint: 'used when R is empty' },
    { path: 'cable.conductor.R0', label: 'DC resistance at 20 °C', unit: 'Ω/km', scale: 1000, hint: 'empty: from the cross-section' },
    { path: 'cable.conductor.d_mm', label: 'Diameter', unit: 'mm' },
    { path: 'cable.conductor.ks', label: 'Skin effect factor ks', unit: '', hint: '1 round, 0.435 Milliken' },
    { path: 'cable.conductor.kp', label: 'Proximity effect factor kp', unit: '', hint: '1 round, 0.37 Milliken' },
    { path: 'cable.conductor.s_mm', label: 'Axial distance between the cores', unit: 'mm', show: three },
    { section: 'Dielectric', show: (s) => !s.dc },
    { path: 'cable.dielectric.eps', label: 'Relative permittivity ε', unit: '', show: (s) => !s.dc },
    { path: 'cable.dielectric.tan_delta', label: 'Loss factor tan δ', unit: '', show: (s) => !s.dc },
    { path: 'cable.dielectric.Di_mm', label: 'Diameter over the insulation', unit: 'mm', hint: 'empty: the insulation layer', show: (s) => !s.dc },
    { path: 'cable.dielectric.dc_screen_mm', label: 'Diameter over the conductor screen', unit: 'mm', hint: 'empty: the conductor', show: (s) => !s.dc },
    { section: 'Lay-up of the cores', show: three },
    { path: 'cable.layup.lay_length_mm', label: 'Lay length of the cores', unit: 'mm', show: three },
    { path: 'cable.layup.core_diameter_mm', label: 'Diameter of one core', unit: 'mm', show: three },
    { section: 'Installation' },
    { path: 'installation.type', label: 'Laid', kind: 'select', fallback: 'buried',
        options: [['buried', 'Direct in the ground'], ['ducts', 'In ducts or HDD bores'], ['air', 'In free air'], ['trough', 'In an unfilled trough']] },
    { path: 'installation.formation', label: 'Formation', kind: 'select', fallback: 'trefoil', show: (s) => !three(s),
        options: [['trefoil', 'Trefoil'], ['flat', 'Flat'], ['single', 'One cable'], ['bipole', 'HVDC bipole (two cables)']] },
    { path: 'installation.touching', label: 'Cables (or ducts) touching', kind: 'bool', show: several },
    { path: 'installation.spacing_mm', label: 'Axial spacing between cables', unit: 'mm', show: (s) => several(s) && !inst(s).touching },
    { path: 'installation.depth_mm', label: 'Depth to the axis', unit: 'mm', show: (s) => ['buried', 'ducts'].includes(itype(s)) },
    { path: 'installation.rho_soil', label: 'Soil thermal resistivity', unit: 'K·m/W', show: (s) => ['buried', 'ducts'].includes(itype(s)) },
    { path: 'installation.theta_ambient', label: 'Ambient temperature', unit: '°C' },
    { path: 'installation.load_factor', label: 'Load factor', unit: '', hint: 'empty: continuous', show: (s) => ['buried', 'ducts'].includes(itype(s)) },
    { path: 'installation.duct_preset', label: 'Duct (IEC 60287-2-1 Table 4)', kind: 'duct', show: (s) => itype(s) === 'ducts' },
    { path: 'installation.duct_inner_mm', label: 'Duct inner diameter', unit: 'mm', show: (s) => itype(s) === 'ducts' },
    { path: 'installation.duct_outer_mm', label: 'Duct outer diameter', unit: 'mm', show: (s) => itype(s) === 'ducts' },
    { path: 'installation.rho_duct', label: 'Duct wall thermal resistivity', unit: 'K·m/W', show: (s) => itype(s) === 'ducts' },
    { path: 'installation.duct_filling', label: 'Inside the duct', kind: 'select', fallback: 'air', show: (s) => itype(s) === 'ducts',
        options: [['air', 'Air'], ['filled', 'Filled (bentonite, grout or water)']] },
    { path: 'installation.rho_fill', label: 'Thermal resistivity of the filling', unit: 'K·m/W', show: (s) => itype(s) === 'ducts' && inst(s).duct_filling === 'filled' },
    { path: 'installation.U', label: 'Duct constant U', unit: '', show: (s) => itype(s) === 'ducts' && inst(s).duct_filling !== 'filled' },
    { path: 'installation.V', label: 'Duct constant V', unit: '', show: (s) => itype(s) === 'ducts' && inst(s).duct_filling !== 'filled' },
    { path: 'installation.Y', label: 'Duct constant Y', unit: '', show: (s) => itype(s) === 'ducts' && inst(s).duct_filling !== 'filled' },
    { path: 'installation.solar', label: 'Exposed to the sun', kind: 'bool', show: (s) => itype(s) === 'air' },
    { path: 'installation.H', label: 'Solar radiation', unit: 'W/m²', hint: '1000', show: (s) => itype(s) === 'air' && !!inst(s).solar },
    { path: 'installation.sigma', label: 'Absorption coefficient of the surface', unit: '', hint: '0.4', show: (s) => itype(s) === 'air' && !!inst(s).solar },
    { path: 'installation.bonding', label: 'Bonding of the metallic screens', kind: 'select', fallback: 'both_ends', show: several,
        options: [['both_ends', 'Both ends (solid bonding)'], ['single_point', 'Single point'], ['cross_bonded', 'Cross bonded']] },
    { path: 'installation.xb_p', label: 'Cross bonding: minor section length ratio p', unit: '', hint: '1 balanced', show: (s) => several(s) && inst(s).bonding === 'cross_bonded' },
    { path: 'installation.xb_q', label: 'Cross bonding: spacing ratio q', unit: '', hint: '1 balanced', show: (s) => several(s) && inst(s).bonding === 'cross_bonded' },
    { path: 'installation.transposed', label: 'Cables transposed', kind: 'bool', show: (s) => several(s) && inst(s).formation === 'flat' },
    { path: 'installation.circuits', label: 'Parallel circuits', unit: '', hint: '1' },
    { path: 'installation.circuit_spacing_mm', label: 'Distance between the axes of the circuits', unit: 'mm',
        show: (s) => Number(inst(s).circuits || 1) > 1 && !['air', 'trough'].includes(itype(s)) },
    { path: 'installation.group_factor', label: 'Group reduction factor (IEC 60287-2-2)', unit: '',
        show: (s) => Number(inst(s).circuits || 1) > 1 && ['air', 'trough'].includes(itype(s)) },
    { section: 'Options', show: (s) => !s.dc },
    { path: 'options.include_eddy', label: 'Include the eddy current losses of the screens', kind: 'bool', fallback: true, show: (s) => !s.dc },
    { path: 'options.apply_F', label: 'Apply the F factor of TB 880 GP31 to the eddy losses', kind: 'bool', fallback: true, show: (s) => !s.dc }
];

// ------------------------------------------------------------------------------------------- the editor
/** A copy of the model with the ambient temperature under the installation (where the backend reads it first). */
export function normaliseStudy(study) {
    const s = JSON.parse(JSON.stringify(study && typeof study === 'object' ? study : {}));
    s.cable = s.cable || {};
    s.cable.conductor = s.cable.conductor || {};
    s.cable.layers = s.cable.layers || [];
    s.installation = s.installation || {};
    if (s.theta_ambient !== undefined && s.installation.theta_ambient === undefined) {
        s.installation.theta_ambient = s.theta_ambient;
        delete s.theta_ambient;
    }
    return s;
}

const CSS = {
    grid: 'display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:6px 10px;',
    label: 'display:block;font-size:11px;color:#495057;margin-bottom:2px;',
    input: 'width:100%;box-sizing:border-box;padding:4px 6px;border:1px solid #ced4da;border-radius:4px;font-size:12px;',
    section: 'font-weight:600;font-size:12px;color:#212529;margin:12px 0 6px;border-bottom:1px solid #e9ecef;padding-bottom:3px;',
    btn: 'padding:3px 8px;border:1px solid #ced4da;background:#fff;border-radius:4px;font-size:12px;cursor:pointer;',
    card: 'border:1px solid #dee2e6;border-radius:6px;padding:8px;margin-bottom:6px;background:#fcfcfd;'
};

export class CableConstructionEditor {
    /**
     * @param {object} study the model to edit
     * @param {object} opts { loadModel: async (source) => study, sources: [[value, label]] }
     */
    constructor(study, opts = {}) {
        this.study = normaliseStudy(study);
        this.opts = opts;
        this.view = 'form';
        this.element = document.createElement('div');
        this.element.className = 'cable-construction-editor';
        this.element.style.cssText = 'font-size:12px;';
        const self = this;
        Object.defineProperty(this.element, 'value', {
            get() {
                return self.getJson();
            },
            set(v) {
                self.setJson(v);
            }
        });
        this._render();
        if (opts.library) this._loadLibrary();
    }

    getJson() {
        if (this.view === 'json' && this._jsonArea) return this._jsonArea.value;
        return JSON.stringify(this.study, null, 2);
    }

    setJson(text) {
        try {
            this.study = normaliseStudy(typeof text === 'string' ? JSON.parse(text) : text);
        } catch (e) {
            this.view = 'json';
            this._pendingText = String(text);
        }
        this._render();
    }

    // ------------------------------------------------------------------ rendering
    _render() {
        const root = this.element;
        root.innerHTML = '';
        root.appendChild(this._toolbar());
        if (this._libOpen && this.opts.library) root.appendChild(this._libraryPanel());
        if (this.view === 'json') {
            const area = document.createElement('textarea');
            area.spellcheck = false;
            area.rows = 22;
            area.style.cssText = CSS.input + 'font-family:Consolas,Menlo,monospace;resize:vertical;';
            area.value = this._pendingText ?? JSON.stringify(this.study, null, 2);
            this._pendingText = undefined;
            this._jsonArea = area;
            root.appendChild(area);
            return;
        }
        this._jsonArea = null;
        const top = document.createElement('div');
        top.style.cssText = 'display:flex;gap:14px;align-items:flex-start;';
        this._preview = document.createElement('div');
        this._preview.style.cssText = 'flex:0 0 210px;text-align:center;position:sticky;top:0;';
        const fields = document.createElement('div');
        fields.style.cssText = 'flex:1;min-width:0;';
        top.appendChild(this._preview);
        top.appendChild(fields);
        root.appendChild(top);

        let grid = null;
        MODEL_FIELDS.forEach((f) => {
            if (f.show && !f.show(this.study)) return;
            if (f.section) {
                const h = document.createElement('div');
                h.style.cssText = CSS.section;
                h.textContent = f.section;
                fields.appendChild(h);
                grid = document.createElement('div');
                grid.style.cssText = CSS.grid;
                fields.appendChild(grid);
                if (f.section === 'Installation') this._layersInto(fields, grid);
                return;
            }
            grid.appendChild(this._field(f, this.study, f.path, true));
        });
        this._keptNote(fields);
        this._updatePreview();
    }

    _toolbar() {
        const bar = document.createElement('div');
        bar.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:8px;';
        const tab = (v, text) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.textContent = text;
            b.style.cssText = CSS.btn + (this.view === v ? 'background:#e7f1ff;border-color:#86b7fe;font-weight:600;' : '');
            b.addEventListener('click', () => this._switch(v));
            return b;
        };
        bar.appendChild(tab('form', 'Form'));
        bar.appendChild(tab('json', 'JSON'));
        const lib = this.opts.library;
        if (lib) {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'cable-library-toggle';
            b.textContent = this._toggleText();
            b.title = 'Save this cable, or load one you saved';
            b.style.cssText = CSS.btn + (this._libOpen ? 'background:#e7f1ff;border-color:#86b7fe;font-weight:600;' : '');
            b.addEventListener('click', () => {
                this._libOpen = !this._libOpen;
                this._keepJsonAndRender();
                if (this._libOpen) this._loadLibrary();
            });
            this._libToggleEl = b;
            bar.appendChild(b);
        }
        const sources = this.opts.sources || [];
        if (sources.length && this.opts.loadModel) {
            const sp = document.createElement('span');
            sp.style.cssText = 'margin-left:auto;color:#6c757d;';
            sp.textContent = 'Start from';
            const sel = document.createElement('select');
            sel.style.cssText = CSS.input + 'width:auto;max-width:330px;';
            sources.forEach(([v, l]) => sel.add(new Option(l, v)));
            this._startSelEl = sel;
            this._fillLibraryOptions(sel);
            if (this._source && [...sel.options].some((o) => o.value === this._source)) sel.value = this._source;
            sel.addEventListener('change', () => { this._source = sel.value; });
            const load = document.createElement('button');
            load.type = 'button';
            load.textContent = 'Load';
            load.style.cssText = CSS.btn;
            load.addEventListener('click', async () => {
                load.disabled = true;
                load.textContent = 'Loading…';
                try {
                    const st = sel.value.startsWith('lib:')
                        ? (this._libList || []).find((e) => e.name === sel.value.slice(4))?.study
                        : await this.opts.loadModel(sel.value);
                    if (st) {
                        this.study = normaliseStudy(st);
                        this.view = 'form';
                        this._render();
                    }
                } catch (e) {
                    alert('Could not load the cable: ' + (e.message || e));
                    load.disabled = false;
                    load.textContent = 'Load';
                }
            });
            bar.appendChild(sp);
            bar.appendChild(sel);
            bar.appendChild(load);
        }
        return bar;
    }

    /** The model as it stands, also while the JSON view is open (throws when that text is not valid JSON). */
    _currentStudy() {
        if (this.view === 'json' && this._jsonArea) return normaliseStudy(JSON.parse(this._jsonArea.value));
        return this.study;
    }

    _keepJsonAndRender() {
        if (this.view === 'json' && this._jsonArea) this._pendingText = this._jsonArea.value;
        this._render();
    }

    _toggleText() {
        const n = this._libList ? String(this._libList.length) : '…';
        return `Cable library (${n})`;
    }

    _fillLibraryOptions(sel) {
        sel.querySelectorAll('optgroup.cable-library-options').forEach((g) => g.remove());
        if (!this._libList || !this._libList.length) return;
        const g = document.createElement('optgroup');
        g.className = 'cable-library-options';
        g.label = this._libWhere === 'account' ? 'My cable library (account)' : 'My cable library (this browser)';
        this._libList.forEach((e) => g.appendChild(new Option(e.name, `lib:${e.name}`)));
        sel.appendChild(g);
        if (this._source && [...sel.options].some((o) => o.value === this._source)) sel.value = this._source;
    }

    /** Read the library (account or browser) and show it; also how many cables are left in the browser. */
    async _loadLibrary() {
        if (!this.opts.library) return;
        const lib = this.opts.library.current();
        this._libWhere = lib.where;
        this._libUser = lib.user || null;
        try {
            this._libList = await lib.list();
            this._libError = null;
        } catch (e) {
            this._libList = [];
            this._libError = e.message || String(e);
        }
        this._browserLeft = 0;
        if (lib.where === 'account') {
            try {
                this._browserLeft = (await this.opts.library.browser().list()).length;
            } catch (e) { /* no browser storage */ }
        }
        this._libraryChanged();
    }

    /** Refresh the parts that show the library, without rebuilding the form (keeps the focus where it is). */
    _libraryChanged() {
        if (this._libToggleEl) this._libToggleEl.textContent = this._toggleText();
        if (this._startSelEl) this._fillLibraryOptions(this._startSelEl);
        if (this._libPanelEl && this._libPanelEl.isConnected) this._libPanelEl.replaceWith(this._libraryPanel());
    }

    _libraryPanel() {
        const L = this.opts.library;
        const panel = document.createElement('div');
        panel.className = 'cable-library-panel';
        panel.style.cssText = CSS.card + 'margin-bottom:10px;background:#f8f9fa;';
        this._libPanelEl = panel;
        const RED = '#c92a2a';
        const say = (text, colour = '#198754') => {
            this._libMsg = { text, colour };
            this._libraryChanged();
        };
        const busy = (btn, text) => {
            btn.disabled = true;
            btn.textContent = text;
        };

        const where = document.createElement('div');
        where.className = 'cable-library-where';
        where.style.cssText = 'color:#495057;margin-bottom:6px;';
        if (this._libWhere === 'account') {
            const email = this._libUser && this._libUser.email ? ` (${this._libUser.email})` : '';
            where.textContent = `Saved in your Electrisim account${email}: your cables are there wherever you log in.`;
        } else if (this._libWhere === 'browser') {
            where.textContent = 'Saved in this browser only. Log in to keep your cables in your Electrisim account.';
        }
        panel.appendChild(where);

        if (this._libWhere === 'account' && this._browserLeft > 0) {
            const mig = document.createElement('div');
            mig.className = 'cable-library-migrate';
            mig.style.cssText = 'display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-bottom:6px;padding:6px 8px;background:#e7f1ff;border-radius:4px;';
            const t = document.createElement('span');
            t.textContent = `${this._browserLeft} cable(s) are saved in this browser only.`;
            const move = document.createElement('button');
            move.type = 'button';
            move.textContent = 'Move them to my account';
            move.style.cssText = CSS.btn;
            move.addEventListener('click', async () => {
                busy(move, 'Moving…');
                try {
                    const local = L.browser();
                    const acct = L.current();
                    const entries = await local.list();
                    const r = await acct.importCables(entries);
                    const moved = [...(r.addedNames || [])];
                    const key = (n) => String(n).trim().toLowerCase();
                    if (r.skipped && !r.full) {
                        const names = r.skippedNames.join('", "');
                        if (confirm(`Your account already has cables named "${names}". Replace them with the ones of this browser?`)) {
                            const again = await acct.importCables(entries.filter((e) => r.skippedNames.some((n) => key(n) === key(e.name))), { replace: true });
                            moved.push(...(again.replacedNames || []));
                        }
                    }
                    for (const n of moved) await local.remove(n);
                    const left = entries.length - moved.length;
                    this._libMsg = {
                        text: `Moved ${moved.length} cable(s) to your account.${left ? ` ${left} kept in this browser.` : ''}${r.full ? ' Your account library is full.' : ''}`,
                        colour: '#198754'
                    };
                    await this._loadLibrary();
                } catch (e) {
                    say(e.message || String(e), RED);
                }
            });
            mig.appendChild(t);
            mig.appendChild(move);
            panel.appendChild(mig);
        }

        const saveRow = document.createElement('div');
        saveRow.style.cssText = 'display:flex;gap:6px;align-items:center;flex-wrap:wrap;';
        const lab = document.createElement('span');
        lab.textContent = 'Save this cable as';
        const name = document.createElement('input');
        name.type = 'text';
        name.className = 'cable-library-name';
        name.style.cssText = CSS.input + 'flex:1;min-width:180px;';
        name.value = this._libName ?? (this.study.cable?.name || '');
        name.addEventListener('input', () => { this._libName = name.value; });
        const save = document.createElement('button');
        save.type = 'button';
        save.textContent = 'Save to library';
        save.style.cssText = CSS.btn + 'background:#198754;border-color:#198754;color:#fff;';
        save.addEventListener('click', async () => {
            let study;
            try {
                study = this._currentStudy();
            } catch (e) {
                say('The JSON view is not valid JSON: fix it or switch to the form first.', RED);
                return;
            }
            const lib = L.current();
            busy(save, 'Saving…');
            try {
                let r = await lib.save(name.value, study);
                if (r.exists) {
                    if (!confirm(`A cable named "${r.entry.name}" is already in the library. Replace it?`)) {
                        this._libraryChanged();
                        return;
                    }
                    r = await lib.save(name.value, study, { overwrite: true });
                }
                this._libName = r.entry.name;
                this._libMsg = {
                    text: `${r.replaced ? 'Replaced' : 'Saved'} "${r.entry.name}" ${lib.where === 'account' ? 'in your account' : 'in this browser'}.`,
                    colour: '#198754'
                };
                await this._loadLibrary();
            } catch (e) {
                say(e.message || String(e), RED);
            }
        });
        saveRow.appendChild(lab);
        saveRow.appendChild(name);
        saveRow.appendChild(save);
        panel.appendChild(saveRow);

        const box = document.createElement('div');
        box.style.cssText = 'margin-top:8px;max-height:220px;overflow-y:auto;';
        const list = this._libList;
        if (this._libError) {
            const err = document.createElement('div');
            err.style.cssText = `color:${RED};display:flex;gap:6px;align-items:center;`;
            err.textContent = this._libError;
            const retry = document.createElement('button');
            retry.type = 'button';
            retry.textContent = 'Try again';
            retry.style.cssText = CSS.btn;
            retry.addEventListener('click', () => { busy(retry, 'Loading…'); this._loadLibrary(); });
            err.appendChild(retry);
            box.appendChild(err);
        } else if (!list) {
            box.innerHTML = '<div style="color:#6c757d;">Loading your cables…</div>';
        } else if (!list.length) {
            box.innerHTML = '<div style="color:#6c757d;">No cables saved yet.</div>';
        }
        (list || []).forEach((e) => {
            const row = document.createElement('div');
            row.className = 'cable-library-entry';
            row.style.cssText = 'display:flex;gap:6px;align-items:center;padding:4px 0;border-top:1px solid #e9ecef;';
            const txt = document.createElement('div');
            txt.style.cssText = 'flex:1;min-width:0;';
            const when = e.saved ? new Date(e.saved).toLocaleDateString() : '';
            const De = layerChain(e.study).De;
            txt.innerHTML = `<div style="font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(e.name)}</div>` +
                `<div style="color:#6c757d;font-size:11px;">${esc(L.summary(e.study))}${De ? ` · Ø ${round(De)} mm` : ''}${when ? ` · saved ${esc(when)}` : ''}</div>`;
            const mk = (text, title, fn, extra = '') => {
                const b = document.createElement('button');
                b.type = 'button';
                b.textContent = text;
                b.title = title;
                b.style.cssText = CSS.btn + extra;
                b.addEventListener('click', () => fn(b));
                return b;
            };
            row.appendChild(txt);
            row.appendChild(mk('Load', 'Load the cable with its installation', () => {
                this.study = normaliseStudy(e.study);
                this.view = 'form';
                this._libMsg = { text: `Loaded "${e.name}" with its installation.`, colour: '#198754' };
                this._render();
            }));
            row.appendChild(mk('Cable only', 'Load the cable and keep the installation you have now', () => {
                let cur;
                try {
                    cur = this._currentStudy();
                } catch (err) {
                    say('The JSON view is not valid JSON: fix it or switch to the form first.', RED);
                    return;
                }
                const next = JSON.parse(JSON.stringify(e.study));
                next.installation = cur.installation;
                if (cur.options) next.options = cur.options;
                this.study = normaliseStudy(next);
                this.view = 'form';
                this._libMsg = { text: `Loaded the cable "${e.name}"; the installation is unchanged.`, colour: '#198754' };
                this._render();
            }));
            row.appendChild(mk('✕', 'Delete from the library', async (b) => {
                if (!confirm(`Delete "${e.name}" from the cable library?`)) return;
                busy(b, '…');
                try {
                    await L.current().remove(e.name);
                    this._libMsg = { text: `Deleted "${e.name}".`, colour: '#198754' };
                    await this._loadLibrary();
                } catch (err) {
                    say(err.message || String(err), RED);
                }
            }, 'color:#c92a2a;'));
            box.appendChild(row);
        });
        panel.appendChild(box);

        const foot = document.createElement('div');
        foot.style.cssText = 'display:flex;gap:6px;align-items:center;margin-top:8px;flex-wrap:wrap;';
        const exp = document.createElement('button');
        exp.type = 'button';
        exp.textContent = 'Export library…';
        exp.disabled = !(list && list.length);
        exp.style.cssText = CSS.btn;
        exp.addEventListener('click', async () => {
            try {
                const blob = new Blob([await L.current().exportText()], { type: 'application/json' });
                const a = document.createElement('a');
                a.href = URL.createObjectURL(blob);
                a.download = 'electrisim-cable-library.json';
                document.body.appendChild(a);
                a.click();
                setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 0);
            } catch (e) {
                say(e.message || String(e), RED);
            }
        });
        const file = document.createElement('input');
        file.type = 'file';
        file.accept = '.json,application/json';
        file.style.display = 'none';
        file.addEventListener('change', async () => {
            const f = file.files && file.files[0];
            if (!f) return;
            try {
                const lib = L.current();
                const text = await f.text();
                let r = await lib.importCables(text);
                if (r.skipped && !r.full && confirm(`${r.skipped} cable(s) in the file have names already in the library. Replace them?`)) {
                    const key = (n) => String(n).trim().toLowerCase();
                    const again = L.parse(text).filter((e) => e && r.skippedNames.some((n) => key(n) === key(e.name || '')));
                    await lib.importCables(again, { replace: true });
                    r = { ...r, replaced: r.skipped, skipped: 0 };
                }
                const parts = [`${r.added} added`];
                if (r.replaced) parts.push(`${r.replaced} replaced`);
                if (r.skipped) parts.push(`${r.skipped} kept as they were`);
                if (r.invalid) parts.push(`${r.invalid} not readable`);
                this._libMsg = { text: `Imported ${f.name}: ${parts.join(', ')}.${r.full ? ' The library is full.' : ''}`, colour: '#198754' };
                await this._loadLibrary();
            } catch (e) {
                say(e.message || String(e), RED);
            }
        });
        const imp = document.createElement('button');
        imp.type = 'button';
        imp.textContent = 'Import…';
        imp.style.cssText = CSS.btn;
        imp.addEventListener('click', () => file.click());
        foot.appendChild(exp);
        foot.appendChild(imp);
        foot.appendChild(file);
        if (this._libMsg) {
            const m = document.createElement('span');
            m.className = 'cable-library-message';
            m.style.cssText = `color:${this._libMsg.colour};margin-left:6px;`;
            m.textContent = this._libMsg.text;
            foot.appendChild(m);
        }
        panel.appendChild(foot);
        return panel;
    }

    _switch(view) {
        if (view === this.view) return;
        if (this.view === 'json' && this._jsonArea) {
            try {
                this.study = normaliseStudy(JSON.parse(this._jsonArea.value));
            } catch (e) {
                alert('The model is not valid JSON, so the form cannot show it.\n\n' + e.message);
                return;
            }
        }
        this.view = view;
        this._render();
    }

    /** One input bound to obj[path]; structural inputs re-render the form, others refresh the drawing. */
    _field(f, obj, path, structural) {
        const wrap = document.createElement('div');
        const kind = f.kind || 'number';
        const label = document.createElement('label');
        label.style.cssText = CSS.label;
        label.textContent = f.label + (f.unit ? ` [${f.unit}]` : '');
        if (kind === 'bool') {
            const cb = document.createElement('input');
            cb.type = 'checkbox';
            const cur = getPath(obj, path);
            cb.checked = cur === undefined ? !!f.fallback : (cur === true || cur === 'true');
            cb.addEventListener('change', () => {
                setPath(obj, path, cb.checked);
                this._changed(structural);
            });
            label.style.cssText = 'display:flex;gap:6px;align-items:center;font-size:12px;color:#212529;margin-top:14px;';
            label.prepend(cb);
            wrap.appendChild(label);
            return wrap;
        }
        wrap.appendChild(label);
        if (kind === 'duct') {
            const sel = document.createElement('select');
            sel.style.cssText = CSS.input;
            sel.add(new Option('as entered below', ''));
            Object.entries(DUCT_PRESETS).forEach(([k, p]) => sel.add(new Option(p.label, k)));
            const ins = obj.installation || {};
            const match = Object.entries(DUCT_PRESETS).find(([, p]) => num(ins.U) === p.U && num(ins.V) === p.V && num(ins.Y) === p.Y
                && (num(ins.rho_duct) === p.rho_duct || ins.rho_duct === undefined));
            sel.value = match ? match[0] : '';
            sel.addEventListener('change', () => {
                const p = DUCT_PRESETS[sel.value];
                if (!p) return;
                ['U', 'V', 'Y', 'rho_duct'].forEach((k) => setPath(obj, `installation.${k}`, p[k]));
                this._changed(true);
            });
            wrap.appendChild(sel);
            return wrap;
        }
        let input;
        const cur = getPath(obj, path);
        if (kind === 'select') {
            input = document.createElement('select');
            f.options.forEach(([v, l]) => input.add(new Option(l, v)));
            const v = cur === undefined || cur === null ? (f.fallback ?? '') : String(cur);
            if (![...input.options].some((o) => o.value === v)) input.add(new Option(v, v));
            input.value = v;
            input.addEventListener('change', () => {
                let val = input.value;
                if (val === '' && !f.fallback) val = undefined;
                else if (f.number) val = Number(val);
                else if (val === 'true' || val === 'false') val = val === 'true';
                setPath(obj, path, val);
                if (path === 'cable.cores' && obj.installation) {
                    // a three-core cable is rated as one cable; single-core cables default to a trefoil circuit
                    if (val === 3) obj.installation.formation = 'single';
                    else if (obj.installation.formation === 'single') obj.installation.formation = 'trefoil';
                }
                this._changed(true);
            });
        } else {
            input = document.createElement('input');
            input.type = kind === 'text' ? 'text' : 'number';
            if (kind !== 'text') input.step = 'any';
            const scale = f.scale || 1;
            if (cur !== undefined && cur !== null) {
                input.value = kind === 'text' ? String(cur) : String(Number((Number(cur) * scale).toPrecision(10)));
            }
            if (f.hint) input.placeholder = f.hint;
            input.addEventListener('input', () => {
                const raw = input.value.trim();
                let val;
                if (raw === '') val = undefined;
                else if (kind === 'text') val = raw;
                else {
                    const x = Number(raw);
                    if (!Number.isFinite(x)) return;
                    val = x / scale;
                }
                setPath(obj, path, val);
                this._changed(structural && /installation\.(touching|circuits|duct_filling)|cable\.cores/.test(path) ? 'soft' : false);
            });
            if (structural && /installation\.circuits|cable\.cores/.test(path)) {
                input.addEventListener('change', () => this._render());
            }
        }
        input.style.cssText = CSS.input;
        wrap.appendChild(input);
        return wrap;
    }

    _changed(rerender) {
        if (rerender === true) {
            const y = this.element.closest('[style*="overflow"]')?.scrollTop;
            this._render();
            const sc = this.element.closest('[style*="overflow"]');
            if (sc && y !== undefined) sc.scrollTop = y;
        } else {
            this._updatePreview();
        }
    }

    _layersInto(fields, beforeGrid) {
        const h = document.createElement('div');
        h.style.cssText = CSS.section;
        h.textContent = 'Construction (from the conductor outwards)';
        fields.insertBefore(h, beforeGrid.previousSibling);
        const box = document.createElement('div');
        fields.insertBefore(box, beforeGrid.previousSibling);
        const layers = (this.study.cable = this.study.cable || {}).layers = this.study.cable.layers || [];
        const chain = layerChain(this.study);
        layers.forEach((L, i) => {
            const card = document.createElement('div');
            card.style.cssText = CSS.card;
            const head = document.createElement('div');
            head.style.cssText = 'display:flex;gap:6px;align-items:center;margin-bottom:6px;';
            const no = document.createElement('span');
            no.style.cssText = 'font-weight:600;color:#6c757d;min-width:18px;';
            no.textContent = String(i + 1);
            const t = layerType(L);
            const typeSel = document.createElement('select');
            typeSel.style.cssText = CSS.input + 'width:auto;max-width:260px;';
            ADDABLE.forEach((k) => typeSel.add(new Option(LAYER_TYPES[k].label, k)));
            if (!ADDABLE.includes(t)) typeSel.add(new Option(LAYER_TYPES[t]?.label || t, t));
            typeSel.value = t;
            typeSel.addEventListener('change', () => {
                const row = chain.rows[i];
                const fresh = LAYER_TYPES[typeSel.value].make(row ? row.d_in : 30);
                if (L.name && !Object.values(LAYER_TYPES).some((d) => d.make(30).name === L.name)) fresh.name = L.name;
                if (L.d_out !== undefined && LAYER_TYPES[typeSel.value].fields.some((f) => f.key === 'd_out')) fresh.d_out = L.d_out;
                layers[i] = fresh;
                this._changed(true);
            });
            const name = document.createElement('input');
            name.type = 'text';
            name.value = L.name || '';
            name.placeholder = 'name';
            name.style.cssText = CSS.input + 'flex:1;min-width:80px;';
            name.addEventListener('input', () => {
                if (name.value.trim()) L.name = name.value;
                else delete L.name;
                this._updatePreview();
            });
            const dia = document.createElement('span');
            dia.style.cssText = 'color:#6c757d;white-space:nowrap;';
            const row = chain.rows[i];
            dia.textContent = row ? `${round(row.d_in)} → ${round(row.d_out)} mm` : '';
            const mk = (text, title, fn, disabled) => {
                const b = document.createElement('button');
                b.type = 'button';
                b.textContent = text;
                b.title = title;
                b.disabled = !!disabled;
                b.style.cssText = CSS.btn + 'padding:2px 6px;';
                b.addEventListener('click', fn);
                return b;
            };
            head.appendChild(no);
            head.appendChild(typeSel);
            head.appendChild(name);
            head.appendChild(dia);
            head.appendChild(mk('↑', 'Move inwards', () => { [layers[i - 1], layers[i]] = [layers[i], layers[i - 1]]; this._changed(true); }, i === 0));
            head.appendChild(mk('↓', 'Move outwards', () => { [layers[i + 1], layers[i]] = [layers[i], layers[i + 1]]; this._changed(true); }, i === layers.length - 1));
            head.appendChild(mk('+', 'Insert a layer above this one', () => {
                layers.splice(i + 1, 0, LAYER_TYPES.thermal.make(row ? row.d_out : 30));
                this._changed(true);
            }));
            head.appendChild(mk('✕', 'Remove the layer', () => { layers.splice(i, 1); this._changed(true); }));
            card.appendChild(head);
            const grid = document.createElement('div');
            grid.style.cssText = CSS.grid;
            (LAYER_TYPES[t]?.fields || []).forEach((f) => {
                if (f.show && !f.show(L)) return;
                grid.appendChild(this._field(f, L, f.key, f.kind === 'select'));
            });
            card.appendChild(grid);
            box.appendChild(card);
        });
        const add = document.createElement('div');
        add.style.cssText = 'display:flex;gap:6px;align-items:center;margin:4px 0 6px;';
        const sel = document.createElement('select');
        sel.style.cssText = CSS.input + 'width:auto;';
        ADDABLE.forEach((k) => sel.add(new Option(LAYER_TYPES[k].label, k)));
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = 'Add layer outside';
        btn.style.cssText = CSS.btn;
        btn.addEventListener('click', () => {
            layers.push(LAYER_TYPES[sel.value].make(chain.De || 30));
            this._changed(true);
        });
        add.appendChild(sel);
        add.appendChild(btn);
        box.appendChild(add);
    }

    _keptNote(fields) {
        const ins = this.study.installation || {};
        const kept = ['backfill', 'duct_bank', 'positions_mm', 't4_self', 't4_method', 'air_arrangement', 'trough_perimeter_m']
            .filter((k) => k in ins);
        const cab = this.study.cable || {};
        ['t1_factor', 't3_factor'].forEach((k) => { if (k in cab) kept.push(k); });
        if (!kept.length) return;
        const p = document.createElement('div');
        p.style.cssText = 'margin-top:8px;color:#6c757d;';
        p.textContent = `Also in the model and kept as they are (change them in the JSON view): ${kept.join(', ')}.`;
        fields.appendChild(p);
    }

    _updatePreview() {
        if (!this._preview) return;
        const chain = layerChain(this.study);
        const name = this.study.cable?.name || '';
        let html = crossSectionSvg(this.study, 200);
        html += `<div style="color:#495057;margin-top:4px;">${esc(name)}</div>`;
        html += `<div style="color:#495057;">Outer diameter ${round(chain.De)} mm</div>`;
        if (chain.warnings.length) {
            html += `<div style="text-align:left;margin-top:8px;padding:6px 8px;background:#fff3cd;border:1px solid #ffe69c;border-radius:4px;color:#664d03;">${chain.warnings.map(esc).join('<br>')}</div>`;
        }
        this._preview.innerHTML = html;
    }
}

globalThis.CableConstructionEditor = CableConstructionEditor;
