//! `arch.md`: one Markdown text for each project, kept byte for byte.

mod link;
mod sections;
mod table;

use std::collections::HashMap;

use rusqlite::{Connection, OptionalExtension};
use serde::Serialize;
use sha2::{Digest, Sha256};
use specta::Type;

pub use link::may_open;
pub use sections::{Section, SectionError, add_section, find_section, replace_section, sections};
pub use table::{ComponentsTable, MarkError, components_table};

use crate::db::{Db, DbError};
use crate::model::ItemId;
use crate::ops::Actor;
use crate::projects::{ProjectError, find, now};

/// The longest text, in bytes.
const MAX_BYTES: usize = 1024 * 1024;
const KEPT_VERSIONS: u32 = 20;
/// Between two versions made by the same author, in milliseconds.
const VERSION_TIME: i64 = 5 * 60 * 1000;

const LAST_VERSION: &str = "SELECT actor, created_at FROM document_versions WHERE project_id = ?1 ORDER BY id DESC LIMIT 1";
const DELETE_OLD_VERSIONS: &str =
    "DELETE FROM document_versions WHERE project_id = ?1 AND id NOT IN
    (SELECT id FROM document_versions WHERE project_id = ?1 ORDER BY id DESC LIMIT ?2)";

const OUTLINE: &str = include_str!("outline.md");

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
pub struct Document {
    pub markdown: String,
    /// The SHA-256 of the exact text. A save gives back the hash of the text it started from.
    pub hash: String,
}

impl Document {
    fn new(markdown: String) -> Self {
        let hash = hash(markdown.as_bytes());
        Self { markdown, hash }
    }
}

/// The SHA-256, in letters.
pub(crate) fn hash(data: &[u8]) -> String {
    Sha256::digest(data)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

#[derive(Debug, thiserror::Error)]
pub enum DocumentError {
    #[error("the document changed since it was read: nothing was saved")]
    Changed { current: Option<Document> },
    #[error("a document has at most 1 MB")]
    TooLarge,
    #[error(transparent)]
    Marks(#[from] MarkError),
    #[error(transparent)]
    Project(#[from] ProjectError),
}

impl From<DbError> for DocumentError {
    fn from(error: DbError) -> Self {
        Self::Project(error.into())
    }
}

/// `None` when the project has no document yet.
///
/// # Errors
/// `Project` when the project does not exist or is in the trash.
pub fn read(db: &Db, project: ItemId) -> Result<Option<Document>, DocumentError> {
    let document = db.read(|db| Ok(find(db, project).map(|_| load(db, project))))??;
    Ok(document?)
}

/// Saves the text exactly as it is. `base_hash` is the hash of the text it started from, `None` without one.
///
/// # Errors
/// `Changed` when the saved text is another one by now, with this text. Nothing is written then.
pub fn save(
    db: &Db,
    project: ItemId,
    markdown: String,
    base_hash: Option<&str>,
    actor: &Actor,
) -> Result<Document, DocumentError> {
    if markdown.len() > MAX_BYTES {
        return Err(DocumentError::TooLarge);
    }
    db.write(|db| {
        find(db, project)?;
        let current = load(db, project)?;
        let new = Document::new(markdown);
        if current.as_ref().is_some_and(|old| old.hash == new.hash) {
            return Ok(new);
        }
        if current.as_ref().map(|old| old.hash.as_str()) != base_hash {
            return Err(DocumentError::Changed { current });
        }
        let now = now();
        if let Some(old) = current {
            let is_new = replaces_most(&old.markdown, &new.markdown);
            keep_version(db, project, &old.markdown, actor, now, is_new)?;
        }
        store(db, project, &new.markdown, now)?;
        Ok(new)
    })
}

/// Writes the outline. A document that is already there is given back as it is.
///
/// # Errors
/// `Project` when the project does not exist or is in the trash.
pub fn create(db: &Db, project: ItemId) -> Result<Document, DocumentError> {
    db.write(|db| {
        let name = find(db, project)?.name;
        if let Some(document) = load(db, project)? {
            return Ok(document);
        }
        let markdown = outline(&name);
        store(db, project, &markdown, now())?;
        Ok(Document::new(markdown))
    })
}

/// What a new document starts from.
pub(crate) fn outline(name: &str) -> String {
    titled(name, OUTLINE)
}

/// Whether less than half of the text is left, by its lines.
pub(crate) fn replaces_most(old: &str, new: &str) -> bool {
    let all: usize = old.lines().map(|line| line.trim().len()).sum();
    shared(old, new) * 2 < all
}

/// How many characters of each line two texts share, whatever the order of the lines.
fn shared(old: &str, new: &str) -> usize {
    let mut lines: HashMap<&str, usize> = HashMap::new();
    for line in new.lines() {
        *lines.entry(line.trim()).or_default() += 1;
    }
    old.lines()
        .map(str::trim)
        .filter(|line| {
            lines.get_mut(line).is_some_and(|left| {
                let is_there = *left > 0;
                *left = left.saturating_sub(1);
                is_there
            })
        })
        .map(str::len)
        .sum()
}

/// A document that Horizon ships, under the name of the project.
pub(crate) fn titled(name: &str, text: &str) -> String {
    // git can give Windows line ends to the files of the source
    format!("# {name}\n\n{}", text.replace("\r\n", "\n"))
}

pub(crate) fn store(
    db: &Connection,
    project: ItemId,
    markdown: &str,
    now: i64,
) -> Result<(), DbError> {
    let project = project.to_string();
    db.prepare_cached(
        "INSERT INTO documents (project_id, markdown, updated_at) VALUES (?1, ?2, ?3)
         ON CONFLICT (project_id) DO UPDATE SET markdown = excluded.markdown, updated_at = excluded.updated_at",
    )?
    .execute((&project, markdown, now))?;
    db.prepare_cached("UPDATE projects SET updated_at = ?2 WHERE id = ?1")?
        .execute((&project, now))?;
    Ok(())
}

pub(crate) fn load(db: &Connection, project: ItemId) -> Result<Option<Document>, DbError> {
    let markdown = db
        .prepare_cached("SELECT markdown FROM documents WHERE project_id = ?1")?
        .query_row([project.to_string()], |row| row.get(0))
        .optional()?;
    Ok(markdown.map(Document::new))
}

/// Keeps the text that `actor` replaces. The first change after another author always keeps it, so that a bad change
/// of an agent never costs the work of the person. So does a change that leaves less than half of it: `is_new`.
fn keep_version(
    db: &Connection,
    project: ItemId,
    markdown: &str,
    actor: &Actor,
    now: i64,
    is_new: bool,
) -> Result<(), DbError> {
    let project = project.to_string();
    let actor = actor.to_string();
    let last: Option<(String, i64)> = db
        .prepare_cached(LAST_VERSION)?
        .query_row([&project], |row| Ok((row.get(0)?, row.get(1)?)))
        .optional()?;
    let is_recent =
        last.is_some_and(|(by, at)| by == actor && (0..VERSION_TIME).contains(&(now - at)));
    if is_recent && !is_new {
        return Ok(());
    }
    db.prepare_cached(
        "INSERT INTO document_versions (id, project_id, markdown, actor, created_at) VALUES (?1, ?2, ?3, ?4, ?5)",
    )?
    .execute((ItemId::new().to_string(), &project, markdown, actor, now))?;
    db.prepare_cached(DELETE_OLD_VERSIONS)?
        .execute((&project, KEPT_VERSIONS))?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::projects;

    fn store_with_project() -> (Db, ItemId, tempfile::TempDir) {
        let folder = tempfile::tempdir().unwrap();
        let db = Db::open(folder.path()).unwrap();
        let project = projects::create(&db, "Shop", None).unwrap().id;
        (db, project, folder)
    }

    fn versions(db: &Db) -> Vec<(String, String)> {
        db.read(|db| {
            let mut statement =
                db.prepare("SELECT markdown, actor FROM document_versions ORDER BY id")?;
            let rows = statement.query_map([], |row| Ok((row.get(0)?, row.get(1)?)))?;
            Ok(rows.collect::<Result<_, _>>()?)
        })
        .unwrap()
    }

    /// Saves over whatever is there.
    fn write(db: &Db, project: ItemId, text: &str, actor: &Actor) {
        let base = read(db, project).unwrap().map(|document| document.hash);
        save(db, project, text.to_owned(), base.as_deref(), actor).unwrap();
    }

    #[test]
    fn exact_bytes() {
        let (db, project, folder) = store_with_project();
        let text = "\u{feff}# A\r\n\r\n  two  \t\r\nmixed\n\u{e9} e\u{301} \0 no end";
        assert_eq!(read(&db, project).unwrap(), None);

        let saved = save(&db, project, text.to_owned(), None, &Actor::User).unwrap();
        drop(db);

        let db = Db::open(folder.path()).unwrap();
        assert_eq!(read(&db, project).unwrap(), Some(saved.clone()));
        assert_eq!(saved.markdown, text);
        write(&db, project, "", &Actor::User);
        assert_eq!(read(&db, project).unwrap().unwrap().markdown, "");
    }

    #[test]
    fn the_hash_is_a_sha256() {
        assert_eq!(
            Document::new("abc".to_owned()).hash,
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        );
    }

    #[test]
    fn stale_hash() {
        let (db, project, _folder) = store_with_project();
        let start = create(&db, project).unwrap();
        let send = |text: &str, base: Option<&str>| {
            save(&db, project, text.to_owned(), base, &Actor::User)
        };

        let first = send("first", Some(&start.hash)).unwrap();
        for base in [Some(start.hash.as_str()), None] {
            let Err(DocumentError::Changed { current }) = send("second", base) else {
                panic!("the first text is lost");
            };
            assert_eq!(current.as_ref(), Some(&first));
        }

        // the same save sent twice is not a conflict
        assert_eq!(send("first", Some(&start.hash)).unwrap(), first);
        assert_eq!(read(&db, project).unwrap(), Some(first));
    }

    #[test]
    fn too_large_is_refused() {
        let (db, project, _folder) = store_with_project();
        let send = |size| save(&db, project, "a".repeat(size), None, &Actor::User);

        assert!(matches!(send(MAX_BYTES + 1), Err(DocumentError::TooLarge)));
        assert!(send(MAX_BYTES).is_ok());
    }

    #[test]
    fn the_outline_is_written_once() {
        let (db, project, _folder) = store_with_project();

        let document = create(&db, project).unwrap();

        let titles: Vec<_> = sections(&document.markdown)
            .into_iter()
            .map(|section| section.title)
            .collect();
        assert_eq!(
            titles,
            [
                "Shop",
                "Overview",
                "Goals and non-goals",
                "Components",
                "Main flows",
                "Data",
                "Security",
                "Decisions"
            ]
        );
        write(&db, project, "mine", &Actor::User);
        assert_eq!(create(&db, project).unwrap().markdown, "mine");
    }

    #[test]
    fn an_agent_never_costs_the_text_of_the_person() {
        let (db, project, _folder) = store_with_project();
        let agent = Actor::agent("claude-code").unwrap();

        // most of the text stays each time
        let text = |n: &str| format!("the same long line\n{n}");
        for (n, actor) in [
            ("1", &Actor::User),
            ("2", &Actor::User),
            ("3", &Actor::User),
            ("4", &agent),
            ("5", &agent),
            ("6", &Actor::User),
        ] {
            write(&db, project, &text(n), actor);
        }

        let kept = [("1", "user"), ("3", "agent:claude-code"), ("5", "user")];
        assert_eq!(
            versions(&db),
            kept.map(|(n, actor)| (text(n), actor.to_owned()))
        );
    }

    #[test]
    fn a_text_that_is_replaced_is_always_kept() {
        let (db, project, _folder) = store_with_project();
        let agent = Actor::agent("claude-code").unwrap();

        for text in ["one", "two", "three"] {
            write(&db, project, text, &agent);
        }

        let kept: Vec<_> = versions(&db).into_iter().map(|(text, _)| text).collect();
        assert_eq!(kept, ["one", "two"]);
    }

    #[test]
    fn half_of_a_text() {
        for (old, new, is_most) in [
            ("a\nb\nc\nd", "d\nc\nx", false),
            ("a\nb\nc\nd", "d\n\nx", true),
            ("a\na\na", "a", true),
            ("  a\r\n", "a", false),
            ("", "a", false),
            ("a", "", true),
        ] {
            assert_eq!(replaces_most(old, new), is_most, "{old:?} {new:?}");
        }
    }

    #[test]
    fn versions_limit() {
        let (db, project, _folder) = store_with_project();
        let keep = |text: &str, now| {
            db.write(|db| keep_version(db, project, text, &Actor::User, now, false))
                .unwrap();
        };

        for n in 0..25 {
            keep(&n.to_string(), n * VERSION_TIME);
            keep("too early", n * VERSION_TIME + 1);
        }

        let kept: Vec<_> = versions(&db).into_iter().map(|(text, _)| text).collect();
        assert_eq!(kept, (5..25).map(|n| n.to_string()).collect::<Vec<_>>());
    }

    #[test]
    fn the_texts_of_the_versions_are_not_read_to_find_one() {
        let (db, _, _folder) = store_with_project();
        for sql in [LAST_VERSION, DELETE_OLD_VERSIONS] {
            let steps: Vec<String> = db
                .read(|db| {
                    let mut plan = db.prepare(&format!("EXPLAIN QUERY PLAN {sql}"))?;
                    let count = plan.parameter_count();
                    let steps = plan
                        .query_map(rusqlite::params_from_iter(vec!["1"; count]), |row| {
                            row.get(3)
                        })?;
                    Ok(steps.collect::<Result<_, _>>()?)
                })
                .unwrap();
            for step in steps
                .iter()
                .filter(|step| step.contains("document_versions"))
            {
                assert!(step.contains("COVERING INDEX"), "{step}");
            }
            assert!(
                !steps.iter().any(|step| step.contains("TEMP B-TREE")),
                "{steps:?}"
            );
        }
    }

    #[test]
    fn a_project_in_the_trash_has_no_document() {
        let (db, project, _folder) = store_with_project();
        create(&db, project).unwrap();
        projects::delete(&db, project).unwrap();

        let save = save(&db, project, String::new(), None, &Actor::User);
        for answer in [read(&db, project).map(|_| ()), save.map(|_| ())] {
            assert!(matches!(
                answer,
                Err(DocumentError::Project(ProjectError::NotFound))
            ));
        }
        projects::restore(&db, project).unwrap();
        assert!(read(&db, project).unwrap().is_some());
    }
}
