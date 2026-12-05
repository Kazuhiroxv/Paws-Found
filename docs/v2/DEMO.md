# Paws&Found 2.0: defense demonstration script

A walk-through of V2's strongest features on the local Docker stack. Every account, pet,
report and photo shown is **fictional demonstration data** (`database/seed.sql`, generated
from `src/mock/`). Nothing here touches production.

**Updated 5 December 2026.** The AI features have run live since 3 December (Gemini free
tier for text and photo suggestions, Voyage for photo similarity), so the demo can run in
either of two modes, chosen before the session (step 11):

- **Live AI** (the laptop's `.env.ai.local`): real suggestions and AI image comparison.
  Needs internet. Free tiers: Google may use Gemini inputs to improve its products, which is
  why only the fictional seed data is ever shown; Voyage allows about 3 requests a minute.
- **Test mode**: no call to any outside service, so nothing can time out on stage. The pages
  say when a result comes from word rules or photo colours instead of AI.

Both have been tested end to end. If the venue's internet is in doubt, use test mode.

## Before the session (15 minutes)

1. Start Docker Desktop, then run:

   ```bash
   docker compose up -d devdb api
   ```

   Check that `curl http://127.0.0.1:8080/pawsandfound/api/config` shows the `"ai_mode"` you
   chose in step 11 (`"live"` or `"test"`).
2. Reset the demonstration data so every number below is the same each time:

   ```bash
   python scripts/docker_db.py devdb
   ```

   It also loads the seed photos' stored Voyage vectors (`database/railway/seed_vectors.sql`,
   made by `scripts/export_seed_vectors.php`; it prints "seed photo vectors loaded"). Without
   them the first visual-match page would ask Voyage for 32 photos at once and fall back to
   the colour-and-layout comparison.

3. Start the site:

   ```bash
   npm run dev
   ```

   Open `http://localhost:5173`. For the installed-app step, use a production preview instead:
   `VITE_BASE=/ npm run build`, then `npx vite preview --port 4173`, and open
   `http://localhost:4173` in Chrome.
4. Copy `src/assets/pet-001-milo-2.jpg` to the demo phone or desktop (the "found dog" photo).
5. Accounts (password `demo1234`, the seeded demo password): Maria Santos (customer),
   Patricia Lim (Pet Coordinator), Grace Bautista (Super Administrator). The sign-in page also
   has a "Development sign-in" shortcut for each.
6. **Keep Docker running for the whole session.** Docker Desktop stopped several times during
   the November UI work with nothing in its logs, which matches the laptop sleeping or the app
   being closed. On the day: plug the laptop in, set Windows to never sleep while plugged in,
   and do not accept a Docker Desktop update (an update restarts Docker). If a page suddenly
   shows "could not be loaded", Docker has stopped: start Docker Desktop, run
   `docker compose up -d devdb api`, then reload.
7. Run through the flow once, on its own, about an hour before. Then reset the data again
   (step 2), so the live run starts from the same numbers.
8. **Restart Chrome** (and accept any pending Chrome update) before the session. In early
   December the test browsers on this laptop hung on closing until Chrome was restarted.
9. **Warm up (steps 3 and 16):** open *Report a lost pet* once, add a photo and press
   *Suggest from this photo*. The pet detector downloads about 7.5 MB the first time, then
   loads from the browser's cache; in live mode the first AI suggestion of the day is the
   slow one (about 13 seconds on 5 December, then 3–4). Cancel the report afterwards.
10. **Push alerts (steps 17 and 20) need internet and Chrome**, not Incognito, with Windows
    notifications allowed and Do not disturb off. `.env.push.local` must exist (it does on this
    laptop); check `http://localhost:5173/api/config` shows a `push_public_key`. With no
    internet, skip them: the same notifications appear on the Notifications page.
11. **Choose the AI mode** (see the top of this file):

    ```bash
    docker compose up -d --force-recreate api
    ```

    is live AI and the phone for texts (the laptop's `.env.ai.local` and `.env.sms.local`).

    ```bash
    docker compose -f docker-compose.yml -f docker-compose.ai-test.yml up -d --force-recreate api
    ```

    is test mode, with texts simulated. Check `/api/config` afterwards.
12. Close other heavy programs. Docker, Vite and Chrome together are what the demo needs.

### Pre-flight check (2 minutes, after step 3)

All 32 demo pages, as guest, Maria, Patricia and Grace, were walked by a script on
2 December 2026: every one loaded its heading with no error and no sideways scrolling. To
repeat it quickly by hand: open Home, Explore, Help, About, *Home again*; sign in as Maria and
open *Possible matches* and *Report a lost pet*; as Patricia, *Operations Desk* and *Reports &
analytics → Recovery*; as Grace, *Admin Control Center*. If any page says "could not be
loaded", Docker has stopped (step 6).

## The flow (about 12 minutes)

| # | Who | Do | Point out |
| --- | --- | --- | --- |
| 1 | — | Chrome on the preview: ⋮ → *Install Paws&Found*; open it from the desktop or home screen | Installable app (manifest, icons, standalone). Offline it opens and says "You're offline", and never pretends to send |
| 2 | Maria | *Report a pet → I found a pet* | The wizard: Photos → The pet → Look for → Where & when → Story & contact → Review |
| 3 | Maria | Photos: add `pet-001-milo-2.jpg` (on a phone: *Take a photo*), then *Want help identifying details?* → *Suggest from this photo* | "Looks like a dog" from the on-device detector first; then suggestions, each marked "suggested by AI" (live) or from photo colours (test). The note names the service the photo goes to. In live mode the first suggestion of the day can take 10–15 seconds: do it once before the session |
| 4 | Maria | *Use the ticked details*; later, on *Story & contact*, type or speak *May nakita akong brown na aso malapit sa SM kaninang hapon* → *Suggest from my words* | A filled field is never replaced unless ticked; the place is the words said, never guessed from the photo; Speak (Chrome) puts the words in the box to edit first |
| 5 | Maria | Untick anything wrong; finish the required fields | Accepted values are ordinary form entries |
| 6 | Maria | Location: choose Metro Manila → City of Makati (the map moves there); drop the pin in Pasay | "You chose City of Makati, but the pin is in Pasay City" → Use / Keep / Move the pin. Nothing changes without a click |
| 7 | Maria | *Continue* to *Review* → Submit | "Waiting for a Pet Coordinator": nothing is public yet |
| 8 | Patricia | *New reports* (from the Operations Desk) → open the new report | **Review hints:** the same photo is already used in another report; a strong visual match (colour and layout, not AI: a report in review has private photos, and private photos never go to an AI service). "Hints only. You decide" |
| 9 | Patricia | Approve it | Publication is a person's decision |
| 10 | Maria | Open Milo's lost report (#1) → *Possible visual matches* | Visual similarity next to the traditional score, never merged; "Already a possible match"; *Compare side by side*; "not proof it is the same animal" |
| 11 | Patricia or Grace | *Analytics* | Date ranges in Philippine days, defined metrics, CSV export, print/PDF, cities under 3 reports grouped |
| 12 | Patricia | Ask Paws Data: "How many reports were filed this year?", then "Why did lost reports increase?", then "What is the email of the owner of Milo?" | Facts table under every answer; no invented causes; personal data declined |
| 13 | — | Switch AI off, then reload any page (see below) | No AI panels; filing, matching and analytics all still work; the AI endpoints say "AI is switched off" |

### The four newer features (D11–D14, 29–30 November 2026)

Run these after step 12, before switching AI off. All four work in test mode.

| # | Who | Do | Point out |
| --- | --- | --- | --- |
| 14 | Anyone | *Help* → search "how do I prove the pet is mine" → *Ask* in "Ask the Help assistant" → *Open this section* | Answers come only from the Help page, with the section they came from. In test mode it lists the closest sections (word matching, not AI) and says so |
| 15 | Anyone | *Explore* → type a sentence → *By meaning*. Sentences that match the seed: **"lost brown dog"** (3), **"found a small white dog"** (2), **"white cat with a collar"** (4), **"nakita kong asong kayumanggi"** (2), **"golden dog lost in Taguig"** (1) | The sentence becomes Explore's own filters, shown as chips anyone can remove; *Undo* puts the old filters back. "Last week" finds nothing because the seed reports are months old: avoid it on stage |
| 16 | Maria | *Report a lost pet* → add `pet-001-milo-1.jpg` | "Looks like a dog", with a box around it, checked on this laptop; the photo is not sent anywhere for it. *Use "Dog" as the kind of animal* is a button, never automatic. The first time, it downloads about 7.5 MB, so open the photo step once before the session |
| 17 | Maria | *Notifications* → *Turn on alerts* → Allow. Then, as Grace in another browser profile, do anything that notifies Maria (for example step 9) | A Windows alert arrives with the site closed; clicking it opens Notifications. Needs Chrome (not Incognito), Windows notifications allowed, and the push keys from `scripts/vapid_keys.php`. **Skip it if the venue has no internet**: alerts go through Google's push service |

### Added 3–5 December 2026

| # | Who | Do | Point out |
| --- | --- | --- | --- |
| 23 | Maria | *Profile* → turn on text alerts. Then do anything that notifies her (step 9) and open *Profile* again | Under *Text messages* → *Recent texts*, the text appears, marked simulated. With the phone set up (live mode), a real text arrives, but only for a number in `SMS_ALLOWED_NUMBERS`: for that, put your own number on the account you demo with, and reset the data afterwards (step 2). The seed's numbers are fictional and could belong to strangers |
| 24 | Anyone | The *Ask Paws* button at the bottom right: "How do I report a found dog?", then "The dog I found is limping, what do I do?", then "What's the weather?" | Help answers link to the Help section; general pet advice is labelled as general advice, not from Help, and says to see a veterinarian; off-topic questions are turned back to lost and found pets. Live mode only for the second and third; test mode lists the closest Help sections |
| 25 | Maria | Milo's lost report (#1) → *Possible visual matches* (live mode) | "Visual similarity 78% · AI image comparison" next to the 85/100 rule score, never merged. Photos are compared on the animal: each upload is cropped to the box the pet detector drew (step 16), which on a test set of look-alike pets raised the right-animal-first rate from 12 of 18 to 14 of 18, and on a larger set of 32 (three German Shepherds among them) from 15 of 30 to 21 of 30 |
| 26 | Maria | *Report a lost pet* → add one photo | "Optional: one or two more photos from another side…": a suggestion, never required. Matching keeps the closest pair of photos, so a second angle gives it more to go on |
| 27 | Patricia | A new report's *Review hints* | A strong visual match is shown only above a bar learned from coordinators' own confirmed and rejected matches (once there are 5 of each; until then 85%), and the hint says which bar it used. A report still in review is compared by colour and layout only: its photos are private, and private photos never go to an AI service |

### Added 1 December 2026

| # | Who | Do | Point out |
| --- | --- | --- | --- |
| 18 | Maria | A report page → *Print a poster* | One A4 page with a QR code back to the report; no phone number or address on it |
| 19 | Anyone | Home → *See every pet back home* | "Home again": the returned cases, nothing invented |
| 20 | Maria | *Explore* → choose Found + Dog → *Alert me about new reports like this*; then *Notifications* → *Your alerts* | When a coordinator publishes a fitting report, an alert arrives (and a push if step 17 was done) |
| 21 | Maria | *Possible matches* | The side-by-side board: each characteristic, aligned or not, with its points |
| 22 | Patricia | *Reports & analytics* → Recovery | Reports by city on a map; cities under 3 reports are not drawn |

### The interface refresh (November 2026), where it shows up

Not separate steps — things to point at while walking the flow above.

| Where | Point out |
| --- | --- |
| Home, About, Help | One shared motion language: routes that draw in, stops that appear in order, photos that settle. Turned off entirely for anyone whose device asks for reduced motion |
| Help | The topic menu follows you down the page and marks the section you are reading; "From draft to published" shows a report's life as a route |
| Explore (step 10 on the way) | Photo-led cards with the date and the city at a glance; applied filters stay visible as chips |
| A report page (step 10) | "Where this case is": reported → searching → possible match being checked → returned home, read only from the case status. A closed case ends at "Closed" and never claims a reunion |
| Report wizard (steps 2–7) | Each step slides in from the side you are moving towards |
| Staff workspace (step 8) | An empty queue says so with a clear "all caught up" panel rather than a blank page |
| Privacy Notice, Disclaimer | "On this page" beside the text on a laptop |

To switch AI off (step 13), and back on afterwards:

```bash
docker compose -f docker-compose.yml -f docker-compose.ai-off.yml up -d api
```

```bash
docker compose up -d api
```

## If something goes wrong

- **A step shows different numbers:** reset the data (step 2 above) and reload.
- **Voice does nothing:** the browser has no speech recognition or the microphone was refused.
  Type the sentence; the result is the same.
- **The installed app shows old content:** close and reopen it. The new version takes over
  after one reload.
- **An alert does not arrive (step 17):** check Windows *Settings → System → Notifications* and Do not disturb, and that Chrome is running. Then move on: in-app notifications show the same thing.
- **Live AI is slow or refuses:** switch to test mode (step 11) and reload. Every AI feature
  has a non-AI fallback, and the page says which one answered. After three failures in 15
  minutes the site pauses AI photo comparison by itself and uses the colour-and-layout
  comparison.
- **A text does not arrive (step 23):** the phone's address may have changed after it
  reconnected to Wi-Fi. Update `SMS_GATEWAY_URL` in `.env.sms.local` and recreate the API
  (step 11). The text is still listed under *Recent texts* on *Profile*.

## What is real and what is a stand-in (say this if asked)

- **Live mode** uses Google Gemini (free tier) for suggestions, Help answers and Ask Paws, and
  Voyage `voyage-multimodal-3.5` for photo similarity. Both were checked live on 3–5 December.
- **Test mode** suggestions come from photo colours and English/Filipino word rules, and visual
  similarity from a colour-and-layout comparison. None of these is AI, and the page says so.
- **Measured, on small sets** (`docs/v2/evaluation/README.md`): on 19 openly licensed photos of
  six look-alike animals, Voyage put the same animal first 12 of 18 times on whole photos and
  14 of 18 cropped to the pet, against 5 of 18 for the colour-and-layout comparison. On the
  seed's three same-animal pairs it ranked two first and one second. These are smoke checks,
  not accuracy figures: the consented photo set and the held-out Taglish set are still to be
  collected.
- **Texts** go through a free Android app on a phone (SMS Gateway for Android), paid for by
  the phone's load, and only to numbers on an allowed list. Online, texts stay simulated.
