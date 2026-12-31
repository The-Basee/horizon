//! `arch.md` for an agent: read whole, by section or as an outline, and written over the text that was read.

use serde::Serialize;

use super::{AgentError, project};
use crate::db::Db;
use crate::document::{self, Document, DocumentError, SectionError, sections};
use crate::model::ItemId;
use crate::ops::Actor;

/// The longest title of a new section.
const MAX_TITLE: usize = 200;

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct SectionLine {
    pub title: String,
    pub level: u8,
    /// Of what is under the heading, its smaller sections included.
    pub characters: usize,
}

/// What an agent asked to read. Only one of the texts is there.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
pub struct Text {
    /// To send back with a change. `null` without a document.
    pub hash: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub markdown: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub sections: Option<Vec<SectionLine>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub note: Option<String>,
    /// What a new document can start from.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub outline: Option<String>,
}

/// The whole text, one section without its heading, or the list of the sections.
///
/// # Errors
/// `NoProject`, or `Section` when no section has this title.
pub fn get_document(
    db: &Db,
    project_id: &str,
    section: Option<&str>,
    outline_only: bool,
) -> Result<Text, AgentError> {
    let project = project(db, project_id)?;
    let Some(Document { markdown, hash }) = document::read(db, project.id)? else {
        return Ok(Text {
            note: Some(
                "This project has no document yet. To write it, call update_document without a hash. It can follow this outline."
                    .to_owned(),
            ),
            outline: Some(document::outline(&project.name)),
            ..Text::default()
        });
    };
    let hash = Some(hash);
    if outline_only {
        let lines = sections(&markdown).into_iter().map(|section| SectionLine {
            characters: section.body(&markdown).chars().count(),
            level: section.level,
            title: section.title,
        });
        return Ok(Text {
            hash,
            sections: Some(lines.collect()),
            ..Text::default()
        });
    }
    let markdown = match section {
        Some(title) => document::find_section(&markdown, title)
            .map_err(|error| AgentError::Section(error.to_string()))?
            .body(&markdown)
            .to_owned(),
        None => markdown,
    };
    Ok(Text {
        hash,
        markdown: Some(markdown),
        ..Text::default()
    })
}

/// A change of the document by an agent.
#[derive(Debug, Clone, Default)]
pub struct Change {
    /// Of the text it was made from. `None` without a document.
    pub hash: Option<String>,
    /// Only what is under this heading. `None` for the whole text.
    pub section: Option<String>,
    pub markdown: String,
    /// Adds the section at the end when it is not there.
    pub create: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Written {
    pub hash: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub note: Option<String>,
    #[serde(skip)]
    pub project_id: ItemId,
}

/// Writes the document, or one section of it. The other sections stay as they are, byte for byte.
///
/// # Errors
/// `Stale` with another hash, `Section` without this section, or `Document` when the text is refused. Nothing is
/// written then.
pub fn update_document(
    db: &Db,
    project_id: &str,
    actor: &Actor,
    change: Change,
) -> Result<Written, AgentError> {
    let project = project(db, project_id)?;
    let current = document::read(db, project.id)?;
    // before the section is looked for: its title can be gone in a text that the agent has not seen
    if current.as_ref().map(|old| &old.hash) != change.hash.as_ref() {
        return Err(AgentError::Stale(current.map(|old| old.hash)));
    }
    let old = current.as_ref().map(|document| document.markdown.as_str());
    let new = match &change.section {
        Some(title) => {
            let start = old.map_or_else(|| document::titled(&project.name, ""), str::to_owned);
            with_section(&start, title, &change.markdown, change.create)?
        }
        None => change.markdown,
    };
    let note = old
        .is_some_and(|old| document::replaces_most(old, &new))
        .then(|| {
            "More than half of the text was replaced. Horizon keeps the version before it. If this was not meant, call get_document and correct it."
                .to_owned()
        });
    let saved =
        document::save(db, project.id, new, change.hash.as_deref(), actor).map_err(|error| {
            match error {
                // changed since it was read just above
                DocumentError::Changed { current } => {
                    AgentError::Stale(current.map(|document| document.hash))
                }
                error => error.into(),
            }
        })?;
    Ok(Written {
        hash: saved.hash,
        note,
        project_id: project.id,
    })
}

fn with_section(
    text: &str,
    title: &str,
    markdown: &str,
    create: bool,
) -> Result<String, AgentError> {
    match document::find_section(text, title) {
        Ok(section) => {
            let body = without_heading(markdown, &section.title);
            Ok(document::replace_section(text, title, body).map_err(missing)?)
        }
        Err(SectionError::NotFound { .. }) if create => {
            let title = title.trim();
            if title.is_empty() || title.len() > MAX_TITLE || title.chars().any(char::is_control) {
                return Err(AgentError::Invalid(format!(
                    "the title of a new section is one line of 1 to {MAX_TITLE} characters"
                )));
            }
            Ok(document::add_section(
                text,
                title,
                without_heading(markdown, title),
            ))
        }
        Err(error) => Err(missing(error)),
    }
}

/// An agent often sends the heading again: it would be there twice.
fn without_heading<'a>(markdown: &'a str, title: &str) -> &'a str {
    let markdown = markdown.trim_start_matches(['\r', '\n']);
    match sections(markdown).first() {
        Some(first) if first.range.start == 0 && first.title == title => first.after(markdown),
        _ => markdown,
    }
}

fn missing(error: SectionError) -> AgentError {
    AgentError::Section(format!(
        "{error}. Nothing was written: use one of them, or \"create\": true to add a section at the end"
    ))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::kit::tests::Bench;
    use crate::projects;

    const TEXT: &str = "# Shop\r\n\r\nintro  \r\n\r\n## Data\r\n\r\nold\r\n\r\n### Backups\r\n\r\nnone\r\n\r\n## Flows\r\n\r\n1. Pay\r\n";

    struct Writer {
        bench: Bench,
        project: String,
    }

    impl Writer {
        fn new() -> Self {
            let bench = Bench::real();
            let project = projects::create(&bench.db, "Shop", None).unwrap().id;
            Self {
                bench,
                project: project.to_string(),
            }
        }

        /// With a document of the person.
        fn with(text: &str) -> Self {
            let new = Self::new();
            let id = ItemId::parse(&new.project).unwrap();
            document::save(&new.bench.db, id, text.to_owned(), None, &Actor::User).unwrap();
            new
        }

        fn read(&self) -> Text {
            get_document(&self.bench.db, &self.project, None, false).unwrap()
        }

        fn text(&self) -> String {
            self.read().markdown.unwrap()
        }

        fn send(&self, change: Change) -> Result<Written, AgentError> {
            let agent = Actor::Agent("claude-code".to_owned());
            update_document(&self.bench.db, &self.project, &agent, change)
        }

        /// A change of one section, made from the text as it is.
        fn section(
            &self,
            title: &str,
            markdown: &str,
            create: bool,
        ) -> Result<Written, AgentError> {
            self.send(Change {
                hash: self.read().hash,
                section: Some(title.to_owned()),
                markdown: markdown.to_owned(),
                create,
            })
        }
    }

    #[test]
    fn section_update_only() {
        let writer = Writer::with(TEXT);

        let written = writer.section("Data", "Orders.\nInvoices.", false).unwrap();

        assert_eq!(
            writer.text(),
            "# Shop\r\n\r\nintro  \r\n\r\n## Data\r\n\r\nOrders.\r\nInvoices.\r\n\r\n## Flows\r\n\r\n1. Pay\r\n"
        );
        // the hash of the answer is the one of the next change
        assert_eq!(writer.read().hash, Some(written.hash));
        assert_eq!(written.note, None);
    }

    #[test]
    fn a_heading_that_is_sent_again_is_there_once() {
        let writer = Writer::with(TEXT);
        writer
            .section("Flows", "\n## Flows\n\n1. Pay\n", false)
            .unwrap();
        assert_eq!(writer.text(), TEXT);

        writer.section("Costs", "## Costs\n\nLow.", true).unwrap();
        writer
            .section("Costs", "### Costs of today\n\nLow.", false)
            .unwrap();
        assert!(
            writer
                .text()
                .ends_with("## Costs\r\n\r\n### Costs of today\r\n\r\nLow.\r\n")
        );
    }

    #[test]
    fn stale_hash() {
        let writer = Writer::with(TEXT);
        let other = Writer::with("# Other");
        let hash = writer.read().hash.unwrap();
        for old in [None, other.read().hash, Some("nonsense".to_owned())] {
            let change = Change {
                hash: old,
                markdown: "new".to_owned(),
                ..Change::default()
            };
            let error = writer.send(change).unwrap_err();
            assert!(matches!(error, AgentError::Stale(_)));
            assert!(error.to_string().contains(&hash), "{error}");
        }
        assert_eq!(writer.text(), TEXT);

        let nothing = Writer::new();
        let change = Change {
            hash: Some(hash),
            ..Change::default()
        };
        let error = nothing.send(change).unwrap_err().to_string();
        assert!(error.contains("there is no document"), "{error}");
        assert_eq!(nothing.read().markdown, None);
    }

    #[test]
    fn create_section() {
        let writer = Writer::with(TEXT);
        let error = writer
            .section("Costs", "Low.", false)
            .unwrap_err()
            .to_string();
        assert!(error.contains("Shop, Data, Backups, Flows"), "{error}");
        assert!(error.contains("\"create\": true"), "{error}");
        assert_eq!(writer.text(), TEXT);

        writer.section("Costs", "Low.", true).unwrap();

        assert_eq!(writer.text(), format!("{TEXT}\r\n## Costs\r\n\r\nLow.\r\n"));
        for title in ["", " ", "a\nb", &"a".repeat(MAX_TITLE + 1)] {
            let refused = writer.section(title, "x", true);
            assert!(matches!(refused, Err(AgentError::Invalid(_))), "{title:?}");
        }
    }

    #[test]
    fn without_a_document_the_outline_is_proposed() {
        let writer = Writer::new();

        let empty = writer.read();

        assert_eq!((empty.hash, empty.markdown), (None, None));
        assert!(empty.note.unwrap().contains("update_document"));
        assert!(empty.outline.unwrap().starts_with("# Shop\n\n## Overview"));
        writer.section("Overview", "Sells books.", true).unwrap();
        assert_eq!(writer.text(), "# Shop\n\n## Overview\n\nSells books.\n");
    }

    #[test]
    fn the_sections_and_one_of_them() {
        let writer = Writer::with(TEXT);
        let read =
            |section, outline| get_document(&writer.bench.db, &writer.project, section, outline);

        let outline = read(None, true).unwrap();
        let lines = outline.sections.unwrap();
        let seen: Vec<_> = lines.iter().map(|it| (&*it.title, it.level)).collect();
        assert_eq!(
            seen,
            [("Shop", 1), ("Data", 2), ("Backups", 3), ("Flows", 2)]
        );
        assert_eq!(lines[2].characters, "none".len());
        assert_eq!((outline.markdown, outline.hash), (None, writer.read().hash));

        let data = read(Some("Data"), false).unwrap().markdown.unwrap();
        assert_eq!(data, "old\r\n\r\n### Backups\r\n\r\nnone");
        // sent back as it was read, it changes nothing
        writer.section("Data", &data, false).unwrap();
        assert_eq!(writer.text(), TEXT);
        let error = read(Some("Nope"), false).unwrap_err().to_string();
        assert!(
            error.contains("Data") && !error.contains("written"),
            "{error}"
        );
    }

    #[test]
    fn a_large_change_is_said_and_the_text_before_is_kept() {
        let writer = Writer::with(TEXT);

        let written = writer
            .send(Change {
                hash: writer.read().hash,
                markdown: "# Another".to_owned(),
                ..Change::default()
            })
            .unwrap();

        assert!(written.note.unwrap().contains("More than half"));
        let kept: String = writer
            .bench
            .db
            .read(|db| {
                let sql = "SELECT markdown FROM document_versions";
                Ok(db.query_row(sql, [], |row| row.get(0))?)
            })
            .unwrap();
        assert_eq!(kept, TEXT);
    }
}
