<?php
/**
 * Paws&Found 2.0 Phase 3: unit checks that need PHP itself (run inside the
 * API container; called by scripts/phase3_ai.py, which reseeds afterwards).
 *
 *   docker compose exec -T api php /app/scripts/phase3_units.php
 *
 *   MODE   AI_MODE defaults (development test, production off) and the URL
 *          test seams ignored in production
 *   LIVE   the live adapters against a local stub, without a real key: the
 *          request shape, one retry on 529, no retry on 400, timeout,
 *          refusal, malformed output, markup stripped, cache, daily budget
 *   VAL    validators: unknown species/colours dropped, markup removed,
 *          breed list capped, the numbers check for Ask Paws Data
 *   VIS    dHash, Hamming distance and the local descriptor
 *
 * Prints one line per check and exits non-zero on a failure.
 */

declare(strict_types=1);

$results = [];
function check(string $id, string $what, bool $ok, string $detail = ''): void
{
    global $results;
    $results[] = $ok;
    echo ($ok ? 'PASS' : 'FAIL') . "  {$id}  {$what}" . ($ok || $detail === '' ? '' : "  ({$detail})") . "\n";
}

// ---- MODE: separate processes, so each reads its own environment.
$mode = function (array $env): string {
    $cmd = '';
    foreach ($env as $k => $v) {
        $cmd .= $k . '=' . escapeshellarg($v) . ' ';
    }
    return trim((string) shell_exec($cmd . 'php -r ' . escapeshellarg(
        "require '/app/api/config.php'; echo AI_MODE, '|', AI_CLAUDE_URL_OVERRIDE === '' ? 'no-seam' : 'seam';")));
};
check('MODE-1', 'Development defaults to test mode', str_starts_with($mode(['APP_ENV' => 'development']), 'test|'));
check('MODE-2', 'Production defaults to off', str_starts_with($mode(['APP_ENV' => 'production']), 'off|'));
check('MODE-3', 'AI_MODE=live is respected', str_starts_with($mode(['APP_ENV' => 'development', 'AI_MODE' => 'live']), 'live|'));
check('MODE-4', 'An unknown AI_MODE falls back to the default', str_starts_with($mode(['APP_ENV' => 'development', 'AI_MODE' => 'yolo']), 'test|'));
check('MODE-5', 'The stub URL seam is ignored in production',
    str_ends_with($mode(['APP_ENV' => 'production', 'AI_CLAUDE_URL_OVERRIDE' => 'http://127.0.0.1:1/']), 'no-seam'));
$provider = function (array $env): string {
    $cmd = '';
    foreach ($env as $k => $v) {
        $cmd .= $k . '=' . escapeshellarg($v) . ' ';
    }
    return trim((string) shell_exec($cmd . 'php -r ' . escapeshellarg(
        "require '/app/api/config.php'; echo AI_TEXT_PROVIDER, '|', AI_TEXT_MODEL, '|', AI_GEMINI_URL_OVERRIDE === '' ? 'no-seam' : 'seam';")));
};
check('MODE-6', 'The text provider defaults to Claude Haiku', $provider(['APP_ENV' => 'development']) === 'anthropic|claude-haiku-5-5|no-seam');
check('MODE-7', 'AI_TEXT_PROVIDER=gemini picks Gemini and its default model',
    $provider(['APP_ENV' => 'development', 'AI_TEXT_PROVIDER' => 'gemini']) === 'gemini|gemini-3.5-flash-lite|no-seam');
check('MODE-8', 'An unknown provider falls back to Claude; the Gemini seam is ignored in production',
    str_starts_with($provider(['APP_ENV' => 'development', 'AI_TEXT_PROVIDER' => 'other']), 'anthropic|')
    && str_ends_with($provider(['APP_ENV' => 'production', 'AI_GEMINI_URL_OVERRIDE' => 'http://127.0.0.1:1/']), 'no-seam'));

// ---- LIVE: this process plays a live deployment pointed at the stub.
define('AI_MODE', 'live');
define('ANTHROPIC_API_KEY', 'stub-key-not-real-0123456789');
define('VOYAGE_API_KEY', 'stub-voyage-key-not-real');
define('GEMINI_API_KEY', 'stub-gemini-key-not-real');
define('AI_TIMEOUT_SECONDS', 2);
define('AI_DAILY_LIVE_CALLS', 1000);
define('AI_CLAUDE_URL_OVERRIDE', 'http://127.0.0.1:9911/claude');
define('AI_VOYAGE_URL_OVERRIDE', 'http://127.0.0.1:9911/voyage');
define('AI_GEMINI_URL_OVERRIDE', 'http://127.0.0.1:9911/gemini');
// Web Push (D14): a throwaway key made for this run only, never stored.
$pushKey = openssl_pkey_new(['private_key_type' => OPENSSL_KEYTYPE_EC, 'curve_name' => 'prime256v1']);
openssl_pkey_export($pushKey, $pushPem);
define('VAPID_PRIVATE_KEY', base64_encode($pushPem));
define('PUSH_URL_OVERRIDE', 'http://127.0.0.1:9911/push');
require '/app/api/ai.php';
require '/app/api/ask.php';
require '/app/api/ai_assist.php';

$stubDir = sys_get_temp_dir() . '/paws-ai-stub';
@mkdir($stubDir);
$server = proc_open(['php', '-S', '127.0.0.1:9911', '/app/scripts/phase3_stub.php'], [1 => ['file', '/dev/null', 'w'], 2 => ['file', '/dev/null', 'w']], $pipes);
usleep(400_000);
$scenario = function (string $name) use ($stubDir): void {
    file_put_contents("{$stubDir}/scenario", $name);
    file_put_contents("{$stubDir}/hits", '0');
    file_put_contents("{$stubDir}/requests.log", '');
};
$hits = fn () => (int) file_get_contents("{$stubDir}/hits");
$lastRequest = function () use ($stubDir): array {
    $lines = array_filter(explode("\n", (string) file_get_contents("{$stubDir}/requests.log")));
    return json_decode((string) end($lines), true) ?? [];
};
$schema = ['type' => 'object', 'properties' => ['answer' => ['type' => 'string']], 'required' => ['answer'], 'additionalProperties' => false];
$validate = fn (array $raw) => ($a = ai_text($raw['answer'] ?? null, 200)) === null ? null : ['answer' => $a];
$call = fn (string $q) => ai_claude_json('unit_test', 'unit-v1', 'System prompt for the unit test.',
    [['type' => 'text', 'text' => $q . ' ' . bin2hex(random_bytes(4))]], $schema, $validate, null, 100);

$scenario('claude_ok');
$r = $call('q1');
$req = $lastRequest();
check('LIVE-1', 'A valid answer comes back validated', $r['ok'] && $r['data']['answer'] === 'There were 18 lost reports.', json_encode($r));
check('LIVE-2', 'Request: key in x-api-key, anthropic-version 2026-10-21, model, json_schema output',
    ($req['headers']['x-api-key'] ?? '') === ANTHROPIC_API_KEY && ($req['headers']['anthropic-version'] ?? '') === '2026-10-21'
    && ($req['body']['model'] ?? '') === 'claude-haiku-5-5' && ($req['body']['output_config']['format']['type'] ?? '') === 'json_schema',
    json_encode($req['headers'] ?? []));
$row = db()->query('SELECT feature, mode, provider, model, prompt_version, outcome FROM ai_requests ORDER BY ai_request_id DESC LIMIT 1')->fetch();
check('LIVE-3', 'The call is logged: feature, live, anthropic, model, version, ok', $row['feature'] === 'unit_test'
    && $row['mode'] === 'live' && $row['provider'] === 'anthropic' && $row['model'] === 'claude-haiku-5-5' && $row['outcome'] === 'ok', json_encode($row));
check('LIVE-15', 'Provider-reported usage is recorded (tokens in and out)',
    db()->query('SELECT CONCAT(input_units, "/", output_units) FROM ai_requests ORDER BY ai_request_id DESC LIMIT 1')->fetchColumn() === '120/15');
$cols = db()->query("SELECT GROUP_CONCAT(column_name) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'ai_requests'")->fetchColumn();
check('LIVE-4', 'ai_requests has no column for prompts, answers, images or keys',
    !preg_match('/prompt_text|answer|content|image|key|body/i', (string) $cols), (string) $cols);

$fixed = [['type' => 'text', 'text' => 'the same question']];
$scenario('claude_ok');
$first = ai_claude_json('unit_test', 'unit-v1', 'S', $fixed, $schema, $validate, null, 100);
$second = ai_claude_json('unit_test', 'unit-v1', 'S', $fixed, $schema, $validate, null, 100);
check('LIVE-5', 'The same question twice reaches the provider once (cache)', $first['ok'] && $second['outcome'] === 'cached' && $hits() === 1,
    "hits {$hits()}, second {$second['outcome']}");

$scenario('claude_flaky');
$r = $call('q2');
check('LIVE-6', 'A 529 is retried once, then succeeds', $r['ok'] && $hits() === 2, "hits {$hits()}, {$r['outcome']}");
$scenario('claude_400');
$r = $call('q3');
check('LIVE-7', 'A 400 is not retried and fails cleanly', !$r['ok'] && $r['outcome'] === 'error' && $hits() === 1, "hits {$hits()}");
$scenario('claude_malformed');
$r = $call('q4');
check('LIVE-8', 'Prose instead of JSON is rejected, not guessed at', !$r['ok'] && $r['outcome'] === 'invalid_output');
$scenario('claude_refusal');
$r = $call('q5');
check('LIVE-9', 'A refusal is recorded as refused', !$r['ok'] && $r['outcome'] === 'refused');
$scenario('slow');
$started = microtime(true);
$r = $call('q6');
$took = microtime(true) - $started;
check('LIVE-10', 'A slow provider times out (2 s here) and fails cleanly', !$r['ok'] && $r['outcome'] === 'timeout' && $took < 7,
    sprintf('%s in %.1fs', $r['outcome'], $took));
$scenario('claude_markup');
$r = $call('q7');
check('LIVE-11', 'Markup in an answer is stripped (AI output is untrusted text)', $r['ok'] && !str_contains($r['data']['answer'], '<'), json_encode($r['data']));

$scenario('voyage_ok');
$vectors = ai_voyage_embed(['webp-bytes-1', 'webp-bytes-2', 'webp-bytes-3']);
$req = $lastRequest();
check('LIVE-12', 'Voyage: three images in one call, three 1024-d vectors, Bearer key, data URLs',
    count($vectors) === 3 && count($vectors[0]) === 1024 && $hits() === 1
    && ($req['headers']['authorization'] ?? '') === 'Bearer ' . VOYAGE_API_KEY
    && str_starts_with($req['body']['inputs'][0]['content'][0]['image_base64'] ?? '', 'data:image/webp;base64,'),
    count($vectors) . ' vectors');
$scenario('voyage_short');
check('LIVE-13', 'Voyage: a malformed vector is rejected', ai_voyage_embed(['webp-bytes-1']) === []);

// Budget: pretend the day's allowance is used up.
db()->exec("INSERT INTO ai_requests (feature, mode, provider, model, prompt_version, request_hash, outcome)
            SELECT 'unit_budget', 'live', 'anthropic', 'm', 'v', REPEAT('0', 64), 'ok' FROM information_schema.columns LIMIT 1000");
$scenario('claude_ok');
$r = $call('q8');
check('LIVE-14', 'Over the daily ceiling, no call is made', !$r['ok'] && $r['outcome'] === 'over_budget' && $hits() === 0, "hits {$hits()}");
db()->exec("DELETE FROM ai_requests WHERE feature = 'unit_budget'");

// ---- GEM: the Gemini adapter against the same stub, called directly (this
// process's provider is Claude; the setting only chooses which one runs).
$gem = fn (string $q, array $content = []) => ai_gemini_json('unit_test', 'unit-v1', 'System prompt for the unit test.',
    $content ?: [['type' => 'text', 'text' => $q . ' ' . bin2hex(random_bytes(4))]], $schema, $validate, null, 100);
$scenario('gemini_ok');
$r = $gem('g1', [['type' => 'image', 'source' => ['type' => 'base64', 'media_type' => 'image/webp', 'data' => base64_encode('webp-bytes')]],
                 ['type' => 'text', 'text' => 'Describe this pet ' . bin2hex(random_bytes(4))]]);
$req = $lastRequest();
check('GEM-1', 'Gemini: a valid answer comes back validated', $r['ok'] && $r['data']['answer'] === 'There were 18 lost reports.', json_encode($r));
check('GEM-2', 'Gemini request: key in x-goog-api-key (not the URL), system instruction, image as inlineData, JSON schema output',
    ($req['headers']['x-goog-api-key'] ?? '') === GEMINI_API_KEY && !str_contains((string) ($req['path'] ?? ''), 'key=')
    && ($req['body']['systemInstruction']['parts'][0]['text'] ?? '') === 'System prompt for the unit test.'
    && ($req['body']['contents'][0]['parts'][0]['inlineData']['mimeType'] ?? '') === 'image/webp'
    && ($req['body']['generationConfig']['responseMimeType'] ?? '') === 'application/json'
    && ($req['body']['generationConfig']['responseJsonSchema']['required'] ?? null) === ['answer'],
    json_encode(['path' => $req['path'] ?? null, 'config' => $req['body']['generationConfig'] ?? null]));
$row = db()->query('SELECT provider, outcome, CONCAT(input_units, "/", output_units) AS units FROM ai_requests ORDER BY ai_request_id DESC LIMIT 1')->fetch();
check('GEM-3', 'Gemini calls are logged as google, with the token counts it reports',
    $row['provider'] === 'google' && $row['outcome'] === 'ok' && $row['units'] === '130/12', json_encode($row));
$scenario('gemini_blocked');
$r = $gem('g2');
check('GEM-4', 'Gemini: a blocked prompt is recorded as refused', !$r['ok'] && $r['outcome'] === 'refused');
$scenario('gemini_safety');
$r = $gem('g3');
check('GEM-5', 'Gemini: a safety stop is recorded as refused', !$r['ok'] && $r['outcome'] === 'refused');
$scenario('gemini_malformed');
$r = $gem('g4');
check('GEM-6', 'Gemini: prose instead of JSON is rejected, not guessed at', !$r['ok'] && $r['outcome'] === 'invalid_output');
$scenario('gemini_flaky');
$r = $gem('g5');
check('GEM-7', 'Gemini: a 503 is retried once, then succeeds', $r['ok'] && $hits() === 2, "hits {$hits()}, {$r['outcome']}");

// Live Ask Paws Data with a model sentence that invents a number falls back to the template.
$facts = [['label' => 'Lost reports filed', 'value' => 18, 'unit' => null]];
$range = ['from' => '2026-11-01', 'to' => '2026-11-07'];
check('VAL-1', 'Numbers check: "18 lost reports" is supported by a fact of 18', ask_numbers_supported('There were 18 lost reports.', $facts, $range));
check('VAL-2', 'Numbers check: "19" is not', !ask_numbers_supported('There were 19 lost reports.', $facts, $range));
check('VAL-3', 'Numbers check: a computed percentage is not', !ask_numbers_supported('That is 50% more than before.', $facts, $range));
check('VAL-9', 'Numbers check: a date part on its own ("2026", "7") is not a fact (L-3)',
    !ask_numbers_supported('There were 2026 lost reports.', $facts, $range) && !ask_numbers_supported('There were 7 lost reports.', $facts, $range));
check('VAL-10', 'A draft answer that is a list, not an object, is rejected (Info-4)',
    ai_draft_validate([]) === null && ai_draft_validate(['species' => 'dog']) !== null);
check('VAL-4', 'Numbers check: the period\'s own dates are allowed', ask_numbers_supported('From 2026-11-01 to 2026-11-07: 18.', $facts, $range));

// ---- REV: fixes from the independent Phase 3 review.
require_once '/app/api/visual.php';
check('REV-1', 'Per-day AI assist limit and a visual-match limit exist (M-1)',
    (RATE_LIMITS['ai_assist_day'] ?? null) === [60, 86400] && isset(RATE_LIMITS['ai_visual']));
$subject = 'user:unit-' . bin2hex(random_bytes(3));
$firstRefused = null;
for ($i = 1; $i <= 61; $i++) {
    if (rate_limit_hit('ai_assist_day', $subject) !== null && $firstRefused === null) {
        $firstRefused = $i;
    }
}
check('REV-2', 'The 61st assist call in a day is refused, the first 60 are not (M-1)', $firstRefused === 61,
    'first refused: ' . var_export($firstRefused, true));
db()->exec("INSERT INTO ai_requests (feature, mode, provider, model, prompt_version, request_hash, outcome)
            VALUES ('embed','live','voyage','m','v',REPEAT('1',64),'error'), ('embed','live','voyage','m','v',REPEAT('2',64),'error'),
                   ('embed','live','voyage','m','v',REPEAT('3',64),'timeout')");
$scenario('voyage_ok');
check('REV-3', 'After 3 embedding failures in 15 minutes, no further embedding call is made (M-1)',
    ai_voyage_embed(['webp-bytes-9']) === [] && $hits() === 0, "hits {$hits()}");
db()->exec("DELETE FROM ai_requests WHERE feature = 'embed' AND model = 'm'");
$image = (int) db()->query("SELECT image_id FROM report_images WHERE image_path LIKE 'pet-%' ORDER BY image_id LIMIT 1")->fetchColumn();
db()->exec("DELETE FROM image_embeddings WHERE image_id = {$image}");
db()->exec("UPDATE report_images SET is_public = 0, content_sha256 = NULL, phash = NULL WHERE image_id = {$image}");
$scenario('voyage_ok');
visual_index([$image], 1);
$local = (int) db()->query("SELECT COUNT(*) FROM image_embeddings WHERE image_id = {$image} AND model = 'local-colour-layout-v1'")->fetchColumn();
check('REV-4', 'A private photo is fingerprinted locally but never sent to Voyage (L-1)', $hits() === 0 && $local === 1, "hits {$hits()}, local {$local}");
db()->exec("UPDATE report_images SET is_public = 1 WHERE image_id = {$image}");
$scenario('voyage_ok');
visual_index([$image], 1);
$ai = (int) db()->query("SELECT COUNT(*) FROM image_embeddings WHERE image_id = {$image} AND model = " . db()->quote(AI_EMBED_MODEL))->fetchColumn();
$traced = db()->query("SELECT user_id FROM ai_requests WHERE feature = 'embed' ORDER BY ai_request_id DESC LIMIT 1")->fetchColumn();
check('REV-5', 'A public photo is embedded once, and the call is traced to the account (M-1)', $hits() === 1 && $ai === 1 && (int) $traced === 1,
    "hits {$hits()}, vectors {$ai}, user {$traced}");

proc_terminate($server);

// ---- VAL: validators.
$v = ai_photo_validate(['is_animal_photo' => true, 'species' => 'dragon', 'primary_color' => 'brown', 'secondary_color' => 'Plaid',
    'size' => 'huge', 'coat' => '<b>short</b>', 'markings' => str_repeat('x', 500),
    'breed_resemblance' => [['name' => 'Aspin', 'mixed_type' => true], ['name' => 'Beagle', 'mixed_type' => false],
                            ['name' => 'Shih Tzu', 'mixed_type' => false], ['name' => 'Fourth', 'mixed_type' => false]]]);
check('VAL-5', 'Photo: unknown species and colour dropped, case fixed, size checked',
    $v['species'] === null && $v['primary_color'] === 'Brown' && $v['secondary_color'] === null && $v['size'] === null, json_encode($v));
check('VAL-6', 'Photo: markup stripped, length capped, at most three breeds',
    $v['coat'] === 'short' && mb_strlen($v['markings']) === 200 && count($v['breed_resemblance']) === 3);
check('VAL-7', 'Photo: an answer without is_animal_photo is rejected', ai_photo_validate(['species' => 'dog']) === null);
check('VAL-8', 'Ask route: a function and a decline together are cleaned, an empty route rejected',
    ask_route_validate(['function' => null, 'range' => '30d', 'decline' => null, 'causal' => false]) === null
    && ask_route_validate(['function' => 'drop_tables', 'range' => '30d', 'decline' => 'out_of_scope', 'causal' => false])['function'] === null);

// ---- VIS: fingerprints.
require_once '/app/api/visual.php';
$a = imagecreatetruecolor(200, 150);
for ($x = 0; $x < 200; $x++) {
    imageline($a, $x, 0, $x, 149, imagecolorallocate($a, $x, 255 - $x, 120));
}
$b = imagescale($a, 400, 300);
$c = imagecreatetruecolor(200, 150);
imagefill($c, 0, 0, imagecolorallocate($c, 20, 20, 200));
imagefilledellipse($c, 60, 75, 80, 80, imagecolorallocate($c, 250, 250, 20));
check('VIS-1', 'dHash: a resized copy is within 6 bits; a different picture is not',
    visual_hamming(visual_dhash($a), visual_dhash($b)) <= 6 && visual_hamming(visual_dhash($a), visual_dhash($c)) > 6,
    visual_hamming(visual_dhash($a), visual_dhash($b)) . ' / ' . visual_hamming(visual_dhash($a), visual_dhash($c)));
$va = visual_local_vector($a);
check('VIS-2', 'Local descriptor: a resized copy scores higher than a different picture',
    ai_cosine($va, visual_local_vector($b)) > 0.98 && ai_cosine($va, visual_local_vector($c)) < ai_cosine($va, visual_local_vector($b)),
    sprintf('%.3f vs %.3f', ai_cosine($va, visual_local_vector($b)), ai_cosine($va, visual_local_vector($c))));
check('VIS-3', 'Vectors survive packing to float32 and back', abs(ai_cosine($va, ai_unpack_vector(ai_pack_vector($va))) - 1) < 1e-5);

// ---- SRCH: search by meaning (api/search_assistant.php) ---------------------
require_once '/app/api/search_assistant.php';
$v = ai_vocabulary();
$r = search_rules('brown dog with a red collar lost near Marikina last week', $v);
check('SRCH-1', 'Rules: lost, dog, Brown (not the colour of the collar), Marikina, 7 days, "collar"',
    $r === ['report_type' => 'lost', 'species' => 'dog', 'color' => 'Brown', 'size' => null, 'city' => 'Marikina', 'within_days' => 7, 'keyword' => 'collar'],
    json_encode($r));
$r = search_rules('nakita ko ang pusang itim kahapon sa Makati', $v);
check('SRCH-2', 'Rules, Filipino: found, cat, Black, Makati, 7 days',
    $r['report_type'] === 'found' && $r['species'] === 'cat' && $r['color'] === 'Black' && $r['city'] === 'Makati' && $r['within_days'] === 7,
    json_encode($r));
$r = search_rules('where did everyone go', $v);
check('SRCH-3', 'Rules: a sentence with no pet details sets nothing', array_filter($r) === [], json_encode($r));
$q = 'small white dog lost in Pasig';
$r = search_validate(['report_type' => 'lost', 'species' => 'unicorn', 'color' => 'Plaid', 'size' => 'huge',
    'city' => 'Cebu', 'within_days' => 3, 'keyword' => 'microchip'], $q, $v);
check('SRCH-4', 'Validate: an unknown species, colour, size, an unwritten place, an odd day count and an unwritten keyword are all dropped',
    $r === ['report_type' => 'lost', 'species' => null, 'color' => null, 'size' => null, 'city' => null, 'within_days' => null, 'keyword' => null],
    json_encode($r));
$r = search_validate(['report_type' => 'found', 'species' => 'Dog', 'color' => 'white', 'size' => 'small',
    'city' => 'City of Pasig', 'within_days' => 30, 'keyword' => '<b>white</b>'], $q, $v);
check('SRCH-5', 'Validate: list values matched without case, "City of" taken off, markup stripped',
    $r['species'] === 'dog' && $r['color'] === 'White' && $r['city'] === 'Pasig' && $r['within_days'] === 30 && $r['keyword'] === 'white',
    json_encode($r));
check('SRCH-6', 'Validate: an answer without the filter fields is rejected', search_validate(['answer' => 'x'], $q, $v) === null);

// ---- PUSH: Web Push (api/push.php) ----------------------------------------
$ok = ['https://fcm.googleapis.com/fcm/send/abc', 'https://updates.push.services.mozilla.com/wpush/v2/abc',
    'https://web.push.apple.com/QAbc', 'https://wns2-sg2p.notify.windows.com/w/?token=abc'];
$bad = ['http://fcm.googleapis.com/fcm/send/abc', 'https://example.com/push', 'https://fcm.googleapis.com.evil.test/x',
    'https://user@fcm.googleapis.com/x', 'https://fcm.googleapis.com:8443/x', 'https://notfcm.googleapis.com.evil/x', 42];
check('PUSH-1', 'Endpoints: only https addresses of the four push services are accepted',
    array_filter($ok, fn ($u) => push_clean_endpoint($u) === null) === [] && array_filter($bad, fn ($u) => push_clean_endpoint($u) !== null) === []);
$public = base64_decode(strtr(push_public_key(), '-_', '+/') . '==');
check('PUSH-2', 'The public key is an uncompressed P-256 point (65 bytes, 0x04 first)', strlen($public) === 65 && ord($public[0]) === 4);
// Verify the token with OpenSSL: back from JWT's r||s to DER first.
$jwt = push_vapid_jwt('https://fcm.googleapis.com');
[$h, $c, $sig] = explode('.', $jwt);
$raw = base64_decode(strtr($sig, '-_', '+/') . str_repeat('=', (4 - strlen($sig) % 4) % 4));
$int = function (string $n): string { $n = ltrim($n, chr(0)); if ($n === '' || ord($n[0]) & 0x80) { $n = chr(0) . $n; } return chr(2) . chr(strlen($n)) . $n; };
$der = $int(substr($raw, 0, 32)) . $int(substr($raw, 32));
$der = chr(0x30) . chr(strlen($der)) . $der;
$claims = json_decode(base64_decode(strtr($c, '-_', '+/')), true);
check('PUSH-3', 'VAPID token: ES256 signature verifies; audience, subject and a 12-hour expiry',
    strlen($raw) === 64 && openssl_verify("{$h}.{$c}", $der, openssl_pkey_get_details(push_private_key())['key'], OPENSSL_ALGO_SHA256) === 1
    && $claims['aud'] === 'https://fcm.googleapis.com' && str_starts_with($claims['sub'], 'mailto:')
    && $claims['exp'] > time() + 11 * 3600 && $claims['exp'] <= time() + 12 * 3600);
$server = proc_open(['php', '-S', '127.0.0.1:9911', '/app/scripts/phase3_stub.php'], [1 => ['file', '/dev/null', 'w'], 2 => ['file', '/dev/null', 'w']], $pipes);
usleep(400_000);
$scenario('push_ok');
$status = push_send('https://fcm.googleapis.com/fcm/send/unit');
$req = $lastRequest();
check('PUSH-4', 'A push is empty, carries the VAPID header and a TTL, and reports the status',
    $status === 201 && str_starts_with($req['headers']['authorization'] ?? '', 'vapid t=') && str_contains($req['headers']['authorization'], ', k=' . push_public_key())
    && ($req['headers']['ttl'] ?? '') === '86400' && $req['body'] === null, json_encode([$status, $req['headers']['ttl'] ?? null]));
$owner = (int) db()->query("SELECT user_id FROM users WHERE role = 'user' ORDER BY user_id LIMIT 1")->fetchColumn();
db()->prepare('DELETE FROM push_subscriptions WHERE user_id = :u')->execute([':u' => $owner]);
db()->prepare('INSERT INTO push_subscriptions (user_id, endpoint, endpoint_hash) VALUES (:u, :e, :h)')
    ->execute([':u' => $owner, ':e' => 'https://fcm.googleapis.com/fcm/send/unit-gone', ':h' => hash('sha256', 'https://fcm.googleapis.com/fcm/send/unit-gone')]);
$scenario('push_gone');
push_notify_user($owner);
$left = (int) db()->query("SELECT COUNT(*) FROM push_subscriptions WHERE endpoint = 'https://fcm.googleapis.com/fcm/send/unit-gone'")->fetchColumn();
proc_terminate($server);
check('PUSH-5', 'A browser the push service says is gone (410) is forgotten', $hits() === 1 && $left === 0, "hits {$hits()}, left {$left}");
$seam = trim((string) shell_exec("APP_ENV=production PUSH_URL_OVERRIDE='http://127.0.0.1:1/' php -r " . escapeshellarg(
    "require '/app/api/config.php'; echo PUSH_URL_OVERRIDE === '' ? 'no-seam' : 'seam';")));
check('PUSH-6', 'The push stub seam is ignored in production', $seam === 'no-seam', $seam);

// ---- SAVE: saved searches (api/saved_searches.php, migration 018) --------
require_once '/app/api/saved_searches.php';
$clean = saved_search_clean(['report_type' => 'FOUND', 'species' => 'Dog', 'size' => 'huge', 'color' => 'brown', 'city' => ' <b>Makati</b> ', 'q' => 'x']);
check('SAVE-1', 'Cleaning: list values matched without case, unknown values and unknown filters dropped, markup removed',
    $clean === ['city' => 'Makati', 'color' => 'Brown', 'report_type' => 'found', 'species' => 'dog'], json_encode($clean));
check('SAVE-2', 'Cleaning: nothing usable is refused (null), not saved as "everything"',
    saved_search_clean(['size' => 'huge', 'city' => '']) === null && saved_search_clean('x') === null);
$report = ['report_type' => 'found', 'species' => 'dog', 'size' => 'medium', 'primary_color' => 'Black', 'secondary_color' => 'Brown', 'city' => 'City of Makati'];
check('SAVE-3', 'Fits: every set filter must hold; the colour may be either colour; the city is matched inside the place name',
    saved_search_fits(['report_type' => 'found', 'color' => 'brown', 'city' => 'makati'], $report)
    && !saved_search_fits(['report_type' => 'lost'], $report)
    && !saved_search_fits(['species' => 'cat'], $report)
    && !saved_search_fits(['city' => 'Pasig'], $report)
    && !saved_search_fits(['size' => 'small'], $report));
check('SAVE-4', 'Label reads as one line', saved_search_label(['report_type' => 'found', 'species' => 'dog', 'city' => 'Makati']) === 'Found · dog · Makati');

// ---- SMS: text alerts, simulated (api/sms.php, migration 019, D16) -------
check('SMS-1', 'Only a usable number gives last four digits',
    sms_last4('+63 917 555 0101') === '0101' && sms_last4('0917-555-0101') === '0101' && sms_last4('12345') === null && sms_last4(null) === null);
$smsUser = (int) db()->query("SELECT user_id FROM users WHERE contact_number IS NOT NULL AND role = 'user' ORDER BY user_id LIMIT 1")->fetchColumn();
$texts = fn () => (int) db()->query("SELECT COUNT(*) FROM sms_messages WHERE user_id = {$smsUser}")->fetchColumn();
db()->prepare('UPDATE users SET sms_alerts = 0 WHERE user_id = :u')->execute([':u' => $smsUser]);
$before = $texts();
sms_queue_user($smsUser, 'match_suggested', 'A possible match was found');
check('SMS-2', 'Texts are off until the person turns them on', $texts() === $before);
db()->prepare('UPDATE users SET sms_alerts = 1 WHERE user_id = :u')->execute([':u' => $smsUser]);
sms_queue_user($smsUser, 'status_changed', 'A possible match is no longer open');
check('SMS-3', 'A kind that is not worth a text sends none, even when texts are on', $texts() === $before);
sms_queue_user($smsUser, 'match_suggested', 'A possible match was found');
$last = db()->query("SELECT status, body, to_last4 FROM sms_messages WHERE user_id = {$smsUser} ORDER BY sms_message_id DESC LIMIT 1")->fetch();
check('SMS-4', 'With texts on, a possible match is stored as simulated, with the title only and the last four digits',
    $texts() === $before + 1 && $last['status'] === 'simulated' && $last['body'] === 'Paws&Found: A possible match was found. Open Paws&Found to see it.'
    && strlen($last['to_last4']) === 4, json_encode($last));
db()->prepare('UPDATE users SET sms_alerts = 0 WHERE user_id = :u')->execute([':u' => $smsUser]);
db()->exec("DELETE FROM sms_messages WHERE user_id = {$smsUser}");

// ---- SMS-A: the Android gateway (sms.php, SMS_DRIVER=android) -------------
// Its own process, so the Android settings apply without touching this one.
$android = function (string $code): string {
    $env = 'SMS_DRIVER=android SMS_GATEWAY_URL=http://127.0.0.1:9911 SMS_GATEWAY_USER=unit SMS_GATEWAY_PASSWORD=unit-pass '
         . 'SMS_ALLOWED_NUMBERS=' . escapeshellarg('+63 917 555 0101, 09998887777') . ' ';
    return trim((string) shell_exec($env . 'php -r ' . escapeshellarg("require '/app/api/helpers.php'; " . $code)));
};
check('SMS-A1', 'Philippine numbers are read in either form; others are not',
    $android("echo json_encode([sms_e164('0917 555 0101'), sms_e164('+63-917-555-0101'), sms_e164('12345')]);") === '["+639175550101","+639175550101",null]');
check('SMS-A2', 'Only a number on the allowed list gets a real text',
    $android("echo json_encode([sms_number_allowed('09175550101'), sms_number_allowed('+639998887777'), sms_number_allowed('09170000000')]);") === '[true,true,false]');
check('SMS-A3', 'With the simulated driver no number is allowed a real text', sms_number_allowed('09175550101') === false);
$server = proc_open(['php', '-S', '127.0.0.1:9911', '/app/scripts/phase3_stub.php'], [1 => ['file', '/dev/null', 'w'], 2 => ['file', '/dev/null', 'w']], $pipes);
usleep(400_000);
$scenario('push_ok');
$sent = $android("echo sms_send_android('+639175550101', 'Paws&Found: A possible match was found. Open Paws&Found to see it.') ? 'yes' : 'no';");
$req = $lastRequest();
proc_terminate($server);
check('SMS-A4', 'A real text is POST /message with Basic auth, textMessage.text and phoneNumbers, as the app expects',
    $sent === 'yes' && ($req['path'] ?? '') === '/message' && str_starts_with($req['headers']['authorization'] ?? '', 'Basic ')
    && ($req['body']['phoneNumbers'] ?? null) === ['+639175550101'] && str_starts_with($req['body']['textMessage']['text'] ?? '', 'Paws&Found:'),
    json_encode([$sent, $req['path'] ?? null]));

// ---- HLP-G: Ask Paws general advice (help_assistant.php, 5 Dec 2026) -------
require_once '/app/api/help_assistant.php';
$ids = ['matching-score', 'account-locked'];
$v = help_general_validate(['answer' => 'From Help.', 'kind' => 'help', 'sources' => ['matching-score', 'made-up']], $ids);
check('HLP-G1', 'A Help answer keeps only sources that were sent', $v['kind'] === 'help' && $v['covered'] === true && $v['sources'] === ['matching-score']);
$v = help_general_validate(['answer' => 'Sounds right.', 'kind' => 'help', 'sources' => ['made-up']], $ids);
check('HLP-G2', 'An answer that cites no Help passage is not presented as from Help', $v['kind'] === 'general' && $v['covered'] === false && $v['sources'] === []);
$v = help_general_validate(['answer' => 'Keep the gate closed.', 'kind' => 'general', 'sources' => ['matching-score']], $ids);
check('HLP-G3', 'General advice and site questions Help does not cover carry no Help links',
    $v['sources'] === [] && help_general_validate(['answer' => 'Not in Help.', 'kind' => 'not_covered', 'sources' => []], $ids)['kind'] === 'not_covered');
check('HLP-G4', 'An unknown kind or an empty answer is refused',
    help_general_validate(['answer' => 'x', 'kind' => 'diagnosis', 'sources' => []], $ids) === null
    && help_general_validate(['answer' => '', 'kind' => 'general', 'sources' => []], $ids) === null);

// ---- PBX: where the pet is in a photo (migration 020, 5 Dec 2026) ----------
require_once '/app/api/visual.php';
check('PBX-1', 'A detector box is kept as four fractions; anything else is dropped, not refused',
    photo_pet_box('0.1,0.2,0.5,0.6') === '0.1000,0.2000,0.5000,0.6000'
    && photo_pet_box('') === null && photo_pet_box('0.1,0.2,0.5') === null && photo_pet_box('a,b,c,d') === null
    && photo_pet_box('0.8,0,0.5,0.5') === null && photo_pet_box('-0.1,0,0.5,0.5') === null && photo_pet_box(['x']) === null);
$img = imagecreatetruecolor(200, 100);
$crop = visual_crop($img, ['x' => '0.25', 'y' => '0.2', 'width' => '0.5', 'height' => '0.5']);
check('PBX-2', 'The crop is the box plus a tenth of it on each side, inside the photo',
    $crop !== null && imagesx($crop) === 120 && imagesy($crop) === 60, $crop ? imagesx($crop) . 'x' . imagesy($crop) : 'null');
check('PBX-3', 'No box, or a box under 5% of a side, keeps the whole photo',
    visual_crop($img, null) === null && visual_crop($img, ['x' => 0, 'y' => 0, 'width' => 0.02, 'height' => 0.5]) === null);

// ---- HNT: the visual hint bar learned from coordinators (5 Dec 2026) -------
$mk = fn (array $yes, array $no) => array_merge(array_map(fn ($s) => ['similarity' => $s, 'confirmed' => true], $yes),
                                                 array_map(fn ($s) => ['similarity' => $s, 'confirmed' => false], $no));
$h = visual_hint_learned($mk([90, 88, 80, 79], [60, 55, 50, 45, 40, 70]));
check('HNT-1', 'Too few confirmed matches: the default bar, and it says so', $h['bar'] === VISUAL_HINT_AI && $h['learned'] === false);
$h = visual_hint_learned($mk([92, 88, 81, 78, 77, 76], [74, 60, 55, 50, 45]));
check('HNT-2', 'Enough decisions: the lowest bar where 4 in 5 reaching it were confirmed', $h['bar'] === 70 && $h['learned'] === true, json_encode($h));
$h = visual_hint_learned($mk([92, 90, 88, 86, 84], [83, 82, 81, 80, 79]));
check('HNT-3', 'Look-alikes rejected in the low 80s push the bar up', $h['bar'] === 83 && $h['learned'] === true, json_encode($h));
$h = visual_hint_learned($mk([60, 58, 55, 50, 45], [99, 98, 97, 96, 70]));
check('HNT-4', 'If no bar in range is right 4 times in 5, the default stays', $h['bar'] === VISUAL_HINT_AI && $h['learned'] === false, json_encode($h));

// ---- DRA-R: the draft's word rules (found in the live check, 3 Dec 2026) --
$d1 = ai_draft_rules('May nakita akong brown na aso malapit sa SM Makati, may pulang collar', '2026-12-03');
$d2 = ai_draft_rules('itim at puting pusa, red harness', '2026-12-03');
check('DRA-R1', 'A colour right before an accessory ("pulang collar", "red harness") is not the animal\'s; real colours kept',
    ($d1['primaryColor']['value'] ?? null) === 'Brown' && !isset($d1['secondaryColor'])
    && ($d2['primaryColor']['value'] ?? null) === 'Black' && ($d2['secondaryColor']['value'] ?? null) === 'White',
    json_encode([$d1['secondaryColor'] ?? null, $d2['secondaryColor'] ?? null]));

$failed = count(array_filter($results, fn ($ok) => !$ok));
echo "\n" . (count($results) - $failed) . '/' . count($results) . " passed\n";
exit($failed === 0 ? 0 : 1);
