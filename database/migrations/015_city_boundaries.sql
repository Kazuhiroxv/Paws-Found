-- =============================================================================
-- 015 — city and municipality boundaries for place suggestions (V2 Phase 2C)
--
-- The report form now works in both directions:
--   choose a city      -> the map moves to it (center_lat, center_lng)
--   drop a map pin     -> the form suggests the city it falls in (boundary)
-- A suggestion is only ever offered; the reporter confirms it, and PSGC codes
-- stay the authority for the place (docs/v2/DECISIONS.md, location rule 6).
--
-- ADDED
--   ph_city_boundaries   one row per city or municipality in ph_cities: a
--                        simplified boundary (about 100 m), its bounding box,
--                        and a centre to point the map at. A centre is never
--                        stored or shown as where anything happened.
--
-- WHY A BOUNDING BOX AND NO SPATIAL INDEX. A spatial index is declared
-- differently on MySQL (SRID 0) and MariaDB (no SRID attribute), and MySQL
-- ignores one on a column without an SRID. With 1,642 rows, an ordinary
-- index on the box narrows a lookup to a handful of candidates, and
-- ST_Contains decides among them, the same SQL on every engine.
--
-- DATA. This migration creates the table only. Its rows come from
-- database/reference/ph_city_boundaries.sql (philippines-json-maps v1.1.0,
-- PSGC 3rd quarter 2026; boundaries NAMRIA and PSA via OCHA, CC BY-IGO),
-- loaded separately because it is 2 MB:
--   mysql ... --default-character-set=utf8mb4 pawsandfound < database/reference/ph_city_boundaries.sql
-- Until it is loaded the form simply offers no suggestions.
--
-- DEPLOYMENT: after 014. Old code ignores the table.
-- Safe to run twice.
-- =============================================================================

SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS ph_city_boundaries (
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

INSERT INTO schema_migrations (version) VALUES ('015')
  ON DUPLICATE KEY UPDATE version = version;
