//! The parts of a Markdown text, found by their headings.

use std::ops::Range;

use pulldown_cmark::{Event, HeadingLevel, Options, Parser, Tag, TagEnd};

/// A heading and what is under it, up to the next heading of the same or a higher level.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Section {
    /// 1 for `#`, 6 for `######`.
    pub level: u8,
    /// The text of the heading, without its Markdown signs.
    pub title: String,
    /// The bytes of the section, its heading included.
    pub range: Range<usize>,
    /// Where the line after the heading starts.
    body: usize,
}

impl Section {
    /// All that is under the heading.
    pub(crate) fn after<'a>(&self, text: &'a str) -> &'a str {
        &text[self.body.min(self.range.end)..self.range.end]
    }

    /// The same, without the empty lines around it.
    pub(crate) fn body<'a>(&self, text: &'a str) -> &'a str {
        self.after(text).trim_matches(['\r', '\n'])
    }
}

#[derive(Debug, PartialEq, Eq, thiserror::Error)]
pub enum SectionError {
    #[error("no section has this title. The titles are: {}", titles.join(", "))]
    NotFound { titles: Vec<String> },
    #[error("several sections have this title. Use one of: {}", paths.join(", "))]
    Ambiguous { paths: Vec<String> },
}

/// The sections in the order of the text. A `#` in a code block, a comment, a quote or a list is not a heading.
#[must_use]
pub fn sections(text: &str) -> Vec<Section> {
    // the parser would take the mark of the encoding for a letter
    let skipped = if text.starts_with('\u{feff}') { 3 } else { 0 };
    let options = Options::ENABLE_YAML_STYLE_METADATA_BLOCKS;
    let mut sections: Vec<Section> = Vec::new();
    let mut depth = 0;
    let mut is_title = false;
    for (event, range) in Parser::new_ext(&text[skipped..], options).into_offset_iter() {
        match event {
            Event::Start(tag) => {
                if let Tag::Heading { level, .. } = tag
                    && depth == 0
                {
                    is_title = true;
                    sections.push(section(
                        text,
                        skipped,
                        level,
                        range.start + skipped..range.end + skipped,
                    ));
                }
                depth += 1;
            }
            Event::End(tag) => {
                depth -= 1;
                if matches!(tag, TagEnd::Heading(_)) {
                    is_title = false;
                }
            }
            Event::Text(part) | Event::Code(part) if is_title => {
                if let Some(section) = sections.last_mut() {
                    section.title.push_str(&part);
                }
            }
            Event::SoftBreak | Event::HardBreak if is_title => {
                if let Some(section) = sections.last_mut() {
                    section.title.push(' ');
                }
            }
            _ => {}
        }
    }
    for index in 0..sections.len() {
        let level = sections[index].level;
        if let Some(next) = sections[index + 1..]
            .iter()
            .find(|next| next.level <= level)
        {
            sections[index].range.end = next.range.start;
        }
    }
    sections
}

/// A section up to the end of the text, without its title. `first` is where the first line starts.
fn section(text: &str, first: usize, level: HeadingLevel, heading: Range<usize>) -> Section {
    // up to three spaces can be before the heading, and the end of its line can be outside
    let start = text[..heading.start]
        .rfind('\n')
        .map_or(first, |line_end| line_end + 1);
    let end = heading.start + text[heading.clone()].trim_end().len();
    let body = text[end..]
        .find('\n')
        .map_or(text.len(), |line_end| end + line_end + 1);
    Section {
        level: level as u8,
        title: String::new(),
        range: start..text.len(),
        body,
    }
}

/// Puts `new_body` under a heading, in place of all that was there, its smaller sections included. The rest of the text
/// stays as it is, and the new part takes its line ends.
///
/// `title` can be a path when several sections have the same title: "Storage / Data".
///
/// # Errors
/// `NotFound` with the titles there are, `Ambiguous` with the paths to choose from.
pub fn replace_section(text: &str, title: &str, new_body: &str) -> Result<String, SectionError> {
    let section = find_section(text, title)?;
    let line_end = line_end(text);

    let (before, after) = (&text[..section.body], &text[section.range.end..]);
    let body = new_body
        .replace("\r\n", "\n")
        .trim_matches('\n')
        .replace('\n', line_end);
    let mut new = String::with_capacity(before.len() + body.len() + after.len() + 8);
    new.push_str(before);
    if !before.ends_with('\n') {
        new.push_str(line_end);
    }
    if !body.is_empty() {
        new.push_str(line_end);
        new.push_str(&body);
        new.push_str(line_end);
    }
    if !after.is_empty() {
        new.push_str(line_end);
        new.push_str(after);
    }
    Ok(new)
}

/// The section with this title, or this path.
///
/// # Errors
/// Those of `replace_section`.
pub fn find_section(text: &str, title: &str) -> Result<Section, SectionError> {
    let mut sections = sections(text);
    let index = find(&sections, title)?;
    Ok(sections.swap_remove(index))
}

/// Puts a new section of the second level at the end of a text.
#[must_use]
pub fn add_section(text: &str, title: &str, body: &str) -> String {
    let line_end = line_end(text);
    let body = body.replace("\r\n", "\n");
    let body = body.trim_matches('\n');
    let mut new = text.to_owned();
    if !text.is_empty() {
        if !text.ends_with('\n') {
            new.push_str(line_end);
        }
        if !text.ends_with("\n\n") && !text.ends_with("\r\n\r\n") {
            new.push_str(line_end);
        }
    }
    new.push_str("## ");
    new.push_str(title);
    new.push_str(line_end);
    if !body.is_empty() {
        new.push_str(line_end);
        new.push_str(&body.replace('\n', line_end));
        new.push_str(line_end);
    }
    new
}

pub(super) fn line_end(text: &str) -> &'static str {
    if text.contains("\r\n") { "\r\n" } else { "\n" }
}

fn find(sections: &[Section], title: &str) -> Result<usize, SectionError> {
    let paths = paths(sections);
    let parts: Vec<_> = title.split(" / ").map(str::trim).collect();
    let all = 0..sections.len();
    let mut found: Vec<_> = all
        .clone()
        .filter(|&index| sections[index].title == title.trim())
        .collect();
    if found.is_empty() {
        found = all
            .filter(|&index| paths[index].ends_with(&parts))
            .collect();
    }
    match found[..] {
        [index] => Ok(index),
        [] => Err(SectionError::NotFound {
            titles: sections
                .iter()
                .map(|section| section.title.clone())
                .collect(),
        }),
        _ => Err(SectionError::Ambiguous {
            paths: found
                .iter()
                .map(|&index| paths[index].join(" / "))
                .collect(),
        }),
    }
}

/// The titles of the sections around each one, then its own.
fn paths(sections: &[Section]) -> Vec<Vec<&str>> {
    let mut open: Vec<&Section> = Vec::new();
    sections
        .iter()
        .map(|section| {
            open.retain(|outer| outer.level < section.level);
            open.push(section);
            open.iter().map(|outer| outer.title.as_str()).collect()
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn titles(text: &str) -> Vec<(u8, String)> {
        sections(text)
            .into_iter()
            .map(|section| (section.level, section.title))
            .collect()
    }

    fn is(expected: &[(u8, &str)]) -> Vec<(u8, String)> {
        expected
            .iter()
            .map(|&(level, title)| (level, title.to_owned()))
            .collect()
    }

    #[test]
    fn heading_in_code_block() {
        let text = "---\ntitle: x\n---\n# A\n\n```sh\n# no\n```\n\n    # no\n\n<!--\n# no\n-->\n\n> # no\n\n- # no\n\n#no\n\n## B `c` *d* ##\n";
        assert_eq!(titles(text), is(&[(1, "A"), (2, "B c d")]));
    }

    #[test]
    fn setext_heading() {
        let text = "\u{feff}Top\r\n===\r\none\r\n\r\nTwo\r\nlines\r\n---\r\ntwo";
        assert_eq!(titles(text), is(&[(1, "Top"), (2, "Two lines")]));
        assert_eq!(
            replace_section(text, "Two lines", "new").unwrap(),
            "\u{feff}Top\r\n===\r\none\r\n\r\nTwo\r\nlines\r\n---\r\n\r\nnew\r\n"
        );
    }

    #[test]
    fn nested_sections() {
        let text = "intro\n# A\na\n### B\nb\n## C\nc\n# D\nd\n";
        let parts: Vec<_> = sections(text)
            .into_iter()
            .map(|section| &text[section.range])
            .collect();
        assert_eq!(
            parts,
            [
                "# A\na\n### B\nb\n## C\nc\n",
                "### B\nb\n",
                "## C\nc\n",
                "# D\nd\n"
            ]
        );
        assert_eq!(
            replace_section(text, "A", "new").unwrap(),
            "intro\n# A\n\nnew\n\n# D\nd\n"
        );
    }

    #[test]
    fn crlf_kept() {
        let text = "# A\r\n\r\nold  \r\n\r\n  ## B\r\nb";
        assert_eq!(
            replace_section(text, "B", "one\ntwo\r\n").unwrap(),
            "# A\r\n\r\nold  \r\n\r\n  ## B\r\n\r\none\r\ntwo\r\n"
        );
        assert_eq!(
            replace_section("# A\r\n\r\n## B\r\nb\r\n## C\r\n", "B", "").unwrap(),
            "# A\r\n\r\n## B\r\n\r\n## C\r\n"
        );
    }

    #[test]
    fn replace_last_section() {
        for text in ["# A\n\n## B", "# A\n\n## B\n", "# A\n\n## B\n\nold"] {
            assert_eq!(
                replace_section(text, "B", "\n\nnew\n\n").unwrap(),
                "# A\n\n## B\n\nnew\n"
            );
        }
    }

    #[test]
    fn a_new_section_is_at_the_end() {
        for (text, expected) in [
            ("", "## New\n\none\n"),
            ("# A", "# A\n\n## New\n\none\n"),
            ("# A\n\na\n", "# A\n\na\n\n## New\n\none\n"),
            ("# A\n\n", "# A\n\n## New\n\none\n"),
            ("# A\r\na\r\n", "# A\r\na\r\n\r\n## New\r\n\r\none\r\n"),
        ] {
            assert_eq!(add_section(text, "New", "\none\n\n"), expected, "{text:?}");
        }
    }

    #[test]
    fn a_title_that_is_there_twice_needs_its_path() {
        let text = "# Shop\n## API\n### Data\n1\n## Read / Write\n### Data\n2\n";
        assert_eq!(
            replace_section(text, "Data", "x"),
            Err(SectionError::Ambiguous {
                paths: vec![
                    "Shop / API / Data".to_owned(),
                    "Shop / Read / Write / Data".to_owned()
                ]
            })
        );
        assert_eq!(
            replace_section(text, "API / Data", "x").unwrap(),
            text.replace("\n1\n", "\n\nx\n\n")
        );
        assert!(replace_section(text, "Read / Write", "x").is_ok());
        assert_eq!(
            replace_section("# A\n", "B", "x"),
            Err(SectionError::NotFound {
                titles: vec!["A".to_owned()]
            })
        );
    }
}
