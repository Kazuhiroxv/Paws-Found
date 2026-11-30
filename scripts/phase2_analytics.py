"""
Paws&Found 2.0, Phase 2 through the API (docs/v2/PHASE2.md).

    python scripts/phase2_analytics.py        (npm run test:phase2)

  ANA  the Reporting & Analytics Center: who may see what, the date ranges
       and their time zone, numbers that agree with the database, the
       small-place privacy fold, and no personal data in any section
  CSV  exports: role-aware, the same numbers as the screen, UTF-8 with a
       byte-order mark, and spreadsheet formulas neutralized
  LOC  place suggestions: which city a map pin falls in (PSGC boundaries,
       migration 015) and the centre a chosen city moves the map to

Local only: it changes rows to build its cases and reseeds at the end.
Needs the Docker API (`docker compose up -d devdb api`) with the city
boundaries loaded (`python scripts/docker_db.py devdb` does that).
"""
import datetime
import json
import os
import subprocess
import sys
import urllib.error
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import audit  # noqa: E402
from audit import API, PW, Session, check, reseed, results, session, sql  # noqa: E402

# The seeded reports were filed between April and September 2026.
SEED = 'range=custom&from=2026-04-01&to=2026-09-30'
SEED_FROM_UTC, SEED_TO_UTC = '2026-03-31 16:00:00', '2026-09-30 16:00:00'
SECTIONS = ('overview', 'recovery', 'operations', 'quality', 'security')
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def get(role, path):
    s = role if isinstance(role, Session) else session(role)
    return s.call('GET', path)


def raw(role, path):
    """GET without decoding JSON: status, headers, bytes."""
    opener = session(role).opener if role != 'guest' else urllib.request.build_opener()
    try:
        with opener.open(urllib.request.Request(API + path), timeout=25) as r:
            return r.status, r.headers, r.read()
    except urllib.error.HTTPError as e:
        return e.code, e.headers, e.read()


def fresh_reseed():
    """Reseed between suites: it signs everybody out, so sign in again."""
    reseed()
    audit._sessions.clear()


def manila_today():
    return (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=8)).date()


def signed_in(email):
    s = Session()
    s.call('POST', '/auth/login', {'email': email, 'password': PW})
    return s


def private_text(payload_text):
    """Anything in a response that looks like personal data."""
    lowered = payload_text.lower()
    return [w for w in ('@example.com', '"email"', '"phone"', '"lat"', '"lng"', '"ip_address"',
                        '"location_label"', '"reporter', '"note"', 'password') if w in lowered]


# ====================================================================== ANA
def access_cases():
    C = 'ANA. Who may open the Reporting Center'
    check(C, 'ANA-1', 'A guest is refused', 401, get('guest', '/analytics/overview')[0],
          get('guest', '/analytics/overview')[0] == 401)
    code = get('customer', '/analytics/overview')[0]
    check(C, 'ANA-2', 'A customer is refused', 403, code, code == 403)
    for section in SECTIONS[:4]:
        code = get('staff', f'/analytics/{section}?{SEED}')[0]
        check(C, f'ANA-3{section[0]}', f'A Pet Coordinator opens {section}', 200, code, code == 200)
    code = get('staff', f'/analytics/security?{SEED}')[0]
    check(C, 'ANA-4', 'A Pet Coordinator is refused the security section', 403, code, code == 403)
    code = get('admin', f'/analytics/security?{SEED}')[0]
    check(C, 'ANA-5', 'A Super Administrator opens the security section', 200, code, code == 200)

    # A moderator: every section but security (view_security_logs).
    sql("UPDATE users SET role = 'admin', admin_level = 'moderator' WHERE email = 'liza.ocampo@example.com';")
    moderator = signed_in('liza.ocampo@example.com')
    ok = get(moderator, f'/analytics/overview?{SEED}')[0]
    no = get(moderator, f'/analytics/security?{SEED}')
    check(C, 'ANA-6', 'A Moderator opens overview but not security', '200, 403 admin_level',
          f"{ok}, {no[0]} {no[1].get('code')}", ok == 200 and no[0] == 403 and no[1].get('code') == 'admin_level')
    code = get('guest', '/analytics/nope')[0]
    check(C, 'ANA-7', 'An unknown section is not found (once signed in)', 404,
          get('staff', '/analytics/nope')[0], get('staff', '/analytics/nope')[0] == 404 and code == 401)
    code = session('staff').call('POST', '/analytics/overview', {})[0]
    check(C, 'ANA-8', 'Analytics is read-only', 404, code, code == 404)
    sql("UPDATE users SET role = 'user', admin_level = NULL WHERE email = 'liza.ocampo@example.com';")


def range_cases():
    C = 'ANA. Date ranges and the time zone'
    today = manila_today()
    for key, days in (('today', 1), ('7d', 7), ('30d', 30)):
        r = get('staff', f'/analytics/overview?range={key}')[1].get('data', {}).get('range', {})
        want = (str(today - datetime.timedelta(days=days - 1)), str(today), days)
        got = (r.get('from'), r.get('to'), r.get('days'))
        check(C, f'ANA-10{key}', f'{key}: Manila calendar days ending today', want, got, got == want)
    r = get('staff', '/analytics/overview?range=month')[1].get('data', {}).get('range', {})
    check(C, 'ANA-11', 'month: from the 1st of this Manila month', str(today.replace(day=1)), r.get('from'),
          r.get('from') == str(today.replace(day=1)))
    r = get('staff', '/analytics/overview?range=year')[1].get('data', {}).get('range', {})
    check(C, 'ANA-12', 'year: from 1 January', str(today.replace(month=1, day=1)), r.get('from'),
          r.get('from') == str(today.replace(month=1, day=1)))
    check(C, 'ANA-13', 'Every range says its time zone', 'Asia/Manila', r.get('timezone'), r.get('timezone') == 'Asia/Manila')

    d = get('staff', '/analytics/overview?range=30d')[1]['data']
    d2 = get('staff', f'/analytics/overview?{SEED}')[1]['data']
    check(C, 'ANA-14', 'Daily buckets up to 62 days, monthly beyond, with no gaps',
          '30 day buckets; 6 month buckets 2026-04..09',
          f"{len(d['trend'])} {d['range']['bucket']}; {len(d2['trend'])} {d2['range']['bucket']} "
          f"{d2['trend'][0]['bucket']}..{d2['trend'][-1]['bucket']}",
          len(d['trend']) == 30 and d['range']['bucket'] == 'day' and d2['range']['bucket'] == 'month'
          and [t['bucket'] for t in d2['trend']] == [f'2026-0{m}' for m in range(4, 10)])

    bad = {
        'unknown range': 'range=fortnight',
        'missing dates': 'range=custom',
        'not a date': 'range=custom&from=2026-02-30&to=2026-03-01',
        'reversed': 'range=custom&from=2026-09-30&to=2026-04-01',
        'ends after today': f'range=custom&from=2026-04-01&to={today + datetime.timedelta(days=1)}',
        'longer than two years': 'range=custom&from=2023-01-01&to=2026-01-01',
        'injection text': "range=custom&from=2026-04-01'%20OR%201=1--&to=2026-09-30",
    }
    for name, query in bad.items():
        code, payload = get('staff', f'/analytics/overview?{query}')
        check(C, f'ANA-15', f'Refused: {name}', '422 bad_range', f"{code} {payload.get('code')}",
              code == 422 and payload.get('code') == 'bad_range')

    # The day boundary is Manila midnight, not UTC midnight: a report filed at
    # 00:30 on 1 November in Manila is stored as 31 October 16:30 UTC.
    rid = sql("SELECT report_id FROM pet_reports WHERE report_type = 'lost' ORDER BY report_id LIMIT 1;")
    sql(f"UPDATE pet_reports SET created_at = '2026-10-31 16:30:00' WHERE report_id = {rid};")
    nov1 = get('staff', '/analytics/overview?range=custom&from=2026-11-01&to=2026-11-01')[1]['data']['metrics']['filed_lost']
    oct31 = get('staff', '/analytics/overview?range=custom&from=2026-10-31&to=2026-10-31')[1]['data']['metrics']['filed_lost']
    check(C, 'ANA-16', 'A report filed 00:30 Manila on 1 Nov counts on 1 Nov, not 31 Oct',
          '1 Nov: 1, 31 Oct: 0', f"1 Nov: {nov1['value']}, 31 Oct: {oct31['value']}",
          nov1['value'] == 1 and oct31['value'] == 0)
    check(C, 'ANA-17', 'The previous period is the same length immediately before',
          '31 Oct is 1 Nov\'s previous: 0, and 1 Nov is 2 Nov\'s previous: 1',
          f"{nov1['previous']}, {get('staff', '/analytics/overview?range=custom&from=2026-11-02&to=2026-11-02')[1]['data']['metrics']['filed_lost']['previous']}",
          nov1['previous'] == 0
          and get('staff', '/analytics/overview?range=custom&from=2026-11-02&to=2026-11-02')[1]['data']['metrics']['filed_lost']['previous'] == 1)
    fresh_reseed()


def number_cases():
    C = 'ANA. Numbers agree with the database'
    d = get('staff', f'/analytics/overview?{SEED}')[1]['data']
    m = d['metrics']
    window = f"created_at >= '{SEED_FROM_UTC}' AND created_at < '{SEED_TO_UTC}'"
    lost = int(sql(f"SELECT COUNT(*) FROM pet_reports WHERE report_type = 'lost' AND {window};"))
    found = int(sql(f"SELECT COUNT(*) FROM pet_reports WHERE report_type = 'found' AND {window};"))
    check(C, 'ANA-20', 'Filed lost and found match a count of pet_reports.created_at',
          f'{lost} lost, {found} found', f"{m['filed_lost']['value']} lost, {m['filed_found']['value']} found",
          m['filed_lost']['value'] == lost and m['filed_found']['value'] == found)
    check(C, 'ANA-21', 'The trend adds up to the totals', lost + found,
          sum(t['lost'] + t['found'] for t in d['trend']),
          sum(t['lost'] + t['found'] for t in d['trend']) == lost + found)
    den = int(sql(f"SELECT COUNT(*) FROM pet_reports WHERE report_type = 'lost' AND publication_status = 'published' AND {window};"))
    num = int(sql(f"SELECT COUNT(*) FROM pet_reports WHERE report_type = 'lost' AND publication_status = 'published' "
                  f"AND status = 'returned' AND {window};"))
    rate = m['recovery_rate']
    want = round(100 * num / den, 1) if den else None
    check(C, 'ANA-22', 'Recovery rate = returned / published lost filed in the range',
          f'{num}/{den} = {want}', f"{rate['numerator']}/{rate['denominator']} = {rate['value']}",
          (rate['numerator'], rate['denominator'], rate['value']) == (num, den, want))
    published = int(sql("SELECT COUNT(*) FROM pet_reports WHERE publication_status = 'published';"))
    check(C, 'ANA-23', 'Published now matches the table', published, m['published_now']['value'],
          m['published_now']['value'] == published)

    keys = set()
    for section in SECTIONS:
        data = get('admin', f'/analytics/{section}?{SEED}')[1]['data']
        keys |= {k for k in data['metrics'] if k not in data['definitions'] and k != 'filed_total'}
    check(C, 'ANA-24', 'Every metric shown has a definition', '[]', sorted(keys), not keys)

    empty = get('staff', '/analytics/recovery?range=custom&from=2025-01-01&to=2025-01-31')[1]['data']['metrics']
    check(C, 'ANA-25', 'An empty range gives zeros and no rate, not an error', 'rate None, 0/0',
          f"rate {empty['recovery_rate']['value']}, {empty['recovery_rate']['numerator']}/{empty['recovery_rate']['denominator']}",
          empty['recovery_rate']['value'] is None and empty['recovery_rate']['denominator'] == 0)


def privacy_cases():
    C = 'ANA. Privacy'
    places = get('staff', f'/analytics/recovery?{SEED}')[1]['data']['by_place']
    named = [p for p in places if p['city'] is not None]
    small = [p for p in named if p['filed'] < 3]
    check(C, 'ANA-30', 'No named city has fewer than 3 reports', '[]', small, not small)
    published = int(sql("SELECT COUNT(*) FROM pet_reports WHERE publication_status = 'published' "
                        f"AND created_at >= '{SEED_FROM_UTC}' AND created_at < '{SEED_TO_UTC}';"))
    total = sum(p['filed'] for p in places)
    other = [p for p in places if p['city'] is None]
    check(C, 'ANA-31', 'Small cities fold into one "Other places" row; nothing is lost', f'{published} in all',
          f"{total} in all, other = {other[0]['filed'] if other else 0} over {other[0]['places'] if other else 0} cities",
          total == published and len(other) <= 1)
    # The map (1 Dec 2026): the same rule, and every report accounted for.
    code, payload = get('staff', f'/analytics/places-map?{SEED}')
    mapped = payload.get('data', {})
    drawn = mapped.get('cities', [])
    check(C, 'ANA-34', 'Map: no city with fewer than 3 reports is drawn, and each drawn city has a boundary', 'none small',
          [(c['city'], c['filed']) for c in drawn if c['filed'] < 3 or not c.get('geometry')],
          code == 200 and bool(drawn) and all(c['filed'] >= 3 and c.get('geometry', {}).get('type') in ('Polygon', 'MultiPolygon') for c in drawn))
    shown_total = sum(c['filed'] for c in drawn) + mapped.get('not_shown', {}).get('filed', 0)
    check(C, 'ANA-35', 'Map: drawn plus not drawn is every published report in the range', f'{published}', f'{shown_total}',
          shown_total == published)
    denied = get('customer', f'/analytics/places-map?{SEED}')[0]
    check(C, 'ANA-36', 'Map: a customer cannot open it', 403, denied, denied == 403)
    leaks = {}
    for section in SECTIONS:
        text = json.dumps(get('admin', f'/analytics/{section}?{SEED}')[1])
        if private_text(text):
            leaks[section] = private_text(text)
    check(C, 'ANA-32', 'No section carries an email, phone, pin, IP, label, reporter or note', '{}', leaks, not leaks)


# ====================================================================== CSV
def csv_unit_cases():
    C = 'CSV. Cells are safe to open in a spreadsheet'
    php = r"""require '/app/api/analytics.php';
echo csv_lines([['=SUM(A1:A9)', '+cmd|/c calc', '-1+1', '@formula', "\tTAB", "\rCR", 'Parañaque', 5, -3, 2.5, null, 'safe, "quoted"']]);"""
    # Bytes, not text: text mode would turn the carriage return into a newline.
    out = subprocess.run(['docker', 'compose', 'exec', '-T', 'api', 'php', '-r', php], cwd=ROOT,
                         capture_output=True, env={**os.environ, 'MSYS_NO_PATHCONV': '1'}).stdout.decode('utf-8')
    # fputcsv quotes a cell holding a space, tab, CR, comma or quote.
    want = ("'=SUM(A1:A9),\"'+cmd|/c calc\",'-1+1,'@formula,\"'\tTAB\",\"'\rCR\",Parañaque,5,-3,2.5,,"
            "\"safe, \"\"quoted\"\"\"\n")
    check(C, 'CSV-1', '= + - @ tab and CR are prefixed with an apostrophe; numbers, accents and quoting kept',
          repr(want), repr(out), out == want)


def csv_cases():
    C = 'CSV. Exports'
    code, headers, body = raw('staff', f'/analytics/export?section=overview&{SEED}')
    check(C, 'CSV-2', 'A Pet Coordinator downloads a CSV', '200 text/csv, attachment, UTF-8 BOM',
          f"{code} {headers.get('Content-Type')}, {headers.get('Content-Disposition')}, {body[:3]!r}",
          code == 200 and headers.get('Content-Type', '').startswith('text/csv')
          and 'attachment; filename="pawsandfound-overview-2026-04-01-to-2026-09-30.csv"' == headers.get('Content-Disposition')
          and body[:3] == b'\xef\xbb\xbf')
    for role, want in (('guest', 401), ('customer', 403)):
        code = raw(role, f'/analytics/export?section=overview&{SEED}')[0]
        check(C, 'CSV-3', f'A {role} cannot export', want, code, code == want)
    code = raw('staff', f'/analytics/export?section=security&{SEED}')[0]
    check(C, 'CSV-4', 'A Pet Coordinator cannot export the security section either', 403, code, code == 403)
    code = raw('staff', '/analytics/export?section=overview&range=fortnight')[0]
    check(C, 'CSV-5', 'An export takes the same range rules', 422, code, code == 422)

    # The same numbers as the screen, for the same range.
    text = body.decode('utf-8-sig')
    screen = get('staff', f'/analytics/overview?{SEED}')[1]['data']['metrics']
    # The metric rows come before the Definitions rows, which repeat the keys.
    rows = {}
    for line in text.splitlines():
        if ',' in line:
            rows.setdefault(line.split(',')[0], line.split(',')[1])
    differ = {k: (rows.get(k), v.get('value')) for k, v in screen.items()
              if str(v.get('value') if v.get('value') is not None else '') != rows.get(k)}
    check(C, 'CSV-6', 'Every metric in the CSV equals the screen', '{}', differ, not differ)

    # User-typed text in an export: a legacy (pre-PSGC) place typed by hand.
    # Three reports, so the city is shown by name rather than folded.
    ids = sql("SELECT r.location_id FROM pet_reports r WHERE r.publication_status = 'published' "
              f"AND r.created_at >= '{SEED_FROM_UTC}' AND r.created_at < '{SEED_TO_UTC}' ORDER BY r.report_id LIMIT 3;").split()
    sql(f"UPDATE locations SET city_code = NULL, city = '=HYPERLINK(\"http://x\",\"Parañaque\")', province = '@cmd' "
        f"WHERE location_id IN ({','.join(ids)});")
    code, _, body = raw('staff', f'/analytics/export?section=recovery&{SEED}')
    text = body.decode('utf-8-sig')
    cells = [c for line in text.splitlines() for c in line.split(',')]
    live = [c for c in cells if c[:1] in ('=', '+', '@') or c[:2] in ('"=', '"+', '"@')]
    check(C, 'CSV-7', 'A typed place name cannot become a formula; Filipino letters survive',
          "'=HYPERLINK... with Parañaque; no live formula",
          f"{'\'=HYPERLINK' in text or '\"\'=HYPERLINK' in text}, Parañaque {'Parañaque' in text}, live {live[:3]}",
          ("'=HYPERLINK" in text) and 'Parañaque' in text and not live)
    leaks = {}
    for section in SECTIONS:
        t = raw('admin', f'/analytics/export?section={section}&{SEED}')[2].decode('utf-8-sig')
        found = [w for w in ('@example.com', 'location_label', 'password', 'ip_address') if w in t]
        if found:
            leaks[section] = found
    check(C, 'CSV-8', 'No export carries an email, label, password or IP address', '{}', leaks, not leaks)
    fresh_reseed()


# ====================================================================== LOC
def locate_cases():
    C = 'LOC. Place suggestions from a map pin'
    points = {
        'Quezon City (Diliman)': ((14.6537, 121.0687), 'Quezon City'),
        'Makati (Ayala)': ((14.5547, 121.0244), 'Makati'),
        'Cebu City (Fuente Osmeña)': ((10.3110, 123.8916), 'Cebu'),
        'Davao City (Poblacion)': ((7.0731, 125.6128), 'Davao'),
    }
    for name, ((lat, lng), want) in points.items():
        code, payload = get('guest', f'/reference/locate?lat={lat}&lng={lng}')
        got = (payload.get('data') or {}).get('city_name')
        check(C, 'LOC-1', f'A pin in {name} suggests that city', want, f'{code} {got}',
              code == 200 and got is not None and want.lower() in got.lower())
    for name, (lat, lng) in {'Manila Bay': (14.52, 120.80), 'outside the Philippines': (35.68, 139.69),
                             'the West Philippine Sea': (15.0, 117.0)}.items():
        code, payload = get('guest', f'/reference/locate?lat={lat}&lng={lng}')
        check(C, 'LOC-2', f'A pin in {name} suggests nothing', '200 null', f"{code} {payload.get('data')}",
              code == 200 and payload.get('data') is None)
    for query in ('lat=abc&lng=121', 'lat=14.6', "lat=14.6'%20OR%201=1&lng=121"):
        code = get('guest', f'/reference/locate?{query}')[0]
        check(C, 'LOC-3', f'Refused: {query}', 422, code, code == 422)
    code, payload = get('guest', '/reference/locate?lat=14.6537&lng=121.0687')
    check(C, 'LOC-4', 'A suggestion carries only PSGC codes and names', "['area_code', 'area_name', 'city_code', 'city_name']",
          sorted(payload.get('data') or {}), sorted(payload.get('data') or {}) == ['area_code', 'area_name', 'city_code', 'city_name'])

    cities = get('guest', '/reference/cities?area=1300000000')[1].get('data', [])
    missing = [c['name'] for c in cities if not c.get('center')]
    check(C, 'LOC-5', 'Every Metro Manila city comes with a centre to move the map to', '[]', missing,
          cities and not missing)
    wrong = []
    for c in cities:
        got = (get('guest', f"/reference/locate?lat={c['center']['lat']}&lng={c['center']['lng']}")[1].get('data') or {})
        if got.get('city_code') != c['code']:
            wrong.append(f"{c['name']} -> {got.get('city_name')}")
    check(C, 'LOC-6', "Each Metro Manila centre falls inside its own city", '[]', wrong, not wrong)
    n = sql('SELECT COUNT(*) FROM ph_cities c LEFT JOIN ph_city_boundaries b ON b.city_code = c.city_code '
            'WHERE b.city_code IS NULL;')
    check(C, 'LOC-7', 'Every PSGC city and municipality has a boundary', '0 without', f'{n} without', n == '0')


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    audit.require_local_api()
    reseed()
    try:
        for suite in (access_cases, range_cases, number_cases, privacy_cases, csv_unit_cases, csv_cases, locate_cases):
            suite()
    finally:
        failed = [r for r in results if not r[5]]
        for category, tid, description, expected, actual, ok in results:
            print(f"  {'PASS' if ok else 'FAIL'}  {tid:<9} {description}" + ('' if ok else f'\n            expected {expected}\n            got      {actual}'))
        print(f'\n{len(results) - len(failed)}/{len(results)} passed')
        print('\nRestoring the demonstration data...')
        reseed()
    sys.exit(0 if not failed else 1)
