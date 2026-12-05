<?php
/**
 * Visual similarity on a labelled photo folder: does a photo's nearest
 * neighbour show the same animal? Voyage image embeddings against the local
 * colour-and-layout comparison (V2, 4 Dec 2026).
 *
 *   docker compose exec -T api php /app/scripts/visual_photo_check.php <folder> [label] [boxes.json]
 *
 * With boxes.json ({file: {w, h, x, y, bw, bh}} in pixels, from the site's pet
 * detector) each photo is cut to its box first (visual_crop; 5 Dec 2026) and
 * vectors go to <folder>/.vectors-crop.json; a photo without a box stays whole.
 *
 * Learned hint bar (5 Dec 2026): every pair of photos of the same species (a
 * `species` column in labels.csv; without it, every pair) is treated as a
 * coordinator's decision, confirmed when both show the same animal and
 * rejected otherwise, and given to the site's own visual_hint_learned(). The
 * result shows the bar it would learn, and how often pairs at or above that
 * bar really were the same animal.
 *
 * <folder> holds the photos and labels.csv with a header and at least
 * `file,animal_id` (the format of the planned consented set,
 * docs/v2/evaluation/README.md). Every photo is a query once; the gallery is
 * every other photo. Measured:
 *   top-1 / top-3   a photo of the same animal is the nearest / among the 3 nearest
 *   separation      mean similarity of same-animal pairs against other pairs
 *
 * Calls Voyage in batches of three, one call every 22 seconds (a Voyage account
 * without a payment method allows about 10,000 tokens and 3 requests a minute),
 * and keeps vectors in <folder>/.vectors.json so a rerun calls nothing.
 * Needs AI_MODE=live and VOYAGE_API_KEY. Writes nothing to the database except
 * the usual ai_requests log rows.
 */

declare(strict_types=1);

require '/app/api/helpers.php';
require_once '/app/api/visual.php';

$folder = rtrim($argv[1] ?? '', '/');
$label = $argv[2] ?? basename($folder);
$boxes = isset($argv[3]) ? json_decode((string) file_get_contents($argv[3]), true) : null;
if ($folder === '' || !is_file("{$folder}/labels.csv")) {
    fwrite(STDERR, "Usage: visual_photo_check.php <folder with labels.csv> [label]\n");
    exit(1);
}
if (AI_MODE !== 'live' || VOYAGE_API_KEY === '') {
    fwrite(STDERR, "Needs AI_MODE=live and VOYAGE_API_KEY.\n");
    exit(1);
}

$rows = array_map('str_getcsv', file("{$folder}/labels.csv", FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES));
$head = array_shift($rows);
$photos = [];   // file => animal
$species = [];  // file => species, when labels.csv has the column
foreach ($rows as $r) {
    $r = array_combine($head, array_pad($r, count($head), ''));
    $photos[$r['file']] = $r['animal_id'];
    $species[$r['file']] = $r['species'] ?? '';
}

$cacheFile = $boxes === null ? "{$folder}/.vectors.json" : "{$folder}/.vectors-crop.json";
$cropped = 0;
$cache = is_file($cacheFile) ? json_decode((string) file_get_contents($cacheFile), true) : [];
$local = [];
$pending = [];
foreach ($photos as $file => $animal) {
    $image = visual_gd((string) file_get_contents("{$folder}/{$file}"));
    if ($image === null) {
        fwrite(STDERR, "unreadable: {$file}\n");
        unset($photos[$file]);
        continue;
    }
    $b = $boxes[$file] ?? null;
    if ($b !== null && $b['w'] === imagesx($image) && $b['h'] === imagesy($image)) {
        $crop = visual_crop($image, ['x' => $b['x'] / $b['w'], 'y' => $b['y'] / $b['h'],
                                     'width' => $b['bw'] / $b['w'], 'height' => $b['bh'] / $b['h']]);
        if ($crop !== null) {
            imagedestroy($image);
            $image = $crop;
            $cropped++;
        }
    } elseif ($b !== null) {
        fwrite(STDERR, "size differs from the box's photo, kept whole: {$file}
");
    }
    $local[$file] = visual_local_vector($image);
    if (!isset($cache[$file])) {
        $pending[$file] = visual_webp($image);
    }
    imagedestroy($image);
}

foreach (array_chunk($pending, 3, true) as $n => $batch) {
    if ($n > 0) {
        sleep(22);
    }
    $vectors = ai_voyage_embed(array_values($batch));
    if ($vectors === []) {
        fwrite(STDERR, "Voyage refused a batch; stopping (rerun later: finished photos are kept).\n");
        break;
    }
    foreach (array_keys($batch) as $i => $file) {
        $cache[$file] = $vectors[$i];
    }
    file_put_contents($cacheFile, json_encode($cache));
    fwrite(STDERR, sprintf("embedded %d/%d\n", count(array_intersect_key($cache, $photos)), count($photos)));
}

$models = ['voyage' => array_intersect_key($cache, $photos), 'local' => $local];
$result = ['set' => $label, 'date' => (new DateTimeImmutable('now', new DateTimeZone('Asia/Manila')))->format('Y-m-d'),
           'photos' => count($photos), 'animals' => count(array_unique($photos)),
           'cropped_to_pet' => $boxes === null ? null : $cropped, 'models' => []];
foreach ($models as $name => $vectors) {
    if (count($vectors) < count($photos)) {
        $result['models'][$name] = 'incomplete: ' . count($vectors) . ' of ' . count($photos) . ' photos';
        continue;
    }
    $top1 = $top3 = $queries = 0;
    $same = $other = [];
    $misses = [];
    foreach ($photos as $q => $animal) {
        if (count(array_keys($photos, $animal, true)) < 2) {
            continue;   // nothing of the same animal to find
        }
        $scores = [];
        foreach ($photos as $g => $ga) {
            if ($g !== $q) {
                $scores[$g] = ai_cosine($vectors[$q], $vectors[$g]);
                if ($g > $q) {
                    if ($ga === $animal) {
                        $same[] = $scores[$g];
                    } else {
                        $other[] = $scores[$g];
                    }
                }
            }
        }
        arsort($scores);
        $ranked = array_keys($scores);
        $queries++;
        $top1 += (int) ($photos[$ranked[0]] === $animal);
        $top3 += (int) in_array($animal, array_map(fn ($g) => $photos[$g], array_slice($ranked, 0, 3)), true);
        if ($photos[$ranked[0]] !== $animal) {
            $misses[] = "{$q} -> {$ranked[0]}";
        }
    }
    // The pairs a coordinator could have decided: same species only, as the
    // rule filter would allow; the label says what the right decision was.
    $decisions = [];
    $files = array_keys($photos);
    foreach ($files as $i => $a) {
        foreach (array_slice($files, $i + 1) as $b) {
            if ($species[$a] === $species[$b]) {
                $decisions[] = ['similarity' => (int) round(ai_cosine($vectors[$a], $vectors[$b]) * 100),
                                'confirmed' => $photos[$a] === $photos[$b]];
            }
        }
    }
    $learned = visual_hint_learned($decisions);
    $atBar = array_filter($decisions, fn ($d) => $d['similarity'] >= $learned['bar']);
    $learned['pairs_at_or_above_bar'] = count($atBar);
    $learned['same_animal_at_or_above_bar'] = count(array_filter($atBar, fn ($d) => $d['confirmed']));
    $result['models'][$name] = [
        'learned_hint_bar' => $learned,
        'queries' => $queries,
        'top1' => "{$top1}/{$queries}", 'top3' => "{$top3}/{$queries}",
        'same_animal_mean' => round(array_sum($same) / max(1, count($same)) * 100, 1),
        'other_pairs_mean' => round(array_sum($other) / max(1, count($other)) * 100, 1),
        'top1_misses' => $misses,
    ];
}
echo json_encode($result, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES), PHP_EOL;
