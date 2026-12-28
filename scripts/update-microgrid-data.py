"""Public data about every commune (gmina) of Poland, for the Microgrid Design.

Writes  src/main/webapp/data/microgrid/communes.json     the list of the communes: name, county, residents, area, position
        src/main/webapp/data/microgrid/<region>.json     one file per voivodeship: outline, places, existing generation,
                                                         110 kV substations, buildings and proposed sites for solar farms

Sources
  Overture Maps (AWS open data): boundaries, places, power plants, solar panels, substations and buildings.
      These themes hold OpenStreetMap data, (c) OpenStreetMap contributors, ODbL
  Meta and CIESIN, High Resolution Settlement Layer (CC BY 4.0): where in the commune the residents live
  ESA WorldCover 10 m 2021 v200 (CC BY 4.0): open land

Run:  python scripts/update-microgrid-data.py [folder for the downloads]
Needs numpy, scipy, shapely, pyarrow, rasterio and about 6 GB of memory. Takes about 4 minutes; downloads are kept in the
folder and used again.
"""
import concurrent.futures as cf
import json
import math
import os
import re
import sys
import tempfile
import unicodedata
import urllib.request
from collections import defaultdict

import numpy as np
import pyarrow.compute as pc
import pyarrow.csv as pcsv
import pyarrow.dataset as pads
import pyarrow.fs as pafs
import pyarrow.parquet as pq
import rasterio
import rasterio.features
import shapely
from rasterio.transform import from_origin
from scipy import ndimage
from scipy.spatial import cKDTree

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'src/main/webapp/data/microgrid')
TMP = sys.argv[1] if len(sys.argv) > 1 else os.path.join(tempfile.gettempdir(), 'microgrid-data')
RELEASE = '2026-12-16.0'
OVERTURE = f'overturemaps-us-west-2/release/{RELEASE}/'
HRSL = 'https://dataforgood-fb-data.s3.amazonaws.com/csv/month=2019-06/country=POL/type=total_population/POL_total_population.csv.gz'
WORLDCOVER = 'https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_N{:02d}E{:03d}_Map.tif'

WEST, SOUTH, EAST, NORTH = 14.0, 48.9, 24.2, 55.0
CELL = 0.001                                         # raster that tells the commune of a point, about 110 x 68 m
ROWS, COLS = round((NORTH - SOUTH) / CELL), round((EAST - WEST) / CELL)

# What a mapped installation without a power tag has
KW_PER_M2_PANELS = 0.20                              # outline of the panels
KW_PER_M2_FIELD = 0.10                               # outline of a solar farm: 1 MWp per hectare
KW_UNKNOWN = 8.0                                     # a point without size: mean microinstallation (URE 2025: 13 101 MW / 1 612 450)
FIELD_M2 = 1500                                      # panels on the ground above this size are the outline of a farm

# Residents where a newer count of Statistics Poland (GUS) is known: OpenStreetMap often has an older one
RESIDENTS = {2415879: 41459}                         # Lesznowola, 31 December 2025
# Microinstallations of Poland at the end of 2025 (URE), shared out by residents: most are on houses in the country.
# OpenStreetMap shows only a few per cent of them.
SMALL_SOLAR_KW = 13_101_540
SMALL_SOLAR_WEIGHT = {'rural': 1.3, 'mixed': 1.1, 'urban': 0.3}

# Overture writes the names of the voivodeships without Polish letters
REGIONS = {'dolnoslaskie': 'dolnośląskie', 'lodzkie': 'łódzkie', 'malopolskie': 'małopolskie', 'slaskie': 'śląskie', 'swietokrzyskie': 'świętokrzyskie', 'warminsko-mazurskie': 'warmińsko-mazurskie'}

HOUSE, FLATS, HOME, COMMERCE, INDUSTRY, FARM, SHED, PUBLIC = range(1, 9)
CLASSES = {'house': HOUSE, 'detached': HOUSE, 'semidetached_house': HOUSE, 'terrace': HOUSE, 'farm': HOUSE, 'bungalow': HOUSE, 'apartments': FLATS,
           'dormitory': FLATS, 'residential': HOME, 'cabin': SHED, 'garage': SHED, 'garages': SHED, 'shed': SHED, 'carport': SHED, 'greenhouse': FARM,
           'warehouse': INDUSTRY, 'retail': COMMERCE, 'office': COMMERCE, 'supermarket': COMMERCE, 'hotel': COMMERCE}
SUBTYPES = {'residential': HOME, 'commercial': COMMERCE, 'entertainment': COMMERCE, 'industrial': INDUSTRY, 'agricultural': FARM, 'outbuilding': SHED,
            'service': SHED, 'transportation': SHED, 'education': PUBLIC, 'medical': PUBLIC, 'civic': PUBLIC, 'religious': PUBLIC, 'military': PUBLIC}
CLOSED = {'national_park', 'nature_reserve', 'strict_nature_reserve', 'military', 'range', 'training_area', 'danger_area', 'barracks', 'base',
          'airfield', 'cemetery', 'grave_yard'}
SITE_ROWS, SITE_COLS, SITE_HA = 4, 6, 15             # a block of 440 x 410 m, about 18 ha, of which 15 ha are used
MAX_SITES, MAX_PLACES = 14, 24


# ---------------------------------------------------------------------------------------------- downloads

def s3():
    extra = {}
    proxy = os.environ.get('HTTPS_PROXY')
    if proxy:
        extra = {'proxy_options': proxy, 'tls_ca_file_path': os.environ.get('SSL_CERT_FILE') or os.environ.get('CURL_CA_BUNDLE') or ''}
    return pafs.S3FileSystem(anonymous=True, region='us-west-2', **extra)


def kept(name, make):
    """The table of an earlier run, or a new download."""
    path = os.path.join(TMP, name)
    if not os.path.exists(path):
        print('download', name, flush=True)
        pq.write_table(make(), path)
    return pq.read_table(path)


def in_box():
    f = pc.field
    return (f('bbox', 'xmin') < EAST) & (f('bbox', 'xmax') > WEST) & (f('bbox', 'ymin') < NORTH) & (f('bbox', 'ymax') > SOUTH)


def theme(path, columns, condition):
    return pads.dataset(OVERTURE + path, filesystem=s3(), format='parquet').to_table(columns=columns, filter=condition)


def buildings():
    """x, y, footprint in m2 and class of every building in the box, read block by block to stay small."""
    path = os.path.join(TMP, 'buildings.npz')
    if os.path.exists(path):
        return np.load(path)
    print('download buildings', flush=True)
    store = s3()
    files = [f.path for f in store.get_file_info(pafs.FileSelector(OVERTURE + 'theme=buildings/type=building'))]

    def blocks(p):
        m = pq.read_metadata(p, filesystem=store)
        col = {m.schema.column(i).path: i for i in range(m.num_columns)}
        out = []
        for g in range(m.num_row_groups):
            s = {k: m.row_group(g).column(col['bbox.' + k]).statistics for k in ('xmin', 'xmax', 'ymin', 'ymax')}
            if s['xmin'].min < EAST and s['xmax'].max > WEST and s['ymin'].min < NORTH and s['ymax'].max > SOUTH:
                out.append((p, g))
        return out

    def read(job):
        t = pq.ParquetFile(job[0], filesystem=store).read_row_group(job[1], columns=['geometry', 'subtype', 'class'])
        g = shapely.from_wkb(t['geometry'].to_numpy(zero_copy_only=False))
        b = shapely.bounds(g)
        x, y = (b[:, 0] + b[:, 2]) / 2, (b[:, 1] + b[:, 3]) / 2
        a = shapely.area(g) * 111320 * 111200 * np.cos(np.radians(y))
        c = np.array([CLASSES.get(p) or SUBTYPES.get(q, 0) for p, q in zip(t['class'].to_pylist(), t['subtype'].to_pylist())], np.uint8)
        m = (x > WEST) & (x < EAST) & (y > SOUTH) & (y < NORTH)
        return x[m].astype('f4'), y[m].astype('f4'), a[m].astype('f4'), c[m]

    with cf.ThreadPoolExecutor(16) as ex:
        jobs = [j for part in ex.map(blocks, files) for j in part]
    with cf.ThreadPoolExecutor(8) as ex:
        parts = list(ex.map(read, jobs))
    np.savez(path, **{k: np.concatenate([p[i] for p in parts]) for i, k in enumerate('xyac')})
    return np.load(path)


def residents():
    path = os.path.join(TMP, 'hrsl.csv.gz')
    if not os.path.exists(path):
        print('download residents', flush=True)
        urllib.request.urlretrieve(HRSL, path)
    t = pcsv.read_csv(path, parse_options=pcsv.ParseOptions(delimiter='\t'))
    return [t[k].to_numpy() for k in ('longitude', 'latitude', 'population')]


def open_land():
    """True where the land cover is cropland, grass or bare, on a raster of 1/1500 degree."""
    path = os.path.join(TMP, 'landcover.npz')
    n = 1500
    if os.path.exists(path):
        cover = np.load(path)['cover']
    else:
        print('download land cover', flush=True)
        cover = np.zeros((9 * n, 15 * n), np.uint8)                 # 57..48 N, 12..27 E

        def read(tile):
            with rasterio.Env(AWS_NO_SIGN_REQUEST='YES', GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR'):
                with rasterio.open(WORLDCOVER.format(*tile), overview_level=2) as src:
                    return tile, src.read(1)

        with cf.ThreadPoolExecutor(8) as ex:
            for (la, lo), a in ex.map(read, [(la, lo) for la in (48, 51, 54) for lo in (12, 15, 18, 21, 24)]):
                cover[(54 - la) * n:(57 - la) * n, (lo - 12) * n:(lo - 9) * n] = a
        np.savez_compressed(path, cover=cover)
    return np.isin(cover, (30, 40, 60)), n


# ---------------------------------------------------------------------------------------------- helpers

def km2(geometry):
    return geometry.area * 111.32 * 111.2 * math.cos(math.radians(geometry.centroid.y))


def distance_km(a, b):
    """a, b: [lat, lng]"""
    return math.hypot((a[0] - b[0]) * 111.2, (a[1] - b[1]) * 111.32 * math.cos(math.radians(a[0])))


def power_kw(text):
    """'5 kW', '4,8 kWp', '1.5 MW' -> kW, else None."""
    m = re.match(r'^\s*(\d+(?:[.,]\d+)?)\s*(W|kW|MW|GW)p?\s*$', str(text or ''), re.I)
    return float(m[1].replace(',', '.')) * {'w': 0.001, 'kw': 1, 'mw': 1000, 'gw': 1e6}[m[2].lower()] if m else None


def slug(name):
    plain = unicodedata.normalize('NFKD', name.replace('ł', 'l').replace('Ł', 'L')).encode('ascii', 'ignore').decode()
    return re.sub(r'[^a-z]+', '-', plain.lower()).strip('-')


def merge_near(points, metres):
    """[(lat, lng, kw)]: the two halves of one roof are one installation."""
    if len(points) < 2:
        return points
    p = np.array(points)
    flat = np.column_stack([p[:, 0] * 111200, p[:, 1] * 111320 * math.cos(math.radians(p[0, 0]))])
    parent = list(range(len(p)))

    def root(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i
    for a, b in cKDTree(flat).query_pairs(metres):
        parent[root(a)] = root(b)
    groups = defaultdict(list)
    for i in range(len(p)):
        groups[root(i)].append(i)
    return [(p[g, 0].mean(), p[g, 1].mean(), p[g, 2].sum()) for g in groups.values()]


# ---------------------------------------------------------------------------------------------- the data

def main():
    os.makedirs(TMP, exist_ok=True)
    os.makedirs(OUT, exist_ok=True)
    poland = pc.field('country') == 'PL'
    div = {r['id']: r for r in kept('divisions.parquet', lambda: theme('theme=divisions/type=division', [
        'id', 'subtype', 'class', 'names', 'population', 'parent_division_id', 'geometry', 'country'], poland)).to_pylist()}
    area, relation = {}, {}
    for r in kept('areas.parquet', lambda: theme('theme=divisions/type=division_area', ['division_id', 'class', 'geometry', 'sources', 'country'], poland)).to_pylist():
        if r['class'] == 'land':
            area[r['division_id']] = shapely.from_wkb(r['geometry'])
            relation[r['division_id']] = int(re.sub(r'\D', '', r['sources'][0]['record_id'].split('@')[0]))
    name = lambda i: div[i]['names']['primary']
    parent = lambda i: div.get(div[i]['parent_division_id'])
    # A commune is a locality with an outline that lies directly in a county
    communes = sorted(i for i, r in div.items() if i in area and r['subtype'] == 'locality' and (parent(i) or {}).get('subtype') == 'county')
    print(len(communes), 'communes', flush=True)
    assert 2470 <= len(communes) <= 2485, 'The boundaries of the communes are not complete.'

    grid = rasterio.features.rasterize(((area[i], k + 1) for k, i in enumerate(communes)), out_shape=(ROWS, COLS),
                                       transform=from_origin(WEST, NORTH, CELL, CELL), dtype='int32')

    def commune_of(lng, lat):
        return grid[((NORTH - np.asarray(lat, 'f8')) / CELL).astype(int).clip(0, ROWS - 1), ((np.asarray(lng, 'f8') - WEST) / CELL).astype(int).clip(0, COLS - 1)] - 1

    # ---- places and residents
    places, villages = defaultdict(list), defaultdict(int)
    spots = [(i, shapely.from_wkb(r['geometry'])) for i, r in div.items()
             if (r['subtype'] == 'locality' and r['class'] in ('village', 'hamlet', 'town', 'city')) or r['subtype'] in ('macrohood', 'neighborhood')]
    at = commune_of([g.x for _, g in spots], [g.y for _, g in spots])
    for (i, g), k in zip(spots, at):
        if k >= 0 and (div[i]['names'] or {}).get('primary'):
            places[k].append((name(i), g.y, g.x))
            villages[k] += div[i]['subtype'] == 'locality' and div[i]['class'] == 'village'
    # Residents, non-residential buildings and houses on a grid of 0.002 degrees: enough to share them out to the places
    lng, lat, people = residents()
    home = commune_of(lng, lat)
    counted = np.bincount(home[home >= 0], people[home >= 0], len(communes))
    b = buildings()
    cls, m2 = b['c'], b['a'].astype('f8')
    where = commune_of(b['x'], b['y'])
    inside = where >= 0
    floor = np.zeros((len(communes), 9))
    houses = np.zeros((len(communes), 9), int)
    for c in range(9):
        m = inside & (cls == c) & ((m2 > 300) | (c > 0))
        floor[:, c] = np.bincount(where[m], m2[m], len(communes))
        houses[:, c] = np.bincount(where[m], minlength=len(communes))
    work = np.where(np.isin(cls, (COMMERCE, INDUSTRY, PUBLIC)), m2, 0) + np.where((cls == 0) & (m2 > 300), 0.4 * m2, 0)
    rows2, cols2 = ROWS // 2, COLS // 2
    cell = lambda x, y: ((NORTH - np.asarray(y, 'f8')) / CELL / 2).astype(int).clip(0, rows2 - 1) * cols2 + ((np.asarray(x, 'f8') - WEST) / CELL / 2).astype(int).clip(0, cols2 - 1)
    at_people, at_building = cell(lng, lat), cell(b['x'], b['y'])
    layers = np.stack([np.bincount(at_people, people, rows2 * cols2), np.bincount(at_building, work, rows2 * cols2),
                       np.bincount(at_building, cls == HOUSE, rows2 * cols2)])
    used = np.nonzero(layers.any(0))[0]
    cell_lat, cell_lng = NORTH - (used // cols2 + 0.5) * 2 * CELL, WEST + (used % cols2 + 0.5) * 2 * CELL
    owner_of_cell = commune_of(cell_lng, cell_lat)
    order = np.argsort(owner_of_cell, kind='stable')
    cut = np.searchsorted(owner_of_cell[order], np.arange(len(communes) + 1))

    # ---- sites for solar farms: open land away from buildings, forests, parks and military areas
    free, n = open_land()
    built = np.zeros_like(free)
    m = b['a'] > 40
    built[((57 - b['y'][m].astype('f8')) * n).astype(int), ((b['x'][m].astype('f8') - 12) * n).astype(int)] = True
    free &= ~ndimage.binary_dilation(built, np.ones((3, 5), bool))
    closed = [shapely.from_wkb(r['geometry']) for r in kept('land_use.parquet', lambda: theme('theme=base/type=land_use', ['geometry', 'subtype', 'class', 'bbox'], in_box()
              & pc.field('subtype').isin(['protected', 'military', 'cemetery']))).to_pylist() if r['class'] in CLOSED]
    free &= rasterio.features.rasterize((g for g in closed if g.geom_type.endswith('Polygon')), out_shape=free.shape, transform=from_origin(12, 57, 1 / n, 1 / n), dtype='uint8') == 0
    h, w = free.shape[0] // SITE_ROWS, free.shape[1] // SITE_COLS
    share = free[:h * SITE_ROWS, :w * SITE_COLS].reshape(h, SITE_ROWS, w, SITE_COLS).mean((1, 3))
    r, c = np.nonzero(share >= 0.99)
    site_lat, site_lng = 57 - (r + 0.5) * SITE_ROWS / n, 12 + (c + 0.5) * SITE_COLS / n
    ok = (site_lat > SOUTH) & (site_lat < NORTH) & (site_lng > WEST) & (site_lng < EAST)
    site_lat, site_lng = site_lat[ok], site_lng[ok]
    sites = defaultdict(list)
    for la, lo, k in zip(site_lat, site_lng, commune_of(site_lng, site_lat)):
        if k >= 0:
            sites[k].append((la, lo))

    # ---- power system
    power = kept('power.parquet', lambda: theme('theme=base/type=infrastructure', ['id', 'subtype', 'class', 'names', 'source_tags', 'bbox', 'geometry'], in_box()
                 & (pc.field('subtype') == 'power') & pc.field('class').isin(['generator', 'plant', 'substation', 'transformer']))).to_pylist()
    items = []
    for p in power:
        if p['class'] not in ('generator', 'plant', 'substation', 'transformer'):
            continue
        g = shapely.from_wkb(p['geometry'])
        q = g if g.geom_type == 'Point' else g.centroid
        items.append((p['class'], dict(p['source_tags'] or []), (p['names'] or {}).get('primary'), g, q.y, q.x, g.area * 111320 * 111200 * math.cos(math.radians(q.y))))
    owner = commune_of([i[5] for i in items], [i[4] for i in items])
    plants = [i for i in items if i[0] == 'plant' and i[3].geom_type.endswith('Polygon')]
    tree = shapely.STRtree([p[3] for p in plants])
    roofs, fields, others, small, stations = defaultdict(list), defaultdict(list), defaultdict(list), defaultdict(int), []
    for (kind, tags, label, g, y, x, m2), k in zip(items, owner):
        if kind in ('substation', 'transformer'):
            volts = [int(v) for v in re.findall(r'\d+', tags.get('voltage', ''))]
            if kind == 'substation' and volts and max(volts) >= 100000 and tags.get('substation') not in ('traction', 'converter') and min(volts) <= 40000:
                mv = [v / 1000 for v in volts if 6000 <= v <= 40000]
                stations.append([label or '', y, x, max(volts) / 1000, max(mv) if mv else 15, tags.get('operator', '')])
            elif k >= 0 and (not volts or min(volts) < 1000 or max(volts) <= 40000):
                small[k] += 1
            continue
        if k < 0:
            continue
        source = tags.get(f'{kind}:source') or ''
        rated = power_kw(tags.get(f'{kind}:output:electricity'))
        in_plant = kind == 'generator' and any(plants[j][3].contains(shapely.Point(x, y)) for j in tree.query(shapely.Point(x, y)))
        if source == 'solar':
            if in_plant:
                continue                                                # counted with its plant
            if kind == 'plant' or (m2 > FIELD_M2 and tags.get('location') != 'roof'):
                fields[k].append((y, x, rated or max(KW_UNKNOWN, m2 * KW_PER_M2_FIELD)))
            else:
                roofs[k].append((y, x, rated or (m2 * KW_PER_M2_PANELS if m2 > 1 else KW_UNKNOWN)))
        elif source in ('wind', 'biogas', 'biomass', 'hydro', 'battery') and rated and not (in_plant and source != 'wind') and not (kind == 'plant' and source == 'wind'):
            others[k].append((source, y, x, rated, label or ''))
    spot = np.array([[s[1] * 111.2, s[2] * 111.32 * math.cos(math.radians(52))] for s in stations])
    near = cKDTree(spot)

    # ---- one record per commune
    region_of = lambda i: name(div[parent(i)['id']]['parent_division_id'])
    regions = sorted({region_of(i) for i in communes})
    counties = sorted({name(parent(i)['id']) for i in communes})
    listed, files = [], defaultdict(dict)
    for k, i in enumerate(communes):
        shape = area[i]
        size = km2(shape)
        middle = shape.representative_point()
        mapped = div[i]['population']
        # OpenStreetMap knows the residents of nearly every commune. The settlement layer is not used for them: it swaps
        # towns and the rural communes around them that have the same name (Suwałki, Włocławek, Elbląg, ...)
        inhabitants = RESIDENTS.get(relation[i], mapped or round(counted[k]))
        # A town with villages in its commune is urban-rural
        kind = 'rural' if div[i]['class'] not in ('town', 'city') else 'mixed' if villages[k] >= 3 and inhabitants / size < 700 else 'urban'

        sel = order[cut[k]:cut[k + 1]]
        nodes = place_rows(places[k] or [(name(i), middle.y, middle.x)], cell_lat[sel], cell_lng[sel], layers[:, used[sel]])
        total = lambda *c: round(float(floor[k, list(c)].sum()))

        d, j = near.query([middle.y * 111.2, middle.x * 111.32 * math.cos(math.radians(52))], k=4)
        feeders = [[stations[s][0], round(stations[s][1], 4), round(stations[s][2], 4), round(stations[s][3]), stations[s][4], stations[s][5],
                    bool(shape.contains(shapely.Point(stations[s][2], stations[s][1])))] for x, s in zip(d, j) if x < 30]
        farm = sorted(fields[k], key=lambda f: -f[2])
        row = {
            'outline': outline(shape),
            'places': nodes,
            'roof_pv': [[round(y, 4), round(x, 4), round(kw, 1)] for y, x, kw in merge_near(roofs[k], 20)],
            'field_pv': [[round(y, 4), round(x, 4), round(kw)] for y, x, kw in farm],
            'other': [[s, round(y, 4), round(x, 4), round(kw), label] for s, y, x, kw, label in others[k]],
            'stations': feeders,
            'mv_stations': small[k],
            'sites': pick_sites(sites[k], [f[1:3] for f in feeders] or [[middle.y, middle.x]], farm),
            'open_ha': round(len(sites[k]) * SITE_HA),
            'buildings': {'houses': int(houses[k, HOUSE]), 'house_m2': total(HOUSE, HOME), 'flats_m2': total(FLATS), 'commerce_m2': total(COMMERCE),
                          'industry_m2': total(INDUSTRY), 'public_m2': total(PUBLIC), 'farm_m2': total(FARM), 'unknown_m2': total(0)}
        }
        key = relation[i]
        files[region_of(i)][key] = row
        listed.append([key, name(i), kind, counties.index(name(parent(i)['id'])), regions.index(region_of(i)), inhabitants, round(size, 1), round(middle.y, 4), round(middle.x, 4)])

    listed.sort(key=lambda r: r[1])
    weighted = sum(SMALL_SOLAR_WEIGHT[r[2]] * r[5] for r in listed)
    small_solar = {k: round(SMALL_SOLAR_KW * w / weighted, 4) for k, w in SMALL_SOLAR_WEIGHT.items()}
    clean = lambda t: re.sub(r'^Woj\.? |^[Ww]ojewództwo ', '', t)
    write('communes.json', {'version': RELEASE, 'small_solar_kw': small_solar, 'regions': [[REGIONS.get(slug(clean(r)), clean(r).lower()), slug(clean(r))] for r in regions],
                            'counties': [re.sub(r'^[Pp]owiat ', '', c) for c in counties], 'communes': listed})
    for r in regions:
        write(slug(clean(r)) + '.json', files[r])
    report(listed, files)


def place_rows(spots, lat, lng, layers):
    """[name, lat, lng, residents in per mille, non-residential floor in per mille, houses], the largest places of the commune."""
    spots = list({s[0]: s for s in spots}.values())
    xy = lambda la, lo: np.column_stack([np.asarray(la, 'f8') * 111.2, np.asarray(lo, 'f8') * 111.32 * math.cos(math.radians(52))])
    cells = xy(lat, lng)
    while True:
        nearest = cKDTree(xy([s[1] for s in spots], [s[2] for s in spots])).query(cells)[1] if len(cells) else np.zeros(0, int)
        live, jobs, houses = (np.bincount(nearest, v, len(spots)) for v in layers)
        weight = 0.6 * live / max(live.sum(), 1) + 0.4 * jobs / max(jobs.sum(), 1)
        weak = weight < 0.012
        if len(spots) <= 1 or (not weak.any() and len(spots) <= MAX_PLACES):
            break
        # the smallest places join their neighbours, a third of them at a time
        drop = set(np.argsort(weight)[:max(1, min(len(spots) - 1, max(int(weak.sum()) // 3, (len(spots) - MAX_PLACES) // 3)))].tolist())
        spots = [s for j, s in enumerate(spots) if j not in drop]
    rows = [[s[0], round(s[1], 4), round(s[2], 4), round(1000 * live[j] / max(live.sum(), 1)), round(1000 * jobs[j] / max(jobs.sum(), 1)), int(houses[j])] for j, s in enumerate(spots)]
    return sorted(rows, key=lambda r: -(r[3] + r[4]))


def pick_sites(found, feeders, farms):
    """[lat, lng, ha]: the sites closest to a 110 kV substation, 600 m apart and not on an existing solar farm."""
    out = []
    for s in sorted(found, key=lambda s: min(distance_km(s, f) for f in feeders)):
        if len(out) >= MAX_SITES:
            break
        if all(distance_km(s, o) > 0.6 for o in out) and all(distance_km(s, f) > 0.4 for f in farms):
            out.append([round(s[0], 4), round(s[1], 4), SITE_HA])
    return out


def outline(shape):
    """Rings of [lat, lng], to about 70 m. Small islands and holes are left out."""
    simple = shape.simplify(0.0008)
    parts = [p for p in getattr(simple, 'geoms', [simple]) if p.geom_type == 'Polygon']
    big = max(p.area for p in parts)
    return [[[round(y, 4), round(x, 4)] for x, y in ring.coords[:-1]] for p in parts if p.area > 0.02 * big
            for ring in [p.exterior, *[r for r in p.interiors if shapely.Polygon(r).area > 0.02 * big]]]


def write(name, data):
    with open(os.path.join(OUT, name), 'w', encoding='utf-8', newline='\n') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))


def report(listed, files):
    rows = [r for f in files.values() for r in f.values()]
    size = sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT))
    print(f'{len(listed)} communes, {sum(r[5] for r in listed) / 1e6:.2f} million residents, {sum(r[6] for r in listed):.0f} km2')
    print({k: sum(r[2] == k for r in listed) for k in ('urban', 'mixed', 'rural')})
    print(f"solar on the map: {sum(len(r['roof_pv']) for r in rows)} on roofs with {sum(p[2] for r in rows for p in r['roof_pv']) / 1e6:.2f} GW, "
          f"{sum(len(r['field_pv']) for r in rows)} farms with {sum(p[2] for r in rows for p in r['field_pv']) / 1e6:.2f} GW")
    print(f"communes without a site: {sum(not r['sites'] for r in rows)}, without a 110 kV substation near: {sum(not r['stations'] for r in rows)}; files {size / 1e6:.1f} MB")


if __name__ == '__main__':
    main()
