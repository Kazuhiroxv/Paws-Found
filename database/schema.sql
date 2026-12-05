-- =============================================================================
-- Paws&Found — MySQL schema
-- ITS122P – AM5 · Group 3 · Final Project (Database + Backend)
--
-- Target: MariaDB 10.4+ (what XAMPP ships) or MySQL 8, via phpMyAdmin.
-- Counted from information_schema on the running database, 25 September 2026:
--
--   17 tables      the 15 on the ERD, plus schema_migrations and
--                  auth_rate_limits, which are operational
--   24 foreign keys    all 24 on the 15; neither infrastructure table has one
--   17 primary keys    one per table
--    9 unique constraints  over 14 columns (8 over 12 on the 15 ERD tables)
--    2 CHECK constraints (3 since migration 012: chk_users_admin_level)
--
-- Recounted 30 September 2026; the 25 September figures for primary and
-- unique keys were taken before migrations 005 and 006.
--
-- Now (after migration 013, 6 October 2026): 24 tables, 34 foreign keys,
-- 3 CHECK constraints — every table, column and key is listed in
-- docs/final-schema-audit.md, generated from information_schema.
--
-- First imported on MariaDB 10.4.32 (XAMPP) on 2026-08-19 at 11 tables and 20
-- foreign keys; the lockout, audit and consent tables arrived with the
-- hardening pass as migrations 001 to 004, and the account-lifecycle tables
-- with 005 and 006.
--
-- NOTE: this XAMPP installation runs MySQL on PORT 3307, not the default 3306,
-- because a separate MySQL 8.0 Windows service holds 3306. phpMyAdmin is already
-- configured for it. From the command line you must pass the port:
--   mysql -u root -h 127.0.0.1 -P 3307 -e "source database/schema.sql"
-- Engine InnoDB throughout, because the project relies on foreign keys and
-- transactions. MyISAM ignores foreign keys silently.
--
-- 17 tables, 15 of them on the ERD. The guide requires a minimum of 8; the
-- extra ones (match_signals, notifications, moderation_cases, login_attempts,
-- audit_logs, privacy_consents, auth_tokens) exist because three of the
-- application's workspaces, the three-attempt lock, the audit trail, the
-- privacy acknowledgement and the emailed one-time links have nowhere to store
-- their data without them. The remaining two, schema_migrations and
-- auth_rate_limits, are operational: no domain data, no foreign keys, and so
-- not on the diagram.
--
-- A fifteenth table, `schema_migrations`, is created by the first migration.
-- It is infrastructure — a record of which files in database/migrations/ this
-- database has had applied — and is deliberately not on the ERD.
--
-- Every ENUM below matches the values already used in the frontend
-- (src/constants/index.js) exactly, so the API does not have to translate.
-- =============================================================================

CREATE DATABASE IF NOT EXISTS pawsandfound
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE pawsandfound;

-- Dropped in reverse dependency order so the file can be re-run while we build.
DROP TABLE IF EXISTS sms_messages;
DROP TABLE IF EXISTS saved_searches;
DROP TABLE IF EXISTS push_subscriptions;
DROP TABLE IF EXISTS image_embeddings;
DROP TABLE IF EXISTS ai_cache;
DROP TABLE IF EXISTS ai_requests;
DROP TABLE IF EXISTS ph_city_boundaries;
DROP TABLE IF EXISTS revision_images;
DROP TABLE IF EXISTS report_revisions;
DROP TABLE IF EXISTS user_activity_logs;
DROP TABLE IF EXISTS user_sessions;
DROP TABLE IF EXISTS report_drafts;
DROP TABLE IF EXISTS publication_logs;
DROP TABLE IF EXISTS auth_rate_limits;
DROP TABLE IF EXISTS auth_tokens;
DROP TABLE IF EXISTS privacy_consents;
DROP TABLE IF EXISTS audit_logs;
DROP TABLE IF EXISTS login_attempts;
DROP TABLE IF EXISTS moderation_cases;
DROP TABLE IF EXISTS notifications;
DROP TABLE IF EXISTS status_logs;
DROP TABLE IF EXISTS match_signals;
DROP TABLE IF EXISTS match_claims;
DROP TABLE IF EXISTS report_images;
DROP TABLE IF EXISTS pet_reports;
DROP TABLE IF EXISTS locations;
DROP TABLE IF EXISTS ph_cities;
DROP TABLE IF EXISTS ph_areas;
DROP TABLE IF EXISTS pet_colours;
DROP TABLE IF EXISTS pet_breeds;
DROP TABLE IF EXISTS pet_categories;
DROP TABLE IF EXISTS users;


-- -----------------------------------------------------------------------------
-- 1. users
--
-- `password_hash`, never `password`. PHP's password_hash() with the default
-- algorithm returns 60 characters today, but the length is documented as
-- variable, so 255 is the recommended column width.
--
-- `account_status` is how an administrator suspends someone. Accounts are
-- suspended, never deleted, because their reports and case history must remain
-- readable (see the ON DELETE RESTRICT on pet_reports.user_id).
--
-- It has a third value, 'locked', which nobody chooses: an account goes there
-- by itself after three failed sign-in attempts, and only an administrator
-- brings it back. Suspended is a decision about a person; locked is something
-- that happened to an account. Keeping them apart is what lets the Users table
-- say which of the two it is looking at.
-- -----------------------------------------------------------------------------
CREATE TABLE users (
  user_id         INT UNSIGNED NOT NULL AUTO_INCREMENT,

  -- The two parts are what the API writes and validates (migration 008).
  first_name      VARCHAR(60)   NOT NULL,
  last_name       VARCHAR(60)   NOT NULL,

  -- Derived, never written: always the two parts above, so every query that
  -- reads full_name keeps working and the three can never disagree. Production
  -- (strict SQL mode) refuses a write to it; XAMPP's non-strict MariaDB ignores
  -- one with a warning.
  full_name       VARCHAR(121)
                  AS (CONCAT_WS(' ', NULLIF(first_name, ''), NULLIF(last_name, ''))) STORED,

  email           VARCHAR(190)  NOT NULL,

  -- Added by migration 005, in the positions its AFTER clauses produced, so a
  -- fresh import of this file and a database built from the migrations are
  -- identical under SHOW CREATE TABLE.
  --
  -- NOT another account_status. A suspended account and an unproved address
  -- are different facts: one is what an administrator decided, the other is
  -- what the person demonstrated. NULL means never proved, and a timestamp
  -- rather than a boolean because "when" is the question asked afterwards.
  email_verified_at TIMESTAMP         NULL DEFAULT NULL,

  -- An address asked for and not yet proved. The column above still governs.
  pending_email     VARCHAR(190)      NULL DEFAULT NULL,
  password_hash   VARCHAR(255)  NOT NULL,
  contact_number  VARCHAR(30)       NULL,
  role            ENUM('user','staff','admin') NOT NULL DEFAULT 'user',
  -- What an administrator may do (migration 012, Correction 6): a refinement
  -- of role = 'admin', not a fourth role. NULL for everybody else; the CHECK
  -- below holds the two together. ADMIN_CAPABILITIES in api/helpers.php.
  admin_level     ENUM('moderator','manager','super_admin') NULL DEFAULT NULL,
  account_status  ENUM('active','suspended','locked') NOT NULL DEFAULT 'active',

  -- Bumped when every existing session for this account must stop working.
  -- Sessions are files on disk and cannot be enumerated safely, so each one
  -- remembers the number it signed in under and current_user() compares it on
  -- every request — the rule the role and account status already follow.
  session_version   INT UNSIGNED  NOT NULL DEFAULT 1,
  preferred_location VARCHAR(120)   NULL,

  -- Which updates this person wants to be told about. Three booleans rather
  -- than a table: there are exactly three, every account has all three, and a
  -- join table would add work without adding meaning (CLAUDE.md §15).
  notify_matches    BOOLEAN       NOT NULL DEFAULT TRUE,
  notify_status     BOOLEAN       NOT NULL DEFAULT TRUE,
  notify_staff      BOOLEAN       NOT NULL DEFAULT TRUE,
  -- Text messages for the most important updates (migration 019, D16): off
  -- until the person turns them on, and only with a contact number.
  sms_alerts        BOOLEAN       NOT NULL DEFAULT FALSE,
  created_at      TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,



  PRIMARY KEY (user_id),
  -- 190 characters so the unique index fits within InnoDB's key limit on
  -- utf8mb4 in older MySQL versions.
  UNIQUE KEY uq_users_email (email),
  KEY idx_users_role (role),
  CONSTRAINT chk_users_admin_level CHECK ((role = 'admin' AND admin_level IS NOT NULL)
                                       OR (role <> 'admin' AND admin_level IS NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- -----------------------------------------------------------------------------
-- 2. pet_categories  — the species list an administrator manages
--
-- This is the "manage categories" function the guide requires of the
-- Administrator role, and it is already built in the admin workspace.
--
-- `is_active` retires a category without deleting it, because reports already
-- filed against it must keep working.
-- -----------------------------------------------------------------------------
CREATE TABLE pet_categories (
  category_id   INT UNSIGNED NOT NULL AUTO_INCREMENT,
  category_code VARCHAR(30)  NOT NULL,   -- 'dog', 'cat', … matches SPECIES in the frontend
  category_name VARCHAR(60)  NOT NULL,
  is_active     BOOLEAN      NOT NULL DEFAULT TRUE,

  PRIMARY KEY (category_id),
  UNIQUE KEY uq_categories_code (category_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- -----------------------------------------------------------------------------
-- 3. pet_breeds — breeds belonging to a category
--
-- Kept from the proposal ERD: it gives a genuine two-level hierarchy
-- (category → breed) and is a normalisation example we can point at.
--
-- NOTE the difference from the draft ERD: a report's breed is OPTIONAL. A
-- finder usually cannot identify a breed, and the report form says as much
-- ("An honest guess is fine"). See pet_reports.breed_id.
-- -----------------------------------------------------------------------------
--
-- `is_listed` (migration 009): TRUE for the curated breeds the report form
-- suggests. A breed somebody types that is not on the list is still kept, so
-- the report says what they wrote, but it is never suggested to anybody else.
-- That is what stops "Golden Retriver" becoming an option.
CREATE TABLE pet_breeds (
  breed_id    INT UNSIGNED NOT NULL AUTO_INCREMENT,
  category_id INT UNSIGNED NOT NULL,
  breed_name  VARCHAR(80)  NOT NULL,
  is_listed   BOOLEAN      NOT NULL DEFAULT FALSE,

  PRIMARY KEY (breed_id),
  UNIQUE KEY uq_breed_per_category (category_id, breed_name),
  CONSTRAINT fk_breeds_category
    FOREIGN KEY (category_id) REFERENCES pet_categories (category_id)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- -----------------------------------------------------------------------------
-- pet_colours — the colours a report may give  (migration 009)
--
-- Codes are stable; names are what pet_reports.primary_color and
-- secondary_color store and show. The report columns stay text rather than a
-- foreign key because reports filed before the list existed keep the colour
-- their reporter typed; the API accepts only listed colours from now on.
-- "Other" means "say it in the description" and never counts as a match.
-- -----------------------------------------------------------------------------
CREATE TABLE pet_colours (
  colour_code VARCHAR(20)       NOT NULL,
  colour_name VARCHAR(30)       NOT NULL,
  sort_order  SMALLINT UNSIGNED NOT NULL,

  PRIMARY KEY (colour_code),
  UNIQUE KEY uq_pet_colours_name (colour_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- -----------------------------------------------------------------------------
-- ph_areas, ph_cities — the places a report may name  (migration 009)
--
-- From the Philippine Standard Geographic Code (PSA, as of 30 June 2026),
-- keyed by its 10-digit codes. An AREA is what the form's first list offers:
-- PSA's 82 provinces, plus two places PSA files under no province — Metro
-- Manila (NCR, a region with no provinces) and BARMM's Special Geographic
-- Area — so every city and municipality has a parent. area_type says which;
-- nothing calls Metro Manila a province. Where each highly urbanized city is
-- listed, and why, is in scripts/psgc_reference.py; the rows are in
-- database/reference/.
-- -----------------------------------------------------------------------------
CREATE TABLE ph_areas (
  area_code CHAR(10)    NOT NULL,
  area_name VARCHAR(80) NOT NULL,
  area_type ENUM('province','ncr','special_area') NOT NULL,

  PRIMARY KEY (area_code),
  UNIQUE KEY uq_ph_areas_name (area_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE ph_cities (
  city_code CHAR(10)    NOT NULL,
  area_code CHAR(10)    NOT NULL,   -- the province, or Metro Manila, or the SGA
  city_name VARCHAR(80) NOT NULL,
  is_city   BOOLEAN     NOT NULL,   -- a city, or a municipality

  PRIMARY KEY (city_code),
  KEY idx_ph_cities_area (area_code, city_name),
  CONSTRAINT fk_ph_cities_area
    FOREIGN KEY (area_code) REFERENCES ph_areas (area_code)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- -----------------------------------------------------------------------------
-- 4. locations
--
-- Coordinates are barangay-level on purpose. `precision` records that, and the
-- report detail page draws a 400 m circle so the imprecision is visible rather
-- than implied. An exact home address is never stored (CLAUDE.md §14).
--
-- Three different things, kept apart (Correction 3):
--   city_code         WHICH city or municipality: chosen from ph_cities, and
--                     what matching and the place filter compare
--   city, province    the names as the report shows them, written from
--                     ph_cities / ph_areas when the report is saved.
--                     `province` is the column's old name: it holds the
--                     area's name, which for NCR is "Metro Manila" — not a
--                     province (see ph_areas.area_type)
--   label             the reporter's own words for the spot
--   latitude/longitude  an optional pin, approximate
-- A pin never changes the city, and the city never moves the pin.
--
-- city_code is NULL only for reports filed before 009 whose text did not name
-- one place without doubt; they keep their text and read as before.
-- -----------------------------------------------------------------------------
CREATE TABLE locations (
  location_id INT UNSIGNED   NOT NULL AUTO_INCREMENT,
  label       VARCHAR(160)       NULL,   -- "Near Poblacion Public Market, Barangay Poblacion"
  city        VARCHAR(80)    NOT NULL,
  province    VARCHAR(80)    NOT NULL,
  city_code   CHAR(10)           NULL DEFAULT NULL,   -- PSGC; migration 009
  latitude    DECIMAL(9,6)       NULL,   -- NULL when the reporter skipped the map pin
  longitude   DECIMAL(9,6)       NULL,
  `precision` ENUM('approximate','exact') NOT NULL DEFAULT 'approximate',

  PRIMARY KEY (location_id),
  KEY idx_locations_city (city),
  CONSTRAINT fk_locations_city
    FOREIGN KEY (city_code) REFERENCES ph_cities (city_code)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- -----------------------------------------------------------------------------
-- 5. pet_reports — the centre of the system
--
-- Two deliberate differences from the proposal ERD:
--
--   a) `category_id` sits directly on the report and is NOT NULL. In the draft
--      it was only reachable through the breed, which meant a report with an
--      unknown breed could not record its species. Species is a mandatory gate
--      in the matching algorithm, so that would have broken matching for most
--      found reports.
--
--   b) `breed_id` is NULLABLE for the same reason.
--
-- The contact preferences are three booleans rather than a table: there are
-- exactly three, they are always all present, and a join table would add work
-- without adding meaning (CLAUDE.md §15).
-- -----------------------------------------------------------------------------
CREATE TABLE pet_reports (
  report_id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id           INT UNSIGNED NOT NULL,          -- who filed it
  category_id       INT UNSIGNED NOT NULL,          -- species: a matching gate
  breed_id          INT UNSIGNED     NULL,          -- optional, often unknown
  location_id       INT UNSIGNED NOT NULL,
  -- (assigned_staff_id, "the coordinator handling the case", was removed by
  -- migration 013: nothing ever set or read it.)

  report_type       ENUM('lost','found') NOT NULL,
  status            ENUM('active','possible_match','returned','closed')
                      NOT NULL DEFAULT 'active',

  -- Whether the public may see it — a different question from `status`
  -- (Correction 4, migration 010). A report is filed 'pending_review'; a Pet
  -- Coordinator publishes or rejects it; moderation may remove a published
  -- one. Removed is not Closed: `status` keeps saying where the case is.
  -- The default is the safe one: leaving the column out never publishes.
  publication_status ENUM('pending_review','published','rejected','removed')
                      NOT NULL DEFAULT 'pending_review',
  -- 1, 2, 3 ... one more each time a Pet Coordinator approves changed content
  -- (migration 014). A revision is only approved against the version it was
  -- written for.
  content_version   INT UNSIGNED NOT NULL DEFAULT 1,

  -- A found report must not require a pet name: the finder does not know it.
  pet_name          VARCHAR(80)      NULL,
  pet_size          ENUM('small','medium','large','xl') NULL,   -- xl: migration 009
  pet_sex           ENUM('male','female','unknown') NOT NULL DEFAULT 'unknown',
  primary_color     VARCHAR(40)      NULL,
  secondary_color   VARCHAR(40)      NULL,
  distinct_features TEXT             NULL,   -- markings; weighted in matching
  description       TEXT             NULL,   -- "What the finder said"

  -- Found reports only; a finder can observe these, an owner cannot.
  has_collar        ENUM('yes','no','unknown') NOT NULL DEFAULT 'unknown',
  pet_condition     VARCHAR(160)     NULL,

  incident_date     DATE         NOT NULL,
  incident_time     TIME             NULL,   -- "around 07:50", often unknown

  allow_platform_contact BOOLEAN NOT NULL DEFAULT TRUE,
  show_phone             BOOLEAN NOT NULL DEFAULT FALSE,
  show_email             BOOLEAN NOT NULL DEFAULT FALSE,

  created_at        TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
                                 ON UPDATE CURRENT_TIMESTAMP,

  PRIMARY KEY (report_id),

  -- Reporters are suspended, not deleted, so their reports stay readable.
  CONSTRAINT fk_reports_user
    FOREIGN KEY (user_id) REFERENCES users (user_id)
    ON DELETE RESTRICT ON UPDATE CASCADE,

  -- Mirrors the rule already enforced in the admin UI: a category that is in
  -- use cannot be deleted, only deactivated.
  CONSTRAINT fk_reports_category
    FOREIGN KEY (category_id) REFERENCES pet_categories (category_id)
    ON DELETE RESTRICT ON UPDATE CASCADE,

  CONSTRAINT fk_reports_breed
    FOREIGN KEY (breed_id) REFERENCES pet_breeds (breed_id)
    ON DELETE SET NULL ON UPDATE CASCADE,

  CONSTRAINT fk_reports_location
    FOREIGN KEY (location_id) REFERENCES locations (location_id)
    ON DELETE RESTRICT ON UPDATE CASCADE,

  -- Indexes chosen for the filters the Explore page actually offers, and for
  -- the sort + pagination the guide requires.
  KEY idx_reports_type_status (report_type, status),
  KEY idx_reports_incident_date (incident_date),
  KEY idx_reports_created_at (created_at),
  KEY idx_reports_category (category_id),
  KEY idx_reports_user (user_id),
  KEY idx_reports_publication (publication_status, report_type, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- -----------------------------------------------------------------------------
-- 6. report_images
--
-- Photos are optional: a finder often has no chance to take one, and refusing
-- the report would lose the sighting entirely.
--
-- Only the file path is stored. The file itself goes in the upload directory —
-- storing images in the database bloats it and makes backups painful.
-- -----------------------------------------------------------------------------
CREATE TABLE report_images (
  image_id        INT UNSIGNED NOT NULL AUTO_INCREMENT,
  report_id       INT UNSIGNED NOT NULL,
  image_path      VARCHAR(255) NOT NULL,
  alt_text        VARCHAR(180)     NULL,   -- described by the reporter; used by screen readers
  is_primary_photo BOOLEAN     NOT NULL DEFAULT FALSE,
  -- Migration 014: the file is in the public uploads folder (1) or in private
  -- storage outside the web root (0) — a report's photographs stay private
  -- until it is published, and go back if an administrator removes it.
  is_public       BOOLEAN      NOT NULL DEFAULT TRUE,
  -- Migration 016: fingerprints for the duplicate-photo warning — the exact
  -- bytes, and a 64-bit difference hash (hex) for near copies.
  content_sha256  CHAR(64)         NULL,
  phash           CHAR(16)         NULL,
  -- Migration 020: where the pet is, "x,y,width,height" as fractions, from the
  -- detector in the reporter's browser. The visual comparison crops to it.
  pet_box         VARCHAR(40)      NULL,
  uploaded_at     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,

  PRIMARY KEY (image_id),
  CONSTRAINT fk_images_report
    FOREIGN KEY (report_id) REFERENCES pet_reports (report_id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  KEY idx_images_report (report_id),
  -- After idx_images_report, where migration 016 adds it: a dump of either
  -- database then lists the keys in the same order (migration parity).
  KEY idx_images_sha (content_sha256)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- -----------------------------------------------------------------------------
-- 7. match_claims — a possible pairing of one lost and one found report
--
-- `match_score` is the percentage the matching algorithm produced. The draft
-- ERD had no score column, but the score is the headline of the whole match
-- comparison screen ("85% possible match").
--
-- `staff_notes` is coordinator-only and is never sent to the API responses the
-- public pages use (CLAUDE.md §6.6).
-- -----------------------------------------------------------------------------
CREATE TABLE match_claims (
  match_id             INT UNSIGNED NOT NULL AUTO_INCREMENT,
  lost_report_id       INT UNSIGNED NOT NULL,
  found_report_id      INT UNSIGNED NOT NULL,
  submitted_by_user_id INT UNSIGNED     NULL,  -- NULL when the system raised it
  reviewed_by_user_id  INT UNSIGNED     NULL,  -- the coordinator who decided
  match_score          TINYINT UNSIGNED NOT NULL,
  match_status         ENUM('suggested','verification_requested','under_review',
                            'confirmed','rejected','dismissed')
                         NOT NULL DEFAULT 'suggested',
  proof_notes          TEXT             NULL,  -- what the claimant offered as proof
  staff_notes          TEXT             NULL,  -- coordinator only, never public
  created_at           TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at           TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
                                     ON UPDATE CURRENT_TIMESTAMP,

  PRIMARY KEY (match_id),

  -- The same two reports must never be paired twice.
  UNIQUE KEY uq_match_pair (lost_report_id, found_report_id),

  -- A report cannot be matched with itself.
  CONSTRAINT chk_match_distinct CHECK (lost_report_id <> found_report_id),
  CONSTRAINT chk_match_score CHECK (match_score BETWEEN 0 AND 100),

  -- These two are ON DELETE CASCADE but NOT ON UPDATE CASCADE, unlike every
  -- other foreign key in this file. MySQL 8 refuses a CHECK constraint over a
  -- column that a foreign key's referential action could rewrite, and
  -- chk_match_distinct above is over exactly these two columns. MariaDB allows
  -- it, so the file imported here for weeks and would have failed on the host.
  --
  -- Nothing is lost. ON UPDATE CASCADE means "follow the parent key if it
  -- changes", and report_id is an AUTO_INCREMENT surrogate that never changes.
  -- The CHECK is a rule we actually rely on. See migration 007.
  CONSTRAINT fk_match_lost
    FOREIGN KEY (lost_report_id) REFERENCES pet_reports (report_id)
    ON DELETE CASCADE,
  CONSTRAINT fk_match_found
    FOREIGN KEY (found_report_id) REFERENCES pet_reports (report_id)
    ON DELETE CASCADE,
  CONSTRAINT fk_match_submitted_by
    FOREIGN KEY (submitted_by_user_id) REFERENCES users (user_id)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_match_reviewed_by
    FOREIGN KEY (reviewed_by_user_id) REFERENCES users (user_id)
    ON DELETE SET NULL ON UPDATE CASCADE,

  KEY idx_match_status (match_status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- -----------------------------------------------------------------------------
-- 8. match_signals — why a match scored what it scored
--
-- One row per compared characteristic. This is what makes the matching
-- explainable rather than a black box: the interface renders these directly as
-- "6 of 7 characteristics matched", with a tick or a cross and a sentence.
--
-- Storing them means a coordinator sees the same reasoning the reporter saw,
-- even if the algorithm's weights are tuned later.
-- -----------------------------------------------------------------------------
CREATE TABLE match_signals (
  signal_id   INT UNSIGNED NOT NULL AUTO_INCREMENT,
  match_id    INT UNSIGNED NOT NULL,
  signal_key  ENUM('species','location','breed','color','size','date','characteristics')
                NOT NULL,
  is_matched  BOOLEAN      NOT NULL,
  weight      TINYINT UNSIGNED NOT NULL,   -- points this signal contributed
  detail      VARCHAR(255)     NULL,       -- "Both locations are in Makati City, roughly 1 km apart."

  PRIMARY KEY (signal_id),
  UNIQUE KEY uq_signal_per_match (match_id, signal_key),
  CONSTRAINT fk_signals_match
    FOREIGN KEY (match_id) REFERENCES match_claims (match_id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- -----------------------------------------------------------------------------
-- 9. status_logs — the case history
--
-- Status history is appended to and never overwritten (CLAUDE.md §6.7). That is
-- what makes a case auditable: you can see when it changed, who changed it and
-- why, rather than only where it ended up.
-- -----------------------------------------------------------------------------
CREATE TABLE status_logs (
  log_id              INT UNSIGNED NOT NULL AUTO_INCREMENT,
  report_id           INT UNSIGNED NOT NULL,
  updated_by_user_id  INT UNSIGNED     NULL,   -- NULL when the system did it
  previous_status     ENUM('active','possible_match','returned','closed') NULL,
  new_status          ENUM('active','possible_match','returned','closed') NOT NULL,
  note                VARCHAR(255)     NULL,
  created_at          TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,

  PRIMARY KEY (log_id),
  CONSTRAINT fk_logs_report
    FOREIGN KEY (report_id) REFERENCES pet_reports (report_id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_logs_user
    FOREIGN KEY (updated_by_user_id) REFERENCES users (user_id)
    ON DELETE SET NULL ON UPDATE CASCADE,
  KEY idx_logs_report (report_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- -----------------------------------------------------------------------------
-- publication_logs — the publication counterpart of status_logs  (010)
--
-- status_logs is the CASE (active, possible match, returned, closed);
-- publication_logs is whether the public may see the report (submitted,
-- approved, rejected, removed, resubmitted); audit_logs is the security trail.
-- Each answers one question. A report published before review existed has no
-- row here: no approval is invented for it.
-- -----------------------------------------------------------------------------
CREATE TABLE publication_logs (
  log_id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  report_id       INT UNSIGNED NOT NULL,
  actor_user_id   INT UNSIGNED     NULL,   -- the reporter who submitted, the coordinator who
                                           -- decided, the administrator who removed
  previous_state  ENUM('pending_review','published','rejected','removed') NULL,  -- NULL: first submission
  new_state       ENUM('pending_review','published','rejected','removed') NOT NULL,
  note            VARCHAR(255)     NULL,   -- required for a rejection or a removal
  created_at      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,

  PRIMARY KEY (log_id),
  KEY idx_publication_logs_report (report_id, created_at),
  CONSTRAINT fk_publication_logs_report
    FOREIGN KEY (report_id) REFERENCES pet_reports (report_id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_publication_logs_actor
    FOREIGN KEY (actor_user_id) REFERENCES users (user_id)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- -----------------------------------------------------------------------------
-- report_drafts — an unfinished report  (010)
--
-- Its own table because a draft may lack exactly what pet_reports requires —
-- species, place, date — and those stay NOT NULL for every real report.
-- Submitting a draft validates it in full, files a pet_reports row
-- (pending_review) and deletes the draft, in one transaction.
-- -----------------------------------------------------------------------------
CREATE TABLE report_drafts (
  draft_id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id           INT UNSIGNED NOT NULL,
  report_type       ENUM('lost','found') NOT NULL,
  category_id       INT UNSIGNED     NULL,
  pet_name          VARCHAR(80)      NULL,
  breed             VARCHAR(80)      NULL,   -- as typed; becomes breed_id on submission
  pet_size          ENUM('small','medium','large','xl') NULL,
  pet_sex           ENUM('male','female','unknown') NULL,
  primary_color     VARCHAR(40)      NULL,
  secondary_color   VARCHAR(40)      NULL,
  distinct_features TEXT             NULL,
  description       TEXT             NULL,
  has_collar        ENUM('yes','no','unknown') NULL,
  pet_condition     VARCHAR(160)     NULL,
  incident_date     DATE             NULL,
  incident_time     TIME             NULL,
  location_label    VARCHAR(160)     NULL,
  area_code         CHAR(10)         NULL,
  city_code         CHAR(10)         NULL,
  latitude          DECIMAL(9,6)     NULL,
  longitude         DECIMAL(9,6)     NULL,
  allow_platform_contact BOOLEAN NOT NULL DEFAULT TRUE,
  show_email             BOOLEAN NOT NULL DEFAULT FALSE,
  created_at        TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
                                 ON UPDATE CURRENT_TIMESTAMP,

  PRIMARY KEY (draft_id),
  KEY idx_report_drafts_user (user_id, updated_at),
  CONSTRAINT fk_report_drafts_user
    FOREIGN KEY (user_id) REFERENCES users (user_id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_report_drafts_category
    FOREIGN KEY (category_id) REFERENCES pet_categories (category_id)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_report_drafts_area
    FOREIGN KEY (area_code) REFERENCES ph_areas (area_code)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_report_drafts_city
    FOREIGN KEY (city_code) REFERENCES ph_cities (city_code)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- -----------------------------------------------------------------------------
-- 10. notifications
--
-- Not in the draft ERD, but the notification centre is built and used by both
-- customers and coordinators. A notification always belongs to exactly one
-- user and optionally points back at the report or match that caused it.
-- -----------------------------------------------------------------------------
CREATE TABLE notifications (
  notification_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id         INT UNSIGNED NOT NULL,
  notification_type ENUM('match_suggested','verification_requested','staff_reviewed',
                         'match_confirmed','match_rejected','report_updated',
                         'status_changed','pet_returned','report_flagged',
                         -- migration 010
                         'report_submitted','report_published','report_rejected',
                         'report_removed',
                         -- migration 014
                         'revision_submitted','revision_approved','revision_rejected',
                         -- migration 018
                         'search_alert') NOT NULL,
  title           VARCHAR(160) NOT NULL,
  body            VARCHAR(255)     NULL,
  report_id       INT UNSIGNED     NULL,
  match_id        INT UNSIGNED     NULL,
  is_read         BOOLEAN      NOT NULL DEFAULT FALSE,
  created_at      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,

  PRIMARY KEY (notification_id),
  CONSTRAINT fk_notifications_user
    FOREIGN KEY (user_id) REFERENCES users (user_id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_notifications_report
    FOREIGN KEY (report_id) REFERENCES pet_reports (report_id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_notifications_match
    FOREIGN KEY (match_id) REFERENCES match_claims (match_id)
    ON DELETE CASCADE ON UPDATE CASCADE,

  -- The unread badge counts with this index.
  KEY idx_notifications_user_read (user_id, is_read, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- -----------------------------------------------------------------------------
-- 11. moderation_cases — a flag raised by the community
--
-- Not in the draft ERD, but the whole administrator moderation workspace is
-- built on it. The four decisions an administrator may take are the approved
-- ones only (CLAUDE.md §6.9): dismiss, warn, remove, remove and suspend.
--
-- "Remove" closes the report rather than deleting the row, so the record of
-- what happened survives the decision.
-- -----------------------------------------------------------------------------
CREATE TABLE moderation_cases (
  case_id               INT UNSIGNED NOT NULL AUTO_INCREMENT,
  report_id             INT UNSIGNED NOT NULL,
  reported_by_user_id   INT UNSIGNED     NULL,
  reason                ENUM('false_report','spam','scam','harassment',
                             'inappropriate','duplicate','other') NOT NULL,
  details               TEXT             NULL,
  case_status           ENUM('open','actioned','dismissed') NOT NULL DEFAULT 'open',
  resolved_by_admin_id  INT UNSIGNED     NULL,
  resolution_note       VARCHAR(255)     NULL,
  created_at            TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  resolved_at           TIMESTAMP        NULL,

  PRIMARY KEY (case_id),
  CONSTRAINT fk_moderation_report
    FOREIGN KEY (report_id) REFERENCES pet_reports (report_id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_moderation_reporter
    FOREIGN KEY (reported_by_user_id) REFERENCES users (user_id)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_moderation_admin
    FOREIGN KEY (resolved_by_admin_id) REFERENCES users (user_id)
    ON DELETE SET NULL ON UPDATE CASCADE,
  KEY idx_moderation_status (case_status, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- -----------------------------------------------------------------------------
-- 12. login_attempts — the three-attempt counter
--
-- Keyed by the email address that was TYPED, not by the account. That is the
-- whole point of it: an address belonging to no account is counted exactly the
-- same way, so "one attempt left" can be said to everybody without that
-- sentence revealing which addresses are registered.
--
-- `user_id` is filled in when the address does belong to an account, which is
-- what lets an administrator unlock by account rather than by string.
--
-- The column inherits utf8mb4_unicode_ci, which compares case-insensitively,
-- so MARIA@example.com and maria@example.com are one row. Otherwise changing
-- the capitalisation would hand out three fresh attempts.
-- -----------------------------------------------------------------------------
CREATE TABLE login_attempts (
  attempt_id      INT UNSIGNED NOT NULL AUTO_INCREMENT,
  email           VARCHAR(190) NOT NULL,
  user_id         INT UNSIGNED     NULL,
  failed_count    TINYINT UNSIGNED NOT NULL DEFAULT 0,
  first_failed_at TIMESTAMP        NULL,
  last_failed_at  TIMESTAMP        NULL,
  locked_at       TIMESTAMP        NULL,

  PRIMARY KEY (attempt_id),
  UNIQUE KEY uq_attempts_email (email),

  CONSTRAINT fk_attempts_user
    FOREIGN KEY (user_id) REFERENCES users (user_id)
    ON DELETE CASCADE ON UPDATE CASCADE,

  KEY idx_attempts_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- -----------------------------------------------------------------------------
-- 13. audit_logs — who did what, and when
--
-- `status_logs` records what happened to a REPORT. This records what happened
-- to an ACCOUNT: who signed in, who failed to, who was locked out, who
-- unlocked them, who changed somebody's role, who suspended whom.
--
-- Appended to and never updated or deleted. An audit trail that can be edited
-- is not one.
--
-- `actor_user_id` is SET NULL rather than CASCADE on purpose: deleting an
-- account must not delete the record of what that account did. `actor_email`
-- survives, so the row still means something afterwards.
-- -----------------------------------------------------------------------------
CREATE TABLE audit_logs (
  audit_id      INT UNSIGNED NOT NULL AUTO_INCREMENT,
  actor_user_id INT UNSIGNED     NULL,   -- NULL when the sign-in failed
  actor_email   VARCHAR(190)     NULL,

  -- Account events first, then the case events added by migration 004. The
  -- order matters: MySQL stores an ENUM as the position of the word, so moving
  -- one of these rewrites the meaning of every row already in the table.
  action        ENUM('login','login_failed','account_locked','account_unlocked',
                     'logout','register','role_changed','account_suspended',
                     'account_reinstated',
                     'report_status_changed','match_decided',
                     'moderation_resolved','category_changed',
                     -- migration 005
                     'email_verified','email_change_completed',
                     'password_reset',
                     -- migration 010
                     'report_reviewed','report_removed',
                     -- migration 012
                     'admin_level_changed',
                     -- migration 014
                     'report_revision_reviewed') NOT NULL,

  target_type   ENUM('user','report','match','category','moderation_case') NULL,
  target_id     INT UNSIGNED     NULL,
  outcome       ENUM('success','failure') NOT NULL DEFAULT 'success',

  -- A short sentence in plain language: "user -> admin", "3 failed attempts".
  -- Never a password, never a token, never a session id.
  detail        VARCHAR(255)     NULL,
  ip_address    VARCHAR(45)      NULL,   -- 45 characters, because IPv6
  created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,

  PRIMARY KEY (audit_id),
  CONSTRAINT fk_audit_actor
    FOREIGN KEY (actor_user_id) REFERENCES users (user_id)
    ON DELETE SET NULL ON UPDATE CASCADE,

  KEY idx_audit_created (created_at),
  KEY idx_audit_action (action, created_at),
  KEY idx_audit_target (target_type, target_id),
  KEY idx_audit_actor (actor_user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- -----------------------------------------------------------------------------
-- 14. privacy_consents — who agreed to the privacy notice, and to which one
--
-- The Data Privacy Act expects a person to be told, before their personal
-- information is processed, what is collected and why. Paws&Found asks for
-- that acknowledgement at registration; this is where the answer is kept.
--
-- A table rather than a column on `users`, because the notice has a version.
-- If the wording changes in a way that matters, we need to know who agreed to
-- WHICH version and WHEN — and a column would be overwritten by the second
-- agreement, losing the first. That is the opposite of what a consent record
-- is for.
--
-- CASCADE, unlike audit_logs: a consent record only means something attached
-- to the person who gave it. An orphaned "somebody agreed to something"
-- protects nobody, and is one more piece of personal data kept for no reason.
-- -----------------------------------------------------------------------------
CREATE TABLE privacy_consents (
  consent_id     INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id        INT UNSIGNED NOT NULL,
  notice_version VARCHAR(20)  NOT NULL,   -- PRIVACY_NOTICE_VERSION in api/config.php
  consented_at   TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ip_address     VARCHAR(45)      NULL,

  PRIMARY KEY (consent_id),
  UNIQUE KEY uq_consent_user_version (user_id, notice_version),

  CONSTRAINT fk_consent_user
    FOREIGN KEY (user_id) REFERENCES users (user_id)
    ON DELETE CASCADE ON UPDATE CASCADE,

  KEY idx_consent_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- -----------------------------------------------------------------------------
-- user_sessions — one row (011) per successful sign-in
--
-- Written at sign-in (api/auth.php), touched at most every five minutes while
-- the session is used (last_seen_at), and closed with a reason when the server
-- ends it. A session whose browser simply never came back has no end written:
-- it is shown as "expired" once the session lifetime has passed, never as open.
-- -----------------------------------------------------------------------------
CREATE TABLE user_sessions (
  session_record_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  session_reference CHAR(32)     NOT NULL,   -- random; NOT the PHP session id
  user_id           INT UNSIGNED NOT NULL,
  session_version   INT UNSIGNED NOT NULL,   -- users.session_version it was issued under
  ip_address        VARCHAR(45)      NULL,   -- 45 characters, because IPv6
  user_agent        VARCHAR(255)     NULL,   -- the browser's own description of itself
  started_at        TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_seen_at      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ended_at          TIMESTAMP        NULL,
  end_reason        ENUM('logout','idle_timeout','absolute_timeout','password_reset',
                         'new_privileged_login','role_promoted',
                         'account_locked','account_suspended',
                         'privilege_changed') NULL,             -- 012

  PRIMARY KEY (session_record_id),
  UNIQUE KEY uq_user_sessions_reference (session_reference),
  KEY idx_user_sessions_user (user_id, started_at),
  KEY idx_user_sessions_started (started_at),
  KEY idx_user_sessions_ip (ip_address, started_at),
  CONSTRAINT fk_user_sessions_user
    FOREIGN KEY (user_id) REFERENCES users (user_id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- user_activity_logs (011) — where a signed-in person went and what they did
--
-- 'page_view' rows come from the browser (the path only; the server adds who,
-- which session, the IP and the time). Every other action is written by the
-- PHP endpoint that did it, from a fixed list (ACTIVITY_ACTIONS in
-- api/helpers.php) — the browser cannot name an action.
-- -----------------------------------------------------------------------------
CREATE TABLE user_activity_logs (
  activity_id       INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id           INT UNSIGNED NOT NULL,
  session_record_id INT UNSIGNED     NULL,   -- NULL for a session from before 011
  action            VARCHAR(40)  NOT NULL,   -- 'page_view', 'report_submitted', ...
  route             VARCHAR(200)     NULL,   -- page views: '/pet/43', never a query string
  target_type       ENUM('user','report','draft','match','moderation_case',
                         'notification','category') NULL,
  target_id         INT UNSIGNED     NULL,
  detail            VARCHAR(120)     NULL,   -- a short server-written note, e.g. 'approved'
  ip_address        VARCHAR(45)      NULL,
  created_at        TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,

  PRIMARY KEY (activity_id),
  KEY idx_activity_created (created_at),
  KEY idx_activity_user (user_id, created_at),
  KEY idx_activity_session (session_record_id),
  KEY idx_activity_action (action, created_at),
  KEY idx_activity_ip (ip_address, created_at),
  CONSTRAINT fk_activity_user
    FOREIGN KEY (user_id) REFERENCES users (user_id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_activity_session
    FOREIGN KEY (session_record_id) REFERENCES user_sessions (session_record_id)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- -----------------------------------------------------------------------------
-- report_revisions, revision_images — changes to a published report waiting
-- for a Pet Coordinator (migration 014, V2 Phase 1; docs/v2/PHASE1.md)
--
-- The approved version stays in pet_reports and is the only one shown,
-- searched or matched. A revision holds only the fields the owner changed
-- (proposed_changes, JSON, validated like a filing) and is kept for good with
-- its decision. At most one is pending per report: every write locks the
-- report row first. A revision's new photographs are stored privately until it
-- is approved, and deleted if it is not.
-- -----------------------------------------------------------------------------
CREATE TABLE report_revisions (
  revision_id      INT UNSIGNED NOT NULL AUTO_INCREMENT,
  report_id        INT UNSIGNED NOT NULL,
  revision_number  SMALLINT UNSIGNED NOT NULL,   -- 1, 2, 3 ... per report
  base_version     INT UNSIGNED NOT NULL,        -- pet_reports.content_version it was written against
  status           ENUM('pending','approved','rejected','withdrawn') NOT NULL DEFAULT 'pending',
  proposed_changes JSON NOT NULL,                -- {"species": "cat", ...}: only what changed
  edit_count       SMALLINT UNSIGNED NOT NULL DEFAULT 1,  -- bumps when the owner edits it again
  submitted_by     INT UNSIGNED NOT NULL,
  submitted_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  reviewed_by      INT UNSIGNED     NULL,
  reviewed_at      TIMESTAMP        NULL DEFAULT NULL,
  review_note      VARCHAR(255)     NULL,

  PRIMARY KEY (revision_id),
  UNIQUE KEY uq_revisions_number (report_id, revision_number),
  KEY idx_revisions_status (status, submitted_at),
  CONSTRAINT fk_revisions_report
    FOREIGN KEY (report_id) REFERENCES pet_reports (report_id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_revisions_submitter
    FOREIGN KEY (submitted_by) REFERENCES users (user_id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_revisions_reviewer
    FOREIGN KEY (reviewed_by) REFERENCES users (user_id)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE revision_images (
  revision_image_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  revision_id       INT UNSIGNED NOT NULL,
  file_name         VARCHAR(64)  NOT NULL,       -- generated: 32 hex characters + .webp
  alt_text          VARCHAR(180)     NULL,
  pet_box           VARCHAR(40)      NULL,       -- migration 020, as report_images.pet_box
  uploaded_at       TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,

  PRIMARY KEY (revision_image_id),
  CONSTRAINT fk_revision_images_revision
    FOREIGN KEY (revision_id) REFERENCES report_revisions (revision_id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  KEY idx_revision_images_revision (revision_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- ph_city_boundaries — where each city or municipality is, for the report
-- form's place suggestions (migration 015, V2 Phase 2C). Rows come from
-- database/reference/ph_city_boundaries.sql (PSGC boundaries, CC BY-IGO).
-- -----------------------------------------------------------------------------
CREATE TABLE ph_city_boundaries (
  city_code  CHAR(10)      NOT NULL,
  center_lat DECIMAL(9,6)  NOT NULL,   -- where to point the map; not a location of anything
  center_lng DECIMAL(9,6)  NOT NULL,
  min_lat    DECIMAL(8,5)  NOT NULL,
  max_lat    DECIMAL(8,5)  NOT NULL,
  min_lng    DECIMAL(8,5)  NOT NULL,
  max_lng    DECIMAL(8,5)  NOT NULL,
  boundary   GEOMETRY      NOT NULL,   -- lon lat, simplified to about 100 m

  PRIMARY KEY (city_code),
  KEY idx_city_boundaries_box (min_lat, max_lat, min_lng, max_lng),
  CONSTRAINT fk_city_boundaries_city
    FOREIGN KEY (city_code) REFERENCES ph_cities (city_code)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- AI requests, the AI answer cache and image embeddings (migration 016, V2
-- Phase 3). Suggestions only: nothing here is a fact about a pet.
-- -----------------------------------------------------------------------------
CREATE TABLE ai_requests (
  ai_request_id  INT UNSIGNED NOT NULL AUTO_INCREMENT,
  feature        VARCHAR(30)  NOT NULL,   -- photo_suggest, draft, ask_route, ask_phrase, embed
  mode           ENUM('live','test') NOT NULL,
  provider       VARCHAR(20)  NOT NULL,   -- anthropic, voyage, local
  model          VARCHAR(60)  NOT NULL,
  prompt_version VARCHAR(20)  NOT NULL,
  request_hash   CHAR(64)     NOT NULL,
  outcome        ENUM('ok','cached','fallback','invalid_output','refused','error','timeout','over_budget') NOT NULL,
  latency_ms     INT UNSIGNED     NULL,
  -- What the provider reported using: Claude input/output tokens; Voyage
  -- total tokens (images count as tokens there). For the cost snapshot.
  input_units    INT UNSIGNED     NULL,
  output_units   INT UNSIGNED     NULL,
  user_id        INT UNSIGNED     NULL,
  -- What the person did with the suggestion, when the page says so.
  accepted       ENUM('all','some','none') NULL,
  created_at     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,

  PRIMARY KEY (ai_request_id),
  KEY idx_ai_requests_feature (feature, created_at),
  KEY idx_ai_requests_day (mode, created_at),
  CONSTRAINT fk_ai_requests_user
    FOREIGN KEY (user_id) REFERENCES users (user_id)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE ai_cache (
  request_hash   CHAR(64)     NOT NULL,
  feature        VARCHAR(30)  NOT NULL,
  model          VARCHAR(60)  NOT NULL,
  prompt_version VARCHAR(20)  NOT NULL,
  response_json  MEDIUMTEXT   NOT NULL,   -- the validated answer only
  created_at     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,

  PRIMARY KEY (request_hash),
  KEY idx_ai_cache_age (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE image_embeddings (
  image_id       INT UNSIGNED      NOT NULL,
  model          VARCHAR(60)       NOT NULL,
  dimensions     SMALLINT UNSIGNED NOT NULL,
  source_sha256  CHAR(64)          NOT NULL,   -- the image the vector was made from
  vector         VARBINARY(8192)   NOT NULL,   -- float32, little-endian
  created_at     TIMESTAMP         NOT NULL DEFAULT CURRENT_TIMESTAMP,

  PRIMARY KEY (image_id, model),
  CONSTRAINT fk_image_embeddings_image
    FOREIGN KEY (image_id) REFERENCES report_images (image_id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- push_subscriptions — browsers that asked for alerts (V2, migration 017, D14)
-- -----------------------------------------------------------------------------
CREATE TABLE push_subscriptions (
  push_subscription_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id              INT UNSIGNED NOT NULL,
  -- The push service's address for one browser. Its keys are not stored:
  -- pushes carry no content (D14), so they are never needed.
  endpoint             VARCHAR(600) NOT NULL,
  endpoint_hash        CHAR(64)     NOT NULL,
  created_at           TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,

  PRIMARY KEY (push_subscription_id),
  UNIQUE KEY uq_push_subscriptions_endpoint (endpoint_hash),
  KEY idx_push_subscriptions_user (user_id, created_at),
  CONSTRAINT fk_push_subscriptions_user
    FOREIGN KEY (user_id) REFERENCES users (user_id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- saved_searches — "tell me about new reports like this" (V2, migration 018)
-- -----------------------------------------------------------------------------
CREATE TABLE saved_searches (
  saved_search_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id         INT UNSIGNED NOT NULL,
  -- Explore's own filters, only the ones a new report can be checked
  -- against: report_type, species, size, color, city. Validated by the API.
  filters         JSON         NOT NULL,
  label           VARCHAR(120) NOT NULL,
  created_at      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,

  PRIMARY KEY (saved_search_id),
  KEY idx_saved_searches_user (user_id, created_at),
  CONSTRAINT fk_saved_searches_user
    FOREIGN KEY (user_id) REFERENCES users (user_id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- sms_messages — text messages sent, or simulated, to an account (migration 019)
-- -----------------------------------------------------------------------------
CREATE TABLE sms_messages (
  sms_message_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id        INT UNSIGNED NOT NULL,
  -- The number's last four digits only: enough for "sent to ••••1234".
  to_last4       CHAR(4)      NOT NULL,
  body           VARCHAR(320) NOT NULL,
  -- 'simulated' while no provider is configured (D16): nothing left the server.
  status         ENUM('simulated','sent','failed') NOT NULL,
  created_at     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,

  PRIMARY KEY (sms_message_id),
  KEY idx_sms_messages_user (user_id, created_at),
  CONSTRAINT fk_sms_messages_user
    FOREIGN KEY (user_id) REFERENCES users (user_id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- Infrastructure, not a domain table, and not on the ERD.
--
-- A database built from this file already contains everything the migrations
-- in database/migrations/ would add, so they are recorded as applied here. A
-- database built before those migrations existed gets the same rows from the
-- migration files themselves.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS schema_migrations (
  version    VARCHAR(20) NOT NULL,
  applied_at TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (version)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A fresh import of this file already contains everything migrations 001 to
-- 019 do, so it records all nineteen as applied. Otherwise somebody running the
-- migrations afterwards would re-apply changes that are already here.
--
-- 004 and 005 were missing from this list: the baseline had their schema
-- changes but claimed only three migrations had run. Harmless until somebody
-- trusted the list.
INSERT INTO schema_migrations (version)
VALUES ('001'), ('002'), ('003'), ('004'), ('005'), ('006'), ('007'), ('008'), ('009'), ('010'), ('011'), ('012'), ('013'), ('014'), ('015'), ('016'), ('017'), ('018'), ('019')
  ON DUPLICATE KEY UPDATE version = version;


-- =============================================================================
-- Reference data
--
-- Categories match the SPECIES values the frontend already uses. Breeds are the
-- curated list the report form suggests (009), including Aspin and Puspin — the
-- Philippine native dog and cat, which most breed lists omit. The first
-- fourteen keep the ids seed.sql relies on; Beagle and German Shepherd were
-- appended by the seed before 009 and are listed here in the same positions.
-- =============================================================================

INSERT INTO pet_categories (category_code, category_name, is_active) VALUES
  ('dog',    'Dog',    TRUE),
  ('cat',    'Cat',    TRUE),
  ('bird',   'Bird',   TRUE),
  ('rabbit', 'Rabbit', TRUE),
  ('other',  'Other',  TRUE);

INSERT INTO pet_breeds (category_id, breed_name) VALUES
  ((SELECT category_id FROM pet_categories WHERE category_code = 'dog'), 'Aspin (Philippine Native Dog)'),
  ((SELECT category_id FROM pet_categories WHERE category_code = 'dog'), 'Shih Tzu'),
  ((SELECT category_id FROM pet_categories WHERE category_code = 'dog'), 'Labrador Retriever'),
  ((SELECT category_id FROM pet_categories WHERE category_code = 'dog'), 'Chihuahua'),
  ((SELECT category_id FROM pet_categories WHERE category_code = 'dog'), 'Pomeranian'),
  ((SELECT category_id FROM pet_categories WHERE category_code = 'dog'), 'Golden Retriever'),
  ((SELECT category_id FROM pet_categories WHERE category_code = 'cat'), 'Puspin (Philippine Domestic Shorthair)'),
  ((SELECT category_id FROM pet_categories WHERE category_code = 'cat'), 'Persian'),
  ((SELECT category_id FROM pet_categories WHERE category_code = 'cat'), 'Siamese'),
  ((SELECT category_id FROM pet_categories WHERE category_code = 'bird'), 'Cockatiel'),
  ((SELECT category_id FROM pet_categories WHERE category_code = 'bird'), 'Lovebird'),
  ((SELECT category_id FROM pet_categories WHERE category_code = 'rabbit'), 'Holland Lop'),
  ((SELECT category_id FROM pet_categories WHERE category_code = 'dog'), 'Beagle'),
  ((SELECT category_id FROM pet_categories WHERE category_code = 'dog'), 'German Shepherd'),
  ((SELECT category_id FROM pet_categories WHERE category_code = 'dog'), 'Chow Chow'),
  ((SELECT category_id FROM pet_categories WHERE category_code = 'dog'), 'Dachshund'),
  ((SELECT category_id FROM pet_categories WHERE category_code = 'dog'), 'Japanese Spitz'),
  ((SELECT category_id FROM pet_categories WHERE category_code = 'dog'), 'Maltese'),
  ((SELECT category_id FROM pet_categories WHERE category_code = 'dog'), 'Poodle'),
  ((SELECT category_id FROM pet_categories WHERE category_code = 'dog'), 'Pug'),
  ((SELECT category_id FROM pet_categories WHERE category_code = 'dog'), 'Siberian Husky'),
  ((SELECT category_id FROM pet_categories WHERE category_code = 'dog'), 'Mixed breed'),
  ((SELECT category_id FROM pet_categories WHERE category_code = 'cat'), 'British Shorthair'),
  ((SELECT category_id FROM pet_categories WHERE category_code = 'cat'), 'Maine Coon'),
  ((SELECT category_id FROM pet_categories WHERE category_code = 'cat'), 'Ragdoll'),
  ((SELECT category_id FROM pet_categories WHERE category_code = 'cat'), 'Scottish Fold'),
  ((SELECT category_id FROM pet_categories WHERE category_code = 'cat'), 'Mixed breed'),
  ((SELECT category_id FROM pet_categories WHERE category_code = 'bird'), 'Budgerigar'),
  ((SELECT category_id FROM pet_categories WHERE category_code = 'bird'), 'African Grey Parrot'),
  ((SELECT category_id FROM pet_categories WHERE category_code = 'rabbit'), 'Netherland Dwarf'),
  ((SELECT category_id FROM pet_categories WHERE category_code = 'rabbit'), 'Lionhead'),
  ((SELECT category_id FROM pet_categories WHERE category_code = 'rabbit'), 'Mixed breed');

-- Every breed above is on the suggested list. One that a reporter types later
-- is added by the API with is_listed left FALSE.
UPDATE pet_breeds SET is_listed = TRUE;

INSERT INTO pet_colours (colour_code, colour_name, sort_order) VALUES
  ('black',     'Black',     1),
  ('white',     'White',     2),
  ('brown',     'Brown',     3),
  ('grey',      'Grey',      4),
  ('cream',     'Cream',     5),
  ('tan',       'Tan',       6),
  ('golden',    'Golden',    7),
  ('orange',    'Orange',    8),
  ('red',       'Red',       9),
  ('yellow',    'Yellow',   10),
  ('green',     'Green',    11),
  ('blue',      'Blue',     12),
  ('peach',     'Peach',    13),
  ('brindle',   'Brindle',  14),
  ('calico',    'Calico',   15),
  ('tricolour', 'Tricolour', 16),
  ('other',     'Other',    99);

-- BEGIN PSGC DATA (generated by scripts/psgc_reference.py; do not edit by hand)
-- Source: PSA PSGC Publication Datafile, as of 30 June 2026; sha256 31892bc2bdde3ea0682562d9412b5bab4d45a0be5e5a5b4f6c9d7714b94bca5d
-- Transformation: see scripts/psgc_reference.py.

INSERT IGNORE INTO ph_areas (area_code, area_name, area_type) VALUES
  ('1400100000', 'Abra', 'province'),
  ('1600200000', 'Agusan del Norte', 'province'),
  ('1600300000', 'Agusan del Sur', 'province'),
  ('0600400000', 'Aklan', 'province'),
  ('0500500000', 'Albay', 'province'),
  ('0600600000', 'Antique', 'province'),
  ('1408100000', 'Apayao', 'province'),
  ('0307700000', 'Aurora', 'province'),
  ('1900700000', 'Basilan', 'province'),
  ('0300800000', 'Bataan', 'province'),
  ('0200900000', 'Batanes', 'province'),
  ('0401000000', 'Batangas', 'province'),
  ('1401100000', 'Benguet', 'province'),
  ('0807800000', 'Biliran', 'province'),
  ('0701200000', 'Bohol', 'province'),
  ('1001300000', 'Bukidnon', 'province'),
  ('0301400000', 'Bulacan', 'province'),
  ('0201500000', 'Cagayan', 'province'),
  ('0501600000', 'Camarines Norte', 'province'),
  ('0501700000', 'Camarines Sur', 'province'),
  ('1001800000', 'Camiguin', 'province'),
  ('0601900000', 'Capiz', 'province'),
  ('0502000000', 'Catanduanes', 'province'),
  ('0402100000', 'Cavite', 'province'),
  ('0702200000', 'Cebu', 'province'),
  ('1204700000', 'Cotabato', 'province'),
  ('1108600000', 'Davao Occidental', 'province'),
  ('1102500000', 'Davao Oriental', 'province'),
  ('1108200000', 'Davao de Oro', 'province'),
  ('1102300000', 'Davao del Norte', 'province'),
  ('1102400000', 'Davao del Sur', 'province'),
  ('1608500000', 'Dinagat Islands', 'province'),
  ('0802600000', 'Eastern Samar', 'province'),
  ('0607900000', 'Guimaras', 'province'),
  ('1402700000', 'Ifugao', 'province'),
  ('0102800000', 'Ilocos Norte', 'province'),
  ('0102900000', 'Ilocos Sur', 'province'),
  ('0603000000', 'Iloilo', 'province'),
  ('0203100000', 'Isabela', 'province'),
  ('1403200000', 'Kalinga', 'province'),
  ('0103300000', 'La Union', 'province'),
  ('0403400000', 'Laguna', 'province'),
  ('1003500000', 'Lanao del Norte', 'province'),
  ('1903600000', 'Lanao del Sur', 'province'),
  ('0803700000', 'Leyte', 'province'),
  ('1908700000', 'Maguindanao del Norte', 'province'),
  ('1908800000', 'Maguindanao del Sur', 'province'),
  ('1704000000', 'Marinduque', 'province'),
  ('0504100000', 'Masbate', 'province'),
  ('1300000000', 'Metro Manila', 'ncr'),
  ('1004200000', 'Misamis Occidental', 'province'),
  ('1004300000', 'Misamis Oriental', 'province'),
  ('1404400000', 'Mountain Province', 'province'),
  ('1804500000', 'Negros Occidental', 'province'),
  ('1804600000', 'Negros Oriental', 'province'),
  ('0804800000', 'Northern Samar', 'province'),
  ('0304900000', 'Nueva Ecija', 'province'),
  ('0205000000', 'Nueva Vizcaya', 'province'),
  ('1705100000', 'Occidental Mindoro', 'province'),
  ('1705200000', 'Oriental Mindoro', 'province'),
  ('1705300000', 'Palawan', 'province'),
  ('0305400000', 'Pampanga', 'province'),
  ('0105500000', 'Pangasinan', 'province'),
  ('0405600000', 'Quezon', 'province'),
  ('0205700000', 'Quirino', 'province'),
  ('0405800000', 'Rizal', 'province'),
  ('1705900000', 'Romblon', 'province'),
  ('0806000000', 'Samar', 'province'),
  ('1208000000', 'Sarangani', 'province'),
  ('1806100000', 'Siquijor', 'province'),
  ('0506200000', 'Sorsogon', 'province'),
  ('1206300000', 'South Cotabato', 'province'),
  ('0806400000', 'Southern Leyte', 'province'),
  ('1999900000', 'Special Geographic Area (BARMM)', 'special_area'),
  ('1206500000', 'Sultan Kudarat', 'province'),
  ('0906600000', 'Sulu', 'province'),
  ('1606700000', 'Surigao del Norte', 'province'),
  ('1606800000', 'Surigao del Sur', 'province'),
  ('0306900000', 'Tarlac', 'province'),
  ('1907000000', 'Tawi-Tawi', 'province'),
  ('0307100000', 'Zambales', 'province'),
  ('0908300000', 'Zamboanga Sibugay', 'province'),
  ('0907200000', 'Zamboanga del Norte', 'province'),
  ('0907300000', 'Zamboanga del Sur', 'province');

INSERT IGNORE INTO ph_cities (city_code, area_code, city_name, is_city) VALUES
  ('0102801000', '0102800000', 'Adams', 0),
  ('0102802000', '0102800000', 'Bacarra', 0),
  ('0102803000', '0102800000', 'Badoc', 0),
  ('0102804000', '0102800000', 'Bangui', 0),
  ('0102805000', '0102800000', 'City of Batac', 1),
  ('0102806000', '0102800000', 'Burgos', 0),
  ('0102807000', '0102800000', 'Carasi', 0),
  ('0102808000', '0102800000', 'Currimao', 0),
  ('0102809000', '0102800000', 'Dingras', 0),
  ('0102810000', '0102800000', 'Dumalneg', 0),
  ('0102811000', '0102800000', 'Banna', 0),
  ('0102812000', '0102800000', 'City of Laoag', 1),
  ('0102813000', '0102800000', 'Marcos', 0),
  ('0102814000', '0102800000', 'Nueva Era', 0),
  ('0102815000', '0102800000', 'Pagudpud', 0),
  ('0102816000', '0102800000', 'Paoay', 0),
  ('0102817000', '0102800000', 'Pasuquin', 0),
  ('0102818000', '0102800000', 'Piddig', 0),
  ('0102819000', '0102800000', 'Pinili', 0),
  ('0102820000', '0102800000', 'San Nicolas', 0),
  ('0102821000', '0102800000', 'Sarrat', 0),
  ('0102822000', '0102800000', 'Solsona', 0),
  ('0102823000', '0102800000', 'Vintar', 0),
  ('0102901000', '0102900000', 'Alilem', 0),
  ('0102902000', '0102900000', 'Banayoyo', 0),
  ('0102903000', '0102900000', 'Bantay', 0),
  ('0102904000', '0102900000', 'Burgos', 0),
  ('0102905000', '0102900000', 'Cabugao', 0),
  ('0102906000', '0102900000', 'City of Candon', 1),
  ('0102907000', '0102900000', 'Caoayan', 0),
  ('0102908000', '0102900000', 'Cervantes', 0),
  ('0102909000', '0102900000', 'Galimuyod', 0),
  ('0102910000', '0102900000', 'Gregorio del Pilar', 0),
  ('0102911000', '0102900000', 'Lidlidda', 0),
  ('0102912000', '0102900000', 'Magsingal', 0),
  ('0102913000', '0102900000', 'Nagbukel', 0),
  ('0102914000', '0102900000', 'Narvacan', 0),
  ('0102915000', '0102900000', 'Quirino', 0),
  ('0102916000', '0102900000', 'Salcedo', 0),
  ('0102917000', '0102900000', 'San Emilio', 0),
  ('0102918000', '0102900000', 'San Esteban', 0),
  ('0102919000', '0102900000', 'San Ildefonso', 0),
  ('0102920000', '0102900000', 'San Juan', 0),
  ('0102921000', '0102900000', 'San Vicente', 0),
  ('0102922000', '0102900000', 'Santa', 0),
  ('0102923000', '0102900000', 'Santa Catalina', 0),
  ('0102924000', '0102900000', 'Santa Cruz', 0),
  ('0102925000', '0102900000', 'Santa Lucia', 0),
  ('0102926000', '0102900000', 'Santa Maria', 0),
  ('0102927000', '0102900000', 'Santiago', 0),
  ('0102928000', '0102900000', 'Santo Domingo', 0),
  ('0102929000', '0102900000', 'Sigay', 0),
  ('0102930000', '0102900000', 'Sinait', 0),
  ('0102931000', '0102900000', 'Sugpon', 0),
  ('0102932000', '0102900000', 'Suyo', 0),
  ('0102933000', '0102900000', 'Tagudin', 0),
  ('0102934000', '0102900000', 'City of Vigan', 1),
  ('0103301000', '0103300000', 'Agoo', 0),
  ('0103302000', '0103300000', 'Aringay', 0),
  ('0103303000', '0103300000', 'Bacnotan', 0),
  ('0103304000', '0103300000', 'Bagulin', 0),
  ('0103305000', '0103300000', 'Balaoan', 0),
  ('0103306000', '0103300000', 'Bangar', 0),
  ('0103307000', '0103300000', 'Bauang', 0),
  ('0103308000', '0103300000', 'Burgos', 0),
  ('0103309000', '0103300000', 'Caba', 0),
  ('0103310000', '0103300000', 'Luna', 0),
  ('0103311000', '0103300000', 'Naguilian', 0),
  ('0103312000', '0103300000', 'Pugo', 0),
  ('0103313000', '0103300000', 'Rosario', 0),
  ('0103314000', '0103300000', 'City of San Fernando', 1),
  ('0103315000', '0103300000', 'San Gabriel', 0),
  ('0103316000', '0103300000', 'San Juan', 0),
  ('0103317000', '0103300000', 'Santo Tomas', 0),
  ('0103318000', '0103300000', 'Santol', 0),
  ('0103319000', '0103300000', 'Sudipen', 0),
  ('0103320000', '0103300000', 'Tubao', 0),
  ('0105501000', '0105500000', 'Agno', 0),
  ('0105502000', '0105500000', 'Aguilar', 0),
  ('0105503000', '0105500000', 'City of Alaminos', 1),
  ('0105504000', '0105500000', 'Alcala', 0),
  ('0105505000', '0105500000', 'Anda', 0),
  ('0105506000', '0105500000', 'Asingan', 0),
  ('0105507000', '0105500000', 'Balungao', 0),
  ('0105508000', '0105500000', 'Bani', 0),
  ('0105509000', '0105500000', 'Basista', 0),
  ('0105510000', '0105500000', 'Bautista', 0),
  ('0105511000', '0105500000', 'Bayambang', 0),
  ('0105512000', '0105500000', 'Binalonan', 0),
  ('0105513000', '0105500000', 'Binmaley', 0),
  ('0105514000', '0105500000', 'Bolinao', 0),
  ('0105515000', '0105500000', 'Bugallon', 0),
  ('0105516000', '0105500000', 'Burgos', 0),
  ('0105517000', '0105500000', 'Calasiao', 0),
  ('0105518000', '0105500000', 'City of Dagupan', 1),
  ('0105519000', '0105500000', 'Dasol', 0),
  ('0105520000', '0105500000', 'Infanta', 0),
  ('0105521000', '0105500000', 'Labrador', 0),
  ('0105522000', '0105500000', 'Lingayen', 0),
  ('0105523000', '0105500000', 'Mabini', 0),
  ('0105524000', '0105500000', 'Malasiqui', 0),
  ('0105525000', '0105500000', 'Manaoag', 0),
  ('0105526000', '0105500000', 'Mangaldan', 0),
  ('0105527000', '0105500000', 'Mangatarem', 0),
  ('0105528000', '0105500000', 'Mapandan', 0),
  ('0105529000', '0105500000', 'Natividad', 0),
  ('0105530000', '0105500000', 'Pozorrubio', 0),
  ('0105531000', '0105500000', 'Rosales', 0),
  ('0105532000', '0105500000', 'City of San Carlos', 1),
  ('0105533000', '0105500000', 'San Fabian', 0),
  ('0105534000', '0105500000', 'San Jacinto', 0),
  ('0105535000', '0105500000', 'San Manuel', 0),
  ('0105536000', '0105500000', 'San Nicolas', 0),
  ('0105537000', '0105500000', 'San Quintin', 0),
  ('0105538000', '0105500000', 'Santa Barbara', 0),
  ('0105539000', '0105500000', 'Santa Maria', 0),
  ('0105540000', '0105500000', 'Santo Tomas', 0),
  ('0105541000', '0105500000', 'Sison', 0),
  ('0105542000', '0105500000', 'Sual', 0),
  ('0105543000', '0105500000', 'Tayug', 0),
  ('0105544000', '0105500000', 'Umingan', 0),
  ('0105545000', '0105500000', 'Urbiztondo', 0),
  ('0105546000', '0105500000', 'City of Urdaneta', 1),
  ('0105547000', '0105500000', 'Villasis', 0),
  ('0105548000', '0105500000', 'Laoac', 0),
  ('0200901000', '0200900000', 'Basco', 0),
  ('0200902000', '0200900000', 'Itbayat', 0),
  ('0200903000', '0200900000', 'Ivana', 0),
  ('0200904000', '0200900000', 'Mahatao', 0),
  ('0200905000', '0200900000', 'Sabtang', 0),
  ('0200906000', '0200900000', 'Uyugan', 0),
  ('0201501000', '0201500000', 'Abulug', 0),
  ('0201502000', '0201500000', 'Alcala', 0),
  ('0201503000', '0201500000', 'Allacapan', 0),
  ('0201504000', '0201500000', 'Amulung', 0),
  ('0201505000', '0201500000', 'Aparri', 0),
  ('0201506000', '0201500000', 'Baggao', 0),
  ('0201507000', '0201500000', 'Ballesteros', 0),
  ('0201508000', '0201500000', 'Buguey', 0),
  ('0201509000', '0201500000', 'Calayan', 0),
  ('0201510000', '0201500000', 'Camalaniugan', 0),
  ('0201511000', '0201500000', 'Claveria', 0),
  ('0201512000', '0201500000', 'Enrile', 0),
  ('0201513000', '0201500000', 'Gattaran', 0),
  ('0201514000', '0201500000', 'Gonzaga', 0),
  ('0201515000', '0201500000', 'Iguig', 0),
  ('0201516000', '0201500000', 'Lal-Lo', 0),
  ('0201517000', '0201500000', 'Lasam', 0),
  ('0201518000', '0201500000', 'Pamplona', 0),
  ('0201519000', '0201500000', 'Peñablanca', 0),
  ('0201520000', '0201500000', 'Piat', 0),
  ('0201521000', '0201500000', 'Rizal', 0),
  ('0201522000', '0201500000', 'Sanchez Mira', 0),
  ('0201523000', '0201500000', 'Santa Ana', 0),
  ('0201524000', '0201500000', 'Santa Praxedes', 0),
  ('0201525000', '0201500000', 'Santa Teresita', 0),
  ('0201526000', '0201500000', 'Santo Niño', 0),
  ('0201527000', '0201500000', 'Solana', 0),
  ('0201528000', '0201500000', 'Tuao', 0),
  ('0201529000', '0201500000', 'Tuguegarao City', 1),
  ('0203101000', '0203100000', 'Alicia', 0),
  ('0203102000', '0203100000', 'Angadanan', 0),
  ('0203103000', '0203100000', 'Aurora', 0),
  ('0203104000', '0203100000', 'Benito Soliven', 0),
  ('0203105000', '0203100000', 'Burgos', 0),
  ('0203106000', '0203100000', 'Cabagan', 0),
  ('0203107000', '0203100000', 'Cabatuan', 0),
  ('0203108000', '0203100000', 'City of Cauayan', 1),
  ('0203109000', '0203100000', 'Cordon', 0),
  ('0203110000', '0203100000', 'Dinapigue', 0),
  ('0203111000', '0203100000', 'Divilacan', 0),
  ('0203112000', '0203100000', 'Echague', 0),
  ('0203113000', '0203100000', 'Gamu', 0),
  ('0203114000', '0203100000', 'City of Ilagan', 1),
  ('0203115000', '0203100000', 'Jones', 0),
  ('0203116000', '0203100000', 'Luna', 0),
  ('0203117000', '0203100000', 'Maconacon', 0),
  ('0203118000', '0203100000', 'Delfin Albano', 0),
  ('0203119000', '0203100000', 'Mallig', 0),
  ('0203120000', '0203100000', 'Naguilian', 0),
  ('0203121000', '0203100000', 'Palanan', 0),
  ('0203122000', '0203100000', 'Quezon', 0),
  ('0203123000', '0203100000', 'Quirino', 0),
  ('0203124000', '0203100000', 'Ramon', 0),
  ('0203125000', '0203100000', 'Reina Mercedes', 0),
  ('0203126000', '0203100000', 'Roxas', 0),
  ('0203127000', '0203100000', 'San Agustin', 0),
  ('0203128000', '0203100000', 'San Guillermo', 0),
  ('0203129000', '0203100000', 'San Isidro', 0),
  ('0203130000', '0203100000', 'San Manuel', 0),
  ('0203131000', '0203100000', 'San Mariano', 0),
  ('0203132000', '0203100000', 'San Mateo', 0),
  ('0203133000', '0203100000', 'San Pablo', 0),
  ('0203134000', '0203100000', 'Santa Maria', 0),
  ('0203135000', '0203100000', 'City of Santiago', 1),
  ('0203136000', '0203100000', 'Santo Tomas', 0),
  ('0203137000', '0203100000', 'Tumauini', 0),
  ('0205001000', '0205000000', 'Ambaguio', 0),
  ('0205002000', '0205000000', 'Aritao', 0),
  ('0205003000', '0205000000', 'Bagabag', 0),
  ('0205004000', '0205000000', 'Bambang', 0),
  ('0205005000', '0205000000', 'Bayombong', 0),
  ('0205006000', '0205000000', 'Diadi', 0),
  ('0205007000', '0205000000', 'Dupax del Norte', 0),
  ('0205008000', '0205000000', 'Dupax del Sur', 0),
  ('0205009000', '0205000000', 'Kasibu', 0),
  ('0205010000', '0205000000', 'Kayapa', 0),
  ('0205011000', '0205000000', 'Quezon', 0),
  ('0205012000', '0205000000', 'Santa Fe', 0),
  ('0205013000', '0205000000', 'Solano', 0),
  ('0205014000', '0205000000', 'Villaverde', 0),
  ('0205015000', '0205000000', 'Alfonso Castaneda', 0),
  ('0205701000', '0205700000', 'Aglipay', 0),
  ('0205702000', '0205700000', 'Cabarroguis', 0),
  ('0205703000', '0205700000', 'Diffun', 0),
  ('0205704000', '0205700000', 'Maddela', 0),
  ('0205705000', '0205700000', 'Saguday', 0),
  ('0205706000', '0205700000', 'Nagtipunan', 0),
  ('0300801000', '0300800000', 'Abucay', 0),
  ('0300802000', '0300800000', 'Bagac', 0),
  ('0300803000', '0300800000', 'City of Balanga', 1),
  ('0300804000', '0300800000', 'Dinalupihan', 0),
  ('0300805000', '0300800000', 'Hermosa', 0),
  ('0300806000', '0300800000', 'Limay', 0),
  ('0300807000', '0300800000', 'Mariveles', 0),
  ('0300808000', '0300800000', 'Morong', 0),
  ('0300809000', '0300800000', 'Orani', 0),
  ('0300810000', '0300800000', 'Orion', 0),
  ('0300811000', '0300800000', 'Pilar', 0),
  ('0300812000', '0300800000', 'Samal', 0),
  ('0301401000', '0301400000', 'Angat', 0),
  ('0301402000', '0301400000', 'Balagtas', 0),
  ('0301403000', '0301400000', 'City of Baliwag', 1),
  ('0301404000', '0301400000', 'Bocaue', 0),
  ('0301405000', '0301400000', 'Bulacan', 0),
  ('0301406000', '0301400000', 'Bustos', 0),
  ('0301407000', '0301400000', 'Calumpit', 0),
  ('0301408000', '0301400000', 'Guiguinto', 0),
  ('0301409000', '0301400000', 'Hagonoy', 0),
  ('0301410000', '0301400000', 'City of Malolos', 1),
  ('0301411000', '0301400000', 'Marilao', 0),
  ('0301412000', '0301400000', 'City of Meycauayan', 1),
  ('0301413000', '0301400000', 'Norzagaray', 0),
  ('0301414000', '0301400000', 'Obando', 0),
  ('0301415000', '0301400000', 'Pandi', 0),
  ('0301416000', '0301400000', 'Paombong', 0),
  ('0301417000', '0301400000', 'Plaridel', 0),
  ('0301418000', '0301400000', 'Pulilan', 0),
  ('0301419000', '0301400000', 'San Ildefonso', 0),
  ('0301420000', '0301400000', 'City of San Jose Del Monte', 1);

INSERT IGNORE INTO ph_cities (city_code, area_code, city_name, is_city) VALUES
  ('0301421000', '0301400000', 'San Miguel', 0),
  ('0301422000', '0301400000', 'San Rafael', 0),
  ('0301423000', '0301400000', 'Santa Maria', 0),
  ('0301424000', '0301400000', 'Doña Remedios Trinidad', 0),
  ('0304901000', '0304900000', 'Aliaga', 0),
  ('0304902000', '0304900000', 'Bongabon', 0),
  ('0304903000', '0304900000', 'City of Cabanatuan', 1),
  ('0304904000', '0304900000', 'Cabiao', 0),
  ('0304905000', '0304900000', 'Carranglan', 0),
  ('0304906000', '0304900000', 'Cuyapo', 0),
  ('0304907000', '0304900000', 'Gabaldon', 0),
  ('0304908000', '0304900000', 'City of Gapan', 1),
  ('0304909000', '0304900000', 'General Mamerto Natividad', 0),
  ('0304910000', '0304900000', 'General Tinio', 0),
  ('0304911000', '0304900000', 'Guimba', 0),
  ('0304912000', '0304900000', 'Jaen', 0),
  ('0304913000', '0304900000', 'Laur', 0),
  ('0304914000', '0304900000', 'Licab', 0),
  ('0304915000', '0304900000', 'Llanera', 0),
  ('0304916000', '0304900000', 'Lupao', 0),
  ('0304917000', '0304900000', 'Science City of Muñoz', 1),
  ('0304918000', '0304900000', 'Nampicuan', 0),
  ('0304919000', '0304900000', 'City of Palayan', 1),
  ('0304920000', '0304900000', 'Pantabangan', 0),
  ('0304921000', '0304900000', 'Peñaranda', 0),
  ('0304922000', '0304900000', 'Quezon', 0),
  ('0304923000', '0304900000', 'Rizal', 0),
  ('0304924000', '0304900000', 'San Antonio', 0),
  ('0304925000', '0304900000', 'San Isidro', 0),
  ('0304926000', '0304900000', 'San Jose City', 1),
  ('0304927000', '0304900000', 'San Leonardo', 0),
  ('0304928000', '0304900000', 'Santa Rosa', 0),
  ('0304929000', '0304900000', 'Santo Domingo', 0),
  ('0304930000', '0304900000', 'Talavera', 0),
  ('0304931000', '0304900000', 'Talugtug', 0),
  ('0304932000', '0304900000', 'Zaragoza', 0),
  ('0305402000', '0305400000', 'Apalit', 0),
  ('0305403000', '0305400000', 'Arayat', 0),
  ('0305404000', '0305400000', 'Bacolor', 0),
  ('0305405000', '0305400000', 'Candaba', 0),
  ('0305406000', '0305400000', 'Floridablanca', 0),
  ('0305407000', '0305400000', 'Guagua', 0),
  ('0305408000', '0305400000', 'Lubao', 0),
  ('0305409000', '0305400000', 'Mabalacat City', 1),
  ('0305410000', '0305400000', 'Macabebe', 0),
  ('0305411000', '0305400000', 'Magalang', 0),
  ('0305412000', '0305400000', 'Masantol', 0),
  ('0305413000', '0305400000', 'Mexico', 0),
  ('0305414000', '0305400000', 'Minalin', 0),
  ('0305415000', '0305400000', 'Porac', 0),
  ('0305416000', '0305400000', 'City of San Fernando', 1),
  ('0305417000', '0305400000', 'San Luis', 0),
  ('0305418000', '0305400000', 'San Simon', 0),
  ('0305419000', '0305400000', 'Santa Ana', 0),
  ('0305420000', '0305400000', 'Santa Rita', 0),
  ('0305421000', '0305400000', 'Sto. Tomas', 0),
  ('0305422000', '0305400000', 'Sasmuan', 0),
  ('0306901000', '0306900000', 'Anao', 0),
  ('0306902000', '0306900000', 'Bamban', 0),
  ('0306903000', '0306900000', 'Camiling', 0),
  ('0306904000', '0306900000', 'Capas', 0),
  ('0306905000', '0306900000', 'Concepcion', 0),
  ('0306906000', '0306900000', 'Gerona', 0),
  ('0306907000', '0306900000', 'La Paz', 0),
  ('0306908000', '0306900000', 'Mayantoc', 0),
  ('0306909000', '0306900000', 'Moncada', 0),
  ('0306910000', '0306900000', 'Paniqui', 0),
  ('0306911000', '0306900000', 'Pura', 0),
  ('0306912000', '0306900000', 'Ramos', 0),
  ('0306913000', '0306900000', 'San Clemente', 0),
  ('0306914000', '0306900000', 'San Manuel', 0),
  ('0306915000', '0306900000', 'Santa Ignacia', 0),
  ('0306916000', '0306900000', 'City of Tarlac', 1),
  ('0306917000', '0306900000', 'Victoria', 0),
  ('0306918000', '0306900000', 'San Jose', 0),
  ('0307101000', '0307100000', 'Botolan', 0),
  ('0307102000', '0307100000', 'Cabangan', 0),
  ('0307103000', '0307100000', 'Candelaria', 0),
  ('0307104000', '0307100000', 'Castillejos', 0),
  ('0307105000', '0307100000', 'Iba', 0),
  ('0307106000', '0307100000', 'Masinloc', 0),
  ('0307108000', '0307100000', 'Palauig', 0),
  ('0307109000', '0307100000', 'San Antonio', 0),
  ('0307110000', '0307100000', 'San Felipe', 0),
  ('0307111000', '0307100000', 'San Marcelino', 0),
  ('0307112000', '0307100000', 'San Narciso', 0),
  ('0307113000', '0307100000', 'Santa Cruz', 0),
  ('0307114000', '0307100000', 'Subic', 0),
  ('0307701000', '0307700000', 'Baler', 0),
  ('0307702000', '0307700000', 'Casiguran', 0),
  ('0307703000', '0307700000', 'Dilasag', 0),
  ('0307704000', '0307700000', 'Dinalungan', 0),
  ('0307705000', '0307700000', 'Dingalan', 0),
  ('0307706000', '0307700000', 'Dipaculao', 0),
  ('0307707000', '0307700000', 'Maria Aurora', 0),
  ('0307708000', '0307700000', 'San Luis', 0),
  ('0330100000', '0305400000', 'City of Angeles', 1),
  ('0331400000', '0307100000', 'City of Olongapo', 1),
  ('0401001000', '0401000000', 'Agoncillo', 0),
  ('0401002000', '0401000000', 'Alitagtag', 0),
  ('0401003000', '0401000000', 'Balayan', 0),
  ('0401004000', '0401000000', 'Balete', 0),
  ('0401005000', '0401000000', 'Batangas City', 1),
  ('0401006000', '0401000000', 'Bauan', 0),
  ('0401007000', '0401000000', 'City of Calaca', 1),
  ('0401008000', '0401000000', 'Calatagan', 0),
  ('0401009000', '0401000000', 'Cuenca', 0),
  ('0401010000', '0401000000', 'Ibaan', 0),
  ('0401011000', '0401000000', 'Laurel', 0),
  ('0401012000', '0401000000', 'Lemery', 0),
  ('0401013000', '0401000000', 'Lian', 0),
  ('0401014000', '0401000000', 'City of Lipa', 1),
  ('0401015000', '0401000000', 'Lobo', 0),
  ('0401016000', '0401000000', 'Mabini', 0),
  ('0401017000', '0401000000', 'Malvar', 0),
  ('0401018000', '0401000000', 'Mataasnakahoy', 0),
  ('0401019000', '0401000000', 'Nasugbu', 0),
  ('0401020000', '0401000000', 'Padre Garcia', 0),
  ('0401021000', '0401000000', 'Rosario', 0),
  ('0401022000', '0401000000', 'San Jose', 0),
  ('0401023000', '0401000000', 'San Juan', 0),
  ('0401024000', '0401000000', 'San Luis', 0),
  ('0401025000', '0401000000', 'San Nicolas', 0),
  ('0401026000', '0401000000', 'San Pascual', 0),
  ('0401027000', '0401000000', 'Santa Teresita', 0),
  ('0401028000', '0401000000', 'City of Sto. Tomas', 1),
  ('0401029000', '0401000000', 'Taal', 0),
  ('0401030000', '0401000000', 'Talisay', 0),
  ('0401031000', '0401000000', 'City of Tanauan', 1),
  ('0401032000', '0401000000', 'Taysan', 0),
  ('0401033000', '0401000000', 'Tingloy', 0),
  ('0401034000', '0401000000', 'Tuy', 0),
  ('0402101000', '0402100000', 'Alfonso', 0),
  ('0402102000', '0402100000', 'Amadeo', 0),
  ('0402103000', '0402100000', 'City of Bacoor', 1),
  ('0402104000', '0402100000', 'City of Carmona', 1),
  ('0402105000', '0402100000', 'City of Cavite', 1),
  ('0402106000', '0402100000', 'City of Dasmariñas', 1),
  ('0402107000', '0402100000', 'General Emilio Aguinaldo', 0),
  ('0402108000', '0402100000', 'City of General Trias', 1),
  ('0402109000', '0402100000', 'City of Imus', 1),
  ('0402110000', '0402100000', 'Indang', 0),
  ('0402111000', '0402100000', 'Kawit', 0),
  ('0402112000', '0402100000', 'Magallanes', 0),
  ('0402113000', '0402100000', 'Maragondon', 0),
  ('0402114000', '0402100000', 'Mendez', 0),
  ('0402115000', '0402100000', 'Naic', 0),
  ('0402116000', '0402100000', 'Noveleta', 0),
  ('0402117000', '0402100000', 'Rosario', 0),
  ('0402118000', '0402100000', 'Silang', 0),
  ('0402119000', '0402100000', 'City of Tagaytay', 1),
  ('0402120000', '0402100000', 'Tanza', 0),
  ('0402121000', '0402100000', 'Ternate', 0),
  ('0402122000', '0402100000', 'City of Trece Martires', 1),
  ('0402123000', '0402100000', 'Gen. Mariano Alvarez', 0),
  ('0403401000', '0403400000', 'Alaminos', 0),
  ('0403402000', '0403400000', 'Bay', 0),
  ('0403403000', '0403400000', 'City of Biñan', 1),
  ('0403404000', '0403400000', 'City of Cabuyao', 1),
  ('0403405000', '0403400000', 'City of Calamba', 1),
  ('0403406000', '0403400000', 'Calauan', 0),
  ('0403407000', '0403400000', 'Cavinti', 0),
  ('0403408000', '0403400000', 'Famy', 0),
  ('0403409000', '0403400000', 'Kalayaan', 0),
  ('0403410000', '0403400000', 'Liliw', 0),
  ('0403411000', '0403400000', 'Los Baños', 0),
  ('0403412000', '0403400000', 'Luisiana', 0),
  ('0403413000', '0403400000', 'Lumban', 0),
  ('0403414000', '0403400000', 'Mabitac', 0),
  ('0403415000', '0403400000', 'Magdalena', 0),
  ('0403416000', '0403400000', 'Majayjay', 0),
  ('0403417000', '0403400000', 'Nagcarlan', 0),
  ('0403418000', '0403400000', 'Paete', 0),
  ('0403419000', '0403400000', 'Pagsanjan', 0),
  ('0403420000', '0403400000', 'Pakil', 0),
  ('0403421000', '0403400000', 'Pangil', 0),
  ('0403422000', '0403400000', 'Pila', 0),
  ('0403423000', '0403400000', 'Rizal', 0),
  ('0403424000', '0403400000', 'City of San Pablo', 1),
  ('0403425000', '0403400000', 'City of San Pedro', 1),
  ('0403426000', '0403400000', 'Santa Cruz', 0),
  ('0403427000', '0403400000', 'Santa Maria', 0),
  ('0403428000', '0403400000', 'City of Santa Rosa', 1),
  ('0403429000', '0403400000', 'Siniloan', 0),
  ('0403430000', '0403400000', 'Victoria', 0),
  ('0405601000', '0405600000', 'Agdangan', 0),
  ('0405602000', '0405600000', 'Alabat', 0),
  ('0405603000', '0405600000', 'Atimonan', 0),
  ('0405605000', '0405600000', 'Buenavista', 0),
  ('0405606000', '0405600000', 'Burdeos', 0),
  ('0405607000', '0405600000', 'Calauag', 0),
  ('0405608000', '0405600000', 'Candelaria', 0),
  ('0405610000', '0405600000', 'Catanauan', 0),
  ('0405615000', '0405600000', 'Dolores', 0),
  ('0405616000', '0405600000', 'General Luna', 0),
  ('0405617000', '0405600000', 'General Nakar', 0),
  ('0405618000', '0405600000', 'Guinayangan', 0),
  ('0405619000', '0405600000', 'Gumaca', 0),
  ('0405620000', '0405600000', 'Infanta', 0),
  ('0405621000', '0405600000', 'Jomalig', 0),
  ('0405622000', '0405600000', 'Lopez', 0),
  ('0405623000', '0405600000', 'Lucban', 0),
  ('0405625000', '0405600000', 'Macalelon', 0),
  ('0405627000', '0405600000', 'Mauban', 0),
  ('0405628000', '0405600000', 'Mulanay', 0),
  ('0405629000', '0405600000', 'Padre Burgos', 0),
  ('0405630000', '0405600000', 'Pagbilao', 0),
  ('0405631000', '0405600000', 'Panukulan', 0),
  ('0405632000', '0405600000', 'Patnanungan', 0),
  ('0405633000', '0405600000', 'Perez', 0),
  ('0405634000', '0405600000', 'Pitogo', 0),
  ('0405635000', '0405600000', 'Plaridel', 0),
  ('0405636000', '0405600000', 'Polillo', 0),
  ('0405637000', '0405600000', 'Quezon', 0),
  ('0405638000', '0405600000', 'Real', 0),
  ('0405639000', '0405600000', 'Sampaloc', 0),
  ('0405640000', '0405600000', 'San Andres', 0),
  ('0405641000', '0405600000', 'San Antonio', 0),
  ('0405642000', '0405600000', 'San Francisco', 0),
  ('0405644000', '0405600000', 'San Narciso', 0),
  ('0405645000', '0405600000', 'Sariaya', 0),
  ('0405646000', '0405600000', 'Tagkawayan', 0),
  ('0405647000', '0405600000', 'City of Tayabas', 1),
  ('0405648000', '0405600000', 'Tiaong', 0),
  ('0405649000', '0405600000', 'Unisan', 0),
  ('0405801000', '0405800000', 'Angono', 0),
  ('0405802000', '0405800000', 'City of Antipolo', 1),
  ('0405803000', '0405800000', 'Baras', 0),
  ('0405804000', '0405800000', 'Binangonan', 0),
  ('0405805000', '0405800000', 'Cainta', 0),
  ('0405806000', '0405800000', 'Cardona', 0),
  ('0405807000', '0405800000', 'Jala-Jala', 0),
  ('0405808000', '0405800000', 'Rodriguez', 0),
  ('0405809000', '0405800000', 'Morong', 0),
  ('0405810000', '0405800000', 'Pililla', 0),
  ('0405811000', '0405800000', 'San Mateo', 0),
  ('0405812000', '0405800000', 'Tanay', 0),
  ('0405813000', '0405800000', 'Taytay', 0),
  ('0405814000', '0405800000', 'Teresa', 0),
  ('0431200000', '0405600000', 'City of Lucena', 1),
  ('0500501000', '0500500000', 'Bacacay', 0),
  ('0500502000', '0500500000', 'Camalig', 0),
  ('0500503000', '0500500000', 'Daraga', 0),
  ('0500504000', '0500500000', 'Guinobatan', 0),
  ('0500505000', '0500500000', 'Jovellar', 0),
  ('0500506000', '0500500000', 'City of Legazpi', 1),
  ('0500507000', '0500500000', 'Libon', 0),
  ('0500508000', '0500500000', 'City of Ligao', 1),
  ('0500509000', '0500500000', 'Malilipot', 0),
  ('0500510000', '0500500000', 'Malinao', 0);

INSERT IGNORE INTO ph_cities (city_code, area_code, city_name, is_city) VALUES
  ('0500511000', '0500500000', 'Manito', 0),
  ('0500512000', '0500500000', 'Oas', 0),
  ('0500513000', '0500500000', 'Pio Duran', 0),
  ('0500514000', '0500500000', 'Polangui', 0),
  ('0500515000', '0500500000', 'Rapu-Rapu', 0),
  ('0500516000', '0500500000', 'Santo Domingo', 0),
  ('0500517000', '0500500000', 'City of Tabaco', 1),
  ('0500518000', '0500500000', 'Tiwi', 0),
  ('0501601000', '0501600000', 'Basud', 0),
  ('0501602000', '0501600000', 'Capalonga', 0),
  ('0501603000', '0501600000', 'Daet', 0),
  ('0501604000', '0501600000', 'San Lorenzo Ruiz', 0),
  ('0501605000', '0501600000', 'Jose Panganiban', 0),
  ('0501606000', '0501600000', 'Labo', 0),
  ('0501607000', '0501600000', 'Mercedes', 0),
  ('0501608000', '0501600000', 'Paracale', 0),
  ('0501609000', '0501600000', 'San Vicente', 0),
  ('0501610000', '0501600000', 'Santa Elena', 0),
  ('0501611000', '0501600000', 'Talisay', 0),
  ('0501612000', '0501600000', 'Vinzons', 0),
  ('0501701000', '0501700000', 'Baao', 0),
  ('0501702000', '0501700000', 'Balatan', 0),
  ('0501703000', '0501700000', 'Bato', 0),
  ('0501704000', '0501700000', 'Bombon', 0),
  ('0501705000', '0501700000', 'Buhi', 0),
  ('0501706000', '0501700000', 'Bula', 0),
  ('0501707000', '0501700000', 'Cabusao', 0),
  ('0501708000', '0501700000', 'Calabanga', 0),
  ('0501709000', '0501700000', 'Camaligan', 0),
  ('0501710000', '0501700000', 'Canaman', 0),
  ('0501711000', '0501700000', 'Caramoan', 0),
  ('0501712000', '0501700000', 'Del Gallego', 0),
  ('0501713000', '0501700000', 'Gainza', 0),
  ('0501714000', '0501700000', 'Garchitorena', 0),
  ('0501715000', '0501700000', 'Goa', 0),
  ('0501716000', '0501700000', 'City of Iriga', 1),
  ('0501717000', '0501700000', 'Lagonoy', 0),
  ('0501718000', '0501700000', 'Libmanan', 0),
  ('0501719000', '0501700000', 'Lupi', 0),
  ('0501720000', '0501700000', 'Magarao', 0),
  ('0501721000', '0501700000', 'Milaor', 0),
  ('0501722000', '0501700000', 'Minalabac', 0),
  ('0501723000', '0501700000', 'Nabua', 0),
  ('0501724000', '0501700000', 'City of Naga', 1),
  ('0501725000', '0501700000', 'Ocampo', 0),
  ('0501726000', '0501700000', 'Pamplona', 0),
  ('0501727000', '0501700000', 'Pasacao', 0),
  ('0501728000', '0501700000', 'Pili', 0),
  ('0501729000', '0501700000', 'Presentacion', 0),
  ('0501730000', '0501700000', 'Ragay', 0),
  ('0501731000', '0501700000', 'Sagñay', 0),
  ('0501732000', '0501700000', 'San Fernando', 0),
  ('0501733000', '0501700000', 'San Jose', 0),
  ('0501734000', '0501700000', 'Sipocot', 0),
  ('0501735000', '0501700000', 'Siruma', 0),
  ('0501736000', '0501700000', 'Tigaon', 0),
  ('0501737000', '0501700000', 'Tinambac', 0),
  ('0502001000', '0502000000', 'Bagamanoc', 0),
  ('0502002000', '0502000000', 'Baras', 0),
  ('0502003000', '0502000000', 'Bato', 0),
  ('0502004000', '0502000000', 'Caramoran', 0),
  ('0502005000', '0502000000', 'Gigmoto', 0),
  ('0502006000', '0502000000', 'Pandan', 0),
  ('0502007000', '0502000000', 'Panganiban', 0),
  ('0502008000', '0502000000', 'San Andres', 0),
  ('0502009000', '0502000000', 'San Miguel', 0),
  ('0502010000', '0502000000', 'Viga', 0),
  ('0502011000', '0502000000', 'Virac', 0),
  ('0504101000', '0504100000', 'Aroroy', 0),
  ('0504102000', '0504100000', 'Baleno', 0),
  ('0504103000', '0504100000', 'Balud', 0),
  ('0504104000', '0504100000', 'Batuan', 0),
  ('0504105000', '0504100000', 'Cataingan', 0),
  ('0504106000', '0504100000', 'Cawayan', 0),
  ('0504107000', '0504100000', 'Claveria', 0),
  ('0504108000', '0504100000', 'Dimasalang', 0),
  ('0504109000', '0504100000', 'Esperanza', 0),
  ('0504110000', '0504100000', 'Mandaon', 0),
  ('0504111000', '0504100000', 'City of Masbate', 1),
  ('0504112000', '0504100000', 'Milagros', 0),
  ('0504113000', '0504100000', 'Mobo', 0),
  ('0504114000', '0504100000', 'Monreal', 0),
  ('0504115000', '0504100000', 'Palanas', 0),
  ('0504116000', '0504100000', 'Pio V. Corpus', 0),
  ('0504117000', '0504100000', 'Placer', 0),
  ('0504118000', '0504100000', 'San Fernando', 0),
  ('0504119000', '0504100000', 'San Jacinto', 0),
  ('0504120000', '0504100000', 'San Pascual', 0),
  ('0504121000', '0504100000', 'Uson', 0),
  ('0506202000', '0506200000', 'Barcelona', 0),
  ('0506203000', '0506200000', 'Bulan', 0),
  ('0506204000', '0506200000', 'Bulusan', 0),
  ('0506205000', '0506200000', 'Casiguran', 0),
  ('0506206000', '0506200000', 'Castilla', 0),
  ('0506207000', '0506200000', 'Donsol', 0),
  ('0506208000', '0506200000', 'Gubat', 0),
  ('0506209000', '0506200000', 'Irosin', 0),
  ('0506210000', '0506200000', 'Juban', 0),
  ('0506211000', '0506200000', 'Magallanes', 0),
  ('0506212000', '0506200000', 'Matnog', 0),
  ('0506213000', '0506200000', 'Pilar', 0),
  ('0506214000', '0506200000', 'Prieto Diaz', 0),
  ('0506215000', '0506200000', 'Santa Magdalena', 0),
  ('0506216000', '0506200000', 'City of Sorsogon', 1),
  ('0600401000', '0600400000', 'Altavas', 0),
  ('0600402000', '0600400000', 'Balete', 0),
  ('0600403000', '0600400000', 'Banga', 0),
  ('0600404000', '0600400000', 'Batan', 0),
  ('0600405000', '0600400000', 'Buruanga', 0),
  ('0600406000', '0600400000', 'Ibajay', 0),
  ('0600407000', '0600400000', 'Kalibo', 0),
  ('0600408000', '0600400000', 'Lezo', 0),
  ('0600409000', '0600400000', 'Libacao', 0),
  ('0600410000', '0600400000', 'Madalag', 0),
  ('0600411000', '0600400000', 'Makato', 0),
  ('0600412000', '0600400000', 'Malay', 0),
  ('0600413000', '0600400000', 'Malinao', 0),
  ('0600414000', '0600400000', 'Nabas', 0),
  ('0600415000', '0600400000', 'New Washington', 0),
  ('0600416000', '0600400000', 'Numancia', 0),
  ('0600417000', '0600400000', 'Tangalan', 0),
  ('0600601000', '0600600000', 'Anini-Y', 0),
  ('0600602000', '0600600000', 'Barbaza', 0),
  ('0600603000', '0600600000', 'Belison', 0),
  ('0600604000', '0600600000', 'Bugasong', 0),
  ('0600605000', '0600600000', 'Caluya', 0),
  ('0600606000', '0600600000', 'Culasi', 0),
  ('0600607000', '0600600000', 'Tobias Fornier', 0),
  ('0600608000', '0600600000', 'Hamtic', 0),
  ('0600609000', '0600600000', 'Laua-An', 0),
  ('0600610000', '0600600000', 'Libertad', 0),
  ('0600611000', '0600600000', 'Pandan', 0),
  ('0600612000', '0600600000', 'Patnongon', 0),
  ('0600613000', '0600600000', 'San Jose', 0),
  ('0600614000', '0600600000', 'San Remigio', 0),
  ('0600615000', '0600600000', 'Sebaste', 0),
  ('0600616000', '0600600000', 'Sibalom', 0),
  ('0600617000', '0600600000', 'Tibiao', 0),
  ('0600618000', '0600600000', 'Valderrama', 0),
  ('0601901000', '0601900000', 'Cuartero', 0),
  ('0601902000', '0601900000', 'Dao', 0),
  ('0601903000', '0601900000', 'Dumalag', 0),
  ('0601904000', '0601900000', 'Dumarao', 0),
  ('0601905000', '0601900000', 'Ivisan', 0),
  ('0601906000', '0601900000', 'Jamindan', 0),
  ('0601907000', '0601900000', 'Ma-Ayon', 0),
  ('0601908000', '0601900000', 'Mambusao', 0),
  ('0601909000', '0601900000', 'Panay', 0),
  ('0601910000', '0601900000', 'Panitan', 0),
  ('0601911000', '0601900000', 'Pilar', 0),
  ('0601912000', '0601900000', 'Pontevedra', 0),
  ('0601913000', '0601900000', 'President Roxas', 0),
  ('0601914000', '0601900000', 'City of Roxas', 1),
  ('0601915000', '0601900000', 'Sapi-An', 0),
  ('0601916000', '0601900000', 'Sigma', 0),
  ('0601917000', '0601900000', 'Tapaz', 0),
  ('0603001000', '0603000000', 'Ajuy', 0),
  ('0603002000', '0603000000', 'Alimodian', 0),
  ('0603003000', '0603000000', 'Anilao', 0),
  ('0603004000', '0603000000', 'Badiangan', 0),
  ('0603005000', '0603000000', 'Balasan', 0),
  ('0603006000', '0603000000', 'Banate', 0),
  ('0603007000', '0603000000', 'Barotac Nuevo', 0),
  ('0603008000', '0603000000', 'Barotac Viejo', 0),
  ('0603009000', '0603000000', 'Batad', 0),
  ('0603010000', '0603000000', 'Bingawan', 0),
  ('0603012000', '0603000000', 'Cabatuan', 0),
  ('0603013000', '0603000000', 'Calinog', 0),
  ('0603014000', '0603000000', 'Carles', 0),
  ('0603015000', '0603000000', 'Concepcion', 0),
  ('0603016000', '0603000000', 'Dingle', 0),
  ('0603017000', '0603000000', 'Dueñas', 0),
  ('0603018000', '0603000000', 'Dumangas', 0),
  ('0603019000', '0603000000', 'Estancia', 0),
  ('0603020000', '0603000000', 'Guimbal', 0),
  ('0603021000', '0603000000', 'Igbaras', 0),
  ('0603023000', '0603000000', 'Janiuay', 0),
  ('0603025000', '0603000000', 'Lambunao', 0),
  ('0603026000', '0603000000', 'Leganes', 0),
  ('0603027000', '0603000000', 'Lemery', 0),
  ('0603028000', '0603000000', 'Leon', 0),
  ('0603029000', '0603000000', 'Maasin', 0),
  ('0603030000', '0603000000', 'Miagao', 0),
  ('0603031000', '0603000000', 'Mina', 0),
  ('0603032000', '0603000000', 'New Lucena', 0),
  ('0603034000', '0603000000', 'Oton', 0),
  ('0603035000', '0603000000', 'City of Passi', 1),
  ('0603036000', '0603000000', 'Pavia', 0),
  ('0603037000', '0603000000', 'Pototan', 0),
  ('0603038000', '0603000000', 'San Dionisio', 0),
  ('0603039000', '0603000000', 'San Enrique', 0),
  ('0603040000', '0603000000', 'San Joaquin', 0),
  ('0603041000', '0603000000', 'San Miguel', 0),
  ('0603042000', '0603000000', 'San Rafael', 0),
  ('0603043000', '0603000000', 'Santa Barbara', 0),
  ('0603044000', '0603000000', 'Sara', 0),
  ('0603045000', '0603000000', 'Tigbauan', 0),
  ('0603046000', '0603000000', 'Tubungan', 0),
  ('0603047000', '0603000000', 'Zarraga', 0),
  ('0607901000', '0607900000', 'Buenavista', 0),
  ('0607902000', '0607900000', 'Jordan', 0),
  ('0607903000', '0607900000', 'Nueva Valencia', 0),
  ('0607904000', '0607900000', 'San Lorenzo', 0),
  ('0607905000', '0607900000', 'Sibunag', 0),
  ('0631000000', '0603000000', 'City of Iloilo', 1),
  ('0701201000', '0701200000', 'Alburquerque', 0),
  ('0701202000', '0701200000', 'Alicia', 0),
  ('0701203000', '0701200000', 'Anda', 0),
  ('0701204000', '0701200000', 'Antequera', 0),
  ('0701205000', '0701200000', 'Baclayon', 0),
  ('0701206000', '0701200000', 'Balilihan', 0),
  ('0701207000', '0701200000', 'Batuan', 0),
  ('0701208000', '0701200000', 'Bilar', 0),
  ('0701209000', '0701200000', 'Buenavista', 0),
  ('0701210000', '0701200000', 'Calape', 0),
  ('0701211000', '0701200000', 'Candijay', 0),
  ('0701212000', '0701200000', 'Carmen', 0),
  ('0701213000', '0701200000', 'Catigbian', 0),
  ('0701214000', '0701200000', 'Clarin', 0),
  ('0701215000', '0701200000', 'Corella', 0),
  ('0701216000', '0701200000', 'Cortes', 0),
  ('0701217000', '0701200000', 'Dagohoy', 0),
  ('0701218000', '0701200000', 'Danao', 0),
  ('0701219000', '0701200000', 'Dauis', 0),
  ('0701220000', '0701200000', 'Dimiao', 0),
  ('0701221000', '0701200000', 'Duero', 0),
  ('0701222000', '0701200000', 'Garcia Hernandez', 0),
  ('0701223000', '0701200000', 'Guindulman', 0),
  ('0701224000', '0701200000', 'Inabanga', 0),
  ('0701225000', '0701200000', 'Jagna', 0),
  ('0701226000', '0701200000', 'Getafe', 0),
  ('0701227000', '0701200000', 'Lila', 0),
  ('0701228000', '0701200000', 'Loay', 0),
  ('0701229000', '0701200000', 'Loboc', 0),
  ('0701230000', '0701200000', 'Loon', 0),
  ('0701231000', '0701200000', 'Mabini', 0),
  ('0701232000', '0701200000', 'Maribojoc', 0),
  ('0701233000', '0701200000', 'Panglao', 0),
  ('0701234000', '0701200000', 'Pilar', 0),
  ('0701235000', '0701200000', 'President Carlos P. Garcia', 0),
  ('0701236000', '0701200000', 'Sagbayan', 0),
  ('0701237000', '0701200000', 'San Isidro', 0),
  ('0701238000', '0701200000', 'San Miguel', 0),
  ('0701239000', '0701200000', 'Sevilla', 0),
  ('0701240000', '0701200000', 'Sierra Bullones', 0),
  ('0701241000', '0701200000', 'Sikatuna', 0),
  ('0701242000', '0701200000', 'City of Tagbilaran', 1),
  ('0701243000', '0701200000', 'Talibon', 0),
  ('0701244000', '0701200000', 'Trinidad', 0),
  ('0701245000', '0701200000', 'Tubigon', 0);

INSERT IGNORE INTO ph_cities (city_code, area_code, city_name, is_city) VALUES
  ('0701246000', '0701200000', 'Ubay', 0),
  ('0701247000', '0701200000', 'Valencia', 0),
  ('0701248000', '0701200000', 'Bien Unido', 0),
  ('0702201000', '0702200000', 'Alcantara', 0),
  ('0702202000', '0702200000', 'Alcoy', 0),
  ('0702203000', '0702200000', 'Alegria', 0),
  ('0702204000', '0702200000', 'Aloguinsan', 0),
  ('0702205000', '0702200000', 'Argao', 0),
  ('0702206000', '0702200000', 'Asturias', 0),
  ('0702207000', '0702200000', 'Badian', 0),
  ('0702208000', '0702200000', 'Balamban', 0),
  ('0702209000', '0702200000', 'Bantayan', 0),
  ('0702210000', '0702200000', 'Barili', 0),
  ('0702211000', '0702200000', 'City of Bogo', 1),
  ('0702212000', '0702200000', 'Boljoon', 0),
  ('0702213000', '0702200000', 'Borbon', 0),
  ('0702214000', '0702200000', 'City of Carcar', 1),
  ('0702215000', '0702200000', 'Carmen', 0),
  ('0702216000', '0702200000', 'Catmon', 0),
  ('0702218000', '0702200000', 'Compostela', 0),
  ('0702219000', '0702200000', 'Consolacion', 0),
  ('0702220000', '0702200000', 'Cordova', 0),
  ('0702221000', '0702200000', 'Daanbantayan', 0),
  ('0702222000', '0702200000', 'Dalaguete', 0),
  ('0702223000', '0702200000', 'Danao City', 1),
  ('0702224000', '0702200000', 'Dumanjug', 0),
  ('0702225000', '0702200000', 'Ginatilan', 0),
  ('0702227000', '0702200000', 'Liloan', 0),
  ('0702228000', '0702200000', 'Madridejos', 0),
  ('0702229000', '0702200000', 'Malabuyoc', 0),
  ('0702231000', '0702200000', 'Medellin', 0),
  ('0702232000', '0702200000', 'Minglanilla', 0),
  ('0702233000', '0702200000', 'Moalboal', 0),
  ('0702234000', '0702200000', 'City of Naga', 1),
  ('0702235000', '0702200000', 'Oslob', 0),
  ('0702236000', '0702200000', 'Pilar', 0),
  ('0702237000', '0702200000', 'Pinamungajan', 0),
  ('0702238000', '0702200000', 'Poro', 0),
  ('0702239000', '0702200000', 'Ronda', 0),
  ('0702240000', '0702200000', 'Samboan', 0),
  ('0702241000', '0702200000', 'San Fernando', 0),
  ('0702242000', '0702200000', 'San Francisco', 0),
  ('0702243000', '0702200000', 'San Remigio', 0),
  ('0702244000', '0702200000', 'Santa Fe', 0),
  ('0702245000', '0702200000', 'Santander', 0),
  ('0702246000', '0702200000', 'Sibonga', 0),
  ('0702247000', '0702200000', 'Sogod', 0),
  ('0702248000', '0702200000', 'Tabogon', 0),
  ('0702249000', '0702200000', 'Tabuelan', 0),
  ('0702250000', '0702200000', 'City of Talisay', 1),
  ('0702251000', '0702200000', 'City of Toledo', 1),
  ('0702252000', '0702200000', 'Tuburan', 0),
  ('0702253000', '0702200000', 'Tudela', 0),
  ('0730600000', '0702200000', 'City of Cebu', 1),
  ('0731100000', '0702200000', 'City of Lapu-Lapu', 1),
  ('0731300000', '0702200000', 'City of Mandaue', 1),
  ('0802601000', '0802600000', 'Arteche', 0),
  ('0802602000', '0802600000', 'Balangiga', 0),
  ('0802603000', '0802600000', 'Balangkayan', 0),
  ('0802604000', '0802600000', 'City of Borongan', 1),
  ('0802605000', '0802600000', 'Can-Avid', 0),
  ('0802606000', '0802600000', 'Dolores', 0),
  ('0802607000', '0802600000', 'General Macarthur', 0),
  ('0802608000', '0802600000', 'Giporlos', 0),
  ('0802609000', '0802600000', 'Guiuan', 0),
  ('0802610000', '0802600000', 'Hernani', 0),
  ('0802611000', '0802600000', 'Jipapad', 0),
  ('0802612000', '0802600000', 'Lawaan', 0),
  ('0802613000', '0802600000', 'Llorente', 0),
  ('0802614000', '0802600000', 'Maslog', 0),
  ('0802615000', '0802600000', 'Maydolong', 0),
  ('0802616000', '0802600000', 'Mercedes', 0),
  ('0802617000', '0802600000', 'Oras', 0),
  ('0802618000', '0802600000', 'Quinapondan', 0),
  ('0802619000', '0802600000', 'Salcedo', 0),
  ('0802620000', '0802600000', 'San Julian', 0),
  ('0802621000', '0802600000', 'San Policarpo', 0),
  ('0802622000', '0802600000', 'Sulat', 0),
  ('0802623000', '0802600000', 'Taft', 0),
  ('0803701000', '0803700000', 'Abuyog', 0),
  ('0803702000', '0803700000', 'Alangalang', 0),
  ('0803703000', '0803700000', 'Albuera', 0),
  ('0803705000', '0803700000', 'Babatngon', 0),
  ('0803706000', '0803700000', 'Barugo', 0),
  ('0803707000', '0803700000', 'Bato', 0),
  ('0803708000', '0803700000', 'City of Baybay', 1),
  ('0803710000', '0803700000', 'Burauen', 0),
  ('0803713000', '0803700000', 'Calubian', 0),
  ('0803714000', '0803700000', 'Capoocan', 0),
  ('0803715000', '0803700000', 'Carigara', 0),
  ('0803717000', '0803700000', 'Dagami', 0),
  ('0803718000', '0803700000', 'Dulag', 0),
  ('0803719000', '0803700000', 'Hilongos', 0),
  ('0803720000', '0803700000', 'Hindang', 0),
  ('0803721000', '0803700000', 'Inopacan', 0),
  ('0803722000', '0803700000', 'Isabel', 0),
  ('0803723000', '0803700000', 'Jaro', 0),
  ('0803724000', '0803700000', 'Javier', 0),
  ('0803725000', '0803700000', 'Julita', 0),
  ('0803726000', '0803700000', 'Kananga', 0),
  ('0803728000', '0803700000', 'La Paz', 0),
  ('0803729000', '0803700000', 'Leyte', 0),
  ('0803730000', '0803700000', 'Macarthur', 0),
  ('0803731000', '0803700000', 'Mahaplag', 0),
  ('0803733000', '0803700000', 'Matag-Ob', 0),
  ('0803734000', '0803700000', 'Matalom', 0),
  ('0803735000', '0803700000', 'Mayorga', 0),
  ('0803736000', '0803700000', 'Merida', 0),
  ('0803738000', '0803700000', 'Ormoc City', 1),
  ('0803739000', '0803700000', 'Palo', 0),
  ('0803740000', '0803700000', 'Palompon', 0),
  ('0803741000', '0803700000', 'Pastrana', 0),
  ('0803742000', '0803700000', 'San Isidro', 0),
  ('0803743000', '0803700000', 'San Miguel', 0),
  ('0803744000', '0803700000', 'Santa Fe', 0),
  ('0803745000', '0803700000', 'Tabango', 0),
  ('0803746000', '0803700000', 'Tabontabon', 0),
  ('0803748000', '0803700000', 'Tanauan', 0),
  ('0803749000', '0803700000', 'Tolosa', 0),
  ('0803750000', '0803700000', 'Tunga', 0),
  ('0803751000', '0803700000', 'Villaba', 0),
  ('0804801000', '0804800000', 'Allen', 0),
  ('0804802000', '0804800000', 'Biri', 0),
  ('0804803000', '0804800000', 'Bobon', 0),
  ('0804804000', '0804800000', 'Capul', 0),
  ('0804805000', '0804800000', 'Catarman', 0),
  ('0804806000', '0804800000', 'Catubig', 0),
  ('0804807000', '0804800000', 'Gamay', 0),
  ('0804808000', '0804800000', 'Laoang', 0),
  ('0804809000', '0804800000', 'Lapinig', 0),
  ('0804810000', '0804800000', 'Las Navas', 0),
  ('0804811000', '0804800000', 'Lavezares', 0),
  ('0804812000', '0804800000', 'Mapanas', 0),
  ('0804813000', '0804800000', 'Mondragon', 0),
  ('0804814000', '0804800000', 'Palapag', 0),
  ('0804815000', '0804800000', 'Pambujan', 0),
  ('0804816000', '0804800000', 'Rosario', 0),
  ('0804817000', '0804800000', 'San Antonio', 0),
  ('0804818000', '0804800000', 'San Isidro', 0),
  ('0804819000', '0804800000', 'San Jose', 0),
  ('0804820000', '0804800000', 'San Roque', 0),
  ('0804821000', '0804800000', 'San Vicente', 0),
  ('0804822000', '0804800000', 'Silvino Lobos', 0),
  ('0804823000', '0804800000', 'Victoria', 0),
  ('0804824000', '0804800000', 'Lope De Vega', 0),
  ('0806001000', '0806000000', 'Almagro', 0),
  ('0806002000', '0806000000', 'Basey', 0),
  ('0806003000', '0806000000', 'City of Calbayog', 1),
  ('0806004000', '0806000000', 'Calbiga', 0),
  ('0806005000', '0806000000', 'City of Catbalogan', 1),
  ('0806006000', '0806000000', 'Daram', 0),
  ('0806007000', '0806000000', 'Gandara', 0),
  ('0806008000', '0806000000', 'Hinabangan', 0),
  ('0806009000', '0806000000', 'Jiabong', 0),
  ('0806010000', '0806000000', 'Marabut', 0),
  ('0806011000', '0806000000', 'Matuguinao', 0),
  ('0806012000', '0806000000', 'Motiong', 0),
  ('0806013000', '0806000000', 'Pinabacdao', 0),
  ('0806014000', '0806000000', 'San Jose De Buan', 0),
  ('0806015000', '0806000000', 'San Sebastian', 0),
  ('0806016000', '0806000000', 'Santa Margarita', 0),
  ('0806017000', '0806000000', 'Santa Rita', 0),
  ('0806018000', '0806000000', 'Santo Niño', 0),
  ('0806019000', '0806000000', 'Talalora', 0),
  ('0806020000', '0806000000', 'Tarangnan', 0),
  ('0806021000', '0806000000', 'Villareal', 0),
  ('0806022000', '0806000000', 'Paranas', 0),
  ('0806023000', '0806000000', 'Zumarraga', 0),
  ('0806024000', '0806000000', 'Tagapul-An', 0),
  ('0806025000', '0806000000', 'San Jorge', 0),
  ('0806026000', '0806000000', 'Pagsanghan', 0),
  ('0806401000', '0806400000', 'Anahawan', 0),
  ('0806402000', '0806400000', 'Bontoc', 0),
  ('0806403000', '0806400000', 'Hinunangan', 0),
  ('0806404000', '0806400000', 'Hinundayan', 0),
  ('0806405000', '0806400000', 'Libagon', 0),
  ('0806406000', '0806400000', 'Liloan', 0),
  ('0806407000', '0806400000', 'City of Maasin', 1),
  ('0806408000', '0806400000', 'Macrohon', 0),
  ('0806409000', '0806400000', 'Malitbog', 0),
  ('0806410000', '0806400000', 'Padre Burgos', 0),
  ('0806411000', '0806400000', 'Pintuyan', 0),
  ('0806412000', '0806400000', 'Saint Bernard', 0),
  ('0806413000', '0806400000', 'San Francisco', 0),
  ('0806414000', '0806400000', 'San Juan', 0),
  ('0806415000', '0806400000', 'San Ricardo', 0),
  ('0806416000', '0806400000', 'Silago', 0),
  ('0806417000', '0806400000', 'Sogod', 0),
  ('0806418000', '0806400000', 'Tomas Oppus', 0),
  ('0806419000', '0806400000', 'Limasawa', 0),
  ('0807801000', '0807800000', 'Almeria', 0),
  ('0807802000', '0807800000', 'Biliran', 0),
  ('0807803000', '0807800000', 'Cabucgayan', 0),
  ('0807804000', '0807800000', 'Caibiran', 0),
  ('0807805000', '0807800000', 'Culaba', 0),
  ('0807806000', '0807800000', 'Kawayan', 0),
  ('0807807000', '0807800000', 'Maripipi', 0),
  ('0807808000', '0807800000', 'Naval', 0),
  ('0831600000', '0803700000', 'City of Tacloban', 1),
  ('0906601000', '0906600000', 'Indanan', 0),
  ('0906602000', '0906600000', 'Jolo', 0),
  ('0906603000', '0906600000', 'Kalingalan Caluang', 0),
  ('0906604000', '0906600000', 'Luuk', 0),
  ('0906605000', '0906600000', 'Maimbung', 0),
  ('0906606000', '0906600000', 'Hadji Panglima Tahil', 0),
  ('0906607000', '0906600000', 'Old Panamao', 0),
  ('0906608000', '0906600000', 'Pangutaran', 0),
  ('0906609000', '0906600000', 'Parang', 0),
  ('0906610000', '0906600000', 'Pata', 0),
  ('0906611000', '0906600000', 'Patikul', 0),
  ('0906612000', '0906600000', 'Siasi', 0),
  ('0906613000', '0906600000', 'Talipao', 0),
  ('0906614000', '0906600000', 'Tapul', 0),
  ('0906615000', '0906600000', 'Tongkil', 0),
  ('0906616000', '0906600000', 'Panglima Estino', 0),
  ('0906617000', '0906600000', 'Lugus', 0),
  ('0906618000', '0906600000', 'Pandami', 0),
  ('0906619000', '0906600000', 'Omar', 0),
  ('0907201000', '0907200000', 'City of Dapitan', 1),
  ('0907202000', '0907200000', 'City of Dipolog', 1),
  ('0907203000', '0907200000', 'Katipunan', 0),
  ('0907204000', '0907200000', 'La Libertad', 0),
  ('0907205000', '0907200000', 'Labason', 0),
  ('0907206000', '0907200000', 'Liloy', 0),
  ('0907207000', '0907200000', 'Manukan', 0),
  ('0907208000', '0907200000', 'Mutia', 0),
  ('0907209000', '0907200000', 'Piñan', 0),
  ('0907210000', '0907200000', 'Polanco', 0),
  ('0907211000', '0907200000', 'Pres. Manuel A. Roxas', 0),
  ('0907212000', '0907200000', 'Rizal', 0),
  ('0907213000', '0907200000', 'Salug', 0),
  ('0907214000', '0907200000', 'Sergio Osmeña Sr.', 0),
  ('0907215000', '0907200000', 'Siayan', 0),
  ('0907216000', '0907200000', 'Sibuco', 0),
  ('0907217000', '0907200000', 'Sibutad', 0),
  ('0907218000', '0907200000', 'Sindangan', 0),
  ('0907219000', '0907200000', 'Siocon', 0),
  ('0907220000', '0907200000', 'Sirawai', 0),
  ('0907221000', '0907200000', 'Tampilisan', 0),
  ('0907222000', '0907200000', 'Jose Dalman', 0),
  ('0907223000', '0907200000', 'Gutalac', 0),
  ('0907224000', '0907200000', 'Baliguian', 0),
  ('0907225000', '0907200000', 'Godod', 0),
  ('0907226000', '0907200000', 'Leon T. Postigo', 0),
  ('0907227000', '0907200000', 'Kalawit', 0),
  ('0907302000', '0907300000', 'Aurora', 0),
  ('0907303000', '0907300000', 'Bayog', 0),
  ('0907305000', '0907300000', 'Dimataling', 0),
  ('0907306000', '0907300000', 'Dinas', 0),
  ('0907307000', '0907300000', 'Dumalinao', 0);

INSERT IGNORE INTO ph_cities (city_code, area_code, city_name, is_city) VALUES
  ('0907308000', '0907300000', 'Dumingag', 0),
  ('0907311000', '0907300000', 'Kumalarang', 0),
  ('0907312000', '0907300000', 'Labangan', 0),
  ('0907313000', '0907300000', 'Lapuyan', 0),
  ('0907315000', '0907300000', 'Mahayag', 0),
  ('0907317000', '0907300000', 'Margosatubig', 0),
  ('0907318000', '0907300000', 'Midsalip', 0),
  ('0907319000', '0907300000', 'Molave', 0),
  ('0907322000', '0907300000', 'City of Pagadian', 1),
  ('0907323000', '0907300000', 'Ramon Magsaysay', 0),
  ('0907324000', '0907300000', 'San Miguel', 0),
  ('0907325000', '0907300000', 'San Pablo', 0),
  ('0907327000', '0907300000', 'Tabina', 0),
  ('0907328000', '0907300000', 'Tambulig', 0),
  ('0907330000', '0907300000', 'Tukuran', 0),
  ('0907333000', '0907300000', 'Lakewood', 0),
  ('0907337000', '0907300000', 'Josefina', 0),
  ('0907338000', '0907300000', 'Pitogo', 0),
  ('0907340000', '0907300000', 'Sominot', 0),
  ('0907341000', '0907300000', 'Vincenzo A. Sagun', 0),
  ('0907343000', '0907300000', 'Guipos', 0),
  ('0907344000', '0907300000', 'Tigbao', 0),
  ('0908301000', '0908300000', 'Alicia', 0),
  ('0908302000', '0908300000', 'Buug', 0),
  ('0908303000', '0908300000', 'Diplahan', 0),
  ('0908304000', '0908300000', 'Imelda', 0),
  ('0908305000', '0908300000', 'Ipil', 0),
  ('0908306000', '0908300000', 'Kabasalan', 0),
  ('0908307000', '0908300000', 'Mabuhay', 0),
  ('0908308000', '0908300000', 'Malangas', 0),
  ('0908309000', '0908300000', 'Naga', 0),
  ('0908310000', '0908300000', 'Olutanga', 0),
  ('0908311000', '0908300000', 'Payao', 0),
  ('0908312000', '0908300000', 'Roseller Lim', 0),
  ('0908313000', '0908300000', 'Siay', 0),
  ('0908314000', '0908300000', 'Talusan', 0),
  ('0908315000', '0908300000', 'Titay', 0),
  ('0908316000', '0908300000', 'Tungawan', 0),
  ('0931700000', '0907300000', 'City of Zamboanga', 1),
  ('0990101000', '1900700000', 'City of Isabela', 1),
  ('1001301000', '1001300000', 'Baungon', 0),
  ('1001302000', '1001300000', 'Damulog', 0),
  ('1001303000', '1001300000', 'Dangcagan', 0),
  ('1001304000', '1001300000', 'Don Carlos', 0),
  ('1001305000', '1001300000', 'Impasug-ong', 0),
  ('1001306000', '1001300000', 'Kadingilan', 0),
  ('1001307000', '1001300000', 'Kalilangan', 0),
  ('1001308000', '1001300000', 'Kibawe', 0),
  ('1001309000', '1001300000', 'Kitaotao', 0),
  ('1001310000', '1001300000', 'Lantapan', 0),
  ('1001311000', '1001300000', 'Libona', 0),
  ('1001312000', '1001300000', 'City of Malaybalay', 1),
  ('1001313000', '1001300000', 'Malitbog', 0),
  ('1001314000', '1001300000', 'Manolo Fortich', 0),
  ('1001315000', '1001300000', 'Maramag', 0),
  ('1001316000', '1001300000', 'Pangantucan', 0),
  ('1001317000', '1001300000', 'Quezon', 0),
  ('1001318000', '1001300000', 'San Fernando', 0),
  ('1001319000', '1001300000', 'Sumilao', 0),
  ('1001320000', '1001300000', 'Talakag', 0),
  ('1001321000', '1001300000', 'City of Valencia', 1),
  ('1001322000', '1001300000', 'Cabanglasan', 0),
  ('1001801000', '1001800000', 'Catarman', 0),
  ('1001802000', '1001800000', 'Guinsiliban', 0),
  ('1001803000', '1001800000', 'Mahinog', 0),
  ('1001804000', '1001800000', 'Mambajao', 0),
  ('1001805000', '1001800000', 'Sagay', 0),
  ('1003501000', '1003500000', 'Bacolod', 0),
  ('1003502000', '1003500000', 'Baloi', 0),
  ('1003503000', '1003500000', 'Baroy', 0),
  ('1003505000', '1003500000', 'Kapatagan', 0),
  ('1003506000', '1003500000', 'Sultan Naga Dimaporo', 0),
  ('1003507000', '1003500000', 'Kauswagan', 0),
  ('1003508000', '1003500000', 'Kolambugan', 0),
  ('1003509000', '1003500000', 'Lala', 0),
  ('1003510000', '1003500000', 'Linamon', 0),
  ('1003511000', '1003500000', 'Magsaysay', 0),
  ('1003512000', '1003500000', 'Maigo', 0),
  ('1003513000', '1003500000', 'Matungao', 0),
  ('1003514000', '1003500000', 'Munai', 0),
  ('1003515000', '1003500000', 'Nunungan', 0),
  ('1003516000', '1003500000', 'Pantao Ragat', 0),
  ('1003517000', '1003500000', 'Poona Piagapo', 0),
  ('1003518000', '1003500000', 'Salvador', 0),
  ('1003519000', '1003500000', 'Sapad', 0),
  ('1003520000', '1003500000', 'Tagoloan', 0),
  ('1003521000', '1003500000', 'Tangcal', 0),
  ('1003522000', '1003500000', 'Tubod', 0),
  ('1003523000', '1003500000', 'Pantar', 0),
  ('1004201000', '1004200000', 'Aloran', 0),
  ('1004202000', '1004200000', 'Baliangao', 0),
  ('1004203000', '1004200000', 'Bonifacio', 0),
  ('1004204000', '1004200000', 'Calamba', 0),
  ('1004205000', '1004200000', 'Clarin', 0),
  ('1004206000', '1004200000', 'Concepcion', 0),
  ('1004207000', '1004200000', 'Jimenez', 0),
  ('1004208000', '1004200000', 'Lopez Jaena', 0),
  ('1004209000', '1004200000', 'City of Oroquieta', 1),
  ('1004210000', '1004200000', 'City of Ozamiz', 1),
  ('1004211000', '1004200000', 'Panaon', 0),
  ('1004212000', '1004200000', 'Plaridel', 0),
  ('1004213000', '1004200000', 'Sapang Dalaga', 0),
  ('1004214000', '1004200000', 'Sinacaban', 0),
  ('1004215000', '1004200000', 'City of Tangub', 1),
  ('1004216000', '1004200000', 'Tudela', 0),
  ('1004217000', '1004200000', 'Don Victoriano', 0),
  ('1004301000', '1004300000', 'Alubijid', 0),
  ('1004302000', '1004300000', 'Balingasag', 0),
  ('1004303000', '1004300000', 'Balingoan', 0),
  ('1004304000', '1004300000', 'Binuangan', 0),
  ('1004306000', '1004300000', 'Claveria', 0),
  ('1004307000', '1004300000', 'City of El Salvador', 1),
  ('1004308000', '1004300000', 'City of Gingoog', 1),
  ('1004309000', '1004300000', 'Gitagum', 0),
  ('1004310000', '1004300000', 'Initao', 0),
  ('1004311000', '1004300000', 'Jasaan', 0),
  ('1004312000', '1004300000', 'Kinoguitan', 0),
  ('1004313000', '1004300000', 'Lagonglong', 0),
  ('1004314000', '1004300000', 'Laguindingan', 0),
  ('1004315000', '1004300000', 'Libertad', 0),
  ('1004316000', '1004300000', 'Lugait', 0),
  ('1004317000', '1004300000', 'Magsaysay', 0),
  ('1004318000', '1004300000', 'Manticao', 0),
  ('1004319000', '1004300000', 'Medina', 0),
  ('1004320000', '1004300000', 'Naawan', 0),
  ('1004321000', '1004300000', 'Opol', 0),
  ('1004322000', '1004300000', 'Salay', 0),
  ('1004323000', '1004300000', 'Sugbongcogon', 0),
  ('1004324000', '1004300000', 'Tagoloan', 0),
  ('1004325000', '1004300000', 'Talisayan', 0),
  ('1004326000', '1004300000', 'Villanueva', 0),
  ('1030500000', '1004300000', 'City of Cagayan De Oro', 1),
  ('1030900000', '1003500000', 'City of Iligan', 1),
  ('1102301000', '1102300000', 'Asuncion', 0),
  ('1102303000', '1102300000', 'Carmen', 0),
  ('1102305000', '1102300000', 'Kapalong', 0),
  ('1102314000', '1102300000', 'New Corella', 0),
  ('1102315000', '1102300000', 'City of Panabo', 1),
  ('1102317000', '1102300000', 'Island Garden City of Samal', 1),
  ('1102318000', '1102300000', 'Santo Tomas', 0),
  ('1102319000', '1102300000', 'City of Tagum', 1),
  ('1102322000', '1102300000', 'Talaingod', 0),
  ('1102323000', '1102300000', 'Braulio E. Dujali', 0),
  ('1102324000', '1102300000', 'Sawata', 0),
  ('1102401000', '1102400000', 'Bansalan', 0),
  ('1102403000', '1102400000', 'City of Digos', 1),
  ('1102404000', '1102400000', 'Hagonoy', 0),
  ('1102406000', '1102400000', 'Kiblawan', 0),
  ('1102407000', '1102400000', 'Magsaysay', 0),
  ('1102408000', '1102400000', 'Malalag', 0),
  ('1102410000', '1102400000', 'Matanao', 0),
  ('1102411000', '1102400000', 'Padada', 0),
  ('1102412000', '1102400000', 'Santa Cruz', 0),
  ('1102414000', '1102400000', 'Sulop', 0),
  ('1102501000', '1102500000', 'Baganga', 0),
  ('1102502000', '1102500000', 'Banaybanay', 0),
  ('1102503000', '1102500000', 'Boston', 0),
  ('1102504000', '1102500000', 'Caraga', 0),
  ('1102505000', '1102500000', 'Cateel', 0),
  ('1102506000', '1102500000', 'Governor Generoso', 0),
  ('1102507000', '1102500000', 'Lupon', 0),
  ('1102508000', '1102500000', 'Manay', 0),
  ('1102509000', '1102500000', 'City of Mati', 1),
  ('1102510000', '1102500000', 'San Isidro', 0),
  ('1102511000', '1102500000', 'Tarragona', 0),
  ('1108201000', '1108200000', 'Compostela', 0),
  ('1108202000', '1108200000', 'Laak', 0),
  ('1108203000', '1108200000', 'Mabini', 0),
  ('1108204000', '1108200000', 'Maco', 0),
  ('1108205000', '1108200000', 'Maragusan', 0),
  ('1108206000', '1108200000', 'Mawab', 0),
  ('1108207000', '1108200000', 'Monkayo', 0),
  ('1108208000', '1108200000', 'Montevista', 0),
  ('1108209000', '1108200000', 'Nabunturan', 0),
  ('1108210000', '1108200000', 'New Bataan', 0),
  ('1108211000', '1108200000', 'Pantukan', 0),
  ('1108601000', '1108600000', 'Don Marcelino', 0),
  ('1108602000', '1108600000', 'Jose Abad Santos', 0),
  ('1108603000', '1108600000', 'Malita', 0),
  ('1108604000', '1108600000', 'Santa Maria', 0),
  ('1108605000', '1108600000', 'Sarangani', 0),
  ('1130700000', '1102400000', 'City of Davao', 1),
  ('1204701000', '1204700000', 'Alamada', 0),
  ('1204702000', '1204700000', 'Carmen', 0),
  ('1204703000', '1204700000', 'Kabacan', 0),
  ('1204704000', '1204700000', 'City of Kidapawan', 1),
  ('1204705000', '1204700000', 'Libungan', 0),
  ('1204706000', '1204700000', 'Magpet', 0),
  ('1204707000', '1204700000', 'Makilala', 0),
  ('1204708000', '1204700000', 'Matalam', 0),
  ('1204709000', '1204700000', 'Midsayap', 0),
  ('1204710000', '1204700000', 'M''Lang', 0),
  ('1204711000', '1204700000', 'Pigkawayan', 0),
  ('1204712000', '1204700000', 'Pikit', 0),
  ('1204713000', '1204700000', 'President Roxas', 0),
  ('1204714000', '1204700000', 'Tulunan', 0),
  ('1204715000', '1204700000', 'Antipas', 0),
  ('1204716000', '1204700000', 'Banisilan', 0),
  ('1204717000', '1204700000', 'Aleosan', 0),
  ('1204718000', '1204700000', 'Arakan', 0),
  ('1206302000', '1206300000', 'Banga', 0),
  ('1206306000', '1206300000', 'City of Koronadal', 1),
  ('1206311000', '1206300000', 'Norala', 0),
  ('1206312000', '1206300000', 'Polomolok', 0),
  ('1206313000', '1206300000', 'Surallah', 0),
  ('1206314000', '1206300000', 'Tampakan', 0),
  ('1206315000', '1206300000', 'Tantangan', 0),
  ('1206316000', '1206300000', 'T''Boli', 0),
  ('1206317000', '1206300000', 'Tupi', 0),
  ('1206318000', '1206300000', 'Santo Niño', 0),
  ('1206319000', '1206300000', 'Lake Sebu', 0),
  ('1206501000', '1206500000', 'Bagumbayan', 0),
  ('1206502000', '1206500000', 'Columbio', 0),
  ('1206503000', '1206500000', 'Esperanza', 0),
  ('1206504000', '1206500000', 'Isulan', 0),
  ('1206505000', '1206500000', 'Kalamansig', 0),
  ('1206506000', '1206500000', 'Lebak', 0),
  ('1206507000', '1206500000', 'Lutayan', 0),
  ('1206508000', '1206500000', 'Lambayong', 0),
  ('1206509000', '1206500000', 'Palimbang', 0),
  ('1206510000', '1206500000', 'President Quirino', 0),
  ('1206511000', '1206500000', 'City of Tacurong', 1),
  ('1206512000', '1206500000', 'Sen. Ninoy Aquino', 0),
  ('1208001000', '1208000000', 'Alabel', 0),
  ('1208002000', '1208000000', 'Glan', 0),
  ('1208003000', '1208000000', 'Kiamba', 0),
  ('1208004000', '1208000000', 'Maasim', 0),
  ('1208005000', '1208000000', 'Maitum', 0),
  ('1208006000', '1208000000', 'Malapatan', 0),
  ('1208007000', '1208000000', 'Malungon', 0),
  ('1230800000', '1206300000', 'City of General Santos', 1),
  ('1380100000', '1300000000', 'City of Caloocan', 1),
  ('1380200000', '1300000000', 'City of Las Piñas', 1),
  ('1380300000', '1300000000', 'City of Makati', 1),
  ('1380400000', '1300000000', 'City of Malabon', 1),
  ('1380500000', '1300000000', 'City of Mandaluyong', 1),
  ('1380600000', '1300000000', 'City of Manila', 1),
  ('1380700000', '1300000000', 'City of Marikina', 1),
  ('1380800000', '1300000000', 'City of Muntinlupa', 1),
  ('1380900000', '1300000000', 'City of Navotas', 1),
  ('1381000000', '1300000000', 'City of Parañaque', 1),
  ('1381100000', '1300000000', 'Pasay City', 1),
  ('1381200000', '1300000000', 'City of Pasig', 1),
  ('1381300000', '1300000000', 'Quezon City', 1),
  ('1381400000', '1300000000', 'City of San Juan', 1),
  ('1381500000', '1300000000', 'City of Taguig', 1),
  ('1381600000', '1300000000', 'City of Valenzuela', 1),
  ('1381701000', '1300000000', 'Pateros', 0),
  ('1400101000', '1400100000', 'Bangued', 0),
  ('1400102000', '1400100000', 'Boliney', 0);

INSERT IGNORE INTO ph_cities (city_code, area_code, city_name, is_city) VALUES
  ('1400103000', '1400100000', 'Bucay', 0),
  ('1400104000', '1400100000', 'Bucloc', 0),
  ('1400105000', '1400100000', 'Daguioman', 0),
  ('1400106000', '1400100000', 'Danglas', 0),
  ('1400107000', '1400100000', 'Dolores', 0),
  ('1400108000', '1400100000', 'La Paz', 0),
  ('1400109000', '1400100000', 'Lacub', 0),
  ('1400110000', '1400100000', 'Lagangilang', 0),
  ('1400111000', '1400100000', 'Lagayan', 0),
  ('1400112000', '1400100000', 'Langiden', 0),
  ('1400113000', '1400100000', 'Licuan-Baay', 0),
  ('1400114000', '1400100000', 'Luba', 0),
  ('1400115000', '1400100000', 'Malibcong', 0),
  ('1400116000', '1400100000', 'Manabo', 0),
  ('1400117000', '1400100000', 'Peñarrubia', 0),
  ('1400118000', '1400100000', 'Pidigan', 0),
  ('1400119000', '1400100000', 'Pilar', 0),
  ('1400120000', '1400100000', 'Sallapadan', 0),
  ('1400121000', '1400100000', 'San Isidro', 0),
  ('1400122000', '1400100000', 'San Juan', 0),
  ('1400123000', '1400100000', 'San Quintin', 0),
  ('1400124000', '1400100000', 'Tayum', 0),
  ('1400125000', '1400100000', 'Tineg', 0),
  ('1400126000', '1400100000', 'Tubo', 0),
  ('1400127000', '1400100000', 'Villaviciosa', 0),
  ('1401101000', '1401100000', 'Atok', 0),
  ('1401103000', '1401100000', 'Bakun', 0),
  ('1401104000', '1401100000', 'Bokod', 0),
  ('1401105000', '1401100000', 'Buguias', 0),
  ('1401106000', '1401100000', 'Itogon', 0),
  ('1401107000', '1401100000', 'Kabayan', 0),
  ('1401108000', '1401100000', 'Kapangan', 0),
  ('1401109000', '1401100000', 'Kibungan', 0),
  ('1401110000', '1401100000', 'La Trinidad', 0),
  ('1401111000', '1401100000', 'Mankayan', 0),
  ('1401112000', '1401100000', 'Sablan', 0),
  ('1401113000', '1401100000', 'Tuba', 0),
  ('1401114000', '1401100000', 'Tublay', 0),
  ('1402701000', '1402700000', 'Banaue', 0),
  ('1402702000', '1402700000', 'Hungduan', 0),
  ('1402703000', '1402700000', 'Kiangan', 0),
  ('1402704000', '1402700000', 'Lagawe', 0),
  ('1402705000', '1402700000', 'Lamut', 0),
  ('1402706000', '1402700000', 'Mayoyao', 0),
  ('1402707000', '1402700000', 'Alfonso Lista', 0),
  ('1402708000', '1402700000', 'Aguinaldo', 0),
  ('1402709000', '1402700000', 'Hingyon', 0),
  ('1402710000', '1402700000', 'Tinoc', 0),
  ('1402711000', '1402700000', 'Asipulo', 0),
  ('1403201000', '1403200000', 'Balbalan', 0),
  ('1403206000', '1403200000', 'Lubuagan', 0),
  ('1403208000', '1403200000', 'Pasil', 0),
  ('1403209000', '1403200000', 'Pinukpuk', 0),
  ('1403211000', '1403200000', 'Rizal', 0),
  ('1403213000', '1403200000', 'City of Tabuk', 1),
  ('1403214000', '1403200000', 'Tanudan', 0),
  ('1403215000', '1403200000', 'Tinglayan', 0),
  ('1404401000', '1404400000', 'Barlig', 0),
  ('1404402000', '1404400000', 'Bauko', 0),
  ('1404403000', '1404400000', 'Besao', 0),
  ('1404404000', '1404400000', 'Bontoc', 0),
  ('1404405000', '1404400000', 'Natonin', 0),
  ('1404406000', '1404400000', 'Paracelis', 0),
  ('1404407000', '1404400000', 'Sabangan', 0),
  ('1404408000', '1404400000', 'Sadanga', 0),
  ('1404409000', '1404400000', 'Sagada', 0),
  ('1404410000', '1404400000', 'Tadian', 0),
  ('1408101000', '1408100000', 'Calanasan', 0),
  ('1408102000', '1408100000', 'Conner', 0),
  ('1408103000', '1408100000', 'Flora', 0),
  ('1408104000', '1408100000', 'Kabugao', 0),
  ('1408105000', '1408100000', 'Luna', 0),
  ('1408106000', '1408100000', 'Pudtol', 0),
  ('1408107000', '1408100000', 'Santa Marcela', 0),
  ('1430300000', '1401100000', 'City of Baguio', 1),
  ('1600201000', '1600200000', 'Buenavista', 0),
  ('1600203000', '1600200000', 'City of Cabadbaran', 1),
  ('1600204000', '1600200000', 'Carmen', 0),
  ('1600205000', '1600200000', 'Jabonga', 0),
  ('1600206000', '1600200000', 'Kitcharao', 0),
  ('1600207000', '1600200000', 'Las Nieves', 0),
  ('1600208000', '1600200000', 'Magallanes', 0),
  ('1600209000', '1600200000', 'Nasipit', 0),
  ('1600210000', '1600200000', 'Santiago', 0),
  ('1600211000', '1600200000', 'Tubay', 0),
  ('1600212000', '1600200000', 'Remedios T. Romualdez', 0),
  ('1600301000', '1600300000', 'City of Bayugan', 1),
  ('1600302000', '1600300000', 'Bunawan', 0),
  ('1600303000', '1600300000', 'Esperanza', 0),
  ('1600304000', '1600300000', 'La Paz', 0),
  ('1600305000', '1600300000', 'Loreto', 0),
  ('1600306000', '1600300000', 'Prosperidad', 0),
  ('1600307000', '1600300000', 'Rosario', 0),
  ('1600308000', '1600300000', 'San Francisco', 0),
  ('1600309000', '1600300000', 'San Luis', 0),
  ('1600310000', '1600300000', 'Santa Josefa', 0),
  ('1600311000', '1600300000', 'Talacogon', 0),
  ('1600312000', '1600300000', 'Trento', 0),
  ('1600313000', '1600300000', 'Veruela', 0),
  ('1600314000', '1600300000', 'Sibagat', 0),
  ('1606701000', '1606700000', 'Alegria', 0),
  ('1606702000', '1606700000', 'Bacuag', 0),
  ('1606704000', '1606700000', 'Burgos', 0),
  ('1606706000', '1606700000', 'Claver', 0),
  ('1606707000', '1606700000', 'Dapa', 0),
  ('1606708000', '1606700000', 'Del Carmen', 0),
  ('1606710000', '1606700000', 'General Luna', 0),
  ('1606711000', '1606700000', 'Gigaquit', 0),
  ('1606714000', '1606700000', 'Mainit', 0),
  ('1606715000', '1606700000', 'Malimono', 0),
  ('1606716000', '1606700000', 'Pilar', 0),
  ('1606717000', '1606700000', 'Placer', 0),
  ('1606718000', '1606700000', 'San Benito', 0),
  ('1606719000', '1606700000', 'San Francisco', 0),
  ('1606720000', '1606700000', 'San Isidro', 0),
  ('1606721000', '1606700000', 'Santa Monica', 0),
  ('1606722000', '1606700000', 'Sison', 0),
  ('1606723000', '1606700000', 'Socorro', 0),
  ('1606724000', '1606700000', 'City of Surigao', 1),
  ('1606725000', '1606700000', 'Tagana-An', 0),
  ('1606727000', '1606700000', 'Tubod', 0),
  ('1606801000', '1606800000', 'Barobo', 0),
  ('1606802000', '1606800000', 'Bayabas', 0),
  ('1606803000', '1606800000', 'City of Bislig', 1),
  ('1606804000', '1606800000', 'Cagwait', 0),
  ('1606805000', '1606800000', 'Cantilan', 0),
  ('1606806000', '1606800000', 'Carmen', 0),
  ('1606807000', '1606800000', 'Carrascal', 0),
  ('1606808000', '1606800000', 'Cortes', 0),
  ('1606809000', '1606800000', 'Hinatuan', 0),
  ('1606810000', '1606800000', 'Lanuza', 0),
  ('1606811000', '1606800000', 'Lianga', 0),
  ('1606812000', '1606800000', 'Lingig', 0),
  ('1606813000', '1606800000', 'Madrid', 0),
  ('1606814000', '1606800000', 'Marihatag', 0),
  ('1606815000', '1606800000', 'San Agustin', 0),
  ('1606816000', '1606800000', 'San Miguel', 0),
  ('1606817000', '1606800000', 'Tagbina', 0),
  ('1606818000', '1606800000', 'Tago', 0),
  ('1606819000', '1606800000', 'City of Tandag', 1),
  ('1608501000', '1608500000', 'Basilisa', 0),
  ('1608502000', '1608500000', 'Cagdianao', 0),
  ('1608503000', '1608500000', 'Dinagat', 0),
  ('1608504000', '1608500000', 'Libjo', 0),
  ('1608505000', '1608500000', 'Loreto', 0),
  ('1608506000', '1608500000', 'San Jose', 0),
  ('1608507000', '1608500000', 'Tubajon', 0),
  ('1630400000', '1600200000', 'City of Butuan', 1),
  ('1704001000', '1704000000', 'Boac', 0),
  ('1704002000', '1704000000', 'Buenavista', 0),
  ('1704003000', '1704000000', 'Gasan', 0),
  ('1704004000', '1704000000', 'Mogpog', 0),
  ('1704005000', '1704000000', 'Santa Cruz', 0),
  ('1704006000', '1704000000', 'Torrijos', 0),
  ('1705101000', '1705100000', 'Abra De Ilog', 0),
  ('1705102000', '1705100000', 'Calintaan', 0),
  ('1705103000', '1705100000', 'Looc', 0),
  ('1705104000', '1705100000', 'Lubang', 0),
  ('1705105000', '1705100000', 'Magsaysay', 0),
  ('1705106000', '1705100000', 'Mamburao', 0),
  ('1705107000', '1705100000', 'Paluan', 0),
  ('1705108000', '1705100000', 'Rizal', 0),
  ('1705109000', '1705100000', 'Sablayan', 0),
  ('1705110000', '1705100000', 'San Jose', 0),
  ('1705111000', '1705100000', 'Santa Cruz', 0),
  ('1705201000', '1705200000', 'Baco', 0),
  ('1705202000', '1705200000', 'Bansud', 0),
  ('1705203000', '1705200000', 'Bongabong', 0),
  ('1705204000', '1705200000', 'Bulalacao', 0),
  ('1705205000', '1705200000', 'City of Calapan', 1),
  ('1705206000', '1705200000', 'Gloria', 0),
  ('1705207000', '1705200000', 'Mansalay', 0),
  ('1705208000', '1705200000', 'Naujan', 0),
  ('1705209000', '1705200000', 'Pinamalayan', 0),
  ('1705210000', '1705200000', 'Pola', 0),
  ('1705211000', '1705200000', 'Puerto Galera', 0),
  ('1705212000', '1705200000', 'Roxas', 0),
  ('1705213000', '1705200000', 'San Teodoro', 0),
  ('1705214000', '1705200000', 'Socorro', 0),
  ('1705215000', '1705200000', 'Victoria', 0),
  ('1705301000', '1705300000', 'Aborlan', 0),
  ('1705302000', '1705300000', 'Agutaya', 0),
  ('1705303000', '1705300000', 'Araceli', 0),
  ('1705304000', '1705300000', 'Balabac', 0),
  ('1705305000', '1705300000', 'Bataraza', 0),
  ('1705306000', '1705300000', 'Brooke''s Point', 0),
  ('1705307000', '1705300000', 'Busuanga', 0),
  ('1705308000', '1705300000', 'Cagayancillo', 0),
  ('1705309000', '1705300000', 'Coron', 0),
  ('1705310000', '1705300000', 'Cuyo', 0),
  ('1705311000', '1705300000', 'Dumaran', 0),
  ('1705312000', '1705300000', 'El Nido', 0),
  ('1705313000', '1705300000', 'Linapacan', 0),
  ('1705314000', '1705300000', 'Magsaysay', 0),
  ('1705315000', '1705300000', 'Narra', 0),
  ('1705317000', '1705300000', 'Quezon', 0),
  ('1705318000', '1705300000', 'Roxas', 0),
  ('1705319000', '1705300000', 'San Vicente', 0),
  ('1705320000', '1705300000', 'Taytay', 0),
  ('1705321000', '1705300000', 'Kalayaan', 0),
  ('1705322000', '1705300000', 'Culion', 0),
  ('1705323000', '1705300000', 'Dr. Jose P. Rizal', 0),
  ('1705324000', '1705300000', 'Sofronio Española', 0),
  ('1705901000', '1705900000', 'Alcantara', 0),
  ('1705902000', '1705900000', 'Banton', 0),
  ('1705903000', '1705900000', 'Cajidiocan', 0),
  ('1705904000', '1705900000', 'Calatrava', 0),
  ('1705905000', '1705900000', 'Concepcion', 0),
  ('1705906000', '1705900000', 'Corcuera', 0),
  ('1705907000', '1705900000', 'Looc', 0),
  ('1705908000', '1705900000', 'Magdiwang', 0),
  ('1705909000', '1705900000', 'Odiongan', 0),
  ('1705910000', '1705900000', 'Romblon', 0),
  ('1705911000', '1705900000', 'San Agustin', 0),
  ('1705912000', '1705900000', 'San Andres', 0),
  ('1705913000', '1705900000', 'San Fernando', 0),
  ('1705914000', '1705900000', 'San Jose', 0),
  ('1705915000', '1705900000', 'Santa Fe', 0),
  ('1705916000', '1705900000', 'Ferrol', 0),
  ('1705917000', '1705900000', 'Santa Maria', 0),
  ('1731500000', '1705300000', 'City of Puerto Princesa', 1),
  ('1804502000', '1804500000', 'City of Bago', 1),
  ('1804503000', '1804500000', 'Binalbagan', 0),
  ('1804504000', '1804500000', 'City of Cadiz', 1),
  ('1804505000', '1804500000', 'Calatrava', 0),
  ('1804506000', '1804500000', 'Candoni', 0),
  ('1804507000', '1804500000', 'Cauayan', 0),
  ('1804508000', '1804500000', 'Enrique B. Magalona', 0),
  ('1804509000', '1804500000', 'City of Escalante', 1),
  ('1804510000', '1804500000', 'City of Himamaylan', 1),
  ('1804511000', '1804500000', 'Hinigaran', 0),
  ('1804512000', '1804500000', 'Hinoba-an', 0),
  ('1804513000', '1804500000', 'Ilog', 0),
  ('1804514000', '1804500000', 'Isabela', 0),
  ('1804515000', '1804500000', 'City of Kabankalan', 1),
  ('1804516000', '1804500000', 'City of La Carlota', 1),
  ('1804517000', '1804500000', 'La Castellana', 0),
  ('1804518000', '1804500000', 'Manapla', 0),
  ('1804519000', '1804500000', 'Moises Padilla', 0),
  ('1804520000', '1804500000', 'Murcia', 0),
  ('1804521000', '1804500000', 'Pontevedra', 0),
  ('1804522000', '1804500000', 'Pulupandan', 0),
  ('1804523000', '1804500000', 'City of Sagay', 1),
  ('1804524000', '1804500000', 'City of San Carlos', 1),
  ('1804525000', '1804500000', 'San Enrique', 0),
  ('1804526000', '1804500000', 'City of Silay', 1),
  ('1804527000', '1804500000', 'City of Sipalay', 1),
  ('1804528000', '1804500000', 'City of Talisay', 1),
  ('1804529000', '1804500000', 'Toboso', 0),
  ('1804530000', '1804500000', 'Valladolid', 0);

INSERT IGNORE INTO ph_cities (city_code, area_code, city_name, is_city) VALUES
  ('1804531000', '1804500000', 'City of Victorias', 1),
  ('1804532000', '1804500000', 'Salvador Benedicto', 0),
  ('1804601000', '1804600000', 'Amlan', 0),
  ('1804602000', '1804600000', 'Ayungon', 0),
  ('1804603000', '1804600000', 'Bacong', 0),
  ('1804604000', '1804600000', 'City of Bais', 1),
  ('1804605000', '1804600000', 'Basay', 0),
  ('1804606000', '1804600000', 'City of Bayawan', 1),
  ('1804607000', '1804600000', 'Bindoy', 0),
  ('1804608000', '1804600000', 'City of Canlaon', 1),
  ('1804609000', '1804600000', 'Dauin', 0),
  ('1804610000', '1804600000', 'City of Dumaguete', 1),
  ('1804611000', '1804600000', 'City of Guihulngan', 1),
  ('1804612000', '1804600000', 'Jimalalud', 0),
  ('1804613000', '1804600000', 'La Libertad', 0),
  ('1804614000', '1804600000', 'Mabinay', 0),
  ('1804615000', '1804600000', 'Manjuyod', 0),
  ('1804616000', '1804600000', 'Pamplona', 0),
  ('1804617000', '1804600000', 'San Jose', 0),
  ('1804618000', '1804600000', 'Santa Catalina', 0),
  ('1804619000', '1804600000', 'Siaton', 0),
  ('1804620000', '1804600000', 'Sibulan', 0),
  ('1804621000', '1804600000', 'City of Tanjay', 1),
  ('1804622000', '1804600000', 'Tayasan', 0),
  ('1804623000', '1804600000', 'Valencia', 0),
  ('1804624000', '1804600000', 'Vallehermoso', 0),
  ('1804625000', '1804600000', 'Zamboanguita', 0),
  ('1806101000', '1806100000', 'Enrique Villanueva', 0),
  ('1806102000', '1806100000', 'Larena', 0),
  ('1806103000', '1806100000', 'Lazi', 0),
  ('1806104000', '1806100000', 'Maria', 0),
  ('1806105000', '1806100000', 'San Juan', 0),
  ('1806106000', '1806100000', 'Siquijor', 0),
  ('1830200000', '1804500000', 'City of Bacolod', 1),
  ('1900702000', '1900700000', 'City of Lamitan', 1),
  ('1900703000', '1900700000', 'Lantawan', 0),
  ('1900704000', '1900700000', 'Maluso', 0),
  ('1900705000', '1900700000', 'Sumisip', 0),
  ('1900706000', '1900700000', 'Tipo-Tipo', 0),
  ('1900707000', '1900700000', 'Tuburan', 0),
  ('1900708000', '1900700000', 'Akbar', 0),
  ('1900709000', '1900700000', 'Al-Barka', 0),
  ('1900710000', '1900700000', 'Hadji Mohammad Ajul', 0),
  ('1900711000', '1900700000', 'Ungkaya Pukan', 0),
  ('1900712000', '1900700000', 'Hadji Muhtamad', 0),
  ('1900713000', '1900700000', 'Tabuan-Lasa', 0),
  ('1903601000', '1903600000', 'Bacolod-Kalawi', 0),
  ('1903602000', '1903600000', 'Balabagan', 0),
  ('1903603000', '1903600000', 'Balindong', 0),
  ('1903604000', '1903600000', 'Bayang', 0),
  ('1903605000', '1903600000', 'Binidayan', 0),
  ('1903606000', '1903600000', 'Bubong', 0),
  ('1903607000', '1903600000', 'Butig', 0),
  ('1903609000', '1903600000', 'Ganassi', 0),
  ('1903610000', '1903600000', 'Kapai', 0),
  ('1903611000', '1903600000', 'Lumba-Bayabao', 0),
  ('1903612000', '1903600000', 'Lumbatan', 0),
  ('1903613000', '1903600000', 'Madalum', 0),
  ('1903614000', '1903600000', 'Madamba', 0),
  ('1903615000', '1903600000', 'Malabang', 0),
  ('1903616000', '1903600000', 'Marantao', 0),
  ('1903617000', '1903600000', 'City of Marawi', 1),
  ('1903618000', '1903600000', 'Masiu', 0),
  ('1903619000', '1903600000', 'Mulondo', 0),
  ('1903620000', '1903600000', 'Pagayawan', 0),
  ('1903621000', '1903600000', 'Piagapo', 0),
  ('1903622000', '1903600000', 'Poona Bayabao', 0),
  ('1903623000', '1903600000', 'Pualas', 0),
  ('1903624000', '1903600000', 'Ditsaan-Ramain', 0),
  ('1903625000', '1903600000', 'Saguiaran', 0),
  ('1903626000', '1903600000', 'Tamparan', 0),
  ('1903627000', '1903600000', 'Taraka', 0),
  ('1903628000', '1903600000', 'Tubaran', 0),
  ('1903629000', '1903600000', 'Tugaya', 0),
  ('1903630000', '1903600000', 'Wao', 0),
  ('1903631000', '1903600000', 'Marogong', 0),
  ('1903632000', '1903600000', 'Calanogas', 0),
  ('1903633000', '1903600000', 'Buadiposo-Buntong', 0),
  ('1903634000', '1903600000', 'Maguing', 0),
  ('1903635000', '1903600000', 'Picong', 0),
  ('1903636000', '1903600000', 'Lumbayanague', 0),
  ('1903637000', '1903600000', 'Amai Manabilang', 0),
  ('1903638000', '1903600000', 'Tagoloan II', 0),
  ('1903639000', '1903600000', 'Kapatagan', 0),
  ('1903640000', '1903600000', 'Sultan Dumalondong', 0),
  ('1903641000', '1903600000', 'Lumbaca-Unayan', 0),
  ('1907001000', '1907000000', 'Panglima Sugala', 0),
  ('1907002000', '1907000000', 'Bongao', 0),
  ('1907003000', '1907000000', 'Mapun', 0),
  ('1907004000', '1907000000', 'Simunul', 0),
  ('1907005000', '1907000000', 'Sitangkai', 0),
  ('1907006000', '1907000000', 'South Ubian', 0),
  ('1907007000', '1907000000', 'Tandubas', 0),
  ('1907008000', '1907000000', 'Turtle Islands', 0),
  ('1907009000', '1907000000', 'Languyan', 0),
  ('1907010000', '1907000000', 'Sapa-Sapa', 0),
  ('1907011000', '1907000000', 'Sibutu', 0),
  ('1908701000', '1908700000', 'Barira', 0),
  ('1908702000', '1908700000', 'Buldon', 0),
  ('1908703000', '1908700000', 'City of Cotabato', 1),
  ('1908704000', '1908700000', 'Datu Blah T. Sinsuat', 0),
  ('1908705000', '1908700000', 'Datu Odin Sinsuat', 0),
  ('1908706000', '1908700000', 'Kabuntalan', 0),
  ('1908707000', '1908700000', 'Matanog', 0),
  ('1908708000', '1908700000', 'Northern Kabuntalan', 0),
  ('1908709000', '1908700000', 'Parang', 0),
  ('1908710000', '1908700000', 'Sultan Kudarat', 0),
  ('1908711000', '1908700000', 'Sultan Mastura', 0),
  ('1908712000', '1908700000', 'Talitay', 0),
  ('1908713000', '1908700000', 'Upi', 0),
  ('1908801000', '1908800000', 'Ampatuan', 0),
  ('1908802000', '1908800000', 'Buluan', 0),
  ('1908803000', '1908800000', 'Datu Abdullah Sangki', 0),
  ('1908804000', '1908800000', 'Datu Anggal Midtimbang', 0),
  ('1908805000', '1908800000', 'Datu Hoffer Ampatuan', 0),
  ('1908806000', '1908800000', 'Datu Paglas', 0),
  ('1908807000', '1908800000', 'Datu Piang', 0),
  ('1908808000', '1908800000', 'Datu Salibo', 0),
  ('1908809000', '1908800000', 'Datu Saudi Ampatuan', 0),
  ('1908810000', '1908800000', 'Datu Unsay', 0),
  ('1908811000', '1908800000', 'Gen. S.K. Pendatun', 0),
  ('1908812000', '1908800000', 'Guindulungan', 0),
  ('1908813000', '1908800000', 'Mamasapano', 0),
  ('1908814000', '1908800000', 'Mangudadatu', 0),
  ('1908815000', '1908800000', 'Pagagawan', 0),
  ('1908816000', '1908800000', 'Pagalungan', 0),
  ('1908817000', '1908800000', 'Paglat', 0),
  ('1908818000', '1908800000', 'Pandag', 0),
  ('1908819000', '1908800000', 'Rajah Buayan', 0),
  ('1908820000', '1908800000', 'Shariff Aguak', 0),
  ('1908821000', '1908800000', 'Shariff Saydona Mustapha', 0),
  ('1908822000', '1908800000', 'South Upi', 0),
  ('1908823000', '1908800000', 'Sultan Sa Barongis', 0),
  ('1908824000', '1908800000', 'Talayan', 0),
  ('1999901000', '1999900000', 'Kapalawan', 0),
  ('1999902000', '1999900000', 'Old Kaabakan', 0),
  ('1999903000', '1999900000', 'Kadayangan', 0),
  ('1999904000', '1999900000', 'Nabalawag', 0),
  ('1999905000', '1999900000', 'Pahamuddin', 0),
  ('1999906000', '1999900000', 'Malidegao', 0),
  ('1999907000', '1999900000', 'Ligawasan', 0),
  ('1999908000', '1999900000', 'Tugunan', 0);

-- END PSGC DATA


-- -----------------------------------------------------------------------------
-- auth_tokens — one table for all three one-time links  (migration 005)
--
-- The RAW token goes in the email and is never written down. What is stored is
-- a SHA-256 of it, so a copy of this table is not a set of working links: an
-- attacker holding the database still cannot verify an address or reset a
-- password. The same reasoning as password_hash, applied to the thing that can
-- replace a password.
-- -----------------------------------------------------------------------------
CREATE TABLE auth_tokens (
  token_id     INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id      INT UNSIGNED NOT NULL,

  purpose      ENUM('email_verification','password_reset','email_change') NOT NULL,

  -- SHA-256 hex. Unique because a collision would let one link act on two
  -- accounts, and because the lookup is by hash.
  token_hash   CHAR(64) NOT NULL,

  -- Only for email_change: the address being proved, which is not yet the
  -- account's address. NULL for the other two purposes.
  target_email VARCHAR(190) NULL DEFAULT NULL,

  -- DEFAULT is named explicitly and is never used: token_issue() always
  -- supplies this value. Naming it is what suppresses the implicit
  -- ON UPDATE CURRENT_TIMESTAMP that the first bare TIMESTAMP column in a
  -- table is given, which would reset the expiry on every write to the row
  -- (migration 006).
  expires_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

  -- Set the moment it is spent. A used token is kept rather than deleted, so a
  -- replay can be recognised as a replay instead of as an unknown token.
  used_at      TIMESTAMP NULL DEFAULT NULL,

  created_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

  PRIMARY KEY (token_id),
  UNIQUE KEY uq_auth_tokens_hash (token_hash),
  KEY idx_auth_tokens_user_purpose (user_id, purpose),
  KEY idx_auth_tokens_expiry (expires_at),

  -- CASCADE: a token belongs to an account and means nothing without it.
  -- Unlike audit_logs, there is nothing here worth preserving afterwards.
  CONSTRAINT fk_auth_tokens_user
    FOREIGN KEY (user_id) REFERENCES users (user_id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- -----------------------------------------------------------------------------
-- auth_rate_limits — how often an unauthenticated stranger may ask  (005)
--
-- Different from the three-attempt account lock, which protects ONE account
-- from guessing. This protects the SYSTEM from somebody registering a thousand
-- accounts or using the password-reset form as a mailing service.
--
-- No foreign key and no domain meaning, so it is operational infrastructure
-- and, like schema_migrations, is deliberately not on the ERD.
--
-- The subject is a keyed hash, never a raw address or IP: the system needs to
-- count, not to know who.
-- -----------------------------------------------------------------------------
CREATE TABLE auth_rate_limits (
  rate_limit_id     INT UNSIGNED NOT NULL AUTO_INCREMENT,
  action            VARCHAR(40) NOT NULL,
  subject_hash      CHAR(64) NOT NULL,
  window_started_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  attempt_count     SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  updated_at        TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
                                          ON UPDATE CURRENT_TIMESTAMP,

  PRIMARY KEY (rate_limit_id),
  -- One row per action per subject. The insert-or-increment relies on this:
  -- two simultaneous requests cannot both create a row and both count 1.
  UNIQUE KEY uq_auth_rate_limits (action, subject_hash),
  KEY idx_auth_rate_limits_window (window_started_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- =============================================================================
-- Verification
--
-- Run after importing. Expect 17 tables — the 15 on the ERD plus
-- schema_migrations and auth_rate_limits — and a non-zero foreign key count.
-- =============================================================================

-- SELECT COUNT(*) AS tables_created
--   FROM information_schema.tables
--  WHERE table_schema = 'pawsandfound';

-- SELECT COUNT(*) AS foreign_keys
--   FROM information_schema.table_constraints
--  WHERE table_schema = 'pawsandfound' AND constraint_type = 'FOREIGN KEY';
