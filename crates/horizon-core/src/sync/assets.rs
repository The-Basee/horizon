//! The images a person added, beside the diagram that uses them: `horizon/assets/<name>-<id>.<type>`.

use std::collections::BTreeSet;
use std::fs;
use std::io;
use std::path::Path;

use rusqlite::{OptionalExtension, params};

use super::{Pass, SyncError, files};
use crate::db::DbError;
use crate::document::hash;
use crate::import;
use crate::model::{AssetKey, Diagram, ItemId};

const ASSETS: &str = "horizon/assets";
const TYPES: [(&str, &str); 3] = [
    ("svg", "image/svg+xml"),
    ("png", "image/png"),
    ("jpg", "image/jpeg"),
];

impl Pass<'_> {
    pub(super) fn write_assets(&self, diagram: &Diagram) -> io::Result<()> {
        // by its id: an image keeps its file when it gets another name
        let names = fs::read_dir(self.root.join(ASSETS)).into_iter().flatten();
        let there: BTreeSet<ItemId> = names
            .filter_map(|item| id_of(&item.ok()?.file_name().into_string().ok()?))
            .collect();
        for id in used(diagram) {
            // it never changes: what is there is ours, or a change of the person
            if there.contains(&id) {
                continue;
            }
            let found = self.asset(id).map_err(io::Error::other)?;
            let Some((path, data)) = found else { continue };
            files::make_folder(&self.root.join(ASSETS))?;
            files::write(&self.root.join(&path), &data, None)?;
            self.remember(&path, &hash(&data))
                .map_err(io::Error::other)?;
        }
        Ok(())
    }

    /// Removes the images that are not used any more, when Horizon wrote them and nobody changed them.
    pub(super) fn remove_old_assets(&self, diagram: &Diagram) -> Result<(), SyncError> {
        let written: Vec<(String, String)> = self.db.read(|db| {
            let mut statement = db.prepare_cached(
                "SELECT path, synced_hash FROM synced_files WHERE project_id = ?1 AND path LIKE 'horizon/assets/%'",
            )?;
            let rows = statement.query_map([self.project.to_string()], |row| {
                Ok((row.get(0)?, row.get(1)?))
            })?;
            Ok(rows.collect::<Result<_, _>>()?)
        })?;
        let used = used(diagram);
        for (path, synced) in written {
            if id_of(&path).is_some_and(|id| used.contains(&id)) {
                continue;
            }
            // the list can come from the backup of somebody else: nothing is removed outside this folder
            let Some(name) = Path::new(&path).file_name() else {
                continue;
            };
            let file = self.root.join(ASSETS).join(name);
            if let Ok(Some(data)) = files::read(&file, import::MAX_BYTES)
                && hash(&data) == synced
                && let Err(error) = fs::remove_file(&file)
            {
                eprintln!("an unused image stays in the folder: {error}");
            }
            self.db.write::<_, DbError>(|db| {
                db.execute(
                    "DELETE FROM synced_files WHERE project_id = ?1 AND path = ?2",
                    [&self.project.to_string(), &path],
                )?;
                Ok(())
            })?;
        }
        Ok(())
    }

    /// Adds the images of the folder that the diagram names. Each is cleaned like any image. One that is missing or
    /// refused shows the first letter of the component.
    pub(super) fn load_assets(&self, diagram: &Diagram) -> Result<(), SyncError> {
        let folder = self.root.join(ASSETS);
        // `horizon` itself was checked with the diagram
        if !folder.symlink_metadata().is_ok_and(|about| about.is_dir()) {
            return Ok(());
        }
        let used = used(diagram);
        let names = fs::read_dir(&folder).into_iter().flatten();
        for name in names.filter_map(|item| item.ok()?.file_name().into_string().ok()) {
            let Some(id) = id_of(&name).filter(|id| used.contains(id)) else {
                continue;
            };
            let Ok(Some(data)) = files::read(&folder.join(&name), import::MAX_BYTES) else {
                continue;
            };
            if let Err(error) =
                import::import_with_id(self.db, self.project, id, &title(&name), data)
            {
                eprintln!("an image of the folder was not added: {error}");
            }
        }
        Ok(())
    }

    fn asset(&self, id: ItemId) -> Result<Option<(String, Vec<u8>)>, DbError> {
        self.db.read(|db| {
            let row: Option<(String, String, Vec<u8>)> = db
                .prepare_cached(
                    "SELECT name, mime, data_light FROM assets WHERE id = ?1 AND project_id = ?2",
                )?
                .query_row(params![id.to_string(), self.project.to_string()], |row| {
                    Ok((row.get(0)?, row.get(1)?, row.get(2)?))
                })
                .optional()?;
            Ok(row.and_then(|(name, mime, data)| {
                let (ending, _) = TYPES.iter().find(|(_, other)| *other == mime)?;
                let name = crate::export::file_name(&name);
                Some((format!("{ASSETS}/{name}-{id}.{ending}"), data))
            }))
        })
    }
}

fn used(diagram: &Diagram) -> BTreeSet<ItemId> {
    let components = diagram.components.iter().map(|item| &item.asset);
    let groups = diagram.groups.iter().map(|item| &item.asset);
    components
        .chain(groups)
        .filter_map(|icon| match icon {
            Some(AssetKey::Project(id)) => Some(*id),
            _ => None,
        })
        .collect()
}

/// The id at the end of the name of a file.
fn id_of(name: &str) -> Option<ItemId> {
    let (stem, _) = name.rsplit_once('.')?;
    ItemId::parse(stem.get(stem.len().checked_sub(36)?..)?)
}

/// The name of the image, without its id.
fn title(name: &str) -> String {
    let end = name.rfind('.').unwrap_or(name.len()).saturating_sub(37);
    format!("{}.svg", name.get(..end).unwrap_or_default())
}
