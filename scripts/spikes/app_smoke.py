"""
Does V1's PHP API actually run on each engine? Throwaway containers: the engine,
plus PHP 8.3 serving a clean copy of api/ (git archive, so no local config). A
smoke test of real flows, not the full gate, which refuses non-local databases.
"""
import http.cookiejar
import io
import json
import tarfile
import os
import re
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request

REPO = r'C:\Projects\paws-and-found'
PW = os.environ.get('PAWS_PW', 'demo1234')
ROUTER = """<?php
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$_GET['_route'] = preg_replace('#^/api/?#', '', $path);
require '/app/api/index.php';
"""


def sh(cmd, **kw):
    return subprocess.run(cmd, capture_output=True, text=True, encoding='utf-8', errors='replace', **kw)


class Client:
    def __init__(self, base):
        self.base, self.csrf = base, None
        self.opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))

    def call(self, method, path, body=None):
        headers = {'Content-Type': 'application/json'}
        if self.csrf:
            headers['X-CSRF-Token'] = self.csrf
        req = urllib.request.Request(self.base + path, method=method, headers=headers,
                                     data=json.dumps(body).encode() if body is not None else None)
        try:
            with self.opener.open(req, timeout=20) as r:
                code, raw = r.status, r.read()
        except urllib.error.HTTPError as e:
            code, raw = e.code, e.read()
        try:
            data = json.loads(raw or b'{}')
        except ValueError:
            data = {'raw': raw[:200].decode('utf-8', 'replace')}
        if isinstance(data, dict) and data.get('csrf_token'):
            self.csrf = data['csrf_token']
        return code, data


def flows(base):
    out = {}
    guest = Client(base)

    def note(name, ok, detail=''):
        out[name] = 'ok' if ok else f'FAIL {detail}'[:160]

    code, d = guest.call('GET', '/health')
    note('health', code == 200 and d.get('database') == 'ok', d)
    code, d = guest.call('GET', '/reports?sort=newest&per_page=50')
    rows = d.get('data', [])
    note('public report list', code == 200 and len(rows) > 0, code)
    code, d = guest.call('GET', '/reports?q=las%20pinas&per_page=5')
    note('search runs', code == 200, code)
    code, d = guest.call('GET', '/reference/areas')
    note('PSGC reference list', code == 200 and len(d.get('data', [])) == 84, len(d.get('data', [])))

    user = Client(base)
    user.call('GET', '/auth/me')
    code, d = user.call('POST', '/auth/login', {'email': 'maria.santos@example.com', 'password': 'wrong-password-here'})
    note('wrong password refused', code in (401, 403, 422), code)
    code, d = user.call('POST', '/auth/login', {'email': 'MARIA.SANTOS@EXAMPLE.COM', 'password': PW})
    note('sign-in with different email case', code == 200, f'{code} {d}')
    code, me = user.call('GET', '/auth/me')
    note('session survives', code == 200 and (me.get('user') or me.get('data', {}).get('user') or {}) != {}, me)
    code, d = user.call('GET', '/reports?mine=1&per_page=5')
    note('signed-in list', code == 200, code)

    staff = Client(base)
    staff.call('GET', '/auth/me')
    code, d = staff.call('POST', '/auth/login', {'email': 'patricia.lim@example.com', 'password': PW})
    note('coordinator sign-in', code == 200, code)
    code, d = staff.call('GET', '/reports/stats')
    note('stats (GROUP BY, DATE_FORMAT)', code == 200 and 'monthly' in d.get('data', {}), f'{code} {str(d)[:100]}')
    code, d = staff.call('GET', '/matches')
    note('pairings list', code == 200, code)

    admin = Client(base)
    admin.call('GET', '/auth/me')
    code, d = admin.call('POST', '/auth/login', {'email': 'grace.bautista@example.com', 'password': PW})
    note('admin sign-in', code == 200, code)
    code, d = admin.call('GET', '/logs/sessions')
    note('session log', code == 200, code)
    # What src/utils/date.js depends on: TIMESTAMP columns as plain UTC strings.
    stamps = re.findall(r'"(?:started_at|last_seen_at)":\s*"([^"]+)"', json.dumps(d))
    note('timestamp format', bool(stamps) and all(re.fullmatch(r'\d{4}-\d\d-\d\d \d\d:\d\d:\d\d', t) for t in stamps), stamps[:2])

    # A write through the workflow: the owner edits one of their own Active reports.
    text = 'Phase 0 engine smoke test: a brown dog with a white chest near the market, friendly but shy.'
    edited = None
    codes = []
    for report_id in range(1, 33):
        code, d = user.call('PUT', f'/reports/{report_id}', {'description': text})
        codes.append(code)
        if code == 200:
            edited = report_id
            break
    note('report edit (UPDATE, rerun matching)', edited is not None, codes)
    if edited:
        code, d = user.call('GET', f'/reports/{edited}')
        note('edit reads back', text in json.dumps(d), code)
    return out


results = []
with tempfile.TemporaryDirectory() as tmp:
    tar_bytes = subprocess.run(['git', '-C', REPO, 'archive', '--format=tar', 'HEAD', 'api'], capture_output=True, check=True).stdout
    with tarfile.open(fileobj=io.BytesIO(tar_bytes)) as archive:
        archive.extractall(tmp, filter='data')
    with open(os.path.join(tmp, 'router.php'), 'w', encoding='utf-8') as f:
        f.write(ROUTER)
    sh(['docker', 'network', 'create', 'paws-spike'])
    for port, image in enumerate(sys.argv[1:], 8110):
        client = 'mariadb' if image.startswith('mariadb') else 'mysql'
        db = 'paws-smoke-db-' + re.sub(r'\W+', '-', image)
        web = db.replace('-db-', '-web-')
        for n in (db, web):
            sh(['docker', 'rm', '-f', n])
        sh(['docker', 'run', '-d', '--name', db, '--network', 'paws-spike', '-e', 'MYSQL_ROOT_PASSWORD=smoke', image])
        for _ in range(90):
            if sh(['docker', 'exec', db, client, '-uroot', '-psmoke', '-e', 'SELECT 1']).returncode == 0:
                break
            time.sleep(2)
        try:
            for rel in ('database/schema.sql', 'database/seed.sql'):
                with open(os.path.join(REPO, rel), encoding='utf-8') as f:
                    done = sh(['docker', 'exec', '-i', db, client, '-uroot', '-psmoke', '--default-character-set=utf8mb4'], input=f.read())
                if done.returncode:
                    raise RuntimeError(rel + done.stderr[:300])
            sh(['docker', 'run', '-d', '--name', web, '--network', 'paws-spike', '-p', f'127.0.0.1:{port}:8080',
                '-e', f'DB_HOST={db}', '-e', 'DB_PORT=3306', '-e', 'DB_NAME=pawsandfound', '-e', 'DB_USER=root', '-e', 'DB_PASS=smoke',
                '-v', f'{tmp}:/app:ro', 'paws-spike-php:8.3', 'php', '-S', '0.0.0.0:8080', '/app/router.php'])
            base = f'http://127.0.0.1:{port}/api'
            for _ in range(20):
                try:
                    urllib.request.urlopen(base + '/health', timeout=2)
                    break
                except Exception:  # noqa: BLE001 - not listening yet
                    time.sleep(1)
            facts = flows(base)
            logs = sh(['docker', 'logs', web])
            php_errors = [line[:170] for line in (logs.stdout + logs.stderr).splitlines() if re.search(r'PHP (Fatal|Warning|Parse)|\[pawsandfound\]', line)]
            results.append({'image': image, 'flows': facts, 'php_errors': php_errors[:8]})
        except Exception as error:  # noqa: BLE001 - recorded, not hidden
            results.append({'image': image, 'error': str(error)[:400]})
        finally:
            for n in (db, web):
                sh(['docker', 'rm', '-f', n])
        print(json.dumps(results[-1], indent=0)[:1700], flush=True)
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'app_smoke.json'), 'w', encoding='utf-8') as f:
    json.dump(results, f, indent=1)
