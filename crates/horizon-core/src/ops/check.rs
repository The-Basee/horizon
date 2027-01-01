use std::collections::{HashMap, hash_map::Entry};

use serde_json::Value;

use super::target::check_ref;
use super::{MAX_OPERATIONS, OpError, Operation, Target};
use crate::model::{ErrorCode, Field, Problem, check_size};

/// What a `ref` stands for.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(super) enum ItemType {
    Component,
    Group,
    Connection,
}

impl ItemType {
    pub(super) const fn name(self) -> &'static str {
        match self {
            Self::Component => "component",
            Self::Group => "group",
            Self::Connection => "connection",
        }
    }

    const fn with_article(self) -> &'static str {
        match self {
            Self::Component => "a component",
            Self::Group => "a group",
            Self::Connection => "a connection",
        }
    }
}

pub(super) const COMPONENT: &[ItemType] = &[ItemType::Component];
pub(super) const GROUP: &[ItemType] = &[ItemType::Group];
pub(super) const CONNECTION: &[ItemType] = &[ItemType::Connection];
pub(super) const ITEM: &[ItemType] = &[ItemType::Component, ItemType::Group];

/// Reads each operation of a batch alone, so that a wrong field or value is reported with its index, like any other
/// problem. Call [`check`] next.
///
/// # Errors
/// One `INVALID_VALUE` for each operation that does not have the right shape, or `TOO_LONG` over 500 operations.
pub fn parse(operations: Vec<Value>) -> Result<Vec<Operation>, Vec<OpError>> {
    check_length(operations.len())?;
    let mut errors = Vec::new();
    let mut parsed = Vec::with_capacity(operations.len());
    for (index, operation) in (0u32..).zip(operations) {
        match serde_json::from_value(operation) {
            Ok(operation) => parsed.push(operation),
            Err(error) => {
                let problem = Problem::new(ErrorCode::InvalidValue, error.to_string());
                errors.push(OpError::new(Some(index), problem));
            }
        }
    }
    if errors.is_empty() {
        Ok(parsed)
    } else {
        Err(errors)
    }
}

fn check_length(count: usize) -> Result<(), Vec<OpError>> {
    if count <= MAX_OPERATIONS {
        return Ok(());
    }
    let message = format!(
        "a batch has at most {MAX_OPERATIONS} operations, this one has {count}: send several batches"
    );
    Err(vec![OpError::new(
        None,
        Problem::new(ErrorCode::TooLong, message),
    )])
}

/// Cleans the texts of a batch, then checks its limits and every `ref`. This needs no diagram.
///
/// Ids, icons, loops of groups, and connections between a group and itself or its member are checked when the batch
/// is applied.
///
/// # Errors
/// All the problems, each with the index of its operation. More than 500 operations is one problem without an index.
pub fn check(mut operations: Vec<Operation>) -> Result<Vec<Operation>, Vec<OpError>> {
    check_length(operations.len())?;
    let mut errors = Vec::new();
    let mut refs: HashMap<String, Option<ItemType>> = HashMap::new();
    for (index, operation) in (0u32..).zip(&mut operations) {
        let mut problems = Vec::new();
        operation.clean_texts(&mut problems);
        for (target, expected) in operation.targets() {
            problems.extend(check_target(target, expected, &refs).err());
        }
        // a ref is kept even when its operation is refused, so that the ones that use it are not reported too
        if let Some((name, item)) = operation.creates() {
            problems.extend(check_ref(name).err());
            match refs.entry(name.to_owned()) {
                Entry::Vacant(free) => {
                    free.insert(Some(item));
                }
                Entry::Occupied(mut first) => {
                    first.insert(None);
                    problems.push(Problem::new(
                        ErrorCode::DuplicateRef,
                        format!("the ref \"{name}\" is already used in this batch"),
                    ));
                }
            }
        }
        errors.extend(
            problems
                .into_iter()
                .map(|problem| OpError::new(Some(index), problem)),
        );
    }
    if errors.is_empty() {
        Ok(operations)
    } else {
        Err(errors)
    }
}

fn check_target(
    target: &Target,
    expected: &[ItemType],
    refs: &HashMap<String, Option<ItemType>>,
) -> Result<(), Problem> {
    let Target::Ref(name) = target else {
        return Ok(());
    };
    match refs.get(name) {
        // created twice, which is already reported: it can be either item
        Some(None) => Ok(()),
        Some(Some(item)) if expected.contains(item) => Ok(()),
        Some(Some(item)) => {
            let expected: Vec<_> = expected.iter().map(|item| item.with_article()).collect();
            Err(Problem::new(
                ErrorCode::InvalidValue,
                format!(
                    "\"{name}\" is {}, not {}",
                    item.with_article(),
                    expected.join(" or ")
                ),
            ))
        }
        None => Err(Problem::new(
            ErrorCode::UnknownRef,
            format!("\"{name}\" is not an id, and no operation before this one has it as its ref"),
        )),
    }
}

impl Operation {
    /// The `ref` this operation gives to its new item.
    pub(super) fn creates(&self) -> Option<(&str, ItemType)> {
        let (name, item) = match self {
            Self::AddComponent { r#ref, .. } => (r#ref, ItemType::Component),
            Self::AddGroup { r#ref, .. } => (r#ref, ItemType::Group),
            Self::Connect { r#ref, .. } => (r#ref, ItemType::Connection),
            Self::UpdateComponent { .. }
            | Self::RemoveComponent { .. }
            | Self::UpdateGroup { .. }
            | Self::RemoveGroup { .. }
            | Self::MoveToGroup { .. }
            | Self::UpdateConnection { .. }
            | Self::Disconnect { .. }
            | Self::Pin { .. }
            | Self::Unpin { .. }
            | Self::SetDiagram { .. }
            | Self::Relayout {} => return None,
        };
        name.as_deref().map(|name| (name, item))
    }

    /// The items this operation points to, and what each one must be.
    pub(super) fn targets(&self) -> Vec<(&Target, &'static [ItemType])> {
        match self {
            Self::AddComponent { group, .. } | Self::AddGroup { group, .. } => {
                group.iter().map(|group| (group, GROUP)).collect()
            }
            Self::UpdateComponent { target, .. }
            | Self::RemoveComponent { target }
            | Self::Pin { target, .. }
            | Self::Unpin { target } => vec![(target, COMPONENT)],
            Self::UpdateGroup { target, .. } | Self::RemoveGroup { target, .. } => {
                vec![(target, GROUP)]
            }
            Self::MoveToGroup { target, group } => std::iter::once((target, ITEM))
                .chain(group.iter().map(|group| (group, GROUP)))
                .collect(),
            Self::Connect { from, to, .. } => vec![(from, ITEM), (to, ITEM)],
            Self::UpdateConnection { target, patch } => std::iter::once((target, CONNECTION))
                .chain(patch.from.iter().chain(&patch.to).map(|end| (end, ITEM)))
                .collect(),
            Self::Disconnect { target } => vec![(target, CONNECTION)],
            Self::SetDiagram { .. } | Self::Relayout {} => Vec::new(),
        }
    }

    fn clean_texts(&mut self, problems: &mut Vec<Problem>) {
        match self {
            Self::AddComponent {
                name,
                subtitle,
                note,
                size,
                ..
            } => {
                Field::Name.clean_in(name, problems);
                Field::Subtitle.clean_in_option(subtitle, problems);
                Field::Note.clean_in_option(note, problems);
                check_size(*size, problems);
            }
            Self::UpdateComponent { patch, .. } => {
                if let Some(name) = &mut patch.name {
                    Field::Name.clean_in(name, problems);
                }
                if let Some(subtitle) = &mut patch.subtitle {
                    Field::Subtitle.clean_in_option(subtitle, problems);
                }
                if let Some(note) = &mut patch.note {
                    Field::Note.clean_in_option(note, problems);
                }
                check_size(patch.size.flatten(), problems);
            }
            Self::AddGroup { name, .. } => Field::Name.clean_in(name, problems),
            Self::UpdateGroup { patch, .. } => {
                if let Some(name) = &mut patch.name {
                    Field::Name.clean_in(name, problems);
                }
            }
            Self::Connect { label, .. } => Field::Label.clean_in_option(label, problems),
            Self::UpdateConnection { patch, .. } => {
                if let Some(label) = &mut patch.label {
                    Field::Label.clean_in_option(label, problems);
                }
            }
            Self::SetDiagram {
                title, subtitle, ..
            } => {
                if let Some(title) = title {
                    Field::Title.clean_in(title, problems);
                }
                if let Some(subtitle) = subtitle {
                    Field::Subtitle.clean_in_option(subtitle, problems);
                }
            }
            Self::RemoveComponent { .. }
            | Self::RemoveGroup { .. }
            | Self::MoveToGroup { .. }
            | Self::Disconnect { .. }
            | Self::Pin { .. }
            | Self::Unpin { .. }
            | Self::Relayout {} => {}
        }
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    fn batch(value: Value) -> Vec<Operation> {
        serde_json::from_value(value).unwrap()
    }

    fn errors(value: Value) -> Vec<(Option<u32>, ErrorCode)> {
        check(batch(value))
            .unwrap_err()
            .into_iter()
            .map(|error| (error.index, error.code))
            .collect()
    }

    #[test]
    fn a_ref_is_created_before_it_is_used() {
        let found = errors(json!([
            { "op": "connect", "from": "api", "to": "api" },
            { "op": "add_component", "ref": "api", "name": "API" },
            { "op": "add_group", "ref": "srv", "name": "Server", "group": "srv" },
            { "op": "remove_component", "target": "REST API" }
        ]));

        assert_eq!(
            found,
            [
                (Some(0), ErrorCode::UnknownRef),
                (Some(0), ErrorCode::UnknownRef),
                (Some(2), ErrorCode::UnknownRef),
                (Some(3), ErrorCode::UnknownRef),
            ]
        );
    }

    #[test]
    fn a_ref_names_one_item() {
        let found = errors(json!([
            { "op": "add_component", "ref": "api", "name": "API" },
            { "op": "add_group", "ref": "api", "name": "Server" },
            { "op": "add_component", "name": "Worker", "group": "api" }
        ]));

        assert_eq!(found, [(Some(1), ErrorCode::DuplicateRef)]);
    }

    #[test]
    fn a_ref_points_to_the_right_type() {
        let found = errors(json!([
            { "op": "add_component", "ref": "api", "name": "API" },
            { "op": "add_group", "ref": "srv", "name": "Server" },
            { "op": "connect", "ref": "link", "from": "api", "to": "srv" },
            { "op": "move_to_group", "target": "srv", "group": "api" },
            { "op": "connect", "from": "link", "to": "api" },
            { "op": "pin", "target": "srv", "position": { "x": 0, "y": 0 } },
            { "op": "update_connection", "target": "link", "patch": { "from": "srv", "to": "link" } },
            { "op": "disconnect", "target": "link" }
        ]));

        assert_eq!(
            found,
            [3, 4, 5, 6].map(|index| (Some(index), ErrorCode::InvalidValue))
        );
    }

    #[test]
    fn a_refused_operation_does_not_flood_the_ones_that_use_it() {
        let found = errors(json!([
            { "op": "add_component", "ref": "api", "name": " " },
            { "op": "connect", "from": "api", "to": "api", "label": "x".repeat(61) }
        ]));

        assert_eq!(
            found,
            [
                (Some(0), ErrorCode::InvalidValue),
                (Some(1), ErrorCode::TooLong)
            ]
        );
    }

    #[test]
    fn every_text_is_checked() {
        let id = "01931b9e-7c1a-7000-8000-000000000001";
        let long = "x".repeat(501);
        let found = errors(json!([
            { "op": "add_component", "name": long, "subtitle": long, "note": long },
            { "op": "update_component", "target": id, "patch": { "name": long, "subtitle": long, "note": long } },
            { "op": "add_group", "name": long },
            { "op": "update_group", "target": id, "patch": { "name": long } },
            { "op": "connect", "from": id, "to": id, "label": long },
            { "op": "update_connection", "target": id, "patch": { "label": long } },
            { "op": "set_diagram", "title": long, "subtitle": long }
        ]));

        let expected = [0, 0, 0, 1, 1, 1, 2, 3, 4, 5, 6, 6];
        assert_eq!(
            found,
            expected.map(|index| (Some(index), ErrorCode::TooLong))
        );
    }

    #[test]
    fn texts_are_cleaned() {
        let id = "01931b9e-7c1a-7000-8000-000000000001";
        let cleaned = check(batch(json!([
            { "op": "add_component", "name": " REST\nAPI ", "subtitle": " " },
            { "op": "update_component", "target": id, "patch": { "subtitle": "" } }
        ])))
        .unwrap();

        assert_eq!(
            serde_json::to_value(cleaned).unwrap(),
            json!([
                { "op": "add_component", "name": "REST API" },
                { "op": "update_component", "target": id, "patch": { "subtitle": null } }
            ])
        );
    }

    #[test]
    fn a_batch_has_at_most_500_operations() {
        let of = |count| vec![json!({ "op": "relayout" }); count];

        assert!(check(parse(of(500)).unwrap()).is_ok());
        for refused in [
            parse(of(501)).unwrap_err(),
            check(batch(of(501).into())).unwrap_err(),
        ] {
            assert_eq!(
                (refused[0].index, refused[0].code),
                (None, ErrorCode::TooLong)
            );
        }
    }

    #[test]
    fn a_wrong_shape_is_reported_with_its_index() {
        let mut operations = vec![json!({ "op": "add_component", "name": "API" }); 10];
        operations[6] = json!({ "op": "connect", "from": "a", "to": "b", "kind": "sync" });
        operations[8] = json!({ "op": "add_component", "name": "API", "x": 10 });

        let errors = parse(operations).unwrap_err();

        let found: Vec<_> = errors
            .iter()
            .map(|error| (error.index, error.code))
            .collect();
        assert_eq!(
            found,
            [6, 8].map(|index| (Some(index), ErrorCode::InvalidValue))
        );
        assert!(
            errors[0].message.contains("unknown variant `sync`"),
            "{}",
            errors[0]
        );
        assert!(
            errors[1].message.contains("unknown field `x`"),
            "{}",
            errors[1]
        );
    }
}
