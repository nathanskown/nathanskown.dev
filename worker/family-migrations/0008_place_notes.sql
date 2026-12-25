-- Short present-day notes for places ("Then and now" on a person's page). General reference about a place,
-- never about a person. Inserts no family data; the notes are loaded from outside this public repository.
CREATE TABLE IF NOT EXISTS place_notes (
  place_id TEXT PRIMARY KEY REFERENCES places (place_id) ON DELETE CASCADE,
  today    TEXT NOT NULL CHECK (length(trim(today)) BETWEEN 1 AND 400),
  source   TEXT NOT NULL CHECK (length(trim(source)) > 0)
);
