import csv
import glob
import json
import collections

pins = list(csv.DictReader(open('reference_pins.csv', encoding='utf-8')))
print('pins', len(pins), 'with barangay', sum(1 for p in pins if p['expected_barangay_code']),
      'two-source', sum(1 for p in pins if 'agree' in p['status'] and p['expected_barangay_code']),
      'town hall', sum(1 for p in pins if not p['expected_barangay_code']))
print('regions', collections.Counter(p['region'] for p in pins).most_common(25))
print('cities', len({p['expected_city_code'] for p in pins}))

for f in sorted(glob.glob('results/*geo*.json')):
    r = json.load(open(f, encoding='utf-8'))
    print('==', f.split('\\')[-1], r['version'], r['limits']['php_cpus'], r['limits']['db_cpus'], 'invalid', r.get('invalid_geometry') if isinstance(r.get('invalid_geometry'), str) else r.get('invalid_shapes'))
    sz = r['size_mb']
    print('   MB', {k: round(sz[k]['data'] + sz[k]['index'], 1) for k in ('bgy_hires', 'bgy_medres', 'city_hires', 'city_medres')})
    for key in ('geo', 'geo_tx'):
        g = r[key]
        errs = g.get('read_errors') or {}
        print('  ', key, 'read errors', {k: v['count'] for k, v in errs.items()} if errs else 0)
        for name, v in g['variants'].items():
            a, c = v['random'], v['reference']
            print(f"     {name:<28} {v['plan']['type']}/{v['plan']['key']} p50={a['p50_ms']:<6} p95={a['p95_ms']:<6} p99={a['p99_ms']:<7} max={a['max_ms']:<7} bgy={a['barangay_correct']} city={a['city_correct']} none={a['no_match']} multi={a['multiple']} | ref city {c['city_correct']}/{c['city_total']} bgy {c['barangay_correct']}/{c['barangay_total']} 2src {c['barangay_two_source_correct']}/{c['barangay_two_source_total']}")
        n, ci, d = g['no_index_medres'], g['city_medres'], g['distance_15km']
        print(f"     no index p50={n['p50_ms']} p95={n['p95_ms']} | city medres p95={ci['p95_ms']} correct={ci['correct']} | 15km p50={d['p50_ms']} p95={d['p95_ms']} max={d['max_ms']} found med/max={d['median_found']}/{d['max_found']} key={d['plan_key']}")
g = json.load(open('results/mysql-8-4-geo-1cpu.json', encoding='utf-8'))['geo']['variants']['barangay hires, Cartesian']['reference']
print('misses (hires):')
for m in g['misses']:
    print('  ', str(m).encode('ascii', 'replace').decode()[:120])
m2 = json.load(open('results/mysql-8-4-geo-1cpu.json', encoding='utf-8'))['geo']['variants']['barangay medres, Cartesian']['reference']
print('medres ref', m2['city_correct'], m2['city_total'], m2['barangay_correct'], m2['barangay_total'], m2['barangay_two_source_correct'], m2['barangay_two_source_total'])
