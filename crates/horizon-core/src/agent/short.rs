use std::collections::HashSet;

use serde_json::Value;

use crate::model::{Diagram, ItemId};

/// The fields of an operation that point to an item.
const POINTERS: [&str; 4] = ["target", "group", "from", "to"];

/// The fewest characters of a short id.
const SHORTEST: usize = 4;
/// The last part of a UUID: random, and without a hyphen.
const LONGEST: usize = 12;

/// The ids of a diagram as an agent sees them: `#` and the end of the id, long enough to be the only one, like the
/// short hash of git. A whole UUID costs about 25 tokens, and each connection has three. A `ref` never starts with
/// `#`, so the two cannot be confused.
pub(super) struct ShortIds {
    ids: Vec<String>,
    /// `None`: even the longest end is shared by two items, so the ids are written whole.
    length: Option<usize>,
}

impl ShortIds {
    pub fn of(diagram: &Diagram) -> Self {
        let groups = diagram.groups.iter().map(|item| item.id);
        let components = diagram.components.iter().map(|item| item.id);
        let connections = diagram.connections.iter().map(|item| item.id);
        let ids: Vec<String> = groups
            .chain(components)
            .chain(connections)
            .map(|id| id.to_string())
            .collect();
        let length = (SHORTEST..=LONGEST).find(|length| {
            let ends: HashSet<&str> = ids.iter().map(|id| end(id, *length)).collect();
            ends.len() == ids.len()
        });
        Self { ids, length }
    }

    pub fn write(&self, id: ItemId) -> String {
        let id = id.to_string();
        self.length
            .map(|length| format!("#{}", end(&id, length)))
            .unwrap_or(id)
    }

    /// Puts the whole id in place of each short one. One that is unknown, or that now fits two items, stays, and the
    /// batch is refused for it.
    pub fn lengthen(&self, operations: &mut [Value]) {
        for operation in operations {
            self.lengthen_in(operation);
            if let Some(patch) = operation.get_mut("patch") {
                self.lengthen_in(patch);
            }
        }
    }

    /// The other way, in a message: the agent knows only the short ids.
    pub fn shorten(&self, message: String) -> String {
        let Some(length) = self.length else {
            return message;
        };
        self.ids
            .iter()
            .filter(|id| message.contains(id.as_str()))
            .fold(message.clone(), |message, id| {
                message.replace(id, &format!("#{}", end(id, length)))
            })
    }

    fn lengthen_in(&self, fields: &mut Value) {
        for name in POINTERS {
            if let Some(Value::String(text)) = fields.get_mut(name)
                && let Some(id) = self.find(text)
            {
                *text = id.to_owned();
            }
        }
    }

    fn find(&self, text: &str) -> Option<&str> {
        let end = text.strip_prefix('#').filter(|end| end.len() >= SHORTEST)?;
        let mut found = self.ids.iter().filter(|id| id.ends_with(end));
        let first = found.next()?;
        found.next().is_none().then_some(first)
    }
}

fn end(id: &str, length: usize) -> &str {
    &id[id.len() - length..]
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    const A: &str = "01931b9e-7c1a-7000-8000-0000aaaaaaaa";
    const B: &str = "01931b9e-7c1a-7000-8000-0000bbbbbbbb";
    const LIKE_B: &str = "01931b9e-7c1a-7000-8000-00001111bbbb";
    const TWIN_OF_A: &str = "11931b9e-7c1a-7000-8000-0000aaaaaaaa";

    fn ids(ids: &[&str]) -> ShortIds {
        let components: Vec<Value> = ids
            .iter()
            .map(|id| json!({ "id": id, "name": "A" }))
            .collect();
        ShortIds::of(&serde_json::from_value(json!({ "components": components })).unwrap())
    }

    fn write(ids: &ShortIds, id: &str) -> String {
        ids.write(ItemId::parse(id).unwrap())
    }

    #[test]
    fn a_short_id_goes_and_comes_back() {
        let ids = ids(&[A, B]);
        let mut batch = vec![
            json!({ "op": "connect", "from": "#aaaa", "to": "api" }),
            json!({ "op": "update_connection", "target": "#0000", "patch": { "to": "#bbbb", "label": "#aaaa" } }),
        ];

        ids.lengthen(&mut batch);

        assert_eq!(write(&ids, A), "#aaaa");
        assert_eq!(
            batch,
            [
                json!({ "op": "connect", "from": A, "to": "api" }),
                json!({ "op": "update_connection", "target": "#0000", "patch": { "to": B, "label": "#aaaa" } })
            ]
        );
    }

    #[test]
    fn a_short_id_never_fits_two_items() {
        let grown = ids(&[A, B, LIKE_B]);
        assert_eq!(write(&grown, B), "#bbbbb");
        assert_eq!(write(&grown, LIKE_B), "#1bbbb");
        // read before the second one was added
        assert_eq!(grown.find("#bbbb"), None);
        assert_eq!(grown.find("#aaaa"), Some(A));
        // too short to be sure
        assert_eq!(grown.find("#a"), None);

        let twins = ids(&[A, TWIN_OF_A]);
        assert_eq!(write(&twins, A), A);
    }
}
