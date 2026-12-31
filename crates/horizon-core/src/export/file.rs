//! Writing the file, whole or not at all.

use std::io::{self, ErrorKind, Write};
use std::path::{Path, PathBuf};

use unicode_segmentation::UnicodeSegmentation;

use super::{ExportError, Format};

/// The longest name, without its ending.
const MAX_NAME: usize = 80;

/// Writes a new file in this folder, named after `title`. A file that is there is never replaced. Answers its name.
///
/// # Errors
/// Nothing is left in the folder then.
pub fn save(
    folder: &Path,
    title: &str,
    format: Format,
    bytes: &[u8],
) -> Result<String, ExportError> {
    let mut builder = tempfile::Builder::new();
    // a picture is made to be shared: the temporary file would be for its owner alone
    #[cfg(unix)]
    builder.permissions(std::os::unix::fs::PermissionsExt::from_mode(0o666));
    let mut file = builder.tempfile_in(folder).map_err(refused)?;
    file.write_all(bytes).map_err(refused)?;
    file.as_file().sync_all().map_err(refused)?;

    let (name, ending) = (file_name(title), format.ending());
    let mut number = 1;
    loop {
        let name = match number {
            1 => format!("{name}.{ending}"),
            _ => format!("{name}-{number}.{ending}"),
        };
        match file.persist_noclobber(folder.join(&name)) {
            Ok(_) => return Ok(name),
            Err(error) if error.error.kind() == ErrorKind::AlreadyExists => {
                file = error.file;
                number += 1;
            }
            Err(error) => return Err(refused(error.error)),
        }
    }
}

/// Where a file that `save` wrote is.
///
/// # Errors
/// `Gone` when it is not there, or when `name` is a path.
pub fn saved(folder: &Path, name: &str) -> Result<PathBuf, ExportError> {
    let path = folder.join(name);
    let is_name = Path::new(name).file_name().is_some_and(|last| last == name);
    if is_name && path.is_file() {
        Ok(path)
    } else {
        Err(ExportError::Gone)
    }
}

fn refused(error: io::Error) -> ExportError {
    match error.kind() {
        ErrorKind::NotFound | ErrorKind::NotADirectory => ExportError::NoFolder,
        ErrorKind::StorageFull | ErrorKind::QuotaExceeded => ExportError::DiskFull,
        ErrorKind::PermissionDenied | ErrorKind::ReadOnlyFilesystem => ExportError::ReadOnly,
        _ => ExportError::File(error),
    }
}

/// "Shop: API / v2" is "shop-api-v2". It is a valid name on the three systems.
pub(crate) fn file_name(title: &str) -> String {
    let words: Vec<_> = title
        .split(|c: char| c.is_whitespace() || c.is_control() || r#"-<>:"/\|?*"#.contains(c))
        .filter(|word| !word.is_empty())
        .map(str::to_lowercase)
        .collect();
    let name: String = words.join("-").graphemes(true).take(MAX_NAME).collect();
    let name = name.trim_matches(['.', '-']);
    match (name.is_empty(), is_reserved(name)) {
        (true, _) => "diagram".to_owned(),
        (_, true) => format!("diagram-{name}"),
        _ => name.to_owned(),
    }
}

/// Whether Windows keeps this name, in lower case, for a device: `con`, `com1.backup`.
pub(crate) fn is_reserved(name: &str) -> bool {
    let stem = name.split('.').next().unwrap_or_default().trim_end();
    matches!(stem, "con" | "prn" | "aux" | "nul")
        || stem
            .strip_prefix("com")
            .or_else(|| stem.strip_prefix("lpt"))
            .is_some_and(|rest| rest.chars().count() == 1 && rest != "0")
}

#[cfg(test)]
mod tests {
    use std::fs;

    use super::*;

    #[test]
    fn file_name_table() {
        for (title, name) in [
            ("Shop", "shop"),
            ("Shop: API / v2", "shop-api-v2"),
            (r#"a<b>c"d\e|f?g*h"#, "a-b-c-d-e-f-g-h"),
            ("../../etc/passwd", "etc-passwd"),
            ("  End. ", "end"),
            ("\u{0}\n", "diagram"),
            ("", "diagram"),
            ("...", "diagram"),
            ("CON", "diagram-con"),
            ("com1.backup", "diagram-com1.backup"),
            ("Company", "company"),
            ("قاعدة البيانات", "قاعدة-البيانات"),
        ] {
            assert_eq!(file_name(title), name, "{title:?}");
        }
        assert_eq!(file_name(&"é".repeat(200)), "é".repeat(80));
    }

    #[test]
    fn atomic_write() {
        let folder = tempfile::tempdir().unwrap();
        let send = |text: &str| save(folder.path(), "A", Format::Svg, text.as_bytes()).unwrap();

        assert_eq!(
            [send("1"), send("2"), send("3")],
            ["a.svg", "a-2.svg", "a-3.svg"]
        );

        let read = |name: &str| fs::read_to_string(folder.path().join(name)).unwrap();
        assert_eq!([read("a.svg"), read("a-3.svg")], ["1", "3"]);
        assert_eq!(fs::read_dir(folder.path()).unwrap().count(), 3);
    }

    #[test]
    fn only_a_file_of_the_folder_is_shown() {
        let folder = tempfile::tempdir().unwrap();
        let inside = folder.path().join("inside");
        fs::create_dir(&inside).unwrap();
        fs::write(folder.path().join("secret"), "").unwrap();
        let name = save(&inside, "A", Format::Svg, b"").unwrap();

        assert_eq!(saved(&inside, &name).unwrap(), inside.join("a.svg"));
        let outside = folder.path().join("secret");
        for name in ["gone.svg", "", ".", "../secret", outside.to_str().unwrap()] {
            assert!(
                matches!(saved(&inside, name), Err(ExportError::Gone)),
                "{name}"
            );
        }
    }

    #[test]
    fn a_folder_that_is_gone_or_closed_says_so() {
        let folder = tempfile::tempdir().unwrap();
        let send = |path: &Path| save(path, "A", Format::Png, b"1");

        assert!(matches!(
            send(&folder.path().join("gone")),
            Err(ExportError::NoFolder)
        ));
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let closed = folder.path().join("closed");
            fs::create_dir(&closed).unwrap();
            fs::set_permissions(&closed, fs::Permissions::from_mode(0o555)).unwrap();
            // root can write everywhere
            if fs::write(closed.join("try"), "").is_err() {
                assert!(matches!(send(&closed), Err(ExportError::ReadOnly)));
                assert_eq!(fs::read_dir(&closed).unwrap().count(), 0);
            }
        }
    }
}
