//! The images of a project, once they are added: their names, their dark version, and where they are used.

use rusqlite::{OptionalExtension, params};
use serde::Serialize;
use specta::Type;

use super::{ImportError, read};
use crate::db::{Db, DbError, diagram::word};
use crate::model::{AssetKey, Field, ItemId};
use crate::ops::{
    self, Actor, ApplyError, BatchRequest, BatchResult, ComponentPatch, GroupPatch, IconLookup,
    MAX_OPERATIONS, Operation, Target,
};

const MAX_ALIASES: usize = 20;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
pub struct ProjectImage {
    pub key: AssetKey,
    pub name: String,
    /// The other names it is found by.
    pub aliases: Vec<String>,
    pub has_dark: bool,
    /// The names of the components and groups that have it as their icon.
    pub used_by: Vec<String>,
}

/// The images a person added to a project, the last one first.
///
/// # Errors
/// When the data cannot be read.
pub fn list_images(db: &Db, project: ItemId) -> Result<Vec<ProjectImage>, DbError> {
    let project = project.to_string();
    db.read(|db| {
        let mut statement = db.prepare_cached(
            "SELECT id, name, aliases, data_dark IS NOT NULL AS has_dark
             FROM assets WHERE project_id = ?1 ORDER BY id DESC",
        )?;
        let rows = statement.query_map([&project], |row| {
            let aliases: String = row.get("aliases")?;
            Ok(ProjectImage {
                key: AssetKey::Project(word(row, "id")?),
                name: row.get("name")?,
                aliases: aliases.lines().map(str::to_owned).collect(),
                has_dark: row.get("has_dark")?,
                used_by: Vec::new(),
            })
        })?;
        let mut images = rows.collect::<Result<Vec<_>, _>>()?;
        let mut statement = db.prepare_cached(
            "SELECT i.asset_id, i.name
             FROM (SELECT id, diagram_id, asset_id, name FROM components
                   UNION ALL SELECT id, diagram_id, asset_id, name FROM groups) i
             JOIN diagrams d ON d.id = i.diagram_id
             WHERE d.project_id = ?1 AND i.asset_id LIKE 'project:%' ORDER BY i.id",
        )?;
        let uses = statement.query_map([&project], |row| {
            Ok((word::<AssetKey>(row, "asset_id")?, row.get("name")?))
        })?;
        for item in uses {
            let (key, name) = item?;
            if let Some(image) = images.iter_mut().find(|image| image.key == key) {
                image.used_by.push(name);
            }
        }
        Ok(images)
    })
}

pub(super) fn clean(name: &str) -> Result<String, ImportError> {
    let cleaned = Field::Name.clean(name);
    cleaned.map_err(|problem| ImportError::Name(problem.to_string()))
}

/// The other names of an image, as they are saved.
pub(crate) fn check_aliases(aliases: &[String]) -> Result<Vec<String>, ImportError> {
    if aliases.len() > MAX_ALIASES {
        let message = format!("an image has at most {MAX_ALIASES} other names");
        return Err(ImportError::Name(message));
    }
    aliases.iter().map(|alias| clean(alias)).collect()
}

/// Gives an image another name and other names to be found by.
///
/// # Errors
/// When a name breaks the rules of a name, or when the image does not exist.
pub fn rename_image(
    db: &Db,
    id: ItemId,
    name: &str,
    aliases: &[String],
) -> Result<(), ImportError> {
    let name = clean(name)?;
    let aliases = check_aliases(aliases)?.join("\n");
    change(
        db,
        "UPDATE assets SET name = ?2, aliases = ?3 WHERE id = ?1",
        params![id.to_string(), name, aliases],
    )
}

/// The picture for the dark theme. `None` takes it away: the first one is then for both themes.
///
/// # Errors
/// When the file is refused, or is not of the type of the first picture, or when the image does not exist.
pub fn set_dark_version(db: &Db, id: ItemId, data: Option<Vec<u8>>) -> Result<(), ImportError> {
    let dark = data.map(read).transpose()?;
    if let Some(dark) = &dark {
        let mime: Option<String> = db.read(|db| {
            db.query_row(
                "SELECT mime FROM assets WHERE id = ?1",
                [id.to_string()],
                |row| row.get(0),
            )
            .optional()
            .map_err(DbError::from)
        })?;
        // both pictures share one type in the database
        if mime.ok_or(ImportError::NoImage)? != dark.mime {
            return Err(ImportError::OtherType);
        }
    }
    change(
        db,
        "UPDATE assets SET data_dark = ?2 WHERE id = ?1",
        params![id.to_string(), dark.map(|dark| dark.data)],
    )
}

fn change(db: &Db, sql: &str, values: &[&dyn rusqlite::ToSql]) -> Result<(), ImportError> {
    let changed = db.write(|db| db.execute(sql, values).map_err(DbError::from))?;
    if changed == 0 {
        return Err(ImportError::NoImage);
    }
    Ok(())
}

/// Removes an image. What had it as its icon gets the generic look first, as a change that the history shows. Undo
/// gives the icon back only by its name: a letter is drawn.
///
/// # Errors
/// When the data cannot be written.
pub fn delete_image(
    db: &Db,
    icons: &dyn IconLookup,
    id: ItemId,
) -> Result<Option<(ItemId, BatchResult)>, ApplyError> {
    let diagram_id: Option<ItemId> = db.read(|db| {
        db.query_row(
            "SELECT d.id FROM assets a JOIN diagrams d ON d.project_id = a.project_id WHERE a.id = ?1",
            [id.to_string()],
            |row| word(row, "id"),
        )
        .optional()
        .map_err(DbError::from)
    })?;
    let Some(diagram_id) = diagram_id else {
        return Ok(None);
    };
    let mut last = None;
    if let Some(view) = ops::read_diagram(db, diagram_id)? {
        let icon = Some(AssetKey::Project(id));
        let components = view.diagram.components.iter();
        let groups = view.diagram.groups.iter();
        let changes: Vec<Operation> =
            components
                .filter(|item| item.asset == icon)
                .map(|item| Operation::UpdateComponent {
                    target: Target::Id(item.id),
                    patch: ComponentPatch {
                        icon: Some(None),
                        ..ComponentPatch::default()
                    },
                })
                .chain(groups.filter(|item| item.asset == icon).map(|item| {
                    Operation::UpdateGroup {
                        target: Target::Id(item.id),
                        patch: GroupPatch {
                            icon: Some(None),
                            ..GroupPatch::default()
                        },
                    }
                }))
                .collect();
        for operations in changes.chunks(MAX_OPERATIONS) {
            let request = BatchRequest {
                diagram_id,
                actor: Actor::User,
                operations: operations.to_vec(),
                expected_revision: None,
            };
            last = Some((diagram_id, ops::apply_batch(db, icons, request)?));
        }
    }
    db.write(|db| {
        db.execute("DELETE FROM assets WHERE id = ?1", [id.to_string()])
            .map_err(DbError::from)
    })?;
    Ok(last)
}
