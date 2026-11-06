# Paws&Found 2.0 — Phase 0.5: hosting proof and entry-criteria cleanup

**Superseded the same day:** Kyle and Elara made hosting a Pre-Release Gate item and Railway the
planned production target, so the HelioHost proof below is no longer required (see
[DECISIONS.md](DECISIONS.md), D5). Sections A, B, J and M remain useful.

**6 November 2026. Status: stopped at the HelioHost account.** Phase 0H was accepted as a
CONDITIONAL PASS. Phase 0.5 prepared and tested everything that can be done without Kyle's
account. The probe has not run on HelioHost, so the hosting verdict is unchanged. Nothing was
committed, pushed or deployed, and no production system or real user data was touched.

Labels: **Measured on host** ran on HelioHost (none yet). **Measured locally** ran on this machine.
**Provider-documented** comes from a HelioHost page. **Inferred** is reasoning. **Unverified** could
not be checked.

## 1. Phase 0 state, preserved

Branch `v2/phase-0-baseline`, HEAD `2b9f17c`. The snapshot taken before any Phase 0.5 work is in
`docs/v2/evidence/phase05/git-state-before.txt`: 10 staged files (the `5041384` migration
portability change), 7 modified files, and the untracked Phase 0 work. Phase 0.5 added files only
under `docs/v2/` and `scripts/spikes/`. No commit, push or merge.

## A. `api/config.local.php`

| Question | Finding | How established |
| --- | --- | --- |
| Exists? | Yes, 217 bytes, last written 6 Nov 2026 15:03:18 | File metadata |
| Tracked? | No; ignored by `.gitignore` line 13 | `git check-ignore` |
| Needed for local V1? | No. `api/config.php` already defaults to XAMPP (port 3307, root) | Read `config.php` |
| Contents | **Not read.** The project rule forbids printing it, and two attempts to inspect even its structure were refused by the permission system | — |
| Test-only? | **Very likely.** 217 bytes is exactly the size, with Windows line endings, of the config `scripts/session_activity.py` writes for its `SESSION_LAST_SEEN_INTERVAL=1` step: four `define` lines (mail capture to a temp folder, Turnstile off, last-seen interval 1 s). No other test template has that size | Byte-length match against every template in the four suites that write the file (Inferred) |
| Left by an interrupted test? | Very likely. On 4 November the desktop app killed the gate while `session_activity.py` ran (its log is empty), which skips the script's `finally` restore. Every suite since has "restored" what it found, so the test config has been carried forward. 15:03:18 is when `session-ui` finished restoring it during the final gate | Gate logs and timestamps (Inferred) |
| Effect | Locally only: mail is captured to a temp folder, Turnstile is off, and the last-seen interval is 1 s for any request not under a suite. The gate passed with it, because each suite writes its own config. It cannot reach production | Inferred |
| Proven to be Phase 0? | No. The interruption that most likely caused it was during Phase 0, but without reading the file this cannot be proven | — |

**Not changed.** The instruction allows restoring only changes proven to come from Phase 0, and
the file cannot be read here. **For Kyle (one minute):** open it. If it holds only those four
`define` lines (`MAIL_TRANSPORT`, `MAIL_CAPTURE_DIR` ending `pawsandfound-mail-sessions`,
`TURNSTILE_ENABLED`, `SESSION_LAST_SEEN_INTERVAL`), rename it to `config.local.php.phase0-leftover`.
Local V1 then runs on the defaults in `config.php`. If it holds anything else, keep it.

## B. Production backup retention (`C:\Projects\paws-deploy-2026-10-07`)

Inspected by file metadata and pattern counts only. No name, email, phone number or address was
copied into any document.

| File | Size | Personal data? |
| --- | --- | --- |
| `backup-railway-20261007-153826.sql` | 139,353 B | **Yes.** Full production dump before migrations 008–013: 17 tables, 21 accounts, 48 reports, 51 image records. 26 distinct email addresses (12 `example.*` demo, 14 real-looking), 21 password hashes, 22 distinct IPv4 addresses (login attempts, rate limits, audit), 2 mobile-number patterns, auth-token rows, privacy consents |
| `preview-detail-20261007-153826.txt` | 5,677 B | **Yes.** Migration previews list full names of accounts, including about 14 non-seed users, and one email address |
| 4 × `backup-railway-*.sql` | 0 B each | No (failed attempts) |
| `migrate-20261007-154627.log` | 884 B | No: migration names and counts |
| `*.sh` scripts | 1–5 KB | No |

- **Git:** the folder is not a repository, is outside the V2 repository, and no tracked file in
  `paws-and-found` refers to a dump.
- **Cloud sync:** `C:\Projects` is not inside either OneDrive folder; no copy of the dump exists
  under `Downloads`, `Documents`, `Desktop` or OneDrive. Windows Backup or File History settings
  were not checked (Unverified).
- **Still needed?** It is the only offline copy of production and the only rollback point for
  migrations 008–013. Production has had no schema change since (the 16 October deploy had no
  migration), so it is no longer a practical rollback for the live site; a fresh dump would be.
  The dump header also says the server was **MySQL 9.7.2**, not the 9.4 recorded elsewhere
  (Measured from the header; worth checking before V1 docs are finalised).
- **Sanitized replacement:** feasible. Restore it into a throwaway Docker MySQL, replace names,
  emails, phones, hashes, tokens and IPs, and keep the schema, counts and migration log. About an
  hour of work.

**Recommendation for Kyle (no action taken):** keep it until ITS122P grading is final and V1 is
formally closed. Then delete the dump and the preview file, and keep the scripts, the migration log
and, if wanted, a sanitized copy. Delete the four empty files at any time. Until then, do not copy
the folder anywhere, including into V2. Deletion needs your separate approval.

## C–J. HelioHost proof: prepared, tested locally, not run on the host

### What was built

`scripts/spikes/heliohost/` holds a compatibility kit, tested locally, ready for a fresh account:

| File | Purpose |
| --- | --- |
| `build_kit.py` | Writes the kit folder and zip (~118 KB, 20 files) with a fresh random token, outside the repository |
| `probe.php` | The probe, deployed as `/p05/`. Token-gated, answers 404 without it. Never prints phpinfo, environment, IPs, cookies, credentials or absolute paths; error text is scrubbed |
| `echo.php` | Request echo behind V1's real `api/.htaccess` (`/api/`) and an adjusted copy (`/api-fixed/`) |
| `run_probe.py` | Runs about 45 requests once, with a 0.3 s pause between them, and writes sanitized JSON. Refuses to write if the token appears in the output |
| `p05-test.jpg` | A generated 1200×900 test image with fake EXIF (`Make=P05TEST`). No real photo |
| `p05-reports.csv` | Phase 0's 5,000 synthetic reports, used to reproduce the error-1207 query plan |
| `storage_estimate.py` | Section J's estimate |
| `local/Dockerfile` | Local stand-in host: Apache, PHP 8.3, GD/WebP, `AllowOverride` either `All` or Plesk-style (no `Options`) |

The kit also carries V1's `public/.htaccess` (with `RewriteBase /`), a tiny single-page app with a
hashed asset, a folder whose `.htaccess` holds only `Options -Indexes`, and V1's schema without
data.

### Local test results (Measured locally, two Apache configurations, MariaDB 10.11)

| Check | Result |
| --- | --- |
| Error-1207 detector | Reproduced Phase 0 exactly: 44/120 gated reads fail in autocommit, 0/120 in a transaction, 0/120 with `rowid_filter=off`. A clean result on HelioHost will therefore mean something |
| V1 schema on MariaDB 10.11 | 60 statements, 0 errors, 24 tables, 34 foreign keys, 3 CHECK constraints; dropped afterwards |
| utf8mb4 | Las Piñas, Parañaque, a Filipino sentence and an emoji string: bytes and read-back exact |
| CHECK, transactions | CHECK enforced (error 4025); rollback discards, commit keeps |
| `ST_IsValid`, `VECTOR` | Absent on MariaDB 10.11 (V2 does not depend on either) |
| `Options` under Plesk-style override | **500.** Every request under V1's `api/` failed. `api-fixed/` worked for GET, POST (JSON and form), PUT, PATCH, DELETE and OPTIONS, with bodies intact |
| SPA rules | `/`, `/explore`, `/pet/12/details` and a query-string route return `index.html`; hashed assets are served with long cache headers; `/api/...` is not swallowed. A missing asset also returns `index.html` (V1 behaviour) |
| Sessions | Counter survives requests on the same cookie, resets without it, survives ID regeneration; cookie `HttpOnly; SameSite=Lax; path=/`; `Secure` is set only over HTTPS, so locally it was absent |
| Upload and re-encode | 52 KB JPEG received; content type sniffed; GD decoded; WebP 12.8 KB and JPEG 49.8 KB written; EXIF `Make`/`Model` present before, absent after |
| Private storage | Outside the web root: works, served only through PHP. Deny-all folder inside the web root: direct URL 403, even with the token. Copy to public on "approve": served with `nosniff`. Cleanup removed every test file |
| Uploads folder defences | `.php` refused (403), no listing (403), images served (200) |
| Outbound HTTPS, SMTP banners | GET, JSON POST (echo matched), a 2 s timeout enforced; Brevo 465 and 587 answered 220 |

One local limitation: the local image runs PHP as an Apache module, so `php_flag` lines in
`uploads/.htaccess` also fail under the Plesk-style override. HelioHost runs PHP over FastCGI, where
those `IfModule mod_php` blocks are skipped. With them skipped, the adjusted uploads rules behaved
correctly (403 for the folder and for `.php`, 200 for an image).

### The smallest `.htaccess` adjustment, if the host rejects `Options`

Prepared and tested locally; applied only in the kit's `api-fixed/`, not in the application.

- `api/.htaccess`: drop `Options -Indexes`. `api/` always has `index.php`, so a folder request is
  routed to it and never listed.
- `api/uploads/.htaccess`: replace `Options -Indexes -ExecCGI` with a `mod_rewrite` rule refusing
  folder requests. Script execution stays blocked by the existing `FilesMatch` deny and
  `RemoveHandler` lines.

### What Kyle needs to do

1. **Sign up for Johnny** at [heliohost.org](https://heliohost.org). Free sign-ups open twice a day,
   at 00:00 and 12:00 UTC, which is **8:00 AM and 8:00 PM Philippine time**, and fill within seconds.
   Click the Johnny tile when the countdown shows under 30 s. Entering an email reserves the slot
   for an hour. Pick a username without personal details (support staff and forum users see it).
   One account per person. Activation takes up to 2 hours; check heliohost.org/status. *(Source:
   community guide, flazepe.gitbook.io/heliohost, opened 6 November 2026; the official page was
   not reachable.)* CAPTCHA and email verification are Kyle's to complete; Claude cannot create
   accounts.
2. **In Plesk:**
   - Confirm the site's HTTPS certificate is on (SSL/TLS Certificates), and PHP 8.3 is selected.
   - Create an empty database for the probe, with its own user and a generated password. Keep the
     password in your password manager, not in chat or a file.
   - Open File Manager → `httpdocs`, upload
     `C:\Projects\paws-v2-phase0-evidence\heliohost\paws-p05-kit.zip`, and extract it there, so
     that `index.html`, `.htaccess`, `api/`, `api-fixed/` and `p05/` sit directly in `httpdocs`.
3. **Send Claude the site address** (for example `https://yourname.helioho.st`). Claude then runs
   `run_probe.py` once and checks the routes in the browser pane.
4. **Run the database checks yourself:** open `<site>/p05/?token=<token>&a=db`. The token is in
   `C:\Projects\paws-v2-phase0-evidence\heliohost\kit-token.txt`. Enter the probe database's host,
   name, user and password, then press *Run the checks*. Claude never sees the credentials; the
   probe saves only the sanitized result.
5. **Read three Plesk pages** (or sign in on them in the browser pane and let Claude read them):
   disk usage and quota, Scheduled Tasks (allowed frequencies, PHP script or URL fetch), and PHP
   Settings (handler and versions).
6. **Clean up:** Claude calls the probe's `selfdestruct` action, which removes every kit file and
   returns the results one last time. Then drop the probe database in Plesk.

### Checks the kit covers, mapped to the Phase 0.5 list

| Item | Covered by |
| --- | --- |
| 6. PHP version and limits; PDO, PDO MySQL, cURL, GD, WebP, Imagick, JSON, mbstring, OpenSSL, fileinfo | `a=env` |
| 6. Database engine and exact version, charset, utf8mb4, transactions, CHECK, spatial functions and index, the 1207 query, whether the transaction workaround is needed | `a=db` (Kyle's form) |
| 7. DNS, TLS, GET and POST, timeout. No AI API, no key | `a=outbound` (httpbin.org, postman-echo.com) |
| 8. GET, POST, PUT, PATCH, DELETE, OPTIONS, bodies | `/api/` and `/api-fixed/` echo |
| 9. SPA routes, refresh on a nested route, assets, API not swallowed, `Options` | Static app plus `/options-test/` |
| 10. Sessions, cookie survival, Secure, SameSite | `a=session` four times, then without the cookie |
| 11. Multipart upload, limits, GD decode, re-encode to WebP and JPEG | `a=upload` with the generated image |
| 12. Private images outside the web root or behind deny-all, PHP delivery, approval copy, URL guessing | `a=upload`, `a=private`, `a=approve`, direct URL attempts |
| 13. OpenSSL, SMTP reachability (banner only, nothing sent) | `a=smtp` |
| 14. Cron, PHP CLI | Plesk page (item 5 above); `exec` is disabled, so CLI cannot be tested from PHP |
| 15. Quota and whether the database counts | Plesk page plus the estimate below |
| 16. No load test | About 45 requests in total, one pass, with pauses |

## J. Storage estimate (Estimated; inputs Measured locally or in Phase 0)

HelioHost documents 1,000 MB per account **including the database, files and logs**
(Provider-documented; not yet seen in the account's own panel). Fixed footprint: the built site and
API (32 MB, measured), hires barangay boundaries (about 50 MB, Phase 0), reference tables (about
5 MB): **about 87 MB**. City polygons are not needed, because a barangay code includes its city.

Per report, assuming 2 photos, each stored as a 1600 px WebP plus a 400 px thumbnail and one
768-dimension embedding: **about 245 KB at the median photo size and 538 KB at the 90th
percentile.** Photo sizes come from re-encoding V1's 59 demo images with GD; real phone photos may
sit nearer the 90th percentile.

| Reports | Median photos | 90th-percentile photos |
| --- | --- | --- |
| 100 | ~111 MB | ~140 MB |
| 1,000 | ~326 MB | ~612 MB |
| 5,000 | ~1,282 MB (over quota) | ~2,714 MB (over quota) |

About 1,700 to 3,800 reports fit. That is ample for a course demonstration. Embeddings are minor
(about 4 KB each with the index). Photos dominate, so the photo size cap and thumbnail strategy
matter more than the database. Private copies held during review are temporary and should be
deleted on approval or rejection.

## K. Hosting verdict

**HELIOHOST CONDITIONAL**, unchanged from Phase 0. What remains is exactly one proof: the kit run on
a real Johnny account (steps 1 to 6 above). The kit is built and tested, so that proof is now
about 30 minutes of Kyle's time after activation.

## L. Railway fallback

Railway stays the known-good paid fallback. V1 has run there since October; nothing on Railway was
changed. Choose Railway instead of HelioHost if the proof shows any of these:

- PUT, PATCH or DELETE do not reach PHP, or request bodies are lost, even with the adjusted rules.
- Private images cannot be kept unreachable by URL (no folder outside the web root, and
  `Require all denied` not honoured).
- Outbound HTTPS is blocked or unreliable, so hosted AI cannot be called.
- The database is not MySQL-family, lacks spatial indexes, or fails the gated spatial read even in
  a transaction.
- The 30 s limit or the daily CPU allowance makes a hosted-AI request impractical.
- The site is unstable during the proof, or the account cannot be activated in time.
- A later requirement needs a long-lived worker.

Do not redesign the application to make free hosting work.

## M. Human geospatial spot-check sheet

`docs/v2/evidence/spotcheck/sheet.md` and `sheet.csv`, built by `scripts/spikes/spotcheck_sheet.py`.
Sixteen pins:

- 3 in Metro Manila, Davao, 2 in Cebu, 3 Luzon provincial cities, Iloilo, and 3 in Mindanao.
- The ambiguous Tacloban hall: V2 says Barangay 88, the hall's name says 90, Nominatim says 89,
  and the pin is about 10 m from the edge.
- The two-source pin nearest a boundary: Sta. Trinidad, Angeles, about 13 m from the edge.
- Baguio City Hall, added because the benchmark had no Baguio pin. This is a city-level pin with
  two new Nominatim requests.

V2 agrees with the expected answer on 15 of 16 rows; Tacloban is the exception. **None is human
verified.** Both sources come from OpenStreetMap, so they are not fully independent. The sheet has
empty `kyle_checked` and `kyle_notes` columns for Kyle.

## N. Updated Phase 1 entry criteria

| # | Criterion | State |
| --- | --- | --- |
| 1 | HelioHost proof run, verdict PASS, or Railway chosen | **Open (blocker)** |
| 2 | Dev database engine matches the host's engine and version (Docker) | Open: depends on 1 |
| 3 | `api/config.local.php` checked by Kyle | Open |
| 4 | Commit of the Phase 0 and 0.5 work approved by Kyle | Open |
| 5 | Spot-check sheet reviewed by Kyle | Open; does not block hardening |
| 6 | ITS120P rubric obtained | Open; does not block hardening, blocks scope lock |
| 7 | Production-backup retention decided | Open; does not block |
| 8 | Gate runs on Docker as well as XAMPP (needs a decision on `audit.py`'s local-host guard) | Open; does not block the first hardening items |

## Evidence

- `docs/v2/evidence/phase05/`: the git snapshot.
- `docs/v2/evidence/spotcheck/`: the sheet.
- Outside the repository, `C:\Projects\paws-v2-phase0-evidence\heliohost\`:
  - the kit, its zip and token;
  - `local-test/` runs (`run-web.json`, `run-plesk.json`);
  - `storage/` (`demo-image-sizes.json`, `estimate.txt`).
- `C:\Projects\paws-v2-phase0-evidence\spotcheck\` holds the two Baguio Nominatim responses.
- The local test token is separate from the HelioHost kit's token. Both are throwaway values.
