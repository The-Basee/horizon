//! Reading and writing in the folder of a person. A file is written whole or not at all, and a link is never followed.

use std::fs;
use std::io::{self, ErrorKind, Write};
use std::path::{Path, PathBuf};

/// How the name of a file starts until it is whole.
pub const TEMPORARY: &str = ".horizon-";

/// The text of a file, `None` when it is not there.
pub(super) fn read(path: &Path, most: usize) -> io::Result<Option<Vec<u8>>> {
    let about = match fs::symlink_metadata(path) {
        Err(error) if error.kind() == ErrorKind::NotFound => return Ok(None),
        about => about?,
    };
    let other = |text: &str| Err(io::Error::new(ErrorKind::InvalidData, text));
    if !about.is_file() {
        return other("it is a link or a folder, not a file");
    }
    if about.len() > most as u64 {
        return other("it is too large");
    }
    fs::read(path).map(Some)
}

/// `seen` is what the caller has read there: a change made in between is kept, and refused as `ResourceBusy`.
pub(super) fn write(path: &Path, bytes: &[u8], seen: Option<&[u8]>) -> io::Result<()> {
    let folder = path.parent().ok_or(ErrorKind::NotFound)?;
    let mut builder = tempfile::Builder::new();
    builder.prefix(TEMPORARY);
    #[cfg(unix)]
    builder.permissions(std::os::unix::fs::PermissionsExt::from_mode(0o666));
    let mut file = builder.tempfile_in(folder)?;
    file.write_all(bytes)?;
    file.as_file().sync_all()?;
    if let Ok(about) = fs::metadata(path) {
        fs::set_permissions(file.path(), about.permissions())?;
    }
    if read(path, usize::MAX)?.as_deref() != seen {
        return Err(ErrorKind::ResourceBusy.into());
    }
    file.persist(path).map_err(|error| error.error)?;
    Ok(())
}

/// `horizon/`, or one of its folders. It is made when it is not there.
pub(super) fn make_folder(path: &Path) -> io::Result<()> {
    match fs::symlink_metadata(path) {
        Ok(about) if about.is_dir() => Ok(()),
        Ok(_) => Err(io::Error::new(
            ErrorKind::InvalidData,
            "it is a link or a file, not a folder",
        )),
        Err(error) if error.kind() == ErrorKind::NotFound => fs::create_dir(path),
        Err(error) => Err(error),
    }
}

/// The name a file really has: `ARCH.md` is `arch.md` on a system that ignores case.
pub(super) fn real_path(folder: &Path, name: &str) -> PathBuf {
    let path = folder.join(name);
    if path.exists() {
        let names: Vec<_> = fs::read_dir(folder)
            .into_iter()
            .flatten()
            .filter_map(|item| item.ok()?.file_name().into_string().ok())
            .collect();
        if !names.iter().any(|other| other == name)
            && let Some(other) = names.iter().find(|other| other.eq_ignore_ascii_case(name))
        {
            return folder.join(other);
        }
    }
    path
}
