//! What the clipboard holds for Horizon. Any program can write there, so it is checked like a file.

use std::collections::{HashMap, HashSet};

use rusqlite::params;
use serde::{Deserialize, Serialize};
use specta::Type;

use super::{Clean, ImportError, check_aliases, images, insert, read};
use crate::db::{Db, DbError};
use crate::drawing::{self, Mark};
use crate::kit::from_base64;
use crate::model::{AssetKey, Component, Connection, Diagram, Group, ItemId};
use crate::projects::find;

/// The format this app writes, and the only one it reads.
const FORMAT: u32 = 1;
/// Several images of the largest size, as text.
const MAX_TEXT: usize = 64 * 1024 * 1024;

/// Items with the connections between them, the drawings, and the images that their project added.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(deny_unknown_fields)]
pub struct Copied {
    pub horizon: u32,
    pub groups: Vec<Group>,
    pub components: Vec<Component>,
    pub connections: Vec<Connection>,
    pub marks: Vec<Mark>,
    pub assets: Vec<CopiedAsset>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(deny_unknown_fields)]
pub struct CopiedAsset {
    pub id: AssetKey,
    pub name: String,
    pub aliases: Vec<String>,
    /// A `data:` address.
    pub data: String,
    /// The same, for the dark theme.
    pub dark: Option<String>,
}

/// Reads what was copied, to paste it in this project. Its images are added when the project does not have them, and
/// the items then name those. Nothing keeps a pin, and an icon whose image is not there is left out.
///
/// # Errors
/// When the text is not something that Horizon copied, or an image is refused. Nothing is saved then.
pub fn read_copied(db: &Db, project: ItemId, text: &str) -> Result<Copied, ImportError> {
    let refused = |reason: String| ImportError::Copied(reason);
    if text.len() > MAX_TEXT {
        return Err(refused("it is too large".to_owned()));
    }
    let copied: Copied = serde_json::from_str(text).map_err(|error| refused(error.to_string()))?;
    if copied.horizon != FORMAT {
        return Err(refused("another version of Horizon wrote it".to_owned()));
    }
    drawing::check(&copied.marks).map_err(|error| refused(error.to_string()))?;
    let mut diagram = Diagram {
        groups: copied.groups,
        components: copied.components,
        connections: copied.connections,
        ..Diagram::default()
    }
    .check()
    .map_err(|problems| {
        refused(
            problems
                .first()
                .map(ToString::to_string)
                .unwrap_or_default(),
        )
    })?;

    let keys = add_images(db, project, &diagram, copied.assets)?;
    let icon = |icon: &mut Option<AssetKey>| {
        if let Some(AssetKey::Project(id)) = *icon {
            *icon = keys.get(&id).copied().map(AssetKey::Project);
        }
    };
    for group in &mut diagram.groups {
        icon(&mut group.asset);
    }
    for component in &mut diagram.components {
        icon(&mut component.asset);
        component.pin = None;
    }
    Ok(Copied {
        horizon: FORMAT,
        groups: diagram.groups,
        components: diagram.components,
        connections: diagram.connections,
        marks: copied.marks,
        assets: Vec::new(),
    })
}

struct Image {
    old: ItemId,
    name: String,
    aliases: String,
    light: Clean,
    dark: Option<Clean>,
}

/// The id in this project of each image that the items use.
fn add_images(
    db: &Db,
    project: ItemId,
    diagram: &Diagram,
    assets: Vec<CopiedAsset>,
) -> Result<HashMap<ItemId, ItemId>, ImportError> {
    let id_of = |key: &AssetKey| match key {
        AssetKey::Project(id) => Some(*id),
        AssetKey::Kit(_) => None,
    };
    let groups = diagram.groups.iter().filter_map(|item| item.asset.as_ref());
    let components = diagram.components.iter();
    let used: HashSet<ItemId> = components
        .filter_map(|item| item.asset.as_ref())
        .chain(groups)
        .filter_map(id_of)
        .collect();
    if used.is_empty() {
        return Ok(HashMap::new());
    }
    let mut ids: HashMap<ItemId, ItemId> = images::list_images(db, project)?
        .iter()
        .filter_map(|image| id_of(&image.key))
        .map(|id| (id, id))
        .collect();

    let mut images = Vec::new();
    for asset in assets {
        let Some(old) = id_of(&asset.id).filter(|id| used.contains(id) && !ids.contains_key(id))
        else {
            continue;
        };
        let light = read(bytes_of(&asset.data)?)?;
        let dark = asset.dark.as_deref().map(bytes_of).transpose()?;
        let dark = dark.map(read).transpose()?;
        // both pictures share one type in the database
        if dark.as_ref().is_some_and(|dark| dark.mime != light.mime) {
            return Err(ImportError::OtherType);
        }
        images.push(Image {
            old,
            name: images::clean(&asset.name)?,
            aliases: check_aliases(&asset.aliases)?.join("\n"),
            light,
            dark,
        });
    }
    db.write(|db| {
        find(db, project)?;
        for image in images {
            let added = insert(db, project, None, &image.name, None, image.light)?;
            let Some(id) = id_of(&added.key) else {
                continue;
            };
            ids.insert(image.old, id);
            if !added.was_there {
                // a file name loses its dots and its lines
                db.execute(
                    "UPDATE assets SET name = ?2, aliases = ?3, data_dark = ?4 WHERE id = ?1",
                    params![
                        id.to_string(),
                        image.name,
                        image.aliases,
                        image.dark.map(|dark| dark.data)
                    ],
                )
                .map_err(DbError::from)?;
            }
        }
        Ok(ids)
    })
}

fn bytes_of(address: &str) -> Result<Vec<u8>, ImportError> {
    address
        .split_once(";base64,")
        .and_then(|(_, text)| from_base64(text))
        .ok_or(ImportError::UnsupportedType)
}

#[cfg(test)]
mod tests {
    use serde_json::{Value, json};

    use super::*;
    use crate::import::list_images;
    use crate::kit::base64;
    use crate::projects;

    const LOGO: &[u8] =
        br#"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9"><path d="M0 0h9v9z"/></svg>"#;
    const NIGHT: &[u8] =
        br#"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9"><path d="M1 1h7v7z"/></svg>"#;

    fn address(data: &[u8]) -> String {
        format!("data:image/svg+xml;base64,{}", base64(data))
    }

    fn new_key() -> String {
        format!("project:{}", ItemId::new())
    }

    /// A component with an image, in a group, and a drawing.
    fn copied(icon: &str) -> Value {
        let (group, web, api) = (ItemId::new(), ItemId::new(), ItemId::new());
        json!({
            "horizon": 1,
            "groups": [{ "id": group, "name": "VPC" }],
            "components": [
                { "id": web, "name": "Web", "group": group, "icon": icon, "pin": { "x": 5, "y": 5 } },
                { "id": api, "name": "API", "icon": "redis" },
            ],
            "connections": [{ "id": ItemId::new(), "from": web, "to": api }],
            "marks": [{ "id": "m", "color": "slate",
                "shape": { "type": "text", "at": { "x": 0, "y": 0 }, "text": "later" } }],
            "assets": [{ "id": icon, "name": "Our logo v1.2", "aliases": ["brand"],
                "data": address(LOGO), "dark": address(NIGHT) }],
        })
    }

    #[test]
    fn paste_between_projects_assets() {
        let folder = tempfile::tempdir().unwrap();
        let db = Db::open(folder.path()).unwrap();
        let project = projects::create(&db, "Shop", None).unwrap().id;
        let old = new_key();
        let text = copied(&old).to_string();

        let read = read_copied(&db, project, &text).unwrap();
        let [image] = &list_images(&db, project).unwrap()[..] else {
            panic!("one image")
        };
        assert_eq!(read.components[0].asset.as_ref(), Some(&image.key));
        assert_ne!(String::from(image.key.clone()), old);
        assert_eq!(image.name, "Our logo v1.2");
        assert_eq!(image.aliases, ["brand"]);
        assert!(image.has_dark);
        assert_eq!(
            read.components[1].asset,
            Some(AssetKey::Kit("redis".to_owned()))
        );
        assert_eq!(read.components[0].pin, None, "the layout finds its place");
        assert_eq!((read.connections.len(), read.marks.len()), (1, 1));

        // twice, or in the project it came from: the image that is there
        assert_eq!(read_copied(&db, project, &text).unwrap(), read);
        let here = copied(&String::from(image.key.clone())).to_string();
        let here = read_copied(&db, project, &here).unwrap();
        assert_eq!(here.components[0].asset.as_ref(), Some(&image.key));
        assert_eq!(list_images(&db, project).unwrap().len(), 1);
    }

    #[test]
    fn an_icon_without_its_image_is_left_out() {
        let folder = tempfile::tempdir().unwrap();
        let db = Db::open(folder.path()).unwrap();
        let project = projects::create(&db, "Shop", None).unwrap().id;
        let mut value = copied(&new_key());
        value["assets"] = json!([]);
        let read = read_copied(&db, project, &value.to_string()).unwrap();
        assert_eq!(read.components[0].asset, None);
    }

    #[test]
    fn paste_untrusted() {
        let folder = tempfile::tempdir().unwrap();
        let db = Db::open(folder.path()).unwrap();
        let project = projects::create(&db, "Shop", None).unwrap().id;
        let key = new_key();
        let with = |change: &dyn Fn(&mut Value)| {
            let mut value = copied(&key);
            change(&mut value);
            value.to_string()
        };
        let texts = [
            String::new(),
            "[]".to_owned(),
            with(&|value| value["horizon"] = json!(2)),
            with(&|value| value["more"] = json!(1)),
            with(&|value| value["components"][0]["x"] = json!(1)),
            with(&|value| value["components"][0]["name"] = json!("a".repeat(81))),
            with(&|value| value["components"][0]["group"] = json!(ItemId::new())),
            with(&|value| value["connections"][0]["to"] = json!(ItemId::new())),
            with(&|value| value["marks"][0]["shape"]["at"]["x"] = json!(9_000_000)),
            with(&|value| value["assets"][0]["data"] = json!("https://example.com/logo.svg")),
            with(&|value| value["assets"][0]["data"] = json!("data:image/png;base64,*")),
            with(&|value| value["assets"][0]["dark"] = json!(address(b"not an image"))),
        ];
        for text in texts {
            assert!(read_copied(&db, project, &text).is_err(), "{text}");
        }
        assert_eq!(list_images(&db, project).unwrap(), []);

        // an image is cleaned like a file
        let unsafe_logo = br#"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9"><script>1</script><path d="M0 0h9v9z"/></svg>"#;
        let text = with(&|value| value["assets"][0]["data"] = json!(address(unsafe_logo)));
        if read_copied(&db, project, &text).is_ok() {
            let saved: Vec<u8> = db
                .read(|db| {
                    db.query_row("SELECT data_light FROM assets", [], |row| row.get(0))
                        .map_err(DbError::from)
                })
                .unwrap();
            assert!(!String::from_utf8(saved).unwrap().contains("script"));
        }
    }
}
