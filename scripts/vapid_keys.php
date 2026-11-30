<?php
/**
 * Make a VAPID key pair for Web Push (V2, D14) and write it to .env.push.local
 * (git-ignored), which docker-compose.yml passes to the API container.
 *
 *   docker compose exec -T api php /app/scripts/vapid_keys.php
 *   docker compose up -d api        # the API reads the new file on start
 *
 * Prints only the PUBLIC key. The private key goes straight into the file and
 * is never shown. Refuses to overwrite an existing file: every browser that
 * subscribed with the old key would stop receiving alerts.
 *
 * For production, generate a pair the same way and set VAPID_PRIVATE_KEY and
 * VAPID_SUBJECT as the host's environment variables instead.
 */

declare(strict_types=1);

$target = dirname(__DIR__) . '/.env.push.local';
if (file_exists($target)) {
    fwrite(STDERR, ".env.push.local already exists; delete it first if you really want new keys.\n");
    exit(1);
}

$key = openssl_pkey_new(['private_key_type' => OPENSSL_KEYTYPE_EC, 'curve_name' => 'prime256v1']);
if ($key === false || !openssl_pkey_export($key, $pem)) {
    fwrite(STDERR, "OpenSSL could not make a P-256 key.\n");
    exit(1);
}
$ec = openssl_pkey_get_details($key)['ec'];
$pad = fn (string $bytes) => str_pad($bytes, 32, "\0", STR_PAD_LEFT);
$public = rtrim(strtr(base64_encode("\x04" . $pad($ec['x']) . $pad($ec['y'])), '+/', '-_'), '=');

$file = "# Web Push keys (V2, D14). Git-ignored; never commit or share the private key.\n"
    . 'VAPID_PRIVATE_KEY=' . base64_encode($pem) . "\n"
    . "VAPID_SUBJECT=mailto:pawsandfound.demo@example.com\n";
if (file_put_contents($target, $file) === false) {
    fwrite(STDERR, "Could not write .env.push.local.\n");
    exit(1);
}
chmod($target, 0600);
echo "Wrote .env.push.local. Public key: {$public}\n";
