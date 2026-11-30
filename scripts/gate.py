"""
The whole test gate, as one command with one honest exit code.

    python scripts/gate.py               every step, in the order below
    python scripts/gate.py --only audit  named steps (comma-separated)
    python scripts/gate.py --list        the step names

Runs every step even after a failure, so one run shows everything that is
wrong, then exits non-zero if any step did. Before this file the gate was a list
of commands in docs/CURRENT_STATE.md, and whoever ran it read the output.

Local only: several steps reseed the database. They refuse any API or database
that is not this machine (scripts/audit.py). PAWS_RUNTIME picks `docker` (the
default) or `xampp` (legacy V1); see RUNTIMES below. Browser steps need `npm run dev`
running, and the repository must be left alone while they run: Tailwind scans
tracked files, so saving one pushes an update into the open test pages.
"""
import argparse
import os
import shutil
import subprocess
import sys
import tempfile
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NPM = shutil.which('npm') or 'npm'
PY = sys.executable
HERE = 'scripts'

# Where the suites run. `docker` (the V2 default, docs/v2/DECISIONS.md D7): the
# PHP 8.3 API container and the devdb MySQL from docker-compose.yml. `xampp`:
# the legacy V1 setup (Apache + PHP 8.2, MariaDB 10.4 on 3307). A value already
# set in the environment wins, so any one of these can still be overridden.
RUNTIME = os.environ.get('PAWS_RUNTIME', 'docker')
RUNTIMES = {
    'docker': {
        'PAWS_API': 'http://127.0.0.1:8080/pawsandfound/api',   # not localhost: Windows tries ::1 first and waits 2 s
        'PAWS_MYSQL': r'C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe',
        'PAWS_MYSQL_ARGS': '-u root -h 127.0.0.1 -P 3380',
        'MYSQL_PWD': 'paws-local',   # docker-compose.yml's throwaway local password
        'PAWS_PARITY_XAMPP': '0',
    },
    'xampp': {
        'PAWS_API': 'http://localhost/pawsandfound/api',
        'PAWS_MYSQL': r'C:\xampp\mysql\bin\mysql.exe',
        'PAWS_MYSQL_ARGS': '-u root -h 127.0.0.1 -P 3307',
        'PAWS_PARITY_XAMPP': '1',
    },
}
PHP = os.environ.get('PAWS_PHP', r'C:\xampp\php\php.exe')


def npm(*args):
    return [NPM, 'run', *args]


def php(name):
    if RUNTIME == 'docker':
        return ['docker', 'compose', 'exec', '-T', 'api', 'php', f'/app/{HERE}/{name}']
    return [PHP, f'{HERE}/{name}']


def py(name, *args):
    return [PY, f'{HERE}/{name}', *args]


# (name, command, reseed first). Browser suites start from fresh data, because
# the ones before them change it.
STEPS = [
    ('harness', py('harness_guard.py'), False),
    ('lint', npm('lint'), False),
    ('build', npm('build'), False),
    ('bundle', npm('check:bundle'), False),
    ('contract', npm('test:contract'), False),
    ('identity', php('identity_rules.php'), False),
    ('report-rules', php('report_rules.php'), False),
    ('scores', php('match_scores.php'), False),
    ('controls', py('report_controls.py'), False),
    ('migrations', py('migration_parity.py'), False),
    ('encoding', py('docker_db.py', 'mysql84', '--check'), False),
    ('publication', py('publication_workflow.py'), False),
    ('sessions', py('session_activity.py'), False),
    ('admin-levels', py('admin_levels.py'), False),
    ('audit-guard', py('audit_target_guard.py'), False),
    ('client-ip', php('client_ip.php'), False),
    # V2 Phase 1: production configuration fails closed.
    ('config', php('config_failclosed.php'), False),
    ('psgc', py('psgc_reference.py', 'check'), False),
    ('audit', py('audit_cases.py'), False),
    ('auth-lifecycle', py('auth_lifecycle.py'), False),
    ('multi-device', py('multi_device.py'), False),
    # V2 Phase 1: revisions, uploads, private photographs, rate limits, allowlists.
    ('phase1', py('phase1_hardening.py'), False),
    ('phase2', py('phase2_analytics.py'), False),
    # V2 Phase 3: AI foundation and features, in test mode (no network).
    ('phase3', py('phase3_ai.py'), False),
    ('ui', npm('test:ui'), True),
    ('signout', npm('test:signout'), True),
    ('feedback', npm('test:feedback'), True),
    ('report-ui', npm('test:report-ui'), True),
    ('workflow-ui', npm('test:workflow-ui'), True),
    ('session-ui', npm('test:session-ui'), True),
    ('admin-levels-ui', npm('test:admin-levels-ui'), True),
    # V2 D11-D14: Help assistant, search by meaning, pet detection, push (test mode).
    ('features-ui', npm('test:features-ui'), True),
    ('a11y', npm('a11y'), True),
    ('city', php('city_fallback.php'), False),
    ('calendar', php('calendar_today.php'), False),
    ('matching-log', php('matching_log.php'), False),
    ('i18n', npm('test:i18n'), False),
    ('disclaimer', npm('test:disclaimer'), False),
    ('privacy-ack', py('privacy_ack.py'), False),
    ('i18n-ui', npm('test:i18n-ui'), True),
    # V2 Phase 4A: installable app and honest offline (builds its own preview).
    ('pwa', npm('test:pwa'), True),
]


def reseed():
    sys.path.insert(0, os.path.join(ROOT, HERE))
    import audit
    audit.reseed()


def run_steps(steps, log_dir, on_reseed=reseed):
    """Run each step; return [(name, exit code, seconds, last output line)]."""
    results = []
    env = {**os.environ, 'PYTHONIOENCODING': 'utf-8'}
    env.setdefault('PAWS_BASE', 'http://localhost:5173')
    for name, command, fresh in steps:
        started = time.time()
        log_path = os.path.join(log_dir, f'{name}.log')
        with open(log_path, 'w', encoding='utf-8', errors='replace') as log:
            try:
                if fresh:
                    on_reseed()
                code = subprocess.run(command, cwd=ROOT, env=env, stdout=log,
                                      stderr=subprocess.STDOUT, timeout=3600).returncode
            except Exception as error:  # noqa: BLE001 - a step that cannot run has failed
                log.write(f'\nGATE: could not run this step: {error}\n')
                code = 125
        with open(log_path, encoding='utf-8', errors='replace') as log:
            lines = [line.strip() for line in log if line.strip()]
        results.append((name, code, time.time() - started, lines[-1] if lines else ''))
        print(f'  {"PASS" if code == 0 else "FAIL"}  {name:<16} exit {code:<4} '
              f'{results[-1][2]:7.1f}s  {results[-1][3][:70]}', flush=True)
    return results


def main():
    # A suite's last line can hold any character; Windows redirects to cp1252.
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    parser = argparse.ArgumentParser()
    parser.add_argument('--only', help='comma-separated step names')
    parser.add_argument('--list', action='store_true')
    parser.add_argument('--log-dir', help='where each step writes its full output')
    args = parser.parse_args()
    if args.list:
        print('\n'.join(step[0] for step in STEPS))
        return 0

    steps = STEPS
    if args.only:
        wanted = args.only.split(',')
        unknown = set(wanted) - {step[0] for step in STEPS}
        if unknown:
            print(f'Unknown step(s): {", ".join(sorted(unknown))}')
            return 2
        steps = [step for step in STEPS if step[0] in wanted]

    if RUNTIME not in RUNTIMES:
        print(f'PAWS_RUNTIME must be one of {", ".join(RUNTIMES)}')
        return 2
    for key, value in RUNTIMES[RUNTIME].items():
        os.environ.setdefault(key, value)
    # The seeded demonstration accounts' shared password (README, "Signing
    # in"; audit.py's default). The browser suites refuse to guess it.
    os.environ.setdefault('PAWS_PW', 'demo1234')
    if RUNTIME == 'docker':
        up = subprocess.run(['docker', 'compose', 'up', '-d', 'devdb', 'api'], cwd=ROOT,
                            capture_output=True, text=True, encoding='utf-8', errors='replace')
        if up.returncode:
            print('Could not start the Docker devdb and api services:\n' + up.stderr[-600:])
            return 2
    print(f'Runtime: {RUNTIME}  API {os.environ["PAWS_API"]}  MySQL {os.environ["PAWS_MYSQL_ARGS"]}',
          flush=True)

    log_dir = args.log_dir or tempfile.mkdtemp(prefix='paws-gate-')
    os.makedirs(log_dir, exist_ok=True)
    print(f'Logs: {log_dir}', flush=True)
    results = run_steps(steps, log_dir)
    failed = [row for row in results if row[1] != 0]
    print(f'\n{len(results) - len(failed)}/{len(results)} steps passed')
    for name, code, _, _ in failed:
        print(f'  FAILED: {name} (exit {code}), see {os.path.join(log_dir, name + ".log")}')
    return 1 if failed else 0


if __name__ == '__main__':
    sys.exit(main())
