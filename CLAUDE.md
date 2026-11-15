# Paws&Found 2.0 — project context

AI-integrated continuation of Paws&Found for ITS120P, Application Development and Emerging
Technologies. V1 (ITS122P) is built, deployed and frozen as the baseline; V2 evolves from it
on `v2/` branches. **Read [docs/v2/DECISIONS.md](docs/v2/DECISIONS.md) first:** where it
differs from anything below or from the older docs, it wins for V2.

**Then read [docs/v2/PHASE0.md](docs/v2/PHASE0.md) and [docs/CURRENT_STATE.md](docs/CURRENT_STATE.md)**
(V1's live state, local setup, test gate), and run `git status` yourself. A document is a
snapshot; the repository is the truth.

## 1. Production safety (always)

- Commit or push only when Kyle asks. Never force-push, amend, rebase, or squash.
- Work on the current `v2/` branch. V1 production deploys from remote `portfolio`, branch
  `team/current`, and must not receive V2 work. Keep `origin`'s push URL disabled.
- The production database is read-only: `SELECT`, `SHOW`, `DESCRIBE` only. No `UPDATE`,
  `DELETE`, reseeding, or destructive upload checks (`verify:deploy --upload` only locally).
- **Never run `npm run audit` (or `scripts/audit*.py`) against production.** It reseeds
  whatever database it points at. `scripts/audit.py` now refuses any API or database that
  isn't this machine; don't work around that check.
- Never display secrets: Railway variables, DB credentials or connection strings,
  `BREVO_API_KEY`, the Turnstile secret, `RATE_LIMIT_SECRET`, `api/config.local.php`,
  cookies, session ids, raw auth tokens.
- Type passwords only into a local development host. Checks that need a production sign-in
  go on Kyle's manual checklist.
- Do not enable `MATCH_DEBUG`. Leave production report 43 alone (see CURRENT_STATE §5).

## 2. Project

- **Course:** Application Development and Emerging Technologies (ITS120P). V1 was Web Systems
  and Technologies 2 (ITS122P – AM5), Group 3. The ITS120P rubric is not in the repository.
- **Roles in the team:** Kyle Michael V. Austria (Project Manager / System Analyst),
  Calvin Kristian C. Velasco (Frontend), Heinz Myjie P. Zaulda (Backend),
  Dominic S. Citra (Database / API), Francezka Avery Espiritu (QA / Security).
- Every member must be able to explain the whole system, so everything built here must
  stay realistic, maintainable, and **defendable by students in a demonstration**.
- Core workflow: **Report → Search → Match → Verify → Coordinate → Reunite → Close.**
  It must behave as a service-management system, not a listings site.
- Course brief, feature narrative, and phase history: [docs/project-brief.md](docs/project-brief.md).

## 3. Roles and access (hard requirement)

- **Customer/User:** owners, finders, volunteers. Must not reach Staff or Administrator
  functionality.
- **Staff / Pet Coordinator:** processes cases (reports, matches, verification, case notes).
  Must not have unrestricted administrator privileges.
- **Administrator:** system management, not everyday case processing. Three levels in
  `users.admin_level`: moderator, manager, super_admin.
- Authorization is enforced server-side. Endpoints check capabilities
  (`ADMIN_CAPABILITIES` in `api/helpers.php`); hiding UI is never access control. Don't
  scatter hard-coded role checks. The full matrix: `docs/role-permissions.md`.

## 4. Domain invariants

- Matching is explainable scoring (species, breed, colour, size, location, date,
  distinguishing marks). AI is encouraged in V2 under the rules in `docs/v2/DECISIONS.md`:
  it suggests, and a person confirms. It never publishes, rejects, closes, verifies ownership
  or confirms identity, and every AI feature keeps a non-AI fallback.
- Wording: "Possible Match" / "Potential Match" / "Match Suggestion". Never say or imply
  "this is definitely your pet".
- Never publicly expose exact home locations, private email or phone numbers, or
  verification information.
- A Found report never requires a pet name.
- Report status history is retained, never overwritten. Don't hard-code the status
  workflow so it can't be extended.

## 5. Stack and data boundary

| Area | Current |
| --- | --- |
| Frontend | React + Vite + JavaScript, Tailwind CSS, React Router, Lucide icons |
| Maps | Leaflet + OpenStreetMap |
| Backend | PHP REST API in `api/`, real PHP sessions (provisional baseline for V2) |
| Database | MySQL family. V2: Docker MySQL 8.4 (`docker compose up -d devdb api`, port 3380; API on 8080). XAMPP MariaDB 10.4 (port 3307) is legacy V1 only; schema in `database/schema.sql` |
| Images | Local filesystem via PHP upload; path stored in MySQL |
| Production | V1: Railway (Docker). V2: Railway planned, verified at the Pre-Release Gate (`docs/v2/DECISIONS.md` D5) |

The V2 stack is open, but a change must pass the test in `docs/v2/DECISIONS.md`. Nothing moves
to PostgreSQL or another service without Phase 0 evidence.

Components get data only through `src/services/`, which call the PHP API via
`src/services/api.js`. Components never call `fetch` directly. Shipped code never imports
`src/mock/` (the fictional demo dataset); `npm run check:bundle` and
`scripts/no-mock-in-production.test.mjs` guard this.

## 6. Student-scale engineering

Use the simplest clean implementation that satisfies the current requirement. A little
duplication beats an abstraction the team can't explain.

- No new abstractions, service layers, error hierarchies, event systems, state machines,
  or future-work stubs without approval.
- Never create folders such as `controllers/`, `repositories/`, `providers/`, `adapters/`,
  `factories/`, `domain/`, `infrastructure/`, `usecases/`, `entities/`, `dtos/`,
  `mappers/`, `middleware/`, `state-machine/`, `event-bus/`.
- No new npm package unless an approved feature being built now clearly needs it.
- No Kubernetes, Kafka, microservices, Redis, blockchain, or piles of third-party services.
  Hosted AI services are allowed; each must pass the test in `docs/v2/DECISIONS.md`.
- Testing stays proportionate: `python scripts/gate.py` runs the gate in CURRENT_STATE §7.

## 7. Working in Corrections

- Treat each Correction (or a batch Kyle explicitly defines) as one unit: finish it, verify
  it, report it. Don't start the next Correction unless Kyle asked you to continue through
  several.
- Report once per Correction or batch, not after every small edit. Include what changed,
  how it was verified, known limitations, anything possibly over-engineered, and
  decisions the team needs to make.

## 8. Priority order

1. **Kyle's explicit instructions for the current task or Correction** decide what to do.
   They don't make a false fact true or override §1 or the security requirements: if an
   instruction conflicts with verified evidence or a safety rule, say so before acting.
2. **Verified implementation and runtime state** decide what the system currently is.
3. **Instructor requirements and corrections** (`docs/final-project-guide-requirements.md`,
   `docs/report-corrections.md`) decide what the system must do. When they conflict with
   this file, the instructor wins.
4. **This file and `.claude/rules/`.**
5. **The approved project proposal** (submitted as the guide's Phase 1; not stored in this
   repository, summarized in `docs/project-brief.md`). It is authoritative for course scope.
   Where it describes an earlier plan, the verified implementation controls.
6. **Other current docs** (`docs/CURRENT_STATE.md`, `docs/HANDOFF.md`, …), then older
   history (`docs/project-brief.md` history, `docs/roadmap.md`).
7. External sources only when asked or materially needed; label inference as inference.

When a decision hasn't been approved, choose the least-coupled temporary option, record
the decision needed, and continue only if that won't make later changes harder.

## 9. Where things live

- Path-scoped rules load automatically when you touch matching files:
  `.claude/rules/frontend.md` (`src/`), `php-api.md` (`api/`), `database.md`
  (`database/`), `assets-and-demo-data.md` (images, demo and seed data),
  `browser-verification.md` (`src/`, `public/`, `index.html`: when to check the rendered
  app with the project-local Playwright MCP server in `.mcp.json`).
- `docs/CURRENT_STATE.md` — live state, Kyle's rules, local setup, test gate, shipping.
- `docs/HANDOFF.md` — architecture, database, auth, email, deployment.
- `docs/TESTING.md`, `docs/DECISIONS.md`, `docs/PRODUCTION_RUNBOOK.md`,
  `docs/role-permissions.md`, `docs/ui-inventory.md`, `docs/design-system.md`.
- AI Usage Log (a course requirement; keep it current): `docs/ai-usage-log.md`.
- Comments and docs that cite `CLAUDE.md §N` use the numbering before 2026-10-06 (commit
  `d7f7435`). The map to current locations is at the end of `docs/project-brief.md`.

## 10. Browser compatibility

This project's browser compatibility target is Baseline Widely Available. Newer web-platform features may be used only as progressive enhancement with a fully usable fallback. Modern Web Guidance (installed plugin) advises implementation only; it does not override approved art direction, privacy, roles, AI governance or business logic.
