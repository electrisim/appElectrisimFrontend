"""Building permits of the Polish coast for the routing on land (js/electrisim/owfDesign/plotRouting.js).

    python scripts/update-permits-pl.py [folder with wynik_<voivodeship>.zip]

Reads the public register of building permits (GUNB, Rejestr Wnioskow, Decyzji i Zgloszen, https://wyszukiwarka.gunb.gov.pl) and writes
data/permits-pl.bin (gzip, JSON): which plots have a permit for a line, cable or substation of 110 kV or more, for a solar farm, or a
recent one for new houses. Names of persons and companies in the register are left out; only the title of a power project is kept.
"""
import collections
import csv
import datetime
import gzip
import io
import json
import pathlib
import re
import sys
import tempfile
import urllib.request
import zipfile

OUT = pathlib.Path(__file__).resolve().parent.parent / 'src/main/webapp/data/permits-pl.bin'
SOURCE = 'https://wyszukiwarka.gunb.gov.pl/pliki_pobranie/wynik_{}.zip'
# counties the cable routes of the coast can reach (as in the land grid of update-cable-route-data.py)
COUNTIES = {'pomorskie': ('2201', '2204', '2205', '2208', '2210', '2211', '2212', '2215', '2261', '2262', '2263', '2264'),
            'zachodniopomorskie': ('3201', '3204', '3205', '3207', '3208', '3209', '3211', '3213', '3261', '3262', '3263')}
HOUSES_YEARS = 4            # older houses are in the land register as buildings
POWER = re.compile(r'\b(110|220|275|400)\s*/?\s*k ?v|\b(110|220|275|400)\s?/\s?\d+(\s?/\s?\d+)?\s?k ?v|wyprowadz\w+ mocy|przyłącz\w+ morskiej farmy|kablow\w+ linii eksportow|linii? eksportow', re.I)
LINE = re.compile(r'lini\w*|kabl\w*|przyłącz\w*|wyprowadz\w+ mocy', re.I)
STATION = re.compile(r'stacj\w*|\bGPO\b|\bGPZ\b|\bSE\b|rozdzieln\w*', re.I)
NOT_NEW = re.compile(r'^\W*(rozbiórk|demonta)', re.I)
SOLAR = re.compile(r'fotowolt|farm\w* słoneczn|elektrown\w* słoneczn', re.I)


def title(text):
    text = re.sub(r'\s+', ' ', text).strip(' "„”.,-')
    text = re.sub(r'\bPSE( S\.? ?A\.?)?', 'TSO', text)
    return text if len(text) <= 150 else text[:149].rsplit(' ', 1)[0] + '…'


def main(folder=None):
    csv.field_size_limit(10 ** 9)
    since = f'{datetime.date.today().year - HOUSES_YEARS}-01-01'
    projects, plots = {}, collections.defaultdict(lambda: collections.defaultdict(set))
    houses, solar = collections.defaultdict(set), collections.defaultdict(set)
    for voivodeship, counties in COUNTIES.items():
        path = pathlib.Path(folder or tempfile.mkdtemp()) / f'wynik_{voivodeship}.zip'
        if not path.exists():
            request = urllib.request.Request(SOURCE.format(voivodeship), headers={'User-Agent': 'generic-data-client/1.0'})
            path.write_bytes(urllib.request.urlopen(request, timeout=300).read())
        with zipfile.ZipFile(path) as z:
            name = next(n for n in z.namelist() if n.endswith('.csv'))
            for row in csv.DictReader(io.TextIOWrapper(z.open(name), 'utf-8-sig', newline=''), delimiter=';'):
                unit, region, number = (row['jednosta_numer_ew'] or '').strip(), (row['obreb_numer'] or '').strip(), (row['numer_dzialki'] or '').strip()
                day, text = (row['data_wydania_decyzji'] or '')[:10], row['nazwa_zam_budowlanego'] or ''
                if unit[:4] not in counties or not re.fullmatch(r'\d{6}_\d', unit) or not re.fullmatch(r'\d{1,4}', region) or not re.fullmatch(r'\d+(/\d+)?', number) or not day:
                    continue
                key = f'{unit}.{region.zfill(4)}'
                if POWER.search(text) and not NOT_NEW.search(text):
                    line, station = LINE.search(text), STATION.search(text)
                    kind = 'station' if station and (not line or station.start() < line.start()) else 'line'
                    projects.setdefault((title(text), kind), day[:4])
                    projects[title(text), kind] = max(projects[title(text), kind], day[:4])
                    plots[key][number].add((title(text), kind))
                elif SOLAR.search(text) and row['kategoria'] not in ('I', 'XIII'):
                    solar[key].add(number)
                elif row['kategoria'] in ('I', 'II', 'XIII', 'XIV') and day >= since and 'nowego' in (row['nazwa_zamierzenia_bud'] or ''):
                    houses[key].add(number)
    order = {p: i for i, p in enumerate(sorted(projects))}
    data = {'date': datetime.date.today().isoformat(), 'housesSince': since[:4], 'projects': [[name, kind, projects[name, kind]] for name, kind in sorted(projects)],
            'power': {k: {n: sorted(order[p] for p in ps) for n, ps in sorted(v.items())} for k, v in sorted(plots.items())},
            'solar': {k: ' '.join(sorted(v)) for k, v in sorted(solar.items())}, 'houses': {k: ' '.join(sorted(v)) for k, v in sorted(houses.items())}}
    OUT.write_bytes(gzip.compress(json.dumps(data, ensure_ascii=False, separators=(',', ':')).encode(), 9, mtime=0))
    print(f'{OUT.name}: {OUT.stat().st_size / 1024:.0f} KB, {len(projects)} power projects on {sum(len(v) for v in plots.values())} plots, solar farms on {sum(map(len, solar.values()))}, '
          f'new houses on {sum(map(len, houses.values()))} plots')


if __name__ == '__main__':
    main(*sys.argv[1:2])
