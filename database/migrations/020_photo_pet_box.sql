-- =============================================================================
-- 020 — Where the pet is in each photo (V2, 5 Dec 2026)
--
-- ADDED
--   report_images.pet_box    "x,y,width,height" as fractions of the photo,
--   revision_images.pet_box  from the pet detector that runs in the reporter's
--                            browser (src/utils/petDetector.js); NULL when it
--                            found nothing or did not run
--
-- The visual comparison crops each photo to this box before comparing it, so
-- it sees the animal rather than the room (docs/v2/evaluation/README.md,
-- 5 Dec 2026: top-1 12/18 -> 14/18 on the Commons set). A photo without a box
-- is compared whole, as before. Duplicate-photo checks still use the whole file.
--
-- DEPLOYMENT: after 019, WITH the code. Safe to run twice.
-- =============================================================================

SET NAMES utf8mb4;

SET @have := (SELECT COUNT(*) FROM information_schema.columns
               WHERE table_schema = DATABASE() AND table_name = 'report_images' AND column_name = 'pet_box');
SET @sql := IF(@have = 0,
  'ALTER TABLE report_images ADD COLUMN pet_box VARCHAR(40) NULL AFTER phash',
  'SELECT 1');
PREPARE statement FROM @sql;
EXECUTE statement;
DEALLOCATE PREPARE statement;

SET @have := (SELECT COUNT(*) FROM information_schema.columns
               WHERE table_schema = DATABASE() AND table_name = 'revision_images' AND column_name = 'pet_box');
SET @sql := IF(@have = 0,
  'ALTER TABLE revision_images ADD COLUMN pet_box VARCHAR(40) NULL AFTER alt_text',
  'SELECT 1');
PREPARE statement FROM @sql;
EXECUTE statement;
DEALLOCATE PREPARE statement;
