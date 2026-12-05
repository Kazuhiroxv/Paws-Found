"""Text content of the Paws&Found 2.0 System Design Document (ITS120P Lab Exercise 2).

Everything here describes the system as it is in the repository (branch v2/ui-refinement)
and the local development database on 5 December 2026 (version 3 of this document; version 2 was 4 December, version 1 26 November). Anything not yet built is marked
Planned. Facts come from the code, docs/role-permissions.md, api/README.md and the schema.
"""

TEAM = [
    ('Kyle Michael V. Austria', 'Project Manager'),
    ('Sydney Allison Magdaluyo', 'Front-End Developer'),
    ('Kervin Del Rosario', 'Back-End Developer'),
    ('Raphael Lian Agapito', 'Quality Assurance'),
    ('Sean Matthew Buenaventura', 'API / Database Developer'),
]

# Functional requirements, numbered in the order of LE1 section 9 (the proposal lists
# them as features without IDs; the numbers are assigned here so designs can refer to them).
FR = [
    ('FR-01', 'Registration and Authentication'), ('FR-02', 'Role-Based Access Control'),
    ('FR-03', 'Lost / Found Report Submission'), ('FR-04', 'Photo Upload and Processing'),
    ('FR-05', 'Report Review and Publication'), ('FR-06', 'Report Revision Workflow'),
    ('FR-07', 'Explore: Search and Filtering'), ('FR-08', 'Map and Location Assistance'),
    ('FR-09', 'Deterministic Possible Matching'), ('FR-10', 'Visual Similarity Assistance'),
    ('FR-11', 'AI-Assisted Report Preparation'), ('FR-12', 'Ownership Verification and Matches'),
    ('FR-13', 'Notifications'), ('FR-14', 'Moderation and Administration'),
    ('FR-15', 'Reporting & Analytics Center'), ('FR-16', 'Ask Paws Data'),
    ('FR-17', 'PWA and Mobile Experience'),
]

ARCH_COMPONENTS = [
    ('Application platform and deployment', 'A web application used in any current desktop or mobile browser, and installable as a Progressive Web App. Developed and tested on Docker Compose (MySQL 8.4 and PHP 8.3 on Apache in containers, the React app served by Vite). Production hosting: Railway with HTTPS, in a new Railway project kept separate from version 1, which stays deployed on its own.'),
    ('Presentation layer', 'A React 19 single-page application built with Vite, styled with Tailwind CSS 4 and design tokens, routed with React Router 7, in English and Filipino. Leaflet draws maps; the Web Speech API provides voice input; Motion and AutoAnimate provide motion that turns off for people who ask for reduced motion. A service worker caches the application shell (never API data) so the app opens offline and says so; a new report can be kept on the device while offline and sent by the person later. An on-site assistant (Ask Paws) on public and customer pages routes questions to Help, search and report status.'),
    ('Application logic layer', 'A PHP 8.3 REST API (api/index.php routes /api/<resource>/<id>). Modules: authentication and sessions; reports, drafts, revisions and publication; deterministic matching and match decisions; notifications; moderation, accounts, categories and logs; analytics with CSV export; alerts (in-app notifications, Web Push, SMS and saved-search alerts); and the AI boundary (api/ai.php) for suggestions, visual similarity, review hints, Help answers, search by meaning and Ask Paws Data.'),
    ('Data storage layer', 'MySQL 8.4 (InnoDB, utf8mb4) with 33 tables, changed only through numbered migrations (001 to 020). Photos are files: published photos in a public folder; unpublished and revision photos in a private folder served only after an access check. Every photo is re-encoded to WebP with location metadata removed.'),
    ('External services', 'OpenStreetMap tiles (loaded by the browser); Brevo email API or SMTP for verification and reset messages; Philippine Standard Geographic Code (PSGC) places and city boundaries imported into MySQL; AI providers (Gemini, or Claude by setting, for text and photos; Voyage AI for image embeddings) called only by the server: Gemini runs live since 3 December 2026, Voyage is built but has no key yet; SMS Gateway for Android sends real text messages through a phone on the same network (otherwise texts are simulated); browser push services deliver Web Push alerts.'),
    ('Communication between components', 'The browser calls the API with fetch, sending JSON over HTTPS with a PHP session cookie and a CSRF token on every state change. The API talks to MySQL only through PDO prepared statements, inside transactions where several tables change together. The API calls outside services over HTTPS with keys from its environment.'),
    ('Security and access control', 'Server-side authentication with PHP sessions (idle and absolute time-outs, session version checks), role and capability checks on every endpoint (ADMIN_CAPABILITIES), CSRF tokens, per-account and per-address rate limits, server-side validation, password hashing, sign-in lockout after three failures, a fail-closed production configuration, private photo storage, and audit and activity logs.'),
]

USE_CASES = [
    ('UC-01', 'Register, verify email, sign in', 'Guest / all users', 'Create an account, confirm the email address, and sign in to a role-specific workspace.'),
    ('UC-02', 'Explore and search reports', 'Guest / all users', 'Search published reports by words, type, species, date, place, size, colour and status; view as grid, split or map; print.'),
    ('UC-03', 'View a report and its map', 'Guest / all users', 'Read a report summary (full report after sign-in) with an approximate map area.'),
    ('UC-04', 'File a lost or found report', 'Customer', 'Complete the guided form (photos, pet, look-for features, place and date, story and contact, review) or save a draft.'),
    ('UC-05', 'Get AI suggestions', 'Customer (AI service)', 'Ask for suggested details from a photo or a typed or spoken description; tick the ones to use.'),
    ('UC-06', 'Edit a published report', 'Customer', 'Submit changes as a revision; the approved version stays public until a coordinator decides.'),
    ('UC-07', 'Respond to a possible match', 'Customer', 'Compare a suggested pairing side by side; ask for verification or mark "not my pet".'),
    ('UC-08', 'Flag a report', 'Customer', 'Report a listing as false, spam, scam, harassment, inappropriate, duplicate or other.'),
    ('UC-09', 'Read notifications, manage profile', 'Customer', 'Read and clear notifications; change name, contact, password and notification preferences; turn on device alerts (Web Push) and text messages (SMS); save searches to be told about new reports like them.'),
    ('UC-10', 'Review a new report', 'Pet Coordinator', 'Approve a waiting report for publication, or refuse it with a reason (never one\'s own).'),
    ('UC-11', 'Review a revision', 'Pet Coordinator', 'Approve or refuse changes to a published report.'),
    ('UC-12', 'Verify ownership and decide a match', 'Pet Coordinator', 'Ask both reporters for proof, then confirm or reject the pairing.'),
    ('UC-13', 'Reporting & Analytics Center', 'Pet Coordinator, Administrator', 'View service metrics for a period, compare periods, export CSV, print.'),
    ('UC-14', 'Ask Paws Data', 'Pet Coordinator, Administrator (AI service)', 'Ask a plain-language question answered only from allowlisted analytics, with a facts table.'),
    ('UC-15', 'See review hints and visual matches', 'Pet Coordinator, Administrator (AI service)', 'See reasons a report may need attention and visually similar candidates.'),
    ('UC-16', 'Moderate flagged reports', 'Administrator (all levels)', 'Dismiss, warn, remove the report, or suspend the reporter.'),
    ('UC-17', 'Manage accounts and categories', 'Administrator (Manager, Super Admin)', 'Suspend, reinstate and unlock accounts; add, rename or retire pet categories.'),
    ('UC-18', 'Roles, levels and logs', 'Administrator (Super Admin)', 'Change roles and administrator levels; read session, activity and audit logs.'),
]

# Detailed use case descriptions (format from the brief).
UC_SPECS = [
    dict(id='UC-04', name='File a lost or found report', actor='Customer', obj='To record a lost or found pet so it can be reviewed, published and compared with other reports.',
         pre='The customer is signed in and has accepted the current Privacy Notice.',
         main=['Customer chooses Report a lost pet or Report a found pet.', 'Customer adds up to five photos (optional) and may ask for suggestions.', 'Customer completes the pet details (species, sex, size, main colour; name required on a lost report only), the look-for features, the place (area and city, optional pin) and date, and the story and contact choices.', 'Customer checks the Review step and presses Submit.', 'System validates every step, re-encodes the photos, saves the report as Waiting for review and notifies the Pet Coordinators.'],
         alt=['A required field is missing or invalid: the system shows the message beside the field and moves focus to the first problem.', 'Customer presses Save draft: the draft is saved without photos and can be finished from My Reports.', 'Customer continues without a photo: the system asks for confirmation first.', 'More than 10 reports in an hour: the system refuses with 429 and the time to wait.'],
         post='A report exists with publication status pending_review and a status-history entry; it is not public and not matched yet.', fr='FR-03, FR-04, FR-08, FR-11'),
    dict(id='UC-05', name='Get AI suggestions', actor='Customer (secondary: AI service)', obj='To fill the report form faster and more consistently from a photo or a description.',
         pre='The customer is on the report form; the AI mode is live or test (not off).',
         main=['Customer chooses a photo or types or speaks a description and presses Suggest details.', 'System removes photo metadata and sends the request through the AI boundary.', 'In live mode the text model returns JSON that must match a schema; in test mode the non-AI path (photo colours, word rules) answers.', 'System lists each suggestion with its source; a field already filled is unticked and says what it would replace.', 'Customer ticks the suggestions to use and presses Use the ticked details.'],
         alt=['The provider times out, refuses or returns invalid output: the non-AI suggestions are shown instead.', 'Over 20 requests in an hour or 60 in a day: the system refuses with the wait time.', 'Customer presses Ignore: nothing changes.'],
         post='Only ticked values are written into the form as the customer\'s own entries; the request is logged without the photo or text.', fr='FR-11'),
    dict(id='UC-07', name='Respond to a possible match', actor='Customer', obj='To check whether a suggested found or lost report is the customer\'s pet.',
         pre='A published report has a stored possible match with status suggested.',
         main=['Customer opens Possible Matches and selects the pairing.', 'System shows both reports side by side with the score out of 100 and which signals agreed or differed.', 'Customer chooses "This could be my pet" and asks for verification.', 'System sets the pairing to verification_requested and notifies the Pet Coordinators.'],
         alt=['Customer chooses "Not my pet": the pairing is dismissed and both reports stay open.'],
         post='The pairing is in the coordinators\' Match Queue, or dismissed.', fr='FR-09, FR-12'),
    dict(id='UC-10', name='Review a new report', actor='Pet Coordinator', obj='To decide whether a submitted report may be published.',
         pre='The coordinator is signed in with role staff; a report is pending_review; it was not filed by this coordinator.',
         main=['Coordinator opens New reports and selects the report.', 'System shows the full report, its private photos and review hints with reasons.', 'Coordinator presses Approve and publish.', 'System checks the role, the reporter and the content version, publishes the report, moves its photos to public storage, writes the publication log, runs matching and notifies the reporter.'],
         alt=['Coordinator chooses Not approved: a reason is required; the reporter is told why and may edit and resubmit.', 'The report was changed since it was opened: the decision is refused (409) and the latest version is shown.', 'The coordinator filed the report, or the user is an administrator: the decision is refused (403).'],
         post='The report is published (or not approved) with a publication-log entry; possible matches are stored.', fr='FR-05, FR-09'),
    dict(id='UC-12', name='Verify ownership and decide a match', actor='Pet Coordinator', obj='To confirm ownership before contact details are shared.',
         pre='A pairing is verification_requested or under_review.',
         main=['Coordinator opens the pairing from the Match Queue.', 'Coordinator reviews both reports and may ask both reporters for proof (earlier photos, an unpublished detail).', 'Coordinator confirms the match.', 'System records the decision, shares contact details with the two reporters only, shows safety guidance and notifies both.'],
         alt=['The proof does not match: the coordinator rejects the pairing with a note; both reports stay open.'],
         post='The pairing is confirmed or rejected, with an audit-log entry; after the handover the owner marks the report Returned.', fr='FR-12, FR-13'),
    dict(id='UC-16', name='Moderate a flagged report', actor='Administrator (any level)', obj='To act on a report flagged by a member.',
         pre='An open moderation case exists.',
         main=['Administrator opens Moderation and selects the case.', 'System shows the report, the flag reason and both people involved.', 'Administrator chooses dismiss, warn, remove or suspend and adds a note.', 'System applies it in one transaction, closes the case, writes the audit log and notifies the reporter.'],
         alt=['The case was already decided: the system refuses (409).'],
         post='The case is actioned or dismissed; a removed report is closed, not deleted.', fr='FR-14'),
    dict(id='UC-14', name='Ask Paws Data', actor='Pet Coordinator or Administrator (secondary: AI service)', obj='To answer a question about the service from its figures.',
         pre='The user is staff or admin; AI mode is live or test.',
         main=['User types a question of up to 300 characters.', 'System applies rule-based declines (people, contact details, exact places, off-topic).', 'System maps the question to one of six allowlisted analytics functions and a date range (model in live mode, keywords in test mode).', 'System runs the trusted query and writes a sentence; every number in it must appear in the facts.', 'System shows the answer with its facts table.'],
         alt=['A personal-data question is declined with the reason.', 'A model sentence contains an unsupported number: the template sentence is used instead.'],
         post='An answer with its facts is shown; the request is logged without the question text.', fr='FR-16'),
]

DFD_PROCESSES = [
    ('1.0 Manage accounts and sessions', 'Registers accounts, verifies email, signs in and out, enforces lockout and session time-outs.', 'D1'),
    ('2.0 File and revise reports', 'Validates and stores new reports, drafts and revisions; processes photos.', 'D2'),
    ('3.0 Search and view reports', 'Answers searches and report views with published, privacy-safe data.', 'D2'),
    ('4.0 Review and publish', 'Records coordinators\' publication and revision decisions.', 'D2, D5'),
    ('5.0 Match and verify ownership', 'Compares opposite-type reports, stores possible matches and records verification decisions.', 'D3'),
    ('6.0 AI assistance', 'Returns suggestions and visual similarity through the AI boundary or the non-AI path.', 'D5'),
    ('7.0 Notify', 'Creates notifications for review decisions, matches and status changes.', 'D4'),
    ('8.0 Moderate, administer, analyse', 'Handles flags, accounts, categories, logs and analytics.', 'D1, D5'),
]

CONTROLS = [
    ('Sign-in button', 'Enabled; email and password empty.', 'User enters email and password and presses Sign in.', 'Validates the credentials and opens the workspace for the role.', 'Both fields required; email format.', 'Wrong password: "Email or password is incorrect"; third failure in a row locks the account; too many attempts: wait time shown; locked or suspended: explanation.', 'Shows a busy state and is disabled while signing in.'),
    ('Report type and step progress', 'Step 1 (Photos) current; later steps not yet reachable by skipping.', 'User presses Continue or Back, or a completed step.', 'Moves to the next or previous step; the new step slides in and its heading receives focus.', 'Each step is validated before moving on.', 'Invalid step: messages beside the fields, focus on the first problem, a summary line above the actions.', 'Back is hidden on the first step.'),
    ('Required text fields (e.g. Pet name)', 'Empty, with an example placeholder; the asterisk marks required.', 'User types.', 'The live preview updates; an earlier error clears when the field becomes valid.', 'Pet name required on a lost report only (at least 2 letters or digits); description at least 30 characters.', '"Enter your pet\'s name, so people know what to call out."', 'Not shown on a found report (a found report never asks for a name).'),
    ('Choice buttons (species, sex, size)', 'None selected.', 'User taps one option.', 'The option is marked selected; the breed list loads for the species.', 'One option required.', '"Choose the kind of animal." / "Choose a size."', 'Breed select stays disabled until a species is chosen.'),
    ('Dropdowns (main colour, area, city)', '"Choose one".', 'User opens and picks.', 'Selecting an area loads its cities; selecting a city moves the map to it.', 'Main colour must be on the colour list; the city must belong to the area.', '"Choose the main colour…"; a server mismatch returns 422.', 'City list disabled until an area is chosen.'),
    ('Date and time selectors', 'Empty.', 'User chooses the date (and optionally a time).', 'Shows the date in the preview.', 'Date required, not in the future (Philippine date); time optional, 24-hour.', '"The date cannot be in the future."', '—'),
    ('Photo upload control', 'No photos; "Take a photo" also shown on touch screens.', 'User chooses or takes up to five photos; reorders or removes them.', 'Thumbnails appear; the first is the main photo; optional AI suggestions offered.', 'JPEG, PNG or WebP, at most 5 MB each, at most 5.', 'Wrong type or size: message naming the file; a disguised file is refused by the server.', 'Upload disabled while offline.'),
    ('Map pin (location picker)', 'No pin; map centred on the chosen city.', 'User drops or moves the pin.', 'System looks up which city contains the pin.', 'Pin must be inside the Philippines.', 'Pin in a different city: "You chose Y, but the pin is in X" with Use X / Keep Y / Move the pin; nothing changes without a click.', 'Optional; the public page only ever shows an approximate area.'),
    ('Search field and filters (Explore)', 'All published reports, newest first.', 'User types words, picks filters or chips.', 'Results update with a count; each applied filter becomes a removable chip.', 'Query trimmed; filters limited to listed values.', 'No results: a message with ways to widen the search.', 'Split view offered only on wide screens; a filter sheet replaces the rail on phones.'),
    ('Data tables (admin users, staff queues)', 'First page, newest first.', 'User searches, filters, sorts and pages.', 'Server-side paging; counts shown.', 'Page size at most 100.', 'Load failure: error message with Try again.', 'Actions shown only for permissions the administrator\'s level has.'),
    ('Confirmation dialogs', 'Closed.', 'User triggers a destructive or significant action (delete draft, discard form, suspend, not approve, continue without photo).', 'A dialog states what will happen; the safe choice has focus.', 'A reason is required where the action needs one.', 'Escape or Cancel closes with no change.', 'The confirm button is busy while saving.'),
    ('Notifications and alerts', 'Bell badge shows the unread count.', 'User opens Notifications or a message.', 'Marks one or all as read; links to the report or match.', '—', 'Network failure: message with retry; offline: an "You\'re offline" strip.', 'Badge hidden at zero.'),
    ('Sign-out button', 'In the account menu.', 'User presses Sign out.', 'Ends the session on the server and returns to the public site.', '—', 'If the session already ended, a notice gives the reason (idle, password reset, account locked).', '—'),
]

EXCEPTIONS = [
    ('Empty or invalid input', 'Validated in the browser for guidance and again on the server, which is authoritative (422 with field messages).'),
    ('Duplicate records', 'Unique keys (email, token hash, category code, session reference); a photo already used in another report is flagged to the coordinator (exact SHA-256 or near-identical hash) but never blocks.'),
    ('Incorrect credentials', 'A neutral message; three failures in a row lock the account; per-address rate limits stop guessing.'),
    ('Insufficient permissions', 'The API answers 403 and the interface shows the "not authorised" page; a direct URL to another workspace does not bypass it.'),
    ('Stale or conflicting decisions', 'Version checks refuse a decision on content that changed after it was opened (409).'),
    ('Failed database operations', 'Multi-table changes run in a transaction and roll back; the user sees a plain message and nothing is half-saved.'),
    ('AI service failure', 'Timeout (20 s), refusal or invalid output falls back to the non-AI path; reporting never depends on AI.'),
    ('Network interruptions', 'The PWA shows an offline notice; Submit and Save draft are disabled with the reason; answers stay on the page; nothing is queued as if sent.'),
]

RBAC = [
    ('Browse, search, map (public summary)', 'Yes', 'Yes', 'Yes', 'Report pages', 'Report pages', 'Report pages'),
    ('Read a full report', '—', 'Yes', 'Yes', 'Yes', 'Yes', 'Yes'),
    ('File a report; drafts', '—', 'Own', 'Own', '—', '—', '—'),
    ('AI suggestions on the report form', '—', 'Yes', 'Yes', 'Yes', 'Yes', 'Yes'),
    ('Review new reports (approve / not approved)', '—', '—', 'Yes, never own', 'Inspect only', 'Inspect only', 'Inspect only'),
    ('Review revisions', '—', 'Own: submit', 'Yes, never own', 'Read', 'Read', 'Read'),
    ('See private photos', '—', 'Own', 'Yes', 'Yes', 'Yes', 'Yes'),
    ('Decide pairings, verification', '—', 'Own: claim / not my pet', 'Yes', '—', '—', '—'),
    ('Visual matches of a report', '—', 'Own reports', 'Yes', 'Yes', 'Yes', 'Yes'),
    ('Review hints; Ask Paws Data', '—', '—', 'Yes', 'Yes', 'Yes', 'Yes'),
    ('Reports & Analytics (CSV, print)', '—', '—', 'Yes', 'Yes', 'Yes', 'Yes'),
    ('Moderation queue; remove a report', '—', 'Flag only', '—', 'Yes', 'Yes', 'Yes'),
    ('Suspend / reinstate / unlock accounts', '—', '—', '—', '—', 'Yes', 'Yes'),
    ('Pet categories', '—', '—', '—', 'Read', 'Yes', 'Yes'),
    ('Change roles; administrator levels', '—', '—', '—', '—', '—', 'Yes'),
    ('Logs: sessions, IPs, activity, security', '—', '—', '—', '—', '—', 'Yes'),
]

RBAC_WHY = [
    ('Guest', 'Anyone can search and see a privacy-safe summary, because finding a pet must not wait for an account; full reports need an account so access can be traced and abused accounts stopped.'),
    ('Customer', 'Owners and finders manage only their own reports and pairings. They flag problems but cannot moderate, so no member can remove another member\'s report.'),
    ('Pet Coordinator', 'Coordinators do the case work: publication review, revisions, matches and verification. They never decide their own reports, so a review always has a second person. They have no account or system administration.'),
    ('Administrator: Moderator', 'Acts on flagged content after publication. Does not make the pre-publication decision (that belongs to coordinators) and does not manage accounts.'),
    ('Administrator: Manager', 'Adds account care (suspend, reinstate, unlock) and reference data, because these affect people and categories but not the security record.'),
    ('Administrator: Super Admin', 'Alone changes roles and levels and reads logs with IP addresses and session history: the most sensitive data goes to the fewest people.'),
]

SECURITY = [
    ('Authentication', 'PHP sessions with a new session id at sign-in, an idle time-out and an absolute time-out; a session version number ends every other session after a password reset, a role change or a lock. Email verification before full use; time-limited, single-use tokens (stored only as hashes) for verification, reset and email change.'),
    ('Authorisation', 'Every endpoint checks the role and, for administrators, a named capability (ADMIN_CAPABILITIES). Ownership is checked on the server (own reports, own pairings). The interface hides what a role cannot do, but hiding is never the control.'),
    ('Password security', 'Passwords are stored only as password_hash() hashes; a minimum length is enforced; three wrong passwords in a row lock the account, which only an administrator can restore.'),
    ('Input validation', 'Field allowlists on the server; type, length and range checks; place codes checked against PSGC; colours against the colour list; prepared statements for every query; output encoded by React; AI output treated as untrusted text and validated against a schema.'),
    ('Data protection', 'Contact numbers are never published; email only if the reporter chooses; public pins snapped to a ~400 m grid; photo metadata removed; unpublished and revision photos in private storage; analytics group places with fewer than three reports; AI providers receive no names, contacts or exact places.'),
    ('Session management', 'HttpOnly, SameSite cookies; CSRF token on every state-changing request; session records with start, last seen and end reason; the browser is told why a session ended.'),
    ('Audit logs and monitoring', 'audit_logs for security and administrative events (sign-ins, failures, locks, role and level changes, decisions); user_activity_logs for pages and actions per session; status and publication histories that are never overwritten; ai_requests without prompts, images or keys.'),
    ('Abuse controls', 'Rate limits per address (register, reset, Help) and per account (reports, photos, edits, AI), counted with hashed subjects; a daily ceiling on live AI calls.'),
    ('Backup and recovery', 'The schema is rebuilt from schema.sql plus numbered migrations; Railway\'s managed MySQL provides backups in production (to be verified at the Pre-Release Gate); the photo volume is backed up with the database; the full repository history is kept on GitHub and as a git bundle.'),
    ('Common vulnerabilities', 'SQL injection: prepared statements. XSS: React escaping, no raw HTML from users. CSRF: tokens. Broken access control: server checks with automated tests. File upload: decode and re-encode, size and pixel limits, disguised files refused. Misconfiguration: production refuses to start with unsafe settings.'),
]

INTEGRATIONS = [
    dict(name='OpenStreetMap tiles (via Leaflet)', purpose='Show the map on Explore, report pages and the location picker.', sent='Tile coordinates requested by the browser (no report data).', received='Map image tiles.', method='HTTPS GET from the browser.', sec='No key; no personal data sent; attribution shown.', result='Maps with approximate circles and pins.', status='In use'),
    dict(name='Brevo email API (or SMTP)', purpose='Send verification, password-reset and email-change messages.', sent='Recipient address, subject, message with a one-time link.', received='Accepted / rejected status.', method='REST API (HTTPS POST) or SMTP.', sec='API key in the server environment; tokens stored only as hashes; links expire.', result='The user confirms the address or resets the password.', status='In use'),
    dict(name='Anthropic Claude (Haiku 5.5) or Google Gemini (3.5 Flash-Lite)', purpose='Suggest report details from a photo or description; route and phrase Ask Paws Data answers.', sent='Re-encoded photo (no metadata) or the description text; a question with allowlisted facts. Never names, contact details or exact places.', received='JSON matching a fixed schema.', method='REST API (HTTPS POST) from the server; chosen by the AI_TEXT_PROVIDER setting.', sec='Key in the server environment, sent in a header; answers validated; calls logged without content; cache, daily ceiling and per-account limits. Gemini\'s free tier may use inputs to improve Google\'s products, so it is for demonstration data only.', result='Suggestions the user ticks; answers with a facts table.', status='In use (Gemini 3.5 Flash-Lite, live since 3 Dec 2026; checked on the 31 seed reports, see section 17)'),
    dict(name='Voyage AI (voyage-multimodal-3.5)', purpose='Image embeddings for visual similarity between lost and found photos.', sent='Published report photos (WebP), each cropped first to the animal when the in-browser detector found one.', received='One 1,024-number vector per image.', method='REST API (HTTPS POST), images batched.', sec='Bearer key in the server environment; only published photos; vectors stored as binary per image and model.', result='"Visual similarity N%" beside the rule-based score, never merged with it.', status='In use (free allowance, key set 4 Dec 2026); the colour-and-layout comparison remains the fallback'),
    dict(name='Browser push services (Google, Mozilla, Apple, Microsoft)', purpose='Wake the person\'s browser when one of their notifications is created, even with the site closed.', sent='An empty message to the browser\'s push address, signed with the site\'s VAPID key. No notification text.', received='Accepted, or "gone" for a browser that unsubscribed.', method='Web Push protocol (HTTPS POST) from the server.', sec='Opt-in per browser; only the push address is stored; addresses must belong to a known push service; private key only in the server environment. The browser then fetches the notification from our own API.', result='An alert on the phone or computer; a tap opens Notifications.', status='Built and tested against a local stand-in; runs when the server\'s VAPID keys are set'),
    dict(name='SMS Gateway for Android (open source, Local Server mode)', purpose='Send real text messages for a possible match, a verification request or outcome, a review result and a saved-search alert, free of charge.', sent='The recipient\'s number in +63 form and a text of at most 160 characters: the notification title and a pointer to the site. Never a name, an address or the other person\'s details.', received='Accepted (2xx) or an error.', method='REST over the local network: POST /message with Basic authentication, sent after the request has finished.', sec='Opt-in per account; credentials only in the server environment; real texts only to numbers on an allowlist (SMS_ALLOWED_NUMBERS), every other text stored as simulated; the log keeps only the last four digits; the phone pays with its own load.', result='A text on the person\'s phone; each text listed on Profile as sent, failed or simulated.', status='Built and tested against a local stand-in; real sends need the team\'s Android phone on the same network as the server'),
    dict(name='PSGC places and city boundaries', purpose='Authoritative Philippine areas and cities; check which city contains a pin.', sent='Nothing at run time.', received='Imported once from files into MySQL by a script.', method='Batch import (no runtime API).', sec='Read-only reference tables.', result='Area and city lists; pin-to-city check.', status='In use'),
]

EMERGING = [
    ('Technology description', 'Artificial intelligence in three forms: a multimodal language model (Claude Haiku 5.5, or Gemini 3.5 Flash-Lite by setting) that reads a photo or text and returns structured JSON; image embeddings (Voyage voyage-multimodal-3.5) that turn a photo into a vector so similar photos can be ranked; and browser speech recognition for Filipino, Taglish or English voice input. The language model also answers Help questions from the Help page only, and turns a typed sentence into Explore\'s search filters (search by meaning). On-device computer vision: an object detector (Google MediaPipe, EfficientDet-Lite0) runs in the browser and spots a dog, cat or bird in a report photo without sending it anywhere. An on-site assistant (Ask Paws) routes a member\'s message by word rules to Help, search by meaning or their report status. Supporting modern technologies: a Progressive Web App with Web Push alerts, SMS alerts through an Android phone gateway, and business-intelligence analytics.'),
    ('Intended application', 'Faster and more consistent reporting (suggested details from a photo or words); better discovery of possible matches (visual similarity after the rule-based filter); lighter coordinator workload (review hints); plain-language access to service figures (Ask Paws Data); answers about using the site from its own Help page; searching reports the way people describe a pet; a quick check that a photo shows the animal; alerts that reach owners and finders without them checking the site.'),
    ('Expected input', 'A photo (re-encoded, no metadata); a typed or spoken description; published report photos for comparison; a staff question of up to 300 characters; a Help question; a sentence describing a pet (Explore); the main report photo, read on the device.'),
    ('Expected output', 'Suggested field values each with its source; quality and duplicate-photo hints; "Visual similarity N%" with the reason; an answer sentence with its facts table; a Help answer with links to its sources; Explore filters shown as removable chips; "Looks like a dog" with the detected box; a device alert. All are suggestions; a person decides.'),
    ('Benefits', 'Less typing on a phone; the same vocabulary as other reports, which improves search and matching; the most likely candidates seen first; coordinators spot reused or incomplete reports sooner; staff get figures without building reports.'),
    ('Limitations', 'A first live check on the project\'s own 31 fictional seed reports (3 Dec 2026, scripts/ai_seed_check.php): from the photo, species 31/31, a correct colour 31/31, size 23/31 (every miss a neighbouring size); from the description, lost or found 27 of 28 answered, species 20 of 20 answered. This is not a real-world accuracy figure: the project chose the photos and wrote the descriptions, and 31 is small. Visual similarity was checked on 19 openly licensed photos of six look-alike animals (4–5 Dec 2026): Voyage put the same animal first 12 of 18 times on whole photos and 14 of 18 cropped to the animal, against 5 of 18 for the colour-and-layout comparison; again a small, hand-picked set. The independent evaluation still needs a consented photo set (~150 photos, 30+ animals) and a held-out Taglish set written by teammates. The models are pre-trained; no model is trained on users\' photos. In test mode the stand-ins are colour and word rules, not AI, and the page says so. Speech recognition quality depends on the browser. Visual similarity is not proof of identity. The on-device detector downloads about 7.5 MB the first time (skipped when the device asks to save data) and knows dogs, cats and birds only. Web Push on an iPhone works only from the Home Screen.'),
    ('Security and privacy', 'Keys only on the server; no personal data sent to providers; photo metadata removed; AI never publishes, rejects, closes, verifies ownership or confirms identity; every feature has a non-AI fallback; requests logged without content; cost and abuse controls (cache, daily ceiling, per-account limits).'),
    ('Status', 'Implemented, including the Help assistant, search by meaning, in-browser pet detection, Web Push, saved-search alerts, SMS alerts and the on-site assistant (decisions D11 to D17), and better visual matching without training a model (D18: photos cropped to the animal, an optional prompt for more angles, and a review-hint bar learned from coordinators\' decisions). Every hosted-AI feature runs live with Gemini 3.5 Flash-Lite (checked 3 and 5 Dec 2026 with fictional data only, because the free tier may use inputs to improve Google\'s products); image similarity runs live with Voyage.'),
]

STACK = [
    ('Frontend', 'React 19, Vite 8, React Router 7, Tailwind CSS 4, Lucide icons', 'Component-based interface the team already knows from V1; Vite gives fast builds; Tailwind tokens keep one visual system.'),
    ('Motion and maps', 'Motion, AutoAnimate, Leaflet 1.9 with OpenStreetMap', 'Motion that respects reduced-motion settings; free, open map tiles with no key.'),
    ('Backend', 'PHP 8.3 REST API on Apache', 'Course baseline from V1; simple to deploy and explain; no framework to learn mid-project.'),
    ('Database', 'MySQL 8.4 (InnoDB, utf8mb4), migrations 001–020', 'Relational data with foreign keys and transactions; the same engine as production.'),
    ('AI services', 'Gemini 3.5 Flash-Lite (live) or Claude Haiku 5.5; Voyage multimodal 3.5; Web Speech API; MediaPipe Tasks Vision (in the browser)', 'Hosted models avoid training our own; cheap per call; one boundary makes the provider a setting. The detector runs on the device, so photos stay there.'),
    ('Email', 'Brevo API or SMTP', 'Reliable delivery of verification and reset links.'),
    ('Alerts', 'Web Push (VAPID, PHP OpenSSL); SMS Gateway for Android', 'Alerts that reach people without them checking the site, at no cost: push needs no paid service, and texts use a team phone\'s own load.'),
    ('Development tool', 'Visual Studio Code, Claude Code', 'Editor and AI-assisted development (recorded in the AI usage log).'),
    ('Database tools', 'MySQL Workbench, DBeaver', 'Design the ERD and inspect data.'),
    ('Testing', 'ESLint, Node test runner, Puppeteer + axe-core, PHP and Python test scripts, scripts/gate.py', 'One command runs about 40 focused suites, including browser and accessibility checks.'),
    ('Environment', 'Docker Desktop with Docker Compose', 'Everyone runs the same MySQL and PHP versions.'),
    ('Hosting', 'Railway (Docker, managed MySQL, HTTPS)', 'The same platform as V1, in a separate project so V2 never touches V1\'s production.'),
    ('Version control', 'Git and GitHub', 'History, branches and collaboration; V2 on branch v2/ui-refinement.'),
]

ENVIRONMENT = [
    ('Development computer', 'Windows 11 or macOS / Linux; 8 GB RAM minimum (16 GB recommended, because Docker runs MySQL and PHP); 10 GB free disk space; a current processor with virtualisation enabled.'),
    ('Required software', 'Docker Desktop, Node.js 24 (npm), Git, Python 3.12+ (test scripts), Google Chrome (browser tests), Visual Studio Code.'),
    ('Language versions', 'PHP 8.3 (in the API container), JavaScript (ES2023) on Node.js 24, Python 3.12.'),
    ('Database', 'MySQL 8.4 in Docker (port 3380 locally); schema.sql plus migrations; seed data with fictional demonstration records.'),
    ('Server or hosting', 'Local: Docker Compose (api on 8080, Vite on 5173). Production: Railway with a Docker image, managed MySQL, a persistent volume for photos and HTTPS.'),
    ('Internet connectivity', 'Needed for map tiles, email and live AI calls; the app shell works offline as a PWA; a new report can be kept on the device, but nothing is sent until the person is online and sends it.'),
]

TEST_CASES = [
    ('TC-01', 'FR-01', 'Sign in with valid credentials', 'Seeded customer account, correct password', 'Signed in; customer dashboard opens.', 'Pass (gate: ui)'),
    ('TC-02', 'FR-01', 'Sign in with a wrong password three times', 'Correct email, wrong password ×3', 'Neutral error each time; account locked on the third; audit entry written.', 'Pass (gate: auth-lifecycle)'),
    ('TC-03', 'FR-02', 'Customer opens an administrator page by URL', 'Customer session, /admin and GET /api/users', 'Not-authorised page; API 403.', 'Pass (gate: admin-levels)'),
    ('TC-04', 'FR-03', 'Submit a lost report with missing required fields', 'No species, no colour', 'Submission blocked; messages beside each field; focus on the first.', 'Pass (gate: feedback)'),
    ('TC-05', 'FR-03', 'Submit a found report without a pet name', 'Found report, name empty, other fields valid', 'Accepted; status Waiting for review.', 'Pass (gate: report-rules)'),
    ('TC-06', 'FR-04', 'Upload a disguised file', 'A text file renamed .jpg', 'Refused with a message; nothing stored.', 'Pass (gate: phase1)'),
    ('TC-07', 'FR-04', 'Location metadata removed from photos', 'JPEG with GPS EXIF', 'Stored WebP has no EXIF or GPS.', 'Pass (gate: phase1)'),
    ('TC-08', 'FR-05', 'Coordinator approves own report', 'Report filed by the coordinator', '403; report stays pending.', 'Pass (gate: publication)'),
    ('TC-09', 'FR-05', 'Stale publication decision', 'Report edited after the review page opened', '409; latest version shown.', 'Pass (gate: publication)'),
    ('TC-10', 'FR-06', 'Revision keeps the approved version public', 'Edit a published report', 'Public page shows the approved version until the revision is approved.', 'Pass (gate: phase1)'),
    ('TC-11', 'FR-07', 'Filter Explore by species and city', 'Dog + Makati City', 'Only matching published reports; chips shown; count updates.', 'Pass (gate: ui)'),
    ('TC-12', 'FR-08', 'Pin in a different city from the one chosen', 'City of Makati chosen, pin in Pasay', 'Mismatch prompt with Use / Keep / Move; nothing changes without a click.', 'Pass (gate: report-ui)'),
    ('TC-13', 'FR-09', 'Matching after approval', 'Lost and found reports with the same species, nearby, similar colour', 'Possible match stored with 7 signals; both reporters notified.', 'Pass (gate: scores, workflow-ui)'),
    ('TC-14', 'FR-11', 'AI suggestion with a field already filled', 'Main colour filled; photo suggests a different colour', 'Suggestion unticked and says what it would replace.', 'Pass (gate: phase3)'),
    ('TC-15', 'FR-11', 'AI provider fails', 'Provider stand-in returns 500 / times out', 'Non-AI suggestions shown; form still works.', 'Pass (gate: phase3)'),
    ('TC-16', 'FR-16', 'Ask Paws Data for a person\'s contact details', '"What is the email of the owner of Milo?"', 'Declined with the reason; no data returned.', 'Pass (gate: phase3)'),
    ('TC-17', 'FR-14', 'Moderator tries to suspend an account', 'Moderator session', '403; Manager or Super Admin required.', 'Pass (gate: admin-levels)'),
    ('TC-18', 'FR-17', 'Submit while offline', 'Installed PWA with the network off', 'Offline notice; Submit disabled; answers kept.', 'Pass (test:pwa)'),
    ('TC-19', 'NFR', 'Accessibility of every page', 'axe-core over about 60 pages and states', 'No violations.', 'Pass (gate: a11y)'),
    ('TC-20', 'FR-11', 'Live photo suggestions on the seed reports', '31 fictional seed photos, live Gemini', 'Species and a colour match the report.', 'Pass: species 31/31, colour 31/31; size 23/31 (scripts/ai_seed_check.php)'),
    ('TC-21', 'FR-13', 'SMS alert to an allowed number', 'Android gateway stand-in, then the real SMS Gateway for Android app on a phone; one number on the allowlist and one not', 'POST /message with Basic auth for the allowed number only; the other stays simulated.', 'Pass (gate: phase3, SMS-A1 to A4; a real text accepted by the phone, 5 Dec 2026)'),
    ('TC-22', 'FR-10', 'Live visual similarity on real photos', 'Consented photo set', 'Recall@5 better than the text score alone.', 'Pending (needs a Voyage key and the dataset)'),
    ('TC-23', 'FR-10', 'Visual similarity on openly licensed look-alike photos', '19 Wikimedia Commons photos of 6 named animals', 'Voyage ranks the same animal first more often than the colour-and-layout comparison.', 'Pass: top-1 12/18 whole, 14/18 cropped, against 5/18 (4–5 Dec 2026)'),
]

TEST_TYPES = [
    ('Functional testing', 'Automated suites for each workflow (report rules, publication, revisions, matching scores, notifications) run by scripts/gate.py.'),
    ('Usability testing', 'Walk-throughs of the main tasks with team members and a few outside users before the presentation; observations recorded.'),
    ('Performance testing', 'Page and API timings on a phone-class connection; database paging and indexes checked; image sizes limited.'),
    ('Security testing', 'Role and capability tests for every administrator level, session and lockout tests, CSRF and upload tests, an independent AI review of security-sensitive changes.'),
    ('Compatibility testing', 'Chrome, Edge, Firefox and Safari; layouts checked at 1920, 1366, 768 and 390 px; PWA installability.'),
    ('Integration testing', 'API and database together in Docker; AI, push and SMS adapters against a local stand-in (request shape, retries, timeouts, refusals); a live Gemini check on the seed reports (3 Dec 2026).'),
    ('User acceptance testing', 'The instructor and sample users complete the core workflow (report, search, match, verify, return) on the deployed site.'),
]

CONTRIBUTIONS = [
    ('Kyle Michael V. Austria', 'Project Manager', 'Overall coordination; system architecture; use case design and specifications; security design; emerging technology design; document assembly and review.'),
    ('Sydney Allison Magdaluyo', 'Front-End Developer', 'UI/UX design description; wireframes; high-fidelity prototype screens; navigation and interaction design.'),
    ('Kervin Del Rosario', 'Back-End Developer', 'Process design (activity diagrams); system behavior and control specification; sequence diagrams.'),
    ('Raphael Lian Agapito', 'Quality Assurance', 'Testing and validation design: test plan, test cases and testing types; consistency check of the document.'),
    ('Sean Matthew Buenaventura', 'API / Database Developer', 'Data flow design; ERD; database schema; data dictionary; normalization; API integration design; technology stack and environment.'),
]
