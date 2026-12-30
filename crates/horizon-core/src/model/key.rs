use std::fmt;

use schemars::JsonSchema;
use serde::{Deserialize, Serialize};
use specta::Type;
use uuid::Uuid;

/// The permanent identifier of a component, a group or a connection: a UUID in its usual form.
#[derive(
    Debug,
    Clone,
    Copy,
    PartialEq,
    Eq,
    PartialOrd,
    Ord,
    Hash,
    Serialize,
    Deserialize,
    Type,
    JsonSchema,
)]
#[serde(try_from = "String", into = "String")]
#[schemars(extend("format" = "uuid"))]
pub struct ItemId(#[specta(type = String)] Uuid);

/// The text is not an identifier.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
#[error("\"{0}\" is not an identifier (a UUID such as 01931b9e-7c1a-7000-8000-000000000001)")]
pub struct NotAnId(String);

impl ItemId {
    /// A new one. Later ids sort after the earlier ones.
    pub(crate) fn new() -> Self {
        Self(Uuid::now_v7())
    }

    /// When it was made, in milliseconds since 1970.
    pub(crate) fn created_at(self) -> i64 {
        self.0.get_timestamp().map_or(0, |time| {
            let (seconds, nanos) = time.to_unix();
            seconds as i64 * 1000 + i64::from(nanos / 1_000_000)
        })
    }

    /// Reads the 36 character form only: `uuid` alone would also accept 32 letters, which can be a `ref`.
    pub(crate) fn parse(text: &str) -> Option<Self> {
        (text.len() == 36)
            .then(|| Uuid::try_parse(text).ok())
            .flatten()
            .map(Self)
    }
}

impl From<Uuid> for ItemId {
    fn from(id: Uuid) -> Self {
        Self(id)
    }
}

impl TryFrom<String> for ItemId {
    type Error = NotAnId;

    fn try_from(text: String) -> Result<Self, NotAnId> {
        Self::parse(&text).ok_or(NotAnId(text))
    }
}

impl From<ItemId> for String {
    fn from(id: ItemId) -> Self {
        id.to_string()
    }
}

impl fmt::Display for ItemId {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        self.0.fmt(f)
    }
}

/// The icon of an item: `postgresql` from the kit, or `project:<uuid>` for an imported one.
///
/// Any other text is kept as a kit key. The kit says if it exists, and suggests the closest ones.
#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize, Type, JsonSchema)]
#[serde(from = "String", into = "String")]
pub enum AssetKey {
    Kit(String),
    Project(ItemId),
}

impl From<String> for AssetKey {
    fn from(text: String) -> Self {
        match text.strip_prefix("project:").and_then(ItemId::parse) {
            Some(id) => Self::Project(id),
            None => Self::Kit(text),
        }
    }
}

impl From<AssetKey> for String {
    fn from(key: AssetKey) -> Self {
        match key {
            AssetKey::Kit(key) => key,
            AssetKey::Project(id) => format!("project:{id}"),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const ID: &str = "01931b9e-7c1a-7000-8000-000000000001";

    #[test]
    fn only_the_usual_form_of_a_uuid_is_an_id() {
        assert_eq!(ItemId::parse(ID).unwrap().to_string(), ID);
        assert_eq!(ItemId::parse(&ID.to_uppercase()), ItemId::parse(ID));
        assert_eq!(ItemId::parse(&ID.replace('-', "")), None);
        assert_eq!(ItemId::parse("rest-api"), None);
    }

    #[test]
    fn an_asset_key_keeps_its_text() {
        for (text, imported) in [
            ("postgresql", false),
            ("aws:amazon-simple-storage-service", false),
            ("project:not-an-id", false),
            ("project:01931b9e-7c1a-7000-8000-000000000001", true),
        ] {
            let key = AssetKey::from(text.to_owned());

            assert_eq!(matches!(key, AssetKey::Project(_)), imported, "{text}");
            assert_eq!(String::from(key), text);
        }
    }
}
