"""
Turns the PSGC-coded GeoJSON into SQL load files and test points, and checks
that its codes join to V1's reference tables. Nothing here touches a database.
"""
import collections
import csv
import glob
import json
import os
import random

ROOT = r'C:\Projects\paws-v2-phase0-evidence'
DATA = os.path.join(ROOT, 'data', 'x', 'geojson')
OUT = os.path.join(ROOT, 'spike', 'build')
REPO = r'C:\Projects\paws-and-found'
os.makedirs(OUT, exist_ok=True)
random.seed(120)


def code10(value):
    return str(value).zfill(10)


def rings_wkt(rings):
    return ','.join('(' + ','.join(f'{x:.7f} {y:.7f}' for x, y, *_ in ring) + ')' for ring in rings)


def wkt(geom):
    if geom['type'] == 'Polygon':
        return f"POLYGON({rings_wkt(geom['coordinates'])})"
    if geom['type'] == 'MultiPolygon':
        return 'MULTIPOLYGON(' + ','.join('(' + rings_wkt(p) + ')' for p in geom['coordinates']) + ')'
    raise ValueError(geom['type'])


def polys(geom):
    return [geom['coordinates']] if geom['type'] == 'Polygon' else geom['coordinates']


def in_ring(x, y, ring):
    inside = False
    j = len(ring) - 1
    for i in range(len(ring)):
        xi, yi = ring[i][0], ring[i][1]
        xj, yj = ring[j][0], ring[j][1]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            inside = not inside
        j = i
    return inside


def in_geom(x, y, geom):
    for poly in polys(geom):
        if in_ring(x, y, poly[0]) and not any(in_ring(x, y, hole) for hole in poly[1:]):
            return True
    return False


def sample_inside(geom):
    pts = [p for poly in polys(geom) for p in poly[0]]
    x0, x1 = min(p[0] for p in pts), max(p[0] for p in pts)
    y0, y1 = min(p[1] for p in pts), max(p[1] for p in pts)
    for _ in range(4000):
        x, y = random.uniform(x0, x1), random.uniform(y0, y1)
        if in_geom(x, y, geom):
            return x, y
    return None


def esc(text):
    return (text or '').replace('\\', '\\\\').replace("'", "''")


stats = {}
barangays = {}
for res in ('medres', 'hires'):
    count = verts = 0
    levels = collections.Counter()
    sources = collections.Counter()
    types = collections.Counter()
    with open(os.path.join(OUT, f'bgy_{res}.sql'), 'w', encoding='utf-8') as f:
        for path in sorted(glob.glob(os.path.join(DATA, 'municities', res, '*.json'))):
            with open(path, encoding='utf-8') as src:
                doc = json.load(src)
            for feat in doc['features']:
                p, g = feat['properties'], feat['geometry']
                if g is None:
                    continue
                count += 1
                levels[p.get('geo_level')] += 1
                sources[p.get('geom_src')] += 1
                types[g['type']] += 1
                verts += sum(len(r) for poly in polys(g) for r in poly)
                code, city = code10(p['adm4_psgc']), code10(p['adm3_psgc'])
                f.write(f"INSERT INTO bgy_{res}__FLAVOR__ VALUES ('{code}','{city}','{esc(p['adm4_en'])}',"
                        f"'{p.get('geom_src') or ''}',ST_GeomFromText('{wkt(g)}'__SRID__));\n")
                if res == 'hires':
                    barangays[code] = (city, p['adm4_en'], g)
    stats[f'bgy_{res}'] = {'features': count, 'vertices': verts, 'levels': dict(levels), 'sources': dict(sources),
                           'types': dict(types)}
    count = verts = 0
    with open(os.path.join(OUT, f'city_{res}.sql'), 'w', encoding='utf-8') as f:
        for path in sorted(glob.glob(os.path.join(DATA, 'provdists', res, '*.json'))):
            with open(path, encoding='utf-8') as src:
                doc = json.load(src)
            for feat in doc['features']:
                p, g = feat['properties'], feat['geometry']
                if g is None:
                    continue
                count += 1
                verts += sum(len(r) for poly in polys(g) for r in poly)
                f.write(f"INSERT INTO city_{res}__FLAVOR__ VALUES ('{code10(p['adm3_psgc'])}','{esc(p.get('adm3_en'))}',"
                        f"ST_GeomFromText('{wkt(g)}'__SRID__));\n")
    stats[f'city_{res}'] = {'features': count, 'vertices': verts}

# ----- PSGC joins to V1's reference data (attribute check, no geometry)
with open(os.path.join(REPO, 'database', 'reference', 'ph-cities.csv'), encoding='utf-8') as f:
    rows = [r for r in csv.reader(line for line in f if not line.startswith('#'))]
header = rows[0]
v1 = {r[header.index('city_code')]: r[header.index('city_name')] for r in rows[1:]}
data_cities = {city for city, _, _ in barangays.values()}
city_doc = {}
for path in glob.glob(os.path.join(DATA, 'provdists', 'medres', '*.json')):
    with open(path, encoding='utf-8') as src:
        for feat in json.load(src)['features']:
            city_doc[code10(feat['properties']['adm3_psgc'])] = feat['properties'].get('adm3_en')
missing_in_data = sorted(set(v1) - set(city_doc))
missing_in_v1 = sorted(set(city_doc) - set(v1))
names_differ = [(c, v1[c], city_doc[c]) for c in sorted(set(v1) & set(city_doc)) if v1[c].lower() != (city_doc[c] or '').lower()]
stats['psgc_join'] = {
    'v1_cities': len(v1), 'dataset_cities': len(city_doc), 'joined': len(set(v1) & set(city_doc)),
    'v1_not_in_dataset': len(missing_in_data), 'dataset_not_in_v1': len(missing_in_v1),
    'sample_v1_not_in_dataset': [(c, v1[c]) for c in missing_in_data[:12]],
    'sample_dataset_not_in_v1': [(c, city_doc[c]) for c in missing_in_v1[:12]],
    'name_differences': len(names_differ), 'sample_name_differences': names_differ[:12],
    'barangays_unique': len(barangays), 'cities_with_barangays': len(data_cities),
    'dataset_cities_without_barangays': len(set(city_doc) - data_cities),
}

# ----- random points: uniformly chosen barangay, then a point inside its
# high-resolution shape, tested with a ray cast independent of any database.
codes = sorted(barangays)
points = []
while len(points) < 1000:
    code = random.choice(codes)
    city, _, geom = barangays[code]
    pt = sample_inside(geom)
    if pt:
        points.append((f'{pt[0]:.7f}', f'{pt[1]:.7f}', code, city))
with open(os.path.join(ROOT, 'spike', 'random_points.csv'), 'w', newline='', encoding='utf-8') as f:
    w = csv.writer(f)
    w.writerow(['lon', 'lat', 'barangay', 'city'])
    w.writerows(points)
# ...and points that should miss or land anywhere: the whole bounding box.
with open(os.path.join(ROOT, 'spike', 'box_points.csv'), 'w', newline='', encoding='utf-8') as f:
    w = csv.writer(f)
    w.writerow(['lon', 'lat'])
    for _ in range(300):
        w.writerow([f'{random.uniform(116.9, 126.6):.7f}', f'{random.uniform(4.6, 19.6):.7f}'])

# ----- 5,000 synthetic reports, for the distance query and the embedding spike:
# weighted to Metro Manila and big cities, so 15 km gates are not unrealistically empty.
ncr = [c for c in codes if c.startswith('13')]
reports = []
while len(reports) < 5000:
    code = random.choice(ncr) if random.random() < 0.4 else random.choice(codes)
    pt = sample_inside(barangays[code][2])
    if pt:
        reports.append((len(reports) + 1, random.choices(['dog', 'cat', 'other'], [60, 35, 5])[0],
                        random.choice(['lost', 'found']), random.randint(0, 364), f'{pt[0]:.7f}', f'{pt[1]:.7f}'))
with open(os.path.join(OUT, 'reports.csv'), 'w', newline='', encoding='utf-8') as f:
    csv.writer(f).writerows(reports)

with open(os.path.join(ROOT, 'spike', 'data_stats.json'), 'w', encoding='utf-8') as f:
    json.dump(stats, f, indent=1)
print(json.dumps(stats, indent=1)[:3500])
