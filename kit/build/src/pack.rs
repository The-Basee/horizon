//! Reading and checking the `pack.json` files.

use std::collections::BTreeMap;
use std::ffi::OsStr;
use std::fs;
use std::path::{Path, PathBuf};

use serde::Deserialize;

use crate::kit::KitError;

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Pack {
    pub pack: String,
    /// What the Kit page calls it.
    pub name: String,
    /// The names and the pictures belong to someone: a logo, not a drawing.
    #[serde(default)]
    pub has_trademarks: bool,
    pub entries: Vec<Entry>,
    #[serde(skip)]
    pub folder: PathBuf,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Entry {
    pub key: String,
    pub name: String,
    #[serde(default)]
    pub aliases: Vec<String>,
    pub category: String,
    /// The file for the light theme, and for both when there is no `dark`.
    pub light: String,
    pub dark: Option<String>,
    /// Calculated from the picture when it is missing.
    pub background: Option<Background>,
    /// Never missing once the pack is read, like `licence`: optional here so that the error can name the entry.
    pub source: Option<String>,
    pub licence: Option<String>,
    pub terms_url: Option<String>,
    /// The keys this entry had before.
    #[serde(default)]
    pub renamed_from: Vec<String>,
}

/// The neutral square an icon needs behind it to be readable.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Background {
    None,
    /// In the dark theme.
    Light,
    /// In the light theme, for a white logo.
    Dark,
}

impl Background {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::None => "none",
            Self::Light => "light",
            Self::Dark => "dark",
        }
    }
}

/// Every pack of the folder, in the order of their names.
///
/// # Errors
/// When a file cannot be read, or an entry breaks a rule of the kit. The error names the file and the entry.
pub fn read(packs: &Path) -> Result<Vec<Pack>, KitError> {
    let unreadable = |error| KitError::Read(packs.to_owned(), error);
    let mut folders = Vec::new();
    for item in fs::read_dir(packs).map_err(unreadable)? {
        let path = item.map_err(unreadable)?.path();
        // the styles of the groups are not pictures: the interface reads them
        if path.is_dir() && !path.ends_with("groups") {
            folders.push(path);
        }
    }
    folders.sort();

    let packs = folders
        .into_iter()
        .map(read_one)
        .collect::<Result<Vec<_>, _>>()?;
    check_keys(&packs)?;
    Ok(packs)
}

fn read_one(folder: PathBuf) -> Result<Pack, KitError> {
    let file = folder.join("pack.json");
    let text = fs::read_to_string(&file).map_err(|error| KitError::Read(file.clone(), error))?;
    let mut pack: Pack =
        serde_json::from_str(&text).map_err(|error| KitError::Json(file.clone(), error))?;
    if folder.file_name().is_none_or(|name| name != &*pack.pack) {
        return Err(KitError::PackName(file, pack.pack));
    }
    for entry in &pack.entries {
        for (field, value) in [
            ("name", Some(&entry.name)),
            ("category", Some(&entry.category)),
            ("source", entry.source.as_ref()),
            ("licence", entry.licence.as_ref()),
        ] {
            if value.is_none_or(|text| text.trim().is_empty()) {
                return Err(KitError::Missing {
                    file,
                    key: entry.key.clone(),
                    field,
                });
            }
        }
        let is_line = |alias: &String| !alias.trim().is_empty() && !alias.contains('\n');
        if !entry.aliases.iter().all(is_line) {
            return Err(KitError::BadAlias(file, entry.key.clone()));
        }
        let mut pictures = [Some(&entry.light), entry.dark.as_ref()]
            .into_iter()
            .flatten();
        if let Some(name) =
            pictures.find(|name| Path::new(name).file_name() != Some(OsStr::new(name)))
        {
            return Err(KitError::Outside(file, name.clone()));
        }
        if let Some(key) = keys(entry).find(|key| !is_key(key)) {
            return Err(KitError::BadKey(file, key.clone()));
        }
    }
    pack.folder = folder;
    Ok(pack)
}

/// The key of an entry, then the ones it had before.
fn keys(entry: &Entry) -> impl Iterator<Item = &String> {
    std::iter::once(&entry.key).chain(&entry.renamed_from)
}

/// `postgresql` or `aws:amazon-s3`. `project:` is for the icons a person imports.
fn is_key(key: &str) -> bool {
    let is_word = |word: &str| {
        !word.is_empty()
            && word
                .bytes()
                .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
    };
    match key.split_once(':') {
        Some((source, name)) => source != "project" && is_word(source) && is_word(name),
        None => is_word(key),
    }
}

/// A key is never used twice, not even one that was renamed: old diagrams still have it.
fn check_keys(packs: &[Pack]) -> Result<(), KitError> {
    let mut seen = BTreeMap::new();
    for pack in packs {
        for key in pack.entries.iter().flat_map(keys) {
            if let Some(first) = seen.insert(key, &pack.folder) {
                return Err(KitError::SameKey {
                    key: key.clone(),
                    first: first.join("pack.json"),
                    second: pack.folder.join("pack.json"),
                });
            }
        }
    }
    Ok(())
}

/// The aliases that more than one entry has. It is allowed: the search decides which comes first. Those of the
/// interface icons are subjects, made to be shared.
pub fn shared_aliases(packs: &[Pack]) -> Vec<String> {
    let mut owners: BTreeMap<String, Vec<&str>> = BTreeMap::new();
    let named = packs.iter().filter(|pack| pack.pack != "interface");
    for entry in named.flat_map(|pack| &pack.entries) {
        for alias in &entry.aliases {
            owners
                .entry(alias.to_lowercase())
                .or_default()
                .push(&entry.key);
        }
    }
    owners
        .into_iter()
        .filter(|(_, keys)| keys.len() > 1)
        .map(|(alias, keys)| format!("`{alias}` is an alias of {}", keys.join(", ")))
        .collect()
}
