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

Run it in test mode for the word rules, and in live mode for the hosted model (Google Gemini
since 3 Dec 2026). Report both. A ready-to-send request for teammates is in
[taglish-teammate-sheet.md](taglish-teammate-sheet.md).

## Seed-based check, 3 December 2026 (not the evaluation above)

`scripts/ai_seed_check.php`, run live with `gemini-3.5-flash-lite` (free tier, fictional
seed data only). Every one of the 31 published seed reports went through the live photo
suggester (its main photo) and the live draft feature (its own description); answers
were scored against what the report records. All 62 calls succeeded (none from the
cache). Raw results: `seed-check-2026-12-03.json`.

| Feature | Field | Right / answered | When it answered | Did not answer |
| --- | --- | --- | --- | --- |
| Photo | Species | 31 / 31 | 100% | 0 |
| Photo | Colour (names one of the report's colours) | 31 / 31 | 100% | 0 |
| Photo | Size | 23 / 31 | 74% | 0 |
| Words | Lost or found | 27 / 28 | 96% | 3 |
| Words | Species | 20 / 20 | 100% | 11 |
| Words | Main colour (one of the report's colours) | 4 / 4 | 100% | 27 |

**What it shows.** On these photos the model always got the species and a colour
right; size was its weak point (8 misses, every one a neighbouring size: small↔medium
or medium↔large, never small↔large). From the descriptions it read lost or found
correctly 27 times out of 28 (report 7, a lost report, was read as found), and when it
named a species or colour it was right; it often gave none, because many seed
descriptions do not repeat them.

**What it does not show.** This is not an accuracy figure to quote as real-world:
- the project chose the photos and wrote the descriptions, so they are cleaner than a
  real report and the description test is partly extraction of fields we wrote in;
- 31 items is small: with 31/31 the true rate could still be several points lower;
- the colour test is lenient (either of two colours counts), and size has three
  values, so it is easier than it looks.

Say it this way: *"On our 31 fictional seed reports, the live model identified species
and colour every time and size about three times in four. An independent test with
consented photos and Taglish sentences written by teammates is planned."* The planned
sets (templates in this folder) are still to be collected.

## Visual similarity: Voyage against the local comparison, 4 December 2026

Image embeddings (`voyage-multimodal-3.5`, free allowance, no payment method) compared
with the non-AI colour-and-layout comparison, on two small sets. Both are smoke checks,
not accuracy figures.

**1. The seed reports** (`scripts/visual_seed_check.php`, `visual-seed-check-2026-12-04.json`).
32 published seed photos; for each of the three designed same-animal pairs, the true
found report is ranked among all 14 found reports.

| Pair (lost → found) | Voyage: rank, score vs best other | Local: rank, score vs best other |
| --- | --- | --- |
| Milo 1 → 2 | 1st, 76 vs 64 | 1st, 96.9 vs 96.4 |
| Persian 7 → 10 | 2nd, 62 vs 75 | 7th, 89.3 vs 95.4 |
| Chico 25 → 26 | 1st, 92 vs 69 | 1st, 98.1 vs 95.1 |

Mean similarity of the same-animal pairs against all 235 other lost/found pairings:
Voyage 77 vs 39; local 95 vs 86. The local comparison gives almost everything a high
score, so its ranking is close to chance; Voyage separates the same animal clearly, but
still put another white cat above the Persian's true match.

**2. Openly licensed photos of named animals** (`scripts/visual_photo_check.php`,
`visual-commons-check-2026-12-04.json`, sources and licences listed in that file;
the photos are not stored here). 19 photos from Wikimedia Commons of six animals,
chosen because they look alike: three black dogs (Bo and Sunny, Portuguese Water Dogs;
Barney, a Scottish Terrier), a black cat (Gladstone), two black-and-white cats
(Palmerston; Larry as a distractor only). Every photo is a query once; the gallery is
every other photo, all species together.

| | Voyage | Local comparison |
| --- | --- | --- |
| Nearest photo shows the same animal (top-1) | 12 / 18 | 5 / 18 |
| Same animal among the 3 nearest (top-3) | 16 / 18 | 11 / 18 |
| Mean similarity, same animal vs other pairs | 57 vs 39 | 75 vs 69 |

Voyage's six misses were the hard look-alikes (Barney to Sunny and Bo; Palmerston and
Gladstone to each other), and one crossed species (Palmerston to Bo), which the app
would never show: visual matches come only after the rule filter (same species, opposite
report type, 30 days, 25 km).

**What this supports:** on these photos, the embeddings rank the same animal first far
more often than the local comparison, so "Visual similarity" is worth showing beside the
rule-based score. **What it does not:** 18 queries of famous, well-photographed animals,
chosen by hand, are not lost-pet photos; black dogs of similar breeds still get confused,
which is exactly why the score stays a hint and a Pet Coordinator verifies ownership.

**Free-tier limits measured:** a batch of four photos costs about 3,200 tokens; the
fourth batch within a minute was refused (about 10,000 tokens a minute). After three
failures the site pauses embeddings for 15 minutes and uses the local comparison, as
designed. For a deployment, the seed photos' vectors are computed once here and loaded
after the seed (`scripts/export_seed_vectors.php` writes `database/railway/seed_vectors.sql`),
because the first visual-match request would otherwise ask for 40 photos at once.

## Visual similarity: cropping to the animal first, 5 December 2026

The same 19 Commons photos, each first cut to the box the site's in-browser pet
detector draws (`src/utils/petDetector.js`), plus a tenth of the box on each side
(`visual_crop` in `api/visual.php`). The detector boxed 17 of 19; the other two were
compared whole. Run with `scripts/visual_photo_check.php <folder> <label> boxes.json`;
results in `visual-commons-crop-2026-12-05.json`.

| Voyage, 18 queries | Whole photo (4 Dec) | Cropped to the pet (5 Dec) |
| --- | --- | --- |
| Top-1 | 12 / 18 | 14 / 18 |
| Top-3 | 16 / 18 | 17 / 18 |
| Mean similarity, same animal vs other pairs | 57 vs 39 | 62 vs 43 |

Cropping fixed two of the six misses (barney-10 and gladstone-04 now find their own
animal) and the one that crossed species (palmerston-02 now lands on another cat
instead of a dog). The remaining misses are the look-alikes: Barney to Sunny, and
Palmerston to Gladstone. The local comparison barely moved (top-1 5 to 6), as expected
for a colour summary.

**What this supports:** on this set, cropping helps and harms nothing, so the site now
crops each photo to the detector's box before comparing it (migration 020 stores the
box). **What it does not:** two extra correct answers out of 18 is a small, hand-picked
sample; the direction is clear, but not the size.

**The seed photos, cropped too (5 Dec).** 32 of the 33 seed photos now carry the
detector's box in `database/seed.sql` (pet-017 has none and stays whole), and their
Voyage vectors were rebuilt (`visual-seed-check-2026-12-05.json`, against the whole-photo
`visual-seed-check-2026-12-04.json`):

| Pair (Voyage) | Whole: score, rank | Cropped: score, rank |
| --- | --- | --- |
| Milo, lost #1 and found #2 | 76.0, 1st | 78.4, 1st |
| Persian, #7 and #10 | 62.3, 2nd | 60.8, 2nd |
| Chico, #25 and #26 | 92.3, 1st | 96.1, 1st |
| Near miss, #3 and #4 | 64.7, 1st | 74.9, 1st |
| Same animal vs other pairs, mean | 76.9 vs 39.1 | 78.5 vs 41.1 |

## Visual hint bar learned from coordinators, 5 December 2026

The "strong visual match" hint in a coordinator's review was shown at a fixed 85% AI
similarity, a first guess. It is now learned from the coordinators' own decisions
(`visual_hint_learned` / `visual_hint_bar` in `api/visual.php`):

- Only matches a coordinator **confirmed** or **rejected** count, and only where both
  reports' photos already have AI vectors. "Dismissed" is left out: it is also set
  automatically when a report closes, so it says nothing about the photos.
- Until there are at least 5 of each, the bar stays 85%.
- Then the bar is the lowest whole percentage from 70 to 95 at which at least 5 past
  pairs reach it and at least 4 in 5 of them were confirmed. If no bar in that range
  does, it stays 85%.
- The hint's text says which bar was used and whether it was learned, and from how many
  decisions. Nothing calls the AI provider for this; it reads stored vectors.

Tested on fixed decision lists (`scripts/phase3_units.php` HNT-1..4). On the seed data
there is 1 confirmed and 0 rejected pair with vectors, so the default 85% is in use.


## Visual similarity on a larger set, 5–6 December 2026

32 Wikimedia Commons photos of 10 named animals: 6 dogs (three of them German
Shepherds, the hardest look-alikes) and 4 cats. 23 photos are public domain, 6 OGL 3,
2 CC BY 2.0 and 1 CC BY-SA 2.0; each photo's title, author, licence and page are in
`visual-commons32-2026-12-06.json`. The photos themselves are not in the repository.
Each was compared whole (5 Dec), then cut to the pet detector's box (6 Dec; 29 of 32
boxed, the rest whole). 30 photos have at least one other photo of the same animal.

| 30 queries | Voyage, whole | Voyage, cropped | Local comparison, whole | Local, cropped |
| --- | --- | --- | --- | --- |
| Top-1 | 15 / 30 | 21 / 30 | 10 / 30 | 10 / 30 |
| Top-3 | 27 / 30 | 27 / 30 | 18 / 30 | 16 / 30 |
| Mean similarity, same animal vs other pairs | 57.0 vs 37.9 | 62.2 vs 40.5 | 75.2 vs 68.4 | 76.1 vs 69.1 |

Cropping again helps Voyage and does nothing for the colour summary. Of the nine
cropped misses, four are German Shepherd confused with German Shepherd, three are cat
confused with cat, one is Barney (a Scottish Terrier) put first with Sunny (a
Portuguese Water Dog), both small and black, and one is commander-01, the photo the
detector found no dog in, compared whole and put first with Barney.

**The learned hint bar on this set (item 6).** Every pair of photos of the same species
was handed to the site's own `visual_hint_learned()` as if a coordinator had decided it:
confirmed when both show the same animal (46 pairs), rejected otherwise (219).

| Voyage similarity at least | Whole: pairs / same animal | Cropped: pairs / same animal |
| --- | --- | --- |
| 70% | 10 / 4 | 22 / 12 |
| 75% | 5 / 3 | 8 / 5 |
| 77% | – | 5 / 4 |
| 80% | 3 / 2 | 5 / 4 |
| 85% | 1 / 1 | 2 / 2 |

- **Whole photos:** no bar from 70 to 95 has at least 5 pairs with 4 in 5 the same
  animal, so the bar is **not learned and stays 85%**. That is the rule working: on
  look-alikes, a lower bar would have flagged mostly wrong pairs.
- **Cropped:** the bar learned is **77%** (5 pairs, 4 the same animal). It sits on the
  minimum of 5 pairs, so one more wrong pair at 77–79% would push it up again.
- The local comparison would need 92% cropped, because it scores almost everything
  of the same species high.

**What this supports:** cropping, now the site's default, and the learning rule's
refusal to lower the bar without evidence. **What it does not:** these are public
photos of famous animals, not lost-and-found photos taken on phones by owners and
finders, and "same species" is a looser filter than the site's rules. The bar a real
deployment learns will come from real coordinators' decisions.
