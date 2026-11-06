"""
Pins for the cities the Overpass boxes missed, found through Nominatim search, with
the same two-source rule as build_reference2.py. One request a second, one thread.
"""
import csv
import os
import re
import sys
import time
import urllib.parse

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
src = open(os.path.join(HERE, 'build_reference.py'), encoding='utf-8').read()
exec(src.split("# One country-wide query")[0])

CITIES = ['Quezon City', 'Makati', 'Pasig', 'Taguig', 'Marikina', 'Caloocan', 'Paranaque', 'Mandaluyong', 'Las Pinas',
          'Muntinlupa', 'Valenzuela', 'Pasay', 'Davao City', 'Baguio', 'Cagayan de Oro', 'Zamboanga City',
          'Naga City', 'Legazpi', 'Puerto Princesa', 'General Santos', 'Batangas City', 'Lipa', 'Antipolo', 'Dasmarinas', 'Laoag']
CSV_PATH = os.path.join(HERE, 'reference_pins.csv')
with open(CSV_PATH, encoding='utf-8') as f:
    existing = list(csv.DictReader(f))
done = {r['osm'] for r in existing}
fields = list(existing[0])
added = 0
with open(CSV_PATH, 'a', newline='', encoding='utf-8') as f:
    w = csv.DictWriter(f, fieldnames=fields)
    for city in CITIES:
        time.sleep(1.1)
        q = urllib.parse.urlencode({'q': f'barangay hall {city}', 'format': 'jsonv2', 'countrycodes': 'ph', 'limit': 30, 'addressdetails': 1})
        try:
            hits = get(f'https://nominatim.openstreetmap.org/search?{q}', timeout=30)
        except Exception as error:  # noqa: BLE001
            print(city, 'error', error, file=sys.stderr, flush=True)
            continue
        kept = 0
        for hit in hits:
            key = f"{hit['osm_type']}/{hit['osm_id']}"
            name = hit.get('name') or ''
            if key in done or kept >= 3 or not re.search(r'\b(barangay|brgy|bgy)\b', name, re.I):
                continue
            addr = hit.get('address', {})
            city_name = addr.get('city') or addr.get('town') or addr.get('municipality') or ''
            bgy_osm = addr.get('quarter') or addr.get('village') or addr.get('suburb') or addr.get('neighbourhood') or ''
            hall = norm(name)
            codes = [c for c, n in cities.items() if norm(n) == norm(city_name)] if city_name else []
            if not hall or len(codes) != 1 or norm(bgy_osm) != hall:
                continue
            matches = [c for c, (n, parent) in names.items() if parent == codes[0] and norm(n) == hall]
            if len(matches) != 1:
                continue
            w.writerow({'osm': key, 'name': name, 'lat': hit['lat'], 'lon': hit['lon'], 'region': addr.get('region') or addr.get('state') or '',
                        'osm_city': city_name, 'osm_barangay': bgy_osm, 'expected_city_code': codes[0], 'expected_barangay_code': matches[0],
                        'status': 'hall name and Nominatim barangay agree (targeted search)'})
            f.flush()
            done.add(key)
            kept += 1
            added += 1
        print(city.encode('ascii', 'replace').decode(), 'hits', len(hits), 'kept', kept, file=sys.stderr, flush=True)
print('added', added)
