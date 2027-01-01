use std::collections::{BTreeMap, HashMap, HashSet};

use super::check::{COMPONENT, CONNECTION, GROUP, ITEM, ItemType};
use super::{GroupContent, OpError, Operation, Target, check};
use crate::model::{
    AssetKey, Component, Connection, Diagram, ErrorCode, Group, ItemId, MAX_COMPONENTS, Problem,
};

/// The icons of the kit. The search of the kit implements it.
pub trait IconLookup {
    fn exists(&self, key: &str) -> bool;
    /// The closest keys, the best first.
    fn suggest(&self, key: &str) -> Vec<String>;
}

pub(crate) const MAX_SUGGESTIONS: usize = 5;

/// The diagram after the batch, and the id of each `ref`.
#[derive(Debug)]
pub(super) struct Applied {
    pub diagram: Diagram,
    pub created: BTreeMap<String, ItemId>,
}

/// Applies a batch in memory: the diagram that is given stays as it is until all of it is accepted.
///
/// # Errors
/// All the problems, in the order of the operations. An operation that uses a `ref` whose creation was refused is not
/// reported.
pub(super) fn apply(
    diagram: Diagram,
    operations: Vec<Operation>,
    kit: &dyn IconLookup,
    imported: &HashSet<ItemId>,
) -> Result<Applied, Vec<OpError>> {
    // a batch refused by the first check goes on, without the wrong operations, to find the other problems too
    let (operations, mut errors) = match check(operations.clone()) {
        Ok(clean) => (clean, Vec::new()),
        Err(errors) if errors.iter().any(|error| error.index.is_none()) => return Err(errors),
        Err(errors) => (operations, errors),
    };
    let refused: HashSet<Option<u32>> = errors.iter().map(|error| error.index).collect();

    let mut work = Work {
        diagram,
        refs: HashMap::new(),
        kit,
        imported,
    };
    for (index, operation) in (0u32..).zip(operations) {
        let name = operation.creates().map(|(name, _)| name.to_owned());
        let mut created = None;
        if !refused.contains(&Some(index)) {
            let (problems, uses_a_refused_ref) = work.problems(&operation);
            if problems.is_empty() && !uses_a_refused_ref {
                match work.step(operation) {
                    Ok(id) => created = id,
                    Err(problem) => errors.push(OpError::new(Some(index), problem)),
                }
            }
            errors.extend(problems.into_iter().map(|(problem, suggestions)| OpError {
                suggestions,
                ..OpError::new(Some(index), problem)
            }));
        }
        if let Some(name) = name {
            work.refs.insert(name, created);
        }
    }
    let count = work.diagram.components.len();
    if count > MAX_COMPONENTS {
        let message = format!(
            "a diagram has at most {MAX_COMPONENTS} components, this batch would make {count}"
        );
        errors.push(OpError::new(
            None,
            Problem::new(ErrorCode::TooLong, message),
        ));
    }

    if errors.is_empty() {
        let created = work.refs.into_iter();
        Ok(Applied {
            diagram: work.diagram,
            created: created.filter_map(|(name, id)| Some((name, id?))).collect(),
        })
    } else {
        errors.sort_by_key(|error| error.index.unwrap_or(u32::MAX));
        Err(errors)
    }
}

struct Work<'a> {
    diagram: Diagram,
    /// `None`: the operation that creates it was refused.
    refs: HashMap<String, Option<ItemId>>,
    kit: &'a dyn IconLookup,
    imported: &'a HashSet<ItemId>,
}

impl Work<'_> {
    /// The unknown items and icon of an operation, and whether it uses a `ref` whose creation was refused.
    fn problems(&self, operation: &Operation) -> (Vec<(Problem, Vec<String>)>, bool) {
        let mut problems = Vec::new();
        let mut uses_a_refused_ref = false;
        for (target, expected) in operation.targets() {
            match self.id(target) {
                None => uses_a_refused_ref = true,
                Some(id)
                    if self
                        .type_of(id)
                        .is_some_and(|item| expected.contains(&item)) => {}
                Some(_) => problems.push((unknown(target, expected), Vec::new())),
            }
        }
        problems.extend(operation.icon().and_then(|icon| self.unknown_icon(icon)));
        (problems, uses_a_refused_ref)
    }

    /// Does one operation, or nothing. The answer is the id of the item it creates.
    fn step(&mut self, operation: Operation) -> Result<Option<ItemId>, Problem> {
        match operation {
            Operation::AddComponent {
                r#ref: _,
                name,
                subtitle,
                icon,
                group,
                form,
                size,
                note,
            } => {
                let component = Component {
                    id: ItemId::new(),
                    name,
                    subtitle,
                    asset: icon,
                    group_id: self.group_id(group.as_ref())?,
                    form: form.unwrap_or_default(),
                    size,
                    note,
                    pin: None,
                };
                let id = component.id;
                self.diagram.components.push(component);
                return Ok(Some(id));
            }
            Operation::UpdateComponent { target, patch } => {
                let component = self.component(&target)?;
                set(&mut component.name, patch.name);
                set(&mut component.subtitle, patch.subtitle);
                set(&mut component.asset, patch.icon);
                set(&mut component.form, patch.form);
                set(&mut component.size, patch.size);
                set(&mut component.note, patch.note);
            }
            Operation::RemoveComponent { target } => {
                let id = self.component(&target)?.id;
                self.remove(&HashSet::from([id]));
            }
            Operation::AddGroup {
                r#ref: _,
                name,
                icon,
                group,
                color,
                border,
                direction,
            } => {
                let group = Group {
                    id: ItemId::new(),
                    name,
                    parent_id: self.group_id(group.as_ref())?,
                    asset: icon,
                    color: color.unwrap_or_default(),
                    border: border.unwrap_or_default(),
                    direction,
                };
                let id = group.id;
                self.diagram.groups.push(group);
                return Ok(Some(id));
            }
            Operation::UpdateGroup { target, patch } => {
                let group = self.group(&target)?;
                set(&mut group.name, patch.name);
                set(&mut group.asset, patch.icon);
                set(&mut group.color, patch.color);
                set(&mut group.border, patch.border);
                set(&mut group.direction, patch.direction);
            }
            Operation::RemoveGroup { target, content } => {
                let group = self.group(&target)?;
                let (id, parent) = (group.id, group.parent_id);
                match content.unwrap_or_default() {
                    GroupContent::KeepMembers => {
                        for holder in self.holders_mut().filter(|holder| **holder == Some(id)) {
                            *holder = parent;
                        }
                        self.remove(&HashSet::from([id]));
                    }
                    GroupContent::WithContent => {
                        let groups = self.diagram.groups.iter().map(|group| group.id);
                        let components = self.diagram.components.iter().map(|item| item.id);
                        let mut content: HashSet<ItemId> = groups
                            .chain(components)
                            .filter(|item| self.is_inside(*item, id))
                            .collect();
                        content.insert(id);
                        self.remove(&content);
                    }
                }
            }
            Operation::MoveToGroup { target, group } => {
                let item = self.item_id(&target)?;
                let group = self.group_id(group.as_ref())?;
                if group.is_some_and(|group| group == item || self.is_inside(group, item)) {
                    return Err(Problem::new(
                        ErrorCode::GroupCycle,
                        "a group cannot go inside itself or inside a group it holds",
                    ));
                }
                if let Some(joined) = self.connection_into(item, group) {
                    return Err(Problem::new(
                        ErrorCode::InvalidValue,
                        format!(
                            "the connection {joined} would join a group and its own member: disconnect it first"
                        ),
                    ));
                }
                // the place was chosen for the group that it leaves
                if self.holder(item) != group
                    && let Some(component) =
                        self.diagram.components.iter_mut().find(|it| it.id == item)
                {
                    component.pin = None;
                }
                self.move_to(item, group);
            }
            Operation::Connect {
                r#ref: _,
                from,
                to,
                kind,
                label,
            } => {
                let (source, target) = (self.item_id(&from)?, self.item_id(&to)?);
                self.check_ends(source, target)?;
                let connection = Connection {
                    id: ItemId::new(),
                    source,
                    target,
                    kind: kind.unwrap_or_default(),
                    label,
                };
                let id = connection.id;
                self.diagram.connections.push(connection);
                return Ok(Some(id));
            }
            Operation::UpdateConnection { target, patch } => {
                let connection = self.connection(&target)?;
                let (mut source, mut end) = (connection.source, connection.target);
                if let Some(from) = &patch.from {
                    source = self.item_id(from)?;
                }
                if let Some(to) = &patch.to {
                    end = self.item_id(to)?;
                }
                self.check_ends(source, end)?;
                let connection = self.connection(&target)?;
                (connection.source, connection.target) = (source, end);
                set(&mut connection.kind, patch.kind);
                set(&mut connection.label, patch.label);
            }
            Operation::Disconnect { target } => {
                let id = self.connection(&target)?.id;
                self.diagram.connections.retain(|item| item.id != id);
            }
            Operation::Pin { target, position } => self.component(&target)?.pin = Some(position),
            Operation::Unpin { target } => self.component(&target)?.pin = None,
            Operation::SetDiagram {
                title,
                subtitle,
                direction,
                show_legend,
            } => {
                set(&mut self.diagram.title, title);
                set(&mut self.diagram.subtitle, subtitle);
                set(&mut self.diagram.direction, direction);
                set(&mut self.diagram.show_legend, show_legend);
            }
            Operation::Relayout {} => {}
        }
        Ok(None)
    }

    /// `None`: the operation that creates this `ref` was refused.
    fn id(&self, target: &Target) -> Option<ItemId> {
        match target {
            Target::Id(id) => Some(*id),
            Target::Ref(name) => self.refs.get(name).copied().flatten(),
        }
    }

    fn type_of(&self, id: ItemId) -> Option<ItemType> {
        let diagram = &self.diagram;
        if diagram.components.iter().any(|item| item.id == id) {
            Some(ItemType::Component)
        } else if self.is_group(id) {
            Some(ItemType::Group)
        } else {
            let is_connection = diagram.connections.iter().any(|item| item.id == id);
            is_connection.then_some(ItemType::Connection)
        }
    }

    fn component(&mut self, target: &Target) -> Result<&mut Component, Problem> {
        let id = self.id(target);
        let mut components = self.diagram.components.iter_mut();
        components
            .find(|component| Some(component.id) == id)
            .ok_or_else(|| unknown(target, COMPONENT))
    }

    fn group(&mut self, target: &Target) -> Result<&mut Group, Problem> {
        let id = self.id(target);
        let mut groups = self.diagram.groups.iter_mut();
        groups
            .find(|group| Some(group.id) == id)
            .ok_or_else(|| unknown(target, GROUP))
    }

    fn connection(&mut self, target: &Target) -> Result<&mut Connection, Problem> {
        let id = self.id(target);
        let mut connections = self.diagram.connections.iter_mut();
        connections
            .find(|connection| Some(connection.id) == id)
            .ok_or_else(|| unknown(target, CONNECTION))
    }

    fn group_id(&mut self, target: Option<&Target>) -> Result<Option<ItemId>, Problem> {
        target.map(|target| Ok(self.group(target)?.id)).transpose()
    }

    /// A component or a group.
    fn item_id(&self, target: &Target) -> Result<ItemId, Problem> {
        self.id(target).ok_or_else(|| unknown(target, ITEM))
    }

    fn is_group(&self, id: ItemId) -> bool {
        self.diagram.groups.iter().any(|group| group.id == id)
    }

    fn holder(&self, id: ItemId) -> Option<ItemId> {
        let group = self.diagram.groups.iter().find(|group| group.id == id);
        let component = || self.diagram.components.iter().find(|item| item.id == id);
        group.map_or_else(|| component()?.group_id, |group| group.parent_id)
    }

    /// The group of each item.
    fn holders_mut(&mut self) -> impl Iterator<Item = &mut Option<ItemId>> {
        let groups = self.diagram.groups.iter_mut();
        let components = self.diagram.components.iter_mut();
        groups
            .map(|group| &mut group.parent_id)
            .chain(components.map(|component| &mut component.group_id))
    }

    fn move_to(&mut self, item: ItemId, group: Option<ItemId>) {
        let groups = self.diagram.groups.iter_mut();
        let components = self.diagram.components.iter_mut();
        let holder = groups
            .map(|group| (group.id, &mut group.parent_id))
            .chain(components.map(|component| (component.id, &mut component.group_id)))
            .find(|(id, _)| *id == item);
        if let Some((_, holder)) = holder {
            *holder = group;
        }
    }

    /// A connection between what moves (the item and all it holds) and the groups it would then be in.
    fn connection_into(&self, item: ItemId, group: Option<ItemId>) -> Option<ItemId> {
        let outer: HashSet<ItemId> =
            std::iter::successors(group, |group| self.holder(*group)).collect();
        let is_group = self.is_group(item);
        let moves = |end: ItemId| end == item || (is_group && self.is_inside(end, item));
        let mut connections = self.diagram.connections.iter();
        connections
            .find(|connection| {
                let (from, to) = (connection.source, connection.target);
                (outer.contains(&from) && moves(to)) || (outer.contains(&to) && moves(from))
            })
            .map(|connection| connection.id)
    }

    /// At any depth. It ends because no operation can make a loop of groups.
    fn is_inside(&self, item: ItemId, group: ItemId) -> bool {
        std::iter::successors(self.holder(item), |holder| self.holder(*holder))
            .any(|holder| holder == group)
    }

    fn joins_a_member(&self, from: ItemId, to: ItemId) -> bool {
        self.is_inside(from, to) || self.is_inside(to, from)
    }

    fn check_ends(&self, from: ItemId, to: ItemId) -> Result<(), Problem> {
        if (from == to && self.is_group(from)) || self.joins_a_member(from, to) {
            return Err(Problem::new(
                ErrorCode::InvalidValue,
                "a group cannot be connected to itself or to something inside it",
            ));
        }
        Ok(())
    }

    /// Removes these components and groups, with every connection that touches one.
    fn remove(&mut self, ids: &HashSet<ItemId>) {
        let diagram = &mut self.diagram;
        diagram.groups.retain(|group| !ids.contains(&group.id));
        diagram.components.retain(|item| !ids.contains(&item.id));
        diagram
            .connections
            .retain(|item| !ids.contains(&item.source) && !ids.contains(&item.target));
    }

    fn unknown_icon(&self, icon: &AssetKey) -> Option<(Problem, Vec<String>)> {
        let mut suggestions = match icon {
            AssetKey::Project(id) if self.imported.contains(id) => return None,
            AssetKey::Kit(key) if self.kit.exists(key) => return None,
            AssetKey::Project(_) => Vec::new(),
            AssetKey::Kit(key) => self.kit.suggest(key),
        };
        suggestions.truncate(MAX_SUGGESTIONS);
        let message = format!("the icon \"{}\" does not exist", String::from(icon.clone()));
        Some((Problem::new(ErrorCode::UnknownIcon, message), suggestions))
    }
}

impl Operation {
    /// The icon this operation gives to an item.
    fn icon(&self) -> Option<&AssetKey> {
        match self {
            Self::AddComponent { icon, .. } | Self::AddGroup { icon, .. } => icon.as_ref(),
            Self::UpdateComponent { patch, .. } => patch.icon.as_ref()?.as_ref(),
            Self::UpdateGroup { patch, .. } => patch.icon.as_ref()?.as_ref(),
            _ => None,
        }
    }
}

/// An absent field does not change.
fn set<T>(field: &mut T, sent: Option<T>) {
    if let Some(value) = sent {
        *field = value;
    }
}

fn unknown(target: &Target, expected: &[ItemType]) -> Problem {
    let expected: Vec<_> = expected.iter().map(|item| item.name()).collect();
    Problem::new(
        ErrorCode::UnknownItem,
        format!(
            "this diagram has no {} with the id {}",
            expected.join(" or "),
            String::from(target.clone())
        ),
    )
}
