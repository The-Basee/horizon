//! One file with everything, to change computer. It is a SQLite database with one more table, `backup_info`.

use std::path::{Path, PathBuf};
use std::time::{Duration, UNIX_EPOCH};
use std::{fs, io};

use rusqlite::{Connection, OpenFlags, backup};
use serde::Serialize;
use specta::Type;

use super::{Db, DbError, FILE, connect, migrate};

const ENDING: &str = ".horizonbackup";
/// SQL that runs by itself. Horizon has none in its data: in a file of somebody else, reading it could never end, and a
/// restore would keep it.
const FOREIGN: &str = "SELECT EXISTS (SELECT 1 FROM sqlite_schema WHERE type IN ('view', 'trigger') OR sql LIKE '%VIRTUAL%')";

/// A file that is there to be restored.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
pub struct Backup {
    pub name: String,
    /// Milliseconds since 1970.
    // a JavaScript number holds a date exactly, but the export refuses every 64-bit integer
    #[specta(type = u32)]
    pub created_at: i64,
    pub projects: u32,
    /// Why it cannot be restored.
    pub problem: Option<String>,
}

#[derive(Debug, thiserror::Error)]
pub enum BackupError {
    #[error("this backup is not there any more")]
    NotFound,
    #[error("this file is not a backup of Horizon")]
    NotABackup,
    #[error("this backup is damaged: nothing was changed")]
    Damaged,
    #[error(transparent)]
    Db(#[from] DbError),
}

impl From<rusqlite::Error> for BackupError {
    fn from(error: rusqlite::Error) -> Self {
        DbError::from(error).into()
    }
}

impl From<io::Error> for BackupError {
    fn from(error: io::Error) -> Self {
        DbError::from(error).into()
    }
}

/// Writes everything in a new file of this folder. The app can be used at the same time.
///
/// # Errors
/// The error of the disk or of the database.
pub fn make(db: &Db, folder: &Path) -> Result<Backup, BackupError> {
    write(&db.lock(), folder, "horizon")
}

/// The backups in these folders, the newest first. A file that cannot be restored is there too, with its problem.
///
/// # Errors
/// When a folder cannot be read.
pub fn list(folders: &[PathBuf]) -> Result<Vec<Backup>, BackupError> {
    let mut backups: Vec<_> = files(folders)?
        .iter()
        .map(|path| {
            read(path).unwrap_or_else(|error| Backup {
                name: name(path),
                created_at: date_of(path),
                projects: 0,
                problem: Some(error.to_string()),
            })
        })
        .collect();
    backups.sort_by_key(|backup| std::cmp::Reverse(backup.created_at));
    Ok(backups)
}

/// Replaces everything by the backup that has this name in these folders. What was there is kept as a backup in `kept`.
///
/// # Errors
/// Nothing is changed then.
pub fn restore(db: &Db, name: &str, folders: &[PathBuf], kept: &Path) -> Result<(), BackupError> {
    let path = files(folders)?
        .into_iter()
        .find(|path| self::name(path) == name)
        .ok_or(BackupError::NotFound)?;

    // checked and upgraded on a copy: the last step has nothing left that can fail
    fs::create_dir_all(kept)?;
    let work = tempfile::tempdir_in(kept)?;
    let copy = work.path().join(FILE);
    fs::copy(&path, &copy)?;
    read(&copy)?;
    let source = connect(work.path(), migrate::MIGRATIONS)?;
    let answer: String = source.query_row("PRAGMA integrity_check(1)", [], |row| row.get(0))?;
    if answer != "ok" {
        return Err(BackupError::Damaged);
    }
    source.execute_batch("DROP TABLE backup_info")?;

    let mut live = db.lock();
    // without one column of ours, the app would open on data that it cannot read
    if columns(&source)? != columns(&live)? {
        return Err(BackupError::NotABackup);
    }
    write(&live, kept, "before-restore")?;
    // one transaction: after a power cut, either the old data or the new one is complete
    backup::Backup::new(&source, &mut live)?.run_to_completion(
        i32::MAX,
        Duration::from_millis(50),
        None,
    )?;
    Ok(())
}

/// The columns of every table. Not the SQL text: another version of SQLite can write it in another way.
fn columns(connection: &Connection) -> rusqlite::Result<Vec<String>> {
    connection
        .prepare(
            "SELECT concat_ws(' ', t.name, c.name, c.type, c.\"notnull\", c.pk)
             FROM sqlite_schema t, pragma_table_info(t.name) c WHERE t.type = 'table' ORDER BY 1",
        )?
        .query_map([], |row| row.get(0))?
        .collect()
}

/// Written under another name first, so that a stop in the middle never looks like a good backup.
fn write(connection: &Connection, folder: &Path, start: &str) -> Result<Backup, BackupError> {
    fs::create_dir_all(folder)?;
    let work = tempfile::tempdir_in(folder)?;
    let unfinished = work.path().join(FILE);
    let target = unfinished
        .to_str()
        .ok_or_else(|| io::Error::from(io::ErrorKind::InvalidFilename))?;
    connection.execute("VACUUM INTO ?1", [target])?;

    let copy = Connection::open(&unfinished)?;
    copy.execute_batch(
        "CREATE TABLE backup_info (app_version TEXT NOT NULL, created_at INTEGER NOT NULL, projects INTEGER NOT NULL) STRICT",
    )?;
    copy.execute(
        "INSERT INTO backup_info SELECT ?1, ?2, count(*) FROM projects WHERE deleted_at IS NULL",
        (env!("CARGO_PKG_VERSION"), crate::projects::now()),
    )?;
    let date: String = copy.query_row(
        "SELECT strftime('%Y-%m-%d-%H%M%S', 'now', 'localtime')",
        [],
        |row| row.get(0),
    )?;
    copy.close().map_err(|(_, error)| error)?;

    let path = (1..)
        .map(|n| match n {
            1 => folder.join(format!("{start}-{date}{ENDING}")),
            n => folder.join(format!("{start}-{date}-{n}{ENDING}")),
        })
        .find(|path| !path.exists())
        .ok_or(BackupError::NotFound)?;
    fs::rename(&unfinished, &path)?;
    read(&path)
}

/// What a backup says about itself. It is never written to.
fn read(path: &Path) -> Result<Backup, BackupError> {
    let file = Connection::open_with_flags(path, OpenFlags::SQLITE_OPEN_READ_ONLY)?;
    if file.query_row(FOREIGN, [], |row| row.get(0))? {
        return Err(BackupError::NotABackup);
    }
    let info = file.query_row("SELECT created_at, projects FROM backup_info", [], |row| {
        Ok(Backup {
            name: name(path),
            created_at: row.get(0)?,
            projects: row.get(1)?,
            problem: None,
        })
    });
    let info = info.map_err(|error| match DbError::from(error) {
        DbError::Damaged => BackupError::Damaged,
        _ => BackupError::NotABackup,
    })?;
    migrate::version(&file, migrate::MIGRATIONS)?;
    Ok(info)
}

fn files(folders: &[PathBuf]) -> io::Result<Vec<PathBuf>> {
    let mut files = Vec::new();
    for folder in folders.iter().filter(|folder| folder.is_dir()) {
        for entry in fs::read_dir(folder)? {
            let path = entry?.path();
            if path.is_file() && name(&path).ends_with(ENDING) {
                files.push(path);
            }
        }
    }
    Ok(files)
}

fn name(path: &Path) -> String {
    path.file_name()
        .unwrap_or_default()
        .to_string_lossy()
        .into_owned()
}

fn date_of(path: &Path) -> i64 {
    fs::metadata(path)
        .and_then(|file| file.modified())
        .ok()
        .and_then(|date| date.duration_since(UNIX_EPOCH).ok())
        .map_or(0, |date| date.as_millis() as i64)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::document;
    use crate::model::ItemId;
    use crate::ops::{Actor, read_diagram};
    use crate::projects::{self, Template};

    struct Bench {
        db: Db,
        folders: Vec<PathBuf>,
        kept: PathBuf,
        _root: tempfile::TempDir,
    }

    impl Bench {
        fn new() -> Self {
            let root = tempfile::tempdir().unwrap();
            let kept = root.path().join("data/backups");
            Self {
                db: Db::open(&root.path().join("data")).unwrap(),
                folders: vec![root.path().join("downloads"), kept.clone()],
                kept,
                _root: root,
            }
        }

        fn make(&self) -> Backup {
            make(&self.db, &self.folders[0]).unwrap()
        }

        fn restore(&self, name: &str) -> Result<(), BackupError> {
            restore(&self.db, name, &self.folders, &self.kept)
        }

        fn names(&self) -> Vec<String> {
            let projects = projects::list(&self.db).unwrap();
            projects.into_iter().map(|project| project.name).collect()
        }

        fn add(&self, name: &str) -> projects::ProjectSummary {
            projects::create(&self.db, name, Some(Template::Rag)).unwrap()
        }
    }

    #[test]
    fn round_trip() {
        let old = Bench::new();
        let project = old.add("Shop");
        let text = "é\r\n no end";
        let base = document::read(&old.db, project.id).unwrap().unwrap().hash;
        document::save(
            &old.db,
            project.id,
            text.to_owned(),
            Some(&base),
            &Actor::User,
        )
        .unwrap();
        let picture = ItemId::new();
        old.db
            .write(|t| {
                t.execute(
                    "INSERT INTO assets (id, project_id, name, mime, data_light, sha256)
                     VALUES (?1, ?2, 'Logo', 'image/svg+xml', x'0001', 'abc')",
                    [picture.to_string(), project.id.to_string()],
                )
                .map_err(DbError::from)
            })
            .unwrap();
        projects::delete(&old.db, old.add("In the trash").id).unwrap();
        let backup = old.make();
        assert_eq!((backup.projects, backup.problem), (1, None));

        // another computer
        let new = Bench::new();
        new.add("Example");
        fs::create_dir_all(&new.folders[0]).unwrap();
        fs::copy(
            old.folders[0].join(&backup.name),
            new.folders[0].join("moved.horizonbackup"),
        )
        .unwrap();
        new.restore("moved.horizonbackup").unwrap();

        assert_eq!(new.names(), ["Shop"]);
        assert_eq!(projects::list_trash(&new.db).unwrap().len(), 1);
        let document = document::read(&new.db, project.id).unwrap().unwrap();
        assert_eq!(document.markdown, text);
        assert_eq!(
            read_diagram(&new.db, project.diagram_id).unwrap(),
            read_diagram(&old.db, project.diagram_id).unwrap()
        );
        let bytes: Vec<u8> = new
            .db
            .read(|db| Ok(db.query_row("SELECT data_light FROM assets", [], |row| row.get(0))?))
            .unwrap();
        assert_eq!(bytes, [0, 1]);
        // it can be used and opened again as any other data
        new.add("After");
        let folder = new.kept.parent().unwrap().to_owned();
        let Bench { db, _root, .. } = new;
        drop(db);
        assert_eq!(
            projects::list(&Db::open(&folder).unwrap()).unwrap().len(),
            2
        );
    }

    #[test]
    fn a_restore_by_mistake_can_be_taken_back() {
        let bench = Bench::new();
        let empty = bench.make();
        bench.add("Work");

        bench.restore(&empty.name).unwrap();
        assert_eq!(bench.names(), [""; 0]);
        let backups = list(&bench.folders).unwrap();
        let kept = backups
            .iter()
            .find(|backup| backup.name.starts_with("before-restore"))
            .unwrap();
        assert_eq!(kept.projects, 1);
        bench.restore(&kept.name).unwrap();

        assert_eq!(bench.names(), ["Work"]);
        // nothing unfinished is left
        assert_eq!(fs::read_dir(&bench.kept).unwrap().count(), 2);
    }

    #[test]
    fn damaged_refused() {
        let bench = Bench::new();
        bench.add("Work");
        let folder = &bench.folders[0];
        let good = fs::read(folder.join(bench.make().name)).unwrap();
        let mut bad = good.clone();
        let middle = bad.len() / 4;
        bad[middle..middle * 3].fill(0x5a);
        fs::write(folder.join("bad.horizonbackup"), bad).unwrap();
        fs::write(folder.join("cut.horizonbackup"), &good[..good.len() / 2]).unwrap();
        fs::write(folder.join("text.horizonbackup"), "hello").unwrap();
        Connection::open(folder.join("other.horizonbackup"))
            .unwrap()
            .execute_batch("CREATE TABLE t (x)")
            .unwrap();

        for name in ["bad", "cut", "text", "other", "../data/horizon.db", "gone"] {
            let error = bench.restore(&format!("{name}.horizonbackup")).unwrap_err();
            let is_right = match name {
                "other" => matches!(error, BackupError::NotABackup),
                "bad" | "cut" | "text" => matches!(
                    error,
                    BackupError::Damaged | BackupError::Db(DbError::Damaged)
                ),
                _ => matches!(error, BackupError::NotFound),
            };
            assert!(is_right, "{name}: {error:?}");
        }

        assert_eq!(bench.names(), ["Work"]);
        let backups = list(&bench.folders).unwrap();
        let text = backups.iter().find(|b| b.name.starts_with("text")).unwrap();
        assert!(text.problem.is_some());
    }

    #[test]
    fn sql_of_somebody_else_is_never_run() {
        let bench = Bench::new();
        bench.add("Work");
        let folder = &bench.folders[0];
        let good = folder.join(bench.make().name);
        for (name, sql) in [
            (
                // to list it would never end
                "view",
                "DROP TABLE backup_info; CREATE VIEW backup_info AS
                 WITH RECURSIVE n(x) AS (SELECT 1 UNION ALL SELECT x FROM n)
                 SELECT max(x) AS created_at, 1 AS projects FROM n",
            ),
            (
                "trigger",
                "CREATE TRIGGER t AFTER INSERT ON projects BEGIN DELETE FROM projects; END",
            ),
        ] {
            let name = format!("{name}.horizonbackup");
            fs::copy(&good, folder.join(&name)).unwrap();
            let file = Connection::open(folder.join(&name)).unwrap();
            file.execute_batch(sql).unwrap();
            drop(file);

            let backups = list(&bench.folders).unwrap();
            let listed = backups.iter().find(|b| b.name == name).unwrap();
            assert!(listed.problem.is_some());
            assert!(matches!(bench.restore(&name), Err(BackupError::NotABackup)));
        }
        assert_eq!(bench.names(), ["Work"]);
    }

    /// Found by random input.
    #[test]
    fn a_backup_without_a_column_of_ours_is_refused() {
        let bench = Bench::new();
        bench.add("Work");
        let name = bench.make().name;
        Connection::open(bench.folders[0].join(&name))
            .unwrap()
            .execute_batch("ALTER TABLE projects RENAME COLUMN last_opened_at TO other")
            .unwrap();

        assert!(matches!(bench.restore(&name), Err(BackupError::NotABackup)));
        assert_eq!(bench.names(), ["Work"]);
    }

    #[test]
    fn newer_refused_and_older_is_upgraded() {
        let bench = Bench::new();
        let backup = bench.make();
        bench.add("Work");
        let path = bench.folders[0].join(&backup.name);
        let version = |sql: &str| Connection::open(&path).unwrap().execute_batch(sql).unwrap();

        version("PRAGMA user_version = 999");
        assert!(matches!(
            bench.restore(&backup.name),
            Err(BackupError::Db(DbError::TooNew { found: 999, .. }))
        ));
        assert_eq!(bench.names(), ["Work"]);

        // as the first version of the app made it
        version(
            "DROP TABLE drawings;
             DROP TABLE cloud_icons;
             DROP INDEX assets_hash;
             ALTER TABLE assets DROP COLUMN category;
             ALTER TABLE components DROP COLUMN size;
            PRAGMA user_version = 1;
             ALTER TABLE projects DROP COLUMN view;
             ALTER TABLE projects DROP COLUMN document_width;
             ALTER TABLE projects DROP COLUMN refreshes_table;
             DROP INDEX document_versions_project;
             CREATE INDEX document_versions_project ON document_versions (project_id, created_at);",
        );
        bench.restore(&backup.name).unwrap();
        assert_eq!(bench.names(), [""; 0]);
        let live: u32 = bench
            .db
            .read(|db| Ok(db.query_row("PRAGMA user_version", [], |row| row.get(0))?))
            .unwrap();
        assert_eq!(live as usize, migrate::MIGRATIONS.len());
    }
}
