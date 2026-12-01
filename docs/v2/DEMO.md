# Paws&Found 2.0: defense demonstration script

A deterministic walk-through of V2's strongest features. It runs entirely on the local Docker
stack in **AI test mode**: no call to an external AI service, so no timeout can happen on
stage. Every account, pet, report and photo shown is **fictional demonstration data**
(`database/seed.sql`, generated from `src/mock/`). Nothing here touches production.

## Before the session (15 minutes)

1. Start Docker Desktop, then run:

   ```bash
   docker compose up -d devdb api
   ```

   Check that `curl http://127.0.0.1:8080/pawsandfound/api/config` shows `"ai_mode":"test"`.
2. Reset the demonstration data so every number below is the same each time:

   ```bash
   python scripts/docker_db.py devdb
   ```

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
9. **Warm up the pet detector (step 16):** open *Report a lost pet* once and add a photo. The
   first time downloads about 7.5 MB; after that it loads from the browser's cache and the
   "Looks like a dog" result appears in about a second.
10. **Push alerts (steps 17 and 20) need internet and Chrome**, not Incognito, with Windows
    notifications allowed and Do not disturb off. `.env.push.local` must exist (it does on this
    laptop); check `http://localhost:5173/api/config` shows a `push_public_key`. With no
    internet, skip them: the same notifications appear on the Notifications page.
11. **AI stays in test mode** unless the live Gemini check has been done and passed. Test mode
    is what this script describes, and what is safest on stage.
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
| 2 | Maria | *Report → Report a found pet* | Wizard: Pet details → Location & date → Photos → Review |
| 3 | Maria | Open "Start from a photo or your own words" (a single row at the top of step 1), then choose `pet-001-milo-2.jpg` (on a phone: *Take a photo*), type or speak: *May nakita akong brown na aso malapit sa SM kaninang hapon* | Speak (Chrome) puts the words in the box to edit first |
| 4 | Maria | *Suggest details* | Each suggestion says where it came from (photo colours / your words); a filled field is never replaced unless ticked; "the photo looks very similar to one already used in another report"; the place is the words said, never guessed from the photo |
| 5 | Maria | Untick anything wrong, *Use the ticked details*; finish the required fields | Accepted values are ordinary form entries |
| 6 | Maria | Location: choose Metro Manila → City of Makati (the map moves there); drop the pin in Pasay | "You chose City of Makati, but the pin is in Pasay City" → Use / Keep / Move the pin. Nothing changes without a click |
| 7 | Maria | Photos → Review → Submit | "Waiting for a Pet Coordinator": nothing is public yet |
| 8 | Patricia | *Staff workspace → New reports* → open the new report | **Review hints:** photo used in report #1, strong visual match (colour and layout, not AI). "Hints only. You decide" |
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
- **Never demo live AI unless it has been proven stable beforehand.** Live keys are deferred
  until the Pre-Release Gate (no-payment rule). Test mode is the planned demo mode.

## What is real and what is a stand-in (say this if asked)

- **Test mode** suggestions come from photo colours and English/Filipino word rules, and visual
  similarity from a colour-and-layout comparison. None of these is AI, and the page says so.
- The live AI path (Claude, Voyage) is built and tested against a local stand-in server, but
  not yet against the real services.
- Quality figures are not claimed: the consented photo set and the held-out Taglish set are
  still to be collected (`docs/v2/evaluation/`).
