//! The table of the components in `arch.md`. Only what is between its two marks is ever written.

use std::collections::HashMap;

use pulldown_cmark::{Event, Options, Parser};
use serde::Serialize;
use specta::Type;

use super::{DocumentError, MAX_BYTES, sections::line_end};
use crate::db::{Db, diagram};
use crate::kit::Kit;
use crate::model::{AssetKey, Component, Diagram, ItemId};
use crate::projects::{ProjectError, find};

const START: &str = "<!-- horizon:components:start -->";
const END: &str = "<!-- horizon:components:end -->";
const HEADER: &str = "| Name | Technology | Group | Connected to |\n|---|---|---|---|\n";

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
pub struct ComponentsTable {
    /// The table with its marks, for a text that has none yet.
    pub block: String,
    /// The text with its table made again. `null` when it has no marks.
    pub markdown: Option<String>,
}

/// Why the table was not changed.
#[derive(Debug, PartialEq, Eq, thiserror::Error)]
pub enum MarkError {
    #[error("the table was not changed: {missing} is missing. The other mark is on line {line}")]
    Missing { missing: &'static str, line: usize },
    #[error(
        "the table was not changed: {mark} is there more than once, on lines {}",
        list(lines)
    )]
    Repeated {
        mark: &'static str,
        lines: Vec<usize>,
    },
    #[error(
        "the table was not changed: the end mark, on line {end}, is before the start mark, on line {start}"
    )]
    Reversed { start: usize, end: usize },
}

fn list(lines: &[usize]) -> String {
    let lines: Vec<_> = lines.iter().map(usize::to_string).collect();
    lines.join(" and ")
}

/// Makes the table of the components again in a text, which is not saved here.
///
/// # Errors
/// `Marks` when it is not clear what to replace.
pub fn components_table(
    db: &Db,
    kit: &Kit,
    project: ItemId,
    markdown: &str,
) -> Result<ComponentsTable, DocumentError> {
    if markdown.len() > MAX_BYTES {
        return Err(DocumentError::TooLarge);
    }
    let diagram = db.read(|db| {
        Ok(find(db, project).and_then(|project| {
            let found = diagram::load(db, project.diagram_id)?;
            Ok(found.ok_or(ProjectError::NotFound)?.0)
        }))
    })??;
    let table = table(&diagram, |icon| kit.technology(icon));
    Ok(ComponentsTable {
        markdown: replace_table(markdown, &table)?,
        block: format!("{START}\n{table}{END}"),
    })
}

/// One line for each component: by group in the order of the diagram, then by name. Those in no group are last.
fn table(diagram: &Diagram, technology: impl Fn(&AssetKey) -> Option<String>) -> String {
    let groups = diagram.groups.iter().map(|group| (group.id, &*group.name));
    let components = diagram.components.iter().map(|one| (one.id, &*one.name));
    let names: HashMap<ItemId, &str> = groups.chain(components).collect();
    let places: HashMap<ItemId, usize> = (diagram.groups.iter().enumerate())
        .map(|(place, group)| (group.id, place))
        .collect();
    let place = |component: &Component| {
        let group = component.group_id.and_then(|id| places.get(&id));
        group.copied().unwrap_or(usize::MAX)
    };
    let mut components: Vec<_> = diagram.components.iter().collect();
    components.sort_by_cached_key(|one| {
        (
            place(one),
            one.name.to_lowercase(),
            one.name.clone(),
            one.id.to_string(),
        )
    });

    let mut table = HEADER.to_owned();
    for component in components {
        let icon = component.asset.as_ref().and_then(&technology);
        let group = component.group_id.and_then(|id| names.get(&id));
        let mut targets: Vec<_> = (diagram.connections.iter())
            .filter(|connection| connection.source == component.id)
            .filter_map(|connection| {
                let name = safe(names.get(&connection.target)?);
                Some(match &connection.label {
                    Some(label) => format!("{name} ({})", safe(label)),
                    None => name,
                })
            })
            .collect();
        targets.sort_by_cached_key(|target| (target.to_lowercase(), target.clone()));
        targets.dedup();
        table.push_str(&format!(
            "| [{}](#c-{}) | {} | {} | {} |\n",
            safe(&component.name),
            component.id,
            icon.map(|name| safe(&name)).unwrap_or_default(),
            group.map(|name| safe(name)).unwrap_or_default(),
            targets.join(", "),
        ));
    }
    table
}

/// The text shows as it is, in one cell: no sign of it is Markdown or HTML. `links.ts` writes a name the same way.
fn safe(text: &str) -> String {
    let mut safe = String::with_capacity(text.len());
    for letter in text.chars() {
        if r"\|<>[]*_`~&$".contains(letter) {
            safe.push('\\');
        }
        safe.push(if letter.is_control() { ' ' } else { letter });
    }
    safe
}

/// `None` when the text has no marks. All that is around them stays byte for byte, and the table takes its line ends.
fn replace_table(text: &str, table: &str) -> Result<Option<String>, MarkError> {
    let (starts, ends) = (places(text, START), places(text, END));
    let line = |at: usize| text[..at].matches('\n').count() + 1;
    let (start, end) = match (&starts[..], &ends[..]) {
        ([], []) => return Ok(None),
        (&[start], &[end]) => (start, end),
        (many @ [_, _, ..], _) => {
            return Err(MarkError::Repeated {
                mark: START,
                lines: many.iter().map(|&at| line(at)).collect(),
            });
        }
        (_, many @ [_, _, ..]) => {
            return Err(MarkError::Repeated {
                mark: END,
                lines: many.iter().map(|&at| line(at)).collect(),
            });
        }
        ([], &[end]) => {
            return Err(MarkError::Missing {
                missing: START,
                line: line(end),
            });
        }
        (&[start], []) => {
            return Err(MarkError::Missing {
                missing: END,
                line: line(start),
            });
        }
    };
    if end < start {
        return Err(MarkError::Reversed {
            start: line(start),
            end: line(end),
        });
    }
    let line_end = line_end(text);
    let table = table.replace('\n', line_end);
    let before = &text[..start + START.len()];
    Ok(Some(format!("{before}{line_end}{table}{}", &text[end..])))
}

/// Where a mark is. One that is shown in a block of code is not a mark.
fn places(text: &str, mark: &str) -> Vec<usize> {
    let options = Options::ENABLE_YAML_STYLE_METADATA_BLOCKS;
    Parser::new_ext(text, options)
        .into_offset_iter()
        .filter(|(event, _)| matches!(event, Event::Html(_) | Event::InlineHtml(_)))
        .flat_map(|(_, range)| {
            let found = text[range.clone()].match_indices(mark);
            found
                .map(|(at, _)| range.start + at)
                .collect::<Vec<usize>>()
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;
    use crate::kit::tests::Bench;
    use crate::model::{Connection, Group};
    use crate::projects;

    /// As in `diagram.json`: what is left out has its usual value.
    fn item<T: serde::de::DeserializeOwned>(json: serde_json::Value) -> T {
        serde_json::from_value(json).unwrap()
    }

    fn component(name: &str, group: Option<&Group>, icon: Option<&str>) -> Component {
        Component {
            group_id: group.map(|group| group.id),
            asset: icon.map(|key| AssetKey::Kit(key.to_owned())),
            ..item(json!({ "id": ItemId::new(), "name": name }))
        }
    }

    fn group(name: &str) -> Group {
        item(json!({ "id": ItemId::new(), "name": name }))
    }

    fn connect(from: &Component, to: ItemId, label: Option<&str>) -> Connection {
        Connection {
            label: label.map(str::to_owned),
            ..item(json!({ "id": ItemId::new(), "from": from.id, "to": to }))
        }
    }

    fn technology(key: &AssetKey) -> Option<String> {
        (*key == AssetKey::Kit("go".to_owned())).then(|| "Go".to_owned())
    }

    #[test]
    fn table_is_stable() {
        let groups = vec![group("Server"), group("Data")];
        let web = component("Web app", None, Some("generic/browser"));
        let worker = component("worker", Some(&groups[0]), None);
        let api = component("REST API", Some(&groups[0]), Some("go"));
        let store = component("PostgreSQL", Some(&groups[1]), None);
        let connections = vec![
            connect(&api, store.id, Some("SQL")),
            connect(&api, store.id, Some("SQL")),
            connect(&api, groups[1].id, None),
            connect(&web, api.id, None),
        ];
        let (w, k, a, s) = (web.id, worker.id, api.id, store.id);
        let mut diagram = Diagram {
            groups,
            components: vec![web, worker, api, store],
            connections,
            ..Diagram::default()
        };

        let first = table(&diagram, technology);
        diagram.components.reverse();
        diagram.connections.reverse();

        assert_eq!(table(&diagram, technology), first);
        assert_eq!(
            first,
            format!(
                "{HEADER}\
                 | [REST API](#c-{a}) | Go | Server | Data, PostgreSQL (SQL) |\n\
                 | [worker](#c-{k}) |  | Server |  |\n\
                 | [PostgreSQL](#c-{s}) |  | Data |  |\n\
                 | [Web app](#c-{w}) |  |  | REST API |\n"
            )
        );
    }

    #[test]
    fn escapes_pipe_and_html() {
        let odd = component("a|b <img src=x> [c](d)\n*e* `f` \\", None, None);
        let id = odd.id;
        let diagram = Diagram {
            components: vec![odd],
            ..Diagram::default()
        };

        let table = table(&diagram, technology);

        let name = r"a\|b \<img src=x\> \[c\](d) \*e\* \`f\` \\";
        assert_eq!(table, format!("{HEADER}| [{name}](#c-{id}) |  |  |  |\n"));
        let events = Parser::new_ext(&table, Options::ENABLE_TABLES);
        let shown: String = events
            .filter_map(|event| match event {
                Event::Text(text) => Some(text.into_string()),
                Event::Html(_) | Event::InlineHtml(_) | Event::Code(_) => Some("HTML".to_owned()),
                _ => None,
            })
            .collect();
        assert!(shown.ends_with(r"a|b <img src=x> [c](d) *e* `f` \"));
    }

    #[test]
    fn only_the_table_changes() {
        for end in ["\n", "\r\n"] {
            let text = format!("# A\n\n  above \t\n{START}{end}old{end}{END}{end}\r\nbelow");
            let text = if end == "\n" {
                text.replace('\r', "")
            } else {
                text
            };
            let (above, _) = text.split_once(START).unwrap();
            let (_, below) = text.split_once(END).unwrap();

            let new = replace_table(&text, "| a |\n").unwrap().unwrap();

            assert_eq!(new, format!("{above}{START}{end}| a |{end}{END}{below}"));
            assert_eq!(replace_table(&new, "| a |\n").unwrap().unwrap(), new);
        }
    }

    #[test]
    fn a_table_can_be_made_again() {
        let api = component("API", None, None);
        let diagram = Diagram {
            components: vec![api],
            ..Diagram::default()
        };
        let table = table(&diagram, technology);
        let text = format!("Text\n\n{START}\n{table}{END}\n\nMore");
        assert_eq!(replace_table(&text, &table), Ok(Some(text)));
    }

    #[test]
    fn marks_missing() {
        assert_eq!(replace_table("# A", ""), Ok(None));
        // an example in a block of code is not a mark
        let shown = format!("```\n{START}\n{END}\n```\n");
        assert_eq!(replace_table(&shown, ""), Ok(None));
        let error = replace_table(&format!("a\n\n{START}\n"), "").unwrap_err();
        assert_eq!(
            error,
            MarkError::Missing {
                missing: END,
                line: 3
            }
        );
        assert_eq!(
            replace_table(&format!("{END}\n"), "").unwrap_err(),
            MarkError::Missing {
                missing: START,
                line: 1
            }
        );
    }

    #[test]
    fn marks_twice() {
        let text = format!("{START}\n{END}\n\n{START}\n");
        let error = replace_table(&text, "").unwrap_err();
        assert!(error.to_string().ends_with("on lines 1 and 4"), "{error}");
        let text = format!("{START}\n{END}\n{END}\n");
        let error = replace_table(&text, "").unwrap_err();
        assert!(error.to_string().ends_with("on lines 2 and 3"), "{error}");
        assert_eq!(
            replace_table(&format!("{END}\n\n{START}\n"), "").unwrap_err(),
            MarkError::Reversed { start: 3, end: 1 }
        );
    }

    #[test]
    fn the_table_is_made_from_the_diagram_of_the_project() {
        let bench = Bench::real();
        let project = projects::create(&bench.db, "A", None).unwrap().id;
        bench.draw(project, &["postgresql", "user"]).unwrap();
        let make = |text: &str| components_table(&bench.db, &bench.kit, project, text);

        let made = make("no mark").unwrap();

        assert_eq!(made.markdown, None);
        assert_eq!(made.block.matches("| [").count(), 2);
        assert_eq!(made.block.matches(") | PostgreSQL |  |  |\n").count(), 1);
        assert_eq!(made.block.matches(") |  |  |  |\n").count(), 1);
        assert_eq!(make(&made.block).unwrap().markdown, Some(made.block));
        assert!(matches!(make(END), Err(DocumentError::Marks(_))));
        assert!(matches!(
            make(&"a".repeat(MAX_BYTES + 1)),
            Err(DocumentError::TooLarge)
        ));
        assert!(matches!(
            components_table(&bench.db, &bench.kit, ItemId::new(), ""),
            Err(DocumentError::Project(ProjectError::NotFound))
        ));
    }
}
