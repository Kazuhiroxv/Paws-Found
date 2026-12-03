-- =============================================================================
-- 019 — SMS alerts, simulated until a provider is paid for (V2, D16, 3 Dec 2026)
--
-- ADDED
--   users.sms_alerts   off by default; the person turns it on, with a number
--   sms_messages       every text sent to an account, or simulated: the last
--                      four digits, the words and whether it really left
--
-- While no SMS provider is configured, nothing leaves the server: each
-- message is stored as 'simulated' and the person can read it on Profile.
--
-- DEPLOYMENT: after 018, WITH the code. Safe to run twice.
-- =============================================================================

SET NAMES utf8mb4;

SET @have := (SELECT COUNT(*) FROM information_schema.columns
               WHERE table_schema = DATABASE() AND table_name = 'users' AND column_name = 'sms_alerts');
SET @sql := IF(@have = 0,
  'ALTER TABLE users ADD COLUMN sms_alerts BOOLEAN NOT NULL DEFAULT FALSE AFTER notify_staff',
  'SELECT 1');
PREPARE statement FROM @sql;
EXECUTE statement;
DEALLOCATE PREPARE statement;

CREATE TABLE IF NOT EXISTS sms_messages (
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

INSERT INTO schema_migrations (version) VALUES ('019')
  ON DUPLICATE KEY UPDATE version = version;
