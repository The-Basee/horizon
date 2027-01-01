//! The diagram: its types, their limits, and the file `diagram.json`. Explained in `docs/contract.md`.
//!
//! The field names in JSON are the same everywhere: in the file, in the operations and in the interface.

mod check;
mod file;
mod key;
mod text;

use std::{fmt, marker::PhantomData};

use schemars::JsonSchema;
use serde::de::{MapAccess, Visitor, value::MapAccessDeserializer};
use serde::{Deserialize, Deserializer, Serialize};
use specta::Type;

pub(crate) use check::check_size;
pub use file::{FORMAT, FileError, MAX_FILE_BYTES, file_schema, read_file, write_file};
pub use key::{AssetKey, ItemId, NotAnId};
pub use text::Field;

/// The most components one diagram can hold.
pub const MAX_COMPONENTS: usize = 500;

/// What a diagram contains. Its id and its revision belong to the database, not to its content.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(deny_unknown_fields)]
pub struct Diagram {
    /// At most 80 visible characters. Can be empty.
    #[serde(default, skip_serializing_if = "is_default")]
    pub title: String,
    /// At most 120 visible characters.
    #[serde(default, skip_serializing_if = "is_default")]
    pub subtitle: Option<String>,
    #[serde(default, skip_serializing_if = "is_default")]
    pub direction: Direction,
    #[serde(default, skip_serializing_if = "is_default")]
    pub show_legend: bool,
    #[serde(default, skip_serializing_if = "is_default")]
    pub groups: Vec<Group>,
    #[serde(default, skip_serializing_if = "is_default")]
    pub components: Vec<Component>,
    #[serde(default, skip_serializing_if = "is_default")]
    pub connections: Vec<Connection>,
}

/// A frame around components and other groups.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct Group {
    pub id: ItemId,
    /// At most 80 visible characters, and not only spaces.
    pub name: String,
    /// The group that holds this one. Absent: the top level.
    #[serde(default, rename = "group", skip_serializing_if = "is_default")]
    pub parent_id: Option<ItemId>,
    #[serde(default, rename = "icon", skip_serializing_if = "is_default")]
    pub asset: Option<AssetKey>,
    #[serde(default, skip_serializing_if = "is_default")]
    pub color: Color,
    #[serde(default, skip_serializing_if = "is_default")]
    pub border: Border,
    /// Absent: the direction of the diagram.
    #[serde(default, skip_serializing_if = "is_default")]
    pub direction: Option<Direction>,
}

/// One part of the system: a service, a database, a person.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct Component {
    pub id: ItemId,
    /// At most 80 visible characters, and not only spaces.
    pub name: String,
    /// At most 120 visible characters.
    #[serde(default, skip_serializing_if = "is_default")]
    pub subtitle: Option<String>,
    /// Absent: the generic look.
    #[serde(default, rename = "icon", skip_serializing_if = "is_default")]
    pub asset: Option<AssetKey>,
    /// The group that holds this component. Absent: the top level.
    #[serde(default, rename = "group", skip_serializing_if = "is_default")]
    pub group_id: Option<ItemId>,
    /// Not used any more: every component is a picture with its name under it. Older files still have it.
    #[serde(default, skip_serializing_if = "is_default")]
    pub form: Form,
    /// The side of its picture, from 24 to 512 pixels. Absent: 112.
    #[serde(default, skip_serializing_if = "is_default")]
    pub size: Option<u16>,
    /// At most 500 visible characters.
    #[serde(default, skip_serializing_if = "is_default")]
    pub note: Option<String>,
    /// Where the person put it by hand. Absent: the layout decides.
    #[serde(default, skip_serializing_if = "is_default")]
    pub pin: Option<Point>,
}

/// An arrow between two items, each a component or a group.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct Connection {
    pub id: ItemId,
    #[serde(rename = "from")]
    pub source: ItemId,
    #[serde(rename = "to")]
    pub target: ItemId,
    #[serde(default, skip_serializing_if = "is_default")]
    pub kind: Kind,
    /// At most 60 visible characters.
    #[serde(default, skip_serializing_if = "is_default")]
    pub label: Option<String>,
}

/// How a component was drawn before every one was a picture.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize, Type, JsonSchema)]
#[serde(rename_all = "snake_case")]
pub enum Form {
    #[default]
    Card,
    Icon,
    Illustration,
}

/// What a connection means.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize, Type, JsonSchema)]
#[serde(rename_all = "snake_case")]
pub enum Kind {
    /// One side calls the other and waits.
    #[default]
    Request,
    /// An event, a message or a background job.
    Async,
    /// Both sides send.
    TwoWay,
    /// Linked, without a flow of data.
    Relation,
}

/// A name of the palette. The theme decides the real colour.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize, Type, JsonSchema)]
#[serde(rename_all = "snake_case")]
pub enum Color {
    #[default]
    Slate,
    Blue,
    Green,
    Amber,
    Red,
    Violet,
    Pink,
    Teal,
}

/// The line around a group.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize, Type, JsonSchema)]
#[serde(rename_all = "snake_case")]
pub enum Border {
    #[default]
    Solid,
    Dashed,
}

/// Where the diagram grows: left to right, or top to bottom.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize, Type, JsonSchema)]
pub enum Direction {
    #[default]
    #[serde(rename = "LR")]
    LeftToRight,
    #[serde(rename = "TB")]
    TopToBottom,
}

/// A place on the canvas in whole pixels, so that a file never changes by a rounding.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Type, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct Point {
    pub x: i32,
    pub y: i32,
}

/// The stable name of a problem. The interface and the agents test it; people read the message.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum ErrorCode {
    UnknownItem,
    UnknownIcon,
    UnknownRef,
    DuplicateRef,
    GroupCycle,
    InvalidValue,
    TooLong,
    RevisionChanged,
}

/// One broken rule.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
#[error("{message}")]
pub struct Problem {
    pub code: ErrorCode,
    pub message: String,
}

impl Problem {
    pub(crate) fn new(code: ErrorCode, message: impl Into<String>) -> Self {
        Self {
            code,
            message: message.into(),
        }
    }
}

/// Reads an object and nothing else. Without it serde also takes a list, and `["name"]` would be a patch.
pub(crate) fn object<'de, T: Deserialize<'de>, D: Deserializer<'de>>(
    input: D,
) -> Result<T, D::Error> {
    struct Object<T>(PhantomData<T>);

    impl<'de, T: Deserialize<'de>> Visitor<'de> for Object<T> {
        type Value = T;

        fn expecting(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
            f.write_str("an object")
        }

        fn visit_map<A: MapAccess<'de>>(self, map: A) -> Result<T, A::Error> {
            T::deserialize(MapAccessDeserializer::new(map))
        }
    }

    input.deserialize_map(Object(PhantomData))
}

fn is_default<T: Default + PartialEq>(value: &T) -> bool {
    *value == T::default()
}
