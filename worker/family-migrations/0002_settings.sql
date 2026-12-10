-- Archive settings: which person the big tree on /family/ is drawn around (their four grandparents become the four
-- family-line filters). The value is set with wrangler on the live database, never written in git.
CREATE TABLE settings (
  key    TEXT PRIMARY KEY CHECK (key IN ('root_person')),
  value  TEXT NOT NULL CHECK (length(trim(value)) > 0)
);
