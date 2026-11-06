<?php
/**
 * Phase 0.5 hosting probe (docs/v2/PHASE0.md, "Phase 0.5"). Deployed to the kit's
 * /p05/ folder by build_kit.py, which writes a fresh random token into it.
 *
 * It answers only explicit capability questions and never prints: phpinfo(),
 * the environment, client or server IP addresses, cookies or session ids,
 * credentials, or absolute paths. Database credentials arrive in one POST, are
 * used for that request and are never stored or echoed.
 *
 * Deliberately light. HelioHost bans load testing, so nothing here loops more
 * than a few dozen small queries, and run_probe.py calls each action once.
 *
 *   ?token=T&a=env | session | outbound | smtp | results | cleanup | selfdestruct
 *   POST ?token=T&a=upload   (multipart field "image")
 *   ?token=T&a=private&name=N   serves a private test image through PHP
 *   ?token=T&a=approve&name=N   copies it into public storage
 *   GET  ?token=T&a=db   a form; POST it to run the database checks
 */
declare(strict_types=1);

const PROBE_TOKEN = '__PROBE_TOKEN__';

$given = (string) ($_GET['token'] ?? $_SERVER['HTTP_X_PROBE_TOKEN'] ?? '');
if (strlen(PROBE_TOKEN) < 20 || str_starts_with(PROBE_TOKEN, '__') || !hash_equals(PROBE_TOKEN, $given)) {
    http_response_code(404);
    exit;
}
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex');

/** The web root's parent, where private files should live if the host allows it. */
function outside_dir(): string
{
    return dirname((string) realpath($_SERVER['DOCUMENT_ROOT'] ?? dirname(__DIR__))) . '/p05-private';
}

/** Inside the web root, behind a deny-all .htaccess shipped with the kit. */
function denied_dir(): string
{
    return __DIR__ . '/private-denied';
}

/** Public image folders behind V1's uploads/.htaccess and the adjusted one. */
function public_dirs(): array
{
    return ['api' => dirname(__DIR__) . '/api/uploads/p05', 'api-fixed' => dirname(__DIR__) . '/api-fixed/uploads/p05'];
}

/** Where results are kept: outside the web root when possible. */
function store_dir(): string
{
    $outside = outside_dir();
    if (is_dir($outside) || @mkdir($outside, 0700, true)) {
        if (is_writable($outside)) {
            return $outside;
        }
    }
    return denied_dir();
}

function save_result(string $key, array $value): void
{
    $file = store_dir() . '/results.json';
    $all = is_file($file) ? (json_decode((string) file_get_contents($file), true) ?: []) : [];
    $all[$key] = $value + ['recorded_at' => gmdate('c')];
    file_put_contents($file, json_encode($all, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
}

function send(array $out): never
{
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($out, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

/** Strip anything that looks like an address, a path or an email from an error. */
function clean(string $message): string
{
    $message = preg_replace('/\S+@\S+/', '[redacted]', $message);
    $message = preg_replace('#(/[\w.\-]+){2,}#', '[path]', (string) $message);
    $message = preg_replace('/\b\d{1,3}(\.\d{1,3}){3}\b/', '[ip]', (string) $message);
    $message = preg_replace('/\b[0-9a-f]{0,4}(:[0-9a-f]{0,4}){2,7}\b/i', '[ip]', (string) $message);
    return substr((string) $message, 0, 200);
}

$action = (string) ($_GET['a'] ?? 'env');

// ------------------------------------------------------------------- env
if ($action === 'env') {
    $ext = array_map('strtolower', get_loaded_extensions());
    $wanted = ['pdo', 'pdo_mysql', 'mysqli', 'curl', 'gd', 'imagick', 'exif', 'json', 'mbstring', 'openssl',
        'fileinfo', 'intl', 'sodium', 'zip', 'opcache'];
    $gd = function_exists('gd_info') ? gd_info() : [];
    $disabled = array_filter(array_map('trim', explode(',', (string) ini_get('disable_functions'))));
    $root = (string) realpath($_SERVER['DOCUMENT_ROOT'] ?? '');
    $out = [
        'php' => [
            'version' => PHP_VERSION,
            'sapi' => PHP_SAPI,
            'limits' => array_combine($k = ['memory_limit', 'max_execution_time', 'max_input_time', 'upload_max_filesize',
                'post_max_size', 'max_file_uploads', 'default_socket_timeout', 'session.gc_maxlifetime'], array_map('ini_get', $k)),
            'extensions' => array_combine($wanted, array_map(fn ($e) => in_array($e, $ext, true), $wanted)),
            'gd' => [
                'version' => $gd['GD Version'] ?? null,
                'jpeg' => (bool) ($gd['JPEG Support'] ?? false),
                'png' => (bool) ($gd['PNG Support'] ?? false),
                'webp' => (bool) ($gd['WebP Support'] ?? false),
                'avif' => (bool) ($gd['AVIF Support'] ?? false),
            ],
            'imagick_webp' => class_exists('Imagick') ? in_array('WEBP', \Imagick::queryFormats('WEBP'), true) : null,
            'openssl_version' => defined('OPENSSL_VERSION_TEXT') ? OPENSSL_VERSION_TEXT : null,
            'curl_version' => function_exists('curl_version') ? (curl_version()['version'] ?? null) : null,
            'curl_ssl' => function_exists('curl_version') ? (curl_version()['ssl_version'] ?? null) : null,
            // Which process functions are switched off, by name only.
            'process_functions_disabled' => array_values(array_intersect(
                ['exec', 'shell_exec', 'system', 'passthru', 'proc_open', 'popen', 'pcntl_fork'], $disabled)),
            'fastcgi_finish_request' => function_exists('fastcgi_finish_request'),
            'set_time_limit_disabled' => in_array('set_time_limit', $disabled, true),
        ],
        'server' => [
            'software' => preg_replace('/\/[\d.]+.*/', '', (string) ($_SERVER['SERVER_SOFTWARE'] ?? '')),
            'https' => ($_SERVER['HTTPS'] ?? '') !== '' && strtolower((string) ($_SERVER['HTTPS'] ?? '')) !== 'off',
            'forwarded_proto' => $_SERVER['HTTP_X_FORWARDED_PROTO'] ?? null,
            'server_port' => (int) ($_SERVER['SERVER_PORT'] ?? 0),
            // Presence only, never values: tells api/helpers.php client_ip() what sits in front.
            'proxy_headers_present' => array_values(array_filter(
                ['HTTP_X_FORWARDED_FOR', 'HTTP_X_REAL_IP', 'HTTP_CF_CONNECTING_IP', 'HTTP_FORWARDED'],
                fn ($h) => isset($_SERVER[$h]))),
            'remote_addr_is_private_or_loopback' => !filter_var((string) ($_SERVER['REMOTE_ADDR'] ?? ''), FILTER_VALIDATE_IP,
                FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE),
            'timezone' => date_default_timezone_get(),
        ],
        'filesystem' => [
            'open_basedir_set' => ini_get('open_basedir') !== '' && ini_get('open_basedir') !== false,
            'document_root_parent_writable' => is_writable(dirname($root)),
            'outside_private_dir_usable' => store_dir() === outside_dir(),
            'temp_dir_writable' => is_writable(sys_get_temp_dir()),
            'session_save_path_writable' => is_writable(session_save_path() ?: sys_get_temp_dir()),
            'disk_free_space_available' => function_exists('disk_free_space') && !in_array('disk_free_space', $disabled, true),
        ],
    ];
    save_result('env', $out);
    send($out);
}

// --------------------------------------------------------------- session
if ($action === 'session') {
    // The same settings as api/helpers.php start_session().
    $https = (!empty($_SERVER['HTTPS']) && strtolower((string) $_SERVER['HTTPS']) !== 'off')
        || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https' || (int) ($_SERVER['SERVER_PORT'] ?? 0) === 443;
    session_set_cookie_params(['httponly' => true, 'samesite' => 'Lax', 'path' => '/', 'secure' => $https]);
    session_start();
    $_SESSION['p05'] = ($_SESSION['p05'] ?? 0) + 1;
    if (isset($_GET['regenerate'])) {
        session_regenerate_id(true);
    }
    send(['counter' => $_SESSION['p05'], 'secure_flag_set' => $https, 'session_status_active' => session_status() === PHP_SESSION_ACTIVE]);
}

// -------------------------------------------------------------- outbound
if ($action === 'outbound') {
    $call = function (string $url, ?string $post = null, int $timeout = 10): array {
        $c = curl_init($url);
        curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => $timeout, CURLOPT_CONNECTTIMEOUT => 8,
            CURLOPT_SSL_VERIFYPEER => true, CURLOPT_SSL_VERIFYHOST => 2, CURLOPT_USERAGENT => 'paws-phase05-probe']);
        if ($post !== null) {
            curl_setopt_array($c, [CURLOPT_POST => true, CURLOPT_POSTFIELDS => $post,
                CURLOPT_HTTPHEADER => ['Content-Type: application/json']]);
        }
        $body = curl_exec($c);
        $json = is_string($body) ? json_decode($body, true) : null;
        $r = [
            'http_code' => curl_getinfo($c, CURLINFO_HTTP_CODE),
            'seconds' => round((float) curl_getinfo($c, CURLINFO_TOTAL_TIME), 3),
            'tls_verified' => curl_getinfo($c, CURLINFO_SSL_VERIFYRESULT) === 0 && str_starts_with($url, 'https://'),
            'error' => curl_errno($c) ? curl_errno($c) . ' ' . clean(curl_error($c)) : null,
            // Echo services repeat what was posted: proves the body arrived intact.
            'echoed_json_matches' => $post !== null && is_array($json) ? (($json['json'] ?? null) == json_decode($post, true)) : null,
        ];
        curl_close($c);
        return $r;
    };
    $payload = json_encode(['probe' => 'paws-phase05', 'text' => 'Parañaque — mabait na aso']);
    $out = [
        'dns_resolves' => gethostbyname('httpbin.org') !== 'httpbin.org',
        'https_get' => $call('https://httpbin.org/get'),
        'https_post_json' => $call('https://httpbin.org/post', $payload),
        // Asks for a 6 s delay and allows 2 s: a slow AI call must fail fast, not hang.
        'timeout_enforced' => $call('https://httpbin.org/delay/6', null, 2),
        'second_endpoint_get' => $call('https://postman-echo.com/get'),
        'second_endpoint_post_json' => $call('https://postman-echo.com/post', $payload),
    ];
    $out['timeout_enforced']['ok'] = $out['timeout_enforced']['error'] !== null && $out['timeout_enforced']['seconds'] < 4;
    save_result('outbound', $out);
    send($out);
}

// ------------------------------------------------------------------ smtp
if ($action === 'smtp') {
    // Banner only. Nothing is sent, no credentials exist here. V1 mails through
    // Brevo's HTTPS API, which the outbound check already covers.
    $banner = function (string $target, int $port): array {
        $t = microtime(true);
        $sock = @fsockopen($target, $port, $errno, $errstr, 6);
        if (!$sock) {
            return ['connected' => false, 'error' => clean((string) $errstr), 'seconds' => round(microtime(true) - $t, 2)];
        }
        stream_set_timeout($sock, 6);
        $line = (string) fgets($sock, 200);
        fclose($sock);
        return ['connected' => true, 'reply_code' => substr($line, 0, 3), 'seconds' => round(microtime(true) - $t, 2)];
    };
    $out = [
        'openssl_loaded' => extension_loaded('openssl'),
        'brevo_465_implicit_tls' => $banner('tls://smtp-relay.brevo.com', 465),
        'brevo_587_plain_then_starttls' => $banner('smtp-relay.brevo.com', 587),
    ];
    save_result('smtp', $out);
    send($out);
}

// ---------------------------------------------------------------- upload
if ($action === 'upload') {
    $f = $_FILES['image'] ?? null;
    if (!$f || $f['error'] !== UPLOAD_ERR_OK) {
        send(['received' => false, 'upload_error' => $f['error'] ?? 'no file']);
    }
    $finfo = new finfo(FILEINFO_MIME_TYPE);
    $size = getimagesize($f['tmp_name']);
    $img = @imagecreatefromstring((string) file_get_contents($f['tmp_name']));
    $exifKeys = ['GPSLatitude', 'GPSLongitude', 'Make', 'Model'];
    $out = ['received' => true, 'bytes' => $f['size'], 'mime_by_content' => $finfo->file($f['tmp_name']),
        'exif_tags_in_original' => function_exists('exif_read_data')
            ? array_values(array_intersect(array_keys(@exif_read_data($f['tmp_name']) ?: []), $exifKeys)) : null,
        'getimagesize' => $size ? [$size[0], $size[1], image_type_to_mime_type($size[2])] : null, 'gd_decoded' => $img !== false];
    if ($img === false) {
        send($out);
    }
    // The V2 plan: re-encode, which drops EXIF and any trailing bytes, then keep
    // the new file private until a moderator approves it.
    $w = imagesx($img);
    $h = imagesy($img);
    $scale = min(1, 1600 / max($w, $h));
    $resized = imagescale($img, max(1, (int) round($w * $scale)), max(1, (int) round($h * $scale)));
    $name = bin2hex(random_bytes(12));
    $places = ['outside_docroot' => outside_dir(), 'denied_dir' => denied_dir()];
    foreach ($places as $kind => $dir) {
        if (!is_dir($dir)) {
            @mkdir($dir, 0700, true);
        }
        $ok = is_dir($dir) && is_writable($dir)
            && imagewebp($resized, "$dir/$name.webp", 80) && imagejpeg($resized, "$dir/$name.jpg", 82);
        $out['stored'][$kind] = $ok ? ['webp_bytes' => filesize("$dir/$name.webp"), 'jpeg_bytes' => filesize("$dir/$name.jpg"),
            'webp_reads_back' => (bool) @imagecreatefromwebp("$dir/$name.webp")] : false;
    }
    $out['name'] = $name;
    $out['exif_tags_in_reencoded_jpeg'] = function_exists('exif_read_data') && is_file(denied_dir() . "/$name.jpg")
        ? array_values(array_intersect(array_keys(@exif_read_data(denied_dir() . "/$name.jpg") ?: []), $exifKeys))
        : null;
    // The denied folder's file is reachable at this URL path if the deny rule fails.
    $out['denied_dir_url_path'] = '/p05/private-denied/' . $name . '.webp';
    save_result('upload', $out);
    send($out);
}

if ($action === 'private' || $action === 'approve') {
    $name = preg_replace('/[^0-9a-f]/', '', (string) ($_GET['name'] ?? ''));
    $kind = ($_GET['from'] ?? 'outside_docroot') === 'denied_dir' ? denied_dir() : outside_dir();
    $file = "$kind/$name.webp";
    if ($name === '' || !is_file($file)) {
        http_response_code(404);
        send(['found' => false]);
    }
    if ($action === 'private') {
        // What an authorised image endpoint would do after its permission check.
        header('Content-Type: image/webp');
        header('Content-Length: ' . filesize($file));
        readfile($file);
        exit;
    }
    $copies = [];
    foreach (public_dirs() as $folder => $dir) {
        if (!is_dir($dir)) {
            @mkdir($dir, 0755, true);
        }
        $copies[$folder] = copy($file, "$dir/$name.webp") ? "/$folder/uploads/p05/$name.webp" : false;
    }
    send(['approved_copies' => $copies]);
}

// -------------------------------------------------------------- database
if ($action === 'db' && $_SERVER['REQUEST_METHOD'] !== 'POST') {
    header('Content-Type: text/html; charset=utf-8');
    $t = htmlspecialchars($given);
    echo <<<HTML
<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Database check</title>
<style>body{font:16px system-ui;max-width:32rem;margin:2rem auto;padding:0 1rem}label{display:block;margin:.6rem 0}input{width:100%;padding:.4rem}</style>
<h1>Database compatibility check</h1>
<p>Use the empty database you created in Plesk for this test. The credentials are used for this one request and are not stored or shown.</p>
<form method="post" action="?token=$t&amp;a=db" autocomplete="off">
<label>Host <input name="db_host" value="localhost"></label>
<label>Database name <input name="db_name" required></label>
<label>User <input name="db_user" required></label>
<label>Password <input name="db_pass" type="password"></label>
<button>Run the checks</button>
</form>
HTML;
    exit;
}

if ($action === 'db') {
    $out = [];
    try {
        $pdo = new PDO('mysql:host=' . ($_POST['db_host'] ?: 'localhost') . ';dbname=' . $_POST['db_name'] . ';charset=utf8mb4',
            (string) $_POST['db_user'], (string) $_POST['db_pass'],
            [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_EMULATE_PREPARES => false, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
    } catch (Throwable $e) {
        $out = ['connected' => false, 'error' => clean($e->getMessage())];
        save_result('db', $out);
        send($out);
    }
    $one = function (string $q) use ($pdo) {
        try { return $pdo->query($q)->fetchColumn(); } catch (Throwable $e) { return 'ERROR ' . clean($e->getMessage()); }
    };
    $try = function (callable $f) {
        try { return $f(); } catch (Throwable $e) { return ['error' => clean($e->getMessage()), 'code' => $e->errorInfo[1] ?? $e->getCode()]; }
    };
    $version = (string) $one('SELECT VERSION()');
    $comment = (string) $one('SELECT @@version_comment');
    $out['connected'] = true;
    $out['server'] = [
        'version' => $version,
        'version_comment' => $comment,
        'family' => stripos($version . $comment, 'mariadb') !== false ? 'MariaDB' : 'MySQL',
        'default_storage_engine' => $one('SELECT @@default_storage_engine'),
        'sql_mode' => $one('SELECT @@sql_mode'),
        'lower_case_table_names' => $one('SELECT @@lower_case_table_names'),
        'max_allowed_packet' => $one('SELECT @@max_allowed_packet'),
        'time_zone' => $one('SELECT @@time_zone'),
        'optimizer_rowid_filter' => str_contains((string) $one('SELECT @@optimizer_switch'), 'rowid_filter=on'),
    ];
    $out['charset'] = $pdo->query("SELECT @@character_set_client c, @@character_set_connection conn, @@character_set_results r,
        @@collation_connection coll, @@character_set_server srv, @@collation_server srv_coll, @@character_set_database db,
        @@collation_database db_coll")->fetch();

    $existing = $pdo->query("SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE()")->fetchColumn();
    $out['tables_before'] = (int) $existing;

    // utf8mb4: four strings written and read back as bytes.
    $out['utf8mb4'] = $try(function () use ($pdo) {
        $pdo->exec('DROP TABLE IF EXISTS p05_text');
        $pdo->exec('CREATE TABLE p05_text (id INT PRIMARY KEY, t VARCHAR(255) NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci');
        $strings = ['City of Las Piñas', 'City of Parañaque',
            'Nawawala ang asong kayumanggi sa Parañaque — may tali, mabait, at laging gutóm!', 'Nakita: pusang puti 🐱 sa Biñan, Laguna'];
        $ins = $pdo->prepare('INSERT INTO p05_text VALUES (?, ?)');
        foreach ($strings as $i => $s) { $ins->execute([$i, $s]); }
        $hex = $pdo->query('SELECT id, HEX(t) h, t FROM p05_text ORDER BY id')->fetchAll();
        $r = [];
        foreach ($strings as $i => $s) {
            $r[] = ['string' => $s, 'stored_bytes_match' => $hex[$i]['h'] === strtoupper(bin2hex($s)), 'read_back_match' => $hex[$i]['t'] === $s];
        }
        $r[] = ['accent_insensitive_search' => (int) $pdo->query("SELECT COUNT(*) FROM p05_text WHERE t LIKE '%Paranaque%'")->fetchColumn()];
        return $r;
    });

    $out['transactions'] = $try(function () use ($pdo) {
        $pdo->exec('DROP TABLE IF EXISTS p05_tx');
        $pdo->exec('CREATE TABLE p05_tx (id INT PRIMARY KEY) ENGINE=InnoDB');
        $engine = $pdo->query("SELECT ENGINE FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'p05_tx'")->fetchColumn();
        $pdo->beginTransaction(); $pdo->exec('INSERT INTO p05_tx VALUES (1)'); $pdo->rollBack();
        $afterRollback = (int) $pdo->query('SELECT COUNT(*) FROM p05_tx')->fetchColumn();
        $pdo->beginTransaction(); $pdo->exec('INSERT INTO p05_tx VALUES (2)'); $pdo->commit();
        $afterCommit = (int) $pdo->query('SELECT COUNT(*) FROM p05_tx')->fetchColumn();
        return ['engine' => $engine, 'rollback_discards' => $afterRollback === 0, 'commit_keeps' => $afterCommit === 1];
    });

    $out['check_constraints'] = $try(function () use ($pdo) {
        $pdo->exec('DROP TABLE IF EXISTS p05_check');
        $pdo->exec('CREATE TABLE p05_check (n INT NOT NULL, CONSTRAINT p05_positive CHECK (n > 0)) ENGINE=InnoDB');
        $pdo->exec('INSERT INTO p05_check VALUES (1)');
        try { $pdo->exec('INSERT INTO p05_check VALUES (-1)'); return ['enforced' => false]; }
        catch (Throwable $e) { return ['enforced' => true, 'error_code' => $e->errorInfo[1] ?? null]; }
    });

    $out['spatial_functions'] = [
        'st_contains' => $one("SELECT ST_Contains(ST_GeomFromText('POLYGON((0 0,1 0,1 1,0 1,0 0))'), ST_GeomFromText('POINT(0.5 0.5)'))"),
        'mbrcontains' => $one("SELECT MBRContains(ST_GeomFromText('POLYGON((0 0,1 0,1 1,0 1,0 0))'), ST_GeomFromText('POINT(0.5 0.5)'))"),
        'st_distance_sphere_manila_cebu_m' => $one("SELECT ROUND(ST_Distance_Sphere(ST_GeomFromText('POINT(120.9842 14.5995)'), ST_GeomFromText('POINT(123.8854 10.3157)')))"),
        'st_isvalid' => $one("SELECT ST_IsValid(ST_GeomFromText('POLYGON((0 0,1 0,1 1,0 1,0 0))'))"),
        'st_astext' => $one("SELECT ST_AsText(ST_GeomFromText('POINT(121.5 14.5)'))"),
        'vector_type' => $try(function () use ($pdo) { $pdo->exec('CREATE TEMPORARY TABLE p05_vec (v VECTOR(3))'); return 'supported'; }),
    ];

    // The gated read Phase 0 found failing with error 1207 on MariaDB 10.5 and
    // 10.11: species, opposite type and a 14-day window, then a 15 km box on a
    // spatially indexed point. Phase 0's synthetic table, read 120 times per mode.
    $out['gated_spatial_read'] = $try(function () use ($pdo) {
        $pdo->exec('DROP TABLE IF EXISTS p05_report');
        $pdo->exec('CREATE TABLE p05_report (id INT PRIMARY KEY, species VARCHAR(10) NOT NULL, report_type VARCHAR(10) NOT NULL,
            day INT NOT NULL, lon DECIMAL(10,7) NOT NULL, lat DECIMAL(10,7) NOT NULL, pt POINT NOT NULL,
            SPATIAL INDEX(pt), KEY(species, report_type, day)) ENGINE=InnoDB');
        // Phase 0's own 5,000 synthetic reports (spike/build/reports.csv), so
        // the optimizer sees the same distribution that produced the error.
        $rows = [];
        foreach (file(__DIR__ . '/private-denied/reports.csv.txt', FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $line) {
            [$id, $species, $type, $day, $x, $y] = explode(',', $line);
            $rows[] = sprintf("(%d,'%s','%s',%d,%.7F,%.7F,ST_GeomFromText('POINT(%.7F %.7F)'))", $id,
                preg_replace('/\W/', '', $species), preg_replace('/\W/', '', $type), $day, $x, $y, $x, $y);
        }
        foreach (array_chunk($rows, 500) as $chunk) {
            $pdo->exec('INSERT INTO p05_report VALUES ' . implode(',', $chunk));
        }
        $pdo->query('ANALYZE TABLE p05_report')->fetchAll();
        $all = $pdo->query('SELECT species, report_type, day, lon, lat FROM p05_report ORDER BY id')->fetchAll();
        mt_srand(120);
        $sample = [];
        foreach (array_rand($all, 120) as $i) { $sample[] = $all[$i]; }
        $sql = 'SELECT r.id FROM p05_report r WHERE r.species = ? AND r.report_type = ? AND r.day BETWEEN ? AND ?
                AND MBRContains(ST_GeomFromText(?), r.pt) AND ST_Distance_Sphere(r.pt, ST_GeomFromText(?)) <= 15000';
        $args = function (array $q): array {
            $dy = 15000 / 111320;
            $dx = $dy / max(0.2, cos(deg2rad((float) $q['lat'])));
            [$x, $y] = [(float) $q['lon'], (float) $q['lat']];
            $from = $q['report_type'] === 'lost' ? (int) $q['day'] : (int) $q['day'] - 14;
            return [$q['species'], $q['report_type'] === 'lost' ? 'found' : 'lost', $from, $from + 14,
                sprintf('POLYGON((%F %F,%F %F,%F %F,%F %F,%F %F))', $x - $dx, $y - $dy, $x + $dx, $y - $dy, $x + $dx, $y + $dy, $x - $dx, $y + $dy, $x - $dx, $y - $dy),
                sprintf('POINT(%F %F)', $x, $y)];
        };
        $run = function (string $query, bool $tx) use ($pdo, $sample, $args): array {
            $st = $pdo->prepare($query);
            $ex = $pdo->prepare('EXPLAIN ' . $query);
            $failed = 0; $code = null; $plans = []; $rowsFound = 0;
            foreach ($sample as $q) {
                $a = $args($q);
                try {
                    if ($tx) { $pdo->beginTransaction(); }
                    $st->execute($a);
                    $rowsFound += count($st->fetchAll());
                    if ($tx) { $pdo->commit(); }
                } catch (Throwable $e) {
                    if ($tx && $pdo->inTransaction()) { $pdo->rollBack(); }
                    $failed++;
                    $code ??= $e->errorInfo[1] ?? null;
                }
                $ex->execute($a);
                $p = $ex->fetch();
                $ex->closeCursor();
                $plan = ($p['type'] ?? '') . '|' . ($p['key'] ?? '') . (str_contains((string) ($p['Extra'] ?? ''), 'filter') ? '|filter' : '');
                $plans[$plan] = ($plans[$plan] ?? 0) + 1;
            }
            return ['queries' => count($sample), 'failed' => $failed, 'first_error_code' => $code, 'rows_returned' => $rowsFound, 'plans' => $plans];
        };
        $r = ['rows' => count($rows), 'autocommit' => $run($sql, false), 'transaction' => $run($sql, true)];
        try {
            $pdo->exec("SET SESSION optimizer_switch='rowid_filter=off'");
            $r['autocommit_rowid_filter_off'] = $run($sql, false);
            $pdo->exec("SET SESSION optimizer_switch='rowid_filter=on'");
        } catch (Throwable $e) {
            $r['autocommit_rowid_filter_off'] = 'option not available';
        }
        return $r;
    });

    // V1's schema, without data, on this server. Only on an empty database.
    $out['v1_schema'] = $try(function () use ($pdo, $existing) {
        $file = __DIR__ . '/private-denied/schema.sql.txt';
        if ((int) $existing !== 0) {
            return 'skipped: the database was not empty';
        }
        $sqlText = (string) file_get_contents($file);
        $stmts = array_filter(array_map('trim', preg_split('/;\s*\n/', $sqlText)), fn ($s) => $s !== '' && !preg_match('/^(--[^\n]*\n?)+$/', $s . "\n"));
        $done = 0; $errors = [];
        foreach ($stmts as $s) {
            try { $pdo->exec($s); $done++; } catch (Throwable $e) { $errors[] = clean($e->getMessage()); }
        }
        $tables = $pdo->query("SELECT table_name FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name NOT LIKE 'p05\\_%'")->fetchAll(PDO::FETCH_COLUMN);
        $checks = (int) $pdo->query("SELECT COUNT(*) FROM information_schema.table_constraints WHERE constraint_schema = DATABASE() AND constraint_type = 'CHECK' AND table_name NOT LIKE 'p05\\_%'")->fetchColumn();
        $fks = (int) $pdo->query("SELECT COUNT(*) FROM information_schema.table_constraints WHERE constraint_schema = DATABASE() AND constraint_type = 'FOREIGN KEY'")->fetchColumn();
        $pdo->exec('SET FOREIGN_KEY_CHECKS = 0');
        foreach ($tables as $t) { $pdo->exec('DROP TABLE `' . str_replace('`', '', $t) . '`'); }
        $pdo->exec('SET FOREIGN_KEY_CHECKS = 1');
        return ['statements_ok' => $done, 'statement_errors' => $errors, 'tables_created' => count($tables), 'check_constraints' => $checks, 'foreign_keys' => $fks];
    });

    foreach (['p05_text', 'p05_tx', 'p05_check', 'p05_report'] as $t) {
        $pdo->exec("DROP TABLE IF EXISTS $t");
    }
    $out['tables_after_cleanup'] = (int) $pdo->query("SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE()")->fetchColumn();
    save_result('db', $out);
    if (str_contains((string) ($_SERVER['HTTP_ACCEPT'] ?? ''), 'text/html')) {
        header('Content-Type: text/html; charset=utf-8');
        echo '<!doctype html><meta charset="utf-8"><title>Done</title><p>Database checks finished and saved. You can close this tab.</p>';
        exit;
    }
    send($out);
}

if ($action === 'results') {
    $file = store_dir() . '/results.json';
    send(is_file($file) ? (json_decode((string) file_get_contents($file), true) ?: []) : []);
}

// ------------------------------------------------------- cleaning up
$remove = function (string $dir, array $extensions): int {
    $n = 0;
    foreach ($extensions as $ext) {
        foreach (glob("$dir/*.$ext") ?: [] as $f) {
            if (is_file($f) && unlink($f)) { $n++; }
        }
    }
    return $n;
};

if ($action === 'cleanup') {
    send(['removed' => [
        'outside_docroot' => $remove(outside_dir(), ['webp', 'jpg']),
        'denied_dir' => $remove(denied_dir(), ['webp', 'jpg']),
        'public' => $remove(public_dirs()['api'], ['webp']) + $remove(public_dirs()['api-fixed'], ['webp']),
    ], 'left' => [
        'outside_docroot' => count(glob(outside_dir() . '/*.webp') ?: []) + count(glob(outside_dir() . '/*.jpg') ?: []),
        'denied_dir' => count(glob(denied_dir() . '/*.webp') ?: []) + count(glob(denied_dir() . '/*.jpg') ?: []),
        'public' => count(glob(public_dirs()['api'] . '/*.webp') ?: []) + count(glob(public_dirs()['api-fixed'] . '/*.webp') ?: []),
    ]]);
}

if ($action === 'selfdestruct') {
    // Removes every kit file and folder. Results are returned one last time first.
    $file = store_dir() . '/results.json';
    $results = is_file($file) ? json_decode((string) file_get_contents($file), true) : [];
    $root = dirname(__DIR__);
    $paths = ['index.html', '.htaccess', 'favicon.svg', 'assets', 'options-test', 'api', 'api-fixed', 'p05'];
    $rm = function (string $p) use (&$rm): void {
        if (is_dir($p) && !is_link($p)) {
            foreach (scandir($p) ?: [] as $e) { if ($e !== '.' && $e !== '..') { $rm("$p/$e"); } }
            @rmdir($p);
        } elseif (file_exists($p)) {
            @unlink($p);
        }
    };
    $rm(outside_dir());
    foreach ($paths as $p) { $rm("$root/$p"); }
    $left = array_values(array_filter($paths, fn ($p) => file_exists("$root/$p")));
    send(['results' => $results, 'kit_paths_left' => $left, 'outside_dir_left' => is_dir(outside_dir())]);
}

http_response_code(400);
send(['error' => 'unknown action']);
