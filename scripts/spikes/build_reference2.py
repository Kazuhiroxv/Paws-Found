"""
Adds pins where two independent OSM signals agree on the barangay: the hall's own
name, and Nominatim's address for its coordinates. Reuses the cached Overpass
result. Appends to reference_pins.csv, spreading across regions, and stops at
TARGET agreeing pins or when the halls run out.
"""
import csv
import json
import os
import random
import re
import sys
import time

sys.argv = ['x']
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
src = open(os.path.join(HERE, 'build_reference.py'), encoding='utf-8').read()
# Reuse its helpers and name tables, without running its main loop.
exec(src.split("query = \"\"\"")[0].split("# One country-wide query")[0])

TARGET = 45
CSV_PATH = os.path.join(HERE, 'reference_pins.csv')
with open(CSV_PATH, encoding='utf-8') as f:
    existing = list(csv.DictReader(f))
done = {r['osm'] for r in existing}
agreeing = sum(1 for r in existing if 'agree' in r['status'] and r['expected_barangay_code'])
with open(os.path.join(ROOT, 'data', 'overpass-halls.json'), encoding='utf-8') as f:
    elements = json.load(f)['elements']
random.seed(121)
random.shuffle(elements)
regions = {}
for r in existing:
    regions[r['region']] = regions.get(r['region'], 0) + 1
tried = 0
fields = list(existing[0])
with open(CSV_PATH, 'a', newline='', encoding='utf-8') as f:
    w = csv.DictWriter(f, fieldnames=fields)
    for el in elements:
        if agreeing >= TARGET:
            break
        name = el.get('tags', {}).get('name', '')
        key = f"{el['type']}/{el['id']}"
        if key in done or not re.search(r'\b(barangay|brgy|bgy)\b', name, re.I):
            continue
        lat = el.get('lat') or el.get('center', {}).get('lat')
        lon = el.get('lon') or el.get('center', {}).get('lon')
        if lat is None:
            continue
        hall = norm(name)
        if not hall:
            continue
        tried += 1
        time.sleep(1.1)
        try:
            rev = get(f'https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&addressdetails=1&lat={lat}&lon={lon}', timeout=30)
        except Exception as error:  # noqa: BLE001
            print('nominatim error', error, file=sys.stderr, flush=True)
            continue
        addr = rev.get('address', {})
        region = addr.get('state') or addr.get('region') or ''
        city_name = addr.get('city') or addr.get('town') or addr.get('municipality') or ''
        bgy_osm = addr.get('quarter') or addr.get('village') or addr.get('suburb') or addr.get('neighbourhood') or ''
        city_codes = [c for c, n in cities.items() if norm(n) == norm(city_name)] if city_name else []
        if len(city_codes) != 1 or norm(bgy_osm) != hall or regions.get(region, 0) >= 14:
            continue
        matches = [c for c, (n, parent) in names.items() if parent == city_codes[0] and norm(n) == hall]
        if len(matches) != 1:
            continue
        w.writerow({'osm': key, 'name': name, 'lat': lat, 'lon': lon, 'region': region, 'osm_city': city_name,
                    'osm_barangay': bgy_osm, 'expected_city_code': city_codes[0], 'expected_barangay_code': matches[0],
                    'status': 'hall name and Nominatim barangay agree'})
        f.flush()
        regions[region] = regions.get(region, 0) + 1
        agreeing += 1
        print(agreeing, name.encode('ascii', 'replace').decode(), '|', city_name.encode('ascii', 'replace').decode(), file=sys.stderr, flush=True)
print('agreeing', agreeing, 'tried', tried, 'regions', regions)
