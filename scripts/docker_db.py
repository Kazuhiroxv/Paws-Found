"""
Starts a local database from docker-compose.yml and loads schema.sql and seed.sql
into it as utf8mb4, then proves the load: tables, rows, and the exact bytes of
Filipino text, read from the seed and written through a fresh round trip. Exits
non-zero if any of it is wrong.

    python scripts/docker_db.py [mysql84|mysql94|mariadb1011]
    python scripts/docker_db.py mysql84 --check     the same, then remove it (gate step)
"""
import os
import re
import subprocess
import sys
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PASSWORD = 'paws-local'

# PSGC names from the seed, by city code. Compared as bytes: double-encoded text
# has C383C2B1 where these have C3B1, and every count still looks right.
SEEDED = {'1380200000': 'City of Las Piñas', '1381000000': 'City of Parañaque'}
# Written and read back on the same connection settings the import uses.
ROUND_TRIP = 'Nawawala ang asong kayumanggi sa Parañaque — may tali, mabait, at laging gutóm!'


def compose(*args, **kw):
    return subprocess.run(['docker', 'compose', '--profile', 'all', *args], cwd=ROOT, capture_output=True,
                          text=True, encoding='utf-8', errors='replace', **kw)


def fail(message):
    print(f'FAILED: {message}')
    sys.exit(1)


def load_and_verify(service):
    client = 'mariadb' if service.startswith('mariadb') else 'mysql'
    base = ['exec', '-T', service, client, '-uroot', f'-p{PASSWORD}', '-h127.0.0.1', '--default-character-set=utf8mb4']

    started = compose('up', '-d', service)
    if started.returncode:
        fail(started.stderr.strip())
    # The first boot runs a temporary server with no TCP port, so -h127.0.0.1
    # only answers once the real one is up.
    for _ in range(90):
        if compose(*base, '-N', '-B', '-e', 'SELECT 1').returncode == 0:
            break
        time.sleep(2)
    else:
        fail(f'{service} never became ready')

    # The city boundaries are reference data kept apart from the seed (2 MB,
    # migration 015); the report form's place suggestions need them.
    for rel in ('database/schema.sql', 'database/seed.sql', 'database/reference/ph_city_boundaries.sql'):
        with open(os.path.join(ROOT, rel), encoding='utf-8') as source:
            # schema.sql and seed.sql choose their database; the boundaries don't.
            target = ['pawsandfound'] if rel.startswith('database/reference/') else []
            loaded = compose(*base, *target, input=source.read())
        if loaded.returncode:
            fail(f'{rel}: {loaded.stderr.strip()[-300:]}')

    # The seed photos' Voyage vectors, if they were exported here
    # (scripts/export_seed_vectors.php; git-ignored). Without them the first
    # visual-match page asks Voyage for all 32 photos at once, which the free
    # allowance refuses; with them a reset demo shows AI similarity at once.
    vectors = os.path.join(ROOT, 'database', 'railway', 'seed_vectors.sql')
    if os.path.exists(vectors):
        with open(vectors, encoding='utf-8') as source:
            loaded = compose(*base, 'pawsandfound', input=source.read())
        if loaded.returncode:
            fail(f'seed_vectors.sql: {loaded.stderr.strip()[-300:]}')
        print('  seed photo vectors loaded (database/railway/seed_vectors.sql)')

    out = compose(*base, '-N', '-B', 'pawsandfound', '-e',
                  "SELECT VERSION(), (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE()), "
                  "(SELECT COUNT(*) FROM pet_reports), (SELECT COUNT(*) FROM users)")
    if out.returncode:
        fail(out.stderr.strip())
    version, tables, reports, users = out.stdout.strip().split('\t')
    print(f'{service}: {version}, {tables} tables, {reports} reports, {users} accounts')
    with open(os.path.join(ROOT, 'database', 'schema.sql'), encoding='utf-8') as source:
        expected = str(len(re.findall(r'^CREATE TABLE', source.read(), re.M)))
    if tables != expected or int(reports) == 0:
        fail(f'expected {expected} tables (schema.sql) and seeded reports, got {tables} and {reports}')

    for code, name in SEEDED.items():
        got = compose(*base, '-N', '-B', 'pawsandfound', '-e', f"SELECT HEX(city_name) FROM ph_cities WHERE city_code = '{code}'")
        if got.returncode or got.stdout.strip() != name.encode('utf-8').hex().upper():
            fail(f'"{name}" is stored wrongly: {got.stdout.strip() or got.stderr.strip()}')
        print(f'  bytes verified: {name}')

    trip = compose(*base, '-N', '-B', 'pawsandfound', input=(
        'CREATE TEMPORARY TABLE encoding_check (t VARCHAR(200));\n'
        f"INSERT INTO encoding_check VALUES ('{ROUND_TRIP}');\n"
        'SELECT HEX(t) FROM encoding_check;\n'))
    if trip.returncode or trip.stdout.strip() != ROUND_TRIP.encode('utf-8').hex().upper():
        fail(f'a Filipino sentence did not survive the round trip: {trip.stdout.strip() or trip.stderr.strip()}')
    print('  bytes verified: a Filipino sentence, written and read back')


def main():
    args = [a for a in sys.argv[1:] if a != '--check']
    service = args[0] if args else 'mysql84'
    check_only = '--check' in sys.argv
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    try:
        load_and_verify(service)
    finally:
        if check_only:
            compose('rm', '-f', '-s', '-v', service)


if __name__ == '__main__':
    main()
