use std::collections::{HashMap, HashSet};
use std::fmt::Write;

use serde::Serialize;
use serde_json::Value;

use super::short::ShortIds;
use crate::kit::KitHit;
use crate::model::{Diagram, ItemId};
use crate::projects::ProjectSummary;

/// More problems of one kind than this are counted, not named.
const MAX_WARNINGS: usize = 10;

/// In quotes, with the quotes inside escaped: a name can never look like another part of the line.
pub(super) fn quoted(text: &str) -> String {
    Value::from(text).to_string()
}

/// The word that JSON uses for this value, which is the one the operations take.
pub(super) fn word(value: &impl Serialize) -> String {
    match serde_json::to_value(value) {
        Ok(Value::String(word)) => word,
        Ok(other) => other.to_string(),
        Err(_) => String::new(),
    }
}

pub(super) fn projects(projects: &[ProjectSummary], now: i64) -> String {
    let lines: Vec<String> = projects
        .iter()
        .map(|project| {
            let folder = project.folder.as_deref();
            format!(
                "{} {} components={} changed={}{}",
                project.id,
                quoted(&project.name),
                project.components,
                age(now - project.updated_at),
                folder.map_or_else(String::new, |folder| format!(" folder={}", quoted(folder))),
            )
        })
        .collect();
    lines.join("\n")
}

/// `5min_ago`, from milliseconds. An agent has no clock, so a date would tell it less.
fn age(time: i64) -> String {
    let minutes = time / 60_000;
    match minutes {
        ..1 => "now".to_owned(),
        1..60 => format!("{minutes}min_ago"),
        60..1440 => format!("{}h_ago", minutes / 60),
        _ => format!("{}d_ago", minutes / 1440),
    }
}

pub(super) fn hits(text: &str, hits: &[KitHit]) -> String {
    let found: Vec<String> = hits
        .iter()
        .map(|hit| format!("{} {}", word(&hit.key), quoted(&hit.name)))
        .collect();
    let found = if found.is_empty() {
        "nothing found, use null".to_owned()
    } else {
        found.join(", ")
    };
    format!("{}: {found}", quoted(text))
}

/// One line for each item, with the words of the operations. What has its default value is left out.
pub(super) fn diagram(project: &ProjectSummary, diagram: &Diagram, revision: u32) -> String {
    let ids = ShortIds::of(diagram);
    let mut text = format!(
        "project {} {}\ndiagram rev {revision} {}",
        project.id,
        quoted(&project.name),
        word(&diagram.direction)
    );
    let title = Some(&diagram.title).filter(|title| !title.is_empty());
    field(&mut text, "title", title.map(|title| quoted(title)));
    field(
        &mut text,
        "subtitle",
        diagram.subtitle.as_deref().map(quoted),
    );
    if diagram.show_legend {
        text.push_str(" show_legend");
    }
    if diagram.components.is_empty() && diagram.groups.is_empty() {
        text.push_str("\nThe diagram is empty.");
        return text;
    }

    if !diagram.groups.is_empty() {
        text.push_str("\ngroups");
    }
    for group in &diagram.groups {
        let _ = write!(text, "\n  {} {}", ids.write(group.id), quoted(&group.name));
        field(&mut text, "icon", group.asset.as_ref().map(word));
        field(&mut text, "group", group.parent_id.map(|id| ids.write(id)));
        field(&mut text, "color", unless_default(&group.color));
        field(&mut text, "border", unless_default(&group.border));
        field(&mut text, "direction", group.direction.as_ref().map(word));
    }
    if !diagram.components.is_empty() {
        text.push_str("\ncomponents");
    }
    for item in &diagram.components {
        let _ = write!(text, "\n  {} {}", ids.write(item.id), quoted(&item.name));
        field(&mut text, "subtitle", item.subtitle.as_deref().map(quoted));
        field(&mut text, "icon", item.asset.as_ref().map(word));
        field(&mut text, "group", item.group_id.map(|id| ids.write(id)));
        field(&mut text, "form", unless_default(&item.form));
        field(&mut text, "note", item.note.as_deref().map(quoted));
        if item.pin.is_some() {
            text.push_str(" pinned");
        }
    }
    if !diagram.connections.is_empty() {
        text.push_str("\nconnections");
    }
    for connection in &diagram.connections {
        let _ = write!(
            text,
            "\n  {} {} > {} {}",
            ids.write(connection.id),
            ids.write(connection.source),
            ids.write(connection.target),
            word(&connection.kind)
        );
        if let Some(label) = &connection.label {
            let _ = write!(text, " {}", quoted(label));
        }
    }
    text
}

fn field(text: &mut String, name: &str, value: Option<String>) {
    if let Some(value) = value {
        // writing in a String never fails
        let _ = write!(text, " {name}={value}");
    }
}

fn unless_default<T: Default + PartialEq + Serialize>(value: &T) -> Option<String> {
    (*value != T::default()).then(|| word(value))
}

/// What is allowed but probably forgotten: a component that nothing joins, not even through a group that holds it.
pub(super) fn warnings(diagram: &Diagram) -> Vec<String> {
    let ends: HashSet<ItemId> = diagram
        .connections
        .iter()
        .flat_map(|connection| [connection.source, connection.target])
        .collect();
    let holders: HashMap<ItemId, ItemId> = diagram
        .groups
        .iter()
        .filter_map(|group| Some((group.id, group.parent_id?)))
        .collect();
    let alone = diagram
        .components
        .iter()
        .filter(|item| {
            let groups = std::iter::successors(item.group_id, |id| holders.get(id).copied());
            !std::iter::once(item.id)
                .chain(groups)
                .any(|id| ends.contains(&id))
        })
        .map(|item| format!("{} has no connection", quoted(&item.name)));
    limited(alone, "components have no connection")
}

/// The groups that hold nothing.
pub(super) fn empty_groups(diagram: &Diagram) -> Vec<String> {
    let inside = diagram.components.iter().map(|item| item.group_id);
    let used: HashSet<ItemId> = inside
        .chain(diagram.groups.iter().map(|group| group.parent_id))
        .flatten()
        .collect();
    let empty = (diagram.groups.iter())
        .filter(|group| !used.contains(&group.id))
        .map(|group| format!("Group {} is empty", quoted(&group.name)));
    limited(empty, "groups are empty")
}

/// The first ones, then how many more there are: `3 more groups are empty`.
pub(super) fn limited(all: impl Iterator<Item = String>, what: &str) -> Vec<String> {
    let mut lines: Vec<String> = all.collect();
    if lines.len() > MAX_WARNINGS {
        let more = lines.len() - MAX_WARNINGS;
        lines.truncate(MAX_WARNINGS);
        lines.push(format!("{more} more {what}"));
    }
    lines
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_age_is_short() {
        let minute = 60_000;
        let cases = [
            (-5, "now"),
            (minute - 1, "now"),
            (minute, "1min_ago"),
            (60 * minute, "1h_ago"),
            (24 * 60 * minute, "1d_ago"),
        ];
        for (time, expected) in cases {
            assert_eq!(age(time), expected);
        }
    }

    #[test]
    fn a_name_cannot_leave_its_quotes() {
        assert_eq!(quoted(r#"A" pinned"#), r#""A\" pinned""#);
    }
}
