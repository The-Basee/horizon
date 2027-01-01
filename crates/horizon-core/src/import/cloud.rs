//! The official icons of the clouds. Their terms do not let Horizon ship them, so the person downloads the pack, and
//! the rules of `kit/clouds/` find the icons in it.

use std::collections::{BTreeMap, BTreeSet, HashMap};

use rusqlite::params;
use serde::{Deserialize, Serialize};
use specta::Type;

use super::zip::{Zip, clean_all};
use super::{ImportError, Refused};
use crate::db::{Db, DbError};
use crate::kit::normal::words;
use crate::model::AssetKey;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "snake_case")]
pub enum Cloud {
    Aws,
    Azure,
    Gcp,
}

const CLOUDS: [Cloud; 3] = [Cloud::Aws, Cloud::Azure, Cloud::Gcp];

/// How to read the packs of a cloud.
#[derive(Debug, Deserialize)]
pub(super) struct Rules {
    /// The start of each key.
    id: String,
    name: String,
    page: String,
    terms: String,
    /// The ZIP files that are known, the first one that fits is used.
    packs: Vec<Pack>,
    /// Names that the files do not write well.
    names: HashMap<String, String>,
    /// By the name of the icon.
    pub(super) aliases: BTreeMap<String, Vec<String>>,
}

/// In a path, `*` is any text inside one part. `category` and `name` say which `*` holds them, from 0.
#[derive(Debug, Deserialize)]
pub(super) struct Pack {
    /// A path that no other ZIP has. Without it, the one of the icons.
    detect: Option<String>,
    take: String,
    category: Option<usize>,
    name: usize,
    /// The name starts after this text.
    after: Option<String>,
    /// An icon that is there already is newer.
    #[serde(default)]
    is_old: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
pub struct CloudPack {
    pub id: Cloud,
    pub name: String,
    /// Where the person downloads the pack and reads its terms.
    pub page: String,
    /// The terms in short.
    pub terms: String,
    /// How many icons are there. 0 before the first import.
    pub icons: u32,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
pub struct CloudReport {
    pub icons: u32,
    pub refused: Vec<Refused>,
}

/// What a file of a pack becomes.
#[derive(Debug, PartialEq, Eq)]
pub(super) struct Icon {
    pub(super) key: String,
    pub(super) name: String,
    pub(super) category: String,
    pub(super) aliases: String,
}

pub(super) fn rules(cloud: Cloud) -> Result<Rules, ImportError> {
    let text = match cloud {
        Cloud::Aws => include_str!("../../../../kit/clouds/aws.json"),
        Cloud::Azure => include_str!("../../../../kit/clouds/azure.json"),
        Cloud::Gcp => include_str!("../../../../kit/clouds/gcp.json"),
    };
    serde_json::from_str(text).map_err(|error| ImportError::Damaged(error.to_string()))
}

/// The name of the cloud whose official pack has this icon: `aws:aws-lambda` is "AWS".
#[must_use]
pub fn cloud_of(key: &AssetKey) -> Option<String> {
    let AssetKey::Kit(key) = key else { return None };
    let (start, _) = key.split_once(':')?;
    let mut all = CLOUDS.into_iter().filter_map(|cloud| rules(cloud).ok());
    all.find(|it| it.id == start).map(|it| it.name)
}

/// Each cloud, with what is there already.
///
/// # Errors
/// When the data cannot be read.
pub fn list_clouds(db: &Db) -> Result<Vec<CloudPack>, ImportError> {
    CLOUDS
        .into_iter()
        .map(|id| {
            let Rules {
                id: key,
                name,
                page,
                terms,
                ..
            } = rules(id)?;
            let icons = db.read(|db| {
                let count = "SELECT count(*) FROM cloud_icons WHERE key LIKE ?1 || ':%'";
                Ok(db.query_row(count, [key], |row| row.get(0))?)
            })?;
            Ok(CloudPack {
                id,
                name,
                page,
                terms,
                icons,
            })
        })
        .collect()
}

/// Adds the icons of an official pack, for every project. A newer pack changes the pictures and keeps the keys, and an
/// icon that left the pack stays: a diagram can have it. `source` is
/// the name of the ZIP, which has its version. `tell` is the one of `import_zip`.
///
/// # Errors
/// When the ZIP is refused, is not the pack of this cloud, or when `tell` stops it. Nothing is saved then.
pub fn import_cloud(
    db: &Db,
    cloud: Cloud,
    source: &str,
    data: &[u8],
    tell: &dyn Fn(u32, u32) -> bool,
) -> Result<CloudReport, ImportError> {
    let zip = Zip::open(data)?;
    let rules = rules(cloud)?;
    let names: Vec<&str> = zip.images.iter().map(|file| file.name.as_str()).collect();
    let (pack, found) = rules
        .read(&names)
        .ok_or_else(|| ImportError::OtherPack(rules.name.clone()))?;
    let wanted = found
        .into_iter()
        .map(|(at, icon)| (&zip.images[at], icon))
        .collect();
    let (icons, refused) = clean_all(&zip, wanted, tell)?;
    db.write(|db| {
        let mut add = db.prepare_cached(if pack.is_old {
            "INSERT OR IGNORE INTO cloud_icons (key, name, aliases, category, mime, data, source, terms_url)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)"
        } else {
            "INSERT OR REPLACE INTO cloud_icons (key, name, aliases, category, mime, data, source, terms_url)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)"
        })?;
        for (icon, image) in &icons {
            add.execute(params![
                icon.key, icon.name, icon.aliases, icon.category, image.mime, image.data, source, rules.page
            ])?;
        }
        Ok::<_, DbError>(())
    })?;
    Ok(CloudReport {
        icons: icons.len() as u32,
        refused,
    })
}

impl Rules {
    /// The pack that these files are from, and the icons it has, each with the place of its file. An icon that is there
    /// twice is taken once.
    pub(super) fn read(&self, files: &[&str]) -> Option<(&Pack, Vec<(usize, Icon)>)> {
        let pack = self.packs.iter().find(|pack| {
            let detect = pack.detect.as_ref().unwrap_or(&pack.take);
            files.iter().any(|file| parts(file, detect).is_some())
        })?;
        let mut keys = BTreeSet::new();
        let icons = files
            .iter()
            .enumerate()
            .filter_map(|(at, file)| Some((at, self.icon(pack, file)?)))
            .filter(|(_, icon)| keys.insert(icon.key.clone()))
            .collect();
        Some((pack, icons))
    }

    fn icon(&self, pack: &Pack, file: &str) -> Option<Icon> {
        let parts = parts(file, &pack.take)?;
        let raw = *parts.get(pack.name)?;
        let raw = match &pack.after {
            Some(after) => raw.split_once(after.as_str())?.1,
            None => raw,
        };
        let name = self.names.get(raw).cloned().unwrap_or_else(|| nice(raw));
        let slug = words(&name).join("-");
        if slug.is_empty() {
            return None;
        }
        let category = pack.category.and_then(|at| parts.get(at));
        Some(Icon {
            key: format!("{}:{slug}", self.id),
            category: match category {
                Some(category) => format!("{} {}", self.name, category.replace(['-', '_'], " ")),
                None => self.name.clone(),
            },
            aliases: self
                .aliases
                .get(&name)
                .map(|all| all.join("\n"))
                .unwrap_or_default(),
            name,
        })
    }
}

/// What each `*` of a rule is in a path. The path can be in more folders than the rule says.
fn parts<'a>(path: &'a str, rule: &str) -> Option<Vec<&'a str>> {
    let path: Vec<&str> = path.split('/').collect();
    let rule: Vec<&str> = rule.split('/').collect();
    let path = &path[path.len().checked_sub(rule.len())?..];
    let mut found = Vec::new();
    for (part, rule) in path.iter().zip(rule) {
        match rule.split_once('*') {
            Some((start, end)) => found.push(part.strip_prefix(start)?.strip_suffix(end)?),
            None if *part == rule => {}
            None => return None,
        }
    }
    Some(found)
}

/// "Amazon-EC2" is "Amazon EC2", and "cloud_dns" is "Cloud DNS".
fn nice(raw: &str) -> String {
    const SHORT: [&str; 13] = [
        "ai", "api", "cdn", "dns", "gce", "gke", "gpu", "hsm", "ids", "nat", "os", "sql", "vpn",
    ];
    let is_small = !raw.contains(char::is_uppercase);
    let words = raw
        .split(['-', '_', ' '])
        .filter(|word| !word.is_empty())
        .map(|word| {
            if !is_small {
                return word.to_owned();
            }
            if SHORT.contains(&word) {
                return word.to_uppercase();
            }
            let mut letters = word.chars();
            letters.next().map_or_else(String::new, |first| {
                first.to_uppercase().chain(letters).collect()
            })
        });
    words.collect::<Vec<_>>().join(" ")
}
