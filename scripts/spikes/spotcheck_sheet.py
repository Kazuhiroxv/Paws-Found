"""
Builds the Phase 0.5 human spot-check sheet: about fifteen representative pins,
each with two outside sources and what V2's lookup says, for Kyle to check by
eye on a map. Nothing on it is "human verified" until Kyle has done that.

    python scripts/spikes/spotcheck_sheet.py

Runs the V2 query (ST_Contains on the hires barangay polygons, MySQL 8.4) in a
throwaway container, and writes docs/v2/evidence/spotcheck/sheet.csv and .md.
Distance to the barangay edge is approximate: degrees times 111.32 km, scaled
by latitude for longitude, enough to flag a pin that sits near a boundary.
"""
import csv
import glob
import json
import math
import os
import subprocess
import time

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
EVIDENCE = r'C:\Projects\paws-v2-phase0-evidence'
BUILD = os.path.join(EVIDENCE, 'spike', 'build')
GEOJSON = os.path.join(EVIDENCE, 'data', 'x', 'geojson')
OUT = os.path.join(REPO, 'docs', 'v2', 'evidence', 'spotcheck')
NAME = 'paws-spotcheck-mysql84'

# Row numbers in scripts/spikes/reference_pins.csv (0-based, header excluded), and why each is here.
CHOSEN = [
    (84, 'Metro Manila'), (75, 'Metro Manila'), (81, 'Metro Manila, numbered barangay'),
    (103, 'Davao'), (37, 'Cebu'), (47, 'Cebu (Mandaue)'),
    (34, 'Luzon provincial city'), (71, 'Luzon provincial city'), (118, 'Luzon provincial city'),
    (59, 'Visayas (Iloilo)'), (105, 'Mindanao'), (108, 'Mindanao'), (43, 'Mindanao'),
    (15, 'Ambiguous Tacloban case (the one benchmark miss)'),
]
# Not in the 123-pin benchmark: added for this sheet because the benchmark had
# no Baguio pin. Source A is the OSM object; source B is Nominatim's address for
# it (search run 6 November 2026, saved in the evidence folder).
BAGUIO = {'osm': 'way/43615687', 'name': 'Baguio City Hall', 'lat': '16.4138341', 'lon': '120.5914077',
          'source_a': 'OSM object name: Baguio City Hall (city only)', 'source_b': "Nominatim: quarter 'Rizal Monument', city Baguio",
          'why': 'Baguio (added; city-level pin only)', 'expected_city_code': '1430300000', 'expected_barangay_code': ''}


def sh(args, **kw):
    return subprocess.run(args, capture_output=True, text=True, encoding='utf-8', errors='replace', **kw)


def q(sql):
    r = sh(['docker', 'exec', '-i', NAME, 'mysql', '-uroot', '-px', '--default-character-set=utf8mb4', '-N', '-B', 'geo'], input=sql)
    if r.returncode:
        raise SystemExit(r.stderr[-400:])
    return r.stdout


def start_db():
    sh(['docker', 'rm', '-f', NAME])
    sh(['docker', 'run', '-d', '--name', NAME, '-e', 'MYSQL_ROOT_PASSWORD=x', '-e', 'MYSQL_DATABASE=geo', 'mysql:8.4'])
    for _ in range(90):
        if sh(['docker', 'exec', NAME, 'mysql', '-uroot', '-px', '-h127.0.0.1', '-e', 'SELECT 1', 'geo']).returncode == 0:
            break
        time.sleep(2)
    q("CREATE TABLE bgy_hires (code CHAR(10) PRIMARY KEY, city_code CHAR(10) NOT NULL, name VARCHAR(120), geom_src VARCHAR(20), "
      "g GEOMETRY NOT NULL SRID 0, SPATIAL INDEX(g), KEY(city_code)) ENGINE=InnoDB;"
      "CREATE TABLE city_hires (code CHAR(10) PRIMARY KEY, name VARCHAR(120), g GEOMETRY NOT NULL SRID 0, SPATIAL INDEX(g)) ENGINE=InnoDB;")
    for table in ('bgy_hires', 'city_hires'):
        proc = subprocess.Popen(['docker', 'exec', '-i', NAME, 'mysql', '-uroot', '-px', '--default-character-set=utf8mb4', 'geo'],
                                stdin=subprocess.PIPE, stderr=subprocess.DEVNULL)
        with open(os.path.join(BUILD, f'{table}.sql'), encoding='utf-8') as f:
            for line in f:
                proc.stdin.write(line.replace('__FLAVOR__', '').replace('__SRID__', '').encode('utf-8'))
        proc.stdin.close()
        proc.wait()


def provinces():
    """city code -> province (or NCR district) name, from the same PSGC GeoJSON release."""
    names = {}
    for f in glob.glob(os.path.join(GEOJSON, 'regions', 'hires', '*.json')):
        for feat in json.load(open(f, encoding='utf-8'))['features']:
            p = feat['properties']
            names[str(p['adm2_psgc']).zfill(10)] = p['adm2_en']
    city_to_prov = {}
    for f in glob.glob(os.path.join(GEOJSON, 'provdists', 'hires', '*.json')):
        prov = os.path.basename(f).split('-')[2].split('.')[0].zfill(10)
        for feat in json.load(open(f, encoding='utf-8'))['features']:
            city_to_prov[str(feat['properties']['adm3_psgc']).zfill(10)] = names.get(prov, prov)
    return city_to_prov


def lookup(lat, lon):
    point = f"ST_GeomFromText('POINT({lon} {lat})')"
    row = q(f"SELECT b.code, b.name, b.city_code, c.name, IF(ST_GeometryType(b.g) = 'POLYGON', 1, ST_NumGeometries(b.g)) "
            f"FROM bgy_hires b LEFT JOIN city_hires c ON c.code = b.city_code "
            f"WHERE ST_Contains(b.g, {point}) LIMIT 3").strip().splitlines()
    if not row:
        return None
    code, name, city_code, city, parts = row[0].split('	')
    # Distance from the point to the outer edge of the part that contains it.
    part = 'g' if parts == '1' else None
    if part is None:
        for n in range(1, int(parts) + 1):
            if q(f"SELECT ST_Contains(ST_GeometryN(g, {n}), {point}) FROM bgy_hires WHERE code = '{code}'").strip() == '1':
                part = f'ST_GeometryN(g, {n})'
                break
    deg = q(f"SELECT ST_Distance(ST_ExteriorRing({part}), {point}) FROM bgy_hires WHERE code = '{code}'").strip()
    metres = float(deg) * 111_320 * (1 + math.cos(math.radians(float(lat)))) / 2
    return {'code': code, 'name': name, 'city_code': city_code, 'city': city, 'edge_m': round(metres), 'matches': len(row)}


def main():
    os.makedirs(OUT, exist_ok=True)
    start_db()
    pins = list(csv.DictReader(open(os.path.join(REPO, 'scripts', 'spikes', 'reference_pins.csv'), encoding='utf-8')))
    prov = provinces()

    # The two-source pin nearest its barangay edge, for the boundary case.
    nearest = None
    for i, p in enumerate(pins):
        if p['status'].startswith('hall name and Nominatim barangay') and i not in dict(CHOSEN):
            r = lookup(p['lat'], p['lon'])
            if r and (nearest is None or r['edge_m'] < nearest[1]['edge_m']):
                nearest = (i, r)
    chosen = CHOSEN + [(nearest[0], f"Near a barangay boundary (~{nearest[1]['edge_m']} m from the edge)")]

    rows = []
    for i, why in chosen:
        p = pins[i]
        r = lookup(p['lat'], p['lon'])
        rows.append(sheet_row(p['osm'], p['name'], p['lat'], p['lon'], why, p['expected_city_code'].zfill(10) if p['expected_city_code'] else '',
                              p['expected_barangay_code'].zfill(10) if p['expected_barangay_code'] else '',
                              f"OSM object name: {p['name']}", f"Nominatim: barangay '{p['osm_barangay'] or '-'}', city {p['osm_city']}", r, prov))
    r = lookup(BAGUIO['lat'], BAGUIO['lon'])
    rows.append(sheet_row(BAGUIO['osm'], BAGUIO['name'], BAGUIO['lat'], BAGUIO['lon'], BAGUIO['why'], BAGUIO['expected_city_code'], '',
                          BAGUIO['source_a'], BAGUIO['source_b'], r, prov))
    sh(['docker', 'rm', '-f', NAME])
    write(rows)


def bgy_name(code):
    return q(f"SELECT name FROM bgy_hires WHERE code = '{code}'").strip() or '?'


def sheet_row(osm, name, lat, lon, why, exp_city, exp_bgy, a, b, r, prov):
    city_code = r['city_code'] if r else exp_city
    return {
        'why': why, 'osm': osm, 'place': name,
        # Four decimals is about 11 m: enough to find the spot, no more precise than the check needs.
        'lat': f'{float(lat):.4f}', 'lon': f'{float(lon):.4f}',
        'expected_province': prov.get(city_code, ''),
        'expected_city': (r['city'] if r else '') + (f' ({exp_city})' if exp_city else ''),
        'expected_barangay': f"{bgy_name(exp_bgy)} ({exp_bgy})" if exp_bgy else '(city-level pin)',
        'source_a': a, 'source_b': b,
        'v2_lookup': f"{r['name']} ({r['code']}), {r['city']}" if r else 'no polygon contains it',
        'v2_matches_expected': ('yes' if r and r['code'] == exp_bgy else 'NO') if exp_bgy else
                               ('city yes' if r and r['city_code'] == exp_city else 'city NO'),
        'approx_m_to_edge': r['edge_m'] if r else '',
        'kyle_checked': '', 'kyle_notes': '',
    }


def write(rows):
    with open(os.path.join(OUT, 'sheet.csv'), 'w', newline='', encoding='utf-8') as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]))
        w.writeheader()
        w.writerows(rows)
    lines = ['# Phase 0.5 geospatial spot-check sheet', '',
             'Status: **NOT human verified.** Prepared by Claude on 6 November 2026 for Kyle to check by eye.',
             'Expected codes come from the Phase 0 reference pins (OSM name and Nominatim), not from a person.',
             'To check a row: open the coordinates in OpenStreetMap or Google Maps, see which barangay and city the',
             'spot is in (signs, the official barangay map, local knowledge), then fill `kyle_checked` in sheet.csv',
             'with yes/no and add a note.', '',
             '| # | Why | Lat, lon | Province | Expected city | Expected barangay | Source A | Source B | V2 lookup | Match | ~m to edge |',
             '|---|---|---|---|---|---|---|---|---|---|---|']
    for n, r in enumerate(rows, 1):
        lines.append(f"| {n} | {r['why']} | {r['lat']}, {r['lon']} | {r['expected_province']} | {r['expected_city']} | "
                     f"{r['expected_barangay']} | {r['source_a']} | {r['source_b']} | {r['v2_lookup']} | {r['v2_matches_expected']} | {r['approx_m_to_edge']} |")
    lines += ['', 'Source A is the OpenStreetMap object the pin came from; source B is what Nominatim (the OSM geocoder) '
              'says about the same spot. Both derive from OpenStreetMap, so they are not fully independent. '
              '"~m to edge" is the approximate distance to the outer edge of the barangay polygon V2 found.', '',
              'Data: philippines-json-maps v1.1.0, PSGC 3Q 2026, CC BY-IGO (NAMRIA/PSA via OCHA). '
              'Pins © OpenStreetMap contributors (ODbL).', '']
    with open(os.path.join(OUT, 'sheet.md'), 'w', encoding='utf-8') as f:
        f.write('\n'.join(lines))
    print('\n'.join(lines))


if __name__ == '__main__':
    main()
