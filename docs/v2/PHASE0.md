# Paws&Found 2.0 — Phase 0H stop-gate report

**6 November 2026.** Phase 0 is complete and stops here for review. No application bug was fixed,
no AI feature was started, and nothing was committed, pushed or deployed. No production system
was touched.

**Decision update, 6 November 2026:** Kyle and Elara changed the outcome to **PASS FOR
DEVELOPMENT**. Hosting no longer blocks Phase 1: Railway is the planned production target, HelioHost
an optional alternative, and public deployment is verified at the Pre-Release Gate before the
presentation. See [DECISIONS.md](DECISIONS.md). Section F's HelioHost verdict is historical; V2 on
Railway is not yet verified (only V1's deployment there is). Phase 0.5 is in [PHASE05.md](PHASE05.md).

Labels: **Measured** was run here. **Sourced** comes from a provider page opened on 4 or 5
November 2026. **Inferred** is reasoning. **Not verified** could not be checked.

## A. Repository state

| Item | State |
| --- | --- |
| Branch | `v2/phase-0-baseline` |
| Base commit | `2b9f17c` (`post-defense/revisions`) |
| Final V1 application baseline | `api/`, `src/`, `database/schema.sql`, `database/seed.sql`, `Dockerfile`, `docker/` and `package-lock.json` are identical between `2b9f17c` and production `ef12898` (Measured with `git diff`). The application is V1 as deployed |
| Not "untouched V1" | The branch carries Phase 0 changes, including the migration portability change below |
| From `5041384` | Applied with `git cherry-pick -n`: the `USE pawsandfound;` lines removed from migrations 008 to 013, plus matching changes to `migration_parity.py`, the migrations README, `CURRENT_STATE` and the runbook. **Staged, not committed** |
| Not brought over | `a4091c4` (release-only revert) and `ef12898` (its privacy-notice change is already in `fcc27bb` on this base) |
| Commits | None. Everything is in the working tree; the `5041384` files are staged |

**Files changed** (`git status`, 6 November):

| Kind | Files |
| --- | --- |
| Rules | `CLAUDE.md`, `.claude/rules/database.md`, `docs/CURRENT_STATE.md` (pointer to V2), new `docs/v2/DECISIONS.md` |
| Harness | `scripts/audit.py`, `scripts/a11y.mjs`, `scripts/migration_parity.py`, `package.json`, new `scripts/gate.py`, `scripts/harness_guard.py` |
| Database | new `docker-compose.yml`, `scripts/docker_db.py` |
| From `5041384` | `database/migrations/008` to `013`, `database/migrations/README.md`, `docs/PRODUCTION_RUNBOOK.md` |
| Evidence | new `docs/v2/PHASE0.md`, `docs/v2/evidence/`, `scripts/spikes/` |
| Pre-existing, untouched | `docs/dbeaver-defense-queries.pdf` (untracked before Phase 0) |

## B. Harness

**Root causes (Measured)**

1. `audit.py`'s `sql()` ignored the client's exit code. A failed query returned an empty string,
   so a check that a row is absent passed. Nine suites use it.
2. `reseed()` ignored its exit code, so a seed that stopped halfway left suites on stale data.
3. `a11y.mjs` printed violations but always exited 0.
4. No script ran the gate, so the gate had no single pass or fail signal.
5. Found while building the gate: a suite's output containing a non-cp1252 character crashed the
   gate's own summary on Windows. Fixed before any result was used.

**Fixes:** `sql()` and `reseed()` raise `SqlFailure`; `sql_refused()` handles deliberate refusals;
`a11y.mjs` sets a failing exit code; `scripts/gate.py` runs all 35 steps, continues past failures,
and exits non-zero if any failed; `harness_guard.py` is the first step.

**Deliberate-failure proof (Measured, 16/16).** A missing table raises and names the query. A
broken seed file raises. A suite whose SQL fails exits non-zero, never reaches its passing exit,
and says why on stderr. The gate reports a failing step, a step that cannot start, and a failed
reseed, and still runs later steps. The `a11y` exit path is checked statically only.

**The corrected harness is a trustworthy signal.** It proved this on a real fault: one gate run
failed `migrations` (detailed in C), the failure was named, and investigation found an environment
cause, not a product one.

| Gate run (full, local) | Result | Note |
| --- | --- | --- |
| 1, 4 to 5 November | **34/34 steps** | Before the encoding step existed |
| 2, 5 November | 33/34 | `migrations` failed on XAMPP only; cause in C |
| 3, final tree, 6 November | **35/35 steps, exit 0** | Includes the new encoding step; `migrations` 81/81, XAMPP leg recovered. This file was edited after it, to record the result |

Counts in a passing run: 1,609 checks across 29 counted suites, plus `a11y` (52 pages, no axe
violations), `lint`, `build`, `bundle`, `psgc` and `encoding`. The figure differs from V1's 1,519
by the 16 harness checks, the 34 `audit-guard` checks now in the gate, and 40 more migration checks
from the extra engines. Nothing is skipped by design. Seen once and not repeated: XAMPP's leg of
`migrations` (C). No flaky browser step was observed across three runs.

## C. Database compatibility

| Engine | Migrations 001 to 013 | Schema and seed import | Encoding, three strings | API read smoke | API write smoke | Spatial spike |
| --- | --- | --- | --- | --- | --- | --- |
| MySQL 8.4.13 | Pass | Pass | Pass | Pass | Pass | Pass |
| MySQL 9.4.0 | Pass | Pass | Pass | Pass | Pass | Pass |
| MariaDB 10.5.29 | Pass | Pass | Seed bytes only | Pass | Pass | Pass |
| MariaDB 10.11.19 | Pass | Pass | Pass | Pass | Pass | Pass |
| MariaDB 11.4.13 | Pass | Pass | Seed bytes only | **Not run** | **Not run** | Pass |
| XAMPP MariaDB 10.4.32 | Pass in run 1; failed in run 2 (environment) | Pass | Not run | The local site | The gate | Not run |

- **Migrations:** `test:migrations` with all five Docker engines gave 100/100; the gate's default
  (MySQL 8.4, 9.4, MariaDB 10.11 and XAMPP) gave 81/81 in run 1. Measured.
- **API smoke:** 16 flows each on MySQL 8.4, 9.4, MariaDB 10.5 and 10.11, against a clean copy of
  `api/` on PHP 8.3. That covers health, the public list, search, PSGC reference, wrong password,
  case-variant email sign-in, session, three roles, stats, pairings, the session log, timestamp
  format, and a write: an owner's edit, read back. No PHP errors. **This is a smoke test, not
  equivalence.** The full gate ran only on XAMPP, because `audit.py` refuses any non-local server.
  Two smoke checks were first wrong and were fixed: one read the wrong timestamp field, and one
  edit hit a report under a possible match, a legitimate 409, so it now edits an editable report.
- **Encoding (Measured):** mounting SQL in the Docker image's init folder stored "Las Piñas"
  double-encoded on both MySQL images while every count looked right. `scripts/docker_db.py` now
  imports as utf8mb4 and checks exact bytes for "City of Las Piñas", "City of Parañaque", and a
  Filipino sentence written and read back. It passes on MySQL 8.4, 9.4 and MariaDB 10.11, and is a
  gate step. MariaDB 10.5 and 11.4 were checked for the seeded "Las Piñas" bytes only, in the
  migration test.
- **Same on all five:** case-insensitive email, trailing-space equality, accent- and
  case-insensitive search, timestamp format with `SET time_zone`, 3 CHECK constraints enforced,
  the proposed one-open-revision key.
- **Different (Measured):** MariaDB lacks `ONLY_FULL_GROUP_BY` by default and `ST_IsValid`, rejects
  MySQL's `SRID 0` column syntax, and reads GeoJSON axes the other way from MySQL. `VECTOR` exists
  only on MySQL 9.4; no engine offers vector distance. `PERCENTILE_CONT` is MariaDB only.
- **Suspected V1 rate-limit bug, reproduced at SQL level on all five (Measured):** the statement
  shape in `api/tokens.php:178-181` leaves a count of 10, not 1, after an expired window, because
  `window_started_at` is reassigned before `attempt_count` reads it. Inferred effect: a limited
  subject stays limited. Not run through the API; not fixed.

**XAMPP (Measured).** Hard kills of local processes corrupted the Aria privilege table `mysql.db`,
which `aria_chk` repaired with 3 rows lost (originals kept outside the repository). It then faulted
(`0x80000003`) during a plain schema import, which left an orphaned scratch tablespace. That orphan
caused run 2's `migrations` failure (`ERROR 1813: Tablespace exists`); the three Docker engines
passed all 60 of their checks in the same run. I removed the scratch files after inspecting them.
**This says the local XAMPP install is unreliable, not that MariaDB is unsuitable:** Docker
MariaDB 10.5, 10.11 and 11.4 passed everything above.

## D. Spatial spike

**Data:** [philippines-json-maps v1.1.0](https://github.com/faeldon/philippines-json-maps), PSGC
3Q 2026, checksums verified, built from OCHA COD-AB (NAMRIA and PSA, CC BY-IGO). 42,008 barangay
shapes; PSGC lists 42,010. All 1,642 city codes and names match V1's `ph_cities`, once dataset
integers are zero-padded to 10 digits. Data is kept outside the repository.

**Query shape:** `SELECT code, city_code FROM bgy_hires WHERE ST_Contains(g, ST_GeomFromText(?)) LIMIT 3`,
prepared, through PDO. `g` is a `GEOMETRY NOT NULL` column with a `SPATIAL INDEX` (`SRID 0` on
MySQL), WKT with longitude first. The plan was `range` on the spatial index on every engine.

### Independent accuracy evidence

Only the reference pins count as accuracy evidence. They are town and barangay halls named in
OpenStreetMap, their barangay cross-checked against Nominatim's address for the same point, and
resolved to PSGC codes by name, never by geometry. 123 pins in 46 cities (27 in Metro Manila, plus
Davao, Baguio, Cagayan de Oro, Zamboanga and others).

| Reference pins (hires, same on all five engines) | Correct |
| --- | --- |
| City | **123/123** |
| Barangay, all pins with a barangay | **106/107** |
| Barangay, both sources agree (the meaningful figure) | **96/96** |

**The single miss** is "Barangay 90 Hall", Tacloban (OSM `way/1003315795`, 11.2047532 N,
125.0263484 E). Its name says Barangay 90 (`0831600123`) and Nominatim says Barangay 89. The polygon
lookup returned Barangay 88 (`0831600121`), and an independent ray-cast agrees: the point is 9.6 m
inside Barangay 88, 9.6 m from Barangay 90 and 11.0 m from Barangay 89, at both resolutions.
**Boundary ambiguity and source disagreement, not a lookup failure.** Three sources give three
answers within about 10 m, and none can be called authoritative here.

**Caveats:** no person has checked the pins, so the "30 manually verified" requirement is not met
(`scripts/spikes/reference_pins.csv` is ready for a spot-check). OSM boundaries may share ancestry
with this dataset (Inferred). Halls sit in town centres, away from boundaries, where errors are
likelier.

### Derived points: performance and coverage only

The 1,000 random points were sampled inside the hires polygons, so hires' 1,000/1,000 is circular:
it shows each engine agrees with my ray-cast, not that the boundaries are right. The useful derived
result is resolution loss: medres matched hires for 912/1,000 barangays and 973/1,000 cities. So
use **hires** for barangays (46 to 52 MB); medres (13 MB) is acceptable for cities.

| Hires barangay lookup, 1,000 points after 50 warm-up | p50 ms | p95 ms | p99 ms | Max ms |
| --- | --- | --- | --- | --- |
| MySQL 8.4 | 0.64 | 1.89 | 2.81 | 3.6 |
| MySQL 8.4, SRID 4326 | 0.75 | 2.05 | 2.79 | 7.3 |
| MySQL 9.4 | 0.46 | 1.41 | 1.87 | 2.2 |
| MariaDB 10.5 | 0.28 | 0.71 | 0.95 | 3.2 |
| MariaDB 10.11 | 0.17 | 0.40 | 0.62 | 2.5 |
| MariaDB 11.4 | 0.32 | 0.77 | 1.02 | 4.1 |
| MariaDB 10.11 at 0.5 DB CPU, 0.25 PHP CPU | 0.37 | 0.95 | 1.54 | 33 |
| Inside a transaction, all engines | | 1.2 to 2.6 | | |

Resources: database 1 CPU and 1 GB, PHP 8.3 at 1 CPU and 128M, Docker on an Intel i5-13420H. Without
the spatial index p95 is 26 to 120 ms. Reports within 15 km (index, then `ST_Distance_Sphere`, 5,000
points, 500 queries) have p95 1.5 to 7 ms. One shape is invalid on MySQL (`0806416014`).
**Gate: pass**, with p95 well under 100 ms and clean PSGC joins.

### MariaDB error 1207

| Item | Finding (Measured) |
| --- | --- |
| Affected | MariaDB 10.5.29 and 10.11.19: 44 of 120 prepared queries in autocommit |
| Not affected | MariaDB 11.4.13; MySQL 8.4 and 9.4 (0 of 120 each); every plain `ST_Contains` lookup |
| Query | `WHERE species = ? AND report_type = ? AND day BETWEEN ? AND ? AND MBRContains(?, pt) AND ST_Distance_Sphere(pt, ?) <= 15000` |
| Cause | All 44 failures, and only they, used `range|filter` on `pt|species`: MariaDB's rowid-filter plan pairing the spatial index with another index |
| Why not elsewhere | MySQL rejects `rowid_filter` as an option, consistent with not having that plan. 11.4 never chose it for these 120 queries, so whether 11.4 is fixed is not shown |
| Cleared by | An explicit transaction, `SET SESSION optimizer_switch='rowid_filter=off'`, or `IGNORE INDEX (pt)`: each 120/120 |
| Needed in V2 code? | **Only on MariaDB 10.5 to 10.11.** On MySQL it is not needed. Since HelioHost runs MariaDB of an unpublished version, V2 should wrap its gated spatial reads in a transaction anyway: cheap, harmless on MySQL, and covered by a test |

This is one optimizer plan on two versions, not a reason to avoid MariaDB.

## E. Embedding spike

| Item | Value |
| --- | --- |
| Data | 5,000 synthetic, clustered unit vectors with 5,000 synthetic reports (40% Metro Manila). Measures cost, not match quality |
| Dimensions | 768 and 1,536 |
| Storage | `VARBINARY`, little-endian float32: 20.5 MB at 768, 39.6 MB at 1,536 |
| Flow timed | Gated SQL fetch, decode, cosine, top 20, then report fields for the top 20 and the JSON response |
| PHP | 8.3, OPcache on, JIT off, `memory_limit` 128M (Johnny's values), one process per scenario |
| Hardware | Docker on an i5-13420H: 1 CPU each for database and PHP, then 0.5 and 0.25 |
| Correctness | Top 20 matched a full sort 120/120 (gated) and 40/40 (all); each vector ranked itself first 40/40 |

| 768 dimensions | Candidates | p50 ms | p95 ms, 1 CPU | Peak MB |
| --- | --- | --- | --- | --- |
| V1's gates: species, type, 14 days, 15 km | median 1, max 33 | 1.1 to 1.4 | 3.6 to 5.7 | 4 |
| Species and type only | median 1,479 | 52 to 72 | 81 to 100 | 4 to 10 |
| All 5,000, no gate | 5,000 | 184 to 224 | 229 to 311 | 4 to 20 |

| 1,536 dimensions | p95 ms, 1 CPU | Peak MB |
| --- | --- | --- |
| V1's gates | 4.9 to 6.0 | 4 |
| Species and type only | 131 to 147 | 4 to 16 |
| All 5,000, no gate | 499 to 569 | 4 to 44 |

| MariaDB 10.11 at 0.5 DB CPU and 0.25 PHP CPU | 768: p95 ms | 1,536: p95 ms |
| --- | --- | --- |
| V1's gates, in a transaction | 46 (p50 2.8) | 56 (p50 2.1) |
| Species and type only | 395 to 398 | 798 to 804 |
| All 5,000, no gate | 1,300 to 1,304 | 2,500 to 2,691 |

At a quarter CPU, the gated p50 stays near 3 ms, but p95 rises to 46 to 56 ms. Inferred: the CPU
quota makes requests wait for their next slice. An earlier quarter-CPU run that stopped before
result construction measured about 4 ms.

**Gate: pass for the intended flow.** Gated p95 is about 1% of the 500 ms limit, and memory peaks
at 4 MB with unbuffered reads, inside 128M. Gating is mandatory: a full scan nears or passes the
limit at 1,536 dimensions or on a constrained host. Use 768 dimensions. None of the alternatives
(precomputed neighbours, a NumPy service, pgvector) is needed. On MariaDB 10.5 and 10.11 the gated
query hit error 1207 in autocommit; the transaction runs are the valid ones.

## F. Hosting

### Verdict: HELIOHOST CONDITIONAL

The one proof required: **open an account on Johnny and run the Phase 0.5 kit there**
(`scripts/spikes/heliohost/`, which supersedes `scripts/spikes/host_probe.php`; steps in
[PHASE05.md](PHASE05.md)). A full V1 deployment waits for that result. No account exists, so nothing below is
verified on Johnny itself. Do not load-test it: its [terms](https://heliohost.org/terms/) allow a
permanent ban for generating load to test limits.

| Capability | Status | Finding |
| --- | --- | --- |
| PHP | Sourced (public phpinfo) | 8.3.36; 5.6 to 8.5 offered |
| PDO MySQL | Sourced | Present |
| cURL | Sourced | 7.76.1, OpenSSL 3.5.8 |
| GD, WebP, AVIF, EXIF, Imagick | Sourced | Present |
| Memory, time | Sourced | 128M, 30 s, capped |
| Upload | Sourced | 50M |
| Disabled functions | Sourced | `exec`, `proc_open`, `shell_exec`, `system`, `popen` and others |
| Database | Sourced; version not verified | MariaDB; version unpublished |
| Spatial functions | Measured on MariaDB 10.5 to 11.4 here; not verified there | Work, with the differences in C and D |
| Remote DB | Sourced | Port 3306, enabled per user |
| Outbound HTTPS to AI APIs | Not verified | Probe tests it |
| SMTP and TLS | Partly sourced | Ports 25 and 465 open; V1 sends mail over Brevo's HTTPS API |
| HTTPS | Not verified | Wiki page not found |
| `.htaccess` | Partly sourced (forum) | `mod_rewrite` present; `Options` lines reported as rejected on Plesk, and V1 uses them in two files |
| SPA fallback routing | Not verified | `public/.htaccess` has `RewriteBase /pawsandfound/`; needs `/` |
| PUT, PATCH, DELETE | Not verified | Probe tests it |
| Session cookies | Sourced | Files handler, `gc_maxlifetime` 1440 s; V2 should use its own path and lifetime |
| Client IP | Measured once, on Johnny's info page | Real client in `REMOTE_ADDR`; an `X-Real-IP` header also present |
| Private file storage | Inferred | `open_basedir` allows the account home, so storage outside the web root looks possible |
| Cron, background work | Sourced | Scheduled tasks allowed but chrooted and counted as load; an every-minute job risks suspension. No long-lived worker |
| Resource limits | Sourced | 10,000 CPU units (100 core-minutes) and 200 GB memory a day; storage 1,000 MB including database, files and logs; log in every 30 days; AS-IS, no guarantee |

**What Johnny changes (Inferred).** Building locally and uploading by SFTP replaces Docker
deployment. AI work runs in the request, within 30 s, or from infrequent scheduled URL fetches,
rather than a worker. Embeddings are `VARBINARY`. Gated spatial reads run in a transaction. The
storage budget is about 55 MB for boundaries, 21 MB for 5,000 embeddings, and about 3,000 photos at
an assumed 300 KB each. At these measured costs, gated searches use little of the daily CPU
allowance; unbounded full scans would not.

**AI and private images.** The main PHP site can stay on Johnny with AI as hosted APIs called
during a request, as long as calls finish inside 30 s. A worker, or longer jobs, would make Railway
preferable for the whole stack, rather than splitting it.

**Evidence hygiene.** The raw phpinfo captures held the public IP address used to fetch them. They
were deleted and replaced with an allowlisted facts file, `docs/v2/evidence/johnny-capabilities.json`.
No IP, session, header or environment value is kept.

### Railway: fallback, proven, not free

V1 runs there now. [Free](https://railway.com/pricing): $1 monthly credit, 0.5 GB per service, 3
services, 500 MB volume, no custom domain. Hobby: $5 a month with $5 included. An always-on PHP and
database pair likely exceeds the free credit (Estimated). Railway supports a long-lived worker and
Docker, so it stays the choice if Johnny fails its proof. Nothing on Railway was changed.

Render and Koyeb stay alternatives only if PostgreSQL were chosen. InfinityFree is not a candidate.

## G. Architecture decision

**Architecture A remains the recommendation, now on measured evidence.**

| Question | Answer | Evidence |
| --- | --- | --- |
| PHP? | **Yes** | V1's API passed its smoke flows on four engines; nothing measured needed another backend |
| MySQL? | **Yes, the MySQL family** | Spatial and gated embeddings passed with large margins on MySQL and MariaDB |
| Docker? | **Yes, for local development** | Reproducible on five engines; XAMPP corrupted and crashed. Match the engine to the chosen host |
| PostgreSQL? | **No** | No requirement failed. PostGIS was not run because the condition for running it did not occur |
| PostGIS? | **No** | Spatial p95 under 3 ms with an index; accuracy limited by data, not database |
| pgvector? | **No** | Gated exact cosine in PHP: p95 under 6 ms |
| External AI service? | **Yes, hosted APIs** | Not benchmarked here; design choice unchanged |
| Python sidecar? | **No** | Not needed by any measured requirement, and not runnable on Johnny |

Measured design changes: `VARBINARY` instead of `VECTOR`; hires boundaries for barangays; V1's gates
mandatory before similarity; gated spatial reads in a transaction on MariaDB; the encoding check as
a gate step; a request-driven AI job design on Johnny.

## H. Risks and unresolved

1. **`api/config.local.php` may hold test settings.** An interrupted `session_activity` run could
   not restore it, and that file is blocked to me. Please check it. The gate passes with it.
2. The ITS120P rubric is still missing.
3. The reference pins need a human spot-check; boundary licensing needs confirming on HDX.
4. Johnny is unverified until its proof runs, and its MariaDB version is unknown.
5. A free host with no guarantee is a defense-day risk; keep a second tested deployment.
6. The full gate runs only on XAMPP. Running it on Docker needs a decision on `audit.py`'s
   hostname guard, which `CLAUDE.md` forbids working around.
7. Long-running local processes end when the desktop app ends its session. That interrupted work
   three times; the `0x40010004` and `0xC000026B` exits were that, not test failures, and the
   machine did not reboot.
8. `paws-deploy-2026-10-07`, outside every repository, holds October production backups with real
   personal data. It predates Phase 0 and was not touched. Decide how long to keep it.

## I. Phase 0 decision

**CONDITIONAL PASS.** Architecture A, the MySQL family, Docker for local development and the
harness all pass on measured evidence. One blocker remains, and it is about hosting, not the
architecture: HelioHost Johnny needs its probe and deployment proof, or Railway must be chosen. The
rubric and the pin spot-check should arrive before Phase 1 locks scope, but they do not block
hardening.

## J. Next authorized work (not started)

1. `null.trim` edit crash.
2. Publication and edit review bypass.
3. Report revision workflow: design, then implementation.
4. EXIF and re-encode upload pipeline, with a GPS-tagged fixture.
5. Report and upload abuse rate limiting.
6. The rate-limit reset bug.
7. Approved and private image access.
8. Fail-closed production secrets.
9. Role-based field allowlists.
10. Decoded-pixel limits.
11. Hosting proof on Johnny, which needs Kyle's account.

## Evidence

Tools are in `scripts/spikes/`, raw results in `docs/v2/evidence/`. Downloaded boundary data and
logs stay in `C:\Projects\paws-v2-phase0-evidence`. `reference_pins.csv` derives from OpenStreetMap
(© OpenStreetMap contributors). The repository and evidence were scanned for keys, tokens, cookies,
`.env` files, dumps, public IPs and raw phpinfo; only seeded `example.com` demo accounts and
`127.0.0.1` appear.
