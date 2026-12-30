//! Cleaning an SVG, giving it the size of the others, and looking at its colours.

use std::sync::{Arc, OnceLock};

use resvg::tiny_skia::{Pixmap, PremultipliedColorU8, Transform};
use resvg::usvg::fontdb::Database;
use resvg::usvg::roxmltree::{self, Document, Node, ParsingOptions};
use resvg::usvg::{self, FontResolver, Options, Tree, WriteOptions};

use crate::pack::Background;

/// The box of an icon, and the longest side of what is visible in it.
const BOX: f32 = 64.0;
const VISIBLE: f32 = 56.0;
/// The size an icon is drawn at to look at its pixels.
const PIXELS: f32 = 256.0;
/// A pixel weaker than this is not seen.
const MIN_ALPHA: u8 = 25;
/// Under this contrast, an icon needs a light square in the dark theme.
const READABLE: f64 = 2.0;
/// A channel at least this strong is white.
const WHITE: u8 = 240;

#[derive(Debug, thiserror::Error)]
pub enum PictureError {
    #[error("it is not XML: {0}")]
    Xml(#[from] roxmltree::Error),
    #[error("it is not an SVG: {0}")]
    Svg(#[from] usvg::Error),
    #[error("it links to `{0}`; a picture holds only its own shapes")]
    Link(String),
    #[error(
        "its text needs the font {0}; add the font file to the pack, or turn the text into shapes"
    )]
    Font(String),
    #[error("nothing is visible in it")]
    Empty,
}

/// A clean SVG of 64 by 64, and its pixels.
#[derive(Debug)]
pub struct Picture {
    pub svg: String,
    pixels: Pixmap,
}

impl Picture {
    /// # Errors
    /// When the SVG is not valid, links to something outside, needs a font that is not in `fonts`, or shows nothing.
    pub fn read(text: &str, fonts: &Arc<Database>) -> Result<Self, PictureError> {
        let options = ParsingOptions {
            allow_dtd: true,
            ..ParsingOptions::default()
        };
        let document = Document::parse_with_options(text, options)?;
        if let Some(link) = document.descendants().find_map(outside_link) {
            return Err(PictureError::Link(link.chars().take(80).collect()));
        }
        let tree = parse(&document, fonts)?;
        let (mut svg, mut pixels) = fit(&tree)?;
        // a small drawing on a large page has few pixels the first time
        if (longest(&pixels)? - VISIBLE / BOX * PIXELS).abs() > 4.0 {
            (svg, pixels) = fit(&Tree::from_str(&svg, &Options::default())?)?;
        }
        Ok(Self { svg, pixels })
    }

    fn colors(&self) -> impl Iterator<Item = [u8; 3]> {
        let visible = self.pixels.pixels().iter().filter(|p| is_visible(**p));
        visible.map(|pixel| {
            let color = pixel.demultiply();
            [color.red(), color.green(), color.blue()]
        })
    }

    /// The average contrast of the visible pixels against a colour.
    fn contrast(&self, background: [u8; 3]) -> f64 {
        let behind = luminance(background);
        let (mut sum, mut count) = (0.0, 0.0);
        for color in self.colors() {
            let front = luminance(color);
            sum += (front.max(behind) + 0.05) / (front.min(behind) + 0.05);
            count += 1.0;
        }
        sum / count
    }
}

/// The square an icon needs behind it. `node` is the colour of a card in the dark theme.
pub fn background(light: &Picture, dark: Option<&Picture>, node: [u8; 3]) -> Background {
    if light.colors().flatten().all(|channel| channel >= WHITE) {
        Background::Dark
    } else if dark.unwrap_or(light).contrast(node) < READABLE {
        Background::Light
    } else {
        Background::None
    }
}

/// The first thing of a node that is not in the file itself. `usvg` would drop it without a word.
fn outside_link(node: Node) -> Option<String> {
    if let Some(instruction) = node.pi() {
        return (instruction.target == "xml-stylesheet").then(|| instruction.target.to_owned());
    }
    let style: String = match node.tag_name().name() {
        "style" => node.children().filter_map(|child| child.text()).collect(),
        _ => String::new(),
    };
    css_link(&style).or_else(|| {
        node.attributes()
            .find_map(|attribute| match attribute.name() {
                "href" | "src" => {
                    let link = attribute.value().trim();
                    (!link.starts_with('#')).then(|| link.to_owned())
                }
                _ => css_link(attribute.value()),
            })
    })
}

fn css_link(css: &str) -> Option<String> {
    let css = css.to_ascii_lowercase();
    if css.contains("@import") {
        return Some("@import".to_owned());
    }
    css.split("url(")
        .skip(1)
        .map(|rest| rest.trim_start_matches([' ', '"', '\'']))
        .find(|link| !link.starts_with('#'))
        .map(|link| {
            link.split([')', '"', '\''])
                .next()
                .unwrap_or(link)
                .to_owned()
        })
}

/// Text becomes shapes when it is written, so that a picture never depends on the fonts of a computer.
fn parse(document: &Document, fonts: &Arc<Database>) -> Result<Tree, PictureError> {
    let missing = OnceLock::new();
    let (select, fallback) = (
        FontResolver::default_font_selector(),
        FontResolver::default_fallback_selector(),
    );
    let options = Options {
        fontdb: Arc::clone(fonts),
        font_resolver: FontResolver {
            select_font: Box::new(|font, fonts| {
                select(font, fonts).or_else(|| {
                    let names: Vec<_> = font.families().iter().map(ToString::to_string).collect();
                    missing.get_or_init(|| names.join(", "));
                    None
                })
            }),
            select_fallback: Box::new(|character, used, fonts| {
                fallback(character, used, fonts).or_else(|| {
                    missing.get_or_init(|| format!("one with the character {character}"));
                    None
                })
            }),
        },
        ..Options::default()
    };
    let tree = Tree::from_xmltree(document, &options)?;
    drop(options);
    match missing.into_inner() {
        Some(font) => Err(PictureError::Font(font)),
        None => Ok(tree),
    }
}

/// Scales what is visible, not the page: icons come with different margins, and must look the same size.
fn fit(tree: &Tree) -> Result<(String, Pixmap), PictureError> {
    let pixels = draw(tree)?;
    let [left, top, right, bottom] = visible_box(&pixels)?;
    let drawn = drawing_scale(tree);
    let scale = VISIBLE / longest(&pixels)? * drawn;
    let middle = |from: u32, to: u32| BOX / 2.0 - (from + to) as f32 / 2.0 / drawn * scale;
    let framed = format!(
        r#"<svg xmlns="http://www.w3.org/2000/svg" width="{BOX}" height="{BOX}"><g transform="matrix({scale} 0 0 {scale} {} {})">{}</g></svg>"#,
        middle(left, right),
        middle(top, bottom),
        tree.to_string(&WriteOptions::default()),
    );
    let fitted = Tree::from_str(&framed, &Options::default())?;
    Ok((fitted.to_string(&WriteOptions::default()), draw(&fitted)?))
}

/// Left, top, right and bottom of the visible pixels.
fn visible_box(pixels: &Pixmap) -> Result<[u32; 4], PictureError> {
    let (mut left, mut top, mut right, mut bottom) = (u32::MAX, u32::MAX, 0, 0);
    for (y, row) in (0..).zip(pixels.pixels().chunks(pixels.width() as usize)) {
        for (x, _) in (0..).zip(row).filter(|(_, pixel)| is_visible(**pixel)) {
            (left, right) = (left.min(x), right.max(x + 1));
            (top, bottom) = (top.min(y), bottom.max(y + 1));
        }
    }
    if right == 0 {
        return Err(PictureError::Empty);
    }
    Ok([left, top, right, bottom])
}

/// The longest side of what is visible, in pixels.
fn longest(pixels: &Pixmap) -> Result<f32, PictureError> {
    let [left, top, right, bottom] = visible_box(pixels)?;
    Ok((right - left).max(bottom - top) as f32)
}

fn drawing_scale(tree: &Tree) -> f32 {
    PIXELS / tree.size().width().max(tree.size().height())
}

fn draw(tree: &Tree) -> Result<Pixmap, PictureError> {
    let scale = drawing_scale(tree);
    let side = |length: f32| (length * scale).ceil() as u32;
    let mut pixels = Pixmap::new(side(tree.size().width()), side(tree.size().height()))
        .ok_or(PictureError::Empty)?;
    resvg::render(
        tree,
        Transform::from_scale(scale, scale),
        &mut pixels.as_mut(),
    );
    Ok(pixels)
}

fn is_visible(pixel: PremultipliedColorU8) -> bool {
    pixel.alpha() > MIN_ALPHA
}

/// The relative luminance of WCAG.
fn luminance(color: [u8; 3]) -> f64 {
    let [red, green, blue] = color.map(|channel| {
        let value = f64::from(channel) / 255.0;
        if value <= 0.04045 {
            value / 12.92
        } else {
            ((value + 0.055) / 1.055).powf(2.4)
        }
    });
    0.2126 * red + 0.7152 * green + 0.0722 * blue
}

#[cfg(test)]
mod tests {
    use super::*;

    const NODE: [u8; 3] = [0x1a, 0x1c, 0x27];

    fn read(svg: &str) -> Result<Picture, PictureError> {
        Picture::read(svg, &Arc::new(Database::new()))
    }

    fn page(size: &str, content: &str) -> String {
        format!(r#"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {size}">{content}</svg>"#)
    }

    #[test]
    fn visual_size_within_10_percent() {
        for (size, content) in [
            ("24 24", r#"<rect width="24" height="24"/>"#),
            ("512 512", r#"<circle cx="100" cy="120" r="40"/>"#),
            ("400 100", r#"<rect width="400" height="100"/>"#),
            ("10 90", r#"<rect x="4" y="30" width="2" height="30"/>"#),
            (
                "1000 1000",
                r#"<rect x="500" y="9" width="10" height="10"/>"#,
            ),
            // it goes out of its page, where it is not seen
            ("24 24", r#"<rect x="12" y="12" width="90" height="90"/>"#),
        ] {
            let picture = read(&page(size, content)).unwrap();

            let side = longest(&picture.pixels).unwrap() * BOX / PIXELS;
            assert!((side - VISIBLE).abs() < VISIBLE * 0.1, "{content}: {side}");
        }
    }

    #[test]
    fn external_link_fails() {
        for content in [
            r#"<image href="https://example.com/logo.png" width="9" height="9"/>"#,
            r#"<use href="other.svg#sign"/>"#,
            r#"<image xmlns:xlink="http://www.w3.org/1999/xlink" xlink:href="logo.png" width="9" height="9"/>"#,
            r#"<rect width="9" height="9" fill="url(other.svg#paint)"/>"#,
            r#"<rect width="9" height="9" style="fill: url('https://example.com/a')"/>"#,
            r#"<rect width="9" height="9" fill="URL(http://example.com/a)"/>"#,
            "<style>@import 'other.css';</style>",
            "<style>/* a */<!-- b -->@import 'other.css';</style>",
            "<style>rect { fill: url( \"other.svg#paint\") }</style>",
        ] {
            let result = read(&page("9 9", content));

            assert!(matches!(result, Err(PictureError::Link(_))), "{content}");
        }
    }

    #[test]
    fn a_link_inside_the_file_is_kept() {
        let content = r##"<defs><linearGradient id="a"><stop stop-color="#f00"/><stop offset="1" stop-color="#00f"/></linearGradient></defs><rect width="9" height="9" fill="url(#a)"/>"##;

        assert!(
            read(&page("9 9", content))
                .unwrap()
                .svg
                .contains("linearGradient")
        );
    }

    #[test]
    fn nothing_that_runs_survives() {
        let content = r#"<script>alert(1)</script><rect width="9" height="9" onclick="alert(1)"/>"#;

        assert!(!read(&page("9 9", content)).unwrap().svg.contains("alert"));
    }

    #[test]
    fn an_empty_picture_is_refused() {
        let result = read(&page("9 9", r#"<rect width="9" height="9" fill="none"/>"#));

        assert!(matches!(result, Err(PictureError::Empty)));
    }

    #[test]
    fn text_becomes_shapes_only_with_its_font() {
        let text = page("90 90", r#"<text y="80" font-family="Square">A</text>"#);
        let mut fonts = Database::new();
        fonts.load_font_data(include_bytes!("../tests/fixtures/square.ttf").to_vec());

        let svg = Picture::read(&text, &Arc::new(fonts)).unwrap().svg;

        assert!(svg.contains("<path") && !svg.contains("<text"), "{svg}");
        assert!(matches!(read(&text), Err(PictureError::Font(name)) if name.contains("Square")));
    }

    #[test]
    fn a_character_the_font_does_not_have_is_refused() {
        let text = page("90 90", r#"<text y="80" font-family="Square">AB</text>"#);
        let mut fonts = Database::new();
        fonts.load_font_data(include_bytes!("../tests/fixtures/square.ttf").to_vec());

        let result = Picture::read(&text, &Arc::new(fonts));

        assert!(matches!(result, Err(PictureError::Font(name)) if name.contains('B')));
    }

    #[test]
    fn an_icon_that_cannot_be_read_gets_a_background() {
        let square = |color| {
            read(&page(
                "9 9",
                &format!(r#"<rect width="9" height="9" fill="{color}"/>"#),
            ))
            .unwrap()
        };
        let (black, blue, white) = (square("#000"), square("#4169e1"), square("#fff"));
        let yellow = square("#ff0");

        assert_eq!(background(&black, None, NODE), Background::Light);
        assert_eq!(background(&black, Some(&white), NODE), Background::None);
        assert_eq!(background(&black, Some(&black), NODE), Background::Light);
        assert_eq!(background(&blue, None, NODE), Background::None);
        assert_eq!(background(&yellow, None, NODE), Background::None);
        assert_eq!(background(&white, None, NODE), Background::Dark);
    }
}
