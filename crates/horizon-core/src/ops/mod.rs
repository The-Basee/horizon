//! The operations: the only way to change a diagram, for the person and the agents. Explained in `docs/contract.md`.

mod apply;
#[cfg(test)]
mod apply_tests;
mod changes;
mod check;
mod history;
mod inverse;
mod old_groups;
mod target;

use schemars::JsonSchema;
use serde::{Deserialize, Deserializer, Serialize};
use specta::Type;

use crate::model::{
    AssetKey, Border, Color, Direction, ErrorCode, Form, Kind, Point, Problem, object,
};

pub use apply::IconLookup;
pub(crate) use apply::MAX_SUGGESTIONS;
pub use changes::{Change, recent_changes};
pub use check::{check, parse};
pub use history::{
    Actor, ApplyError, BatchRequest, BatchResult, DiagramView, HistoryStep, MAX_GEOMETRY_BYTES,
    SavedLayout, apply_batch, read_diagram, redo, save_layout, undo,
};
pub(crate) use history::{replace_diagram, tidy, touch};
pub(crate) use inverse::Patch;
pub use old_groups::{Placed, replace_groups};
pub use target::Target;

/// The most operations one batch can hold.
pub const MAX_OPERATIONS: usize = 500;

/// One change. A batch is a list of them, applied completely or not at all.
///
/// A `ref` names the new item for the operations that follow in the same batch. It is never saved.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type, JsonSchema)]
#[serde(tag = "op", rename_all = "snake_case", deny_unknown_fields)]
pub enum Operation {
    AddComponent {
        #[serde(default, skip_serializing_if = "Option::is_none")]
        r#ref: Option<String>,
        name: String,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        subtitle: Option<String>,
        /// Absent: the generic look.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        icon: Option<AssetKey>,
        /// Absent: the top level. Not told to agents, which make no groups.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        #[schemars(skip)]
        group: Option<Target>,
        /// Not used any more.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        #[schemars(skip)]
        form: Option<Form>,
        /// The side of its picture, from 24 to 512 pixels. Absent: 112.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        size: Option<u16>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        note: Option<String>,
    },
    UpdateComponent {
        target: Target,
        #[serde(deserialize_with = "object")]
        #[specta(type = ComponentPatch)]
        patch: ComponentPatch,
    },
    /// Its connections go with it.
    RemoveComponent {
        target: Target,
    },
    /// Groups are from older diagrams, and the board turns them into rectangles. Not offered to agents.
    #[schemars(skip)]
    AddGroup {
        #[serde(default, skip_serializing_if = "Option::is_none")]
        r#ref: Option<String>,
        name: String,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        icon: Option<AssetKey>,
        /// The group that holds the new one. Absent: the top level.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        group: Option<Target>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        color: Option<Color>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        border: Option<Border>,
        /// Absent: the direction of the diagram.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        direction: Option<Direction>,
    },
    #[schemars(skip)]
    UpdateGroup {
        target: Target,
        #[serde(deserialize_with = "object")]
        #[specta(type = GroupPatch)]
        patch: GroupPatch,
    },
    #[schemars(skip)]
    RemoveGroup {
        target: Target,
        /// Absent: `keep_members`.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        content: Option<GroupContent>,
    },
    #[schemars(skip)]
    MoveToGroup {
        /// A component or a group.
        target: Target,
        /// `null`: the top level. Always written, so that a forgotten group is an error.
        #[serde(deserialize_with = "Option::deserialize")]
        #[specta(type = Option<Target>)]
        group: Option<Target>,
    },
    Connect {
        #[serde(default, skip_serializing_if = "Option::is_none")]
        r#ref: Option<String>,
        from: Target,
        to: Target,
        /// Absent: `request`.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        kind: Option<Kind>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        label: Option<String>,
    },
    UpdateConnection {
        target: Target,
        #[serde(deserialize_with = "object")]
        #[specta(type = ConnectionPatch)]
        patch: ConnectionPatch,
    },
    Disconnect {
        target: Target,
    },
    /// Keeps a component where the person put it. Not offered to agents.
    #[schemars(skip)]
    Pin {
        target: Target,
        position: Point,
    },
    /// Gives the component back to the layout. Not offered to agents.
    #[schemars(skip)]
    Unpin {
        target: Target,
    },
    /// Changes the diagram itself. An absent field does not change.
    SetDiagram {
        #[serde(
            default,
            deserialize_with = "sent",
            skip_serializing_if = "Option::is_none"
        )]
        #[specta(optional, type = String)]
        #[schemars(with = "String")]
        title: Option<String>,
        /// `null` removes it.
        #[serde(
            default,
            deserialize_with = "sent",
            skip_serializing_if = "Option::is_none"
        )]
        #[specta(optional, type = Option<String>)]
        subtitle: Option<Option<String>>,
        #[serde(
            default,
            deserialize_with = "sent",
            skip_serializing_if = "Option::is_none"
        )]
        #[specta(optional, type = Direction)]
        #[schemars(with = "Direction")]
        direction: Option<Direction>,
        #[serde(
            default,
            deserialize_with = "sent",
            skip_serializing_if = "Option::is_none"
        )]
        #[specta(optional, type = bool)]
        #[schemars(with = "bool")]
        show_legend: Option<bool>,
    },
    /// Places everything again and not close to the last layout. A step that undo can go back over. Not offered to
    /// agents.
    // with braces, because serde accepts unknown keys on a variant without them
    #[schemars(skip)]
    Relayout {},
}

/// What becomes of the members of a removed group.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize, Type, JsonSchema)]
#[serde(rename_all = "snake_case")]
pub enum GroupContent {
    /// They go up one level.
    #[default]
    KeepMembers,
    /// They are removed too.
    WithContent,
}

/// The changes of a component. An absent field does not change, `null` removes the value.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize, Type, JsonSchema)]
#[serde(default, deny_unknown_fields)]
pub struct ComponentPatch {
    #[serde(deserialize_with = "sent", skip_serializing_if = "Option::is_none")]
    #[specta(optional, type = String)]
    #[schemars(with = "String")]
    pub name: Option<String>,
    #[serde(deserialize_with = "sent", skip_serializing_if = "Option::is_none")]
    #[specta(optional, type = Option<String>)]
    pub subtitle: Option<Option<String>>,
    #[serde(deserialize_with = "sent", skip_serializing_if = "Option::is_none")]
    #[specta(optional, type = Option<AssetKey>)]
    pub icon: Option<Option<AssetKey>>,
    #[serde(deserialize_with = "sent", skip_serializing_if = "Option::is_none")]
    #[specta(optional, type = Form)]
    #[schemars(skip)]
    pub form: Option<Form>,
    /// `null`: 112 pixels.
    #[serde(deserialize_with = "sent", skip_serializing_if = "Option::is_none")]
    #[specta(optional, type = Option<u16>)]
    pub size: Option<Option<u16>>,
    #[serde(deserialize_with = "sent", skip_serializing_if = "Option::is_none")]
    #[specta(optional, type = Option<String>)]
    pub note: Option<Option<String>>,
}

/// The changes of a group. An absent field does not change, `null` removes the value.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize, Type, JsonSchema)]
#[serde(default, deny_unknown_fields)]
pub struct GroupPatch {
    #[serde(deserialize_with = "sent", skip_serializing_if = "Option::is_none")]
    #[specta(optional, type = String)]
    #[schemars(with = "String")]
    pub name: Option<String>,
    #[serde(deserialize_with = "sent", skip_serializing_if = "Option::is_none")]
    #[specta(optional, type = Option<AssetKey>)]
    pub icon: Option<Option<AssetKey>>,
    #[serde(deserialize_with = "sent", skip_serializing_if = "Option::is_none")]
    #[specta(optional, type = Color)]
    #[schemars(with = "Color")]
    pub color: Option<Color>,
    #[serde(deserialize_with = "sent", skip_serializing_if = "Option::is_none")]
    #[specta(optional, type = Border)]
    #[schemars(with = "Border")]
    pub border: Option<Border>,
    /// `null`: the direction of the diagram.
    #[serde(deserialize_with = "sent", skip_serializing_if = "Option::is_none")]
    #[specta(optional, type = Option<Direction>)]
    pub direction: Option<Option<Direction>>,
}

/// The changes of a connection. An absent field does not change, `null` removes the value.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize, Type, JsonSchema)]
#[serde(default, deny_unknown_fields)]
pub struct ConnectionPatch {
    #[serde(deserialize_with = "sent", skip_serializing_if = "Option::is_none")]
    #[specta(optional, type = Target)]
    #[schemars(with = "Target")]
    pub from: Option<Target>,
    #[serde(deserialize_with = "sent", skip_serializing_if = "Option::is_none")]
    #[specta(optional, type = Target)]
    #[schemars(with = "Target")]
    pub to: Option<Target>,
    #[serde(deserialize_with = "sent", skip_serializing_if = "Option::is_none")]
    #[specta(optional, type = Kind)]
    #[schemars(with = "Kind")]
    pub kind: Option<Kind>,
    #[serde(deserialize_with = "sent", skip_serializing_if = "Option::is_none")]
    #[specta(optional, type = Option<String>)]
    pub label: Option<Option<String>>,
}

/// Reads a field that was sent. So `null` is a value, or an error where nothing can be removed, and never "not sent".
fn sent<'de, T: Deserialize<'de>, D: Deserializer<'de>>(input: D) -> Result<Option<T>, D::Error> {
    T::deserialize(input).map(Some)
}

/// One problem of a batch, written for a person and for an agent.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type, thiserror::Error)]
#[error("{message}")]
pub struct OpError {
    /// The operation, counted from 0. `null` when the whole batch is refused.
    pub index: Option<u32>,
    pub code: ErrorCode,
    pub message: String,
    /// What to write instead, the closest first. Often empty.
    pub suggestions: Vec<String>,
}

impl OpError {
    fn new(index: Option<u32>, problem: Problem) -> Self {
        Self {
            index,
            code: problem.code,
            message: problem.message,
            suggestions: Vec::new(),
        }
    }
}

impl Operation {
    /// False for the positions, which only a person chooses, and for the groups of older diagrams.
    #[must_use]
    pub const fn offered_to_agents(&self) -> bool {
        match self {
            Self::Pin { .. }
            | Self::Unpin { .. }
            | Self::Relayout {}
            | Self::AddGroup { .. }
            | Self::UpdateGroup { .. }
            | Self::RemoveGroup { .. }
            | Self::MoveToGroup { .. } => false,
            Self::AddComponent { .. }
            | Self::UpdateComponent { .. }
            | Self::RemoveComponent { .. }
            | Self::Connect { .. }
            | Self::UpdateConnection { .. }
            | Self::Disconnect { .. }
            | Self::SetDiagram { .. } => true,
        }
    }
}

#[cfg(test)]
mod tests {
    use serde_json::{Value, json};

    use super::*;

    /// The 14 operations with every field, `null` included.
    fn every_operation() -> Vec<Value> {
        let id = "01931b9e-7c1a-7000-8000-000000000001";
        vec![
            json!({ "op": "add_component", "ref": "api", "name": "REST API", "subtitle": "v2", "icon": "go",
                "group": "srv", "form": "icon", "note": "one" }),
            json!({ "op": "update_component", "target": id, "patch": { "name": "API", "subtitle": null,
                "icon": null, "form": "card", "note": null } }),
            json!({ "op": "remove_component", "target": id }),
            json!({ "op": "add_group", "ref": "srv", "name": "Server", "icon": "docker", "group": id,
                "color": "green", "border": "dashed", "direction": "TB" }),
            json!({ "op": "update_group", "target": id, "patch": { "name": "Server", "icon": "aws",
                "color": "slate", "border": "solid", "direction": null } }),
            json!({ "op": "remove_group", "target": id, "content": "with_content" }),
            json!({ "op": "move_to_group", "target": id, "group": null }),
            json!({ "op": "connect", "ref": "link", "from": "api", "to": id, "kind": "two_way", "label": "SQL" }),
            json!({ "op": "update_connection", "target": id, "patch": { "from": "api", "to": id,
                "kind": "async", "label": null } }),
            json!({ "op": "disconnect", "target": id }),
            json!({ "op": "pin", "target": id, "position": { "x": -8, "y": 640 } }),
            json!({ "op": "unpin", "target": id }),
            json!({ "op": "set_diagram", "title": "My project", "subtitle": null, "direction": "LR",
                "show_legend": true }),
            json!({ "op": "relayout" }),
        ]
    }

    fn parse(value: &Value) -> Result<Operation, serde_json::Error> {
        serde_json::from_value(value.clone())
    }

    #[test]
    fn operations_round_trip() {
        // the example of PRD-V0 §9
        let example = json!([
            { "op": "add_group", "ref": "srv", "name": "Server" },
            { "op": "add_component", "ref": "api", "name": "REST API", "icon": "go", "group": "srv" },
            { "op": "add_component", "ref": "db", "name": "PostgreSQL 16", "icon": "postgresql" },
            { "op": "connect", "from": "api", "to": "db", "label": "SQL" }
        ]);
        let operations: Vec<Operation> = serde_json::from_value(example.clone()).unwrap();
        assert_eq!(
            serde_json::to_value(check(operations).unwrap()).unwrap(),
            example
        );

        let every = every_operation();
        assert_eq!(every.len(), 14);
        for value in every {
            assert_eq!(serde_json::to_value(parse(&value).unwrap()).unwrap(), value);
        }
    }

    #[test]
    fn patch_absent_vs_null() {
        let patch = |text: &str| serde_json::from_str::<ComponentPatch>(text);

        assert_eq!(patch("{}").unwrap(), ComponentPatch::default());
        assert_eq!(
            patch(r#"{ "subtitle": null }"#).unwrap().subtitle,
            Some(None)
        );
        assert_eq!(
            patch(r#"{ "subtitle": "v2" }"#).unwrap().subtitle,
            Some(Some("v2".to_owned()))
        );
        assert!(patch(r#"{ "subtitle": 1 }"#).is_err());
        // a component always has a name and a form
        assert!(patch(r#"{ "name": null }"#).is_err());
        assert!(patch(r#"{ "form": null }"#).is_err());
    }

    #[test]
    fn a_patch_is_not_a_list() {
        for op in ["update_component", "update_group", "update_connection"] {
            let value = json!({ "op": op, "target": "api", "patch": ["name"] });

            let error = parse(&value).unwrap_err().to_string();
            assert!(error.contains("expected an object"), "{error}");
        }
    }

    #[test]
    fn no_operation_takes_a_path_and_only_pin_takes_a_position() {
        for value in every_operation() {
            for key in ["x", "y", "position", "width", "height", "path", "points"] {
                if value["op"] == "pin" && key == "position" {
                    continue;
                }
                for place in ["", "patch"] {
                    let mut changed = value.clone();
                    let fields = if place.is_empty() {
                        &mut changed
                    } else {
                        &mut changed["patch"]
                    };
                    // an operation without a patch gets one, which is refused as well
                    fields[key] = json!(1);

                    let error = parse(&changed).unwrap_err().to_string();
                    assert!(error.contains("unknown field"), "{changed}: {error}");
                }
            }
        }
    }

    #[test]
    fn a_colour_is_a_name_of_the_palette() {
        let value = json!({ "op": "add_group", "name": "Server", "color": "#00ff00" });

        assert!(
            parse(&value)
                .unwrap_err()
                .to_string()
                .contains("expected one of `slate`")
        );
    }

    #[test]
    fn moving_needs_a_group_or_null() {
        let error = parse(&json!({ "op": "move_to_group", "target": "api" })).unwrap_err();

        assert!(
            error.to_string().contains("missing field `group`"),
            "{error}"
        );
    }

    #[test]
    fn positions_and_groups_are_not_offered_to_agents() {
        let refused: Vec<String> = every_operation()
            .iter()
            .filter(|value| !parse(value).unwrap().offered_to_agents())
            .map(|value| value["op"].as_str().unwrap().to_owned())
            .collect();

        assert_eq!(
            refused,
            [
                "add_group",
                "update_group",
                "remove_group",
                "move_to_group",
                "pin",
                "unpin",
                "relayout"
            ]
        );
    }

    #[test]
    fn an_error_has_the_agreed_form() {
        let error = OpError::new(Some(6), Problem::new(ErrorCode::UnknownRef, "no ref"));

        assert_eq!(
            serde_json::to_value(error).unwrap(),
            json!({ "index": 6, "code": "UNKNOWN_REF", "message": "no ref", "suggestions": [] })
        );
    }
}
