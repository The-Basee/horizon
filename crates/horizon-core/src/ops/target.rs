use schemars::JsonSchema;
use serde::{Deserialize, Serialize};
use specta::Type;

use crate::model::{ErrorCode, ItemId, Problem};

/// The item an operation points to, as one text: a UUID is an id, anything else is a `ref` of the same batch.
#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize, Type, JsonSchema)]
#[serde(from = "String", into = "String")]
#[schemars(
    description = "The item to change: its id as `get_diagram` shows it, such as `#3f9a`, or the `ref` of an earlier operation of this batch."
)]
pub enum Target {
    Id(ItemId),
    Ref(String),
}

impl From<String> for Target {
    fn from(text: String) -> Self {
        ItemId::parse(&text).map_or(Self::Ref(text), Self::Id)
    }
}

impl From<Target> for String {
    fn from(target: Target) -> Self {
        match target {
            Target::Id(id) => id.into(),
            Target::Ref(name) => name,
        }
    }
}

/// A new `ref` matches `^[a-z][a-z0-9_-]{0,39}$` and does not look like an id.
pub(super) fn check_ref(name: &str) -> Result<(), Problem> {
    let shape = name.len() <= 40
        && name.starts_with(|c: char| c.is_ascii_lowercase())
        && name
            .chars()
            .all(|c| matches!(c, 'a'..='z' | '0'..='9' | '_' | '-'));
    // a UUID that starts with a letter has the right shape
    if shape && ItemId::parse(name).is_none() {
        return Ok(());
    }
    Err(Problem::new(
        ErrorCode::InvalidValue,
        format!(
            "the ref \"{name}\" is not valid: use 1 to 40 characters of a-z, 0-9, _ and -, \
             start with a letter, and do not use a UUID"
        ),
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_ref_has_a_strict_form() {
        let longest = "a".repeat(40);
        for valid in ["a", "api", "rest-api_2", &longest] {
            assert_eq!(check_ref(valid), Ok(()), "{valid}");
        }
        let too_long = "a".repeat(41);
        for refused in ["", "2api", "-api", "Api", "rest api", "é", &too_long] {
            assert_eq!(
                check_ref(refused).unwrap_err().code,
                ErrorCode::InvalidValue,
                "{refused}"
            );
        }
    }

    #[test]
    fn a_ref_that_looks_like_a_uuid_is_refused() {
        for uuid in [
            "01931b9e-7c1a-7000-8000-000000000001",
            "a1931b9e-7c1a-7000-8000-000000000001",
        ] {
            assert!(check_ref(uuid).is_err());
            assert!(matches!(Target::from(uuid.to_owned()), Target::Id(_)));
        }
    }
}
