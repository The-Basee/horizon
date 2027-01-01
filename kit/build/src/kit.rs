//! From the packs to the two files.

use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::{fs, io};

use resvg::usvg::fontdb::Database;
use serde_json::Value;

use crate::pack::{self, Background, Entry, Pack};
use crate::picture::{self, Picture, PictureError};
use crate::{database, preview};

#[derive(Debug, thiserror::Error)]
pub enum KitError {
    #[error("{file}: {1}", file = .0.display())]
    Read(PathBuf, io::Error),
    #[error("{file}: {1}", file = .0.display())]
    Json(PathBuf, serde_json::Error),
    #[error("{file}: the pack is named `{1}`, not as its folder", file = .0.display())]
    PackName(PathBuf, String),
    #[error("{}: `{key}` has no {field}", file.display())]
    Missing {
        file: PathBuf,
        key: String,
        field: &'static str,
    },
    #[error("{file}: `{1}` is not a key: use small letters, numbers and dashes", file = .0.display())]
    BadKey(PathBuf, String),
    #[error("{file}: `{1}` has an alias that is empty or on two lines", file = .0.display())]
    BadAlias(PathBuf, String),
    #[error("{file}: `{1}` is not a file of the pack: use its name only", file = .0.display())]
    Outside(PathBuf, String),
    #[error("the key `{key}` is used twice: in {} and in {}", first.display(), second.display())]
    SameKey {
        key: String,
        first: PathBuf,
        second: PathBuf,
    },
    #[error("{file}: {1}", file = .0.display())]
    Picture(PathBuf, PictureError),
    #[error("kit.db: {0}")]
    Database(#[from] rusqlite::Error),
}

/// An entry with its pictures, ready to be written.
#[derive(Debug)]
pub struct Icon<'a> {
    pub pack: &'a str,
    pub entry: &'a Entry,
    pub light: String,
    pub dark: Option<String>,
    pub background: Background,
}

#[derive(Debug)]
pub struct Built {
    pub icons: usize,
    pub warnings: Vec<String>,
}

/// Reads every pack, then writes `kit.db` and `preview.html` in `out`.
///
/// # Errors
/// At the first entry that breaks a rule. The files of the last build are then left as they are.
pub fn build(packs: &Path, out: &Path) -> Result<Built, KitError> {
    let packs = pack::read(packs)?;
    let mut icons = Vec::new();
    for pack in &packs {
        let fonts = Arc::new(fonts(&pack.folder)?);
        for entry in &pack.entries {
            icons.push(icon(pack, entry, &fonts)?);
        }
    }

    let (file, unfinished) = (out.join("kit.db"), out.join("kit.db.tmp"));
    let failed = |path: &Path| {
        let path = path.to_owned();
        move |error| KitError::Read(path, error)
    };
    if unfinished.exists() {
        fs::remove_file(&unfinished).map_err(failed(&unfinished))?;
    }
    database::write(&unfinished, &packs, &icons)?;
    fs::rename(&unfinished, &file).map_err(failed(&file))?;
    let page = out.join("preview.html");
    fs::write(&page, preview::page(&packs, &icons)).map_err(failed(&page))?;

    Ok(Built {
        icons: icons.len(),
        warnings: pack::shared_aliases(&packs),
    })
}

fn icon<'a>(pack: &'a Pack, entry: &'a Entry, fonts: &Arc<Database>) -> Result<Icon<'a>, KitError> {
    let text = |name: &String| {
        let file = pack.folder.join(name);
        match fs::read_to_string(&file) {
            Ok(text) => Ok((file, text)),
            Err(error) => Err(KitError::Read(file, error)),
        }
    };
    let picture = |(file, text): &(PathBuf, String), names| {
        Picture::read(&with_colors(text, names), fonts)
            .map_err(|error| KitError::Picture(file.clone(), error))
    };
    let first = text(&entry.light)?;
    let light = picture(&first, LIGHT)?;
    let dark = match &entry.dark {
        Some(name) => Some(picture(&text(name)?, DARK)?),
        // one file that follows the theme
        None if first.1.contains("var-") => Some(picture(&first, DARK)?),
        None => None,
    };
    let background = entry
        .background
        .unwrap_or_else(|| picture::background(&light, dark.as_ref(), color("node")));
    Ok(Icon {
        pack: &pack.pack,
        entry,
        light: light.svg,
        dark: dark.map(|picture| picture.svg),
        background,
    })
}

/// The names of colours a picture can use, and the colour of the design each one is in a theme.
type ColorNames = [(&'static str, &'static str); 3];
const LIGHT: ColorNames = [
    ("var-ink", "textOnLight"),
    ("var-accent", "line"),
    ("var-surface", "starlight"),
];
const DARK: ColorNames = [
    ("var-ink", "starlight"),
    ("var-accent", "line"),
    ("var-surface", "node"),
];

fn with_colors(svg: &str, names: ColorNames) -> String {
    if !svg.contains("var-") {
        return svg.to_owned();
    }
    names.iter().fold(svg.to_owned(), |svg, (name, token)| {
        svg.replace(name, &hex(color(token)))
    })
}

/// The fonts in the folder of a pack. Those of the computer are not used: another one would give another kit.
fn fonts(folder: &Path) -> Result<Database, KitError> {
    let unreadable = |error| KitError::Read(folder.to_owned(), error);
    let mut files = Vec::new();
    for item in fs::read_dir(folder).map_err(unreadable)? {
        let file = item.map_err(unreadable)?.path();
        if file
            .extension()
            .is_some_and(|end| end == "ttf" || end == "otf")
        {
            files.push(file);
        }
    }
    // the first font that has a character is used, so their order counts
    files.sort();
    let mut fonts = Database::new();
    for file in files {
        fonts.load_font_data(fs::read(&file).map_err(|error| KitError::Read(file, error))?);
    }
    Ok(fonts)
}

/// A colour of the design.
pub fn color(name: &str) -> [u8; 3] {
    let tokens: Value = serde_json::from_str(include_str!("../../../docs/design/tokens.json"))
        .expect("the design tokens are JSON");
    let hex = tokens["colors"][name]
        .as_str()
        .and_then(|text| u32::from_str_radix(text.get(1..7)?, 16).ok())
        .expect("the design has this colour");
    let [_, red, green, blue] = hex.to_be_bytes();
    [red, green, blue]
}

pub fn hex([red, green, blue]: [u8; 3]) -> String {
    format!("#{red:02x}{green:02x}{blue:02x}")
}

#[cfg(test)]
mod tests {
    use rusqlite::{Connection, OpenFlags};
    use serde_json::json;
    use tempfile::TempDir;

    use super::*;

    /// Key, background, light and dark.
    type Row = (String, String, Vec<u8>, Option<Vec<u8>>);

    const SQUARE: &str = r#"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9"><rect width="9" height="9" fill="red"/></svg>"#;

    fn entry(key: &str) -> Value {
        json!({
            "key": key, "name": "Icon", "category": "database", "light": "icon.svg",
            "source": "https://example.com", "licence": "MIT",
        })
    }

    fn with(key: &str, field: &str, value: Value) -> Value {
        let mut entry = entry(key);
        entry[field] = value;
        entry
    }

    /// A folder of packs, each with its entries and one picture.
    fn packs(content: &[(&str, Vec<Value>)]) -> TempDir {
        let folder = tempfile::tempdir().unwrap();
        for (name, entries) in content {
            let pack = folder.path().join(name);
            fs::create_dir(&pack).unwrap();
            let text = json!({ "pack": name, "name": name, "entries": entries }).to_string();
            fs::write(pack.join("pack.json"), text).unwrap();
            fs::write(pack.join("icon.svg"), SQUARE).unwrap();
        }
        folder
    }

    fn build_error(content: &[(&str, Vec<Value>)]) -> String {
        let (packs, out) = (packs(content), tempfile::tempdir().unwrap());
        let error = build(packs.path(), out.path()).unwrap_err();
        assert!(!out.path().join("kit.db").exists());
        error.to_string()
    }

    fn open(folder: &Path) -> Connection {
        Connection::open_with_flags(folder.join("kit.db"), OpenFlags::SQLITE_OPEN_READ_ONLY)
            .unwrap()
    }

    fn real_packs() -> PathBuf {
        Path::new(env!("CARGO_MANIFEST_DIR")).join("../packs")
    }

    #[test]
    fn missing_licence_fails() {
        for field in ["licence", "source"] {
            let mut absent = entry("redis");
            absent.as_object_mut().unwrap().remove(field);
            for entry in [
                absent,
                with("redis", field, json!(" ")),
                with("redis", field, Value::Null),
            ] {
                let error = build_error(&[("tech", vec![entry])]);

                assert!(
                    error.contains("`redis`") && error.contains(field),
                    "{error}"
                );
            }
        }
    }

    #[test]
    fn duplicate_key_fails() {
        for second in [
            entry("redis"),
            with("valkey", "renamed_from", json!(["redis"])),
        ] {
            let error = build_error(&[("caches", vec![entry("redis")]), ("tech", vec![second])]);

            assert!(error.contains("`redis`"), "{error}");
            for pack in ["caches", "tech"] {
                let file = Path::new(pack).join("pack.json");
                assert!(error.contains(file.to_str().unwrap()), "{error}");
            }
        }
    }

    #[test]
    fn a_wrong_key_fails() {
        for key in ["", "Next.js", "next js", "project:logo", "a:b:c"] {
            assert!(
                build_error(&[("tech", vec![entry(key)])]).contains("is not a key"),
                "{key}"
            );
        }
    }

    #[test]
    fn a_wrong_field_is_named() {
        for (field, value) in [
            ("aliases", json!([""])),
            ("aliases", json!(["one\ntwo"])),
            ("light", json!("../tech/icon.svg")),
            ("dark", json!("/icon.svg")),
        ] {
            let error = build_error(&[("tech", vec![with("redis", field, value)])]);

            assert!(
                error.contains("redis") || error.contains("icon.svg"),
                "{error}"
            );
        }
    }

    #[test]
    fn a_pack_has_the_name_of_its_folder() {
        let packs = packs(&[("tech", vec![])]);
        fs::rename(packs.path().join("tech"), packs.path().join("other")).unwrap();

        let result = build(packs.path(), packs.path());

        assert!(matches!(result, Err(KitError::PackName(_, name)) if name == "tech"));
    }

    #[test]
    fn both_pictures_and_the_background_are_saved() {
        let chosen = with("chosen", "background", json!("dark"));
        let packs = packs(&[(
            "tech",
            vec![
                with("redis", "dark", json!("dark.svg")),
                chosen,
                with("black", "light", json!("black.svg")),
            ],
        )]);
        for (file, color) in [("dark.svg", "blue"), ("black.svg", "black")] {
            fs::write(
                packs.path().join("tech").join(file),
                SQUARE.replace("red", color),
            )
            .unwrap();
        }
        build(packs.path(), packs.path()).unwrap();

        let db = open(packs.path());
        let mut rows = db
            .prepare("SELECT key, background, data_light, data_dark FROM assets ORDER BY rowid")
            .unwrap();
        let rows: Vec<Row> = rows
            .query_map([], |row| {
                Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?))
            })
            .unwrap()
            .collect::<Result<_, _>>()
            .unwrap();

        let has = |svg: &[u8], color: &str| String::from_utf8_lossy(svg).contains(color);
        let (_, background, light, dark) = &rows[0];
        assert!(has(light, "#ff0000") && has(dark.as_ref().unwrap(), "#0000ff"));
        assert_eq!(background, "light", "blue is dark on a dark card");
        assert_eq!((&*rows[1].1, &rows[1].3), ("dark", &None));
        assert_eq!(rows[2].1, "light");
    }

    #[test]
    fn theme_colors_replaced() {
        let packs = packs(&[("generic", vec![entry("server")])]);
        let svg = SQUARE.replace("red", "var-surface").replace(
            "</svg>",
            r#"<path d="M1 1h7" stroke="var-ink"/><path d="M1 8h7" stroke="var-accent"/></svg>"#,
        );
        fs::write(packs.path().join("generic/icon.svg"), svg).unwrap();
        build(packs.path(), packs.path()).unwrap();

        let (light, dark): (Vec<u8>, Vec<u8>) = open(packs.path())
            .query_row("SELECT data_light, data_dark FROM assets", [], |row| {
                Ok((row.get(0)?, row.get(1)?))
            })
            .unwrap();

        for (svg, names) in [(light, LIGHT), (dark, DARK)] {
            let svg = String::from_utf8(svg).unwrap();
            assert!(!svg.contains("var-"), "{svg}");
            for (name, token) in names {
                assert!(svg.contains(&hex(color(token))), "{name}: {svg}");
            }
        }
    }

    #[test]
    fn a_bad_picture_is_named() {
        let packs = packs(&[("tech", vec![entry("redis")])]);
        let file = packs.path().join("tech/icon.svg");
        fs::write(
            &file,
            SQUARE.replace("<rect", r#"<image href="a.png"/><rect"#),
        )
        .unwrap();

        let error = build(packs.path(), packs.path()).unwrap_err().to_string();

        assert!(
            error.contains("icon.svg") && error.contains("a.png"),
            "{error}"
        );
    }

    #[test]
    fn the_same_alias_twice_is_a_warning() {
        let packs = packs(&[(
            "tech",
            vec![
                with("flux-cd", "aliases", json!(["Flux"])),
                with("flux-ai", "aliases", json!(["flux"])),
            ],
        )]);

        let built = build(packs.path(), packs.path()).unwrap();

        assert_eq!(built.warnings, ["`flux` is an alias of flux-cd, flux-ai"]);
    }

    #[test]
    fn renamed_key_found() {
        let packs = packs(&[(
            "tech",
            vec![with("valkey", "renamed_from", json!(["redis"]))],
        )]);
        build(packs.path(), packs.path()).unwrap();

        let key: String = open(packs.path())
            .query_row(
                "SELECT key FROM renamed WHERE old_key = 'redis'",
                [],
                |row| row.get(0),
            )
            .unwrap();

        assert_eq!(key, "valkey");
    }

    #[test]
    fn same_input_same_content_and_the_first_packs_are_complete() {
        // both things in one test, and side by side: each build draws every icon
        let (first, second) = (tempfile::tempdir().unwrap(), tempfile::tempdir().unwrap());
        // the files of an earlier build are replaced
        for file in ["kit.db", "kit.db.tmp", "preview.html"] {
            fs::write(second.path().join(file), "old").unwrap();
        }
        std::thread::scope(|scope| {
            for out in [&first, &second] {
                scope.spawn(|| build(&real_packs(), out.path()).unwrap());
            }
        });

        for file in ["kit.db", "preview.html"] {
            let read = |out: &TempDir| fs::read(out.path().join(file)).unwrap();
            assert!(read(&first) == read(&second), "{file}");
        }
        first_packs_are_complete(&open(first.path()));
    }

    #[test]
    fn lucide_count() {
        let packs = crate::pack::read(&real_packs()).unwrap();
        let interface = packs.iter().find(|pack| pack.pack == "interface").unwrap();

        // all but the ones Lucide will remove
        assert_eq!(interface.entries.len(), 2190);
        // a tag of Lucide that stands for others is replaced by them
        let is_marker = |text: &String| text.starts_with('$') && text.len() > 1;
        for entry in &interface.entries {
            assert!(!entry.aliases.iter().any(is_marker), "{entry:?}");
            assert!(!is_marker(&entry.category), "{entry:?}");
        }
    }

    fn first_packs_are_complete(db: &Connection) {
        let count = |sql: &str| db.query_row(sql, [], |row| row.get::<_, i64>(0)).unwrap();

        assert_eq!(
            count("SELECT count(*) FROM assets WHERE pack = 'generic'"),
            26
        );
        assert_eq!(
            count("SELECT count(*) FROM assets WHERE pack = 'tech'"),
            191
        );
        // one file for both themes, readable on a card of each
        assert_eq!(
            count(
                "SELECT count(*) FROM assets WHERE pack IN ('generic', 'interface')
                 AND (data_dark IS NULL OR background != 'none')"
            ),
            0
        );
        let styles: Vec<Value> =
            serde_json::from_str(include_str!("../../packs/groups/styles.json")).unwrap();
        assert_eq!(styles.len(), 7);
        for style in styles {
            let icon = format!(
                "SELECT count(*) FROM assets WHERE key = '{}'",
                style["icon"].as_str().unwrap()
            );
            assert_eq!(count(&icon), 1, "{style}");
        }
        // the reference picture of the design
        assert_eq!(
            count(
                "SELECT count(*) FROM assets WHERE key IN
                 ('nextjs', 'react', 'go', 'rabbitmq', 'python', 'postgresql', 'redis', 'stripe')"
            ),
            8
        );
        assert_eq!(
            count("SELECT count(*) FROM assets_fts WHERE assets_fts MATCH 'k8s'"),
            1
        );
    }
}
