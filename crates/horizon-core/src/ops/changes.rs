use std::collections::{HashMap, HashSet};

use serde::Serialize;
use specta::Type;

use super::Patch;
use crate::db::{Db, DbError, diagram};
use crate::model::{Diagram, ItemId};

/// One batch, in words.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
pub struct Change {
    pub id: ItemId,
    /// "Connected Worker to Stripe".
    pub text: String,
    /// `user`, or `agent:<name>`.
    pub actor: String,
    /// Milliseconds since 1970.
    // a JavaScript number holds a date exactly, but the export refuses every 64-bit integer
    #[specta(type = u32)]
    pub at: i64,
}

/// The last changes that are not undone, the newest first. Empty when the diagram does not exist.
///
/// # Errors
/// The error of the database.
pub fn recent_changes(db: &Db, diagram_id: ItemId, count: u32) -> Result<Vec<Change>, DbError> {
    db.read(|db| {
        let Some((diagram, _)) = diagram::load(db, diagram_id)? else {
            return Ok(Vec::new());
        };
        let mut statement = db.prepare_cached(
            "SELECT id, actor, created_at, forward, inverse FROM batches
             WHERE diagram_id = ?1 AND undone = 0 ORDER BY revision DESC LIMIT ?2",
        )?;
        let rows = statement.query_map((diagram_id.to_string(), count), |row| {
            let change = Change {
                id: diagram::word(row, "id")?,
                text: String::new(),
                actor: row.get("actor")?,
                at: row.get("created_at")?,
            };
            let patches: (String, String) = (row.get("forward")?, row.get("inverse")?);
            Ok((change, patches))
        })?;
        let mut changes = Vec::new();
        for row in rows {
            let (change, (forward, inverse)) = row?;
            let read = |text: &str| serde_json::from_str(text).map_err(|_| DbError::Damaged);
            let text = describe(&read(&forward)?, &read(&inverse)?, &diagram);
            changes.push(Change { text, ..change });
        }
        Ok(changes)
    })
}

/// The most important thing the batch did, and how many others.
pub(super) fn describe(forward: &Patch, inverse: &Patch, now: &Diagram) -> String {
    let names = names(forward, inverse, now);
    let name = |id: ItemId| names.get(&id).copied().unwrap_or("an item");
    // what the way back removes was added, and the other way round
    let added: HashSet<ItemId> = inverse.removed.iter().copied().collect();
    let removed: HashSet<ItemId> = forward.removed.iter().copied().collect();
    let is_moved = |id: ItemId| {
        let pin = |patch: &Patch| patch.components.iter().find(|c| c.id == id).map(|c| c.pin);
        pin(forward) != pin(inverse)
    };

    let items = |patch: &Patch| -> Vec<ItemId> {
        let components = patch.components.iter().map(|component| component.id);
        components
            .chain(patch.groups.iter().map(|group| group.id))
            .collect()
    };
    let mut lines: Vec<String> = Vec::new();
    for id in items(forward) {
        if added.contains(&id) {
            lines.push(format!("Added {}", name(id)));
        }
    }
    for id in items(inverse) {
        if removed.contains(&id) {
            lines.push(format!("Removed {}", name(id)));
        }
    }
    // the connections that came or went with an item say nothing more
    if lines.is_empty() {
        for connection in &forward.connections {
            let ends = (name(connection.source), name(connection.target));
            lines.push(if added.contains(&connection.id) {
                format!("Connected {} to {}", ends.0, ends.1)
            } else {
                format!("Changed the connection from {} to {}", ends.0, ends.1)
            });
        }
        for connection in &inverse.connections {
            if removed.contains(&connection.id) {
                let ends = (name(connection.source), name(connection.target));
                lines.push(format!("Disconnected {} from {}", ends.0, ends.1));
            }
        }
        for id in items(forward) {
            let verb = if is_moved(id) { "Moved" } else { "Changed" };
            lines.push(format!("{verb} {}", name(id)));
        }
        if forward.header.is_some() {
            lines.push("Changed the diagram".to_owned());
        }
    }

    match lines.as_slice() {
        [] => "Tidied up".to_owned(),
        [only] => only.clone(),
        [first, others @ ..] => format!("{first} and {} more", others.len()),
    }
}

/// The names as they were just after the batch, or before it for what it removed.
fn names<'a>(forward: &'a Patch, inverse: &'a Patch, now: &'a Diagram) -> HashMap<ItemId, &'a str> {
    let of = |patch: &'a Patch| {
        let groups = patch.groups.iter().map(|group| (group.id, &*group.name));
        groups.chain(patch.components.iter().map(|item| (item.id, &*item.name)))
    };
    let groups = now.groups.iter().map(|group| (group.id, &*group.name));
    // the last one wins
    groups
        .chain(now.components.iter().map(|item| (item.id, &*item.name)))
        .chain(of(inverse))
        .chain(of(forward))
        .collect()
}
