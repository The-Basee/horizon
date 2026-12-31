//! Everything a person can browse on the Kit page.

use rusqlite::{Connection, Row};
use serde::Serialize;
use specta::Type;

use super::{CLOUDS, Kit, KitError};
use crate::db::{Db, DbError, diagram::word};
use crate::model::{AssetKey, ItemId};

/// The whole kit, without its pictures: they are read apart, with `get_assets`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
pub struct KitList {
    /// The logos first, then in the order of their ids. The clouds are last, and can be empty.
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
    /// `null` for an icon the person added, unless it was in the folder of a ZIP.
    pub category: Option<String>,
    /// The id of its pack. `null` for an icon the person added.
    pub pack: Option<String>,
    /// Never `null` for an icon of the kit, like `licence`.
    pub source: Option<String>,
    pub licence: Option<String>,
    /// The rules of its owner.
    pub terms_url: Option<String>,
    /// The other names of an icon the person added.
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub aliases: Vec<String>,
}

impl Kit {
    /// Every icon of the kit and of this project.
    ///
    /// # Errors
    /// When the kit or the data cannot be read.
    pub fn list(&self, db: &Db, project: Option<ItemId>) -> Result<KitList, KitError> {
        let (mut packs, mut icons) = self.shipped()?;
        packs.push(KitPack {
            id: CLOUDS.to_owned(),
            name: "Clouds".to_owned(),
            has_trademarks: true,
        });
        icons.extend(db.read(clouds)?);
        if let Some(project) = project {
            icons.extend(db.read(|c| {
                let mut statement = c.prepare_cached(
                    "SELECT id, name, aliases, category, source, licence FROM assets WHERE project_id = ?1
                     ORDER BY name COLLATE NOCASE, id",
                )?;
                let added = statement.query_map([project.to_string()], |row| {
                    Ok(KitIcon {
                        key: AssetKey::Project(word(row, "id")?),
                        name: row.get("name")?,
                        category: row.get("category")?,
                        pack: None,
                        source: row.get("source")?,
                        licence: row.get("licence")?,
                        terms_url: None,
                        aliases: row
                            .get::<_, String>("aliases")?
                            .lines()
                            .map(str::to_owned)
                            .collect(),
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
                 ORDER BY has_trademarks DESC, id",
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
                aliases: Vec::new(),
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

fn clouds(db: &Connection) -> Result<Vec<KitIcon>, DbError> {
    let mut statement = db.prepare_cached(
        "SELECT key, name, category, source, terms_url FROM cloud_icons
         ORDER BY category COLLATE NOCASE, name COLLATE NOCASE",
    )?;
    let icons = statement.query_map([], |row| {
        Ok(KitIcon {
            key: AssetKey::Kit(row.get("key")?),
            name: row.get("name")?,
            category: row.get("category")?,
            pack: Some(CLOUDS.to_owned()),
            source: row.get("source")?,
            licence: Some("custom".to_owned()),
            terms_url: row.get("terms_url")?,
            aliases: Vec::new(),
        })
    })?;
    Ok(icons.collect::<Result<_, _>>()?)
}
