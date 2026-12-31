use std::env;
use std::io::{BufRead, BufReader};
use std::process::{Command, Stdio};

use super::*;

const PEOPLE: &str = "CREATE TABLE people (name TEXT NOT NULL) STRICT;";
const PETS: &str = "CREATE TABLE pets (name TEXT NOT NULL) STRICT;";
const BROKEN: &str = "CREATE TABLE half (name TEXT) STRICT; INSERT INTO nowhere VALUES (1);";

fn folder() -> tempfile::TempDir {
    tempfile::tempdir().unwrap()
}

fn number(db: &Db, sql: &str) -> i64 {
    db.read(|c| Ok(c.query_row(sql, [], |row| row.get(0))?))
        .unwrap()
}

fn run(db: &Db, sql: &str) -> Result<(), DbError> {
    db.write(|t| Ok(t.execute_batch(sql)?))
}

fn copies(folder: &Path) -> usize {
    fs::read_dir(folder.join("backups")).map_or(0, Iterator::count)
}

#[test]
fn creates_latest() {
    let folder = folder();

    let db = Db::open(&folder.path().join("new")).unwrap();

    assert_eq!(
        number(&db, "PRAGMA user_version"),
        migrate::MIGRATIONS.len() as i64
    );
    assert_eq!(number(&db, "SELECT count(*) FROM projects"), 0);
    assert_eq!(copies(&folder.path().join("new")), 0);
}

#[cfg(unix)]
#[test]
fn only_the_person_can_read_the_folder() {
    use std::os::unix::fs::PermissionsExt;
    let folder = folder();
    fs::set_permissions(folder.path(), fs::Permissions::from_mode(0o755)).unwrap();

    let _db = Db::open(folder.path()).unwrap();

    let mode = folder.path().metadata().unwrap().permissions().mode();
    assert_eq!(mode & 0o777, 0o700);
}

#[test]
fn foreign_keys_on() {
    let folder = folder();
    let db = Db::open(folder.path()).unwrap();

    assert_eq!(number(&db, "PRAGMA foreign_keys"), 1);
    assert_eq!(number(&db, "PRAGMA synchronous"), 2);
    assert_eq!(number(&db, "PRAGMA busy_timeout"), 5000);
    let mode: String = db
        .read(|c| Ok(c.query_row("PRAGMA journal_mode", [], |row| row.get(0))?))
        .unwrap();
    assert_eq!(mode, "wal");
}

#[test]
fn deleting_a_project_deletes_all_it_holds() {
    let folder = folder();
    let db = Db::open(folder.path()).unwrap();
    run(
        &db,
        "INSERT INTO projects (id, name, created_at, updated_at) VALUES ('p', 'P', 0, 0);
         INSERT INTO diagrams (id, project_id) VALUES ('d', 'p');
         INSERT INTO items VALUES ('g', 'd', 'group'), ('h', 'd', 'group'), ('c', 'd', 'component');
         INSERT INTO groups (id, diagram_id, parent_id, name) VALUES ('g', 'd', NULL, 'G'), ('h', 'd', 'g', 'H');
         INSERT INTO components (id, diagram_id, group_id, name) VALUES ('c', 'd', 'h', 'C');
         INSERT INTO connections (id, diagram_id, source_id, target_id) VALUES ('x', 'd', 'c', 'g');",
    )
    .unwrap();

    run(&db, "DELETE FROM projects").unwrap();

    for table in ["diagrams", "items", "groups", "components", "connections"] {
        assert_eq!(
            number(&db, &format!("SELECT count(*) FROM {table}")),
            0,
            "{table}"
        );
    }
}

#[test]
fn every_fk_has_index() {
    let folder = folder();
    let db = Db::open(folder.path()).unwrap();

    let missing: Vec<String> = db
        .read(|c| {
            let mut statement = c.prepare(
                "SELECT t.name || '.' || f.\"from\"
                 FROM sqlite_schema t, pragma_foreign_key_list(t.name) f
                 WHERE t.type = 'table' AND NOT EXISTS (
                   SELECT 1 FROM pragma_index_list(t.name) l, pragma_index_info(l.name) i
                   WHERE i.seqno = 0 AND i.name = f.\"from\")",
            )?;
            let rows = statement.query_map([], |row| row.get(0))?;
            Ok(rows.collect::<Result<_, _>>()?)
        })
        .unwrap();

    assert_eq!(missing, Vec::<String>::new());
}

#[test]
fn fts5_available() {
    let folder = folder();
    let db = Db::open(folder.path()).unwrap();

    run(
        &db,
        "CREATE VIRTUAL TABLE words USING fts5(word); INSERT INTO words VALUES ('redis');",
    )
    .unwrap();

    assert_eq!(
        number(&db, "SELECT count(*) FROM words WHERE words MATCH 'red*'"),
        1
    );
}

#[test]
fn upgrade_keeps_the_data() {
    let folder = folder();
    let db = Db::open_with(folder.path(), &[PEOPLE]).unwrap();
    run(&db, "INSERT INTO people VALUES ('Ada')").unwrap();
    drop(db);

    let db = Db::open_with(folder.path(), &[PEOPLE, PETS]).unwrap();

    assert_eq!(number(&db, "PRAGMA user_version"), 2);
    assert_eq!(number(&db, "SELECT count(*) FROM people"), 1);
    assert_eq!(number(&db, "SELECT count(*) FROM pets"), 0);
}

#[test]
fn upgrade_is_atomic() {
    let folder = folder();
    let db = Db::open_with(folder.path(), &[PEOPLE]).unwrap();
    run(&db, "INSERT INTO people VALUES ('Ada')").unwrap();
    drop(db);

    let error = Db::open_with(folder.path(), &[PEOPLE, PETS, BROKEN]).unwrap_err();

    let DbError::UpgradeFailed {
        backup: Some(backup),
        ..
    } = error
    else {
        panic!("{error:?}");
    };
    assert_eq!(last_backup(folder.path()), Some(backup));
    let db = Db::open_with(folder.path(), &[PEOPLE]).unwrap();
    assert_eq!(number(&db, "SELECT count(*) FROM people"), 1);
    assert_eq!(number(&db, "SELECT count(*) FROM sqlite_schema"), 1);
}

#[test]
fn backup_before_upgrade() {
    let folder = folder();
    let db = Db::open_with(folder.path(), &[PEOPLE]).unwrap();
    run(&db, "INSERT INTO people VALUES ('Ada')").unwrap();
    drop(db);

    Db::open_with(folder.path(), &[PEOPLE, PETS]).unwrap();

    let copy = Connection::open(last_backup(folder.path()).unwrap()).unwrap();
    let read = |sql| copy.query_row(sql, [], |row| row.get::<_, i64>(0)).unwrap();
    assert_eq!(read("PRAGMA user_version"), 1);
    assert_eq!(read("SELECT count(*) FROM people"), 1);
}

#[test]
fn keeps_last_three_backups() {
    let folder = folder();
    let tables: Vec<String> = (0..12)
        .map(|n| format!("CREATE TABLE t{n} (x TEXT) STRICT;"))
        .collect();
    let migrations: Vec<&str> = tables.iter().map(String::as_str).collect();

    for version in 1..=migrations.len() {
        Db::open_with(folder.path(), &migrations[..version]).unwrap();
    }

    assert_eq!(copies(folder.path()), 3);
    let last = last_backup(folder.path()).unwrap();
    assert!(last.to_str().unwrap().contains("horizon-v11-"), "{last:?}");
}

#[test]
fn refuses_newer() {
    let folder = folder();
    drop(Db::open_with(folder.path(), &[PEOPLE, PETS]).unwrap());
    let before = fs::read(folder.path().join(FILE)).unwrap();

    let error = Db::open_with(folder.path(), &[PEOPLE]).unwrap_err();

    assert!(matches!(
        error,
        DbError::TooNew {
            found: 2,
            supported: 1
        }
    ));
    assert!(error.to_string().contains("update the app"));
    assert_eq!(fs::read(folder.path().join(FILE)).unwrap(), before);
}

#[test]
fn damaged_is_renamed() {
    let folder = folder();
    let bytes = b"this is not a database, but it was the work of someone".repeat(100);
    fs::write(folder.path().join(FILE), &bytes).unwrap();

    let error = Db::open(folder.path()).unwrap_err();

    assert!(matches!(error, DbError::Damaged), "{error:?}");
    assert_eq!(
        fs::read(folder.path().join("horizon-damaged-1.db")).unwrap(),
        bytes
    );
    Db::open(folder.path()).unwrap();
}

#[test]
fn a_full_disk_changes_nothing() {
    let folder = folder();
    let db = Db::open_with(folder.path(), &[PEOPLE]).unwrap();
    db.read(|c| Ok(c.execute_batch("PRAGMA max_page_count = 1")?))
        .unwrap();

    let error = run(
        &db,
        "INSERT INTO people VALUES ('Ada'); INSERT INTO people VALUES (hex(zeroblob(100000)));",
    )
    .unwrap_err();

    assert!(matches!(error, DbError::DiskFull), "{error:?}");
    assert_eq!(number(&db, "SELECT count(*) FROM people"), 0);
    run(&db, "INSERT INTO people VALUES ('Grace')").unwrap();
}

#[test]
fn a_file_that_cannot_be_written_says_so() {
    let folder = folder();
    let db = Db::open_with(folder.path(), &[PEOPLE]).unwrap();
    db.read(|c| Ok(c.execute_batch("PRAGMA query_only = ON")?))
        .unwrap();

    let error = run(&db, "INSERT INTO people VALUES ('Ada')").unwrap_err();

    assert!(matches!(error, DbError::ReadOnly), "{error:?}");
}

#[test]
fn a_failed_write_changes_nothing() {
    let folder = folder();
    let db = Db::open_with(folder.path(), &[PEOPLE]).unwrap();

    run(
        &db,
        "INSERT INTO people VALUES ('Ada'); INSERT INTO people VALUES (NULL);",
    )
    .unwrap_err();

    assert_eq!(number(&db, "SELECT count(*) FROM people"), 0);
}

const CHILD_FOLDER: &str = "HORIZON_TEST_FOLDER";

/// Not a test of its own: `survives_kill` runs it in another process, and kills it.
#[test]
fn child_that_writes_and_waits() {
    let Some(folder) = env::var_os(CHILD_FOLDER) else {
        return;
    };
    let db = Db::open_with(Path::new(&folder), &[PEOPLE]).unwrap();
    run(&db, "INSERT INTO people VALUES ('Ada')").unwrap();
    println!("\nwritten");
    // nothing is ever sent: it waits here until it is killed
    std::io::stdin().read_line(&mut String::new()).unwrap();
}

#[test]
fn survives_kill() {
    let folder = folder();
    let mut child = Command::new(env::current_exe().unwrap())
        .args([
            "--exact",
            "db::tests::child_that_writes_and_waits",
            "--nocapture",
        ])
        .env(CHILD_FOLDER, folder.path())
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .spawn()
        .unwrap();
    let said_so = BufReader::new(child.stdout.take().unwrap())
        .lines()
        .map_while(Result::ok)
        .any(|line| line == "written");
    child.kill().unwrap();
    child.wait().unwrap();
    assert!(said_so);

    let db = Db::open_with(folder.path(), &[PEOPLE]).unwrap();

    assert_eq!(number(&db, "SELECT count(*) FROM people"), 1);
}
