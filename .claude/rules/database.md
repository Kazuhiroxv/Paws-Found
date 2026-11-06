---
paths:
  - "database/**"
  - "scripts/gen-seed.mjs"
---

# Database rules (database/)

- V2 (ITS120P): MySQL is the provisional baseline, not a course requirement. Phase 0 evidence
  decides it (`docs/v2/DECISIONS.md`). SQL must stay portable across the engines in
  `docs/v2/PHASE0.md` until the host and database are locked.
- The ERD has 15 tables; the built schema has 26 as of migration 014 (V2 Phase 1). Count tables from
  `information_schema` on the running database, not from the file.
- V2 develops against Docker MySQL 8.4 (`devdb`, port 3380). Local MariaDB 10.4 (XAMPP, legacy V1) runs on **port 3307**, not 3306; a separate MySQL 8.0 Windows
  service holds 3306. `docker-compose.yml` adds reproducible MySQL and MariaDB beside it.
- Changes to an existing database go in `database/migrations/` as numbered, additive files,
  mirrored back into `schema.sql` so a fresh import and a migrated database stay identical
  (`npm run test:migrations` checks parity). See `database/migrations/README.md`.
- Seeding and reseeding are local only. The production database is read-only (CLAUDE.md §1).
