//! What the app remembers that belongs to no project.

use rusqlite::{Connection, OptionalExtension};
use serde::{Serialize, de::DeserializeOwned};

use crate::db::DbError;

/// `None` when it was never written, or when another version of the app wrote something else.
pub(crate) fn read<T: DeserializeOwned>(db: &Connection, key: &str) -> Result<Option<T>, DbError> {
    let saved: Option<String> = db
        .prepare_cached("SELECT value FROM settings WHERE key = ?1")?
        .query_row([key], |row| row.get(0))
        .optional()?;
    Ok(saved.and_then(|saved| serde_json::from_str(&saved).ok()))
}

pub(crate) fn write(db: &Connection, key: &str, value: &impl Serialize) -> Result<(), DbError> {
    let value = serde_json::json!(value).to_string();
    db.prepare_cached(
        "INSERT INTO settings (key, value) VALUES (?1, ?2)
           ON CONFLICT (key) DO UPDATE SET value = excluded.value",
    )?
    .execute([key, &value])?;
    Ok(())
}
