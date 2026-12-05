<?php
/**
 * Paws&Found API — configuration.
 *
 * One file holds every setting the API needs, so there is exactly one place to
 * look when something is pointing at the wrong database or the wrong origin.
 *
 * WHERE THE VALUES COME FROM
 *
 * Everything below is a default for a developer's laptop. A deployed copy
 * overrides what it needs in `api/config.local.php`, which is NOT in git —
 * a hosted database password has no business in a public repository, and a
 * classmate cloning this should not have to undo somebody else's credentials
 * before the project runs.
 *
 * Copy `config.example.php` to `config.local.php` on the server and fill it in.
 * Anything it does not define keeps the default from this file.
 *
 * NOTE on the port: this XAMPP installation runs MySQL on 3307, not the usual
 * 3306, because a separate MySQL 8.0 Windows service holds 3306. Most machines
 * — and every host — use 3306, which is why it is worth overriding rather than
 * assuming.
 */

declare(strict_types=1);

// Read first, so every default below can step aside for it.
$localConfig = __DIR__ . '/config.local.php';
if (is_file($localConfig)) {
    require_once $localConfig;
}

/**
 * `production` or `development`. Set to production in config.local.php on a
 * deployed copy: it is what switches PHP's error display off and the session
 * cookie's Secure flag on.
 */
defined('APP_ENV') || define('APP_ENV', getenv('APP_ENV') ?: 'development');

/**
 * Read a setting from the environment, falling back to a default.
 *
 * A hosted container has no config.local.php — credentials arrive as
 * environment variables, which is what keeps them out of the image and out of
 * git. Railway's MySQL service publishes MYSQLHOST, MYSQLPORT and the rest, so
 * both spellings are accepted and the deployment needs no variable mapping.
 *
 * Order: config.local.php (already loaded above) wins, then the environment,
 * then the local default. So a developer's machine behaves exactly as it did
 * before — nothing is set, so nothing changes.
 */
function env_setting(string $name, string $alias, string|int $fallback): string|int
{
    foreach ([$name, $alias] as $key) {
        $value = getenv($key);
        if ($value !== false && $value !== '') {
            return $value;
        }
    }

    return $fallback;
}

defined('DB_HOST') || define('DB_HOST', env_setting('DB_HOST', 'MYSQLHOST', '127.0.0.1'));
defined('DB_PORT') || define('DB_PORT', (int) env_setting('DB_PORT', 'MYSQLPORT', 3307));
defined('DB_NAME') || define('DB_NAME', env_setting('DB_NAME', 'MYSQLDATABASE', 'pawsandfound'));
defined('DB_USER') || define('DB_USER', env_setting('DB_USER', 'MYSQLUSER', 'root'));
// XAMPP's default is an empty password. A deployed one never is, and never
// lives in this file — it arrives as MYSQL_ROOT_PASSWORD or MYSQLPASSWORD.
defined('DB_PASS') || define('DB_PASS', env_setting('DB_PASS', 'MYSQLPASSWORD', ''));

/**
 * Where the React development server runs. The browser will not send or accept
 * cookies across origins unless the server names the origin exactly — a
 * wildcard is not allowed once credentials are involved, which is why this is a
 * fixed list rather than '*'.
 *
 * A deployed copy serves the built site and the API from the SAME origin, so
 * none of this applies there and the list stays empty. That is the whole
 * reason for deploying them together: no cross-origin requests means no CORS
 * to get wrong, and no third-party cookie rules to fall foul of.
 */
defined('ALLOWED_ORIGINS') || define('ALLOWED_ORIGINS', [
    'http://localhost:5173',
    'http://127.0.0.1:5173',
]);

/** Rows per page when a request does not ask for a specific size. */
defined('DEFAULT_PAGE_SIZE') || define('DEFAULT_PAGE_SIZE', 9);
defined('MAX_PAGE_SIZE') || define('MAX_PAGE_SIZE', 50);

/**
 * How many times a sign-in may fail before the account is locked and an
 * administrator has to unlock it.
 *
 * Counted per email address in the `login_attempts` table, so the count
 * survives a browser refresh, a new browser and a different device — it is not
 * kept in the session, which the person failing to sign in controls.
 */
defined('MAX_LOGIN_ATTEMPTS') || define('MAX_LOGIN_ATTEMPTS', 3);

/**
 * Roles limited to one signed-in session at a time: signing in again ends the
 * previous one. Customers are not limited (api/auth.php, auth_login()).
 */
const PRIVILEGED_ROLES = ['staff', 'admin'];

/**
 * The date the privacy notice last changed.
 *
 * Stored against each agreement in `privacy_consents`, so a change to the
 * wording can be told apart from the version somebody actually agreed to.
 * Change this whenever src/pages/public/PrivacyPage.jsx changes in a way that
 * alters what people are agreeing to.
 */
// -----------------------------------------------------------------------------
// Where this application answers
//
// Every link in an email is built from this. Never a hard-coded localhost or
// Railway hostname: a verification link that points at the wrong host is a
// verification link nobody can use.
// -----------------------------------------------------------------------------
defined('APP_URL') || define('APP_URL', rtrim(
    (string) env_setting('APP_URL', 'RAILWAY_PUBLIC_DOMAIN_URL', 'http://localhost/pawsandfound'),
    '/'
));

// -----------------------------------------------------------------------------
// Mail
//
// 'smtp'    a real server. What production uses.
// 'log'     development: the subject goes to the PHP error log and nothing is
//           sent. Honest, because nothing claims otherwise.
// 'capture' tests: the whole message is written to a file the test harness
//           reads, so a verification link can be followed without an SMTP
//           server and without any endpoint that hands out tokens.
//
// The default is 'log' rather than 'smtp' so a developer with no mail server
// is not met with an error on their first registration. APP_ENV=production
// overrides it below: a deployed site that silently logs instead of sending is
// exactly the fake-delivery behaviour this must not have.
// -----------------------------------------------------------------------------
defined('MAIL_TRANSPORT') || define('MAIL_TRANSPORT', env_setting(
    'MAIL_TRANSPORT',
    'MAIL_TRANSPORT',
    APP_ENV === 'production' ? 'smtp' : 'log'
));

defined('MAIL_HOST') || define('MAIL_HOST', (string) env_setting('MAIL_HOST', 'MAIL_HOST', ''));
defined('MAIL_PORT') || define('MAIL_PORT', (int) env_setting('MAIL_PORT', 'MAIL_PORT', 587));
defined('MAIL_USERNAME') || define('MAIL_USERNAME', (string) env_setting('MAIL_USERNAME', 'MAIL_USERNAME', ''));
defined('MAIL_PASSWORD') || define('MAIL_PASSWORD', (string) env_setting('MAIL_PASSWORD', 'MAIL_PASSWORD', ''));
defined('MAIL_FROM_ADDRESS') || define('MAIL_FROM_ADDRESS', (string) env_setting('MAIL_FROM_ADDRESS', 'MAIL_FROM_ADDRESS', ''));
defined('MAIL_FROM_NAME') || define('MAIL_FROM_NAME', (string) env_setting('MAIL_FROM_NAME', 'MAIL_FROM_NAME', 'Paws&Found'));
// 'starttls' (port 587) or 'tls' (implicit, port 465).
defined('MAIL_ENCRYPTION') || define('MAIL_ENCRYPTION', (string) env_setting('MAIL_ENCRYPTION', 'MAIL_ENCRYPTION', 'starttls'));

// Brevo's HTTPS transactional API, used when MAIL_TRANSPORT is 'brevo_api'.
// It exists because Railway's trial plan blocks outbound SMTP: port 587 times
// out from the container, port 443 does not. The key is read here and used in
// one request header in api/mail.php. It is never sent to the browser — GET
// /api/config returns the Turnstile site key and nothing else.
defined('BREVO_API_KEY') || define('BREVO_API_KEY', (string) env_setting('BREVO_API_KEY', 'BREVO_API_KEY', ''));
defined('MAIL_TIMEOUT') || define('MAIL_TIMEOUT', 15);
defined('MAIL_CAPTURE_DIR') || define('MAIL_CAPTURE_DIR', sys_get_temp_dir() . '/pawsandfound-mail');

// -----------------------------------------------------------------------------
// One-time links
//
// Long enough to be useful, short enough that a forwarded or logged link stops
// working. A verification link is a day because people read email the next
// morning; a reset link is an hour because it replaces a password.
// -----------------------------------------------------------------------------
defined('TOKEN_TTL_EMAIL_VERIFICATION') || define('TOKEN_TTL_EMAIL_VERIFICATION', 86400);
defined('TOKEN_TTL_PASSWORD_RESET') || define('TOKEN_TTL_PASSWORD_RESET', 3600);
defined('TOKEN_TTL_EMAIL_CHANGE') || define('TOKEN_TTL_EMAIL_CHANGE', 86400);

// -----------------------------------------------------------------------------
// Rate limits
//
// Different from the three-attempt account lock, which protects one account
// from guessing. These protect the system from somebody registering a thousand
// accounts, or using the reset form as a mailing service.
//
// Each is [attempts, seconds].
// -----------------------------------------------------------------------------
defined('RATE_LIMITS') || define('RATE_LIMITS', [
    'register' => [5, 3600],
    'resend_verification' => [3, 900],
    'forgot_password' => [3, 3600],
    // Per signed-in account (V2 Phase 1). Generous for a person reporting
    // their own pets; a script filing hundreds of reports is stopped.
    'report_create' => [10, 3600],
    'report_photos' => [20, 3600],
    'report_edit' => [30, 3600],
    // V2 Phase 3: each AI call can cost money. Per signed-in account.
    'ai_assist' => [20, 3600],
    // ...and per day, so one account cannot use up AI_DAILY_LIVE_CALLS for
    // everybody (Phase 3 security review M-1).
    'ai_assist_day' => [60, 86400],
    'ai_ask' => [30, 3600],
    // The Help assistant is open to visitors, so it is counted per network
    // address instead of per account.
    'ai_help' => [15, 3600],
    // Search by meaning on Explore: open to visitors too, per network address.
    'ai_search' => [20, 3600],
    // Visual matches and review hints: they decode photos and, in live mode,
    // may call the embedding provider.
    'ai_visual' => [60, 3600],
]);

// -----------------------------------------------------------------------------
// AI (V2 Phase 3). Keys come only from the environment (or config.local.php)
// and stay on the server: never VITE_*, never the bundle, never a log.
//
//   AI_MODE  live  hosted models (Claude or Gemini for text and photos, Voyage
//                  for image embeddings); needs the chosen text provider's key
//                  and VOYAGE_API_KEY
//            test  no network; every AI feature answers from its non-AI path.
//                  The development default.
//            off   no AI features at all. The production default until the
//                  team turns it on.
// -----------------------------------------------------------------------------
defined('AI_MODE') || define('AI_MODE', (function (): string {
    $mode = strtolower((string) getenv('AI_MODE'));
    if (in_array($mode, ['live', 'test', 'off'], true)) {
        return $mode;
    }
    return APP_ENV === 'production' ? 'off' : 'test';
})());
// Which provider answers the text-and-photo features (suggestions, Ask Paws
// Data): anthropic (Claude, paid) or gemini (Google, has a free tier whose
// inputs Google may use to improve its products: demonstration data only).
defined('AI_TEXT_PROVIDER') || define('AI_TEXT_PROVIDER',
    strtolower((string) getenv('AI_TEXT_PROVIDER')) === 'gemini' ? 'gemini' : 'anthropic');
defined('ANTHROPIC_API_KEY') || define('ANTHROPIC_API_KEY', (string) (getenv('ANTHROPIC_API_KEY') ?: ''));
defined('GEMINI_API_KEY') || define('GEMINI_API_KEY', (string) (getenv('GEMINI_API_KEY') ?: ''));
defined('VOYAGE_API_KEY') || define('VOYAGE_API_KEY', (string) (getenv('VOYAGE_API_KEY') ?: ''));
// The models, in one place and overridable from the environment, so a
// provider's renamed or newer model is a setting, not a code change.
defined('AI_TEXT_MODEL') || define('AI_TEXT_MODEL', (string) (getenv('AI_TEXT_MODEL')
    ?: (AI_TEXT_PROVIDER === 'gemini' ? 'gemini-3.5-flash-lite' : 'claude-haiku-5-5')));
defined('AI_EMBED_MODEL') || define('AI_EMBED_MODEL', (string) (getenv('AI_EMBED_MODEL') ?: 'voyage-multimodal-3.5'));
defined('AI_TIMEOUT_SECONDS') || define('AI_TIMEOUT_SECONDS', 20);
// Live calls per UTC day, all features together: a ceiling on a runaway bill.
defined('AI_DAILY_LIVE_CALLS') || define('AI_DAILY_LIVE_CALLS', (int) (getenv('AI_DAILY_LIVE_CALLS') ?: 500));
// Test seams: point the adapters at a local stub. Ignored in production.
defined('AI_CLAUDE_URL_OVERRIDE') || define('AI_CLAUDE_URL_OVERRIDE',
    APP_ENV === 'production' ? '' : (string) (getenv('AI_CLAUDE_URL_OVERRIDE') ?: ''));
defined('AI_VOYAGE_URL_OVERRIDE') || define('AI_VOYAGE_URL_OVERRIDE',
    APP_ENV === 'production' ? '' : (string) (getenv('AI_VOYAGE_URL_OVERRIDE') ?: ''));
defined('AI_GEMINI_URL_OVERRIDE') || define('AI_GEMINI_URL_OVERRIDE',
    APP_ENV === 'production' ? '' : (string) (getenv('AI_GEMINI_URL_OVERRIDE') ?: ''));

// Web Push (V2, D14; api/push.php). A base64-encoded P-256 private key in PEM:
// scripts/vapid_keys.php makes one. Unset, alerts on a device are simply not
// offered. The subject is how a push service can reach whoever runs the site.
defined('VAPID_PRIVATE_KEY') || define('VAPID_PRIVATE_KEY', (string) (getenv('VAPID_PRIVATE_KEY') ?: ''));
defined('VAPID_SUBJECT') || define('VAPID_SUBJECT', (string) (getenv('VAPID_SUBJECT') ?: 'mailto:pawsandfound.demo@example.com'));
// Test seam: send every push to a local stub instead. Ignored in production.
defined('PUSH_URL_OVERRIDE') || define('PUSH_URL_OVERRIDE',
    APP_ENV === 'production' ? '' : (string) (getenv('PUSH_URL_OVERRIDE') ?: ''));

// SMS (D16; api/sms.php). 'simulated' (the default) sends nothing; 'android'
// sends through the open-source SMS Gateway for Android app in Local Server
// mode on a phone on the same network (its address and the Basic-auth user
// and password the app shows). Real texts go ONLY to SMS_ALLOWED_NUMBERS: the
// seed's numbers are fictional and could belong to real strangers.
defined('SMS_DRIVER') || define('SMS_DRIVER', getenv('SMS_DRIVER') === 'android' ? 'android' : 'simulated');
defined('SMS_GATEWAY_URL') || define('SMS_GATEWAY_URL', rtrim((string) (getenv('SMS_GATEWAY_URL') ?: ''), '/'));
defined('SMS_GATEWAY_USER') || define('SMS_GATEWAY_USER', (string) (getenv('SMS_GATEWAY_USER') ?: ''));
defined('SMS_GATEWAY_PASSWORD') || define('SMS_GATEWAY_PASSWORD', (string) (getenv('SMS_GATEWAY_PASSWORD') ?: ''));
defined('SMS_ALLOWED_NUMBERS') || define('SMS_ALLOWED_NUMBERS', (string) (getenv('SMS_ALLOWED_NUMBERS') ?: ''));


// The key that turns an address or an IP into the subject_hash stored in
// auth_rate_limits. The table counts; it does not need to know who.
defined('RATE_LIMIT_SECRET') || define('RATE_LIMIT_SECRET', (string) env_setting(
    'RATE_LIMIT_SECRET',
    'RATE_LIMIT_SECRET',
    'pawsandfound-local-only'
));

// -----------------------------------------------------------------------------
// Cloudflare Turnstile
//
// Bot protection on registration, which is a different problem from rate
// limiting: one asks "is this a person", the other asks "how often".
//
// TURNSTILE_ENABLED defaults to whether a secret exists, EXCEPT in production,
// where it must be switched off deliberately. A deployed site that quietly
// stops checking because a variable went missing is worse than one that fails.
// -----------------------------------------------------------------------------
defined('TURNSTILE_SITE_KEY') || define('TURNSTILE_SITE_KEY', (string) env_setting('TURNSTILE_SITE_KEY', 'TURNSTILE_SITE_KEY', ''));
defined('TURNSTILE_SECRET_KEY') || define('TURNSTILE_SECRET_KEY', (string) env_setting('TURNSTILE_SECRET_KEY', 'TURNSTILE_SECRET_KEY', ''));
defined('TURNSTILE_ENABLED') || define('TURNSTILE_ENABLED', filter_var(
    env_setting('TURNSTILE_ENABLED', 'TURNSTILE_ENABLED', TURNSTILE_SECRET_KEY !== '' ? 'true' : 'false'),
    FILTER_VALIDATE_BOOLEAN
));

// -----------------------------------------------------------------------------
// Session lifetime
//
// The browser is not the security control, so both of these are enforced on the
// server, in current_user(), on every authenticated request.
//
// Idle is deliberately generous. Somebody composing a lost-pet description with
// a distressed household around them must not lose it, and a short idle timeout
// on a public form is a usability failure dressed as security. The absolute
// lifetime is the one that actually bounds a forgotten administrator session on
// a shared laptop.
// -----------------------------------------------------------------------------
defined('SESSION_IDLE_TIMEOUT') || define('SESSION_IDLE_TIMEOUT', 3600);        // 1 hour
defined('SESSION_ABSOLUTE_TIMEOUT') || define('SESSION_ABSOLUTE_TIMEOUT', 28800); // 8 hours

// How often a session's "last seen" time is written (user_sessions), in
// seconds. Not on every request: a page that polls every ten seconds would
// otherwise be a database write every ten seconds per open tab.
defined('SESSION_LAST_SEEN_INTERVAL') || define('SESSION_LAST_SEEN_INTERVAL', 300); // 5 minutes

// -----------------------------------------------------------------------------
// Is this server behind Railway's public HTTP edge? (api/helpers.php,
// client_ip(), Correction 5A)
//
// Only then is the X-Real-IP header the visitor's address: Railway's edge
// sets it on every request, overwrites any value a client sent, and an app
// behind it cannot be reached any other way (Railway, Public Networking →
// Specs & Limits; Railway staff, May 2026). Anywhere else — XAMPP, a local
// Docker run — whoever connects could write the header themselves, so it is
// ignored and REMOTE_ADDR is used.
//
// Decided from the deployment itself, never from the request: production,
// and a variable Railway sets on every deployment it runs. Railway publishes
// no stable range for its proxies (100.0.0.0/8 is what they happen to use
// today), so the source address is not part of the decision.
// config.local.php may define it to simulate Railway in a test.
// -----------------------------------------------------------------------------
defined('BEHIND_RAILWAY_EDGE') || define(
    'BEHIND_RAILWAY_EDGE',
    APP_ENV === 'production' && (string) getenv('RAILWAY_ENVIRONMENT_ID') !== ''
);

// -----------------------------------------------------------------------------
// Private photographs (V2 Phase 1, api/photos.php)
//
// Photographs nobody has approved yet — a report waiting for review, a
// revision's new photographs — are kept here, OUTSIDE the web root, and only
// api/photos.php hands them out, after checking who is asking. In the Docker
// image that is the persistent volume; locally, the repository's storage/
// folder, which no web server here serves (Docker serves api/ only, and XAMPP
// reaches the repository through the api junction only).
// -----------------------------------------------------------------------------
defined('PRIVATE_UPLOAD_DIR') || define('PRIVATE_UPLOAD_DIR', rtrim((string) env_setting(
    'PRIVATE_UPLOAD_DIR',
    'PRIVATE_UPLOAD_DIR',
    getenv('PERSIST_ROOT') ? rtrim((string) getenv('PERSIST_ROOT'), '/') . '/private-uploads'
        : dirname((string) realpath(__DIR__)) . '/storage/private-uploads'
), '/\\'));

/**
 * What a production deployment is missing or has set unsafely, as setting
 * NAMES only — never a value. Empty in development, where the local defaults
 * are deliberate. index.php refuses every request but /health while this is
 * not empty: a deployed site that quietly runs with a published key, a fake
 * mail transport or private files in the web root is worse than one that says
 * it is misconfigured.
 */
function config_problems(): array
{
    if (APP_ENV !== 'production') {
        // A deployment that forgot APP_ENV would otherwise run with every
        // development default: Railway says so itself; anywhere else, a
        // request for a public hostname gives it away. Local names, private
        // LAN addresses (docs/lan-testing.md) and the command line are fine.
        if ((string) getenv('RAILWAY_ENVIRONMENT_ID') !== '') {
            return ['APP_ENV (must be production on Railway)'];
        }
        $host = strtolower((string) preg_replace('/:\d+$/', '', trim((string) ($_SERVER['HTTP_HOST'] ?? ''), '[]')));
        $local = $host === '' || PHP_SAPI === 'cli' || in_array($host, ['localhost', '127.0.0.1', '::1'], true)
            || str_ends_with($host, '.localhost') || str_ends_with($host, '.test')
            || (filter_var($host, FILTER_VALIDATE_IP) && !filter_var($host, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE));
        return $local ? [] : ['APP_ENV (this server answers on a public address; set APP_ENV=production)'];
    }

    $problems = [];
    if (RATE_LIMIT_SECRET === 'pawsandfound-local-only' || strlen(RATE_LIMIT_SECRET) < 32) {
        $problems[] = 'RATE_LIMIT_SECRET (missing, the local default, or shorter than 32 characters)';
    }
    $host = (string) parse_url(APP_URL, PHP_URL_HOST);
    if (!str_starts_with(APP_URL, 'https://') || in_array($host, ['', 'localhost', '127.0.0.1'], true)) {
        $problems[] = 'APP_URL (must be the public https:// address)';
    }
    switch (MAIL_TRANSPORT) {
        case 'smtp':
            foreach (['MAIL_HOST' => MAIL_HOST, 'MAIL_FROM_ADDRESS' => MAIL_FROM_ADDRESS,
                      'MAIL_USERNAME' => MAIL_USERNAME, 'MAIL_PASSWORD' => MAIL_PASSWORD] as $name => $value) {
                if ($value === '') {
                    $problems[] = $name . ' (required for MAIL_TRANSPORT=smtp)';
                }
            }
            break;
        case 'brevo_api':
            foreach (['BREVO_API_KEY' => BREVO_API_KEY, 'MAIL_FROM_ADDRESS' => MAIL_FROM_ADDRESS] as $name => $value) {
                if ($value === '') {
                    $problems[] = $name . ' (required for MAIL_TRANSPORT=brevo_api)';
                }
            }
            break;
        default:
            $problems[] = 'MAIL_TRANSPORT (production sends real mail: smtp or brevo_api)';
    }
    if (DB_PASS === '') {
        $problems[] = 'DB_PASS / MYSQLPASSWORD (missing)';
    }
    // AI switched on without its keys: refuse, rather than fail on every call.
    $textKey = AI_TEXT_PROVIDER === 'gemini' ? GEMINI_API_KEY : ANTHROPIC_API_KEY;
    if (AI_MODE === 'live' && ($textKey === '' || VOYAGE_API_KEY === '')) {
        $problems[] = (AI_TEXT_PROVIDER === 'gemini' ? 'GEMINI_API_KEY' : 'ANTHROPIC_API_KEY')
            . ' / VOYAGE_API_KEY (required for AI_MODE=live)';
    }
    if (AI_MODE === 'test') {
        $problems[] = 'AI_MODE (test is for development; use live or off)';
    }
    // Private photographs must be neither in the web root nor in, around or
    // equal to the public uploads folder (which in the Docker image is a
    // symlink into the volume, so its real path is compared).
    $inside = fn (string $a, string $b) => $a !== '' && $b !== '' && str_starts_with(rtrim($a, '/') . '/', rtrim($b, '/') . '/');
    $private = realpath(PRIVATE_UPLOAD_DIR) ?: PRIVATE_UPLOAD_DIR;
    $public = realpath(__DIR__ . '/uploads') ?: __DIR__ . '/uploads';
    $root = realpath((string) ($_SERVER['DOCUMENT_ROOT'] ?? '')) ?: '';
    if ($inside($private, $root) || $inside($private, $public) || $inside($public, $private)) {
        $problems[] = 'PRIVATE_UPLOAD_DIR (must be outside the web root and apart from the public uploads folder)';
    }
    // Bot protection is switched off in production only on purpose.
    if (!TURNSTILE_ENABLED && strtolower((string) getenv('TURNSTILE_ENABLED')) !== 'false') {
        $problems[] = 'TURNSTILE_SECRET_KEY (missing; or set TURNSTILE_ENABLED=false to switch bot protection off deliberately)';
    }

    return $problems;
}

// Changed on 2026-10-03 (Correction 5): the notice now says what the session
// and activity logs record. Changed on 2026-12-05 (V2): it says which features
// use AI and what they send, corrects "no photograph is analysed", and covers
// texts, device alerts and saved searches. See src/pages/public/PrivacyPage.jsx.
defined('PRIVACY_NOTICE_VERSION') || define('PRIVACY_NOTICE_VERSION', '2026-12-05');

/**
 * The matching trace: one server-log line per filing with the candidates, their
 * scores and gates, and what was stored. Off in normal running, so the log is
 * not filled with routine successes; switched on (MATCH_DEBUG=true) only to
 * diagnose a pairing that should have appeared. A matching FAILURE is logged
 * whatever this says (api/matching.php).
 */
defined('MATCH_DEBUG') || define(
    'MATCH_DEBUG',
    filter_var(env_setting('MATCH_DEBUG', 'MATCH_DEBUG', 'false'), FILTER_VALIDATE_BOOLEAN)
);

/**
 * In production, PHP must never print anything.
 *
 * A warning or a notice printed into a JSON response does two bad things at
 * once: it breaks the JSON, so the page reports a nonsense error, and it puts
 * our file paths on somebody else's screen. Many shared hosts leave
 * display_errors ON by default, so this is not a theoretical worry.
 *
 * The errors still happen and are still recorded — they go to the host's error
 * log, where they belong.
 */
if (APP_ENV === 'production') {
    ini_set('display_errors', '0');
    ini_set('display_startup_errors', '0');
    ini_set('log_errors', '1');
} else {
    ini_set('display_errors', '1');
    error_reporting(E_ALL);
}
