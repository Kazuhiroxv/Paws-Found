"""
Builds reference pins whose truth does not come from the polygons under test.

Barangay halls and town halls named in OpenStreetMap, cross-checked against
Nominatim's address for the same point. Names resolve to PSGC codes using only
the dataset's attribute table, never its geometry. Output is a CSV for a person
to review; `status` says what was cross-checked.
"""
import csv
import glob
import json
import os
import random
import re
import sys
import time
import unicodedata
import urllib.parse
import urllib.request

ROOT = r'C:\Projects\paws-v2-phase0-evidence'
UA = {'User-Agent': 'paws-found-phase0-spike/1.0 (academic project)'}


def get(url, data=None, timeout=200):
    req = urllib.request.Request(url, data=data, headers=UA)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.load(r)


def norm(text):
    text = unicodedata.normalize('NFKD', text or '').encode('ascii', 'ignore').decode().lower()
    text = re.sub(r'\b(barangay|brgy|bgy|hall|session|covered|court|city of|city|municipality of|municipal|'
                  r'town|poblacion of|of|the|new|sta|santa|sto|santo|san|gym|multi|purpose|building|bldg)\b\.?',
                  lambda m: {'sta': 'santa', 'santa': 'santa', 'sto': 'santo', 'santo': 'santo',
                             'san': 'san', 'new': 'new'}.get(m.group(1), ''), text)
    return re.sub(r'[^a-z0-9]+', ' ', text).strip()


# Attribute table only: names and codes.
names = {}
for path in glob.glob(os.path.join(ROOT, r'data\x\geojson\municities\medres\*.json')):
    with open(path, encoding='utf-8') as f:
        for feat in json.load(f)['features']:
            p = feat['properties']
            names[p['adm4_psgc']] = (p['adm4_en'], p['adm3_psgc'])
cities = {}
for path in glob.glob(os.path.join(ROOT, r'data\x\geojson\provdists\medres\*.json')):
    with open(path, encoding='utf-8') as f:
        for feat in json.load(f)['features']:
            p = feat['properties']
            cities[p['adm3_psgc']] = p.get('adm3_en', '')
print(len(names), 'barangay names;', len(cities), 'city names', file=sys.stderr)

# One country-wide query timed out, so ask a dozen spread-out boxes instead
# (south, west, north, east): Luzon, the Visayas and Mindanao.
BOXES = [(14.35, 120.90, 14.78, 121.15), (16.30, 120.50, 16.50, 120.70), (18.10, 120.50, 18.30, 120.70),
         (15.10, 120.50, 15.60, 121.10), (13.60, 121.00, 14.20, 121.70), (13.05, 123.60, 13.70, 123.95),
         (10.60, 122.40, 10.80, 122.65), (10.20, 123.75, 10.45, 124.00), (11.15, 124.90, 11.30, 125.05),
         (7.00, 125.45, 7.20, 125.70), (8.40, 124.55, 8.55, 124.75), (6.85, 122.00, 7.05, 122.20),
         (9.70, 118.65, 9.85, 118.80), (6.05, 125.10, 6.20, 125.25)]
raw_path = os.path.join(ROOT, 'data', 'overpass-halls.json')
if not os.path.exists(raw_path):
    collected = {}
    for s, w, n, e in BOXES:
        box = f'({s},{w},{n},{e})'
        query = f"""[out:json][timeout:45];
(nwr["amenity"="townhall"]{box};
 nwr["office"="government"]["name"~"Hall",i]{box};
 nwr["building"="government"]["name"~"(Barangay|Brgy)",i]{box};);
out center tags;"""
        for endpoint in ('https://overpass.kumi.systems/api/interpreter',
                         'https://overpass.private.coffee/api/interpreter',
                         'https://overpass-api.de/api/interpreter'):
            try:
                found = get(endpoint, urllib.parse.urlencode({'data': query}).encode(), timeout=70)
                for el in found['elements']:
                    collected[(el['type'], el['id'])] = el
                print(box, len(found['elements']), file=sys.stderr, flush=True)
                break
            except Exception as error:  # noqa: BLE001 - try this box again, then move on
                print(box, 'retry', error, file=sys.stderr, flush=True)
                time.sleep(3)
        time.sleep(5)
    with open(raw_path, 'w', encoding='utf-8') as f:
        json.dump({'elements': list(collected.values())}, f)
with open(raw_path, encoding='utf-8') as f:
    elements = json.load(f)['elements']
print(len(elements), 'halls from OSM', file=sys.stderr)

random.seed(120)
random.shuffle(elements)
out = []
seen_regions = {}
checked = 0
for el in elements:
    if len(out) >= 80 or checked >= 400:
        break
    lat = el.get('lat') or el.get('center', {}).get('lat')
    lon = el.get('lon') or el.get('center', {}).get('lon')
    name = el.get('tags', {}).get('name', '')
    if lat is None or not name:
        continue
    checked += 1
    time.sleep(1.1)   # Nominatim: at most one request a second
    try:
        rev = get(f'https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&addressdetails=1&lat={lat}&lon={lon}', timeout=30)
    except Exception as error:  # noqa: BLE001
        print('nominatim error', error, file=sys.stderr)
        continue
    addr = rev.get('address', {})
    region = addr.get('state') or addr.get('region') or ''
    if seen_regions.get(region, 0) >= 10:
        continue
    city_name = addr.get('city') or addr.get('town') or addr.get('municipality') or ''
    bgy_osm = addr.get('quarter') or addr.get('village') or addr.get('suburb') or addr.get('neighbourhood') or ''
    city_codes = [c for c, n in cities.items() if norm(n) == norm(city_name)] if city_name else []
    is_barangay = bool(re.match(r'(barangay|brgy|bgy)\b', name, re.I))
    expected_city = city_codes[0] if len(city_codes) == 1 else ''
    expected_bgy = ''
    status = ''
    if is_barangay and expected_city:
        hall = norm(name)
        matches = [c for c, (n, parent) in names.items() if parent == expected_city and norm(n) == hall]
        if len(matches) == 1 and norm(bgy_osm) == hall:
            expected_bgy, status = matches[0], 'hall name and Nominatim barangay agree'
        elif len(matches) == 1:
            expected_bgy, status = matches[0], f'hall name only (Nominatim: {bgy_osm!r})'
    elif not is_barangay and expected_city and norm(name) == norm(city_name):
        status = 'town hall name and Nominatim city agree'
    if not status:
        continue
    seen_regions[region] = seen_regions.get(region, 0) + 1
    out.append({'osm': f"{el['type']}/{el['id']}", 'name': name, 'lat': lat, 'lon': lon, 'region': region,
                'osm_city': city_name, 'osm_barangay': bgy_osm, 'expected_city_code': expected_city,
                'expected_barangay_code': expected_bgy, 'status': status})
    print(len(out), name, '|', city_name, '|', status, file=sys.stderr, flush=True)

with open(os.path.join(ROOT, 'spike', 'reference_pins.csv'), 'w', newline='', encoding='utf-8') as f:
    w = csv.DictWriter(f, fieldnames=list(out[0]))
    w.writeheader()
    w.writerows(out)
print('wrote', len(out), 'checked', checked)
