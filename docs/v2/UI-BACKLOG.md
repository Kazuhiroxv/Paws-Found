# V2 UI refinement: backlog

Items recorded during the UI refinement track (from 8 November 2026) so they are not lost.
Each is built only in the phase named, after Kyle and Elara approve it. Nothing here is
implemented yet.

## UI-B1: colour swatches in the report form (Report Wizard UI phase)

**Source:** Ma'am's requirement, relayed by Kyle on 8 November 2026.

When a reporter picks a pet colour, the form shows what that colour looks like, with its
HEX and RGB value:

```
Selected colour

■  Blue
   #2563EB
   RGB 37, 99, 235
```

- A colour pet (primary and secondary) shows one swatch per selected colour.
- **Literal colours** get a single swatch with HEX and RGB: Black, White, Brown, Grey, Cream,
  Tan, Golden, Orange, Red, Yellow, Green, Blue, Peach (`pet_colours` in
  `database/schema.sql`).
- Choose coat-realistic values, not CSS named colours: Golden, Cream and Tan in particular
  should look like a real coat.
- **Patterns are not one colour.** Brindle, Calico and Tricolour get a small pattern or
  multi-swatch visual instead of one flat colour. No single HEX value is claimed for them.
  "Other" gets no swatch.
- The swatch never replaces the colour name: the name stays the label for screen readers,
  and the swatch is decoration beside it (WCAG 1.4.1, information not by colour alone).
- Keep the values in one list on the frontend (beside the colour labels), so the report
  page and the form cannot disagree.

## UI-B2: a question helper for customers (its own phase)

**Source:** Kyle, 8 November 2026: "a chatbot for users to ask questions that can be
easily answered".

Proposed, for a decision when its phase comes:

- A "Questions?" helper on the public and customer pages that answers common questions
  (how to report, what happens after, how a match is verified, safe handovers, privacy)
  from the existing Help and About content.
- **Works without AI** first: matching against a written list of questions and answers in
  English and Filipino, then a link to the right Help section. This respects the no-payment
  rule and keeps the non-AI fallback `docs/v2/DECISIONS.md` requires for every AI feature.
- An AI-worded answer, grounded only in that same Help content, could come later in live mode
  (Pre-Release, after the no-payment rule is lifted).
- It never gives case-specific information, never reveals another person's details, and
  never says a pet is definitely somebody's. For a specific case it points to the report or
  a Pet Coordinator.
- Decisions needed: which pages it appears on; who writes and reviews the answers (the
  Filipino ones especially); whether staff should see unanswered questions to improve the list.

## UI-B3: "Search this area" on Explore's map (needs an API change)

The Explore mockup shows a "Search this area" button. The reports API filters by place
(province or Metro Manila, city) but not by map bounds, so the button would only pretend.
Building it needs a bounds filter on `GET /reports` that works on the snapped public
coordinates, so it cannot become a way to locate a report precisely. Deferred; not shown.

## UI-B4: structured recognition clues (needs data)

Explore cards show clues from structured fields only: colours, size, and a collar when the
answer is yes. Markings ("white blaze", "kinked tail") are free text in
`distinct_features`, so they are not parsed or summarised (no AI on this page). Showing
them as chips would need a structured "markings" list on the report form first.

## UI-B5: smaller Explore items noted in UI-1B

- The address bar is read once on arrival (`?q`, `?type`, `?species`, `?city`), as before.
  Keeping it in step with every filter change would make filtered views shareable.
- Sort is Newest or Oldest, as before. "Nearest" would need the viewer's location and a
  distance sort on the API; "Most relevant" has no defined meaning on general Explore, and
  possible-match ranking belongs to the matching workflow.
