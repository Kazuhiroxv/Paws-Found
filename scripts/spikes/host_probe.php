<?php
/**
 * Hosting compatibility probe for docs/v2/PHASE0.md (0G). Answers what a host's
 * public pages cannot: the database version, spatial behaviour, request methods,
 * sessions, outbound calls.
 *
 * How to use: copy this file to the candidate host as `probe.php`, set PROBE_TOKEN
 * below to a random value, open probe.php?token=... for the host checks, and post
 * database credentials to it (the form below) for the database checks. DELETE THE
 * FILE AFTERWARDS. Credentials are used for one request and never stored or echoed.
 *
 * It is deliberately light: a few hundred rows, one small comparison loop. HelioHost
 * bans intentionally generating load to test limits, so this measures nothing under
 * stress, and must not be looped. Its temporary tables vanish with the connection.
 */
declare(strict_types=1);

const PROBE_TOKEN = 'change-me';

if (PROBE_TOKEN === 'change-me' || !hash_equals(PROBE_TOKEN, (string) ($_GET['token'] ?? ''))) {
    http_response_code(404);
    exit;
}
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');

session_start();
$out = [
    'request' => [
        'method' => $_SERVER['REQUEST_METHOD'],
        'https' => ($_SERVER['HTTPS'] ?? '') !== '' && ($_SERVER['HTTPS'] ?? '') !== 'off',
        'forwarded_proto' => $_SERVER['HTTP_X_FORWARDED_PROTO'] ?? null,
        'body_bytes_read' => strlen((string) file_get_contents('php://input')),
        'path_info' => $_SERVER['PATH_INFO'] ?? null,
        'request_uri' => strtok($_SERVER['REQUEST_URI'] ?? '', '?'),
        'server_software' => $_SERVER['SERVER_SOFTWARE'] ?? null,
        // Whether a proxy sits in front, for api/helpers.php client_ip(). Presence only, no addresses.
        'proxy_headers_present' => array_values(array_filter(
            ['HTTP_X_FORWARDED_FOR', 'HTTP_X_REAL_IP', 'HTTP_CF_CONNECTING_IP'],
            fn ($h) => isset($_SERVER[$h])
        )),
        'sapi' => PHP_SAPI,
    ],
    'php' => [
        'version' => PHP_VERSION,
        'extensions' => array_values(array_intersect(
            ['pdo_mysql', 'curl', 'gd', 'imagick', 'exif', 'fileinfo', 'mbstring', 'openssl', 'json', 'opcache', 'sodium'],
            array_map('strtolower', get_loaded_extensions())
        )),
        'gd_webp' => function_exists('imagewebp'),
        'limits' => array_combine($k = ['memory_limit', 'max_execution_time', 'upload_max_filesize', 'post_max_size', 'max_file_uploads', 'session.gc_maxlifetime'], array_map('ini_get', $k)),
        'disabled_functions' => ini_get('disable_functions'),
        'finish_request_available' => function_exists('fastcgi_finish_request'),
    ],
    'session' => [
        // Reload the page: this should go up, on the same cookie.
        'counter' => $_SESSION['probe'] = ($_SESSION['probe'] ?? 0) + 1,
        'save_path_writable' => is_writable(session_save_path() ?: sys_get_temp_dir()),
    ],
];

// Private storage: can a file live outside the web root, and is the web root's parent open?
$parent = dirname((string) ($_SERVER['DOCUMENT_ROOT'] ?? __DIR__));
$out['storage'] = ['document_root_parent_writable' => is_writable($parent), 'open_basedir' => ini_get('open_basedir')];

// Outbound HTTPS, as a hosted AI call would make. No key is sent.
$c = curl_init('https://api.anthropic.com/v1/models');
curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 10, CURLOPT_NOBODY => true]);
curl_exec($c);
$out['outbound_https'] = ['http_code' => curl_getinfo($c, CURLINFO_HTTP_CODE), 'error' => curl_error($c), 'seconds' => curl_getinfo($c, CURLINFO_TOTAL_TIME)];
curl_close($c);

// SMTP: only that a TLS-capable port answers. Nothing is sent. V1 uses Brevo's HTTPS API.
$sock = @fsockopen('tls://smtp-relay.brevo.com', 465, $errno, $errstr, 8);
$out['smtp_465'] = $sock ? ['banner' => substr((string) fgets($sock, 200), 0, 3)] : ['error' => $errstr];
if ($sock) { fclose($sock); }

if (!empty($_POST['db_name'])) {
    try {
        $pdo = new PDO(
            'mysql:host=' . ($_POST['db_host'] ?: 'localhost') . ';dbname=' . $_POST['db_name'] . ';charset=utf8mb4',
            (string) $_POST['db_user'], (string) $_POST['db_pass'],
            [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_EMULATE_PREPARES => false]
        );
        $one = fn (string $q) => (function () use ($pdo, $q) {
            try { return $pdo->query($q)->fetchColumn(); } catch (Throwable $e) { return 'ERROR: ' . substr($e->getMessage(), 0, 120); }
        })();
        $db = [
            'version' => $one('SELECT VERSION()'),
            'sql_mode' => $one('SELECT @@sql_mode'),
            'collation_server' => $one('SELECT @@collation_server'),
            'max_allowed_packet' => $one('SELECT @@max_allowed_packet'),
            'st_contains' => $one("SELECT ST_Contains(ST_GeomFromText('POLYGON((0 0,1 0,1 1,0 1,0 0))'), ST_GeomFromText('POINT(0.5 0.5)'))"),
            'st_distance_sphere' => $one("SELECT ROUND(ST_Distance_Sphere(ST_GeomFromText('POINT(120.9842 14.5995)'), ST_GeomFromText('POINT(123.8854 10.3157)')))"),
            'vector_type' => (function () use ($pdo) {
                try { $pdo->exec('CREATE TEMPORARY TABLE probe_v (v VECTOR(3))'); return 'supported'; } catch (Throwable $e) { return 'not supported'; }
            })(),
        ];
        // The MariaDB behaviour Phase 0 found: a spatial-index read in autocommit
        // can fail with error 1207. Counted both ways on a small temporary table.
        $pdo->exec('CREATE TEMPORARY TABLE probe_pt (id INT PRIMARY KEY, pt POINT NOT NULL, SPATIAL INDEX(pt)) ENGINE=InnoDB');
        mt_srand(120);
        $ins = $pdo->prepare('INSERT INTO probe_pt VALUES (?, ST_GeomFromText(?))');
        $pdo->beginTransaction();
        for ($i = 1; $i <= 400; $i++) {
            $ins->execute([$i, sprintf('POINT(%F %F)', 117 + mt_rand() / mt_getrandmax() * 9, 5 + mt_rand() / mt_getrandmax() * 14)]);
        }
        $pdo->commit();
        $read = $pdo->prepare('SELECT id FROM probe_pt FORCE INDEX (pt) WHERE MBRContains(ST_GeomFromText(?), pt)');
        $count = function (bool $tx) use ($pdo, $read) {
            $failed = 0;
            mt_srand(7);
            for ($i = 0; $i < 40; $i++) {
                $x = 117 + mt_rand() / mt_getrandmax() * 9;
                $y = 5 + mt_rand() / mt_getrandmax() * 14;
                $box = sprintf('POLYGON((%F %F,%F %F,%F %F,%F %F,%F %F))', $x, $y, $x + .2, $y, $x + .2, $y + .2, $x, $y + .2, $x, $y);
                try {
                    if ($tx) { $pdo->beginTransaction(); }
                    $read->execute([$box]);
                    $read->fetchAll();
                    if ($tx) { $pdo->commit(); }
                } catch (Throwable $e) {
                    if ($tx && $pdo->inTransaction()) { $pdo->rollBack(); }
                    $failed++;
                }
            }
            return $failed;
        };
        $db['spatial_read_failures_of_40_autocommit'] = $count(false);
        $db['spatial_read_failures_of_40_transaction'] = $count(true);
        $out['database'] = $db;
    } catch (Throwable $e) {
        $out['database'] = ['error' => get_class($e) . ' ' . substr(preg_replace('/\S+@\S+/', '[redacted]', $e->getMessage()), 0, 160)];
    }
}

// A small timing, not a load test: 100 unit vectors of 768 values, compared once.
$v = array_fill(1, 768, 0.036);
$t = hrtime(true);
for ($r = 0; $r < 100; $r++) {
    $sum = 0.0;
    foreach ($v as $i => $x) { $sum += $x * $v[$i]; }
}
$out['compare_100_vectors_ms'] = round((hrtime(true) - $t) / 1e6, 2);

if (($_GET['format'] ?? '') === 'json' || $_SERVER['REQUEST_METHOD'] !== 'GET' && empty($_POST['db_name'])) {
    header('Content-Type: application/json');
    echo json_encode($out, JSON_PRETTY_PRINT);
    exit;
}
header('Content-Type: text/html; charset=utf-8');
?><!doctype html><meta charset="utf-8"><title>Host probe</title>
<pre><?= htmlspecialchars((string) json_encode($out, JSON_PRETTY_PRINT)) ?></pre>
<form method="post" autocomplete="off">
  <p>Database checks. Credentials are used for this request only.</p>
  <input name="db_host" placeholder="host (localhost)"><input name="db_name" placeholder="database" required>
  <input name="db_user" placeholder="user" required><input name="db_pass" placeholder="password" type="password">
  <button>Run database checks</button>
</form>
<p>Methods: run <code>curl -X PUT|PATCH|DELETE</code> against this URL with <code>format=json</code>, and check <code>request.method</code>.</p>
<p>Delete this file when finished.</p>
