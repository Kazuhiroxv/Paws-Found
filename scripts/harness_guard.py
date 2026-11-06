"""
Proves the test harness itself fails when SQL fails.

    python scripts/harness_guard.py        (npm run test:harness; first gate step)

The failures here are deliberate and isolated: they only ever run inside this
file, against a table that does not exist or a throwaway seed file, and change
no data. Needs the local database.

Why it exists: audit.py's sql() and reseed() used to ignore the client's exit
status. A bad query returned an empty string, so a check that a row is absent
passed; a seed that stopped halfway left a suite running on stale data.
"""
import os
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import audit  # noqa: E402
import gate  # noqa: E402

results = []


def check(name, ok, detail=''):
    results.append(bool(ok))
    print(f'  {"PASS" if ok else "FAIL"}  {name}' + (f'  ({detail})' if detail and not ok else ''))


def raises_sql_failure(action):
    try:
        action()
    except audit.SqlFailure as failure:
        return str(failure)
    return None


if not audit.db_reachable():
    print('  Cannot reach the local database, so the harness cannot be proved.')
    sys.exit(2)

# 1. A bad query is an error, not an empty answer.
BAD = 'SELECT * FROM deliberately_missing_table_for_harness_guard'
message = raises_sql_failure(lambda: audit.sql(BAD))
check('sql(): a failing statement raises SqlFailure', message is not None)
check('sql(): the failure names the query and the server error',
      message is not None and BAD in message and 'deliberately_missing' in message, message)
check('sql(): a good statement still answers', audit.sql('SELECT 40 + 2') == '42')
check('sql(): a statement that legitimately finds nothing is still empty, not an error',
      audit.sql('SELECT 1 FROM users WHERE user_id = -1') == '')

# 2. A check that wants a refusal has its own, explicit door.
check('sql_refused(): reports the error for a refused statement', 'deliberately_missing' in audit.sql_refused(BAD))
check('sql_refused(): empty when the statement ran', audit.sql_refused('SELECT 1') == '')

# 3. A reseed that stops is an error. The file fails on its first statement, so
# nothing is changed.
with tempfile.TemporaryDirectory() as folder:
    broken = os.path.join(folder, 'broken-seed.sql')
    with open(broken, 'w', encoding='utf-8') as f:
        f.write('THIS IS NOT SQL;\n')
    message = raises_sql_failure(lambda: audit.reseed(broken))
    check('reseed(): a seed file with an error raises SqlFailure', message is not None)

    # 4. The exception reaches the process exit code. A miniature suite that only
    # does what the real ones do: import audit, query, and otherwise pass.
    suite = os.path.join(folder, 'mini_suite.py')
    with open(suite, 'w', encoding='utf-8') as f:
        f.write('import sys\n'
                f'sys.path.insert(0, {HERE!r})\n'
                'import audit\n'
                f'audit.sql({BAD!r})\n'
                'print("reached the end")\n'
                'sys.exit(0)\n')
    out = subprocess.run([sys.executable, suite], capture_output=True, text=True, encoding='utf-8')
    check('a suite whose SQL fails exits non-zero', out.returncode != 0, f'exit {out.returncode}')
    check('...and never reaches its passing exit', 'reached the end' not in out.stdout)
    check('...and says why on stderr', 'SqlFailure' in out.stderr)

    # 5. The gate carries a step's failure to its own exit code, runs on past
    # it, and treats a step that cannot start as a failure.
    ok_step = ('good', [sys.executable, '-c', 'print("fine")'], False)
    bad_step = ('bad', [sys.executable, suite], False)
    missing = ('missing', [os.path.join(folder, 'no-such-program.exe')], False)
    after = ('after', [sys.executable, '-c', 'print("ran after the failure")'], False)

    def reseed_breaks():
        raise audit.SqlFailure('reseed failed')
    fresh = ('needs-seed', [sys.executable, '-c', 'print("should not run")'], True)

    print('  (the next lines are the gate running deliberate failures)')
    rows = gate.run_steps([ok_step, bad_step, missing, after, fresh], folder, on_reseed=reseed_breaks)
    codes = {row[0]: row[1] for row in rows}
    check('gate: a passing step is exit 0', codes['good'] == 0)
    check('gate: a suite failing on SQL is a failed step', codes['bad'] != 0)
    check('gate: a step that cannot start is a failed step', codes['missing'] != 0)
    check('gate: later steps still run', codes['after'] == 0)
    check('gate: a failed reseed fails the step that needed it', codes['needs-seed'] != 0)

# 6. Static: the suites that had no failing exit path now have one.
with open(os.path.join(HERE, 'a11y.mjs'), encoding='utf-8') as f:
    check('a11y.mjs sets a failing exit code when axe finds violations', 'process.exitCode = 1' in f.read())

print(f'\n{sum(results)}/{len(results)} passed')
sys.exit(0 if all(results) else 1)
