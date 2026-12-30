//! Writing `kit.db`.

use std::path::Path;

use rusqlite::{Connection, params};

use crate::kit::Icon;

/// `rowid` is written in the order of the packs, so the same sources give the same file.
const TABLES: &str = "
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
);";

/// Writes a new database. The file must not exist.
///
/// # Errors
/// When the file cannot be written.
pub fn write(file: &Path, icons: &[Icon]) -> rusqlite::Result<()> {
    let mut db = Connection::open(file)?;
    let transaction = db.transaction()?;
    transaction.execute_batch(TABLES)?;
    {
        let mut asset = transaction.prepare(
            "INSERT INTO assets (key, pack, category, name, aliases, data_light, data_dark, background, source, licence, terms_url)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
        )?;
        let mut renamed =
            transaction.prepare("INSERT INTO renamed (old_key, key) VALUES (?1, ?2)")?;
        for icon in icons {
            let entry = icon.entry;
            asset.execute(params![
                entry.key,
                icon.pack,
                entry.category,
                entry.name,
                // one on each line: an alias can have spaces
                entry.aliases.join("\n"),
                icon.light.as_bytes(),
                icon.dark.as_ref().map(String::as_bytes),
                icon.background.as_str(),
                entry.source,
                entry.licence,
                entry.terms_url,
            ])?;
            for old in &entry.renamed_from {
                renamed.execute([old, &entry.key])?;
            }
        }
    }
    transaction.execute("INSERT INTO assets_fts (assets_fts) VALUES ('rebuild')", [])?;
    transaction.commit()?;
    db.close().map_err(|(_, error)| error)
}
