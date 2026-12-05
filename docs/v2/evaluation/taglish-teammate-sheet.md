# Taglish sentences: a request to teammates

Send this page (or paste it into the group chat) to the teammates writing the held-out
set. The full method is in [README.md §2](README.md#2-taglish-held-out-utterances).

---

**What we need:** 10 short sentences each, the way you would tell a friend or a barangay
worker about a lost or found pet. Together they test whether the report form's
"Suggest from my words" understands real speech, not just the sentences its author wrote.

**Please do not** open `api/ai_assist.php` or `scripts/ai_eval.py` first, and do not
rewrite a sentence because you think the app will get it wrong. A sentence it gets
wrong is exactly what we want to find.

**Mix them up:**
- lost and found; dogs, cats, a bird or rabbit;
- English, Filipino and Taglish; colours in Filipino too ("itim", "puti", "kayumanggi");
- when: "kanina", "kahapon", "kagabi", "this morning";
- where: a landmark as you'd say it ("sa may tindahan ni Aling Nena", "near the school");
- filler and unfinished sentences ("ano, parang", "eh kasi").
- Everything fictional: no real addresses, names or phone numbers. Live mode sends the
  sentence to Google Gemini's free tier, which may use it.

**For each sentence**, fill one row of
[taglish-holdout-template.csv](taglish-holdout-template.csv) (a spreadsheet is fine).
In the `expected_` columns put what a careful person would type into the form **from
that sentence alone**; leave a cell blank when the sentence doesn't say it.

| Column | Allowed values |
| --- | --- |
| `utterance` | The sentence exactly as you wrote it |
| `contributor` | Your initials |
| `expected_report_type` | `lost`, `found` or blank |
| `expected_species` | `dog`, `cat`, `bird`, `rabbit` or blank |
| `expected_primary_color`, `expected_secondary_color` | The form's list: Black, White, Brown, Grey, Cream, Tan, Golden, Orange, Red, Yellow, Green, Blue, Peach, Brindle, Calico, Tricolour, Other, or blank |
| `expected_size` | `small`, `medium`, `large` or blank |
| `expected_day` | `today`, `yesterday` or blank |
| `expected_time_of_day` | `morning`, `noon`, `afternoon`, `evening`, `night` or blank |
| `expected_place_words` | The place exactly as said, or blank |

Send the file back to Kyle. It is saved as `eval-data/taglish-holdout.csv`, which git
ignores, and scored with
`PAWS_EVAL_TAGLISH=eval-data/taglish-holdout.csv python scripts/ai_eval.py`, once in
test mode (word rules) and once in live mode (Gemini). Both scores get reported, low
or not.
