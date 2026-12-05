<?php
/**
 * Report revisions (V2 Phase 1; migration 014).
 *
 * V1 published an owner's edit straight away. V2 does not: once a report is
 * published, a change to what it SAYS waits for a Pet Coordinator, and until
 * then the approved version is the only one anybody else sees, searches or
 * matches against.
 *
 *   published report
 *     -> the owner changes a fact           -> a pending revision (one per report)
 *     -> the owner removes their own exposure  -> applied at once, no review
 *     -> a Pet Coordinator approves          -> the revision becomes the report,
 *                                               its photographs become public,
 *                                               and matching runs again
 *     -> or rejects (with a reason), or the owner withdraws it
 *                                            -> the report is unchanged, and the
 *                                               revision's photographs are deleted
 *
 * WHICH CHANGES WAIT, AND WHICH DO NOT
 *   Applied at once (privacy-reducing, and nothing matching reads):
 *     allow_platform_contact on -> off, show_email on -> off,
 *     condition -> empty, removing a photograph, clearing a photo description,
 *     choosing which approved photograph is the main one.
 *   Wait for review (everything else that changes the report): species,
 *     breed, size, sex, colours, distinctive features, description, name,
 *     collar, condition text, date and time, place, pin, area description, new
 *     photographs, new photo descriptions — and turning a contact route ON,
 *     because that publishes more than the approved version did.
 *   A change that both reduces exposure and alters a matched fact (clearing
 *   distinctive features, say) is a fact change and waits: matching must never
 *   see a value nobody approved, and the approved version exposed it already.
 *
 * APPROVAL IS REFUSED WHILE
 *   a pairing involving the report is open (suggested, verification requested,
 *   under review) — its score and signals describe the approved version;
 *   the report is finished (returned, closed) or no longer published;
 *   the revision was written against an older approved version.
 */

declare(strict_types=1);

require_once __DIR__ . '/photos.php';

/** The match states in which a pairing is still open (api/matches.php). */
const OPEN_PAIRING_STATES = ['suggested', 'verification_requested', 'under_review'];

/** Fields a revision may carry, in the API's names, as the edit form sends them. */
const REVISION_FIELDS = [
    'pet_name', 'species', 'breed', 'size', 'sex', 'primary_color', 'secondary_color',
    'distinct_features', 'description', 'has_collar', 'condition',
    'incident_date', 'incident_time', 'location_label', 'area_code', 'city_code',
    'lat', 'lng', 'allow_platform_contact', 'show_email',
];

/** How each field reads in a sentence, for the coordinator's comparison. */
const REVISION_FIELD_LABELS = [
    'pet_name' => 'Pet name', 'species' => 'Kind of animal', 'breed' => 'Breed', 'size' => 'Size',
    'sex' => 'Sex', 'primary_color' => 'Main colour', 'secondary_color' => 'Other colour',
    'distinct_features' => 'Distinctive features', 'description' => 'Description',
    'has_collar' => 'Collar', 'condition' => 'Condition', 'incident_date' => 'Date',
    'incident_time' => 'Time', 'location_label' => 'Area description', 'area_code' => 'Province or area',
    'city_code' => 'City or municipality', 'lat' => 'Map pin', 'lng' => 'Map pin',
    'allow_platform_contact' => 'Messages through Paws&Found', 'show_email' => 'Email shown on the report',
    'photo_alt' => 'Photo descriptions',
];

/**
 * The report's approved values, in the API's field names, locked for the rest
 * of the transaction when $lock is true. Every write to a report's revisions
 * locks this row first, which is what keeps "one pending revision" true when
 * two requests arrive together.
 */
function report_approved_values(int $id, bool $lock = false): array
{
    $statement = db()->prepare(
        "SELECT r.report_id, r.user_id, r.report_type, r.status, r.publication_status, r.content_version,
                r.location_id,
                r.pet_name, c.category_code AS species, b.breed_name AS breed,
                r.pet_size AS size, r.pet_sex AS sex,
                r.primary_color, r.secondary_color, r.distinct_features, r.description,
                r.has_collar, r.pet_condition AS `condition`,
                r.incident_date, r.incident_time,
                l.label AS location_label, l.city, l.province,
                l.city_code, pc.area_code,
                l.latitude AS lat, l.longitude AS lng,
                r.allow_platform_contact, r.show_phone, r.show_email
           FROM pet_reports r
           JOIN pet_categories c ON c.category_id = r.category_id
           JOIN locations l      ON l.location_id = r.location_id
      LEFT JOIN ph_cities pc     ON pc.city_code  = l.city_code
      LEFT JOIN pet_breeds b     ON b.breed_id    = r.breed_id
          WHERE r.report_id = :id" . ($lock ? ' FOR UPDATE' : '')
    );
    $statement->execute([':id' => $id]);
    $row = $statement->fetch();
    if (!$row) {
        json_error('That report does not exist.', 404);
    }

    return $row;
}

/** The pending revision of a report, or null. */
function pending_revision(int $reportId): ?array
{
    $statement = db()->prepare(
        "SELECT * FROM report_revisions WHERE report_id = :id AND status = 'pending' ORDER BY revision_id DESC LIMIT 1"
    );
    $statement->execute([':id' => $reportId]);
    $row = $statement->fetch();

    return $row ?: null;
}

/** Same value, as a person would read it: null is not '', '07:30' is '07:30:00', 14.5 is '14.5000000'. */
function revision_same(string $field, mixed $a, mixed $b): bool
{
    if ($a === null || $a === '' || $b === null || $b === '') {
        return ($a === null || $a === '') && ($b === null || $b === '');
    }
    if ($field === 'incident_time') {
        $norm = fn ($t) => strlen((string) $t) === 5 ? $t . ':00' : (string) $t;
        return $norm($a) === $norm($b);
    }
    if ($field === 'lat' || $field === 'lng') {
        return round((float) $a, 7) === round((float) $b, 7);
    }
    if ($field === 'allow_platform_contact' || $field === 'show_email') {
        return (int) (bool) $a === (int) (bool) $b;
    }

    return (string) $a === (string) $b;
}

/**
 * The validated values ($v, from report_validated()) in the API's own names:
 * what a revision stores and what an approval feeds back in.
 */
function revision_values_from(array $v, array $merged): array
{
    return [
        'pet_name' => $v['pet_name'],
        'species' => strtolower(trim((string) ($merged['species'] ?? ''))),
        'breed' => $v['breed'],
        'size' => $v['pet_size'],
        'sex' => $v['pet_sex'],
        'primary_color' => $v['primary_color'],
        'secondary_color' => $v['secondary_color'],
        'distinct_features' => $v['distinct_features'],
        'description' => $v['description'],
        'has_collar' => $v['has_collar'],
        'condition' => $v['pet_condition'],
        'incident_date' => $v['incident_date'],
        'incident_time' => $v['incident_time'],
        'location_label' => $v['label'],
        'area_code' => blank_to_null($merged['area_code'] ?? null),
        'city_code' => $v['city_code'],
        'lat' => $v['latitude'],
        'lng' => $v['longitude'],
        'allow_platform_contact' => (bool) $v['allow_platform_contact'],
        'show_email' => (bool) $v['show_email'],
    ];
}

/**
 * Split what differs from the approved version into what applies now and what
 * waits for review. Returns [immediate => [field => value], proposal => [field => value]].
 */
function revision_split(array $approved, array $wanted): array
{
    $immediate = [];
    $proposal = [];
    foreach (REVISION_FIELDS as $field) {
        if (revision_same($field, $approved[$field] ?? null, $wanted[$field] ?? null)) {
            continue;
        }
        $reduces = match ($field) {
            // Turning a contact route OFF hides something; turning it on shows more.
            'allow_platform_contact', 'show_email' => !$wanted[$field],
            // Matching never reads the condition, so clearing it is pure privacy.
            'condition' => $wanted[$field] === null,
            default => false,
        };
        if ($reduces) {
            $immediate[$field] = $wanted[$field];
        } else {
            $proposal[$field] = $wanted[$field];
        }
    }
    // A place is the area and the city together; a pin is both coordinates.
    foreach ([['area_code', 'city_code'], ['lat', 'lng']] as $pair) {
        if (array_intersect($pair, array_keys($proposal)) !== []) {
            foreach ($pair as $field) {
                $proposal[$field] = $wanted[$field];
            }
        }
    }

    return ['immediate' => $immediate, 'proposal' => $proposal];
}

/**
 * Write validated values to the report and its location: only the columns
 * named in $sent, from the literal lists here, never from the request. Used
 * by a direct edit (a report not yet published) and by a revision's approval.
 * Runs inside the caller's transaction.
 */
function report_write_changes(int $id, int $locationId, array $v, array $sent): void
{
    $report = [];
    $location = [];
    $columns = [
        'pet_name' => 'pet_name', 'size' => 'pet_size', 'sex' => 'pet_sex',
        'primary_color' => 'primary_color', 'secondary_color' => 'secondary_color',
        'distinct_features' => 'distinct_features', 'description' => 'description',
        'has_collar' => 'has_collar', 'condition' => 'pet_condition',
        'incident_date' => 'incident_date', 'incident_time' => 'incident_time',
        'allow_platform_contact' => 'allow_platform_contact', 'show_email' => 'show_email',
    ];
    foreach ($columns as $key => $column) {
        if (in_array($key, $sent, true)) {
            $report[$column] = $v[$column];
        }
    }
    if (in_array('species', $sent, true) || in_array('breed', $sent, true)) {
        $report['category_id'] = $v['category_id'];
        $report['breed_id'] = breed_id_for($v['category_id'], $v['breed']);
    }
    foreach (['location_label' => 'label', 'lat' => 'latitude', 'lng' => 'longitude'] as $key => $column) {
        if (in_array($key, $sent, true)) {
            $location[$column] = $v[$column];
        }
    }
    // A new place is the code and both names, together.
    if (in_array('area_code', $sent, true) || in_array('city_code', $sent, true)) {
        foreach (['city_code', 'city', 'province'] as $column) {
            $location[$column] = $v[$column];
        }
    }

    foreach ([['pet_reports', $report, 'report_id', $id], ['locations', $location, 'location_id', $locationId]]
             as [$table, $values, $key, $keyValue]) {
        if ($values === []) {
            continue;
        }
        // Column names come from the literal lists above; only values are bound.
        $sets = implode(', ', array_map(fn ($column) => "`{$column}` = :{$column}", array_keys($values)));
        $params = [':row_key' => $keyValue];
        foreach ($values as $column => $value) {
            $params[":{$column}"] = $value;
        }
        db()->prepare("UPDATE {$table} SET {$sets} WHERE {$key} = :row_key")->execute($params);
    }
}

/**
 * An owner's edit to a PUBLISHED report (called by report_update()).
 *
 * The approved values, the pending revision's proposal and this request are
 * laid over each other and checked as a whole. What differs from the approved
 * version is then split: privacy reductions apply now; everything else becomes
 * (or replaces) the one pending revision. Changing a field back to its
 * approved value drops it from the proposal.
 *
 * `revision_edit_count`: the form sends the edit_count of the pending revision
 * it loaded (null when it loaded none). If that has changed since — another
 * tab saved, or a coordinator decided — the request is refused with 409
 * rather than overwriting what the owner has not seen. A request without the
 * field (an API client) is not checked.
 */
function report_update_published(int $id, array $user, array $body): never
{
    $pdo = db();
    $pdo->beginTransaction();
    try {
        $approved = report_approved_values($id, true);
        $pending = pending_revision($id);

        if (array_key_exists('revision_edit_count', $body) || array_key_exists('revision_id', $body)) {
            // Both the revision and its edit: edit_count starts again at 1 for
            // every new revision, so it alone could match a different one.
            // Each one compared when the request sends it.
            $stale = false;
            foreach (['revision_id' => 'revision_id', 'revision_edit_count' => 'edit_count'] as $sentKey => $column) {
                if (array_key_exists($sentKey, $body)) {
                    $expected = $body[$sentKey] === null ? null : (int) $body[$sentKey];
                    $stale = $stale || $expected !== ($pending === null ? null : (int) $pending[$column]);
                }
            }
            if ($stale) {
                $pdo->rollBack();
                json_error('This report changed in another window or was reviewed while you were editing. '
                    . 'Reload it to see the latest version before saving.', 409, ['code' => 'revision_changed']);
            }
        }

        $earlier = $pending === null ? [] : (json_decode((string) $pending['proposed_changes'], true) ?: []);
        $earlierFields = array_intersect_key($earlier, array_flip(REVISION_FIELDS));
        $sent = array_values(array_filter(REVISION_FIELDS, fn ($key) => array_key_exists($key, $body)));
        if ($sent === []) {
            $pdo->rollBack();
            json_error('Nothing to change.', 422);
        }

        // A finished case takes privacy changes only, refused before anything
        // is validated (V1 answered 409 here, and still does).
        $finished = in_array($approved['status'], ['returned', 'closed'], true);
        if ($finished && array_diff($sent, ['allow_platform_contact', 'show_email', 'condition']) !== []) {
            $pdo->rollBack();
            json_error('This report shows “' . REPORT_STATUS_WORDS[$approved['status']]
                . '”, and a finished report can no longer be changed. You can still hide your contact details.',
                409, ['status' => $approved['status'], 'code' => 'finished']);
        }

        $merged = array_merge($approved, $earlierFields);
        foreach ($sent as $key) {
            $merged[$key] = $body[$key];
        }
        // A breed belongs to a species: a new species without a breed has none.
        if (in_array('species', $sent, true) && !in_array('breed', $sent, true)
            && !revision_same('species', $approved['species'], $merged['species'])) {
            $merged['breed'] = null;
        }
        $checked = array_values(array_unique(array_merge(array_keys($earlierFields), $sent)));
        $v = report_validated($merged, (string) $approved['report_type'], $checked);
        $wanted = revision_values_from($v, $merged);
        ['immediate' => $immediate, 'proposal' => $proposal] = revision_split($approved, $wanted);

        // A finished report takes no new facts; privacy reductions still apply.
        // Only facts THIS request adds count: an older pending revision does
        // not stop the owner hiding their email.
        if ($proposal != $earlierFields && in_array($approved['status'], ['returned', 'closed'], true)) {
            $pdo->rollBack();
            json_error('This report shows “' . REPORT_STATUS_WORDS[$approved['status']]
                . '”, and a finished report can no longer be changed. You can still hide your contact details.',
                409, ['status' => $approved['status'], 'code' => 'finished']);
        }

        if ($immediate !== []) {
            report_write_changes($id, (int) $approved['location_id'], $v, array_keys($immediate));
        }

        // Keep the earlier proposal's photo descriptions; they are edited through /photos.
        if (isset($earlier['photo_alt'])) {
            $proposal['photo_alt'] = $earlier['photo_alt'];
        }
        $outcome = revision_save($id, $user, $approved, $pending, $proposal);

        $pdo->commit();
    } catch (Throwable $exception) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $exception;
    }

    if ($immediate !== []) {
        activity_log((int) $user['user_id'], 'report_edited', 'report', $id, 'privacy: ' . implode(', ', array_keys($immediate)));
    }
    if ($outcome !== null) {
        activity_log((int) $user['user_id'], 'revision_' . $outcome, 'report', $id);
    }
    // No matching here: nothing a match reads has changed. It runs on approval.

    report_detail($id);
}

/**
 * Create, replace or withdraw the pending revision so it holds $proposal (and
 * keeps its new photographs). Returns what happened: 'submitted', 'updated',
 * 'withdrawn', or null when nothing changed. Inside the caller's transaction,
 * with the report row locked.
 */
function revision_save(int $reportId, array $user, array $approved, ?array $pending, array $proposal): ?string
{
    $photos = 0;
    if ($pending !== null) {
        $count = db()->prepare('SELECT COUNT(*) FROM revision_images WHERE revision_id = :id');
        $count->execute([':id' => $pending['revision_id']]);
        $photos = (int) $count->fetchColumn();
    }
    $empty = $proposal === [] && $photos === 0;
    $json = json_encode($proposal === [] ? new stdClass() : $proposal, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);

    if ($pending === null) {
        if ($empty) {
            return null;
        }
        revision_open($reportId, $user, $approved, $json);

        return 'submitted';
    }

    if ($empty) {
        // A revision with no changes left has no photographs either ($empty).
        revision_close($pending, 'withdrawn', null, null);
        return 'withdrawn';
    }
    $before = json_decode((string) $pending['proposed_changes'], true) ?: [];
    if ($before == $proposal) {
        return null;
    }
    db()->prepare(
        "UPDATE report_revisions SET proposed_changes = :changes, edit_count = edit_count + 1
          WHERE revision_id = :id AND status = 'pending'"
    )->execute([':changes' => $json, ':id' => $pending['revision_id']]);

    return 'updated';
}

/** A new pending revision. Inside the caller's transaction, with the report row locked. */
function revision_open(int $reportId, array $user, array $approved, string $json): array
{
    $number = db()->prepare('SELECT COALESCE(MAX(revision_number), 0) + 1 FROM report_revisions WHERE report_id = :id');
    $number->execute([':id' => $reportId]);
    db()->prepare(
        'INSERT INTO report_revisions (report_id, revision_number, base_version, proposed_changes, submitted_by)
         VALUES (:report, :number, :base, :changes, :user)'
    )->execute([
        ':report' => $reportId,
        ':number' => (int) $number->fetchColumn(),
        ':base' => (int) $approved['content_version'],
        ':changes' => $json,
        ':user' => (int) $user['user_id'],
    ]);
    notify_report_owner((int) $approved['user_id'], $reportId, 'revision_submitted',
        'Your changes were sent for review',
        'The approved version stays public until a Pet Coordinator reviews your changes.');

    return pending_revision($reportId);
}

/**
 * Close a pending revision without applying it. Its photographs were never
 * approved and nothing will show them: their files are returned, for the
 * caller to delete AFTER the commit (revision_delete_files()), so a failed
 * commit never leaves a pending revision whose files are gone. The rows stay,
 * as the record that photographs were proposed.
 */
function revision_close(array $revision, string $status, ?array $reviewer, ?string $note): array
{
    $update = db()->prepare(
        "UPDATE report_revisions
            SET status = :status, reviewed_by = :reviewer,
                reviewed_at = " . ($reviewer === null ? 'NULL' : 'CURRENT_TIMESTAMP') . ", review_note = :note
          WHERE revision_id = :id AND status = 'pending'"
    );
    $update->execute([
        ':status' => $status,
        ':reviewer' => $reviewer === null ? null : (int) $reviewer['user_id'],
        ':note' => $note,
        ':id' => $revision['revision_id'],
    ]);
    if ($update->rowCount() !== 1) {
        throw new RuntimeException('revision changed underneath the request');
    }
    $files = db()->prepare('SELECT file_name FROM revision_images WHERE revision_id = :id');
    $files->execute([':id' => $revision['revision_id']]);

    return array_map('strval', $files->fetchAll(PDO::FETCH_COLUMN));
}

/** Delete a closed revision's photographs, once the closing is committed. */
function revision_delete_files(array $names): void
{
    foreach ($names as $name) {
        photo_delete($name);
    }
}

/**
 * PATCH /api/reports/{id}/revision  { action, revision_id, note }
 *
 *   approve   a Pet Coordinator (role staff), never on their own report
 *   reject    a Pet Coordinator, with a reason the owner is told
 *   withdraw  the owner
 *
 * Administrators may read a pending revision but not decide it: the review is
 * the Pet Coordinator's (Correction 6A), as for a report's first publication.
 */
function report_revision_action(int $id): never
{
    $user = require_login();
    $body = request_body();
    $action = require_one_of(trim((string) ($body['action'] ?? '')), ['approve', 'reject', 'withdraw'], 'action');
    if ($action === null) {
        json_error('Say what to do: approve, reject or withdraw.', 422);
    }
    $note = trim((string) ($body['note'] ?? ''));
    $note = $note === '' ? null : $note;
    if ($action === 'reject' && $note === null) {
        $message = 'Write why the changes are not approved. The reporter is told this.';
        json_error($message, 422, ['fields' => ['note' => $message]]);
    }
    if ($note !== null && mb_strlen($note) > 255) {
        json_error('Keep the note to 255 characters.', 422, ['fields' => ['note' => 'Keep the note to 255 characters.']]);
    }

    $report = find_report_or_404($id);
    $isOwner = (int) $report['user_id'] === (int) $user['user_id'];
    if (!$isOwner && !in_array($user['role'], ['staff', 'admin'], true)) {
        json_error('That report does not exist.', 404);
    }
    if ($action === 'withdraw' && !$isOwner) {
        json_error('Only the person who filed a report can withdraw its changes.', 403);
    }
    if ($action === 'withdraw') {
        rate_limit_or_fail('report_edit', 'user:' . $user['user_id']);
    }
    if ($action !== 'withdraw') {
        if ($user['role'] !== 'staff') {
            json_error($user['role'] === 'admin'
                ? 'Only a Pet Coordinator can approve or reject changes to a report. Administrators moderate published reports.'
                : 'Only a Pet Coordinator can review changes to a report.', 403);
        }
        if ($isOwner) {
            json_error('You cannot review changes to a report you filed yourself. Another Pet Coordinator has to.', 403);
        }
    }

    $pdo = db();
    $pdo->beginTransaction();
    $moved = [];
    $closedFiles = [];
    try {
        $approved = report_approved_values($id, true);
        $pending = pending_revision($id);
        $revisionId = isset($body['revision_id']) && ctype_digit((string) $body['revision_id']) ? (int) $body['revision_id'] : null;
        $editCount = isset($body['edit_count']) && ctype_digit((string) $body['edit_count']) ? (int) $body['edit_count'] : null;
        // A decision is about exactly what the coordinator read: this revision,
        // at this edit. The owner may have saved again, or added photographs,
        // while it was open on their screen (security review, Phase 1). The
        // owner's own withdrawal needs no such proof.
        if ($pending !== null && $action !== 'withdraw' && ($revisionId === null || $editCount === null)) {
            $pdo->rollBack();
            json_error('Say which revision you reviewed (revision_id and edit_count).', 422, ['code' => 'revision_unspecified']);
        }
        if ($pending === null
            || ($revisionId !== null && (int) $pending['revision_id'] !== $revisionId)
            || ($editCount !== null && (int) $pending['edit_count'] !== $editCount)) {
            $pdo->rollBack();
            json_error('These changes were changed, decided or replaced since you opened them. Reload to review the latest version.', 409,
                ['code' => 'revision_changed']);
        }

        if ($action === 'approve') {
            $moved = revision_approve($approved, $pending, $user, $note);
        } else {
            $closedFiles = revision_close($pending, $action === 'reject' ? 'rejected' : 'withdrawn',
                $action === 'reject' ? $user : null, $note);
            if ($action === 'reject') {
                notify_report_owner((int) $approved['user_id'], $id, 'revision_rejected',
                    'Your changes were not approved', $note);
            }
        }
        $pdo->commit();
    } catch (Throwable $exception) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        // An approval that failed after moving photographs puts them back.
        foreach ($moved as $name) {
            photo_move($name, false);
        }
        throw $exception;
    }
    revision_delete_files($closedFiles);

    if ($action !== 'withdraw') {
        audit_log('report_revision_reviewed', (int) $user['user_id'], $user['email'], 'report', $id, 'success',
            $action . ' revision ' . $pending['revision_number']);
    }
    activity_log((int) $user['user_id'],
        ['approve' => 'revision_approved', 'reject' => 'revision_rejected', 'withdraw' => 'revision_withdrawn'][$action],
        'report', $id);

    // The report now reads differently: compare it again, after the commit and
    // in its own try, as on publication. Pairings already decided stay decided.
    if ($action === 'approve') {
        try {
            require_once __DIR__ . '/matching.php';
            generate_matches_for_report($id);
        } catch (Throwable $exception) {
            error_log('[pawsandfound] matching failed for report ' . $id . ' after a revision: ' . $exception->getMessage());
        }
    }

    report_detail($id);
}

/**
 * Apply a pending revision to the report. Inside the caller's transaction,
 * with the report row locked. Returns the photographs moved into public
 * storage, so a failure can move them back.
 */
function revision_approve(array $approved, array $revision, array $reviewer, ?string $note): array
{
    $id = (int) $approved['report_id'];
    $refuse = function (string $message, string $code): never {
        db()->rollBack();
        json_error($message, 409, ['code' => $code]);
    };

    if ($approved['publication_status'] !== 'published') {
        $refuse('This report is no longer published, so its changes cannot be approved.', 'not_published');
    }
    if (in_array($approved['status'], ['returned', 'closed'], true)) {
        $refuse('This report is finished, so its changes cannot be approved. Reject them instead.', 'finished');
    }
    if ((int) $revision['base_version'] !== (int) $approved['content_version']) {
        $refuse('These changes were written against an older version of the report. Reject them; the reporter can edit again.', 'stale');
    }

    // An open pairing's score and signals describe the approved version.
    // Locking its rows also holds back an insert into the same index range
    // until the approval commits; a comparison that read the old version
    // before that is discarded at insert time by matching_store(), which
    // checks content_version.
    $open = db()->prepare(
        "SELECT match_id FROM match_claims
          WHERE (lost_report_id = :a OR found_report_id = :b)
            AND match_status IN ('suggested', 'verification_requested', 'under_review')
          FOR UPDATE"
    );
    $open->execute([':a' => $id, ':b' => $id]);
    if ($open->fetchAll() !== []) {
        $refuse('This report has an open possible match. Resolve the match first: its comparison describes '
            . 'the approved version, and approving these changes would make it wrong.', 'match_open');
    }

    $proposal = json_decode((string) $revision['proposed_changes'], true) ?: [];
    $fields = array_intersect_key($proposal, array_flip(REVISION_FIELDS));
    if ($fields !== []) {
        $merged = array_merge($approved, $fields);
        $v = report_validated($merged, (string) $approved['report_type'], array_keys($fields));
        report_write_changes($id, (int) $approved['location_id'], $v, array_keys($fields));
    }

    // New descriptions for photographs that are still on the report.
    $describe = db()->prepare('UPDATE report_images SET alt_text = :alt WHERE report_id = :report AND image_id = :image');
    foreach ((array) ($proposal['photo_alt'] ?? []) as $imageId => $text) {
        $describe->execute([':alt' => $text, ':report' => $id, ':image' => (int) $imageId]);
    }

    // New photographs: rows on the report, files into public storage.
    $images = db()->prepare(
        'SELECT revision_image_id, file_name, alt_text, pet_box FROM revision_images WHERE revision_id = :id ORDER BY revision_image_id'
    );
    $images->execute([':id' => $revision['revision_id']]);
    $hasPrimary = db()->prepare('SELECT COUNT(*) FROM report_images WHERE report_id = :id AND is_primary_photo = 1');
    $hasPrimary->execute([':id' => $id]);
    $needsPrimary = (int) $hasPrimary->fetchColumn() === 0;
    $insert = db()->prepare(
        'INSERT INTO report_images (report_id, image_path, alt_text, pet_box, is_primary_photo, is_public)
         VALUES (:report, :path, :alt, :box, :primary, 1)'
    );
    $moved = [];
    foreach ($images->fetchAll() as $index => $image) {
        $insert->execute([':report' => $id, ':path' => $image['file_name'], ':alt' => $image['alt_text'], ':box' => $image['pet_box'],
            ':primary' => $needsPrimary && $index === 0 ? 1 : 0]);
        if (!photo_move((string) $image['file_name'], true)) {
            foreach ($moved as $name) {
                photo_move($name, false);
            }
            throw new RuntimeException('could not move an approved photograph into public storage');
        }
        $moved[] = (string) $image['file_name'];
    }

    db()->prepare('UPDATE pet_reports SET content_version = content_version + 1 WHERE report_id = :id')
        ->execute([':id' => $id]);
    $update = db()->prepare(
        "UPDATE report_revisions SET status = 'approved', reviewed_by = :reviewer, reviewed_at = CURRENT_TIMESTAMP,
                review_note = :note
          WHERE revision_id = :id AND status = 'pending'"
    );
    $update->execute([':reviewer' => (int) $reviewer['user_id'], ':note' => $note, ':id' => $revision['revision_id']]);
    if ($update->rowCount() !== 1) {
        throw new RuntimeException('revision changed underneath the request');
    }

    notify_report_owner((int) $approved['user_id'], $id, 'revision_approved', 'Your changes are published',
        'A Pet Coordinator approved your changes. The report now shows them and is being compared again.');

    return $moved;
}

/**
 * New photographs for a PUBLISHED report: they join the pending revision
 * (opening one if there is none) and are stored privately until it is
 * approved. Called by report_add_photos() with files already sanitized.
 *
 * @param list<array{bytes: string, alt: ?string}> $photos
 */
function revision_add_photos(int $id, array $user, array $photos): never
{
    $pdo = db();
    $pdo->beginTransaction();
    $written = [];
    try {
        $approved = report_approved_values($id, true);
        if (in_array($approved['status'], ['returned', 'closed'], true)) {
            $pdo->rollBack();
            json_error('A finished report can no longer take new photographs.', 409, ['code' => 'finished']);
        }
        $pending = pending_revision($id);

        $count = db()->prepare(
            'SELECT (SELECT COUNT(*) FROM report_images WHERE report_id = :a)
                  + (SELECT COUNT(*) FROM revision_images ri JOIN report_revisions rr ON rr.revision_id = ri.revision_id
                      WHERE rr.report_id = :b AND rr.status = \'pending\')'
        );
        $count->execute([':a' => $id, ':b' => $id]);
        if ((int) $count->fetchColumn() + count($photos) > PHOTO_MAX_PER_REPORT) {
            $pdo->rollBack();
            json_error('A report can have at most ' . PHOTO_MAX_PER_REPORT . ' photographs, counting those waiting for review.', 422);
        }

        if ($pending === null) {
            $pending = revision_open($id, $user, $approved, '{}');
            $opened = true;
        } else {
            db()->prepare("UPDATE report_revisions SET edit_count = edit_count + 1 WHERE revision_id = :id AND status = 'pending'")
                ->execute([':id' => $pending['revision_id']]);
        }

        $insert = db()->prepare('INSERT INTO revision_images (revision_id, file_name, alt_text, pet_box) VALUES (:revision, :name, :alt, :box)');
        foreach ($photos as $photo) {
            $name = photo_store($photo['bytes'], false);
            if ($name === null) {
                throw new RuntimeException('could not store a photograph privately');
            }
            $written[] = $name;
            $insert->execute([':revision' => $pending['revision_id'], ':name' => $name, ':alt' => $photo['alt'], ':box' => $photo['pet_box'] ?? null]);
        }
        $pdo->commit();
    } catch (Throwable $exception) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        foreach ($written as $name) {
            photo_delete($name);
        }
        throw $exception;
    }

    activity_log((int) $user['user_id'], isset($opened) ? 'revision_submitted' : 'revision_updated', 'report', $id,
        count($written) . ' photo(s) for review');

    json_response(['data' => report_photo_list($id), 'pending_photos' => revision_photo_list($id, (int) $pending['revision_id'])], 201);
}

/** The pending revision's photographs, with the authorised address they are served from. */
function revision_photo_list(int $reportId, int $revisionId): array
{
    $rows = db()->prepare('SELECT revision_image_id, alt_text FROM revision_images WHERE revision_id = :id ORDER BY revision_image_id');
    $rows->execute([':id' => $revisionId]);

    return array_map(fn ($r) => [
        'revision_image_id' => (int) $r['revision_image_id'],
        'url' => "reports/{$reportId}/photo-file?new=" . (int) $r['revision_image_id'],
        'alt' => $r['alt_text'],
    ], $rows->fetchAll());
}

/**
 * GET /api/reports/{id}/photo-file?image=N   a private photograph of the report
 * GET /api/reports/{id}/photo-file?new=N     a photograph in its pending revision
 *
 * The only way a private photograph leaves the server. Whoever asks must be
 * the reporter, a Pet Coordinator or an administrator; anybody else is told
 * it does not exist, exactly as for a report they may not see. A public
 * photograph is not served here: it has a public address.
 */
function report_photo_file(int $id): never
{
    $user = current_user();
    $report = find_report_or_404($id);
    $allowed = $user !== null && ((int) $report['user_id'] === (int) $user['user_id']
        || in_array($user['role'], ['staff', 'admin'], true));
    if (!$allowed) {
        json_error('That photograph does not exist.', 404);
    }

    $image = $_GET['image'] ?? null;
    $new = $_GET['new'] ?? null;
    if (is_string($image) && ctype_digit($image)) {
        $row = db()->prepare('SELECT image_path FROM report_images WHERE report_id = :report AND image_id = :image AND is_public = 0');
        $row->execute([':report' => $id, ':image' => (int) $image]);
    } elseif (is_string($new) && ctype_digit($new)) {
        // A revision's photographs, while it is pending. Once it is decided
        // they are public (approved) or deleted (rejected, withdrawn).
        $row = db()->prepare(
            "SELECT ri.file_name FROM revision_images ri JOIN report_revisions rr ON rr.revision_id = ri.revision_id
              WHERE rr.report_id = :report AND ri.revision_image_id = :image AND rr.status = 'pending'"
        );
        $row->execute([':report' => $id, ':image' => (int) $new]);
    } else {
        json_error('That photograph does not exist.', 404);
    }

    $name = $row->fetchColumn();
    $path = is_string($name) ? photo_path($name, false) : null;
    if ($path === null || !is_file($path)) {
        json_error('That photograph does not exist.', 404);
    }

    $type = ['jpg' => 'image/jpeg', 'png' => 'image/png', 'webp' => 'image/webp'][pathinfo($path, PATHINFO_EXTENSION)];
    header('Content-Type: ' . $type);
    header('Content-Length: ' . filesize($path));
    header('Cache-Control: private, no-store');
    header('X-Content-Type-Options: nosniff');
    header("Content-Security-Policy: default-src 'none'");
    readfile($path);
    exit;
}

/**
 * The revision block of a report's detail, for the reporter and for
 * coordinators and administrators. Nobody else learns that a revision exists.
 */
function revision_detail(int $reportId, array $approved, bool $mayReview): array
{
    $out = ['pending_revision' => null, 'revisions' => []];

    $history = db()->prepare(
        'SELECT r.revision_id, r.revision_number, r.status, r.submitted_at, r.reviewed_at, r.review_note,
                u.full_name AS reviewer_name, u.role AS reviewer_role
           FROM report_revisions r
      LEFT JOIN users u ON u.user_id = r.reviewed_by
          WHERE r.report_id = :id
          ORDER BY r.revision_number ASC'
    );
    $history->execute([':id' => $reportId]);
    foreach ($history->fetchAll() as $row) {
        $out['revisions'][] = [
            'revision_id' => (int) $row['revision_id'],
            'revision_number' => (int) $row['revision_number'],
            'status' => $row['status'],
            'submitted_at' => $row['submitted_at'],
            'reviewed_at' => $row['reviewed_at'],
            'note' => $row['review_note'],
            // The reporter sees a role, a coordinator sees who.
            'reviewer' => $row['reviewer_name'] === null ? null
                : ($mayReview ? $row['reviewer_name'] : 'Pet Coordinator'),
        ];
    }

    $pending = pending_revision($reportId);
    if ($pending === null) {
        return $out;
    }
    $proposal = json_decode((string) $pending['proposed_changes'], true) ?: [];
    // A place is chosen by code; a person reads its name.
    $named = function (string $field, mixed $value): mixed {
        if ($value === null || !in_array($field, ['area_code', 'city_code'], true)) {
            return $value;
        }
        $lookup = db()->prepare($field === 'city_code'
            ? 'SELECT city_name FROM ph_cities WHERE city_code = :code'
            : 'SELECT area_name FROM ph_areas WHERE area_code = :code');
        $lookup->execute([':code' => $value]);
        $name = $lookup->fetchColumn();

        return $name === false ? $value : $name;
    };
    $changes = [];
    foreach (array_intersect_key($proposal, array_flip(REVISION_FIELDS)) as $field => $value) {
        $changes[] = [
            'field' => $field,
            'label' => REVISION_FIELD_LABELS[$field] ?? $field,
            'approved' => $named($field, $approved[$field] ?? null),
            'proposed' => $named($field, $value),
        ];
    }
    foreach ((array) ($proposal['photo_alt'] ?? []) as $imageId => $text) {
        $changes[] = ['field' => 'photo_alt', 'image_id' => (int) $imageId, 'label' => REVISION_FIELD_LABELS['photo_alt'],
            'approved' => null, 'proposed' => $text];
    }

    $open = db()->prepare(
        "SELECT COUNT(*) FROM match_claims WHERE (lost_report_id = :a OR found_report_id = :b)
            AND match_status IN ('suggested', 'verification_requested', 'under_review')"
    );
    $open->execute([':a' => $reportId, ':b' => $reportId]);

    $out['pending_revision'] = [
        'revision_id' => (int) $pending['revision_id'],
        'revision_number' => (int) $pending['revision_number'],
        'edit_count' => (int) $pending['edit_count'],
        'submitted_at' => $pending['submitted_at'],
        'updated_at' => $pending['updated_at'],
        'proposed_changes' => array_intersect_key($proposal, array_flip(REVISION_FIELDS)),
        'changes' => $changes,
        'new_photos' => revision_photo_list($reportId, (int) $pending['revision_id']),
        // Why a coordinator cannot approve it yet, if there is a reason.
        'blocked_by' => (int) $open->fetchColumn() > 0 ? 'match_open'
            : (in_array($approved['status'], ['returned', 'closed'], true) ? 'finished'
            : ((int) $pending['base_version'] !== (int) $approved['content_version'] ? 'stale' : null)),
    ];

    return $out;
}

/**
 * GET /api/reports/revisions — the Pet Coordinators' queue of pending
 * revisions, oldest first. Coordinators and administrators (who may read
 * but not decide).
 */
function revisions_queue(): never
{
    require_role('staff', 'admin');

    $rows = db()->query(
        "SELECT rr.revision_id, rr.revision_number, rr.report_id, rr.submitted_at, rr.updated_at, rr.proposed_changes,
                r.report_type, r.pet_name, r.status, r.user_id AS reporter_id, c.category_code AS species,
                (SELECT COUNT(*) FROM revision_images ri WHERE ri.revision_id = rr.revision_id) AS new_photos,
                (SELECT COUNT(*) FROM match_claims m
                  WHERE (m.lost_report_id = r.report_id OR m.found_report_id = r.report_id)
                    AND m.match_status IN ('suggested', 'verification_requested', 'under_review')) AS open_pairings
           FROM report_revisions rr
           JOIN pet_reports r    ON r.report_id = rr.report_id
           JOIN pet_categories c ON c.category_id = r.category_id
          WHERE rr.status = 'pending'
          ORDER BY rr.submitted_at ASC, rr.revision_id ASC"
    )->fetchAll();

    json_response(['data' => array_map(function (array $row): array {
        $proposal = json_decode((string) $row['proposed_changes'], true) ?: [];
        $fields = array_keys(array_intersect_key($proposal, array_flip(REVISION_FIELDS)));
        if (isset($proposal['photo_alt'])) {
            $fields[] = 'photo_alt';
        }
        return [
            'revision_id' => (int) $row['revision_id'],
            'revision_number' => (int) $row['revision_number'],
            'report_id' => (int) $row['report_id'],
            'report_type' => $row['report_type'],
            'pet_name' => $row['pet_name'],
            'species' => $row['species'],
            'status' => $row['status'],
            'reporter_id' => (int) $row['reporter_id'],
            'submitted_at' => $row['submitted_at'],
            'updated_at' => $row['updated_at'],
            // Field keys; the interface words them in the language showing.
            'changed_fields' => array_values(array_unique($fields)),
            'new_photos' => (int) $row['new_photos'],
            'open_pairings' => (int) $row['open_pairings'],
        ];
    }, $rows)]);
}
