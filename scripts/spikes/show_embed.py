import glob
import json

for f in sorted(glob.glob('results/*embed*.json')):
    r = json.load(open(f, encoding='utf-8'))
    print(f.split('\\')[-1], r['version'], 'php cpus', r['limits']['php_cpus'], 'db cpus', r['limits']['db_cpus'], 'size', r['embedding_size_mb'])
    for e in r['embed']:
        if e.get('verify_run'):
            print(f"   VERIFY {e['dims']} {e['scenario']} ranking matched a full sort {e.get('verified')}/{e.get('verified_total')} errors={e.get('errors')}")
            continue
        if not e.get('n'):
            print(f"   {e['dims']} {e['scenario']} tx={e.get('tx')} NO SUCCESSES errors={e.get('errors')} {str(e.get('first_error') or e.get('error'))[:80]}")
            continue
        print(f"   {e['dims']:>4} {e['scenario']:<13} buf={str(e['buffered'])[0]} tx={str(e['tx'])[0]} p50={e['p50_ms']:>8} p95={e['p95_ms']:>8} "
              f"max={e['max_ms']:>8} cand={e['candidates_median']}/{e['candidates_max']} peakMB={e['peak_memory_mb']} n={e['n']} errors={e['errors']} self1st={e['self_ranked_first']}")
