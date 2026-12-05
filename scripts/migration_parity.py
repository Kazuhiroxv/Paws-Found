"""
A fresh install and an upgraded install must end up the same database.

    python scripts/migration_parity.py        (npm run test:migrations)

For each engine — the Docker images in PAWS_PARITY_IMAGES (default MySQL 8.4,
MySQL 9.4 and MariaDB 10.11) and, with PAWS_PARITY_XAMPP=1, XAMPP's MariaDB (scratch databases, never
`pawsandfound`) — it builds two databases:

    upgrade   production's schema and seed at 2947a43, then 008, 009, 010, 011,
              012, 013, then 013 again (a migration must survive being run twice)
    fresh     today's schema.sql + seed.sql

and requires them to agree: identical table structure, identical reference
rows (areas, cities, colours, listed breeds), the same counts, every seeded
location coded, and "Las Piñas" stored as UTF-8.

A third database per engine, `guard`, is built to 012 and tests 013's refusal:
with one report's assigned_staff_id set, 013 must stop before changing
anything (column, key, value and schema_migrations untouched); with it cleared,
013 must succeed.

Correction 3A (PSGC9); 010 since Correction 4, 011 since 5, 012 since 6, 013
since the schema freeze. Never touches Railway; needs Docker for the MySQL half.

The migrations are fed EXACTLY as committed, with the target database chosen
by the client (`mysql ... <database> < file`), as on Railway: they have no USE
line, so nothing is rewritten. Only the two baseline files (schema.sql and
seed.sql, which create `pawsandfound` themselves) are renamed on the way in.
"""
import os
import re
import subprocess
import sys
import tempfile
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASELINE = '2947a43'   # what production runs
MARIADB = [r'C:\xampp\mysql\bin\mysql.exe', '-uroot', '-P3307', '-h127.0.0.1',
           '--default-character-set=utf8mb4']
MARIADB_DUMP = [r'C:\xampp\mysql\bin\mysqldump.exe', '-uroot', '-P3307', '-h127.0.0.1',
                '--no-data', '--skip-dump-date', '--skip-comments']

FACTS = """SELECT CONCAT_WS(' | ',
  (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE()),
  (SELECT COUNT(*) FROM information_schema.table_constraints
    WHERE table_schema = DATABASE() AND constraint_type = 'FOREIGN KEY'),
  (SELECT GROUP_CONCAT(version ORDER BY version) FROM schema_migrations),
  (SELECT GROUP_CONCAT(CONCAT(area_type, '=', n) ORDER BY area_type)
     FROM (SELECT area_type, COUNT(*) n FROM ph_areas GROUP BY area_type) t),
  (SELECT COUNT(*) FROM ph_cities),
  (SELECT COUNT(*) FROM pet_colours),
  (SELECT COUNT(*) FROM pet_breeds WHERE is_listed),
  (SELECT COUNT(*) FROM locations WHERE city_code IS NULL),
  (SELECT HEX(city_name) FROM ph_cities WHERE city_code = '1380200000'),
  (SELECT GROUP_CONCAT(CONCAT(publication_status, '/', status, '=', n) ORDER BY publication_status, status)
     FROM (SELECT publication_status, status, COUNT(*) n FROM pet_reports
            GROUP BY publication_status, status) p),
  (SELECT GROUP_CONCAT(CONCAT_WS(':', report_id, actor_user_id, IFNULL(previous_state, '-'), new_state)
                       ORDER BY report_id, log_id) FROM publication_logs),
  (SELECT COUNT(*) FROM status_logs WHERE report_id = 9 AND new_status = 'closed'),
  (SELECT COUNT(*) FROM match_claims),
  (SELECT COUNT(*) FROM user_sessions),
  (SELECT COUNT(*) FROM user_activity_logs),
  (SELECT GROUP_CONCAT(CONCAT(role, '/', IFNULL(admin_level, '-'), '=', n) ORDER BY role, admin_level)
     FROM (SELECT role, admin_level, COUNT(*) n FROM users GROUP BY role, admin_level) a),
  (SELECT COUNT(*) FROM information_schema.table_constraints
    WHERE table_schema = DATABASE() AND constraint_type = 'CHECK'))"""
REFERENCE = """SELECT CONCAT_WS('|', area_code, area_name, area_type) FROM ph_areas ORDER BY 1;
SELECT CONCAT_WS('|', city_code, area_code, city_name, is_city) FROM ph_cities ORDER BY 1;
SELECT CONCAT_WS('|', colour_code, colour_name, sort_order) FROM pet_colours ORDER BY 1;
SELECT CONCAT_WS('|', c.category_code, b.breed_name) FROM pet_breeds b
  JOIN pet_categories c ON c.category_id = b.category_id WHERE b.is_listed ORDER BY 1;"""

results = []
MIGRATIONS = set()   # basenames of the migration files: fed unchanged, database chosen by the client


def check(name, ok, detail=''):
    results.append(ok)
    print(f'{"PASS" if ok else "FAIL"}  {name}' + (f'  ({detail})' if detail else ''))


def files(folder):
    """The SQL each path imports, written to `folder`, in order."""
    def save(name, text):
        path = os.path.join(folder, name)
        with open(path, 'w', encoding='utf-8', newline='\n') as out:
            out.write(text)
        return path

    def show(path):
        return subprocess.run(['git', 'show', f'{BASELINE}:{path}'], cwd=ROOT, capture_output=True,
                              text=True, encoding='utf-8', check=True).stdout

    def current(path):
        with open(os.path.join(ROOT, path), encoding='utf-8') as source:
            return source.read()

    upgrade = [save('a-schema.sql', show('database/schema.sql')),
               save('b-seed.sql', show('database/seed.sql')),
               save('c-008.sql', current('database/migrations/008_split_user_names.sql')),
               save('d-009.sql', current('database/migrations/009_report_reference_data.sql')),
               save('g-010.sql', current('database/migrations/010_report_publication_workflow.sql')),
               save('h-011.sql', current('database/migrations/011_session_activity_logging.sql')),
               save('i-012.sql', current('database/migrations/012_admin_privilege_levels.sql')),
               save('j-013.sql', current('database/migrations/013_remove_unused_staff_assignment.sql')),
               save('k-014.sql', current('database/migrations/014_report_revisions.sql')),
               save('l-015.sql', current('database/migrations/015_city_boundaries.sql')),
               save('m-016.sql', current('database/migrations/016_ai_foundation.sql')),
               save('n-017.sql', current('database/migrations/017_push_subscriptions.sql')),
               save('o-018.sql', current('database/migrations/018_saved_searches.sql')),
               save('p-019.sql', current('database/migrations/019_sms_alerts.sql')),
               save('q-020.sql', current('database/migrations/020_photo_pet_box.sql'))]
    upgrade.append(upgrade[-1])
    MIGRATIONS.update(os.path.basename(path) for path in upgrade[2:])
    fresh = [save('e-schema.sql', current('database/schema.sql')),
             save('f-seed.sql', current('database/seed.sql'))]
    return upgrade, fresh


def normalise(dump):
    dump = re.sub(r' AUTO_INCREMENT=\d+', '', dump)
    return re.sub(r'`?(c3p_\w+|pawsandfound)`?', 'DB', dump)


# ------------------------------------------------------- Docker engines (V2)
def docker_engine(image, upgrade, fresh):
    is_mariadb = image.startswith('mariadb')
    client = 'mariadb' if is_mariadb else 'mysql'
    dumper = 'mariadb-dump' if is_mariadb else 'mysqldump'
    label = f'{image} (strict)' if not is_mariadb else image
    name = 'paws-parity-' + re.sub(r'\W+', '-', image)
    subprocess.run(['docker', 'rm', '-f', name], capture_output=True)
    subprocess.run(['docker', 'run', '-d', '--name', name, '-e', 'MYSQL_ROOT_PASSWORD=parity', image],
                   check=True, capture_output=True)
    try:
        # The image boots a temporary server (no TCP port) to initialise,
        # stops it, then starts the real one. Only the second says port 3306.
        for _ in range(120):
            logs = subprocess.run(['docker', 'logs', name], capture_output=True, text=True, encoding='utf-8')
            if 'ready for connections' in logs.stderr + logs.stdout and 'port: 3306' in logs.stderr + logs.stdout:
                break
            time.sleep(2)

        def run(db, path=None, query=None):
            # The baseline files create `pawsandfound`, so they are renamed on
            # the way in; a migration goes in unchanged, into `db`.
            if path:
                with open(path, encoding='utf-8') as source:
                    sql = source.read()
                target = [db] if os.path.basename(path) in MIGRATIONS else []
                if not target:
                    sql = re.sub(r'\bpawsandfound\b', db, sql)
                return subprocess.run(['docker', 'exec', '-i', name, client, '-uroot', '-pparity',
                                       '--default-character-set=utf8mb4'] + target, input=sql,
                                      capture_output=True, text=True, encoding='utf-8')
            return subprocess.run(['docker', 'exec', name, client, '-uroot', '-pparity', '-N', '-B',
                                   '--default-character-set=utf8mb4', db, '-e', query],
                                  capture_output=True, text=True, encoding='utf-8')

        return compare(label, run,
                       lambda db: subprocess.run(['docker', 'exec', name, dumper, '-uroot', '-pparity',
                                                  '--no-data', '--skip-dump-date', '--skip-comments', db],
                                                 capture_output=True, text=True, encoding='utf-8').stdout,
                       upgrade, fresh)
    finally:
        subprocess.run(['docker', 'rm', '-f', name], capture_output=True)


# ----------------------------------------------------------------- MariaDB
def mariadb(upgrade, fresh):
    def run(db, path=None, query=None):
        if path:
            with open(path, encoding='utf-8') as source:
                sql = source.read()
            target = [db] if os.path.basename(path) in MIGRATIONS else []
            if not target:
                sql = re.sub(r'\bpawsandfound\b', db, sql)
            return subprocess.run(MARIADB + target, input=sql, capture_output=True, text=True, encoding='utf-8')
        return subprocess.run(MARIADB + ['-N', '-B', db, '-e', query], capture_output=True, text=True,
                              encoding='utf-8')

    try:
        return compare('MariaDB (XAMPP)', run,
                       lambda db: subprocess.run(MARIADB_DUMP + [db], capture_output=True, text=True,
                                                 encoding='utf-8').stdout,
                       upgrade, fresh)
    finally:
        subprocess.run(MARIADB + ['-e', 'DROP DATABASE IF EXISTS c3p_upgrade; DROP DATABASE IF EXISTS c3p_fresh; '
                                        'DROP DATABASE IF EXISTS c3p_guard;'],
                       capture_output=True)


def compare(engine, run, dump, upgrade, fresh):
    for db, paths in (('c3p_upgrade', upgrade), ('c3p_fresh', fresh)):
        for path in paths:
            result = run(db, path=path)
            errors = [line for line in result.stderr.splitlines()
                      if 'ERROR' in line and 'Using a password' not in line]
            check(f'{engine}: {db[4:]} — {os.path.basename(path)[2:]} imports without an error', not errors,
                  errors[0] if errors else '')
    facts = {db: run(db, query=FACTS).stdout.strip() for db in ('c3p_upgrade', 'c3p_fresh')}
    check(f'{engine}: the counts agree', facts['c3p_upgrade'] == facts['c3p_fresh'] != '',
          facts['c3p_upgrade'])
    # area_type is an ENUM, so GROUP_CONCAT orders it by its declared order.
    # Report 9 was removed by moderation: 010 makes it removed/active with its
    # removal in publication_logs, and no 'closed' case entry left for it.
    # 014 adds report_revisions (3 foreign keys) and revision_images (1);
    # 015 adds ph_city_boundaries (1); 016 adds ai_requests (1), ai_cache (0)
    # and image_embeddings (1); 017 adds push_subscriptions (1); 018 adds saved_searches (1); 019 adds sms_messages (1).
    expected = ('33 | 44 | 001,002,003,004,005,006,007,008,009,010,011,012,013,014,015,016,017,018,019 | province=82,ncr=1,special_area=1'
                ' | 1642 | 17 | 32 | 0 | 43697479206F66204C6173205069C3B16173'
                ' | published/active=19,published/possible_match=6,published/returned=4,'
                'published/closed=2,removed/active=1 | 9:10:published:removed | 0 | 4 | 0 | 0'
                ' | user/-=7,staff/-=2,admin/super_admin=1 | '
                # MariaDB's JSON is LONGTEXT with a json_valid() CHECK, so
                # report_revisions.proposed_changes and (018)
                # saved_searches.filters add two there.
                + ('5' if 'mariadb' in engine.lower() else '3'))
    check(f'{engine}: and they are the expected ones', facts['c3p_upgrade'] == expected,
          'tables | FKs | migrations | areas | cities | colours | listed breeds | uncoded places | Las Piñas'
          ' | publication/case | publication log | report 9 closed entries | pairings'
          ' | session records | activity rows (none invented)'
          ' | role/admin level (the administrator a Super Administrator) | CHECK constraints')
    structure = {db: normalise(dump(db)) for db in ('c3p_upgrade', 'c3p_fresh')}
    check(f'{engine}: the table structure is identical', structure['c3p_upgrade'] == structure['c3p_fresh']
          and 'CREATE TABLE' in structure['c3p_fresh'])
    reference = {db: run(db, query=REFERENCE).stdout for db in ('c3p_upgrade', 'c3p_fresh')}
    check(f'{engine}: the reference rows are identical', reference['c3p_upgrade'] == reference['c3p_fresh']
          and reference['c3p_fresh'].count('\n') > 1700)
    guard(engine, run, upgrade)
    return reference['c3p_fresh']


GUARD_STATE = """SELECT CONCAT_WS(' | ',
  (SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'pet_reports' AND column_name = 'assigned_staff_id'),
  (SELECT COUNT(*) FROM information_schema.table_constraints
    WHERE table_schema = DATABASE() AND constraint_name = 'fk_reports_staff'),
  (SELECT COUNT(*) FROM schema_migrations WHERE version = '013'))"""


def guard(engine, run, upgrade):
    """013 refuses while any report has an assignment, and changes nothing."""
    db = 'c3p_guard'
    # Found by name: later migrations follow it in the list.
    at = next(i for i, path in enumerate(upgrade) if os.path.basename(path) == 'j-013.sql')
    migration_013 = upgrade[at]
    for path in upgrade[:at]:          # 2947a43 schema and seed, 008 ... 012
        run(db, path=path)
    staff = run(db, query="SELECT MIN(user_id) FROM users WHERE role = 'staff'").stdout.strip()
    run(db, query=f'UPDATE pet_reports SET assigned_staff_id = {staff} WHERE report_id = 1')

    refused = run(db, path=migration_013)
    last = refused.stderr.strip().splitlines()[-1] if refused.stderr.strip() else 'no error'
    check(f'{engine}: 013 refuses while a report has assigned_staff_id set', '013 REFUSED' in refused.stderr, last)
    state = run(db, query=GUARD_STATE).stdout.strip()
    check(f'{engine}: and changes nothing - column and foreign key kept, 013 not recorded', state == '1 | 1 | 0', state)
    kept = run(db, query='SELECT assigned_staff_id FROM pet_reports WHERE report_id = 1').stdout.strip()
    check(f'{engine}: and the assignment is still there', kept == staff and staff != '', kept)

    run(db, query='UPDATE pet_reports SET assigned_staff_id = NULL')
    passed = run(db, path=migration_013)
    errors = [line for line in passed.stderr.splitlines() if 'ERROR' in line]
    check(f'{engine}: with every row NULL, 013 succeeds', not errors, errors[0] if errors else '')
    state = run(db, query=GUARD_STATE).stdout.strip()
    check(f'{engine}: the column and its foreign key are gone, 013 recorded', state == '0 | 0 | 1', state)
    run(db, query=f'DROP DATABASE {db}')


if __name__ == '__main__':
    with tempfile.TemporaryDirectory() as folder:
        upgrade, fresh = files(folder)
        # V2 tests portability, not one host: the images come from
        # PAWS_PARITY_IMAGES. XAMPP's MariaDB is legacy V1 compatibility
        # (docs/v2/DECISIONS.md, D7) and joins only with PAWS_PARITY_XAMPP=1.
        images = os.environ.get('PAWS_PARITY_IMAGES', 'mysql:8.4,mysql:9.4,mariadb:10.11').split(',')
        rows = [docker_engine(image.strip(), upgrade, fresh) for image in images]
        if os.environ.get('PAWS_PARITY_XAMPP', '0') == '1':
            rows.append(mariadb(upgrade, fresh))
        check('Every engine holds exactly the same reference rows',
              all(row == rows[0] for row in rows) and bool(rows[0]))
    print(f'\n{sum(results)}/{len(results)} passed')
    sys.exit(0 if all(results) else 1)
