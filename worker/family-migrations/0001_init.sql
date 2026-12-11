-- Private family archive (/family/). D1 database "family", binding FAMILY_DB in wrangler.jsonc.
-- Apply with: npx wrangler d1 migrations apply family --remote
-- No real family data lives in git: rows come only from tools/family_import, run locally.
-- D1 always enforces the foreign keys below.


-- One row per person. Living people carry only names, birth year, branch and the required status/source:
-- there is no place column here at all, and bio/death are refused for them by the CHECK below.
CREATE TABLE persons (
  id            TEXT PRIMARY KEY CHECK (id GLOB '[a-z0-9]*' AND id NOT GLOB '*[^a-z0-9-]*' AND length(id) BETWEEN 2 AND 64),
  given_name    TEXT NOT NULL CHECK (length(trim(given_name)) > 0),
  maiden_name   TEXT,               -- surname at birth
  married_name  TEXT,
  birth_year    INTEGER CHECK (birth_year IS NULL OR birth_year BETWEEN 1000 AND 2100),
  death_date    TEXT,               -- 'YYYY', 'YYYY-MM' or 'YYYY-MM-DD'
  is_living     INTEGER NOT NULL CHECK (is_living IN (0, 1)),
  branch        TEXT NOT NULL CHECK (length(trim(branch)) > 0),
  bio           TEXT,
  status        TEXT NOT NULL CHECK (status IN ('confirmed', 'unconfirmed')),
  source        TEXT NOT NULL CHECK (length(trim(source)) > 0),
  updated_at    TEXT NOT NULL,
  CHECK (is_living = 0 OR (death_date IS NULL AND bio IS NULL))
);
CREATE INDEX persons_branch ON persons (branch);

-- Places exist only for people who have died. A living person can never get a row here (triggers below), and a
-- person with a row here can never be marked living.
CREATE TABLE deceased_places (
  person_id     TEXT PRIMARY KEY REFERENCES persons (id) ON DELETE CASCADE,
  birth_place   TEXT,
  death_place   TEXT,
  burial_place  TEXT
);
CREATE TRIGGER deceased_places_ins BEFORE INSERT ON deceased_places
  WHEN (SELECT is_living FROM persons WHERE id = NEW.person_id) <> 0
  BEGIN SELECT RAISE(ABORT, 'no place fields for living people'); END;
CREATE TRIGGER deceased_places_upd BEFORE UPDATE ON deceased_places
  WHEN (SELECT is_living FROM persons WHERE id = NEW.person_id) <> 0
  BEGIN SELECT RAISE(ABORT, 'no place fields for living people'); END;
CREATE TRIGGER persons_living_no_places BEFORE UPDATE OF is_living ON persons
  WHEN NEW.is_living = 1 AND EXISTS (SELECT 1 FROM deceased_places WHERE person_id = NEW.id)
  BEGIN SELECT RAISE(ABORT, 'no place fields for living people'); END;

-- 'parent': person_a is a parent of person_b. 'spouse' and 'sibling' are stored once, with person_a < person_b.
CREATE TABLE relationships (
  person_a      TEXT NOT NULL REFERENCES persons (id) ON DELETE CASCADE,
  person_b      TEXT NOT NULL REFERENCES persons (id) ON DELETE CASCADE,
  type          TEXT NOT NULL CHECK (type IN ('parent', 'spouse', 'sibling')),
  status        TEXT NOT NULL CHECK (status IN ('confirmed', 'unconfirmed')),
  source        TEXT NOT NULL CHECK (length(trim(source)) > 0),
  updated_at    TEXT NOT NULL,
  PRIMARY KEY (person_a, person_b, type),
  CHECK (person_a <> person_b),
  CHECK (type = 'parent' OR person_a < person_b)
);
CREATE INDEX relationships_b ON relationships (person_b);

-- A photo, document or clipping. The id is taken from the original file's contents, so importing the same file
-- twice (or under two people) gives one item. R2 keys never contain names: items/<id>/original.<ext>, items/<id>/thumb.webp
CREATE TABLE items (
  id            TEXT PRIMARY KEY CHECK (length(id) = 16 AND id NOT GLOB '*[^0-9a-f]*'),
  type          TEXT NOT NULL CHECK (type IN ('photo', 'document', 'clipping')),
  title         TEXT NOT NULL CHECK (length(trim(title)) > 0),
  date          TEXT,
  caption       TEXT,
  mime          TEXT NOT NULL CHECK (mime IN ('image/jpeg', 'image/png', 'application/pdf')),
  r2_original   TEXT NOT NULL,
  r2_thumb      TEXT,
  status        TEXT NOT NULL CHECK (status IN ('confirmed', 'unconfirmed')),
  source        TEXT NOT NULL CHECK (length(trim(source)) > 0),
  updated_at    TEXT NOT NULL
);

CREATE TABLE item_people (
  item_id       TEXT NOT NULL REFERENCES items (id) ON DELETE CASCADE,
  person_id     TEXT NOT NULL REFERENCES persons (id) ON DELETE CASCADE,
  PRIMARY KEY (item_id, person_id)
);
CREATE INDEX item_people_person ON item_people (person_id);

-- Wrong-password counter for the login page: one row per hashed visitor key, plus one shared row for everyone.
CREATE TABLE login_throttle (
  k             TEXT PRIMARY KEY,
  n             INTEGER NOT NULL,
  window_start  INTEGER NOT NULL
);
