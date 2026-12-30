use serde_json::Value;

use crate::model::ErrorCode;
use crate::ops::OpError;

/// More problems than this are counted, not written.
const MAX_PROBLEMS: usize = 10;

/// Fields an agent may try, to place something itself.
const PLACES: [&str; 16] = [
    "x",
    "y",
    "w",
    "h",
    "position",
    "pos",
    "coordinates",
    "coords",
    "left",
    "top",
    "pin",
    "width",
    "height",
    "size",
    "path",
    "points",
];

/// The operations of the person. Their fields are not explained, or the agent would send a position.
const NOT_OFFERED: [&str; 3] = ["pin", "unpin", "relayout"];

/// A refused batch in words: what is wrong, where, and what to do.
pub(super) fn refusal(problems: &[OpError], operations: &[Value]) -> String {
    let mut lines: Vec<String> = problems
        .iter()
        .take(MAX_PROBLEMS)
        .map(|problem| line(problem, operations))
        .collect();
    if problems.len() > MAX_PROBLEMS {
        lines.push(format!(
            "And {} more problems.",
            problems.len() - MAX_PROBLEMS
        ));
    }
    lines.push("Nothing was changed. Send the whole batch again, corrected.".to_owned());
    lines.join("\n")
}

fn line(problem: &OpError, operations: &[Value]) -> String {
    let operation = problem
        .index
        .and_then(|index| Some((index, operations.get(index as usize)?)));
    let place = operation.map_or_else(String::new, |(index, operation)| {
        format!("operations[{index}]{}: ", title(operation))
    });
    let op = operation.and_then(|(_, operation)| operation["op"].as_str());
    if op.is_some_and(|op| NOT_OFFERED.contains(&op)) {
        return format!("{place}positions are chosen by Horizon. Leave this operation out.");
    }
    if op.is_some_and(|op| {
        problem
            .message
            .starts_with(&format!("unknown variant `{op}`"))
    }) {
        return format!("{place}there is no such operation. Use one that edit_diagram lists.");
    }
    let advice = operation
        .filter(|(_, operation)| places_something(operation))
        .map(|_| "Positions and sizes are chosen by Horizon: leave them out.".to_owned())
        .or_else(|| advice(problem));
    let end = advice.map_or_else(String::new, |advice| format!(" {advice}"));
    format!("{place}{}.{end}", problem.message)
}

/// ` (add_component "Postgres")`, so that the agent finds its operation without counting.
fn title(operation: &Value) -> String {
    let start = |field: &str| -> Option<String> {
        // a wrong one can be of any length
        Some(operation[field].as_str()?.chars().take(80).collect())
    };
    match (start("op"), start("name")) {
        (Some(op), Some(name)) => format!(" ({op} {})", Value::from(name)),
        (Some(op), None) => format!(" ({op})"),
        (None, _) => String::new(),
    }
}

fn places_something(operation: &Value) -> bool {
    PLACES
        .iter()
        .any(|field| operation.get(field).is_some() || operation["patch"].get(field).is_some())
}

fn advice(problem: &OpError) -> Option<String> {
    match problem.code {
        ErrorCode::UnknownIcon if problem.suggestions.is_empty() => Some(
            "Find one with search_kit, or send \"icon\": null for a generic look.".to_owned(),
        ),
        ErrorCode::UnknownIcon => Some(format!(
            "Closest icons: {}. Use one of these, or \"icon\": null for a generic look.",
            problem.suggestions.join(", ")
        )),
        ErrorCode::UnknownItem | ErrorCode::UnknownRef => Some(
            "Use the ref of an earlier operation of this batch, or an id that get_diagram shows now for an item of the right type."
                .to_owned(),
        ),
        ErrorCode::DuplicateRef
        | ErrorCode::GroupCycle
        | ErrorCode::InvalidValue
        | ErrorCode::TooLong
        | ErrorCode::RevisionChanged => None,
    }
}
