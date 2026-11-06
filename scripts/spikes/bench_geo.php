<?php
// Spatial lookups through PDO, as the API would run them. Prints JSON.
// Env: DB_HOST, DB_PASS, ENGINE (mysql|mariadb), plus the CSVs beside this file.
ini_set('memory_limit', '128M');

$pdo = new PDO('mysql:host=' . getenv('DB_HOST') . ';port=3306;dbname=spike;charset=utf8mb4', 'root', getenv('DB_PASS'), [
    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
    PDO::ATTR_EMULATE_PREPARES => false,
    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
]);
$isMysql = getenv('ENGINE') === 'mysql';
$useTx = getenv('TX') === '1';   // MariaDB needs this for spatial reads: see repro_1207.php
$errors = [];
// Runs a read the way the API would; counts a failed one instead of hiding it.
function read(PDOStatement $st, array $params, string $label) {
    global $pdo, $useTx, $errors;
    if ($useTx) { $pdo->beginTransaction(); }
    try {
        $st->execute($params);
        $rows = $st->fetchAll();
        if ($useTx) { $pdo->commit(); }
        return $rows;
    } catch (PDOException $e) {
        if ($useTx && $pdo->inTransaction()) { $pdo->rollBack(); }
        $errors[$label]['count'] = ($errors[$label]['count'] ?? 0) + 1;
        $errors[$label]['first'] ??= $e->getMessage();
        return [];
    }
}

function rows(string $file): array {
    $h = fopen(__DIR__ . '/' . $file, 'r');
    $head = fgetcsv($h, escape: '');
    $out = [];
    while (($r = fgetcsv($h, escape: '')) !== false) {
        $out[] = array_combine($head, $r);
    }
    return $out;
}
function pct(array $v, float $p): float {
    sort($v);
    return round($v[(int) floor(($p / 100) * (count($v) - 1))], 3);
}
function dist(array $ms): array {
    return ['n' => count($ms), 'p50_ms' => pct($ms, 50), 'p95_ms' => pct($ms, 95), 'p99_ms' => pct($ms, 99), 'max_ms' => round(max($ms), 3)];
}

$random = rows('random_points.csv');
$box = rows('box_points.csv');
$refs = rows('reference_pins.csv');
$out = ['php' => PHP_VERSION, 'version' => $pdo->query('SELECT VERSION()')->fetchColumn(), 'variants' => []];

$variants = [
    'barangay medres, Cartesian' => ['bgy_medres', "ST_GeomFromText(?)", 'POINT(%s %s)'],
    'barangay hires, Cartesian' => ['bgy_hires', "ST_GeomFromText(?)", 'POINT(%s %s)'],
];
if ($isMysql) {
    $variants['barangay medres, SRID 4326'] = ['bgy_medres_geo', "ST_GeomFromText(?, 4326, 'axis-order=long-lat')", 'POINT(%s %s)'];
    $variants['barangay hires, SRID 4326'] = ['bgy_hires_geo', "ST_GeomFromText(?, 4326, 'axis-order=long-lat')", 'POINT(%s %s)'];
}

foreach ($variants as $label => [$table, $point, $fmt]) {
    $res = ['table' => $table];
    try {
        $sql = "SELECT code, city_code FROM {$table} WHERE ST_Contains(g, {$point}) LIMIT 3";
        $st = $pdo->prepare($sql);
        $lookup = function (string $lon, string $lat) use ($st, $fmt, $label) {
            return read($st, [sprintf($fmt, $lon, $lat)], $label);
        };
        // Plan
        $ex = $pdo->prepare("EXPLAIN {$sql}");
        $ex->execute([sprintf($fmt, $random[0]['lon'], $random[0]['lat'])]);
        $plan = $ex->fetch();
        $res['plan'] = ['type' => $plan['type'] ?? null, 'key' => $plan['key'] ?? null, 'rows' => $plan['rows'] ?? null, 'extra' => $plan['Extra'] ?? null];
        // Warm up, then measure.
        foreach (array_slice($random, 0, 50) as $p) { $lookup($p['lon'], $p['lat']); }
        $ms = [];
        $bgyOk = $cityOk = $none = $multi = 0;
        $wrong = [];
        foreach ($random as $p) {
            $t = hrtime(true);
            $hit = $lookup($p['lon'], $p['lat']);
            $ms[] = (hrtime(true) - $t) / 1e6;
            if (!$hit) { $none++; }
            if (count($hit) > 1) { $multi++; }
            $codes = array_column($hit, 'code');
            if (in_array($p['barangay'], $codes, true)) { $bgyOk++; } elseif (count($wrong) < 8) { $wrong[] = [$p['lon'], $p['lat'], $p['barangay'], $codes]; }
            if (in_array($p['city'], array_column($hit, 'city_code'), true)) { $cityOk++; }
        }
        $res['random'] = dist($ms) + ['barangay_correct' => $bgyOk, 'city_correct' => $cityOk, 'no_match' => $none, 'multiple' => $multi, 'sample_wrong' => $wrong];
        // The bounding box: sea, and the worst-case misses.
        $ms = [];
        $none = 0;
        foreach ($box as $p) {
            $t = hrtime(true);
            $hit = $lookup($p['lon'], $p['lat']);
            $ms[] = (hrtime(true) - $t) / 1e6;
            if (!$hit) { $none++; }
        }
        $res['box'] = dist($ms) + ['no_match' => $none];
        // Reference pins, whose truth did not come from these polygons.
        $b = $bTotal = $c = $cTotal = 0;
        $bAgree = $bAgreeTotal = 0;
        $misses = [];
        foreach ($refs as $r) {
            // The dataset writes PSGC codes as integers; the database holds all 10 digits.
            $r['expected_city_code'] = str_pad($r['expected_city_code'], 10, '0', STR_PAD_LEFT);
            if ($r['expected_barangay_code'] !== '') {
                $r['expected_barangay_code'] = str_pad($r['expected_barangay_code'], 10, '0', STR_PAD_LEFT);
            }
            $hit = $lookup($r['lon'], $r['lat']);
            $cityHit = in_array($r['expected_city_code'], array_column($hit, 'city_code'), true);
            $cTotal++;
            $c += $cityHit ? 1 : 0;
            if ($r['expected_barangay_code'] !== '') {
                $bTotal++;
                $ok = in_array($r['expected_barangay_code'], array_column($hit, 'code'), true);
                $b += $ok ? 1 : 0;
                if (str_contains($r['status'], 'agree')) { $bAgreeTotal++; $bAgree += $ok ? 1 : 0; }
                if (!$ok) { $misses[] = [$r['name'], $r['expected_barangay_code'], array_column($hit, 'code')]; }
            } elseif (!$cityHit) {
                $misses[] = [$r['name'], $r['expected_city_code'], array_column($hit, 'city_code')];
            }
        }
        $res['reference'] = ['city_correct' => $c, 'city_total' => $cTotal, 'barangay_correct' => $b, 'barangay_total' => $bTotal, 'barangay_two_source_correct' => $bAgree, 'barangay_two_source_total' => $bAgreeTotal, 'misses' => $misses];
    } catch (Throwable $e) {
        $res['error'] = $e->getMessage();
    }
    $out['variants'][$label] = $res;
}

// No index, to show what the index is worth. Few samples: this is slow.
try {
    $st = $pdo->prepare('SELECT code FROM bgy_medres IGNORE INDEX (g) WHERE ST_Contains(g, ST_GeomFromText(?)) LIMIT 3');
    $ms = [];
    foreach (array_slice($random, 100, 15) as $p) {
        $t = hrtime(true);
        read($st, [sprintf('POINT(%s %s)', $p['lon'], $p['lat'])], 'no index');
        $ms[] = (hrtime(true) - $t) / 1e6;
    }
    $out['no_index_medres'] = dist($ms);
} catch (Throwable $e) {
    $out['no_index_medres'] = ['error' => $e->getMessage()];
}

// City polygons directly, as the fallback when a barangay has no shape.
$st = $pdo->prepare('SELECT code FROM city_medres WHERE ST_Contains(g, ST_GeomFromText(?)) LIMIT 3');
$ms = [];
$ok = 0;
foreach ($random as $p) {
    $t = hrtime(true);
    $hit = read($st, [sprintf('POINT(%s %s)', $p['lon'], $p['lat'])], 'city medres');
    $ms[] = (hrtime(true) - $t) / 1e6;
    $ok += in_array($p['city'], array_column($hit, 'code'), true) ? 1 : 0;
}
$out['city_medres'] = dist($ms) + ['correct' => $ok];

// Distance: reports within 15 km of a point, index then exact.
$st = $pdo->prepare('SELECT id, ST_Distance_Sphere(pt, ST_GeomFromText(?)) AS m FROM spike_report
    WHERE MBRContains(ST_GeomFromText(?), pt) AND ST_Distance_Sphere(pt, ST_GeomFromText(?)) <= 15000');
$ms = [];
$found = [];
foreach (array_slice($random, 0, 500) as $p) {
    $x = (float) $p['lon'];
    $y = (float) $p['lat'];
    $dy = 15000 / 111320;
    $dx = $dy / max(0.2, cos(deg2rad($y)));
    $box = sprintf('POLYGON((%F %F,%F %F,%F %F,%F %F,%F %F))', $x-$dx,$y-$dy,$x+$dx,$y-$dy,$x+$dx,$y+$dy,$x-$dx,$y+$dy,$x-$dx,$y-$dy);
    $pt = sprintf('POINT(%s %s)', $p['lon'], $p['lat']);
    $t = hrtime(true);
    $rows = read($st, [$pt, $box, $pt], 'distance');
    $ms[] = (hrtime(true) - $t) / 1e6;
    $found[] = count($rows);
}
sort($found);
$ex = $pdo->prepare("EXPLAIN SELECT id FROM spike_report WHERE MBRContains(ST_GeomFromText(?), pt)");
$ex->execute([$box]);
$plan = $ex->fetch();
$out['distance_15km'] = dist($ms) + ['median_found' => $found[(int) (count($found) / 2)], 'max_found' => max($found), 'plan_key' => $plan['key'] ?? null, 'plan_type' => $plan['type'] ?? null];
// Check the arithmetic against a known distance: Manila to Cebu is about 570 km.
$out['distance_check_m'] = (float) $pdo->query("SELECT ST_Distance_Sphere(ST_GeomFromText('POINT(120.9842 14.5995)'), ST_GeomFromText('POINT(123.8854 10.3157)'))")->fetchColumn();

$out['tx'] = $useTx;
$out['read_errors'] = $errors;
echo json_encode($out, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);
