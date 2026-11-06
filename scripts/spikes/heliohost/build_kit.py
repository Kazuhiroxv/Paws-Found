"""
Builds the Phase 0.5 HelioHost compatibility kit: a folder and a zip to extract
into the web root of a fresh hosting account.

    python scripts/spikes/heliohost/build_kit.py [OUT_DIR]

OUT_DIR defaults to C:\\Projects\\paws-v2-phase0-evidence\\heliohost, outside the
repository, because the kit carries a random access token. The token is printed
once and written to OUT_DIR/kit-token.txt; it is a throwaway test value that
stops strangers from running the probe, not a credential for anything else.

Contents (all relative to the web root):
  .htaccess, index.html, assets/   a tiny single-page app behind V1's own SPA rules
  options-test/                    a folder whose .htaccess holds only `Options -Indexes`
  api/                             V1's api/.htaccess and uploads/.htaccess, verbatim,
                                   in front of a request echo
  api-fixed/                       the same, with the Options lines replaced
  p05/                             the probe, and a deny-all folder for private files
"""
import os
import re
import secrets
import shutil
import sys
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(os.path.dirname(HERE)))
OUT = sys.argv[1] if len(sys.argv) > 1 else r'C:\Projects\paws-v2-phase0-evidence\heliohost'
KIT = os.path.join(OUT, 'kit')
TOKEN = secrets.token_urlsafe(24)
REPORTS = os.path.join(HERE, 'p05-reports.csv')


def read(path):
    with open(path, encoding='utf-8') as f:
        return f.read()


def write(rel, text):
    path = os.path.join(KIT, rel)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf-8', newline='\n') as f:
        f.write(text)


SPA_HTML = """<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Phase 0.5 SPA routing check</title>
<link rel="stylesheet" href="/assets/index-p05a1b2.css">
<script type="module" src="/assets/index-p05a1b2.js"></script>
</head>
<body><main id="root">If this text stays, the script asset did not load.</main></body>
</html>
"""

SPA_JS = """// Stands in for a Vite bundle: a hashed asset under /assets that routes on the client.
const root = document.getElementById('root')
function render() {
  const path = location.pathname
  root.innerHTML = '<h1>SPA routing check</h1>' +
    '<p id="route">Route: <code>' + path.replace(/[<>&]/g, '') + '</code></p>' +
    '<nav><a href="/explore" data-link>/explore</a> · <a href="/pet/12/details" data-link>/pet/12/details</a> · <a href="/" data-link>/</a></nav>'
  window.__p05 = { path, scriptLoaded: true, cssLoaded: getComputedStyle(document.body).getPropertyValue('--p05').trim() === 'ok' }
}
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[data-link]')
  if (!a) return
  e.preventDefault()
  history.pushState({}, '', a.getAttribute('href'))
  render()
})
window.addEventListener('popstate', render)
render()
"""

SPA_CSS = """:root { --p05: ok; }
body { font: 16px system-ui, sans-serif; max-width: 40rem; margin: 2rem auto; padding: 0 1rem; }
"""

OPTIONS_TEST_HTACCESS = """# The one directive V1's api/.htaccess and api/uploads/.htaccess carry that
# Plesk-managed hosts are reported to reject. If this folder answers 500, they do.
Options -Indexes
"""


def fixed_api_htaccess(text):
    # api/ always has index.php, so a directory request never lists anything.
    return text.replace('# Never list the directory if the rewrite is ever switched off.\nOptions -Indexes\n',
                        '# Options is not allowed on this host. api/ has an index.php, so a\n'
                        '# directory request is routed to it and never listed.\n')


def fixed_uploads_htaccess(text):
    replacement = ('# No directory listing. `Options` is not allowed on this host, so a\n'
                   '# request for the folder itself is refused with mod_rewrite instead.\n'
                   '<IfModule mod_rewrite.c>\n'
                   '  RewriteEngine On\n'
                   '  RewriteCond %{REQUEST_FILENAME} -d\n'
                   '  RewriteRule ^ - [F]\n'
                   '</IfModule>\n')
    return text.replace('# No directory listing.\nOptions -Indexes -ExecCGI\n', replacement)


def schema_for_probe():
    text = read(os.path.join(REPO, 'database', 'schema.sql'))
    text = re.sub(r'CREATE DATABASE IF NOT EXISTS pawsandfound[^;]*;', '', text)
    text = text.replace('USE pawsandfound;', '')
    return '\n'.join(line for line in text.splitlines() if not line.lstrip().startswith('--')) + '\n'


def main():
    if os.path.exists(KIT):
        shutil.rmtree(KIT)
    spa_rules = read(os.path.join(REPO, 'public', '.htaccess'))
    assert 'RewriteBase /pawsandfound/' in spa_rules
    write('.htaccess', spa_rules.replace('RewriteBase /pawsandfound/', 'RewriteBase /'))
    write('index.html', SPA_HTML)
    write('assets/index-p05a1b2.js', SPA_JS)
    write('assets/index-p05a1b2.css', SPA_CSS)
    write('options-test/.htaccess', OPTIONS_TEST_HTACCESS)
    write('options-test/index.html', '<!doctype html><title>ok</title><p>options-test ok</p>\n')

    api_rules = read(os.path.join(REPO, 'api', '.htaccess'))
    upload_rules = read(os.path.join(REPO, 'api', 'uploads', '.htaccess'))
    fixed_api, fixed_uploads = fixed_api_htaccess(api_rules), fixed_uploads_htaccess(upload_rules)
    assert 'Options' not in fixed_api.replace('# Options', '') and 'Options -' not in fixed_uploads
    echo = read(os.path.join(HERE, 'echo.php')).replace('__PROBE_TOKEN__', TOKEN)
    for folder, rules, uploads in (('api', api_rules, upload_rules), ('api-fixed', fixed_api, fixed_uploads)):
        write(f'{folder}/.htaccess', rules)
        write(f'{folder}/index.php', echo)
        write(f'{folder}/uploads/.htaccess', uploads)
        # Must be refused, never run: the second defence the uploads folder relies on.
        write(f'{folder}/uploads/exec-test.php', "<?php echo 'EXECUTED';\n")
        write(f'{folder}/uploads/sample.txt', 'not an image\n')

    write('p05/index.php', read(os.path.join(HERE, 'probe.php')).replace('__PROBE_TOKEN__', TOKEN))
    write('p05/private-denied/.htaccess', '# Private test files. Nothing here is served directly.\nRequire all denied\n')
    write('p05/private-denied/schema.sql.txt', schema_for_probe())
    # Synthetic, no personal data: Phase 0's spatial-read test table.
    write('p05/private-denied/reports.csv.txt', read(REPORTS))

    zip_path = os.path.join(OUT, 'paws-p05-kit.zip')
    with zipfile.ZipFile(zip_path, 'w', zipfile.ZIP_DEFLATED) as z:
        for base, _, files in os.walk(KIT):
            for name in files:
                full = os.path.join(base, name)
                z.write(full, os.path.relpath(full, KIT).replace(os.sep, '/'))
    with open(os.path.join(OUT, 'kit-token.txt'), 'w', encoding='utf-8') as f:
        f.write(TOKEN + '\n')
    print(f'kit: {KIT}\nzip: {zip_path}\ntoken written to {os.path.join(OUT, "kit-token.txt")}')


if __name__ == '__main__':
    main()
