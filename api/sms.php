<?php
/**
 * SMS alerts (V2, D16, 3 Dec 2026), simulated until a provider is paid for.
 *
 *   GET   /api/sms   this account: whether texts are on, the number they would
 *                    go to (last four digits only), and the last ten texts
 *   PATCH /api/sms   {enabled: true|false}  turn texts on or off
 *
 * Sent only to someone who turned them on and has a contact number, and only
 * for SMS_TYPES: a possible match, a verification request or its outcome, a
 * report's review result and a saved-search alert. The text is the
 * notification's title and a pointer to the site: never a name, an address,
 * a number or anything about the other person.
 *
 * Two ways to send (SMS_DRIVER, config.php):
 *
 *   simulated  the default: nothing leaves the server. The text is stored
 *              as 'simulated' with the notification, in the same transaction,
 *              so a change that is rolled back leaves no text behind.
 *   android    through the free, open-source SMS Gateway for Android app
 *              (Local Server mode) on a phone on the same network, paid for
 *              by that phone's own load. Only numbers in SMS_ALLOWED_NUMBERS
 *              get a real text; everyone else's stays simulated. Real sends
 *              wait until the request has finished (after the commit), like
 *              pushes, and are stored as 'sent' or 'failed'.
 */

declare(strict_types=1);

/** The notification kinds worth a text message (D16). */
const SMS_TYPES = ['match_suggested', 'verification_requested', 'staff_reviewed', 'match_confirmed',
                   'match_rejected', 'report_published', 'report_rejected', 'search_alert'];

function handle_sms(string $method, ?string $identifier): never
{
    if ($identifier !== null) {
        json_error('No such endpoint.', 404);
    }
    $user = require_login();
    $userId = (int) $user['user_id'];

    if ($method === 'PATCH') {
        $enabled = request_body()['enabled'] ?? null;
        if (!is_bool($enabled)) {
            json_error("Give 'enabled' as true or false.", 422);
        }
        if ($enabled && sms_last4($user['contact_number'] ?? null) === null) {
            json_error('Add a contact number on your profile first.', 422, ['code' => 'no_number']);
        }
        db()->prepare('UPDATE users SET sms_alerts = :on WHERE user_id = :u')->execute([':on' => $enabled ? 1 : 0, ':u' => $userId]);
    } elseif ($method !== 'GET') {
        json_error('No such endpoint.', 404);
    }

    $row = db()->prepare('SELECT sms_alerts, contact_number FROM users WHERE user_id = :u');
    $row->execute([':u' => $userId]);
    $account = $row->fetch();
    $messages = db()->prepare('SELECT body, to_last4, status, created_at FROM sms_messages WHERE user_id = :u
                                ORDER BY created_at DESC, sms_message_id DESC LIMIT 10');
    $messages->execute([':u' => $userId]);
    json_response(['data' => [
        'enabled' => (bool) $account['sms_alerts'],
        'to_last4' => sms_last4($account['contact_number']),
        'provider' => SMS_DRIVER === 'android' && sms_number_allowed($account['contact_number']) ? 'android' : 'simulated',
        'messages' => array_map(fn ($m) => [
            'body' => $m['body'], 'to_last4' => $m['to_last4'], 'status' => $m['status'], 'created_at' => $m['created_at'],
        ], $messages->fetchAll()),
    ]]);
}

/** A Philippine mobile number in +63 form, or null. */
function sms_e164(?string $number): ?string
{
    $digits = preg_replace('/\D+/', '', (string) $number) ?? '';
    if (str_starts_with($digits, '63') && strlen($digits) === 12) {
        return '+' . $digits;
    }
    if (str_starts_with($digits, '09') && strlen($digits) === 11) {
        return '+63' . substr($digits, 1);
    }
    return null;
}

/** Whether a real text may go to this number (SMS_ALLOWED_NUMBERS). */
function sms_number_allowed(?string $number): bool
{
    $e164 = sms_e164($number);
    if ($e164 === null || SMS_DRIVER !== 'android' || SMS_GATEWAY_URL === '') {
        return false;
    }
    $allowed = array_filter(array_map(fn ($n) => sms_e164(trim($n)), explode(',', SMS_ALLOWED_NUMBERS)));
    return in_array($e164, $allowed, true);
}

/** The last four digits of a usable mobile number, or null. */
function sms_last4(?string $number): ?string
{
    $digits = preg_replace('/\D+/', '', (string) $number) ?? '';
    return strlen($digits) >= 10 ? substr($digits, -4) : null;
}

/**
 * Called beside push_queue_user() where a notification is inserted. Does
 * nothing unless the kind is worth a text and the person turned texts on.
 * Best effort: never fails the action that created the notification.
 */
function sms_queue_user(int $userId, string $type, string $title): void
{
    if (!in_array($type, SMS_TYPES, true)) {
        return;
    }
    try {
        $statement = db()->prepare('SELECT sms_alerts, contact_number FROM users WHERE user_id = :u');
        $statement->execute([':u' => $userId]);
        $account = $statement->fetch();
        $last4 = $account ? sms_last4($account['contact_number']) : null;
        if (!$account || !$account['sms_alerts'] || $last4 === null) {
            return;
        }
        $body = mb_substr('Paws&Found: ' . $title . '. Open Paws&Found to see it.', 0, 160);
        if (sms_number_allowed($account['contact_number'])) {
            sms_queue_real($userId, sms_e164($account['contact_number']), $last4, $body);
            return;
        }
        db()->prepare("INSERT INTO sms_messages (user_id, to_last4, body, status) VALUES (:u, :l, :b, 'simulated')")
            ->execute([':u' => $userId, ':l' => $last4, ':b' => $body]);
    } catch (Throwable $error) {
        error_log('sms: ' . $error->getMessage());
    }
}

/**
 * A real text, sent once the request has finished: after the commit, and
 * without making the person who caused it wait for the phone.
 */
function sms_queue_real(int $userId, string $e164, string $last4, string $body): void
{
    static $queue = null;
    if ($queue === null) {
        $queue = [];
        register_shutdown_function(function () use (&$queue): void {
            if (function_exists('fastcgi_finish_request')) {
                fastcgi_finish_request();
            }
            foreach ($queue as [$id, $to, $l4, $text]) {
                $status = sms_send_android($to, $text) ? 'sent' : 'failed';
                try {
                    db()->prepare('INSERT INTO sms_messages (user_id, to_last4, body, status) VALUES (:u, :l, :b, :s)')
                        ->execute([':u' => $id, ':l' => $l4, ':b' => $text, ':s' => $status]);
                } catch (Throwable $error) {
                    error_log('sms: ' . $error->getMessage());
                }
            }
        });
    }
    $queue[] = [$userId, $e164, $last4, $body];
}

/** One text through SMS Gateway for Android (Local Server mode): POST /message. */
function sms_send_android(string $e164, string $text): bool
{
    $curl = curl_init(SMS_GATEWAY_URL . '/message');
    curl_setopt_array($curl, [
        CURLOPT_POST => true,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 8,
        CURLOPT_CONNECTTIMEOUT => 4,
        CURLOPT_USERPWD => SMS_GATEWAY_USER . ':' . SMS_GATEWAY_PASSWORD,
        CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
        CURLOPT_POSTFIELDS => json_encode(['textMessage' => ['text' => $text], 'phoneNumbers' => [$e164]]),
    ]);
    curl_exec($curl);
    $status = (int) curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
    curl_close($curl);
    if ($status < 200 || $status >= 300) {
        error_log("sms: gateway answered {$status}");   // never the number or the text
        return false;
    }
    return true;
}
