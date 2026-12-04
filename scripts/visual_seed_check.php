<?php
/**
 * Visual similarity on the seeded reports: Voyage image embeddings against the
 * local colour-and-layout comparison (V2, 4 Dec 2026).
 *
 *   docker compose exec -T api php /app/scripts/visual_seed_check.php
 *
 * Needs AI_MODE=live and VOYAGE_API_KEY. Sends only the published seed photos
 * (fictional demonstration data). Indexes them in small batches, because a
 * Voyage account without a payment method has a low rate limit, then ranks,
 * for every designed same-animal pair, the true found report among all found
 * reports, by each model. Writes docs/v2/evaluation/visual-seed-check-<date>.json.
 *
 * A smoke check, not an accuracy figure: three designed pairs, photos the
 * project chose. The consented photo set (docs/v2/evaluation) is still needed.
 */

declare(strict_types=1);

require '/app/api/helpers.php';
require_once '/app/api/visual.php';

if (AI_MODE !== 'live' || VOYAGE_API_KEY === '') {
    fwrite(STDERR, "Needs AI_MODE=live and VOYAGE_API_KEY.\n");
    exit(1);
}

// Designed same-animal pairs in the seed (lost => found), and one near miss.
const SAME = [1 => 2, 7 => 10, 25 => 26];
const NEAR_MISS = [3 => 4];

$images = [];   // report_id => [image_id, ...]
$types = [];    // report_id => lost|found
$species = [];
foreach (db()->query("SELECT r.report_id, r.report_type, r.category_id, i.image_id
                        FROM pet_reports r JOIN report_images i USING (report_id)
                       WHERE r.publication_status = 'published' AND i.is_public = 1
                       ORDER BY r.report_id, i.image_id") as $row) {
    $images[(int) $row['report_id']][] = (int) $row['image_id'];
    $types[(int) $row['report_id']] = $row['report_type'];
    $species[(int) $row['report_id']] = (int) $row['category_id'];
}
$all = array_merge(...array_values($images));

// ---- index, a few photos at a time, retrying when the provider refuses
$embedded = fn () => (int) db()->query('SELECT COUNT(*) FROM image_embeddings WHERE model = '
    . db()->quote(AI_EMBED_MODEL) . ' AND image_id IN (' . implode(',', $all) . ')')->fetchColumn();
$batches = array_chunk($all, 4);
foreach ($batches as $n => $batch) {
    $called = false;
    for ($try = 1; $try <= 5; $try++) {
        $have = visual_vectors($batch);
        if (count(array_filter($batch, fn ($id) => isset($have[$id][AI_EMBED_MODEL]))) === count($batch)) {
            break;   // already indexed: no call
        }
        $called = true;
        visual_index($batch);
        $vectors = visual_vectors($batch);
        $done = count(array_filter($batch, fn ($id) => isset($vectors[$id][AI_EMBED_MODEL])));
        if ($done === count($batch)) {
            break;
        }
        fwrite(STDERR, sprintf("batch %d: %d of %d embedded, waiting (try %d)\n", $n + 1, $done, count($batch), $try));
        sleep(65);
    }
    fwrite(STDERR, sprintf("indexed %d/%d batches, %d/%d photos have a Voyage vector\n", $n + 1, count($batches), $embedded(), count($all)));
    if ($called) {
        sleep(65);   // free tier: about 10,000 tokens a minute, and a batch of four is about 3,200
    }
}

$vectors = visual_vectors($all);

/** Best cosine over every photo pair for one model, or null. */
$score = function (int $a, int $b, string $model) use ($images, $vectors): ?float {
    $best = null;
    foreach ($images[$a] as $x) {
        foreach ($images[$b] as $y) {
            if (isset($vectors[$x][$model], $vectors[$y][$model])) {
                $best = max($best ?? -1.0, ai_cosine($vectors[$x][$model], $vectors[$y][$model]));
            }
        }
    }
    return $best;
};

$found = array_keys(array_filter($types, fn ($t) => $t === 'found'));
$models = [AI_EMBED_MODEL, VISUAL_LOCAL_MODEL];
date_default_timezone_set('Asia/Manila');
$result = ['date' => date('Y-m-d'), 'photos' => count($all), 'found_reports' => count($found), 'pairs' => [], 'separation' => []];

foreach (SAME + NEAR_MISS as $lost => $truth) {
    $row = ['lost' => $lost, 'found' => $truth, 'kind' => isset(SAME[$lost]) ? 'same animal' : 'near miss'];
    foreach ($models as $model) {
        $scores = [];
        foreach ($found as $f) {
            $s = $score($lost, $f, $model);
            if ($s !== null) {
                $scores[$f] = $s;
            }
        }
        arsort($scores);
        $sameSpecies = array_filter($scores, fn ($f) => $species[$f] === $species[$lost], ARRAY_FILTER_USE_KEY);
        $row[$model] = [
            'score' => isset($scores[$truth]) ? round($scores[$truth] * 100, 1) : null,
            'rank_of_all' => isset($scores[$truth]) ? array_search($truth, array_keys($scores), true) + 1 : null,
            'rank_same_species' => isset($sameSpecies[$truth]) ? array_search($truth, array_keys($sameSpecies), true) + 1 : null,
            'compared' => count($scores),
            'best_other' => round((float) (array_values(array_diff_key($scores, [$truth => 1]))[0] ?? 0) * 100, 1),
        ];
    }
    $result['pairs'][] = $row;
}

// How far apart the same-animal scores sit from every other lost/found pairing.
foreach ($models as $model) {
    $same = $other = [];
    foreach (array_keys(array_filter($types, fn ($t) => $t === 'lost')) as $l) {
        foreach ($found as $f) {
            $s = $score($l, $f, $model);
            if ($s === null) {
                continue;
            }
            if ((SAME[$l] ?? null) === $f) {
                $same[] = $s;
            } else {
                $other[] = $s;
            }
        }
    }
    sort($other);
    $result['separation'][$model] = [
        'same_animal_mean' => $same ? round(array_sum($same) / count($same) * 100, 1) : null,
        'other_pairs_mean' => $other ? round(array_sum($other) / count($other) * 100, 1) : null,
        'other_pairs_90th_percentile' => $other ? round($other[(int) floor(0.9 * (count($other) - 1))] * 100, 1) : null,
        'other_pairs' => count($other),
    ];
}

$json = json_encode($result, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES);
echo $json, PHP_EOL;
$out = '/app/docs/v2/evaluation/visual-seed-check-' . date('Y-m-d') . '.json';
file_put_contents($out, $json . PHP_EOL);
echo 'Written: ', $out, PHP_EOL;
