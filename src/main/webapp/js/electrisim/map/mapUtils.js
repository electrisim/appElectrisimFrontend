/**
 * Map utilities: distances, turbine placement in an area, and reading coordinate lists.
 * No DOM access; checked by scripts/map-array-cables.test.js.
 */

const WGS84_A = 6378137;
const WGS84_F = 1 / 298.257223563;
const RAD = Math.PI / 180;

/**
 * Distance between two points on the WGS84 ellipsoid (Vincenty), in km. A sphere is up to 0.5 % off.
 */
export function distanceKm(lat1, lng1, lat2, lng2) {
    if (lat1 === lat2 && lng1 === lng2) return 0;
    const b = WGS84_A * (1 - WGS84_F);
    const f = WGS84_F;
    const L = (lng2 - lng1) * RAD;
    const U1 = Math.atan((1 - f) * Math.tan(lat1 * RAD));
    const U2 = Math.atan((1 - f) * Math.tan(lat2 * RAD));
    const [s1, c1, s2, c2] = [Math.sin(U1), Math.cos(U1), Math.sin(U2), Math.cos(U2)];
    let lam = L;
    for (let i = 0; i < 60; i++) {
        const sl = Math.sin(lam);
        const cl = Math.cos(lam);
        const sinSig = Math.hypot(c2 * sl, c1 * s2 - s1 * c2 * cl);
        if (sinSig === 0) return 0;
        const cosSig = s1 * s2 + c1 * c2 * cl;
        const sig = Math.atan2(sinSig, cosSig);
        const sinA = c1 * c2 * sl / sinSig;
        const cos2A = 1 - sinA * sinA;
        const cosM = cos2A ? cosSig - 2 * s1 * s2 / cos2A : 0;
        const C = f / 16 * cos2A * (4 + f * (4 - 3 * cos2A));
        const next = L + (1 - C) * f * sinA * (sig + C * sinSig * (cosM + C * cosSig * (2 * cosM * cosM - 1)));
        if (Math.abs(next - lam) < 1e-12) {
            const u2 = cos2A * (WGS84_A * WGS84_A - b * b) / (b * b);
            const A = 1 + u2 / 16384 * (4096 + u2 * (-768 + u2 * (320 - 175 * u2)));
            const B = u2 / 1024 * (256 + u2 * (-128 + u2 * (74 - 47 * u2)));
            const dSig = B * sinSig * (cosM + B / 4 * (cosSig * (2 * cosM * cosM - 1) -
                B / 6 * cosM * (4 * sinSig * sinSig - 3) * (4 * cosM * cosM - 3)));
            return b * A * (sig - dSig) / 1000;
        }
        lam = next;
    }
    // no convergence for almost opposite points of the globe
    const h = Math.sin((lat2 - lat1) * RAD / 2) ** 2 +
        Math.cos(lat1 * RAD) * Math.cos(lat2 * RAD) * Math.sin(L / 2) ** 2;
    return 2 * 6371.0088 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Total length of a polyline of [lat, lng] points, in km. */
export function polylineLengthKm(coords) {
    if (!coords || coords.length < 2) return 0;
    let total = 0;
    for (let i = 0; i < coords.length - 1; i++) {
        total += distanceKm(coords[i][0], coords[i][1], coords[i + 1][0], coords[i + 1][1]);
    }
    return total;
}

/** Ray-casting point-in-polygon test; polygon is an array of [lat, lng]. */
export function pointInPolygon(lat, lng, polygon) {
    if (!polygon || polygon.length < 3) return false;
    let inside = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
        const [latI, lngI] = polygon[i];
        const [latJ, lngJ] = polygon[j];
        if (((latI > lat) !== (latJ > lat)) && (lng < (lngJ - lngI) * (lat - latI) / (latJ - latI) + lngI)) {
            inside = !inside;
        }
    }
    return inside;
}

/** Whether a point is in a polygon of [lat, lng] or closer than marginKm to its edge (flat, around the point). */
export function nearPolygon(lat, lng, polygon, marginKm) {
    if (!polygon || polygon.length < 3) return false;
    if (pointInPolygon(lat, lng, polygon)) return true;
    const kx = 111.32 * Math.cos(lat * RAD);
    const p = polygon.map(([a, b]) => [(b - lng) * kx, (a - lat) * 111.2]);
    return p.some(([x, y], i) => {
        const [x2, y2] = p[(i + 1) % p.length];
        const [dx, dy] = [x2 - x, y2 - y];
        const t = Math.max(0, Math.min(1, -(x * dx + y * dy) / (dx * dx + dy * dy || 1)));
        return Math.hypot(x + t * dx, y + t * dy) < marginKm;
    });
}

/** Area of a polygon of [lat, lng] in km² (flat, around its middle). */
export function polygonAreaKm2(polygon) {
    if (!polygon || polygon.length < 3) return 0;
    const lat0 = polygon.reduce((s, p) => s + p[0], 0) / polygon.length;
    const kx = 111.32 * Math.cos(lat0 * RAD);
    const ky = 111.2;
    let sum = 0;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
        sum += (polygon[j][1] * kx) * (polygon[i][0] * ky) - (polygon[i][1] * kx) * (polygon[j][0] * ky);
    }
    return Math.abs(sum) / 2;
}

/**
 * Turbine positions on a regular grid in an area.
 * The grid is as wide as the number of turbines allows, so they fill the whole area, and never
 * closer than minDistKm.
 * @param {Array<[number, number]>} polygon area, [lat, lng]
 * @param {number} count wanted number of turbines
 * @param {number} minDistKm smallest distance between two turbines
 * @param {{ angleDeg?: number, staggered?: boolean, avoid?: function }} options rows turned by angleDeg
 *   (clockwise from east); every second row shifted by half a step; avoid(lat, lng) is true where no
 *   turbine may stand
 * @returns {Array<{lat: number, lng: number}>} up to count positions, row by row
 */
export function placeTurbinesInPolygon(polygon, count, minDistKm, options = {}) {
    if (!polygon || polygon.length < 3 || !(count >= 1) || !(minDistKm > 0)) return [];
    const lat0 = polygon.reduce((s, p) => s + p[0], 0) / polygon.length;
    const lng0 = polygon.reduce((s, p) => s + p[1], 0) / polygon.length;
    const ky = distanceKm(lat0 - 0.005, lng0, lat0 + 0.005, lng0) * 100;
    const kx = distanceKm(lat0, lng0 - 0.005, lat0, lng0 + 0.005) * 100;
    const a = (options.angleDeg || 0) * RAD;
    const [ca, sa] = [Math.cos(a), Math.sin(a)];
    const avoid = options.avoid || (() => false);
    // u runs along the rows, v across them
    const uv = polygon.map(([lat, lng]) => {
        const x = (lng - lng0) * kx;
        const y = (lat - lat0) * ky;
        return [x * ca - y * sa, x * sa + y * ca];
    });
    const [us, vs] = [uv.map((p) => p[0]), uv.map((p) => p[1])];
    const [u0, u1, v0, v1] = [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)];
    const toLatLng = (u, v) => ({ lat: lat0 + (-u * sa + v * ca) / ky, lng: lng0 + (u * ca + v * sa) / kx });
    const rowRatio = options.staggered ? Math.sqrt(3) / 2 : 1;      // equal distances in a staggered grid

    const grid = (step, fu, fv) => {
        const rows = [];
        const dv = step * rowRatio;
        let r = 0;
        for (let v = v0 + fv * dv; v <= v1; v += dv, r++) {
            const row = [];
            const shift = options.staggered && r % 2 ? 0.5 : 0;
            for (let u = u0 + (fu + shift - 1) * step; u <= u1; u += step) {
                const p = toLatLng(u, v);
                if (pointInPolygon(p.lat, p.lng, polygon) && !avoid(p.lat, p.lng)) row.push({ ...p, u, v });
            }
            if (row.length) rows.push(row);
        }
        return rows;
    };
    const best = (step) => {
        let found = null;
        for (const fu of [0.5, 0.25, 0.75, 0.05]) {
            for (const fv of [0.5, 0.25, 0.75, 0.05]) {
                const rows = grid(step, fu, fv);
                const n = rows.reduce((s, row) => s + row.length, 0);
                if (!found || Math.min(n, count) > Math.min(found.n, count) ||
                    (n >= count && found.n >= count && n < found.n)) found = { n, rows };
                if (n === count) return found;
            }
        }
        return found;
    };
    const areaStep = Math.sqrt(Math.max(1e-6, (u1 - u0) * (v1 - v0)) / count);
    // a little above the limit, so that rounding never brings two turbines closer than it
    let low = Math.max(minDistKm * 1.0005, areaStep / 8);
    let result = best(low);
    if (result.n > count) {
        let high = Math.max(low, areaStep * 3);
        for (let i = 0; i < 14; i++) {
            const mid = (low + high) / 2;
            const trial = best(mid);
            if (trial.n >= count) {
                low = mid;
                result = trial;
                if (trial.n === count) { high = Math.min(high, mid * 1.02); }
            } else high = mid;
        }
    }
    let points = result.rows.flat();
    if (points.length > count) {
        const [mu, mv] = [(u0 + u1) / 2, (v0 + v1) / 2];
        const keep = new Set([...points].sort((p, q) =>
            Math.hypot(p.u - mu, p.v - mv) - Math.hypot(q.u - mu, q.v - mv)).slice(0, count));
        points = points.filter((p) => keep.has(p));
    }
    return points.map(({ lat, lng }) => ({ lat, lng }));
}

/** UTM (WGS84 / ETRS89) to latitude and longitude. */
export function utmToLatLng(zone, south, easting, northing) {
    const n = WGS84_F / (2 - WGS84_F);
    const A = WGS84_A / (1 + n) * (1 + n ** 2 / 4 + n ** 4 / 64);
    const beta = [n / 2 - 2 * n ** 2 / 3 + 37 * n ** 3 / 96, n ** 2 / 48 + n ** 3 / 15, 17 * n ** 3 / 480];
    const delta = [2 * n - 2 * n ** 2 / 3 - 2 * n ** 3, 7 * n ** 2 / 3 - 8 * n ** 3 / 5, 56 * n ** 3 / 15];
    const xi = (northing - (south ? 1e7 : 0)) / (0.9996 * A);
    const eta = (easting - 500000) / (0.9996 * A);
    let xip = xi;
    let etap = eta;
    beta.forEach((b, i) => {
        const j = 2 * (i + 1);
        xip -= b * Math.sin(j * xi) * Math.cosh(j * eta);
        etap -= b * Math.cos(j * xi) * Math.sinh(j * eta);
    });
    const chi = Math.asin(Math.sin(xip) / Math.cosh(etap));
    const phi = delta.reduce((s, d, i) => s + d * Math.sin(2 * (i + 1) * chi), chi);
    return {
        lat: phi / RAD,
        lng: zone * 6 - 183 + Math.atan2(Math.sinh(etap), Math.cos(xip)) / RAD
    };
}

const COLUMN_NAMES = {
    name: ['name', 'id', 'turbine', 'wtg', 'label', 'no', 'nr'],
    lat: ['lat', 'latitude'],
    lng: ['lon', 'lng', 'long', 'longitude'],
    x: ['easting', 'east', 'x', 'e'],
    y: ['northing', 'north', 'y', 'n'],
    mw: ['mw', 'p_mw', 'rating', 'power', 'rating_mw', 'power_mw'],
    type: ['type', 'element']
};

/**
 * Positions from pasted text or a CSV file: latitude/longitude in degrees, or UTM easting/northing in
 * metres. Columns by their header, or without one in the order [name,] latitude, longitude [, MW] or
 * [name,] easting, northing [, MW].
 * @param {string} text
 * @param {{ utmZone?: number, south?: boolean }} options zone for easting/northing
 * @returns {{ points: Array<{name, lat, lng, p_mw, type}>, errors: string[], utm: boolean }}
 */
export function parseCoordinateText(text, options = {}) {
    const lines = String(text || '').split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
    const errors = [];
    if (!lines.length) return { points: [], errors: ['There are no positions in the text.'], utm: false };
    const separator = lines[0].includes('\t') ? '\t' : lines[0].includes(';') ? ';' : lines[0].includes(',') ? ',' : /\s+/;
    const split = (line) => line.split(separator).map((c) => c.trim().replace(/^"(.*)"$/, '$1').trim());
    const number = (s) => {
        const t = separator === ',' ? s : String(s).replace(',', '.');
        return /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(t) ? Number(t) : NaN;
    };
    const columnOf = (h) => {
        const key = h.toLowerCase().replace(/[([].*$/, '').trim().replace(/\s+/g, '_');
        return Object.keys(COLUMN_NAMES).find((k) => COLUMN_NAMES[k].includes(key)) || null;
    };
    const first = split(lines[0]);
    const header = first.map(columnOf);
    const hasHeader = first.every((c) => Number.isNaN(number(c))) && (
        (header.includes('lat') && header.includes('lng')) || (header.includes('x') && header.includes('y')));
    let cols = null;
    if (hasHeader) {
        cols = {};
        header.forEach((k, i) => { if (k && !(k in cols)) cols[k] = i; });
    } else if (first.every((c) => Number.isNaN(number(c))) && lines.length > 1) {
        return {
            points: [], utm: false,
            errors: ['The header needs the columns "lat" and "lon", or "easting" and "northing".']
        };
    }
    const points = [];
    let utm = !!(cols && 'x' in cols && !('lat' in cols));
    lines.slice(hasHeader ? 1 : 0).forEach((line, i) => {
        const cells = split(line);
        const at = i + (hasHeader ? 2 : 1);
        let row;
        if (cols) {
            const get = (k) => (k in cols ? cells[cols[k]] : undefined);
            row = { name: get('name'), a: number(get(utm ? 'x' : 'lat') ?? ''), b: number(get(utm ? 'y' : 'lng') ?? ''),
                mw: get('mw'), type: get('type') };
        } else {
            // the first column is a name when it is text, or when two more numbers of a position follow a whole number
            const values = cells.map(number);
            const named = Number.isNaN(values[0]) ||
                (cells.length >= 3 && Number.isInteger(values[0]) && !/[.,]/.test(cells[0]) && !Number.isNaN(values[2]) &&
                    (Math.abs(values[1]) > 180) === (Math.abs(values[2]) > 180) &&
                    (Math.abs(values[2]) > 180 || !Number.isInteger(values[1]) || !Number.isInteger(values[2])));
            const o = named ? 1 : 0;
            row = { name: named ? cells[0] : undefined, a: values[o], b: values[o + 1], mw: cells[o + 2] };
        }
        if (Number.isNaN(row.a) || Number.isNaN(row.b) || row.a === undefined || row.b === undefined) {
            errors.push(`Line ${at}: no position found in "${line.slice(0, 60)}".`);
            return;
        }
        const isUtm = cols ? utm : Math.abs(row.a) > 180 || Math.abs(row.b) > 180;
        let position;
        if (isUtm) {
            utm = true;
            if (!(options.utmZone >= 1 && options.utmZone <= 60)) return;
            if (row.a < 100000 || row.a > 1000000 || row.b < 0 || row.b > 1e7) {
                errors.push(`Line ${at}: easting ${row.a} / northing ${row.b} is not a UTM position in metres.`);
                return;
            }
            position = utmToLatLng(options.utmZone, options.south, row.a, row.b);
        } else {
            position = { lat: row.a, lng: row.b };
        }
        if (Math.abs(position.lat) > 84 || Math.abs(position.lng) > 180) {
            errors.push(`Line ${at}: latitude ${row.a} / longitude ${row.b} is out of range.`);
            return;
        }
        const mw = row.mw === undefined || row.mw === '' ? null : number(row.mw);
        points.push({ name: row.name || null, ...position, p_mw: mw > 0 ? mw : null, type: row.type || null });
    });
    if (utm && !(options.utmZone >= 1 && options.utmZone <= 60)) {
        errors.push('These are easting and northing values: enter the UTM zone (1 to 60).');
    }
    return { points, errors, utm };
}

/**
 * Generate a unique ID for map elements.
 * @param {string} prefix
 * @param {Set<string>|Iterable<string>} existingIds
 */
export function generateMapId(prefix, existingIds = new Set()) {
    const ids = existingIds instanceof Set ? existingIds : new Set(existingIds);
    let n = 1;
    while (ids.has(`${prefix}_${n}`)) n++;
    return `${prefix}_${n}`;
}

/** The next free name such as WT07 after the names in use. */
export function nextName(prefix, usedNames, digits = 2) {
    const used = usedNames instanceof Set ? usedNames : new Set(usedNames);
    let n = 1;
    while (used.has(prefix + String(n).padStart(digits, '0'))) n++;
    return prefix + String(n).padStart(digits, '0');
}

/** Marks for which line something was found (plots, drillings): it no longer holds when the line is moved. */
export const lineKey = (coords) => coords.map((p) => p.map((v) => v.toFixed(5)).join()).join(';');
