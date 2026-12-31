//! Files that a person dropped on the window.

use std::fs::{self, File};
use std::io::Read;
use std::path::{Path, PathBuf};

use super::{ImportError, MAX_BYTES, zip::MAX_ZIP};

const PICTURES: [&str; 5] = ["svg", "png", "jpg", "jpeg", "webp"];

/// What was dropped, with the images of a folder in place of the folder. Its subfolders and links are left out.
#[must_use]
pub fn dropped_files(paths: &[PathBuf]) -> Vec<PathBuf> {
    paths
        .iter()
        .flat_map(|path| {
            if path.is_dir() {
                pictures_of(path)
            } else {
                vec![path.clone()]
            }
        })
        .collect()
}

fn pictures_of(folder: &Path) -> Vec<PathBuf> {
    let mut pictures: Vec<PathBuf> = fs::read_dir(folder)
        .into_iter()
        .flatten()
        .flatten()
        // the type of the entry itself: a link of a folder can lead anywhere
        .filter(|entry| entry.file_type().is_ok_and(|kind| kind.is_file()))
        .map(|entry| entry.path())
        .filter(|path| is_picture(path))
        .collect();
    pictures.sort();
    pictures
}

pub(super) fn is_picture(path: &Path) -> bool {
    path.extension()
        .and_then(|end| end.to_str())
        .is_some_and(|end| PICTURES.contains(&end.to_ascii_lowercase().as_str()))
}

/// The content of an image. Of one that is too large, only enough for the import to refuse it.
///
/// # Errors
/// `Unreadable` when it is not a file, or cannot be read.
pub fn read_file(path: &Path) -> Result<Vec<u8>, ImportError> {
    read_most(path, MAX_BYTES)
}

/// The same, for a ZIP.
///
/// # Errors
/// Those of `read_file`.
pub fn read_zip(path: &Path) -> Result<Vec<u8>, ImportError> {
    read_most(path, MAX_ZIP)
}

fn read_most(path: &Path, most: usize) -> Result<Vec<u8>, ImportError> {
    // a pipe or a device never ends
    if !path.is_file() {
        return Err(ImportError::Unreadable);
    }
    let mut data = Vec::new();
    File::open(path)
        .and_then(|file| file.take(most as u64 + 1).read_to_end(&mut data))
        .map_err(|_| ImportError::Unreadable)?;
    Ok(data)
}
