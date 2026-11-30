-- =============================================================================
-- 017 — Web Push subscriptions (V2, decision D14)
--
-- ADDED
--   push_subscriptions  one row per browser that turned on "Alerts on this
--                       device": its push service endpoint and the account.
--                       No browser keys and no message content are stored:
--                       pushes are empty, and the service worker fetches the
--                       newest unread notification from the API itself.
--
-- DEPLOYMENT: after 016. Old code ignores the new table. Safe to run twice.
-- =============================================================================

SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS push_subscriptions (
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

INSERT INTO schema_migrations (version) VALUES ('017')
  ON DUPLICATE KEY UPDATE version = version;
