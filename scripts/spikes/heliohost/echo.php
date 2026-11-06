<?php
/**
 * Phase 0.5 request echo, deployed as api/index.php (behind V1's own
 * api/.htaccess) and api-fixed/index.php (behind the adjusted one). It reports
 * how a request arrived: method, route, and whether the body was readable.
 * It never echoes the body itself, headers, cookies or addresses.
 */
declare(strict_types=1);

const PROBE_TOKEN = '__PROBE_TOKEN__';

$given = (string) ($_GET['token'] ?? $_SERVER['HTTP_X_PROBE_TOKEN'] ?? '');
if (strlen(PROBE_TOKEN) < 20 || str_starts_with(PROBE_TOKEN, '__') || !hash_equals(PROBE_TOKEN, $given)) {
    http_response_code(404);
    exit;
}

$method = $_SERVER['REQUEST_METHOD'];
if ($method === 'OPTIONS') {
    header('Allow: GET, POST, PUT, PATCH, DELETE, OPTIONS');
}
$body = (string) file_get_contents('php://input');
$json = json_decode($body, true);
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
echo json_encode([
    'served_by' => basename(__DIR__) . '/index.php',
    'method' => $method,
    'route' => $_GET['_route'] ?? null,
    'query_kept' => isset($_GET['keep']) ? $_GET['keep'] : null,
    'content_type' => $_SERVER['CONTENT_TYPE'] ?? null,
    'body_bytes' => strlen($body),
    'body_sha256' => $body === '' ? null : hash('sha256', $body),
    'json_keys' => is_array($json) ? array_keys($json) : null,
    'form_keys' => array_keys($_POST),
], JSON_UNESCAPED_SLASHES);
