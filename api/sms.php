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
 * No provider is configured (no-payment rule), so nothing leaves the server:
 * each text is stored as 'simulated' and the person can read it on Profile,
 * marked "not actually sent". It is stored with the notification, in the same
 * transaction, so a change that is rolled back leaves no text behind.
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
        'provider' => 'simulated',
        'messages' => array_map(fn ($m) => [
            'body' => $m['body'], 'to_last4' => $m['to_last4'], 'status' => $m['status'], 'created_at' => $m['created_at'],
        ], $messages->fetchAll()),
    ]]);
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
        db()->prepare("INSERT INTO sms_messages (user_id, to_last4, body, status) VALUES (:u, :l, :b, 'simulated')")
            ->execute([':u' => $userId, ':l' => $last4, ':b' => $body]);
    } catch (Throwable $error) {
        error_log('sms: ' . $error->getMessage());
    }
}
