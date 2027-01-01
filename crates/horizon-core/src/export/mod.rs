//! Files made from the picture that the interface draws: one SVG text gives them all.

mod choices;
mod file;
pub(crate) mod fonts;
mod pdf;

use resvg::tiny_skia::{Pixmap, Transform};
use resvg::usvg::roxmltree::Document;
use resvg::usvg::{self, ImageHrefResolver, Options, Tree, WriteOptions};
use serde::{Deserialize, Serialize};
use specta::Type;

pub use choices::{Choices, last, remember};
pub(crate) use file::{file_name, is_reserved};
pub use file::{save, saved};

/// The longest side of a PNG, in pixels.
const MAX_SIDE: f32 = 16_000.0;
/// The most pixels of a PNG: 400 MB of memory while it is made.
const MAX_PIXELS: f32 = 100_000_000.0;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "snake_case")]
pub enum Format {
    Svg,
    Png,
    Pdf,
}

impl Format {
    #[must_use]
    pub const fn ending(self) -> &'static str {
        match self {
            Self::Svg => "svg",
            Self::Png => "png",
            Self::Pdf => "pdf",
        }
    }
}

#[derive(Debug, thiserror::Error)]
pub enum ExportError {
    #[error("this picture cannot be read")]
    Unreadable(#[from] usvg::Error),
    #[error("the size of a picture is more than 0")]
    Scale,
    /// `max` is the largest size that works, 0 when none does.
    #[error("the picture is too large at this size: use {max}× or less, or SVG")]
    TooLarge { max: f32 },
    #[error("the folder is not there any more: nothing was saved")]
    NoFolder,
    #[error("the disk is full: nothing was saved")]
    DiskFull,
    #[error("this folder cannot be written: nothing was saved")]
    ReadOnly,
    #[error("this file is not in the folder any more")]
    Gone,
    #[error("the PDF could not be made: {0}")]
    Pdf(svg2pdf::ConversionError),
    #[error("the picture could not be saved")]
    File(#[source] std::io::Error),
}

/// A PNG file and its size in pixels.
pub struct Png {
    pub bytes: Vec<u8>,
    pub width: u32,
    pub height: u32,
}

/// A picture for the clipboard: four bytes for each pixel, from the top left.
pub struct Pixels {
    pub width: u32,
    pub height: u32,
    pub rgba: Vec<u8>,
}

/// A picture that is ready to become a file.
pub struct Picture {
    tree: Tree,
    title: String,
    description: String,
    missing: Vec<char>,
    has_arabic: bool,
}

impl Picture {
    /// Reads the SVG text of the interface. Nothing is loaded from the disk or from the network.
    ///
    /// # Errors
    /// `Unreadable` when it is not an SVG.
    pub fn read(svg: &str) -> Result<Self, ExportError> {
        let document = Document::parse(svg).map_err(usvg::Error::ParsingFailed)?;
        let text_of = |name: &str| {
            let element = document
                .root_element()
                .children()
                .find(|node| node.has_tag_name(("http://www.w3.org/2000/svg", name)));
            element
                .and_then(|node| node.text())
                .unwrap_or_default()
                .to_owned()
        };
        let options = Options {
            fontdb: fonts::all(),
            image_href_resolver: ImageHrefResolver {
                resolve_data: ImageHrefResolver::default_data_resolver(),
                // a path would read a file of the person
                resolve_string: Box::new(|_, _| None),
            },
            // without it, each icon is drawn on a layer as large as the whole picture
            style_sheet: Some("image { isolation: isolate }".to_owned()),
            ..Options::default()
        };
        let tree = Tree::from_xmltree(&document, &options)?;
        let texts = document
            .descendants()
            .filter(|node| node.has_tag_name("text"))
            .filter_map(|node| node.text());
        Ok(Self {
            tree,
            title: text_of("title"),
            description: text_of("desc"),
            has_arabic: texts
                .clone()
                .any(|text| text.contains(|c| matches!(c, '\u{600}'..='\u{6ff}'))),
            missing: fonts::missing(texts),
        })
    }

    #[must_use]
    pub fn title(&self) -> &str {
        &self.title
    }

    /// The characters that no font of Horizon has: they are drawn as an empty box.
    #[must_use]
    pub fn missing(&self) -> &[char] {
        &self.missing
    }

    /// `scale` is for a PNG: the others are sharp at every size.
    ///
    /// # Errors
    /// `TooLarge` or `Scale` for a PNG.
    pub fn write(&self, format: Format, scale: f32) -> Result<Vec<u8>, ExportError> {
        match format {
            Format::Svg => Ok(self.svg().into_bytes()),
            Format::Png => self.png(scale),
            Format::Pdf => pdf::write(self, crate::projects::now()).map_err(ExportError::Pdf),
        }
    }

    /// Less than 1 when the picture is made smaller, because no page can be so long.
    #[must_use]
    pub fn page_scale(&self, format: Format) -> f32 {
        match format {
            Format::Pdf => pdf::scale(&self.tree),
            Format::Svg | Format::Png => 1.0,
        }
    }

    /// Its texts are shapes, so it looks the same where our fonts are missing.
    fn svg(&self) -> String {
        let svg = self.tree.to_string(&WriteOptions::default());
        // the parser leaves these out, and screen readers need them
        let names = format!(
            "<title>{}</title><desc>{}</desc>",
            escaped(&self.title),
            escaped(&self.description)
        );
        match svg.find('>') {
            Some(end) => format!("{}{names}{}", &svg[..=end], &svg[end + 1..]),
            None => svg,
        }
    }

    fn png(&self, scale: f32) -> Result<Vec<u8>, ExportError> {
        encoded(&self.draw(scale)?)
    }

    /// A PNG at 2×, or smaller when a side would have more than `most` pixels or the picture is too large.
    ///
    /// # Errors
    /// When the picture cannot be written.
    pub fn png_within(&self, most: f32) -> Result<Png, ExportError> {
        let size = self.tree.size();
        let scale = (most / size.width().max(size.height())).min(2.0);
        let drawn = self.draw(scale.min(self.max_scale()))?;
        Ok(Png {
            bytes: encoded(&drawn)?,
            width: drawn.width(),
            height: drawn.height(),
        })
    }

    fn max_scale(&self) -> f32 {
        let (width, height) = (self.tree.size().width(), self.tree.size().height());
        (MAX_SIDE / width.max(height)).min((MAX_PIXELS / (width * height)).sqrt())
    }

    /// # Errors
    /// `TooLarge` or `Scale`.
    pub fn pixels(&self, scale: f32) -> Result<Pixels, ExportError> {
        let drawn = self.draw(scale)?;
        Ok(Pixels {
            width: drawn.width(),
            height: drawn.height(),
            rgba: drawn
                .pixels()
                .iter()
                .map(|pixel| pixel.demultiply())
                .flat_map(|color| [color.red(), color.green(), color.blue(), color.alpha()])
                .collect(),
        })
    }

    fn draw(&self, scale: f32) -> Result<Pixmap, ExportError> {
        if !(scale.is_finite() && scale > 0.0) {
            return Err(ExportError::Scale);
        }
        let (width, height) = (self.tree.size().width(), self.tree.size().height());
        let max = self.max_scale();
        if scale > max {
            return Err(ExportError::TooLarge {
                max: (max * 10.0).floor() / 10.0,
            });
        }
        let side = |length: f32| (length * scale).round().max(1.0) as u32;
        let mut pixels =
            Pixmap::new(side(width), side(height)).ok_or(ExportError::TooLarge { max: 0.0 })?;
        resvg::render(
            &self.tree,
            Transform::from_scale(scale, scale),
            &mut pixels.as_mut(),
        );
        Ok(pixels)
    }
}

fn encoded(pixels: &Pixmap) -> Result<Vec<u8>, ExportError> {
    pixels
        .encode_png()
        .map_err(|error| ExportError::File(std::io::Error::other(error)))
}

fn escaped(text: &str) -> String {
    text.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
}

#[cfg(test)]
mod tests;
