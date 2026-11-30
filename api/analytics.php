<?php
/**
 * Reporting & Analytics Center (V2 Phase 2).
 *
 *   GET /api/analytics/overview     staff, administrators
 *   GET /api/analytics/recovery     staff, administrators
 *   GET /api/analytics/operations   staff, administrators
 *   GET /api/analytics/quality      staff, administrators
 *   GET /api/analytics/security     administrators with view_security_logs
 *   GET /api/analytics/export?section=…   the same numbers as CSV
 *   GET /api/analytics/places-map  staff, administrators: by_place on a map
 *
 * Every endpoint takes the same range: ?range=today|7d|30d|month|year|custom
 * (&from=YYYY-MM-DD&to=YYYY-MM-DD for custom). analytics_range() is the only
 * place that turns it into times.
 *
 * DATES. A day is a Philippine calendar day (Asia/Manila, UTC+8, no daylight
 * saving), the same "today" as the rest of the app (app_today()). The
 * database stores TIMESTAMPs in UTC (api/db.php sets time_zone '+00:00'), so a
 * range is the half-open UTC interval [from 00:00 Manila, day after `to` 00:00
 * Manila). Grouping by day converts each timestamp to Manila first. The
 * previous period is the same number of days immediately before.
 *
 * ONLY STORED FACTS. Every number is a count or a duration computed from rows;
 * nothing here estimates, predicts or explains. Each metric's definition
 * (numerator, denominator, date field, statuses) travels with it in
 * `definitions`, and docs/v2/PHASE2.md lists them.
 *
 * PRIVACY. Aggregates only: no names, emails, addresses, exact pins or IP
 * addresses. Places are cities, and a city with fewer than ANALYTICS_MIN_CELL
 * reports is folded into "Other places", so a count cannot single out one
 * report. Free-text notes (rejection reasons) are never returned.
 */

declare(strict_types=1);

require_once __DIR__ . '/helpers.php';

/** The smallest group of reports a place breakdown shows by name. */
const ANALYTICS_MIN_CELL = 3;
/** The longest custom range, in days. */
const ANALYTICS_MAX_DAYS = 731;
const ANALYTICS_SECTIONS = ['overview', 'recovery', 'operations', 'quality', 'security'];

function handle_analytics(string $method, ?string $identifier): never
{
    if ($method !== 'GET') {
        json_error('No such endpoint.', 404);
    }
    $user = require_role('staff', 'admin');
    if ($identifier === 'export') {
        analytics_export($user);
    }
    if ($identifier === 'places-map') {
        $range = analytics_range();
        json_response(['data' => ['range' => analytics_public_range($range)] + analytics_places_map($range)]);
    }
    if (!in_array($identifier, ANALYTICS_SECTIONS, true)) {
        json_error('No such report.', 404);
    }
    analytics_require_section($user, $identifier);
    $range = analytics_range();
    json_response(['data' => analytics_section($identifier, $range)]);
}

/** Security figures are a Super Administrator's (view_security_logs), like the Logs page. */
function analytics_require_section(array $user, string $section): void
{
    if ($section === 'security' && !user_can($user, 'view_security_logs')) {
        json_error('Your administrator level does not include security reports.', 403, ['code' => 'admin_level']);
    }
}

function analytics_section(string $section, array $range): array
{
    $data = match ($section) {
        'overview' => analytics_overview($range),
        'recovery' => analytics_recovery($range),
        'operations' => analytics_operations($range),
        'quality' => analytics_quality($range),
        'security' => analytics_security($range),
    };

    return ['section' => $section, 'range' => analytics_public_range($range),
            'generated_at' => gmdate('c')] + $data;
}

// -----------------------------------------------------------------------------
// The date range
// -----------------------------------------------------------------------------

/**
 * The requested range, resolved once. Refuses (422) anything malformed, a
 * range that ends in the future, or one longer than ANALYTICS_MAX_DAYS.
 *
 * @return array{key: string, from: string, to: string, days: int, from_utc: string,
 *               to_utc: string, prev_from_utc: string, prev_to_utc: string, bucket: string}
 */
function analytics_range(?array $query = null): array
{
    $query ??= $_GET;
    $manila = new DateTimeZone('Asia/Manila');
    $today = new DateTimeImmutable(app_today(), $manila);
    $key = is_string($query['range'] ?? null) ? $query['range'] : '30d';

    [$from, $to] = match ($key) {
        'today' => [$today, $today],
        '7d' => [$today->modify('-6 days'), $today],
        '30d' => [$today->modify('-29 days'), $today],
        'month' => [$today->modify('first day of this month'), $today],
        'year' => [$today->setDate((int) $today->format('Y'), 1, 1), $today],
        'custom' => analytics_custom_dates($query, $manila),
        default => json_error('Choose a range: today, 7d, 30d, month, year or custom.', 422, ['code' => 'bad_range']),
    };
    if ($to > $today) {
        json_error('A range cannot end after today.', 422, ['code' => 'bad_range']);
    }
    if ($from > $to) {
        json_error('The start date must be on or before the end date.', 422, ['code' => 'bad_range']);
    }
    $days = (int) $from->diff($to)->days + 1;
    if ($days > ANALYTICS_MAX_DAYS) {
        json_error('Choose a range of at most two years.', 422, ['code' => 'bad_range']);
    }

    $utc = new DateTimeZone('UTC');
    $start = $from->setTime(0, 0);
    $end = $to->modify('+1 day')->setTime(0, 0);
    $prevStart = $start->modify("-{$days} days");

    return [
        'key' => $key,
        'from' => $from->format('Y-m-d'),
        'to' => $to->format('Y-m-d'),
        'days' => $days,
        'from_utc' => $start->setTimezone($utc)->format('Y-m-d H:i:s'),
        'to_utc' => $end->setTimezone($utc)->format('Y-m-d H:i:s'),
        'prev_from_utc' => $prevStart->setTimezone($utc)->format('Y-m-d H:i:s'),
        'prev_to_utc' => $start->setTimezone($utc)->format('Y-m-d H:i:s'),
        // Days for up to about two months, months beyond.
        'bucket' => $days <= 62 ? 'day' : 'month',
    ];
}

function analytics_custom_dates(array $query, DateTimeZone $manila): array
{
    $dates = [];
    foreach (['from', 'to'] as $key) {
        $value = is_string($query[$key] ?? null) ? $query[$key] : '';
        $date = DateTimeImmutable::createFromFormat('!Y-m-d', $value, $manila);
        if ($date === false || $date->format('Y-m-d') !== $value) {
            json_error('Give both dates as YYYY-MM-DD.', 422, ['code' => 'bad_range']);
        }
        $dates[] = $date;
    }

    return $dates;
}

function analytics_public_range(array $range): array
{
    return ['key' => $range['key'], 'from' => $range['from'], 'to' => $range['to'], 'days' => $range['days'],
            'timezone' => 'Asia/Manila', 'bucket' => $range['bucket']];
}

/** SQL for a timestamp column as a Manila day or month bucket. */
function analytics_bucket_sql(string $column, string $bucket): string
{
    $local = "CONVERT_TZ({$column}, '+00:00', '+08:00')";
    return $bucket === 'day' ? "DATE_FORMAT({$local}, '%Y-%m-%d')" : "DATE_FORMAT({$local}, '%Y-%m')";
}

/** Every bucket in the range, so a quiet day shows as 0 rather than vanishing. */
function analytics_buckets(array $range): array
{
    $buckets = [];
    $cursor = new DateTimeImmutable($range['from']);
    $last = new DateTimeImmutable($range['to']);
    while ($cursor <= $last) {
        $key = $range['bucket'] === 'day' ? $cursor->format('Y-m-d') : $cursor->format('Y-m');
        $buckets[$key] = true;
        $cursor = $range['bucket'] === 'day' ? $cursor->modify('+1 day') : $cursor->modify('first day of next month');
    }

    return array_keys($buckets);
}

/** One value from a query with the range bound as :from and :to. */
function analytics_value(string $sql, array $range, bool $previous = false, array $extra = []): int|float|null
{
    $statement = db()->prepare($sql);
    $statement->execute([
        ':from' => $previous ? $range['prev_from_utc'] : $range['from_utc'],
        ':to' => $previous ? $range['prev_to_utc'] : $range['to_utc'],
    ] + $extra);
    $value = $statement->fetchColumn();

    return $value === null || $value === false ? null : (is_numeric($value) ? $value + 0 : null);
}

function analytics_rows(string $sql, array $range, array $extra = []): array
{
    $statement = db()->prepare($sql);
    $statement->execute([':from' => $range['from_utc'], ':to' => $range['to_utc']] + $extra);

    return $statement->fetchAll();
}

/** A count now and in the previous period. */
function analytics_compare(string $sql, array $range): array
{
    return ['value' => (int) analytics_value($sql, $range), 'previous' => (int) analytics_value($sql, $range, true)];
}

function analytics_median(array $values): ?float
{
    $values = array_values(array_filter($values, fn ($v) => $v !== null));
    if ($values === []) {
        return null;
    }
    sort($values);
    $n = count($values);

    return round($n % 2 ? $values[intdiv($n, 2)] : ($values[$n / 2 - 1] + $values[$n / 2]) / 2, 1);
}

function analytics_rate(int $numerator, int $denominator): ?float
{
    return $denominator > 0 ? round(100 * $numerator / $denominator, 1) : null;
}

// -----------------------------------------------------------------------------
// Sections
// -----------------------------------------------------------------------------

/** Reports that entered the system in the range: filed (pet_reports.created_at). */
const ANALYTICS_FILED = "SELECT COUNT(*) FROM pet_reports r WHERE r.created_at >= :from AND r.created_at < :to";

function analytics_overview(array $range): array
{
    $lost = analytics_compare(ANALYTICS_FILED . " AND r.report_type = 'lost'", $range);
    $found = analytics_compare(ANALYTICS_FILED . " AND r.report_type = 'found'", $range);
    $reunited = analytics_compare(
        "SELECT COUNT(DISTINCT s.report_id) FROM status_logs s
          WHERE s.new_status = 'returned' AND s.created_at >= :from AND s.created_at < :to", $range);
    $rejected = analytics_compare(
        "SELECT COUNT(*) FROM publication_logs p
          WHERE p.new_state = 'rejected' AND p.created_at >= :from AND p.created_at < :to", $range);
    $accounts = analytics_compare(
        "SELECT COUNT(*) FROM users u WHERE u.role = 'user' AND u.created_at >= :from AND u.created_at < :to", $range);
    $snapshot = db()->query(
        "SELECT
            SUM(publication_status = 'published') AS published,
            SUM(publication_status = 'pending_review') AS pending_review,
            SUM(publication_status = 'published' AND status IN ('active', 'possible_match')) AS active
           FROM pet_reports"
    )->fetch();

    $bucket = analytics_bucket_sql('r.created_at', $range['bucket']);
    $trend = array_fill_keys(analytics_buckets($range), ['lost' => 0, 'found' => 0]);
    foreach (analytics_rows("SELECT {$bucket} AS b, r.report_type AS t, COUNT(*) AS n FROM pet_reports r
                              WHERE r.created_at >= :from AND r.created_at < :to GROUP BY b, t", $range) as $row) {
        if (isset($trend[$row['b']])) {
            $trend[$row['b']][$row['t']] = (int) $row['n'];
        }
    }
    $statuses = db()->query(
        "SELECT status, COUNT(*) AS n FROM pet_reports WHERE publication_status = 'published' GROUP BY status ORDER BY status"
    )->fetchAll();
    $species = analytics_rows(
        "SELECT c.category_code AS species, c.category_name AS label, COUNT(*) AS n
           FROM pet_reports r JOIN pet_categories c ON c.category_id = r.category_id
          WHERE r.created_at >= :from AND r.created_at < :to
          GROUP BY c.category_code, c.category_name ORDER BY n DESC, c.category_name", $range);
    $recovery = analytics_recovery_rate($range);

    return [
        'metrics' => [
            'filed_lost' => $lost,
            'filed_found' => $found,
            'filed_total' => ['value' => $lost['value'] + $found['value'], 'previous' => $lost['previous'] + $found['previous']],
            'reunited' => $reunited,
            'rejected' => $rejected,
            'new_accounts' => $accounts,
            'published_now' => ['value' => (int) $snapshot['published']],
            'pending_review_now' => ['value' => (int) $snapshot['pending_review']],
            'active_now' => ['value' => (int) $snapshot['active']],
            'recovery_rate' => $recovery,
            'median_days_to_return' => ['value' => analytics_median(analytics_return_durations($range))],
        ],
        'trend' => array_map(fn ($b, $v) => ['bucket' => $b] + $v, array_keys($trend), $trend),
        'status_now' => array_map(fn ($r) => ['status' => $r['status'], 'count' => (int) $r['n']], $statuses),
        'species' => array_map(fn ($r) => ['species' => $r['species'], 'label' => $r['label'], 'count' => (int) $r['n']], $species),
        'definitions' => analytics_definitions(['filed_lost', 'filed_found', 'reunited', 'rejected', 'new_accounts',
            'published_now', 'pending_review_now', 'active_now', 'recovery_rate', 'median_days_to_return']),
    ];
}

/**
 * Of the lost reports filed in the range and published (still published or
 * since removed are excluded: removed reports are not cases), how many now
 * show Returned. Recent reports have had less time to be resolved, so a short
 * recent range reads low; that is said in its definition, not hidden.
 */
function analytics_recovery_rate(array $range, ?string $speciesCode = null): array
{
    $species = $speciesCode === null ? '' : ' AND c.category_code = :species';
    $extra = $speciesCode === null ? [] : [':species' => $speciesCode];
    $base = "FROM pet_reports r JOIN pet_categories c ON c.category_id = r.category_id
             WHERE r.report_type = 'lost' AND r.publication_status = 'published'
               AND r.created_at >= :from AND r.created_at < :to{$species}";
    $denominator = (int) analytics_value("SELECT COUNT(*) {$base}", $range, false, $extra);
    $numerator = (int) analytics_value("SELECT COUNT(*) {$base} AND r.status = 'returned'", $range, false, $extra);

    return ['value' => analytics_rate($numerator, $denominator), 'numerator' => $numerator, 'denominator' => $denominator];
}

/** Days from filing to the Returned entry, for reports returned in the range. */
function analytics_return_durations(array $range): array
{
    return array_map(fn ($r) => round((int) $r['seconds'] / 86400, 1), analytics_rows(
        "SELECT TIMESTAMPDIFF(SECOND, r.created_at, MIN(s.created_at)) AS seconds
           FROM status_logs s JOIN pet_reports r ON r.report_id = s.report_id
          WHERE s.new_status = 'returned' AND s.created_at >= :from AND s.created_at < :to
          GROUP BY r.report_id, r.created_at", $range));
}

function analytics_recovery(array $range): array
{
    $bucket = analytics_bucket_sql('s.created_at', $range['bucket']);
    $trend = array_fill_keys(analytics_buckets($range), 0);
    foreach (analytics_rows("SELECT {$bucket} AS b, COUNT(DISTINCT s.report_id) AS n FROM status_logs s
                              WHERE s.new_status = 'returned' AND s.created_at >= :from AND s.created_at < :to
                              GROUP BY b", $range) as $row) {
        if (isset($trend[$row['b']])) {
            $trend[$row['b']] = (int) $row['n'];
        }
    }
    $durations = analytics_return_durations($range);
    $byType = analytics_rows(
        "SELECT r.report_type AS type, COUNT(DISTINCT s.report_id) AS n
           FROM status_logs s JOIN pet_reports r ON r.report_id = s.report_id
          WHERE s.new_status = 'returned' AND s.created_at >= :from AND s.created_at < :to
          GROUP BY r.report_type", $range);
    $confirmed = (int) analytics_value(
        "SELECT COUNT(*) FROM match_claims m WHERE m.match_status = 'confirmed' AND m.updated_at >= :from AND m.updated_at < :to",
        $range);
    $species = [];
    foreach (analytics_rows("SELECT DISTINCT c.category_code AS code, c.category_name AS label
                               FROM pet_reports r JOIN pet_categories c ON c.category_id = r.category_id
                              WHERE r.report_type = 'lost' AND r.publication_status = 'published'
                                AND r.created_at >= :from AND r.created_at < :to ORDER BY label", $range) as $row) {
        $species[] = ['species' => $row['code'], 'label' => $row['label']] + analytics_recovery_rate($range, $row['code']);
    }
    $places = analytics_places($range);
    $aging = db()->query(
        "SELECT
            SUM(DATEDIFF(UTC_TIMESTAMP(), created_at) <= 7) AS d7,
            SUM(DATEDIFF(UTC_TIMESTAMP(), created_at) BETWEEN 8 AND 30) AS d30,
            SUM(DATEDIFF(UTC_TIMESTAMP(), created_at) BETWEEN 31 AND 90) AS d90,
            SUM(DATEDIFF(UTC_TIMESTAMP(), created_at) > 90) AS older
           FROM pet_reports
          WHERE publication_status = 'published' AND status IN ('active', 'possible_match')"
    )->fetch();

    return [
        'metrics' => [
            'recovery_rate' => analytics_recovery_rate($range),
            'reunited' => analytics_compare("SELECT COUNT(DISTINCT s.report_id) FROM status_logs s
                WHERE s.new_status = 'returned' AND s.created_at >= :from AND s.created_at < :to", $range),
            'median_days_to_return' => ['value' => analytics_median($durations)],
            'confirmed_matches' => ['value' => $confirmed],
        ],
        'trend' => array_map(fn ($b, $n) => ['bucket' => $b, 'returned' => $n], array_keys($trend), $trend),
        'returned_by_type' => array_map(fn ($r) => ['report_type' => $r['type'], 'count' => (int) $r['n']], $byType),
        'by_species' => $species,
        'by_place' => $places,
        'aging_open' => [
            ['bucket' => '0-7', 'count' => (int) $aging['d7']],
            ['bucket' => '8-30', 'count' => (int) $aging['d30']],
            ['bucket' => '31-90', 'count' => (int) $aging['d90']],
            ['bucket' => '90+', 'count' => (int) $aging['older']],
        ],
        'definitions' => analytics_definitions(['recovery_rate', 'reunited', 'median_days_to_return', 'confirmed_matches',
            'by_place', 'aging_open']),
    ];
}

/**
 * Reports filed in the range, by city, with the fewer-than-three folded
 * together. Lost and found together; returned of each.
 */
function analytics_places(array $range): array
{
    $rows = analytics_rows(
        // The place is worked out first, in a derived table, so the grouping is
        // by plain columns (MySQL's only_full_group_by refuses the aliases).
        "SELECT city, province, COUNT(*) AS filed, SUM(returned) AS returned
           FROM (SELECT COALESCE(pc.city_name, l.city) AS city, COALESCE(pa.area_name, l.province) AS province,
                        r.status = 'returned' AS returned
                   FROM pet_reports r JOIN locations l ON l.location_id = r.location_id
              LEFT JOIN ph_cities pc ON pc.city_code = l.city_code
              LEFT JOIN ph_areas pa ON pa.area_code = pc.area_code
                  WHERE r.created_at >= :from AND r.created_at < :to AND r.publication_status = 'published') placed
          GROUP BY city, province ORDER BY filed DESC, city", $range);
    $shown = [];
    $other = ['city' => null, 'province' => null, 'filed' => 0, 'returned' => 0, 'places' => 0];
    foreach ($rows as $row) {
        if ((int) $row['filed'] >= ANALYTICS_MIN_CELL) {
            $shown[] = ['city' => $row['city'], 'province' => $row['province'],
                        'filed' => (int) $row['filed'], 'returned' => (int) $row['returned']];
        } else {
            $other['filed'] += (int) $row['filed'];
            $other['returned'] += (int) $row['returned'];
            $other['places']++;
        }
    }
    if ($other['places'] > 0) {
        $shown[] = $other;
    }

    return $shown;
}

/**
 * The same counts as analytics_places(), drawn on a map (1 Dec 2026): each
 * city's simplified boundary (migration 015) with its reports filed in the
 * range. The same privacy rule: a city with fewer than ANALYTICS_MIN_CELL
 * reports is not drawn, only counted in `not_shown`, with reports whose place
 * has no city code. Boundaries are public reference data, never a location.
 */
function analytics_places_map(array $range): array
{
    $rows = analytics_rows(
        "SELECT counted.city_code, pc.city_name, pa.area_name, counted.filed, counted.returned,
                ST_AsGeoJSON(b.boundary, 5) AS geometry
           FROM (SELECT l.city_code, COUNT(*) AS filed, SUM(r.status = 'returned') AS returned
                   FROM pet_reports r JOIN locations l ON l.location_id = r.location_id
                  WHERE r.created_at >= :from AND r.created_at < :to AND r.publication_status = 'published'
                    AND l.city_code IS NOT NULL
                  GROUP BY l.city_code) counted
           JOIN ph_cities pc ON pc.city_code = counted.city_code
           JOIN ph_areas pa ON pa.area_code = pc.area_code
      LEFT JOIN ph_city_boundaries b ON b.city_code = counted.city_code
          ORDER BY counted.filed DESC, pc.city_name", $range);
    $uncoded = (int) (analytics_rows(
        "SELECT COUNT(*) AS n FROM pet_reports r JOIN locations l ON l.location_id = r.location_id
          WHERE r.created_at >= :from AND r.created_at < :to AND r.publication_status = 'published' AND l.city_code IS NULL",
        $range)[0]['n'] ?? 0);

    $cities = [];
    $notShown = ['places' => 0, 'filed' => $uncoded];
    foreach ($rows as $row) {
        if ((int) $row['filed'] < ANALYTICS_MIN_CELL || $row['geometry'] === null) {
            $notShown['places']++;
            $notShown['filed'] += (int) $row['filed'];
            continue;
        }
        $cities[] = ['city_code' => $row['city_code'], 'city' => $row['city_name'], 'area' => $row['area_name'],
                     'filed' => (int) $row['filed'], 'returned' => (int) $row['returned'],
                     'geometry' => json_decode($row['geometry'], true)];
    }

    return ['cities' => $cities, 'not_shown' => $notShown, 'min_cell' => ANALYTICS_MIN_CELL];
}

function analytics_operations(array $range): array
{
    $pending = db()->query(
        "SELECT COUNT(*) AS n, MIN(r.created_at) AS oldest FROM pet_reports r WHERE r.publication_status = 'pending_review'"
    )->fetch();
    $revisions = db()->query(
        "SELECT COUNT(*) AS n, MIN(submitted_at) AS oldest FROM report_revisions WHERE status = 'pending'"
    )->fetch();
    $hoursSince = fn (?string $t) => $t === null ? null
        : round((time() - (new DateTimeImmutable($t, new DateTimeZone('UTC')))->getTimestamp()) / 3600, 1);
    // Hours from the submission a decision answered to the decision.
    $turnaround = array_map(fn ($r) => round((int) $r['seconds'] / 3600, 1), analytics_rows(
        "SELECT TIMESTAMPDIFF(SECOND,
                (SELECT MAX(p2.created_at) FROM publication_logs p2
                  WHERE p2.report_id = p.report_id AND p2.log_id < p.log_id AND p2.new_state = 'pending_review'),
                p.created_at) AS seconds
           FROM publication_logs p
          WHERE p.previous_state = 'pending_review' AND p.new_state IN ('published', 'rejected')
            AND p.created_at >= :from AND p.created_at < :to", $range));
    $decisions = analytics_rows(
        "SELECT p.new_state AS state, COUNT(*) AS n FROM publication_logs p
          WHERE p.previous_state = 'pending_review' AND p.new_state IN ('published', 'rejected')
            AND p.created_at >= :from AND p.created_at < :to GROUP BY p.new_state", $range);
    $revisionDecisions = analytics_rows(
        "SELECT status, COUNT(*) AS n FROM report_revisions
          WHERE status <> 'pending' AND reviewed_at >= :from AND reviewed_at < :to GROUP BY status", $range);
    $moderation = [
        'opened' => (int) analytics_value("SELECT COUNT(*) FROM moderation_cases WHERE created_at >= :from AND created_at < :to", $range),
        'resolved' => (int) analytics_value("SELECT COUNT(*) FROM moderation_cases WHERE resolved_at >= :from AND resolved_at < :to", $range),
        'open_now' => (int) db()->query("SELECT COUNT(*) FROM moderation_cases WHERE resolved_at IS NULL")->fetchColumn(),
    ];
    $pairings = db()->query("SELECT match_status AS status, COUNT(*) AS n FROM match_claims GROUP BY match_status ORDER BY match_status")->fetchAll();

    return [
        'metrics' => [
            'pending_review_now' => ['value' => (int) $pending['n'], 'oldest_hours' => $hoursSince($pending['oldest'])],
            'pending_revisions_now' => ['value' => (int) $revisions['n'], 'oldest_hours' => $hoursSince($revisions['oldest'])],
            'median_review_hours' => ['value' => analytics_median($turnaround), 'decisions' => count($turnaround)],
            'pairings_suggested' => analytics_compare("SELECT COUNT(*) FROM match_claims WHERE created_at >= :from AND created_at < :to", $range),
        ],
        'review_decisions' => array_map(fn ($r) => ['decision' => $r['state'], 'count' => (int) $r['n']], $decisions),
        'revision_decisions' => array_map(fn ($r) => ['decision' => $r['status'], 'count' => (int) $r['n']], $revisionDecisions),
        'moderation' => $moderation,
        'pairings_now' => array_map(fn ($r) => ['status' => $r['status'], 'count' => (int) $r['n']], $pairings),
        'definitions' => analytics_definitions(['pending_review_now', 'pending_revisions_now', 'median_review_hours',
            'pairings_suggested', 'moderation']),
    ];
}

function analytics_quality(array $range): array
{
    $row = analytics_rows(
        "SELECT COUNT(*) AS filed,
                SUM(NOT EXISTS (SELECT 1 FROM report_images i WHERE i.report_id = r.report_id)) AS no_photo,
                SUM(l.latitude IS NULL) AS no_pin,
                SUM(l.city_code IS NULL) AS no_coded_place,
                SUM(r.incident_time IS NULL) AS no_time,
                SUM(r.distinct_features IS NULL OR r.distinct_features = '') AS no_features,
                SUM(r.breed_id IS NULL) AS no_breed,
                SUM(CHAR_LENGTH(r.description) < 60) AS short_description
           FROM pet_reports r JOIN locations l ON l.location_id = r.location_id
          WHERE r.created_at >= :from AND r.created_at < :to AND r.publication_status <> 'removed'", $range)[0];
    $filed = (int) $row['filed'];
    $checks = [];
    foreach (['no_photo', 'no_pin', 'no_coded_place', 'no_time', 'no_features', 'no_breed', 'short_description'] as $key) {
        $checks[] = ['check' => $key, 'count' => (int) $row[$key], 'percent' => analytics_rate((int) $row[$key], $filed)];
    }
    $decided = (int) analytics_value("SELECT COUNT(*) FROM publication_logs p WHERE p.previous_state = 'pending_review'
        AND p.new_state IN ('published', 'rejected') AND p.created_at >= :from AND p.created_at < :to", $range);
    $rejected = (int) analytics_value("SELECT COUNT(*) FROM publication_logs p WHERE p.previous_state = 'pending_review'
        AND p.new_state = 'rejected' AND p.created_at >= :from AND p.created_at < :to", $range);
    $revised = (int) analytics_value("SELECT COUNT(DISTINCT report_id) FROM report_revisions
        WHERE submitted_at >= :from AND submitted_at < :to", $range);

    return [
        'metrics' => [
            'filed' => ['value' => $filed],
            'first_review_rejection_rate' => ['value' => analytics_rate($rejected, $decided), 'numerator' => $rejected, 'denominator' => $decided],
            'reports_revised' => ['value' => $revised],
        ],
        'checks' => $checks,
        'definitions' => analytics_definitions(['filed', 'quality_checks', 'first_review_rejection_rate', 'reports_revised']),
    ];
}

function analytics_security(array $range): array
{
    $events = analytics_rows(
        "SELECT action, outcome, COUNT(*) AS n FROM audit_logs
          WHERE created_at >= :from AND created_at < :to GROUP BY action, outcome ORDER BY n DESC, action", $range);
    $accounts = db()->query("SELECT role, account_status AS status, COUNT(*) AS n FROM users
                              GROUP BY role, account_status ORDER BY role, account_status")->fetchAll();
    // Windows over their limit right now (auth_rate_limits keeps current
    // windows only, so there is no history to trend).
    $limited = [];
    foreach (db()->query('SELECT action, attempt_count, window_started_at FROM auth_rate_limits')->fetchAll() as $row) {
        [$allowed, $window] = RATE_LIMITS[$row['action']] ?? [PHP_INT_MAX, 0];
        $live = (new DateTimeImmutable($row['window_started_at'], new DateTimeZone('UTC')))->getTimestamp() + $window > time();
        if ($live && (int) $row['attempt_count'] > $allowed) {
            $limited[$row['action']] = ($limited[$row['action']] ?? 0) + 1;
        }
    }
    ksort($limited);

    return [
        'metrics' => [
            'failed_sign_ins' => analytics_compare("SELECT COUNT(*) FROM audit_logs WHERE action = 'login_failed'
                AND created_at >= :from AND created_at < :to", $range),
            'accounts_locked' => analytics_compare("SELECT COUNT(*) FROM audit_logs WHERE action = 'account_locked'
                AND created_at >= :from AND created_at < :to", $range),
            'rate_limited_now' => ['value' => array_sum($limited)],
        ],
        'events' => array_map(fn ($r) => ['action' => $r['action'], 'outcome' => $r['outcome'], 'count' => (int) $r['n']], $events),
        'accounts' => array_map(fn ($r) => ['role' => $r['role'], 'status' => $r['status'], 'count' => (int) $r['n']], $accounts),
        'rate_limited_now' => array_map(fn ($a, $n) => ['action' => $a, 'subjects' => $n], array_keys($limited), $limited),
        'definitions' => analytics_definitions(['failed_sign_ins', 'accounts_locked', 'rate_limited_now', 'events']),
    ];
}

/** What each metric counts. Sent with the numbers and printed with them. */
function analytics_definitions(array $keys): array
{
    $all = [
        'filed_lost' => 'Lost reports filed in the range (pet_reports.created_at), whatever their state now.',
        'filed_found' => 'Found reports filed in the range (pet_reports.created_at), whatever their state now.',
        'filed' => 'Reports filed in the range (pet_reports.created_at) and not removed: the denominator of every '
            . 'missing-detail share. Unlike the overview, removed reports are left out.',
        'reunited' => 'Reports that reached Returned in the range (status_logs, new status returned; each report once).',
        'rejected' => 'Review decisions "not approved" made in the range (publication_logs).',
        'new_accounts' => 'Customer accounts created in the range (users.created_at, role user).',
        'published_now' => 'Reports published right now, whenever they were filed.',
        'pending_review_now' => 'Reports waiting for a Pet Coordinator right now; oldest_hours is the longest wait since filing.',
        'active_now' => 'Published reports right now that are Active or Possible Match.',
        'recovery_rate' => 'Of the lost reports filed in the range and published, the share that now show Returned. '
            . 'Numerator: those Returned. Denominator: lost, published, filed in the range (removed excluded). '
            . 'Recent reports have had less time to be resolved, so a short recent range reads low.',
        'median_days_to_return' => 'For reports that reached Returned in the range: the median days from filing to Returned.',
        'confirmed_matches' => 'Pairings a Pet Coordinator confirmed in the range (match_claims.updated_at, status confirmed).',
        'by_place' => 'Published reports filed in the range, by city. Cities with fewer than ' . ANALYTICS_MIN_CELL
            . ' reports are grouped as Other places so a count cannot point at one report.',
        'aging_open' => 'Published reports open right now (Active or Possible Match), by days since filing.',
        'pending_revisions_now' => 'Changes to published reports waiting for a Pet Coordinator right now.',
        'median_review_hours' => 'For first-review decisions (approve or not approve) made in the range: the median hours '
            . 'from the submission they answered to the decision.',
        'pairings_suggested' => 'Possible matches the matching rules suggested in the range (match_claims.created_at).',
        'moderation' => 'Flags raised and resolved in the range (moderation_cases), and those open now.',
        'quality_checks' => 'Of the reports filed in the range (removed excluded), how many lack each detail. These are '
            . 'gaps, not errors: a finder may have no photograph.',
        'first_review_rejection_rate' => 'Of the first-review decisions made in the range, the share "not approved".',
        'reports_revised' => 'Published reports whose owner submitted changes in the range (report_revisions).',
        'failed_sign_ins' => 'Failed sign-in attempts in the range (audit_logs, login_failed).',
        'accounts_locked' => 'Accounts locked after repeated failed sign-ins in the range (audit_logs).',
        'rate_limited_now' => 'Accounts or addresses over a rate limit right now, by action (counts only; no identities).',
        'events' => 'Security and administration events in the range, by action and outcome (audit_logs). Counts only.',
    ];

    return array_intersect_key($all, array_flip($keys));
}

// -----------------------------------------------------------------------------
// CSV export
// -----------------------------------------------------------------------------

/**
 * GET /api/analytics/export?section=…&range=… — the section's numbers as CSV,
 * from the same functions as the screen, so the two cannot disagree.
 */
function analytics_export(array $user): never
{
    $section = is_string($_GET['section'] ?? null) ? $_GET['section'] : '';
    if (!in_array($section, ANALYTICS_SECTIONS, true)) {
        json_error('Choose a report to export.', 422);
    }
    analytics_require_section($user, $section);
    $range = analytics_range();
    $data = analytics_section($section, $range);

    $rows = [['Paws&Found report', ucfirst($section)],
             ['Range', $range['from'] . ' to ' . $range['to'] . ' (Asia/Manila)'],
             ['Generated', gmdate('Y-m-d H:i') . ' UTC'], []];
    $rows[] = ['Metric', 'Value', 'Previous period', 'Numerator', 'Denominator'];
    foreach ($data['metrics'] as $key => $metric) {
        $rows[] = [$key, $metric['value'] ?? '', $metric['previous'] ?? '', $metric['numerator'] ?? '', $metric['denominator'] ?? ''];
    }
    foreach ($data as $key => $value) {
        if (in_array($key, ['section', 'range', 'generated_at', 'metrics', 'definitions'], true) || !is_array($value)) {
            continue;
        }
        $list = array_is_list($value) ? $value : [$value];
        if ($list === [] || !is_array($list[0])) {
            continue;
        }
        $rows[] = [];
        $rows[] = [$key];
        $rows[] = array_keys($list[0]);
        foreach ($list as $item) {
            $rows[] = array_values($item);
        }
    }
    $rows[] = [];
    $rows[] = ['Definitions'];
    foreach ($data['definitions'] as $key => $text) {
        $rows[] = [$key, $text];
    }

    $name = "pawsandfound-{$section}-{$range['from']}-to-{$range['to']}.csv";
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="' . $name . '"');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    // UTF-8 byte-order mark: Excel then reads "Parañaque" correctly.
    echo "\xEF\xBB\xBF" . csv_lines($rows);
    exit;
}

/** Rows as CSV text, every cell made safe to open in a spreadsheet. */
function csv_lines(array $rows): string
{
    $out = fopen('php://temp', 'r+');
    foreach ($rows as $row) {
        fputcsv($out, array_map('csv_cell', $row), ',', '"', '');
    }
    rewind($out);

    return (string) stream_get_contents($out);
}

/**
 * One cell, neutralised against formula injection: a value that a spreadsheet
 * would run as a formula (= + - @, or a tab or carriage return that some
 * programs strip before reading) is prefixed with an apostrophe, so it is
 * shown as text. Numbers stay numbers.
 */
function csv_cell(mixed $value): string
{
    if ($value === null) {
        return '';
    }
    if (is_int($value) || is_float($value)) {
        return (string) $value;
    }
    $text = (string) $value;
    if ($text !== '' && in_array($text[0], ['=', '+', '-', '@', "\t", "\r"], true)) {
        return "'" . $text;
    }

    return $text;
}
