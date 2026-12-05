# Paws&Found 2.0: decisions and rules

**ITS120P, Application Development and Emerging Technologies.** Recorded 4 November
2026, from decisions Kyle relayed from Ma'am Maylyn and the group on 3 November. They
have not been seen in writing from the instructor.

This file overrides older documents for V2. V1's rules remain in git at `2b9f17c`.
Full analysis: *Paws&Found 2.0 Requirements Analysis* (private doc, linked from
`docs/v2/PHASE0.md`).

## Direction

| # | Decision | Status |
| --- | --- | --- |
| D1 | AI integration is encouraged for ITS120P. V1's bar on generative AI and image recognition does not govern V2 | Confirmed by Kyle |
| D2 | The technology stack is not restricted to PHP and MySQL | Confirmed by Kyle |
| D3 | Architecture A (React, PHP API, MySQL) is the baseline because it already works and has been defended. Phase 0 evidence can overturn it | Accepted 6 Nov 2026 with Phase 0's CONDITIONAL PASS (`docs/v2/PHASE0.md`) |
| D4 | PWA is the mobile strategy, unless the ITS120P rubric explicitly requires a native APK | Planned; rubric not available |
| D5 | **Railway is the planned production target. HelioHost Johnny is an optional free alternative, not a blocker.** Public deployment is deferred to the Pre-Release Gate, 2–3 weeks before the confirmed ITS120P presentation (expected late December 2026 or January 2027), so Railway's trial covers the presentation. Do not create or activate a Railway project, and do not spend time proving HelioHost, before then. Only V1's historical Railway deployment is proven; V2 on Railway is not | Decided 6 Nov 2026 by Kyle and Elara. Phase 0.5's HelioHost kit (`scripts/spikes/heliohost/`) stays available if HelioHost is ever reconsidered |
| D6 | V1 stays intact; V2 evolves from it rather than being rewritten without evidence | Confirmed by Kyle |
| D7 | Docker databases (`docker-compose.yml`, `scripts/docker_db.py`) are V2's authoritative local development environment, with the MySQL engine matching the production target (Railway MySQL). XAMPP is legacy V1 compatibility only: do not reintroduce XAMPP assumptions into V2 | Accepted 6 Nov 2026 by Kyle and Elara |
| D8 | Embeddings are stored as `VARBINARY` and compared in PHP only after V1's gates; no PostgreSQL, PostGIS or pgvector | Accepted 6 Nov 2026 with Phase 0 |
| D9 | AI providers: Claude Haiku 5.5 (Anthropic Messages API, JSON-schema output) for photo and text suggestions and Ask Paws Data; Voyage `voyage-multimodal-3.5` (default 1,024 dimensions) for image embeddings; the browser's speech recognition for voice. Called with plain HTTPS from `api/ai.php` (no Composer SDK, which the PHP build does not have); revisit if Composer is adopted | Chosen by Kyle 7 Nov 2026; no keys yet, so live mode is built but unverified against the real APIs |

| D10 | **Gemini is a second text provider, chosen by `AI_TEXT_PROVIDER=gemini`** (default `gemini-3.5-flash-lite`), beside Claude, so live AI can be shown without paying. Same boundary (`ai_model_json()` in `api/ai.php`), schema validation, cache, budget and logging; Voyage still does image embeddings. Google's free tier may use inputs to improve its products: demonstration data only, never real reports. Built against the published reference and a local stub (GEM-1 to GEM-7). **Run live on 3 Dec 2026** with fictional data: every text and photo feature answered and validated; two defects found and fixed (PHASE35.md, "Live check with Gemini") | Chosen by Kyle 24 Nov 2026 |
| D11 | **Help assistant** (`api/help_assistant.php`, `src/pages/public/HelpAssistant.jsx`): answers only from Help passages the page picks by plain word overlap; with live AI the text model writes a short answer and names its passages, otherwise the passages are shown. Open to visitors, limited per network address (`ai_help`) | Accepted by Kyle 29 Nov 2026 |
| D12 | **Search by meaning on Explore** (`api/search_assistant.php`): a sentence becomes Explore's own filters, shown as removable chips with Undo. Every value is checked (species and colour from the database lists, a place only if written and a real PSGC city, a keyword only if written). Word rules read the sentence when AI is not live or fails. No embeddings, no new table. Limited per network address (`ai_search`) | Accepted by Kyle 29 Nov 2026 |
| D13 | **In-browser pet detection** (`src/utils/petDetector.js`): MediaPipe Tasks Vision object detector with EfficientDet-Lite0 (int8, 4.6 MB, served from `public/models/`), loaded only on the photo step. Suggests the species with a button; never fills or blocks anything. The photo is not sent anywhere for it. One new npm package, approved for this feature | Accepted by Kyle 29 Nov 2026 |
| D14 | **Web Push** (`api/push.php`): opt-in per browser, payload-less pushes signed with VAPID (ES256 via PHP OpenSSL); the service worker fetches the newest unread notification from our API, so no notification text passes through a push service. Endpoints only from known push services; only the endpoint is stored (`push_subscriptions`). Off when `VAPID_PRIVATE_KEY` is unset. No Composer dependency | Accepted by Kyle 29 Nov 2026 |
| D15 | **Saved-search alerts** (`api/saved_searches.php`, migration 018): up to five per account, made from Explore's own filters (lost/found, species, size, colour, city), each checked against the database lists. When a Pet Coordinator publishes a report, every alert it fits (not the reporter's own) gets a `search_alert` notification and a push where alerts are on. Only fields every published report shows are compared | Accepted by Kyle 1 Dec 2026 |
| D16 | **SMS alerts, simulated until a provider is paid for**: opt-in on Profile with the account's own number; sent for a possible match, a verification request or outcome, a report's review result and a saved-search alert. While no provider is configured, messages go to an outbox the person can see ("not actually sent"), so the feature demonstrates without cost (no-payment rule). **Real texts, free:** `SMS_DRIVER=android` sends through the open-source SMS Gateway for Android app (Local Server mode) on a phone on the same Wi-Fi, paid with that phone's own load, and only to numbers in `SMS_ALLOWED_NUMBERS` (seed numbers are fictional and could belong to strangers) | Chosen by Kyle 3 Dec 2026 |
| D17 | **On-site assistant** (`components/assistant/`): a chat on public and customer pages that routes each message by plain word rules (English and Filipino) to what already answers it: Help (AI-written from Help's text when live), search by meaning, the person's own cases (signed in only), or the report forms. Never confirms a match or an owner **More helpful (5 Dec 2026):** a question Help does not answer goes to the model with `general: true`: a pet question gets short general advice labelled "General advice written by AI, not from Paws&Found's Help" (no Help links; never a site feature, contact, fee or number not in Help; sick or injured animals to a vet, no medicine or dose); a site question Help does not cover is answered "not covered" with Help and a Pet Coordinator suggested; anything else is declined in one sentence. Every reply without links offers report lost, report found, search and Help. The Help page's own assistant stays Help-only. | Chosen by Kyle 3 Dec 2026 |
| D18 | **Better visual matching without training a model** (5 Dec 2026; Voyage offers no fine-tuning): (1) each photo is cropped to the box the in-browser pet detector drew before it is compared (migration 020, `report_images.pet_box`; Commons set top-1 12/18 to 14/18); (2) the photo step suggests, never requires, one or two more photos from other sides, since matching keeps the closest pair of photos; (3) the coordinator hint bar is learned from confirmed against rejected matches once there are 5 of each (lowest bar from 70 to 95 that was right 4 times in 5), else 85%. All three only change what a coordinator is shown; a person still decides. Checked 6 Dec on 32 Commons photos (top-1 15/30 whole, 21/30 cropped; on those pairs the rule learns 77% cropped and refuses to learn from whole photos), and the seed photos are cropped too (`database/seed.sql`). | Chosen by Kyle 5 Dec 2026 |

## Phase decisions

| Phase | Decision |
| --- | --- |
| Phase 0 (architecture) | **PASS FOR DEVELOPMENT** (6 Nov 2026), replacing the earlier CONDITIONAL PASS. Architecture A accepted: React/Vite, PHP REST API, MySQL family, Docker databases. PostgreSQL, PostGIS and pgvector are not justified by current measurements. Hosted AI APIs remain the future AI strategy. Public hosting and production verification move to the Pre-Release Gate |
| Phase 0.5 (hosting) | Closed without a host proof. HelioHost is no longer required |
| Phase 1 (hardening) | Authorized 6 Nov 2026: baseline hardening, workflow integrity, upload privacy and security controls. Local code changes only; no push, deploy, Railway or production change; no commit without Kyle's separate approval. **PASS** 7 Nov 2026 (`PHASE1.md` K) |
| Phase 2 (reporting, analytics, location) | **PASS** 7 Nov 2026 (`PHASE2.md` H). Kyle authorized one commit of the verified baseline through Phase 2 and the start of Phase 3; still no push, merge, deploy or Railway |
| Phase 3 (AI assistance, visual matching, Ask Paws Data) | **PASS** 8 Nov 2026 (`PHASE3.md` L): independent review had no High; its one Medium and the Lows were fixed. Kyle authorized the Phase 3 commit and a narrow Phase 3.5 live-provider pass; stop before Phase 4 |
| Phase 3.5 (live providers) | **DEFERRED-PENDING-FREE-ACCESS** 8 Nov 2026: no-payment rule (no credits, card, paid AI or Railway until near the presentation); live validation moves to the Pre-Release Gate (`PHASE35.md`) |
| Phase 4 (PWA, mobile, cohesion, a11y, i18n, demo) | **PASS — ready for Pre-Release** 8 Nov 2026 (`PHASE4.md` K); not committed until Kyle authorizes |
| Pre-Release Gate | Activate Railway, deploy V2, verify public hosting (HTTPS, methods, sessions, uploads, private images, outbound HTTPS) roughly 2–3 weeks before the presentation |

## Rules every AI feature must keep

1. AI suggestions require human confirmation.
2. AI cannot automatically publish, reject, close, verify ownership, or confirm pet identity.
3. Matching language stays "possible match" and "visual similarity". Never a guaranteed identity.
4. Every AI feature keeps a non-AI fallback. An outage removes convenience, not function.
5. Numbers come from calculated values. A model never writes a figure.

## Rules for location

6. PSGC remains authoritative for Philippine administrative geography. A geocoder only suggests.
7. Public location uses privacy-safe, coarsened data, never the reporter's exact pin. Every
   public output derives from the snapped cell.

## Report-revision model

Implemented in Phase 1 (`api/revisions.php`, migration 014; rules in `docs/v2/PHASE1.md` C).

- The approved version stays public while a material revision is under review.
- Privacy-reducing edits apply immediately.
- Matching uses approved values only.
- New images remain private until the revision is approved.
- An approved revision reruns matching.
- A revision cannot be approved while an open pairing would be made inconsistent.

## New technology test

A technology change must answer: what problem it solves, which V2 feature benefits, what V1
work is reused, what it costs to migrate, whether the team can defend it, whether it deploys
publicly, and whether the complexity is justified.

## Not started

Phase 2 (reporting and analytics), Phase 3 (AI features) and PWA functionality wait for the
Phase 1 stop gate.

## ITS120P rubric

**Not available.** Searched on 4 November 2026: file names under `C:\Projects`, Downloads,
Documents and Desktop, and text in this repository and `kyle-ai`, for "ITS120" and
"Application Development and Emerging". No match. No rubric requirement is recorded here,
because none is known. Technologies, AI, deployment, mobile, reporting, demo, documentation
and grading requirements are all unknown until Kyle obtains it. When it arrives it is
authoritative and this file must be checked against it.
