<?php
/**
 * Seed-based accuracy check of the live AI (V2, 3 Dec 2026).
 *
 *   docker compose exec -T api php /app/scripts/ai_seed_check.php
 *
 * Needs AI_MODE=live and a text-provider key (.env.ai.local). Runs every
 * published seed report through the two live AI suggestion features and
 * scores the answers against what the report itself records:
 *
 *   photo   the report's main photo → species, colour, size
 *   words   the report's own description → lost/found, species, main colour
 *
 * WHAT THIS IS NOT. The seed photos and descriptions were chosen and written
 * by the project, and the descriptions often state the very fields being
 * scored, so the "words" figures measure extraction from our own text, not
 * real-world accuracy. The independent evaluation (consented photos, a
 * Taglish set written by teammates who have not seen the prompts) is in
 * docs/v2/evaluation/README.md and is still to be collected.
 *
 * Fictional data only: the free Gemini tier may use inputs to improve
 * Google's products. Paced for the free tier's rate limit. Writes the raw
 * per-report results to docs/v2/evaluation/seed-check-<date>.json.
 */

declare(strict_types=1);

require_once '/app/api/helpers.php';
require_once '/app/api/ai.php';
require_once '/app/api/visual.php';
require_once '/app/api/photos.php';
require_once '/app/api/ai_assist.php';

if (AI_MODE !== 'live') {
    fwrite(STDERR, "AI_MODE is not live; nothing to measure.\n");
    exit(2);
}
const PAUSE_SECONDS = 5;

$reports = db()->query(
    "SELECT r.report_id, r.user_id, r.report_type, c.category_code AS species, r.primary_color, r.secondary_color,
            r.pet_size, r.description, i.image_path, i.is_public
       FROM pet_reports r
       JOIN pet_categories c ON c.category_id = r.category_id
       JOIN report_images i ON i.report_id = r.report_id AND i.is_primary_photo = 1
      WHERE r.publication_status = 'published'
      ORDER BY r.report_id"
)->fetchAll();

$rows = [];
$tally = ['photo' => [], 'words' => []];
$count = function (string $part, string $field, ?bool $hit) use (&$tally): void {
    $tally[$part][$field] ??= ['right' => 0, 'wrong' => 0, 'no_answer' => 0];
    $tally[$part][$field][$hit === null ? 'no_answer' : ($hit ? 'right' : 'wrong')]++;
};
$same = fn (?string $a, ?string $b) => $a !== null && $b !== null && strcasecmp($a, $b) === 0;

foreach ($reports as $n => $r) {
    $row = ['report_id' => (int) $r['report_id'], 'truth' => [
        'type' => $r['report_type'], 'species' => $r['species'], 'colours' => array_values(array_filter([$r['primary_color'], $r['secondary_color']])),
        'size' => $r['pet_size'],
    ]];

    // ---- photo
    $bytes = visual_image_bytes($r['image_path'], (bool) $r['is_public']);
    $tmp = tempnam(sys_get_temp_dir(), 'eval');
    file_put_contents($tmp, (string) $bytes);
    $clean = $bytes ? photo_sanitize($tmp) : ['error' => 'no image'];
    unlink($tmp);
    if (isset($clean['bytes'])) {
        $res = ai_photo_claude($clean['bytes'], (int) $r['user_id']);
        $d = $res['ok'] ? $res['data'] : null;
        $row['photo'] = ['outcome' => $res['outcome'], 'species' => $d['species'] ?? null,
                         'colours' => array_values(array_filter([$d['primary_color'] ?? null, $d['secondary_color'] ?? null])), 'size' => $d['size'] ?? null];
        if ($d) {
            $count('photo', 'species', $d['species'] === null ? null : $same($d['species'], $r['species']));
            $aiColours = $row['photo']['colours'];
            $count('photo', 'colour (names one of the report\'s colours)', $aiColours === [] ? null
                : (bool) array_filter($aiColours, fn ($c) => in_array(strtolower($c), array_map('strtolower', $row['truth']['colours']), true)));
            // The photo schema has no XL; an XL report counts as large.
            $truthSize = $r['pet_size'] === 'xl' ? 'large' : $r['pet_size'];
            $count('photo', 'size', ($d['size'] ?? null) === null || $truthSize === null ? null : $same($d['size'], $truthSize));
        } else {
            $count('photo', 'call failed', false);
        }
        sleep(PAUSE_SECONDS);
    } else {
        $row['photo'] = ['outcome' => 'no image'];
    }

    // ---- words (the report's own description)
    $text = trim((string) $r['description']);
    if ($text !== '') {
        $res = ai_draft_claude(mb_substr($text, 0, 1000), null, '2026-12-03', (int) $r['user_id']);
        $d = $res['ok'] ? $res['data'] : null;
        $row['words'] = ['outcome' => $res['outcome'], 'type' => $d['report_type'] ?? null, 'species' => $d['species'] ?? null, 'colour' => $d['primary_color'] ?? null];
        if ($d) {
            $count('words', 'lost or found', ($d['report_type'] ?? null) === null ? null : $same($d['report_type'], $r['report_type']));
            $count('words', 'species', ($d['species'] ?? null) === null ? null : $same($d['species'], $r['species']));
            $count('words', 'main colour (one of the report\'s colours)', ($d['primary_color'] ?? null) === null ? null
                : in_array(strtolower($d['primary_color']), array_map('strtolower', $row['truth']['colours']), true));
        } else {
            $count('words', 'call failed', false);
        }
        sleep(PAUSE_SECONDS);
    }

    $rows[] = $row;
    fwrite(STDOUT, sprintf("%2d/%d  report %d done\n", $n + 1, count($reports), $r['report_id']));
}

$summary = [];
foreach ($tally as $part => $fields) {
    foreach ($fields as $field => $t) {
        $answered = $t['right'] + $t['wrong'];
        $summary[$part][$field] = $t + ['answered' => $answered,
            'accuracy_when_answered' => $answered ? round(100 * $t['right'] / $answered, 1) : null];
    }
}
$out = ['run' => gmdate('c'), 'provider' => AI_TEXT_PROVIDER, 'model' => AI_TEXT_MODEL, 'reports' => count($reports),
        'kind' => 'seed-based check (not an independent evaluation)', 'summary' => $summary, 'rows' => $rows];
$file = '/app/docs/v2/evaluation/seed-check-' . gmdate('Y-m-d') . '.json';
file_put_contents($file, json_encode($out, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . "\n");
echo "\n" . json_encode($summary, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE) . "\nWritten: {$file}\n";
