//! The projects: each one holds a diagram, a document and its own pictures.

use std::collections::{HashMap, HashSet};
use std::time::{SystemTime, UNIX_EPOCH};

use rusqlite::{Connection, OptionalExtension, Row};
use serde::Serialize;
use specta::Type;
use unicode_segmentation::UnicodeSegmentation;

use crate::db::{Db, DbError, diagram};
use crate::model::{AssetKey, Diagram, Field, ItemId, Problem};
use crate::ops::Patch;

/// What the lists show about a project.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
pub struct ProjectSummary {
    pub id: ItemId,
    pub name: String,
    /// The code folder it is linked to.
    pub folder: Option<String>,
    /// Milliseconds since 1970.
    // a JavaScript number holds a date exactly, but the export refuses every 64-bit integer
    #[specta(type = u32)]
    pub updated_at: i64,
    pub components: u32,
}

/// A project and its diagram.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
pub struct OpenedProject {
    pub project: ProjectSummary,
    pub diagram_id: ItemId,
}

#[derive(Debug, thiserror::Error)]
pub enum ProjectError {
    #[error("this project does not exist, or it is in the trash")]
    NotFound,
    #[error(transparent)]
    Name(#[from] Problem),
    #[error(transparent)]
    Db(#[from] DbError),
}

impl From<rusqlite::Error> for ProjectError {
    fn from(error: rusqlite::Error) -> Self {
        Self::Db(error.into())
    }
}

/// Now, in milliseconds since 1970.
pub(crate) fn now() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |time| time.as_millis() as i64)
}

const SUMMARY: &str = "SELECT id, name, folder_path, updated_at,
    (SELECT count(*) FROM components c JOIN diagrams d ON d.id = c.diagram_id WHERE d.project_id = projects.id) AS components
    FROM projects WHERE deleted_at IS NULL";

fn summary(row: &Row) -> rusqlite::Result<ProjectSummary> {
    Ok(ProjectSummary {
        id: diagram::word(row, "id")?,
        name: row.get("name")?,
        folder: row.get("folder_path")?,
        updated_at: row.get("updated_at")?,
        components: row.get("components")?,
    })
}

fn find(db: &Connection, id: ItemId) -> Result<ProjectSummary, ProjectError> {
    db.prepare_cached(&format!("{SUMMARY} AND id = ?1"))?
        .query_row([id.to_string()], summary)
        .optional()?
        .ok_or(ProjectError::NotFound)
}

/// All the projects that are not in the trash, the last opened first.
///
/// # Errors
/// The error of the database.
pub fn list(db: &Db) -> Result<Vec<ProjectSummary>, DbError> {
    db.read(|db| {
        let order = "ORDER BY coalesce(last_opened_at, created_at) DESC, id DESC";
        let mut statement = db.prepare_cached(&format!("{SUMMARY} {order}"))?;
        let projects = statement.query_map([], summary)?;
        Ok(projects.collect::<Result<_, _>>()?)
    })
}

/// Makes a project with an empty diagram.
///
/// # Errors
/// `Name` when the name breaks the rules of a name.
pub fn create(db: &Db, name: &str) -> Result<ProjectSummary, ProjectError> {
    let name = Field::Name.clean(name)?;
    db.write(|db| {
        let (id, _) = insert(db, &name)?;
        find(db, id)
    })
}

/// Answers the ids of the project and of its diagram.
fn insert(db: &Connection, name: &str) -> Result<(ItemId, ItemId), DbError> {
    let (project, diagram) = (ItemId::new(), ItemId::new());
    db.prepare_cached(
        "INSERT INTO projects (id, name, created_at, updated_at) VALUES (?1, ?2, ?3, ?3)",
    )?
    .execute((project.to_string(), name, now()))?;
    db.prepare_cached("INSERT INTO diagrams (id, project_id) VALUES (?1, ?2)")?
        .execute((diagram.to_string(), project.to_string()))?;
    Ok((project, diagram))
}

/// # Errors
/// `NotFound`, or `Name` when the name breaks the rules of a name.
pub fn rename(db: &Db, id: ItemId, name: &str) -> Result<ProjectSummary, ProjectError> {
    let name = Field::Name.clean(name)?;
    db.write(|db| {
        find(db, id)?;
        db.prepare_cached("UPDATE projects SET name = ?2, updated_at = ?3 WHERE id = ?1")?
            .execute((id.to_string(), name, now()))?;
        find(db, id)
    })
}

/// Moves a project to the trash. Nothing it holds is lost, and its linked folder is not touched.
///
/// # Errors
/// `NotFound` when it is already there.
pub fn delete(db: &Db, id: ItemId) -> Result<(), ProjectError> {
    db.write(|db| {
        find(db, id)?;
        db.prepare_cached("UPDATE projects SET deleted_at = ?2 WHERE id = ?1")?
            .execute((id.to_string(), now()))?;
        Ok(())
    })
}

/// Gives the diagram of a project, and puts the project first in the list.
///
/// # Errors
/// `NotFound`.
pub fn open(db: &Db, id: ItemId) -> Result<OpenedProject, ProjectError> {
    db.write(|db| {
        let project = find(db, id)?;
        db.prepare_cached("UPDATE projects SET last_opened_at = ?2 WHERE id = ?1")?
            .execute((id.to_string(), now()))?;
        Ok(OpenedProject {
            project,
            diagram_id: diagram_of(db, id)?,
        })
    })
}

fn diagram_of(db: &Connection, project: ItemId) -> Result<ItemId, DbError> {
    Ok(db
        .prepare_cached("SELECT id FROM diagrams WHERE project_id = ?1")?
        .query_row([project.to_string()], |row| diagram::word(row, "id"))?)
}

/// Copies the diagram, the document and the pictures, with new ids. The history and the linked folder are not copied.
///
/// # Errors
/// `NotFound`.
pub fn duplicate(db: &Db, id: ItemId) -> Result<ProjectSummary, ProjectError> {
    db.write(|db| {
        let name = copy_name(&find(db, id)?.name, &names(db)?);
        let source = diagram_of(db, id)?;
        let (diagram, _) = diagram::load(db, source)?.ok_or(ProjectError::NotFound)?;
        let (copy, copy_diagram) = insert(db, &name)?;

        let pictures = copy_pictures(db, id, copy)?;
        let diagram = with_new_ids(diagram, &pictures);
        let patch = Patch::between(&Diagram::default(), &diagram);
        diagram::save(db, copy_diagram, &patch, 0)?;
        db.prepare_cached(
            "INSERT INTO documents (project_id, markdown, updated_at)
             SELECT ?2, markdown, updated_at FROM documents WHERE project_id = ?1",
        )?
        .execute((id.to_string(), copy.to_string()))?;
        find(db, copy)
    })
}

fn names(db: &Connection) -> Result<HashSet<String>, DbError> {
    let mut statement = db.prepare_cached("SELECT name FROM projects WHERE deleted_at IS NULL")?;
    let names = statement.query_map([], |row| row.get(0))?;
    Ok(names.collect::<Result<_, _>>()?)
}

/// "Name (copy)", then "Name (copy 2)". A long name is cut to stay in the limit.
fn copy_name(name: &str, taken: &HashSet<String>) -> String {
    let endings =
        std::iter::once(" (copy)".to_owned()).chain((2..).map(|n| format!(" (copy {n})")));
    endings
        .map(|ending| {
            let room = Field::Name.limit() - ending.len();
            let start: String = name.graphemes(true).take(room).collect();
            format!("{}{ending}", start.trim_end())
        })
        .find(|name| !taken.contains(name))
        .unwrap_or_default()
}

/// Answers the new id of each picture.
fn copy_pictures(
    db: &Connection,
    from: ItemId,
    to: ItemId,
) -> Result<HashMap<ItemId, ItemId>, DbError> {
    let old: Vec<ItemId> = db
        .prepare_cached("SELECT id FROM assets WHERE project_id = ?1")?
        .query_map([from.to_string()], |row| diagram::word(row, "id"))?
        .collect::<Result<_, _>>()?;
    let pictures: HashMap<_, _> = old.into_iter().map(|id| (id, ItemId::new())).collect();
    for (old, new) in &pictures {
        db.prepare_cached(
            "INSERT INTO assets (id, project_id, name, aliases, mime, data_light, data_dark, source, licence, sha256)
             SELECT ?2, ?3, name, aliases, mime, data_light, data_dark, source, licence, sha256
             FROM assets WHERE id = ?1",
        )?
        .execute((old.to_string(), new.to_string(), to.to_string()))?;
    }
    Ok(pictures)
}

fn with_new_ids(mut diagram: Diagram, pictures: &HashMap<ItemId, ItemId>) -> Diagram {
    let groups = diagram.groups.iter().map(|group| group.id);
    let components = diagram.components.iter().map(|component| component.id);
    let items: HashMap<ItemId, ItemId> = groups
        .chain(components)
        .map(|id| (id, ItemId::new()))
        .collect();
    let renew = |id: &mut ItemId, ids: &HashMap<ItemId, ItemId>| {
        if let Some(new) = ids.get(id) {
            *id = *new;
        }
    };
    let picture = |asset: &mut Option<AssetKey>| {
        if let Some(AssetKey::Project(id)) = asset {
            renew(id, pictures);
        }
    };
    for group in &mut diagram.groups {
        renew(&mut group.id, &items);
        group.parent_id.iter_mut().for_each(|id| renew(id, &items));
        picture(&mut group.asset);
    }
    for component in &mut diagram.components {
        renew(&mut component.id, &items);
        component
            .group_id
            .iter_mut()
            .for_each(|id| renew(id, &items));
        picture(&mut component.asset);
    }
    for connection in &mut diagram.connections {
        connection.id = ItemId::new();
        renew(&mut connection.source, &items);
        renew(&mut connection.target, &items);
    }
    diagram
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;
    use crate::ops::{
        Actor, ApplyError, BatchRequest, IconLookup, apply_batch, read_diagram, undo,
    };

    struct NoKit;

    impl IconLookup for NoKit {
        fn exists(&self, _: &str) -> bool {
            false
        }

        fn suggest(&self, _: &str) -> Vec<String> {
            Vec::new()
        }
    }

    fn store() -> (Db, tempfile::TempDir) {
        let folder = tempfile::tempdir().unwrap();
        (Db::open(folder.path()).unwrap(), folder)
    }

    fn send(db: &Db, diagram: ItemId, operations: serde_json::Value) -> Result<u32, ApplyError> {
        let request = BatchRequest {
            diagram_id: diagram,
            actor: Actor::User,
            operations: serde_json::from_value(operations).unwrap(),
            expected_revision: None,
        };
        apply_batch(db, &NoKit, request).map(|result| result.revision)
    }

    fn listed(db: &Db) -> Vec<String> {
        list(db).unwrap().into_iter().map(|p| p.name).collect()
    }

    /// Puts a project first without waiting for the clock.
    fn opened_at(db: &Db, id: ItemId, date: i64) {
        db.write(|t| {
            t.execute(
                "UPDATE projects SET last_opened_at = ?2 WHERE id = ?1",
                (id.to_string(), date),
            )
            .map_err(DbError::from)
        })
        .unwrap();
    }

    #[test]
    fn projects_are_listed_the_last_opened_first() {
        let (db, _folder) = store();
        let a = create(&db, "  A ").unwrap();
        let b = create(&db, "B").unwrap();
        opened_at(&db, a.id, 2);
        opened_at(&db, b.id, 1);

        assert_eq!(listed(&db), ["A", "B"]);
        open(&db, b.id).unwrap();
        assert_eq!(listed(&db), ["B", "A"]);
    }

    #[test]
    fn a_name_is_checked() {
        let (db, _folder) = store();
        let project = create(&db, "A").unwrap();

        assert!(matches!(create(&db, " "), Err(ProjectError::Name(_))));
        assert!(matches!(
            rename(&db, project.id, &"a".repeat(81)),
            Err(ProjectError::Name(_))
        ));
        assert_eq!(rename(&db, project.id, "New").unwrap().name, "New");
        assert_eq!(listed(&db), ["New"]);
    }

    #[test]
    fn a_project_in_the_trash_cannot_be_used() {
        let (db, _folder) = store();
        let id = create(&db, "A").unwrap().id;
        let diagram = open(&db, id).unwrap().diagram_id;
        send(
            &db,
            diagram,
            json!([{ "op": "add_component", "name": "API" }]),
        )
        .unwrap();

        delete(&db, id).unwrap();

        assert_eq!(listed(&db), [""; 0]);
        assert!(matches!(open(&db, id), Err(ProjectError::NotFound)));
        assert!(matches!(delete(&db, id), Err(ProjectError::NotFound)));
        assert!(matches!(rename(&db, id, "B"), Err(ProjectError::NotFound)));
        assert!(matches!(duplicate(&db, id), Err(ProjectError::NotFound)));
        assert_eq!(read_diagram(&db, diagram).unwrap(), None);
        assert_eq!(undo(&db, diagram).unwrap(), None);
        assert!(send(&db, diagram, json!([{ "op": "relayout" }])).is_err());
    }

    #[test]
    fn a_duplicate_is_separate_from_its_original() {
        let (db, _folder) = store();
        let original = create(&db, "A").unwrap();
        let picture = ItemId::new();
        db.write(|t| {
            t.execute_batch(&format!(
                "INSERT INTO assets (id, project_id, name, mime, data_light, sha256)
                   VALUES ('{picture}', '{0}', 'Logo', 'image/svg+xml', x'01', 'abc');
                 INSERT INTO documents VALUES ('{0}', '# A', 5);
                 UPDATE projects SET folder_path = '/code/a' WHERE id = '{0}';",
                original.id
            ))
            .map_err(DbError::from)
        })
        .unwrap();
        let diagram = open(&db, original.id).unwrap().diagram_id;
        send(
            &db,
            diagram,
            json!([
                { "op": "add_group", "ref": "out", "name": "Out" },
                { "op": "add_group", "ref": "in", "name": "In", "group": "out" },
                { "op": "add_component", "ref": "api", "name": "API", "group": "in", "icon": format!("project:{picture}") },
                { "op": "connect", "from": "api", "to": "api", "label": "loop" },
                { "op": "set_diagram", "title": "T" }
            ]),
        )
        .unwrap();
        let before = read_diagram(&db, diagram).unwrap().unwrap();

        let copy = duplicate(&db, original.id).unwrap();

        assert_eq!((copy.name.as_str(), copy.components), ("A (copy)", 1));
        assert_eq!(copy.folder, None);
        let copy_diagram = open(&db, copy.id).unwrap().diagram_id;
        let copied = read_diagram(&db, copy_diagram).unwrap().unwrap().diagram;
        assert_eq!(copied.clone().check(), Ok(copied.clone()));
        assert_eq!(copied.title, "T");
        assert_eq!((copied.groups.len(), copied.connections.len()), (2, 1));
        let Some(AssetKey::Project(copied_picture)) = copied.components[0].asset else {
            panic!("the picture is lost");
        };
        assert_ne!(copied_picture, picture);
        let kept: (String, String) = db
            .read(|c| {
                Ok(c.query_row(
                    "SELECT markdown, a.name FROM documents d JOIN assets a USING (project_id)
                     WHERE project_id = ?1 AND a.id = ?2",
                    [copy.id.to_string(), copied_picture.to_string()],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )?)
            })
            .unwrap();
        assert_eq!(kept, ("# A".to_owned(), "Logo".to_owned()));

        let target = copied.components[0].id;
        send(
            &db,
            copy_diagram,
            json!([{ "op": "remove_component", "target": target }]),
        )
        .unwrap();
        assert_eq!(read_diagram(&db, diagram).unwrap().unwrap(), before);
        assert_eq!(duplicate(&db, original.id).unwrap().name, "A (copy 2)");
    }

    #[test]
    fn a_long_name_is_cut_for_its_copy() {
        let name = copy_name(&"é".repeat(80), &HashSet::new());

        assert!(name.ends_with("é (copy)"));
        assert_eq!(name.graphemes(true).count(), 80);
    }
}
