"""
What V2's SQL can rely on, per engine. Runs each image once in Docker, imports
schema.sql and seed.sql, and records behaviour as facts rather than pass or fail:
a difference is the finding.

    python db_portability.py mysql:8.4 mysql:9.4 mariadb:10.5 ...
"""
import json
import os
import re
import subprocess
import sys
import time

REPO = os.environ.get('PAWS_REPO', os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.environ.get('PAWS_PORTABILITY_OUT', 'db_portability.json')
PW = 'portability'

# name -> (setup statements, query). A failing statement is recorded as its error.
PROBES = {
    # Authentication-sensitive comparison: V1 relies on the column collation.
    'email_case_insensitive': ('', "SELECT COUNT(*) FROM users WHERE email = 'MARIA.SANTOS@EXAMPLE.COM'"),
    'email_trailing_space_equal': ('', "SELECT COUNT(*) FROM users WHERE email = 'maria.santos@example.com '"),
    # Search behaviour.
    'search_accent_insensitive': ('', "SELECT COUNT(*) FROM ph_cities WHERE city_name LIKE '%las pinas%'"),
    'search_case_insensitive': ('', "SELECT COUNT(*) FROM ph_cities WHERE city_name LIKE '%LAS PIÑAS%'"),
    'city_sort_first_enye': ('', "SELECT city_name FROM ph_cities WHERE city_name LIKE 'Pe%' ORDER BY city_name LIMIT 1"),
    # Date and time.
    'timestamp_format_utc': ("SET time_zone = '+00:00'", "SELECT CAST(FROM_UNIXTIME(1762214400) AS CHAR)"),
    'timestamp_column_format': ("SET time_zone = '+00:00'", "SELECT created_at FROM users ORDER BY user_id LIMIT 1"),
    'time_zone_offset_works': ("SET time_zone = '+08:00'", "SELECT CAST(FROM_UNIXTIME(1762214400) AS CHAR)"),
    'date_format': ('', "SELECT DATE_FORMAT('2026-11-04 01:02:03', '%Y-%m')"),
    'timestampdiff': ('', "SELECT TIMESTAMPDIFF(SECOND, '2026-11-04 00:00:00', DATE_ADD('2026-11-04 00:00:00', INTERVAL 90 SECOND))"),
    # Constraints and generated columns.
    'check_constraints_defined': ('', "SELECT COUNT(*) FROM information_schema.check_constraints WHERE constraint_schema = DATABASE()"),
    'check_constraint_enforced': ('', "UPDATE users SET admin_level = 'manager' WHERE role = 'user' LIMIT 1"),
    'full_name_generated': ('', "SELECT full_name FROM users ORDER BY user_id LIMIT 1"),
    'strict_sql_mode': ('', "SELECT @@sql_mode"),
    'default_collation_of_email': ('', "SELECT collation_name FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'users' AND column_name = 'email'"),
    # V1 statements that are dialect-specific.
    'last_insert_id_expr': ('CREATE TEMPORARY TABLE t1 (id INT PRIMARY KEY, n INT); INSERT INTO t1 VALUES (1, 5); UPDATE t1 SET n = LAST_INSERT_ID(n + 1) WHERE id = 1',
                            'SELECT LAST_INSERT_ID()'),
    'insert_ignore': ('CREATE TEMPORARY TABLE t2 (id INT PRIMARY KEY); INSERT IGNORE INTO t2 VALUES (1), (1)', 'SELECT COUNT(*) FROM t2'),
    # The suspected V1 rate-limit bug: the same statement shape as api/tokens.php:178-181,
    # starting from a row whose window expired. A count of 1 means the window reset.
    'rate_limit_upsert_count_after_expiry': (
        "CREATE TEMPORARY TABLE t3 (k INT PRIMARY KEY, window_started_at DATETIME, attempt_count INT); "
        "INSERT INTO t3 VALUES (1, '2020-01-01 00:00:00', 9); "
        "INSERT INTO t3 VALUES (1, NOW(), 1) ON DUPLICATE KEY UPDATE "
        "window_started_at = IF(window_started_at < DATE_SUB(NOW(), INTERVAL 60 SECOND), NOW(), window_started_at), "
        "attempt_count = IF(window_started_at < DATE_SUB(NOW(), INTERVAL 60 SECOND), 1, attempt_count + 1)",
        'SELECT attempt_count FROM t3'),
    # Spatial functions used or proposed. The polygon is a 1 x 1 box.
    'st_contains_inside': ('', "SELECT ST_Contains(ST_GeomFromText('POLYGON((0 0,1 0,1 1,0 1,0 0))'), ST_GeomFromText('POINT(0.5 0.5)'))"),
    'st_contains_outside': ('', "SELECT ST_Contains(ST_GeomFromText('POLYGON((0 0,1 0,1 1,0 1,0 0))'), ST_GeomFromText('POINT(2 2)'))"),
    'mbrcontains': ('', "SELECT MBRContains(ST_GeomFromText('POLYGON((0 0,1 0,1 1,0 1,0 0))'), ST_GeomFromText('POINT(0.5 0.5)'))"),
    'st_distance_sphere_manila_cebu_m': ('', "SELECT ROUND(ST_Distance_Sphere(ST_GeomFromText('POINT(120.9842 14.5995)'), ST_GeomFromText('POINT(123.8854 10.3157)')))"),
    'st_isvalid': ('', "SELECT ST_IsValid(ST_GeomFromText('POLYGON((0 0,1 1,1 0,0 1,0 0))'))"),
    'st_geomfromgeojson': ('', "SELECT ST_AsText(ST_GeomFromGeoJSON('{\"type\":\"Point\",\"coordinates\":[121,14]}'))"),
    'srid_4326_axis_order_option': ('', "SELECT ST_X(ST_GeomFromText('POINT(121 14)', 4326, 'axis-order=long-lat'))"),
    'srid_4326_plain_x': ('', "SELECT ST_X(ST_GeomFromText('POINT(14 121)', 4326))"),
    'spatial_index_column_syntax_mysql': ('', "CREATE TEMPORARY TABLE t4 (g GEOMETRY NOT NULL SRID 0) ENGINE=InnoDB"),
    'spatial_index_column_syntax_mariadb': ('', "CREATE TEMPORARY TABLE t5 (g GEOMETRY REF_SYSTEM_ID=0 NOT NULL) ENGINE=InnoDB"),
    # Vector features V2 considered.
    'vector_type': ('', "CREATE TEMPORARY TABLE t6 (v VECTOR(3))"),
    'mysql_distance': ('', "SELECT DISTANCE(STRING_TO_VECTOR('[1,0]'), STRING_TO_VECTOR('[0,1]'), 'COSINE')"),
    'mariadb_vec_distance': ('', "SELECT VEC_DISTANCE_COSINE(VEC_FromText('[1,0]'), VEC_FromText('[0,1]'))"),
    # What the proposed V2 tables would use.
    'json_type': ('', "CREATE TEMPORARY TABLE t7 (j JSON)"),
    'generated_unique_one_open': (
        "CREATE TEMPORARY TABLE t8 (id INT PRIMARY KEY, report_id INT, st VARCHAR(10), "
        "open_report_id INT GENERATED ALWAYS AS (IF(st = 'pending', report_id, NULL)) STORED, UNIQUE KEY (open_report_id)); "
        "INSERT INTO t8 (id, report_id, st) VALUES (1, 7, 'pending'), (2, 7, 'approved'), (3, 7, 'approved')",
        "INSERT INTO t8 (id, report_id, st) VALUES (4, 7, 'pending')"),
    'window_functions': ('', "SELECT ROW_NUMBER() OVER (ORDER BY v) FROM (SELECT 1 v) d"),
    'percentile_cont': ('', "SELECT PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY v) OVER () FROM (SELECT 1 v UNION SELECT 3) d LIMIT 1"),
}


def run(cmd, **kw):
    return subprocess.run(cmd, capture_output=True, text=True, encoding='utf-8', errors='replace', **kw)


def engine(image):
    client = 'mariadb' if image.startswith('mariadb') else 'mysql'
    name = 'paws-portability-' + re.sub(r'\W+', '-', image)
    run(['docker', 'rm', '-f', name])
    started = run(['docker', 'run', '-d', '--name', name, '-e', f'MYSQL_ROOT_PASSWORD={PW}', image])
    if started.returncode:
        raise RuntimeError(started.stderr)
    facts = {'image': image}
    try:
        for _ in range(150):
            logs = run(['docker', 'logs', name])
            if 'ready for connections' in logs.stdout + logs.stderr and 'port: 3306' in logs.stdout + logs.stderr:
                if run(['docker', 'exec', name, client, '-uroot', f'-p{PW}', '-e', 'SELECT 1']).returncode == 0:
                    break
            time.sleep(2)
        base = ['docker', 'exec', '-i', name, client, '-uroot', f'-p{PW}', '--default-character-set=utf8mb4']
        for label, rel in (('schema_import', 'database/schema.sql'), ('seed_import', 'database/seed.sql')):
            with open(os.path.join(REPO, rel), encoding='utf-8') as f:
                done = run(base, input=f.read())
            facts[label] = 'ok' if done.returncode == 0 else done.stderr.strip()[-300:]
        for key, (setup, query) in PROBES.items():
            statement = (setup + '; ' if setup else '') + query
            out = run(base + ['-N', '-B', 'pawsandfound', '-e', statement])
            lines = [line for line in out.stderr.splitlines() if 'Using a password' not in line]
            facts[key] = out.stdout.strip() if out.returncode == 0 and out.stdout.strip() else ('(ran, no rows)' if out.returncode == 0 else 'ERROR: ' + (lines[-1] if lines else '')[:160])
        facts['version'] = run(base + ['-N', '-B', '-e', 'SELECT VERSION()']).stdout.strip()
        facts['tables'] = run(base + ['-N', '-B', '-e', "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='pawsandfound'"]).stdout.strip()
        facts['reports'] = run(base + ['-N', '-B', 'pawsandfound', '-e', 'SELECT COUNT(*) FROM pet_reports']).stdout.strip()
    finally:
        run(['docker', 'rm', '-f', name])
    return facts


results = []
for image in sys.argv[1:]:
    results.append(engine(image))
    print(image, 'done', flush=True)
with open(OUT, 'w', encoding='utf-8') as f:
    json.dump(results, f, indent=1, ensure_ascii=False)
keys = list(results[0])
for key in keys:
    values = [str(r.get(key)) for r in results]
    marker = '  ' if len(set(values)) == 1 else '* '
    print(marker + key)
    for r, value in zip(results, values):
        print(f"     {r['image']:<16} {value[:120]}")
