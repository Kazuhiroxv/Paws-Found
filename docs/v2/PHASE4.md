# V2 Phase 4: PWA, mobile UX, cohesion, accessibility, i18n and demo readiness

Branch `v2/phase-0-baseline` on top of `e5c3c08` (Phase 3). Phase 4 is **not committed**
(Kyle authorizes commits separately). No push, no deployment, no Railway, no paid service.

## A. Phase 3.5 status

**DEFERRED-PENDING-FREE-ACCESS** (`PHASE35.md`):
- No payment of any kind was made, started or requested.
- Neither provider's free access could be confirmed from official sources without a payment
  method. Anthropic's free starter credit appears only on third-party pages; Voyage's official
  page says Tier 1 needs a payment method.
- Live validation moves to the Pre-Release Gate.
- Phase 3 stays PASS. Test mode, AI-off mode and provider-unavailable fallback are verified
  (`ai_degrade_check.py`).

## B. PWA (4A)

- **Manifest** (`public/manifest.webmanifest`):
  - name, short name, description;
  - `start_url` and `scope` `./` (works at `/` and at `/pawsandfound/`);
  - standalone;
  - theme `#157a78` (teal), background `#fbf9f6` (the page canvas);
  - shortcuts to the lost and found forms.
- **Icons** (`public/icons/`, built by `scripts/build_pwa_icons.py` from the existing logo
  mark): 192 and 512 px, a maskable 512 inside the 60% safe zone, and an Apple touch icon.
  `index.html` links the manifest and touch icon; `.htaccess` gives `.webmanifest` its type.
- **Service worker** (`public/sw.js`, registered by `src/pwa.js` in production builds only):
  - `/api` is never touched: no report data, photos or sign-ins are cached.
  - Hashed build files: cache first.
  - Page loads: network first, falling back to the cached app shell, then `offline.html`.
  - Old caches are dropped on update.
- **Honest offline:**
  - A strip under the navigation: "You're offline. Reconnect to submit or refresh live report
    data." (English and Filipino).
  - The report form disables Submit and Save draft and says why, keeping the answers on the
    page.
  - Nothing is queued or presented as sent.
- **Measured** (`npm run test:pwa`, Chrome on a production build): **8/8**.
  - Manifest valid; Chrome's `getInstallabilityErrors` returns none.
  - The worker controls the site.
  - Offline: a reload shows the cached app with the notice; a never-visited page still opens
    the shell; the form refuses to submit.
  - No `/api` response was cached.

## C. Mobile reporting (4B)

- **Camera:**
  - "Take a photo" (`capture="environment"`) in the Photos step and in the AI assistant.
  - Shown only on touch screens (`pointer: coarse`); a desktop never sees a duplicate picker.
  - Choosing an existing photo and skipping AI stay available; the camera is never required.
- **Touch targets:** small buttons are 44 px tall on touch screens (36 px with a mouse), as is
  the voice language select. These cover the AI panel, the Use / Keep / Move the pin choices
  and the revision buttons.
- **Checked in the browser:**
  - At 375 px with touch emulation: assistant, camera option shown, no horizontal overflow.
  - With a mouse: camera option hidden, 36 px buttons.
- **Already covered:**
  - The map, the mismatch prompt and the wizard at 390 and 820 px are tested by `report-ui`
    (MAP-1 to MAP-7, every run).
  - The Reporting Center at 390 px (Phase 2), and at 768 px in this phase.

## D. UX cohesion (4C)

Walked the customer, coordinator and administrator journeys in the browser across Phases 2–4.
Fixed:
- **A report shown twice without explanation:** a visual-match candidate that is already a V1
  possible match now says "Already a possible match" (`visual.php` `paired`, checked on Milo's
  report).
- **Filipino terms for "photo":** V2 strings used *litrato* while the app uses *larawan* (95
  times); the V2 strings now use *larawan*.
- **Reporting Center tiles** left one tile alone on a row at tablet width; rows are now even
  (4 or 3 across by count).
- **Earlier V2 fixes** that belong here:
  - the AI-off switch hides every AI panel and turns off its endpoints;
  - the coordinator sees review hints on the report they are deciding;
  - Reports & Analytics is in every staff and admin navigation.

Not changed (would be a redesign): the V1 page structure and navigation, which already work.

## E. Accessibility (4D)

- The axe-core suite (`npm run a11y`) now also audits:
  - the Reporting Center (overview, recovery, security, Filipino);
  - Ask Paws Data with an answer and its facts table;
  - the report assistant with suggestions shown;
  - a report with visual matches (owner);
  - a pending report with review hints (coordinator).
- **Found and fixed:**
  - Critical: the camera inputs had labels that are hidden on desktop. They now carry
    `aria-label`.
  - Serious: the "Already a possible match" badge contrast. It now uses dark teal on pale teal.
- **Result:** no violations across all **60** audited pages.
- **Earlier V2 work:** server-written English text (metric definitions, review-hint reasons,
  Ask answers) is marked `lang="en"` so screen readers pronounce it correctly in Filipino mode.

## F. i18n (4D)

- Every new V2 string exists in English and Filipino; the i18n checks pass (22/22) and
  `i18n-ui` runs in the gate.
- One word for each status (the I18N-T1 check); no raw keys on any V2 screen (checked in the
  browser in both languages).
- **Manual-review items for the team** (not claimed as native quality):
  - all V2 Filipino strings: `analytics.js`, `ai.js`, `revision.js`, `placeSuggest`, offline;
  - the Reporting Center metric definitions and Ask Paws Data answers, which are still English
    from the server;
  - the AI review-hint reasons;
  - `staff.js` still mixes *litrato* and *larawan*.

## G. Visual polish (4E)

Kept the established identity (teal and amber, warm customer surfaces, teal staff workspace).
Phase 4 changes:
- even analytics tile rows;
- touch-sized controls;
- the camera option;
- the paired badge;
- the offline strip in the same dark tone as the session notices.

The V2 panels (assistant, visual matches, review hints, Ask) already follow the card,
empty-state, loading and error patterns, and were checked at 375/390, 768 and desktop widths.

## H. Demo readiness (4G)

- **`docs/v2/DEMO.md`:**
  - a 13-step deterministic script in AI test mode, covering every V2 feature end to end;
  - the reset command, so the numbers repeat;
  - the accounts and the photo to use;
  - what to do if a step misbehaves;
  - what is a stand-in and what is AI.
- **AI off on stage:** `docker compose -f docker-compose.yml -f docker-compose.ai-off.yml up -d api`
  (wins over any key file), and `docker compose up -d api` to restore.
- **Demo data:** the existing fictional seed (`src/mock/` → `database/seed.sql`). Nothing real
  is used, and analytics run on the seed only.
- **No live external call** is needed during the defense.

## Notifications (4F)

**Deferred.** Web Push needs VAPID keys, a subscription store, a sending service and
permission UX. That is significant server work, and it is not needed for the demonstration.
The existing in-app notifications are unchanged.

## I. Tests

Focused, during the phase:
- `test:pwa` 8/8;
- `a11y` clean on 60 pages;
- i18n 22/22;
- `phase3` 108/108 before Phase 4;
- lint and build;
- browser smoke at 375, 768 and desktop.

**Comprehensive gate (once): 39/40** (logs: `paws-v2-phase0-evidence/phase4/gate-phase4-final`).
- Passed include: `ui` 66/66, `report-ui` 49/49, `a11y` (no violations), `i18n-ui` 60/60,
  `phase1`, `phase2`, `phase3`, `audit`, `migrations`, and the new `pwa` 8/8.
- The one failure, `lint`, was configuration, not code:
  - ESLint read the PWA check's generated preview build in `.tmp/`;
  - the new `public/sw.js` uses service-worker globals.
- `eslint.config.js` now ignores `.tmp` and gives `public/sw.js` the service-worker globals.
  Only the `lint` step was rerun: **1/1** (`gate-phase4-rerun`).

## J. Open pre-release items

- Railway activation and public deployment (Pre-Release Gate).
- Web Push on Railway (D14): generate a **separate production** key pair with `scripts/vapid_keys.php` and set `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` (a real team `mailto:`) as Railway variables; never reuse the development key. Push needs HTTPS, which Railway provides.
- Live Anthropic and Voyage validation, if free access is not available (no-payment rule).
- Legacy-photo migration on production (`scripts/privatize_legacy_photos.php`).
- The consented photo evaluation set and the Taglish held-out set (`docs/v2/evaluation/`).
- Production stack-trace hardening (a Phase 1 Low).
- Production backup clean-up.
- The exact ITS120P presentation date.
- Team review of the Filipino strings.
- Web Push, if wanted.
- Two intermittent gate checks (publication NT-2, audit ED-09) to harden.
- `api/mail.php` (the clean-up task's fix) to commit, and the stray mail-capture folder to
  delete.

## K. Decision

**PASS — ready for Pre-Release** (8 November 2026), for Kyle and Elara to review.

The open items in J are all Pre-Release or team-review work. The Pre-Release phase (Railway,
public deployment) waits for their explicit authorization.
