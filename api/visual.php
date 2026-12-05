<?php
/**
 * Visual matching, duplicate photographs and photo quality (V2 Phase 3C, 3F).
 *
 *   published report
 *     -> V1-style gates: open, published, opposite type, same species,
 *        within VISUAL_MAX_DAY_GAP days and VISUAL_MAX_KM (or the same
 *        province/area when a pin is missing)
 *     -> a few candidates
 *     -> cosine similarity of their photographs' vectors, in PHP (D8)
 *     -> the top VISUAL_TOP, with the V1 score beside it, never merged
 *     -> a person compares them side by side and decides
 *
 * Two kinds of vector, never compared with each other:
 *   VISUAL_LOCAL_MODEL  colour-and-layout descriptor computed here from the
 *                       pixels. Not AI. Always available; what test mode uses.
 *   AI_EMBED_MODEL      Voyage multimodal embedding (live mode only).
 * A pair is scored with the AI vector when both photos have one, else with
 * the local one, and the answer says which.
 *
 * Similarity is not identity: "Visual similarity 86%" means the photographs
 * look alike, not that it is the same animal. The page says so.
 *
 * Duplicate photographs: an exact copy (SHA-256 of the stored bytes) or a
 * near copy (64-bit difference hash within VISUAL_DUPLICATE_BITS) is a
 * warning for a person to look at, never a match and never a rejection.
 */

declare(strict_types=1);

require_once __DIR__ . '/ai.php';
require_once __DIR__ . '/photos.php';
require_once __DIR__ . '/matching.php';

const VISUAL_LOCAL_MODEL = 'local-colour-layout-v1';
const VISUAL_MAX_DAY_GAP = 30;
const VISUAL_MAX_KM = 25;
const VISUAL_TOP = 5;
const VISUAL_DUPLICATE_BITS = 6;     // of 64; tuned on nothing yet: a warning threshold only
const VISUAL_INDEX_BATCH = 40;        // images fingerprinted per request at most
const VISUAL_HINT_AI = 85;            // review hint: AI embedding similarity, %
const VISUAL_HINT_LOCAL = 95;         // review hint: colour-and-layout similarity, %
// The AI bar is learned from coordinators' decisions once there are enough
// (visual_hint_bar, 5 Dec 2026): the lowest bar in this range at which at
// least VISUAL_HINT_PRECISION of past pairs were confirmed.
const VISUAL_HINT_MIN_EACH = 5;       // confirmed and rejected pairs needed, each
const VISUAL_HINT_PRECISION = 0.8;    // 4 in 5 hinted pairs confirmed
const VISUAL_HINT_LOWEST = 70;
const VISUAL_HINT_HIGHEST = 95;
/** Seeded demonstration photographs ship with the frontend, not in uploads. */
const VISUAL_SEED_NAME = '/^pet-\d{3}-[a-z0-9-]+\.(jpg|jpeg|png|webp)$/';

// ------------------------------------------------------------ fingerprints

/** The bytes of a stored report photograph, or null. */
function visual_image_bytes(string $name, bool $public): ?string
{
    $path = photo_path($name, $public);
    if ($path === null && preg_match(VISUAL_SEED_NAME, $name) === 1) {
        $path = dirname(__DIR__) . '/src/assets/' . $name;
    }
    if ($path === null || !is_file($path)) {
        return null;
    }
    $bytes = @file_get_contents($path);
    return is_string($bytes) && $bytes !== '' ? $bytes : null;
}

/** A GD image from bytes, or null. */
function visual_gd(string $bytes): ?GdImage
{
    $image = @imagecreatefromstring($bytes);
    return $image instanceof GdImage ? $image : null;
}

/** 64-bit difference hash as 16 hex characters: 9x8 greyscale, each pixel brighter than its right neighbour. */
function visual_dhash(GdImage $image): string
{
    $small = imagecreatetruecolor(9, 8);
    imagecopyresampled($small, $image, 0, 0, 0, 0, 9, 8, imagesx($image), imagesy($image));
    $bits = '';
    for ($y = 0; $y < 8; $y++) {
        $previous = null;
        for ($x = 0; $x < 9; $x++) {
            $rgb = imagecolorat($small, $x, $y);
            $grey = 0.299 * (($rgb >> 16) & 255) + 0.587 * (($rgb >> 8) & 255) + 0.114 * ($rgb & 255);
            if ($previous !== null) {
                $bits .= $previous > $grey ? '1' : '0';
            }
            $previous = $grey;
        }
    }
    imagedestroy($small);
    $hex = '';
    foreach (str_split($bits, 4) as $nibble) {
        $hex .= dechex(bindec($nibble));
    }
    return $hex;
}

function visual_hamming(string $a, string $b): int
{
    $distance = 0;
    for ($i = 0; $i < 16; $i++) {
        $distance += substr_count(decbin(hexdec($a[$i]) ^ hexdec($b[$i])), '1');
    }
    return $distance;
}

/**
 * The local descriptor: an 18-bin hue histogram weighted by saturation and
 * brightness, 6-bin brightness and saturation histograms, and the average
 * colour of a 4x4 grid. Each part normalised, then the whole. Not AI: it
 * says "these photos have similar colours in similar places".
 */
function visual_local_vector(GdImage $image): array
{
    $side = 32;
    $small = imagecreatetruecolor($side, $side);
    imagecopyresampled($small, $image, 0, 0, 0, 0, $side, $side, imagesx($image), imagesy($image));
    $hue = array_fill(0, 18, 0.0);
    $sat = array_fill(0, 6, 0.0);
    $val = array_fill(0, 6, 0.0);
    $grid = array_fill(0, 48, 0.0);
    for ($y = 0; $y < $side; $y++) {
        for ($x = 0; $x < $side; $x++) {
            $rgb = imagecolorat($small, $x, $y);
            [$r, $g, $b] = [(($rgb >> 16) & 255) / 255, (($rgb >> 8) & 255) / 255, ($rgb & 255) / 255];
            $max = max($r, $g, $b);
            $min = min($r, $g, $b);
            $delta = $max - $min;
            $s = $max > 0 ? $delta / $max : 0.0;
            $h = 0.0;
            if ($delta > 0) {
                $h = match (true) {
                    $max === $r => fmod(($g - $b) / $delta, 6),
                    $max === $g => ($b - $r) / $delta + 2,
                    default => ($r - $g) / $delta + 4,
                };
                $h = fmod($h * 60 + 360, 360);
            }
            $hue[min(17, (int) ($h / 20))] += $s * $max;
            $sat[min(5, (int) ($s * 6))] += 1;
            $val[min(5, (int) ($max * 6))] += 1;
            $cell = (intdiv($y, 8) * 4 + intdiv($x, 8)) * 3;
            $grid[$cell] += $r; $grid[$cell + 1] += $g; $grid[$cell + 2] += $b;
        }
    }
    imagedestroy($small);

    return ai_normalise(array_merge(ai_normalise($hue), ai_normalise($sat), ai_normalise($val), ai_normalise($grid)));
}

/**
 * Fill in what is missing for these images: fingerprints, the local vector,
 * and (live mode) the AI embedding, in one provider call for the batch.
 * Unchanged images are never redone: the stored source hash must match.
 */
function visual_index(array $imageIds, ?int $userId = null): void
{
    $imageIds = array_slice(array_values(array_unique(array_map('intval', $imageIds))), 0, VISUAL_INDEX_BATCH);
    if ($imageIds === []) {
        return;
    }
    $in = implode(',', $imageIds);   // integers only
    $rows = db()->query(
        "SELECT i.image_id, i.image_path, i.is_public, i.content_sha256, i.phash, i.pet_box,
                (SELECT e.source_sha256 FROM image_embeddings e WHERE e.image_id = i.image_id AND e.model = '" . VISUAL_LOCAL_MODEL . "') AS local_sha,
                (SELECT e.source_sha256 FROM image_embeddings e WHERE e.image_id = i.image_id AND e.model = " . db()->quote(AI_EMBED_MODEL) . ") AS ai_sha
           FROM report_images i WHERE i.image_id IN ({$in})"
    )->fetchAll();

    $wantAi = [];
    foreach ($rows as $row) {
        $needsLocal = $row['local_sha'] === null || $row['local_sha'] !== $row['content_sha256'];
        // AI embeddings for public photographs only: a private one is never sent
        // to the provider; its local fingerprint is enough (review L-1).
        $mayEmbed = AI_MODE === 'live' && (bool) $row['is_public'];
        $needsAi = $mayEmbed && ($row['ai_sha'] === null || $row['ai_sha'] !== $row['content_sha256']);
        if ($row['content_sha256'] !== null && !$needsLocal && !$needsAi) {
            continue;
        }
        $bytes = visual_image_bytes($row['image_path'], (bool) $row['is_public']);
        $image = $bytes === null ? null : visual_gd($bytes);
        if ($image === null) {
            continue;
        }
        $sha = hash('sha256', $bytes);
        if ($sha !== $row['content_sha256'] || $row['phash'] === null) {
            db()->prepare('UPDATE report_images SET content_sha256 = :s, phash = :p WHERE image_id = :id')
                ->execute([':s' => $sha, ':p' => visual_dhash($image), ':id' => $row['image_id']]);
            $needsLocal = true;
            $needsAi = $mayEmbed;
        }
        // Compared on the animal, not the room, when the detector boxed it
        // (migration 020); the fingerprints above stay on the whole file.
        $box = $row['pet_box'] === null ? null : array_combine(['x', 'y', 'width', 'height'], explode(',', $row['pet_box']));
        $subject = visual_crop($image, $box) ?? $image;
        if ($needsLocal || $row['local_sha'] !== $sha) {
            visual_store_vector((int) $row['image_id'], VISUAL_LOCAL_MODEL, $sha, visual_local_vector($subject));
        }
        if ($needsAi) {
            $wantAi[] = [(int) $row['image_id'], $sha, visual_webp($subject)];
        }
        if ($subject !== $image) {
            imagedestroy($subject);
        }
        imagedestroy($image);
    }
    if ($wantAi !== []) {
        $vectors = ai_voyage_embed(array_column($wantAi, 2), $userId);
        foreach ($wantAi as $i => [$imageId, $sha]) {
            if (isset($vectors[$i])) {
                visual_store_vector($imageId, AI_EMBED_MODEL, $sha, $vectors[$i]);
            }
        }
    }
}

/**
 * The part of the photo the pet detector boxed, with a margin of a tenth of
 * the box on each side, so the comparison sees the animal rather than the
 * room it stands in. $box is {x, y, width, height} as fractions (0..1) of the
 * photo; a missing or implausible box (under 5% of either side) gives null,
 * and the caller keeps the whole photo.
 */
function visual_crop(GdImage $image, ?array $box): ?GdImage
{
    $f = fn ($k) => is_numeric($box[$k] ?? null) ? (float) $box[$k] : null;
    [$x, $y, $bw, $bh] = [$f('x'), $f('y'), $f('width'), $f('height')];
    if ($x === null || $y === null || $bw === null || $bh === null || $bw < 0.05 || $bh < 0.05) {
        return null;
    }
    [$w, $h] = [imagesx($image), imagesy($image)];
    $left = max(0.0, $x - $bw * 0.1);
    $top = max(0.0, $y - $bh * 0.1);
    $right = min(1.0, $x + $bw * 1.1);
    $bottom = min(1.0, $y + $bh * 1.1);
    if ($right - $left < 0.05 || $bottom - $top < 0.05) {
        return null;
    }
    $crop = imagecrop($image, ['x' => (int) round($left * $w), 'y' => (int) round($top * $h),
        'width' => max(1, (int) round(($right - $left) * $w)), 'height' => max(1, (int) round(($bottom - $top) * $h))]);
    return $crop instanceof GdImage ? $crop : null;
}

/** A small WebP (at most 768 px on a side) for the embedding call. */
function visual_webp(GdImage $image): string
{
    [$w, $h] = [imagesx($image), imagesy($image)];
    $scale = min(1, 768 / max($w, $h));
    $copy = imagescale($image, max(1, (int) round($w * $scale)), max(1, (int) round($h * $scale)));
    ob_start();
    imagewebp($copy, null, 80);
    imagedestroy($copy);
    return (string) ob_get_clean();
}

function visual_store_vector(int $imageId, string $model, string $sha, array $vector): void
{
    db()->prepare(
        'INSERT INTO image_embeddings (image_id, model, dimensions, source_sha256, vector)
         VALUES (:i, :m, :d, :s, :v)
         ON DUPLICATE KEY UPDATE dimensions = VALUES(dimensions), source_sha256 = VALUES(source_sha256),
                                 vector = VALUES(vector), created_at = CURRENT_TIMESTAMP'
    )->execute([':i' => $imageId, ':m' => $model, ':d' => count($vector), ':s' => $sha, ':v' => ai_pack_vector($vector)]);
}

/** image_id => [model => vector] for these images. */
function visual_vectors(array $imageIds): array
{
    if ($imageIds === []) {
        return [];
    }
    $in = implode(',', array_map('intval', $imageIds));
    $out = [];
    foreach (db()->query("SELECT image_id, model, vector FROM image_embeddings WHERE image_id IN ({$in})") as $row) {
        $out[(int) $row['image_id']][$row['model']] = ai_unpack_vector($row['vector']);
    }
    return $out;
}

/**
 * The best similarity between any photo of A and any photo of B, preferring
 * the AI vectors when every compared photo has one. [score 0..1, model] or null.
 */
function visual_pair_similarity(array $imagesA, array $imagesB, array $vectors): ?array
{
    foreach ([AI_EMBED_MODEL, VISUAL_LOCAL_MODEL] as $model) {
        $best = null;
        foreach ($imagesA as $a) {
            foreach ($imagesB as $b) {
                if (isset($vectors[$a][$model], $vectors[$b][$model])) {
                    $best = max($best ?? -1.0, ai_cosine($vectors[$a][$model], $vectors[$b][$model]));
                }
            }
        }
        if ($best !== null) {
            return [max(0.0, $best), $model];
        }
    }
    return null;
}

// ------------------------------------------------- learned review hint bar

/**
 * The AI hint bar from past decisions, each ['similarity' => 0..100,
 * 'confirmed' => bool]. With fewer than VISUAL_HINT_MIN_EACH confirmed or
 * rejected pairs, the default VISUAL_HINT_AI. Otherwise the lowest whole
 * percentage from VISUAL_HINT_LOWEST to VISUAL_HINT_HIGHEST at which at least
 * VISUAL_HINT_MIN_EACH past pairs reach the bar and at least
 * VISUAL_HINT_PRECISION of them were confirmed; if no bar does, the default.
 * Pure, so it is tested without a database (phase3_units HNT-*).
 */
function visual_hint_learned(array $decisions): array
{
    $confirmed = count(array_filter($decisions, fn ($d) => $d['confirmed']));
    $rejected = count($decisions) - $confirmed;
    $out = ['bar' => VISUAL_HINT_AI, 'learned' => false, 'confirmed' => $confirmed, 'rejected' => $rejected];
    if ($confirmed < VISUAL_HINT_MIN_EACH || $rejected < VISUAL_HINT_MIN_EACH) {
        return $out;
    }
    for ($bar = VISUAL_HINT_LOWEST; $bar <= VISUAL_HINT_HIGHEST; $bar++) {
        $reached = array_filter($decisions, fn ($d) => $d['similarity'] >= $bar);
        $yes = count(array_filter($reached, fn ($d) => $d['confirmed']));
        if (count($reached) >= VISUAL_HINT_MIN_EACH && $yes / count($reached) >= VISUAL_HINT_PRECISION) {
            return ['bar' => $bar, 'learned' => true] + $out;
        }
    }
    return $out;
}

/**
 * The bar in use now, from the last 300 matches a coordinator confirmed or
 * rejected whose photos already have AI vectors ('dismissed' is left out: it
 * is also set automatically when a report closes, so it is not a judgement
 * about the photos). Reads stored vectors only; never calls the AI provider.
 */
function visual_hint_bar(): array
{
    static $cached = null;
    if ($cached !== null) {
        return $cached;
    }
    $pairs = db()->query(
        "SELECT lost_report_id, found_report_id, match_status FROM match_claims
          WHERE match_status IN ('confirmed', 'rejected') ORDER BY updated_at DESC LIMIT 300"
    )->fetchAll();
    $decisions = [];
    if ($pairs !== []) {
        $reports = array_unique(array_merge(array_column($pairs, 'lost_report_id'), array_column($pairs, 'found_report_id')));
        $in = implode(',', array_map('intval', $reports));
        $images = [];
        foreach (db()->query("SELECT report_id, image_id FROM report_images WHERE is_public = 1 AND report_id IN ({$in})") as $row) {
            $images[(int) $row['report_id']][] = (int) $row['image_id'];
        }
        $vectors = visual_vectors(array_merge([], ...array_values($images)));
        foreach ($pairs as $p) {
            $similarity = visual_pair_similarity($images[(int) $p['lost_report_id']] ?? [], $images[(int) $p['found_report_id']] ?? [], $vectors);
            if ($similarity !== null && $similarity[1] === AI_EMBED_MODEL) {
                $decisions[] = ['similarity' => (int) round($similarity[0] * 100), 'confirmed' => $p['match_status'] === 'confirmed'];
            }
        }
    }
    return $cached = visual_hint_learned($decisions);
}

// ------------------------------------------------------- visual matches

/**
 * GET /api/reports/{id}/visual-matches — for the report's owner, Pet
 * Coordinators and administrators. Public photographs only, on both sides.
 */
function report_visual_matches(int $id): never
{
    $user = require_login();
    ai_require_enabled();
    rate_limit_or_fail('ai_visual', 'user:' . $user['user_id']);
    $report = find_report_or_404($id);
    $isOwner = (int) $report['user_id'] === (int) $user['user_id'];
    if (!$isOwner && !in_array($user['role'], ['staff', 'admin'], true)) {
        // The same answer as a report that does not exist (review Info-3).
        json_error('That report does not exist.', 404);
    }
    json_response(['data' => visual_matches_for($id, false, (int) $user['user_id'])]);
}

/**
 * Candidates for one report. `$staffTriage` lets a Pet Coordinator check a
 * report still waiting for review, using its private photographs on its own
 * side only; candidates are always published, with public photographs.
 */
function visual_matches_for(int $id, bool $staffTriage = false, ?int $userId = null): array
{
    $base = visual_report_row($id, $staffTriage);
    $empty = ['report_id' => $id, 'mode' => AI_MODE, 'candidates' => [], 'gates' => visual_gates_text()];
    $eligible = $base !== null && ($base['publication_status'] === 'published'
        || ($staffTriage && $base['publication_status'] === 'pending_review'));
    if (!$eligible || $base['images'] === []) {
        return $empty + ['reason' => !$eligible ? 'not_published' : 'no_photo'];
    }

    // Deterministic gates, all in SQL with bound values.
    $statement = db()->prepare(
        "SELECT r.report_id
           FROM pet_reports r JOIN locations l ON l.location_id = r.location_id
          WHERE r.report_type <> :type AND r.category_id = :category
            AND r.publication_status = 'published' AND r.status IN ('active', 'possible_match')
            AND ABS(DATEDIFF(r.incident_date, :date)) <= :days
            AND EXISTS (SELECT 1 FROM report_images i WHERE i.report_id = r.report_id AND i.is_public = 1)
            AND r.report_id <> :id"
    );
    $statement->execute([':type' => $base['report_type'], ':category' => $base['category_id'],
                         ':date' => $base['incident_date'], ':days' => VISUAL_MAX_DAY_GAP, ':id' => $id]);
    $candidates = [];
    foreach ($statement->fetchAll(PDO::FETCH_COLUMN) as $candidateId) {
        $row = visual_report_row((int) $candidateId);
        if ($row !== null && visual_near($base, $row)) {
            $candidates[] = $row;
        }
    }
    $allImages = array_merge($base['images'], ...array_map(fn ($c) => $c['images'], $candidates));
    visual_index($allImages, $userId);
    $vectors = visual_vectors($allImages);

    $scored = [];
    foreach ($candidates as $candidate) {
        $similarity = visual_pair_similarity($base['images'], $candidate['images'], $vectors);
        if ($similarity === null) {
            continue;
        }
        [$lost, $found] = $base['report_type'] === 'lost' ? [$id, $candidate['report_id']] : [$candidate['report_id'], $id];
        $scored[] = [
            'report_id' => $candidate['report_id'],
            'visual_similarity' => (int) round($similarity[0] * 100),
            'visual_basis' => $similarity[1] === VISUAL_LOCAL_MODEL ? 'colour_layout' : 'ai_embedding',
            'traditional' => visual_traditional($lost, $found),
            // Already one of the report's possible matches (V1 pairing): the
            // page says so instead of showing the same report twice unexplained.
            'paired' => visual_paired($lost, $found),
            'day_gap' => abs((int) ((strtotime($base['incident_date']) - strtotime($candidate['incident_date'])) / 86400)),
        ];
    }
    usort($scored, fn ($a, $b) => $b['visual_similarity'] <=> $a['visual_similarity'] ?: $a['report_id'] <=> $b['report_id']);

    return ['report_id' => $id, 'mode' => AI_MODE, 'gates' => visual_gates_text(),
            'checked' => count($candidates), 'candidates' => array_slice($scored, 0, VISUAL_TOP)];
}

function visual_gates_text(): array
{
    return ['opposite_type' => true, 'same_species' => true, 'max_day_gap' => VISUAL_MAX_DAY_GAP,
            'max_km' => VISUAL_MAX_KM, 'published_open_only' => true, 'public_photos_only' => true];
}

/** The fields the gates and the comparison need, with the report's public photo ids. */
function visual_report_row(int $id, bool $withPrivate = false): ?array
{
    $statement = db()->prepare(
        'SELECT r.report_id, r.report_type, r.category_id, r.incident_date, r.publication_status, r.status,
                l.latitude, l.longitude, l.city_code, pc.area_code
           FROM pet_reports r JOIN locations l ON l.location_id = r.location_id
      LEFT JOIN ph_cities pc ON pc.city_code = l.city_code
          WHERE r.report_id = :id'
    );
    $statement->execute([':id' => $id]);
    $row = $statement->fetch();
    if (!$row) {
        return null;
    }
    $images = db()->prepare('SELECT image_id FROM report_images WHERE report_id = :id'
        . ($withPrivate ? '' : ' AND is_public = 1') . ' ORDER BY is_primary_photo DESC, image_id');
    $images->execute([':id' => $id]);
    $row['images'] = array_map('intval', $images->fetchAll(PDO::FETCH_COLUMN));
    $row['report_id'] = (int) $row['report_id'];

    return $row;
}

/** Within VISUAL_MAX_KM when both have a pin; otherwise the same province or area. */
function visual_near(array $a, array $b): bool
{
    $km = matching_distance_km($a['latitude'], $a['longitude'], $b['latitude'], $b['longitude']);
    if ($km !== null) {
        return $km <= VISUAL_MAX_KM;
    }
    return $a['area_code'] !== null && $a['area_code'] === $b['area_code'];
}

/** Whether the pair is already an open or confirmed pairing (match_claims). */
function visual_paired(int $lostId, int $foundId): bool
{
    $statement = db()->prepare(
        "SELECT COUNT(*) FROM match_claims WHERE lost_report_id = :l AND found_report_id = :f
            AND match_status IN ('suggested', 'verification_requested', 'under_review', 'confirmed')"
    );
    $statement->execute([':l' => $lostId, ':f' => $foundId]);

    return (int) $statement->fetchColumn() > 0;
}

/** V1's own score for the pair (explainable signals), unchanged and kept separate. */
function visual_traditional(int $lostId, int $foundId): ?array
{
    $lost = matching_load_report($lostId);
    $found = matching_load_report($foundId);
    if ($lost === null || $found === null) {
        return null;
    }
    $comparison = compare_reports($lost, $found);
    return ['score' => (int) round((float) ($comparison['score'] ?? 0)),
            'signals' => array_map(fn ($s) => ['key' => $s['key'] ?? null, 'matched' => (bool) ($s['matched'] ?? false),
                                               'detail' => $s['detail'] ?? null], $comparison['signals'] ?? [])];
}

// ------------------------------------------------- duplicates and quality

/**
 * Other reports using the same or a near-identical photograph, among the
 * photographs `$viewer` may see (P3-FINAL-01):
 *   Pet Coordinators and administrators   every report photograph (the role
 *                                         matrix lets them see private ones)
 *   anybody else                          public photographs of published
 *                                         reports, and their own reports'
 *
 * Another account's private photographs are left out of the query itself,
 * so they cannot change the answer: no entry, no count, no extra work.
 * A pending revision's photographs (revision_images) are never searched.
 */
function visual_duplicates_of(string $sha, string $phash, ?int $exceptReport, array $viewer): array
{
    // Photographs not fingerprinted yet (uploaded before migration 016, or
    // reseeded) are done first, a batch at a time.
    visual_index(db()->query('SELECT image_id FROM report_images WHERE phash IS NULL ORDER BY image_id LIMIT '
        . VISUAL_INDEX_BATCH)->fetchAll(PDO::FETCH_COLUMN), isset($viewer['user_id']) ? (int) $viewer['user_id'] : null);
    $staff = in_array($viewer['role'] ?? '', ['staff', 'admin'], true);
    $statement = db()->prepare(
        "SELECT i.report_id, i.content_sha256, i.phash
           FROM report_images i JOIN pet_reports r ON r.report_id = i.report_id
          WHERE i.phash IS NOT NULL AND (:except IS NULL OR i.report_id <> :except2)
            AND (:staff = 1 OR (i.is_public = 1 AND r.publication_status = 'published') OR r.user_id = :viewer)"
    );
    $statement->execute([':except' => $exceptReport, ':except2' => $exceptReport,
                         ':staff' => $staff ? 1 : 0, ':viewer' => (int) ($viewer['user_id'] ?? 0)]);
    $found = [];
    foreach ($statement as $row) {
        $exact = $row['content_sha256'] === $sha;
        $bits = visual_hamming($phash, $row['phash']);
        if (!$exact && $bits > VISUAL_DUPLICATE_BITS) {
            continue;
        }
        $key = (int) $row['report_id'];
        $found[$key] = ['report_id' => $key, 'kind' => $exact ? 'exact' : 'near', 'distance' => $bits];
    }
    return array_values($found);
}

/**
 * Photo quality hints. Thresholds are first guesses, not tuned on a dataset:
 * each is a warning with its reason, never a block.
 */
function visual_quality(GdImage $image): array
{
    [$w, $h] = [imagesx($image), imagesy($image)];
    $warnings = [];
    if (min($w, $h) < 320) {
        $warnings[] = ['code' => 'too_small', 'why' => "The photo is only {$w}×{$h} pixels; markings may not show."];
    }
    $side = 128;
    $grey = imagecreatetruecolor($side, $side);
    imagecopyresampled($grey, $image, 0, 0, 0, 0, $side, $side, $w, $h);
    $px = [];
    $sum = 0.0;
    for ($y = 0; $y < $side; $y++) {
        for ($x = 0; $x < $side; $x++) {
            $rgb = imagecolorat($grey, $x, $y);
            $v = 0.299 * (($rgb >> 16) & 255) + 0.587 * (($rgb >> 8) & 255) + 0.114 * ($rgb & 255);
            $px[$y][$x] = $v;
            $sum += $v;
        }
    }
    imagedestroy($grey);
    $mean = $sum / ($side * $side);
    // Variance of the Laplacian: low means few sharp edges.
    $lap = [];
    for ($y = 1; $y < $side - 1; $y++) {
        for ($x = 1; $x < $side - 1; $x++) {
            $lap[] = 4 * $px[$y][$x] - $px[$y - 1][$x] - $px[$y + 1][$x] - $px[$y][$x - 1] - $px[$y][$x + 1];
        }
    }
    $lapMean = array_sum($lap) / count($lap);
    $variance = array_sum(array_map(fn ($v) => ($v - $lapMean) ** 2, $lap)) / count($lap);
    if ($variance < 40) {
        $warnings[] = ['code' => 'blurry', 'why' => 'Few sharp edges were found; the photo may be blurred or out of focus.'];
    }
    if ($mean < 45) {
        $warnings[] = ['code' => 'dark', 'why' => 'The photo is very dark; colours may be hard to judge.'];
    }

    return ['warnings' => $warnings, 'measures' => ['width' => $w, 'height' => $h, 'sharpness' => (int) round($variance), 'brightness' => (int) round($mean)]];
}

/** The two or three most common form colours in the photo's centre, from the pixels. Not AI. */
function visual_colours(GdImage $image): array
{
    $palette = [
        'Black' => [25, 25, 25], 'White' => [235, 235, 235], 'Brown' => [120, 75, 40], 'Grey' => [128, 128, 128],
        'Cream' => [235, 220, 185], 'Tan' => [200, 160, 110], 'Golden' => [215, 165, 60], 'Orange' => [225, 120, 40],
    ];
    $side = 24;
    $small = imagecreatetruecolor($side, $side);
    [$w, $h] = [imagesx($image), imagesy($image)];
    // The middle 60%: the pet is usually there, the background usually not.
    imagecopyresampled($small, $image, 0, 0, (int) ($w * 0.2), (int) ($h * 0.2), $side, $side, (int) ($w * 0.6), (int) ($h * 0.6));
    $counts = array_fill_keys(array_keys($palette), 0);
    for ($y = 0; $y < $side; $y++) {
        for ($x = 0; $x < $side; $x++) {
            $rgb = imagecolorat($small, $x, $y);
            $c = [($rgb >> 16) & 255, ($rgb >> 8) & 255, $rgb & 255];
            $best = null; $bestD = PHP_INT_MAX;
            foreach ($palette as $name => $p) {
                $d = ($c[0] - $p[0]) ** 2 + ($c[1] - $p[1]) ** 2 + ($c[2] - $p[2]) ** 2;
                if ($d < $bestD) { $bestD = $d; $best = $name; }
            }
            $counts[$best]++;
        }
    }
    imagedestroy($small);
    arsort($counts);
    $total = $side * $side;
    return array_keys(array_filter(array_slice($counts, 0, 2, true), fn ($n) => $n / $total >= 0.15));
}

// ------------------------------------------------------- coordinator triage

/**
 * GET /api/reports/{id}/triage — hints for a Pet Coordinator reviewing a
 * report. Each flag says why it was raised. None of them decides anything:
 * the coordinator approves, asks for changes or declines as before.
 */
function report_triage(int $id): never
{
    $user = require_role('staff', 'admin');
    ai_require_enabled();
    rate_limit_or_fail('ai_visual', 'user:' . $user['user_id']);
    $report = find_report_or_404($id);
    json_response(['data' => visual_triage($id, $report, $user)]);
}

function visual_triage(int $id, array $report, array $viewer): array
{
    $flags = [];
    $row = db()->prepare(
        'SELECT r.description, r.distinct_features, l.latitude,
                (SELECT COUNT(*) FROM report_images i WHERE i.report_id = r.report_id) AS photos
           FROM pet_reports r JOIN locations l ON l.location_id = r.location_id WHERE r.report_id = :id'
    );
    $row->execute([':id' => $id]);
    $r = $row->fetch();
    if ((int) $r['photos'] === 0) {
        $flags[] = ['code' => 'no_photo', 'kind' => 'incomplete', 'why' => 'No photograph: matching and visual comparison cannot use one.'];
    }
    if (trim((string) $r['distinct_features']) === '') {
        $flags[] = ['code' => 'no_features', 'kind' => 'incomplete', 'why' => 'No distinctive features given; colour alone rarely identifies a pet.'];
    }
    if (mb_strlen(trim((string) $r['description'])) < 60) {
        $flags[] = ['code' => 'short_description', 'kind' => 'incomplete', 'why' => 'The description is under 60 characters.'];
    }
    if ($r['latitude'] === null) {
        $flags[] = ['code' => 'no_pin', 'kind' => 'incomplete', 'why' => 'No map pin: distance to other reports falls back to the city.'];
    }

    $images = db()->prepare('SELECT image_id, image_path, is_public, content_sha256, phash FROM report_images WHERE report_id = :id');
    $images->execute([':id' => $id]);
    $images = $images->fetchAll();
    visual_index(array_column($images, 'image_id'), (int) $viewer['user_id']);
    foreach ($images as $image) {
        $bytes = visual_image_bytes($image['image_path'], (bool) $image['is_public']);
        $gd = $bytes === null ? null : visual_gd($bytes);
        if ($gd === null) {
            continue;
        }
        foreach (visual_quality($gd)['warnings'] as $w) {
            $flags[] = ['code' => 'photo_' . $w['code'], 'kind' => 'photo_quality', 'why' => $w['why'], 'image_id' => (int) $image['image_id']];
        }
        foreach (visual_duplicates_of(hash('sha256', $bytes), visual_dhash($gd), $id, $viewer) as $dup) {
            $flags[] = ['code' => 'duplicate_photo', 'kind' => 'copied_image', 'image_id' => (int) $image['image_id'],
                        'other_report_id' => $dup['report_id'],
                        'why' => ($dup['kind'] === 'exact' ? 'The same image file' : 'A near-identical image')
                            . " is used in report #{$dup['report_id']}. It may be a re-post, a copied photo, or one animal reported twice: worth a look, not proof of anything."];
        }
        imagedestroy($gd);
    }

    $visual = visual_matches_for($id, true, (int) $viewer['user_id']);
    // The colour-and-layout descriptor scores unrelated photos of the same
    // kind of animal in the high 80s, so it needs a higher bar before a hint
    // is worth a coordinator's time; that bar is a fixed first guess. The AI
    // bar is learned from coordinators' decisions once there are enough
    // (visual_hint_bar), and says where it came from.
    $hint = null;
    foreach ($visual['candidates'] as $c) {
        $ai = $c['visual_basis'] === 'ai_embedding';
        $hint ??= $ai ? visual_hint_bar() : null;
        $bar = $ai ? $hint['bar'] : VISUAL_HINT_LOCAL;
        if ($c['visual_similarity'] >= $bar) {
            $source = !$ai ? 'the fixed bar for this comparison'
                : ($hint['learned'] ? "learned from {$hint['confirmed']} confirmed and {$hint['rejected']} rejected matches"
                                    : 'the default bar, until coordinators have confirmed and rejected at least ' . VISUAL_HINT_MIN_EACH . ' matches each');
            $flags[] = ['code' => 'strong_visual_match', 'kind' => 'possible_match', 'other_report_id' => $c['report_id'],
                        'why' => "Report #{$c['report_id']} has a visual similarity of {$c['visual_similarity']}% ("
                            . ($ai ? 'AI image comparison' : 'colour and layout, not AI')
                            . ") and passed the species, type, date and distance checks. Possible match worth human verification. "
                            . "Shown at {$bar}% or more: {$source}."];
        }
    }

    return ['report_id' => $id, 'mode' => AI_MODE, 'flags' => $flags, 'visual' => $visual, 'hint_bar' => $hint];
}
