<?php
// Exact cosine on gated candidates in PHP. Prints JSON.
// Args: dims scenario. Run one process per scenario, so peak memory is its own.
// Env: DB_HOST, DB_PASS. memory_limit stays at the shared-hosting value on purpose.
ini_set('memory_limit', '128M');
[$self, $dims, $scenario] = $argv;
$dims = (int) $dims;
$table = "spike_embedding_{$dims}";

$pdo = new PDO('mysql:host=' . getenv('DB_HOST') . ';port=3306;dbname=spike;charset=utf8mb4', 'root', getenv('DB_PASS'), [
    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
    PDO::ATTR_EMULATE_PREPARES => false,
    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
]);

function pct(array $v, float $p): float {
    sort($v);
    return round($v[(int) floor(($p / 100) * (count($v) - 1))], 3);
}
function dist(array $ms): array {
    return ['n' => count($ms), 'p50_ms' => pct($ms, 50), 'p95_ms' => pct($ms, 95), 'p99_ms' => pct($ms, 99), 'max_ms' => round(max($ms), 3)];
}

// Top-20 by cosine. Vectors are unit length, so cosine is the dot product.
function rank(iterable $rows, array $query, int $k = 20): array {
    $top = [];
    $n = count($query);
    $floor = -2.0;
    foreach ($rows as $row) {
        $v = unpack('g*', $row['v']);       // 1-indexed array of floats
        $score = 0.0;
        for ($i = 1; $i <= $n; $i++) {
            $score += $query[$i] * $v[$i];
        }
        if (count($top) < $k || $score > $floor) {
            $top[$row['report_id']] = $score;
            if (count($top) > $k) {
                asort($top);
                // Not array_shift: it renumbers integer keys, which are report ids.
                unset($top[array_key_first($top)]);
                $floor = reset($top);
            }
        }
    }
    arsort($top);
    return $top;
}

$queries = $pdo->query('SELECT r.id, r.species, r.report_type, r.day, r.lon, r.lat FROM spike_report r ORDER BY r.id')->fetchAll();
mt_srand(120);
$sample = [];
foreach (array_rand($queries, 120) as $i) { $sample[] = $queries[$i]; }
$qv = $pdo->prepare("SELECT v FROM {$table} WHERE report_id = ?");

$gates = [
    // V1's real gates: species, opposite type, 15 km, 14 days after.
    'v1_gates' => "SELECT e.report_id, e.v FROM spike_report r JOIN {$table} e ON e.report_id = r.id
        WHERE r.species = ? AND r.report_type = ? AND r.day BETWEEN ? AND ?
          AND MBRContains(ST_GeomFromText(?), r.pt) AND ST_Distance_Sphere(r.pt, ST_GeomFromText(?)) <= 15000",
    // Gate failure: only species and type, far more candidates than V1 would ever compare.
    'species_only' => "SELECT e.report_id, e.v FROM spike_report r JOIN {$table} e ON e.report_id = r.id
        WHERE r.species = ? AND r.report_type = ?",
    // No gate at all: every stored embedding.
    'all_5000' => "SELECT e.report_id, e.v FROM {$table} e",
];
$sql = $gates[$scenario];
$st = $pdo->prepare($sql);
$buffered = getenv('BUFFERED') !== '0';
$useTx = getenv('TX') === '1';   // MariaDB needs this for spatial reads: see repro_1207.php
$pdo->setAttribute(PDO::MYSQL_ATTR_USE_BUFFERED_QUERY, $buffered);

$total = [];
$errors = 0;
$firstError = null;
$selfFirst = 0;
$verified = $verifiedTotal = 0;
$candidates = [];
$iterations = $scenario === 'v1_gates' ? count($sample) : 40;
foreach (array_slice($sample, 0, $iterations) as $q) {
    $pdo->setAttribute(PDO::MYSQL_ATTR_USE_BUFFERED_QUERY, true);
    $qv->execute([$q['id']]);
    $query = unpack('g*', $qv->fetchColumn());
    $qv->closeCursor();
    $pdo->setAttribute(PDO::MYSQL_ATTR_USE_BUFFERED_QUERY, $buffered);

    $other = $q['report_type'] === 'lost' ? 'found' : 'lost';
    if ($scenario === 'v1_gates') {
        $dy = 15000 / 111320;
        $dx = $dy / max(0.2, cos(deg2rad((float) $q['lat'])));
        $x = (float) $q['lon'];
        $y = (float) $q['lat'];
        $box = sprintf('POLYGON((%F %F,%F %F,%F %F,%F %F,%F %F))', $x-$dx,$y-$dy,$x+$dx,$y-$dy,$x+$dx,$y+$dy,$x-$dx,$y+$dy,$x-$dx,$y-$dy);
        $from = $q['report_type'] === 'lost' ? (int) $q['day'] : (int) $q['day'] - 14;
        $to = $from + 14;
        $params = [$q['species'], $other, $from, $to, $box, sprintf('POINT(%s %s)', $q['lon'], $q['lat'])];
    } elseif ($scenario === 'species_only') {
        $params = [$q['species'], $other];
    } else {
        $params = [];
    }
    $t = hrtime(true);
    if ($useTx) { $pdo->beginTransaction(); }
    try {
        $st->execute($params);
    } catch (PDOException $e) {
        if ($useTx) { $pdo->rollBack(); }
        $errors++;
        $firstError ??= $e->getMessage();
        continue;
    }
    $count = 0;
    $gen = (function () use ($st, &$count) {
        while (($row = $st->fetch()) !== false) {
            $count++;
            yield $row;
        }
    })();
    $top = rank($gen, $query);
    $st->closeCursor();
    if ($useTx) { $pdo->commit(); }
    // Result construction: the top 20 with their report fields, ready to send.
    if ($top) {
        $marks = implode(',', array_fill(0, count($top), '?'));
        $meta = $pdo->prepare("SELECT id, species, report_type, day, lon, lat FROM spike_report WHERE id IN ({$marks})");
        $meta->execute(array_keys($top));
        $byId = array_column($meta->fetchAll(), null, 'id');
        $meta->closeCursor();
        $response = [];
        foreach ($top as $id => $score) {
            $response[] = ['report' => $byId[$id] ?? null, 'visual_similarity' => round($score, 4)];
        }
        $bytes = strlen(json_encode(['data' => $response]));
    }
    $total[] = (hrtime(true) - $t) / 1e6;
    $candidates[] = $count;
    if ($scenario === 'all_5000' && array_key_first($top) === (int) $q['id']) { $selfFirst++; }
    if (getenv('VERIFY') === '1') {
        // Outside any timing that counts: the ranking against a plain full sort.
        $all = [];
        if ($useTx) { $pdo->beginTransaction(); }
        $st->execute($params);
        while (($row = $st->fetch()) !== false) {
            $v = unpack('g*', $row['v']);
            $sum = 0.0;
            foreach ($query as $i => $x) { $sum += $x * $v[$i]; }
            $all[$row['report_id']] = $sum;
        }
        $st->closeCursor();
        if ($useTx) { $pdo->commit(); }
        arsort($all);
        $verified += array_slice(array_keys($all), 0, 20) === array_keys($top) ? 1 : 0;
        $verifiedTotal++;
    }
}
if (!$total) {
    echo json_encode(['dims' => $dims, 'scenario' => $scenario, 'tx' => $useTx, 'errors' => $errors, 'first_error' => $firstError, 'n' => 0]);
    exit(0);
}
sort($candidates);
echo json_encode(dist($total) + [
    'tx' => $useTx, 'errors' => $errors, 'first_error' => $firstError, 'self_ranked_first' => $selfFirst,
    'verified' => $verified, 'verified_total' => $verifiedTotal,
    'dims' => $dims, 'scenario' => $scenario, 'buffered' => $buffered,
    'candidates_median' => $candidates[(int) (count($candidates) / 2)], 'candidates_max' => max($candidates),
    'candidates_min' => min($candidates),
    'peak_memory_mb' => round(memory_get_peak_usage(true) / 1048576, 1),
    'memory_limit' => ini_get('memory_limit'), 'php' => PHP_VERSION,
    'jit_buffer' => ini_get('opcache.jit_buffer_size'), 'opcache_cli' => ini_get('opcache.enable_cli'),
]);
