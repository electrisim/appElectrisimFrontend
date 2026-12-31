/**
 * Onshore substation of the Offshore Wind Farm Design: where the layout stands on the plot. Site axes: x to the east, y to the north, metres from an origin;
 * the layout is turned by an angle (degrees, counterclockwise, 0: its u axis points east). No DOM access; scripts/owf-onshore-station.test.js.
 */
const RAD = Math.PI / 180;

/** Metres of a degree of latitude and of longitude (WGS 84). */
export function degreeLengths(lat) {
    const f = lat * RAD;
    return [111132.95 - 559.85 * Math.cos(2 * f) + 1.18 * Math.cos(4 * f), 111412.88 * Math.cos(f) - 93.5 * Math.cos(3 * f) + 0.12 * Math.cos(5 * f)];
}
export function toSite([lat, lng], origin) {
    const [a, b] = degreeLengths(origin[0]);
    return [(lng - origin[1]) * b, (lat - origin[0]) * a];
}
export function toLatLng([x, y], origin) {
    const [a, b] = degreeLengths(origin[0]);
    return [origin[0] + y / a, origin[1] + x / b];
}

/** From the axes of the layout to those of the site, and back. pose: { x, y, angle } of the middle of the layout. */
export function onSite([u, v], pose) {
    const [c, s] = [Math.cos(pose.angle * RAD), Math.sin(pose.angle * RAD)];
    return [pose.x + c * u - s * v, pose.y + s * u + c * v];
}
export function inLayout([x, y], pose) {
    const [c, s] = [Math.cos(pose.angle * RAD), Math.sin(pose.angle * RAD)];
    return [c * (x - pose.x) + s * (y - pose.y), -s * (x - pose.x) + c * (y - pose.y)];
}

export function insideRing([x, y], ring) {
    let on = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        if ((ring[i][1] > y) !== (ring[j][1] > y) && x < (ring[j][0] - ring[i][0]) * (y - ring[i][1]) / (ring[j][1] - ring[i][1]) + ring[i][0]) on = !on;
    }
    return on;
}

/** Does the line from p to q run through the rectangle [l, b, r, t]? */
export function crosses(p, q, [l, b, r, t]) {
    let [from, to] = [0, 1];
    const [dx, dy] = [q[0] - p[0], q[1] - p[1]];
    for (const [d, a, lo, hi] of [[dx, p[0], l, r], [dy, p[1], b, t]]) {
        if (Math.abs(d) < 1e-12) { if (a <= lo || a >= hi) return false; continue; }
        const [x, y] = [(lo - a) / d, (hi - a) / d];
        from = Math.max(from, Math.min(x, y));
        to = Math.min(to, Math.max(x, y));
        if (from >= to) return false;
    }
    return true;
}

/** Do two lines cross? */
const crosses2 = (a, b, c, d) => { const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])); return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b); };
const corners = ([l, b, r, t]) => [[l, b], [r, b], [r, t], [l, t]];
const rectInside = (rect, ring) => insideRing([(rect[0] + rect[2]) / 2, (rect[1] + rect[3]) / 2], ring) && !ring.some((p, i) => crosses(p, ring[(i + 1) % ring.length], rect));

/** Part of a rectangle of the layout that lies outside of the plot, 0 to 1. */
export function shareOutside(rect, pose, ring, n = 24) {
    if (!ring) return 0;
    const own = ring.map((p) => inLayout(p, pose));
    if (rectInside(rect, own)) return 0;
    let out = 0;
    for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) if (!insideRing([rect[0] + (rect[2] - rect[0]) * (i + 0.5) / n, rect[1] + (rect[3] - rect[1]) * (j + 0.5) / n], own)) out++;
    }
    return Math.max(out / (n * n), 1e-4);
}

const closed = (ring) => (ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1] ? ring.slice(0, -1) : ring);

/**
 * The best place for a fence of w x h metres on a plot. ring: its outline; setback: from the fence to the border; toward: { down, up } directions [x, y] the lower and the
 * upper side of the layout should face (the export cables come from below); near: the place the user chose; houses: [x, y] to stay away from;
 * avoid: lines with a lane that must stay free, and closed zones: [{ pts, half, closed }].
 * Returns { x, y, angle, fits, clear, outside }; clear: nothing of `avoid` is touched.
 */
export function fitOnPlot(outline, size, options = {}) {
    if (options.avoid?.length) {
        const found = search(outline, size, options);
        if (found.fits) return { ...found, clear: true };
        return { ...search(outline, size, { ...options, avoid: [] }), clear: false };
    }
    return { ...search(outline, size, options), clear: true };
}

/** Is a rectangle of the layout touched by the lane of a line, or by a zone? */
export function touches(rect, { pts, half = 0, closed: zone = false }) {
    const wide = [rect[0] - half, rect[1] - half, rect[2] + half, rect[3] + half];
    const n = zone ? pts.length : pts.length - 1;
    for (let i = 0; i < n; i++) if (crosses(pts[i], pts[(i + 1) % pts.length], wide)) return true;
    return zone && insideRing([(rect[0] + rect[2]) / 2, (rect[1] + rect[3]) / 2], pts);
}

function search(outline, [w, h], { setback = 0, toward = {}, near = [0, 0], houses = [], angles = null, avoid = [] }) {
    const ring = closed(outline);
    const [W, H] = [w + 2 * setback, h + 2 * setback];
    const sides = avoid.flatMap((o) => o.pts.slice(1).map((q, i) => [Math.hypot(q[0] - o.pts[i][0], q[1] - o.pts[i][1]), Math.atan2(q[1] - o.pts[i][1], q[0] - o.pts[i][0]) / RAD, o.pts[i], q])).filter(([l, , p, q]) => l > 40 && ring.some((e, i) => crosses2(p, q, e, ring[(i + 1) % ring.length])));
    const edges = ring.map((p, i) => { const q = ring[(i + 1) % ring.length]; return [Math.hypot(q[0] - p[0], q[1] - p[1]), Math.atan2(q[1] - p[1], q[0] - p[0]) / RAD]; });
    const long = Math.max(...edges.map((e) => e[0]));
    const wanted = angles || [...edges.filter((e) => e[0] > 0.15 * long).map((e) => e[1]), ...sides.map((e) => e[1]), 0, 15, 30, 45, 60, 75];
    const base = [...new Set(wanted.map((a) => Math.round((((a % 90) + 90) % 90) * 4) / 4))];
    const norm = (d) => { const l = Math.hypot(...d); return l ? [d[0] / l, d[1] / l] : null; };
    const [down, up] = [toward.down && norm(toward.down), toward.up && norm(toward.up)];
    let best = null;
    let least = null;
    for (const a of base) {
        const turned = ring.map((p) => inLayout(p, { x: 0, y: 0, angle: a }));
        const blocked = avoid.map((o) => ({ ...o, pts: o.pts.map((p) => inLayout(p, { x: 0, y: 0, angle: a })) }));
        const [xs, ys] = [0, 1].map((k) => turned.map((p) => p[k]));
        const [x0, y0, x1, y1] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
        for (const flat of [true, false]) {
            const [rw, rh] = flat ? [W, H] : [H, W];
            const [w2, h2] = flat ? [w, h] : [h, w];
            // which way up: two of the four quarter turns have this shape
            const turns = flat ? [0, 180] : [90, 270];
            const facing = turns.map((q) => {
                const t = (a + q) * RAD;
                const v = [-Math.sin(t), Math.cos(t)];
                return [q, 25 * ((down ? 1 + v[0] * down[0] + v[1] * down[1] : 0) + (up ? 1 - v[0] * up[0] - v[1] * up[1] : 0))];
            }).sort((p, q) => p[1] - q[1])[0];
            const step = Math.max(3, Math.min(x1 - x0, y1 - y0) / 45);
            const cost = (x, y, limit = Infinity) => {
                const [sx, sy] = onSite([x, y], { x: 0, y: 0, angle: a });
                const c = facing[1] + 0.35 * Math.hypot(sx - near[0], sy - near[1]);
                return c - 48 >= limit ? c - 48 : c - 0.12 * Math.min(400, ...houses.map((p) => Math.hypot(p[0] - sx, p[1] - sy)));        // 48: no house nearer than 400 m
            };
            let found = false;
            for (let x = x0 + rw / 2; x <= x1 - rw / 2 + 0.01; x += step) {
                for (let y = y0 + rh / 2; y <= y1 - rh / 2 + 0.01; y += step) {
                    const c = cost(x, y, best?.cost);
                    if (best && c >= best.cost) { found = true; continue; }
                    if (!rectInside([x - rw / 2, y - rh / 2, x + rw / 2, y + rh / 2], turned)) continue;
                    if (blocked.some((o) => touches([x - w2 / 2, y - h2 / 2, x + w2 / 2, y + h2 / 2], o))) continue;
                    found = true;
                    best = { cost: c, at: [x, y], a, q: facing[0] };
                }
            }
            if (!best && !found) {              // the least that lies outside
                const mid = inLayout(near, { x: 0, y: 0, angle: a });
                for (const px of [mid[0], (x0 + x1) / 2, x0 + rw / 2, x1 - rw / 2]) {
                    for (const py of [mid[1], (y0 + y1) / 2, y0 + rh / 2, y1 - rh / 2, y0 + (y1 - y0) / 3, y0 + 2 * (y1 - y0) / 3]) {
                        const rect = [px - rw / 2, py - rh / 2, px + rw / 2, py + rh / 2];
                        let out = 0;
                        for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) if (!insideRing([rect[0] + rw * (i + 0.5) / 12, rect[1] + rh * (j + 0.5) / 12], turned)) out++;
                        const c = out / 144 * 2000 + cost(px, py);
                        if (!least || c < least.cost) least = { cost: c, at: [px, py], a, q: facing[0], out: out / 144 };
                    }
                }
            }
        }
    }
    const take = best || least;
    const [x, y] = onSite(take.at, { x: 0, y: 0, angle: take.a });
    const angle = (((take.a + take.q) % 360) + 540) % 360 - 180;
    return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, angle, fits: !!best, outside: best ? 0 : take.out };
}

/** Area of a ring in square metres. */
export const ringArea = (ring) => Math.abs(ring.reduce((s, [x, y], i) => { const [a, b] = ring[(i + 1) % ring.length]; return s + x * b - a * y; }, 0)) / 2;
export const rectCorners = corners;

// ---- coordinates of the surveyors ----------------------------------------------------------------------------------------------------------------

/** Transverse Mercator projection of WGS 84 (Krueger series): [easting, northing] in metres. */
function transverse(lat, lng, middle, k0, east, north) {
    const f = 1 / 298.257223563;
    const n = f / (2 - f);
    const A = 6378137 / (1 + n) * (1 + n * n / 4 + n ** 4 / 64);
    const a = [n / 2 - 2 * n * n / 3 + 5 * n ** 3 / 16, 13 * n * n / 48 - 3 * n ** 3 / 5, 61 * n ** 3 / 240];
    const [p, l] = [lat * RAD, (lng - middle) * RAD];
    const e = 2 * Math.sqrt(n) / (1 + n);
    const t = Math.sinh(Math.atanh(Math.sin(p)) - e * Math.atanh(e * Math.sin(p)));
    const [x, y] = [Math.atan2(t, Math.cos(l)), Math.atanh(Math.sin(l) / Math.sqrt(1 + t * t))];
    const E = y + a.reduce((s, c, j) => s + c * Math.cos(2 * (j + 1) * x) * Math.sinh(2 * (j + 1) * y), 0);
    const N = x + a.reduce((s, c, j) => s + c * Math.sin(2 * (j + 1) * x) * Math.cosh(2 * (j + 1) * y), 0);
    return [east + k0 * A * E, north + k0 * A * N];
}

/** The coordinate system for drawings of a place: PUWG 1992 in Poland, UTM elsewhere. of(lat, lng) gives [easting, northing] in metres. */
export function surveyGrid(lat, lng, poland = false) {
    if (poland) return { name: 'PUWG 1992 (EPSG:2180)', epsg: 2180, of: (a, b) => transverse(a, b, 19, 0.9993, 500000, -5300000) };
    const zone = Math.min(60, Math.floor((lng + 180) / 6) + 1);
    return { name: `UTM zone ${zone}${lat < 0 ? 'S' : 'N'} (EPSG:${lat < 0 ? 327 : 326}${String(zone).padStart(2, '0')})`, epsg: (lat < 0 ? 32700 : 32600) + zone, of: (a, b) => transverse(a, b, zone * 6 - 183, 0.9996, 500000, lat < 0 ? 10000000 : 0) };
}
