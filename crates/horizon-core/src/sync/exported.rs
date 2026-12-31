//! The pictures that an agent asks for: `horizon/<name>.<type>`, and nothing outside of that folder.

use std::fs;
use std::path::Path;
use std::sync::PoisonError;

use super::{DIAGRAM, FOLDER, ONE_PASS, PICTURE, Pass, SyncError, files};
use crate::db::Db;
use crate::document::hash;
use crate::export::{Format, is_reserved};
use crate::model::ItemId;
use crate::projects;

/// The longest name, without its ending.
const MAX_NAME: usize = 81;

/// The path of the file in the linked folder, such as `horizon/shop.png`. The ending can be in `name` or not.
///
/// # Errors
/// `FileName` for a path, and for a name that one of the three systems refuses or that Horizon uses itself.
pub fn check_name(name: &str, format: Format) -> Result<String, SyncError> {
    let refused = || SyncError::FileName(name.chars().take(MAX_NAME).collect());
    let ending = format!(".{}", format.ending());
    let stem = name.strip_suffix(&ending).unwrap_or(name);
    let is_plain = |c: char| c.is_ascii_alphanumeric() || " _.-".contains(c);
    let is_right = stem.starts_with(|c: char| c.is_ascii_alphanumeric())
        && stem.len() <= MAX_NAME
        && stem.chars().all(is_plain)
        && !is_reserved(&stem.to_ascii_lowercase());
    let path = format!("{FOLDER}/{stem}{ending}");
    // `Diagram.svg` is the same file on some systems
    let is_taken = [DIAGRAM, PICTURE]
        .iter()
        .any(|ours| path.eq_ignore_ascii_case(ours));
    if is_right && !is_taken {
        Ok(path)
    } else {
        Err(refused())
    }
}

/// Writes a picture in the linked folder. One that Horizon exported before and that nobody changed is replaced.
/// Answers its path in the folder.
///
/// # Errors
/// `NotLinked`, `FileName`, `NotOurs`, or `NotWritten` when the folder is not there, is a link or refuses the file.
pub fn export(
    db: &Db,
    project: ItemId,
    name: &str,
    format: Format,
    bytes: &[u8],
) -> Result<String, SyncError> {
    let path = check_name(name, format)?;
    let _one = ONE_PASS.lock().unwrap_or_else(PoisonError::into_inner);
    let root = projects::get(db, project)?
        .folder
        .ok_or(SyncError::NotLinked)?;
    let pass = Pass {
        db,
        project,
        root: root.into(),
    };
    // the folder was saved without a link in its path: another real path means that one was put there since
    let is_real = |path: &Path| fs::canonicalize(path).is_ok_and(|real| real == path);
    let folder = pass.root.join(FOLDER);
    if !pass.root.is_dir() {
        return Err(SyncError::NotWritten(std::io::ErrorKind::NotFound.into()));
    }
    files::make_folder(&folder).map_err(SyncError::NotWritten)?;
    if !is_real(&folder) {
        let error = std::io::Error::other("the folder is behind a link");
        return Err(SyncError::NotWritten(error));
    }
    let target = pass.root.join(&path);
    let seen = files::read(&target, usize::MAX).map_err(SyncError::NotWritten)?;
    if let Some(seen) = &seen
        && pass.synced(&path)? != Some(hash(seen))
        && seen != bytes
    {
        return Err(SyncError::NotOurs(path));
    }
    files::write(&target, bytes, seen.as_deref()).map_err(SyncError::NotWritten)?;
    pass.remember(&path, &hash(bytes))?;
    Ok(path)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::kit::tests::Bench;
    use crate::sync::link;

    struct Linked {
        bench: Bench,
        project: ItemId,
        folder: tempfile::TempDir,
    }

    impl Linked {
        fn new() -> Self {
            let bench = Bench::real();
            let project = projects::create(&bench.db, "Shop", None).unwrap().id;
            let folder = tempfile::tempdir().unwrap();
            link(&bench.db, project, folder.path()).unwrap();
            Self {
                bench,
                project,
                folder,
            }
        }

        fn export(&self, name: &str, bytes: &[u8]) -> Result<String, SyncError> {
            export(&self.bench.db, self.project, name, Format::Svg, bytes)
        }
    }

    #[test]
    fn names_that_are_accepted() {
        let longest = "a".repeat(MAX_NAME);
        for name in ["shop", "Payment flow 2", "v1.2_final-b", &longest] {
            assert_eq!(
                check_name(name, Format::Png).unwrap(),
                format!("horizon/{name}.png")
            );
        }
        assert_eq!(check_name("a.png", Format::Png).unwrap(), "horizon/a.png");
        assert_eq!(
            check_name("a.png", Format::Svg).unwrap(),
            "horizon/a.png.svg"
        );
        assert_eq!(
            check_name("diagram", Format::Png).unwrap(),
            "horizon/diagram.png"
        );
    }

    #[test]
    fn path_parent_and_path_absolute_and_name_reserved_on_windows() {
        let linked = Linked::new();
        let too_long = "a".repeat(MAX_NAME + 1);
        for name in [
            "",
            ".svg",
            "../x.svg",
            "..",
            "a/../../x",
            "/etc/x",
            "a/b",
            "a\\b",
            "C:x",
            "\\\\pc\\x",
            ".hidden",
            " a",
            "-a",
            "é",
            "a\0",
            "a\nb",
            "con",
            "CON.svg",
            "nul.txt",
            "Com1",
            "con .x",
            &too_long,
            // the file that Horizon keeps in step
            "diagram",
            "Diagram.svg",
        ] {
            assert!(
                matches!(linked.export(name, b"<svg/>"), Err(SyncError::FileName(_))),
                "{name:?}"
            );
        }
        assert_eq!(fs::read_dir(linked.folder.path()).unwrap().count(), 0);
    }

    #[test]
    fn the_folder_is_made_and_only_our_file_is_replaced() {
        let linked = Linked::new();
        assert_eq!(linked.export("shop", b"one").unwrap(), "horizon/shop.svg");
        linked.export("shop", b"two").unwrap();
        let file = linked.folder.path().join("horizon/shop.svg");
        assert_eq!(fs::read(&file).unwrap(), b"two");

        fs::write(&file, "of a person").unwrap();

        assert!(matches!(
            linked.export("shop", b"three"),
            Err(SyncError::NotOurs(_))
        ));
        assert_eq!(fs::read(&file).unwrap(), b"of a person");
    }

    #[test]
    fn a_project_without_a_folder_or_with_one_that_left() {
        let linked = Linked::new();
        let other = projects::create(&linked.bench.db, "B", None).unwrap().id;
        let error = export(&linked.bench.db, other, "a", Format::Svg, b"").unwrap_err();
        assert!(matches!(error, SyncError::NotLinked), "{error}");

        fs::remove_dir(linked.folder.path()).unwrap();
        assert!(matches!(
            linked.export("a", b""),
            Err(SyncError::NotWritten(_))
        ));
        assert!(!linked.folder.path().exists());
    }

    #[cfg(unix)]
    #[test]
    fn path_symlink() {
        use std::os::unix::fs::symlink;
        let linked = Linked::new();
        let other = tempfile::tempdir().unwrap();
        let horizon = linked.folder.path().join("horizon");

        symlink(other.path(), &horizon).unwrap();
        assert!(matches!(
            linked.export("a", b"x"),
            Err(SyncError::NotWritten(_))
        ));
        fs::remove_file(&horizon).unwrap();

        fs::create_dir(&horizon).unwrap();
        symlink(other.path().join("a.svg"), horizon.join("a.svg")).unwrap();
        assert!(linked.export("a", b"x").is_err());

        assert_eq!(fs::read_dir(other.path()).unwrap().count(), 0);
    }
}
