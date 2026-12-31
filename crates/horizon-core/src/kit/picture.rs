//! The pictures of the icons, in the form the drawing takes.

use serde::{Deserialize, Serialize};
use specta::Type;

use crate::model::AssetKey;

/// The pictures of one icon. The interface keeps them: they are big and never change.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
pub struct AssetData {
    /// As it was asked for, even when the icon has another key by now.
    pub key: AssetKey,
    /// A `data:` address, for the light theme.
    pub light: String,
    /// `null`: `light` is for both themes.
    pub dark: Option<String>,
    pub background: Background,
}

/// The neutral square an icon needs behind it to be readable.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "snake_case")]
pub enum Background {
    None,
    /// A light square, in the dark theme.
    Light,
    /// A dark square, in the light theme.
    Dark,
}

pub fn data_uri(mime: &str, bytes: &[u8]) -> String {
    format!("data:{mime};base64,{}", base64(bytes))
}

pub(crate) fn base64(bytes: &[u8]) -> String {
    const LETTERS: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut text = String::with_capacity(bytes.len().div_ceil(3) * 4);
    // 3 bytes make 4 letters of 6 bits
    for group in bytes.chunks(3) {
        let byte = |at: usize| u32::from(group.get(at).copied().unwrap_or(0));
        let bits = byte(0) << 16 | byte(1) << 8 | byte(2);
        for at in 0..4 {
            text.push(if at <= group.len() {
                char::from(LETTERS[(bits >> (18 - 6 * at) & 63) as usize])
            } else {
                '='
            });
        }
    }
    text
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn base64_of_the_standard() {
        // the examples of RFC 4648
        for (text, expected) in [
            ("", ""),
            ("f", "Zg=="),
            ("fo", "Zm8="),
            ("foo", "Zm9v"),
            ("foob", "Zm9vYg=="),
            ("fooba", "Zm9vYmE="),
            ("foobar", "Zm9vYmFy"),
        ] {
            assert_eq!(base64(text.as_bytes()), expected);
        }
        assert_eq!(base64(&[0xfb, 0xff]), "+/8=");
    }
}
