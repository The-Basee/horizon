//! A picture that an agent takes from the linked folder.

use std::fs;
use std::path::Path;

use super::SyncError;
use crate::import::{is_picture, read_file};

/// The content of a picture in the linked folder. The answer is the same for a file that is not there, that is outside
/// of the folder, also through a link, or that is not a picture: an agent learns nothing about the rest of the computer.
///
/// # Errors
/// `NotLinked`, or `NoPicture`.
pub(crate) fn read_picture(folder: Option<&str>, path: &str) -> Result<Vec<u8>, SyncError> {
    let folder = Path::new(folder.ok_or(SyncError::NotLinked)?);
    let real = |path: &Path| fs::canonicalize(path).map_err(|_| SyncError::NoPicture);
    let file = real(&folder.join(path))?;
    if !file.starts_with(real(folder)?) || !is_picture(&file) {
        return Err(SyncError::NoPicture);
    }
    read_file(&file).map_err(|_| SyncError::NoPicture)
}

#[cfg(test)]
mod tests {
    use super::*;

    const SVG: &str = "<svg/>";

    #[test]
    fn import_outside_folder() {
        let other = tempfile::tempdir().unwrap();
        let folder = tempfile::tempdir().unwrap();
        let root = folder.path();
        fs::write(other.path().join("a.svg"), SVG).unwrap();
        fs::create_dir(root.join("docs")).unwrap();
        fs::write(root.join("docs/a.svg"), SVG).unwrap();
        fs::write(root.join("secrets.env"), "KEY=1").unwrap();
        #[cfg(unix)]
        {
            use std::os::unix::fs::symlink;
            symlink(other.path().join("a.svg"), root.join("link.svg")).unwrap();
            symlink(other.path(), root.join("out")).unwrap();
            symlink(root.join("secrets.env"), root.join("env.svg")).unwrap();
        }
        let read = |path: &str| read_picture(root.to_str(), path);
        let outside = other.path().join("a.svg");
        let up = format!("../{}/a.svg", other.path().file_name().unwrap().display());

        for path in ["docs/a.svg", "./docs/../docs/a.svg"] {
            assert_eq!(read(path).unwrap(), SVG.as_bytes(), "{path}");
        }
        let inside = root.join("docs/a.svg");
        assert!(read(inside.to_str().unwrap()).is_ok());
        for path in [
            "",
            "docs",
            "nope.svg",
            "secrets.env",
            "link.svg",
            "out/a.svg",
            "env.svg",
            "/etc/passwd",
            &up,
            outside.to_str().unwrap(),
        ] {
            assert!(matches!(read(path), Err(SyncError::NoPicture)), "{path}");
        }
        assert!(matches!(
            read_picture(None, "a.svg"),
            Err(SyncError::NotLinked)
        ));
    }
}
