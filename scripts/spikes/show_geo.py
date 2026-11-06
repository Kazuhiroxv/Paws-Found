import glob
import json
import sys

pattern = sys.argv[1] if len(sys.argv) > 1 else 'results/*geo*.json'
for f in sorted(glob.glob(pattern)):
    r = json.load(open(f, encoding='utf-8'))
    print('==', f.split('\\')[-1], r['version'], 'limits', r['limits']['php_cpus'], r['limits']['db_cpus'])
    print('   rows', r.get('rows'), 'invalid', r.get('invalid_geometry'))
    print('   load s', r.get('load_seconds'))
    print('   size MB', {k: v for k, v in r.get('size_mb', {}).items() if 'geo' not in k})
    for key in ('geo', 'geo_tx'):
        g = r.get(key)
        if not g:
            print('  ', key, 'MISSING', str(r.get(key + '_error'))[:300])
            continue
        print(f'   -- {key} tx={g.get("tx")} read_errors=', {k: (v['count'], v['first'][:90]) for k, v in (g.get('read_errors') or {}).items()})
        for name, v in g['variants'].items():
            if 'error' in v:
                print('     ', name, 'ERROR', v['error'][:160])
                continue
            a, b, c = v['random'], v['box'], v['reference']
            print(f"      {name:<28} plan={v['plan']['type']}/{v['plan']['key']}/{v['plan']['rows']} "
                  f"p50={a['p50_ms']} p95={a['p95_ms']} p99={a['p99_ms']} max={a['max_ms']} bgy={a['barangay_correct']}/{a['n']} city={a['city_correct']}/{a['n']} none={a['no_match']} multi={a['multiple']}")
            print(f"        box p95={b['p95_ms']} none={b['no_match']}/{b['n']}  ref city={c['city_correct']}/{c['city_total']} bgy={c['barangay_correct']}/{c['barangay_total']} two-source={c.get('barangay_two_source_correct')}/{c.get('barangay_two_source_total')}")
            for m in c['misses'][:6] if name.startswith('barangay hires, Cart') or name.startswith('barangay medres, Cart') else []:
                print('          miss', str(m).encode('ascii', 'replace').decode()[:110])
        print('      no index', g.get('no_index_medres'))
        print('      city medres', g.get('city_medres'))
        print('      distance', g.get('distance_15km'), 'check m', g.get('distance_check_m'))
