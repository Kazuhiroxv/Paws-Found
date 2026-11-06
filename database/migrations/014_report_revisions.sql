-- =============================================================================
-- 014 — report revisions and private photographs (V2 Phase 1)
--
-- V1 let a reporter change a PUBLISHED report with no second look: the edit
-- went straight to the public page and into matching. V2 replaces that with a
-- reviewed revision (docs/v2/PHASE1.md, "Report revisions"):
--
--   published report -> owner changes a fact -> pending revision
--   the approved version stays public, searchable and matched
--   a Pet Coordinator approves (the revision becomes the report) or rejects it
--
-- ADDED
--   pet_reports.content_version   1, 2, 3 ... one more each time approved
--                                 content changes. A revision records the
--                                 version it was written against, and is only
--                                 approved while that is still the version.
--   report_revisions              one row per proposed change, kept for good:
--                                 who, when, what (proposed_changes), and the
--                                 decision. At most one pending per report.
--   revision_images               photographs added in a revision. Stored
--                                 OUTSIDE the public uploads folder until the
--                                 revision is approved.
--   report_images.is_public       whether the file is in the public uploads
--                                 folder (1) or in private storage (0). A
--                                 report's own photographs are private until
--                                 it is first published.
--   notifications.notification_type + revision_submitted, revision_approved,
--                                 revision_rejected
--   audit_logs.action             + report_revision_reviewed
--
-- WHY JSON FOR proposed_changes. A revision holds only the fields the owner
-- changed, in the API's own names, validated by the same report_validated()
-- that filing uses — and validated again when it is approved. Nothing ever
-- searches or matches on it: matching reads pet_reports, which only an
-- approval writes. Mirroring all twenty report and location columns as
-- nullable copies would make "not changed" and "changed to empty"
-- indistinguishable and double the places a new field must be added.
--
-- WHY NO DATABASE-ENFORCED "ONE PENDING". MySQL refuses a generated column
-- whose base column carries a cascading foreign key, which is how the
-- uniqueness would have been expressed. Every write to a report's revisions
-- takes a row lock on the report first (SELECT ... FOR UPDATE), so two
-- requests cannot both find "no pending revision" and both insert one.
--
-- Existing data: every report starts at content_version 1 with no revisions;
-- every existing photograph is public (is_public = 1), as it is today.
-- Nothing is invented for the past.
--
-- DEPLOYMENT: after 013, WITH the code (old code ignores the new columns, but
-- would publish edits directly, which is what this replaces).
--
-- Safe to run twice. Run with the character-set flag:
--   mysql ... --default-character-set=utf8mb4 pawsandfound < 014_report_revisions.sql
-- =============================================================================

SET NAMES utf8mb4;

-- pet_reports.content_version
SET @missing := (SELECT COUNT(*) = 0 FROM information_schema.COLUMNS
                  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pet_reports'
                    AND COLUMN_NAME = 'content_version');
SET @sql := IF(@missing,
  'ALTER TABLE pet_reports ADD COLUMN content_version INT UNSIGNED NOT NULL DEFAULT 1 AFTER publication_status',
  'DO 0');
PREPARE statement FROM @sql; EXECUTE statement; DEALLOCATE PREPARE statement;

-- report_images.is_public
SET @missing := (SELECT COUNT(*) = 0 FROM information_schema.COLUMNS
                  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'report_images'
                    AND COLUMN_NAME = 'is_public');
SET @sql := IF(@missing,
  'ALTER TABLE report_images ADD COLUMN is_public BOOLEAN NOT NULL DEFAULT TRUE AFTER is_primary_photo',
  'DO 0');
PREPARE statement FROM @sql; EXECUTE statement; DEALLOCATE PREPARE statement;

CREATE TABLE IF NOT EXISTS report_revisions (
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

CREATE TABLE IF NOT EXISTS revision_images (
  revision_image_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  revision_id       INT UNSIGNED NOT NULL,
  file_name         VARCHAR(64)  NOT NULL,       -- generated: 32 hex characters + .webp
  alt_text          VARCHAR(180)     NULL,
  uploaded_at       TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,

  PRIMARY KEY (revision_image_id),
  CONSTRAINT fk_revision_images_revision
    FOREIGN KEY (revision_id) REFERENCES report_revisions (revision_id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  KEY idx_revision_images_revision (revision_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE notifications
  MODIFY notification_type ENUM('match_suggested','verification_requested','staff_reviewed',
                                'match_confirmed','match_rejected','report_updated',
                                'status_changed','pet_returned','report_flagged',
                                'report_submitted','report_published','report_rejected',
                                'report_removed',
                                'revision_submitted','revision_approved','revision_rejected') NOT NULL;

ALTER TABLE audit_logs
  MODIFY action ENUM('login','login_failed','account_locked','account_unlocked',
                     'logout','register','role_changed','account_suspended',
                     'account_reinstated',
                     'report_status_changed','match_decided',
                     'moderation_resolved','category_changed',
                     'email_verified','email_change_completed',
                     'password_reset',
                     'report_reviewed','report_removed',
                     'admin_level_changed',
                     'report_revision_reviewed') NOT NULL;

INSERT INTO schema_migrations (version) VALUES ('014')
  ON DUPLICATE KEY UPDATE version = version;
