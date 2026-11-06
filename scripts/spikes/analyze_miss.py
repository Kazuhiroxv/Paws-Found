"""The one barangay miss: where the pin sits relative to the shapes, at both resolutions."""
import csv
import glob
import json
import math

pin = next(r for r in csv.DictReader(open('reference_pins.csv', encoding='utf-8')) if r['name'] == 'Barangay 90 Hall')
x, y = float(pin['lon']), float(pin['lat'])
print({k: pin[k] for k in ('osm', 'name', 'lat', 'lon', 'osm_city', 'osm_barangay', 'expected_city_code', 'expected_barangay_code', 'status')})


def in_ring(px, py, ring):
    inside = False
    j = len(ring) - 1
    for i in range(len(ring)):
        xi, yi, xj, yj = ring[i][0], ring[i][1], ring[j][0], ring[j][1]
        if (yi > py) != (yj > py) and px < (xj - xi) * (py - yi) / (yj - yi) + xi:
            inside = not inside
        j = i
    return inside


def segment_m(px, py, a, b):
    k = math.cos(math.radians(py)) * 111320
    ax, ay, bx, by = (a[0] - px) * k, (a[1] - py) * 110540, (b[0] - px) * k, (b[1] - py) * 110540
    dx, dy = bx - ax, by - ay
    t = 0 if dx == dy == 0 else max(0, min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy)))
    return math.hypot(ax + t * dx, ay + t * dy)


for res, suffix in (('hires', '0.1'), ('medres', '0.01')):
    path = glob.glob(f'../data/x/geojson/municities/{res}/bgysubmuns-municity-831600000*.json')[0]
    features = json.load(open(path, encoding='utf-8'))['features']
    rows = []
    for f in features:
        g = f['geometry']
        polys = [g['coordinates']] if g['type'] == 'Polygon' else g['coordinates']
        inside = any(in_ring(x, y, p[0]) and not any(in_ring(x, y, h) for h in p[1:]) for p in polys)
        edge = min(segment_m(x, y, r[i], r[i + 1]) for p in polys for r in p for i in range(len(r) - 1))
        rows.append((inside, round(edge, 1), f['properties']['adm4_psgc'], f['properties']['adm4_en'], f['properties'].get('geom_src'), f['properties'].get('area_km2')))
    rows.sort(key=lambda r: (not r[0], r[1]))
    print(res, 'barangays in Tacloban:', len(rows))
    for r in rows[:5]:
        print('  inside' if r[0] else '  outside', 'distance to boundary m', r[1], r[2], r[3], r[4], 'km2', r[5])
    for r in rows:
        if r[3] in ('Barangay 90', 'Barangay 89', 'Barangay 88'):
            print('  named', 'inside' if r[0] else 'outside', r[1], r[2], r[3])
