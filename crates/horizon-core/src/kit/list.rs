//! Everything a person can browse on the Kit page.

use rusqlite::Row;
use serde::Serialize;
use specta::Type;

use super::{Kit, KitError};
use crate::db::{Db, diagram::word};
use crate::model::{AssetKey, ItemId};

/// The whole kit, without its pictures: they are read apart, with `get_assets`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
pub struct KitList {
    /// The one with the most icons first.
    pub packs: Vec<KitPack>,
    /// In the order of the packs, then those the person added to the project.
    pub icons: Vec<KitIcon>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
pub struct KitPack {
    pub id: String,
    pub name: String,
    /// Each icon is the logo of its owner.
    pub has_trademarks: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
pub struct KitIcon {
    pub key: AssetKey,
    pub name: String,
    /// `null` for an icon the person added.
    pub category: Option<String>,
    /// The id of its pack. `null` for an icon the person added.
    pub pack: Option<String>,
    /// Never `null` for an icon of the kit, like `licence`.
    pub source: Option<String>,
    pub licence: Option<String>,
    /// The rules of its owner.
    pub terms_url: Option<String>,
}

impl Kit {
    /// Every icon of the kit and of this project.
    ///
    /// # Errors
    /// When the kit or the data cannot be read.
    pub fn list(&self, db: &Db, project: Option<ItemId>) -> Result<KitList, KitError> {
        let (packs, mut icons) = self.shipped()?;
        if let Some(project) = project {
            icons.extend(db.read(|c| {
                let mut statement = c.prepare_cached(
                    "SELECT id, name, source, licence FROM assets WHERE project_id = ?1
                     ORDER BY name COLLATE NOCASE, id",
                )?;
                let added = statement.query_map([project.to_string()], |row| {
                    Ok(KitIcon {
                        key: AssetKey::Project(word(row, "id")?),
                        name: row.get("name")?,
                        category: None,
                        pack: None,
                        source: row.get("source")?,
                        licence: row.get("licence")?,
                        terms_url: None,
                    })
                })?;
                Ok(added.collect::<Result<Vec<_>, _>>()?)
            })?);
        }
        Ok(KitList { packs, icons })
    }

    fn shipped(&self) -> rusqlite::Result<(Vec<KitPack>, Vec<KitIcon>)> {
        let connection = self.lock();
        let packs = connection
            .prepare_cached(
                "SELECT id, name, has_trademarks FROM packs
                 ORDER BY (SELECT count(*) FROM assets WHERE pack = packs.id) DESC, id",
            )?
            .query_map([], |row| {
                Ok(KitPack {
                    id: row.get("id")?,
                    name: row.get("name")?,
                    has_trademarks: row.get("has_trademarks")?,
                })
            })?
            .collect::<Result<_, _>>()?;
        let icon = |row: &Row| {
            Ok(KitIcon {
                key: AssetKey::Kit(row.get("key")?),
                name: row.get("name")?,
                category: row.get("category")?,
                pack: row.get("pack")?,
                source: row.get("source")?,
                licence: row.get("licence")?,
                terms_url: row.get("terms_url")?,
            })
        };
        let icons = connection
            .prepare_cached(
                "SELECT key, name, category, pack, source, licence, terms_url FROM assets
                 ORDER BY rowid",
            )?
            .query_map([], icon)?
            .collect::<Result<_, _>>()?;
        Ok((packs, icons))
    }
}
