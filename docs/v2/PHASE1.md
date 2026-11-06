# Paws&Found 2.0 — Phase 1 stop-gate report

**Baseline hardening, workflow integrity, upload privacy and security controls.** 6 November 2026.
Authorized by Kyle and Elara with the decision PASS FOR DEVELOPMENT (`docs/v2/DECISIONS.md`).
Local repository changes only. Nothing committed, pushed or deployed; no production system,
Railway project or real user data was touched.

Labels: **Measured** was run here. **Inferred** is reasoning. **Not verified** could not be checked.

## A. Repository state

| Item | State |
| --- | --- |
| Branch | `v2/phase-0-baseline` (Phase 1 continued on it; nothing committed, so the branch still names Phase 0) |
| Base | `2b9f17c`; application code identical to production `ef12898` before Phase 0 |
| Staged | Only the Phase 0 cherry-pick of `5041384` (migrations 008–013 without `USE`) |
| Unstaged / untracked | Phase 0 and Phase 1 work together; snapshot before Phase 1 in `docs/v2/evidence/phase1/git-state-before.txt` |
| Push, deploy, Railway, production | None |

## Environment: Docker is now the test environment (D7)

`docker compose up -d devdb api`: PHP 8.3 under Apache (GD with JPEG, PNG and WebP; EXIF) and
MySQL 8.4. Vite proxies `/api` to it; `python scripts/gate.py` runs every suite against it
(`PAWS_RUNTIME=xampp` keeps the legacy V1 setup). Found and fixed on the way:

- XAMPP's PHP 8.2 has no GD, so V2's image pipeline cannot run there (Measured).
- On Windows, `localhost` tries `::1` first and waits about 2 s. The gate and Vite use
  `127.0.0.1`; the `controls` suite went from 374 s to 21 s (Measured).
- Under Docker, PHP sees the compose network's gateway, not loopback. Four session checks
  now accept it (`audit.connecting_addresses()`).
- `scripts/audit.py`'s safety guard accepts a Docker database only when a **local** Docker
  engine (named pipe or Unix socket) lists a container with exactly that ID publishing exactly
  that loopback port. Approved by Kyle on 6 November 2026. Refused, and tested: a spoofed
  hostname, a container ID on the wrong port, a short ID prefix, and a remote engine
  (`DOCKER_HOST=tcp://…`).
- `api/config.local.php` was **not** changed. Its 217 bytes match the session test's leftover
  config exactly, and one line seen by accident (the mail-capture path) matches it too; reading
  or moving it was refused by the permission system both times. Kyle should check it.

## B. `null.trim` (P1-01)

- **Root cause.** A photograph stored without a description has `alt_text = NULL`. The API
  passes NULL on; `petService` mapped it as `alt: photo.alt` (the list branch already used
  `?? ''`); the edit form's `toReportInput()` calls `photo.alt.trim()` on save.
- **Fix.** The mapping moved to `src/services/reportPhotos.js` and normalises `alt` to `''`
  once, at the boundary. No change to the form model.
- **Evidence (Measured).** `scripts/photo-alt.test.mjs`, five tests, runs the real mapping and
  the real form model on an API row with `alt: null`. The same chain without the
  normalisation was run separately and threw
  `Cannot read properties of null (reading 'trim')`. Contract suite 50/50.

## C. Report revision system (P1-02 to P1-07)

**Schema: migration 014** (mirrored in `schema.sql`, parity 64/64 on MySQL 8.4, MySQL 9.4 and
MariaDB 10.11; Measured).
- `report_revisions`: one row per proposed change, kept for good. Holds the base version, a
  status (pending, approved, rejected or withdrawn), the proposed changes, an edit counter,
  who submitted and reviewed it, and the review note.
- `revision_images`: photographs added in a revision.
- `pet_reports.content_version`: the approved version number.
- `report_images.is_public`: whether the file is in public or private storage.
- New notification types and an audit action.
- Totals: 26 tables, 38 foreign keys. MariaDB counts one more CHECK, because its `JSON` type
  is `LONGTEXT` plus `json_valid()`.

**Why JSON for `proposed_changes`.** It holds only what changed, in the API's field names, and
is validated by the same `report_validated()` as filing, again at approval. Nothing searches or
matches on it. Nullable copies of twenty columns could not tell "unchanged" from "emptied".

**One pending revision per report.** MySQL refuses a generated column on a cascading foreign
key, so this is enforced by taking `SELECT … FOR UPDATE` on the report row in every writer.
Two concurrent tabs produced one revision (RACE-1), as did a double click (RACE-2).

**Workflow.** A material edit to a published report creates or updates the pending revision.
The approved version stays the only one shown, searched, matched and counted (REV-2 to REV-5).

| Change | When it applies |
| --- | --- |
| Turn off messages or the shown email; clear the condition text; remove a photograph; clear a photo description; choose which approved photo is main | At once, with no review. Nothing matching reads changes (REV-8, PRIV-21) |
| Anything else, including turning a contact route **on** and new photographs or new photo descriptions | Waits for a Pet Coordinator (REV-9) |
| A privacy reduction that also changes a matched fact (for example, clearing distinctive features) | Waits. Matching must never see an unapproved value, and the approved version exposed it already |

**Coordinator review.** `PATCH /reports/{id}/revision` accepts approve, reject (a reason is
required) or withdraw (the owner only).
- **Who may decide:** only a Pet Coordinator, never on their own report.
  - Administrators get 403 (REV-11) and may only read.
  - A coordinator gets 403 on their own report (REV-20).
  - A customer gets 404 (REV-10).
- **What a decision must name:** the exact `revision_id` and `edit_count` reviewed.
  - A decision that names neither is refused with 422 (REV-13b).
  - If the owner changed the revision after the coordinator opened it, approval is refused
    with 409 (REV-13c). This was a High finding from the security review.
- **Applying an approval:** one transaction re-validates the proposal, writes it, moves new
  photographs to public storage and increments `content_version` (REV-14).
- **Rejecting:** the report stays as it was, and the revision's photographs are deleted after
  the commit (REV-17, PRIV-17).

**Open-pairing protection.** An owner may submit a revision while a pairing is open (PAIR-2).
Approval is refused with `match_open` until the pairing is settled. The pairing's score and the
stored values do not change meanwhile (PAIR-4, PAIR-5); after settlement it can be approved
(PAIR-6), and decided pairings stay decided (PAIR-7). The open pairing rows are locked during
approval.

**Matching after approval.** Matching runs from the newly approved state after the commit, as
it does on publication (MATCH-PUB-7). Before approval nothing is compared (MATCH-PUB-7a). The
security review found a remaining race: a comparison could read a report before an approval
and insert a pairing after it. `matching_store()` now locks both report rows and skips any pair
whose `content_version` changed after it was read. Reopening a decided pairing still re-checks
its signals: an approved "dog to turtle" change makes reopening fail with
`comparison_changed` (audit RO-24).

**Interface.**
- **Report page:** a `RevisionPanel` for the reporter, coordinators and administrators. It
  compares the approved and proposed values, shows new photographs and says why approval may
  be blocked. It offers Approve and Not approved to coordinators, and Change and Withdraw to
  owners.
- **Review page:** the coordinators' Report review page gains a "Changes to published reports"
  queue.
- **Edit page:** says changes are reviewed first, opens on the pending proposal, and sends the
  revision token. A report with an open match is editable again; this was V1's freeze.
- **Language:** English and Filipino, using the existing word "report". The Filipino needs a
  native-speaker review.
- **Browser check (Measured):** the owner, coordinator, approval and 390px views were checked
  in the browser, with no console errors and no horizontal overflow.

## D. Upload and image privacy (P1-08 to P1-10)

- **Pipeline (`api/photos.php`).**
  1. The header is checked first (JPEG, PNG or WebP; at most 8,000 px a side and 24 MP).
  2. A memory check runs before decoding, allowing for a quarter-turn rotation.
  3. GD decodes the image, and the header and pixel sizes must agree.
  4. The EXIF orientation is applied, the image is resized to 1,600 px, and it is re-encoded
     as a **new** WebP of at most 2 MB.
  5. The browser's bytes are never stored.
- **Evidence (Measured):**
  - A synthetic 400×200 JPEG with EXIF (camera make, Orientation 6, GPS) and an XMP packet
    came out as a 200×400 WebP with the red block top-right. No EXIF, GPS, XMP or make string
    remained (IMG-1 to IMG-5).
  - PHP renamed to `.jpg` was refused (IMG-6).
  - A 1 KB PNG and a JPEG each claiming 30,000×30,000 pixels were refused cleanly with 422,
    not a 500 or an out-of-memory error (IMG-7, IMG-8).
  - A JPEG with PHP appended was stored without the PHP (IMG-9).
  - A sixth photograph was refused (IMG-10).
- **Private storage.** `PRIVATE_UPLOAD_DIR` is outside the web root: `storage/private-uploads`
  locally, and the volume's `private-uploads` in the image.
  - A report's photographs stay private until it is published (PRIV-1, PRIV-10) and go back
    to private if an administrator removes it (PRIV-19).
  - A revision's photographs stay private until approval (PRIV-11, PRIV-12, PRIV-18).
  - The only way out is `GET /reports/{id}/photo-file`. The owner, coordinators and
    administrators get 200; another customer or a guest gets 404 (PRIV-2 to PRIV-6,
    PRIV-13 to PRIV-16).
  - The response sets `no-store`, `nosniff` and CSP `default-src 'none'`.
  - Stored names must match `^[a-f0-9]{32}\.(jpg|png|webp)$`, so traversal and other reports'
    ids get 404 (PRIV-7 to PRIV-9).
- **Photographs stored before Phase 1.** V1 kept uploads as sent, GPS included, and 014 marks
  all of them public. `scripts/privatize_legacy_photos.php` (a dry run by default; `--apply`
  changes data) re-encodes every legacy upload and moves unpublished reports' photographs to
  private storage. Tested with a GPS-tagged V1-style file (LEG-1 to LEG-5). **It has not been
  run on production:** that is a Pre-Release Gate step, after a backup.
- **Production image.** The `Dockerfile` now installs GD and EXIF, with their libraries kept
  installed. The build fails if GD lacks JPEG, PNG or WebP support. The entrypoint creates the
  private folder. It was built locally: PHP 8.3.35, with GD, WebP, JPEG and EXIF present
  (Measured). It was not deployed.

## E. Abuse controls (P1-11, P1-12)

- **Window-reset bug, root cause.** In `rate_limit_hit()` (`api/tokens.php`) the
  `ON DUPLICATE KEY UPDATE` assignments run left to right, and each sees the previous one's
  result. `window_started_at` was reset first, so the count's `IF()` read the new start time
  and never reset.
- **Fix.** The count is now assigned first.
- **Regression (Measured).** After its window expires, `forgot_password` restarts at a count
  of 1 (RATE-6, RATE-7), and the new report limit restarts the same way (RATE-5).
- **New per-account limits.**

  | Action | Limit per hour |
  | --- | --- |
  | Filing reports | 10 |
  | Photo uploads and photo edits | 20 |
  | Edits and withdrawals | 30 |

- **Behaviour.** The key is an HMAC of the account id, so no IP address is stored. Refusals
  answer 429 with `Retry-After` and `retry_after` (RATE-2). Another account is unaffected
  (RATE-3), and actions are counted separately (RATE-4).
- **Test fixture.** Suites that file dozens of reports clear these allowances in
  `audit.file_report()`. The limits themselves are tested in RATE.

## F. Production configuration fails closed (P1-13)

- **Startup check.** `config_problems()` names missing or unsafe production settings, by name
  only. `index.php` then answers 503 to everything, and `/health` answers "misconfigured".
- **What is checked:**
  - **RATE_LIMIT_SECRET:** the published default, or shorter than 32 characters.
  - **APP_URL:** not https, or a localhost address.
  - **Mail:** `log` or `capture` in production, or the transport missing its settings.
  - **Database:** no database password.
  - **Private storage:** inside the web root, or inside, around or equal to the public uploads
    folder.
  - **Turnstile:** off without `TURNSTILE_ENABLED=false`.
  - **APP_ENV forgotten:** detected on Railway, or on a public hostname anywhere else.
- **Tests.** `scripts/config_failclosed.php`: 20 of 20 (Measured).
- **End-to-end (Measured).** The production image started with no secrets answered
  `{"status":"misconfigured"}` with 503, and 503 on `/api/reports`. The setting names appeared
  only in the server log.
- **Not flagged.** `DB_USER=root` is Railway's own default, and V1 runs with it.

## G. API privacy (P1-14)

- **Report list rows** are cut by explicit allowlists: `REPORT_GUEST_FIELDS`,
  `REPORT_SIGNED_IN_FIELDS`, and the account id only on the viewer's own reports.
- **A report's detail** for anyone but its reporter or staff is cut to
  `REPORT_DETAIL_PUBLIC_FIELDS`. Its reporter block becomes name, messaging preference and
  email (only if shown); its location loses the exact pin.
- **A field added later** is given to nobody but staff until somebody lists it.
  SHAPE-1 to SHAPE-4 assert the exact field sets and the snapped pins.
- **Accounts:** a customer gets 404 for any account but their own. A Moderator's account search
  no longer matches email addresses they may not see.
- **Moderation** gets private photographs only by their authorised address.

## H. Security review (independent, read-only agent)

| # | Finding | Severity | Outcome |
| --- | --- | --- | --- |
| 1 | Approval could publish changes saved after the coordinator opened them | High | **Fixed**: decisions name `revision_id` and `edit_count`; REV-13b and REV-13c |
| 2 | A missing photo file made moderation removal and suspension fail with 500 | Medium | **Fixed**: a missing file is logged and treated as moved; moderation puts moves back on rollback |
| 3 | A pairing could be stored from pre-approval values | Medium | **Fixed**: `content_version` is checked under lock at insert |
| 4 | Gaps in `config_problems()` | Medium | **Fixed**: forgotten APP_ENV on public hosts, private and public folder overlap, Turnstile; CFG-13 to CFG-16 |
| 5 | Legacy photographs public and possibly GPS-tagged | Medium/Low | **Script and tests added**; production run deferred to the Pre-Release Gate |
| 6 | Memory check ignored the rotation copy | Low | **Fixed**: budget 9 bytes/pixel for quarter turns |
| 7 | Photos can be added while a new report waits for review, after the coordinator looked | Low | **Fixed** (P1-FINAL-01): approval names the reviewed `content_version`; STALE-1 to STALE-9 |
| 8 | Rejected-revision files deleted before commit | Low | **Fixed**: deleted after commit |
| 9 | `edit_count` restarts per revision | Low | **Fixed**: the owner's save sends `revision_id` too |
| 10 | Account enumeration; Moderator email search; staff see administrators' contact details | Low | First two **fixed**; the third is V1's role design, **open** for the team |
| 11 | Rate-limit coverage | Low | **Fixed** for photo edits, unpublished edits and withdrawals; limits are per account, not per person |
| 12 | Guard trusted a remote Docker context | Info | **Fixed**: local engine required; tested |
| 13 | Development stack traces; 403 rather than 404 on others' unpublished reports | Info | **Open**: development only, and the 403 is V1's behaviour (audit ED-10) |

## I. Chaos cases (Measured, all in `scripts/phase1_hardening.py` unless noted)

| Case | Observed |
| --- | --- |
| Edit a published dog into a cat | Pending revision; public, search and matching still see a dog until approval (REV-1 to REV-5, REV-14) |
| Davao to Manila | Same revision; the report stays in Davao until approved (REV-6, REV-14) |
| Same image uploaded repeatedly | Each one is re-encoded and stored; refused at the five-photo limit (IMG-10); per-account upload limit |
| `.php` renamed `.jpg` | 422 (IMG-6) |
| Huge-dimension compressed image | 422 before decoding (IMG-7, IMG-8) |
| GPS-tagged photo | Re-encoded with no metadata; orientation correct (IMG-1 to IMG-5) |
| Customer requests another user's pending image | 404 (PRIV-5, PRIV-15) |
| Customer calls the approval API | 404 (REV-10) |
| Administrator approves | 403 (REV-11) |
| Coordinator reviews own report | 403; another coordinator can (REV-20, REV-21) |
| Edit while a pairing is open | Accepted as a revision; approval 409 `match_open` (PAIR-2 to PAIR-6, audit EM-03, RO-12) |
| Two tabs submit competing revisions | One 200, one 409 `revision_changed`; one revision (RACE-1) |
| Double-click submit | One revision (RACE-2) |
| Approval while a second request modifies the revision | Consistent either way (RACE-4); approving a revision changed since it was opened gets 409 (REV-13c) |
| Privacy removal while a revision is pending | Applied at once; the revision untouched (REV-8) |
| Rate limit expires and resumes | Resumes, and the count restarts at 1 (RATE-5, RATE-7) |
| Rapid report submissions | The 11th in an hour gets 429 with a retry time (RATE-1, RATE-2) |
| Direct URL to a pending or rejected image | 404; after rejection the file is gone (PRIV-12, PRIV-16, PRIV-17) |

## J. Regression evidence (cumulative, not one monolithic run)

| Evidence | Result |
| --- | --- |
| Clean run `gate-phase1-final3`, stopped by Kyle at step 24 | Steps 1–23 passed. These include lint, build, contract 50/50, migrations 64/64 (MySQL 8.4, MySQL 9.4, MariaDB 10.11), encoding, publication, sessions, audit-guard 38/38, config 20/20, audit, auth-lifecycle, multi-device, phase1 and ui |
| P1-FINAL-01 (stale review), focused | phase1 **92/92** (adds STALE-1 to STALE-9), publication 72/72, admin-levels, controls 62/62 |
| The 14 steps never run in final3, plus every step whose code changed since its last pass (`p1final-remaining`, `p1final-browser`) | lint, build, bundle, contract, controls, sessions, audit, signout 24/24, report-ui 47/47, workflow-ui 33/33, session-ui 26/26, admin-levels-ui 33/33, a11y (52 pages, no violations), city, calendar, matching-log, i18n 22/22, disclaimer, privacy-ack, i18n-ui 60/60: all passed |
| `feedback` | Failed one check (RW-1920c: the menu button was measured before it rendered), then passed 49/49 alone. Recorded as a flake, like MSG-02 and LOGUI-6 earlier |
| Not counted | `gate-phase1-final2`, invalid: two gates ran at once against one database |

The first run of the 14 steps failed instantly because the Vite dev server had stopped; it was
rerun after a restart. That is an environment problem, not a test result.

**P1-FINAL-01, the stale initial-publication review (security review finding 7), is fixed.**
- **The check:** approving a publication must send the `content_version` the coordinator
  reviewed. Without it the server answers 422; if it no longer matches, 409 `stale_review`.
- **What raises the version:** a report that is not yet published gets a new version on any
  edit after a rejection and any change to its photographs (add, remove, main photo,
  description).
- **What doesn't:** published reports keep the revision mechanism, so a privacy change does
  not invalidate a pending revision.
- **One version system only:** it reuses `pet_reports.content_version`.
- **Frontend:** `PublicationPanel` sends the version on screen.
- **Tests:** STALE-1 to STALE-9 cover a photo added after review (409, then approval after
  reload), editing during review (still frozen), and reject, edit and resubmit (old version
  409, current version 200). An unchanged report approves normally, and self-review is
  still refused.

## K. Phase 1 decision

**PASS — ready for Phase 2** (6–7 November 2026). The stale-review protection passes, every
step not covered by the last clean run has passed since, and no new High or Medium security
issue was found.

Tracked for later security or Pre-Release work, not blocking:
- development stack traces;
- 403 rather than 404 for other people's unpublished reports;
- coordinators seeing administrators' contact details;
- the legacy production-photo migration (run at the Pre-Release Gate);
- the Filipino wording review, the ITS120P rubric, the ERD artwork, and public deployment.

## L. Recommended Phase 2 work (not started)

Reporting and Analytics Center:
- Daily, weekly, monthly, yearly and custom reports.
- CSV export, print and PDF.
- Recovery analytics, data-quality analytics, location analytics, and security and admin
  analytics, all reading approved values only.
- Two-way synchronisation between the form and the map location.

AI stays out of scope unless Phase 2 is re-scoped.

## Still open, for Kyle and the team

1. Approve a commit. Phase 0 and Phase 1 are both uncommitted, on one branch.
2. Check `api/config.local.php`. It looks like the session test's leftover; see A.
3. Run `scripts/privatize_legacy_photos.php` on production at the Pre-Release Gate, after a backup.
4. Have a native speaker review the Filipino strings in `src/i18n/fil/revision.js` and `staff.js`.
5. The ERD documents (`docs/erd-defense.md`, the Workbench model) still show 24 tables and 34
   foreign keys. Migration 014 makes it 26 and 38.
6. Decide whether staff should keep seeing administrators' contact details (review finding 10).
7. ITS120P rubric, still missing.
