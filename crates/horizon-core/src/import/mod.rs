//! Files that a person or an agent adds to a project. None of them is trusted.

mod cloud;
#[cfg(test)]
mod cloud_tests;
mod copied;
mod dropped;
mod image;
mod images;
mod inflate;
mod svg;
#[cfg(test)]
mod tests;
mod zip;
#[cfg(test)]
mod zip_tests;

use std::sync::mpsc;
use std::thread;
use std::time::Duration;

use rusqlite::{Connection, OptionalExtension, params};
use serde::Serialize;
use specta::Type;
use unicode_segmentation::UnicodeSegmentation;

use crate::db::{Db, DbError};
use crate::model::{AssetKey, ItemId};
use crate::projects::{ProjectError, find};

pub use cloud::{Cloud, CloudPack, CloudReport, cloud_of, import_cloud, list_clouds};
pub use copied::{Copied, CopiedAsset, read_copied};
pub(crate) use dropped::is_picture;
pub use dropped::{dropped_files, read_file, read_zip};
pub(crate) use images::check_aliases;
pub use images::{ProjectImage, delete_image, list_images, rename_image, set_dark_version};

/// The largest file, in bytes.
pub(crate) const MAX_BYTES: usize = 5 * 1024 * 1024;
const TIME: Duration = Duration::from_secs(5);
/// The parser of SVG calls itself for each level.
const STACK: usize = 16 * 1024 * 1024;
const MAX_NAME: usize = 80;

#[derive(Debug, thiserror::Error)]
pub enum ImportError {
    #[error("this is not an SVG, PNG, JPG or WebP file")]
    UnsupportedType,
    #[error("an image has at most 5 MB")]
    TooLarge,
    #[error("this image has too many shapes: simplify it, or use a PNG")]
    TooComplex,
    #[error("this image is damaged: {0}")]
    Damaged(String),
    #[error("this image was refused because it is not safe: {0}")]
    Unsafe(&'static str),
    #[error("this file cannot be read")]
    Unreadable,
    #[error("this ZIP was refused: {0}")]
    Zip(&'static str),
    #[error("this does not look like the {0} icon pack")]
    OtherPack(String),
    #[error("the import was stopped")]
    Stopped,
    #[error("reading this image takes too long")]
    Timeout,
    #[error(
        "the dark version must be the same type of file as the first one: two SVG, or two images"
    )]
    OtherType,
    #[error("this image does not exist any more")]
    NoImage,
    #[error("this cannot be pasted: {0}")]
    Copied(String),
    #[error("{0}")]
    Name(String),
    #[error(transparent)]
    Project(#[from] ProjectError),
}

impl From<DbError> for ImportError {
    fn from(error: DbError) -> Self {
        Self::Project(error.into())
    }
}

/// An image written again by Horizon: nothing else of the file is kept.
#[derive(Debug)]
struct Clean {
    mime: &'static str,
    data: Vec<u8>,
    has_other_font: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
pub struct ImportedAsset {
    pub key: AssetKey,
    pub name: String,
    /// Its texts use a font that Horizon does not have: they are drawn with ours.
    pub has_other_font: bool,
    /// The project had this image already: its name did not change.
    pub was_there: bool,
}

/// A file of a ZIP that was not added.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
pub struct Refused {
    pub name: String,
    pub reason: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
pub struct ZipReport {
    pub added: u32,
    /// How many the project had already.
    pub already: u32,
    pub refused: Vec<Refused>,
}

/// Adds the images of a ZIP to a project. The folder of each one is its category. `tell` hears how many are done and
/// how many there are, and answers whether to go on.
///
/// # Errors
/// When the ZIP is refused, when `tell` stops it, or when the project does not exist. Nothing is saved then.
pub fn import_zip(
    db: &Db,
    project: ItemId,
    data: &[u8],
    tell: &dyn Fn(u32, u32) -> bool,
) -> Result<ZipReport, ImportError> {
    let zip = zip::Zip::open(data)?;
    if zip.images.is_empty() {
        return Err(ImportError::Zip("there is no image in it"));
    }
    let wanted = zip.images.iter().map(|file| (file, &*file.name)).collect();
    let (images, refused) = zip::clean_all(&zip, wanted, tell)?;
    let total = images.len();
    let added = db.write(|db| {
        find(db, project)?;
        let mut added = 0;
        for (path, image) in images {
            let folder = path.rsplit('/').nth(1).map(title);
            if !insert(db, project, None, path, folder, image)?.was_there {
                added += 1;
            }
        }
        Ok::<_, ImportError>(added)
    })?;
    Ok(ZipReport {
        added,
        already: total as u32 - added,
        refused,
    })
}

/// Adds an image to a project. The same image twice gives the one that is there.
///
/// # Errors
/// When the file is refused, or when the project does not exist. Nothing is saved then.
pub fn import_asset(
    db: &Db,
    project: ItemId,
    file_name: &str,
    data: Vec<u8>,
) -> Result<ImportedAsset, ImportError> {
    save(db, project, None, file_name, data)
}

/// The same, for an image that a diagram already names.
///
/// # Errors
/// When the file is refused, or when the id is taken.
pub(crate) fn import_with_id(
    db: &Db,
    project: ItemId,
    id: ItemId,
    file_name: &str,
    data: Vec<u8>,
) -> Result<ImportedAsset, ImportError> {
    save(db, project, Some(id), file_name, data)
}

fn save(
    db: &Db,
    project: ItemId,
    id: Option<ItemId>,
    file_name: &str,
    data: Vec<u8>,
) -> Result<ImportedAsset, ImportError> {
    let image = read(data)?;
    db.write(|db| {
        find(db, project)?;
        insert(db, project, id, file_name, None, image)
    })
}

fn insert(
    db: &Connection,
    project: ItemId,
    id: Option<ItemId>,
    file_name: &str,
    category: Option<String>,
    image: Clean,
) -> Result<ImportedAsset, ImportError> {
    let hash = crate::document::hash(&image.data);
    // one question each: with both in one, SQLite does not use the index
    let (search, value) = match id {
        Some(id) => (
            "SELECT id, name FROM assets WHERE project_id = ?1 AND id = ?2",
            id.to_string(),
        ),
        None => (
            "SELECT id, name FROM assets WHERE project_id = ?1 AND sha256 = ?2",
            hash.clone(),
        ),
    };
    let saved = db
        .prepare_cached(search)
        .map_err(DbError::from)?
        .query_row([project.to_string(), value], |row| {
            Ok((crate::db::diagram::word(row, "id")?, row.get("name")?))
        })
        .optional()
        .map_err(DbError::from)?;
    let was_there = saved.is_some();
    let (id, name) = match saved {
        Some(saved) => saved,
        None => {
            let (id, name) = (id.unwrap_or_else(ItemId::new), nice_name(file_name));
            db.execute(
                "INSERT INTO assets (id, project_id, name, mime, data_light, sha256, category)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
                params![
                    id.to_string(),
                    project.to_string(),
                    name,
                    image.mime,
                    image.data,
                    hash,
                    category
                ],
            )
            .map_err(DbError::from)?;
            (id, name)
        }
    };
    Ok(ImportedAsset {
        key: AssetKey::Project(id),
        name,
        has_other_font: image.has_other_font,
        was_there,
    })
}

fn read(data: Vec<u8>) -> Result<Clean, ImportError> {
    if data.len() > MAX_BYTES {
        return Err(ImportError::TooLarge);
    }
    in_time(TIME, move || clean(&data))
}

/// The type is read from the content: a name can say anything.
fn clean(data: &[u8]) -> Result<Clean, ImportError> {
    if image::is_image(data) {
        return image::clean(data);
    }
    svg::clean(data)
}

/// Runs in a thread of its own, so that a file that breaks a library does not stop the app.
/// shortcut: a thread cannot be stopped, what `svg` counts first keeps it short. Use a process if one ever stays
fn in_time<T: Send + 'static>(
    time: Duration,
    work: impl FnOnce() -> Result<T, ImportError> + Send + 'static,
) -> Result<T, ImportError> {
    let (send, answer) = mpsc::channel();
    let broken = |what: &str| ImportError::Damaged(what.to_owned());
    thread::Builder::new()
        .stack_size(STACK)
        .spawn(move || send.send(work()))
        .map_err(|_| broken("the computer is too busy to read it"))?;
    match answer.recv_timeout(time) {
        Ok(answer) => answer,
        Err(mpsc::RecvTimeoutError::Timeout) => Err(ImportError::Timeout),
        Err(mpsc::RecvTimeoutError::Disconnected) => Err(broken("it cannot be read")),
    }
}

/// "my-logo_v2.svg" is "My logo v2".
fn nice_name(file: &str) -> String {
    let file = file.rsplit(['/', '\\']).next().unwrap_or_default();
    let stem = match file.rsplit_once('.') {
        Some((stem, _)) if !stem.is_empty() => stem,
        _ => file,
    };
    title(stem)
}

fn title(text: &str) -> String {
    let words: Vec<&str> = text
        .split(|c: char| c.is_whitespace() || c.is_control() || matches!(c, '-' | '_'))
        .filter(|word| !word.is_empty())
        .collect();
    let name: String = words.join(" ").graphemes(true).take(MAX_NAME).collect();
    let mut letters = name.trim_end().chars();
    match letters.next() {
        Some(first) => first.to_uppercase().chain(letters).collect(),
        None => "Image".to_owned(),
    }
}
