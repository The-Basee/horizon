//! The icons: those of `kit.db`, shipped with the app, and those a person added to a project.

mod list;
pub(crate) mod normal;
mod picture;
#[cfg(test)]
pub(crate) mod tests;

use std::cmp::Reverse;
use std::collections::{HashMap, HashSet};
use std::path::Path;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

use rusqlite::{Connection, OpenFlags, OptionalExtension};
use serde::Serialize;
use specta::Type;

use crate::db::{Db, DbError, diagram::word};
use crate::model::{AssetKey, ItemId};
use crate::ops::{IconLookup, MAX_SUGGESTIONS};

pub use list::{KitIcon, KitList, KitPack};
use normal::{normal, typing_errors, words};
#[cfg(test)]
pub(crate) use picture::data_uri;
pub use picture::{AssetData, Background};
pub(crate) use picture::{base64, from_base64};

/// The pack of the icons that the person downloaded from the clouds.
const CLOUDS: &str = "clouds";

const EXACT: usize = 100;
const NAME_STARTS: usize = 80;
const ALIAS_STARTS: usize = 70;
const WORD_STARTS: usize = 60;
const ALL_WORDS: usize = 40;
const TYPING_ERROR: usize = 30;
const EACH_ERROR: usize = 5;
/// Both bonuses together never reach the next kind of match. They can make up for one typing error.
const USED_HERE: usize = 5;
const USED_RECENTLY: usize = 3;

/// How many icons count as used recently.
const RECENT: usize = 20;
/// With this many better results, nobody made a typing error.
const ENOUGH: usize = 3;
const MAX_RESULTS: usize = 100;
/// In bytes. Longer than any name.
const MAX_TEXT: usize = 320;

#[derive(Debug, thiserror::Error)]
pub enum KitError {
    #[error("the icons cannot be read: install Horizon again")]
    Unreadable(#[from] rusqlite::Error),
    #[error(transparent)]
    Db(#[from] DbError),
}

/// An icon that was found. Its pictures are read apart, with `get_assets`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
pub struct KitHit {
    pub key: AssetKey,
    pub name: String,
    /// `null` for an icon the person added, unless it was in the folder of a ZIP.
    pub category: Option<String>,
    /// `null` for an icon the person added.
    pub pack: Option<String>,
}

/// An icon with its texts ready to be compared.
#[derive(Debug)]
struct Entry {
    hit: KitHit,
    name: String,
    /// Of the name and of the aliases.
    words: HashSet<String>,
    /// The name from its second word on, from its third, and so on, each in one piece.
    ends: Vec<String>,
    aliases: Vec<String>,
    /// The key and the ones it had before. Empty for an icon the person added: its key is not a word.
    keys: Vec<String>,
}

/// The pack of the icons that name nothing in particular. Their aliases are subjects, not other names.
const INTERFACE: &str = "interface";
/// The pack of the logos.
const TECHNOLOGIES: &str = "tech";
/// The pack of the large drawings, which are too small to be read on a card.
const ILLUSTRATIONS: &str = "illustrations";

impl Entry {
    /// `aliases` has one on each line.
    fn new(hit: KitHit, aliases: &str) -> Self {
        let keys = match &hit.key {
            AssetKey::Kit(key) => vec![normal(key)],
            AssetKey::Project(_) => Vec::new(),
        };
        let name = words(&hit.name);
        Self {
            name: name.concat(),
            ends: (1..name.len()).map(|at| name[at..].concat()).collect(),
            words: name.into_iter().chain(words(aliases)).collect(),
            // those of an interface icon are still among its words
            aliases: if hit.pack.as_deref() == Some(INTERFACE) {
                Vec::new()
            } else {
                aliases.lines().map(normal).collect()
            },
            keys,
            hit,
        }
    }

    /// Among equal matches: a generic component or a technology goes before an interface icon, and an illustration is last.
    fn place(&self) -> u8 {
        match self.hit.pack.as_deref() {
            Some(INTERFACE) => 1,
            Some(ILLUSTRATIONS) => 2,
            _ => 0,
        }
    }

    fn points(&self, text: &str) -> Option<usize> {
        let is_text = |other: &String| other == text;
        let starts = |other: &String| other.starts_with(text);
        if is_one_letter(text) {
            // it starts too many aliases and words
            return starts(&self.name).then_some(if is_text(&self.name) {
                EXACT
            } else {
                NAME_STARTS
            });
        }
        if is_text(&self.name) || self.aliases.iter().chain(&self.keys).any(is_text) {
            Some(EXACT)
        } else if starts(&self.name) {
            Some(NAME_STARTS)
        } else if self.aliases.iter().any(starts) {
            Some(ALIAS_STARTS)
        } else if self.ends.iter().any(starts) {
            Some(WORD_STARTS)
        } else {
            None
        }
    }

    fn points_with_errors(&self, text: &[char], most: usize) -> Option<usize> {
        let mut letters = Vec::new();
        std::iter::once(&self.name)
            .chain(&self.aliases)
            .chain(&self.keys)
            // a letter is 1 to 4 bytes: most names are too long or too short, and are not read
            .filter(|other| {
                other.len() + most >= text.len() && other.len() <= 4 * (text.len() + most)
            })
            .filter_map(|other| {
                letters.clear();
                letters.extend(other.chars());
                typing_errors(text, &letters, most)
            })
            .min()
            .map(|errors| TYPING_ERROR - EACH_ERROR * errors)
    }
}

fn is_one_letter(text: &str) -> bool {
    text.chars().nth(1).is_none()
}

/// The open `kit.db`. The texts are in memory, the pictures stay in the file.
#[derive(Debug)]
pub struct Kit {
    connection: Mutex<Connection>,
    entries: Vec<Entry>,
    /// The place in `entries` of each key, old ones included.
    by_key: HashMap<String, usize>,
    /// The icons of the official packs, which are in the data of the person.
    clouds: Mutex<Arc<Vec<Entry>>>,
}

impl Kit {
    /// Opens `kit.db`, which is never written.
    ///
    /// # Errors
    /// `Unreadable` when the file is missing or is not a kit.
    pub fn open(file: &Path) -> Result<Self, KitError> {
        let connection = Connection::open_with_flags(file, OpenFlags::SQLITE_OPEN_READ_ONLY)?;
        let mut entries = connection
            .prepare("SELECT key, name, category, pack, aliases FROM assets")?
            .query_map([], |row| {
                let hit = KitHit {
                    key: AssetKey::Kit(row.get("key")?),
                    name: row.get("name")?,
                    category: row.get("category")?,
                    pack: row.get("pack")?,
                };
                Ok(Entry::new(hit, &row.get::<_, String>("aliases")?))
            })?
            .collect::<Result<Vec<_>, _>>()?;
        // among equal matches, the first one is taken
        entries.sort_by_key(Entry::place);
        let mut by_key: HashMap<String, usize> = entries
            .iter()
            .enumerate()
            .map(|(at, entry)| (entry.hit.key.clone().into(), at))
            .collect();
        let renamed = connection
            .prepare("SELECT old_key, key FROM renamed")?
            .query_map([], |row| Ok((row.get(0)?, row.get(1)?)))?
            .collect::<Result<Vec<(String, String)>, _>>()?;
        for (old, key) in renamed {
            if let Some(&at) = by_key.get(&key) {
                entries[at].keys.push(normal(&old));
                by_key.insert(old, at);
            }
        }
        Ok(Self {
            connection: Mutex::new(connection),
            entries,
            by_key,
            clouds: Mutex::default(),
        })
    }

    /// Reads the names of the cloud icons again: when the app starts, and when they change.
    ///
    /// # Errors
    /// When the data cannot be read.
    pub fn read_clouds(&self, db: &Db) -> Result<(), DbError> {
        let entries = db.read(|db| {
            let mut statement =
                db.prepare("SELECT key, name, category, aliases FROM cloud_icons ORDER BY key")?;
            let entries = statement.query_map([], |row| {
                let category: String = row.get("category")?;
                let category_words = words(&category);
                let hit = KitHit {
                    key: AssetKey::Kit(row.get("key")?),
                    name: row.get("name")?,
                    category: Some(category),
                    pack: Some(CLOUDS.to_owned()),
                };
                let mut entry = Entry::new(hit, &row.get::<_, String>("aliases")?);
                // "aws s3" has the name of its cloud
                entry.words.extend(category_words);
                Ok(entry)
            })?;
            Ok(entries.collect::<Result<Vec<_>, _>>()?)
        })?;
        *self.clouds.lock().unwrap_or_else(PoisonError::into_inner) = Arc::new(entries);
        Ok(())
    }

    fn clouds(&self) -> Arc<Vec<Entry>> {
        let clouds = self.clouds.lock().unwrap_or_else(PoisonError::into_inner);
        clouds.clone()
    }

    /// The icons of the kit and of this project that match, the best first, at most 100. Without a text, the last
    /// ones used.
    ///
    /// # Errors
    /// When the kit or the data cannot be read.
    pub fn search(
        &self,
        db: &Db,
        text: &str,
        project: Option<ItemId>,
        limit: usize,
    ) -> Result<Vec<KitHit>, KitError> {
        let limit = limit.min(MAX_RESULTS);
        let clouds = self.clouds();
        let (imported, used) = db.read(|c| Ok((imported(c, project)?, used(c, project)?)))?;
        // an icon of another project cannot be used here
        let used: Vec<(&Entry, bool)> = used
            .iter()
            .filter_map(|(key, is_here)| Some((self.entry(key, &imported, &clouds)?, *is_here)))
            .collect();

        let mut hits: Vec<KitHit> = Vec::new();
        if text.trim().is_empty() {
            for (entry, _) in used {
                // an old key and the new one are the same icon
                if !hits.contains(&entry.hit) {
                    hits.push(entry.hit.clone());
                }
            }
        } else {
            let mut bonus: HashMap<&AssetKey, usize> = HashMap::new();
            for (at, (entry, is_here)) in used.into_iter().enumerate() {
                let here = if is_here { USED_HERE } else { 0 };
                let recently = if at < RECENT { USED_RECENTLY } else { 0 };
                let points = bonus.entry(&entry.hit.key).or_default();
                *points = (*points).max(here + recently);
            }
            hits = self.ranked(text, &imported, &bonus, limit)?;
        }
        hits.truncate(limit);
        Ok(hits)
    }

    /// The pictures of these icons, in the same order. A key sent again or that does not exist has no answer.
    ///
    /// # Errors
    /// When the kit or the data cannot be read.
    pub fn assets(&self, db: &Db, keys: &[AssetKey]) -> Result<Vec<AssetData>, KitError> {
        let mut found = Vec::new();
        let mut sent = HashSet::new();
        for key in keys.iter().filter(|key| sent.insert(*key)) {
            let data = match key {
                AssetKey::Kit(name) => match self.picture(key, name)? {
                    None => db.read(|c| cloud_picture(c, key, name))?,
                    found => found,
                },
                AssetKey::Project(id) => db.read(|c| imported_picture(c, key, *id))?,
            };
            found.extend(data);
        }
        Ok(found)
    }

    /// The icon that has each of these names, one of its aliases or its key, in the same order. Nothing is guessed,
    /// and an illustration is never given: the name becomes a card.
    #[must_use]
    pub fn named(&self, names: &[String]) -> Vec<Option<AssetKey>> {
        let clouds = self.clouds();
        names
            .iter()
            .map(|name| {
                let text = normal(name);
                // one letter is more often the id of something than the name of a language
                if name.len() > MAX_TEXT || text.is_empty() || is_one_letter(&text) {
                    return None;
                }
                self.entries
                    .iter()
                    .chain(clouds.iter())
                    .filter(|entry| entry.hit.pack.as_deref() != Some(ILLUSTRATIONS))
                    .find(|entry| entry.points(&text) == Some(EXACT))
                    .map(|entry| entry.hit.key.clone())
            })
            .collect()
    }

    /// The name of the technology that an icon stands for. `None` when it is generic, or a picture of the person.
    #[must_use]
    pub fn technology(&self, key: &AssetKey) -> Option<String> {
        let AssetKey::Kit(name) = key else {
            return None;
        };
        if let Some(&at) = self.by_key.get(name) {
            let hit = &self.entries[at].hit;
            return (hit.pack.as_deref() == Some(TECHNOLOGIES)).then(|| hit.name.clone());
        }
        let clouds = self.clouds();
        let entry = clouds.iter().find(|entry| entry.hit.key == *key)?;
        Some(entry.hit.name.clone())
    }

    fn picture(&self, key: &AssetKey, name: &str) -> rusqlite::Result<Option<AssetData>> {
        let Some(&at) = self.by_key.get(name) else {
            return Ok(None);
        };
        self.lock()
            .prepare_cached("SELECT data_light, data_dark, background FROM assets WHERE key = ?1")?
            .query_row([String::from(self.entries[at].hit.key.clone())], |row| {
                let svg = |bytes: Vec<u8>| picture::data_uri("image/svg+xml", &bytes);
                Ok(AssetData {
                    key: key.clone(),
                    light: svg(row.get("data_light")?),
                    dark: row.get::<_, Option<_>>("data_dark")?.map(svg),
                    background: word(row, "background")?,
                })
            })
            .optional()
    }

    fn entry<'a>(
        &'a self,
        key: &AssetKey,
        imported: &'a [Entry],
        clouds: &'a [Entry],
    ) -> Option<&'a Entry> {
        if let AssetKey::Kit(name) = key
            && let Some(&at) = self.by_key.get(name)
        {
            return Some(&self.entries[at]);
        }
        let mut others = imported.iter().chain(clouds);
        others.find(|entry| entry.hit.key == *key)
    }

    fn ranked(
        &self,
        text: &str,
        imported: &[Entry],
        bonus: &HashMap<&AssetKey, usize>,
        limit: usize,
    ) -> rusqlite::Result<Vec<KitHit>> {
        if text.len() > MAX_TEXT {
            return Ok(Vec::new());
        }
        let (words, typed) = (words(text), normal(text));
        if typed.is_empty() {
            return Ok(Vec::new());
        }
        let clouds = self.clouds();
        let with_all_words: HashSet<&AssetKey> = if is_one_letter(&typed) {
            HashSet::new()
        } else {
            let in_kit = self.with_all_words(&words)?;
            in_kit
                .into_iter()
                // the icons of a project and of the clouds have no index
                .chain(
                    imported
                        .iter()
                        .chain(clouds.iter())
                        .filter(|entry| words.iter().all(|word| entry.words.contains(word))),
                )
                .map(|entry| &entry.hit.key)
                .collect()
        };

        let mut found = Vec::new();
        let mut others = Vec::new();
        for entry in imported.iter().chain(clouds.iter()).chain(&self.entries) {
            let all_words = || with_all_words.contains(&entry.hit.key).then_some(ALL_WORDS);
            match entry.points(&typed).or_else(all_words) {
                Some(points) => found.push((points, entry)),
                None => others.push(entry),
            }
        }
        let letters: Vec<char> = typed.chars().collect();
        if found.len() < ENOUGH && letters.len() >= 4 {
            let most = if letters.len() >= 8 { 2 } else { 1 };
            found.extend(
                others
                    .into_iter()
                    .filter_map(|entry| Some((entry.points_with_errors(&letters, most)?, entry))),
            );
        }

        found.sort_by_cached_key(|(points, entry)| {
            let points = points + bonus.get(&entry.hit.key).unwrap_or(&0);
            let is_shipped = matches!(entry.hit.key, AssetKey::Kit(_));
            (
                Reverse(points),
                is_shipped,
                entry.place(),
                entry.name.clone(),
            )
        });
        Ok(found
            .into_iter()
            .take(limit)
            .map(|(_, entry)| entry.hit.clone())
            .collect())
    }

    /// The icons that have each of these words in their name, their aliases or their category.
    fn with_all_words(&self, words: &[String]) -> rusqlite::Result<Vec<&Entry>> {
        // in quotes, a word is never an instruction for FTS5. It holds letters and numbers only
        let query: Vec<String> = words.iter().map(|word| format!("\"{word}\"")).collect();
        let connection = self.lock();
        let mut statement = connection.prepare_cached(
            "SELECT a.key FROM assets_fts f JOIN assets a ON a.rowid = f.rowid
             WHERE assets_fts MATCH ?1",
        )?;
        let keys = statement
            .query_map([query.join(" ")], |row| row.get(0))?
            .collect::<Result<Vec<String>, _>>()?;
        Ok(keys
            .iter()
            .filter_map(|key| self.by_key.get(key))
            .map(|&at| &self.entries[at])
            .collect())
    }

    /// Only reads happen here: a caller that panicked left nothing half done.
    fn lock(&self) -> MutexGuard<'_, Connection> {
        self.connection
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
    }
}

impl IconLookup for Kit {
    fn exists(&self, key: &str) -> bool {
        let is_key = |entry: &Entry| matches!(&entry.hit.key, AssetKey::Kit(other) if other == key);
        self.by_key.contains_key(key) || self.clouds().iter().any(is_key)
    }

    fn suggest(&self, key: &str) -> Vec<String> {
        // the batch is refused either way: without the kit, it is refused without a suggestion
        let hits = self
            .ranked(key, &[], &HashMap::new(), MAX_SUGGESTIONS)
            .unwrap_or_default();
        hits.into_iter().map(|hit| hit.key.into()).collect()
    }
}

/// The icons the person added to this project.
fn imported(db: &Connection, project: Option<ItemId>) -> Result<Vec<Entry>, DbError> {
    let Some(project) = project else {
        return Ok(Vec::new());
    };
    let mut statement =
        db.prepare_cached("SELECT id, name, aliases, category FROM assets WHERE project_id = ?1")?;
    let entries = statement.query_map([project.to_string()], |row| {
        let hit = KitHit {
            key: AssetKey::Project(word(row, "id")?),
            name: row.get("name")?,
            category: row.get("category")?,
            pack: None,
        };
        Ok(Entry::new(hit, &row.get::<_, String>("aliases")?))
    })?;
    Ok(entries.collect::<Result<_, _>>()?)
}

/// Every icon on a diagram, the last used first, and whether this project uses it.
///
/// Ids sort by time, so the newest item tells when an icon was last used.
/// shortcut: giving another icon to an old item does not count as using it now, save a date when it matters
fn used(db: &Connection, project: Option<ItemId>) -> Result<Vec<(AssetKey, bool)>, DbError> {
    let mut statement = db.prepare_cached(
        "SELECT i.asset_id, max(p.id IS ?1) AS is_here
         FROM (SELECT id, diagram_id, asset_id FROM components
               UNION ALL SELECT id, diagram_id, asset_id FROM groups) i
         JOIN diagrams d ON d.id = i.diagram_id
         JOIN projects p ON p.id = d.project_id
         WHERE i.asset_id IS NOT NULL AND p.deleted_at IS NULL
         GROUP BY i.asset_id ORDER BY max(i.id) DESC",
    )?;
    let used = statement.query_map([project.map(|id| id.to_string())], |row| {
        Ok((word(row, "asset_id")?, row.get("is_here")?))
    })?;
    Ok(used.collect::<Result<_, _>>()?)
}

fn cloud_picture(
    db: &Connection,
    key: &AssetKey,
    name: &str,
) -> Result<Option<AssetData>, DbError> {
    let data = db
        .prepare_cached("SELECT mime, data FROM cloud_icons WHERE key = ?1")?
        .query_row([name], |row| {
            let (mime, bytes): (String, Vec<u8>) = (row.get("mime")?, row.get("data")?);
            Ok(AssetData {
                key: key.clone(),
                light: picture::data_uri(&mime, &bytes),
                dark: None,
                background: Background::None,
            })
        })
        .optional()?;
    Ok(data)
}

fn imported_picture(
    db: &Connection,
    key: &AssetKey,
    id: ItemId,
) -> Result<Option<AssetData>, DbError> {
    let data = db
        .prepare_cached("SELECT mime, data_light, data_dark FROM assets WHERE id = ?1")?
        .query_row([id.to_string()], |row| {
            let mime: String = row.get("mime")?;
            let uri = |bytes: Vec<u8>| picture::data_uri(&mime, &bytes);
            Ok(AssetData {
                key: key.clone(),
                light: uri(row.get("data_light")?),
                dark: row.get::<_, Option<_>>("data_dark")?.map(uri),
                background: Background::None,
            })
        })
        .optional()?;
    Ok(data)
}
