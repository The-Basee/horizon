use std::{
    collections::{HashMap, HashSet},
    ops::Range,
};

use super::{Diagram, ErrorCode, Field, ItemId, MAX_COMPONENTS, Problem};

/// The sides that the picture of a component can have.
const SIZES: std::ops::RangeInclusive<u16> = 24..=512;

pub(crate) fn check_size(size: Option<u16>, problems: &mut Vec<Problem>) {
    if size.is_some_and(|size| !SIZES.contains(&size)) {
        problems.push(Problem::new(
            ErrorCode::InvalidValue,
            format!("a size is from {} to {} pixels", SIZES.start(), SIZES.end()),
        ));
    }
}

impl Diagram {
    /// Cleans the texts, then checks every rule a diagram must respect. Icons are not checked: that needs the kit.
    ///
    /// # Errors
    /// All the broken rules, not only the first.
    pub fn check(mut self) -> Result<Self, Vec<Problem>> {
        let mut problems = Vec::new();
        self.clean_texts(&mut problems);
        if self.components.len() > MAX_COMPONENTS {
            problems.push(Problem::new(
                ErrorCode::TooLong,
                format!(
                    "a diagram has at most {MAX_COMPONENTS} components, this one has {}",
                    self.components.len()
                ),
            ));
        }
        self.check_ids(&mut problems);
        self.check_links(&mut problems);
        if problems.is_empty() {
            Ok(self)
        } else {
            Err(problems)
        }
    }

    fn clean_texts(&mut self, problems: &mut Vec<Problem>) {
        Field::Title.clean_in(&mut self.title, problems);
        Field::Subtitle.clean_in_option(&mut self.subtitle, problems);
        for group in &mut self.groups {
            located(group.id, problems, |problems| {
                Field::Name.clean_in(&mut group.name, problems)
            });
        }
        for component in &mut self.components {
            located(component.id, problems, |problems| {
                Field::Name.clean_in(&mut component.name, problems);
                Field::Subtitle.clean_in_option(&mut component.subtitle, problems);
                Field::Note.clean_in_option(&mut component.note, problems);
                check_size(component.size, problems);
            });
        }
        for connection in &mut self.connections {
            located(connection.id, problems, |problems| {
                Field::Label.clean_in_option(&mut connection.label, problems);
            });
        }
    }

    fn check_ids(&self, problems: &mut Vec<Problem>) {
        let mut seen = HashSet::new();
        let groups = self.groups.iter().map(|group| group.id);
        let components = self.components.iter().map(|component| component.id);
        let connections = self.connections.iter().map(|connection| connection.id);
        for id in groups.chain(components).chain(connections) {
            if !seen.insert(id) {
                problems.push(Problem::new(
                    ErrorCode::InvalidValue,
                    format!("two items have the id {id}"),
                ));
            }
        }
    }

    fn check_links(&self, problems: &mut Vec<Problem>) {
        let parents: HashMap<ItemId, Option<ItemId>> = self
            .groups
            .iter()
            .map(|group| (group.id, group.parent_id))
            .collect();
        // the group each item is in, for the groups and the components together
        let holders: HashMap<ItemId, Option<ItemId>> = self
            .components
            .iter()
            .map(|component| (component.id, component.group_id))
            .chain(parents.iter().map(|(id, parent)| (*id, *parent)))
            .collect();

        for holder in self
            .groups
            .iter()
            .filter_map(|group| group.parent_id)
            .chain(
                self.components
                    .iter()
                    .filter_map(|component| component.group_id),
            )
        {
            if !parents.contains_key(&holder) {
                problems.push(Problem::new(
                    ErrorCode::UnknownItem,
                    format!("no group has the id {holder}"),
                ));
            }
        }

        for id in self.groups_in_a_cycle(&parents) {
            problems.push(Problem::new(
                ErrorCode::GroupCycle,
                format!("the group {id} is inside itself"),
            ));
        }

        let spans = spans(&parents);
        let is_inside = |item: ItemId, outer: ItemId| {
            let holder = holders.get(&item).copied().flatten();
            match (holder.and_then(|id| spans.get(&id)), spans.get(&outer)) {
                (Some(holder), Some(outer)) => outer.contains(&holder.start),
                _ => false,
            }
        };
        for connection in &self.connections {
            let (from, to) = (connection.source, connection.target);
            for end in [from, to] {
                if !holders.contains_key(&end) {
                    problems.push(Problem::new(
                        ErrorCode::UnknownItem,
                        format!("no component or group has the id {end}"),
                    ));
                }
            }
            if is_inside(from, to) || is_inside(to, from) {
                problems.push(Problem::new(
                    ErrorCode::InvalidValue,
                    format!(
                        "the connection {} joins a group and its own member",
                        connection.id
                    ),
                ));
            }
            if from == to && parents.contains_key(&from) {
                problems.push(Problem::new(
                    ErrorCode::InvalidValue,
                    format!("the connection {} joins a group and itself", connection.id),
                ));
            }
        }
    }

    /// One group for each loop. Each group is visited once.
    fn groups_in_a_cycle(&self, parents: &HashMap<ItemId, Option<ItemId>>) -> Vec<ItemId> {
        let mut visited = HashSet::new();
        let mut cycles = Vec::new();
        for group in &self.groups {
            let mut path = HashSet::new();
            let mut next = Some(group.id);
            while let Some(id) = next {
                if path.contains(&id) {
                    cycles.push(id);
                    break;
                }
                if !visited.insert(id) {
                    break;
                }
                path.insert(id);
                next = parents.get(&id).copied().flatten();
            }
        }
        cycles
    }
}

/// Adds the id of the item to the problems that `clean` finds.
fn located(id: ItemId, problems: &mut Vec<Problem>, clean: impl FnOnce(&mut Vec<Problem>)) {
    let start = problems.len();
    clean(problems);
    for problem in &mut problems[start..] {
        problem.message = format!("{} (item {id})", problem.message);
    }
}

/// The place of each group in a walk of the whole tree: the span of a group holds the spans of the groups inside it.
///
/// So "is it inside?" costs the same at any depth, and a file with thousands of nested groups is read quickly.
/// A group in a loop, or in a group that does not exist, is never reached and has no span.
fn spans(parents: &HashMap<ItemId, Option<ItemId>>) -> HashMap<ItemId, Range<usize>> {
    enum Step {
        Enter(ItemId),
        Leave(ItemId, usize),
    }

    let mut children: HashMap<Option<ItemId>, Vec<ItemId>> = HashMap::new();
    for (id, parent) in parents {
        children.entry(*parent).or_default().push(*id);
    }
    let mut below = |id| {
        children
            .remove(&id)
            .unwrap_or_default()
            .into_iter()
            .map(Step::Enter)
    };

    let mut spans = HashMap::new();
    let mut entered = 0;
    let mut steps: Vec<Step> = below(None).collect();
    while let Some(step) = steps.pop() {
        match step {
            Step::Enter(id) => {
                steps.push(Step::Leave(id, entered));
                steps.extend(below(Some(id)));
                entered += 1;
            }
            Step::Leave(id, start) => {
                spans.insert(id, start..entered);
            }
        }
    }
    spans
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::{Component, Connection, Group};
    use uuid::Uuid;

    fn id(number: u128) -> ItemId {
        Uuid::from_u128(number).into()
    }

    fn group(number: u128, parent: Option<u128>) -> Group {
        Group {
            id: id(number),
            name: format!("group {number}"),
            parent_id: parent.map(id),
            asset: None,
            color: Default::default(),
            border: Default::default(),
            direction: None,
        }
    }

    fn component(number: u128, group: Option<u128>) -> Component {
        Component {
            id: id(number),
            name: format!("component {number}"),
            subtitle: None,
            asset: None,
            group_id: group.map(id),
            form: Default::default(),
            size: None,
            note: None,
            pin: None,
        }
    }

    fn connection(number: u128, from: u128, to: u128) -> Connection {
        Connection {
            id: id(number),
            source: id(from),
            target: id(to),
            kind: Default::default(),
            label: None,
        }
    }

    fn codes(diagram: Diagram) -> Vec<ErrorCode> {
        diagram
            .check()
            .err()
            .unwrap_or_default()
            .into_iter()
            .map(|problem| problem.code)
            .collect()
    }

    /// Group 1 holds group 2 and component 11. Group 2 holds component 12. Component 13 is outside.
    fn nested(connections: Vec<Connection>) -> Diagram {
        Diagram {
            groups: vec![group(1, None), group(2, Some(1))],
            components: vec![
                component(11, Some(1)),
                component(12, Some(2)),
                component(13, None),
            ],
            connections,
            ..Diagram::default()
        }
    }

    #[test]
    fn a_connection_can_join_a_group_or_one_component_twice() {
        let diagram = nested(vec![
            connection(21, 13, 1),
            connection(22, 2, 11),
            connection(23, 13, 13),
            connection(24, 13, 1),
            connection(25, 11, 12),
        ]);

        assert_eq!(codes(diagram), []);
    }

    #[test]
    fn a_group_is_never_connected_to_its_member_or_itself() {
        for (from, to) in [(1, 11), (11, 1), (1, 12), (12, 1), (1, 2), (2, 2)] {
            let diagram = nested(vec![connection(21, from, to)]);

            assert_eq!(codes(diagram), [ErrorCode::InvalidValue], "{from} to {to}");
        }
    }

    #[test]
    fn two_groups_side_by_side_can_be_connected() {
        let diagram = Diagram {
            groups: (1..=5)
                .map(|number| group(number, (number > 3).then(|| number - 3)))
                .collect(),
            connections: vec![
                connection(21, 1, 2),
                connection(22, 4, 5),
                connection(23, 4, 2),
                connection(24, 3, 5),
            ],
            ..Diagram::default()
        };

        assert_eq!(codes(diagram), []);
    }

    #[test]
    fn group_cycles_are_found() {
        let diagram = Diagram {
            groups: vec![
                group(1, Some(1)),
                group(2, Some(3)),
                group(3, Some(4)),
                group(4, Some(2)),
                group(5, Some(4)),
                group(6, None),
            ],
            components: vec![component(11, Some(2))],
            connections: vec![connection(21, 11, 6)],
            ..Diagram::default()
        };

        assert_eq!(
            codes(diagram),
            [ErrorCode::GroupCycle, ErrorCode::GroupCycle]
        );
    }

    #[test]
    fn a_component_in_a_loop_ends_the_check() {
        // 11 holds itself; then group 1 and component 12 hold each other
        let itself = Diagram {
            components: vec![component(11, Some(11)), component(13, None)],
            connections: vec![connection(21, 11, 13)],
            ..Diagram::default()
        };
        let each_other = Diagram {
            groups: vec![group(1, Some(12))],
            components: vec![component(12, Some(1)), component(13, None)],
            connections: vec![connection(21, 12, 13)],
            ..Diagram::default()
        };

        assert_eq!(codes(itself), [ErrorCode::UnknownItem]);
        assert_eq!(codes(each_other), [ErrorCode::UnknownItem]);
    }

    #[test]
    fn every_problem_is_returned() {
        let mut diagram = nested(vec![connection(21, 13, 99)]);
        diagram.title = "x".repeat(81);
        diagram.components.push(component(13, Some(11)));
        diagram.components[0].name = " ".to_owned();

        assert_eq!(
            codes(diagram),
            [
                ErrorCode::TooLong,
                ErrorCode::InvalidValue,
                ErrorCode::InvalidValue,
                ErrorCode::UnknownItem,
                ErrorCode::UnknownItem,
            ]
        );
    }

    #[test]
    fn a_diagram_has_at_most_500_components() {
        let with = |count: u128| Diagram {
            components: (0..count).map(|number| component(number, None)).collect(),
            ..Diagram::default()
        };

        assert_eq!(codes(with(500)), []);
        assert_eq!(codes(with(501)), [ErrorCode::TooLong]);
    }

    #[test]
    fn texts_are_cleaned() {
        let mut diagram = nested(vec![connection(21, 13, 1)]);
        diagram.components[0].name = "  REST\nAPI ".to_owned();
        diagram.components[0].subtitle = Some("  ".to_owned());

        let diagram = diagram.check().unwrap();

        assert_eq!(diagram.components[0].name, "REST API");
        assert_eq!(diagram.components[0].subtitle, None);
    }
}
