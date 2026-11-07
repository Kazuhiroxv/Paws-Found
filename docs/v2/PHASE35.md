# V2 Phase 3.5: live-provider validation and evaluation readiness

A small pass: prove the Phase 3 design against the real providers and set up honest
evaluation. No new features, no architecture change. Labels: **measured** = run here;
**stub** = against the local stand-in; **pending** = needs something that does not exist yet.

## Live AI setup (Kyle, on this machine only)

Never paste a key into a chat, a document, a screenshot or a commit.

1. **Get the keys:**
   - Anthropic: console.anthropic.com → Settings → API keys → Create key. Add a small credit
     balance; a demo uses cents.
   - Voyage AI: dashboard.voyageai.com → API keys → Create. The free tier covers this phase.
2. **Create `C:\Projects\paws-and-found\.env.ai.local`.** It is git-ignored by `.env.*`; check
   with `git check-ignore .env.ai.local`. Put exactly these lines in it:

   ```
   AI_MODE=live
   ANTHROPIC_API_KEY=<your Anthropic key>
   VOYAGE_API_KEY=<your Voyage key>
   AI_DAILY_LIVE_CALLS=100
   ```

   `AI_TEXT_MODEL` and `AI_EMBED_MODEL` may be added to override the defaults
   (`claude-haiku-5-5`, `voyage-multimodal-3.5`) if a provider renames a model.
3. **Restart the API so it reads the file:**

   ```bash
   docker compose up -d api
   ```

   Then check that `curl http://127.0.0.1:8080/pawsandfound/api/config` shows `"ai_mode":"live"`.
   It shows the mode only, never a key.
4. **Tell Claude "keys added".** It then runs `python scripts/ai_live_check.py` (about 25 live
   calls) and fills in sections B–D and F below.
5. **To stop live calls:** delete the file and run `docker compose up -d api` again; the API
   returns to test mode.

Claude's session cannot read or write `.env*` files (a permission guard), so this step is
Kyle's.

## A. Phase 3 closure

See `PHASE3.md` §L for the gate, the private-photo fix (P3-FINAL-01), the independent review
(P3-FINAL-02) and the commit.

## B. Claude live provider

**Pending: no key yet.**

Already verified against the stub (`scripts/phase3_units.php`):
- Request shape: `x-api-key`, `anthropic-version 2026-10-21`, model, `output_config` json_schema.
- One retry on 529; no retry on 400; timeout; refusal; malformed output rejected; markup
  stripped; cache; daily ceiling.
- Usage (tokens in and out) recorded per call (LIVE-15).

`ai_live_check.py` will record live latency, the HTTP result, structured-output validity on
3 demo photos and 3 sentences, the cache hit on a repeat, and tokens.

## C. Voyage live provider

**Pending: no key yet.**

Already verified against the stub: batching (one call for several images), Bearer
authentication, WebP data URLs, rejection of malformed vectors, usage recorded.

The live check will record:
- the model and dimensions actually returned;
- embed calls on a first view versus a repeat view (the repeat must be 0);
- the sanity pairs (Milo's two photos, two different dogs, dog versus cat) with Voyage and local
  cosines. These are sanity checks only, not quality metrics.

## D. Ask Paws Data

**Measured (test mode, keyword routing and template):**
- Every allowed question was routed correctly.
- "Why" questions get the facts plus "the stored data shows what happened, not why".
- Sensitive and injection questions are declined before any model sees them.
- Answers had 0 unsupported numbers.

**Pending:** live routing and phrasing (9 questions in `ai_live_check.py`, each answer's numbers
checked against its facts).

## E. Evaluation readiness

The structure is in `docs/v2/evaluation/`: `README.md`, `photo-manifest-template.csv` and
`taglish-holdout-template.csv` (headers only). Data goes in git-ignored `eval-data/`.
`scripts/ai_eval.py` reads `PAWS_EVAL_PHOTOS`, reporting dev and holdout separately, and
`PAWS_EVAL_TAGLISH`.

| Item | Status |
| --- | --- |
| Consented photo set (about 150 photos, 30+ animals, holdout) | **Pending collection**; format, consent reference and rules defined |
| Taglish held-out set (25–50 sentences by teammates) | **Pending**; template and instructions ready; no sentences were written by Claude |
| Built-in smoke sets | Measured, but not credible as quality evidence (same author as the rules) |

## F. Cost and latency snapshot

**Pending live run.** `ai_live_check.py` sums provider-reported units per provider and estimates
cost from list prices:
- Claude Haiku 5.5: $0.10 per million input tokens and $0.50 per million output.
- Voyage multimodal: $0.12 per million tokens.

It also estimates a demo day (10 assisted filings, 20 visual-match checks, 10 questions). An
estimate, not a bill.

## G. AI-off degradation

**Measured** (`scripts/ai_degrade_check.py`):
- `AI_MODE=off`, 8/8:
  - the browser is told AI is off;
  - the three AI endpoints answer 503 `ai_off`;
  - a report is filed and published by hand, its page loads, the match queue and Reporting
    Center answer.
  - Browser: the report form has no AI panel and works by hand; the report page shows the
    traditional possible match without the visual panel.
- Live mode with an unreachable provider (no keys), 10/10:
  - photo help falls back to colours with "AI unavailable";
  - words fall back to the word rules;
  - Ask Paws Data falls back to keywords and the template, with facts;
  - visual matches fall back to colour and layout;
  - failed calls are logged as failures;
  - the same core checks pass.

## H. Open risks

To be completed at the stop gate.

## I. Decision

To be completed at the stop gate.
