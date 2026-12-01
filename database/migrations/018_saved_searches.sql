-- =============================================================================
-- 018 — Saved searches: "tell me about new reports like this" (V2, 1 Dec 2026)
--
-- ADDED
--   saved_searches            up to five per account: Explore filters that a
--                             newly published report is checked against
--   notifications.notification_type + search_alert
--
-- When a Pet Coordinator publishes a report, every saved search it fits
-- (except the reporter's own) gets an in-app notification, and a push where
-- alerts on a device are on (D14). Only fields every published report shows
-- are compared; nothing private.
--
-- DEPLOYMENT: after 017, WITH the code. Safe to run twice.
-- =============================================================================

SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS saved_searches (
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

ALTER TABLE notifications
  MODIFY notification_type ENUM('match_suggested','verification_requested','staff_reviewed',
                                'match_confirmed','match_rejected','report_updated',
                                'status_changed','pet_returned','report_flagged',
                                'report_submitted','report_published','report_rejected',
                                'report_removed',
                                'revision_submitted','revision_approved','revision_rejected',
                                'search_alert') NOT NULL;

INSERT INTO schema_migrations (version) VALUES ('018')
  ON DUPLICATE KEY UPDATE version = version;
