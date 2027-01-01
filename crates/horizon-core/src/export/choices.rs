//! What the person chose for the last picture.

use serde::{Deserialize, Serialize};
use specta::Type;

use super::Format;
use crate::db::{Db, DbError};
use crate::settings;

const KEY: &str = "export_choices";

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
pub struct Choices {
    pub format: Format,
    /// Of a PNG: 1, 2 or 3 pixels for each one of the canvas.
    pub size: u8,
    /// The night sky behind the diagram, or nothing.
    pub has_sky: bool,
}

impl Default for Choices {
    fn default() -> Self {
        Self {
            format: Format::Png,
            size: 2,
            has_sky: true,
        }
    }
}

/// The last ones, or the first ones when nothing was chosen yet.
///
/// # Errors
/// When the database cannot be read.
pub fn last(db: &Db) -> Result<Choices, DbError> {
    db.read(|db| Ok(settings::read(db, KEY)?.unwrap_or_default()))
}

/// # Errors
/// When the database cannot be written.
pub fn remember(db: &Db, choices: &Choices) -> Result<(), DbError> {
    let choices = Choices {
        size: choices.size.clamp(1, 3),
        ..choices.clone()
    };
    db.write(|db| settings::write(db, KEY, &choices))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn remembers_choices() {
        let folder = tempfile::tempdir().unwrap();
        let db = Db::open(folder.path()).unwrap();
        assert_eq!(last(&db).unwrap(), Choices::default());

        let chosen = Choices {
            format: Format::Pdf,
            size: 9,
            has_sky: false,
        };
        remember(&db, &Choices::default()).unwrap();
        remember(&db, &chosen).unwrap();
        drop(db);

        let db = Db::open(folder.path()).unwrap();
        assert_eq!(last(&db).unwrap(), Choices { size: 3, ..chosen });
    }
}
