-- The tables of `kit.db`. The tests of the search in `horizon-core` read this file too.
CREATE TABLE packs (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  has_trademarks INTEGER NOT NULL
) STRICT;
CREATE TABLE assets (
  key TEXT PRIMARY KEY,
  pack TEXT NOT NULL,
  category TEXT NOT NULL,
  name TEXT NOT NULL,
  aliases TEXT NOT NULL,
  data_light BLOB NOT NULL,
  data_dark BLOB,
  background TEXT NOT NULL CHECK (background IN ('none', 'light', 'dark')),
  source TEXT NOT NULL,
  licence TEXT NOT NULL,
  terms_url TEXT
) STRICT;
CREATE TABLE renamed (
  old_key TEXT PRIMARY KEY,
  key TEXT NOT NULL REFERENCES assets
) STRICT;
CREATE VIRTUAL TABLE assets_fts USING fts5 (
  name, aliases, category, content='assets', tokenize='unicode61 remove_diacritics 2'
);
