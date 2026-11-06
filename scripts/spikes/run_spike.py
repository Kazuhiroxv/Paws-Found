"""
Runs the spatial and embedding spikes per engine, inside resource-limited
containers: database 1 CPU and 1 GB, PHP 1 CPU and 256 MB, or as set by the
CPUS environment variable. Writes results/<engine>.json.

    python -I run_spike.py mysql:8.4 mariadb:10.5 ...
"""
import csv
import json
import os
import re
import struct
import subprocess
import random
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
BUILD = os.path.join(HERE, 'build')
RESULTS = os.path.join(HERE, 'results')
os.makedirs(RESULTS, exist_ok=True)
NET = 'paws-spike'
PW = 'spike'
PHP_IMAGE = 'paws-spike-php:8.3'
DB_CPUS = os.environ.get('DB_CPUS', '1')
PHP_CPUS = os.environ.get('PHP_CPUS', '1')
SUFFIX = os.environ.get('RUN_SUFFIX', '')
SECTIONS = os.environ.get('SECTIONS', 'geo,embed').split(',')


def sh(cmd, **kw):
    return subprocess.run(cmd, capture_output=True, text=True, encoding='utf-8', errors='replace', **kw)


def wait_ready(name, client):
    for _ in range(150):
        logs = sh(['docker', 'logs', name])
        text = logs.stdout + logs.stderr
        if 'ready for connections' in text and 'port: 3306' in text:
            probe = sh(['docker', 'exec', name, client, '-uroot', f'-p{PW}', '-N', '-e', 'SELECT 1'])
            if probe.returncode == 0:
                return
        time.sleep(2)
    raise RuntimeError('database never became ready')


def main(image):
    is_maria = image.startswith('mariadb')
    client = 'mariadb' if is_maria else 'mysql'
    slug = re.sub(r'\W+', '-', image) + SUFFIX
    name = 'paws-spike-' + re.sub(r'\W+', '-', image)
    result = {'image': image, 'limits': {'db_cpus': DB_CPUS, 'php_cpus': PHP_CPUS, 'db_memory': '1g', 'php_memory': '256m'}}
    sh(['docker', 'network', 'create', NET])
    sh(['docker', 'rm', '-f', name])
    args = ['docker', 'run', '-d', '--name', name, '--network', NET, f'--cpus={DB_CPUS}', '--memory=1g',
            '-e', f'MYSQL_ROOT_PASSWORD={PW}', image,
            '--character-set-server=utf8mb4', '--collation-server=utf8mb4_unicode_ci']
    started = sh(args)
    if started.returncode:
        raise RuntimeError(started.stderr)
    try:
        wait_ready(name, client)

        def q(sql, db='spike'):
            out = sh(['docker', 'exec', name, client, '-uroot', f'-p{PW}', '-N', '-B', db, '-e', sql])
            if out.returncode:
                raise RuntimeError(f'{out.stderr.strip()[:400]}\n{sql[:200]}')
            return out.stdout.strip()

        def feed(path, flavor='', srid=''):
            t = time.time()
            proc = subprocess.Popen(['docker', 'exec', '-i', name, client, '-uroot', f'-p{PW}', 'spike'],
                                    stdin=subprocess.PIPE, stderr=subprocess.PIPE, stdout=subprocess.DEVNULL)
            err = []
            import threading
            th = threading.Thread(target=lambda: err.append(proc.stderr.read()))
            th.start()
            proc.stdin.write(b'SET autocommit=0;\n')
            with open(path, encoding='utf-8') as f:
                for line in f:
                    proc.stdin.write(line.replace('__FLAVOR__', flavor).replace('__SRID__', srid).encode('utf-8'))
            proc.stdin.write(b'COMMIT;\n')
            proc.stdin.close()
            proc.wait()
            th.join()
            if proc.returncode:
                raise RuntimeError(err[0].decode('utf-8', 'replace')[:600])
            return round(time.time() - t, 1)

        sh(['docker', 'exec', name, client, '-uroot', f'-p{PW}', '-e', 'CREATE DATABASE spike'])
        result['version'] = q('SELECT VERSION()')
        col = 'g GEOMETRY NOT NULL' if is_maria else 'g GEOMETRY NOT NULL SRID 0'
        col_geo = 'g GEOMETRY NOT NULL SRID 4326'
        pt_col = 'pt POINT NOT NULL' if is_maria else 'pt POINT NOT NULL SRID 0'

        def ddl(flavor, column):
            for res in ('medres', 'hires'):
                q(f"CREATE TABLE bgy_{res}{flavor} (code CHAR(10) PRIMARY KEY, city_code CHAR(10) NOT NULL, name VARCHAR(120), "
                  f"geom_src VARCHAR(20), {column}, SPATIAL INDEX(g), KEY(city_code)) ENGINE=InnoDB")
                q(f"CREATE TABLE city_{res}{flavor} (code CHAR(10) PRIMARY KEY, name VARCHAR(120), {column}, SPATIAL INDEX(g)) ENGINE=InnoDB")

        if 'geo' in SECTIONS or 'embed' in SECTIONS:
            ddl('', col)
            q(f"CREATE TABLE spike_report (id INT PRIMARY KEY, species VARCHAR(10) NOT NULL, report_type VARCHAR(10) NOT NULL, day INT NOT NULL, "
              f"lon DECIMAL(10,7) NOT NULL, lat DECIMAL(10,7) NOT NULL, {pt_col}, SPATIAL INDEX(pt), KEY(species, report_type, day)) ENGINE=InnoDB")
            # Reports
            sql_path = os.path.join(BUILD, 'reports.sql')
            with open(os.path.join(BUILD, 'reports.csv'), encoding='utf-8') as src, open(sql_path, 'w', encoding='utf-8') as out:
                for r in csv.reader(src):
                    out.write(f"INSERT INTO spike_report VALUES ({r[0]},'{r[1]}','{r[2]}',{r[3]},{r[4]},{r[5]},ST_GeomFromText('POINT({r[4]} {r[5]})'));\n")
            feed(sql_path)
        loads = {}
        if 'geo' in SECTIONS:
            for res in ('medres', 'hires'):
                loads[f'bgy_{res}'] = feed(os.path.join(BUILD, f'bgy_{res}.sql'))
                loads[f'city_{res}'] = feed(os.path.join(BUILD, f'city_{res}.sql'))
            if not is_maria:
                ddl('_geo', col_geo)
                for res in ('medres', 'hires'):
                    loads[f'bgy_{res}_geo'] = feed(os.path.join(BUILD, f'bgy_{res}.sql'), '_geo', ", 4326, 'axis-order=long-lat'")
                    loads[f'city_{res}_geo'] = feed(os.path.join(BUILD, f'city_{res}.sql'), '_geo', ", 4326, 'axis-order=long-lat'")
            result['load_seconds'] = loads
            q('ANALYZE TABLE bgy_medres, bgy_hires, city_medres, city_hires, spike_report')
            result['rows'] = {t: int(q(f'SELECT COUNT(*) FROM {t}')) for t in ('bgy_medres', 'bgy_hires', 'city_medres', 'city_hires')}
            result['invalid_geometry'] = 'ST_IsValid does not exist on MariaDB' if is_maria else {t: int(q(f'SELECT COUNT(*) FROM {t} WHERE NOT ST_IsValid(g)')) for t in ('bgy_medres', 'bgy_hires', 'city_medres', 'city_hires')}
            if not is_maria:
                result['invalid_shapes'] = q("SELECT code, geom_src FROM bgy_hires WHERE NOT ST_IsValid(g)")
            sizes = q(('' if is_maria else 'SET SESSION information_schema_stats_expiry=0; ') + "SELECT table_name, ROUND(data_length/1048576,1), ROUND(index_length/1048576,1) FROM information_schema.tables WHERE table_schema='spike'")
            result['size_mb'] = {line.split('\t')[0]: {'data': float(line.split('\t')[1]), 'index': float(line.split('\t')[2])} for line in sizes.splitlines()}
            for tx in ('0', '1'):
                out = sh(['docker', 'run', '--rm', '--network', NET, f'--cpus={PHP_CPUS}', '--memory=256m',
                          '-e', f'DB_HOST={name}', '-e', f'DB_PASS={PW}', '-e', f'ENGINE={"mariadb" if is_maria else "mysql"}', '-e', f'TX={tx}',
                          '-v', f'{HERE}:/spike:ro', PHP_IMAGE, 'php', '/spike/bench_geo.php'])
                key = 'geo_tx' if tx == '1' else 'geo'
                if out.returncode:
                    result[key + '_error'] = (out.stdout + out.stderr)[-1500:]
                else:
                    result[key] = json.loads(out.stdout)

        if 'embed' in SECTIONS:
            result['embed'] = []
            random.seed(7)
            ids = [i for i in range(1, 5001)]
            for dims in (768, 1536):
                q(f'CREATE TABLE spike_embedding_{dims} (report_id INT PRIMARY KEY, model VARCHAR(40) NOT NULL, v VARBINARY({dims * 4}) NOT NULL) ENGINE=InnoDB')
                path = os.path.join(BUILD, f'emb_{dims}.sql')
                if not os.path.exists(path):
                    with open(path, 'w', encoding='ascii') as f:
                        # Clustered unit vectors, so a top-20 has real structure.
                        centers = [[random.gauss(0, 1) for _ in range(dims)] for _ in range(60)]
                        for i in ids:
                            c = random.choice(centers)
                            v = [x + random.gauss(0, 0.8) for x in c]
                            norm = sum(x * x for x in v) ** 0.5
                            blob = struct.pack(f'<{dims}f', *[x / norm for x in v])
                            f.write(f"INSERT INTO spike_embedding___D__ VALUES ({i},'synthetic',X'{blob.hex()}');\n")
                proc_path = path
                t = time.time()
                with open(proc_path, encoding='ascii') as f:
                    data = f.read().replace('spike_embedding___D__', f'spike_embedding_{dims}')
                tmp = path + '.run'
                with open(tmp, 'w', encoding='ascii') as f:
                    f.write(data)
                del data
                feed(tmp)
                os.remove(tmp)
                q(f'ANALYZE TABLE spike_embedding_{dims}')
                stats_off = '' if is_maria else 'SET SESSION information_schema_stats_expiry=0; '
                sizes = q(stats_off + f"SELECT ROUND(data_length/1048576,1), ROUND(index_length/1048576,1) FROM information_schema.tables WHERE table_schema='spike' AND table_name='spike_embedding_{dims}'")
                result.setdefault('embedding_size_mb', {})[str(dims)] = sizes
                for scenario, buffered, tx, verify in (('v1_gates', '1', '0', '0'), ('v1_gates', '1', '1', '0'), ('v1_gates', '1', '1', '1'),
                                                       ('species_only', '1', '0', '0'), ('species_only', '0', '0', '0'),
                                                       ('all_5000', '1', '0', '0'), ('all_5000', '0', '0', '0'), ('all_5000', '0', '0', '1')):
                    out = sh(['docker', 'run', '--rm', '--network', NET, f'--cpus={PHP_CPUS}', '--memory=256m',
                              '-e', f'DB_HOST={name}', '-e', f'DB_PASS={PW}', '-e', f'BUFFERED={buffered}', '-e', f'TX={tx}', '-e', f'VERIFY={verify}',
                              '-v', f'{HERE}:/spike:ro', PHP_IMAGE, 'php', '/spike/bench_embed.php', str(dims), scenario])
                    if out.returncode:
                        result['embed'].append({'dims': dims, 'scenario': scenario, 'buffered': buffered, 'error': (out.stdout + out.stderr)[-500:]})
                    else:
                        result['embed'].append(json.loads(out.stdout))
                        result['embed'][-1]['verify_run'] = verify == '1'
                    print(image, result['embed'][-1], flush=True)
    finally:
        sh(['docker', 'rm', '-f', name])
    with open(os.path.join(RESULTS, f'{slug}.json'), 'w', encoding='utf-8') as f:
        json.dump(result, f, indent=1, ensure_ascii=False)
    print('done', image, flush=True)


for image in sys.argv[1:]:
    main(image)
