"""
Paws&Found 2.0 Phase 3.5I: the app without AI.

    python scripts/ai_degrade_check.py off        expects AI_MODE=off
    python scripts/ai_degrade_check.py unavailable  expects AI_MODE=live with a provider that
                                                   cannot be reached (or no keys, in development)

Checks that the AI features refuse or fall back cleanly and that filing,
traditional matching and analytics still work. The caller sets the mode
(the api container's environment) before running it. Reseeds at the end.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import audit  # noqa: E402
from audit import check, file_report, multipart, reseed, results, session, sql  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def call(role, method, path, body=None):
    return session(role).call(method, path, body)


def photo():
    with open(os.path.join(ROOT, 'src', 'assets', 'pet-012-dog.jpg'), 'rb') as f:
        body, ctype = multipart([], [('photo', 'dog.jpg', f.read())])
    return session('customer').call('POST', '/ai/photo', raw=body, content_type=ctype)


def core_still_works(C):
    rid, _ = file_report('customer', report_type='lost', species='dog', pet_name='Degrade Test')
    status = sql(f'SELECT publication_status FROM pet_reports WHERE report_id = {rid};')
    check(C, 'CORE-1', 'A report can be filed and published by hand', 'published', status, status == 'published')
    code = call('customer', 'GET', f'/reports/{rid}')[0]
    check(C, 'CORE-2', 'Its page loads', 200, code, code == 200)
    code, payload = call('staff', 'GET', '/matches')
    check(C, 'CORE-3', 'Traditional matching (the match queue) still answers', 200, code, code == 200 and 'data' in payload)
    code = call('staff', 'GET', '/analytics/overview?range=year')[0]
    check(C, 'CORE-4', 'The Reporting Center still answers', 200, code, code == 200)


def mode_off():
    C = 'OFF. AI switched off'
    mode = call('guest', 'GET', '/config')[1]['data'].get('ai_mode')
    check(C, 'OFF-1', 'The browser is told AI is off (the page hides AI panels)', 'off', mode, mode == 'off')
    for name, (code, payload) in {'photo': photo(), 'draft': call('customer', 'POST', '/ai/draft', {'text': 'aso'}),
                                  'ask': call('staff', 'POST', '/ai/ask', {'question': 'How many reports?'})}.items():
        check(C, 'OFF-2', f'/ai/{name} says AI is off, cleanly', '503 ai_off', f"{code} {payload.get('code')}",
              code == 503 and payload.get('code') == 'ai_off')
    for path in ('/reports/1/visual-matches', '/reports/1/triage'):
        code, payload = call('staff', 'GET', path)
        check(C, 'OFF-3', f'{path} is off too', '503 ai_off', f"{code} {payload.get('code')}",
              code == 503 and payload.get('code') == 'ai_off')
    core_still_works(C)


def mode_unavailable():
    C = 'DOWN. Provider unavailable'
    sql("DELETE FROM auth_rate_limits WHERE action IN ('ai_assist', 'ai_assist_day', 'ai_ask', 'ai_visual');")
    mode = call('guest', 'GET', '/config')[1]['data'].get('ai_mode')
    check(C, 'DOWN-1', 'The API is in live mode', 'live', mode, mode == 'live')
    code, payload = photo()
    d = payload.get('data', {})
    check(C, 'DOWN-2', 'Photo help falls back to the photo\'s colours and says AI was unavailable', '200 pixels ai_unavailable',
          f"{code} {d.get('source')} {d.get('note')}", code == 200 and d.get('source') == 'pixels' and d.get('note') == 'ai_unavailable')
    code, payload = call('customer', 'POST', '/ai/draft', {'text': 'Nawawala ang aso ko kahapon'})
    d = payload.get('data', {})
    check(C, 'DOWN-3', 'Words fall back to the word rules', '200 rules, lost dog',
          f"{code} {d.get('source')} {d.get('suggestions', {}).get('species', {}).get('value')}",
          code == 200 and d.get('source') == 'rules' and d['suggestions']['species']['value'] == 'dog')
    code, payload = call('staff', 'POST', '/ai/ask', {'question': 'How many reports were filed this year?'})
    d = payload.get('data', {})
    check(C, 'DOWN-4', 'Ask Paws Data falls back to keywords and the template, with the facts', '200 rules template',
          f"{code} {d.get('route_source')} {d.get('phrase_source')} facts={len(d.get('facts', []))}",
          code == 200 and d.get('route_source') == 'rules' and d.get('phrase_source') == 'template' and d.get('facts'))
    code, payload = call('customer', 'GET', '/reports/1/visual-matches')
    bases = {c['visual_basis'] for c in payload.get('data', {}).get('candidates', [])}
    check(C, 'DOWN-5', 'Visual matches fall back to colour and layout', "{'colour_layout'}", bases,
          code == 200 and bases == {'colour_layout'})
    outcomes = sql("SELECT GROUP_CONCAT(DISTINCT outcome ORDER BY outcome) FROM ai_requests WHERE mode = 'live';")
    check(C, 'DOWN-6', 'The failed calls are recorded as failures, not successes', 'no ok', outcomes,
          outcomes is not None and 'ok' not in (outcomes or '').split(','))
    core_still_works(C)


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    audit.require_local_api()
    reseed()
    audit._sessions.clear()
    try:
        {'off': mode_off, 'unavailable': mode_unavailable}[sys.argv[1]]()
    finally:
        failed = [r for r in results if not r[5]]
        for category, tid, description, expected, actual, ok in results:
            print(f"  {'PASS' if ok else 'FAIL'}  {tid:<8} {description}" + ('' if ok else f'\n            expected {expected}\n            got      {actual}'))
        print(f'\n{len(results) - len(failed)}/{len(results)} passed')
        reseed()
    sys.exit(0 if not failed else 1)
