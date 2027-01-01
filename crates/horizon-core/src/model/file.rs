use std::fmt::Write as _;

use schemars::JsonSchema;
use serde::{Deserialize, Serialize};

use super::{
    Component, Connection, Diagram, Direction, ErrorCode, Group, Problem, is_default, object,
};

/// The format this app writes, and the newest one it reads.
pub const FORMAT: u32 = 1;

/// The longest text this app reads: several times a full diagram, and little enough to be read at once.
pub const MAX_FILE_BYTES: usize = 5 * 1024 * 1024;

/// Why a `diagram.json` was refused. The file itself is never changed.
#[derive(Debug, thiserror::Error)]
pub enum FileError {
    #[error(
        "this diagram was saved by a newer version of Horizon (format {found}, this app reads format {FORMAT}): \
         update the app to open it"
    )]
    TooNew { found: u32 },
    #[error("the diagram file is larger than {} MB", MAX_FILE_BYTES / (1024 * 1024))]
    TooLarge,
    /// Not JSON, cut, or with an unknown key. The message says the line.
    #[error("the diagram file cannot be read: {0}")]
    Unreadable(#[from] serde_json::Error),
    /// Well written, but it breaks rules of the diagram.
    #[error("the diagram file is not valid: {}", list(.0))]
    Invalid(Vec<Problem>),
}

/// The first problems, because a damaged file can have thousands.
fn list(problems: &[Problem]) -> String {
    const SHOWN: usize = 5;
    let mut text = String::new();
    for (index, problem) in problems.iter().take(SHOWN).enumerate() {
        let separator = if index == 0 { "" } else { "; " };
        // writing to a String cannot fail
        let _ = write!(text, "{separator}{problem}");
    }
    if problems.len() > SHOWN {
        let _ = write!(text, "; and {} more", problems.len() - SHOWN);
    }
    text
}

/// A Horizon diagram, saved as `horizon/diagram.json`.
// `Diagram` and its format number. A field added to one and not to the other does not compile.
#[derive(Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
#[schemars(title = "Horizon diagram")]
struct DiagramFile {
    /// The version of this format.
    #[schemars(extend("const" = FORMAT))]
    format: u32,
    /// At most 80 visible characters.
    #[serde(default, skip_serializing_if = "is_default")]
    title: String,
    /// At most 120 visible characters.
    #[serde(default, skip_serializing_if = "is_default")]
    subtitle: Option<String>,
    #[serde(default, skip_serializing_if = "is_default")]
    direction: Direction,
    #[serde(default, skip_serializing_if = "is_default")]
    show_legend: bool,
    #[serde(default, skip_serializing_if = "is_default")]
    groups: Vec<Group>,
    #[serde(default, skip_serializing_if = "is_default")]
    #[schemars(length(max = super::MAX_COMPONENTS))]
    components: Vec<Component>,
    #[serde(default, skip_serializing_if = "is_default")]
    connections: Vec<Connection>,
}

/// Reads and checks the text of a `diagram.json`.
///
/// # Errors
/// When the text is too large or damaged, when its format is newer than this app, or when the diagram breaks a rule.
pub fn read_file(text: &str) -> Result<Diagram, FileError> {
    #[derive(Deserialize)]
    struct Version {
        format: u32,
    }

    if text.len() > MAX_FILE_BYTES {
        return Err(FileError::TooLarge);
    }
    // read alone first: a newer file can have keys this app does not know
    let Version { format } = object(&mut serde_json::Deserializer::from_str(text))?;
    if format > FORMAT {
        return Err(FileError::TooNew { found: format });
    }
    if format < FORMAT {
        return Err(FileError::Invalid(vec![Problem::new(
            ErrorCode::InvalidValue,
            format!("the format {format} does not exist"),
        )]));
    }
    let DiagramFile {
        format: _,
        title,
        subtitle,
        direction,
        show_legend,
        groups,
        components,
        connections,
    } = serde_json::from_str(text)?;
    let diagram = Diagram {
        title,
        subtitle,
        direction,
        show_legend,
        groups,
        components,
        connections,
    }
    .check()
    .map_err(FileError::Invalid)?;
    // without its spaces a file can be under the limit, and ours over it: Horizon would not read what it wrote
    if write_file(&diagram).len() > MAX_FILE_BYTES {
        return Err(FileError::TooLarge);
    }
    Ok(diagram)
}

/// The text of `diagram.json`. The same diagram always gives the same bytes, whatever the order of its lists.
#[must_use]
pub fn write_file(diagram: &Diagram) -> String {
    let Diagram {
        title,
        subtitle,
        direction,
        show_legend,
        mut groups,
        mut components,
        mut connections,
    } = diagram.clone();
    groups.sort_by_key(|group| group.id);
    components.sort_by_key(|component| component.id);
    connections.sort_by_key(|connection| connection.id);
    json(&DiagramFile {
        format: FORMAT,
        title,
        subtitle,
        direction,
        show_legend,
        groups,
        components,
        connections,
    })
}

/// The JSON Schema of `diagram.json`, saved as `docs/diagram.schema.json` by `pnpm generate:bindings`.
#[must_use]
pub fn file_schema() -> String {
    json(&schemars::schema_for!(DiagramFile))
}

/// Two spaces and a final newline.
fn json(value: &impl Serialize) -> String {
    let mut text = serde_json::to_string_pretty(value)
        .expect("only a map with keys that are not text can fail, and there is none");
    text.push('\n');
    text
}

#[cfg(test)]
mod tests {
    use std::path::Path;

    use uuid::Uuid;

    use super::*;
    use crate::model::{AssetKey, Border, Color, Form, ItemId, Kind, Point};

    /// A small generator (xorshift), so that a failure is the same on every computer.
    struct Random(u64);

    impl Random {
        fn below(&mut self, limit: usize) -> usize {
            self.0 ^= self.0 << 13;
            self.0 ^= self.0 >> 7;
            self.0 ^= self.0 << 17;
            usize::try_from(self.0 % limit as u64).unwrap()
        }

        fn pick<T: Clone>(&mut self, values: &[T]) -> T {
            values[self.below(values.len())].clone()
        }

        fn id(&mut self) -> ItemId {
            let high = self.below(usize::MAX) as u64;
            Uuid::from_u64_pair(high, self.below(usize::MAX) as u64).into()
        }

        fn text(&mut self) -> Option<String> {
            self.pick(&[None, Some("SQL"), Some("واجهة \"x\""), Some("👨‍👩‍👧‍👦 \\ API")])
                .map(str::to_owned)
        }

        fn icon(&mut self) -> Option<AssetKey> {
            let imported = AssetKey::Project(self.id());
            self.pick(&[None, Some(AssetKey::Kit("go".to_owned())), Some(imported)])
        }

        fn diagram(&mut self) -> Diagram {
            let mut groups: Vec<Group> = Vec::new();
            for _ in 0..self.below(6) {
                let mut parents = vec![None];
                parents.extend(groups.iter().map(|group| Some(group.id)));
                groups.push(Group {
                    id: self.id(),
                    name: "Server".to_owned(),
                    parent_id: self.pick(&parents),
                    asset: self.icon(),
                    color: self.pick(&[Color::Slate, Color::Green, Color::Teal]),
                    border: self.pick(&[Border::Solid, Border::Dashed]),
                    direction: self.pick(&[None, Some(Direction::TopToBottom)]),
                });
            }
            let mut holders = vec![None];
            holders.extend(groups.iter().map(|group| Some(group.id)));
            let components: Vec<Component> = (0..self.below(20))
                .map(|_| Component {
                    id: self.id(),
                    name: "REST API".to_owned(),
                    subtitle: self.text(),
                    asset: self.icon(),
                    group_id: self.pick(&holders),
                    form: self.pick(&[Form::Card, Form::Icon, Form::Illustration]),
                    size: self.pick(&[None, Some(240)]),
                    note: self.text(),
                    pin: self.pick(&[None, Some(Point { x: -8, y: 640 })]),
                })
                .collect();
            let count = if components.is_empty() {
                0
            } else {
                self.below(30)
            };
            let connections = (0..count)
                .map(|_| Connection {
                    id: self.id(),
                    source: self.pick(&components).id,
                    target: self.pick(&components).id,
                    kind: self.pick(&[Kind::Request, Kind::Async, Kind::TwoWay, Kind::Relation]),
                    label: self.text(),
                })
                .collect();
            Diagram {
                title: self.text().unwrap_or_default(),
                subtitle: self.text(),
                direction: self.pick(&[Direction::LeftToRight, Direction::TopToBottom]),
                show_legend: self.pick(&[false, true]),
                groups,
                components,
                connections,
            }
        }
    }

    const EXAMPLE: &str = r#"{
  "format": 1,
  "title": "My project",
  "groups": [
    {
      "id": "01931b9e-7c1a-7000-8000-000000000001",
      "name": "Server",
      "color": "green"
    }
  ],
  "components": [
    {
      "id": "01931b9e-7c1a-7000-8000-000000000002",
      "name": "REST API",
      "icon": "go",
      "group": "01931b9e-7c1a-7000-8000-000000000001"
    },
    {
      "id": "01931b9e-7c1a-7000-8000-000000000003",
      "name": "PostgreSQL 16",
      "icon": "postgresql",
      "pin": {
        "x": 320,
        "y": -40
      }
    }
  ],
  "connections": [
    {
      "id": "01931b9e-7c1a-7000-8000-000000000004",
      "from": "01931b9e-7c1a-7000-8000-000000000002",
      "to": "01931b9e-7c1a-7000-8000-000000000003",
      "label": "SQL"
    }
  ]
}
"#;

    #[test]
    fn file_is_stable() {
        let mut random = Random(0x5EED);
        for _ in 0..100 {
            let diagram = random.diagram();
            let mut reordered = diagram.clone();
            reordered.groups.reverse();
            reordered.components.reverse();
            reordered.connections.reverse();

            let first = write_file(&diagram);

            assert_eq!(first, write_file(&diagram));
            assert_eq!(first, write_file(&reordered));
            assert_eq!(first, write_file(&read_file(&first).unwrap()));
        }
    }

    #[test]
    fn file_has_a_fixed_form() {
        assert_eq!(write_file(&read_file(EXAMPLE).unwrap()), EXAMPLE);
        assert_eq!(write_file(&Diagram::default()), "{\n  \"format\": 1\n}\n");
    }

    #[test]
    fn default_values_can_be_written_by_hand() {
        let by_hand = EXAMPLE
            .replace("\"label\"", "\"kind\": \"request\",\n      \"label\"")
            .replace('\n', "\r\n");

        assert_eq!(write_file(&read_file(&by_hand).unwrap()), EXAMPLE);
    }

    #[test]
    fn file_future_format() {
        let future = r#"{ "format": 2, "layers": [] }"#;

        let error = read_file(future).unwrap_err();

        assert!(matches!(error, FileError::TooNew { found: 2 }));
        assert!(error.to_string().contains("update the app"), "{error}");
    }

    #[test]
    fn file_without_a_known_format() {
        assert!(matches!(read_file("{}"), Err(FileError::Unreadable(_))));
        assert!(matches!(
            read_file(r#"{ "format": 0 }"#),
            Err(FileError::Invalid(_))
        ));
    }

    #[test]
    fn file_unknown_key() {
        for (known, unknown) in [("\"title\"", "titel"), ("\"icon\"", "logo"), ("\"x\"", "z")] {
            let error =
                read_file(&EXAMPLE.replacen(known, &format!("\"{unknown}\""), 1)).unwrap_err();

            assert!(matches!(error, FileError::Unreadable(_)));
            assert!(
                error
                    .to_string()
                    .contains(&format!("unknown field `{unknown}`")),
                "{error}"
            );
        }
    }

    #[test]
    fn file_that_is_not_an_object() {
        for text in ["[1]", "1", "null", "", "<<<<<<< HEAD"] {
            assert!(
                matches!(read_file(text), Err(FileError::Unreadable(_))),
                "{text}"
            );
        }
        let twice = format!("{EXAMPLE}{EXAMPLE}");
        assert!(matches!(read_file(&twice), Err(FileError::Unreadable(_))));
    }

    #[test]
    fn file_too_large() {
        let spaces = |count| format!("{{ \"format\": 1 }}{}", " ".repeat(count));
        let short = spaces(0).len();

        assert!(read_file(&spaces(MAX_FILE_BYTES - short)).is_ok());
        assert!(matches!(
            read_file(&spaces(MAX_FILE_BYTES - short + 1)),
            Err(FileError::TooLarge)
        ));
        // small without its spaces, and too large as Horizon writes it
        let groups: Vec<_> = (0..45_000)
            .map(|_| serde_json::json!({ "id": ItemId::new(), "name": "A".repeat(40) }))
            .collect();
        let file = serde_json::json!({ "format": 1, "groups": groups }).to_string();
        assert!(file.len() < MAX_FILE_BYTES);
        assert!(matches!(read_file(&file), Err(FileError::TooLarge)));
    }

    #[test]
    fn a_long_list_of_problems_is_cut() {
        let problem = Problem::new(ErrorCode::InvalidValue, "a name cannot be empty");

        let text = FileError::Invalid(vec![problem; 7]).to_string();

        assert_eq!(text.matches("a name cannot be empty").count(), 5);
        assert!(text.ends_with("; and 2 more"), "{text}");
    }

    #[test]
    fn file_truncated() {
        let end = EXAMPLE.trim_end().len();
        for length in (0..end).filter(|length| EXAMPLE.is_char_boundary(*length)) {
            assert!(
                matches!(read_file(&EXAMPLE[..length]), Err(FileError::Unreadable(_))),
                "{length}"
            );
        }
    }

    #[test]
    fn file_that_breaks_a_rule() {
        let error = read_file(&EXAMPLE.replace("REST API", "  ")).unwrap_err();

        assert_eq!(
            error.to_string(),
            "the diagram file is not valid: \
             a name cannot be empty (item 01931b9e-7c1a-7000-8000-000000000002)"
        );
    }

    #[test]
    fn schema_matches_the_types() {
        let committed =
            Path::new(env!("CARGO_MANIFEST_DIR")).join("../../docs/diagram.schema.json");
        let committed = std::fs::read_to_string(committed)
            .unwrap()
            .replace("\r\n", "\n");

        assert!(
            committed == file_schema(),
            "docs/diagram.schema.json is out of date: run pnpm generate:bindings"
        );
    }
}
