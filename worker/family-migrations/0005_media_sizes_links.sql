-- A viewing copy (longest side 1600px) for each image, so item pages load fast; the original stays for download.
ALTER TABLE items ADD COLUMN r2_view TEXT;

-- Outbound links in the archive's text, checked a few at a time by the daily cron. "dead" is set only after two
-- failed checks in a row (404, 410, no answer, or a server error); sites that refuse scripts (401, 403, 429) count as fine.
CREATE TABLE link_checks (
  url         TEXT PRIMARY KEY CHECK (url LIKE 'http://%' OR url LIKE 'https://%'),
  status      INTEGER,
  fails       INTEGER NOT NULL DEFAULT 0,
  dead        INTEGER NOT NULL DEFAULT 0 CHECK (dead IN (0, 1)),
  checked_at  TEXT
);
