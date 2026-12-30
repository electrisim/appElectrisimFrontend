"""Public data for cable routes in Poland, for the Offshore Wind Farm Design and the Map Editor.

Writes  src/main/webapp/js/electrisim/owfDesign/cableRouteData.js   corridors, landfalls, substations, lines, wrecks, zones
        src/main/webapp/data/coast-pl.bin                            gzip: land cover and protected areas of the coast, 150 m cells

Sources
  SIPAM, Polish maritime administration (CC BY 3.0 PL): sea plan, cable permits, wind farms, closed zones, wrecks
  OpenStreetMap contributors (ODbL), Overpass API: substations, lines and cables from 220 kV
  ESA WorldCover 10 m 2021 v200 (CC BY 4.0): land cover
  General Directorate for Environmental Protection: national parks, nature reserves, Natura 2000

Run:  python scripts/update-cable-route-data.py [folder for the downloads]
Needs numpy, scipy, shapely, rasterio. Downloads are kept in the folder and used again.
"""
import concurrent.futures as cf
import datetime
import gzip
import json
import math
import os
import re
import sys
import tempfile
import urllib.parse
import urllib.request

import numpy as np
import rasterio
import rasterio.features
import rasterio.windows
from rasterio.transform import from_origin
from scipy import ndimage
from shapely.geometry import LineString, Point, shape
from shapely.ops import unary_union

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
JS = os.path.join(ROOT, 'src/main/webapp/js/electrisim/owfDesign/cableRouteData.js')
BIN = os.path.join(ROOT, 'src/main/webapp/data/coast-pl.bin')
TMP = sys.argv[1] if len(sys.argv) > 1 else os.path.join(tempfile.gettempdir(), 'cable-route-data')
AGENT = {'User-Agent': 'generic-data-client/1.0', 'Accept': '*/*'}

SOUTH, NORTH, WEST, EAST = 53.75, 54.90, 14.20, 19.65
DLAT, DLNG = 0.00135, 0.0023                    # about 150 m
ROWS, COLS = round((NORTH - SOUTH) / DLAT), round((EAST - WEST) / DLNG)
SCALE = 10000
# cell value: land class + 8 if in a Natura 2000 area + 16 near a line or cable from 110 kV
SEA, OPEN, FOREST, BUILT, WATER, STRICT = range(6)

SIPAM = 'https://ogc.sipam.gov.pl/geoserver/SIPAM/wfs?service=WFS&version=1.1.0&request=GetFeature&outputFormat=application/json&srsName=EPSG:4326&typeName=SIPAM:'
GDOS = 'https://sdi.gdos.gov.pl/wfs?SERVICE=WFS&VERSION=1.1.0&REQUEST=GetFeature&srsName=EPSG:4326&outputFormat=application/json&typeName=GDOS:'
OVERPASS = 'https://overpass-api.de/api/interpreter'
BOX = f'({SOUTH},{WEST},{NORTH},{EAST})'
QUERY = ('[out:json][timeout:90];(way["power"~"^(line|cable)$"]["voltage"~"(110000|220000|275000|400000|450000)"]BOX;'
         'nwr["power"="substation"]["voltage"~"(220000|400000)"]BOX;'
         'nwr["power"="construction"]BOX;nwr["construction:power"="substation"]BOX;nwr["proposed:power"="substation"]BOX;);out tags geom;').replace('BOX', BOX)

# investor id of SIPAM -> name of the project
PROJECTS = {
    'baltic_trade_invest': 'F.E.W. Baltic II', 'rweoffshorewindpolandspzoo': 'F.E.W. Baltic II', 'haube_wind': 'Sharco II', 'baltic_power': 'Baltic Power',
    'pse': 'Harmony Link, HVDC Poland-Lithuania', 'mfwbatykisa': 'Bałtyk I', 'mfwbatykiispzoo': 'Bałtyk II', 'mfwbatykiiispzoo': 'Bałtyk III',
    'polenergia': 'Bałtyk II and III', 'b_wind': 'B-Wind', 'cwindpolskaspzoo': 'BC-Wind', 'ew_baltica1': 'Baltica 1', 'ew_baltica2': 'Baltica 2',
    'ew_baltica3': 'Baltica 3', 'elektrowniawiatrowabaltica9spz': 'Baltica 9', 'orlenneptunviiispzoo': 'ORLEN Neptun VIII'
}


def fetch(name, url, data=None):
    path = os.path.join(TMP, name)
    if not os.path.exists(path):
        with urllib.request.urlopen(urllib.request.Request(url, data=data, headers=AGENT), timeout=150) as r:
            body = r.read()
        json.loads(body)
        with open(path, 'wb') as f:
            f.write(body)
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def km(lat1, lng1, lat2, lng2):
    return math.hypot((lat2 - lat1) * 111.2, (lng2 - lng1) * 111.32 * math.cos(math.radians(lat1)))


def pack(coords, closed=True):
    """Ring or line of (lng, lat) as whole numbers: first point, then steps, latitude first."""
    pts = [(round(p[1] * SCALE), round(p[0] * SCALE)) for p in coords]
    pts = [p for i, p in enumerate(pts) if not i or p != pts[i - 1]]
    if closed and len(pts) > 1 and pts[0] == pts[-1]:
        pts.pop()
    out, last = [], (0, 0)
    for p in pts:
        out += [p[0] - last[0], p[1] - last[1]]
        last = p
    return out


def polygons(g, tolerance=0.0003):
    g = g.simplify(tolerance).buffer(0)
    return [[pack(r.coords) for r in (p.exterior, *p.interiors) if len(r.coords) > 3] for p in getattr(g, 'geoms', [g]) if p.geom_type == 'Polygon' and p.area > 1e-6]


def area_km2(g):
    return g.area * 111.2 * 111.32 * math.cos(math.radians(g.centroid.y))


def land_cover():
    """Land class of every cell from the shares of the 10 m classes in it."""
    k = 5
    fine = np.zeros((ROWS * k, COLS * k), np.uint8)

    def read(tile):
        lat0, lng0 = tile
        url = f'/vsicurl/https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_N{lat0}E{lng0:03d}_Map.tif'
        r0, r1 = max(0, round((NORTH - lat0 - 3) / DLAT * k)), min(ROWS * k, round((NORTH - lat0) / DLAT * k))
        c0, c1 = max(0, round((lng0 - WEST) / DLNG * k)), min(COLS * k, round((lng0 + 3 - WEST) / DLNG * k))
        if r1 <= r0 or c1 <= c0:
            return
        with rasterio.open(url) as src:
            w = rasterio.windows.from_bounds(WEST + c0 * DLNG / k, NORTH - r1 * DLAT / k, WEST + c1 * DLNG / k, NORTH - r0 * DLAT / k, src.transform)
            fine[r0:r1, c0:c1] = src.read(1, window=w, out_shape=(r1 - r0, c1 - c0), boundless=True, fill_value=0)
    path = os.path.join(TMP, 'cover.npy')
    if os.path.exists(path):
        fine = np.load(path)
    else:
        with cf.ThreadPoolExecutor(6) as pool:
            list(pool.map(read, [(a, b) for a in (51, 54) for b in (12, 15, 18)]))
        np.save(path, fine)
    share = lambda *classes: np.isin(fine, classes).reshape(ROWS, k, COLS, k).mean(axis=(1, 3))
    wet, built, trees = share(0, 80), share(50), share(10)
    out = np.full((ROWS, COLS), OPEN, np.uint8)
    out[trees >= 0.5] = FOREST
    out[share(90, 95) >= 0.4] = WATER
    out[wet >= 0.4] = WATER
    out[built >= 0.2] = BUILT
    parts, _ = ndimage.label(wet >= 0.5)
    sea = np.unique(parts[0][parts[0] > 0])
    out[np.isin(parts, sea)] = SEA
    return out


def main():
    os.makedirs(TMP, exist_ok=True)
    jobs = {n: (SIPAM + n, None) for n in ('a_view_cable_pipeline_permit', 'pom_subbasin', 'a_view_restricted_zone', 'a_view_wreck', 'Morskie_farmy_wiatrowe')}
    jobs.update({n: (GDOS + n, None) for n in ('ParkiNarodowe', 'Rezerwaty')})
    b = f'&bbox={SOUTH},{WEST},{NORTH},{EAST},urn:ogc:def:crs:EPSG::4326'
    jobs.update({n: (GDOS + n + b, None) for n in ('ObszarySpecjalnejOchrony', 'SpecjalneObszaryOchrony')})
    jobs['osm'] = (OVERPASS, urllib.parse.urlencode({'data': QUERY}).encode())
    with cf.ThreadPoolExecutor(6) as pool:
        cover = pool.submit(land_cover)
        got = dict(zip(jobs, pool.map(lambda n: fetch(n + '.json', *jobs[n]), jobs)))
        cells = cover.result()
    feats = lambda n: [(x['properties'], shape(x['geometry']).buffer(0) if 'Polygon' in x['geometry']['type'] else shape(x['geometry'])) for x in got[n]['features'] if x['geometry']]

    # ---- corridors
    corridors = []                                      # name, kind (0 plan, 1 permit), note, polygons; geometry kept for the landfalls
    for p, g in feats('pom_subbasin'):
        if p['subbasin_function'] == 'I':
            corridors.append((p['full_name'], 0, f'part of {p["basin_name"]}', g))
    seen = []
    for p, g in feats('a_view_cable_pipeline_permit'):
        if p['cable_pipeline_type_code'] != 'energy' or p['permit_status'] != 'aktualne' or 'Polygon' not in g.geom_type:
            continue
        name = PROJECTS.get(p['investor_id'])
        if not name or area_km2(g) < 0.5 or 'granicach pozwolenia' in (p['full_name'] or ''):
            continue
        if any(n == name and g.symmetric_difference(o).area < 0.05 * g.area for n, o in seen):
            continue
        seen.append((name, g))
        corridors.append((name, 1, 'exclusive economic zone' if p['eez_location'] else 'territorial sea', g))
    corridors.sort(key=lambda c: (c[1], c[0], c[2]))

    # ---- raster
    transform = from_origin(WEST, NORTH, DLNG, DLAT)
    burn = lambda shapes: rasterio.features.rasterize([(g, 1) for g in shapes if not g.is_empty] or [(Point(0, 0), 1)], out_shape=cells.shape, transform=transform, all_touched=True, dtype=np.uint8).astype(bool)
    land = cells != SEA
    strict = burn([g for n in ('ParkiNarodowe', 'Rezerwaty') for _, g in feats(n)])
    cells[strict & land] = STRICT
    natura = burn([g for n in ('ObszarySpecjalnejOchrony', 'SpecjalneObszaryOchrony') for _, g in feats(n)])
    osm = got['osm']['elements']
    volts = lambda t: [int(v) for v in re.findall(r'\d{5,}', t.get('voltage', ''))]
    ways = [(x['tags'], LineString([(q['lon'], q['lat']) for q in x['geometry']])) for x in osm if x['type'] == 'way' and len(x.get('geometry', [])) > 1]
    is_line = lambda t: t.get('power') in ('line', 'cable') or t.get('construction') in ('line', 'cable') or t.get('construction:power') in ('line', 'cable')
    near = burn([g.buffer(0.0009) for t, g in ways if is_line(t)])
    value = cells + 8 * (natura & land) + 16 * (near & land)
    os.makedirs(os.path.dirname(BIN), exist_ok=True)
    with open(BIN, 'wb') as f:
        f.write(gzip.compress(value.astype(np.uint8).tobytes(), 9, mtime=0))

    # ---- landfalls: where a corridor reaches the coast
    coast = land & ndimage.binary_dilation(~land)
    at = lambda r, c: (NORTH - (r + 0.5) * DLAT, WEST + (c + 0.5) * DLNG)
    landfalls = []
    for kind in (1, 0):
        for name, k, note, g in corridors:
            if k != kind:
                continue
            parts, n = ndimage.label(coast & burn([g.buffer(0.004)]), np.ones((3, 3)))
            for i in range(1, n + 1):
                rows, cols = np.nonzero(parts == i)
                if len(rows) < 2:
                    continue
                m = np.argmin((rows - rows.mean()) ** 2 + (cols - cols.mean()) ** 2)
                lat, lng = at(rows[m], cols[m])
                same = next((x for x in landfalls if km(lat, lng, x[2], x[3]) < 1.2), None)
                if same:
                    if name not in same[0]:
                        same[0].append(name)
                else:
                    landfalls.append([[name], kind, lat, lng])

    # ---- substations and lines
    stations = []
    for x in osm:
        t = x['tags']
        building = 'substation' in (t.get('construction'), t.get('construction:power'), t.get('proposed:power'))
        if t.get('power') != 'substation' and not building:
            continue
        kv = sorted({v // 1000 for v in volts(t) if v >= 110000}, reverse=True)
        if not kv or kv[0] < 220 or t.get('substation') == 'converter':
            continue
        box = x.get('bounds')
        lat, lng = ((box['minlat'] + box['maxlat']) / 2, (box['minlon'] + box['maxlon']) / 2) if box else (x['lat'], x['lon'])
        raw = t.get('name', '')
        name = re.sub(r'Stacja elektroenergetyczna|\bSE\b|\(planowan[ay]\)|\d+(?:/\d+)*\s*kV|["„”]', ' ', raw, flags=re.I)
        name = re.sub(r'\s+', ' ', name).strip(' ,') or 'Substation without a name'
        private = bool(re.search(r'\b(FW|MFW|FEW|PEJ)\b', raw)) or 'Orlen' in t.get('operator', '')
        if not any(km(lat, lng, s[3], s[4]) < 0.3 and s[0] == name for s in stations):
            stations.append([name, kv, 'under construction or planned' if building else '', lat, lng, private])
    lines = []
    for t, g in ways:
        v = max(volts(t), default=0) // 1000
        if v >= 220 and is_line(t) and g.length > 0.01:
            cable = 'cable' in (t.get('power'), t.get('construction'), t.get('construction:power'))
            lines.append([v, 1 if cable else 0, 0 if t.get('power') in ('line', 'cable') else 1, pack(g.simplify(0.0005).coords, closed=False)])

    named = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'polish-wind-farms.json'), encoding='utf-8'))['farms']
    farms = [[named.get(p['owf_id'], [p['short_name'].replace('Morska Farma Wiatrowa ', '')])[0], polygons(g)] for p, g in feats('Morskie_farmy_wiatrowe')]
    zones = [[p['short_name'], polygons(g)] for p, g in feats('a_view_restricted_zone') if p['zone_closing_period_code'] == 'permament' and area_km2(g) > 0.05]
    wrecks = [[round(g.y * SCALE), round(g.x * SCALE)] for _, g in feats('a_view_wreck')]

    dump = lambda v: json.dumps(v, ensure_ascii=False, separators=(',', ':'))
    table = lambda name, rows: f'export const {name} = [\n' + ',\n'.join(dump(r) for r in rows) + '\n];\n'
    text = ('// Written by scripts/update-cable-route-data.py; do not edit.\n'
            '// Corridors, wind farms, zones, wrecks: SIPAM, Polish maritime administration, CC BY 3.0 PL, outlines simplified.\n'
            '// Substations and lines: OpenStreetMap contributors, ODbL. Land grid (data/coast-pl.bin): ESA WorldCover 2021 v200, CC BY 4.0;\n'
            '// protected areas: General Directorate for Environmental Protection.\n'
            f"export const DOWNLOADED = '{datetime.date.today()}';\nexport const SCALE = {SCALE};\n"
            f'export const GRID = {{ south: {SOUTH}, north: {NORTH}, west: {WEST}, dlat: {DLAT}, dlng: {DLNG}, rows: {ROWS}, cols: {COLS} }};\n'
            '// name, kind (0 = sea plan, 1 = cable permit), note, polygons\n' + table('CORRIDORS', [[n, k, note, polygons(g)] for n, k, note, g in corridors])
            + '// names of the corridors, kind, latitude, longitude\n' + table('LANDFALLS', [[', '.join(n), k, round(a, 5), round(o, 5)] for n, k, a, o in landfalls])
            + '// name, voltages (kV), state, latitude, longitude, belongs to a wind farm\n' + table('SUBSTATIONS', [[n, v, s, round(a, 5), round(o, 5), int(w)] for n, v, s, a, o, w in sorted(stations)])
            + '// kV, cable, under construction, points\n' + table('LINES', lines) + '// name, polygons\n' + table('FARMS', farms) + table('CLOSED_ZONES', zones)
            + f'export const WRECKS = {dump(wrecks)};\n')
    with open(JS, 'w', encoding='utf-8', newline='\n') as f:
        f.write(text)
    count = np.bincount(cells.ravel(), minlength=6)
    print(f'corridors {len(corridors)}, landfalls {len(landfalls)}, substations {len(stations)}, lines {len(lines)}, wrecks {len(wrecks)}, zones {len(zones)}, farms {len(farms)}')
    print('cells', dict(zip(('sea', 'open', 'forest', 'built', 'water', 'strict'), count.tolist())), 'natura', int((natura & land).sum()), 'near lines', int((near & land).sum()))
    print(os.path.getsize(JS) // 1024, 'kB,', os.path.getsize(BIN) // 1024, 'kB')
    for x in landfalls:
        print('landfall', ', '.join(x[0]).encode('ascii', 'replace').decode(), x[1], round(x[2], 4), round(x[3], 4))
    for x in stations:
        print('station', x[0].encode('ascii', 'replace').decode(), *x[1:])


if __name__ == '__main__':
    main()
