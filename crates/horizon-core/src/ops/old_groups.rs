//! Diagrams from before the rectangles, templates and Mermaid can hold groups. Each one becomes a drawing once.

use serde::{Deserialize, Serialize};
use specta::Type;

use super::{Patch, touch};
use crate::db::{Db, diagram};
use crate::drawing::{self, DrawingError, Mark};
use crate::model::{Diagram, ItemId, Point};
use crate::projects::now;

/// Where a component is now.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
pub struct Placed {
    pub id: ItemId,
    pub at: Point,
}

/// Puts these drawings in the place of the groups, and keeps every component where it is. The answer is the new
/// revision, or `None` when there is nothing to do or the diagram changed meanwhile.
///
/// The history starts again: what it would bring back belongs to groups that are gone.
///
/// # Errors
/// When the drawing is over its limits, or the error of the database.
pub fn replace_groups(
    db: &Db,
    diagram_id: ItemId,
    revision: u32,
    places: &[Placed],
    marks: Vec<Mark>,
) -> Result<Option<u32>, DrawingError> {
    db.write(|db| {
        let before = match diagram::load(db, diagram_id)? {
            Some((before, now)) if now == revision && !before.groups.is_empty() => before,
            _ => return Ok(None),
        };
        let after = without_groups(before.clone(), places);
        let mut drawing = drawing::read_in(db, diagram_id)?;
        // under what the person drew
        drawing.splice(0..0, marks);
        drawing::write(db, diagram_id, &drawing)?;
        diagram::save(
            db,
            diagram_id,
            &Patch::between(&before, &after),
            revision + 1,
        )?;
        db.prepare_cached("DELETE FROM batches WHERE diagram_id = ?1")?
            .execute([diagram_id.to_string()])?;
        touch(db, diagram_id, now())?;
        Ok(Some(revision + 1))
    })
}

fn without_groups(mut diagram: Diagram, places: &[Placed]) -> Diagram {
    let groups = std::mem::take(&mut diagram.groups);
    diagram.connections.retain(|connection| {
        !groups
            .iter()
            .any(|group| group.id == connection.source || group.id == connection.target)
    });
    for component in &mut diagram.components {
        component.group_id = None;
        let place = places.iter().find(|place| place.id == component.id);
        component.pin = place.map(|place| place.at).or(component.pin);
    }
    diagram
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;
    use crate::model::{AssetKey, Color};
    use crate::ops::{Actor, BatchRequest, IconLookup, apply_batch, parse, read_diagram, undo};
    use crate::projects;

    struct AnyIcon;
    impl IconLookup for AnyIcon {
        fn exists(&self, _: &str) -> bool {
            true
        }
        fn suggest(&self, _: &str) -> Vec<String> {
            Vec::new()
        }
    }

    #[test]
    fn groups_become_drawings_and_nothing_else_is_lost() {
        let folder = tempfile::tempdir().unwrap();
        let db = Db::open(folder.path()).unwrap();
        let id = projects::create(&db, "Shop", None).unwrap().diagram_id;
        let operations = json!([
            { "op": "add_group", "ref": "out", "name": "Cloud" },
            { "op": "add_group", "ref": "in", "name": "Server", "group": "out" },
            { "op": "add_component", "ref": "api", "name": "API", "group": "in", "icon": "go" },
            { "op": "add_component", "ref": "db", "name": "DB" },
            { "op": "connect", "from": "api", "to": "db" },
            { "op": "connect", "from": "db", "to": "out" }
        ]);
        let request = BatchRequest {
            diagram_id: id,
            actor: Actor::User,
            operations: parse(operations.as_array().unwrap().clone()).unwrap(),
            expected_revision: None,
        };
        let made = apply_batch(&db, &AnyIcon, request).unwrap();
        let at = Point { x: 40, y: -8 };
        let places = [Placed {
            id: made.created["api"],
            at,
        }];
        let mark = Mark {
            id: "frame".to_owned(),
            color: Color::Slate,
            shape: drawing::Shape::Text {
                at,
                text: "Server".to_owned(),
            },
        };
        let replace =
            |revision| replace_groups(&db, id, revision, &places, vec![mark.clone()]).unwrap();

        // another revision: nothing is touched
        assert_eq!(replace(made.revision + 1), None);
        assert_eq!(replace(made.revision), Some(made.revision + 1));

        let after = read_diagram(&db, id).unwrap().unwrap().diagram;
        assert!(after.groups.is_empty());
        assert_eq!(after.connections.len(), 1);
        let api = after.components.iter().find(|it| it.name == "API").unwrap();
        assert_eq!((api.pin, api.group_id), (Some(at), None));
        assert_eq!(api.asset, Some(AssetKey::Kit("go".to_owned())));
        assert_eq!(drawing::read(&db, id).unwrap(), std::slice::from_ref(&mark));
        // once only, and undo does not bring them back
        assert_eq!(replace(made.revision + 1), None);
        assert!(undo(&db, id).unwrap().is_none());
    }
}
