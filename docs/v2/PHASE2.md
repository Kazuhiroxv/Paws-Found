# V2 Phase 2: Reporting, Analytics and Location Intelligence

Branch `v2/phase-0-baseline`, nothing committed. Local Docker stack only (D7). No AI, no new
npm package, no PDF or chart library, no new service.

## A. Phase 1 closure

Phase 1 is **PASS: ready for Phase 2** (`docs/v2/PHASE1.md` §K). P1-FINAL-01 (stale initial
review) is fixed and tested, and P1-FINAL-02's cumulative evidence is in PHASE1 §J. The open
Low/Info items are listed there and do not block.

## B. Reporting & Analytics Center

`/staff/analytics` and `/admin/analytics` share one page (`ReportingCenterPage`) and one API
(`api/analytics.php`).

| Section | Shows | Who |
| --- | --- | --- |
| Overview | lost and found filed, returned, recovery rate, median days to return, waiting for review, open cases, new accounts; trend; species; published reports by status | staff, every admin level |
| Recovery | recovery rate (and by species), returned trend, confirmed matches, open reports by age, reports by city | staff, every admin level |
| Operations | review queue and oldest wait, revisions waiting, median hours to first review, review decisions, flags, pairings by state | staff, every admin level |
| Data quality | missing details (photo, pin, coded place, time, features, breed, short description), first-review rejection rate, reports revised | staff, every admin level |
| Security | failed sign-ins, lockouts, over a rate limit now, events by action/outcome, accounts by role/status | Super Administrator (`view_security_logs`) |

The server enforces this: guest 401, customer 403, security without the capability 403
`admin_level`. The page hides the Security tab as a convenience, not as the control.

**Report packs** preset a range and section; the computation is the same for all:
daily = today/operations, weekly = 7 days/operations, monthly = this month/overview,
yearly = this year/recovery, custom = chosen dates/overview. Pack, range and section live in
the URL, so a view can be bookmarked or shared between coordinators.

### Dates and time zone (one rule, in `analytics_range()`)

- A day is a **Philippine calendar day** (Asia/Manila, UTC+8, no DST), the same "today" as
  the rest of the app (`app_today()`).
- The database stores UTC (`api/db.php` sets `time_zone '+00:00'`). A range is the
  half-open UTC interval [`from` 00:00 Manila, day after `to` 00:00 Manila).
- Ranges: `today`, `7d` and `30d` end today and include it; `month` runs from the 1st;
  `year` from 1 January; `custom` takes `from` and `to` (YYYY-MM-DD). The end may not be after
  today and the range may not exceed 731 days. Anything else is 422 `bad_range`.
- **Previous period** = the same number of days immediately before.
- Trends bucket by Manila day up to 62 days, by month beyond; empty buckets show as 0.

### Metric definitions

Every number is a count or a duration from stored rows; nothing is estimated. Each response
carries its definitions, and the page shows them under "What each number counts".

| Section | Metric | Definition |
| --- | --- | --- |
| overview | `filed_lost` | Lost reports filed in the range (pet_reports.created_at), whatever their state now. |
| overview | `filed_found` | Found reports filed in the range (pet_reports.created_at), whatever their state now. |
| overview | `reunited` | Reports that reached Returned in the range (status_logs, new status returned; each report once). |
| overview | `rejected` | Review decisions "not approved" made in the range (publication_logs). |
| overview | `new_accounts` | Customer accounts created in the range (users.created_at, role user). |
| overview | `published_now` | Reports published right now, whenever they were filed. |
| overview | `pending_review_now` | Reports waiting for a Pet Coordinator right now; oldest_hours is the longest wait since filing. |
| overview | `active_now` | Published reports right now that are Active or Possible Match. |
| overview | `recovery_rate` | Of the lost reports filed in the range and published, the share that now show Returned. Numerator: those Returned. Denominator: lost, published, filed in the range (removed excluded). Recent reports have had less time to be resolved, so a short recent range reads low. |
| overview | `median_days_to_return` | For reports that reached Returned in the range: the median days from filing to Returned. |
| recovery | `confirmed_matches` | Pairings a Pet Coordinator confirmed in the range (match_claims.updated_at, status confirmed). |
| recovery | `by_place` | Published reports filed in the range, by city. Cities with fewer than 3 reports are grouped as Other places so a count cannot point at one report. |
| recovery | `aging_open` | Published reports open right now (Active or Possible Match), by days since filing. |
| operations | `pending_revisions_now` | Changes to published reports waiting for a Pet Coordinator right now. |
| operations | `median_review_hours` | For first-review decisions (approve or not approve) made in the range: the median hours from the submission they answered to the decision. |
| operations | `pairings_suggested` | Possible matches the matching rules suggested in the range (match_claims.created_at). |
| operations | `moderation` | Flags raised and resolved in the range (moderation_cases), and those open now. |
| quality | `filed` | Reports filed in the range (pet_reports.created_at) and not removed: the denominator of every missing-detail share. Unlike the overview, removed reports are left out. |
| quality | `quality_checks` | Of the reports filed in the range (removed excluded), how many lack each detail. These are gaps, not errors: a finder may have no photograph. |
| quality | `first_review_rejection_rate` | Of the first-review decisions made in the range, the share "not approved". |
| quality | `reports_revised` | Published reports whose owner submitted changes in the range (report_revisions). |
| security | `failed_sign_ins` | Failed sign-in attempts in the range (audit_logs, login_failed). |
| security | `accounts_locked` | Accounts locked after repeated failed sign-ins in the range (audit_logs). |
| security | `rate_limited_now` | Accounts or addresses over a rate limit right now, by action (counts only; no identities). |
| security | `events` | Security and administration events in the range, by action and outcome (audit_logs). Counts only. |

"Now" metrics are a snapshot at request time and ignore the range; the page labels them "now".

### Privacy

Aggregates only: no names, emails, phones, addresses, pins, IP addresses or free-text notes.
Places are cities; a city with fewer than 3 reports in the range folds into "Other places"
(`ANALYTICS_MIN_CELL`). Tested: ANA-30 to ANA-32, CSV-8.

## C. Exports

- **CSV**: `GET /api/analytics/export?section=…&range=…` takes the same role check and range
  rules as the screen and gives the same numbers (CSV-6). It is UTF-8 with a byte-order mark,
  so Excel reads "Parañaque", and sent as an attachment with `no-store`.
- **Formula injection**: any text cell starting with `=`, `+`, `-`, `@`, tab or CR gets a
  leading apostrophe (`csv_cell()`); numbers stay numbers. Tested on `=SUM(A1:A9)`, `+cmd`,
  `-1+1`, `@formula`, tab and CR (CSV-1), and end-to-end with a hand-typed legacy place name
  `=HYPERLINK(…)` (CSV-7).
- **Print / PDF**: the browser's print stylesheet. Workspace navigation and the controls are
  hidden; a print header names the section, range and when it was generated. Checked by
  rendering to A4 PDF in headless Chrome (3 pages for Recovery).

## D. Analytics: what the numbers can and cannot say

- The recovery rate is about reports filed in the range, so a short recent range reads low.
  The definition says so.
- `filed_*` in the overview counts every report filed, including ones later not approved;
  data quality's `filed` excludes removed reports. Both are defined.
- Security events come from `audit_logs`, so they cover only what that table records.
  Rate-limit counts are the current window only; there is no history to trend.
- Metric definitions are in English in both languages; the labels around them are translated.

## E. Location UX (2C)

Migration **015** adds `ph_city_boundaries`: one simplified boundary (about 100 m), bounding
box and centre per PSGC city or municipality. All 1,642 cities have one. Rows load from
`database/reference/ph_city_boundaries.sql` (2 MB; philippines-json-maps v1.1.0, PSGC 3rd
quarter 2026; NAMRIA/PSA via OCHA, CC BY-IGO), built by `scripts/build_city_boundaries.py`.
There's no spatial index, so the same SQL runs on MySQL and MariaDB: a bounding-box
prefilter, then `ST_Contains`.

- **Form → map**: choosing a city moves the map to its centre (zoom 13) while no pin is set.
  Nothing is placed; the centre is never stored or shown as a location.
- **Map → form**: a dropped pin asks `GET /api/reference/locate?lat&lng`, which returns PSGC
  codes and names or null (sea, outside the Philippines, gaps between simplified shapes).
  - No city chosen: "This pin is in X, Y." [Use X]
  - Same city: nothing to say.
  - Different city: "You chose Y, but the pin is in X." [Use X] [Keep Y] [Move the pin].
  - The form is never changed without the reporter's click.
- **Public coarsening is unchanged**: public pins are still snapped to the grid (Phase 1
  SHAPE-3), and analytics carries no pins (ANA-32).

## F. Pages and screens checked in the browser

| Screen | What was seen |
| --- | --- |
| `/staff/analytics` (Pet Coordinator), desktop | Overview, Recovery, Operations, Data quality render; Security tab absent; numbers equal the API |
| `/staff/analytics` at 390 px | No horizontal overflow (scrollWidth 390) |
| `/admin/analytics` (Super Administrator) | All five sections, including Security; no raw keys |
| Same, Filipino | All five sections translated; no raw keys |
| Print (headless Chrome, A4) | Sidebar and controls hidden, print header shown, definitions printed |
| `/report/lost`, Location & date | Choosing Makati recentres the map; a pin in Makati says nothing; a pin in Pasay prompts the mismatch; Use / Keep / Move the pin each work; no console errors |

Not checked in the browser: the "Use X" prompt with no city chosen (covered by component
logic and LOC-1), and analytics at 768 and 1366 px.

## G. Tests

- `scripts/phase2_analytics.py` (`npm run test:phase2`, gate step `phase2`): **59/59**.
  - ANA: access by role, ranges and the Manila day boundary, numbers versus SQL, definitions,
    empty range, privacy fold, no personal data.
  - CSV: role-aware export, BOM, injection cells, equality with the screen, no private fields.
  - LOC: four real cities, sea/abroad/WPS give null, bad input 422, Metro Manila centres fall
    in their own city, every city has a boundary.
- Migration parity 67/67 (015 on MySQL 8.4, 9.x and MariaDB 10.11); i18n 22/22; lint, build,
  bundle check pass.
- **Full gate (once, 7 Nov 2026):** 36/38 steps passed in one run (logs:
  `paws-v2-phase0-evidence/phase2/gate-phase2-final`), among them `phase1` 92/92, `phase2`
  59/59, `audit`, `migrations` 67/67, `ui` 66/66, `a11y` (no violations), `i18n` 22/22 and
  `i18n-ui` 60/60.
- **The two failures were tests that still expected the pre-Phase 2 behaviour:**
  - `report-ui` MAP-1/MAP-4 checked the whole-country view after a city was chosen; since 2C,
    choosing a city moves the map there. The checks now run before a city is chosen, and a new
    MAP-7 checks the recentring.
  - `admin-levels-ui` MOD-UI-1 expected a Moderator's navigation without Reports & Analytics,
    which Phase 2 gives every administrator level.
- Only those two steps were rerun: **2/2 passed** (`report-ui` 49/49, `admin-levels-ui` 33/33;
  logs: `gate-phase2-rerun`). Nothing in the product changed between the runs.

## H. Decision

**PASS** (7 November 2026). The Reporting Center, exports, metric definitions, place
suggestions and migration 015 are verified. Open, non-blocking:
- the Filipino strings need a team review;
- the metric definitions are in English only;
- the analytics have not been browser-checked at 768 and 1366 px.

## I. Recommended Phase 3 (AI), not started

To be proposed after the gate. Any AI feature must follow `docs/v2/DECISIONS.md`: it
suggests, a person confirms, and it keeps a non-AI fallback.
