# AI evaluation data (V2 Phase 3.5)

Two sets are needed before any AI quality claim. Neither exists yet. Until they do, the
targets in `docs/v2/PHASE3.md` §I are **pending**, and the numbers from the built-in smoke sets
are plumbing checks only.

Measured with:

```bash
python scripts/ai_eval.py
```

Run it with the Docker stack up. Set `PAWS_EVAL_PHOTOS` and/or `PAWS_EVAL_TAGLISH` to include
the sets below. It writes `docs/v2/evidence/phase3/eval-<mode>.json`.

## 1. Consented pet photo set

**Where:** `eval-data/photos/` in the repository. It is git-ignored, and real photos never go
into Git without Kyle's explicit approval. Point `PAWS_EVAL_PHOTOS` at the folder.

**Target:**
- About 150 photos of at least 30 animals.
- Several views of each animal (front, side, face, full body), in different lighting and
  backgrounds.
- Same-animal pairs, and lookalike pairs of different animals (two brown aspins, two black
  cats).

**Rules:**
- No people.
- No house numbers, street signs or anything that shows an address.
- Remove the original files' location data (any photo editor's "remove location" works; the
  app's own re-encoding also strips it).

**Consent:**
- Each animal's owner (or the teammate who took the photo of their own pet) agrees in writing
  that the photos may be used to test the system and shown in the class presentation.
- Keep the consent records outside the repository; the manifest holds only a reference.

**Holdout:**
- Mark about one animal in five `holdout` *before* looking at any results.
- Report the holdout numbers separately.
- Never tune thresholds or prompts on holdout rows.

**Manifest:** `eval-data/photos/labels.csv`, from `photo-manifest-template.csv`. One row per
photo; `animal_id` is the same for every photo of one animal.

| Column | Meaning |
| --- | --- |
| `file` | File name inside the folder |
| `animal_id` | Same id for every photo of the same animal (e.g. `A07`) |
| `split` | `dev` or `holdout` |
| `species` | `dog`, `cat`, `bird`, `rabbit` or `other` |
| `primary_color`, `secondary_color` | From the app's colour list (Black, White, Brown, Grey, Cream, Tan, Golden, Orange, Red, Yellow, Green, Blue, Peach, Brindle, Calico, Tricolour, Other); secondary may be blank |
| `breed` | The breed if known, else blank |
| `is_aspin` | `1` for an Aspin/Puspin or clearly mixed animal, else `0` |
| `view`, `lighting`, `background` | Short words, e.g. `side`, `indoor`, `grass` |
| `lookalike_of` | Optional: the `animal_id` of a different animal it is easily confused with |
| `consent_ref` | Where the consent is recorded (e.g. `consent-2026-11-A07`), never the person's details |
| `contributor` | Teammate who collected it |

**What it will measure:**
- Species accuracy, colour agreement, breed top-3 (listed breeds).
- False pure-breed claims on Aspins.
- Visual recall@5 versus the V1 text score.
- Quality-checker false flags.

## 2. Taglish held-out utterances

**Why:** the 20 sentences in `scripts/ai_eval.py` were written by the person who wrote the
word rules, so their 1.0 score says nothing about real speech. The held-out set must be written
by teammates who have **not read** `ai_draft_rules()` in `api/ai_assist.php`. Nobody rewrites a
contributed sentence to suit the parser: a sentence it gets wrong is the point.

**Target:** at least 25–50 short utterances. Write them as you would say them to a friend or
a barangay worker. Vary them:
- lost or found;
- dog, cat, bird or rabbit;
- colours, including in Filipino;
- "kanina", "kahapon", "kagabi", "this morning";
- landmarks ("sa may tindahan", "near the school");
- filler words ("ano", "parang", "eh", "kasi");
- English, Filipino, Taglish;
- incomplete sentences.

**File:** `eval-data/taglish-holdout.csv` (git-ignored), from `taglish-holdout-template.csv`.
The contributor fills the expected answer: what a careful person would put in the form from
that sentence alone. Leave a cell blank when the sentence does not say it.

| Column | Meaning |
| --- | --- |
| `utterance` | Exactly as written or transcribed |
| `contributor` | Teammate's initials |
| `expected_report_type` | `lost`, `found` or blank |
| `expected_species` | `dog`, `cat`, `bird`, `rabbit` or blank |
| `expected_primary_color`, `expected_secondary_color` | From the colour list, or blank |
| `expected_size` | `small`, `medium`, `large` or blank |
| `expected_day` | `today`, `yesterday` or blank |
| `expected_time_of_day` | `morning`, `noon`, `afternoon`, `evening`, `night` or blank |
| `expected_place_words` | The place exactly as said, or blank |

Run with:

```bash
PAWS_EVAL_TAGLISH=eval-data/taglish-holdout.csv python scripts/ai_eval.py
```

Run it in test mode for the word rules, and in live mode for Claude. Report both.
