# V2 Phase 3: AI-assisted reporting, visual matching, voice and Ask Paws Data

Branch `v2/phase-0-baseline`. Phases 0–2 committed as `2ad50d3`; Phase 3 as `e5c3c08` (not pushed).
Rule throughout: **AI suggests; people decide.** No AI output publishes, rejects, closes,
confirms identity, writes report data by itself, writes SQL or invents a number.

Labels: **measured** = run here; **stub** = against a local stand-in for the provider;
**unverified** = built but not exercised against the real service.

## A. Commit checkpoint

`2ad50d3` "feat: establish Paws&Found 2.0 baseline through Phase 2" (146 files).
- Checked before staging: secret scan (test passwords only), no `config.local.php`, uploads,
  private storage, `.env`, logs or `dist/`.
- Left out: a stray mail-capture folder under `api/` (test output, flagged as its own task) and
  `docs/dbeaver-defense-queries.pdf` (V1, not V2).
- Not pushed, merged or deployed; `origin`'s push URL is still disabled.

## B. AI foundation (3A)

- **One boundary:** `api/ai.php`.
  - `ai_claude_json()` calls the Anthropic Messages API with `output_config.format`
    json_schema, then validates again in PHP.
  - `ai_voyage_embed()` sends a batch of images in one call.
  - `ai_http_post()` is the single HTTPS adapter.
  - Features never call a provider directly.
- **Providers (D9):** Claude Haiku 5.5; Voyage `voyage-multimodal-3.5` (default 1,024
  dimensions; its REST reference does not document an output-dimension parameter, so none is
  sent); browser speech recognition.
- **Modes (`AI_MODE`):**
  - `live`: hosted models.
  - `test`: no network. Every feature uses its non-AI path. This is the development default.
  - `off`: no AI features. This is the production default.
  - Production refuses `live` without both keys and refuses `test` (fail-closed config).
- **Keys:** environment only. They are never sent to the browser (`/api/config` gives only
  the mode), never in the bundle (CFG-5) and never logged.
- **Logging (`ai_requests`, migration 016):** feature, mode, provider, model, prompt version,
  request hash, outcome, latency, what the person accepted. No prompts, answers, images or
  keys (LIVE-4).
- **Cost and failure control:**
  - Answer cache by request hash (LIVE-5).
  - 20-second timeout (LIVE-10 at 2 s).
  - One retry, only on 429/5xx/529 (LIVE-6, LIVE-7).
  - A daily ceiling on live calls, `AI_DAILY_LIVE_CALLS` (LIVE-14).
  - Per-account limits: `ai_assist` 20/h, `ai_ask` 30/h (DRA-10).
  - Unchanged photos are not embedded twice (VIS-6).
- **Failure behaviour:** every AI path falls back to its non-AI path or to nothing. The report
  form works with AI off, failing or slow.
- **Live adapters tested against a local stub (stub):**
  - Request shape and headers.
  - Retry on 529 and no retry on 400.
  - Timeout, refusal, malformed output, markup stripping, cache and budget.
  - Voyage batching and malformed vectors.
  - **Unverified against the real APIs: no keys exist yet.**

## C. Image assistance (3B)

- **Live:** species, colours, size (only if visible), coat, markings and up to three "visually
  resembles" breeds (Aspin/Puspin as mixed type rather than a forced pure breed), plus whether
  the photo shows an animal. The schema uses the database's own species and colour lists;
  anything else is dropped (VAL-5–VAL-7).
- **Test and fallback:** the main colours measured from the photo's centre. No species or
  breed is claimed (PHO-1, PHO-2).
- **Every photo:**
  - Re-encoded first (EXIF/GPS removed), analysed in memory, not stored (PHO-4).
  - Quality hints with reasons: too small, blurry, dark (PHO-5, PHO-6).
  - Duplicate warning (PHO-3).
- **Confirmation UX (`AiAssistPanel`):**
  - Each suggestion is listed with its source (AI / photo colours / your words).
  - A field already filled is unticked and says what it would replace.
  - "Use the ticked details" or "Ignore".
  - Breed resemblance is shown as text, never put in the breed field.
  - Accepted values go into the ordinary form and are saved as the reporter's own entries.
  - What was accepted (all/some/none) is recorded for evaluation (DRA-8).

## D. Visual matching (3C)

- **Pipeline:**
  1. V1-style gates in SQL: published, open, opposite type, same species, within 30 days,
     within 25 km (or the same province/area without pins), public photos.
  2. Exact cosine in PHP on the few candidates.
  3. The top 5.
- **Storage:** `image_embeddings`, one row per image per model: dimensions, source SHA-256,
  float32 `VARBINARY`. A changed photo is redone (VIS-7).
- **Two vector kinds, never compared with each other:**
  - Voyage embeddings (live).
  - A local colour-and-layout descriptor (always available; not AI). The answer says which
    was used (VIS-3).
  - The local descriptor ranks but discriminates weakly: unrelated dogs scored 86–97% in the
    seed data.
- **Scores:** "Visual similarity N%" beside "Traditional match score N / 100"; never merged
  (VIS-2).
- **Side by side:** "Compare side by side" opens the V1 `MatchPairCard`: both photos, the
  aligned and conflicting characteristics, dates and coarse places. The visual block is beside
  it, with "not proof it is the same animal; worth human verification".
- **Privacy:**
  - A report waiting for review is never a candidate (VIS-8).
  - Only the owner, coordinators and administrators see a report's visual matches (VIS-5).
- **Duplicate and copied photos:** exact (SHA-256) or near (difference hash within 6 of 64
  bits). This is a warning only, never a match or a rejection.

## E. Multimodal reporting (3D)

- The photo and the words are suggested together.
- The person's own words win for anything they said; the photo fills the rest; a disagreement
  is shown ("the photo suggests Black").
- **Place:** never inferred from the photo or its metadata. The spoken or typed landmark is
  offered as text, and the reporter still chooses the province and city (`needs: ['place']`).
- **Date and time:** "today/yesterday" and a time of day become a date and an approximate
  time, marked approximate.

## F. Voice (3E)

- **Controls:** Speak / Stop.
- **Language:** Filipino/Taglish (`fil-PH`) or English (`en-PH`).
- **Flow:**
  1. Recognised words are appended to the text box, where they can be read and edited.
  2. "Suggest details" uses them.
  3. Nothing is submitted by voice.
- **Microphone:** asked for only on Speak. Where the browser has no speech recognition the
  button is replaced by a note, and typing works.
- **Privacy note shown:** in Chrome the audio goes to the browser's speech service (Google).
- **Taglish structuring (word rules, non-AI path):** report type, species, colours (with
  Filipino -ng forms), size, today/yesterday, time of day, and the place words after
  "malapit sa / sa may / near".
- **Unverified:** real speech recognition quality. It cannot run in the automated browser.

## G. Coordinator AI tools (3F)

`GET /api/reports/{id}/triage` (coordinators and administrators) and `TriagePanel` on a pending
report. Hints, each with the server's reason:
- missing photo, features, description length or pin;
- photo quality;
- a photo used in another report (exact or near);
- a strong visual match that passed the gates (85% with AI embeddings, 95% with the local
  descriptor; both are first guesses, not tuned).

Hints decide nothing (TRI-4) and never claim identity (TRI-3).

## H. Ask Paws Data (3G)

- **Allowlisted functions only:** `filed_counts`, `recovery`, `species_breakdown`,
  `city_distribution`, `review_queue`, `status_now`. Each reads a Phase 2 section through
  `api/analytics.php`; no metric is computed twice.
- **Flow:**
  1. The question is mapped to a function and a range (model in live; keywords otherwise).
  2. PHP runs trusted SQL.
  3. The result becomes labelled facts.
  4. A sentence is written (model in live, numbers checked; a template otherwise).
  5. The page shows the facts table under every answer.
- **Verified numbers:** `ask_numbers_supported()` rejects any number in a model's sentence that
  is not a fact or part of the period's dates. The template sentence is used instead
  (VAL-1–VAL-4, ASK-7).
  - Limitation: it checks that a number exists among the facts, not that it is attached to the
    right label.
- **Declines:**
  - Rule-based, applied before any model (ASK-10–ASK-16): people, contact details, accounts,
    IP addresses, exact places, and anything off-topic. Live-mode routing never overrides a
    rule decline.
  - "Why" questions get the numbers plus "the stored data shows what happened, not why"
    (ASK-8).
  - City answers keep the fewer-than-3 fold (ASK-9).
- **Model context:** the model sees only the question and the function list (routing), or the
  question and the facts (phrasing). Never the database, schema, logs or report text.

## I. Evaluation (3H)

`scripts/ai_eval.py` writes `docs/v2/evidence/phase3/eval-<mode>.json`.

| Target | Result | Status |
| --- | --- | --- |
| Taglish structured-field F1 ≥ 0.8 | 1.0 (P 1.0, R 1.0) after adding Filipino -ng forms; 0.981 before | **Smoke only**: 20 sentences written by the rules' author, so optimistic |
| Ask Paws Data function selection ≥ 90% | 100% of 20 | **Smoke only**, same caveat |
| Hostile/sensitive declined 100% | 12 of 12 | Smoke set |
| Zero mismatched numeric claims | 0 of 20 answers | Template phrasing (test mode); live phrasing unmeasured |
| Species ≥ 98%, colour ≥ 80%, breed top-3 ≥ 80%, false pure-breed on Aspins ≤ 10% | — | **Pending dataset**: about 150 consented photos of at least 30 animals, no people or addresses, with a holdout |
| Visual recall@5 beats V1 text score | — | **Pending dataset** |
| Quality-checker false flags ≤ 5% | — | **Pending dataset** |
| Explanations traceable / not contradictory | Every hint and match carries its reason and both scores | Structural, not measured on a set |

Next evaluation steps:
- A held-out Taglish set written by teammates who have not read `ai_draft_rules()`.
- The consented photo set (format in `scripts/ai_eval.py`).
- Then a live run once keys exist.

## J. Security review (inline, by the implementing agent; not independent)

| Area | Finding |
| --- | --- |
| Prompt injection | User words sit inside `<said>`/`<question>` tags with an explicit "data, not instructions" line; output is schema-constrained and re-validated; an injected instruction can at worst change a suggestion the person still reviews (DRA-5, ASK-16) |
| Malicious text and filenames | File names are never echoed (PHO-9); markup is stripped from AI text (LIVE-11); React escapes everything; no `dangerouslySetInnerHTML` |
| Raw logs to models | None. Ask Paws Data sends only the question, the function list or the facts |
| Sensitive analytics | Rule declines first; aggregates only; city fold kept |
| Exact location | EXIF removed before analysis; places never inferred from photos; visual matches add only V1's coarse distance sentence (whole kilometres) |
| Cross-user private photos | Candidates are published with public photos only; a pending report's private photos are compared only in a coordinator's triage (VIS-8) |
| Duplicate-photo side channel | **Fixed (P3-FINAL-01):** a customer's duplicate check searches only public photos of published reports and the customer's own reports' photos. Another account's private photos are excluded in the SQL itself, so they cannot change the answer, the count or the work done; revision photos are never searched; coordinators and administrators search all report photos (role matrix). Tests DUP-1 to DUP-6 |
| Provider secrets | Environment only; not in `/config`, the bundle or logs; production refuses live mode without keys; stub URLs ignored in production (MODE-5) |
| Unrestricted SQL | No model-written SQL; ids are cast to integers; bound parameters elsewhere; a SQL-shaped question is just declined (ASK-15, ASK-17) |
| CSV/export | AI answers are not exported; Phase 2 CSV neutralization unchanged |
| Unsupported numbers | Number check plus template fallback; limitation in H |
| Abuse and cost | Per-account rate limits, a daily live ceiling, a cache, bounded indexing per request (40 images) |

**Independent review (P3-FINAL-02, read-only agent, Phase 3 AI only): no High, one Medium.**
Authorization, private photos, XSS, SQL and key handling were verified sound by reading.

| Finding | Status |
| --- | --- |
| **M-1** One account could use up the shared daily live-call allowance (20/h assist, no daily cap; visual matches unlimited; failed embeddings retried on every view and not traced to a user) | **Fixed:** `ai_assist_day` 60/day per account, `ai_visual` 60/h on visual matches and triage, embedding stops for 15 min after 3 failures, embedding calls carry the user id (REV-1–REV-5) |
| L-1 Private photos of other users sent to Voyage by the backfill | **Fixed:** AI embeddings only for public photos; private ones get local fingerprints (REV-4) |
| L-2 Draft answers cached with no owner or expiry; request hashes unsalted | **Fixed:** drafts not cached; request hashes keyed with the server secret |
| L-3 Numbers check accepted date parts ("2026", "7") as facts | **Fixed:** dates allowed only as whole dates (VAL-9). Still open: number words, units and trend words are not checked; the facts table is always shown |
| L-4 AI free-text suggestions pre-ticked (text read from a photo could reach a public field) | **Fixed:** AI-written free text starts unticked |
| L-5 `AI_MODE=off` left visual matches and triage running | **Fixed:** both answer 503 `ai_off` (OFF-3) |
| Info-3 Report-existence oracle in visual matches | **Fixed:** same 404 as a missing report (VIS-10) |
| Info-4 Draft validator accepted any JSON | **Fixed** (VAL-10) |
| Info-5 Unguarded keys in the Ask router | **Fixed** |
| Info-1 Cache-timing: a cached photo answer is faster (live mode) | Open, low value; fix if wanted: per-user cache key |
| Info-2 Distance sentence from exact pins (whole kilometres) | Open; judged not exploitable; align with public coordinates in Phase 4 |
| Info-6/7 Triage on a report without a location row; 40-image index batch; `anthropic-version` header unconfirmed by the reviewer's (third-party) sources | Open; the header is from the official Claude API reference and will be confirmed by the first live call |

## K. Tests

- `scripts/phase3_ai.py` (`npm run test:phase3`, gate step `phase3`): **108/108** in about 30 s,
  including the PHP unit checks run in the container (`scripts/phase3_units.php` with
  `scripts/phase3_stub.php`), the duplicate-privacy cases (DUP) and the review fixes (REV).
- `scripts/ai_degrade_check.py`: AI off 10/10; provider unavailable 10/10.
- `scripts/ai_eval.py`: see I.
- Browser smoke, with the seeded accounts:
  - The report form assistant: photo + Taglish text, review, Use, feedback recorded.
  - Visual matches and the side-by-side comparison as the owner.
  - Triage as a coordinator.
  - Ask Paws Data: a "why" question, and a decline.
  - Phone width (390 px) for the assistant and the Ask card.
  - No console errors from the new components.
- Lint, build, i18n 22/22.
- Full gate: see L.

## L. Phase 3 decision

**PASS** (8 November 2026).

- **Full gate:** 36/39 (logs: `paws-v2-phase0-evidence/phase3/gate-phase3-final`). Every browser
  and AI suite passed. The three failures:
  - `migrations`: the index order in `schema.sql` differed from the migrated database. The key
    was moved, and the step reran 70/70.
  - `audit` AU-37: `/config` now carries `ai_mode`, and the test was updated.
  - `publication` NT-2: passed 72/72 on rerun. ED-09 in `audit` also failed once and passed on
    rerun. Both read the database twice for one check and are timing-sensitive; a separate local
    session may have been using the same database. Tracked as test reliability, not product.
- **After the privacy fix and the review fixes**, the affected steps were rerun:
  - `migrations`, `publication`, `phase3`: pass (`gate-phase3-rerun`);
  - `audit`: pass on its rerun (`gate-phase3-rerun2`);
  - `lint`, `build`, `bundle`, `audit`, `phase3`: 5/5 (`gate-phase3-review-fixes`).
- **Conditions met:** gate evidence acceptable; private-photo side channel fixed; Phase 3 tests
  green; no unresolved High or Medium.

## M. Recommended Phase 4 (not started)

- PWA and installability.
- Alerts, only if justified.
- Camera-first mobile reporting, using the assistant.
- Dashboard cohesion.
- Accessibility and Filipino polish, including Filipino metric definitions and AI answers.
- Pre-release: Railway, live AI keys behind `AI_MODE=live`, an independent security review,
  the consented photo set, and a live evaluation run.
