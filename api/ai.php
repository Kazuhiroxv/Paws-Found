<?php
/**
 * The AI boundary (V2 Phase 3A). Every call to a hosted model goes through
 * this file; features never talk to a provider themselves.
 *
 *   feature (ai_assist.php, visual.php, ask.php)
 *        -> ai_model_json() / ai_voyage_embed()      this file
 *             -> ai_claude_json() or ai_gemini_json(), by AI_TEXT_PROVIDER
 *        -> ai_http_post()                           one HTTPS adapter
 *        -> Anthropic Messages API or Gemini API / Voyage AI
 *
 * MODES (AI_MODE, api/config.php)
 *   live  hosted models, with the keys from the environment
 *   test  no network: every feature answers from its non-AI path (pixel
 *         analysis, Taglish word rules, keyword routing, a local image
 *         descriptor). What the demo and the test suites run on.
 *   off   no AI and no stand-ins for it; the app works as it did in V1/V2.
 *
 * RULES (docs/v2/DECISIONS.md)
 *   - An answer is a suggestion. Nothing here writes report data.
 *   - Output is constrained by a JSON schema and validated again here; an
 *     answer that fails validation is dropped, never repaired by guessing.
 *   - Keys stay on the server and are never logged. ai_requests records the
 *     feature, model, prompt version, outcome and latency, not the content.
 *   - The same question is asked once (ai_cache by request hash); calls are
 *     capped per account (RATE_LIMITS) and per day (AI_DAILY_LIVE_CALLS);
 *     one retry, only for errors the provider says are temporary.
 */

declare(strict_types=1);

require_once __DIR__ . '/helpers.php';
require_once __DIR__ . '/tokens.php';

const AI_CLAUDE_URL = 'https://api.anthropic.com/v1/messages';
const AI_CLAUDE_VERSION = '2026-10-21';
const AI_VOYAGE_URL = 'https://api.voyageai.com/v1/multimodalembeddings';
const AI_GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models/%s:generateContent';

function ai_mode(): string
{
    return AI_MODE;
}

/** Whether AI features show at all (test counts: it is the stand-in path). */
function ai_enabled(): bool
{
    return AI_MODE !== 'off';
}

function ai_require_enabled(): void
{
    if (!ai_enabled()) {
        json_error('AI assistance is switched off. Everything else works as usual.', 503, ['code' => 'ai_off']);
    }
}

function ai_hash(array $parts): string
{
    // Keyed with the server secret, so a stored hash cannot be matched against
    // guessed texts by someone who only has the database (review L-2).
    return hash_hmac('sha256', json_encode($parts, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE), RATE_LIMIT_SECRET);
}

function ai_cache_get(string $hash): ?array
{
    $statement = db()->prepare('SELECT response_json FROM ai_cache WHERE request_hash = :h');
    $statement->execute([':h' => $hash]);
    $json = $statement->fetchColumn();
    $data = is_string($json) ? json_decode($json, true) : null;

    return is_array($data) ? $data : null;
}

function ai_cache_put(string $hash, string $feature, string $model, string $version, array $data): void
{
    db()->prepare(
        'INSERT INTO ai_cache (request_hash, feature, model, prompt_version, response_json)
         VALUES (:h, :f, :m, :v, :j) ON DUPLICATE KEY UPDATE response_json = VALUES(response_json)'
    )->execute([':h' => $hash, ':f' => $feature, ':m' => $model, ':v' => $version,
                ':j' => json_encode($data, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)]);
}

/** Record one call. Returns its id, which the page sends back with what the person accepted. */
function ai_log(string $feature, string $provider, string $model, string $version, string $hash,
                string $outcome, ?int $latencyMs, ?int $userId, ?int $inputUnits = null, ?int $outputUnits = null): int
{
    db()->prepare(
        'INSERT INTO ai_requests (feature, mode, provider, model, prompt_version, request_hash, outcome, latency_ms,
                                  input_units, output_units, user_id)
         VALUES (:f, :mode, :p, :m, :v, :h, :o, :l, :in, :out, :u)'
    )->execute([':f' => $feature, ':mode' => AI_MODE === 'live' ? 'live' : 'test', ':p' => $provider,
                ':m' => $model, ':v' => $version, ':h' => $hash, ':o' => $outcome, ':l' => $latencyMs,
                ':in' => $inputUnits, ':out' => $outputUnits, ':u' => $userId]);

    return (int) db()->lastInsertId();
}

/** Live calls made today (UTC day) that reached a provider. */
function ai_budget_left(): int
{
    $used = (int) db()->query(
        "SELECT COUNT(*) FROM ai_requests WHERE mode = 'live' AND provider <> 'local'
            AND outcome NOT IN ('cached', 'over_budget', 'fallback') AND created_at >= UTC_DATE()"
    )->fetchColumn();

    return max(0, AI_DAILY_LIVE_CALLS - $used);
}

/** Live calls of one feature that failed in the last `$minutes` minutes. */
function ai_recent_failures(string $feature, int $minutes): int
{
    $statement = db()->prepare(
        "SELECT COUNT(*) FROM ai_requests WHERE feature = :f AND mode = 'live' AND provider <> 'local'
            AND outcome IN ('error', 'timeout') AND created_at >= UTC_TIMESTAMP() - INTERVAL :m MINUTE"
    );
    $statement->execute([':f' => $feature, ':m' => $minutes]);

    return (int) $statement->fetchColumn();
}

/**
 * POST JSON over HTTPS. One retry, only for 429, 5xx/529 and a dropped
 * connection, after the provider's retry-after (capped at 2 s). Returns
 * [status, decoded body or null, milliseconds, error code or null].
 */
function ai_http_post(string $url, array $headers, array $body, int $timeoutSeconds): array
{
    $started = hrtime(true);
    $payload = json_encode($body, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    for ($attempt = 1; $attempt <= 2; $attempt++) {
        $retryAfter = 0;
        $curl = curl_init($url);
        curl_setopt_array($curl, [
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => $payload,
            CURLOPT_HTTPHEADER => array_merge(['content-type: application/json'], $headers),
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CONNECTTIMEOUT => 5,
            CURLOPT_TIMEOUT => $timeoutSeconds,
            CURLOPT_HEADERFUNCTION => function ($c, string $line) use (&$retryAfter) {
                if (stripos($line, 'retry-after:') === 0) {
                    $retryAfter = (int) trim(substr($line, 12));
                }
                return strlen($line);
            },
        ]);
        $raw = curl_exec($curl);
        $status = (int) curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
        $errno = curl_errno($curl);
        curl_close($curl);

        $temporary = $errno !== 0 || $status === 429 || $status >= 500;
        if (!$temporary || $attempt === 2) {
            $ms = (int) ((hrtime(true) - $started) / 1_000_000);
            if ($errno === CURLE_OPERATION_TIMEDOUT) {
                return [0, null, $ms, 'timeout'];
            }
            if ($errno !== 0) {
                return [0, null, $ms, 'network'];
            }
            $decoded = is_string($raw) ? json_decode($raw, true) : null;
            return [$status, is_array($decoded) ? $decoded : null, $ms, $status >= 200 && $status < 300 ? null : 'http_' . $status];
        }
        usleep(min(2, max(0, $retryAfter)) * 1_000_000 + 300_000);
    }

    return [0, null, 0, 'network'];   // not reached
}

/**
 * Ask the configured text provider (AI_TEXT_PROVIDER) for JSON that matches
 * `$schema`. Features call this, never a provider directly, so switching
 * between Claude and Gemini is a setting. Both adapters take the same
 * arguments, apply the same cache, budget, validation and logging, and return
 * the same shape.
 *
 * @param array $content  Content blocks in the Messages API shape (text and
 *                        base64 image); the Gemini adapter translates them.
 */
function ai_model_json(string $feature, string $version, string $system, array $content, array $schema,
                       callable $validate, ?int $userId, int $maxTokens = 1024, bool $cache = true): array
{
    return AI_TEXT_PROVIDER === 'gemini'
        ? ai_gemini_json($feature, $version, $system, $content, $schema, $validate, $userId, $maxTokens, $cache)
        : ai_claude_json($feature, $version, $system, $content, $schema, $validate, $userId, $maxTokens, $cache);
}

/**
 * Ask Claude for JSON that matches `$schema`, and check it with `$validate`
 * (which returns the cleaned answer or null). Live mode only; the caller
 * decides what its non-AI path is.
 *
 * @param array $content  Messages API content blocks (text, image).
 * @return array{ok: bool, data: ?array, outcome: string, request_id: int}
 */
function ai_claude_json(string $feature, string $version, string $system, array $content, array $schema,
                        callable $validate, ?int $userId, int $maxTokens = 1024, bool $cache = true): array
{
    $model = AI_TEXT_MODEL;
    $hash = ai_hash([$model, $version, $system, $content, $schema]);
    $cached = $cache ? ai_cache_get($hash) : null;
    if ($cached !== null) {
        return ['ok' => true, 'data' => $cached, 'outcome' => 'cached',
                'request_id' => ai_log($feature, 'anthropic', $model, $version, $hash, 'cached', 0, $userId)];
    }
    $usage = [null, null];
    $fail = function (string $outcome, ?int $ms = null) use (&$usage, $feature, $model, $version, $hash, $userId) {
        return ['ok' => false, 'data' => null, 'outcome' => $outcome,
                'request_id' => ai_log($feature, 'anthropic', $model, $version, $hash, $outcome, $ms, $userId, ...$usage)];
    };
    if (ANTHROPIC_API_KEY === '') {
        return $fail('error');
    }
    if (ai_budget_left() <= 0) {
        return $fail('over_budget');
    }

    [$status, $body, $ms, $error] = ai_http_post(AI_CLAUDE_URL_OVERRIDE ?: AI_CLAUDE_URL, [
        'x-api-key: ' . ANTHROPIC_API_KEY,
        'anthropic-version: ' . AI_CLAUDE_VERSION,
    ], [
        'model' => $model,
        'max_tokens' => $maxTokens,
        'system' => $system,
        'messages' => [['role' => 'user', 'content' => $content]],
        'output_config' => ['format' => ['type' => 'json_schema', 'schema' => $schema]],
    ], AI_TIMEOUT_SECONDS);

    if ($error === 'timeout') {
        return $fail('timeout', $ms);
    }
    if ($error !== null || !is_array($body)) {
        error_log("[pawsandfound] ai {$feature}: {$error}");   // status only; never the key or the content
        return $fail('error', $ms);
    }
    $usage = [isset($body['usage']['input_tokens']) ? (int) $body['usage']['input_tokens'] : null,
              isset($body['usage']['output_tokens']) ? (int) $body['usage']['output_tokens'] : null];
    if (($body['stop_reason'] ?? '') === 'refusal') {
        return $fail('refused', $ms);
    }
    $text = '';
    foreach ($body['content'] ?? [] as $block) {
        if (($block['type'] ?? '') === 'text') {
            $text .= (string) ($block['text'] ?? '');
        }
    }
    $decoded = json_decode($text, true);
    $clean = is_array($decoded) ? $validate($decoded) : null;
    if ($clean === null) {
        return $fail('invalid_output', $ms);
    }
    if ($cache) {
        ai_cache_put($hash, $feature, $model, $version, $clean);
    }

    return ['ok' => true, 'data' => $clean, 'outcome' => 'ok',
            'request_id' => ai_log($feature, 'anthropic', $model, $version, $hash, 'ok', $ms, $userId, ...$usage)];
}

/**
 * The same contract as ai_claude_json(), against Google's Gemini API
 * (generateContent). The Messages-shaped content is translated to Gemini
 * parts; the schema goes in as JSON Schema (responseJsonSchema) with a JSON
 * response type, and the answer is validated here exactly as Claude's is.
 *
 * The key travels in the x-goog-api-key header, not the URL, so it can never
 * end up in a proxy or server log. A blocked prompt or a safety stop is
 * recorded as refused. Built against the published reference and a local
 * stub; not yet run against the real service.
 */
function ai_gemini_json(string $feature, string $version, string $system, array $content, array $schema,
                        callable $validate, ?int $userId, int $maxTokens = 1024, bool $cache = true): array
{
    $model = AI_TEXT_MODEL;
    $hash = ai_hash(['gemini', $model, $version, $system, $content, $schema]);
    $cached = $cache ? ai_cache_get($hash) : null;
    if ($cached !== null) {
        return ['ok' => true, 'data' => $cached, 'outcome' => 'cached',
                'request_id' => ai_log($feature, 'google', $model, $version, $hash, 'cached', 0, $userId)];
    }
    $usage = [null, null];
    $fail = function (string $outcome, ?int $ms = null) use (&$usage, $feature, $model, $version, $hash, $userId) {
        return ['ok' => false, 'data' => null, 'outcome' => $outcome,
                'request_id' => ai_log($feature, 'google', $model, $version, $hash, $outcome, $ms, $userId, ...$usage)];
    };
    if (GEMINI_API_KEY === '') {
        return $fail('error');
    }
    if (ai_budget_left() <= 0) {
        return $fail('over_budget');
    }

    $parts = [];
    foreach ($content as $block) {
        if (($block['type'] ?? '') === 'text') {
            $parts[] = ['text' => (string) $block['text']];
        } elseif (($block['type'] ?? '') === 'image' && ($block['source']['type'] ?? '') === 'base64') {
            $parts[] = ['inlineData' => ['mimeType' => (string) $block['source']['media_type'],
                                         'data' => (string) $block['source']['data']]];
        }
    }
    $url = AI_GEMINI_URL_OVERRIDE ?: sprintf(AI_GEMINI_URL, rawurlencode($model));
    [$status, $body, $ms, $error] = ai_http_post($url, ['x-goog-api-key: ' . GEMINI_API_KEY], [
        'systemInstruction' => ['parts' => [['text' => $system]]],
        'contents' => [['role' => 'user', 'parts' => $parts]],
        'generationConfig' => [
            'responseMimeType' => 'application/json',
            'responseJsonSchema' => $schema,
            'maxOutputTokens' => $maxTokens,
        ],
    ], AI_TIMEOUT_SECONDS);

    if ($error === 'timeout') {
        return $fail('timeout', $ms);
    }
    if ($error !== null || !is_array($body)) {
        error_log("[pawsandfound] ai {$feature} (gemini): {$error}");   // status only; never the key or the content
        return $fail('error', $ms);
    }
    $usage = [isset($body['usageMetadata']['promptTokenCount']) ? (int) $body['usageMetadata']['promptTokenCount'] : null,
              isset($body['usageMetadata']['candidatesTokenCount']) ? (int) $body['usageMetadata']['candidatesTokenCount'] : null];
    $candidate = $body['candidates'][0] ?? null;
    $blocked = ['SAFETY', 'BLOCKLIST', 'PROHIBITED_CONTENT', 'SPII', 'IMAGE_SAFETY', 'IMAGE_PROHIBITED_CONTENT', 'RECITATION'];
    if (!empty($body['promptFeedback']['blockReason']) || in_array($candidate['finishReason'] ?? '', $blocked, true)) {
        return $fail('refused', $ms);
    }
    $text = '';
    foreach ($candidate['content']['parts'] ?? [] as $part) {
        if (isset($part['text']) && empty($part['thought'])) {
            $text .= (string) $part['text'];
        }
    }
    $decoded = json_decode($text, true);
    $clean = is_array($decoded) ? $validate($decoded) : null;
    if ($clean === null) {
        return $fail('invalid_output', $ms);
    }
    if ($cache) {
        ai_cache_put($hash, $feature, $model, $version, $clean);
    }

    return ['ok' => true, 'data' => $clean, 'outcome' => 'ok',
            'request_id' => ai_log($feature, 'google', $model, $version, $hash, 'ok', $ms, $userId, ...$usage)];
}

/**
 * Voyage image embeddings for a batch of WebP images, in one call. Returns
 * index => vector for the ones that came back valid; [] on any failure.
 * Live mode only.
 */
function ai_voyage_embed(array $webps, ?int $userId = null): array
{
    $model = AI_EMBED_MODEL;
    $hash = ai_hash([$model, 'image', array_map(fn ($w) => hash('sha256', $w), $webps)]);
    // After repeated failures, stop asking for a while rather than paying for
    // the same failure on every page view (review M-1).
    if (AI_MODE === 'live' && ai_recent_failures('embed', 15) >= 3) {
        return [];
    }
    if (AI_MODE !== 'live' || VOYAGE_API_KEY === '' || ai_budget_left() <= 0) {
        ai_log('embed', 'voyage', $model, 'v1', $hash, VOYAGE_API_KEY === '' ? 'error' : 'over_budget', null, $userId);
        return [];
    }
    [$status, $body, $ms, $error] = ai_http_post(AI_VOYAGE_URL_OVERRIDE ?: AI_VOYAGE_URL,
        ['authorization: Bearer ' . VOYAGE_API_KEY],
        ['model' => $model, 'input_type' => 'document',
         'inputs' => array_map(fn ($w) => ['content' => [['type' => 'image_base64',
             'image_base64' => 'data:image/webp;base64,' . base64_encode($w)]]], array_values($webps))],
        AI_TIMEOUT_SECONDS);
    $vectors = [];
    foreach (is_array($body['data'] ?? null) ? $body['data'] : [] as $item) {
        $vector = $item['embedding'] ?? null;
        $index = $item['index'] ?? null;
        if (is_int($index) && is_array($vector) && count($vector) >= 64 && count($vector) <= 2048
            && array_reduce($vector, fn ($carry, $v) => $carry && is_numeric($v), true)) {
            $vectors[$index] = array_map('floatval', $vector);
        }
    }
    $ok = $error === null && count($vectors) === count($webps);
    ai_log('embed', 'voyage', $model, 'v1', $hash, $ok ? 'ok' : ($error === 'timeout' ? 'timeout' : 'error'), $ms, $userId,
        isset($body['usage']['total_tokens']) ? (int) $body['usage']['total_tokens'] : null);

    return $ok ? $vectors : [];
}

// ----------------------------------------------------------------- vectors

function ai_pack_vector(array $vector): string
{
    return pack('g*', ...$vector);
}

function ai_unpack_vector(string $binary): array
{
    return array_values(unpack('g*', $binary));
}

function ai_normalise(array $vector): array
{
    $norm = sqrt(array_sum(array_map(fn ($v) => $v * $v, $vector)));
    return $norm > 0 ? array_map(fn ($v) => $v / $norm, $vector) : $vector;
}

/** Cosine similarity of two vectors of the same model, -1..1. */
function ai_cosine(array $a, array $b): float
{
    $dot = 0.0; $na = 0.0; $nb = 0.0;
    foreach ($a as $i => $x) {
        $y = $b[$i] ?? 0.0;
        $dot += $x * $y; $na += $x * $x; $nb += $y * $y;
    }
    return $na > 0 && $nb > 0 ? $dot / sqrt($na * $nb) : 0.0;
}

// --------------------------------------------------------------- validation

/** A string from AI output: trimmed, single-line, no markup, at most $max characters; or null. */
function ai_text(mixed $value, int $max): ?string
{
    if (!is_string($value)) {
        return null;
    }
    $text = trim(preg_replace('/\s+/u', ' ', strip_tags($value)) ?? '');
    if ($text === '') {
        return null;
    }
    return mb_substr($text, 0, $max);
}

/** One of `$allowed` (case-insensitive), or null. */
function ai_choice(mixed $value, array $allowed): ?string
{
    if (!is_string($value)) {
        return null;
    }
    foreach ($allowed as $option) {
        if (strcasecmp($option, trim($value)) === 0) {
            return $option;
        }
    }
    return null;
}

/** The species codes and colour names the form accepts, from the database. */
function ai_vocabulary(): array
{
    static $vocabulary = null;
    if ($vocabulary === null) {
        $vocabulary = [
            'species' => db()->query('SELECT category_code FROM pet_categories ORDER BY category_code')->fetchAll(PDO::FETCH_COLUMN),
            'colours' => db()->query('SELECT colour_name FROM pet_colours ORDER BY sort_order')->fetchAll(PDO::FETCH_COLUMN),
        ];
    }
    return $vocabulary;
}

/**
 * POST /api/ai/feedback {request_id, accepted: all|some|none}: what the
 * person did with a suggestion. Only their own requests; nothing else changes.
 */
function ai_feedback(array $user): never
{
    $body = request_body();
    $id = (int) ($body['request_id'] ?? 0);
    $accepted = ai_choice($body['accepted'] ?? null, ['all', 'some', 'none']);
    if ($id < 1 || $accepted === null) {
        json_error("Give 'request_id' and 'accepted' (all, some or none).", 422);
    }
    $statement = db()->prepare('UPDATE ai_requests SET accepted = :a WHERE ai_request_id = :id AND user_id = :u');
    $statement->execute([':a' => $accepted, ':id' => $id, ':u' => (int) $user['user_id']]);
    json_response(['data' => ['recorded' => $statement->rowCount() === 1]]);
}
