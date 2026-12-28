/**
 * Public offshore wind farm areas (Europe: EMODnet, Poland: also the permits in SIPAM, USA: BOEM), from the copy in publicAreasData.js.
 * No DOM access; checked by scripts/owf-public-areas.test.js.
 */
import { polygonAreaKm2 } from '../map/mapUtils.js?v=e206492a5f';

export const SOURCES = [
    {
        name: 'EMODnet Human Activities, Wind Farms (CETMAR)', short: 'EMODnet Human Activities, CETMAR, CC BY 4.0, simplified',
        url: 'https://emodnet.ec.europa.eu/en/human-activities', licence: 'CC BY 4.0', licenceUrl: 'https://creativecommons.org/licenses/by/4.0/'
    },
    {
        name: 'Bureau of Ocean Energy Management, Offshore Wind Lease Outlines', short: 'BOEM Offshore Wind Lease Outlines, public domain, simplified',
        url: 'https://www.boem.gov/renewable-energy/mapping-and-data/renewable-energy-gis-data', licence: 'public domain', licenceUrl: ''
    },
    {
        name: 'SIPAM, Polish maritime administration, permits of offshore wind farms', short: 'SIPAM, Polish maritime administration, CC BY 3.0 PL, simplified',
        url: 'https://sipam.gov.pl', licence: 'CC BY 3.0 PL', licenceUrl: 'https://creativecommons.org/licenses/by/3.0/pl/'
    }
];

/** Power per km² assumed for an area without a published power. */
export const DENSITY = 5;
const MAX_TURBINES = 400;

function unpack(steps, scale) {
    const ring = [];
    let [lat, lng] = [0, 0];
    for (let i = 0; i < steps.length; i += 2) {
        lat += steps[i];
        lng += steps[i + 1];
        ring.push([lat / scale, lng / scale]);
    }
    return ring;
}

/** The rows of publicAreasData.js as areas: polygons = [[outline, hole, …], …] of [lat, lng]. */
export function readAreas(rows, scale) {
    return rows.map(([name, country, status, mw, turbines, note, source, polygons], id) => {
        const shapes = polygons.map((rings) => rings.map((r) => unpack(r, scale)));
        const km2 = shapes.reduce((s, [outline, ...holes]) => s + polygonAreaKm2(outline) - holes.reduce((h, r) => h + polygonAreaKm2(r), 0), 0);
        return { id, name, country, status, mw, turbines, note, source, polygons: shapes, km2 };
    });
}

let loading = null;
/** All areas and the date of the copy; loaded when they are first needed. */
export function loadPublicAreas() {
    loading ||= import('./publicAreasData.js?v=acbdc97dc0').then((m) => ({ date: m.DOWNLOADED, areas: readAreas(m.ROWS, m.SCALE) }))
        .catch((err) => { loading = null; throw err; });
    return loading;
}

const plain = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ø/gi, 'o').replace(/ł/gi, 'l').replace(/æ/gi, 'ae').toLowerCase();

/** Is the word in the text? A number counts from its first digit: 3 is not in PZP_43. */
function hasWord(text, word) {
    for (let at = text.indexOf(word); at >= 0; at = text.indexOf(word, at + 1)) if (!/\d/.test(word[0]) || !/\d/.test(text[at - 1] || '')) return true;
    return false;
}

/** Areas with every word of the search in the name, country or note, of one country and one status ('' = all). */
export function findAreas(areas, { search = '', country = '', status = '' } = {}) {
    const words = plain(search).split(/\s+/).filter(Boolean);
    return areas.filter((a) => (!country || a.country === country) && (!status || a.status === status)
        && (!words.length || words.every((w) => hasWord(plain(`${a.name} ${a.country} ${a.note}`), w))));
}

/** [value, number of areas] of one property, most common first or by name. */
export function valuesOf(areas, key) {
    const n = new Map();
    areas.forEach((a) => n.set(a[key], (n.get(a[key]) || 0) + 1));
    return [...n].sort((a, b) => String(a[0]).localeCompare(String(b[0]), 'en'));
}

/**
 * What goes on the map when an area is used: its outlines, each with a proposed number of turbines and spacing,
 * and its holes as exclusion zones.
 */
export function shapesToUse(area, turbineMw) {
    const mw = area.mw || area.km2 * DENSITY;
    const total = Math.max(1, Math.min(MAX_TURBINES, Math.round(mw / turbineMw)));
    const size = area.polygons.map(([outline]) => polygonAreaKm2(outline));
    const all = size.reduce((s, v) => s + v, 0);
    const several = area.polygons.length > 1;
    const source = SOURCES[area.source].short;
    const areas = area.polygons.map(([outline], i) => {
        const turbineCount = Math.max(1, Math.round(total * size[i] / all));
        const room = Math.sqrt(size[i] / turbineCount);
        return {
            coords: outline, name: several ? `${area.name}, part ${i + 1}` : area.name, source, turbineCount,
            minDistanceKm: Math.max(0.2, Math.min(1.3, Math.floor(room * 85) / 100))
        };
    });
    const holes = area.polygons.flatMap(([, ...rings]) => rings).map((coords, i) => ({ coords, name: `${area.name}, opening ${i + 1}`, source }));
    return { areas, holes, estimated: !area.mw };
}
