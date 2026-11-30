<?php
/**
 * Web Push (V2, 29 Nov 2026): an alert on the person's phone or computer when
 * one of their in-app notifications is created, even with the site closed.
 *
 *   POST /api/push/subscribe    {endpoint}   this browser wants alerts (signed in)
 *   POST /api/push/unsubscribe  {endpoint}   it no longer does
 *
 * How it stays small and private:
 *
 *   * Pushes carry NO content. The push service (Google's, Mozilla's, Apple's
 *     or Microsoft's, whichever the browser uses) is only told "wake this
 *     browser". The service worker then asks this API for the newest unread
 *     notification and shows its title. So no notification text ever passes
 *     through a push service, and no message encryption code is needed:
 *     only a VAPID signature (ES256), which PHP's own OpenSSL makes.
 *   * Only an endpoint URL is stored per browser, never the browser's keys.
 *     At most PUSH_MAX_PER_USER per account; a gone endpoint (404/410) is
 *     deleted the first time a push to it fails.
 *   * Endpoints must belong to a known push service, so this API cannot be
 *     made to send requests anywhere else.
 *   * Without VAPID keys (VAPID_PRIVATE_KEY unset) push is simply off: the
 *     public config says so and the page does not offer it. In-app
 *     notifications are unchanged either way.
 */

declare(strict_types=1);

const PUSH_MAX_PER_USER = 5;
const PUSH_TIMEOUT_SECONDS = 3;
/** Host suffixes of the browsers' push services. */
const PUSH_SERVICE_HOSTS = ['fcm.googleapis.com', 'push.services.mozilla.com', 'push.apple.com', 'notify.windows.com'];

function handle_push(string $method, ?string $identifier): never
{
    if ($method !== 'POST' || !in_array($identifier, ['subscribe', 'unsubscribe'], true)) {
        json_error('No such endpoint.', 404);
    }
    $user = require_login();
    if (!push_enabled()) {
        json_error('Alerts on this device are not set up on this server.', 503);
    }
    $endpoint = push_clean_endpoint(request_body()['endpoint'] ?? null);
    if ($endpoint === null) {
        json_error('That is not a browser push address this site can use.', 422);
    }
    $hash = hash('sha256', $endpoint);
    $userId = (int) $user['user_id'];

    if ($identifier === 'unsubscribe') {
        db()->prepare('DELETE FROM push_subscriptions WHERE endpoint_hash = :h AND user_id = :u')
            ->execute([':h' => $hash, ':u' => $userId]);
        json_response(['data' => ['subscribed' => false]]);
    }

    // One row per browser: a browser that moves to another account follows it.
    db()->prepare(
        'INSERT INTO push_subscriptions (user_id, endpoint, endpoint_hash) VALUES (:u, :e, :h)
         ON DUPLICATE KEY UPDATE user_id = VALUES(user_id), created_at = CURRENT_TIMESTAMP'
    )->execute([':u' => $userId, ':e' => $endpoint, ':h' => $hash]);
    // Keep the newest few.
    $old = db()->prepare(
        'SELECT push_subscription_id FROM push_subscriptions WHERE user_id = :u
          ORDER BY created_at DESC, push_subscription_id DESC LIMIT 100 OFFSET ' . PUSH_MAX_PER_USER
    );
    $old->execute([':u' => $userId]);
    foreach ($old->fetchAll(PDO::FETCH_COLUMN) as $id) {
        db()->prepare('DELETE FROM push_subscriptions WHERE push_subscription_id = :id')->execute([':id' => $id]);
    }
    json_response(['data' => ['subscribed' => true]]);
}

function push_enabled(): bool
{
    return VAPID_PRIVATE_KEY !== '';
}

/** An https URL on a known push service, or null. */
function push_clean_endpoint(mixed $value): ?string
{
    if (!is_string($value) || strlen($value) > 600 || !filter_var($value, FILTER_VALIDATE_URL)) {
        return null;
    }
    $parts = parse_url($value);
    if (($parts['scheme'] ?? '') !== 'https' || isset($parts['user']) || isset($parts['port'])) {
        return null;
    }
    $host = strtolower($parts['host'] ?? '');
    foreach (PUSH_SERVICE_HOSTS as $suffix) {
        if ($host === $suffix || str_ends_with($host, '.' . $suffix)) {
            return $value;
        }
    }
    return null;
}

/**
 * Called right after an in-app notification is inserted: this account's
 * browsers are woken once the request has finished. Not at once, because the
 * insert is often inside a transaction, and a browser woken before the commit
 * would find nothing new; and sending is slow next to a database write.
 */
function push_queue_user(int $userId): void
{
    static $queued = null;
    if (!push_enabled()) {
        return;
    }
    if ($queued === null) {
        $queued = [];
        register_shutdown_function(function () use (&$queued): void {
            // The response is already written; let it go before the slow part.
            if (function_exists('fastcgi_finish_request')) {
                fastcgi_finish_request();
            }
            foreach (array_keys($queued) as $id) {
                push_notify_user($id);
            }
        });
    }
    $queued[$userId] = true;
}

/**
 * Wake every browser this account turned alerts on in. Best effort: never
 * fails anything, and a gone browser (404/410) is forgotten.
 */
function push_notify_user(int $userId): void
{
    if (!push_enabled()) {
        return;
    }
    try {
        $statement = db()->prepare('SELECT push_subscription_id, endpoint FROM push_subscriptions WHERE user_id = :u');
        $statement->execute([':u' => $userId]);
        foreach ($statement->fetchAll() as $row) {
            $status = push_send($row['endpoint']);
            if ($status === 404 || $status === 410) {
                db()->prepare('DELETE FROM push_subscriptions WHERE push_subscription_id = :id')
                    ->execute([':id' => $row['push_subscription_id']]);
            }
        }
    } catch (Throwable $error) {
        error_log('push: ' . $error->getMessage());
    }
}

/** One empty push; the HTTP status, or 0 when the service could not be reached. */
function push_send(string $endpoint): int
{
    $url = PUSH_URL_OVERRIDE !== '' ? PUSH_URL_OVERRIDE : $endpoint;
    $parts = parse_url($endpoint);
    $jwt = push_vapid_jwt($parts['scheme'] . '://' . $parts['host']);
    $curl = curl_init($url);
    curl_setopt_array($curl, [
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => '',
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => PUSH_TIMEOUT_SECONDS,
        CURLOPT_CONNECTTIMEOUT => PUSH_TIMEOUT_SECONDS,
        CURLOPT_HTTPHEADER => [
            'Authorization: vapid t=' . $jwt . ', k=' . push_public_key(),
            'TTL: 86400',
            'Urgency: normal',
            'Content-Length: 0',
        ],
    ]);
    curl_exec($curl);
    $status = (int) curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
    curl_close($curl);
    return $status;
}

function push_private_key(): OpenSSLAsymmetricKey
{
    static $key = null;
    $key ??= openssl_pkey_get_private(base64_decode(VAPID_PRIVATE_KEY, true) ?: '');
    if ($key === false) {
        throw new RuntimeException('VAPID_PRIVATE_KEY is not a base64-encoded EC private key.');
    }
    return $key;
}

/** The application server key the browser subscribes with: the uncompressed P-256 point, base64url. */
function push_public_key(): string
{
    $ec = openssl_pkey_get_details(push_private_key())['ec'];
    $pad = fn (string $bytes) => str_pad($bytes, 32, "\0", STR_PAD_LEFT);
    return push_b64url("\x04" . $pad($ec['x']) . $pad($ec['y']));
}

/** A VAPID token (RFC 8292): a JWT signed with ES256, valid for 12 hours. */
function push_vapid_jwt(string $audience): string
{
    $header = push_b64url(json_encode(['typ' => 'JWT', 'alg' => 'ES256']));
    $claims = push_b64url(json_encode(['aud' => $audience, 'exp' => time() + 12 * 3600, 'sub' => VAPID_SUBJECT]));
    $input = $header . '.' . $claims;
    if (!openssl_sign($input, $der, push_private_key(), OPENSSL_ALGO_SHA256)) {
        throw new RuntimeException('Could not sign the VAPID token.');
    }
    return $input . '.' . push_b64url(push_der_to_raw($der));
}

/**
 * OpenSSL signs ECDSA as DER: SEQUENCE { INTEGER r, INTEGER s }. JWT wants the
 * two numbers side by side, 32 bytes each.
 */
function push_der_to_raw(string $der): string
{
    $offset = 2 + (ord($der[1]) & 0x80 ? (ord($der[1]) & 0x7f) : 0);
    $raw = '';
    for ($i = 0; $i < 2; $i++) {
        $length = ord($der[$offset + 1]);
        $number = ltrim(substr($der, $offset + 2, $length), "\0");
        $raw .= str_pad($number, 32, "\0", STR_PAD_LEFT);
        $offset += 2 + $length;
    }
    return $raw;
}

function push_b64url(string $bytes): string
{
    return rtrim(strtr(base64_encode($bytes), '+/', '-_'), '=');
}
