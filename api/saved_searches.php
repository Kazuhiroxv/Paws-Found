<?php
/**
 * Saved searches: "tell me about new reports like this" (V2, 1 Dec 2026).
 *
 *   GET    /api/saved-searches        the signed-in account's alerts
 *   POST   /api/saved-searches        {filters}  save one (at most five)
 *   DELETE /api/saved-searches/{id}   remove one of your own
 *
 * A saved search is a few of Explore's own filters: report_type, species,
 * size, color and city, each checked here against the same lists the report
 * form uses. When a Pet Coordinator publishes a report (reports.php), every
 * saved search it fits, other than the reporter's own, gets a 'search_alert'
 * notification, and a push where the person turned alerts on (D14).
 *
 * Only fields every published report already shows are compared, so an
 * alert never tells anyone more than Explore would.
 */

declare(strict_types=1);

const SAVED_SEARCH_LIMIT = 5;
const SAVED_SEARCH_SIZES = ['small', 'medium', 'large', 'xl'];

function handle_saved_searches(string $method, ?string $identifier): never
{
    $user = require_login();
    $userId = (int) $user['user_id'];

    if ($method === 'GET' && $identifier === null) {
        $statement = db()->prepare('SELECT saved_search_id, filters, label, created_at FROM saved_searches
                                     WHERE user_id = :u ORDER BY created_at DESC, saved_search_id DESC');
        $statement->execute([':u' => $userId]);
        json_response(['data' => array_map(fn ($row) => [
            'id' => (int) $row['saved_search_id'],
            'filters' => json_decode($row['filters'], true),
            'label' => $row['label'],
            'created_at' => $row['created_at'],
        ], $statement->fetchAll())]);
    }

    if ($method === 'POST' && $identifier === null) {
        $filters = saved_search_clean(request_body()['filters'] ?? null);
        if ($filters === null) {
            json_error('Choose at least one of: lost or found, the kind of animal, size, colour or city.', 422);
        }
        $count = db()->prepare('SELECT COUNT(*) FROM saved_searches WHERE user_id = :u');
        $count->execute([':u' => $userId]);
        if ((int) $count->fetchColumn() >= SAVED_SEARCH_LIMIT) {
            json_error('You can keep up to ' . SAVED_SEARCH_LIMIT . ' alerts. Remove one on the Notifications page first.', 409);
        }
        $json = json_encode($filters, JSON_UNESCAPED_UNICODE);
        // Compared here, not in SQL: MariaDB has no JSON type to compare with.
        $mine = db()->prepare('SELECT filters FROM saved_searches WHERE user_id = :u');
        $mine->execute([':u' => $userId]);
        foreach ($mine->fetchAll(PDO::FETCH_COLUMN) as $existing) {
            $existing = json_decode($existing, true) ?? [];
            ksort($existing);
            if ($existing === $filters) {
                json_error('You already have this alert.', 409);
            }
        }
        $label = saved_search_label($filters);
        db()->prepare('INSERT INTO saved_searches (user_id, filters, label) VALUES (:u, :f, :l)')
            ->execute([':u' => $userId, ':f' => $json, ':l' => $label]);
        json_response(['data' => ['id' => (int) db()->lastInsertId(), 'filters' => $filters, 'label' => $label]], 201);
    }

    if ($method === 'DELETE' && ctype_digit((string) $identifier)) {
        $statement = db()->prepare('DELETE FROM saved_searches WHERE saved_search_id = :id AND user_id = :u');
        $statement->execute([':id' => (int) $identifier, ':u' => $userId]);
        if ($statement->rowCount() === 0) {
            json_error('That alert does not exist.', 404);
        }
        json_response(['data' => ['deleted' => true]]);
    }

    json_error('No such endpoint.', 404);
}

/** Only the filters a new report can be checked against, each from its list; null when none is left. */
function saved_search_clean(mixed $raw): ?array
{
    if (!is_array($raw)) {
        return null;
    }
    $species = db()->query('SELECT category_code FROM pet_categories WHERE is_active = TRUE')->fetchAll(PDO::FETCH_COLUMN);
    $colours = db()->query('SELECT colour_name FROM pet_colours')->fetchAll(PDO::FETCH_COLUMN);
    $pick = function (string $key, array $allowed) use ($raw): ?string {
        $value = is_string($raw[$key] ?? null) ? trim($raw[$key]) : '';
        foreach ($allowed as $option) {
            if ($value !== '' && strcasecmp($option, $value) === 0) {
                return $option;
            }
        }
        return null;
    };
    $city = is_string($raw['city'] ?? null) ? trim(preg_replace('/\s+/u', ' ', strip_tags($raw['city'])) ?? '') : '';
    $filters = array_filter([
        'report_type' => $pick('report_type', ['lost', 'found']),
        'species' => $pick('species', $species),
        'size' => $pick('size', SAVED_SEARCH_SIZES),
        'color' => $pick('color', $colours),
        'city' => $city !== '' && mb_strlen($city) <= 80 ? $city : null,
    ], fn ($value) => $value !== null);
    ksort($filters);

    return $filters === [] ? null : $filters;
}

/** The alert in a line, for the list and the notification: "Found · dog · Brown · Makati". */
function saved_search_label(array $filters): string
{
    $parts = [
        isset($filters['report_type']) ? ucfirst($filters['report_type']) : null,
        $filters['species'] ?? null,
        $filters['size'] ?? null,
        $filters['color'] ?? null,
        $filters['city'] ?? null,
    ];
    return implode(' · ', array_filter($parts));
}

/** Whether a published report fits one saved search's filters. */
function saved_search_fits(array $filters, array $report): bool
{
    if (isset($filters['report_type']) && $filters['report_type'] !== $report['report_type']) {
        return false;
    }
    if (isset($filters['species']) && $filters['species'] !== $report['species']) {
        return false;
    }
    if (isset($filters['size']) && $filters['size'] !== $report['size']) {
        return false;
    }
    if (isset($filters['color'])
        && strcasecmp($filters['color'], (string) $report['primary_color']) !== 0
        && strcasecmp($filters['color'], (string) $report['secondary_color']) !== 0) {
        return false;
    }
    // Like Explore's city filter: the name written inside the place's city.
    if (isset($filters['city']) && mb_stripos((string) $report['city'], $filters['city']) === false) {
        return false;
    }
    return true;
}

/**
 * A report was just published: tell everyone whose saved search it fits.
 * Runs inside the publishing transaction; pushes go after the response.
 */
function saved_searches_notify(int $reportId): void
{
    $statement = db()->prepare(
        'SELECT r.report_id, r.user_id, r.report_type, r.pet_size AS size, r.primary_color, r.secondary_color,
                c.category_code AS species, COALESCE(pc.city_name, l.city) AS city
           FROM pet_reports r
           JOIN pet_categories c ON c.category_id = r.category_id
           JOIN locations l ON l.location_id = r.location_id
      LEFT JOIN ph_cities pc ON pc.city_code = l.city_code
          WHERE r.report_id = :id'
    );
    $statement->execute([':id' => $reportId]);
    $report = $statement->fetch();
    if (!$report) {
        return;
    }
    $searches = db()->prepare('SELECT saved_search_id, user_id, filters, label FROM saved_searches WHERE user_id <> :owner');
    $searches->execute([':owner' => (int) $report['user_id']]);
    $notify = db()->prepare(
        "INSERT INTO notifications (user_id, notification_type, title, body, report_id)
         VALUES (:u, 'search_alert', 'A new report fits your alert', :body, :r)"
    );
    $told = [];
    foreach ($searches->fetchAll() as $search) {
        $userId = (int) $search['user_id'];
        if (isset($told[$userId]) || !saved_search_fits(json_decode($search['filters'], true) ?? [], $report)) {
            continue;
        }
        $notify->execute([':u' => $userId, ':body' => 'Your alert: ' . $search['label'] . '. Open the report to see if it could be the pet.', ':r' => $reportId]);
        push_queue_user($userId);
        sms_queue_user($userId, 'search_alert', 'A new report fits your alert');
        $told[$userId] = true;
    }
}
