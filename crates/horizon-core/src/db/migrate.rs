//! Upgrades. The version of a database is the number of migrations it has had, kept in `user_version`.

use std::path::{Path, PathBuf};
use std::{fs, io};

use rusqlite::{Connection, MAIN_DB, TransactionBehavior};

use super::DbError;

/// In order. A released file is never edited: add one.
pub(super) const MIGRATIONS: &[&str] = &[
    include_str!("../../migrations/0001_init.sql"),
    include_str!("../../migrations/0002_document_versions_index.sql"),
    include_str!("../../migrations/0003_batches_from_a_file.sql"),
    include_str!("../../migrations/0004_view_of_a_project.sql"),
    include_str!("../../migrations/0005_drawings.sql"),
    include_str!("../../migrations/0006_layouts_of_the_history.sql"),
    include_str!("../../migrations/0007_icons_from_a_zip.sql"),
    include_str!("../../migrations/0008_refreshed_table.sql"),
    include_str!("../../migrations/0009_size_of_a_logo.sql"),
];

const BACKUPS: &str = "backups";
const KEPT_BACKUPS: usize = 3;

/// The version of this database, when the app knows it.
pub(super) fn version(connection: &Connection, migrations: &[&str]) -> Result<usize, DbError> {
    let found: u32 = connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    // reads the first page of the content: a damaged file is found here and not later
    connection.query_row("SELECT count(*) FROM sqlite_schema", [], |_| Ok(()))?;
    if found as usize > migrations.len() {
        return Err(DbError::TooNew {
            found,
            supported: migrations.len() as u32,
        });
    }
    Ok(found as usize)
}

/// Applies the missing migrations in one transaction, after a copy of what is there.
pub(super) fn upgrade(
    connection: &mut Connection,
    folder: &Path,
    version: usize,
    migrations: &[&str],
) -> Result<(), DbError> {
    if version == migrations.len() {
        return Ok(());
    }
    let backup = if version > 0 {
        Some(back_up(connection, &folder.join(BACKUPS), version)?)
    } else {
        None
    };
    apply(connection, version, migrations).map_err(|error| DbError::UpgradeFailed {
        backup,
        source: Box::new(error),
    })
}

fn apply(connection: &mut Connection, version: usize, migrations: &[&str]) -> Result<(), DbError> {
    let transaction = connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
    for migration in &migrations[version..] {
        transaction.execute_batch(migration)?;
    }
    transaction.pragma_update(None, "user_version", migrations.len() as u32)?;
    transaction.commit()?;
    Ok(())
}

/// Written under another name first, so that a stop in the middle never looks like a good copy.
fn back_up(connection: &Connection, folder: &Path, version: usize) -> Result<PathBuf, DbError> {
    fs::create_dir_all(folder)?;
    let date: String =
        connection.query_row("SELECT strftime('%Y%m%dT%H%M%f', 'now')", [], |row| {
            row.get(0)
        })?;
    let path = folder.join(format!("horizon-v{version}-{date}.db"));
    let unfinished = folder.join("unfinished.tmp");
    connection.backup(MAIN_DB, &unfinished, None::<fn(_)>)?;
    fs::rename(&unfinished, &path)?;

    let copies = backups(folder)?;
    for old in copies.iter().rev().skip(KEPT_BACKUPS) {
        fs::remove_file(old)?;
    }
    Ok(path)
}

/// The copies made before upgrades, the oldest first.
fn backups(folder: &Path) -> io::Result<Vec<PathBuf>> {
    let mut copies = Vec::new();
    for entry in fs::read_dir(folder)? {
        let path = entry?.path();
        let age = path
            .file_name()
            .and_then(|name| name.to_str())
            .and_then(|name| name.strip_prefix("horizon-v")?.strip_suffix(".db"))
            .and_then(|name| name.split_once('-'))
            .and_then(|(version, date)| Some((date.to_owned(), version.parse::<usize>().ok()?)));
        if let Some(age) = age {
            copies.push((age, path));
        }
    }
    copies.sort();
    Ok(copies.into_iter().map(|(_, path)| path).collect())
}

/// The newest copy in the data folder, to propose when the database is damaged.
#[must_use]
pub fn last_backup(folder: &Path) -> Option<PathBuf> {
    backups(&folder.join(BACKUPS)).ok()?.pop()
}
