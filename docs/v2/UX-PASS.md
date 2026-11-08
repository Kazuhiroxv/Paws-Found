# UX pass (8 November 2026): audit and fixes

Kyle asked for a whole-site audit first, then a bolder refresh in a **photo-led, warm**
direction. His stated priorities were the report wizard's length, density and clutter, and
navigation. Not committed (Kyle authorizes commits).

Method: every main page as customer, Pet Coordinator and administrator, at a laptop
(1366×768) and a phone (375×812). Each page measured: height in screens, words, panels,
where the first field and the main action sit.

## Findings and what changed

| # | Finding (measured) | Change | After |
| --- | --- | --- | --- |
| 1 | **Report wizard:** first field 884 px down on a laptop; on a phone the first field at 2.1 screens and Continue 3.7 screens down, with step 1 six screens long | Compact page header (no badge repeating the title, no paragraph repeating the step); AI assistant collapsed to one row that opens on request; smaller progress rail on phones; the step label and sub-captions read out but not shown; **action bar (Back/Cancel, Save draft, Continue) pinned to the bottom of the screen** | Phone: Pet name on the first screen (651 px), Continue always in reach, step 1 4.8 screens. Laptop: Continue always visible |
| 2 | **Report page:** 11 sections, three about matches; on a phone 8.2 screens with the owner's actions at 6.5 | **Photo-led header**: the gallery leads, beside the type and status, name, breed, last seen, place and the plea. What can be done here (decide, revise, mark returned, report a sighting) comes right after the header on a phone and at the top of the right column on a laptop. Possible matches and visual matches sit together as compact photo rows, with the full side-by-side card one click away | Phone 6.8 screens, "Your report" at 1.0 (was 6.5). Laptop 4.2 |
| 3 | **Navigation:** hamburger below 1280 px, so a 1366 laptop at 125% scaling saw no menu. "Report Review" next to "Report Queue"; "Reports" next to "Reports & Analytics" | Menu from 1024 px: the logo stands for Home and About and Help fold into **More** until 1280. Renamed: **New reports** / **Open cases** (coordinator), **All reports** / **Analytics** (administrator), in English and Filipino | Visible at 1024 px with no overflow |
| 4 | **Home page:** 6.5 screens on a laptop, 11.4 on a phone, with the headline below the photo and the two main actions below the search | On a phone: headline, then **Report a lost pet / I found a pet**, then search, then the photo. "Recently reported" and "Reunited" become swipeable photo rows (the next card peeks in). The "Lost a pet today?" strip shows from 640 px only | Phone 8.5 screens, both actions on the first screen |
| 5 | **Explore:** 10.4 screens; map view listed all 31 results | Map view keeps every pin but shows nine cards at a time ("Show 9 more"), with "Showing 9 of 31. Every one is on the map." | Laptop 3.3 screens |
| 6 | **Speed:** nine demonstration photos were 2.4–2.9 MB PNGs | WebP copies (same 1448 px): **23.9 MB → 2.0 MB**. The database still names the `.png`; `assetUrl()` serves the WebP. The originals stay for the mock data and the server's visual fingerprints | About 91% smaller |
| 7 | Admin overview: six tiles in five columns, one left alone on a row | Three across | Two even rows |
| — | Users table "scrolls sideways" | **Withdrawn**: a precise check found nothing overflowing; the audit's first check was too loose | — |

Unchanged on purpose: the colours, type scale, components and the staff and admin
workspaces, which measured well (about 2 screens a page, clear "needs attention" lists).

## Checks

- Measured before and after in the browser at 375 and 1366 px (numbers above); 1024 px for
  the navigation; 768 px for tablets earlier in Phase 4.
- Focused suites while building: `report-ui` 49/49 and `workflow-ui` 33/33 after the wizard;
  `ui` 66/66 after the report page.
  - The report page's compact rows first lost two labels the full card carried: "Withdrawn"
    and "Earlier pairing / historical comparison". The `ui` suite caught it (WITHDRAWN-2,
    HISTORY-3), the rows now carry them, and the suite was rerun.
- `a11y`, `i18n-ui` and i18n 22/22 pass. Lint is clean.
- Full gate at the end (`gate-ux-final`): 36/40. The four failures, classified:
  - `scores` MT-2 ran against a record changed by browser testing before the gate's reseed;
    11/11 on fresh data.
  - `admin-levels-ui` SUP-UI-1 still expected the old "Reports" label; test updated, 33/33.
  - `ui` and `a11y`: page-load timing on a loaded machine. The `/pet/1` page was checked in
    the browser: a fixed set of requests, then quiet. Rerun on fresh data: `a11y` reported
    no violations on any page, and `ui` passed 66/66.

## Follow-ups (not done)

- The home page's "How it works" (1.45 screens on a phone) and safety section (1.33) could be
  shortened further.
- The AI assistant row appears a moment after the page, once the server's AI mode is known,
  which moves the fields down slightly. Remembering the mode would remove this.
- The team should review the new and renamed Filipino labels.
