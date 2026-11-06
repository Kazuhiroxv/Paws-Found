<?php
/**
 * Production configuration fails closed (V2 Phase 1).
 *
 *   php scripts/config_failclosed.php        (npm run test:config)
 *
 * api/config.php is copied into a temporary folder on its own, so this
 * machine's api/config.local.php cannot answer for it, and loaded in a fresh
 * PHP process for each environment below. config_problems() must name what a
 * production deployment is missing — names only, never values — and must be
 * empty in development and in a complete production configuration.
 *
 * Every value here is made up for the test. None is a real secret.
 */
declare(strict_types=1);

$results = [];
function check(string $id, string $what, bool $ok, string $detail = ''): void
{
    global $results;
    $results[] = $ok;
    printf("  %s  %-8s %s%s\n", $ok ? 'PASS' : 'FAIL', $id, $what, $ok || $detail === '' ? '' : "  ($detail)");
}

$dir = sys_get_temp_dir() . '/paws-config-' . bin2hex(random_bytes(4));
mkdir($dir);
copy(__DIR__ . '/../api/config.php', $dir . '/config.php');

/** config_problems() under these environment variables, from a fresh process. */
function problems(string $dir, array $env): array
{
    $code = 'require ' . var_export($dir . '/config.php', true) . '; echo json_encode(config_problems());';
    $assign = '';
    foreach ($env as $name => $value) {
        $assign .= $name . '=' . escapeshellarg($value) . ' ';
    }
    // env -i: nothing from this shell's environment leaks into the answer.
    $out = shell_exec('env -i ' . $assign . escapeshellarg(PHP_BINARY) . ' -r ' . escapeshellarg($code) . ' 2>&1');
    $decoded = json_decode((string) $out, true);
    return is_array($decoded) ? $decoded : ['UNREADABLE: ' . trim((string) $out)];
}

$complete = [
    'APP_ENV' => 'production',
    'RATE_LIMIT_SECRET' => str_repeat('k', 40),
    'APP_URL' => 'https://paws.example.org',
    'MAIL_TRANSPORT' => 'brevo_api',
    'BREVO_API_KEY' => 'test-key-not-real',
    'MAIL_FROM_ADDRESS' => 'noreply@example.org',
    'MYSQLPASSWORD' => 'test-password-not-real',
    'PRIVATE_UPLOAD_DIR' => '/var/lib/pawsandfound/private-uploads',
    'TURNSTILE_SITE_KEY' => 'test-site-key-not-real',
    'TURNSTILE_SECRET_KEY' => 'test-secret-not-real',
];

$names = fn (array $p) => implode(' | ', $p);
$has = fn (array $p, string $name) => (bool) array_filter($p, fn ($line) => str_starts_with($line, $name));

$p = problems($dir, []);
check('CFG-1', 'Development needs nothing: the local defaults are deliberate', $p === [], $names($p));

$p = problems($dir, $complete);
check('CFG-2', 'A complete production configuration has no problems', $p === [], $names($p));

$p = problems($dir, ['APP_ENV' => 'production']);
// The production default transport is smtp, so it is smtp's settings that are named (CFG-3s).
foreach (['RATE_LIMIT_SECRET', 'APP_URL', 'MAIL_FROM_ADDRESS', 'DB_PASS'] as $i => $name) {
    check('CFG-3' . chr(97 + $i), "Production with nothing set names $name", $has($p, $name), $names($p));
}
check('CFG-3s', 'Production with nothing set names the SMTP settings it would need', $has($p, 'MAIL_HOST'), $names($p));

$without = function (string $name) use ($dir, $complete) {
    $env = $complete;
    unset($env[$name]);
    return problems($dir, $env);
};
$p = $without('RATE_LIMIT_SECRET');
check('CFG-4', 'The published local rate-limit key is refused in production', $has($p, 'RATE_LIMIT_SECRET'), $names($p));
$p = problems($dir, ['RATE_LIMIT_SECRET' => 'short'] + $complete);
check('CFG-5', 'So is a short one', $has($p, 'RATE_LIMIT_SECRET'), $names($p));
$p = problems($dir, ['APP_URL' => 'http://localhost/pawsandfound'] + $complete);
check('CFG-6', 'A localhost or plain-http APP_URL is refused', $has($p, 'APP_URL'), $names($p));
$p = problems($dir, ['MAIL_TRANSPORT' => 'log'] + $complete);
check('CFG-7', 'A development mail transport (log) is refused in production', $has($p, 'MAIL_TRANSPORT'), $names($p));
$p = problems($dir, ['MAIL_TRANSPORT' => 'capture'] + $complete);
check('CFG-8', 'So is the test transport (capture)', $has($p, 'MAIL_TRANSPORT'), $names($p));
$p = $without('BREVO_API_KEY');
check('CFG-9', 'brevo_api without its key is refused', $has($p, 'BREVO_API_KEY'), $names($p));
$p = $without('MYSQLPASSWORD');
check('CFG-10', 'A database without a password is refused', $has($p, 'DB_PASS'), $names($p));
$p = problems($dir, ['RAILWAY_ENVIRONMENT_ID' => 'test-env']);
check('CFG-11', 'A Railway deployment that forgot APP_ENV=production is refused', $has($p, 'APP_ENV'), $names($p));

$env = $complete;
unset($env['TURNSTILE_SECRET_KEY'], $env['TURNSTILE_SITE_KEY']);
$p = problems($dir, $env);
check('CFG-13', 'Production without Turnstile, not switched off on purpose, is refused', $has($p, 'TURNSTILE'), $names($p));
$p = problems($dir, ['TURNSTILE_ENABLED' => 'false'] + $env);
check('CFG-14', '...and accepted when TURNSTILE_ENABLED=false says it is deliberate', $p === [], $names($p));
$p = problems($dir, ['PRIVATE_UPLOAD_DIR' => $dir . '/uploads/private'] + $complete);
check('CFG-15', 'Private storage inside the public uploads folder is refused', $has($p, 'PRIVATE_UPLOAD_DIR'), $names($p));
$p = problems($dir, ['PRIVATE_UPLOAD_DIR' => $dir] + $complete);
check('CFG-16', 'So is private storage that contains the public uploads folder', $has($p, 'PRIVATE_UPLOAD_DIR'), $names($p));

$all = implode(' ', problems($dir, ['APP_ENV' => 'production', 'RATE_LIMIT_SECRET' => 'secret-value-should-not-appear']));
check('CFG-12', 'Problems are named, never echoed with their values', !str_contains($all, 'secret-value-should-not-appear'), $all);

@unlink($dir . '/config.php');
@rmdir($dir);
printf("\n%d/%d passed\n", count(array_filter($results)), count($results));
exit(in_array(false, $results, true) ? 1 : 0);
