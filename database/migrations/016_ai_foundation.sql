-- =============================================================================
-- 016 — AI foundation, image fingerprints and embeddings (V2 Phase 3)
--
-- AI SUGGESTS; PEOPLE DECIDE (docs/v2/DECISIONS.md, "Rules every AI feature
-- must keep"). Nothing here stores an AI answer as a fact about a pet: a
-- suggestion becomes report data only when the reporter puts it in the form.
--
-- ADDED
--   ai_requests       one row per AI call: feature, provider, model, prompt
--                     version, outcome, latency. No prompts, no images, no
--                     answers: enough to reproduce and to count, nothing
--                     private.
--   ai_cache          a validated answer, by the hash of exactly what was
--                     asked (model, prompt version, input). The same photo
--                     asked about twice costs one call.
--   image_embeddings  one vector per report photograph per model, with the
--                     hash of the image it came from, so an unchanged photo
--                     is never embedded twice and a changed one is redone.
--   report_images     content_sha256 (exact copy) and phash (a 64-bit, hex
--                     difference hash: near copy) for the duplicate warning.
--
-- Vectors are little-endian float32 in VARBINARY, compared in PHP after the
-- matching gates (decision D8; measured in Phase 0 E).
--
-- DEPLOYMENT: after 015. Old code ignores the new tables and columns.
-- Safe to run twice.
-- =============================================================================

SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS ai_requests (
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

CREATE TABLE IF NOT EXISTS ai_cache (
  request_hash   CHAR(64)     NOT NULL,
  feature        VARCHAR(30)  NOT NULL,
  model          VARCHAR(60)  NOT NULL,
  prompt_version VARCHAR(20)  NOT NULL,
  response_json  MEDIUMTEXT   NOT NULL,   -- the validated answer only
  created_at     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,

  PRIMARY KEY (request_hash),
  KEY idx_ai_cache_age (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS image_embeddings (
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

-- Fingerprints. Added one column at a time behind a check, so a second run
-- does nothing (MySQL has no ADD COLUMN IF NOT EXISTS; MariaDB does).
SET @have := (SELECT COUNT(*) FROM information_schema.columns
               WHERE table_schema = DATABASE() AND table_name = 'report_images' AND column_name = 'content_sha256');
SET @sql := IF(@have = 0,
  'ALTER TABLE report_images ADD COLUMN content_sha256 CHAR(64) NULL AFTER is_public,
                             ADD COLUMN phash CHAR(16) NULL AFTER content_sha256,
                             ADD KEY idx_images_sha (content_sha256)',
  'SELECT 1');
PREPARE statement FROM @sql;
EXECUTE statement;
DEALLOCATE PREPARE statement;

INSERT INTO schema_migrations (version) VALUES ('016')
  ON DUPLICATE KEY UPDATE version = version;
