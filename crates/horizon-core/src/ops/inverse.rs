use std::collections::{HashMap, HashSet};

use serde::{Deserialize, Serialize};

use crate::model::{Component, Connection, Diagram, Direction, Group, ItemId};

/// The fields of the diagram itself.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub(crate) struct Header {
    pub title: String,
    pub subtitle: Option<String>,
    pub direction: Direction,
    pub show_legend: bool,
}

/// What turns one diagram into another: the items to remove, and the new state of the ones that differ.
///
/// It is what is written to the database, and what undo and redo apply: the reverse of a batch is the patch from the
/// diagram after it to the diagram before it. So no operation needs a reverse of its own, and ids always come back.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub(crate) struct Patch {
    pub header: Option<Header>,
    pub removed: Vec<ItemId>,
    pub groups: Vec<Group>,
    pub components: Vec<Component>,
    pub connections: Vec<Connection>,
}

impl Patch {
    pub fn between(before: &Diagram, after: &Diagram) -> Self {
        let mut removed = Vec::new();
        let header = Header::of(after);
        Self {
            groups: differences(&before.groups, &after.groups, |g| g.id, &mut removed),
            components: differences(
                &before.components,
                &after.components,
                |c| c.id,
                &mut removed,
            ),
            connections: differences(
                &before.connections,
                &after.connections,
                |c| c.id,
                &mut removed,
            ),
            header: (header != Header::of(before)).then_some(header),
            removed,
        }
    }

    pub fn changed_ids(&self) -> Vec<ItemId> {
        let groups = self.groups.iter().map(|group| group.id);
        let components = self.components.iter().map(|component| component.id);
        let connections = self.connections.iter().map(|connection| connection.id);
        groups
            .chain(components)
            .chain(connections)
            .chain(self.removed.iter().copied())
            .collect()
    }
}

impl Header {
    fn of(diagram: &Diagram) -> Self {
        Self {
            title: diagram.title.clone(),
            subtitle: diagram.subtitle.clone(),
            direction: diagram.direction,
            show_legend: diagram.show_legend,
        }
    }
}

fn differences<T: Clone + PartialEq>(
    before: &[T],
    after: &[T],
    id: impl Fn(&T) -> ItemId,
    removed: &mut Vec<ItemId>,
) -> Vec<T> {
    let old: HashMap<ItemId, &T> = before.iter().map(|item| (id(item), item)).collect();
    let kept: HashSet<ItemId> = after.iter().map(&id).collect();
    removed.extend(before.iter().map(&id).filter(|id| !kept.contains(id)));
    after
        .iter()
        .filter(|item| old.get(&id(item)) != Some(item))
        .cloned()
        .collect()
}
