//! The projects: each one holds a diagram, a document and its own pictures.

use std::collections::{HashMap, HashSet};
use std::ops::RangeInclusive;
use std::time::{SystemTime, UNIX_EPOCH};

use rusqlite::{Connection, OptionalExtension, Row};
use serde::{Deserialize, Serialize};
use specta::Type;
use unicode_segmentation::UnicodeSegmentation;

use crate::db::{Db, DbError, diagram};
use crate::document;
use crate::model::{AssetKey, Diagram, Field, FileError, ItemId, Problem, read_file};
use crate::ops::Patch;
use crate::settings;

/// What an open project shows.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "snake_case")]
pub enum View {
    Document,
    /// The document beside the diagram.
    Both,
    Canvas,
}

/// The part of the width that the document can take beside the diagram, in percent.
const DOCUMENT_WIDTHS: RangeInclusive<u32> = 25..=75;

/// What the lists show about a project.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
pub struct ProjectSummary {
    pub id: ItemId,
    pub diagram_id: ItemId,
    pub name: String,
    /// The code folder it is linked to.
    pub folder: Option<String>,
    /// Milliseconds since 1970.
    // a JavaScript number holds a date exactly, but the export refuses every 64-bit integer
    #[specta(type = u32)]
    pub updated_at: i64,
    pub components: u32,
    /// How it was last looked at.
    pub view: View,
    /// The part of the width that the document takes in `Both`, in percent.
    pub document_width: u32,
    /// The table of the components in its document follows the diagram by itself.
    pub refreshes_table: bool,
}

#[derive(Debug, thiserror::Error)]
pub enum ProjectError {
    #[error("this project does not exist, or it is in the trash")]
    NotFound,
    #[error(transparent)]
    Name(#[from] Problem),
    #[error("this template cannot be read")]
    Template(#[from] FileError),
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

/// How long a project stays in the trash: 30 days, in milliseconds.
const TRASH_TIME: i64 = 30 * 24 * 60 * 60 * 1000;

const EXAMPLE_NAME: &str = "Example project";

/// A diagram and its document to start from. The files have the form of `diagram.json` and of `arch.md` without its title.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "snake_case")]
pub enum Template {
    WebApp,
    EventDriven,
    MobileBackend,
    DataPipeline,
    Microservices,
    Rag,
}

impl Template {
    const fn files(self) -> (&'static str, &'static str) {
        macro_rules! files {
            ($name:literal) => {
                (
                    include_str!(concat!("../../../kit/templates/", $name, ".json")),
                    include_str!(concat!("../../../kit/templates/", $name, ".md")),
                )
            };
        }
        match self {
            Self::WebApp => files!("web-app"),
            Self::EventDriven => files!("event-driven"),
            Self::MobileBackend => files!("mobile-backend"),
            Self::DataPipeline => files!("data-pipeline"),
            Self::Microservices => files!("microservices"),
            Self::Rag => files!("rag"),
        }
    }

    /// With new ids, so that one template can be used many times.
    fn diagram(self) -> Result<Diagram, FileError> {
        Ok(with_new_ids(read_file(self.files().0)?, &HashMap::new()))
    }
}

const SUMMARY: &str = "SELECT id, name, folder_path, updated_at, view, document_width, refreshes_table,
    (SELECT d.id FROM diagrams d WHERE d.project_id = projects.id) AS diagram_id,
    (SELECT count(*) FROM components c JOIN diagrams d ON d.id = c.diagram_id WHERE d.project_id = projects.id) AS components
    FROM projects WHERE";

fn summary(row: &Row) -> rusqlite::Result<ProjectSummary> {
    Ok(ProjectSummary {
        id: diagram::word(row, "id")?,
        diagram_id: diagram::word(row, "diagram_id")?,
        name: row.get("name")?,
        folder: row.get("folder_path")?,
        updated_at: row.get("updated_at")?,
        components: row.get("components")?,
        view: diagram::word(row, "view")?,
        document_width: row.get("document_width")?,
        refreshes_table: row.get("refreshes_table")?,
    })
}

pub(crate) fn find(db: &Connection, id: ItemId) -> Result<ProjectSummary, ProjectError> {
    db.prepare_cached(&format!("{SUMMARY} deleted_at IS NULL AND id = ?1"))?
        .query_row([id.to_string()], summary)
        .optional()?
        .ok_or(ProjectError::NotFound)
}

/// # Errors
/// `NotFound`.
pub fn get(db: &Db, id: ItemId) -> Result<ProjectSummary, ProjectError> {
    db.read(|db| Ok(find(db, id)))?
}

/// All the projects that are not in the trash, the last opened first.
///
/// # Errors
/// The error of the database.
pub fn list(db: &Db) -> Result<Vec<ProjectSummary>, DbError> {
    select(
        db,
        "deleted_at IS NULL ORDER BY coalesce(last_opened_at, created_at) DESC, id DESC",
    )
}

/// The projects in the trash, the last deleted first.
///
/// # Errors
/// The error of the database.
pub fn list_trash(db: &Db) -> Result<Vec<ProjectSummary>, DbError> {
    select(
        db,
        "deleted_at IS NOT NULL ORDER BY deleted_at DESC, id DESC",
    )
}

fn select(db: &Db, which: &str) -> Result<Vec<ProjectSummary>, DbError> {
    db.read(|db| {
        let mut statement = db.prepare_cached(&format!("{SUMMARY} {which}"))?;
        let projects = statement.query_map([], summary)?;
        Ok(projects.collect::<Result<_, _>>()?)
    })
}

/// Makes a project with the diagram and the document of a template, or an empty one.
///
/// # Errors
/// `Name` when the name breaks the rules of a name.
pub fn create(
    db: &Db,
    name: &str,
    template: Option<Template>,
) -> Result<ProjectSummary, ProjectError> {
    let name = Field::Name.clean(name)?;
    let diagram = template.map(Template::diagram).transpose()?;
    db.write(|db| {
        let (id, diagram_id) = insert(db, &name)?;
        if let (Some(template), Some(diagram)) = (template, diagram) {
            fill(db, diagram_id, &diagram)?;
            document::store(db, id, &document::titled(&name, template.files().1), now())?;
        }
        find(db, id)
    })
}

pub(crate) fn is_same_name(one: &str, other: &str) -> bool {
    one.to_lowercase() == other.to_lowercase()
}

/// Makes an empty project, or answers `None` when one has this name. Two calls at the same moment make one project.
///
/// # Errors
/// `Name` when the name breaks the rules of a name.
pub(crate) fn create_unless_named(
    db: &Db,
    name: &str,
) -> Result<Option<ProjectSummary>, ProjectError> {
    let name = Field::Name.clean(name)?;
    db.write(|db| {
        if names(db)?.iter().any(|other| is_same_name(other, &name)) {
            return Ok(None);
        }
        let (id, _) = insert(db, &name)?;
        find(db, id).map(Some)
    })
}

/// Writes a whole diagram into an empty one.
fn fill(db: &Connection, id: ItemId, diagram: &Diagram) -> Result<(), DbError> {
    diagram::save(db, id, &Patch::between(&Diagram::default(), diagram), 0)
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

/// Remembers how a project is looked at. A width out of the limits becomes the nearest one that is allowed.
///
/// # Errors
/// `NotFound`.
pub fn save_view(
    db: &Db,
    id: ItemId,
    view: View,
    document_width: u32,
) -> Result<ProjectSummary, ProjectError> {
    let width = document_width.clamp(*DOCUMENT_WIDTHS.start(), *DOCUMENT_WIDTHS.end());
    db.write(|db| {
        db.prepare_cached("UPDATE projects SET view = ?2, document_width = ?3 WHERE id = ?1")?
            .execute((id.to_string(), diagram::text(&view), width))?;
        find(db, id)
    })
}

/// Whether the table of the components in its document follows the diagram by itself.
///
/// # Errors
/// `NotFound`.
pub fn set_table_refresh(db: &Db, id: ItemId, is_on: bool) -> Result<ProjectSummary, ProjectError> {
    db.write(|db| {
        db.prepare_cached("UPDATE projects SET refreshes_table = ?2 WHERE id = ?1")?
            .execute((id.to_string(), is_on))?;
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

/// Takes a project out of the trash, with all it holds.
///
/// # Errors
/// `NotFound` when it is not in the trash.
pub fn restore(db: &Db, id: ItemId) -> Result<ProjectSummary, ProjectError> {
    db.write(|db| {
        db.prepare_cached(
            "UPDATE projects SET deleted_at = NULL WHERE id = ?1 AND deleted_at IS NOT NULL",
        )?
        .execute([id.to_string()])
        .map_err(ProjectError::from)
        .and_then(at_least_one)?;
        find(db, id)
    })
}

/// Deletes a project that is in the trash. This cannot be undone. Its linked folder is not touched.
///
/// # Errors
/// `NotFound` when it is not in the trash.
pub fn delete_forever(db: &Db, id: ItemId) -> Result<(), ProjectError> {
    db.write(|db| {
        db.prepare_cached("DELETE FROM projects WHERE id = ?1 AND deleted_at IS NOT NULL")?
            .execute([id.to_string()])
            .map_err(ProjectError::from)
            .and_then(at_least_one)
    })
}

fn at_least_one(changed: usize) -> Result<(), ProjectError> {
    if changed == 0 {
        Err(ProjectError::NotFound)
    } else {
        Ok(())
    }
}

/// What is done once at each start: empties the old trash, and makes the example at the first one.
///
/// # Errors
/// The error of the database.
pub fn start(db: &Db) -> Result<(), DbError> {
    purge(db, now())?;
    make_example(db)
}

/// A clock that was set back makes the date of the trash later than now: such a project stays.
fn purge(db: &Db, now: i64) -> Result<(), DbError> {
    db.write(|db| {
        db.execute(
            "DELETE FROM projects WHERE deleted_at <= ?1",
            [now - TRASH_TIME],
        )?;
        Ok(())
    })
}

fn make_example(db: &Db) -> Result<(), DbError> {
    db.write(|db| {
        // a person who deletes the example does not get it again
        let is_first = db.execute(
            "INSERT OR IGNORE INTO settings (key, value) VALUES ('example_made', 'true')",
            [],
        )?;
        let has_projects: bool =
            db.query_row("SELECT EXISTS (SELECT 1 FROM projects)", [], |row| {
                row.get(0)
            })?;
        if is_first == 1
            && !has_projects
            && let Ok(example) = Template::WebApp.diagram()
        {
            let (id, diagram_id) = insert(db, EXAMPLE_NAME)?;
            fill(db, diagram_id, &example)?;
            let document = document::titled(EXAMPLE_NAME, Template::WebApp.files().1);
            document::store(db, id, &document, now())?;
        }
        Ok(())
    })
}

/// Puts the project first in the list.
///
/// # Errors
/// `NotFound`.
pub fn open(db: &Db, id: ItemId) -> Result<ProjectSummary, ProjectError> {
    db.write(|db| {
        db.prepare_cached("UPDATE projects SET last_opened_at = ?2 WHERE id = ?1")?
            .execute((id.to_string(), now()))?;
        find(db, id)
    })
}

/// The setting that holds the project on the screen, or `null` on Home.
const ON_SCREEN: &str = "project_on_screen";

/// The project that was on the screen when the app stopped. `None` when it was Home, or when the project is deleted or
/// in the trash.
///
/// # Errors
/// The error of the database.
pub fn on_screen(db: &Db) -> Result<Option<ItemId>, DbError> {
    db.read(|db| {
        let Some(Some(id)) = settings::read::<Option<ItemId>>(db, ON_SCREEN)? else {
            return Ok(None);
        };
        let is_there = db
            .prepare_cached("SELECT 1 FROM projects WHERE id = ?1 AND deleted_at IS NULL")?
            .exists([id.to_string()])?;
        Ok(is_there.then_some(id))
    })
}

/// `None` is Home.
///
/// # Errors
/// The error of the database.
pub fn set_on_screen(db: &Db, id: Option<ItemId>) -> Result<(), DbError> {
    db.write(|db| settings::write(db, ON_SCREEN, &id))
}

/// Copies the diagram, the document and the pictures, with new ids. The history and the linked folder are not copied.
///
/// # Errors
/// `NotFound`.
pub fn duplicate(db: &Db, id: ItemId) -> Result<ProjectSummary, ProjectError> {
    db.write(|db| {
        let source = find(db, id)?;
        let name = copy_name(&source.name, &names(db)?);
        let (diagram, _) = diagram::load(db, source.diagram_id)?.ok_or(ProjectError::NotFound)?;
        let (copy, copy_diagram) = insert(db, &name)?;

        let pictures = copy_pictures(db, id, copy)?;
        let old: Vec<_> = diagram.components.iter().map(|one| one.id).collect();
        let diagram = with_new_ids(diagram, &pictures);
        fill(db, copy_diagram, &diagram)?;
        if let Some(found) = document::load(db, id)? {
            // its links go to the components of the copy
            let markdown = (old.iter().zip(&diagram.components))
                .fold(found.markdown, |text, (old, new)| {
                    text.replace(&format!("(#c-{old})"), &format!("(#c-{})", new.id))
                });
            document::store(db, copy, &markdown, now())?;
        }
        db.prepare_cached(
            "INSERT INTO drawings (diagram_id, marks) SELECT ?2, marks FROM drawings WHERE diagram_id = ?1",
        )?
        .execute((source.diagram_id.to_string(), copy_diagram.to_string()))?;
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
            "INSERT INTO assets (id, project_id, name, aliases, mime, data_light, data_dark, source, licence, sha256, category)
             SELECT ?2, ?3, name, aliases, mime, data_light, data_dark, source, licence, sha256, category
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
        let a = create(&db, "  A ", None).unwrap();
        let b = create(&db, "B", None).unwrap();
        opened_at(&db, a.id, 2);
        opened_at(&db, b.id, 1);

        assert_eq!(listed(&db), ["A", "B"]);
        open(&db, b.id).unwrap();
        assert_eq!(listed(&db), ["B", "A"]);
    }

    #[test]
    fn the_project_on_the_screen_comes_back_unless_it_is_gone() {
        let (db, folder) = store();
        let project = create(&db, "A", None).unwrap();
        assert_eq!(on_screen(&db).unwrap(), None);

        set_on_screen(&db, Some(project.id)).unwrap();
        drop(db);
        let db = Db::open(folder.path()).unwrap();
        assert_eq!(on_screen(&db).unwrap(), Some(project.id));

        delete(&db, project.id).unwrap();
        assert_eq!(on_screen(&db).unwrap(), None);
        delete_forever(&db, project.id).unwrap();
        assert_eq!(on_screen(&db).unwrap(), None);

        let other = create(&db, "B", None).unwrap();
        set_on_screen(&db, Some(other.id)).unwrap();
        set_on_screen(&db, None).unwrap();
        assert_eq!(on_screen(&db).unwrap(), None);
    }

    #[test]
    fn a_name_is_checked() {
        let (db, _folder) = store();
        let project = create(&db, "A", None).unwrap();

        assert!(matches!(create(&db, " ", None), Err(ProjectError::Name(_))));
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
        let id = create(&db, "A", None).unwrap().id;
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
    fn the_view_of_a_project_is_remembered() {
        let (db, folder) = store();
        let id = create(&db, "A", None).unwrap().id;
        let other = create(&db, "B", None).unwrap();
        assert_eq!((other.view, other.document_width), (View::Canvas, 28));

        let saved = save_view(&db, id, View::Both, 40).unwrap();
        drop(db);

        let db = Db::open(folder.path()).unwrap();
        assert_eq!((saved.view, saved.document_width), (View::Both, 40));
        assert_eq!(get(&db, id).unwrap(), saved);
        assert_eq!(get(&db, other.id).unwrap(), other);
        for (asked, kept) in [
            (0, 25),
            (24, 25),
            (25, 25),
            (75, 75),
            (76, 75),
            (u32::MAX, 75),
        ] {
            let saved = save_view(&db, id, View::Document, asked).unwrap();
            assert_eq!(saved.document_width, kept);
        }
        delete(&db, id).unwrap();
        assert!(matches!(
            save_view(&db, id, View::Both, 50),
            Err(ProjectError::NotFound)
        ));
    }

    #[test]
    fn the_table_follows_the_diagram_only_when_the_person_chose_it() {
        let (db, _folder) = store();
        let id = create(&db, "A", None).unwrap().id;
        assert!(!get(&db, id).unwrap().refreshes_table);

        let saved = set_table_refresh(&db, id, true).unwrap();

        assert!(saved.refreshes_table);
        assert_eq!(get(&db, id).unwrap(), saved);
        assert!(!set_table_refresh(&db, id, false).unwrap().refreshes_table);
        assert!(matches!(
            set_table_refresh(&db, ItemId::new(), true),
            Err(ProjectError::NotFound)
        ));
    }

    #[test]
    fn the_links_of_a_copied_document_go_to_the_copied_components() {
        let (db, _folder) = store();
        let original = create(&db, "A", None).unwrap();
        let add = json!([{ "op": "add_component", "ref": "api", "name": "API" }]);
        send(&db, original.diagram_id, add).unwrap();
        let drawn = read_diagram(&db, original.diagram_id)
            .unwrap()
            .unwrap()
            .diagram;
        let api = drawn.components[0].id;
        let text = format!("[API](#c-{api}) and [gone](#c-{})", ItemId::new());
        document::save(&db, original.id, text.clone(), None, &Actor::User).unwrap();

        let copy = duplicate(&db, original.id).unwrap();

        let copied = read_diagram(&db, copy.diagram_id).unwrap().unwrap().diagram;
        let new = copied.components[0].id;
        let found = document::read(&db, copy.id).unwrap().unwrap();
        assert_eq!(
            found.markdown,
            text.replace(&api.to_string(), &new.to_string())
        );
    }

    #[test]
    fn a_duplicate_is_separate_from_its_original() {
        let (db, _folder) = store();
        let original = create(&db, "A", None).unwrap();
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
    fn trash_and_restore() {
        let (db, _folder) = store();
        let project = create(&db, "A", None).unwrap();
        let diagram = open(&db, project.id).unwrap().diagram_id;
        send(
            &db,
            diagram,
            json!([{ "op": "add_component", "name": "API" }]),
        )
        .unwrap();
        let before = read_diagram(&db, diagram).unwrap();

        assert!(matches!(
            restore(&db, project.id),
            Err(ProjectError::NotFound)
        ));
        assert!(matches!(
            delete_forever(&db, project.id),
            Err(ProjectError::NotFound)
        ));
        delete(&db, project.id).unwrap();
        assert_eq!(list_trash(&db).unwrap()[0].id, project.id);
        restore(&db, project.id).unwrap();

        assert_eq!(list_trash(&db).unwrap(), []);
        assert_eq!(listed(&db), ["A"]);
        assert_eq!(read_diagram(&db, diagram).unwrap(), before);
        assert!(undo(&db, diagram).unwrap().is_some());
    }

    #[test]
    fn purge_after_30_days() {
        let (db, _folder) = store();
        let id = create(&db, "A", None).unwrap().id;
        create(&db, "Kept", None).unwrap();
        delete(&db, id).unwrap();
        let deleted = now();

        purge(&db, deleted + TRASH_TIME - 60_000).unwrap();
        // the clock was set back
        purge(&db, deleted - 2 * TRASH_TIME).unwrap();
        assert_eq!(list_trash(&db).unwrap().len(), 1);
        purge(&db, deleted + TRASH_TIME).unwrap();

        assert_eq!(list_trash(&db).unwrap(), []);
        assert_eq!(listed(&db), ["Kept"]);
    }

    #[test]
    fn purge_keeps_linked_files() {
        let (db, folder) = store();
        let code = folder.path().join("code");
        std::fs::create_dir(&code).unwrap();
        std::fs::write(code.join("arch.md"), "# A").unwrap();
        let id = create(&db, "A", None).unwrap().id;
        db.write(|t| {
            t.execute(
                "UPDATE projects SET folder_path = ?2 WHERE id = ?1",
                (id.to_string(), code.to_str()),
            )
            .map_err(DbError::from)
        })
        .unwrap();

        delete(&db, id).unwrap();
        delete_forever(&db, id).unwrap();

        assert_eq!(list_trash(&db).unwrap(), []);
        assert_eq!(
            std::fs::read_to_string(code.join("arch.md")).unwrap(),
            "# A"
        );
    }

    #[test]
    fn a_template_can_be_used_many_times() {
        let (db, _folder) = store();
        for template in [
            Template::WebApp,
            Template::EventDriven,
            Template::MobileBackend,
            Template::DataPipeline,
            Template::Microservices,
            Template::Rag,
        ] {
            create(&db, "A", Some(template)).unwrap();
            let project = create(&db, "A", Some(template)).unwrap();

            let view = read_diagram(&db, project.diagram_id).unwrap().unwrap();
            assert_eq!(view.diagram.components.len(), project.components as usize);
            assert!((6..=14).contains(&project.components), "{template:?}");
            assert_eq!(view.diagram.clone().check(), Ok(view.diagram.clone()));

            let document = document::read(&db, project.id).unwrap().unwrap().markdown;
            let outline = document::titled("A", include_str!("document/outline.md"));
            let titles = |text: &str| -> Vec<_> {
                document::sections(text)
                    .into_iter()
                    .map(|section| section.title)
                    .collect()
            };
            assert_eq!(titles(&document), titles(&outline), "{template:?}");
            assert!(document.contains("TODO"), "{template:?}");
            for component in view.diagram.components {
                let row = format!(
                    "| {} | {} |",
                    component.name,
                    component.subtitle.unwrap_or_default()
                );
                assert!(document.contains(&row), "{template:?} has no line {row}");
            }
        }
    }

    #[test]
    fn the_example_is_made_once() {
        let (db, _folder) = store();

        start(&db).unwrap();
        let example = list(&db).unwrap().remove(0);
        assert_eq!(
            (example.name.as_str(), example.components),
            (EXAMPLE_NAME, 8)
        );
        delete(&db, example.id).unwrap();
        delete_forever(&db, example.id).unwrap();
        start(&db).unwrap();

        assert_eq!(listed(&db), [""; 0]);
    }

    #[test]
    fn a_long_name_is_cut_for_its_copy() {
        let name = copy_name(&"é".repeat(80), &HashSet::new());

        assert!(name.ends_with("é (copy)"));
        assert_eq!(name.graphemes(true).count(), 80);
    }
}
