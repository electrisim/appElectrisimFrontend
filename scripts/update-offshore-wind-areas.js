#!/usr/bin/env node
/**
 * Downloads the public offshore wind farm areas offered in the map windows and writes them, simplified, to
 * src/main/webapp/js/electrisim/owfDesign/publicAreasData.js. Run it when the sources publish new data (EMODnet once a year):
 *   node scripts/update-offshore-wind-areas.js && npm run stamp-modules
 *
 * Sources
 *   Europe: EMODnet Human Activities, "Wind Farms" (CETMAR), licence CC BY 4.0
 *   USA:    BOEM, "Offshore Wind Lease Outlines", work of the US Government, public domain
 */
const fs = require('fs');
const path = require('path');

const OUT = path.join(__dirname, '../src/main/webapp/js/electrisim/owfDesign/publicAreasData.js');
const EMODNET = 'https://ows.emodnet-humanactivities.eu/wfs?service=WFS&version=1.1.0&request=GetFeature&typeName=emodnet:windfarmspoly&outputFormat=application/json&srsName=EPSG:4326';
const BOEM = 'https://services7.arcgis.com/G5Ma95RzqJRPKsWL/arcgis/rest/services/Wind_Lease_Boundaries__BOEM_/FeatureServer/8/query?where=1%3D1&outFields=*&outSR=4326&f=geojson';
const SCALE = 1e4;          // coordinates are kept to 0.0001 degrees, about 10 m
const MAX_CORNERS = 120;    // per outline; the design accepts 400

const text = (v) => (v == null || /^\s*(<null>)?\s*$/i.test(v) ? '' : String(v).replace(/\s+/g, ' ').trim());
const number = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : null);

/** Area of a ring of [lng, lat] in km². */
function areaKm2(ring) {
    const kx = 111.32 * Math.cos(ring.reduce((s, p) => s + p[1], 0) / ring.length * Math.PI / 180);
    let sum = 0;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) sum += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
    return Math.abs(sum) / 2 * kx * 111.2;
}

/** Fewer corners, none further than `tolerance` km from the original outline (Douglas-Peucker). */
function thin(ring, tolerance) {
    const kx = 111.32 * Math.cos(ring[0][1] * Math.PI / 180);
    const pts = ring.map((p) => [p[0] * kx, p[1] * 111.2]);
    // a closed ring has no ends: split it at the corner furthest from the first one
    let far = 0;
    pts.forEach((p, i) => { if (Math.hypot(p[0] - pts[0][0], p[1] - pts[0][1]) > Math.hypot(pts[far][0] - pts[0][0], pts[far][1] - pts[0][1])) far = i; });
    const keep = new Set([0, far]);
    const stack = [[0, far], [far, pts.length]];
    while (stack.length) {
        const [a, b] = stack.pop();
        const [p, q] = [pts[a], pts[b % pts.length]];
        const [dx, dy] = [q[0] - p[0], q[1] - p[1]];
        let at = -1;
        let most = tolerance;
        for (let i = a + 1; i < b; i++) {
            const [ux, uy] = [pts[i][0] - p[0], pts[i][1] - p[1]];
            const t = Math.max(0, Math.min(1, (ux * dx + uy * dy) / (dx * dx + dy * dy || 1)));
            const d = Math.hypot(ux - t * dx, uy - t * dy);
            if (d > most) { most = d; at = i; }
        }
        if (at > 0) { keep.add(at); stack.push([a, at], [at, b]); }
    }
    return [...keep].sort((a, b) => a - b).map((i) => ring[i]);
}

/** One ring as whole numbers: first corner, then steps. */
function pack(ring) {
    let last = [0, 0];
    return ring.flatMap(([lng, lat]) => {
        const p = [Math.round(lat * SCALE), Math.round(lng * SCALE)];
        const step = [p[0] - last[0], p[1] - last[1]];
        last = p;
        return step;
    });
}

function shapes(geometry) {
    const polygons = geometry.type === 'MultiPolygon' ? geometry.coordinates : [geometry.coordinates];
    return polygons.map((rings) => rings.map((ring) => {
        const open = ring.slice(0, -1).map((p) => [p[0], p[1]]);
        let tolerance = Math.min(0.03, Math.sqrt(areaKm2(open)) * 0.004);
        let out = thin(open, tolerance);
        while (out.length > MAX_CORNERS) out = thin(open, tolerance *= 1.5);
        return out;
    }).filter((r) => r.length >= 3)).filter((p) => p.length && areaKm2(p[0]) > 0.05);
}

async function get(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    const data = await res.json();
    if (!Array.isArray(data.features) || data.exceededTransferLimit) throw new Error(`Unexpected or incomplete answer from ${url}`);
    return data.features;
}

(async () => {
    const [europe, usa] = await Promise.all([get(EMODNET), get(BOEM)]);
    const areas = [];
    for (const { properties: p, geometry } of europe) {
        if (!geometry || p.status === 'Dismantled') continue;
        areas.push({ source: 0, name: text(p.name) || 'Without a name', country: text(p.country), status: text(p.status), mw: number(p.power_mw), turbines: number(p.n_turbines), note: text(p.type_inst), polygons: shapes(geometry) });
    }
    const leases = new Map();
    for (const { properties: p, geometry } of usa) {
        const wide = p.Shape__Area / 1000 / p.Shape__Length;        // km² per km of outline; cable corridors are narrow
        if (!geometry || p.LEASE_TYPE === 'Easement' || wide < 0.5) continue;
        const lease = text(p.LEASE_NUMBER);
        const project = text(p.PROJECT_NAME_1).replace(/ (Offshore Wind )?Project$/i, '');
        areas.push({ source: 1, name: project ? `${project} (${lease})` : `${lease}, ${text(p.COMPANY)}`, country: 'United States', status: p.LEASE_TYPE === 'Research' ? 'Research lease' : 'Leased', mw: null, turbines: null, note: text(p.STATE), polygons: shapes(geometry) });
        leases.set(lease, true);
    }
    const kept = areas.filter((a) => a.polygons.length).sort((a, b) => a.country.localeCompare(b.country, 'en') || a.name.localeCompare(b.name, 'en', { numeric: true }));
    if (kept.length < 400 || leases.size < 30) throw new Error(`Only ${kept.length} areas; the sources may have changed. Nothing was written.`);

    const rows = kept.map((a) => JSON.stringify([a.name, a.country, a.status, a.mw, a.turbines, a.note, a.source, a.polygons.map((rings) => rings.map(pack))]));
    fs.writeFileSync(OUT, `// Written by scripts/update-offshore-wind-areas.js; do not edit.
// Europe: EMODnet Human Activities, Wind Farms (data originator CETMAR), CC BY 4.0, outlines simplified.
// USA: Bureau of Ocean Energy Management, Offshore Wind Lease Outlines, public domain, outlines simplified.
// Row: name, country, status, MW, turbines, note, source, polygons (rings of whole numbers: first corner, then steps, 1/${SCALE} degree).
export const DOWNLOADED = '${new Date().toISOString().slice(0, 10)}';
export const SCALE = ${SCALE};
export const ROWS = [
${rows.join(',\n')}
];
`);
    const corners = kept.reduce((s, a) => s + a.polygons.flat().reduce((n, r) => n + r.length, 0), 0);
    console.log(`${kept.length} areas, ${corners} corners, ${Math.round(fs.statSync(OUT).size / 1024)} KB`);
})().catch((err) => { console.error(err.message); process.exit(1); });
