<?php
/**
 * A stand-in for the Anthropic, Gemini and Voyage APIs, for scripts/phase3_units.php
 * only. Run with PHP's built-in server on 127.0.0.1; never deployed.
 *
 * The scenario comes from a control file the test writes before each call;
 * every request's headers and body are appended to a log the test reads.
 */
$dir = sys_get_temp_dir() . '/paws-ai-stub';
@mkdir($dir);
$scenario = trim((string) @file_get_contents("{$dir}/scenario"));
$body = file_get_contents('php://input');
file_put_contents("{$dir}/requests.log", json_encode([
    'path' => $_SERVER['REQUEST_URI'],
    'headers' => array_change_key_case(getallheaders(), CASE_LOWER),
    'body' => json_decode($body, true),
]) . "\n", FILE_APPEND);

$hits = (int) @file_get_contents("{$dir}/hits") + 1;
file_put_contents("{$dir}/hits", (string) $hits);

header('content-type: application/json');
$text = fn (string $t) => json_encode(['content' => [['type' => 'text', 'text' => $t]], 'stop_reason' => 'end_turn',
    'usage' => ['input_tokens' => 120, 'output_tokens' => 15]]);

switch ($scenario) {
    case 'claude_ok':
        echo $text(json_encode(['answer' => 'There were 18 lost reports.']));
        break;
    case 'claude_markup':
        echo $text(json_encode(['answer' => '<img src=x onerror=alert(1)>There were 18 lost reports.']));
        break;
    case 'claude_malformed':
        echo $text('Sure! Here is the JSON you asked for: {answer: 18');
        break;
    case 'claude_flaky':
        if ($hits === 1) {
            http_response_code(529);
            header('retry-after: 0');
            echo json_encode(['type' => 'error', 'error' => ['type' => 'overloaded_error']]);
            break;
        }
        echo $text(json_encode(['answer' => 'Recovered after one retry.']));
        break;
    case 'claude_400':
        http_response_code(400);
        echo json_encode(['type' => 'error', 'error' => ['type' => 'invalid_request_error']]);
        break;
    case 'claude_refusal':
        echo json_encode(['content' => [], 'stop_reason' => 'refusal']);
        break;
    case 'slow':
        sleep(4);
        echo $text(json_encode(['answer' => 'too late']));
        break;
    case 'gemini_ok':
    case 'gemini_flaky':
        if ($scenario === 'gemini_flaky' && $hits === 1) {
            http_response_code(503);
            echo json_encode(['error' => ['code' => 503, 'status' => 'UNAVAILABLE']]);
            break;
        }
        echo json_encode(['candidates' => [['content' => ['role' => 'model', 'parts' => [['text' => json_encode(['answer' => 'There were 18 lost reports.'])]]],
            'finishReason' => 'STOP']], 'usageMetadata' => ['promptTokenCount' => 130, 'candidatesTokenCount' => 12, 'totalTokenCount' => 142]]);
        break;
    case 'gemini_blocked':
        echo json_encode(['promptFeedback' => ['blockReason' => 'SAFETY']]);
        break;
    case 'gemini_safety':
        echo json_encode(['candidates' => [['content' => ['parts' => []], 'finishReason' => 'SAFETY']]]);
        break;
    case 'gemini_malformed':
        echo json_encode(['candidates' => [['content' => ['parts' => [['text' => 'Sure! {answer: 18']]], 'finishReason' => 'STOP']]]);
        break;
    case 'voyage_ok':
        $inputs = json_decode($body, true)['inputs'] ?? [];
        $data = [];
        foreach ($inputs as $i => $_) {
            $vector = [];
            for ($d = 0; $d < 1024; $d++) {
                $vector[] = sin($d + $i) / 32;
            }
            $data[] = ['object' => 'embedding', 'embedding' => $vector, 'index' => $i];
        }
        echo json_encode(['object' => 'list', 'data' => $data, 'model' => 'voyage-multimodal-3.5']);
        break;
    case 'voyage_short':
        echo json_encode(['object' => 'list', 'data' => [['embedding' => [0.1, 0.2], 'index' => 0]]]);
        break;
    case 'push_ok':
        http_response_code(201);
        echo '{}';
        break;
    case 'push_gone':
        http_response_code(410);
        echo '{}';
        break;
    default:
        http_response_code(500);
        echo '{}';
}
