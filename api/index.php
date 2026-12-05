<?php
/**
 * Paws&Found API — the front controller.
 *
 * Every request reaches this file (see .htaccess) and is dispatched by its
 * first path segment. Deliberately a small, readable router rather than a
 * framework: about thirty lines, and a member can trace any request through it
 * during the defence.
 *
 *   GET    /api/reports           list, with search, filters, sorting, paging
 *   GET    /api/reports/12        one report with photos, location and history
 *   POST   /api/auth/login        sign in
 *   POST   /api/auth/logout       sign out
 *   GET    /api/auth/me           who am I
 *   POST   /api/reports/12/photos  attach photographs to a report
 *   GET    /api/categories        species list
 *   GET    /api/reference/cities?area=…  a list the report form chooses from
 *   PATCH  /api/reports/12/publication  approve, reject, resubmit, remove
 *   GET    /api/drafts           your saved drafts
 *   POST   /api/activity/page-view  the page a signed-in browser opened
 *   GET    /api/logs/sessions    sign-ins, IPs, browsers (administrators)
 */

declare(strict_types=1);

require_once __DIR__ . '/helpers.php';

send_cors_headers();

// Every request that changes something must carry this session's CSRF token.
// Checked here, once, rather than inside each handler — so an endpoint added
// later is protected by existing rather than by somebody remembering to add a
// line to it. Reads pass straight through.
verify_csrf();

// Work out the path relative to this API, whatever folder it is installed in.
// .htaccess passes it as ?_route=..., and the query string fallback keeps the
// API usable if mod_rewrite is ever unavailable.
$route = $_GET['_route'] ?? '';
$segments = array_values(array_filter(explode('/', trim((string) $route, '/')), fn ($s) => $s !== ''));

$resource = $segments[0] ?? '';
$identifier = $segments[1] ?? null;
// A third segment, for the one route that needs it: /reports/12/photos.
$sub = $segments[2] ?? null;
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

// That is the *only* route with a third segment. Every other handler takes
// just the resource and the identifier, so without this check a third segment
// was silently dropped and the request answered as though it had not been
// typed: GET /matches/1/claims returned the match, and GET /users/1/password
// returned the user. A URL that does not exist has to say so.
if (count($segments) > 3 || ($sub !== null && $resource !== 'reports')) {
    json_error('No such endpoint.', 404);
}

// Fail closed (V2 Phase 1). A production deployment missing a secret, or with
// a development default still in place, answers 503 to everything but /health
// rather than running insecurely. The server log names the settings; the
// response does not, so a visitor learns nothing about the configuration.
$configProblems = config_problems();
if ($configProblems !== []) {
    error_log('[pawsandfound] refusing requests, configuration incomplete: ' . implode('; ', $configProblems));
    if ($resource !== 'health') {
        json_error('This service is not configured correctly yet. Please try again later.', 503, ['code' => 'misconfigured']);
    }
}

try {
    switch ($resource) {
        case '':
            json_response([
                'name' => 'Paws&Found API',
                'endpoints' => ['/health', '/config', '/auth', '/reports', '/matches', '/notifications', '/users', '/categories', '/reference', '/drafts', '/moderation', '/activity', '/logs'],
            ]);

        // A platform health check, and the first thing to curl after a deploy.
        // Deliberately says almost nothing: whether the database answers, and
        // nothing about versions, hosts or paths. A health endpoint that
        // reports the PHP version is a reconnaissance endpoint.
        case 'health':
            if ($configProblems !== []) {
                json_response(['status' => 'misconfigured'], 503);
            }
            try {
                db()->query('SELECT 1');
                json_response(['status' => 'ok', 'database' => 'ok']);
            } catch (Throwable) {
                json_response(['status' => 'degraded', 'database' => 'unreachable'], 503);
            }

            // no break — json_response() exits.

        // What the browser is allowed to know about how this server is set
        // up. Public on purpose and deliberately tiny: a site key is meant to
        // be in the page, and everything else here would be reconnaissance.
        //
        // Served at run time rather than baked into the build, so the same
        // image runs in front of a Turnstile site or without one, and the
        // deployment does not need a rebuild to change it.
        case 'config':
            json_response(['data' => [
                'turnstile_enabled' => TURNSTILE_ENABLED,
                'turnstile_site_key' => TURNSTILE_ENABLED ? TURNSTILE_SITE_KEY : null,
                // live, test or off (V2 Phase 3): whether to offer AI help. Never a key.
                'ai_mode' => AI_MODE,
                // Which service reads a photo or words in live mode, named so
                // the form's privacy note is true whichever is configured.
                'ai_provider' => AI_MODE === 'live' ? (AI_TEXT_PROVIDER === 'gemini' ? 'Google Gemini' : 'Anthropic Claude') : null,
                // Web Push (D14): the public half of the VAPID pair, or null when off.
                'push_public_key' => push_enabled() ? push_public_key() : null,
            ]]);

            // no break — json_response() exits.

        case 'auth':
            require __DIR__ . '/auth.php';
            handle_auth($method, $identifier);

        case 'reports':
            require __DIR__ . '/reports.php';
            handle_reports($method, $identifier, $sub);

        case 'matches':
            require __DIR__ . '/matches.php';
            handle_matches($method, $identifier);

        case 'push':
            handle_push($method, $identifier);

        case 'sms':
            handle_sms($method, $identifier);

        case 'saved-searches':
            require __DIR__ . '/saved_searches.php';
            handle_saved_searches($method, $identifier);

        case 'notifications':
            require __DIR__ . '/notifications.php';
            handle_notifications($method, $identifier);

        case 'users':
            require __DIR__ . '/users.php';
            handle_users($method, $identifier);

        case 'categories':
            require __DIR__ . '/categories.php';
            handle_categories($method, $identifier);

        // Colours, breeds, provinces and cities: the lists the report form and
        // Explore choose from (Correction 3).
        case 'reference':
            require __DIR__ . '/reference.php';
            handle_reference($method, $identifier);

        // Unfinished reports, private to their author (Correction 4).
        case 'drafts':
            require __DIR__ . '/drafts.php';
            handle_drafts($method, $identifier);

        case 'moderation':
            require __DIR__ . '/moderation.php';
            handle_moderation($method, $identifier);

        // The page a signed-in browser opened, and the administrators' log
        // viewer (Correction 5).
        case 'activity':
            require __DIR__ . '/logs.php';
            handle_activity($method, $identifier);

        // AI assistance (V2 Phase 3): suggestions, Ask Paws Data, feedback.
        case 'ai':
            require __DIR__ . '/ai_assist.php';
            handle_ai($method, $identifier);

        // Reporting & Analytics Center (V2 Phase 2).
        case 'analytics':
            require __DIR__ . '/analytics.php';
            handle_analytics($method, $identifier);

        case 'logs':
            require __DIR__ . '/logs.php';
            handle_logs($method, $identifier);

        default:
            json_error('No such endpoint.', 404);
    }
} catch (PDOException $exception) {
    // The real message goes to the server log, never to the browser: it would
    // otherwise disclose table names and query structure.
    error_log('[pawsandfound] ' . $exception->getMessage());
    json_error('The server could not complete that request.', 500);
}
