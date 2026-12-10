-- display_name: the name exactly as the researcher's export writes it (women under their surname at birth, the
-- married surname in parentheses). sex: as recorded in the export, used only to word relationships
-- ("great-aunt", "3rd great-grandmother"); NULL when not recorded.
ALTER TABLE persons ADD COLUMN display_name TEXT CHECK (display_name IS NULL OR length(trim(display_name)) > 0);
ALTER TABLE persons ADD COLUMN sex TEXT CHECK (sex IS NULL OR sex IN ('male', 'female'));

-- Context that belongs to no one person: research notes (text) and links. Replaced in full on each import.
CREATE TABLE context (
  id          TEXT PRIMARY KEY CHECK (length(id) = 16 AND id NOT GLOB '*[^0-9a-f]*'),
  kind        TEXT NOT NULL CHECK (kind IN ('note', 'link')),
  title       TEXT NOT NULL CHECK (length(trim(title)) > 0),
  body        TEXT,
  url         TEXT CHECK (url IS NULL OR url LIKE 'https://%' OR url LIKE 'http://%'),
  date        TEXT,
  status      TEXT NOT NULL CHECK (status IN ('confirmed', 'unconfirmed')),
  source      TEXT NOT NULL CHECK (length(trim(source)) > 0),
  updated_at  TEXT NOT NULL,
  CHECK ((kind = 'note' AND body IS NOT NULL) OR (kind = 'link' AND url IS NOT NULL))
);
