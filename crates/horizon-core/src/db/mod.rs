//! `horizon.db`: opening it, upgrading it and running SQL in it. Only the app opens it.

pub mod backup;
pub(crate) mod diagram;
mod migrate;
#[cfg(test)]
mod tests;

use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard, PoisonError};
use std::{fs, io, time::Duration};

use rusqlite::{Connection, ErrorCode, Transaction, TransactionBehavior, config::DbConfig};

pub use migrate::last_backup;

const FILE: &str = "horizon.db";

/// Why the database could not be opened, read or written.
#[derive(Debug, thiserror::Error)]
pub enum DbError {
    #[error("this data was made by a newer version of Horizon: update the app to open it")]
    TooNew { found: u32, supported: u32 },
    /// At opening, the file was put aside under another name. `last_backup` gives the copy to propose.
    #[error("the data file is damaged")]
    Damaged,
    #[error("the disk is full: nothing was saved")]
    DiskFull,
    #[error("the data file cannot be written")]
    ReadOnly,
    /// The data is as it was before. `backup` is empty when there was no data yet.
    #[error("the data could not be upgraded: nothing was changed")]
    UpgradeFailed {
        backup: Option<PathBuf>,
        source: Box<DbError>,
    },
    #[error("the data folder cannot be used")]
    Folder(#[from] io::Error),
    #[error("the data could not be read or written")]
    Other(#[source] rusqlite::Error),
}

impl From<rusqlite::Error> for DbError {
    fn from(error: rusqlite::Error) -> Self {
        match error.sqlite_error_code() {
            Some(ErrorCode::DatabaseCorrupt | ErrorCode::NotADatabase) => Self::Damaged,
            Some(ErrorCode::DiskFull) => Self::DiskFull,
            Some(ErrorCode::ReadOnly) => Self::ReadOnly,
            _ => Self::Other(error),
        }
    }
}

/// The open database: one connection, used by one caller at a time.
#[derive(Debug)]
pub struct Db {
    connection: Mutex<Connection>,
}

impl Db {
    /// Opens `horizon.db` in this folder, creates it when it is missing and upgrades it when it is old.
    ///
    /// # Errors
    /// `TooNew` leaves the file as it is. `Damaged` renames it, so that the next opening starts empty.
    /// `UpgradeFailed` changes nothing.
    pub fn open(folder: &Path) -> Result<Self, DbError> {
        Self::open_with(folder, migrate::MIGRATIONS)
    }

    fn open_with(folder: &Path, migrations: &[&str]) -> Result<Self, DbError> {
        fs::create_dir_all(folder)?;
        // some systems let everyone read the folders of a person
        #[cfg(unix)]
        fs::set_permissions(folder, std::os::unix::fs::PermissionsExt::from_mode(0o700))?;
        match connect(folder, migrations) {
            Ok(connection) => Ok(Self {
                connection: Mutex::new(connection),
            }),
            Err(DbError::Damaged) => {
                put_aside(folder)?;
                Err(DbError::Damaged)
            }
            Err(error) => Err(error),
        }
    }

    /// Runs `work` in one transaction: all of it is on the disk when this returns, or nothing is.
    ///
    /// # Errors
    /// The error of `work`, or `DiskFull`, `ReadOnly` and the others when SQLite refuses.
    pub fn write<T, E: From<DbError>>(
        &self,
        work: impl FnOnce(&Transaction) -> Result<T, E>,
    ) -> Result<T, E> {
        let mut connection = self.lock();
        let transaction = connection
            .transaction_with_behavior(TransactionBehavior::Immediate)
            .map_err(DbError::from)?;
        let answer = work(&transaction)?;
        transaction.commit().map_err(DbError::from)?;
        Ok(answer)
    }

    /// # Errors
    /// The error of `work`.
    pub fn read<T>(
        &self,
        work: impl FnOnce(&Connection) -> Result<T, DbError>,
    ) -> Result<T, DbError> {
        work(&self.lock())
    }

    /// A caller that panicked left no half change: its transaction was cancelled on the way out.
    fn lock(&self) -> MutexGuard<'_, Connection> {
        self.connection
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
    }
}

fn connect(folder: &Path, migrations: &[&str]) -> Result<Connection, DbError> {
    let mut connection = Connection::open(folder.join(FILE))?;
    connection.busy_timeout(Duration::from_secs(5))?;
    // until the version is known, closing the file must not write into it
    connection.set_db_config(DbConfig::SQLITE_DBCONFIG_NO_CKPT_ON_CLOSE, true)?;
    let version = migrate::version(&connection, migrations)?;
    connection.set_db_config(DbConfig::SQLITE_DBCONFIG_NO_CKPT_ON_CLOSE, false)?;

    connection.execute_batch(
        "PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA foreign_keys = ON;",
    )?;
    migrate::upgrade(&mut connection, folder, version, migrations)?;
    Ok(connection)
}

/// Renames a damaged database with the two files SQLite keeps beside it. Nothing is deleted.
fn put_aside(folder: &Path) -> io::Result<()> {
    let name = (1..)
        .map(|n| format!("horizon-damaged-{n}.db"))
        .find(|name| !folder.join(name).exists())
        .unwrap_or_else(|| "horizon-damaged.db".to_owned());
    for ending in ["-wal", "-shm", ""] {
        let from = folder.join(format!("{FILE}{ending}"));
        if from.exists() {
            fs::rename(from, folder.join(format!("{name}{ending}")))?;
        }
    }
    Ok(())
}
