"""
Drives the Phase 0.5 kit once, from this machine, and writes the sanitized
results as JSON. About forty small requests in total: a compatibility check,
never a load test, and it must not be looped against HelioHost.

    python scripts/spikes/heliohost/run_probe.py BASE_URL TOKEN_FILE OUT_JSON [--db-results-only]

The database checks need the account's database credentials, so Kyle runs them
in his own browser at BASE_URL/p05/?token=...&a=db; this script then collects
the saved result. No cookie value, session id, address or credential is
written to OUT_JSON: cookies are reduced to their attributes.
"""
import hashlib
import http.cookiejar
import json
import os
import sys
import time
import urllib.error
import urllib.request
import uuid

HERE = os.path.dirname(os.path.abspath(__file__))
BASE = sys.argv[1].rstrip('/')
TOKEN = open(sys.argv[2], encoding='utf-8').read().strip()
OUT = sys.argv[3]
TEST_IMAGE = os.path.join(HERE, 'p05-test.jpg')

jar = http.cookiejar.CookieJar()
opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
opener.addheaders = [('User-Agent', 'paws-phase05-probe')]


def request(method, path, body=None, headers=None, token=True):
    sep = '&' if '?' in path else '?'
    url = BASE + path + (f'{sep}token={TOKEN}' if token else '')
    req = urllib.request.Request(url, data=body, method=method, headers=headers or {})
    started = time.time()
    try:
        with opener.open(req, timeout=60) as r:
            status, hdrs, data = r.status, r.headers, r.read()
    except urllib.error.HTTPError as e:
        status, hdrs, data = e.code, e.headers, e.read()
    time.sleep(0.3)  # gentle on a shared host
    return {'status': status, 'type': (hdrs.get('Content-Type') or '').split(';')[0],
            'headers': hdrs, 'body': data, 'seconds': round(time.time() - started, 3)}


def as_json(r):
    try:
        return json.loads(r['body'])
    except ValueError:
        return {'not_json': r['body'][:120].decode('utf-8', 'replace')}


def cookie_attributes(r):
    """Set-Cookie headers with the value removed."""
    out = []
    for raw in r['headers'].get_all('Set-Cookie') or []:
        name, _, rest = raw.partition('=')
        attrs = [a.strip() for a in rest.split(';')[1:]]
        out.append({'name': name.strip(), 'attributes': [a for a in attrs if not a.lower().startswith('expires')]})
    return out


def multipart(field, filename, data, mime):
    boundary = uuid.uuid4().hex
    body = (f'--{boundary}\r\nContent-Disposition: form-data; name="{field}"; filename="{filename}"\r\n'
            f'Content-Type: {mime}\r\n\r\n').encode() + data + f'\r\n--{boundary}--\r\n'.encode()
    return body, {'Content-Type': f'multipart/form-data; boundary={boundary}'}


def main():
    results = {'base_is_https': BASE.startswith('https://'), 'when_utc': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())}
    if '--db-results-only' in sys.argv:
        results['db'] = as_json(request('GET', '/p05/?a=results')).get('db')
        write(results)
        return

    # ------------------------------------------------ .htaccess Options
    r = request('GET', '/options-test/', token=False)
    results['options_directive'] = {'status': r['status'], 'accepted': r['status'] == 200}

    # ------------------------------------------------------ SPA routing
    spa = {}
    for path in ('/', '/explore', '/pet/12/details', '/reports/new?step=2'):
        r = request('GET', path, token=False)
        spa[path] = {'status': r['status'], 'type': r['type'], 'is_index_html': b'index-p05a1b2.js' in r['body'],
                     'cache_control': r['headers'].get('Cache-Control')}
    for path in ('/assets/index-p05a1b2.js', '/assets/index-p05a1b2.css', '/assets/does-not-exist.js'):
        r = request('GET', path, token=False)
        spa[path] = {'status': r['status'], 'type': r['type'], 'is_index_html': b'index-p05a1b2.js' in r['body'],
                     'cache_control': r['headers'].get('Cache-Control')}
    results['spa'] = spa

    # ------------------------------------------- API routing and methods
    payload = json.dumps({'species': 'dog', 'note': 'Parañaque — mabait'}).encode()
    sha = hashlib.sha256(payload).hexdigest()
    form = b'species=cat&note=test'
    api = {}
    for folder in ('api', 'api-fixed'):
        rows = {}
        r = request('GET', f'/{folder}/reports/12?keep=yes')
        rows['GET reports/12'] = {'status': r['status'], **as_json(r)}
        r = request('GET', f'/{folder}/')
        rows['GET folder'] = {'status': r['status'], 'served_by': as_json(r).get('served_by')}
        for method in ('POST', 'PUT', 'PATCH', 'DELETE'):
            r = request(method, f'/{folder}/reports/12', payload, {'Content-Type': 'application/json'})
            j = as_json(r)
            rows[f'{method} json'] = {'status': r['status'], 'method_seen': j.get('method'), 'route': j.get('route'),
                                      'body_intact': j.get('body_sha256') == sha, 'json_keys': j.get('json_keys')}
        r = request('POST', f'/{folder}/reports', form, {'Content-Type': 'application/x-www-form-urlencoded'})
        rows['POST form'] = {'status': r['status'], 'form_keys': as_json(r).get('form_keys')}
        r = request('OPTIONS', f'/{folder}/reports/12')
        rows['OPTIONS'] = {'status': r['status'], 'method_seen': as_json(r).get('method')}
        r = request('GET', f'/{folder}/uploads/', token=False)
        rows['uploads folder listing'] = {'status': r['status'], 'looks_like_listing': b'Index of' in r['body']}
        r = request('GET', f'/{folder}/uploads/exec-test.php', token=False)
        rows['uploads php file'] = {'status': r['status'], 'executed': r['body'].strip() == b'EXECUTED',
                                    'source_exposed': b'<?php' in r['body']}
        api[folder] = rows
    results['api'] = api
    # The SPA fallback must not answer for /api: an unknown API path goes to PHP.
    r = request('GET', '/api/definitely/not/a/file')
    results['spa_does_not_swallow_api'] = {'status': r['status'], 'served_by_php': as_json(r).get('served_by') == 'api/index.php'}

    # ------------------------------------------------- probe: environment
    results['env'] = as_json(request('GET', '/p05/?a=env'))

    # ----------------------------------------------- sessions and cookies
    s1 = request('GET', '/p05/?a=session')
    s2 = request('GET', '/p05/?a=session')
    s3 = request('GET', '/p05/?a=session&regenerate=1')
    s4 = request('GET', '/p05/?a=session')
    results['session'] = {
        'first': {**as_json(s1), 'set_cookie': cookie_attributes(s1)},
        'second_same_cookie_counter': as_json(s2).get('counter'),
        'after_regenerate': {'counter': as_json(s3).get('counter'), 'set_cookie': cookie_attributes(s3)},
        'next_request_counter': as_json(s4).get('counter'),
        'cookie_sent_back_over': 'https' if BASE.startswith('https://') else 'http',
    }
    # A request that arrives without the cookie must start over.
    jar.clear()
    results['session']['without_cookie_counter'] = as_json(request('GET', '/p05/?a=session')).get('counter')

    # --------------------------------------------------- outbound, SMTP
    results['outbound'] = as_json(request('GET', '/p05/?a=outbound'))
    results['smtp'] = as_json(request('GET', '/p05/?a=smtp'))

    # ----------------------------------------- upload and private storage
    with open(TEST_IMAGE, 'rb') as f:
        image = f.read()
    body, headers = multipart('image', 'p05-test.jpg', image, 'image/jpeg')
    up = as_json(request('POST', '/p05/?a=upload', body, headers))
    results['upload'] = {k: v for k, v in up.items() if k != 'name'}
    results['upload']['sent_bytes'] = len(image)
    name = up.get('name')
    storage = {}
    if name:
        for kind in ('outside_docroot', 'denied_dir'):
            if up.get('stored', {}).get(kind):
                r = request('GET', f'/p05/?a=private&name={name}&from={kind}')
                storage[f'{kind}: served through PHP'] = {'status': r['status'], 'type': r['type'], 'bytes': len(r['body']),
                                                           'matches_stored': len(r['body']) == up['stored'][kind]['webp_bytes']}
        r = request('GET', up['denied_dir_url_path'], token=False)
        storage['denied_dir: direct URL'] = {'status': r['status'], 'blocked': r['status'] in (403, 404)}
        r = request('GET', f'/p05/private-denied/{name}.webp', token=True)
        storage['denied_dir: direct URL even with token'] = {'status': r['status'], 'blocked': r['status'] in (403, 404)}
        r = request('GET', '/p05/private-denied/schema.sql.txt', token=False)
        storage['denied_dir: other file'] = {'status': r['status'], 'blocked': r['status'] in (403, 404)}
        guess = request('GET', f'/p05-private/{name}.webp', token=False)
        storage['outside_docroot: URL guess'] = {'status': guess['status'], 'blocked': guess['status'] in (403, 404) or b'RIFF' not in guess['body'][:4]}
        approve = as_json(request('GET', f'/p05/?a=approve&name={name}'))
        copies = approve.get('approved_copies') or {}
        storage['approve: copied to public'] = {k: bool(v) for k, v in copies.items()}
        for folder, url in copies.items():
            if url:
                r = request('GET', url, token=False)
                storage[f'public ({folder}): served directly'] = {
                    'status': r['status'], 'type': r['type'], 'is_webp': r['body'][:4] == b'RIFF',
                    'nosniff': r['headers'].get('X-Content-Type-Options'), 'cache_control': r['headers'].get('Cache-Control')}
        storage['cleanup'] = as_json(request('GET', '/p05/?a=cleanup'))
        for folder, url in copies.items():
            if url:
                r = request('GET', url, token=False)
                storage[f'public ({folder}): after cleanup'] = {'status': r['status'], 'gone': r['body'][:4] != b'RIFF'}
    results['private_storage'] = storage

    results['db'] = as_json(request('GET', '/p05/?a=results')).get('db', 'not run yet: Kyle runs it in the browser form')
    write(results)


def write(results):
    text = json.dumps(results, indent=2, ensure_ascii=False, default=str)
    if TOKEN in text:
        raise SystemExit('refusing to write: the token appears in the results')
    with open(OUT, 'w', encoding='utf-8') as f:
        f.write(text + '\n')
    print(text)


if __name__ == '__main__':
    main()
