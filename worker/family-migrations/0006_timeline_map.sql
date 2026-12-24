-- Timeline and map for the private family archive. Tables and triggers only: this
-- migration inserts no family data. Places and events arrive later from
-- tools/family_import/family_timeline_import.py, run locally after merge.

CREATE TABLE places (
  place_id      TEXT PRIMARY KEY CHECK (length(trim(place_id)) > 0),
  display_name  TEXT NOT NULL CHECK (length(trim(display_name)) > 0),
  level         TEXT NOT NULL CHECK (level IN ('town', 'county', 'state', 'country')),
  region        TEXT,
  country       TEXT,
  lat           REAL NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lon           REAL NOT NULL CHECK (lon BETWEEN -180 AND 180),
  approved      INTEGER NOT NULL CHECK (approved IN (0, 1))
);

-- raw is the place string after spacing and case are normalised.
CREATE TABLE place_aliases (
  raw           TEXT PRIMARY KEY CHECK (length(trim(raw)) > 0),
  place_id      TEXT NOT NULL REFERENCES places (place_id),
  approved      INTEGER NOT NULL CHECK (approved IN (0, 1))
);

-- A bio-extracted place may be imported only after a person marks the row approved.
CREATE TABLE bio_place_approvals (
  approval_id   TEXT PRIMARY KEY CHECK (length(trim(approval_id)) > 0),
  person_id     TEXT NOT NULL REFERENCES persons (id) ON DELETE CASCADE,
  kind          TEXT NOT NULL CHECK (kind IN ('birth', 'marriage', 'death', 'burial', 'immigration', 'census', 'residence', 'naturalization', 'military', 'origin')),
  date_text     TEXT,
  place_raw     TEXT,
  review_status TEXT NOT NULL CHECK (review_status = 'approved'),
  source        TEXT NOT NULL CHECK (length(trim(source)) > 0)
);

CREATE TABLE life_events (
  id            TEXT PRIMARY KEY CHECK (length(trim(id)) > 0),
  person_id     TEXT NOT NULL REFERENCES persons (id) ON DELETE CASCADE,
  spouse_id     TEXT REFERENCES persons (id) ON DELETE SET NULL,
  kind          TEXT NOT NULL CHECK (kind IN ('birth', 'marriage', 'death', 'burial', 'immigration', 'census', 'residence', 'naturalization', 'military', 'origin')),
  date_text     TEXT,
  year          INTEGER CHECK (year IS NULL OR year BETWEEN 1000 AND 2100),
  month         INTEGER CHECK (month IS NULL OR month BETWEEN 1 AND 12),
  day           INTEGER CHECK (day IS NULL OR day BETWEEN 1 AND 31),
  precision     TEXT NOT NULL CHECK (precision IN ('day', 'month', 'year', 'about', 'before', 'after', 'range', 'unknown')),
  place_id      TEXT REFERENCES places (place_id),
  origin        TEXT NOT NULL CHECK (origin IN ('structured', 'bio_reviewed')),
  status        TEXT NOT NULL CHECK (status IN ('confirmed', 'unconfirmed')),
  source        TEXT NOT NULL CHECK (length(trim(source)) > 0)
);
CREATE INDEX life_events_person ON life_events (person_id);
CREATE INDEX life_events_place ON life_events (place_id);
CREATE INDEX life_events_year ON life_events (year);

CREATE TRIGGER life_events_no_living_ins BEFORE INSERT ON life_events
  WHEN (SELECT is_living FROM persons WHERE id = NEW.person_id) <> 0
    OR (NEW.spouse_id IS NOT NULL AND (SELECT is_living FROM persons WHERE id = NEW.spouse_id) <> 0)
  BEGIN SELECT RAISE(ABORT, 'no life events for living people'); END;
CREATE TRIGGER life_events_no_living_upd BEFORE UPDATE ON life_events
  WHEN (SELECT is_living FROM persons WHERE id = NEW.person_id) <> 0
    OR (NEW.spouse_id IS NOT NULL AND (SELECT is_living FROM persons WHERE id = NEW.spouse_id) <> 0)
  BEGIN SELECT RAISE(ABORT, 'no life events for living people'); END;
CREATE TRIGGER persons_living_no_events BEFORE UPDATE OF is_living ON persons
  WHEN NEW.is_living = 1 AND EXISTS (
    SELECT 1 FROM life_events WHERE person_id = NEW.id OR spouse_id = NEW.id
  )
  BEGIN SELECT RAISE(ABORT, 'no life events for living people'); END;

CREATE TRIGGER life_events_place_approved_ins BEFORE INSERT ON life_events
  WHEN NEW.place_id IS NOT NULL AND IFNULL((SELECT approved FROM places WHERE place_id = NEW.place_id), 0) <> 1
  BEGIN SELECT RAISE(ABORT, 'place is not approved'); END;
CREATE TRIGGER life_events_place_approved_upd BEFORE UPDATE ON life_events
  WHEN NEW.place_id IS NOT NULL AND IFNULL((SELECT approved FROM places WHERE place_id = NEW.place_id), 0) <> 1
  BEGIN SELECT RAISE(ABORT, 'place is not approved'); END;

CREATE TRIGGER life_events_bio_approved_ins BEFORE INSERT ON life_events
  WHEN NEW.origin = 'bio_reviewed' AND NOT EXISTS (
    SELECT 1 FROM bio_place_approvals a
    WHERE a.person_id = NEW.person_id AND a.kind = NEW.kind
      AND IFNULL(a.date_text, '') = IFNULL(NEW.date_text, '')
      AND a.review_status = 'approved'
  )
  BEGIN SELECT RAISE(ABORT, 'bio-reviewed place is not approved'); END;
CREATE TRIGGER life_events_bio_approved_upd BEFORE UPDATE ON life_events
  WHEN NEW.origin = 'bio_reviewed' AND NOT EXISTS (
    SELECT 1 FROM bio_place_approvals a
    WHERE a.person_id = NEW.person_id AND a.kind = NEW.kind
      AND IFNULL(a.date_text, '') = IFNULL(NEW.date_text, '')
      AND a.review_status = 'approved'
  )
  BEGIN SELECT RAISE(ABORT, 'bio-reviewed place is not approved'); END;

-- Barbara Gassman's death and burial places stay off the timeline and the map.
CREATE TRIGGER life_events_barbara_ins BEFORE INSERT ON life_events
  WHEN NEW.person_id = 'barbara-gassman' AND NEW.kind IN ('death', 'burial') AND NEW.place_id IS NOT NULL
  BEGIN SELECT RAISE(ABORT, 'barbara-gassman death and burial places are excluded'); END;
CREATE TRIGGER life_events_barbara_upd BEFORE UPDATE ON life_events
  WHEN NEW.person_id = 'barbara-gassman' AND NEW.kind IN ('death', 'burial') AND NEW.place_id IS NOT NULL
  BEGIN SELECT RAISE(ABORT, 'barbara-gassman death and burial places are excluded'); END;

-- Emma Hoech's Pin Oak burial place is held out for now.
CREATE TRIGGER life_events_emma_pin_oak_ins BEFORE INSERT ON life_events
  WHEN NEW.person_id = 'emma-hoech' AND NEW.kind = 'burial' AND NEW.place_id IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM places p
      WHERE p.place_id = NEW.place_id
        AND (lower(p.display_name) LIKE '%pin oak%' OR lower(p.place_id) LIKE '%pin-oak%' OR lower(p.place_id) LIKE '%pinoak%')
    )
  BEGIN SELECT RAISE(ABORT, 'emma-hoech Pin Oak burial place is excluded'); END;
CREATE TRIGGER life_events_emma_pin_oak_upd BEFORE UPDATE ON life_events
  WHEN NEW.person_id = 'emma-hoech' AND NEW.kind = 'burial' AND NEW.place_id IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM places p
      WHERE p.place_id = NEW.place_id
        AND (lower(p.display_name) LIKE '%pin oak%' OR lower(p.place_id) LIKE '%pin-oak%' OR lower(p.place_id) LIKE '%pinoak%')
    )
  BEGIN SELECT RAISE(ABORT, 'emma-hoech Pin Oak burial place is excluded'); END;
