/**
 * Public data of the communes (gminy) of Poland for the Microgrid Design: scripts/update-microgrid-data.py writes them to
 * data/microgrid. The list of all communes is loaded when the window opens, the details of a region when one is chosen.
 */
const BASE = '../../../data/microgrid/';
const KINDS = { rural: 'rural commune', mixed: 'urban-rural commune', urban: 'town' };

export const SOURCES = 'Boundaries, places, buildings, solar panels and substations: © OpenStreetMap contributors (ODbL), by Overture Maps. Residents by place: Meta and CIESIN. Open land: ESA WorldCover 2021.';

let list = null;
const regions = new Map();

async function load(name, version) {
    const answer = await fetch(new URL(`${BASE}${name}.json${version ? `?v=${version}` : ''}`, import.meta.url));
    if (!answer.ok) throw new Error(`The data of the communes could not be loaded (${answer.status}).`);
    return answer.json();
}

/** The rows of communes.json as objects. */
export function readList(raw) {
    return {
        version: raw.version, smallSolarKw: raw.small_solar_kw, regions: raw.regions.map(([name, file]) => ({ name, file })),
        communes: raw.communes.map(([id, name, kind, county, region, residents, area, lat, lng]) => ({
            id, name, kind, county: raw.counties[county], region: raw.regions[region][0], file: raw.regions[region][1], residents, area, lat, lng
        }))
    };
}

export async function communeList() {
    list ||= load('communes').then(readList).catch((e) => { list = null; throw e; });
    return list;
}

export async function communeDetails(commune) {
    const { version } = await communeList();
    if (!regions.has(commune.file)) regions.set(commune.file, load(commune.file, version).catch((e) => { regions.delete(commune.file); throw e; }));
    return (await regions.get(commune.file))[commune.id];
}

/** "Łódź" and "lodz" are the same. */
export const plain = (text) => String(text).toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

/** Communes whose name or county fits the words, the best first. */
export function findCommunes(communes, words, region = '', limit = 60) {
    const parts = plain(words).split(/[\s,]+/).filter(Boolean);
    const rank = (c) => {
        const name = plain(c.name);
        if (!parts.length) return 3;
        const all = plain(`${c.name} ${c.county} ${c.region}`);
        if (!parts.every((p) => all.includes(p))) return null;
        return name === parts.join(' ') ? 0 : name.startsWith(parts[0]) ? 1 : name.includes(parts[0]) ? 2 : 3;
    };
    return communes.filter((c) => !region || c.region === region).map((c) => [rank(c), c]).filter(([r]) => r !== null)
        .sort((a, b) => a[0] - b[0] || a[1].name.localeCompare(b[1].name, 'pl') || b[1].residents - a[1].residents).slice(0, limit).map(([, c]) => c);
}

export const kindName = (kind) => KINDS[kind] || kind;
/** "powiat piaseczyński"; a city that is a county of its own keeps its capital letter. */
const county = (name) => `powiat ${/(sk|ck|zk)i$/.test(name) ? name[0].toLowerCase() + name.slice(1) : name}`;
export const where = (c) => `${kindName(c.kind)}, ${county(c.county)}, ${c.region}`;
