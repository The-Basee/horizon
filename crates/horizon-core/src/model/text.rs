use unicode_segmentation::UnicodeSegmentation;

use super::{ErrorCode, Problem};

/// The longest emoji take about 40 bytes. One letter can carry any number of accents, so the bytes need a limit too.
const MAX_BYTES_PER_CHARACTER: usize = 64;

/// A text a person or an agent writes. Each one has its own limit.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Field {
    /// The title of the diagram.
    Title,
    /// The name of a component or a group. The only text that cannot be empty.
    Name,
    Subtitle,
    /// The text on a connection.
    Label,
    Note,
}

impl Field {
    /// The most visible characters: an emoji or an accented letter counts for one.
    #[must_use]
    pub const fn limit(self) -> usize {
        match self {
            Self::Title | Self::Name => 80,
            Self::Subtitle => 120,
            Self::Label => 60,
            Self::Note => 500,
        }
    }

    const fn label(self) -> &'static str {
        match self {
            Self::Title => "title",
            Self::Name => "name",
            Self::Subtitle => "subtitle",
            Self::Label => "label",
            Self::Note => "note",
        }
    }

    /// The text as it is saved: no space around it, and a space for each control character or line end.
    ///
    /// # Errors
    /// `INVALID_VALUE` for an empty name, `TOO_LONG` over the limit.
    pub fn clean(self, text: &str) -> Result<String, Problem> {
        let spaced: String = text
            .replace("\r\n", "\n")
            .chars()
            .map(|c| match c {
                '\u{2028}' | '\u{2029}' => ' ',
                c if c.is_control() => ' ',
                c => c,
            })
            .collect();
        let clean = spaced.trim();
        if clean.is_empty() && self == Self::Name {
            return Err(Problem::new(
                ErrorCode::InvalidValue,
                "a name cannot be empty",
            ));
        }
        if clean.len() > self.limit() * MAX_BYTES_PER_CHARACTER {
            return Err(Problem::new(
                ErrorCode::TooLong,
                format!(
                    "a {} has at most {} characters, this one takes {} bytes",
                    self.label(),
                    self.limit(),
                    clean.len()
                ),
            ));
        }
        let length = clean.graphemes(true).count();
        if length > self.limit() {
            return Err(Problem::new(
                ErrorCode::TooLong,
                format!(
                    "a {} has at most {} characters, this one has {length}",
                    self.label(),
                    self.limit()
                ),
            ));
        }
        Ok(clean.to_owned())
    }

    /// Cleans a text in place. It stays as it was when it is refused.
    pub(crate) fn clean_in(self, text: &mut String, problems: &mut Vec<Problem>) {
        match self.clean(text) {
            Ok(clean) => *text = clean,
            Err(problem) => problems.push(problem),
        }
    }

    /// The same for a text that can be absent. An empty one becomes absent.
    pub(crate) fn clean_in_option(self, text: &mut Option<String>, problems: &mut Vec<Problem>) {
        if let Some(value) = text {
            self.clean_in(value, problems);
            if value.is_empty() {
                *text = None;
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn limits_count_graphemes() {
        for (field, limit) in [
            (Field::Title, 80),
            (Field::Name, 80),
            (Field::Subtitle, 120),
            (Field::Label, 60),
            (Field::Note, 500),
        ] {
            // one visible character each, but 25, 4 and 4 bytes
            for character in ["👨‍👩‍👧‍👦", "مُ", "e\u{301}\u{302}"] {
                let longest = character.repeat(limit);
                assert_eq!(field.clean(&longest).unwrap(), longest);

                let refused = field.clean(&character.repeat(limit + 1)).unwrap_err();
                assert_eq!(refused.code, ErrorCode::TooLong);
            }
        }
    }

    #[test]
    fn one_character_with_endless_accents_is_refused() {
        let endless = format!("e{}", "\u{301}".repeat(100_000));

        assert_eq!(
            Field::Name.clean(&endless).unwrap_err().code,
            ErrorCode::TooLong
        );
    }

    #[test]
    fn a_name_of_spaces_is_refused() {
        for name in ["", "   ", "\n\t"] {
            assert_eq!(
                Field::Name.clean(name).unwrap_err().code,
                ErrorCode::InvalidValue
            );
        }
    }

    #[test]
    fn a_name_is_trimmed_and_has_one_line() {
        assert_eq!(
            Field::Name
                .clean("  REST\r\nAPI\u{7}v2\u{2028}x \n")
                .unwrap(),
            "REST API v2 x"
        );
        assert_eq!(Field::Name.clean("واجهة البرمجة").unwrap(), "واجهة البرمجة");
    }

    #[test]
    fn a_note_has_one_line_too() {
        assert_eq!(
            Field::Note.clean("one\r\ntwo\tthree\n").unwrap(),
            "one two three"
        );
    }
}
