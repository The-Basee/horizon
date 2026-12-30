//! The fonts of the interface. Those of the computer are never used: the same diagram gives the same file everywhere.

use std::collections::HashSet;
use std::sync::{Arc, LazyLock};

use resvg::usvg::fontdb::{Database, ID};

static FONTS: LazyLock<Arc<Database>> = LazyLock::new(|| {
    let mut fonts = Database::new();
    fonts.load_font_data(include_bytes!("../../fonts/fonts.ttc").to_vec());
    // an imported image can name any font
    fonts.set_serif_family("Inter");
    fonts.set_sans_serif_family("Inter");
    Arc::new(fonts)
});

pub(crate) fn all() -> Arc<Database> {
    Arc::clone(&FONTS)
}

/// The characters of these texts that they do not have, each one once.
pub(super) fn missing<'a>(texts: impl Iterator<Item = &'a str>) -> Vec<char> {
    let mut seen = HashSet::new();
    texts
        .flat_map(str::chars)
        .filter(|&character| seen.insert(character))
        .filter(|&character| !character.is_whitespace() && !is_invisible(character))
        .filter(|&character| {
            !FONTS
                .faces()
                .any(|face| has_letter(&FONTS, face.id, character))
        })
        .collect()
}

fn has_letter(fonts: &Database, id: ID, letter: char) -> bool {
    fonts
        .with_face_data(id, |data, index| {
            ttf_parser::Face::parse(data, index)
                .is_ok_and(|face| face.glyph_index(letter).is_some())
        })
        .unwrap_or(false)
}

/// The marks around a right-to-left text, and those that join two characters: nothing is drawn for them.
const fn is_invisible(character: char) -> bool {
    matches!(character, '\u{200b}'..='\u{200f}' | '\u{202a}'..='\u{202e}' | '\u{2060}'..='\u{2069}' | '\u{fe00}'..='\u{fe0f}')
}
