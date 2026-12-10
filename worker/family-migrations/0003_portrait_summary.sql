-- A short plain-language summary and a portrait photo for each person, both written by the researcher.
-- Like bio, neither is allowed for living people (living people show only names, birth year and relationships).
ALTER TABLE persons ADD COLUMN summary TEXT;
ALTER TABLE persons ADD COLUMN portrait TEXT REFERENCES items (id) ON DELETE SET NULL;

CREATE TRIGGER persons_living_no_summary_ins BEFORE INSERT ON persons
  WHEN NEW.is_living = 1 AND (NEW.summary IS NOT NULL OR NEW.portrait IS NOT NULL)
  BEGIN SELECT RAISE(ABORT, 'no summary or portrait for living people'); END;
CREATE TRIGGER persons_living_no_summary_upd BEFORE UPDATE ON persons
  WHEN NEW.is_living = 1 AND (NEW.summary IS NOT NULL OR NEW.portrait IS NOT NULL)
  BEGIN SELECT RAISE(ABORT, 'no summary or portrait for living people'); END;
